// [SP_MAIL_01_01]–[SP_MAIL_01_07] The records of a project's mailbox as they lie in its files. Field names and enum
// values are the ones of the files; the module memory of a process (SP_MAIL_01_08) comes with the modules that use it.

/** Milliseconds since the epoch. */
export type Time = number
/** ID_LEN characters of `[a-z0-9]`, random. */
export type Id = string
/** The key of a project's mailbox: its folder under `boxes/` (SP_MAIL_01_01). */
export type Key = string
/** An absolute canonical path: links resolved, no trailing slash. */
export type Path = string

/** [SP_MAIL_03_02] What one read of a file gives: there is none, a record, or a file no reader takes. */
export type Read<T> = { kind: 'missing' } | { kind: 'ok'; value: T } | { kind: 'bad' }

export const ROLES = ['main', 'triage'] as const
export type Role = (typeof ROLES)[number]

/** [SP_MAIL_01_01] Who wrote a letter. */
export type Party = {
  project: Path
  name: string
  session: string | null
  sessionName: string | null
  role: Role
  run: Id | null
}

export type LetterRef = { box: Key; letter: Id }
export type RequestRef = { box: Key; request: Id }
export type ChainLink = { project: Path; name: string; request: Id; subject: string }

export const LETTER_KINDS = ['request', 'reply'] as const
export type LetterKind = (typeof LETTER_KINDS)[number]
export const LETTER_STATES = ['written', 'sent', 'taken', 'waiting', 'read', 'refused'] as const
export type LetterState = (typeof LETTER_STATES)[number]

/** [SP_MAIL_01_02] A letter, in the mailbox of the project it is addressed to. */
export type Letter = {
  id: Id
  kind: LetterKind
  thread: Id
  threadBox: Key
  seq: number
  from: Party
  to: { project: Path; session: string | null }
  subject: string
  text: string
  replyTo: LetterRef | null
  forRequest: RequestRef | null
  chain: ChainLink[]
  chainCut: number
  needsReply: boolean
  at: Time
  state: LetterState
  stateAt: Time
  takenBy: string | null
  tries: number
}

export const REQUEST_STATES = ['new', 'triage', 'todo', 'person', 'asked', 'closed'] as const
export type RequestState = (typeof REQUEST_STATES)[number]
export const OUTCOMES = ['answered', 'noted', 'done', 'declined'] as const
export type Outcome = (typeof OUTCOMES)[number]

/** [SP_MAIL_01_03] A request: the record of a thread in the mailbox its first letter is addressed to. */
export type Request = {
  id: Id
  from: Party
  subject: string
  forRequest: RequestRef | null
  state: RequestState
  outcome: Outcome | null
  takenBy: { run: Id; session: string; at: Time } | null
  thread: LetterRef[]
  threadCut: number
  todoRef: string | null
  askedLetter: LetterRef | null
  resultText: string | null
  history: { at: Time; state: RequestState; by: string }[]
  createdAt: Time
  updatedAt: Time
}

export const NEWS_KINDS = ['todo', 'person', 'asked', 'noted', 'threadReply', 'reply', 'launchFailed', 'declaration'] as const
export type NewsKind = (typeof NEWS_KINDS)[number]
export const NEWS_STATES = ['pending', 'carried', 'told'] as const
export type NewsState = (typeof NEWS_STATES)[number]

/** [SP_MAIL_01_04] One piece of mail news of a project. */
export type NewsItem = {
  id: Id
  kind: NewsKind
  request: Id | null
  letter: LetterRef | null
  run: Id | null
  text: string | null
  at: Time
  state: NewsState
  carriedBy: { session: string; at: Time } | null
}

/** [SP_MAIL_01_04] `news.json`. */
export type News = { items: NewsItem[]; dropped: number }

export const RUN_STATES = ['launched', 'working', 'finishing', 'done', 'failed'] as const
export type RunState = (typeof RUN_STATES)[number]
export const MOMENTS = ['send', 'start', 'turnEnd', 'successor'] as const
export type Moment = (typeof MOMENTS)[number]

/** [SP_MAIL_01_05] One launch of a triage session. */
export type Run = {
  id: Id
  state: RunState
  launcher: { project: Path; session: string; moment: Moment }
  session: string | null
  pid: number | null
  launchedAt: Time
  claimedAt: Time | null
  endedAt: Time | null
  results: number
  failure: string | null
}

/** [SP_MAIL_01_06] `box.json`. */
export type Box = {
  path: Path
  name: string
  createdAt: Time
  triageRun: Id | null
  refusesAt: Time | null
  refusesBy: string | null
  holdsAt: Time | null
  holdsBy: string | null
  sessions: Record<string, { name: string; at: Time }>
  transit: Id[]
  lastSessionAt: Time | null
  declarationSeen: string | null
}

/** [SP_MAIL_01_06] One row of `sent.json`, the journal of what a project sent. */
export type SentEntry = {
  letter: Id
  box: Key
  thread: Id
  threadBox: Key
  kind: LetterKind
  toProject: Path
  toName: string
  subject: string
  at: Time
  session: string
}

export type Sent = { items: SentEntry[] }
