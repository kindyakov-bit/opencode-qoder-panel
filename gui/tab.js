// gui/tab.js — Qoder Panel UI render for Psychoscript GUI (contract 1.15).
// CommonJS. Exports panel(view, props, data, i18n) -> UiNode.

const ui = require("@opencode/ui");
const { fmtTokens, loadColor, diskPain, subActive, KNOWN_USAGE_PROVIDERS } = require("./data.js");
const EN_CATALOG = require("./en.js");

const USAGE_PROVIDERS = KNOWN_USAGE_PROVIDERS;

function sectionHeading(t, key, data) {
  const coll = data.collapsed(key);
  const titleKey = key === "openRouter" ? "usage.title" : sectionTitleKey(key);
  return ui.row({ gap: 8, align: "center", mb: 4, cursor: "pointer", onPress: () => data.setters.toggleSection(key) },
    [ui.text((coll ? "▸ " : "▾ ") + t(titleKey), { size: 10, weight: "semibold", color: "text-weak", tracking: 0.5 })]
  );
}
function sectionTitleKey(key) {
  const m = { memory: "mem.title", context: "context.title", system: "sys.title", environment: "env.title", subagents: "sub.title", skillsMcp: "sm.title", changedFiles: "art.title", artifacts: "artifact.title" };
  return m[key] || key;
}
function sectionBody(data, key, build) {
  if (data.collapsed(key)) return null;
  const inner = build();
  // ui.box stacks children on top of each other; sections need a real column,
  // and build() may return either a single node or a (possibly null-filled) array.
  const kids = Array.isArray(inner) ? inner.filter((n) => n !== null && n !== false && n !== undefined) : [inner];
  return ui.col({ pt: 2, pb: 2, gap: 4 }, kids);
}
// section() groups a heading with its body in ONE column, so the root gap
// applies only between sections — not between a heading and its own content.
function section(t, key, data, build) {
  const body = sectionBody(data, key, build);
  return ui.col({ gap: 0 }, [sectionHeading(t, key, data), body].filter((n) => n !== null && n !== false && n !== undefined));
}
function mutedLabel(text) { return ui.text(text, { size: 10, color: "text-weaker" }); }
function fmtWhen(v, offsetMin) {
  try {
    const d = new Date(v);
    if (isNaN(d.getTime())) return String(v === null || v === undefined ? "" : v);
    const p = (n) => (n < 10 ? "0" + n : String(n));
    // The sandbox Date is UTC-based; with the probed local offset, shift the
    // epoch and read UTC fields — that yields the local wall time anywhere.
    if (typeof offsetMin === "number") {
      const s = new Date(d.getTime() + offsetMin * 60000);
      return p(s.getUTCDate()) + "." + p(s.getUTCMonth() + 1) + "." + s.getUTCFullYear() + " " + p(s.getUTCHours()) + ":" + p(s.getUTCMinutes());
    }
    return p(d.getDate()) + "." + p(d.getMonth() + 1) + "." + d.getFullYear() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  } catch (e) { return String(v === null || v === undefined ? "" : v); }
}
function statRow(label, valueNode, pctFn) {
  const rows = [ui.row({ gap: 6, align: "center", mb: 2 },
    [ui.text(label, { size: 11, color: "text-weak", minW: 62, shrink: false }), valueNode])];
  if (pctFn) {
    const p = pctFn();
    const color = p >= 90 ? "#e5534b" : p >= 70 ? "#d29922" : "#3fb68b";
    rows.push(ui.box({ h: 3, radius: 2, fill: "surface-2", mt: 2, clip: true },
      [ui.box({ h: 3, radius: 2, w: Math.min(100, Math.max(0, p)) + "%", fill: color })]
    ));
  }
  // ui.col, not ui.box: the bar must sit BELOW the label row, not stack on it.
  return ui.col({ gap: 0 }, rows);
}
function sectionBlock(title, build) {
  return ui.col({ gap: 3 }, [ui.text(title, { size: 11, weight: "semibold", color: "text-weak", mb: 2 }), build()]);
}

