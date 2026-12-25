// [SP_CTX_02_01] [SP_CTX_02_02] [SP_CTX_02_11] [SP_CTX_02_19] [SP_CTX_02_32]
// The static metadata of the mod's tools and its command: names,
// descriptions and JSON schemas. The limits they name come from the
// constants that enforce them; ADVISED_TEXT is advice, never enforced. Pure data; register.ts registers it (audit
// PL_AUD_CTX, CF-20).
import { ADVISED_TEXT, LIST_COUNT, MAX_FULL_ROW, MAX_KEEP, MAX_LIST_COUNT, MAX_QUEUE_EDITS, MAX_TEXT, ROW_WINDOW } from './edits'
import { MAX_NOTE, MAX_NOTES, MAX_REMIND } from './notes'
import { DEFAULT_RESUME, MAX_DOCUMENT } from './queue'
import { HELPER_TOOL, MARK, RECALL_TOOL } from './rows'
import { MAX_STAGE_NAME, SKILL } from './stages'
import { MAX_ASK_FOLDS, MAX_RECALL_CHARS } from './folds'
import { HELP_MAX_PARTS, HELP_PART_CHARS } from './ask'
import { HELP_MODEL, MAX_QUESTION } from './helper'
import { MAX_ERRANDS, MAX_SIZE_TOKENS } from './errands'
import { MAX_STATE_ITEM, MAX_STATE_ITEMS, STATE_KINDS } from './state'
import { MAX_TAGS } from './tags'
import { MAX_TITLE } from './title'
import { MAX_RESOURCES, RESOURCE_CALL_MAX, RESOURCE_HOW_MAX, RESOURCE_PATH_MAX, RESOURCES_PER_CALL } from './resources'
import { ENV_COMMAND_NAME, ENV_SKILL_KEY } from './environment'

export const PLUGIN = 'context-editor'
export const LIST = 'context_list'
export const EDIT = 'context_edit'
export const TAG = 'context_tag'
export const HANDOFF = 'context_handoff'
export const NOTE = 'context_note'
// [SP_FOLD_01_06] RECALL_TOOL
export const RECALL = RECALL_TOOL
// [SP_HELP_02_02] the seventh tool
export const HELPER = HELPER_TOOL

// [SP_CTX_02_01] At most MAX_DESCRIPTION chars (the host cuts the rest).
export const LIST_DESCRIPTION = `List this conversation's rows OLDEST FIRST, a page at a time: indexes, sizes, tool_use ids (with their call alias, e.g. (c3)), media, flags (* already edited, ! large, @ has media; ~ after tool_use/tool_result: a reproducible Read, Grep or Glob pair), stage marks ([stage ▶ name] or [task ▶ name] the first row of each open region; [block ▶ name] .. [block end] the last closed block), tags ([pin], [state], [disposable: note], [disposable #a..#b: note] on a range's first row, [review: reason]; a bare [review] is from an older version) and your notes ([n3]; a range [n3 #a..#b]), whose full text comes in a "Notes:" block below the page ("Notes elsewhere" names those on other rows). Indexes are positions in this listing: call it right before ${EDIT}, ${TAG} or ${NOTE} by index.

The header gives one size, the conversation in tokens from the telemetry (else a calibrated estimate), then context telemetry: the size without the fixed part (system prompt, tools, skills, memory), the window, the open stage and the last closed block ("Last block #a..#b") with their sizes, the cleanup candidates by reason with their rows, and, when there is something to show, the effect of applications and your state slot. Row sizes stay in chars. "count":0 gives that header alone, without rows; it does not renew the indexes. {"index":12,"full":true} shows row #12 whole (e.g. to check a summary before reading the archive). Only the latest ${ROW_WINDOW} rows are visible. {"rules":true} gives the curation rules; {"folds":true} lists the folds (fold records with their ids), newest first; {"resources":true} the skills in context and the resources you named.`

