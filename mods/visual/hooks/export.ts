// [SP_VIS_02_02] The tool `export`: write a picture to an SVG file of the project, for documents. The
// checks run in the order of the error table (arguments, size, path, reference); the path is normalized
// before the root check and symbolic links are not resolved (§03_01). For `ref` the description and the
// vocabulary are the card's and the width is DRAW_WIDTH, so the file is the card's drawing byte for byte when
// the card has no width of its place (§05_02; a card laid out at its place's width, §02_22, differs only in
// width; converter outputs from the cache, §02_09). No record is made and the gallery does not change.

import { MAX_SOURCE_CHARS, REF_HINT_IDS } from './constants'
import { isFatal, type VisError } from './errors'
import { id8, type VisRecord } from './model'
import { parse } from './notation/parse'
import { validate } from './notation/validate'
import { VOCAB_V1 } from './notation/vocab'
import { fatalText, refusalLine, sections, toolError } from './result'
import { drawPicture, themeLines, type ToolContext } from './show'
import { firstLine, type Folder, type HostIO, readGallery, readRecord, recordIds, writeText } from './store'

/** What `export` needs besides `show`'s context: the project root (`$.session.root()`). */
export type ExportContext = ToolContext & { root(): Promise<string | undefined> }

/** A call of `export`: its `tool_use_id` and its arguments. */
export type ExportCall = { id: string; input: Record<string, unknown> }

/** What `export` gave: the result text, and the file it wrote (none on a refusal). */
export type ExportOutcome = { text: string; written: { path: string; svg: string } | null }

/** A path inside the project: absolute, and relative to the root. */
export type Target = { abs: string; rel: string }

/** Normalized segments of an absolute path (`.`, `..`, repeated `/`); null when `..` climbs past `/`. */
function segments(path: string): string[] | null {
  const out: string[] = []
  for (const seg of path.split('/')) {
    if (seg === '' || seg === '.') continue
    if (seg === '..') {
      if (out.length === 0) return null
      out.pop()
    } else out.push(seg)
  }
  return out
}

/**
 * [SP_VIS_02_02] [SP_VIS_03_01] The target of a path: relative to the root, or absolute inside it, after
 * normalization; null when it leaves the root or names the root itself.
 */
export function resolvePath(root: string, path: string): Target | null {
  const base = segments(root)
  const full = segments(path.startsWith('/') ? path : `${root}/${path}`)
  if (!base || !full || full.length <= base.length) return null
  for (let i = 0; i < base.length; i++) if (full[i] !== base[i]) return null
  return { abs: `/${full.join('/')}`, rel: full.slice(base.length).join('/') }
}

/** Present: given and not null. */
function given(value: unknown): boolean {
  return value !== undefined && value !== null
}

/** [SP_VIS_02_02] The record a `ref` names: `vis:<id8>`, `<id8>` or the full id of a shown record. */
export async function findShown(io: HostIO, folder: Folder, ref: string): Promise<VisRecord | VisError> {
  const key = ref.trim().replace(/^vis:/, '')
  if (!('dir' in folder)) return toolError('ref-unknown', 'error', `no visualization ${ref}: ${folder.reason}`, '/ref')
  const ids = await recordIds(io, folder.dir)
  const matches = ids.includes(key) ? [key] : ids.filter(id => id8(id) === key)
  if (matches.length > 1) {
    return toolError('ref-unknown', 'error', `vis:${key} matches ${matches.length} visualizations`, '/ref', `full ids: ${matches.join(', ')}`)
  }
  const rec = matches.length === 1 ? await readRecord(io, folder.dir, matches[0]!) : null
  if (rec && rec.stage === 'shown') return rec
  const latest = (await readGallery(io, folder.dir)).order.slice(-REF_HINT_IDS).map(id => `vis:${id8(id)}`)
  const why = rec ? `vis:${id8(rec.id)} was not shown (stage ${rec.stage})` : `no shown visualization ${ref} in this session`
  return toolError('ref-unknown', 'error', why, '/ref', latest.length ? `latest: ${latest.join(', ')}` : 'nothing shown in this session yet')
}

/** [SP_VIS_02_02] Export(call): the result text and the written file. */
export async function exportPicture(call: ExportCall, ctx: ExportContext): Promise<ExportOutcome> {
  const startedAt = ctx.io.now()
  const refuse = (p: VisError): ExportOutcome => ({ text: refusalLine('exported', p), written: null })
  const { path, ref, source } = call.input
  const wanted = typeof path === 'string' ? path.trim() : ''
  if (wanted === '') return refuse(toolError('bad-args', 'error', 'path is missing or empty', '/path'))
  if (given(ref) === given(source)) return refuse(toolError('bad-args', 'error', 'pass exactly one of ref and source'))
  if (given(source) && (typeof source !== 'string' || source === '')) return refuse(toolError('bad-args', 'error', 'source is not a description', '/source'))
  if (given(ref) && (typeof ref !== 'string' || ref.trim() === '')) return refuse(toolError('bad-args', 'error', 'ref is not a visualization id', '/ref'))
  if (typeof source === 'string' && source.length > MAX_SOURCE_CHARS) {
    return refuse(toolError('source-too-large', 'error', `source has ${source.length} characters, over the limit of ${MAX_SOURCE_CHARS}`, '/source',
      'split the picture into several descriptions'))
  }
  const root = await ctx.root()
  if (!root) return refuse(toolError('path-outside-project', 'error', 'this session has no project root', '/path'))
  const target = resolvePath(root, wanted)
  if (!target) return refuse(toolError('path-outside-project', 'error', `${wanted} is outside the project root`, '/path'))
  if (!/\.svg$/i.test(target.rel)) return refuse(toolError('path-not-svg', 'error', `${wanted} does not end with .svg`, '/path'))

  const folder = await ctx.folder()
  let description: string
  if (typeof ref === 'string') {
    const found = await findShown(ctx.io, folder, ref)
    if (!('id' in found)) return refuse(found)
    description = found.source
  } else description = source as string

  const validated = validate(parse(description), VOCAB_V1, { sessionOn: ctx.sessionOn === true })
  const problems = [...validated.problems]
  if (!validated.tree) {
    const fatal = problems.find(isFatal) ?? toolError('no-root', 'error', 'nothing to draw')
    return { text: fatalText('exported', fatal, problems), written: null }
  }
  const pictured = await drawPicture(ctx, folder, call.id, validated.tree, startedAt)
  problems.push(...pictured.problems)
  const svg = pictured.drawing.svg
  // [SP_VIS_02_02] A description of controls only draws nothing: no empty file.
  if (svg === '') return refuse(toolError('empty-picture', 'error', 'the description draws no picture, only controls', null, 'show it with show: the description has only controls'))
  // An abandoned call writes nothing into the project: the host already answered it (rule CONC-02).
  if (ctx.aborted()) return refuse(toolError('internal', 'error', 'the call was abandoned'))
  try {
    await writeText(ctx.io, target.abs, svg)
  } catch (e) {
    return refuse(toolError('write-failed', 'error', firstLine(e instanceof Error ? e.message : String(e)) || 'the file system refused', '/path'))
  }
  const bytes = new TextEncoder().encode(svg).length
  // [SP_VIS_02_21] The theme block only in a result that wrote the file.
  const block = await themeLines(ctx, pictured.theme)
  return { text: [`visual: exported ${target.rel} (${bytes} bytes)`, ...block, ...sections(problems)].join('\n'), written: { path: target.abs, svg } }
}
