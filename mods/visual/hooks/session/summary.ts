// [SP_SESS_02_37] [SP_SESS_02_38] [C_SESS_DEC_39] [SP_SESS_DEC_58] The resource summary: which call of the keeper
// ended a stage (`view.ends`, written with the keeper's change), and what the card under that call shows — for each
// attempt the call ended, the main agent's row, a row per subagent of the attempt and their total (time, new tokens,
// calls, distinct files read and changed, tools by name), the skills opened, and for the call that finished the plan
// the same numbers by stage. The numbers are read from the state at the moment of drawing, by the formulas of the
// page (attemptTime, newTokens, sharedAttempts), so a subagent still at work grows in its row. Pure: the card's hook
// (register.tsx) gives the state and the module's memory of texts.

import { CARD_AGENTS, CARD_KINDS, CARD_NAME_MAX, ENDS_KEPT, MAIN, USE_FILES, USE_SKILLS } from './constants'
import { formatter } from './expand'
import type { Labels } from './labels'
import { isFinal, newTokens, SESSION_TOOL_NAME } from './measure'
import { openKeeperPlan } from './remind'
import { attemptKey, attemptTime, nodeTime, sharedAttempts, sharedStage, type SharedTime } from './stagetime'
import { cleanText, clipText } from './text'
import type { AgentNode, FileUse, SessionState, Stage, StageEnd, StageId, StageStatus, Time, ViewState } from './types'

/** [SP_SESS_01_21] The tool whose call row the card stands under: the keeper's (one home of the name, rule STRUCT-01). */
export const SUMMARY_TOOL = SESSION_TOOL_NAME

// --- The record of a stage's end ([SP_SESS_02_37]) ---

/**
 * The stage of the plan that holds the attempt a record names: its number and the moment it ended. A namesake of a
 * later task (the same stage id, another attempt) is not it.
 */
function stageOfEnd(view: ViewState, id: StageId, n: number, at: Time): Stage | undefined {
  return view.plan?.stages.find(st => st.id === id && st.attempts.some(a => a.n === n && a.endedAt === at))
}

/**
 * [SP_SESS_02_37] Step 0 «Скасована позначка»: an operation `stage` took an attempt out (`reset`) or ended it anew —
 * the records name it no more; a record with no attempt left goes. Only attempts that stood before the change are
 * looked at: a record of an earlier task, whose stages left the plan, stays for its card's kept text.
 */
/**
 * A record without stages (a skip finished the plan) is of the task that stands: that task began before the record.
 * A later task (`new: true`) is not it.
 */
function taskOfEnd(view: ViewState, end: StageEnd): boolean {
  return view.plan?.source === 'keeper' && view.task !== null && view.task.startedAt <= end.at
}

function pruneEnds(before: ViewState, view: ViewState): boolean {
  const ends = view.ends
  if (!ends || ends.length === 0) return false
  const kept: StageEnd[] = []
  let changed = false
  for (const end of ends) {
    // A record of a plan finished by a skip goes when its plan is open again (the skip was taken back).
    if (end.stages.length === 0) {
      if (taskOfEnd(view, end) && openKeeperPlan(view)) changed = true
      else kept.push(end)
      continue
    }
    const stages = end.stages.filter(st => !stageOfEnd(before, st.id, st.attempt, end.at) || stageOfEnd(view, st.id, st.attempt, end.at))
    if (stages.length === end.stages.length) {
      kept.push(end)
      continue
    }
    changed = true
    if (stages.length > 0) kept.push({ ...end, stages })
  }
  if (changed) view.ends = kept
  return changed
}

/**
 * [SP_SESS_02_37] A successful operation `plan` or `stage` of the main agent, as a part of its change: the attempts
 * of the keeper's plan it ended (`done` or `failed`, at `now`, not ended before) become one record under the call's
 * `tool_use_id`; `task` — the plan is finished after it. `view` is the view after the change and is changed in place;
 * `before` — the view the change started from. A skipped stage, an event without `tool_use_id` and a plan that is not
 * the keeper's give no record — but a call that finished an open plan without ending an attempt (a skip of its last
 * open stage) gives a record with no stages and `task`: the card of the task alone ([C_SESS_DEC_39], the developer,
 * 2026-12-25). True when `view.ends` changed: the surface must draw again.
 */
