// [PL_SESS_P17] The page of phase 17: the view data of the subagents' plans and notes, the action notes and the main
// agent's context ([SP_SESS_01_13]); the task header of four parts, the «now» line per agent, the agent tree with its
// action, plan and unfolding, the stage list's trail and the blinking dot ([SP_SESS_01_14], [SP_SESS_02_31]); the
// page's event `sess.agentopen` ([SP_SESS_02_32]).

import { expect, test } from 'claude-code/testing'
import { paletteColor, THEME } from '../hooks/draw/theme'
import type { TreeNode } from '../hooks/notation/validate'
import { opAgentNote, opAgentPlan, opAgentStage } from '../hooks/session/agentplan'
import { VIEW_DATA, type FieldType } from '../hooks/session/catalog'
import { AGENT_ID_MAX, AGENT_NAME_MAX, AGENT_NOTES_SHOWN, GOAL_LINES, NOW_LINES } from '../hooks/session/constants'
import { sessionEventOf, setAgentOpen } from '../hooks/session/events'
import { renderSection, type SessionDraw } from '../hooks/session/expand'
import { opNote, opPlan, opStage, type OpOutcome } from '../hooks/session/keeper'
import { LABELS } from '../hooks/session/labels'
import { checkLayout, DEFAULT_LAYOUT } from '../hooks/session/layout'
import { MAIN, onReport, onRequest, onSpawn, onTool, onToolEnd, onTurnStart, onWindow, type TurnMemory } from '../hooks/session/measure'
import { emptyState, type HostState, type SessionState } from '../hooks/session/types'
import { agentName, sessionDraw } from '../hooks/session/viewdata'

const SUB = 'a4ce7a04628ba9c68'
const BUSY: HostState = { status: 'busy', waitingFor: null, at: 0 }

function ok(outcome: OpOutcome, s: SessionState): void {
  if (outcome.kind !== 'ok') throw new Error(`op: ${outcome.kind}`)
  s.view = outcome.view
  if (outcome.measure) s.measure = outcome.measure
}

/** A task with a running stage, the main agent calling a tool, a subagent with its own plan, a note and a call. */
function scene(): SessionState {
  const s = emptyState()
  const mem: TurnMemory = { mainTurn: null, agentTurns: {}, turnSeen: false, launchAt: null }
  ok(opPlan({ title: 'Parser', goal: 'Rewrite the lexer and the parser so that the page draws every component the layout names, check the result against the spec, and keep every earlier layout of the project working as it did before', stages: [{ id: 's1', title: 'Lexer' }, { id: 's2', title: 'Parser' }] }, s, 1_000), s)
  ok(opStage({ stage: 's1', action: 'start' }, s, 1_100), s)
  onTurnStart(s, mem, MAIN, 't1', 2_000)
  onSpawn(s, SUB, { subagentType: 'Explore', description: 'Review the parser module carefully' }, 2_100)
  onTurnStart(s, mem, SUB, 't-sub', 2_110)
  ok(opAgentPlan({ title: 'Review', stages: [{ id: 'read', title: 'Read' }, { id: 'report', title: 'Report' }] }, s, 2_200, SUB), s)
  ok(opAgentStage({ stage: 'read', action: 'start' }, s, 2_300, SUB), s)
  ok(opAgentNote({ text: 'Found two issues in the lexer' }, s, 2_400, SUB), s)
  onTool(s, MAIN, 'Bash', { tool_use_id: 'u1', description: 'Run the tests' }, 2_500)
  onTool(s, SUB, 'Read', { tool_use_id: 's1', file_path: '/x/lexer.ts' }, 2_600)
  onRequest(s, MAIN, { input: 100, cacheRead: 50_000, cacheWrite: 1_000, output: 200 }, 2_700)
  onWindow(s, 200_000, 2_800)
  return s
}

/** The paths where a value's keys differ from its catalog record (lists: every element). */
function gaps(type: FieldType, value: unknown, at: string): string[] {
  if (value === null || value === undefined) return []
  if (type.kind === 'list') return Array.isArray(value) ? value.flatMap((v, k) => gaps(type.item, v, `${at}/${k}`)) : []
  if (type.kind !== 'record') return []
  const keys = Object.keys(value as object).sort().join(',')
  const want = Object.keys(type.fields).sort().join(',')
  return [...(keys === want ? [] : [`${at}: ${keys} vs ${want}`]), ...Object.entries(type.fields).flatMap(([k, f]) => gaps(f.type, (value as Record<string, unknown>)[k], `${at}/${k}`))]
}

