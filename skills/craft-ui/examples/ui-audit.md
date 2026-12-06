# Example: `craft-ui` Audit Report

```markdown
Verdict: FAIL

## Product Profile
`Pro Workbench / Tool` (high-frequency task board; calibrated for high signal density, <=60ms tab/filter transitions, keyboard navigation, compact 28px desktop icon buttons, and zero decorative juice).

## Summary
Found 2 High defects (form clears user input on save error; missing `prefers-reduced-motion` on slide-over animations with global CSS and root layout verified), 3 Medium issues (native `confirm()` on reversible archive, 0ms synchronous filter spinner without delay threshold, missing `tabular-nums` on live elapsed timers), and 1 Low visual-check item.

## Findings

### [U1] Create-task form resets all fields when submission fails (`High` · `ST` · `[Static-Verified]`)
- **Location:** `src/components/TaskDrawer.tsx:91-106`
- **Issue:** `catch` branch calls `resetForm()` alongside showing the error banner, wiping title and description on a transient network error.
- **Fix:** Preserve form values on error, keep focus on the error summary/retry button, and add debounced `localStorage` draft autosave for non-sensitive task text (excluding any secret/credential fields).

### [U2] Drawer and toast slide animations ignore `prefers-reduced-motion` (`High` · `MO` · `[Static-Verified]`)
- **Location:** `src/styles/drawer.css:14-48` (verified absent in `src/styles/globals.css` and `src/app/layout.tsx`)
- **Issue:** Full-panel `transform: translateX(100%)` slide transitions have no `@media (prefers-reduced-motion: reduce)` override anywhere in the app.
- **Fix:** Replace `translateX` travel with an in-place `150ms opacity` transition under `prefers-reduced-motion: reduce`.

### [U3] Reversible task archive uses blocking `window.confirm()` (`Medium` · `ST` · `[Static-Verified]`)
- **Location:** `src/components/TaskRow.tsx:58`
- **Issue:** Archiving is soft-deletable and reversible, yet interrupts workbench flow with a browser confirm dialog.
- **Fix:** Archive immediately and show a 6-second toast with a working `[Undo]` button.

### [U4] Filter spinner renders synchronously at 0ms without a delay threshold (`Medium` · `SP` · `[Static-Verified]`)
- **Location:** `src/pages/BoardPage.tsx:74`
- **Issue:** Spinner renders immediately whenever `isFetching` flips true with no `200-300ms` delay, causing flicker on fast or cached filter switches.
- **Fix:** Delay spinner/skeleton visibility by `250ms` and keep previous rows visible during background revalidation.

### [U5] Live task elapsed timers jitter horizontally (`Medium` · `VS` · `[Static-Verified]`)
- **Location:** `src/styles/board.css:112`
- **Issue:** `.elapsed-timer` updates every second without `font-variant-numeric: tabular-nums`.
- **Fix:** Add `font-variant-numeric: tabular-nums;` to `.elapsed-timer` and numeric metric columns.

### [U6] Header play/pause icon visual centering (`Low` · `VS` · `[Needs Visual/Runtime Check]`)
- **Location:** `src/components/RunButton.tsx:24`
- **Issue:** Triangular play SVG is centered symmetrically inside a circular button; visually likely leans slightly left.
- **Fix:** Inspect rendered button in browser and nudge icon `+1px` to `+2px` right if needed.

## Coverage & Verification
- **Inspected:** `src/pages/BoardPage.tsx`, `src/components/TaskDrawer.tsx`, `src/components/TaskRow.tsx`, `src/components/RunButton.tsx`, `src/app/layout.tsx`, `src/styles/drawer.css`, `src/styles/board.css`, `src/styles/globals.css`.
- **Not Verified at Runtime:** Actual CLS score, real filter latency against production dataset, rendered optical alignment, and keyboard tab order in a live browser.
```
