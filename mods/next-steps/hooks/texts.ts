// [SP_NEXT_01_06] [SP_NEXT_01_07] [SP_NEXT_01_01] The texts, refusal codes and constants of the next-steps mod, and
// the tool's schema and description. Every text the model reads and every limit it names lives here (STRUCT-01);
// a limit in a text is interpolated from the constant that holds it.

// ---------------------------------------------------------------------------------------------------------------
// Constants (SP_NEXT_01_07; the numbers are the agent's, SP_NEXT_DEC_11)
// ---------------------------------------------------------------------------------------------------------------

/** The tool's name as the mod registers it. */
export const TOOL_NAME = 'plan'
/** The plugin's name, the prefix of the tool's full host name. */
export const PLUGIN_NAME = 'next-steps'
/** The tool's full name as the host lists it (STRUCT-08). */
export const TOOL_FULL_NAME = `mcp__${PLUGIN_NAME}__${TOOL_NAME}`
/** The skill that holds the language, the examples and the differences from REPL (SP_NEXT_02_11). */
export const SKILL_NAME = 'next-steps:writing-plans'
/** [SP_NEXT_02_01] [SP_NEXT_02_12] [C_NEXT_DEC_13] What the agent owes a request to open the skill: the sentence that
 *  ends TOOL_DESCRIPTION and stands in SKILL_ASK (STRUCT-01: one home for both). */
export const SKILL_ANSWER = 'If, having read it, you will not work by it, tell the person in your reply why and what would make you.'
/** [SP_NEXT_02_12] The line of the main agent's first accepted plan of a session whose conversation shows no opening
 *  of the skill, verbatim in the spec; it rides in the `context` of the plan's answer. */
export const SKILL_ASK = `${PLUGIN_NAME}: before your next plan, open the skill ${SKILL_NAME} (the language, examples, what differs from REPL): this conversation shows no opening of it. ${SKILL_ANSWER} The mod says this once per session and blocks nothing.`

/** The length of a script in code points. */
export const MAX_SCRIPT_CHARS = 20_000
/** The steps one plan may give. */
export const MAX_CALLS = 50
/** The interpreter's operations (evaluated syntax nodes) between two calls, before the first and after the last. */
export const SLICE_OPS = 1_000_000
/** Milliseconds of the script's work between two calls. */
export const SLICE_MS = 1_000
/** Milliseconds from the plan's acceptance to its last receipt. */
export const PLAN_TOTAL_MS = 600_000
/** A waiting PlanRun that has not moved for longer is dropped; a stepping one waits for its receipt (SP_NEXT_02_08). */
export const STALE_RUN_MS = 660_000
/** The depth of nested calls of the script's functions. */
export const MAX_DEPTH = 200
/** The depth of the script's syntax tree, every node a level (the script, statements, declarators, expressions,
 *  properties, patterns and their items; each link of a chain such as `a.b.c` or `x + y + z`), and the nesting the
 *  parse walks (brackets that make no node too): the parse and the interpreter recurse along it, and the host's stack
 *  is finite (SP_NEXT_01_07, SP_NEXT_03_01 rule 3). */
export const MAX_NESTING = 200
/** The length of a string the script makes. */
export const MAX_STRING_CHARS = 8_388_608
/** The items of an array, a Map or a Set. */
export const MAX_ITEMS = 1_000_000
/** The length of the returned text (SP_NEXT_02_07). */
export const MAX_RETURN_CHARS = 20_000
/** Log lines in the returned text. */
export const MAX_LOG_LINES = 200
/** The default `n` of `preview`. */
export const PREVIEW_CHARS = 200
/** The largest `timeout` of a Bash call. */
export const BASH_MAX_TIMEOUT_MS = 600_000

