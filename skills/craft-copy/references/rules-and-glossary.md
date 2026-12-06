# Copy Rules, Rewrite Patterns & Starter Verb Glossary

Reference guide for `craft-copy`. Apply patterns in the product's UI language.

---

## 1. Starter Verb Glossary (One Verb Per Action)

Adapt to the project's domain, then enforce one verb per meaning across every screen, toast, tooltip, and CLI command.

| Semantic Operation | English Canonical | Chinese Canonical | Do NOT Mix With |
| --- | --- | --- | --- |
| Permanently destroy object | `Delete` | `删除` | `Remove`, `Clear`, `Erase`, `Purge`, `移除`, `清理` |
| Unlink from parent/group (object survives) | `Remove` | `移除` | `Delete`, `删除` |
| Hide reversibly (can restore later) | `Archive` | `归档` | `Delete`, `Close`, `删除`, `隐藏` |
| Empty transient input, filter, or buffer | `Clear` | `清空` | `Delete`, `Reset`, `删除`, `清理` |
| Restore settings to defaults | `Reset` | `重置` | `Clear`, `Restore`, `清空` |
| Throw away unsaved edits | `Discard` | `丢弃` | `Delete`, `Cancel`, `删除`, `取消` |
| Abort an in-progress operation or subscription | `Cancel` | `取消` | `Stop`, `Close`, `Abort` (unless domain-specific) |
| Dismiss a panel/modal without data mutation | `Close` | `关闭` | `Cancel`, `Exit`, `取消` |
| Revoke access/token/key | `Revoke` | `吊销` / `撤销` | `Delete`, `Remove`, `禁用` (if disabling is reversible) |

**Audit tip:** Mixing `Delete` and `Remove` is the #1 trust-breaking verb collision—users hesitate because they cannot tell whether data will be destroyed permanently.

---

## 2. Verb-First Dialog Patterns (`VF`)

Users scan buttons, not body paragraphs. Every action button must make sense in isolation.

| Scenario | Anti-Pattern | Verb-First Rewrite (EN) | Verb-First Rewrite (ZH) |
| --- | --- | --- | --- |
| Unsaved form exit | "Leave without saving?" `[Cancel] [OK]` | `[Keep editing] [Discard changes]` | `[继续编辑] [丢弃更改]` |
| Cancel booking/plan | "Cancel reservation?" `[Cancel] [OK]` | `[Keep reservation] [Cancel reservation]` | `[保留预订] [取消预订]` |
| Permanent deletion | "Are you sure?" `[No] [Yes]` | `[Keep project] [Delete project]` | `[保留项目] [删除项目]` |
| Overwrite file | "File exists. Continue?" `[Cancel] [Confirm]` | `[Keep existing] [Replace file]` | `[保留原文件] [覆盖文件]` |
| Sign out | "Log out now?" `[Cancel] [OK]` | `[Stay signed in] [Sign out]` | `[保持登录] [退出登录]` |

---

## 3. Front-Loading & Information Scent (`FL`)

Readers scan the left edge in an F-pattern (first 2-4 words decide whether they stop or click).

### Notifications & Status Lines
- Bad: `Regarding your payment request submitted yesterday, the verification has failed.`
- Good: `Payment failed: bank card declined (Order #402)`
- Bad (ZH): `关于您昨日提交的付款申请现已审核失败，请检查银行卡`
- Good (ZH): `付款失败：银行卡余额不足（订单 #402）`

### Navigation & Disclosure Triggers
- Weak scent: `More`, `Other`, `General`, `Advanced`, `Click here`, `Learn more`, `更多`, `其他`, `通用`, `点击这里`, `了解更多`
- Strong scent:
  - `Learn more` -> `Compare Pro and Team limits` / `查看专业版与团队版额度对比`
  - `Advanced` -> `Advanced: webhooks, rate limits, and custom headers` / `高级设置：Webhook、限流与自定义请求头`
  - `General` -> `Workspace name & timezone` / `工作区名称与时区`
- **Destination parity check:** The heading on the destination page/panel must echo the exact keywords of the link or tab that opened it.

---

## 4. Microcopy, Errors & Empty States (`MC`)

### High-ROI Microcopy Checkpoints (5-12 Words)
Place right beside the control where hesitation happens:
- **Billing / Trial CTA:** `No charge for 14 days. Email reminder 3 days before renewal.` / `14 天内不扣费，续费前 3 天邮件提醒。`
- **Phone / Email field:** `Used only for sign-in verification. No marketing messages.` / `仅用于登录验证，不发营销短信。`
- **OAuth / Permissions:** `Read-only access to public repos. Revoke anytime in Settings.` / `仅读取公开仓库，随时可在设置中吊销。`
- **Destructive button:** `Permanent. Deletes 12 builds and cannot be undone.` / `不可恢复，将永久删除 12 条构建记录。`

### Actionable Error Template
Formula: **`<What failed>: <plain-language cause>. <Concrete next step>.`**
- Bad: `Error 422: Validation failed` / `操作失败，请稍后重试`
- Good: `Could not save webhook: URL must start with https://. Update the URL and try again.`
- Good (ZH): `无法保存 Webhook：地址必须以 https:// 开头。修改地址后重试。`
- **CLI error formula:** `<command>: <what failed> (<cause>).\nHint: Run "<exact recovery command>" or pass --<flag>.`

### Guiding Empty State Template
Never stop at `No items` / `暂无数据`. Include:
1. One sentence explaining what will appear here and why it helps.
2. One clear primary CTA (`Create your first ...` / `创建第一个……`).
3. Optional low-friction starter (`Load sample data` / `载入示例数据`) for first-time workspaces.
*Exception:* Zero search/filter results should show `No matches for "<query>"` + `[Reset filters]` (and explain if an active filter is hiding matches).

---

## 5. Let the Layout Explain (`LE`)

When you see 3+ lines of gray explanatory prose beside a control, ask whether prose is masking a layout gap:
- Theme / layout selector explained in text -> mini wireframe cards showing left/right sidebar or light/dark preview.
- Date/cron/regex format explained in a paragraph -> live inline preview (`Next run: Tomorrow at 09:00 UTC`) + sensible preset chips.
- Permission matrix explained in footnotes -> structured comparison table with checkmarks.
- Multi-step dependency explained in warnings -> disable or constrain invalid combinations structurally (`poka-yoke`).