function body(source: string): TreeNode {
  const layout = checkLayout(`root = Page([x])\nx = Section("x", ${source})`)
  expect(layout.structural).toEqual([])
  return layout.sections[0]!.tree!.args.body as TreeNode
}

function draw(source: string, view: SessionDraw, width = 900): string {
  const drawn = renderSection('x', body(source), view, width)
  if (drawn.kind !== 'svg') throw new Error(drawn.error)
  return drawn.svg
}

/** The texts of a drawing with the top of each line. */
function texts(svg: string): { y: number; text: string }[] {
  return [...svg.matchAll(/<text[^>]* y="([-0-9.]+)"[^>]*>([^<]*)</g)].map(m => ({ y: Number(m[1]), text: m[2]! }))
}

// [SP_SESS_02_31] [SP_SESS_DEC_41] The dots that blink; the three dots of before are gone everywhere.
const blinksIn = (svg: string): number => {
  expect(svg.includes('sv-dots')).toBe(false)
  return svg.split('class="sv-blink"').length - 1
}

test('view data: the subagent\'s plan, name and notes, the actions and the trail, the context; presentation leaves the subagents\' notes out [SP_SESS_05_05] [SP_SESS_01_13] [SP_SESS_02_29] [SP_SESS_02_30]', () => {
  const s = scene()
  const d = sessionDraw(s, null, 'working', 'uk', 3_000).data
  expect(gaps(VIEW_DATA, d, '')).toEqual([])
  const [main, sub] = d.agents
  expect([main!.agentName, main!.action, main!.plan, main!.notes]).toEqual(['головний', 'Run the tests', null, []])
  expect([sub!.agentName, sub!.action, sub!.open, sub!.notes.map(n => n.text)]).toEqual(['Explore', 'Read: lexer.ts', false, ['Found two issues in the lexer']])
  expect(sub!.plan).toEqual({
    title: 'Review', n: 2, k: 1, running: true, place: '1 з 2', current: 'Read',
    stages: [
      { id: 'read', n: 1, title: 'Read', goal: null, status: 'running', tone: 'active', sign: '●', attempt: 1, reason: null },
      { id: 'report', n: 2, title: 'Report', goal: null, status: 'planned', tone: 'normal', sign: '○', attempt: 0, reason: null },
    ],
  })
  const note = d.notes.find(n => n.by === 'agent')!
  expect([note.agentName, note.agent, note.stage]).toEqual(['Explore', sub!.color, 's1'])
  expect(d.notes.filter(n => n.by !== 'agent').every(n => n.agent === null && n.agentName === null)).toBe(true)
  // The trail: the running stage's attempt, any agent, both calls still open.
  expect(d.current!.trail.map(a => [a.text, a.agentName, a.from, a.running])).toEqual([['Run the tests', 'головний', 'call', true], ['Read: lexer.ts', 'Explore', 'mod', true]])
  expect(d.stages.find(st => st.id === 's2')!.trail).toEqual([])
  // The subagent's item: «k з N · the running stage».
  const item = d.current!.items.find(it => it.by === 'agent')
  expect(item?.plan).toBe('1 з 2 · Read')
  // New tokens and the context: input + cacheRead + cacheWrite of the main agent's last request, its share of the window.
  expect([d.metrics.tokens, d.metrics.context, d.metrics.contextWindow, d.metrics.contextPercent]).toEqual([1_300, 51_100, 200_000, 26])
  expect(d.activity.line).toBe('головний: Run the tests · субагентів працює: 1')

  // Presentation: no subagent's note anywhere, its plan stays, no trail; the main agent's described action stays.
  const p = sessionDraw(s, null, 'presentation', 'uk', 3_000).data
  expect([p.notes.some(n => n.by === 'agent'), p.current!.notes.some(n => n.by === 'agent'), p.agents[1]!.notes, p.agents[1]!.plan?.place, p.current!.trail])
    .toEqual([false, false, [], '1 з 2', []])
  // [C_SESS_DEC_29] Presentation: no agent's action in the tree; the main agent's stays in the «now» line only.
  expect(p.agents.map(a => a.action)).toEqual([null, null])
  expect(p.activity.line).toBe('головний: Run the tests · субагентів працює: 1')
  // A label of the mod is technical: presentation names the main agent's work without it.
  onToolEnd(s, MAIN, 'Bash', { tool_use_id: 'u1' }, {}, 2_900)
  onTool(s, MAIN, 'Read', { tool_use_id: 'u2', file_path: '/x/a.ts' }, 2_950)
  expect(sessionDraw(s, null, 'presentation', 'uk', 3_000).data.activity.line).toBe('головний працює · субагентів працює: 1')
  expect(sessionDraw(s, null, 'working', 'uk', 3_000).data.activity.line).toBe('головний: Read: a.ts · субагентів працює: 1')
  // [SP_SESS_02_03] A described action stays after its call; a keeper's note written after it takes its place.
  onToolEnd(s, MAIN, 'Read', { tool_use_id: 'u2' }, {}, 2_960)
  onTool(s, MAIN, 'Bash', { tool_use_id: 'u3', description: 'Build the page' }, 2_970)
  onToolEnd(s, MAIN, 'Bash', { tool_use_id: 'u3' }, {}, 2_980)
  expect(sessionDraw(s, null, 'presentation', 'uk', 3_000).data.activity.line).toBe('головний: Build the page · субагентів працює: 1')
  ok(opNote({ text: 'The build passed' }, s, 2_990), s)
  expect((['presentation', 'working'] as const).map(m => sessionDraw(s, null, m, 'uk', 3_000).data.activity.line))
    .toEqual(['головний: The build passed · субагентів працює: 1', 'головний: The build passed · субагентів працює: 1'])
  // No window: no share, and the header's pair has no percent; an unknown context: none at all.
  s.measure.context = { tokens: 10, window: null, at: 1 }
  const pairs = texts(draw('TaskHeader()', sessionDraw(s, null, 'working', 'uk', 3_000), 900)).map(l => l.text)
  expect(pairs[pairs.indexOf('контекст') + 1]).toBe('10')
  expect([sessionDraw(s, null, 'working', 'uk', 3_000).data.metrics.contextPercent, sessionDraw(emptyState(), null, 'working', 'uk', 3_000).data.metrics.context]).toEqual([null, null])
  // A finished plan: «done k of N», no current stage.
  ok(opAgentStage({ stage: 'read', action: 'done', then: 'report' }, s, 3_100, SUB), s)
  ok(opAgentStage({ stage: 'report', action: 'skip', reason: 'nothing to report' }, s, 3_200, SUB), s)
  const done = sessionDraw(s, null, 'working', 'en', 3_300).data.agents[1]!.plan!
  expect([done.place, done.current, done.running, done.k]).toEqual(['done 2 of 2', null, false, 2])
})

