# Travelling Salesman Problem

Open **Solver Library → Travelling Salesman**, or select a worked tour under **Business Templates**. Build one closed tour that visits each city once and returns to the selected starting city. A shortest path can omit cities. A vehicle routing problem may add fleet, loading or scheduling constraints, which this workspace does not model.

## Editing and exchange

- Add, rename, and remove cities in the table. Move them by dragging the shared graph canvas or editing X and Y. Matrix coordinates are schematic. Euclidean coordinates determine distance.
- Enter signed costs with up to three decimal places. Use X to prohibit a leg. Symmetric inputs share costs and prohibitions in both directions. When changing to symmetric or Euclidean mode, the upper triangle becomes authoritative. Euclidean route controls explicitly block pairs.
- Euclidean distances are straight-line lengths rounded to the nearest .001 per leg before optimization. The returned exact optimum applies to those modeled distances. Coincident points are allowed and produce zero distance.
- With two cities, the tour uses both directed legs. On a symmetric two-city model this counts the same distance twice. Diagonal entries never represent a permitted leg.
- **Generate seeded example** replaces the current costs or Euclidean coordinates repeatably from the given seed. Use **Project JSON** to preserve the selected solver, local scenario snapshots and history. CSV and XLSX support Optima model tables and conventional square matrices with matching row and column labels. A plain matrix uses the first city as the start. The workbook’s Solution sheet contains the individual legs if available.

## Exact methods

| Method | Limit | How it proves the result |
| --- | ---: | --- |
| Exhaustive enumeration | 9 cities | Explores every permitted permutation from the fixed start, checking the closing leg. |
| Held–Karp | 14 cities | For each visited subset and endpoint, minimizes the previous subset cost plus its final directed edge. Then compares all ways to close the full subset. |
| Branch and bound | 14 cities | Extends a permitted prefix. An assignment from remaining departures to remaining arrivals bounds every completion. Exact matching tightens the row and column reduction bound. |

The assignment relaxation can contain disjoint subtours, so its value is a lower bound. The worker independently checks completed exact results with a HiGHS mixed-integer program where time and solver availability permit. The model imposes one arrival and departure per city. The order must increase on a selected arc between non-start cities. A disjoint subtour would require the order to increase all the way around a closed loop, which is impossible. The app reports a numerical disagreement explicitly. An inconclusive HiGHS attempt is disclosed alongside the exact search result.

## Heuristics

| Method | Operation |
| --- | --- |
| Nearest neighbour | Take the least-cost permitted edge to an unvisited city. |
| Multi-start nearest neighbour | Repeat greedy construction from several starts and rotate the best closed tour to the requested start. |
| Cheapest insertion | Start with a permitted out-and-back pair through the start and repeatedly choose the smallest incremental insertion cost. |
| 2-opt | Start with the best greedy tour and apply improving contiguous reversals. Recalculate every affected direction in an asymmetric matrix. |

Heuristic mode supports up to 30 cities. The app labels a completed heuristic tour feasible, even when a small independent exact calculation finds the same cost. The absolute gap uses a valid assignment bound or a completed exact comparison. Relative gap divides by the absolute lower bound and is omitted at zero. A greedy dead end leaves feasibility undetermined. A bounded search retains an available incumbent. A valid route always returns to the start, visits every city once and has its cost recomputed in original units.

Exact search runs in a cancellable worker. The work limit counts expanded branch nodes, nearest-neighbour visits, or batches of 512 enumeration prefixes, 256 dynamic-program states or local candidate operations, or one city-count batch for multi-start. Supported sizes bound memory and enumeration, and time or work limits can still stop search. The tour view illustrates the current route and segment costs. When applicable it also shows the search tree, initial route, improvement history and a separate exact-cost comparison.

## Worked results

| Template | Expected result |
| --- | ---: |
| Delivery Vehicle Routing | 80 km |
| Salesperson Visit Scheduling | 8 minutes |
| Warehouse Picking | 12 m |
| Field-Service Technician Routing | 12 travel units |
| Manufacturing Tool-Path Optimization | 4 m |
| Multi-City Business Travel | 12 cost units |

Project and scenario records remain local. Compatible tour scenarios can compare feasible tour costs and verified optima with their labels intact. Cached assets support offline solving and local HiGHS verification. The printable report includes the route and leg costs.
