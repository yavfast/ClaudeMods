// [PL_NEXT_P2] The binding of the next-steps mod. Phase 2 only seats the module; the hooks of SP_NEXT §02 and the
// ports over `$` come with phase 5 (PL_NEXT_P5). Every decision lives in a pure module with tests (STRUCT-02).

import type { Register } from 'claude-code'

export const register: Register = on => {
  // [SP_NEXT_02_01] the tool `plan` is registered in phase 5; until then the mod passes every event unchanged
  on('session.start', async ($, e, next) => next(e))
}
