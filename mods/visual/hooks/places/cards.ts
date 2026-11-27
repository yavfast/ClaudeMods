// [SP_VIS_02_12] [SP_VIS_02_18] The cards of `show` calls: where a card's picture comes from (the stream,
// the record in memory or in its file, the call's input), the memory of the last CARD_MEMORY cards, and
// what a card shows by stage (CardState). The elements are drawn by card.tsx; binding is in register.tsx.

import { CARD_ERROR_LINES, CARD_MEMORY, MAX_TITLE, VOCAB_VERSION } from '../constants'
import { cutText, type VisError } from '../errors'
import { defaultView, isObj, type Stage, type View, type VisRecord } from '../model'
import { parse } from '../notation/parse'
import { validate } from '../notation/validate'
import { VOCAB_V1 } from '../notation/vocab'
import { problemLine, refusalPrefix } from '../result'
import { checkShowInput, cleanTitle, drawPicture, fatalOf, NO_RECORD_CODES, tooLarge, type ToolContext } from '../show'
import { readRecord, type Folder } from '../store'
import { partialPicture, readStream, type CardPicture, type StreamEntry } from '../streams'
import { NO_TITLE, UI_DRAWING, UI_INTERRUPTED, uiFailed, uiProblems } from './texts'

/**
 * [SP_VIS_02_12] A card in memory: its record and picture (null: nothing drawn). `saved`: the record is
 * the file's, so a view change is written; false for a card drawn from its call's input (§02_18), whose
 * view lives in memory only. `refusal`: the call was refused with no record (`<code>: <message>`); the
 * record then holds the input's title and source for the views.
 */
export type CardEntry = { record: VisRecord; picture: CardPicture | null; saved: boolean; refusal?: string }

/**
 * [SP_VIS_02_12] The memory of the last CARD_MEMORY cards, the least recently used going first; a
 * card's file is read once while that read is in flight. A card set while its load runs keeps the set.
 */
export class CardMemory {
  private readonly entries = new Map<string, CardEntry>()
  private readonly loads = new Map<string, Promise<CardEntry | null>>()

  constructor(private readonly max: number = CARD_MEMORY) {}

  get(id: string): CardEntry | undefined {
    const entry = this.entries.get(id)
    if (entry) {
      this.entries.delete(id)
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
  if (interrupted) return { record: { ...record, stage: 'interrupted' }, picture: partialPicture(record.source, null), saved: false }
  const checked = checkShowInput(isObj(input) ? input : {})
  if ('refusal' in checked) return { record: { ...record, errors: [checked.refusal] }, picture: null, saved: false }
  const validated = validate(parse(checked.source), VOCAB_V1)
  const problems: VisError[] = [...checked.problems, ...validated.problems]
  let picture: CardPicture | null = null
  if (validated.tree) {
    const pictured = await drawPicture(ctx, folder, id, validated.tree, now, { cacheOnly: true })
    picture = { drawing: pictured.drawing, tree: validated.tree, alt: checked.alt }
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
  if (rec.stage === 'interrupted') return partialPicture(rec.source, rec.alt)
  const tree = validate(parse(rec.source), VOCAB_V1).tree
  if (!tree) return null
  const folder = await ctx.folder()
  const pictured = await drawPicture(ctx, folder, rec.id, tree, ctx.io.now(), { cacheOnly: true })
  return { drawing: pictured.drawing, tree, alt: rec.alt }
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
    state: defaultView(), vocab: VOCAB_VERSION, createdAt: now, updatedAt: now,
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

/** [SP_VIS_02_12] The state of a card while its description is written (or its call runs). */
export function streamState(entry: StreamEntry, interrupted: boolean): CardState {
  readStream(entry)
  return {
    id: entry.id,
    title: entry.title === '' ? NO_TITLE : entry.title,
    stage: interrupted ? 'interrupted' : 'writing',
    view: entry.view,
    picture: entry.picture,
    source: entry.source,
    status: [interrupted ? UI_INTERRUPTED : UI_DRAWING],
  }
}

/** [SP_VIS_02_12] The state of a card from memory; `interrupted`: the call row says so. */
export function recordState(entry: CardEntry, interrupted: boolean): CardState {
  const rec = entry.record
  const title = rec.title === '' ? NO_TITLE : rec.title
  if (entry.refusal !== undefined) {
    return { id: rec.id, title, stage: 'refused', view: rec.state.view, picture: null, source: rec.source, status: [uiFailed(entry.refusal)] }
  }
  const stage: Stage = interrupted ? 'interrupted' : rec.stage
  return {
    id: rec.id,
    title,
    stage,
    view: rec.state.view,
    picture: stage === 'failed' ? null : entry.picture,
    source: rec.source,
    status: statusOf(stage, rec),
  }
}

/** [SP_VIS_02_12] A call still running with neither stream nor memory (another agent's call, a reloaded module). */
export function runningState(id: string): CardState {
  return { id, title: NO_TITLE, stage: 'writing', view: 'picture', picture: null, source: '', status: [UI_DRAWING] }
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
