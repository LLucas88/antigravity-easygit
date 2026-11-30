<div align="center">

<img src="./assets/icon.svg" width="88" alt="EasyGit">

# EasyGit for Antigravity

**面向 Google Antigravity 的 macOS / Windows 多仓库 Git 看板与研发工具包**

*在一个面板里找对仓库、看清分支和改动，再带着项目上下文开启 Agent 对话。*

[![macOS](https://img.shields.io/badge/macOS-supported-363A43?logo=apple)](#quick-start)
[![Windows](https://img.shields.io/badge/Windows-supported-0078D6?logo=windows)](#quick-start)
[![Python 3.9+](https://img.shields.io/badge/Python-3.9%2B-3776AB?logo=python)](#quick-start)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**简体中文** · [English](./README.en.md)

[界面截图](#screenshots) · [核心功能](#features) · [研发 Skills](#skills) · [一键安装](#quick-start) · [系统架构](#architecture) · [安全边界](#safety)

</div>

---

<a name="screenshots"></a>

## 界面截图

*Antigravity macOS 实机截图，已遮盖本机路径和私有工作区信息。*

**多仓库看板：导入、搜索与状态概览**

![多仓库看板：导入、搜索与状态概览](./assets/screenshots/repository-board.png)

**分支与活动：提交历史入口和改动热力图**

![分支与活动：提交历史入口和改动热力图](./assets/screenshots/branches-and-activity.png)

**版本管理：本地升版、Tag 与变更日志**

![版本管理：本地升版、Tag 与变更日志](./assets/screenshots/versions-tags-changelog.png)

## 🎯 为什么用 EasyGit？

同时维护多个独立仓库时，开发前先得确认三件事：**当前是哪个项目、改动在哪条分支、这个仓库有哪些约定。** EasyGit 把仓库状态放进 Antigravity 的侧边栏和副面板，再用四个研发 Skill 把接入项目、实现需求、排查问题和提交前检查串起来。

<a name="features"></a>

## ✨ 核心功能

| 能力 | 怎么用 | 使用边界 |
| --- | --- | --- |
| **多仓库管理** | 选一个本地仓库或父目录、扫描常用开发目录，或粘贴远程 Git URL 克隆。看板也能识别当前工作区及其 `AGENTS.md` 指向的仓库。 | 从看板移除只取消纳管，不会删除仓库文件。 |
| **分支与提交记录** | 查看本地分支和远程跟踪分支，按分支浏览提交；在已绑定的 Antigravity 项目下，从分支行发起新对话。未绑定时，面板可复制路径并提示添加项目。 | 看板显示的是本机已知的远程跟踪分支；发起对话不切换 Git 分支。 |
| **改动热力图** | 查看提交历史与未提交的工作区修改，了解每日文件变更、增删行和活跃天数；宽屏可并排查看。 | 热力图显示变更量，不用于衡量代码质量。 |
| **本地版本与 Tag** | 读取 `package.json`、`plugin.json`、`pyproject.toml`、`Cargo.toml`、`pubspec.yaml`、`VERSION` 和 Git SemVer Tag。可按 Patch、Minor、Major 或自定义版本更新所选清单，也可单独创建本地附注 Tag。 | 升版不自动提交。Tag 指向当前 `HEAD`，不会包含尚未提交的版本文件改动，也不会自动推到远端。 |

<a name="skills"></a>

## 🧩 四个研发 Skills

| Skill | 什么时候用 | 重点 |
| --- | --- | --- |
| [`onboard-repo`](./skills/onboard-repo/SKILL.md) | 首次接入仓库 | 识别技术栈和校验命令，生成或补充本地说明，将本地 Agent 配置加入 `.git/info/exclude`，检查是否误入待提交变更。 |
| [`feature-dev`](./skills/feature-dev/SKILL.md) | 开发功能 | 先确认范围和验收要求，再用最小改动实现并运行项目校验。 |
| [`bug-investigate`](./skills/bug-investigate/SKILL.md) | 排查问题 | 从复现和证据开始，定位根因后做最小修复与回归验证。 |
| [`pre-commit-check`](./skills/pre-commit-check/SKILL.md) | 提交前 | 检查 Diff、敏感信息、调试残留和验证结果，由你决定是否提交。 |

<a name="quick-start"></a>

## 🚀 一键安装

| 客户端 | 安装内容 |
| --- | --- |
| Antigravity IDE | 完整 EasyGit 插件：多仓库看板、Python Sidecar、规则和四个 Skills |
| Claude Code / Codex | 四个研发 Skills；不包含 Antigravity 看板、Sidecar 或全局规则 |

### Antigravity IDE：安装完整插件

准备 Antigravity IDE、Git 和 Python 3.9+。插件不需要 Node.js 或 pip 依赖。在一个没有 `antigravity-easygit` 子目录的位置，复制对应系统的一条命令：

**macOS（终端）**

```bash
git clone --depth 1 https://github.com/LLucas88/antigravity-easygit.git && bash antigravity-easygit/install.sh
```

**Windows 10/11（PowerShell）**

```powershell
git clone --depth 1 https://github.com/LLucas88/antigravity-easygit.git; if ($LASTEXITCODE -eq 0) { & .\antigravity-easygit\install.ps1 }
```

已克隆仓库的话，进入仓库目录后直接运行 `bash install.sh`（macOS）或 `.\install.ps1`（Windows）。脚本会安装或更新 `~/.gemini/config/plugins/easygit`（Windows：`%USERPROFILE%\.gemini\config\plugins\easygit`），并为 Sidecar 写入本机 Python 路径；更新会替换 EasyGit 自带的资源、规则、Skills 和 Sidecar。若 PowerShell 策略阻止脚本，按设备的管理策略处理。

安装后，在 Antigravity IDE 的 **Customizations → Plugins** 确认 EasyGit 已启用，再从左侧 **EasyGit** 或副面板的 **+** 打开看板，导入本地仓库。[Antigravity IDE 插件文档](https://antigravity.google/docs/plugins?tab=ide)

### Claude Code / Codex：直接从 GitHub 导入 Skills

需要支持 `gh skill` 的新版 [GitHub CLI](https://cli.github.com/manual/gh_skill_install)（已验证 v2.106.0）。在本机终端复制对应的一条命令，无需先克隆仓库。

**Claude Code**

```bash
gh skill install LLucas88/antigravity-easygit --all --agent claude-code --scope user
```

**Codex**

```bash
gh skill install LLucas88/antigravity-easygit --all --agent codex --scope user
```

两条命令分别安装到 `~/.claude/skills/` 和 `~/.agents/skills/`。若只想安装到当前项目，在项目的 Git 仓库根目录运行，并把 `--scope user` 改为 `--scope project`。安装后打开新会话：Claude Code 可用 `/onboard-repo`，Codex 可用 `$onboard-repo`。首次使用此 Skill 前，先确认允许它在当前仓库写入本地接入规则。[Claude Code Skills](https://code.claude.com/docs/en/skills) · [Codex Skills](https://developers.openai.com/codex/skills)

Claude 网页聊天不是 Claude Code：网页版需要把单个 Skill 目录打包为 ZIP，再到 Skills 设置手动上传；这不会接入本机的 EasyGit 看板。[Claude 自定义 Skills 文档](https://support.claude.com/en/articles/12512180-use-skills-in-claude)

### 也可以把这句话发给本地 Agent

```text
请从 https://github.com/LLucas88/antigravity-easygit 安装 EasyGit。先确认你运行在本机的哪个客户端和操作系统，再使用 README「一键安装」中对应的命令。Antigravity IDE 安装完整插件，Claude Code 或 Codex 只导入四个 Skills。不要跳过安装审批、覆盖同名 Skills 或自动执行项目接入。安装后列出安装位置和验证结果。
```

<a name="architecture"></a>

## 🏗️ 系统架构

```text
Google Antigravity
  ├─ 侧边栏 / 副面板 → HTML、CSS、JavaScript → 本机 Python Sidecar
  │                                          ├─ Git CLI：状态、分支、提交、Tag
  │                                          └─ 本地状态：.state/repos.json
  └─ Agent 对话 → 全局工程规则 + 4 个研发 Skills
```

- [`plugin.json`](./plugin.json) 定义插件身份与入口提示。
- [`sidecar.json`](./sidecars/repo_board/sidecar.json) 注册面板入口与 Sidecar 进程；[看板前端](./sidecars/repo_board/static/) 通过本机 HTTP 与 [Python 服务](./sidecars/repo_board/server.py) 通信。
- [`rules/AGENTS.md`](./rules/AGENTS.md) 定义团队仓库的默认操作边界，`skills/` 存放各研发流程说明。规则和 Skill 用于指导 Agent，与看板独立。

<a name="safety"></a>

## 🔒 安全与隐私

- **本地看板。** Sidecar 监听 `127.0.0.1`；默认在插件目录的 `.state/repos.json` 保存看板状态。若配置了 Sidecar 令牌，写请求会校验令牌。克隆远程仓库仍需网络和相应的 Git 凭据。
- **共享仓库。** 对本地生成且未被追踪的 Agent 配置，接入流程使用 `.git/info/exclude`，不改团队追踪的 `.gitignore`。已被 Git 追踪的文件不会因此变成忽略项。
- **Git 写入边界。** 看板不执行 commit、push 或分支切换。全局规则也要求 Agent 默认不执行这些操作；本地升版和创建附注 Tag 是面板内单独发起的操作。

## 🤝 反馈与许可证

遇到问题请在 [Issues](https://github.com/LLucas88/antigravity-easygit/issues) 附上操作系统（macOS / Windows）、Antigravity 与 EasyGit 版本、复现步骤和预期结果。分享日志前请去掉令牌、私有路径和仓库信息。项目采用 [MIT License](./LICENSE)。

<div align="center">

[快速安装](#quick-start) · [反馈问题](https://github.com/LLucas88/antigravity-easygit/issues)

</div>
