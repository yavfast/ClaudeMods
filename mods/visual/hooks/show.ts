// [SP_VIS_02_01] The tool `show`: check the input, parse and validate the description (batch), draw it with
// the converters inside the call's budget, save the record (§01_01) and, when shown, add it to the gallery
// (§01_03); the result text tells the agent what was drawn and what went wrong. [SP_VIS_04_01] A call
// takes a visualization to `shown` or `failed`; a refusal leaves no record.

import { DRAW_WIDTH, MAX_ALT, MAX_SOURCE_CHARS, MAX_TITLE, SVG_HOST_LIMIT, VOCAB_VERSION } from './constants'
import { convert, diagramsOf, type Programs } from './converters'
import { draw, type Drawing } from './draw/draw'
import { classOf, isNode } from './draw/nodes'
import { THEME } from './draw/theme'
import { cutText, isFatal, type VisError } from './errors'
import { defaultView, id8, type View, type VisRecord } from './model'
import { parse } from './notation/parse'
import { validate, type TreeNode, type Value } from './notation/validate'
import { VOCAB_V1 } from './notation/vocab'
import { counted } from './places/texts'
import { fatalText, refusalLine, sections, toolError } from './result'
import { addShown, type Chains, firstLine, type Folder, type HostIO, saveRecord } from './store'

/** What the tools need: the host, the session folder (taken once per call: CONC-01), the module's memory. */
export type ToolContext = {
  io: HostIO
  /** The session folder, made on first use; or why there is none. */
  folder(): Promise<Folder>
  programs: Programs
  chains: Chains
  /** True once the call was abandoned (interrupt, a hook above settled, budget): nothing is written then (rule CONC-02). */
  aborted(): boolean
}

/**
 * A call of `show`: its `tool_use_id`, its arguments, when its input began (the stream's first chunk,
 * §02_06) and the view the person picked while it was written (§02_14).
 */
export type ShowCall = { id: string; input: Record<string, unknown>; startedAt?: number; view?: View }

/** What `show` gave: the result text, the record it saved (none for a refusal), the drawing and its tree. */
export type ShowOutcome = { text: string; record: VisRecord | null; drawing: Drawing | null; tree: TreeNode | null }

/** [SP_VIS_03_01] The input after its checks, or the refusal. */
export type ShowInput =
  | { refusal: VisError }
  | { title: string; source: string; alt: string | null; problems: VisError[] }

/**
 * [SP_VIS_02_01] [SP_VIS_03_01] The checks of `show`'s input before the parse: `title` (newlines become
 * spaces, edges trimmed) and `source` refuse; a too long `title` or `alt` is cut with `limit-exceeded`.
 */
export function checkShowInput(input: Record<string, unknown>): ShowInput {
  const rawTitle = typeof input.title === 'string' ? cleanTitle(input.title) : ''
  if (rawTitle === '') return { refusal: toolError('title-missing', 'error', 'title is missing or empty', '/title') }
  const source = input.source
  if (typeof source !== 'string' || source === '') return { refusal: toolError('bad-args', 'error', 'source is missing or empty', '/source') }
  if (source.length > MAX_SOURCE_CHARS) {
    return {
      refusal: toolError('source-too-large', 'error', `source has ${source.length} characters, over the limit of ${MAX_SOURCE_CHARS}`, '/source',
        'split the picture into several visualizations'),
    }
  }
  const problems: VisError[] = []
  const title = cutText(rawTitle, MAX_TITLE)
  if (title !== rawTitle) problems.push(toolError('limit-exceeded', 'warning', `title has ${rawTitle.length} characters; cut to ${MAX_TITLE}`, '/title'))
  const rawAlt = typeof input.alt === 'string' ? input.alt.trim() : ''
  const alt = rawAlt === '' ? null : cutText(rawAlt, MAX_ALT)
  if (alt !== null && alt !== rawAlt) problems.push(toolError('limit-exceeded', 'warning', `alt has ${rawAlt.length} characters; cut to ${MAX_ALT}`, '/alt'))
  return { title, source, alt, problems }
}

/** [SP_VIS_02_01] A title as `show` reads it: newlines become spaces, the edges trimmed (the stream too, §02_06). */
export function cleanTitle(text: string): string {
  return text.replace(/\r\n|[\r\n\u2028\u2029]/g, ' ').trim()
}

/** [SP_VIS_02_01] [SP_VIS_03_02] The warning of a drawing the card and the pane cannot take (SVG_HOST_LIMIT). */
export function tooLarge(drawing: Drawing): VisError | null {
  if (drawing.svg.length <= SVG_HOST_LIMIT) return null
  return {
    ...toolError('drawing-too-large', 'warning',
      `the drawing has ${drawing.svg.length} characters, over the limit of ${SVG_HOST_LIMIT} of the card and the pane; they show the text alternative`),
    source: 'draw',
  }
}

/** [SP_VIS_02_01] `<N>`: nodes of the tree whose class is not `part` (a statement used twice counts twice). */
export function componentCount(tree: TreeNode): number {
  let n = 0
  const visit = (value: Value | undefined): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    if (!isNode(value)) return
    if (classOf(value) !== 'part') n++
    for (const arg of Object.values(value.args)) visit(arg)
  }
  visit(tree)
  return n
}

