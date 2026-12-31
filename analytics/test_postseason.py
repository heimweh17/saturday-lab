import unittest

import live_feed
import sync_new_fixtures


class PostseasonTest(unittest.TestCase):
    def test_espn_bowl_week_maps_to_model_postseason_week(self):
        event = {
            "id": "401779840", "date": "2025-12-20T01:00Z",
            "season": {"year": 2025}, "seasonType": {"type": 3},
            "week": {"number": 1},
            "competitions": [{
                "neutralSite": True, "timeValid": True,
                "status": {"type": {"name": "STATUS_SCHEDULED", "state": "pre", "completed": False}},
                "competitors": [
                    {"homeAway": "home", "id": "201", "team": {"displayName": "Oklahoma Sooners"}},
                    {"homeAway": "away", "id": "333", "team": {"displayName": "Alabama Crimson Tide"}},
                ],
            }],
        }
        game = live_feed.schedule_game(event, {"201", "333"})
        self.assertEqual(game["week"], 31)
        self.assertTrue(game["fbs"])

    def test_new_fixture_sync_is_idempotent(self):
        fixtures = {"season": 2026, "fetchedAt": "old", "games": []}
        live = {"season": 2026, "updatedAt": "new", "games": [{
            "id": "1", "date": "2026-12-18T00:00Z", "week": 31,
            "home": "1", "away": "2", "homeName": "Home", "awayName": "Away",
            "neutral": False, "status": "STATUS_SCHEDULED", "completed": False,
            "timeValid": True, "fbs": True, "source": "ESPN",
        }]}
        self.assertEqual(sync_new_fixtures.sync(fixtures, live), 1)
        self.assertEqual(sync_new_fixtures.sync(fixtures, live), 0)
        self.assertEqual(fixtures["games"][0]["week"], 31)
        game = live["games"][0]
        game.update(away="3", awayName="Resolved", neutral=True)
        self.assertEqual(sync_new_fixtures.reconcile(fixtures, live), (0, 1, False))
        self.assertEqual(fixtures["games"][0]["away"], "3")
        game.update(completed=True, hs=3, status="STATUS_FINAL", **{"as": 7})
        self.assertEqual(sync_new_fixtures.reconcile(fixtures, live), (0, 0, False))
        self.assertEqual(sync_new_fixtures.reconcile(fixtures, live, True), (0, 1, False))
        self.assertEqual(sync_new_fixtures.reconcile(fixtures, live, True), (0, 0, False))
        game.update(week=14)
        self.assertEqual(sync_new_fixtures.reconcile(fixtures, live), (0, 1, True))


if __name__ == "__main__":
    unittest.main()