const LIST_SCHEMA = {
  type: 'object',
  properties: {
    from: { type: 'integer', description: 'Index of the first row to list (default 0, the oldest).' },
    count: { type: 'integer', description: `How many rows to list (default ${LIST_COUNT}, at most ${MAX_LIST_COUNT}); 0 gives the header with the context telemetry alone.` },
    index: { type: 'integer', description: 'With "full": true, the row to show whole.' },
    full: {
      type: 'boolean',
      description: `Show the row "index" whole (up to ${MAX_FULL_ROW} chars), e.g. to check a summary before reading an archive; from and count are ignored.`,
    },
    rules: {
      type: 'boolean',
      description: 'true: return the curation rules (lessons from failures, corrections, quoting, the state op, host rows) in place of the listing; takes no other parameter.',
    },
    folds: {
      type: 'boolean',
      description: 'true: return the list of folds (id, kind, what was folded, turn, size, the fold it lies inside) in place of the rows, newest first; only "from" and "count" may go with it, to page the list.',
    },
    // [SP_CTX_02_78]
    resources: {
      type: 'boolean',
      description: 'true: return, in place of the rows, the skills whose text stands in the context and the resources you named, each with whether its text is still in the context or the call that opens it again; takes no other parameter.',
    },
  },
}

// [SP_CTX_02_78] ResourceName: how the agent names a resource; one of three forms.
const RESOURCE_NAME = {
  description: `A resource still in force: a rule or instruction you read from a file, a part of a file, or anything else your work goes by. One of: the call whose result it is, a file (a path relative to the project root or absolute, with "lines" for a part), or words. Skills are recorded by the mod itself. The register holds at most ${MAX_RESOURCES} resources; a full one answers RESOURCES_FULL.`,
  oneOf: [
    {
      type: 'object',
      properties: {
        call: { type: 'string', maxLength: RESOURCE_CALL_MAX, description: `A tool call by its tool_use_id or alias "cN" (at most ${RESOURCE_CALL_MAX} chars): its result is the resource (a Read gives a file entry with its path and range).` },
        how: { type: 'string', maxLength: RESOURCE_HOW_MAX, description: `What it is and how to get it again, one line of at most ${RESOURCE_HOW_MAX} chars; default: the call's input.` },
      },
      required: ['call'],
    },
    {
      type: 'object',
      properties: {
        path: { type: 'string', maxLength: RESOURCE_PATH_MAX, description: `The file, its path at most ${RESOURCE_PATH_MAX} chars with the project root before a relative one; it need not have been read in this session.` },
        lines: { type: 'string', pattern: '^[1-9][0-9]*-[1-9][0-9]*$', description: 'A part of the file: "<first line>-<last line>".' },
      },
      required: ['path'],
    },
    { type: 'object', properties: { other: { type: 'string', maxLength: RESOURCE_HOW_MAX, description: `What it is and how to open it again, one line of at most ${RESOURCE_HOW_MAX} chars.` } }, required: ['other'] },
  ],
}

// [SP_CTX_02_02] At most MAX_DESCRIPTION chars, by the priorities of the spec.
export const EDIT_DESCRIPTION = `Edit your own earlier context to free space: replace tool outputs you have processed (screenshots, documents too), dead-end steps and wrong conclusions with summaries.

Edits apply when your turn ends: after this call, end your turn with a one-line status. The session then resumes by itself with "resume_prompt" unless "resume" is false; in a /compact turn only on "resume": true or "resume_prompt".

Ops (items of "edits"; every field shown is required):
- {"op":"summarize","tool_use_id" or "ref","summary"}: replace one tool result, with any image or document in it, by your summary of what mattered (describe the media too). Parallel calls in one result row: summarize those with media together.
- {"op":"drop","tool_use_id", "ref" or "host"}: remove a useless call and its result, or a host row.
- {"op":"collapse","from_index","to_index","summary"}: replace rows from_index..to_index (of ${LIST}) with one summary; never part a tool call from its result.
- {"op":"rewrite","index","text"}: replace the text of your assistant text row (no tool calls in it).
- {"op":"describe","index","description"}: replace the image, document or pasted text in a prompt row of the person (@ in ${LIST}) by your description; the typed text stays.
- {"op":"state","changes"}: change the items of your state slot; the apply rebuilds the slot's text from them.

A [pin] target cannot be edited; remove the pin with ${TAG} first. A row tagged [state] changes only by a rewrite, or by the state op once it has items. A collapse goes round both.

Originals are archived: ${RECALL} unfolds a (fold fN; …) record, Read an older one. Summaries keep every fact, number, URL and source you still need.

Compress a finished stage's block into a stage record. A collapse archives the person's messages in its range: put what is in force into your summary or list those rows in "keep". Usually keep the rules and skills in force verbatim. Batch edits in one call (see "keep_cache"). Record template and guide: skill ${PLUGIN}:${SKILL}.`

