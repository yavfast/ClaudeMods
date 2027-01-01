// [PL_MAIL_P2] The binding of the agent-mail mod. The skeleton registers no hook: the data modules (types, texts,
// project, store, lock, declaration, registry) come first, and the hooks bind them to `$` in plan phase 6.

import type { Register } from 'claude-code'

export const register: Register = () => undefined
