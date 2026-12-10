"""The archive must preserve exact bytes, reject corruption, and retry safely."""
import json
import tempfile
import unittest
from pathlib import Path

from archive_model_inputs import capture, digest, install, materialize, verify_snapshot, verify_stage


class ArchiveModelInputsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / "source"
        self.cache = self.root / "analytics" / "production-cache"
        self.stage = self.cache / "research-transfer"
        self.archive = Path(self.temp.name) / "archive"
        for folder in ("core", "advanced", "roster"):
            (self.cache / folder).mkdir(parents=True)
        sources = []
        for folder in ("core", "advanced", "roster"):
            name = f"{folder}/sample.bin"
            body = (folder + " exact weekly bytes").encode()
            (self.cache / name).write_bytes(body)
            sources.append({"file": name, "url": f"https://example.org/{name}", "bytes": len(body)})
        (self.cache / "manifest.json").write_text(json.dumps({"retrievedAt":"2026-12-10T12:00:00+00:00","sources":sources}))
        (self.cache / "roster" / "sources.json").write_text("[]")
        (self.root / "lib").mkdir(parents=True)
        (self.root / "lib" / "production-config.json").write_text('{"version":"6.0.0"}')
        (self.root / "public" / "data").mkdir(parents=True)
        (self.root / "public" / "data" / "2026.json").write_text(json.dumps({"snapshots":{"99":{"through":"2026-12-05T00:00Z"}},"model":{"version":"6.0.0"}}))
        for name in ("box-2026.json", "periods-2026.json", "live-2026.json", "fixtures.json", "manifest.json", "model.json"):
            (self.root / "public" / "data" / name).write_text("{}")

    def test_capture_install_restore_and_idempotent_retry(self):
        record = capture(self.cache, self.root, self.stage, 2026, "12345", "a" * 40)
        self.assertEqual(len(record["files"]), 13)
        self.assertEqual(record["snapshotThrough"], "2026-12-05T00:00Z")
        snapshot, created = install(self.stage, self.archive, "12345")
        self.assertTrue(created)
        self.assertEqual(install(self.stage, self.archive, "12345"), (snapshot, False))
        self.assertEqual(verify_snapshot(self.archive, snapshot)["runId"], "12345")
        restored = Path(self.temp.name) / "restored"
        materialize(self.archive, snapshot, restored)
        self.assertEqual((restored / "operational/core/sample.bin").read_bytes(), (self.cache / "core/sample.bin").read_bytes())
        self.assertEqual(digest(restored / "model/2026.json"), digest(self.root / "public/data/2026.json"))

    def test_corrupt_or_renamed_artifact_is_rejected(self):
        capture(self.cache, self.root, self.stage, 2026, "12345", "a" * 40)
        with self.assertRaises(ValueError):
            verify_stage(self.stage, "99999")
        (self.stage / "files/operational/core/sample.bin").write_text("tampered")
        with self.assertRaises(ValueError):
            install(self.stage, self.archive, "12345")

    def test_path_traversal_is_rejected(self):
        capture(self.cache, self.root, self.stage, 2026, "12345", "a" * 40)
        manifest = json.loads((self.stage / "archive.json").read_text())
        manifest["files"][0]["path"] = "../escape"
        (self.stage / "archive.json").write_text(json.dumps(manifest))
        with self.assertRaises(ValueError):
            verify_stage(self.stage)


if __name__ == "__main__":
    unittest.main()