export function recordEnd(before: ViewState, view: ViewState, op: string, call: unknown, now: Time): boolean {
  if (op !== 'plan' && op !== 'stage') return false
  const pruned = op === 'stage' && pruneEnds(before, view)
  const plan = view.plan
  if (plan?.source !== 'keeper' || typeof call !== 'string' || call === '') return pruned
  const ended: StageEnd['stages'] = []
  for (const st of plan.stages) {
    const last = st.attempts[st.attempts.length - 1]
    if (st.earlierPlan || !last || last.endedAt !== now || (last.status !== 'done' && last.status !== 'failed')) continue
    if (stageOfEnd(before, st.id, last.n, now)) continue
    ended.push({ id: st.id, attempt: last.n })
  }
  const finished = !openKeeperPlan(view)
  if (ended.length === 0 && !(finished && openKeeperPlan(before))) return pruned
  const ends = (view.ends ?? []).filter(e => e.call !== call)
  ends.push({ call, stages: ended, task: finished, at: now })
  view.ends = ends.slice(-ENDS_KEPT)
  return true
}

/** [SP_SESS_02_38] «Коли перемальовується»: the cards read the state, so the end of a main turn and a subagent's final status draw them again while there are records. */
export function summaryDue(view: ViewState): boolean {
  return (view.ends?.length ?? 0) > 0
}

// --- The data of the card ([SP_SESS_01_20] SummaryData) ---

/** [SP_SESS_01_20] One row of numbers: an agent of an attempt, or a total. */
export type UseRow = {
  name: string
  running: boolean
  time: number
  tokens: number
  tools: number
  read: number
  changed: number
  over: boolean
  kinds: { name: string; count: number }[]
}

/** [SP_SESS_01_20] One attempt a call ended. */
export type StageSummary = {
  n: number
  title: string
  attempt: number
  attempts: number
  status: 'done' | 'failed'
  sharedWith: number | null
  rows: UseRow[]
  total: UseRow
  skills: string[]
  all: { time: number; tokens: number; tools: number } | null
  gone: boolean
}

/** [SP_SESS_01_20] The task by stages, for the call that finished the plan. */
export type TaskSummary = {
  title: string
  finished: boolean
  rows: {
    n: number; title: string; status: StageStatus; attempts: number; sharedWith: number | null
    time: number; tokens: number; tools: number; read: number; changed: number; over: boolean; agents: number
  }[]
  total: UseRow
  skills: string[]
}

/** [SP_SESS_01_20] What a card shows. */
export type SummaryData = { stages: StageSummary[]; task: TaskSummary | null }

/** Distinct files, calls by tool name and skills, gathered over rows. */
class Gathered {
  readonly read = new Set<string>()
  readonly changed = new Set<string>()
  readonly kinds = new Map<string, number>()
  readonly skills: string[] = []
  private readonly named = new Set<string>()
  over = false

  files(files: FileUse | undefined): void {
    if (!files) return
    for (const key of files.read) this.read.add(key)
    for (const key of files.changed) this.changed.add(key)
    if (files.over) this.over = true
  }

  tools(kinds: Readonly<Record<string, number>> | undefined): void {
    for (const [name, count] of Object.entries(kinds ?? {})) this.kinds.set(name, (this.kinds.get(name) ?? 0) + count)
  }

  /** Each name once, within USE_SKILLS (a list that reached it reads as cut). */
  skill(names: readonly string[] | undefined): void {
    for (const name of names ?? []) {
      if (this.named.has(name) || this.skills.length >= USE_SKILLS) continue
      this.named.add(name)
      this.skills.push(name)
    }
  }

  /** The names by their count, largest first, then by name. */
  byCount(): { name: string; count: number }[] {
    return [...this.kinds].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  }
}

/** The numbers of files a row shows. */
function fileCounts(g: Gathered): Pick<UseRow, 'read' | 'changed' | 'over'> {
  return { read: g.read.size, changed: g.changed.size, over: g.over }
}

