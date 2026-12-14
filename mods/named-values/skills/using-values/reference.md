# Named values: reference

The tool is `mcp__named-values__values`; every call example names it in full.

## Forms

References work in every string field of every tool input, yours and a subagent's, except the input of `mcp__named-values__values` itself, a subagent launch's `prompt` and `description`, and Bash's `description`.

| Form | Meaning |
|------|---------|
| `※name` | the value from SESSION, else PROJECT, else GLOBAL; a built-in name comes from RUNTIME |
| `※PROJECT::name` | from that space only: `SESSION`, `PROJECT`, `GLOBAL` or `RUNTIME` |
| `※name@sh` | the value as one shell-quoted argument; use it inside shell commands |
| `※name«text»` | `text` when the name is in no space, as written |
| `※※` | a literal `※` |
| `※→name` | capture: the call's result becomes SESSION value `name` instead of reaching you; hidden |
| `※→name@show` | capture that stays readable |
| `※→name@overwrite` | capture that may replace a value another writer owns; combine as `※→name@show@overwrite` |

A name is ASCII letters, digits and `_`, not starting with a digit, at most 64 characters, and ends at the first other character (`※repo_dir/src` is the value followed by `/src`). `※` before a space, a digit or a non-Latin letter is plain text. Modifiers may stand before or after a fallback: `※branch«main»@sh`.

A value's content may hold references; they expand too, at most 4 levels deep; a value that names itself is refused. Captured content is opaque: references in it never expand. One call expands at most 10 000 references.

## Capture

Put the mark anywhere in a call's input; it is cut and the call runs as usual. Instead of the result you get a card: name, visibility, size and lines. The card comes back as the call's error ("… ran, and a plugin withheld its result: …"); the call did run. One capture per call; a failed call captures nothing and you see the error. A hidden capture under 8 characters is not stored. A result over 1 048 576 characters is cut; the card says so. Capturing into your own name replaces it.

## Spaces

| Space | Holds | Lives |
|-------|-------|-------|
| SESSION | values of this session, shared by you and your subagents | while the session id stays: a resume keeps it, `/clear` does not |
| PROJECT | values of this project root, in the person's file | until deleted |
| GLOBAL | values of every project, in the person's file | until deleted |
| RUNTIME | `project_root`, `scratchpad`, `git_root` (when the host gives them), `session_id`, `agent_id` (the calling agent), `date` | read-only, taken at each call |

A nearer space shadows the same name further on; `list` marks the shadowed rows. Space and built-in names are never new value names; a value written before its name became built-in stays, shadowed by RUNTIME. A space holds at most 1000 values.

## Ops

| op | Inputs | Gives |
|----|--------|-------|
| `list` | `space`, `prefix` | one row per value: reference, visibility, RW or RO, size or source, owner, preview, note; at most 100 rows |
| `read` | `name`, `space`, `lines` (`<from>-<to>`), `search` | a visible value whole (cut at 8000 characters), a range of numbered lines, or the numbered lines holding the text (at most 50) |
| `write` | `name`, `value`, `space` (default SESSION), `note`, `hidden`, `readonly`, `overwrite` | writes or replaces a value you may change |
| `delete` | `name`, `space`, `overwrite` | deletes it (default: the nearest space that has the name) |
| `share` | `name`, `to` (PROJECT or GLOBAL), `space`, `move`, `note`, `hidden`, `readonly`, `overwrite` | copies a value into `to`; `move` deletes the source |
| `guide` | `topic`: `scenarios` or `reference` | a document of this skill |

`value`: at most 1 048 576 characters, no NUL in PROJECT and GLOBAL; a note: one line of at most 500. `list`, `read` and `guide` run before the permission check.

Example: `mcp__named-values__values` with `{"op": "write", "name": "api_key", "value": "…", "space": "PROJECT", "hidden": true, "note": "staging key"}`.

## Rights

- **Hidden.** Its content never reaches you: `read` refuses it, masking shows the reference. At least 8 characters.
- **Read-only.** No agent changes, deletes or moves it. RUNTIME is read-only.
- **Owner.** Each value records its writer (the person or an agent of a session); changing another writer's value needs `"overwrite": true`, or `@overwrite` on a capture.
- **Agents only tighten.** You may make a value hidden or read-only, never the reverse; only the person lifts these, in the space file.

