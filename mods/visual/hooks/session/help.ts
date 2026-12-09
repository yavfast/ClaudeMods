// [PL_SESS_P7] [SP_SESS_02_09] [SP_SESS_DEC_17] The operation `help`: the parts of the mod's guide to designing a
// layout, built from the code — the layout's vocabulary (component lines as in TOOL_TEXT), the data catalog, the
// constants — and the recommendations and example layouts kept here as text (no skill of the mod). English: the
// agent reads it, as the tool texts.

import { MAX_EXPANDED_VALUES } from '../constants'
import { componentLine } from '../notation/tooltext'
import { LAYOUT_VOCAB } from '../notation/vocab'
import { VIEW_DATA, typeText, type FieldType } from './catalog'
import {
  HELP_MAX_CHARS, LAYOUT_MAX_CHARS, MAP_FILE_MAX, MAX_MAP_LINKS, MAX_MAP_OBJECTS, MAX_SCRIPTS, MAX_SECTIONS, NARROW_SHARES, PAGE_WIDTH, PRESENTATION_WIDTH,
  GRID_MAX, GRID_MIN, REM_UNITS, SECTION_GAP, SECTION_HEIGHT_MAX, SECTION_HEIGHT_MIN, SCRIPT_MAX_CHARS, STAGE_BAND_MAX, STAGE_DESC_LINES, STAGE_LIST_MAX, STRIP_MAX,
} from './constants'
import { DEFAULT_LAYOUT } from './layout'
import { STRIP_DEFAULT, STRIP_FIELDS } from './strip'

/** [SP_SESS_02_09] The parts of the help, in the order of `all`. */
export const HELP_PARTS = ['overview', 'components', 'sources', 'layout', 'actions', 'scripts', 'limits'] as const
export type HelpPart = (typeof HELP_PARTS)[number] | 'all'

/** [SP_SESS_02_09] The line that ends `all` cut at HELP_MAX_CHARS. */
const CUT_LINE = '… (cut; ask a part)'

const OVERVIEW = [
  'Session view layout — what the session page shows and where.',
  'The page shows the session in sections that the project\'s layout places. The files live in the project, under .session-view/:',
  '- layout.vis — the layout: a program of the notation of `show` read in the layout mode (paths into the session data, list templates, no forms);',
  '- scripts/<name>.js — section scripts, only on the developer\'s request (help part scripts);',
  '- map.json — the project map of objects (help part sources, `map`);',
  '- README.md — the layout document for people: what each section shows, for whom, and why.',
  'Without layout.vis the default layout is active (help part layout shows it). The mod watches the files: a changed layout without errors becomes active; one with an error leaves the active layout as it is.',
  'Steps: 1) read the parts layout, components and sources; 2) write layout.vis and README.md; 3) call session_view {op: "layout"}: it checks the layout, draws every section with the current data for both modes and makes it active, or refuses with the errors per section; 4) let the person review the page. The design is a one-off job with the project\'s context; a subagent can draft it from the help parts you pass it (its own session_view calls are refused).',
  `Parts: ${[...HELP_PARTS, 'all'].join(', ')}.`,
].join('\n')

/** [SP_SESS_02_09] `components`: one line per component of the layout's vocabulary, with its class. */
function componentsPart(): string {
  const lines = LAYOUT_VOCAB.components.map(spec => `${componentLine(spec)} [${spec.class}]`)
  return [
    'Components of a layout (class in brackets). Positional arguments as in `show`; `data<T>` takes a path; any argument of a value type takes a path of a compatible type. Form, Field, Select and Choices are not allowed: the page talks to the agent through its own controls.',
    ...lines,
    'ObjectMap is the project map (.session-view/map.json and the task map; the skill visual:project-map says how to make and keep the file). Its view: a tree of the structure (the default), tiles, or a graph of the links; with `view` left `auto` the person switches it on the page, another value fixes it for the section. The tree and the tiles fold what the session did not touch and have no budget.',
    'A diagram (Flow, Sequence) and an ObjectMap fixed to its graph (`view: graph`) bigger than the readable size are drawn anyway; `layout` and later calls warn with `over-budget`: split the section into an overview and a detail section, not a hidden disclosure (the presentation mode shows only what is shown). StageBand, StageList and AgentTree have their own grammar and no budget.',
  ].join('\n')
}

/** A field type as the catalog lines show it: a named record by its name, a record in place with its fields. */
function fieldText(type: FieldType): string {
  if (type.kind === 'record' && type.name === null) {
    return `{${Object.entries(type.fields).map(([k, f]) => `${k}${f.nullable ? '?' : ''}: ${fieldText(f.type)}`).join(', ')}}`
  }
  if (type.kind === 'list') return `list<${fieldText(type.item)}>`
  return typeText(type)
}

/** The named records of the catalog, the root first, each once. */
function namedRecords(root: FieldType): Extract<FieldType, { kind: 'record' }>[] {
  const out: Extract<FieldType, { kind: 'record' }>[] = []
  const seen = new Set<string>()
  const walk = (type: FieldType): void => {
    if (type.kind === 'list') return walk(type.item)
    if (type.kind !== 'record') return
    if (type.name !== null && !seen.has(type.name)) {
      seen.add(type.name)
      out.push(type)
    }
    for (const f of Object.values(type.fields)) walk(f.type)
  }
  walk(root)
  return out
}

