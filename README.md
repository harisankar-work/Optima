# Optima

Optima is an MIT-licensed operations research workspace for building, solving, and comparing optimization models. It runs entirely in the browser. The educational solvers show each calculation, and HiGHS WebAssembly independently checks their results.

**[Launch Optima](https://optima-drab.vercel.app/)** · [Read the algorithm guide](docs/ALGORITHMS.md)

## Try the product-mix example

1. Choose **Start solving** to open the manufacturing model.
2. Select **Solve model**. Optima recommends 10 chairs and 20 tables for an objective value of ₹1,000.
3. Open **Steps** for the simplex trace, **Visualize** for the feasible region, or **Decide** for resource usage and sensitivity.
4. Save a baseline in **Scenarios**, change a constraint in **Model**, and solve again to compare the outcomes.

## Supported models

Version 0.2.0 adds project scheduling, graph optimization and single-vehicle tour planning. See the [v0.2.0 release notes](https://github.com/harisankar-work/Optima/releases/tag/v0.2.0) for production verification and compatibility limits.

| Model | Educational methods |
| --- | --- |
| Continuous LP | Graphical, standard primal simplex, two-phase simplex, symbolic Big M, dual simplex for a dual-feasible slack basis |
| Integer programming | Educational branch and bound for pure integer, mixed-integer, and binary models with independent HiGHS MIP verification |
| Transportation | Northwest Corner, Least Cost, Vogel, MODI, Stepping Stone, and residual flow for prohibited routes |
| Assignment | Hungarian shortest augmenting path, minimize or maximize, rectangular matrices, prohibited entries |
| Project management | CPM, PERT, and least-cost crashing with Gantt and precedence views |
| Network optimization | Dijkstra, Bellman–Ford, Floyd–Warshall, Prim, Kruskal, Edmonds–Karp, and minimum-cost flow |
| Travelling Salesman | Enumeration, Held–Karp, assignment-bounded search, nearest neighbour, insertion, and 2-opt |

Open **Solver Library** to start a blank model or use **Business Templates** for worked examples. Import and export model tables as CSV or XLSX, export projects and scenarios as JSON, and print solution reports to PDF. Projects are stored per browser and site address. Restore and re-solve scenarios saved by an earlier solver before using their results in comparisons. To move saved work to another address or device, export the project as JSON and import it there.

See the [project management guide](docs/PROJECT_MANAGEMENT.md), [network optimization guide](docs/NETWORK_OPTIMIZATION.md), and [travelling salesman guide](docs/TRAVELLING_SALESMAN.md) for examples, file formats, and solver limits.

## Run locally

Use Node.js 24 and npm.

```bash
git clone https://github.com/harisankar-work/Optima.git
cd Optima
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). For a local production build, run `npm run build` followed by `npm run preview`. The production build can solve offline after its assets have been cached.

## Test

```bash
npm test
npm run build
npx playwright install chromium
npm run e2e
```

## Documentation

- [Deployment](docs/DEPLOYMENT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Algorithms and supported features](docs/ALGORITHMS.md)
- [Testing](docs/TESTING.md)
- [v0.2 release candidate audit](docs/qa/V0.2_RELEASE_CANDIDATE.md)
- [Production release verification and limitations](docs/qa/RELEASE_READINESS.md)
- [Production audit](docs/qa/AUDIT_REPORT.md)
- [Reference and license research](docs/RESEARCH.md)
- [Implementation progress](docs/PROGRESS.md)
- [Delivery report](docs/DELIVERY.md)
- [Contributing](CONTRIBUTING.md)
- [License](LICENSE)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
