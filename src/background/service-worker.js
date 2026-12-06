const POLL_INTERVAL_MS = 15 * 60 * 1000;
let pollTimer = null;

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['configSource'], (result) => {
    if (!result.configSource) {
      chrome.storage.local.set({
        configSource: { type: 'none' },
        config: null,
        lastFetch: null,
        status: 'unconfigured'
      });
    }
  });
  updateBadge('unconfigured');
});

chrome.runtime.onStartup.addListener(() => {
  fetchConfig();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'FETCH_CONFIG') {
    fetchConfig().then(sendResponse);
    return true;
  }
  if (message.type === 'SET_CONFIG_SOURCE') {
    chrome.storage.local.set({ configSource: message.source }, () => {
      fetchConfig().then(sendResponse);
    });
    return true;
  }
  if (message.type === 'IMPORT_CONFIG') {
    processConfig(message.data).then(sendResponse);
    return true;
  }
  if (message.type === 'GET_STATE') {
    chrome.storage.local.get(['config', 'lastFetch', 'status', 'configSource'], sendResponse);
    return true;
  }
});

async function fetchConfig() {
  const { configSource } = await chrome.storage.local.get(['configSource']);
  if (!configSource || configSource.type === 'none') {
    updateBadge('unconfigured');
    return { ok: false, reason: 'no source configured' };
  }

  if (configSource.type === 'url') {
    try {
      const resp = await fetch(configSource.url, { cache: 'no-cache' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      return processConfig(data);
    } catch (err) {
      updateBadge('error');
      await chrome.storage.local.set({ status: 'error' });
      return { ok: false, reason: err.message };
    }
  }

  if (configSource.type === 'manual') {
    const { config } = await chrome.storage.local.get(['config']);
    if (config) {
      updateBadge(assessHealth(config));
      return { ok: true };
    }
    updateBadge('unconfigured');
    return { ok: false, reason: 'no config loaded' };
  }

  return { ok: false, reason: 'unknown source type' };
}

async function processConfig(data) {
  const health = assessHealth(data);
  await chrome.storage.local.set({
    config: data,
    lastFetch: new Date().toISOString(),
    status: health
  });
  updateBadge(health);
  schedulePoll();
  return { ok: true, health };
}

function assessHealth(config) {
  if (!config) return 'unconfigured';
  if (!config.brand || !config.brand.company) return 'red';

  const issues = [];

  if (config.templates) {
    const statuses = Object.values(config.templates);
    const hasUnreviewed = statuses.some(s => s === 'not_reviewed');
    const hasLegalUnreviewed = config.legalGated &&
      config.legalGated.some(t => config.templates[t] === 'not_reviewed');
    if (hasLegalUnreviewed) return 'red';
    if (hasUnreviewed) issues.push('unreviewed_templates');
  }

  if (config.guardrails) {
    const guards = config.guardrails;
    if (guards.toolGuard === false || guards.gitGuard === false) {
      issues.push('disabled_guardrails');
    }
  }

  if (config.bundleVersion && config.minPluginVersion) {
    issues.push('check_versions');
  }

  return issues.length > 0 ? 'yellow' : 'green';
}

function updateBadge(status) {
  const colors = {
    green: '#047857',
    yellow: '#F59E0B',
    red: '#DC2626',
    error: '#DC2626',
    unconfigured: '#9CA0AB'
  };
  const labels = {
    green: '',
    yellow: '!',
    red: '!!',
    error: 'E',
    unconfigured: '?'
  };
  chrome.action.setBadgeBackgroundColor({ color: colors[status] || '#9CA0AB' });
  chrome.action.setBadgeText({ text: labels[status] || '?' });
}

function schedulePoll() {
  if (pollTimer) clearTimeout(pollTimer);
  pollTimer = setTimeout(() => fetchConfig(), POLL_INTERVAL_MS);
}
