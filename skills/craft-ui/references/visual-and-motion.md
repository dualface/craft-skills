# Visual Stability, Layout, Motion & Content-Site Reference

Detailed multi-platform checklist and false-positive boundaries for `craft-ui` (`VS` and `MO`).

---

## 1. Visual & Layout Stability (`VS`)

### Zero Cumulative Layout Shift (CLS)
- Every `<img>`, `<video>`, iframe, and chart container declares **both** `width` and `height` (HTML attributes or CSS), or an explicit `aspect-ratio` (single-dimension `width="100%"` or `height="30"` alone still causes CLS).
- Async banners/toolbars reserve height or overlay cleanly instead of pushing clickable buttons downward mid-click.
- Web fonts use `font-display: swap` or `optional` with fallback metric overrides (`size-adjust`, `ascent-override`) where brand fonts cause reflow.

### Design Tokens & Theme Integrity
- Maintain two layers: primitive palette (`--gray-900`) -> semantic tokens (`--bg-surface`, `--text-muted`, `--border-subtle`, `--radius-md`, `--sp-3`). Components consume only semantic tokens.
- Declare `color-scheme: light` / `color-scheme: dark` on theme root so native scrollbars, inputs, and checkboxes match the active theme.
- **Boundaries (do not over-flag):** accept Tailwind/design-system utility classes, subtle neutral shadows (`rgba(0, 0, 0, ...)`), `mask-image` alpha channels (`#000`), and intentional SVG/chart palettes. Flag raw `#hex`/magic px when they break theme switching or drift across siblings.

### Concentric Radius (Edge-Hugging Nesting Only)
- Formula: `innerRadius = max(0, outerRadius - padding)`
- **Strict precondition:** Apply **ONLY** when a rounded child hugs the rounded corner of its parent (`padding < outerRadius`, e.g., card `radius: 16px, padding: 6px` -> inner cover image `radius: 10px`).
- **Do NOT apply** when `padding >= outerRadius` (e.g., a form card with `radius: 8px` and `padding: 20px` should NOT flatten its inner inputs and buttons to `0px` squares).

### Tabular Numerals (Multi-Platform)
Apply to every live timer, progress percentage, price/currency column, table metric, and badge counter:
- **CSS / Web:** `font-variant-numeric: tabular-nums;` (or `font-feature-settings: "tnum";`)
- **SwiftUI:** `.monospacedDigit()`
- **Android Compose:** `fontFeatureSettings = "tnum"`

### Fitts's Law & Affordance / Signifiers
- **Touch / Mobile (`pointer: coarse`):** minimum `44x44px` hit area (visual icon may be `20-24px` with padding or pseudo-element expansion).
- **Desktop `Pro Workbench`:** compact `24-32px` icon buttons with clear spacing are acceptable—do NOT flag desktop table action icons for `<44px`.
- Separate destructive controls (`Delete`) physically from primary submit controls.
- Signifiers: interactive controls must look interactive (hover state, border/fill, `cursor: pointer`, drag handle `⋮⋮` with `cursor: grab`, unmistakable `:focus-visible` ring).

### Visual-Inspection-Only Checks (Never Fabricate from Code Alone)
Tag `[Needs Visual/Runtime Check]` unless inspecting rendered screenshots:
- **Visual Hierarchy:** One solid primary CTA per region; clear 1 -> 2 -> 3 scan order via size, weight, contrast, and spacing.
- **Optical Alignment:** Asymmetric icons (e.g., play triangle `▶` nudged `+1px` to `+3px` right; pill buttons with leading icon using slightly smaller left padding than right padding).
- **Information Density:** Calibrated to the Product Profile.

---

## 2. Motion Physics & Input Forgiveness (`MO`)