test('the name of an agent: main, the type, else the description cut, else «subagent» [SP_SESS_05_05] [SP_SESS_01_13]', () => {
  const node = (type: string, description: string) => ({ ...emptyState().measure.agents[0]!, id: SUB, type, description }) as never
  const uk = LABELS.uk
  expect(agentName(undefined, MAIN, uk)).toBe('головний')
  expect(agentName(node('Explore', 'x'), SUB, uk)).toBe('Explore')
  expect(agentName(node('', 'Review the whole parser module'), SUB, uk)).toBe(`${'Review the whole parser module'.slice(0, AGENT_NAME_MAX - 1)}…`)
  expect([agentName(node('', ''), SUB, uk), agentName(undefined, SUB, LABELS.en)]).toEqual(['субагент', 'subagent'])
})

test('the page: the header of four parts, the «now» line per agent, the tree with its action, plan and unfolding, the trail and the blinking dot [SP_SESS_05_05] [SP_SESS_01_14] [SP_SESS_02_31] [SP_SESS_02_32]', () => {
  const s = scene()
  const working = sessionDraw(s, null, 'working', 'uk', 3_000, THEME, BUSY)
  // TaskHeader: the goal in GOAL_LINES lines ending with «…», above the chapter bar; the cost under the bar, the context in it.
  const header = draw('TaskHeader()', working, 600)
  const lines = texts(header)
  const first = lines.findIndex(l => l.text.startsWith('Rewrite'))
  const goal = lines.slice(first, first + GOAL_LINES)
  expect(goal.every((l, k) => k === 0 || l.y > goal[k - 1]!.y)).toBe(true)
  expect(goal.at(-1)!.text.endsWith('…')).toBe(true)
  const bar = Number(/<rect x="[0-9.]+" y="([0-9.]+)"[^>]* rx="2"/.exec(header)![1])
  const context = lines.find(l => l.text === 'контекст')!
  const time = lines.find(l => l.text === 'час')!
  expect(goal.at(-1)!.y < bar && bar < time.y).toBe(true)
  expect(lines[lines.indexOf(context) + 1]!.text).toBe('51,1 тис. · 26 %')
  expect(blinksIn(header)).toBe(1)
  // A narrow header: the place in the plan is the first pair of the cost line, under the bar.
  // (230 units: the mark without the dots of before is narrower, so at 260 the short title fits beside the place.)
  const narrow = texts(draw('TaskHeader()', working, 230))
  const place = narrow.find(l => l.text === 'етап 1 з 2')!
  expect([place.y > bar, narrow[narrow.indexOf(place) + 1]!.text, place.y <= narrow.find(l => l.text === 'час')!.y]).toEqual([true, '0 %', true])
  expect(blinksIn(draw('TaskHeader()', sessionDraw(s, null, 'working', 'uk', 3_000, THEME, { status: 'idle', waitingFor: null, at: 0 }), 600))).toBe(0)
  // NowLine: a line per running agent with its blinking circle and its action; presentation — the activity line, no blink.
  const now = draw('NowLine()', working)
  expect(texts(now).map(l => l.text).slice(0, 4)).toEqual(['головний:', 'Run the tests', 'Explore:', 'Read: lexer.ts'])
  expect(blinksIn(now)).toBe(2)
  const shown = draw('NowLine()', sessionDraw(s, null, 'presentation', 'uk', 3_000, THEME, BUSY))
  expect([texts(shown)[0]!.text, blinksIn(shown)]).toEqual(['головний: Run the tests · субагентів працює: 1', 0])
  // Past NOW_LINES running agents: NOW_LINES agent rows, then «ще N».
  const crowd = scene()
  for (let k = 0; k < NOW_LINES; k++) onSpawn(crowd, `b${k}`, { subagentType: `T${k}` }, 2_900 + k)
  const many = texts(draw('NowLine()', sessionDraw(crowd, null, 'working', 'uk', 3_000, THEME, BUSY))).map(l => l.text)
  expect([many.filter(t => t.endsWith(':')).length, many.includes('ще 2')]).toEqual([NOW_LINES, true])
  // AgentTree: a running node's circle blinks (no state column, no dots on the action and plan lines), the action
  // line (not with `action: false`), the plan line, the unfold action.
  const tree = draw('AgentTree()', working)
  const words = texts(tree).map(l => l.text)
  expect(words.includes('Read: lexer.ts') && words.includes('1 з 2 · Read')).toBe(true)
  expect([blinksIn(tree), words.includes(LABELS.uk.agent.running)]).toEqual([2, false])
  expect(tree.includes(`data-sv="{&quot;a&quot;:&quot;agent&quot;,&quot;agent&quot;:&quot;${SUB}&quot;,&quot;open&quot;:true}"`)).toBe(true)
  expect(tree.includes('&quot;agent&quot;:&quot;main&quot;')).toBe(false)
  expect(texts(draw('AgentTree(6, false)', working)).map(l => l.text).includes('Read: lexer.ts')).toBe(false)
  expect(words.includes('Report')).toBe(false)
  // Unfolded: the plan's title, its stages and the subagent's notes; the action folds it back.
  s.view.openAgents = [SUB]
  const open = draw('AgentTree()', sessionDraw(s, null, 'working', 'uk', 3_000, THEME, BUSY))
  const openWords = texts(open).map(l => l.text)
  expect(['Review', 'Read', 'Report', 'Found two issues in the lexer'].every(w => openWords.includes(w))).toBe(true)
  expect(open.includes('&quot;open&quot;:false')).toBe(true)
  const presented = texts(draw('AgentTree()', sessionDraw(s, null, 'presentation', 'uk', 3_000, THEME, BUSY))).map(l => l.text)
  expect([presented.includes('Report'), presented.includes('Found two issues in the lexer')]).toEqual([true, false])
  // Past AGENT_NOTES_SHOWN notes: the newest, «ще N раніше» above them.
  for (let k = 0; k < AGENT_NOTES_SHOWN; k++) ok(opAgentNote({ text: `note ${k}` }, s, 4_000 + k, SUB), s)
  expect(texts(draw('AgentTree()', sessionDraw(s, null, 'working', 'uk', 5_000, THEME, BUSY))).map(l => l.text).includes('ще 1 раніше')).toBe(true)
  // A finished subagent: its circle does not blink, and its plan is closed at the report ([SP_SESS_02_31], [SP_SESS_DEC_45]).
  const ended = scene()
  onReport(ended, { agentId: SUB, status: 'completed' }, 2_900, LABELS.uk.closed)
  const endedTree = draw('AgentTree()', sessionDraw(ended, null, 'working', 'uk', 3_000, THEME, BUSY))
  expect([texts(endedTree).map(l => l.text).includes(LABELS.uk.task.doneOf(2, 2)), blinksIn(endedTree)]).toEqual([true, 1])
  // StageList: the running stage's sign blinks; the trail closes its block, the running actions' circles blink; the
  // subagent's note by name.
  const list = draw('StageList()', working)
  const listWords = texts(list).map(l => l.text)
  expect(listWords.includes('дії: ') && listWords.includes('Run the tests') && listWords.includes('Explore')).toBe(true)
  expect(blinksIn(list)).toBe(3)
  // The running stage's sign blinks only while the task works (SP_SESS_05_05 02_31).
  const idleList = draw('StageList()', sessionDraw(s, null, 'working', 'uk', 3_000, THEME, { status: 'idle', waitingFor: null, at: 0 }))
  expect([/class="sv-blink"><text/.test(list), /class="sv-blink"><text/.test(idleList)]).toEqual([true, false])
  // NoteFeed: the subagent's name in the head.
  expect(texts(draw('NoteFeed()', working)).map(l => l.text).includes('Explore')).toBe(true)
  // The default layout: the tree without its action lines (the «now» line carries them).
  expect(DEFAULT_LAYOUT.includes('AgentTree(30, false)')).toBe(true)
})

