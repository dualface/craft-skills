---
name: craft-ui
description: >-
  Build, audit, or polish frontend and client UI for production responsiveness,
  complete state coverage, visual stability, and tactile motion craft. Use when
  implementing screens/components, reviewing frontend PRs, fixing layout shift
  (CLS) or sluggish feel, adding loading/empty/error states, auditing design
  tokens, concentric radius, tabular numerals, touch targets, keyboard focus,
  coyote time, easing, transform-origin, or prefers-reduced-motion.
  Triggers: "craft-ui", "UI polish", "UI audit", "CLS", "skeleton screen",
  "reduced motion", "concentric radius", "tabular-nums", "coyote time",
  "界面打磨", "UI 审计", "布局偏移", "骨架屏", "动效手感", "全状态".
---

# craft-ui: Production UI Responsiveness, State & Motion Craft

Elevate interfaces from "happy-path demo" to durable, fast-feeling, visually stable software. Calibrate every recommendation to the product type so rules add polish instead of noise.

Load reference sheets progressively based on what you are inspecting or building:
- Loading, caching, 6 states, autosave, undo/poka-yoke -> read [references/states-and-speed.md](references/states-and-speed.md)
- CLS, tokens, typography/layout details, motion curves, reduced motion -> read [references/visual-and-motion.md](references/visual-and-motion.md)
- Full UI build or full audit -> read both.

## Operating Rules

- **Select the right mode:**
  - `audit` (default for existing code): read-only report; do not edit files unless asked.
  - `build` (implementing new UI): apply the tables below before coding, then run the self-check.
  - `polish` (refining an existing screen): audit briefly first, then apply high-impact fixes.
- **Reply in the user's conversation language** (default English if unspecified).
- **Separate static facts from visual/runtime checks.** Label findings `[Static-Verified]` when proven in code/CSS, and `[Needs Visual/Runtime Check]` for optical alignment, visual hierarchy, live frame-rate, or actual latency unless you inspected rendered screenshots or ran the app.
- **No decorative bloat.** Never add confetti, particles, hitstop, or rubber-banding to routine controls or B2B workbenches unless the user explicitly asks for milestone celebration or game-feel polish.

## Scope & Non-Goals

- **In scope:** Perceived speed, loading feedback timing, 6-state UI coverage, error form preservation, autosave, undo vs confirm, CLS, design tokens, concentric radius, tabular numerals, touch targets/affordances, keyboard focus, motion curves, spatial continuity, coyote time, and `prefers-reduced-motion`.
- **Out of scope:** Concurrency races, deadlocks, vacuous tests, backend idempotency (`craft-correctness`); wording/verb glossary (`craft-copy`); product scope/JTBD (`craft-spec`).

## Step 1: Calibrate by Product Profile

Identify the product profile before judging anything:

| Profile | Density & Visual Bias | Motion & Speed Bias | Skip by Default |
| --- | --- | --- | --- |
| `Pro Workbench / Tool` (IDE, dashboard, kanban, admin, terminal) | High, clean signal density; strong alignment; `tabular-nums`; keyboard-first (`⌘K`, ESC, `:focus-visible`) | Frequent nav/tabs `<=60ms` (or `0ms`); local filtering `<400ms` | Decorative juice, onboarding sandboxes, marketing whitespace |
| `Consumer / Interactive App` | Balanced density; clear primary CTA; `>=44px` touch targets | Smooth `ease-out` entrances; anchored `transform-origin`; interruptible springs; milestone-only juice | Ultra-dense pro tables |
| `Content / Marketing Page` | Low density; strong editorial hierarchy; strict zero CLS | Calm staggered reveals; `prefers-reduced-motion` | Autosave, optimistic UI, command palette, dense tables |

## Step 2: Optional Pre-Scan for Static Leads

When Node.js is available and auditing multiple UI/CSS files, run:

```bash
node <skill_dir>/scripts/scan-ui.mjs <target_path...>
```

Verify every lead in source context before reporting; never stop at scanner output alone.

## Step 3: Apply the 4 Core Standards

### 1. Latency Feedback Ladder (`SP`)
- `< 100ms`: silent instant update—**never** flash a spinner or skeleton.
- `100ms - 400ms` (Doherty flow zone): prefer local filtering, memory cache, SWR (not for live balances/inventory), and intent prefetch (`hover 80ms` / `pointerdown`, GET-only, disabled under `saveData`).
- `> 300ms`: delay spinner/skeleton fade-in by 200-300ms; match skeleton geometry 1:1 to final content; animate the **result arrival**, not an elaborate spinner.
- `> 3s`: show determinate progress or remaining estimate plus a working `Cancel` action.
- `> 10s`: allow background execution with completion notification.