/** Tools that need the person (a question, a plan's approval): Check never raises their `ask` (SP_NEXT_DEC_18). */
export const PERSON_TOOLS: ReadonlySet<string> = new Set(['AskUserQuestion', 'ExitPlanMode'])
/** Tools whose `description` field is the call's caption, not its content (SP_NEXT_02_04, SP_NEXT_DEC_16). */
export const DESC_TOOLS: ReadonlySet<string> = new Set(['Bash', 'PowerShell', 'Agent'])
/** Commands whose exit 1 is their outcome, not a failure, as the first word of the last simple command; `git` with
 *  the second word of EXIT_ONE_GIT (SP_NEXT_01_03, as in Code Mode). */
export const EXIT_ONE_COMMANDS: ReadonlySet<string> = new Set(['grep', 'egrep', 'fgrep', 'rg', 'find', 'diff', 'test', '['])
export const EXIT_ONE_GIT: ReadonlySet<string> = new Set(['diff', 'grep'])
/** The first non-empty line of a delivery after its `<system-reminder…>` tag that stops a plan (SP_NEXT_02_08); the
 *  texts of context-editor's DELIVERY_FRAMES (SP_CTX_01_12), repeated: a plugin's module imports no other plugin's. */
export const STOP_FRAMES: readonly string[] = [
  'The user sent a new message while you were working:',
  'Another Claude session sent a message while you were working:',
]

// ---------------------------------------------------------------------------------------------------------------
// Texts of the mod (SP_NEXT_01_06)
// ---------------------------------------------------------------------------------------------------------------

export const ACCEPTED =
  'next-steps: plan accepted. Its calls run next, one per step, each marked "next-steps: call N of your plan"; ' +
  'no model request is made between them. What the plan returns comes with the result of its last call.'

export const stepMark = (n: number): string => `next-steps: call ${n} of your plan.`
export const descOwn = (n: number, description: string): string => `next-steps call ${n}: ${description}`
export const descDefault = (n: number): string => `next-steps call ${n} of the plan`

export const ended = (k: number): string => `next-steps: your plan ended after ${k} call(s).`
export const threw = (k: number, name: string, message: string, line: number): string =>
  `next-steps: your plan threw after ${k} call(s): ${name}: ${message} (line ${line}).`
/** `preview` is `preview(value)` of the thrown value. */
export const threwValue = (k: number, preview: string, line: number): string =>
  `next-steps: your plan threw after ${k} call(s) a value that is not an error: ${preview} (line ${line}).`
export const stopped = (where: string, reason: string): string => `next-steps: your plan stopped ${where}: ${reason}. The rest of it did not run.`
/** For a stop with no place (`place` = null). */
export const stoppedBare = (reason: string): string => `next-steps: your plan stopped: ${reason}. The rest of it did not run.`

/** One call of DROPPED: `{n} ({tool})`. */
export interface CallRef {
  readonly no: number
  readonly tool: string
}
const callList = (calls: readonly CallRef[]): string => calls.map(c => `${c.no} (${c.tool})`).join(', ')
export const dropped = (calls: readonly CallRef[]): string => `Call(s) ${callList(calls)} did not run: the plan threw first.`

export const LOGGED = 'Logged:'
export const moreLines = (m: number): string => `(${m} more lines not shown)`
export const RETURNED = 'Returned:'
export const RETURNED_NOTHING = 'Returned nothing.'
/** `text` is cut to PREVIEW_CHARS characters by the caller. */
export const unawaited = (n: number, tool: string, text: string): string => `Call ${n} (${tool}), which the plan did not await, failed: ${text}`
/** `line` is the line of the expression that made the TaskValue; `text` is cut to PREVIEW_CHARS by the caller. */
export const unawaitedTask = (line: number, text: string): string =>
  `An async call or Promise.all on line ${line}, which the plan did not await, failed: ${text}`
/** The message of the Error the top-level task's await throws when tasks wait on each other (SP_NEXT_02_06). */
export const WAIT_CYCLE = "the plan's functions wait on each other"

