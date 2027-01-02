// [SP_VIS_02_15] [SP_VIS_04_02] [SP_VIS_01_09] [SP_VIS_01_12] [SP_VIS_01_13] The page from the mod's local
// server: the server's record (`page.json`), its start and stop with the transitions of §04_02, the read
// loop of its lines (`READY`, `EVENT`), the snapshot the server streams (`page/state.json`) and the events
// of the page as actions. The loop runs here over a port (PageHost); `$.process.spawn` is bound in
// register.tsx. The actions an event leads to come in as `onEvent`, so this module imports only a type
// from actions.ts (rule STRUCT-02).

import { LAN_READY_MS, PAGE_EVENT_MAX_BYTES, PAGE_PING_MS, PAGE_POLL_MS, PAGE_READY_MS, viewKindOf, type ViewKind } from '../constants'
import { alternative, textAlternative } from '../draw/alt'
import { id8, isObj } from '../model'
import { contextTheme, type ToolContext } from '../show'
import { nextSeq, noteWritten, queueWrite, SnapshotQueue, writeSnapshotFile } from '../snapshotfile'
import { firstLine, readGallery, readJson, writeJson } from '../store'
import type { Action } from './actions'
import type { ControlView } from './forms'
import { type PaneState, paneState } from './gallery'
import type { GalleryItem, PlacesIO, PlacesMemory } from './port'
import { deviceAsks, devicePaired, lanPlain, type PageStatus } from './texts'

/** [SP_VIS_01_09] The page server's record, `page.json` of the session folder. */
export type PageRecord = {
  port: number
  token: string
  wanted: boolean
  status: PageStatus
  reason: string | null
  startedAt: number | null
  /** [SP_VIS_01_09] [SP_SESS_02_28] The person stopped the page in this session; absent in older records — false. */
  stopped?: boolean
  /** [SP_VIS_01_09] [SP_SESS_02_28] The address the mod already showed the person; absent in older records — null. */
  announced?: string | null
  /**
   * [SP_SESS_01_22] The person opened the page to the local network: the network address last shown, or `''` while none
   * was; null or absent — closed.
   */
  lan?: string | null
}

/** [SP_SESS_01_22] What the server said of its listener in the local network. */
export type PageLan = { address: string; /** [SP_SESS_02_42] Why it is not encrypted. */ plain?: string } | { reason: string }

/**
 * [SP_SESS_02_28] Who asked for a start: `person` (`/visual page`, `open-page`, the strip's `strip-open`) shows the
 * address itself; `auto` (the part's own start, the restore of a `wanted` page) has the mod show it in the chat.
 */
export type StartOrigin = 'person' | 'auto'

/** A piece of the server's output (ProcessSpawnChunk of the host, structurally). */
export type ServerChunk = { stream: 'stdout' | 'stderr'; text: string }

/** [SP_VIS_02_15] The server's output stream: the loop is the child's life; `return()` ends it, `result` tells how it ended. */
export type ServerStream = AsyncIterable<ServerChunk> & {
  return(value?: unknown): Promise<unknown>
  readonly result: Promise<{ code: number | null; signal: string | null }>
}

/** [SP_VIS_02_15] The host as the page uses it. */
export type PageHost = {
  /** `$.process.spawn({ argv })`: rejects its first pull when it cannot start. */
  spawn(argv: readonly string[]): ServerStream
  /** The mod's folder (`$.plugin.root`). */
  root: string
  /** 16 bytes from the host's cryptographic source (`crypto.getRandomValues`). */
  random(): Uint8Array
  /**
   * The port of the session's life (the `$` of `session.start`): a press's `$` (`ui.render`, 30 s of `$`
   * calls in all) or a turn's (`next.signal` aborts with the turn) would end the server's loop early.
   * Absent: the caller's port (the tests).
   */
  loop?(): PlacesIO
}

/** The server of one session folder as this module instance runs it. */
export type PageRun = {
  dir: string
  record: PageRecord
  /** The page's address while `running`; null otherwise. */
  address: string | null
  stream: ServerStream | null
  /** Settles once the run left `starting` (running, failed, stopped). */
  ready: Promise<void>
  settle: () => void
  /** `/visual stop` or a session switch ended it: its loop's end changes nothing. */
  stopped: boolean
  /** [SP_SESS_02_28] Nobody asked for it in person: its address goes to the chat once it runs. */
  announce: boolean
  /** [SP_SESS_01_22] The server's last word on its listener in the local network; null — none yet, or closed. */
  lan: PageLan | null
  /** [SP_SESS_01_22] The number of the opening the snapshot carries: a new one has the server answer again. */
  lanTurn: number
  /** [SP_SESS_02_40] Commands waiting for the server's line `LAN`. */
  lanWaiters: ((lan: PageLan) => void)[]
}

