// [SP_LIM_01] The values of the usage-limits mod: a window of the plan's limit, the measurements of its pace, a
// window's stage with what the agent was told, the request to stop, the stop record, and the state of one session.

/** Milliseconds since the epoch. */
export type Time = number

export type Kind = 'five_hour' | 'seven_day'

export type Stage = 'normal' | 'careful' | 'stop'

/** What names one window: its kind and its reset (SP_LIM_01_01, «the same window»). */
export type WindowKey = { kind: Kind; resetsAt: Time | null }

/** [SP_LIM_01_01] A window from the host's last measurement; module memory only. */
export type LimitWindow = WindowKey & { percent: number }

/** [SP_LIM_01_02] A measurement of the 5-hour window; module memory only, oldest first. */
export type Sample = { at: Time; percent: number }

/** The last measurement: its windows and the samples of the 5-hour one. */
export type Limits = { windows: LimitWindow[]; samples: Sample[] }

/** [SP_LIM_01_03] A window's stage and what the agent was told about it; one per kind. */
export type WindowState = WindowKey & {
  stage: Stage
  toldCareful: boolean
  toldStop: boolean
  /** The agent still believes the limit is running out; a new window of the kind takes it over. */
  owesClear: boolean
}

export type AgentInfo = { name: string | null; description: string }

/** [SP_LIM_01_04] The request to stop softly; `agents`, `signalled`, `ended` and `waitUntil` live in memory only. */
export type StopRequest = WindowKey & {
  openedAt: Time
  agents: ReadonlyMap<string, AgentInfo>
  signalled: ReadonlySet<string>
  ended: ReadonlySet<string>
  delivered: boolean
  answered: boolean
  /** The turn that got the request has ended. */
  closed: boolean
  /** No more signals to subagents: the person wrote mid-turn after STOP, or the agent answered `clear`. */
  quiet: boolean
  waitUntil: Time | null
}

/** [SP_LIM_01_05] The stop record: the unfinished task. It stands while it exists. */
export type StopRecord = {
  seq: number
  by: 'agent' | 'mod'
  why: 'asked' | 'silent' | 'cut'
  /** The limit cut a turn while the record stood: the host goes first after the reset. */
  cut: boolean
  done: string | null
  left: string
  next: string
  agents: { id: string; left: string }[]
  createdAt: Time
  resetsAt: Time | null
  /** The mod starts no turn, it only reminds. */
  remindOnly: boolean
  reminded: number
  host: string | null
}

/** [SP_LIM_01_06] The state of one session; `sessions/<id>.json` holds it less the memory-only fields of the request. */
export type SessionState = {
  windows: WindowState[]
  request: StopRequest | null
  record: StopRecord | null
  /** The continuations in a row the mod started without a word of the person. */
  streak: number
  lastSeq: number
}

export const EMPTY_STATE: SessionState = { windows: [], request: null, record: null, streak: 0, lastSeq: 0 }
