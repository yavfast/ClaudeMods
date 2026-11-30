// [SP_SESS_02_18] The page's events of the session view part (`sess.mode`, `sess.level`, `sess.request`), as the
// places hand them over (PlacesIO.session, bound in register.tsx): their form ([SP_VIS_01_13]: an unknown type, a
// field outside the table or a wrong value is skipped with a debug line) and their action on the session's chain.
// The page changes only the mode and the level ([SP_SESS_03_05]); requests are taken from PL_SESS phase 9 on.

import { firstLine } from '../store'
import type { Changed } from './measure'
import { setClients } from './narrator'
import type { NarratorPort, SessionIO } from './port'
import type { SessionMemory } from './state'
import type { Level, Mode } from './types'

/** [SP_SESS_01_19] The values a page may set. */
const MODES: ReadonlySet<string> = new Set<Mode>(['working', 'presentation'])
const LEVELS: ReadonlySet<string> = new Set<Level>(['presentation', 'choice', 'full'])
/** [SP_SESS_02_18] The fields of a request event besides `type` and `id`. */
const REQUEST_FIELDS: ReadonlySet<string> = new Set(['cid', 'kind', 'target', 'option', 'answers', 'text', 'script'])

/** [SP_SESS_02_18] What an event asks for, or why it is skipped. */
export type SessionEvent =
  | { kind: 'mode'; mode: Mode }
  | { kind: 'level'; level: Level }
  | { kind: 'request'; event: Record<string, unknown> }
  | { skip: string }

/** [SP_SESS_02_18] [SP_VIS_01_13] The form of an event: its type, its fields besides `type` and `id`, their values. */
export function sessionEventOf(event: Record<string, unknown>): SessionEvent {
  const fields = Object.keys(event).filter(k => k !== 'type' && k !== 'id').sort()
  switch (event.type) {
    case 'sess.mode':
      if (fields.join(',') !== 'mode' || !MODES.has(event.mode as string)) return { skip: 'sess.mode with a wrong field' }
      return { kind: 'mode', mode: event.mode as Mode }
    case 'sess.level':
      if (fields.join(',') !== 'level' || !LEVELS.has(event.level as string)) return { skip: 'sess.level with a wrong field' }
      return { kind: 'level', level: event.level as Level }
    case 'sess.request':
      if (fields.some(f => !REQUEST_FIELDS.has(f)) || typeof event.cid !== 'string') return { skip: 'sess.request with a wrong field' }
      return { kind: 'request', event }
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

/** [SP_SESS_02_18] The change of one view field: nothing when it already holds the value. */
function setField<K extends 'mode' | 'level'>(key: K, value: SessionMemory['state']['view'][K]): (s: SessionMemory['state']) => Changed {
  return s => {
    if (s.view[key] === value) return { view: false, measure: false }
    s.view[key] = value
    return { view: true, measure: false }
  }
}

/**
 * [SP_SESS_02_18] [SP_SESS_02_23] An event of the page: `sess.mode` → `view.mode` and a snapshot; `sess.level` →
 * `view.level` (what a lower level does to the queue comes with the requests, phase 9); `sess.request` — a debug
 * line until phase 9. A change is a step of the session's chain (the folder taken at the event, rule CONC-01).
 */
export async function sessionEvent(io: SessionIO, mem: SessionMemory, event: Record<string, unknown>): Promise<void> {
  const taken = sessionEventOf(event)
  if ('skip' in taken) {
    io.host.debug(`visual: page event skipped: ${taken.skip}`)
    return
  }
  switch (taken.kind) {
    case 'mode':
      return mem.react(io, setField('mode', taken.mode))
    case 'level':
      return mem.react(io, setField('level', taken.level))
    case 'request':
      io.host.debug(`visual: session view: page request skipped: requests are not taken yet (kind ${firstLine(String(taken.event.kind), 20)})`)
      return
  }
}
