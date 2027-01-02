// [SP_VIS_02_14] [SP_VIS_02_16] [SP_VIS_02_17] [SP_VIS_02_18] What a press does on a card, the pane
// or the page, the command `/visual`, and the page's session check. No action but a form's or a
// choice's starts a model turn. A press handler starts the work and returns (`void act(…)`): the memory changes before the first wait, so a second press sees them; a
// failure of the work writes the last action's line and one debug line (rule ERR-01).

import { INPUT_SAVE_MS, type ViewKind } from '../constants'
import { id8, type View } from '../model'
import { changeGallery, firstLine, messageOf, readJson, writeText } from '../store'
import { offeredReps, repPicture, setLast, withRepChoice, withSent, withValue, withView, writeRecord, type CardEntry } from './cards'
import { choiceRequest, controlViews, cutValue, formRequest, pendingKey, type Place } from './forms'
import { stepped, withSelected } from './gallery'
import { openUrl } from './opener'
import { ANOTHER_SESSION, asPageRecord, checkPageSession, closeLan, forgetDevices, openLan, type PageEvents, type PageRun, pagePath, startPage, stopPage } from './page'
import type { PlacesIO, PlacesMemory } from './port'
import {
  CMD_LAN_CLOSED, CMD_LAN_FORGOTTEN, CMD_LAN_NOT_CLOSED, CMD_LEVEL_FAILED, CMD_PAGE_STOPPED, CMD_PANE_OPENED, CMD_SESSION_OFF, CMD_STRIP_FAILED, CMD_STRIP_SHOWN, CMD_USAGE, CMD_USAGE_SESSION, cmdLan, cmdLanFailed, cmdLanNotForgotten, cmdLevel, cmdPage, cmdPageFailed, cmdPaneNotOpened,
  SESSION_LEVELS, UI_PENDING, UI_SENDING, UI_SENT, uiActionFailed, uiNotSent, uiSaved,
} from './texts'

/** [SP_VIS_02_14] An action, from a card (`place: 'card'`), the pane or (plan phase 9) the page. */
export type Action =
  | { kind: 'view'; id: string; view: View }
  | { kind: 'to-pane'; id: string }
  | { kind: 'select'; id: string }
  | { kind: 'previous' }
  | { kind: 'next' }
  | { kind: 'open-page'; id: string }
  | { kind: 'save'; id: string }
  | { kind: 'ask'; id: string }
  /** `redraw`: an option button of the terminal, whose mark must move (a field shows its own text). */
  | { kind: 'input'; id: string; key: string; value: string; redraw?: boolean }
  /** A form's button, or Enter in its field (`field`: that field's key and text, applied first). */
  | { kind: 'submit'; id: string; control: string; place: Place; field?: { key: string; value: string } }
  | { kind: 'choice'; id: string; control: string; option: string; place: Place }
  /** [SP_VIS_02_14] A representation picked under the picture; null — the agent's kinds (`As drawn`). */
  | { kind: 'rep'; id: string; rep: ViewKind | null }
  /** [SP_SESS_02_18] An event `sess.*` of the page, whole, for the session view part. */
  | { kind: 'session'; event: Record<string, unknown> }

/** [SP_VIS_02_14] Where `save` writes, relative to the project root ([SP_VIS_DEC_07]). */
export const EXPORTS_DIR = '.claude/visual/exports'

/** [SP_VIS_02_14] The slug of a title: lower-case letters and digits, other runs as `-`, ≤ 40 characters; empty — `vis`. */
export function slugOf(title: string): string {
  const dashed = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '')
  const cut = Array.from(dashed).slice(0, 40).join('').replace(/-+$/, '')
  return cut === '' ? 'vis' : cut
}

