"""Capture, verify and restore exact weekly model inputs outside the site data.

The weekly publisher only calls ``capture``. A separate workflow calls ``install``
against the research-archive branch. Neither command changes production inputs.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "analytics" / "production-cache"
STAGE = CACHE / "research-transfer"
SCHEMA = 1


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def safe_name(name: str) -> PurePosixPath:
    path = PurePosixPath(name)
    if not name or path.is_absolute() or any(part in ("", ".", "..") for part in path.parts) or "\\" in name or ":" in name:
        raise ValueError(f"Unsafe archive path: {name!r}")
    return path


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def archive_files(cache: Path, root: Path, season: int) -> dict[str, Path]:
    source = read_json(cache / "manifest.json")
    rows = source.get("sources")
    if not isinstance(rows, list) or not rows:
        raise ValueError("Operational source manifest is missing files")
    files = {"operational/manifest.json": cache / "manifest.json"}
    for row in rows:
        name = str(safe_name(row["file"]))
        if not name.startswith(("core/", "advanced/", "roster/")):
            raise ValueError(f"Unexpected source directory: {name}")
        path = cache / name
        if not path.is_file() or path.is_symlink():
            raise FileNotFoundError(path)
        if f"operational/{name}" in files:
            raise ValueError(f"Duplicate source path: {name}")
        # The rolling source may have been quarantined after fetch. Capture
        # the bytes the model actually read, even if their size changed.
        files[f"operational/{name}"] = path
    files["operational/roster/sources.json"] = cache / "roster" / "sources.json"
    files["model/production-config.json"] = root / "lib" / "production-config.json"
    for name in (f"{season}.json", f"box-{season}.json", f"periods-{season}.json", f"live-{season}.json", "fixtures.json", "manifest.json", "model.json"):
        files[f"model/{name}"] = root / "public" / "data" / name
    for path in files.values():
        if not path.is_file() or path.is_symlink():
            raise FileNotFoundError(path)
    return files


def capture(cache: Path, root: Path, stage: Path, season: int, run_id: str, code_sha: str) -> dict:
    if not re.fullmatch(r"[0-9]+", run_id):
        raise ValueError("run-id must be a numeric GitHub Actions run id")
    if stage.resolve() == cache.resolve() or cache.resolve() not in stage.resolve().parents:
        raise ValueError("Transfer staging must stay inside the operational cache")
    files = archive_files(cache, root, season)
    if stage.exists():
        shutil.rmtree(stage)
    stage.mkdir(parents=True)
    entries = []
    for name, source in sorted(files.items()):
        safe_name(name)
        target = stage / "files" / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        entries.append({"path": name, "sha256": digest(target), "bytes": target.stat().st_size})
    output = read_json(root / "public" / "data" / f"{season}.json")
    source_manifest = read_json(cache / "manifest.json")
    record = {
        "schema": SCHEMA,
        "season": season,
        "runId": run_id,
        "codeSha": code_sha,
        "sourceRetrievedAt": source_manifest.get("retrievedAt"),
        "capturedAt": datetime.now(timezone.utc).isoformat(),
        "snapshotThrough": output["snapshots"]["99"].get("through"),
        "modelVersion": output["model"].get("version"),
        "files": entries,
    }
    (stage / "archive.json").write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    return record


def verify_stage(stage: Path, expected_run_id: str | None = None) -> dict:
    record = read_json(stage / "archive.json")
    if record.get("schema") != SCHEMA or not re.fullmatch(r"[0-9]+", str(record.get("runId", ""))):
        raise ValueError("Unsupported or invalid archive manifest")
    if type(record.get("season")) is not int or not 2000 <= record["season"] <= 2100:
        raise ValueError("Invalid archive season")
    if expected_run_id and record["runId"] != expected_run_id:
        raise ValueError("Artifact run id does not match triggering workflow")
    entries = record.get("files")
    if not isinstance(entries, list) or not entries:
        raise ValueError("Archive has no files")
    names = set()
    for entry in entries:
        name = str(safe_name(entry["path"]))
        if not re.fullmatch(r"[0-9a-f]{64}", str(entry.get("sha256", ""))) or not isinstance(entry.get("bytes"), int) or entry["bytes"] < 0:
            raise ValueError(f"Invalid object metadata: {name}")
        if name in names:
            raise ValueError(f"Duplicate path: {name}")
        names.add(name)
        path = stage / "files" / name
        if stage.resolve() not in path.resolve().parents or not path.is_file() or path.is_symlink() or path.stat().st_size != entry["bytes"] or digest(path) != entry["sha256"]:
            raise ValueError(f"Archive file failed verification: {name}")
    return record


def install(stage: Path, archive: Path, run_id: str) -> tuple[Path, bool]:
    record = verify_stage(stage, run_id)
    snapshot = archive / "snapshots" / str(record["season"]) / f"{run_id}.json"
    if snapshot.exists():
        if read_json(snapshot) != record:
            raise ValueError("Existing run id has a different archive manifest")
        verify_snapshot(archive, snapshot)
        return snapshot, False
    for entry in record["files"]:
        target = archive / "objects" / entry["sha256"][:2] / entry["sha256"]
        if target.exists():
            if target.stat().st_size != entry["bytes"] or digest(target) != entry["sha256"]:
                raise ValueError(f"Stored object is corrupt: {target}")
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(stage / "files" / entry["path"], target)
    snapshot.parent.mkdir(parents=True, exist_ok=True)
    snapshot.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    verify_snapshot(archive, snapshot)
    return snapshot, True


def verify_snapshot(archive: Path, snapshot: Path) -> dict:
    record = read_json(snapshot)
    if record.get("schema") != SCHEMA or type(record.get("season")) is not int or not 2000 <= record["season"] <= 2100 or not re.fullmatch(r"[0-9]+", str(record.get("runId", ""))):
        raise ValueError("Unsupported snapshot schema")
    for entry in record["files"]:
        safe_name(entry["path"])
        if not re.fullmatch(r"[0-9a-f]{64}", str(entry.get("sha256", ""))) or not isinstance(entry.get("bytes"), int) or entry["bytes"] < 0:
            raise ValueError("Invalid snapshot object metadata")
        path = archive / "objects" / entry["sha256"][:2] / entry["sha256"]
        if not path.is_file() or path.stat().st_size != entry["bytes"] or digest(path) != entry["sha256"]:
            raise ValueError(f"Missing or corrupt object: {entry['path']}")
    return record


def materialize(archive: Path, snapshot: Path, destination: Path) -> None:
    if destination.exists() and any(destination.iterdir()):
        raise ValueError("Restore destination must be empty")
    record = verify_snapshot(archive, snapshot)
    for entry in record["files"]:
        source = archive / "objects" / entry["sha256"][:2] / entry["sha256"]
        target = destination / str(safe_name(entry["path"]))
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)


def main() -> None:
    parser = argparse.ArgumentParser()
    command = parser.add_subparsers(dest="command", required=True)
    cap = command.add_parser("capture")
    cap.add_argument("--cache", type=Path, default=CACHE)
    cap.add_argument("--root", type=Path, default=ROOT)
    cap.add_argument("--stage", type=Path, default=STAGE)
    cap.add_argument("--season", type=int, required=True)
    cap.add_argument("--run-id", required=True)
    cap.add_argument("--code-sha", default=os.environ.get("GITHUB_SHA", "local"))
    ins = command.add_parser("install")
    ins.add_argument("--stage", type=Path, required=True)
    ins.add_argument("--archive", type=Path, required=True)
    ins.add_argument("--run-id", required=True)
    check = command.add_parser("verify")
    check.add_argument("--archive", type=Path, required=True)
    check.add_argument("--snapshot", type=Path, required=True)
    restore = command.add_parser("restore")
    restore.add_argument("--archive", type=Path, required=True)
    restore.add_argument("--snapshot", type=Path, required=True)
    restore.add_argument("--destination", type=Path, required=True)
    args = parser.parse_args()
    if args.command == "capture":
        result = capture(args.cache, args.root, args.stage, args.season, args.run_id, args.code_sha)
        print(json.dumps({"runId": result["runId"], "files": len(result["files"]), "snapshotThrough": result["snapshotThrough"]}))
    elif args.command == "install":
        path, created = install(args.stage, args.archive, args.run_id)
        print(json.dumps({"snapshot": str(path), "created": created}))
    elif args.command == "verify":
        result = verify_snapshot(args.archive, args.snapshot)
        print(json.dumps({"runId": result["runId"], "files": len(result["files"])}))
    else:
        materialize(args.archive, args.snapshot, args.destination)
        print(json.dumps({"restored": str(args.destination)}))


if __name__ == "__main__":
    main()