/** [SP_SESS_02_09] `sources`: the data catalog with the types of its fields (`?` — may be null). */
function sourcesPart(): string {
  const records = namedRecords(VIEW_DATA).map(r => {
    const fields = Object.entries(r.fields).map(([k, f]) => `${k}${f.nullable ? '?' : ''}: ${fieldText(f.type)}`)
    return `${r.name}: ${fields.join(', ')}`
  })
  return [
    'Session data: the sources a layout reads by path. `$/a/b` starts at the root (ViewData); `$a/b` is relative to the element in the row of a template; a list element by index: `$/stages/0/title`. A field with `?` may be null (shown as —). Types: duration and time are formatted by the page\'s language; int ≥ 10000 is shortened.',
    ...records,
    'Offers and requests come from the keeper\'s offers, the dialog and the page\'s requests; the page draws them itself (Offers, RequestBox).',
  ].join('\n')
}

const LAYOUT_TEXT = [
  'Layout language: the notation of `show` with paths and templates.',
  '- root = Page(rows, lang?, accent?, density?, strip?): rows are Section and Row([Section or Column([Section, …]), …]) only, at the top level (a Column in such a Row stacks its sections in one column of the row); lang en|uk labels the mod\'s words (the keeper\'s text is never translated); accent and density style the page; strip lists the fields of the strip above the prompt',
  `  (${STRIP_FIELDS.join('|')}; default ${STRIP_DEFAULT.join(', ')}; the page state is always last; at most ${STRIP_MAX} characters).`,
  `- Section(name, body, title?, show?, weight?, height?): name [a-z][a-z0-9-]*, unique; show both|presentation|working; weight 1–4 is the share of the row\'s width (a column takes the largest weight of its shown sections); height ${SECTION_HEIGHT_MIN}–${SECTION_HEIGHT_MAX} fixes the section\'s height in grid units (the page shows it at the drawings\' scale) and its content scrolls inside it. Sections exist only in Page rows.`,
  `- Grid: a row is as many units wide as make the drawings\' body type (${REM_UNITS} units) 1 rem on the page, ${GRID_MIN}–${GRID_MAX} (${PAGE_WIDTH} until the page reports its size), and ${PRESENTATION_WIDTH}/${PAGE_WIDTH} of that in presentation (the page stretches a section to the window, so presentation has larger type); sections of a Row share it by weight with gaps of ${SECTION_GAP} between them; in a window too narrow for a row its sections stack, and a wide section is also drawn at ${NARROW_SHARES.join(', ')} of the grid for a narrow window (the steps that fit it); the page stacks rows top to bottom.`,
  '- Paths: `Metric("Tokens", $/metrics/tokens)`, `Text($/task/title)`, `StageBand($/stages)`. Templates: `Table(["Stage", "Status"], _template($/stages, row))` with `row = [$title, $status]` — one row per element, paths in the row relative to the element. A path that does not exist, a type that does not fit, a relative path outside a template, a template over a non-list are section errors with a hint from the catalog.',
  '- Visibility: presentation is for an audience (a projector, a review): the task, an open question of yours and the plan; working adds the cost, agents, the message field, binds and section errors.',
  '- The project map: the page shows it on its own tab «Project map» beside «Session», with the details of the picked object beside it, so a layout needs no map section; add an ObjectMap section only when the project wants a map beside the plan.',
  '',
  'Default layout (active while the project has no valid layout.vis):',
]

const RECOMMENDATIONS = [
  'Recommendations:',
  '- Put the state and the progress at the top: the task header first, then the plan (StageList) with the current stage open.',
  '- Keep the screen readable: about 5–8 sections on one screen; a row of at most three sections.',
  '- Presentation shows the outcome (task, an open question, plan); paths, metrics, tokens and agent trees belong to working.',
  '- One diagram per section within its budget; a bigger one becomes an overview section plus a detail section (a map fixed to its graph: add an ObjectMap(null, "stage", "graph") section for the current stage, or leave the view `auto`).',
  '- Contrast for a projector: few colours, the accent for the current stage only; no number without a comparison (a total beside a stage value, a time beside the elapsed time).',
  '- Typical mistakes: paths and tokens in the presentation; the same data twice (a metric tile and a chart of the same number); a section for every source.',
  '- A script section only when components cannot show it and the developer asks (a domain diagram, an interactive breakdown).',
  '- README.md: one paragraph per section — what it shows, for whom, which data, and why it is where it is.',
  '',
  'Example layouts by project kind (what to add to the default task, attention, plan, side and ask):',
  '- Library: a map of modules with ObjectMap(null, "stage"); working: Metrics("tools").',
  '- Web application: the components and services of the current stage with ObjectMap(null, "stage"); a Timeline("focus") in working.',
  '- Documentation: a Table of documents from _template($/map/objects, …); NoteFeed(8, "all") for the whole story.',
  '- Data pipeline: the plan as the pipeline steps; a Flow of the steps with their status by template; Metrics of time.',
  '- A mod or a plugin: the hooks and modules of the current stage with ObjectMap(null, "stage"); Timeline("activity"); a Sequence only for one protocol.',
]

