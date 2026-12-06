# Correctness Audit Lenses Reference

Deep patterns, multi-language traps, counterexample templates, and boundaries for `craft-correctness`.

---

## 1. Vacuous Truth (`VT`)

A universal statement ("every element in S satisfies P", or `P => Q`) evaluates to `true` when `S` is empty or `P` is never satisfied.

### High-Risk Code Traps
- **JavaScript / TypeScript:**
  - `requiredApprovers.every(u => u.approved)` -> returns `true` when `requiredApprovers` is `[]` (fail-open authorization).
  - `fields.every(f => f.valid)` -> enables form submission before `fields` loads (`[]`).
  - Watch for tautological guards like `items.length >= 0` (always true!).
- **Python:**
  - `all(check(x) for x in items)` -> returns `True` on empty iterable or an already-exhausted generator.
- **Go / Rust / Java / C#:**
  - Loops initialized with `ok := true` that break on violation, returning `ok` without checking `len(items) == 0`.
  - Rust `iter.all(...)`, Java `stream.allMatch(...)`, C# `Enumerable.All(...)` all return `true` on empty sequences.
- **SQL / Policy Engines:**
  - `NOT EXISTS (...)` or empty allow/deny rule sets falling through to allow.

### High-Risk Test Traps (False-Green Tests)
- `for (const row of rows) { expect(row.amount).toBeGreaterThan(0); }` or Go `for _, r := range rows { if ... { t.Fatal(...) } }` -> passes with 0 assertions if `rows` is empty.
- **Timeout-masked vacuity (common in Go/daemon tests):** Test helper stops a subscription/worker on timeout by closing `stop`, which production code treats as a clean `nil` exit -> empty event slice passes a `range` loop with 0 checks.
- Assertions inside `if` branches or `switch` cases without a hit counter or length check.
- Property-based tests (`fast-check`, `hypothesis`) or `assume(...)` filters dropping all non-trivial cases.
- Async assertions (`then(...)`, callbacks) missing `await` or `expect.assertions(n)`.

### Standard Fixes
- Fail closed on empty collections: `items.length > 0 && items.every(...)`.
- In tests, assert `expect(items.length).toBeGreaterThan(0)` / `len(rows) > 0` / hit-counter flags before or after the loop.

---

## 2. Liveness & Terminal States (`LV`)

**Safety** says "nothing bad happens"; **Liveness** says "something good eventually happens." A frozen program satisfies most safety checks while failing liveness completely.

### What to Audit
- **UI Loading / Submit Locks:** `setLoading(true)` or `isSubmitting = true` where a thrown error, early `return`, rejected promise, HTTP timeout, or component unmount bypasses cleanup (`finally`).
- **Locks / Leases / Semaphores:** Acquired mutex (`Lock`/`RLock`), file lock, or distributed lease without `try/finally`, Go `defer mu.Unlock()`, Rust RAII guard, or TTL expiry. *Note for Go:* short 2-3 line critical sections (`mu.Lock(); x++; mu.Unlock()`) with no early return/panic path are idiomatic and NOT a bug.
- **State Machines:** Pending states (`uploading`, `authenticating`, `reconnecting`) lacking exit transitions on `ERROR`, `TIMEOUT`, or `CANCEL`.
- **Retries, Budgets & Polling:**
  - Infinite retries without `maxAttempts`, cancellation (`AbortSignal` / `context.Context`), or jittered backoff.
  - **Unclamped retry sleep:** A retry loop with an overall budget (e.g., 30s contention limit) sleeping for an unclamped interval (e.g., `--refresh 3600s`) instead of `min(interval, remainingBudget)`.
- **Network / RPC Timeouts:** Check whether the project's shared HTTP/RPC client wrapper already configures a default timeout before flagging individual calls; if the wrapper is outside audited scope, record under `Open Questions`.
- **Go Context & Goroutine Lifecycles:**
  - Using `err == context.Canceled` / `context.DeadlineExceeded` instead of `errors.Is` (misses wrapped errors).
  - Spawning background goroutines with `context.Background()` detached from parent shutdown, or calling `Close()` on shared state without joining active worker goroutines.

---

## 3. Concurrency, Ordering & Consistency (`RC`)

### Overlapping Async Reads (Last-Write-Wins Bug)
- **Trigger:** User types `"r"` (Request 1, 600ms), then `"react"` (Request 2, 120ms). Request 2 renders `"react"`, then Request 1 resolves and overwrites state with `"r"`.
- **Audit targets:** Search autocomplete, filter chips, pagination, tab switching, route-param fetching, `useEffect` fetches, TUI/daemon async refresh pipelines.
- **Fixes:** Cancel superseded requests (`AbortController` / `context.WithCancel`) AND/OR ignore responses whose monotonic `requestId !== latestRequestId`.

