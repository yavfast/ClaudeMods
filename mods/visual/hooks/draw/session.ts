// [PL_SESS_P6] [SP_SESS_01_14] [SP_SESS_02_12] The drawers of the session components (class `session`): they draw
// from `ctx.view` — the session data, the labels and the formatter of the page's language — with the means of C_VIS
// (text, frames, the flow layout for the map's graph). From `session/` only types and constants: no logic of the part.
// `Offers`, `RequestBox` and `Script` are the page's, never drawn here (`PAGE_PARTS`).

import {
  AGENT_NOTES_SHOWN, CHAPTER_LABEL_MIN, GOAL_LINES, MAIN, MAP_AGENT_DOTS, NOW_LINES, STAGE_BAND_MAX, STAGE_DESC_LINES, STAGE_LIST_MAX, STAGE_SIGN, STAGE_TONE,
} from '../session/constants'
import type { SessionDraw } from '../session/expand'
import { MAP_VIEWS, type MapViewKind } from '../session/types'
import type { ActionView, AgentView, NoteView, ObjectView, StageView, TaskState, ViewTone } from '../session/viewdata'
import type { TreeNode } from '../notation/validate'
import { defaultsOf, LAYOUT_VOCAB } from '../notation/vocab'
import { noticeBlock } from './blocks'
import type { Block, DrawCtx, Drawer } from './draw'
import { flowBlock } from './flow'
import { mapTiles, mapTree, type MapRow, type MapTile, type MapTiles, type TileGroup } from './maprows'
import { numberOf } from './nodes'
import { MIN_SCALE, el, esc, scale, translate } from './svg'
import { ellipsize, lineHeight, textLines, textWidth, wrap } from './text'
import { ACTIVE_FILL, tint, type Theme } from './theme'

// [SP_SESS_02_12] The type sizes of the session components (phase 12): base, small, tiny, the task title.
const SIZE = 13
const SMALL = 12
const TINY = 11
const TITLE = 17
const GAP = 8

/**
 * Bold text is wider than the regular face: the room of a bold text is cut by this factor, while what follows a bold
 * text stands after its plain measure (the measure already errs to the wide side).
 */
const BOLD = 1.06
const boldWidth = (text: string, size: number): number => textWidth(text, size) * BOLD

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
function action(a: Record<string, string | number | boolean>, body: string, extra: Record<string, string> = {}): string {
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

/** [SP_SESS_01_14] The author mark of a note in the working mode: a subagent's note — its name in its colour. */
function noteBy(n: NoteView, v: SessionDraw, t: Theme): { text: string; fill: string } {
  return n.by === 'agent' ? { text: n.agentName ?? v.labels.subagent, fill: n.agent ?? t.muted } : { text: v.labels.by[n.by], fill: t.muted }
}

/** Lines of text and their height. */
function lines(x: number, y: number, list: readonly string[], size: number, fill: string, bold = false): { svg: string; h: number } {
  return { svg: textLines(x, y, list, { size, fill, bold }), h: list.length * lineHeight(size) }
}

// --- TaskHeader ---

/** [SP_SESS_01_14] The tone of the state mark by `task.state`. */
const TASK_TONE: Readonly<Record<TaskState, keyof Theme['tones'] | 'normal'>> = { working: 'active', waiting: 'warn', turn: 'normal', done: 'done', idle: 'muted' }

/** [SP_SESS_01_14] The colour of the state mark: `normal` (`turn`) in the text's colour, the rest in their tone. */
function stateColor(t: Theme, state: TaskState): string {
  const tone = TASK_TONE[state]
  return tone === 'normal' ? t.text : t.tones[tone]
}

/** [SP_SESS_01_14] [SP_SESS_02_27] The word of the state mark: `waiting` names what the session waits for. */
export function stateWord(v: SessionDraw): string {
  const task = v.data.task
  const word = v.labels.task.state[task.state]
  return task.state === 'waiting' && task.waitingFor !== null ? `${word}: ${v.labels.waitingFor[task.waitingFor]}` : word
}

/** [SP_SESS_01_14] The stages of the current plan: the header and the stage list count only them. */
export function currentPlan(stages: readonly StageView[]): StageView[] {
  return stages.filter(s => !s.earlierPlan)
}

/**
 * [SP_SESS_01_14] The place in the plan: «stage k of N» by the running stage's position in the current plan; with none
 * running, «done k of N» over the done and skipped ones; null without a plan.
 */
export function planPlace(v: SessionDraw): string | null {
  const current = currentPlan(v.data.stages)
  if (current.length === 0) return null
  const k = current.findIndex(s => s.status === 'running')
  if (k >= 0) return v.labels.task.stageOf(k + 1, current.length)
  return v.labels.task.doneOf(current.filter(s => s.status === 'done' || s.status === 'skipped').length, current.length)
}

/** [SP_SESS_01_14] The cost of the task in the header: pairs «label value» in the working mode, the time summary in presentation. */
export function headerCost(v: SessionDraw): { label: string; value: string }[] {
  const m = v.data.metrics
  if (v.data.view.mode === 'presentation') {
    return [{ label: '', value: m.running > 0 ? `${v.data.task.summary} · ${v.labels.line.subagents(m.running)}` : v.data.task.summary }]
  }
  const l = v.labels.metrics
  const f = v.format
  // [SP_SESS_02_03] The tokens are the new ones; the context — the main agent's last request, with its share of the window.
  const context = m.context === null ? [] : [{ label: l.context, value: m.contextPercent === null ? f.int(m.context) : `${f.int(m.context)} · ${m.contextPercent} %` }]
  return [
    { label: l.time, value: f.duration(m.time) }, { label: l.work, value: f.duration(m.work) },
    { label: l.tokens, value: f.int(m.tokens) }, ...context, { label: l.tools, value: f.int(m.tools) },
    { label: l.agents, value: `${f.int(m.running)} / ${f.int(m.agents)}` },
  ]
}

/** [SP_SESS_01_14] The share of a running stage's closed items; null with no items. */
function closedShare(s: StageView): number | null {
  return s.items.length === 0 ? null : s.items.filter(i => i.status === 'closed').length / s.items.length
}

/** [SP_SESS_02_31] The radius of an action dot, as a share of the line height of the text beside it. */
const DOT_R = 0.12

/**
 * [SP_SESS_02_31] The action dots: three circles of one radius on an even step in the tone of the text beside them,
 * each at opacity 0.35 by attribute — still outside the page's style, which moves them. `cy` is their centre line.
 */
export function actionDots(x: number, cy: number, size: number, fill: string): { svg: string; w: number } {
  const r = Math.max(1, lineHeight(size) * DOT_R)
  const step = r * 3
  let body = ''
  for (let k = 0; k < 3; k++) body += el('circle', { cx: x + r + k * step, cy, r, fill, opacity: 0.35 })
  return { svg: el('g', { class: 'sv-dots', 'aria-hidden': 'true' }, body), w: 2 * r + 2 * step }
}

/** [SP_SESS_02_31] The width the action dots take beside a text of `size`. */
function dotsWidth(size: number): number {
  return actionDots(0, 0, size, '').w
}

const PILL_H = 18
const SEG_H = 6
const SEG_GAP = 3
const PAIR_GAP = 14

/**
 * [SP_SESS_01_14] TaskHeader, four parts top down, a part without data left out: the title with the state mark (the
 * action dots while working), the plan's source mark and, at the right, the place in the plan with the percent; the
 * goal across the whole width in at most GOAL_LINES lines; the chapter bar — a segment per stage of the current plan,
 * equal widths, the running one filled by the share of its closed items; the cost under the bar, pairs «label value»
 * left to right, a pair that does not fit going to the next line. A title too long for its line beside the place (a
 * narrow drawing) keeps the line: the place and the percent go down as the first pair of the cost.
 */
const drawTaskHeader: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const task = v.data.task
  const progress = node.args.progress !== false
  const stages = progress ? currentPlan(v.data.stages) : []
  let svg = ''

  // Part 1: the title, the state, the source of the plan; at the right the place in the plan and the percent.
  const h1 = lineHeight(TITLE)
  const tone = stateColor(t, task.state)
  const word = stateWord(v)
  const working = task.state === 'working'
  const pillW = 8 + 6 + 5 + boldWidth(word, SMALL) + (working ? 5 + dotsWidth(SMALL) : 0) + 9
  const mark = task.source === 'events' ? v.labels.controls.fromEvents : task.source === 'planmode' ? v.labels.controls.fromPlanMode : null
  const markW = mark === null ? 0 : textWidth(mark, SMALL) + GAP
  const place = progress ? planPlace(v) : null
  const percent = place === null || task.progress === null ? '' : `${task.progress} %`
  const pw = percent === '' ? 0 : boldWidth(percent, SIZE) + GAP
  const placeW = place === null ? 0 : pw + textWidth(place, SMALL) + 2 * GAP
  const placeDown = place !== null && boldWidth(task.title, TITLE) > width - placeW - pillW - markW - 10
  let rightW = 0
  if (place !== null && !placeDown) {
    if (percent !== '') svg += textLines(width, (h1 - lineHeight(SIZE)) / 2, [percent], { size: SIZE, fill: t.text, bold: true, anchor: 'end' })
    svg += textLines(width - pw, (h1 - lineHeight(SMALL)) / 2, [place], { size: SMALL, fill: t.muted, anchor: 'end' })
    rightW = placeW
  }
  const title = ellipsize(task.title, Math.max(60, (width - rightW - pillW - markW - 10) / BOLD), TITLE)
  svg += textLines(0, 0, [title], { size: TITLE, fill: t.text, bold: true })
  const pillX = textWidth(title, TITLE) + 10
  const pillY = (h1 - PILL_H) / 2
  svg += el('rect', { x: pillX + 0.5, y: pillY + 0.5, width: pillW - 1, height: PILL_H - 1, rx: PILL_H / 2, fill: working ? tint(tone, ACTIVE_FILL) : t.card, stroke: tone })
    + el('circle', { cx: pillX + 11, cy: pillY + PILL_H / 2, r: 3, fill: tone })
    + textLines(pillX + 19, pillY + (PILL_H - lineHeight(SMALL)) / 2, [word], { size: SMALL, fill: tone, bold: true })
  if (working) svg += actionDots(pillX + 19 + boldWidth(word, SMALL) + 5, pillY + PILL_H / 2, SMALL, tone).svg
  if (mark !== null) svg += textLines(pillX + pillW + GAP, (h1 - lineHeight(SMALL)) / 2, [mark], { size: SMALL, fill: t.muted })
  let y = h1 + 2

  // Part 2: the goal across the whole width, at most GOAL_LINES lines, a cut text ending with «…».
  if (task.goal) {
    const goal = wrap(task.goal, width, SIZE, GOAL_LINES)
    svg += textLines(0, y, goal, { size: SIZE, fill: t.muted })
    y += goal.length * lineHeight(SIZE)
  }

  // Part 3: the chapter bar with the stages' labels under it.
  if (stages.length > 0) {
    y += 6
    const n = stages.length
    const segW = Math.max(1, (width - SEG_GAP * (n - 1)) / n)
    const labelTop = y + SEG_H + 3
    const label = (s: StageView, x: number, room: number): string => {
      const signW = textWidth(s.sign, TINY) + 4
      const running = s.status === 'running'
      return textLines(x, labelTop, [s.sign], { size: TINY, fill: toneColor(t, s.tone) })
        + textLines(x + signW, labelTop, [ellipsize(`${s.n} ${s.title}`, Math.max(1, (room - signW) / (running ? BOLD : 1)), TINY)], { size: TINY, fill: running ? t.text : t.muted, bold: running })
    }
    const each = segW >= CHAPTER_LABEL_MIN
    const anchor = anchorIndex(stages)
    stages.forEach((s, k) => {
      const x = k * (segW + SEG_GAP)
      const rect = (w: number, fill: string, stroke: string | null = null): string =>
        el('rect', stroke === null ? { x, y, width: w, height: SEG_H, rx: 2, fill } : { x: x + 0.5, y: y + 0.5, width: Math.max(1, w - 1), height: SEG_H - 1, rx: 2, fill, stroke })
      if (s.status === 'running') {
        const share = closedShare(s) ?? 0
        svg += rect(segW, t.background, t.tones.active)
        if (share > 0) svg += rect(Math.max(2, segW * share), t.tones.active)
      } else if (s.status === 'planned') svg += rect(segW, t.header)
      else svg += rect(segW, toneColor(t, s.tone))
      if (each) svg += label(s, x, segW - 6)
      else if (k === anchor) {
        const text = `${s.sign} ${s.n} ${s.title}`
        const w = Math.min(width, boldWidth(text, TINY) + 6)
        svg += label(s, Math.max(0, Math.min(x, width - w)), w)
      }
    })
    y = labelTop + lineHeight(TINY)
  }

  // Part 4: the cost under the bar (without one, under the goal), pairs left to right, wrapping by pairs.
  const cost = [...(place !== null && placeDown ? [{ label: place, value: percent }] : []), ...(node.args.time === false ? [] : headerCost(v))]
  if (cost.length > 0) {
    y += 4
    const h = lineHeight(SMALL)
    const chunkW = (c: { label: string; value: string }): number =>
      c.label === '' ? textWidth(c.value, SMALL) : textWidth(c.label, SMALL) + 4 + boldWidth(c.value, SMALL)
    let x = 0
    for (const c of cost) {
      const w = chunkW(c)
      if (x > 0 && x + w > width) {
        x = 0
        y += h
      }
      svg += c.label === ''
        ? textLines(x, y, [ellipsize(c.value, width - x, SMALL)], { size: SMALL, fill: t.muted })
        : textLines(x, y, [c.label], { size: SMALL, fill: t.muted })
          + textLines(x + textWidth(c.label, SMALL) + 4, y, [c.value], { size: SMALL, fill: t.text, bold: true })
      x += w + PAIR_GAP
    }
    y += h
  }
  return { w: width, h: y, svg }
}