/** [SP_VIS_02_14] Runs one action. Only `view` and the gallery's moves act on a visualization not `shown`. */
export async function act(io: PlacesIO, mem: PlacesMemory, action: Action): Promise<void> {
  switch (action.kind) {
    case 'view':
      return pickView(io, mem, action.id, action.view)
    case 'select':
    case 'previous':
    case 'next':
      return moveSelection(io, mem, action)
    case 'open-page':
      await openPage(io, mem, action.id, true)
      return
    case 'session':
      // [SP_VIS_01_13] With the part off, its types are unknown to the mod: skipped with a debug line.
      if (io.session) {
        await io.session(action.event)
        return
      }
      io.debug(`visual: page event skipped: type ${firstLine(String(action.event.type), 40)} is not taken by the page`)
      return
  }
  const entry = mem.cards.get(action.id)
  if (!entry || entry.refusal !== undefined || entry.record.stage !== 'shown') return
  switch (action.kind) {
    case 'rep':
      return pickRep(io, mem, entry, action.rep)
    case 'to-pane':
      return toPane(io, mem, action.id)
    case 'save':
      return save(io, mem, entry)
    case 'ask':
      return ask(io, mem, entry)
    case 'input':
      return input(io, mem, entry, action.key, action.value, action.redraw === true)
    case 'submit':
    case 'choice':
      return request(io, mem, action.kind === 'submit' && action.field ? enter(io, mem, entry, action.field) : entry, action)
  }
}

/** [SP_VIS_02_14] A view: the stream keeps it while the description is written or its call runs (F5), else the card. */
async function pickView(io: PlacesIO, mem: PlacesMemory, id: string, view: View): Promise<void> {
  const stream = mem.streams.get(id)
  if (stream) {
    stream.view = view
    io.invalidate()
    return
  }
  const entry = mem.cards.get(id)
  if (!entry) return
  const picked = withView(entry, view, io.now())
  if (picked === entry) return
  mem.cards.set(id, picked)
  io.invalidate()
  if (picked.saved) await writeRecord(io, picked.record)
}

/**
 * [SP_VIS_02_14] `rep`: the record's representation (§02_20), the view back to the picture, the file written, a
 * redraw. A kind the visualization does not offer changes nothing and leaves a debug line.
 */
async function pickRep(io: PlacesIO, mem: PlacesMemory, entry: CardEntry, rep: ViewKind | null): Promise<void> {
  const id = entry.record.id
  if (rep !== null && !(entry.picture && offeredReps(entry.picture.tree).includes(rep))) {
    io.debug(`visual: representation ${rep} of vis:${id8(id)} is not offered`)
    return
  }
  const picked = withRepChoice(entry, rep, io.now())
  if (picked === entry) return
  mem.cards.set(id, picked)
  io.invalidate()
  if (picked.saved) await writeRecord(io, picked.record)
}

/** [SP_VIS_02_13] `select`, `previous`, `next`: the gallery's selection of the current session. */
async function moveSelection(io: PlacesIO, mem: PlacesMemory, action: { kind: 'select'; id: string } | { kind: 'previous' | 'next' }): Promise<void> {
  const ctx = io.context()
  try {
    const folder = await ctx.folder()
    if ('reason' in folder) {
      io.debug(`visual: ${action.kind} not saved: ${folder.reason}`)
      return
    }
    const changed = await changeGallery(ctx.io, ctx.chains, folder.dir, g => (action.kind === 'select' ? withSelected(g, action.id) : stepped(g, action.kind)))
    if (changed) io.invalidate()
  } catch (err) {
    io.debug(`visual: ${action.kind} not saved: ${messageOf(err)}`)
  }
}

/** [SP_VIS_02_14] The gallery selects the visualization when it holds it; a failure leaves a debug line. */
async function selectInGallery(io: PlacesIO, id: string, kind: 'to-pane' | 'open-page'): Promise<void> {
  const ctx = io.context()
  try {
    const folder = await ctx.folder()
    if ('reason' in folder) {
      io.debug(`visual: ${kind} of vis:${id8(id)} not saved: ${folder.reason}`)
      return
    }
    const selected = await changeGallery(ctx.io, ctx.chains, folder.dir, g => withSelected(g, id))
    if (!selected) io.debug(`visual: vis:${id8(id)} is not selected in the gallery (not in it, or already selected)`)
  } catch (err) {
    io.debug(`visual: ${kind} of vis:${id8(id)} not saved: ${messageOf(err)}`)
  }
}

/** [SP_VIS_02_14] `to-pane`: the gallery selects the visualization when it holds it, then the pane opens. */
async function toPane(io: PlacesIO, mem: PlacesMemory, id: string): Promise<void> {
  await selectInGallery(io, id, 'to-pane')
  const opened = await io.openPane()
  if (!opened.placed) {
    setLast(mem, id, uiActionFailed('to-pane', opened.reason))
    io.debug(`visual: pane not placed: ${opened.reason}`)
  }
  io.invalidate()
}

