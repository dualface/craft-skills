# Example: `craft-correctness` Audit Report

```markdown
Verdict: FAIL

## Summary
Found 1 Critical fail-open authorization bug (`VT`), 2 High defects (stuck loading mask on error `LV`, out-of-order search overwrite `RC`), and 1 Medium latent vacuous unit test (`VT`).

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

### [C4] Order-validation test turns silently green if fixture filters to empty (`Medium` · `VT`)
- **Location:** `src/release/__tests__/gate.test.ts:51-58`
- **Counterexample:** Current `seed` produces 3 items so assertions run today, but if fixture status casing changes and `filterPending(seed)` returns `[]`, `for (const item of items) { expect(...); }` executes 0 times and Vitest still reports PASS.
- **Impact:** Latent false-green regression test (would silently mask future filter regressions).
- **Fix:** Add `expect(items.length).toBeGreaterThan(0);` immediately before the loop.

## Open Questions
- [Risk: High] `src/release/api.ts:112` — `POST /v1/deployments` retries on 503 via client interceptor; confirm whether the backend service enforces `Idempotency-Key` deduplication (backend handler is in another repo outside this diff).

## Coverage & Verification
- **Inspected:** `src/release/gate.ts`, `src/release/api.ts`, `src/components/DeployModal.tsx`, `src/hooks/useRepoSearch.ts`, `src/release/__tests__/gate.test.ts`.
- **Lenses Applied:** `VT`, `LV`, `RC`, `DL`, `IB`, `SI`.
- **Lenses Skipped:** None.
- **Not Verified at Runtime:** Live concurrency/load behavior and backend idempotency deduplication (static inspection only).
```
