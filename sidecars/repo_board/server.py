#!/usr/bin/env python3
"""Local Dev Kit sidecar HTTP server for multi-repo version tracking and safe local releases."""

import argparse
import hmac
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, List, Optional, Tuple
import urllib.error
import urllib.request
from urllib.parse import parse_qs, unquote, urlparse

BIND_HOST = "127.0.0.1"
MAX_JSON_BODY_BYTES = 64 * 1024
GIT_TIMEOUT_SECONDS = 4

PLUGIN_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
DEFAULT_STATE_FILE = os.path.join(PLUGIN_ROOT, ".state", "repos.json")
DEFAULT_SEED_DIR = os.path.expanduser("~/.gemini/antigravity/scratch")

SEMVER_RE = re.compile(
    r"^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$"
)
SEMVER_CORE_RE = re.compile(r"^v?(\d+)\.(\d+)\.(\d+)")
TAG_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$")
GIT_URL_RE = re.compile(r"^(?:https?://|ssh://|git@)[A-Za-z0-9._:/@~+-]+$")
REPO_FOLDER_RE = re.compile(r"^[A-Za-z0-9._-]+$")
GITHUB_OWNER_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$")
GITHUB_TIMEOUT_SECONDS = 12

SKIP_SCAN_DIRS = {
    ".git",
    "node_modules",
    "venv",
    ".venv",
    "target",
    "dist",
    "build",
    "Library",
    ".Trash",
    "__pycache__",
    ".next",
    ".nuxt",
    ".cache",
}

STATIC_FILES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/app.css": ("app.css", "text/css; charset=utf-8"),
    "/app.js": ("app.js", "application/javascript; charset=utf-8"),
}

STATE_LOCK = threading.Lock()


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def get_state_file() -> str:
    return os.environ.get("LOCAL_DEV_KIT_STATE_FILE") or DEFAULT_STATE_FILE


def _subprocess_kwargs() -> Dict[str, Any]:
    if sys.platform == "win32":
        return {"creationflags": getattr(subprocess, "CREATE_NO_WINDOW", 0)}
    return {}


def run_git(repo_dir: str, args: List[str], timeout: int = GIT_TIMEOUT_SECONDS) -> Tuple[int, str, str]:
    try:
        proc = subprocess.run(
            ["git", "-C", repo_dir] + args,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            shell=False,
            **_subprocess_kwargs(),
        )
        return proc.returncode, proc.stdout, proc.stderr
    except (subprocess.TimeoutExpired, OSError) as exc:
        return 1, "", str(exc)


def parse_file_uri_path(raw: str) -> str:
    parsed = urlparse(raw)
    path_part = unquote(parsed.path or "")
    if parsed.netloc and parsed.netloc.lower() != "localhost":
        path_part = f"//{parsed.netloc}{path_part}"
    elif re.match(r"^/[A-Za-z]:[\\/]", path_part):
        path_part = path_part[1:]
    return path_part


def decode_dir_path(raw: Optional[str]) -> Optional[str]:
    if not raw or not isinstance(raw, str):
        return None
    text = raw.strip()
    if not text:
        return None
    if text.startswith("file://"):
        text = parse_file_uri_path(text)
    text = os.path.expanduser(text)
    if not text:
        return None
    real = os.path.realpath(text)
    if not os.path.isdir(real):
        return None
    return real


def normalize_workspace_path(raw: Optional[str]) -> Optional[str]:
    real = decode_dir_path(raw)
    if not real:
        return None
    rc, out, _ = run_git(real, ["rev-parse", "--show-toplevel"])
    if rc != 0:
        return None
    top = out.strip()
    if not top:
        return None
    return os.path.realpath(top)


def has_git_commits(repo_path: str) -> bool:
    rc, _, _ = run_git(repo_path, ["rev-parse", "--verify", "HEAD"])
    return rc == 0


def extract_repos_from_anchor_md(dir_path: str) -> List[str]:
    found: List[str] = []
    seen = set()
    for fname in ("AGENTS.md", "GEMINI.md"):
        fpath = os.path.join(dir_path, fname)
        if not os.path.isfile(fpath):
            continue
        try:
            if os.path.getsize(fpath) > 32 * 1024:
                continue
            with open(fpath, "r", encoding="utf-8", errors="ignore") as fh:
                content = fh.read()
        except OSError:
            continue
        for m in re.finditer(r"`((?:/|~/|[A-Za-z]:[\\/])[^`\r\n]+)`", content):
            candidate = m.group(1).strip()
            repo_root = normalize_workspace_path(candidate)
            if repo_root and repo_root not in seen and has_git_commits(repo_root):
                seen.add(repo_root)
                found.append(repo_root)
    return found


def resolve_workspace_repos(raw: Optional[str]) -> List[str]:
    direct = normalize_workspace_path(raw)
    if direct:
        return [direct]
    real_dir = decode_dir_path(raw)
    if not real_dir:
        return []
    anchored = extract_repos_from_anchor_md(real_dir)
    if anchored:
        return anchored
    return scan_git_repos(real_dir, max_depth=2)


HOME_SKIP_ANCHOR_DIRS = {
    "Library",
    "Applications",
    "Downloads",
    "Movies",
    "Music",
    "Pictures",
    "Public",
    "Desktop",
    "Documents",
    "AppData",
    "Contacts",
    "Favorites",
    "Links",
    "OneDrive",
    "Saved Games",
    "Searches",
    "Videos",
    "3D Objects",
}


def sync_discovered_anchors() -> None:
    if os.environ.get("LOCAL_DEV_KIT_STATE_FILE"):
        return
    discovered: List[str] = []
    seen = set()

    if os.path.isdir(DEFAULT_SEED_DIR):
        for rp in scan_git_repos(DEFAULT_SEED_DIR, max_depth=2):
            if rp not in seen:
                seen.add(rp)
                discovered.append(rp)

    home_dir = os.path.realpath(os.path.expanduser("~"))
    if os.path.isdir(home_dir):
        try:
            with os.scandir(home_dir) as it:
                for entry in it:
                    if not entry.is_dir(follow_symlinks=False):
                        continue
                    if entry.name.startswith(".") or entry.name in HOME_SKIP_ANCHOR_DIRS:
                        continue
                    for rp in extract_repos_from_anchor_md(entry.path):
                        if rp not in seen:
                            seen.add(rp)
                            discovered.append(rp)
        except OSError:
            pass

    for rp in discovered:
        upsert_repo_entry(rp, source="auto", allow_if_dismissed=False)


def default_clone_parent() -> str:
    projects_dir = os.path.expanduser("~/Projects")
    if os.path.isdir(projects_dir):
        return os.path.realpath(projects_dir)
    if os.path.isdir(DEFAULT_SEED_DIR):
        return os.path.realpath(DEFAULT_SEED_DIR)
    return os.path.realpath(os.path.expanduser("~"))


def _local_scan_roots(extra_dir: Optional[str] = None) -> List[str]:
    roots = [
        os.path.expanduser("~/Projects"),
        os.path.expanduser("~/Developer"),
        os.path.expanduser("~/Workspace"),
        os.path.expanduser("~/Code"),
        os.path.expanduser("~/Documents"),
        os.path.expanduser("~/Desktop"),
        DEFAULT_SEED_DIR,
    ]
    if extra_dir:
        roots.append(extra_dir)
    unique: List[str] = []
    seen = set()
    for r in roots:
        if not r:
            continue
        expanded = os.path.realpath(os.path.expanduser(r))
        if expanded not in seen and os.path.isdir(expanded):
            seen.add(expanded)
            unique.append(expanded)
    return unique


def discover_local_candidates() -> List[Dict[str, Any]]:
    with STATE_LOCK:
        state = load_state_unlocked()
        existing_paths = {os.path.realpath(e["path"]) for e in state["repos"] if e.get("path")}

    found_paths: List[str] = []
    seen = set()

    for r in _local_scan_roots():
        for rp in scan_git_repos(r, max_depth=3):
            real_rp = os.path.realpath(rp)
            if real_rp not in seen and real_rp not in existing_paths:
                seen.add(real_rp)
                found_paths.append(real_rp)

    home_dir = os.path.realpath(os.path.expanduser("~"))
    if os.path.isdir(home_dir):
        try:
            with os.scandir(home_dir) as it:
                for entry in it:
                    if not entry.is_dir(follow_symlinks=False):
                        continue
                    if entry.name.startswith(".") or entry.name in HOME_SKIP_ANCHOR_DIRS:
                        continue
                    for rp in extract_repos_from_anchor_md(entry.path):
                        real_rp = os.path.realpath(rp)
                        if real_rp not in seen and real_rp not in existing_paths:
                            seen.add(real_rp)
                            found_paths.append(real_rp)
        except OSError:
            pass

    candidates: List[Dict[str, Any]] = []
    for rp in found_paths:
        if len(candidates) >= 50:
            break
        if not has_git_commits(rp):
            continue
        rc_br, out_br, _ = run_git(rp, ["rev-parse", "--abbrev-ref", "HEAD"])
        branch = out_br.strip() if rc_br == 0 and out_br.strip() else "HEAD"
        rc_dt, out_dt, _ = run_git(rp, ["log", "-1", "--format=%cI"])
        last_date = out_dt.strip() if rc_dt == 0 else ""
        ver_info = detect_versions(rp)["primary"]
        candidates.append(
            {
                "path": rp,
                "name": os.path.basename(rp) or rp,
                "branch": branch,
                "version": ver_info.get("version"),
                "versionSource": ver_info.get("source"),
                "lastCommitDate": last_date,
            }
        )

    candidates.sort(key=lambda item: item.get("lastCommitDate") or "", reverse=True)
    return candidates


def find_gh_executable() -> Optional[str]:
    """Locate the GitHub CLI binary across standard PATH and common install locations."""
    found = shutil.which("gh")
    if found:
        return found
    extra_candidates: List[str] = []
    if sys.platform == "win32":
        prog_files = os.environ.get("ProgramFiles") or r"C:\Program Files"
        local_app = os.environ.get("LOCALAPPDATA") or ""
        extra_candidates.append(os.path.join(prog_files, "GitHub CLI", "gh.exe"))
        if local_app:
            extra_candidates.append(os.path.join(local_app, "Programs", "GitHub CLI", "gh.exe"))
    else:
        extra_candidates.extend(
            [
                os.path.expanduser("~/.local/bin/gh"),
                "/opt/homebrew/bin/gh",
                "/usr/local/bin/gh",
            ]
        )
    for path in extra_candidates:
        if path and os.path.isfile(path) and os.access(path, os.X_OK):
            return path
    return None


