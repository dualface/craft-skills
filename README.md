# craft-skills

**Language / 语言：** English | [简体中文](README-CN.md)

A suite of operational Agent Skills for catching silent engineering bugs, sharpening interface copy, and elevating UI responsiveness, state resilience, and motion craft.

Inspired by the high-leverage engineering and product vocabulary collected in [Craft 69](https://dualface.dev/lab/craft-69/) (synthesized from [@poteto](https://x.com/poteto/status/2128224903812006072) and [@chenchengpro](https://x.com/chenchengpro/status/2128692083011789077)), **redesigned around real AI agent failure modes** rather than mirroring a glossary.

---

## Why These Skills Exist

Frontier coding agents already know textbook definitions of race conditions, Fitts's law, or microcopy. Repeating definitions in prompts wastes tokens and produces generic advice.

These skills focus strictly on what changes agent output in practice:

- **Concrete thresholds and forbidden zones:** Not "use optimistic UI and skeletons", but exact latency cutoffs (`<100ms` silent, `>300ms` matched skeleton, `>3s` determinate progress + cancel) and explicit opt-outs (never optimistic on payments or irreversible deletes).
- **Mandatory counterexamples and anti-vacuous coverage:** Audit skills require a minimal failing input or 2-3 step concurrency sequence for every defect, plus an explicit list of inspected files, skipped lenses, and unverified runtime behaviors.
- **Product-profile calibration:** Rules adapt to `Pro Workbench`, `Consumer App`, `Content Page`, `CLI/TUI`, or `Backend` so agents do not push decorative motion onto developer tools or CSS checks onto Go services.
- **Read-only audit by default:** Audit skills produce structured, verdict-first reports without modifying source files unless you explicitly ask—ready for independent review sessions or multi-agent review gates.
- **Self-contained directories + optional lead scanners:** Every skill under `skills/` is standalone (safe to install individually via `npx skills add --skill ...`) and ships with a zero-dependency Node.js candidate pre-scanner.

---

## Included Skills

### Batch 1 (Available Now)

| Skill | Target Surface | What It Catches / Enforces | Default Mode |
| --- | --- | --- | --- |
| [`craft-correctness`](skills/craft-correctness/SKILL.md) | Backend, Frontend, CLI, Tests | Vacuous truth (`.every()` / `all()` / false-green loop tests), liveness dead-ends (stuck spinners/locks), async races & stale overwrites, deadlocks/livelocks, missing idempotency & backpressure, unstable list keys | Read-only audit |
| [`craft-copy`](skills/craft-copy/SKILL.md) | Web, Mobile, CLI/TUI, i18n | Ambiguous dialog labels (`OK`/`Cancel`/`Yes`/`No`), conflicting action verbs (extracts a Project Verb Glossary), weak navigation scent, missing anxiety-reducing microcopy, dead-end errors/empty states, walls of helper text | Read-only audit |
| [`craft-ui`](skills/craft-ui/SKILL.md) | Web, Mobile, Desktop UI | Latency feedback ladder, 6-state coverage, form input preservation on error, autosave, Undo vs Poka-Yoke, zero CLS, design tokens, concentric radius, tabular numerals, frequency-gated motion, easing, `transform-origin`, coyote time, `prefers-reduced-motion` | Audit / Build / Polish |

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

Install only a specific skill (e.g., for a backend/CLI host):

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

The repository root also includes `plugin.json` for platforms that support native plugin bundles.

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

Each skill ships a standalone ESM helper script (requires Node.js 18+) that surfaces heuristic **candidate leads** before deep review:

```bash
node skills/craft-correctness/scripts/scan-hints.mjs path/to/src
node skills/craft-copy/scripts/scan-copy.mjs path/to/src
node skills/craft-ui/scripts/scan-ui.mjs path/to/src
```

Add `--json` for machine-readable output or `--max <N>` to adjust the lead cap.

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

Run the repository verification script (checks frontmatter, self-contained links, script syntax, and planted-bug scanner self-tests):

```bash
node scripts/verify-repo.mjs
```

---

## License

MIT License. See [LICENSE](LICENSE).
