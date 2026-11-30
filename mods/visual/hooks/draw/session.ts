// [PL_SESS_P6] [SP_SESS_01_14] [SP_SESS_02_12] The drawers of the session components (class `session`): they draw
// from `ctx.view` — the session data, the labels and the formatter of the page's language — with the means of C_VIS
// (text, frames, the flow layout for the map). From `session/` only types and `session/constants`: no logic of the part.
// `Offers`, `RequestBox` and `Script` are the page's, never drawn here (`PAGE_PARTS`).

import { MAIN, STAGE_BAND_MAX, STAGE_SIGN, STAGE_TONE } from '../session/constants'
import type { SessionDraw } from '../session/expand'
import type { AgentView, ObjectView, StageView, ViewTone } from '../session/viewdata'
import type { TreeNode } from '../notation/validate'
import { defaultsOf, LAYOUT_VOCAB } from '../notation/vocab'
import { noticeBlock } from './blocks'
import type { Block, DrawCtx, Drawer } from './draw'
import { flowBlock } from './flow'
import { numberOf } from './nodes'
import { el, translate } from './svg'
import { ellipsize, lineHeight, textLines, textWidth, wrap } from './text'
import { ACTIVE_FILL, tint, type Theme } from './theme'

const SIZE = 14
const SMALL = 12
const TINY = 11
const TITLE = 18
const GAP = 8

/** The session data of the drawing: a session component drawn without it fails (`draw-failed`, a section error). */
function need(ctx: DrawCtx): SessionDraw {
  if (!ctx.view) throw new Error('no session data to draw from')
  return ctx.view
}

/** [SP_SESS_01_13] The colour of a tone. */
function toneColor(t: Theme, tone: ViewTone): string {
  return tone === 'normal' ? t.muted : t.tones[tone]
}

/** [SP_SESS_02_12] A group carrying a page action in `data-sv` (JSON; `el` escapes it). */
function action(a: Record<string, string | number>, body: string, extra: Record<string, string> = {}): string {
  return el('g', { 'data-sv': JSON.stringify(a), ...extra }, body)
}

/** A value of the data at a JSON pointer (`/stages`, `/current/attemptList`); undefined when it names nothing. */
function at(data: unknown, pointer: string): unknown {
  let v: unknown = data
  for (const segment of pointer.split('/').slice(1)) {
    if (Array.isArray(v)) v = v[Number(segment)]
    else if (typeof v === 'object' && v !== null) v = (v as Record<string, unknown>)[segment]
    else return undefined
  }
  return v
}

/** Lines of text and their height. */
function lines(x: number, y: number, list: readonly string[], size: number, fill: string, bold = false): { svg: string; h: number } {
  return { svg: textLines(x, y, list, { size, fill, bold }), h: list.length * lineHeight(size) }
}

// --- TaskHeader ---

/**
 * [SP_SESS_01_14] TaskHeader: the title and the goal, a mark «from events» / «from the agent's plan» by
 * `task.source`, the progress bar, the time — in presentation the time summary in its place.
 */
const drawTaskHeader: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const task = v.data.task
  let y = 0
  let svg = ''
  const add = (part: { svg: string; h: number }): void => {
    svg += part.svg
    y += part.h
  }
  add(lines(0, y, wrap(task.title, width, TITLE, 2), TITLE, t.text, true))
  const mark = task.source === 'events' ? v.labels.controls.fromEvents : task.source === 'planmode' ? v.labels.controls.fromPlanMode : null
  if (mark) add(lines(0, y, [ellipsize(mark, width, SMALL)], SMALL, t.muted))
  if (task.goal) add(lines(0, y + 2, wrap(task.goal, width, SIZE, 3), SIZE, t.muted))
  if (node.args.progress !== false && task.progress !== null) {
    y += GAP
    const percent = `${task.progress}%`
    svg += textLines(width, y, [percent], { size: SMALL, fill: t.muted, anchor: 'end' })
    const barY = y + (lineHeight(SMALL) - 8) / 2
    const barW = Math.max(1, width - textWidth(percent, SMALL) - GAP)
    svg += el('rect', { x: 0, y: barY, width: barW, height: 8, rx: 4, fill: t.header })
    const filled = (barW * Math.min(100, Math.max(0, task.progress))) / 100
    if (filled > 0) svg += el('rect', { x: 0, y: barY, width: filled, height: 8, rx: 4, fill: t.tones.active })
    y += lineHeight(SMALL)
  }
  if (node.args.time !== false) {
    const m = v.data.metrics
    const text = v.data.view.mode === 'presentation'
      ? task.summary
      : `${v.labels.metrics.time} ${v.format.duration(task.elapsed)} · ${v.labels.metrics.work} ${v.format.duration(m.work)}`
    add(lines(0, y + 4, [ellipsize(text, width, SMALL)], SMALL, t.muted))
    y += 4
  }
  return { w: width, h: y, svg }
}

