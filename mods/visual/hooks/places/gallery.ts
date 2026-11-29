// [SP_VIS_02_13] The pane's gallery: which visualization it shows, the moves of the selection
// (`select`, `previous`, `next`, `to-pane`; §02_14) and what the pane draws (PaneState). The pane's
// elements are drawn by pane.tsx; register.tsx only binds the port (rule STRUCT-02).

import type { GalleryIndex } from '../model'
import { id8 } from '../model'
import type { ToolContext } from '../show'
import { galleryPath, readGallery, readRecord, writeJson } from '../store'
import { type CardState, fileCard, recordState } from './cards'
import { pendingKey } from './forms'
import type { GalleryItem, PlacesIO, PlacesMemory } from './port'
import { uiPage } from './texts'

/** [SP_VIS_02_13] The visualization the pane shows: `selected` when it is in `order`, else the newest. */
export function shownOf(gallery: GalleryIndex): string | null {
  const { order, selected } = gallery
  return selected !== null && order.includes(selected) ? selected : order[order.length - 1] ?? null
}

/** [SP_VIS_02_14] The gallery with `id` selected; unchanged (the same object) when `id` is not in `order`. */
export function withSelected(gallery: GalleryIndex, id: string): GalleryIndex {
  return gallery.order.includes(id) && gallery.selected !== id ? { ...gallery, selected: id } : gallery
}

/**
 * [SP_VIS_02_13] The gallery after `Previous` (the older one) or `Next` (the newer one) from the shown
 * visualization; unchanged at the end, with no wrap.
 */
export function stepped(gallery: GalleryIndex, step: 'previous' | 'next'): GalleryIndex {
  const shown = shownOf(gallery)
  if (shown === null) return gallery
  const to = gallery.order[gallery.order.indexOf(shown) + (step === 'next' ? 1 : -1)]
  return to === undefined ? gallery : { ...gallery, selected: to }
}

/**
 * [SP_VIS_01_03] One change of the gallery on its chain: read, change, write when it changed. True when
 * it was written; the change returns the same object for none.
 */
export async function changeGallery(ctx: ToolContext, dir: string, change: (gallery: GalleryIndex) => GalleryIndex): Promise<boolean> {
  const path = galleryPath(dir)
  return ctx.chains.run(path, async () => {
    const before = await readGallery(ctx.io, dir)
    const after = change(before)
    if (after === before) return false
    await writeJson(ctx.io, path, after)
    return true
  })
}

/** [SP_VIS_02_13] The label of a gallery item: `<title> · <HH:MM>` in local time; an unread record's, `vis:<id8>` alone. */
export function itemLabel(item: GalleryItem): string {
  if (!Number.isFinite(item.at)) return item.title
  const at = new Date(item.at)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${item.title} · ${pad(at.getHours())}:${pad(at.getMinutes())}`
}

/** [SP_VIS_02_13] What the pane draws. */
export type PaneState = {
  /** The gallery from the newest to the oldest. */
  items: GalleryItem[]
  /** The id it shows; null for an empty gallery. */
  shown: string | null
  /** No older one: `Previous` does nothing. */
  oldest: boolean
  /** No newer one: `Next` does nothing. */
  newest: boolean
  /** The card of the shown visualization; null when its record does not read. */
  card: CardState | null
  /** [SP_VIS_02_12] [SP_VIS_02_15] UI_PAGE, and the address the pane links while the server runs. */
  page: { line: string; address: string | null }
}

/** [SP_VIS_02_13] The label of an item whose record does not read: `vis:<id8>`. */
function unread(id: string): GalleryItem {
  return { id, id8: id8(id), title: `vis:${id8(id)}`, at: Number.NaN }
}

/** [SP_VIS_02_15] The page line of the session folder `dir`: this module's server there, else `stopped`. */
function pageLine(mem: PlacesMemory, dir: string | null): PaneState['page'] {
  const run = mem.page.run
  if (!run || run.dir !== dir) return { line: uiPage('stopped'), address: null }
  const { status, reason } = run.record
  return { line: uiPage(status, run.address, reason), address: status === 'running' ? run.address : null }
}

/**
 * [SP_VIS_02_13] The pane of the current session: the gallery's items (labels read once per id), the shown
 * visualization as a card (memory, else its file), the page line. `ctx`: the caller's operation (rule CONC-01).
 */
export async function paneState(io: PlacesIO, mem: PlacesMemory, ctx: ToolContext = io.context()): Promise<PaneState> {
  const folder = await ctx.folder()
  const page = pageLine(mem, 'dir' in folder ? folder.dir : null)
  const empty: PaneState = { items: [], shown: null, oldest: true, newest: true, card: null, page }
  if ('reason' in folder) return empty
  const gallery = await readGallery(ctx.io, folder.dir)
  const shown = shownOf(gallery)
  if (shown === null) return empty
  const items = await Promise.all([...gallery.order].reverse().map(async id => {
    const known = mem.items.get(id)
    if (known) return known
    const rec = mem.cards.get(id)?.record ?? await readRecord(ctx.io, folder.dir, id)
    if (!rec) return unread(id)
    const item: GalleryItem = { id, id8: id8(id), title: rec.title, at: rec.createdAt }
    mem.items.set(id, item)
    return item
  }))
  const entry = await mem.cards.load(shown, () => fileCard(ctx, folder, shown))
  const at = gallery.order.indexOf(shown)
  return {
    items,
    shown,
    oldest: at <= 0,
    newest: at === gallery.order.length - 1,
    card: entry ? recordState(entry, false, control => !mem.pending.has(pendingKey(shown, control))) : null,
    page,
  }
}
