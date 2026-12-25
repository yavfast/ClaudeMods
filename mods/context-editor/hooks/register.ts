import type { EngineInterface, Register, SessionMessage } from 'claude-code'
import { aliasesById, callFacts, EMPTY_ALIASES, markAlias, parseAliases, refResolver, wantsMark, withContext, type AliasIO, type AliasRegistry } from './aliases'
import { compactionFailed, compactionRoute, handleCompaction, observeCompaction } from './compaction'
import {
  afterPrepare,
  boundaryOf,
  collectMedia,
  HOST_ID_WAIT_MS,
  indexRefusal,
  isTrustedBoundary,
  kickHostId,
  newHostIdMemo,
  newHostToken,
  NO_REFS,
  OWN_TOOLS,
  parseBoundary,
  parseHostId,
  peekHostId,
  readView,
  recordBoundary,
  snapshotOf,
  startHostId,
  type Boundary,
  type BoundaryMemory,
  type RefResolver,
  type Snapshot,
  type View,
} from './edits'
import { afterTurn, countEntry, enteredOrThrow, flushAfterTurn, isPlanned, newFlushState, noteDelivery, readLastMessage, requestFlush, type FlushIO } from './flush'
import { planStageEnd, STAGE_WAIT_MS, stageEndAdvice } from './stageadvice'
import { bounded, callLines, HINT_WAIT_MS, newHintMemo, softHint, turnSuggestion, type HintIO } from './hints'
import { compactFailure, personCompact, type PersonCompactIO } from './personcompact'
import { contextHandoff, handleSeed, handoffAfterTurn, handoffCommand, newHandoffMemory, parseSeedNames, type HandoffArgs, type HandoffIO, type SeedIO } from './handoff'
import { contextEdit, hasMediaFrom, needsApi, resourcesAfterEdit, deliverReport, EMPTY_QUEUE, MAX_QUEUE_BYTES, parseQueue, settledQueue, withoutReport, type EditArgs, type Queue, type QueueIO } from './queue'
import { queueStatus } from './batches'
import { adviceFor, adviseWaiting, blockName, calibrateBeforeApply, closedSpan, contextList, recallScope, detectOptimize, endWaiting, guideText, introFor, measure, RULES_FILE, SKILL, tagCallIO, withIntroduced, type BlockHost, type DetectIO, type ListArgs, type ListIO, type UsageInfo } from './stages'
import { contextNote, remindable, remindsAfter, withReminderLines, type NoteArgs } from './notes'
import {
  badHelperOp,
  checkErrands,
  claimDelivery,
  deliveryPending,
  errandAdd,
  errandList,
  errandRemove,
  errandRoom,
  finishAsk,
  markApply,
  outputSize,
  restoreBlock,
  submitWithBlock,
  wakeWithRecheck,
  wakeCheck,
  wantsSize,
  newWakeMemory,
  ownCompaction,
  type BlockPort,
  type CheckIO,
  type Errand,
  type ErrandEvent,
  type ErrandIO,
  type WakeIO,
} from './errands'
import { errorText, modText, REPAIR_MARKER } from './rows'
import {
  cleanLedger,
  emptyLedger,
  handleRepair,
  needsRepair,
  newRepairMemory,
  parseLedger,
  pulledOf,
  recordInputs,
  repairAtTurnEnd,
  repairSwitched,
  REPAIR_SKIP,
  repairAtStart,
  type ApplyLedger,
  type NeedsIO,
  type Pulled,
  type RepairIO,
} from './repair'
import {
  attachmentAnswer,
  attachPort,
  clearedAnswers,
  emptyHostAttach,
  newAttachMemory,
  parseHostAttach,
  resetPass,
  verifyPredictions,
  voidAnswers,
  type AttachIO,
  type HostAttachState,
} from './hostattach'
import { ENV_COMMAND, HANDOFF_COMMAND, NOTE, PLUGIN, TAG, TOOLS } from './tools'
import { ENV_NO_ROOT, envCheck, envDir, envMemory, environmentCommand, openSkill, pointerFor, rememberDescribed, withPointer, type EnvIO } from './environment'
import { collectMachine, collectSession, currentOf, diskFreeOf, type MachinePort, type SessionPort } from './envcollect'
import type { LockIO } from './lock'
import { newTurns, turnCompleted, turnStarted } from './turns'
import { armAtTurnEnd, newIdleMemory, startRun, type IdleIO, type StartIO } from './idle'
import {
  CAP_CACHE_FILE,
  capsOf,
  compactBrief,
  compactPassed,
  EDIT_PASSED_OVER,
  briefedQueue,
  isPassed,
  merge,
  needsProbe,
  notePassCompaction,
  passedCaps,
  newCapabilities,
  noteAttachment,
  noteCommandUnseen,
  noteOwnCompaction,
  noteTurn,
  noticeOnce,
  observePassedCompact,
  briefLater,
  type BriefWait,
  parseCapCache,
  PROBE_FILE,
  PROBE_MARKER,
  probeSkip,
  runProbe,
  scheduleProbe,
  verdict,
  type CapabilityIO,
  type CapEntry,
  type ProbeCounts,
  type ProbeIO,
} from './capabilities'
import { shapeSubagentResult, type ShapeIO } from './subagents'
import { choosePacker, needsRestore, packCommands, restoreSession, sweepSessions, SWEEP_DELAY_MS, unpackCommands, type CleanupIO, type Packer } from './cleanup'
import {
  carry,
  changeOf,
  dirOf,
  dropFileCache,
  ensureStorage as ensureIn,
  jsonFile,
  newFileCache,
  newStorageMemory,
  prepareStorage as prepareFor,
  publishedDir,
  serialChains,
  storageRefusal,
  renewOf,
  updateOf,
  type ChainKey,
  type FileIO,
  type Held,
  type Lock,
  type PrepareIO,
  type Read,
  type SessionStorage,
  type StorageState,
  type Store,
  STORAGE_BASE,
} from './store'
import { lastPersonMessage, newAnchorMemory, observeAppend, parseDeliveries, pruneDeliveries, recordDelivery, type Deliveries, type QueuedDelivery } from './deliveries'
import { contextRecall, emptyFolds, foldPort, ledgerWork, markDue, parseFolds, returnables, type FoldLedger, type RecallArgs, type RecallIO, type Returnable } from './folds'
import { contextAsk, errandAsk, HELPER_SUBAGENT, type AskEntry, type AskIO, type HelperArgs } from './ask'
import { failureReason } from './helper'
import { emptyResources, pairsOf, parseResources, reopenAfterCall, reopenAfterSkill, wholeDelivered, wholeText, withListed, withWhole, type NameIO, type Pair, type ResourceRegister } from './resources'
import type { CompleteRequest, CompleteResult } from './helper'
import { clearedHostRows, closeWindow, emptyHostRows, keepHostRows, newHostMemory, observeHostRow, openWindow, parseHostRows, recordHostRow, type HostRowRecord, type HostRows } from './hostrows'
import { EMPTY_JOURNAL, journalApply, journalAsk, journalCache, journalChanged, journalReload, journalReopen, journalReread, journalSummary, parseJournal, type Journal, type JournalIO, type JournalSummary } from './journal'
import { clockAfter, coldVerdict, lastRequest, memoryAt, newClockMemory, startCheck, stepEnded, tick, type CacheClock, type ConfirmIO, type StepEnd } from './cacheclock'
import {
  appendRow,
  autoTag,
  callFollowUp,
  contextTag,
  countTurn,
  EMPTY_REGISTRY,
  parseRegistry,
  pinsFrom,
  queueTagReplacements,
  resultIds,
  staleReads,
  seenRead,
  standingTags,
  supersededReads,
  type TagArgs,
  type TagIO,
  type TagRegistry,
  withTitle,
} from './tags'
import { isPersonRename, personRename, runRename, titleDue, type RenameIO } from './title'

// [SP_CTX_01_07] [SP_CTX_02_15] The storage of the session: published once
// its preparation ends, one preparation per session id at a time. Every
// operation takes the folder EnsureStorage gives it once and keeps it.
const storage = newStorageMemory()
// [SP_CTX_02_07] The id of the last report an apply of this instance wrote
// and answered without an abandon, and the folder of the apply running now
// (the failure branch writes there). [SP_CTX_02_43] `line`: the person's
// line of that report (ApplyLine), which Flush logs once its command returned.
// [SP_HELP_02_10] `selected`: selectedBatches of the apply that ran last
// (cleared when the handler starts, set by SelectEdits).
const applies: { reported?: number; dir?: string; line?: { id: number; text: string }; selected?: string[] } = {}
// [SP_CTX_01_14] The identity of the host process, read once per module
// instance. [SP_CTX_02_18] [SP_CTX_DEC_10] A boundary counts when this host
// process wrote it, or this instance in this session (ownBoundary): one left
// by another process (a resumed session) may name rows the host restored.
const hostId = newHostIdMemo()
const ownBoundary: BoundaryMemory = {}
// [SP_CTX_02_18] What the conversation's start was when the agent last listed it.
const listed: { key?: string } = {}
// [SP_CTX_02] The turn counter of the main conversation.
const turns = newTurns()
// [SP_CTX_02_06] Flush planned, and the last report whose resume was sent.
const flushState = newFlushState()
// [SP_HELP_02_11] The idle timer and whether its command runs.
const idleMem = newIdleMemory()
// [SP_HELP_02_08] WakeCheck's memory: the idle's one wake, the recheck timer
const wakeMem = newWakeMemory()
// [SP_CTX_01_15] The handoff of this module instance; `instance` marks its claims.
const handoff = newHandoffMemory(`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`)
// [SP_CTX_02_12] The result ids of the rows the last compaction returned: in
// stream-json each one passes session.append again, with its tool's origin;
// AutoTag skips them. A turn start ends the copies (they come between turns).
const copied = new Set<string>()
// [SP_FOLD_02_02] the recall calls of the running turn that got a level: their
// rows may not be written yet, so PruneRecalls keeps their records
const recallLive = new Set<string>()
// [SP_CTX_02_35] The result ids of the last tool-result row of the main
// conversation: the anchor of a delivery that follows it.
const anchorMem = newAnchorMemory()
// [SP_CTX_02_60] The last visible row of the main conversation and the copy
// window: what a host row is recorded after.
const hostMem = newHostMemory()
// [SP_CTX_02_37] The request size of the last size check without a hint.
const hintMemo = newHintMemo()
// [SP_CTX_02_27] the skill's guide, read once per module instance; a failed
// read is tried again with the next intro (GUIDE_UNREAD gives INTRO_TEXT)
let guide: string | undefined
// [SP_CTX_02_51] the packer this module instance found, probed once
let packer: Promise<Packer> | undefined
// [SP_CTX_01_07] [PL_AUD_CTX_P11] The cache of the tag and alias registries (and [SP_CTX_01_23] hostattach.json):
// a new epoch each time a storage is published (a session start or switch).
const fileCache = newFileCache()
// [SP_CTX_02_39] The host attachments asked since the last pass began, and the
// sections that matched their files when first seen.
const attachMem = newAttachMemory()
// [SP_CTX_02_39] The session the catalog belongs to: a pass begins only on a real switch.
const attachSession: { id?: string } = {}
// [SP_CTX_02_46] The repair after a resume: one attempt per session in this
// instance, the switch that waits for a turn end, the session this instance
// compacted itself, and the last repair's summary for the person's line.
const repairMem = newRepairMemory()
// [SP_CTX_01_25] the host's capabilities: one per host process
const caps = newCapabilities()
let capsLoaded = false
// [SP_CTX_02_55] a /compact with the brief whose summary the read did not show yet
let briefWait: BriefWait | undefined
// [SP_CTX_02_57] the mod in a probe process, read once; what it counted
let probeFlag: Promise<boolean> | undefined
const probeCounts: ProbeCounts = { attachments: 0, doors: {} }
// [SP_CTX_01_25] the host's version, read once
let versionRead: Promise<string | undefined> | undefined

function noteCopies(rows: readonly SessionMessage[] | undefined): void {
  copied.clear()
  for (const id of resultIds(rows ?? [])) copied.add(id)
}

// [SP_CTX_02] [PL_AUD_CTX_P7] One serial chain per kind of storage file, in
// the lock order of CHAIN_RANK: no two read-modify-writes of a file overlap.
const serial = serialChains()

// [PL_AUD_CTX_P7] The host's file system, bound once: every storage file and
// the boundary are read and written through it.
function files($: EngineInterface): FileIO {
  return {
    exists: path => $.fs.exists(path),
    read: path => $.fs.read(path),
    write: (path, text) => $.fs.write(path, text),
    move: async (from, to) => (await $.process.run(['mv', from, to]).catch(() => ({ exitCode: -1 }))).exitCode === 0,
    now: () => Date.now(),
  }
}

// [SP_CTX_02] The chain `key`; a chain entered out of the lock order goes to
// the debug log only, and the work still runs.
function chainOf($: EngineInterface, key: ChainKey): Lock {
  return (work, within) => serial(key, work, { ...(within ? { within } : {}), report: text => $.ui.log(text, { to: 'debug' }) })
}

// [ERR-01] The trace of a swallowed failure of background work: the step and
// the error, never content.
function quietFailure($: EngineInterface, step: string): (err: unknown) => void {
  return err => $.ui.log(modText(`${step} failed: ${errorText(err)}`), { to: 'debug' })
}

// [SP_HELP_02_09] The cache clock's memory: the last request on the main
// conversation's prefix in this process (a step, or the mod's fork), by session.
const clockMem = newClockMemory()

// [SP_HELP_02_09] The session whose storage `dir` is: the folder's name.
function sessionOfDir(dir: string): string {
  return dir.slice(dir.lastIndexOf('/') + 1)
}

// [SP_HELP_02_09] The clock's Update in `dir`, on the registry's chain.
function updateClock($: EngineInterface, dir: string, change: (clock: CacheClock | undefined) => CacheClock | undefined): Promise<boolean> {
  return updateOf(stores($, dir).tags)(reg => {
    const cache = change(reg.cache)
    return cache ? { ...reg, cache } : undefined
  })
}

// [SP_HELP_02_09] The memory's time into the registry in `dir`: the end of a
// turn, an aborted one too, and after the mod's fork.
function writeClock($: EngineInterface, dir: string): Promise<boolean> {
  const at = memoryAt(clockMem, sessionOfDir(dir))
  return updateClock($, dir, c => clockAfter(c, at))
}

// [SP_HELP_02_09] The last request before a step, at its start: the memory and
// the registry's view, no read; undefined when the view is not at hand.
function clockBefore($: EngineInterface, session: string): number | null | undefined {
  const dir = storage.sessionId === session ? publishedDir(storage) : undefined
  const view = dir ? stores($, dir).tags.peek() : undefined
  return view ? lastRequest(view.value.cache, memoryAt(clockMem, session)) : undefined
}

// [SP_HELP_02_09] A step of the main conversation is over (an interrupted one
// too): the memory at once, so the turn's end writes it; then, with the
// step's usage, the check of a cold verdict, claimed at once (StartCheck).
// [SP_NEXT_02_10] A step answered without a request leaves the clock alone.
function stepDone($: EngineInterface, session: string, prev: number | null | undefined, started: number, end: StepEnd): void {
  const ended = Date.now()
  if (!stepEnded(clockMem, session, ended, end)) return
  const usage = end?.usage
  if (usage) void startCheck(clockMem, confirmIO($), { prev, started, ended, usage })?.catch(quietFailure($, 'cache clock check'))
}

// [SP_HELP_02_09] ConfirmCheck bound to the host.
function confirmIO($: EngineInterface): ConfirmIO {
  return {
    probe: () => isProbe($),
    storage: () => storageNow($),
    read: async dir => {
      const read = await stores($, dir).tags.cached()
      return read.state === 'unreadable' ? undefined : read.value.cache
    },
    // a failed usage read leaves the entry without the measure: a debug line
    messages: async () => {
      const u = await usageInfo($).catch(err => void quietFailure($, 'cache clock check: usage read')(err))
      const m = u ? measure(u) : undefined
      return m?.measure === 'messages' && m.conversation !== undefined ? m.conversation : null
    },
    update: (dir, change) => updateClock($, dir, change),
    journal: (dir, entry) => onJournal($, io => journalCache(io, entry), dir),
  }
}

