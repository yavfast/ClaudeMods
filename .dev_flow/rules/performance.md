# Rules: performance of hook modules

How hook code keeps its work on text the model or a person writes bounded in time. Origin: PL_VIS phase 2, review round 2 (B2).

## PERF-01 — Decide text the model or a person writes by an index scan, not by a regex with adjacent quantifiers that can match the same character (should)  {#PERF-01}

**Applies to:** `mods/*/hooks/**` — regular expressions run on model output, tool input, prompts or file text (not on the mod's own constants).

Two quantified parts side by side that can take the same character (`[ \t]*(.*?)[ \t]*`, `(\s*x*)+`) give the engine a choice at every position; when the rest of the pattern can never match (a CR or U+2028 that `.` stops at), it tries them all — polynomial or exponential time on a short line. Anchor such a decision on a character class that cannot overlap, or decide it by walking the string with indexes. A regex ported from a reference implementation is checked the same way; a fuzz test of the parser gets line terminators (`\r`, U+2028, U+2029) and long blank runs among its pieces.

### Why
The fence-line regex ported from OpenUI lang-core took 13 s on a 506-character line and did not end on 1 000; the mod parses in a `tool.call` hook under the host's 10 s budget (plugin-hooks 100), and phase 3 parses every streamed chunk.

### Examples

**Correct:**
```ts
// mods/visual/hooks/notation/lex.ts (fenceLine)
for (let i = start; i < end; i++) {
  const c = line.charAt(i)
  if (c === '\r' || c === '\u2028' || c === '\u2029') return null
}
while (isBlank(line.charAt(start))) start++
```

**Incorrect:**
```ts
const FENCE_LINE = /^[ \t]*```[ \t]*([\w.+-]*)[ \t]*(.*?)[ \t]*\r?$/   // backtracks for ages on "```" + spaces + "\rx"
```

**Provenance:** [task_20261124_163414_visual-concept](../tasks/task_20261124_163414_visual-concept.md), subtask «implement — PL_VIS, фаза 2», Review Rounds row «2 (implement, фаза 2)» (B2). The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261124_163414_visual-concept.md`.

## PERF-02 — Let a limit meant to bound time count the work done, every read included, not the result kept (should)  {#PERF-02}

**Applies to:** `mods/*/hooks/**` — limits over input the model or a person writes (a description, tool input, a transcript), where the same piece of input can be visited many times (references expanded in place, copies, retries).

A limit that counts only what ends up in the result leaves the rest of the work unbounded: a reference that resolves to nothing, an expression cut by depth or a repeated error yields nothing, yet each costs a visit, and copies multiply the visits. Count every visit before deciding what it yields, and build what a visit computes for its error (a hint, a suggestion) once per site.

### Why
The tree limits of the visual mod first counted only values placed in the tree: unresolved references, depth cuts and a rebuilt hint stayed outside the limit, and 8–11 thousand characters took 11–12 s to validate, 776 characters with an unknown component 32 s. The mod validates in a `tool.call` hook under the host's 10 s budget (plugin-hooks 100).

### Examples

**Correct:**
```ts
// mods/visual/hooks/notation/validate.ts (check)
function check(ctx: Ctx, expr: Expr, type: TypeSpec, at: At, holder: string): Checked {
  // every read counts, references and cuts too
  if (!charge(ctx, at, holder) || expr.kind === 'cut' || tooDeep(ctx, at, holder)) return CUT
  ...
}
```

**Incorrect:**
```ts
if (ctx.placed >= MAX_EXPANDED_VALUES) return CUT   // counts only what the tree keeps
```

**Provenance:** [task_20261124_163414_visual-concept](../tasks/task_20261124_163414_visual-concept.md), subtask «implement — межі дерева (беклог W3, перед фазою 3)», Review Rounds rows «1 (implement, межі дерева)» (B1, B2) and «2 (implement, межі дерева)» (N1). The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261124_163414_visual-concept.md`.

## PERF-03 — Test membership inside a loop over such input with a set, not a list scan (should)  {#PERF-03}

**Applies to:** `mods/*/hooks/**` — loops over input the model or a person writes, where each element is checked against what the loop has collected so far (duplicates, participants, seen names).

A membership test against a list (`includes`, `find`, `some`) costs the list's length per element: the loop turns quadratic, and copies of the input multiply it. Keep a `Set` (or a `Map` by key) beside the list and test against it.

**Check:** none — on 2026-12-22 the developer agreed not to build one (`task_20261222_151259_rule-checks`); the review reads for it.

### Why
`Sequence` participants of the visual mod were checked by list lookup and cost 2.7 s per 10 000 copied participants; the mod validates in a `tool.call` hook under the host's 10 s budget (plugin-hooks 100).

### Examples

**Correct:**
```ts
// mods/visual/hooks/notation/validate.ts (Sequence participants)
const seen = new Set<string>()           // beside the participants list
if (seen.has(id)) duplicate(...) else { seen.add(id); kept.push(id) }
```

**Incorrect:**
```ts
if (kept.includes(id)) duplicate(...)    // a list scan per element, per copy
```

**Provenance:** split from PERF-02 by the review of PL_VIS phase 3 (P6); first seen in [task_20261124_163414_visual-concept](../tasks/task_20261124_163414_visual-concept.md), subtask «implement — межі дерева (беклог W3, перед фазою 3)», Review Rounds rows «1 (implement, межі дерева)» (B1, B2) and «2 (implement, межі дерева)» (N1). The sections named here: `git show 76c87c2:.dev_flow/tasks/task_20261124_163414_visual-concept.md`.