// --- StageBand ---

/** [SP_SESS_01_14] A block of the stage band: a stage, the stages before the anchor folded (`×k`), the rest (`+m`). */
export type BandBlock = { kind: 'stage'; stage: StageView } | { kind: 'before'; count: number; sign: string } | { kind: 'after'; count: number }

/** [SP_SESS_01_14] The order of «worst» among folded stages: ✕ > ↷ > ● > ○ > ✓, by the signs' one home. */
const WORST: readonly string[] = (['failed', 'skipped', 'running', 'planned', 'done'] as const).map(s => STAGE_SIGN[s])

/** [SP_SESS_01_14] The anchor stage of a folded plan: the running one, else the first planned, else the last. */
function anchorIndex(stages: readonly StageView[]): number {
  let anchor = stages.findIndex(s => s.status === 'running')
  if (anchor < 0) anchor = stages.findIndex(s => s.status === 'planned')
  return anchor < 0 ? stages.length - 1 : anchor
}

/** The stages a component draws: the list at its `stages` path, `$/stages` without one. */
function stagesAt(node: TreeNode, v: SessionDraw): StageView[] {
  const raw = at(v.data, typeof node.args.stages === 'string' ? node.args.stages : '/stages')
  return Array.isArray(raw) ? (raw as StageView[]) : []
}

/**
 * [SP_SESS_01_14] «Згортання»: at most `max` blocks. No more stages than that — a block each. More — the anchor
 * (running, else the first planned, else the last) stands alone, all before it fold into one block `×k` with the
 * worst sign among them, the next stages follow one by one, the rest is one block `+m`.
 */
export function bandBlocks(stages: readonly StageView[], max = STAGE_BAND_MAX): BandBlock[] {
  if (stages.length <= max) return stages.map(stage => ({ kind: 'stage', stage }))
  const anchor = anchorIndex(stages)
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

/**
 * [SP_SESS_01_14] StageBand: equal steps (a step means order only); a number in every stage; one focus at most — the
 * running stage; the state by its sign; «attempt n» for n ≥ 2; no action on a stage; folding by
 * `bandBlocks`; the stages of an earlier plan in the working mode as one block apart, outside the count.
 */
const drawStageBand: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const all = stagesAt(node, v)
  const current = currentPlan(all)
  const earlier = v.data.view.mode === 'working' ? all.filter(s => s.earlierPlan) : []
  if (current.length === 0 && earlier.length === 0) return noticeBlock(v.labels.empty.stages, width, t)
  const blocks = bandBlocks(current)
  const count = blocks.length + (earlier.length > 0 ? 1 : 0)
  const bw = Math.max(BAND_MIN, (width - GAP * (count - 1)) / count)
  const inner = bw - 2 * BAND_PAD
  const h = BAND_PAD * 2 + lineHeight(SIZE) + 2 * lineHeight(SMALL) + lineHeight(TINY)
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
    const y = BAND_PAD + lineHeight(SIZE)
    body += textLines(BAND_PAD, y, wrap(s.title, inner, SMALL, 2), { size: SMALL, fill: t.text })
    if (s.attempt >= 2) body += textLines(BAND_PAD, y + 2 * lineHeight(SMALL), [ellipsize(v.labels.attempt(s.attempt), inner, TINY)], { size: TINY, fill: t.muted })
    parts.push(body)
  }
  parts.forEach((body, k) => {
    if (k > 0) svg += el('line', { x1: x - GAP, y1: midY, x2: x, y2: midY, stroke: t.border })
    svg += translate(x, 0, body)
    x += bw + GAP
  })
  return { w: Math.max(width, x - GAP), h, svg }
}

// --- StageList ---

const LIST_ROW = 24
const LIST_HEAD = 20
const LIST_PAD = 8
const COL_TIME = 58
const COL_TOKENS = 62
/** [SP_SESS_02_26] The room of the unfold sign at the end of a title's room. */
const COL_TOGGLE = 14
const ITEM_ROW = 18
const NOTE_GUTTER = 40
/** [SP_SESS_02_12] The section width from which a running stage's items stand in two columns. */
const TWO_COLUMNS = 520
/** The width below which the list drops its time and tokens columns. */
const COLUMNS_MIN = 420
/** The lines a goal, a reason and a note take at most in the short block of the running stage. */
const SHORT_LINES = 2