// [SP_HELP_02_09] ColdVerdict in `dir` (the person's prompt, the idle
// timer): a known registry with no verdict due takes no chain (PL_AUD_CTX_P11).
async function coldVerdictAt($: EngineInterface, dir: string): Promise<boolean> {
  const at = memoryAt(clockMem, sessionOfDir(dir))
  const now = Date.now()
  const view = stores($, dir).tags.peek()
  if (view && !coldVerdict(view.value.cache, at, now)) return false
  return updateClock($, dir, c => coldVerdict(c, at, now))
}

type Stores = {
  queue: Store<Queue>
  tags: Store<TagRegistry>
  aliases: Store<AliasRegistry>
  deliveries: Store<Deliveries>
  journal: Store<Journal>
  hostattach: Store<HostAttachState>
  ledger: Store<ApplyLedger>
  hostrows: Store<HostRows>
  folds: Store<FoldLedger>
  resources: Store<ResourceRegister>
}

// [SP_CTX_01_07] The storage files of the session whose storage is `dir`,
// each on its chain. The status line follows the current session's queue only.
function stores($: EngineInterface, dir: string): Stores {
  const fs = files($)
  return {
    queue: jsonFile(fs, `${dir}/pending.json`, () => ({ ...EMPTY_QUEUE }), parseQueue, {
      lock: chainOf($, 'queue'),
      written: q => {
        // [SP_HELP_02_10] the deferred edits apart
        if (dir === publishedDir(storage)) $.ui.status(queueStatus(q.edits))
      },
    }),
    tags: jsonFile(fs, `${dir}/tags.json`, () => ({ ...EMPTY_REGISTRY }), parseRegistry, { lock: chainOf($, 'tags'), cache: fileCache }),
    aliases: jsonFile(fs, `${dir}/aliases.json`, () => ({ ...EMPTY_ALIASES, map: {} }), parseAliases, { lock: chainOf($, 'aliases'), cache: fileCache }),
    deliveries: jsonFile(fs, `${dir}/deliveries.json`, (): Deliveries => ({ items: [] }), parseDeliveries, { lock: chainOf($, 'deliveries') }),
    journal: jsonFile(fs, `${dir}/journal.json`, () => ({ ...EMPTY_JOURNAL, entries: [] }), parseJournal, { lock: chainOf($, 'journal') }),
    // [SP_CTX_01_23] read by the prompt.attachment hook through the cache
    hostattach: jsonFile(fs, `${dir}/hostattach.json`, emptyHostAttach, parseHostAttach, { lock: chainOf($, 'hostattach'), cache: fileCache }),
    // [SP_CTX_01_24] the applies' inputs (phase 32)
    ledger: jsonFile(fs, `${dir}/ledger.json`, emptyLedger, parseLedger, { lock: chainOf($, 'ledger') }),
    // [SP_CTX_01_31] the host rows' records (phase 45)
    hostrows: jsonFile(fs, `${dir}/hostrows.json`, emptyHostRows, parseHostRows, { lock: chainOf($, 'hostrows') }),
    // [SP_FOLD_01_02] the fold ledger
    folds: jsonFile(fs, `${dir}/folds.json`, emptyFolds, parseFolds, { lock: chainOf($, 'folds') }),
    // [SP_CTX_01_34] the resources the agent named; the reopen check of every call reads the cache
    resources: jsonFile(fs, `${dir}/resources.json`, emptyResources, parseResources, { lock: chainOf($, 'resources'), cache: fileCache }),
  }
}

// [SP_CTX_02_78] The register's port of one tool call: the pairs of the rows
// the call reads, the project root and the call aliases.
async function nameIOOf($: EngineInterface, dir: string, snap: Snapshot, callId: unknown, within?: Held): Promise<NameIO> {
  const { rows } = await snap.view()
  const refs = await resolver($, dir, callId)
  const root = await projectRoot($)
  let pairs: Pair[] | undefined
  return {
    renew: renewOf(stores($, dir).resources, within),
    pairs: () => (pairs ??= pairsOf(rows, root)),
    ...(root !== undefined ? { root } : {}),
    ref: ref => {
      const r = refs(ref, rows)
      return 'id' in r ? r.id : undefined
    },
    now: () => Date.now(),
  }
}

// [SP_CTX_02_81] [SP_CTX_02_83] A reload list was given in `dir`: its items
// are listed and the journal records it, in the background.
function reloadGiven($: EngineInterface, dir: string, keys: readonly string[], at: number, whole?: 'host' | 'seed'): void {
  if (!whole) void updateOf(stores($, dir).resources)(reg => withListed(reg, keys, at)).catch(quietFailure($, 'ReloadList'))
  onJournal($, io => journalReload(io, at, keys, whole), dir)
}

// [SP_CTX_02_82] Another compaction stands: the skills whose text stood
// before it wait in the register for the first prompt, then the host rows'
// records go.
async function clearHostRowsAt($: EngineInterface, dir: string): Promise<void> {
  const s = stores($, dir)
  try {
    const records = await hostRowsNow($, dir)
    await renewOf(s.resources)(reg => withWhole(reg, records, Date.now()))
  } catch (err) {
    quietFailure($, 'WholeReload')(err)
  }
  await renewOf(s.hostrows)(clearedHostRows).catch(quietFailure($, 'ClearHostRows'))
}

// [SP_CTX_02_83] The reopen check of a finished call of the main agent, in
// the background in the storage taken at the event (CONC-01).
function noteReopen($: EngineInterface, tool: string, event: unknown, id: string): void {
  const at = storageNow($)
  void (async () => {
    const dir = await at
    if (!dir) return
    const s = stores($, dir).resources
    await reopenAfterCall(
      {
        peek: () => s.peek()?.value,
        cached: () => s.cached(),
        update: updateOf(s),
        root: () => projectRoot($),
        inputOf: async call => (await snapshot($).view()).rows.flatMap(r => r.toolUses).find(u => u.tool_use_id === call)?.input,
        journal: keys => onJournal($, io => journalReopen(io, Date.now(), keys), dir),
      },
      { tool, id, event },
    )
  })().catch(quietFailure($, 'ReloadJournal'))
}

// [SP_CTX_02_60] After the commit point of an apply or a repair, in the
// background on the host rows' chain, reading the file anew (CONC-02): the
// records whose row before came back with its handle stay, by its position
// among the returned rows (the host gives the copies new uuids).
function keepHostRowsAt($: EngineInterface, dir: string, input: readonly SessionMessage[], out: readonly (string | undefined)[]): void {
  void updateOf(stores($, dir).hostrows)(h => keepHostRows(h, input, out)).catch(() => undefined)
}

// [SP_CTX_02_61] The host rows' records in `dir` on their chain; a missing,
// unreadable or failed read gives none. `within`: the chains the caller holds.
async function hostRowsNow($: EngineInterface, dir: string, within?: Held): Promise<HostRowRecord[]> {
  const h = stores($, dir).hostrows
  const read = await h.onChain(() => h.read(), within).catch((): Read<HostRows> => ({ state: 'unreadable', reason: 'read failed' }))
  return read.state === 'ok' ? read.value.rows : []
}

// [SP_FOLD_02_03] The recalls not yet returned, of the fold ledger in `dir`
// as it is now, and the questions ([SP_HELP_02_05]): none when the file is
// missing or unreadable. `within`: the chains the caller holds.
async function recallsNow($: EngineInterface, dir: string, within?: Held): Promise<readonly Returnable[]> {
  const f = stores($, dir).folds
  const read = await f
    .onChain(() => f.read(), within)
    .catch((err): Read<FoldLedger> => ({ state: 'unreadable', reason: errorText(err) }))
  // [ERR-01] without the records a summarize of a recall pair is an ordinary edit
  if (read.state === 'unreadable') $.ui.log(modText(`recalls not read: ${read.reason}`), { to: 'debug' })
  return read.state === 'unreadable' ? [] : returnables(read.value)
}

// [SP_FOLD_02_03] MarkDue on the ledger's chain once a region closed; `after`:
// how many regions are still open.
// [SP_HELP_02_07] `closed`: the names of the regions closed now; AreaClosed
// of the errands follows, one chain after the other.
async function markDueNow($: EngineInterface, dir: string, after: number, closed?: readonly string[]): Promise<void> {
  // [ERR-01] a failure only leaves the recalls not due: they return by the agent's own edit
  await renewOf(stores($, dir).folds)(ledger => {
    const next = markDue(ledger, after)
    return next === ledger ? undefined : next
  }).catch(quietFailure($, 'MarkDue'))
  if (closed) await errandsOn($, dir, { kind: 'closed', names: closed })
}

// [SP_HELP_02_07] Size: context.tokens of the plain usage (1–3 ms, no
// breakdown); undefined without a measure.
async function sizeNow($: EngineInterface): Promise<number | undefined> {
  const u = await $.session.usage().catch(() => undefined)
  return u?.context.tokens ?? undefined
}

// [SP_HELP_02_07] CheckErrands bound to the storage `dir`: the registry's
// view for the gate, the queue's mark of an `apply` errand, the registry's
// change on its chain, the background question of an `ask` errand.
function checkIO($: EngineInterface, dir: string): CheckIO {
  const s = stores($, dir)
  return {
    peek: () => s.tags.peek(),
    readTags: () => s.tags.read(),
    markApply: () => markApply(updateOf(s.queue)),
    updateTags: async change => void (await updateOf(s.tags)(change)),
    ask: errand => askErrand($, dir, errand),
    now: () => Date.now(),
    debug: text => $.ui.log(modText(text), { to: 'debug' }),
  }
}

// [SP_HELP_02_07] CheckErrands on an event in `dir`; never rejects.
function errandsOn($: EngineInterface, dir: string, ev: ErrandEvent): Promise<unknown> {
  return checkErrands(checkIO($, dir), ev).catch(quietFailure($, 'CheckErrands'))
}

// [SP_HELP_02_07] TurnEnd and BigOutput read Size only when an open `size`
// errand may fire (the registry's view; unknown: read it). `extra`: the
// marked output's chars.
async function sizeErrands($: EngineInterface, dir: string, kind: 'turn' | 'output', extra = 0): Promise<unknown> {
  const view = stores($, dir).tags.peek()
  if (!wantsSize(view) && kind === 'output') return
  const size = wantsSize(view) ? await sizeNow($) : undefined
  if (kind === 'output') {
    if (size === undefined) return
    const ratio = view?.value.charsPerToken
    return errandsOn($, dir, { kind: 'output', size: outputSize(size, extra, ratio) })
  }
  return errandsOn($, dir, { kind: 'turn', ...(size !== undefined ? { size } : {}) })
}

// [SP_HELP_02_07] The question of a fired `ask` errand, outside every chain
// and every hook's wait; its end on the registry's chain (FinishAsk). The
// errand's line is ~120 chars: the question's text keeps that much room.
function askErrand($: EngineInterface, dir: string, errand: Errand): void {
  if (errand.action.kind !== 'ask') return
  const act = errand.action
  void (async () => {
    const cwd = await projectRoot($).catch(() => undefined)
    const at: { dir?: string } = { dir }
    const r = recallIO($, snapshot($), cwd, at)
    const io = {
      passedOver: r.passedOver,
      readArchive: r.readArchive,
      readLedger: () => stores($, dir).folds.read(),
      helper: { complete: (req: CompleteRequest) => completeOn($, req) },
      journal: (entry: AskEntry) => onJournal($, j => journalAsk(j, entry), dir),
      now: () => Date.now(),
      ...(cwd ? { cwd } : {}),
    }
    const text = await errandAsk(io, { id: errand.id, folds: act.folds, question: act.question }, errandRoom(errand)).catch(err => `the helper call failed: ${errorText(err)}`)
    await updateOf(stores($, dir).tags)(reg => finishAsk(reg, errand.id, text))
  })().catch(quietFailure($, 'errand question'))
}

// [SP_HELP_02_08] DeliveryBlock of the current session's storage: claimed on
// the registry's chain (a known registry with nothing to deliver takes no
// chain), put back there in the folder the claim took.
function blockPort($: EngineInterface, given?: string): BlockPort {
  let dir = given
  return {
    claim: async (wakeFirst = false) => {
      dir ??= await storageDir($).catch(() => undefined)
      if (!dir) return undefined
      const tags = stores($, dir).tags
      if (!deliveryPending(tags.peek())) return undefined
      const io = tagIO($, dir)
      const debug = (text: string) => $.ui.log(modText(text), { to: 'debug' })
      // [ERR-01] a failure delivers nothing and leaves a debug line; the next moment tries again
      return tags
        .onChain(() => claimDelivery({ readTags: io.readTags, writeTags: io.writeTags, now: () => Date.now(), debug }, wakeFirst))
        .catch(err => (debug(`delivery not claimed: ${errorText(err)}`), undefined))
    },
    restore: async claimed => {
      if (!dir) return
      await updateOf(stores($, dir).tags)(reg => restoreBlock(reg, claimed)).catch(quietFailure($, 'delivery put back'))
    },
  }
}

// [SP_HELP_02_06] The errand operations bound to the host: the storage taken
// once per call ([CONC-01]).
function errandIO($: EngineInterface): ErrandIO {
  let dir: string | undefined
  const tags = () => stores($, need(dir)).tags
  return {
    passedOver: () => isPassed(caps),
    storageDown: async () => {
      const st = await ensureStorage($)
      if ('reason' in st) return st.reason
      dir = st.dir
      return undefined
    },
    storageRefusal,
    readLedger: () => stores($, need(dir)).folds.read(),
    size: () => sizeNow($),
    readTags: () => tags().read(),
    writeTags: reg => tags().write(reg),
    onRegistry: work => tags().onChain(work),
  }
}

// [SP_FOLD_02_02] Recall bound to the host: the ledger's read-modify-write on
// its chain, the archive read through a process ($.fs.read is capped).
// `at`: where the folder the call took is kept ([CONC-01]: once per call),
// for a caller that binds more ports to it.
function recallIO($: EngineInterface, snap: Snapshot, cwd: string | undefined, at: { dir?: string } = {}): RecallIO {
  return {
    passedOver: () => isPassed(caps),
    storageDown: async () => {
      const st = await ensureStorage($)
      if ('reason' in st) return st.reason
      at.dir = st.dir
      return undefined
    },
    storageRefusal,
    rows: snap.rows,
    region: async () => {
      const tags = await stores($, need(at.dir)).tags.read().catch((err): Read<TagRegistry> => ({ state: 'unreadable', reason: errorText(err) }))
      // [ERR-01] the recall then counts as made outside any stage
      if (tags.state === 'unreadable') $.ui.log(modText(`recall: tag registry not read: ${tags.reason}`), { to: 'debug' })
      return recallScope(tags)
    },
    readArchive: async path => {
      const ran = await $.process.run(['cat', '--', path]).catch(() => undefined)
      return ran && ran.exitCode === 0 ? ran.stdout : undefined
    },
    onLedger: work => ledgerWork(stores($, need(at.dir)).folds)(work),
    live: () => recallLive,
    note: id => void recallLive.add(id),
    ...(cwd ? { cwd } : {}),
  }
}

// [SP_HELP_02_01] One completion of the helper's model, outside the
// conversation. Never rejects: a refusal of the host is `failed` with its
// text; `timeoutMs` elapsed is `timeout`, any other cut `aborted`.
// `signal`: the calling hook's; an interrupt cuts the call, which resolves `aborted`.
async function completeOn($: EngineInterface, req: CompleteRequest, signal?: AbortSignal): Promise<CompleteResult> {
  const started = Date.now()
  try {
    const r = await $.model.complete({ model: req.model, system: req.system, prompt: req.prompt.map(text => ({ text })), maxTokens: req.maxTokens, timeoutMs: req.timeoutMs }, signal ? { signal } : undefined)
    const u = r.usage
    const tin = u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens
    if (r.isAnswered) return { text: r.text, in: tin, out: u.output_tokens }
    return { failed: failureReason(r, Date.now() - started, req.timeoutMs), in: tin, out: u.output_tokens }
  } catch (err) {
    return { failed: errorText(err), in: 0, out: 0 }
  }
}

