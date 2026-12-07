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
/** [SP_VIS_01_11] Work of the label search per drawing: the cells of its grid, the cells of each place it looks at, each test (§02_08 step 9); spent — the labels left go home. */
export const MAX_LABEL_TESTS = 1_000_000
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
/**
 * Drawing width in SVG units: the agent's result, the record, the export, `save`, the page; a card and the pane with no
 * measured width ([SP_VIS_01_15]).
 */
export const DRAW_WIDTH = 720
/**
 * [SP_VIS_01_11] Units of a drawing per cell the host measures a place in: below the measured ≈ 10.3 (VS Code 2.1.337, a
 * drawing unit is a screen pixel there; [SP_VIS_DEC_19]), so a picture is not wider than its place.
 */
export const PLACE_CELL_PX = 10
/** [SP_VIS_01_11] Units a card's picture is narrower than the band above the prompt: the tool row's indent and the card's frame (measured ≈ 77 less 3 % of the band). */
export const CARD_MARGIN_PX = 72
/** [SP_VIS_01_11] Units the pane's picture is narrower than its body: the body's padding (measured ≈ 38 less 3 % of the body). */
export const PANE_MARGIN_PX = 24
/**
 * [SP_VIS_01_11] Cells from which the band above the prompt has stopped growing (VS Code 2.1.337: 69 at any window from
 * ≈ 800 px): the conversation may be wider than the band, so a card takes at least DRAW_WIDTH there ([SP_VIS_DEC_19]).
 */
export const BAND_FULL_COLS = 69
/** [SP_VIS_01_11] The step a place width is rounded down to: a change within a step redraws nothing. */
export const WIDTH_STEP = 40
/** [SP_VIS_01_11] The bounds of a place width in SVG units. */
export const WIDTH_MIN = 400
export const WIDTH_MAX = 1_600
/** [SP_VIS_01_11] The pause after the last change of the width above the prompt before the cards are asked to redraw. */
export const WIDTH_SETTLE_MS = 500
/** [SP_VIS_01_11] Drawings at a place width a card keeps besides the call's ((theme, representation, W) keys). */
export const WIDTH_MEMORY = 4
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
/** Pixels per cell the mod turns the width of a drawing wider than the width W it was drawn at into cells of a `Box` with ([SP_VIS_DEC_13]); below the measured ≈ 7.2 (plugin-hooks 106), so the frame is never narrower than the drawing. */
export const CELL_PX = 6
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
