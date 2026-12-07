# Optima production and mathematical audit

## Executive result

The **live deployment is NOT READY**. The **local candidate is READY WITH LIMITATIONS**, with a rating of **87.7/100**. All 11 live templates returned their known objectives. A mixed-scale model separately reproduced a verified but incorrect result in production, so ordinary-template success does not clear the release gate. The audit changed source and tests locally. It did not push, merge, or deploy.

See [release stabilization](RELEASE_READINESS.md#stabilization-update) for the subsequent candidate and authorization gate.

## Baseline and candidate

- Branch `main`, SHA `6999b13aa212dbdc2d989e8f6a224402820c3855`. The baseline working tree already had the responsive action-wrap correction plus exhaustive and expanded scenario tests. Node 24.22.3 and npm 11.19.1.
- Isolated `npm ci`, baseline build and 42 unit tests passed. The baseline browser suite passed 17 tests, with zero skipped in either suite. A system Chromium executable served the baseline browser run, and Playwright’s pinned Chromium download was also exercised during setup.
- Production Vercel deployment `dpl_FyzanrWdH5Yh26WRdzBWYnNJBV8Y`, source `233a474`, served bundle `index-BEBWYR8t.js`. The latest GitHub CI for `6999b13` passed. GitHub Pages is configured as an optional manual release target.
- Candidate unit tests passed 101 checks. TypeScript and the production build passed. All 30 final Chromium tests passed, with zero failures or skips across the two suites.

## Findings and verification

| Severity | Confirmed | Candidate correction |
| --- | ---: | --- |
| P0 | 5 | Mixed-scale false verification, impossible constant constraints, tiny-balance zero-flow certification, hidden binary scenarios, and stale-tab data loss |
| P1 | 4 | Sensitivity tied to the wrong corner, stale recommendations/printing, unrestorable oversized backups, and misleading plot annotations |
| P2 | 3 | Search keyboard flow, skip-link routing, and PDF model omission |
| P3 | 0 | No entries classified P3 |

The independent mathematical layer used exact known answers, exhaustive small-matrix or lattice enumeration, pivot replay, and HiGHS checks. The tested LP, transportation, assignment and integer cases matched their expected objectives or statuses after correction. Assets were served correctly on Vercel. A fresh offline visit failed as expected, while a cached local subpath could reopen a saved project, solve and export CSV offline. A hosted Chromium SSL trust error prevented direct service-worker registration. The exact deployed file set was also tested offline under localhost.

Automated accessibility checks returned no violations on the scanned states. The network audit observed same-origin static requests only during a controlled import, solve and export. The production and development dependency audit returned zero advisories at execution time. The evidence is limited to the sampled states and workflows.

## Files changed

- Core mathematics and verification in `src/core/lp.ts`, `integer.ts`, `matrix.ts`, `models.ts` and `verification.ts`.
- State and file integrity in `src/core/storage.ts`, `files.ts` and `src/ui/App.tsx`.
- Reports, charts and focus handling in `src/ui/Workspace.tsx`, `Plot.tsx` and `src/style.css`.
- Regression specs under `tests/`, the Vitest script in `package.json`, the reproducible measurement probe in `scripts/qa-probe.mjs`, and the QA documentation.

## Evidence

- [Confirmed defects and reproductions](BUG_REPORT.md)
- [Coverage and execution](TEST_COVERAGE.md)
- [Independent fixtures and trace checks](MATHEMATICAL_VALIDATION.md)
- [Performance samples and methodology](PERFORMANCE_REPORT.md)
- [Rendered UI and accessibility findings](UI_UX_REVIEW.md)
- [Readiness and weighted scoring](RELEASE_READINESS.md)
- [Resume the audit](PROGRESS.md)

Representative screenshots, validated PDF, and offline Playwright trace are outside the repository at `/workspace/optima-qa-artifacts`.
