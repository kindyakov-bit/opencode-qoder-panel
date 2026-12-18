import { Plugin, Panel, Command, MenuItem, Store, Ipc } from "@opencode/plugin/gui"
import { Schema } from "effect"
import type {
  Command as CommandShape,
  MenuItem as MenuItemShape,
  MountedSession,
  PanelTab,
  SessionScreen,
} from "@opencode/plugin/gui"
import type {
  ArtifactInfo,
  McpServer,
  SessionContextUsageInfo,
  SessionInfo,
  SessionMessageCompactionCompleted,
  UsageLimitsInfo,
  UsageLimitsMeter,
  VcsFileStatus,
} from "@opencode/client/promise"
import { createEffect, createMemo, createSignal, For, Show, onCleanup, on } from "solid-js"
import { Browser } from "@opencode/plugin/gui/browser"

const messages = {
  en: {
    "panel.title": "Overview",
    "command.toggle": "Toggle overview panel",
    "command.group": "View",
    "menu.open": "Overview",
    "env.title": "Environment",
    "env.project": "Project",
    "env.branch": "Branch",
    "env.location": "Location",
    "env.local": "Local",
    "env.worktree": "Worktree",
    "env.changes": "Changes",
    "env.noChanges": "No changes",
    "env.refresh": "Refresh",
    "panel.refreshAll": "↻ Refresh all",
    "panel.refreshAllHint": "Refresh changed files, context, limits, artifacts and permissions",
    "sub.title": "Subagents",
    "sub.clearDone": "Clear finished",
    "sub.more": "Show {{count}} more finished",
    "sub.less": "Show less",
    "sub.none": "No subagents yet",
    "sub.running": "running",
    "sub.succeeded": "done",
    "sub.failed": "failed",
    "sub.interrupted": "interrupted",
    "sub.idle": "idle",
    "bg.shell": "shell",
    "art.title": "Changed files",
    "art.none": "No changed files",
    "art.more": "Show {{count}} more",
    "art.less": "Show less",
    "art.edited": "Edited {{count}} files",
    "sm.title": "Skills & MCP",
    "sm.skills": "Skills",
    "sm.mcp": "MCP servers",
    "sm.none": "Nothing loaded",
    "sm.more": "+{{count}} more",
    "sm.connected": "connected",
    "sm.pending": "pending",
    "sm.disabled": "disabled",
    "sm.failed": "failed",
    "sm.needsAuth": "needs sign-in",
    "artifact.title": "Artifacts",
    "artifact.none": "No artifacts yet",
    "artifact.disabled": "Artifacts disabled in config",
    "mem.title": "Memory",
    "mem.none": "No compaction summary yet",
    "mem.running": "Compaction running…",
    "mem.updated": "Updated {{time}}",
    "mem.auto": "auto",
    "mem.manual": "manual",
    "commit.button": "Commit",
    "commit.running": "Committing…",
    "commit.title": "Commit changes",
    "commit.placeholder": "e.g. fix: panel memory rendering",
    "commit.description": "{{count}} changed files will be committed",
    "commit.done": "Committed",
    "commit.failed": "Commit may have failed",
    "commit.failedDesc": "Changes are still in the tree — check the shell entry in Subagents",
    "context.title": "Context",
    "context.compactions": "Compactions: {{count}}",
    "context.compactNow": "Compact now",
    "context.compacting": "Compacting…",
    "context.compactFailed": "Compaction could not be started",
    "speed.prefill": "Prefill",
    "speed.generation": "Generation",
    "speed.ttft": "TTFT",
    "speed.cache": "Cache",
    "speed.reasoning": "Reasoning",
    "speed.avgStep": "Avg step",
    "speed.diskRead": "Disk read",
    "speed.diskWrite": "Disk write",
    "sys.title": "System",
    "sys.cpu": "CPU",
    "sys.ram": "RAM",
    "sys.vram": "VRAM",
    "sys.gpu": "GPU",
    "context.left": "{{used}} / {{limit}} · {{percent}}% left until compaction",
    "context.noTrigger": "{{used}} / {{limit}} tokens",
    "sub.waiting": "waiting for permission",
    "sub.thisSession": "This session",
    "env.copyPath": "Copy path",
    "env.openFolder": "Open folder",
    "env.copied": "Path copied",
    "env.folderFallback": "Folder could not be opened — path copied instead",
    "or.title": "OpenRouter",
    "or.freeToday": "Free requests today",
    "or.spentToday": "Spent today",
    "or.limitLeft": "Key limit left",
    "or.noKey": "OpenRouter key not set",
    "or.setKey": "Set key",
    "or.changeKey": "Change key",
    "or.clearKey": "Remove key",
    "or.keyTitle": "OpenRouter API key",
    "or.keyPlaceholder": "sk-or-v1-…",
    "or.invalidKey": "Key rejected by OpenRouter (401)",
    "or.networkError": "Could not reach OpenRouter",
    "or.autoKey": "Key auto-detected from OpenCode",
    "usage.title": "Limits",
    "usage.chooseProvider": "Provider",
    "usage.pOpenCode": "OpenCode (local + Go)",
    "usage.pZen": "OpenCode Zen (Console)",
    "usage.goRolling": "Rolling · 5h",
    "usage.goWeekly": "Weekly",
    "usage.goMonthly": "Monthly",
    "usage.resets": "resets {{time}}",
    "usage.localToday": "Requests today (local)",
    "usage.noGo": "No Go/workspace limits",
    "usage.budget": "Budget",
    "usage.invalidKey": "Key rejected (401)",
    "usage.networkError": "Could not reach the service",
    "zen.todayRequests": "Requests today (Zen)",
    "zen.noKey": "Zen Console key not set",
    "zen.keyTitle": "OpenCode Zen Console key",
    "zen.keyPlaceholder": "oc_sk_…",
  },
  ru: {
    "panel.title": "Обзор",
    "command.toggle": "Переключить панель обзора",
    "command.group": "Вид",
    "menu.open": "Обзор",
    "env.title": "Окружение",
    "env.project": "Проект",
    "env.branch": "Ветка",
    "env.location": "Расположение",
    "env.local": "Local",
    "env.worktree": "Worktree",
    "env.changes": "Изменения",
    "env.noChanges": "Нет изменений",
    "env.refresh": "Обновить",
    "panel.refreshAll": "↻ Обновить всё",
    "panel.refreshAllHint": "Обновить изменённые файлы, контекст, лимиты, артефакты и разрешения",
    "sub.title": "Субагенты",
    "sub.clearDone": "Очистить завершённых",
    "sub.more": "Показать ещё {{count}} завершённых",
    "sub.less": "Свернуть",
    "sub.none": "Субагентов ещё не было",
    "sub.running": "работает",
    "sub.succeeded": "готово",
    "sub.failed": "ошибка",
    "sub.interrupted": "прервано",
    "sub.idle": "простаивает",
    "bg.shell": "shell",
    "art.title": "Изменённые файлы",
    "art.none": "Изменённых файлов нет",
    "art.more": "Показать ещё {{count}}",
    "art.less": "Свернуть",
    "art.edited": "Изменено файлов: {{count}}",
    "sm.title": "Skills & MCP",
    "sm.skills": "Скиллы",
    "sm.mcp": "MCP-серверы",
    "sm.none": "Ничего не загружено",
    "sm.more": "+{{count}} ещё",
    "sm.connected": "подключён",
    "sm.pending": "загрузка",
    "sm.disabled": "отключён",
    "sm.failed": "ошибка",
    "sm.needsAuth": "нужен вход",
    "artifact.title": "Артефакты",
    "artifact.none": "Артефактов ещё нет",
    "artifact.disabled": "Артефакты отключены в конфиге",
    "mem.title": "Память",
    "mem.none": "Саммари компактизации ещё нет",
    "mem.running": "Идёт компакция…",
    "mem.updated": "Обновлено {{time}}",
    "mem.auto": "авто",
    "mem.manual": "вручную",
    "commit.button": "Коммит",
    "commit.running": "Коммитим…",
    "commit.title": "Коммит изменений",
    "commit.placeholder": "например: fix: рендер памяти в панели",
    "commit.description": "Будет закоммичено файлов: {{count}}",
    "commit.done": "Закоммичено",
    "commit.failed": "Коммит мог не пройти",
    "commit.failedDesc": "Изменения всё ещё в дереве — смотри shell-запись в «Субагентах»",
    "context.title": "Контекст",
    "context.compactions": "Компакций: {{count}}",
    "context.compactNow": "Компактизировать",
    "context.compacting": "Компакция…",
    "context.compactFailed": "Не удалось запустить компакцию",
    "speed.prefill": "Префилл",
    "speed.generation": "Генерация",
    "speed.ttft": "TTFT",
    "speed.cache": "Кэш",
    "speed.reasoning": "Reasoning",
    "speed.avgStep": "Ср. шаг",
    "speed.diskRead": "Чтение диска",
    "speed.diskWrite": "Запись диска",
    "sys.title": "Система",
    "sys.cpu": "CPU",
    "sys.ram": "RAM",
    "sys.vram": "VRAM",
    "sys.gpu": "GPU",
    "context.left": "{{used}} / {{limit}} · до компактизации осталось {{percent}}%",
    "context.noTrigger": "{{used}} / {{limit}} токенов",
    "sub.waiting": "ждёт разрешения",
    "sub.thisSession": "Эта сессия",
    "env.copyPath": "Копировать путь",
    "env.openFolder": "Открыть папку",
    "env.copied": "Путь скопирован",
    "env.folderFallback": "Папка не открылась — путь скопирован",
    "or.title": "OpenRouter",
    "or.freeToday": "Free-запросы сегодня",
    "or.spentToday": "Потрачено сегодня",
    "or.limitLeft": "Остаток по лимиту ключа",
    "or.noKey": "Ключ OpenRouter не задан",
    "or.setKey": "Указать ключ",
    "or.changeKey": "Сменить ключ",
    "or.clearKey": "Убрать ключ",
    "or.keyTitle": "Ключ OpenRouter API",
    "or.keyPlaceholder": "sk-or-v1-…",
    "or.invalidKey": "OpenRouter отклонил ключ (401)",
    "or.networkError": "Не удалось достучаться до OpenRouter",
    "or.autoKey": "Ключ подхвачен из OpenCode автоматически",
    "usage.title": "Лимиты",
    "usage.chooseProvider": "Провайдер",
    "usage.pOpenCode": "OpenCode (локально + Go)",
    "usage.pZen": "OpenCode Zen (Console)",
    "usage.goRolling": "Скользящее · 5 ч",
    "usage.goWeekly": "Недельное",
    "usage.goMonthly": "Месячное",
    "usage.resets": "сброс {{time}}",
    "usage.localToday": "Запросы сегодня (локально)",
    "usage.noGo": "Нет лимитов Go/воркспейса",
    "usage.budget": "Бюджет",
    "usage.invalidKey": "Ключ отклонён (401)",
    "usage.networkError": "Не удалось достучаться до сервиса",
    "zen.todayRequests": "Запросы сегодня (Zen)",
    "zen.noKey": "Ключ Zen Console не задан",
    "zen.keyTitle": "Ключ OpenCode Zen Console",
    "zen.keyPlaceholder": "oc_sk_…",
  },
  zh: {
    "panel.title": "概览",
    "command.toggle": "切换概览面板",
    "command.group": "查看",
    "menu.open": "概览",
    "env.title": "环境",
    "env.project": "项目",
    "env.branch": "分支",
    "env.location": "位置",
    "env.local": "本地",
    "env.worktree": "工作树",
    "env.changes": "更改",
    "env.noChanges": "无更改",
    "env.refresh": "刷新",
    "panel.refreshAll": "↻ 全部刷新",
    "panel.refreshAllHint": "刷新更改的文件、上下文、限额、工件和权限",
    "sub.title": "子代理",
    "sub.clearDone": "清除已完成",
    "sub.more": "显示另外 {{count}} 个已完成",
    "sub.less": "收起",
    "sub.none": "暂无子代理",
    "sub.running": "运行中",
    "sub.succeeded": "已完成",
    "sub.failed": "失败",
    "sub.interrupted": "已中断",
    "sub.idle": "空闲",
    "bg.shell": "shell",
    "art.title": "已更改的文件",
    "art.none": "没有已更改的文件",
    "art.more": "再显示 {{count}} 个",
    "art.less": "收起",
    "art.edited": "已更改 {{count}} 个文件",
    "sm.title": "Skills & MCP",
    "sm.skills": "技能",
    "sm.mcp": "MCP 服务器",
    "sm.none": "未加载任何内容",
    "sm.more": "+{{count}} 更多",
    "sm.connected": "已连接",
    "sm.pending": "加载中",
    "sm.disabled": "已禁用",
    "sm.failed": "失败",
    "sm.needsAuth": "需要登录",
    "artifact.title": "工件",
    "artifact.none": "暂无工件",
    "artifact.disabled": "配置中已禁用工件",
    "mem.title": "记忆",
    "mem.none": "尚无压缩摘要",
    "mem.running": "正在压缩…",
    "mem.updated": "已更新 {{time}}",
    "mem.auto": "自动",
    "mem.manual": "手动",
    "commit.button": "提交",
    "commit.running": "提交中…",
    "commit.title": "提交更改",
    "commit.placeholder": "例如：fix: 修复面板记忆渲染",
    "commit.description": "将提交 {{count}} 个已更改文件",
    "commit.done": "已提交",
    "commit.failed": "提交可能失败",
    "commit.failedDesc": "更改仍在工作树中——查看「子代理」中的 shell 记录",
    "context.title": "上下文",
    "context.compactions": "压缩：{{count}} 次",
    "context.compactNow": "立即压缩",
    "context.compacting": "压缩中…",
    "context.compactFailed": "无法启动压缩",
    "speed.prefill": "预填充",
    "speed.generation": "生成",
    "speed.ttft": "TTFT",
    "speed.cache": "缓存",
    "speed.reasoning": "推理",
    "speed.avgStep": "平均步骤",
    "speed.diskRead": "磁盘读取",
    "speed.diskWrite": "磁盘写入",
    "sys.title": "系统",
    "sys.cpu": "CPU",
    "sys.ram": "RAM",
    "sys.vram": "VRAM",
    "sys.gpu": "GPU",
    "context.left": "{{used}} / {{limit}} · 距压缩还剩 {{percent}}%",
    "context.noTrigger": "{{used}} / {{limit}} tokens",
    "sub.waiting": "等待授权",
    "sub.thisSession": "当前会话",
    "env.copyPath": "复制路径",
    "env.openFolder": "打开文件夹",
    "env.copied": "路径已复制",
    "env.folderFallback": "无法打开文件夹——已复制路径",
    "or.title": "OpenRouter",
    "or.freeToday": "今日免费请求",
    "or.spentToday": "今日已花费",
    "or.limitLeft": "密钥额度剩余",
    "or.noKey": "未设置 OpenRouter 密钥",
    "or.setKey": "设置密钥",
    "or.changeKey": "更换密钥",
    "or.clearKey": "删除密钥",
    "or.keyTitle": "OpenRouter API 密钥",
    "or.keyPlaceholder": "sk-or-v1-…",
    "or.invalidKey": "OpenRouter 拒绝了该密钥 (401)",
    "or.networkError": "无法连接到 OpenRouter",
    "or.autoKey": "密钥已从 OpenCode 自动检测",
    "usage.title": "限额",
    "usage.chooseProvider": "提供商",
    "usage.pOpenCode": "OpenCode（本地 + Go）",
    "usage.pZen": "OpenCode Zen (Console)",
    "usage.goRolling": "滚动 · 5 小时",
    "usage.goWeekly": "每周",
    "usage.goMonthly": "每月",
    "usage.resets": "重置于 {{time}}",
    "usage.localToday": "今日请求（本地）",
    "usage.noGo": "无 Go/工作区限额",
    "usage.budget": "预算",
    "usage.invalidKey": "密钥被拒绝 (401)",
    "usage.networkError": "无法连接到服务",
    "zen.todayRequests": "今日请求 (Zen)",
    "zen.noKey": "未设置 Zen Console 密钥",
    "zen.keyTitle": "OpenCode Zen Console 密钥",
    "zen.keyPlaceholder": "oc_sk_…",
  },
} as const

