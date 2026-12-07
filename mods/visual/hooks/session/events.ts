// [SP_SESS_02_18] The page's events of the session view part (`sess.mode`, `sess.mapview`, `sess.stageopen`,
// `sess.agentopen`, `sess.level`, `sess.request`, `sess.width`), as the places hand them over (PlacesIO.session, bound in register.tsx): their form ([SP_VIS_01_13]: an unknown type, a
// field outside the table or a wrong value is skipped with a debug line) and their action on the session's chain.
// The page changes only the mode, the map view, the unfolded stages and agents, the level and its size, and makes requests ([SP_SESS_03_05]; session/requests.ts).

import { firstLine } from '../store'
import { AGENT_ID_MAX, CID_MAX, MAIN } from './constants'
import type { Changed } from './measure'
import { setClients } from './narrator'
import type { NarratorPort, SessionIO } from './port'
import { acceptRequest, REQUEST_KINDS, type RequestEvent, setLevel } from './requests'
import type { SessionMemory } from './state'
import { isStageId } from './text'
import {
  type AgentId, isPageSize, type Level, LEVELS as LEVEL_LIST, MAP_VIEWS, type MapViewKind, type Mode, MODES as MODE_LIST, type PageSize, type StageId,
} from './types'

/** [SP_SESS_01_19] The values a page may set. */
const MODES: ReadonlySet<string> = new Set<string>(MODE_LIST)
const LEVELS: ReadonlySet<string> = new Set<string>(LEVEL_LIST)
const VIEWS: ReadonlySet<string> = new Set<string>(MAP_VIEWS)
/** [SP_SESS_02_18] The fields of a request event besides `type` and `id`. */
const REQUEST_FIELDS: ReadonlySet<string> = new Set(['cid', 'kind', 'target', 'option', 'answers', 'text', 'script'])

/** [SP_SESS_02_18] What an event asks for, or why it is skipped. */
export type SessionEvent =
  | { kind: 'mode'; mode: Mode }
  | { kind: 'mapview'; view: MapViewKind }
  | { kind: 'stageopen'; stage: StageId; open: boolean }
  | { kind: 'agentopen'; agent: AgentId; open: boolean }
  | { kind: 'level'; level: Level }
  | { kind: 'width'; size: PageSize }
  | { kind: 'request'; event: RequestEvent }
  | { skip: string }

/** [SP_SESS_02_18] [SP_VIS_01_13] The form of an event: its type, its fields besides `type` and `id`, their values. */
export function sessionEventOf(event: Record<string, unknown>): SessionEvent {
  const fields = Object.keys(event).filter(k => k !== 'type' && k !== 'id').sort()
  switch (event.type) {
    case 'sess.mode':
      if (fields.join(',') !== 'mode' || !MODES.has(event.mode as string)) return { skip: 'sess.mode with a wrong field' }
      return { kind: 'mode', mode: event.mode as Mode }
    case 'sess.mapview':
      if (fields.join(',') !== 'view' || !VIEWS.has(event.view as string)) return { skip: 'sess.mapview with a wrong field' }
      return { kind: 'mapview', view: event.view as MapViewKind }
    case 'sess.stageopen': {
      const { stage, open } = event
      if (fields.join(',') !== 'open,stage' || typeof stage !== 'string' || !isStageId(stage) || typeof open !== 'boolean') return { skip: 'sess.stageopen with a wrong field' }
      return { kind: 'stageopen', stage, open }
    }
    case 'sess.agentopen': {
      const { agent, open } = event
      if (fields.join(',') !== 'agent,open' || typeof agent !== 'string' || agent === '' || agent.length > AGENT_ID_MAX || typeof open !== 'boolean') {
        return { skip: 'sess.agentopen with a wrong field' }
      }
      return { kind: 'agentopen', agent, open }
    }
    case 'sess.level':
      if (fields.join(',') !== 'level' || !LEVELS.has(event.level as string)) return { skip: 'sess.level with a wrong field' }
      return { kind: 'level', level: event.level as Level }
    case 'sess.width': {
      // [SP_SESS_DEC_41] The page's size: the width of its rows (CSS px) and the px in 1 rem, kept to two decimals.
      if (fields.join(',') !== 'rem,width' || !isPageSize(event.width, event.rem)) return { skip: 'sess.width with a wrong field' }
      return { kind: 'width', size: { width: event.width as number, rem: Math.round((event.rem as number) * 100) / 100 } }
    }
    case 'sess.request': {
      if (fields.some(f => !REQUEST_FIELDS.has(f))) return { skip: 'sess.request with a wrong field' }
      const cid = event.cid
      if (typeof cid !== 'string' || cid === '' || cid.length > CID_MAX) return { skip: 'sess.request with a wrong cid' }
      if (!REQUEST_KINDS.has(event.kind as string)) return { skip: 'sess.request with a wrong kind' }
      const script = event.script
      if (script !== undefined && (typeof script !== 'string' || script === '' || script.length > CID_MAX)) return { skip: 'sess.request with a wrong script' }
      return { kind: 'request', event: event as RequestEvent }
    }
    default:
      return { skip: `type ${firstLine(String(event.type), 40)} is not taken by the page` }
  }
}

