// [SP_SESS_01_05] The constants of the session view part: one home for each (rule STRUCT-01). The starting
// numbers of time thresholds are confirmed or changed by the live run of the plan (PL_SESS phase 11).

import { FORM_VALUE_MAX, MAX_SOURCE_CHARS, PROJECT_RUN_MS } from '../constants'
import type { AgentId, Stage } from './types'
import type { ViewTone } from './viewdata'

/** [SP_SESS_01_01] The AgentId of the main agent. */
export const MAIN: AgentId = 'main'

/** [SP_SESS_01_14] The sign of a stage's state by its status (the data and the stage band read it). */
export const STAGE_SIGN: Readonly<Record<Stage['status'], string>> = {
  planned: '○', running: '●', done: '✓', skipped: '↷', failed: '✕',
}

/** [SP_SESS_01_13] The tone of a stage, and of an attempt, by its status. */
export const STAGE_TONE: Readonly<Record<Stage['status'], ViewTone>> = {
  planned: 'normal', running: 'active', done: 'done', skipped: 'muted', failed: 'error',
}

/** [SP_SESS_03_02] Version of the vocabulary of presentation components and the source catalog. */
export const SESSION_VOCAB_VERSION = '1'
/** [SP_SESS_03_02] Version of the state files `sess/view.json`, `sess/measure.json`, `sess/requests.json`. */
export const STATE_VERSION = 1

/** Least gap between writes of `page/session.json`, ms. */
export const SNAPSHOT_MIN_MS = 500
/** Least gap between writes of `measure.json`, ms. */
export const MEASURE_SAVE_MS = 2_000
/** How often the mod checks the change times of `.session-view/`, ms. */
export const LAYOUT_POLL_MS = 2_000
/** A gap without measurement shorter than this is not marked, ms. */
export const GAP_MIN_MS = 60_000
/** One minute, ms. */
export const MINUTE_MS = 60_000
/** [SP_SESS_02_03] [SP_SESS_DEC_55] An attempt shorter than this, with no work of its own, shares the time of the one before it, ms. */
export const SHARED_MS = 10_000
/** [SP_SESS_02_35] The used percent of a plan's limit window from which the header draws it in the tone `warn`. */
export const LIMIT_WARN_PERCENT = 90
/** [SP_SESS_02_35] The age of the limits' measurement from which the header names its moment, ms. */
export const LIMIT_STALE_MS = 900_000
/** [SP_SESS_02_35] A moment nearer than this is a clock time, a farther one a date; also the longest delay of the limits' timer, ms. */
export const LIMIT_CLOCK_MS = 86_400_000
/**
 * [SP_SESS_02_05] [SP_SESS_DEC_52] [C_SESS_DEC_35] Work time (the person's waits left out) without the keeper's open
 * plan (none, or finished) from which the mod reminds the keeper to declare one, ms.
 */
export const KEEPER_STALE_MS = 600_000
/** [SP_SESS_02_05] Least gap between reminders «no plan», ms. */
export const REMIND_EVERY_MS = 900_000
/** [SP_SESS_02_05] [SP_SESS_DEC_52] Least gap from the last reminder to a reminder by events, ms. */
export const EVENT_REMIND_MS = 60_000
/** [SP_SESS_01_08] The keeper's events waiting for a reminder, kept in the module's memory. */
export const KEEPER_EVENTS_MAX = 5
/** [SP_SESS_02_02] [SP_SESS_DEC_51] The newest notes in the answer of `state`. */
export const STATE_NOTES = 8
/** [SP_SESS_02_02] The notes of a stage in the answer of `state` with a stage. */
export const STATE_STAGE_NOTES = 20
/** [SP_SESS_02_02] The items of the running stage in the answer of `state` without a stage. */
export const STATE_ITEMS = 20
/** [SP_SESS_02_02] Characters of the answer of `state`: a longer one drops the oldest notes, then closed items. */
export const STATE_MAX = 8000
/** Least gap between narrator calls, ms. */
export const NARRATOR_MIN_MS = 20_000
/** How long the mod waits for the narrator's answer, ms. */
export const NARRATOR_TIMEOUT_MS = 30_000
/**
 * Notes in one narrator call: with a plan and notes, the largest answer stays within NARRATOR_MAX_TOKENS
 * (spike: 46–102 output tokens per retold note, 285–661 for a plan with notes).
 */