// --- StageBand ---

/** [SP_SESS_01_14] A block of the stage band: a stage, the stages before the anchor folded (`×k`), the rest (`+m`). */
export type BandBlock = { kind: 'stage'; stage: StageView } | { kind: 'before'; count: number; sign: string } | { kind: 'after'; count: number }

/** [SP_SESS_01_14] The order of «worst» among folded stages: ✕ > ↷ > ● > ○ > ✓ > ✔, by the signs' one home. */
const WORST: readonly string[] = (['failed', 'skipped', 'running', 'planned', 'done', 'accepted'] as const).map(s => STAGE_SIGN[s])

/**
 * [SP_SESS_01_14] «Згортання»: at most `max` blocks. No more stages than that — a block each. More — the anchor
 * (running, else the first planned, else the last) stands alone, all before it fold into one block `×k` with the
 * worst sign among them, the next stages follow one by one, the rest is one block `+m`.
 */
export function bandBlocks(stages: readonly StageView[], max = STAGE_BAND_MAX): BandBlock[] {
  if (stages.length <= max) return stages.map(stage => ({ kind: 'stage', stage }))
  let anchor = stages.findIndex(s => s.status === 'running')
  if (anchor < 0) anchor = stages.findIndex(s => s.status === 'planned')
  if (anchor < 0) anchor = stages.length - 1
  const out: BandBlock[] = []
  if (anchor > 0) {
    const before = stages.slice(0, anchor)
    const rank = (sign: string): number => (WORST.includes(sign) ? WORST.indexOf(sign) : WORST.length)
    const sign = before.map(s => s.sign).reduce((a, b) => (rank(b) < rank(a) ? b : a))
    out.push({ kind: 'before', count: before.length, sign })
  }
  const rest = stages.slice(anchor)
  const room = max - out.length
  if (rest.length <= room) {
    for (const stage of rest) out.push({ kind: 'stage', stage })
    return out
  }
  for (const stage of rest.slice(0, room - 1)) out.push({ kind: 'stage', stage })
  out.push({ kind: 'after', count: rest.length - (room - 1) })
  return out
}

const BAND_MIN = 84
const BAND_PAD = 8
const ACCEPT_H = 22

/**
 * [SP_SESS_01_14] StageBand: equal steps (a step means order only); a number in every stage; one focus at most — the
 * running stage; the state by its sign; «attempt n» for n ≥ 2; the action «accept» on an acceptable stage; folding by
 * `bandBlocks`; the stages of an earlier plan in the working mode as one block apart, outside the count.
 */
