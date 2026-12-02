// [SP_VIS_01_08] THEME ([SP_VIS_DEC_03]): the light palette and the fonts of every drawing, and DARK, the
// palette a dark theme shows: the drawing keeps light colours in its attributes and a `<style>` maps each
// one used to its dark pair under `@media (prefers-color-scheme: dark)` (`darkStyle` in `svg.ts`). One
// place for these literals (rule STRUCT-01).

/** Tones of nodes, items and texts. */
export type Tones = { active: string; done: string; warn: string; error: string; muted: string }

/** [SP_VIS_01_08] Colours and fonts of a drawing. */
export type Theme = {
  /** Background of the drawing. */
  background: string
  /** Background of a card and of a code block. */
  card: string
  /** Background of a table header and of a progress track. */
  header: string
  border: string
  text: string
  muted: string
  tones: Tones
  /** Series and groups, in turn. */
  palette: readonly string[]
  font: { family: string; size: number }
  code: { family: string; size: number }
  /** [SP_VIS_01_08] Light colour → its dark pair; none: the drawing has no dark style. */
  dark?: ReadonlyMap<string, string>
}

/** [SP_VIS_01_08] The light column of the table in §01_08, before its dark pairs are added. */
const LIGHT: Theme = {
  background: '#ffffff',
  card: '#f7f8fa',
  header: '#eef1f5',
  border: '#d0d5dd',
  text: '#1f2328',
  muted: '#6b7280',
  tones: { active: '#2563eb', done: '#16a34a', warn: '#b45309', error: '#dc2626', muted: '#9ca3af' },
  // The reference palette of the host's `dataviz` skill in its order (C_VIS_DEC_20): it passes the checks of §02_21 in both modes.
  palette: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  font: { family: 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif', size: 14 },
  code: { family: 'ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace', size: 13 },
}

/** [SP_VIS_01_08] The dark column of the table in §01_08 (fonts are the same). */
export const DARK: Theme = {
  background: '#1e1e1e',
  card: '#26282c',
  header: '#2e3137',
  border: '#454a53',
  text: '#e6e8eb',
  muted: '#9ba3af',
  tones: { active: '#60a5fa', done: '#4ade80', warn: '#f59e0b', error: '#f87171', muted: '#6b7280' },
  palette: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
  font: LIGHT.font,
  code: LIGHT.code,
}

/** [SP_VIS_01_08] Line height in font sizes. */
export const LINE_HEIGHT = 1.4

/** [SP_VIS_02_08] The background of a Sequence note, light and dark (§01_08). */
export const NOTE_FILL = '#fff8db'
const NOTE_FILL_DARK = '#3a3420'

/**
 * [SP_VIS_01_08] The light backing under an embedded image (`Svg`, `Diagram`): a colour with no dark pair,
 * so the dark style leaves it light and an image drawn for a light ground (a transparent mermaid output,
 * black strokes) stays readable in a dark theme (review of phase 10, F5).
 */
export const IMAGE_BACKING = '#fdfdfd'

/** [SP_VIS_01_08] Shares of the tints a drawing uses: an `active` node's fill, a flow group's frame and its border. */
export const ACTIVE_FILL = 0.12
export const GROUP_FILL = 0.08
export const GROUP_STROKE = 0.45

/** `share` of `color` over `base` (`#rrggbb` in and out). */
function mix(base: string, color: string, share: number): string {
  const channel = (k: number): string => {
    const b = parseInt(base.slice(1 + 2 * k, 3 + 2 * k), 16)
    const c = parseInt(color.slice(1 + 2 * k, 3 + 2 * k), 16)
    return Math.round(b + (c - b) * share).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(1)}${channel(2)}`
}

/** A light fill of a colour: `share` of it over the light background (white). */
export function tint(color: string, share: number): string {
  return mix(LIGHT.background, color, share)
}

/**
 * [SP_VIS_01_08] [SP_VIS_02_21] A light colour two roles pair differently: the colour, the role that had it first
 * (`the mod's background`, `the active tone`, `the active fill`, `slot <j>`) and the palette slot whose colour or
 * tint met it (null for the mod's own roles, which must have none).
 */
export type PairConflict = { color: string; role: string; slot: number | null }

/** The roles of the mod's surfaces and texts, by the names a conflict gives them. */
const ROLE_NAMES = { background: 'background', card: 'card', header: 'header', border: 'border', text: 'text', muted: 'muted text' } as const

/**
 * [SP_VIS_01_08] The dark pair of every light colour a drawing may use: the mod's roles first (surfaces, texts,
 * tones, the note, the active fill), then each palette slot in order with its two group tints (each tint the
 * same share of the dark colour over the dark background). A light colour already paired to another dark one,
 * or IMAGE_BACKING (which never has a pair), is a conflict and keeps its first pair; the theme of §01_08 has none.
 */
export function darkPairs(light: Theme, dark: Theme): { pairs: Map<string, string>; conflicts: PairConflict[] } {
  const pairs = new Map<string, string>()
  const owners = new Map<string, string>()
  const conflicts: PairConflict[] = []
  const pair = (l: string, d: string, role: string, slot: number | null): void => {
    if (l === IMAGE_BACKING) {
      conflicts.push({ color: l, role: "the mod's image backing", slot })
      return
    }
    const had = pairs.get(l)
    if (had === undefined) {
      pairs.set(l, d)
      owners.set(l, role)
    } else if (had !== d) conflicts.push({ color: l, role: owners.get(l)!, slot })
  }
  for (const role of ['background', 'card', 'header', 'border', 'text', 'muted'] as const) pair(light[role], dark[role], `the mod's ${ROLE_NAMES[role]}`, null)
  for (const tone of ['active', 'done', 'warn', 'error', 'muted'] as const) pair(light.tones[tone], dark.tones[tone], `the ${tone} tone`, null)
  pair(NOTE_FILL, NOTE_FILL_DARK, "the mod's note", null)
  pair(tint(light.tones.active, ACTIVE_FILL), mix(dark.background, dark.tones.active, ACTIVE_FILL), 'the active fill', null)
  light.palette.forEach((c, i) => {
    const d = dark.palette[i % dark.palette.length]!
    pair(c, d, `slot ${i}`, i)
    pair(tint(c, GROUP_FILL), mix(dark.background, d, GROUP_FILL), `slot ${i}`, i)
    pair(tint(c, GROUP_STROKE), mix(dark.background, d, GROUP_STROKE), `slot ${i}`, i)
  })
  return { pairs, conflicts }
}

/** [SP_VIS_01_08] The theme of the table in §01_08: the light palette with its dark pairs. */
export const THEME: Theme = { ...LIGHT, dark: darkPairs(LIGHT, DARK).pairs }

/**
 * [SP_VIS_01_14] THEME with the project's series palette (lower case, `light[i]` paired with `dark[i]`) and its
 * dark pairs counted again from the same table; `conflicts` as in `darkPairs` (a theme with any is not drawn).
 */
export function projectTheme(light: readonly string[], dark: readonly string[]): { theme: Theme; conflicts: PairConflict[] } {
  const palette = light.map(c => c.toLowerCase())
  const { pairs, conflicts } = darkPairs({ ...LIGHT, palette }, { ...DARK, palette: dark.map(c => c.toLowerCase()) })
  return { theme: { ...LIGHT, palette, dark: pairs }, conflicts }
}

/** A colour of the palette by position, in turn. */
export function paletteColor(theme: Theme, index: number): string {
  return theme.palette[index % theme.palette.length]!
}
