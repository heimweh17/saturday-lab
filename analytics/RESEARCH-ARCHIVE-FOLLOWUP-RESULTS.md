# Follow-up after establishing the weekly input archive

**Decision: retain v6.** This is retrospective work on revised operational sources, before the new prospective archive has produced its first authentic weekly snapshot. No candidate is authorized for automatic publication.

The prespecified questions are in [the follow-up plan](RESEARCH-ARCHIVE-FOLLOWUP.md). Each year's logistic fit uses only prior seasons and each team state uses games before the target week. Evaluation uses 2023–24 for selection, 2025 for confirmation, 2026 Weeks 4–13 for the current-season check, and ten conference-title games as a very small supplemental check. All candidates share the same rebuilt input vintage; the sealed site's predictions are never overwritten.

## Line play, regularization and roster context

Log loss is lower-is-better:

| Candidate | 2023–24 | 2025 | 2026 W4–13 | 2026 accuracy |
|---|---:|---:|---:|---:|
| Rebuilt v6 | 0.536245 | 0.529996 | 0.573732 | 70.51% |
| Line yards, ridge 1 | 0.536091 | 0.527333 | 0.573145 | 71.00% |
| Line yards, ridge 10 | 0.536279 | 0.528094 | 0.572846 | 71.17% |
| Line yards, ridge 50 | 0.538024 | 0.530889 | 0.572556 | 71.00% |
| Line yards **instead of** rush EPA | 0.536084 | 0.526963 | 0.573145 | 71.00% |
| Line yards + rushing stuff rate | 0.536294 | 0.527304 | 0.572933 | 71.00% |
| Line yards + returning production | **0.531053** | **0.522352** | 0.577017 | 71.17% |
| Line yards + sample response | 0.537030 | 0.527857 | 0.573459 | 70.84% |
| Returning production only | 0.531455 | 0.525111 | 0.577761 | 70.68% |

Increasing ridge strength looks good if one looks only at 2026, but ridge 50 worsens both selection and 2025 confirmation. Replacing rush EPA with line yards barely changes 2026 and improves 2025; this is evidence of overlapping information, not a clear replacement decision. Sample-dependent amplification of the line-yards signal did not help.

The forward-looking returning-production summary is the largest historical improvement but fails on the current season. The line-yards-plus-returning version is worse than line yards alone by **0.003872** log loss in 2026 Weeks 4–13. It is especially poor in Weeks 4–8 (0.597854 versus 0.585656 for line yards alone), while doing slightly better in Weeks 9–13 (0.558329 versus 0.561924). This establishes an unstable year/stage pattern, not the cause. The already published durability audit also rejected promotion of returning-production variants. A portal or roster-turnover explanation remains a hypothesis until verified timestamped player movement/participation data can test it.

On the ten conference-title games, rebuilt v6, line yards and line yards-plus-returning all selected 8 winners. Their log losses were 0.578230, 0.569745 and 0.567366. Ten games cannot override the larger 2026 regular-season failure or the previous-season selection rule.

The most defensible next step is to use the new permanent weekly input snapshots to run **v6 and a predeclared line-yards challenger in parallel without publishing the challenger**. Record both forecasts before kickoff and compare across a new season. The archive system intentionally does not change the production ratings, probabilities, or website while this evidence accumulates.
