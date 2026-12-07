# Changelog

## 0.2.0

- Fixed page-wide overflow in the linear, integer, transportation and assignment editors at 320 and 390 CSS pixels. Wide coefficient tables scroll inside the editor and retain their accessible headers.

- Added symmetric, asymmetric, and Euclidean travelling salesman models with exact search, independently checked subtour constraints, bounded heuristics, route traces, and six worked templates.

- Added interactive network editing, seven worked templates, shortest paths, spanning trees and forests, maximum flow and cut analysis, and independently checked minimum-cost flow.

- Added a local Project Management workspace for CPM, PERT and deadline-based project crashing, with independently checked results, activity traces, Gantt and precedence charts, and worked examples.

## Production stabilization (2026-12-07)

- Strengthened verification with independent primal residuals, original-unit objective checks and continuous dual bounds. Poorly resolved results show numerical uncertainty.
- Fixed incorrect optima and slope or resource recommendations from the QA audit. Reports and plots distinguish current verified outcomes from stale results.
- Preserved legacy projects and scenarios, guarded saves against concurrent changes, and checked backup limits before export. Existing scenario inputs can be restored and re-solved under the current verifier.
- Added reproducible numerical, browser, offline, keyboard and migration regression coverage.
- Verified the original mixed-scale regression at an objective of exactly 1 on production. All 11 templates, saved projects and scenarios, and offline solving passed the public Chrome smoke test.

## 0.1.0

- Added the browser workspace, solver library, editable templates, Learn and Practice.
- Added continuous LP, transportation, assignment, and branch-and-bound integer methods with educational traces and local HiGHS verification.
- Added scenario comparison, LP sensitivity, local project storage, spreadsheet and JSON exchange, and printable results.
- Added production precaching, relative static assets, and CI and Pages workflows.
