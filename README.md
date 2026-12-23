# OpenCode Qoder Panel

A [Qoder](https://qoder.com/)-style overview side panel for **OpenCode Desktop**,
implemented as a local GUI plugin. It packs the session state you usually have
to hunt for into one pinned tab in the side strip:

![Overview panel](docs/screenshot.png)

*Mockup with illustrative data. Shown in English — the default/fallback language.*

<details>
<summary>Chinese (Simplified) UI</summary>
<img src="docs/screenshot-zh.png" width="360" alt="Panel in Chinese">
</details>

- **Memory** — the latest compaction summary of the current session, rendered
  as readable text (headings, lists, inline code), fetched from the server so
  it survives restarts.
- **Context** — model, a usage bar up to the auto-compaction trigger, how much
  is left until compaction, the compaction count with a **Compact now**
  button next to it, and the top context buckets (files, compaction summary,
  tool catalog, chat, …). Below that, two compact columns computed from the
  last five completed steps of the routed session: prefill tok/s, generation
  tok/s and TTFT on the left; cache-hit %, reasoning-token share % and
  average step time on the right. In local-engine sessions the prefill,
  generation, TTFT and average-step cells switch to live engine values while
  a request runs (see limitations).
- **System** — a second two-column block under Context: CPU %, RAM % and disk
  read MB/s on the left; VRAM %, GPU % and disk write MB/s on the right. When a
  local engine (Basalt/Strata-shaped `/metrics`) answers, the block shows full
  hardware metrics including disk busy/latency, even if the current chat session
  uses a cloud model. When no local engine answers, it falls back to OS-level
  CPU/RAM/GPU sampling on Windows so the main machine load is still visible.
  Memory is shown as percent only; loads carry mini-bars coloured green/yellow/red at the
  70%/90% thresholds. The disk-read bar is a pain scale driven by the
  engine's `hardware.disk_pct` (busy %) and `hardware.disk_lat_ms`
  (average request latency, cooked from raw WMI counters on Windows and
  /proc/diskstats on Linux — the cooked % Disk Time and Avg. Disk
  sec/Transfer counters sit at 0 on NVMe): a fully busy disk with
  millisecond requests reads amber, and red is reserved for latency in
  the tens of milliseconds — the state where the whole system hangs on
  every click regardless of how modest the MB/s are. The row shows the
  latency next to MB/s once it passes 3 ms; without these fields it
  falls back to the rate scaled to 600 MB/s.
- **Limits** *(optional)* — toggle one or more providers to track at the top
  of the section (OpenRouter / OpenCode / Zen chips; selection persists, and
  every enabled provider is shown stacked in the same section):
  - *OpenRouter* — from `GET openrouter.ai/api/v1/key`, adaptively: free-tier
    users see today's free-request counter (`used / limit`, resets at UTC
    midnight) with a bar; once something was actually spent, money rows appear
    instead — spent today and the remaining key-limit/budget. The key is
    auto-detected from OpenCode's active OpenRouter credential when present
    (used only for the request header, never stored); a manual override key
    can be pasted instead (stored only in the plugin's local store).
  - *OpenCode (local + Go)* — Go/workspace limit meters and budgets from the
    server's `experimental.usage.limits` when present, plus an approximate
    local count of today's `opencode`-provider requests across recent
    sessions on this machine (free Zen models publish no fixed limit).
  - *OpenCode Zen (Console)* — today's request count and cost from the
    Console usage-export API (`oc_sk_` key with Usage › Read; auto-detected
    from OpenCode's `opencode` credential when present, or paste it manually).
- **Environment** — project, branch, location, change stats, plus quick
  actions: copy project path and open the project folder.
- **Subagents** — descendant sessions with live status; a session waiting on a
  permission request gets an amber "waiting for permission" badge. Active
  subagents are always listed first; finished ones are capped to the latest
  three (expandable) so the list stays short in long sessions, with a
  **Clear finished** button in the section header; cleared subagents stay
  cleared across tab switches and restarts.
- **Skills & MCP** — loaded skills and MCP servers with connection statuses.
- **Changed files** — uncommitted VCS changes with per-file `+`/`−` stats and
  a **Commit** button (asks for a message, confirms, then runs
  `git add -A; git commit` in the session shell).
- **Artifacts** — artifacts of the current session; clicking one opens it in
  OpenCode's built-in browser pane, and the Overview tab automatically comes
  back when the browser pane is collapsed.
- **Languages** — English (default fallback), Russian and Simplified
  Chinese. The panel follows the OpenCode interface language (the system
  language): Chinese or Russian when selected, English for everything else.

Section headings are clickable to collapse/expand a section; the collapsed
state persists across sessions and restarts. The panel also opens itself
once in a brand-new session (after your first message creates it).

### What it can and cannot do

Can:

- Track several usage providers at once (OpenRouter / OpenCode / Zen chips).
- Auto-detect OpenRouter and Zen keys from OpenCode's active credentials —
  keys are used only in the request header, never logged or stored by the
  auto-detection path. Manual override keys are stored only in the plugin's
  local store on your machine.
- Show OpenCode Go/workspace meters and budgets whenever the server returns
  them, and Zen Console daily totals when a suitable `oc_sk_` key is present.
- Show live prefill/decode speeds and system metrics for local engines: the
  plugin probes a loopback baseURL (Basalt/Strata-style `/metrics` JSON,
  llama.cpp-family `/slots`, or Prometheus text) and normalises whatever
  answers. It prefers the routed provider's local baseURL; when the routed
  session uses a cloud model it falls back to the last/local loopback engine
  (or `127.0.0.1:8080`) so hardware metrics remain visible.
- Keep the Subagents list bounded in long sessions (latest three finished,
  expandable, clearable).

Cannot (upstream limits, not panel bugs):

- Show an exact remaining quota for free OpenCode Zen models — those limits
  are unpublished and change with capacity; the local counter is approximate
  (this install, recent sessions, UTC day) and has no limit to compare to.
- Show OpenRouter per-minute remaining or the account balance with a regular
  key — the API returns the daily free counter and per-key spend/caps;
  balance needs a management key.
- Show Zen Console usage without an owner/admin `oc_sk_` key that has
  Usage › Read permission (members get 403 from that API).
- Appear on the draft/new-chat screen before the first message creates a
  session — panels only exist on mounted session screens.
- Track server-side usage for arbitrary other providers — only the three
  sources above are implemented.
- Show instantaneous speeds for providers whose server exposes no live
  metrics (e.g. LM Studio, Ollama) — step tokens are only final at
  completion, so those numbers are averages over completed steps. Even with
  a live source, cache-hit and reasoning share stay completed-step averages
  (the live metrics objects have no live split for them).

The tab is `pinned`, so it stays in the side strip across sessions and
restarts. UI strings follow the app locale — English (fallback), Russian and
Simplified Chinese dictionaries are included; any other system language
falls back to English.

> The OpenCode GUI plugin API (`@opencode/plugin/gui`) is experimental, so
> this panel may need small adjustments when OpenCode updates.

## Requirements

- OpenCode Desktop 2.6.0+ (Psychoscript GUI plugin API). No Node.js build step — the plugin loads `gui/*.js` directly.

## Installation

1. Clone this repository somewhere permanent, e.g.:

   ```sh
   git clone https://github.com/kindyakov-bit/opencode-qoder-panel.git
   ```

2. Register the plugin in your global OpenCode config
   (`~/.config/opencode/opencode.json`, on Windows
   `%USERPROFILE%\.config\opencode\opencode.json`) by adding the folder to the
   `plugins` array:

   ```jsonc
   {
     "plugins": [
       "file:///absolute/path/to/opencode-qoder-panel"
     ]
   }
   ```

3. Restart OpenCode Desktop (or use Settings › Extensions › Plugins › Reload),
   then open the panel with `/qoderpanel`, from the command palette, or via
   side strip **+ → Overview**. The tab is pinned and persists across sessions.

## Development

The shipped plugin is plain CommonJS in [`gui/`](gui) — no build step. Edit the
files and check syntax before pushing:

```sh
node --check gui/*.js
```

- `gui/init.js` — entry point: command and panel registration, polling wiring.
- `gui/tab.js` — all layout and rendering.
- `gui/data.js` — data layer: OpenCode server API, Basalt-style `/metrics`, usage providers.
- `gui/en.js` — offline fallback catalog; keep it in sync with `locales/en.json`.

`locales/*.json` (en/ru/zh) are loaded by the host from the plugin root — all
four catalogs must carry the same keys and the same `{{placeholders}}`. After
editing plugin code, fully quit OpenCode Desktop from the system tray and start
it again: closing the window alone keeps the old UI.

[`src/gui.tsx`](src/gui.tsx) is the original Solid/TSX design reference and is
not shipped; the vite/solid devDependencies exist only so that reference still
typechecks (`npx tsc --noEmit`).

## License

MIT — see [LICENSE](LICENSE).
