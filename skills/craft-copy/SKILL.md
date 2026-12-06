---
name: craft-copy
description: >-
  Audit and rewrite user-facing copy wording across web/app UI, i18n locale
  bundles, dialogs, navigation, error text, empty-state text, and CLI/TUI
  output. Catches ambiguous buttons (OK/Cancel/Yes/No/确定/取消), conflicting
  action verbs across one or multiple locales (builds a Project Verb Glossary),
  weak navigation scent (More/Other/Click here), missing anxiety-reducing
  microcopy, unhelpful error/empty text, and walls of helper prose.
  Triggers: "craft-copy", "copy audit", "microcopy", "verb-first", "button labels",
  "error messages", "i18n", "locale", "CLI help", "terminology", "文案审计",
  "微文案", "按钮文案", "弹窗文案", "报错文案", "空状态文案", "术语统一".
---

# craft-copy: Interface Copy & Verb Consistency Audit

Audit and sharpen user-facing wording so users know what will happen before they act, trust high-stakes actions, and recover cleanly from errors—without decoding paragraphs of helper prose.

Read [references/rules-and-glossary.md](references/rules-and-glossary.md) for rewrite patterns, the starter verb glossary, and CLI/TUI/i18n rules.

## Operating Rules

- **Default to read-only audit.** Do not modify source or locale files unless the user explicitly asks to apply rewrites.
- **Apply-mode placeholder safety:** When editing strings, preserve all interpolation tokens (`{{count}}`, `{{.V0}}`, `%s`, `{name}`), pluralization keys, and button/terminal width budgets.
- **Language rule:** Write rewrites in the product's own UI language(s). Write report commentary in the user's conversation language. **Always keep line 1 `Verdict: <STATUS>` in verbatim English.**
- **Exact quotes or explicit missing anchors:** Every finding must quote the exact current string with `path:line` (or i18n key), or write `*(missing)*` with its anchor control (`path:line`) for absent microcopy, plus a concrete replacement.
- **Always extract a Project Verb Glossary** from audited scope so synonym drift and cross-locale collapse become visible.
- **i18n call-site cross-check:** When auditing locale files, spot-check source references for bare short errors (e.g., `"Save failed"` may concatenate `": " + err`), bare empty states, and generic keys (`Yes`/`No`/`Cancel`/`Submit`) reused as destructive buttons. If source code is unavailable, mark `Context unverified`.
- **No vacuous clean passes.** Report exact files/locales scanned, copy languages checked, and exclusions.

## Scope & Non-Goals

- **In scope:** Button/dialog labels, navigation items, headings, form labels/helper text, microcopy near billing/privacy/destructive actions, error/empty-state wording, notifications/toasts, and CLI/TUI `--help`, key hints, and stderr messages.
- **Out of scope:** Code comments, internal server logs, LLM system/user prompts and JSON Schema docs stored in i18n directories, legally mandated verbatim notices, marketing essays, component state rendering/layout CSS (`craft-ui`), and logic/concurrency bugs (`craft-correctness`).

## Audit Workflow

### Step 1: Identify Surface & Languages

Classify the target (`Web / App UI`, `i18n / Locale Bundles`, or `CLI / TUI`) and list product copy language(s). Read any existing repo glossary or i18n README first and treat its domain terminology and persistence boundaries as authoritative.

### Step 2: Optional Pre-Scan for Copy Leads

When Node.js (18.3+) is available and scanning multiple files, resolve `<skill_dir>` to the directory containing this `SKILL.md` and run:

```bash
node <skill_dir>/scripts/scan-copy.mjs <target_path...>
```

If `<skill_dir>` is not exposed or the script cannot be located, skip pre-scanning silently and read files directly—do not guess paths. Treat scanner output as **leads and verb counts only**; inspect surrounding dialog titles or call sites before reporting.

### Step 3: Run the 5 Copy Rules

| Code | Rule | What to Catch and Fix |
| --- | --- | --- |
| `VF` | **Verb-First Labels** | Replace ambiguous dialog/CTA/TUI labels (`OK`, `Cancel`, `Yes`, `No`, `Confirm`, `Submit`, `y: confirm`, `确定`, `取消`, `是`, `否`) with explicit verb + object labels (`Discard draft` / `Keep editing`, `y: restore defaults`). |
| `OV` | **One Verb Per Action** | Inventory action verbs across scope. One semantic operation must use one canonical verb (per the product's real lifecycle). On multilingual apps, also check **multi-locale alignment**: many-to-one collapse (e.g., EN `delete`/`drop`/`omit` all translated to ZH `删除`), one-to-many split (e.g., `Archive` split into `归档`/`存档`/`archive`), and half-localized verbs. |
| `FL` | **Front-Loading & Information Scent** | Put the deciding status or action in the first `2-4` English words (`4-8` CJK chars). Replace zero-scent labels (`Click here`, `Learn more`, `More`, `Other`, `General`, `点击这里`, `了解更多`, `更多`, `其他`) with keyword-first labels matching the destination heading. |
| `MC` | **Microcopy, Errors & Empty Text** | 1) Near billing, privacy, auth, or irreversible actions, add `5-12` English words (`8-20` CJK chars) answering the user's unspoken fear.<br>2) Error text must state **what failed + plain-language cause + exact recovery step**.<br>3) Primary empty-state text must explain **what belongs here + next step** (never bare `No data` / `暂无数据`). *(See `craft-ui` for UI state rendering & form preservation.)* |
| `LE` | **Let the Layout Explain** | Flag helper prose exceeding `2 lines` (`>25` English words or `>50` CJK chars) explaining *how* to use a control. Suggest visual preview/default/grouping for GUI, or multiline structured `Next step:` lists for CLI/TUI. |