const drawStageBand: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const pointer = typeof node.args.stages === 'string' ? node.args.stages : '/stages'
  const raw = at(v.data, pointer)
  const all = Array.isArray(raw) ? (raw as StageView[]) : []
  const current = all.filter(s => !s.earlierPlan)
  const earlier = v.data.view.mode === 'working' ? all.filter(s => s.earlierPlan) : []
  if (current.length === 0 && earlier.length === 0) return noticeBlock(v.labels.empty.stages, width, t)
  const blocks = bandBlocks(current)
  const count = blocks.length + (earlier.length > 0 ? 1 : 0)
  const bw = Math.max(BAND_MIN, (width - GAP * (count - 1)) / count)
  const inner = bw - 2 * BAND_PAD
  const acceptable = blocks.some(b => b.kind === 'stage' && b.stage.acceptable)
  const h = BAND_PAD * 2 + lineHeight(SIZE) + 2 * lineHeight(SMALL) + lineHeight(TINY) + (acceptable ? ACCEPT_H + 4 : 0)
  const midY = BAND_PAD + lineHeight(SIZE) / 2
  let svg = ''
  let x = 0
  const frame = (focus: boolean): string => el('rect', {
    x: 0.5, y: 0.5, width: bw - 1, height: h - 1, rx: 6, fill: focus ? tint(t.tones.active, ACTIVE_FILL) : t.card,
    stroke: focus ? t.tones.active : t.border, 'stroke-width': focus ? 1.5 : null,
  })
  const head = (sign: string, color: string, text: string, bold: boolean): string => {
    const indent = sign === '' ? 0 : textWidth(sign, SIZE) + 6
    return textLines(BAND_PAD, BAND_PAD, [sign], { size: SIZE, fill: color }) +
      textLines(BAND_PAD + indent, BAND_PAD, [ellipsize(text, Math.max(1, inner - indent), SIZE)], { size: SIZE, fill: t.text, bold })
  }
  const parts: string[] = []
  if (earlier.length > 0) {
    let body = frame(false) + head('', t.muted, earlier.map(s => s.sign).join(' '), false)
    body += textLines(BAND_PAD, BAND_PAD + lineHeight(SIZE), wrap(v.labels.controls.earlierPlan, inner, SMALL, 2), { size: SMALL, fill: t.muted })
    parts.push(body)
  }
  for (const b of blocks) {
    if (b.kind === 'before') {
      const body = frame(false) + head(b.sign, t.muted, `×${b.count}`, true)
        + textLines(BAND_PAD, BAND_PAD + lineHeight(SIZE), [ellipsize(v.labels.controls.expand, inner, SMALL)], { size: SMALL, fill: t.tones.active })
      parts.push(action({ a: 'expand', section: v.section }, body))
      continue
    }
    if (b.kind === 'after') {
      parts.push(frame(false) + head('', t.muted, `+${b.count}`, true))
      continue
    }
    const s = b.stage
    let body = frame(s.status === 'running') + head(s.sign, toneColor(t, s.tone), String(s.n), true)
    let y = BAND_PAD + lineHeight(SIZE)
    const title = wrap(s.title, inner, SMALL, 2)
    body += textLines(BAND_PAD, y, title, { size: SMALL, fill: t.text })
    y += 2 * lineHeight(SMALL)
    if (s.attempt >= 2) body += textLines(BAND_PAD, y, [ellipsize(v.labels.attempt(s.attempt), inner, TINY)], { size: TINY, fill: t.muted })
    y += lineHeight(TINY)
    if (s.acceptable) {
      const label = ellipsize(v.labels.controls.accept, inner - 16, SMALL)
      const button = el('rect', { x: BAND_PAD, y: y + 4, width: Math.min(inner, textWidth(label, SMALL) + 16), height: ACCEPT_H, rx: 4, fill: t.background, stroke: t.tones.done })
        + textLines(BAND_PAD + 8, y + 4 + (ACCEPT_H - lineHeight(SMALL)) / 2, [label], { size: SMALL, fill: t.tones.done })
      body += action({ a: 'accept', stage: s.id, rev: s.rev }, button)
    }
    parts.push(body)
  }
  parts.forEach((body, k) => {
    if (k > 0) svg += el('line', { x1: x - GAP, y1: midY, x2: x, y2: midY, stroke: t.border })
    svg += translate(x, 0, body)
    x += bw + GAP
  })
  return { w: Math.max(width, x - GAP), h, svg }
}

// --- NowLine ---

