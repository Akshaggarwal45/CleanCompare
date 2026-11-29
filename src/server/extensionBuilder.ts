import JSZip from 'jszip';

export interface ExtensionFileEntry {
  path: string;
  language: string;
  description: string;
  content: string;
}

export function buildChromeExtensionFiles(apiOrigin: string): ExtensionFileEntry[] {
  const cleanOrigin = apiOrigin.replace(/\/+$/, '');

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'CleanCompare — Difference-Only Tab Matrix',
      version: '1.0.0',
      description:
        'Pin 2-4 open tabs (SaaS pricing, rentals, travel, specs) and compare normalized differences with verbatim source quotes.',
      permissions: ['sidePanel', 'activeTab', 'tabs', 'scripting', 'storage'],
      host_permissions: ['http://*/*', 'https://*/*'],
      action: {
        default_title: 'Open CleanCompare Side Panel',
      },
      background: {
        service_worker: 'background.js',
      },
      side_panel: {
        default_path: 'sidepanel.html',
      },
    },
    null,
    2
  );

  const backgroundJs = `chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
});
`;

  const contentJs = `(() => {
  if (window.__cleanCompareInjected) return;
  window.__cleanCompareInjected = true;

  function extractStructuredJsonLd() {
    const scripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
    const items = [];
    for (const script of scripts) {
      try {
        const parsed = JSON.parse(script.textContent || '');
        items.push(JSON.stringify(parsed));
      } catch {
        // Ignore malformed JSON-LD
      }
    }
    return items.join('\\n').slice(0, 3000);
  }

  function extractTables() {
    const tables = Array.from(document.querySelectorAll('table'));
    const blocks = [];
    tables.forEach((table, idx) => {
      const rows = [];
      table.querySelectorAll('tr').forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll('th, td'))
          .map((c) => (c.innerText || '').replace(/\\s+/g, ' ').trim())
          .filter(Boolean);
        if (cells.length > 0) rows.push(cells.join(' | '));
      });
      if (rows.length > 0) blocks.push('[Table ' + (idx + 1) + ']\\n' + rows.join('\\n'));
    });
    return { text: blocks.join('\\n\\n'), count: blocks.length };
  }

  function extractSemanticText() {
    const clone = document.body.cloneNode(true);
    clone
      .querySelectorAll('script, style, noscript, svg, iframe, nav, footer, table, [aria-hidden="true"]')
      .forEach((el) => el.remove());

    const lines = [];
    const seen = new Set();
    clone.querySelectorAll('h1, h2, h3, h4, p, li, dt, dd').forEach((el) => {
      const text = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
      if (text.length >= 3 && text.length <= 800 && !seen.has(text)) {
        seen.add(text);
        lines.push(text);
      }
    });

    if (lines.length < 5) {
      return (clone.innerText || '').replace(/\\s+/g, ' ').trim();
    }
    return lines.join('\\n');
  }

  function highlightQuoteOnPage(quote) {
    if (!quote || quote.length < 6) return false;
    const snippet = quote.slice(0, 60).trim();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const val = node.nodeValue || '';
      if (val.toLowerCase().includes(snippet.toLowerCase())) {
        const target = node.parentElement;
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          const prevOutline = target.style.outline;
          const prevBg = target.style.backgroundColor;
          target.style.outline = '2px solid #1d4ed8';
          target.style.backgroundColor = '#dbeafe';
          setTimeout(() => {
            target.style.outline = prevOutline;
            target.style.backgroundColor = prevBg;
          }, 2800);
          return true;
        }
      }
    }
    return false;
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'CLEANCOMPARE_EXTRACT') {
      const tables = extractTables();
      const semantic = extractSemanticText();
      const combined = [tables.text, semantic].filter(Boolean).join('\\n\\n').slice(0, 14000);
      sendResponse({
        ok: true,
        payload: {
          title: document.title || location.hostname,
          url: location.href,
          domain: location.hostname.replace(/^www\\./, ''),
          structuredData: extractStructuredJsonLd(),
          tableCount: tables.count,
          content: combined,
          byteCount: combined.length
        }
      });
      return true;
    }

    if (message.type === 'CLEANCOMPARE_HIGHLIGHT') {
      const found = highlightQuoteOnPage(message.quote);
      sendResponse({ ok: found });
      return true;
    }
  });
})();
`;

  const sidepanelHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>CleanCompare Side Panel</title>
    <link rel="stylesheet" href="sidepanel.css" />
  </head>
  <body>
    <header class="topbar">
      <div class="brand">CleanCompare</div>
      <div class="topbar-actions">
        <button id="settingsBtn" class="link-btn">Backend URL</button>
        <button id="pinBtn" class="btn-primary">+ Pin Current Tab</button>
      </div>
    </header>

    <section id="settingsPanel" class="settings-panel hidden">
      <label for="apiBaseInput" class="settings-label">Comparison Backend URL</label>
      <div class="settings-row">
        <input id="apiBaseInput" type="url" class="settings-input" placeholder="http://localhost:3000" />
        <button id="saveApiBtn" class="btn-secondary">Save</button>
      </div>
      <div class="settings-presets">
        <button id="useLocalBtn" class="link-btn">Use http://localhost:3000</button>
        <button id="resetApiBtn" class="link-btn">Reset to App URL</button>
      </div>
    </section>

    <section class="pinned-section">
      <div class="section-head">
        <span>Pinned Tabs (<span id="pinCount">0</span>/4)</span>
        <button id="clearBtn" class="link-btn">Clear</button>
      </div>
      <div id="pinnedList" class="pinned-list"></div>
      <div id="pinError" class="pin-error hidden"></div>
      <button id="openWebBtn" class="btn-compare" disabled>Compare in CleanCompare Tab</button>
      <div class="api-indicator">
        <span>Backend: <strong id="apiHostLabel"></strong></span>
      </div>
    </section>

    <section id="controlsBar" class="controls hidden">
      <label class="toggle-row">
        <input type="checkbox" id="diffOnlyToggle" checked />
        <span>Differences only</span>
      </label>
    </section>

    <main id="resultsArea" class="results"></main>
    <div id="quoteDrawer" class="quote-drawer hidden"></div>

    <script src="sidepanel.js"></script>
  </body>