// [SP_CTX_01_02] [SP_CTX_02_17] A call alias; exactly one of it and tool_use_id.
// [SP_CTX_02_69] the paragraph about refs lives here, not in EDIT_DESCRIPTION
const REF = {
  type: 'string',
  description: `Instead of tool_use_id: a call alias "cN" from the "${MARK} id cN" line after a call's result, or "last" for your latest call (context_* calls do not count); no ${LIST} needed.`,
}

// [SP_FOLD_02_04] The person's rows a collapse leaves in place; the details
// live here, not in EDIT_DESCRIPTION ([SP_CTX_02_69]).
const KEEP = {
  type: 'array',
  maxItems: MAX_KEEP,
  items: { type: 'integer' },
  description: `Optional: indexes (from ${LIST}) of the person's message rows inside the range that stay verbatim beside the record; the rest of the range, the person's other messages too, goes into the archive. The first row of the conversation cannot be replaced: list it here or start after it.`,
}

// [SP_CTX_01_30] [SP_CTX_02_61] A host row by its id; the details live here,
// not in EDIT_DESCRIPTION ([SP_CTX_02_69]).
const HOST = {
  type: 'string',
  description: `Instead of tool_use_id or ref: the id of a host row (an expanded skill, a subagent's report) from the "Host rows" list of ${LIST}. The row before it comes back without its handle.`,
}

// [SP_CTX_01_02] [SP_CTX_DEC_47] A summary, text or description: the
// length it is advised, never refused.
const TEXT = {
  type: 'string',
  description: `Recommended: at most ${ADVISED_TEXT} chars; it stays in every later request.`,
}

// [SP_CTX_01_30] [SP_CTX_02_67] The changes of a state edit; the details
// live here, not in EDIT_DESCRIPTION ([SP_CTX_02_69]).
const CHANGES = {
  type: 'array',
  minItems: 1,
  maxItems: MAX_STATE_ITEMS,
  description: `Changes of your state slot's items, in order. An item's id (p3) is in the slot's text; an item added in this batch gets its id when the batch applies. Text: one line, at most ${MAX_STATE_ITEM} chars; at most ${MAX_STATE_ITEMS} items. Mark an item that proved harmful or outdated rather than removing it.`,
  items: {
    oneOf: [
      { type: 'object', properties: { do: { const: 'add' }, kind: { enum: [...STATE_KINDS] }, text: { type: 'string' } }, required: ['do', 'kind', 'text'] },
      { type: 'object', properties: { do: { const: 'set' }, id: { type: 'string' }, text: { type: 'string' } }, required: ['do', 'id', 'text'] },
      { type: 'object', properties: { do: { const: 'mark' }, id: { type: 'string' }, as: { enum: ['harmful', 'outdated'] } }, required: ['do', 'id', 'as'] },
      { type: 'object', properties: { do: { enum: ['unmark', 'remove'] }, id: { type: 'string' } }, required: ['do', 'id'] },
    ],
  },
}