test('the last action stays between calls, no action yet — the name alone; a subagent\'s task in two lines in the tree and the stage block [SP_SESS_05_05] [SP_SESS_DEC_39]', () => {
  const s = scene()
  // The calls end: each running agent keeps its last action, its circle blinking.
  onToolEnd(s, MAIN, 'Bash', { tool_use_id: 'u1' }, {}, 2_900)
  onToolEnd(s, SUB, 'Read', { tool_use_id: 's1' }, {}, 2_900)
  const now = draw('NowLine()', sessionDraw(s, null, 'working', 'uk', 3_000, THEME, BUSY))
  expect([texts(now).map(l => l.text).slice(0, 4), blinksIn(now)]).toEqual([['головний:', 'Run the tests', 'Explore:', 'Read: lexer.ts'], 2])
  // A subagent with no call yet: its blinking circle and its name, no word of its state.
  const task = 'Plan the migration of every layout of the project to the new grammar and check each one'
  onSpawn(s, 'b1', { subagentType: 'Plan', description: task }, 2_950)
  const view = sessionDraw(s, null, 'working', 'uk', 3_000, THEME, BUSY)
  const fresh = draw('NowLine()', view)
  const freshWords = texts(fresh).map(l => l.text)
  // The newest running subagent stands above the older one (SP_SESS_DEC_40).
  expect([freshWords.slice(0, 5), freshWords.includes(LABELS.uk.agent.running), blinksIn(fresh)]).toEqual([['головний:', 'Run the tests', 'Plan:', 'Explore:', 'Read: lexer.ts'], false, 3])
  // The tree: the subagent's name in two lines, its time on the first (no state column), the rows under it pushed down.
  const tree = texts(draw('AgentTree()', view, 300))
  const k = tree.findIndex(l => l.text.startsWith('Explore:'))
  expect([tree[k + 1]!.y > tree[k]!.y, tree[k + 2]!.y < tree[k + 1]!.y, tree.some(l => l.text === LABELS.uk.agent.running),
    tree.find(l => l.text === 'Read: lexer.ts')!.y > tree[k + 1]!.y]).toEqual([true, true, false, true])
  // The stage block: the subagent's item in two lines, the next line under them.
  const list = texts(draw('StageList()', view, 400))
  const i = list.findIndex(l => l.text.length > 10 && task.startsWith(l.text))
  expect([i >= 0, list[i + 1]!.y > list[i]!.y, task.includes(list[i + 1]!.text.replace(/…$/, ''))]).toEqual([true, true, true])
})