const STAGE_LIST = defaultsOf(LAYOUT_VOCAB.byName.get('StageList')!)

/** [SP_SESS_01_14] How many notes and items of the running stage a StageList shows. */
function stageListLimits(node: TreeNode): { notes: number; items: number } {
  return {
    notes: Math.max(0, Math.floor(numberOf(node.args.notes) ?? (STAGE_LIST.notes as number))),
    items: Math.max(1, Math.floor(numberOf(node.args.items) ?? (STAGE_LIST.items as number))),
  }
}

/**
 * [SP_SESS_02_26] The description of a stage under its title: a done stage — its last note; a planned one — its goal; a
 * failed or skipped one — the reason, else its last note; the running one — nothing (its block stands under its row).
 */
export function stageResult(s: StageView): string {
  const last = s.notes[s.notes.length - 1]?.text ?? ''
  switch (s.status) {
    case 'done': return last
    case 'planned': return s.goal ?? ''
    case 'running': return ''
    default: return s.reason ?? last
  }
}

/**
 * [SP_SESS_02_26] A folded stage that is not running has more to show unfolded: a description cut at its lines, an
 * item, a note besides the description, or a goal or a reason that is not the description. The note that holds the
 * reason does not count: the unfolded block shows the reason's line and leaves that note out.
 */
export function stageHasMore(s: StageView, cut: boolean): boolean {
  const shown = stageResult(s)
  const other = (text: string | null): boolean => text !== null && text !== '' && text !== shown
  const reason = s.reason !== null && s.reason !== '' ? s.reason : null
  return cut || s.items.length > 0 || s.notes.some(n => n.text !== shown && n.original !== reason) || other(s.goal) || other(s.reason)
}

/** [SP_SESS_01_14] The notes on the plan itself, of no stage: a StageList shows them under its rows. */
export function planNotes(v: SessionDraw): SessionDraw['data']['notes'] {
  return v.data.notes.filter(n => n.stage === null)
}

/** A text wrapped to at most `max` lines, and whether lines were left out. */
function clipped(text: string, width: number, size: number, max: number): { lines: string[]; cut: boolean } {
  const all = wrap(text, width, size)
  return all.length <= max ? { lines: all, cut: false } : { lines: wrap(text, width, size, max), cut: true }
}

/**
 * [SP_SESS_01_14] [SP_SESS_02_26] StageList: the plan as a list. A caption row with the column names, then a row of one
 * step per stage — sign, number, the title in the whole room up to the columns, «attempt n», closed items, the unfold
 * sign, time and tokens (working mode). Under the row stands the stage's description: a folded stage shows
 * STAGE_DESC_LINES lines of it, the running one its short block (goal, the reason of a return, items, the newest
 * notes), an unfolded one the whole — goal, reason, every item and every note. The row and the block of a stage that
 * has more to show carry the action `stage`. Folding by `bandBlocks` with STAGE_LIST_MAX; the earlier plan is one
 * muted row; the newest notes on the plan itself close the list.
 */