/** A subagent's name in a row: its type and its task. */
function nodeName(node: AgentNode, labels: Labels): string {
  if (node.type !== '' && node.description !== '') return `${node.type}: ${node.description}`
  return node.description || node.type || labels.subagent
}

/** The row of one subagent, or of several as one («N more»). */
function nodeRow(nodes: readonly AgentNode[], name: string, now: Time): UseRow {
  const g = new Gathered()
  let time = 0
  let tokens = 0
  let tools = 0
  for (const node of nodes) {
    time += nodeTime(node, now)
    tokens += newTokens(node.usage)
    tools += node.tools
    g.files(node.files)
    g.tools(node.toolKinds)
  }
  return { name, running: nodes.some(node => !isFinal(node.status)), time, tokens, tools, ...fileCounts(g), kinds: g.byCount() }
}

/** A total with no numbers: the row of a stage that is gone. */
const noRow = (name: string): UseRow => ({ name, running: false, time: 0, tokens: 0, tools: 0, read: 0, changed: 0, over: false, kinds: [] })

/** [SP_SESS_02_38] One attempt a record names, from the state as it stands. */
function stageSummary(s: SessionState, times: SharedTime, entry: StageEnd['stages'][number], at: Time, now: Time, labels: Labels): StageSummary {
  const total = labels.summary.total
  const stage = stageOfEnd(s.view, entry.id, entry.attempt, at)
  const attempt = stage?.attempts.find(a => a.n === entry.attempt)
  if (!stage || !attempt) {
    return { n: 0, title: entry.id, attempt: entry.attempt, attempts: 0, status: 'done', sharedWith: null, rows: [], total: noRow(total), skills: [], all: null, gone: true }
  }
  const m = s.measure
  const metrics = m.stages[stage.id] ?? []
  const metric = metrics.find(x => x.n === entry.attempt)
  const nodes = m.agents.filter(a => a.id !== MAIN && a.stageId === stage.id && a.attempt === entry.attempt)
  const all = new Gathered()
  const main = new Gathered()
  main.files(metric?.main?.files)
  main.tools(metric?.main?.kinds)
  all.files(metric?.main?.files)
  all.tools(metric?.main?.kinds)
  all.skill(metric?.main?.skills)
  for (const node of nodes) {
    all.files(node.files)
    all.tools(node.toolKinds)
    all.skill(node.skills)
  }
  const subTools = nodes.reduce((sum, node) => sum + node.tools, 0)
  const rows: UseRow[] = [{
    name: labels.mainAgent, running: false, time: metric?.mainTime ?? 0, tokens: metric ? newTokens(metric.mainUsage) : 0,
    tools: Math.max(0, (metric?.tools ?? 0) - subTools), ...fileCounts(main), kinds: main.byCount(),
  }]
  for (const node of nodes.slice(0, CARD_AGENTS)) rows.push(nodeRow([node], nodeName(node, labels), now))
  if (nodes.length > CARD_AGENTS) rows.push(nodeRow(nodes.slice(CARD_AGENTS), labels.more(nodes.length - CARD_AGENTS), now))
  const sharedWith = times.shared.get(attemptKey(stage.id, entry.attempt))?.n ?? null
  let sum: StageSummary['all'] = null
  if (stage.attempts.length > 1) {
    sum = { time: 0, tokens: 0, tools: 0 }
    for (const a of stage.attempts) {
      const mt = metrics.find(x => x.n === a.n)
      sum.time += attemptTime(a, mt, now)
      sum.tokens += mt ? newTokens(mt.mainUsage) + newTokens(mt.subUsage) : 0
      sum.tools += mt?.tools ?? 0
    }
  }
  return {
    n: stage.n, title: stage.title, attempt: entry.attempt, attempts: stage.attempts.length, status: attempt.status === 'failed' ? 'failed' : 'done',
    sharedWith, rows: sharedWith === null ? rows : [],
    total: {
      name: total, running: false, time: attemptTime(attempt, metric, now), tokens: metric ? newTokens(metric.mainUsage) + newTokens(metric.subUsage) : 0,
      tools: metric?.tools ?? 0, ...fileCounts(all), kinds: all.byCount(),
    },
    skills: all.skills, all: sum, gone: false,
  }
}

