// [PL_SESS_P14] [SP_SESS_02_24] The rows of the project map's tree and the groups of its tiles: what stands in the
// drawing, in what order and what is folded — without a measure of text or a colour. The drawer (`session.ts`) and the
// text alternative (`alt.ts`) read the same rows (rule STRUCT-01). From `session/` only types and constants.

import { MAP_CLOSED_MAX, MAP_ROWS_MAX, MAP_TILES_IDLE_MAX } from '../session/constants'
import type { MapStructure } from '../session/focus'
import type { ObjectView } from '../session/viewdata'

/**
 * [SP_SESS_02_24] A row of the tree: an object of the session or an open group (`group` — whether it has children
 * and shows them); the links of an object in work; a closed root group with the count of its descendants; the rest
 * of one parent's children in one row.
 */
export type MapRow =
  | { kind: 'object'; depth: number; id: string; name: string; view: ObjectView | null; group: 'open' | 'closed' | null }
  | { kind: 'links'; depth: number; names: string[] }
  | { kind: 'closed'; depth: number; id: string; name: string; count: number }
  | { kind: 'more'; depth: number; names: string[] }

/** [SP_SESS_02_24] A tile: an object of the session (`view`) or an untouched one. */
export type MapTile = { id: string; name: string; view: ObjectView | null }

/** [SP_SESS_02_24] A block of tiles under a caption (none for the root objects without children); `more` — tiles left out. */
export type TileGroup = { id: string | null; name: string | null; view: ObjectView | null; tiles: MapTile[]; more: number }

/** [SP_SESS_02_24] The tiles of the map: the expanded root groups, the closed ones as rows, the root objects without children. */
export type MapTiles = { groups: TileGroup[]; closed: { id: string; name: string; count: number }[]; rest: TileGroup | null }

/** [SP_SESS_02_24] The states the tree folds past MAP_ROWS_MAX. */
const QUIET: ReadonlySet<string> = new Set(['read', 'named', 'idle'])

/** The structure as the rows and the tiles walk it: the session's objects, the open groups, names and children. */
type Walk = {
  session: ReadonlyMap<string, ObjectView>
  open: ReadonlySet<string>
  roots: readonly string[]
  name: (id: string) => string
  children: (id: string) => readonly string[]
  out: (id: string) => readonly string[]
  size: (id: string) => number
}

/**
 * [SP_SESS_02_24] The walk of a structure with the session's objects: a group is open when a descendant is an object
 * of the session; an object of the session the structure does not hold (the folders of a session without a map) is a
 * root after the structure's own. One pass over the objects and their parents.
 */
function walkOf(structure: MapStructure, objects: readonly ObjectView[]): Walk {
  const session = new Map(objects.map(o => [o.id, o]))
  const open = new Set<string>()
  for (const o of objects) {
    let parent = structure.nodes.get(o.id)?.parent ?? null
    while (parent !== null && !open.has(parent)) {
      open.add(parent)
      parent = structure.nodes.get(parent)?.parent ?? null
    }
  }
  const sizes = new Map<string, number>()
  const size = (id: string): number => {
    const had = sizes.get(id)
    if (had !== undefined) return had
    let n = 0
    for (const c of structure.nodes.get(id)?.children ?? []) n += 1 + size(c)
    sizes.set(id, n)
    return n
  }
  return {
    session, open, size,
    roots: [...structure.roots, ...objects.filter(o => !structure.nodes.has(o.id)).map(o => o.id)],
    name: id => structure.nodes.get(id)?.name ?? session.get(id)?.name ?? id,
    children: id => structure.nodes.get(id)?.children ?? [],
    out: id => structure.nodes.get(id)?.out ?? [],
  }
}

/** [SP_SESS_02_24] The rows of the tree; `fold` also folds the session's quiet objects that are no open groups. */
function treeRows(w: Walk, fold: boolean): MapRow[] {
  const rows: MapRow[] = []
  const visit = (ids: readonly string[], depth: number): void => {
    const closed: string[] = []
    const rest: string[] = []
    for (const id of ids) {
      const view = w.session.get(id) ?? null
      const open = w.open.has(id)
      if (open || (view !== null && !(fold && QUIET.has(view.state)))) {
        const kids = w.children(id).length > 0
        rows.push({ kind: 'object', depth, id, name: w.name(id), view, group: !kids ? null : open ? 'open' : 'closed' })
        if (view?.state === 'hot' && w.out(id).length > 0) rows.push({ kind: 'links', depth: depth + 1, names: w.out(id).map(w.name) })
        if (open) visit(w.children(id), depth + 1)
      } else if (depth === 0 && w.children(id).length > 0 && closed.length < MAP_CLOSED_MAX) closed.push(id)
      else rest.push(id)
    }
    for (const id of closed) rows.push({ kind: 'closed', depth, id, name: w.name(id), count: w.size(id) })
    if (rest.length > 0) rows.push({ kind: 'more', depth, names: rest.map(w.name) })
  }
  visit(w.roots, 0)
  return rows
}

/**
 * [SP_SESS_02_24] The tree of the map: the objects of the session and the open groups as rows in the order of the
 * map, children under their parent; among the children of one parent the closed root groups (at most MAP_CLOSED_MAX)
 * and one row for the rest follow them. More rows than `max`: the quiet objects of the session fold too, once.
 */
export function mapTree(structure: MapStructure, objects: readonly ObjectView[], max: number = MAP_ROWS_MAX): MapRow[] {
  const walk = walkOf(structure, objects)
  const rows = treeRows(walk, false)
  return rows.length > max ? treeRows(walk, true) : rows
}

/** The tiles of a list of objects: the session's first, then at most `idleMax` untouched ones; the rest is counted. */
function tilesOf(w: Walk, ids: readonly string[], idleMax: number): { tiles: MapTile[]; more: number } {
  const touched: MapTile[] = []
  const idle: MapTile[] = []
  for (const id of ids) {
    const view = w.session.get(id) ?? null
    ;(view ? touched : idle).push({ id, name: w.name(id), view })
  }
  return { tiles: [...touched, ...idle.slice(0, idleMax)], more: Math.max(0, idle.length - idleMax) }
}

/**
 * [SP_SESS_02_24] The tiles of the map: a root group that is open or an object of the session — a caption and the
 * tiles of all its descendants (parents before their children); the other root groups — closed rows (at most
 * MAP_CLOSED_MAX, the ones past it join the last block); the root objects without children — the last block.
 */
export function mapTiles(structure: MapStructure, objects: readonly ObjectView[], idleMax: number = MAP_TILES_IDLE_MAX): MapTiles {
  const w = walkOf(structure, objects)
  const groups: TileGroup[] = []
  const closed: MapTiles['closed'] = []
  const loose: string[] = []
  const below = (id: string, into: string[]): string[] => {
    for (const c of w.children(id)) {
      into.push(c)
      below(c, into)
    }
    return into
  }
  for (const id of w.roots) {
    const view = w.session.get(id) ?? null
    if (w.children(id).length === 0) loose.push(id)
    else if (w.open.has(id) || view !== null) groups.push({ id, name: w.name(id), view, ...tilesOf(w, below(id, []), idleMax) })
    else if (closed.length < MAP_CLOSED_MAX) closed.push({ id, name: w.name(id), count: w.size(id) })
    else loose.push(id)
  }
  return { groups, closed, rest: loose.length > 0 ? { id: null, name: null, view: null, ...tilesOf(w, loose, idleMax) } : null }
}
