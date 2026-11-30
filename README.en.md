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

[Screenshots](#screenshots) · [Features](#features) · [Skills](#skills) · [Quick start](#quick-start) · [Architecture](#architecture) · [Safety](#safety)

</div>

---

![EasyGit for Antigravity project banner](./docs/images/easygit-banner.png)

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

## Quick start

### Install in Antigravity with one Gemini prompt

Open **Agent chat in Antigravity IDE**, select Gemini, then copy and send the prompt below. Use a session that can run commands on your machine and approve any installation prompts as needed.

```text
Install the full EasyGit plugin in Antigravity IDE on this computer, including its Git board, Python sidecar, rules, and skills. Source: https://github.com/LLucas88/antigravity-easygit.git

1. Check the local OS, Git, and Python 3.9+. Clone the repo into a fresh temporary directory without changing my current project.
2. Review the repository's installer. From the cloned directory, run bash install.sh on macOS or .\install.ps1 in PowerShell on Windows 10/11. Follow normal permission controls. Stop and tell me if approval is needed, a dependency is missing, or an existing EasyGit installation would be overwritten.
3. Verify the plugin files are in Antigravity's user plugin directory and that the configured Python and server.py paths both exist. Tell me how to confirm EasyGit is enabled under Customizations → Plugins and open the board from the sidebar. If you cannot verify the IDE, distinguish “files installed” from “plugin loaded.” Do not run onboard-repo automatically.
```

### Manual installation

You need **macOS or Windows 10/11, Google Antigravity, Git, and Python 3.9+**. The sidecar uses Python's standard library. No Node.js or pip packages are required.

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

1. In **Customizations → Plugins**, confirm EasyGit is enabled.
2. Open **EasyGit** from the sidebar or the auxiliary pane's **+** menu, then import a local repository.
3. Run `onboard-repo` in a repository conversation and review the local instructions and excludes.

The script installs the plugin under `~/.gemini/config/plugins/easygit` (or `%USERPROFILE%\.gemini\config\plugins\easygit` on Windows) and configures the sidecar to use the local Python executable and script path.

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
