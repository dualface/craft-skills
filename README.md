# craft-skills

**Language / 语言：** English | [简体中文](README-CN.md)

A suite of operational Agent Skills for catching silent engineering bugs, sharpening interface copy, and elevating UI responsiveness, state resilience, and motion craft.

Inspired by the high-leverage engineering and product vocabulary collected in [Craft 69](https://dualface.dev/lab/craft-69/en/?lang=en) (synthesized from [@poteto](https://x.com/poteto/status/2128224903812006072) and [@chenchengpro](https://x.com/chenchengpro/status/2128692083011789077)), **redesigned around real AI agent failure modes** rather than mirroring a glossary.

> 💡 Skill instructions are authored in English for consistent cross-model execution. Reports automatically follow your conversation language (keeping line 1 `Verdict: <STATUS>` in verbatim English for automated review gates), and copy rewrites always match your product's UI language(s).

---

## Why These Skills Exist

Frontier coding agents already know textbook definitions of race conditions, Fitts's law, or microcopy. Repeating definitions in prompts wastes tokens and produces generic advice.

These skills focus strictly on what changes agent output in practice:

- **Concrete thresholds and forbidden zones:** Not "use optimistic UI and skeletons", but exact non-overlapping latency cutoffs (`<=100ms` silent, `200-300ms` delayed matched skeleton fade-in, `>3s` determinate progress + cancel) and explicit guardrails (never optimistic on payments or irreversible deletes; never persist passwords/tokens/PII to `localStorage`).
- **Mandatory counterexamples and anti-vacuous coverage:** Audit skills require a minimal failing input or 2-3 step concurrency sequence for every defect, plus an explicit list of inspected files, skipped lenses, and unverified runtime behaviors.
- **Stack and profile calibration:** `craft-ui` calibrates rules across 3 UI profiles (`Pro Workbench`, `Consumer App`, `Content / Marketing Page`), while `craft-correctness` and `craft-copy` route checks by stack (`Backend`, `Frontend`, `CLI/Daemon/TUI`, `Tests`, `i18n`) so agents never push decorative motion onto developer tools or CSS rules onto backend services.
- **Unified read-only verdict contract:** Audit skills share a consistent 4-state verdict contract (`PASS` / `FAIL` / `NEEDS DECISION` / `BLOCKED`) and default to read-only reports without modifying source files—ready for independent review sessions or multi-agent review gates.
- **Self-contained directories + optional lead scanners:** Every skill under `skills/` is standalone (safe to install individually via `npx skills add --skill ...`) and ships with a zero-dependency Node.js candidate pre-scanner.

---

## Included Skills

### Batch 1 (Available Now)

| Skill | Target Surface | What It Catches / Enforces | Default Mode |
| --- | --- | --- | --- |
| [`craft-correctness`](skills/craft-correctness/SKILL.md) | Backend, Frontend, CLI/Daemon/TUI, Tests | Vacuous truth (`.every()` / `all()` / empty loop assertions), liveness dead-ends (stuck spinners/locks/unclamped retry sleeps), async races & sync/async desync, deadlocks/livelocks, missing idempotency & backpressure, unstable list keys | Read-only audit |
| [`craft-copy`](skills/craft-copy/SKILL.md) | Web, Mobile, CLI/TUI, i18n | Ambiguous dialog/TUI labels (`OK`/`Cancel`/`Yes`/`No`), conflicting action verbs & cross-locale drift (extracts a Project Verb Glossary), weak navigation scent, missing anxiety-reducing microcopy, dead-end error/empty text, walls of helper prose | Read-only audit |
| [`craft-ui`](skills/craft-ui/SKILL.md) | Web, Mobile, Desktop UI, Static Sites | Latency feedback ladder, 6-state resilience, form input preservation on error, non-sensitive autosave, Undo vs Poka-Yoke, zero CLS, design tokens, concentric radius, tabular numerals, frequency-gated motion, easing, `transform-origin`, coyote time, `prefers-reduced-motion` | Audit / Build / Polish |

### Batch 2 (Planned)

- **`craft-spec`** — Pre-code PRD, feature spec, and information architecture skeptic review (JTBD, sensible defaults, progressive disclosure, escape hatches, 6-state spec gate).
- **`craft-walkthrough`** — End-to-end first-time-user Friction Log (`🔴`/`🟡`/`🟢`) and Paper Cuts sweep.

---

## Installation

### Recommended: `skills` CLI (Claude Code, Cursor, Codex, Antigravity, etc.)

Install the entire suite globally:

```bash
npx skills add dualface/craft-skills -g
```

Install only specific skills (e.g., for a backend/CLI host):

```bash
npx skills add dualface/craft-skills -g --skill craft-correctness
npx skills add dualface/craft-skills -g --skill craft-copy
```

Install into the current project only:

```bash
npx skills add dualface/craft-skills
```

Update later:

```bash
npx skills update -g
```

### Manual Installation

Clone this repository and copy or symlink the desired folders from `skills/` into your agent's skills directory (for example `~/.claude/skills/`, `~/.agents/skills/`, or `<project>/.agents/skills/`):

```bash
git clone https://github.com/dualface/craft-skills.git
```

The repository root also includes [plugin.json](plugin.json) for Antigravity and compatible native plugin loaders.

---

## Usage Examples

Invoke by skill name or describe the task naturally—each skill carries bilingual trigger phrases in its `description`:

- **Audit a PR or module for silent bugs:**
  > Run `craft-correctness` on `src/auth/` and `src/hooks/`. Report findings only.
- **Audit UI or CLI copy and build a verb glossary:**
  > Use `craft-copy` to audit `src/locales/` and `src/components/modals/`.
- **Build or review a frontend screen:**
  > Apply `craft-ui` (build mode, Pro Workbench profile) while implementing the task filter drawer.
  > Run `craft-ui` audit on `src/pages/Dashboard.tsx` and `src/styles/dashboard.css`.

### Optional Zero-Dependency Pre-Scanners

Each skill ships a standalone ESM helper script (requires Node.js 18.3+) that surfaces heuristic **candidate leads** before deep review. Run from a local clone or from your global skills directory (e.g. `~/.agents/skills/<skill>/scripts/...`):

```bash
# From a local clone of craft-skills
node skills/craft-correctness/scripts/scan-hints.mjs path/to/src
node skills/craft-copy/scripts/scan-copy.mjs path/to/src
node skills/craft-ui/scripts/scan-ui.mjs path/to/src

# Example after global install (`npx skills add ... -g`)
node ~/.agents/skills/craft-correctness/scripts/scan-hints.mjs path/to/src
```

Pass `--help` for all options (`--json`, `--max <N>`, `--per-file <N>`, and `--include-tests` on `scan-copy.mjs`).

---

## Repository Structure & Self-Check

```text
craft-skills/
├── plugin.json
├── scripts/verify-repo.mjs
└── skills/
    ├── craft-correctness/   # SKILL.md, references/, scripts/, examples/
    ├── craft-copy/          # SKILL.md, references/, scripts/, examples/
    └── craft-ui/            # SKILL.md, references/, scripts/, examples/
```

Run the repository verification script (checks `plugin.json`, frontmatter, self-contained case-exact links, script syntax, CLI contracts, ReDoS guard, and positive + negative fixture self-tests):

```bash
node scripts/verify-repo.mjs
```

---

## License

MIT License. See [LICENSE](LICENSE).
