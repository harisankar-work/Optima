# Algorithms and limits

## Linear programming

Primal simplex uses a scaled dictionary and Cj − Zj under a maximization convention. Each negative RHS is multiplied by −1 with its inequality reversed. Slack, surplus and artificial columns depend on the resulting relation. Bland ordering selects the first eligible entering variable and the lowest-index basic variable among minimum-ratio ties.

Two-phase simplex first maximizes the negative artificial sum. It removes artificial basics at zero and discards redundant constraints when appropriate. Symbolic Big M stores numerical and M components separately. The M objective has priority over numerical improvement. Both methods restore the original objective after removing artificial columns. Dual simplex accepts ≤ rows whose initial slack basis has nonpositive normalized reduced costs. The graphical method enumerates intersections, checks feasibility and tests recession directions.

Original units are restored for objective and reduced costs. RHS sensitivity uses the final basis transformation. Bounds follow from requiring every basic value to remain nonnegative for the proposed RHS change. Sensitivity applies one bound at a time, with reduced costs fixed. Ranges are omitted where the engine removes redundant rows. Objective coefficient intervals come from tightening nonbasic reduced-cost inequalities under one coefficient change. Fresh solves compare changes outside these intervals or simultaneous changes. The dual formulation uses one multiplier for each original constraint. Multiple optima are indicated when another feasible point or an eligible zero-cost edge or direction is detected. Degenerate cases can conceal alternate optima.

## Integer programming

Branch and Bound solves a continuous LP relaxation at each node. Binary variables have an upper bound of one. A fractional discrete variable creates a floor and a ceiling branch. Search prunes infeasible relaxations and bounds that cannot improve the incumbent. Finite node, relaxation pivot, and time limits can leave the optimality claim unresolved. HiGHS solves the structured MIP independently, with the integrality vector supplied separately. When the MIP status is ambiguous, a zero-cost integer feasibility solve and a separate continuous relaxation check can certify unboundedness. Integer reports show measured constraint use. Scenario re-solves evaluate changes in resources or prices.

## Transportation

Balance with zero-cost dummy supply or demand. Greedy initializers select cells by position, cheapest lane or Vogel penalty. A residual-network flow constructs a feasible basis when prohibited arcs are present. A spanning forest adds zero-flow basics when needed. MODI computes dual potentials on that forest. Stepping Stone sums signed lane costs around each cycle. Both methods pivot along alternating cycles with deterministic ordering. Supply, demand, permitted routes and objective are checked independently.

## Assignment

The shortest augmenting path form of the Hungarian method adjusts dual potentials and adds one row to the matching per augmentation. A square model uses zero-cost dummy pairings where needed. Maximize by negating costs. Exclude prohibited entries from augmenting paths. Dual potentials and independent HiGHS verification certify the returned matching.

## Project management

CPM computes activity dates with a forward and backward pass over a topological order. PERT applies the three-point expected-time formula and a reference-path normal approximation for deadline risk. Crashing minimizes direct cost while enforcing the deadline on every complete path. See [project management](PROJECT_MANAGEMENT.md) for timing verification and model limits.

## Network optimization

Dijkstra settles the smallest tentative distance on nonnegative graphs. Bellman–Ford relaxes every relevant edge from the prior pass and uses an extra pass to identify negative-cycle influence. Floyd–Warshall allows one additional intermediate vertex per phase. Prim grows a forest across its lightest outgoing edge, and Kruskal joins components in weight order.

Edmonds–Karp sends flow along a shortest residual path by edge count. Minimum-cost flow first satisfies each net supply with augmentations on an augmented graph. It then reduces cost along negative residual cycles while preserving balances. Exact capacity, conservation, cut and residual checks certify results, with a separate HiGHS LP for flows. See [network optimization](NETWORK_OPTIMIZATION.md) for bounds and the interpretation of partial results.

## Travelling Salesman

Enumeration checks closed permutations. Held–Karp minimizes partial costs over visited subsets and final cities. Branch and bound uses exact assignment matchings and row and column reductions to bound completions. HiGHS provides an independent mixed-integer check using city order to exclude disjoint subtours. Nearest neighbour, multi-start, cheapest insertion and directed 2-opt construct feasible candidates. The solver independently validates each returned route and its sum. See [travelling salesman](TRAVELLING_SALESMAN.md) for rounding, work limits and gap reporting.

## Scope and limitations

| Capability | Current support |
| --- | --- |
| Continuous LP | Nonnegative decisions, up to 40 variables and 40 rows, finite coefficients, 2D Graphical Method |
| Integer programming | Continuous, integer, and binary nonnegative variables; branch trace and tree; conservative search limits |
| Transportation and assignment | Up to 40 input rows and columns; balanced internally; prohibited routes supported |
| Project management | Up to 40 finish-to-start activities. PERT path approximation and bounded continuous crashing |
| Networks | Up to 24 nodes and 40 edges. Shortest paths, spanning forests, maximum and minimum-cost flows with finite capacities |
| Travelling Salesman | Symmetric, asymmetric and Euclidean tours with prohibited edges. Exact methods up to 9 or 14 cities and heuristics up to 30 |
| Sensitivity | LP RHS and coefficient ranges, shadow prices, reduced costs, independent scenario re-solves |
| Exactness | Floating-point pivots with scaled rows and tolerances; symbolic Big M; fraction display approximations |
| Practice | Reproducible first pivots with hints, feedback, exam view and local completion count. Scheduling and network worked questions |
| Files | Optima CSV, JSON and first-sheet XLSX formats, 2 MiB import size, printable report |
| Visualization | 2D feasible region, optimal point, objective line, allocations, project schedules, network diagrams, residual networks and scenario magnitudes |
| Planned | Nonlinear optimization, Markov analysis, queues, games, decision analysis and operations management |

Educational computation has configurable iteration and time limits. Very ill-conditioned or extreme-scale cases may disagree with the verifier. Such disagreements appear as unconfirmed or numerical errors and suppress business recommendations.
