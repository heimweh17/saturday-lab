# V6 follow-up: end-of-regular-season calibration experiments

**Decision: retain v6.** This study changes no published model coefficient, forecast, ranking, or site file.

## Scope and protocol

Run `python analytics/v6_followup_experiment.py`. The script reads archived pregame probabilities and score-component estimates from `public/data/2023.json` through `2026.json`. It writes nothing. The 2026 evaluation covers the 607 FBS games in Weeks 4–13, after the versions were established. The source archive currently ends at Week 13. Conference-title games are excluded from this common-data audit.

Calibration candidates are fitted on 2023–24 (1,414 games) with ridge penalty 10. The 2025 season (685 games, through Week 13) is a confirmation set. The 2026 Weeks 4–13 outcomes are a later-season diagnostic, not a tuning target. These earlier years were examined during prior model development, so this is **retrospective evidence**, not a pristine experiment. No school-specific rules are used.

Tested information and hypotheses: the old scoring-model expected margin as an additional signal; late-season logit response; extreme-favorite confidence; expected scoring total as a pace interaction; venue correction; combinations of those terms; fixed confidence shrink/expansion; and probability blending with the score component. The previously published home-field, feature-overlap, and roster-durability audits provide additional, separately recorded tests.

## Main results

Numbers below are log loss (lower is better); accuracy is shown for 2026. All candidates start with the archived v6 probability and adjust it, so they can be tested without rebuilding the ratings pipeline.

| Candidate | 2023–24 selection | 2025 confirmation | 2026 W4–13 | 2026 accuracy |
|---|---:|---:|---:|---:|
| **v6** | 0.527932 | 0.521635 | **0.574168** | **70.68%** |
| Score residual, fitted | **0.525493** | **0.519233** | 0.576401 | 70.18% |
| Late-season response, fitted | 0.527538 | 0.520854 | 0.574443 | 70.68% |
| Extreme-confidence term, fitted | 0.526897 | 0.521580 | 0.574728 | 70.68% |
| Expected-score pace interaction, fitted | 0.527767 | 0.521998 | 0.575054 | 70.68% |
| Score residual + venue, fitted | 0.525431 | 0.519686 | 0.576265 | 69.69% |
| Score residual + pace, fitted | 0.525229 | 0.519604 | 0.577500 | 70.02% |
| v6 with 0.9 logit temperature | 0.530579 | 0.524246 | 0.574053 | 70.68% |
| v6 with 1.1 logit temperature | 0.527190 | 0.520956 | 0.576090 | 70.68% |
| Reduce venue logit by 0.05 | 0.528142 | 0.522958 | 0.573955 | 70.02% |

The fitted venue residual is -0.0017, essentially zero. The tiny 2026 gain from lowering venue or global confidence reverses on 2025 and has weak week-block bootstrap support. For a -0.05 venue correction, only about 60% of 2026 week-block resamples favor it; the 95% loss-difference interval is [-0.001933, +0.001568]. The 0.9 temperature has about 51% support on 2026 week blocks and worsens 2025 materially. Thus neither is an actionable improvement.

The score-residual correction is the most informative failed candidate: it improves 2023–25, but worsens 2026 by 0.002233 log loss and loses three correct picks. This suggests the score component's incremental value is not stable enough to add to the production probability model.

## Diagnostics and next test

In 2026 Weeks 4–8, a 0.9 confidence temperature lowers log loss from 0.590539 to 0.588873; in Weeks 9–13 it increases loss from 0.559484 to 0.560762. The 80–90% favorite band (111 games) remains the clearest calibration question, but a blanket confidence adjustment is not supported. A more useful future test would be a predeclared, multi-season audit of roster/quarterback changes and late-season team-state responsiveness using verified pregame sources, with a new season reserved for confirmation.

The outcome is to keep the published v6 unchanged. Small differences found after trying many candidates are not sufficient to promote a new model.
