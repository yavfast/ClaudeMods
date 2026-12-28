// [SP_VIS_02_12] [SP_VIS_02_18] The cards of `show` calls: where a card's picture comes from (the stream,
// the record in memory or in its file, the call's input), the memory of the last CARD_MEMORY cards, what a
// card shows by stage (CardState), and the card's side of a call and of the turn's end (settleShow,
// endTurn). The elements are drawn by card.tsx; register.tsx only binds the port (rule STRUCT-02).

import { CARD_ERROR_LINES, CARD_MEMORY, MAX_TITLE, VOCAB_VERSION, type ViewKind } from '../constants'
import { draw, type Drawing } from '../draw/draw'
import { isNativeTable, nativeText } from '../draw/native'
import { offeredViews, withRep } from '../draw/views'
import { clip, cutText, type VisError } from '../errors'
import { defaultView, id8, isObj, type Stage, type Target, type View, type VisRecord } from '../model'
import { parse } from '../notation/parse'
import { validate, type TreeNode } from '../notation/validate'
import { VOCAB_V1 } from '../notation/vocab'
import { problemLine, refusalLine, refusalPrefix } from '../result'
import { type Look, NO_THEME } from '../projecttheme'
import { checkShowInput, cleanTitle, contextTheme, drawPicture, fatalOf, NO_RECORD_CODES, type ShowOutcome, tooLarge, type ToolContext } from '../show'
import { readRecord, saveRecord, type Folder } from '../store'
import { inLook, interruptedRecord, partialPicture, readStream, type CardPicture, type StreamEntry, writtenInput } from '../streams'
import { controlViews, type ControlView, pendingKey } from './forms'
import type { PlacesIO, PlacesMemory } from './port'
import { NO_TITLE, UI_DRAWING, UI_INTERRUPTED, uiFailed, uiProblems } from './texts'

/**
 * [SP_VIS_02_12] A card in memory: its record and picture (null: nothing drawn). `saved`: the record is
 * the file's, so a view change is written; false for a card drawn from its call's input (§02_18), whose
 * view lives in memory only. `refusal`: the call was refused with no record (`<code>: <message>`); the
 * record then holds the input's title and source for the views. `last`: the line of the last action
 * (§02_12), never written to disk.
 */
export type CardEntry = { record: VisRecord; picture: CardPicture | null; saved: boolean; refusal?: string; last?: string }

/**
 * [SP_VIS_02_12] The memory of the last CARD_MEMORY cards, the least recently used going first; a
 * card's file is read once while that read is in flight. A card set while its load runs keeps the set.
 * [SP_VIS_02_21] `look` gives the current theme of ThemeMemory: a card whose picture was drawn with another key
 * is drawn again with it, synchronously, as it is taken.
 */
export class CardMemory {
  private readonly entries = new Map<string, CardEntry>()
  private readonly loads = new Map<string, Promise<CardEntry | null>>()

  constructor(private readonly max: number = CARD_MEMORY, private readonly look: () => Look = () => NO_THEME) {}

  get(id: string): CardEntry | undefined {
    let entry = this.entries.get(id)
    if (entry) {
      this.entries.delete(id)
      const picture = entry.picture && inLook(entry.picture, this.look())
      if (picture !== entry.picture) entry = { ...entry, picture }
      this.entries.set(id, entry)
    }
    return entry
  }

  set(id: string, entry: CardEntry): void {
    this.entries.delete(id)
    this.entries.set(id, entry)
    for (const oldest of this.entries.keys()) {
      if (this.entries.size <= this.max) break
      this.entries.delete(oldest)
    }
  }

  /** The card from memory, else from `loader` once per id while it runs. */
  load(id: string, loader: () => Promise<CardEntry | null>): Promise<CardEntry | null> {
    const hit = this.get(id)
    if (hit) return Promise.resolve(hit)
    let pending = this.loads.get(id)
    if (!pending) {
      pending = loader()
        .then(entry => {
          const set = this.get(id)
          if (set) return set
          if (entry) this.set(id, entry)
          return entry
        })
        .finally(() => this.loads.delete(id))
      this.loads.set(id, pending)
    }
    return pending
  }
}

