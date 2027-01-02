// [SP_VIS_01_11] Constants of the visual mod: one home for every limit and
// timing the spec names (rule STRUCT-01). Values follow the table of §01_11;
// a change here is a change of the spec first.

/** [SP_VIS_01_07] Version of the component vocabulary v1. */
export const VOCAB_VERSION = '1'

/** Description size; below 65 536, the per-string cut of a tool input in a VS Code card (plugin-hooks 93), so a card can be rebuilt from `props.input` ([SP_VIS_DEC_06]). */
export const MAX_SOURCE_CHARS = 60_000
/** Title of a visualization. */
export const MAX_TITLE = 120
/** The agent's text alternative. */
export const MAX_ALT = 2_000
/** [SP_VIS_01_11] Characters of the `show` description the model reads (plugin-hooks 14): TOOL_TEXT stays within it. */
export const TOOL_TEXT_MAX = 4_096
/** [SP_VIS_01_11] Folder and name of the picture-choice skill, `visual:<SKILL_NAME>` in the skill listing (§02_19). */
export const SKILL_NAME = 'picture-design'
/**
 * [SP_VIS_02_06] [SP_VIS_02_24] [C_VIS_DEC_24] What the agent owes a request to open the skill: the sentence that ends
 * the second line of TOOL_TEXT and stands in SKILL_ASK (rule STRUCT-01: one home for both).
 */
export const SKILL_ANSWER = 'If, having read it, you will not work by it, tell the person in your reply why and what would make you.'
/** [SP_SESS_01_21] [SP_VIS_02_24] The host's tool an agent opens a skill with; the name is the field `skill` of its input. */
export const SKILL_TOOL = 'Skill'
/**
 * The host's markup around a slash command's name in a person's row and in a turn's text (plugin-hooks 150); the one
 * home of these literals (rule STRUCT-01) for `session/text.ts` (commandOf) and `skillask.ts` (SkillOpened).
 */
export const COMMAND_NAME = '<command-name>'
export const COMMAND_NAME_END = '</command-name>'
/** Statements in one description. */
export const MAX_STATEMENTS = 400
/**
 * Expressions the validation reads after references are expanded, references included (a statement
 * used in several places counts at each). Not below MAX_SOURCE_CHARS: every expression starts at a
 * character of its own, so only a description that uses a statement more than once reaches it.
 */
export const MAX_EXPANDED_VALUES = 60_000
/** Nesting of lists and calls: in a statement (the parse) and in the expanded tree (the validation). */
export const MAX_NESTING = 64
/** Nodes of one flow. */
export const MAX_FLOW_NODES = 150
/** Edges of one flow. */
export const MAX_FLOW_EDGES = 400
/** [SP_VIS_01_11] Items of flow layouts per drawing: nodes, edges and points of long edges of each layout, a turned one again (§02_08 of visual.draw.sp.md). */
export const MAX_LAYOUT_ITEMS = 100_000
/** [SP_VIS_01_11] Work of the label search per drawing: the cells of its grid, the cells of each place it looks at, the places it makes along an edge, each test, shared out between the labels (§02_08 step 9). */
export const MAX_LABEL_TESTS = 500_000
/** [SP_VIS_01_11] Places along its edge the search tries for one label, the nearest to its home first (§02_08 step 9). */
export const MAX_LABEL_PLACES = 160
/** [SP_VIS_01_11] The longest edge label of a flow that reads well, in characters: the trial of `hard-to-read` cuts to it (§02_08), the skill names it. */
export const EDGE_LABEL_READABLE = 24
/** Messages of one sequence. */
export const MAX_SEQ_MESSAGES = 200
/** Items of one tree. */
export const MAX_TREE_ITEMS = 300
/** Points across all series of one chart. */
export const MAX_CHART_POINTS = 500
/** Cells of one table. */
export const MAX_TABLE_CELLS = 2_000
/** Pie slices; the rest merge into "other". */
export const MAX_PIE_SLICES = 8
/** Errors and warnings in a tool result; the rest become "and N more". */
export const MAX_REPORTED = 20

/** `source` limit of the host's `Svg` element (types 2.1.331). */
export const SVG_HOST_LIMIT = 131_072
/** The widest `width` the host's `Svg` element takes, in pixels (2.1.355); past it the host refuses the whole card. */
export const SVG_WIDTH_LIMIT = 4_096
/**
 * [SP_VIS_01_11] The comfortable width of a whole picture in SVG units: past it only what does not wrap (a flow's layout,
 * a sequence's columns, a table's words, an image) makes the picture wider ([SP_VIS_01_15], [SP_VIS_DEC_21]).
 */
export const CONTENT_MAX = 960
/** [SP_VIS_01_11] The longest line of a text, a title, a note or a table cell before it wraps. */
export const TEXT_MAX = 640
/** [SP_VIS_01_11] The widest column a table keeps for one word (≈ 60 letters); in a tight table a longer one is cut by characters. */
export const WORD_MAX = 520
/** [SP_VIS_01_11] The least width a chart with axes asks for. */
export const CHART_WIDTH = 480
/** [SP_VIS_01_11] The widest column a sequence asks for its messages. */
export const SEQ_COLUMN_MAX = 260
/** [SP_VIS_01_11] The largest width of an embedded `Svg` or `Diagram`. */
export const IMAGE_MAX = 1_600
/**
 * [SP_VIS_01_11] Cells of the card's inner `Box` ([SP_VIS_02_22]): wider than any conversation, so the host's row, which
 * fits its content up to the conversation's width, takes all of it; within the host's 10 000.
 */
