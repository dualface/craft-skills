---
name: craft-correctness
description: >-
  Adversarial code, concurrency, state-machine, and test correctness audit.
  Use when reviewing PRs, debugging flaky or stuck states, auditing auth/validation
  logic, checking async state transitions or backend mutations, or verifying tests
  are not vacuously green. Catches vacuous truth (.every/all/empty loop assertions),
  liveness dead-ends (stuck spinners/locks/unclamped sleeps), race conditions (LWW,
  optimistic rollback, sync/async desync, stale reads), deadlocks/livelocks, missing
  idempotency, missing backpressure, failure amplification, and unstable list keys.
  Triggers: "craft-correctness", "correctness audit", "vacuously true", "false-green",
  "race condition", "stale overwrite", "liveness", "deadlock", "idempotency",
  "double submit", "duplicate charge", "backpressure", "正确性审计", "空真", "假绿测试",
  "竞态", "旧数据闪回", "一直转圈", "卡死", "死锁", "重复提交", "幂等", "背压".
---

# craft-correctness: Adversarial Correctness & Concurrency Audit

Audit code and tests for silent semantic defects that pass typecheckers, linters, and happy-path tests but fail under empty inputs, overlapping requests, retries, partial failures, or real load.

Read [references/lenses.md](references/lenses.md) before auditing to apply language-specific patterns (JS/TS, Python, Go, Rust, SQL) and scope boundaries.

## Operating Rules

- **Default to read-only audit.** Do not edit target files unless the user explicitly asks you to apply fixes.
- **Reply in the user's conversation language** (default English if unspecified). **Always keep line 1 `Verdict: <STATUS>` in verbatim English**, along with code identifiers, file paths, and lens codes.
- **Independent review friendly.** Do not assume prior author intent. You may read 1 hop into direct callers/callees (read-only) to verify invariants or shared client timeouts; anything beyond scope goes under `Open Questions`—never guess.
- **Counterexample required.** Every finding must include a concrete minimal failing input or 2-3 step concurrency sequence grounded in the inspected code. Without one, list it under `Open Questions` instead.
- **No vacuous clean passes.** Always state exact files/symbols inspected, lenses applied, lenses skipped (with reason), and what remains unverified at runtime.

## Scope & Non-Goals

- **In scope:** Business logic, auth/permission guards, async data flows, state machines, optimistic rollback/reconciliation, streaming/event handlers, backend mutations, retries, failure isolation, dynamic list keys, and unit/integration/E2E tests.
- **Out of scope:** Visual styling, layout polish, loading UX/skeletons, motion curves (use `craft-ui`); UI/CLI wording and verb consistency (use `craft-copy`); product scope or PRD trade-offs (handle separately before code audit).

## Audit Workflow

### Step 1: Identify Scope and Stack

Determine target files or diff and map lenses cleanly (every lens must be either applied or explicitly skipped):
- `Backend / API` -> apply `VT`, `LV`, `RC`, `DL`, `IB`; skip `SI`.
- `Frontend / Client` -> apply all 6 lenses (`VT`, `LV`, `RC`, `DL`, `IB`, `SI`).
- `CLI / Daemon / Stream / TUI` -> apply `VT`, `LV`, `RC`, `DL`, `IB`; skip `SI` (unless rendering keyed dynamic UI lists).
- `Tests / Validation` -> apply `VT`, `RC`, `LV`; apply `DL`/`IB` only to concurrency/load tests; skip `SI`.

### Step 2: Optional Pre-Scan for Leads

When Node.js (18.3+) is available and scope spans multiple files, resolve `<skill_dir>` to the directory containing this `SKILL.md` and run:

```bash
node <skill_dir>/scripts/scan-hints.mjs <target_path...>
```

If `<skill_dir>` is not exposed by the runtime or the script cannot be located, skip this step silently and read the target code directly—do not guess paths. Treat scanner hits strictly as **leads, never findings**: verify every hit in source context, and never stop at scanner hits alone.

### Step 3: Run the 6 Adversarial Lenses

Inspect target code systematically through each applicable lens (deep multi-language traps in [references/lenses.md](references/lenses.md)):

