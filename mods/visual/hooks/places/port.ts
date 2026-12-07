// [SP_VIS_02_12] [SP_VIS_02_13] [SP_VIS_02_14] The places of display as they use the host (PlacesIO,
// bound to `$` in register.tsx) and the module's memory they share: the cards, the streams of `show`,
// the requests waiting, the throttled input writes, the gallery's labels. Pure: the logic is in cards.ts,
// gallery.ts and actions.ts (rule STRUCT-02).

import type { RenderSurface } from 'claude-code'
import { ThemeMemory } from '../projecttheme'
import type { PaneOpen, ToolContext } from '../show'
import { Streams } from '../streams'
import { CARD_MEMORY } from '../constants'
import { CardMemory } from './cards'
import { type PageHost, PageMemory } from './page'
import { WidthMemory } from './width'

/** [SP_VIS_02_14] The host as the places use it. */
export type PlacesIO = {
  /** A context for one operation: the session folder is taken once (rule CONC-01); `signal` aborts a tool call's. */
  context(signal?: AbortSignal): ToolContext
  /** [SP_VIS_03_03] The project root (`$.session.root()`, rule STRUCT-03); undefined when there is none. */
  root(): Promise<string | undefined>
  /** Redraws every card and the pane (`$.ui.invalidate('ui.render')`). */
  invalidate(): void
  /** [SP_VIS_02_13] Opens the pane; `placed: false` with the host's reason when it stays undrawn or the host refused (never rejects). */
  openPane(): Promise<PaneOpen>
  /** [SP_VIS_02_16] Submits a request to the agent; `drop` when the host did not take it. */
  submit(text: string): Promise<{ drop?: string }>
  /** [SP_VIS_02_17] Puts `text` on the clipboard of `surface` (`$.ui.copy`); `copied: false` with the host's reason (never rejects). */
  copy(text: string, surface: RenderSurface): Promise<{ copied: true } | { copied: false; reason: string }>
  /** [SP_VIS_02_17] The engine's platform (`$.session.info()`) and whether the session is hosted (not the person's machine). */
  platform(): Promise<{ platform: string; hosted: boolean }>
  /** [SP_VIS_02_17] Runs `argv` once (`$.process.run`): `ok` on exit 0, else the first line of stderr or the exit code (never rejects). */
  run(argv: string[]): Promise<{ ok: true } | { ok: false; reason: string }>
  /** [SP_VIS_02_14] Appends a draft to the prompt box. */
  fill(text: string): Promise<{ filled: true } | { filled: false; reason: string }>
  /** Calls `fn` once after `ms` milliseconds (`$.clock.after`). */
  later(ms: number, fn: () => void): void
  now(): number
  /** One line of the debug log: what failed and why, never content (rule ERR-01). */
  debug(text: string): void
  /** [SP_VIS_02_15] The page server's host; absent: no page here (the tests' hosts). */
  page?: PageHost
  /**
   * [SP_SESS_02_16] The page server's count of open event streams (`CLIENTS <n>`; 0 when the server ends), for the
   * session view part; absent: the part is off. register.tsx binds it, so the places import nothing of the part.
   */
  onClients?(count: number): void
  /** [SP_SESS_02_18] An event `sess.*` of the page for the session view part; absent: the part is off (skipped). */
  session?(event: Record<string, unknown>): Promise<boolean>
  /**
   * [SP_SESS_02_28] Shows the page's address in the chat for a start nobody asked for (the mod's row in the terminal,
   * a log line elsewhere); absent: the part is off. Never rejects.
   */
  announce?(address: string): Promise<{ shown: true } | { shown: false; reason: string }>
  /** [SP_SESS_02_15] `/visual strip`: the strip closed for the session comes back; absent: the part is off. */
  showStrip?(): Promise<boolean>
}

/** [SP_VIS_02_14] The input writes of one visualization: when the last one ran, and whether one is due. */
export type InputSave = { at: number; due: boolean }

/** [SP_VIS_01_12] An item of the gallery: `at` is the record's `createdAt`. */
export type GalleryItem = { id: string; id8: string; title: string; at: number }

/** The memory of the module the places share. */
export class PlacesMemory {
  /** [SP_VIS_02_21] The cards; each taken in the current theme of `themes`, the module's ThemeMemory. */
  readonly cards: CardMemory
  readonly streams = new Streams()
  /** [SP_VIS_04_03] `<id>/<control key>` of each request waiting for the session. */
  readonly pending = new Set<string>()
  readonly inputs = new Map<string, InputSave>()
  /** [SP_VIS_02_13] The labels of gallery items by id: a record's title and `createdAt` never change. */
  readonly items = new Map<string, GalleryItem>()
  /** [SP_VIS_02_15] The page server of this module instance and its snapshot writes. */
  readonly page = new PageMemory()
  /** [SP_VIS_02_17] What the last `Copy` of each page address did, for the label of its rows. */
  readonly copied = new Map<string, 'copied' | 'failed'>()
  /** [SP_VIS_02_17] The page addresses whose last `Open` failed. */
  readonly openFailed = new Set<string>()
  /** [SP_VIS_01_15] The width memory: one per module instance, shared by its sessions (the width is the window's). */
  readonly width = new WidthMemory()

  /** `themes`: the module's one ThemeMemory, shared with the tools (register.tsx); a test's memory has its own. */
  constructor(readonly themes: ThemeMemory = new ThemeMemory()) {
    this.cards = new CardMemory(CARD_MEMORY, () => themes.current())
  }
}