/** [SP_VIS_02_14] `save`: the card's picture into `<root>/.claude/visual/exports/<slug>-<id8>.svg`. */
async function save(io: PlacesIO, mem: PlacesMemory, entry: CardEntry): Promise<void> {
  const id = entry.record.id
  const fail = (reason: string): void => {
    setLast(mem, id, uiActionFailed('save', reason))
    io.debug(`visual: save of vis:${id8(id)} failed: ${reason}`)
    io.invalidate()
  }
  // [SP_VIS_02_14] What the person sees: the representation picked, when the picture offers it (§02_20).
  const rep = entry.record.state.rep
  const asked = entry.picture && rep !== null && offeredReps(entry.picture.tree).includes(rep) ? rep : null
  const shown = entry.picture && repPicture(entry.picture, asked, line => io.debug(line))
  const svg = shown?.drawing.svg ?? ''
  if (svg === '') return fail('the picture is empty')
  const root = (await io.root())?.replace(/\/+$/, '')
  if (!root) return fail('this session has no project root')
  const rel = `${EXPORTS_DIR}/${slugOf(entry.record.title)}-${id8(id)}.svg`
  const ctx = io.context()
  try {
    const ignore = `${root}/${EXPORTS_DIR}/.gitignore`
    if ((await ctx.io.read(ignore)) === null) await ctx.io.write(ignore, '*\n')
    await writeText(ctx.io, `${root}/${rel}`, svg)
  } catch (err) {
    return fail(firstLine(err instanceof Error ? err.message : String(err)) || 'the file system refused')
  }
  setLast(mem, id, uiSaved(rel))
  io.invalidate()
}

/** [SP_VIS_02_14] `ask`: a draft naming the visualization, appended to the prompt box; the person sends it. */
async function ask(io: PlacesIO, mem: PlacesMemory, entry: CardEntry): Promise<void> {
  const id = entry.record.id
  const filled = await io.fill(`[vis:${id8(id)} «${entry.record.title}»] `)
  if (filled.filled) return
  setLast(mem, id, uiActionFailed('ask', filled.reason))
  io.debug(`visual: ask on vis:${id8(id)} not filled: ${filled.reason}`)
  io.invalidate()
}

/**
 * [SP_VIS_02_14] `input`: the cut value into the card's state, no redraw. A file write at most every
 * INPUT_SAVE_MS: now when the last one is that old, else one write when the gap ends, with the values of
 * then and the session folder of the press that planned it (a `/clear` in the gap writes nothing into the
 * new session's folder; review of phase 8, F1).
 */
function input(io: PlacesIO, mem: PlacesMemory, entry: CardEntry, key: string, value: string, redraw: boolean = false): void {
  const id = entry.record.id
  const next = withValue(entry, key, cutValue(value), io.now())
  if (next === entry) return
  mem.cards.set(id, next)
  if (redraw) io.invalidate()
  if (!next.saved) return
  const save = mem.inputs.get(id) ?? { at: -Infinity, due: false }
  mem.inputs.set(id, save)
  if (save.due) return
  // The folder is taken now, at the press (the context keeps it), not when the deferred write runs.
  const ctx = io.context()
  ctx.folder().catch(() => undefined)
  const write = (): void => {
    save.due = false
    save.at = io.now()
    const current = mem.cards.get(id)
    if (current?.saved) void writeRecord(io, current.record, ctx)
  }
  const wait = save.at + INPUT_SAVE_MS - io.now()
  if (wait <= 0) return write()
  save.due = true
  io.later(wait, write)
}

/** [SP_VIS_02_16] Enter in a field: its text is the field's value before the form is sent. */
function enter(io: PlacesIO, mem: PlacesMemory, entry: CardEntry, field: { key: string; value: string }): CardEntry {
  const next = withValue(entry, field.key, cutValue(field.value), io.now())
  if (next !== entry) mem.cards.set(entry.record.id, next)
  return next
}

/**
 * [SP_VIS_02_16] [SP_VIS_04_03] Submits a form or a choice: one press, one request. A press while the
 * control's request waits shows UI_PENDING; else `sent` + 1, the record written, UI_SENDING at once, the
 * request submitted, and UI_SENT or UI_NOT_SENT once the host took it or dropped it.
 */
