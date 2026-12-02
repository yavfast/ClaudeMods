// [SP_VIS_01_14] [SP_VIS_02_21] The project theme: `<project root>/.session-view/theme.json`, the series palette the
// agent or the person keeps for the project (C_VIS_DEC_18). The mod reads it with the reader of the session view's
// files (real path inside the root, a size limit), checks its form and its colours the way `dataviz` does, draws
// with it everywhere it draws, and tells the agent about it in the result of `show`/`export` once per session and
// per change of the file (SP_VIS_DEC_18). A file that fails a colour check is drawn all the same (C_VIS_DEC_19).
// Pure but for the HostIO port; the one ThemeMemory of a module instance lives in register.tsx.

import { THEME_FILE, THEME_MAX_BYTES, THEME_MAX_COLORS } from './constants'
import { checkPalette } from './draw/palette'
import { projectTheme, THEME, type Theme } from './draw/theme'
import { clip, cutText, type VisError } from './errors'
import { isObj } from './model'
import { PROJECT_DIR, readProjectFile, trimSlash } from './projectfile'
import { firstLine, type HostIO, messageOf } from './store'

/** [SP_VIS_01_14] The theme file as the result names it. */
export const THEME_PATH = `${PROJECT_DIR}/${THEME_FILE}`

/** [SP_VIS_01_14] How the project theme stands: no root or no file, drawn, or there but not a theme. */
export type ThemeStatus = 'none' | 'used' | 'rejected'

/** What a drawing was drawn with: the theme and its key (a ProjectTheme is one). */
export type Look = { readonly theme: Theme; readonly key: string }

/** [SP_VIS_01_14] The theme the mod draws a project with; in the module's memory only. */
export type ProjectTheme = {
  readonly status: ThemeStatus
  readonly theme: Theme
  /** `source: theme`: one error when `rejected`, the warnings when `used`, none when `none`. */
  readonly problems: readonly VisError[]
  /** The print of the content: the same for files of the same content, however written. */
  readonly key: string
  /** The file's modification time and size at the read (`<mtime>:<size>`); null: no file or no root. */
  readonly stamp: string | null
}

/** [SP_VIS_01_14] No root or no file: the mod's theme. */
export const NO_THEME: ProjectTheme = Object.freeze({ status: 'none', theme: THEME, problems: Object.freeze([]), key: 'none', stamp: null })

/** The context the tools draw a project in: the module's ThemeMemory, the project root and the session id. */
export type ThemeContext = { memory: ThemeMemory; root(): Promise<string | undefined>; session(): Promise<string> }

/**
 * [SP_VIS_01_14] ThemeMemory: per project root the last ProjectTheme read, per session `reported`, the key of the last
 * theme report that reached the agent (`none` at first). It does not outlive the module: a new process reports again.
 */
export class ThemeMemory {
  private readonly roots = new Map<string, ProjectTheme>()
  private readonly reported = new Map<string, string>()
  private last: string | null = null

  /** The theme last read for `root`. */
  of(root: string): ProjectTheme | undefined {
    return this.roots.get(root)
  }

  /** Keeps `theme` as `root`'s, the root read last. */
  put(root: string, theme: ProjectTheme): ProjectTheme {
    this.roots.set(root, theme)
    this.last = root
    return theme
  }

  /**
   * [SP_VIS_02_21] The theme of the root read last — the project root of this process — for the places that draw
   * synchronously; NO_THEME before any read.
   */
  current(): ProjectTheme {
    return (this.last !== null ? this.roots.get(this.last) : undefined) ?? NO_THEME
  }

  /** [SP_VIS_02_21] Compare and set in one step: true when `key` differs from the session's `reported`, which becomes `key`. */
  claim(session: string, key: string): boolean {
    if ((this.reported.get(session) ?? NO_THEME.key) === key) return false
    this.reported.set(session, key)
    return true
  }
}

/** A problem of the theme file. */
function themeError(code: string, severity: 'error' | 'warning', path: string, message: string): VisError {
  return { source: 'theme', code, severity, statement: null, component: null, path, message: clip(message), hint: null }
}

/** [SP_VIS_02_21] What the form check gave: the one reason the file is not a theme, or its palette and the fields not read. */
export type ParsedTheme = { rejected: VisError } | { light: string[]; dark: string[]; ignored: VisError[] }

const COLOR = /^#[0-9a-fA-F]{6}$/

