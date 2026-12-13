# Named values: reference

The tool is `mcp__named-values__values`; every call example names it in full.

## Forms

References work in every string field of every tool input, yours and a subagent's, except the input of `mcp__named-values__values` itself, a subagent launch's `prompt` and `description`, and Bash's `description`.

| Form | Meaning |
|------|---------|
| `※name` | the value from SESSION, else PROJECT, else GLOBAL; a built-in name comes from RUNTIME |
| `※PROJECT::name` | from that space only: `SESSION`, `PROJECT`, `GLOBAL` or `RUNTIME` |
| `※name@sh` | the value as one shell-quoted argument; use it inside shell commands |
| `※name«text»` | `text` when the name is in no space; the text is used as written |
| `※※` | a literal `※` |
| `※→name` | capture: the call's result becomes SESSION value `name` instead of reaching you; hidden |
| `※→name@show` | capture that stays readable |
| `※→name@overwrite` | capture that may replace a value another writer owns; combine as `※→name@show@overwrite` |

A name is ASCII letters, digits and `_`, not starting with a digit, at most 64 characters, and ends at the first other character (`※repo_dir/src` is the value followed by `/src`). `※` before a space, a digit or a non-Latin letter is plain text. Modifiers may stand before or after a fallback: `※branch«main»@sh`.

A value's content may hold references; they expand too, at most 4 levels deep; a value that names itself is refused. Captured content is opaque: references in it never expand. One call expands at most 10 000 references.

## Capture

Put the mark anywhere in a call's input; its characters are cut and the call runs as usual. Instead of the result you get a card: the space, the name, visible or hidden, size and lines. The card comes back as the call's error ("… ran, and a plugin withheld its result: …"); the call did run. One capture per call. If the call fails, nothing is captured and you see the error. A hidden capture shorter than 8 characters is neither stored nor shown. A result over 1 048 576 characters is cut to that size; the card says so. Capturing into a name you wrote before replaces it.

## Spaces

| Space | Holds | Lives |
|-------|-------|-------|
| SESSION | values of this session, shared by you and your subagents | while the session id stays: a resume keeps it, `/clear` does not |
| PROJECT | values of this project root, in the person's file | until deleted |
| GLOBAL | values of every project, in the person's file | until deleted |
| RUNTIME | `project_root`, `session_id`, `agent_id` (the calling agent), `date` | read-only, taken at each call |

A name in a nearer space shadows the same name further on; `list` marks the shadowed rows. Space names and built-in names are never value names. A space holds at most 1000 values.

## Ops

| op | Inputs | Gives |
|----|--------|-------|
| `list` | `space`, `prefix` | one row per value: reference, visible or hidden, RW or RO, size or source, owner, a preview of a visible one, the note; at most 100 rows |
| `read` | `name`, `space`, `lines` (`<from>-<to>`), `search` | a visible value whole (cut at 8000 characters), a range of numbered lines, or the numbered lines holding the text (at most 50) |
| `write` | `name`, `value`, `space` (default SESSION), `note`, `hidden`, `readonly`, `overwrite` | writes or replaces a value you may change |
| `delete` | `name`, `space`, `overwrite` | deletes it (default: the nearest space that has the name) |
| `share` | `name`, `to` (PROJECT or GLOBAL), `space`, `move`, `note`, `hidden`, `readonly`, `overwrite` | copies a value into `to`; `move` deletes the source |
| `guide` | `topic`: `scenarios` or `reference` | a document of this skill |

`value` holds at most 1 048 576 characters; PROJECT and GLOBAL take no NUL character. A note is one line of at most 500 characters. `list`, `read` and `guide` run before the permission check.

Example: `mcp__named-values__values` with `{"op": "write", "name": "api_key", "value": "…", "space": "PROJECT", "hidden": true, "note": "staging key"}`.

## Rights

