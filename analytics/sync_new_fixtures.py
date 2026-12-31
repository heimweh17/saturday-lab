"""Keep the static schedule aligned without rebuilding routes on score changes."""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "public" / "data"


IDENTITY = ("week", "home", "away", "homeName", "awayName", "neutral", "fbs")
FIELDS = ("id", "date", *IDENTITY, "status", "completed", "timeValid", "source")


def reconcile(fixtures: dict, live: dict, refresh=False):
    if fixtures["season"] != live["season"]:
        raise ValueError("fixture and live seasons differ")
    known = {game["id"]: game for game in fixtures["games"]}
    if len(known) != len(fixtures["games"]):
        raise ValueError("duplicate fixture ID")
    changed = added = 0
    rebuild = False
    seen = set()
    for game in live["games"]:
        key = game["id"]
        if key in seen or game.get("season", live["season"]) != live["season"]:
            raise ValueError(f"invalid live identity: {key}")
        seen.add(key)
        old = known.get(key)
        drift = not old or any(old[k] != game[k] for k in IDENTITY)
        if not drift and not refresh:
            continue
        if not old:
            added += 1
            rebuild = True
        elif drift and not (live["season"] == 2026 and old["week"] >= 30 and game["week"] >= 30):
            rebuild = True
        row = {k: game[k] for k in FIELDS}
        if game["completed"]:
            row.update({"hs": game["hs"], "as": game["as"]})
        if old != row:
            known[key] = row
            changed += 1
    if changed:
        fixtures["games"] = sorted(known.values(), key=lambda row: (row["date"], row["id"]))
        fixtures["fetchedAt"] = live["updatedAt"]
    return added, changed, rebuild


def sync(fixtures: dict, live: dict) -> int:
    return reconcile(fixtures, live)[0]


def main() -> None:
    fixture_path = DATA / "fixtures.json"
    fixtures = json.loads(fixture_path.read_text(encoding="utf-8"))
    live = json.loads((DATA / f'live-{fixtures["season"]}.json').read_text(encoding="utf-8"))
    count, changed, rebuild = reconcile(fixtures, live, "--refresh" in sys.argv)
    if changed:
        fixture_path.write_text(json.dumps(fixtures, separators=(",", ":")), encoding="utf-8")
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
            print(f"rebuild={str(rebuild).lower()}", file=output)
    print(json.dumps({"newGamePages": count, "changed": changed, "rebuild": rebuild}))


if __name__ == "__main__":
    main()
