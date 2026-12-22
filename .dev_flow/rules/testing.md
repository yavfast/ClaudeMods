# Rules: tests of the mods

Who wrote a test file, as the pruning of trivial tests judges it. Origin: the developer's answer of 2026-12-22 ([task_20261222_115931_audit-decisions](../tasks/task_20261222_115931_audit-decisions.md)).

## TEST-01 — Count a commit whose subject opens with a document code as the agent's when the origin of a test file is judged (should)  {#TEST-01}

**Applies to:** `mods/*/tests/**` — `/dev-flow audit tests`, step «Filter»; the agent attribution pattern of this project: a commit subject that matches `^\[(C|SP|PL)_[A-Z0-9_]+\]`.

A commit with such a subject needs no attribution trailer. The rest of the pruning stands: a case goes only when its logic is trivial and no `keep` criterion, `Keep-Test` trailer or rule protects it.

### Why
The agent writes the tests of the mods, but most of its commits carry no trailer: on 2026-12-22 the audit found one on every commit of 9 of the 102 `*.test.ts(x)` files and left the other 93 unread. With the pattern all 102 count as the agent's.

### Examples

**Correct:**
```
[PL_NEXT][SP_NEXT] Next steps: phase 3 — values, built-ins and the interpreter …   → agent
```

**Incorrect:**
```
the same commit judged `human` because it has no Co-Authored-By trailer
```

**Provenance:** [task_20261222_115931_audit-decisions](../tasks/task_20261222_115931_audit-decisions.md): the developer chose «C — Правило про тести» («Правило скаже, що тести модів пише агент»).
