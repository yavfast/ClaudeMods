# Named values: reference

The tool is `mcp__named-values__values`.

## Forms

References work in every string field of every tool input, except in this tool, a subagent launch's `prompt` and `description`, a subagent's final report, and Bash's `description`.

| Form | Meaning |
|------|---------|
| `※name` | the value from SESSION, else PROJECT, else GLOBAL; a built-in name comes from RUNTIME |
| `※PROJECT::name` | from that space only: `SESSION`, `PROJECT`, `GLOBAL` or `RUNTIME` |
| `※name@sh` | the value as one shell-quoted argument outside quotes; use it in shell commands, but not for a command alias |
| `※name«text»` | `text` when the name is in no space, as written |
| `※※` | a literal `※` |
| `※name(param=value, …)` | a command template's call, in a Bash command only (topic `templates`) |
| `※→name` | capture: the call's result becomes hidden SESSION value `name` instead of reaching you; `@show` keeps it readable, `@overwrite` may replace another writer's: `※→name@show@overwrite` |

A name: ASCII letters, digits and `_`, no leading digit, at most 64 characters; it ends at the first other character (`※repo_dir/src` is the value, then `/src`). `※` before a space, a digit or a non-Latin letter is text. Modifiers go before or after a fallback: `※branch«main»@sh`.

A value's content may hold references; they expand too, at most 4 levels deep; a value that names itself is refused. Captured content is opaque: references in it never expand. One call expands at most 10 000 references.

## Capture

Put the mark anywhere in a call's input: it is cut, the call runs, and instead of its result you get a card (name, visibility, size, lines) as the call's error. One capture per call; a failed call captures nothing and you see the error. A hidden capture under 8 characters is not stored. A result over 1 048 576 characters is cut; the card says so. Capturing into your own name replaces it.

## Spaces

| Space | Holds | Lives |
|-------|-------|-------|
| SESSION | values of this session, shared by you and your subagents | while the session id stays: a resume keeps it, `/clear` does not |
| PROJECT | values of this project root, in the person's file | until deleted |
| GLOBAL | values of every project, in the person's file | until deleted |
| RUNTIME | `project_root`, `scratchpad`, `git_root`, `transcripts_dir`, `memory_dir`, `skill_<name>` per installed skill (when present), `session_id`, `agent_id` (the calling agent), `date` | read-only, taken at each call |

A nearer space shadows the same name further on (`list` marks it). Space and built-in names and names starting with `skill_` are never new value names; an older value of such a name stays, shadowed by RUNTIME.

## Ops

| op | Inputs | Gives |
|----|--------|-------|
| `list` | `space`, `prefix` | a row per value: reference (a template's signature), visibility, RW/RO, size or source, owner, preview, note; at most 100 |
| `read` | `name`, `space`, `lines` (`<from>-<to>`), `search` | a visible value whole (cut at 8000 characters), a range of numbered lines, or the numbered lines holding the text (at most 50) |
| `write` | `name`, `value`, `space` (default SESSION), `note`, `hidden`, `readonly`, `overwrite`, `params` (a template's) | writes or replaces a value you may change |
| `delete` | `name`, `space`, `overwrite` | deletes it (default: the nearest space that has the name) |
| `share` | `name`, `to` (PROJECT or GLOBAL), `space`, `move`, `note`, `hidden`, `readonly`, `overwrite` | copies a value into `to`; `move` deletes the source |
| `guide` | `topic`: `scenarios`, `reference` or `templates` | a document of this skill |

## Rights

- **Hidden.** Its content never reaches you: `read` refuses it (a template gives its help), masking shows the reference. At least 8 characters.
- **Read-only.** No agent changes, deletes or moves it.
- **Owner.** Each value records its writer (the person or an agent of a session); changing another writer's value needs `"overwrite": true`, or `@overwrite` on a capture.
- **Agents only tighten.** You may make a value hidden or read-only, never the reverse; only the person lifts these, in the space file.

## Constants, files and the start list

- **Constant (alias).** A read-only value named by what it means; its protocol stands in the tool's description. The folders of RUNTIME are built-in constants.
- **References in files.** In a file you write a reference becomes the value; `※※` keeps a literal mark. What that means for a script, a document and a secret: topic `scenarios`, 7.
- **Start list.** The first prompt carries the constants and templates with their content, then the other PROJECT and GLOBAL values: masked, up to 4000 characters, the rest counted. A subagent's prompt gets the constants, templates and other names.
- **Reminder.** A Bash command that spells out a visible constant's content (12 characters or more) gets a line after its result naming it: at most 3 per command, 3 per constant.

## Masking

The content of a hidden value is replaced by its reference (`※PROJECT::api_key`) in tool results, errors, refusals, subagent reports and messages. Covered: hidden values of this session, hidden PROJECT and GLOBAL values written as text, and a person's hidden value from an environment variable or a command once this session used it. Not covered: transformed or derived text (base64, a part), values under 8 characters, and old content of a deleted or replaced hidden value once the mod reloads or its bounded memory is full. Masking guards against accidents only.

## What the person sees

- **Permission.** A call whose input the mod changed runs without a dialog, except under the person's own ask rule (the dialog shows the expanded input, hidden values too; a non-interactive session refuses), for a non-read call in plan mode and for tools that need the person. A deny rule applies to the expanded input.
- **Files.** The person's values live in `~/.claude/named-values/` (`global.toml`, `projects/<key>.toml`; session values in `sessions/`). The person reads and edits them; hidden values are plain text there.
- **Card.** Under each `values` call the person sees a card you never see: op, name, flags, note, a visible write's content (cut), a hidden one's size; the terminal prints the call's input above it, a hidden value too.

## Error codes

A refused op of `values` says what to do itself (NV_BAD_OP, NV_BAD_PARAMS, NV_NOT_FOUND and NV_HIDDEN_READ come only from there). A refused call names the reference and the code:

| Code | When | Do |
|------|------|----|
| NV_UNKNOWN_NAME | a reference names no value | `list` names; fix it or add a fallback |
| NV_BAD_NAME, NV_RESERVED | a name outside the grammar; a reserved name as a new one, a space name without `::` | another name |
| NV_CYCLE | a value names itself through its references | break the loop |
| NV_DEPTH | references nested deeper than 4 | flatten them |
| NV_TOO_BIG | content over 1 048 576 characters, a space file or an expansion over its limit | write less, or into another space |
| NV_CAPTURE_TWICE | two capture marks in one call | keep one |
| NV_CAPTURE_BUSY | a running call captures that SESSION name | wait, or use another name |
| NV_FOREIGN | the value belongs to another writer | `@overwrite`, or another name |
| NV_READONLY | the value is read-only, or in RUNTIME | write under another name |
| NV_LOOSEN | an agent tried to clear `hidden` | only the person loosens rights |
| NV_HIDDEN_SHORT | hidden content under 8 characters | make it longer or visible |
| NV_SPACE_FULL | the space already holds 1000 values | delete some |
| NV_SPACE_UNREADABLE, NV_SOURCE_FAILED | a person's space file does not parse (file and line given); a person's value's variable or command failed | tell the person |
| NV_LOCKED | a space file stayed locked | try again |
| NV_BAD_CALL | a template call off its help | fix it by `Help:` |
