# craft-skills

**语言 / Language：** [English](README.md) | 简体中文

一组面向 AI 编码 Agent 的实战型工程与产品打磨 Skills，专治代码隐蔽缺陷、界面与 CLI 文案粗糙、以及前端交互的“Demo 感”。

灵感源自 [Craft 69](https://dualface.dev/lab/craft-69/) 收录的高杠杆工程与产品词汇（整合自 [@poteto](https://x.com/poteto/status/2128224903812006072) 与 [@chenchengpro](https://x.com/chenchengpro/status/2128692083011789077)），但**刻意不与文章章节 1:1 对应**，而是围绕 AI Agent 在真实研发中的系统性失灵场景重新组织，追求拿来就能发挥效力。

> 💡 所有 Skill 的执行指令均使用英文编写（便于跨模型稳定遵循），输出语言会自动跟随你的对话语言——用中文提问即输出中文报告，且文案改写严格保留产品自身的界面语言。

---

## 设计原则：为什么不是“69 词词典”？

主流大模型早就背过竞态条件、菲茨定律或微文案的定义；把词典塞进 Skill 只会消耗上下文、换来泛泛建议。这组 Skill 只保留真正改变 Agent 产出的硬约束：

- **量化阈值与明确禁区**：不写“注意降低感知延迟”，而是给明确阶梯（`<100ms` 静默无加载态、`>300ms` 才淡入 1:1 骨架屏、`>3s` 确定进度+取消）与禁区（扣款/不可逆删除禁用乐观 UI）。
- **强制反例与反空真覆写检查**：审计类 Skill 要求每条 Bug 给出最小触发输入或 2–3 步并发时序，并在结尾列出实际扫描的文件范围、跳过的检查项及未在运行态验证的部分。
- **按产品形态自动校准**：自动区分 `Pro Workbench（专业工作台）`、`Consumer App（消费级应用）`、`Content Page（内容/落地页）`、`CLI/TUI` 和 `Backend`，避免对后台管理系统推销粒子动效、对后端服务报 CSS 规则。
- **默认只读审计**：审计类 Skill 默认只输出带首行结论与编号的报告、不擅改源文件，天然适配干净会话的独立审核或 Kander 审核门禁。
- **完全自包含 + 零依赖预扫描脚本**：`skills/` 下每个目录完全独立，支持按需单装，并自带零依赖 Node.js 线索预扫描脚本（只提供候选线索，真伪由 Agent 读源码上下文核实）。

---

## 包含的 Skills

### 第一批（已发布）

| Skill | 适用范围 | 核心覆盖能力 | 默认模式 |
| --- | --- | --- | --- |
| [`craft-correctness`](skills/craft-correctness/SKILL.md) | 后端、前端、CLI、测试 | 空真陷阱（`.every()`/`all()` 空集放行与循环内 0 断言假绿测试）、活性死角（loading/锁卡死）、异步竞态与旧值闪回、死锁/活锁、幂等与背压、列表稳定 Key | 只读审计 |
| [`craft-copy`](skills/craft-copy/SKILL.md) | Web、移动端、CLI/TUI、i18n | 动词前置按钮（消灭含糊的“确定/取消/是/否”）、一动一词（自动提取**项目动词词典**纠偏 删除/移除/清理 混用）、核心前置与强信息气味、消虑微文案与可恢复报错、用布局替代大段说明 | 只读审计 |
| [`craft-ui`](skills/craft-ui/SKILL.md) | Web、移动端、桌面端 UI | 延迟分级反馈阶梯、组件六态全覆盖、报错保用户输入、长表单防丢草稿、撤销优于确认与防呆、零 CLS、设计令牌、同心圆角、等宽数字、频次门控动效、缓出/缓入曲线、锚定变换原点、土狼时间宽容、`prefers-reduced-motion` | 审计 / 开发 / 精修 |

### 第二批（规划中）

- **`craft-spec`** — 写代码前的 PRD、功能规格与信息架构挑刺评审（JTBD、明智默认、渐进披露、专家逃生舱、六态规格门禁）。
- **`craft-walkthrough`** — 端到端零上下文新手摩擦日志（`🔴`/`🟡`/`🟢`）与 Paper Cuts 扫雷。

---

## 安装

### 推荐：使用 `skills` CLI（支持 Claude Code、Cursor、Codex、Antigravity 等）

全局安装整套 Skills（适合在多台开发机同步自用）：

```bash
npx skills add dualface/craft-skills -g
```

按需只安装单个 Skill（例如纯后端/CLI 环境只装正确性与文案）：

```bash
npx skills add dualface/craft-skills -g --skill craft-correctness
npx skills add dualface/craft-skills -g --skill craft-copy
```

仅安装到当前项目：

```bash
npx skills add dualface/craft-skills
```

后续更新：

```bash
npx skills update -g
```

### 手动安装

克隆本仓库后，将 `skills/` 下需要的目录复制或软链接到对应 Agent 的 skills 目录（如 `~/.claude/skills/`、`~/.agents/skills/` 或 `<项目>/.agents/skills/`）：

```bash
git clone https://github.com/dualface/craft-skills.git
```

仓库根目录同时提供了 `plugin.json`，兼容原生插件套件加载方式。

---

## 使用示例

直接点名 Skill 或用自然语言描述需求（每个 Skill 的 `description` 均内置中英双语触发词）：

- **代码与测试正确性审计：**
  > 用 `craft-correctness` 审计 `src/auth/` 和相关测试，只出报告不改代码。
- **界面/CLI 文案审计与动词词典提取：**
  > 用 `craft-copy` 审计 `src/locales/` 和弹窗组件文案，帮我整理项目动词词典。
- **前端界面开发或打磨：**
  > 按 `craft-ui`（开发模式，专业工作台定位）实现这个任务筛选抽屉。
  > 用 `craft-ui` 审计 `src/pages/Dashboard.tsx` 和 `src/styles/dashboard.css`。

### 可选：零依赖线索预扫描脚本

每个 Skill 都内置了独立 ESM 脚本（需 Node.js 18+），可先快速扫出可疑候选行再交给 Agent 结合上下文核实：

```bash
node skills/craft-correctness/scripts/scan-hints.mjs path/to/src
node skills/craft-copy/scripts/scan-copy.mjs path/to/src
node skills/craft-ui/scripts/scan-ui.mjs path/to/src
```

支持 `--json` 输出 JSON 结果，或 `--max <数量>` 调整候选上限。

---

## 目录结构与自检

```text
craft-skills/
├── plugin.json
├── scripts/verify-repo.mjs
└── skills/
    ├── craft-correctness/   # SKILL.md, references/, scripts/, examples/
    ├── craft-copy/          # SKILL.md, references/, scripts/, examples/
    └── craft-ui/            # SKILL.md, references/, scripts/, examples/
```

运行仓库静态与功能自检（校验 frontmatter、自包含链接完整性、脚本语法，并用内置缺陷夹具验证三个扫描脚本非空真有效）：

```bash
node scripts/verify-repo.mjs
```

---

## 许可证

基于 MIT 协议开源，详见 [LICENSE](LICENSE)。