// [SP_HELP_02_03] Ask bound to the host: Recall's ports, the ledger read
// once outside every chain, the helper's model and the journal's entry in
// the background.
function askIO($: EngineInterface, snap: Snapshot, cwd: string | undefined, signal: AbortSignal): AskIO {
  const at: { dir?: string } = {}
  return {
    ...recallIO($, snap, cwd, at),
    readLedger: () => stores($, need(at.dir)).folds.read(),
    helper: { complete: req => completeOn($, req, signal) },
    journal: entry => onJournal($, io => journalAsk(io, entry), need(at.dir)),
    now: () => Date.now(),
    aborted: () => signal.aborted,
    debug: text => $.ui.log(text, { to: 'debug' }),
  }
}

// [SP_CTX_02_45] The ledger and the journal of effect in `dir`, read without
// their chains (a reader only); a failed read counts as unreadable.
async function pulledAt($: EngineInterface, dir: string): Promise<Pulled> {
  const s = stores($, dir)
  const ledger = await s.ledger.read().catch((err): Read<ApplyLedger> => ({ state: 'unreadable', reason: String(err) }))
  const journal = await s.journal.read().catch((err): Read<Journal> => ({ state: 'unreadable', reason: String(err) }))
  return pulledOf(ledger, journal)
}

// [SP_CTX_02_44] RecordInputs on the ledger's chain in `dir`, in the
// background; an unreadable ledger goes aside and a new one starts.
function recordInputsAt($: EngineInterface, dir: string, messages: readonly SessionMessage[], id: number): void {
  void stores($, dir)
    .ledger.update(read => recordInputs(read.value, messages, id), { onUnreadable: 'quarantine' })
    .catch(() => undefined)
}

// [SP_CTX_02_46] NeedsRepair bound to the host: the current session's
// storage, its boundary trusted by this host process or this instance.
function needsIO($: EngineInterface): NeedsIO {
  return {
    sessionId: () => $.session.id(),
    storage: () => storageDir($),
    pulled: dir => pulledAt($, dir),
    trusted: async dir => {
      const raw = await readBoundaryText($, dir)
      const b = raw === undefined ? undefined : parseBoundary(raw)
      return !!b && isTrustedBoundary(b, raw!, await hostIdOf($), ownBoundary.own)
    },
    rows: () => $.session.messages(),
  }
}

// [SP_CTX_02_46] ScheduleRepair and RunRepair bound to the host. The timer
// comes from session.start or turn.complete only.
function repairIO($: EngineInterface): RepairIO {
  return {
    sessionId: () => $.session.id(),
    after: (ms, fn) => void $.clock.after(ms, fn),
    needs: () => needsRepair(needsIO($), repairMem),
    // one attempt; a refusal rejects with the host's text
    command: () => ownCompact($, REPAIR_MARKER),
    status: text => $.ui.status(text),
    log: text => $.ui.log(text),
    debug: text => $.ui.log(text, { to: 'debug' }),
    passed: () => passedNow($, true),
  }
}

// [SP_CTX_02_39] [SP_CTX_02_40] A file a section of an instructions
// attachment names; undefined when missing or unreadable.
async function readFileText($: EngineInterface, path: string): Promise<string | undefined> {
  try {
    return (await $.fs.exists(path)) ? await $.fs.read(path) : undefined
  } catch {
    return undefined
  }
}

// [SP_CTX_02_40] VerifyPredictions bound to the host, in the storage the
// turn ended in; never awaited.
function verifyAttachments($: EngineInterface, at: Promise<string | undefined>): void {
  if (!attachMem.verify) return
  void (async () => {
    const dir = await at
    if (!dir) return
    await verifyPredictions(attachMem, {
      update: change => updateOf(stores($, dir).hostattach)(change),
      invalidate: () => $.ui.invalidate('prompt.attachment'),
    })
  })().catch(() => undefined)
}

// [SP_CTX_02_39] The prompt.attachment hook bound to the host: the decisions
// of the current session's storage, through the cache.
function attachIO($: EngineInterface): AttachIO {
  return {
    decisions: async () => {
      const dir = await storageDir($)
      return dir ? stores($, dir).hostattach.cached() : undefined
    },
    readFile: path => readFileText($, path),
    now: () => Date.now(),
  }
}

// [SP_CTX_01_14] HOST_ENV: the token of the host process, set once when the
// process has none (the validator takes the name only as a literal), and the
// pid of `claude` as the parent of the command's shell.
async function readHostIdOnce($: EngineInterface): Promise<string | undefined> {
  let token = await $.env.get('CONTEXT_EDITOR_HOST')
  if (!token) {
    token = newHostToken()
    await $.env.set('CONTEXT_EDITOR_HOST', token)
  }
  const ran = await $.process.run(['sh', '-c', 'echo $PPID'])
  return ran.exitCode === 0 ? parseHostId(token, ran.stdout) : undefined
}

// [SP_CTX_02_07] The request size before an apply: the plain usage, bounded,
// since a compaction handler never waits long.
const USAGE_WAIT_MS = 500

async function requestTokens($: EngineInterface): Promise<number | undefined> {
  return Promise.race([$.session.usage().then(u => u.context.tokens), $.clock.sleep(USAGE_WAIT_MS).then(() => undefined)])
}

// [SP_CTX_01_14] The read of this module instance, started on first use;
// a reader waits at most HOST_ID_WAIT_MS from the read's start, while the read
// goes on and a later reader gets its identity ([SP_CTX_DEC_24]).
function hostIdOf($: EngineInterface): Promise<string | undefined> {
  return startHostId(
    hostId,
    () => readHostIdOnce($),
    () => $.clock.sleep(HOST_ID_WAIT_MS),
  )
}

async function readBoundaryText($: EngineInterface, dir: string): Promise<string | undefined> {
  const fs = files($)
  if (!(await fs.exists(`${dir}/boundary.json`))) return undefined
  return fs.read(`${dir}/boundary.json`).catch(() => undefined)
}

// [SP_CTX_02_18] The rows of the current conversation, the transcript from
// the last compaction's head on, and a key that changes with that start.
function view($: EngineInterface): Promise<View> {
  return readView({
    hostId: () => hostIdOf($),
    messages: () => $.session.messages(),
    storage: async () => {
      const st = await ensureStorage($)
      return { sessionId: st.sessionId, dir: dirOf(st) }
    },
    readBoundary: dir => readBoundaryText($, dir),
    own: () => ownBoundary.own,
  })
}

// [SP_CTX_02_18] [PL_AUD_CTX_P11] The reads of the conversation of one event
// or tool call: CurrentRows with Key() and the API form, each once.
function snapshot($: EngineInterface): Snapshot {
  return snapshotOf({ view: () => view($), api: () => apiMessages($) })
}

// [SP_CTX_02_18] IndexRefusal on the call's snapshot: indexes from a listing
// taken before the start moved name other rows, and without one there are none.
async function indexErrorOf(snap: Snapshot): Promise<string | undefined> {
  return indexRefusal(listed.key, await snap.key())
}

// [SP_CTX_02_18] RecordBoundary's write into the storage `dir`; once written
// it is the own boundary, when `dir` is the current session's.
async function writeBoundaryAt($: EngineInterface, dir: string, b: Boundary): Promise<void> {
  const write = (text: string) => files($).write(`${dir}/boundary.json`, text)
  if (dir === publishedDir(storage)) await recordBoundary(ownBoundary, write, b)
  else await write(JSON.stringify(b))
}

// [SP_CTX_02_17] Resolves refs for the context_* call `callId`: aliases
// against the registry as it is now (none without storage or from an
// unreadable registry), "last" on the rows the caller reads.
async function resolver($: EngineInterface, dir: string | undefined, callId: unknown): Promise<RefResolver> {
  const id = typeof callId === 'string' && callId ? callId : undefined
  return refResolver(dir ? await stores($, dir).aliases.cached() : { state: 'missing', value: { ...EMPTY_ALIASES, map: {} } }, id)
}

// [SP_CTX_02_31] Each change on the journal's own chain, in the background,
// in the storage `at`: the folder of the session the event came in, taken
// when it came, not when the chain's turn comes.
function onJournal($: EngineInterface, work: (io: JournalIO, dir: string) => Promise<void>, at: string | Promise<string | undefined>): void {
  void chainOf($, 'journal')(async () => {
    const dir = await at
    if (dir) await work(stores($, dir).journal, dir)
  }).catch(() => undefined)
}

// [SP_CTX_02_49] The ports of ShapeSubagentResult: the archive folder only in
// the project, else the result is not cut.
function shapeIO($: EngineInterface): ShapeIO {
  return {
    storage: async () => {
      const dir = await storageNow($)
      return dir ? archiveRoot($, dir) : undefined
    },
    write: (path, text) => writeText($, path, text),
  }
}

// [SP_CTX_DEC_45] The session's project root: `$.session.root()`, which a shell
// `cd` does not move (in a subagent's events either), unlike the session's cwd;
// none on failure, with an ERR-01 trace (a host without `root()` throws before
// any promise). Every folder the mod takes from the session comes from here.
async function projectRoot($: EngineInterface): Promise<string | undefined> {
  try {
    return await $.session.root()
  } catch (err) {
    quietFailure($, 'project root')(err)
    return undefined
  }
}

// [SP_CTX_01_07] [C_CTX_DEC_28] ArchiveRoot: the archives of storage `dir`
// go to the session's project root, where the host lets Read in without
// asking, under a folder that git-ignores itself; none without a root or when
// the folder cannot be made. [SP_CTX_02_50] The storage remembers each such
// folder (one per project root) in `archives.txt`, so a sweep finds them from another session.
async function archiveRoot($: EngineInterface, dir: string): Promise<string | undefined> {
  const project = await projectRoot($)
  if (!project) return undefined
  const root = `${project}/.claude/context-editor`
  const folder = `${root}/${dir.slice(dir.lastIndexOf('/') + 1)}`
  // a session whose project root is $HOME: the archive folder would be the storage itself
  if (folder === dir) return undefined
  const ran = await $.process
    .run([
      'sh',
      '-c',
      'umask 077 && mkdir -p "$2" && { [ -e "$1/.gitignore" ] || printf \'*\\n\' > "$1/.gitignore"; } && { grep -qxF -- "$2" "$3/archives.txt" 2>/dev/null || printf \'%s\\n\' "$2" >> "$3/archives.txt"; }',
      'sh',
      root,
      folder,
      dir,
    ])
    .catch(() => ({ exitCode: -1 }))
  return ran.exitCode === 0 ? folder : undefined
}

// [SP_CTX_01_07] The archive folder of the main conversation: the storage when
// the project has none.
async function archivesOf($: EngineInterface, dir: string): Promise<string> {
  return (await archiveRoot($, dir)) ?? dir
}

// [SP_CTX_01_07] The folder of the current session, asked for now; a failure gives none.
function storageNow($: EngineInterface): Promise<string | undefined> {
  return storageDir($).catch(() => undefined)
}

// [SP_CTX_02_02] [SP_CTX_02_11] [SP_CTX_02_58] The deliveries not yet rows,
// for the refusals over the person's words: none when the file is missing or
// unreadable (the rows still count). `within`: the
// chains the caller holds.
async function deliveredNow($: EngineInterface, dir: string, within?: Held): Promise<readonly QueuedDelivery[]> {
  const d = stores($, dir).deliveries
  const read = await d.onChain(() => d.read(), within).catch((): Read<Deliveries> => ({ state: 'unreadable', reason: 'read failed' }))
  return read.state === 'ok' ? read.value.items : []
}

// [SP_CTX_02_28] The journal's part of the telemetry; a failed read says why.
async function journalNow($: EngineInterface, dir: string | undefined): Promise<JournalSummary | undefined> {
  if (!dir) return undefined
  return journalSummary(await stores($, dir).journal.read().catch((err): Read<Journal> => ({ state: 'unreadable', reason: String(err) })))
}

// [SP_CTX_02_15] PrepareStorage bound to the host. No ready file: the module
// that runs the compaction command also handles it ([C_CTX_DEC_09]).
// `inCompaction`: called from a compaction handler, which never waits for hostId.
function prepareIO($: EngineInterface, inCompaction: boolean): PrepareIO {
  return {
    urgent: inCompaction,
    sessionId: () => $.session.id(),
    home: () => {
      // [SP_CTX_01_14] started here or in session.start, whichever comes first; not
      // awaited. A compaction handler starts only the first read, never a retry.
      if (inCompaction) kickHostId(hostId, () => readHostIdOnce($), () => $.clock.sleep(HOST_ID_WAIT_MS))
      else void hostIdOf($)
      return $.env.get('HOME')
    },
    mkdir: (dir, base) => $.process.run(['sh', '-c', 'umask 077 && mkdir -p "$1" && chmod 700 "$2" "$1"', 'sh', dir, base]),
    restore: (base, id) => restoreSession(cleanupIO($), base, id),
    // [SP_CTX_02_18] a switch in this process (/clear, /resume): the new
    // session's boundary this process wrote no longer names the rows read here
    after: (prev, now, dir, hurried) =>
      afterPrepare({
        prev,
        now,
        inCompaction,
        hurried,
        wait: () => hostIdOf($),
        peek: () => peekHostId(hostId),
        read: () => readBoundaryText($, dir),
        write: text => files($).write(`${dir}/boundary.json`, text),
        remove: () => removeFile($, `${dir}/boundary.json`),
        toast: text => $.ui.toast(text),
      }),
    published: () => {
      ownBoundary.own = undefined
      listed.key = undefined
      // [SP_CTX_01_07] no cached read crosses into another session
      dropFileCache(fileCache)
      // [SP_CTX_02_39] another conversation (a real switch, not a first or
      // repeated publication of the same session): its attachments are asked anew
      // [SP_CTX_02_46] and its repair waits for the turn end
      if (attachSession.id !== undefined && attachSession.id !== storage.sessionId) {
        resetPass(attachMem)
        if (storage.sessionId !== undefined) repairSwitched(repairMem, storage.sessionId)
      }
      attachSession.id = storage.sessionId
    },
    status: text => $.ui.status(text),
  }
}

// [SP_CTX_02_15] A preparation for the session current now, even when it has
// its storage already (the session start).
async function prepareStorage($: EngineInterface): Promise<SessionStorage> {
  return prepareFor(storage, prepareIO($, false), await $.session.id())
}

async function removeFile($: EngineInterface, path: string): Promise<void> {
  const ran = await $.process.run(['rm', '-f', '--', path])
  if (ran.exitCode !== 0) throw new Error(ran.stderr.trim() || `rm: exit ${ran.exitCode}`)
}

// A command run owner-only (umask 077): whether it exited 0; a failure to run is false.
function shellOk($: EngineInterface, argv: readonly string[], cwd?: string): Promise<boolean> {
  return $.process
    .run(['sh', '-c', 'umask 077 && exec "$@"', 'sh', ...argv], { timeoutMs: 120_000, ...(cwd ? { cwd } : {}) })
    .then(r => r.exitCode === 0, () => false)
}

// [SP_CTX_02_50] [SP_ENV_02_02] The lock folders of the sweep and of the
// environment's refresh: every call resolves, a failure is undefined or false.
function lockIO($: EngineInterface): LockIO {
  const ok = (argv: readonly string[]) => shellOk($, argv)
  return {
    lock: path => ok(['mkdir', '--', path]),
    mtime: path => $.fs.stat(path).then(st => st.mtimeMs, () => undefined),
    remove: path => ok(['rm', '-rf', '--', path]),
    // never over an existing `to`: mv would replace a file or move into a folder
    rename: (from, to) => ok(['sh', '-c', '[ ! -e "$2" ] && mv -- "$1" "$2"', 'sh', from, to]),
  }
}

