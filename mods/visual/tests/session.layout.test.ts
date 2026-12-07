// [PL_SESS_P5] [SP_SESS_02_07] [SP_SESS_01_11] [SP_SESS_01_12] The layout check: paths and templates checked by
// the catalog without data, the compatibility of fields with arguments, section errors kept in their section,
// and the structure of the page (structural errors).

import { expect, test } from 'claude-code/testing'
import { isTemplateNode, type TreeNode, type Value } from '../hooks/notation/validate'
import { LAYOUT_MAX_CHARS, MAX_SCRIPTS, MAX_SECTIONS, SECTION_HEIGHT_MAX } from '../hooks/session/constants'
import { checkLayout, sectionBroken, type CheckedLayout } from '../hooks/session/layout'

const codesOf = (l: CheckedLayout, name: string): string[] => l.sections.find(s => s.name === name)!.problems.map(p => p.code).sort()

/** The first node of `component` under a value. */
function find(value: Value, component: string): TreeNode | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = find(item, component)
      if (hit) return hit
    }
    return null
  }
  if (value === null || typeof value !== 'object') return null
  if (value.component === component) return value
  for (const arg of Object.values(value.args)) {
    const hit = find(arg, component)
    if (hit) return hit
  }
  return null
}

test('a layout: paths and templates checked by the catalog without data, each error in its own section, template rows not orphans [SP_SESS_02_07] [SP_SESS_05_05]', () => {
  const l = checkLayout([
    'root = Page([Section("stages", tbl), Row([Section("bad-path", Metric("T", $/metrics/tokenz)), Section("bad-type", Progress("P", $/task/title))]), Section("outside", Text($title)), Section("more", more), Section("wide", Text("x"), "Wide", "working", 7), Section("half", Text("x"), null, null, 2.5), Section("tpl-script", Column(_template($/stages, js))), Section("no-row", Table(["A"], _template($/stages, nope))), Section("path-name", Script($/task/title))], "uk")',
    'tbl = Table(["Stage", "Status"], _template($/stages, row))',
    'row = [$title, $status]',
    'more = Column([Text($/current/title), Progress("P", $/task/progress), Card("c", $/stages), Column(_template($/task, item)), Choices("c", ["a"]), Script("Bad_Name")])',
    'item = Text($title)',
    'js = Script("js")',
    'unused = Text("x")',
  ].join('\n'))
  expect(l.structural).toEqual([])
  expect(l.rows).toEqual([[['stages']], [['bad-path'], ['bad-type']], [['outside']], [['more']], [['wide']], [['half']], [['tpl-script']], [['no-row']], [['path-name']]])
  expect(l.page!.args.lang).toBe('uk')

  // The path and the template pass; the tree keeps the template for the expansion of phase 6.
  const stages = l.sections.find(s => s.name === 'stages')!
  expect(stages.problems).toEqual([])
  expect(isTemplateNode(find(stages.tree, '$template'))).toBe(true)

  // The rows of 05_05 «02_07»: unknown path with the fields of `metrics`, incompatible type, relative path outside a template.
  const unknown = l.sections.find(s => s.name === 'bad-path')!.problems
  expect(unknown.map(p => [p.code, p.severity, p.statement])).toEqual([['UNKNOWN_PATH', 'error', 'root']])
  expect(unknown[0]!.hint!.startsWith('fields of metrics: time, work, person, tokens')).toBe(true)
  expect(codesOf(l, 'bad-type')).toEqual(['PATH_TYPE'])
  expect(codesOf(l, 'outside')).toEqual(['REL_PATH_OUTSIDE'])
  // A nullable field and int in a number fit; a component's place, a template over a record, a form, a script name do not.
  const more = l.sections.find(s => s.name === 'more')!
  expect(codesOf(l, 'more')).toEqual(['FORM_IN_LAYOUT', 'PATH_FOR_COMPONENT', 'SCRIPT_NAME', 'TEMPLATE_NOT_LIST'])
  expect(more.problems.find(p => p.code === 'SCRIPT_NAME')!.statement).toBe('more')

  // Section errors make only their section unavailable; a weight outside 1–4 is a warning and is clamped, one inside stays.
  expect(l.sections.map(s => [s.name, sectionBroken(s)])).toEqual([
    ['stages', false], ['bad-path', true], ['bad-type', true], ['outside', true], ['more', true], ['wide', false],
    ['half', false], ['tpl-script', true], ['no-row', false], ['path-name', true],
  ])
  const wide = l.sections.find(s => s.name === 'wide')!
  expect([wide.title, wide.show, wide.weight, wide.problems.map(p => [p.code, p.severity])]).toEqual(['Wide', 'working', 4, [['limit-exceeded', 'warning']]])
  const half = l.sections.find(s => s.name === 'half')!
  expect([half.weight, half.problems]).toEqual([2.5, []])
  // A script in a template row would run once per element; an undefined row is a warning and an empty list, no cascade.
  expect(codesOf(l, 'tpl-script')).toEqual(['SCRIPT_IN_TEMPLATE'])
  expect(l.sections.find(s => s.name === 'no-row')!.problems.map(p => [p.code, p.severity])).toEqual([['unresolved-reference', 'warning']])
  expect(l.sections.find(s => s.name === 'path-name')!.problems.map(p => p.message)).toEqual([
    'the script name $/task/title is not [a-z][a-z0-9-]* of at most 32 characters',
  ])

  // Rows of templates count as reached: only `unused` is an orphan.
  expect(l.warnings.map(w => [w.code, w.message])).toEqual([['orphan', 'not reachable from "root", not drawn: unused']])
})

