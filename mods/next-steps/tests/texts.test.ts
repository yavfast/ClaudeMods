// [SP_NEXT_02_01] [PL_NEXT_P7] The plan tool's description: at most 1 500 characters, the limits it names are the
// constants', and it names the skill that holds the language (SP_NEXT_05_01 «Навичка»; the skill file itself is
// checked by tests/skill-check.sh, since the tests read no files).

import { expect, test } from 'claude-code/testing'
import { MAX_CALLS, MAX_SCRIPT_CHARS, PLAN_TOTAL_MS, SKILL_ANSWER, SKILL_NAME, TOOL_DESCRIPTION } from '../hooks/texts'

test('TOOL_DESCRIPTION: within 1 500 characters, names the limits, REPL and the skill', () => {
  expect([...TOOL_DESCRIPTION].length).toBeLessThanOrEqual(1_500)
  expect(TOOL_DESCRIPTION).toContain(`${MAX_SCRIPT_CHARS} characters`)
  expect(TOOL_DESCRIPTION).toContain(`${MAX_CALLS} calls`)
  expect(TOOL_DESCRIPTION).toContain(`${PLAN_TOTAL_MS / 60_000} minutes`)
  expect(TOOL_DESCRIPTION).toContain('REPL')
  expect(TOOL_DESCRIPTION).toContain(`skill ${SKILL_NAME}`)
  // [C_NEXT_DEC_13] It ends with what a request to open the skill is owed.
  expect(SKILL_ANSWER).toBe('If, having read it, you will not work by it, tell the person in your reply why and what would make you.')
  expect(TOOL_DESCRIPTION.endsWith(`what differs from REPL. ${SKILL_ANSWER}`)).toBe(true)
})
