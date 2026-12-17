# Named values: scenarios

Each scenario gives the goal, the calls, and what you see. `values` below is the tool `mcp__named-values__values`; every call example names it in full. Command templates have their own scenarios: `{"op": "guide", "topic": "templates"}`.

## 1. Name a value that repeats

Goal: a long path or id you would otherwise retype in many calls.

1. `mcp__named-values__values` with `{"op": "write", "name": "repo_dir", "value": "/home/me/src/app", "note": "checkout of the app"}`. You see `written ※SESSION::repo_dir (visible, 16 chars)`.
2. Use it anywhere: Bash `git -C ※repo_dir@sh status`, Read with `file_path` `※repo_dir/README.md`, Grep with `path` `※repo_dir`.

What you see: your calls keep `※repo_dir`; the tools get the path. Use `@sh` inside a shell command so a path with spaces stays one argument; leave it out in other tools' fields. If the person already keeps such a value in PROJECT, `list` shows it and you just use it.

## 2. Keep a big result outside your context

Goal: a long log or listing you need to search or pass on, not to read whole.

1. Bash `npm test 2>&1 ※→test_log@show`. The test runs as usual; instead of its output you see a card (excerpt): `named-values: captured the result into ※SESSION::test_log (visible, 48213 chars, 1702 lines). …`. The card comes back as the call's error, after "Bash ran, and a plugin withheld its result:"; the tests did run, so do not run them again.
2. `mcp__named-values__values` with `{"op": "read", "name": "test_log", "search": "FAIL"}` gives the matching lines with their numbers (at most 50).
3. `mcp__named-values__values` with `{"op": "read", "name": "test_log", "lines": "1180-1240"}` gives one part.
4. Pass it on without reading: Write with `content` `※test_log` saves it to a file; a subagent can search it too.

What you see: only the card and the parts you ask for. Without `@show` the capture is hidden: you cannot read it, only use it in calls. If the call fails, nothing is captured: you see the error and `nothing was captured into ※test_log: failed`.

## 3. Hand values to a subagent and get a result back by name

Goal: a subagent works with values you named, and its result comes back without filling your context.

1. Name what it needs: `repo_dir` as in scenario 1.
2. Launch it with a prompt that names the values and the result you expect: "Run the linters in ※repo_dir. Capture the full report with ※→lint_report@show in the call that produces it, and answer with a three-line summary."
3. The prompt is not expanded, so the subagent reads `※repo_dir` as written; the mod adds a line listing the available names. Its calls expand them, and its capture lands in SESSION, which you share with it.
4. After it reports: `mcp__named-values__values` with `{"op": "read", "name": "lint_report", "search": "error"}`.

What you see: the subagent's report, masked like every result, and the value it captured. A hidden value you hand over stays hidden from the subagent too.

## 4. Use a secret without seeing it

Goal: call an API with a token that must never enter the conversation.

1. If the person prepared it, `list` shows `※GLOBAL::gh_token  hidden RO …`. Otherwise capture it: Bash `gh auth token ※→gh_token`. You see a card, not the token (a capture is hidden by default).
2. Use it: Bash `curl -sS -H "Authorization: Bearer ※gh_token" https://api.github.com/user`.
3. If the output echoes the token, you see its reference in its place: `※SESSION::gh_token` for your capture, `※GLOBAL::gh_token` for the person's value.

Limits: a token is masked only when at least 8 characters long; text derived from it (base64, a part, a signature) is not masked. `read` refuses a hidden value (NV_HIDDEN_READ). Do not try to reveal it.

## 5. Keep a fact for later sessions

Goal: a value worth having in the next session of this project, or in every project.

1. Write or capture it in SESSION first.
2. `mcp__named-values__values` with `{"op": "share", "name": "repo_dir", "to": "PROJECT"}` copies it into the project space; `"to": "GLOBAL"` makes it visible in every project; add `"move": true` to drop the session copy.
3. In a later session `list` shows it, and `※repo_dir` finds it after SESSION.

What you see: `copied ※SESSION::repo_dir to ※PROJECT::repo_dir`. The person can edit or remove it in their space file. A hidden value stays hidden; a captured one stays opaque.

## 6. Define constants for a path and a command

Goal: a path, or a command with its arguments, that you will write again and again, fixed once under a name that says what it is.

1. The mod gives these already, when the session has them: `※project_root`, `※scratchpad` (the session's scratchpad folder), `※git_root` (the repository root), `※transcripts_dir` and `※memory_dir` (the project's transcript and memory folders), and `※skill_<name>` for each installed skill's folder (`※skill_dev_flow@sh/phases` for dev-flow). The first prompt lists them with the person's constants.
2. A path: `mcp__named-values__values` with `{"op": "write", "name": "repo_dir", "value": "/home/me/src/app", "readonly": true, "note": "checkout of the app"}`. In a shell command write `※repo_dir@sh`, in other tools' fields `※repo_dir`.
3. A command: `mcp__named-values__values` with `{"op": "write", "name": "test_cmd", "value": "npm test -- --runInBand --silent", "readonly": true}`. Bash `※test_cmd` runs it: without `@sh` the value becomes command text, flags and arguments as checked once. A safe form works the same way (`rm -i`, a dry run).
4. A subagent's work folder: write it as a constant before the launch and name it in the brief: "Work in `※lint_work`."
5. For later sessions of this project add `"space": "PROJECT"`, or `share` a session constant with `"to": "PROJECT"`.

What you see: `written ※SESSION::repo_dir (visible, 16 chars)`. Check the content before you write it read-only: no agent can change or delete it, you included; a wrong one gets a new name. The person fixes a PROJECT or GLOBAL value in their space file. If a later Bash command spells out a constant's content, its result carries a line naming the constant: use the reference next time.

## 7. Write a script or a document that uses your constants

Goal: a script or a README that works outside the session too.

1. A script takes its paths as arguments, or relative to itself: Write with `file_path` `※scratchpad/check.py` and content that reads `sys.argv[1]`. The run command passes the constants: Bash `python3 ※scratchpad@sh/check.py ※project_root@sh`.
2. A document keeps the real path, or one relative to the project (`src/app`): a reference in it would become the literal path anyway.
3. A reference goes into a file's content only where the file must hold the value: a config, or `.env` with `API_URL=※api_url`. The file gets the value; your call keeps the reference. `※※api_url` leaves the reference as text.
4. A hidden value goes only into a file meant to hold a secret, such as `.env`; never into documentation, a README or a commit. The mod does not check where it goes.

## 8. A refusal and what to do

A reference error refuses the whole call before it runs; nothing ran. The refusal names the reference and the code.

| You see | Do |
|---------|----|
| `※nope: NV_UNKNOWN_NAME` | `list` the names; fix the name, or give a fallback `※branch«main»` |
| `※→out: NV_FOREIGN (written by …)` | another writer owns `out`: pick another name, or add `@overwrite` if you mean to replace it |
| `write refused: NV_READONLY` | the value is read-only; write under another name |
| `※→log: NV_CAPTURE_BUSY` | a running call captures `log`; wait for it or use another name |
| `write refused: NV_FOREIGN` | add `"overwrite": true` if you mean to change another writer's value |
| `read refused: NV_HIDDEN_READ` | use `※name` in a call instead of reading it |
| `NV_SOURCE_FAILED` | a person's value reads an environment variable or a command that failed: tell the person |

A literal `※` in a command or file is written `※※`. The full list of codes is in the reference: `mcp__named-values__values` with `{"op": "guide", "topic": "reference"}`.
