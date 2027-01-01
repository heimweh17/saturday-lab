import type { Team } from "@/app/types";
import type { LiveGame } from "./live-feed";
import { modelPredict, type Model } from "./model";

type Match = Pick<LiveGame, "date" | "neutral" | "home" | "away" | "status" | "completed" | "pregame">;

// Always orient from away to home. Match the feed writer's snapshot-based rest
// dates so a missing live file doesn't change the odds shown across pages.
export function scheduledAwayChance(game: Match, away?: Team, home?: Team, model?: Model | null) {
  if (game.completed || game.status !== "STATUS_SCHEDULED") return null;
  if (game.pregame) return 1 - game.pregame.homeWinProbability;
  if (!model || !away?.modelState || !home?.modelState || away.id !== game.away || home.id !== game.home) return null;
  return modelPredict(away.modelState, home.modelState, game.neutral ? 0 : -1, model, game.date).probability;
}
