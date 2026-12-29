import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { makeBackend9d5a341Fixtures } from "./fixtures/backend-9d5a341.mjs";

const [html, push, worker, pwa, vercel] = await Promise.all([
  readFile("index.html", "utf8"),
  readFile("web-push.js", "utf8"),
  readFile("sw.js", "utf8"),
  readFile("pwa.js", "utf8"),
  readFile("vercel.json", "utf8")
]);

// Compile every inline script: native app/PWA JavaScript syntax must remain valid.
let inlineCount = 0;
for (const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
  if (!match[1].trim()) continue;
  new vm.Script(match[1], { filename: "index.html inline script" });
  inlineCount++;
}
assert.ok(inlineCount >= 1);
new vm.Script(push, { filename: "web-push.js" });
new vm.Script(worker, { filename: "sw.js" });
new vm.Script(pwa, { filename: "pwa.js" });

const kiteImporter = await readFile("kite-import.js", "utf8");
const kiteJournal = await readFile("trade-log.js", "utf8");
new vm.Script(kiteImporter,{filename:"kite-import.js"});
new vm.Script(kiteJournal,{filename:"trade-log.js"});
assert.match(html,/id="kite-file"/,"Kite import input must be inside the trade journal");
assert.match(html,/id="kite-import-confirm" disabled hidden/,"Import requires a deliberate review-and-confirm click");
assert.match(html,/id="kite-history-summary"/,"Broker history must be visible in Control");
assert.match(html,/id="journal-history-filter"/,"Tradebook P&L filter must exist");
assert.match(html,/<table class="kite-trades-table">/,"Broker fills must render as a compact table");
assert.match(html,/id="journal-manual-tools"/,"Risk and manual reconciliation must remain accessible in Advanced");
assert.match(html,/id="journal-entry-details"/,"Manual trade entry must remain available but collapsed");
assert.doesNotMatch(html.slice(html.indexOf('<section id="trade-log"'),html.indexOf('</section>',html.indexOf('<section id="trade-log"'))),/₹10,000 capital ceiling/,"Trade Log must not show capital headline");
assert.ok(kiteJournal.includes("$('journal-login').hidden=true"),"Owner prompt must disappear after successful unlock");
assert.match(kiteJournal,/data-label/,"Compact rows must retain accessible field labels");
assert.match(kiteJournal,/trade\.grossPnl/,"Gross P&L must come only from backend-reconciled fills");
assert.match(kiteImporter,/DecompressionStream\('deflate-raw'\)/,"XLSX must work locally without a third-party CDN");
assert.match(kiteImporter,/kite:import/,"Import must remain behind an explicit confirmation event");
assert.match(kiteJournal,/mutate\('\/import',\{clientId:/,"Tradebook history remains behind owner-protected API");
assert.ok(kiteJournal.includes("mutate('/pnl',statement)"),"P&L reports must be owner-authorized separately");
assert.match(kiteImporter,/function parsePnl\(rows\)/,"Local Excel parser must recognize P&L reports");
assert.match(html,/id="kite-report-period"/,"Overlapping report periods must be selectable, never combined");
assert.match(html,/id="kite-pnl-net"/,"Net P&L needs a broker-statement-only display");
assert.match(kiteJournal,/kind==='PNL_ONLY'/,"Statement-only rows must be distinguished from exact fills");
assert.match(worker,/kite-import\.js/,"PWA must bundle the offline Kite importer");
const alerts = html.indexOf('id="edge-alert-settings"');
const lab = html.indexOf('<div id="tab-lab" class="edge-panel" role="tabpanel">');
const radar = html.indexOf('id="tab-radar"');
const trade = html.indexOf('id="tab-trade"');
const marketContext = html.indexOf('id="edge-market-context"');
const insights = html.indexOf('id="stitch-insights"');
const advanced = html.indexOf('id="edge-advanced-diagnostics"');
assert.ok(lab > trade && alerts > lab && advanced > lab && alerts > advanced,
  "Journal, advanced diagnostics and alert controls must live inside Control");
assert.ok(radar < marketContext && marketContext < insights && insights < trade,
  "Existing Market Context and option intelligence must be nested into Home before Signals");
assert.deepEqual([...html.matchAll(/data-edge-tab="([^"]+)"/g)].map(m=>m[1]),['radar','trade','lab'],
  "Navigation must have only Command, Intelligence and Control");
assert.doesNotMatch(html,/id="tab-flow"|data-section="flow"/,"Insights must not remain a separate route");
assert.match(html,/<details class="edge-advanced-diagnostics" id="edge-advanced-diagnostics">/,
  "Optional diagnostics must be collapsed by default");
assert.match(html,/function initAdvancedDiagnostics\(\)/,"Advanced diagnostics must load on demand");
assert.doesNotMatch(html,/\/evidence\/(intelligence|health|price-action)/,
  "Removed research screens must not trigger network requests");
assert.match(html,/\/evidence\/signal-funnel/,
  "Why-EDGE-says-no diagnostics must remain available");
assert.ok(html.indexOf('id="edge-refresh-app"') > lab,
  "Recovery controls must also move out of the global header");
assert.ok(html.indexOf('id="simple-signal-terminal"') > 0 &&
  html.indexOf('id="simple-signal-terminal"') < radar,
  "Simple three-call terminal must appear before Pro panels");
for (const t of ["a","b","c"]) {
  assert.match(html, new RegExp('id="simple-tier-'+t+'-status"'));
}
assert.match(html, /body:not\(\.pro-mode\) \.edge-panel/,
  "Simple mode must hide the full Pro dashboard");
assert.doesNotMatch(html,/id="ev-oos-friction"|id="ev-wf-profile"/,
  "Research-only brokerage models must not clutter the trading interface");
assert.match(html, /<details class="edge-alerts-entry"/);
assert.match(html, /id="edge-push-slot"/);
assert.match(push, /slot\.replaceChildren\(box\)/);
assert.match(push, /Promise\.race\(/, "Service-worker readiness must have a bounded timeout");
assert.match(worker, /edge-shell-v17/, "Users must get a refreshed PWA shell");
assert.match(worker, /fetch\(request, \{ cache: "no-store" \}\)/, "PWA should prefer uncached app shell and JS");
assert.match(html, /id="edge-refresh-app"/, "Update/reload control must remain accessible in Lab");
assert.match(pwa, /edgeApplyMarketStatus/, "Market status must be applied from the backend");
assert.match(html, /window\.edgeApplyMarketStatus=function\(\)\{updateMarketStatusUI\(\);renderSimpleSignals\(\);\}/, "UI must refresh both market and simple-tier presentation from backend status");
assert.doesNotMatch(html.slice(html.indexOf("  function updateMarketStatusUI()"),html.indexOf("  function startMarketStatusTimer()")), /status=getMarketStatus\(\)/, "Device clock must not set OPEN state");
const headers = JSON.parse(vercel).headers;
assert.ok(headers.some(x=>x.source==="/"&&x.headers.some(h=>/no-store/.test(h.value))), "Root HTML must revalidate");
assert.ok(headers.some(x=>x.source==="/sw.js"&&x.headers.some(h=>/no-store/.test(h.value))), "SW must revalidate");
assert.match(worker, /response\.ok && \(response\.headers\.get\("content-type"\)/,
  "Only valid HTML responses may update the cached app shell");

// Execute the real polling implementation with a controllable fake network.
const begin = html.indexOf("  // -- Polling ----------------------------------------------------------------");
const finish = html.indexOf("  // -- Main render", begin);
assert.ok(begin > 0 && finish > begin);
const implementation = html.slice(begin, finish);
assert.doesNotMatch(implementation, /setInterval\(fetchData/, "Recurring polls cannot abort in-flight requests");
let timerId = 0;
const timers = new Map();
const requests = [];
const statuses = [];
let rendered = 0;
let aborted = 0;
class FakeAbortController {
  constructor() { this.signal = { aborted: false }; }
  abort() { if (!this.signal.aborted) { this.signal.aborted = true; aborted++; } }
}
const sandbox = {
  AbortController: FakeAbortController,
  setTimeout(callback, delay) { const id = ++timerId; timers.set(id, { callback, delay }); return id; },
  clearTimeout(id) { timers.delete(id); },
  fetch(url, options) { return new Promise((resolve, reject) => requests.push({url, options, resolve, reject})); },
  setStatus(status) { statuses.push(status); },
  setText() {},
  nowStr() { return "12:00:00"; },
  render() { rendered++; },
  window: { addEventListener() {}, edgeBackendMarketStatus: { phase: "OPEN" }, edgeBackendMarketStatusCheckedAt: Date.now() },
  navigator: { onLine: true },
  document: { addEventListener() {}, getElementById() { return null; }, visibilityState: "visible" },
  Date,
  BACKEND: "https://example.test"
};
vm.createContext(sandbox);
vm.runInContext(`
var pollTimer, activeFetchController = null, pollGeneration = 0;
var pollDelay = 5000, maxPollWaitMs = 60000;
var consecutiveFails = 0, lastDataTime = 0, lastData = null;
` + implementation, sandbox);

sandbox.startPolling();
assert.equal(requests.length, 1);
assert.equal(timers.size, 1, "Only the 60-second watchdog should run during an in-flight fetch");
assert.equal([...timers.values()][0].delay, 60000);
assert.equal(aborted, 0);
assert.equal(requests[0].options.cache, "no-store");

// A 15-second cold-start response must be allowed to finish, without a 5-second abort.
requests[0].resolve({ ok: true, json: async () => ({spot:12345,timestamp:new Date().toISOString(),market:{phase:"OPEN"}}) });
for(let i=0; i<15; i++) await Promise.resolve();
assert.equal(rendered, 1, "Finished cold start must render");
assert.equal(statuses.at(-1), "live");
assert.equal(aborted, 0, "No automatic abort before watchdog");
const nextPoll = [...timers.values()].find(t=>t.delay===5000);
assert.ok(nextPoll, "Schedule next poll only after successful completion");
nextPoll.callback();
assert.equal(requests.length, 2);
assert.equal(aborted, 0);

// An HTTP 200 carrying a stale market snapshot is NOT live.
requests[1].resolve({ ok: true, json: async () => ({
  spot:12345,timestamp:new Date(Date.now()-180000).toISOString(),market:{phase:"OPEN"}
}) });
for(let i=0;i<18;i++) await Promise.resolve();
assert.equal(rendered, 1, "Stale snapshots must not be rendered as live");
assert.equal(statuses.at(-1), "stale", "Stale snapshot must be explicit");

const retry = [...timers.values()].find(t=>t.delay===5000);
assert.ok(retry, "Polling must continue after stale response");
retry.callback();
assert.equal(requests.length, 3);

// A previous OPEN-phase snapshot remains viewable as historical once the
// backend says the market is CLOSED, but may never be called LIVE.
sandbox.window.edgeBackendMarketStatus = { phase: "CLOSED" };
requests[2].resolve({ ok: true, json: async () => ({
  spot:12345,timestamp:new Date(Date.now()-3600000).toISOString(),market:{phase:"OPEN"}
}) });
for(let i=0;i<18;i++) await Promise.resolve();
assert.equal(rendered, 2, "Last-session history should remain viewable");
assert.equal(statuses.at(-1), "closed", "Historical data must not be labelled live");
const lastPoll=[...timers.values()].find(t=>t.delay===5000);
assert.ok(lastPoll);
lastPoll.callback();
assert.equal(requests.length, 4);

// Explicit reconnect is allowed to replace a pending request.
sandbox.forceReconnect();
assert.equal(requests.length, 5);
assert.equal(aborted, 1);
assert.equal(requests[3].options.signal.aborted, true);

assert.match(html, /id="edge-feed-health-note"/, "A distinct feed-outage panel must exist");
assert.ok(html.includes('var showClosed=verified && (phase==="CLOSED" || phase==="PRE_OPEN")'), "Do not render closed panel during live-feed failures");
assert.ok(html.includes('setText("last-session"'), "Closed-market last-session date must be updated");

// Evaluate actual market-status display transitions in isolation.
const statusStart=html.indexOf("  function updateMarketStatusUI() {");
const statusEnd=html.indexOf("  window.edgeApplyMarketStatus=function(){updateMarketStatusUI();renderSimpleSignals();};",statusStart);
assert.ok(statusStart>0&&statusEnd>statusStart);
const elements=new Map();
function getEl(id){
  if(!elements.has(id)){
    const classes=new Set();
    elements.set(id,{className:"",textContent:"",hidden:true,classList:{
      toggle(cls,present){if(present)classes.add(cls);else classes.delete(cls);},
      contains(cls){return classes.has(cls);}
    }});
  }
  return elements.get(id);
}
const healthContext={
  window:{edgeBackendMarketStatus:{
    phase:"OPEN",lastFetch:Date.now()-180000,nextOpen:null
  },edgeBackendMarketStatusCheckedAt:Date.now()},
  document:{getElementById:getEl},
  navigator:{onLine:true},
  Date,
  setText(id,value){getEl(id).textContent=String(value);}
};
vm.createContext(healthContext);
vm.runInContext(html.slice(statusStart,statusEnd),healthContext);
healthContext.updateMarketStatusUI();
assert.equal(getEl("market-badge-text").textContent,"FEED WAIT");
assert.equal(getEl("closed-panel").classList.contains("visible"),false,"Open market with stale feed must not show market-closed panel");
assert.equal(getEl("edge-feed-health-note").hidden,false,"Missing live feed requires visible warning");
assert.match(getEl("edge-feed-health-note").textContent,/LIVE DATA NOT CONFIRMED/);

healthContext.window.edgeBackendMarketStatus={
  phase:"CLOSED",
  lastFetch:Date.now()-3600000,
  nextOpen:new Date(Date.now()+86400000).toISOString()
};
healthContext.window.edgeBackendMarketStatusCheckedAt=Date.now();
healthContext.updateMarketStatusUI();
assert.equal(getEl("closed-panel").classList.contains("visible"),true,"Closed session may show last-session panel");
assert.equal(getEl("edge-feed-health-note").hidden,true);
assert.notEqual(getEl("last-session").textContent,"--","Historical session date must be populated");


// Run the real three-call presenter against stale, unauthorised, and confirmed data.
const simpleStart=html.indexOf("  function renderSimpleSignals(d) {");
const simpleEnd=html.indexOf("  function renderSignalJourney(d) {",simpleStart);
assert.ok(simpleStart>0&&simpleEnd>simpleStart,"Simple tier presenter must exist");
const simpleElements=new Map();
function simpleEl(id) {
  if(!simpleElements.has(id)) simpleElements.set(id,{textContent:"",className:""});
  return simpleElements.get(id);
}
const checkedNow=Date.now();
const simpleSandbox={
  lastData:null,
  document:{getElementById:simpleEl,querySelector(sel){return sel===".simple-market-label"?simpleEl("simple-market-label"):null;}},
  navigator:{onLine:true},
  window:{edgeBackendMarketStatus:{phase:"OPEN",lastFetch:checkedNow,liveDataFresh:true},
    edgeBackendMarketStatusCheckedAt:checkedNow},
  Date,
  setText(id,v){simpleEl(id).textContent=String(v);},
  escapeHtml(v){return String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/\x27/g,"&#039;");},
  setSafeHTML(el,v){if(el)el.innerHTML=String(v); }
};
vm.createContext(simpleSandbox);
vm.runInContext(html.slice(simpleStart,simpleEnd),simpleSandbox);
function d(tier,status,allowed,age=0) {
  return {timestamp:new Date(Date.now()-age).toISOString(),market:{phase:"OPEN"},decision:{
    signalTier:{tier,executionAllowed:tier==="A"&&allowed},
    orchestration:{status,executionAllowed:allowed}}};
}
simpleSandbox.renderSimpleSignals(d("A","READY_TO_EXECUTE",true));
assert.match(simpleEl("simple-tier-a-status").textContent,/GREEN/,"Authoritative fresh A may show green");
simpleSandbox.renderSimpleSignals(d("A","READY_TO_EXECUTE",false));
assert.doesNotMatch(simpleEl("simple-tier-a-status").textContent,/GREEN/,"Execution veto must override tier display");
simpleSandbox.renderSimpleSignals(d("A","READY_TO_EXECUTE",true,180000));
assert.doesNotMatch(simpleEl("simple-tier-a-status").textContent,/GREEN/,"Stale A must fail closed");
simpleSandbox.renderSimpleSignals(d("B","WAIT_FOR_TRIGGER",false));
assert.match(simpleEl("simple-tier-b-status").textContent,/STRONG CANDIDATE/);
assert.doesNotMatch(simpleEl("simple-tier-a-status").textContent,/GREEN/,"Research B must never authorize execution");
simpleSandbox.renderSimpleSignals(d("C","NO_TRADE",false));
assert.match(simpleEl("simple-tier-c-status").textContent,/DEVELOPING/);
simpleSandbox.window.edgeBackendMarketStatus.lastFetch=Date.now()-240000;
simpleSandbox.renderSimpleSignals(d("A","READY_TO_EXECUTE",true));
assert.doesNotMatch(simpleEl("simple-tier-a-status").textContent,/GREEN/,"Stale market feed must veto green");
simpleSandbox.window.edgeBackendMarketStatus.lastFetch=Date.now();
const mismatched=d("A","READY_TO_EXECUTE",true);
mismatched.market.phase="CLOSED";
simpleSandbox.renderSimpleSignals(mismatched);
assert.doesNotMatch(simpleEl("simple-tier-a-status").textContent,/GREEN/,"Snapshot market phase must match OPEN");
simpleSandbox.window.edgeBackendMarketStatus.liveDataFresh=undefined;
simpleSandbox.renderSimpleSignals(d("A","READY_TO_EXECUTE",true));
assert.doesNotMatch(simpleEl("simple-tier-a-status").textContent,/GREEN/,"Missing backend live-data confirmation must fail closed");
simpleSandbox.window.edgeBackendMarketStatus.liveDataFresh=true;
simpleSandbox.navigator.onLine=false;
simpleSandbox.renderSimpleSignals(d("A","READY_TO_EXECUTE",true));
assert.doesNotMatch(simpleEl("simple-tier-a-status").textContent,/GREEN/,"Offline mode must veto green");


// Simple session panel mirrors the backend market status, never the device clock.
for(const id of ["simple-session-card","simple-session-badge","simple-session-greeting",
  "simple-session-closed","simple-time-until-open","simple-next-session","simple-last-session"]){
  assert.ok(html.includes('id="'+id+'"'),"Missing Simple session UI "+id);
}
assert.match(html,/if\(simpleClosed\)simpleClosed.hidden=!showClosed/,
  "Closed session details must depend on verified backend phase");
assert.match(html,/setText\("simple-time-until-open",mins===null/,
  "Countdown must reuse authoritative nextOpen calculation");
assert.match(html,/Market status unverified · do not trade/,
  "Unknown market status must fail closed");
assert.match(html,/LAST AVAILABLE SESSION · NOT LIVE/,
  "Closed-market spot must not be presented as live");

console.log("EDGE frontend: syntax, Pro-only alerts, three-call execution safety, and polling PASS");

// Stitch decision and matrix must share the existing execution gate.
simpleSandbox.navigator.onLine=true;
simpleSandbox.window.edgeBackendMarketStatus.lastFetch=Date.now();
simpleSandbox.window.edgeBackendMarketStatusCheckedAt=Date.now();
for(const state of ['NO_TRADE','WAIT_FOR_TRIGGER','POSITION_BLOCKED','READY_INVALIDATED']){
  simpleSandbox.renderSimpleSignals(d('A',state,true));
  assert.notEqual(simpleEl('stitch-decision-state').textContent,'BUY NOW',state+' veto must survive redesign');
}
simpleSandbox.renderSimpleSignals(d('A','WAIT_FOR_TRIGGER',false));
assert.equal(simpleEl('stitch-decision-state').textContent,'WAIT FOR TRIGGER');
simpleSandbox.renderSimpleSignals(d('A','READY_TO_EXECUTE',true));
assert.equal(simpleEl('stitch-decision-state').textContent,'BUY NOW');
for(const phase of ['CLOSED','PRE_OPEN']){
  simpleSandbox.window.edgeBackendMarketStatus.phase=phase;
  const candidate=d('A','READY_TO_EXECUTE',true);
  candidate.spot=25482.6;
  candidate.decision.researchCandidatePlans={plans:{A:{available:true,legs:{buyLeg:{contractId:'<img onerror=alert(1)>',premium:112}}}}};
  simpleSandbox.renderSimpleSignals(candidate);
  assert.equal(simpleEl('stitch-decision-state').textContent,'MARKET CLOSED');
  assert.match(simpleEl('stitch-matrix').innerHTML,/BLOCKED/);
  assert.doesNotMatch(simpleEl('stitch-matrix').innerHTML,/<img/);
  assert.match(simpleEl('stitch-matrix').innerHTML,/historical \/ unverified/);
  assert.equal(simpleEl('simple-spot-price').textContent,'25,482.60','Top-level API spot must be supported');
}
assert.match(html,/data-section="lab"\] #tab-lab\{display:block!important\}/,'Simple Control must remain accessible');
console.log('Stitch redesign: decision vetoes, blocked matrix, escaped contracts, and API spot fallback PASS');

// Exercise real navigation so Simple mode can reach settings independently of data.
const navigationElements=new Map();
function navElement(id){
  if(!navigationElements.has(id)){
    const classes=new Set();
    navigationElements.set(id,{attrs:{},listeners:{},classList:{toggle(c,on){on?classes.add(c):classes.delete(c);},contains(c){return classes.has(c);}},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k];},addEventListener(k,f){this.listeners[k]=f;}});
  }
  return navigationElements.get(id);
}
const navButtons=['radar','trade','lab'].map(id=>{const b=navElement('button-'+id);b.attrs['data-edge-tab']=id;return b;});
const navContext={document:{body:navElement('body'),getElementById:navElement,querySelectorAll(selector){return selector==='[data-edge-tab]'?navButtons:[];}},sessionStorage:{getItem(){return null;},setItem(){}},window:{scrollTo(){}}};
vm.createContext(navContext);
const navStart=html.indexOf('  (function initEdgeTabs(){');
const navEnd=html.indexOf('  (function initStateDock(){',navStart);
vm.runInContext(html.slice(navStart,navEnd),navContext);
for(const name of ['trade','lab','radar']){
  navElement('button-'+name).listeners.click();
  assert.equal(navElement('body').attrs['data-section'],name);
  assert.equal(navElement('tab-'+name).classList.contains('active'),true);
  for(const other of ['radar','trade','lab'].filter(x=>x!==name))assert.equal(navElement('tab-'+other).classList.contains('active'),false);
}
console.log('Lean navigation: Home, Signals and Control routing PASS');

// Complete adaptation: quote sides, candidate status, history boundaries, and empty fields.
const full=d('A','READY_TO_EXECUTE',true);
full.spot=25482.6;
full.decision.entry={priceReady:true,liquidityReady:true,reason:'All entry checks passed',trigger:'Reclaim resistance',invalidation:['Lose reclaimed structure']};
full.decision.researchCandidatePlans={plans:{
 A:{available:true,executionAllowed:true,backendStatus:'READY_TO_EXECUTE',strategy:'BULL_CALL_SPREAD',description:'Authoritative spread',legs:{buyLeg:{strike:25450,type:'CE',ask:112,bid:110,premium:111},sellLeg:{strike:25550,type:'CE',ask:62,bid:60,premium:61}}},
 B:{available:true,strategy:'BULL_CALL_SPREAD',description:'Research spread selected near delta targets',legs:{buyLeg:{strike:25450,type:'CE',ask:112}}},
 C:{available:false}
}};
simpleSandbox.window.edgeBackendMarketStatus.phase='OPEN';
simpleSandbox.renderSimpleSignals(full);
assert.equal(simpleEl('stitch-count-ready').textContent,'2');
assert.equal(simpleEl('stitch-count-waiting').textContent,'1');
assert.match(simpleEl('stitch-matrix').innerHTML,/Bid ₹60.00/,'Sell legs must use bid, never ask');
assert.match(simpleEl('stitch-matrix').innerHTML,/Research spread selected/);
assert.equal(simpleEl('stitch-change').textContent,'Movement unavailable','Missing movement must not become zero');
simpleSandbox.stitchFilter='INVALIDATED';simpleSandbox.renderStitchMatrix();
assert.match(simpleEl('stitch-matrix').innerHTML,/No invalidated candidates/);
full.decision.orchestration={status:'READY_INVALIDATED',executionAllowed:false};
simpleSandbox.renderSimpleSignals(full);
assert.equal(simpleEl('stitch-count-ready').textContent,'0');
assert.equal(simpleEl('stitch-count-invalidated').textContent,'2');
assert.match(simpleEl('stitch-matrix').innerHTML,/backend invalidated/);
simpleSandbox.stitchFilter='ALL';
full.decision.orchestration={status:'WAIT_FOR_PRICE',executionAllowed:false};
simpleSandbox.renderSimpleSignals(full);
assert.equal(simpleEl('stitch-decision-state').textContent,'WAIT FOR PRICE');
const chartStamp=Date.parse('2026-10-09T09:00:00Z');
const series=simpleSandbox.stitchChartSamples([
 {ts:'2026-10-08T09:00:00Z',spot:24000},
 {ts:'2026-10-09T04:00:00Z',spot:25000},
 {ts:'2026-10-09T04:05:00Z',spot:25005},
 {ts:'2026-10-09T10:00:00Z',spot:26000},
 {ts:'bad',spot:4},{ts:'2026-10-09T05:00:00Z',spot:null}
],[],chartStamp);
assert.equal(series.length,2,'Chart must exclude other sessions, future times and missing prices');
assert.match(html,/<polyline id="stitch-chart-line"/,'Chart is a trusted static SVG, not sanitizer-stripped HTML');
console.log('Complete adaptation: matrix, quote sides, filters, missing data and session history PASS');


const commandCode=await readFile("command-centre.js","utf8");
new vm.Script(commandCode,{filename:"command-centre.js"});
const ccContext={module:{exports:{}},Date,Intl};
vm.createContext(ccContext);vm.runInContext(commandCode,ccContext);
const {model:commandModel}=ccContext.module.exports;
const ccNow=Date.parse("2026-11-17T10:00:00+05:30");
const ccValid={status:{configured:true,broker:"PAPER",mode:"SANDBOX",liveOrdersSupported:false,lastTickAt:new Date(ccNow).toISOString(),monthlyGuardianEnabled:true,autopilotConfigured:true,autopilotExitPolicy:"FIXED_8_8"},state:{broker:"PAPER",armed:false,killed:true,armedDay:"2026-11-17",reconciledAt:ccNow,haltReason:null,trades:{},orders:{},policy:{entryMode:"AUTOPILOT_PAPER_V1",capital:10000,dailyGoal:1000},monthlyGuardian:{month:"2026-11",asOf:ccNow,locked:false,realizedPaise:-68750}}};
assert.equal(commandModel(null,ccNow).canArm,false);
assert.equal(commandModel(null,ccNow).pnl,null);
assert.equal(commandModel(ccValid,ccNow).canArm,true);
assert.equal(commandModel(ccValid,ccNow).budget,6312.5);
assert.equal(commandModel(ccValid,ccNow).status,"Stopped");
assert.equal(commandModel(ccValid,ccNow+11000).canArm,false,"fresh monthly state and reconciliation mandatory");
assert.equal(commandModel({...ccValid,status:{...ccValid.status,liveOrdersSupported:true}},ccNow).canArm,false);
assert.equal(commandModel({...ccValid,state:{...ccValid.state,monthlyGuardian:{...ccValid.state.monthlyGuardian,locked:true}}},ccNow).canArm,false);
assert.equal(commandModel({...ccValid,state:{...ccValid.state,orders:{a:{state:"OPEN"}}}},ccNow).canArm,false);
assert.equal(commandModel({...ccValid,state:{...ccValid.state,policy:{entryMode:"OPENING_RANGE_SHADOW_V1"}}},ccNow).canArm,false);
assert.equal(commandModel({...ccValid,state:{...ccValid.state,haltReason:"SANDBOX_SERVICE_UNAVAILABLE"}},ccNow).canAck,true);
assert.equal(commandModel({...ccValid,state:{...ccValid.state,haltReason:"SANDBOX_READ_UNAVAILABLE"}},ccNow).canAck,true);
assert.equal(commandModel({...ccValid,state:{...ccValid.state,haltReason:"MONTHLY_LOSS_LOCK"}},ccNow).canAck,false);
assert.equal(commandModel({...ccValid,state:{...ccValid.state,armed:true,killed:false}},ccNow).active,true);
assert.equal(commandModel({...ccValid,state:{...ccValid.state,armed:true,killed:false,armedDay:"2026-11-16"}},ccNow).active,false);
assert.doesNotMatch(commandCode,/localStorage|sessionStorage/,"Owner code must never be persisted");
for(const id of ["command","intelligence","control","login","arm","stop","ack","report","position","limits"])assert.match(html,new RegExp('id="cc-'+id+'"'));
assert.match(worker,/command-centre\.js/);
assert.match(worker,/command-centre\.css/);
assert.match(worker,/config\.js/);
assert.doesNotMatch(simpleSandbox.stitchRowHTML({tier:'B',side:'',quote:'Quote unavailable',historical:false,strategy:'LONG_CALL',selection:'test',reason:'none',state:'BLOCKED'}),/·\s+·/,'Empty side must not emit duplicate separator dots');
const dteOne = d('B','WAIT_FOR_TRIGGER',false);
dteOne.market.daysToExpiry = 1;
simpleSandbox.renderSimpleSignals(dteOne);
assert.equal(simpleEl('simple-dte').textContent,'1 DAY LEFT');
console.log("Command Centre PASS: unknown state, paper-only guard, stale reconciliation, monthly lock, wrong policy, stopped halt acknowledgement, session arming and shell assets");

// Targeted Pro integration checks against backend commit 9d5a341 shapes.
const validateStart = html.indexOf("  function validStrategyName(strategy) {");
const validateEnd = html.indexOf("  function renderTimeline(entries) {", validateStart);
const actionStart = html.indexOf("  // -- Actionable decision / trade plan ---------------------------------------");
const actionEnd = html.indexOf("  function renderCandidatePlans(d) {", actionStart);
const planStart = html.indexOf("  function makeActionablePlan(d, dec, confidence, bias, ivRegime) {");
const planEnd = html.indexOf("  // -- Intel panel ------------------------------------------------------------", planStart);
assert.ok(validateStart > 0 && validateEnd > validateStart);
assert.ok(actionStart > 0 && actionEnd > actionStart);
assert.ok(planStart > 0 && planEnd > planStart);

function makeDomNode(tagName = "div") {
  return {
    tagName: tagName.toUpperCase(),
    className: "",
    textContent: "",
    innerHTML: "",
    hidden: false,
    style: {},
    attrs: {},
    children: [],
    appendChild(child) { this.children.push(child); return child; },
    replaceChildren(...nodes) { this.children = nodes.slice(); },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    querySelector(sel) {
      if (sel === ".pop-fill") {
        if (!this._popFill) this._popFill = makeDomNode("div");
        return this._popFill;
      }
      return null;
    }
  };
}
const proElements = new Map();
function getProEl(id) {
  if (!proElements.has(id)) proElements.set(id, makeDomNode("div"));
  return proElements.get(id);
}
const proCheckedAt = Date.now();
const proSandbox = {
  lastData: null,
  document: {
    getElementById: getProEl,
    createElement(tag) { return makeDomNode(tag); },
    querySelector() { return null; }
  },
  navigator: { onLine: true },
  window: {
    edgeBackendMarketStatus: { phase: "OPEN", lastFetch: proCheckedAt, liveDataFresh: true },
    edgeBackendMarketStatusCheckedAt: proCheckedAt
  },
  Date,
  setText(id, val) { getProEl(id).textContent = (val !== undefined && val !== null) ? String(val) : "--"; },
  setSafeHTML(el, val) { if (el) el.innerHTML = String(val ?? ""); },
  highlightThesis(t) { return String(t || ""); }
};
vm.createContext(proSandbox);
vm.runInContext(
  html.slice(validateStart, validateEnd) + "\n" +
  html.slice(actionStart, actionEnd) + "\n" +
  html.slice(planStart, planEnd),
  proSandbox
);

const fixtures = makeBackend9d5a341Fixtures(new Date().toISOString());

// Priority 1: decision.orchestration mapping across all 7 states without d.orchestration.
const expectedStates = [
  ["READY_TO_EXECUTE", "EXECUTE", "READY", "READY TO EXECUTE"],
  ["WAIT_FOR_TRIGGER", "SIGNAL", "WAIT TRIGGER", "WAIT FOR TRIGGER"],
  ["WAIT_FOR_PRICE", "SIGNAL", "WAIT PRICE", "WAIT FOR PRICE"],
  ["WAIT_FOR_LIQUIDITY", "SIGNAL", "WAIT LIQUIDITY", "WAIT FOR LIQUIDITY"],
  ["POSITION_BLOCKED", "BLOCKED", "POSITION BLOCKED", "POSITION BLOCKED"],
  ["MARKET_CLOSED", "BLOCKED", "MARKET CLOSED", "MARKET CLOSED"],
  ["NO_TRADE", "BLOCKED", "NO TRADE", "NO TRADE"]
];
for (const [orchStatus, internalStatus, badge, actionLabel] of expectedStates) {
  const fx = structuredClone(fixtures[orchStatus]);
  assert.equal(fx.orchestration, undefined, "Fixture must use decision.orchestration only");
  const made = proSandbox.makeActionablePlan(fx, fx.decision, fx.signalQuality, fx.bias, fx.ivRegime);
  assert.equal(made.actionable.backendStatus, orchStatus, `${orchStatus}: backendStatus mismatch`);
  assert.equal(made.actionable.status, internalStatus, `${orchStatus}: internal status mismatch`);
  assert.equal(made.actionable.action, actionLabel, `${orchStatus}: action label mismatch`);

  proSandbox.renderBattlefield(fx);
  proSandbox.renderHumanSummary(fx);
  proSandbox.renderDecision(fx, fx.decision, fx.signalQuality, fx.bias, fx.ivRegime, { thesis: "Test thesis" });
  assert.equal(getProEl("decision-action").textContent, badge, `${orchStatus}: Action badge mismatch`);
  assert.equal(getProEl("glance-state").textContent, badge, `${orchStatus}: Glance badge mismatch`);
}

// Never infer READY from high confidence, bullish bias, tier A, score, or vetoed executionAllowed=false.
const vetoed = structuredClone(fixtures.READY_TO_EXECUTE);
vetoed.confidence = 99;
vetoed.signalQuality = 99;
vetoed.decision.orchestration.executionAllowed = false;
const madeVetoed = proSandbox.makeActionablePlan(vetoed, vetoed.decision, 99, "BULLISH", "NORMAL");
assert.notEqual(madeVetoed.actionable.backendStatus, "READY_TO_EXECUTE", "executionAllowed:false must veto READY");
assert.notEqual(madeVetoed.actionable.status, "EXECUTE");

const missingOrch = structuredClone(fixtures.READY_TO_EXECUTE);
delete missingOrch.decision.orchestration;
missingOrch.confidence = 99;
missingOrch.signalQuality = 99;
const madeMissingOrch = proSandbox.makeActionablePlan(missingOrch, missingOrch.decision, 99, "BULLISH", "NORMAL");
assert.notEqual(madeMissingOrch.actionable.backendStatus, "READY_TO_EXECUTE", "Missing orchestration must never infer READY");
assert.notEqual(madeMissingOrch.actionable.status, "EXECUTE");

// Priority 2: Structural entry geometry fields on READY_TO_EXECUTE, WAIT_FOR_TRIGGER, WAIT_FOR_PRICE
const fxReady = structuredClone(fixtures.READY_TO_EXECUTE);
proSandbox.renderBattlefield(fxReady);
proSandbox.renderDecision(fxReady, fxReady.decision, fxReady.signalQuality, fxReady.bias, fxReady.ivRegime);
const readyEntryHtml = getProEl("entry-geometry-wrap").innerHTML;
const readyBattleHtml = getProEl("battle-entry-meta").innerHTML;
for (const expectedText of [
  "Anchored bullish trigger around ORB_HIGH 25365.",
  "ORB BREAKOUT",
  "ORB HIGH",
  "25,365",
  "25,335",
  "+18.50 / 75.00 pts",
  "VWAP PULLBACK NO",
  "NOT EXHAUSTED",
  "FALSE-BREAK CLEAR"
]) {
  assert.ok(readyEntryHtml.includes(expectedText), `Action entry geometry missing: ${expectedText}`);
  assert.ok(readyBattleHtml.includes(expectedText), `Battlefield entry geometry missing: ${expectedText}`);
}
const battleLabels = getProEl("battle-track").children.map(c => c.children[0].textContent + "=" + c.children[2].textContent).join(" | ");
assert.ok(battleLabels.includes("ORB HIGH=25,365"), `Battlefield track must plot anchor: ${battleLabels}`);
assert.ok(battleLabels.includes("Invalidation=25,335"), `Battlefield track must plot invalidation: ${battleLabels}`);

const fxTrig = structuredClone(fixtures.WAIT_FOR_TRIGGER);
proSandbox.renderDecision(fxTrig, fxTrig.decision, fxTrig.signalQuality, fxTrig.bias, fxTrig.ivRegime);
const trigEntryHtml = getProEl("entry-geometry-wrap").innerHTML;
for (const expectedText of ["ORB LOW", "25,310", "25,360", "+0.00 / 70.00 pts", "VWAP PULLBACK ACTIVE", "FALSE-BREAK GUARDED"]) {
  assert.ok(trigEntryHtml.includes(expectedText), `WAIT_FOR_TRIGGER geometry missing: ${expectedText}`);
}

const fxPrice = structuredClone(fixtures.WAIT_FOR_PRICE);
proSandbox.renderDecision(fxPrice, fxPrice.decision, fxPrice.signalQuality, fxPrice.bias, fxPrice.ivRegime);
assert.ok(getProEl("entry-geometry-wrap").innerHTML.includes("EXHAUSTED"), "Exhausted flag must surface in Pro Action");

// Priority 3: Directional single-leg risk geometry (premium vs NIFTY levels, stop, target1, target2, rrTarget1, rrTarget2)
proSandbox.renderDecision(fxReady, fxReady.decision, fxReady.signalQuality, fxReady.bias, fxReady.ivRegime);
const singleRiskHtml = getProEl("risk-table-wrap").innerHTML;
for (const expectedText of [
  "₹84.20",
  "NIFTY 25,335 (ORB low 25335)",
  "₹148.00",
  "NIFTY 25,490 (EM high 25490)",
  "₹175.50",
  "NIFTY 25,560 (CE wall 25560)",
  "1.25x",
  "2.23x",
  "OPTION PREMIUM",
  "NIFTY LEVEL"
]) {
  assert.ok(singleRiskHtml.includes(expectedText), `Single-leg risk geometry missing: ${expectedText}`);
}

// Priority 3: Spread debit/credit preservation (never mislabeled as NIFTY levels)
const fxSpread = structuredClone(fixtures.BULL_PUT_SPREAD);
proSandbox.renderDecision(fxSpread, fxSpread.decision, fxSpread.signalQuality, fxSpread.bias, fxSpread.ivRegime);
const spreadRiskHtml = getProEl("risk-table-wrap").innerHTML;
for (const expectedText of [
  "NET CREDIT",
  "42.50 pts (SPREAD CREDIT)",
  "71.25 pts (SPREAD DEBIT)",
  "21.25 pts (SPREAD DEBIT)",
  "10.63 pts (SPREAD DEBIT)",
  "0.74x",
  "1.11x",
  "NIFTY 25258"
]) {
  assert.ok(spreadRiskHtml.includes(expectedText), `Spread risk geometry missing: ${expectedText}`);
}
assert.doesNotMatch(spreadRiskHtml, /NIFTY 71\.25|NIFTY 21\.25|NIFTY 10\.63/, "Spread exit debit values must never be labeled as NIFTY levels");

// Missing values remain Unavailable (never fabricated) and historical snapshots are marked clearly
const fxMissing = structuredClone(fixtures.READY_TO_EXECUTE);
fxMissing.market.phase = "CLOSED";
fxMissing.decision.orchestration.status = "MARKET_CLOSED";
fxMissing.decision.entry.evidence.anchorLevel = null;
fxMissing.decision.entry.evidence.invalidationLevel = null;
fxMissing.decision.entry.snapshot.invalidationLevel = null;
delete fxMissing.decision.risk.target2;
fxMissing.decision.risk.rrTarget2 = null;
proSandbox.renderDecision(fxMissing, fxMissing.decision, fxMissing.signalQuality, fxMissing.bias, fxMissing.ivRegime);
assert.match(getProEl("decision-provenance").textContent, /HISTORICAL SNAPSHOT · NOT LIVE/, "Closed snapshot must show historical provenance");
assert.ok(getProEl("entry-geometry-wrap").innerHTML.includes("Unavailable"), "Missing entry levels must display Unavailable");
assert.ok(getProEl("risk-table-wrap").innerHTML.includes("Unavailable"), "Missing target2/rrTarget2 must display Unavailable");

// Data-provenance classification: LIVE, HISTORICAL, UNVERIFIED (fail-closed, never default to LIVE).
function checkProvenance(snapshot, env = {}) {
  const prevOnline = proSandbox.navigator.onLine;
  const prevStatus = proSandbox.window.edgeBackendMarketStatus;
  const prevCheckedAt = proSandbox.window.edgeBackendMarketStatusCheckedAt;
  const prevLastData = proSandbox.lastData;
  try {
    proSandbox.navigator.onLine = env.online !== undefined ? env.online : true;
    proSandbox.window.edgeBackendMarketStatus = env.mStatus !== undefined
      ? env.mStatus
      : { phase: "OPEN", lastFetch: Date.now(), liveDataFresh: true };
    proSandbox.window.edgeBackendMarketStatusCheckedAt = env.checkedAt !== undefined
      ? env.checkedAt
      : Date.now();
    proSandbox.lastData = snapshot;
    const prov = proSandbox.isSnapshotHistorical(snapshot);
    proSandbox.renderBattlefield(snapshot);
    proSandbox.renderDecision(snapshot, snapshot.decision, snapshot.signalQuality, snapshot.bias, snapshot.ivRegime);
    return {
      prov,
      decText: getProEl("decision-provenance").textContent,
      decClass: getProEl("decision-provenance").className,
      decState: getProEl("decision-provenance").getAttribute("data-provenance-state"),
      battleText: getProEl("battle-provenance").textContent,
      battleClass: getProEl("battle-provenance").className,
      battleState: getProEl("battle-provenance").getAttribute("data-provenance-state"),
      battleNote: getProEl("battle-note").textContent,
      actionBadge: getProEl("decision-action").textContent
    };
  } finally {
    proSandbox.navigator.onLine = prevOnline;
    proSandbox.window.edgeBackendMarketStatus = prevStatus;
    proSandbox.window.edgeBackendMarketStatusCheckedAt = prevCheckedAt;
    proSandbox.lastData = prevLastData;
  }
}

function freshOpenReadySnapshot() {
  const fx = structuredClone(makeBackend9d5a341Fixtures(new Date().toISOString()).READY_TO_EXECUTE);
  fx.timestamp = new Date().toISOString();
  fx.market.phase = "OPEN";
  return fx;
}

// 1. Positively verified LIVE status
const resLive = checkProvenance(freshOpenReadySnapshot(), {
  online: true,
  mStatus: { phase: "OPEN", lastFetch: Date.now(), liveDataFresh: true, tokenExpired: false },
  checkedAt: Date.now()
});
assert.equal(resLive.prov.state, "LIVE");
assert.equal(resLive.prov.live, true);
assert.equal(resLive.prov.historical, false);
assert.equal(resLive.prov.unverified, false);
assert.equal(resLive.decState, "LIVE");
assert.equal(resLive.battleState, "LIVE");
assert.ok(resLive.decClass.includes("live") && resLive.battleClass.includes("live"));
assert.match(resLive.decText, /^LIVE MARKET DATA · \d{2}:\d{2}:\d{2} IST$/);
assert.equal(resLive.actionBadge, "READY");

// Verified LIVE provenance must NOT turn WAIT_FOR_TRIGGER into READY
const fxLiveWait = structuredClone(makeBackend9d5a341Fixtures(new Date().toISOString()).WAIT_FOR_TRIGGER);
fxLiveWait.timestamp = new Date().toISOString();
const resLiveWait = checkProvenance(fxLiveWait);
assert.equal(resLiveWait.prov.state, "LIVE");
assert.equal(resLiveWait.actionBadge, "WAIT TRIGGER");

// 2. Missing or inconclusive market phase -> UNVERIFIED (never LIVE)
const fxNoPhase = freshOpenReadySnapshot();
delete fxNoPhase.market.phase;
const resNoPhase = checkProvenance(fxNoPhase);
assert.equal(resNoPhase.prov.state, "UNVERIFIED");
assert.equal(resNoPhase.decState, "UNVERIFIED");
assert.ok(resNoPhase.decClass.includes("unverified"));
assert.match(resNoPhase.decText, /^UNVERIFIED DATA · NOT LIVE · /);
assert.match(resNoPhase.battleNote, /Live market status unverified/);
assert.equal(resNoPhase.actionBadge, "READY", "Provenance classification must not alter backend decision logic");

const fxNoMarketObj = freshOpenReadySnapshot();
delete fxNoMarketObj.market;
assert.equal(checkProvenance(fxNoMarketObj).prov.state, "UNVERIFIED");

const fxUnknownPhase = freshOpenReadySnapshot();
fxUnknownPhase.market.phase = "UNKNOWN";
assert.equal(checkProvenance(fxUnknownPhase).prov.state, "UNVERIFIED");

// 3. Missing timestamp -> UNVERIFIED (unless closed)
for (const badMissing of [undefined, null, "", "   "]) {
  const fxMissingTs = freshOpenReadySnapshot();
  if (badMissing === undefined) delete fxMissingTs.timestamp;
  else fxMissingTs.timestamp = badMissing;
  const r = checkProvenance(fxMissingTs);
  assert.equal(r.prov.state, "UNVERIFIED", `Missing timestamp (${String(badMissing)}) must be UNVERIFIED`);
  assert.equal(r.decText, "UNVERIFIED DATA · NOT LIVE");
}

// 4. Invalid timestamp (bad string, pure numeric string, future timestamp) -> UNVERIFIED
for (const invalidTs of ["not-a-date", "2026-99-99T10:00:00Z", "123456", new Date(Date.now() + 120000).toISOString()]) {
  const fxBadTs = freshOpenReadySnapshot();
  fxBadTs.timestamp = invalidTs;
  const r = checkProvenance(fxBadTs);
  assert.equal(r.prov.state, "UNVERIFIED", `Invalid timestamp (${invalidTs}) must be UNVERIFIED`);
  assert.equal(r.decText, "UNVERIFIED DATA · NOT LIVE");
}

// 5. Unavailable, expired, offline, token-expired or unconfirmed status checks -> UNVERIFIED
const unverifiedStatusCases = [
  ["missing status object", { mStatus: null, checkedAt: 0 }],
  ["expired checkedAt (>90s)", { mStatus: { phase: "OPEN", lastFetch: Date.now(), liveDataFresh: true }, checkedAt: Date.now() - 95000 }],
  ["future checkedAt", { mStatus: { phase: "OPEN", lastFetch: Date.now(), liveDataFresh: true }, checkedAt: Date.now() + 60000 }],
  ["liveDataFresh=false", { mStatus: { phase: "OPEN", lastFetch: Date.now(), liveDataFresh: false }, checkedAt: Date.now() }],
  ["liveDataFresh missing", { mStatus: { phase: "OPEN", lastFetch: Date.now() }, checkedAt: Date.now() }],
  ["lastFetch missing", { mStatus: { phase: "OPEN", liveDataFresh: true }, checkedAt: Date.now() }],
  ["tokenExpired=true", { mStatus: { phase: "OPEN", lastFetch: Date.now(), liveDataFresh: true, tokenExpired: true }, checkedAt: Date.now() }],
  ["navigator offline", { online: false, mStatus: { phase: "OPEN", lastFetch: Date.now(), liveDataFresh: true }, checkedAt: Date.now() }],
  ["inconclusive mStatus phase", { mStatus: { phase: "UNKNOWN", lastFetch: Date.now(), liveDataFresh: true }, checkedAt: Date.now() }]
];
for (const [label, env] of unverifiedStatusCases) {
  const r = checkProvenance(freshOpenReadySnapshot(), env);
  assert.equal(r.prov.state, "UNVERIFIED", `${label} must classify UNVERIFIED, got ${r.prov.state}`);
  assert.equal(r.decState, "UNVERIFIED");
  assert.ok(r.decClass.includes("unverified"));
}

// 6. Stale snapshots -> HISTORICAL (with or without status availability)
const fxStaleSnap = freshOpenReadySnapshot();
fxStaleSnap.timestamp = new Date(Date.now() - 180000).toISOString();
const resStaleLiveEnv = checkProvenance(fxStaleSnap);
assert.equal(resStaleLiveEnv.prov.state, "HISTORICAL");
assert.equal(resStaleLiveEnv.prov.historical, true);
assert.ok(resStaleLiveEnv.decClass.includes("historical"));
assert.match(resStaleLiveEnv.decText, /^HISTORICAL SNAPSHOT · NOT LIVE · /);

const resStaleNoStatus = checkProvenance(fxStaleSnap, { mStatus: null, checkedAt: 0 });
assert.equal(resStaleNoStatus.prov.state, "HISTORICAL");

const resStaleFeed = checkProvenance(freshOpenReadySnapshot(), {
  mStatus: { phase: "OPEN", lastFetch: Date.now() - 180000, liveDataFresh: false },
  checkedAt: Date.now()
});
assert.equal(resStaleFeed.prov.state, "HISTORICAL");

// 7. Confirmed CLOSED / PRE_OPEN / MARKET_CLOSED -> HISTORICAL
const fxClosedPhase = freshOpenReadySnapshot();
fxClosedPhase.market.phase = "CLOSED";
const resClosedPhase = checkProvenance(fxClosedPhase, { mStatus: null, checkedAt: 0 });
assert.equal(resClosedPhase.prov.state, "HISTORICAL");
assert.match(resClosedPhase.battleNote, /Historical snapshot/);

const fxPreOpenPhase = freshOpenReadySnapshot();
fxPreOpenPhase.market.phase = "PRE_OPEN";
assert.equal(checkProvenance(fxPreOpenPhase, { mStatus: null, checkedAt: 0 }).prov.state, "HISTORICAL");

const fxClosedByStatus = freshOpenReadySnapshot();
assert.equal(checkProvenance(fxClosedByStatus, {
  mStatus: { phase: "CLOSED", lastFetch: Date.now(), liveDataFresh: false },
  checkedAt: Date.now()
}).prov.state, "HISTORICAL");

const fxClosedOrch = freshOpenReadySnapshot();
fxClosedOrch.decision.orchestration.status = "MARKET_CLOSED";
assert.equal(checkProvenance(fxClosedOrch).prov.state, "HISTORICAL");

// 8. syncProvenanceBadges downgrades badges immediately when market status clears/expires
proSandbox.lastData = freshOpenReadySnapshot();
proSandbox.window.edgeBackendMarketStatus = { phase: "OPEN", lastFetch: Date.now(), liveDataFresh: true };
proSandbox.window.edgeBackendMarketStatusCheckedAt = Date.now();
proSandbox.renderBattlefield(proSandbox.lastData);
proSandbox.renderDecision(proSandbox.lastData, proSandbox.lastData.decision, 82, "BULLISH", "NORMAL");
assert.equal(getProEl("decision-provenance").getAttribute("data-provenance-state"), "LIVE");
proSandbox.window.edgeBackendMarketStatus = null;
proSandbox.window.edgeBackendMarketStatusCheckedAt = 0;
proSandbox.syncProvenanceBadges();
assert.equal(getProEl("decision-provenance").getAttribute("data-provenance-state"), "UNVERIFIED");
assert.equal(getProEl("battle-provenance").getAttribute("data-provenance-state"), "UNVERIFIED");

console.log("Pro integration PASS: decision.orchestration states, non-inference, structural entry geometry, directional & spread risk geometry, and 3-state provenance (LIVE/HISTORICAL/UNVERIFIED)");