export const NARRATOR_BATCH = 8
/**
 * Output tokens of one narrator answer (`maxTokens`; the host's default is 1024): NARRATOR_BATCH retellings and
 * a plan with notes, and at ~100 tokens/s still within NARRATOR_TIMEOUT_MS.
 */
export const NARRATOR_MAX_TOKENS = 2500
/** Characters of one note's retelling. */
export const RETELL_MAX = 400
/** Main-agent tool calls after which the narrator makes a plan from events. */
export const EVENTS_PLAN_AFTER = 3
/** «Being worked on now»: age of an object's last mark in the active stage, ms. */
export const FOCUS_HOT_MS = 180_000
/** Marks kept in the log for the time scale. */
export const FOCUS_RECENT = 500
/** Paths in the group «outside the map». */
export const OUTSIDE_PATHS = 200
/** Stages in the band before it collapses. */
export const STAGE_BAND_MAX = 7
/** Rows of stages in the stage list before it folds. */
export const STAGE_LIST_MAX = 12
/** [SP_SESS_02_26] Lines of a folded stage's description in the stage list. */
export const STAGE_DESC_LINES = 2
/** [SP_SESS_01_14] Lines of the task's goal in the task header. */
export const GOAL_LINES = 2
/** [SP_SESS_02_30] Characters of an action note. */
export const ACTION_MAX = 80
/** [SP_SESS_02_30] Characters of a search pattern in the mod's label of a call. */
export const ACTION_ARG_MAX = 40
/** [SP_SESS_02_30] Action notes kept in the measurement; the oldest go first. */
export const ACTIONS_KEPT = 200
/** [SP_SESS_01_21] Keys in the list `read` or `changed` of one FileUse. */
export const USE_FILES = 2000
/** [SP_SESS_01_21] Distinct tool names in `MainUse.kinds`; the calls of further names count under OTHER_KIND. */
export const USE_KINDS = 40
export const OTHER_KIND = 'other'
/** [SP_SESS_01_21] Skill names in one list, and the characters of one name (a longer one is cut). */
export const USE_SKILLS = 30
export const SKILL_NAME_MAX = 80
/** [SP_SESS_01_21] The host's tool an agent opens a skill with: its home is the core's constants (rule STRUCT-01). */
export { SKILL_TOOL } from '../constants'
/** [SP_SESS_01_21] Records of `ViewState.ends`, and card texts in the module's memory. */
export const ENDS_KEPT = 100
/** [SP_SESS_01_21] Tool names in a cell of a card's row (the task's line shows twice as many); the rest is «+N». */
export const CARD_KINDS = 5
/** [SP_SESS_01_21] Rows of subagents in a stage of the card; the rest is one row «N more» with their sums. */
export const CARD_AGENTS = 12
/** [SP_SESS_01_21] Characters of an agent's or a stage's name in the card. */
export const CARD_NAME_MAX = 40
/** [SP_SESS_02_30] Action notes in the trail of the running stage. */
export const ACTION_TRAIL = 6
/** [SP_SESS_01_14] Agent lines of the «now» line. */
export const NOW_LINES = 4
/** [SP_SESS_02_29] Stages of a subagent's plan. */
export const AGENT_STAGES_MAX = 12
/** [SP_SESS_02_29] Subagents' plans kept in the state; the one updated longest ago goes. */
export const AGENT_PLANS_KEPT = 50
/** [SP_SESS_02_05] Calls of a subagent without a plan after which the mod reminds it once to declare one. */
export const AGENT_PLAN_AFTER = 3
/** [SP_SESS_02_05] Subagents already reminded; the oldest go first. */
export const AGENT_HINTS_KEPT = 200
/** [SP_SESS_02_32] A subagent's notes in its unfolded node of the agent tree. */
export const AGENT_NOTES_SHOWN = 8
/** [SP_SESS_01_13] Characters of a subagent's description when it names the subagent (`agentName`) for want of a type. */
export const AGENT_NAME_MAX = 24
/** [SP_SESS_02_32] Characters of an agent's id in the page's event `sess.agentopen`. */
export const AGENT_ID_MAX = 200
/** [SP_SESS_02_31] [SP_SESS_DEC_41] The period of the blinking dot on the page (the page's CSS spells it out). */
export const BLINK_PERIOD_MS = 1_200
/** Units of a chapter segment below which only the anchor stage (the running one, else the first planned, else the last) keeps its label. */
export const CHAPTER_LABEL_MIN = 84
/** [SP_SESS_01_14] The newest focus marks `Timeline(kind: focus)` draws. */
export const FOCUS_MARKS_DRAWN = 200
/** Stages in a plan. */
export const MAX_STAGES = 40
/** Items in one stage. */
export const MAX_ITEMS = 50
/** Notes in the state; the oldest go first. */
export const MAX_NOTES = 500
/** Title of a task, a stage, an item, characters. */
export const TITLE_MAX = 120
/** Goal of a task and a stage, characters. */
export const GOAL_MAX = 300
/** A note, a return's reason, characters. */
export const NOTE_MAX = 300
/** Objects in the project map file. */
export const MAX_MAP_OBJECTS = 1_000
/** Links in the project map file. */
export const MAX_MAP_LINKS = 2_000
/** Objects of the task map. */
export const MAX_TASK_OBJECTS = 100
/** Links of the task map. */
export const MAX_TASK_LINKS = 200
/** [SP_SESS_02_24] Rows of the map's tree past which it also folds the session objects that were only read or named. */
export const MAP_ROWS_MAX = 30
/** [SP_SESS_02_24] Rows of closed root groups in the tree and the tiles of the map. */
export const MAP_CLOSED_MAX = 8
/** [SP_SESS_02_24] Tiles of untouched objects per group in the tiles of the map. */
export const MAP_TILES_IDLE_MAX = 12
/** [SP_SESS_02_24] Agent colours in a row of the map's tree (a tile shows two). */
export const MAP_AGENT_DOTS = 3
/** [SP_SESS_02_25] The skill of making the project map, as the hint to the keeper names it. */
export const MAP_SKILL = 'visual:project-map'
/**
 * [SP_SESS_02_34] [C_SESS_DEC_35] The skill of keeping the session plan, as the tool's description, the keeper's
 * brief line and the reminder «no plan» name it; its folder under `skills/` is the part after the colon.
 */
