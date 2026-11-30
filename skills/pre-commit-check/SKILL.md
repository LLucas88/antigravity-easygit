---
name: pre-commit-check
description: >-
  Use this skill before the user commits code or opens a pull request to audit git status,
  diffs, secret leaks, local Antigravity config isolation, and repo lint/typecheck/test checks.
---

# 提交前自检技能（pre-commit-check）

在用户执行提交或发起 PR 前，全面审计代码改动、团队仓库隔离状态、敏感信息风险与本地自动化校验结果。

## 执行步骤

### 1. Git 卫生与团队仓库防污染检查

运行只读 Git 状态命令：
- `git status --short`
- `git diff --stat`
- `git diff --cached --stat`

重点核查：
1. 是否存在未忽略的本地 Antigravity 配置文件（`AGENTS.md`、`GEMINI.md`、`.agents/` 出现在未追踪或已修改列表，除非用户明确要提交）；
2. 是否误修改了受 Git 追踪的 `.gitignore`；
3. 是否存在临时文件、编辑器交换文件、构建产物或意外引入的无关大文件。

### 2. 敏感信息与调试残留扫描

逐块审阅未暂存与已暂存 Diff（`git diff` / `git diff --cached`）：
1. **敏感凭据**：排查硬编码 API Key、Token、密码、私钥、内网/生产连接串，或意外暂存的 `.env` 真实文件。
2. **调试残留**：排查遗留的调试代码或临时注释，如 `console.log`、`debugger`、`print(`、`pdb`、`TODO/FIXME` 临时标记等。

### 3. Diff 最小化与质量复核

确认本次改动符合标准严谨原则：
1. 改动范围严格聚焦当前任务，无无关格式化污染或顺手重构；
2. 新增/修改逻辑的空值、异常与边界条件处理合理；
3. 代码命名、注释与仓库原有风格一致。

### 4. 执行本地校验

依据仓库规则（`AGENTS.md` / `.agents/rules/local.md`）或自动探测的脚本运行：
- Lint 检查；
- Typecheck 类型检查；
- 相关单元测试 / 集成测试。

如实记录每项检查的命令与结果；若有无法在本地运行的检查项，明确标明原因。

### 5. 输出结构化放行结论

按以下分级向用户输出审计报告：
- **阻塞项（Must Fix）**：必须处理后才能提交的问题（如测试失败、疑似密钥泄露、未隔离的本地配置污染）；
- **建议关注（Should Check）**：潜在边界风险、调试日志或可进一步确认的细节；
- **已通过项（Passed）**：确认通过的卫生项与验证命令清单；
- **结论与可选建议**：明确给出「建议可提交」或「请先修复阻塞项」，并可附一条贴合该仓库风格的参考 Commit Message。
- **严禁越权**：绝不擅自执行 `git commit` 或 `git push`。