## Constants, files and the start list

- **Constant (alias).** A read-only value named by what it means: a path, a command with its arguments, an identifier or a URL you repeat (`"readonly": true`). A command value in Bash without `@sh` becomes command text. Check it first: no agent can fix it. `project_root`, `scratchpad` and `git_root` are built-in constants.
- **References in files.** In a file you write a reference becomes the value, so a script takes paths as arguments and its run command passes constants; a document keeps the real path; `※※` keeps a literal mark. A hidden value goes only into a file meant for a secret (`.env`), never into documentation.
- **Start list.** The first prompt carries the constants with their content (built-in, then PROJECT and GLOBAL), then the other PROJECT and GLOBAL values as `list` rows: every row masked, up to 4000 characters, the rest counted. `list` gives fresh values. A subagent's prompt gets the constants and other names.
- **Reminder.** A Bash command that spells out a visible constant's content (12 characters or more) gets a line after its result naming it: at most 3 per command, 3 per constant.

## Masking

The content of a hidden value is replaced by its reference (`※PROJECT::api_key`) in tool results, errors, refusals, subagent reports and messages. Covered: hidden values of this session, hidden PROJECT and GLOBAL values written as text, and a person's hidden value from an environment variable or a command once this session used it. Not covered: transformed or derived text (base64, a part, a token the secret produced), values shorter than 8 characters, and old content of a deleted or replaced hidden value once the mod reloads or beyond its bounded memory. Masking guards against accidents, not an agent trying to learn a secret.

## What the person sees

- **Permission.** A call whose input the mod changed runs without a dialog; a deny rule applies to the expanded input. A dialog stays under the person's own ask rule (it shows the expanded input, hidden values too; a non-interactive session refuses instead), for a non-read call in plan mode, and for tools that need the person.
- **Files.** The person's values live in `~/.claude/named-values/` (`global.toml`, `projects/<key>.toml`; session values in `sessions/`). The person reads and edits them; hidden values are plain text there. A person's value may read an environment variable or run a command.
- **Transcript.** It keeps your input with references, not values.
- **Card.** Under each `values` call the person sees a card you never see: op, name, flags, note, a visible write's content (cut); a hidden one only `hidden, N chars`. The terminal's row above it prints the call's input, a hidden value too.

## Error codes

| Code | When | Do |
|------|------|----|
| NV_UNKNOWN_NAME | a reference names no value | `list` names; fix it or add a fallback |
| NV_BAD_NAME | a name outside the grammar or over 64 characters | choose another name |
| NV_RESERVED | a space or built-in name as a new value name, or a space name without `::` | choose another name |
| NV_BAD_OP | an unknown op, a missing or wrong field | see the tool schema |
| NV_NOT_FOUND | the op's value is in no space | `list` names |
| NV_CYCLE | a value names itself through its references | break the loop |
| NV_DEPTH | references nested deeper than 4 | flatten them |
| NV_TOO_BIG | content over 1 048 576 characters, a file over its size, an expansion over its limit | write less, or into another space |
| NV_CAPTURE_TWICE | two capture marks in one call | one capture per call |
| NV_CAPTURE_BUSY | a running call captures that SESSION name | wait for it, or use another name |
| NV_FOREIGN | the value belongs to another writer | `overwrite` or `@overwrite`, or another name |
| NV_READONLY | the value is read-only, or in RUNTIME | write under another name |
| NV_LOOSEN | an agent tried to clear `hidden` or `readonly` | only the person loosens rights |
| NV_HIDDEN_READ | `read` of a hidden value | use the reference in a call |
| NV_HIDDEN_SHORT | hidden content under 8 characters | longer content, or a visible value |
| NV_SPACE_FULL | the space already holds 1000 values | delete values you no longer need |
| NV_SPACE_UNREADABLE | a person's space file does not parse (file and line given) | tell the person |
| NV_SOURCE_FAILED | a person's value's environment variable or command failed | tell the person |
| NV_LOCKED | a space file stayed locked | try again |