function panel(view, props, data, i18n) {
  const t = (k, args) => {
    if (i18n && typeof i18n.T === "function") {
      const r = i18n.T(k, args);
      if (r !== k && r.length > 0) return r;
    }
    let v = EN_CATALOG[k];
    if (v === undefined) return k;
    if (args) {
      for (const [ak, av] of Object.entries(args)) {
        v = v.replace(new RegExp(`{{${ak}}}`, "g"), String(av));
      }
    }
    return v;
  };
  const sessionId = props.sessionId;
  const directory = props.directory;

  return view.Memo("qoder-panel", data.signal.Version() + ":" + (props.active ? "1" : "0"),
    () => ui.col({ w: "full", h: "full", pad: 12, gap: 16, fill: "bg-base", scrollY: true },
      [
        // header
        ui.row({ justify: "between", align: "center", mb: 2 },
          [ui.text(t("panel.title"), { size: 13, weight: "semibold", color: "text-strong" }),
           ui.button({ text: t("panel.refreshAll"), size: "small", onPress: () => { void data.refresh.all(sessionId); }, help: t("panel.refreshAllHint") })]
        ),

        // ---------- Memory ----------
        section(t, "memory", data, () => {
          const mem = data.memory;
          const nodes = [];
          if (mem && mem.running) nodes.push(mutedLabel(t("mem.running")));
          else if (!mem || !mem.completed) nodes.push(mutedLabel(t("mem.none")));
          else {
            const c = mem.completed;
            const when = c.time && c.time.created ? fmtWhen(c.time.created, data.localTzOffsetMin) : "";
            const how = c.reason === "manual" ? t("mem.manual") : t("mem.auto");
            nodes.push(ui.frame({ border: "border-weak", radius: 10, fill: "surface-2", pad: 10, maxH: 180, scrollY: true, help: t("mem.updated", { time: when }) + " · " + how }, [renderSummary(c.summary || "", t)]));
          }
          return nodes;
        }),

        // ---------- Context ----------
        section(t, "context", data, () => {
          const info = data.context;
          const win = info && info.window;
          if (!info || !win) return null;
          const base = Math.max(1, win.compactionTrigger || win.limit || 1);
          const ratio = Math.min(1, (win.measured || 0) / base);
          const nodes = [
            ui.row({ justify: "between", align: "center", mb: 6, wrap: true, gap: 8 },
              [ui.row({ gap: 8, align: "center" }, [ui.text(t("context.title"), { size: 10, weight: "semibold", color: "text-weak", tracking: 0.5 }),
                info.compactionCount > 0 ? ui.text(t("context.compactions", { count: info.compactionCount }), { size: 10, color: "text-weaker" }) : null].filter(Boolean)),
               ui.button({ text: (data.memory && data.memory.running) ? t("context.compacting") : t("context.compactNow"), size: "small", disabled: !!(data.memory && data.memory.running), onPress: () => { void data.actions.compactNow(sessionId); } })]
            ),
            win.model ? ui.text(win.model.id, { size: 11, color: "text-weak", mb: 4, wrap: true }) : null,
            ui.frame({ h: 6, radius: 3, fill: "surface-2", clip: true },
              [ui.box({ h: 6, radius: 3, w: ratio * 100 + "%", fill: loadColor(ratio * 100) })]
            ),
            ui.text(win.compactionTrigger ? t("context.left", { used: fmtTokens(win.measured || 0), limit: fmtTokens(win.limit || 0), percent: Math.max(0, Math.round((1 - ratio) * 100)) }) : t("context.noTrigger", { used: fmtTokens(win.measured || 0), limit: fmtTokens(win.limit || 0) }), { size: 10, color: "text-weaker", mt: 4, wrap: true }),
          ];
          const buckets = (info.buckets || []).filter((b) => b.tokens > 0).sort((a, b) => b.tokens - a.tokens).slice(0, 3);
          if (buckets.length > 0) {
            nodes.push(ui.text(buckets.map((b, i) => (i > 0 ? " · " : "") + bucketLabel(b.id, i18n) + " " + fmtTokens(b.tokens)).join(""), { size: 10, color: "text-weaker", wrap: true, mt: 2 }));
          }
          const sp = data.speed;
          const live = data.basaltLive;
          if (sp) {
            const left = [
              statRow(t("speed.prefill"), ui.text(((live && live.state === "reading") ? live.prefill : sp.prefill).toFixed(0) + " tok/s", { size: 11, color: "text-base", tabular: true })),
              statRow(t("speed.generation"), ui.text(((live && live.state === "generating") ? live.tokS : sp.gen).toFixed(0) + " tok/s", { size: 11, color: "text-base", tabular: true })),
              statRow(t("speed.ttft"), ui.text((live && live.state === "reading" && live.elapsed > 0 ? live.elapsed.toFixed(2) : sp.ttft.toFixed(2)) + " s", { size: 11, color: "text-base", tabular: true })),
            ];
            const right = [
              statRow(t("speed.cache"), ui.text(sp.cacheHit >= 0 ? Math.round(sp.cacheHit) + "%" : "—", { size: 11, color: "text-base", tabular: true })),
              statRow(t("speed.reasoning"), ui.text(Math.round(sp.reasoningShare) + "%", { size: 11, color: "text-base", tabular: true })),
              statRow(t("speed.avgStep"), ui.text((live ? live.elapsed : sp.avgStep) >= 10 ? Math.round(live ? live.elapsed : sp.avgStep) + " s" : (live ? live.elapsed : sp.avgStep).toFixed(1) + " s", { size: 11, color: "text-base", tabular: true })),
            ];
            nodes.push(ui.box({ mt: 4 }, [ui.row({ gap: 18 }, [ui.col({ gap: 2 }, left), ui.col({ gap: 2 }, right)])]));
          }
          return nodes.filter(Boolean);
        }),

        // ---------- System ----------
        section(t, "system", data, () => {
          const winModel = data.context && data.context.window ? data.context.window.model : null;
          const showSys = data.basaltSystem || (winModel && winModel.providerID === "basalt");
          if (!showSys) return null;
          const sys = data.basaltSystem;
          return ui.col({ pt: 6, pb: 2 },
            [ui.row({ gap: 18 },
              [ui.col({ gap: 2, minW: 0, grow: 1 },
                [statRow(t("sys.cpu"), ui.text((sys ? Math.round(sys.cpu) : "—") + "%", { size: 11, color: "text-base" }), () => sys ? sys.cpu : 0),
                 statRow(t("sys.ram"), ui.text((sys ? pct(sys.ramUsed, sys.ramTotal) : "—") + "%", { size: 11, color: "text-base" }), () => sys && sys.ramTotal > 0 ? (sys.ramUsed / sys.ramTotal) * 100 : 0),
                 statRow(t("speed.diskRead"), ui.text(sys ? Math.round(sys.readMb).toLocaleString() + " MB/s" + (sys.diskLatMs >= 3 ? " · " + (Math.round(sys.diskLatMs * 10) / 10) + " ms" : "") : "—", { size: 11, color: "text-base" }), () => sys ? Math.min(100, sys.diskPct >= 0 ? diskPain(sys.diskPct, sys.diskLatMs) : sys.readMb / 6) : 0)]
              ),
               ui.col({ gap: 2, minW: 0, grow: 1 },
                [statRow(t("sys.gpu"), ui.text((sys ? Math.round(sys.gpuUtil) : "—") + "%", { size: 11, color: "text-base" }), () => sys ? sys.gpuUtil : 0),
                 statRow(t("sys.vram"), ui.text((sys ? pct(sys.vramUsed, sys.vramTotal) : "—") + "%", { size: 11, color: "text-base" }), () => sys && sys.vramTotal > 0 ? (sys.vramUsed / sys.vramTotal) * 100 : 0),
                 statRow(t("speed.diskWrite"), ui.text(sys ? Math.round(sys.writeMb).toLocaleString() + " MB/s" : "—", { size: 11, color: "text-base" }), () => Math.min(100, (sys ? sys.writeMb : 0) / 2.5))]
              )]
            )]
          );
        }),

        // ---------- Limits ----------
        section(t, "openRouter", data, () => {
          const sel = data.selectedProviders();
          const hasOrKey = !!data.orKey;
          const orKeyHint = hasOrKey ? t("or.changeKey") : t("or.setKey");
          const nodes = [
            ui.row({ gap: 6, wrap: true, mb: 8 },
              [...USAGE_PROVIDERS.map((id) => {
                const s = data.providerSelected(id);
                // Selected chips are filled (like the preview mock); unselected stay outlined.
                return ui.button({ text: data.providerLabel(id), size: "small", variant: s ? "neutral" : "outline", pressed: s, onPress: () => { data.setters.toggleProvider(id); } });
              }),
               ui.spacer({ grow: 1 }),
               ui.iconButton({ icon: "key", size: "small", variant: hasOrKey ? "neutral" : "outline", label: orKeyHint, help: orKeyHint, onPress: () => { void data.setters.setOpenRouterKey(); } })]
            ),
          ];
          if (sel.includes("openrouter")) nodes.push(sectionBlock(t("or.title"), () => openrouterBlock(t, data)));
          if (sel.includes("opencode")) nodes.push(sectionBlock(t("usage.pOpenCode"), () => goBlock(t, data)));
          if (sel.includes("opencode-zen")) nodes.push(sectionBlock(t("usage.pZen"), () => zenBlock(t, data)));
          return nodes;
        }),

        // ---------- Environment ----------
        section(t, "environment", data, () => {
          const e = data.envInfo;
          return ui.col({ gap: 3 },
            [statRow(t("env.project"), ui.text(e.project || directory, { size: 11, color: "text-base", noWrap: true, truncate: true, grow: 1, minW: 0 })),
             statRow(t("env.branch"), ui.text(e.branch || "—", { size: 11, color: "text-base", noWrap: true, truncate: true, grow: 1, minW: 0 })),
             statRow(t("env.location"), ui.text(e.location || directory, { size: 11, color: "text-base", noWrap: true, truncate: true, grow: 1, minW: 0, help: e.location || directory })),
             statRow(t("env.changes"), ui.text((e.changes && e.changes.add ? "+" + e.changes.add : "0") + " / " + (e.changes && e.changes.del ? e.changes.del : "0"), { size: 11, color: "text-base" })),
             ui.row({ gap: 8, mt: 6 },
               [ui.button({ text: t("env.copyPath"), size: "small", onPress: () => { data.actions.copyPath(directory); } }),
                ui.button({ text: t("env.openFolder"), size: "small", onPress: () => { data.actions.openFolder(sessionId); } })]
             )]
           );
        }),

        // ---------- Subagents ----------
        section(t, "subagents", data, () => {
          const subs = Array.isArray(data.subagents) ? data.subagents : [];
          const dismissed = Array.isArray(data.dismissedSubs) ? data.dismissedSubs : [];
          const active = subs.filter((s) => subActive(s));
          const finished = subs.filter((s) => !subActive(s) && !dismissed.includes(s.id));
          const shownFinished = data.showAllSubs ? finished : finished.slice(-3);
          const nodes = [
            // Quiet text-style actions: the host may render even outlined buttons
            // as filled, so the preview's quiet look is built from clickable rows.
            finished.length > 0 ? ui.row({ justify: "end", mb: 2, cursor: "pointer", help: t("sub.clearDone"), onPress: () => { data.setters.clearFinishedSubs(); } },
              [ui.text(t("sub.clearDone"), { size: 10, color: "text-weak" })]) : null,
            active.length === 0 && finished.length === 0 ? mutedLabel(t("sub.none")) : null,
            ...active.map((s) => subagentRow(t, s, data)),
            ...shownFinished.map((s) => subagentRow(t, s, data)),
            finished.length > 3 ? ui.row({ mb: 2, cursor: "pointer", help: data.showAllSubs ? t("sub.less") : t("sub.more", { count: finished.length - 3 }), onPress: () => { data.setters.toggleShowAllSubs(); } },
              [ui.text(data.showAllSubs ? t("sub.less") : t("sub.more", { count: finished.length - 3 }), { size: 10, color: "text-weak" })]) : null
          ];
          return ui.col({ gap: 3 }, nodes.filter(Boolean));
        }),

        // ---------- Skills & MCP ----------
        section(t, "skillsMcp", data, () => {
          const skills = Array.isArray(data.skills) ? data.skills : [];
          const mcp = Array.isArray(data.mcp) ? data.mcp : [];
          if (skills.length === 0 && mcp.length === 0) return mutedLabel(t("sm.none"));
          return ui.col({ gap: 6 },
            [skills.length ? ui.col({ gap: 2 }, [ui.text(t("sm.skills"), { size: 11, weight: "semibold", color: "text-weak" }),
              ...skills.map((s) => ui.row({ gap: 8, align: "center", mb: 1 },
                [ui.text(s.name || s.id, { size: 11, color: "text-base", noWrap: true, truncate: true, help: s.path })])
              )]) : null,
             mcp.length ? ui.col({ gap: 2 }, [ui.text(t("sm.mcp"), { size: 11, weight: "semibold", color: "text-weak" }),
               ...mcp.map((s) => ui.row({ gap: 8, align: "center", mb: 1, help: mcpStatusLabel(s.status && s.status.status, t) },
                 [statusDot(mcpDotColor(s.status && s.status.status)),
                  ui.text(s.title || s.name || s.id, { size: 11, color: "text-base", noWrap: true, truncate: true, grow: 1, minW: 0 })]
               ))]) : null].filter(Boolean)
          );
        }),

        // ---------- Changed files ----------
        section(t, "changedFiles", data, () => {
          const files = Array.isArray(data.files) ? data.files : [];
          if (files.length === 0) return mutedLabel(t("art.none"));
          const totals = files.reduce((acc, f) => ({ add: acc.add + (f.additions || 0), del: acc.del + (f.deletions || 0) }), { add: 0, del: 0 });
          const shown = data.showAllFiles ? files : files.slice(0, 12);
          return ui.col({ gap: 3 },
            [ui.text(t("art.edited", { count: files.length }), { size: 11, weight: "semibold", color: "text-weak", mb: 2 }),
             ...shown.map((f) => ui.row({ gap: 8, align: "center", mb: 1 },
               [ui.text(f.file, { size: 11, color: "text-base", noWrap: true, truncate: true, help: f.file }), ui.spacer({ grow: 1 }),
                ui.text("+" + (f.additions || 0), { size: 10, color: "#3fb68b", tabular: true, minW: 24, textAlign: "end" }),
                ui.text("−" + (f.deletions || 0), { size: 10, color: "#e5534b", tabular: true, minW: 24, textAlign: "end" })])),
             ui.divider({ my: 4 }),
             ui.row({ justify: "between", align: "center" },
               [ui.text("+" + totals.add + " / −" + totals.del, { size: 10, color: "text-weaker" }),
                ui.button({ text: t("commit.button"), size: "small", onPress: () => { void data.actions.promptCommit(sessionId); } })]),
             files.length > 12 ? ui.row({ mb: 2, cursor: "pointer", help: data.showAllFiles ? t("art.less") : t("art.more", { count: files.length - 12 }), onPress: () => { data.setters.toggleShowAllFiles(); } },
                [ui.text(data.showAllFiles ? t("art.less") : t("art.more", { count: files.length - 12 }), { size: 10, color: "text-weak" })]) : null].filter(Boolean)
           );
        }),

        // ---------- Artifacts ----------
        section(t, "artifacts", data, () => {
          if (data.artifactsDisabled) return mutedLabel(t("artifact.disabled"));
          const arts = Array.isArray(data.artifacts) ? data.artifacts : [];
          if (arts.length === 0) return mutedLabel(t("artifact.none"));
          return ui.col({ gap: 3 },
            arts.map((a) => ui.row({ gap: 8, align: "center", mb: 1 },
              [ui.text(a.title || a.id, { size: 11, color: "text-base", noWrap: true, truncate: true, grow: 1, minW: 0 }), ui.spacer({ grow: 1 }),
               ui.button({ text: "↗", size: "small", variant: "ghost", label: a.title || a.id, help: a.title || a.id, onPress: () => { void data.actions.openArtifact(a); } })]
            ))
          );
        }),
      ]
    )
  );
}