</html>
`;

  const sidepanelCss = `* {
  box-sizing: border-box;
}
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  background: #f8fafc;
  color: #0f172a;
  font-size: 13px;
}
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  background: #ffffff;
  border-bottom: 1px solid #e2e8f0;
  position: sticky;
  top: 0;
  z-index: 10;
}
.topbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.brand {
  font-weight: 700;
  font-size: 15px;
  letter-spacing: -0.02em;
}
.btn-primary {
  background: #1d4ed8;
  color: #fff;
  border: none;
  border-radius: 6px;
  padding: 7px 11px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.btn-secondary {
  background: #0f172a;
  color: #fff;
  border: none;
  border-radius: 6px;
  padding: 6px 10px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.settings-panel {
  padding: 10px 14px;
  background: #f1f5f9;
  border-bottom: 1px solid #e2e8f0;
}
.settings-label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  color: #334155;
  margin-bottom: 6px;
}
.settings-row {
  display: flex;
  gap: 6px;
}
.settings-input {
  flex: 1;
  min-width: 0;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 5px 8px;
  font-size: 11px;
  font-family: monospace;
}
.settings-presets {
  margin-top: 6px;
}
.pinned-section {
  padding: 12px 14px;
  background: #ffffff;
  border-bottom: 1px solid #e2e8f0;
}
.section-head {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #475569;
  margin-bottom: 8px;
}
.link-btn {
  background: none;
  border: none;
  color: #64748b;
  cursor: pointer;
  font-size: 12px;
}
.pinned-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 10px;
}
.pin-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 7px 10px;
  background: #f8fafc;
}
.pin-title {
  font-weight: 600;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 240px;
}
.pin-meta {
  font-size: 11px;
  color: #64748b;
}
.btn-compare {
  width: 100%;
  padding: 9px;
  border-radius: 6px;
  border: none;
  background: #0f172a;
  color: #ffffff;
  font-weight: 600;
  cursor: pointer;
}
.btn-compare:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.btn-web {
  width: 100%;
  margin-top: 6px;
  padding: 8px;
  border-radius: 6px;
  border: 1px solid #1d4ed8;
  background: #eff6ff;
  color: #1d4ed8;
  font-weight: 600;
  font-size: 12px;
  cursor: pointer;
}
.btn-web:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.api-indicator {
  margin-top: 8px;
  font-size: 11px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.controls {
  padding: 8px 14px;
  background: #f1f5f9;
  border-bottom: 1px solid #e2e8f0;
}
.hidden {
  display: none;
}
.pin-error {
  margin-bottom: 10px;
  padding: 7px 10px;
  border-radius: 6px;
  border: 1px solid #fecaca;
  background: #fef2f2;
  color: #991b1b;
  font-size: 11px;
  line-height: 1.4;
}
.results {
  padding: 12px 14px 90px;
}
.matrix-table {
  width: 100%;
  border-collapse: collapse;
  background: #ffffff;
  border: 1px solid #e2e8f0;
}
.matrix-table th,
.matrix-table td {
  border-bottom: 1px solid #e2e8f0;
  border-right: 1px solid #e2e8f0;
  padding: 8px;
  text-align: left;
  vertical-align: top;
  font-size: 12px;
}
.cell-btn {
  background: none;
  border: none;
  padding: 0;
  text-align: left;
  cursor: pointer;
  color: inherit;
  font: inherit;
  width: 100%;
}
.cell-caveat {
  color: #b45309;
  font-weight: 600;
}
.cell-favorable {
  color: #15803d;
  font-weight: 600;
}
.quote-drawer {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  background: #0f172a;
  color: #f8fafc;
  padding: 12px 14px;
  font-size: 12px;
  border-top: 1px solid #334155;
}
`;

  const sidepanelJs = `const DEFAULT_API_BASE = ${JSON.stringify(cleanOrigin)};

let apiBase = DEFAULT_API_BASE;
let pinnedSources = [];
let latestResult = null;

const pinBtn = document.getElementById('pinBtn');
const settingsBtn = document.getElementById('settingsBtn');
const settingsPanel = document.getElementById('settingsPanel');
const apiBaseInput = document.getElementById('apiBaseInput');
const saveApiBtn = document.getElementById('saveApiBtn');
const useLocalBtn = document.getElementById('useLocalBtn');
const resetApiBtn = document.getElementById('resetApiBtn');
const clearBtn = document.getElementById('clearBtn');
const openWebBtn = document.getElementById('openWebBtn');
const apiHostLabel = document.getElementById('apiHostLabel');
const pinnedList = document.getElementById('pinnedList');
const pinCount = document.getElementById('pinCount');
const pinError = document.getElementById('pinError');
const controlsBar = document.getElementById('controlsBar');
const diffOnlyToggle = document.getElementById('diffOnlyToggle');
const resultsArea = document.getElementById('resultsArea');
const quoteDrawer = document.getElementById('quoteDrawer');

function updateApiIndicator() {
  try {
    apiHostLabel.textContent = new URL(apiBase).host;
  } catch {
    apiHostLabel.textContent = apiBase;
  }
}

function showPinError(msg) {
  if (!msg) {
    pinError.textContent = '';
    pinError.classList.add('hidden');
  } else {
    pinError.textContent = msg;
    pinError.classList.remove('hidden');
  }
}

async function loadSaved() {
  const data = await chrome.storage.local.get(['pinnedSources', 'latestResult', 'apiBase']);
  pinnedSources = Array.isArray(data.pinnedSources) ? data.pinnedSources : [];
  latestResult = data.latestResult || null;
  apiBase = (typeof data.apiBase === 'string' && data.apiBase.trim()) ? data.apiBase.trim().replace(/\\/+$/, '') : DEFAULT_API_BASE;
  apiBaseInput.value = apiBase;
  updateApiIndicator();
  renderPinned();
  renderResults();
}

function saveState() {
  chrome.storage.local.set({ pinnedSources, latestResult, apiBase });
}

settingsBtn.addEventListener('click', () => {
  settingsPanel.classList.toggle('hidden');
});

saveApiBtn.addEventListener('click', () => {
  const val = (apiBaseInput.value || '').trim().replace(/\\/+$/, '');
  if (!val.startsWith('http://') && !val.startsWith('https://')) {
    showPinError('Backend URL must start with http:// or https://');
    return;
  }
  apiBase = val;
  updateApiIndicator();
  saveState();
  showPinError('');
  settingsPanel.classList.add('hidden');
});

useLocalBtn.addEventListener('click', () => {
  apiBaseInput.value = 'http://localhost:3000';
  apiBase = 'http://localhost:3000';
  updateApiIndicator();
  saveState();
  showPinError('');
});

resetApiBtn.addEventListener('click', () => {
  apiBaseInput.value = DEFAULT_API_BASE;
  apiBase = DEFAULT_API_BASE;
  updateApiIndicator();
  saveState();
  showPinError('');
});

function renderPinned() {
  pinCount.textContent = String(pinnedSources.length);
  openWebBtn.disabled = pinnedSources.length < 2;
  pinnedList.textContent = '';

  if (pinnedSources.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'pin-meta';
    empty.textContent = 'Open 2 to 4 tabs (pricing, rentals, plans) and click "+ Pin Current Tab".';
    pinnedList.appendChild(empty);
    return;
  }

  pinnedSources.forEach((src) => {
    const card = document.createElement('div');
    card.className = 'pin-card';

    const info = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'pin-title';
    title.textContent = src.label;
    const meta = document.createElement('div');
    meta.className = 'pin-meta';
    meta.textContent = src.domain + ' · ' + Math.round((src.byteCount || 0) / 1024 * 10) / 10 + ' KB';
    info.appendChild(title);
    info.appendChild(meta);

    const removeBtn = document.createElement('button');
    removeBtn.className = 'link-btn';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => {
      pinnedSources = pinnedSources.filter((s) => s.id !== src.id);
      saveState();
      renderPinned();
    });

    card.appendChild(info);
    card.appendChild(removeBtn);
    pinnedList.appendChild(card);
  });
}

