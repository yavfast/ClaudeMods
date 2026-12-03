// [PL_SESS_P6] [SP_SESS_01_13] [SP_SESS_02_03] ViewData: the session data the layout's paths read and the
// session components draw, built from the state on each snapshot for the page's mode and language. The shape is
// the catalog's (`catalog.ts`, one source); the TypeScript types here follow it field by field. Offers and the
// page's requests from PL_SESS phase 9; dialogs join the offers in phase 10; a stage's `open` from phase 15.

import { paletteColor, THEME, type Theme } from '../draw/theme'
import { FOCUS_MARKS_DRAWN, MAIN, STAGE_SIGN, STAGE_TONE } from './constants'
import type { MapIndex } from './map'
import { duration, formatter, type FocusMarkView, type SessionDraw } from './expand'
import { fromEvents, mapStructure, mapView, type ObjectState } from './focus'
import { progressOf } from './keeper'
import type { Lang, Labels } from './labels'
import { LABELS } from './labels'
import { activeStage, topFolder, tokenSum } from './measure'
import { type OfferView, offerViews } from './offers'
import { type RequestView, requestViews } from './requests'
import {
  lastAttemptOf, MAP_VIEWS, runningStageOf, type AgentNode, type Attempt, type AttemptMetric, type Duration, type Mode, type Note,
  type HostState, type SessionState, type Stage, type Time,
} from './types'

/** [SP_SESS_01_13] The tone the mod derives (the values of `Node.tone`). */
export type ViewTone = 'normal' | 'active' | 'done' | 'muted' | 'error'

/** [SP_SESS_01_13] AttemptView. */
export type AttemptView = {
  n: number
  status: Attempt['status']
  reason: string | null
  startedAt: Time
  endedAt: Time | null
  time: Duration
  tokens: number
  tools: number
}

/** [SP_SESS_01_13] An item of a stage as the data shows it. */
export type ItemView = {
  text: string
  status: 'open' | 'closed'
  by: 'keeper' | 'tasklist' | 'agent'
  /** The colour of the agent of an `agent` item. */
  agent: string | null
  time: Duration | null
  tokens: number | null
}

/** [SP_SESS_01_13] NoteView. */
export type NoteView = {
  id: string
  stage: string | null
  stageTitle: string | null
  /** In presentation: the retelling when there is one. */
  text: string
  original: string
  by: 'keeper' | 'narrator'
  at: Time
  age: Duration
}

/** [SP_SESS_01_13] StageView. */
export type StageView = {
  id: string
  n: number
  /** [SP_SESS_01_13] The stage's revision: a new one with every change the keeper makes to the stage. */
  rev: number
  title: string
  goal: string | null
  status: Stage['status']
  tone: ViewTone
  sign: string
  attempt: number
  attempts: number
  reason: string | null
  /** [SP_SESS_02_26] The person unfolded the stage on the page (a stage of the current plan only). */
  open: boolean
  from: 'keeper' | 'narrator'
  earlierPlan: boolean
  time: Duration
  tokens: number
  tokensMain: number
  tokensSub: number
  tools: number
  attemptList: AttemptView[]
  items: ItemView[]
  notes: NoteView[]
}

/** [SP_SESS_01_13] AgentView. */
export type AgentView = {
  id: string
  parent: string | null
  depth: number
  type: string
  description: string
  status: AgentNode['status']
  tone: ViewTone
  color: string
  time: Duration
  tokens: number
  tools: number
  stage: string | null
}

/** [SP_SESS_01_13] ObjectView. */
export type ObjectView = {
  id: string
  rev: number
  name: string
  kind: string
  about: string | null
  state: ObjectState
  tone: ViewTone
  reads: number
  changes: number
  /** The colours of the agents that touched it. */
  agents: string[]
  /** [SP_SESS_02_16] The ids of the agents that touched it, in the order of `agents` (the object card). */
  agentIds: string[]
  /** [SP_SESS_02_16] The ids of the stages whose marks touched it (the object card). */
  stages: string[]
  more: number
  binding: string[]
  unmatched: boolean
}

