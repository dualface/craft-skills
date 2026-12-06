# Visual Stability, Layout & Motion Reference

Detailed multi-platform checklist and boundaries for `craft-ui` (`VS` and `MO`).

---

## 1. Visual & Layout Stability (`VS`)

### Zero Cumulative Layout Shift (CLS)
- Every `<img>`, `<video>`, iframe, and chart container declares explicit `width`/`height` or CSS `aspect-ratio`.
- Async banners/toolbars reserve height or overlay cleanly instead of pushing clickable buttons downward mid-click.
- Web fonts use `font-display: swap` or `optional` with fallback metric overrides (`size-adjust`, `ascent-override`) where brand fonts cause reflow.

### Design Tokens & Theme Integrity
- Maintain two layers: primitive palette (`--gray-900`) -> semantic tokens (`--bg-surface`, `--text-muted`, `--border-subtle`, `--radius-md`, `--sp-3`). Components consume only semantic tokens.
- Declare `color-scheme: light` / `color-scheme: dark` on theme root so native scrollbars, inputs, and checkboxes match the active theme.
- No scattered `#hex`, `rgba()`, raw `font-size: 13px`, or inline `cubic-bezier(...)` outside token definitions.

### Concentric Radius
- When a rounded child sits inside a padded rounded container:
  `innerRadius = max(0, outerRadius - padding)`
- Example: outer card `border-radius: 16px` with `padding: 6px` -> inner image/button uses `border-radius: 10px` (or `calc(var(--card-radius) - var(--card-pad))`).

### Tabular Numerals (Multi-Platform)
Apply to every live timer, progress percentage, price/currency column, table metric, and badge counter:
- **CSS / Web:** `font-variant-numeric: tabular-nums;`
- **SwiftUI:** `.monospacedDigit()`
- **Android Compose:** `fontFeatureSettings = "tnum"`

### Fitts's Law & Affordance / Signifiers
- Touch targets: minimum `44x44px` hit area (visual icon may be `20-24px` with expanded padding/pseudo-element hit box).
- Desktop spacing: separate destructive controls (`Delete`) physically from primary submit controls.
- Signifiers: interactive text/controls must be visually distinguishable from static text (hover state, border/fill, `cursor: pointer`, drag handle `⋮⋮` with `cursor: grab`, unmistakable `:focus-visible` ring).

### Visual-Inspection-Only Checks (Never Fabricate from Code Alone)
Mark `[Needs Visual/Runtime Check]` unless inspecting rendered screenshots:
- **Visual Hierarchy:** One solid primary CTA per region; clear 1 -> 2 -> 3 scan order via size, weight, contrast, and spacing (prefer spacing over excess divider lines).
- **Optical Alignment:** Asymmetric icons (e.g., play triangle `▶` shifted +1 to +3px right; pill buttons with leading icon using slightly smaller left padding than right padding).
- **Information Density:** Calibrated to the Product Profile (compact aligned rows for pro workbenches; generous breathing room for editorial/marketing pages).

---

## 2. Motion Physics & Input Forgiveness (`MO`)

### Frequency-Gated Motion
| Interaction Frequency | Examples | Target Duration |
| --- | --- | --- |
| Very high (many times/min) | Keyboard row navigation, tab switch, filter toggle, command palette open | `0ms - 60ms` (or auto-compress on rapid repeats) |
| Medium (few times/min) | Dropdown, popover, tooltip, hover state, sidebar fold | `120ms - 180ms` |
| Low (rare / milestone) | Modal entrance, drawer slide, onboarding step, completion state | `180ms - 280ms` |

### Easing Curves
- **Entrance / user-initiated reveal:** strong `ease-out`, e.g., `cubic-bezier(0.16, 1, 0.3, 1)` (fast start feels responsive; gentle settle).
- **Exit / dismissal:** shorter `ease-in`, ~70% of entrance duration (gets out of the way cleanly).
- **Anti-pattern:** `ease-in` or `linear` on drawer/modal/popover entrances makes the UI feel sluggish by 100-150ms.

### Spatial Continuity & Interruptibility
- Set `transform-origin` on popovers, menus, and tooltips to the corner/edge of the triggering element (e.g., `top right` for a top-right menu button), never default `center`.
- Animations must be **interruptible**: never ignore clicks or lock state with an `isAnimating` boolean during a transition; prefer spring physics or cancellable CSS transitions/Web Animations that redirect smoothly from the current position.

### Coyote Time (Input Forgiveness)
- Hover submenus and cascading menus: add an `80-150ms` close grace period or safe-triangle geometry so diagonal pointer movement does not snap the submenu shut.
- Drag/swipe thresholds: tolerate slight off-axis jitter before cancelling a gesture.

### Reduced Motion Accessibility (`prefers-reduced-motion`)
- Always pair spatial transitions (`transform`, slide, zoom, parallax) and flashing effects with:
  ```css
  @media (prefers-reduced-motion: reduce) {
    /* Replace spatial travel with calm in-place opacity transition (~150ms) */
  }
  ```
- **Anti-pattern:** nuking every transition to `0ms` removes helpful state-change continuity; prefer replacing movement with subtle opacity/color transitions.

### Opt-In Milestone Craft (Do Not Over-Apply)
Only recommend or implement when the product profile is `Consumer / Interactive App` AND the action is a genuine milestone (or the user explicitly requests tactile/game-feel polish):
- **Hitstop / Juice:** 30-60ms micro-press settle + spring checkmark + restrained feedback on milestone completion (e.g., release shipped, streak completed).
- **Impact Frame:** 1-2 frame high-contrast flash (e.g., screenshot shutter, payment verified) — MUST degrade cleanly to calm fade under `prefers-reduced-motion`.
- **Rubber-Banding:** nonlinear damped resistance at scroll or draggable-sheet boundaries, e.g., `(1 - 1 / (x * c / d + 1)) * d`, springing back cleanly on release.
