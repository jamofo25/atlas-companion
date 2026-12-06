const app = document.getElementById('app');

let state = { config: null, lastFetch: null, status: 'unconfigured', configSource: { type: 'none' } };
let openSections = { brand: true, guardrails: true, templates: true, team: false, integrations: false, activity: false };

const monitor = typeof ActivityMonitor !== 'undefined' ? new ActivityMonitor() : null;
if (monitor) {
  monitor.onUpdate(() => render());
  monitor.start();
}

async function loadState() {
  return new Promise(resolve => {
    chrome.runtime.sendMessage({ type: 'GET_STATE' }, result => {
      if (result) state = result;
      resolve();
    });
  });
}

function render() {
  if (!state.config) {
    app.innerHTML = renderEmpty();
    return;
  }
  const c = state.config;
  app.innerHTML = `
    ${renderHeader(c)}
    ${renderBrandSection(c)}
    ${renderGuardrailsSection(c)}
    ${renderTemplatesSection(c)}
    ${renderTeamSection(c)}
    ${renderIntegrationsSection(c)}
    ${renderActivitySection()}
    ${renderFooter()}
  `;
  bindSectionToggles();
}

function renderHeader(c) {
  const brand = c.brand || {};
  const initial = (brand.short || brand.company || 'A').charAt(0).toUpperCase();
  const color = brand.color || '#1F3864';
  const statusColors = { green: '#047857', yellow: '#F59E0B', red: '#DC2626' };
  const statusLabels = { green: 'Healthy', yellow: 'Warnings', red: 'Issues' };
  const st = state.status || 'green';
  return `
    <div class="header">
      <div class="header-icon" style="background: ${color}">${initial}</div>
      <div class="header-title">${brand.company || 'Atlas'}</div>
      <span class="header-badge" style="background: ${statusColors[st] || '#9CA0AB'}; color: #fff">
        ${statusLabels[st] || 'Unknown'}
      </span>
    </div>
  `;
}

function renderSection(id, title, statusDot, content) {
  const isOpen = openSections[id];
  return `
    <div class="section" data-section="${id}">
      <div class="section-header ${isOpen ? 'open' : ''}" data-toggle="${id}">
        <span>${statusDot ? `<span class="status-dot ${statusDot}" style="display:inline-block;margin-right:6px"></span>` : ''}${title}</span>
        <span class="chevron">▶</span>
      </div>
      ${isOpen ? `<div class="section-body">${content}</div>` : ''}
    </div>
  `;
}

function renderBrandSection(c) {
  const b = c.brand || {};
  const dot = b.company && b.short && b.prefix ? 'green' : 'yellow';
  return renderSection('brand', 'Brand & Identity', dot, `
    <div class="info-row"><span class="label">Company</span><span class="value">${b.company || '—'}</span></div>
    <div class="info-row"><span class="label">Short Name</span><span class="value">${b.short || '—'}</span></div>
    <div class="info-row"><span class="label">Prefix</span><span class="value">${b.prefix || '—'}</span></div>
    <div class="info-row"><span class="label">Org Slug</span><span class="value">${b.org || '—'}</span></div>
    <div class="info-row"><span class="label">Brand Color</span><span class="value" style="display:flex;align-items:center;gap:6px"><span style="width:12px;height:12px;border-radius:3px;background:${b.color || '#1F3864'}"></span>${b.color || '#1F3864'}</span></div>
  `);
}

function renderGuardrailsSection(c) {
  const g = c.guardrails || {};
  const allOn = g.toolGuard !== false && g.networkGuard !== false && g.gitGuard !== false;
  const dot = allOn ? 'green' : 'yellow';

  const guards = [
    { name: 'Tool Guard', key: 'toolGuard', sub: g.toolGuardRules },
    { name: 'Network Guard', key: 'networkGuard' },
    { name: 'Git Guard', key: 'gitGuard' },
    { name: 'Auth Guard', key: 'authGuard', locked: true },
    { name: 'Workspace Guard', key: 'workspaceGuard' },
    { name: 'Client Guard', key: 'clientGuard' },
    { name: 'Audit Log', key: 'auditLog', locked: true },
  ];

  const rows = guards.map(guard => {
    const enabled = guard.locked || g[guard.key] !== false;
    const dotClass = enabled ? 'green' : 'red';
    const label = enabled ? 'On' : 'Off';
    const lockIcon = guard.locked ? ' 🔒' : '';
    return `<div class="status-row">
      <span class="status-dot ${dotClass}"></span>
      <span class="status-label">${guard.name}${lockIcon}</span>
      <span class="tag ${enabled ? 'green' : 'red'}">${label}</span>
    </div>`;
  }).join('');

  let subRules = '';
  if (g.toolGuardRules) {
    const rules = g.toolGuardRules;
    subRules = `<div style="padding:6px 0 2px;margin-top:4px;border-top:1px solid var(--border)">
      <div style="font-size:11px;color:var(--text-secondary);margin-bottom:4px">Tool restrictions:</div>
      ${Object.entries(rules).map(([k, v]) => `
        <div class="status-row" style="padding-left:16px">
          <span class="status-dot ${v ? 'green' : 'gray'}"></span>
          <span class="status-label">${formatKey(k)}</span>
          <span style="font-size:11px;color:var(--text-secondary)">${v ? 'Blocked' : 'Allowed'}</span>
        </div>
      `).join('')}
    </div>`;
  }

  return renderSection('guardrails', 'Guardrails', dot, rows + subRules);
}

