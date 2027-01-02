# Rules: structure of the hook modules

Where shared logic lives in `mods/*/hooks/`. Origin: code audit PL_AUD_CTX, phase 3 (CF-3, CF-4, CF-5); STRUCT-02 — code audit PL_AUD2_CTX (CF2-30); STRUCT-03 — PL_CTX phase 47 (reflection, 2026-10-21).

## Contents

- [STRUCT-01](#STRUCT-01) (should) — Give each row predicate and shared literal one home
- [STRUCT-02](#STRUCT-02) (should) — Keep decisions out of register.ts: a branch over state goes into a ports module with a test
- [STRUCT-03](#STRUCT-03) (should) — Take every folder the mod derives from the session from `projectRoot($)`, never from `$.session.cwd()`
- [STRUCT-04](#STRUCT-04) (should) — Give the handoff seed every input and output a change adds to the apply
- [STRUCT-05](#STRUCT-05) (should) — Let a tool that keeps the main conversation's state refuse a subagent's call
- [STRUCT-06](#STRUCT-06) (should) — Name every limit a tool puts on the agent's input in the tool's schema, not only in its refusal
- [STRUCT-07](#STRUCT-07) (should) — Let a tool's answer name the state a call carried over, with its values, not only a count
- [STRUCT-08](#STRUCT-08) (should) — Name a mod's own tools by their full host names in a text the agent reads where no call of them stands before it
- [STRUCT-09](#STRUCT-09) (should) — Key a dictionary by a name an agent or a person writes only in a `Map` or a null-prototype object

## STRUCT-01 — Give each row predicate and shared literal one home (should)  {#STRUCT-01}

**Applies to:** `mods/*/hooks/**` — row predicates and texts the host matches on.

A predicate over conversation rows (distinctive, thinking-only, merged call row) or a text the host matches on (a `<system-reminder` prefix, a marker) is defined once, in the pure module that owns that concept, and imported everywhere else; no module keeps its own copy.

**Check:** none — on 2026-12-22 the developer agreed not to build one (`task_20261222_151259_rule-checks`); the review reads for it.

### Why
Copies drifted: handoff.ts had its own reminder prefix and missed reminders with attributes (NO_SUMMARY), and notes.ts and tags.ts rebound merged call rows differently, so a pin was lost where a note survived (CF-4, CF-5).

### Examples

**Correct:**
```ts
// mods/context-editor/hooks/handoff.ts — predicates and frames from the rows kernel
import { apiBlocks, DOCUMENT_FRAME, errorText, isBlankRow, isPlainUserRow, modText, resultsOf, squash, totalChars } from './rows'
```

**Incorrect:**
```ts
// a module-local copy of a host-matched prefix
const REMINDER = '<system-reminder>'   // misses `<system-reminder attr=…>`
```

**Provenance:** `task_PL_AUD_CTX` Ф3+Ф4 (CF-3…CF-5) and Ф9 (CF-17, `hooks/rows.ts`), full text: `git show 1e653e7^:.dev_flow/tasks/task_PL_AUD_CTX.md`; CLAUDE.md «Ports pattern» (`hooks/rows.ts`).

## STRUCT-02 — Keep decisions out of register.ts: a branch over state goes into a ports module with a test (should)  {#STRUCT-02}

**Applies to:** `mods/*/hooks/register.ts` and the ports module that owns the concept — any new `if`/route/verdict in a hook body.

`register.ts` binds ports to `$` and orders hook steps; a decision over mod state (a verdict, a gate, a path rule, a counter that turns into a result) is a pure function in the module that owns the concept, called from the hook and covered by a `tests/*.test.ts` case.

**Check:** none — on 2026-12-22 the developer agreed not to build one (`task_20261222_151259_rule-checks`); the review reads for it.

### Why
Audit 20261011 moved this logic out (CF-19, `register.ts` 1249 → 910 lines); phases 32–46 put verdicts, probe counters and the archive path rule back (910 → 1772 lines), and none of it is reachable from a test (audit 20261017: ARCH-1, TST-1…TST-3, TST-8).

### Examples

**Correct:**
```ts
// mods/context-editor/hooks/register.ts (the session.compact hook) — the hook binds, the decision lives in compaction.ts
await observeCompaction({ hostId: () => peekHostId(hostId), /* … ports … */ }, e, done)
```

**Incorrect:**
```ts
// mods/context-editor/hooks/register.ts (ownCompact) — a verdict decided in the binding file
if (caps.ownSeen === seen) { noteCommandUnseen(caps); void mergeCaps($, 'live') }
```

**Provenance:** [PL_AUD2_CTX](../audit/context-editor_20261017_101904.plan.md) CF2-30 (audit 20261017_101904); PL_CTX_DEC_01; earlier CF-19 in [PL_AUD_CTX](../audit/context-editor_20261011_182951.plan.md).

## STRUCT-03 — Take every folder the mod derives from the session from `projectRoot($)`, never from `$.session.cwd()` (should)  {#STRUCT-03}

**Applies to:** `mods/*/hooks/**` — any path built from the session's directory: archives, the base of relative paths, a file another process reads back.

A folder the mod derives from the session comes from `projectRoot($)` in `register.ts` (`$.session.root()`); no module calls `$.session.cwd()`, which follows the agent's shell `cd`, also in a subagent's events.

### Why
After `cd docs` an apply archived originals into `docs/.claude/context-editor/`; after `cd ext_repos/rea` a subagent's cut results were archived into an external clone, hidden from `git status` by the folder's own `.gitignore` (PL_CTX phase 47, SP_CTX_DEC_45).

### Examples

**Correct:**
```ts
// mods/context-editor/hooks/register.ts — archiveRoot
const project = await projectRoot($)
```

**Incorrect:**
```ts
const cwd = await $.session.cwd().catch(() => undefined)   // moves with the agent's `cd`
```

**Provenance:** [context_editor.p47.plan.md](../../docs/context_editor.p47.plan.md) (PL_CTX_P47), [SP_CTX_DEC_45](../../docs/context_editor.decisions-21.sp.md#SP_CTX_DEC_45); live probe on 2.1.306, its protocol not kept; [task_C_CTX](../tasks/task_C_CTX.md) block «фаза 47» (claude-session-a477d71d). The sections named here: `git show 76c87c2:.dev_flow/tasks/task_C_CTX.md`.

## STRUCT-04 — Give the handoff seed every input and output a change adds to the apply (should)  {#STRUCT-04}

**Applies to:** `mods/*/hooks/**` — a change of `applyEdits`, of what `handleCompaction` passes to it or hands on after it.

`buildSeed` and `carryRegistries` in `handoff.ts` run the same apply as `handleCompaction`. An option the compaction starts passing to `applyEdits`, or a result it starts handing to the registry step (tags, notes, aliases, the journal), goes into the seed path in the same change, with a test on the carried registry.

### Why
PL_FOLD phase 3 stamped an applied collapse with `kept` only in `compaction.ts`; in a handoff the pin and the state slot a collapse went around were lost in the new session (pre-commit review, round 1, `must`). Phase 2 needed the same second step for the fold ledger.

### Examples

**Correct:**
```ts
// handoff.ts — buildSeed
batch: batch.map(e => (applied.kept.has(e) ? { ...e, kept: applied.kept.get(e)! } : e)),
```

**Incorrect:**
```ts
// compaction.ts only; carryRegistries still reads s.edits without the stamp
const done = edits.filter(...).map(e => (applied.kept.has(e) ? { ...e, kept: applied.kept.get(e)! } : e))
```

**Provenance:** [context_folds.plan.md](../../docs/context_folds.plan.md) (PL_FOLD_P3), [SP_FOLD_02_04](../../docs/context_folds.sp.md#SP_FOLD_02_04) note (g); `task_C_FOLD` (git `76c87c2`, claude-session-90e21609), 2026-11-14.

## STRUCT-05 — Let a tool that keeps the main conversation's state refuse a subagent's call (should)  {#STRUCT-05}

**Applies to:** `mods/*/hooks/**` — a plugin tool (`$.tool.register`) whose call changes state of the main conversation or the session: its context, its plan, its view.

A plugin's MCP tool is offered to subagents too, and its description invites any agent to call it. When the tool's state belongs to the main agent, the hook that answers it refuses a call whose event carries `agentId` (a subagent's) with `{ deny }` and its own code, before any change. A tool may give a subagent operations over state of its own (`session_view`: a subagent's own plan, PL_SESS phase 17); the refusal then covers every operation that changes the main agent's state, and the subagent's operations write none of the main agent's plan, items, offers, maps or layout (shared bounds such as `MAX_NOTES` aside).

### Why
context-editor refuses a subagent's `context_*` calls (`register.ts`, «a subagent's context cannot be edited»); the first version of `session_view` (PL_SESS phase 1) took a subagent's `op plan` as the keeper's, so a general-purpose subagent following the tool's description could replace the main agent's plan (review of phase 1, S1; [C_SESS_DEC_02](../../docs/session_view.core.concept.md#C_SESS_DEC_02): the main agent is the keeper).

### Examples

**Correct:**
```ts
// mods/visual/hooks/session/tool.ts — runOp: a subagent keeps only its own plan (SP_SESS_02_29)
const sub = typeof input.agentId === 'string'
const spec = sub ? AGENT_OPS.get(name) : OPS.get(name)   // plan, stage, note over the subagent's own plan
if (sub && !spec && OPS.has(name)) return refusalText(shown, refused('NOT_KEEPER', `${shown} belongs to the main agent`, '…'))
```

**Incorrect:**
```ts
on('tool.call', { tool: 'mcp__visual__session_view' }, async ($, e, next) => ({ result: await apply(e) }))   // a subagent's call changes the main plan
```

**Provenance:** [session_view.p01.plan.md](../../docs/session_view.p01.plan.md) (PL_SESS_P1), [SP_SESS_02_01](../../docs/session_view.core.sp.md#SP_SESS_02_01) and code `NOT_KEEPER` of [SP_SESS_01_09](../../docs/session_view.core.sp.md#SP_SESS_01_09); [task_20261125_093011_session-view](../tasks/task_20261125_093011_session-view.md) block «implement — PL_SESS фаза 1» (claude-session-9e215f88), 2026-11-30; earlier the same guard in context-editor `register.ts` (`context_*`, `context_helper`). The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261125_093011_session-view.md`.

## STRUCT-06 — Name every limit a tool puts on the agent's input in the tool's schema, not only in its refusal (should)  {#STRUCT-06}

**Applies to:** `mods/*/hooks/**` — the input schema and description of a plugin tool (`$.tool.register`) and the checks that answer its call.

A length, count or range the tool checks on what the agent sends goes into the field's `description` (or the tool's description), interpolated from the constant the check uses, so the agent sees it before the call. A limit that has no function of its own is advice there, not a refusal. Do not rely on `maxLength` alone: whether the host enforces it is unknown, and a host refusal would drop the whole call with a generic error.

### Why
`context_edit` refused a `summary` over MAX_TEXT that its schema never named: in 4sharedFlutter 8 refusals in 4 sessions (2026-11-25…12-03), each a task card resent shorter, one extra round-trip per task close ([SP_CTX_DEC_47](../../docs/context_editor.decisions-21.sp.md#SP_CTX_DEC_47)).

### Examples

**Correct:**
```ts
// mods/context-editor/hooks/tools.ts — EDIT_SCHEMA
const TEXT = { type: 'string', description: `Recommended: at most ${ADVISED_TEXT} chars; it stays in every later request.` }
```

**Incorrect:**
```ts
summary: { type: 'string' }   // while checkShape refuses `summary is too long (max 8000 chars)`
```

**Provenance:** task `task_20261203_152135_summary-limit` (fix), [SP_CTX_DEC_47](../../docs/context_editor.decisions-21.sp.md#SP_CTX_DEC_47).

## STRUCT-07 — Let a tool's answer name the state a call carried over, with its values, not only a count (should)  {#STRUCT-07}

**Applies to:** `mods/*/hooks/**` — the answer text of a plugin tool (`$.tool.register`) whose call replaces state and keeps part of the earlier state.

When a call keeps part of what was there before (statuses, attempts, items), the answer names each kept entry with the value it kept, e.g. `kept from the earlier plan with their status: a done, b running`. A bare count (`5 kept`) lets the agent read the word as "kept the definitions" and act on a state it does not know it has.

### Why
In 4sharedFlutter (2026-12-03) the keeper declared the plan of a new task and got `6 stages (5 kept from the earlier plan)`; it read "kept" as kept stage definitions, not statuses, and worked on with five stages already done until a refusal two calls later ([C_SESS_DEC_27](../../docs/session_view.core.concept.md#C_SESS_DEC_27), [SP_SESS_DEC_33](../../docs/session_view.core_decisions.sp.md#SP_SESS_DEC_33)).

### Examples

**Correct:**
```ts
// mods/visual/hooks/session/keeper.ts — opPlan
const statuses = keptStages.length === 0 ? '' : ` with their status: ${keptStages.map(st => `${st.id} ${st.status}`).join(', ')}`
```

**Incorrect:**
```ts
summary: `plan rev ${rev}: ${counted(stages.length, 'stage')} (${kept} kept from the earlier plan)`
```

**Provenance:** task `task_20261203_160950_new-task-stages` (fix), [SP_SESS_DEC_33](../../docs/session_view.core_decisions.sp.md#SP_SESS_DEC_33).

## STRUCT-08 — Name a mod's own tools by their full host names in a text the agent reads where no call of them stands before it (should)  {#STRUCT-08}

**Applies to:** `mods/*/hooks/**` — texts a mod puts before the agent at a point where the conversation holds no call of the mod's tools: the hidden context of a prompt, a suggestion line (the agent may not have opened the skill that gives the prefix rule), an intro after a compaction, the row or report standing where an apply removed the agent's own calls.

At such a point name the tool as the host lists it, `mcp__<plugin>__<name>` (from the module's prefix constant, e.g. `OWN_TOOLS`), at least in every call example and in one sentence that gives the prefix rule; elsewhere a short name may stay. The host registers a plugin's tool only under the full name, and the model copies the name from the text it read last.

### Why
context-editor's guide, INTRO_TEXT, trace row and apply report named `context_tag`, `context_list` bare: in 18 sessions (host 2.1.325–2.1.341, 2026-11-14…12-11) the agent's first call after the session's start or after an apply went to `context_tag` and failed with `No such tool available`, though the tool was in every request's list ([SP_CTX_02_27](../../docs/context_editor.stages.sp.md#SP_CTX_02_27), [SP_CTX_02_64](../../docs/context_editor.curation.edits.sp.md#SP_CTX_02_64)). The visual mod's texts name `session_view tool (mcp__visual__session_view)` and had no such failure.

### Examples

**Correct:**
```ts
// mods/context-editor/hooks/stageadvice.ts (StageEndText), hooks/hints.ts (SuggestionText)
`… can become one stage record. Call ${OWN_TOOLS}context_edit with ${JSON.stringify(call)}, then end the turn …`
```

**Incorrect:**
```ts
'At the start of a logical stage call context_tag with {"tags":[{"op":"open","stage":"<name>"}]}'
```

**Provenance:** task `task_20261211_130524_bare-tool-names` (fix), [SP_CTX_02_27](../../docs/context_editor.stages.sp.md#SP_CTX_02_27).

## STRUCT-09 — Key a dictionary by a name an agent or a person writes only in a `Map` or a null-prototype object (should)  {#STRUCT-09}

**Applies to:** `mods/*/hooks/**` — every lookup table whose keys come from outside the code: names of values, tools, agents, records read from a file or a tool input.

Hold such a table in a `Map`, or in an object made by `Object.create(null)` (a parsed JSON object copied into one); read a plain object literal of fixed keys only with `Object.hasOwn`. A plain `{}` read as `obj[name]` answers an inherited member for `constructor`, `toString`, `hasOwnProperty`, and `obj['__proto__'] = v` sets the prototype instead of a record, which `JSON.stringify` then drops.

### Why
named-values' session space held `values` and `reserved` as plain objects: valid value names such as `constructor` and `toString` resolved to `NV_SPACE_UNREADABLE`, Reserve of a free `toString` answered `NV_CAPTURE_BUSY`, and a captured `__proto__` vanished from `space.json` (review round 15 of PL_NVAL phase 3, finding M1, 2026-12-12).

### Examples

**Correct:**
```ts
// mods/named-values/hooks/space.ts
const records = <T>(from?: Record<string, unknown>): Record<string, T> => Object.assign(Object.create(null) as Record<string, T>, from)
const skip = new Set(Object.hasOwn(UNEXPANDED_FIELDS, tool) ? UNEXPANDED_FIELDS[tool] : [])
```

**Incorrect:**
```ts
const doc = { values: {}, reserved: {} }
const cur = doc.values[name] // `constructor` → Object
```

**Provenance:** task `task_20261212_085424_named-values` (review round 15, M1), [SP_NVAL_01_04](../../docs/named_values.storage.sp.md#SP_NVAL_01_04). The round named here: `git show 76c87c2:.dev_flow/tasks/task_20261212_085424_named-values.md`.
