---
name: craft-correctness
description: >-
  Adversarial code, concurrency, state-machine, and test correctness audit.
  Use when reviewing PRs, debugging flaky or stuck states, auditing auth/validation
  logic, checking async UI or backend mutations, or verifying tests are not
  vacuously green. Catches vacuous truth (.every/all/empty loop assertions),
  liveness dead-ends (stuck spinners/locks), race conditions (LWW, optimistic
  rollback, stale reads), deadlocks/livelocks, missing idempotency, unbounded
  backpressure, failure amplification, and unstable list keys.
  Triggers: "craft-correctness", "correctness audit", "vacuously true",
  "race condition", "liveness", "deadlock", "idempotency", "backpressure",
  "正确性审计", "空真", "竞态", "卡死", "死锁", "幂等", "背压".
---

# craft-correctness: Adversarial Correctness & Concurrency Audit

Audit code and tests for silent semantic defects that pass typecheckers, linters, and happy-path tests but fail under empty inputs, overlapping requests, retries, partial failures, or real load.

Read [references/lenses.md](references/lenses.md) before auditing to apply language-specific patterns and scope boundaries.

## Operating Rules

- **Default to read-only audit.** Do not edit target files unless the user explicitly asks you to apply fixes.
- **Reply in the user's conversation language** (default English if unspecified). Keep code identifiers, file paths, and lens codes verbatim.
- **Independent review friendly.** Do not assume prior author intent. Judge only the code and tests in scope.
- **Counterexample required.** Every finding must include a concrete minimal failing input or 2-3 step concurrency sequence grounded in the inspected code. If you cannot construct one, do not report it as a finding—list it under `Open Questions` instead.
- **No vacuous clean passes.** Always state the exact files/symbols inspected, lenses applied, lenses skipped (with reason), and what remains unverified at runtime.

## Scope & Non-Goals

- **In scope:** Business logic, auth/permission guards, async data flows, state machines, optimistic updates, streaming/event handlers, backend mutations, retries, error boundaries, dynamic list keys, and unit/integration/E2E tests.
- **Out of scope:** Visual styling, layout polish, motion curves (use `craft-ui`); UI/CLI wording and labels (use `craft-copy`); product scope or PRD trade-offs (use `craft-spec`).

## Audit Workflow

### Step 1: Identify Scope and Stack

Determine the exact target files or diff and classify the stack:
- `Backend / API` -> emphasize `VT`, `LV`, `RC`, `DL`, `IB`; skip `SI`.
- `Frontend / Client` -> emphasize all 6 lenses (`VT`, `LV`, `RC`, `DL`, `IB`, `SI`).
- `CLI / Daemon / Stream` -> emphasize `VT`, `LV`, `DL`, `IB`; skip `SI`.
- `Tests / Validation` -> emphasize `VT` (false-green assertions), `RC` (flaky timing), `LV` (hanging hooks/teardown).

### Step 2: Optional Pre-Scan for Leads

When Node.js is available and the scope spans multiple files, run the zero-dependency candidate scanner to locate leads quickly:

```bash
node <skill_dir>/scripts/scan-hints.mjs <target_path...>
```

Treat scanner hits strictly as **leads, never findings**:
- Verify every hit by reading surrounding control flow before reporting.
- Never stop at scanner hits—read the full diff or target files in scope.

### Step 3: Run the 6 Adversarial Lenses

Inspect code systematically through each applicable lens (full multi-language checklist and exceptions in [references/lenses.md](references/lenses.md)):