/**
 * [SP_VIS_02_18] The card of a record file alone, or null with no file: a row without its output that is not running
 * (a call still queued, or a row a compaction returned without its result after a resume) is drawn only from its file.
 */
export async function fileCard(ctx: ToolContext, folder: Folder, id: string): Promise<CardEntry | null> {
  const rec = 'dir' in folder ? await readRecord(ctx.io, folder.dir, id) : null
  return rec ? { record: rec, picture: await recordPicture(ctx, rec), saved: true } : null
}

/**
 * [SP_VIS_02_18] A card with no memory: its record file, drawn by the same Draw as the call from the
 * converter cache alone, no program run (§02_09; an `interrupted` record as the stream drew it); no file — the call's input, parsed
 * and drawn without a file write or a gallery change (an interrupted call's partial input as a stream).
 */
export async function loadCard(ctx: ToolContext, id: string, input: unknown, interrupted: boolean): Promise<CardEntry> {
  const folder = await ctx.folder()
  const filed = await fileCard(ctx, folder, id)
  if (filed) return filed
  const now = ctx.io.now()
  const record = inputRecord(id, input, now)
  // An interrupted call's input is partial: drawn as the stream would draw it.
  if (interrupted) return { record: { ...record, stage: 'interrupted' }, picture: partialPicture(record.source, null, await contextTheme(ctx)), saved: false }
  const checked = checkShowInput(isObj(input) ? input : {})
  if ('refusal' in checked) return { record: { ...record, errors: [checked.refusal] }, picture: null, saved: false }
  // [SP_SESS_02_16] As the call itself: with the part on, layout syntax hints at the layout.
  const validated = validate(parse(checked.source), VOCAB_V1, { sessionOn: ctx.sessionOn === true })
  const problems: VisError[] = [...checked.problems, ...validated.problems]
  let picture: CardPicture | null = null
  if (validated.tree) {
    const pictured = await drawPicture(ctx, folder, id, validated.tree, now, { cacheOnly: true })
    picture = { drawing: pictured.drawing, tree: validated.tree, alt: checked.alt, converted: pictured.converted, look: pictured.theme }
    problems.push(...pictured.problems)
    const large = tooLarge(pictured.drawing)
    if (large) problems.push(large)
  }
  return {
    record: {
      ...record,
      title: checked.title,
      alt: checked.alt,
      source: checked.source,
      stage: picture ? 'shown' : 'failed',
      errors: problems.filter(p => p.severity === 'error'),
      warnings: problems.filter(p => p.severity === 'warning'),
    },
    picture,
    saved: false,
  }
}

/** [SP_VIS_02_18] The picture of a record read back: as the call drew it, an `interrupted` one as the stream did. */
async function recordPicture(ctx: ToolContext, rec: VisRecord): Promise<CardPicture | null> {
  if (rec.stage === 'interrupted') return partialPicture(rec.source, rec.alt, await contextTheme(ctx))
  const tree = validate(parse(rec.source), VOCAB_V1).tree
  if (!tree) return null
  const folder = await ctx.folder()
  const pictured = await drawPicture(ctx, folder, rec.id, tree, ctx.io.now(), { cacheOnly: true })
  return { drawing: pictured.drawing, tree, alt: rec.alt, converted: pictured.converted, look: pictured.theme }
}

/**
 * [SP_VIS_02_18] A record kept in memory only, from a call's input as written: its title and source for
 * the title line and the views, stage `failed` with no problems until the caller sets them.
 */
export function inputRecord(id: string, input: unknown, now: number): VisRecord {
  const value = isObj(input) ? input : {}
  return {
    id,
    title: typeof value.title === 'string' ? cutText(cleanTitle(value.title), MAX_TITLE) : '',
    alt: null,
    source: typeof value.source === 'string' ? value.source : '',
    stage: 'failed', errors: [], warnings: [],
    state: defaultView(), target: value.target === 'pane' ? 'pane' : 'chat', vocab: VOCAB_VERSION, createdAt: now, updatedAt: now,
  }
}

