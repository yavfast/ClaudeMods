// [PL_SESS_P1] [PL_SESS_P2] [PL_SESS_P3] [PL_SESS_P4] [PL_SESS_P7] [PL_SESS_P9] The ports of the session view part: SessionIO — the
// session folder's files, the clock and the debug log through HostIO and the helpers of hooks/store.ts; the host's
// agents and the page's connections (PL_SESS phase 2); the project root and a path's presence (phase 3); a file's
// time, the page server's state, the strip's redraw and a deferred action (phase 7).
// NarratorPort — the narrator's model and timer (phase 4). DeliveryPort — the prompt of page requests and its timer
// (phase 9). register.tsx binds them to `$`.

import type { Theme } from '../draw/theme'
import type { Folder, HostIO } from '../store'

/** [SP_SESS_01_16] The page server's status as the places part runs it (`none`: no server of this module). */
export type PageStatus = 'none' | 'starting' | 'running' | 'failed' | 'stopped'

/** The host as the session view part uses it. */
export type SessionIO = {
  /** Files, commands, the clock (`now`) and the debug log (`debug`, rule ERR-01). */
  host: HostIO
  /** The session folder of this operation, or why there is none; taken once per operation (rule CONC-01). */
  folder(): Promise<Folder>
  /** [SP_SESS_02_03] [SP_SESS_DEC_05] The host's agents (`$.agent.list()`): their ids and statuses. */
  agents(): Promise<readonly { id: string; status: string }[]>
  /** [SP_SESS_01_08] Open connections of the page (the module's counter; 0 until PL_SESS phase 8 feeds it). */
  clients(): number
  /** [SP_SESS_01_02] The project root (`$.session.root()`, rule STRUCT-03); undefined when the host gives none. */
  root(): Promise<string | undefined>
  /** [SP_SESS_02_14] Whether a path is there (`$.fs.exists`): a `Write` before the call creates or changes. */
  exists(path: string): Promise<boolean>
  /** [SP_SESS_02_07] The time a file was last changed (`$.fs.stat`), ms; null when it is not there. */
  mtime(path: string): Promise<number | null>
  /** [SP_SESS_02_12] The page server of this module: its status, its session folder and its address while it runs. */
  page(): { status: PageStatus; dir: string | null; address: string | null }
  /** [SP_SESS_02_15] Draws the strip again (`$.ui.invalidate('ui.render')`). */
  redraw(): void
  /** [SP_SESS_02_12] A deferred action (`$.clock.after`): bind it to `$` of `session.start` (plugin-hooks 121). */
  after(ms: number, fn: () => void): void
  /**
   * [SP_VIS_02_21] The project theme, read by its stamp through the module's ThemeMemory (never rejects); absent: THEME
   * (the tests' ports).
   */
  theme?(): Promise<Theme>
}

/**
 * [SP_SESS_02_20] The delivery's port, bound to `$` of `session.start` (plugin-hooks 121): the prompt of page requests
 * and its timer outlive the hook or the page event that asked for them.
 */
export type DeliveryPort = {
  /** The clock and the debug log. */
  host: HostIO
  /** `$.prompt.submit` of the frames; a refusal is `drop` with the host's reason. */
  submit(text: string): Promise<{ drop?: string }>
  /** A deferred action (`$.clock.after`). */
  after(ms: number, fn: () => void): void
}

/**
 * [SP_SESS_02_04] The narrator's port, bound to `$` of `session.start` (plugin-hooks 121): a call and its timer
 * outlive the hook that asked for them.
 */
export type NarratorPort = {
  /** Files, the clock and the debug log for the narrator's change. */
  host: HostIO
  /** One completion of sonnet outside the conversation (`$.model.complete`); never rejects: a failure is `failed`. */
  complete(prompt: string, timeoutMs: number, maxTokens: number): Promise<{ text: string } | { failed: string }>
  /** A deferred action (`$.clock.after`). */
  after(ms: number, fn: () => void): void
}