const EDIT_SCHEMA = {
  type: 'object',
  properties: {
    edits: {
      type: 'array',
      minItems: 1,
      maxItems: MAX_QUEUE_EDITS,
      items: {
        oneOf: [
          { type: 'object', properties: { op: { const: 'summarize' }, tool_use_id: { type: 'string' }, summary: TEXT }, required: ['op', 'tool_use_id', 'summary'] },
          { type: 'object', properties: { op: { const: 'summarize' }, ref: REF, summary: TEXT }, required: ['op', 'ref', 'summary'] },
          { type: 'object', properties: { op: { const: 'drop' }, tool_use_id: { type: 'string' } }, required: ['op', 'tool_use_id'] },
          { type: 'object', properties: { op: { const: 'drop' }, ref: REF }, required: ['op', 'ref'] },
          { type: 'object', properties: { op: { const: 'drop' }, host: HOST }, required: ['op', 'host'] },
          {
            type: 'object',
            properties: { op: { const: 'collapse' }, from_index: { type: 'integer' }, to_index: { type: 'integer' }, summary: TEXT, keep: KEEP },
            required: ['op', 'from_index', 'to_index', 'summary'],
          },
          { type: 'object', properties: { op: { const: 'rewrite' }, index: { type: 'integer' }, text: TEXT }, required: ['op', 'index', 'text'] },
          { type: 'object', properties: { op: { const: 'describe' }, index: { type: 'integer' }, description: TEXT }, required: ['op', 'index', 'description'] },
          { type: 'object', properties: { op: { const: 'state' }, changes: CHANGES }, required: ['op', 'changes'] },
        ],
      },
    },
    // [SP_CTX_02_02] after a finished request a resumed turn only reported (live run of phase 37)
    resume: {
      type: 'boolean',
      description: "Resume the session after this batch applies (default true). Pass false when the person's request is finished: the resumed turn would have nothing left to do.",
    },
    resume_prompt: { type: 'string', description: `What the resumed turn is told (default: "${DEFAULT_RESUME}"); a non-empty one also resumes the batch, unless this call passes "resume": false.` },
    keep_cache: {
      type: 'boolean',
      description:
        'Keep the prompt cache up to the first edit (default false): cheaper when the earliest edit is within your last few calls and you end the turn soon.',
    },
    // [SP_HELP_02_10] [SP_HELP_02_11]
    defer: {
      type: 'boolean',
      description:
        'Defer this call\'s edits as a batch (default false): no apply is planned for them; they apply with a later apply that rewrites the cache from no later a point, when the cache turns cold in idle, or in a handoff. resume, resume_prompt and keep_cache are ignored with it.',
    },
    // [SP_CTX_02_78]
    resources: {
      type: 'array',
      maxItems: RESOURCES_PER_CALL,
      description: `Optional: 1..${RESOURCES_PER_CALL} resources still in force whose text these edits take (the register holds at most ${MAX_RESOURCES}; a full one answers RESOURCES_FULL). The apply report then lists each that went, with the call to open it again. Handled after the edits; an error here rejects no edit.`,
      items: RESOURCE_NAME,
    },
  },
  required: ['edits'],
}

// [SP_CTX_02_11] At most MAX_DESCRIPTION chars, by the priorities of the spec.
export const TAG_DESCRIPTION = `Tag rows and tool calls of this conversation and mark the stages of your work, at no token cost: tags and stages live outside it and show in ${LIST}. Call it with {"tags":[...]}, applied in order.

Targets of add and remove: exactly one of "tool_use_id" (a call with its result), "ref" (a call alias "cN" or "last") or "index" (a row in ${LIST}); a disposable range: "index" and "to", its last row.

Stages: {"op":"open","stage":"<name>"} at the start of a logical stage; its block starts with the response that opens it, or at "index". Opening a stage closes an open stage, unless "nested": true opens it inside. {"op":"open","task":"<name>"} starts a task from the person's request, closing every open region. {"op":"close"} closes the deepest region, with "task": true the task and all inside it: its result names the block's rows #a..#b, size, candidates and advice; then compress what is processed with ONE ${EDIT} (a task into a task card). A block you did not open: open with the "index" of its first row, then close, in one call.

Title: {"op":"title","text":"<topic>"} renames the session after the turn on a topic change, unless the person named it.

Kinds (op "add"):
- "pin": nothing may edit the target, not even a disposable tag's replacement. Pins are yours to set and remove.
- "disposable" + "note": once this tool closes a region or you move on from a block you marked, your note replaces the target; the original is archived. Put in it every fact you need. By index alone only your own assistant text rows.
- "review" (optional "ttl_turns"): your marker, shown after ttl_turns turns. Automatic ones carry a reason: big, search, stale (you changed the file since), superseded (a later read showed changed content), duplicate.
- "state": your one state slot, an assistant text row by "index"; change it by a rewrite of that row, or by the state op of ${EDIT} once it has items; a new state tag moves it.

A new tag on a target replaces the old one; "remove" drops it. Guide: skill ${PLUGIN}:${SKILL}.`

