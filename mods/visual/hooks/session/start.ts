// [PL_SESS_P16] [SP_SESS_02_27] [SP_SESS_02_28] [SP_SESS_02_15] The part's side of the chat around the page: the
// host's session state in the module's memory, the sign of a surface and the part's own start of the page once per
// session folder, how the address goes to the chat (the mod's row in the terminal, a log line elsewhere; the row
// itself is the places', places/command.tsx), and the strip closed for the session. Pure: register.tsx binds the
// hooks and the ports (rule STRUCT-02).

import type { Folder } from '../store'
import type { Changed } from './measure'
import type { HostState, SessionState, Time } from './types'

/** [SP_SESS_02_28] How the address goes to the chat: the terminal draws the mod's row (`Open`, `Copy`); elsewhere a log line. */
export function announceWay(surface: string | null): 'row' | 'log' {
  return surface === 'terminal' ? 'row' : 'log'
}

/** [SP_SESS_02_27] The host's state from a `session.state` event, at `now`. */
export function hostStateOf(e: { status: HostState['status']; waitingFor?: string }, now: Time): HostState {
  return { status: e.status, waitingFor: e.status === 'waiting' ? e.waitingFor ?? null : null, at: now }
}

/**
 * [SP_SESS_02_27] [SP_SESS_DEC_32] The host's state at the module's load, from `$.session.info().state` (the host's
 * own record, hooked or not): a load in `idle` raises no `session.state`. An event that came first wins; absent, the
 * measurement stays the source.
 */
export function loadedHostState(current: HostState | null, state: { status: HostState['status']; waitingFor?: string } | undefined, now: Time): HostState | null {
  return current ?? (state === undefined ? null : hostStateOf(state, now))
}

/** [SP_SESS_02_28] What the part's own start reads and writes in the module's memory. */
export type AutoStartMemory = {
  /** The first surface the part saw; null without one. */
  surface: string | null
  /** The session folder the part already started the page for by itself. */
  autoStarted: string | null
  /** The loaded session's folder (a cheap gate: no folder read while it is the started one). */
  dir: string | null
  /** A start in progress in this module instance. */
  autoRunning: boolean
}

/** [SP_SESS_02_28] The ports of the part's own start: the session folder, the start of the page and the debug line. */
export type AutoStartPort = {
  folder(): Promise<Folder>
  /** The places' start (`autoStartPage`) of the page of the folder `dir` (rule CONC-01): what it did, for the debug line. */
  start(dir: string): Promise<string>
  debug(text: string): void
}

/**
 * [SP_SESS_02_28] A sign of a surface (`session.start` with one, `AbovePrompt` with `e.surface`): the first surface is
 * kept; once per session folder the page starts by itself (the places skip a page the person stopped or one that
 * runs). A session without a sign starts nothing. Never rejects: a failure is one debug line (rule ERR-01).
 */
export async function surfaceSign(mem: AutoStartMemory, surface: string | null | undefined, port: AutoStartPort): Promise<void> {
  if (typeof surface === 'string' && surface !== '' && mem.surface === null) mem.surface = surface
  if (mem.surface === null || mem.autoRunning) return
  if (mem.autoStarted !== null && mem.autoStarted === mem.dir) return
  mem.autoRunning = true
  try {
    const folder = await port.folder()
    if (!('dir' in folder) || folder.dir === mem.autoStarted) return
    mem.autoStarted = folder.dir
    port.debug(`visual: session page start by itself: ${await port.start(folder.dir)}`)
  } catch (err) {
    port.debug(`visual: session page start by itself failed: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    mem.autoRunning = false
  }
}

/** [SP_SESS_01_06] [SP_SESS_02_15] The change of `view.stripClosed`: nothing when it already holds the value (absent reads as false). */
export function setStripClosed(closed: boolean): (s: SessionState) => Changed {
  return s => {
    if ((s.view.stripClosed ?? false) === closed) return { view: false, measure: false }
    s.view.stripClosed = closed
    return { view: true, measure: false }
  }
}
