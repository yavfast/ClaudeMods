---
name: soft-stop
description: Open when a "usage-limits:" message asks you to stop or to go on, or before long work near the plan's limit: how to stop softly with subagents, write a record you can go on from with mcp__usage-limits__limits, and continue.
---

# Stopping softly before a usage limit, and going on after it

When a window of the plan's limit (5 hours or a week) runs out, the turn is cut in the middle of a step, and a subagent's unreported work is lost to you. The mod usage-limits watches the pace, warns you in time and, after the reset, has you go on with the unfinished task. Your part is to leave the work in a state someone can go on from. This is never a reason to rush, to skip a check or to call unfinished work finished.

## What the messages mean

| Message | What to do |
|---|---|
| `at this pace the plan's … window runs out about …` | Go on, in finished parts. Save the state of the work after each. Start no large piece that will not finish in time, and few subagents at once |
| `… is almost used up … Stop softly now` | The steps below. It comes once per window |
| `… no longer runs out before its reset` | The warning is off: work as usual |
| `the usage limit has reset and your task is not finished; go on with it` | The mod started this turn. Go on from the record in the message |
| `an unfinished task was stopped by the usage limit` | It came with the person's message. Answer the person first; go on with the task unless they say otherwise |
| `usage-limits: stop signal` | You are a subagent: finish the piece in hand and return your report: what is done, what is left |

## A soft stop

1. Finish the piece in hand: an edit that compiles, a file written whole. Start nothing new.
2. Subagents at work got the stop signal with their own tool results. Call `mcp__usage-limits__limits` with `op: "wait"` once: it answers when they have reported, at most in 5 minutes. Stop the ones still running with `TaskStop`; their ids go into the record.
3. Save the state of the work where the project keeps it: the task file, the plan, a note. A commit only if the person allowed commits.
4. Call `mcp__usage-limits__limits` with `op: "stop"`. If nothing is left, `op: "clear"`.
5. Tell the person what is done, what is left and when the work goes on (the answer of `stop` says when). End the turn.

If the person tells you to keep working, or has extra usage, keep working, and call `op: "clear"` once the task is finished. If you end the turn with no answer, the mod records an unfinished task by itself, but it cannot say what is left.

## A record you can go on from

After the reset you may have none of the details in mind, so write what the next step needs: the file, the command, the decision taken.

Good:

```json
{ "op": "stop",
  "done": "Parser and its tests (src/parse.ts, 14 pass). The person chose variant B: errors as values.",
  "left": "The printer: src/print.ts has the signatures only. Then the docs section \"Output\".",
  "next": "Write printNode in src/print.ts for the 6 node kinds of src/ast.ts, then npm test -- print.",
  "agents": [{ "id": "a1b2c3", "left": "Docs review: sections 1-3 read, 4-6 left; no edits made" }] }
```

Bad: `{ "op": "stop", "left": "finish the task", "next": "continue" }`. Nobody can go on from it.

Name a subagent only if its work is worth going on with. If it reported all it had, use the report. No secrets in any field: the record is a file in the home folder.

## Going on

1. Look at the real state first: the files, `git status`, the tests. The person or another session may have changed them, and the last step before a cut may be half done.
2. A stopped subagent keeps its whole conversation. Send it a message with `SendMessage` to its id: say the limit has reset, ask it to check the state of its files and to finish. Do not retell what it did: a wrong retelling misleads it. Start a new one only when the old one cannot be reached.
3. Begin with `next` of the record.
4. After a reminder that came with the person's message, call `op: "clear"` when you take the task up or when it is no longer needed; otherwise the mod reminds you again. After a turn the mod started, the record is already gone.
5. The task turns out to be finished: `op: "clear"`, and end the turn.

The mod starts at most 3 turns in a row without a word from the person. In some cases it starts none and only reminds you: the reset is more than a day away or unknown, the computer slept through it, the session was reopened, the person turned continuation off, or the limit cut a turn in a terminal, where Claude Code goes on by itself. The answer of `stop`, or `op: "status"`, says which.

## Asking yourself

`op: "status"` shows each window: used, the pace, when it runs out, and the record that stands. Worth asking before several subagents or a long run; a subagent may ask too. The person sees the same with `/limits`, and drops the record with `/limits cancel`.
