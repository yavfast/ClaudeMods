// [PL_SESS_P17] The action notes of tool calls ([SP_SESS_02_30], [C_SESS_DEC_29]): the text from the call's
// description or the mod's label, the attempt a note goes to, its end by the call's id, the close at a turn's
// end, a report and a reload, the current action and the trail of the running stage.

import { expect, test } from 'claude-code/testing'
import { actionText, currentAction, trailOf } from '../hooks/session/actions'
import { ACTION_ARG_MAX, ACTION_MAX, ACTION_TRAIL } from '../hooks/session/constants'
import { opPlan, opStage } from '../hooks/session/keeper'
import { LABELS } from '../hooks/session/labels'
import { activeStage, MAIN, onReport, onSpawn, onTool, onToolEnd, onTurnEnd, onTurnStart, recover, SESSION_TOOL_NAME, type TurnMemory } from '../hooks/session/measure'
import { emptyState, type SessionState } from '../hooks/session/types'

const SUB = 'a4ce7a04628ba9c68'

function setup(): { s: SessionState; mem: TurnMemory } {
  const s = emptyState()
  const mem: TurnMemory = { mainTurn: null, agentTurns: {}, turnSeen: false, launchAt: null }
  const plan = opPlan({ title: 'Probe', stages: [{ id: 'b', title: 'Read' }, { id: 'c', title: 'Report' }] }, s, 1_000)
  if (plan.kind !== 'ok') throw new Error(`plan: ${plan.kind}`)
  s.view = plan.view
  const start = opStage({ stage: 'b', action: 'start' }, s, 1_100)
  if (start.kind !== 'ok') throw new Error(`start: ${start.kind}`)
  s.view = start.view
  return { s, mem }
}

test('action text: the call\'s description, else the tool with the file\'s name or the pattern; never a path or a command [SP_SESS_05_01] [SP_SESS_02_30]', () => {
  expect(actionText('Bash', { command: 'rm -rf build', description: '  Run the\ntests  ' })).toEqual({ text: 'Run the tests', from: 'call' })
  expect(actionText('Bash', { command: 'rm -rf build', description: 'x'.repeat(ACTION_MAX + 5) }).text.length).toBe(ACTION_MAX)
  expect(actionText('Bash', { command: 'rm -rf build' })).toEqual({ text: 'Bash', from: 'mod' })
  expect(actionText('Read', { file_path: '/home/u/project/src/lexer.ts' })).toEqual({ text: 'Read: lexer.ts', from: 'mod' })
  expect(actionText('NotebookEdit', { notebook_path: 'C:\\work\\a.ipynb' })).toEqual({ text: 'NotebookEdit: a.ipynb', from: 'mod' })
  expect(actionText('Grep', { pattern: 'p'.repeat(60) }).text).toBe(`Grep: ${'p'.repeat(ACTION_ARG_MAX - 1)}…`)
  expect(actionText('mcp__plugin_visual_visual__show', { title: 'x' })).toEqual({ text: 'show', from: 'mod' })
  expect(actionText('Edit', { file_path: '' })).toEqual({ text: 'Edit', from: 'mod' })
})

