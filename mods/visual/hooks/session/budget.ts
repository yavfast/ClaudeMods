// [PL_SESS_P6] [SP_SESS_02_12] The complexity budget of a section after the expansion (C_VIS_DEC_12, D1): `Flow` and
// `Sequence` by the same count as `show` ([SP_VIS_02_05], `budgetCounts`), `ObjectMap` with `view: graph` in the layout —
// the objects of the session as nodes and their links as edges with the budget of `Flow` ([SP_SESS_02_24]: the tree,
// the tiles and `auto` have none). `StageBand`, `StageList` and `AgentTree` have their own grammar and no budget. The
// warnings and `budgetWarned` are PL_SESS phase 7: this module only counts.

import { objectMapFlow } from '../draw/session'
import { budgetCounts, type TreeNode, type Value } from '../notation/validate'
import { LAYOUT_VOCAB } from '../notation/vocab'
import type { SessionDraw } from './expand'

/** [SP_SESS_02_12] The budget of one component of a section: its name, whether it is past, the limits and the counts. */
export type BudgetEntry = { component: string; path: string; over: boolean; limits: string[]; counts: string[] }

/** [SP_SESS_02_12] The budget of every counted component of an expanded section, in tree order. */
export function sectionBudget(tree: TreeNode, view: SessionDraw): BudgetEntry[] {
  const flow = LAYOUT_VOCAB.byName.get('Flow')
  const out: BudgetEntry[] = []
  const visit = (value: Value): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    if (typeof value !== 'object' || value === null) return
    const spec = LAYOUT_VOCAB.byName.get(value.component)
    const counted = value.component === 'ObjectMap'
      ? value.args.view === 'graph' && flow ? budgetCounts(objectMapFlow(value, view).flow, flow) : null
      : spec ? budgetCounts(value, spec) : null
    if (counted) out.push({ component: value.component, path: value.path, ...counted })
    for (const arg of Object.values(value.args)) visit(arg)
  }
  visit(tree)
  return out
}