// [SP_CTX_02_50] [SP_CTX_02_51] [SP_CTX_02_52] The sweep's ports: every call
// resolves, a failure is undefined or false; commands run owner-only (umask 077).
function cleanupIO($: EngineInterface): CleanupIO {
  const ok = (argv: readonly string[], cwd?: string) => shellOk($, argv, cwd)
  const runs = async (cmds: { argv: string[]; cwd?: string }[]) => {
    if (!cmds.length) return false
    for (const c of cmds) if (!(await ok(c.argv, c.cwd))) return false
    return true
  }
  return {
    ...lockIO($),
    now: () => Date.now(),
    list: dir => $.fs.list(dir).then(
      es => es.map(e => ({ name: e.name, kind: e.kind })),
      () => undefined,
    ),
    exists: path => $.fs.exists(path).catch(() => false),
    lines: path =>
      $.fs.read(path).then(
        t => t.split('\n').map(l => l.trim()).filter(Boolean),
        () => [],
      ),
    write: (path, text) => writeText($, path, text),
    packer: () =>
      (packer ??= (async () => {
        const probe = (argv: string[]) => $.process.run(argv).catch(() => undefined)
        const [zip, unzip, tar] = await Promise.all([probe(['zip', '-v']), probe(['unzip', '-v']), probe(['tar', '--version'])])
        return choosePacker(zip?.exitCode === 0, unzip?.exitCode === 0, tar?.exitCode === 0 ? tar.stdout : undefined)
      })()),
    pack: (p, folder, zip) => runs(packCommands(p, folder, zip)),
    unpack: async (p, zip, folder, keep) => (await ok(['mkdir', '-p', '--', folder])) && runs(unpackCommands(p, zip, folder, keep)),
  }
}

// [SP_CTX_02_50] One sweep from the deferred action of a session start; its
// one line goes to the debug log.
async function runSweep($: EngineInterface): Promise<void> {
  const home = await $.env.get('HOME')
  if (!home?.startsWith('/')) return
  const base = home.replace(/\/+$/, '')
  const config = (await $.env.get('CLAUDE_CONFIG_DIR'))?.replace(/\/+$/, '') || `${base}/.claude`
  const out = await sweepSessions(cleanupIO($), { home: base, config, current: await $.session.id() })
  $.ui.log(modText('skipped' in out ? `old sessions not swept: ${out.skipped}` : `old sessions: ${out.removed} removed, ${out.packed} packed`), { to: 'debug' })
}

// [SP_ENV_01_06] The environment's memory of this module instance: the
// sessions checked, the refresh it runs, the tools `tool.describe` described.
const envMem = envMemory()

// [SP_ENV_01_01] The home folder as the host's environment gives it, or null.
async function homeOf($: EngineInterface): Promise<string | null> {
  const home = await $.env.get('HOME').catch(err => {
    quietFailure($, 'environment home')(err)
    return undefined
  })
  return home || null
}

// [SP_ENV_02_04] One process of the machine: undefined when it could not
// start or outlived `timeoutMs` (the host rejects then).
function runOn($: EngineInterface): MachinePort['run'] {
  return (argv, timeoutMs) =>
    $.process.run([...argv], { timeoutMs }).then(
      r => ({ exitCode: r.exitCode, stdout: r.stdout, stderr: r.stderr }),
      () => undefined,
    )
}

// [SP_ENV_02_03] An engine state list's value; the key is spelled out for the validator.
async function engineValue($: EngineInterface, key: 'servers' | 'plugins'): Promise<unknown> {
  const read = key === 'servers' ? await $.state.get({ plugin: 'engine', key: 'servers' }) : await $.state.get({ plugin: 'engine', key: 'plugins' })
  return read.value
}

// [SP_ENV_02_03] CollectSession's port over the host's lists.
function sessionPort($: EngineInterface, home: string | null): SessionPort {
  return {
    version: () => hostVersion($),
    tools: async () =>
      (await $.tool.list()).map(t => ({
        name: t.name,
        description: t.description,
        mcp: t.mcp,
        ...(t.registeredBy ? { registeredBy: { plugin: t.registeredBy.plugin } } : {}),
      })),
    commands: async () =>
      (await $.command.list()).map(c => ({ name: c.name, description: c.description, source: c.source, ...(c.plugin ? { plugin: c.plugin } : {}) })),
    engine: key => engineValue($, key),
    described: envMem.described,
    home,
    diskFree: root => diskFreeOf(runOn($), root),
    now: () => Date.now(),
  }
}

// [SP_ENV_02_04] CollectMachine's port: the three variables it reads are
// taken first (literal names for the validator); files through `cat`, which
// reads /proc as it is.
async function machinePort($: EngineInterface): Promise<MachinePort> {
  const get = (p: Promise<string | undefined>) => p.catch(() => undefined)
  const [display, wayland, shell] = await Promise.all([get($.env.get('DISPLAY')), get($.env.get('WAYLAND_DISPLAY')), get($.env.get('SHELL'))])
  const vars = { DISPLAY: display, WAYLAND_DISPLAY: wayland, SHELL: shell }
  const run = runOn($)
  return {
    run,
    read: async path => {
      const r = await run(['cat', '--', path], 5_000)
      return r && r.exitCode === 0 ? r.stdout : null
    },
    env: name => vars[name] || undefined,
    version: () => hostVersion($),
    now: () => Date.now(),
  }
}

// [SP_ENV_02_05] [SP_ENV_02_06] The environment's ports for one operation:
// the root and the home folder taken once (rules CONC-01, STRUCT-03);
// undefined without a project root.
async function envIO($: EngineInterface): Promise<EnvIO | undefined> {
  const [root, home] = await Promise.all([projectRoot($), homeOf($)])
  if (!root) return undefined
  const ok = (argv: readonly string[]) => shellOk($, argv)
  return {
    dir: envDir(home),
    root,
    files: {
      read: async path => ((await $.fs.exists(path)) ? $.fs.read(path) : null),
      write: (path, text) => writeText($, path, text),
      move: (from, to) => ok(['mv', '-f', '--', from, to]),
      mkdir: path => ok(['mkdir', '-p', '--', path]),
    },
    lock: lockIO($),
    collectSession: (r, previous) => collectSession(sessionPort($, home), r, previous),
    collectMachine: async () => collectMachine(await machinePort($)),
    advice: { complete: req => completeOn($, req) },
    hostVersion: () => hostVersion($),
    log: line => $.ui.log(line),
    debug: line => $.ui.log(modText(line), { to: 'debug' }),
    now: () => Date.now(),
  }
}

// [SP_ENV_02_05] EnvCheck from the end of a completed main turn, in the background.
async function envAtTurnEnd($: EngineInterface): Promise<void> {
  const [io, session] = await Promise.all([envIO($), $.session.id()])
  if (io) await envCheck(io, envMem, session, false)
}

// [SP_ENV_02_10] The pointer the intro carries; none on a failure (ERR-01 trace).
async function envPointerOf($: EngineInterface): Promise<string | null> {
  try {
    const io = await envIO($)
    return io ? await pointerFor(io) : null
  } catch (err) {
    quietFailure($, 'environment pointer')(err)
    return null
  }
}

// [SP_CTX_01_07] /clear or /resume in the same process change the session
// without a session start: the storage follows the current session. The
// folder or why there is none, and the session they belong to.
function ensureStorage($: EngineInterface, inCompaction = false): Promise<SessionStorage> {
  return ensureIn(storage, prepareIO($, inCompaction))
}

// [SP_CTX_02_27] [SP_CTX_DEC_36] GuideText of the mod's skill file, or none.
async function skillGuide($: EngineInterface): Promise<string | undefined> {
  if (guide === undefined) guide = await $.fs.read(`${$.plugin.root}/skills/${SKILL}/SKILL.md`).then(guideText, () => undefined)
  return guide
}

// The folder of the current session's storage, or undefined.
async function storageDir($: EngineInterface, inCompaction = false): Promise<string | undefined> {
  return dirOf(await ensureStorage($, inCompaction))
}

// Writes an owner-only text file through the host shell, its folder made: no
// size limit of $.fs.write.
async function writeText($: EngineInterface, path: string, text: string): Promise<boolean> {
  const ran = await $.process
    .run(['sh', '-c', 'umask 077 && mkdir -p "$(dirname "$1")" && cat > "$1"', 'sh', path], { stdin: text })
    .catch(() => ({ exitCode: -1 }))
  return ran.exitCode === 0
}

// Writes one media file from base64, inside the owner-only storage.
async function writeMedia($: EngineInterface, path: string, data: string): Promise<boolean> {
  const ran = await $.process
    .run(['sh', '-c', 'umask 077 && mkdir -p "$(dirname "$1")" && base64 -d > "$1"', 'sh', path], { stdin: data })
    .catch(() => ({ exitCode: -1 }))
  return ran.exitCode === 0
}

async function apiMessages($: EngineInterface): Promise<readonly unknown[]> {
  return (await $.session.messages({ as: 'api' })) as unknown as readonly unknown[]
}

// The folder a port without storage never reaches: its caller refuses first.
function need(dir: string | undefined): string {
  if (!dir) throw new Error(storageRefusal('no folder for this step'))
  return dir
}

// The read state of a port whose storage is unavailable.
function unavailable<T>(st: StorageState): Read<T> {
  return { state: 'unreadable', reason: storageRefusal('reason' in st ? st.reason : 'no folder') }
}

function queueIO($: EngineInterface, dir: string): QueueIO {
  const q = stores($, dir).queue
  return { readQueue: q.read, writeQueue: q.write, quarantine: q.quarantine, queuePath: q.path }
}

// [SP_CTX_02_16] `dir` undefined: no storage, MarkAlias marks nothing.
function aliasIO($: EngineInterface, dir: string | undefined): AliasIO {
  return {
    ready: async () => dir !== undefined,
    readAliases: () => stores($, need(dir)).aliases.read(),
    writeAliases: reg => stores($, need(dir)).aliases.write(reg),
  }
}

// [SP_CTX_02_06] Flush bound to the host. Its timer comes from the
// turn.complete hook that calls `flushAfterTurn`. Each step takes the storage
// of the session current when it runs.
function flushIO($: EngineInterface): FlushIO {
  let tagsDir: string | undefined
  return {
    readQueue: async () => {
      const st = await ensureStorage($)
      return 'dir' in st ? stores($, st.dir).queue.read() : unavailable(st)
    },
    // [SP_HELP_02_10] the published session's clock: the registry's view and the memory
    // (no view of the registry yet: this instance's memory, the latest request it saw)
    lastRequestAt: () => {
      const session = storage.sessionId
      if (session === undefined) return undefined
      const both = clockBefore($, session)
      return both !== undefined ? both : memoryAt(clockMem, session)
    },
    updateQueue: async change => {
      const dir = await storageDir($)
      return dir ? updateOf(stores($, dir).queue)(change) : false
    },
    readTags: async () => {
      const st = await ensureStorage($)
      tagsDir = 'dir' in st ? st.dir : undefined
      return 'dir' in st ? stores($, st.dir).tags.read() : unavailable(st)
    },
    // [SP_CTX_DEC_37] AdviseWaiting on the registry's chain, in the folder the
    // advice was read from: a /clear or /resume meanwhile leaves the new
    // session's block marked
    advised: async () => {
      if (tagsDir) await changeOf(stores($, tagsDir).tags)(adviseWaiting)
    },
    // one attempt; a refusal rejects with the host's text
    compact: args => ownCompact($, args),
    compactPassed: wait => passedNow($, wait),
    // [SP_CTX_02_72] RenameAtTurnEnd in the storage taken once per step
    title: {
      due: async () => {
        try {
          const dir = await storageDir($)
          if (!dir) return false
          const read = await stores($, dir).tags.read()
          return read.state === 'ok' && titleDue(read.value.title)
        } catch (err) {
          quietFailure($, 'title due')(err)
          return false
        }
      },
      rename: async () => {
        const dir = await storageDir($)
        return dir ? runRename(renameIO($, dir)) : undefined
      },
    },
    // [SP_CTX_02_34] CalibrateBeforeApply in the storage taken once, the
    // registry's view from the cache, its change on the registry's chain
    calibrate: async () => {
      const dir = await storageDir($)
      if (!dir) return
      const s = stores($, dir)
      await calibrateBeforeApply({ usage: () => usageInfo($), api: () => apiMessages($), readTags: s.tags.cached, updateTags: updateOf(s.tags) })
    },
    sleep: ms => $.clock.sleep(ms),
    // a timer the host refuses at once throws here, to the planner
    after: (ms, fn) => void $.clock.after(ms, fn),
    // A refused prompt resolves with `drop`; Flush treats it as a failure.
    // [SP_HELP_02_08] the block at the end of the text; a refused prompt puts it back
    submit: text => submitWithBlock(blockPort($), t => enteredOrThrow($.prompt.submit({ text: t })), text),
    removeDelivered: delivered => removeDelivered($, delivered),
    status: text => $.ui.status(text),
    toast: text => $.ui.toast(text),
    // [SP_CTX_02_43] a line in the chat for the person; the model never sees it
    log: text => $.ui.log(text),
    appliedLine: id => (applies.line?.id === id ? applies.line.text : undefined),
    // [SP_CTX_02_77] the rows and the deliveries of the storage taken once
    lastMessage: () => lastMessageOf($),
    debug: text => $.ui.log(modText(text), { to: 'debug' }),
    now: () => Date.now(),
    sessionId: () => $.session.id(),
    turns,
    // [SP_HELP_02_08] the end of a Flush that sent no prompt
    wake: turns0 => wakeCheck(wakeIO($), wakeMem, turns0),
  }
}

// [SP_CTX_02_77] LastPersonMessage over the conversation as it is now and the
// deliveries of the current session's storage; without a storage, the rows alone.
async function lastMessageOf($: EngineInterface): Promise<string | undefined> {
  const dir = await storageDir($)
  const { rows } = await snapshot($).view()
  const read = dir ? await stores($, dir).deliveries.read() : undefined
  return lastPersonMessage(rows, read && read.state !== 'unreadable' ? read.value.items : [])
}

// [SP_HELP_02_08] WakeCheck bound to the host: the module's memory for its
// conditions, the storage taken once, DeliveryBlock in that folder, the
// wake prompt through $.prompt.submit (from the turn.complete chain: the
// turn's end, Flush, the idle timer, the recheck timer).
function wakeIO($: EngineInterface): WakeIO {
  const f = flushIO($)
  return {
    turns,
    sessionId: () => $.session.id(),
    flushPlanned: () => isPlanned(flushState, Date.now()),
    compacting: () => ownCompaction(idleMem, repairMem.state, handoff),
    lastRequestAt: f.lastRequestAt!,
    peek: () => {
      const dir = publishedDir(storage)
      return dir ? stores($, dir).tags.peek() : undefined
    },
    storage: () => storageDir($),
    readQueue: dir => stores($, dir).queue.read(),
    readTags: dir => stores($, dir).tags.read(),
    block: dir => blockPort($, dir),
    submit: text => enteredOrThrow($.prompt.submit({ text })),
    removeDelivered: (dir, report) => updateOf(stores($, dir).queue)(q => withoutReport(q, report)),
    advised: dir => changeOf(stores($, dir).tags)(adviseWaiting),
    status: text => $.ui.status(text),
    after: (ms, fn) => $.clock.after(ms, fn),
    now: () => Date.now(),
    debug: text => $.ui.log(modText(text), { to: 'debug' }),
  }
}

// [SP_HELP_02_11] IdleRun bound to the host: Flush's queue, command,
// calibration and person's line; its timer comes from the turn.complete
// chain (AfterTurn) and, re-armed, from its own timer.
function idleIO($: EngineInterface): IdleIO {
  const { readQueue: _r, updateQueue: _u, ...f } = flushIO($)
  return {
    ...f,
    lastRequestAt: f.lastRequestAt!,
    // [SP_CTX_02_77] the memory Flush's later read takes
    remember: () => readLastMessage(f, flushState),
    storage: () => storageDir($),
    readQueue: dir => stores($, dir).queue.read(),
    updateQueue: (dir, change) => updateOf(stores($, dir).queue)(change),
    flushPlanned: () => isPlanned(flushState, Date.now()),
    // [SP_HELP_02_07] a new verdict of the idle timer: the `cold` errands, then IdleRun goes on
    coldVerdict: async dir => {
      const cold = await coldVerdictAt($, dir)
      if (cold) await errandsOn($, dir, { kind: 'cold', idle: true })
      return cold
    },
    after: (ms, fn) => $.clock.after(ms, fn),
    debug: text => $.ui.log(text, { to: 'debug' }),
    // [SP_HELP_02_08] the end of a run whose timer a turn armed; its `cold` ask errands rechecked
    wake: turns0 => wakeWithRecheck(wakeIO($), wakeMem, turns0),
  }
}

