// [PL_VIS_P19] The width of a place (§01_15, §02_22): the watch of the width above the prompt that asks the host to
// redraw the cards once it settled, and a card's picture laid out at the width of its place, kept per key.
// Keep-Test: the contract of SP_VIS_05_01 «Спостереження ширини» and «Картка на ширині місця» — the host never asks the
// cards again on a width change, so these timers and keys are all that redraws them; a live run checks one window.

import { expect, test } from 'claude-code/testing'
import { DRAW_WIDTH, WIDTH_MEMORY, WIDTH_SETTLE_MS } from '../hooks/constants'
import { draw } from '../hooks/draw/draw'
import type { VisError } from '../hooks/errors'
import { THEME } from '../hooks/draw/theme'
import { parse } from '../hooks/notation/parse'
import { validate, type TreeNode } from '../hooks/notation/validate'
import { VOCAB_V1 } from '../hooks/notation/vocab'
import { type CardEntry, inputRecord, placedPicture, recordState } from '../hooks/places/cards'
import { observeWidth, placeOf, WidthMemory, type WidthPort } from '../hooks/places/width'
import { NO_THEME } from '../hooks/projecttheme'
import type { CardPicture } from '../hooks/streams'

/** A port with a hand-driven clock: timers fire on `advance`. */
class FakePort implements WidthPort {
  now = 0
  redraws = 0
  lines: string[] = []
  fail = false
  private timers: { at: number; fn: () => void; live: boolean }[] = []
  after(ms: number, fn: () => void): { cancel(): void } {
    const timer = { at: this.now + ms, fn, live: true }
    this.timers.push(timer)
    return { cancel: () => { timer.live = false } }
  }
  invalidate(): void {
    if (this.fail) throw new Error('boom')
    this.redraws += 1
  }
  debug(line: string): void {
    this.lines.push(line)
  }
  advance(ms: number): void {
    this.now += ms
    for (const timer of this.timers) {
      if (timer.live && timer.at <= this.now) {
        timer.live = false
        timer.fn()
      }
    }
  }
}

test('the watch of the width: the first width is the base line; a change within a step redraws nothing; a step redraws once after the pause from its last change; a return within the pause and the terminal redraw nothing [SP_VIS_02_22] [SP_VIS_05_01]', () => {
  const mem = new WidthMemory()
  const port = new FakePort()
  const at = (columns: number, surface = 'vscode'): void => observeWidth(mem, surface, { columns }, port)
  at(69)
  port.advance(WIDTH_SETTLE_MS * 2)
  expect([mem.seen, mem.drawn, port.redraws]).toEqual([720, 720, 0])
  at(71)
  port.advance(WIDTH_SETTLE_MS * 2)
  expect([mem.seen, port.redraws]).toEqual([720, 0])

  // A drag: 66 → 62 → 63 within the pause; 63 repeats the width of 62, so the timer runs from the last change (62), not
  // from the repeat: a strip drawn often never postpones the redraw.
  at(66)
  port.advance(100)
  at(62)
  port.advance(300)
  at(63)
  port.advance(WIDTH_SETTLE_MS - 300 - 1)
  expect(port.redraws).toBe(0)
  port.advance(1)
  expect([mem.drawn, port.redraws]).toEqual([520, 1])
  at(68)
  port.advance(WIDTH_SETTLE_MS)
  expect([mem.drawn, port.redraws]).toEqual([600, 2])

  // Back to the width drawn within the pause: nothing.
  at(70)
  port.advance(100)
  at(68)
  port.advance(WIDTH_SETTLE_MS * 2)
  expect([mem.drawn, port.redraws]).toEqual([600, 2])

  // The terminal and a request with no measured columns leave the memory as it is.
  at(30, 'terminal')
  observeWidth(mem, 'vscode', undefined, port)
  observeWidth(mem, 'vscode', { columns: 0 }, port)
  port.advance(WIDTH_SETTLE_MS * 2)
  expect([mem.seen, mem.drawn, mem.timer, port.redraws]).toEqual([600, 600, null, 2])

  // A failed redraw leaves one debug line; the new width stays drawn.
  port.fail = true
  at(53)
  port.advance(WIDTH_SETTLE_MS)
  expect([mem.drawn, port.lines]).toEqual([440, ['visual: width redraw failed: boom']])
})