def extract_github_slug_from_url(url: str) -> Optional[str]:
    """Normalize a GitHub HTTPS/SSH remote URL into lowercase 'owner/repo'."""
    raw = str(url or "").strip()
    if not raw:
        return None
    m_scp = re.match(r"^(?:[^@]+@)?github\.com:([^/\s]+)/([^/\s]+?)(?:\.git)?/?$", raw, re.IGNORECASE)
    if m_scp:
        return f"{m_scp.group(1).lower()}/{m_scp.group(2).lower()}"
    parsed = urlparse(raw)
    host = (parsed.hostname or "").lower()
    if host != "github.com":
        return None
    parts = [p for p in (parsed.path or "").split("/") if p]
    if len(parts) < 2:
        return None
    owner, repo = parts[0], parts[1]
    if repo.endswith(".git"):
        repo = repo[:-4]
    if not owner or not repo:
        return None
    return f"{owner.lower()}/{repo.lower()}"


def _read_repo_github_slugs(repo_path: str) -> List[str]:
    rc, out, _ = run_git(repo_path, ["config", "--get-regexp", r"^remote\..*\.url$"])
    if rc != 0 or not out.strip():
        return []
    origin_slugs: List[str] = []
    other_slugs: List[str] = []
    for line in out.splitlines():
        parts = line.strip().split(None, 1)
        if len(parts) != 2:
            continue
        key, remote_url = parts
        slug = extract_github_slug_from_url(remote_url)
        if not slug:
            continue
        if key.lower() == "remote.origin.url":
            origin_slugs.append(slug)
        else:
            other_slugs.append(slug)
    return origin_slugs + other_slugs


def build_local_github_index(target_dir: Optional[str] = None) -> Tuple[Dict[str, str], Dict[str, str]]:
    """Map normalized 'owner/repo' slugs to managed board paths and local-only cloned paths."""
    with STATE_LOCK:
        state = load_state_unlocked()
        managed_paths = [os.path.realpath(e["path"]) for e in state["repos"] if e.get("path")]
        scan_dirs = list(state.get("scanDirs") or [])

    managed_by_slug: Dict[str, str] = {}
    managed_set = set()
    for rp in managed_paths:
        if not os.path.isdir(rp):
            continue
        managed_set.add(rp)
        for slug in _read_repo_github_slugs(rp):
            managed_by_slug.setdefault(slug, rp)

    roots = _local_scan_roots(target_dir)
    for sd in scan_dirs:
        if sd and os.path.isdir(sd):
            real_sd = os.path.realpath(sd)
            if real_sd not in roots:
                roots.append(real_sd)

    local_by_slug: Dict[str, str] = {}
    seen_local = set()
    for root in roots:
        for rp in scan_git_repos(root, max_depth=3):
            real_rp = os.path.realpath(rp)
            if real_rp in managed_set or real_rp in seen_local:
                continue
            seen_local.add(real_rp)
            for slug in _read_repo_github_slugs(real_rp):
                if slug not in managed_by_slug:
                    local_by_slug.setdefault(slug, real_rp)

    return managed_by_slug, local_by_slug


def _github_api_get(
    api_path: str,
    token: str = "",
    gh_bin: Optional[str] = None,
) -> Tuple[int, Any, str]:
    """Query GitHub REST API via token HTTP, gh CLI, or anonymous HTTP."""
    if gh_bin and not token:
        try:
            proc = subprocess.run(
                [gh_bin, "api", "-H", "Accept: application/vnd.github+json", api_path],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=GITHUB_TIMEOUT_SECONDS,
                shell=False,
                **_subprocess_kwargs(),
            )
        except (subprocess.TimeoutExpired, OSError) as exc:
            return 500, None, f"调用 gh CLI 失败: {exc}"

        if proc.returncode == 0:
            try:
                return 200, json.loads(proc.stdout or "null"), ""
            except json.JSONDecodeError as exc:
                return 500, None, f"解析 gh 返回数据失败: {exc}"

        err_msg = (proc.stderr or proc.stdout or "").strip()
        lower_err = err_msg.lower()
        if "404" in lower_err or "not found" in lower_err:
            return 404, None, "未找到指定的 GitHub 用户或组织"
        if "401" in lower_err or "auth" in lower_err or "login" in lower_err:
            return 401, None, err_msg or "gh 登录态无效或未授权"
        if "rate limit" in lower_err or "403" in lower_err:
            return 403, None, err_msg or "GitHub API 访问受限或超出速率限制"
        return 400, None, err_msg or "gh api 请求失败"

    url = f"https://api.github.com{api_path}"
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "EasyGit-Sidecar/1.2",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=GITHUB_TIMEOUT_SECONDS) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, json.loads(raw or "null"), ""
    except urllib.error.HTTPError as exc:
        raw_err = ""
        try:
            raw_err = exc.read().decode("utf-8", errors="replace")
            err_json = json.loads(raw_err)
            api_msg = str(err_json.get("message") or "").strip()
        except Exception:
            api_msg = raw_err.strip()
        if exc.code == 401:
            return 401, None, "GitHub Token 无效或已过期"
        if exc.code == 404:
            return 404, None, "未找到指定的 GitHub 用户或组织"
        if exc.code in (403, 429):
            rem = exc.headers.get("X-RateLimit-Remaining") if exc.headers else None
            if rem == "0" or "rate limit" in api_msg.lower():
                return exc.code, None, "GitHub API 请求次数已达上限，请配置 Token 或先使用 gh auth login 登录"
            return exc.code, None, api_msg or "GitHub API 拒绝访问（权限不足）"
        return exc.code, None, api_msg or f"GitHub API 错误 ({exc.code})"
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        return 503, None, f"无法连接 GitHub API: {exc}"
    except json.JSONDecodeError as exc:
        return 500, None, f"解析 GitHub API 响应失败: {exc}"


def _normalize_github_repo(
    item: Dict[str, Any],
    managed_by_slug: Dict[str, str],
    local_by_slug: Dict[str, str],
    target_parent: str,
) -> Dict[str, Any]:
    full_name = str(item.get("full_name") or "").strip()
    name = str(item.get("name") or "").strip()
    if not name and "/" in full_name:
        name = full_name.rsplit("/", 1)[-1]
    slug = full_name.lower() if full_name else ""

    if slug and slug in managed_by_slug:
        local_status = "managed"
        local_path: Optional[str] = managed_by_slug[slug]
    elif slug and slug in local_by_slug:
        local_status = "cloned"
        local_path = local_by_slug[slug]
    else:
        local_status = "remote"
        local_path = None

    dest_exists = False
    if local_status == "remote" and target_parent and name:
        dest_exists = os.path.exists(os.path.join(target_parent, name))

    return {
        "name": name,
        "fullName": full_name or name,
        "description": str(item.get("description") or "").strip(),
        "private": bool(item.get("private", False)),
        "fork": bool(item.get("fork", False)),
        "archived": bool(item.get("archived", False)),
        "language": item.get("language") or "",
        "defaultBranch": item.get("default_branch") or "main",
        "pushedAt": item.get("pushed_at") or item.get("updated_at") or "",
        "stars": int(item.get("stargazers_count") or 0),
        "htmlUrl": str(item.get("html_url") or ""),
        "cloneUrl": str(item.get("clone_url") or ""),
        "sshUrl": str(item.get("ssh_url") or ""),
        "localStatus": local_status,
        "localPath": local_path,
        "targetExists": dest_exists,
    }


def scan_github_repos(
    owner: str = "",
    token: str = "",
    target_dir: str = "",
    limit: int = 100,
) -> Dict[str, Any]:
    clean_owner = owner.strip()
    clean_token = token.strip()
    if clean_owner and not GITHUB_OWNER_RE.match(clean_owner):
        raise ValueError("GitHub 用户名或组织名格式不合法")

    clamped_limit = max(1, min(int(limit or 100), 100))
    target_parent = (
        os.path.realpath(os.path.expanduser(target_dir.strip()))
        if target_dir.strip()
        else default_clone_parent()
    )

    gh_bin = find_gh_executable()
    gh_installed = bool(gh_bin)
    gh_authenticated = False
    auth_mode = "none"
    viewer = ""
    active_gh: Optional[str] = None

    if clean_token:
        status, user_data, err = _github_api_get("/user", token=clean_token)
        if status != 200 or not isinstance(user_data, dict):
            raise ValueError(err or "GitHub Token 验证失败")
        viewer = str(user_data.get("login") or "").strip()
        auth_mode = "token"
    elif gh_bin:
        status, user_data, _ = _github_api_get("/user", gh_bin=gh_bin)
        if status == 200 and isinstance(user_data, dict) and user_data.get("login"):
            viewer = str(user_data["login"]).strip()
            auth_mode = "gh"
            gh_authenticated = True
            active_gh = gh_bin

    if auth_mode == "none":
        if not clean_owner:
            return {
                "ok": True,
                "authMode": "none",
                "needsInput": True,
                "ghInstalled": gh_installed,
                "ghAuthenticated": False,
                "viewer": "",
                "owner": "",
                "defaultCloneDir": target_parent,
                "repos": [],
                "hint": "未检测到已登录的 gh CLI，请输入 GitHub 用户名/组织名扫描公开仓库，或填入临时 Token。",
            }
        auth_mode = "public"

    if not clean_owner:
        api_path = (
            f"/user/repos?per_page={clamped_limit}&sort=updated"
            "&affiliation=owner,collaborator,organization_member"
        )
        effective_owner = viewer
    else:
        effective_owner = clean_owner
        st_owner, owner_info, err_owner = _github_api_get(
            f"/users/{clean_owner}",
            token=clean_token,
            gh_bin=active_gh,
        )
        if st_owner != 200 or not isinstance(owner_info, dict):
            raise ValueError(err_owner or f"未找到 GitHub 用户或组织: {clean_owner}")
        owner_type = str(owner_info.get("type") or "")
        if owner_type == "Organization":
            org_type_param = "public" if auth_mode == "public" else "all"
            api_path = f"/orgs/{clean_owner}/repos?per_page={clamped_limit}&sort=updated&type={org_type_param}"
        elif viewer and clean_owner.lower() == viewer.lower():
            api_path = f"/user/repos?per_page={clamped_limit}&sort=updated&affiliation=owner"
        else:
            api_path = f"/users/{clean_owner}/repos?per_page={clamped_limit}&sort=updated&type=owner"

    st_repos, raw_repos, err_repos = _github_api_get(
        api_path,
        token=clean_token,
        gh_bin=active_gh,
    )
    if st_repos != 200 or not isinstance(raw_repos, list):
        raise ValueError(err_repos or "获取 GitHub 仓库列表失败")

    managed_by_slug, local_by_slug = build_local_github_index(target_parent)
    normalized = [
        _normalize_github_repo(item, managed_by_slug, local_by_slug, target_parent)
        for item in raw_repos
        if isinstance(item, dict)
    ]
    normalized.sort(key=lambda r: r.get("pushedAt") or "", reverse=True)

    return {
        "ok": True,
        "authMode": auth_mode,
        "needsInput": False,
        "ghInstalled": gh_installed,
        "ghAuthenticated": gh_authenticated,
        "viewer": viewer,
        "owner": effective_owner,
        "defaultCloneDir": target_parent,
        "repos": normalized,
    }