### 2. Six-State & Anti-Loss Resilience (`ST`)
Every data-driven view/component must handle all 6 states:
- `Ideal` | `Empty` (clear value + CTA) | `Loading` (geometry-matched) | `Partial` (missing optional fields/partial failure) | `Error` (**never clear user-entered form data**, explain cause + retry) | `Overflow` (long unbroken strings, CJK/wide text, narrow viewports).
- Long forms/editors: debounced draft `autosave` (`localStorage`/`IndexedDB`) with restore indicator; clear on submit.
- Routine reversible actions (archive, delete item): prefer **Undo toast** over blocking `confirm()` modals. Irreversible high-risk actions: structural **poka-yoke** guardrails (date bounds, type-name-to-delete).

### 3. Visual & Layout Stability (`VS`)
- **Zero CLS:** explicit `width`/`height` or `aspect-ratio` on images/media; fixed minimum height on async banners/cards.
- **Design Tokens:** consume semantic CSS variables/tokens (`surface`, `text-muted`, `radius`); no scattered raw `#hex` or magic font sizes; declare `color-scheme` for light/dark parity.
- **Concentric Radius:** nested rounded boxes follow `innerRadius = outerRadius - padding`.
- **Tabular Numerals:** counters, timers, metrics, and price columns use `font-variant-numeric: tabular-nums` (SwiftUI `.monospacedDigit()`, Compose `tnum`).
- **Fitts & Signifiers:** interactive targets `>=44x44px` on touch; destructive buttons spaced away from primary submit; draggable/clickable elements have visible signifiers (`⋮⋮`, `cursor`, hover, `:focus-visible`).

### 4. Motion Physics & Input Forgiveness (`MO`)
- **Frequency-Gated Motion:** duration is inversely proportional to frequency—high-frequency switches/keyboard navigation `<=60ms` (or instant); low-frequency modals/transitions `150-260ms`.
- **Easing:** entrances use strong `ease-out` (e.g. `cubic-bezier(0.16, 1, 0.3, 1)`); exits use faster `ease-in` (~70% entrance duration). Never use `ease-in` for entrances.
- **Spatial Continuity:** menus/popovers anchor `transform-origin` to their trigger, not `center`.
- **Interruptible & Forgiving:** never lock input mid-animation; give hover submenus/drag edges `80-150ms` `coyote time` / safe-triangle grace.
- **Reduced Motion:** honor `@media (prefers-reduced-motion: reduce)` by replacing spatial travel/scale with calm ~150ms `opacity` fades—do not strip all visual feedback.
- **Milestone-Only Juice (Opt-In):** reserve `hitstop`, `impact frame`, and `rubber-banding` for explicit celebrations or scroll/sheet boundaries; never apply to routine clicks.

## Severity & Audit Output (`audit` mode)

| Severity | Definition |
| --- | --- |
| `High` | Form clears user input on error, CLS shifts clickable controls, missing `Error`/`Empty` breaks core screen, input locked during animation, missing `prefers-reduced-motion` on large/flashing motion, unusable keyboard focus. |
| `Medium` | Raw `confirm()` on routine reversible actions, spinner flashing on fast requests, missing `tabular-nums` on live counters, hardcoded colors breaking dark mode, `ease-in` entrance or `center`-origin popover, `<44px` mobile primary tap targets, missing draft autosave on long forms. |
| `Low` | Concentric radius mismatch, minor signifier polish, optional prefetch/SWR enhancement. |

Follow [examples/ui-audit.md](examples/ui-audit.md). Start audit reports with `Verdict: PASS`, `Verdict: NEEDS DECISION`, `Verdict: FAIL`, or `Verdict: BLOCKED`, include the calibrated `Product Profile`, tag each finding `[Static-Verified]` or `[Needs Visual/Runtime Check]`, and close with `Coverage & Verification`.

## Self-Check

- [ ] Product Profile (`Workbench` / `Consumer` / `Content`) was identified and applied.
- [ ] In `audit` mode, no files were modified and findings distinguish `[Static-Verified]` vs `[Needs Visual/Runtime Check]`.
- [ ] In `build`/`polish` mode, all 6 states, error input preservation, zero CLS, `:focus-visible`, and `prefers-reduced-motion` were checked.
- [ ] No decorative juice/confetti was pushed onto routine workbench controls.
- [ ] `Coverage & Verification` lists exact files inspected and what still requires live browser/device verification.
