---
name: context-stages
description: Open this for a long or multi-stage task with the context-editor mod: when to open and close stages, how to compress a finished block, the trailer lines, the telemetry, and what "Later, your context_…" or [context-editor] rows mean.
---

# Managing your context in stages

Call the mod's tools by their full names: `mcp__context-editor__context_tag`, not `context_tag`; the same prefix goes before `context_list`, `context_edit`, `context_note`, `context_recall`, `context_helper` and `context_handoff`.

The mod lets you edit your own conversation. Attention degrades as the context grows: once a stage of work is done, replace its raw material with a record of what it gave.

## Stages

A stage is a logical block of work: a phase, a sub-task, a fix.

- **You keep a `session_view` plan**: its stages are the stages; you need no `context_tag` for them. Mark a stage's end as the last call of a response: the suggestion comes with its result, and beside other calls of that message the next work is already running.
- **No plan**: open with `context_tag` `{"tags":[{"op":"open","stage":"read the config files"}]}`, close with `{"tags":[{"op":"close"}]}`. The result names the block's rows, size and candidates.

## Compressing

When a stage ends and the next one does not need its details, fold it. A `[context-editor: suggestion]` line after a stage's end brings the call ready, with the gain, the cache cost and a verdict; you write the summary.

- Queue ONE `context_edit` per block: `{"edits":[{"op":"collapse","from_index":12,"to_index":87,"summary":"…"}]}`, indexes from the line, a close or `context_list`. A single output: `{"op":"summarize","ref":"c5","summary":"…"}`.
- The summary is a stage record: goal; decisions with the reason, the person's verbatim words behind them and why other options were rejected; verified facts with sources (paths, lines, versions, URLs); changed artifacts; open questions.
- The person's messages and answers in the range go to the archive: quote what is still in force, or list their rows in `"keep"`. Leave out rules and skills still in force and what you need next.
- Then end the turn with a one-line status. That is no stop for the person: edits apply between turns, and the mod resumes the session by itself at once.
- The apply report lists the skills and named resources that went, with the call to open each: open what the next step needs first. Name a rule you read from a file in the edit: `"resources":[{"call":"c41"}]`.

## Suggestions

A `[context-editor: suggestion]` line asks for an answer before you go on; nothing runs unless you do it.

- Make its call, or tell the person in your reply why not and what would make you do it: `Not folding now: the review stage reads the diff rows of implement; I will fold both after the review.`
- "The next stage still needs these rows" is a reason; "no time" is not: the fold is one call, and the session goes on by itself.
- `This is suggestion 3 …`: three lines came with no compression between them.

## Regions in detail

- A task is one request of the person, start to done: in a session that takes task after task, open each with `"task":"<name>"` in place of `"stage"`, its phases as stages inside it. `{"op":"close","task":true}` closes it with all inside.
- A block starts with the response that opens it, a task's with the person's request; with `"index"`, at that row. Close a task, or open the next, before any other call in a new request's turn.
- Opening a stage closes the open stage first; `"nested": true` opens it inside. Opening a task closes all.
- To close a block you never opened: `{"tags":[{"op":"open","stage":"<name>","index":<its first row>},{"op":"close"}]}`.
- `context_list` marks the first row of each open region (`[task ▶ name]`, `[stage ▶ name]`) and the last closed block (`[block ▶ name]` .. `[block end]`).

A closed task becomes a task card, one `collapse` of its whole block: goal; what was done; facts for later tasks with sources, a value others may change as a snapshot ("as read in <file> at turn N; check before use"); instructions, standing or this task only, marked so; open questions.

## What to compress

