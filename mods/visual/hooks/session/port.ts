// [PL_SESS_P1] [PL_SESS_P2] [PL_SESS_P3] The port of the session view part (SessionIO): the session folder's
// files, the clock and the debug log through HostIO and the helpers of hooks/store.ts; the host's agents and the
// page's connections (PL_SESS phase 2); the project root and a path's presence (phase 3); the next phases add the
// rest (the model, the prompt, the page server). register.tsx binds it to `$`.

import type { Folder, HostIO } from '../store'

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
}
