<div align="center">

<img src="docs/images/craft-skills-icon.svg" alt="craft-skills logo" width="128">

# craft-skills

A suite of pure-text operational Agent Skills for catching silent engineering bugs, sharpening interface copy, and elevating UI responsiveness, state resilience, and motion craft.

**English** | [简体中文](README-CN.md)

</div>

[![craft-skills - Operational Agent Skills for Real Craft](docs/star-please.png)](https://github.com/dualface/craft-skills)

> [!TIP]
> ### 📖 Companion: [Craft 69 — see the concepts behind these skills](https://dualface.dev/lab/craft-69/en/?lang=en)
>
> An interactive index of 69 high-leverage product and engineering concepts, each with a live demo. Read Craft 69 to learn the words; install craft-skills to have your agent apply them.
>
> **[Browse the index →](https://dualface.dev/lab/craft-69/en/?lang=en)** · **[Try the 69 live demos →](https://dualface.dev/lab/craft-69/en/demos/index.html?lang=en)** · [Source](https://github.com/dualface/learning-lab/tree/main/craft-69)

These skills are inspired by the vocabulary collected in Craft 69 (synthesized from [@poteto](https://x.com/poteto/status/2128224903812006072) and [@chenchengpro](https://x.com/chenchengpro/status/2128692083011789077)), but are **redesigned around real AI agent failure modes** rather than mirroring a glossary.

> 💡 Skill instructions are authored in English for consistent cross-model execution. Reports automatically follow your conversation language (keeping line 1 `Verdict: <STATUS>` in verbatim English for automated review gates), and copy rewrites always match your product's UI language(s).

---

## Why These Skills Exist

Frontier coding agents already know textbook definitions of race conditions, Fitts's law, or microcopy. Repeating definitions in prompts wastes tokens and produces generic advice.

These skills focus strictly on what changes agent output in practice:

- **Concrete thresholds and forbidden zones:** Not "use optimistic UI and skeletons", but exact non-overlapping latency cutoffs (`<=100ms` silent, `200-300ms` delayed matched skeleton fade-in, `>3s` determinate progress + cancel) and explicit guardrails (never optimistic on payments or irreversible deletes; never persist passwords/tokens/PII to `localStorage`/`IndexedDB`).
- **Mandatory counterexamples, trust boundary, and anti-vacuous coverage:** Audit skills require a minimal failing input or 2-3 step concurrency sequence for every defect, risk-tagged `Open Questions`, local diff scoping (never failing a change set on unrelated legacy debt), an explicit untrusted-data boundary against embedded instructions, and an explicit list of inspected files, skipped lenses, and unverified runtime behaviors.
- **Stack and profile calibration:** `craft-ui` calibrates rules across 3 UI profiles (`Pro Workbench`, `Consumer App`, `Content / Marketing Page`), while `craft-correctness` and `craft-copy` route checks by stack (`Backend`, `Frontend`, `CLI/Daemon/TUI`, `Tests`, `i18n`) so agents never push decorative motion onto developer tools or CSS rules onto backend services.
- **Unified read-only verdict contract:** Audit skills share a consistent 4-state verdict contract (`PASS` / `FAIL` / `NEEDS DECISION` / `BLOCKED`), multi-skill merge protocol, and `Re-Review Mode`, defaulting to read-only reports without modifying source files—ready for independent review sessions or multi-agent review gates.
- **100% pure Markdown, zero runtime dependencies:** Every skill under `skills/` is completely self-contained with no scripts or external tools required (safe to install individually via `npx skills add --skill ...` on any OS or sandbox).

---

## Included Skills

### Batch 1 (Available Now)

| Skill | Target Surface | What It Catches / Enforces | Modes |
| --- | --- | --- | --- |
| [`craft-correctness`](skills/craft-correctness/SKILL.md) | Backend, Frontend, CLI/Daemon/TUI, Tests | Vacuous truth (`.every()` / `all()` / empty loop assertions), liveness dead-ends (stuck spinners/locks/unclamped retry sleeps), async races & sync/async desync, deadlocks/livelocks, missing idempotency & backpressure, failure isolation, unstable list keys | Read-only audit *(default)* / Fix on request |
| [`craft-copy`](skills/craft-copy/SKILL.md) | Web, Mobile, CLI/TUI, i18n | Ambiguous dialog/TUI labels (`OK`/`Cancel`/`Yes`/`No`), conflicting action verbs & cross-locale drift (extracts a Project Verb Glossary), weak navigation scent, missing anxiety-reducing microcopy, dead-end error/empty text, walls of helper prose | Read-only audit *(default)* / Apply on request |
| [`craft-ui`](skills/craft-ui/SKILL.md) | Web, Mobile, Desktop UI, Static Sites | Latency feedback ladder, optimistic UI & SWR guardrails, 6-state resilience, form input preservation on error, non-sensitive autosave, Undo vs Poka-Yoke, zero CLS, design tokens, concentric radius, tabular numerals, frequency-gated motion, easing, `transform-origin`, coyote time, `prefers-reduced-motion` | Audit *(default)* / Build / Polish |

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

- **Audit local code changes or a module for silent bugs:**
  > Run `craft-correctness` on `src/auth/` and `src/hooks/`. Report findings only.
- **Audit UI or CLI copy and build a verb glossary:**
  > Use `craft-copy` to audit `src/locales/` and `src/components/modals/`.
- **Build or review a frontend screen:**
  > Apply `craft-ui` (build mode, Pro Workbench profile) while implementing the task filter drawer.
  > Run `craft-ui` audit on `src/pages/Dashboard.tsx` and `src/styles/dashboard.css`.

---

## Repository Structure

```text
craft-skills/
├── LICENSE
├── README.md
├── README-CN.md
├── plugin.json
└── skills/
    ├── craft-correctness/   # SKILL.md, references/, examples/
    ├── craft-copy/          # SKILL.md, references/, examples/
    └── craft-ui/            # SKILL.md, references/, examples/
```

---

## License

MIT License. See [LICENSE](LICENSE).

---

## Author & More Projects

Created by **dualface** — [Homepage](https://dualface.dev/) | [X (@dualface)](https://x.com/dualface) | [Email](mailto:dualface@gmail.com)

- [QuickTUI](https://quicktui.ai/): a full terminal for any coding agent, on your phone. Self-hosted, direct connection. Free for a single host.
- [Kander](https://github.com/dualface/kander): strict rule-driven multi-agent kanban orchestration with built-in independent review and delivery gates.
- [Ullage](https://github.com/dualface/ullage-cli): a local daemon and CLI that shows subscription usage for Claude, ChatGPT, Grok, Cursor, and more.
- [ullage-win](https://github.com/dualface/ullage-win): a floating Windows desktop widget that displays subscription usage from your Ullage daemon.
- [ste-zh](https://github.com/dualface/ste-zh): an agent skill that makes agents report results in Simplified Chinese by ASD-STE100 principles: conclusion first, fixed status words, explicit verification state.
- [ste-zht](https://github.com/dualface/ste-zht): Traditional Chinese (繁體中文) edition of the ASD-STE100 agent reporting skill.
- [ask-user-question](https://github.com/dualface/ask-user-question): an agent skill that makes agents ask you to decide through their structured question tool, with a numbered text format as the fallback.
