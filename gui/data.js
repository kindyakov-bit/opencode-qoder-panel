// gui/data.js — Qoder Panel data layer for Psychoscript GUI (contract 1.15).
// CommonJS. Endpoint paths, response shapes and field names verified against
// the OpenCode server 2.6.0 HTTP API (packages/protocol/src/groups/*, packages/schema/src/*).
//
// Server answers come wrapped: location-scoped routes answer { location, data },
// paginated ones answer { data, cursor }. unwrap() removes the wrapper; getRaw()
// keeps it when the cursor is needed.

const KNOWN_USAGE_PROVIDERS = ["openrouter", "opencode", "opencode-zen"];
const PROVIDER_LABELS = { openrouter: "OpenRouter", opencode: "OpenCode", "opencode-zen": "Zen" };
const EN_CATALOG = require("./en.js");

// Host i18n with the offline catalog fallback (same rules as tab.js's t()).
function tr(I18n, key, args) {
  try {
    if (I18n && typeof I18n.T === "function") {
      const r = I18n.T(key, args);
      if (r !== key && r.length > 0) return r;
    }
  } catch { /* fall back to the catalog */ }
  let v = EN_CATALOG[key];
  if (v === undefined) return key;
  if (args) {
    for (const [ak, av] of Object.entries(args)) v = v.replace(new RegExp("{{" + ak + "}}", "g"), String(av));
  }
  return v;
}

function fmtTokens(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 10_000) return Math.round(n / 1000) + "k";
  if (n >= 1000) return (n / 1000).toFixed(1) + "k";
  return Math.round(n).toString();
}
function loadColor(p) { return p >= 90 ? "#e5534b" : p >= 70 ? "#d29922" : "#3fb68b"; }
// The disk bar's pain scale. A fully busy disk with sub-millisecond requests stays
// responsive (that is amber, not red); what makes the whole system feel dead is the
// average request latency climbing into tens of milliseconds. Latency drives red;
// busy % is a floor that tops out just under it.
function diskPain(busy, latMs) {
  let lat = 0;
  if (typeof latMs === "number" && latMs >= 0) {
    lat = latMs <= 1 ? latMs * 10                    // 0-1 ms    -> 0-10
      : latMs <= 10 ? 10 + (latMs - 1) * (60 / 9)    // 1-10 ms   -> 10-70
      : 70 + (latMs - 10) * 1.5;                     // 10-30 ms  -> 70-100, red from ~23 ms
  }
  return Math.min(100, Math.max(lat, (typeof busy === "number" && busy >= 0 ? busy : 0) * 0.89));
}
function num(v) { return typeof v === "number" && Number.isFinite(v) ? v : 0; }
function sysEq(a, b) {
  if (!a || !b) return a === b;
  return a.cpu === b.cpu && a.ramUsed === b.ramUsed && a.ramTotal === b.ramTotal && a.gpuUtil === b.gpuUtil
    && a.vramUsed === b.vramUsed && a.vramTotal === b.vramTotal && a.temp === b.temp && a.power === b.power
    && a.readMb === b.readMb && a.writeMb === b.writeMb && a.diskPct === b.diskPct && a.diskLatMs === b.diskLatMs;
}

// A subagent session counts as active while a turn runs or it waits for input.
// Host sessions carry busy + status ("idle"|"busy"|"waiting-permission"|
// "waiting-question"|"error"); the HTTP fallback carries only outcome.
function subActive(s) {
  if (!s) return false;
  if (s.busy) return true;
  if (s.status) return s.status !== "idle" && s.status !== "error";
  return false;
}

// location[directory]=<path> deep-object query param; omitted when there is no
// directory, so the server default location applies.
function locationQS(directory) {
  return directory ? "location%5Bdirectory%5D=" + encodeURIComponent(directory) : "";
}
function withQS(path, qs) {
  return qs ? path + (path.indexOf("?") >= 0 ? "&" : "?") + qs : path;
}
function messagesPath(sessionId, qs) {
  return withQS("/api/session/" + encodeURIComponent(sessionId) + "/message", qs);
}
function enc(id) { return encodeURIComponent(id); }

