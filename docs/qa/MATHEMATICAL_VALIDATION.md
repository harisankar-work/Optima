# Mathematical validation

## Known-answer problems

| Fixture | Independently checked result | Evidence |
| --- | --- | --- |
| LP-01 | 2, 6 and objective 36 | Check intersection of the resource and y bounds, then compare remaining vertices |
| LP-02 | 0, 4 and objective 8 | The first lower bound implies cost ≥8. This point attains it and satisfies the second constraint |
| LP-03 | Infeasible | Contradictory bounds on the same sum |
| LP-04 | Unbounded | The feasible ray from (1,0) in direction (1,1) improves the objective |
| LP-05 | Objective 12 on the segment x+y=6 | Upper bound on the sum and equal objective coefficients |
| LP-06 | 3, 2 and objective 18 | Substitute y=5−x, then maximize the remaining coefficient |
| LP-07 | 2, 0 and objective 4 | Resource bound and higher objective coefficient for x |
| LP-08 | Objective 5 on the feasible portion of x+y=5 | Direct bound and feasible witness |
| LP-09 | 3, 5 and objective 5.25 | Fill the higher-value y allowance, then use the remaining capacity for x |
| LP-10 | 10 chairs, 20 tables and ₹1,000 | Solve 2x+y=40 and x+2y=50, evaluate 40x+30y, and compare other corners |
| Transportation | Allocation rows [10,0,20] and [10,30,0] at cost 210 | Both balances hold. Potentials u=[0,3] and v=[2,1,1] give a dual objective of 210 and satisfy every lane bound |
| Assignment | Rows 1, 2, 3 go to columns 2, 1, 3 at cost 9 | Feasible permutation, independently checked with exhaustive small matching cases and HiGHS |
| Integer | 4, 0 and objective 20. Relaxation 3, 1.5 and objective 21 | Finite lattice enumeration and intersection of the two continuous bounds |

`tests/audit.test.ts` runs each applicable standard LP method against the expected statuses, objectives and coordinates. The dual method is exercised with a dual-feasible slack basis, and the classical Beale case checks a run that initially has zero ratios. In addition, the existing seeded suite compares bounded mixed-relations LPs and sparse networks with HiGHS. The independent enumeration suite evaluated 31,008 bounded small solver cases across LP, integer, assignment and transportation families, plus simple 40-row and 40-column boundary fixtures.

## Trace and sensitivity checks

- Replayed every regular pivot emitted for one example each of primal, two-phase, Big M and dual simplex. Checked row normalization, elimination, reduced-cost row updates, the ratio minimum, and Big M’s parallel symbolic row. Used one explicit degeneracy case and the Beale anti-cycling fixture. Full symbolic proof and every phase-transition path remain unverified.
- For manufacturing, moving machine capacity from 40 to 46 predicts an objective increase of 100. Re-solving at 110 gives 2,000 after leaving the current basis range. Changing the chair coefficient to 45 yields 1,050 within range. Increasing it to 70 gives 1,400 after the basis changes. Independent solves agree with each final value.
- The transport fixture exercises four UI methods, covering Northwest Corner, Least Cost and Vogel initial allocations followed by MODI, and the Vogel route followed by Stepping Stone. Exact allocations and objective are checked. Sparse and invalid matches, dummy routes, degeneracy, ties and negative lane costs also appear in the enumeration and seeded checks. Intermediate transport and assignment tableaux were reviewed selectively.
- All 11 built-in examples match the expected objectives in local solver tests and an actual live Chromium run. Live agreement on these common cases coexists with the reproduced mixed-scale false verification in OPT-001.

Extreme-scale and highly ill-conditioned floating-point cases remain bounded by tolerance and iteration policy. For example, when conservation cannot be established for tiny shipments, the candidate returns a numerical error. This is an explicit limitation instead of an optimality certificate.
