import type { EngineInterface, Register, RenderComponent, ResolveInput } from 'claude-code'
import { OPEN_TIMEOUT_MS } from './constants'
import { Programs } from './converters'
import { exportPicture, type ExportContext } from './export'
import { id8 } from './model'
import { act, autoStartPage, openPageOutside, resumePage, visualCommand } from './places/actions'
import { cardBody, cardRow, type CardKit } from './places/card'
import { addressOf, announceText, commandBody, copyAddress, copyLabel, openAddress, openLabel, pageRowBody } from './places/command'
import { cardState, endTurn, settleShow } from './places/cards'
import { paneState } from './places/gallery'
import { refreshPage } from './places/page'
import { paneBody } from './places/pane'
import { PlacesMemory, type PlacesIO } from './places/port'
import { drawsSvg, type SvgSurface } from './places/surface'
import { COMMAND, COMMAND_HINT_SESSION, PANE_ID, PANE_TITLE } from './places/texts'
import { readTheme } from './projecttheme'
import { refusalPrefix } from './result'
import { existsProbe, onPath, PATH_TOOLS } from './session/focus'
import {
  both, launchWindow, listDue, MAIN, onListed, onReport, onRequest, onSpawn, onTool, onToolEnd, onToolResult, onWindow,
  RESULT_TOOLS, SESSION_TOOL_NAME, type ToolAnswer, tokensOf,
} from './session/measure'
import { askDialog } from './session/dialog'
import { pageClients, sessionEvent } from './session/events'
import { LABELS } from './session/labels'
import { afterList, afterRequest, armLimits, atLoad } from './session/limits'
import { checkAsked, checkNarrator, NARRATED_OPS, onMainCall, turnCommand } from './session/narrator'
import type { DeliveryPort, NarratorPort, SessionIO } from './session/port'
import type { AgentNode } from './session/types'
import {
  agentRemindAnswer, briefPrompt, keeperBrief, keeperReminder, mapHintAnswer, markAgentHinted, markMapHinted, markReminded, withEnded,
} from './session/remind'
import { requestRender } from './session/render'
import { turnEnded, turnStarted } from './session/requests'
import { announceWay, hostStateOf, setStripClosed, surfaceSign } from './session/start'
import { SessionMemory } from './session/state'
import { runningAddress, stripPresses, stripView } from './session/strip'
import { SUMMARY_TOOL, summaryCard, summaryDue } from './session/summary'
import { summaryBody } from './session/summarybody'
import { stripBody } from './session/stripbody'
import { internalText, runOp, SESSION_TOOL } from './session/tool'
import { onCommandSkill, onUse } from './session/use'
import { show } from './show'
import { skillAsk, SkillAskMemory, type SkillAskPort } from './skillask'
import { Chains, firstLine, type Folder, type HostIO, messageOf, openFolder, orMissing, readOrMissing } from './store'
import { SHOW_NAME, type StreamEntry, writtenInput } from './streams'
import { EXPORT_TOOL, SHOW_TOOL } from './tools'

// [PL_VIS_P6] [PL_VIS_P7] [PL_VIS_P8] [PL_VIS_P9] Binding only: the tools `show` (answered at `tool.call`,
// [SP_VIS_02_01]) and `export` (answered at `tool.run`, after the host's permission check,
// [SP_VIS_DEC_10]), the streams of `show` (`turn.step`, `turn.complete`, [SP_VIS_02_06]), the card under a
// `show` row and the pane (`ui.render`, [SP_VIS_02_12], [SP_VIS_02_13]), the command `/visual`
// ([SP_VIS_02_17]), the page server's process and session check ([SP_VIS_02_15], [SP_VIS_02_18]), and the
// ports bound to `$`. The logic lives in show.ts, export.ts, converters.ts, store.ts, streams.ts and places/
// (rule STRUCT-02).
// [PL_SESS_P1] [PL_SESS_P2] [PL_SESS_P3] [PL_SESS_P4] [SP_SESS_01_03] The session view part, when
// `userConfig.sessionView` is on: the tool `session_view` (registered at `session.start`, answered at
// `tool.call`), the loading of the session's state and maps, the measurement (branches of the matcherless hooks
// `turn.start`, `turn.step`, `turn.complete`; the hooks `agent.spawn`, `agent.report` and a matcherless
// `tool.call`, which also marks the focus of a call's path and carries the reminder to the keeper), the
// narrator's check points and its port on `$` of `session.start`; its logic lives in session/.
// [PL_SESS_P7] The render of the session snapshot and the strip, planned on the port of `session.start`, and the
// strip above the prompt (`ui.render` of `AbovePrompt`).
// [PL_SESS_P10] The main agent's `AskUserQuestion` as a dialog on the page (`tool.call`, session/dialog.ts).

/** The module's memory: prepared session folders, installed programs, the write chains, the places' memory. */
const prepared = new Set<string>()
const programs = new Programs()
const chains = new Chains()
const mem = new PlacesMemory()
/** [SP_SESS_01_08] The session view part's memory: the loaded session's state, its chain and write queues. */
const sess = new SessionMemory()
/** [SP_VIS_02_15] The places' port of `session.start`: the page server's loop lives on it (PageHost.loop). */
let lifePlaces: PlacesIO | null = null
/** [SP_SESS_02_04] The narrator's port of `session.start`: its calls and timer outlive the hook that asked (plugin-hooks 121). */
let lifeNarrator: NarratorPort | null = null
/** [SP_SESS_02_16] The session view part is on (`userConfig.sessionView`, read once per load of the module): `show` and `export` validate with it. */
let sessionPart = false