/** [SP_SESS_01_13] ViewData. Offers and requests from PL_SESS phase 9; dialogs: phase 10. */
export type ViewData = {
  task: {
    title: string; goal: string | null; progress: number | null; elapsed: Duration; summary: string; source: 'keeper' | 'events' | 'planmode' | 'none'
    state: TaskState
    /** [SP_SESS_02_27] What the session waits for; only with `state = waiting`. */
    waitingFor: WaitingFor | null
  }
  stages: StageView[]
  current: StageView | null
  notes: NoteView[]
  agents: AgentView[]
  metrics: {
    time: Duration
    work: Duration
    person: Duration
    tokens: number
    tokensIn: number
    tokensOut: number
    cacheRead: number
    cacheWrite: number
    tools: number
    agents: number
    running: number
    perMinute: { at: Time; tokens: number; tools: number }[]
    toolKinds: { name: string; count: number }[]
  }
  /** [SP_SESS_02_27] `chat`: the attention band's line while the host waits on the person in the chat. */
  activity: { line: string; summary: string; waiting: boolean; chat: string | null; kind: 'work' | 'person' | 'gap' }
  map: {
    objects: ObjectView[]
    links: { from: string; to: string; kind: string; lit: boolean }[]
    outside: { path: string; reads: number; changes: number }[]
    fromEvents: boolean
  }
  offers: OfferView[]
  requests: RequestView[]
  view: { mode: Mode; level: SessionState['view']['level']; lang: Lang }
}

/** [SP_SESS_01_13] The tone of an agent by its status. */
const AGENT_TONE: Readonly<Record<AgentNode['status'], ViewTone>> = {
  running: 'active', waiting: 'normal', done: 'done', failed: 'error', stopped: 'muted',
}

/** [SP_SESS_01_13] The tone of an object by its state. */
const OBJECT_TONE: Readonly<Record<ObjectState, ViewTone>> = {
  hot: 'active', changed: 'done', read: 'normal', named: 'normal', idle: 'muted',
}

/** [SP_SESS_01_14] The colour of an agent: the series palette of the theme in turn (the project's, §02_21 of visual.draw.sp.md), `main` first (its colour index is 0). */
export function agentColor(node: AgentNode | undefined, theme: Theme = THEME): string {
  return paletteColor(theme, node?.color ?? 0)
}

/** [SP_SESS_01_13] The state of the task as the header's mark says it. */
export type TaskState = 'working' | 'waiting' | 'turn' | 'done' | 'idle'

/** [SP_SESS_01_13] [SP_SESS_02_27] What the session waits for: an open offer or dialog (`answer`), else the host's reason. */
export const WAITING_FOR = ['answer', 'permission', 'input', 'dialog', 'goal', 'sandbox', 'worker'] as const
export type WaitingFor = (typeof WAITING_FOR)[number]

/** [SP_SESS_02_27] The host's `waitingFor` → the field's value; an unknown one is `input`. */
const HOST_WAITING: Readonly<Record<string, WaitingFor>> = {
  'permission prompt': 'permission', 'input needed': 'input', 'dialog open': 'dialog', 'goal proposal': 'goal', 'sandbox request': 'sandbox', 'worker request': 'worker',
}

/** [SP_SESS_02_27] The field's value of the host's reason. */
export function hostWaitingFor(reason: string | null): WaitingFor {
  return (reason !== null && Object.hasOwn(HOST_WAITING, reason) ? HOST_WAITING[reason] : undefined) ?? 'input'
}

/** [SP_SESS_02_27] What the rule of `task.state` reads. */
export type StateInput = {
  /** An offer or a dialog is open. */
  open: boolean
  /** The host's state by its last `session.state`; null without one since the load. */
  host: HostState | null
  /** The kind of the current interval of the measurement. */
  kind: 'work' | 'person' | 'gap'
  stages: readonly { status: Stage['status']; earlierPlan: boolean }[]
  /** The main agent's finished turns. */
  mainTurns: number
}

/**
 * [SP_SESS_01_13] [SP_SESS_02_27] `task.state` by the first rule that holds: waiting — an open offer or dialog
 * (`answer`), or the host waits (its reason); working — the host is busy, or without the host's state the current
 * interval is work; done — the current plan has stages and each is done or skipped; turn — the main agent finished
 * a turn and the host is idle (without its state: the current interval is the person's); else idle.
 */
export function taskState(input: StateInput): { state: TaskState; waitingFor: WaitingFor | null } {
  const { open, host, kind } = input
  if (open) return { state: 'waiting', waitingFor: 'answer' }
  if (host?.status === 'waiting') return { state: 'waiting', waitingFor: hostWaitingFor(host.waitingFor) }
  if (host?.status === 'busy' || (host === null && kind === 'work')) return { state: 'working', waitingFor: null }
  const current = input.stages.filter(st => !st.earlierPlan)
  if (current.length > 0 && current.every(st => st.status === 'done' || st.status === 'skipped')) return { state: 'done', waitingFor: null }
  if (input.mainTurns >= 1 && (host?.status === 'idle' || (host === null && kind === 'person'))) return { state: 'turn', waitingFor: null }
  return { state: 'idle', waitingFor: null }
}

