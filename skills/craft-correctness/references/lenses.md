# Correctness Audit Lenses Reference

Deep patterns, multi-language traps, counterexample templates, and boundaries for `craft-correctness`.

---

## 1. Vacuous Truth (`VT`)

A universal statement ("every element in S satisfies P", or `P => Q`) evaluates to `true` when `S` is empty or `P` is never satisfied.

### High-Risk Code Traps
- **JavaScript / TypeScript:**
  - `requiredApprovers.every(u => u.approved)` -> returns `true` when `requiredApprovers` is `[]` (fail-open authorization).
  - `fields.every(f => f.valid)` -> enables form submission when `fields` has not finished loading (`[]`).
- **Python:**
  - `all(check(x) for x in items)` -> returns `True` on empty iterable or exhausted generator.
  - Note: passing a generator twice makes the second `all(gen)` vacuous `True`!
- **Go / Rust / Java / C#:**
  - Loops initialized with `ok := true` that break on violation, returning `ok` without checking `len(items) == 0`.
  - Rust `iter.all(...)`, Java `stream.allMatch(...)`, C# `Enumerable.All(...)` all return `true` on empty sequences.
- **SQL / Policy Engines:**
  - `NOT EXISTS (...)` or empty allow/deny rule sets falling through to allow.

### High-Risk Test Traps (False-Green Tests)
- `for (const row of rows) { expect(row.amount).toBeGreaterThan(0); }` -> passes with 0 assertions if `fetchRows()` / mock returns `[]`.
- Assertions guarded by `if (item.hasError) { expect(...); }` that never execute because the setup never triggered the branch.
- Property-based tests (`fast-check`, `hypothesis`) or `assume(precondition)` filters so strict that all generated cases are discarded or trivial.
- Async test callbacks (`then(...)`, event listeners) missing `await` or `expect.assertions(n)` so the test finishes before assertions run.

### Standard Fixes
- Guard non-emptiness explicitly: `items.length > 0 && items.every(...)` (or fail-closed when empty).
- In tests, assert `expect(items.length).toBeGreaterThan(0)` or `expect.assertions(n)` before iterating.

---

## 2. Liveness & Terminal States (`LV`)

**Safety** says "nothing bad happens"; **Liveness** says "something good eventually happens." A frozen program satisfies most safety checks while failing liveness completely.

### What to Audit
- **UI Loading / Submit Locks:** `setLoading(true)` or `isSubmitting = true` where a thrown error, early `return`, rejected promise, HTTP timeout, or component unmount bypasses `setLoading(false)`.
- **Locks / Leases / Semaphores:** Acquired mutex/file-lock/distributed-lock without `try/finally`, Go `defer mu.Unlock()`, Rust RAII guard, or TTL expiry on crash.
- **State Machines:** States like `uploading`, `authenticating`, `reconnecting` with no transition out on `ERROR`, `TIMEOUT`, or `CANCEL`.
- **Retries & Polling:** Infinite retry loops without `maxAttempts`, cancellation signal (`AbortSignal` / `context.Context`), or exponential backoff + jitter.
- **Network Calls:** `fetch` / HTTP clients / RPCs without a timeout (`AbortSignal.timeout` / `context.WithTimeout`).

### Standard Fixes
- Put terminal cleanup in `finally` / `defer` / RAII drop guards.
- Enforce bounded timeouts and explicit `CANCEL` / `ERROR` escape transitions on every pending state.

---

## 3. Concurrency, Ordering & Consistency (`RC`)

### Overlapping Async Reads (Last-Write-Wins Bug)
- **Trigger:** User types `"r"` (Request 1, takes 600ms), then types `"react"` (Request 2, takes 120ms). Request 2 renders `"react"`, then Request 1 arrives and overwrites the list with `"r"`.
- **Audit targets:** Search autocomplete, filter chips, pagination, tab switching, route-param data fetching, `useEffect` async fetches.
- **Standard fixes:** Cancel superseded requests via `AbortController` AND/OR ignore responses whose monotonic `requestId !== latestRequestId`.

### Optimistic UI Three Traps
1. **Temporary ID reconciliation:** User creates item (`tempId`), then immediately edits/deletes it before server returns real `id`.
2. **Rapid toggle race:** User clicks Like `on -> off -> on` in 300ms; out-of-order responses flip UI erratically unless serialized or version-stamped.
3. **Destructive rollback:** Request B fails and rolls back to full pre-B snapshot, wiping out Request C that succeeded concurrently. Rollback must revert only B's delta or replay pending mutations cleanly.
4. **Forbidden domain:** Flag optimistic success on irreversible, high-risk, or high-failure operations (payments, transfers, destructive deletes, scarce inventory booking).

