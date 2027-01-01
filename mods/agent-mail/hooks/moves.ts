// [SP_MAIL_04_01]–[SP_MAIL_04_03] The state transitions of a letter, a request and a triage launch as tables, and the
// only functions that change a state. A move the table does not have is not made: the record stays as it is.

import { HISTORY_MAX, THREAD_KEEP } from './texts'
import type { Letter, LetterRef, LetterState, Request, RequestState, Run, RunState, Time } from './types'

type Moves<S extends string> = { readonly [from in S]: readonly S[] }

/** [SP_MAIL_04_01] `read` and `refused` are final. */
export const LETTER_MOVES: Moves<LetterState> = {
  written: ['sent', 'taken', 'waiting', 'refused', 'read'],
  sent: ['taken', 'refused', 'waiting', 'read'],
  taken: ['read', 'waiting'],
  waiting: ['refused', 'read'],
  read: [],
  refused: [],
}

/** [SP_MAIL_04_02] */
export const REQUEST_MOVES: Moves<RequestState> = {
  new: ['triage'],
  triage: ['new', 'closed', 'todo', 'person', 'asked'],
  asked: ['new', 'closed', 'todo'],
  person: ['closed', 'todo'],
  todo: ['closed'],
  closed: ['new'],
}

/** [SP_MAIL_04_03] */
export const RUN_MOVES: Moves<RunState> = {
  launched: ['working', 'failed'],
  working: ['finishing', 'done', 'failed'],
  finishing: ['done'],
  done: [],
  failed: [],
}

/** The letter in its new state; null when the table has no such move. */
export function letterTo(letter: Letter, state: LetterState, now: Time): Letter | null {
  return LETTER_MOVES[letter.state].includes(state) ? { ...letter, state, stateAt: now } : null
}

/**
 * The request in its new state, with the move in its history; null when the table has no such move. The fields a
 * state owns leave with it: `takenBy` outside `triage`, `askedLetter` outside `asked`, `outcome` outside `closed`.
 */
export function requestTo(request: Request, state: RequestState, by: string, now: Time): Request | null {
  if (!REQUEST_MOVES[request.state].includes(state)) return null
  return {
    ...request, state,
    takenBy: state === 'triage' ? request.takenBy : null,
    askedLetter: state === 'asked' ? request.askedLetter : null,
    outcome: state === 'closed' ? request.outcome : null,
    history: [...request.history, { at: now, state, by }].slice(-HISTORY_MAX),
    updatedAt: now,
  }
}

/** The launch in its new state; null when the table has no such move. */
export function runTo(run: Run, state: RunState, now: Time, failure: string | null = null): Run | null {
  if (!RUN_MOVES[run.state].includes(state)) return null
  const ended = state === 'done' || state === 'failed'
  return { ...run, state, endedAt: ended ? now : run.endedAt, failure: state === 'failed' ? failure : run.failure }
}

/** [SP_MAIL_01_03] The request with one more pointer in its thread: over THREAD_KEEP the oldest after the first goes. */
export function withPointer(request: Request, ref: LetterRef, now: Time): Request {
  if (request.thread.some(r => r.box === ref.box && r.letter === ref.letter)) return request
  const thread = [...request.thread, ref]
  let threadCut = request.threadCut
  while (thread.length > THREAD_KEEP) {
    thread.splice(1, 1)
    threadCut++
  }
  return { ...request, thread, threadCut, updatedAt: now }
}