function bucketLabel(id, i18n) {
  let lang = "en";
  if (i18n && typeof i18n.Locale === "function") {
    try {
      const loc = i18n.Locale();
      lang = (loc && (loc.id || loc.tag)) || "en";
    } catch { lang = "en"; }
  }
  lang = String(lang).toLowerCase();
  const idx = lang.startsWith("ru") ? 1 : lang.startsWith("zh") ? 2 : 0;
  const names = {
    chat: ["Messages", "Сообщения", "消息"], reasoning: ["Reasoning", "Рассуждения", "推理"],
    files: ["Files", "Файлы", "文件"], shell: ["Shell", "Shell", "Shell"],
    agents: ["Agents", "Агенты", "智能体"], agents_global: ["Global instructions", "Глобальные инструкции", "全局说明"],
    agents_local: ["Local instructions", "Локальные инструкции", "本地说明"], skills: ["Skills", "Скиллы", "技能"],
    mcp: ["MCP", "MCP", "MCP"], compaction: ["Compaction summary", "Саммари компактизации", "压缩摘要"],
    media: ["Media", "Медиа", "媒体"], baseline: ["Baseline", "База", "基线"],
    codemode: ["Code mode", "Code mode", "代码模式"], notices: ["Notices", "Уведомления", "通知"],
    cm_catalog: ["Tool catalog", "Каталог инструментов", "工具目录"],
  };
  const pair = names[id];
  return pair ? pair[idx] : id;
}

