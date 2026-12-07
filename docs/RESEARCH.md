# Reference review

Repository README files, metadata and GitHub license endpoints were inspected before implementation. The deployed OR/Studio and Atmost URLs returned HTTP 403 in the research environment. License findings apply to the repository state reviewed.

| Reference | Verified license | Findings |
| --- | --- | --- |
| [OR/Studio](https://github.com/Jay-Naik2526/or-studio) | MIT | README describes broad solver coverage, rational arithmetic, symbolic Big M, guided tutoring and worked-answer comparison. Its scope provides a useful baseline for educational depth. The deployed workflows could not be assessed. |
| [HiGHS](https://github.com/ERGO-Code/HiGHS) and [highs-js](https://github.com/lovasoa/highs-js) | MIT / MIT | Numerical LP, MIP and convex QP with explicit solver statuses. The wrapper provides structured input and browser WASM. It does not provide textbook trace pedagogy. Used for independent verification. |
| [LP Lab](https://github.com/ArathIndustries/lp-lab) | No license found via GitHub license endpoint | Public landing page accessible. Simplex, Big M, graphical examples, exact arithmetic and a trainer, focused on LP. No code reused. |
| [Visual Optimization System](https://github.com/mwblima/solver-lp) | GPL-3.0 | Interactive simplex and branch-and-bound, translations and didactic material. No code reused. |
| [Simplex Method Solver](https://github.com/apavazza/simplex) | AGPL-3.0 | Interactive simplex-focused tool. No code reused. |
| [Atmost](https://atmost.app/) | Unverified | Deployed page could not be inspected. No code reused. |
| [jsLPSolver](https://github.com/JWally/jsLPSolver) | Unlicense | Compact JavaScript LP/MIP option. Its README reports benchmark coverage with time-limited MIP runs. Optima selected HiGHS to verify with a separate numerical solver. |
| [OR-Tools](https://github.com/google/or-tools) | Apache-2.0 | An extensive operations research toolkit, including constraint programming and routing, with native-language integrations. Its documented setup does not fit this project's small static browser deployment as directly as highs-js. |

Reference behavior and product usability findings are limited to accessible documentation and pages. Runtime solver correctness for Optima is checked with fixtures and an independently formulated HiGHS model.
