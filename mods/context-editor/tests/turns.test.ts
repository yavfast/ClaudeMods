import { expect, test } from 'claude-code/testing'
import { movedSince } from '../hooks/turns'

// ---- [SP_CTX_02] the turn counter of the main conversation

test('MovedSince: a running turn, or a turn count other than the snapshot', async () => {
  expect(movedSince({ turns: 3, inTurn: false, lastTurnAborted: false }, 3)).toBe(false)
  expect(movedSince({ turns: 3, inTurn: true, lastTurnAborted: false }, 3)).toBe(true)
  expect(movedSince({ turns: 4, inTurn: false, lastTurnAborted: false }, 3)).toBe(true)
})