/** [SP_SESS_01_14] NowLine: the activity line; while agents work, the age of the last note. */
const drawNowLine: Drawer = (_node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const first = lines(0, 0, wrap(v.data.activity.line, width, SIZE, 2), SIZE, t.text)
  const last = v.data.notes[v.data.notes.length - 1]
  if (v.data.activity.kind !== 'work' || !last) return { w: width, h: first.h, svg: first.svg }
  const age = lines(0, first.h, [ellipsize(v.labels.line.noteAge(v.format.duration(last.age)), width, SMALL)], SMALL, t.muted)
  return { w: width, h: first.h + age.h, svg: first.svg + age.svg }
}

// --- AgentTree ---

const ROW = 24
const INDENT = 16

/**
 * [SP_SESS_01_14] AgentTree: rows in tree order with the agents' colours; children of one parent past `collapse` fold
 * to one row «N more» at their depth.
 */
const drawAgentTree: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const agents = v.data.agents
  if (agents.length === 0) return noticeBlock(v.labels.empty.agents, width, t)
  const collapse = Math.max(1, Math.floor(numberOf(node.args.collapse) ?? 6))
  const kids = new Map<string | null, AgentView[]>()
  for (const a of agents) {
    const list = kids.get(a.parent) ?? []
    list.push(a)
    kids.set(a.parent, list)
  }
  let svg = ''
  let y = 0
  const row = (depth: number, body: (x: number) => string): void => {
    svg += translate(0, y, body(depth * INDENT))
    y += ROW
  }
  const visit = (parent: string | null, depth: number): void => {
    const list = kids.get(parent) ?? []
    for (const a of list.slice(0, collapse)) {
      row(depth, x => {
        const right = `${v.labels.agent[a.status]} · ${v.format.duration(a.time)} · ${v.format.int(a.tokens)}`
        const rightW = textWidth(right, SMALL)
        const name = a.id === MAIN ? v.labels.mainAgent : a.description !== '' ? `${a.type}: ${a.description}` : a.type
        const room = Math.max(1, width - x - 14 - rightW - GAP)
        return el('circle', { cx: x + 5, cy: ROW / 2, r: 4.5, fill: a.color })
          + textLines(x + 14, (ROW - lineHeight(SIZE)) / 2, [ellipsize(name, room, SIZE)], { size: SIZE, fill: t.text, bold: a.status === 'running' })
          + textLines(width, (ROW - lineHeight(SMALL)) / 2, [right], { size: SMALL, fill: toneColor(t, a.tone), anchor: 'end' })
      })
      visit(a.id, depth + 1)
    }
    if (list.length > collapse) {
      row(depth, x => textLines(x + 14, (ROW - lineHeight(SMALL)) / 2, [v.labels.more(list.length - collapse)], { size: SMALL, fill: t.muted }))
    }
  }
  visit(null, 0)
  return { w: width, h: y, svg }
}

// --- NoteFeed ---

/**
 * [SP_SESS_01_14] NoteFeed: the newest notes first, at most `limit`; `scope: current` — the notes of the running
 * stage (with none, of the whole task); the author mark in the working mode.
 */
/** [SP_SESS_01_14] The `limit` of a NoteFeed without one: the vocabulary's default. */
const NOTE_FEED_LIMIT = defaultsOf(LAYOUT_VOCAB.byName.get('NoteFeed')!).limit as number

/** [SP_SESS_01_14] The notes a NoteFeed shows, newest first: the drawing and its text alternative read the same. */
export function noteFeedNotes(node: TreeNode, v: SessionDraw): SessionDraw['data']['notes'] {
  const limit = Math.max(1, Math.floor(numberOf(node.args.limit) ?? NOTE_FEED_LIMIT))
  const source = node.args.scope === 'all' || !v.data.current ? v.data.notes : v.data.current.notes
  return [...source].reverse().slice(0, limit)
}

