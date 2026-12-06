---
name: craft-copy
description: >-
  Audit and rewrite user-facing copy across web/app UI, i18n locale files,
  modals, forms, empty states, error messages, and CLI/TUI output. Catches
  ambiguous buttons (OK/Cancel/Yes/No/确定/取消), inconsistent action verbs
  (delete vs remove vs clear), weak navigation scent (More/Other/Click here),
  missing anxiety-reducing microcopy, unhelpful error/empty states, and walls
  of explanatory prose. Produces a project Verb Glossary and concrete rewrite
  table. Triggers: "craft-copy", "copy audit", "microcopy", "verb-first",
  "button labels", "error messages", "文案审计", "微文案", "按钮文案", "报错文案".
---

# craft-copy: Interface Copy & Verb Consistency Audit

Audit and sharpen user-facing text so users understand what will happen before they click, trust high-stakes actions, and recover cleanly from errors—without reading paragraphs of helper prose.

Read [references/rules-and-glossary.md](references/rules-and-glossary.md) for rewrite patterns, the starter verb glossary, and CLI/UI distinctions.

## Operating Rules

- **Default to read-only audit.** Do not modify source or locale files unless the user explicitly asks to apply rewrites.
- **Keep rewrites in the product's UI language** (e.g., rewrite Chinese UI in Chinese, English UI in English; check both sides on bilingual apps). Write report commentary in the user's conversation language.
- **Every finding must quote the exact current string** with `path:line` (or i18n key) and provide a drop-in replacement.
- **Always extract a Project Verb Glossary** from the audited scope so synonym drift becomes visible across the codebase.
- **No vacuous clean passes.** Report exact files/locales scanned, counts inspected, and what was excluded.

## Scope & Non-Goals

- **In scope:** Buttons, dialog titles/actions, navigation items, headings, form labels/placeholders/helper text, microcopy near billing/privacy/destructive actions, error messages, empty states, notifications/toasts, and CLI `--help` / stderr output.
- **Out of scope:** Code comments, internal server logs, marketing long-form blog prose, legally mandated verbatim notices, visual layout/CSS (`craft-ui`), and logic/concurrency bugs (`craft-correctness`).

## Audit Workflow

### Step 1: Identify Surface & Language

Classify the target:
- `Web / App UI` (JSX, TSX, HTML, Vue, Svelte, SwiftUI, Compose)
- `i18n / Locale Bundles` (JSON, YAML, TOML, `.strings`, `.po`)
- `CLI / TUI` (help text, interactive prompts, stderr errors)

Note the product copy language(s). If the repo already has a glossary or style guide, read it first and treat it as authoritative.

### Step 2: Optional Pre-Scan for Copy Leads

When Node.js is available and scanning multiple files, run:

```bash
node <skill_dir>/scripts/scan-copy.mjs <target_path...>
```

Use scanner output as **leads and verb-frequency counts**, not automatic violations. Always inspect the surrounding dialog title, button pairing, or error context before judging.

### Step 3: Run the 5 Copy Rules

| Code | Rule | What to Catch and Fix |
| --- | --- | --- |
| `VF` | **Verb-First Labels** | Replace ambiguous dialog/CTA labels (`OK`, `Cancel`, `Yes`, `No`, `Confirm`, `Submit`, `确定`, `取消`, `是`, `否`) with specific verb + object labels (`Discard draft` / `Keep editing`, `Delete workspace` / `Keep workspace`) so the user understands the consequence without reading the body. |
| `OV` | **One Verb Per Action** | Inventory all action verbs across scope. One semantic operation must use exactly one canonical verb (e.g., `Delete` = permanent destroy, `Remove` = unlink only, `Archive` = hide reversibly, `Clear` = empty transient buffer/filter). Flag every synonym collision. |
| `FL` | **Front-Loading & Information Scent** | Put the deciding status, outcome, or action in the first 2-4 words (`Payment failed: card declined`, not `Regarding your recent payment request...`). Replace zero-scent navigation/links (`Click here`, `Learn more`, `More`, `Other`, `General`, `点击这里`, `了解更多`, `更多`, `其他`) with keyword-first labels matching the destination heading. |
| `MC` | **Microcopy, Errors & Empty States** | 1) Near high-hesitation actions (billing, privacy, phone/card input, irreversible deletes), add 5-12 words removing the user's primary fear.<br>2) Every error message must state **what failed + why (plain language) + exact next step/recovery**—never raw HTTP codes or dead-end `Operation failed`.<br>3) Every empty state must explain **what belongs here + primary creation CTA** (and sample/template option when helpful)—never bare `No data` / `暂无数据`. |
| `LE` | **Let the Layout Explain** | Flag multi-sentence helper blocks (>2 lines or >25 words) explaining *how* a control works. Recommend replacing prose with a visual preview, sensible default, inline format example, or spatial grouping (note when this requires a `craft-ui` layout change). |

