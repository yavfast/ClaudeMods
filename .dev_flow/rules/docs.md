# Rules: design documents in `docs/`

How a change of a rule stays consistent across the concept, the specification and the glossary, and how a plan records a live check. Origin: transition checkpoint of task_20261212_085424_named-values (review of SP_NVAL, 2026-12-12).

## DOC-01 — Align every statement of a changed rule in the same edit (should)  {#DOC-01}

**Applies to:** `docs/**` — concepts, specifications, the glossary; phases concept, spec, review fixes, propagate.

When an edit widens, narrows or adds an exception to a rule of a concept or a specification, search both documents and the glossary for every statement of that rule and of its opposite (its key terms, its ID, the invariant it serves) and align them in the same edit; a fix that changes one statement and leaves the others is not done. A rule is also stated without its words: in a state diagram's edges, in a field's description, in a row of another document that sums it up — look there too.

### Why
In the review of SP_NVAL the same defect class came back twice: round 2 found the old permission rule still stated in two sentences after round 1 had fixed it elsewhere (F1, recurrence 2); round 6 found that a new rule for the masking memory contradicted the concept's «Видимі значення мод не маскує» (V1). Each cost one more review round.

### Examples

**Correct:**
```
widen DEC_02 to «every call whose input the mod changed»
→ grep 'дозвіл|allow|ask' in concept, spec, glossary → fix 3.1, 3.3, 2.2, DEC_05, §02_04, §02_06, ALLOW_REASON in one edit
```

**Incorrect:**
```
widen DEC_02 → edit 3.1 and §02_06 only; 2.2 and §02_04 keep the old rule
```

**Provenance:** [task_20261212_085424_named-values](../tasks/task_20261212_085424_named-values.md) (Review Rounds 1–2 and 6). The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261212_085424_named-values.md`.

## DOC-02 — A live-check Result gives each verdict per host, as the protocol has it (should)  {#DOC-02}

**Applies to:** `docs/**` — the Result line of a plan phase whose Verify names live runs; phases implement, verify, review.

Before a phase with live runs is marked `[DONE]`, compare its Verify with the protocol's verdict table host by host (terminal, stream-json, VS Code…): every row the Verify names for a host has a run there, is `unobserved` with its reason, or is narrowed by a recorded decision with its reason. The Result then states the verdicts per host as the table has them, with the series each one came from, and a summary elsewhere (cache index, task Activity) says no more than the Result. A number or threshold measured by a series names the series' conditions that change what the host does — the driver's flags and settings (a budget flag adds an attachment after every tool result), the mode, the plugins loaded — and a conclusion holds only for the modes and hosts the series ran in.

### Why
In PL_NVAL phase 7 the Result and the cache index said «pass у терміналі й stream-json» while the terminal runs had called only Bash and the mod's tool: review round 23 failed on it (F1, must) and a third series of six runs followed. In phase 1 a delegate's verdict line contradicted its own run section (p2 vs p8b), caught only by a later review. In PL_NEXT phase 9 a cache-break threshold («5+ кроків») went into the shipped skill and five documents, measured with the driver's `--max-budget-usd`, whose per-result budget line added a cache position per step; without it 6 steps kept the cache (review round 1, F1), and «виграш у часі не з'їдено» stood beside an auto-mode pair that lost (F3).

### Examples

**Correct:**
```
Verify: усі рядки §05_03 у терміналі й stream-json
Result: stream-json — A1–A12 pass (перша серія); термінал — A2, A3, A5 (перша серія), A4, A6–A8, A10–A12 (третя серія) pass; A1 — лише stream-json (рішення агента: …); A9 — unobserved в обох (…)
```

**Incorrect:**
```
Result: рядки §05_03 — pass у терміналі й stream-json   (terminal runs covered three rows)
```

**Provenance:** [task_20261212_085424_named-values](../tasks/task_20261212_085424_named-values.md) (Review Rounds 23–24; phase 1 step C lesson). The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261212_085424_named-values.md`.