/** [SP_SESS_02_09] `layout`: the language, the grid, the visibility, paths and templates, the default layout, recommendations and examples. */
function layoutPart(): string {
  return [...LAYOUT_TEXT, DEFAULT_LAYOUT, '', ...RECOMMENDATIONS].join('\n')
}

const ACTIONS = [
  'Actions of sections (the page acts on a click; the mod checks the level and the target before anything reaches you):',
  '- choose an option — Offers: an open offer of yours (`offer` operation) or the dialog of AskUserQuestion; level choice or full.',
  '- answer the dialog — Offers while AskUserQuestion waits; the answer goes into the dialog.',
  '- message — RequestBox: a free message to you; level full.',
  '- select an object — a click on a map node shows the «Project map» tab with the object picked and its details beside the map (the page itself); at level full the details have a request field about the object.',
  '- expand — a collapsed block of the stage band or of the stage list, the earlier notes on the plan (the page itself).',
  `- unfold a stage — a click on a row of StageList shows the stage whole: its goal, all its items and notes; any level, nothing reaches you. A folded row shows ${STAGE_DESC_LINES} lines of the stage's description: its last note (planned: its goal; failed or skipped: the reason), so write notes that read alone.`,
  "- unfold a subagent — a click on a subagent's node of AgentTree shows its own plan's stages and its notes; any level, nothing reaches you.",
  '- map view — the icons of ObjectMap switch the tree, the tiles and the graph; any level, nothing reaches you.',
  'Levels: presentation (view only), choice (choices), full (messages too). The person sets the level; a page request is a third-party request: confirm in the chat anything irreversible.',
].join('\n')

const SCRIPTS = [
  'Section scripts: Script(name, height?) runs .session-view/scripts/<name>.js — only when the developer asks for a section the components cannot draw.',
  `The file: UTF-8, at most ${SCRIPT_MAX_CHARS} characters, name [a-z][a-z0-9-]* of at most 32; at most ${MAX_SCRIPTS} scripts in a layout; never inside a template row. The mod does not check its syntax; the page runs the text as the body of a function (view, el) once per change of the text:`,
  '- view.data() — a copy of the view data of the last snapshot;',
  '- view.on(fn) — fn(data) on each new snapshot; returns the unsubscribe function;',
  '- view.request(r) — sends a page request marked with the script\'s name; resolves to { cid }; its state comes in data.requests;',
  '- view.mode, view.level, view.lang — values of the last snapshot.',
  'el is the section\'s element, height units tall. An exception marks the section `Script failed: <message>`; the rest of the page works. Scripts are not isolated: write them as project code, reviewed like it.',
].join('\n')

function limitsPart(): string {
  return [
    'Limits of a layout:',
    `- layout.vis: at most ${LAYOUT_MAX_CHARS} characters; at most ${MAX_SECTIONS} sections; at most ${MAX_SCRIPTS} scripts of at most ${SCRIPT_MAX_CHARS} characters each;`,
    `- a section and the whole layout expand to at most ${MAX_EXPANDED_VALUES} values;`,
    `- the stage band shows at most ${STAGE_BAND_MAX} blocks and the stage list at most ${STAGE_LIST_MAX} rows, the rest collapsed;`,
    `- map.json: at most ${MAP_FILE_MAX} bytes, ${MAX_MAP_OBJECTS} objects and ${MAX_MAP_LINKS} links;`,
    `- the strip: at most ${STRIP_MAX} characters;`,
    '- files under .session-view/ must stay inside the project root (no links outside).',
  ].join('\n')
}

/** [SP_SESS_02_09] The text of one part, or of all of them in order. */
function partText(part: (typeof HELP_PARTS)[number]): string {
  switch (part) {
    case 'overview': return OVERVIEW
    case 'components': return componentsPart()
    case 'sources': return sourcesPart()
    case 'layout': return layoutPart()
    case 'actions': return ACTIONS
    case 'scripts': return SCRIPTS
    case 'limits': return limitsPart()
  }
}

/** True for a known part name. */
export function isHelpPart(value: string): value is HelpPart {
  return value === 'all' || (HELP_PARTS as readonly string[]).includes(value)
}

/**
 * [SP_SESS_02_09] The help: one part (each within HELP_MAX_CHARS), or `all` in order, cut at HELP_MAX_CHARS with
 * CUT_LINE.
 */
export function helpText(part: HelpPart): string {
  if (part !== 'all') return partText(part).slice(0, HELP_MAX_CHARS)
  const whole = HELP_PARTS.map(p => `## ${p}\n${partText(p)}`).join('\n\n')
  if (whole.length <= HELP_MAX_CHARS) return whole
  return `${whole.slice(0, HELP_MAX_CHARS - CUT_LINE.length - 1)}\n${CUT_LINE}`
}