test('the page structure: root, places and names of sections, their number and the scripts, the size, a syntax error — all structural [SP_SESS_02_07] [SP_SESS_03_04]', () => {
  const structural = (source: string): string[] => checkLayout(source).structural.map(p => p.code)

  expect(structural('root = Card("x", [])')).toEqual(['NOT_A_PAGE'])
  expect(structural('page = Page([])')).toEqual(['NOT_A_PAGE'])
  expect(structural('root = Page([Section("A b", Text("x")), Section("dup", Text("x")), Section("dup", Text("y")), Section(name, Text("z"))])\nname = "n"'))
    .toEqual(['SECTION_NAME', 'SECTION_NAME', 'SECTION_NAME'])
  // Not a section at the top level, a Row with something else, a section or a page inside a section's body.
  expect(structural('root = Page([Text("x"), Row([Section("a", Text("x")), Text("y")]), Section("b", Card("c", [Section("c", Text("z")), Page([])]))])'))
    .toEqual(['SECTION_PLACE', 'SECTION_PLACE', 'SECTION_PLACE', 'SECTION_PLACE'])

  const sections = Array.from({ length: MAX_SECTIONS + 1 }, (_, i) => `Section("s${i}", Text("x"))`)
  expect(structural(`root = Page([${sections.join(', ')}])`)).toEqual(['TOO_MANY'])
  expect(structural(`root = Page([${sections.slice(0, MAX_SECTIONS).join(', ')}])`)).toEqual([])
  const scripts = Array.from({ length: MAX_SCRIPTS + 1 }, (_, i) => `Script("js${i}")`)
  expect(structural(`root = Page([Section("a", Column([${scripts.join(', ')}]))])`)).toEqual(['TOO_MANY'])

  expect(structural('x'.repeat(LAYOUT_MAX_CHARS + 1))).toEqual(['LAYOUT_TOO_BIG'])
  // A segment of digits run into a name is no index: the whole path is outside the syntax, not split into arguments.
  expect(structural('root = Page([Section("a", Text($/stages/12abc))])')).toEqual(['unsupported-syntax'])
  // An undefined name at the top level says so.
  expect(checkLayout('root = Page([nope])').structural.map(p => [p.code, p.message])).toEqual([['SECTION_PLACE', '"nope" is not defined']])
  // A syntax error is structural: the layout is broken as a whole.
  const broken = checkLayout('root = Page([Section("a", Text(@x))])')
  expect([broken.structural.length > 0, broken.sections]).toEqual([true, []])
})

test('a column of sections in a Row and a section height: one column of the row, bounds as warnings [SP_SESS_05_05] [SP_SESS_01_11] [SP_SESS_DEC_40]', () => {
  // Keep: the structure of the layout — the default layout stands on it (SP_SESS_02_11).
  const l = checkLayout([
    'root = Page([Row([a, Column([b, c]), Column([])]), d])',
    'a = Section("a", Text("a"), null, null, 3)',
    'b = Section("b", Text("b"), null, null, 2, 360)',
    'c = Section("c", Text("c"))',
    'd = Section("d", Text("d"), null, null, null, 5000.4)',
  ].join('\n'))
  expect(l.structural).toEqual([])
  expect(l.rows).toEqual([[['a'], ['b', 'c']], [['d']]])
  expect(l.sections.map(s => [s.name, s.weight, s.height])).toEqual([['a', 3, null], ['b', 2, 360], ['c', 1, null], ['d', 1, SECTION_HEIGHT_MAX]])
  expect(l.sections[3]!.problems.map(p => [p.code, p.path])).toEqual([['limit-exceeded', '/height']])
  // A Column holds only sections; a Column at the top level of Page.rows is no place either.
  for (const root of ['root = Page([Row([Column([Section("x", Text("x")), Text("y")])])])', 'root = Page([Column([Section("x", Text("x"))])])']) {
    expect(checkLayout(root).structural.map(p => p.code)).toEqual(['SECTION_PLACE'])
  }
})

test('the walk of the top level reads within the layout\'s budget: nested references stop at TOO_MANY in time [SP_SESS_02_07] [PERF-02]', () => {
  // Keep: PERF-02 — a Column in a Row made the walk over references cubic before the MAX_SECTIONS check.
  const refs = (name: string, k: number) => Array.from({ length: k }, () => name).join(', ')
  const started = Date.now()
  const many = checkLayout([`root = Page([${refs('r', 180)}])`, `r = Row([${refs('c', 180)}])`, `c = Column([${refs('s', 180)}])`, 's = Section("s", Text("x"))'].join('\n'))
  // Columns with no section place nothing, but every reference read counts.
  const empty = checkLayout([`root = Page([${refs('r', 300)}])`, `r = Row([${refs('e', 300)}])`, 'e = Column([])'].join('\n'))
  expect([many.structural.map(p => p.code), empty.structural.map(p => p.code), empty.sections]).toEqual([['TOO_MANY'], ['TOO_MANY'], []])
  expect(Date.now() - started).toBeLessThan(1_000)
})