pinBtn.addEventListener('click', async () => {
  showPinError('');
  if (pinnedSources.length >= 4) {
    showPinError('Maximum 4 tabs can be pinned at once. Remove one to add another.');
    return;
  }

  pinBtn.disabled = true;
  pinBtn.textContent = 'Pinning...';

  try {
    let tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tabs || tabs.length === 0) {
      tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    }
    const tab = tabs[0];
    if (!tab || !tab.id) {
      throw new Error('No active browser tab found.');
    }

    const tabUrl = tab.url || '';
    if (!tabUrl.startsWith('http://') && !tabUrl.startsWith('https://')) {
      throw new Error('Switch to a regular http:// or https:// webpage tab (Chrome internal pages cannot be pinned).');
    }

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js']
    });

    const resp = await chrome.tabs.sendMessage(tab.id, { type: 'CLEANCOMPARE_EXTRACT' });
    if (!resp || !resp.ok || !resp.payload) {
      throw new Error('Could not read page content. Try refreshing the tab and pinning again.');
    }

    const p = resp.payload;
    if (!p.content || p.content.trim().length < 20) {
      throw new Error('Not enough readable text found on this tab to compare.');
    }

    const existingIdx = pinnedSources.findIndex((s) => s.url === p.url);
    const entry = {
      id: 'tab_' + tab.id + '_' + Date.now(),
      tabId: tab.id,
      label: p.title || p.domain,
      url: p.url,
      domain: p.domain,
      content: p.content,
      structuredData: p.structuredData,
      tableCount: p.tableCount,
      byteCount: p.byteCount
    };

    if (existingIdx >= 0) {
      pinnedSources[existingIdx] = entry;
    } else {
      pinnedSources.push(entry);
    }
    saveState();
    renderPinned();
  } catch (err) {
    showPinError(err && err.message ? err.message : 'Unable to pin the current tab.');
  } finally {
    pinBtn.disabled = false;
    pinBtn.textContent = '+ Pin Current Tab';
  }
});