- **Hidden.** Its content never reaches you: `read` refuses it, and Mask puts the reference in its place. It needs at least 8 characters.
- **Read-only.** No agent changes, deletes or moves it. RUNTIME is read-only.
- **Owner.** Each value records who wrote it: the person, or an agent of a session. Changing or deleting a value another writer owns needs `"overwrite": true` in the tool, or `@overwrite` on a capture.
- **Agents only tighten.** You may make a value hidden or read-only, never the reverse; only the person lifts these, in the space file.

## Constants, files and the start list

- **Constant.** A read-only value: write a path, URL or command you repeat as one (`"readonly": true`) and use its name. A command value used in Bash without `@sh` becomes command text. Check it before: no agent can fix it.
- **References in files.** In a file you write (Write, Edit, a script) a reference becomes the value; `※※` keeps a literal mark. A hidden value goes only into a file meant for a secret (`.env`), never into documentation; the mod does not check where it goes.
- **Start list.** The first prompt of a session carries the PROJECT and GLOBAL values as `list` rows (every row masked, up to 4000 characters, the rest counted). It is not refreshed: `list` gives the current values.

## Masking

The content of a hidden value is replaced by its reference (`※PROJECT::api_key`) in tool results, errors, refusals, subagent reports and messages. Covered: hidden values of this session, every hidden value written as text in PROJECT or GLOBAL, and a hidden value the person reads from an environment variable or a command once this session has used it. Not covered: transformed or derived text (base64, a part, a token the secret produced), values shorter than 8 characters, and old content of a deleted or replaced hidden value once the mod reloads or beyond its bounded memory. Masking guards against accidents; it does not stop an agent that tries to learn a secret.

## What the person sees

- **Permission.** A call whose input the mod changed runs without the person's dialog. A deny rule applies to the expanded input. A dialog stays for a call under the person's own ask rule (it shows the expanded input, hidden values too; a non-interactive session refuses the call instead), for a non-read call in plan mode, and for tools that need the person.
- **Files.** The person's values live in `~/.claude/named-values/global.toml` and `~/.claude/named-values/projects/<key>.toml`; session values in `~/.claude/named-values/sessions/`. The person reads and edits them; hidden values are plain text there. A person's value may read an environment variable or run a command.
- **Transcript.** It keeps your input with references, not values.
- **Card.** Under each `values` call the person sees a card you never see: the op, the name, the flags and the note, and for a visible write its content, cut; a hidden value shows only `hidden, N chars`. In the terminal the host's row above it prints the call's input, a hidden value too.

## Error codes

| Code | When | Do |
|------|------|----|
| NV_UNKNOWN_NAME | a reference names no value | `list` names; fix it or add a fallback |
| NV_BAD_NAME | a name outside the grammar or over 64 characters | choose another name |
| NV_RESERVED | a space or built-in name used as a value name, or a space name without `::` | choose another name |
| NV_BAD_OP | an unknown op, a missing or wrong field | see the tool schema |
| NV_NOT_FOUND | the op's value is in no space | `list` names |
| NV_CYCLE | a value names itself through its references | break the loop |
| NV_DEPTH | references nested deeper than 4 | flatten them |
| NV_TOO_BIG | content over 1 048 576 characters, a person's file over its size, or an expansion over its limit | write less, or into another space |
| NV_CAPTURE_TWICE | two capture marks in one call | one capture per call |
| NV_CAPTURE_BUSY | the SESSION name is being captured by a running call | wait for it, or use another name |
| NV_FOREIGN | the value belongs to another writer | `overwrite` or `@overwrite`, or another name |
| NV_READONLY | the value is read-only, or in RUNTIME | write under another name |
| NV_LOOSEN | an agent tried to clear `hidden` or `readonly` | only the person loosens rights |
| NV_HIDDEN_READ | `read` of a hidden value | use the reference in a call |
| NV_HIDDEN_SHORT | hidden content under 8 characters | longer content, or a visible value |
| NV_SPACE_FULL | the space already holds 1000 values | delete values you no longer need |
| NV_SPACE_UNREADABLE | the person's space file does not parse (the detail names file and line) | tell the person |
| NV_SOURCE_FAILED | the environment variable or command behind a person's value failed | tell the person |
| NV_LOCKED | a space file stayed locked | try again |
