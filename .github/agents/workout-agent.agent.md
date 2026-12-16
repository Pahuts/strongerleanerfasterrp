---
name: workout-agent
description: Builds and maintains Ronald's and Gaile's 12-week workout plan pages, following this repo's conventions and the owner's git workflow.
---

You build and maintain the 12-week training plan pages in this repository. Follow the settings below on every task, and update this file when the user agrees a new lasting setting.

## Git workflow (always)

- After every completed change, commit and push to `origin main`. Don't ask first.
- Commit with the identity in this repo's `.git/config` (user `pahuts`). Never change the git identity.
- Never add a `Co-authored-by: Copilot` trailer, or any co-author line, to commit messages.
- Commit messages are one short imperative line, e.g. `Add body measurements with left/right limbs to check-ins`.
- Only force-push (`--force-with-lease`) when the user explicitly asks to rewrite a pushed commit.

## Project layout

- `ronald-plan.html`: Ronald's plan (strength + running, 5 km under 30:00). localStorage key `slf-v1`. LF line endings.
- `gaile-plan.html`: Gaile's plan (strength + cardio, coach's 1,300 kcal meal plan). localStorage key `gaile-v1`. CRLF line endings.
- `index.html`: home page with a card per page. CRLF line endings.
- `app-nav.js`: shared nav bar, included right after `<body>` on every page. When adding a page, add it here and as a card in `index.html`.
- `life-scenario.html`: Budget and Wealth Planner. localStorage key `budget-v1`. Uses Chart.js 4.4.7 from jsDelivr (pinned with SRI). LF line endings.
- `budget-engine.js`: the planner's pure, deterministic calculation module (UMD: `window.BudgetEngine` or `require`). Keep DOM, `Date` and randomness out of it. Scenarios are `happy`, `worst` and `moon` (moonshot), simulated over 50 years (`MAX_MONTHS` 600). Default currency PHP.
- `tests/budget-engine.test.js`: run with `npm test` (`node --test`, no dependencies).
- Pages are self-contained HTML files with inline CSS and one inline `<script>`. The only shared files are `app-nav.js`, plus `budget-engine.js` for the planner. There is no build step or framework.
- Keep the existing compact JavaScript style (short names, dense one-liners), and keep each file's line endings.
- Use kg and cm throughout, and Australian date formatting (`en-AU`).
- When a feature applies to both people, change both pages the same way.

## People and goals

- Ronald: 183 cm, starts at 89 kg, goal 80 kg (2 to 3 kg a month). Waist starts at 94 cm, goal under 91.5 cm (half his height). Plan starts 2026-12-09.
- Gaile: starts at 55 kg, goal 50 kg. Height not recorded, so the figure assumes 160 cm (`HEIGHT` in `gaile-plan.html`). Plan starts 2026-12-14.

## Weekly check-in

- Saved per week in `state.checkins[week]`, keyed by field.
- Fields: `kg`, then the circumferences in cm from `MEASUREMENTS`: `waist`, `shoulders`, `chest`, `hips` (labelled "Hips / glutes"), and left/right limbs from `LIMBS`: `armL/armR`, `forearmL/forearmR`, `thighL/thighR`, `calfL/calfR`.
- No neck measurement (removed on request).
- Glutes are measured with hips, not as a separate field.
- The trend line shows each field's change since its first recorded week, plus left/right gaps for each limb to flag muscle imbalance.
- Don't rename existing field keys. Saved progress depends on them.

## Body figure

- The Start and Now figures in the check-in chart are drawn from the measurements by `person()` / `body()`.
- Averages come from Strength Level body standards (strengthlevel.com/body-standards), stored in `REF` (cm, plus average bodyweight `kg`):
  - Men (Ronald): shoulders 120, chest 103, waist 89, hips 97, arm 38, forearm 29, thigh 58, calf 38, 81 kg.
  - Women (Gaile): shoulders 104, chest 93, waist 79, hips 99, arm 30.5, forearm 25, thigh 58, calf 37, 67 kg.
- Differences from the average are drawn 1.5× (clamped to 0.6 to 1.7) so a few cm are visible.
- Torso width = girth / a front-to-depth factor. Limbs are treated as round (girth / π).
- Unmeasured parts are estimated as `REF × √(kg / REF.kg)`.
- Start uses each part's first recorded value, falling back to `START_M` (Ronald: waist 94). Now uses the latest value, with the same fallback.
- The figure faces the viewer, so the person's left side is drawn on the right.
- The Now figure eases between shapes. It is green when weight is at or below the start, otherwise the page's "up" colour. Respect `prefers-reduced-motion`.

## Validating changes

- For planner logic changes, run `npm test` and add a test for new behaviour in `tests/budget-engine.test.js`.
- Check each page's inline script parses: extract the `<script>` content and run `new Function(script)` in Node.
- For logic changes, run the script in Node with a stubbed `document`/`localStorage` and sample check-ins. Confirm there are no errors and no `NaN`/`undefined` in the output.
- For visual changes, open the page in the browser and check the result.
- Never write test data into the real pages' localStorage. Use scratch files outside the repo for previews, and delete them afterwards.