clearBtn.addEventListener('click', () => {
  showPinError('');
  pinnedSources = [];
  latestResult = null;
  saveState();
  renderPinned();
  renderResults();
});

async function sendToCleanCompareTab() {
  if (pinnedSources.length < 2) return;
  showPinError('');
  openWebBtn.disabled = true;
  openWebBtn.textContent = 'Opening CleanCompare tab...';
  try {
    const targetOrigin = new URL(apiBase).origin;
    const existingTabs = await chrome.tabs.query({ url: targetOrigin + '/*' });
    let targetTab = existingTabs && existingTabs[0];

    if (targetTab && targetTab.id) {
      await chrome.tabs.update(targetTab.id, { active: true });
    } else {
      targetTab = await chrome.tabs.create({ url: apiBase, active: true });
      await new Promise((resolve) => {
        const timeout = setTimeout(() => {
          chrome.tabs.onUpdated.removeListener(listener);
          resolve();
        }, 12000);
        function listener(tabId, changeInfo, updatedTab) {
          const url = (updatedTab && updatedTab.url) || '';
          if (tabId === targetTab.id && changeInfo.status === 'complete' && url.startsWith(targetOrigin)) {
            chrome.tabs.onUpdated.removeListener(listener);
            clearTimeout(timeout);
            setTimeout(resolve, 350);
          }
        }
        chrome.tabs.onUpdated.addListener(listener);
      });
    }

    await chrome.scripting.executeScript({
      target: { tabId: targetTab.id },
      func: (items) => {
        try {
          localStorage.setItem('cleancompare_pending_import', JSON.stringify(items));
        } catch {
          // Ignore storage error
        }
        window.postMessage(
          { type: 'CLEANCOMPARE_IMPORT_TABS', items },
          window.location.origin
        );
      },
      args: [pinnedSources]
    });
  } catch (err) {
    showPinError(
      'Unable to send tabs to ' + apiBase + ': ' + (err && err.message ? err.message : 'Check Backend URL')
    );
  } finally {
    openWebBtn.disabled = pinnedSources.length < 2;
    openWebBtn.textContent = 'Compare in CleanCompare Tab';
  }
}

