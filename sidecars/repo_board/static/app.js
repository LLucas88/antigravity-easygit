/* global window, document, fetch, URLSearchParams, navigator */
(function () {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token') || '';
  let currentWorkspace = params.get('workspace') || '';

  const ICONS = {
    brand:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="12" r="3"></circle><path d="M6 9v6"></path><path d="M8.5 7.5L15.5 11"></path></svg>',
    gitBranch:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="3" x2="6" y2="15"></line><circle cx="18" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><path d="M18 9a9 9 0 0 1-9 9"></path></svg>',
    refresh:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"></path><polyline points="21 3 21 9 15 9"></polyline></svg>',
    plus:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
    search:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>',
    star:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
    starFill:
      '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
    close:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>',
    github:
      '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z"/></svg>',
    folder:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>',
    lock:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>',
    laptop:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="2" y1="20" x2="22" y2="20"></line></svg>',
    link:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>',
    check:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>',
    arrowLeft:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>',
    copy:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>',
    tag:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>',
    activity:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect></svg>',
    history:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><line x1="1.05" y1="12" x2="7" y2="12"></line><line x1="17.01" y1="12" x2="22.96" y2="12"></line></svg>',
    shield:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>',
    chat:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>',
    warn:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
  };

  function icon(name, extraClass) {
    const svg = ICONS[name] || '';
    return `<span class="rv-icon ${extraClass || ''}" aria-hidden="true">${svg}</span>`;
  }

  const state = {
    view: 'list', // 'list' | 'detail'
    repos: [],
    activeWorkspace: null,
    selectedPath: null,
    detail: null,
    detailTab: 'branches', // 'branches' | 'release'
    branchSearchQuery: '',
    changelog: null,
    selectedChangelogTag: 'unreleased',
    selectedChangelogBranch: '',
    branchTab: 'all', // 'all' | 'local' | 'remote'
    heatmap: null,
    heatmapBranch: '',
    heatmapDays: 365,
    heatmapSelectedCell: null,
    hmScrollToEnd: true,
    searchQuery: '',
    filter: 'all', // 'all' | 'dirty' | 'pinned'
    importDrawerOpen: false,
    importTab: 'local', // 'local' | 'github' | 'url'
    quickImportInput: '',
    cloneTargetDir: '',
    defaultCloneDir: '',
    discoveredCandidates: null,
    discovering: false,
    githubScanning: false,
    githubRepos: null,
    githubOwnerInput: '',
    githubTokenInput: '',
    githubShowTokenInput: false,
    githubFilterText: '',
    githubStatusFilter: 'all', // 'all' | 'remote' | 'cloned' | 'managed'
    githubCloneProtocol: 'https', // 'https' | 'ssh'
    githubAuthInfo: null,
    githubCloningSlug: '',
    pickingFolder: false,
    cloning: false,
    newChatGuide: null,
    confirmRemovePath: null,
    selectedVersionFile: '',
    customVersionInput: '',
    tagNameInput: '',
    tagMessageInput: '',
    copiedKey: '',
    loading: false,
    busyAction: false,
    toast: null,
  };

  let toastTimer = null;
  let copyTimer = null;
  let loadedAssetVersion = null;

  function checkAssetVersion(ver) {
    if (!ver) return;
    if (loadedAssetVersion && loadedAssetVersion !== ver) {
      window.location.reload();
      return;
    }
    loadedAssetVersion = ver;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseCssColorLuminance(rawColor) {
    const c = String(rawColor || '').trim();
    const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(c);
    if (hexMatch) {
      const hex = hexMatch[1];
      const full =
        hex.length === 3
          ? hex
              .split('')
              .map((ch) => ch + ch)
              .join('')
          : hex.slice(0, 6);
      const r = parseInt(full.slice(0, 2), 16);
      const g = parseInt(full.slice(2, 4), 16);
      const b = parseInt(full.slice(4, 6), 16);
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    }
    const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
    if (rgbMatch) {
      const r = Number(rgbMatch[1]);
      const g = Number(rgbMatch[2]);
      const b = Number(rgbMatch[3]);
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    }
    return null;
  }

  function applyThemeVariables(cssVariables) {
    if (!cssVariables || typeof cssVariables !== 'object') return;
    for (const [key, value] of Object.entries(cssVariables)) {
      if (typeof key === 'string' && key.startsWith('--') && typeof value === 'string') {
        document.documentElement.style.setProperty(key, value);
      }
    }
    const bgSample =
      cssVariables['--background'] ||
      cssVariables['--editor-background'] ||
      cssVariables['--vscode-editor-background'] ||
      cssVariables['--vscode-sideBar-background'] ||
      '';
    const lum = parseCssColorLuminance(bgSample);
    if (lum !== null) {
      document.documentElement.dataset.theme = lum < 0.5 ? 'dark' : 'light';
    }
  }

  function showToast(message, kind) {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    const level = kind || 'success';
    state.toast = { message, kind: level };
    render();
    const duration = level === 'warning' || level === 'error' ? 5500 : 3200;
    toastTimer = setTimeout(() => {
      state.toast = null;
      render();
    }, duration);
  }

  function markCopied(key) {
    if (copyTimer) {
      clearTimeout(copyTimer);
      copyTimer = null;
    }
    state.copiedKey = key;
    render();
    copyTimer = setTimeout(() => {
      if (state.copiedKey === key) {
        state.copiedKey = '';
        render();
      }
    }, 1500);
  }

  function buildHeaders(extra) {
    const headers = Object.assign({}, extra || {});
    if (token) headers['X-Sidecar-Token'] = token;
    return headers;
  }

  async function apiFetch(url, options) {
    const res = await fetch(url, options);
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok || (data && data.ok === false)) {
      const msg = (data && (data.error || data.message)) || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return data || {};
  }

  function formatRelativeTime(isoStr) {
    if (!isoStr) return '';
    const ts = Date.parse(isoStr);
    if (Number.isNaN(ts)) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return '刚刚';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`;
    if (diffSec < 2592000) return `${Math.floor(diffSec / 86400)}天前`;
    return isoStr.slice(0, 10);
  }

  function computeBumpPreview(ver, kind) {
    if (!ver) return '-';
    const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(ver).trim());
    if (!m) return '-';
    const major = Number(m[1]);
    const minor = Number(m[2]);
    const patch = Number(m[3]);
    if (kind === 'major') return `${major + 1}.0.0`;
    if (kind === 'minor') return `${major}.${minor + 1}.0`;
    return `${major}.${minor}.${patch + 1}`;
  }

  async function loadRepos(quiet) {
    if (!quiet) {
      state.loading = true;
      render();
    }
    try {
      const q = new URLSearchParams();
      if (currentWorkspace) q.set('workspace', currentWorkspace);
      const data = await apiFetch(`/api/repos?${q.toString()}`, { headers: buildHeaders() });
      checkAssetVersion(data.assetVersion);
      state.repos = Array.isArray(data.repos) ? data.repos : [];
      state.activeWorkspace = data.activeWorkspace || null;
      state.defaultCloneDir = data.defaultCloneDir || '';
    } catch (err) {
      if (!quiet) showToast(err.message, 'error');
    } finally {
      state.loading = false;
      render();
    }
  }

  async function loadDetail(repoPath, keepInputs) {
    state.loading = true;
    render();
    try {
      const q = new URLSearchParams({ path: repoPath });
      if (currentWorkspace) q.set('workspace', currentWorkspace);
      const data = await apiFetch(`/api/repo/detail?${q.toString()}`, { headers: buildHeaders() });
      checkAssetVersion(data.assetVersion);
      const repo = data.repo;
      state.detail = repo;
      if (!keepInputs) {
        const files = repo.versionFiles || [];
        state.selectedVersionFile = files.length > 0 ? files[0].file : '';
        const activeVer = getSelectedVersionObj(repo).version;
        state.tagNameInput = activeVer ? `v${String(activeVer).replace(/^v/, '')}` : '';
        state.tagMessageInput = '';
        state.customVersionInput = '';
        state.selectedChangelogTag = 'unreleased';
        state.selectedChangelogBranch = '';
        state.branchTab = 'all';
        state.branchSearchQuery = '';
        state.detailTab = 'branches';
        const localBranches = (repo.branches && repo.branches.local) || [];
        const hasCurrentLocal = localBranches.some((b) => b.name === repo.branch);
        state.heatmapBranch = hasCurrentLocal ? repo.branch : 'HEAD';
        state.heatmapDays = 365;
        state.heatmapSelectedCell = null;
        state.heatmap = null;
        state.hmScrollToEnd = true;
        state.newChatGuide = null;
      }
      await Promise.all([
        loadChangelog(repoPath, state.selectedChangelogTag, true, state.selectedChangelogBranch),
        loadHeatmap(repoPath, state.heatmapBranch, state.heatmapDays, true),
      ]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.loading = false;
      render();
    }
  }

  async function loadHeatmap(repoPath, branch, days, skipRender) {
    try {
      const q = new URLSearchParams({
        path: repoPath,
        days: String(days || 365),
      });
      if (branch) q.set('branch', branch);
      const data = await apiFetch(`/api/repo/heatmap?${q.toString()}`, { headers: buildHeaders() });
      state.heatmap = data;
    } catch (err) {
      state.heatmap = null;
      if (!skipRender) showToast(err.message, 'error');
    }
    if (!skipRender) render();
  }

  async function loadChangelog(repoPath, tag, skipRender, branch) {
    try {
      const q = new URLSearchParams({ path: repoPath });
      if (branch) {
        q.set('branch', branch);
      } else {
        q.set('tag', tag || 'unreleased');
      }
      const data = await apiFetch(`/api/repo/changelog?${q.toString()}`, { headers: buildHeaders() });
      state.changelog = data;
    } catch (err) {
      state.changelog = { commits: [], rangeLabel: '获取失败', markdown: '' };
      if (!skipRender) showToast(err.message, 'error');
    }
    if (!skipRender) render();
  }

  function getSelectedVersionObj(repo) {
    const files = repo.versionFiles || [];
    if (files.length > 0) {
      const matched = files.find((f) => f.file === state.selectedVersionFile);
      return matched || files[0];
    }
    return repo.version || { version: null, source: 'none', file: null, writable: false };
  }

  function getFilteredRepos() {
    const q = state.searchQuery.trim().toLowerCase();
    return state.repos.filter((repo) => {
      if (state.filter === 'dirty' && (!repo.exists || (repo.status && repo.status.clean))) {
        return false;
      }
      if (state.filter === 'pinned' && !repo.pinned) {
        return false;
      }
      if (!q) return true;
      const hay = `${repo.name || ''} ${repo.path || ''} ${repo.branch || ''} ${(repo.version && repo.version.version) || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function isGitUrl(text) {
    return /^(?:https?:\/\/|ssh:\/\/|git@)/i.test(String(text || '').trim());
  }

  async function handlePickFolder() {
    if (state.busyAction || state.pickingFolder) return;
    state.pickingFolder = true;
    state.busyAction = true;
    render();
    try {
      const res = await apiFetch('/api/repos/pick', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({}),
      });
      if (res.canceled) {
        return;
      }
      showToast(
        res.added > 0
          ? `已导入 ${res.added} 个仓库${res.found > res.added ? `（共识别 ${res.found} 个）` : ''}`
          : `所选 ${res.found} 个仓库已在看板中`,
        'success'
      );
      await loadRepos(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.pickingFolder = false;
      state.busyAction = false;
      render();
    }
  }

  async function handleDiscoverLocal() {
    if (state.busyAction || state.discovering) return;
    state.discovering = true;
    state.busyAction = true;
    render();
    try {
      const res = await apiFetch('/api/repos/discover', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({}),
      });
      state.discoveredCandidates = Array.isArray(res.candidates) ? res.candidates : [];
      if (res.defaultCloneDir) state.defaultCloneDir = res.defaultCloneDir;
      if (state.discoveredCandidates.length === 0) {
        showToast('常见开发目录中暂无未导入的新 Git 仓库', 'success');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.discovering = false;
      state.busyAction = false;
      render();
    }
  }

  async function handleGithubScan() {
    if (state.busyAction || state.githubScanning) return;
    state.importDrawerOpen = true;
    state.importTab = 'github';
    state.githubScanning = true;
    state.busyAction = true;
    render();
    try {
      const res = await apiFetch('/api/repos/github-scan', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          owner: state.githubOwnerInput.trim(),
          token: state.githubTokenInput.trim(),
          targetDir: state.cloneTargetDir.trim() || state.defaultCloneDir || '',
        }),
      });
      if (res.defaultCloneDir) state.defaultCloneDir = res.defaultCloneDir;
      state.githubAuthInfo = {
        authMode: res.authMode || 'none',
        needsInput: Boolean(res.needsInput),
        ghInstalled: Boolean(res.ghInstalled),
        ghAuthenticated: Boolean(res.ghAuthenticated),
        viewer: res.viewer || '',
        owner: res.owner || '',
        hint: res.hint || '',
      };
      if (res.needsInput) {
        state.githubRepos = null;
        state.githubShowTokenInput = true;
      } else {
        state.githubRepos = Array.isArray(res.repos) ? res.repos : [];
        if (state.githubRepos.length === 0) {
          showToast('未在当前 GitHub 范围下发现仓库', 'warning');
        }
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.githubScanning = false;
      state.busyAction = false;
      render();
    }
  }

  async function handleImportGithubLocal(paths) {
    if (!Array.isArray(paths) || paths.length === 0 || state.busyAction) return;
    state.busyAction = true;
    render();
    try {
      const res = await apiFetch('/api/repos/import-batch', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ paths }),
      });
      const pathSet = new Set(paths);
      if (Array.isArray(state.githubRepos)) {
        state.githubRepos = state.githubRepos.map((item) =>
          item.localPath && pathSet.has(item.localPath)
            ? Object.assign({}, item, { localStatus: 'managed' })
            : item
        );
      }
      showToast(`已成功导入 ${res.imported} 个本地仓库到看板`, 'success');
      await loadRepos(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.busyAction = false;
      render();
    }
  }

  async function handleCloneGithubRepo(fullName) {
    if (!fullName || state.busyAction || !Array.isArray(state.githubRepos)) return;
    const item = state.githubRepos.find((r) => r.fullName === fullName);
    if (!item) return;
    const cloneUrl =
      state.githubCloneProtocol === 'ssh'
        ? item.sshUrl || item.cloneUrl
        : item.cloneUrl || item.sshUrl;
    if (!cloneUrl) {
      showToast('缺少可用的 Git 克隆地址', 'error');
      return;
    }

    state.githubCloningSlug = fullName;
    state.busyAction = true;
    render();
    try {
      const res = await apiFetch('/api/repos/clone', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          url: cloneUrl,
          targetDir: state.cloneTargetDir.trim() || state.defaultCloneDir || '',
        }),
      });
      const clonedTo = res.clonedTo || (res.repo && res.repo.path) || null;
      state.githubRepos = state.githubRepos.map((r) =>
        r.fullName === fullName
          ? Object.assign({}, r, {
              localStatus: 'managed',
              localPath: clonedTo,
              targetExists: false,
            })
          : r
      );
      showToast(`已克隆并导入 ${item.name}`, 'success');
      await loadRepos(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.githubCloningSlug = '';
      state.busyAction = false;
      render();
    }
  }

  async function handleImportBatch(paths) {
    if (!Array.isArray(paths) || paths.length === 0 || state.busyAction) return;
    state.busyAction = true;
    render();
    try {
      const res = await apiFetch('/api/repos/import-batch', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ paths }),
      });
      if (Array.isArray(state.discoveredCandidates)) {
        const importedSet = new Set(paths);
        state.discoveredCandidates = state.discoveredCandidates.filter((c) => !importedSet.has(c.path));
        if (state.discoveredCandidates.length === 0) {
          state.discoveredCandidates = null;
        }
      }
      showToast(`已成功导入 ${res.imported} 个 Git 仓库`, 'success');
      await loadRepos(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.busyAction = false;
      render();
    }
  }

  async function handleQuickImport() {
    const raw = state.quickImportInput.trim();
    if (!raw) {
      showToast('请输入本地仓库路径或 Git 仓库 URL', 'error');
      return;
    }
    if (state.busyAction) return;

    if (isGitUrl(raw)) {
      state.cloning = true;
      state.busyAction = true;
      render();
      try {
        const res = await apiFetch('/api/repos/clone', {
          method: 'POST',
          headers: buildHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            url: raw,
            targetDir: state.cloneTargetDir.trim() || state.defaultCloneDir || '',
          }),
        });
        state.quickImportInput = '';
        showToast(`已克隆并导入 ${(res.repo && res.repo.name) || '仓库'}`, 'success');
        await loadRepos(true);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        state.cloning = false;
        state.busyAction = false;
        render();
      }
      return;
    }

    state.busyAction = true;
    render();
    try {
      const res = await apiFetch('/api/repos/add', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ path: raw }),
      });
      state.quickImportInput = '';
      showToast(res.added ? `已导入 ${res.repo.name}` : `已在列表中: ${res.repo.name}`, 'success');
      await loadRepos(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.busyAction = false;
      render();
    }
  }

  async function handleTogglePin(repo) {
    try {
      await apiFetch('/api/repos/pin', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ path: repo.path, pinned: !repo.pinned }),
      });
      await loadRepos(true);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleRemoveRepo(repoPath) {
    try {
      await apiFetch('/api/repos/remove', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ path: repoPath }),
      });
      state.confirmRemovePath = null;
      if (Array.isArray(state.githubRepos)) {
        state.githubRepos = state.githubRepos.map((item) =>
          item.localPath && item.localPath === repoPath
            ? Object.assign({}, item, { localStatus: 'cloned' })
            : item
        );
      }
      showToast('已从看板移除（不会删除本地代码）', 'success');
      await loadRepos(true);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleBump(kind) {
    if (!state.detail || state.busyAction) return;
    const verObj = getSelectedVersionObj(state.detail);
    if (!verObj.writable) {
      showToast('当前仓库没有可写入的版本清单文件', 'error');
      return;
    }
    const payload = {
      path: state.detail.path,
      bump: kind,
      file: verObj.file,
    };
    if (kind === 'custom') {
      const custom = state.customVersionInput.trim();
      if (!custom) {
        showToast('请输入自定义 SemVer 版本号', 'error');
        return;
      }
      payload.customVersion = custom;
    }

    state.busyAction = true;
    render();
    try {
      const res = await apiFetch('/api/repo/bump', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      state.detail = res.repo;
      state.customVersionInput = '';
      state.tagNameInput = `v${res.newVersion}`;
      showToast(`已将 ${res.file} 从 ${res.oldVersion} 升至 ${res.newVersion}（仅修改本地文件）`, 'success');
      await loadRepos(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.busyAction = false;
      render();
    }
  }

  async function handleCreateTag() {
    if (!state.detail || state.busyAction) return;
    const tag = state.tagNameInput.trim();
    if (!tag) {
      showToast('请输入 Tag 名称', 'error');
      return;
    }
    state.busyAction = true;
    render();
    try {
      const res = await apiFetch('/api/repo/tag', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          path: state.detail.path,
          tag,
          message: state.tagMessageInput.trim(),
        }),
      });
      state.detail = res.repo;
      state.tagMessageInput = '';
      showToast(`已创建本地 Tag ${res.tag}（未自动推送）`, 'success');
      await loadChangelog(state.detail.path, state.selectedChangelogTag, true);
      await loadRepos(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.busyAction = false;
      render();
    }
  }

  async function handleNewChat(branch, fallbackConversation) {
    if (!state.detail || state.busyAction) return;
    state.busyAction = true;
    render();
    try {
      const res = await apiFetch('/api/repo/new-chat', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          path: state.detail.path,
          branch: branch || '',
          fallbackConversation: Boolean(fallbackConversation),
        }),
      });
      if (res.mode === 'project_conversation' || res.mode === 'standalone_conversation') {
        state.newChatGuide = null;
        if (res.mode === 'standalone_conversation') {
          showToast(
            `已新建独立对话「${res.title}」${res.copied ? '（已复制仓库路径）' : ''}`,
            'success'
          );
        } else {
          showToast(`已在项目下新建对话：${res.title}`, 'success');
        }
        if (res.conversationId && window.parent && window.parent !== window) {
          try {
            window.parent.postMessage({ type: 'open-uri', uri: `conversation://${res.conversationId}` }, '*');
          } catch {
            /* ignore */
          }
        }
      } else {
        state.newChatGuide = {
          branch: branch || '',
          mode: res.mode,
          path: res.path || state.detail.path,
          name: res.name || state.detail.name,
          copied: Boolean(res.copied),
        };
        showToast(
          res.copied
            ? '尚未绑定到左侧项目！已自动复制仓库路径，请去左侧「项目列表」添加'
            : '尚未绑定到左侧项目！请先在左侧「项目列表」添加该仓库',
          'warning'
        );
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.busyAction = false;
      render();
    }
  }

  async function copyText(text, okMessage, feedbackKey) {
    try {
      await apiFetch('/api/clipboard', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ text: String(text || '') }),
      });
      if (feedbackKey) markCopied(feedbackKey);
      showToast(okMessage || '已复制到系统剪贴板', 'success');
      return;
    } catch {
      /* fallback to browser clipboard */
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      if (feedbackKey) markCopied(feedbackKey);
      showToast(okMessage || '已复制', 'success');
    } catch {
      showToast('复制失败，请手动选中路径复制', 'error');
    }
  }

  function renderLocalTabBody() {
    const candidates = state.discoveredCandidates;
    const listHtml = Array.isArray(candidates)
      ? `
        <div class="rv-discover-head">
          <span>发现 ${candidates.length} 个未导入的本机仓库</span>
          <span class="rv-actions">
            ${
              candidates.length > 0
                ? `<button type="button" class="rv-btn rv-btn-primary rv-btn-xs" data-action="import-all-discovered" ${state.busyAction ? 'disabled' : ''}>一键导入全部</button>`
                : ''
            }
            <button type="button" class="rv-btn rv-btn-xs" data-action="close-discovered">清空</button>
          </span>
        </div>
        ${
          candidates.length > 0
            ? `
              <div class="rv-discover-list">
                ${candidates
                  .map((c) => {
                    const verLabel = c.version ? `v${String(c.version).replace(/^v/, '')}` : '';
                    return `
                      <div class="rv-discover-item">
                        <div class="rv-discover-meta">
                          <div class="rv-discover-title">
                            <span class="rv-discover-name" title="${escapeHtml(c.path)}">${escapeHtml(c.name)}</span>
                            ${verLabel ? `<span class="rv-badge rv-badge-ver rv-mono">${escapeHtml(verLabel)}</span>` : ''}
                            <span class="rv-meta-branch rv-mono">${icon('gitBranch', 'rv-icon-sm')}<span>${escapeHtml(c.branch || '-')}</span></span>
                          </div>
                          <div class="rv-discover-path rv-mono" title="${escapeHtml(c.path)}">${escapeHtml(c.path)}</div>
                        </div>
                        <button type="button" class="rv-btn rv-btn-primary rv-btn-xs" data-action="import-one-discovered" data-path="${escapeHtml(c.path)}" ${state.busyAction ? 'disabled' : ''}>导入</button>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            `
            : '<div class="rv-hint">常见开发目录中的 Git 仓库都已在当前看板中。</div>'
        }
      `
      : '<div class="rv-hint">扫描 ~/Projects、~/Developer、~/Code、~/scratch 等常见目录，或直接选择本地目录。</div>';

    return `
      <div class="rv-discover-head">
        <span class="rv-hint">自动发现或手动挑选本地文件夹</span>
        <span class="rv-actions">
          <button type="button" class="rv-btn rv-btn-xs" data-action="pick-folder" ${state.busyAction ? 'disabled' : ''}>
            ${icon('folder', 'rv-icon-sm')}
            <span>${state.pickingFolder ? '选择中...' : '选择目录'}</span>
          </button>
          <button type="button" class="rv-btn rv-btn-solid rv-btn-xs" data-action="discover-local" ${state.busyAction ? 'disabled' : ''}>
            ${icon('laptop', 'rv-icon-sm')}
            <span>${state.discovering ? '扫描中...' : candidates ? '重新扫描' : '扫描本机'}</span>
          </button>
        </span>
      </div>
      ${listHtml}
    `;
  }

  function renderGithubTabBody() {
    const ghRepos = Array.isArray(state.githubRepos) ? state.githubRepos : [];
    const ghClonedPaths = ghRepos
      .filter((r) => r.localStatus === 'cloned' && r.localPath)
      .map((r) => r.localPath);
    const ghQ = state.githubFilterText.trim().toLowerCase();
    const ghFiltered = ghRepos.filter((r) => {
      if (state.githubStatusFilter !== 'all' && r.localStatus !== state.githubStatusFilter) return false;
      if (!ghQ) return true;
      return (
        String(r.fullName || '').toLowerCase().includes(ghQ) ||
        String(r.description || '').toLowerCase().includes(ghQ) ||
        String(r.language || '').toLowerCase().includes(ghQ)
      );
    });
    const ghCounts = {
      all: ghRepos.length,
      remote: ghRepos.filter((r) => r.localStatus === 'remote').length,
      cloned: ghRepos.filter((r) => r.localStatus === 'cloned').length,
      managed: ghRepos.filter((r) => r.localStatus === 'managed').length,
    };
    const ghAuthInfo = state.githubAuthInfo || {};
    const isAuthed = ghAuthInfo.authMode === 'gh' || ghAuthInfo.authMode === 'token';
    const ghAuthLabel =
      ghAuthInfo.authMode === 'gh'
        ? `已识别 gh 登录态 · @${ghAuthInfo.viewer || '已登录'}`
        : ghAuthInfo.authMode === 'token'
          ? `Token 已验证 · @${ghAuthInfo.viewer || '已验证'}`
          : ghAuthInfo.authMode === 'public'
            ? `公开扫描 · ${ghAuthInfo.owner || '-'}`
            : '准备扫描 GitHub';

    return `
      <div class="rv-discover-head">
        <span class="rv-github-status-pill ${isAuthed ? 'authed' : ''}">
          <span class="rv-dot"></span>
          <span>${escapeHtml(ghAuthLabel)}</span>
        </span>
        <span class="rv-actions">
          ${
            ghClonedPaths.length > 0
              ? `<button type="button" class="rv-btn rv-btn-primary rv-btn-xs" data-action="import-all-github-local" ${state.busyAction ? 'disabled' : ''}>导入本机已有 (${ghClonedPaths.length})</button>`
              : ''
          }
          <button type="button" class="rv-btn rv-btn-xs" data-action="toggle-github-token">${state.githubShowTokenInput ? '隐藏 Token' : 'Token'}</button>
          <button type="button" class="rv-btn rv-btn-solid rv-btn-xs" data-action="run-github-scan" ${state.busyAction ? 'disabled' : ''}>
            <span class="${state.githubScanning ? 'rv-spin' : ''}">${icon('refresh', 'rv-icon-sm')}</span>
            <span>${state.githubScanning ? '扫描中...' : '重新扫描'}</span>
          </button>
        </span>
      </div>
      <div class="rv-row">
        <input id="rv-github-owner" type="text" placeholder="GitHub 用户名或组织（留空扫当前登录账号）" value="${escapeHtml(state.githubOwnerInput)}" />
      </div>
      ${
        state.githubShowTokenInput
          ? `
            <div class="rv-row">
              <input id="rv-github-token" type="password" placeholder="可选 GitHub Token（仅本次请求使用，不保存）" value="${escapeHtml(state.githubTokenInput)}" />
            </div>
          `
          : ''
      }
      ${ghAuthInfo.hint ? `<div class="rv-hint">${escapeHtml(ghAuthInfo.hint)}</div>` : ''}
      ${
        Array.isArray(state.githubRepos)
          ? `
            <div class="rv-github-controls">
              <div class="rv-search-wrap">
                <span class="rv-search-icon">${icon('search', 'rv-icon-sm')}</span>
                <input id="rv-github-filter" class="rv-search-input" type="text" placeholder="筛选仓库名、描述或语言..." value="${escapeHtml(state.githubFilterText)}" />
                ${
                  state.githubFilterText
                    ? `<button type="button" class="rv-search-clear" title="清空" data-action="clear-github-filter">${icon('close', 'rv-icon-sm')}</button>`
                    : ''
                }
              </div>
              <div class="rv-filters">
                <button type="button" class="rv-pill-btn ${state.githubStatusFilter === 'all' ? 'active' : ''}" data-action="set-github-filter" data-filter="all">全部 (${ghCounts.all})</button>
                <button type="button" class="rv-pill-btn ${state.githubStatusFilter === 'remote' ? 'active' : ''}" data-action="set-github-filter" data-filter="remote">未克隆 (${ghCounts.remote})</button>
                <button type="button" class="rv-pill-btn ${state.githubStatusFilter === 'cloned' ? 'active' : ''}" data-action="set-github-filter" data-filter="cloned">本机已有 (${ghCounts.cloned})</button>
                <button type="button" class="rv-pill-btn ${state.githubStatusFilter === 'managed' ? 'active' : ''}" data-action="set-github-filter" data-filter="managed">已在看板 (${ghCounts.managed})</button>
              </div>
              <div class="rv-clone-row">
                <span>克隆到：</span>
                <input id="rv-github-clone-dir" class="rv-mono" type="text" placeholder="默认项目目录" value="${escapeHtml(state.cloneTargetDir || state.defaultCloneDir)}" />
                <select id="rv-github-proto" title="Git 克隆协议">
                  <option value="https" ${state.githubCloneProtocol === 'https' ? 'selected' : ''}>HTTPS</option>
                  <option value="ssh" ${state.githubCloneProtocol === 'ssh' ? 'selected' : ''}>SSH</option>
                </select>
              </div>
            </div>
            ${
              ghFiltered.length > 0
                ? `
                  <div class="rv-discover-list rv-github-list">
                    ${ghFiltered
                      .map((r) => {
                        const statusBadge =
                          r.localStatus === 'managed'
                            ? `<span class="rv-badge rv-badge-clean">${icon('check', 'rv-icon-sm')}<span>已在看板</span></span>`
                            : r.localStatus === 'cloned'
                              ? '<span class="rv-badge rv-badge-ver">本机已有</span>'
                              : '';
                        const visBadge = r.private
                          ? `<span class="rv-badge rv-badge-dirty">${icon('lock', 'rv-icon-sm')}<span>私有</span></span>`
                          : '';
                        const langBadge = r.language ? `<span class="rv-hint">${escapeHtml(r.language)}</span>` : '';
                        const pushedLabel = r.pushedAt ? formatRelativeTime(r.pushedAt) : '';
                        const subText = r.localPath || r.description || `默认分支: ${r.defaultBranch || 'main'}`;
                        const isCloningThis = state.githubCloningSlug === r.fullName;
                        let actionBtnHtml = '';
                        if (r.localStatus === 'managed' && r.localPath) {
                          actionBtnHtml = `<button type="button" class="rv-btn rv-btn-xs" data-action="open-detail" data-path="${escapeHtml(r.localPath)}">查看</button>`;
                        } else if (r.localStatus === 'cloned' && r.localPath) {
                          actionBtnHtml = `<button type="button" class="rv-btn rv-btn-primary rv-btn-xs" data-action="import-github-local" data-path="${escapeHtml(r.localPath)}" ${state.busyAction ? 'disabled' : ''}>导入看板</button>`;
                        } else if (r.targetExists) {
                          actionBtnHtml = `<button type="button" class="rv-btn rv-btn-xs" disabled title="目标目录已存在同名文件夹，可更换克隆目录或手动导入">目录已占用</button>`;
                        } else {
                          actionBtnHtml = `<button type="button" class="rv-btn rv-btn-solid rv-btn-xs" data-action="clone-github-repo" data-fullname="${escapeHtml(r.fullName)}" ${state.busyAction ? 'disabled' : ''}>${isCloningThis ? '克隆中...' : '克隆并导入'}</button>`;
                        }
                        return `
                          <div class="rv-discover-item">
                            <div class="rv-discover-meta">
                              <div class="rv-discover-title">
                                <span class="rv-discover-name" title="${escapeHtml(r.fullName)}">${escapeHtml(r.fullName)}</span>
                                ${visBadge}
                                ${statusBadge}
                                ${langBadge}
                                ${pushedLabel ? `<span class="rv-hint rv-tabular">· ${escapeHtml(pushedLabel)}</span>` : ''}
                              </div>
                              <div class="rv-discover-path ${r.localPath ? 'rv-mono' : ''}" title="${escapeHtml(subText)}">${escapeHtml(subText)}</div>
                            </div>
                            ${actionBtnHtml}
                          </div>
                        `;
                      })
                      .join('')}
                  </div>
                `
                : '<div class="rv-hint">没有符合当前筛选条件的 GitHub 仓库。</div>'
            }
          `
          : ''
      }
    `;
  }

  function renderUrlTabBody() {
    const showCloneRow = isGitUrl(state.quickImportInput);
    return `
      <div class="rv-row">
        <input id="rv-quick-import" type="text" placeholder="粘贴本地仓库路径（支持 ~）或 Git URL（https://... / git@...）" value="${escapeHtml(state.quickImportInput)}" />
        <button type="button" class="rv-btn rv-btn-solid" data-action="submit-quick-import" ${state.busyAction ? 'disabled' : ''}>
          ${state.cloning ? '克隆中...' : '导入'}
        </button>
      </div>
      <div class="rv-clone-row" id="rv-clone-dir-row" ${showCloneRow ? '' : 'hidden'}>
        <span>克隆到目录：</span>
        <input id="rv-clone-dir" class="rv-mono" type="text" placeholder="默认项目目录" value="${escapeHtml(state.cloneTargetDir || state.defaultCloneDir)}" />
      </div>
      <div class="rv-hint">输入远程 Git URL 时会自动展开目标克隆目录（默认 <span class="rv-mono">${escapeHtml(state.defaultCloneDir || '~/Projects')}</span>）。</div>
    `;
  }

  function renderImportDrawer() {
    if (!state.importDrawerOpen) return '';
    // Order: 1. 本地扫描, 2. GitHub 扫描, 3. 路径 / URL
    const tabs = [
      { id: 'local', label: '本机扫描', iconName: 'laptop' },
      { id: 'github', label: 'GitHub 扫描', iconName: 'github' },
      { id: 'url', label: '路径 / URL', iconName: 'link' },
    ];
    let bodyHtml = '';
    if (state.importTab === 'local') bodyHtml = renderLocalTabBody();
    else if (state.importTab === 'github') bodyHtml = renderGithubTabBody();
    else bodyHtml = renderUrlTabBody();

    return `
      <div class="rv-drawer">
        <div class="rv-drawer-head">
          <div class="rv-seg-tabs" role="tablist">
            ${tabs
              .map(
                (t) => `
                  <button type="button" role="tab" aria-selected="${state.importTab === t.id}" class="rv-seg-tab ${
                    state.importTab === t.id ? 'active' : ''
                  }" data-action="set-import-tab" data-tab="${t.id}">
                    ${icon(t.iconName, 'rv-icon-sm')}
                    <span>${t.label}</span>
                  </button>
                `
              )
              .join('')}
          </div>
          <button type="button" class="rv-mini-icon-btn" title="收起抽屉" data-action="toggle-import-drawer">${icon('close', 'rv-icon-sm')}</button>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function renderListView() {
    const filtered = getFilteredRepos();

    const cardsHtml =
      filtered.length === 0
        ? `<div class="rv-empty">
            <div>${
              state.repos.length === 0
                ? '暂无已纳管仓库，可点击右上角「导入 / 扫描」快速添加本地或 GitHub 仓库。'
                : '没有符合当前筛选条件的仓库。'
            }</div>
            ${
              state.repos.length === 0 && !state.importDrawerOpen
                ? `<button type="button" class="rv-btn rv-btn-solid rv-btn-prominent" data-action="open-import-drawer">${icon('plus', 'rv-icon-sm')}<span>打开导入 / 扫描</span></button>`
                : ''
            }
          </div>`
        : filtered
            .map((repo) => {
              const hasVer = Boolean(repo.version && repo.version.version);
              const verText = hasVer ? `v${String(repo.version.version).replace(/^v/, '')}` : '';
              const verSource = repo.version && repo.version.source !== 'none' ? repo.version.source : '无版本文件';
              const status = repo.status || { clean: true, total: 0 };
              const lastCommit = repo.lastCommit;
              const isConfirming = state.confirmRemovePath === repo.path;

              return `
                <div class="rv-card ${repo.isActive ? 'active-ws' : ''}" data-action="open-detail" data-path="${escapeHtml(repo.path)}">
                  <div class="rv-card-top">
                    <div class="rv-card-title-group">
                      <span class="rv-repo-name" title="${escapeHtml(repo.path)}">${escapeHtml(repo.name)}</span>
                      ${repo.isActive ? '<span class="rv-badge rv-badge-active">当前工作区</span>' : ''}
                    </div>
                    ${
                      isConfirming
                        ? `
                          <div class="rv-card-tools is-confirming">
                            <button type="button" class="rv-btn rv-btn-xs" data-action="cancel-remove">取消</button>
                            <button type="button" class="rv-btn rv-btn-danger rv-btn-xs" title="仅从看板隐藏，不删除本地文件" data-action="confirm-remove" data-path="${escapeHtml(repo.path)}">移除</button>
                          </div>
                        `
                        : `
                          <div class="rv-card-tools ${repo.pinned ? 'is-pinned' : ''}">
                            <button type="button" class="rv-mini-icon-btn ${repo.pinned ? 'pinned' : ''}" title="${repo.pinned ? '取消置顶' : '置顶仓库'}" data-action="toggle-pin" data-path="${escapeHtml(repo.path)}">${icon(repo.pinned ? 'starFill' : 'star', 'rv-icon-sm')}</button>
                            <button type="button" class="rv-mini-icon-btn danger" title="从看板移除" data-action="ask-remove" data-path="${escapeHtml(repo.path)}">${icon('close', 'rv-icon-sm')}</button>
                          </div>
                        `
                    }
                  </div>
                  ${
                    repo.exists
                      ? `
                        <div class="rv-card-meta">
                          ${
                            hasVer
                              ? `<span class="rv-badge rv-badge-ver rv-mono" title="来源: ${escapeHtml(verSource)}">${escapeHtml(verText)}</span>`
                              : '<span class="rv-hint">未标记版本</span>'
                          }
                          <span class="rv-meta-branch rv-mono" title="当前分支">
                            ${icon('gitBranch', 'rv-icon-sm')}
                            <span class="rv-meta-branch-text">${escapeHtml(repo.branch || '-')}</span>
                          </span>
                          ${
                            status.clean
                              ? '<span class="rv-meta-status clean"><span class="rv-dot"></span>干净</span>'
                              : `<span class="rv-meta-status dirty"><span class="rv-dot"></span>${status.total} 项改动</span>`
                          }
                          ${
                            repo.unreleasedCount > 0
                              ? `<span class="rv-meta-unreleased rv-tabular" title="自上次 Tag 后的提交数">· ${repo.unreleasedCount} 待发布</span>`
                              : ''
                          }
                        </div>
                        <div class="rv-commit-line">
                          <span class="rv-commit-msg">${
                            lastCommit ? escapeHtml(lastCommit.subject) : '尚无提交记录'
                          }</span>
                          <span class="rv-commit-time">${
                            lastCommit ? escapeHtml(formatRelativeTime(lastCommit.date)) : ''
                          }</span>
                        </div>
                      `
                      : `<div class="rv-badges"><span class="rv-badge rv-badge-err">${escapeHtml(repo.error || '不可访问')}</span></div>`
                  }
                </div>
              `;
            })
            .join('');

    return `
      <div class="rv-header">
        <div class="rv-title-wrap">
          <span class="rv-brand-icon">${icon('brand')}</span>
          <span class="rv-title">EasyGit</span>
          <span class="rv-count-badge">${state.repos.length}</span>
        </div>
        <div class="rv-actions">
          <button type="button" class="rv-btn ${
            state.importDrawerOpen ? 'rv-btn-outline-accent' : 'rv-btn-solid rv-btn-prominent'
          }" data-action="toggle-import-drawer">
            ${icon(state.importDrawerOpen ? 'close' : 'plus', 'rv-icon-sm')}
            <span>${state.importDrawerOpen ? '收起导入' : '导入 / 扫描'}</span>
          </button>
          <button type="button" class="rv-btn rv-btn-icon" title="刷新列表" data-action="refresh">
            <span class="${state.loading ? 'rv-spin' : ''}">${icon('refresh')}</span>
          </button>
        </div>
      </div>
      <div class="rv-body">
        ${renderImportDrawer()}
        <div class="rv-toolbar">
          <div class="rv-search-wrap">
            <span class="rv-search-icon">${icon('search', 'rv-icon-sm')}</span>
            <input id="rv-search-input" class="rv-search-input" type="text" placeholder="搜索仓库名、路径、分支或版本..." value="${escapeHtml(state.searchQuery)}" />
            ${
              state.searchQuery
                ? `<button type="button" class="rv-search-clear" title="清空搜索" data-action="clear-search">${icon('close', 'rv-icon-sm')}</button>`
                : ''
            }
          </div>
          <div class="rv-seg-tabs">
            <button type="button" class="rv-seg-tab ${state.filter === 'all' ? 'active' : ''}" data-action="set-filter" data-filter="all">全部 (${state.repos.length})</button>
            <button type="button" class="rv-seg-tab ${state.filter === 'dirty' ? 'active' : ''}" data-action="set-filter" data-filter="dirty">有改动</button>
            <button type="button" class="rv-seg-tab ${state.filter === 'pinned' ? 'active' : ''}" data-action="set-filter" data-filter="pinned">置顶</button>
          </div>
        </div>
        <div class="rv-card-list">${cardsHtml}</div>
      </div>
    `;
  }

  function renderBranchesAndHeatmapTab(repo, branches) {
    const rawBranches =
      state.branchTab === 'local'
        ? branches.local || []
        : state.branchTab === 'remote'
          ? branches.remote || []
          : (branches.local || []).concat(branches.remote || []);
    const bq = state.branchSearchQuery.trim().toLowerCase();
    const visibleBranches = rawBranches.filter((b) => {
      if (!bq) return true;
      return (
        String(b.name || '').toLowerCase().includes(bq) ||
        String(b.subject || '').toLowerCase().includes(bq)
      );
    });

    const branchCardHtml = `
      <div class="rv-section">
        <div class="rv-section-title">
          <span class="rv-section-title-left">${icon('gitBranch')}<span>Git 分支概览</span></span>
          <span class="rv-count-badge">本地 ${branches.localCount || 0} / 远程 ${branches.remoteCount || 0}</span>
        </div>
        <div class="rv-toolbar">
          <div class="rv-search-wrap">
            <span class="rv-search-icon">${icon('search', 'rv-icon-sm')}</span>
            <input id="rv-branch-search" class="rv-search-input" type="text" placeholder="筛选分支名或最新提交..." value="${escapeHtml(state.branchSearchQuery)}" />
            ${
              state.branchSearchQuery
                ? `<button type="button" class="rv-search-clear" title="清空" data-action="clear-branch-search">${icon('close', 'rv-icon-sm')}</button>`
                : ''
            }
          </div>
          <div class="rv-seg-tabs">
            <button type="button" class="rv-seg-tab ${state.branchTab === 'all' ? 'active' : ''}" data-action="set-branch-tab" data-tab="all">全部 (${branches.totalCount || 0})</button>
            <button type="button" class="rv-seg-tab ${state.branchTab === 'local' ? 'active' : ''}" data-action="set-branch-tab" data-tab="local">本地 (${branches.localCount || 0})</button>
            <button type="button" class="rv-seg-tab ${state.branchTab === 'remote' ? 'active' : ''}" data-action="set-branch-tab" data-tab="remote">远程 (${branches.remoteCount || 0})</button>
          </div>
        </div>
        ${
          visibleBranches.length > 0
            ? `
              <div class="rv-branch-list">
                ${visibleBranches
                  .map(
                    (b) => `
                      <div class="rv-branch-item ${b.isCurrent ? 'is-current' : ''}">
                        <div class="rv-branch-top">
                          <div class="rv-branch-name-wrap">
                            <span class="rv-branch-name rv-mono" title="${escapeHtml(b.name)}">${escapeHtml(b.name)}</span>
                            ${
                              b.isCurrent
                                ? '<span class="rv-badge rv-badge-active">当前</span>'
                                : `<span class="rv-badge">${b.kind === 'local' ? '本地' : '远程'}</span>`
                            }
                          </div>
                          <div class="rv-branch-actions">
                            <button type="button" class="rv-btn rv-btn-primary rv-btn-xs" data-action="new-chat-branch" data-branch="${escapeHtml(b.name)}" ${state.busyAction ? 'disabled' : ''}>
                              ${icon('chat', 'rv-icon-sm')}
                              <span>新建对话</span>
                            </button>
                            <button type="button" class="rv-btn rv-btn-xs" data-action="view-branch-commits" data-branch="${escapeHtml(b.name)}">看提交</button>
                          </div>
                        </div>
                        <div class="rv-branch-sub">
                          <span class="rv-branch-msg">${escapeHtml(b.subject || '暂无提交说明')}</span>
                          <span class="rv-actions">
                            ${
                              b.sha
                                ? `<button type="button" class="rv-sha-pill rv-mono" title="点击复制 SHA" data-action="copy-sha" data-sha="${escapeHtml(b.sha)}">${escapeHtml(b.sha)}</button>`
                                : ''
                            }
                            <span class="rv-tabular">${escapeHtml(formatRelativeTime(b.date))}</span>
                          </span>
                        </div>
                        ${
                          state.newChatGuide && state.newChatGuide.branch === b.name
                            ? `
                              <div class="rv-branch-guide">
                                <div class="rv-guide-title">
                                  ${icon('warn', 'rv-icon-sm')}
                                  <span>${
                                    state.newChatGuide.mode === 'needs_project'
                                      ? `「${escapeHtml(state.newChatGuide.name)}」尚未绑定到左侧「项目列表」`
                                      : '暂无法直接发起会话接口'
                                  }</span>
                                </div>
                                <span>${
                                  state.newChatGuide.mode === 'needs_project'
                                    ? state.newChatGuide.copied
                                      ? '已自动复制下方仓库路径到系统剪贴板。请点击左侧「项目列表」右上角文件夹图标添加该项目并发起首条对话，之后即可在此一键创建项目对话。'
                                      : '请先复制下方仓库路径，前往左侧「项目列表」添加该项目并发起首条对话。'
                                    : state.newChatGuide.copied
                                      ? '当前 Sidecar 未获取到会话接口凭据，已复制下方仓库路径，可去左侧手动创建。'
                                      : '当前 Sidecar 未获取到会话接口凭据，可复制下方仓库路径去左侧手动创建。'
                                }</span>
                                <div class="rv-guide-path rv-mono">${escapeHtml(state.newChatGuide.path)}</div>
                                <div class="rv-actions">
                                  <button type="button" class="rv-btn rv-btn-primary rv-btn-xs" data-action="copy-path-for-project">${
                                    state.newChatGuide.copied ? '再次复制路径' : '复制路径去新建项目'
                                  }</button>
                                  ${
                                    state.newChatGuide.mode === 'needs_project'
                                      ? `<button type="button" class="rv-btn rv-btn-xs" data-action="new-chat-fallback" data-branch="${escapeHtml(b.name)}" ${state.busyAction ? 'disabled' : ''}>改为新建独立对话</button>`
                                      : ''
                                  }
                                  <button type="button" class="rv-btn rv-btn-xs" data-action="close-new-chat-guide">关闭</button>
                                </div>
                              </div>
                            `
                            : ''
                        }
                      </div>
                    `
                  )
                  .join('')}
              </div>
            `
            : `<div class="rv-hint">${bq ? '没有匹配的分支名或提交记录。' : '当前分类暂无分支。'}</div>`
        }
        <div class="rv-hint-block">
          ${icon('shield', 'rv-icon-sm')}
          <span>只读展示本地与远程跟踪分支；发起对话不会自动切换 Git 分支或拉取远端。</span>
        </div>
      </div>
    `;

    return `<div class="rv-detail-stack">${branchCardHtml}${renderHeatmapSection(repo, branches)}</div>`;
  }

  function renderReleaseAndChangelogTab(repo, tags) {
    const verObj = getSelectedVersionObj(repo);
    const curVer = verObj.version;
    const files = repo.versionFiles || [];
    const canBump = Boolean(verObj.writable);
    const verPrefix = curVer ? `v${String(curVer).replace(/^v/, '')}` : '';
    const changelog = state.changelog || { commits: [], rangeLabel: '未发布改动', markdown: '' };
    const isMdCopied = state.copiedKey === 'changelog';

    return `
      <div class="rv-detail-stack">
        <div class="rv-release-grid">
          <div class="rv-section">
            <div class="rv-section-title">
              <span class="rv-section-title-left">${icon('tag')}<span>版本号管理</span></span>
              <span class="rv-badge rv-badge-ver rv-mono">${verPrefix ? escapeHtml(verPrefix) : '未检测到'}</span>
            </div>
            ${
              files.length > 0
                ? `
                  <div class="rv-row">
                    <span class="rv-hint">版本清单：</span>
                    <select id="rv-ver-file">
                      ${files
                        .map(
                          (f) =>
                            `<option value="${escapeHtml(f.file)}" ${
                              f.file === verObj.file ? 'selected' : ''
                            }>${escapeHtml(f.file)} (${escapeHtml(f.version)})</option>`
                        )
                        .join('')}
                    </select>
                  </div>
                `
                : '<div class="rv-hint">未检测到 package.json / plugin.json / pyproject.toml / Cargo.toml / pubspec.yaml / VERSION，可在右侧通过 Git Tag 管理版本。</div>'
            }
            <div class="rv-bump-grid">
              <button type="button" class="rv-bump-btn" data-action="bump" data-kind="patch" ${!canBump || state.busyAction ? 'disabled' : ''}>
                <span class="rv-bump-kind">Patch</span>
                <span class="rv-bump-preview rv-mono">${escapeHtml(computeBumpPreview(curVer, 'patch'))}</span>
              </button>
              <button type="button" class="rv-bump-btn" data-action="bump" data-kind="minor" ${!canBump || state.busyAction ? 'disabled' : ''}>
                <span class="rv-bump-kind">Minor</span>
                <span class="rv-bump-preview rv-mono">${escapeHtml(computeBumpPreview(curVer, 'minor'))}</span>
              </button>
              <button type="button" class="rv-bump-btn" data-action="bump" data-kind="major" ${!canBump || state.busyAction ? 'disabled' : ''}>
                <span class="rv-bump-kind">Major</span>
                <span class="rv-bump-preview rv-mono">${escapeHtml(computeBumpPreview(curVer, 'major'))}</span>
              </button>
            </div>
            <div class="rv-row">
              <input id="rv-custom-ver" class="rv-mono" type="text" placeholder="自定义 SemVer，如 1.2.0-rc.1" value="${escapeHtml(state.customVersionInput)}" ${!canBump ? 'disabled' : ''} />
              <button type="button" class="rv-btn" data-action="bump-custom" ${!canBump || state.busyAction ? 'disabled' : ''}>写入</button>
            </div>
            <div class="rv-hint-block">
              ${icon('shield', 'rv-icon-sm')}
              <span>仅修改本地版本文件，绝不自动执行 git commit 或 git push。</span>
            </div>
          </div>

          <div class="rv-section">
            <div class="rv-section-title">
              <span class="rv-section-title-left">${icon('tag')}<span>本地 Git Tag 管理</span></span>
              <span class="rv-count-badge">${repo.tagsCount || 0}</span>
            </div>
            <div class="rv-row">
              <input id="rv-tag-name" class="rv-mono" type="text" placeholder="Tag 名，如 v1.0.1" value="${escapeHtml(state.tagNameInput)}" />
              <button type="button" class="rv-btn rv-btn-solid" data-action="create-tag" ${state.busyAction ? 'disabled' : ''}>创建 Tag</button>
            </div>
            <input id="rv-tag-msg" type="text" placeholder="附注说明（可选，默认 Release <tag>）" value="${escapeHtml(state.tagMessageInput)}" />
            <div class="rv-hint-block">
              ${icon('shield', 'rv-icon-sm')}
              <span>仅在本地针对当前 HEAD 创建 annotated tag，绝不自动推送。</span>
            </div>
            ${
              tags.length > 0
                ? `
                  <div class="rv-tag-list">
                    ${tags
                      .map(
                        (t) => `
                          <div class="rv-tag-item">
                            <span class="rv-mono" style="font-weight:600">${escapeHtml(t.name)}</span>
                            <span class="rv-tag-meta">
                              ${
                                t.sha
                                  ? `<button type="button" class="rv-sha-pill rv-mono" title="点击复制 SHA" data-action="copy-sha" data-sha="${escapeHtml(t.sha)}">${escapeHtml(t.sha)}</button>`
                                  : ''
                              }
                              <span class="rv-hint rv-mono">${escapeHtml((t.date || '').slice(0, 10))}</span>
                              <button type="button" class="rv-btn rv-btn-xs" data-action="view-tag-changelog" data-tag="${escapeHtml(t.name)}">看日志</button>
                            </span>
                          </div>
                        `
                      )
                      .join('')}
                  </div>
                `
                : '<div class="rv-hint">暂无本地 Tag</div>'
            }
          </div>
        </div>

        <div class="rv-section" id="rv-changelog-section">
          <div class="rv-section-title">
            <span class="rv-section-title-left">${icon('history')}<span>变更日志</span></span>
            <button type="button" class="rv-btn ${isMdCopied ? 'rv-btn-primary' : ''}" data-action="copy-changelog" ${!changelog.markdown ? 'disabled' : ''}>
              ${icon(isMdCopied ? 'check' : 'copy', 'rv-icon-sm')}
              <span>${isMdCopied ? '已复制 Markdown' : '复制 Markdown'}</span>
            </button>
          </div>
          <div class="rv-row">
            <select id="rv-changelog-select">
              ${
                state.selectedChangelogBranch
                  ? `<option value="__branch__" selected>分支: ${escapeHtml(state.selectedChangelogBranch)}</option>`
                  : ''
              }
              <option value="unreleased" ${!state.selectedChangelogBranch && state.selectedChangelogTag === 'unreleased' ? 'selected' : ''}>未发布改动 (${repo.unreleasedCount || 0})</option>
              ${tags
                .map(
                  (t) =>
                    `<option value="${escapeHtml(t.name)}" ${
                      !state.selectedChangelogBranch && state.selectedChangelogTag === t.name ? 'selected' : ''
                    }>${escapeHtml(t.name)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="rv-hint">区间：${escapeHtml(changelog.rangeLabel || '')}</div>
          ${
            changelog.commits && changelog.commits.length > 0
              ? `
                <div class="rv-commit-list">
                  ${changelog.commits
                    .map(
                      (c) => `
                        <div class="rv-commit-item">
                          <div>${escapeHtml(c.subject)}</div>
                          <div class="rv-commit-item-meta">
                            <span>${escapeHtml(c.author)} · ${escapeHtml(formatRelativeTime(c.date))}</span>
                            ${
                              c.sha
                                ? `<button type="button" class="rv-sha-pill rv-mono" title="点击复制 SHA" data-action="copy-sha" data-sha="${escapeHtml(c.sha)}">${escapeHtml(c.sha)}</button>`
                                : ''
                            }
                          </div>
                        </div>
                      `
                    )
                    .join('')}
                </div>
              `
              : '<div class="rv-hint">该区间暂无新增提交</div>'
          }
        </div>
      </div>
    `;
  }

  function renderDetailView() {
    const repo = state.detail;
    if (!repo) {
      return `
        <div class="rv-header">
          <div class="rv-title-wrap">
            <button type="button" class="rv-btn" data-action="back-list">${icon('arrowLeft', 'rv-icon-sm')}<span>返回列表</span></button>
          </div>
        </div>
        <div class="rv-body"><div class="rv-empty">正在加载仓库详情...</div></div>
      `;
    }

    const verObj = getSelectedVersionObj(repo);
    const curVer = verObj.version;
    const status = repo.status || { clean: true, staged: 0, modified: 0, untracked: 0, total: 0 };
    const onboard = repo.onboard || { hasRules: false, isolated: false };
    const tags = repo.tags || [];
    const branches = repo.branches || { local: [], remote: [], localCount: 0, remoteCount: 0, totalCount: 0 };

    const onboardBadge = onboard.hasRules
      ? onboard.isolated
        ? '<span class="rv-badge rv-badge-clean">已接入且本地隔离</span>'
        : '<span class="rv-badge rv-badge-dirty">已接入（未写 exclude）</span>'
      : '<span class="rv-badge">未运行 onboard-repo</span>';

    const detailTabs = [
      { id: 'branches', label: `分支与热力图 (${branches.totalCount || 0})`, iconName: 'gitBranch' },
      { id: 'release', label: '版本 · Tag · 日志', iconName: 'tag' },
    ];

    const tabContentHtml =
      state.detailTab === 'release'
        ? renderReleaseAndChangelogTab(repo, tags)
        : renderBranchesAndHeatmapTab(repo, branches);

    const pathCopied = state.copiedKey === 'path';

    return `
      <div class="rv-header">
        <div class="rv-title-wrap">
          <button type="button" class="rv-btn" data-action="back-list">${icon('arrowLeft', 'rv-icon-sm')}<span>返回</span></button>
          <span class="rv-title" title="${escapeHtml(repo.name)}">${escapeHtml(repo.name)}</span>
          ${
            curVer
              ? `<button type="button" class="rv-badge rv-badge-ver rv-badge-btn rv-mono" title="跳转到版本管理" data-action="set-detail-tab" data-tab="release">${escapeHtml(`v${String(curVer).replace(/^v/, '')}`)}</button>`
              : ''
          }
        </div>
        <div class="rv-actions">
          <button type="button" class="rv-btn rv-btn-icon" title="刷新详情" data-action="refresh-detail">
            <span class="${state.loading ? 'rv-spin' : ''}">${icon('refresh')}</span>
          </button>
        </div>
      </div>
      <div class="rv-body">
        <div class="rv-overview-card">
          <div class="rv-badges">
            <span class="rv-badge rv-mono">${icon('gitBranch', 'rv-icon-sm')}<span>${escapeHtml(repo.branch || '-')}</span></span>
            ${
              status.clean
                ? '<span class="rv-badge rv-badge-clean"><span class="rv-dot"></span>工作区干净</span>'
                : `<span class="rv-badge rv-badge-dirty"><span class="rv-dot"></span>已暂存 ${status.staged} / 修改 ${status.modified} / 未追踪 ${status.untracked}</span>`
            }
            ${
              repo.ahead > 0 || repo.behind > 0
                ? `<span class="rv-badge rv-mono">↑${repo.ahead} ↓${repo.behind}</span>`
                : ''
            }
            ${
              repo.unreleasedCount > 0
                ? `<button type="button" class="rv-badge rv-badge-btn rv-tabular" title="查看未发布提交" data-action="jump-unreleased-changelog">${repo.unreleasedCount} 待发布</button>`
                : ''
            }
            ${onboardBadge}
          </div>
          <button type="button" class="rv-path-bar" title="点击复制仓库路径" data-action="copy-path">
            <span class="rv-path-text rv-mono">${escapeHtml(repo.path)}</span>
            <span class="rv-path-copy ${pathCopied ? 'copied' : ''}">
              ${icon(pathCopied ? 'check' : 'copy', 'rv-icon-sm')}
              <span>${pathCopied ? '已复制' : '复制'}</span>
            </span>
          </button>
        </div>

        <div class="rv-detail-nav">
          <div class="rv-seg-tabs" role="tablist">
            ${detailTabs
              .map(
                (t) => `
                  <button type="button" role="tab" aria-selected="${state.detailTab === t.id}" class="rv-seg-tab ${
                    state.detailTab === t.id ? 'active' : ''
                  }" data-action="set-detail-tab" data-tab="${t.id}">
                    ${icon(t.iconName, 'rv-icon-sm')}
                    <span>${t.label}</span>
                  </button>
                `
              )
              .join('')}
          </div>
        </div>

        ${tabContentHtml}
      </div>
    `;
  }

  function renderHeatmapSection(repo, branches) {
    const hm = state.heatmap;
    const localList = (branches && branches.local) || [];
    const remoteList = (branches && branches.remote) || [];
    const selectedBranch = state.heatmapBranch || (repo && repo.branch) || 'HEAD';

    const branchSelectHtml = `
      <select id="rv-heatmap-branch" aria-label="选择改动热力图分支">
        <optgroup label="本地分支">
          <option value="__all__" ${selectedBranch === '__all__' ? 'selected' : ''}>全部本地分支汇总</option>
          ${localList
            .map(
              (b) =>
                `<option value="${escapeHtml(b.name)}" ${
                  selectedBranch === b.name ? 'selected' : ''
                }>${escapeHtml(b.name)}${b.isCurrent ? ' (当前)' : ''}</option>`
            )
            .join('')}
        </optgroup>
        ${
          remoteList.length > 0
            ? `
              <optgroup label="远程跟踪分支">
                ${remoteList
                  .map(
                    (b) =>
                      `<option value="${escapeHtml(b.name)}" ${
                        selectedBranch === b.name ? 'selected' : ''
                      }>${escapeHtml(b.name)}</option>`
                  )
                  .join('')}
              </optgroup>
            `
            : ''
        }
      </select>
    `;

    const rangePillsHtml = `
      <div class="rv-seg-tabs">
        <button type="button" class="rv-seg-tab ${state.heatmapDays === 90 ? 'active' : ''}" data-action="set-hm-days" data-days="90">近 3 月</button>
        <button type="button" class="rv-seg-tab ${state.heatmapDays === 180 ? 'active' : ''}" data-action="set-hm-days" data-days="180">近 6 月</button>
        <button type="button" class="rv-seg-tab ${state.heatmapDays === 365 ? 'active' : ''}" data-action="set-hm-days" data-days="365">近 1 年</button>
      </div>
    `;

    if (!hm || !Array.isArray(hm.cells) || hm.cells.length === 0) {
      return `
        <div class="rv-section">
          <div class="rv-section-title">
            <span class="rv-section-title-left">${icon('activity')}<span>改动热力图</span></span>
            <span class="rv-count-badge">加载中</span>
          </div>
          <div class="rv-hm-controls">${branchSelectHtml}${rangePillsHtml}</div>
          <div class="rv-hint">正在统计分支文件与代码行改动...</div>
        </div>
      `;
    }

    const totalWeeks = Math.ceil(hm.cells.length / 7);
    const monthLabels = [];
    let lastPlacedCol = -4;
    for (let w = 0; w < totalWeeks; w += 1) {
      const startIdx = w * 7;
      const endIdx = Math.min(startIdx + 7, hm.cells.length);
      let firstOfMonth = null;
      for (let i = startIdx; i < endIdx; i += 1) {
        if (hm.cells[i].date.endsWith('-01')) {
          firstOfMonth = hm.cells[i];
          break;
        }
      }
      const targetCell = firstOfMonth || (w === 0 ? hm.cells[0] : null);
      if (targetCell && w - lastPlacedCol >= 3) {
        const monthNum = parseInt(targetCell.date.slice(5, 7), 10);
        monthLabels.push(`<span class="rv-hm-month-label" style="grid-column:${w + 1}">${monthNum}月</span>`);
        lastPlacedCol = w;
      }
    }

    const selectedDate =
      typeof state.heatmapSelectedCell === 'string'
        ? state.heatmapSelectedCell
        : state.heatmapSelectedCell && state.heatmapSelectedCell.date
          ? state.heatmapSelectedCell.date
          : null;

    const cellsHtml = hm.cells
      .map((cell) => {
        const isSelected = selectedDate === cell.date;
        const ariaLabel =
          cell.count > 0
            ? `${cell.date}：${cell.count} 次改动`
            : `${cell.date}：无改动`;
        return `<button type="button" class="rv-hm-cell lv-${cell.level}${cell.inWindow ? '' : ' out-window'}${
          isSelected ? ' selected' : ''
        }" data-action="select-hm-day" data-date="${escapeHtml(cell.date)}" data-count="${cell.count}" data-hm-date="${escapeHtml(
          cell.date
        )}" data-hm-count="${cell.count}" data-hm-ins="${cell.insertions || 0}" data-hm-del="${
          cell.deletions || 0
        }" aria-label="${escapeHtml(ariaLabel)}"></button>`;
      })
      .join('');

    const selectedCellObj = selectedDate ? hm.cells.find((c) => c.date === selectedDate) : null;
    const recentDays = Array.isArray(hm.recentActiveDays) ? hm.recentActiveDays : [];

    const sideDetailHtml = selectedCellObj
      ? `
        <div class="rv-hm-side-header">
          <span class="rv-mono">${escapeHtml(selectedCellObj.date)} 改动明细</span>
          <button type="button" class="rv-btn rv-btn-xs" data-action="clear-hm-day">返回最近</button>
        </div>
        <div class="rv-badges">
          <span class="rv-badge rv-mono">${selectedCellObj.count} 文件改动</span>
          <span class="rv-badge">已提交 ${selectedCellObj.committedFiles || 0}</span>
          ${
            selectedCellObj.dirtyFiles > 0
              ? `<span class="rv-badge rv-badge-dirty">未提交 ${selectedCellObj.dirtyFiles}</span>`
              : ''
          }
          <span class="rv-badge">${selectedCellObj.commits || 0} 次提交</span>
          <span class="rv-badge rv-mono"><span class="rv-ins">+${selectedCellObj.insertions || 0}</span> <span class="rv-del">-${selectedCellObj.deletions || 0}</span></span>
        </div>
        ${
          Array.isArray(selectedCellObj.samples) && selectedCellObj.samples.length > 0
            ? `
              <div class="rv-hint">当日未提交改动文件抽样：</div>
              <div class="rv-hm-sample-list">
                ${selectedCellObj.samples
                  .map((p) => `<div class="rv-hm-sample rv-mono" title="${escapeHtml(p)}">${escapeHtml(p)}</div>`)
                  .join('')}
              </div>
            `
            : ''
        }
      `
      : `
        <div class="rv-hm-side-header">
          <span>最近改动日</span>
          <span class="rv-hint">悬停预览 · 点击明细</span>
        </div>
        ${
          recentDays.length > 0
            ? `
              <div class="rv-hm-day-list">
                ${recentDays
                  .slice(0, 5)
                  .map(
                    (d) => `
                      <button type="button" class="rv-hm-day-row" data-action="select-hm-day" data-date="${escapeHtml(
                        d.date
                      )}" data-count="${d.count}">
                        <span class="rv-mono">${escapeHtml(d.date)}</span>
                        <span class="rv-mono">${d.count} 文件${
                          d.dirtyFiles > 0 ? ` · ${d.dirtyFiles} 未提交` : ''
                        }</span>
                      </button>
                    `
                  )
                  .join('')}
              </div>
            `
            : '<div class="rv-hint">该时间范围内暂无文件改动</div>'
        }
      `;

    return `
      <div class="rv-section">
        <div class="rv-section-title">
          <span class="rv-section-title-left">${icon('activity')}<span>改动热力图</span></span>
          <span class="rv-actions">
            ${
              hm.totalDirtyFiles > 0
                ? `<span class="rv-badge rv-badge-dirty">含 ${hm.totalDirtyFiles} 未提交</span>`
                : ''
            }
            <span class="rv-count-badge">共 ${hm.totalChanges || 0} 文件 · 活跃 ${hm.activeDays || 0} 天</span>
          </span>
        </div>
        <div class="rv-hm-controls">
          ${branchSelectHtml}
          ${rangePillsHtml}
        </div>
        <div class="rv-hm-layout" style="--hm-weeks:${totalWeeks}">
          <div class="rv-hm-main">
            <div class="rv-hm-wrap">
              <div class="rv-hm-weekdays">
                <span></span>
                <span>一</span>
                <span></span>
                <span>三</span>
                <span></span>
                <span>五</span>
                <span></span>
              </div>
              <div class="rv-hm-scroll" id="rv-hm-scroll">
                <div class="rv-hm-months">${monthLabels.join('')}</div>
                <div class="rv-hm-grid">${cellsHtml}</div>
              </div>
            </div>
            <div class="rv-hm-footer">
              <span>${
                hm.includesWorkingTree
                  ? '统计口径：分支已提交文件 + 当前工作区未提交文件（按文件修改日期）'
                  : '统计口径：远程分支历史提交涉及的改动文件数'
              }</span>
              <span class="rv-hm-legend">
                <span>少</span>
                <i class="rv-hm-legend-box lv-0"></i>
                <i class="rv-hm-legend-box lv-1"></i>
                <i class="rv-hm-legend-box lv-2"></i>
                <i class="rv-hm-legend-box lv-3"></i>
                <i class="rv-hm-legend-box lv-4"></i>
                <span>多</span>
              </span>
            </div>
          </div>
          <div class="rv-hm-side">
            <div class="rv-hm-kpi-grid">
              <div class="rv-hm-kpi">
                <span class="rv-hm-kpi-label">改动文件</span>
                <span class="rv-hm-kpi-val rv-mono">${hm.totalChanges || 0}</span>
                <span class="rv-hm-kpi-sub">已提交 ${hm.totalCommittedFiles || 0} · 未提交 ${hm.totalDirtyFiles || 0}</span>
              </div>
              <div class="rv-hm-kpi">
                <span class="rv-hm-kpi-label">代码行变动</span>
                <span class="rv-hm-kpi-val rv-mono"><span class="rv-ins">+${hm.totalInsertions || 0}</span> <span class="rv-del">-${hm.totalDeletions || 0}</span></span>
                <span class="rv-hm-kpi-sub">${hm.totalCommits || 0} 次提交</span>
              </div>
              <div class="rv-hm-kpi">
                <span class="rv-hm-kpi-label">活跃 / 连续</span>
                <span class="rv-hm-kpi-val rv-mono">${hm.activeDays || 0} 天</span>
                <span class="rv-hm-kpi-sub">当前 ${hm.currentStreak || 0} · 最长 ${hm.longestStreak || 0} 天</span>
              </div>
              <div class="rv-hm-kpi">
                <span class="rv-hm-kpi-label">单日峰值</span>
                <span class="rv-hm-kpi-val rv-mono">${hm.maxPerDay || 0} 文件</span>
                <span class="rv-hm-kpi-sub">${hm.days || 365} 天窗口</span>
              </div>
            </div>
            ${sideDetailHtml}
          </div>
        </div>
      </div>
    `;
  }

  function hideHmTooltip() {
    const tip = document.getElementById('rv-hm-tooltip');
    if (tip) tip.hidden = true;
  }

  function render() {
    const root = document.getElementById('app');
    if (!root) return;

    const existingHmScroll = document.getElementById('rv-hm-scroll');
    const prevScrollLeft = existingHmScroll ? existingHmScroll.scrollLeft : null;

    const toastIconName =
      state.toast && state.toast.kind === 'warning'
        ? 'warn'
        : state.toast && state.toast.kind === 'error'
          ? 'close'
          : 'check';

    const toastHtml = state.toast
      ? `<div class="rv-toast ${escapeHtml(state.toast.kind)}" role="alert">
           <span class="rv-toast-body">
             ${icon(toastIconName, 'rv-icon-sm')}
             <span>${escapeHtml(state.toast.message)}</span>
           </span>
           <button type="button" class="rv-toast-close" title="关闭提示" data-action="dismiss-toast">${icon('close', 'rv-icon-sm')}</button>
         </div>`
      : '';

    const tooltipHtml = '<div id="rv-hm-tooltip" class="rv-hm-tooltip" hidden></div>';

    root.innerHTML = (state.view === 'detail' ? renderDetailView() : renderListView()) + toastHtml + tooltipHtml;

    const hmScroll = document.getElementById('rv-hm-scroll');
    if (hmScroll) {
      if (state.hmScrollToEnd || prevScrollLeft === null) {
        hmScroll.scrollLeft = hmScroll.scrollWidth;
        state.hmScrollToEnd = false;
      } else {
        hmScroll.scrollLeft = prevScrollLeft;
      }
    }
  }

  function isUserTyping() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  function focusEndById(id) {
    const el = document.getElementById(id);
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }

  function scrollToChangelog() {
    const sec = document.getElementById('rv-changelog-section');
    if (sec && sec.scrollIntoView) {
      sec.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function setupListeners() {
    const root = document.getElementById('app');
    if (!root) return;

    root.addEventListener('mouseover', (e) => {
      const cell = e.target && e.target.closest ? e.target.closest('[data-hm-date]') : null;
      const tip = document.getElementById('rv-hm-tooltip');
      if (!cell || !tip) return;
      const dt = cell.getAttribute('data-hm-date') || '';
      const cnt = Number(cell.getAttribute('data-hm-count') || '0');
      const ins = Number(cell.getAttribute('data-hm-ins') || '0');
      const del = Number(cell.getAttribute('data-hm-del') || '0');
      const countPart =
        cnt > 0
          ? `<span style="color:var(--rv-accent-ink);font-weight:600">${cnt} 次改动</span>${
              ins > 0 || del > 0
                ? ` <span class="rv-mono"><span class="rv-ins">+${ins}</span> <span class="rv-del">-${del}</span></span>`
                : ''
            }`
          : '<span style="color:var(--rv-muted)">无改动</span>';
      tip.innerHTML = `<span class="rv-mono">${escapeHtml(dt)}</span> · ${countPart}`;
      const rect = cell.getBoundingClientRect();
      const left = Math.min(window.innerWidth - 95, Math.max(95, rect.left + rect.width / 2));
      tip.style.left = `${left}px`;
      tip.style.top = `${Math.max(32, rect.top - 6)}px`;
      tip.hidden = false;
    });

    root.addEventListener('mouseout', (e) => {
      const cell = e.target && e.target.closest ? e.target.closest('[data-hm-date]') : null;
      if (!cell) return;
      const next = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('[data-hm-date]') : null;
      if (!next) hideHmTooltip();
    });

    root.addEventListener('scroll', hideHmTooltip, true);

    root.addEventListener('input', (e) => {
      const t = e.target;
      if (!t) return;
      if (t.id === 'rv-search-input') {
        state.searchQuery = t.value;
        render();
        focusEndById('rv-search-input');
      } else if (t.id === 'rv-branch-search') {
        state.branchSearchQuery = t.value;
        render();
        focusEndById('rv-branch-search');
      } else if (t.id === 'rv-quick-import') {
        state.quickImportInput = t.value;
        const row = document.getElementById('rv-clone-dir-row');
        if (row) {
          row.hidden = !isGitUrl(t.value);
        }
      } else if (t.id === 'rv-clone-dir' || t.id === 'rv-github-clone-dir') {
        state.cloneTargetDir = t.value;
      } else if (t.id === 'rv-github-owner') {
        state.githubOwnerInput = t.value;
      } else if (t.id === 'rv-github-token') {
        state.githubTokenInput = t.value;
      } else if (t.id === 'rv-github-filter') {
        state.githubFilterText = t.value;
        render();
        focusEndById('rv-github-filter');
      } else if (t.id === 'rv-custom-ver') {
        state.customVersionInput = t.value;
      } else if (t.id === 'rv-tag-name') {
        state.tagNameInput = t.value;
      } else if (t.id === 'rv-tag-msg') {
        state.tagMessageInput = t.value;
      }
    });

    root.addEventListener('change', (e) => {
      const t = e.target;
      if (!t) return;
      if (t.id === 'rv-ver-file' && state.detail) {
        state.selectedVersionFile = t.value;
        const verObj = getSelectedVersionObj(state.detail);
        if (verObj.version) {
          state.tagNameInput = `v${String(verObj.version).replace(/^v/, '')}`;
        }
        render();
      } else if (t.id === 'rv-changelog-select' && state.detail) {
        if (t.value === '__branch__') return;
        state.selectedChangelogBranch = '';
        state.selectedChangelogTag = t.value;
        void loadChangelog(state.detail.path, state.selectedChangelogTag, false, '');
      } else if (t.id === 'rv-heatmap-branch' && state.detail) {
        state.heatmapBranch = t.value;
        state.heatmapSelectedCell = null;
        state.hmScrollToEnd = true;
        void loadHeatmap(state.detail.path, state.heatmapBranch, state.heatmapDays, false);
      } else if (t.id === 'rv-github-proto') {
        state.githubCloneProtocol = t.value === 'ssh' ? 'ssh' : 'https';
      }
    });

    root.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const t = e.target;
      if (!t) return;
      if (t.id === 'rv-quick-import' || t.id === 'rv-clone-dir') void handleQuickImport();
      else if (t.id === 'rv-github-owner' || t.id === 'rv-github-token') void handleGithubScan();
      else if (t.id === 'rv-custom-ver') void handleBump('custom');
      else if (t.id === 'rv-tag-name' || t.id === 'rv-tag-msg') void handleCreateTag();
    });

    root.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const repoPath = btn.getAttribute('data-path');

      if (action === 'toggle-pin' || action === 'ask-remove' || action === 'cancel-remove' || action === 'confirm-remove') {
        e.stopPropagation();
      }

      if (action === 'refresh') {
        void loadRepos(false);
      } else if (action === 'toggle-import-drawer') {
        state.importDrawerOpen = !state.importDrawerOpen;
        if (state.importDrawerOpen && state.importTab === 'github' && state.githubRepos === null) {
          void handleGithubScan();
        } else {
          render();
        }
      } else if (action === 'open-import-drawer') {
        state.importDrawerOpen = true;
        render();
      } else if (action === 'set-import-tab') {
        const nextTab = btn.getAttribute('data-tab') || 'local';
        state.importTab = nextTab;
        if (nextTab === 'github' && state.githubRepos === null && !state.githubScanning) {
          void handleGithubScan();
        } else {
          render();
        }
      } else if (action === 'clear-search') {
        state.searchQuery = '';
        render();
        focusEndById('rv-search-input');
      } else if (action === 'clear-github-filter') {
        state.githubFilterText = '';
        render();
        focusEndById('rv-github-filter');
      } else if (action === 'clear-branch-search') {
        state.branchSearchQuery = '';
        render();
        focusEndById('rv-branch-search');
      } else if (action === 'pick-folder') {
        void handlePickFolder();
      } else if (action === 'discover-local') {
        void handleDiscoverLocal();
      } else if (action === 'submit-quick-import') {
        void handleQuickImport();
      } else if (action === 'import-all-discovered' && Array.isArray(state.discoveredCandidates)) {
        void handleImportBatch(state.discoveredCandidates.map((c) => c.path));
      } else if (action === 'import-one-discovered' && repoPath) {
        void handleImportBatch([repoPath]);
      } else if (action === 'close-discovered') {
        state.discoveredCandidates = null;
        render();
      } else if (action === 'run-github-scan') {
        void handleGithubScan();
      } else if (action === 'toggle-github-token') {
        state.githubShowTokenInput = !state.githubShowTokenInput;
        render();
      } else if (action === 'set-github-filter') {
        state.githubStatusFilter = btn.getAttribute('data-filter') || 'all';
        render();
      } else if (action === 'import-github-local' && repoPath) {
        void handleImportGithubLocal([repoPath]);
      } else if (action === 'import-all-github-local' && Array.isArray(state.githubRepos)) {
        const paths = state.githubRepos
          .filter((r) => r.localStatus === 'cloned' && r.localPath)
          .map((r) => r.localPath);
        void handleImportGithubLocal(paths);
      } else if (action === 'clone-github-repo') {
        const fullName = btn.getAttribute('data-fullname') || '';
        if (fullName) void handleCloneGithubRepo(fullName);
      } else if (action === 'set-filter') {
        state.filter = btn.getAttribute('data-filter') || 'all';
        render();
      } else if (action === 'set-detail-tab') {
        state.detailTab = btn.getAttribute('data-tab') || 'branches';
        if (state.detailTab === 'branches') state.hmScrollToEnd = true;
        render();
      } else if (action === 'set-branch-tab') {
        state.branchTab = btn.getAttribute('data-tab') || 'all';
        render();
      } else if (action === 'set-hm-days' && state.detail) {
        const days = Number(btn.getAttribute('data-days')) || 365;
        state.heatmapDays = days;
        state.heatmapSelectedCell = null;
        state.hmScrollToEnd = true;
        void loadHeatmap(state.detail.path, state.heatmapBranch, state.heatmapDays, false);
      } else if (action === 'select-hm-day') {
        const dt = btn.getAttribute('data-date') || '';
        const cnt = Number(btn.getAttribute('data-count') || '0');
        const curDate =
          typeof state.heatmapSelectedCell === 'string'
            ? state.heatmapSelectedCell
            : state.heatmapSelectedCell && state.heatmapSelectedCell.date;
        if (curDate === dt) {
          state.heatmapSelectedCell = null;
        } else {
          state.heatmapSelectedCell = { date: dt, count: cnt };
        }
        render();
      } else if (action === 'clear-hm-day') {
        state.heatmapSelectedCell = null;
        render();
      } else if (action === 'new-chat-branch' && state.detail) {
        const br = btn.getAttribute('data-branch') || '';
        void handleNewChat(br, false);
      } else if (action === 'new-chat-fallback' && state.detail) {
        const br = btn.getAttribute('data-branch') || '';
        void handleNewChat(br, true);
      } else if (action === 'copy-path-for-project' && state.detail) {
        const p = (state.newChatGuide && state.newChatGuide.path) || state.detail.path;
        void copyText(p, '已复制仓库路径，请在左侧「项目列表」添加该项目后再点新建对话');
      } else if (action === 'close-new-chat-guide') {
        state.newChatGuide = null;
        render();
      } else if (action === 'dismiss-toast') {
        if (toastTimer) {
          clearTimeout(toastTimer);
          toastTimer = null;
        }
        state.toast = null;
        render();
      } else if (action === 'view-branch-commits' && state.detail) {
        const br = btn.getAttribute('data-branch') || '';
        if (!br) return;
        state.selectedChangelogBranch = br;
        state.detailTab = 'release';
        void loadChangelog(state.detail.path, '', false, br).then(scrollToChangelog);
      } else if (action === 'view-tag-changelog' && state.detail) {
        const tag = btn.getAttribute('data-tag') || '';
        if (!tag) return;
        state.selectedChangelogBranch = '';
        state.selectedChangelogTag = tag;
        state.detailTab = 'release';
        void loadChangelog(state.detail.path, tag, false, '').then(scrollToChangelog);
      } else if (action === 'jump-unreleased-changelog' && state.detail) {
        state.selectedChangelogBranch = '';
        state.selectedChangelogTag = 'unreleased';
        state.detailTab = 'release';
        void loadChangelog(state.detail.path, 'unreleased', false, '').then(scrollToChangelog);
      } else if (action === 'toggle-pin' && repoPath) {
        const repo = state.repos.find((r) => r.path === repoPath);
        if (repo) void handleTogglePin(repo);
      } else if (action === 'ask-remove' && repoPath) {
        state.confirmRemovePath = state.confirmRemovePath === repoPath ? null : repoPath;
        render();
      } else if (action === 'cancel-remove') {
        state.confirmRemovePath = null;
        render();
      } else if (action === 'confirm-remove' && repoPath) {
        void handleRemoveRepo(repoPath);
      } else if (action === 'open-detail' && repoPath) {
        state.view = 'detail';
        state.selectedPath = repoPath;
        state.detail = null;
        void loadDetail(repoPath, false);
      } else if (action === 'back-list') {
        state.view = 'list';
        state.selectedPath = null;
        state.detail = null;
        void loadRepos(true);
      } else if (action === 'refresh-detail' && state.detail) {
        void loadDetail(state.detail.path, true);
      } else if (action === 'copy-path' && state.detail) {
        void copyText(state.detail.path, '已复制仓库路径', 'path');
      } else if (action === 'copy-sha') {
        const sha = btn.getAttribute('data-sha') || '';
        if (sha) void copyText(sha, `已复制提交哈希 ${sha}`);
      } else if (action === 'bump') {
        void handleBump(btn.getAttribute('data-kind'));
      } else if (action === 'bump-custom') {
        void handleBump('custom');
      } else if (action === 'create-tag') {
        void handleCreateTag();
      } else if (action === 'copy-changelog' && state.changelog && state.changelog.markdown) {
        void copyText(state.changelog.markdown, '已复制 Markdown 变更日志', 'changelog');
      }
    });

    window.addEventListener('message', (event) => {
      const data = event && event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'theme-change') {
        applyThemeVariables(data.payload && data.payload.cssVariables);
        return;
      }
      if (data.type === 'workspace-change') {
        const uris = data.payload && data.payload.workspaceUris;
        const nextWorkspace = Array.isArray(uris) && uris.length > 0 ? String(uris[0] || '') : '';
        if (nextWorkspace !== currentWorkspace) {
          currentWorkspace = nextWorkspace;
          void loadRepos(true);
        }
      }
    });

    setInterval(() => {
      if (document.hidden || isUserTyping() || state.busyAction || state.pickingFolder || state.discovering || state.cloning || state.githubScanning) return;
      if (state.view === 'list' && !state.confirmRemovePath && !state.importDrawerOpen) {
        void loadRepos(true);
      } else if (state.view === 'detail' && state.selectedPath) {
        void loadDetail(state.selectedPath, true);
      }
    }, 15000);
  }

  function boot() {
    setupListeners();
    render();
    void loadRepos(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
