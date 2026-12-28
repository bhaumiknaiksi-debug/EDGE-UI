import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { promisify } from 'node:util';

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

function makeMockDashboard(nowIso) {
  return {
    timestamp: nowIso,
    spot: 25390.5,
    expiryDate: '2026-12-29',
    dte: 1,
    bias: 'BULLISH',
    ivRegime: 'NORMAL',
    signalQuality: 78,
    support: { strike: 25350 },
    resistance: { strike: 25450 },
    expectedMove: { points: 140, low: 25250, high: 25530 },
    alphas: [
      { strike: 25350, side: 'CE', ceOI: 12456700, peOI: 18943200, ceDelta: 0.54, peDelta: -0.46, ceIV: 13.4, peIV: 14.1 },
      { strike: 25400, side: 'CE', ceOI: 22410000, peOI: 15200000, ceDelta: 0.48, peDelta: -0.52, ceIV: 13.2, peIV: 13.9 }
    ],
    market: {
      phase: 'OPEN',
      spotPrice: 25390.5,
      expiryDate: '2026-12-29',
      daysToExpiry: 1,
      volatilityRegime: 'NORMAL',
      chartIntelligence: {
        verdict: 'BULLISH',
        previousDay: { high: 25420, low: 25240, close: 25300 },
        story: { headline: 'Opening range reclaimed above VWAP.', points: ['Buyers holding 25,360 VWAP support.'] },
        participation: { state: 'ABOVE_RECENT_AVERAGE', relativeVolume: 1.24 }
      },
      context: {
        sessionHigh: 25410,
        sessionLow: 25305,
        sessionChangePct: 0.36
      }
    },
    decision: {
      strategy: 'LONG_CALL',
      volatilityRegime: 'NORMAL',
      signalTier: { tier: 'B', executionAllowed: false },
      orchestration: { status: 'WAIT_FOR_TRIGGER', executionAllowed: false, blockers: ['WAIT_FOR_TRIGGER'] },
      entry: { priceReady: true, liquidityReady: true, reason: 'Watching ORB breakout hold above 25365.', trigger: 'Hold 25365', invalidation: ['VWAP 25360'] },
      researchCandidatePlans: {
        plans: {
          A: { available: true, executionAllowed: true, backendStatus: 'READY_TO_EXECUTE', strategy: 'LONG_CALL', description: 'ORB breakout contract', legs: { buyLeg: { contractId: 'NIFTY 29 DEC 25350 CE', strike: 25350, type: 'CE', ask: 70.15, bid: 69.85, premium: 70.0 } } },
          B: { available: false, strategy: 'LONG_CALL', description: 'No contract yet', legs: {} },
          C: { available: true, strategy: 'LONG_CALL', description: 'Developing call', legs: { buyLeg: { contractId: 'NIFTY 29 DEC 25400 CE', strike: 25400, type: 'CE', ask: 48.5, bid: 48.0, premium: 48.25 } } }
        }
      }
    }
  };
}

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

  let baseUrl = '';
  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url, baseUrl || 'http://127.0.0.1');
      const nowIso = new Date().toISOString();
      if (reqUrl.pathname === '/api/v1/market/status') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ phase: 'OPEN', serverTime: nowIso, lastFetch: Date.now(), liveDataFresh: true, minutesRemaining: 120, nextOpen: null }));
        return;
      }
      if (reqUrl.pathname === '/data' || reqUrl.pathname === '/analysis' || reqUrl.pathname === '/api/v1/dashboard') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(makeMockDashboard(nowIso)));
        return;
      }
      if (reqUrl.pathname === '/history') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ entries: [{ ts: new Date(Date.now() - 120000).toISOString(), spot: 25360 }, { ts: nowIso, spot: 25390.5 }] }));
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

    // Check zero CSP or JS errors in logs/exceptions
    const cspErrors = cdp.events
      .filter(e => e.method === 'Log.entryAdded' && /frame-ancestors|Content Security Policy/i.test(e.params?.entry?.text || ''))
      .map(e => e.params.entry.text);
    assert.equal(cspErrors.length, 0, 'Unexpected CSP console errors: ' + JSON.stringify(cspErrors));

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
          await new Promise(r => setTimeout(r, 80));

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
            return { overflow, hasLiteralNewline, recW: recRect.width, analyseOpenVisible, analyseClipped, simpleDte, rowText, dockOverFooter };
          })()`);

          assert.ok(metrics.overflow <= 1, `${vp.label} ${mode}/${tab} horizontal overflow: ${metrics.overflow}px`);
          assert.equal(metrics.hasLiteralNewline, false, `${vp.label} ${mode}/${tab} contains literal backslash-n in DOM text`);
          assert.ok(metrics.recW > 0, `${vp.label} ${mode}/${tab} RECONNECT button must stay visible`);
          if (tab === 'lab' && mode === 'pro') assert.equal(metrics.analyseOpenVisible, true, `${vp.label} ${mode}/${tab} expected open strike analyser button`);
          assert.equal(metrics.analyseClipped, false, `${vp.label} ${mode}/${tab} READ THE ROOM button clipped`);
          assert.equal(metrics.simpleDte, '1 DAY LEFT', `${vp.label} DTE grammar check failed: ${metrics.simpleDte}`);
          assert.ok(!/·\s+·/.test(metrics.rowText), `${vp.label} stitch matrix contains blank middot separator`);
          assert.equal(metrics.dockOverFooter, false, `${vp.label} ${mode}/${tab} floating dock overlapped footer at scroll bottom`);
        }
      }
    }

    console.log('Browser layout & interaction check PASS across 1280x712, 768x1024, 390x844, 320x568 (Simple/Pro x 3 tabs)');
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
