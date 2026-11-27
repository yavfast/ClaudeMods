// [SP_VIS_01_08] THEME ([SP_VIS_DEC_03]): the one light palette and the fonts of every drawing. The
// theme of VS Code does not reach it; one place for these literals (rule STRUCT-01).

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
}

/** [SP_VIS_01_08] The theme of the table in §01_08. */
export const THEME: Theme = {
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

/** [SP_VIS_01_08] Line height in font sizes. */
export const LINE_HEIGHT = 1.4

/** [SP_VIS_02_08] The background of a Sequence note. */
export const NOTE_FILL = '#fff8db'

/** A light fill of a colour: `share` of it over white (`#rrggbb` in and out). */
export function tint(color: string, share: number): string {
  const channel = (k: number): string => {
    const c = parseInt(color.slice(1 + 2 * k, 3 + 2 * k), 16)
    return Math.round(255 - (255 - c) * share).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(1)}${channel(2)}`
}

/** A colour of the palette by position, in turn. */
export function paletteColor(theme: Theme, index: number): string {
  return theme.palette[index % theme.palette.length]!
}