const drawStageList: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const l = v.labels
  const all = stagesAt(node, v)
  const working = v.data.view.mode === 'working'
  const current = currentPlan(all)
  const earlier = working ? all.filter(s => s.earlierPlan) : []
  // No stage at all: the notice, and the notes on the plan under it (a plan may come after the first notes).
  const empty = current.length === 0 && earlier.length === 0
  if (empty && planNotes(v).length === 0) return noticeBlock(l.empty.stages, width, t)
  const limits = stageListLimits(node)
  const columns = working && width >= COLUMNS_MIN
  const right = width - LIST_PAD
  const tokensX = right
  const timeX = tokensX - COL_TOKENS
  const textEnd = columns ? timeX - COL_TIME : tokensX
  const titleX = LIST_PAD + 36
  const top = (y: number, size: number, row = LIST_ROW): number => y + (row - lineHeight(size)) / 2
  let svg = empty ? noticeBlock(l.empty.stages, width, t).svg : textLines(LIST_PAD, top(0, SMALL, LIST_HEAD), [l.list.plan], { size: SMALL, fill: t.muted, bold: true })
  if (columns && !empty) {
    svg += textLines(timeX, top(0, TINY, LIST_HEAD), [l.metrics.time], { size: TINY, fill: t.muted, anchor: 'end' })
      + textLines(tokensX, top(0, TINY, LIST_HEAD), [l.metrics.tokens], { size: TINY, fill: t.muted, anchor: 'end' })
  }
  let y = empty ? noticeBlock(l.empty.stages, width, t).h : LIST_HEAD

  // The row of a stage's title: sign, number, the title, its marks, time and tokens.
  const titleRow = (s: StageView): void => {
    if (s.status === 'running') svg += el('rect', { x: 0, y, width, height: LIST_ROW, rx: 4, fill: tint(t.tones.active, ACTIVE_FILL) })
    svg += textLines(LIST_PAD, top(y, SIZE), [s.sign], { size: SIZE, fill: toneColor(t, s.tone) })
      + textLines(LIST_PAD + 18, top(y, SMALL), [String(s.n)], { size: SMALL, fill: t.muted })
    const marks: { text: string; fill: string }[] = []
    if (s.attempt >= 2) marks.push({ text: l.attempt(s.attempt), fill: t.tones.warn })
    if (s.items.length > 0) marks.push({ text: l.list.itemsOf(s.items.filter(i => i.status === 'closed').length, s.items.length), fill: t.muted })
    // [SP_SESS_02_31] The running stage's row has the action dots after its marks while the task works.
    const dots = s.status === 'running' && !s.earlierPlan && v.data.task.state === 'working'
    const room = Math.max(1, textEnd - COL_TOGGLE - titleX - GAP - (dots ? dotsWidth(SMALL) + GAP : 0))
    const widthOf = (count: number): number => marks.slice(0, count).reduce((sum, m) => sum + textWidth(m.text, TINY) + GAP, 0)
    // [SP_SESS_02_12] Marks are left out, the last first, only when the row then holds the whole title; a title cut
    // either way keeps them all.
    const full = boldWidth(s.title, SIZE)
    for (let count = marks.length; count >= 0; count--) {
      if (full > room - widthOf(count)) continue
      marks.length = count
      break
    }
    const title = ellipsize(s.title, Math.max(40, (room - widthOf(marks.length)) / BOLD), SIZE)
    const dim = s.status === 'planned' || s.status === 'skipped'
    svg += textLines(titleX, top(y, SIZE), [title], { size: SIZE, fill: dim ? t.muted : t.text, bold: true })
    let x = titleX + boldWidth(title, SIZE) + GAP
    for (const m of marks) {
      svg += textLines(x, top(y, TINY), [m.text], { size: TINY, fill: m.fill })
      x += textWidth(m.text, TINY) + GAP
    }
    if (dots) svg += actionDots(x, y + LIST_ROW / 2, SMALL, t.tones.active).svg
    if (columns && s.status !== 'planned') {
      svg += textLines(timeX, top(y, SMALL), [v.format.duration(s.time)], { size: SMALL, fill: t.muted, anchor: 'end' })
        + textLines(tokensX, top(y, SMALL), [v.format.int(s.tokens)], { size: SMALL, fill: t.muted, anchor: 'end' })
    }
    y += LIST_ROW
  }

  // [SP_SESS_02_26] The description of a folded stage under its title; true when the stage has more to show unfolded.
  const description = (s: StageView): boolean => {
    const text = stageResult(s)
    if (text === '') return stageHasMore(s, false)
    const d = clipped(text, Math.max(1, right - titleX), SMALL, STAGE_DESC_LINES)
    svg += textLines(titleX, y - 2, d.lines, { size: SMALL, fill: t.muted })
    y += d.lines.length * lineHeight(SMALL) + 2
    return stageHasMore(s, d.cut)
  }

  // Notes in time order, the newest last: the time, the text, the author mark in the working mode. `whole` — every
  // note in full; else the newest `notes` of the list in at most SHORT_LINES lines each, with the count of the earlier
  // ones above them (under `earlier`, the action of that line). True when a note or a part of one was left out.
  const noteLines = (list: StageView['notes'], x: number, w: number, whole: boolean, earlier: Record<string, string> | null): boolean => {
    const notes = whole ? list : limits.notes === 0 ? [] : list.slice(-limits.notes)
    const hidden = list.length - notes.length
    let cut = hidden > 0
    if (notes.length === 0) return cut
    y += 4
    if (hidden > 0) {
      const line = textLines(x + NOTE_GUTTER, y, [l.list.earlier(hidden)], { size: TINY, fill: t.tones.active })
      svg += earlier === null ? line : action(earlier, line)
      y += lineHeight(TINY)
    }
    const shift = (lineHeight(SMALL) - lineHeight(TINY)) / 2
    for (const n of notes) {
      const mark = working ? noteBy(n, v, t) : null
      const by = mark?.text ?? ''
      const byW = by === '' ? 0 : textWidth(by, TINY) + GAP
      const body = clipped(n.text, Math.max(1, w - NOTE_GUTTER - byW), SMALL, whole ? Infinity : SHORT_LINES)
      cut = cut || body.cut
      svg += textLines(x, y + shift, [v.format.time(n.at)], { size: TINY, fill: t.muted })
        + textLines(x + NOTE_GUTTER, y, body.lines, { size: SMALL, fill: t.text })
      if (by !== '') svg += textLines(right, y + shift, [by], { size: TINY, fill: mark!.fill, anchor: 'end' })
      y += body.lines.length * lineHeight(SMALL)
    }
    return cut
  }

  // [SP_SESS_02_26] The block of a stage under its row, a line of its tone at the left: goal, reason, items, notes.
  // `whole` — the unfolded stage: every part in full, the items in one column. Else the short block of the running
  // stage: goal and reason in SHORT_LINES lines, `items` items in two columns when the width allows, the newest notes.
  // True when the short block left something out.
  const stageBlock = (s: StageView, whole: boolean): boolean => {
    const x = LIST_PAD + 20
    const w = Math.max(1, right - x)
    const from = y
    let cut = false
    y += 2
    const text = (list: readonly string[], size: number, fill: string, dx = 0): void => {
      svg += textLines(x + dx, y, list, { size, fill })
      y += list.length * lineHeight(size)
    }
    const paragraph = (value: string, fill: string): void => {
      const c = clipped(value, w, SMALL, whole ? Infinity : SHORT_LINES)
      cut = cut || c.cut
      text(c.lines, SMALL, fill)
    }
    if (s.goal) paragraph(s.goal, t.muted)
    const returned = s.attempt >= 2 && s.reason !== null && s.reason !== ''
    const ended = whole && !returned && s.reason !== null && s.reason !== ''
    if (returned) paragraph(`↩ ${l.attempt(s.attempt)}: ${s.reason}`, t.tones.warn)
    else if (ended) paragraph(s.reason!, t.muted)
    const items = whole ? s.items : s.items.slice(0, limits.items)
    if (items.length > 0) {
      y += 2
      const cols = !whole && width >= TWO_COLUMNS && items.length > 1 ? 2 : 1
      const colW = (w - 16 * (cols - 1)) / cols
      const rows = Math.ceil(items.length / cols)
      const pad = (ITEM_ROW - lineHeight(SMALL)) / 2
      const base = y
      // [SP_SESS_DEC_39] In the short block a subagent's item takes up to two lines, another item one; a grid row
      // is as high as its tallest item.
      const shown = items.map(it => {
        const room = Math.max(1, colW - 16 - (working && it.agent !== null ? 12 : 0))
        if (whole) return { room, lines: wrap(it.text, room, SMALL), cut: false }
        if (it.by === 'agent') return { room, ...clipped(it.text, room, SMALL, 2) }
        const one = ellipsize(it.text, room, SMALL)
        return { room, lines: [one], cut: one !== it.text }
      })
      const rowTop = [base]
      for (let r = 0; r < rows; r++) {
        let n = 1
        for (let c = 0; c < cols; c++) n = Math.max(n, shown[c * rows + r]?.lines.length ?? 1)
        rowTop.push(rowTop[r]! + ITEM_ROW + (n - 1) * lineHeight(SMALL))
      }
      items.forEach((it, k) => {
        const ix = x + Math.floor(k / rows) * (colW + 16)
        const iy = whole ? y : rowTop[k % rows]!
        const closed = it.status === 'closed'
        const fill = closed ? t.muted : t.text
        const dot = working && it.agent !== null
        const { room, lines, cut: itemCut } = shown[k]!
        if (itemCut) cut = true
        svg += textLines(ix, iy + pad, [closed ? '✓' : '○'], { size: SMALL, fill })
          + textLines(ix + 16, iy + pad, lines, { size: SMALL, fill })
        const last = lines.length - 1
        let after = ix + 16 + textWidth(lines[last]!, SMALL)
        if (dot) {
          svg += el('circle', { cx: after + 8, cy: iy + pad + (last + 0.5) * lineHeight(SMALL), r: 3.5, fill: it.agent })
          after += 12
        }
        // [SP_SESS_02_29] A subagent's item with a plan: « · » and the plan after the text, muted, cut to the column.
        let planLines = 0
        if (it.plan !== null) {
          const planText = `· ${it.plan}`
          const left = ix + colW - after - 4
          if (!whole || left >= textWidth(planText, SMALL)) {
            if (left > 12) svg += textLines(after + 4, iy + pad + last * lineHeight(SMALL), [ellipsize(planText, left, SMALL)], { size: SMALL, fill: t.muted })
            if (!whole && textWidth(planText, SMALL) > left) cut = true
          } else {
            const wrapped = wrap(planText, room, SMALL)
            svg += textLines(ix + 16, iy + pad + lines.length * lineHeight(SMALL), wrapped, { size: SMALL, fill: t.muted })
            planLines = wrapped.length
          }
        }
        if (whole) y += (lines.length + planLines) * lineHeight(SMALL) + 2 * pad
      })
      if (!whole) y = rowTop[rows]!
      if (s.items.length > items.length) {
        cut = true
        text([l.more(s.items.length - items.length)], TINY, t.muted, 16)
      }
    }
    // The reason stands above the items: its own note is not repeated among the notes.
    cut = noteLines(returned || ended ? s.notes.filter(n => n.original !== s.reason) : s.notes, x, w, whole, null) || cut
    // [SP_SESS_02_30] The trail of actions closes the running stage's short block (working mode; empty otherwise).
    if (!whole && s.trail.length > 0) {
      y += 4
      svg += trailLine(s.trail, x, y, w, v, t)
      y += lineHeight(SMALL)
    }
    if (y - from <= 2) {
      y = from
      return cut
    }
    y += 4
    svg += el('rect', { x: LIST_PAD + 6, y: from + 2, width: 2, height: y - from - 4, rx: 1, fill: s.status === 'running' ? t.tones.active : t.muted })
    y += 2
    return cut
  }

  // A stage: its row and what stands under it; with more to show, or unfolded, both carry the action `stage`.
  const stageRow = (s: StageView): void => {
    const from = y
    const start = svg.length
    titleRow(s)
    const more = s.open ? stageBlock(s, true) : s.status === 'running' ? stageBlock(s, false) : description(s)
    if (!s.open && !more) return
    const body = svg.slice(start)
    svg = svg.slice(0, start) + action({ a: 'stage', stage: s.id, open: !s.open },
      el('title', {}, esc(s.open ? l.list.fold : l.list.unfold))
      + el('rect', { x: 0, y: from, width, height: y - from, fill: t.background, 'fill-opacity': 0 })
      + body + groupSign(s.open, textEnd - 10, from + LIST_ROW / 2, t))
  }

  for (const b of bandBlocks(current, STAGE_LIST_MAX)) {
    if (b.kind === 'stage') {
      stageRow(b.stage)
      continue
    }
    const count = b.kind === 'before' ? `×${b.count}` : `+${b.count}`
    let body = textLines(titleX, top(y, SIZE), [count], { size: SIZE, fill: t.muted, bold: true })
    if (b.kind === 'before') {
      body += textLines(LIST_PAD, top(y, SIZE), [b.sign], { size: SIZE, fill: t.muted })
        + textLines(titleX + boldWidth(count, SIZE) + GAP, top(y, SMALL), [l.controls.expand], { size: SMALL, fill: t.tones.active })
    }
    svg += b.kind === 'before' ? action({ a: 'expand', section: v.section }, body) : body
    y += LIST_ROW
  }
  if (earlier.length > 0) {
    svg += textLines(titleX, top(y, SMALL), [ellipsize(`${l.controls.earlierPlan}: ${earlier.length}`, Math.max(1, right - titleX), SMALL)], { size: SMALL, fill: t.muted })
    y += LIST_ROW
  }
  // The notes on the plan itself (no stage: before the first stage, between stages, after the last) close the list.
  const before = y
  noteLines(planNotes(v), LIST_PAD + 20, Math.max(1, right - LIST_PAD - 20), false, { a: 'expand', section: v.section })
  if (y > before) y += 4
  return { w: width, h: y, svg }
}

/**
 * [SP_SESS_01_14] [SP_SESS_02_30] The trail of a running stage in one line: «actions:», then the actions through « · »,
 * muted, each with a circle of its agent's colour; the running one last, with the action dots. A line that does not
 * fit is cut at the left — the newest stay, «…» at the start.
 */