// Errors of a running script (SP_NEXT_03_02)
export const notInLanguage = (name: string): string => `${name} is not in the plan language`
export const NEST_DEEPER = `the plan's calls nest deeper than ${MAX_DEPTH}`
export const STRING_TOO_LONG = `a string of the plan cannot be longer than ${MAX_STRING_CHARS} characters`
export const TOO_MANY_ITEMS = `an array, Map or Set of the plan cannot hold more than ${MAX_ITEMS} items`
export const PREVIEW_COUNT = 'preview takes a whole number of characters from 0'
export const PROMISE_ALL_ARRAY = 'Promise.all takes an array'

// Errors of the calls a script makes, and of their outcomes (SP_NEXT_01_03, SP_NEXT_03_02)
export const toolsInput = (name: string): string => `tools.${name} takes a plain object of JSON values`
export const SHELL_ARG = '$ takes a template or a command string'
export const TIMEOUT_RANGE = `a timeout is a whole number of milliseconds from 1 to ${BASH_MAX_TIMEOUT_MS}`
export const FILE_PATH = 'file takes a path: a non-empty string'
/** A `$` promise's option after its call went to its step. */
export const shellLate = (method: string): string => `${method}() of a $ call must come before its step: call it right after the $`
/** ShellError's message; `code` null when the result had no exit status line. */
export const shellFailed = (code: number | null): string => (code === null ? 'command failed' : `command failed with exit code ${code}`)
export const FILE_PART = 'file(path).text() got part of the file; use tools.Read with offset and limit'
export const cut = (m: number): string => `[… ${m} more characters cut]`
/** CUT when a cut log line or the value was built only to its bound (SP_NEXT_02_07): `m` is a lower bound. */
export const cutAtLeast = (m: number): string => `[… at least ${m} more characters cut]`
export const noTool = (tool: string): string => `no tool named ${tool} in this session`
/** The check's reason loses its final full stops: STOPPED puts its own after the reason. */
export const refusedCheck = (reason: string | null | undefined): string => {
  let end = reason?.length ?? 0
  while (end > 0 && reason?.[end - 1] === '.') end--
  return `the permission check refuses it: ${reason === null || reason === undefined || end === 0 ? 'no reason given' : reason.slice(0, end)}`
}

/** Where a stop stands against a call (StopReason `place`). */
export type StopPlace = 'at' | 'before' | 'after'
export const where = (place: StopPlace, no: number, tool: string): string => `${place} call ${no} (${tool})`

/** What stopped a plan (StopReason `kind`). */
export type StopKind =
  | 'denied'
  | 'asked'
  | 'unjudged'
  | 'refused'
  | 'limit-calls'
  | 'limit-slice'
  | 'limit-total'
  | 'person'
  | 'nested'
  | 'lost'
  | 'turn-end'
  | 'failure'

/** The reason text of each stop that has a fixed one; `refused` carries its own (NO_TOOL or REFUSED_CHECK), and
 *  `lost`, `turn-end` and `failure` end the plan with no text. */
export const STOP_REASONS: ReadonlyMap<StopKind, string> = new Map<StopKind, string>([
  ['denied', 'the call was denied'],
  ['asked', 'the call failed while its permission verdict was "ask": it was refused, or it ran and failed'],
  ['unjudged', 'the call failed, and no permission verdict for it reached the plan'],
  ['limit-calls', `it reached ${MAX_CALLS} calls`],
  ['limit-slice', `its code between two calls ran over ${SLICE_MS} ms or ${SLICE_OPS} operations`],
  ['limit-total', `it ran over ${PLAN_TOTAL_MS / 60_000} minutes`],
  ['person', 'the person sent a message'],
  ['nested', 'a plan cannot call the plan tool'],
])

// ---------------------------------------------------------------------------------------------------------------
// Refusals of the tool `plan` (SP_NEXT_01_06, SP_NEXT_02_02, SP_NEXT_03_01)
// ---------------------------------------------------------------------------------------------------------------

export type RefusalCode = 'PLAN_EMPTY' | 'PLAN_TOO_LONG' | 'PLAN_SYNTAX' | 'PLAN_UNSUPPORTED' | 'PLAN_BUSY' | 'PLAN_CODE_MODE'

