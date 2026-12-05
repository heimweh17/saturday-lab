"""Add newly announced games to the static catalog without changing model data.

The mutable feed discovers games between weekly builds. Only a new game ID
requires a new static game route and therefore a site rebuild.
"""
from __future__ import annotations

import json
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "public" / "data"


def sync(fixtures: dict, live: dict) -> int:
    if fixtures["season"] != live["season"]:
        raise ValueError("fixture and live seasons differ")
    known = {game["id"] for game in fixtures["games"]}
    additions = []
    for game in live["games"]:
        if game["id"] in known:
            continue
        known.add(game["id"])
        additions.append({key: game[key] for key in (
            "id", "date", "week", "home", "away", "homeName", "awayName",
            "neutral", "status", "completed", "timeValid", "fbs", "source",
        )})
    if additions:
        fixtures["games"] = sorted(fixtures["games"] + additions, key=lambda row: (row["date"], row["id"]))
        fixtures["fetchedAt"] = live["updatedAt"]
    return len(additions)


def main() -> None:
    fixture_path = DATA / "fixtures.json"
    fixtures = json.loads(fixture_path.read_text(encoding="utf-8"))
    live = json.loads((DATA / f'live-{fixtures["season"]}.json').read_text(encoding="utf-8"))
    count = sync(fixtures, live)
    if count:
        fixture_path.write_text(json.dumps(fixtures, separators=(",", ":")), encoding="utf-8")
    print(json.dumps({"newGamePages": count}))


if __name__ == "__main__":
    main()
