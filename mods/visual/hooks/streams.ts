// [SP_VIS_02_06] The streams of `show` calls the main agent is writing: the `turn.step` hook only records
// chunks and says when the cards should redraw; the card's render reads the stream (partial input, the
// streaming parse, Validate in the streaming mode, Draw). [SP_VIS_04_01] A stream is the stage `writing`
// until its `tool.call`; one the turn ended without a call becomes an `interrupted` record.

import { MAX_SOURCE_CHARS, MAX_TITLE, REDRAW_MIN_MS, VOCAB_VERSION } from './constants'
import { diagramsOf } from './converters'
import { draw, type Converted, type Drawing } from './draw/draw'
import { diagramKey } from './draw/ready'
import { cutText } from './errors'
import { defaultView, type Target, type View, type VisRecord } from './model'
import { inputPrefix } from './notation/jsonprefix'
import { NotationStream } from './notation/stream'
import { validate, type TreeNode } from './notation/validate'
import { VOCAB_V1 } from './notation/vocab'
import { STREAM_DIAGRAM_REASON } from './places/texts'
import { type Look, NO_THEME } from './projecttheme'
import { cleanTitle } from './show'

/** The tool name a `tool` chunk of `show` carries. */
export const SHOW_NAME = 'mcp__visual__show'

/**
 * [SP_VIS_02_12] A picture of a card: the drawing, the tree it came from, the agent's `alt`, `converted` — what the
 * converters gave each `Diagram` of the drawing, so a representation draws them the same (§02_20) —, and `look`, the
 * theme it was drawn with and its key (§02_21: a picture whose key is not the current theme's is drawn again).
 */
export type CardPicture = { drawing: Drawing; tree: TreeNode; alt: string | null; converted: Converted; look: Look }

/**
 * [SP_VIS_02_12] [SP_VIS_02_21] The picture in `look`: itself when drawn with that key, else its tree drawn again with
 * that theme and the same converter outputs (the drawing's problems go nowhere: only colours change).
 */
export function inLook(picture: CardPicture, look: Look): CardPicture {
  if (picture.look.key === look.key) return picture
  return { ...picture, drawing: draw(picture.tree, look.theme, null, picture.converted), look }
}

/** The chunk fields a stream reads (TurnStepChunk of the host, structurally). */
export type StepChunk = { readonly kind: string; readonly index?: number; readonly id?: string; readonly name?: string; readonly json?: string }

/** [SP_VIS_02_06] One `show` call being written. */
export type StreamEntry = {
  id: string
  /** The JSON text of the input so far. */
  json: string
  /** When its first chunk came: the record's `createdAt`. */
  startedAt: number
  /** The view the person picked while it was written (§02_14). */
  view: View
  /** Its `tool.call` began: the call writes the record, the turn's end does not. */
  called: boolean
  /** `source` grew past MAX_SOURCE_CHARS: no longer read, the last picture stays. */
  tooLarge: boolean
  /** What the last read gave: the title (cleaned and cut), the place (§02_01), `source`, and the JSON length it read. */
  title: string
  target: Target
  source: string
  read: number
  notation: NotationStream
  /** The last picture; a read that gives none keeps it. */
  picture: CardPicture | null
}

/**
 * [SP_VIS_02_06] The streams of the module. `chunk` takes the main agent's chunks of one response
 * (`open`: its streams by block index); `stop` closes them all. A redraw is due on `input` at most every
 * REDRAW_MIN_MS and always on the `stop` of a response that wrote a stream.
 */
export class Streams {
  private readonly entries = new Map<string, StreamEntry>()
  private redrawAt = -Infinity

  /** One chunk; true: call `$.ui.invalidate('ui.render')` now. */
  chunk(open: Map<number, StreamEntry>, c: StepChunk, now: number): boolean {
    if (c.kind === 'tool') {
      if (c.name !== SHOW_NAME || typeof c.id !== 'string' || typeof c.index !== 'number') return false
      const entry = newStream(c.id, now)
      this.entries.set(c.id, entry)
      open.set(c.index, entry)
      return this.due(now)
    }
    if (c.kind === 'input') {
      const entry = typeof c.index === 'number' ? open.get(c.index) : undefined
      if (!entry || entry.tooLarge || typeof c.json !== 'string') return false
      entry.json += c.json
      return this.due(now)
    }
    if (c.kind === 'stop' && open.size > 0) {
      open.clear()
      this.redrawAt = now
      return true
    }
    return false
  }

