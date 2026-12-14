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

export const BUILTINS = ['project_root', 'scratchpad', 'git_root', 'transcripts_dir', 'memory_dir', 'session_id', 'agent_id', 'date'] as const
export type Builtin = (typeof BUILTINS)[number]
export const BUILTIN_SET: ReadonlySet<string> = new Set(BUILTINS)
// [SP_NVAL_01_09] [C_NVAL_DEC_20] [C_NVAL_DEC_21] the built-in constants: the start list, the subagent line and the
// hint show them with their content; ListConstants puts the names of the skill folders after these ([SP_NVAL_02_14])
export const BUILTIN_CONSTANTS = ['project_root', 'scratchpad', 'git_root', 'transcripts_dir', 'memory_dir'] as const
// [SP_NVAL_01_09] [C_NVAL_DEC_21] the built-in constants of the skill folders: SKILL_PREFIX and the folder's name
// (reserved whole), a folder holding SKILL_FILE, the memory folder under the project's transcript folder
export const SKILL_PREFIX = 'skill_'
export const SKILL_FILE = 'SKILL.md'
export const MEMORY_FOLDER = 'memory'
// [SP_NVAL_01_06] The reason of a refusal for a built-in the host or the disk did not give (no fallback given).
// memory_dir without a transcript path takes the reason of transcripts_dir ([SP_NVAL_01_08] BUILTIN_ABSENT).
export const BUILTIN_ABSENT: Readonly<Record<string, string>> = {
  scratchpad: 'this session has no scratchpad folder',
  git_root: 'this session is not in a git repository',
  transcripts_dir: 'this session keeps no transcript on this machine',
  memory_dir: 'this project has no memory folder',
}
// a SKILL_PREFIX name no skill folder gives and no space holds
export const SKILL_ABSENT = 'no skill folder gives this name'
// [SP_NVAL_02_15] ERR-01: the debug line of a skills folder the host did not read
export const skillFolderUnread = (folder: string, reason: string): string => `named-values: skill folder unread: ${folder}: ${reason}`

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
export const START_LIST_MAX = 4000 // [SP_NVAL_02_12] START_LIST and its rows; START_TAIL goes past it
export const SPAWN_LINE_MAX = 4000 // [SP_NVAL_02_07] [SP_NVAL_DEC_14] characters of the subagent line
export const CONSTANT_SHOW_MAX = 300 // [SP_NVAL_DEC_14] characters of a constant's content in CONSTANT_ROW
export const HINT_MIN = 12 // [SP_NVAL_02_13] the shortest content of a constant the hint looks for
export const HINT_NAMES_MAX = 3 // constants in one hint
export const HINT_REPEAT_MAX = 3 // hints about one constant to one agent of a session while the mod stays loaded
export const HINT_COMMAND_MAX = 20_000 // characters of a command the hint still looks at
export const SOURCE_TIMEOUT_MS = 10_000
export const FAILED_RETRY_MS = 60_000 // [SP_NVAL_01_10] a build retries a failed source after this (S2, round 19)
export const LOCK_WAIT_MS = 3000
export const LOCK_STALE_MS = 10_000
export const SESSION_KEEP_DAYS = 30
export const KEY_MAX = 120
export const TOOL_NAME = 'values'
// [PL_NVAL_P6] the full host name `$.tool.register` gives `values` (form mcp__<plugin>__<name>, STRUCT-08): the
// binding's default until the registration of the session answers, and what the smoke run checks
export const OWN_TOOL = `mcp__named-values__${TOOL_NAME}`
export const MAIN_AGENT = 'main' // [SP_NVAL_01_10] the agent of a call of the main conversation
export const NOTE_MAX = 500 // [SP_NVAL_01_02] one line of a note

// ---- [SP_NVAL_01_11] the mod's skill: its folder, its name in the host's list, the documents of `guide` and
// the limits tests/skill-check.sh checks (the plugin tests read no files)