/** The time of an attempt: by the keeper's marks once it ended, else from its start to now. */
function attemptTime(a: Attempt, metric: AttemptMetric | undefined, now: Time): Duration {
  if (a.endedAt === null) return Math.max(0, now - a.startedAt)
  return metric && metric.time > 0 ? metric.time : Math.max(0, a.endedAt - a.startedAt)
}

/** Overlap of an interval with [since, now]. */
function overlap(from: Time, to: Time | null, since: Time, now: Time): Duration {
  return Math.max(0, Math.min(to ?? now, now) - Math.max(from, since))
}

/** The text of a note by the mode: in presentation the retelling when there is one. */
function noteText(n: Note, mode: Mode): string {
  return mode === 'presentation' && n.retold !== null ? n.retold : n.text
}

/**
 * [SP_SESS_01_13] [SP_SESS_02_03] [SP_SESS_02_14] ViewData of the state for a mode and a language at `now`.
 * `index` is the map index of the last read (null: no map, the folders «from events»).
 */
export function viewData(s: SessionState, index: MapIndex | null, mode: Mode, lang: Lang, now: Time, theme: Theme = THEME, host: HostState | null = null): ViewData {
  const labels = LABELS[lang]
  const { view, measure } = s
  const open = new Set(view.openStages ?? [])
  const nodes = new Map(measure.agents.map(a => [a.id, a]))
  const stageTitles = new Map((view.plan?.stages ?? []).map(st => [st.id, st.title]))
  const noteView = (n: Note): NoteView => ({
    id: n.id, stage: n.stageId, stageTitle: n.stageId === null ? null : stageTitles.get(n.stageId) ?? null,
    text: noteText(n, mode), original: n.text, by: n.by, at: n.at, age: Math.max(0, now - n.at),
  })
  const notes = view.notes.map(noteView)

  const stageView = (st: Stage): StageView => {
    const metrics = measure.stages[st.id] ?? []
    const last = lastAttemptOf(st)
    const attemptList = st.attempts.map((a): AttemptView => {
      const m = metrics.find(x => x.n === a.n)
      return {
        n: a.n, status: a.status, reason: a.reason,
        startedAt: a.startedAt, endedAt: a.endedAt, time: attemptTime(a, m, now),
        tokens: m ? tokenSum(m.mainUsage) + tokenSum(m.subUsage) : 0, tools: m?.tools ?? 0,
      }
    })
    let tokensMain = 0
    let tokensSub = 0
    let tools = 0
    for (const a of st.attempts) {
      const m = metrics.find(x => x.n === a.n)
      if (!m) continue
      tokensMain += tokenSum(m.mainUsage)
      tokensSub += tokenSum(m.subUsage)
      tools += m.tools
    }
    return {
      id: st.id, n: st.n, rev: st.rev, title: st.title, goal: st.goal, status: st.status, tone: STAGE_TONE[st.status],
      sign: STAGE_SIGN[st.status], attempt: last?.n ?? 0, attempts: st.attempts.length, reason: last?.reason ?? null,
      open: !st.earlierPlan && open.has(st.id), from: st.by, earlierPlan: st.earlierPlan,
      time: attemptList.reduce((sum, a) => sum + a.time, 0), tokens: tokensMain + tokensSub, tokensMain, tokensSub, tools,
      attemptList,
      items: st.items.map((it): ItemView => {
        const node = it.by === 'agent' && it.key !== null ? nodes.get(it.key) : undefined
        return {
          text: it.text, status: it.status, by: it.by, agent: node ? agentColor(node, theme) : null,
          time: node ? node.time : null, tokens: node ? tokenSum(node.usage) : null,
        }
      }),
      notes: notes.filter(n => n.stage === st.id),
    }
  }
  const stages = (view.plan?.stages ?? []).map(stageView)
  const running = runningStageOf(view.plan)
  const current = running ? stages.find(st => st.id === running.id && !st.earlierPlan) ?? null : null

  const agents = agentViews(measure.agents, now, theme)
  const since = view.task?.startedAt ?? measure.startedAt ?? now
  let work = 0
  let person = 0
  for (const i of measure.activity) {
    if (i.kind === 'work') work += overlap(i.from, i.to, since, now)
    else if (i.kind === 'person') person += overlap(i.from, i.to, since, now)
  }
  const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
  const kinds = new Map<string, number>()
  let tools = 0
  for (const a of measure.agents) {
    tokens.input += a.usage.input
    tokens.output += a.usage.output
    tokens.cacheRead += a.usage.cacheRead
    tokens.cacheWrite += a.usage.cacheWrite
    tools += a.tools
    for (const [name, count] of Object.entries(a.toolKinds)) kinds.set(name, (kinds.get(name) ?? 0) + count)
  }
  const subagents = measure.agents.filter(a => a.id !== MAIN)
  const lastInterval = measure.activity[measure.activity.length - 1]
  const kind = lastInterval?.kind ?? 'person'
  const asked = view.offers.some(o => o.status === 'open') || view.dialogs.some(d => d.status === 'open')
  const mainTurns = measure.agents.find(a => a.id === MAIN)?.turns ?? 0
  const state = taskState({ open: asked, host, kind, stages, mainTurns })
  // [SP_SESS_02_27] The band's line of the host's wait in the chat: not while an offer or a dialog shows its own.
  const chat = !asked && state.waitingFor !== null ? labels.line.chat(labels.waitingFor[state.waitingFor]) : null
  const activity = {
    line: activityLine(s, mode, labels, asked, chat, state.state === 'turn'),
    summary: timeSummary(kind, lastInterval ? overlap(lastInterval.from, lastInterval.to, lastInterval.from, now) : 0, work, labels),
    waiting: state.state === 'waiting',
    chat,
    kind,
  }
  const map = mapView(s, index, mode, now)
  const elapsed = Math.max(0, now - since)
  return {
    task: {
      title: view.task?.title ?? labels.noTask, goal: view.task?.goal ?? null, progress: progressOf(view.plan), elapsed,
      summary: activity.summary, source: view.plan?.source ?? 'none', state: state.state, waitingFor: state.waitingFor,
    },
    stages,
    current,
    notes,
    agents,
    metrics: {
      time: elapsed, work, person, tokens: tokenSum(tokens), tokensIn: tokens.input, tokensOut: tokens.output,
      cacheRead: tokens.cacheRead, cacheWrite: tokens.cacheWrite, tools, agents: subagents.length,
      running: subagents.filter(a => a.status === 'running').length,
      perMinute: measure.minutes.map(m => ({ at: m.at, tokens: m.tokens, tools: m.tools })),
      toolKinds: [...kinds].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1)),
    },
    activity,
    map: {
      objects: map.objects.map(o => ({
        id: o.id, rev: o.rev, name: o.name, kind: o.kind, about: o.about, state: o.state, tone: OBJECT_TONE[o.state],
        reads: o.reads, changes: o.changes, agents: o.agents.map(id => agentColor(nodes.get(id), theme)), agentIds: [...o.agents], stages: o.stages, more: o.more,
        binding: o.binding, unmatched: o.unmatched,
      })),
      links: map.links.map(l => ({ ...l })),
      outside: map.outside,
      fromEvents: map.fromEvents,
    },
    offers: offerViews(view),
    requests: requestViews(s.requests, labels),
    view: { mode, level: view.level, lang },
  }
}

