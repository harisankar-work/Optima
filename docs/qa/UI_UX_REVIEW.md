# UI, UX and accessibility review

## Rendered evidence

Captured the overview in light and dark themes at 1920×1080, 1440×900, 1366×768, 1024×768, 768×1024, 390×844 and 320×568. All 14 samples stayed within the tested viewport width. Captured two additional mobile feasible-region views. The responsive route test covered nine pages at four widths. The audit retained the pre-existing local mobile action-wrap correction.

- **Learner.** The default template offers an immediate known-answer exercise. The move from model to solution, trace and decision is visible. It is useful to introduce “slack,” “basis” and “reduced cost” before asking beginners to interpret an unfamiliar table.
- **Instructor.** The tableau and trace expose pivot details and allow movement between steps. Fraction display is approximate because computation uses floating point. The feasible-region chart and solution values make it possible to demonstrate geometry alongside the tableau. The printed report now includes the input model.
- **Analyst.** Saved scenarios, recommendations and independent verification are valuable. They remain sensitive to modeling assumptions, missing lanes, and units. The audit suppresses stale recommendations and marks unverified solves. A conflict notice keeps the draft available for export when another tab has changed the saved project.

## Accessibility checks

Axe targeted WCAG-oriented rules across nine main routes and the editor, solution, steps, visualize, decide and scenarios panels. The baseline browser suite also exercised light and dark mode on selected pages. Confirmed keyboard failures in search and the skip link were corrected. Drawer opening, route widths and chart alternatives were exercised in Chromium. Plot labels now preserve meaningful fractional ticks. A plot only marks an optimum after a verified result.

These checks are not WCAG certification. Screen-reader announcements, browser UI zoom to 200%, physical touch targets, and reduced-motion behavior were not comprehensively assessed. Dense tables use a focusable scrolling region. At narrow mobile widths, the top-bar breadcrumb is ellipsized while the full project name remains in the main heading.