export const SKILL_NAME = 'using-values'
export const SKILL = `named-values:${SKILL_NAME}` // as the host lists the skill
export const SKILL_DESC_MAX = 250
export const SKILL_MAX = 4000
export const GUIDE_TOPICS = ['scenarios', 'reference'] as const
export type GuideTopic = (typeof GUIDE_TOPICS)[number]
export const GUIDE_MAX = 9000
// [SP_NVAL_01_09] The card under a `values` call ([SP_NVAL_02_11]): the visible content it shows (an expanded
// card: READ_MAX characters, lines without a limit)
export const CARD_VALUE_MAX = 600
export const CARD_LINES_MAX = 10
// [SP_NVAL_02_08] the document of a topic, under the plugin root: one home for the binding's read and the debug line
export const guideFile = (topic: GuideTopic): string => `skills/${SKILL_NAME}/${topic}.md`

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

// [SP_NVAL_02_04] the keys of a `tool.call` event beside the tool's own arguments: never expanded; a
// rewritten input keeps them as the event had them
export const EVENT_KEYS: ReadonlySet<string> = new Set(['tool', 'tool_use_id', 'agentId', 'requestMeta', 'consent'])

// ---- [SP_NVAL_01_08] texts the model and the host read

export const TOOL_DESCRIPTION = "Named values: short names for paths, results and secrets, kept outside your context. Write ※name in any string field of any tool call (yours or a subagent's) and the named-values mod replaces it with the value before the tool runs; your own text keeps the reference. Forms: ※name (looks in SESSION, then PROJECT, then GLOBAL) · ※SPACE::name (SESSION, PROJECT, GLOBAL; RUNTIME holds project_root, scratchpad, git_root, transcripts_dir, memory_dir, skill_<name>, session_id, agent_id, date) · ※name@sh (one shell-quoted argument) · ※name«text» (text used when the name does not exist) · ※※ (a literal ※). Names: ASCII letters, digits, _ (not starting with a digit). Capture: put ※→name anywhere in a call's input; the call runs as usual and its result becomes SESSION value name instead of reaching you (hidden by default; ※→name@show keeps it readable; add @overwrite to replace a value another agent or the person wrote); you get a card with its size. Hidden values are masked: results, errors, subagent reports and messages show ※SPACE::name in their place; a hidden value read from an environment variable or a command only once this session has used it. Masking misses transformed or derived text (base64, parts, a token a secret produced) and covers only values of at least 8 characters. Old content of a deleted or replaced hidden value stays masked only while the mod stays loaded, within a bounded memory. Ops: list (names, flags, previews; narrow a long list with prefix), read (a visible value: whole, lines or search), write, delete, share (copy or move to PROJECT or GLOBAL), guide (the skill's documents: topic scenarios or reference). Agents may make a value hidden or read-only, never the reverse. Required protocol for aliases (constants): an alias says what a value means, to you and to the person reading your calls, and a command alias with its arguments is checked once, so its flags, argument order and quoting stay right. 1. Trigger: when you see a long file path, a command with its arguments, a complex identifier (UUID, hash, database ID), a URL or a repeated parameter that you will need more than once, first create a short alias for it, named by what it means (repo_dir, test_cmd): a value with readonly: true (no agent can change or delete it). 2. Use: in every later tool call pass ※alias instead of the full value; every string field of every tool expands, a file path too: Bash ls ※project_root@sh/docs; Write file_path ※scratchpad/notes.md. 3. One source: never repeat a full long value in a tool call once it has an alias; the alias keeps every call the same. RUNTIME's project_root, scratchpad (the session's scratchpad folder), git_root (the repository root), transcripts_dir (the project's transcript folder), memory_dir (its memory folder) and skill_<name> (each installed skill's folder: skill_dev_flow for dev-flow) are aliases already, when the session has them. Pass a constant to a script in its run command (python3 ※scratchpad@sh/check.py ※project_root@sh): in a file you write a reference becomes the value, so a script takes its paths as arguments, a document keeps the real path, and a hidden value never goes into documentation. Before you start a subagent with its own work folder, write the folder as a constant and name it in the brief. An unknown name refuses the call before it runs. Before you first name, capture or hand over a value, open the skill named-values:using-values."

// `tool` in the texts below is the full host name of `values` (STRUCT-08): the agent reads them where no
// call of the tool stands before them.