const drawNoteFeed: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const notes = noteFeedNotes(node, v)
  if (notes.length === 0) return noticeBlock(v.labels.empty.notes, width, t)
  const working = v.data.view.mode === 'working'
  let svg = ''
  let y = 0
  notes.forEach((n, k) => {
    if (k > 0) y += GAP
    const head = [v.format.time(n.at), working ? v.labels.by[n.by] : null, node.args.scope === 'all' ? n.stageTitle : null].filter(Boolean).join(' · ')
    const top = lines(0, y, [ellipsize(head, width, SMALL)], SMALL, t.muted)
    svg += top.svg
    y += top.h
    const body = lines(0, y, wrap(n.text, width, SIZE, 4), SIZE, t.text)
    svg += body.svg
    y += body.h
  })
  return { w: width, h: y, svg }
}

// --- ObjectMap ---

const SHAPE: Readonly<Record<string, string>> = {
  component: 'box', module: 'box', document: 'round', entity: 'cylinder', system: 'cloud', other: 'round',
}

/**
 * [SP_SESS_01_14] [SP_SESS_02_14] The map as a Flow: the shown objects (`scope: stage` — those with marks of the running
 * stage's current attempt) as nodes in their tone, the links between them as edges. One source for the drawing and
 * the budget of the section ([SP_SESS_02_12]).
 */
export function objectMapFlow(node: TreeNode, v: SessionDraw): { flow: TreeNode; objects: ObjectView[] } {
  const objects = node.args.scope === 'stage' ? v.data.map.objects.filter(o => v.stageObjects.has(o.id)) : v.data.map.objects
  const ids = new Set(objects.map(o => o.id))
  const part = (component: string, args: TreeNode['args'], step: string): TreeNode => ({ component, args, statement: node.statement, path: `${node.path}/${step}` })
  const nodes = objects.map((o, k) => {
    let label = o.name
    if (o.unmatched) label += ` (${v.labels.controls.unmatched})`
    if (o.more > 0) label += ` +${o.more}`
    return part('Node', { id: o.id, label, shape: SHAPE[o.kind] ?? 'round', tone: o.tone }, `nodes/${k}`)
  })
  const edges = v.data.map.links
    .filter(l => ids.has(l.from) && ids.has(l.to))
    .map((l, k) => part('Edge', { from: l.from, to: l.to, style: 'solid' }, `edges/${k}`))
  const direction = node.args.direction === 'down' ? 'down' : 'right'
  return { flow: { component: 'Flow', args: { nodes, edges, direction }, statement: node.statement, path: node.path }, objects }
}

/**
 * [SP_SESS_01_14] ObjectMap: the Flow layout of C_VIS over the shown objects; each node carries `data-sv-node` and the
 * action `card`, each edge `data-sv-edge`; a mark «from events» with no map; in the working mode, the paths outside
 * the map under it.
 */
const drawObjectMap: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const { flow, objects } = objectMapFlow(node, v)
  const parts: Block[] = []
  if (v.data.map.fromEvents) {
    const mark = lines(0, 0, [ellipsize(v.labels.controls.fromEvents, width, SMALL)], SMALL, t.muted)
    parts.push({ w: width, h: mark.h, svg: mark.svg })
  }
  parts.push(objects.length === 0 ? noticeBlock(v.labels.empty.objects, width, t) : flowBlock(flow, width, ctx, {
    node: id => ({ 'data-sv-node': id, 'data-sv': JSON.stringify({ a: 'card', object: id }) }),
    edge: (from, to) => ({ 'data-sv-edge': `${from} ${to}` }),
  }))
  const outside = v.data.view.mode === 'working' && node.args.scope !== 'stage' ? v.data.map.outside : []
  if (outside.length > 0) {
    const shown = outside.slice(0, 5).map(o => o.path).join(', ')
    const text = `${v.labels.controls.outside}: ${shown}${outside.length > 5 ? ` · ${v.labels.more(outside.length - 5)}` : ''}`
    const block = lines(0, 0, wrap(text, width, SMALL, 2), SMALL, t.muted)
    parts.push({ w: width, h: block.h, svg: block.svg })
  }
  let y = 0
  let svg = ''
  let w = width
  parts.forEach((b, k) => {
    if (k > 0) y += GAP
    svg += translate(0, y, b.svg)
    y += b.h
    w = Math.max(w, b.w)
  })
  return { w, h: y, svg }
}