function pct(used, total) { return total > 0 ? Math.round((used / total) * 100) : 0; }
// MCP rows show a colored dot like the preview mock: green/red status, name,
// faint status text at the right edge — instead of a filled pill.
function mcpDotColor(st) {
  if (st === "connected") return "#3fb68b";
  if (st === "pending" || st === "needs_auth") return "#d29922";
  if (st === "failed") return "#e5534b";
  return "#6b6a63";
}
function statusDot(color) { return ui.box({ w: 7, h: 7, radius: 4, fill: color }); }
function mcpStatusLabel(st, t) {
  const m = { connected: "sm.connected", pending: "sm.pending", disabled: "sm.disabled", failed: "sm.failed", needs_auth: "sm.needsAuth" };
  if (st && m[st]) return t(m[st]);
  return st || "?";
}
function subagentRow(t, s, data) {
  let statusText, dotColor;
  if (s.status === "waiting-permission") { statusText = t("sub.waiting"); dotColor = "#d29922"; }
  else if (subActive(s)) { statusText = t("sub.running"); dotColor = "#d29922"; }
  else if (s.outcome === "failed" || s.status === "error") { statusText = t("sub.failed"); dotColor = "#e5534b"; }
  else if (s.outcome === "interrupted") { statusText = t("sub.interrupted"); dotColor = "#d29922"; }
  else if (s.outcome === "succeeded") { statusText = t("sub.succeeded"); dotColor = "#3fb68b"; }
  else { statusText = t("sub.idle"); dotColor = "#6b6a63"; }
  // Colored dot only, like the preview mock; the whole row opens the
  // subagent session.
  return ui.row({ gap: 8, align: "center", mb: 1, cursor: "pointer", onPress: () => { data.actions.openSubagent(s); }, help: statusText },
    [statusDot(dotColor),
     ui.text(s.title || s.id, { size: 11, color: "text-base", noWrap: true, truncate: true, grow: 1, minW: 0 })]
  );
}