### Step 4: Enforce Decision Boundaries (Avoid Nitpicking)

Do **not** flag:
- Neutral `[Cancel] [Save ...]` / `[Cancel] [Install]` pairs in non-destructive forms/dialogs where the primary verb is clear and the prompt does not mention cancelling (this exemption overrides the Starter Glossary). **Always** flag `Cancel` paired with `OK`/`Confirm` or inside a cancellation prompt ("Cancel subscription? [Cancel] [OK]").
- Standard interactive CLI `[y/N]` prompts when preceded by a clear action & impact summary.
- Established domain lifecycle verbs (`Close issue/PR`, `Abort build`, or product-defined irreversible `Archive`—for counterintuitive lifecycles, verify `MC` disclosure instead of forcing a rename).
- Read-only / system-generated empty states (audit logs, notifications, billing history) or narrow containers (single kanban column) for lacking a creation CTA.
- Concise universal controls (`Close`, `Back`, `Next`, `Save`) or short CLI/dev tokens (`JSON`, `SSH`, `HTTP 429`) paired with clear recovery guidance.

### Step 5: Grade Severity and Verdict

| Severity | Definition |
| --- | --- |
| `High` | Ambiguous destructive/cancellation dialog (`VF`), conflicting verbs between destructive vs non-destructive actions (`OV`), dead-end/cryptic error on a core flow (`MC`), missing billing/irreversibility disclosure at point of commitment (`MC`). |
| `Medium` | Vague `OK`/`Submit` on non-destructive flows, dead-end/cryptic error on secondary flows (`MC`), weak navigation scent (`More`/`Other`/`Click here`), destination-heading mismatch (`FL`), bare `No data` primary empty state, cross-locale verb split, wall of explanatory prose (`LE`). |
| `Low` | Minor verb polish, tighter front-loading, optional microcopy or formatting cleanup. |

**Unified Line-1 Verdict (keep exact English wording):**
- `Verdict: PASS` — Zero `High` and zero `Medium` findings (`Low` findings allowed), no unresolved `High`-risk `Open Questions`, and scope was inspected.
- `Verdict: FAIL` — One or more `High` findings.
- `Verdict: NEEDS DECISION` — Zero `High` findings, but one or more `Medium` findings, wording trade-offs, or unresolved `High`-risk `Open Questions` requiring owner confirmation.
- `Verdict: BLOCKED` — Target files missing or no user-facing copy found in scope.

## Report Format

Follow [examples/copy-audit.md](examples/copy-audit.md). Put **all** findings (including `LE`) into the single numbered table (`P1`, `P2`, ...):

```markdown
Verdict: FAIL

## Summary
<1-2 sentences: exact finding counts by severity and top verb/copy risks.>

## Project Verb Glossary (Extracted)
| Canonical Verb | Exact Meaning | Conflicting Variants Found |
| --- | --- | --- |
| `Delete` / `删除` | Permanently destroy record | `Remove` (`ApiKeysPage.tsx:74`) |

## Findings & Rewrites
| ID | Sev | Rule | Location | Current Copy | Problem | Suggested Rewrite / Layout Fix |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | High | `VF` | `BillingModal.tsx:41` | `Cancel` / `OK` | Prompt asks "Cancel Pro plan?" — both buttons are ambiguous | `Keep Pro plan` / `Cancel Pro plan` |

## Open Questions
- <Unverified call-site contexts (`Context unverified`) or domain wording trade-offs. Omit if none.>

## Coverage & Verification
- **Inspected:** <Every file/locale inspected, including call-site cross-checks.>
- **Copy Languages:** <e.g., `zh-CN`, `en-US`.>
- **Excluded:** <e.g., internal logs, LLM prompts, JSON Schema docs, vendor errors.>
```

### Re-Review Mode

Preserve finding IDs (`P1`, `P2`, ...), mark fixed items `Resolved`, intentionally kept items `Accepted by author`, add new items with the next ID, and refresh the Verb Glossary.

## Self-Check

- [ ] First line is an exact verbatim English `Verdict: ...` matching the Unified Verdict rules.
- [ ] No source/locale files were modified unless explicitly requested (and if modified, interpolation placeholders remain intact).
- [ ] Every finding quotes exact current text (or `*(missing)*` + anchor) with `path:line` and a drop-in rewrite in the product's UI language.
- [ ] Every file cited in the Verb Glossary or Findings appears in `Coverage & Verification -> Inspected`, and Summary counts match the table.
- [ ] Neutral `[Cancel] [Save ...]`, CLI `[y/N]`, and read-only/narrow empty states were not over-flagged.
