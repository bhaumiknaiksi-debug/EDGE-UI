import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { promisify } from 'node:util';

import { makeBackend9d5a341Fixtures } from './fixtures/backend-9d5a341.mjs';

const execFileAsync = promisify(execFile);

const ROOT = process.cwd();
const CHROME_CANDIDATES = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

async function findChrome() {
  for (const p of CHROME_CANDIDATES) {
    try { await fs.access(p); return p; } catch (_) {}
  }
  return null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
  }
  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', ev => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 10000);
      this.pending.set(id, {
        resolve: v => { clearTimeout(t); resolve(v); },
        reject: e => { clearTimeout(t); reject(e); }
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error('Runtime exception: ' + JSON.stringify(res.exceptionDetails.exception || res.exceptionDetails));
    }
    return res.result?.value;
  }
  close() { try { this.ws.close(); } catch (_) {} }
}

(async () => {
  const chromePath = await findChrome();
  if (!chromePath) {
    console.log('SKIP browser-layout-check: chromium/chrome binary not found');
    return;
  }

  let activeScenario = 'READY_TO_EXECUTE';
  let activeMarketPhase = 'OPEN';
  let baseUrl = '';
  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url, baseUrl || 'http://127.0.0.1');
      const nowIso = new Date().toISOString();
      const fixtures = makeBackend9d5a341Fixtures(nowIso);
      const currentFixture = fixtures[activeScenario] || fixtures.READY_TO_EXECUTE;
      if (reqUrl.pathname === '/api/v1/market/status') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          phase: activeMarketPhase,
          serverTime: nowIso,
          lastFetch: Date.now(),
          liveDataFresh: activeMarketPhase === 'OPEN',
          minutesRemaining: activeMarketPhase === 'OPEN' ? 120 : 0,
          nextOpen: activeMarketPhase === 'OPEN' ? null : new Date(Date.now() + 86400000).toISOString()
        }));
        return;
      }
      if (reqUrl.pathname === '/data' || reqUrl.pathname === '/analysis' || reqUrl.pathname === '/api/v1/dashboard') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(currentFixture));
        return;
      }
      if (reqUrl.pathname === '/history') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ entries: [{ ts: new Date(Date.now() - 120000).toISOString(), spot: 25360 }, { ts: nowIso, spot: 25383.5 }] }));
        return;
      }
      if (reqUrl.pathname === '/api/v1/push/config') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ enabled: false }));
        return;
      }
      if (reqUrl.pathname === '/api/v1/trade-snapshots/status' || reqUrl.pathname === '/api/v1/trade-plans' || reqUrl.pathname === '/evidence/signal-funnel') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ enabled: false, status: 'UNAVAILABLE', funnel: {}, topRejections: [], researchDiagnostics: [] }));
        return;
      }
      const rel = reqUrl.pathname === '/' ? '/index.html' : reqUrl.pathname;
      const safePath = path.resolve(ROOT, '.' + rel);
      if (!safePath.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
      let content = await fs.readFile(safePath);
      if (rel === '/index.html') {
        const htmlStr = content.toString('utf8')
          .replace('content="https://edge-backend-r1ng.onrender.com"', `content="${baseUrl}"`)
          .replace(/connect-src 'self' [^;]+;/, `connect-src 'self' ${baseUrl};`);
        content = Buffer.from(htmlStr, 'utf8');
      }
      const ext = path.extname(safePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(content);
    } catch (_) {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  await new Promise(r => server.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const screenshotDir = process.env.EDGE_SCREENSHOT_DIR || '';
  if (screenshotDir) await fs.mkdir(screenshotDir, { recursive: true });

  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'edge-chrome-'));
  const chrome = spawn(chromePath, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, 'about:blank'
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let cdp = null;
  try {
    const devToolsLine = await new Promise((resolve, reject) => {
      let buf = '';
      const t = setTimeout(() => reject(new Error('Timed out waiting for Chrome DevTools WS')), 10000);
      const onData = d => {
        buf += d.toString();
        const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) { clearTimeout(t); resolve(m[1]); }
      };
      chrome.stderr.on('data', onData);
      chrome.stdout.on('data', onData);
    });

    const pages = await (await fetch(devToolsLine.replace(/^ws:/, 'http:').replace(/\/devtools\/browser\/.*$/, '/json/list'))).json();
    const pageWs = pages.find(p => p.type === 'page')?.webSocketDebuggerUrl;
    assert.ok(pageWs, 'No CDP page target found');

    cdp = new CDPClient(pageWs);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');

    await cdp.send('Page.navigate', { url: baseUrl + '/' });
    await new Promise(r => setTimeout(r, 1200));

    // Confirm config loaded cleanly from meta[name="edge-backend-url"]
    const cfgUrl = await cdp.evaluate('window.EDGE_CONFIG && window.EDGE_CONFIG.backendUrl');
    assert.equal(cfgUrl, baseUrl, 'config.js must resolve baseUrl cleanly');

    async function saveShot(name, selector) {
      if (!screenshotDir) return;
      if (selector) {
        await cdp.evaluate(`(() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          if (el) el.scrollIntoView({ block: 'start', behavior: 'instant' });
        })()`);
        await new Promise(r => setTimeout(r, 80));
      }
      const res = await cdp.send('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(screenshotDir, `${name}.png`), Buffer.from(res.data, 'base64'));
      await cdp.evaluate('window.scrollTo(0, 0)');
    }

    const viewports = [
      { width: 1280, height: 712, label: 'desktop-1280' },
      { width: 768, height: 1024, label: 'tablet-768' },
      { width: 390, height: 844, label: 'iphone-390' },
      { width: 320, height: 568, label: 'compact-320' }
    ];

    for (const vp of viewports) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.width, height: vp.height, deviceScaleFactor: 2, mobile: vp.width <= 768
      });
      await new Promise(r => setTimeout(r, 150));

      for (const mode of ['simple', 'pro']) {
        await cdp.evaluate(`document.querySelector('[data-view-mode="${mode}"]').click()`);
        for (const tab of ['radar', 'trade', 'lab']) {
          await cdp.evaluate(`document.querySelector('[data-edge-tab="${tab}"]').click()`);
          if (tab === 'lab' && mode === 'pro') {
            await cdp.evaluate(`(() => { const d = document.getElementById('edge-advanced-diagnostics'); if (d) d.open = true; })()`);
          }
          await new Promise(r => setTimeout(r, 90));

          const metrics = await cdp.evaluate(`(() => {
            const overflow = document.documentElement.scrollWidth - window.innerWidth;
            const text = document.body.innerText || '';
            const hasLiteralNewline = text.includes('\\\\n');
            const recBtn = document.querySelector('.reconnect-btn');
            const recRect = recBtn ? recBtn.getBoundingClientRect() : { width: 0, height: 0 };
            const analyseBtn = document.querySelector('.analyse-btn');
            const analyseOpenVisible = !!(analyseBtn && analyseBtn.offsetParent !== null);
            const analyseClipped = analyseOpenVisible && (analyseBtn.scrollWidth > analyseBtn.clientWidth + 1);
            const simpleDte = document.getElementById('simple-dte')?.textContent || '';
            const rowText = document.getElementById('stitch-matrix')?.innerText || '';
            window.scrollTo(0, document.body.scrollHeight);
            const footerRect = document.querySelector('footer')?.getBoundingClientRect();
            const dock = document.getElementById('edge-state-dock');
            const dockVisible = dock && getComputedStyle(dock).display !== 'none';
            const dockRect = dockVisible ? dock.getBoundingClientRect() : null;
            const dockOverFooter = !!(dockRect && footerRect && dockRect.top < footerRect.bottom - 2 && dockRect.bottom > footerRect.top + 2);
            window.scrollTo(0, 0);
            const battleMetaVisible = !!(document.getElementById('battle-entry-meta')?.offsetParent);
            const actionGeoVisible = !!(document.getElementById('entry-geometry-wrap')?.offsetParent);
            const decisionBadge = document.getElementById('decision-action')?.textContent || '';
            const battleText = document.getElementById('battle-entry-meta')?.innerText || '';
            const actionText = document.getElementById('decision-card')?.innerText || '';
            return { overflow, hasLiteralNewline, recW: recRect.width, analyseOpenVisible, analyseClipped, simpleDte, rowText, dockOverFooter, battleMetaVisible, actionGeoVisible, decisionBadge, battleText, actionText };
          })()`);

          assert.ok(metrics.overflow <= 1, `${vp.label} ${mode}/${tab} horizontal overflow: ${metrics.overflow}px`);
          assert.equal(metrics.hasLiteralNewline, false, `${vp.label} ${mode}/${tab} contains literal backslash-n in DOM text`);
          assert.ok(metrics.recW > 0, `${vp.label} ${mode}/${tab} RECONNECT button must stay visible`);
          if (tab === 'lab' && mode === 'pro') assert.equal(metrics.analyseOpenVisible, true, `${vp.label} ${mode}/${tab} expected open strike analyser button`);
          assert.equal(metrics.analyseClipped, false, `${vp.label} ${mode}/${tab} READ THE ROOM button clipped`);
          assert.equal(metrics.simpleDte, '1 DAY LEFT', `${vp.label} DTE grammar check failed: ${metrics.simpleDte}`);
          assert.ok(!/·\s+·/.test(metrics.rowText), `${vp.label} stitch matrix contains blank middot separator`);
          assert.equal(metrics.dockOverFooter, false, `${vp.label} ${mode}/${tab} floating dock overlapped footer at scroll bottom`);

          if (mode === 'simple') {
            assert.equal(metrics.battleMetaVisible, false, `${vp.label} Simple mode must hide Battlefield structural geometry`);
            assert.equal(metrics.actionGeoVisible, false, `${vp.label} Simple mode must hide Pro entry geometry`);
          } else if (tab === 'radar') {
            assert.equal(metrics.battleMetaVisible, true, `${vp.label} Pro radar must show structural entry geometry in Battlefield`);
            assert.ok(metrics.battleText.includes('ORB HIGH') && metrics.battleText.includes('25,365') && metrics.battleText.includes('25,335'), `${vp.label} Battlefield missing anchor/invalidation levels`);
          } else if (tab === 'trade') {
            assert.equal(metrics.actionGeoVisible, true, `${vp.label} Pro action must show structural entry geometry`);
            assert.equal(metrics.decisionBadge, 'READY');
            assert.ok(metrics.actionText.includes('₹84.20') && metrics.actionText.includes('NIFTY 25,335') && metrics.actionText.includes('₹148.00') && metrics.actionText.includes('₹175.50') && metrics.actionText.includes('1.25x') && metrics.actionText.includes('2.23x'), `${vp.label} Pro action missing full directional risk geometry`);
          }

          if (vp.label === 'desktop-1280' && mode === 'pro' && tab === 'radar') {
            await saveShot('pro-radar-ready-1280x712', '.battlefield-card');
          }
          if (vp.label === 'desktop-1280' && mode === 'pro' && tab === 'trade') {
            await saveShot('pro-trade-ready-1280x712', '#decision-block');
          }
          if (vp.label === 'iphone-390' && mode === 'pro' && tab === 'radar') {
            await saveShot('pro-radar-ready-390x844', '.battlefield-card');
          }
          if (vp.label === 'iphone-390' && mode === 'pro' && tab === 'trade') {
            await saveShot('pro-trade-ready-390x844', '#decision-block');
          }
          if (vp.label === 'iphone-390' && mode === 'simple' && tab === 'radar') {
            await saveShot('simple-radar-ready-390x844', '#simple-tier-a');
          }
          if (vp.label === 'compact-320' && mode === 'pro' && tab === 'trade') {
            await saveShot('pro-trade-ready-320x568', '#risk-table-wrap');
          }
        }
      }
    }

    // Cycle through remaining backend 9d5a341 execution states + credit spread in real browser Pro/Trade view (iPhone 390x844).
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.evaluate(`document.querySelector('[data-view-mode="pro"]').click(); document.querySelector('[data-edge-tab="trade"]').click();`);
    const browserFixtures = makeBackend9d5a341Fixtures(new Date().toISOString());
    const stateChecks = [
      ['WAIT_FOR_TRIGGER', 'OPEN', 'WAIT TRIGGER', ['ORB LOW', 'NIFTY 25,310', 'NIFTY 25,360', 'VWAP PULLBACK ACTIVE', 'FALSE-BREAK GUARDED']],
      ['WAIT_FOR_PRICE', 'OPEN', 'WAIT PRICE', ['VWAP', 'NIFTY 25,372', 'EXHAUSTED']],
      ['WAIT_FOR_LIQUIDITY', 'OPEN', 'WAIT LIQUIDITY', ['ORB HIGH', '14.5%']],
      ['POSITION_BLOCKED', 'OPEN', 'POSITION BLOCKED', ['Daily loss allowance', 'POSITION BLOCKED']],
      ['MARKET_CLOSED', 'CLOSED', 'MARKET CLOSED', ['HISTORICAL SNAPSHOT · NOT LIVE', 'UNAVAILABLE']],
      ['NO_TRADE', 'OPEN', 'NO TRADE', ['NO TRADE']],
      ['BULL_PUT_SPREAD', 'OPEN', 'READY', ['42.50 pts (SPREAD CREDIT)', '71.25 pts (SPREAD DEBIT)', '21.25 pts (SPREAD DEBIT)', '10.63 pts (SPREAD DEBIT)', '0.74x', '1.11x', 'NIFTY 25258']]
    ];
    for (const [key, phase, expectedBadge, expectedStrings] of stateChecks) {
      activeScenario = key;
      activeMarketPhase = phase;
      await cdp.evaluate(`(() => {
        const ts = new Date().toISOString();
        window.edgeBackendMarketStatus = ${JSON.stringify({ phase, serverTime: new Date().toISOString(), lastFetch: Date.now(), liveDataFresh: phase === 'OPEN' })};
        window.edgeBackendMarketStatusCheckedAt = Date.now();
        const fx = ${JSON.stringify(browserFixtures[key])};
        fx.timestamp = ts;
        render(fx);
      })()`);
      await new Promise(r => setTimeout(r, 80));
      const view = await cdp.evaluate(`({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        badge: document.getElementById('decision-action')?.textContent || '',
        cardText: document.getElementById('decision-card')?.innerText || ''
      })`);
      assert.ok(view.overflow <= 1, `${key} overflow in Pro/Trade 390x844: ${view.overflow}px`);
      assert.equal(view.badge, expectedBadge, `${key} badge mismatch in browser: ${view.badge}`);
      for (const s of expectedStrings) {
        assert.ok(view.cardText.includes(s), `${key} rendered DOM missing "${s}"`);
      }
      if (key === 'BULL_PUT_SPREAD') {
        assert.doesNotMatch(view.cardText, /NIFTY 71\.25|NIFTY 21\.25|NIFTY 10\.63/, 'Spread debit prices must not appear with NIFTY label');
        await saveShot('pro-trade-spread-390x844', '#decision-block');
        await saveShot('pro-trade-spread-risk-390x844', '#risk-table-wrap');
      }
      if (key === 'WAIT_FOR_PRICE') await saveShot('pro-trade-wait-price-390x844', '#decision-block');
      if (key === 'MARKET_CLOSED') await saveShot('pro-trade-market-closed-390x844', '#decision-block');
    }

    // Verify 3-state provenance badges (LIVE / HISTORICAL / UNVERIFIED) in real Chrome DOM
    await cdp.evaluate(`(() => { pollGeneration++; clearTimeout(pollTimer); })()`);
    await cdp.evaluate(`(() => {
      const fx = ${JSON.stringify(browserFixtures.READY_TO_EXECUTE)};
      fx.timestamp = new Date().toISOString();
      window.edgeBackendMarketStatus = { phase: 'OPEN', serverTime: fx.timestamp, lastFetch: Date.now(), liveDataFresh: true };
      window.edgeBackendMarketStatusCheckedAt = Date.now();
      render(fx);
    })()`);
    await new Promise(r => setTimeout(r, 60));
    const domLive = await cdp.evaluate(`({
      decState: document.getElementById('decision-provenance')?.getAttribute('data-provenance-state'),
      decText: document.getElementById('decision-provenance')?.textContent || '',
      battleState: document.getElementById('battle-provenance')?.getAttribute('data-provenance-state'),
      overflow: document.documentElement.scrollWidth - window.innerWidth
    })`);
    assert.equal(domLive.decState, 'LIVE');
    assert.equal(domLive.battleState, 'LIVE');
    assert.match(domLive.decText, /^LIVE MARKET DATA/);
    assert.ok(domLive.overflow <= 1, 'LIVE provenance overflow: ' + domLive.overflow);

    await cdp.evaluate(`(() => {
      const fx = ${JSON.stringify(browserFixtures.READY_TO_EXECUTE)};
      fx.timestamp = new Date().toISOString();
      window.edgeBackendMarketStatus = null;
      window.edgeBackendMarketStatusCheckedAt = 0;
      render(fx);
    })()`);
    await new Promise(r => setTimeout(r, 60));
    const domUnverified = await cdp.evaluate(`({
      decState: document.getElementById('decision-provenance')?.getAttribute('data-provenance-state'),
      decText: document.getElementById('decision-provenance')?.textContent || '',
      battleState: document.getElementById('battle-provenance')?.getAttribute('data-provenance-state'),
      battleNote: document.getElementById('battle-note')?.textContent || '',
      badge: document.getElementById('decision-action')?.textContent || '',
      overflow: document.documentElement.scrollWidth - window.innerWidth
    })`);
    assert.equal(domUnverified.decState, 'UNVERIFIED');
    assert.equal(domUnverified.battleState, 'UNVERIFIED');
    assert.match(domUnverified.decText, /^UNVERIFIED DATA · NOT LIVE/);
    assert.match(domUnverified.battleNote, /Live market status unverified/);
    assert.equal(domUnverified.badge, 'READY', 'UNVERIFIED provenance must not alter backend decision state');
    assert.ok(domUnverified.overflow <= 1, 'UNVERIFIED provenance overflow: ' + domUnverified.overflow);

    await cdp.evaluate(`(() => {
      const fx = ${JSON.stringify(browserFixtures.READY_TO_EXECUTE)};
      fx.timestamp = new Date(Date.now() - 180000).toISOString();
      window.edgeBackendMarketStatus = { phase: 'OPEN', serverTime: new Date().toISOString(), lastFetch: Date.now(), liveDataFresh: true };
      window.edgeBackendMarketStatusCheckedAt = Date.now();
      render(fx);
    })()`);
    await new Promise(r => setTimeout(r, 60));
    const domStaleHist = await cdp.evaluate(`({
      decState: document.getElementById('decision-provenance')?.getAttribute('data-provenance-state'),
      decText: document.getElementById('decision-provenance')?.textContent || '',
      battleState: document.getElementById('battle-provenance')?.getAttribute('data-provenance-state'),
      overflow: document.documentElement.scrollWidth - window.innerWidth
    })`);
    assert.equal(domStaleHist.decState, 'HISTORICAL');
    assert.equal(domStaleHist.battleState, 'HISTORICAL');
    assert.match(domStaleHist.decText, /^HISTORICAL SNAPSHOT · NOT LIVE/);
    assert.ok(domStaleHist.overflow <= 1, 'HISTORICAL provenance overflow: ' + domStaleHist.overflow);

    // Check zero CSP, Log, console.error, or uncaught exception events
    const logErrors = cdp.events
      .filter(e =>
        (e.method === 'Log.entryAdded' && (e.params?.entry?.level === 'error' || /frame-ancestors|Content Security Policy/i.test(e.params?.entry?.text || ''))) ||
        (e.method === 'Runtime.consoleAPICalled' && e.params?.type === 'error') ||
        e.method === 'Runtime.exceptionThrown'
      );
    assert.equal(logErrors.length, 0, 'Unexpected browser console/CSP/runtime errors: ' + JSON.stringify(logErrors));

    console.log('Browser layout & interaction check PASS across 1280x712, 768x1024, 390x844, 320x568 (Simple/Pro x 3 tabs + all 7 execution states & geometry)');
  } finally {
    if (cdp) cdp.close();
    await new Promise(resolve => {
      const done = () => resolve();
      chrome.once('exit', done);
      try { chrome.kill('SIGKILL'); } catch (_) { done(); }
      setTimeout(done, 1500).unref();
    });
    server.close();
    await fs.rm(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
  }
})();

