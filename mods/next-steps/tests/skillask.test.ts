// [PL_NEXT_P10] SkillAsk (SP_NEXT_02_12): the main agent's first accepted plan of a session whose conversation shows
// no opening of the skill carries the request in its `context`; a subagent, a refusal, a second plan, an opened
// skill, a parallel call and a failed read carry none.

import { expect, test } from 'claude-code/testing'
import { newMemory, planCall, type PlanAnswer } from '../hooks/run'
import { type AskRow, newSkillAsk, skillAsk, skillOpened } from '../hooks/skillask'
import { ACCEPTED, PLAN_CODE_MODE, SKILL_ASK, SKILL_NAME } from '../hooks/texts'
import { FakeHost } from './host'

const contextOf = (a: PlanAnswer): readonly string[] | undefined => ('result' in a ? a.context : undefined)
const plan = (id: string, agentId?: string) => ({ tool_use_id: id, agentId, script: 'return 1' })

test('SkillOpened: a Skill call of the skill, with a leading slash; another skill or tool, the command of the person [SP_NEXT_02_12]', () => {
  const call = (skill: unknown, tool = 'Skill'): AskRow => ({ role: 'assistant', toolUses: [{ tool, input: { skill } }] })
  const said = (text: string, role = 'user'): AskRow => ({ role, text })
  expect([
    skillOpened([], SKILL_NAME),
    skillOpened([said('run the checks'), call(SKILL_NAME)], SKILL_NAME),
    skillOpened([call(` /${SKILL_NAME}`)], SKILL_NAME),
    skillOpened([call('named-values:using-values'), call(SKILL_NAME, 'Read'), call(null), { role: 'assistant' }], SKILL_NAME),
    skillOpened([said(`<command-message>${SKILL_NAME}</command-message>\n<command-name>/${SKILL_NAME}</command-name>`)], SKILL_NAME),
    skillOpened([said('<command-name>/dev-flow</command-name>'), said(`<command-name>/${SKILL_NAME}`), said(`<command-name>/${SKILL_NAME}</command-name>`, 'assistant')], SKILL_NAME),
  ]).toEqual([false, true, true, false, true, false])
})

test('the first accepted plan of the main agent without the skill carries the request once; a subagent, a refusal and an opened skill carry none [SP_NEXT_02_12]', async () => {
  expect(SKILL_ASK).toBe('next-steps: before your next plan, open the skill next-steps:writing-plans (the language, examples, what differs from REPL): this conversation shows no opening of it. If, having read it, you will not work by it, tell the person in your reply why and what would make you. The mod says this once per session and blocks nothing.')
  // The fake host's default session opened the skill.
  const opened = new FakeHost()
  const quiet = newMemory()
  expect([contextOf(await planCall(quiet, plan('p0'), opened)), [...quiet.skillAsk.asked]]).toEqual([undefined, ['sess-1']])
  // Without the skill: a subagent's plan and a refused plan leave the session unchecked.
  const host = new FakeHost()
  host.talk = [{ role: 'user', text: 'run the checks' }]
  const memory = newMemory()
  memory.codeModeAgents.add('main')
  expect([contextOf(await planCall(memory, plan('p1', 'a1'), host)), await planCall(memory, plan('p2'), host), memory.skillAsk.asked.size]).toEqual([undefined, { deny: PLAN_CODE_MODE }, 0])
  memory.codeModeAgents.clear()
  const first = await planCall(memory, plan('p3'), host)
  expect(['result' in first && first.result !== ACCEPTED, contextOf(first)]).toEqual([true, [SKILL_ASK]])
  expect(contextOf(await planCall(memory, plan('p4'), host))).toBe(undefined)
  // Another session of the process gets its own line.
  host.sessionId = 'sess-2'
  expect(contextOf(await planCall(memory, plan('p5'), host))).toEqual([SKILL_ASK])
})

test('SkillAsk: a parallel call gets none; a failed read gives no line, one debug line, and releases the guard [SP_NEXT_02_12]', async () => {
  const host = new FakeHost()
  host.talk = []
  const mem = newSkillAsk()
  expect(await Promise.all([skillAsk(mem, host), skillAsk(mem, host)])).toEqual([SKILL_ASK, undefined])
  host.sessionId = 'sess-3'
  host.talk = new Error('no session')
  expect([await skillAsk(mem, host), host.debugs, mem.busy]).toEqual([undefined, ['skill ask'], false])
})