/** [SP_VIS_02_12] The card of a call refused with no record: UI_FAILED from the refusal, the input in the views. */
export function refusedCard(id: string, refusal: string, input: unknown, now: number): CardEntry {
  return { record: inputRecord(id, input, now), picture: null, saved: false, refusal }
}

/** [SP_VIS_02_12] What a card shows: the title line, the stage, the view, the picture, the description, the status lines. */
export type CardState = {
  id: string
  /** The title line: the title, or NO_TITLE while there is none. */
  title: string
  stage: Stage | 'refused'
  view: View
  picture: CardPicture | null
  /** The description the `source` view shows. */
  source: string
  /** The status line, then the error lines of a failed card; empty: none. */
  status: string[]
  /** [SP_VIS_02_16] The controls of a `shown` card; empty otherwise. */
  controls: ControlView[]
  /** [SP_VIS_02_16] The stream's picture has controls: UI_FORM_WAIT in their place. */
  formWait: boolean
  /** [SP_VIS_02_12] The line of the last action; null: none. */
  last: string | null
  /** [SP_VIS_02_12] A card of `target: pane` while written or shown: the title and one line, no picture. */
  onPane: boolean
  /** [SP_VIS_02_20] The representations a shown picture offers, in order; empty — no list of representations. */
  views: ViewKind[]
  /** [SP_VIS_02_20] The representation drawn: `state.rep` when offered, else null (the agent's kinds). */
  rep: ViewKind | null
  /** [SP_VIS_02_23] The Markdown of a native table shown in place of the picture (view `picture`); null: the picture. */
  native: string | null
}

/** [SP_VIS_02_12] The card's form of a state: `target: pane` and `shown` — the short card (the pane draws the full body). */
function asCard(state: CardState, target: Target): CardState {
  return target === 'pane' && state.stage === 'shown' ? { ...state, onPane: true } : state
}

/** The text of a tool's output: a string, or the text parts of a content list. */
export function outputText(output: unknown): string {
  if (typeof output === 'string') return output
  if (Array.isArray(output)) {
    return output.map(part => (isObj(part) && typeof part.text === 'string' ? part.text : '')).join('')
  }
  return ''
}

/**
 * [SP_VIS_02_18] The refusal of `show` with no record in a card's output: `<code>: <message>` of its first
 * line when the code is one of NO_RECORD_CODES (§04_01), else null (a `failed` call's line has a record).
 */
export function refusalOf(output: unknown): string | null {
  const prefix = refusalPrefix('drawn')
  const first = outputText(output).split('\n', 1)[0] ?? ''
  if (!first.startsWith(prefix)) return null
  const tail = first.slice(prefix.length)
  return NO_RECORD_CODES.has(tail.split(':', 1)[0] ?? '') ? tail : null
}

/**
 * [SP_VIS_02_18] A call another hook or the host refused, so `show` never saw it: the first line of its error; null for
 * any other row. `show` itself answers with a result, never with an error.
 */
function refusedAbove(props: CardProps): string | null {
  if (props.isErrored !== true || props.isRunning || props.isInterrupted) return null
  const first = (outputText(props.output).split('\n', 1)[0] ?? '').replace(/^Error: /, '').trim()
  return clip(first || 'the call was refused')
}

/**
 * [SP_VIS_02_12] The state of a card while its description is written (or its call runs). `native`: the place shows a
 * table tree as the host's own ([SP_VIS_02_23]).
 */
export function streamState(entry: StreamEntry, interrupted: boolean, look: Look = NO_THEME, native: boolean = false): CardState {
  readStream(entry, look)
  const shown = placed(entry.picture, null, entry.view, native)
  return {
    id: entry.id,
    title: entry.title === '' ? NO_TITLE : entry.title,
    stage: interrupted ? 'interrupted' : 'writing',
    view: entry.view,
    picture: shown.picture,
    source: entry.source,
    status: [interrupted ? UI_INTERRUPTED : UI_DRAWING],
    controls: [],
    formWait: !interrupted && (entry.picture?.drawing.controls.length ?? 0) > 0,
    last: null,
    onPane: !interrupted && entry.target === 'pane',
    views: [],
    rep: null,
    native: shown.native,
  }
}

