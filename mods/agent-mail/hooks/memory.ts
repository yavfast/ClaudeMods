// [SP_MAIL_01_08] The memory of one host process, and the ports the mail's operations work over. Nothing here is on
// disk: after a module reload the binding restores what it can from the mailbox.

import type { DeclarationReader } from './declaration'
import type { BoxLocks } from './lock'
import { keyOf } from './project'
import type { Live } from './registry'
import { boxDir, type StoreIO } from './store'
import type { Id, LetterRef, Path, Role, Time } from './types'

/** A live send of this session a host notice may still come about (SP_MAIL_02_10). */
export type LiveSendEntry = { socket: string; letter: LetterRef | null; msgId: string | null; at: Time }

export type Memory = {
  role: Role
  /** The project of this session takes no letters between sessions (the host's setting). */
  refuses: boolean
  /** The project of this session holds every letter between sessions (the host's setting). */
  holds: boolean
  /** The launch of this triage session; null in a main session and in a launch with no work of its own. */
  run: Id | null
  /** The request a triage session holds. */
  held: Id | null
  /** The letters this launch asked other projects with, by the request they were written for. */
  askedFor: Map<Id, LetterRef>
  /** Letters taken in the receive hook and not delivered to the model yet. */
  deliver: LetterRef[]
  liveSends: LiveSendEntry[]
  /** The text of the mod's own `$.session.send` in progress: its hooks pass a SendMessage with this text unchanged. */
  sending: string | null
  /** The mod's own sends run one after another, so `sending` names one text at a time (CONC-03). */
  sendQueue: Promise<unknown>
  turn: { running: boolean; answered: boolean; person: boolean }
  newsTurnUsed: boolean
  carrying: Id[]
  /** The takings of news by other sessions of the project this session told its person of: `<session>:<time>`. */
  seenTakes: Set<string>
  reported: boolean
}

export const newMemory = (): Memory => ({
  role: 'main', refuses: false, holds: false, run: null, held: null, askedFor: new Map(), deliver: [], liveSends: [], sending: null,
  sendQueue: Promise.resolve(), turn: { running: false, answered: false, person: false }, newsTurnUsed: false, carrying: [], seenTakes: new Set(), reported: false,
})

/** The host's setting `crossSessionInbound` of a session. */
export type Inbound = 'accept' | 'hold' | 'refuse'

/** What the operations need from the host beside the mailbox files; bound in register.ts. Every call resolves. */
export type HostIO = {
  /** The id of this session now (`/clear` and `/resume` change it). */
  session(): string
  sessionName(): string | null
  /** The host's registry of sessions, read once per operation, before any lock. */
  live(): Promise<Live>
  /** `$.session.send` to a session by its id: true when the host took the message. */
  send(session: string, text: string): Promise<boolean>
  /** Whether this session has the named-values plugin; true when the plugin list cannot be read (SP_MAIL_DEC_17). */
  namedValues(): Promise<boolean>
  /** The `crossSessionInbound` setting as the host reads it now; null when it cannot be read. */
  inbound(): Promise<Inbound | null>
  /** Runs a short command and waits for it. */
  run(argv: string[]): Promise<{ exitCode: number; stderr: string }>
  /** The host executable of this process; `claude` when it cannot be found. */
  exe(): Promise<string>
  /** The canonical path of a folder; null when the path names no folder. */
  folder(path: string): Promise<Path | null>
  /** The `triageModel` setting; null when it is not set (SP_MAIL_DEC_12). */
  triageModel(): string | null
  /** A line for the person (`$.ui.log`); the model never sees it. */
  log(line: string): void
  debug(line: string): void
}

/** Everything one operation of the mail works over. */
export type Mail = {
  /** `$HOME/.claude/agent-mail`. */
  root: string
  /** The project of this session: the canonical path of its root folder. */
  own: Path
  store: StoreIO
  locks: BoxLocks
  host: HostIO
  declaration: DeclarationReader
  mem: Memory
}

/** The folder of the own project's mailbox. */
export const ownDir = (mail: Mail): string => boxDir(mail.root, keyOf(mail.own))