// --- Timeline ---

const LABEL_W = 160
const BAR = 10
const LANE = 20

/** [SP_SESS_01_14] Timeline: activity intervals, stage attempts or focus marks over the time of the task. */
const drawTimeline: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const end = v.now
  const start = end - v.data.task.elapsed
  const kind = node.args.kind === 'stages' || node.args.kind === 'focus' ? node.args.kind : 'activity'
  type Lane = { label: string; spans: { from: number; to: number; color: string }[]; dots: { at: number; color: string; filled: boolean }[] }
  const lanes: Lane[] = []
  if (kind === 'activity') {
    const color = { work: t.tones.active, person: t.tones.warn, gap: t.tones.muted } as const
    const spans = v.activity.map(i => ({ from: i.from, to: i.to ?? end, color: color[i.kind] }))
    if (spans.length > 0) lanes.push({ label: '', spans, dots: [] })
  } else if (kind === 'stages') {
    for (const s of v.data.stages) {
      if (s.earlierPlan && v.data.view.mode !== 'working') continue
      for (const a of s.attemptList) {
        const tone: ViewTone = STAGE_TONE[a.status]
        const label = `${s.n}. ${s.title}${a.n >= 2 ? ` · ${v.labels.attempt(a.n)}` : ''}`
        lanes.push({ label, spans: [{ from: a.startedAt, to: a.endedAt ?? end, color: toneColor(t, tone) }], dots: [] })
      }
    }
  } else {
    const byLabel = new Map<string, Lane>()
    for (const m of v.marks) {
      let lane = byLabel.get(m.label)
      if (!lane) byLabel.set(m.label, (lane = { label: m.label, spans: [], dots: [] }))
      lane.dots.push({ at: m.at, color: m.color, filled: m.kind !== 'read' })
    }
    lanes.push(...[...byLabel.values()].sort((a, b) => b.dots.length - a.dots.length).slice(0, 12))
  }
  if (lanes.length === 0 || end <= start) return noticeBlock(v.labels.empty.timeline, width, t)
  const left = lanes.some(l => l.label !== '') ? Math.min(LABEL_W, width / 3) : 0
  const span = Math.max(1, width - left)
  const x = (time: number): number => left + (span * (Math.min(end, Math.max(start, time)) - start)) / (end - start)
  let svg = ''
  lanes.forEach((lane, k) => {
    const y = k * LANE
    if (lane.label !== '') svg += textLines(0, y + (LANE - lineHeight(SMALL)) / 2, [ellipsize(lane.label, left - GAP, SMALL)], { size: SMALL, fill: t.text })
    svg += el('rect', { x: left, y: y + (LANE - BAR) / 2, width: span, height: BAR, rx: 2, fill: t.header })
    for (const s of lane.spans) {
      const a = x(s.from)
      const w = Math.max(1, x(s.to) - a)
      svg += el('rect', { x: a, y: y + (LANE - BAR) / 2, width: w, height: BAR, rx: 2, fill: s.color })
    }
    for (const d of lane.dots) {
      svg += el('circle', { cx: x(d.at), cy: y + LANE / 2, r: 3.5, fill: d.filled ? d.color : t.background, stroke: d.color })
    }
  })
  const axisY = lanes.length * LANE + 2
  svg += textLines(left, axisY, [v.format.time(start)], { size: TINY, fill: t.muted })
  svg += textLines(width, axisY, [v.format.time(end)], { size: TINY, fill: t.muted, anchor: 'end' })
  return { w: width, h: axisY + lineHeight(TINY), svg }
}

// --- Metrics ---

const TILE_MIN = 120
const VALUE = 22

