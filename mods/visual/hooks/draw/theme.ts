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
  palette: ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#dc2626', '#4b5563', '#db2777'],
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
  palette: ['#60a5fa', '#4ade80', '#fbbf24', '#c084fc', '#22d3ee', '#f87171', '#9ca3af', '#f472b6'],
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
 * [SP_VIS_01_08] The dark pair of every light colour a drawing may use: the table row by row, and each
 * tint as the same share of the dark colour over the dark background. `conflicts` names a light colour
 * two roles pair differently (the table must have none).
 */
export function darkPairs(light: Theme, dark: Theme): { pairs: Map<string, string>; conflicts: string[] } {
  const pairs = new Map<string, string>()
  const conflicts: string[] = []
  const pair = (l: string, d: string): void => {
    const had = pairs.get(l)
    if (had === undefined) pairs.set(l, d)
    else if (had !== d) conflicts.push(l)
  }
  for (const role of ['background', 'card', 'header', 'border', 'text', 'muted'] as const) pair(light[role], dark[role])
  for (const tone of ['active', 'done', 'warn', 'error', 'muted'] as const) pair(light.tones[tone], dark.tones[tone])
  light.palette.forEach((c, i) => pair(c, dark.palette[i % dark.palette.length]!))
  pair(NOTE_FILL, NOTE_FILL_DARK)
  pair(tint(light.tones.active, ACTIVE_FILL), mix(dark.background, dark.tones.active, ACTIVE_FILL))
  light.palette.forEach((c, i) => {
    const d = dark.palette[i % dark.palette.length]!
    pair(tint(c, GROUP_FILL), mix(dark.background, d, GROUP_FILL))
    pair(tint(c, GROUP_STROKE), mix(dark.background, d, GROUP_STROKE))
  })
  return { pairs, conflicts }
}

/** [SP_VIS_01_08] The theme of the table in §01_08: the light palette with its dark pairs. */
export const THEME: Theme = { ...LIGHT, dark: darkPairs(LIGHT, DARK).pairs }

/** A colour of the palette by position, in turn. */
export function paletteColor(theme: Theme, index: number): string {
  return theme.palette[index % theme.palette.length]!
}