/** [SP_VIS_02_24] The sessions whose first `show` was checked for the picture-choice skill, in this host process. */
const skillAsked = new SkillAskMemory()

/** [SP_VIS_02_24] [SP_VIS_DEC_22] SkillAsk's port: the session and the rows of the main conversation, read at the call. */
function skillAskPort($: EngineInterface): SkillAskPort {
  return { session: () => $.session.id(), rows: () => $.session.messages(), debug: text => $.ui.log(text, { to: 'debug' }) }
}

/** [SP_VIS_01_04] The host's file system and commands as the tools use them. */
function hostIO($: EngineInterface): HostIO {
  return {
    read: (path, head) => readOrMissing(
      () => (head === undefined ? $.fs.read(path) : $.fs.read(path, { length: head })).then(text => (typeof text === 'string' ? text : null)),
      () => $.fs.exists(path),
    ),
    write: (path, text) => $.fs.write(path, text),
    stat: path => orMissing(() => $.fs.stat(path).then(st => ({ mtime: st.mtimeMs, size: st.size })), () => $.fs.exists(path)),
    list: dir => $.fs.list(dir).then(entries => entries.map(entry => entry.name), () => []),
    run: async (argv, options) => {
      const r = await $.process.run(argv, options)
      return { exitCode: r.exitCode, stdout: r.stdout, stderr: r.stderr, truncated: r.isStdoutTruncated }
    },
    now: () => Date.now(),
    debug: text => $.ui.log(text, { to: 'debug' }),
  }
}

/** [SP_VIS_03_03] The project root: `$.session.root()`, never the shell's cwd (rule STRUCT-03). */
async function projectRoot($: EngineInterface): Promise<string | undefined> {
  return $.session.root().catch(() => undefined)
}

/** The context of one operation: the session folder is taken once (rule CONC-01); `signal` is a tool call's `next.signal`. */
function contextOf($: EngineInterface, signal: AbortSignal): ExportContext {
  const io = hostIO($)
  let folder: ReturnType<ExportContext['folder']> | null = null
  return {
    io,
    folder: () => (folder ??= (async () => openFolder(io, await $.env.get('HOME'), await $.session.id(), prepared))()
      .catch((err: unknown) => ({ reason: `the session folder is unknown: ${err instanceof Error ? err.message : String(err)}` }))),
    programs,
    chains,
    aborted: () => signal.aborted,
    root: () => projectRoot($),
    sessionOn: sessionPart,
    // [SP_VIS_02_21] The project theme: the module's one ThemeMemory (the places' memory holds it), root and session.
    theme: { memory: mem.themes, root: () => projectRoot($), session: () => $.session.id() },
  }
}

/**
 * [PL_SESS_P1] [PL_SESS_P2] The session view part's port: the host and the session folder, taken once per
 * operation (rule CONC-01), the host's agents and the page's connections (the module's counter).
 */
function sessionIO($: EngineInterface): SessionIO {
  let folder: Promise<Folder> | null = null
  const io = hostIO($)
  return {
    host: io,
    folder: () => (folder ??= (async () => openFolder(io, await $.env.get('HOME'), await $.session.id(), prepared))()
      .catch((err: unknown) => ({ reason: `the session folder is unknown: ${err instanceof Error ? err.message : String(err)}` }))),
    agents: async () => (await $.agent.list()).map(agent => ({ id: agent.id, status: agent.status })),
    clients: () => sess.clients,
    root: () => projectRoot($),
    exists: path => $.fs.exists(path),
    mtime: path => $.fs.stat(path).then(stat => stat.mtimeMs, () => null),
    page: () => {
      const run = mem.page.run
      return { status: run?.record.status ?? 'none', dir: run?.dir ?? null, address: run?.address ?? null }
    },
    redraw: () => $.ui.invalidate('ui.render'),
    after: (ms, fn) => {
      $.clock.after(ms, fn)
    },
    theme: async () => (await readTheme(io, mem.themes, await projectRoot($))).theme,
  }
}

/**
 * [SP_SESS_02_04] The narrator's port: files, clock and debug log, one completion of sonnet (never rejects: a
 * refusal, a timeout or a thrown call is `failed` with its reason) and a deferred action.
 */
function narratorPort($: EngineInterface): NarratorPort {
  return {
    host: hostIO($),
    complete: async (prompt, timeoutMs, maxTokens) => {
      try {
        const r = await $.model.complete({ model: 'sonnet', prompt, timeoutMs, maxTokens })
        return r.isAnswered ? { text: r.text } : { failed: r.reason }
      } catch (err) {
        return { failed: err instanceof Error ? err.message : String(err) }
      }
    },
    after: (ms, fn) => {
      $.clock.after(ms, fn)
    },
  }
}

/**
 * [SP_SESS_02_20] The delivery's port of page requests: the prompt (`$.prompt.submit`, a refusal is its `drop`) and
 * the timer. Bound to `$` of `session.start`: the delivery outlives the hook or the page event that planned it.
 */
function deliveryPort($: EngineInterface): DeliveryPort {
  return {
    host: hostIO($),
    submit: async text => {
      const r = await $.prompt.submit({ text })
      return r.drop === undefined ? {} : { drop: r.drop }
    },
    after: (ms, fn) => {
      $.clock.after(ms, fn)
    },
  }
}