test('sess.agentopen: its form, and the unfolded agents kept to the measured subagents [SP_SESS_05_05] [SP_SESS_02_32]', () => {
  expect(sessionEventOf({ type: 'sess.agentopen', agent: SUB, open: true })).toEqual({ kind: 'agentopen', agent: SUB, open: true })
  for (const bad of [{ agent: '', open: true }, { agent: 'x'.repeat(AGENT_ID_MAX + 1), open: true }, { agent: SUB, open: 1 }, { agent: SUB, open: true, more: 1 }, { agent: SUB }]) {
    expect(sessionEventOf({ type: 'sess.agentopen', ...bad })).toEqual({ skip: 'sess.agentopen with a wrong field' })
  }
  const s = scene()
  expect(setAgentOpen('nobody', true)(s)).toEqual({ view: false, measure: false })
  expect(setAgentOpen(MAIN, true)(s)).toEqual({ view: false, measure: false })
  expect([setAgentOpen(SUB, true)(s), s.view.openAgents]).toEqual([{ view: true, measure: false }, [SUB]])
  expect(setAgentOpen(SUB, true)(s)).toEqual({ view: false, measure: false })
  // A gone node leaves the list at the next change.
  s.view.openAgents = ['gone', SUB]
  expect([setAgentOpen(SUB, false)(s), s.view.openAgents]).toEqual([{ view: true, measure: false }, []])
})