export const PLAN_EMPTY = 'next-steps: the plan has no script.'
export const planTooLong = (n: number): string => `next-steps: the script has ${n} characters; the limit is ${MAX_SCRIPT_CHARS}.`
/** `message` ends with no period: the text adds one. */
export const planSyntax = (line: number, col: number, message: string): string =>
  `next-steps: syntax error at line ${line}, column ${col}: ${message}.`
export const planUnsupported = (line: number, construct: string): string =>
  `next-steps: line ${line}: ${construct} is not in the plan language (see the skill ${SKILL_NAME}).`
export const PLAN_BUSY = 'next-steps: a plan of yours is already running; its result comes with its last call.'
export const PLAN_CODE_MODE = 'next-steps: you have Code Mode (you called the REPL tool); run the script with the REPL tool instead.'
/** The answer of the tool `plan` when its own hook fails (SP_NEXT_02_08: the place of the text is the tool's result). */
export const PLAN_FAILED = 'next-steps: the mod failed while it ran your plan; the rest of it did not run.'

// ---------------------------------------------------------------------------------------------------------------
// The verdicts of the mod's check (SP_NEXT_02_03)
// ---------------------------------------------------------------------------------------------------------------

/** The reason of the allow on a plan outside the auto mode. */
export const PLAN_ALLOW = 'next-steps: each step of the plan is checked on its own'
/** The reason of the allow on a bare ask of a step of a judged plan in the auto mode. */
export const STEP_ALLOW = 'next-steps: a step of a plan the auto mode classifier allowed'
/** The reason of the deny the check's `.catch` answers on a plan or a step. */
export const CHECK_FAILED = 'next-steps: the permission check of the plan failed'

/** The messages of PLAN_SYNTAX (SP_NEXT_03_01 rule 3), each without a final period. */
export const SYNTAX = {
  unexpected: (token: string): string => `unexpected ${token}`,
  tokenNumber: (raw: string): string => `number ${raw}`,
  tokenString: 'string',
  tokenTemplate: 'template literal',
  tokenRegex: 'regular expression',
  anExpression: 'an expression',
  aPropertyName: 'a property name',
  aFunctionName: 'a function name',
  redeclared: (name: string): string => `${name} is already declared in this scope`,
  expected: (what: string, token: string): string => `expected ${what} but found ${token}`,
  end: 'end of script',
  unterminatedString: 'unterminated string',
  unterminatedTemplate: 'unterminated template literal',
  unterminatedComment: 'unterminated comment',
  unterminatedRegex: 'unterminated regular expression',
  badRegex: (message: string): string => `invalid regular expression: ${message}`,
  badEscape: 'invalid escape sequence',
  octalEscape: 'octal escape sequences are not allowed',
  badNumber: 'invalid number',
  badChar: (ch: string): string => `unexpected character ${ch}`,
  nameEscape: 'escape sequences in names are not supported',
  awaitOutsideAsync: 'await is only valid at the top level of the script and in async functions',
  reserved: (name: string): string => `${name} is a reserved word`,
  badTarget: 'invalid assignment target',
  badDelete: 'delete needs a property, as in delete obj.key',
  newLineBeforeArrow: 'a line break cannot stand before =>',
  unaryExponent: 'parenthesize a unary operator before **, as in (-x) ** 2',
  restLast: 'a rest element must be the last one',
  restDefault: 'a rest element cannot have a default value',
  constInit: 'a const declaration needs a value',
  patternInit: 'a destructuring declaration needs a value',
  breakOutside: 'break outside a loop',
  continueOutside: 'continue outside a loop',
  tryWithout: 'try needs catch or finally',
  nesting: `the script nests deeper than ${MAX_NESTING} levels`,
  regexFlagRepeated: (flag: string): string => `the flag ${flag} is repeated`,
  declarationBody: 'a declaration cannot be the body of if, else or a loop; put it in a block',
  throwNewline: 'a line break cannot follow throw',
  mixNullish: 'parenthesize ?? when it stands beside && or ||',
} as const