export const refusal = (tool: string, reasons: readonly string[]): string =>
  `named-values: refused before running: ${reasons.join('; ')}. List names with ${tool} op=list; write ${MARK}${MARK} for a literal ${MARK}.`

// [SP_NVAL_01_08] one reason of REFUSAL: the reference and the code, never a value's content
export const INTERNAL_ERROR = 'internal error'
export const expandReason = (raw: string, code: string, ref: string | null, reason: string | null): string =>
  `${raw === '' ? 'input' : raw}: ${code}${ref !== null && ref !== raw ? ` at ${ref}` : ''}${reason !== null ? ` (${reason})` : ''}`
export const captureReason = (name: string, code: string, owner?: string): string =>
  `${MARK}${ARROW}${name}: ${code}${owner !== undefined ? ` (written by ${owner})` : ''}`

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
// [SP_NVAL_02_06] the reason of the allow a change of the mod's own tool gets (write, delete, share)
export const ALLOW_OWN_REASON = "named-values: its own tool values changes only the mod's value spaces"
export const RESULT_WITHHELD = 'named-values: the call ran, but its result is withheld: masking failed'
export const REPORT_WITHHELD = "named-values: the subagent's report is withheld: masking failed"
export const DELIVERY_WITHHELD = "named-values: a delivery's text is withheld: masking failed"
export const ERROR_NOTES_WITHHELD =
  'named-values: the call failed; notes other hooks added to its error were withheld because they held hidden values'

export const listTail = (more: number): string => `+${more} more: narrow the list with prefix`

// ---- [SP_NVAL_02_08] the tool `values`: its ops, its answers and its input schema

export const OPS = ['list', 'read', 'write', 'delete', 'share', 'guide'] as const
// [SP_NVAL_02_08] the ops the binding answers at `tool.call`, ahead of the permission check: they change nothing
export const READ_OPS: ReadonlySet<string> = new Set(['list', 'read', 'guide'])
export type Op = (typeof OPS)[number]
export const SHARE_SPACES = ['PROJECT', 'GLOBAL'] as const

// [SP_NVAL_01_08] VALUES_ERROR: an op the tool refused, its code, a detail and what to do; never a value's content
export const GUIDANCE: Readonly<Record<NvCode, string>> = {
  NV_BAD_NAME: 'choose another name',
  NV_BAD_OP: 'see the tool schema',
  NV_CAPTURE_BUSY: 'wait until the call that captures it ends',
  NV_CAPTURE_TWICE: 'one capture per call',
  NV_CYCLE: 'a value must not name itself',
  NV_DEPTH: `nest references at most ${DEPTH_MAX} deep`,
  NV_FOREIGN: 'set overwrite: true to change a value another writer owns',
  NV_HIDDEN_READ: `its content is never shown; use ${MARK}name in a call`,
  NV_HIDDEN_SHORT: `a hidden value needs at least ${HIDDEN_MIN} characters; make it longer or visible`,
  NV_LOCKED: 'try again',
  NV_LOOSEN: 'only the person loosens rights, in the space file',
  NV_NOT_FOUND: 'list names with op=list',
  NV_READONLY: 'only the person lifts readonly, in the space file',
  NV_RESERVED: 'choose another name',
  NV_SOURCE_FAILED: "the person fixes the value's source",
  NV_SPACE_FULL: `a space holds at most ${VALUES_MAX} values; delete ones you no longer need`,
  NV_SPACE_UNREADABLE: 'the person fixes the file',
  NV_TOO_BIG: 'write less content, or into another space',
  NV_UNKNOWN_NAME: 'list names with op=list',
}

export const valuesError = (op: string, code: NvCode, detail: string | null): string =>
  `named-values: ${op} refused: ${code}${detail !== null ? ` (${detail})` : ''}; ${GUIDANCE[code]}.`

export const VALUES_FAILED = (op: string): string => `named-values: ${op} failed: ${INTERNAL_ERROR}; try again.`
export const GUIDE_FAILED = (topic: string): string =>
  `named-values: guide failed: ${topic}.md of the skill is missing or unreadable; the other ops work.`