| Code | Lens | Core Question to Break the Code |
| --- | --- | --- |
| `VT` | **Vacuous Truth** | What happens when the collection is empty (`[]`, `{}`), filtered to zero, or the guard premise never holds? Does `.every()` / `all()` / a loop-based test assertion pass silently? |
| `LV` | **Liveness & Terminal States** | Can a loading state, disabled button, overlay, lock, lease, retry loop, or pending state remain stuck forever on error, timeout, abort, early return, or unmount? |
| `RC` | **Concurrency, Ordering & Consistency** | If two requests overlap and return out of order, does the slower old response overwrite newer state (LWW)? On rapid optimistic toggles, can rollback clobber a later succeeding write? Can an immediate read-after-write flash back stale data? |
| `DL` | **Deadlock & Livelock** | Can two locks/channels wait in a cycle? Can global modals or focus traps lock each other out? Can a `ResizeObserver`/layout callback oscillate around a scrollbar boundary, or synchronized retries thrash without jitter? |
| `IB` | **Idempotency, Backpressure & Isolation** | Does a double-click or network retry duplicate a charge, record, or side effect? Can a high-rate stream (`WebSocket`/SSE/logs/scroll/resize) overflow memory or freeze the main thread? Can one slow/failing non-core dependency (`Promise.all`, missing boundary, P99 tail) bring down the core flow? |
| `SI` | **Stable Identity** | Does any list supporting insert, delete, filter, or reorder use array `index` or random values as its render `key`/`id`? |

### Step 4: Enforce Decision Boundaries (Avoid False Positives)

Do **not** flag:
- Stale-tolerant read views (analytics, feeds, dashboards) for lacking linearizability.
- Purely static, never-reordered, stateless lists using `index` keys.
- Internal helper functions whose non-empty invariant is strictly enforced at the type or caller boundary—unless the caller boundary itself is missing or unverified.
- Debouncing scroll/resize handlers (scrolling needs **throttle**, not debounce) or throttling search-as-you-type (search needs **debounce**, not throttle).

### Step 5: Grade Severity and Verdict

| Severity | Definition |
| --- | --- |
| `Critical` | Fail-open auth/approval bypass, silent data loss/corruption, duplicate financial/irreversible side effect, guaranteed deadlock. |
| `High` | Reachable stuck UI/lock (`LV`), user-visible stale overwrite (`RC`), false-green test hiding broken behavior (`VT`), unbounded memory/CPU freeze under normal bursts (`IB`), state corruption on list reorder (`SI`). |
| `Medium` | Edge-case race, missing failure isolation on secondary widget, suboptimal retry/backoff, fragile invariant depending on caller discipline. |
| `Low` | Defensive hardening with low real-world trigger probability. |

**Line-1 Verdict:**
- `Verdict: PASS` — Zero `Critical` and zero `High` findings, and scope was actually inspected.
- `Verdict: FAIL` — One or more `Critical` or `High` findings.
- `Verdict: NEEDS DECISION` — No `Critical`/`High` confirmed bugs, but architectural trade-offs (e.g., consistency vs latency, idempotency contract) require owner choice.
- `Verdict: BLOCKED` — Target files missing, unreadable, or required context unavailable.

## Report Format

Follow [examples/audit-report.md](examples/audit-report.md). Start with the verdict line:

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
- <Only items that could not be confirmed statically, with how to confirm them.>

## Coverage & Verification
- **Inspected:** <Exact files, diffs, or functions checked.>
- **Lenses Applied:** `VT`, `LV`, `RC`, `DL`, `IB`, `SI`
- **Lenses Skipped:** <Lens — reason, or `None`.>
- **Not Verified at Runtime:** <Behaviors needing live load/concurrency/E2E tests.>
```

### Re-Review Mode

When auditing after fixes against a prior report:
- Inspect only prior findings and modified lines/callers.
- Keep original IDs (`C1`, `C2`, ...). Mark resolved items `Resolved`, intentionally kept items `Accepted by author`, and add new findings with the next number.

## Self-Check

Before finalizing the report, verify:
- [ ] First line is one of the 4 exact verdict strings.
- [ ] No target files were modified (unless the user explicitly requested fixes).
- [ ] Every finding cites `path:line` and includes a concrete minimal counterexample.
- [ ] Every scanner lead (if used) was verified in source context before reporting.
- [ ] `Coverage & Verification` lists exact inspected scope, skipped lenses, and runtime gaps.
- [ ] No false positives violate Step 4 decision boundaries.