/** The construct names of PLAN_UNSUPPORTED (SP_NEXT_03_01 rule 4 and the rest of what lies outside SP_NEXT_01_02). */
export const CONSTRUCT = {
  class: '`class`',
  generator: 'a generator function (`function*`)',
  yield: '`yield`',
  import: '`import`',
  export: '`export`',
  var: '`var` (use `let` or `const`)',
  with: '`with`',
  this: '`this`',
  super: '`super`',
  void: '`void`',
  label: 'a label',
  getter: 'a getter (`get name()`)',
  setter: 'a setter (`set name()`)',
  bitwise: (op: string): string => `the bitwise operator \`${op}\``,
  shift: (op: string): string => `the shift operator \`${op}\``,
  comma: 'the comma operator',
  newName: (name: string): string => `\`new ${name}\``,
  newOther: '`new` with anything but a listed name',
  switch: '`switch`',
  debugger: '`debugger`',
  method: 'a method in an object literal (write `name: function () {…}` or an arrow)',
  taggedTemplate: 'a tagged template other than $`…`',
  forAwait: '`for await`',
  metaProperty: (name: string): string => `\`${name}\``,
  bigint: 'a BigInt literal',
  regexFlag: (flag: string): string => `the regular expression flag \`${flag}\``,
} as const

/** The names `new` may take (SP_NEXT_01_02). */
export const NEW_NAMES: ReadonlySet<string> = new Set(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'Map', 'Set', 'RegExp'])
/** The flags a regular expression literal may carry (SP_NEXT_01_02). */
export const REGEX_FLAGS: ReadonlySet<string> = new Set(['g', 'i', 'm', 's', 'u', 'y'])

// ---------------------------------------------------------------------------------------------------------------
// The tool (SP_NEXT_02_01, SP_NEXT_01_01): TOOL_DESCRIPTION is at most 1 500 characters and names the skill (PL_NEXT_P7)
// ---------------------------------------------------------------------------------------------------------------

export const TOOL_DESCRIPTION =
  'Run a short script of tool calls with no model request between them. The script is a subset of the Code Mode ' +
  'language (JavaScript, await at the top level): it calls this session\'s tools as tools.<name>(input), ' +
  '$`command` (Bash; write ${x} bare: inside quotes of your own the quoting $ adds no longer protects the value) or ' +
  'file(path).text() (Read). Each call runs as its own step marked "next-steps: call N of your ' +
  'plan"; what the script returns or logs comes back with the result of its last call. Worth it for chains across ' +
  'tools, the same change in many files, filtering long output, or a check after an action; not worth it when the ' +
  'next call needs your judgement of a result. Each step passes the person\'s permission rules under its own ' +
  'tool\'s name; a refused step, a limit or a message from the person stops the plan, and the turn comes back to ' +
  'you (after the person\'s No in a permission dialog it waits for the person). ' +
  `Limits: ${MAX_SCRIPT_CHARS} characters, ${MAX_CALLS} calls, ${PLAN_TOTAL_MS / 60_000} minutes per plan. If ` +
  'you have the REPL tool (Code Mode), write the same script for REPL instead. Before your first plan, open the ' +
  `skill ${SKILL_NAME}: the language, examples and what differs from REPL. ${SKILL_ANSWER}`

/** The input schema of PlanInput (SP_NEXT_01_01); the limit is named in the schema and the field (STRUCT-06). */
export const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    script: {
      type: 'string',
      minLength: 1,
      maxLength: MAX_SCRIPT_CHARS,
      description:
        `The script, at most ${MAX_SCRIPT_CHARS} characters: the body of an async function. A top-level return ends ` +
        'it with its value; without one it returns the value of its last top-level statement when that is an ' +
        'expression statement (declarations after it keep it), else undefined.',
    },
  },
  required: ['script'],
  additionalProperties: false,
} as const
