// [SP_VIS_02_01] The tool `show`: check the input, parse and validate the description (batch), draw it with
// the converters inside the call's budget, save the record (§01_01) and, when shown, add it to the gallery
// (§01_03); the result text tells the agent what was drawn and what went wrong. [SP_VIS_04_01] A call
// takes a visualization to `shown` or `failed`; a refusal leaves no record. `target: pane` selects it in the
// gallery and opens the pane; a pane the host did not place shows it in the chat (§02_01, C_VIS_DEC_02).

import { MAX_ALT, MAX_SOURCE_CHARS, MAX_TITLE, SVG_HOST_LIMIT, VOCAB_VERSION } from './constants'
import { convert, diagramsOf, type Programs } from './converters'
import { draw, type Converted, type Drawing } from './draw/draw'
import { classOf, isNode } from './draw/nodes'
import { cutText, isFatal, type VisError } from './errors'
import { defaultView, id8, type Target, type View, type VisRecord } from './model'
import { parse } from './notation/parse'
import { validate, type TreeNode, type Value } from './notation/validate'
import { VOCAB_V1 } from './notation/vocab'
import { type Look, NO_THEME, type ProjectTheme, readTheme, type ThemeContext } from './projecttheme'
import { counted, fatalText, refusalLine, sections, themeBlock, toolError } from './result'
import { addShown, type Chains, firstLine, type Folder, galleryPlace, type GalleryPlace, type HostIO, saveRecord } from './store'

/** What the tools need: the host, the session folder (taken once per call: CONC-01), the module's memory. */
export type ToolContext = {
  io: HostIO
  /** The session folder, made on first use; or why there is none. */
  folder(): Promise<Folder>
  programs: Programs
  chains: Chains
  /** True once the call was abandoned (interrupt, a hook above settled, budget): nothing is written then (rule CONC-02). */
  aborted(): boolean
  /** [SP_SESS_02_16] The session view part is on: layout syntax hints at the layout, a layout component is `layout-only`. */
  sessionOn?: boolean
  /** [SP_VIS_02_21] The project theme's memory, root and session; absent: THEME and no theme block (the tests' contexts). */
  theme?: ThemeContext
}

/** [SP_VIS_02_13] Opening the pane: placed, or the host's reason why not. */
export type PaneOpen = { placed: true } | { placed: false; reason: string }

/**
 * A call of `show`: its `tool_use_id`, its arguments, when its input began (the stream's first chunk,
 * §02_06), the view the person picked while it was written (§02_14), the input as the model wrote it when its
 * stream was seen (§02_01 «Посилання»), and how to open the pane for `target: pane` (none: the pane counts as
 * not placed).
 */
export type ShowCall = { id: string; input: Record<string, unknown>; startedAt?: number; view?: View; written?: Record<string, unknown> | null; openPane?: () => Promise<PaneOpen> }

/** What `show` gave: the result text, the record it saved (none for a refusal), the drawing, its tree and the theme it was drawn with. */
export type ShowOutcome = { text: string; record: VisRecord | null; drawing: Drawing | null; tree: TreeNode | null; converted: Converted; look: Look }

/** [SP_VIS_03_01] The input after its checks, or the refusal. */
export type ShowInput =
  | { refusal: VisError }
  | { title: string; target: Target; source: string; alt: string | null; problems: VisError[] }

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
  const target: Target = input.target === 'pane' ? 'pane' : 'chat'
  if (input.target !== undefined && input.target !== 'chat' && input.target !== 'pane') {
    problems.push(toolError('bad-target', 'warning', 'target is neither chat nor pane; shown in the chat', '/target'))
  }
  return { title, target, source, alt, problems }
}

/** A reference of the named-values mod (its mark is U+203B): a name, a space's name or a capture. */
const REFERENCE = /\u203B(?:\u2192)?(?:(?:SESSION|PROJECT|GLOBAL|RUNTIME)::)?[A-Za-z_][A-Za-z0-9_]{0,63}/
/** The fields of `show` that hold the agent's text. */
const TEXT_FIELDS = ['title', 'source', 'alt'] as const

