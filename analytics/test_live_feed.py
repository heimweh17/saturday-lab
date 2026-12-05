import unittest
from unittest.mock import patch

import live_feed


class LiveFeedTest(unittest.TestCase):
    def test_summary_supplies_live_scores_missing_from_team_schedule(self):
        summary = {"header": {"competitions": [{
            "status": {"type": {"name": "STATUS_IN_PROGRESS", "state": "in", "detail": "9:00 - 4th Quarter", "completed": False}},
            "competitors": [
                {"homeAway": "home", "score": "38", "linescores": [{"displayValue": "7"}]},
                {"homeAway": "away", "score": "0", "linescores": [{"displayValue": "0"}]},
            ],
        }]}}
        with patch.object(live_feed, "fetch_json", return_value=summary):
            detail, scoreboard = live_feed.game_detail({"id": "401858540", "state": "in", "status": "STATUS_SCHEDULED", "statusDetail": "Upcoming"})
        self.assertEqual((scoreboard["hs"], scoreboard["as"]), (38, 0))
        self.assertEqual(scoreboard["state"], "in")
        self.assertEqual(detail["periods"], {"away": [0], "home": [7]})

    def test_box_rates_preserve_missing_denominators(self):
        box = live_feed.normalized_box([
            {"name": "completionAttempts", "displayValue": "18/30"},
            {"name": "rushingAttempts", "displayValue": "35"},
            {"name": "totalYards", "displayValue": "390"},
            {"name": "thirdDownEff", "displayValue": "0-0"},
            {"name": "possessionTime", "displayValue": "31:30"},
        ])
        self.assertEqual(box["plays"], 65)
        self.assertEqual(box["yardsPerPlay"], 6)
        self.assertIsNone(box["thirdRate"])
        self.assertEqual(box["possessionMinutes"], 31.5)

    def test_canonical_ignores_only_refresh_time(self):
        first = {"updatedAt": "one", "games": [{"id": "1", "hs": 7}]}
        second = {"updatedAt": "two", "games": [{"id": "1", "hs": 7}]}
        changed = {"updatedAt": "two", "games": [{"id": "1", "hs": 10}]}
        self.assertEqual(live_feed.canonical(first), live_feed.canonical(second))
        self.assertNotEqual(live_feed.canonical(first), live_feed.canonical(changed))

    def test_live_payload_rejects_a_completed_game_without_a_score(self):
        payload = {"games": [{
            "id": "1", "date": "2026-09-28T00:00Z", "home": "a", "away": "b",
            "state": "post", "completed": True, "hs": None, "as": 17,
        }]}
        with self.assertRaisesRegex(ValueError, "missing its final score"):
            live_feed.validate_payload(payload)

    def test_live_payload_accepts_a_valid_upcoming_game(self):
        payload = {"games": [{
            "id": "1", "date": "2026-10-03T00:00Z", "home": "a", "away": "b",
            "state": "pre", "completed": False, "hs": None, "as": None,
            "pregame": {"homeWinProbability": 0.57},
        }]}
        self.assertIsNone(live_feed.validate_payload(payload))

    def test_pregame_probability_is_complementary_when_teams_swap(self):
        def team(team_id, strength):
            return {"id": team_id, "modelState": {"q": [strength], "lastDate": None}}
        season = {
            "snapshots": {"99": {"through": "2026-09-20T00:00Z", "teams": [team("a", 1), team("b", 0)]}},
            "model": {"version": "test", "coefficients": [1, 0, 0]},
        }
        base = {"date": "2026-10-01T00:00Z", "neutral": True}
        ab = live_feed.pregame_prediction({**base, "home": "a", "away": "b"}, season)
        ba = live_feed.pregame_prediction({**base, "home": "b", "away": "a"}, season)
        self.assertAlmostEqual(ab["homeWinProbability"] + ba["homeWinProbability"], 1)
        self.assertEqual(ab["snapshotThrough"], "2026-09-20T00:00Z")
        self.assertEqual(ab["features"], [1, 0.0, 0.0])

    def test_pregame_probability_cannot_use_a_post_kickoff_snapshot(self):
        season = {
            "snapshots": {"99": {"through": "2026-10-02T00:00Z", "teams": []}},
            "model": {"version": "test", "coefficients": []},
        }
        game = {"date": "2026-10-01T00:00Z", "home": "a", "away": "b", "neutral": True}
        self.assertIsNone(live_feed.pregame_prediction(game, season))


if __name__ == "__main__":
    unittest.main()