function createData(ctx) {
  const signal = ctx.CreateSignal();
  const I18n = ctx.GetService("I18n");
  const t = (k, a) => tr(I18n, k, a);
  const Store = ctx.GetService("Store");
  const Server = ctx.GetService("Server");
  const Http = ctx.GetService("Http");
  const Sessions = ctx.GetService("Sessions");
  const Tabs = ctx.GetService("Tabs");
  const Layout = ctx.GetService("Layout");
  const Dialog = ctx.GetService("Dialog");
  const Toast = ctx.GetService("Toast");
  const System = ctx.GetService("System");
  const App = ctx.GetService("App");

  // ---- persisted stores (Store.Value: .Get() / .Set(value) / .Version() / .Changed()) ----
  const stOpenRouter = Store.Value("openRouter", { key: "" });
  const stZen = Store.Value("zen", { key: "" });
  const stUsagePrefs = Store.Value("usagePrefs", { provider: "openrouter" });
  const stDismissed = Store.Value("dismissedSubs", { ids: [] });
  const stSections = Store.Value("panelSections", {
    memory: false, context: false, system: false, openRouter: false,
    environment: false, subagents: false, skillsMcp: false, changedFiles: false, artifacts: false,
  });

  // live data
  let currentDirectory = "";
  let files = [];
  let artifacts = [];
  let artifactsDisabled = false;
  let memory = null;   // { running, completed }
  let context = null;
  let speed = null;
  let basaltLive = null;
  let basaltSystem = null;
  let subagents = [];
  let skills = [];
  let mcp = [];
  let envInfo = {};
  let goInfo = null;
  let localToday = undefined;
  let localFailed = false;
  let orInfo = null, orError = undefined, orAutoUsed = false, orLastFetch = 0;
  let zenInfo = null, zenError = undefined, zenAutoUsed = false, zenLastFetch = 0;

  let localBaseCache = null;
  let lastGoodLocalBase = null; // last loopback metrics base that answered (fallback for cloud sessions)
  let fallbackBaseCache = { url: undefined, t: 0 };
  let tzOffsetMin = null;      // local UTC offset in minutes, from the one-shot probe below
  let tzLastTry = 0;
  let tzProbing = false;
  let basaltPolling = false;
  let basaltFailStreak = 0;
  let basaltPausedUntil = 0;
  let basaltSystemAt = 0;
  let osPolling = false;
  let osLastFetch = 0;
  let prevWriteBytes = undefined;
  let prevWriteTime = 0;
  let prevProm = null;
  let localLastFetch = 0;
  const timers = [];
  const credCache = new Map();

  function fire() { signal.Fire(); }
  function sessionOf(sessionId) { return Sessions.Get(sessionId); }

  async function getRaw(path) {
    try {
      const res = await Server.RequestAsync("GET", path);
      if (!res.ok) return null;
      return res.json;
    } catch { return null; }
  }
  // Strip the { data } / { location, data } wrapper the server puts around answers.
  function unwrap(json) {
    if (json && typeof json === "object" && !Array.isArray(json) && Object.prototype.hasOwnProperty.call(json, "data")) return json.data;
    return json;
  }
  async function getJson(path) { return unwrap(await getRaw(path)); }
  function asArray(v) { return Array.isArray(v) ? v : []; }

  async function httpJson(url, headers) {
    try {
      const res = await Http.FetchAsync({ url, headers });
      if (!res.ok) return null;
      return res.json;
    } catch { return null; }
  }

  // ---- refreshes ----

  // GET /api/vcs/status + GET /api/vcs (Location.response wrappers around arrays / Vcs.Info)
  async function refreshStatus(directory) {
    const qs = locationQS(directory);
    const [st, info] = await Promise.all([
      getJson(withQS("/api/vcs/status", qs)),
      getJson(withQS("/api/vcs", qs)),
    ]);
    files = asArray(st);
    envInfo.changes = { add: 0, del: 0 };
    for (const f of files) {
      envInfo.changes.add += f.additions || 0;
      envInfo.changes.del += f.deletions || 0;
    }
    if (info && info.branch && info.branch.current) envInfo.branch = info.branch.current;
    fire();
  }

  // GET /api/experimental/artifacts?location[directory]=…&sessionID=…
  async function refreshArtifacts(sessionId, directory) {
    const parts = [locationQS(directory)];
    if (sessionId) parts.push("sessionID=" + enc(sessionId));
    const data = await getJson(withQS("/api/experimental/artifacts", parts.filter(Boolean).join("&")));
    if (data === null) { artifactsDisabled = true; artifacts = []; fire(); return; }
    artifactsDisabled = false;
    artifacts = asArray(data);
    fire();
  }

  // GET /api/session/:id/message?type=compaction… -> { data: [...] }
  async function refreshMemory(sessionId) {
    const data = await getJson(messagesPath(sessionId, "type=compaction&order=desc&limit=10"));
    let running = false, completed = null;
    for (const m of asArray(data)) {
      if (m.type !== "compaction") continue;
      if (m.status === "running") running = true;
      if (!completed && m.status === "completed") completed = m;
    }
    memory = { running, completed };
    fire();
  }

  // GET /api/experimental/session/:id/context/usage -> { data: SessionContextUsage.Info }
  async function refreshContext(sessionId) {
    const data = await getJson("/api/experimental/session/" + enc(sessionId) + "/context/usage");
    // A transient failure (null) keeps the last known context instead of
    // blanking the section until the next poll.
    if (data === null) return;
    context = data;
    fire();
  }

  async function refreshSpeed(sessionId) {
    const data = await getJson(messagesPath(sessionId, "type=assistant&order=desc&limit=20"));
    // Only steps of the currently routed model count, so speeds do not linger
    // from a previous model after a switch.
    const cm = context && context.window && context.window.model ? (context.window.model.providerID || "") + "/" + (context.window.model.id || "") : null;
    let pt = 0, ptt = 0, gt = 0, gtt = 0, ttftSum = 0, crs = 0, cd = 0, rs = 0, sd = 0, steps = 0;
    for (const m of asArray(data)) {
      if (m.type !== "assistant") continue;
      if (cm && m.model && ((m.model.providerID || "") + "/" + (m.model.id || "")) !== cm) continue;
      if (!m.time || !m.time.completed || !m.time.firstToken || !m.tokens) continue;
      const ttft = (m.time.firstToken - m.time.created) / 1000;
      const gdur = (m.time.completed - m.time.firstToken) / 1000;
      if (ttft <= 0 || gdur <= 0) continue;
      pt += m.tokens.input || 0;
      ptt += ttft;
      ttftSum += ttft;
      gt += (m.tokens.output || 0) + (m.tokens.reasoning || 0);
      gtt += gdur;
      crs += (m.tokens.cache && m.tokens.cache.read) ? m.tokens.cache.read : 0;
      cd += (m.tokens.input || 0) + ((m.tokens.cache && m.tokens.cache.read) ? m.tokens.cache.read : 0);
      rs += m.tokens.reasoning || 0;
      sd += (m.time.completed - m.time.created) / 1000;
      steps++;
      if (steps >= 5) break;
    }
    if (steps === 0 || ptt <= 0 || gtt <= 0) { if (speed) { speed = null; fire(); } return; }
    speed = {
      prefill: pt / ptt, gen: gt / gtt, ttft: ttftSum / steps,
      cacheHit: cd > 0 ? (crs / cd) * 100 : -1,
      reasoningShare: gt > 0 ? (rs / gt) * 100 : 0,
      avgStep: sd / steps,
    };
    fire();
  }

  function isLoopbackBase(base) {
    if (typeof base !== "string" || !base) return false;
    try { return ["127.0.0.1", "localhost", "::1"].includes(new URL(base).hostname); }
    catch { return false; }
  }

  // GET /api/provider -> { location, data: Provider.Info[] }; settings.baseURL from opencode.json.
  async function resolveLocalBase(providerId) {
    if (localBaseCache && localBaseCache.provider === providerId && Date.now() - localBaseCache.t < 60000) return localBaseCache.url;
    const providers = await getJson("/api/provider");
    const p = asArray(providers).find((x) => x && x.id === providerId);
    const base = p && p.settings ? p.settings.baseURL : undefined;
    if (isLoopbackBase(base)) {
      localBaseCache = { provider: providerId, url: base, t: Date.now() };
      return base;
    }
    return undefined;
  }

  // Fallback for cloud sessions: reuse the last answering local engine, or any
  // loopback provider, or Basalt's default port. Lets System metrics show even
  // when the routed chat model is remote (e.g. cloud model testing a local one).
  async function resolveFallbackLocalBase() {
    if (isLoopbackBase(lastGoodLocalBase)) return lastGoodLocalBase;
    if (fallbackBaseCache.url && Date.now() - fallbackBaseCache.t < 60000) return fallbackBaseCache.url;
    const providers = await getJson("/api/provider");
    for (const p of asArray(providers)) {
      const base = p && p.settings ? p.settings.baseURL : undefined;
      if (isLoopbackBase(base)) { fallbackBaseCache = { url: base, t: Date.now() }; return base; }
    }
    const def = "http://127.0.0.1:8080";
    fallbackBaseCache = { url: def, t: Date.now() };
    return def;
  }

  // Basalt exposes its metrics JSON at the server root's /metrics, not under /v1.
  function metricsUrl(base) {
    return base.replace(/\/v1\/?$/, "") + "/metrics";
  }

  async function runShellText(command, timeoutMs) {
    const started = await Server.RequestAsync("POST", "/api/shell", { command: command, timeout: timeoutMs || 10000 });
    const id = started && started.json && started.json.data ? started.json.data.id : undefined;
    if (!id) return "";
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const out = await getRaw("/api/shell/" + enc(id) + "/output");
      const text = out && out.data && typeof out.data.output === "string" ? out.data.output : "";
      const info = await getRaw("/api/shell/" + enc(id));
      const status = info && info.data ? info.data.status : undefined;
      if (status && status !== "running") return text.trim();
      if (text.trim() && i >= 4) return text.trim();
    }
    return "";
  }

  async function pollOsMetrics() {
    if (osPolling) return;
    if (basaltSystem && basaltSystem.source === "basalt" && Date.now() - basaltSystemAt < 5000) return;
    if (Date.now() - osLastFetch < 5000) return;
    osLastFetch = Date.now();
    osPolling = true;
    try {
      const isWin = App.Platform === "windows";
      let sys = null;
      if (isWin) {
        const cmd = [
          "$o=Get-CimInstance Win32_OperatingSystem;",
          "$c=(Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor | Where-Object Name -eq '_Total').PercentProcessorTime;",
          "$t=[int64]$o.TotalVisibleMemorySize*1KB; $f=[int64]$o.FreePhysicalMemory*1KB;",
          "$g=''; try { $g=(nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw --format=csv,noheader,nounits 2>$null | Select-Object -First 1) } catch {};",
          "[pscustomobject]@{cpu=$c;ramUsed=($t-$f);ramTotal=$t;gpu=[string]$g} | ConvertTo-Json -Compress",
        ].join(" ");
        const text = await runShellText(cmd, 10000);
        let j = null;
        try { j = text ? JSON.parse(text) : null; } catch { j = null; }
        if (j && typeof j === "object") {
          const gpu = typeof j.gpu === "string" ? j.gpu.split(",").map((x) => Number(String(x).trim())) : [];
          sys = {
            cpu: num(j.cpu),
            ramUsed: num(j.ramUsed), ramTotal: num(j.ramTotal),
            gpuUtil: num(gpu[0]), vramUsed: num(gpu[1]) * 1048576, vramTotal: num(gpu[2]) * 1048576,
            temp: num(gpu[3]), power: num(gpu[4]),
            readMb: basaltSystem && basaltSystem.source === "os" ? num(basaltSystem.readMb) : 0,
            writeMb: 0, diskPct: -1, diskLatMs: -1, source: "os",
          };
        }
      }
      if (sys && (!basaltSystem || basaltSystem.source !== "basalt" || Date.now() - basaltSystemAt > 5000)) {
        if (!sysEq(basaltSystem, sys)) { basaltSystem = sys; fire(); }
      }
    } catch { /* keep previous values */ }
    finally { osPolling = false; }
  }

  async function pollBasaltLive() {
    if (basaltPolling || Date.now() < basaltPausedUntil) return;
    const model = context && context.window ? context.window.model : null;
    let base = model && model.providerID ? await resolveLocalBase(model.providerID) : undefined;
    let fallback = false;
    if (!base) {
      base = await resolveFallbackLocalBase();
      fallback = true;
    }
    if (!base) {
      if (basaltLive) { basaltLive = undefined; fire(); }
      if (basaltSystem) { basaltSystem = undefined; fire(); }
      return;
    }
    basaltPolling = true;
    try {
      const res = await Http.FetchAsync({ url: metricsUrl(base) });
      if (!res.ok) throw new Error("metrics " + res.status);
      basaltFailStreak = 0;
      lastGoodLocalBase = base;
      let payload = null;
      try { payload = res.json || JSON.parse(res.text || ""); } catch { payload = null; }
      if (!payload) payload = { kind: "prometheus", text: res.text || "" };
      const hw = payload.hardware ? payload.hardware : null;
      const conv = payload.conversation ? payload.conversation : null;
      if (hw && (typeof hw.ram_used === "number" || Array.isArray(hw.gpus))) {
        const gpu = Array.isArray(hw.gpus) ? (hw.gpus[0] || {}) : {};
        const sys = {
          cpu: num(hw.cpu),
          ramUsed: num(hw.ram_used), ramTotal: num(hw.ram_total),
          gpuUtil: num(gpu.util),
          vramUsed: num(gpu.mem_used), vramTotal: num(gpu.mem_total),
          temp: num(gpu.temp), power: num(gpu.power),
          readMb: num(hw.disk_read_mb), writeMb: 0, diskPct: -1, diskLatMs: -1,
        };
        // disk_hist: ~60 samples of read MB/s (≈1/s). Smooth the tail so the bar
        // reflects sustained expert-streaming load instead of flickering spikes.
        const dh = Array.isArray(hw.disk_hist) ? hw.disk_hist.filter((x) => typeof x === "number" && Number.isFinite(x)) : [];
        if (dh.length > 0) {
          const tail = dh.slice(-5);
          sys.readMb = tail.reduce((a, b) => a + b, 0) / tail.length;
        }
        const written = conv && typeof conv.disk_written_bytes === "number" ? conv.disk_written_bytes : undefined;
        if (written !== undefined) {
          const nowMs = Date.now();
          if (prevWriteBytes !== undefined) {
            const dt = (nowMs - prevWriteTime) / 1000;
            if (dt > 0 && written >= prevWriteBytes) {
              const inst = (written - prevWriteBytes) / dt / 1048576;
              sys.writeMb = (basaltSystem ? basaltSystem.writeMb : 0) * 0.7 + inst * 0.3;
            } else { sys.writeMb = 0; }
          }
          prevWriteBytes = written;
          prevWriteTime = nowMs;
        }
        // Basalt's disk busy % and average request latency (the engine cooks
        // them from raw WMI counters on Windows, /proc/diskstats on Linux —
        // the cooked % Disk Time and Avg. Disk sec/Transfer are broken on
        // NVMe). Latency is the honest pain signal: ~50 MB/s of stalled
        // random IO can mean 30ms+ per request and a system that hangs on
        // every click, while a busy-but-healthy disk stays under a few ms.
        if (typeof hw.disk_pct === "number" && hw.disk_pct >= 0) sys.diskPct = Math.min(100, hw.disk_pct);
        if (typeof hw.disk_lat_ms === "number" && hw.disk_lat_ms >= 0) sys.diskLatMs = hw.disk_lat_ms;
        // Only re-render when a value actually changed — the 1s poll must not
        // invalidate the panel memo on every tick.
        sys.source = "basalt";
        if (!sysEq(basaltSystem, sys)) { basaltSystem = sys; basaltSystemAt = Date.now(); fire(); }
        else { basaltSystemAt = Date.now(); }
      } else if (basaltSystem && basaltSystem.source !== "os") { basaltSystem = undefined; basaltSystemAt = 0; fire(); }

      // Basalt JSON: { live: { state, phase, tok_s, prefill_tok_s_mean, generated, elapsed_s, … } }
      let next = null;
      const live = payload.live;
      if (live && typeof live === "object") {
        const st = typeof live.state === "string" ? live.state : "";
        if (st === "generating" || st === "reading") {
          next = { state: st, phase: live.phase || undefined, tokS: num(live.tok_s), prefill: num(live.prefill_tok_s_mean), generated: num(live.generated), elapsed: num(live.elapsed_s) };
        }
      } else if (payload.kind === "slots") {
        const arr = Array.isArray(payload.data) ? payload.data : ((payload.data && payload.data.slots) || []);
        const slot = arr.find((s) => s.state === "processing" || s.is_processing === true);
        if (slot) {
          const nt = slot.next_token || {};
          const timings = slot.timings || {};
          const tokS = num(nt.tps ?? nt.predicted_per_second ?? timings.predicted_per_second ?? slot.predicted_per_second ?? slot.tps);
          const genRaw = num(slot.n_predicted ?? slot.generated_tokens ?? Math.max(0, num(slot.n_past) - num(slot.n_prompt_tokens)));
          if (tokS > 0 || genRaw > 0) {
            next = { state: tokS > 0 ? "generating" : "reading", phase: undefined, tokS, prefill: 0, generated: genRaw, elapsed: num(slot.elapsed_s ?? slot.processing_elapsed_s ?? slot.elapsed) };
          }
        }
      } else if (payload.kind === "prometheus" && typeof payload.text === "string") {
        const vals = new Map();
        for (const line of payload.text.split("\n")) {
          const mm = line.match(/^([A-Za-z0-9_:]+)\s+(-?[\d.eE+-]+)\s*$/);
          if (mm) vals.set(mm[1], Number(mm[2]));
        }
        const nowMs = Date.now();
        const promptC = vals.get("llamacpp:prompt_tokens_total");
        const predC = vals.get("llamacpp:tokens_predicted_total") ?? vals.get("vllm:generation_tokens_total");
        let tokS = num(vals.get("strata:live_tok_s"));
        let prefill = num(vals.get("strata:live_prefill_tok_s_mean"));
        const generated = num(vals.get("strata:live_generated"));
        let state = "";
        if (promptC !== undefined || predC !== undefined) {
          if (prevProm) {
            const dt = (nowMs - prevProm.t) / 1000;
            if (dt > 0) {
              const dPrompt = promptC !== undefined ? promptC - prevProm.prompt : 0;
              const dPred = predC !== undefined ? predC - prevProm.predicted : 0;
              if (dPrompt > 0 && dPred <= 0) { state = "reading"; if (!prefill) prefill = dPrompt / dt; }
              else if (dPred > 0) { state = "generating"; if (!tokS) tokS = dPred / dt; }
            }
          }
          prevProm = { prompt: promptC ?? prevProm?.prompt ?? 0, predicted: predC ?? prevProm?.predicted ?? 0, t: nowMs };
        }
        if (!state && tokS > 0) state = "generating";
        if (!state && prefill > 0) state = "reading";
        if (state) next = { state, phase: undefined, tokS, prefill, generated, elapsed: 0 };
      }
      if (next) { basaltLive = next; fire(); }
      else if (basaltLive) { basaltLive = undefined; fire(); }
    } catch {
      // After repeated failures back off for 30s instead of hitting a dead
      // /metrics endpoint every second.
      basaltFailStreak++;
      if (basaltFailStreak >= 5) { basaltPausedUntil = Date.now() + 30000; basaltFailStreak = 0; }
      const clearSys = basaltSystem && basaltSystem.source !== "os";
      if (basaltLive || clearSys) { basaltLive = undefined; if (clearSys) { basaltSystem = undefined; basaltSystemAt = 0; } fire(); }
    } finally { basaltPolling = false; }
  }

  // GET /api/credential -> { data: Credential.Entry[] }; Key values carry { type: "key", key }.
  async function findCredentialKey(integrationId) {
    const cached = credCache.get(integrationId);
    if (cached && Date.now() - cached.t < 60000) return cached.key;
    const creds = await getJson("/api/credential");
    const hit = asArray(creds).find((c) => c && c.integrationID === integrationId && c.active);
    const key = hit && hit.value && hit.value.type === "key" && typeof hit.value.key === "string" ? hit.value.key.trim() : "";
    credCache.set(integrationId, { key, t: Date.now() });
    return key;
  }

  async function refreshOpenRouter(force) {
    if (!force && Date.now() - orLastFetch < 55000) return;
    orLastFetch = Date.now();
    let key = stOpenRouter.Get().key.trim();
    let auto = false;
    if (!key) {
      try {
        key = await findCredentialKey("openrouter");
        auto = key.length > 0;
      } catch { /* ignore */ }
    }
    orAutoUsed = auto;
    if (!key) { orInfo = undefined; orError = undefined; fire(); return; }
    try {
      const res = await Http.FetchAsync({ url: "https://openrouter.ai/api/v1/key", headers: { Authorization: "Bearer " + key } });
      if (res.status === 401) { orError = "invalid"; fire(); return; }
      if (res.status === 403) { orError = "budget"; fire(); return; }
      if (!res.ok) throw new Error("HTTP " + res.status);
      const body = res.json || {};
      orInfo = body.data || null;
      orError = undefined;
      fire();
    } catch { orError = "network"; fire(); }
  }

  // The plugin sandbox's Date runs in UTC (local getters return UTC), so the
  // rolling-limit reset read 16:37 where the provider meant 19:37 local.
  // Probe the machine's own UTC offset once and let tab.js shift epochs by it:
  // first through the local server's standalone shell endpoint (the actual
  // machine's timezone — IP geolocation lies whenever a VPN is on), ipapi as
  // a fallback. A runtime that already reports a real local offset needs no
  // probe and keeps the legacy formatting.
  function parseUtcOffset(s) {
    if (typeof s !== "string") return null;
    const m = s.match(/^([+-])(\d{2}):?(\d{2})$/);
    if (!m) return null;
    return (parseInt(m[2], 10) * 60 + parseInt(m[3], 10)) * (m[1] === "-" ? -1 : 1);
  }
  async function probeOffsetViaShell() {
    const isWin = App.Platform === "windows";
    const command = isWin
      ? 'powershell.exe -NoProfile -Command "[int][TimeZoneInfo]::Local.GetUtcOffset((Get-Date)).TotalMinutes"'
      : "date +%z";
    const started = await Server.RequestAsync("POST", "/api/shell", { command, timeout: 15000 });
    const id = started && started.json && started.json.data ? started.json.data.id : undefined;
    if (!id) return null;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const out = await getRaw("/api/shell/" + enc(id) + "/output");
      const text = out && out.data && typeof out.data.output === "string" ? out.data.output.trim() : "";
      if (!text) continue;
      if (isWin) {
        if (!/^-?\d+$/.test(text)) continue;
        const v = parseInt(text, 10);
        return v >= -840 && v <= 840 ? v : null;
      }
      const off = parseUtcOffset(text);
      if (off !== null) return off;
    }
    return null;
  }
  async function probeOffsetViaIp() {
    const res = await Http.FetchAsync({ url: "https://ipapi.co/json/" });
    return res && res.json ? parseUtcOffset(res.json.utc_offset) : null;
  }
  function ensureTzProbe() {
    if (tzProbing || tzOffsetMin !== null) return;
    if (new Date().getTimezoneOffset() !== 0) return;   // runtime already local: nothing to fix
    if (Date.now() - tzLastTry < 3600000) return;
    tzLastTry = Date.now();
    tzProbing = true;
    (async () => {
      try {
        let off = await probeOffsetViaShell();
        if (off === null) off = await probeOffsetViaIp();
        if (off !== null) { tzOffsetMin = off; fire(); }
      } catch { /* keep the legacy formatting */ }
      finally { tzProbing = false; }
    })();
  }

  // GET /api/experimental/usage/limits -> { location, data: UsageLimits.Info | null }
  async function refreshGo(directory) {
    ensureTzProbe();
    const data = await getJson(withQS("/api/experimental/usage/limits", locationQS(directory)));
    goInfo = data || null;
    fire();
  }

  // Counts today's OpenCode-provider assistant messages across recent sessions.
  // GET /api/session -> { data: PublicSessionInfo[], cursor }; messages paginated with cursor.
  async function refreshLocalToday(force) {
    if (!force && Date.now() - localLastFetch < 55000) return;
    localLastFetch = Date.now();
    const dayStart = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
    let count = 0, failed = false;
    try {
      const body = await getRaw("/api/session?limit=200");
      if (body === null) failed = true; // transient failure — keep the previous count
      const sessions = asArray(body && body.data);
      const candidates = sessions
        .filter((s) => ((s.time && s.time.updated) || 0) >= dayStart)
        .sort((a, b) => ((b.time && b.time.updated) || 0) - ((a.time && a.time.updated) || 0))
        .slice(0, 24);
      for (const s of candidates) {
        const seen = new Set();
        let cursor = undefined;
        for (let page = 0; page < 8; page++) {
          const parts = ["type=assistant", "limit=200", "order=desc"];
          if (cursor) parts.push("cursor=" + encodeURIComponent(cursor));
          const resp = await getRaw(messagesPath(s.id, parts.join("&")));
          const data = asArray(resp && resp.data);
          if (data.length === 0) break;
          for (const m of data) {
            if (m.type !== "assistant" || seen.has(m.id)) continue;
            seen.add(m.id);
            if (m.time && m.time.created >= dayStart && m.model && m.model.providerID === "opencode") count++;
          }
          const last = data[data.length - 1];
          if (!last || (last.time && last.time.created < dayStart)) break;
          cursor = resp && resp.cursor && resp.cursor.next ? resp.cursor.next : undefined;
          if (!cursor) break;
        }
      }
    } catch { failed = true; }
    localFailed = failed;
    if (!failed) localToday = count;
    fire();
  }

  async function refreshZen(force) {
    if (!force && Date.now() - zenLastFetch < 55000) return;
    zenLastFetch = Date.now();
    let key = stZen.Get().key.trim();
    let auto = false;
    if (!key) {
      try {
        key = await findCredentialKey("opencode");
        auto = key.length > 0;
      } catch { /* ignore */ }
    }
    zenAutoUsed = auto;
    if (!key) { zenInfo = undefined; zenError = undefined; fire(); return; }
    try {
      const res = await Http.FetchAsync({ url: "https://opencode.ai/console/api/v2/usage/export?range=7d", headers: { Authorization: "Bearer " + key } });
      if (res.status === 401 || res.status === 403) { zenError = "invalid"; fire(); return; }
      if (!res.ok) throw new Error("HTTP " + res.status);
      const text = res.text || "";
      const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
      const header = (lines[0] || "").split(",");
      const iDay = header.indexOf("day");
      const iProvider = header.indexOf("provider");
      const iRequests = header.indexOf("requests");
      const iCost = header.indexOf("cost_usd");
      const today = new Date().toISOString().slice(0, 10);
      let requests = 0, cost = 0;
      for (const line of lines.slice(1)) {
        const parts = line.split(",");
        if (iDay < 0 || parts[iDay] !== today) continue;
        if (iProvider >= 0 && parts[iProvider] !== "opencode") continue;
        requests += Number(parts[iRequests] || 0) || 0;
        cost += Number(parts[iCost] || 0) || 0;
      }
      zenInfo = { requests, cost };
      zenError = undefined;
      fire();
    } catch { zenError = "network"; fire(); }
  }

  async function refreshEnvironment(sessionId, directory) {
    const fallbackName = directory.split(/[\\/]/).filter(Boolean).pop() || directory;
    envInfo = Object.assign({}, envInfo, {
      project: fallbackName,
      location: directory,
    });
    fire();
  }

  // Subagent tree under the routed session. Prefers the host's session list
  // (has busy/status); falls back to GET /api/session when the app holds none.
  async function refreshSubagents(sessionId) {
    const parent = sessionOf(sessionId);
    let items = [];
    try {
      const all = Sessions.List(parent && parent.serverId ? { server: parent.serverId } : undefined) || [];
      items = all.map((s) => ({
        id: s.id, parentId: s.parentId, title: s.title,
        busy: !!s.busy, status: s.status, outcome: undefined,
        created: s.created || 0,
      }));
    } catch { items = []; }
    if (items.length === 0) {
      const body = await getRaw("/api/session?limit=200");
      const arr = asArray(body && body.data);
      items = arr.map((s) => ({
        id: s.id, parentId: s.parentID, title: s.title,
        busy: false, status: undefined, outcome: s.outcome,
        created: (s.time && s.time.created) || 0,
      }));
    }
    const children = new Map();
    for (const s of items) {
      if (!s.parentId) continue;
      const arr = children.get(s.parentId) || [];
      arr.push(s);
      children.set(s.parentId, arr);
    }
    const out = [];
    const seen = new Set([sessionId]);
    const queue = [sessionId];
    while (queue.length) {
      const id = queue.shift();
      for (const child of (children.get(id) || [])) {
        if (seen.has(child.id)) continue;
        seen.add(child.id);
        out.push(child);
        queue.push(child.id);
      }
    }
    out.sort((a, b) => (a.created || 0) - (b.created || 0));
    subagents = out;
    fire();
  }

  // GET /api/skill and GET /api/mcp (both Location.response around arrays).
  async function refreshSkillsMcp(sessionId, directory) {
    const qs = locationQS(directory);
    const [sk, mc] = await Promise.all([
      getJson(withQS("/api/skill", qs)),
      getJson(withQS("/api/mcp", qs)),
    ]);
    skills = asArray(sk);
    mcp = asArray(mc);
    fire();
  }

  function selectedProviders() {
    const raw = String(stUsagePrefs.Get().provider || "openrouter");
    const parsed = raw.split(",").map((s) => s.trim()).filter((s) => KNOWN_USAGE_PROVIDERS.includes(s));
    const uniq = [...new Set(parsed)];
    return uniq.length ? uniq : ["openrouter"];
  }
  function providerSelected(id) { return selectedProviders().includes(id); }
  function providerLabel(id) { return PROVIDER_LABELS[id] || id; }

  // Transient UI state: the "Show N more" toggles in the subagents and files lists.
  let showAllSubs = false;
  let showAllFiles = false;
  function toggleShowAllSubs() { showAllSubs = !showAllSubs; fire(); }
  function toggleShowAllFiles() { showAllFiles = !showAllFiles; fire(); }

  function collapsed(key) { return !!stSections.Get()[key]; }
  function toggleSection(key) {
    const cur = stSections.Get();
    stSections.Set(Object.assign({}, cur, { [key]: !cur[key] }));
    fire();
  }
  function toggleProvider(id) {
    const cur = selectedProviders();
    const next = cur.includes(id) ? cur.filter((p) => p !== id) : [...cur, id];
    if (next.length === 0) return;
    stUsagePrefs.Set({ provider: next.join(",") });
    void refreshUsage(true);
  }

  async function setOpenRouterKey() {
    const key = await Dialog.PromptAsync({ title: t("or.keyTitle"), placeholder: t("or.keyPlaceholder"), initial: stOpenRouter.Get().key, secret: true, confirmLabel: t("or.setKey") });
    if (key === undefined || key === null) return;
    stOpenRouter.Set({ key: key.trim() });
    orLastFetch = 0;
    await refreshOpenRouter(true);
  }
  function clearOpenRouterKey() {
    stOpenRouter.Set({ key: "" });
    orInfo = undefined; orError = undefined; orAutoUsed = false; orLastFetch = 0;
    void refreshOpenRouter(true);
  }

  async function setZenKey() {
    const key = await Dialog.PromptAsync({ title: t("zen.keyTitle"), placeholder: t("zen.keyPlaceholder"), initial: stZen.Get().key, secret: true, confirmLabel: t("or.setKey") });
    if (key === undefined || key === null) return;
    stZen.Set({ key: key.trim() });
    zenLastFetch = 0;
    await refreshZen(true);
  }
  function clearZenKey() {
    stZen.Set({ key: "" });
    zenInfo = undefined; zenError = undefined; zenAutoUsed = false; zenLastFetch = 0;
    void refreshZen(true);
  }

  // POST /api/session/:id/compact — payload fields are all optional; send {}.
  async function compactNow(sessionId) {
    if (memory && memory.running) return;
    try {
      const res = await Server.RequestAsync("POST", "/api/session/" + enc(sessionId) + "/compact", {});
      if (!res.ok) throw new Error("compact " + res.status);
      for (const delay of [1500, 4000]) { await new Promise((r) => setTimeout(r, delay)); await refreshMemory(sessionId); await refreshContext(sessionId); }
    } catch {
      Toast.Show({ title: t("context.compactFailed"), variant: "error" });
    }
  }

  // POST /api/session/:id/shell { command } — runs in the session's working directory.
  async function promptCommit(sessionId) {
    if (files.length === 0) return;
    const message = await Dialog.PromptAsync({ title: t("commit.title"), placeholder: t("commit.placeholder"), confirmLabel: t("commit.button") });
    if (message === undefined || message === null) return;
    await commitChanges(sessionId, message);
  }
  async function commitChanges(sessionId, message) {
    // % $ ` survive double quotes in cmd/PowerShell and would alter the shell
    // command — strip them BEFORE the confirmation dialog so what the user
    // approves is exactly what runs.
    const msg = String(message || "").replace(/\s+/g, " ").trim().replace(/[%$`]/g, "");
    if (!msg || files.length === 0) return;
    const ok = await Dialog.ConfirmAsync({ title: t("commit.title"), body: t("commit.description", { count: files.length }) + "\n\n" + msg, confirmLabel: t("commit.button") });
    if (!ok) return;
    const toast = Toast.Show({ title: t("commit.running"), variant: "loading", persistent: true });
    const isWin = App.Platform === "windows";
    const cmd = isWin
      ? 'git add -A && git commit -m "' + msg.replace(/"/g, "'") + '"'
      : "git add -A && git commit -m '" + msg.replace(/'/g, "'\\''") + "'";
    try {
      const res = await Server.RequestAsync("POST", "/api/session/" + enc(sessionId) + "/shell", { command: cmd });
      if (!res.ok) throw new Error("shell " + res.status);
      const session = sessionOf(sessionId);
      for (const delay of [1500, 3500, 7000]) {
        await new Promise((r) => setTimeout(r, delay));
        await refreshStatus(session ? session.directory : currentDirectory);
        if (files.length === 0) break;
      }
    } catch { /* verified by the tree below */ }
    toast.Dismiss();
    if (files.length === 0) { Toast.Show({ title: t("commit.done"), variant: "success" }); }
    else { Toast.Show({ title: t("commit.failed"), description: t("commit.failedDesc"), variant: "error" }); }
  }

  function openSubagent(info) {
    try { Tabs.Open({ server: sessionOf(info.id)?.serverId, sessionId: info.id }); } catch { /* ignore */ }
  }
  function openFile(path) {
    try { Layout.OpenPanel("file:" + path); } catch { System.CopyText(path); }
  }
  async function openArtifact(artifact) {
    try { System.OpenExternal(artifact.url); } catch { System.CopyText(artifact.url); }
  }
  function openExternal(url) {
    try { System.OpenExternal(url); } catch { System.CopyText(url); }
  }
  function copyPath(directory) { System.CopyText(directory); Toast.Show({ title: t("env.copied"), variant: "success" }); }
  function openFolder(sessionId) {
    const session = sessionOf(sessionId);
    const dir = (session && session.directory) || currentDirectory;
    if (!dir) { copyPath(dir); return; }
    try { System.Reveal(dir); } catch { System.CopyText(dir); Toast.Show({ title: t("env.folderFallback"), variant: "success" }); }
  }

  function clearFinishedSubs() {
    const fresh = subagents.filter((i) => !subActive(i)).map((i) => i.id);
    const ids = [...new Set([...stDismissed.Get().ids, ...fresh])];
    stDismissed.Set({ ids });
    fire();
  }

  async function refreshUsage(force) {
    for (const provider of selectedProviders()) {
      if (provider === "opencode") { await refreshGo(currentDirectory); await refreshLocalToday(force); }
      else if (provider === "opencode-zen") { await refreshZen(force); }
      else { await refreshOpenRouter(force); }
    }
  }

  async function refreshAllFor(sessionId) {
    ensureTzProbe();
    const session = sessionOf(sessionId);
    if (!session) return;
    const directory = session.directory;
    currentDirectory = directory;
    await Promise.all([
      refreshStatus(directory), refreshArtifacts(sessionId, directory), refreshMemory(sessionId),
      refreshContext(sessionId), refreshSpeed(sessionId), pollBasaltLive(), pollOsMetrics(),
      refreshEnvironment(sessionId, directory), refreshSubagents(sessionId), refreshSkillsMcp(sessionId, directory),
    ]);
    await refreshUsage(true);
  }

  function startPolling(sessionId) {
    stopPolling();
    timers.push(setInterval(() => {
      const s = sessionOf(sessionId);
      const directory = s ? s.directory : currentDirectory;
      void refreshStatus(directory);
      void refreshArtifacts(sessionId, directory);
      void refreshMemory(sessionId);
      void refreshContext(sessionId);
      void refreshSpeed(sessionId);
      void refreshSubagents(sessionId);
      void refreshUsage();
    }, 10000));
    timers.push(setInterval(() => { void pollBasaltLive(); void pollOsMetrics(); }, 1000));
  }
  function stopPolling() { for (const t of timers) clearInterval(t); timers.length = 0; }

  return {
    signal, fire, sessionOf,
    selectedProviders, providerSelected, providerLabel,
    collapsed, toggleSection,
    get dismissedSubs() { return stDismissed.Get().ids; },
    get showAllSubs() { return showAllSubs; },
    get showAllFiles() { return showAllFiles; },
    get files() { return files; },
    get artifacts() { return artifacts; },
    get artifactsDisabled() { return artifactsDisabled; },
    get memory() { return memory; },
    get context() { return context; },
    get speed() { return speed; },
    get basaltLive() { return basaltLive; },
    get basaltSystem() { return basaltSystem; },
    get localTzOffsetMin() { return tzOffsetMin; },
    get subagents() { return subagents; },
    get skills() { return skills; },
    get mcp() { return mcp; },
    get envInfo() { return envInfo; },
    get goInfo() { return goInfo; },
    get localToday() { return localToday; },
    get localFailed() { return localFailed; },
    get orInfo() { return orInfo; },
    get orError() { return orError; },
    get orAutoUsed() { return orAutoUsed; },
    get orKey() { return stOpenRouter.Get().key; },
    get zenInfo() { return zenInfo; },
    get zenError() { return zenError; },
    get zenAutoUsed() { return zenAutoUsed; },
    get zenKey() { return stZen.Get().key; },
    setters: { toggleSection, toggleProvider, toggleShowAllSubs, toggleShowAllFiles, setOpenRouterKey, clearOpenRouterKey, setZenKey, clearZenKey, clearFinishedSubs },
    actions: { compactNow, commitChanges, promptCommit, openSubagent, openFile, openArtifact, openExternal, copyPath, openFolder },
    refresh: { status: refreshStatus, artifacts: refreshArtifacts, memory: refreshMemory, context: refreshContext, speed: refreshSpeed, basalt: pollBasaltLive, usage: refreshUsage, environment: refreshEnvironment, subagents: refreshSubagents, skillsMcp: refreshSkillsMcp, all: refreshAllFor, startPolling, stopPolling },
  };
}

module.exports = { createData, fmtTokens, loadColor, diskPain, subActive, KNOWN_USAGE_PROVIDERS };