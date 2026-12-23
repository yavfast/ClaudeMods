// [SP_VIS_02_11] What the picture slot of a card holds on a surface. The surface is the name `e.surface`
// gives; the element table is the same on every surface (p95), so it says nothing here.

import { SVG_ALT_CHARS, SVG_HOST_LIMIT, SVG_WIDTH_LIMIT } from '../constants'
import type { Drawing } from '../draw/draw'
import { cutText } from '../errors'
import { TEXT_SURFACE_NOTE, UI_TOO_LARGE } from './texts'

/** [SP_VIS_02_11] The surfaces that draw `Svg`. */
export type SvgSurface = 'vscode' | 'desktop' | 'mobile'

/** [SP_VIS_02_11] Whether a surface draws `Svg` (VS Code, desktop, mobile); the terminal and an unknown one do not. */
export function drawsSvg(surface: string | undefined): surface is SvgSurface {
  return surface === 'vscode' || surface === 'desktop' || surface === 'mobile'
}

/** [SP_VIS_02_11] The picture slot: an `Svg`, or the text alternative with a note line under it. */
export type PictureSlot =
  | { kind: 'svg'; source: string; alt: string; width: number }
  | { kind: 'text'; text: string; note: string }

/**
 * [SP_VIS_02_11] The picture slot of a drawing on a surface; null for an empty drawing (controls only).
 * `alternative` gives the text alternative, read only where it is shown.
 */
export function pictureSlot(svgSurface: boolean, drawing: Drawing, alternative: () => string): PictureSlot | null {
  if (drawing.svg === '') return null
  if (!svgSurface) return { kind: 'text', text: alternative(), note: TEXT_SURFACE_NOTE }
  if (drawing.svg.length > SVG_HOST_LIMIT) return { kind: 'text', text: alternative(), note: UI_TOO_LARGE }
  return {
    kind: 'svg',
    source: drawing.svg,
    alt: cutText(alternative(), SVG_ALT_CHARS),
    // Past the host's limit the surface shows the picture smaller, whole.
    width: Math.min(drawing.width, SVG_WIDTH_LIMIT),
  }
}
