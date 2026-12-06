---
name: craft-ui
description: >-
  Build, audit, or polish production UI screens and interactive components for
  responsiveness, 6-state resilience, visual stability, and tactile motion craft.
  Use when building interactive views, reviewing UI/CSS PRs, fixing layout shift
  (CLS) or loading flicker, checking design tokens, dark mode, concentric radius,
  tabular numerals, touch targets, keyboard focus, autosave, undo toasts, easing,
  transform-origin, coyote time, or prefers-reduced-motion.
  Triggers: "craft-ui", "UI polish", "UI audit", "CLS", "skeleton screen",
  "design tokens", "dark mode", "autosave", "undo toast", "focus-visible",
  "reduced motion", "concentric radius", "tabular-nums", "coyote time",
  "界面打磨", "UI 审计", "布局偏移", "骨架屏", "暗黑模式", "草稿自动保存", "动效手感", "全状态".
---

# craft-ui: Production UI Responsiveness, State & Motion Craft

Elevate interfaces from "happy-path demo" to durable, fast-feeling, visually stable software. Calibrate every rule to the product profile so feedback adds polish instead of noise.

Load references progressively as needed:
- Latency ladder, caching, 6 states, autosave, undo/poka-yoke -> [references/states-and-speed.md](references/states-and-speed.md)
- CLS, tokens, typography/layout, motion physics, reduced motion, content sites -> [references/visual-and-motion.md](references/visual-and-motion.md)
- Audit report example -> [examples/ui-audit.md](examples/ui-audit.md)

## Operating Rules

- **Mode contract:**
  - `audit` *(default when reviewing existing code or intent is ambiguous)*: read-only report; never modify files.
  - `build` *(when implementing new UI)*: apply Step 1 calibration and Step 3 standards before coding, then run the Self-Check.
  - `polish` *(when user explicitly asks to refine/fix an existing screen)*: identify highest-impact gaps first, apply targeted fixes, and close with a brief change summary + `[Needs Visual/Runtime Check]` items.
- **Language rule:** Reply in the user's conversation language (default English). In `audit` mode, **always keep line 1 `Verdict: <STATUS>` in verbatim English**.
- **Separate static proof from visual/runtime checks:** Tag findings `[Static-Verified]` only when proven in code/CSS. Tag optical alignment, visual hierarchy, real latency, or uninspected upstream theme styles `[Needs Visual/Runtime Check]`.
- **No decorative bloat:** Never add particles, hitstop, or rubber-banding to routine controls or B2B workbenches unless explicitly requested for a milestone.

## Scope & Non-Goals

- **In scope:** Loading timing & feedback, 6-state UI rendering, error input preservation, non-sensitive draft autosave, undo vs confirm, CLS, design tokens, concentric radius, tabular numerals, touch targets/signifiers, keyboard focus, motion curves, spatial continuity, coyote time, and `prefers-reduced-motion`.
- **Out of scope:** Async race conditions, deadlocks, vacuous tests, backend idempotency (`craft-correctness`); button wording & verb consistency (`craft-copy`); product scope/JTBD (handle separately before UI work).

## Step 1: Calibrate by Product Profile

| Profile | Density & Visual Bias | Motion & Speed Bias | Skip by Default |
| --- | --- | --- | --- |
| `Pro Workbench / Tool` (IDE, dashboard, kanban, admin) | High clean density; `tabular-nums`; keyboard-first (`⌘K`, ESC, `:focus-visible`); desktop icons `24-32px` | High-freq nav/tabs `<=60ms` (or `0ms`); local filter `<400ms` | Decorative juice, marketing whitespace, mobile-only `44px` on desktop icons |
| `Consumer / Interactive App` | Balanced density; `>=44x44px` touch targets; clear primary CTA | `ease-out` entrances; anchored `transform-origin`; interruptible springs; milestone-only juice | Ultra-dense pro tables |
| `Content / Marketing Page` (blog, docs, landing) | Editorial hierarchy; **strict zero CLS**; theme-color & anchor `scroll-margin-top` | Calm reveals; `prefers-reduced-motion`; avoid `loading="lazy"` on LCP hero | SPA `Loading` states, native cross-site `<form method="post">` resets, autosave, optimistic UI, `⌘K` |

## Step 2: Optional Pre-Scan for Static Leads

When Node.js (18.3+) is available and auditing multiple UI/CSS files, resolve `<skill_dir>` to the directory containing this `SKILL.md` and run:

```bash
node <skill_dir>/scripts/scan-ui.mjs <target_path...>
```

If `<skill_dir>` is not exposed or unreachable, skip pre-scanning silently and read files directly—do not guess paths. Verify every lead in source and global-theme context before reporting.

## Step 3: Apply the 4 Core Standards

### 1. Latency Feedback Ladder (`SP`)
- `<= 100ms`: instant silent update—never flash a spinner or skeleton.
- `100ms - 300ms` (Doherty `<400ms` flow target): keep frequent filtering/tabs fast via local filtering, SWR (never for live balances/inventory), and intent prefetch (`hover 80ms` / `pointerdown`, GET-only, off under `saveData`).
- `300ms - 3s`: delay spinner/skeleton fade-in by `200-300ms`; match skeleton geometry 1:1 to final content; animate the **result arrival**, not the wait.
- `3s - 10s`: determinate progress or step indicator + working `Cancel`.
- `> 10s`: background execution + completion notification.
- *Static audit proxy:* Do not guess runtime milliseconds—check whether spinners render synchronously at `0ms` on `isFetching` without a delay threshold, or whether long jobs lack a cancel control.