export const SAME_SPACE = 'share into the same space' // the spec's literal
export const WRITTEN_BY = (owner: string): string => `written by ${owner}`
export const NEED = (field: string): string => `${field} is required`
export const BAD_FIELD = (field: string, what: string): string => `${field} must be ${what}`
export const BAD_LINES = 'lines is <from>-<to>, from 1'
export const PAST_END = (lines: number): string => `the value has ${lines} lines`

export const written = (ref: string, hidden: boolean, size: number): string => `written ${ref} (${hidden ? 'hidden' : 'visible'}, ${size} chars)`
// [SP_NVAL_02_11] The card reads the visibility a write ended with from its answer, the form `written` gives
const WRITTEN_FORM = /^written (\S+) \((visible|hidden), (\d+) chars\)$/
export function parseWritten(text: string): { ref: string; hidden: boolean; size: number } | null {
  const m = WRITTEN_FORM.exec(text)
  return m === null ? null : { ref: m[1] ?? '', hidden: m[2] === 'hidden', size: Number(m[3]) }
}
// [SP_NVAL_01_08] The lines of the card under a `values` call ([SP_NVAL_02_11])
export const cardNote = (note: string): string => `note: ${note}`
export const cardHidden = (size: number): string => `hidden, ${size} chars`
export const cardMore = (rest: number): string => `… ${rest} more chars`
export const cardFailed = (error: string): string => `named-values: values card: ${error}`
export const deleted = (ref: string): string => `deleted ${ref}`
export const shared = (move: boolean, from: string, to: string): string => `${move ? 'moved' : 'copied'} ${from} to ${to}`
export const NO_VALUES = 'no values'
export const NO_MATCH = 'no line contains the text'
export const readCut = (size: number, lines: number): string =>
  `[cut at ${READ_MAX} chars: ${size} chars, ${lines} lines in all; read parts with lines or search]`
export const searchMore = (more: number): string => `[+${more} more matching lines: narrow the search or use lines]`

// [SP_NVAL_02_11] the boolean fields of VALUES_SCHEMA in the order the card of a `values` call names them: one
// source for the schema and the card (STRUCT-01; the check under the schema ties them)
export const FLAGS = ['hidden', 'readonly', 'overwrite', 'move'] as const

// [SP_NVAL_02_08] STRUCT-06: every limit the tool puts on its input is named here
export const VALUES_SCHEMA = {
  type: 'object',
  properties: {
    op: { type: 'string', enum: [...OPS], description: 'list, read, write, delete, share or guide.' },
    name: {
      type: 'string',
      description: `For every op but list and guide. ASCII letters, digits and _, not starting with a digit, at most ${NAME_MAX} characters; not a space name; the RUNTIME names are read-only.`,
    },
    space: {
      type: 'string',
      enum: [...SPACES],
      description:
        'write: where to write (default SESSION). read, delete, share: where the value is (default: the nearest space that has the name). list: only this space. RUNTIME is read-only.',
    },
    prefix: { type: 'string', description: `list: only names that start with this; a list shows at most ${LIST_MAX} lines.` },
    value: {
      type: 'string',
      description: `write: the content, at most ${VALUE_MAX} characters; a space holds at most ${VALUES_MAX} values. PROJECT and GLOBAL: no NUL character, and their file stays under ${FILE_MAX} bytes.`,
    },
    note: { type: 'string', description: `write, share: one line of at most ${NOTE_MAX} characters.` },
    hidden: {
      type: 'boolean',
      description: `write, share: never shown again, masked in results; at least ${HIDDEN_MIN} characters. An agent cannot set it back to false.`,
    },
    readonly: { type: 'boolean', description: 'write, share: no agent may change, delete or move it. An agent cannot set it back to false.' },
    overwrite: { type: 'boolean', description: 'write, delete, share: allow changing a value another agent or the person wrote.' },
    lines: { type: 'string', description: `read: a line range <from>-<to>, from 1; a read shows at most ${READ_MAX} characters.` },
    search: { type: 'string', description: `read: only the lines that hold this text (case-sensitive), at most ${SEARCH_MAX} lines.` },
    to: { type: 'string', enum: [...SHARE_SPACES], description: 'share: the space to copy into.' },
    move: { type: 'boolean', description: 'share: delete the source after the copy.' },
    topic: {
      type: 'string',
      enum: [...GUIDE_TOPICS],
      description: `guide: a document of the skill ${SKILL}: scenarios (tasks step by step) or reference (forms, spaces, ops, rights, masking, errors).`,
    },
  },
  required: ['op'],
} as const
// every name of FLAGS is a boolean field of the schema: tsc refuses a flag the schema does not have
const FLAGS_IN_SCHEMA: readonly { type: 'boolean' }[] = FLAGS.map(f => VALUES_SCHEMA.properties[f])
void FLAGS_IN_SCHEMA