function renderSummary(raw, t) {
  const blocks = [];
  let seenHeading = false;
  for (const line of String(raw).replace(/\r\n?/g, "\n").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^[-*_]{3,}$/.test(trimmed)) { blocks.push(ui.divider({ my: 6 })); continue; }
    const hm = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (hm) {
      const depth = (hm[1] || "#").length;
      const isSub = depth >= 3;
      blocks.push(ui.text(hm[2] || trimmed, { size: isSub ? 10 : 12, weight: "semibold", color: isSub ? "text-weak" : "text-strong", mt: seenHeading ? 10 : 0, mb: 4, tracking: 0.5 }));
      seenHeading = true;
      continue;
    }
    const bm = trimmed.match(/^(\s*)[-*+•]\s+(.+)$/);
    if (bm) {
      blocks.push(ui.row({ gap: 6, mb: 3 }, [ui.text("•", { size: 9, color: "text-faint", shrink: false }), inlineMd(bm[2] || trimmed, t)]));
      continue;
    }
    blocks.push(ui.text(trimmed, { size: 11, color: "text-base", mb: 4, wrap: true }));
  }
  return blocks;
}
function inlineMd(part, t) {
  // grow:1 + minW:0 let the text shrink and wrap inside the bullet row
  // instead of overflowing the summary card horizontally.
  const base = { size: 11, color: "text-base", wrap: true, grow: 1, minW: 0 };
  // Markers must be closed; an unclosed ** or ` falls through to plain text.
  if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return ui.rich([{ text: part.slice(2, -2), bold: true }], { ...base, color: "text-strong" });
  if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return ui.rich([{ text: part.slice(1, -1), mono: true }], base);
  if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return ui.rich([{ text: part.slice(1, -1), italic: true }], base);
  // [text](url): the label renders as plain text — there is no press action
  // behind it, so it must not look interactive.
  if (part.startsWith("[")) { const m = part.match(/^\[([^\]]+)\]/); return ui.text((m ? m[1] : part), base); }
  return ui.text(part, base);
}