### 2. Six-State & Anti-Loss Resilience (`ST`)
- Cover `Ideal` | `Empty` | `Loading` | `Partial` | `Error` (**never clear user-entered input**, show cause + retry) | `Overflow` (long unbroken strings, CJK/wide text, 320px viewports).
- **Autosave with Security Ban:** Long non-sensitive forms/editors (>30s input) use debounced local draft save + restore banner + clear on submit. **NEVER write passwords, payment credentials, API keys/tokens, or sensitive PII to `localStorage`/`IndexedDB`** (use memory-only state or secure server drafts).
- Routine reversible actions: prefer **Undo toast** over blocking `confirm()`. Irreversible high-risk actions: structural **poka-yoke** guardrails.

### 3. Visual & Layout Stability (`VS`)
- **Zero CLS:** explicit `width` + `height` or `aspect-ratio` on media; reserved height on async banners/cards.
- **Design Tokens:** semantic tokens + `color-scheme` for light/dark parity. *Boundary:* accept Tailwind/utility classes, neutral shadow `rgba(0,0,0,...)`, and SVG/chart palettes.
- **Concentric Radius:** `innerRadius = max(0, outerRadius - padding)` **only for edge-hugging nested elements where `padding < outerRadius`** (never flatten inner inputs/buttons inside padded cards to `0px`).
- **Tabular Numerals:** `tabular-nums` / `.monospacedDigit()` / `tnum` on live counters, timers, metrics, and currency columns.
- **Fitts & Signifiers:** `>=44x44px` on touch/mobile (`pointer: coarse`); separate destructive actions from primary submit; clear signifiers (`cursor`, hover, `:focus-visible`).

### 4. Motion Physics & Input Forgiveness (`MO`)
- **Frequency-Gated Motion:** high-freq switches `<=60ms` (or `0ms`); medium-freq popovers/menus `120-180ms`; low-freq modals/drawers `180-260ms`.
- **Easing & Origin:** entrances use strong `ease-out` (`cubic-bezier(0.16, 1, 0.3, 1)`); exits use faster `ease-in` (~70% duration). Anchor popover `transform-origin` to trigger.
- **Interruptible & Forgiving:** never lock input mid-animation; give hover submenus/drag boundaries `80-150ms` `coyote time`.
- **Reduced Motion:** before flagging missing `prefers-reduced-motion` or `:focus-visible`, check global CSS / root motion provider (`<MotionConfig reducedMotion="user">`). In theme-override/partial repos where upstream theme CSS is absent, mark `[Needs Visual/Runtime Check]` instead of failing blindly. Exempt tiny in-place micro-feedback (`1-2px` press, icon chevron rotate).
- **Milestone-Only Juice (Opt-In):** `hitstop`, `impact frame`, and `rubber-banding` apply only to explicit consumer milestones or sheet/scroll boundaries.

## Severity, Verdict & Audit Report (`audit` mode)

| Severity | Definition |
| --- | --- |
| `High` | Form wipes user input on error, sensitive secrets/PII written to `localStorage`, CLS shifts clickable controls or multi-image content, missing `Error`/`Empty` breaks core screen, input locked during animation, missing `prefers-reduced-motion` on large/flashing motion (global CSS verified), unusable keyboard focus. |
| `Medium` | Raw `confirm()` on routine reversible actions, `0ms` synchronous spinner without delay threshold, missing `tabular-nums` on live counters, hardcoded colors breaking theme switching, `ease-in` entrance or `center`-origin popover, `<44px` mobile touch targets, missing non-sensitive draft autosave on long editors. |
| `Low` | Edge-hugging concentric radius mismatch, minor signifier polish, optional prefetch/SWR enhancement. |

**Unified Line-1 Verdict (keep exact English wording):**
- `Verdict: PASS` — Zero `High` and zero `Medium` findings (`Low` allowed), no unresolved `High`-risk `Open Questions`, and scope was inspected.
- `Verdict: FAIL` — One or more `High` findings.
- `Verdict: NEEDS DECISION` — Zero `High` findings, but one or more `Medium` findings, visual/product trade-offs, or unresolved `High`-risk `Open Questions` requiring owner confirmation.
- `Verdict: BLOCKED` — Target files missing, unreadable, or essential styles unavailable to assess core criteria.

```markdown
Verdict: FAIL

## Product Profile
`<Profile>` (<1-line calibration note: what is emphasized vs skipped>).

## Summary
<1-2 sentences: exact finding counts by severity and top impact.>

## Findings

### [U1] <Short title> (`High` · `ST` · `[Static-Verified]`)
- **Location:** `path/to/file.tsx:91-106`
- **Issue:** <Concrete defect grounded in inspected code.>
- **Fix:** <Minimal, exact remediation.>

## Open Questions
- <Items blocked on missing upstream theme CSS or runtime context, with how to confirm them. Omit if none.>

## Coverage & Verification
- **Inspected:** <Exact files, including global CSS / theme checks.>
- **Not Verified at Runtime:** <Items requiring live browser, device, or upstream theme inspection.>
```

### Re-Review Mode

Preserve finding IDs (`U1`, `U2`, ...), mark fixed items `Resolved`, intentionally kept items `Accepted by author`, and append any new findings with the next ID.

## Self-Check

- [ ] Product Profile was identified and calibrated before judging.
- [ ] In `audit` mode: line 1 is exact verbatim English `Verdict: ...`, no files were modified, and every finding tags `[Static-Verified]` or `[Needs Visual/Runtime Check]`.
- [ ] Global CSS / theme-override boundaries were checked before flagging missing `prefers-reduced-motion` or `:focus-visible`.
- [ ] Sensitive-data `localStorage` ban and concentric-radius `padding < outerRadius` boundary were respected.
- [ ] `Coverage & Verification` lists exact inspected files and runtime/visual verification gaps.
