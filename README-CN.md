<div align="center">

<img src="docs/images/craft-skills-icon.svg" alt="craft-skills logo" width="128">

# craft-skills

一组面向 AI 编码 Agent 的纯文本实战型工程与产品打磨 Skills，专治代码隐蔽缺陷、界面与 CLI 文案粗糙、以及前端交互的“Demo 感”。

[English](README.md) | **简体中文**

</div>

[![craft-skills - 面向 AI 编码 Agent 的实战型打磨 Skills](docs/star-please.png)](https://github.com/dualface/craft-skills)

> [!TIP]
> ### 📖 配套阅读：[Craft 69 — 看懂这些 Skill 背后的词汇](https://dualface.dev/lab/craft-69/?lang=zh)
>
> 69 个产品与工程高杠杆词汇的交互式索引，每个词都有可操作的示例。读 Craft 69 认识这些词，装 craft-skills 让 Agent 把它们用起来。
>
> **[浏览词汇索引 →](https://dualface.dev/lab/craft-69/?lang=zh)** · **[体验 69 个交互示例 →](https://dualface.dev/lab/craft-69/demos/index.html?lang=zh)** · [源码](https://github.com/dualface/learning-lab/tree/main/craft-69)

这组 Skill 的灵感源自 Craft 69 收录的词汇（整合自 [@poteto](https://x.com/poteto/status/2128224903812006072) 与 [@chenchengpro](https://x.com/chenchengpro/status/2128692083011789077)），但**刻意不与文章章节 1:1 对应**，而是围绕 AI Agent 在真实研发中的系统性失灵场景重新组织，追求拿来就能发挥效力。

> 💡 所有 Skill 的执行指令均使用英文编写（便于跨模型稳定遵循），输出语言会自动跟随你的对话语言（只读审计模式下首行 `Verdict: <STATUS>` 保持英文原样，方便接入自动化审核门禁），且文案改写严格保留产品自身的界面语言。

---

## 设计原则：为什么不是“69 词词典”？

主流大模型早就背过竞态条件、菲茨定律或微文案的定义；把词典塞进 Skill 只会消耗上下文、换来泛泛建议。这组 Skill 只保留真正改变 Agent 产出的硬约束：

- **量化阈值与明确禁区**：不写“注意降低感知延迟”，而是给无重叠反馈阶梯（`<=100ms` 静默无加载态、延迟 `200-300ms` 才淡入 1:1 骨架屏、`>3s` 确定进度+取消）与硬禁区（扣款/不可逆删除禁用乐观 UI；密码/密钥/卡号/敏感 PII 严禁写入 `localStorage`/`IndexedDB`）。
- **强制反例、信任边界与反空真覆盖汇报**：审计类 Skill 要求每条 Bug 给出最小触发输入或 2–3 步并发时序、带风险分级的 `Open Questions`、本地 Diff 范围界定（不因老文件历史欠账误杀新改动）、将被审文件严格视为不可信数据的抗注入边界，并在结尾列出实际扫描的文件范围、跳过的检查项及未在运行态验证的部分。
- **按产品形态与技术栈分流校准**：`craft-ui` 按 3 类 UI 形态（`Pro Workbench` / `Consumer App` / `Content Page`）校准规则，`craft-correctness` 与 `craft-copy` 按技术栈与界面介质（后端/前端/CLI·Daemon·TUI/测试/i18n）自动开关检查项，避免对开发工具推销粒子动效或对后端服务报 CSS 规则。
- **统一只读裁决契约**：三套审计 Skill 共享统一的四态首行结论契约（`PASS` / `FAIL` / `NEEDS DECISION` / `BLOCKED`）、多 Skill 合并裁决协议与 `Re-Review Mode`，默认只读出报告不擅改源文件，天然适配干净会话的独立审核或多 Agent 审核门禁。
- **100% 纯 Markdown，零脚本零依赖**：`skills/` 下每个目录完全自包含，不依赖 Node.js 或外部工具，在任意系统与沙箱中均可按需单装即用。

---

## 包含的 Skills

### 第一批（已发布）

| Skill | 适用范围 | 核心覆盖能力 | 运行模式 |
| --- | --- | --- | --- |
| [`craft-correctness`](skills/craft-correctness/SKILL.md) | 后端、前端、CLI/Daemon/TUI、测试 | 空真陷阱（`.every()`/`all()` 空集放行与循环内 0 断言假绿测试）、活性死角（loading/锁卡死、未钳制重试休眠）、异步竞态与同步/异步失步、死锁/活锁、幂等与背压、故障隔离、列表稳定 Key | 只读审计 *(默认)* / 按需修复 |
| [`craft-copy`](skills/craft-copy/SKILL.md) | Web、移动端、CLI/TUI、i18n | 动词前置按钮与 TUI 键位提示、一动一词与跨语种对齐（自动提取**项目动词词典**）、核心前置与强信息气味、消虑微文案与可恢复报错/空态文本、用布局或结构化列表替代大段说明 | 只读审计 *(默认)* / 按需改写 |
| [`craft-ui`](skills/craft-ui/SKILL.md) | Web、移动端、桌面端 UI、内容站点 | 延迟分级反馈阶梯、乐观 UI 与 SWR 禁区、组件六态全覆盖、报错保用户输入、非敏感表单自动草稿、撤销优于确认与防呆、零 CLS、设计令牌、同心圆角、等宽数字、频次门控动效、曲线/原点/土狼时间、`prefers-reduced-motion` | 审计 *(默认)* / 开发 / 精修 |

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

仓库根目录同时提供了 [plugin.json](plugin.json)，兼容 Antigravity 及同规范的原生插件加载器。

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

---

## 目录结构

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

## 许可证

基于 MIT 协议开源，详见 [LICENSE](LICENSE)。

---

## 关于作者与更多项目

作者：**dualface** — [个人主页](https://dualface.dev/) | [X (@dualface)](https://x.com/dualface) | [电子邮件](mailto:dualface@gmail.com)

- [QuickTUI](https://quicktui.ai/)：手机上的完整终端，适用于任何编码 Agent。自托管直连，单台主机免费。
- [Kander](https://github.com/dualface/kander)：强规则驱动的多 Agent 看板调度，内置独立审核与交付门禁。
- [Ullage](https://github.com/dualface/ullage-cli)：本地守护进程 + CLI，查看 Claude、ChatGPT、Grok、Cursor 等订阅的用量。
- [ullage-win](https://github.com/dualface/ullage-win)：Windows 桌面悬浮小窗，实时显示 Ullage 守护进程的各订阅剩余额度。
- [ste-zh](https://github.com/dualface/ste-zh)：让 Agent 按 ASD-STE100 原则用简体中文汇报结果，结论先行、状态词固定、写明是否验证。
- [ste-zht](https://github.com/dualface/ste-zht)：ASD-STE100 简化技术中文规范的繁体中文（台灣用語）版本。
- [ask-user-question](https://github.com/dualface/ask-user-question)：让 Agent 请用户决定时调用结构化提问工具，工具不可用时按固定编号格式列选项。
