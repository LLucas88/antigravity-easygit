<div align="center">

<img src="./assets/icon.svg" width="88" alt="EasyGit">

# EasyGit for Antigravity

**A local Git dashboard and development toolkit for Google Antigravity on macOS and Windows**

*Find the right repository and branch, start a conversation with context, and keep local Agent rules out of shared commits.*

[![macOS](https://img.shields.io/badge/macOS-supported-363A43?logo=apple)](#quick-start)
[![Windows](https://img.shields.io/badge/Windows-supported-0078D6?logo=windows)](#quick-start)
[![Python 3.9+](https://img.shields.io/badge/Python-3.9%2B-3776AB?logo=python)](#quick-start)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

[简体中文](./README.md) · **English**

[Screenshots](#screenshots) · [Features](#features) · [Skills](#skills) · [Install](#quick-start) · [Architecture](#architecture) · [Safety](#safety)

</div>

---

<a name="screenshots"></a>

## Screenshots

*Screenshots from Antigravity on macOS. Local paths and private workspace details are masked.*

**Repository board: import, search, and repository status**

![Repository board: import, search, and repository status](./assets/screenshots/repository-board.png)

**Branches and activity: commit history and the change heatmap**

![Branches and activity: commit history and the change heatmap](./assets/screenshots/branches-and-activity.png)

**Version management: local version bumps, tags, and changelog**

![Version management: local version bumps, tags, and changelog](./assets/screenshots/versions-tags-changelog.png)

## Why EasyGit?

When you work across several Git repositories, you need to know which project is open, where its changes live, and which project rules apply. EasyGit puts repository state in Antigravity's sidebar and auxiliary pane, and provides four Skills for onboarding, implementation, debugging, and pre-commit review.

<a name="features"></a>

## Core features

| Feature | What you can do | What to know |
| --- | --- | --- |
| **Repository board** | Pick a repository or parent folder, scan common development directories, or clone a remote Git URL. EasyGit can recognize the current workspace, including repositories referenced by its `AGENTS.md`. | Removing an entry from the board does not delete repository files. |
| **Branches and commits** | Browse local and remote-tracking branches, inspect commit history, and start a conversation from a branch row in a linked Antigravity project. If it is not linked, EasyGit can copy the path and show how to add it. | Remote-tracking branches reflect local Git state. Starting a conversation does not check out a branch. |
| **Change heatmap** | See committed activity and uncommitted working-tree changes, including daily file counts, insertions, deletions, and active days. On wide screens, the views sit side by side. | Activity is a record of changes, not a measure of code quality. |
| **Local versions and tags** | Read versions from `package.json`, `plugin.json`, `pyproject.toml`, `Cargo.toml`, `pubspec.yaml`, `VERSION`, and SemVer Git tags. Bump a selected manifest or create a local annotated tag as a separate action. | A bump does not commit. A tag points to the current `HEAD`, excludes uncommitted changes, and is not pushed automatically. |

<a name="skills"></a>

## Four development Skills

| Skill | When to use it | What it does |
| --- | --- | --- |
| [`onboard-repo`](./skills/onboard-repo/SKILL.md) | First time in a repository | Identify the stack and validation commands, prepare local guidance, and check that local Agent configuration stays out of shared changes. |
| [`feature-dev`](./skills/feature-dev/SKILL.md) | Building a feature | Agree on scope and acceptance criteria, make a focused change, and run the project's checks. |
| [`bug-investigate`](./skills/bug-investigate/SKILL.md) | Tracking down a bug | Reproduce the issue, gather evidence, find the cause, and validate a targeted fix. |
| [`pre-commit-check`](./skills/pre-commit-check/SKILL.md) | Before committing | Review the diff, sensitive material, debug leftovers, and validation results. You decide whether to commit. |

<a name="quick-start"></a>

## One-command install

| Client | What you get |
| --- | --- |
| Antigravity IDE | The full EasyGit plugin: multi-repository board, Python sidecar, rules, and four skills |
| Claude Code / Codex | Four development skills, without the Antigravity board, sidecar, or global rules |

### Antigravity IDE: install the full plugin

You need Antigravity IDE, Git, and Python 3.9+. No Node.js or pip packages are required. Run the command for your OS from a directory that does not already contain an `antigravity-easygit` folder.

**macOS (Terminal)**

```bash
git clone --depth 1 https://github.com/LLucas88/antigravity-easygit.git && bash antigravity-easygit/install.sh
```

**Windows 10/11 (PowerShell)**

```powershell
git clone --depth 1 https://github.com/LLucas88/antigravity-easygit.git; if ($LASTEXITCODE -eq 0) { & .\antigravity-easygit\install.ps1 }
```

If you already cloned the repo, run `bash install.sh` (macOS) or `.\install.ps1` (Windows) from its root. The script installs or updates EasyGit under `~/.gemini/config/plugins/easygit` (Windows: `%USERPROFILE%\.gemini\config\plugins\easygit`) and configures the sidecar to use your local Python. An update replaces EasyGit's bundled assets, rules, skills, and sidecar. If PowerShell blocks the script, follow your device's policy.

In Antigravity IDE, confirm EasyGit is enabled under **Customizations → Plugins**. Open the board from **EasyGit** in the sidebar or **+** in the auxiliary pane, then import a local repository. [Antigravity IDE plugin docs](https://antigravity.google/docs/plugins?tab=ide)

### Claude Code / Codex: import skills straight from GitHub

Use a recent version of the [GitHub CLI](https://cli.github.com/manual/gh_skill_install) that supports `gh skill` (verified with v2.106.0). Run the matching command in a local terminal. No clone is needed.

**Claude Code**

```bash
gh skill install LLucas88/antigravity-easygit --all --agent claude-code --scope user
```

**Codex**

```bash
gh skill install LLucas88/antigravity-easygit --all --agent codex --scope user
```

The commands install to `~/.claude/skills/` and `~/.agents/skills/`, respectively. To install for one project instead, run the command from that Git repository's root and replace `--scope user` with `--scope project`. Start a new session after installing. Try `/onboard-repo` in Claude Code or `$onboard-repo` in Codex when you want to let the skill write local onboarding rules for the current repository. [Claude Code skills](https://code.claude.com/docs/en/skills) · [Codex skills](https://developers.openai.com/codex/skills)

Claude web chat is not Claude Code. To try a skill there, ZIP its individual folder and upload it manually in Skills settings. This does not connect the web app to the local EasyGit board. [Claude custom skills docs](https://support.claude.com/en/articles/12512180-use-skills-in-claude)

### Or paste this into your local agent

```text
Install EasyGit from https://github.com/LLucas88/antigravity-easygit. Identify the local client and OS first, then use the matching command under One-command install. Install the full plugin for Antigravity IDE or import the four skills for Claude Code or Codex. Do not bypass approvals, overwrite same-named skills, or run repository onboarding automatically. Report the install location and what you verified.
```

<a name="architecture"></a>

## Architecture

```text
Google Antigravity
  ├─ Sidebar / auxiliary pane → HTML, CSS, JavaScript → local Python sidecar
  │                                                     ├─ Git CLI
  │                                                     └─ .state/repos.json
  └─ Agent conversations → global engineering rules + four development Skills
```

- [`plugin.json`](./plugin.json) defines the plugin identity and suggested prompts.
- [`sidecar.json`](./sidecars/repo_board/sidecar.json) registers the views and starts the sidecar. The [web UI](./sidecars/repo_board/static/) talks to the [Python service](./sidecars/repo_board/server.py) over local HTTP.
- [`rules/AGENTS.md`](./rules/AGENTS.md) sets the default rules for development in shared repositories. The Skills guide the agent independently of the dashboard.

<a name="safety"></a>

## Safety and privacy

- **Local service.** The sidecar listens on `127.0.0.1` and normally stores dashboard state in `.state/repos.json` under the plugin directory. Write requests are authenticated when a sidecar token is configured. Cloning a remote repository still requires network access and the appropriate Git credentials.
- **Keep local rules local.** Onboarding uses `.git/info/exclude` for generated, untracked Agent configuration without changing the shared `.gitignore`. This does not untrack files already in Git.
- **Git writes.** The dashboard does not commit, push, or switch branches. Agent guidance also disallows these operations by default. Version changes and local annotated tags are separate dashboard actions.

## Feedback and license

When opening an [issue](https://github.com/LLucas88/antigravity-easygit/issues), include your OS (macOS / Windows), Antigravity, and EasyGit versions, reproduction steps, and the expected result. Remove tokens, private paths, and repository details from shared logs. [MIT License](./LICENSE).

<div align="center">

[Quick start](#quick-start) · [Report an issue](https://github.com/LLucas88/antigravity-easygit/issues)

</div>
