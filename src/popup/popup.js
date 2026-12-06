const app = document.getElementById('app');

async function init() {
  const state = await new Promise(resolve => {
    chrome.runtime.sendMessage({ type: 'GET_STATE' }, resolve);
  });

  if (state?.config) {
    const c = state.config;
    const brand = c.brand || {};
    const initial = (brand.short || brand.company || 'A').charAt(0).toUpperCase();
    const statusColors = { green: '#047857', yellow: '#F59E0B', red: '#DC2626' };
    const statusLabels = { green: 'All clear', yellow: 'Warnings present', red: 'Issues found' };
    const st = state.status || 'green';

    const templateCount = c.templates ? Object.keys(c.templates).length : 0;
    const reviewedCount = c.templates ? Object.values(c.templates).filter(s => s !== 'not_reviewed').length : 0;
    const teamCount = c.team ? c.team.length : 0;
    const fetched = state.lastFetch ? new Date(state.lastFetch).toLocaleTimeString() : 'Never';

    app.innerHTML = `
      <div class="header">
        <div class="header-icon" style="background: ${brand.color || '#1F3864'}">${initial}</div>
        <div class="header-title">${brand.company || 'Atlas'}</div>
        <span class="header-badge" style="background: ${statusColors[st]}; color: #fff">${statusLabels[st]}</span>
      </div>
      <div style="padding: 12px 16px">
        <div class="info-row"><span class="label">Templates</span><span class="value">${reviewedCount}/${templateCount} reviewed</span></div>
        <div class="info-row"><span class="label">Team</span><span class="value">${teamCount} member${teamCount !== 1 ? 's' : ''}</span></div>
        <div class="info-row"><span class="label">Last sync</span><span class="value">${fetched}</span></div>
        <div style="margin-top:12px;display:flex;gap:8px">
          <button class="btn primary" id="btn-panel" style="flex:1">Open Side Panel</button>
          <button class="btn" id="btn-refresh">Refresh</button>
        </div>
      </div>
      <div style="padding:0 16px 12px">
        <div style="font-size:11px;color:var(--text-secondary);margin-bottom:4px">Config source:</div>
        <input type="url" id="config-url" value="${state.configSource?.url || ''}" placeholder="https://example.github.io/atlas/atlas-config.json">
        <button class="btn" id="btn-save-url" style="margin-top:6px;width:100%">Save URL</button>
      </div>
    `;
  } else {
    app.innerHTML = `
      <div class="header">
        <div class="header-icon" style="background: #1F3864">A</div>
        <div class="header-title">Atlas Companion</div>
      </div>
      <div class="empty-state">
        <h3>Not connected</h3>
        <p>Enter your Atlas config URL or import a JSON file.</p>
        <input type="url" id="config-url" placeholder="https://example.github.io/atlas/atlas-config.json" style="margin-bottom:8px">
        <div style="display:flex;gap:8px;justify-content:center">
          <button class="btn primary" id="btn-save-url">Connect</button>
          <button class="btn" id="btn-import">Import</button>
        </div>
        <input type="file" id="file-input" accept=".json" style="display:none">
      </div>
    `;
  }

  document.getElementById('btn-panel')?.addEventListener('click', () => {
    chrome.sidePanel?.open?.({ windowId: chrome.windows?.WINDOW_ID_CURRENT });
  });

  document.getElementById('btn-refresh')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'FETCH_CONFIG' }, () => init());
  });

  document.getElementById('btn-save-url')?.addEventListener('click', () => {
    const url = document.getElementById('config-url')?.value?.trim();
    if (!url) return;
    chrome.runtime.sendMessage({ type: 'SET_CONFIG_SOURCE', source: { type: 'url', url } }, () => {
      chrome.runtime.sendMessage({ type: 'FETCH_CONFIG' }, () => init());
    });
  });

  document.getElementById('btn-import')?.addEventListener('click', () => {
    document.getElementById('file-input')?.click();
  });

  document.getElementById('file-input')?.addEventListener('change', (e) => {
    if (e.target.files[0]) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          chrome.runtime.sendMessage({ type: 'SET_CONFIG_SOURCE', source: { type: 'manual' } });
          chrome.runtime.sendMessage({ type: 'IMPORT_CONFIG', data }, () => init());
        } catch { /* invalid */ }
      };
      reader.readAsText(e.target.files[0]);
    }
  });
}

init();