/**
 * [SP_VIS_02_12] The state of a card from memory; `interrupted`: the call row says so. `enabled` says
 * whether a control may send now (false while its request waits, §04_03). [SP_VIS_02_23] `native`: the place shows a
 * table tree in the view `picture` as the host's own table (a card and the pane where the surface draws `Svg`).
 */
export function recordState(
  entry: CardEntry, interrupted: boolean, enabled: (control: string) => boolean = () => true, debug?: (line: string) => void,
  native: boolean = false,
): CardState {
  const rec = entry.record
  const title = rec.title === '' ? NO_TITLE : rec.title
  const last = entry.last ?? null
  if (entry.refusal !== undefined) {
    return {
      id: rec.id, title, stage: 'refused', view: rec.state.view, picture: null, source: rec.source,
      status: [uiFailed(entry.refusal)], controls: [], formWait: false, last, onPane: false, views: [], rep: null, native: null,
    }
  }
  const stage: Stage = interrupted ? 'interrupted' : rec.stage
  const agents = stage === 'failed' ? null : entry.picture
  // [SP_VIS_02_20] Only a shown picture offers representations; the text alternative and the data view stay the agent's.
  const views = stage === 'shown' && agents ? offeredReps(agents.tree) : []
  const asked = rec.state.rep !== null && views.includes(rec.state.rep) ? rec.state.rep : null
  const shown = placed(agents, asked, rec.state.view, native, debug)
  const picture = shown.picture
  // A representation whose drawing failed leaves the agent's picture, and `As drawn` marked.
  const rep = shown.rep
  return {
    id: rec.id,
    title,
    stage,
    view: rec.state.view,
    picture,
    source: rec.source,
    status: statusOf(stage, rec),
    controls: stage === 'shown' && picture ? controlViews(picture.drawing.controls, rec.state, enabled) : [],
    formWait: false,
    last,
    onPane: false,
    views,
    rep,
    native: shown.native,
  }
}

/**
 * [SP_VIS_02_20] [SP_VIS_02_23] What a place shows of a picture with a representation asked: the native table of the tree
 * drawn when the place takes one (view `picture`), else the picture; `rep` is the representation shown, null when its
 * drawing failed.
 */
function placed(
  agents: CardPicture | null, asked: ViewKind | null, view: View, native: boolean, debug?: (line: string) => void,
): { picture: CardPicture | null; rep: ViewKind | null; native: string | null } {
  if (!agents) return { picture: null, rep: null, native: null }
  if (view === 'picture' && native) {
    const text = nativeOf(agents.tree, asked)
    if (text !== null) return { picture: agents, rep: asked, native: text }
  }
  const picture = repPicture(agents, asked, debug)
  // The representation is shown when its drawing is (a failed one leaves the agent's picture, `As drawn` marked).
  return { picture, rep: picture === agents ? null : asked, native: null }
}

const OFFERED = new WeakMap<TreeNode, ViewKind[]>()
const REPS = new WeakMap<CardPicture, Map<ViewKind, Drawing | null>>()
const NATIVE = new WeakMap<TreeNode, Map<ViewKind | null, string | null>>()

/** [SP_VIS_02_20] The representations a tree offers, counted once per tree. */
export function offeredReps(tree: TreeNode): ViewKind[] {
  let views = OFFERED.get(tree)
  if (!views) OFFERED.set(tree, (views = offeredViews(tree)))
  return views
}