const OpenRouterPrefs = Schema.Struct({ key: Schema.String })

// Which providers' usage the panel shows, as a comma-separated list in
// `provider` (a single id from older versions parses as a one-item list).
const UsagePrefs = Schema.Struct({ provider: Schema.String })

// Finished subagent session ids the user cleared; persisted so they do not
// reappear when switching away from and back to a session.
const DismissedSubsPrefs = Schema.Struct({ ids: Schema.Array(Schema.String) })
const KNOWN_USAGE_PROVIDERS = ["openrouter", "opencode", "opencode-zen"] as const
type UsageProviderId = (typeof KNOWN_USAGE_PROVIDERS)[number]

// Window -> main bridge for Basalt's local /metrics endpoint: the window
// cannot fetch it directly (the server sends no CORS headers), so main
// fetches server-side and returns the parsed JSON.
const BasaltMetrics = Ipc.define({
  id: "opencode-qoder-panel.basalt",
  methods: {
    get: {
      input: Schema.Struct({ url: Schema.String }),
      output: Schema.Any,
    },
  },
})

// Which panel sections the user collapsed; persisted across restarts.
const SectionPrefs = Schema.Struct({
  memory: Schema.Boolean,
  context: Schema.Boolean,
  system: Schema.Boolean,
  openRouter: Schema.Boolean,
  environment: Schema.Boolean,
  subagents: Schema.Boolean,
  skillsMcp: Schema.Boolean,
  changedFiles: Schema.Boolean,
  artifacts: Schema.Boolean,
})
type SectionKey =
  | "memory"
  | "context"
  | "system"
  | "openRouter"
  | "environment"
  | "subagents"
  | "skillsMcp"
  | "changedFiles"
  | "artifacts"

// Subset of OpenRouter's GET /api/v1/key response that the panel shows.
type OpenRouterKeyData = {
  usage?: number
  usage_daily?: number
  limit?: number | null
  limit_remaining?: number | null
  is_free_tier?: boolean
  free_model_daily_requests?: { used: number; limit: number; remaining: number }
  effective_budget?: { limit_usd: number; remaining_usd: number; spend_usd: number } | null
}