/** [SP_SESS_02_04] A check point of the narrator, on the port of `session.start` when there is one. */
function narrate($: EngineInterface): void {
  void checkNarrator(lifeNarrator ?? narratorPort($), sess)
}

/** [SP_SESS_02_04] [SP_SESS_DEC_44] The check after an event of actions: it reads the work only when the call's reaction asked. */
function narrateAsked($: EngineInterface): void {
  void checkAsked(lifeNarrator ?? narratorPort($), sess)
}

/** [SP_SESS_02_03] One debug line for a failure of the part's measurement in a hook (rule ERR-01). */
function measureFailed($: EngineInterface, what: string, err: unknown): void {
  $.ui.log(`visual: session view: ${what} not measured: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
}

/**
 * [SP_SESS_02_06] Reads the session's state on a session start and at each main `turn.start` (where a switch of
 * session shows): a step of the session's chain, queued at once; the narrator's check follows it (work left from
 * before the reload, [SP_SESS_02_04] «Коли», [SP_SESS_02_06] «Відновлення»).
 */
function loadSession($: EngineInterface): void {
  void sess.loadFrom(sessionIO($))
  narrate($)
}

/** [SP_SESS_02_27] [SP_SESS_DEC_32] At the module's load: a load in `idle` raises no `session.state`, the host's own record fills the gap. */
function readHostState($: EngineInterface): void {
  $.session.info().then(info => sess.loadHost(info.state, Date.now())).catch((err: unknown) => $.ui.log(`visual: session state not read: ${messageOf(err)}`, { to: 'debug' }))
}

/** [SP_SESS_02_35] At the module's load: the host still holds the process's last limits; a step of the chain, after the state is read. */
function readLimits($: EngineInterface): void {
  const io = sessionIO($)
  $.session.usage()
    .then(u => sess.react(io, (s, m) => m.setLimits(atLoad(m.limits, u.rateLimits, s.measure.context?.at ?? null, io.host.now()))))
    .catch((err: unknown) => measureFailed($, 'the plan limits', err))
}

/** [SP_VIS_02_14] The places' port bound to `$`; a redraw also queues the page's snapshot ([SP_VIS_02_15]). */
function placesIO($: EngineInterface): PlacesIO {
  const io: PlacesIO = {
    context: signal => contextOf($, signal ?? new AbortController().signal),
    root: () => projectRoot($),
    invalidate: () => {
      $.ui.invalidate('ui.render')
      refreshPage(io, mem).catch((err: unknown) => {
        $.ui.log(`visual: page snapshot not saved: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
      })
      // [SP_SESS_02_12] A change of the page server (its start, its end) draws the session snapshot and the strip again.
      if (sessionPart) sess.markDue()
    },
    openPane: async () => {
      // A rejection (the pane held by another mod, review of phase 8, F4) is the port's `placed: false`.
      try {
        const opened = await $.ui.open({ id: PANE_ID, title: PANE_TITLE })
        return opened.isPlaced ? { placed: true } : { placed: false, reason: opened.reason }
      } catch (err) {
        return { placed: false, reason: firstLine(messageOf(err)) || 'the host refused' }
      }
    },
    submit: async text => {
      const r = await $.prompt.submit({ text })
      return r.drop === undefined ? {} : { drop: r.drop }
    },
    platform: async () => {
      const info = await $.session.info()
      return { platform: info.platform ?? 'unknown', hosted: info.isHosted === true }
    },
    run: async argv => {
      try {
        const r = await $.process.run(argv, { timeoutMs: OPEN_TIMEOUT_MS })
        return r.exitCode === 0 ? { ok: true } : { ok: false, reason: firstLine(r.stderr) || `exit ${r.exitCode}` }
      } catch (err) {
        return { ok: false, reason: firstLine(messageOf(err)) || 'the host refused' }
      }
    },
    copy: async (text, surface) => {
      try {
        const r = await $.ui.copy({ text, surface })
        return r.isCopied ? { copied: true } : { copied: false, reason: r.reason }
      } catch (err) {
        return { copied: false, reason: firstLine(messageOf(err)) || 'the host refused' }
      }
    },
    fill: async text => {
      const r = await $.prompt.fill({ text, mode: 'append' })
      return r.isFilled ? { filled: true } : { filled: false, reason: r.refusal ?? 'the prompt box did not take the draft' }
    },
    later: (ms, fn) => {
      $.clock.after(ms, fn)
    },
    now: () => Date.now(),
    debug: text => $.ui.log(text, { to: 'debug' }),
    tell: text => $.ui.log(text),
    page: {
      spawn: argv => $.process.spawn({ argv }),
      root: $.plugin.root,
      random: () => crypto.getRandomValues(new Uint8Array(16)),
      loop: () => lifePlaces ?? io,
    },
  }
  if (sessionPart) {
    // [SP_SESS_02_16] The page's connections feed the part's count: the narrator's check, the strip and the snapshot.
    io.onClients = count => pageClients(lifeNarrator ?? narratorPort($), sess, count)
    // [SP_SESS_02_18] The page's `sess.*` events; with the part off the places skip them.
    io.session = event => sessionEvent(sessionIO($), sess, event)
    // [SP_SESS_02_28] The address of a start nobody asked for, in the chat.
    io.announce = address => announceAddress($, address)
    // [SP_SESS_02_15] `/visual strip`.
    io.showStrip = () => stripClosed($, false)
  }
  return io
}