/**
 * [SP_VIS_02_20] [SP_VIS_02_22] The picture with a representation the tree offers (null: the agent's kinds, the picture
 * itself): the tree converted and drawn with the same theme and converter outcomes, as wide as it needs itself, once per
 * picture and representation (a picture of another theme is another one, `inLook`); its problems go nowhere. A drawing
 * that failed (`draw-failed`) is kept as null and leaves the call's picture and one debug line. The tree, the alternative
 * and the data view stay the agent's. `drawer`: Draw, a test's seam.
 */
export function repPicture(picture: CardPicture, rep: ViewKind | null, debug?: (line: string) => void, drawer: typeof draw = draw): CardPicture {
  if (rep === null) return picture
  let memo = REPS.get(picture)
  if (!memo) REPS.set(picture, (memo = new Map()))
  let drawing = memo.get(rep)
  if (drawing === undefined) {
    const drawn = drawer(withRep(picture.tree, rep), picture.look.theme, null, picture.converted)
    const failed = drawn.problems.find(p => p.code === 'draw-failed')
    if (failed) debug?.(`visual: representation ${rep} not drawn, the agent's picture stays: ${failed.message}`)
    drawing = failed ? null : drawn
    memo.set(rep, drawing)
  }
  return drawing ? { ...picture, drawing } : picture
}

/**
 * [SP_VIS_02_23] The Markdown of the tree drawn (the agent's with the representation) when it is a native table, else
 * null; once per tree and representation.
 */
export function nativeOf(tree: TreeNode, rep: ViewKind | null): string | null {
  let memo = NATIVE.get(tree)
  if (!memo) NATIVE.set(tree, (memo = new Map()))
  let text = memo.get(rep)
  if (text === undefined) {
    const drawn = rep === null ? tree : withRep(tree, rep)
    text = isNativeTable(drawn) ? nativeText(drawn) : null
    memo.set(rep, text)
  }
  return text
}

/** [SP_VIS_02_12] A call still running with neither stream nor memory (another agent's call, a reloaded module). */
export function runningState(id: string): CardState {
  return { id, title: NO_TITLE, stage: 'writing', view: 'picture', picture: null, source: '', status: [UI_DRAWING], controls: [], formWait: false, last: null, onPane: false, views: [], rep: null, native: null }
}

/** [SP_VIS_02_12] The status lines by stage (the table of §02_12). */
function statusOf(stage: Stage, rec: VisRecord): string[] {
  switch (stage) {
    case 'writing':
      return [UI_DRAWING]
    case 'interrupted':
      return [UI_INTERRUPTED]
    case 'shown':
      return rec.errors.length + rec.warnings.length > 0 ? [uiProblems(rec.errors.length, rec.warnings.length)] : []
    case 'failed': {
      const fatal = fatalOf(rec.errors)
      const rest = rec.errors.filter(p => p !== fatal).slice(0, CARD_ERROR_LINES).map(problemLine)
      return [uiFailed(`${fatal.code}: ${fatal.message}`), ...rest]
    }
  }
}

/**
 * [SP_VIS_02_14] A card after a view was picked: the record's view, `updatedAt` moved on. The caller
 * writes a `saved` record to its file; a card from the input keeps the view in memory only.
 */
export function withView(entry: CardEntry, view: View, now: number): CardEntry {
  if (entry.record.state.view === view) return entry
  const record: VisRecord = { ...entry.record, state: { ...entry.record.state, view }, updatedAt: Math.max(entry.record.updatedAt, now) }
  return { ...entry, record }
}

/**
 * [SP_VIS_02_14] A card after a representation was picked (`null` — the agent's kinds): the record's `rep`, the view
 * back to the picture, `updatedAt` moved on. The caller checks the kind is offered and writes a `saved` record.
 */
export function withRepChoice(entry: CardEntry, rep: ViewKind | null, now: number): CardEntry {
  if (entry.record.state.rep === rep && entry.record.state.view === 'picture') return entry
  const record: VisRecord = { ...entry.record, state: { ...entry.record.state, rep, view: 'picture' }, updatedAt: Math.max(entry.record.updatedAt, now) }
  return { ...entry, record }
}