### Step 4: Enforce Decision Boundaries (Avoid Nitpicking)

Do **not** flag:
- `Cancel` paired with a clear verb-first primary action in a neutral, non-destructive form/drawer (e.g., `[Cancel] [Save filter]`) when the title does not mention cancelling. **Always** flag `Cancel` when paired with `OK`/`Confirm` or when the prompt itself asks about cancelling ("Cancel booking? [Cancel] [OK]").
- Concise universal icon-adjacent labels (`Close`, `Back`, `Next`, `Save`) when the target is unmistakable from immediate context.
- Short technical tokens in developer/CLI tools (e.g., `JSON`, `SSH`, `HTTP 429`) when paired with plain recovery guidance.

### Step 5: Grade Severity and Verdict

| Severity | Definition |
| --- | --- |
| `High` | Ambiguous destructive/cancellation dialog (`VF` double-negative), conflicting verbs for destructive vs non-destructive actions (`OV`), dead-end/cryptic error on a core flow (`MC`), missing billing/irreversibility disclosure at point of commitment (`MC`). |
| `Medium` | Vague `OK`/`Submit` on non-destructive actions, weak navigation scent (`More`/`Other`/`Click here`), bare `No data` empty state, buried lead in notifications/alerts (`FL`), wall of explanatory text (`LE`). |
| `Low` | Minor verb polish, tighter front-loading, optional microcopy enhancement. |

**Line-1 Verdict:**
- `Verdict: PASS` — Zero `High` and zero `Medium` findings.
- `Verdict: NEEDS DECISION` — Findings exist (audit-only mode; author/owner confirms wording or approves apply pass).
- `Verdict: BLOCKED` — Target files missing or no user-facing copy found in scope.

## Report Format

Follow [examples/copy-audit.md](examples/copy-audit.md). Start with the verdict line:

```markdown
Verdict: NEEDS DECISION

## Summary
<1-2 sentences: top copy risks and whether verb drift was detected.>

## Project Verb Glossary (Extracted)
| Canonical Verb | Exact Meaning | Conflicting Variants Found |
| --- | --- | --- |
| `Delete` / `删除` | Permanently destroy record | `Remove` (`settings.tsx:48`), `Purge` (`admin.tsx:92`) |

## Findings & Rewrites
| ID | Sev | Rule | Location | Current Copy | Problem | Suggested Rewrite |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | High | `VF` | `CancelModal.tsx:34` | `Cancel` / `OK` | Prompt asks "Cancel subscription?" — both buttons are ambiguous | `Keep subscription` / `Cancel subscription` |

## Layout Replacements (`LE`)
- <Only if prose should be replaced by layout/UI changes; otherwise omit.>

## Coverage & Verification
- **Inspected:** <Exact files/locale keys scanned.>
- **Copy Languages:** <e.g., `zh-CN`, `en-US`.>
- **Excluded:** <e.g., internal logs, code comments, vendor strings.>
```

### Re-Review Mode

When re-running after edits: preserve finding IDs (`P1`, `P2`, ...), mark fixed rows `Resolved`, intentionally kept rows `Accepted by author`, and update the Verb Glossary.

## Self-Check

- [ ] First line is an exact verdict string.
- [ ] No source/locale files were modified unless explicitly requested.
- [ ] Every finding quotes exact current text, location, and a concrete rewrite in the product's UI language.
- [ ] Project Verb Glossary section is populated (or explicitly states zero action verbs in scope).
- [ ] Neutral `[Cancel] [Save ...]` pairs were not over-flagged.
- [ ] `Coverage & Verification` lists exact inspected files and exclusions.