// [SP_NVAL_01_08] One part of the subagent line: its items, and `, +<N> more` where the bounds cut the line ([SP_NVAL_02_07]).
export const spawnPart = (items: readonly string[], more: number): string =>
  items.length === 0 && more === 0 ? 'none' : [...items, ...(more > 0 ? [`+${more} more`] : [])].join(', ')
// `others` is null when the bounds cut the line in its constants part: the part after the cut is left out.
export const spawnLine = (tool: string, constants: string, others: string | null): string =>
  `Named values: ${MARK}name in any string field of any tool input (commands, file paths, file contents) is replaced with its value outside your context ` +
  `(${MARK}SPACE${SPACE_SEP}name; ${MARK}name${MOD_SEP}${MOD_SH} for one shell argument); list and read them with ${tool}. ` +
  `Constants — write the reference instead of the path or command, and pass a constant to a script in its run command: ${constants}. ` +
  `When a long path, a command with its arguments, an identifier (UUID, hash, database ID), a URL or a parameter will be needed more than once, ` +
  `first write it as a readonly alias named by what it means and pass ${MARK}alias from then on. ` +
  `${others === null ? '' : `Other values: ${others}. `}The skill ${SKILL} tells how to use them.`
// [SP_NVAL_01_08] an item of the other values: RefText without the marker
export const spawnName = (space: Space, name: string, hidden: boolean): string => `${space}${SPACE_SEP}${name}${hidden ? ' (hidden)' : ''}`

// [SP_NVAL_02_12] the session-start list: its first line (START_LIST) and the line of the rows that did not fit
// (START_TAIL)
export const startHead = (tool: string): string =>
  `named-values: constants and values saved for this project (PROJECT) and for all sessions (GLOBAL). ` +
  `Write a constant's reference instead of its path or command in any tool field (${MARK}name${MOD_SEP}${MOD_SH} for one shell argument; ` +
  `a file path takes ${MARK}name as is); ${tool} op=list gives the current list, op=read a visible value:`
export const startTail = (tool: string, more: number): string => `+${more} more: ${tool} op=list`

// [SP_NVAL_01_08] the tails of a row of `list` and of CONSTANT_ROW: one home for both
export const noteTail = (note: string): string => (note === '' ? '' : `  — ${note}`)
export const shadowedTail = (by: string | null): string => (by === null ? '' : `  (shadowed by ${by})`)
// [SP_NVAL_01_08] CONSTANT_ROW: `<RefText> = <content as a JSON string>[ CARD_MORE]`, `(hidden)` or `(<source> source)`,
// then the note and the shadowing in the start list
export const constantValue = (json: string, rest: number): string => ` = ${json}${rest > 0 ? ` ${cardMore(rest)}` : ''}`
export const CONSTANT_HIDDEN = ' (hidden)'
export const constantSource = (source: string): string => ` (${source} source)`
// [SP_NVAL_01_08] CONSTANT_HINT: after a Bash command that spells out a constant's content ([SP_NVAL_02_13])
export const constantHint = (refs: readonly string[]): string =>
  `named-values: this command spells out the content of ${refs.join(', ')}; write the reference there next time ` +
  `(${MARK}name${MOD_SEP}${MOD_SH} for a path as one shell argument): the mod puts the content back before the command runs.`

