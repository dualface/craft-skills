# UI States, Responsiveness & Resilience Reference

Detailed implementation checklist and guardrails for `craft-ui` (`SP` and `ST`).

---

## 1. Latency Feedback Ladder (`SP`)

| Expected Latency | User Perception | Required UI Behavior | Anti-Pattern to Avoid |
| --- | --- | --- | --- |
| `<= 100ms` | Instant direct manipulation | Apply result immediately with zero loading indicator; rely on `<16ms` active/press state. | Flashing a spinner or skeleton for 60ms (creates visual strobe). |
| `100ms - 400ms` | Still inside Doherty flow | Keep frequent filtering/tab switches under 400ms using local memory index, SWR cache, or intent prefetch. | Blocking full-panel reload on every filter chip click. |
| `300ms - 3s` | Noticeable pause; flow intact | Delay showing loading state by `200-300ms`, then fade in a 1:1 geometry-matched skeleton or inline status. | Full-screen blocking modal spinner or mismatched skeleton that causes CLS. |
| `3s - 10s` | Attention starts drifting | Determinate progress bar or step counter + ETA + working `Cancel` button. | Indeterminate spinner with no cancel path. |
| `> 10s` | User leaves context | Allow background execution (job drawer / toast / notification on finish). | Forcing the user to stare at a modal until completion. |

### Caching & Prediction Guardrails
- **Stale-While-Revalidate (SWR):**
  - Good for: dashboards, issue boards, feeds, lists users revisit often (0ms cached paint + silent background merge).
  - **Do NOT use for:** live account balances, scarce ticket/inventory counts, security permissions where stale display causes bad decisions.
- **Prefetch on Intent:**
  - Signals: desktop `mouseenter` (80-120ms delay, cancelled on `mouseleave`) or `pointerdown` (saves 80-150ms before `click`); mobile `IntersectionObserver` near viewport.
  - **Guardrails:** strictly idempotent, lightweight `GET` requests only; automatically disable when `navigator.connection?.saveData` is true.
- **Optimistic UI:**
  - Good for: likes, toggles, checklist ticks, drag-reorder, chat send.
  - **Forbidden for:** payments, transfers, irreversible deletions, high-failure validations.
  - Always pair with `craft-correctness` (`RC`) for tempId reconciliation, rapid-click sequencing, and non-destructive rollback.
- **Animate the Result, Not the Wait:**
  - Keep loading indicators calm (slow subtle pulse or static wireframe). Spend motion budget on a crisp 180-250ms reveal when real content arrives.

---

## 2. Complete 6-State Coverage (`ST`)

Check every data-bearing component or screen against all 6 states:

1. **Ideal:** Typical populated data looks clean and scannable.
2. **Empty:** Zero records -> explain what belongs here + primary creation CTA (+ optional sample data trigger). For zero *search* matches -> state the query, show whether active filters hid results, and give a 1-click `[Reset filters]` button.
3. **Loading:** Geometry matches final content height/columns so swapping in real data produces zero CLS.
4. **Partial:** Missing avatar, null subtitle, optional fields absent, or 1 of 4 widgets failed -> degrade gracefully with initials/fallback without breaking alignment.
5. **Error:**
   - **Hard rule:** NEVER wipe user-entered form fields or scroll position on submit failure.
   - Show plain-language cause + inline field highlight + working retry action (with preserved payload).
   - Wrap non-critical sub-widgets in independent error boundaries so one failing card never blanks the page.
6. **Overflow:**
   - Test 60-character unbroken strings (`https://...`, German/CJK titles), 0-item and 500-item lists, 320px narrow viewports, and 200% zoom.
   - Apply `min-width: 0` on flex/grid children, explicit `overflow-wrap: anywhere` or intentional `text-overflow: ellipsis` with accessible full text.

---

## 3. Autosave, Undo & Poka-Yoke (`ST`)

### Autosave / No Lost Work
- Required for any form/editor where a user invests >30 seconds (composers, issue forms, multi-section settings).
- Implementation baseline: debounced write (300-800ms) to `localStorage`/`IndexedDB` wrapped in `try/catch` (graceful degradation in private mode); show subtle `Draft restored` notice with `[Discard draft]` option on reload; clear storage atomically after confirmed submit.

### Action Safety Matrix: Undo vs Confirm vs Poka-Yoke

| Action Type | Examples | Required Pattern |
| --- | --- | --- |
| Routine, reversible | Archive email, remove tag, delete soft-deletable item | **Undo over Confirm:** execute immediately + 5-8s toast with working `[Undo]` (no blocking modal). |
| Delayed-send / moderate impact | Send email, publish comment | Brief cancel window (e.g., 5s Undo) OR concise verb-first confirmation. |
| Irreversible / high blast radius | Delete production DB/repo, transfer funds, revoke all keys | **Poka-Yoke:** structural friction matching blast radius (type resource name to unlock, disable invalid dates/states up front). |
