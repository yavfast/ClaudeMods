# Rules: negative sweep of a specification

Questions the Negative sweep of the specification phase asks in this project beyond the shipped six, each grown from a behaviour that still reached a specification through an upstream escalation (dev-flow, experience capture, Sweep gaps). Origin: transition checkpoint of task_20261218_103808_guarded-steps-mod (plan PL_NEXT, 2026-12-18).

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

**Provenance:** [task_20261218_103808_guarded-steps-mod](../tasks/task_20261218_103808_guarded-steps-mod.md) (plan PL_NEXT: escalation 15:13, Review Rounds 1–3 (план)); section that lacked the answer — SP_NEXT lang §01_03 before DEC_17; section that now gives it — lang §01_03 and §02_06 «Задачі й залежні».
