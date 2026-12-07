// [SP_VIS_01_15] [SP_VIS_02_22] The width of a place: the width W a card and the pane lay a picture out at, from the
// cells the host measured (`e.viewport.columns`), and the watch of the width above the prompt that asks the host to
// redraw the cards once it settled (the host does not ask them again by itself, plugin-hooks 148). Pure: register.tsx
// passes `e.surface`, `e.viewport` and a port (rule STRUCT-02).

import {
  BAND_FULL_COLS, CARD_MARGIN_PX, DRAW_WIDTH, PANE_MARGIN_PX, PLACE_CELL_PX, WIDTH_MAX, WIDTH_MIN, WIDTH_SETTLE_MS, WIDTH_STEP,
} from '../constants'
import { messageOf } from '../store'
import { drawsSvg } from './surface'

/** The viewport of a render request as the mod reads it: `columns` only, checked, not trusted (input from the host). */
export type ViewportLike = { readonly columns?: unknown } | undefined

/** [SP_VIS_01_15] The places laid out at their width: the card (and the place above the prompt) and the pane's body. */
export type WidthPlace = 'card' | 'pane'

/** [SP_VIS_01_15] `columns` of a viewport when it is a finite number ≥ 1, else null. */
function columnsOf(viewport: ViewportLike): number | null {
  const cols = viewport?.columns
  return typeof cols === 'number' && Number.isFinite(cols) && cols >= 1 ? cols : null
}

/**
 * [SP_VIS_01_15] The width of a place in SVG units: cells × PLACE_CELL_PX less its margin, a step down, within bounds; a
 * card whose band above the prompt has stopped growing (BAND_FULL_COLS) takes at least DRAW_WIDTH, since the
 * conversation may be wider than the band.
 */
export function placeWidth(viewport: ViewportLike, place: WidthPlace): number {
  const cols = columnsOf(viewport)
  if (cols === null) return DRAW_WIDTH
  const px = Math.floor(cols) * PLACE_CELL_PX - (place === 'card' ? CARD_MARGIN_PX : PANE_MARGIN_PX)
  const step = Math.floor(px / WIDTH_STEP) * WIDTH_STEP
  const w = place === 'card' && cols >= BAND_FULL_COLS ? Math.max(step, DRAW_WIDTH) : step
  return Math.min(WIDTH_MAX, Math.max(WIDTH_MIN, w))
}

/**
 * [SP_VIS_01_15] The width memory of the module instance, shared by its sessions (the width is the window's): what the
 * place above the prompt last showed (`seen`), what the cards were last asked to redraw for (`drawn`; the first seen is
 * the base line), the one pending redraw, and the width of the last card request with a viewport (the stream's width).
 */
export class WidthMemory {
  seen: number | null = null
  drawn: number | null = null
  timer: { cancel(): void } | null = null
  card: number = DRAW_WIDTH
}

/** [SP_VIS_01_15] What a place asks for: the width W of its picture, and whether a table picture is the host's own. */
export type PlaceView = { readonly width: number; readonly native: boolean }

/** [SP_VIS_01_15] DRAW_WIDTH, no native table: the page, `save`, a surface without `Svg`, the tests. */
export const PAGE_PLACE: PlaceView = { width: DRAW_WIDTH, native: false }

/**
 * [SP_VIS_02_22] The place of a card or pane request: on a surface that draws `Svg`, its width (a card request with a
 * measured width also sets the stream's width) and the native table; elsewhere PAGE_PLACE, the memory unchanged (the
 * terminal shows no picture, only the text alternative).
 */
export function placeOf(memory: WidthMemory, surface: string | undefined, viewport: ViewportLike, place: WidthPlace): PlaceView {
  if (!drawsSvg(surface)) return PAGE_PLACE
  const width = placeWidth(viewport, place)
  if (place === 'card' && columnsOf(viewport) !== null) memory.card = width
  return { width, native: true }
}

/** [SP_VIS_02_22] What the watch of the width uses of the host: a cancellable timer, the redraw, the debug log. */
export type WidthPort = {
  after(ms: number, fn: () => void): { cancel(): void }
  invalidate(): void
  debug(line: string): void
}

/**
 * [SP_VIS_02_22] п. 4–5 One request of the place above the prompt. On a surface that draws `Svg` with measured columns:
 * the first width is the base line; a width other than the one drawn (re)arms one timer of WIDTH_SETTLE_MS from the
 * last change of `seen` (a repeat of the same width keeps it, so a strip drawn often never postpones the redraw); back
 * to the width drawn — the timer goes. The timer asks the host to redraw every card once, when `seen` still differs.
 */
export function observeWidth(memory: WidthMemory, surface: string | undefined, viewport: ViewportLike, port: WidthPort): void {
  if (!drawsSvg(surface) || columnsOf(viewport) === null) return
  const w = placeWidth(viewport, 'card')
  const before = memory.seen
  memory.seen = w
  if (memory.drawn === null) {
    memory.drawn = w
    return
  }
  if (w === memory.drawn) {
    memory.timer?.cancel()
    memory.timer = null
    return
  }
  if (memory.timer !== null && w === before) return
  memory.timer?.cancel()
  memory.timer = null
  const fire = (): void => {
    memory.timer = null
    if (memory.seen === null || memory.seen === memory.drawn) return
    memory.drawn = memory.seen
    try {
      port.invalidate()
    } catch (err) {
      port.debug(`visual: width redraw failed: ${messageOf(err)}`)
    }
  }
  try {
    memory.timer = port.after(WIDTH_SETTLE_MS, fire)
  } catch (err) {
    // No timer here: the redraw goes at once (the live probe's path, spike Entry 4), so the width is not lost.
    port.debug(`visual: width timer failed, redrawn at once: ${messageOf(err)}`)
    fire()
  }
}
