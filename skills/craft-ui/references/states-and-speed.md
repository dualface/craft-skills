# UI States, Responsiveness & Resilience Reference

Detailed implementation checklist and guardrails for `craft-ui` (`SP` and `ST`).

---

## 1. Latency Feedback Ladder (`SP`)

| Expected Latency | User Perception | Required UI Behavior | Static Audit Proxy & Anti-Pattern |
| --- | --- | --- | --- |
| `<= 100ms` | Instant direct manipulation | Apply result immediately with zero loading indicator; rely on `<16ms` press state. | Flag spinners rendered synchronously at `0ms` on `isFetching` without a delay threshold. |
| `100ms - 300ms` | Inside Doherty `<400ms` flow zone | Keep frequent filtering/tabs fast via local memory index, SWR cache, or intent prefetch. | Flag full-panel blocking reloads on every filter chip click. |
| `300ms - 3s` | Noticeable pause; flow intact | Delay showing loading state by `200-300ms`, then fade in a 1:1 geometry-matched skeleton or inline status. | Flag mismatched skeletons causing CLS or full-screen blocking spinners for partial refreshes. |
| `3s - 10s` | Attention starts drifting | Determinate progress bar or step counter + ETA + working `Cancel` button. | Flag long uploads/exports/jobs with indeterminate spinner and no cancel path. |
| `> 10s` | User leaves context | Allow background execution (job drawer / toast / notification on finish). | Flag modal locks forcing users to stare at multi-minute jobs. |

*Never fabricate runtime millisecond measurements as `[Static-Verified]` during static code review—audit the feedback mechanism and thresholds directly visible in code.*

### Caching & Prediction Guardrails
- **Stale-While-Revalidate (SWR):**
  - Good for: dashboards, issue boards, feeds, revisited lists (0ms cached paint + silent background merge).
  - **Do NOT use for:** live account balances, scarce ticket/inventory counts, or security permissions where stale display causes bad decisions.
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

Check data-bearing interactive components against all 6 states *(on `Content / Marketing Page`, skip SPA `Loading` and native cross-site `<form method="post">` resets)*:

1. **Ideal:** Typical populated data looks clean and scannable.
2. **Empty:** Zero records -> render a purposeful empty state rather than a blank canvas or orphan section heading (see `craft-copy` for wording and read-only/narrow-column exemptions).
3. **Loading:** Geometry matches final content height/columns so swapping in real data produces zero CLS.
4. **Partial:** Missing avatar, null subtitle, optional fields absent, or 1 of 4 widgets failed -> degrade gracefully with fallbacks without breaking alignment.
5. **Error:**
   - **Hard rule:** NEVER wipe user-entered form fields or scroll position on submit failure.
   - Preserve input, highlight failing fields inline, and provide a working retry control.
   - Wrap non-critical sub-widgets in independent error boundaries so one failing card never blanks the page (coordinate with `craft-correctness` `IB`).
6. **Overflow:**
   - Check 60-character unbroken strings (`https://...`, wide CJK/German labels), 0-item and 500-item lists, 320px narrow viewports, and 200% zoom.
   - Apply `min-width: 0` on flex/grid children, explicit `overflow-wrap: anywhere` or intentional `text-overflow: ellipsis` with accessible full text.

---

## 3. Autosave (with Security Ban), Undo & Poka-Yoke (`ST`)

### Autosave / No Lost Work
- Apply to non-sensitive forms/editors where users invest >30 seconds (composers, issue editors, long profile/content forms).
- Implementation baseline: debounced write (`300-800ms`) to `localStorage`/`IndexedDB` wrapped in `try/catch` (graceful degradation in private mode); show subtle `Draft restored` notice with `[Discard draft]` on reload; clear atomically after confirmed submit.
- **HARD SECURITY BAN:** **NEVER** store passwords, payment card details, bank/tax identifiers, API secrets/tokens, or sensitive health/financial PII in `localStorage` or `IndexedDB` (vulnerable to XSS and shared-device leakage). Keep sensitive forms memory-only or use encrypted server-side drafts.

### Action Safety Matrix: Undo vs Confirm vs Poka-Yoke

| Action Type | Examples | Required Pattern |
| --- | --- | --- |
| Routine, reversible | Archive item, remove tag, soft-delete row | **Undo over Confirm:** execute immediately + 5-8s toast with working `[Undo]` (no blocking `confirm()`). |
| Delayed-send / moderate impact | Send email, publish comment | Brief cancel window (5s Undo) OR concise verb-first confirmation (`craft-copy`). |
| Irreversible / high blast radius | Delete production DB/repo, transfer funds, revoke all keys | **Poka-Yoke:** structural friction matching blast radius (type resource name to unlock, disable invalid dates/states up front). |
