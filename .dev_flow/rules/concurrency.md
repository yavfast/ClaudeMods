# Rules: concurrency in hook modules

Hook work runs on `serial()` chains and across awaits while the host may switch the session (`/clear`, `/resume`) or abandon a handler. Origin: code audit PL_AUD_CTX, phases 1–2 (CF-1, CF-2).

## CONC-01 — Take the storage folder once per operation (should)  {#CONC-01}

**Applies to:** `mods/*/hooks/**` — any hook work that reads or writes the session storage across an `await` or a chain turn.

A piece of work resolves the session's storage folder once, at the event that started it, and passes that `dir` to every read and write (`stores($, dir)` in `register.ts`; the older `*At(dir)` helpers such as `writeBoundaryAt`, `updateQueueAt`); it never reads a module-global folder after an `await`.

### Why
A session switch between the event and the chain turn moved writes into the new session's folder or into `<cwd>/undefined/` (CF-1, live run of phase 1, its protocol not kept).

### Examples

**Correct:**
```ts
// mods/context-editor/hooks/register.ts (queueIO) — the port gets `dir` from its caller
function queueIO($: EngineInterface, dir: string): QueueIO {
  const q = stores($, dir).queue
  return { readQueue: q.read, writeQueue: q.write, quarantine: q.quarantine, queuePath: q.path }
}
// mods/context-editor/hooks/personcompact.ts (personCompact) — the folder taken at the event
await io.updateQueueAt(st.dir)(q => { /* … */ })
```

**Incorrect:**
```ts
await io.readTags()
const q = stores($, publishedDir(storage)).queue   // folder read again after an await
```

**Provenance:** `task_PL_AUD_CTX` Ф1+Ф2 (CF-1), full text: `git show 1e653e7^:.dev_flow/tasks/task_PL_AUD_CTX.md`; live run of phase 1, its protocol not kept.

## CONC-02 — Commit side effects only after the last abort check (should)  {#CONC-02}

**Applies to:** `mods/*/hooks/**` — handlers the host may abandon (`session.compact`, anything under a host budget).

A handler the host may abandon (`session.compact`, anything under a host budget) computes every change first and writes only after checking `isAborted()` right before each write; a write that turns out to follow an abort is put back.

### Why
An abandoned apply committed tags, aliases, boundary and journal for rows the host never kept (CF-2).

### Examples

**Correct:**
```ts
// mods/context-editor/hooks/compaction.ts (handleCompaction)
const aliasesWritten = aliases && !io.isAborted() ? await io.writeAliases(aliases.next).then(() => true, () => false) : false
// …
if (io.isAborted()) {
  await putBack()
  return undefined
}
```

**Incorrect:**
```ts
await io.writeTags(tags.registry)      // written before the abort check
if (io.isAborted()) return ABANDONED   // the tags stay for rows the host dropped
```

**Provenance:** `task_PL_AUD_CTX` Ф1+Ф2 (CF-2), full text: `git show 1e653e7^:.dev_flow/tasks/task_PL_AUD_CTX.md`.

## CONC-03 — Serialize a compare-and-set of shared process memory across awaits, and keep long waits out of it (should)  {#CONC-03}

**Applies to:** `mods/*/hooks/**` — module memory that several hook calls read, compare and replace (a "last build", a cache, a counter) with an `await` between the read and the write.

Work that reads shared module memory, awaits, and then replaces that memory from what it read runs one call at a time: every call joins one promise chain of that memory (`chain = chain.then(run, run)`, the chain kept alive with `.catch`), so each compares with the last finished call. Inside the chain stay only short waits on host calls (`$.fs`, `$.process` with a bound); a step that may wait long — a source command, a lock poll, a model call — runs before the call joins the chain, because a wait on the module's own promise counts against the hook's time budget (`NextBudget` of the host types: only waits on `next` and `$` calls are free).

### Why
Parallel tool calls built the masking set of named-values at once: a build that listed the session folder earlier finished later and replaced the newer build's `prev`, so a hidden value created between the two listings and deleted before the next build never reached `retired` and came back unmasked (round 17, F1, reviewer's probe). The queue that fixed it made a build wait for a build blocked in a source command — counted against the hook's own 10 s budget (round 18, N1).

### Examples

**Correct:**
```ts
// mods/named-values/hooks/mask.ts — every build of one MaskMemory joins its chain
export function maskSet(d: MaskDeps): Promise<Pair[]> {
  const run = d.mm.chain.then(() => build(d), () => build(d))
  d.mm.chain = run.catch(() => undefined)
  return run
}
```

**Incorrect:**
```ts
const pairs = await readEverything()   // two calls interleave here
mm.prev = pairs                         // the later one replaces the newer one's state
```

**Provenance:** [task_20261212_085424_named-values](../tasks/task_20261212_085424_named-values.md), Review Rounds 17 (F1) and 18 (N1). The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261212_085424_named-values.md`.
