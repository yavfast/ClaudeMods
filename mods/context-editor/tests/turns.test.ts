import { expect, test } from 'claude-code/testing'
import { movedSince, newTurns, turnCompleted, turnStarted } from '../hooks/turns'

// ---- [SP_CTX_02] the turn counter of the main conversation

test('MovedSince: a running turn, or a turn count other than the snapshot', async () => {
  expect(movedSince({ turns: 3, inTurn: false, lastTurnAborted: false }, 3)).toBe(false)
  expect(movedSince({ turns: 3, inTurn: true, lastTurnAborted: false }, 3)).toBe(true)
  expect(movedSince({ turns: 4, inTurn: false, lastTurnAborted: false }, 3)).toBe(true)
})

test('TurnStarted: a subagent\'s turn between turns of the main conversation does not count', async () => {
  const t = newTurns()
  expect(turnStarted(t)).toBe(true)
  turnCompleted(t, false)
  expect(turnStarted(t, 'a12b')).toBe(false)
  expect(t).toEqual({ turns: 1, inTurn: false, lastTurnAborted: false })
  expect(movedSince(t, 1)).toBe(false)
})