function trailLine(trail: readonly ActionView[], x: number, y: number, width: number, v: SessionDraw, t: Theme): string {
  const list = [...trail.filter(a => !a.running), ...trail.filter(a => a.running)]
  const sep = ' · '
  const sepW = textWidth(sep, SMALL)
  const lead = `${v.labels.actions} `
  const leadW = textWidth(lead, SMALL)
  // The dots of a running action stand 4 units after its text and 6 before the next separator, so « · » never reads as a fourth dot.
  const dotsW = dotsWidth(SMALL) + 10
  const cy = y + lineHeight(SMALL) / 2
  const itemW = (a: ActionView, text = a.text): number => 10 + textWidth(text, SMALL) + (a.running ? dotsW : 0)
  const ellipsisW = textWidth('… · ', SMALL)
  // From the newest back: the actions that fit; with one left out, «…» at the start.
  const room = width - leadW
  const kept: ActionView[] = []
  let used = 0
  for (let k = list.length - 1; k >= 0; k--) {
    const a = list[k]!
    const w = itemW(a) + (kept.length > 0 ? sepW : 0)
    const reserve = k > 0 ? ellipsisW : 0
    if (used + w + reserve > room && kept.length > 0) break
    kept.unshift(a)
    used += w
  }
  let svg = textLines(x, y, [lead], { size: SMALL, fill: t.muted })
  let cx = x + leadW
  if (kept.length < list.length) {
    svg += textLines(cx, y, ['… · '], { size: SMALL, fill: t.muted })
    cx += ellipsisW
  }
  kept.forEach((a, k) => {
    if (k > 0) {
      svg += textLines(cx, y, [sep], { size: SMALL, fill: t.muted })
      cx += sepW
    }
    svg += el('circle', { cx: cx + 3.5, cy, r: 3.5, fill: a.agent })
    cx += 10
    const left = x + width - cx - (a.running ? dotsW : 0)
    const text = ellipsize(a.text, Math.max(1, left), SMALL)
    svg += textLines(cx, y, [text], { size: SMALL, fill: t.muted })
    cx += textWidth(text, SMALL)
    if (a.running) {
      svg += actionDots(cx + 4, cy, SMALL, t.muted).svg
      cx += dotsW
    }
  })
  return svg
}

// --- NowLine ---

/** [SP_SESS_01_14] The running agents of the «now» line: the main agent first, then in tree order. */
export function nowAgents(v: SessionDraw): AgentView[] {
  const running = v.data.agents.filter(a => a.status === 'running')
  return [...running.filter(a => a.id === MAIN), ...running.filter(a => a.id !== MAIN)]
}

/**
 * [SP_SESS_01_14] NowLine. In the working mode a line per running agent (at most NOW_LINES, then «N more»): its name
 * in its colour and its current action with the action dots, without one the dots alone ([SP_SESS_DEC_39]); nobody running —
 * the activity line. In presentation the activity line. While agents work, the age of the last note under it.
 */
const drawNowLine: Drawer = (_node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const running = v.data.view.mode === 'working' ? nowAgents(v) : []
  let svg = ''
  let y = 0
  if (running.length === 0) {
    const first = lines(0, 0, wrap(v.data.activity.line, width / BOLD, SIZE, 2), SIZE, t.text, true)
    svg += first.svg
    y = first.h
  } else {
    const h = lineHeight(SIZE)
    const shown = running.slice(0, NOW_LINES)
    for (const a of shown) {
      const name = `${a.agentName}:`
      const nameW = boldWidth(name, SIZE)
      const nameText = ellipsize(name, Math.max(1, width / 2 / BOLD), SIZE)
      svg += textLines(0, y, [nameText], { size: SIZE, fill: a.color, bold: true })
      const x = Math.min(nameW, width / 2) + 6
      // [SP_SESS_DEC_39] No action yet in this turn: the dots alone stand for «running».
      const room = Math.max(1, width - x - dotsWidth(SIZE) - 6)
      const body = a.action === null ? '' : ellipsize(a.action, room, SIZE)
      if (body !== '') svg += textLines(x, y, [body], { size: SIZE, fill: t.text })
      svg += actionDots(body === '' ? x : x + textWidth(body, SIZE) + 5, y + h / 2, SIZE, t.text).svg
      y += h
    }
    if (shown.length < running.length) {
      svg += textLines(0, y, [v.labels.more(running.length - shown.length)], { size: SMALL, fill: t.muted })
      y += lineHeight(SMALL)
    }
  }
  const last = v.data.notes[v.data.notes.length - 1]
  if (v.data.activity.kind !== 'work' || !last) return { w: width, h: y, svg }
  const age = lines(0, y, [ellipsize(v.labels.line.noteAge(v.format.duration(last.age)), width, SMALL)], SMALL, t.muted)
  return { w: width, h: y + age.h, svg: svg + age.svg }
}

// --- AgentTree ---

const ROW = 22
const SUB_ROW = 18
const INDENT = 15
const COLUMN_GAP = 12
/** [SP_SESS_01_14] The mini bar of a subagent's plan: its widest width, its segments' height and gap. */
const MINI_W = 72
const MINI_H = 6
const MINI_GAP = 2

/** [SP_SESS_01_14] The rows of an agent tree: an agent, or the children of one parent past `collapse` as «N more». */
type TreeRow = { depth: number; agent: AgentView } | { depth: number; more: number }

const AGENT_TREE = defaultsOf(LAYOUT_VOCAB.byName.get('AgentTree')!)

/** [SP_SESS_01_14] [SP_SESS_02_32] A node with the unfold action: a subagent with a plan or notes. */
export function agentFoldable(a: AgentView): boolean {
  return a.id !== MAIN && (a.plan !== null || a.notes.length > 0)
}

/** [SP_SESS_01_14] The rows of an agent tree: children of one parent past `collapse` fold to «N more». */
export function agentRows(node: TreeNode, v: SessionDraw): TreeRow[] {
  const collapse = Math.max(1, Math.floor(numberOf(node.args.collapse) ?? (AGENT_TREE.collapse as number)))
  const kids = new Map<string | null, AgentView[]>()
  for (const a of v.data.agents) {
    const list = kids.get(a.parent) ?? []
    list.push(a)
    kids.set(a.parent, list)
  }
  const rows: TreeRow[] = []
  const visit = (parent: string | null, depth: number): void => {
    const list = kids.get(parent) ?? []
    for (const a of list.slice(0, collapse)) {
      rows.push({ depth, agent: a })
      visit(a.id, depth + 1)
    }
    if (list.length > collapse) rows.push({ depth, more: list.length - collapse })
  }
  visit(null, 0)
  return rows
}

/**
 * [SP_SESS_01_14] AgentTree: a row per node in tree order with the agent's colour and, at the right, three aligned
 * columns — the state in its tone (a running node with the action dots), the time, the tokens (a narrow section drops
 * the tokens, then the time); children of one parent past `collapse` fold to one row «N more». Under a node, muted:
 * the current action of a running node (`action`), the line of a subagent's plan with its mini bar, and for an unfolded
 * node the plan's stages and the subagent's newest notes. A subagent's node with a plan or notes carries the action
 * `agent` ([SP_SESS_02_32]) and the unfold sign at the end of its name's room.
 */