/** [SP_VIS_02_14] A card after a field's value changed (already cut, §01_10). */
export function withValue(entry: CardEntry, key: string, value: string, now: number): CardEntry {
  if (entry.record.state.values[key] === value) return entry
  const state = { ...entry.record.state, values: { ...entry.record.state.values, [key]: value } }
  return { ...entry, record: { ...entry.record, state, updatedAt: Math.max(entry.record.updatedAt, now) } }
}

/** [SP_VIS_04_03] A card after a request of a control was submitted: `sent[<control key>]` + 1. */
export function withSent(entry: CardEntry, control: string, now: number): CardEntry {
  const sent = { ...entry.record.state.sent, [control]: (entry.record.state.sent[control] ?? 0) + 1 }
  const state = { ...entry.record.state, sent }
  return { ...entry, record: { ...entry.record, state, updatedAt: Math.max(entry.record.updatedAt, now) } }
}

/** [SP_VIS_02_12] Sets the line of the last action of a card in memory (a card no longer there keeps none). */
export function setLast(mem: PlacesMemory, id: string, line: string): void {
  const entry = mem.cards.get(id)
  if (entry) mem.cards.set(id, { ...entry, last: line })
}

/**
 * [SP_VIS_01_04] Writes a record to the session folder of `ctx` (the current operation's by default: a
 * deferred write passes the one its press took, rule CONC-01); a failure leaves one debug line (rule
 * ERR-01). Only a card whose record is the file's (`saved`) is written.
 */
export async function writeRecord(io: PlacesIO, record: VisRecord, ctx: ToolContext = io.context()): Promise<void> {
  // Queued at the call, before the folder is known: the writes of one record land in the order of the calls,
  // even when a deferred write's folder was taken earlier (rule CONC-01).
  await ctx.chains.run(`record-write:${record.id}`, async () => {
    try {
      const folder = await ctx.folder()
      if ('reason' in folder) {
        io.debug(`visual: vis:${id8(record.id)} not saved: ${folder.reason}`)
        return
      }
      await saveRecord(ctx.io, folder.dir, record, ctx.chains)
    } catch (err) {
      io.debug(`visual: vis:${id8(record.id)} not saved: ${err instanceof Error ? err.message : String(err)}`)
    }
  })
}

/** The props of a `show` row the card reads (ToolUse, structurally). */
export type CardProps = { tool_use_id: string; input: unknown; output?: unknown; isRunning: boolean; isInterrupted: boolean; isErrored?: boolean }

/**
 * [SP_VIS_02_12] [SP_VIS_02_18] What a card shows: memory (the call's outcome, the turn's end, a loaded
 * record), else the stream, else a refusal with no record in the row's output, else a call not resolved
 * yet (running; or no output: the record's file, an input `show` would refuse, else waiting), else a call refused
 * above `show` (an error with no record's file), else the
 * record's file or the call's input (loaded once into memory).
 */
