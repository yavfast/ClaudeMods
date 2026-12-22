# Task: context-editor: агент кличе інструменти мода голою назвою (`context_tag`) — «No such tool available»

> **Task ID:** `task_20261211_130524_bare-tool-names`
> **Created:** 2026-12-11 13:05
> **Last updated:** 2026-12-11 13:26
> **Status:** `done`
> **Contributors:** `9d6074af`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | spec `SP_CTX_02_27` (вступ сесії: GUIDE_FRAME, INTRO_TEXT — `docs/context_editor.stages.sp.md`), `SP_CTX_02_64` (TraceText — `docs/context_editor.curation.edits.sp.md`), `SP_CTX_01_05` (звіт, речення про власні виклики — `docs/context_editor.structures.sp.md`), `SP_CTX_01_12` (константи) |
| **Pipeline phase** | `commit` — розробник погодив коміт (2026-12-11) |
| **Role style** | `fix:analysis` = default |
| **Stage** | `working` — мод працює щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `SP_CTX_02_27`, `SP_CTX_02_64`, `SP_CTX_01_05` |

## Intent

- **Goal (why):** на старті кожної сесії (і посеред довгих) агент викликає `context_tag` голою назвою, хост відповідає `Error: No such tool available: context_tag`; помилка видна розробникові й коштує зайвий виклик.
- **Target state:** агент кличе інструменти мода повною назвою `mcp__context-editor__context_*` з першого разу — і на старті сесії, і після застосування правок.
- **Expected result:** у нових сесіях немає `No such tool available: context_*`.
- **Outcome check:** транскрипти `~/.claude/projects/*/*.jsonl`, створені після коміту, — жодного `No such tool available: context_` — trigger: 2026-12-18

## Outcome

SP_CTX_02_27, 02_64, 01_05: TOOL_NAMES у GUIDE_FRAME, INTRO_WITH_NAMES, слід і звіт — повні назви `mcp__context-editor__*`, слід обрізається цілими пунктами; правило STRUCT-08. Перевірка результату 2026-12-22 — `met` (`.dev_flow/evidence/ledger.yaml`, OUT_20261211_02).

**Commits:** 352c50c (2026-12-11)

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261211_130524_bare-tool-names.md`.
