# V6 structural study blueprint

This file records hypotheses **before** inspecting their results. Production data and coefficients remain fixed. The study uses the operational source cache through the last complete FBS week, rebuilding all candidate team states from games before each target week. All target-year logistic coefficients are fitted only on earlier years.

## Hypotheses

1. Split the scoring-strength difference into offensive and defensive strength differences. A common coefficient is the v6 baseline; separate coefficients test asymmetric predictive persistence.
2. Add an antisymmetric offense-versus-opponent-defense interaction, testing complementarity beyond scalar strength.
3. Let the existing observed-passer efficiency effect interact with pregame observed-passer experience, testing whether a well-sampled passer signal is more durable.
4. Modulate team-strength gap by pregame game sample count, testing whether small samples should create less extreme probabilities.
5. Allow the first-down and rush-EPA feature contribution to vary with pregame sample count, testing whether these efficiency proxies mature at different rates.
6. Add signed nonlinear rest buckets. Prior audit found little benefit; this is a replication check on more 2026 games.

## Rating-state sensitivity

Rebuild **the entire pregame rating history** with one change at a time, always refitting the same broad logistic bundle on earlier seasons. Test carry 0.45 and 0.85 (baseline 0.65); score-rating ridge 1 and 4 (baseline 2); capped 28-point margins and 28-point residual smoothing (baseline raw); opponent mismatch weighting instead of uniform; recruiting prior 0 and 8 (baseline 4). These are fixed before results. Compare 2023–24, 2025 and 2026 Weeks 4–13 and keep the same game set. State runs using updated operational sources are retrospective and cannot overwrite frozen website archives.

## Additional game-derived inputs

The existing advanced per-game source has well-covered variables not used by v6. Build opponent-adjusted pregame team states for **line yards per carry**, **negative rushing stuff rate**, **non-explosive pass EPA**, **non-explosive rush EPA**, and **rushing power success rate**. Each target week's state uses completed prior weeks only. Test one added state at a time, a trench pair, and a non-explosive pass/rush pair; refit logistic coefficients only on earlier seasons. These are new predictors, not new data feeds. If a source value is absent, preserve missingness in rating fitting; never treat it as a zero performance. Any apparent gain requires evidence on both 2025 and 2026 and must clear the full v6 audit gate before promotion.

## Nonlinear benchmark

As an exploratory ceiling check, train a shallow histogram gradient-boosted classifier on the same pregame feature matrix, augmented with team-swapped/negated examples. Symmetrize each prediction as `(P(x) + 1 - P(-x)) / 2`. Test a small, prespecified depth/iteration/leaf grid on 2023–24; verify the chosen setting on 2025 and 2026. This benchmark need not produce a scalar transitive ranking, so good probability results alone would **not** qualify it for publication as a replacement for v6.

Fit each candidate with its baseline v6 terms using a nonnegative strength-coefficient constraint and ridge penalty. Keep venue and rest treatment otherwise unchanged. Tune any small candidate grid on 2023–24, confirm on 2025, and only then inspect 2026 Weeks 4–13. Report paired Brier/log loss, accuracy, calibration and week-block uncertainty. Do not promote a candidate from an isolated slice or a tiny retrospective difference. A model that changes ranking semantics requires a separate ranking audit.

The operational 2026 source can have postgame corrections to earlier advanced statistics. This study is a retrospective diagnostic, not a sealed historical forecast. The archive's truly frozen probabilities are a separate benchmark.