/** [SP_SESS_02_38] The task by the stages of the plan in force that have an attempt; the work outside stages is not in it. */
function taskSummary(s: SessionState, times: SharedTime, now: Time, labels: Labels): TaskSummary {
  const m = s.measure
  const plan = new Gathered()
  const rows: TaskSummary['rows'] = []
  const total = noRow(labels.summary.total)
  for (const st of s.view.plan?.stages ?? []) {
    if (st.earlierPlan || st.attempts.length === 0) continue
    const metrics = m.stages[st.id] ?? []
    const nodes = m.agents.filter(a => a.id !== MAIN && a.stageId === st.id)
    const own = new Gathered()
    let time = 0
    let tokens = 0
    let tools = 0
    for (const a of st.attempts) {
      const mt = metrics.find(x => x.n === a.n)
      time += attemptTime(a, mt, now)
      tokens += mt ? newTokens(mt.mainUsage) + newTokens(mt.subUsage) : 0
      tools += mt?.tools ?? 0
      for (const g of [own, plan]) g.files(mt?.main?.files)
      plan.tools(mt?.main?.kinds)
      plan.skill(mt?.main?.skills)
    }
    for (const node of nodes) {
      for (const g of [own, plan]) g.files(node.files)
      plan.tools(node.toolKinds)
      plan.skill(node.skills)
    }
    rows.push({
      n: st.n, title: st.title, status: st.status, attempts: st.attempts.length, sharedWith: sharedStage(st, times)?.n ?? null,
      time, tokens, tools, ...fileCounts(own), agents: nodes.length,
    })
    total.time += time
    total.tokens += tokens
    total.tools += tools
  }
  return {
    title: s.view.task?.title ?? labels.noTask, finished: !openKeeperPlan(s.view), rows,
    total: { ...total, ...fileCounts(plan), kinds: plan.byCount() }, skills: plan.skills,
  }
}

/**
 * [SP_SESS_02_38] SummaryOf: what the card of the record `end` shows at `now`. A stage that is in the plan no more
 * (or whose attempt is another one now) is `gone`; the task's table stands only while a stage of the record is there
 * — for a record without stages, while its task stands.
 */
export function summaryOf(s: SessionState, end: StageEnd, now: Time, labels: Labels): SummaryData {
  const times = sharedAttempts(s.view.plan, s.measure)
  const stages = end.stages.map(entry => stageSummary(s, times, entry, end.at, now, labels))
  const here = stages.length > 0 ? stages.some(st => !st.gone) : taskOfEnd(s.view, end)
  return { stages, task: end.task && here ? taskSummary(s, times, now, labels) : null }
}

// --- The text of the card ([SP_SESS_02_38] «Текст картки») ---