const drawAgentTree: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const l = v.labels
  if (v.data.agents.length === 0) return noticeBlock(l.empty.agents, width, t)
  const showAction = node.args.action !== false
  const working = v.data.view.mode === 'working'
  const rows = agentRows(node, v)
  const dotsW = dotsWidth(SMALL) + 4
  const cells = (a: AgentView): string[] => [l.agent[a.status], v.format.duration(a.time), v.format.int(a.tokens)].slice(0, width >= 300 ? 3 : width >= 220 ? 2 : 1)
  const widths: number[] = []
  for (const r of rows) {
    if (!('agent' in r)) continue
    cells(r.agent).forEach((c, k) => { widths[k] = Math.max(widths[k] ?? 0, textWidth(c, SMALL) + (k === 0 && r.agent.status === 'running' ? dotsW : 0)) })
  }
  // Right edges of the columns from the right: tokens, time, then the state, which is aligned at its left edge.
  const edges: number[] = []
  let edge = width
  for (let k = widths.length - 1; k >= 0; k--) {
    edges[k] = edge
    edge -= widths[k]! + COLUMN_GAP
  }
  const stateX = edges[0]! - widths[0]!
  const top = (y: number, size: number, row: number): number => y + (row - lineHeight(size)) / 2
  let svg = ''
  let y = 0
  for (const r of rows) {
    const x = r.depth * INDENT
    if ('more' in r) {
      svg += textLines(x + 14, top(y, SMALL, ROW), [l.more(r.more)], { size: SMALL, fill: t.muted })
      y += ROW
      continue
    }
    const a = r.agent
    const from = y
    const start = svg.length
    const foldable = agentFoldable(a)
    const bold = a.status === 'running'
    const name = a.id === MAIN ? l.mainAgent : a.description !== '' ? `${a.type}: ${a.description}` : a.type
    const room = Math.max(1, (stateX - GAP - x - 14 - (foldable ? COL_TOGGLE : 0)) / (bold ? BOLD : 1))
    // [SP_SESS_DEC_39] A subagent's task in up to two lines; the columns and the unfold sign stay on the first.
    const nameLines = a.id === MAIN ? [ellipsize(name, room, SIZE)] : wrap(name, room, SIZE, 2)
    svg += el('circle', { cx: x + 5, cy: y + ROW / 2, r: 4, fill: a.color })
      + textLines(x + 14, top(y, SIZE, ROW), nameLines, { size: SIZE, fill: t.text, bold })
    cells(a).forEach((c, i) => {
      if (i > 0) {
        svg += textLines(edges[i]!, top(y, SMALL, ROW), [c], { size: SMALL, fill: t.muted, anchor: 'end' })
        return
      }
      svg += textLines(stateX, top(y, SMALL, ROW), [c], { size: SMALL, fill: toneColor(t, a.tone) })
      if (a.status === 'running') svg += actionDots(stateX + textWidth(c, SMALL) + 4, y + ROW / 2, SMALL, toneColor(t, a.tone)).svg
    })
    y += ROW + (nameLines.length - 1) * lineHeight(SIZE)
    const sx = x + 14
    const sw = Math.max(1, width - sx)
    // The current action of a running node.
    if (showAction && a.status === 'running' && a.action !== null) {
      const text = ellipsize(a.action, Math.max(1, sw - dotsW), SMALL)
      svg += textLines(sx, top(y, SMALL, SUB_ROW), [text], { size: SMALL, fill: t.muted })
        + actionDots(sx + textWidth(text, SMALL) + 4, y + SUB_ROW / 2, SMALL, t.muted).svg
      y += SUB_ROW
    }
    // The line of a subagent's plan: the place, « · » and the running stage; at the right its mini bar.
    if (a.plan !== null) {
      const p = a.plan
      const miniW = Math.min(MINI_W, sw / 3)
      const segW = Math.max(1, (miniW - MINI_GAP * (p.n - 1)) / p.n)
      const dots = a.status === 'running' && p.current !== null
      const text = ellipsize(p.current !== null ? `${p.place} · ${p.current}` : p.place, Math.max(1, sw - miniW - GAP - (dots ? dotsW : 0)), SMALL)
      svg += textLines(sx, top(y, SMALL, SUB_ROW), [text], { size: SMALL, fill: t.muted })
      if (dots) svg += actionDots(sx + textWidth(text, SMALL) + 4, y + SUB_ROW / 2, SMALL, t.muted).svg
      const barY = y + (SUB_ROW - MINI_H) / 2
      p.stages.forEach((st, k) => {
        const bx = width - miniW + k * (segW + MINI_GAP)
        svg += st.status === 'running'
          ? el('rect', { x: bx + 0.5, y: barY + 0.5, width: Math.max(1, segW - 1), height: MINI_H - 1, rx: 1.5, fill: t.background, stroke: t.tones.active })
          : el('rect', { x: bx, y: barY, width: segW, height: MINI_H, rx: 1.5, fill: st.status === 'planned' ? t.header : toneColor(t, st.tone) })
      })
      y += SUB_ROW
    }
    // [SP_SESS_02_32] An unfolded node: the plan's title and stages; the subagent's newest notes (working mode).
    if (a.open && foldable) {
      if (a.plan !== null) {
        svg += textLines(sx, top(y, SMALL, SUB_ROW), [ellipsize(a.plan.title, sw / BOLD, SMALL)], { size: SMALL, fill: t.text, bold: true })
        y += SUB_ROW
        for (const st of a.plan.stages) {
          const lead = `${st.n}`
          svg += textLines(sx, top(y, SMALL, SUB_ROW), [st.sign], { size: SMALL, fill: toneColor(t, st.tone) })
            + textLines(sx + 16, top(y, TINY, SUB_ROW), [lead], { size: TINY, fill: t.muted })
          const attempt = st.attempt >= 2 ? l.attempt(st.attempt) : ''
          const attemptW = attempt === '' ? 0 : textWidth(attempt, TINY) + GAP
          const title = ellipsize(st.title, Math.max(1, sw - 32 - attemptW), SMALL)
          svg += textLines(sx + 32, top(y, SMALL, SUB_ROW), [title], { size: SMALL, fill: st.status === 'planned' || st.status === 'skipped' ? t.muted : t.text })
          if (attempt !== '') svg += textLines(sx + 32 + textWidth(title, SMALL) + GAP, top(y, TINY, SUB_ROW), [attempt], { size: TINY, fill: t.tones.warn })
          y += SUB_ROW
        }
      }
      if (working && a.notes.length > 0) {
        const notes = a.notes.slice(-AGENT_NOTES_SHOWN)
        const hidden = a.notes.length - notes.length
        if (hidden > 0) {
          svg += textLines(sx + NOTE_GUTTER, y, [l.list.earlier(hidden)], { size: TINY, fill: t.muted })
          y += lineHeight(TINY)
        }
        const shift = (lineHeight(SMALL) - lineHeight(TINY)) / 2
        for (const n of notes) {
          const body = wrap(n.text, Math.max(1, sw - NOTE_GUTTER), SMALL, SHORT_LINES)
          svg += textLines(sx, y + shift, [v.format.time(n.at)], { size: TINY, fill: t.muted })
            + textLines(sx + NOTE_GUTTER, y, body, { size: SMALL, fill: t.text })
          y += body.length * lineHeight(SMALL)
        }
        y += 4
      }
    }
    if (!foldable) continue
    const body = svg.slice(start)
    svg = svg.slice(0, start) + action({ a: 'agent', agent: a.id, open: !a.open },
      el('title', {}, esc(a.open ? l.list.fold : l.list.unfold))
      + el('rect', { x: 0, y: from, width, height: y - from, fill: t.background, 'fill-opacity': 0 })
      + body + groupSign(a.open, stateX - GAP - 10, from + ROW / 2, t))
  }
  return { w: width, h: y, svg }
}

// --- NoteFeed ---

/** [SP_SESS_01_14] The `limit` of a NoteFeed without one: the vocabulary's default. */
const NOTE_FEED_LIMIT = defaultsOf(LAYOUT_VOCAB.byName.get('NoteFeed')!).limit as number

/** [SP_SESS_01_14] The notes a NoteFeed shows, newest first: the drawing and its text alternative read the same. */
export function noteFeedNotes(node: TreeNode, v: SessionDraw): SessionDraw['data']['notes'] {
  const limit = Math.max(1, Math.floor(numberOf(node.args.limit) ?? NOTE_FEED_LIMIT))
  const source = node.args.scope === 'all' || !v.data.current ? v.data.notes : v.data.current.notes
  return [...source].reverse().slice(0, limit)
}

/**
 * [SP_SESS_01_14] NoteFeed: the newest notes first, at most `limit`; `scope: current` — the notes of the running
 * stage (with none, of the whole task); the author mark in the working mode, a subagent's name in its colour.
 */