function openrouterBlock(t, data) {
  const info = data.orInfo;
  const err = data.orError;
  const nodes = [];
  if (!data.orKey && !info && !data.orAutoUsed) { nodes.push(mutedLabel(t("or.noKey"))); return ui.col({ gap: 4 }, [nodes[0], orKeyButtons(t, data)].filter(Boolean)); }
  if (err) { nodes.push(ui.text(err === "invalid" ? t("or.invalidKey") : err === "budget" ? t("or.budgetError") : t("or.networkError"), { size: 11, color: "#e5534b" })); return ui.col({ gap: 4 }, [nodes[0], orKeyButtons(t, data)].filter(Boolean)); }
  if (info) {
    const free = info.free_model_daily_requests;
    // usage_daily is today's spend; info.usage is the all-time total and must
    // not be shown under the "spent today" label.
    const spentTotal = info.usage_daily || 0;
    if (free && !(info.usage_daily || 0)) {
      nodes.push(ui.text(t("or.freeToday", { used: free.used, limit: free.limit, percent: free.limit > 0 ? Math.round((free.used / free.limit) * 100) : 0 }), { size: 11, color: "text-base" }));
      nodes.push(ui.frame({ h: 6, radius: 3, fill: "surface-2", mb: 4, clip: true }, [ui.box({ h: 6, radius: 3, w: Math.min(100, Math.round((free.used / Math.max(1, free.limit)) * 100)) + "%", fill: loadColor(Math.min(100, Math.round((free.used / Math.max(1, free.limit)) * 100))) })]));
    } else {
      nodes.push(ui.text(t("or.spentToday", { amount: "$" + spentTotal.toFixed(2) }), { size: 11, color: "text-base" }));
      if (info.effective_budget) nodes.push(ui.text(t("or.limitLeft", { left: "$" + info.effective_budget.remaining_usd.toFixed(2) }), { size: 11, color: "text-base" }));
    }
    return ui.col({ gap: 4 }, nodes.concat([orKeyButtons(t, data)]).filter(Boolean));
  }
  nodes.push(ui.text("…", { size: 11, color: "text-faint" }));
  return ui.col({ gap: 4 }, nodes.concat([orKeyButtons(t, data)]).filter(Boolean));
}
function orKeyButtons(t, data) {
  // The "set key" action moved to the key icon on the provider chips row;
  // here we only keep the auto-key note and the change/clear pair when a key exists.
  const nodes = [];
  if (data.orAutoUsed && !data.orKey) nodes.push(mutedLabel(t("or.autoKey")));
  if (data.orKey) {
    nodes.push(ui.row({ gap: 6, mt: 6 },
      [ui.button({ text: t("or.changeKey"), size: "small", variant: "outline", onPress: () => { void data.setters.setOpenRouterKey(); } }),
       ui.button({ text: t("or.clearKey"), size: "small", variant: "outline", onPress: () => { data.setters.clearOpenRouterKey(); } })]
    ));
  }
  return nodes.length ? ui.col({ gap: 2 }, nodes) : null;
}