/** [SP_SESS_01_13] The agents in tree order: depth first from the roots, children by start; an orphan is a root. */
function agentViews(list: readonly AgentNode[], now: Time, theme: Theme): AgentView[] {
  const ids = new Set(list.map(a => a.id))
  const children = new Map<string | null, AgentNode[]>()
  for (const a of list) {
    const parent = a.parent !== null && ids.has(a.parent) && a.parent !== a.id ? a.parent : null
    const kids = children.get(parent) ?? []
    kids.push(a)
    children.set(parent, kids)
  }
  for (const kids of children.values()) kids.sort((a, b) => (a.id === MAIN ? -1 : b.id === MAIN ? 1 : a.startedAt - b.startedAt || (a.id < b.id ? -1 : 1)))
  const out: AgentView[] = []
  const seen = new Set<string>()
  const visit = (a: AgentNode, depth: number, parent: string | null): void => {
    if (seen.has(a.id)) return
    seen.add(a.id)
    out.push({
      id: a.id, parent, depth, type: a.type, description: a.description, status: a.status, tone: AGENT_TONE[a.status],
      color: agentColor(a, theme), time: a.time + (a.status === 'running' && typeof a.turnAt === 'number' ? Math.max(0, now - a.turnAt) : 0),
      tokens: tokenSum(a.usage), tools: a.tools, stage: a.stageId,
    })
    for (const kid of children.get(a.id) ?? []) visit(kid, depth + 1, a.id)
  }
  for (const root of children.get(null) ?? []) visit(root, 0, null)
  // A cycle of parents has no root: its nodes follow as roots, in list order.
  for (const a of list) visit(a, 0, null)
  return out
}