async function request(io: PlacesIO, mem: PlacesMemory, entry: CardEntry,
  action: { kind: 'submit' | 'choice'; id: string; control: string; place: Place; option?: string }): Promise<void> {
  const id = entry.record.id
  const control = entry.picture
    ? controlViews(entry.picture.drawing.controls, entry.record.state, () => true).find(c => c.key === action.control)
    : undefined
  if (!control || control.kind !== (action.kind === 'submit' ? 'form' : 'choices')) return
  if (action.kind === 'choice' && !control.options.includes(action.option ?? '')) return
  const key = pendingKey(id, control.key)
  if (mem.pending.has(key)) {
    setLast(mem, id, UI_PENDING)
    io.invalidate()
    return
  }
  mem.pending.add(key)
  const sent = withSent(entry, control.key, io.now())
  mem.cards.set(id, sent)
  const text = action.kind === 'submit'
    ? formRequest(sent.record, control, action.place)
    : choiceRequest(sent.record, control, action.option ?? '', action.place)
  setLast(mem, id, UI_SENDING)
  io.invalidate()
  if (sent.saved) void writeRecord(io, sent.record)
  let drop: string | undefined
  try {
    drop = (await io.submit(text)).drop
  } catch (err) {
    drop = firstLine(err instanceof Error ? err.message : String(err)) || 'the host refused'
  } finally {
    mem.pending.delete(key)
  }
  if (drop !== undefined) io.debug(`visual: request of vis:${id8(id)} not sent: ${drop}`)
  setLast(mem, id, drop !== undefined ? uiNotSent(drop) : UI_SENT)
  io.invalidate()
}

/**
 * [SP_VIS_02_14] `open-page`: the visualization becomes the gallery's selected one (the page shows the one it
 * was opened from; none for `/visual page`), the server of the session starts unless it runs, the pane opens
 * (`pane`; `/visual page` answers in the chat and opens none, [SP_VIS_02_17]).
 * A start that failed shows on the pane's page line, with no last action's line.
 */
async function openPage(io: PlacesIO, mem: PlacesMemory, id: string | null, pane: boolean): Promise<PageRun | { reason: string }> {
  if (id !== null) await selectInGallery(io, id, 'open-page')
  const started = await startPage(io, mem, pageEvents(mem)).catch((err: unknown) => ({ reason: firstLine(err instanceof Error ? err.message : String(err)) || 'the start failed' }))
  if ('reason' in started) io.debug(`visual: page not started: ${started.reason}`)
  if (pane) {
    const opened = await io.openPane()
    if (!opened.placed) io.debug(`visual: pane not placed: ${opened.reason}`)
  }
  io.invalidate()
  return started
}

/** [SP_VIS_01_13] The actions of the page's events: each runs as a press does, on the port of the server's loop. */
function pageEvents(mem: PlacesMemory): PageEvents {
  return (io, action) => {
    act(io, mem, action).catch((err: unknown) => io.debug(`visual: page ${action.kind} failed: ${err instanceof Error ? err.message : String(err)}`))
  }
}

/** [SP_VIS_02_18] The page's session check (`session.start`, `turn.start`): see checkPageSession; its start is not the person's. */
export async function resumePage(io: PlacesIO, mem: PlacesMemory): Promise<void> {
  await checkPageSession(io, mem, () => startPage(io, mem, pageEvents(mem), 'auto'))
}

/**
 * [SP_SESS_02_28] The part's own start of the page of the session folder `dir`: none while the person stopped it
 * (`stopped`) or it starts or runs, none once the current session is another (rule CONC-01: the caller read `dir`);
 * the address goes to the chat once it runs. What it did, for the debug line of the caller.
 */