### Frequency-Gated Motion (Aligned 3-Tier Budget)
| Interaction Frequency | Examples | Target Duration |
| --- | --- | --- |
| High (many times/min) | Keyboard row nav, tab switch, filter toggle, command palette open | `0ms - 60ms` (or auto-compress on rapid repeats) |
| Medium (few times/min) | Dropdown, popover, tooltip, hover state, sidebar fold | `120ms - 180ms` |
| Low (rare / milestone) | Modal entrance, drawer slide, onboarding step, completion state | `180ms - 260ms` |

### Easing Curves
- **Entrance / user-initiated reveal:** strong `ease-out`, e.g., `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Exit / dismissal:** shorter `ease-in`, ~70% of entrance duration.
- **Anti-pattern:** `ease-in` or `linear` on drawer/modal/popover entrances feels sticky by 100-150ms. (`ease-in-out` on symmetrical state morphs and `linear` on continuous `infinite` spinners/shimmers are valid.)

### Spatial Continuity & Interruptibility
- Anchor popover/menu `transform-origin` to the trigger corner/edge (`top right`, `top left`), never default `center`.
- Animations must be **interruptible**: never ignore clicks or gate input behind an `isAnimating` boolean; use spring physics or cancellable transitions that redirect smoothly mid-flight.

### Coyote Time (Input Forgiveness)
- Hover submenus and cascading menus: add an `80-150ms` close grace period or safe-triangle geometry so diagonal pointer movement does not snap the submenu shut.

### Reduced Motion Accessibility & Theme-Override Boundary
- Always check **global stylesheets** (`globals.css`, `app.css`) and **root motion providers** (`<MotionConfig reducedMotion="user">`) before flagging a component CSS file for lacking `prefers-reduced-motion` or `:focus-visible`.
- In **Theme Override / Partial Repos** (e.g., Hugo/Astro/WordPress sites where the upstream theme submodule is absent), record unverified global focus/motion rules under **`Open Questions`** with `[Risk: High|Medium|Low]`—never blindly assert `High` defects on inherited rules.
- Replace spatial travel (`transform`, slide, zoom, parallax) and flashing effects under `@media (prefers-reduced-motion: reduce)` with calm `~150ms opacity` fades—do not strip all visual feedback to `0ms`. Exempt subtle in-place micro-feedback (`1-2px` active press, icon chevron rotation).

### Opt-In Milestone Craft (Do Not Over-Apply)
Only recommend or implement on `Consumer / Interactive App` milestones (or when explicitly requested):
- **Hitstop / Juice:** 30-60ms micro-press settle + spring checkmark on genuine milestone completion.
- **Impact Frame:** 1-2 frame high-contrast flash (shutter, payment verified) — MUST degrade to calm fade under `prefers-reduced-motion`.
- **Rubber-Banding:** nonlinear damped boundary resistance `(1 - 1 / (x * c / d + 1)) * d`, where `x` = overscroll pull distance (px), `d` = max rubber-band travel dimension (px), and `c` = damping constant (typically `0.55`), springing back on release.

---

## 3. Content / Static Site Quick-Checks (`Content / Marketing Page`)

When auditing blogs, documentation sites, or landing pages, prioritize these high-leverage checks:
1. **LCP Hero Image:** Never put `loading="lazy"` on the above-the-fold hero/cover image; keep `loading="lazy"` only on below-the-fold article images, always with explicit `width` + `height`.
2. **Sticky-Header Anchor Offset:** Headings targeted by TOC/hash links set `scroll-margin-top` matching header height so anchor jumps are not hidden under a fixed topbar.
3. **Narrow-Screen Code & Tables:** Wrap wide `<pre>` blocks and Markdown `<table>` elements in `overflow-x: auto` containers so 320px viewports never trigger horizontal page scroll.
4. **Theme-Color Parity:** Pair `<meta name="theme-color">` with `media="(prefers-color-scheme: light)"` and `(prefers-color-scheme: dark)` so mobile browser chrome matches the active theme.
5. **Safe Theme Boot Script:** Wrap `localStorage.getItem` in `try/catch` in `<head>` theme-init scripts so restricted WebViews/private modes fall back cleanly to `prefers-color-scheme`.