/** [SP_VIS_01_12] A snapshot without its `seq`. */
export type Snapshot = { gallery: GalleryItem[]; selected: string | null; vis: VisView | null; status: PageStatus; /** [SP_SESS_01_22] The opening of the local network; absent — closed. */ lan?: number }

/** [SP_VIS_01_12] What the page shows of the selected visualization. */
export type VisView = {
  id: string
  title: string
  svg: string
  alt: string
  source: string
  data: string
  nodes: { key: string; id: string; label: string; x: number; y: number; w: number; h: number }[]
  controls: ControlView[]
  view: 'picture' | 'source' | 'data'
  /** [SP_VIS_02_20] The representations offered; [] — no list of representations. */
  views: ViewKind[]
  /** [SP_VIS_02_20] The representation `svg` is drawn with; null — the agent's kinds. */
  rep: ViewKind | null
  node: string | null
  status: string | null
}

/** [SP_VIS_01_13] What runs the page's actions: with the port of the server's loop (PageHost.loop). */
export type PageEvents = (io: PlacesIO, action: Action) => void

/**
 * The page's memory: the run, the snapshot writes (their queue: hooks/snapshotfile.ts), the session folders
 * checked for `wanted` (§02_18).
 */
export class PageMemory extends SnapshotQueue {
  run: PageRun | null = null
  /** The last snapshot written (no `seq`); its JSON is the queue's `lastBody`. */
  last: Snapshot | null = null
  /** A start in progress: a second start waits for it instead of spawning another server. */
  starting: Promise<PageRun | { reason: string }> | null = null
  /** [SP_VIS_04_02] Why the last start ran no process (no session folder); the pane shows it while no run is there. */
  failed: string | null = null
  /** [SP_SESS_02_28] A person asked for a start since the last one began: the start (or the run it joins) is theirs. */
  personAsked = false
  readonly checked = new Set<string>()
}

const STATUSES: ReadonlySet<string> = new Set(['stopped', 'starting', 'running', 'failed'])
const VIEWS: ReadonlySet<string> = new Set(['picture', 'source', 'data'])
/** [SP_VIS_01_09] The longest `reason`. */
const REASON_MAX = 200

/** [SP_VIS_01_09] A record as read from `page.json`, or null when a field fails its check. */
export function asPageRecord(value: unknown): PageRecord | null {
  if (!isObj(value)) return null
  const { port, token, wanted, status, reason, startedAt } = value
  const ok = typeof port === 'number' && Number.isInteger(port) && (port === 0 || (port >= 1024 && port <= 65535))
    && typeof token === 'string' && /^[0-9a-f]{32}$/.test(token)
    && typeof wanted === 'boolean' && STATUSES.has(status as string)
    && (reason === null || (typeof reason === 'string' && reason.length <= REASON_MAX))
    && (startedAt === null || (typeof startedAt === 'number' && Number.isInteger(startedAt)))
    // [SP_VIS_01_09] Optional: a record written before PL_SESS phase 16 has neither.
    && (value.stopped === undefined || typeof value.stopped === 'boolean')
    && (value.announced === undefined || value.announced === null || (typeof value.announced === 'string' && addressIn(value.announced) === value.announced))
    // [SP_SESS_01_22] Optional: a record written before PL_SESS phase 27 has none.
    && (value.lan === undefined || value.lan === null || value.lan === '' || (typeof value.lan === 'string' && addressIn(value.lan) === value.lan))
  return ok ? (value as PageRecord) : null
}

/** [SP_VIS_01_09] The page's address: of this machine, or [SP_SESS_01_22] of the local network with its `host`, over TLS with a certificate. */
export function pageAddress(port: number, token: string, host = '127.0.0.1', tls = false): string {
  return `${tls ? 'https' : 'http'}://${host}:${port}/?t=${token}`
}

/** [SP_VIS_01_09] [SP_VIS_02_17] The form of `pageAddress` in a text (the first one), or null: one home with it (rule STRUCT-01). */
export function addressIn(text: string): string | null {
  return /https?:\/\/\d{1,3}(?:\.\d{1,3}){3}:\d{1,5}\/\?t=[0-9a-f]{32}/.exec(text)?.[0] ?? null
}