function renderTemplatesSection(c) {
  const t = c.templates || {};
  const legal = c.legalGated || [];
  const entries = Object.entries(t);
  if (entries.length === 0) return renderSection('templates', 'Templates', 'gray', '<div style="font-size:12px;color:var(--text-secondary)">No template data</div>');

  const hasUnreviewed = entries.some(([, s]) => s === 'not_reviewed');
  const hasLegalIssue = legal.some(name => t[name] === 'not_reviewed');
  const dot = hasLegalIssue ? 'red' : hasUnreviewed ? 'yellow' : 'green';

  const rows = entries.map(([name, status]) => {
    const isLegal = legal.includes(name);
    const dotClass = status === 'locked' ? 'green' : status === 'reviewed' ? 'green' : status === 'not_reviewed' && isLegal ? 'red' : 'yellow';
    const tagClass = status === 'locked' ? 'green' : status === 'reviewed' ? 'green' : isLegal ? 'red' : 'yellow';
    const tagLabel = status === 'locked' ? 'Locked' : status === 'reviewed' ? 'Reviewed' : 'Not Reviewed';
    return `<div class="status-row">
      <span class="status-dot ${dotClass}"></span>
      <span class="status-label">${formatKey(name)}${isLegal ? ' <span class="tag red" style="margin-left:4px">Legal</span>' : ''}</span>
      <span class="tag ${tagClass}">${tagLabel}</span>
    </div>`;
  }).join('');

  return renderSection('templates', 'Templates', dot, rows);
}

function renderTeamSection(c) {
  const team = c.team || [];
  if (team.length === 0) return renderSection('team', 'Team', 'gray', '<div style="font-size:12px;color:var(--text-secondary)">No team data</div>');

  const rows = team.map(m => {
    const initial = (m.name || '?').charAt(0).toUpperCase();
    const roleTags = { Lead: 'neutral', Consultant: 'neutral', Technical: 'neutral' };
    return `<div class="team-row">
      <span class="team-avatar">${initial}</span>
      <span class="team-name">${m.name || 'Unknown'}</span>
      <span class="tag ${roleTags[m.role] || 'neutral'}">${m.role || 'Member'}</span>
    </div>`;
  }).join('');

  return renderSection('team', `Team (${team.length})`, 'green', rows);
}

function renderIntegrationsSection(c) {
  const integ = c.integrations || {};
  const items = [
    { name: 'Smartsheet', enabled: integ.smartsheet },
    { name: 'Microsoft 365', enabled: integ.microsoft365 },
    { name: 'Read AI', enabled: integ.readAi },
    { name: 'Lucid', enabled: integ.lucid },
  ];
  const rows = items.map(i => `
    <div class="status-row">
      <span class="status-dot ${i.enabled ? 'green' : 'gray'}"></span>
      <span class="status-label">${i.name}</span>
      <span class="tag ${i.enabled ? 'green' : 'neutral'}">${i.enabled ? 'Connected' : 'Off'}</span>
    </div>
  `).join('');

  return renderSection('integrations', 'Integrations', null, rows);
}