/**
 * [SP_SESS_02_03] [SP_SESS_02_27] «Рядок «зараз»»: who works (the main agent with the last note of the running stage,
 * or «main is working»), how many subagents run, whether someone waits for the person (an open offer or dialog, else
 * the host's wait in the chat); nobody of these — «your turn» after a finished main turn, else «nobody is working».
 */
function activityLine(s: SessionState, mode: Mode, labels: Labels, waiting: boolean, chat: string | null, turn: boolean): string {
  const parts: string[] = []
  const main = s.measure.agents.find(a => a.id === MAIN)
  if (main?.status === 'running') {
    const stage = runningStageOf(s.view.plan)
    const note = stage ? [...s.view.notes].reverse().find(n => n.stageId === stage.id) : undefined
    parts.push(note ? `${labels.line.main}: ${noteText(note, mode)}` : labels.line.mainWorks)
  }
  const subs = s.measure.agents.filter(a => a.id !== MAIN && a.status === 'running').length
  if (subs > 0) parts.push(labels.line.subagents(subs))
  if (waiting) parts.push(labels.line.waiting)
  else if (chat !== null) parts.push(chat)
  return parts.length > 0 ? parts.join(' · ') : turn ? labels.line.turn : labels.line.idle
}

/** [SP_SESS_02_03] «Словесний підсумок часу»: the kind of the current interval with its length › the work since the task's start. */
function timeSummary(kind: 'work' | 'person' | 'gap', current: Duration, work: Duration, labels: Labels): string {
  return `${labels.now[kind]} ${duration(current, labels)} › ${labels.workSum} ${duration(work, labels)}`
}

/**
 * [SP_SESS_01_14] The objects with marks of the running stage's current attempt (`ObjectMap(scope: stage)`): map
 * objects by id; with no map, the folders «from events» by their top-level folder. Empty with no running stage.
 */
export function stageObjects(s: SessionState, index: MapIndex | null): Set<string> {
  const out = new Set<string>()
  const active = activeStage(s.view)
  const stage = runningStageOf(s.view.plan)
  const attempt = stage ? lastAttemptOf(stage) : undefined
  if (!active || !attempt) return out
  const events = fromEvents(index)
  for (const mark of s.measure.recent) {
    if (mark.stageId !== active.id || mark.at < attempt.startedAt) continue
    if (mark.objectId !== null) out.add(mark.objectId)
    else if (events && mark.path !== null) out.add(topFolder(mark.path))
  }
  return out
}

/**
 * [SP_SESS_01_14] The newest FOCUS_MARKS_DRAWN focus marks for `Timeline(kind: focus)`: the object's name (the path
 * outside the map, the folder «from events»), the kind and the agent's colour.
 */
export function focusMarks(s: SessionState, index: MapIndex | null, theme: Theme = THEME): FocusMarkView[] {
  const nodes = new Map(s.measure.agents.map(a => [a.id, a]))
  const events = fromEvents(index)
  return s.measure.recent.slice(-FOCUS_MARKS_DRAWN).map(m => {
    const named = m.objectId !== null ? index?.objects.get(m.objectId)?.object.name ?? m.objectId : null
    const label = named ?? (m.path === null ? '' : events ? s.view.narration.groups[topFolder(m.path)] ?? topFolder(m.path) : m.path)
    return { at: m.at, label, kind: m.kind, color: agentColor(nodes.get(m.agent), theme) }
  })
}

/**
 * [SP_SESS_02_12] What the session components of a snapshot draw from: ViewData for the mode and the language, its
 * labels and formatter, and the views the catalog does not carry (the map's structure and chosen view among them). `section` is set per section by RenderSection.
 */
export function sessionDraw(s: SessionState, index: MapIndex | null, mode: Mode, lang: Lang, now: Time, theme: Theme = THEME, host: HostState | null = null): SessionDraw {
  const labels = LABELS[lang]
  return {
    data: viewData(s, index, mode, lang, now, theme, host), labels, format: formatter(labels), section: '', now, theme,
    stageObjects: stageObjects(s, index), marks: focusMarks(s, index, theme),
    mapStructure: mapStructure(index), mapView: s.view.mapView ?? MAP_VIEWS[0],
    activity: s.measure.activity.map(i => ({ kind: i.kind, from: i.from, to: i.to })),
  }
}