export const PLAN_SKILL = 'visual:session-plan'
/** Bytes of the project map file. */
export const MAP_FILE_MAX = 1_048_576
/** Files in the git listing for the mark «no match». */
export const MAP_FILES_MAX = 50_000
/** Time limit of one process of a map read (`realpath`, `git ls-files`, `grep`), ms. */
export const MAP_RUN_MS = PROJECT_RUN_MS
/** Steps of the glob tests of one «no match» pass of a map read (≈1 s at worst); past it «no match» is off. */
export const MAP_MATCH_WORK = 10_000_000
/** Open offers. */
export const MAX_OPEN_OFFERS = 5
/** An offer's question, characters. */
export const QUESTION_MAX = 300
/** An option's label, characters. */
export const OPTION_MAX = 120
/** The free text of a request, characters (= FORM_VALUE_MAX of SP_VIS). */
export const FREE_TEXT_MAX = FORM_VALUE_MAX
/** Requests in the mod's queue. */
export const MAX_HELD_REQUESTS = 10
/** Requests in the log; the oldest finished go first. */
export const REQUESTS_KEPT = 100
/** Requests in the page snapshot. */
export const REQUESTS_SHOWN = 20
/** Main-agent turns after which a submitted, untaken request counts as lost. */
export const REQUEST_STALE_TURNS = 3
/** How long the mod waits for a turn after an idle submit before the request counts as lost, ms. */
export const REQUEST_START_MS = 30_000
/** Closed offers and dialogs kept in the state. */
export const CLOSED_KEPT = 20
/** [SP_SESS_02_22] The part of the `tool.call` hook's own budget a dialog's open step leaves unused, ms. */
export const DIALOG_OPEN_MARGIN_MS = 2_000
/** Characters of a request's `cid`. */
export const CID_MAX = 40
/** Characters of `message`, `hint` and a refusal's reason. */
export const MESSAGE_MAX = 200
/** An option's and a map object's explanation, characters. */
export const ABOUT_MAX = 200
/** A subagent's task description, characters. */
export const DESCRIPTION_MAX = 200
/** Characters of the plan-mode plan draft. */
export const PLAN_DRAFT_MAX = 8_000
/** Characters of the first turn for the narrator. */
export const FIRST_PROMPT_MAX = 1_000
/** [SP_SESS_02_04] [SP_SESS_DEC_47] How long the main agent's `turn.start` waits for the host's command list, ms. */
export const COMMAND_LIST_MS = 500
/** Narrator events between calls. */
export const NARRATOR_EVENTS = 40
/** [SP_SESS_02_04] [SP_SESS_DEC_44] Main-agent action notes since `narration.activityAt` after which the mod adds an event of actions. */
export const NARRATOR_ACTIVITY_CALLS = 15
/** [SP_SESS_DEC_44] Action texts in one event of actions. */
export const NARRATOR_ACTIVITY_MAX = 8
/** [SP_SESS_DEC_44] Told events kept in `narration.told`, the narrator's history. */
export const NARRATOR_HISTORY = 12
/** Narrator notes per call. */
export const NARRATOR_NOTES = 3
/** Minute buckets of metrics. */
export const MINUTES_KEPT = 720
/** Activity intervals. */
export const ACTIVITY_KEPT = 2_000
/** Characters of the layout file (= MAX_SOURCE_CHARS of SP_VIS). */
export const LAYOUT_MAX_CHARS = MAX_SOURCE_CHARS
/** Sections in a layout. */
export const MAX_SECTIONS = 16
/** Width of the page grid in SVG units, from which the mod computes a section's width (the working mode). */
export const PAGE_WIDTH = 1_200
/** Width of the page grid in the presentation mode: the page stretches the narrower sections, so the type is larger. */
export const PRESENTATION_WIDTH = 900
/** [SP_SESS_DEC_24] The shares of the grid width a wide section is drawn at once more, widest first: the ladder of its narrow drawings. */
export const NARROW_SHARES: readonly number[] = [0.55, 0.46, 0.365]
/**
 * [SP_SESS_DEC_24] The smallest scale the page shows a section's drawing at while it has a narrower one; a middle
 * step of the ladder is drawn for a section only when it is no wider than this share of the width before it, the
 * narrowest one whenever it is narrower than that width.
 */
