// [SP_VIS_02_14] [SP_VIS_02_16] [SP_VIS_02_17] What a press does on a card or the pane, and the command
// `/visual`. No action but a form's or a choice's starts a model turn. A press handler starts the work and
// returns (`void act(…)`): the memory changes before the first wait, so a second press sees them; a
// failure of the work writes the last action's line and one debug line (rule ERR-01).

import { INPUT_SAVE_MS } from '../constants'
import { id8, type View } from '../model'
import { firstLine } from '../store'
import { setLast, withSent, withValue, withView, writeRecord, type CardEntry } from './cards'
import { choiceRequest, controlViews, cutValue, formRequest, pendingKey, type Place } from './forms'
import { changeGallery, stepped, withSelected } from './gallery'
import type { PlacesIO, PlacesMemory } from './port'
import {
  CMD_PAGE_LATER, CMD_PANE_OPENED, CMD_USAGE, cmdPaneNotOpened, UI_PENDING, UI_SENT, uiActionFailed, uiNotSent, uiSaved,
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
  | { kind: 'input'; id: string; key: string; value: string }
  /** A form's button, or Enter in its field (`field`: that field's key and text, applied first). */
  | { kind: 'submit'; id: string; control: string; place: Place; field?: { key: string; value: string } }
  | { kind: 'choice'; id: string; control: string; option: string; place: Place }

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
      io.debug(`visual: open-page on vis:${id8(action.id)} comes with the page (plan phase 9)`)
      return
  }
  const entry = mem.cards.get(action.id)
  if (!entry || entry.refusal !== undefined || entry.record.stage !== 'shown') return
  switch (action.kind) {
    case 'to-pane':
      return toPane(io, mem, action.id)
    case 'save':
      return save(io, mem, entry)
    case 'ask':
      return ask(io, mem, entry)
    case 'input':
      return input(io, mem, entry, action.key, action.value)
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

/** [SP_VIS_02_13] `select`, `previous`, `next`: the gallery's selection of the current session. */
async function moveSelection(io: PlacesIO, mem: PlacesMemory, action: { kind: 'select'; id: string } | { kind: 'previous' | 'next' }): Promise<void> {
  const ctx = io.context()
  try {
    const folder = await ctx.folder()
    if ('reason' in folder) return
    const changed = await changeGallery(ctx, folder.dir, g => (action.kind === 'select' ? withSelected(g, action.id) : stepped(g, action.kind)))
    if (changed) io.invalidate()
  } catch (err) {
    io.debug(`visual: ${action.kind} not saved: ${err instanceof Error ? err.message : String(err)}`)
  }
}

/** [SP_VIS_02_14] `to-pane`: the gallery selects the visualization when it holds it, then the pane opens. */
async function toPane(io: PlacesIO, mem: PlacesMemory, id: string): Promise<void> {
  const ctx = io.context()
  try {
    const folder = await ctx.folder()
    const selected = 'dir' in folder && await changeGallery(ctx, folder.dir, g => withSelected(g, id))
    if (!selected) io.debug(`visual: vis:${id8(id)} is not selected in the gallery (not in it, already selected, or no session folder)`)
  } catch (err) {
    io.debug(`visual: to-pane of vis:${id8(id)} not saved: ${err instanceof Error ? err.message : String(err)}`)
  }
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
  const svg = entry.picture?.drawing.svg ?? ''
  if (svg === '') return fail('the picture is empty')
  const root = (await io.root())?.replace(/\/+$/, '')
  if (!root) return fail('this session has no project root')
  const rel = `${EXPORTS_DIR}/${slugOf(entry.record.title)}-${id8(id)}.svg`
  const ctx = io.context()
  try {
    const ignore = `${root}/${EXPORTS_DIR}/.gitignore`
    if ((await ctx.io.read(ignore)) === null) await ctx.io.write(ignore, '*\n')
    await ctx.io.write(`${root}/${rel}`, svg)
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
 * INPUT_SAVE_MS: now when the last one is that old, else one write when the gap ends, with the values of then.
 */
function input(io: PlacesIO, mem: PlacesMemory, entry: CardEntry, key: string, value: string): void {
  const id = entry.record.id
  const next = withValue(entry, key, cutValue(value), io.now())
  if (next === entry) return
  mem.cards.set(id, next)
  if (!next.saved) return
  const save = mem.inputs.get(id) ?? { at: -Infinity, due: false }
  mem.inputs.set(id, save)
  if (save.due) return
  const write = (): void => {
    save.due = false
    save.at = io.now()
    const current = mem.cards.get(id)
    if (current?.saved) void writeRecord(io, current.record)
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
 * control's request waits shows UI_PENDING; else `sent` + 1, the record written, the request submitted,
 * and UI_SENT or UI_NOT_SENT once the host took it or dropped it.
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

/** [SP_VIS_02_17] `/visual [page | stop]`: the line the command answers. */
export async function visualCommand(io: PlacesIO, args: string): Promise<string> {
  const arg = args.trim()
  if (arg === '') {
    const opened = await io.openPane()
    return opened.placed ? CMD_PANE_OPENED : cmdPaneNotOpened(opened.reason)
  }
  if (arg === 'page' || arg === 'stop') return CMD_PAGE_LATER
  return CMD_USAGE
}