const TAG_TARGET = {
  tool_use_id: { type: 'string', description: 'Target: a tool call and its result.' },
  ref: { type: 'string', description: `Target: a tool call by its alias "cN" (from a "${MARK} id cN" line) or "last", your latest call (context_* calls do not count).` },
  index: { type: 'integer', description: `Target: a row index from ${LIST}.` },
}

const TAG_SCHEMA = {
  type: 'object',
  properties: {
    tags: {
      type: 'array',
      minItems: 1,
      maxItems: MAX_TAGS,
      items: {
        oneOf: [
          { type: 'object', properties: { op: { const: 'add' }, kind: { const: 'pin' }, ...TAG_TARGET }, required: ['op', 'kind'] },
          {
            type: 'object',
            properties: {
              op: { const: 'add' },
              kind: { const: 'disposable' },
              ...TAG_TARGET,
              to: { type: 'integer', description: 'With "index": the last row of a range, included; the range holds every tool call with its result.' },
              note: { type: 'string', maxLength: MAX_TEXT },
            },
            required: ['op', 'kind', 'note'],
          },
          { type: 'object', properties: { op: { const: 'add' }, kind: { const: 'review' }, ...TAG_TARGET, ttl_turns: { type: 'integer', minimum: 1 } }, required: ['op', 'kind'] },
          {
            type: 'object',
            properties: { op: { const: 'add' }, kind: { const: 'state' }, index: { type: 'integer', description: `Your assistant text row from ${LIST} that holds the state.` } },
            required: ['op', 'kind', 'index'],
          },
          { type: 'object', properties: { op: { const: 'remove' }, ...TAG_TARGET }, required: ['op'] },
          {
            type: 'object',
            properties: {
              op: { const: 'open' },
              stage: { type: 'string', maxLength: MAX_STAGE_NAME, description: 'The name of the stage.' },
              nested: { type: 'boolean', description: 'With "stage": open it inside the open region instead of closing that one.' },
              index: { type: 'integer', description: `The first row of its block, from ${LIST}; default: the response that opens it.` },
            },
            required: ['op', 'stage'],
          },
          {
            type: 'object',
            properties: {
              op: { const: 'open' },
              task: { type: 'string', maxLength: MAX_STAGE_NAME, description: 'The name of the task: the outermost region, from the person\'s request; every open region closes first.' },
              index: { type: 'integer', description: `The first row of its block, from ${LIST}; default: the response that opens it.` },
            },
            required: ['op', 'task'],
          },
          { type: 'object', properties: { op: { const: 'close' }, task: { type: 'boolean', description: 'true: close the task and every region inside it.' } }, required: ['op'] },
          {
            type: 'object',
            properties: { op: { const: 'title' }, text: { type: 'string', maxLength: MAX_TITLE, description: 'The session title: the topic of the task, one line.' } },
            required: ['op', 'text'],
          },
          // [SP_CTX_02_78]
          { type: 'object', properties: { op: { const: 'resource' }, add: RESOURCE_NAME }, required: ['op', 'add'] },
          {
            type: 'object',
            properties: { op: { const: 'resource' }, remove: { type: 'string', description: 'The id of a resource you named, e.g. "r2": it leaves the register.' } },
            required: ['op', 'remove'],
          },
        ],
      },
    },
  },
  required: ['tags'],
}

// [SP_CTX_02_32] At most MAX_DESCRIPTION chars.
export const NOTE_DESCRIPTION = `Add and remove your own service notes on rows, row ranges and tool calls of this conversation, at no token cost: notes live outside the conversation and change or protect nothing; a target may have several. Call it with {"notes":[...]}; the requests apply in order.

Add: {"op":"add","text":"..."} with a target as in ${TAG} (exactly one of "tool_use_id", "ref" or "index"; a range: "index" and "to"), and optionally "remind_in_turns": N for one reminder after N completed turns, delivered with the result of your next tool call (any tool but ${EDIT} and ${HANDOFF}). Remove: {"op":"remove","id":"n3"}.

Notes show in ${LIST} ([n3] on their rows, the full text below the page) and in the result of a stage close. A note moves to the row that replaced its row and goes with a removed row. Use them to mark what to drop or compress later and how, to remind yourself to come back to an output, or to link rows.`