/**
 * [SP_SESS_02_28] The page's address in the chat, unseen by the model: the mod's row `visual.page` where the surface is
 * the terminal (it draws `Open` and `Copy`), else a log line. A row a plugin above refused (`deny`) is not shown.
 * Never rejects.
 */
async function announceAddress($: EngineInterface, address: string): Promise<{ shown: true } | { shown: false; reason: string }> {
  const text = announceText(address)
  try {
    if (announceWay(sess.surface) === 'row') {
      const appended = await $.session.append({ message: { type: 'system', name: 'visual.page', content: [{ type: 'text', text }], data: { address } } })
      if (appended.deny !== undefined) return { shown: false, reason: firstLine(appended.deny) || 'refused' }
    } else {
      $.ui.log(text)
    }
    return { shown: true }
  } catch (err) {
    return { shown: false, reason: firstLine(messageOf(err)) || 'the host refused' }
  }
}

/** [SP_SESS_02_15] Closes the strip for the session or shows it again: a change on the session's chain, then a redraw. */
async function stripClosed($: EngineInterface, closed: boolean): Promise<boolean> {
  const ran = await sess.react(sessionIO($), setStripClosed(closed))
  $.ui.invalidate('ui.render')
  return ran
}

/** [SP_SESS_02_28] A sign of a surface: the part's own start of the page, once per session folder (session/start.ts). */
function signSurface($: EngineInterface, surface: string | null | undefined): void {
  const io = sessionIO($)
  void surfaceSign(sess, surface, {
    folder: () => io.folder(),
    start: dir => autoStartPage(lifePlaces ?? placesIO($), mem, dir),
    debug: text => $.ui.log(text, { to: 'debug' }),
  })
}

/** [SP_VIS_02_18] The page's session check; a failure leaves one debug line (rule ERR-01). */
function checkPage($: EngineInterface): void {
  resumePage(placesIO($), mem).catch((err: unknown) => {
    $.ui.log(`visual: page session check failed: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
  })
}

/** [SP_VIS_02_11] A request on a surface that draws `Svg` (drawsSvg), narrowed so its table has `Svg`. */
function onSvgSurface(e: ResolveInput): e is ResolveInput<RenderComponent, SvgSurface> {
  return drawsSvg(e.surface)
}

/** [SP_VIS_02_11] The elements a card and the pane draw with: `Svg` only where the surface draws it. */
function kitOf($: EngineInterface, e: ResolveInput): CardKit {
  if (onSvgSurface(e)) {
    const { Box, Text, Button, Markdown, Code, Input, Select, Svg } = $.ui.resolve(e)
    return { Box, Text, Button, Markdown, Code, Input, Select, Svg }
  }
  const { Box, Text, Button, Markdown, Code, Input, Select } = $.ui.resolve(e)
  return { Box, Text, Button, Markdown, Code, Input, Select, terminal: e.surface === 'terminal' }
}

/** [SP_VIS_02_14] A press: the work starts and the handler returns; a failure leaves one debug line (rule ERR-01). */
function pressOf($: EngineInterface): (action: Parameters<typeof act>[2]) => void {
  const io = placesIO($)
  return action => {
    act(io, mem, action).catch((err: unknown) => {
      $.ui.log(`visual: ${action.kind} failed: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
    })
  }
}