test('action notes: the attempt of the call, the end by its id or its tool, failed on a refusal; session_view gives none [SP_SESS_05_01] [SP_SESS_02_30]', () => {
  const { s, mem } = setup()
  onTurnStart(s, mem, MAIN, 't1', 2_000)
  onTool(s, MAIN, 'Bash', { tool_use_id: 'u1', description: 'Run the tests' }, 2_100)
  onTool(s, MAIN, 'Read', { tool_use_id: 'u2', file_path: '/p/a.ts' }, 2_200)
  onTool(s, MAIN, SESSION_TOOL_NAME, { tool_use_id: 'u3', op: 'note' }, 2_250)
  expect(s.measure.actions!.map(a => [a.id, a.text, a.from, a.stageId, a.attempt])).toEqual([['u1', 'Run the tests', 'call', 'b', 1], ['u2', 'Read: a.ts', 'mod', 'b', 1]])
  // Parallel calls: an open note wins, the newest begun; with none open, the one that ended last stays until the next
  // call ([SP_SESS_DEC_39]).
  expect(currentAction(s.measure, MAIN)?.id).toBe('u2')
  onToolEnd(s, MAIN, 'Read', { tool_use_id: 'u2' }, { result: 'x' }, 2_300)
  expect(currentAction(s.measure, MAIN)?.id).toBe('u1')
  onToolEnd(s, MAIN, 'Bash', { tool_use_id: 'u1' }, { deny: 'no' }, 2_400)
  expect(s.measure.actions!.map(a => [a.endedAt, a.failed])).toEqual([[2_400, true], [2_300, false]])
  expect(currentAction(s.measure, MAIN)?.id).toBe('u1')
  // Without an id the newest open note of the same tool ends; with nothing open, nothing changes.
  onTool(s, MAIN, 'Grep', { pattern: 'x' }, 2_500)
  onTool(s, MAIN, 'Grep', { pattern: 'y' }, 2_600)
  expect(onToolEnd(s, MAIN, 'Grep', {}, { isError: true }, 2_700)).toEqual({ view: false, measure: true })
  expect(s.measure.actions!.slice(-2).map(a => [a.text, a.endedAt, a.failed])).toEqual([['Grep: x', null, false], ['Grep: y', 2_700, true]])
  expect(onToolEnd(s, MAIN, 'Write', {}, {}, 2_800)).toEqual({ view: false, measure: false })
  // A turn's end leaves no action; a new turn has none until its first call — the last turn's stay out.
  onTurnEnd(s, mem, MAIN, 't1', 800, 2_850)
  expect(currentAction(s.measure, MAIN)).toBe(undefined)
  onTurnStart(s, mem, MAIN, 't2', 2_900)
  expect(currentAction(s.measure, MAIN)).toBe(undefined)
  onTool(s, MAIN, 'Read', { tool_use_id: 'u4', file_path: '/p/b.ts' }, 2_950)
  expect(currentAction(s.measure, MAIN)?.text).toBe('Read: b.ts')
  // A label of the tool's name alone is no current action: the last informative one stays ([SP_SESS_DEC_39]).
  onTool(s, MAIN, 'TodoWrite', { tool_use_id: 'u5' }, 2_960)
  onTool(s, MAIN, 'mcp__srv__tool', { tool_use_id: 'u6' }, 2_970)
  expect(currentAction(s.measure, MAIN)?.text).toBe('Read: b.ts')
  // A subagent's note goes to its node's attempt, even after the task's stage moved on.
  onSpawn(s, SUB, { description: 'Review' }, 3_000)
  const done = opStage({ stage: 'b', action: 'done', then: 'c' }, s, 3_100)
  if (done.kind !== 'ok') throw new Error(done.kind)
  onTool(s, SUB, 'Read', { tool_use_id: 's1', file_path: 'x.ts' }, 3_200)
  expect([s.measure.actions!.at(-1)!.stageId, s.measure.actions!.at(-1)!.attempt]).toEqual(['b', 1])
})

test('action notes: a turn\'s end, a report and a reload close them; the trail keeps the running stage\'s newest [SP_SESS_05_01] [SP_SESS_02_30] [SP_SESS_02_06]', () => {
  const { s, mem } = setup()
  onTurnStart(s, mem, MAIN, 't1', 2_000)
  for (let i = 0; i < ACTION_TRAIL + 2; i++) onTool(s, MAIN, 'Read', { tool_use_id: `u${i}`, file_path: `f${i}.ts` }, 2_100 + i)
  onSpawn(s, SUB, { description: 'Review' }, 2_500)
  onTurnStart(s, mem, SUB, 't-sub', 2_510)
  onTool(s, SUB, 'Grep', { tool_use_id: 's1', pattern: 'todo' }, 2_600)
  // The trail: the newest ACTION_TRAIL of any agent in the running stage's attempt, in time order.
  const trail = trailOf(s.measure, activeStage(s.view))
  expect(trail.length).toBe(ACTION_TRAIL)
  expect([trail[0]!.text, trail.at(-1)!.text]).toEqual([`Read: f${3}.ts`, 'Grep: todo'])
  expect(trailOf(s.measure, null)).toEqual([])
  // The main agent's turn ends: its calls close, the subagent's stays.
  onTurnEnd(s, mem, MAIN, 't1', 1_000, 3_000)
  expect(s.measure.actions!.filter(a => a.endedAt === null).map(a => a.agent)).toEqual([SUB])
  expect(currentAction(s.measure, SUB)?.text).toBe('Grep: todo')
  // The subagent's report closes its call.
  onReport(s, { agentId: SUB, status: 'completed' }, 3_100, LABELS.en.closed)
  expect([currentAction(s.measure, SUB), s.measure.actions!.filter(a => a.endedAt === null).length]).toEqual([undefined, 0])
  // A reload closes every open call.
  onTool(s, MAIN, 'Bash', { tool_use_id: 'm9' }, 3_200)
  expect(recover(s, mem, 3_300)).toEqual({ view: false, measure: true })
  expect(s.measure.actions!.at(-1)!.endedAt).toBe(3_300)
})