| Code | Lens | Core Question to Break the Code |
| --- | --- | --- |
| `VT` | **Vacuous Truth** | What happens when the collection is empty (`[]`, `{}`), filtered to zero, or a test helper times out cleanly? Does `.every()` / `all()` / a loop-based assertion pass silently? |
| `LV` | **Liveness & Terminal States** | Can a loading state, disabled button, overlay, lock, lease, retry loop, or pending state stay stuck or exceed its budget on error, timeout, abort, early return, unclamped sleep, or unmount? |
| `RC` | **Concurrency, Ordering & Consistency** | If two requests overlap and return out of order, does the older response overwrite newer state (LWW)? Can a sync refresh be overwritten by an in-flight async read? On rapid optimistic toggles, can rollback clobber a later succeeding write? Can an immediate read-after-write flash back stale data? |
| `DL` | **Deadlock & Livelock** | Can locks/channels wait in a cycle? Can global modals or focus traps lock each other out? Can a `ResizeObserver` oscillate around a scrollbar boundary, a self-cancelling read loop livelock, or synchronized retries thrash without jitter? |
| `IB` | **Idempotency, Backpressure & Isolation** | Does a double-click or retry duplicate a charge, record, or side effect? Can a high-rate stream (`WebSocket`/SSE/logs/scroll/resize) overflow memory or freeze the main thread (or swap debounce/throttle)? Can one hanging/failing non-core dependency starve shared budgets or bring down the core flow? |
| `SI` | **Stable Identity** | Does any list supporting insert, delete, filter, or reorder use array `index` or random values as its render `key`/`id`? |

### Step 4: Enforce Decision Boundaries (Avoid False Positives)

Do **not** flag:
- Stale-tolerant read views (analytics, feeds, dashboards) for lacking linearizability.
- Purely static, never-reordered, stateless lists using `index` keys.
- Internal helpers whose non-empty invariant is strictly enforced at the type or verified caller boundary.
- Properly **throttled** scroll/resize handlers for lacking debounce, or properly **debounced** search/autosave inputs for lacking throttle (DO flag when debounce and throttle are swapped).
- Per-call HTTP invocations for missing timeouts when the project's shared HTTP client wrapper already enforces a default timeout (if the wrapper is out of scope, list under `Open Questions` instead of asserting `LV`).

### Step 5: Grade Severity and Verdict

| Severity | Definition |
| --- | --- |
| `Critical` | Fail-open auth/approval bypass, silent data loss/corruption, duplicate financial/irreversible side effect, guaranteed deadlock. |
| `High` | Reachable stuck UI/lock/budget blowout (`LV`), user-visible stale overwrite (`RC`), actively false-green test skipping assertions and masking broken behavior (`VT`), unbounded memory/CPU freeze under normal bursts (`IB`), state corruption on list reorder (`SI`). |
| `Medium` | Latent vacuous test (passes with current fixtures but turns green on empty/timeout degradation), edge-case race, missing failure isolation on secondary widget, suboptimal retry/backoff, fragile invariant relying on caller discipline. |
| `Low` | Defensive hardening with low real-world trigger probability. |

**Unified Line-1 Verdict (keep exact English wording):**
- `Verdict: PASS` — Zero `Critical`, `High`, and `Medium` findings (`Low` findings allowed), no unresolved `High`/`Critical`-risk `Open Questions`, and scope was inspected.
- `Verdict: FAIL` — One or more `Critical` or `High` findings.
- `Verdict: NEEDS DECISION` — Zero `Critical`/`High` findings, but one or more `Medium` findings, architectural trade-offs, or unresolved `High`/`Critical`-risk `Open Questions` requiring owner confirmation.
- `Verdict: BLOCKED` — Target files missing, unreadable, or essential context unavailable.

## Report Format

Follow [examples/audit-report.md](examples/audit-report.md). Start with the exact English verdict line:

```markdown
Verdict: FAIL

## Summary
<1-2 sentences: highest-risk defect(s) and blast radius.>

## Findings

### [C1] <Short defect title> (`High` · `VT`)
- **Location:** `path/to/file.ts:42-55`
- **Counterexample:** <Exact empty input or 2-3 step sequence that triggers failure.>
- **Impact:** <Concrete failure mode.>
- **Fix:** <Minimal, exact code change or invariant to enforce.>

## Open Questions
- <Items not confirmed statically, with how to confirm them. Omit if none.>

## Coverage & Verification
- **Inspected:** <Exact files, diffs, or functions checked (include 1-hop files).>
- **Lenses Applied:** `VT`, `LV`, `RC`, `DL`, `IB`, `SI`
- **Lenses Skipped:** <Lens — reason, or `None`.>
- **Not Verified at Runtime:** <Behaviors needing live load/concurrency/E2E/`-race` tests.>
```

### Re-Review Mode

When auditing after fixes against a prior report: inspect prior findings and modified lines/callers, preserve original IDs (`C1`, `C2`, ...), mark fixed items `Resolved`, intentionally kept items `Accepted by author`, and append any new findings with the next number.

## Self-Check

- [ ] First line is an exact verbatim English `Verdict: ...` matching the Unified Verdict rules.
- [ ] No target files were modified (unless the user explicitly requested fixes).
- [ ] Every finding cites `path:line` and includes a concrete minimal counterexample.
- [ ] Every scanner lead (if used) was verified in source context before reporting.
- [ ] `Coverage & Verification` lists every file cited anywhere in the report (including `Open Questions`), skipped lenses, and runtime gaps.
- [ ] No false positives violate Step 4 decision boundaries.
