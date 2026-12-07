# Performance report

Measurements use Chromium on a shared Cloud executor. The local test uses DevTools 4× CPU throttling and fresh contexts for cold runs. Each warm solve follows immediately in the same page, with assets eligible for cache reuse. Each solve still launches a new worker and instantiates its own WASM runtime. Timing is directional and the environment ran other audit tasks during portions of the measurement.

| Measurement | Samples | Local median | Local p95 |
| --- | ---: | ---: | ---: |
| Navigation to DOMContentLoaded | 8 | 681 ms | 804 ms |
| Navigation load | 8 | 684 ms | 807 ms |
| Cold product-mix solve, click to agreement | 8 | 633 ms | 859 ms |
| Warm product-mix solve, click to agreement | 8 | 361 ms | 482 ms |
| Cold worker-reported solve and verification | 8 | 154 ms | 257 ms |
| Warm worker-reported solve and verification | 8 | 144 ms | 200 ms |
| Main page JS heap, after two solves | 8 | 6.77 MiB | 6.91 MiB |
| Main-thread task time, accumulated through the workflow | 8 | 3.18 s | 3.70 s |

p95 is nearest rank and equals the maximum for eight samples. Worker time combines trace generation, WASM initialization and verification. It does not isolate those phases, and the main-page heap excludes worker heaps. The raw samples are in `/workspace/optima-qa-artifacts/probe.json`.

The build output was about 420 kB main JavaScript (128 kB gzip), 223 kB worker JavaScript and 3,986 kB HiGHS WASM (1,375 kB gzip as estimated by Vite). A fresh origin precaches WASM and other static assets. This fixed download is the main first-use cost.

The live site was probed with three fresh, unthrottled contexts, one example per context. Median time to the overview was 4.08 s and median time from Solve to verified UI was 4.30 s. Worker time was 2.69 s median. The environment uses a network proxy, and these samples overlapped other audit runs. Three observations are too few for a stable percentile. No production stress traffic was generated.

Cancellation was tested locally by holding the initial worker request, canceling, and running a fresh solve. Twenty- and forty-variable stress fixtures use diagonal constraints, where the expected objective is their triangular sum. The local 20-variable model imported in 2.77 s and reopened in 848 ms, with a 572 ms median of five solves. The 40-variable model imported in 1.97 s and reopened in 1.87 s, with a 1.03 s median of five solves. An over-limit 41-variable model was rejected in 913 ms. These are simple boundary models measured while other audit tasks were running. They do not represent difficult simplex or mixed-integer workloads.

Remaining measurements include isolated WASM startup and trace-generation phases, export profiling, retained memory across a long-running session, and representative hard integer workloads.
