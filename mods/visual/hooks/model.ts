// [SP_VIS_01_01] [SP_VIS_01_03] The records the mod keeps in its session folder: one VisRecord per call
// of `show`, the session gallery, and the field checks a file passes when read (§01_04: a file that fails
// them counts as missing). A record never holds a drawing: the drawing comes again from `source` and
// `vocab` (§05_02).

import { GALLERY_MAX, MAX_ALT, MAX_SOURCE_CHARS, MAX_TITLE, viewKindOf, type ViewKind } from './constants'
import type { VisError } from './errors'

/** [SP_VIS_04_01] The stage of a visualization. */
export type Stage = 'writing' | 'shown' | 'failed' | 'interrupted'

/** [SP_VIS_01_01] What a card or the pane shows: the picture or one of the views. */
export type View = 'picture' | 'source' | 'data'

/** [SP_VIS_01_01] What the card and the pane show, and the values of the controls. */
export type ViewState = {
  view: View
  /** `<control key>/<field name>` → the value the person typed. */
  values: Record<string, string>
  /** Control key → requests sent from that form or choice. */
  sent: Record<string, number>
  /** `NodeBox.key` of the node picked on the page. */
  node: string | null
  /**
   * [SP_VIS_01_01] The representation the person picked (C_VIS_DEC_16); null — the agent's kinds. A record without
   * it, or with a value that is no kind, reads as null; one the visualization does not offer draws as null (§02_20).
   */
  rep: ViewKind | null
}

/** [SP_VIS_01_01] [SP_VIS_02_01] Where `show` put a visualization: the card in the chat, or the pane. */
export type Target = 'chat' | 'pane'

/** [SP_VIS_01_01] One visualization: a call of `show` with its description, stage, problems and view. */
export type VisRecord = {
  /** `tool_use_id` of the call. */
  id: string
  title: string
  /** The agent's text alternative; null: the mod builds it (§02_10). */
  alt: string | null
  source: string
  stage: Stage
  errors: VisError[]
  warnings: VisError[]
  state: ViewState
  /** [SP_VIS_02_01] The place the agent picked; a record written before phase 9 has none and reads as `chat`. */
  target: Target
  vocab: string
  createdAt: number
  updatedAt: number
}

/** [SP_VIS_01_03] The session gallery: shown records from the oldest to the newest, and the one picked. */
export type GalleryIndex = { order: string[]; selected: string | null }

/** [SP_VIS_01_01] The view of a new record. */
export function defaultView(): ViewState {
  return { view: 'picture', values: {}, sent: {}, node: null, rep: null }
}

/** [SP_VIS_01_03] The gallery of a session that has none yet. */
export function emptyGallery(): GalleryIndex {
  return { order: [], selected: null }
}

/** [SP_VIS_01_01] `id8`: the first 8 characters of the id after the prefix `toolu_` (`vis:ab12cd34`). */
export function id8(id: string): string {
  return (id.startsWith('toolu_') ? id.slice('toolu_'.length) : id).slice(0, 8)
}

/**
 * [SP_VIS_01_03] The gallery after a record was shown: an id already in `order` keeps its place; past
 * GALLERY_MAX the oldest go, and `selected` that went becomes null.
 */
export function withShown(gallery: GalleryIndex, id: string, max: number = GALLERY_MAX): GalleryIndex {
  const order = gallery.order.includes(id) ? [...gallery.order] : [...gallery.order, id]
  const kept = order.length > max ? order.slice(order.length - max) : order
  const selected = gallery.selected !== null && kept.includes(gallery.selected) ? gallery.selected : null
  return { order: kept, selected }
}

const STAGES: ReadonlySet<string> = new Set(['writing', 'shown', 'failed', 'interrupted'])
const VIEWS: ReadonlySet<string> = new Set(['picture', 'source', 'data'])
const SOURCES: ReadonlySet<string> = new Set(['parser', 'validator', 'draw', 'converter', 'tool'])
const SEVERITIES: ReadonlySet<string> = new Set(['error', 'warning'])

type Obj = Record<string, unknown>

export function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isText(value: unknown, max: number = Infinity): value is string {
  return typeof value === 'string' && value.length <= max
}

function isTextOrNull(value: unknown, max: number = Infinity): value is string | null {
  return value === null || isText(value, max)
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function isError(value: unknown): value is VisError {
  return isObj(value) && SOURCES.has(value.source as string) && isText(value.code) && SEVERITIES.has(value.severity as string)
    && isTextOrNull(value.statement) && isTextOrNull(value.component) && isTextOrNull(value.path)
    && isText(value.message) && isTextOrNull(value.hint)
}

function isView(value: unknown): value is ViewState {
  if (!isObj(value) || !VIEWS.has(value.view as string) || !isTextOrNull(value.node)) return false
  const { values, sent } = value
  return isObj(values) && Object.values(values).every(v => isText(v))
    && isObj(sent) && Object.values(sent).every(isCount)
}

/** [SP_VIS_01_04] A record as read from `vis/<id>.json`, or null when a field fails its check; no `target` — `chat`. */
export function asRecord(value: unknown): VisRecord | null {
  if (!isObj(value)) return null
  const v = value
  const partial = v.stage === 'interrupted'
  const ok = isText(v.id) && v.id !== ''
    && isText(v.title, MAX_TITLE) && (partial || v.title !== '')
    && isTextOrNull(v.alt, MAX_ALT)
    && isText(v.source, MAX_SOURCE_CHARS) && (partial || v.source !== '')
    && STAGES.has(v.stage as string)
    && Array.isArray(v.errors) && v.errors.every(isError)
    && Array.isArray(v.warnings) && v.warnings.every(isError)
    && isView(v.state) && isText(v.vocab)
    && isCount(v.createdAt) && isCount(v.updatedAt) && v.updatedAt >= v.createdAt
    && (v.target === undefined || v.target === 'chat' || v.target === 'pane')
  if (!ok) return null
  const state = v.state as Record<string, unknown>
  return { ...v, target: v.target ?? 'chat', state: { ...state, rep: viewKindOf(state.rep) } } as VisRecord
}

/** [SP_VIS_01_04] The gallery as read from `gallery.json`, or null when a field fails its check. */
export function asGallery(value: unknown): GalleryIndex | null {
  if (!isObj(value) || !Array.isArray(value.order)) return null
  const order = value.order
  if (!order.every(id => isText(id) && id !== '') || new Set(order).size !== order.length || order.length > GALLERY_MAX) return null
  const selected = value.selected
  if (!(selected === null || (isText(selected) && order.includes(selected)))) return null
  return { order: order as string[], selected: selected as string | null }
}
