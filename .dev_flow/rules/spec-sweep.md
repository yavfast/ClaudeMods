# Rules: negative sweep of a specification

Questions the Negative sweep of the specification phase asks in this project beyond the shipped six, each grown from a behaviour that still reached a specification through an upstream escalation (dev-flow, experience capture, Sweep gaps). Origin: transition checkpoint of task_20261218_103808_guarded-steps-mod (plan PL_NEXT, 2026-12-18).

## Contents

- [SPEC-01](#SPEC-01) (should) — Say what each construct of an input's language evaluates to, values of unfinished work included, and in what order they settle
- [SPEC-02](#SPEC-02) (should) — Say what happens when another decider overrides a verdict the spec records and later relies on
- [SPEC-03](#SPEC-03) (should) — Say which failures of the host that runs an input's code the input sees as its own errors, and which stop it
- [SPEC-04](#SPEC-04) (should) — Say what bounds the work of each output the spec builds from a value the input sizes, and what the output says at the bound
- [SPEC-05](#SPEC-05) (should) — Name a host tool in a spec's contract or example only after checking that the sessions it targets list it
- [SPEC-06](#SPEC-06) (should) — Name the probe or run behind each host behaviour a contract relies on, or mark it as an assumption with the probe that settles it

## SPEC-01 — Say what each construct of an input's language evaluates to, values of unfinished work included, and in what order they settle (should)  {#SPEC-01}

**Applies to:** the specification phase, for an input written in a language the spec admits (a script, a template, an expression), whole or as a subset of an existing one.

When a specification admits a language as input, give for every construct its table lists the value it evaluates to, not only its syntax; for constructs that stand for unfinished work (promises, tasks, pending calls, futures) say what their value is before and after it completes, what waits on what, in what order the waiting parts resume, what a returned unfinished value becomes, and what happens when parts wait on each other; where the spec follows an existing language, say where its order may differ from that language.

### Why
SP_NEXT listed `async function` and async arrows in its language table but defined only the value of a tool call; the plan phase found that `Promise.all(files.map(async f => …))` would put the functions' results into the array «as is» (escalation, DEC_17). The fix then took three review rounds of the plan: a returned pending value and `Promise.all` as a value (round 1, must), `await` read two ways and no order rule (round 2, must), a false claim that the order matches JavaScript (round 3).

### Examples

**Correct:**
```
§01_03 TaskValue: an async call runs to its first await and gives a TaskValue; a returned CallValue is adopted;
Promise.all gives a TaskValue; §02_06: dependents in registration order, depth first; WAIT_CYCLE for a cycle;
the order of calls of different tasks may differ from JavaScript — the script orders them by await
```

**Incorrect:**
```
§01_02: «async function, async arrows» in the language table; §01_03 defines only CallValue
```

**Provenance:** [task_20261218_103808_guarded-steps-mod](../tasks/task_20261218_103808_guarded-steps-mod.md) (plan PL_NEXT: escalation 15:13, Review Rounds 1–3 (план)); section that lacked the answer — SP_NEXT lang §01_03 before DEC_17; section that now gives it — lang §01_03 and §02_06 «Задачі й залежні». The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261218_103808_guarded-steps-mod.md`.

## SPEC-02 — Say what happens when another decider overrides a verdict the spec records and later relies on (should)  {#SPEC-02}

**Applies to:** the specification phase, for a component that answers a permission or policy question and keeps its answer for a later step (a hook's verdict, a cached check, a flag set at one event and read at another).

When the spec records a verdict and a later step reads it, name every decider that can change the verdict after it is recorded — the host keeping its own verdict above a plugin's, a plugin above in the same chain, an organization ceiling — and say which verdict the record holds then and what the later step does with it. Record the verdict that will be applied, or say why the difference is harmless.

### Why
SP_NEXT's Check raised a step's verdict to `allow` in auto mode and Receipt later classed an error under `allow` as the tool's own error; the host keeps its own verdict for a person's `ask` rule, so the host's refusal could be caught by the script (review of PL_NEXT phase 1, round 1, finding A; escalation → DEC_18). Round 2 found the same gap for a plugin above Check (W1).

### Examples

**Correct:**
```
§02_03 Check raises only a bare ask (no rule, setting, hook, plugin, ceiling; tool not in PERSON_TOOLS):
the recorded verdict is the one the host applies, unless a plugin above changes it (§03_03 names both directions)
```

**Incorrect:**
```
§02_03 Check: auto + judged + not deny → allow; Receipt: error AND verdict ≠ allow → refusal
```

**Provenance:** [task_20261218_103808_guarded-steps-mod](../tasks/task_20261218_103808_guarded-steps-mod.md) (implement, phase 1 PL_NEXT: Review Rounds 1–2 (фаза 1), escalation 17:34); section that lacked the answer — SP_NEXT hooks §02_03 and §02_05 before DEC_18; section that now gives it — hooks §02_03 (Bare), §02_05 («Відмова»), umbrella §03_03 and DEC_18. The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261218_103808_guarded-steps-mod.md`.

## SPEC-03 — Say which failures of the host that runs an input's code the input sees as its own errors, and which stop it (should)  {#SPEC-03}

**Applies to:** the specification phase, for an input written in a language the spec admits that an implementation evaluates on a host (a script, a template, an expression).

When the spec lists the errors an input's code can catch, also say what happens when evaluating the input makes the host fail — a conversion the host runs, a stack or a size the host runs out of, an exception of a host object the language reaches, a defect of the evaluator itself: which of them the input's own error handling gets (as which error, at which position), which end the run with a verdict of their own, and which pass by the input.

### Why
SP_NEXT lang §02_06 listed the runtime errors a script catches (the TypeError and RangeError of its limits, the SyntaxError of `JSON.parse`) but not a host error raised by the interpreter's own conversions or a host stack run out: `'' + <a deeply nested array>` escaped `advance()` past the script's `catch` (review of PL_NEXT phase 3, round 1, W3); the fix took a second round for the line the error names and for defects of the interpreter or of a port object (round 2, N1, N2).

### Examples

**Correct:**
```
§02_06: any host error raised while the interpreter runs the script's code — a conversion, a host stack run out,
a defect of the interpreter or of a port object — is a script error of its kind with the line where it arose;
only the interpreter's explicit invariant checks and the stops pass by
```

**Incorrect:**
```
§02_06: runtime errors — TypeError, ReferenceError, RangeError (MAX_STRING_CHARS, MAX_ITEMS, MAX_DEPTH),
SyntaxError of JSON.parse … — the script catches them
```

**Provenance:** [task_20261218_103808_guarded-steps-mod](../tasks/task_20261218_103808_guarded-steps-mod.md) (implement, phase 3 PL_NEXT: Review Rounds 1–2 (фаза 3), escalation 10:19); section that lacked the answer — SP_NEXT lang §02_06 «Помилки під час виконання» before phase 3; section that now gives it — the same paragraph after review round 2. The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261218_103808_guarded-steps-mod.md`.

## SPEC-04 — Say what bounds the work of each output the spec builds from a value the input sizes, and what the output says at the bound (should)  {#SPEC-04}

**Applies to:** the specification phase, for an output — a text, a serialized form, a count — that an implementation builds from a value whose size or shape the input controls (a script's value, a log argument, a tool input).

When the spec asks for such an output, also say what bounds the work of building it — the size built, the nodes walked — and what the output says when the bound is hit; an exact count or a whole serialization of a value with shared parts can grow exponentially with the input that made it.

### Why
SP_NEXT §02_07 asked for the exact number of characters cut from a returned text whose value and log lines a script builds; `x = [x, x]` forty times makes a text of 2^40 leaves, so neither the log line nor the count could be built in bounded time (review of PL_NEXT phase 3, P6; decided in phase 4). The JSON walk of a `tools.<name>` input had the same gap and was flagged under PERF-02 (review of PL_NEXT phase 4, round 1, finding 1).

### Examples

**Correct:**
```
§02_07: a log line and a value that is not a string are built to MAX_RETURN_CHARS + 1 characters; when a cut part
was built only to its bound, CUT reads `[… at least {m} more characters cut]`
```

**Incorrect:**
```
§02_07: a text longer than MAX_RETURN_CHARS is cut from the end of the value, with the line `[… {m} more characters cut]`
```

**Provenance:** [task_20261218_103808_guarded-steps-mod](../tasks/task_20261218_103808_guarded-steps-mod.md) (implement, phase 4 PL_NEXT: Notes P6 of the plan, Review Rounds 1–2 (фаза 4)); section that lacked the answer — SP_NEXT hooks §02_07 and lang §03_02 before phase 4; section that now gives it — hooks §02_07 (the bound of the build, CUT `at least`) and the `tools.<name>` row of lang §03_02. The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261218_103808_guarded-steps-mod.md`.

## SPEC-05 — Name a host tool in a spec's contract or example only after checking that the sessions it targets list it (should)  {#SPEC-05}

**Applies to:** the specification phase, for a contract, an example or a text for the agent that calls a host tool by its name (`Grep`, `Glob`, `Read`, a deferred tool) in a session the spec targets — the main conversation, a subagent, the terminal, stream-json.

When the spec names such a tool, check that the sessions it targets list it (`$.tool.list()`, the environment's inventory of the session's tools) and say what happens where it is absent; the set of built-in tools differs by host version, surface and session kind.

### Why
SP_NEXT lang §02_11 asked for a skill example `tools.Grep` → `tools.Read` → `tools.Edit`; the main sessions of hosts 2.1.337–2.1.352 on this machine have no `Grep` or `Glob` (plugin-hooks 201), so the example would have stopped every plan with NO_TOOL. The gap surfaced only while the skill was written (PL_NEXT phase 7).

### Examples

**Correct:**
```
§02_11: the same edit in several files (search through `$` → `tools.Read` → `tools.Edit`: the main session of host
2.1.352 has no `Grep` or `Glob`); the skill says a tool the session does not list stops the plan (NO_TOOL)
```

**Incorrect:**
```
§02_11: the same edit in several files (`tools.Grep` → `tools.Read` → `tools.Edit`)
```

**Provenance:** [task_20261218_103808_guarded-steps-mod](../tasks/task_20261218_103808_guarded-steps-mod.md) (implement, phase 7 PL_NEXT: Activity — Upstream Escalation 12:47); section that lacked the answer — SP_NEXT lang §02_11 before phase 7; section that now gives it — the same section after phase 7. The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261218_103808_guarded-steps-mod.md`.

## SPEC-06 — Name the probe or run behind each host behaviour a contract relies on, or mark it as an assumption with the probe that settles it (should)  {#SPEC-06}

**Applies to:** the specification phase, and a fix or a review that changes a specification, a project skill or `CLAUDE.md`, for a sentence that tells what the host does — how it ends a step, what reaches a hook, what form its rows have, what the person's answer gives, what order plugins take — and that a contract or later work relies on.

Write next to such a sentence the probe or live run that showed it, on which host version and surface. When nothing showed it yet, write it as an assumption, name the probe that will settle it and the plan phase that runs it, and keep the code on the side that fails safe until then. State the behaviour no wider than the runs: the cases, hosts and surfaces they covered. Take the form of the host's rows from what it wrote (transcripts, the mod's archives), never from a row made by hand. Cite a run or a session as proof only after checking that it would have come out otherwise without the behaviour: replay its events through the code before the change.

### Why
SP_NEXT hooks §02_04 said that when a `turn.step` hook had given its chunks and then failed, «хост закінчує крок як є»; no run had shown it. The live probe px-a showed the opposite: without a step result from the `.catch` the host asks the model again and breaks the `tool_use`/`tool_result` pair. Three more host sentences there were wider than their runs.

On 2026-12-22 a fix of context-editor added two: a loss of the person's message «reproduced» on a hand-made row with two results, a form the transcripts never have, and «the copy of a host row is always `plugin`», probed with a skill only, while a subagent's report keeps `peer`. The fix of the review then cited a run as proof of a new skip although its events came in an order where the skip changes nothing (round 2, N2).

### Examples

**Correct:**
```
§02_04: if the hook gave chunks, the .catch gives the rest and returns the step's result; the host ends the step as
given (live probes px-c — after all four chunks, px-e — after two; CLI 2.1.347, stream-json)
```

**Incorrect:**
```
§02_04: if the hook gave chunks, the host ends the step as is
§02_60: the copy of a host row always has the origin plugin   (the probe had a skill, no subagent's report)
§02_60: with the skip of door queue the record lived on (run s5)   (the replay of s5 without the skip gives the same record)
```

**Provenance:** [task_20261218_103808_guarded-steps-mod](../tasks/task_20261218_103808_guarded-steps-mod.md) (implement, phase 8 PL_NEXT: Activity — Upstream Escalation 13:23; Review Rounds «1 (фаза 8)», F4, F5, F8); section that lacked the answer — SP_NEXT hooks §02_04 before phase 8; section that now gives it — the same section after phase 8. The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261218_103808_guarded-steps-mod.md`.