### Read-After-Write / Client Linearizability
- **Trigger:** User saves settings/profile/status (`POST/PATCH` returns 200), immediately navigates or triggers refetch, and reads stale cached data or lagging read-replica -> UI visibly flashes back to the old value.
- **Standard fixes:** Update local cache atomically from mutation response, stamp cache entries with monotonic version/timestamp so older query responses cannot overwrite newer writes, or use short-window read-your-writes / primary reads.

### Boundary (Do Not Over-Flag)
- Do not demand strong linearizability on eventually-consistent dashboards, view counters, or multi-user activity feeds where brief staleness is expected and harmless.

---

## 4. Deadlock & Livelock (`DL`)

### Concurrency Deadlocks
- Check Coffman conditions (mutual exclusion, hold-and-wait, no preemption, circular wait).
- Flag code paths acquiring locks `A` then `B` in one function and `B` then `A` in another.
- Flag synchronous blocking inside single-threaded event loops or bounded worker pools waiting on tasks queued to the same pool (thread-pool starvation deadlock).
- Flag unbuffered channels in Go where sender/receiver exits early on error without `select` on `ctx.Done()`.

### UI Deadlocks & Livelocks
- **Modal / Focus-Trap Deadlock:** Two global overlays (e.g., session-expired modal + error dialog) mounted concurrently, each trapping focus or blocking dismissal of the other. Fix: single priority modal queue.
- **Layout Livelock:** `ResizeObserver` callback changes element height/width or adds content that toggles a scrollbar, changing container width, re-firing `ResizeObserver` forever. Fix: guard with hysteresis / `requestAnimationFrame` / fixed `scrollbar-gutter: stable`.
- **Retry Livelock:** Multiple clients retrying on identical fixed intervals after collision/429 without random jitter.

---

## 5. Idempotency, Backpressure & Failure Isolation (`IB`)

### Idempotency
- **Audit targets:** Order creation, payment charges, credit deduction, email/webhook dispatch, resource provisioning, job submission.
- **Check:** If the client retries due to timeout/offline reconnect or double-click, does the server deduplicate using a client-generated `Idempotency-Key` (or natural unique key) and return the original result?

### Backpressure & Event Rate Control
- **High-rate streams (WebSocket, SSE, terminal/log streams, telemetry):**
  - Anti-pattern: calling `setState` / DOM append on every incoming frame, or pushing into an unbounded array (`logs.push(msg)` -> OOM).
  - Fix: bounded ring buffer + batch UI flushes via `requestAnimationFrame` (or time-slice window) + server pause/drop-oldest policy.
- **Debounce vs Throttle (never swap them):**
  - **Debounce** (wait for pause, fire last): search input, form validation, autosave.
  - **Throttle** (steady max cadence): `scroll`, `resize`, `mousemove`/`pointermove`, progress reporters.

### Failure Isolation & Tail Latency (P99)
- **Graceful degradation:** Secondary widgets (recommendations, telemetry, avatars, `localStorage` in private mode) must be wrapped in independent error boundaries / `try-catch` fallbacks so they never crash the core user path.
- **Tail latency amplification:** If a screen fans out to `N` endpoints via a single blocking `Promise.all`, probability of hitting a P99 outlier is `1 - 0.99^N` (for `N=20`, ~18%). Prefer independent streaming/suspense boundaries or `Promise.allSettled` for non-critical dependencies, and eliminate avoidable serial request waterfalls.

---

## 6. Stable Identity (`SI`)

- **Anti-pattern:** `items.map((item, i) => <Row key={i} ... />)` or `:key="index"` or `key={Math.random()}` on lists that support insertion at top/middle, deletion, filtering, or sorting.
- **Failure mode:** Uncontrolled inputs, focus, checkboxes, open disclosures, or animations attach to the wrong item after reorder/removal; random keys force full remounts on every render.
- **Fix:** Bind `key` to a stable entity ID generated at creation time.
- **Boundary:** Do not flag static, immutable lists (e.g., fixed breadcrumb segments or static skeleton placeholders) that never reorder or hold local state.