test('the tree order: active subagents first, then the rest, each group newest first; colours by launch [SP_SESS_05_05] [SP_SESS_01_13] [SP_SESS_DEC_40]', () => {
  // Keep: the order of the tree is the developer's request (SP_SESS_DEC_40) and every agent list of the page follows it.
  const s = emptyState()
  const mem: TurnMemory = { mainTurn: null, agentTurns: {}, turnSeen: false, launchAt: null }
  onTurnStart(s, mem, MAIN, 't1', 500)
  for (const [id, at] of [['a', 1_000], ['b', 2_000], ['c', 3_000], ['d', 4_000]] as const) onSpawn(s, id, { subagentType: 'Explore', description: `task ${id}` }, at)
  onSpawn(s, 'e', { subagentType: 'Explore', description: 'task e', parentAgentId: 'b' }, 5_000)
  onReport(s, { agentId: 'a', status: 'completed' }, 6_000, LABELS.uk.closed)
  onReport(s, { agentId: 'c', status: 'completed' }, 6_100, LABELS.uk.closed)
  s.measure.agents.find(a => a.id === 'd')!.status = 'waiting'
  const d = sessionDraw(s, null, 'working', 'uk', 7_000).data
  expect(d.agents.map(a => [a.id, a.depth])).toEqual([[MAIN, 0], ['d', 1], ['b', 1], ['e', 2], ['c', 1], ['a', 1]])
  // The colours keep the launch order: main the palette's first, then a, b, c, d, e.
  const colorOf = (id: string) => d.agents.find(a => a.id === id)!.color
  expect([MAIN, 'a', 'b', 'c', 'd', 'e'].map(colorOf)).toEqual([0, 1, 2, 3, 4, 5].map(i => paletteColor(THEME, i)))
  // «N more» folds the last of the order: the oldest of the finished.
  const lines = texts(draw('AgentTree(2, false)', sessionDraw(s, null, 'working', 'uk', 7_000))).map(l => l.text)
  expect([lines.some(t => t.includes('task d')), lines.some(t => t.includes('task b')), lines.some(t => t.includes('task c')), lines.some(t => t.includes('task a')), lines.some(t => t.includes('ще 2'))]).toEqual([true, true, false, false, true])
})
