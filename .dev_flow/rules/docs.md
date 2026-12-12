# Rules: design documents in `docs/`

How a change of a rule stays consistent across the concept, the specification and the glossary. Origin: transition checkpoint of task_20261212_085424_named-values (review of SP_NVAL, 2026-12-12).

## DOC-01 — Align every statement of a changed rule in the same edit (should)  {#DOC-01}

**Applies to:** `docs/**` — concepts, specifications, the glossary; phases concept, spec, review fixes, propagate.

When an edit widens, narrows or adds an exception to a rule of a concept or a specification, search both documents and the glossary for every statement of that rule and of its opposite (its key terms, its ID, the invariant it serves) and align them in the same edit; a fix that changes one statement and leaves the others is not done.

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

**Provenance:** [task_20261212_085424_named-values](../tasks/task_20261212_085424_named-values.md) (Review Rounds 1–2 and 6).