// ---- [SP_NVAL_01_02] [SP_NVAL_01_03] [SP_NVAL_02_02] [SP_NVAL_02_09] [SP_NVAL_02_10] storage: constants
// beside §01_09 and the reasons a refusal names (a file and a line, never a value's content or a
// command's output)

export const DAY_MS = 86_400_000 // [SP_NVAL_02_10] SweepSessions runs at most once a day
export const LOCK_POLL_MS = 25 // [SP_NVAL_02_09] the pause between two tries of a held lock
export const MOD_FOLDER = '.claude/named-values' // [SP_NVAL_01_01] under $HOME
export const GLOBAL_FILE = 'global.toml'
export const PROJECTS_FOLDER = 'projects'
export const SESSIONS_FOLDER = 'sessions'
export const SESSION_FILE = 'space.json'
export const VALUES_FOLDER = 'values'
export const SWEEP_FILE = '.sweep'
export const LOCK_SUFFIX = '.lock'
export const TMP_SUFFIX = '.tmp'
export const BAD_SUFFIX = '.bad-' // space.json.bad-<time> ([SP_NVAL_01_04])

// [SP_NVAL_01_03] the TOML subset: a parse error names the first line it fails on and one of these
export const TOML = {
  unterminatedMulti: 'unterminated multi-line string',
  control: 'control character in string',
  badEscape: 'bad escape',
  badString: 'unterminated or invalid string',
  afterValue: 'unexpected text after value',
  arrayStrings: 'arrays hold single-line strings only',
  arraySep: 'expected , or ] in the array',
  unquoted: 'unsupported value (strings must be quoted)',
  arrayOfTables: 'array of tables is not supported',
  badHeader: 'bad table header',
  afterHeader: 'text after table header',
  duplicateTable: (name: string) => `duplicate table ${name}`,
  keyValue: 'expected key = value',
  duplicateKey: (key: string) => `duplicate key ${key}`,
  noVersion: 'version = 1 is required before the first table',
  badVersion: 'version must be 1',
  noRoot: 'root is required in a project file',
  rootInGlobal: 'root is not allowed in global.toml',
  rootKey: (key: string) => `unknown key ${key} before the first table`,
  badName: (name: string) => `bad name ${name}`,
  reservedName: (name: string) => `reserved name ${name}`,
  tooMany: `more than ${VALUES_MAX} values`,
  unknownKey: (key: string) => `unknown key ${key}`,
  badType: (key: string, type: string) => `${key} must be ${type}`,
  oneDef: 'exactly one of value, env, command is required',
  valueTooBig: `value over ${VALUE_MAX} characters`,
  valueNul: 'value holds NUL',
  command: `command holds 1 to ${COMMAND_ARGS_MAX} strings`,
  env: 'env must be a variable name',
  note: `note is one line of at most ${NOTE_MAX} characters`,
  owner: 'owner is person or <session>/<agent>',
  origin: 'origin is person, agent or capture',
} as const

// [SP_NVAL_01_03] [SP_NVAL_02_09] reasons of NV_SPACE_UNREADABLE and NV_TOO_BIG about a whole file
export const FILE_TOO_BIG = `file over ${FILE_MAX} bytes`
export const FILE_UNREADABLE = 'cannot read the file'
export const SPACE_FILE_TOO_BIG = 'space file over FILE_MAX bytes' // [SP_NVAL_02_09] the spec's literal
export const CONTENT_MISSING = 'content file missing' // [SP_NVAL_01_04] a record without values/<name>
export const OTHER_ROOT = 'the file belongs to another project root with the same key' // [SP_NVAL_01_01] [SP_NVAL_02_09]
export const WRITE_CHECK_FAILED = 'internal: the written file does not read back' // I4 guard

// [SP_NVAL_02_02] reasons of NV_SOURCE_FAILED: the value's name and why, no output of the command
export const SOURCE = {
  unset: (env: string) => `variable ${env} is not set`,
  exit: (code: number) => `exit code ${code}`,
  timeout: `no answer within ${SOURCE_TIMEOUT_MS} ms`,
  start: 'the command did not start',
  empty: 'empty output',
  tooBig: 'output over VALUE_MAX', // the spec's literal
} as const
