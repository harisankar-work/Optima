# Test coverage and execution

The start-of-audit working tree retained the existing exhaustive tests and mobile correction. The clean baseline copy was frozen before the audit changes and installed with `npm ci`.

| Execution | Baseline | Local audit candidate |
| --- | ---: | ---: |
| Vitest | 42 passed, 0 failed, 0 skipped | 101 passed, 0 failed, 0 skipped |
| Playwright Chromium | 17 passed, 0 failed, 0 skipped | 30 passed, 0 failed, 0 skipped |
| TypeScript and Vite production build | Passed | Passed |
| npm audit | 0 advisories reported | No dependency changes |
| GitHub CI | Success for pushed `6999b13` | Local changes outside the last pushed commit |

Use `npm test`, `npm run build`, and `CHROMIUM_PATH=/usr/bin/chromium npm run e2e`. The unit script explicitly includes every unit test file. Playwright discovers the browser specs automatically. The test suite used disposable contexts and intercepted only local worker/WASM requests for failure injection. No browser data from an actual user profile was inspected or cleared.

| Area | Tested paths |
| --- | --- |
| App navigation and editing | Overview, all library routes, workspace tabs, settings, blank projects, template selection, method switching, numeric validation, search and keyboard focus |
| Solving and decision support | All implemented families, feasibility statuses, traces, visualization, stale results, RHS scenario comparison, independent agreement, unavailable WASM, worker error and retry, cancellation |
| Data and privacy | CSV, XLSX and JSON downloads and restores, unsupported types and malformed or oversized files, valid import after failure, inert markup-like labels, same-origin network observers, fresh-profile scenario restore, independent CSV and OOXML decoding, history, duplicates, deletion, guarded multi-tab writes and storage denial |
| Learning and accessibility | Practice hint, correct answer, reload persistence. Axe scans across all nine main routes and six workspace panels. Checks for keyboard dialog focus and hash-safe skip navigation |
| Deployment and offline | Static build output, hash routes, service worker cache and offline WASM, GitHub Pages-style subpath, live deployment fixtures and asset availability |
| Browser scope | Automated Chromium. Firefox’s profile launch and WebKit’s missing host libraries blocked verification in this environment. iOS Safari, physical touch devices and assistive-technology sessions remain unverified |

Proofs are finite. Additional coverage would increase confidence in hard branch-and-bound cases, the full practice question stream, hostile Office files within the documented import limits, service-worker upgrades with multiple open tabs, corrupt and quota-exhausted storage, and chart equality or unbounded cases across engines.

## Stabilization release gate

| Execution | Final local candidate |
| --- | --- |
| Vitest | 111 passed, 0 failed, 0 skipped |
| Playwright, Google Chrome for Testing 159.0.8154.6 | 33 passed, 0 failed, 0 skipped |
| Chrome cached upgrade | Previous production assets upgraded to the candidate on one origin, retained the stored project and scenario, and solved offline |
| TypeScript and Vite production build | Passed |
| npm audit and third-party notices | 0 advisories reported and runtime notices verified |

The stabilization gate covers Chrome as requested. Keyboard navigation and automated accessibility scans passed in Chrome. Screen-reader testing remains unverified. Public validation of the candidate follows authorized deployment.