export async function cardState(io: PlacesIO, mem: PlacesMemory, props: CardProps, signal?: AbortSignal, native: boolean = false): Promise<CardState> {
  const id = props.tool_use_id
  const enabled = (control: string): boolean => !mem.pending.has(pendingKey(id, control))
  const entry = mem.cards.get(id)
  if (entry) return asCard(recordState(entry, props.isInterrupted, enabled, io.debug, native), entry.record.target)
  const above = refusedAbove(props)
  const stream = mem.streams.get(id)
  if (stream && !stream.called && above !== null) {
    mem.streams.delete(id)
    const refused = refusedCard(id, above, props.input, io.now())
    mem.cards.set(id, refused)
    return recordState(refused, false)
  }
  if (stream) return streamState(stream, props.isInterrupted, mem.themes.current(), native)
  const refusal = refusalOf(props.output)
  if (refusal !== null) {
    const refused = refusedCard(id, refusal, props.input, io.now())
    mem.cards.set(id, refused)
    return recordState(refused, props.isInterrupted)
  }
  if (props.isRunning) return runningState(id)
  if (props.output === undefined && !props.isInterrupted) {
    // No output and not running: a queued call, or a row a compaction returned without its result after a
    // resume. Only its file can tell, or an input `show` refuses with no record; else it waits (an input
    // drawn into memory would hide a later refusal). The input is judged only once `source` has begun:
    // the schema puts `title` first, so it is whole by then, while an input still written lacks `source`.
    const ctx = io.context(signal)
    const filed = await mem.cards.load(id, async () => fileCard(ctx, await ctx.folder(), id))
    if (filed) return asCard(recordState(filed, false, enabled, io.debug, native), filed.record.target)
    const input = isObj(props.input) ? props.input : {}
    const checked = typeof input.source === 'string' && input.source !== '' ? checkShowInput(input) : null
    if (checked && 'refusal' in checked) {
      // Kept in memory, so its view buttons act on it (review of phase 8, F11): `show` refuses this input alike.
      const refused = refusedCard(id, refusalOf(refusalLine('drawn', checked.refusal)) ?? '', props.input, io.now())
      mem.cards.set(id, refused)
      return recordState(refused, false)
    }
    return runningState(id)
  }
  if (above !== null) {
    // The record's file first: an error may also stand over a call that drew (a hook above withheld its result).
    const ctx = io.context(signal)
    const filed = await mem.cards.load(id, async () => fileCard(ctx, await ctx.folder(), id))
    // The load may be the one a draw before the error began; with no file the call is refused, never drawn from its input.
    const known = filed ?? mem.cards.get(id)
    if (known) return asCard(recordState(known, false, enabled, io.debug, native), known.record.target)
    const refused = refusedCard(id, above, props.input, io.now())
    mem.cards.set(id, refused)
    return recordState(refused, false)
  }
  const loaded = await mem.cards.load(id, () => loadCard(io.context(signal), id, props.input, props.isInterrupted))
  return loaded ? asCard(recordState(loaded, props.isInterrupted, enabled, io.debug, native), loaded.record.target) : runningState(id)
}

/**
 * [SP_VIS_02_12] [SP_VIS_02_14] The card of a settled `show` call: its record and picture, or the refusal
 * with no record. A view the person picked while the call ran (the stream's) wins over the record's and
 * is written again (review of phase 7, F5). An abandoned call wrote no record (§02_01): its card keeps a
 * view change in memory only.
 */
export function settleShow(io: PlacesIO, mem: PlacesMemory, id: string, input: unknown, out: ShowOutcome, aborted: boolean): void {
  const view = mem.streams.get(id)?.view
  if (out.record) {
    const picture = out.drawing && out.tree ? { drawing: out.drawing, tree: out.tree, alt: out.record.alt, converted: out.converted, look: out.look } : null
    let entry: CardEntry = { record: out.record, picture, saved: !aborted }
    if (view !== undefined && view !== entry.record.state.view) {
      entry = withView(entry, view, io.now())
      if (entry.saved) void writeRecord(io, entry.record)
    }
    mem.cards.set(id, entry)
    return
  }
  const refusal = refusalOf(out.text)
  if (refusal !== null) mem.cards.set(id, refusedCard(id, refusal, input, io.now()))
}

/**
 * [SP_VIS_04_01] The end of the main agent's turn: each stream no call took becomes an `interrupted` record, but one
 * whose input is whole: its call was refused above `show` or interrupted before it ran, and the row tells which.
 */
export async function endTurn(io: PlacesIO, mem: PlacesMemory): Promise<void> {
  const left = mem.streams.endTurn().filter(entry => writtenInput(entry) === null)
  if (left.length === 0) return
  const ctx = io.context()
  const folder = await ctx.folder()
  if ('reason' in folder) io.debug(`visual: interrupted records not saved: ${folder.reason}`)
  for (const entry of left) {
    const record = interruptedRecord(entry, io.now(), mem.themes.current())
    if (!record) continue
    mem.cards.set(entry.id, { record, picture: entry.picture, saved: 'dir' in folder })
    if ('dir' in folder) await saveRecord(ctx.io, folder.dir, record, ctx.chains)
  }
  io.invalidate()
}