/**
 * [SP_VIS_02_01] «Посилання»: the warning of a text that still holds a reference of the named-values mod, which the
 * picture shows as written. None when the input differs from what the model wrote: a mod above expanded it, and
 * the mark that is left is a literal one.
 */
export function referenceLeft(input: Record<string, unknown>, written: Record<string, unknown> | null): VisError | null {
  for (const name of TEXT_FIELDS) {
    const text = input[name]
    const found = typeof text === 'string' ? REFERENCE.exec(text) : null
    if (!found) continue
    if (written && TEXT_FIELDS.some(f => written[f] !== input[f])) return null
    return toolError('reference-left', 'warning', `${found[0]} is drawn as written: no mod put a value in its place`, `/${name}`,
      'a named value gets here only when named-values stands before visual in enabledPlugins; a literal mark needs nothing')
  }
  return null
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

/** [SP_VIS_02_21] ProjectTheme(root) of a context: read by its stamp; NO_THEME without a theme context. */
export async function contextTheme(ctx: ToolContext): Promise<ProjectTheme> {
  return ctx.theme ? readTheme(ctx.io, ctx.theme.memory, await ctx.theme.root().catch(() => undefined)) : NO_THEME
}

/**
 * [SP_VIS_02_07] [SP_VIS_02_09] [SP_VIS_02_21] The drawing of a tree: its `Diagram`s through the converters first (the
 * budget counts from `startedAt`), then Draw, as wide as the content needs ([SP_VIS_01_15]), with the project theme read just before. Shared by `show`
 * and `export`, so both give the same bytes for the same description and theme. `cacheOnly`: a card's restore,
 * which takes the converted copies from the cache and runs no program (§02_09).
 */
export async function drawPicture(ctx: ToolContext, folder: Folder, callId: string, tree: TreeNode, startedAt: number, options: { cacheOnly?: boolean } = {}): Promise<{ drawing: Drawing; problems: VisError[]; converted: Converted; theme: ProjectTheme }> {
  const diagrams = diagramsOf(tree)
  const conversion = diagrams.length === 0
    ? { converted: new Map() as Converted, problems: [] }
    : await convert(ctx.io, diagrams, {
      dir: 'dir' in folder ? folder.dir : null,
      noFolder: 'reason' in folder ? folder.reason : undefined,
      callId: runName(callId),
      startedAt,
      programs: ctx.programs,
      cacheOnly: options.cacheOnly,
    })
  const theme = await contextTheme(ctx)
  const drawing = draw(tree, theme.theme, null, conversion.converted)
  return { drawing, problems: [...conversion.problems, ...drawing.problems], converted: conversion.converted, theme }
}

/**
 * Saves the record and, when shown and given its call's gallery place, adds it to the gallery in that place
 * (§02_01); a failure becomes the warning `write-failed`. An abandoned call writes nothing: the host
 * already answered it (§02_01: `internal` makes no record).
 */
async function save(ctx: ToolContext, folder: Folder, rec: VisRecord, place: GalleryPlace | null): Promise<VisError | null> {
  const failed = (why: string): VisError => toolError('write-failed', 'warning', `the visualization was not saved: ${why}`)
  if (!('dir' in folder)) return failed(folder.reason)
  const why = (e: unknown): string => firstLine(e instanceof Error ? e.message : String(e)) || 'the file system refused'
  try {
    if (ctx.aborted()) return null
    await saveRecord(ctx.io, folder.dir, rec, ctx.chains)
  } catch (e) {
    return failed(why(e))
  }
  if (!place || rec.stage !== 'shown' || ctx.aborted()) return null
  try {
    // The place may come up after the host abandoned the call: it then adds nothing (rule CONC-02).
    await place.add(async () => {
      if (!ctx.aborted()) await addShown(ctx.io, folder.dir, rec.id, ctx.chains, rec.target === 'pane')
    })
    return null
  } catch (e) {
    // [SP_VIS_01_04] The record is saved; a gallery that cannot be read is not written over.
    return toolError('write-failed', 'warning', `the visualization was not added to the gallery: ${why(e)}`)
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
  // [SP_VIS_02_01] The place in the gallery's order is taken before the first wait (review of phase 6, F5).
  const place = galleryPlace(ctx.chains)
  try {
    return await showIn(call, ctx, place)
  } finally {
    place.release()
  }
}

async function showIn(call: ShowCall, ctx: ToolContext, slot: GalleryPlace): Promise<ShowOutcome> {
  const startedAt = ctx.io.now()
  const input = checkShowInput(call.input)
  if ('refusal' in input) return { text: refusalLine('drawn', input.refusal), record: null, drawing: null, tree: null, converted: new Map(), look: NO_THEME }

  const validated = validate(parse(input.source), VOCAB_V1, { sessionOn: ctx.sessionOn === true })
  const left = referenceLeft(call.input, call.written ?? null)
  const problems = [...input.problems, ...(left ? [left] : []), ...validated.problems]
  const folder = await ctx.folder()
  let drawing: Drawing | null = null
  let converted: Converted = new Map()
  let theme: ProjectTheme = NO_THEME
  if (validated.tree) {
    const pictured = await drawPicture(ctx, folder, call.id, validated.tree, startedAt)
    drawing = pictured.drawing
    converted = pictured.converted
    theme = pictured.theme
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
    target: input.target,
    vocab: VOCAB_VERSION,
    createdAt,
    updatedAt: Math.max(createdAt, ctx.io.now()),
  }
  const unsaved = await save(ctx, folder, rec, slot)
  const reported = unsaved ? [...problems, unsaved] : problems
  if (!drawing || !validated.tree) {
    const fatal = fatalOf(reported)
    return { text: fatalText('drawn', fatal, reported), record: rec, drawing: null, tree: null, converted, look: theme }
  }
  const place = rec.target === 'pane' ? await placeOnPane(ctx, folder, rec, unsaved, call.openPane) : { record: rec, note: '', problem: null }
  const head = `visual: shown vis:${id8(call.id)} «${rec.title}» — ${counted(componentCount(validated.tree), 'component')}${rec.alt === null ? '; alt generated' : ''}${place.note}`
  const all = place.problem ? [...reported, place.problem] : reported
  const block = await themeLines(ctx, theme)
  return { text: [head, ...block, ...sections(all)].join('\n'), record: place.record, drawing, tree: validated.tree, converted, look: theme }
}

/**
 * [SP_VIS_02_01] [SP_VIS_02_02] [SP_VIS_02_21] The theme block of a drawn result: the session id first, then the
 * comparison with `reported` and its change in one synchronous step; none without a theme context or for an
 * abandoned call (it leaves `reported` as it was).
 */
export async function themeLines(ctx: ToolContext, theme: ProjectTheme): Promise<string[]> {
  if (!ctx.theme) return []
  const session = await ctx.theme.session().catch(() => null)
  if (session === null || ctx.aborted()) return []
  return themeBlock(ctx.theme.memory, session, theme)
}

/**
 * [SP_VIS_02_01] `target: pane` of a shown record (already selected in the gallery): the pane opens without
 * the keyboard. A pane the host did not place, or a record not saved (no gallery entry for the pane to
 * show), shows the visualization in the chat: the record becomes `chat` and is written again. An
 * abandoned call opens nothing and writes nothing (rule CONC-02).
 */
async function placeOnPane(ctx: ToolContext, folder: Folder, rec: VisRecord, unsaved: VisError | null, openPane: ShowCall['openPane']): Promise<{ record: VisRecord; note: string; problem: VisError | null }> {
  if (ctx.aborted()) return { record: rec, note: '', problem: null }
  const opened: PaneOpen = unsaved
    ? { placed: false, reason: 'the visualization was not saved' }
    : openPane
      ? await openPane().catch((e: unknown) => ({ placed: false as const, reason: firstLine(e instanceof Error ? e.message : String(e)) || 'the host refused' }))
      : { placed: false, reason: 'no pane here' }
  if (opened.placed) return { record: rec, note: '; on the pane', problem: null }
  const record: VisRecord = { ...rec, target: 'chat' }
  const problem = unsaved ? null : await save(ctx, folder, record, null)
  return { record, note: `; pane not placed: ${opened.reason}; shown in the chat`, problem }
}