/** A text on one line: escaped as a JSON string without its quotes, and the line separators JSON leaves (U+0085, U+2028, U+2029) as `\uXXXX`. */
function oneLine(text: string): string {
  return JSON.stringify(text).slice(1, -1).replace(/[\u0085\u2028\u2029]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
}

/** A value as a form message quotes it: on one line, up to 20 characters. */
function quoted(value: unknown): string {
  return cutText(typeof value === 'string' ? oneLine(value) : (JSON.stringify(value) ?? String(value)), 20)
}

/** A field name as a warning's path names it: on one line, up to 20 characters. */
function fieldName(field: string): string {
  return cutText(oneLine(field), 20)
}

/** [SP_VIS_02_21] The form of a theme file, conditions 1–7 of the table «Форма» (8 needs the theme: `themeOf`). */
export function parseThemeFile(text: string): ParsedTheme {
  const reject = (path: string, message: string): ParsedTheme => ({ rejected: themeError('theme-invalid', 'error', path, message) })
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (e) {
    return reject('/', `not JSON: ${firstLine(messageOf(e))}`)
  }
  if (!isObj(data)) return reject('/', 'expected an object with palette')
  const palette = data.palette
  if (!isObj(palette)) return reject('/palette', 'expected an object with light and dark')
  for (const mode of ['light', 'dark'] as const) {
    if (!Array.isArray(palette[mode])) return reject(`/palette/${mode}`, 'expected a list of colours')
  }
  const light = palette.light as unknown[]
  const dark = palette.dark as unknown[]
  if (light.length < 1 || light.length > THEME_MAX_COLORS) return reject('/palette/light', `${light.length} colours; the palette takes 1 to ${THEME_MAX_COLORS}`)
  for (const [mode, list] of [['light', light], ['dark', dark]] as const) {
    const bad = list.findIndex(c => typeof c !== 'string' || !COLOR.test(c))
    if (bad >= 0) return reject(`/palette/${mode}/${bad}`, `${quoted(list[bad])} is not a #rrggbb colour`)
  }
  if (dark.length !== light.length) return reject('/palette/dark', `${dark.length} dark colours for ${light.length} light`)
  // Fields the mod does not read, in the order of the file: `palette`'s own where `palette` stands.
  const ignored: VisError[] = []
  const unread = (path: string): void => {
    ignored.push(themeError('theme-ignored', 'warning', path, 'the mod reads only palette.light and palette.dark'))
  }
  for (const field of Object.keys(data)) {
    if (field !== 'palette') unread(`/${fieldName(field)}`)
    else for (const inner of Object.keys(palette)) if (inner !== 'light' && inner !== 'dark') unread(`/palette/${fieldName(inner)}`)
  }
  const lower = (list: unknown[]): string[] => list.map(c => (c as string).toLowerCase())
  return { light: lower(light), dark: lower(dark), ignored }
}

/** [SP_VIS_01_14] A file that is there but is not drawn: THEME, its one error. */
function rejectedTheme(error: VisError): ProjectTheme {
  return { status: 'rejected', theme: THEME, problems: [error], key: `rejected:${error.code}:${error.path ?? '/'}:${error.message}`, stamp: null }
}

/**
 * [SP_VIS_02_21] The ProjectTheme of a file's text (no stamp): the form, the table of dark pairs (condition 8: the first
 * slot whose colour or tint meets another role), then the colour checks of `light` and of `dark`.
 */
export function themeOf(text: string): ProjectTheme {
  const parsed = parseThemeFile(text)
  if ('rejected' in parsed) return rejectedTheme(parsed.rejected)
  const { theme, conflicts } = projectTheme(parsed.light, parsed.dark)
  const clash = conflicts[0]
  if (clash) {
    return rejectedTheme(themeError('theme-invalid', 'error', `/palette/light/${clash.slot ?? 0}`, `${clash.color} would change ${clash.role} in the dark theme`))
  }
  const problems = [...parsed.ignored, ...checkPalette(parsed.light, 'light'), ...checkPalette(parsed.dark, 'dark')]
  const ignored = parsed.ignored.length > 0 ? `;ignored:${parsed.ignored.map(p => p.path).join(',')}` : ''
  return { status: 'used', theme, problems, key: `used:${parsed.light.join(',')}/${parsed.dark.join(',')}${ignored}`, stamp: null }
}

/**
 * [SP_VIS_02_21] ProjectTheme(root): no root — NO_THEME with no disk access; else one stat of the file: the stamp
 * ThemeMemory holds for the root — its theme, no read; no file — NO_THEME; else the file is read by the reader of the
 * session view's files and becomes the root's record. A stat that fails otherwise reads as for a changed stamp.
 * Never rejects: an unexpected failure keeps the root's last theme, with a debug line (rule ERR-01).
 */
export async function readTheme(host: HostIO, memory: ThemeMemory, root: string | null | undefined): Promise<ProjectTheme> {
  if (!root) return NO_THEME
  try {
    let stamp: string | null | undefined
    try {
      const st = await host.stat(`${trimSlash(root)}/${THEME_PATH}`)
      stamp = st ? `${st.mtime}:${st.size}` : null
    } catch (e) {
      host.debug(`visual: theme: ${THEME_PATH} cannot be asked for its time (${firstLine(messageOf(e))}); read again`)
      stamp = undefined
    }
    if (stamp === null) return memory.put(root, NO_THEME)
    const had = memory.of(root)
    if (stamp !== undefined && had?.stamp === stamp) return had
    const file = await readProjectFile(host, root, THEME_FILE, THEME_MAX_BYTES)
    if (file.kind === 'missing') return memory.put(root, NO_THEME)
    const read = file.kind === 'ok' ? themeOf(file.text) : rejectedTheme(themeError('theme-unreadable', 'error', '/', file.reason))
    // A failed read (a `realpath` past its time limit, a refused read) may pass: it keeps no stamp, so the next drawing reads again.
    const kept = file.kind === 'error' && file.code === 'UNREADABLE' ? null : (stamp ?? null)
    return memory.put(root, { ...read, stamp: kept })
  } catch (e) {
    host.debug(`visual: theme: ${THEME_PATH} not read: ${firstLine(messageOf(e))}`)
    return memory.of(root) ?? NO_THEME
  }
}
