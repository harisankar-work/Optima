# Optima

Optima is an MIT-licensed, local-first operations research workspace. It combines editable models, educational solution traces, independent verification, and business interpretation. Run it entirely in a browser with no accounts, API keys, backend, or external computation.

| Model | Educational methods |
| --- | --- |
| Continuous LP | Graphical, standard primal simplex, two-phase simplex, symbolic Big M, dual simplex for a dual-feasible slack basis |
| Integer programming | Educational branch and bound for pure integer, mixed-integer, and binary models with independent HiGHS MIP verification |
| Transportation | Northwest Corner, Least Cost, Vogel, MODI, Stepping Stone, and residual flow for prohibited routes |
| Assignment | Hungarian shortest augmenting path, minimize or maximize, rectangular matrices, prohibited entries |

Use **Start solving** for the product-mix example. Explore the Model, Solution, Steps, Visualize, Decide and Scenarios tabs, or open a blank model from Solver Library. JSON exports preserve project inputs and scenarios. CSV and XLSX use editable Optima templates. Browser print can save a solution report as PDF.

## Run locally

Use Node.js 24 and npm.

```bash
npm ci
npm run dev
npm test
npm run build
npx playwright install chromium
npm run e2e
```

The production output is in `dist/`. The preview defaults to port 3000. After successful production caching, the app can work offline, including the WASM verifier. The browser can clear local data and caches. Export projects for a durable copy.

- [Deployment](docs/DEPLOYMENT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Algorithms and supported features](docs/ALGORITHMS.md)
- [Testing](docs/TESTING.md)
- [Reference and license research](docs/RESEARCH.md)
- [Implementation progress](docs/PROGRESS.md)
- [Delivery report](docs/DELIVERY.md)
- [Contributing](CONTRIBUTING.md)
- [License](LICENSE)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
