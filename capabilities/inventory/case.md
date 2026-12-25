# Case app analytics inventory (C2)

Source: `avi33tbtt/VibeRounds-Case-Based-Clinical-Analytics-App` at `97083aa`. Details: [case.json](case.json).

Observed by running the app on 20 synthetic cases.

- **24 analytics**, run with `POST /api/case-analytics/run` (`id`, `cases`, `mode`, `args`).
- **All 24 are patient-level**: every one returns a `Case` column. None of their output may reach a model (R8).
- Works on a basket of 1–20 cases, so it is for case exploration, not cohort statistics.
- `what-changed` needs `args.since`. Other optional arguments exist and are not listed here.
- Analytics installed from Marketplace profiles can add to this list at run time; none were installed.
