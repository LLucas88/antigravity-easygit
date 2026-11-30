---
name: onboard-repo
description: >-
  Use this skill when the user wants to onboard, initialize, or refresh a local Git
  repository for Antigravity development by detecting its tech stack and commands,
  writing concise repo-specific rules, and isolating local configs via .git/info/exclude.
---

# 项目接入技能（onboard-repo）

在不污染团队 Git 历史的前提下，为当前本地 Git 仓库生成精炼、可执行的 Antigravity 专属规则文件，并完成本地忽略隔离与验证。

## 执行步骤

### 1. 确认 Git 仓库与既有配置（只读检查）

1. 在工作区根目录执行以下命令确认 Git 环境（兼容 worktree 与 submodule）：
   - `git rev-parse --show-toplevel`
   - `git rev-parse --git-path info/exclude`
2. 检查以下路径是否存在及是否已被 Git 追踪：
   - `AGENTS.md`、`GEMINI.md`、`.agents/`
   - 使用 `git ls-files --error-unmatch <path>` 判断是否受 Git 追踪。
3. **关键防污染分支判定**：
   - 若 `<repo-root>/AGENTS.md` **未被 Git 追踪**（不存在或未纳入版本控制）：目标写入路径为 `<repo-root>/AGENTS.md`，且需要将其加入本地 `info/exclude`。
   - 若 `<repo-root>/AGENTS.md` **已被团队 Git 追踪入库**：**绝不覆盖**，也**绝不写入** `info/exclude`；改为生成或更新 `<repo-root>/.agents/rules/local.md`，并仅将 `/.agents/` 加入本地 `info/exclude`（避免破坏团队已有文件或产生 Git diff）。

### 2. 通用技术栈与命令自动探测（只读）

按仓库实际情况扫描常见配置文件（仅读取存在的文件，不读取 `.env` 等真实密钥文件）：

- **JS / TS / Node**：`package.json`、lockfile（`pnpm-lock.yaml` / `yarn.lock` / `package-lock.json` / `bun.lockb`）、`tsconfig.json`、框架配置（Next/Vite/Nuxt 等）
- **Python**：`pyproject.toml`、`requirements*.txt`、`uv.lock`、`poetry.lock`、`pytest.ini`
- **Go / Rust / Java / 其他**：`go.mod`、`Cargo.toml`、`pom.xml`、`build.gradle*`、`Gemfile`、`composer.json`
- **构建、CI 与规范**：`Makefile`、`justfile`、`Dockerfile`、`docker-compose*.yml`、`.github/workflows/*`、`.gitlab-ci.yml`、`.editorconfig`、lint/formatter 配置、`README.md`、`.env.example`

重点提炼：
1. 语言、核心框架与包管理器；
2. 本地开发启动、构建、Lint、类型检查、单元测试与集成测试的**精确命令**；
3. 核心目录职责划分；
4. 仓库特有的命名/注释/代码风格与提交约定；
5. 不可触碰的敏感目录、自动生成目录或禁忌操作。

### 3. 写入精炼的仓库规则文件

在步骤 1 确定的目标路径（`<repo-root>/AGENTS.md` 或 `<repo-root>/.agents/rules/local.md`）写入配置，**总大小严格控制在 6 KB 以内**：

- **只写本仓库独有事实**：项目概览与技术栈、核心目录索引、精确的验证命令清单（含包管理器）、仓库特有编码/测试约定、敏感路径与禁忌事项、生成/更新日期。
- **不重复全局规范**：勿复制已由 `local-dev-kit` 全局规则覆盖的通用 Git 红线与基础协作要求。
- **不写死易过时细节**：避免罗列全量文件树或逐函数说明。

### 4. 幂等更新 `.git/info/exclude`

1. 使用步骤 1 获取的 `exclude_path`（即 `git rev-parse --git-path info/exclude` 的输出，若父目录 `info/` 不存在则先确保存在）。
2. **严禁修改受追踪的 `.gitignore`**。
3. 在 `exclude_path` 中以幂等方式维护独立区块（如已存在则检查补全缺失条目，避免重复追加）：

```gitignore
# Antigravity local config (managed by onboard-repo)
/AGENTS.md
/.agents/
```

（若 `AGENTS.md` 已被团队 Git 追踪，则区块中仅保留 `/.agents/`，不要写入 `/AGENTS.md`。）

### 5. 校验 Git 干净度并汇报

1. 运行 `git status --short` 验证本次生成的本地规则文件/目录**不会**出现在未追踪或已修改列表中。
2. 如仓库在接入前已有其他未提交改动，如实区分说明。
3. 向用户简明汇报：
   - 识别出的技术栈与包管理器；
   - 确认的构建 / Lint / Typecheck / 测试命令；
   - 生成的本地规则文件路径及当前字节数；
   - `.git/info/exclude` 隔离路径与 `git status --short` 校验结果。
