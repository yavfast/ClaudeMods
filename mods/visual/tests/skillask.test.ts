// [PL_VIS_P21] SkillAsk (§02_24): what counts as an opening of the picture-choice skill in the rows of the
// conversation, and the line of the first show of a session: one per session, none with the skill opened, none for
// a parallel call, none after a failed read.

import { expect, test } from 'claude-code/testing'
import { type AskRow, SKILL, SKILL_ASK, skillAsk, SkillAskMemory, skillOpened, type SkillAskPort } from '../hooks/skillask'

const call = (skill: unknown, tool = 'Skill'): AskRow => ({ role: 'assistant', text: '', toolUses: [{ tool, input: { skill } }] })
const said = (text: string, role = 'user'): AskRow => ({ role, text, toolUses: [] })

function portOf(rows: readonly AskRow[] | Error, session = 's1'): SkillAskPort & { log: string[]; reads: number } {
  const port = {
    log: [] as string[],
    reads: 0,
    session: async () => session,
    rows: async () => {
      port.reads += 1
      if (rows instanceof Error) throw rows
      return rows
    },
    debug: (text: string) => { port.log.push(text) },
  }
  return port
}

test('SkillOpened: a Skill call of the skill, with a leading slash or spaces; another skill, another tool, a command of the person, a quote by the assistant [SP_VIS_02_24]', () => {
  expect(SKILL).toBe('visual:picture-design')
  expect([
    skillOpened([], SKILL),
    skillOpened([said('draw the plan'), call(SKILL)], SKILL),
    skillOpened([call(` /${SKILL} `)], SKILL),
    skillOpened([call('visual:session-plan')], SKILL),
    skillOpened([call(SKILL, 'Read')], SKILL),
    skillOpened([call(7), call(null), { role: 'assistant' }], SKILL),
    skillOpened([said(`<command-message>${SKILL}</command-message>\n<command-name>/${SKILL}</command-name>`)], SKILL),
    skillOpened([said('<command-name>/visual:session-plan</command-name>')], SKILL),
    skillOpened([said(`<command-name>/${SKILL}`)], SKILL),
    skillOpened([said(`<command-name>/${SKILL}</command-name>`, 'assistant')], SKILL),
  ]).toEqual([false, true, true, false, false, false, true, false, false, false])
})

test('SkillAsk: the line once per session, none with the skill opened, a new session gets its own, a parallel call and a failed read get none [SP_VIS_02_24]', async () => {
  const memory = new SkillAskMemory()
  const bare = portOf([said('draw it')])
  // Two calls of one reply: the first reads, the second finds the guard.
  expect(await Promise.all([skillAsk(memory, bare), skillAsk(memory, bare)])).toEqual([SKILL_ASK, undefined])
  expect([await skillAsk(memory, bare), bare.reads, memory.busy]).toEqual([undefined, 1, false])
  expect(SKILL_ASK).toBe('visual: before your next picture, open the skill visual:picture-design (which component fits, how to make a picture readable): this conversation shows no opening of it. If, having read it, you will not work by it, tell the person in your reply why and what would make you. The mod says this once per session and blocks nothing.')
  // Another session of the process: opened there, so no line, and none later.
  const opened = portOf([call(SKILL)], 's2')
  expect([await skillAsk(memory, opened), await skillAsk(memory, portOf([], 's2'))]).toEqual([undefined, undefined])
  expect(await skillAsk(memory, portOf([], 's3'))).toBe(SKILL_ASK)
  // A failed read: no line, one debug line, the guard released.
  const broken = portOf(new Error('no session'), 's4')
  expect([await skillAsk(memory, broken), broken.log, memory.busy]).toEqual([undefined, ['visual: skill ask not decided: no session'], false])
})
