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

**Provenance:** [task_20261124_163414_visual-concept](../tasks/task_20261124_163414_visual-concept.md), subtask «implement — PL_VIS, фаза 2», Review Rounds row «2 (implement, фаза 2)» (B2).
