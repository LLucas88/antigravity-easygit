# EasyGit for Antigravity

**EasyGit** 是一个面向多独立 Git 仓库（含团队/公司协作仓库）的纯本地 **Google Antigravity** 插件：将**全局工程规范与团队防污染规则**、**4 个全流程研发 Skill** 与**侧边栏 / 副面板可视化看板（Sidecar UI）**打包在一起，零第三方运行时依赖，支持 **macOS 与 Windows**，开箱即用。

## 核心能力

### 1. EasyGit 侧边栏与副面板看板
- **一键导入 Git 仓库**：置顶导入卡片支持系统原生目录选择弹窗（macOS Finder / Windows 文件夹选择器，支持单仓、锚点目录或父目录）、一键扫描本机常见开发目录批量导入，或粘贴本地路径 / 远程 Git URL 克隆并纳管。
- **自动感知当前工作区**：自动记录 Antigravity 打开的项目仓库，支持读取锚点工作区（如根目录 `AGENTS.md` 指向的真实仓库，兼容 POSIX 与 Windows 盘符路径）。
- **多生态版本号识别与安全升版**：自动识别 `package.json`、`plugin.json`、`pyproject.toml`、`Cargo.toml`、`pubspec.yaml`、`VERSION` 及 Git SemVer Tag；支持 `Patch` / `Minor` / `Major` / 自定义 SemVer 本地修改与创建本地 annotated Tag（**严禁自动 `git commit` 或 `git push`**）。
- **Git 分支概览与一键新建对话**：同时列出本地与远程跟踪分支（过滤 `*/HEAD`），支持按分支查看提交记录；每行提供 **`新建对话`** 按钮（已绑定 Antigravity 左侧项目直接在该项目下创建对话，未绑定则自动复制路径引导添加）。
- **双栏改动热力图**：宽屏自适应左右双栏布局，按分支统计每日已提交文件变更与工作区未提交文件修改，展示代码行增删（`+ins / -del`）、活跃/连续天数与单日明细。

### 2. 全局规范与 4 个研发流程 Skill
- **全局规范（`rules/AGENTS.md`）**：
  - 严格 Git 边界：默认只改代码与跑本地校验，不自动 commit/push/切分支，严禁破坏性操作。
  - 团队仓库防污染：本地生成的 `AGENTS.md` / `.agents/` 写入 `.git/info/exclude` 本地忽略，严禁改动受追踪的 `.gitignore`。
  - 敏感信息保护与标准严谨验收：复杂任务方案先行、最小 Diff、实测汇报。
- **4 个工作流 Skill**：
  1. `onboard-repo`：通用技术栈探测、生成精炼仓库规则、幂等配置 `.git/info/exclude` 隔离并验证 `git status` 干净。
  2. `feature-dev`：需求澄清 → 只读调研 → 方案先行 → 最小 Diff 实现 → 本地验证。
  3. `bug-investigate`：现象收集 → 复现与证据采集 → 假设证伪定位根因 → 最小修复与回归验证。
  4. `pre-commit-check`：提交前核查 Git 卫生、敏感信息、调试残留、Diff 质量与本地校验。

## 环境要求

- **macOS** 或 **Windows 10/11**（目录选择器与剪贴板分别适配 macOS `osascript`/`pbcopy` 与 Windows PowerShell `FolderBrowserDialog`/`Set-Clipboard`）
- **Python 3.9+**（仅使用 Python 标准库，无需 `pip` 或 `Node.js`）
- **Git** 与 **Google Antigravity**

## 快速安装

### macOS / Linux

```bash
git clone https://github.com/LLucas88/antigravity-easygit.git
cd antigravity-easygit
chmod +x install.sh
./install.sh
```

### Windows (PowerShell)

```powershell
git clone https://github.com/LLucas88/antigravity-easygit.git
cd antigravity-easygit
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

安装脚本会自动把插件安装到 `~/.gemini/config/plugins/easygit`（Windows 为 `%USERPROFILE%\.gemini\config\plugins\easygit`），并将 `sidecar.json` 中的 Python 路径与入口脚本配置为本机绝对路径。安装后可在 Antigravity 左侧 **EasyGit** 入口直接打开面板。

## 安全与隐私边界

- 看板本地状态保存在插件目录 `.state/repos.json`（已被 `.gitignore` 忽略）。
- 所有 Git 写操作严格限制在本地版本文件修改与本地 annotated Tag 创建，**绝不执行 `git commit`、`git push`、`git checkout` 或任何破坏性清理命令**。
- 所有 `POST` 本地接口均校验 Antigravity 注入的 `X-Sidecar-Token`。

## License

[MIT](./LICENSE)