// [SP_HELP_02_12] StartRun bound to the host: IdleRun's ports, the verdict
// of the session start (the cache of this host version), the registry's
// clock read in `dir`, the hook's bounded wait.
function startIO($: EngineInterface): StartIO {
  return {
    ...idleIO($),
    compactVerdict: () => verdict(caps, 'compact'),
    clockAt: async dir => {
      const read = await stores($, dir).tags.read()
      return read.state === 'unreadable' ? { reason: read.reason } : { last: lastRequest(read.value.cache, memoryAt(clockMem, sessionOfDir(dir))) }
    },
    sleep: ms => $.clock.sleep(ms),
  }
}

// [SP_CTX_02_72] RunRename's ports in `dir`: the registry on its chain, the
// built-in /rename through $.command.run (one attempt).
function renameIO($: EngineInterface, dir: string): RenameIO {
  const tags = stores($, dir).tags
  return {
    readTitle: async () => {
      const read = await tags.read()
      return read.state === 'ok' ? { state: 'ok', value: read.value.title } : { state: read.state }
    },
    // $.session.messages() carries no handles: the last visible row RecordHostRows saw
    lastHandle: async () => hostMem.last?.handle,
    rename: async args => void (await $.command.run({ command: 'rename', args })),
    updateTitle: change => updateOf(tags)(reg => {
      const next = withTitle(reg, change(reg.title))
      return next === reg ? undefined : next
    }),
    debug: text => $.ui.log(modText(text), { to: 'debug' }),
  }
}

// [SP_CTX_02_71] PersonRename in the current session's storage: on the
// registry's chain; an unreadable registry is left as it is.
async function personRenamed($: EngineInterface, args: string): Promise<void> {
  const dir = await storageDir($)
  if (!dir) return
  await updateOf(stores($, dir).tags)(reg => withTitle(reg, personRename(reg.title, args)))
}

// [SP_CTX_02_42] The person's /compact bound to the host. Flush's timer
// comes from the command.run hook, which no turn waits on (as /handoff's);
// `$.clock.after` throwing reaches personCompact. `aborted`: the hook's signal.
function personCompactIO($: EngineInterface, aborted: () => boolean): PersonCompactIO {
  return {
    storage: async () => {
      const st = await ensureStorage($)
      return 'dir' in st ? { dir: st.dir, session: await $.session.id() } : undefined
    },
    updateQueueAt: dir => updateOf(stores($, dir).queue),
    aborted,
    planFlush: session => void requestFlush(flushIO($), flushState, session),
    toast: text => $.ui.toast(text),
    now: () => Date.now(),
    compactPassed: () => passedNow($, true),
    brief: () => briefNow($),
  }
}

// [SP_CTX_02_08] RemoveDelivered: the delivered text leaves the current
// session's queue, on its serial chain; Flush's after its own prompt.
async function removeDelivered($: EngineInterface, delivered: string): Promise<void> {
  const dir = await storageDir($)
  if (dir) await updateOf(stores($, dir).queue)(q => withoutReport(q, delivered))
}

// [SP_CTX_02_28] The usage with the breakdown the telemetry reads (no API request).
function usageInfo($: EngineInterface): Promise<UsageInfo> {
  return $.session.usage({ breakdown: 'summary' })
}

// [SP_CTX_02_33] The due reminders after one of the mod's own tools, on the
// registry's chain, called once the tool's own work left every chain; none
// for a subagent or a refused call, nor after context_edit and
// context_handoff (remindsAfter).
// [SP_HELP_02_08] DeliveryBlock: the note reminders and the fired errands.
async function dueLines($: EngineInterface): Promise<string[]> {
  // [PL_AUD_CTX_P11] a known registry with nothing to deliver: no chain, no read
  const got = await blockPort($).claim().catch(() => undefined)
  return got?.lines ?? []
}

async function remindAfter<T extends object>($: EngineInterface, tool: string, agentId: unknown, out: T): Promise<T> {
  if (agentId || 'deny' in out || !remindsAfter(tool)) return out
  return withReminderLines(out, await dueLines($))
}

// [SP_CTX_02_37] SoftHint bound to the host in the storage `dir`: the plain
// usage first, the breakdown only for the size trigger, the calibration in
// the background (SoftHint does not wait for it), the hint state on the
// registry's chain (true when written).
function hintIO($: EngineInterface, dir: string, snap: Snapshot = snapshot($)): HintIO {
  const s = stores($, dir)
  return {
    // [SP_CTX_01_07] views and gates: the cache; the claim reads the file (changeTags)
    readTags: s.tags.cached,
    readAliases: () => s.aliases.onChain(() => s.aliases.cached()),
    readQueue: s.queue.read,
    rows: snap.rows,
    request: async () => {
      const u = await $.session.usage()
      return { tokens: u.context.tokens, window: u.context.window }
    },
    usage: () => usageInfo($),
    // [SP_CTX_02_38] the responses of the rows
    api: snap.api,
    updateTags: updateOf(s.tags),
    changeTags: changeOf(s.tags),
  }
}

// [SP_CTX_02_37] The size channel's suggestion after a marked output. Never
// longer than HINT_WAIT_MS.
async function hintFor($: EngineInterface): Promise<string | undefined> {
  // [SP_CTX_02_54] no suggestion of a tool that refuses
  if (isPassed(caps)) return undefined
  const dir = await storageDir($).catch(() => undefined)
  if (!dir) return undefined
  return bounded(
    d => softHint(hintIO($, dir), hintMemo, d).then(o => o.line),
    () => $.clock.sleep(HINT_WAIT_MS),
  )
}

// [SP_CTX_02_75] The advice after a call that ended a stage of the agent's
// plan. Never longer than STAGE_WAIT_MS; its outcome goes to the debug log.
async function stageAdviceFor($: EngineInterface, stage: string, callId: string | undefined): Promise<string | undefined> {
  // [SP_CTX_02_54] no suggestion of a tool that refuses
  if (isPassed(caps)) return undefined
  const dir = await storageDir($).catch(() => undefined)
  if (!dir) return undefined
  const snap = snapshot($)
  const io = {
    ...hintIO($, dir, snap),
    key: snap.key,
    deliveries: () => deliveredNow($, dir),
    setListed: (key: string) => {
      listed.key = key
    },
  }
  const from = Date.now()
  return bounded(
    async d => {
      const { outcome, line } = await stageEndAdvice(io, hintMemo, stage, callId, d).catch(err => ({ outcome: `failed: ${errorText(err)}`, line: undefined }))
      $.ui.log(modText(`StageEndAdvice: ${outcome} (${Date.now() - from} ms)`), { to: 'debug' })
      return line
    },
    () => $.clock.sleep(STAGE_WAIT_MS),
  )
}

// [SP_CTX_02_37] The turn channel's suggestion for the person's prompt
// between turns. Never longer than HINT_WAIT_MS.
function suggestionFor($: EngineInterface, dir: string): Promise<string | undefined> {
  if (isPassed(caps)) return Promise.resolve(undefined)
  return bounded(
    d => turnSuggestion(hintIO($, dir), hintMemo, d).then(o => o.line),
    () => $.clock.sleep(HINT_WAIT_MS),
  )
}

// [SP_CTX_02_29] BlockReport's host (the conversation comes from the call's
// snapshot, tagCallIO). [SP_CTX_02_34] [SP_CTX_02_28] A change of the
// telemetry (a new calibration, the measured apply consumed) goes into the
// registry in `dir`, on its chain.
function blockHost($: EngineInterface, dir: string): BlockHost {
  const s = stores($, dir)
  return {
    // [SP_CTX_01_07] a view: the cache
    readTags: s.tags.cached,
    updateTags: updateOf(s.tags),
    usage: () => usageInfo($),
    journal: async () => (await journalNow($, dir)) ?? { applications: 0, rereads: 0, archiveRereads: 0 },
    setListed: key => {
      listed.key = key
    },
    passed: () => isPassed(caps),
    // [SP_CTX_02_66] views: the cache
    readAliases: s.aliases.cached,
    cwd: () => projectRoot($),
  }
}

// [SP_CTX_02_30] DetectOptimize bound to the host in the storage `dir`
// (undefined: none, the mark is ignored): each queue change on the queue's
// chain, each registry change on the registry's, never one inside the other.
function detectIO($: EngineInterface, dir: string | undefined, snap: Snapshot = snapshot($)): DetectIO {
  const s = () => stores($, need(dir))
  return {
    ready: async () => dir !== undefined,
    readQueue: async () => s().queue.read(),
    changeQueue: async change => changeOf(s().queue)(change),
    changeTags: async change => changeOf(s().tags)(change),
    rows: snap.rows,
    status: text => $.ui.status(text),
    toast: text => $.ui.toast(text),
    now: () => Date.now(),
    markDue: (after, closed) => markDueNow($, need(dir), after, closed),
  }
}

// [SP_CTX_02_21] The handoff bound to the host. Its timers come from the
// turn.complete hook or the /handoff command that calls in.
function handoffIO($: EngineInterface): HandoffIO {
  return {
    now: () => Date.now(),
    turns,
    after: (ms, fn) => void $.clock.after(ms, fn),
    sleep: ms => $.clock.sleep(ms),
    sessionId: () => $.session.id(),
    storage: async () => {
      const st = await ensureStorage($)
      return 'dir' in st ? { dir: st.dir } : { reason: st.reason }
    },
    readQueue: dir => stores($, dir).queue.read(),
    changeQueue: (dir, change) => changeOf(stores($, dir).queue)(change),
    view: () => view($),
    readApi: () => apiMessages($),
    readTags: dir => stores($, dir).tags.read(),
    // [SP_CTX_02_22] the deliveries go into the seed as rows
    readDeliveries: dir => {
      const d = stores($, dir).deliveries
      return d.onChain(() => d.read())
    },
    // [SP_CTX_02_45] BuildSeed's DropPulled
    readLedger: dir => pulledAt($, dir),
    changeTags: (dir, change) => changeOf(stores($, dir).tags)(change),
    listSeeds: async dir =>
      parseSeedNames((await $.process.run(['sh', '-c', 'for f in "$1"/*/seed.json; do [ -f "$f" ] && basename "$(dirname "$f")"; done; true', 'sh', dir])).stdout),
    archives: dir => archivesOf($, dir),
    cwd: () => projectRoot($),
    writeMedia: (path, data) => writeMedia($, path, data),
    writeText: (path, text) => writeText($, path, text),
    remove: async path => {
      await $.process.run(['rm', '-rf', '--', path])
    },
    // [SP_CTX_02_21] the storage folders are owner-only (700)
    carryTags: (from, to, change) => carry(stores($, from).tags, stores($, to).tags, change, 'the tag registry'),
    carryAliases: (from, to, change) => carry(stores($, from).aliases, stores($, to).aliases, change, 'the alias registry'),
    // [SP_CTX_02_82] the register of named resources and the old session's skills
    resources: {
      read: dir => stores($, dir).resources.read(),
      write: (dir, reg) => {
        const r = stores($, dir).resources
        return r.onChain(() => r.write(reg))
      },
      hostRows: dir => hostRowsNow($, dir),
      root: () => projectRoot($),
      given: (dir, keys, at) => reloadGiven($, dir, keys, at, 'seed'),
      now: () => Date.now(),
    },
    // [SP_FOLD_02_08] the fold ledger of each session on its own chain
    readFolds: dir => {
      const f = stores($, dir).folds
      return f.onChain(() => f.read())
    },
    writeFolds: (dir, ledger) => {
      const f = stores($, dir).folds
      return f.onChain(() => f.write(ledger))
    },
    // [C_CTX_DEC_13] one attempt; the host's refusal is never swallowed: it rejects with its text
    runCommand: async (command, args) => {
      if (command === 'compact') await ownCompact($, args ?? '')
      else await $.command.run({ command, args: args ?? '' })
    },
    compactPassed: wait => passedNow($, wait),
    fork: async prompt => {
      const r = await $.model.fork({ prompt })
      if (!r.isAnswered) throw new Error(`no reply: ${r.reason}`)
      return r.text
    },
    // [SP_HELP_02_09] the fork read the conversation's prefix: the clock's memory, then the registry
    forked: async dir => {
      tick(clockMem, sessionOfDir(dir), Date.now())
      await writeClock($, dir).catch(quietFailure($, 'cache clock after the fork'))
    },
    // A refused prompt resolves with `drop`; the handoff treats it as a failure.
    submit: text => enteredOrThrow($.prompt.submit({ text })),
    toast: text => $.ui.toast(text),
    // [SP_CTX_02_43] a line in the chat for the person; the model never sees it
    log: text => $.ui.log(text),
    status: text => $.ui.status(text),
  }
}

// [SP_CTX_02_26] HandleSeed bound to the host: the boundary goes to the
// storage of the session the compaction runs in, the new one.
function seedIO($: EngineInterface): SeedIO {
  return {
    sessionId: () => $.session.id(),
    recordBoundary: async b => {
      const dir = await storageDir($, true)
      if (dir) await writeBoundaryAt($, dir, b)
    },
    hostId: () => peekHostId(hostId),
  }
}

// [SP_CTX_02_11] The registry's port in the storage `dir`; undefined: none,
// and the caller refuses before it reads.
function tagIO($: EngineInterface, dir: string | undefined, snap: Snapshot = snapshot($)): TagIO {
  const s = () => stores($, need(dir))
  return {
    rows: snap.rows,
    readTags: () => s().tags.read(),
    writeTags: reg => s().tags.write(reg),
    readQueue: () => s().queue.read(),
    writeQueue: q => s().queue.write(q),
  }
}

// [SP_CTX_02_65] ReadPaths: the paths whose reads this module instance saw; a reload empties it.
const readPaths = new Set<string>()

// [SP_CTX_02_16] [SP_CTX_02_31] After a call without error: a write tool
// marks the earlier reads of its path stale (R4) and journals the change of a
// compressed path; a Read journals a reread of compressed content or of an
// archive and, on a path read before, marks the earlier reads whose content
// changed superseded (R6, [SP_CTX_02_65]). Each on its own chain, in the background.
function afterCall($: EngineInterface, tool: string, input: Record<string, unknown>, id: string, isError: boolean, text: unknown): void {
  const next = callFollowUp(tool, input, isError)
  if (!next) return
  // the folder of the session the call ran in, taken now
  const at = storageNow($)
  if ('write' in next) {
    void chainOf($, 'tags')(async () => {
      const dir = await at
      if (dir) await staleReads(tagIO($, dir), next.write, id)
    }).catch(() => undefined)
    onJournal($, io => journalChanged(io, next.write, Date.now()), at)
    return
  }
  onJournal($, io => journalReread(io, next.read, id, Date.now()), at)
  if (!seenRead(readPaths, next.read) || typeof text !== 'string') return
  void chainOf($, 'tags')(async () => {
    const dir = await at
    if (dir) await supersededReads(tagIO($, dir), next.read, id, input, text)
  }).catch(() => undefined)
}

function deny(reason: string) {
  return { deny: modText(reason) }
}

// [SP_CTX_02_01] context_list bound to the host.
function listIO($: EngineInterface, snap: Snapshot = snapshot($)): ListIO {
  return {
    view: snap.view,
    api: snap.api,
    storage: () => storageDir($),
    // [SP_CTX_01_07] a view: the cache
    readTags: dir => stores($, dir).tags.cached(),
    readAliases: dir => stores($, dir).aliases.cached(),
    usage: () => usageInfo($),
    updateTags: dir => updateOf(stores($, dir).tags),
    journal: dir => journalNow($, dir),
    dueLines: () => dueLines($),
    setListed: key => {
      listed.key = key
    },
    // [SP_CTX_02_28] a view: the cache
    hostAttach: async dir => {
      const read = await stores($, dir).hostattach.cached()
      return read.state === 'unreadable' ? undefined : read.value.left
    },
    // [SP_CTX_02_61] the host rows' records
    hostRows: dir => hostRowsNow($, dir),
    // [SP_FOLD_02_07] the fold ledger, a view
    folds: dir => stores($, dir).folds.read(),
    // [SP_HELP_02_13] the cache clock's memory for this session
    clock: async () => ({ memory: memoryAt(clockMem, await $.session.id()), now: Date.now() }),
    // [SP_HELP_02_13] the queue, a read: the Deferred line
    queue: dir => stores($, dir).queue.read(),
    // [SP_CTX_02_78] the resource register, a view
    resources: dir => stores($, dir).resources.cached(),
    root: () => projectRoot($),
    // [SP_CTX_02_69] the mod reads its own file: no permission asked
    rules: () => $.fs.read(`${$.plugin.root}/skills/${SKILL}/${RULES_FILE}`),
  }
}

