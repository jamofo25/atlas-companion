/**
 * MCP Tool Activity Monitor — passive, read-only observer.
 *
 * Watches the DOM for tool call patterns visible in Claude.ai's interface.
 * Logs tool names, timestamps, and flags guardrail-relevant calls.
 * Never intercepts, modifies, or blocks anything.
 */

const MAX_LOG_ENTRIES = 100;

const GUARDRAIL_CATEGORIES = {
  emailSend: {
    label: 'Email Send',
    patterns: ['outlook_send_mail', 'outlook_send_draft', 'outlook_forward_mail'],
    severity: 'high',
  },
  calendarWrite: {
    label: 'Calendar Write',
    patterns: ['outlook_create_event', 'outlook_delete_event', 'outlook_respond_to_event'],
    severity: 'medium',
  },
  smartsheetWrite: {
    label: 'Smartsheet Write',
    patterns: ['add_rows', 'update_rows', 'delete_rows', 'create_sheet', 'delete_column'],
    severity: 'medium',
  },
  teamsPost: {
    label: 'Teams Post',
    patterns: ['teams_send_chat_message', 'teams_send_channel_message', 'teams_reply_channel_message'],
    severity: 'medium',
  },
  netsuiteDelete: {
    label: 'NetSuite Delete',
    patterns: ['netsuite_delete', 'ns_delete'],
    severity: 'high',
  },
  gitForce: {
    label: 'Git Force Push',
    patterns: ['push --force', 'push -f', '--force-with-lease'],
    severity: 'high',
  },
};

class ActivityMonitor {
  constructor() {
    this.log = [];
    this.observer = null;
    this.listeners = [];
  }

  start() {
    this.loadLog();
    this.observeDOM();
  }

  stop() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }

  onUpdate(fn) {
    this.listeners.push(fn);
  }

  notify() {
    for (const fn of this.listeners) {
      try { fn(this.log); } catch {}
    }
  }

  loadLog() {
    try {
      const stored = localStorage.getItem('atlas-activity-log');
      if (stored) {
        this.log = JSON.parse(stored);
      }
    } catch {}
  }

  saveLog() {
    try {
      localStorage.setItem('atlas-activity-log', JSON.stringify(this.log.slice(-MAX_LOG_ENTRIES)));
    } catch {}
  }

  addEntry(entry) {
    this.log.push(entry);
    if (this.log.length > MAX_LOG_ENTRIES) {
      this.log = this.log.slice(-MAX_LOG_ENTRIES);
    }
    this.saveLog();
    this.notify();
  }

  classifyTool(toolText) {
    const lower = toolText.toLowerCase();
    const flags = [];

    for (const [category, config] of Object.entries(GUARDRAIL_CATEGORIES)) {
      for (const pattern of config.patterns) {
        if (lower.includes(pattern)) {
          flags.push({
            category,
            label: config.label,
            severity: config.severity,
          });
          break;
        }
      }
    }

    return flags;
  }

  observeDOM() {
    if (typeof MutationObserver === 'undefined') return;

    const toolCallPattern = /mcp__\w+__\w+|Bash|Write|Edit|Read|Glob|Grep/;

    this.observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;

          const text = node.textContent || '';
          const matches = text.match(toolCallPattern);
          if (!matches) continue;

          const toolName = matches[0];
          const flags = this.classifyTool(text);

          this.addEntry({
            tool: toolName,
            timestamp: new Date().toISOString(),
            flags,
            snippet: text.slice(0, 120),
          });
        }
      }
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  getStats() {
    const now = Date.now();
    const hourAgo = now - 60 * 60 * 1000;
    const recent = this.log.filter(e => new Date(e.timestamp).getTime() > hourAgo);

    const toolCounts = {};
    const flagCounts = {};

    for (const entry of recent) {
      toolCounts[entry.tool] = (toolCounts[entry.tool] || 0) + 1;
      for (const flag of entry.flags) {
        flagCounts[flag.label] = (flagCounts[flag.label] || 0) + 1;
      }
    }

    const topTools = Object.entries(toolCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return {
      totalLastHour: recent.length,
      totalAll: this.log.length,
      topTools,
      flagCounts,
      flaggedEntries: recent.filter(e => e.flags.length > 0),
    };
  }

  clearLog() {
    this.log = [];
    this.saveLog();
    this.notify();
  }
}

// Export for use in panel
if (typeof window !== 'undefined') {
  window.ActivityMonitor = ActivityMonitor;
  window.GUARDRAIL_CATEGORIES = GUARDRAIL_CATEGORIES;
}