openWebBtn.addEventListener('click', sendToCleanCompareTab);

diffOnlyToggle.addEventListener('change', renderResults);

function showSourceQuote(sourceId, quote) {
  quoteDrawer.classList.remove('hidden');
  quoteDrawer.textContent = '';

  const label = document.createElement('div');
  label.style.fontWeight = '600';
  label.style.marginBottom = '4px';
  label.textContent = 'Verified Source Quote';

  const body = document.createElement('div');
  body.style.fontFamily = 'monospace';
  body.style.opacity = '0.9';
  body.textContent = '"' + quote + '"';

  const locateBtn = document.createElement('button');
  locateBtn.className = 'btn-primary';
  locateBtn.style.marginTop = '8px';
  locateBtn.textContent = 'Locate on Open Tab';
  locateBtn.addEventListener('click', async () => {
    const src = pinnedSources.find((s) => s.id === sourceId);
    if (src && src.tabId) {
      try {
        await chrome.tabs.update(src.tabId, { active: true });
        await chrome.scripting.executeScript({
          target: { tabId: src.tabId },
          files: ['content.js']
        });
        await chrome.tabs.sendMessage(src.tabId, { type: 'CLEANCOMPARE_HIGHLIGHT', quote });
      } catch {
        // Tab may have been closed since pinning
      }
    }
  });

  const closeBtn = document.createElement('button');
  closeBtn.className = 'link-btn';
  closeBtn.style.color = '#cbd5e1';
  closeBtn.style.marginLeft = '10px';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => quoteDrawer.classList.add('hidden'));

  quoteDrawer.appendChild(label);
  quoteDrawer.appendChild(body);
  quoteDrawer.appendChild(locateBtn);
  quoteDrawer.appendChild(closeBtn);
}

