# Release readiness

| Build | Verdict | Evidence |
| --- | --- | --- |
| Live Vercel deployment | **NOT READY** | The mixed-scale model returned and verified 0 against the known optimum of 1. The live site uses the earlier deployment, which passed its business templates while still containing a mathematical blocker. |
| Local audit candidate | **READY WITH LIMITATIONS** | Regressions cover the five P0 findings. Chromium, build, and mathematical validation support the tested solver envelope. Wider browser, assistive-technology and extreme-scale validation remain open. |

## Stabilization update

The currently served production entry is `assets/index-BEBWYR8t.js`. Its previous and current release identity remains the audited deployment `dpl_FyzanrWdH5Yh26WRdzBWYnNJBV8Y`, built from `233a474`. The local candidate is staged on `release/qa-stabilization` with base `6999b13aa212dbdc2d989e8f6a224402820c3855`; its JavaScript entry is `assets/index-Cy_mpJvX.js`. The live verdict has not changed.

- Fixed [OPT-013 and OPT-014](BUG_REPORT.md) in addition to the 12 earlier audit findings. The release fixtures include the original exact optimum of 1, near-zero and mixed-unit objectives, close bounds, degenerate and alternate points, and 32 deterministic cases using binary-rational expected objectives.
- Continuous verification now checks original-unit primal residuals from both engines and compares the verified objective with a dual bound from the scaled model. The mixed-integer path independently validates feasibility and objective agreement and marks very small scaled terms as uncertain. These are finite-precision checks, with difficult or ill-conditioned models still subject to uncertainty.
- Legacy IndexedDB records remain readable and revision writes stay atomic. Existing scenario inputs and historical records are preserved. The comparative result requires a current verified baseline.
- Final local release checks cover 111 automated mathematical and application tests and 33 Playwright tests in Google Chrome for Testing. A same-origin upgrade from the exact cached production assets retained the saved project and scenario, loaded the new assets, and solved offline with the expected objective of 1,000. The original production regression returned a verified objective of 1 in the local browser gate.
- The dependency audit reported zero known advisories. Runtime license metadata matches the distributed notices, covering MIT, ISC and SIL OFL 1.1. The candidate uses the original dependencies and Vercel project.

See [test coverage](TEST_COVERAGE.md) for final engine-specific results. The previous calibrated score is retained until public verification and wider platform evidence are available.

## Local candidate scores

The ratings are audit judgments for the tested envelope. They give higher weight to observed correctness, persistence and recovery, and reduce confidence where the audit sampled only a subset. The weighted score is not a substitute for the P0 gate.

| Category | Weight | Score | Basis |
| --- | ---: | ---: | --- |
| Mathematical correctness | 30% | 93 | Known answers, 31,008 exhaustive small cases, seeded checks, sensitivity re-solves and strengthened verification. Extreme scales remain bounded. |
| Functional reliability | 20% | 91 | Verified primary flows, recovery, imports, cancellation and storage conflict handling. Multiple browser engines remain unverified. |
| UI and UX | 15% | 85 | Fourteen rendered breakpoint/theme combinations and practical user-flow review. Dense educational views still need real learner feedback. |
| Performance | 10% | 79 | Bounded test profiles remained usable. WASM dominates first-load size and complex models need more profiling. |
| Accessibility | 10% | 78 | Axe and keyboard checks across primary screens. Screen readers, touch feedback and browser zoom remain unverified. |
| Security and privacy | 10% | 88 | No current npm advisories, observed local model data, parser guards and defensive verification tests. No broad penetration test or complete storage fault matrix. |
| Maintainability | 5% | 87 | Separate solver and verifier layers, TypeScript, deterministic tests and resumable documentation. Numerical tolerance policy needs a wider explicit envelope. |
| **Weighted** | **100%** | **87.7** | **Local candidate only** |

## Authorization gate and public smoke tests

1. After authorization, commit and push the staged branch and open the prepared draft pull request. Merge only after review, CI and authorization.
2. Deploy the approved Git commit to the existing Vercel project. Confirm the exact source, production asset hash and service-worker behavior in separate fresh and previously cached contexts. Preserve user data and the existing origin.
3. Run the original regression against the deployed URL using `OPTIMA_TEST_BASE_URL=https://optima-drab.vercel.app/ npx playwright test tests/release-migration.spec.ts --grep "browser release gate"` with a browser that trusts the production certificate. Confirm a verified objective of 1.
4. Exercise the 11 template models, solver families, traces, independent and uncertain statuses, sensitivity, saved projects/scenarios, exchange formats, responsive layout, offline recovery, console/network behavior and reference timings in the public build. Retain the verified deployment identity and the previous deployment identity for rollback assessment.

The stabilization browser gate covers Chrome only. Screen-reader testing remains unverified. The existing deployment retains the original critical regression until an approved release passes the public browser gate.