function goLimitRow(t, key, x) {
  // x: { percent, limited, resetsAt } from the server's usage/limits payload;
  // each limit gets a mini-bar and turns red when the server says "limited".
  const p = x && typeof x.percent === "number" ? x.percent : null;
  const limited = !!(x && x.limited);
  return statRow(t(key),
    ui.text(p === null ? "—" : p + "%", { size: 11, color: limited ? "#e5534b" : "text-base", tabular: true }),
    () => (p === null ? 0 : p));
}
function goBlock(t, data) {
  const go = data.goInfo;
  const nodes = [];
  // Local today-count comes first and is independent of Go limits (like the preview mock).
  if (data.localToday !== undefined) {
    nodes.push(statRow(t("usage.localToday"), ui.text(String(data.localToday), { size: 11, color: "text-base", tabular: true })));
  } else if (data.localFailed) {
    nodes.push(ui.text(t("usage.networkError"), { size: 11, color: "#e5534b" }));
  } else {
    nodes.push(ui.text("…", { size: 11, color: "text-faint" }));
  }
  if (go) {
    const g = go.go || {};
    const ws = go.workspace || {};
    nodes.push(goLimitRow(t, "usage.goRolling", g.rolling));
    nodes.push(goLimitRow(t, "usage.goWeekly", g.weekly));
    nodes.push(goLimitRow(t, "usage.goMonthly", g.monthly));
    if (g.rolling && g.rolling.resetsAt) nodes.push(mutedLabel(t("usage.resets", { time: fmtWhen(g.rolling.resetsAt, data.localTzOffsetMin) })));
    if (go.budgets && go.budgets.length) {
      nodes.push(ui.text(t("usage.budget"), { size: 11, weight: "semibold", color: "text-weak", mt: 6 }));
      nodes.push(...go.budgets.map((b) => ui.text(b.spent + " / " + b.limit + " · " + fmtWhen(b.resetsAt, data.localTzOffsetMin), { size: 11, color: "text-base" })));
    }
    if (ws.usageURL) nodes.push(ui.row({ mb: 2, cursor: "pointer", help: ws.usageURL, onPress: () => { data.actions.openExternal(ws.usageURL); } },
      [ui.text(t("usage.console"), { size: 10, color: "text-weak" })]));
  } else {
    nodes.push(mutedLabel(t("usage.noGo")));
  }
  return ui.col({ gap: 4 }, nodes);
}

function zenBlock(t, data) {
  const info = data.zenInfo;
  const err = data.zenError;
  const nodes = [];
  if (!data.zenKey && !info && !data.zenAutoUsed) { nodes.push(mutedLabel(t("zen.noKey"))); return ui.col({ gap: 4 }, nodes); }
  if (err) { nodes.push(ui.text(err === "invalid" ? t("usage.invalidKey") : t("usage.networkError"), { size: 11, color: "#e5534b" })); return ui.col({ gap: 4 }, nodes); }
  if (info) { nodes.push(ui.text(t("zen.todayRequests", { count: info.requests }), { size: 11, color: "text-base" })); nodes.push(ui.text("$" + info.cost.toFixed(2), { size: 11, color: "text-base" })); }
  return ui.col({ gap: 4 }, nodes);
}

module.exports = { panel };