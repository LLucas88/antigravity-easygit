/* global window, document, fetch, URLSearchParams, navigator */
(function () {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token') || '';
  let currentWorkspace = params.get('workspace') || '';

  const state = {
    view: 'list', // 'list' | 'detail'
    repos: [],
    activeWorkspace: null,
    selectedPath: null,
    detail: null,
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
    quickImportInput: '',
    cloneTargetDir: '',
    defaultCloneDir: '',
    discoveredCandidates: null,
    discovering: false,
    pickingFolder: false,
    cloning: false,
    newChatGuide: null,
    confirmRemovePath: null,
    selectedVersionFile: '',
    customVersionInput: '',
    tagNameInput: '',
    tagMessageInput: '',
    loading: false,
    busyAction: false,
    toast: null,
  };

  let toastTimer = null;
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
    const duration = level === 'warning' || level === 'error' ? 5500 : 3500;
    toastTimer = setTimeout(() => {
      state.toast = null;
      render();
    }, duration);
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

  async function copyText(text, okMessage) {
    try {
      await apiFetch('/api/clipboard', {
        method: 'POST',
        headers: buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ text: String(text || '') }),
      });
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
      showToast(okMessage || '已复制', 'success');
    } catch {
      showToast('复制失败，请手动选中路径复制', 'error');
    }
  }

  function renderListView() {
    const filtered = getFilteredRepos();
    const showCloneRow = isGitUrl(state.quickImportInput);
    const candidates = state.discoveredCandidates;

    const discoverBoxHtml = Array.isArray(candidates)
      ? `
        <div class="rv-discover-box">
          <div class="rv-discover-head">
            <span>发现 ${candidates.length} 个未导入的本机仓库</span>
            <span class="rv-actions">
              ${
                candidates.length > 0
                  ? `<button type="button" class="rv-btn rv-btn-primary rv-btn-xs" data-action="import-all-discovered" ${state.busyAction ? 'disabled' : ''}>一键导入全部</button>`
                  : ''
              }
              <button type="button" class="rv-btn rv-btn-xs" data-action="close-discovered">收起</button>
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
                              <span class="rv-badge rv-mono">${escapeHtml(c.branch || '-')}</span>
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
        </div>
      `
      : '';

    const importCardHtml = `
      <div class="rv-import-card">
        <div class="rv-import-head">
          <span class="rv-import-title">一键导入 Git 仓库</span>
          <span class="rv-hint">选择本地目录、自动发现或粘贴路径 / URL</span>
        </div>
        <div class="rv-import-actions">
          <button type="button" class="rv-btn rv-btn-primary" data-action="pick-folder" ${state.busyAction ? 'disabled' : ''}>
            ${state.pickingFolder ? '正在选择文件夹...' : '选择文件夹导入'}
          </button>
          <button type="button" class="rv-btn" data-action="discover-local" ${state.busyAction ? 'disabled' : ''}>
            ${state.discovering ? '正在扫描本机...' : '一键扫描本机'}
          </button>
        </div>
        <div class="rv-row">
          <input id="rv-quick-import" type="text" placeholder="粘贴本地仓库路径（支持 ~）或 Git URL（https://... / git@...）" value="${escapeHtml(state.quickImportInput)}" />
          <button type="button" class="rv-btn rv-btn-primary" data-action="submit-quick-import" ${state.busyAction ? 'disabled' : ''}>
            ${state.cloning ? '克隆中...' : '一键导入'}
          </button>
        </div>
        <div class="rv-clone-row" id="rv-clone-dir-row" ${showCloneRow ? '' : 'hidden'}>
          <span>克隆到目录：</span>
          <input id="rv-clone-dir" class="rv-mono" type="text" placeholder="默认项目目录" value="${escapeHtml(state.cloneTargetDir || state.defaultCloneDir)}" />
        </div>
        ${discoverBoxHtml}
      </div>
    `;

    const cardsHtml =
      filtered.length === 0
        ? `<div class="rv-empty">${
            state.repos.length === 0
              ? '暂无已纳管仓库，可使用上方「一键导入 Git 仓库」快速添加。'
              : '没有符合当前筛选条件的仓库。'
          }</div>`
        : filtered
            .map((repo) => {
              const verText = repo.version && repo.version.version ? `v${String(repo.version.version).replace(/^v/, '')}` : '未标记版本';
              const verSource = repo.version && repo.version.source !== 'none' ? repo.version.source : '无版本文件';
              const status = repo.status || { clean: true, total: 0 };
              const lastCommit = repo.lastCommit;
              const isConfirming = state.confirmRemovePath === repo.path;

              return `
                <div class="rv-card ${repo.isActive ? 'active-ws' : ''}" data-action="open-detail" data-path="${escapeHtml(repo.path)}">
                  <div class="rv-card-top">
                    <div class="rv-card-title-group">
                      <span class="rv-repo-name" title="${escapeHtml(repo.path)}">${escapeHtml(repo.name)}</span>
                      ${repo.isActive ? '<span class="rv-badge rv-badge-active">当前</span>' : ''}
                    </div>
                    <div class="rv-card-tools">
                      <button type="button" class="rv-mini-icon-btn ${repo.pinned ? 'pinned' : ''}" title="${repo.pinned ? '取消置顶' : '置顶仓库'}" data-action="toggle-pin" data-path="${escapeHtml(repo.path)}">${repo.pinned ? '★' : '☆'}</button>
                      <button type="button" class="rv-mini-icon-btn" title="从看板移除" data-action="ask-remove" data-path="${escapeHtml(repo.path)}">✕</button>
                    </div>
                  </div>
                  ${
                    repo.exists
                      ? `
                        <div class="rv-badges">
                          <span class="rv-badge rv-badge-ver rv-mono" title="来源: ${escapeHtml(verSource)}">${escapeHtml(verText)}</span>
                          <span class="rv-badge rv-mono" title="当前分支">${escapeHtml(repo.branch || '-')}</span>
                          ${
                            status.clean
                              ? '<span class="rv-badge rv-badge-clean"><span class="rv-dot"></span>干净</span>'
                              : `<span class="rv-badge rv-badge-dirty"><span class="rv-dot"></span>${status.total} 改动</span>`
                          }
                          ${
                            repo.unreleasedCount > 0
                              ? `<span class="rv-badge" title="自上次 Tag 后的提交数">${repo.unreleasedCount} 待发布</span>`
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
                  ${
                    isConfirming
                      ? `
                        <div class="rv-confirm-bar">
                          <span>仅从看板隐藏，不删文件</span>
                          <span class="rv-actions">
                            <button type="button" class="rv-btn" data-action="cancel-remove">取消</button>
                            <button type="button" class="rv-btn rv-btn-danger" data-action="confirm-remove" data-path="${escapeHtml(repo.path)}">移除</button>
                          </span>
                        </div>
                      `
                      : ''
                  }
                </div>
              `;
            })
            .join('');

    return `
      <div class="rv-header">
        <div class="rv-title-wrap">
          <span class="rv-title">EasyGit</span>
          <span class="rv-count-badge">${state.repos.length}</span>
        </div>
        <div class="rv-actions">
          <button type="button" class="rv-btn rv-btn-icon" title="刷新" data-action="refresh">↻</button>
        </div>
      </div>
      <div class="rv-body">
        ${importCardHtml}
        <div class="rv-toolbar">
          <input id="rv-search-input" class="rv-search" type="text" placeholder="搜索仓库名、路径、分支或版本号..." value="${escapeHtml(state.searchQuery)}" />
          <div class="rv-filters">
            <button type="button" class="rv-pill-btn ${state.filter === 'all' ? 'active' : ''}" data-action="set-filter" data-filter="all">全部 (${state.repos.length})</button>
            <button type="button" class="rv-pill-btn ${state.filter === 'dirty' ? 'active' : ''}" data-action="set-filter" data-filter="dirty">有改动</button>
            <button type="button" class="rv-pill-btn ${state.filter === 'pinned' ? 'active' : ''}" data-action="set-filter" data-filter="pinned">已置顶</button>
          </div>
        </div>
        <div class="rv-card-list">${cardsHtml}</div>
      </div>
    `;
  }

  function renderDetailView() {
    const repo = state.detail;
    if (!repo) {
      return `
        <div class="rv-header">
          <button type="button" class="rv-btn" data-action="back-list">← 返回列表</button>
        </div>
        <div class="rv-body"><div class="rv-empty">正在加载仓库详情...</div></div>
      `;
    }

    const verObj = getSelectedVersionObj(repo);
    const curVer = verObj.version;
    const files = repo.versionFiles || [];
    const canBump = Boolean(verObj.writable);
    const status = repo.status || { clean: true, staged: 0, modified: 0, untracked: 0, total: 0 };
    const onboard = repo.onboard || { hasRules: false, isolated: false };
    const tags = repo.tags || [];
    const branches = repo.branches || { local: [], remote: [], localCount: 0, remoteCount: 0, totalCount: 0 };
    const visibleBranches =
      state.branchTab === 'local'
        ? branches.local || []
        : state.branchTab === 'remote'
          ? branches.remote || []
          : (branches.local || []).concat(branches.remote || []);
    const changelog = state.changelog || { commits: [], rangeLabel: '未发布改动', markdown: '' };

    const onboardBadge = onboard.hasRules
      ? onboard.isolated
        ? '<span class="rv-badge rv-badge-clean">已接入且本地隔离</span>'
        : '<span class="rv-badge rv-badge-dirty">已接入（未写 exclude）</span>'
      : '<span class="rv-badge">未运行 onboard-repo</span>';

    return `
      <div class="rv-header">
        <div class="rv-title-wrap">
          <button type="button" class="rv-btn" data-action="back-list">← 返回</button>
          <span class="rv-title">${escapeHtml(repo.name)}</span>
        </div>
        <div class="rv-actions">
          <button type="button" class="rv-btn rv-btn-icon" title="刷新详情" data-action="refresh-detail">↻</button>
        </div>
      </div>
      <div class="rv-body">
        <div class="rv-section">
          <div class="rv-badges">
            <span class="rv-badge rv-mono">${escapeHtml(repo.branch || '-')}</span>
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
            ${onboardBadge}
          </div>
          <div class="rv-path-box rv-mono" title="点击复制路径" data-action="copy-path">${escapeHtml(repo.path)}</div>
        </div>

        <div class="rv-section">
          <div class="rv-section-title">
            <span>Git 分支概览</span>
            <span class="rv-count-badge">本地 ${branches.localCount || 0} / 远程 ${branches.remoteCount || 0}</span>
          </div>
          <div class="rv-filters">
            <button type="button" class="rv-pill-btn ${state.branchTab === 'all' ? 'active' : ''}" data-action="set-branch-tab" data-tab="all">全部 (${branches.totalCount || 0})</button>
            <button type="button" class="rv-pill-btn ${state.branchTab === 'local' ? 'active' : ''}" data-action="set-branch-tab" data-tab="local">本地 (${branches.localCount || 0})</button>
            <button type="button" class="rv-pill-btn ${state.branchTab === 'remote' ? 'active' : ''}" data-action="set-branch-tab" data-tab="remote">远程 (${branches.remoteCount || 0})</button>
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
                              <button type="button" class="rv-btn rv-btn-primary rv-btn-xs" data-action="new-chat-branch" data-branch="${escapeHtml(b.name)}" ${state.busyAction ? 'disabled' : ''}>新建对话</button>
                              <button type="button" class="rv-btn rv-btn-xs" data-action="view-branch-commits" data-branch="${escapeHtml(b.name)}">看提交</button>
                            </div>
                          </div>
                          <div class="rv-branch-sub">
                            <span class="rv-branch-msg">${escapeHtml(b.subject || '暂无提交说明')}</span>
                            <span class="rv-mono">${escapeHtml(b.sha)} · ${escapeHtml(formatRelativeTime(b.date))}</span>
                          </div>
                          ${
                            state.newChatGuide && state.newChatGuide.branch === b.name
                              ? `
                                <div class="rv-branch-guide">
                                  <div class="rv-guide-title">
                                    <span>⚠</span>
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
              : '<div class="rv-hint">当前分类暂无分支</div>'
          }
          <div class="rv-hint">只读展示本地与远程跟踪分支，不自动切换分支或拉取远端。</div>
        </div>

        ${renderHeatmapSection(repo, branches)}

        <div class="rv-section">
          <div class="rv-section-title">
            <span>版本号管理</span>
            <span class="rv-badge rv-badge-ver rv-mono">${curVer ? escapeHtml(`v${String(curVer).replace(/^v/, '')}`) : '未检测到'}</span>
          </div>
          ${
            files.length > 0
              ? `
                <div class="rv-row">
                  <span class="rv-hint">版本文件：</span>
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
              : `<div class="rv-hint">当前未检测到 package.json / plugin.json / pyproject.toml / Cargo.toml / pubspec.yaml / VERSION，可在下方通过 Git Tag 管理版本。</div>`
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
          <div class="rv-hint">安全边界：仅修改本地版本文件，绝不自动 git commit 或 git push。</div>
        </div>

        <div class="rv-section">
          <div class="rv-section-title">
            <span>本地 Git Tag 管理</span>
            <span class="rv-count-badge">${repo.tagsCount || 0}</span>
          </div>
          <div class="rv-row">
            <input id="rv-tag-name" class="rv-mono" type="text" placeholder="Tag 名，如 v1.0.1" value="${escapeHtml(state.tagNameInput)}" />
            <button type="button" class="rv-btn rv-btn-primary" data-action="create-tag" ${state.busyAction ? 'disabled' : ''}>创建 Tag</button>
          </div>
          <input id="rv-tag-msg" type="text" placeholder="附注说明（可选，默认 Release <tag>）" value="${escapeHtml(state.tagMessageInput)}" />
          <div class="rv-hint">仅在本地创建 annotated tag，绝不自动推送到远程仓库。</div>
          ${
            tags.length > 0
              ? `
                <div class="rv-tag-list">
                  ${tags
                    .map(
                      (t) => `
                        <div class="rv-tag-item">
                          <span class="rv-mono">${escapeHtml(t.name)}</span>
                          <span class="rv-hint rv-mono">${escapeHtml(t.sha)} · ${escapeHtml((t.date || '').slice(0, 10))}</span>
                        </div>
                      `
                    )
                    .join('')}
                </div>
              `
              : '<div class="rv-hint">暂无本地 Tag</div>'
          }
        </div>

        <div class="rv-section" id="rv-changelog-section">
          <div class="rv-section-title">
            <span>变更日志</span>
            <button type="button" class="rv-btn" data-action="copy-changelog" ${!changelog.markdown ? 'disabled' : ''}>复制 Markdown</button>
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
                            <span class="rv-mono">${escapeHtml(c.sha)}</span>
                            <span>${escapeHtml(c.author)} · ${escapeHtml(formatRelativeTime(c.date))}</span>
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
      <div class="rv-filters">
        <button type="button" class="rv-pill-btn ${state.heatmapDays === 90 ? 'active' : ''}" data-action="set-hm-days" data-days="90">近 3 月</button>
        <button type="button" class="rv-pill-btn ${state.heatmapDays === 180 ? 'active' : ''}" data-action="set-hm-days" data-days="180">近 6 月</button>
        <button type="button" class="rv-pill-btn ${state.heatmapDays === 365 ? 'active' : ''}" data-action="set-hm-days" data-days="365">近 1 年</button>
      </div>
    `;

    if (!hm || !Array.isArray(hm.cells) || hm.cells.length === 0) {
      return `
        <div class="rv-section">
          <div class="rv-section-title">
            <span>改动热力图</span>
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
        const tip =
          cell.count > 0
            ? `${cell.date}：${cell.count} 个改动文件（已提交 ${cell.committedFiles || 0}，未提交 ${
                cell.dirtyFiles || 0
              }，+${cell.insertions || 0}/-${cell.deletions || 0}）`
            : `${cell.date}：无改动`;
        return `<button type="button" class="rv-hm-cell lv-${cell.level}${cell.inWindow ? '' : ' out-window'}${
          isSelected ? ' selected' : ''
        }" data-action="select-hm-day" data-date="${escapeHtml(cell.date)}" data-count="${cell.count}" title="${escapeHtml(
          tip
        )}" aria-label="${escapeHtml(tip)}"></button>`;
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
          <span class="rv-hint">点击切换明细</span>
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
          <span>改动热力图</span>
          <span class="rv-actions">
            ${
              hm.totalDirtyFiles > 0
                ? `<span class="rv-badge rv-badge-dirty">含 ${hm.totalDirtyFiles} 未提交</span>`
                : ''
            }
            <span class="rv-count-badge">共 ${hm.totalChanges || 0} 个文件改动 · 活跃 ${hm.activeDays || 0} 天</span>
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

  function render() {
    const root = document.getElementById('app');
    if (!root) return;

    const existingHmScroll = document.getElementById('rv-hm-scroll');
    const prevScrollLeft = existingHmScroll ? existingHmScroll.scrollLeft : null;

    const toastIcon =
      state.toast && state.toast.kind === 'warning'
        ? '⚠'
        : state.toast && state.toast.kind === 'error'
          ? '✕'
          : '✓';

    const toastHtml = state.toast
      ? `<div class="rv-toast ${escapeHtml(state.toast.kind)}" role="alert">
           <span class="rv-toast-body">
             <span class="rv-toast-icon">${toastIcon}</span>
             <span>${escapeHtml(state.toast.message)}</span>
           </span>
           <button type="button" class="rv-toast-close" title="关闭提示" data-action="dismiss-toast">✕</button>
         </div>`
      : '';

    root.innerHTML = (state.view === 'detail' ? renderDetailView() : renderListView()) + toastHtml;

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

  function setupListeners() {
    const root = document.getElementById('app');
    if (!root) return;

    root.addEventListener('input', (e) => {
      const t = e.target;
      if (!t) return;
      if (t.id === 'rv-search-input') {
        state.searchQuery = t.value;
        render();
        const nextInput = document.getElementById('rv-search-input');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
        }
      } else if (t.id === 'rv-quick-import') {
        state.quickImportInput = t.value;
        const row = document.getElementById('rv-clone-dir-row');
        if (row) {
          row.hidden = !isGitUrl(t.value);
        }
      } else if (t.id === 'rv-clone-dir') {
        state.cloneTargetDir = t.value;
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
      }
    });

    root.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const t = e.target;
      if (!t) return;
      if (t.id === 'rv-quick-import' || t.id === 'rv-clone-dir') void handleQuickImport();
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
      } else if (action === 'set-filter') {
        state.filter = btn.getAttribute('data-filter') || 'all';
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
        void loadChangelog(state.detail.path, '', false, br).then(() => {
          const sec = document.getElementById('rv-changelog-section');
          if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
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
        void copyText(state.detail.path, '已复制仓库路径');
      } else if (action === 'bump') {
        void handleBump(btn.getAttribute('data-kind'));
      } else if (action === 'bump-custom') {
        void handleBump('custom');
      } else if (action === 'create-tag') {
        void handleCreateTag();
      } else if (action === 'copy-changelog' && state.changelog && state.changelog.markdown) {
        void copyText(state.changelog.markdown, '已复制 Markdown 变更日志');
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
      if (document.hidden || isUserTyping() || state.busyAction || state.pickingFolder || state.discovering || state.cloning) return;
      if (state.view === 'list' && !state.confirmRemovePath && state.discoveredCandidates === null) {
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