def call_ls_json(
    path: str,
    payload: Dict[str, Any],
    connect_protocol: bool = True,
    timeout: int = 5,
) -> Tuple[int, Dict[str, Any]]:
    ls_addr = (os.environ.get("ANTIGRAVITY_LS_ADDRESS") or "").strip()
    csrf = (os.environ.get("ANTIGRAVITY_CSRF_TOKEN") or "").strip()
    if not ls_addr or not csrf:
        raise RuntimeError("LS_ENV_UNAVAILABLE")

    headers = {
        "Content-Type": "application/json",
        "x-antigravity-csrf-token": csrf,
        "x-codeium-csrf-token": csrf,
    }
    if connect_protocol:
        headers["Connect-Protocol-Version"] = "1"

    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(f"http://{ls_addr}{path}", data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            parsed = json.loads(raw) if raw.strip() else {}
            return resp.status, parsed if isinstance(parsed, dict) else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="ignore")
        try:
            parsed = json.loads(raw) if raw.strip() else {}
        except Exception:
            parsed = {"error": raw}
        return exc.code, parsed if isinstance(parsed, dict) else {"error": raw}


def find_project_id_for_repo(repo_path: str) -> Optional[str]:
    target_real = os.path.realpath(repo_path)
    st_conv, conv_res = call_ls_json(
        "/product.v1.ConversationService/ListConversations",
        {"pageSize": 100, "includeArchived": True},
        connect_protocol=True,
    )
    if st_conv != 200:
        return None

    conv_to_proj: Dict[str, str] = {}
    for c in conv_res.get("conversations") or []:
        if not isinstance(c, dict):
            continue
        cid = c.get("id")
        meta = c.get("metadata") or {}
        pid = meta.get("projectId") if isinstance(meta, dict) else None
        if cid and pid and pid != "outside-of-project":
            conv_to_proj[str(cid)] = str(pid)

    if not conv_to_proj:
        return None

    st_traj, traj_res = call_ls_json(
        "/exa.language_server_pb.LanguageServerService/GetAllCascadeTrajectories",
        {},
        connect_protocol=False,
    )
    if st_traj != 200:
        return None

    summaries = traj_res.get("trajectorySummaries") or {}
    if not isinstance(summaries, dict):
        return None

    for cid, pid in conv_to_proj.items():
        summary = summaries.get(cid)
        if not isinstance(summary, dict):
            continue
        for ws in summary.get("workspaces") or []:
            if not isinstance(ws, dict):
                continue
            uri = ws.get("workspaceFolderAbsoluteUri")
            if not uri:
                continue
            for resolved_path in resolve_workspace_repos(uri):
                if os.path.realpath(resolved_path) == target_real:
                    return pid
    return None


def copy_to_clipboard(text: str) -> bool:
    if not text:
        return False
    try:
        if sys.platform == "darwin":
            cmd = ["/usr/bin/pbcopy"]
        elif sys.platform == "win32":
            ps_bin = shutil.which("powershell") or "powershell"
            cmd = [
                ps_bin,
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "[Console]::InputEncoding = [System.Text.Encoding]::UTF8; $t = [Console]::In.ReadToEnd(); Set-Clipboard -Value $t",
            ]
        else:
            if shutil.which("wl-copy"):
                cmd = ["wl-copy"]
            elif shutil.which("xclip"):
                cmd = ["xclip", "-selection", "clipboard"]
            elif shutil.which("xsel"):
                cmd = ["xsel", "--clipboard", "--input"]
            else:
                return False

        proc = subprocess.run(
            cmd,
            input=text,
            text=True,
            encoding="utf-8",
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=4,
            shell=False,
            **_subprocess_kwargs(),
        )
        return proc.returncode == 0
    except (subprocess.TimeoutExpired, OSError):
        return False


def pick_folder_dialog() -> Tuple[str, Optional[str], Optional[str]]:
    if sys.platform == "darwin":
        try:
            proc = subprocess.run(
                [
                    "/usr/bin/osascript",
                    "-e",
                    'POSIX path of (choose folder with prompt "选择要导入的本地 Git 仓库或项目父目录")',
                ],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=120,
                shell=False,
            )
        except (subprocess.TimeoutExpired, OSError) as exc:
            return "error", None, f"打开目录选择器失败: {exc}"
        if proc.returncode != 0:
            err_txt = proc.stderr.strip()
            if "User canceled" in err_txt or "-128" in err_txt:
                return "canceled", None, None
            return "error", None, f"目录选择失败: {err_txt or '未知错误'}"
        return "ok", proc.stdout.strip(), None

    if sys.platform == "win32":
        ps_bin = shutil.which("powershell") or "powershell"
        ps_script = (
            "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; "
            "Add-Type -AssemblyName System.Windows.Forms; "
            "$d = New-Object System.Windows.Forms.FolderBrowserDialog; "
            "$d.Description = '选择要导入的本地 Git 仓库或项目父目录'; "
            "if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { "
            "Write-Output $d.SelectedPath } else { exit 2 }"
        )
        try:
            proc = subprocess.run(
                [ps_bin, "-NoProfile", "-STA", "-Command", ps_script],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=120,
                shell=False,
                **_subprocess_kwargs(),
            )
        except (subprocess.TimeoutExpired, OSError) as exc:
            return "error", None, f"打开目录选择器失败: {exc}"
        if proc.returncode == 2:
            return "canceled", None, None
        if proc.returncode != 0:
            err_txt = proc.stderr.strip()
            return "error", None, f"目录选择失败: {err_txt or '未知错误'}"
        return "ok", proc.stdout.strip(), None

    return "error", None, "当前系统暂不支持原生目录选择弹窗，请直接粘贴本地路径导入"


def scan_git_repos(root_dir: str, max_depth: int = 2) -> List[str]:
    found: List[str] = []
    seen = set()
    expanded = os.path.realpath(os.path.expanduser(root_dir))
    if not os.path.isdir(expanded):
        return found

    max_depth = max(0, min(int(max_depth), 3))

    def _walk(current: str, depth: int) -> None:
        if os.path.exists(os.path.join(current, ".git")):
            real = os.path.realpath(current)
            if real not in seen:
                seen.add(real)
                found.append(real)
            return
        if depth >= max_depth:
            return
        try:
            with os.scandir(current) as it:
                entries = sorted(it, key=lambda e: e.name.lower())
                for entry in entries:
                    if not entry.is_dir(follow_symlinks=False):
                        continue
                    if entry.name in SKIP_SCAN_DIRS:
                        continue
                    if entry.name.startswith("."):
                        continue
                    _walk(entry.path, depth + 1)
        except OSError:
            return

    _walk(expanded, 0)
    return found


def atomic_write_text(file_path: str, content: str) -> None:
    parent = os.path.dirname(file_path)
    os.makedirs(parent, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".tmp-", dir=parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(content)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp_path, file_path)
    except Exception:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass
        raise