const NOTE_SCHEMA = {
  type: 'object',
  properties: {
    notes: {
      type: 'array',
      minItems: 1,
      maxItems: MAX_NOTES,
      items: {
        oneOf: [
          {
            type: 'object',
            properties: {
              op: { const: 'add' },
              text: { type: 'string', maxLength: MAX_NOTE, description: 'The note.' },
              ...TAG_TARGET,
              to: { type: 'integer', description: 'With "index": the last row of a range, included.' },
              remind_in_turns: { type: 'integer', minimum: 1, maximum: MAX_REMIND, description: 'One reminder after this many completed turns.' },
            },
            required: ['op', 'text'],
          },
          { type: 'object', properties: { op: { const: 'remove' }, id: { type: 'string', description: 'The id of the note, e.g. "n3".' } }, required: ['op', 'id'] },
        ],
      },
    },
  },
  required: ['notes'],
}

// [SP_CTX_02_19]
export const HANDOFF_DESCRIPTION = `Move this conversation into a new session and continue there, so a cleaned context survives --resume.

mode "transcript" (default): this session is cleared and the new one is seeded with the conversation as you see it now, with the edits you queued with ${EDIT} applied, tool calls and results kept; images and documents come along as files named in their results (open them with Read). On any failure the "document" way is used.
mode "document": the new session starts from "document", your handoff text (the person's task and constraints verbatim, decisions in force, facts, numbers, paths, open questions, the next step), sent as its first prompt; without it the mod asks the model for one. Give "document" with "transcript" too, as the fallback.

It runs when your turn ends: after this call, end your turn at once with a one-line status. Unless "resume" is false, the new session goes on with "resume_prompt" (default: "${DEFAULT_RESUME}").`

const HANDOFF_SCHEMA = {
  type: 'object',
  properties: {
    mode: { type: 'string', enum: ['transcript', 'document'], description: 'How to build the new session (default "transcript").' },
    document: { type: 'string', maxLength: MAX_DOCUMENT, description: 'Your handoff document: the start of a "document" session, the fallback of a "transcript" one.' },
    resume: { type: 'boolean', description: 'Continue in the new session at once (default true).' },
    resume_prompt: { type: 'string', maxLength: MAX_TEXT, description: 'What the new session is told to continue with.' },
  },
}

export type ToolSpec = { name: string; description: string; inputSchema: Record<string, unknown>; isDeferred: false }

// The tools in the order the session start registers them.
// [SP_FOLD_02_02] At most MAX_DESCRIPTION chars.
export const RECALL_DESCRIPTION = `Recall one level of a fold into the end of the conversation. A fold is the record your earlier edit left in the place of what it replaced, "(fold fN; original: <path>; …)": a summarized output, a collapsed range, a described medium. The result holds the rows that fold replaced, as its archive keeps them: your own earlier messages and tool outputs. An inner fold shows as its record; recall it by its own id. A level over ${MAX_RECALL_CHARS} chars comes back as its contents (row numbers, sizes, first words): call again with "from" and "count".

A recalled level is temporary: once the stage you recalled it in is closed, your next batch of edits replaces it with a one-line trace; the fold record stays and can be recalled again. To keep what you took from it, write it into your stage record, or summarize the recall's own call by its tool_use_id (from ${LIST}): your summary stays in the trace.

Use it when a fold record names something you need verbatim. ${LIST} with {"folds":true} lists the folds.`

const RECALL_SCHEMA = {
  type: 'object',
  properties: {
    fold: { type: 'string', description: 'The id from a fold record, e.g. "f3".' },
    from: { type: 'integer', description: 'The row of the level to start from (default 0).' },
    count: { type: 'integer', description: 'How many rows of the level to give (default: to its end).' },
  },
  required: ['fold'],
}

