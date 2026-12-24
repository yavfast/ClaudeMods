// [PL_LIM_P2] The binding of the usage-limits mod. The hooks of SP_LIM §02_01 come with phase 4 of PL_LIM.

import type { Register } from 'claude-code'

export const register: Register = on => {
  on('session.start', ($, e, next) => next(e))
}