### Sync + Async Dual-Path Desync
- **Trigger:** A synchronous refresh or mutation updates state directly, but forgets to bump/invalidate an in-flight async read sequence number. The older async read later completes with matching `seq` and overwrites the fresh synchronous state.
- **Fix:** Every synchronous write/refresh must invalidate or advance the async read sequence counter.

### Optimistic UI Traps
1. **Temporary ID reconciliation:** Item created with `tempId` gets edited/deleted before server returns real `id`.
2. **Rapid toggle race:** Clicking Like `on -> off -> on` in 300ms causes out-of-order responses to flip UI erratically unless serialized or version-stamped.
3. **Destructive rollback:** Request B fails and restores a stale pre-B snapshot, wiping out Request C that succeeded concurrently. Revert only B's delta or replay pending mutations.
4. **Forbidden domain:** Irreversible, financial, or high-failure mutations (payments, transfers, destructive deletes, scarce inventory) must not fake optimistic success (`High` when audited here; UX gating also covered in `craft-ui`).

### Read-After-Write / Client Linearizability
- **Trigger:** User saves settings/profile (`PATCH` returns 200), immediately navigates or refetches, and reads stale cache or lagging replica -> UI visibly flashes back to old state.
- **Fixes:** Update local cache atomically from mutation response, version-stamp cache entries monotonically, or use short-window read-your-writes / primary reads.
- **Boundary:** Do not demand strong linearizability on stale-tolerant analytics, view counters, or multi-user activity feeds.

---

## 4. Deadlock & Livelock (`DL`)

### Concurrency Deadlocks
- Check Coffman conditions (mutual exclusion, hold-and-wait, no preemption, circular wait): inconsistent lock ordering (`A -> B` vs `B -> A`), calling user callbacks while holding a mutex, blocking on unbuffered channels without `select` on `ctx.Done()`, or thread-pool starvation (outer task blocking on inner task queued to the same bounded pool).

### UI & State-Machine Deadlocks / Livelocks
- **Self-cancelling read livelock:** A periodic refresh checks an already-cleared queue field instead of tracking the in-flight ID, repeatedly cancelling and restarting the same slow read so it never finishes.
- **Modal / Focus-Trap Deadlock:** Multiple global overlays mounted simultaneously, trapping focus or blocking dismissal. Fix: single priority modal queue.
- **Layout Livelock:** `ResizeObserver` mutating size/overflow across a scrollbar threshold infinitely. Fix: hysteresis, `requestAnimationFrame`, or `scrollbar-gutter: stable`.
- **Retry Livelock:** Multiple clients retrying on identical fixed intervals after 429/collision without random jitter.

---

## 5. Idempotency, Backpressure & Failure Isolation (`IB`)

### Idempotency
- Mutations with real side effects (order creation, charge, credit deduction, email/webhook dispatch, job provisioning) must deduplicate network retries and double-submits via `Idempotency-Key` or natural unique constraints.

### Backpressure & Event Rate Control
- **High-rate streams (WebSocket, SSE, terminal/log streams):** Avoid per-message `setState`/DOM writes and unbounded `.push()` arrays. Use a bounded ring buffer + `requestAnimationFrame`/time-window batching + drop-oldest or producer backpressure.
- **Debounce vs Throttle (never swap them):**
  - **Debounce** (wait for pause, fire last): search input, form validation, autosave.
  - **Throttle** (steady max cadence): `scroll`, `resize`, `mousemove`/`pointermove`, progress updates. Note: `{ passive: true }` is NOT throttling.

### Failure Isolation & Tail Latency (P99)
- Wrap secondary widgets and `localStorage` access in independent error boundaries / `try-catch` fallbacks so failures never blank the core path (missing isolation that crashes the core flow is `High`; affecting only a secondary widget is `Medium`; see `craft-ui` for fallback UI presentation).
- Avoid single-budget serial loops or blocking `Promise.all` across heterogeneous backends where one hanging P99 dependency starves healthy backends (probability of hitting P99 across `N` calls is `1 - 0.99^N`). Use per-backend sub-timeouts, concurrent fan-out, or `Promise.allSettled` for non-critical dependencies.

---

## 6. Stable Identity (`SI`)

- **Anti-pattern:** `items.map((item, i) => <Row key={i} />)`, `` key={`row-${index}`} ``, `:key="index"`, or `key={Math.random()}` / `crypto.randomUUID()` inside render on lists supporting insert, delete, filter, or reorder.
- **Fix:** Bind `key` to a stable entity ID created once with the data item.
- **Boundary:** Do not flag static, immutable, stateless lists (e.g., fixed breadcrumbs or static skeleton rows).