export default Plugin.define({
  i18n: messages,
  stores: {
    openRouter: Store.global(OpenRouterPrefs, { key: "" }),
    zen: Store.global(OpenRouterPrefs, { key: "" }),
    usagePrefs: Store.global(UsagePrefs, { provider: "openrouter" }),
    dismissedSubs: Store.global(DismissedSubsPrefs, { ids: [] }),
    panelSections: Store.global(SectionPrefs, {
      memory: false,
      context: false,
      system: false,
      openRouter: false,
      environment: false,
      subagents: false,
      skillsMcp: false,
      changedFiles: false,
      artifacts: false,
    }),
  },
  setup(ctx) {
    // The built-in browser pane takes over the side region. When it goes away
    // (its tab is closed with the X, or the region is collapsed over it), the
    // host closes the whole region instead of falling back to our pinned tab;
    // the watcher at the end of setup brings Overview back in that case.
    let trackedKey: string | undefined
    let prevOpened = false
    let prevAttached = false
    const autoOpenedKeys = new Set<string>()

    const PanelView = (props: { session: () => MountedSession; screen: SessionScreen }) => {
      const [files, setFiles] = createSignal<readonly VcsFileStatus[]>([])
      const [loading, setLoading] = createSignal(false)
      const [expanded, setExpanded] = createSignal(false)
      const [showAllSubs, setShowAllSubs] = createSignal(false)
      const [artifacts, setArtifacts] = createSignal<readonly ArtifactInfo[]>([])
      const [artifactsDisabled, setArtifactsDisabled] = createSignal(false)
      const [committing, setCommitting] = createSignal(false)
      const [memoryCompleted, setMemoryCompleted] =
        createSignal<SessionMessageCompactionCompleted | undefined>(undefined)
      const [memoryRunning, setMemoryRunning] = createSignal(false)
      const [compacting, setCompacting] = createSignal(false)
      const [contextInfo, setContextInfo] = createSignal<SessionContextUsageInfo | undefined>(
        undefined,
      )
      const [speedInfo, setSpeedInfo] = createSignal<
        | {
            prefill: number
            gen: number
            ttft: number
            cacheHit: number
            reasoningShare: number
            avgStep: number
          }
        | undefined
      >(undefined)
      const [basaltLive, setBasaltLive] = createSignal<
        | {
            state: string
            phase: string | undefined
            tokS: number
            prefill: number
            generated: number
            elapsed: number
          }
        | undefined
      >(undefined)
      let localBaseCache: { provider: string; url: string } | undefined
      let basaltPolling = false
      let prevProm: { prompt: number; predicted: number; t: number } | undefined
      const [basaltSystem, setBasaltSystem] = createSignal<
        | {
            cpu: number
            ramUsed: number
            ramTotal: number
            gpuUtil: number
            vramUsed: number
            vramTotal: number
            temp: number
            power: number
            readMb: number
            writeMb: number
            diskPct: number
          }
        | undefined
      >(undefined)
      let prevWriteBytes: number | undefined
      let prevWriteTime = 0
      const [orInfo, setOrInfo] = createSignal<OpenRouterKeyData | undefined>(undefined)
      const [orError, setOrError] = createSignal<"invalid" | "network" | undefined>(undefined)
      const [orAutoUsed, setOrAutoUsed] = createSignal(false)
      let orLastFetch = 0
      const [goInfo, setGoInfo] = createSignal<UsageLimitsInfo | undefined>(undefined)
      const [localToday, setLocalToday] = createSignal<number | undefined>(undefined)
      const [localFailed, setLocalFailed] = createSignal(false)
      let localLastFetch = 0
      const [zenInfo, setZenInfo] = createSignal<{ requests: number; cost: number } | undefined>(
        undefined,
      )
      const [zenError, setZenError] = createSignal<"invalid" | "network" | undefined>(undefined)
      const [zenAutoUsed, setZenAutoUsed] = createSignal(false)
      let zenLastFetch = 0

      const dark = () => ctx.appearance.mode() === "dark"
      const ink = () => (dark() ? "#ece9e2" : "#1c1c1a")
      const muted = () => (dark() ? "#a39e93" : "#6b6f76")
      const faint = () => (dark() ? "#777268" : "#9aa0a6")
      const line = () => (dark() ? "rgba(236,233,226,0.12)" : "rgba(20,20,20,0.10)")
      const hoverBg = () => (dark() ? "rgba(236,233,226,0.06)" : "rgba(20,20,20,0.05)")

      const refreshStatus = async (initial = false) => {
        const session = props.session()
        if (initial) setLoading(true)
        try {
          const out = await session.server.client.vcs.status({
            location: { directory: session.directory },
          })
          const data = out.data ?? []
          const sig = (list: readonly VcsFileStatus[]) =>
            list.map((f) => `${f.file}|${f.status}|${f.additions}|${f.deletions}`).join("\n")
          if (sig(data) !== sig(files())) setFiles(data)
        } catch {
          // keep the last known list; the refresh button retries
        } finally {
          if (initial) setLoading(false)
        }
      }

      const refreshArtifacts = async () => {
        const session = props.session()
        try {
          const out = await session.server.client.experimental.artifacts.list({
            location: { directory: session.directory },
            sessionID: session.id,
          })
          const data = out.data ?? []
          const sig = (list: readonly ArtifactInfo[]) =>
            list
              .map((a) => `${a.id}|${a.title}|${a.url}|${a.time?.updated ?? a.time?.created ?? 0}`)
              .join("\n")
          if (sig(data) !== sig(artifacts())) setArtifacts(data)
          setArtifactsDisabled(false)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          if (message.includes("disabled")) setArtifactsDisabled(true)
        }
      }

      // The compaction summary lives in the server's message log; after a
      // restart the client store only holds the latest page of messages, so
      // querying the server by type is the reliable way to find it.
      const refreshMemory = async () => {
        const session = props.session()
        try {
          const out = await session.server.client.message.list({
            sessionID: session.id,
            type: "compaction",
            order: "desc",
            limit: 10,
          })
          let found: SessionMessageCompactionCompleted | undefined
          let running = false
          for (const message of out.data ?? []) {
            if (message.type !== "compaction") continue
            if (message.status === "running") running = true
            if (!found && message.status === "completed") found = message
          }
          setMemoryRunning(running)
          const prev = memoryCompleted()
          const unchanged =
            prev !== undefined &&
            found !== undefined &&
            prev.id === found.id &&
            prev.summary === found.summary &&
            prev.time.created === found.time.created
          if (!unchanged) setMemoryCompleted(found)
        } catch {
          // keep the last known summary; the periodic refresh retries
        }
      }

      const fmtTokens = (n: number) =>
        n >= 1_000_000
          ? `${(n / 1_000_000).toFixed(1)}M`
          : n >= 10_000
            ? `${Math.round(n / 1000)}k`
            : n >= 1000
              ? `${(n / 1000).toFixed(1)}k`
              : `${Math.round(n)}`

      const refreshContext = async () => {
        const session = props.session()
        try {
          const next = await session.server.client.experimental.session.contextUsage({
            sessionID: session.id,
          })
          const sig = (c: SessionContextUsageInfo) =>
            [
              c.window.measured,
              c.window.limit,
              c.window.compactionTrigger ?? "",
              c.compactionCount,
              c.window.model?.id ?? "",
              c.buckets.map((b) => `${b.id}:${b.tokens}`).join(","),
            ].join("|")
          const prev = contextInfo()
          if (!prev || sig(prev) !== sig(next)) setContextInfo(next)
        } catch {
          // keep the last known usage; the periodic refresh retries
        }
      }

      // Speeds from the last completed assistant steps of this session:
      // prefill = input tokens / time to first token, generation =
      // (output + reasoning tokens) / generation duration, TTFT = mean time
      // to first token. Weighted over up to 5 completed steps.
      const refreshSpeed = async () => {
        const session = props.session()
        try {
          const out = await session.server.client.message.list({
            sessionID: session.id,
            type: "assistant",
            order: "desc",
            limit: 20,
          })
          let prefillTokens = 0
          let prefillTime = 0
          let genTokens = 0
          let genTime = 0
          let ttftSum = 0
          let cacheReadSum = 0
          let cacheDenom = 0
          let reasoningSum = 0
          let stepDurSum = 0
          let steps = 0
          for (const m of out.data ?? []) {
            if (m.type !== "assistant" || !m.time.completed || !m.time.firstToken || !m.tokens)
              continue
            const ttft = (m.time.firstToken - m.time.created) / 1000
            const genDur = (m.time.completed - m.time.firstToken) / 1000
            if (ttft <= 0 || genDur <= 0) continue
            prefillTokens += m.tokens.input
            prefillTime += ttft
            ttftSum += ttft
            genTokens += m.tokens.output + m.tokens.reasoning
            genTime += genDur
            cacheReadSum += m.tokens.cache.read
            cacheDenom += m.tokens.input + m.tokens.cache.read
            reasoningSum += m.tokens.reasoning
            stepDurSum += (m.time.completed - m.time.created) / 1000
            steps++
            if (steps >= 5) break
          }
          if (steps === 0 || prefillTime <= 0 || genTime <= 0) return
          const next = {
            prefill: prefillTokens / prefillTime,
            gen: genTokens / genTime,
            ttft: ttftSum / steps,
            cacheHit: cacheDenom > 0 ? (cacheReadSum / cacheDenom) * 100 : -1,
            reasoningShare: genTokens > 0 ? (reasoningSum / genTokens) * 100 : 0,
            avgStep: stepDurSum / steps,
          }
          const sig = (s: typeof next) =>
            `${s.prefill.toFixed(1)}|${s.gen.toFixed(1)}|${s.ttft.toFixed(3)}|${s.cacheHit?.toFixed(1) ?? ""}|${s.reasoningShare.toFixed(1)}|${s.avgStep.toFixed(1)}`
          const prev = speedInfo()
          if (!prev || sig(prev) !== sig(next)) setSpeedInfo(next)
        } catch {
          // keep the last known speeds; the periodic refresh retries
        }
      }

      // Live local-engine speeds via the main-process bridge (the window
      // cannot fetch local servers due to missing CORS headers). Polled only
      // while the routed session's provider has a loopback baseURL, so cloud
      // sessions neither show nor poll it. The bridge probes /metrics (JSON
      // or Prometheus) and /slots; whatever answers is normalised below.
      const resolveLocalBase = async () => {
        const pid = contextInfo()?.window.model?.providerID
        if (!pid) return undefined
        if (localBaseCache?.provider === pid) return localBaseCache.url
        try {
          const out = await props.session().server.client.provider.list()
          const p = (out.data ?? []).find((x) => x.id === pid)
          const base = (p?.settings as Record<string, unknown> | undefined)?.baseURL
          if (typeof base === "string" && base.length > 0) {
            try {
              const u = new URL(base)
              if (["127.0.0.1", "localhost", "::1"].includes(u.hostname)) {
                localBaseCache = { provider: pid, url: base }
                return base
              }
            } catch {
              // not a usable local baseURL
            }
          }
        } catch {
          // provider list unavailable; treat as non-local
        }
        return undefined
      }

      const pollBasaltLive = async () => {
        if (basaltPolling) return
        const base = await resolveLocalBase()
        if (!base) {
          if (basaltLive()) setBasaltLive(undefined)
          if (basaltSystem()) setBasaltSystem(undefined)
          return
        }
        basaltPolling = true
        try {
          const payload = (await ctx.main(BasaltMetrics).get({ url: base })) as Record<
            string,
            any
          >
          const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0)
          const data = (payload?.kind === "json" ? payload.data : undefined) as
            | Record<string, unknown>
            | undefined
          if (payload?.kind !== "json" && basaltSystem()) setBasaltSystem(undefined)
          // Disk: system-wide read rate comes straight from the engine;
          // write rate is derived from Basalt's cumulative KV disk-write
          // counter (streamed bytes are a subset, not added separately),
          // EMA-smoothed because KV spills land in bursts.
          const hw = data?.hardware as Record<string, unknown> | undefined
          const conv = data?.conversation as Record<string, unknown> | undefined
          const readMb = num(hw?.disk_read_mb)
          let writeMb = basaltSystem()?.writeMb ?? 0
          const written = conv?.disk_written_bytes
          if (typeof written === "number") {
            const nowMs = Date.now()
            if (prevWriteBytes !== undefined) {
              const dt = (nowMs - prevWriteTime) / 1000
              if (dt > 0 && written >= prevWriteBytes) {
                const inst = (written - prevWriteBytes) / dt / 1048576
                writeMb = writeMb * 0.7 + inst * 0.3
              } else {
                writeMb = 0
              }
            }
            prevWriteBytes = written
            prevWriteTime = nowMs
          }
          if (hw && (typeof hw.ram_used === "number" || Array.isArray(hw.gpus))) {
            const gpu = (
              Array.isArray(hw.gpus) ? (hw.gpus[0] as Record<string, unknown>) : undefined
            )
            const sysNext = {
              cpu: num(hw.cpu),
              ramUsed: num(hw.ram_used),
              ramTotal: num(hw.ram_total),
              gpuUtil: num(gpu?.util),
              vramUsed: num(gpu?.mem_used),
              vramTotal: num(gpu?.mem_total),
              temp: num(gpu?.temp),
              power: num(gpu?.power),
              readMb,
              writeMb,
              diskPct: typeof payload.diskPct === "number" ? payload.diskPct : -1,
            }
            const sysSig = (s: typeof sysNext) =>
              `${Math.round(s.cpu)}|${Math.round(s.ramUsed / 1048576)}|${Math.round(s.gpuUtil)}|${Math.round(s.vramUsed / 1048576)}|${Math.round(s.temp)}|${Math.round(s.power)}|${Math.round(s.readMb)}|${Math.round(s.writeMb)}|${Math.round(s.diskPct)}`
            const prevSys = basaltSystem()
            if (!prevSys || sysSig(prevSys) !== sysSig(sysNext)) setBasaltSystem(sysNext)
          }
          let next:
            | {
                state: string
                phase: string | undefined
                tokS: number
                prefill: number
                generated: number
                elapsed: number
              }
            | undefined
          if (payload?.kind === "json") {
            const live = data?.live as Record<string, unknown> | undefined
            const state = typeof live?.state === "string" ? live.state : ""
            if (live && (state === "generating" || state === "reading")) {
              next = {
                state,
                phase: typeof live.phase === "string" ? live.phase : undefined,
                tokS: num(live.tok_s),
                prefill: num(live.prefill_tok_s_mean),
                generated: num(live.generated),
                elapsed: num(live.elapsed_s),
              }
            }
          } else if (payload?.kind === "slots") {
            const arr = (
              Array.isArray(payload.data) ? payload.data : (payload.data?.slots ?? [])
            ) as Record<string, any>[]
            const slot = arr.find((s) => s?.state === "processing" || s?.is_processing === true)
            if (slot) {
              const nt = slot.next_token as Record<string, any> | undefined
              const timings = slot.timings as Record<string, any> | undefined
              const tokS = num(
                nt?.tps ??
                  nt?.predicted_per_second ??
                  timings?.predicted_per_second ??
                  slot.predicted_per_second ??
                  slot.tps,
              )
              const genRaw = num(
                slot.n_predicted ??
                  slot.generated_tokens ??
                  Math.max(0, num(slot.n_past) - num(slot.n_prompt_tokens)),
              )
              if (tokS > 0 || genRaw > 0) {
                next = {
                  state: tokS > 0 ? "generating" : "reading",
                  phase: undefined,
                  tokS,
                  prefill: 0,
                  generated: genRaw,
                  elapsed: num(slot.elapsed_s ?? slot.processing_elapsed_s ?? slot.elapsed),
                }
              }
            }
          } else if (payload?.kind === "prometheus" && typeof payload.text === "string") {
            const vals = new Map<string, number>()
            for (const line of payload.text.split("\n")) {
              const mm = line.match(/^([a-zA-Z0-9_:]+)\s+(-?[\d.eE+-]+)\s*$/)
              if (mm?.[1]) vals.set(mm[1], Number(mm[2]))
            }
            const nowMs = Date.now()
            const promptC = vals.get("llamacpp:prompt_tokens_total")
            const predC =
              vals.get("llamacpp:tokens_predicted_total") ??
              vals.get("vllm:generation_tokens_total")
            let tokS = num(vals.get("strata:live_tok_s"))
            let prefill = num(vals.get("strata:live_prefill_tok_s_mean"))
            const generated = num(vals.get("strata:live_generated"))
            let state = ""
            if (promptC !== undefined || predC !== undefined) {
              if (prevProm) {
                const dt = (nowMs - prevProm.t) / 1000
                if (dt > 0) {
                  const dPrompt = promptC !== undefined ? promptC - prevProm.prompt : 0
                  const dPred = predC !== undefined ? predC - prevProm.predicted : 0
                  if (dPrompt > 0 && dPred <= 0) {
                    state = "reading"
                    if (!prefill) prefill = dPrompt / dt
                  } else if (dPred > 0) {
                    state = "generating"
                    if (!tokS) tokS = dPred / dt
                  }
                }
              }
              prevProm = {
                prompt: promptC ?? prevProm?.prompt ?? 0,
                predicted: predC ?? prevProm?.predicted ?? 0,
                t: nowMs,
              }
            }
            if (!state && tokS > 0) state = "generating"
            if (!state && prefill > 0) state = "reading"
            if (state) next = { state, phase: undefined, tokS, prefill, generated, elapsed: 0 }
          }
          if (next) {
            const sig = (s: typeof next) =>
              `${s.state}|${s.phase ?? ""}|${s.tokS.toFixed(1)}|${s.prefill.toFixed(1)}|${s.generated}|${s.elapsed.toFixed(1)}`
            const prev = basaltLive()
            if (!prev || sig(prev) !== sig(next)) setBasaltLive(next)
          } else if (basaltLive()) {
            setBasaltLive(undefined)
          }
        } catch {
          if (basaltLive()) setBasaltLive(undefined)
          if (basaltSystem()) setBasaltSystem(undefined)
        } finally {
          basaltPolling = false
        }
      }

      // OpenRouter usage comes from GET /api/v1/key with the user's own key,
      // stored only in this plugin's declared store on this machine. The
      // server never exposes provider credentials to panels. Display adapts:
      // the free-requests counter shows for free-tier usage, money rows only
      // once something was actually spent.
      const orKey = () => ctx.stores.openRouter.value.key.trim()

      const refreshOpenRouter = async (force = false) => {
        if (!force && Date.now() - orLastFetch < 55_000) return
        // Manual key wins; otherwise auto-detect the active OpenRouter
        // credential OpenCode already holds. The auto-detected key is used
        // only for the request header below — never stored or logged.
        let key = orKey()
        let auto = false
        if (!key) {
          try {
            const creds = await props.session().server.client.credential.list()
            const hit = creds.find((c) => c.integrationID === "openrouter" && c.active)
            if (hit && hit.value.type === "key") {
              key = hit.value.key.trim()
              auto = key.length > 0
            }
          } catch {
            // no credential store reachable; fall through to the empty state
          }
        }
        setOrAutoUsed(auto)
        if (!key) {
          orLastFetch = Date.now()
          setOrInfo(undefined)
          setOrError(undefined)
          return
        }
        orLastFetch = Date.now()
        try {
          const res = await fetch("https://openrouter.ai/api/v1/key", {
            headers: { Authorization: `Bearer ${key}` },
          })
          if (res.status === 401) {
            setOrError("invalid")
            return
          }
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          const body = (await res.json()) as { data?: OpenRouterKeyData }
          const sig = (d: OpenRouterKeyData) =>
            [
              d.free_model_daily_requests?.used ?? "",
              d.free_model_daily_requests?.limit ?? "",
              d.usage_daily ?? "",
              d.usage ?? "",
              d.limit_remaining ?? "",
              d.effective_budget?.remaining_usd ?? "",
            ].join("|")
          const prevOr = orInfo()
          if (!prevOr || !body.data || sig(prevOr) !== sig(body.data)) setOrInfo(body.data)
          setOrError(undefined)
        } catch {
          setOrError("network")
        }
      }

      const setOpenRouterKey = async () => {
        const key = await ctx.dialogs.prompt({
          title: ctx.t("or.keyTitle"),
          placeholder: ctx.t("or.keyPlaceholder"),
          secret: true,
          value: orKey(),
          submit: ctx.t("or.setKey"),
        })
        if (key === undefined) return
        ctx.stores.openRouter.set({ key: key.trim() })
        orLastFetch = 0
        void refreshOpenRouter(true)
      }

      const clearOpenRouterKey = () => {
        ctx.stores.openRouter.set({ key: "" })
        setOrInfo(undefined)
        setOrError(undefined)
        setOrAutoUsed(false)
        orLastFetch = 0
        void refreshOpenRouter(true)
      }

      const selectedProviders = (): UsageProviderId[] => {
        const parsed = ctx.stores.usagePrefs.value.provider
          .split(",")
          .map((s) => s.trim())
          .filter((s): s is UsageProviderId =>
            (KNOWN_USAGE_PROVIDERS as readonly string[]).includes(s),
          )
        const uniq = [...new Set(parsed)]
        return uniq.length > 0 ? uniq : ["openrouter"]
      }
      const providerSelected = (id: UsageProviderId) => selectedProviders().includes(id)
      const providerLabel = (id: UsageProviderId) =>
        id === "opencode" ? "OpenCode" : id === "opencode-zen" ? "Zen" : "OpenRouter"

      const refreshGo = async () => {
        const session = props.session()
        try {
          const out = await session.server.client.experimental.usage.limits({
            location: { directory: session.directory },
          })
          const next = out.data ?? undefined
          const sig = (d: UsageLimitsInfo) =>
            [
              d.go?.rolling.percent ?? "",
              d.go?.weekly.percent ?? "",
              d.go?.monthly.percent ?? "",
              d.go?.rolling.resetsAt ?? "",
              d.budgets.map((b) => `${b.spent}/${b.limit}/${b.resetsAt}`).join(","),
            ].join("|")
          const prev = goInfo()
          if (!prev || !next || sig(prev) !== sig(next)) setGoInfo(next)
        } catch {
          // keep the last known limits; the periodic refresh retries
        }
      }

      // Approximate local count: assistant messages made today (UTC) through
      // this install with the opencode provider, across recently active
      // sessions. No server-side limit exists for free Zen models.
      const refreshLocalToday = async (force = false) => {
        if (!force && Date.now() - localLastFetch < 55_000) return
        localLastFetch = Date.now()
        const session = props.session()
        const dayStart = Date.UTC(
          new Date().getUTCFullYear(),
          new Date().getUTCMonth(),
          new Date().getUTCDate(),
        )
        try {
          const out = await session.server.client.session.list()
          const candidates = (out.data ?? [])
            .filter((s) => (s.time?.updated ?? 0) >= dayStart)
            .sort((a, b) => (b.time?.updated ?? 0) - (a.time?.updated ?? 0))
            .slice(0, 24)
          let count = 0
          for (const s of candidates) {
            // The server caps limit at 200; page older messages via the
            // cursor (order only on the first page), deduping the overlap
            // the cursor returns, until we leave today.
            const seen = new Set<string>()
            let cursor: string | undefined
            for (let page = 0; page < 8; page++) {
              const msgs = await session.server.client.message.list({
                sessionID: s.id,
                type: "assistant",
                limit: 200,
                ...(page === 0 ? { order: "desc" as const } : {}),
                ...(cursor ? { cursor } : {}),
              })
              const data = msgs.data ?? []
              if (data.length === 0) break
              for (const m of data) {
                if (m.type !== "assistant" || seen.has(m.id)) continue
                seen.add(m.id)
                if (m.time.created >= dayStart && m.model.providerID === "opencode") count++
              }
              const last = data[data.length - 1]
              if (!last || last.time.created < dayStart) break
              cursor = msgs.cursor?.next ?? undefined
              if (!cursor) break
            }
          }
          setLocalToday(count)
          setLocalFailed(false)
        } catch {
          setLocalFailed(true)
        }
      }

      const zenKey = () => ctx.stores.zen.value.key.trim()

      const refreshZen = async (force = false) => {
        if (!force && Date.now() - zenLastFetch < 55_000) return
        zenLastFetch = Date.now()
        let key = zenKey()
        let auto = false
        if (!key) {
          try {
            const creds = await props.session().server.client.credential.list()
            const hit = creds.find((c) => c.integrationID === "opencode" && c.active)
            if (hit && hit.value.type === "key") {
              key = hit.value.key.trim()
              auto = key.length > 0
            }
          } catch {
            // fall through to the not-set state
          }
        }
        setZenAutoUsed(auto)
        if (!key) {
          setZenInfo(undefined)
          setZenError(undefined)
          return
        }
        try {
          const res = await fetch(
            "https://opencode.ai/console/api/v2/usage/export?range=7d",
            { headers: { Authorization: `Bearer ${key}` } },
          )
          if (res.status === 401 || res.status === 403) {
            setZenError("invalid")
            return
          }
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          const text = await res.text()
          const lines = text.split(/\r?\n/).filter((l) => l.length > 0)
          const header = (lines[0] ?? "").split(",")
          const iDay = header.indexOf("day")
          const iProvider = header.indexOf("provider")
          const iRequests = header.indexOf("requests")
          const iCost = header.indexOf("cost_usd")
          const today = new Date().toISOString().slice(0, 10)
          let requests = 0
          let cost = 0
          for (const line of lines.slice(1)) {
            const parts = line.split(",")
            if (iDay < 0 || parts[iDay] !== today) continue
            if (iProvider >= 0 && parts[iProvider] !== "opencode") continue
            requests += Number(parts[iRequests] ?? 0) || 0
            cost += Number(parts[iCost] ?? 0) || 0
          }
          const prev = zenInfo()
          if (!prev || prev.requests !== requests || prev.cost !== cost)
            setZenInfo({ requests, cost })
          setZenError(undefined)
        } catch {
          setZenError("network")
        }
      }

      const setZenKey = async () => {
        const key = await ctx.dialogs.prompt({
          title: ctx.t("zen.keyTitle"),
          placeholder: ctx.t("zen.keyPlaceholder"),
          secret: true,
          value: zenKey(),
          submit: ctx.t("or.setKey"),
        })
        if (key === undefined) return
        ctx.stores.zen.set({ key: key.trim() })
        zenLastFetch = 0
        void refreshZen(true)
      }

      const clearZenKey = () => {
        ctx.stores.zen.set({ key: "" })
        setZenInfo(undefined)
        setZenError(undefined)
        setZenAutoUsed(false)
        zenLastFetch = 0
        void refreshZen(true)
      }

      const refreshUsage = (force = false) => {
        for (const provider of selectedProviders()) {
          if (provider === "opencode") {
            void refreshGo()
            void refreshLocalToday(force)
          } else if (provider === "opencode-zen") {
            void refreshZen(force)
          } else {
            void refreshOpenRouter(force)
          }
        }
      }

      const toggleProvider = (id: UsageProviderId) => {
        const current = selectedProviders()
        const next = current.includes(id)
          ? current.filter((p) => p !== id)
          : [...current, id]
        if (next.length === 0) return
        ctx.stores.usagePrefs.set({ provider: next.join(",") })
        refreshUsage(true)
      }

      const compactNow = async () => {
        if (compacting() || memoryRunning()) return
        setCompacting(true)
        try {
          await props.session().server.client.session.compact({
            sessionID: props.session().id,
          })
          for (const delay of [1500, 4000]) {
            await new Promise((resolve) => setTimeout(resolve, delay))
            void refreshMemory()
            void refreshContext()
          }
        } catch {
          ctx.toast.show({ title: ctx.t("context.compactFailed"), variant: "error" })
        } finally {
          setCompacting(false)
        }
      }

      const fmtUSD = (n: number) => `$${n.toFixed(2)}`

      const syncPermissions = (sessionID: string) => {
        void props.session().server.data.session.permission.sync(sessionID).catch(() => {})
      }

      const pendingCount = (sessionID: string) =>
        props.session().server.data.session.permission.list(sessionID)?.length ?? 0

      const bucketLabel = (id: string) => {
        const loc = ctx.locale.locale().toLowerCase()
        const lang = loc.startsWith("ru") ? 1 : loc.startsWith("zh") ? 2 : 0
        const names: Record<string, readonly [string, string, string]> = {
          chat: ["Messages", "Сообщения", "消息"],
          reasoning: ["Reasoning", "Рассуждения", "推理"],
          files: ["Files", "Файлы", "文件"],
          shell: ["Shell", "Shell", "Shell"],
          agents: ["Agents", "Агенты", "智能体"],
          agents_global: ["Global instructions", "Глобальные инструкции", "全局说明"],
          agents_local: ["Local instructions", "Локальные инструкции", "本地说明"],
          skills: ["Skills", "Скиллы", "技能"],
          mcp: ["MCP", "MCP", "MCP"],
          compaction: ["Compaction summary", "Саммари компактизации", "压缩摘要"],
          media: ["Media", "Медиа", "媒体"],
          baseline: ["Baseline", "База", "基线"],
          codemode: ["Code mode", "Code mode", "代码模式"],
          notices: ["Notices", "Уведомления", "通知"],
          cm_catalog: ["Tool catalog", "Каталог инструментов", "工具目录"],
        }
        const pair = names[id]
        return pair ? pair[lang] : id
      }

      const copyPath = () => {
        const session = props.session()
        void ctx.system
          .copy(session.directory)
          .then(() =>
            ctx.toast.show({ title: ctx.t("env.copied"), variant: "success" }),
          )
          .catch(() => {})
      }

      const openFolder = async () => {
        const session = props.session()
        // The host's link/file handlers only open files, not folders, so the
        // reliable route is the platform's folder opener via the session shell
        // (which runs in the workspace root).
        const platform =
          typeof navigator !== "undefined" ? navigator.platform.toLowerCase() : ""
        const command = platform.includes("win")
          ? "explorer ."
          : platform.includes("mac")
            ? "open ."
            : "xdg-open ."
        try {
          await session.server.client.session.shell({ sessionID: session.id, command })
        } catch {
          void ctx.system
            .copy(session.directory)
            .then(() => ctx.toast.show({ title: ctx.t("env.folderFallback") }))
            .catch(() => {})
        }
      }

      // Re-run only when the routed session actually changes (by key), not on
      // every new session object the host pushes during a run — otherwise the
      // resets below flash Memory/Context empty and the panel visibly twitches.
      createEffect(
        on(
          () => props.session().key,
          () => {
            const session = props.session()
            setExpanded(false)
            setShowAllSubs(false)
            setMemoryCompleted(undefined)
            setMemoryRunning(false)
            setContextInfo(undefined)
            setSpeedInfo(undefined)
            setBasaltLive(undefined)
            setBasaltSystem(undefined)
            prevWriteBytes = undefined
            void refreshStatus(true)
            void refreshArtifacts()
            void refreshMemory()
            void refreshContext()
            void refreshSpeed()
            void pollBasaltLive()
            void refreshUsage()
            syncPermissions(session.id)
            void session.server.data.session.sync(session.id, { children: true }).catch(() => {})
            void session.server.data.location.vcs.sync(session.location).catch(() => {})
            void session.server.data.location.skill.sync(session.location).catch(() => {})
            void session.server.data.location.mcp.server.sync(session.location).catch(() => {})
            const timer = setInterval(() => {
              void refreshStatus()
              void refreshArtifacts()
              void refreshMemory()
              void refreshContext()
              void refreshSpeed()
              void refreshUsage()
              syncPermissions(session.id)
            }, 10000)
            const liveTimer = setInterval(() => void pollBasaltLive(), 1000)
            onCleanup(() => {
              clearInterval(timer)
              clearInterval(liveTimer)
            })
          },
        ),
      )

      const branch = () => {
        const session = props.session()
        return session.server.data.location.vcs.info(session.location)?.branch.current
      }

      const projectName = () => {
        const session = props.session()
        if (session.listedProject?.name) return session.listedProject.name
        return session.directory.split(/[\\/]/).filter(Boolean).pop() ?? session.directory
      }

      const totals = () =>
        files().reduce(
          (acc, f) => ({ add: acc.add + f.additions, del: acc.del + f.deletions }),
          { add: 0, del: 0 },
        )
      const shownFiles = () => (expanded() ? files() : files().slice(0, 12))

      const subagents = createMemo<SessionInfo[]>(() => {
        const session = props.session()
        const data = session.server.data
        const infos = new Map<string, SessionInfo>()
        for (const info of data.session.list()) infos.set(info.id, info)
        try {
          for (const id of data.session.family(session.id)) {
            if (!infos.has(id) && !data.session.missing(id)) infos.set(id, data.session.get(id))
          }
        } catch {
          // family is best-effort; the BFS below also works from list()
        }
        const children = new Map<string, SessionInfo[]>()
        for (const info of infos.values()) {
          if (!info.parentID) continue
          const siblings = children.get(info.parentID) ?? []
          siblings.push(info)
          children.set(info.parentID, siblings)
        }
        const out: SessionInfo[] = []
        const seen = new Set<string>([session.id])
        const queue = [session.id]
        while (queue.length > 0) {
          const id = queue.shift() as string
          for (const child of children.get(id) ?? []) {
            if (seen.has(child.id)) continue
            seen.add(child.id)
            out.push(child)
            queue.push(child.id)
          }
        }
        return out.sort((a, b) => (a.time?.created ?? 0) - (b.time?.created ?? 0))
      })

      const subStatus = (info: SessionInfo): { text: string; color: string } => {
        if (pendingCount(info.id) > 0)
          return { text: ctx.t("sub.waiting"), color: "#d29922" }
        const session = props.session()
        if (session.server.data.session.status(info.id) === "running")
          return { text: ctx.t("sub.running"), color: "#d29922" }
        if (info.outcome === "succeeded") return { text: ctx.t("sub.succeeded"), color: "#3fb68b" }
        if (info.outcome === "failed") return { text: ctx.t("sub.failed"), color: "#e5534b" }
        if (info.outcome === "interrupted")
          return { text: ctx.t("sub.interrupted"), color: "#d29922" }
        return { text: ctx.t("sub.idle"), color: faint() }
      }

      const shells = () => props.session().background.filter((t) => t.type === "shell")

      // Active subagents always show; finished ones are capped to the latest
      // few (expandable) and can be cleared dismissed (persisted in the
      // plugin store, so they stay gone across tab switches and restarts).
      const dismissedIds = () => ctx.stores.dismissedSubs.value.ids
      const subActive = (info: SessionInfo) =>
        pendingCount(info.id) > 0 ||
        props.session().server.data.session.status(info.id) === "running"
      const activeSubs = createMemo(() => subagents().filter(subActive))
      const finishedSubs = createMemo(() =>
        subagents().filter((i) => !subActive(i) && !dismissedIds().includes(i.id)),
      )
      const shownFinished = createMemo(() =>
        showAllSubs() ? finishedSubs() : finishedSubs().slice(-3),
      )
      const visibleSubs = createMemo(() => [...activeSubs(), ...shownFinished()])
      const clearFinishedSubs = () => {
        const fresh = subagents()
          .filter((i) => !subActive(i))
          .map((i) => i.id)
        ctx.stores.dismissedSubs.set({ ids: [...new Set([...dismissedIds(), ...fresh])] })
      }

      // Memory (last compaction summary) comes from refreshMemory() above.

      const skillList = () =>
        props.session().server.data.location.skill.list(props.session().location) ?? []
      const mcpList = () =>
        props.session().server.data.location.mcp.server.list(props.session().location) ?? []

      const mcpStatus = (server: McpServer): { text: string; color: string } => {
        switch (server.status.status) {
          case "connected":
            return { text: ctx.t("sm.connected"), color: "#3fb68b" }
          case "pending":
            return { text: ctx.t("sm.pending"), color: "#d29922" }
          case "disabled":
            return { text: ctx.t("sm.disabled"), color: faint() }
          case "failed":
            return { text: ctx.t("sm.failed"), color: "#e5534b" }
          case "needs_auth":
            return { text: ctx.t("sm.needsAuth"), color: "#d29922" }
        }
      }

      const openSubagent = (info: SessionInfo) => {
        try {
          ctx.tabs.open({ server: props.session().server.id, id: info.id }, { focus: true })
        } catch {
          // session may have been removed; ignore
        }
      }

      const openFile = (path: string) => {
        try {
          ctx.layout.open(`file:${path}`, props.session())
        } catch {
          void ctx.system.copy(path)
        }
      }

      const openArtifact = async (artifact: ArtifactInfo) => {
        const session = props.session()
        const base = session.server.url.replace(/\/$/, "")
        const url = artifact.url.startsWith("/") ? `${base}${artifact.url}` : artifact.url
        try {
          const live = ctx.use(Browser)()
          if (live.status === "active" && live.value.canOpen(session, url)) {
            live.value.open(session, url)
            return
          }
        } catch {
          // built-in browser unavailable; fall through to the system browser
        }
        try {
          ctx.system.openExternal(url)
        } catch {
          void ctx.system.copy(url)
        }
      }

      const commitChanges = async () => {
        const session = props.session()
        if (committing() || files().length === 0) return
        const message = await ctx.dialogs.prompt({
          title: ctx.t("commit.title"),
          description: ctx.t("commit.description", { count: files().length }),
          placeholder: ctx.t("commit.placeholder"),
          submit: ctx.t("commit.button"),
        })
        if (!message) return
        const ok = await ctx.dialogs.confirm({
          title: ctx.t("commit.button"),
          description: `${ctx.t("commit.description", { count: files().length })}\n\n${message}`,
          confirm: ctx.t("commit.button"),
        })
        if (!ok) return

        const clean = message
          .replace(/\s+/g, " ")
          .trim()
          .replace(/'/g, "''")
        setCommitting(true)
        const toast = ctx.toast.show({
          title: ctx.t("commit.running"),
          variant: "loading",
          persistent: true,
        })
        try {
          await session.server.client.session.shell({
            sessionID: session.id,
            command: `git add -A; git commit -m '${clean}'`,
          })
          for (const delay of [1500, 3500, 7000]) {
            await new Promise((resolve) => setTimeout(resolve, delay))
            await refreshStatus()
            if (files().length === 0) break
          }
        } catch {
          // reported by the checks below
        } finally {
          toast.dismiss()
          setCommitting(false)
        }
        if (files().length === 0) {
          ctx.toast.show({ title: ctx.t("commit.done"), variant: "success" })
        } else {
          ctx.toast.show({
            title: ctx.t("commit.failed"),
            description: ctx.t("commit.failedDesc"),
            variant: "error",
          })
        }
      }

      const inlineSummary = (text: string) =>
        text
          .split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g)
          .filter((part) => part.length > 0)
          .map((part) => {
            if (part.startsWith("**")) {
              return (
                <strong style={{ "font-weight": "600", color: ink() }}>{part.slice(2, -2)}</strong>
              )
            }
            if (part.startsWith("`")) {
              return (
                <code
                  style={{
                    "font-family": "ui-monospace, SFMono-Regular, Menlo, monospace",
                    "font-size": "11px",
                    background: hoverBg(),
                    "border-radius": "4px",
                    padding: "0 4px",
                  }}
                >
                  {part.slice(1, -1)}
                </code>
              )
            }
            if (part.startsWith("*")) {
              return <em>{part.slice(1, -1)}</em>
            }
            if (part.startsWith("[")) {
              const label = part.match(/^\[([^\]]+)\]/)?.[1] ?? part
              return (
                <span style={{ color: ink(), "text-decoration": "underline" }}>{label}</span>
              )
            }
            return part
          })

      const renderSummary = (raw: string) => {
        const blocks: any[] = []
        const borderColor = line()
        let seenHeading = false
        for (const line of raw.replace(/\r\n?/g, "\n").split("\n")) {
          const trimmed = line.trim()
          if (!trimmed) continue

          if (/^[-*_]{3,}$/.test(trimmed)) {
            blocks.push(
              <div style={{ "border-top": `1px solid ${borderColor}`, margin: "8px 0" }}></div>,
            )
            continue
          }

          const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/)
          if (headingMatch) {
            const depth = (headingMatch[1] ?? "#").length
            const isSub = depth >= 3
            blocks.push(
              <div
                style={{
                  "font-size": isSub ? "10px" : "12px",
                  "font-weight": "600",
                  "letter-spacing": isSub ? "0.06em" : "0.01em",
                  "text-transform": isSub ? "uppercase" : "none",
                  color: isSub ? muted() : ink(),
                  "margin-top": seenHeading ? "12px" : "0",
                  "margin-bottom": "4px",
                  "line-height": "1.35",
                }}
              >
                {inlineSummary(headingMatch[2] ?? trimmed)}
              </div>,
            )
            seenHeading = true
            continue
          }

          const bullet = line.match(/^(\s*)[-*+•]\s+(.+)$/)
          if (bullet) {
            const indent = Math.min(
              3,
              Math.floor((bullet[1] ?? "").replace(/\t/g, "  ").length / 2),
            )
            blocks.push(
              <div
                style={{
                  display: "flex",
                  gap: "7px",
                  "padding-left": `${indent * 14}px`,
                  "margin-bottom": "3px",
                }}
              >
                <span
                  style={{
                    color: faint(),
                    "font-size": "9px",
                    "line-height": "1.9",
                    "flex-shrink": "0",
                  }}
                >
                  •
                </span>
                <span style={{ flex: "1", "min-width": "0" }}>
                  {inlineSummary(bullet[2] ?? trimmed)}
                </span>
              </div>,
            )
            continue
          }

          const numbered = line.match(/^(\s*)(\d+)[.)]\s+(.+)$/)
          if (numbered) {
            const indent = Math.min(
              3,
              Math.floor((numbered[1] ?? "").replace(/\t/g, "  ").length / 2),
            )
            blocks.push(
              <div
                style={{
                  display: "flex",
                  gap: "7px",
                  "padding-left": `${indent * 14}px`,
                  "margin-bottom": "3px",
                }}
              >
                <span
                  style={{
                    color: faint(),
                    "min-width": "16px",
                    "text-align": "right",
                    "flex-shrink": "0",
                  }}
                >
                  {numbered[2] ?? ""}.
                </span>
                <span style={{ flex: "1", "min-width": "0" }}>
                  {inlineSummary(numbered[3] ?? trimmed)}
                </span>
              </div>,
            )
            continue
          }

          const quote = trimmed.match(/^>\s+(.+)$/)
          if (quote) {
            blocks.push(
              <div
                style={{
                  "border-left": `2px solid ${borderColor}`,
                  "padding-left": "8px",
                  color: muted(),
                  "margin-bottom": "4px",
                }}
              >
                {inlineSummary(quote[1] ?? trimmed)}
              </div>,
            )
            continue
          }

          blocks.push(
            <div style={{ "margin-bottom": "4px" }}>{inlineSummary(trimmed)}</div>,
          )
        }
        return blocks
      }

      const collapsed = (key: SectionKey) => ctx.stores.panelSections.value[key]
      const toggleSection = (key: SectionKey) =>
        ctx.stores.panelSections.update((draft) => {
          draft[key] = !draft[key]
        })

      const heading = (text: string, key?: SectionKey) => (
        <div
          role={key ? "button" : undefined}
          tabIndex={key ? 0 : undefined}
          title={key ? text : undefined}
          onClick={key ? () => toggleSection(key) : undefined}
          onKeyDown={
            key
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    toggleSection(key)
                  }
                }
              : undefined
          }
          style={{
            "font-size": "10px",
            "letter-spacing": "0.08em",
            "text-transform": "uppercase",
            color: faint(),
            "margin-bottom": "6px",
            cursor: key ? "pointer" : "default",
            "user-select": key ? "none" : undefined,
          }}
        >
          <Show when={key}>
            <span style={{ display: "inline-block", width: "11px" }}>
              {key && collapsed(key) ? "▸" : "▾"}
            </span>
          </Show>
          {text}
        </div>
      )

      const envRow = (label: string, value: () => string) => (
        <div style={{ display: "flex", "align-items": "center", gap: "8px", padding: "3px 0" }}>
          <span style={{ color: muted(), "min-width": "86px" }}>{label}</span>
          <span style={{ overflow: "hidden", "text-overflow": "ellipsis", "white-space": "nowrap" }}>
            {value()}
          </span>
        </div>
      )

      // Compact row for the two-column speed metrics in Context.
      const speedRow = (label: string, value: () => string) => (
        <div style={{ display: "flex", "align-items": "center", gap: "6px", padding: "3px 0" }}>
          <span style={{ color: muted(), "min-width": "62px", "flex-shrink": "0" }}>{label}</span>
          <span style={{ overflow: "hidden", "text-overflow": "ellipsis", "white-space": "nowrap" }}>
            {value()}
          </span>
        </div>
      )

      // Compact row for the two-column System metrics, with an optional
      // load bar coloured like the context bar (green <70%, amber <90%, red above).
      const loadColor = (pct: number) => (pct >= 90 ? "#e5534b" : pct >= 70 ? "#d29922" : "#3fb68b")
      const sysRow = (label: string, value: () => string, pct?: () => number) => (
        <div style={{ padding: "3px 0" }}>
          <div style={{ display: "flex", "align-items": "center", gap: "6px" }}>
            <span style={{ color: muted(), "min-width": "62px", "flex-shrink": "0" }}>{label}</span>
            <span
              style={{
                overflow: "hidden",
                "text-overflow": "ellipsis",
                "white-space": "nowrap",
                color: pct ? loadColor(pct()) : undefined,
              }}
            >
              {value()}
            </span>
          </div>
          <Show when={pct}>
            <div
              style={{
                height: "3px",
                "border-radius": "2px",
                background: hoverBg(),
                "margin-top": "2px",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  height: "100%",
                  width: `${Math.min(100, Math.max(0, pct!()))}%`,
                  background: loadColor(pct!()),
                  "border-radius": "2px",
                }}
              />
            </div>
          </Show>
        </div>
      )

      const orButtonStyle = {
        background: "transparent",
        border: `1px solid ${line()}`,
        "border-radius": "6px",
        color: muted(),
        "font-size": "11px",
        padding: "2px 8px",
        cursor: "pointer",
      }

      const orKeyButtons = () => (
        <>
          <Show when={orAutoUsed() && !orKey()}>
            <div style={{ color: faint(), "font-size": "10px", "margin-top": "6px" }}>
              {ctx.t("or.autoKey")}
            </div>
          </Show>
          <div style={{ display: "flex", gap: "6px", "margin-top": "6px" }}>
          <Show
            when={orKey()}
            fallback={
              <button type="button" onClick={() => void setOpenRouterKey()} style={orButtonStyle}>
                {ctx.t("or.setKey")}
              </button>
            }
          >
            <button type="button" onClick={() => void setOpenRouterKey()} style={orButtonStyle}>
              {ctx.t("or.changeKey")}
            </button>
            <button type="button" onClick={clearOpenRouterKey} style={orButtonStyle}>
              {ctx.t("or.clearKey")}
            </button>
          </Show>
          </div>
        </>
      )

      const zenKeyButtons = () => (
        <>
          <Show when={zenAutoUsed() && !zenKey()}>
            <div style={{ color: faint(), "font-size": "10px", "margin-top": "6px" }}>
              {ctx.t("or.autoKey")}
            </div>
          </Show>
          <div style={{ display: "flex", gap: "6px", "margin-top": "6px" }}>
          <Show
            when={zenKey()}
            fallback={
              <button type="button" onClick={() => void setZenKey()} style={orButtonStyle}>
                {ctx.t("or.setKey")}
              </button>
            }
          >
            <button type="button" onClick={() => void setZenKey()} style={orButtonStyle}>
              {ctx.t("or.changeKey")}
            </button>
            <button type="button" onClick={clearZenKey} style={orButtonStyle}>
              {ctx.t("or.clearKey")}
            </button>
          </Show>
          </div>
        </>
      )

      const refreshAll = () => {
        void refreshStatus()
        void refreshArtifacts()
        void refreshContext()
        void refreshSpeed()
        void refreshUsage(true)
        syncPermissions(props.session().id)
      }

      return (
        <div
          style={{
            padding: "12px",
            display: "flex",
            "flex-direction": "column",
            gap: "18px",
            "font-size": "12px",
            "line-height": "1.45",
            color: ink(),
            height: "100%",
            "overflow-y": "auto",
            "box-sizing": "border-box",
          }}
        >
          <section>
            <div style={{ display: "flex", "align-items": "center", "justify-content": "space-between" }}>
              {heading(ctx.t("mem.title"), "memory")}
              <button
                type="button"
                title={ctx.t("panel.refreshAllHint")}
                onClick={refreshAll}
                style={{ ...orButtonStyle, "margin-bottom": "6px" }}
              >
                {ctx.t("panel.refreshAll")}
              </button>
            </div>
            <Show when={!collapsed("memory")}>
            <Show
              when={memoryCompleted()}
              fallback={
                <div>
                  <div style={{ color: faint() }}>
                    {memoryRunning() ? ctx.t("mem.running") : ctx.t("mem.none")}
                  </div>
                </div>
              }
            >
              {(completed) => (
                <div>
                  <div
                    title={`${ctx.t("mem.updated", {
                      time: new Date(completed().time.created).toLocaleString(),
                    })} · ${
                      completed().reason === "manual" ? ctx.t("mem.manual") : ctx.t("mem.auto")
                    }`}
                    style={{
                      "font-size": "12px",
                      "line-height": "1.55",
                      color: muted(),
                      "max-height": "280px",
                      "overflow-y": "auto",
                      background: hoverBg(),
                      "border-radius": "10px",
                      padding: "10px 12px",
                    }}
                  >
                    {renderSummary(completed().summary)}
                  </div>
                </div>
              )}
            </Show>
            </Show>
          </section>

          <Show when={contextInfo()}>
            {(info) => {
              const used = () => info().window.measured
              const limit = () => info().window.limit
              const trigger = () => info().window.compactionTrigger
              const base = () => trigger() ?? limit()
              const ratio = () => (base() > 0 ? Math.min(1, used() / base()) : 0)
              const barColor = () =>
                ratio() >= 0.9 ? "#e5534b" : ratio() >= 0.7 ? "#d29922" : "#3fb68b"
              const topBuckets = () =>
                [...info().buckets]
                  .filter((bucket) => bucket.tokens > 0)
                  .sort((a, b) => b.tokens - a.tokens)
                  .slice(0, 3)
              return (
                <section>
                  <div
                    style={{
                      display: "flex",
                      "align-items": "center",
                      "justify-content": "space-between",
                    }}
                  >
                    {heading(ctx.t("context.title"), "context")}
                    <div
                      style={{
                        display: "flex",
                        "align-items": "center",
                        gap: "6px",
                        "margin-bottom": "6px",
                      }}
                    >
                      <Show when={info().compactionCount > 0}>
                        <div style={{ color: faint(), "font-size": "10px" }}>
                          {ctx.t("context.compactions", { count: info().compactionCount })}
                        </div>
                      </Show>
                      <button
                        type="button"
                        disabled={compacting() || memoryRunning()}
                        onClick={() => void compactNow()}
                        style={{
                          ...orButtonStyle,
                          cursor: compacting() || memoryRunning() ? "default" : "pointer",
                        }}
                      >
                        {compacting() || memoryRunning()
                          ? ctx.t("context.compacting")
                          : ctx.t("context.compactNow")}
                      </button>
                    </div>
                  </div>
                  <Show when={!collapsed("context")}>
                  <Show when={info().window.model?.id}>
                    {(model) => (
                      <div style={{ color: muted(), "margin-bottom": "4px" }}>{model()}</div>
                    )}
                  </Show>
                  <div
                    style={{
                      height: "6px",
                      "border-radius": "3px",
                      background: hoverBg(),
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${ratio() * 100}%`,
                        background: barColor(),
                        "border-radius": "3px",
                      }}
                    />
                  </div>
                  <div style={{ color: faint(), "font-size": "10px", "margin-top": "4px" }}>
                    {trigger()
                      ? ctx.t("context.left", {
                          used: fmtTokens(used()),
                          limit: fmtTokens(limit()),
                          percent: Math.max(0, Math.round((1 - ratio()) * 100)),
                        })
                      : ctx.t("context.noTrigger", {
                          used: fmtTokens(used()),
                          limit: fmtTokens(limit()),
                        })}
                  </div>
                  <Show when={topBuckets().length > 0}>
                    <div style={{ color: faint(), "font-size": "10px", "margin-top": "2px" }}>
                      <For each={topBuckets()}>
                        {(bucket, index) => (
                          <span>
                            <Show when={index() > 0}>{" · "}</Show>
                            {bucketLabel(bucket.id)} {fmtTokens(bucket.tokens)}
                          </span>
                        )}
                      </For>
                    </div>
                  </Show>
                  <Show when={speedInfo()}>
                    {(s) => (
                      <div
                        style={{
                          display: "flex",
                          gap: "18px",
                          "margin-top": "4px",
                        }}
                      >
                        <div style={{ flex: "1", "min-width": "0" }}>
                          {speedRow(ctx.t("speed.prefill"), () => {
                            const l = basaltLive()
                            const v = l?.state === "reading" ? l.prefill : s().prefill
                            return `${Math.round(v).toLocaleString(ctx.locale.locale())} tok/s`
                          })}
                          {speedRow(ctx.t("speed.generation"), () => {
                            const l = basaltLive()
                            const v = l?.state === "generating" ? l.tokS : s().gen
                            return `${Math.round(v).toLocaleString(ctx.locale.locale())} tok/s`
                          })}
                          {speedRow(ctx.t("speed.ttft"), () => {
                            const l = basaltLive()
                            return l?.state === "reading" && l.elapsed > 0
                              ? `${l.elapsed.toFixed(2)} s`
                              : `${s().ttft.toFixed(2)} s`
                          })}
                        </div>
                        <div style={{ flex: "1", "min-width": "0" }}>
                          {speedRow(ctx.t("speed.cache"), () =>
                            s().cacheHit >= 0 ? `${Math.round(s().cacheHit)}%` : "—",
                          )}
                          {speedRow(
                            ctx.t("speed.reasoning"),
                            () => `${Math.round(s().reasoningShare)}%`,
                          )}
                          {speedRow(ctx.t("speed.avgStep"), () => {
                            const v = basaltLive()?.elapsed ?? s().avgStep
                            return v >= 10 ? `${Math.round(v)} s` : `${v.toFixed(1)} s`
                          })}
                        </div>
                      </div>
                    )}
                  </Show>
                  </Show>
                </section>
              )
            }}
          </Show>

          <Show when={basaltSystem() || contextInfo()?.window.model?.providerID === "basalt"}>
            {(sys) => {
              const pct = (used: number, total: number) =>
                total > 0 ? Math.round((used / total) * 100) : 0
              return (
                <section>
                  {heading(ctx.t("sys.title"), "system")}
                  <Show when={!collapsed("system")}>
                    <div style={{ display: "flex", gap: "18px" }}>
                      <div style={{ flex: "1", "min-width": "0" }}>
                        {sysRow(
                          ctx.t("sys.cpu"),
                          () => {
                            const s = basaltSystem()
                            return s ? `${Math.round(s.cpu)}%` : "—"
                          },
                          () => basaltSystem()?.cpu ?? 0,
                        )}
                        {sysRow(
                          ctx.t("sys.ram"),
                          () => {
                            const s = basaltSystem()
                            return s ? `${pct(s.ramUsed, s.ramTotal)}%` : "—"
                          },
                          () => {
                            const s = basaltSystem()
                            return s && s.ramTotal > 0 ? (s.ramUsed / s.ramTotal) * 100 : 0
                          },
                        )}
                        {sysRow(
                          ctx.t("speed.diskRead"),
                          () => {
                            const s = basaltSystem()
                            return s
                              ? `${Math.round(s.readMb).toLocaleString(ctx.locale.locale())} MB/s`
                              : "—"
                          },
                          () => {
                            const s = basaltSystem()
                            if (!s) return 0
                            return s.diskPct >= 0
                              ? Math.min(100, s.diskPct)
                              : Math.min(100, s.readMb / 10)
                          },
                        )}
                      </div>
                      <div style={{ flex: "1", "min-width": "0" }}>
                        {sysRow(
                          ctx.t("sys.gpu"),
                          () => {
                            const s = basaltSystem()
                            return s ? `${Math.round(s.gpuUtil)}%` : "—"
                          },
                          () => basaltSystem()?.gpuUtil ?? 0,
                        )}
                        {sysRow(
                          ctx.t("sys.vram"),
                          () => {
                            const s = basaltSystem()
                            return s ? `${pct(s.vramUsed, s.vramTotal)}%` : "—"
                          },
                          () => {
                            const s = basaltSystem()
                            return s && s.vramTotal > 0 ? (s.vramUsed / s.vramTotal) * 100 : 0
                          },
                        )}
                        {sysRow(
                          ctx.t("speed.diskWrite"),
                          () => {
                            const s = basaltSystem()
                            return s
                              ? `${Math.round(s.writeMb).toLocaleString(ctx.locale.locale())} MB/s`
                              : "—"
                          },
                          () => Math.min(100, (basaltSystem()?.writeMb ?? 0) / 10),
                        )}
                      </div>
                    </div>
                  </Show>
                </section>
              )
            }}
          </Show>

          <section>
            {heading(ctx.t("usage.title"), "openRouter")}
            <Show when={!collapsed("openRouter")}>
            <div style={{ display: "flex", gap: "6px", "flex-wrap": "wrap", "margin-bottom": "8px" }}>
              <For each={KNOWN_USAGE_PROVIDERS}>
                {(id) => (
                  <button
                    type="button"
                    onClick={() => toggleProvider(id)}
                    style={{
                      ...orButtonStyle,
                      background: providerSelected(id) ? hoverBg() : "transparent",
                      color: providerSelected(id) ? ink() : muted(),
                    }}
                  >
                    {providerLabel(id)}
                  </button>
                )}
              </For>
            </div>
            <Show when={providerSelected("openrouter")}>
            <Show
              when={orKey() || orInfo() || orAutoUsed()}
              fallback={
                <div>
                  <div style={{ color: faint() }}>{ctx.t("or.noKey")}</div>
                  {orKeyButtons()}
                </div>
              }
            >
              <Show
                when={orInfo()}
                keyed
                fallback={
                  <div>
                    <Show
                      when={orError()}
                      fallback={<div style={{ color: faint() }}>…</div>}
                    >
                      {(err) => (
                        <div style={{ color: "#e5534b" }}>
                          {err() === "invalid" ? ctx.t("or.invalidKey") : ctx.t("or.networkError")}
                        </div>
                      )}
                    </Show>
                    {orKeyButtons()}
                  </div>
                }
              >
                {(info) => {
                  const data = info
                  const free = data.free_model_daily_requests
                  const spentToday = data.usage_daily ?? 0
                  const spentTotal = data.usage ?? 0
                  const hasSpend = spentToday > 0 || spentTotal > 0
                  const showFree = free !== undefined && (free.used > 0 || !hasSpend)
                  const capRemaining = data.effective_budget?.remaining_usd ?? data.limit_remaining
                  const freeRatio =
                    free !== undefined && free.limit > 0
                      ? Math.min(1, free.used / free.limit)
                      : 0
                  const freeBarColor =
                    freeRatio >= 0.9 ? "#e5534b" : freeRatio >= 0.7 ? "#d29922" : "#3fb68b"
                  return (
                    <div>
                      <Show when={showFree ? free : undefined}>
                        {(f) => (
                          <div>
                            <div
                              style={{
                                display: "flex",
                                "align-items": "center",
                                "justify-content": "space-between",
                                gap: "8px",
                              }}
                            >
                              <span style={{ color: muted() }}>{ctx.t("or.freeToday")}</span>
                              <span>
                                {f().used} / {f().limit}
                              </span>
                            </div>
                            <div
                              style={{
                                height: "6px",
                                "border-radius": "3px",
                                background: hoverBg(),
                                overflow: "hidden",
                                "margin-top": "4px",
                              }}
                            >
                              <div
                                style={{
                                  height: "100%",
                                  width: `${freeRatio * 100}%`,
                                  background: freeBarColor,
                                  "border-radius": "3px",
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </Show>
                      <Show when={hasSpend}>
                        {envRow(ctx.t("or.spentToday"), () => fmtUSD(spentToday))}
                        <Show when={capRemaining !== null && capRemaining !== undefined}>
                          {envRow(ctx.t("or.limitLeft"), () => fmtUSD(capRemaining ?? 0))}
                        </Show>
                      </Show>
                      {orKeyButtons()}
                    </div>
                  )
                }}
              </Show>
            </Show>
            </Show>
            <Show when={providerSelected("opencode")}>
              <div>
                <Show
                  when={localToday() !== undefined}
                  fallback={
                    <Show
                      when={localFailed()}
                      fallback={<div style={{ color: faint() }}>…</div>}
                    >
                      <div style={{ color: "#e5534b" }}>{ctx.t("usage.networkError")}</div>
                    </Show>
                  }
                >
                  {envRow(ctx.t("usage.localToday"), () => String(localToday()))}
                </Show>
                <Show
                  when={goInfo()}
                  keyed
                  fallback={
                    <div style={{ color: faint(), "margin-top": "4px" }}>
                      {ctx.t("usage.noGo")}
                    </div>
                  }
                >
                  {(info) => {
                    const meterRow = (label: string, m: UsageLimitsMeter) => (
                      <div style={{ "margin-top": "6px" }}>
                        <div
                          style={{
                            display: "flex",
                            "align-items": "center",
                            "justify-content": "space-between",
                            gap: "8px",
                          }}
                        >
                          <span style={{ color: muted() }}>{label}</span>
                          <span style={{ color: m.limited ? "#e5534b" : muted() }}>
                            {Math.round(m.percent)}%{m.limited ? " ⚠" : ""}
                          </span>
                        </div>
                        <div
                          style={{
                            height: "6px",
                            "border-radius": "3px",
                            background: hoverBg(),
                            overflow: "hidden",
                            "margin-top": "4px",
                          }}
                        >
                          <div
                            style={{
                              height: "100%",
                              width: `${Math.min(100, Math.max(0, m.percent))}%`,
                              background: m.limited ? "#e5534b" : m.percent >= 70 ? "#d29922" : "#3fb68b",
                              "border-radius": "3px",
                            }}
                          />
                        </div>
                        <Show when={m.resetsAt > 0}>
                          <div style={{ color: faint(), "font-size": "10px", "margin-top": "2px" }}>
                            {ctx.t("usage.resets", {
                              time: new Date(m.resetsAt).toLocaleString(),
                            })}
                          </div>
                        </Show>
                      </div>
                    )
                    const go = info.go
                    return (
                      <div>
                        <Show when={go}>
                          {(g) => (
                            <div>
                              {meterRow(ctx.t("usage.goRolling"), g().rolling)}
                              {meterRow(ctx.t("usage.goWeekly"), g().weekly)}
                              {meterRow(ctx.t("usage.goMonthly"), g().monthly)}
                            </div>
                          )}
                        </Show>
                        <For each={info.budgets}>
                          {(b) => (
                            <div style={{ "margin-top": "6px" }}>
                              {envRow(
                                ctx.t("usage.budget"),
                                () => `${fmtUSD(b.spent)} / ${fmtUSD(b.limit)}`,
                              )}
                              <div
                                style={{
                                  height: "6px",
                                  "border-radius": "3px",
                                  background: hoverBg(),
                                  overflow: "hidden",
                                  "margin-top": "2px",
                                }}
                              >
                                <div
                                  style={{
                                    height: "100%",
                                    width: `${b.limit > 0 ? Math.min(100, (b.spent / b.limit) * 100) : 0}%`,
                                    background:
                                      b.limit > 0 && b.spent >= b.limit
                                        ? "#e5534b"
                                        : b.limit > 0 && b.spent / b.limit >= 0.7
                                          ? "#d29922"
                                          : "#3fb68b",
                                    "border-radius": "3px",
                                  }}
                                />
                              </div>
                            </div>
                          )}
                        </For>
                      </div>
                    )
                  }}
                </Show>
              </div>
            </Show>
            <Show when={providerSelected("opencode-zen")}>
              <Show
                when={zenKey() || zenInfo() || zenAutoUsed()}
                fallback={
                  <div>
                    <div style={{ color: faint() }}>{ctx.t("zen.noKey")}</div>
                    {zenKeyButtons()}
                  </div>
                }
              >
                <Show
                  when={zenInfo()}
                  fallback={
                    <div>
                      <Show
                        when={zenError()}
                        fallback={<div style={{ color: faint() }}>…</div>}
                      >
                        {(err) => (
                          <div style={{ color: "#e5534b" }}>
                            {err() === "invalid"
                              ? ctx.t("usage.invalidKey")
                              : ctx.t("usage.networkError")}
                          </div>
                        )}
                      </Show>
                      {zenKeyButtons()}
                    </div>
                  }
                >
                  {(info) => (
                    <div>
                      {envRow(ctx.t("zen.todayRequests"), () => String(info().requests))}
                      <Show when={info().cost > 0}>
                        {envRow(ctx.t("or.spentToday"), () => fmtUSD(info().cost))}
                      </Show>
                      {zenKeyButtons()}
                    </div>
                  )}
                </Show>
              </Show>
            </Show>
            </Show>
          </section>

          <section>
            {heading(ctx.t("env.title"), "environment")}
            <Show when={!collapsed("environment")}>
            {envRow(ctx.t("env.project"), projectName)}
            {envRow(ctx.t("env.branch"), () => branch() ?? "—")}
            {envRow(ctx.t("env.location"), () =>
              props.session().local ? ctx.t("env.local") : ctx.t("env.worktree"),
            )}
            {envRow(ctx.t("env.changes"), () =>
              loading() && files().length === 0
                ? "…"
                : files().length === 0
                  ? ctx.t("env.noChanges")
                  : `${files().length} · +${totals().add} −${totals().del}`,
            )}
            <div style={{ display: "flex", gap: "6px", "margin-top": "6px" }}>
              <button
                type="button"
                onClick={copyPath}
                style={{
                  background: "transparent",
                  border: `1px solid ${line()}`,
                  "border-radius": "6px",
                  color: muted(),
                  "font-size": "11px",
                  padding: "2px 8px",
                  cursor: "pointer",
                }}
              >
                {ctx.t("env.copyPath")}
              </button>
              <button
                type="button"
                onClick={() => void openFolder()}
                style={{
                  background: "transparent",
                  border: `1px solid ${line()}`,
                  "border-radius": "6px",
                  color: muted(),
                  "font-size": "11px",
                  padding: "2px 8px",
                  cursor: "pointer",
                }}
              >
                {ctx.t("env.openFolder")}
              </button>
            </div>
            </Show>
          </section>

          <section>
            <div style={{ display: "flex", "align-items": "center", "justify-content": "space-between" }}>
              {heading(ctx.t("sub.title"), "subagents")}
              <Show when={finishedSubs().length > 0}>
                <button
                  type="button"
                  onClick={clearFinishedSubs}
                  style={{ ...orButtonStyle, "margin-bottom": "6px" }}
                >
                  {ctx.t("sub.clearDone")}
                </button>
              </Show>
            </div>
            <Show when={!collapsed("subagents")}>
            <Show when={pendingCount(props.session().id) > 0}>
              <div
                style={{
                  display: "flex",
                  "align-items": "center",
                  gap: "8px",
                  padding: "4px 6px",
                  "border-radius": "6px",
                  "margin-bottom": "2px",
                }}
              >
                <span
                  style={{
                    width: "7px",
                    height: "7px",
                    "border-radius": "50%",
                    background: "#d29922",
                    "flex-shrink": "0",
                  }}
                />
                <span
                  style={{
                    overflow: "hidden",
                    "text-overflow": "ellipsis",
                    "white-space": "nowrap",
                  }}
                >
                  {ctx.t("sub.thisSession")}
                </span>
                <span style={{ color: "#d29922", "margin-left": "auto", "flex-shrink": "0" }}>
                  {ctx.t("sub.waiting")}
                </span>
              </div>
            </Show>
            <Show
              when={subagents().length + shells().length > 0}
              fallback={<div style={{ color: faint() }}>{ctx.t("sub.none")}</div>}
            >
              <For each={shells()}>
                {(task) => (
                  <div
                    style={{
                      display: "flex",
                      "align-items": "center",
                      gap: "8px",
                      padding: "4px 6px",
                      "border-radius": "6px",
                    }}
                  >
                    <span
                      style={{
                        width: "7px",
                        height: "7px",
                        "border-radius": "50%",
                        background: "#d29922",
                        "flex-shrink": "0",
                      }}
                    />
                    <span
                      style={{
                        overflow: "hidden",
                        "text-overflow": "ellipsis",
                        "white-space": "nowrap",
                      }}
                      title={task.label}
                    >
                      {task.label}
                    </span>
                    <span style={{ color: faint(), "margin-left": "auto", "flex-shrink": "0" }}>
                      {ctx.t("bg.shell")}
                    </span>
                  </div>
                )}
              </For>
              <For each={visibleSubs()}>
                {(info) => {
                  const st = () => subStatus(info)
                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      title={String(info.title ?? info.id)}
                      onClick={() => openSubagent(info)}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = hoverBg()
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent"
                      }}
                      style={{
                        display: "flex",
                        "align-items": "center",
                        gap: "8px",
                        padding: "4px 6px",
                        "border-radius": "6px",
                        cursor: "pointer",
                      }}
                    >
                      <span
                        style={{
                          width: "7px",
                          height: "7px",
                          "border-radius": "50%",
                          background: st().color,
                          "flex-shrink": "0",
                        }}
                      />
                      <span
                        style={{
                          overflow: "hidden",
                          "text-overflow": "ellipsis",
                          "white-space": "nowrap",
                        }}
                      >
                        <Show when={info.agent}>
                          <span style={{ color: muted() }}>{String(info.agent)} · </span>
                        </Show>
                        {String(info.title ?? "")}
                      </span>
                      <span style={{ color: faint(), "margin-left": "auto", "flex-shrink": "0" }}>
                        {st().text}
                      </span>
                    </div>
                  )
                }}
              </For>
              <Show when={finishedSubs().length > 3}>
                <button
                  type="button"
                  onClick={() => setShowAllSubs((v) => !v)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: muted(),
                    "font-size": "11px",
                    padding: "4px 6px",
                    cursor: "pointer",
                    "text-align": "left",
                  }}
                >
                  {showAllSubs()
                    ? ctx.t("sub.less")
                    : ctx.t("sub.more", {
                        count: finishedSubs().length - shownFinished().length,
                      })}
                </button>
              </Show>
            </Show>
            </Show>
          </section>

          <section>
            {heading(ctx.t("sm.title"), "skillsMcp")}
            <Show when={!collapsed("skillsMcp")}>
            <Show
              when={skillList().length + mcpList().length > 0}
              fallback={<div style={{ color: faint() }}>{ctx.t("sm.none")}</div>}
            >
              <Show when={skillList().length > 0}>
                <div style={{ color: muted(), "margin-bottom": "3px" }}>{ctx.t("sm.skills")}</div>
                <For each={skillList().slice(0, 15)}>
                  {(skill) => (
                    <div
                      title={skill.description ?? skill.path}
                      style={{ padding: "3px 6px" }}
                    >
                      <span
                        style={{
                          overflow: "hidden",
                          "text-overflow": "ellipsis",
                          "white-space": "nowrap",
                        }}
                      >
                        {String(skill.name)}
                      </span>
                    </div>
                  )}
                </For>
                <Show when={skillList().length > 15}>
                  <div style={{ color: faint(), padding: "2px 6px" }}>
                    {ctx.t("sm.more", { count: skillList().length - 15 })}
                  </div>
                </Show>
              </Show>
              <Show when={mcpList().length > 0}>
                <div style={{ color: muted(), "margin-top": "8px", "margin-bottom": "3px" }}>
                  {ctx.t("sm.mcp")}
                </div>
                <For each={mcpList()}>
                  {(server) => {
                    const st = () => mcpStatus(server)
                    return (
                      <div
                        title={server.title ?? server.name}
                        style={{
                          display: "flex",
                          "align-items": "center",
                          gap: "8px",
                          padding: "3px 6px",
                        }}
                      >
                        <span
                          style={{
                            width: "7px",
                            height: "7px",
                            "border-radius": "50%",
                            background: st().color,
                            "flex-shrink": "0",
                          }}
                        />
                        <span
                          style={{
                            overflow: "hidden",
                            "text-overflow": "ellipsis",
                            "white-space": "nowrap",
                          }}
                        >
                          {server.title ?? server.name}
                        </span>
                        <span style={{ color: faint(), "margin-left": "auto", "flex-shrink": "0" }}>
                          {st().text}
                        </span>
                      </div>
                    )
                  }}
                </For>
              </Show>
            </Show>
            </Show>
          </section>

          <section>
            <div style={{ display: "flex", "align-items": "center", "justify-content": "space-between" }}>
              {heading(ctx.t("art.title"), "changedFiles")}
              <Show when={files().length > 0}>
                <button
                  type="button"
                  disabled={committing()}
                  onClick={() => void commitChanges()}
                  style={{
                    background: "transparent",
                    border: `1px solid ${line()}`,
                    "border-radius": "6px",
                    color: muted(),
                    "font-size": "11px",
                    padding: "2px 8px",
                    cursor: committing() ? "default" : "pointer",
                    "margin-bottom": "6px",
                  }}
                >
                  {committing() ? ctx.t("commit.running") : ctx.t("commit.button")}
                </button>
              </Show>
            </div>
            <Show when={!collapsed("changedFiles")}>
            <Show when={files().length > 0}>
              <div style={{ color: faint(), "font-size": "11px", "margin-bottom": "4px" }}>
                {ctx.t("art.edited", { count: files().length })} · +{totals().add} −{totals().del}
              </div>
            </Show>
            <Show
              when={files().length > 0}
              fallback={<div style={{ color: faint() }}>{ctx.t("art.none")}</div>}
            >
              <For each={shownFiles()}>
                {(file) => (
                  <div
                    role="button"
                    tabIndex={0}
                    title={file.file}
                    onClick={() => openFile(file.file)}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = hoverBg()
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "transparent"
                    }}
                    style={{
                      display: "flex",
                      "align-items": "center",
                      gap: "8px",
                      padding: "4px 6px",
                      "border-radius": "6px",
                      cursor: "pointer",
                    }}
                  >
                    <span style={{ color: muted(), "flex-shrink": "0" }}>
                      {file.status === "added" ? "A" : file.status === "deleted" ? "D" : "M"}
                    </span>
                    <span
                      style={{
                        overflow: "hidden",
                        "text-overflow": "ellipsis",
                        "white-space": "nowrap",
                      }}
                    >
                      {file.file}
                    </span>
                    <span style={{ "margin-left": "auto", "flex-shrink": "0", color: muted() }}>
                      <span style={{ color: "#3fb68b" }}>+{file.additions}</span>{" "}
                      <span style={{ color: "#e5534b" }}>−{file.deletions}</span>
                    </span>
                  </div>
                )}
              </For>
              <Show when={files().length > 12}>
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: muted(),
                    "font-size": "11px",
                    padding: "4px 6px",
                    cursor: "pointer",
                    "text-align": "left",
                  }}
                >
                  {expanded()
                    ? ctx.t("art.less")
                    : ctx.t("art.more", { count: files().length - shownFiles().length })}
                </button>
              </Show>
            </Show>
            </Show>
          </section>

          <section>
            {heading(ctx.t("artifact.title"), "artifacts")}
            <Show when={!collapsed("artifacts")}>
            <Show
              when={!artifactsDisabled()}
              fallback={<div style={{ color: faint() }}>{ctx.t("artifact.disabled")}</div>}
            >
              <Show
                when={artifacts().length > 0}
                fallback={<div style={{ color: faint() }}>{ctx.t("artifact.none")}</div>}
              >
                <For each={artifacts()}>
                  {(artifact) => (
                    <div
                      role="button"
                      tabIndex={0}
                      title={artifact.url}
                      onClick={() => void openArtifact(artifact)}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = hoverBg()
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent"
                      }}
                      style={{
                        display: "flex",
                        "align-items": "center",
                        gap: "8px",
                        padding: "4px 6px",
                        "border-radius": "6px",
                        cursor: "pointer",
                      }}
                    >
                      <span
                        style={{
                          overflow: "hidden",
                          "text-overflow": "ellipsis",
                          "white-space": "nowrap",
                        }}
                      >
                        {artifact.title}
                      </span>
                      <span style={{ color: faint(), "margin-left": "auto", "flex-shrink": "0" }}>
                        {artifact.provider}
                      </span>
                    </div>
                  )}
                </For>
              </Show>
            </Show>
            </Show>
          </section>
        </div>
      )
    }

    const mainTab: PanelTab = {
      id: "main",
      get title() {
        return ctx.t("panel.title")
      },
      pinned: true,
      closable: false,
      fallback: true,
    }

    ctx.add(Panel, {
      id: "main",
      region: "side",
      width: 320,
      mobile: {
        get title() {
          return ctx.t("panel.title")
        },
        order: 45,
        kind: "tab",
        icon: "file-tree",
      },
      list: () => [mainTab],
      render: (props) => <PanelView session={() => props.session} screen={props.screen} />,
    })

    ctx.add(Command, (): CommandShape => ({
      id: "toggle",
      get title() {
        return ctx.t("command.toggle")
      },
      get group() {
        return ctx.t("command.group")
      },
      section: "session",
      keywords: "overview subagents artifacts environment panel",
      slash: { name: "qoderpanel" },
      get enabled() {
        return !!ctx.sessions.current()
      },
      run: () => {
        const session = ctx.sessions.current()
        if (session) ctx.layout.toggle(`${ctx.id}:main`, session)
      },
    }))

    ctx.add(MenuItem, (): MenuItemShape => {
      const session = ctx.sessions.current()
      return {
        menu: "session.panel",
        id: "open",
        get title() {
          return ctx.t("menu.open")
        },
        icon: "folder",
        order: 45,
        opened: !!session && ctx.layout.state(`${ctx.id}:main`, session) !== "closed",
        run: () => {
          const current = ctx.sessions.current()
          if (current) ctx.layout.open(`${ctx.id}:main`, current)
        },
      }
    })

    // Bring the Overview tab back whenever the built-in browser pane goes
    // away, however it was opened (artifact click, a link, the agent): either
    // the pane detaches / its last tab is closed with the X, or the side
    // region it lives in closes while it is showing. Manually closing the
    // region while Overview itself is showing is still respected, because
    // then the browser is not attached.
    createEffect(() => {
      const session = ctx.sessions.current()
      if (!session) return
      const live = ctx.use(Browser)()
      const attached = live.status === "active" ? live.value.attached(session) : false
      const opened = ctx.layout.side.opened(session)
      const state = ctx.layout.state(`${ctx.id}:main`, session)
      if (trackedKey !== session.key) {
        trackedKey = session.key
        prevOpened = opened
        prevAttached = attached
        // Auto-open once in a brand-new session: a draft has no mounted
        // session yet (so no panel), and a freshly created session starts
        // with the side region closed. Manual closes afterwards are respected
        // because this only runs on the first sight of each session, and only
        // for sessions created moments ago — returning to an old session keeps
        // whatever layout it had stored.
        if (!autoOpenedKeys.has(session.key)) {
          const info = session.server.data.session.get(session.id)
          if (info) {
            autoOpenedKeys.add(session.key)
            const created = info.time?.created ?? 0
            if (
              created > 0 &&
              Date.now() - created < 5 * 60_000 &&
              (state === "closed" || state === "active")
            ) {
              ctx.layout.open(`${ctx.id}:main`, session)
            }
          }
        }
        return
      }
      const browserGone = prevAttached && !attached
      const regionClosedOverBrowser = prevAttached && prevOpened && !opened
      prevOpened = opened
      prevAttached = attached
      if (!browserGone && !regionClosedOverBrowser) return
      if (state !== "visible") ctx.layout.open(`${ctx.id}:main`, session)
    })
  },
  main(ctx) {
    let diskCache: { t: number; data: { diskPct: number; diskQueue: number } } | undefined
    ctx.provide(BasaltMetrics, {
      get: async (input) => {
        // input.url is the routed provider's baseURL; only loopback origins
        // are probed. Returns the first source that answers, normalised by
        // the caller: Basalt/Strata-style /metrics JSON, llama.cpp /slots,
        // or Prometheus text from /metrics.
        let origin: string
        try {
          const u = new URL(input.url)
          if (!["127.0.0.1", "localhost", "::1"].includes(u.hostname)) return {}
          origin = u.origin
        } catch {
          return {}
        }
        const attempt = async (path: string, accept?: string) => {
          const ctl = new AbortController()
          const timer = setTimeout(() => ctl.abort(), 1500)
          try {
            const res = await fetch(`${origin}${path}`, {
              signal: ctl.signal,
              ...(accept ? { headers: { Accept: accept } } : {}),
            })
            return res.ok ? res : undefined
          } catch {
            return undefined
          } finally {
            clearTimeout(timer)
          }
        }
        let result: Record<string, unknown> = {}
        try {
          const r = await attempt("/metrics", "application/json")
          if (r && (r.headers.get("content-type") ?? "").includes("json")) {
            const data = await r.json()
            if (data && typeof data === "object") result = { kind: "json", data }
          }
        } catch {}
        if (Object.keys(result).length === 0) {
          try {
            const r = await attempt("/slots")
            if (r) result = { kind: "slots", data: await r.json() }
          } catch {}
        }
        if (Object.keys(result).length === 0) {
          try {
            const r = await attempt("/metrics", "text/plain")
            if (r) {
              const text = await r.text()
              if (text.includes("tok_s") || text.includes("tokens"))
                result = { kind: "prometheus", text }
            }
          } catch {}
        }
        // Windows disk active time (Task Manager's "active time"): computed as
        // 100 - PercentIdleTime because PercentDiskTime is unreliable on NVMe
        // (often stuck at 0 while the disk is saturated). A cold WMI probe can
        // exceed the 4s timeout, so on failure the last good sample keeps
        // flowing for a grace period instead of dropping to the MB/s fallback.
        let diskPct = -1
        let diskQueue = -1
        if (process.platform === "win32") {
          const now = Date.now()
          if (diskCache && now - diskCache.t < 2000) {
            diskPct = diskCache.data.diskPct
            diskQueue = diskCache.data.diskQueue
          } else {
            try {
              const { execFile } = await import("node:child_process")
              const stdout = await new Promise<string>((resolve) => {
                execFile(
                  "powershell.exe",
                  [
                    "-NoProfile",
                    "-NonInteractive",
                    "-Command",
                    "(Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk | Where-Object Name -eq '_Total' | Select-Object PercentIdleTime,PercentDiskTime,CurrentDiskQueueLength | ConvertTo-Json -Compress)",
                  ],
                  { timeout: 4000, windowsHide: true },
                  (err, out) => resolve(err ? "" : out),
                )
              })
              const j = JSON.parse(stdout) as {
                PercentIdleTime?: unknown
                PercentDiskTime?: unknown
                CurrentDiskQueueLength?: unknown
              }
              const idle = typeof j.PercentIdleTime === "number" ? j.PercentIdleTime : -1
              if (idle >= 0 && idle <= 100) diskPct = Math.max(0, Math.min(100, 100 - idle))
              else if (typeof j.PercentDiskTime === "number")
                diskPct = Math.max(0, Math.min(100, j.PercentDiskTime))
              diskQueue =
                typeof j.CurrentDiskQueueLength === "number" ? j.CurrentDiskQueueLength : -1
              if (diskPct >= 0) diskCache = { t: Date.now(), data: { diskPct, diskQueue } }
            } catch {}
            if (diskPct < 0 && diskCache && Date.now() - diskCache.t < 15000) {
              diskPct = diskCache.data.diskPct
              diskQueue = diskCache.data.diskQueue
            }
          }
        }
        return { ...result, diskPct, diskQueue }
      },
    })
  },
})