def load_state_unlocked() -> Dict[str, Any]:
    state_file = get_state_file()
    if not os.path.exists(state_file):
        now = utc_now_iso()
        repos: List[Dict[str, Any]] = []
        if os.path.isdir(DEFAULT_SEED_DIR):
            for repo_path in scan_git_repos(DEFAULT_SEED_DIR, max_depth=2):
                repos.append(
                    {
                        "path": repo_path,
                        "pinned": False,
                        "addedAt": now,
                        "lastSeenAt": now,
                        "source": "scan",
                    }
                )
        state: Dict[str, Any] = {"repos": repos, "dismissed": [], "scanDirs": []}
        atomic_write_text(state_file, json.dumps(state, indent=2, ensure_ascii=False) + "\n")
        return state

    try:
        with open(state_file, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        if not isinstance(data, dict):
            raise ValueError("Invalid state format")
    except Exception:
        data = {}
    return {
        "repos": list(data.get("repos") or []),
        "dismissed": list(data.get("dismissed") or []),
        "scanDirs": list(data.get("scanDirs") or []),
    }


def save_state_unlocked(state: Dict[str, Any]) -> None:
    atomic_write_text(get_state_file(), json.dumps(state, indent=2, ensure_ascii=False) + "\n")


def upsert_repo_entry(
    repo_path: str,
    source: str = "manual",
    allow_if_dismissed: bool = True,
) -> Tuple[Dict[str, Any], bool]:
    now = utc_now_iso()
    with STATE_LOCK:
        state = load_state_unlocked()
        dismissed = set(state.get("dismissed") or [])
        if repo_path in dismissed:
            if not allow_if_dismissed:
                return state, False
            dismissed.discard(repo_path)
            state["dismissed"] = sorted(dismissed)

        repos = state["repos"]
        for entry in repos:
            if entry.get("path") == repo_path:
                entry["lastSeenAt"] = now
                save_state_unlocked(state)
                return state, False

        repos.append(
            {
                "path": repo_path,
                "pinned": False,
                "addedAt": now,
                "lastSeenAt": now,
                "source": source,
            }
        )
        save_state_unlocked(state)
        return state, True


def read_json_version(file_path: str) -> Optional[str]:
    try:
        with open(file_path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        ver = data.get("version") if isinstance(data, dict) else None
        if isinstance(ver, str) and ver.strip():
            return ver.strip()
    except Exception:
        return None
    return None


def read_toml_section_version(file_path: str, sections: Tuple[str, ...]) -> Optional[str]:
    try:
        with open(file_path, "r", encoding="utf-8") as fh:
            lines = fh.readlines()
    except OSError:
        return None

    in_target = False
    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if stripped.startswith("["):
            section_name = stripped.split("#", 1)[0].strip()
            in_target = section_name in sections
            continue
        if in_target:
            m = re.match(r'^version\s*=\s*["\']([^"\']+)["\']', stripped)
            if m:
                return m.group(1).strip()
    return None


def read_pubspec_version(file_path: str) -> Optional[str]:
    try:
        with open(file_path, "r", encoding="utf-8") as fh:
            for line in fh:
                m = re.match(r'^version\s*:\s*["\']?([^"\'\s#]+)["\']?', line)
                if m:
                    return m.group(1).strip()
    except OSError:
        return None
    return None


def read_plain_version(file_path: str) -> Optional[str]:
    try:
        with open(file_path, "r", encoding="utf-8") as fh:
            for line in fh:
                val = line.strip()
                if val:
                    return val
    except OSError:
        return None
    return None


def detect_versions(repo_path: str) -> Dict[str, Any]:
    files: List[Dict[str, Any]] = []
    candidates = [
        ("package.json", "package.json", read_json_version),
        ("plugin.json", "plugin.json", read_json_version),
        (
            "pyproject.toml",
            "pyproject.toml",
            lambda p: read_toml_section_version(p, ("[project]", "[tool.poetry]")),
        ),
        (
            "Cargo.toml",
            "Cargo.toml",
            lambda p: read_toml_section_version(p, ("[package]",)),
        ),
        ("pubspec.yaml", "pubspec.yaml", read_pubspec_version),
        ("VERSION", "VERSION", read_plain_version),
    ]

    for rel_path, source, reader in candidates:
        full_path = os.path.join(repo_path, rel_path)
        if os.path.isfile(full_path):
            ver = reader(full_path)
            if ver:
                files.append(
                    {
                        "file": rel_path,
                        "source": source,
                        "version": ver,
                        "writable": True,
                    }
                )

    if files:
        primary = dict(files[0])
    else:
        rc, out, _ = run_git(repo_path, ["tag", "--sort=-v:refname"])
        latest_semver_tag = None
        if rc == 0:
            for line in out.splitlines():
                t = line.strip()
                if t and SEMVER_CORE_RE.match(t):
                    latest_semver_tag = t
                    break
        if latest_semver_tag:
            primary = {
                "version": latest_semver_tag.lstrip("v"),
                "source": "git-tag",
                "file": None,
                "writable": False,
            }
        else:
            primary = {
                "version": None,
                "source": "none",
                "file": None,
                "writable": False,
            }

    return {"primary": primary, "files": files}


def check_onboarded(repo_path: str) -> Dict[str, Any]:
    agents_md = os.path.isfile(os.path.join(repo_path, "AGENTS.md"))
    local_md = os.path.isfile(os.path.join(repo_path, ".agents", "rules", "local.md"))
    exclude_isolated = False
    rc, out, _ = run_git(repo_path, ["rev-parse", "--git-path", "info/exclude"])
    if rc == 0 and out.strip():
        exclude_path = out.strip()
        if not os.path.isabs(exclude_path):
            exclude_path = os.path.join(repo_path, exclude_path)
        if os.path.isfile(exclude_path):
            try:
                with open(exclude_path, "r", encoding="utf-8", errors="ignore") as fh:
                    text = fh.read()
                if "AGENTS.md" in text or ".agents" in text:
                    exclude_isolated = True
            except OSError:
                pass
    return {
        "hasRules": agents_md or local_md,
        "isolated": exclude_isolated,
        "ruleFile": "AGENTS.md" if agents_md else (".agents/rules/local.md" if local_md else None),
    }


def list_git_tags(repo_path: str, limit: int = 30) -> Tuple[List[Dict[str, str]], int]:
    rc_count, out_count, _ = run_git(repo_path, ["tag"])
    total_count = len([ln for ln in out_count.splitlines() if ln.strip()]) if rc_count == 0 else 0

    rc, out, _ = run_git(
        repo_path,
        [
            "for-each-ref",
            "--sort=-v:refname",
            "--sort=-creatordate",
            f"--count={limit}",
            "--format=%(refname:short)\x1f%(creatordate:iso-strict)\x1f%(objectname:short)\x1f%(contents:subject)",
            "refs/tags",
        ],
    )
    tags: List[Dict[str, str]] = []
    if rc == 0:
        for line in out.splitlines():
            if not line.strip():
                continue
            parts = line.split("\x1f")
            tags.append(
                {
                    "name": parts[0] if len(parts) > 0 else "",
                    "date": parts[1] if len(parts) > 1 else "",
                    "sha": parts[2] if len(parts) > 2 else "",
                    "subject": parts[3] if len(parts) > 3 else "",
                }
            )
    return tags, total_count


def list_git_branches(repo_path: str, limit: int = 60) -> Dict[str, Any]:
    rc, out, _ = run_git(
        repo_path,
        [
            "for-each-ref",
            "--sort=-committerdate",
            f"--count={limit}",
            "--format=%(refname:short)\x1f%(refname)\x1f%(HEAD)\x1f%(objectname:short)\x1f%(committerdate:iso-strict)\x1f%(contents:subject)\x1f%(upstream:short)",
            "refs/heads",
            "refs/remotes",
        ],
    )
    local_branches: List[Dict[str, Any]] = []
    remote_branches: List[Dict[str, Any]] = []
    if rc == 0:
        for line in out.splitlines():
            if not line.strip():
                continue
            parts = line.split("\x1f")
            short_name = parts[0] if len(parts) > 0 else ""
            full_ref = parts[1] if len(parts) > 1 else ""
            head_flag = parts[2] if len(parts) > 2 else ""
            sha = parts[3] if len(parts) > 3 else ""
            date = parts[4] if len(parts) > 4 else ""
            subject = parts[5] if len(parts) > 5 else ""
            upstream = parts[6] if len(parts) > 6 else ""

            if not short_name or full_ref.endswith("/HEAD"):
                continue

            is_local = full_ref.startswith("refs/heads/")
            item = {
                "name": short_name,
                "kind": "local" if is_local else "remote",
                "isCurrent": is_local and head_flag.strip() == "*",
                "sha": sha,
                "date": date,
                "subject": subject,
                "upstream": upstream or None,
            }
            if is_local:
                local_branches.append(item)
            elif full_ref.startswith("refs/remotes/"):
                remote_branches.append(item)

    local_branches.sort(key=lambda b: 0 if b.get("isCurrent") else 1)
    return {
        "local": local_branches,
        "remote": remote_branches,
        "localCount": len(local_branches),
        "remoteCount": len(remote_branches),
        "totalCount": len(local_branches) + len(remote_branches),
    }


def inspect_repo(
    entry: Dict[str, Any],
    active_workspace: Optional[str] = None,
    include_tags: bool = False,
) -> Dict[str, Any]:
    repo_path = entry["path"]
    name = os.path.basename(repo_path) or repo_path
    base: Dict[str, Any] = {
        "path": repo_path,
        "name": name,
        "pinned": bool(entry.get("pinned", False)),
        "source": entry.get("source", "manual"),
        "addedAt": entry.get("addedAt"),
        "lastSeenAt": entry.get("lastSeenAt"),
        "isActive": bool(active_workspace and os.path.realpath(repo_path) == active_workspace),
        "exists": False,
    }

    if not os.path.isdir(repo_path):
        base["error"] = "目录不存在"
        return base

    rc_top, _, _ = run_git(repo_path, ["rev-parse", "--is-inside-work-tree"])
    if rc_top != 0:
        base["error"] = "不是有效的 Git 仓库"
        return base

    base["exists"] = True

    # Branch
    rc_br, out_br, _ = run_git(repo_path, ["rev-parse", "--abbrev-ref", "HEAD"])
    branch = out_br.strip() if rc_br == 0 else ""
    if branch == "HEAD":
        rc_sha, out_sha, _ = run_git(repo_path, ["rev-parse", "--short", "HEAD"])
        branch = f"detached@{out_sha.strip()}" if rc_sha == 0 else "HEAD"
    elif not branch:
        branch = "unborn"
    base["branch"] = branch

    # Working tree status
    rc_st, out_st, _ = run_git(repo_path, ["status", "--porcelain=v1"])
    staged = 0
    modified = 0
    untracked = 0
    if rc_st == 0:
        for line in out_st.splitlines():
            if len(line) < 2:
                continue
            if line.startswith("??"):
                untracked += 1
            else:
                if line[0] not in (" ", "?"):
                    staged += 1
                if line[1] not in (" ", "?"):
                    modified += 1
    total_dirty = staged + modified + untracked
    base["status"] = {
        "staged": staged,
        "modified": modified,
        "untracked": untracked,
        "total": total_dirty,
        "clean": total_dirty == 0,
    }

    # Ahead / Behind
    ahead = 0
    behind = 0
    rc_ab, out_ab, _ = run_git(repo_path, ["rev-list", "--left-right", "--count", "HEAD...@{upstream}"])
    if rc_ab == 0 and out_ab.strip():
        parts = out_ab.strip().split()
        if len(parts) == 2:
            try:
                ahead = int(parts[0])
                behind = int(parts[1])
            except ValueError:
                pass
    base["ahead"] = ahead
    base["behind"] = behind

    # Last commit
    rc_log, out_log, _ = run_git(repo_path, ["log", "-1", "--format=%h%x1f%s%x1f%cI%x1f%an"])
    if rc_log == 0 and out_log.strip():
        parts = out_log.strip().split("\x1f")
        base["lastCommit"] = {
            "sha": parts[0] if len(parts) > 0 else "",
            "subject": parts[1] if len(parts) > 1 else "",
            "date": parts[2] if len(parts) > 2 else "",
            "author": parts[3] if len(parts) > 3 else "",
        }
    else:
        base["lastCommit"] = None

    # Versions
    versions_info = detect_versions(repo_path)
    base["version"] = versions_info["primary"]
    base["versionFiles"] = versions_info["files"]

    # Tags & unreleased count
    tags, tags_count = list_git_tags(repo_path, limit=30 if include_tags else 1)
    latest_tag = tags[0]["name"] if tags else None
    base["latestTag"] = latest_tag
    base["tagsCount"] = tags_count

    unreleased_count = 0
    if base["lastCommit"] is not None:
        rev_range = f"{latest_tag}..HEAD" if latest_tag else "HEAD"
        rc_uc, out_uc, _ = run_git(repo_path, ["rev-list", rev_range, "--count"])
        if rc_uc == 0 and out_uc.strip():
            try:
                unreleased_count = int(out_uc.strip())
            except ValueError:
                pass
    base["unreleasedCount"] = unreleased_count

    if include_tags:
        base["tags"] = tags
        base["branches"] = list_git_branches(repo_path)

    base["onboard"] = check_onboarded(repo_path)
    return base


def compute_next_version(current_ver: Optional[str], bump: str, custom_version: Optional[str]) -> str:
    if bump == "custom":
        candidate = (custom_version or "").strip()
        if not SEMVER_RE.match(candidate):
            raise ValueError("自定义版本号必须符合 SemVer 格式（例如 1.2.3 或 1.2.3-beta.1）")
        return candidate

    if bump not in ("patch", "minor", "major"):
        raise ValueError("不支持的升版类型")

    if not current_ver:
        raise ValueError("当前仓库未检测到可读的 SemVer 版本号，请使用自定义版本")

    m = SEMVER_CORE_RE.match(current_ver.strip())
    if not m:
        raise ValueError(f"当前版本号 {current_ver} 不是标准 X.Y.Z 格式，请使用自定义版本")

    major, minor, patch = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if bump == "major":
        return f"{major + 1}.0.0"
    if bump == "minor":
        return f"{major}.{minor + 1}.0"
    return f"{major}.{minor}.{patch + 1}"


def update_manifest_version(repo_path: str, rel_file: str, new_version: str) -> str:
    allowed = {
        "package.json",
        "plugin.json",
        "pyproject.toml",
        "Cargo.toml",
        "pubspec.yaml",
        "VERSION",
    }
    if rel_file not in allowed:
        raise ValueError(f"不支持的版本文件: {rel_file}")

    target = os.path.join(repo_path, rel_file)
    if not os.path.isfile(target):
        raise ValueError(f"版本文件不存在: {rel_file}")

    with open(target, "r", encoding="utf-8") as fh:
        raw = fh.read()

    if rel_file in ("package.json", "plugin.json"):
        data = json.loads(raw)
        if not isinstance(data, dict) or not isinstance(data.get("version"), str):
            raise ValueError(f"{rel_file} 中缺少字符串类型的 version 字段")
        old_version = data["version"]

        # Replace only the top-level version line if formatted nicely, preserving formatting & key order
        pattern = re.compile(r'^([ \t]*"version"[ \t]*:[ \t]*")([^"]*)(")', re.MULTILINE)
        updated, count = pattern.subn(lambda m: f"{m.group(1)}{new_version}{m.group(3)}", raw, count=1)
        if count != 1:
            data["version"] = new_version
            updated = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
        else:
            parsed = json.loads(updated)
            if parsed.get("version") != new_version:
                data["version"] = new_version
                updated = json.dumps(data, indent=2, ensure_ascii=False) + "\n"

        atomic_write_text(target, updated)
        return old_version

    if rel_file in ("pyproject.toml", "Cargo.toml"):
        target_sections = ("[project]", "[tool.poetry]") if rel_file == "pyproject.toml" else ("[package]",)
        lines = raw.splitlines(keepends=True)
        in_target = False
        replaced = False
        old_version = ""
        new_lines: List[str] = []
        for line in lines:
            stripped = line.strip()
            if stripped.startswith("[") and not stripped.startswith("[["):
                section_name = stripped.split("#", 1)[0].strip()
                in_target = section_name in target_sections
                new_lines.append(line)
                continue
            if in_target and not replaced:
                m = re.match(r'^([ \t]*version[ \t]*=[ \t]*["\'])([^"\']+)(["\'].*\r?\n?)$', line)
                if m:
                    old_version = m.group(2)
                    line = f"{m.group(1)}{new_version}{m.group(3)}"
                    replaced = True
            new_lines.append(line)
        if not replaced:
            raise ValueError(f"{rel_file} 目标区块内未找到 version 字段")
        atomic_write_text(target, "".join(new_lines))
        return old_version

    if rel_file == "pubspec.yaml":
        lines = raw.splitlines(keepends=True)
        replaced = False
        old_version = ""
        new_lines = []
        for line in lines:
            if not replaced:
                m = re.match(r'^(version[ \t]*:[ \t]*["\']?)([^"\'\s#]+)(["\']?.*\r?\n?)$', line)
                if m:
                    old_version = m.group(2)
                    line = f"{m.group(1)}{new_version}{m.group(3)}"
                    replaced = True
            new_lines.append(line)
        if not replaced:
            raise ValueError("pubspec.yaml 中未找到顶层 version 字段")
        atomic_write_text(target, "".join(new_lines))
        return old_version

    # VERSION plain file
    old_version = raw.strip()
    atomic_write_text(target, f"{new_version}\n")
    return old_version


def get_changelog(
    repo_path: str,
    tag_param: str = "unreleased",
    branch_param: Optional[str] = None,
) -> Dict[str, Any]:
    commits: List[Dict[str, str]] = []
    range_label = "未发布改动"
    rev_spec = ""
    limit = "50"
    heading = "Unreleased"

    if branch_param:
        verified_ref = None
        for prefix in ("refs/heads/", "refs/remotes/"):
            candidate = f"{prefix}{branch_param}"
            rc_ref, _, _ = run_git(repo_path, ["rev-parse", "--verify", "--quiet", candidate])
            if rc_ref == 0:
                verified_ref = candidate
                break
        if not verified_ref:
            raise ValueError(f"分支不存在: {branch_param}")
        rev_spec = verified_ref
        range_label = f"分支 {branch_param} 最近提交"
        heading = branch_param
        limit = "30"
    else:
        tags, _ = list_git_tags(repo_path, limit=100)
        tag_names = [t["name"] for t in tags]

        if not tag_param or tag_param == "unreleased":
            if tag_names:
                rev_spec = f"{tag_names[0]}..HEAD"
                range_label = f"{tag_names[0]}..HEAD"
            else:
                rev_spec = "HEAD"
                range_label = "最近提交"
        else:
            if tag_param not in tag_names:
                raise ValueError(f"Tag 不存在: {tag_param}")
            idx = tag_names.index(tag_param)
            if idx + 1 < len(tag_names):
                prev_tag = tag_names[idx + 1]
                rev_spec = f"{prev_tag}..{tag_param}"
                range_label = rev_spec
            else:
                rev_spec = tag_param
                range_label = f"初始至 {tag_param}"
        heading = tag_param if tag_param and tag_param != "unreleased" else "Unreleased"

    rc, out, _ = run_git(
        repo_path,
        ["log", rev_spec, "-n", limit, "--format=%h%x1f%s%x1f%cI%x1f%an"],
    )
    if rc == 0:
        for line in out.splitlines():
            if not line.strip():
                continue
            parts = line.split("\x1f")
            commits.append(
                {
                    "sha": parts[0] if len(parts) > 0 else "",
                    "subject": parts[1] if len(parts) > 1 else "",
                    "date": parts[2] if len(parts) > 2 else "",
                    "author": parts[3] if len(parts) > 3 else "",
                }
            )

    md_lines = [f"## {heading}", ""]
    if commits:
        for c in commits:
            md_lines.append(f"- {c['subject']} (`{c['sha']}`)")
    else:
        md_lines.append("- 暂无新增提交")
    markdown = "\n".join(md_lines) + "\n"

    return {
        "ok": True,
        "tag": tag_param or "unreleased",
        "branch": branch_param or "",
        "rangeLabel": range_label,
        "commits": commits,
        "markdown": markdown,
    }


def _parse_shortstat_line(line: str) -> Tuple[int, int, int]:
    files_changed = 0
    insertions = 0
    deletions = 0
    m_f = re.search(r"(\d+)\s+files?\s+changed", line)
    if m_f:
        files_changed = int(m_f.group(1))
    m_i = re.search(r"(\d+)\s+insertions?\(\+\)", line)
    if m_i:
        insertions = int(m_i.group(1))
    m_d = re.search(r"(\d+)\s+deletions?\(-\)", line)
    if m_d:
        deletions = int(m_d.group(1))
    return files_changed, insertions, deletions


def get_commit_heatmap(
    repo_path: str,
    branch_param: Optional[str] = None,
    days: int = 365,
) -> Dict[str, Any]:
    try:
        clamped_days = max(84, min(int(days), 365))
    except (TypeError, ValueError):
        clamped_days = 365

    rc_cur, out_cur, _ = run_git(repo_path, ["rev-parse", "--abbrev-ref", "HEAD"])
    cur_branch = out_cur.strip() if rc_cur == 0 else ""

    branch_clean = (branch_param or "").strip()
    if branch_clean == "__all__":
        rev_args = ["--branches"]
        display_branch = "__all__"
        includes_working_tree = True
    elif not branch_clean or branch_clean == "HEAD":
        rev_args = ["HEAD"]
        display_branch = cur_branch if cur_branch and cur_branch != "HEAD" else "HEAD"
        includes_working_tree = True
    else:
        verified_ref = None
        is_local_ref = False
        for prefix in ("refs/heads/", "refs/remotes/"):
            candidate = f"{prefix}{branch_clean}"
            rc_ref, _, _ = run_git(repo_path, ["rev-parse", "--verify", "--quiet", candidate])
            if rc_ref == 0:
                verified_ref = candidate
                is_local_ref = prefix == "refs/heads/"
                break
        if not verified_ref:
            raise ValueError(f"分支不存在: {branch_clean}")
        rev_args = [verified_ref]
        display_branch = branch_clean
        includes_working_tree = is_local_ref and bool(cur_branch) and branch_clean == cur_branch

    today = date.today()
    window_start = today - timedelta(days=clamped_days - 1)
    # Sunday-aligned start so every column runs Sun..Sat like GitHub
    grid_start = window_start - timedelta(days=(window_start.weekday() + 1) % 7)

    daily: Dict[str, Dict[str, Any]] = {}

    def _bucket(day_iso: str) -> Dict[str, Any]:
        entry = daily.get(day_iso)
        if entry is None:
            entry = {
                "commits": 0,
                "committedFiles": 0,
                "dirtyFiles": 0,
                "insertions": 0,
                "deletions": 0,
                "samples": [],
            }
            daily[day_iso] = entry
        return entry

    rc_head, _, _ = run_git(repo_path, ["rev-parse", "--verify", "HEAD"])
    if rc_head == 0:
        rc_log, out_log, _ = run_git(
            repo_path,
            ["log"]
            + rev_args
            + [f"--since={grid_start.isoformat()} 00:00:00", "--date=short", "--format=COMMIT:%ad", "--shortstat"],
            timeout=8,
        )
        if rc_log == 0:
            current_day: Optional[str] = None
            for line in out_log.splitlines():
                stripped = line.strip()
                if not stripped:
                    continue
                if stripped.startswith("COMMIT:"):
                    day_str = stripped[7:].strip()
                    if len(day_str) == 10 and day_str[4] == "-" and day_str[7] == "-":
                        current_day = day_str
                        _bucket(current_day)["commits"] += 1
                    else:
                        current_day = None
                elif current_day and ("file changed" in stripped or "files changed" in stripped):
                    fc, ins, dels = _parse_shortstat_line(stripped)
                    b = _bucket(current_day)
                    b["committedFiles"] += fc
                    b["insertions"] += ins
                    b["deletions"] += dels

    dirty_insertions = 0
    dirty_deletions = 0
    if includes_working_tree:
        rc_st, out_st, _ = run_git(repo_path, ["status", "--porcelain=v1", "-uall"], timeout=6)
        if rc_st == 0:
            for idx, line in enumerate(out_st.splitlines()):
                if idx >= 2000:
                    break
                if len(line) < 4:
                    continue
                rel = line[3:].strip()
                if " -> " in rel:
                    rel = rel.split(" -> ", 1)[1]
                rel = rel.strip('"')
                full = os.path.join(repo_path, rel)
                try:
                    mtime_day = date.fromtimestamp(os.stat(full).st_mtime).isoformat()
                except OSError:
                    mtime_day = today.isoformat()
                b = _bucket(mtime_day)
                b["dirtyFiles"] += 1
                if len(b["samples"]) < 5:
                    b["samples"].append(rel)

        for diff_args in (["diff", "--shortstat"], ["diff", "--cached", "--shortstat"]):
            rc_df, out_df, _ = run_git(repo_path, diff_args, timeout=5)
            if rc_df == 0 and out_df.strip():
                _, ins, dels = _parse_shortstat_line(out_df.strip())
                dirty_insertions += ins
                dirty_deletions += dels

    def _day_changes(b: Optional[Dict[str, Any]]) -> int:
        if not b:
            return 0
        total = b["committedFiles"] + b["dirtyFiles"]
        if total == 0 and b["commits"] > 0:
            return b["commits"]
        return total

    # Stats computed strictly over [window_start, today]
    total_changes = 0
    total_committed_files = 0
    total_dirty_files = 0
    total_commits = 0
    total_insertions = dirty_insertions
    total_deletions = dirty_deletions
    active_days = 0
    max_per_day = 0
    longest_streak = 0
    running_streak = 0
    non_zero_changes: List[int] = []

    cur = window_start
    while cur <= today:
        iso = cur.isoformat()
        b = daily.get(iso)
        ch = _day_changes(b)
        total_changes += ch
        if b:
            total_committed_files += b["committedFiles"]
            total_dirty_files += b["dirtyFiles"]
            total_commits += b["commits"]
            total_insertions += b["insertions"]
            total_deletions += b["deletions"]
        if ch > 0:
            non_zero_changes.append(ch)
            active_days += 1
            if ch > max_per_day:
                max_per_day = ch
            running_streak += 1
            if running_streak > longest_streak:
                longest_streak = running_streak
        else:
            running_streak = 0
        cur += timedelta(days=1)

    current_streak = 0
    anchor = today
    if _day_changes(daily.get(today.isoformat())) == 0:
        anchor = today - timedelta(days=1)
    while anchor >= window_start and _day_changes(daily.get(anchor.isoformat())) > 0:
        current_streak += 1
        anchor -= timedelta(days=1)

    non_zero_sorted = sorted(non_zero_changes)
    if non_zero_sorted and max_per_day > 4:
        n = len(non_zero_sorted)
        q25 = non_zero_sorted[int((n - 1) * 0.25)]
        q50 = non_zero_sorted[int((n - 1) * 0.50)]
        q75 = non_zero_sorted[int((n - 1) * 0.75)]
    else:
        q25 = q50 = q75 = 0

    def _level(count: int) -> int:
        if count <= 0:
            return 0
        if max_per_day <= 4:
            return min(count, 4)
        if q75 <= q25:
            ratio = float(count) / float(max_per_day)
            if ratio <= 0.25:
                return 1
            if ratio <= 0.5:
                return 2
            if ratio <= 0.75:
                return 3
            return 4
        if count <= q25:
            return 1
        if count <= q50:
            return 2
        if count <= q75:
            return 3
        return 4

    cells: List[Dict[str, Any]] = []
    cur = grid_start
    while cur <= today:
        iso = cur.isoformat()
        b = daily.get(iso)
        ch = _day_changes(b)
        cell: Dict[str, Any] = {
            "date": iso,
            "count": ch,
            "committedFiles": b["committedFiles"] if b else 0,
            "dirtyFiles": b["dirtyFiles"] if b else 0,
            "commits": b["commits"] if b else 0,
            "insertions": b["insertions"] if b else 0,
            "deletions": b["deletions"] if b else 0,
            "level": _level(ch),
            "inWindow": cur >= window_start,
        }
        if b and b["samples"]:
            cell["samples"] = b["samples"]
        cells.append(cell)
        cur += timedelta(days=1)

    recent_active_days = [
        {
            "date": c["date"],
            "count": c["count"],
            "committedFiles": c["committedFiles"],
            "dirtyFiles": c["dirtyFiles"],
            "commits": c["commits"],
            "insertions": c["insertions"],
            "deletions": c["deletions"],
            "samples": c.get("samples", []),
        }
        for c in reversed(cells)
        if c["inWindow"] and c["count"] > 0
    ][:6]

    return {
        "ok": True,
        "branch": display_branch,
        "days": clamped_days,
        "gridStart": grid_start.isoformat(),
        "windowStart": window_start.isoformat(),
        "today": today.isoformat(),
        "includesWorkingTree": includes_working_tree,
        "totalChanges": total_changes,
        "totalCommittedFiles": total_committed_files,
        "totalDirtyFiles": total_dirty_files,
        "totalCommits": total_commits,
        "totalInsertions": total_insertions,
        "totalDeletions": total_deletions,
        "activeDays": active_days,
        "maxPerDay": max_per_day,
        "currentStreak": current_streak,
        "longestStreak": longest_streak,
        "recentActiveDays": recent_active_days,
        "cells": cells,
    }


def sort_repos_payload(repos_data: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    def _sort_key(item: Dict[str, Any]) -> Tuple[int, int, str, str]:
        pinned_rank = 0 if item.get("pinned") else 1
        active_rank = 0 if item.get("isActive") else 1
        last_date = ""
        if isinstance(item.get("lastCommit"), dict):
            last_date = item["lastCommit"].get("date") or ""
        # Negate string timestamp sorting via fallback list reverse or custom tuple
        return (pinned_rank, active_rank, last_date, item.get("name", "").lower())

    # Sort by lastCommit date desc first, then pinned/active rank asc
    repos_data.sort(
        key=lambda item: (
            item.get("lastCommit", {}).get("date", "") if isinstance(item.get("lastCommit"), dict) else ""
        ),
        reverse=True,
    )
    repos_data.sort(key=lambda item: (0 if item.get("pinned") else 1, 0 if item.get("isActive") else 1))
    return repos_data


def get_asset_version() -> str:
    try:
        css_t = int(os.path.getmtime(os.path.join(STATIC_DIR, "app.css")))
        js_t = int(os.path.getmtime(os.path.join(STATIC_DIR, "app.js")))
        return f"{css_t}-{js_t}"
    except OSError:
        return "0"


class RepoBoardHandler(BaseHTTPRequestHandler):
    server_version = "LocalDevKitSidecar/1.0"

    def log_message(self, format: str, *args: Any) -> None:
        return

    def _send_bytes(self, status: int, content_type: str, body: bytes) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_json(self, status: int, payload: Dict[str, Any]) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._send_bytes(status, "application/json; charset=utf-8", raw)

    def _is_authorized(self, query: Dict[str, List[str]]) -> bool:
        expected = getattr(self.server, "expected_token", "")
        if self.command == "GET" or not expected:
            return True
        header_tok = self.headers.get("X-Sidecar-Token") or ""
        if not header_tok:
            tok_list = query.get("token") or []
            header_tok = tok_list[0] if tok_list else ""
        return hmac.compare_digest(header_tok, expected)

    def _read_json_body(self) -> Dict[str, Any]:
        raw_len = self.headers.get("Content-Length") or "0"
        try:
            length = int(raw_len)
        except ValueError:
            raise ValueError("Invalid Content-Length")
        if length > MAX_JSON_BODY_BYTES:
            raise ValueError("Request body too large")
        if length <= 0:
            return {}
        data = self.rfile.read(length)
        text = data.decode("utf-8").strip()
        if not text:
            return {}
        parsed = json.loads(text)
        if not isinstance(parsed, dict):
            raise ValueError("JSON body must be an object")
        return parsed

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        pathname = parsed.path
        query = parse_qs(parsed.query)

        if pathname == "/healthz":
            has_ls_env = bool(
                (os.environ.get("ANTIGRAVITY_LS_ADDRESS") or "").strip()
                and (os.environ.get("ANTIGRAVITY_CSRF_TOKEN") or "").strip()
            )
            self._send_json(200, {"ok": True, "hasLsEnv": has_ls_env})
            return

        if pathname in STATIC_FILES:
            filename, content_type = STATIC_FILES[pathname]
            file_path = os.path.join(STATIC_DIR, filename)
            try:
                with open(file_path, "rb") as fh:
                    body = fh.read()
                if pathname == "/":
                    ver = get_asset_version()
                    html = body.decode("utf-8")
                    html = html.replace('href="/app.css"', f'href="/app.css?v={ver}"')
                    html = html.replace('src="/app.js"', f'src="/app.js?v={ver}"')
                    body = html.encode("utf-8")
                self._send_bytes(200, content_type, body)
            except OSError:
                self._send_json(404, {"ok": False, "error": "Static asset not found"})
            return

        if pathname == "/api/repos":
            ws_raw = (query.get("workspace") or [None])[0]
            resolved_ws = resolve_workspace_repos(ws_raw)
            for rp in resolved_ws:
                upsert_repo_entry(rp, source="auto", allow_if_dismissed=False)
            active_ws = resolved_ws[0] if resolved_ws else None
            with STATE_LOCK:
                state = load_state_unlocked()
                entries = list(state["repos"])
            repos_data = [inspect_repo(e, active_workspace=active_ws, include_tags=False) for e in entries]
            sort_repos_payload(repos_data)
            self._send_json(
                200,
                {
                    "ok": True,
                    "assetVersion": get_asset_version(),
                    "activeWorkspace": active_ws,
                    "defaultCloneDir": default_clone_parent(),
                    "repos": repos_data,
                },
            )
            return

        if pathname == "/api/repo/detail":
            raw_path = (query.get("path") or [""])[0]
            repo_path = normalize_workspace_path(raw_path) or os.path.realpath(os.path.expanduser(raw_path))
            with STATE_LOCK:
                state = load_state_unlocked()
                entry = next((e for e in state["repos"] if e.get("path") == repo_path), None)
            if not entry:
                entry = {"path": repo_path, "pinned": False, "source": "manual"}
            ws_raw = (query.get("workspace") or [None])[0]
            active_ws = normalize_workspace_path(ws_raw)
            detail = inspect_repo(entry, active_workspace=active_ws, include_tags=True)
            self._send_json(
                200 if detail.get("exists") else 404,
                {
                    "ok": bool(detail.get("exists")),
                    "assetVersion": get_asset_version(),
                    "repo": detail,
                },
            )
            return

        if pathname == "/api/repo/changelog":
            raw_path = (query.get("path") or [""])[0]
            tag_param = (query.get("tag") or ["unreleased"])[0]
            branch_param = (query.get("branch") or [None])[0]
            repo_path = normalize_workspace_path(raw_path)
            if not repo_path:
                self._send_json(400, {"ok": False, "error": "无效的 Git 仓库路径"})
                return
            try:
                payload = get_changelog(repo_path, tag_param, branch_param=branch_param)
                self._send_json(200, payload)
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if pathname == "/api/repo/heatmap":
            raw_path = (query.get("path") or [""])[0]
            branch_param = (query.get("branch") or [None])[0]
            days_raw = (query.get("days") or ["365"])[0]
            repo_path = normalize_workspace_path(raw_path)
            if not repo_path:
                self._send_json(400, {"ok": False, "error": "无效的 Git 仓库路径"})
                return
            try:
                days_val = int(days_raw)
            except (TypeError, ValueError):
                days_val = 365
            try:
                payload = get_commit_heatmap(repo_path, branch_param=branch_param, days=days_val)
                self._send_json(200, payload)
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        self._send_json(404, {"ok": False, "error": "Not Found"})

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        pathname = parsed.path
        query = parse_qs(parsed.query)

        if not self._is_authorized(query):
            self._send_json(401, {"ok": False, "error": "unauthorized"})
            return

        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if pathname == "/api/repos/add":
            raw_path = str(body.get("path") or "").strip()
            resolved = resolve_workspace_repos(raw_path)
            if not resolved:
                self._send_json(400, {"ok": False, "error": "路径不存在或不是有效的 Git 仓库"})
                return
            repo_path = resolved[0]
            created = False
            for rp in resolved:
                _, added_one = upsert_repo_entry(rp, source="manual", allow_if_dismissed=True)
                if rp == repo_path:
                    created = added_one
            with STATE_LOCK:
                state = load_state_unlocked()
                entry = next((e for e in state["repos"] if e.get("path") == repo_path), {"path": repo_path})
            detail = inspect_repo(entry, include_tags=False)
            self._send_json(200, {"ok": True, "added": created, "repo": detail})
            return

        if pathname == "/api/repos/pick":
            status_kind, chosen, err_msg = pick_folder_dialog()
            if status_kind == "canceled":
                self._send_json(200, {"ok": True, "canceled": True})
                return
            if status_kind != "ok" or not chosen:
                self._send_json(500, {"ok": False, "error": err_msg or "目录选择失败"})
                return

            resolved = resolve_workspace_repos(chosen)
            if not resolved:
                self._send_json(400, {"ok": False, "error": f"所选目录下未找到 Git 仓库: {chosen}"})
                return
            added_count = 0
            names: List[str] = []
            for rp in resolved:
                _, created = upsert_repo_entry(rp, source="manual", allow_if_dismissed=True)
                if created:
                    added_count += 1
                names.append(os.path.basename(rp) or rp)
            self._send_json(
                200,
                {
                    "ok": True,
                    "canceled": False,
                    "chosen": chosen,
                    "found": len(resolved),
                    "added": added_count,
                    "names": names,
                },
            )
            return

        if pathname == "/api/repos/discover":
            candidates = discover_local_candidates()
            self._send_json(
                200,
                {
                    "ok": True,
                    "candidates": candidates,
                    "defaultCloneDir": default_clone_parent(),
                },
            )
            return

        if pathname == "/api/repos/github-scan":
            owner = str(body.get("owner") or "").strip()
            gh_token = str(body.get("token") or "").strip()
            target_dir = str(body.get("targetDir") or "").strip()
            try:
                limit = int(body.get("limit", 100))
            except (TypeError, ValueError):
                limit = 100
            try:
                payload = scan_github_repos(
                    owner=owner,
                    token=gh_token,
                    target_dir=target_dir,
                    limit=limit,
                )
                self._send_json(200, payload)
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if pathname == "/api/repos/import-batch":
            raw_paths = body.get("paths")
            if not isinstance(raw_paths, list) or not raw_paths:
                self._send_json(400, {"ok": False, "error": "请提供要导入的仓库路径列表"})
                return
            resolved_all: List[str] = []
            seen = set()
            for item in raw_paths[:50]:
                if not isinstance(item, str):
                    continue
                for rp in resolve_workspace_repos(item.strip()):
                    if rp not in seen:
                        seen.add(rp)
                        resolved_all.append(rp)
            if not resolved_all:
                self._send_json(400, {"ok": False, "error": "未找到有效的 Git 仓库"})
                return
            imported = 0
            for rp in resolved_all:
                _, created = upsert_repo_entry(rp, source="manual", allow_if_dismissed=True)
                if created:
                    imported += 1
            self._send_json(200, {"ok": True, "imported": imported, "total": len(resolved_all)})
            return

        if pathname == "/api/repos/clone":
            url = str(body.get("url") or "").strip()
            if not url or not GIT_URL_RE.match(url) or ".." in url or url.startswith("-"):
                self._send_json(400, {"ok": False, "error": "请输入合法的 Git 仓库地址（https://、ssh:// 或 git@...）"})
                return

            tail = url.rstrip("/").rsplit("/", 1)[-1].rsplit(":", 1)[-1]
            if tail.endswith(".git"):
                tail = tail[:-4]
            if not tail or not REPO_FOLDER_RE.match(tail):
                self._send_json(400, {"ok": False, "error": "无法从 Git URL 解析合法的仓库目录名"})
                return

            raw_target = str(body.get("targetDir") or "").strip()
            parent = os.path.realpath(os.path.expanduser(raw_target)) if raw_target else default_clone_parent()
            try:
                os.makedirs(parent, exist_ok=True)
            except OSError as exc:
                self._send_json(400, {"ok": False, "error": f"目标父目录不可创建: {exc}"})
                return

            dest = os.path.join(parent, tail)
            if os.path.exists(dest):
                self._send_json(409, {"ok": False, "error": f"目标目录已存在: {dest}，可直接按本地路径导入"})
                return

            try:
                proc = subprocess.run(
                    ["git", "clone", "--", url, dest],
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=90,
                    shell=False,
                    **_subprocess_kwargs(),
                )
            except (subprocess.TimeoutExpired, OSError) as exc:
                self._send_json(500, {"ok": False, "error": f"克隆仓库失败: {exc}"})
                return

            if proc.returncode != 0:
                err_txt = proc.stderr.strip() or proc.stdout.strip() or "git clone 执行失败"
                self._send_json(400, {"ok": False, "error": err_txt})
                return

            real_dest = os.path.realpath(dest)
            upsert_repo_entry(real_dest, source="manual", allow_if_dismissed=True)
            with STATE_LOCK:
                state = load_state_unlocked()
                entry = next((e for e in state["repos"] if e.get("path") == real_dest), {"path": real_dest})
            detail = inspect_repo(entry, include_tags=False)
            self._send_json(200, {"ok": True, "clonedTo": real_dest, "repo": detail})
            return

        if pathname == "/api/clipboard":
            text = str(body.get("text") or "")
            if not text:
                self._send_json(400, {"ok": False, "error": "缺少要复制的文本内容"})
                return
            if not copy_to_clipboard(text):
                self._send_json(500, {"ok": False, "error": "写入系统剪贴板失败"})
                return
            self._send_json(200, {"ok": True})
            return

        if pathname == "/api/repo/new-chat":
            raw_path = str(body.get("path") or "").strip()
            repo_path = normalize_workspace_path(raw_path)
            if not repo_path:
                self._send_json(400, {"ok": False, "error": "无效的 Git 仓库路径"})
                return
            branch = str(body.get("branch") or "").strip()
            fallback = bool(body.get("fallbackConversation", False))
            repo_name = os.path.basename(repo_path) or repo_path
            title = f"{repo_name} · {branch}" if branch else repo_name

            if not (
                (os.environ.get("ANTIGRAVITY_LS_ADDRESS") or "").strip()
                and (os.environ.get("ANTIGRAVITY_CSRF_TOKEN") or "").strip()
            ):
                copied = copy_to_clipboard(repo_path)
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "mode": "ls_unavailable",
                        "path": repo_path,
                        "name": repo_name,
                        "branch": branch,
                        "title": title,
                        "copied": copied,
                    },
                )
                return

            try:
                project_id = find_project_id_for_repo(repo_path)
            except RuntimeError:
                copied = copy_to_clipboard(repo_path)
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "mode": "ls_unavailable",
                        "path": repo_path,
                        "name": repo_name,
                        "branch": branch,
                        "title": title,
                        "copied": copied,
                    },
                )
                return
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": f"查询项目状态失败: {exc}"})
                return

            if project_id:
                st_c, create_res = call_ls_json(
                    "/product.v1.ConversationService/CreateConversation",
                    {
                        "projectId": project_id,
                        "title": title,
                        "tags": ["easygit"],
                    },
                    connect_protocol=True,
                )
                if st_c != 200:
                    err_msg = create_res.get("error") or create_res.get("message") or f"HTTP {st_c}"
                    self._send_json(500, {"ok": False, "error": f"创建项目对话失败: {err_msg}"})
                    return
                conv_obj = create_res.get("conversation") or {}
                conv_id = conv_obj.get("id") or ""
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "mode": "project_conversation",
                        "projectId": project_id,
                        "conversationId": conv_id,
                        "title": title,
                    },
                )
                return

            if not fallback:
                copied = copy_to_clipboard(repo_path)
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "mode": "needs_project",
                        "path": repo_path,
                        "name": repo_name,
                        "branch": branch,
                        "title": title,
                        "copied": copied,
                    },
                )
                return

            prompt_text = (
                f"我准备开发本地 Git 仓库 `{repo_path}`"
                + (f"（当前关注分支：`{branch}`）" if branch else "")
                + "。请先只读确认仓库状态与项目规则，等待我的具体任务指令。"
            )
            st_c, create_res = call_ls_json(
                "/product.v1.ConversationService/CreateConversation",
                {
                    "title": title,
                    "tags": ["easygit"],
                    "prompt": [{"text": prompt_text}],
                },
                connect_protocol=True,
            )
            if st_c != 200:
                err_msg = create_res.get("error") or create_res.get("message") or f"HTTP {st_c}"
                self._send_json(500, {"ok": False, "error": f"创建独立对话失败: {err_msg}"})
                return
            conv_obj = create_res.get("conversation") or {}
            conv_id = conv_obj.get("id") or ""
            copied = copy_to_clipboard(repo_path)
            self._send_json(
                200,
                {
                    "ok": True,
                    "mode": "standalone_conversation",
                    "conversationId": conv_id,
                    "title": title,
                    "path": repo_path,
                    "name": repo_name,
                    "copied": copied,
                },
            )
            return

        if pathname == "/api/repos/scan":
            raw_dir = str(body.get("dir") or "").strip()
            if not raw_dir:
                self._send_json(400, {"ok": False, "error": "请提供要扫描的父目录路径"})
                return
            expanded_dir = os.path.realpath(os.path.expanduser(raw_dir))
            if not os.path.isdir(expanded_dir):
                self._send_json(400, {"ok": False, "error": f"目录不存在: {raw_dir}"})
                return
            try:
                max_depth = int(body.get("maxDepth", 2))
            except (TypeError, ValueError):
                max_depth = 2
            discovered = scan_git_repos(expanded_dir, max_depth=max_depth)
            added_count = 0
            for repo_path in discovered:
                _, created = upsert_repo_entry(repo_path, source="scan", allow_if_dismissed=False)
                if created:
                    added_count += 1
            with STATE_LOCK:
                state = load_state_unlocked()
                scan_dirs = list(state.get("scanDirs") or [])
                if expanded_dir not in scan_dirs:
                    scan_dirs.append(expanded_dir)
                    state["scanDirs"] = scan_dirs
                    save_state_unlocked(state)
            self._send_json(
                200,
                {
                    "ok": True,
                    "found": len(discovered),
                    "added": added_count,
                    "paths": discovered,
                },
            )
            return

        if pathname == "/api/repos/pin":
            raw_path = str(body.get("path") or "").strip()
            repo_path = normalize_workspace_path(raw_path) or os.path.realpath(os.path.expanduser(raw_path))
            pinned = bool(body.get("pinned", True))
            with STATE_LOCK:
                state = load_state_unlocked()
                updated = False
                for entry in state["repos"]:
                    if entry.get("path") == repo_path:
                        entry["pinned"] = pinned
                        updated = True
                        break
                if updated:
                    save_state_unlocked(state)
            if not updated:
                self._send_json(404, {"ok": False, "error": "仓库不在列表中"})
                return
            self._send_json(200, {"ok": True, "path": repo_path, "pinned": pinned})
            return

        if pathname == "/api/repos/remove":
            raw_path = str(body.get("path") or "").strip()
            repo_path = os.path.realpath(os.path.expanduser(raw_path)) if raw_path else ""
            if not repo_path:
                self._send_json(400, {"ok": False, "error": "缺少仓库路径"})
                return
            with STATE_LOCK:
                state = load_state_unlocked()
                before = len(state["repos"])
                state["repos"] = [e for e in state["repos"] if e.get("path") != repo_path]
                dismissed = set(state.get("dismissed") or [])
                dismissed.add(repo_path)
                state["dismissed"] = sorted(dismissed)
                save_state_unlocked(state)
            self._send_json(200, {"ok": True, "removed": len(state["repos"]) < before})
            return

        if pathname == "/api/repo/bump":
            raw_path = str(body.get("path") or "").strip()
            repo_path = normalize_workspace_path(raw_path)
            if not repo_path:
                self._send_json(400, {"ok": False, "error": "无效的 Git 仓库路径"})
                return
            bump = str(body.get("bump") or "").strip()
            custom_version = body.get("customVersion")
            requested_file = body.get("file")

            versions_info = detect_versions(repo_path)
            writable_files = versions_info["files"]
            if not writable_files:
                self._send_json(400, {"ok": False, "error": "未找到可写入的版本清单文件（如 package.json / plugin.json / pyproject.toml / Cargo.toml / pubspec.yaml / VERSION）"})
                return

            target_entry = None
            if requested_file:
                target_entry = next((f for f in writable_files if f["file"] == requested_file), None)
                if not target_entry:
                    self._send_json(400, {"ok": False, "error": f"版本文件不可写或不存在: {requested_file}"})
                    return
            else:
                target_entry = writable_files[0]

            try:
                new_ver = compute_next_version(target_entry["version"], bump, custom_version)
                old_ver = update_manifest_version(repo_path, target_entry["file"], new_ver)
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
                return
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": f"更新版本文件失败: {exc}"})
                return

            with STATE_LOCK:
                state = load_state_unlocked()
                entry = next((e for e in state["repos"] if e.get("path") == repo_path), {"path": repo_path})
            detail = inspect_repo(entry, include_tags=True)
            self._send_json(
                200,
                {
                    "ok": True,
                    "oldVersion": old_ver,
                    "newVersion": new_ver,
                    "file": target_entry["file"],
                    "repo": detail,
                },
            )
            return

        if pathname == "/api/repo/tag":
            raw_path = str(body.get("path") or "").strip()
            repo_path = normalize_workspace_path(raw_path)
            if not repo_path:
                self._send_json(400, {"ok": False, "error": "无效的 Git 仓库路径"})
                return
            tag_name = str(body.get("tag") or "").strip()
            if not TAG_NAME_RE.match(tag_name) or ".." in tag_name or tag_name.endswith("/"):
                self._send_json(400, {"ok": False, "error": "Tag 名称不合法（仅允许字母、数字、点、下划线、短横线与斜杠）"})
                return

            rc_exists, _, _ = run_git(repo_path, ["rev-parse", "--verify", f"refs/tags/{tag_name}"])
            if rc_exists == 0:
                self._send_json(409, {"ok": False, "error": f"本地 Tag 已存在: {tag_name}"})
                return

            rc_head, _, _ = run_git(repo_path, ["rev-parse", "--verify", "HEAD"])
            if rc_head != 0:
                self._send_json(400, {"ok": False, "error": "当前仓库尚无任何提交，无法创建 Tag"})
                return

            message = str(body.get("message") or "").strip() or f"Release {tag_name}"
            rc_tag, _, err_tag = run_git(repo_path, ["tag", "-a", tag_name, "-m", message])
            if rc_tag != 0:
                self._send_json(500, {"ok": False, "error": f"创建本地 Tag 失败: {err_tag.strip()}"})
                return

            with STATE_LOCK:
                state = load_state_unlocked()
                entry = next((e for e in state["repos"] if e.get("path") == repo_path), {"path": repo_path})
            detail = inspect_repo(entry, include_tags=True)
            self._send_json(200, {"ok": True, "tag": tag_name, "repo": detail})
            return

        self._send_json(404, {"ok": False, "error": "Not Found"})


class SidecarHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, server_address: Tuple[str, int], handler_cls: Any, expected_token: str = ""):
        self.expected_token = expected_token
        super().__init__(server_address, handler_cls)


def parse_args(argv: List[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Local Dev Kit repo board sidecar")
    parser.add_argument("--port", type=int, default=None, help="TCP port to listen on")
    parser.add_argument("--token", type=str, default=None, help="Override expected X-Sidecar-Token")
    return parser.parse_args(argv)


def main() -> int:
    args = parse_args(sys.argv[1:])
    listen_port = (
        args.port
        if args.port is not None
        else int(os.environ.get("ANTIGRAVITY_SIDECAR_WEB_PORT", "0") or 0)
    )
    expected_token = (
        args.token
        if args.token is not None
        else str(os.environ.get("ANTIGRAVITY_SIDECAR_UI_TOKEN", "") or "")
    )

    sync_discovered_anchors()

    server = SidecarHTTPServer((BIND_HOST, listen_port), RepoBoardHandler, expected_token=expected_token)
    actual_port = server.server_address[1]
    print(f"[sidecar] listening on {BIND_HOST}:{actual_port}", flush=True)

    stop_event = threading.Event()

    def _handle_signal(_signum: int, _frame: Any) -> None:
        stop_event.set()
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, _handle_signal)
    signal.signal(signal.SIGINT, _handle_signal)

    try:
        server.serve_forever(poll_interval=0.5)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