// [SP_CTX_02_11] [SP_CTX_02_32] What context_tag and context_note take from
// the host first, in this order: the storage (none for a subagent), the ref
// resolver and why an index is refused now, on the call's `snap`.
async function registryCall($: EngineInterface, e: { agentId?: string; tool_use_id?: unknown }, snap: Snapshot) {
  const st = e.agentId ? undefined : await ensureStorage($)
  const dir = st && dirOf(st)
  const down = st && 'reason' in st ? st.reason : undefined
  const refs = e.agentId ? NO_REFS : await resolver($, dir, e.tool_use_id)
  return { dir, down, refs, indexError: dir ? await indexErrorOf(snap) : undefined }
}

// ---- [SP_CTX_02_53]–[SP_CTX_02_57] the host's capabilities

// [SP_CTX_02_57] The mod runs in a probe process (CONTEXT_EDITOR_PROBE=1).
function isProbe($: EngineInterface): Promise<boolean> {
  probeFlag ??= $.env
    .get('CONTEXT_EDITOR_PROBE')
    .then(v => v === '1')
    .catch(() => false)
  return probeFlag
}

// [SP_CTX_01_25] The host's version, read once per instance; undefined: the read threw (CAP_NO_VERSION).
function hostVersion($: EngineInterface): Promise<string | undefined> {
  versionRead ??= $.session
    .version()
    .then(v => v.version)
    .catch(() => undefined)
  return versionRead
}

// [SP_CTX_01_26] <root>/capabilities.json, shared by the machine's sessions.
async function capCachePath($: EngineInterface): Promise<string | undefined> {
  const home = await $.env.get('HOME').catch(() => undefined)
  return home ? `${home.replace(/\/+$/, '')}/${STORAGE_BASE}/${CAP_CACHE_FILE}` : undefined
}

function capIO($: EngineInterface): CapabilityIO {
  return {
    readCache: async () => {
      const path = await capCachePath($)
      return parseCapCache(path ? await readFileText($, path) : undefined)
    },
    writeCache: async cache => {
      const path = await capCachePath($)
      if (!path || !(await writeText($, path, JSON.stringify(cache)))) throw new Error('the cache file was not written')
    },
    now: () => Date.now(),
    scheduleProbe: () => void planProbe($),
    debug: text => $.ui.log(text, { to: 'debug' }),
  }
}

function mergeCaps($: EngineInterface, source: CapEntry['source']): Promise<void> {
  return merge(capIO($), caps, source)
}

// [SP_CTX_02_56] One probe per process, from a deferred action.
function planProbe($: EngineInterface): boolean {
  return scheduleProbe({ after: (ms, fn) => void $.clock.after(ms, fn) }, caps, () => runProbe(probeIO($), caps))
}

function probeIO($: EngineInterface): ProbeIO {
  return {
    after: (ms, fn) => void $.clock.after(ms, fn),
    // the shell's parent is the host itself; in VS Code the claude on PATH is another one
    hostExe: async () => (await $.process.run(['sh', '-c', 'readlink /proc/$PPID/exe'])).stdout,
    tempDir: async () => (await $.process.run(['mktemp', '-d'])).stdout,
    run: (argv, init) => $.process.run([...argv], init),
    readFile: path => readFileText($, path),
    remove: async paths => {
      const r = await $.process.run(['rm', '-rf', ...paths])
      if (r.exitCode !== 0) throw new Error(r.stderr.trim() || `exit ${r.exitCode}`)
    },
    projectsDir: async () => {
      const home = (await $.env.get('HOME'))?.replace(/\/+$/, '')
      const config = (await $.env.get('CLAUDE_CONFIG_DIR'))?.replace(/\/+$/, '') || (home ? `${home}/.claude` : undefined)
      return config ? `${config}/projects` : undefined
    },
    pluginRoot: $.plugin.root,
    merge: () => mergeCaps($, 'probe'),
    debug: text => $.ui.log(text, { to: 'debug' }),
  }
}

// [SP_CTX_02_56] `compact` passed over; `wait`: while unknown, wait for the
// probe of this process at most PROBE_WAIT_MS.
function passedNow($: EngineInterface, wait: boolean): Promise<boolean> {
  return compactPassed(caps, ms => $.clock.sleep(ms), wait)
}

// [SP_CTX_02_53] The mod's own compaction command: NoteCommandUnseen when the
// command returned and the handler never saw its marker. One attempt; a
// refusal rejects with the host's text.
async function ownCompact($: EngineInterface, args: string): Promise<void> {
  const seen = caps.ownSeen
  await $.command.run({ command: 'compact', args })
  if (caps.ownSeen === seen) {
    noteCommandUnseen(caps)
    void mergeCaps($, 'live').catch(() => undefined)
  }
}

// [SP_CTX_02_53] NoteOwnCompaction from the handler of a marker of the mod.
function ownCompactionSeen($: EngineInterface): void {
  const was = caps.live.compact
  noteOwnCompaction(caps)
  if (was !== 'reached') void mergeCaps($, 'live').catch(() => undefined)
}

// [SP_CTX_02_53] notePassCompaction from the handler's `pass` route.
function passCompactionSeen($: EngineInterface): void {
  const was = caps.live.compact
  notePassCompaction(caps)
  if (was !== 'reached') void mergeCaps($, 'live').catch(() => undefined)
}

// [SP_CTX_02_53] [SP_CTX_02_56] Once per process, at its first session start:
// the cache entry of this host version, or a probe.
async function loadCapabilities($: EngineInterface): Promise<void> {
  if (capsLoaded) return
  capsLoaded = true
  caps.version = await hostVersion($)
  if (!caps.version) return
  const cache = await capIO($).readCache()
  caps.cache = capsOf(cache.entries[caps.version])
  if (needsProbe(cache.entries[caps.version])) planProbe($)
}

// [SP_CTX_02_53] AfterTurn's first step: NoteTurn, Merge, and the person's
// one line per process.
async function capabilitiesAtTurnEnd($: EngineInterface, aborted: boolean, at: Promise<string | undefined>): Promise<void> {
  if (aborted) return
  noteTurn(caps)
  await mergeCaps($, 'live')
  if (!passedCaps(caps).some(cap => !caps.noticed.includes(cap))) return
  let queued = 0
  // [SP_CTX_01_07] CONC-01: the folder AfterTurn took at the turn end
  const dir = await at.catch(() => undefined)
  if (dir) {
    const q = await stores($, dir).queue.read().catch(() => undefined)
    if (q && q.state !== 'unreadable') queued = q.value.edits.length
  }
  const line = noticeOnce(caps, queued)
  if (line) $.ui.log(line)
}

// [SP_CTX_02_55] CompactBrief over one read of each source; an unreadable one is left out.
async function briefNow($: EngineInterface): Promise<string> {
  const dir = await storageDir($)
  const { rows } = await snapshot($).view()
  const s = dir ? stores($, dir) : undefined
  const reg = s ? await s.tags.read().catch(() => undefined) : undefined
  const q = s ? await s.queue.read().catch(() => undefined) : undefined
  return compactBrief(rows, reg && reg.state !== 'unreadable' ? reg.value : undefined, q && q.state !== 'unreadable' ? q.value : undefined)
}

// [SP_CTX_02_55] ObservePassedCompact after the host's summary under the brief.
async function observeBrief($: EngineInterface, before: readonly SessionMessage[]): Promise<'none' | 'boundary' | 'no-prefix' | undefined> {
  const after = await $.session.messages()
  const dir = await storageDir($)
  if (!dir) return undefined
  const s = stores($, dir)
  return observePassedCompact(
    {
      hostId: () => peekHostId(hostId),
      writeBoundary: b => writeBoundaryAt($, dir, b),
      updateTags: (was, now) => updateOf(s.tags)(reg => standingTags(reg, was, now)),
      clearQueue: () => updateOf(s.queue)(q => briefedQueue(q, EMPTY_QUEUE)),
      // [SP_CTX_02_41] the summary stands: the answers about attachments go
      clearAttachments: async () => {
        voidAnswers(attachMem)
        await updateOf(s.hostattach)(clearedAnswers)
      },
      // [SP_CTX_02_60] and the host rows' records
      clearHostRows: () => clearHostRowsAt($, dir),
      boundaryOf,
    },
    before,
    after,
  )
}

// [SP_CTX_02_55] OBSERVE_LATER: the host's summary under the brief, observed
// at the person's next prompt or the next turn start, whichever comes first.
async function observeLater($: EngineInterface): Promise<void> {
  const wait = briefWait
  if (!wait) return
  briefWait = undefined
  const before = briefLater(wait, await $.session.id().catch(() => undefined), caps.passSeen)
  if (before) await observeBrief($, before).catch(() => undefined)
}