function renderActivitySection() {
  if (!monitor) return '';

  const stats = monitor.getStats();
  const hasFlagged = stats.flaggedEntries.length > 0;
  const dot = hasFlagged ? 'yellow' : stats.totalLastHour > 0 ? 'green' : null;

  let content = '';

  if (stats.totalLastHour === 0 && stats.totalAll === 0) {
    content = '<div style="font-size:12px;color:var(--text-secondary)">No tool activity observed yet</div>';
  } else {
    content += `<div class="info-row"><span class="label">Last hour</span><span class="value">${stats.totalLastHour} calls</span></div>`;
    content += `<div class="info-row"><span class="label">Total observed</span><span class="value">${stats.totalAll}</span></div>`;

    if (stats.topTools.length > 0) {
      content += '<div style="margin-top:8px;font-size:11px;color:var(--text-secondary);margin-bottom:4px">Top tools (last hour):</div>';
      for (const [tool, count] of stats.topTools) {
        content += `<div class="status-row"><span class="status-dot green"></span><span class="status-label" style="font-family:monospace;font-size:11px">${tool}</span><span style="font-size:11px;color:var(--text-secondary)">${count}x</span></div>`;
      }
    }

    if (Object.keys(stats.flagCounts).length > 0) {
      content += '<div style="padding:6px 0 2px;margin-top:4px;border-top:1px solid var(--border)">';
      content += '<div style="font-size:11px;color:var(--yellow);margin-bottom:4px">Guardrail-relevant calls:</div>';
      for (const [label, count] of Object.entries(stats.flagCounts)) {
        content += `<div class="status-row"><span class="status-dot yellow"></span><span class="status-label">${label}</span><span class="tag yellow">${count}x</span></div>`;
      }
      content += '</div>';
    }

    if (stats.flaggedEntries.length > 0) {
      content += '<div style="padding:6px 0 2px;margin-top:4px;border-top:1px solid var(--border)">';
      content += '<div style="font-size:11px;color:var(--text-secondary);margin-bottom:4px">Recent flagged:</div>';
      for (const entry of stats.flaggedEntries.slice(-5).reverse()) {
        const time = new Date(entry.timestamp).toLocaleTimeString();
        const flagLabels = entry.flags.map(f => f.label).join(', ');
        content += `<div style="font-size:11px;padding:3px 0;border-bottom:1px solid var(--border)">
          <span style="color:var(--text-secondary)">${time}</span>
          <span style="font-family:monospace;margin:0 4px">${entry.tool}</span>
          <span class="tag yellow">${flagLabels}</span>
        </div>`;
      }
      content += '</div>';
    }
  }

  return renderSection('activity', 'Tool Activity', dot, content);
}

function renderFooter() {
  const fetched = state.lastFetch ? new Date(state.lastFetch).toLocaleString() : 'Never';
  return `<div class="footer">Last synced: ${fetched}</div>`;
}

function renderEmpty() {
  return `
    <div class="header">
      <div class="header-icon" style="background: #1F3864">A</div>
      <div class="header-title">Atlas Companion</div>
    </div>
    <div class="empty-state">
      <h3>No config loaded</h3>
      <p>Connect to your Atlas Admin config to see guardrails, templates, and team info.</p>
      <div style="margin-bottom:12px">
        <label style="display:block;font-size:11px;color:var(--text-secondary);margin-bottom:4px;text-align:left">Config URL (atlas-config.json):</label>
        <input type="url" id="config-url" placeholder="https://example.github.io/atlas/atlas-config.json">
      </div>
      <div style="display:flex;gap:8px;justify-content:center">
        <button class="btn primary" id="btn-connect">Connect</button>
        <button class="btn" id="btn-import">Import JSON</button>
      </div>
      <input type="file" id="file-input" accept=".json" style="display:none">
    </div>
  `;
}

function bindSectionToggles() {
  document.querySelectorAll('[data-toggle]').forEach(el => {
    el.addEventListener('click', () => {
      const id = el.dataset.toggle;
      openSections[id] = !openSections[id];
      render();
    });
  });
}

function formatKey(key) {
  return key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase()).trim();
}

document.addEventListener('click', (e) => {
  if (e.target.id === 'btn-connect') {
    const url = document.getElementById('config-url')?.value?.trim();
    if (!url) return;
    chrome.runtime.sendMessage({ type: 'SET_CONFIG_SOURCE', source: { type: 'url', url } }, () => {
      chrome.runtime.sendMessage({ type: 'FETCH_CONFIG' }, () => loadState().then(render));
    });
  }
  if (e.target.id === 'btn-import') {
    document.getElementById('file-input')?.click();
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'file-input' && e.target.files[0]) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        chrome.runtime.sendMessage({ type: 'SET_CONFIG_SOURCE', source: { type: 'manual' } });
        chrome.runtime.sendMessage({ type: 'IMPORT_CONFIG', data }, () => loadState().then(render));
      } catch { /* invalid JSON */ }
    };
    reader.readAsText(e.target.files[0]);
  }
});

loadState().then(render);

chrome.storage.onChanged.addListener((changes) => {
  if (changes.config || changes.status) {
    loadState().then(render);
  }
});
