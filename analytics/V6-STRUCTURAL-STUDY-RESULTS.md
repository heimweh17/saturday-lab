# V6 structural study, December 2026

**Decision: retain published v6.** The research found a plausible trench-play signal but no candidate cleared a robust promotion case. The production model, archived forecasts, rankings, and site are unchanged.

## Research basis

Public work motivated the hypotheses rather than supplying labels: [Coleman's college-football metamodel study](https://journals.sagepub.com/doi/full/10.1177/22150218251365223) tests combinations of independently posted ratings; [Skripnikov's complementary-unit study](https://arxiv.org/abs/2210.12519) motivates offense/defense interactions. [SportsDataverse's cfbfastR dataset catalog](https://github.com/sportsdataverse/cfbfastR) shows public play-level, team and advanced sources, and [CFBD's availability table](https://api.collegefootballdata.com/data-availability) documents returning production, transfers, talent and weekly ratings. We did not import live roster or transfer data without verified pregame publication timestamps. This round used five **new predictor columns** already present in Saturday Lab's advanced per-game source; it did not add a second production feed.

The [blueprint](V6-STRUCTURAL-STUDY.md) was written before running the structural, rating and new-input tests. Each target year's coefficients train only on earlier seasons. Each game uses opponent-adjusted team state from completed prior weeks. The comparison is retrospective: upstream can revise EPA and box statistics later. The live site's frozen pregame forecasts remain a separate benchmark.

## Experiment families

| Family | Variations actually run | Main finding |
|---|---|---|
| Strength architecture | 7 alternatives: separate scoring offense/defense; complementary matchup; passer experience interaction; sample uncertainty; efficiency sample response; nonlinear rest; combined split/passer | No consistent gain; changes to pooled loss were small and often changed sign between years. |
| Rating construction | 9 alternatives: carry .45/.85; scoring ridge 1/4; capped or residual-smoothed margin; opponent mismatch weight; talent prior 0/8 | Carry .85 helped 2026 (0.571449 versus 0.573732 rebuilt v6) but worsened 2023–24 and 2025. No stable replacement. |
| Additional game-derived inputs | 5 individual metrics plus trench and non-explosive bundles | Line yards per carry is the strongest follow-up candidate. Rushing stuff rate helped 2026 but regressed 2023. Non-explosive rush EPA helped 2023–25 but hurt 2026. |
| Nonlinear benchmark | 8 symmetric shallow gradient-boosting configurations | Best selected configuration: 0.538740 on 2023–24, 0.534058 on 2025, 0.571443 on 2026. Linear rebuilt v6: 0.536245, 0.529996, 0.573732. Nonlinear model loses historical years; it also lacks the site's scalar ranking semantics. |

All log losses are lower-is-better. Structural and rating experiments used the same current operational cache and 2023–25 full seasons plus 2026 Weeks 4–13 (607 FBS games). Scripts: [`v6_structural_study.py`](v6_structural_study.py), [`v6_rating_sensitivity.py`](v6_rating_sensitivity.py), [`v6_new_inputs_study.py`](v6_new_inputs_study.py), [`v6_candidate_audit.py`](v6_candidate_audit.py), [`v6_nonlinear_benchmark.py`](v6_nonlinear_benchmark.py). Detailed machine-readable results are in the gitignored `analytics/production-cache/` directory.

## Closest candidate: opponent-adjusted line yards

The new statistic describes rushing progress near the line and is fitted as an offense/opponent-defense unit rating from **past** games, using the same v6 ridge state construction. It adds one nonnegative coefficient to the broad logistic model. Each annual model refits on prior seasons only.

| Evaluation | Rebuilt v6 log loss | + line yards log loss | Rebuilt v6 Brier | + line yards Brier | Accuracy, v6 → candidate |
|---|---:|---:|---:|---:|---:|
| 2023 | 0.528216 | 0.529137 | 0.177903 | 0.178215 | 73.74% → 73.11% |
| 2024 | 0.544214 | 0.542993 | 0.185582 | 0.184955 | 70.43% → 70.55% |
| 2025 | 0.529996 | 0.527333 | 0.178817 | 0.177635 | 73.27% → 73.39% |
| 2026 W4–13 | 0.573732 | 0.573145 | 0.195730 | 0.195287 | 70.51% → 71.00% |
| 2023–25 pooled | 0.534139 | 0.533140 | 0.180766 | 0.180262 | 72.48% → 72.35% |

The pooled 2023–25 log-loss improvement is **0.000999**, below the prior durability audit's 0.0015 promotion threshold; 2023 regresses. A season-week block bootstrap favors line yards in about **97.4%** of 2023–25 resamples, but only **60.6%** of 2026 Weeks 4–13 resamples. The 2026 95% interval for candidate-minus-baseline log loss is **[-0.004834, +0.004004]**. The 2026 improvement amounts to roughly three additional picks and is not a reliable prospective advantage.

The 2023–24 selection-stage best of the five single new metrics was **non-explosive rush EPA** by a tiny margin (0.536032 versus 0.536091 for line yards); it worsened 2026 from 0.573732 to 0.574562. Choosing line yards after seeing 2025–26 is exploratory selection, not an untouched test. This is another reason to hold it rather than promote it now.

As an extra check, we used the Week 13 end-state to forecast the **10 conference-title games** present in the December 7 live feed. Both rebuilt v6 and the line-yards candidate picked 8 winners; log loss was 0.578230 and 0.569745 respectively. This adds a favorable observation for line yards, but ten games are too few to resolve the 2023 regression or the broad 2026 bootstrap interval. No title result entered the pregame state.

## Source-revision and publication boundary

The reconstructed v6 probability differs from the site's sealed 2026 pregame probability by mean **0.00258**, 95th-percentile absolute difference **0.00735**, and maximum **0.02046** across the 607 games, because this replay uses revised operational sources. Consequently all candidate deltas above compare against the **same rebuilt v6**, never against a frozen forecast built from different source vintages. The sealed production v6 scored 0.574168 log loss and 70.68% accuracy on these games; it has not been rewritten.

The strongest next research design is to pin each source as it existed at every weekly publication, then prospectively compare v6 with line yards over a new season or reserved late-season games. Verify timestamped returning-production and quarterback/roster changes before adding them. Continue to treat official FPI and market lines as external diagnostics, not as hidden training targets.