// [SP_CTX_02_57] The probe process's counts, in its project root: the folder
// it started in, where the parent reads them.
async function writeCounts($: EngineInterface): Promise<void> {
  const project = await projectRoot($)
  probeCounts.version = await hostVersion($)
  if (project) await $.fs.write(`${project}/${PROBE_FILE}`, JSON.stringify(probeCounts)).catch(() => undefined)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // [SP_CTX_02_57] ProbeMode: no storage, repair, sweep, probe or tools
    if (await isProbe($)) return next(e)
    // [SP_CTX_01_14] the identity's one read starts here or in the first PrepareStorage
    void hostIdOf($)
    for (const tool of TOOLS) await $.tool.register(tool)
    await $.command.register(HANDOFF_COMMAND)
    // [SP_ENV_02_11] the person's /refresh-environment; a refusal costs only
    // the command, never the rest of the start (plugin-hooks 146)
    try {
      await $.command.register(ENV_COMMAND)
    } catch (err) {
      quietFailure($, 'environment command')(err)
    }
    await prepareStorage($)
    // [SP_CTX_02_53] [SP_CTX_02_56] the cached verdicts of this host version, or a probe
    await loadCapabilities($).catch(() => undefined)
    // [SP_CTX_02_46] [SP_CTX_02_54] a new host process (--resume, a restart, an
    // IDE opening the session): the repair's one attempt, planned at the end
    // of the first turn, once the compaction hook's verdict is known
    repairAtStart(repairMem)
    // [SP_HELP_02_12] StartRun: the deferred batches that outlived the process
    // apply before its first request (cold), or the idle timer waits (warm);
    // the wait for its command is bounded by START_WAIT_MS
    await startRun(startIO($), idleMem).catch(quietFailure($, 'start run'))
    // [SP_CTX_02_50] the sweep of old sessions, in the background
    void $.clock.after(SWEEP_DELAY_MS, () => runSweep($).catch(() => undefined))
    return next(e)
  })

  // [SP_CTX_02_01]
  on('tool.call', { tool: 'mcp__context-editor__context_list' }, async ($, e) => {
    const out = await contextList(listIO($), { ...(e as unknown as ListArgs), agentId: e.agentId })
    return 'deny' in out ? deny(out.deny) : out
  }).catch(($, e, next) => (next.called ? next(e) : deny(`listing failed: ${next.error.kind}`)))

  // [SP_CTX_02_02]
  on('tool.call', { tool: 'mcp__context-editor__context_edit' }, async ($, e) => {
    if (e.agentId) return deny("a subagent's context cannot be edited; only the main conversation's.")
    // [SP_CTX_02_54] DENIED_PASSED_OVER, before the queue is read
    if (isPassed(caps)) return deny(EDIT_PASSED_OVER)
    const st = await ensureStorage($)
    if ('reason' in st) return deny(storageRefusal(st.reason))
    const { dir } = st
    const args = e as unknown as EditArgs
    const out = await stores($, dir).queue.onChain(async held => {
      const snap = snapshot($)
      const { rows, key } = await snap.view()
      // [SP_CTX_02_10] the API form is read only for a describe
      const found = needsApi(args) ? collectMedia(await snap.api(), rows).found : undefined
      const tagsRead = await stores($, dir).tags.read()
      const pins = pinsFrom(tagsRead, rows)
      // [SP_FOLD_01_01] the last closed block with a name, for `region`
      const closed = closedSpan(rows, tagsRead)
      // [SP_CTX_DEC_37] an accepted edit ends the waiting block (the registry's
      // chain inside the queue's) and queues its disposable replacements on
      // the queue's chain this call holds
      const io: QueueIO = {
        ...queueIO($, dir),
        endWaiting: async () => {
          let name: string | undefined
          await changeOf(stores($, dir).tags, held)(read => {
            const ended = read.state === 'unreadable' ? undefined : endWaiting(read.value)
            if (ended) name = blockName(ended.block)
            return ended?.registry
          })
          return name
        },
        // [SP_CTX_02_58] the tags over the person's words leave the registry on its chain
        replace: () =>
          queueTagReplacements({
            ...tagIO($, dir, snap),
            onRegistry: work => chainOf($, 'tags')(() => work(), held),
            deliveries: () => deliveredNow($, dir, held),
            recalls: () => recallsNow($, dir, held),
          }),
        hostRows: () => hostRowsNow($, dir, held),
        recalls: () => recallsNow($, dir, held),
        // [SP_HELP_01_06] deferredSince of a new batch
        turn: tagsRead.state !== 'unreadable' ? tagsRead.value.turn : 0,
      }
      const done = await contextEdit(io, rows, args, pins, await resolver($, dir, e.tool_use_id), indexRefusal(listed.key, key), hasMediaFrom(found), await deliveredNow($, dir, held), closed)
      if ('deny' in done) return done
      // [SP_CTX_02_78] [SP_CTX_02_80] the resources the call names, then what its edits take
      const aliases = await stores($, dir).aliases.cached().catch(() => undefined)
      const byId = aliases && aliases.state !== 'unreadable' ? aliasesById(aliases.value) : new Map<string, string>()
      const extra = await resourcesAfterEdit(
        {
          name: await nameIOOf($, dir, snap, e.tool_use_id, held),
          entries: async () => {
            const read = await stores($, dir).resources.read()
            return read.state === 'unreadable' ? [] : read.value.entries
          },
          hostRows: () => hostRowsNow($, dir, held),
          alias: id => byId.get(id) ?? id,
          debug: text => $.ui.log(text, { to: 'debug' }),
        },
        rows,
        args.resources,
        done.accepted,
        done.earlier,
      ).catch(err => (quietFailure($, 'resources of context_edit')(err), [] as string[]))
      return { result: [done.result, ...extra].join('\n') }
    })
    // [SP_CTX_02_33] no reminder: this call goes with the apply it triggers (DropOwnCalls)
    return 'deny' in out ? deny(out.deny) : out
  }).catch(($, e, next) => (next.called ? next(e) : deny(`queueing failed: ${next.error.kind}`)))

  // [SP_CTX_02_11]
  on('tool.call', { tool: 'mcp__context-editor__context_tag' }, async ($, e) => {
    const args = e as unknown as TagArgs
    // [PL_AUD_CTX_P11] one read of the conversation for the whole call: the
    // stale check, the requests, the replacements and the close reports
    const snap = snapshot($)
    const { dir, down, refs, indexError } = await registryCall($, e, snap)
    // the registry's read-modify-write on its chain; the replacements on the
    // queue's afterwards, which may take the registry's chain inside it to
    // drop a tag over the person's words (queue → tags); the deliveries read
    // inside the registry's chain (tags → deliveries)
    let held: Held | undefined
    // the queue's chain while the replacements are queued on it
    let queueHeld: Held | undefined
    const { rows: _rows, ...registry } = tagIO($, dir, snap)
    const io = tagCallIO(
      snap,
      {
        ...registry,
        onRegistry: work =>
          chainOf($, 'tags')(h => {
            held = h
            return work().finally(() => (held = undefined))
          }),
        deliveries: () => deliveredNow($, need(dir), held),
        // [SP_FOLD_02_03] the closed stage's recalls are due, and join the replacements
        markDue: (after, closed) => markDueNow($, need(dir), after, closed),
        recalls: () => recallsNow($, need(dir), queueHeld ?? held),
        // [SP_CTX_02_78] the `resource` requests
        resources: () => nameIOOf($, need(dir), snap, e.tool_use_id),
      },
      work =>
        chainOf($, 'queue')(h => {
          queueHeld = h
          return work().finally(() => (queueHeld = undefined))
        }),
      () => blockHost($, need(dir)),
    )
    const out = await contextTag(io, { agentId: e.agentId, tags: args.tags }, down, refs, indexError, typeof e.tool_use_id === 'string' ? e.tool_use_id : undefined)
    return 'deny' in out ? deny(out.deny) : remindAfter($, TAG, e.agentId, { result: out.result })
  }).catch(($, e, next) => (next.called ? next(e) : deny(`tagging failed: ${next.error.kind}`)))

  // [SP_CTX_02_32] The registry's read-modify-write on its chain. A regex, as
  // for context_handoff: the host's generated types list a new tool only once
  // a session has loaded it.
  on('tool.call', { tool: /^mcp__context-editor__context_note$/ }, async ($, e) => {
    const args = e as unknown as NoteArgs
    const snap = snapshot($)
    const { dir, down, refs, indexError } = await registryCall($, e, snap)
    const out = await contextNote({ ...tagIO($, dir, snap), onRegistry: work => chainOf($, 'tags')(work) }, { agentId: e.agentId, notes: args.notes }, down, refs, indexError)
    return 'deny' in out ? deny(out.deny) : remindAfter($, NOTE, e.agentId, { result: out.result })
  }).catch(($, e, next) => (next.called ? next(e) : deny(`noting failed: ${next.error.kind}`)))

  // [SP_FOLD_02_02] One level of a fold as the tool's result. A regex, as for
  // context_handoff: the host's generated types list a new tool only once a
  // session has loaded it. No reminder goes with it: the result is a recalled level.
  on('tool.call', { tool: /^mcp__context-editor__context_recall$/ }, async ($, e) => {
    const cwd = e.agentId ? undefined : await projectRoot($).catch(() => undefined)
    const out = await contextRecall(recallIO($, snapshot($), cwd), { ...(e as unknown as RecallArgs), agentId: e.agentId }, typeof e.tool_use_id === 'string' ? e.tool_use_id : undefined)
    return 'deny' in out ? deny(out.deny) : { result: out.result }
  }).catch(($, e, next) => (next.called ? next(e) : deny(`recall failed: ${next.error.kind}`)))

  // [SP_HELP_02_02] [SP_HELP_02_03] The helper's tool: a question to the
  // archive of the named folds. A regex, as for context_recall. No reminder
  // goes with it: the result is the helper's reading.
  // [SP_HELP_02_06] The errand operations carry the block after their result;
  // `ask` none (its pair returns as a trace, which would take the block with it).
  on('tool.call', { tool: /^mcp__context-editor__context_helper$/ }, async ($, e, next) => {
    const args = { ...(e as unknown as HelperArgs), agentId: e.agentId }
    if (e.agentId) return deny(HELPER_SUBAGENT)
    if (args.op === 'ask') {
      const cwd = await projectRoot($).catch(() => undefined)
      const out = await contextAsk(askIO($, snapshot($), cwd, next.signal), args, typeof e.tool_use_id === 'string' ? e.tool_use_id : undefined)
      return 'deny' in out ? deny(out.deny) : { result: out.result }
    }
    const bad = badHelperOp(args)
    if (bad) return deny(bad)
    const io = errandIO($)
    const out = args.op === 'errand_add' ? await errandAdd(io, args) : args.op === 'errand_list' ? await errandList(io) : await errandRemove(io, (args as Record<string, unknown>).id)
    return remindAfter($, String(e.tool), e.agentId, 'deny' in out ? deny(out.deny) : { result: out.result })
  }).catch(($, e, next) => (next.called ? next(e) : deny(`helper failed: ${next.error.kind}`)))

  // [SP_HELP_02_09] The cache clock: a step of the main conversation is a
  // request on its prefix, unless a plugin beneath answered it
  // ([SP_NEXT_02_10]). The hook only passes the stream; its work starts
  // once the step is over, an interrupted one too (`finally`).
  on('turn.step', async function* ($, e, next) {
    if (e.agentId) return yield* next(e)
    const session = await $.session.id().catch(() => undefined)
    const prev = session ? clockBefore($, session) : undefined
    const started = Date.now()
    let end: StepEnd = undefined
    try {
      const r = yield* next(e)
      end = r
      return r
    } finally {
      if (session) stepDone($, session, prev, started, end)
    }
  })

  // [SP_CTX_02] The turn counter: every turn of the main conversation counts;
  // the mod's own commands raise no turn events, a subagent's turns do.
  on('turn.start', async ($, e, next) => {
    if (!turnStarted(turns, e.agentId)) return next(e)
    // [SP_FOLD_02_02] the recall pairs of earlier turns are rows by now
    recallLive.clear()
    // [SP_CTX_02_12] the copies of the last compaction came before this turn
    copied.clear()
    // [SP_CTX_02_60] so did the rows of the mod's own commands
    closeWindow(hostMem)
    // [SP_CTX_02_55] OBSERVE_LATER, for a turn the person's prompt did not start
    await observeLater($)
    return next(e)
  }).catch(($, e, next) => next(e))

  // [SP_CTX_02_19] It only queues the request: the end of the turn runs it. A
  // regex: the host's generated types do not list this tool until a session
  // has loaded it; a string literal is the goal once they do.
  on('tool.call', { tool: /^mcp__context-editor__context_handoff$/ }, async ($, e) => {
    const out = await contextHandoff(handoffIO($), handoff, { ...(e as unknown as HandoffArgs), agentId: e.agentId })
    // [SP_CTX_02_33] no reminder: the seed drops this call (DropOwnCalls)
    return 'deny' in out ? deny(out.deny) : out
  }).catch(($, e, next) => (next.called ? next(e) : deny(`handoff failed: ${next.error.kind}`)))

  // [SP_CTX_02_20] A handler no turn waits on: its deferred action may run commands.
  on('command.run', { command: 'handoff' }, async ($, e, next) => {
    // [SP_CTX_02_57] ProbeMode registers no /handoff: another plugin's goes on unchanged
    if (await isProbe($)) return next(e)
    return { text: await handoffCommand(handoffIO($), handoff, e.args) }
  }).catch(($, e, next) =>
    // [SP_CTX_02_20] no mod prefix: the host shows the reply under the plugin's name
    next.called ? next(e) : { text: `handoff failed: ${next.error.kind}` },
  )

  // [SP_ENV_02_11] The person's /refresh-environment (ENV_COMMAND_NAME): the
  // answer at once, the refresh in the background, its line through $.ui.log.
  on('command.run', { command: 'refresh-environment' }, async ($, e, next) => {
    // ProbeMode registers no /refresh-environment: another plugin's goes on unchanged
    if (await isProbe($)) return next(e)
    const io = await envIO($)
    return { text: io ? environmentCommand(io, envMem, e.args) : ENV_NO_ROOT }
  }).catch(($, e, next) => (next.called ? next(e) : { text: `environment refresh failed: ${next.error.kind}` }))

  // [SP_ENV_02_09] SkillDelivery A: the overview in place of the skill's
  // static body, for any agent; the key is ENV_SKILL_KEY (plugin-hooks 143).
  // A failure leaves the static body.
  on('skill.prompt', { skill: 'context-editor:environment' }, async ($, e, next) => {
    if ((await isProbe($)) || e.pluginName !== PLUGIN) return next(e)
    const io = await envIO($)
    if (!io) return next(e)
    return { text: await openSkill(io, () => currentOf(sessionPort($, null)), envMem.described) }
  }).catch(($, e, next) => next(e))

  // [SP_ENV_01_06] The deferred mark and the server of each tool described to
  // the model, for the overview; the description goes on unchanged.
  on('tool.describe', async ($, e, next) => {
    rememberDescribed(envMem, e.tool, e.isDeferred, e.provider?.plugin)
    return next(e)
  })

  // [SP_CTX_02_71] The person's /rename wins over the agent's titles for the
  // rest of the session; the command always goes on. The mod's own
  // $.command.run('rename') never reaches this hook (spike); another
  // plugin's run (origin plugin) is no person's.
  on('command.run', { command: 'rename' }, async ($, e, next) => {
    if (isPersonRename(e) && !(await isProbe($))) await personRenamed($, e.args ?? '').catch(quietFailure($, 'person rename'))
    return next(e)
  }).catch(($, e, next) => next(e))

  // [SP_CTX_02_42] The person's plain /compact: the agent compresses in a
  // compression turn; `/compact host` runs the host's summary; other args
  // and every plugin's run (the mod's MARKER, HANDOFF_MARKER) pass unchanged.
  // A run the host raised beneath the mod's own $.command.run skips this hook
  // (re-entry): the handler lets it through, as it does after `next`.
  on('command.run', { command: 'compact' }, async ($, e, next) => {
    // [SP_CTX_02_57] ProbeMode: the person's /compact goes on unchanged
    if (await isProbe($)) return next(e)
    const out = await personCompact(personCompactIO($, () => next.signal.aborted), e, () => isPlanned(flushState, Date.now()))
    if ('text' in out) return { text: out.text }
    if (!out.brief) return out.next === e.args ? next(e) : next({ ...e, args: out.next })
    // [SP_CTX_02_55] the host's summary under the brief, then ObservePassedCompact
    const before = await $.session.messages().catch(() => undefined)
    const seen = caps.passSeen
    // an earlier brief's wait: this summary supersedes it
    briefWait = undefined
    const done = await next({ ...e, args: out.next })
    // the handler saw it after all: its observer did the work
    if (before && caps.passSeen === seen) {
      const seenNow = await observeBrief($, before).catch(() => undefined)
      // OBSERVE_LATER: the read does not hold the summary yet
      if (seenNow === 'none') briefWait = { before, session: await $.session.id().catch(() => undefined), seen }
    }
    return done
  }).catch(($, e, next) => {
    const out = compactFailure(e, { called: next.called, kind: next.error.kind })
    return 'next' in out ? next(e) : out
  })

  // [SP_CTX_02_12] [SP_CTX_02_35] AppendRow: the row is stored first and
  // returned unchanged; RecordDelivery and the rules run after it, in the
  // background, each on its chain in the folder asked for at the event.
  on('session.append', async ($, e, next) => {
    // [SP_CTX_02_57] ProbeMode: the doors are counted, the row stored unchanged
    if (await isProbe($)) {
      probeCounts.doors[e.door] = (probeCounts.doors[e.door] ?? 0) + 1
      return next(e)
    }
    // [SP_CTX_02_49] a subagent's big tool result is cut before it is stored
    const row = e.agentId && e.door === 'tool-result' ? await shapeSubagentResult(shapeIO($), e).catch(() => e) : e
    // [SP_CTX_02_60] RecordHostRows: observed synchronously, written in the
    // background in the folder asked for at the event (CONC-01)
    const host = observeHostRow(hostMem, row)
    if (host) {
      const at = storageNow($)
      void chainOf($, 'hostrows')(async held => {
        const dir = await at
        if (dir) await recordHostRow(renewOf(stores($, dir).hostrows, held), host, MAX_QUEUE_BYTES)
      }).catch(quietFailure($, 'RecordHostRows'))
      // [SP_CTX_02_83] a skill of a reload list is open again
      void (async () => {
        const dir = await at
        if (!dir) return
        await reopenAfterSkill({ update: updateOf(stores($, dir).resources), journal: keys => onJournal($, io => journalReopen(io, Date.now(), keys), dir) }, host)
      })().catch(quietFailure($, 'ReloadJournal'))
    }
    return appendRow(
      {
        // observeAppend is sync and reads pinned fields only
        observe: () => observeAppend(anchorMem, row, Date.now()),
        storage: () => storageNow($),
        record: (at, item) => {
          // [SP_CTX_02_77] the person's message entered a running turn
          noteDelivery(flushState, item.kind)
          void chainOf($, 'deliveries')(async held => {
            const dir = await at
            if (dir) await recordDelivery(renewOf(stores($, dir).deliveries, held), item, MAX_QUEUE_BYTES)
          })
            .catch(quietFailure($, 'RecordDelivery'))
            // once the record is readable, as CountEntry
            .then(() => noteDelivery(flushState, item.kind))
        },
        autoTag: (at, facts, copy) =>
          void chainOf($, 'tags')(async () => {
            const dir = await at
            if (dir) await autoTag(tagIO($, dir), facts, copy)
          }).catch(() => undefined),
        copied,
      },
      row,
      () => next(row),
    )
  }).catch(($, e, next) => next(e))

  // [SP_CTX_02] [SP_CTX_02_30] [SP_CTX_02_12] [SP_CTX_02_06] [SP_CTX_02_21]
  // The end of a turn of the main conversation: the counter first; then, in
  // the background, AfterTurn (DetectOptimize, the turn count, the cache
  // clock [SP_HELP_02_09], Flush; the handoff besides).
  on('turn.complete', async ($, e, next) => {
    // [SP_CTX_02_57] ProbeMode: the counts file, read by RunProbe
    if (await isProbe($)) {
      await writeCounts($)
      return next(e)
    }
    // nothing starts while the turn ends: the counter moves whatever `next` does
    if (!e.agentId) turnCompleted(turns, e.isAborted)
    // [SP_HELP_02_08] the count of this turn's end, for WakeCheck and its recheck
    const turns0 = turns.turns
    const done = await next(e)
    if (e.agentId) return done
    void afterTurn(
      {
        capabilities: (aborted, at) => capabilitiesAtTurnEnd($, aborted, at),
        storage: () => storageDir($),
        detect: (dir, end) => detectOptimize(detectIO($, dir), end),
        countTurn: dir => stores($, dir).tags.onChain(() => countTurn(tagIO($, dir))),
        // [SP_HELP_02_09] the clock's memory into the registry, an aborted turn too
        clock: dir => writeClock($, dir).catch(quietFailure($, 'cache clock at the turn end')),
        // [SP_HELP_02_07] TurnEnd: `turns`, and `size` with the request's size
        errands: dir => sizeErrands($, dir, 'turn'),
        repair: () => repairAtTurnEnd(repairIO($), repairMem),
        flush: aborted => flushAfterTurn(flushIO($), flushState, aborted),
        // [SP_HELP_02_11] the idle timer after Flush was planned
        idle: aborted => armAtTurnEnd(idleIO($), idleMem, aborted),
        // [SP_HELP_02_08] WakeCheck last, then the recheck of a running question with `wake`
        wake: () => wakeWithRecheck(wakeIO($), wakeMem, turns0),
        // [SP_ENV_02_05] EnvCheck last; a refresh it starts runs in the background
        environment: () => envAtTurnEnd($).catch(quietFailure($, 'environment check')),
        handoff: aborted => handoffAfterTurn(handoffIO($), handoff, aborted),
      },
      { aborted: e.isAborted, answer: e.answer },
    ).catch(() => undefined)
    // [SP_CTX_02_40] the first turn end after an apply that predicted new copies
    verifyAttachments($, storageNow($))
    return done
  }).catch(($, e, next) => next(e))

  // [SP_CTX_02_07] [SP_CTX_02_26] The mod's own compactions, by `instructions`,
  // under any trigger but precompute. [SP_CTX_02_18] Any other compaction of
  // the main conversation that stands moves its start too; a precomputed one
  // stands only when it is used. (One hook: the host takes one unmatched
  // `session.compact` hook per module.)
  on('session.compact', async ($, e, next) => {
    // [SP_CTX_02_07] [SP_HELP_02_10] before any await: the failure branch of
    // this dispatch never reads the folder or the selection of an earlier one
    applies.dir = undefined
    applies.selected = undefined
    // [SP_CTX_02_60] the copy window opens synchronously, before any await:
    // no row from here to the next turn or prompt of the person is the one
    // before a host row
    const route = compactionRoute(e)
    if (route !== 'pass' || (!e.agentId && e.trigger !== 'precompute')) openWindow(hostMem)
    // [SP_CTX_02_57] ProbeMode: the probe's marker is answered with the counts
    if (await isProbe($)) {
      if (e.instructions !== PROBE_MARKER) return next(e)
      await writeCounts($)
      return { skip: probeSkip(probeCounts) }
    }
    // [SP_CTX_02_53] the handler got one of the mod's own markers, or another
    // compaction of the main conversation: the hook is called
    if (route !== 'pass') ownCompactionSeen($)
    else if (!e.agentId && e.trigger !== 'precompute') passCompactionSeen($)
    if (route === 'pass') {
      const done = await next(e)
      await observeCompaction(
        {
          copies: noteCopies,
          hostId: () => peekHostId(hostId),
          storage: () => storageDir($, true),
          writeBoundary: (dir, b) => writeBoundaryAt($, dir, b),
          updateTags: dir => updateOf(stores($, dir).tags),
          // [SP_CTX_02_41] a compaction that stands replaced the attachments
          attachments: { passed: () => voidAnswers(attachMem), clear: dir => updateOf(stores($, dir).hostattach)(clearedAnswers) },
          // [SP_CTX_02_60] another compaction that stands: no record names a row now
          clearHostRows: dir => clearHostRowsAt($, dir),
        },
        e,
        done,
      )
      return done
    }
    if (route === 'seed') {
      const seeded = await handleSeed(seedIO($), handoff, e.messages)
      if ('messages' in seeded) {
        noteCopies(seeded.messages)
        // [SP_CTX_02_39] the seeded session's attachments are asked anew
        resetPass(attachMem)
        // [SP_CTX_02_46] the seeded rows have no handle: nothing to repair here
        if (!next.signal.aborted) repairMem.compactedHere = await $.session.id()
      }
      return seeded
    }
    if (route === 'repair') {
      const dir = await storageDir($, true)
      if (!dir) return { skip: REPAIR_SKIP.storage }
      const session = await $.session.id()
      const s = stores($, dir)
      const archives = await archivesOf($, dir)
      const done = await s.queue.onChain(q =>
        handleRepair(
          {
            dir,
            archives,
            now: () => Date.now(),
            handoffRunning: () => handoff.inFlight,
            readLedger: s.ledger.read,
            readJournal: s.journal.read,
            readApi: () => apiMessages($),
            writeMedia: (path, data) => writeMedia($, path, data),
            readDeliveries: () => s.deliveries.onChain(() => s.deliveries.read(), q),
            isAborted: () => next.signal.aborted,
            toast: text => $.ui.toast(text),
            readTags: s.tags.read,
            writeTags: s.tags.write,
            readAliases: s.aliases.read,
            writeAliases: s.aliases.write,
            onRegistries: work => s.tags.onChain(t => s.aliases.onChain(a => work(a), t), q),
            hostId: () => peekHostId(hostId),
            writeBoundary: b => writeBoundaryAt($, dir, b),
            clearLedger: () => void s.ledger.update<'change'>(() => emptyLedger(), { onUnreadable: 'change' }).catch(() => undefined),
            markClean: () => void s.ledger.update(read => cleanLedger(read.value)).catch(() => undefined),
            pruneDeliveries: gone => void pruneDeliveries(updateOf(s.deliveries, q), gone).catch(quietFailure($, 'PruneDeliveries')),
          },
          e.messages,
        ),
      )
      if ('messages' in done.outcome && !next.signal.aborted) {
        noteCopies(done.outcome.messages)
        // [SP_CTX_02_60] after the repair's commit point: prompts keep their handle, the rest are rebuilt
        // (a loaded chain holds originals beside copies: a position of an earlier apply is not rebased)
        keepHostRowsAt(
          $,
          dir,
          [],
          done.outcome.messages.map(r => r.handle),
        )
        // [SP_CTX_02_39] the host asks every attachment again; the decisions stay
        resetPass(attachMem)
        repairMem.compactedHere = session
        if (done.summary) repairMem.last = { session, ...done.summary }
      }
      return done.outcome
    }
    const dir = await storageDir($, true)
    if (!dir) return { skip: modText('storage unavailable') }
    applies.dir = dir
    const session = await $.session.id()
    // [SP_CTX_02_07] the report counts as the apply's only once the handler
    // returned without an abandon; set on the queue's chain, before the
    // failure branch's write queued behind it reads it
    let wrote: number | undefined
    let line: string | undefined
    const s = stores($, dir)
    const archives = await archivesOf($, dir)
    const cwd = await projectRoot($)
    const outcome = await s.queue.onChain(async q => {
      const done = await handleCompaction(
        {
          dir,
          archives,
          ...(cwd ? { cwd } : {}),
          now: () => Date.now(),
          readQueue: s.queue.read,
          writeQueue: s.queue.write,
          readApi: () => apiMessages($),
          writeMedia: (path, data) => writeMedia($, path, data),
          writeArchive: (path, text) => writeText($, path, text),
          isAborted: () => next.signal.aborted,
          toast: text => $.ui.toast(text),
          readTags: s.tags.read,
          writeTags: s.tags.write,
          readAliases: s.aliases.read,
          writeAliases: s.aliases.write,
          // [SP_CTX_02_07] the commit holds the registry's chain, then the
          // alias registry's, inside the queue's: the order queue → tags → aliases
          onRegistries: work => s.tags.onChain(t => s.aliases.onChain(a => work(a), t), q),
          reported: (id, text) => {
            wrote = id
            line = text
          },
          writeBoundary: b => writeBoundaryAt($, dir, b),
          hostId: () => peekHostId(hostId),
          // [SP_CTX_02_07] the plain usage: no breakdown, no API request
          requestTokens: () => requestTokens($),
          // [SP_CTX_02_31] on the journal's chain, never awaited here
          journal: entry => onJournal($, io => journalApply(io, entry), dir),
          // [SP_HELP_01_08] IdleRun's command runs
          idle: () => idleMem.applying,
          start: () => idleMem.starting,
          // [SP_CTX_02_07] [SP_CTX_02_36] on the deliveries' chain
          readDeliveries: () => s.deliveries.onChain(() => s.deliveries.read(), q),
          pruneDeliveries: done => void pruneDeliveries(updateOf(s.deliveries, q), done).catch(quietFailure($, 'PruneDeliveries')),
          // [SP_CTX_02_40] the host attachments' decisions of this apply
          attachments: attachPort(attachMem, { store: s.hostattach, readFile: path => readFileText($, path) }),
          // [SP_CTX_02_45] [SP_CTX_02_44] the originals a resume put back, and this apply's inputs
          readPulled: () => pulledAt($, dir),
          compactedHere: () => repairMem.compactedHere === session,
          recordInputs: (messages, id) => recordInputsAt($, dir, messages, id),
          // [SP_CTX_02_61] [SP_CTX_02_60] the host rows' records on their chain (rank 4, inside the queue's)
          readHostRows: () => s.hostrows.onChain(() => s.hostrows.read(), q),
          keepHostRows: (input, out) => keepHostRowsAt($, dir, input, out),
          // [SP_FOLD_02_01] the fold ledger on its chain (rank 4, inside the queue's)
          folds: foldPort(s.folds, q),
          // [SP_CTX_02_81] the register for the reload list; its items listed after the commit
          readResources: () => s.resources.onChain(() => s.resources.read(), q),
          reloaded: (keys, at) => reloadGiven($, dir, keys, at),
          debug: text => $.ui.log(text, { to: 'debug' }),
          // [SP_HELP_02_10] the clock's memory for SelectEdits, and selectedBatches
          clockMemory: () => memoryAt(clockMem, session),
          selected: batches => {
            applies.selected = batches
          },
        },
        e.messages,
      )
      if (wrote !== undefined && !next.signal.aborted) {
        applies.reported = wrote
        applies.line = line !== undefined ? { id: wrote, text: line } : undefined
      }
      return done
    })
    if ('messages' in outcome) {
      noteCopies(outcome.messages)
      // [SP_CTX_02_46] this process now reads originals + copies
      if (!next.signal.aborted) repairMem.compactedHere = session
    }
    return outcome
  }).catch(($, e, next) => {
    // Never let a failure fall through to a real, summarizing compaction:
    // answer at once, and record a failed batch in the background, in the
    // apply's folder.
    const out = compactionFailed(
      {
        dir: applies.dir ?? publishedDir(storage),
        reported: applies.reported,
        ...(applies.selected ? { selected: applies.selected } : {}),
        now: () => Date.now(),
        changeQueue: (dir, change) => changeOf(stores($, dir).queue)(change),
      },
      e,
      next.error.kind,
    )
    return 'pass' in out ? next(e) : out
  })

  // [SP_CTX_02_16] After any other tool call of the main loop: the alias line
  // of a call worth editing, then on a marked output the suggestion of the
  // size channel, a line of its own ([SP_CTX_02_37]; it only informs), then
  // the due reminders of the agent's own notes ([SP_CTX_02_33]). It never
  // changes the result itself; a failure only drops its line. The alias
  // chain, then the registry's chain, one after the other.
  on('tool.call', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId || done.deny !== undefined || String(e.tool).startsWith(OWN_TOOLS)) return done
    // [SP_CTX_02_57] ProbeMode: no aliases, tags or storage
    if (await isProbe($)) return done
    const facts = callFacts(e, done)
    if (!remindable(facts)) return done
    const lines: string[] = []
    const marked = wantsMark(facts)
    // [SP_CTX_01_07] the folder of the session the call ran in, taken now
    const alias = marked
      ? await storageNow($)
          .then(dir => chainOf($, 'aliases')(() => markAlias(aliasIO($, dir), facts)))
          .catch(() => undefined)
      : undefined
    // [SP_HELP_02_07] BigOutput: the `size` errands before any gate of the hint
    if (marked) await storageNow($).then(dir => (dir ? sizeErrands($, dir, 'output', facts.size) : undefined)).catch(() => undefined)
    const hint = marked ? await hintFor($).catch(() => undefined) : undefined
    lines.push(...callLines(marked, alias, hint))
    // [SP_CTX_02_75] the agent ended a stage of its plan
    const ended = planStageEnd({ tool: String(e.tool), input: e }, done)
    const advice = ended !== undefined ? await stageAdviceFor($, ended, facts.tool_use_id).catch(() => undefined) : undefined
    if (advice) lines.push(advice)
    lines.push(...(await dueLines($)))
    // [SP_CTX_02_16] R4, R6 and the journal in the background, queued only once the
    // lines are built: the result waits for neither (the reminders above share
    // the registry's chain with R4)
    afterCall($, String(e.tool), e as unknown as Record<string, unknown>, facts.tool_use_id!, done.isError === true, done.text)
    // [SP_CTX_02_83] a listed resource opened again
    if (done.isError !== true) noteReopen($, String(e.tool), e, facts.tool_use_id!)
    return withContext(done, lines)
  }).catch(($, e, next) => next(e))

  // [SP_CTX_02_39] The host's copies of instruction files and skill listings
  // in the main loop, answered from the decisions in force; every other
  // attachment (a `*_delta`, hook context) has no hook here. A failure keeps
  // the attachment.
  // [SP_CTX_02_53] [SP_CTX_02_57] Every attachment, any type and origin, only
  // counted: the host calls the mod's attachment hooks at all (NoteAttachment)
  on('prompt.attachment', async ($, e, next) => {
    if (await isProbe($)) probeCounts.attachments++
    else noteAttachment(caps)
    return next(e)
  }).catch(($, e, next) => next(e))
  on('prompt.attachment', { type: 'instructions' }, async ($, e, next) => {
    // [SP_CTX_02_57] ProbeMode: no storage
    if (await isProbe($)) return next(e)
    const a = await attachmentAnswer(attachMem, attachIO($), e)
    return 'keep' in a ? next(e) : a.text === null ? { text: null } : next({ ...e, text: a.text })
  }).catch(($, e, next) => next(e))
  on('prompt.attachment', { type: 'nested_memory' }, async ($, e, next) => {
    // [SP_CTX_02_57] ProbeMode: no storage
    if (await isProbe($)) return next(e)
    const a = await attachmentAnswer(attachMem, attachIO($), e)
    return 'keep' in a ? next(e) : a.text === null ? { text: null } : next({ ...e, text: a.text })
  }).catch(($, e, next) => next(e))
  on('prompt.attachment', { type: 'skill_listing' }, async ($, e, next) => {
    // [SP_CTX_02_57] ProbeMode: no storage
    if (await isProbe($)) return next(e)
    const a = await attachmentAnswer(attachMem, attachIO($), e)
    return 'keep' in a ? next(e) : a.text === null ? { text: null } : next({ ...e, text: a.text })
  }).catch(($, e, next) => next(e))

  // [SP_CTX_02_08] [SP_CTX_02_27] The next prompt of the person (or another
  // plugin) carries the session intro once, the report, the advice of an
  // unserved /compact request or WaitingAdvice of a marked block; each leaves only once that prompt has
  // entered. The host skips this hook for prompts the mod submits itself.
  on('prompt.submit', async ($, e, pass) => {
    // [SP_CTX_02_57] ProbeMode: no guide, advice or hint
    if (await isProbe($)) return pass(e)
    // [SP_CTX_02_77] CountEntry: a message that may be the person's, counted
    // before it goes on and once its row is in the session
    const next = (x: typeof e) => countEntry(flushState, e.origin?.kind, e.isMeta, () => pass(x))
    // [SP_CTX_02_52] a sweep of another process packed this session's storage
    const st = storage.state
    if (await needsRestore({ exists: path => $.fs.exists(path).catch(() => false) }, dirOf(st), 'reason' in st ? st.reason : undefined)) await prepareStorage($)
    // [SP_CTX_02_55] OBSERVE_LATER: before the report reads the tags and the boundary
    await observeLater($)
    const dir = await storageDir($)
    if (!dir) return next(e)
    const s = stores($, dir)
    return deliverReport({
      readQueue: s.queue.read,
      intro: async () => {
        const reg = await s.tags.cached()
        const text = introFor(reg, reg.state !== 'unreadable' && !reg.value.introduced ? await skillGuide($) : undefined)
        // [SP_ENV_02_10] the pointer to the environment's skill rides with the intro
        return text ? withPointer(text, await envPointerOf($)) : text
      },
      // [SP_CTX_02_54] no WaitingAdvice of a tool that refuses; the block stays marked
      advice: async () => (isPassed(caps) ? undefined : adviceFor(await s.tags.cached())),
      advised: async () => void (await changeOf(s.tags)(adviseWaiting)),
      inTurn: () => turns.inTurn,
      enter: context => (context.length ? next({ ...e, context: [...(e.context ?? []), ...context] }) : next(e)),
      markIntroduced: async () => void (await changeOf(s.tags)(withIntroduced)),
      // [SP_CTX_02_08] DeliverReport's write once the prompt entered: the
      // report, the optimization request and the loop guard, on the queue's
      // chain, in the storage the prompt's delivery read
      settle: async done => void (await updateOf(s.queue)(q => settledQueue(q, done))),
      // [SP_CTX_02_37] the turn channel, between turns only
      suggestion: () => suggestionFor($, dir),
      // [SP_HELP_02_09] ColdVerdict, between turns only; [SP_HELP_02_07] a new one fires the `cold` errands
      cold: async () => {
        if (await coldVerdictAt($, dir)) await errandsOn($, dir, { kind: 'cold', idle: false })
      },
      // [SP_HELP_02_08] the block in the prompt's hidden context
      block: blockPort($, dir),
      // [SP_CTX_02_82] the list after the host's own compaction
      whole: {
        text: async () => {
          const read = await s.resources.cached()
          return read.state !== 'unreadable' && read.value.whole ? wholeText(read.value, await projectRoot($)) || undefined : undefined
        },
        delivered: async () => {
          const at = Date.now()
          let keys: string[] = []
          await updateOf(s.resources)(reg => {
            const out = wholeDelivered(reg, at)
            keys = out?.keys ?? []
            return out?.reg
          })
          if (keys.length) reloadGiven($, dir, keys, at, 'host')
        },
      },
    })
  }).catch(($, e, next) => countEntry(flushState, e.origin?.kind, e.isMeta, () => next(e)))
}
