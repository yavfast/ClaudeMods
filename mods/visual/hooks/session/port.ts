// [PL_SESS_P1] The port of the session view part (SessionIO). This phase gives the session folder's files, the
// clock and the debug log, all through HostIO and the helpers of hooks/store.ts; the next phases add the
// rest (agents, the model, the prompt, the page server, the project's files). register.tsx binds it to `$`.

import type { Folder, HostIO } from '../store'

/** The host as the session view part uses it. */
export type SessionIO = {
  /** Files, commands, the clock (`now`) and the debug log (`debug`, rule ERR-01). */
  host: HostIO
  /** The session folder of this operation, or why there is none; taken once per operation (rule CONC-01). */
  folder(): Promise<Folder>
}
