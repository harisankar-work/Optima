# Network optimization

Open **Solver Library → Network Optimization**. Add nodes and edges through the tables, or select **Connect nodes** and choose the two graph nodes. Set X and Y or drag nodes to move them. **Auto-arrange graph** groups accessible nodes by depth and uses a grid for dense layers. IDs distinguish nodes with duplicate labels and distinguish parallel edges.

| Method | Model | Result |
| --- | --- | --- |
| Dijkstra | Directed or undirected, all weights nonnegative | Source distances and one shortest route to the destination |
| Bellman–Ford | Directed or undirected, signed weights | Source distances with negative-cycle influence, and a route when finite |
| Floyd–Warshall | Directed or undirected, signed weights | Distance matrix for all ordered pairs in Steps and a route for the selected endpoints |
| Prim and Kruskal | Undirected, signed weights | Minimum spanning tree or a clearly labelled minimum spanning forest |
| Edmonds–Karp | Directed arcs, nonnegative capacities, distinct source and destination | Maximum net source flow, minimum cut, and edge utilization |
| Minimum-cost flow | Directed arcs, signed per-unit costs and node net supplies | Minimum-cost flow satisfying every balance and capacity, when certified |

Use **positive** net supply for nodes that ship and **negative** supply for demand. Minimum-cost flow uses these balances throughout the network. Maximum flow instead uses the selected source and destination and zero net outflow at other nodes. Opposite-direction capacities require separate directed edges. All capacities are finite. Negative-cost circulation can appear in the optimum, even in a disconnected component. Use zero capacity on an arc that must remain closed.

## Worked templates

| Template | Independently checked result |
| --- | --- |
| Delivery Route Optimization | A → C → B → D, distance 2 + 1 + 3 = **6 km** |
| Warehouse-to-Store Distribution | The terminal cut and a feasible shipment each give **8 units** |
| Telecommunications Infrastructure | The minimum spanning tree uses weights 1, 2 and 3 for **6 km** |
| Road Network Planning | The best A-to-D score takes the −2 credit and totals **5** |
| Pipeline Network Capacity | Inlet capacity and a feasible plan give **11 m³/min** |
| Supply Chain Bottleneck Identification | The two sorting-hub exits give a **5-unit** minimum cut |
| Minimum-Cost Logistics Distribution | Ship 2 from A to C, 2 from A to D and 3 from B to D for **₹11** |

Use **Steps** to advance or step back through relaxation, vertex settlement, intermediate-node tables, edge selection, residual arcs and flow updates. **Visualize** highlights routes, forest edges, and flow and cut edges. Tables provide keyboard access to the graph data and its results. **Decide** interprets certified results. **Learn** and **Practice** cover shortest paths, spanning trees and cuts.

## Verification and limits

- The browser accepts up to **24 nodes and 40 edges**. Weights, capacities, costs and balances range up to 10,000 in magnitude with up to three decimal places. Coordinates are integers from 0 to 1,000. Integer ticks keep supported distances, weights, balances and total cost products within JavaScript’s safe integer range.
- Shortest paths use a second algorithm to check final distances. Small graphs also use exhaustive simple-route enumeration for finite or unreachable destinations. Where a negative cycle is reachable from the source and leads to the destination, that destination is unbounded. A cycle elsewhere does not invalidate a finite result. Dijkstra rejects a graph containing any negative weight.
- Prim and Kruskal cross-check the objective. The solver checks acyclicity, spanning coverage and the exchange condition for every original edge. Small networks are also tested against independent exhaustive spanning-tree enumeration.
- Maximum flow checks every original capacity and node balance. It compares the flow value with the capacity of the residual-reachable cut. Minimum-cost flow uses augmenting paths to satisfy the balance constraints, then uses negative residual cycles to reduce cost. Independent all-pairs residual distances certify the absence of a negative cycle at termination. Infeasible balance totals and capacity cuts have explicit explanations.
- The worker separately formulates feasible flow objectives and relevant infeasibility cases as HiGHS LPs. A solver disagreement suppresses the verified result. If the LP cross-check is unavailable or inconclusive, the UI reports that fact alongside the exact graph certificate, when present.
- Negative-cycle cancellation can take many iterations. A limit during feasible cost optimization leaves a feasible flow with its minimum cost unconfirmed. A limit before feasibility certification returns the limit status. The app distinguishes unsupported graph directions, unreachable paths, infeasible supplies, unbounded distances and numerical disagreements.

## Files, local storage and reports

Use **Project JSON** to preserve the current method and saved scenarios. **Model CSV** and the model sheet in **Excel workbook** preserve the graph direction, terminals, positions, units, node balances, and edge data. Select the intended method when importing a spreadsheet. A workbook exported after solving also includes the result. Use **Print / save PDF** for a readable solution report. Cached app assets, including HiGHS, allow offline solving. Scenarios compare results with matching methods and units, and matching endpoints for source-to-destination solves.

Run `npm test`, `npm run build`, and `npm run e2e`. Seeded tests use independent exhaustive routes, spanning trees, source cuts and small feasible flows. Browser tests exercise graph editing, all solver families, table and visual controls, exports, local storage, printing, dark/mobile layouts and offline solving.