// [SP_HELP_02_02] At most MAX_DESCRIPTION chars; [PL_HELP_DEC_03] only the
// operations that work: phase 1 opens "ask"; phase 5 adds the pointer to
// `defer`, which IdleRun makes true; phase 7 the errands, phase 8 `wake`.
export const HELPER_DESCRIPTION = `Ask the mod's helper about your folds, or set errands the mod runs when a condition on the context holds.
op "ask": a helper model (${HELP_MODEL}, outside this conversation: no turn, no row) reads the levels of the folds you name (ids from their fold records; up to ${MAX_ASK_FOLDS} folds and ~${(HELP_MAX_PARTS * HELP_PART_CHARS) / 1000}k chars in all) and answers your question. Only quotes the mod finds verbatim in the archive reach you, each marked whose it is; the helper's reading is not your own text, so weigh it as external. It takes seconds and a few cents per ~${HELP_PART_CHARS / 1000}k chars. The pair stays until the region you asked in closes; then the mod returns it. Use ${RECALL} when you need the whole level.
op "errand_add": when (turns: n turns from now; size: the request, fixed part included, reaches n tokens; cold: the prompt cache expired in an idle of over an hour, seen by the mod's idle timer, or by the next prompt when the timer is gone, and an apply then rewrites the re-warmed cache like any; closed: a region closes, or the one named) → action (remind: your text; ask: the helper answers your question about folds then; apply: apply your deferred edits). The result reaches you with your next tool result or the next prompt. wake: true lets an errand that fires while the session is idle send a prompt that starts a turn: a full request, on a cold cache a write of the whole context.
op "errand_list"; op "errand_remove" with id.
To defer an edit batch until the cache is cold, pass defer: true to ${EDIT}.`

const HELPER_SCHEMA = {
  type: 'object',
  properties: {
    op: { type: 'string', enum: ['ask', 'errand_add', 'errand_list', 'errand_remove'], description: 'The operation.' },
    folds: { type: 'array', items: { type: 'string' }, description: `ask, and errand_add with action "ask": the fold ids, from their fold records, e.g. ["f3"]; 1..${MAX_ASK_FOLDS}.` },
    question: { type: 'string', description: `ask, and errand_add with action "ask": your question about what those folds hold; up to ${MAX_QUESTION} chars.` },
    when: { type: 'string', enum: ['turns', 'size', 'cold', 'closed'], description: 'errand_add: the condition.' },
    n: { type: 'integer', description: `errand_add: turns 1..${MAX_REMIND}; size: tokens above the request's size now, up to ${MAX_SIZE_TOKENS}.` },
    name: { type: 'string', description: `errand_add with when "closed": the region's name, 1..${MAX_STAGE_NAME} chars; absent: any close.` },
    action: { type: 'string', enum: ['remind', 'ask', 'apply'], description: 'errand_add: what the mod does when the condition holds.' },
    text: { type: 'string', description: `errand_add with action "remind": your text, 1..${MAX_NOTE} chars.` },
    wake: { type: 'boolean', description: 'errand_add: wake you with a prompt if it fires while the session is idle (default false).' },
    id: { type: 'string', description: `errand_remove: the errand's id, e.g. "e1"; at most ${MAX_ERRANDS} errands are set.` },
  },
  required: ['op'],
}

export const TOOLS: readonly ToolSpec[] = [
  { name: LIST, description: LIST_DESCRIPTION, inputSchema: LIST_SCHEMA, isDeferred: false },
  { name: EDIT, description: EDIT_DESCRIPTION, inputSchema: EDIT_SCHEMA, isDeferred: false },
  { name: TAG, description: TAG_DESCRIPTION, inputSchema: TAG_SCHEMA, isDeferred: false },
  { name: HANDOFF, description: HANDOFF_DESCRIPTION, inputSchema: HANDOFF_SCHEMA, isDeferred: false },
  { name: NOTE, description: NOTE_DESCRIPTION, inputSchema: NOTE_SCHEMA, isDeferred: false },
  { name: RECALL, description: RECALL_DESCRIPTION, inputSchema: RECALL_SCHEMA, isDeferred: false },
  { name: HELPER, description: HELPER_DESCRIPTION, inputSchema: HELPER_SCHEMA, isDeferred: false },
]

// [SP_CTX_02_20] The person's command.
export const HANDOFF_COMMAND = {
  name: 'handoff',
  description: 'Move this conversation into a new session: cleaned transcript, or a handoff document',
  argumentHint: '[document|cancel]',
}

// [SP_ENV_02_11] The person's refresh of the environment overview.
export const ENV_COMMAND = {
  name: ENV_COMMAND_NAME,
  description: `Refresh the environment overview of skill ${ENV_SKILL_KEY} now`,
}