/** A call id as a file name part: its plain characters. */
function runName(id: string): string {
  return id.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'call'
}

/**
 * [SP_VIS_02_07] [SP_VIS_02_09] The drawing of a tree: its `Diagram`s through the converters first (the
 * budget counts from `startedAt`), then Draw at DRAW_WIDTH with the theme. Shared by `show` and `export`,
 * so both give the same bytes for the same description. `cacheOnly`: a card's restore, which takes the
 * converted copies from the cache and runs no program (§02_09).
 */
export async function drawPicture(ctx: ToolContext, folder: Folder, callId: string, tree: TreeNode, startedAt: number, options: { cacheOnly?: boolean } = {}): Promise<{ drawing: Drawing; problems: VisError[] }> {
  const diagrams = diagramsOf(tree)
  const conversion = diagrams.length === 0
    ? { converted: new Map(), problems: [] }
    : await convert(ctx.io, diagrams, {
      dir: 'dir' in folder ? folder.dir : null,
      noFolder: 'reason' in folder ? folder.reason : undefined,
      callId: runName(callId),
      startedAt,
      programs: ctx.programs,
      cacheOnly: options.cacheOnly,
    })
  const drawing = draw(tree, THEME, DRAW_WIDTH, conversion.converted)
  return { drawing, problems: [...conversion.problems, ...drawing.problems] }
}

/**
 * Saves the record and, when shown, adds it to the gallery; a failure becomes the warning `write-failed`.
 * An abandoned call writes nothing: the host already answered it (§02_01: `internal` makes no record).
 */
async function save(ctx: ToolContext, folder: Folder, rec: VisRecord): Promise<VisError | null> {
  const failed = (why: string): VisError => toolError('write-failed', 'warning', `the visualization was not saved: ${why}`)
  if (!('dir' in folder)) return failed(folder.reason)
  try {
    if (ctx.aborted()) return null
    await saveRecord(ctx.io, folder.dir, rec, ctx.chains)
    if (rec.stage === 'shown' && !ctx.aborted()) await addShown(ctx.io, folder.dir, rec.id, ctx.chains)
    return null
  } catch (e) {
    return failed(firstLine(e instanceof Error ? e.message : String(e)) || 'the file system refused')
  }
}

/**
 * [SP_VIS_04_01] The codes of a `show` refusal that leaves no record: the input's checks and the hook's
 * own failure. Any other refusal line belongs to a `failed` record.
 */
export const NO_RECORD_CODES: ReadonlySet<string> = new Set(['title-missing', 'bad-args', 'source-too-large', 'internal'])

/** [SP_VIS_02_01] The problem a call that drew nothing reports first: a fatal one, else the first error, else `no-root`. */
export function fatalOf(problems: readonly VisError[]): VisError {
  return problems.find(isFatal) ?? problems.find(p => p.severity === 'error') ?? toolError('no-root', 'error', 'nothing to draw')
}

/** [SP_VIS_02_01] Show(call): the result text, the saved record and the drawing. */
export async function show(call: ShowCall, ctx: ToolContext): Promise<ShowOutcome> {
  const startedAt = ctx.io.now()
  const input = checkShowInput(call.input)
  if ('refusal' in input) return { text: refusalLine('drawn', input.refusal), record: null, drawing: null, tree: null }

  const validated = validate(parse(input.source), VOCAB_V1)
  const problems = [...input.problems, ...validated.problems]
  const folder = await ctx.folder()
  let drawing: Drawing | null = null
  if (validated.tree) {
    const pictured = await drawPicture(ctx, folder, call.id, validated.tree, startedAt)
    drawing = pictured.drawing
    problems.push(...pictured.problems)
    const large = tooLarge(drawing)
    if (large) problems.push(large)
  }
  const createdAt = call.startedAt ?? startedAt
  const rec: VisRecord = {
    id: call.id,
    title: input.title,
    alt: input.alt,
    source: input.source,
    stage: drawing ? 'shown' : 'failed',
    errors: problems.filter(p => p.severity === 'error'),
    warnings: problems.filter(p => p.severity === 'warning'),
    state: { ...defaultView(), view: call.view ?? 'picture' },
    vocab: VOCAB_VERSION,
    createdAt,
    updatedAt: Math.max(createdAt, ctx.io.now()),
  }
  const unsaved = await save(ctx, folder, rec)
  const reported = unsaved ? [...problems, unsaved] : problems
  if (!drawing || !validated.tree) {
    const fatal = fatalOf(reported)
    return { text: fatalText('drawn', fatal, reported), record: rec, drawing: null, tree: null }
  }
  const head = `visual: shown vis:${id8(call.id)} «${rec.title}» — ${counted(componentCount(validated.tree), 'component')}${rec.alt === null ? '; alt generated' : ''}`
  return { text: [head, ...sections(reported)].join('\n'), record: rec, drawing, tree: validated.tree }
}