export async function autoStartPage(io: PlacesIO, mem: PlacesMemory, dir: string): Promise<'started' | 'stopped' | 'running' | 'failed' | 'no folder' | 'another session'> {
  if (!io.page) return 'no folder'
  const ctx = io.context()
  const folder = await ctx.folder()
  if ('reason' in folder) return 'no folder'
  if (folder.dir !== dir) return 'another session'
  const run = mem.page.run
  if (run !== null && !run.stopped && run.dir === folder.dir && (run.record.status === 'starting' || run.record.status === 'running')) return 'running'
  const record = await readJson(ctx.io, pagePath(folder.dir), asPageRecord)
  if (record?.stopped === true) return 'stopped'
  const started = await startPage(io, mem, pageEvents(mem), 'auto', dir)
  if ('reason' in started) return started.reason === ANOTHER_SESSION ? 'another session' : 'failed'
  return started.record.status !== 'running' ? 'failed' : 'started'
}

/**
 * [SP_SESS_01_16] The strip's `strip-open`: the current session's page starts as `/visual page` does (a person's
 * start) and its address opens in the system's browser. Never rejects.
 */
export async function openPageOutside(io: PlacesIO, mem: PlacesMemory): Promise<{ ok: true } | { ok: false; reason: string }> {
  const run = await openPage(io, mem, null, false)
  if ('reason' in run) return { ok: false, reason: run.reason }
  if (run.record.status !== 'running' || run.address === null) return { ok: false, reason: run.record.reason ?? run.record.status }
  return openUrl(io, run.address)
}

/** [SP_VIS_02_17] `/visual [page | lan | lan off | lan forget | stop]` (and `level <level>` of the session view part, [SP_SESS_02_23]): the line the command answers. */
export async function visualCommand(io: PlacesIO, mem: PlacesMemory, args: string): Promise<string> {
  const arg = args.trim()
  if (arg === '') {
    const opened = await io.openPane()
    return opened.placed ? CMD_PANE_OPENED : cmdPaneNotOpened(opened.reason)
  }
  if (arg === 'page') {
    const run = await openPage(io, mem, null, false)
    if ('reason' in run) return cmdPageFailed(run.reason)
    return run.record.status === 'running' && run.address !== null ? cmdPage(run.address) : cmdPageFailed(run.record.reason ?? run.record.status)
  }
  // [SP_SESS_02_40] The page for the other devices of the local network, until `lan off` or `stop`.
  if (arg === 'lan') {
    const run = await openPage(io, mem, null, false)
    if ('reason' in run) return cmdLanFailed(run.reason)
    if (run.record.status !== 'running') return cmdLanFailed(run.record.reason ?? run.record.status)
    const lan = await openLan(io, mem, run)
    return 'address' in lan ? cmdLan(lan.address, lan.plain) : cmdLanFailed(lan.reason)
  }
  // [SP_SESS_02_43] Every confirmed device asks for a code again.
  if (/^lan\s+forget$/.test(arg)) {
    const failed = await forgetDevices(io)
    return failed === null ? CMD_LAN_FORGOTTEN : cmdLanNotForgotten(failed)
  }
  if (/^lan\s+off$/.test(arg)) {
    const closed = await closeLan(io, mem).catch((err: unknown) => {
      io.debug(`visual: page not closed to the local network: ${err instanceof Error ? err.message : String(err)}`)
      return false
    })
    return closed ? CMD_LAN_CLOSED : CMD_LAN_NOT_CLOSED
  }
  // [SP_SESS_02_15] The strip the person closed for the session comes back.
  if (arg === 'strip') {
    if (!io.showStrip) return CMD_SESSION_OFF
    return (await io.showStrip()) ? CMD_STRIP_SHOWN : CMD_STRIP_FAILED
  }
  if (arg === 'stop') {
    // The server stops before any write; a `page.json` the file system refused leaves a debug line.
    await stopPage(io, mem).catch((err: unknown) => io.debug(`visual: page.json not saved at stop: ${err instanceof Error ? err.message : String(err)}`))
    io.invalidate()
    return CMD_PAGE_STOPPED
  }
  // [SP_SESS_02_23] The session's level: the part takes it as the page's `sess.level` (PlacesIO.session, its queue included).
  const level = /^level(?:\s+(\S+))?$/.exec(arg)
  if (level) {
    if (!io.session) return CMD_SESSION_OFF
    const value = level[1]
    if (value === undefined || !(SESSION_LEVELS as readonly string[]).includes(value)) return CMD_USAGE_SESSION
    return (await io.session({ type: 'sess.level', level: value })) ? cmdLevel(value) : CMD_LEVEL_FAILED
  }
  return io.session ? CMD_USAGE_SESSION : CMD_USAGE
}
