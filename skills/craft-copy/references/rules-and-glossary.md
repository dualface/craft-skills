# Copy Rules, Rewrite Patterns & Starter Verb Glossary

Reference guide for `craft-copy`. Apply all rewrites in the product's own UI language.

---

## 1. Starter Verb Glossary (One Verb Per Action)

> **Product lifecycle wins:** Define the Project Verb Glossary from the product's real data lifecycle, not blindly from this table. Respect established domain verbs (`Close issue/PR`, `Abort build`) and neutral non-destructive form `[Cancel] [Save ...]` pairs (see `SKILL.md` Step 4). If a product gives a familiar verb a counterintuitive irreversible meaning (e.g., irreversible `Archive`), do not force a breaking rename—verify that `MC` risk microcopy clearly states irreversibility at point of action.

| Semantic Operation | English Canonical | Chinese Canonical | Typical Collisions to Avoid |
| --- | --- | --- | --- |
| Permanently destroy object | `Delete` | `删除` | `Remove`, `Clear`, `Erase`, `Purge`, `移除`, `清理` |
| Unlink from parent/group (object survives) | `Remove` | `移除` | `Delete`, `删除` |
| Hide reversibly (can restore later) | `Archive` | `归档` | `Delete`, `删除`, `存档` (split translation) |
| Empty transient input, filter, or buffer | `Clear` | `清空` | `Delete`, `Reset`, `删除`, `清理` |
| Restore settings to defaults | `Reset` | `重置` | `Clear`, `清空` |
| Throw away unsaved edits | `Discard` | `丢弃` / `放弃改动` | `Delete`, `Cancel`, `删除`, `取消` |
| Abort an in-progress task or subscription | `Cancel` | `取消` | `Close` (when mutation is aborted) |
| Dismiss a panel/modal without data mutation | `Close` | `关闭` | `Cancel`, `取消` (except neutral form Cancel) |
| Revoke access/token/key | `Revoke` | `吊销` / `撤销` | `Delete`, `Remove`, `禁用` (if reversible) |

**Audit priority:** Mixing `Delete` and `Remove` is the #1 trust-breaking verb collision—users pause because they cannot tell whether data is permanently destroyed.

---

## 2. Verb-First Dialog Patterns (`VF`)

Users scan buttons, not body paragraphs. Every action button must make sense in isolation.

| Scenario | Anti-Pattern | Verb-First Rewrite (EN) | Verb-First Rewrite (ZH) |
| --- | --- | --- | --- |
| Unsaved form exit | "Leave without saving?" `[Cancel] [OK]` | `[Keep editing] [Discard changes]` | `[继续编辑] [丢弃更改]` |
| Cancel booking/plan | "Cancel reservation?" `[Cancel] [OK]` | `[Keep reservation] [Cancel reservation]` | `[保留预订] [取消预订]` |
| Permanent deletion | "Are you sure?" `[No] [Yes]` | `[Keep project] [Delete project]` | `[保留项目] [删除项目]` |
| Reset overrides | "Restore global defaults?" `[Yes] [No]` | `[Restore global defaults] [Keep overrides]` | `[还原为全局值] [保留项目覆盖]` |
| Overwrite file | "File exists. Continue?" `[Cancel] [Confirm]` | `[Keep existing] [Replace file]` | `[保留原文件] [覆盖文件]` |
| Sign out | "Log out now?" `[Cancel] [OK]` | `[Stay signed in] [Sign out]` | `[保持登录] [退出登录]` |

---

## 3. Front-Loading & Information Scent (`FL`)

Readers scan the left edge (`2-4` English words / `4-8` CJK chars decide whether they stop or click).

### Notifications & Status Lines
- Bad: `Regarding your payment request submitted yesterday, the verification has failed.`
- Good: `Payment failed: bank card declined (Order #402)`
- Bad (ZH): `关于您昨日提交的付款申请现已审核失败，请检查银行卡`
- Good (ZH): `付款失败：银行卡余额不足（订单 #402）`

### Navigation & Disclosure Triggers
- Weak scent: `More`, `Other`, `General`, `Click here`, `Learn more`, `更多`, `其他`, `通用`, `点击这里`, `了解更多`
- Strong scent:
  - `Learn more` -> `Compare Pro and Team limits` / `查看专业版与团队版额度对比`
  - `Advanced` -> `Advanced: webhooks, rate limits, and headers` / `高级设置：Webhook、限流与请求头`
  - `General` -> `Workspace name & timezone` / `工作区名称与时区`