export const NARROW_FIT = 0.8
/**
 * [SP_SESS_02_41] The width of a section's drawing for a phone, in rem: the last step of the ladder, drawn always, since
 * a phone never tells its width and the mod never knows one is there.
 */
export const PHONE_REM = 24
/** The gap between sections of a row, in units of the grid. */
export const SECTION_GAP = 8
/** [SP_SESS_02_33] The width of the map tab's info panel, in rem: the main panel's drawing takes the rest of the grid. */
export const MAP_INFO_REM = 40
/**
 * [SP_SESS_02_33] A map tab narrower than this, in rem (the info panel and 36 rem of map), stands its info panel under
 * the map: the map then takes the grid's whole width.
 */
export const MAP_STACK_REM = MAP_INFO_REM + 36
/**
 * [SP_SESS_02_12] [SP_SESS_DEC_41] Grid units the page shows in 1 rem in the working mode: the drawings' body type
 * (`SIZE` of the session drawers), so the grid follows the page's width and the person's font size.
 */
export const REM_UNITS = 13
/** [SP_SESS_DEC_41] The step of the grid width from the page's size, in units: small resizes keep the grid. */
export const GRID_STEP = 40
/** [SP_SESS_DEC_41] The bounds of the working grid width from the page's size, in units. */
export const GRID_MIN = 800
export const GRID_MAX = 3_200
/** [SP_SESS_02_18] [SP_SESS_DEC_41] The largest width of the page's rows an event `sess.width` carries, CSS px. */
export const PAGE_SIZE_MAX = 20_000
/** [SP_SESS_02_18] [SP_SESS_DEC_41] The bounds of the px in 1 rem an event `sess.width` carries. */
export const REM_MIN = 4
export const REM_MAX = 96

/** [SP_SESS_01_05] [SP_SESS_01_11] [SP_SESS_DEC_40] [SP_SESS_DEC_41] The bounds of `Section.height`, in grid units. */
export const SECTION_HEIGHT_MIN = 80
export const SECTION_HEIGHT_MAX = 1600
/** Characters of one section script. */
export const SCRIPT_MAX_CHARS = 60_000
/** Scripts in a layout. */
export const MAX_SCRIPTS = 8
/** Characters of a «Help» answer. */
export const HELP_MAX_CHARS = 20_000
/** Characters of the strip. */
export const STRIP_MAX = 120

