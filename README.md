# Atlas Companion

Chrome/Edge browser extension that gives consultants read-only visibility into their Atlas plugin configuration.

## What it does

- **Sidebar panel** — shows brand identity, guardrail status, template review state, team info, and integration status
- **Badge indicator** — green/yellow/red icon badge reflecting config health at a glance
- **Config sync** — reads from a hosted URL (e.g. GitHub Pages) or a manually imported JSON file
- **15-minute auto-refresh** — polls the config source for updates

## What it does NOT do

- Does not intercept, modify, or block any MCP tool calls
- Does not inject scripts into any page
- Does not store or transmit API keys, tokens, or credentials
- Does not write to the config bundle or communicate back to Atlas Admin
- Does not require authentication or an account
- Does not access browsing history, cookies, or other tabs

## Install (development)

1. Clone this repo
2. Open `chrome://extensions` in Chrome or Edge
3. Enable "Developer mode"
4. Click "Load unpacked" and select this directory
5. Click the Atlas Companion icon and enter your config URL

## Config source

The extension reads an `atlas-config.json` file exported by [Atlas Admin](https://github.com/jamofo25/atlas). Three options:

- **URL** — point to a hosted JSON file (e.g. `https://jamofo25.github.io/atlas/atlas-config.json`)
- **Manual import** — drag and drop a JSON file into the popup or side panel
- **Local file** — load from a shared folder path

## Permissions

| Permission | Why |
|---|---|
| `sidePanel` | Shows the config sidebar alongside your browser |
| `storage` | Caches the config locally so it loads instantly |
| `activeTab` | Reads the current tab URL to show contextual info |

No `webRequest`, no `cookies`, no broad host permissions.

## Stack

- Chrome Manifest V3
- Vanilla JS (no framework — keeps the extension under 500 KB)
- CSS custom properties with light/dark mode support