- **Destination parity:** The heading on the target page or modal must echo the exact verb/noun of the trigger that opened it (e.g., avoid shortcut `s hand off` opening a dialog titled `Take over issue`).

---

## 4. Microcopy, Errors & Empty-State Text (`MC`)

### High-ROI Microcopy Checkpoints (`5-12` EN words / `8-20` CJK chars)
- **Billing / Trial CTA:** `No charge for 14 days. Email reminder 3 days before renewal.` / `14 天内不扣费，续费前 3 天邮件提醒。`
- **Phone / Email field:** `Used only for sign-in verification. No marketing messages.` / `仅用于登录验证，不发营销短信。`
- **OAuth / Permissions:** `Read-only access to public repos. Revoke anytime in Settings.` / `仅读取公开仓库，随时可在设置中吊销。`
- **Destructive action:** `Permanent. Deletes 12 builds and cannot be undone.` / `不可恢复，将永久删除 12 条构建记录。`

### Actionable Error Text
Formula: **`<What failed>: <plain-language cause>. <Concrete next step>.`**
- Bad: `Error 422: Validation failed` / `操作失败，请稍后重试`
- Good: `Could not save webhook: URL must start with https://. Update the URL and try again.`
- Good (ZH): `无法保存 Webhook：地址必须以 https:// 开头。修改地址后重试。`

### Guiding Empty-State Text
- **User-creatable primary screen:** 1) One sentence explaining what appears here; 2) Clear primary CTA (`Create your first ...`); 3) Optional sample starter.
- **Zero search/filter results:** Show `No matches for "<query>"` + active filter hint + `[Reset filters]`.
- **Read-only / system-generated screen (audit logs, notifications, billing history):** Explain *when* items will appear; do NOT invent a fake creation CTA.
- **Narrow container (e.g., single kanban column, compact cell):** Brief calm label (`No tasks`) is acceptable when the outer screen already provides onboarding/creation controls.

---

## 5. Let the Layout Explain (`LE`)

When helper prose exceeds 2 lines (`>25` EN words / `>50` CJK chars) explaining *how* a control works:
- **GUI:** Replace prose with mini wireframe previews (layout/theme cards), live inline previews (`Next run: Tomorrow 09:00 UTC`), preset chips, or structural constraints (`poka-yoke`).
- **CLI / TUI:** Break 60+ word single-line walls into a 1-line summary + indented numbered `Next step:` lines and aligned option tables with inline `(default: ...)` markers.

---

## 6. CLI, TUI & Multi-Locale Guidelines

### CLI & TUI Specifics
- **Error formula:** `<cmd>: <what failed> (<cause>).\nHint: Run "<exact recovery command>" or pass --<flag>.`
- **TUI shortcut footers:** Prefer explicit verbs (`y: restore defaults · n/Esc: keep overrides`) over opaque `y: confirm; n: cancel`.
- **CLI `[y/N]` prompts:** Acceptable for terminal confirmation when the preceding line clearly summarizes what will be deleted/modified and defaults to the safe choice (`N` capitalized).
- **Skip graphical `LE`:** Never recommend wireframe thumbnails for terminals; recommend structured multiline output instead.

### i18n Bundles & Multi-Locale Alignment
- **Call-site cross-check:** Short strings like `"Save failed"` may be concatenated with `": " + err.Error()` in code, whereas innocent-looking keys like `"mouse_yes": "Yes"` may be reused on destructive dialogs. Spot-check callers before filing `High` findings on locale-only diffs.
- **Cross-locale checks:**
  1. **Many-to-one collapse:** Source language distinguishes `delete` (file), `drop` (config entry), and `omit` (leave empty), but target language collapses all three into `删除`.
  2. **One-to-many split:** One source term (`Archive`) drifts into multiple translations (`归档`, `存档`, untranslated `archive`).
  3. **Half-localized leaks:** Mixed-language action items (`Pick 到 todo`, `移入 trash`) that disagree with localized column/tab headers.
- **Out-of-scope co-located files:** Ignore LLM system/user prompt templates and JSON Schema field descriptions that happen to live in the same `i18n/` tree.