/** [SP_VIS_01_09] A token from 16 random bytes: 32 lower-case hex digits. */
export function tokenOf(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

export function pagePath(dir: string): string {
  return `${dir}/page.json`
}

export function snapshotPath(dir: string): string {
  return `${dir}/page/state.json`
}

/** [SP_VIS_02_15] The server's command line: the constants come from the mod, so they have one home (§01_11). */
export function serverArgv(root: string, dir: string, port: number, token: string, session: boolean): string[] {
  // [SP_SESS_02_16] The last argument: whether the session view part is on (`1`): off, the server never reads
  // `page/session.json`, so a snapshot an earlier process left behind is not served.
  return ['python3', '-u', `${root}/page/server.py`, dir, String(port), token, String(PAGE_POLL_MS), String(PAGE_PING_MS), String(PAGE_EVENT_MAX_BYTES), session ? '1' : '0']
}

function message(err: unknown): string {
  return firstLine(err instanceof Error ? err.message : String(err)) || 'unknown failure'
}

/** A run is live while `starting` or `running` and not stopped. */
function live(run: PageRun | null): run is PageRun {
  return run !== null && !run.stopped && (run.record.status === 'starting' || run.record.status === 'running')
}

/** [SP_SESS_02_28] The reason of a start for a folder that is no longer the current session's. */
export const ANOTHER_SESSION = 'another session'

/**
 * [SP_VIS_04_02] Starts the server of the current session unless it is `starting` or `running` there; a
 * server of another session stops first (its `wanted` stays). `wanted` becomes true; the snapshot is
 * written before the process starts, so the server has something to serve at once. Resolves once the run
 * left `starting`: the run (running, or failed with its reason), or why there is none.
 * [SP_SESS_02_28] A person's start clears `stopped` and shows the address itself; joining a start in progress, it
 * takes the address from the chat as well. `dir`: the folder the caller read (rule CONC-01) — another current folder
 * starts nothing (ANOTHER_SESSION).
 */
export function startPage(io: PlacesIO, mem: PlacesMemory, onEvent: PageEvents, origin: StartOrigin = 'person', dir?: string): Promise<PageRun | { reason: string }> {
  const page = mem.page
  if (origin === 'person') {
    // A start in progress that already made its run gets the mark on the run; else the run it makes reads it.
    const made = page.run
    if (page.starting && made !== null && !made.stopped && made.record.status === 'starting') made.announce = false
    else page.personAsked = true
  }
  if (page.starting) {
    // A person's start that joined the part's own start for a folder no longer current starts the current one.
    if (origin !== 'person') return page.starting
    return page.starting.then(r => ('reason' in r && r.reason === ANOTHER_SESSION ? startPage(io, mem, onEvent, 'person') : r))
  }
  // Claimed before the first wait: a second press, `/visual page` or the session check joins this start.
  const started: Promise<PageRun | { reason: string }> = startOnce(io, mem, onEvent, dir).finally(() => {
    if (page.starting !== started) return
    page.starting = null
    // A start that made no run (no session folder) leaves no mark for the next one.
    page.personAsked = false
  })
  page.starting = started
  return started
}

async function startOnce(caller: PlacesIO, mem: PlacesMemory, onEvent: PageEvents, dir?: string): Promise<PageRun | { reason: string }> {
  if (!caller.page) return { reason: 'this host runs no page server' }
  const io = caller.page.loop?.() ?? caller
  const host = io.page ?? caller.page
  const ctx = io.context()
  const folder = await ctx.folder()
  const page = mem.page
  // [SP_VIS_04_02] No session folder: `failed` with its reason, no process (review of phase 9, P1).
  page.failed = 'reason' in folder ? folder.reason : null
  if ('reason' in folder) return { reason: folder.reason }
  if (dir !== undefined && folder.dir !== dir) return { reason: ANOTHER_SESSION }
  const current = page.run
  if (live(current) && current.dir === folder.dir) {
    // [SP_SESS_02_28] A person's start joins the run: its address is the person's, no line in the chat.
    if (page.personAsked) current.announce = false
    page.personAsked = false
    await current.ready
    return current
  }
  if (live(current)) await stopRun(io, mem, current)
  const before = await readJson(ctx.io, pagePath(folder.dir), asPageRecord)
  let settle = (): void => {}
  const ready = new Promise<void>(resolve => {
    settle = resolve
  })
  // [SP_SESS_02_28] A person's start clears `stopped`; the part's own start runs only with `stopped` false.
  const person = page.personAsked
  page.personAsked = false
  const run: PageRun = {
    dir: folder.dir,
    record: {
      port: before?.port ?? 0, token: before?.token ?? tokenOf(host.random()), wanted: true, status: 'starting', reason: null, startedAt: null,
      stopped: person ? false : before?.stopped ?? false, announced: before?.announced ?? null,
      lan: before?.lan ?? null,
    },
    address: null, stream: null, ready, settle: () => settle(), stopped: false, announce: !person,
    lan: null, lanTurn: 1, lanWaiters: [],
  }
  page.run = run
  try {
    await writeJson(ctx.io, pagePath(run.dir), run.record)
    await refreshPage(io, mem)
  } catch (err) {
    await finish(io, ctx, run, 'failed', message(err))
    return run
  }
  io.invalidate()
  void serve(io, mem, ctx, run, onEvent)
  await run.ready
  return run
}

/**
 * [SP_VIS_02_15] The read loop: `READY {"port":n}` → `running`; `EVENT <json>` → an action; stderr kept for
 * the reason of a start that failed. No `READY` within PAGE_READY_MS ends the loop (the host kills the
 * child). The loop's end: `failed` while starting, `stopped` once running (`wanted` unchanged).
 */
async function serve(io: PlacesIO, mem: PlacesMemory, ctx: ToolContext, run: PageRun, onEvent: PageEvents): Promise<void> {
  const host = io.page as PageHost
  let out = ''
  let err = ''
  let failure: string | null = null
  io.later(PAGE_READY_MS, () => {
    if (run.stopped || run.record.status !== 'starting') return
    void finish(io, ctx, run, 'failed', `no READY in ${PAGE_READY_MS / 1000} s`)
    endStream(io, run)
  })
  try {
    const stream = host.spawn(serverArgv(host.root, run.dir, run.record.port, run.record.token, ctx.sessionOn === true))
    run.stream = stream
    for await (const chunk of stream) {
      if (run.stopped) break
      if (chunk.stream === 'stderr') {
        err = (err + chunk.text).slice(-4096)
        continue
      }
      out += chunk.text
      for (let nl = out.indexOf('\n'); nl >= 0; nl = out.indexOf('\n')) {
        const line = out.slice(0, nl).replace(/\r$/, '')
        out = out.slice(nl + 1)
        await serverLine(io, mem, ctx, run, line, onEvent)
        if (run.stopped) break
      }
    }
    const result = await stream.result.catch((e: unknown) => {
      io.debug(`visual: page server result unknown: ${message(e)}`)
      return null
    })
    if (result) failure = result.code !== null ? `exited with code ${result.code}` : `ended by ${result.signal ?? 'a signal'}`
  } catch (e) {
    failure = message(e)
  }
  // [SP_SESS_02_16] A server that ended has no pages: the session view's count goes to 0, unless another run took over.
  if (mem.page.run === run || mem.page.run === null) io.onClients?.(0)
  if (run.stopped) return
  if (run.record.status === 'starting') {
    // The last line of a Python traceback names the error: `<Type>: <message>`.
    const last = err.split('\n').map(l => l.trim()).filter(l => l !== '').pop() ?? ''
    await finish(io, ctx, run, 'failed', firstLine(last) || failure || 'the server ended')
  } else if (run.record.status === 'running') {
    await finish(io, ctx, run, 'stopped', null)
  }
}

/** [SP_VIS_02_15] One line of the server's standard output. */
async function serverLine(io: PlacesIO, mem: PlacesMemory, ctx: ToolContext, run: PageRun, line: string, onEvent: PageEvents): Promise<void> {
  const space = line.indexOf(' ')
  const kind = space < 0 ? line : line.slice(0, space)
  const body = space < 0 ? '' : line.slice(space + 1)
  if (kind === 'READY') {
    let port: unknown = null
    try {
      port = (JSON.parse(body) as { port?: unknown }).port
    } catch {
      port = null
    }
    if (run.record.status !== 'starting' || typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) {
      io.debug(`visual: page server line ignored: READY ${firstLine(body, 80)}`)
      return
    }
    run.record = { ...run.record, port, status: 'running', reason: null, startedAt: io.now() }
    run.address = pageAddress(port, run.record.token)
    run.settle()
    // The showing awaits the host: a stop meanwhile (`/visual stop`, a session switch) wrote its own record, kept.
    const shown = await announced(io, run, run.address)
    if (run.stopped) return
    run.record = { ...run.record, announced: shown }
    await writeJson(ctx.io, pagePath(run.dir), run.record).catch((e: unknown) => io.debug(`visual: page.json not saved: ${message(e)}`))
    io.invalidate()
    return
  }
  if (kind === 'LAN') {
    const lan = lanOf(body, run.record.token)
    if (lan === null) {
      io.debug(`visual: page server line ignored: LAN ${firstLine(body, 80)}`)
      return
    }
    await lanSaid(io, ctx, run, lan)
    return
  }
  if (kind === 'PAIR' || kind === 'PAIRED') {
    const text = pairText(kind, body)
    // The code is for the person alone: neither it nor an unknown line goes to the log.
    if (text === null) io.debug(`visual: page server line ignored: ${kind}`)
    else if (!io.tell) io.debug(`visual: page server line ${kind} not shown: this host has no line for the person`)
    else io.tell(text)
    return
  }
  if (kind === 'CLIENTS') {
    // [SP_SESS_02_16] The count of the server's open event streams; a run another one replaced counts nothing.
    if (!/^[0-9]{1,6}$/.test(body)) {
      io.debug(`visual: page server line ignored: CLIENTS ${firstLine(body, 40)}`)
      return
    }
    if (mem.page.run === run) io.onClients?.(Number(body))
    return
  }
  if (kind === 'EVENT') {
    // [SP_VIS_02_18] After `/clear` or `/resume` the old session's tab may still send: its action would act
    // on the current session's folder (rule CONC-01), so the event is skipped and that server stops.
    const now = await io.context().folder()
    if (!('dir' in now) || now.dir !== run.dir) {
      io.debug('visual: page event of another session skipped; its server stops')
      await stopRun(io, mem, run)
      return
    }
    const gallery = await readGallery(ctx.io, run.dir)
    const action = pageAction(body, gallery.order)
    if ('skip' in action) io.debug(`visual: page event skipped: ${action.skip}`)
    else onEvent(io, action)
    return
  }
  io.debug(`visual: page server line ignored: ${firstLine(line, 80)}`)
}

/**
 * [SP_SESS_02_28] The address the record keeps as shown, once a run reached `running`: a person's start shows it
 * itself; a start nobody asked for has the part show it in the chat once per address (`PlacesIO.announce`; without
 * the part, or when the showing failed, the record keeps what it had).
 */
async function announced(io: PlacesIO, run: PageRun, address: string): Promise<string | null> {
  const before = run.record.announced ?? null
  if (!run.announce) return address
  return before !== address && (await showAddress(io, address)) ? address : before
}

/** [SP_SESS_02_39] The body of a line `LAN` (`{"host","port","tls","why"?}` or `{"error"}`) as the run keeps it; null — another form. */
export function lanOf(body: string, token: string): PageLan | null {
  let value: unknown
  try {
    value = JSON.parse(body)
  } catch {
    return null
  }
  if (!isObj(value)) return null
  if (typeof value.error === 'string' && value.error !== '') return { reason: firstLine(value.error, REASON_MAX) }
  if (typeof value.host !== 'string' || typeof value.port !== 'number') return null
  const address = pageAddress(value.port, token, value.host, value.tls === true)
  if (addressIn(address) !== address) return null
  // [SP_SESS_02_42] Without a certificate the page is open and not encrypted: the person hears why.
  return value.tls === true ? { address } : { address, plain: firstLine(typeof value.why === 'string' ? value.why : '', REASON_MAX) || 'no certificate' }
}

/** [SP_SESS_02_43] The person's line of `PAIR {"code","from","name"}` or `PAIRED {"from","name"}`; null — another form. */
export function pairText(kind: 'PAIR' | 'PAIRED', body: string): string | null {
  let value: unknown
  try {
    value = JSON.parse(body)
  } catch {
    return null
  }
  if (!isObj(value)) return null
  const { code, from, name } = value
  if (typeof from !== 'string' || !/^[0-9.]{7,15}$/.test(from) || typeof name !== 'string' || !/^[A-Za-z, ]{1,40}$/.test(name)) return null
  if (kind === 'PAIRED') return devicePaired(name, from)
  return typeof code === 'string' && /^[0-9]{6}$/.test(code) ? deviceAsks(name, from, code) : null
}

/**
 * [SP_SESS_02_43] `/visual lan forget`: the devices confirmed on this machine, of every session's page, are forgotten
 * (the servers read the file again by themselves). Resolves with why not, or null.
 */
export async function forgetDevices(io: PlacesIO): Promise<string | null> {
  const folder = await io.context().folder()
  if ('reason' in folder) return folder.reason
  const ran = await io.run(['rm', '-f', `${folder.dir.slice(0, folder.dir.lastIndexOf('/'))}/.lan/devices.json`])
  return ran.ok ? null : ran.reason
}

/**
 * [SP_SESS_02_39] What the server said of its listener: the commands waiting for it get it; an address no command asked
 * for (a page that came back, a new address of the machine) goes to the chat once. Said after the person closed the
 * access, it changes nothing.
 */
async function lanSaid(io: PlacesIO, ctx: ToolContext, run: PageRun, lan: PageLan): Promise<void> {
  const before = run.record.lan ?? null
  if (before === null) return
  run.lan = lan
  const waiters = run.lanWaiters.splice(0)
  if ('address' in lan && lan.address !== before) {
    const shown = waiters.length > 0 || (await showAddress(io, lan.address))
    if (shown && waiters.length === 0 && lan.plain !== undefined) io.tell?.(lanPlain(lan.plain))
    // The showing awaits the host: a close or a stop meanwhile wrote its own record, kept.
    if (shown && run.record.lan !== null && !run.stopped) {
      run.record = { ...run.record, lan: lan.address }
      await writeJson(ctx.io, pagePath(run.dir), run.record).catch((e: unknown) => io.debug(`visual: page.json not saved: ${message(e)}`))
    }
  }
  for (const settle of waiters) settle(lan)
}

/**
 * [SP_SESS_02_40] `/visual lan`: the page of a running server opens to the local network. Resolves with the network
 * address, or why there is none — then the access is closed again. An open access answers its address at once;
 * [SP_SESS_02_42] one without a certificate asks the server again: the person may have installed the program since.
 */
export async function openLan(io: PlacesIO, mem: PlacesMemory, run: PageRun): Promise<PageLan> {
  if (typeof run.record.lan === 'string' && run.lan !== null && 'address' in run.lan && run.lan.plain === undefined) return run.lan
  let settle = (_: PageLan): void => {}
  const said = new Promise<PageLan>(resolve => {
    settle = resolve
  })
  run.lanWaiters.push(settle)
  run.lanTurn += 1
  const turn = run.lanTurn
  await setLan(io, mem, run, run.record.lan ?? '')
  io.later(LAN_READY_MS, () => {
    run.lanWaiters = run.lanWaiters.filter(w => w !== settle)
    settle({ reason: `no answer in ${LAN_READY_MS / 1000} s` })
  })
  const lan = await said
  // Another command meanwhile opened the access anew, or closed it: that one answers for it.
  if ('reason' in lan && !run.stopped && run.lanTurn === turn && typeof run.record.lan === 'string') await setLan(io, mem, run, null)
  return lan
}

/**
 * [SP_SESS_02_40] `/visual lan off`: the access closes; with no server running the session's record alone forgets it.
 * False when the snapshot that tells the server was not written: it still listens.
 */
export async function closeLan(io: PlacesIO, mem: PlacesMemory): Promise<boolean> {
  const ctx = io.context()
  const folder = await ctx.folder()
  if ('reason' in folder) return true
  const run = mem.page.run
  if (live(run) && run.dir === folder.dir) {
    for (const settle of run.lanWaiters.splice(0)) settle({ reason: 'closed' })
    await setLan(io, mem, run, null)
    // A page stopped meanwhile writes no snapshot any more, and its server listens nowhere.
    return !live(run) || mem.page.last?.lan === undefined
  }
  const before = await readJson(ctx.io, pagePath(folder.dir), asPageRecord)
  if (before && typeof before.lan === 'string') await writeJson(ctx.io, pagePath(folder.dir), { ...before, lan: null })
  return true
}

/** [SP_SESS_01_22] The run's `lan`: into the record, `page.json` and the snapshot the server reads. */
async function setLan(io: PlacesIO, mem: PlacesMemory, run: PageRun, lan: string | null): Promise<void> {
  run.record = { ...run.record, lan }
  if (lan === null) run.lan = null
  await writeJson(io.context().io, pagePath(run.dir), run.record).catch((e: unknown) => io.debug(`visual: page.json not saved: ${message(e)}`))
  await refreshPage(io, mem)
}

/** [SP_SESS_02_39] An address nobody asked for, shown in the chat (`PlacesIO.announce`); false with a debug line when it was not. */
async function showAddress(io: PlacesIO, address: string): Promise<boolean> {
  if (!io.announce) return false
  const shown = await io.announce(address).catch((e: unknown) => ({ shown: false as const, reason: message(e) }))
  if (!shown.shown) io.debug(`visual: page address not shown in the chat: ${shown.reason}`)
  return shown.shown
}

/** [SP_VIS_04_02] A run's new state: `page.json` written (its `wanted` kept), the waiters released, a redraw. */
async function finish(io: PlacesIO, ctx: ToolContext, run: PageRun, status: 'failed' | 'stopped', reason: string | null): Promise<void> {
  run.record = { ...run.record, status, reason: reason === null ? null : firstLine(reason, REASON_MAX) }
  run.address = null
  run.settle()
  run.lan = null
  for (const settle of run.lanWaiters.splice(0)) settle({ reason: reason ?? `page ${status}` })
  await writeJson(ctx.io, pagePath(run.dir), run.record).catch((e: unknown) => io.debug(`visual: page.json not saved: ${message(e)}`))
  io.invalidate()
}

/**
 * [SP_VIS_02_15] Stops a run: the loop ends (`return()` of the stream: the host kills the child) and a
 * snapshot with `status: "stopped"` is written, on which a server that outlived its loop exits. Its
 * `page.json` keeps `wanted`.
 */
async function stopRun(io: PlacesIO, mem: PlacesMemory, run: PageRun): Promise<void> {
  run.stopped = true
  if (mem.page.run === run) {
    mem.page.run = null
    // [SP_SESS_02_16] Its pages are gone with it, before the loop's end (which a next run may outrun).
    io.onClients?.(0)
  }
  // [SP_VIS_02_18] A session left and come back to starts its `wanted` page again.
  mem.page.checked.delete(run.dir)
  endStream(io, run)
  const ctx = io.context()
  await finish(io, ctx, run, 'stopped', null)
  const page = mem.page
  // A snapshot write in flight lands before the `stopped` one (rule CONC-02).
  await page.flight?.catch(() => undefined)
  const last: Snapshot = page.lastDir === run.dir && page.last ? page.last : { gallery: [], selected: null, vis: null, status: 'stopped' }
  try {
    const seq = await nextSeq(page, ctx.io, run.dir, snapshotPath(run.dir))
    await writeJson(ctx.io, snapshotPath(run.dir), { seq, ...last, status: 'stopped' })
    // The next start's `starting` snapshot differs from what is on disk now.
    if (page.lastDir === run.dir) noteWritten(page, run.dir, seq, '')
  } catch (e) {
    io.debug(`visual: stopped snapshot not saved: ${message(e)}`)
  }
}

/** Ends a run's loop: `return()` of its stream (the host kills the child); a failure leaves a debug line. */
function endStream(io: PlacesIO, run: PageRun): void {
  run.stream?.return(undefined).catch((e: unknown) => io.debug(`visual: page server loop not ended: ${message(e)}`))
}

/** [SP_VIS_02_17] `/visual stop`: the server of this module stops, the current session's `wanted` becomes false. */
export async function stopPage(io: PlacesIO, mem: PlacesMemory): Promise<void> {
  const ctx = io.context()
  const folder = await ctx.folder()
  if (mem.page.run) await stopRun(io, mem, mem.page.run)
  if ('reason' in folder) return
  const before = await readJson(ctx.io, pagePath(folder.dir), asPageRecord)
  if (before && !before.wanted && before.status === 'stopped' && before.stopped === true && (before.lan ?? null) === null) return
  // [SP_VIS_01_09] [SP_SESS_02_28] `stopped`: the part starts no server of this session by itself until a person's start.
  const record: PageRecord = before
    ? { ...before, wanted: false, status: 'stopped', reason: null, stopped: true, lan: null }
    : { port: 0, token: tokenOf(io.page?.random() ?? new Uint8Array(16)), wanted: false, status: 'stopped', reason: null, startedAt: null, stopped: true }
  await writeJson(ctx.io, pagePath(folder.dir), record)
}

/**
 * [SP_VIS_02_18] The session check (`session.start`, `turn.start`): a server of another session stops (its
 * `wanted` stays); once per session folder, a `wanted` page of the current one starts again with its port
 * and token. True when a start was asked.
 */
export async function checkPageSession(io: PlacesIO, mem: PlacesMemory, start: () => Promise<unknown>): Promise<boolean> {
  if (!io.page) return false
  const ctx = io.context()
  const folder = await ctx.folder()
  if ('reason' in folder) return false
  const run = mem.page.run
  if (live(run) && run.dir !== folder.dir) await stopRun(io, mem, run)
  if (mem.page.checked.has(folder.dir)) return false
  mem.page.checked.add(folder.dir)
  const record = await readJson(ctx.io, pagePath(folder.dir), asPageRecord)
  if (!record?.wanted || live(mem.page.run)) return false
  await start()
  return true
}

/**
 * [SP_VIS_02_15] Queues a snapshot write while the current session's server is `starting` or `running`:
 * one write in flight, one more after it (queueWrite of hooks/snapshotfile.ts); resolves once the queue is empty.
 */
export function refreshPage(io: PlacesIO, mem: PlacesMemory): Promise<void> {
  if (!live(mem.page.run)) return Promise.resolve()
  return queueWrite(mem.page, () => writeSnapshot(io, mem), e => io.debug(`visual: page snapshot not saved: ${message(e)}`))
}

/**
 * [SP_VIS_01_12] One snapshot write: skipped when its content (without `seq`) did not change. [SP_VIS_02_21] The project
 * theme is read once per snapshot first, so the cards the snapshot takes from memory are drawn in it.
 */
async function writeSnapshot(io: PlacesIO, mem: PlacesMemory): Promise<void> {
  const page = mem.page
  const run = page.run
  if (!live(run)) return
  const ctx = io.context()
  const folder = await ctx.folder()
  if ('reason' in folder || folder.dir !== run.dir) return
  await contextTheme(ctx)
  const pane = await paneState(io, mem, ctx)
  const snapshot: Snapshot = { ...snapshotOf(pane, mem, run.record.status), ...(typeof run.record.lan === 'string' ? { lan: run.lanTurn } : {}) }
  const written = await writeSnapshotFile(page, ctx.io, run.dir, snapshotPath(run.dir), snapshot, undefined, () => live(run) && page.run === run)
  if (written) page.last = snapshot
}

/** [SP_VIS_01_12] The snapshot of the pane's state: the gallery, the shown visualization, the server's status. */
export function snapshotOf(pane: PaneState, mem: PlacesMemory, status: PageStatus): Snapshot {
  const gallery = pane.items.map(item => ({ ...item, at: Number.isFinite(item.at) ? item.at : 0 }))
  const card = pane.card
  if (!card || pane.shown === null) return { gallery, selected: pane.shown, vis: null, status }
  const picture = card.picture
  const vis: VisView = {
    id: card.id,
    title: card.title,
    svg: picture?.drawing.svg ?? '',
    alt: picture ? textAlternative(picture.tree, picture.alt) : '',
    source: card.source,
    data: picture ? alternative(picture.tree) : '',
    nodes: picture ? picture.drawing.nodes.map(n => ({ ...n })) : [],
    controls: card.controls,
    view: card.view,
    views: [...card.views],
    rep: card.rep,
    node: mem.cards.get(card.id)?.record.state.node ?? null,
    status: card.last,
  }
  return { gallery, selected: pane.shown, vis, status }
}

/**
 * [SP_VIS_01_13] An event of the page as an action: the first version takes `select`, `view`, `rep` and `save`
 * (the developer's decision of 2026-11-29); an unknown `type`, an `id` outside the gallery, a field outside
 * the table or a wrong value is skipped with its reason. [SP_SESS_02_18] A type `sess.*` goes whole to the session
 * view part, which checks its form; its `id` names no visualization (the page sends `session`).
 */
export function pageAction(text: string, order: readonly string[]): Action | { skip: string } {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { skip: 'the body is no JSON' }
  }
  if (!isObj(value) || typeof value.type !== 'string' || typeof value.id !== 'string') return { skip: 'no type or id' }
  const { type, id } = value
  if (type.startsWith('sess.')) return { kind: 'session', event: value }
  if (!order.includes(id)) return { skip: `vis:${id8(id)} is not in the gallery` }
  const fields = Object.keys(value).filter(k => k !== 'type' && k !== 'id').sort().join(',')
  switch (type) {
    case 'select':
    case 'save':
      return fields === '' ? { kind: type, id } : { skip: `${type} with fields ${fields}` }
    case 'view':
      return fields === 'view' && VIEWS.has(value.view as string) ? { kind: 'view', id, view: value.view as VisView['view'] } : { skip: 'view with a wrong field' }
    case 'rep':
      // [SP_VIS_01_13] A kind or null; whether the visualization offers it, the action checks (§02_14).
      return fields === 'rep' && (value.rep === null || viewKindOf(value.rep) !== null) ? { kind: 'rep', id, rep: viewKindOf(value.rep) } : { skip: 'rep with a wrong field' }
    default:
      return { skip: `type ${firstLine(type, 40)} is not taken by the page` }
  }
}
