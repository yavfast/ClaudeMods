// [SP_NVAL_01_08] [SP_NVAL_01_09] Texts, constants, error codes and the closed list of fields the mod
// does not expand: the one home of every literal the model, the host or a person matches on (STRUCT-01).
// Texts are in English, like the texts of the other mods of the project ([SP_NVAL_DEC_07]).

// ---- [SP_NVAL_01_05] [SP_NVAL_01_09] the marker and the grammar's literals

export const MARK = '※' // U+203B REFERENCE MARK
export const ARROW = '→' // U+2192: ※→name is a capture mark
export const SPACE_SEP = '::'
export const MOD_SEP = '@'
export const FALLBACK_OPEN = '«'
export const FALLBACK_CLOSE = '»'

export const SPACES = ['SESSION', 'PROJECT', 'GLOBAL', 'RUNTIME'] as const
export type Space = (typeof SPACES)[number]
export const SPACE_SET: ReadonlySet<string> = new Set(SPACES)

export const BUILTINS = ['project_root', 'session_id', 'agent_id', 'date'] as const
export type Builtin = (typeof BUILTINS)[number]
export const BUILTIN_SET: ReadonlySet<string> = new Set(BUILTINS)

export const MOD_SH = 'sh' // after a reference: one shell-quoted argument
export const MOD_SHOW = 'show' // after a capture mark: the value stays readable
export const MOD_OVERWRITE = 'overwrite' // after a capture mark: replace a value another writer owns
export const MODIFIERS = [MOD_SH] as const
export type Modifier = (typeof MODIFIERS)[number]
export const CAPTURE_MODIFIERS = [MOD_SHOW, MOD_OVERWRITE] as const
export type CaptureModifier = (typeof CAPTURE_MODIFIERS)[number]

// ---- [SP_NVAL_01_09] constants

export const NAME_MAX = 64
export const DEPTH_MAX = 4
export const EXPAND_REFS_MAX = 10_000 // [SP_NVAL_DEC_10]
export const EXPAND_CHARS_MAX = 4_194_304 // [SP_NVAL_DEC_10]
export const HIDDEN_MIN = 8
export const VALUE_MAX = 1_048_576
export const VALUES_MAX = 1000
export const LIST_MAX = 100
export const COMMAND_ARGS_MAX = 64
export const RETIRED_MAX = 1000
export const RETIRED_CHARS_MAX = 16_777_216
export const FILE_MAX = 4_194_304
export const READ_MAX = 8000
export const SEARCH_MAX = 50
export const PREVIEW_MAX = 60
export const SPAWN_NAMES_MAX = 30
export const SOURCE_TIMEOUT_MS = 10_000
export const LOCK_WAIT_MS = 3000
export const LOCK_STALE_MS = 10_000
export const SESSION_KEEP_DAYS = 30
export const KEY_MAX = 120
export const TOOL_NAME = 'values'

// ---- [SP_NVAL_01_10] error codes ([SP_NVAL_02_01]–[SP_NVAL_02_08])

export const ERROR_CODES = [
  'NV_BAD_NAME',
  'NV_BAD_OP',
  'NV_CAPTURE_BUSY',
  'NV_CAPTURE_TWICE',
  'NV_CYCLE',
  'NV_DEPTH',
  'NV_FOREIGN',
  'NV_HIDDEN_READ',
  'NV_HIDDEN_SHORT',
  'NV_LOCKED',
  'NV_LOOSEN',
  'NV_NOT_FOUND',
  'NV_READONLY',
  'NV_RESERVED',
  'NV_SOURCE_FAILED',
  'NV_SPACE_FULL',
  'NV_SPACE_UNREADABLE',
  'NV_TOO_BIG',
  'NV_UNKNOWN_NAME',
] as const
export type NvCode = (typeof ERROR_CODES)[number]

// [SP_NVAL_01_10] [SP_NVAL_DEC_10] the reason of NV_TOO_BIG when Expand runs past its work limit
export const EXPANSION_OVER_LIMIT = 'expansion over limit'

// ---- [SP_NVAL_02_03] the closed list of fields the mod does not expand
// The whole input of the mod's own tool `values` (its full host name comes from the binding), plus these
// top-level fields: the subagent launch tool's `prompt` and `description`, and Bash's `description`.

export const UNEXPANDED_FIELDS: Readonly<Record<string, readonly string[]>> = {
  Agent: ['prompt', 'description'],
  Bash: ['description'],
}