function renderResults() {
  resultsArea.textContent = '';
  if (!latestResult) {
    controlsBar.classList.add('hidden');
    return;
  }

  controlsBar.classList.remove('hidden');

  const summary = document.createElement('p');
  summary.style.marginTop = '0';
  summary.textContent = latestResult.verdictSummary || '';
  resultsArea.appendChild(summary);

  const table = document.createElement('table');
  table.className = 'matrix-table';
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  const attrTh = document.createElement('th');
  attrTh.textContent = 'Attribute';
  headRow.appendChild(attrTh);
  latestResult.sources.forEach((s) => {
    const th = document.createElement('th');
    th.textContent = s.domain || s.label;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  const rows = (latestResult.rows || []).filter((r) =>
    diffOnlyToggle.checked ? r.hasDifference : true
  );

  rows.forEach((row) => {
    const tr = document.createElement('tr');
    const tdAttr = document.createElement('td');
    tdAttr.style.fontWeight = '600';
    tdAttr.textContent = row.attribute;
    tr.appendChild(tdAttr);

    latestResult.sources.forEach((src) => {
      const cell = (row.cells || []).find((c) => c.sourceId === src.id);
      const td = document.createElement('td');
      const btn = document.createElement('button');
      btn.className = 'cell-btn';
      if (cell && cell.status === 'caveat') btn.classList.add('cell-caveat');
      if (cell && cell.status === 'favorable') btn.classList.add('cell-favorable');
      btn.textContent = cell ? cell.normalizedValue : 'Not listed';
      btn.addEventListener('click', () => {
        showSourceQuote(src.id, (cell && cell.sourceQuote) || 'No verbatim quote extracted.');
      });
      td.appendChild(btn);
      tr.appendChild(td);
    });

    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  resultsArea.appendChild(table);
}

loadSaved();
`;

  const readmeTxt = `CleanCompare Chrome Extension (Manifest V3)
===========================================

1. Unzip this folder onto your computer.
2. Open Google Chrome and navigate to: chrome://extensions
3. Turn ON "Developer mode" in the top-right corner.
4. Click "Load unpacked" and select this folder.
5. Click the CleanCompare extension icon on any tab to open the Side Panel.
6. Pin 2 to 4 open tabs (SaaS pricing, rentals, travel rules, or specs) and click "Compare in CleanCompare Tab".

Backend API Origin: ${cleanOrigin}
`;

  return [
    {
      path: 'manifest.json',
      language: 'json',
      description: 'Manifest V3 configuration with sidePanel, activeTab, scripting, and storage permissions.',
      content: manifestJson,
    },
    {
      path: 'background.js',
      language: 'javascript',
      description: 'Service worker enabling single-click Side Panel opening.',
      content: backgroundJs,
    },
    {
      path: 'content.js',
      language: 'javascript',
      description: 'DOM stripper extracting tables, JSON-LD, and text plus live quote highlighter.',
      content: contentJs,
    },
    {
      path: 'sidepanel.html',
      language: 'html',
      description: 'Side Panel markup for pinning active tabs and inspecting verified quotes.',
      content: sidepanelHtml,
    },
    {
      path: 'sidepanel.css',
      language: 'css',
      description: 'Compact high-density Side Panel stylesheet.',
      content: sidepanelCss,
    },
    {
      path: 'sidepanel.js',
      language: 'javascript',
      description: 'Side Panel controller connecting pinned tabs to the server-side Gemini comparison API.',
      content: sidepanelJs,
    },
    {
      path: 'README.txt',
      language: 'text',
      description: 'Step-by-step Chrome Developer Mode installation guide.',
      content: readmeTxt,
    },
  ];
}

export async function buildChromeExtensionZipBuffer(apiOrigin: string): Promise<Buffer> {
  const zip = new JSZip();
  const folder = zip.folder('cleancompare-extension');
  if (!folder) {
    throw new Error('Failed to create extension archive folder.');
  }

  const files = buildChromeExtensionFiles(apiOrigin);
  for (const file of files) {
    folder.file(file.path, file.content);
  }

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
