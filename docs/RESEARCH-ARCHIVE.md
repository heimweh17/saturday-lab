# Weekly research input archive

Saturday Lab's public site remains on `main` / `gh-pages`. The source archive lives on the separate `research-archive` branch. It never replaces published predictions or changes the weekly model specification.

## How it works

1. After the weekly v6 refresh builds its snapshot, `analytics/archive_model_inputs.py capture` copies the exact operational core, advanced and roster source bytes, the source retrieval manifest, the production model config, and the generated season, manifest, model report, fixtures, live feed, box and period JSON into a transfer folder. Every file gets a SHA-256 and size in `archive.json`; the record also includes the GitHub run ID, code SHA, source retrieval time, capture time, model version and snapshot-through cutoff. This happens **after** any source quarantine in `weekly_refresh.py`, so it captures what the model actually read.
2. The weekly workflow uploads the folder as a seven-day GitHub Actions artifact named `weekly-model-inputs`. Capture and upload are `continue-on-error`, so an archive failure cannot block rankings or the public site.
3. On a successful weekly publication, `.github/workflows/archive-weekly-model-inputs.yml` downloads that exact run's artifact. It rejects an incorrect run ID, path traversal, duplicate paths, malformed hashes and corrupt bytes. It then writes immutable `snapshots/<season>/<run-id>.json` and content-addressed `objects/<first-two-hex>/<sha256>` to `research-archive`. Identical source files across weeks are stored only once by hash.
4. The archive Action has its own concurrency group and commits only to `research-archive`. It does not rebuild, deploy or write public site data. A failed archive Action can be rerun manually with the same successful weekly run ID while its transfer artifact is still available. Installing the same run twice is idempotent.

The branch can be inspected at `https://github.com/heimweh17/saturday-lab/tree/research-archive`. A snapshot's manifest is `snapshots/2026/<run-id>.json`. The corresponding weekly publication run is `https://github.com/heimweh17/saturday-lab/actions/runs/<run-id>`.

## Restore an exact input set

Check out both `main` and `research-archive`, then run:

```bash
python analytics/archive_model_inputs.py verify \
  --archive /path/to/research-archive \
  --snapshot /path/to/research-archive/snapshots/2026/RUN_ID.json
python analytics/archive_model_inputs.py restore \
  --archive /path/to/research-archive \
  --snapshot /path/to/research-archive/snapshots/2026/RUN_ID.json \
  --destination /empty/output/directory
```

Restored `operational/core`, `operational/advanced`, and `operational/roster` are the model inputs. `model/` holds the published configuration and generated output from the same run. The recorded `codeSha` identifies the code checkout used by that run. Restoring does **not** overwrite the active `analytics/production-cache` or the website.

## Limits and monitoring

- The first authentic archive begins with the next successful weekly publication. Past source vintages were not saved, so historical source files cannot be truthfully reconstructed from today's upstream download. The December 2026 retrospective model studies therefore remain labeled as such.
- A seven-day Actions artifact is only a transfer mechanism. Permanent storage is the archive branch. GitHub's artifact retention is limited, so rerun a failed archive job promptly. See [GitHub's artifact-retention documentation](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository).
- Watch the `Archive weekly model inputs` Action after each weekly publication. If the primary publication succeeds but the archive Action fails, rankings are still valid; the missing research snapshot should be repaired by rerunning the archive Action for that publication run ID. Do not mistake the mere presence of a seven-day transfer artifact for a permanent archive.
- The source itself may have been revised before the weekly fetch. The archive proves what Saturday Lab used at that instant, not when SportsDataverse first produced or revised a row.
- The bundled live JSON is the copy present at weekly publication. Hourly ESPN live-score checks between publications are not individually archived; game facts continue to follow the existing live-feed clock.

Tests: `python -m unittest discover -s analytics -p test_archive_model_inputs.py -v`.