export const FRAME_CELLS = 1_000
/** Smallest gap between card redraws while a description streams in. */
export const REDRAW_MIN_MS = 300
/** Shared time of all external converters of one call ([SP_VIS_DEC_05]). */
export const CONVERTER_BUDGET_MS = 6_000
/** Converter programs running at once in a module instance; the rest wait in a queue on their call's budget. */
export const CONVERTER_PARALLEL = 2
/** Bytes of a file the mod writes through `$.fs.write` (the host's cap); a larger one goes by a command (§01_04). */
export const FS_WRITE_MAX = 4_194_304

/** Value of one form field. */
export const FORM_VALUE_MAX = 2_000
/** Records in the session gallery. */
export const GALLERY_MAX = 200

/** Wait for the page server's ready line. */
export const PAGE_READY_MS = 5_000
/** [SP_SESS_01_23] The wait of `/visual lan` for the server's word on its listener in the local network. */
export const LAN_READY_MS = 10_000
/** [SP_VIS_02_17] The bound on the system opener of `Open` (it returns at once: started in the background). */
export const OPEN_TIMEOUT_MS = 5_000
/** How often the page server checks the snapshot. */
export const PAGE_POLL_MS = 200
/** `: ping` comment of the SSE stream. */
export const PAGE_PING_MS = 15_000
/** Body of `POST /event`. */
export const PAGE_EVENT_MAX_BYTES = 16_384
/** Delay before the page sends a field's input. */
export const PAGE_INPUT_DELAY_MS = 300
/** Smallest gap between file writes for an `input` action. */
export const INPUT_SAVE_MS = 500

/** Lines of a `Code` block in a drawing. */
export const CODE_MAX_LINES = 60
/** Characters of the text alternative in the host `Svg` element's `alt`. */
export const SVG_ALT_CHARS = 200
/** Nearest vocabulary names in the `unknown-component` hint. */
export const HINT_NAMES = 5
/** Error lines in a card of stage `failed`. */
export const CARD_ERROR_LINES = 5
/** Width in cells (`ch` in VS Code) of the `Box` around the list of representations under the button row (§02_12 п. 3): its label and VS Code's field of 16ch basis on one line. */
export const REPS_CELLS = 25
/** Cards whose pictures the module keeps in memory (§02_12). */
export const CARD_MEMORY = 64
/** Latest `vis:<id8>` in the `ref-unknown` hint. */
export const REF_HINT_IDS = 5

/** [SP_SESS_03_01] Time limit of one process that reads a project file of `.session-view/` (`realpath`), ms; the session view's map reads take the same (MAP_RUN_MS). */
export const PROJECT_RUN_MS = 5_000

/** [SP_VIS_01_14] The project theme's file in `<project root>/.session-view/` (§02_21 of visual.draw.sp.md). */
export const THEME_FILE = 'theme.json'
/** [SP_VIS_01_11] Bytes of the theme file: eight pairs of colours with indentation fit well within it. */
export const THEME_MAX_BYTES = 8_192
/** [SP_VIS_01_11] Colours of the project's series palette: the categorical ceiling of `dataviz` (past it series fold, hues do not multiply). */
export const THEME_MAX_COLORS = 8
/** [SP_VIS_01_11] The OKLCH lightness band of a light and of a dark series palette (`dataviz`): `[from, to]`. */
export const THEME_L_LIGHT: readonly [number, number] = [0.43, 0.78]
export const THEME_L_DARK: readonly [number, number] = [0.48, 0.7]
/** [SP_VIS_01_11] The OKLCH chroma floor: below it a colour reads as gray (`dataviz`). */
export const THEME_CHROMA_MIN = 0.1
/** [SP_VIS_01_11] The least ΔE (OKLab ×100) of neighbours under protanopia and deuteranopia: the `dataviz` target ([SP_VIS_DEC_17]). */
export const THEME_CVD_MIN = 8
/** [SP_VIS_01_11] The least ΔE of neighbours under normal vision (`dataviz`). */
export const THEME_NORMAL_MIN = 15

/** [SP_VIS_02_20] The representations a chart may list in `views`, in the order of the card's row (C_VIS_DEC_16). */
export const VIEW_KINDS = ['bar', 'line', 'pie', 'table'] as const

/** [SP_VIS_02_20] One representation of a chart. */
export type ViewKind = (typeof VIEW_KINDS)[number]

/** [SP_VIS_01_01] A representation as read from a record, a tree or a page event: one of VIEW_KINDS, else null. */
export function viewKindOf(value: unknown): ViewKind | null {
  return typeof value === 'string' && (VIEW_KINDS as readonly string[]).includes(value) ? (value as ViewKind) : null
}