function treeOf(source: string): TreeNode {
  return validate(parse(source), VOCAB_V1).tree!
}

function problem(code: string, severity: 'error' | 'warning'): VisError {
  return { source: 'draw', code, severity, statement: null, component: null, path: null, message: 'm', hint: null }
}

/** A shown card of `source` as its call drew it (DRAW_WIDTH). */
function cardOf(source: string, rep: 'line' | null = null): CardEntry {
  const tree = treeOf(source)
  const picture: CardPicture = { drawing: draw(tree, THEME), tree, alt: null, converted: new Map(), look: NO_THEME, width: DRAW_WIDTH }
  const record = inputRecord('toolu_w', { title: 'W', source }, 0)
  return { record: { ...record, stage: 'shown', state: { ...record.state, rep }, warnings: [problem('over-budget', 'warning')] }, picture, saved: true }
}

const CHART = 'root = BarChart(["a", "b", "c"], [Series("x", [1, 2, 3])], null, ["line"])'

test('a card at the width of its place: drawn at W once per key, the representation at W, the status line by the record; a failure at W leaves the call\'s picture and a debug line [SP_VIS_02_22] [SP_VIS_01_15] [SP_VIS_05_01]', () => {
  const widths = new WidthMemory()
  const entry = cardOf(CHART)
  const narrow = placeOf(widths, 'vscode', { columns: 53 }, 'card')
  const first = recordState(entry, false, undefined, undefined, narrow)
  expect([narrow, widths.card, first.picture?.width, first.picture?.drawing.width, first.native]).toEqual([{ width: 440, native: true }, 440, 440, 440, null])
  const wide = recordState(entry, false, undefined, undefined, placeOf(widths, 'vscode', { columns: 60 }, 'card'))
  expect(wide.picture?.drawing.width).toBe(520)
  // Back to the narrow width: the drawing from memory, not drawn again.
  expect(recordState(entry, false, undefined, undefined, narrow).picture?.drawing).toBe(first.picture?.drawing)
  // The status line stays the record's: the drawing at W reports nothing.
  expect(first.status).toEqual(['0 errors, 1 warning — see the tool result'])
  // No measured width (the page, a terminal): the call's own picture.
  expect(recordState(entry, false).picture).toBe(entry.picture)
  expect(placeOf(widths, 'terminal', { columns: 53 }, 'card')).toEqual({ width: DRAW_WIDTH, native: false })

  const line = recordState(cardOf(CHART, 'line'), false, undefined, undefined, narrow)
  expect([line.rep, line.picture?.width, line.picture?.drawing.width]).toEqual(['line', 440, 440])

  const lines: string[] = []
  const picture = entry.picture!
  const failed = placedPicture(picture, null, 600, line => lines.push(line), (tree, theme, width, converted) => ({
    ...draw(tree, theme, width, converted), problems: [{ ...problem('draw-failed', 'error'), message: 'boom' }],
  }))
  expect([failed, lines]).toEqual([picture, ['visual: picture not drawn at width 600, the call\'s picture stays: boom']])

  // At most WIDTH_MEMORY widths per picture: the least recently used is drawn again.
  const drawings = Array.from({ length: WIDTH_MEMORY + 1 }, (_, i) => placedPicture(picture, null, 400 + 40 * i).drawing)
  expect(placedPicture(picture, null, 400 + 40 * WIDTH_MEMORY).drawing).toBe(drawings[WIDTH_MEMORY])
  expect(placedPicture(picture, null, 400).drawing).not.toBe(drawings[0])
})