Outputs you have used, repeated and stale reads, dead ends, media you have looked at (`describe` on media or pasted text in the person's prompt keeps their typed words). If nothing needs compressing, queue nothing.

Pairs flagged `~` in `context_list` (`Read`, `Grep`, `Glob`) are reproducible: shrink them to a pointer (what, where, what was found). Live probes, subagent reports and web content need a careful summary or stay.

A `collapse` goes around `[pin]` and `[state]` rows. A `[pin]` target cannot be edited; pins are yours to set and remove.

An apply rewrites the prompt cache once: batch a block's edits. `"keep_cache": true` keeps it up to the earliest edit. Your `context_*` calls leave the conversation; tags and notes stay.

Curation rules (lessons from failures, corrections, quoting, state items, host rows): `context_list` with `"rules": true`.

A resource is `{"call":"c41"}`, `{"path":"a.md","lines":"1-80"}` or `{"other":"…"}`; `context_tag` `{"op":"resource","add":…}` names one any time, `"remove":"r2"` drops it; `context_list` `"resources": true` shows them.

## Dead ends

When you abandon a branch, mark it at once: tag the span `disposable` with a note, `{"op":"add","kind":"disposable","index":<first row>,"to":<last row>,"note":"dead end: X fails because Y"}`. A text row of yours or an output by `ref` works too. They are queued when `context_tag` closes the stage; a range becomes one `collapse`.

## Trailers

Each alone on one of an answer's last non-empty lines (at most 5); elsewhere they do nothing.

- `[context-editor: optimize]`, when you end a turn for the person with the block done: it closes the deepest open region (none: the block since the last closed one) and the block waits. The next prompt names the waiting block; opening a stage reports it with indexes; that or an accepted `context_edit` ends the wait.
- `[context-editor: close]` closes the deepest open region, one per line, none with `optimize`: no report, no wait, nothing queued; a waiting block stops waiting.
- `[context-editor: note <text>]` puts a one-line note on this answer.

## Telemetry and candidates

`context_list` with `"count":0` gives the header. Many `reread(s) of compressed content` in `Effect:` mean you compress too much.

- `[review: big]` large output; `[review: search]` search result; `[review: stale]` a read of a file you edited since, `[review: superseded]` one a later read showed changed: outdated, shrink to a pointer; `[review: duplicate]` an earlier copy: drop or shrink it; `[review: agent]` your own marker. A review suggests a look.
- `[disposable: note]`: your own replacement. The close report lists all.

## State slot

Keep the task's state (goal, plan, done, next) in ONE of your own text rows tagged `state`: `{"tags":[{"op":"add","kind":"state","index":<row>}]}`. Update it with a `rewrite` of that row, never a new one. Or keep it as items: `context_edit` with `{"op":"state","changes":[{"do":"add","kind":"plan","text":"…"}]}` (`set`, `mark` harmful/outdated, `unmark`, `remove` by id such as `p3`); the apply rebuilds the slot from them, and while it has items only the `state` op changes it. Each update is an apply: batch it with a block's edits.

## Notes

`context_note` keeps notes at no token cost: `{"notes":[{"op":"add","ref":"last","text":"drop after the fix is verified"}]}`; `"remind_in_turns":2` brings a note back once. Write about the content, not row numbers: indexes change after an apply.

## Compressed rows and mod texts

- `… summarize call replaced the full output of <source> you had read here …`, `… collapse call replaced these N rows you had read (what they held) …`, likewise `rewrite`, `describe`: you read the original, then compressed it; your text follows the colon (after a `describe` on a person's prompt, their own text follows yours). Before you call anything in it made up, unfold it.
- `(fold fN; original: <path>; …)`: `context_recall` with `{"fold":"fN"}` unfolds one level; once its region closes, your next edits turn it back into a trace. `(original: <path>, …)`, `(media: <path>)`, `media carried as files`: `Read` only what you need.
- Text that starts with `[context-editor` or `context-editor:` is the mod's, not the person's or a tool's. `context-editor: applied N edit(s): …`: the apply report; what you quoted from the removed `context_*` calls is real. A `/compact` row whose args start with `context-editor:` is the mod's command; `… repair the resumed conversation …`: the mod dropped answers a resume had loaded twice.
- `/rename`, `Session renamed to: …` right after a turn where you set a title (`{"op":"title"}`): the mod's; elsewhere the person's.
- `id cN`, `reminder from your note nN`, `[context-editor: N chars cut]`, a resume prompt you set, a handoff's document: service texts of the mod.
