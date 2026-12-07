# Release readiness

## v0.2.0 release gates

- The final candidate audit found page-wide overflow in the LP, integer, transportation and assignment editors at 320 and 390 CSS pixels. The fix contains the accessible table headers inside each scroll region. The local patched audit passed 171 unit and integration tests, 51 Chromium tests and nine focused WebKit checks.
- Require GitHub Actions and a Vercel preview build for the exact release head. If authenticated browser access to the preview is unavailable, verify the local production build and compare it with the protected deployment evidence for that commit. Keep preview protection active.
- Require public smoke verification of seven solver families, 27 templates, the exact mixed-scale objective of 1, narrow editor reflow, saved projects and scenarios, offline operation and a returning browser service-worker update before publishing the GitHub release. The [v0.2.0 release record](https://github.com/harisankar-work/Optima/releases/tag/v0.2.0) records the deployed commit and test outcomes.
- Firefox compatibility, physical-device layouts and hands-on screen-reader testing remain unverified and deferred. Chromium viewport emulation and automated accessibility checks cover the audited paths.

## Phase 1 production record

See the [v0.2.0 release assessment](V0.2_RELEASE_CANDIDATE.md) for the expanded candidate and current preview gates.

**Production verdict: READY WITH LIMITATIONS.** The existing Vercel integration deployed the release merge `25d3fa86515b7a34c960eeafb97dbe5bc25081d7` to [Optima production](https://optima-drab.vercel.app/). The verified [release deployment](https://vercel.com/harisankar-dev/optima/KccwGxDddAupsSoUy3q8bAew7o7P) served `assets/index-Cy_mpJvX.js`. The preceding production deployment `dpl_7NV5sKKCA5UrpJe2QQFgu1iQyXbC` served `assets/index-BEBWYR8t.js` and had the known mixed-scale defect.

- The user confirmed the protected preview checklist for `ab59e9c6554c57393e7a905fb136c6781627d5f8`. GitHub Actions and Vercel checks passed on [PR #1](https://github.com/harisankar-work/Optima/pull/1). The release merge has the same Git tree as the preview candidate. [Main CI passed](https://github.com/harisankar-work/Optima/actions/runs/47763173718).
- Automated public Chrome smoke testing verified that the original mixed-scale model returned exactly 1 with solver agreement. All 11 business templates passed with expected objectives across continuous LP, integer programming, transportation and assignment. A saved project and scenario persisted across reload, and offline solving returned 1,000. The online workflows produced no browser console errors.
- A same-origin Chrome replay used the exact previous and current production assets. After a full reload, the new service worker took control and the earlier project and scenario reopened and solved offline. The first public attempt changed the URL fragment without reloading the document. The corrected replay explicitly reloaded after the worker changed.
- The local suite passed 111 unit and integration tests and 33 Chrome tests, and six targeted WebKit tests passed. Firefox crashed before opening a page in the Cloud runner. Public smoke coverage was Chrome, and screen-reader behavior and extreme numerical scales remain outside the verified envelope.

## Stabilization evidence

- Fixed [OPT-013 and OPT-014](BUG_REPORT.md) in addition to the 12 earlier audit findings. The release fixtures include the original exact optimum of 1, near-zero and mixed-unit objectives, close bounds, degenerate and alternate points, and 32 deterministic cases using binary-rational expected objectives.
- Continuous verification now checks original-unit primal residuals from both engines and compares the verified objective with a dual bound from the scaled model. The mixed-integer path independently validates feasibility and objective agreement and marks very small scaled terms as uncertain. These are finite-precision checks, with difficult or ill-conditioned models still subject to uncertainty.
- Legacy IndexedDB records remain readable and revision writes stay atomic. Existing scenario inputs and historical records are preserved. The comparative result requires a current verified baseline.
- Final local release checks cover 111 automated mathematical and application tests and 33 Playwright tests in Google Chrome for Testing. A same-origin upgrade from the exact cached production assets retained the saved project and scenario, loaded the new assets, and solved offline with the expected objective of 1,000. The original production regression returned a verified objective of 1 in the local browser gate.
- The dependency audit reported zero known advisories. Runtime license metadata matches the distributed notices, covering MIT, ISC and SIL OFL 1.1. The candidate uses the original dependencies and Vercel project.

See [test coverage](TEST_COVERAGE.md) for the audit and stabilization suites. The calibrated score is retained because the production checks confirm the expected behavior within the audited scope.

## Release scores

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
| **Weighted** | **100%** | **87.7** | **Audited release envelope** |
