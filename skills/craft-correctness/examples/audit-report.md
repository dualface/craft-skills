# Example: `craft-correctness` Audit Report

```markdown
Verdict: FAIL

## Summary
Found 1 Critical fail-open authorization bug (`VT`), 2 High defects (stuck loading mask on error `LV`, out-of-order search overwrite `RC`), and 1 Medium false-green unit test (`VT`).

## Findings

### [C1] Empty approver list bypasses release gate (`Critical` · `VT`)
- **Location:** `src/release/gate.ts:28-34`
- **Counterexample:** When `getRequiredApprovers(env)` returns `[]` (e.g., a newly created environment missing an approval policy row), `approvers.every(a => a.status === 'approved')` evaluates to `true` and promotes the release without any approval.
- **Impact:** Fail-open deployment bypass in unconfigured or partially migrated environments.
- **Fix:** Fail closed when empty: `if (approvers.length === 0) return { allowed: false, reason: 'no_approvers_configured' };`.

### [C2] Submit button stays permanently disabled after network error (`High` · `LV`)
- **Location:** `src/components/DeployModal.tsx:64-82`
- **Counterexample:**
  1. User clicks `Deploy`, setting `setSubmitting(true)`.
  2. `api.triggerDeploy()` throws `TypeError: Failed to fetch` (offline).
  3. Execution jumps to `catch`, shows a toast, and returns early; `setSubmitting(false)` on line 80 never runs.
- **Impact:** Modal button remains stuck in loading state until full page refresh.
- **Fix:** Move `setSubmitting(false)` into a `finally` block and abort the request on modal unmount.

### [C3] Slow search response overwrites newer query results (`High` · `RC`)
- **Location:** `src/hooks/useRepoSearch.ts:19-33`
- **Counterexample:**
  1. User types `"k"` -> Request #1 starts (takes 450ms).
  2. User types `"kander"` -> Request #2 starts (takes 90ms) and updates `results` with `"kander"`.
  3. Request #1 resolves later and calls `setResults(data)` with stale `"k"` results.
- **Impact:** Displayed results silently disagree with the search input value.
- **Fix:** Create an `AbortController` per effect run (aborting in cleanup) and guard `setResults` with a monotonic `requestId` ref.

### [C4] Order-validation test passes with zero assertions on empty fixture (`Medium` · `VT`)
- **Location:** `src/release/__tests__/gate.test.ts:51-58`
- **Counterexample:** `const items = filterPending(seed);` returns `[]` if fixture status casing changes; the `for (const item of items) { expect(...); }` loop runs 0 times and Vitest reports PASS.
- **Impact:** Silent false-green regression test.
- **Fix:** Add `expect(items.length).toBeGreaterThan(0);` immediately before the loop.

## Open Questions
- `src/release/api.ts:112` — `POST /v1/deployments` retries on 503 via client interceptor; confirm whether backend enforces `Idempotency-Key` deduplication (server handler was outside the audited diff).

## Coverage & Verification
- **Inspected:** `src/release/gate.ts`, `src/components/DeployModal.tsx`, `src/hooks/useRepoSearch.ts`, `src/release/__tests__/gate.test.ts`.
- **Lenses Applied:** `VT`, `LV`, `RC`, `DL`, `IB`, `SI`.
- **Lenses Skipped:** None.
- **Not Verified at Runtime:** Live concurrency/load behavior and backend idempotency deduplication (static inspection only).
```