/** A text inside the card's Markdown: its marks escaped, so a name never breaks a table or turns bold. */
function md(text: string): string {
  return text.replace(/[\\`*_[\]<>|~]/g, '\\$&')
}

/** A name of an agent or a stage: one line, cut to CARD_NAME_MAX, escaped. */
function shown(text: string): string {
  return md(clipText(cleanText(text).trim(), CARD_NAME_MAX))
}

/** The first `limit` tool names with their counts, then «+N» for the names not shown. */
function kindsText(kinds: UseRow['kinds'], limit: number): string {
  const parts = kinds.slice(0, limit).map(k => `${md(k.name)} ${k.count}`)
  if (kinds.length > limit) parts.push(`+${kinds.length - limit}`)
  return parts.join(', ')
}

/** «9 / 2»; a number a full list cut reads «2000+». */
function filesText(row: Pick<UseRow, 'read' | 'changed' | 'over'>): string {
  const n = (count: number): string => (row.over && count >= USE_FILES ? `${count}+` : String(count))
  return `${n(row.read)} / ${n(row.changed)}`
}

/** A list of skills; one that reached USE_SKILLS ends with «…». */
function skillsText(skills: readonly string[]): string {
  return `${skills.map(md).join(', ')}${skills.length >= USE_SKILLS ? ', …' : ''}`
}

/** [SP_SESS_02_38] «Текст картки»: the Markdown of a card in the page's language; the host draws its tables. */
export function summaryText(data: SummaryData, labels: Labels): string {
  const L = labels.summary
  const f = formatter(labels)
  const blocks: string[] = []
  const agentRow = (row: UseRow, bold: boolean): string => {
    const name = bold ? `**${md(row.name)}**` : `${shown(row.name)}${row.running ? ` (${L.running})` : ''}`
    return `| ${name} | ${f.duration(row.time)} | ${f.int(row.tokens)} | ${row.tools} | ${filesText(row)} | ${kindsText(row.kinds, CARD_KINDS)} |`
  }
  let goneSaid = false
  for (const st of data.stages) {
    if (st.gone) {
      if (!goneSaid) blocks.push(L.gone)
      goneSaid = true
      continue
    }
    const head = `**${L.stage(st.n, shown(st.title), labels.stage[st.status])}**${st.attempts > 1 ? ` · ${labels.attempt(st.attempt)}` : ''}`
    if (st.sharedWith !== null) {
      blocks.push(head, L.shared(st.sharedWith))
      continue
    }
    blocks.push(head, [
      `| ${L.cols.agent} | ${L.cols.time} | ${L.cols.tokens} | ${L.cols.calls} | ${L.cols.files} | ${L.cols.kinds} |`,
      '|---|--:|--:|--:|--:|---|',
      ...st.rows.map(row => agentRow(row, false)),
      agentRow(st.total, true),
    ].join('\n'))
    if (st.skills.length > 0) blocks.push(`${L.skills}: ${skillsText(st.skills)}`)
    if (st.all) blocks.push(L.all(f.duration(st.all.time), f.int(st.all.tokens), String(st.all.tools)))
  }
  const task = data.task
  if (task) {
    const stageRow = (row: TaskSummary['rows'][number]): string => {
      const name = `${row.n} ${shown(row.title)}${row.attempts > 1 ? ` · ${L.attempts(row.attempts)}` : ''}`
      if (row.sharedWith !== null) return `| ${name} | ${labels.withStage(row.sharedWith)} | | | | |`
      return `| ${name} | ${f.duration(row.time)} | ${f.int(row.tokens)} | ${row.tools} | ${filesText(row)} | ${row.agents} |`
    }
    const t = task.total
    blocks.push(`**${L.task(shown(task.title), task.finished)}**`, [
      `| ${L.cols.stage} | ${L.cols.time} | ${L.cols.tokens} | ${L.cols.calls} | ${L.cols.files} | ${L.cols.agents} |`,
      '|---|--:|--:|--:|--:|--:|',
      ...task.rows.map(stageRow),
      `| **${md(t.name)}** | ${f.duration(t.time)} | ${f.int(t.tokens)} | ${t.tools} | ${filesText(t)} | ${task.rows.reduce((sum, row) => sum + row.agents, 0)} |`,
    ].join('\n'))
    if (t.kinds.length > 0) blocks.push(`${L.kinds}: ${kindsText(t.kinds, 2 * CARD_KINDS)}`)
    if (task.skills.length > 0) blocks.push(`${L.skills}: ${skillsText(task.skills)}`)
  }
  return blocks.join('\n\n')
}

/**
 * [SP_SESS_02_38] The card of a call's row: null without a record of that call (the host's row alone); else its
 * text, kept in `texts` by the call (ENDS_KEPT of them). Once every stage of the record has left the plan — a new
 * task — the kept text stands, and without one (a reload of the module) the line «the stage is no longer in the plan».
 */
export function summaryCard(s: SessionState, texts: Map<string, string>, call: string, now: Time, labels: Labels): string | null {
  const end = s.view.ends?.find(e => e.call === call)
  if (!end) return null
  const data = summaryOf(s, end, now, labels)
  if (data.stages.length > 0 ? data.stages.every(st => st.gone) : data.task === null) return texts.get(call) ?? labels.summary.gone
  const text = summaryText(data, labels)
  texts.delete(call)
  texts.set(call, text)
  if (texts.size > ENDS_KEPT) texts.delete(texts.keys().next().value!)
  return text
}
