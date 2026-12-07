# Implementation progress

## Phase 2 · Travelling Salesman and v0.2 release review

- Continued on `phase-2/project-management` from `0aa926e`. The release branch is versioned `0.2.0`.
- Integrated exact and heuristic tours with the shared worker, graph canvas, traces, files, local scenarios, offline assets and printable reports. Added six worked examples and learning and practice material.
- [Tour guide](TRAVELLING_SALESMAN.md) covers the algorithms, exactness, bounds and limitations. The [release candidate audit](qa/V0.2_RELEASE_CANDIDATE.md) records the complete verification and remaining blockers.
- Release validation passed 171 unit and integration tests, 50 Chrome tests, seven focused WebKit tests and all 27 business templates. The build and the production-to-candidate service-worker replay passed.
- The release readiness assessment is 88.4/100. Production remains on v0.1 pending preview verification and separate approval. The next roadmap milestone is Markov Analysis.

## Phase 2 · Network Optimization

- Continued on `phase-2/project-management` from Milestone 1 commit `36f0cc1`.
- Implemented Dijkstra, Bellman–Ford, Floyd–Warshall, Prim, Kruskal, Edmonds–Karp, minimum cut, and minimum-cost flow. The graph editor supports keyboard-friendly tables, drag, link creation and automatic arrangement.
- Integrated the shared worker, traces, verification, project storage, scenarios, exchanges, printable reports and offline assets. Added seven templates and network learning and practice.
- [Network guide](NETWORK_OPTIMIZATION.md) describes solver bounds, exact certificates, input semantics, and limitations. Firefox and screen-reader behavior remain unverified.
- Final verification passed 147 unit and integration tests, 44 Chrome browser tests and the production build. The mixed-scale LP regression still verifies an objective of exactly 1.

## Phase 2 · Project Management

- Branch: `phase-2/project-management`. Production baseline: `306d04be4861fb96494a2ba7c9c1a9f36d2f445f`.
- Implemented CPM dates and floats, PERT activity estimates and path risk, and bounded continuous project crashing. The shared worker, file formats, storage, trace navigation and scenario comparison cover the new model type.
- Added three schedules, learning topics, practice questions, interactive Gantt and precedence views and local reports.
- Mathematical checks include hand calculations, 64 exhaustively enumerated four-activity DAGs, exhaustive reductions on a small network, and HiGHS cost verification. The complete suite passed with 125 unit and integration tests and 38 Google Chrome tests. The production build passed. Reproduce with `npm test`, `npm run build` and `npm run e2e`.
- See [Project management](PROJECT_MANAGEMENT.md) for modeling assumptions and limits. Firefox and screen-reader coverage are still unverified. Production remains on the Phase 1 release.

Phase 1 includes LP, integer programming, transportation, assignment, educational traces, independent checks, project/scenario persistence and offline assets. The [production release audit](qa/RELEASE_READINESS.md) records the completed release and known limitations.