// ---- [SP_NVAL_01_08] texts the model and the host read

export const TOOL_DESCRIPTION = "Named values: short names for paths, results and secrets, kept outside your context. Write ※name in any string field of any tool call (yours or a subagent's) and the named-values mod replaces it with the value before the tool runs; your own text keeps the reference. Forms: ※name (looks in SESSION, then PROJECT, then GLOBAL) · ※SPACE::name (SESSION, PROJECT, GLOBAL; RUNTIME holds project_root, session_id, agent_id, date) · ※name@sh (one shell-quoted argument) · ※name«text» (text used when the name does not exist) · ※※ (a literal ※). Names: ASCII letters, digits, _ (not starting with a digit). Capture: put ※→name anywhere in a call's input; the call runs as usual and its result becomes SESSION value name instead of reaching you (hidden by default; ※→name@show keeps it readable; add @overwrite to replace a value another agent or the person wrote); you get a card with its size. Hidden values are never shown: results and errors show ※SPACE::name in their place. Masking misses transformed or derived text (base64, parts, a token a secret produced) and covers only values of at least 8 characters. Old content of a deleted or replaced hidden value stays masked only while the mod stays loaded, within a bounded memory. Ops: list (names, flags, previews; narrow a long list with prefix), read (a visible value: whole, lines or search), write, delete, share (copy or move to PROJECT or GLOBAL). Agents may make a value hidden or read-only, never the reverse. An unknown name refuses the call before it runs."

// `tool` in the texts below is the full host name of `values` (STRUCT-08): the agent reads them where no
// call of the tool stands before them.

export const refusal = (tool: string, reasons: readonly string[]): string =>
  `named-values: refused before running: ${reasons.join('; ')}. List names with ${tool} op=list; write ${MARK}${MARK} for a literal ${MARK}.`

export interface CaptureCardFacts {
  name: string
  hidden: boolean
  size: number
  lines: number
  truncated: boolean
  tool: string
}

// The host puts "<called tool> ran, and a plugin withheld its result:" before it ([SP_NVAL_DEC_02]).
// Reading back is offered for a visible value only: `read` refuses a hidden one (NV_HIDDEN_READ).
export const captureCard = (c: CaptureCardFacts): string =>
  `named-values: captured the result into ${MARK}SESSION${SPACE_SEP}${c.name} (${c.hidden ? 'hidden' : 'visible'}, ${c.size} chars, ${c.lines} lines` +
  `${c.truncated ? `, truncated to ${VALUE_MAX} chars` : ''}). Use ${MARK}${c.name} in later calls` +
  `${c.hidden ? '' : `; read it with ${c.tool} op=read`}.`

export type SkipReason = 'failed' | 'too short to hide' | 'reservation lost' | 'locked'

export const captureSkipped = (name: string, reason: SkipReason): string =>
  `named-values: nothing was captured into ${MARK}${name}: ${reason}.`

export const ALLOW_REASON = "named-values rewrote this call's input (references, escapes or a capture mark)"
export const RESULT_WITHHELD = 'named-values: the call ran, but its result is withheld: masking failed'
export const REPORT_WITHHELD = "named-values: the subagent's report is withheld: masking failed"
export const DELIVERY_WITHHELD = "named-values: a delivery's text is withheld: masking failed"
export const ERROR_NOTES_WITHHELD =
  'named-values: the call failed; notes other hooks added to its error were withheld because they held hidden values'

export const listTail = (more: number): string => `+${more} more: narrow the list with prefix`

export interface SpawnName {
  space: Space
  name: string
  hidden: boolean
}

// `names` holds at most SPAWN_NAMES_MAX entries; `more` counts the rest ([SP_NVAL_02_07]).
export const spawnLine = (tool: string, names: readonly SpawnName[], more: number): string => {
  const listed = names.map(n => `${n.space}${SPACE_SEP}${n.name}${n.hidden ? ' (hidden)' : ''}`)
  if (more > 0) listed.push(`+${more} more`)
  return (
    `Named values: ${MARK}name in any tool input is replaced with its value outside your context ` +
    `(${MARK}SPACE${SPACE_SEP}name, ${MARK}name${MOD_SEP}sh); list and read them with ${tool}. ` +
    `Available: ${listed.length > 0 ? listed.join(', ') : 'none'}.`
  )
}