/** Tiles in rows: a label and a value each. */
function tiles(list: readonly { label: string; value: string }[], width: number, t: Theme): Block {
  const perRow = Math.max(1, Math.min(list.length, Math.floor((width + GAP) / (TILE_MIN + GAP))))
  const tw = (width - GAP * (perRow - 1)) / perRow
  const th = lineHeight(SMALL) + lineHeight(VALUE)
  let svg = ''
  list.forEach((tile, k) => {
    const x = (k % perRow) * (tw + GAP)
    const y = Math.floor(k / perRow) * (th + GAP)
    svg += textLines(x, y, [ellipsize(tile.label, tw, SMALL)], { size: SMALL, fill: t.muted })
    svg += textLines(x, y + lineHeight(SMALL), [ellipsize(tile.value, tw, VALUE)], { size: VALUE, fill: t.text, bold: true })
  })
  const rows = Math.ceil(list.length / perRow)
  return { w: width, h: rows * th + (rows - 1) * GAP, svg }
}

/**
 * [SP_SESS_01_14] Metrics: `basic` — tiles of time, work, tokens, tool calls and subagents; `tokens` — the token split
 * and the tokens per minute; `tools` — the tool calls by kind.
 */
const drawMetrics: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const m = v.data.metrics
  const l = v.labels.metrics
  const f = v.format
  if (node.args.kind === 'tools') {
    const kinds = m.toolKinds.slice(0, 10)
    if (kinds.length === 0) return noticeBlock(v.labels.empty.timeline, width, t)
    const top = Math.max(...kinds.map(k => k.count), 1)
    const left = Math.min(LABEL_W, width / 3)
    let svg = ''
    kinds.forEach((k, i) => {
      const y = i * LANE
      const count = f.int(k.count)
      const room = Math.max(1, width - left - textWidth(count, SMALL) - GAP)
      svg += textLines(0, y + (LANE - lineHeight(SMALL)) / 2, [ellipsize(k.name, left - GAP, SMALL)], { size: SMALL, fill: t.text })
      svg += el('rect', { x: left, y: y + (LANE - BAR) / 2, width: Math.max(1, (room * k.count) / top), height: BAR, rx: 2, fill: t.tones.active })
      svg += textLines(width, y + (LANE - lineHeight(SMALL)) / 2, [count], { size: SMALL, fill: t.muted, anchor: 'end' })
    })
    return { w: width, h: kinds.length * LANE, svg }
  }
  if (node.args.kind === 'tokens') {
    const head = tiles([
      { label: l.input, value: f.int(m.tokensIn) }, { label: l.output, value: f.int(m.tokensOut) },
      { label: l.cacheRead, value: f.int(m.cacheRead) }, { label: l.cacheWrite, value: f.int(m.cacheWrite) },
    ], width, t)
    const fit = Math.max(1, Math.floor(width / 5))
    const minutes = m.perMinute.slice(-fit)
    if (minutes.length === 0) return head
    const top = Math.max(...minutes.map(x => x.tokens), 1)
    const chartY = head.h + GAP + lineHeight(SMALL)
    const chartH = 48
    let svg = head.svg + textLines(0, head.h + GAP, [ellipsize(l.perMinute, width, SMALL)], { size: SMALL, fill: t.muted })
    minutes.forEach((x, k) => {
      const h = Math.max(1, (chartH * x.tokens) / top)
      svg += el('rect', { x: k * 5, y: chartY + chartH - h, width: 4, height: h, fill: t.tones.active })
    })
    return { w: width, h: chartY + chartH, svg }
  }
  return tiles([
    { label: l.time, value: f.duration(m.time) }, { label: l.work, value: f.duration(m.work) },
    { label: l.tokens, value: f.int(m.tokens) }, { label: l.tools, value: f.int(m.tools) },
    { label: l.agents, value: `${f.int(m.running)} / ${f.int(m.agents)}` },
  ], width, t)
}

/** [SP_SESS_01_14] Drawers of the session components (not of the page's own parts). */
export const SESSION_DRAWERS: Readonly<Record<string, Drawer>> = {
  TaskHeader: drawTaskHeader,
  StageBand: drawStageBand,
  NowLine: drawNowLine,
  AgentTree: drawAgentTree,
  NoteFeed: drawNoteFeed,
  ObjectMap: drawObjectMap,
  Timeline: drawTimeline,
  Metrics: drawMetrics,
}