const drawNoteFeed: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const notes = noteFeedNotes(node, v)
  if (notes.length === 0) return noticeBlock(v.labels.empty.notes, width, t)
  const working = v.data.view.mode === 'working'
  const sep = ' · '
  let svg = ''
  let y = 0
  notes.forEach((n, k) => {
    if (k > 0) y += GAP
    const parts: { text: string; fill: string }[] = [{ text: v.format.time(n.at), fill: t.muted }]
    if (working) parts.push(noteBy(n, v, t))
    if (node.args.scope === 'all' && n.stageTitle) parts.push({ text: n.stageTitle, fill: t.muted })
    let x = 0
    for (const [i, p] of parts.entries()) {
      if (i > 0) {
        if (x + textWidth(`${sep}…`, SMALL) > width) break
        svg += textLines(x, y, [sep], { size: SMALL, fill: t.muted })
        x += textWidth(sep, SMALL)
      }
      const shown = ellipsize(p.text, Math.max(1, width - x), SMALL)
      svg += textLines(x, y, [shown], { size: SMALL, fill: p.fill })
      x += textWidth(shown, SMALL)
    }
    y += lineHeight(SMALL)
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
 * [SP_SESS_01_14] [SP_SESS_02_14] The map as a Flow (the view `graph`): the objects of the session (`scope: stage` — those
 * with marks of the running stage's current attempt) as nodes in their tone, the links between them as edges. One
 * source for the drawing and the budget of the section ([SP_SESS_02_12]).
 */
export function objectMapFlow(node: TreeNode, v: SessionDraw): { flow: TreeNode; objects: ObjectView[] } {
  const objects = mapObjects(node, v)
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

/** [SP_SESS_02_24] The objects of the session a map draws: the shown ones, with `scope: stage` those of the running stage's current attempt. */
export function mapObjects(node: TreeNode, v: SessionDraw): ObjectView[] {
  return node.args.scope === 'stage' ? v.data.map.objects.filter(o => v.stageObjects.has(o.id)) : v.data.map.objects
}

/** [SP_SESS_02_24] The view of a map: the layout's `view`, with `auto` (the default) the one the person chose on the page. */
export function mapKind(node: Pick<TreeNode, 'args'>, v: SessionDraw): MapViewKind {
  const fixed = node.args.view
  return fixed === 'tree' || fixed === 'tiles' || fixed === 'graph' ? fixed : v.mapView
}

/** [SP_SESS_02_24] Nothing to draw: no object of the session, and the view is the graph or there is no map structure. */
export function mapEmpty(node: TreeNode, v: SessionDraw): boolean {
  return mapObjects(node, v).length === 0 && (mapKind(node, v) === 'graph' || v.mapStructure.nodes.size === 0)
}

/** [SP_SESS_02_24] The summary beside the map's title: the count of objects and of the touched ones, or that there is no map. */
export function mapSummary(node: TreeNode, v: SessionDraw): string {
  return v.data.map.fromEvents ? v.labels.map.noMap : v.labels.map.summary(v.mapStructure.nodes.size, mapObjects(node, v).length)
}

const MAP_HEAD = 22
const MAP_ROW = 20
const MAP_LINKS = 18
const MAP_INDENT = 16
/** [SP_SESS_02_24] Levels of indent in the tree: deeper rows stand at the last one. */
const MAP_DEPTH = 4
const MAP_PAD = 4
/** The width of a counter column of the tree: its caption («changes») fits with a gap before the next one. */
const MAP_COL = 52
/** [SP_SESS_02_24] The width from which the tree shows the columns of reads and changes. */
const MAP_COLUMNS_MIN = 380
const MAP_ICON = 18
const TILE_H = 20
const TILE_PAD = 7
const TILE_GAP = 4
/** The agents' circles a tile shows (a row of the tree shows MAP_AGENT_DOTS). */
const TILE_DOTS = 2
/** The fill of a tile of a changed object: the share of its tone. */
const TILE_FILL = 0.08
/**
 * The room a bold name of the map takes over its plain measure: the width model has one width for every letter, and a
 * bold Cyrillic name runs wider than BOLD allows. Nothing stands after a name by its measure: the marks of a row are
 * aligned at the right.
 */
const MAP_BOLD = 1.15

/** The y of a text of `size` centred in a row of height `row` that starts at `y`. */
const centred = (y: number, size: number, row: number): number => y + (row - lineHeight(size)) / 2

/** [SP_SESS_02_24] The glyph of a map view, 14 units square, at (x, y). */
function viewGlyph(kind: MapViewKind, x: number, y: number, color: string): string {
  if (kind === 'tree') {
    return [[2, 3], [5, 7], [5, 11]].map(([dx, dy]) => el('line', { x1: x + dx!, y1: y + dy!, x2: x + 12, y2: y + dy!, stroke: color, 'stroke-width': 1.5, 'stroke-linecap': 'round' })).join('')
  }
  if (kind === 'tiles') {
    return [[2, 2], [7.5, 2], [2, 7.5], [7.5, 7.5]].map(([dx, dy]) => el('rect', { x: x + dx!, y: y + dy!, width: 4.5, height: 4.5, rx: 1, fill: color })).join('')
  }
  return el('line', { x1: x + 3, y1: y + 7, x2: x + 11, y2: y + 3.5, stroke: color })
    + el('line', { x1: x + 3, y1: y + 7, x2: x + 11, y2: y + 10.5, stroke: color })
    + [[3, 7], [11, 3.5], [11, 10.5]].map(([dx, dy]) => el('circle', { cx: x + dx!, cy: y + dy!, r: 2, fill: color })).join('')
}

/** [SP_SESS_02_24] The sign of an object's state, centred at (cx, cy). */
function stateSign(o: ObjectView, cx: number, cy: number, t: Theme): string {
  if (o.state === 'hot') return el('circle', { cx, cy, r: 4, fill: t.tones.active })
  if (o.state === 'changed') return el('rect', { x: cx - 3.5, y: cy - 3.5, width: 7, height: 7, rx: 1.5, fill: t.tones.done })
  if (o.state === 'idle') return el('circle', { cx, cy, r: 1.5, fill: t.muted })
  return el('circle', { cx, cy, r: 3.5, fill: 'none', stroke: t.muted, 'stroke-width': 1.2 })
}

/** The triangle of a group at (x, cy): pointing down when open, right when closed. */
function groupSign(open: boolean, x: number, cy: number, t: Theme): string {
  return el('path', { d: open ? `M${x} ${cy - 2.5}h7l-3.5 5z` : `M${x + 1} ${cy - 3.5}l5 3.5l-5 3.5z`, fill: t.muted })
}

/** The colours of the agents that touched an object as circles from `x`; the width they take. */
function agentDots(colors: readonly string[], max: number, x: number, cy: number): { svg: string; w: number } {
  const shown = colors.slice(0, max)
  return { svg: shown.map((c, k) => el('circle', { cx: x + 3 + k * 9, cy, r: 3, fill: c })).join(''), w: shown.length * 9 }
}

/**
 * [SP_SESS_02_24] The head row of a map: the title, the switch of the views (the working mode, `view: auto`) with the
 * view in force in the active tone, the summary cut to its room, and in a tree with counters the captions of the two
 * columns at the right.
 */
function mapHead(node: TreeNode, v: SessionDraw, width: number, t: Theme, kind: MapViewKind, columns: boolean): string {
  const l = v.labels.map
  let svg = textLines(0, centred(0, SMALL, MAP_HEAD), [l.title], { size: SMALL, fill: t.muted, bold: true })
  let x = boldWidth(l.title, SMALL) + 8
  const fixed = node.args.view
  if (v.data.view.mode === 'working' && fixed !== 'tree' && fixed !== 'tiles' && fixed !== 'graph') {
    for (const k of MAP_VIEWS) {
      const on = k === kind
      const top = (MAP_HEAD - MAP_ICON) / 2
      svg += action({ a: 'mapview', view: k }, el('title', {}, esc(l.views[k]))
        + el('rect', { x, y: top, width: MAP_ICON, height: MAP_ICON, rx: 4, fill: on ? tint(t.tones.active, ACTIVE_FILL) : 'none', 'pointer-events': 'all' })
        + viewGlyph(k, x + 2, top + 2, on ? t.tones.active : t.muted), { 'data-sv-view': k })
      x += MAP_ICON + 2
    }
    x += 6
  }
  const end = columns ? width - MAP_PAD - 2 * MAP_COL : width
  const summary = ellipsize(mapSummary(node, v), Math.max(1, end - x), TINY)
  if (end - x >= 40) svg += textLines(x, centred(0, TINY, MAP_HEAD), [summary], { size: TINY, fill: t.muted })
  if (columns) {
    svg += textLines(width - MAP_PAD - MAP_COL, centred(0, TINY, MAP_HEAD), [l.reads], { size: TINY, fill: t.muted, anchor: 'end' })
      + textLines(width - MAP_PAD, centred(0, TINY, MAP_HEAD), [l.changes], { size: TINY, fill: t.muted, anchor: 'end' })
  }
  return svg
}

/** An object of the session as a page target: `data-sv-node` and the action `card`. */
function objectTarget(id: string, body: string): string {
  return action({ a: 'card', object: id }, body, { 'data-sv-node': id })
}

/** A count in a counter column, right-aligned at `x`: a zero is dimmed. */
function counter(n: number, x: number, y: number, v: SessionDraw, t: Theme): string {
  const text = textLines(x, centred(y, SMALL, MAP_ROW), [v.format.int(n)], { size: SMALL, fill: t.muted, anchor: 'end' })
  return n === 0 ? el('g', { opacity: 0.45 }, text) : text
}

/** [SP_SESS_02_24] A closed root group: the triangle, the name and the count of its objects. */
function closedRow(c: { name: string; count: number }, x: number, y: number, width: number, v: SessionDraw, t: Theme): string {
  const text = `${c.name} · ${v.labels.map.objects(c.count)}`
  return groupSign(false, x, y + MAP_ROW / 2, t)
    + textLines(x + 12, centred(y, SIZE, MAP_ROW), [ellipsize(text, Math.max(1, width - MAP_PAD - x - 12), SIZE)], { size: SIZE, fill: t.muted })
}

/**
 * [SP_SESS_02_24] The tree of the map: a row per object of the session and per open group with the state sign, the
 * name, the agents' colours and, with `columns`, the reads and the changes; the links under an object in work; the
 * closed root groups and the rows «N more».
 */
function mapTreeBlock(rows: readonly MapRow[], width: number, v: SessionDraw, t: Theme, columns: boolean): Block {
  const working = v.data.view.mode === 'working'
  const right = width - MAP_PAD
  let svg = ''
  let y = 0
  for (const r of rows) {
    const x = MAP_PAD + Math.min(r.depth, MAP_DEPTH) * MAP_INDENT
    const cy = y + MAP_ROW / 2
    if (r.kind === 'links') {
      let text = `→ ${r.names[0]}`
      let shown = 1
      const fits = (s: string, left: number): boolean => textWidth(left > 0 ? `${s} · ${v.labels.more(left)}` : s, SMALL) <= right - x
      while (shown < r.names.length && fits(`${text}, ${r.names[shown]}`, r.names.length - shown - 1)) text += `, ${r.names[shown++]}`
      if (shown < r.names.length) text += ` · ${v.labels.more(r.names.length - shown)}`
      svg += textLines(x, centred(y, SMALL, MAP_LINKS), [ellipsize(text, Math.max(1, right - x), SMALL)], { size: SMALL, fill: t.muted })
      y += MAP_LINKS
      continue
    }
    if (r.kind === 'closed') svg += closedRow(r, x, y, width, v, t)
    else if (r.kind === 'more') {
      const text = v.labels.map.more(r.names.length, r.names.join(', '))
      svg += textLines(x + 14, centred(y, SMALL, MAP_ROW), [ellipsize(text, Math.max(1, right - x - 14), SMALL)], { size: SMALL, fill: t.muted })
    } else {
      const o = r.view
      const hot = o?.state === 'hot'
      const bold = hot || r.group !== null
      let body = el('rect', { x: 0, y, width, height: MAP_ROW, rx: 4, fill: hot ? tint(t.tones.active, ACTIVE_FILL) : 'none', 'pointer-events': 'all' })
      let nameX = x
      if (r.group !== null) {
        body += groupSign(r.group === 'open', x, cy, t)
        nameX += 12
      }
      if (o) {
        body += stateSign(o, nameX + 5, cy, t)
        nameX += 14
      }
      // The agents' colours and the mark «no match» stand at the right of the name's room, the mark before the colours.
      const mark = o?.unmatched && working ? `(${v.labels.controls.unmatched})` : ''
      const end = columns ? right - 2 * MAP_COL : right
      const dots = agentDots(o?.agents ?? [], MAP_AGENT_DOTS, 0, cy)
      const markEnd = end - (dots.w > 0 ? dots.w + 6 : 0)
      const room = markEnd - nameX - (mark ? textWidth(mark, SMALL) + 8 : 0) - 6
      const name = ellipsize(r.name, Math.max(1, room / (bold ? MAP_BOLD : 1)), SIZE)
      body += textLines(nameX, centred(y, SIZE, MAP_ROW), [name], { size: SIZE, fill: t.text, bold })
      if (mark) body += textLines(markEnd, centred(y, SMALL, MAP_ROW), [mark], { size: SMALL, fill: t.tones.warn, anchor: 'end' })
      body += translate(end - dots.w, 0, dots.svg)
      if (o && columns) body += counter(o.reads, right - MAP_COL, y, v, t) + counter(o.changes, right, y, v, t)
      svg += o ? objectTarget(o.id, body) : body
    }
    y += MAP_ROW
  }
  return { w: width, h: y, svg }
}

/** [SP_SESS_02_24] A tile and its width: an object of the session in the look of its state, an untouched one muted. */
function tile(m: MapTile, width: number, v: SessionDraw, t: Theme): Block {
  const o = m.view
  const working = v.data.view.mode === 'working'
  const hot = o?.state === 'hot'
  const dots = agentDots(o?.agents ?? [], TILE_DOTS, TILE_PAD, TILE_H / 2)
  const counts = o && working && (o.reads > 0 || o.changes > 0) ? `${v.format.int(o.reads)} · ${v.format.int(o.changes)}` : ''
  const fixed = 2 * TILE_PAD + (dots.w > 0 ? dots.w + 3 : 0) + (counts ? textWidth(counts, TINY) + 6 : 0)
  const name = ellipsize(m.name, Math.max(1, (width - fixed) / (hot ? MAP_BOLD : 1)), SMALL)
  const nameW = textWidth(name, SMALL) * (hot ? MAP_BOLD : 1)
  const w = Math.min(width, fixed + nameW)
  const tone = hot ? t.tones.active : o?.state === 'changed' ? t.tones.done : null
  const lost = o?.unmatched === true && working
  const nameX = TILE_PAD + (dots.w > 0 ? dots.w + 3 : 0)
  const body = el('rect', {
    x: 0.5, y: 0.5, width: w - 1, height: TILE_H - 1, rx: 4, fill: tone ?? 'none', 'fill-opacity': tone ? (hot ? ACTIVE_FILL : TILE_FILL) : null,
    stroke: lost ? t.tones.warn : tone ?? t.border, 'stroke-dasharray': lost ? '3 2' : null, 'pointer-events': 'all',
  })
    + dots.svg
    + textLines(nameX, centred(0, SMALL, TILE_H), [name], { size: SMALL, fill: o ? t.text : t.muted, bold: hot })
    + (counts ? textLines(w - TILE_PAD, centred(0, TINY, TILE_H), [counts], { size: TINY, fill: t.muted, anchor: 'end' }) : '')
  return { w, h: TILE_H, svg: o ? objectTarget(o.id, body) : body }
}

/** Tiles in rows wrapped at `width`, and after them the count of the ones left out. */
function tileRows(group: TileGroup, width: number, v: SessionDraw, t: Theme): Block {
  const blocks = group.tiles.map(m => tile(m, width, v, t))
  if (group.more > 0) {
    const text = v.labels.more(group.more)
    blocks.push({ w: textWidth(text, SMALL) + 2 * TILE_PAD, h: TILE_H, svg: textLines(TILE_PAD, centred(0, SMALL, TILE_H), [text], { size: SMALL, fill: t.muted }) })
  }
  let svg = ''
  let x = 0
  let y = 0
  for (const b of blocks) {
    if (x > 0 && x + b.w > width) {
      x = 0
      y += TILE_H + TILE_GAP
    }
    svg += translate(x, y, b.svg)
    x += b.w + TILE_GAP
  }
  return { w: width, h: blocks.length > 0 ? y + TILE_H : 0, svg }
}

/**
 * [SP_SESS_02_24] The tiles of the map: under the caption of each expanded root group the tiles of its objects, the
 * closed root groups as rows, the root objects without children as the last block.
 */
function mapTilesBlock(tiles: MapTiles, width: number, v: SessionDraw, t: Theme): Block {
  let svg = ''
  let y = 0
  // The gap after the last block of tiles: taken back at the end.
  let trail = 0
  const place = (group: TileGroup): void => {
    const rows = tileRows(group, width, v, t)
    svg += translate(0, y, rows.svg)
    trail = rows.h > 0 ? GAP : 0
    y += rows.h + trail
  }
  for (const g of tiles.groups) {
    const o = g.view
    const x = o ? 14 : 0
    const caption = (o ? stateSign(o, 5, y + MAP_ROW / 2, t) : '')
      + el('rect', { x: 0, y, width, height: MAP_ROW, fill: 'none', 'pointer-events': o ? 'all' : null })
      + textLines(x, centred(y, SMALL, MAP_ROW), [ellipsize(g.name ?? '', Math.max(1, (width - x) / MAP_BOLD), SMALL)], { size: SMALL, fill: t.text, bold: true })
    svg += o ? objectTarget(o.id, caption) : caption
    y += MAP_ROW
    place(g)
  }
  for (const c of tiles.closed) {
    svg += closedRow(c, 0, y, width, v, t)
    y += MAP_ROW
    trail = 0
  }
  if (tiles.rest) {
    if (tiles.closed.length > 0) y += TILE_GAP
    place(tiles.rest)
  }
  return { w: width, h: y - trail, svg }
}

/**
 * [SP_SESS_01_14] [SP_SESS_02_24] ObjectMap, the project map: the head row (title, switch of the views, summary) and
 * the view in force — the tree, the tiles, or the Flow layout of C_VIS over the objects of the session; an object of
 * the session carries `data-sv-node` and the action `card`, an edge of the graph `data-sv-edge`; in the working
 * mode, the paths outside the map under it.
 */
const drawObjectMap: Drawer = (node, width, ctx) => {
  const v = need(ctx)
  const t = ctx.theme
  const kind = mapKind(node, v)
  const objects = mapObjects(node, v)
  const working = v.data.view.mode === 'working'
  const none = mapEmpty(node, v)
  const columns = kind === 'tree' && working && !none && width >= MAP_COLUMNS_MIN
  const parts: Block[] = [{ w: width, h: MAP_HEAD, svg: mapHead(node, v, width, t, kind, columns) }]
  if (none) parts.push(noticeBlock(v.labels.empty.objects, width, t))
  else if (kind === 'tree') parts.push(mapTreeBlock(mapTree(v.mapStructure, objects), width, v, t, columns))
  else if (kind === 'tiles') parts.push(mapTilesBlock(mapTiles(v.mapStructure, objects), width, v, t))
  else {
    const map = flowBlock(objectMapFlow(node, v).flow, width, ctx, {
      node: id => ({ 'data-sv-node': id, 'data-sv': JSON.stringify({ a: 'card', object: id }) }),
      edge: (from, to) => ({ 'data-sv-edge': `${from} ${to}` }),
    })
    // [SP_SESS_02_12] A graph wider than its place is scaled alone, as a drawing's root is (one decimal, not below
    // MIN_SCALE): the components beside it in a Column keep their type size.
    const s = map.w > width ? Math.max(Math.floor((width / map.w) * 10) / 10, MIN_SCALE) : 1
    parts.push(s === 1 ? map : { w: map.w * s, h: map.h * s, svg: scale(s, map.svg) })
  }
  const outside = working && node.args.scope !== 'stage' ? v.data.map.outside : []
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
    // The head row carries its own space below; the other parts are a gap apart.
    if (k > 1) y += GAP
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
  StageList: drawStageList,
  NowLine: drawNowLine,
  AgentTree: drawAgentTree,
  NoteFeed: drawNoteFeed,
  ObjectMap: drawObjectMap,
  Timeline: drawTimeline,
  Metrics: drawMetrics,
}
