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

[界面截图](#screenshots) · [核心功能](#features) · [研发 Skills](#skills) · [快速开始](#quick-start) · [系统架构](#architecture) · [安全边界](#safety)

</div>

---

![EasyGit for Antigravity 项目封面](./docs/images/easygit-banner.png)

<a name="screenshots"></a>

## 界面截图

*新版 EasyGit v1.3.0 界面实机渲染截图（采用隔离示例仓库数据）。*

**多仓库看板：折叠式「导入 / 扫描」抽屉（本机 / GitHub / URL）与双列概览**

![多仓库看板：折叠式导入抽屉与状态概览](./assets/screenshots/repository-board.png)

**分支与热力图：分支筛选、短 SHA 复制与热力图悬停即时预览**

![分支与热力图：分支筛选与热力图悬停预览](./assets/screenshots/branches-and-activity.png)

**版本 · Tag · 日志：本地升版、附注 Tag 与变更日志**

![版本管理：本地升版、Tag 与变更日志](./assets/screenshots/versions-tags-changelog.png)

## 🎯 为什么用 EasyGit？

同时维护多个独立仓库时，开发前先得确认三件事：**当前是哪个项目、改动在哪条分支、这个仓库有哪些约定。** EasyGit 把仓库状态放进 Antigravity 的侧边栏和副面板，再用四个研发 Skill 把接入项目、实现需求、排查问题和提交前检查串起来。

<a name="features"></a>

## ✨ 核心功能

| 能力 | 怎么用 | 使用边界 |
| --- | --- | --- |
| **多仓库管理** | 点击右上角「导入 / 扫描」展开抽屉，支持 **本机扫描**（常用开发目录与文件夹选择）、**GitHub 扫描**（优先复用本机 `gh` 登录态，也支持用户名/组织公开扫描或临时 Token）以及 **路径 / URL** 快速导入或克隆。看板也能识别当前工作区及其 `AGENTS.md` 指向的仓库，并自动匹配 GitHub 仓库在本机的克隆/纳管状态。 | 从看板移除只取消纳管，不会删除仓库文件；临时 Token 仅用于单次请求，不会落盘保存。 |
| **分支与提交记录** | 在「分支与热力图」中按关键字和本地/远程筛选分支、一键复制短 SHA 与仓库路径；在已绑定的 Antigravity 项目下，从分支行发起新对话。未绑定时，面板可复制路径并提示添加项目。 | 看板显示的是本机已知的远程跟踪分支；发起对话不切换 Git 分支。 |
| **改动热力图** | 紧接分支列表下方展示提交历史与未提交工作区修改，鼠标悬停单个格子即可即时预览日期、改动次数与增删行，点击格子可查看当日明细；宽屏支持并排查看 KPI 洞察。 | 热力图显示变更量，不用于衡量代码质量。 |
| **本地版本与 Tag** | 在「版本 · Tag · 日志」页读取 `package.json`、`plugin.json`、`pyproject.toml`、`Cargo.toml`、`pubspec.yaml`、`VERSION` 和 Git SemVer Tag。可按 Patch、Minor、Major 或自定义版本更新所选清单、创建本地附注 Tag，并浏览或复制 Markdown 变更日志。 | 升版不自动提交。Tag 指向当前 `HEAD`，不会包含尚未提交的版本文件改动，也不会自动推到远端。 |

<a name="skills"></a>

## 🧩 四个研发 Skills

| Skill | 什么时候用 | 重点 |
| --- | --- | --- |
| [`onboard-repo`](./skills/onboard-repo/SKILL.md) | 首次接入仓库 | 识别技术栈和校验命令，生成或补充本地说明，将本地 Agent 配置加入 `.git/info/exclude`，检查是否误入待提交变更。 |
| [`feature-dev`](./skills/feature-dev/SKILL.md) | 开发功能 | 先确认范围和验收要求，再用最小改动实现并运行项目校验。 |
| [`bug-investigate`](./skills/bug-investigate/SKILL.md) | 排查问题 | 从复现和证据开始，定位根因后做最小修复与回归验证。 |
| [`pre-commit-check`](./skills/pre-commit-check/SKILL.md) | 提交前 | 检查 Diff、敏感信息、调试残留和验证结果，由你决定是否提交。 |

<a name="quick-start"></a>

## 🚀 快速开始

### 用 Gemini 一键导入到 Antigravity

在 **Antigravity IDE 的 Agent 聊天**中选 Gemini，复制并发送下面的提示词。使用能运行本机命令的会话，出现权限提示时按需批准。

```text
请在这台电脑的 Antigravity IDE 中安装完整的 EasyGit 插件（含 Git 看板、Python Sidecar、规则和 Skills）。源码：https://github.com/LLucas88/antigravity-easygit.git

1. 检查本机系统、Git 和 Python 3.9+。把仓库克隆到新的临时目录，不要改动当前项目。
2. 检查仓库的安装脚本。macOS 在源码目录运行 bash install.sh；Windows 10/11 在 PowerShell 运行 .\install.ps1。按正常权限流程执行，若需要审批、缺少依赖或会覆盖已有 EasyGit 安装，先告诉我。
3. 核对 EasyGit 已写入 Antigravity 的用户插件目录，并确认 Sidecar 使用的 Python 和 server.py 路径都存在。告诉我如何在 Customizations → Plugins 确认启用、从侧栏打开看板。若无法验证 IDE 界面，请区分“文件已安装”和“插件已加载”。不要自动运行 onboard-repo。
```

### 手动安装

准备 **macOS 或 Windows 10/11、Google Antigravity、Git 和 Python 3.9+**。插件 Sidecar 使用 Python 标准库，无需安装 Node.js 或 pip 依赖。

**macOS / Linux**

```bash
git clone https://github.com/LLucas88/antigravity-easygit.git
cd antigravity-easygit
bash install.sh
```

**Windows (PowerShell)**

```powershell
git clone https://github.com/LLucas88/antigravity-easygit.git
cd antigravity-easygit
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

1. 在 Antigravity 的 **Customizations → Plugins** 确认 EasyGit 已启用。
2. 从左侧 **EasyGit** 入口或副面板的 **+** 菜单打开看板，导入一个本地仓库。
3. 在仓库对话里运行 `onboard-repo`，检查生成的项目说明与本地忽略项。

安装脚本将插件复制到 `~/.gemini/config/plugins/easygit`（Windows 为 `%USERPROFILE%\.gemini\config\plugins\easygit`），并将 Sidecar 的启动命令和脚本路径改为本机位置。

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
