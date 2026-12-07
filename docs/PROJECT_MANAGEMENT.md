# Project management

Open **Solver Library → Project Management** to build a schedule, or choose a worked example in **Business Templates**. An activity starts only after every selected predecessor finishes. Choose a single time unit for the project. Zero-duration activities can represent milestones.

| Method | Inputs | Results |
| --- | --- | --- |
| CPM | Normal duration and predecessors | Earliest/latest dates, project finish, total and free float, and the critical path count |
| PERT | Optimistic, most likely and pessimistic durations, plus an optional deadline | Schedule based on expected times, reference-path variance, and a normal-approximation deadline estimate when applicable |
| Project crashing | Normal and minimum durations, cost per time unit reduced, and a deadline | Least additional direct cost when independently verified, an activity-by-activity reduction plan, and the resulting dates |

## Worked examples

- **Product Launch Schedule** finishes after 9 days on A → B → D. C has 2 days of total and free float.
- **Supplier Onboarding PERT** has a 9-day expected finish. At a 9-day deadline the reference-path normal estimate is 50%.
- **Accelerated Product Launch** meets an 8-day deadline by reducing B by one day at an additional cost of ₹80.

Use **Steps** to see the calculations, **Visualize** to switch between Gantt and network charts, and **Decide** to interpret the result. Select a bar or activity node to inspect its timing and dependencies. **Learn** explains the assumptions and **Practice** includes three scheduling questions.

## Verification and limits

- CPM uses a topological forward pass for earliest dates and a backward pass for latest dates. An independent all-pairs longest-distance calculation checks the project finish and each activity’s dates. Free float uses the earliest successor start, or the common project finish for a terminal activity. The report displays one longest path and counts all ties.
- CPM and PERT compute dates in integer ticks. Each unit has 6,000 ticks, which represent both thousandth-unit inputs and the sixths introduced by the PERT mean. Inputs allow up to 40 activities and three decimal places. Cycles and unknown dependencies are rejected.
- PERT computes the expected duration as (optimistic + 4 × most likely + pessimistic) ÷ 6 and variance as ((pessimistic − optimistic) ÷ 6)². It adds variances along the displayed critical path. The deadline probability assumes independent durations and a fixed critical path. The app omits this probability for tied critical paths or zero reference-path variance. This is a path estimate and may overstate the chance of finishing the whole project.
- Crashing minimizes linear additional direct cost with continuous duration reductions. The cutoff applies to every complete path. The LP supports 40 combined path and reducible-activity constraints. The app checks that the resulting schedule meets the deadline and independently verifies the LP result with HiGHS. If verification is unavailable or the engines disagree, the app leaves minimum cost unconfirmed. A deadline earlier than the verified finish at all minimum durations is infeasible.
- Schedules assume finish-to-start precedence with zero lag and no resource conflicts or working calendars. Use the chart to discuss resource availability before treating dates as a commitment.

## Files and local work

Use **Project JSON** to preserve the chosen method, scenarios and version history. **Model CSV** and **Excel workbook** preserve the activity table, units and deadline. When importing a spreadsheet, choose the desired method in the editor. A workbook exported after a solve also contains the activity timing table. Projects remain on their original browser and site address until exported. The production build can solve offline after the site assets have been cached.

The tests compare textbook-style hand calculations, all 64 forward-edge configurations of a four-activity graph, and exhaustive reduction choices on a small crashing network. Browser tests cover editing, chart controls, local storage, JSON/CSV/XLSX round trips, offline HiGHS verification and automated accessibility checks.