/**
 * [SP_SESS_02_16] [SP_SESS_01_08] The page server's count of open event streams (`CLIENTS <n>`, 0 when it ends): the
 * part's count, the narrator's check point on the first connection, and a new strip and snapshot.
 */
export function pageClients(port: NarratorPort, mem: SessionMemory, count: number): void {
  setClients(port, mem, count)
  mem.markDue()
}

/** [SP_SESS_02_18] The change of the page's mode: nothing when it already holds the value. */
function setMode(mode: Mode): (s: SessionMemory['state']) => Changed {
  return s => {
    if (s.view.mode === mode) return { view: false, measure: false }
    s.view.mode = mode
    return { view: true, measure: false }
  }
}

/** [SP_SESS_02_24] The change of the map view: nothing when it already holds the value (absent reads as the default). */
function setMapView(view: MapViewKind): (s: SessionMemory['state']) => Changed {
  return s => {
    if ((s.view.mapView ?? MAP_VIEWS[0]) === view) return { view: false, measure: false }
    s.view.mapView = view
    return { view: true, measure: false }
  }
}

/** [SP_SESS_DEC_41] The change of the page's size: nothing when it already holds the same pair. */
export function setPageSize(size: PageSize): (s: SessionMemory['state']) => Changed {
  return s => {
    const was = s.view.pageSize
    if (was !== undefined && was.width === size.width && was.rem === size.rem) return { view: false, measure: false }
    s.view.pageSize = { width: size.width, rem: size.rem }
    return { view: true, measure: false }
  }
}

/**
 * [SP_SESS_02_26] The change of the unfolded stages: nothing for a stage outside the current plan; else the list is the
 * unfolded stages still in the plan, in the plan's order, with this one or without it; nothing when it stays the same.
 */
function setStageOpen(stage: StageId, open: boolean): (s: SessionMemory['state']) => Changed {
  return s => {
    const ids = (s.view.plan?.stages ?? []).filter(st => !st.earlierPlan).map(st => st.id)
    if (!ids.includes(stage)) return { view: false, measure: false }
    const was = s.view.openStages ?? []
    const next = ids.filter(id => (id === stage ? open : was.includes(id)))
    if (next.length === was.length && next.every((id, i) => id === was[i])) return { view: false, measure: false }
    s.view.openStages = next
    return { view: true, measure: false }
  }
}

/**
 * [SP_SESS_02_32] The change of the unfolded agents: nothing for an agent outside the measurement's nodes (or `main`);
 * else the list is the unfolded agents still measured, with this one or without it; nothing when it stays the same.
 */
export function setAgentOpen(agent: AgentId, open: boolean): (s: SessionMemory['state']) => Changed {
  return s => {
    const ids = new Set(s.measure.agents.filter(a => a.id !== MAIN).map(a => a.id))
    if (!ids.has(agent)) return { view: false, measure: false }
    const was = s.view.openAgents ?? []
    const kept = was.filter(id => ids.has(id) && id !== agent)
    const next = open ? [...kept, agent] : kept
    if (next.length === was.length && next.every((id, i) => id === was[i])) return { view: false, measure: false }
    s.view.openAgents = next
    return { view: true, measure: false }
  }
}

/**
 * [SP_SESS_02_18] [SP_SESS_02_23] An event of the page: `sess.mode` → `view.mode` and a snapshot; `sess.mapview` →
 * `view.mapView` and a snapshot ([SP_SESS_02_24]); `sess.stageopen` → `view.openStages` and a snapshot
 * ([SP_SESS_02_26]); `sess.agentopen` → `view.openAgents` and a snapshot ([SP_SESS_02_32]); `sess.level` →
 * `view.level`, a lower one rejecting the held requests it no longer allows; `sess.width` → `view.pageSize` and a
 * snapshot ([SP_SESS_DEC_41]); `sess.request` → the check of the
 * request ([SP_SESS_02_19]). A change is a step of the session's chain (the folder taken at the event, rule CONC-01).
 * It resolves true when the event's change ran (a refused request ran too: it is in the log).
 */
export async function sessionEvent(io: SessionIO, mem: SessionMemory, event: Record<string, unknown>): Promise<boolean> {
  const taken = sessionEventOf(event)
  if ('skip' in taken) {
    io.host.debug(`visual: page event skipped: ${taken.skip}`)
    return false
  }
  switch (taken.kind) {
    case 'mode':
      return mem.react(io, setMode(taken.mode))
    case 'mapview':
      return mem.react(io, setMapView(taken.view))
    case 'stageopen':
      return mem.react(io, setStageOpen(taken.stage, taken.open))
    case 'agentopen':
      return mem.react(io, setAgentOpen(taken.agent, taken.open))
    case 'level': {
      const level = taken.level
      return mem.react(io, s => setLevel(s, level))
    }
    case 'width':
      return mem.react(io, setPageSize(taken.size))
    case 'request':
      return acceptRequest(io, mem, taken.event)
  }
}
