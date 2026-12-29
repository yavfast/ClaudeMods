// [PL_NVAL_P14] SkillAsk (hooks §02_20): the main agent's first `values` call of a session whose conversation shows
// no opening of the skill carries the request in its `context`; a subagent, `guide`, a refusal, a second call, an
// opened skill and a failed read carry none.

import { expect, test } from 'claude-code/testing'
import { type CallEvent, onToolCall, valuesNext } from '../hooks/calls'
import { type AskRow, skillOpened } from '../hooks/skillask'
import { SKILL, SKILL_ASK, TOOL_DESCRIPTION } from '../hooks/texts'
import { OWN, World } from './hook-fixtures'

const own = (op: string, more: Record<string, unknown> = {}): CallEvent => ({ tool: OWN, tool_use_id: `tu-${op}`, op, ...more })
const contextOf = async (w: World, e: CallEvent) => (await onToolCall(w.call(), e, valuesNext(w.call()))).context

test('SkillOpened: a Skill call of the skill, with a leading slash; another skill or tool, the command of the person [SP_NVAL_02_20]', () => {
  const call = (skill: unknown, tool = 'Skill'): AskRow => ({ role: 'assistant', toolUses: [{ tool, input: { skill } }] })
  const said = (text: string, role = 'user'): AskRow => ({ role, text })
  expect([
    skillOpened([], SKILL),
    skillOpened([said('name the folder'), call(SKILL)], SKILL),
    skillOpened([call(` /${SKILL}`)], SKILL),
    skillOpened([call('next-steps:writing-plans'), call(SKILL, 'Read'), call(null), { role: 'assistant' }], SKILL),
    skillOpened([said(`<command-message>${SKILL}</command-message>\n<command-name>/${SKILL}</command-name>`)], SKILL),
    skillOpened([said('<command-name>/dev-flow</command-name>'), said(`<command-name>/${SKILL}`), said(`<command-name>/${SKILL}</command-name>`, 'assistant')], SKILL),
  ]).toEqual([false, true, true, false, true, false])
})

test('the first values call of the main agent without the skill carries the request once; a subagent, guide, a refusal and an opened skill carry none [SP_NVAL_02_20]', async () => {
  expect(SKILL_ASK).toBe('named-values: before your next call that names, reads or uses a value, open the skill named-values:using-values: this conversation shows no opening of it. If, having read it, you will not work by it, tell the person in your reply why and what would make you. The mod says this once per session and blocks nothing.')
  expect(TOOL_DESCRIPTION.endsWith(`open the skill ${SKILL}. If, having read it, you will not work by it, tell the person in your reply why and what would make you.`)).toBe(true)
  // The world's default session opened the skill: no request, and the session is checked once.
  const opened = new World()
  expect([await contextOf(opened, own('list')), [...opened.asked]]).toEqual([undefined, ['sess-1']])
  // Without the skill: a subagent, a guide and a refused call leave the session unchecked; the first result carries
  // the line, the next call none.
  const w = new World()
  w.rows = [{ role: 'user', text: 'name the folder' }]
  expect([
    await contextOf(w, { ...own('list'), agentId: 'a1' }),
    await contextOf(w, own('guide', { topic: 'scenarios' })),
    await contextOf(w, own('read', { name: 'absent' })),
    w.asked.size,
  ]).toEqual([undefined, undefined, undefined, 0])
  expect(await contextOf(w, own('list'))).toEqual([SKILL_ASK])
  expect(await contextOf(w, own('write', { name: 'docs_dir', value: '/home/me/src/app/docs' }))).toBe(undefined)
  // The line is appended to what a hook below attached.
  const below = new World()
  below.rows = []
  expect((await onToolCall(below.call(), own('list'), async () => ({ result: 'x', context: ['earlier'] }))).context).toEqual(['earlier', SKILL_ASK])
  // A failed read of the rows: the answer as it is, one debug line.
  const broken = new World()
  broken.rows = new Error('no session')
  const out = await onToolCall(broken.call(), own('list'), valuesNext(broken.call()))
  expect([out.context, out.deny, broken.fs.debug.filter(l => l.includes('skill ask'))]).toEqual([undefined, undefined, ['named-values: skill ask not decided: no session']])
})