  /** The stream of a call, while it is written or its call runs. */
  get(id: string): StreamEntry | undefined {
    return this.entries.get(id)
  }

  /** Forgets a stream: its call settled the card. */
  delete(id: string): void {
    this.entries.delete(id)
  }

  /** [SP_VIS_04_01] The end of the main agent's turn: the streams no call took, all forgotten. */
  endTurn(): StreamEntry[] {
    const left = [...this.entries.values()].filter(entry => !entry.called)
    this.entries.clear()
    return left
  }

  private due(now: number): boolean {
    if (now - this.redrawAt < REDRAW_MIN_MS) return false
    this.redrawAt = now
    return true
  }
}

/** [SP_VIS_02_01] «Посилання»: the call's input as the model wrote it, from its whole stream; null when it cannot be read. */
export function writtenInput(entry: StreamEntry | undefined): Record<string, unknown> | null {
  if (!entry) return null
  try {
    const value: unknown = JSON.parse(entry.json)
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null
  } catch {
    return null
  }
}

function newStream(id: string, now: number): StreamEntry {
  return {
    id, json: '', startedAt: now, view: 'picture', called: false, tooLarge: false,
    title: '', target: 'chat', source: '', read: 0, notation: new NotationStream(), picture: null,
  }
}

/**
 * [SP_VIS_02_06] Reads a stream that grew since its last read: the partial input, the new part of
 * `source` pushed to the streaming parse, the picture. Past MAX_SOURCE_CHARS the stream is no longer
 * read and keeps its last picture (the call refuses `source-too-large`).
 */
export function readStream(entry: StreamEntry, look: Look = NO_THEME): void {
  if (entry.tooLarge || entry.json.length === entry.read) {
    if (entry.picture) entry.picture = inLook(entry.picture, look)
    return
  }
  entry.read = entry.json.length
  const prefix = inputPrefix(entry.json)
  entry.title = cutText(cleanTitle(prefix.title), MAX_TITLE)
  entry.target = prefix.target === 'pane' ? 'pane' : 'chat'
  if (prefix.source.length > MAX_SOURCE_CHARS) {
    entry.tooLarge = true
    return
  }
  entry.notation.push(prefix.source.slice(entry.source.length))
  entry.source = prefix.source
  entry.picture = streamPicture(entry.notation, null, look) ?? (entry.picture && inLook(entry.picture, look))
}

/**
 * [SP_VIS_02_06] The picture of a description being written: the streamed program, Validate in the
 * streaming mode, Draw with every `Diagram` unconverted; null when it gives no tree yet.
 */
export function streamPicture(notation: NotationStream, alt: string | null, look: Look = NO_THEME): CardPicture | null {
  const tree = validate(notation.program(), VOCAB_V1, { streaming: true }).tree
  if (!tree) return null
  const converted = new Map(diagramsOf(tree).map(d => [diagramKey(d.format, d.source), { reason: STREAM_DIAGRAM_REASON }] as const))
  return { drawing: draw(tree, look.theme, null, converted), tree, alt, converted, look }
}

/** [SP_VIS_02_18] The picture of a partial description (an `interrupted` record read back). */
export function partialPicture(source: string, alt: string | null, look: Look = NO_THEME): CardPicture | null {
  const notation = new NotationStream()
  notation.push(source)
  return streamPicture(notation, alt, look)
}

/**
 * [SP_VIS_04_01] The record of a stream the turn ended without a call: the partial `source` and title of
 * the last read, the stream's view; no problems (the stream's are not shown), no gallery entry. A stream that
 * read no character of `source` leaves none: null (the host rewinds a turn interrupted before the input came).
 */
export function interruptedRecord(entry: StreamEntry, now: number, look: Look = NO_THEME): VisRecord | null {
  readStream(entry, look)
  if (entry.source === '') return null
  return {
    id: entry.id,
    title: entry.title,
    alt: null,
    source: entry.source,
    stage: 'interrupted',
    errors: [],
    warnings: [],
    state: { ...defaultView(), view: entry.view },
    target: entry.target,
    vocab: VOCAB_VERSION,
    createdAt: entry.startedAt,
    updatedAt: Math.max(entry.startedAt, now),
  }
}