export const register: Register = (on, options) => {
  // [SP_SESS_01_03] Read once per load of the module; off, the part registers nothing and writes nothing.
  const sessionOn = options.sessionView === true
  sessionPart = sessionOn

  on('session.start', async ($, e, next) => {
    lifePlaces = placesIO($)
    if (sessionOn) {
      lifeNarrator = narratorPort($)
      // [SP_SESS_02_12] The render's timer outlives the hook that marked the snapshot due (plugin-hooks 121).
      const life = sessionIO($)
      sess.wake = () => requestRender(life, sess)
      // [SP_SESS_02_35] The timer that draws an idle page again when the limits' view changes with time.
      sess.armLimits = () => armLimits(life, sess)
      // [SP_SESS_02_20] The prompt of page requests and its timer.
      sess.deliver = deliveryPort($)
    }
    try {
      await $.tool.register(SHOW_TOOL)
      await $.tool.register(EXPORT_TOOL)
      // [SP_SESS_02_23] With the part on, `/visual` also takes `level <level>`, which runs mid-turn: a lower level acts at once.
      await $.command.register(sessionOn ? { ...COMMAND, argumentHint: COMMAND_HINT_SESSION, immediate: true } : { ...COMMAND })
      if (sessionOn) await $.tool.register(SESSION_TOOL)
    } catch (err) {
      $.ui.log(`visual: tools or command not registered: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
    }
    checkPage($)
    if (sessionOn) {
      loadSession($)
      readHostState($)
      readLimits($)
      // [SP_SESS_02_28] The terminal names its surface at the start; VS Code and the SDK name none (the strip's hook does).
      signSurface($, e.surface)
    }
    return next(e)
  })

  // [SP_SESS_02_27] The host's session state: busy, waiting on the person (and why), idle. Module memory only; the
  // snapshot and the strip are drawn again.
  if (sessionOn) {
    on('session.state', async ($, e, next) => {
      sess.host = hostStateOf(e, Date.now())
      sess.markDue()
      return next(e)
    })
  }

  // [SP_SESS_02_35] The plan's limits as the host measures them: after a main turn and when a window moved a whole point.
  if (sessionOn) {
    on('session.measure', async ($, e, next) => {
      const io = sessionIO($)
      const now = io.host.now()
      void sess.react(io, (_, m) => m.setLimits(afterList(m.limits, e.rateLimits, now)))
      return next(e)
    })
  }

  // [SP_VIS_02_18] [SP_SESS_02_06] `/clear` and `/resume` raise no `session.start`: the main agent's turn checks the session.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      checkPage($)
      if (sessionOn) loadSession($)
    }
    // [SP_SESS_02_03] After the load above on the same chain: the turn, the node, the activity.
    if (sessionOn) {
      const io = sessionIO($)
      const agent = e.agentId ?? MAIN
      const now = io.host.now()
      // [SP_SESS_02_04] A command's request waits for the host's list before the reaction, so the turn's reactions
      // stay in the chain in the order of the events (bounded by COMMAND_LIST_MS).
      // [SP_SESS_02_36] [SP_SESS_DEC_59] The same answer of the list says whether the command counts as a skill.
      const command = agent === MAIN ? await turnCommand(io, () => $.command.list(), e.text) : { request: e.text, skill: null }
      // [SP_SESS_02_20] The main agent's turn takes the page requests whose marker its text holds.
      void sess.react(io, (s, m) => both(
        turnStarted(s, m, agent, e.turnId, e.text, now, command.request),
        onCommandSkill(s, command.skill, text => io.host.debug(text)),
      ))
    }
    return next(e)
  })

  // [SP_SESS_02_03] [SP_SESS_02_05] Every agent's call is measured, and the main agent's answer may carry the
  // reminder. A plugin's registrations nest in order, the first outermost (host types 2.1.331, `on`): this hook
  // stands outside the hook of `show`, which answers without `next`, so a call of `show` is measured here once.
  // The hook waits for no write: the reaction is a step of the session's chain.
  if (sessionOn) {
    on('tool.call', async ($, e, next) => {
      // A string: the task tools (`TaskCreate`, `TaskUpdate`) are not in the typed list of the host's tools.
      const tool: string = e.tool
      if (tool === SESSION_TOOL_NAME) return next(e)
      const io = sessionIO($)
      const agent = typeof e.agentId === 'string' ? e.agentId : MAIN
      const input = e as Record<string, unknown>
      const now = io.host.now()
      // [SP_SESS_02_14] A `Write` creates or changes: whether its file is there is asked before the call.
      const probe = existsProbe(tool, input)
      const existed = probe === null ? null : await io.exists(probe).catch((err: unknown) => {
        measureFailed($, `${tool} (is the file there)`, err)
        return null
      })
      const paths = PATH_TOOLS.has(tool)
      // [SP_SESS_02_04] [SP_SESS_DEC_44] After the call's action note: the event of actions of the main agent, when due.
      // [SP_SESS_02_03] [SP_SESS_DEC_53] The launch window, on the chain before the call goes on: the `session_view`
      // change that follows a launch sees it in order with the subagent's node.
      void sess.react(io, (s, m) => {
        launchWindow(m, agent, tool, now)
        // [SP_SESS_02_36] After the call's counts: its tool name, file and skill, by the stage they went to.
        const counted = both(onTool(s, agent, tool, input, now), onUse(s, agent, tool, input, m.maps?.root ?? null, text => io.host.debug(text)))
        return both(both(counted, onPath(s, m.maps, agent, tool, input, existed, now)), onMainCall(s, m, agent, now))
      }, false, paths)
      if (agent === MAIN) narrateAsked($)
      const res = await next(e)
      // [SP_SESS_02_30] The call's action note ends, for every agent.
      const ended = io.host.now()
      void sess.react(io, s => onToolEnd(s, agent, tool, input, res as ToolAnswer, ended))
      if (agent !== MAIN) {
        // [SP_SESS_02_05] [SP_SESS_DEC_35] A subagent without a plan: one reminder, the module's mark set at once.
        try {
          const reminded = agentRemindAnswer(res, sess.state, agent, sess.agentHinted)
          if (reminded === null) return res
          sess.agentHinted.add(agent)
          void sess.react(io, s => markAgentHinted(s, agent))
          return reminded
        } catch (err) {
          measureFailed($, tool, err)
          return res
        }
      }
      try {
        if (RESULT_TOOLS.has(tool)) {
          const at = io.host.now()
          void sess.react(io, s => onToolResult(s, agent, tool, input, res as ToolAnswer, at))
        }
        // [SP_SESS_02_05] [SP_SESS_DEC_52] [C_SESS_DEC_35] The keeper's events and the reminder (by events with an open
        // plan, «no plan» without one): `remindAt` is set at once, so two close calls never both carry it.
        const at = io.host.now()
        const { reminded, events } = keeperReminder(sess.keeperEvents, sess.state, sess.remindAt, tool, agent, input, res as typeof res & ToolAnswer, at)
        sess.keeperEvents = events
        if (reminded !== null) {
          sess.remindAt = at
          void sess.react(io, s => markReminded(s, at))
        }
        // [SP_SESS_02_25] The hint about a missing project map, once per session; it may go beside the reminder.
        const answer = reminded?.answer ?? res
        const hinted = mapHintAnswer(tool, answer, sess.state, {
          clients: io.clients(), project: sess.project, maps: sess.maps, dir: sess.dir, hintDir: sess.mapHintDir,
        })
        if (hinted === null) return answer
        sess.mapHintDir = sess.dir
        void sess.react(io, s => markMapHinted(s, at))
        return hinted
      } catch (err) {
        measureFailed($, tool, err)
        return res
      }
    }).catch(($, e, next) => {
      $.ui.log(`visual: session view: tool.call hook failed: ${next.error.kind}`, { to: 'debug' })
      return next(e)
    })
  }

  // [SP_SESS_02_01] `session_view` answers itself, ahead of the permission check, as `show` does: it writes only
  // into the mod's session folder, nothing into the project ([SP_VIS_DEC_10]). A refusal is an error result.
  if (sessionOn) {
    on('tool.call', { tool: 'mcp__visual__session_view' }, async ($, e, next) => {
      const out = await runOp(sessionIO($), sess, e as Record<string, unknown>, () => next.signal.aborted)
      // [SP_SESS_02_04] «Коли»: a check point after `plan`, `stage` and `note`.
      if (NARRATED_OPS.has(String(e.op))) narrate($)
      return out.refused ? { deny: out.text } : { result: out.text }
    }).catch(($, e, next) => ({ deny: internalText(e, next.error.kind) }))
  }

  // [SP_SESS_02_22] The main agent's choice dialog: written as a dialog of the view, then the host's dialog opens
  // (`next(e)`); with a race the page's answer may come first. The time the hook waits on `next` is not its own
  // (plugin-hooks 100); its own wait for the chain stays within the budget it is given. A failure passes the call on.
  if (sessionOn) {
    on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
      const guard = { remainingMs: () => next.budget.remainingMs, aborted: () => next.signal.aborted }
      return askDialog(sessionIO($), sess, { toolUseId: e.tool_use_id, agentId: e.agentId, questions: e.questions }, () => next(e), guard)
    }).catch(($, e, next) => {
      $.ui.log(`visual: session view: dialog hook failed: ${next.error.kind}`, { to: 'debug' })
      return next(e)
    })
  }

  // [SP_VIS_02_01] `show` answers itself, ahead of the permission check: it writes nothing into the project.
  on('tool.call', { tool: 'mcp__visual__show' }, async ($, e, next) => {
    const t0 = performance.now()
    const io = placesIO($)
    const stream = mem.streams.get(e.tool_use_id)
    if (stream) stream.called = true
    const input = e as Record<string, unknown>
    // [SP_VIS_04_01] The stream goes whatever the call gives, a thrown `internal` too: the card then reads the output.
    try {
      const out = await show({ id: e.tool_use_id, input, startedAt: stream?.startedAt, view: stream?.view, written: writtenInput(stream), openPane: () => io.openPane() }, io.context(next.signal))
      settleShow(io, mem, e.tool_use_id, input, out, next.signal.aborted)
      $.ui.log(`visual: show vis:${id8(e.tool_use_id)} ${out.record?.stage ?? 'refused'} in ${Math.round(performance.now() - t0)} ms`, { to: 'debug' })
      // [SP_VIS_02_24] The main agent's first show of a session without the skill: one line in the answer's context.
      const ask = e.agentId === undefined ? await skillAsk(skillAsked, skillAskPort($)) : undefined
      return ask === undefined ? { result: out.text } : { result: out.text, context: [ask] }
    } finally {
      mem.streams.delete(e.tool_use_id)
      io.invalidate()
    }
  }).catch(($, e, next) => ({ result: `${refusalPrefix('drawn')}internal: ${next.error.kind}` }))

  // [SP_VIS_02_06] The main agent's chunks: `show` streams are recorded; the cards draw them on a redraw.
  on('turn.step', async function* ($, e, next) {
    const stream = next(e)
    const open = new Map<number, StreamEntry>()
    for await (const chunk of stream) {
      // Recorded before the host takes the chunk, so a render of its row already finds the stream.
      const due = e.agentId === undefined && mem.streams.chunk(open, chunk, Date.now())
      yield chunk
      if (due) $.ui.invalidate('ui.render')
    }
    const result = await stream.result
    // [SP_SESS_02_03] The end of a request with `usage`: its tokens, by the stage active at its end.
    if (sessionOn) {
      try {
        const usage = tokensOf(result.usage)
        if (usage) {
          const io = sessionIO($)
          const agent = e.agentId ?? MAIN
          const now = io.host.now()
          void sess.react(io, (s, m) => {
            // [SP_SESS_02_35] The host's limits are as fresh as this answer.
            m.setLimits(afterRequest(m.limits, now))
            return onRequest(s, agent, usage, now)
          })
        }
      } catch (err) {
        measureFailed($, 'a request', err)
      }
    }
    return result
  })

  // [SP_VIS_04_01] A turn of the main agent ended: its streams with no call become `interrupted` records.
  // [SP_SESS_02_03] [SP_SESS_02_06] The turn's time; the main agent's end writes `measure.json` and, while the
  // page is open, reads the host's list for the background agents ([SP_SESS_DEC_05]).
  on('turn.complete', async ($, e, next) => {
    if (sessionOn) {
      const io = sessionIO($)
      const agent = e.agentId ?? MAIN
      const now = io.host.now()
      // [SP_SESS_02_20] The main agent's end: taken requests are done; the held ones go unless the person stopped the turn.
      void sess.react(io, (s, m) => turnEnded(s, m, agent, e.turnId, e.durationMs, e.isAborted, now), agent === MAIN)
        // [SP_SESS_02_38] The main agent's turn end draws the summary cards again: they read the state.
        .then(() => {
          if (agent === MAIN && summaryDue(sess.state.view)) io.redraw()
        })
        .catch((err: unknown) => $.ui.log(`visual: session view: summary cards not drawn again: ${firstLine(messageOf(err))}`, { to: 'debug' }))
      // [SP_SESS_02_04] «Коли»: a check point at each main agent's turn end, after its reaction.
      if (agent === MAIN) narrate($)
      // [SP_SESS_02_03] [SP_SESS_DEC_36] The model's window of the main agent's context, read outside the chain.
      if (agent === MAIN) {
        $.session.usage()
          .then(u => sess.react(io, (s, m) => {
            // [SP_SESS_02_35] The same answer holds the plan's limits.
            m.setLimits(afterList(m.limits, u.rateLimits, io.host.now()))
            return onWindow(s, u.context.window, io.host.now())
          }))
          .catch((err: unknown) => measureFailed($, 'the context window and the limits', err))
      }
      if (listDue(agent)) {
        // Flushed too: the statuses of the turn's end go to disk with it (§02_06).
        io.agents()
          .then(async list => {
            // [SP_SESS_02_29] [SP_SESS_DEC_45] A final status closes the agent's plan, its reasons in the page's language.
            await sess.react(io, (s, m) => {
              // [SP_SESS_02_05] [SP_SESS_DEC_52] A background agent's end from the list is the keeper's event.
              const ended: AgentNode[] = []
              const at = io.host.now()
              const changed = onListed(s, list, at, LABELS[m.lang].closed, ended)
              sess.keeperEvents = withEnded(sess.keeperEvents, ended, at)
              return changed
            }, true)
            // [SP_SESS_02_04] «Коли»: a background agent's final status from the host's list is a check point.
            narrate($)
          })
          .catch((err: unknown) => measureFailed($, 'the agent list', err))
      }
    }
    if (e.agentId === undefined) {
      await endTurn(placesIO($), mem).catch((err: unknown) => {
        $.ui.log(`visual: interrupted records not saved: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
      })
    }
    return next(e)
  })

  // [SP_SESS_02_05] [SP_SESS_DEC_43] [SP_SESS_DEC_52] The keeper's brief line: while the keeper's plan is not open
  // (none, or a finished one: then the line asks for a new plan), the person's prompt carries the request to declare
  // it (`context`, unseen by the person). A failure leaves
  // one debug line and passes the prompt on unchanged (rule ERR-01).
  if (sessionOn) {
    on('prompt.submit', async ($, e, next) => {
      let context: string[] | null = null
      try {
        // Rule CONC-01: the prompt's own session folder (after `/clear` or `/resume` the loaded state is the old one).
        // [SP_SESS_DEC_52] The page open or not: the plan is the agent's own working list.
        const folder = await sessionIO($).folder()
        context = keeperBrief(e, sess.state, 'dir' in folder ? folder.dir : null, sess.dir)
      } catch (err) {
        measureFailed($, 'prompt.submit', err)
      }
      return next(context === null ? e : { ...e, context })
    }).catch(($, e, next) => {
      $.ui.log(`visual: session view: prompt.submit hook failed: ${next.error.kind}`, { to: 'debug' })
      return next(e)
    })
  }

  // [SP_SESS_02_03] «Поява субагента»: `agent.spawn` resolves once the subagent started (its `turn.start` came
  // first); the node gets its parent, type and description. `agent.report`: its final status. The subagent's launch
  // prompt gets the brief line, the page open or not (SP_SESS_02_05, SP_SESS_DEC_35 C, SP_SESS_DEC_52).
  if (sessionOn) {
    on('agent.spawn', async ($, e, next) => {
      const prompt = briefPrompt(e.prompt, e.resume !== undefined)
      const r = await next(prompt === null ? e : { ...e, prompt })
      try {
        const id = r.agentId
        if (typeof id === 'string' && id !== '') {
          const io = sessionIO($)
          const now = io.host.now()
          void sess.react(io, s => onSpawn(s, id, e, now))
          // [SP_SESS_02_04] «Коли»: the launch's event is a check point of the narrator.
          narrate($)
        }
      } catch (err) {
        measureFailed($, 'agent.spawn', err)
      }
      return r
    }).catch(($, e, next) => {
      $.ui.log(`visual: session view: agent.spawn hook failed: ${next.error.kind}`, { to: 'debug' })
      return next(e)
    })

    on('agent.report', async ($, e, next) => {
      try {
        const io = sessionIO($)
        const now = io.host.now()
        // [SP_SESS_02_29] [SP_SESS_DEC_45] The report closes the agent's plan, its reasons in the page's language.
        void sess.react(io, (s, m) => {
          // [SP_SESS_02_05] [SP_SESS_DEC_52] The subagent's end is the keeper's event.
          const ended: AgentNode[] = []
          const changed = onReport(s, e, now, LABELS[m.lang].closed, ended)
          sess.keeperEvents = withEnded(sess.keeperEvents, ended, now)
          return changed
        }).then(() => {
          // [SP_SESS_02_38] A subagent's final status: its row of a summary card loses the mark «running».
          if (summaryDue(sess.state.view)) io.redraw()
        }).catch((err: unknown) => $.ui.log(`visual: session view: summary cards not drawn again: ${firstLine(messageOf(err))}`, { to: 'debug' }))
        // [SP_SESS_02_04] «Коли»: the report's event is a check point of the narrator.
        narrate($)
      } catch (err) {
        measureFailed($, 'agent.report', err)
      }
      return next(e)
    }).catch(($, e, next) => {
      $.ui.log(`visual: session view: agent.report hook failed: ${next.error.kind}`, { to: 'debug' })
      return next(e)
    })
  }

  // [SP_VIS_02_12] The card under a `show` row: the host's row, then the card.
  // [SP_SESS_02_38] And the resource summary card under the keeper's call that ended a stage: a look into the loaded
  // state, no file read; a failure leaves the host's row and one debug line (rule ERR-01).
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (sessionOn && e.props.tool === SUMMARY_TOOL) {
      const row = await next(e)
      try {
        const text = summaryCard(sess.state, sess.summaryTexts, e.props.tool_use_id, Date.now(), LABELS[sess.layout.active?.page.lang ?? 'en'])
        if (text === null) return row
        const kit = kitOf($, e)
        return cardRow(kit, row, summaryBody(kit, e.props.tool_use_id, text))
      } catch (err) {
        $.ui.log(`visual: session view: summary card not drawn: ${firstLine(messageOf(err))}`, { to: 'debug' })
        return row
      }
    }
    if (e.props.tool !== SHOW_NAME) return next(e)
    const row = await next(e)
    const state = await cardState(placesIO($), mem, e.props, next.signal, drawsSvg(e.surface))
    const kit = kitOf($, e)
    return cardRow(kit, row, cardBody(kit, state, { act: pressOf($), place: 'card' }))
  })

  // [SP_SESS_02_15] With the part on, the strip above the prompt: the line of the last render, the page's state a link to
  // the page, and its buttons (open the page, copy its address while no tab is connected; close it for the session). The
  // hook first gives the part the sign of a surface ([SP_SESS_02_28]), without waiting.
  if (sessionOn) {
    on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
      signSurface($, e.surface)
      const address = runningAddress(sessionIO($).page(), sess.dir)
      const view = stripView({
        hasSurvey: e.props.hasSurvey, strip: sess.strip, markdown: sess.stripText, closed: sess.state.view.stripClosed === true,
        clients: sess.clients, address, marks: sess.stripMarks, lang: sess.layout.active?.page.lang ?? 'en',
        bodyColumns: e.props.bodyColumns, surface: e.surface,
      })
      if (view === null) return next(e)
      const { Box, Markdown, Button } = $.ui.resolve(e)
      const io = placesIO($)
      return stripBody({ Box, Markdown, Button }, view.markdown, view.buttons, stripPresses({
        openPage: () => openPageOutside(io, mem),
        copy: (text, surface) => io.copy(text, surface),
        close: () => stripClosed($, true),
        redraw: () => $.ui.invalidate('ui.render'),
        debug: text => io.debug(text),
      }, sess.stripMarks, address))
    })
  }

  // [SP_SESS_02_28] The mod's row with the page's address (`visual.page`): the words, the address, `Open` and `Copy`, as
  // the row of a `/visual page` answer.
  if (sessionOn) {
    on('ui.render', { plugin: 'visual', component: 'page' }, async ($, e, next) => {
      const { Box, Markdown, Button } = $.ui.resolve(e)
      return pageRowBody({ Box, Markdown, Button }, e.props as { text?: unknown; data?: unknown }, placesIO($), mem) ?? next(e)
    })
  }

  // [SP_VIS_02_13] The pane `Visualizations`.
  on('ui.render', { component: 'Pane', requestId: PANE_ID }, async ($, e, next) => {
    const io = placesIO($)
    const state = await paneState(io, mem, io.context(), drawsSvg(e.surface))
    return paneBody(kitOf($, e), state, { act: pressOf($), place: 'pane' })
  })

  // [SP_VIS_02_17] `/visual [page | lan | stop]`.
  on('command.run', { command: 'visual' }, async ($, e, next) => ({ text: await visualCommand(placesIO($), mem, e.args) }))

  // [SP_VIS_02_17] [C_VIS_DEC_17] A `/visual` answer with the page's address: its text, `Open` and `Copy`; else the host's row.
  on('ui.render', { component: 'CommandOutput' }, async ($, e, next) => {
    if (e.props.command !== COMMAND.name) return next(e)
    const address = addressOf(e.props.text)
    if (address === null) return next(e)
    const { Box, Markdown, Button } = $.ui.resolve(e)
    const io = placesIO($)
    const fail = (what: string) => (err: unknown) => io.debug(`visual: ${what} failed: ${messageOf(err)}`)
    return commandBody({ Box, Markdown, Button }, e.props.text, { open: openLabel(mem, address), copy: copyLabel(mem, address) }, {
      open: () => void openAddress(io, mem, address).catch(fail('open')),
      copy: surface => void copyAddress(io, mem, address, surface).catch(fail('copy')),
    })
  })

  // [SP_VIS_02_02] [SP_VIS_DEC_10] `export` replaces a file of the project: it answers once the call is allowed.
  on('tool.run', { tool: 'mcp__visual__export' }, async ($, e, next) => {
    const out = await exportPicture({ id: e.tool_use_id, input: e as Record<string, unknown> }, contextOf($, next.signal))
    return { result: out.text }
  }).catch(($, e, next) => ({ result: `${refusalPrefix('exported')}internal: ${next.error.kind}` }))
}
