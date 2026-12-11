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

## Description

Звіт розробника: сесія `06f11eb4` (adopt microsoft/TokenEconomizer), перший виклик — `context_tag` з `tags` рядком JSON → `No such tool available: context_tag`; наступна відповідь — `mcp__context-editor__context_tag` успішно. — `9d6074af`

**Що виміряно (транскрипти `~/.claude/projects`, хост 2.1.325–2.1.341).** 18 сесій з помилкою, ~78 голих викликів `context_*` з ~500 (`context_tag` — переважно, також `context_list`, `context_note`). У сесії `06f11eb4` усі запити мали ту саму форму (`shapeHash`), сім інструментів мода — у списку з повною назвою, без `defer_loading`: інструмент був, модель обрала голу назву. Аргумент рядком — наслідок невідомої назви (схеми немає, API не розбирає JSON у параметрі). Голий виклик стоїть одразу після межі стиснення: перший хід сесії або перший виклик після застосування правок мода (послідовності `|B` у всіх 18 сесіях; `9a12e9ac` — після кожного застосування). Інструменти мода visual так не ламаються: його тексти пишуть повну назву (`session_view tool (mcp__visual__session_view)`).

**Причина.** У ці миті в розмові немає жодного прикладу правильного виклику: застосування прибирає власні виклики `context_*` (DropOwnCalls), а на старті їх ще нема. Тексти мода, що стоять тоді перед моделлю, називають інструменти голими назвами з прикладами аргументів: посібник (GUIDE_FRAME + SKILL.md: `Tools: \`context_tag\`…`, `{"tags":[{"op":"open",…}]}`), INTRO_TEXT (`call context_tag with {"tags":…}`), слід голосом агента на місці прибраних викликів (TraceText: `you had called context_list 2 times, …`), звіт застосування (`Your context_* calls (n)…`). Модель копіює голу назву. Зареєструвати голу назву мод не може: хост дає `mcp__<plugin>__<name>` (`ToolSpec.name`, `claude-code.d.ts`).

## Progress

- [x] Аналіз, причина (fix Step 1)
- [x] Design sign-off (fix Step 2): розробник обрав «Повні назви в точках без прикладу»
- [x] Реалізація: `hooks/stages.ts` (TOOL_NAMES у GUIDE_FRAME; INTRO_TEXT — приклад `mcp__context-editor__context_tag`, 993 символи), `hooks/edits.ts` (TraceText і OwnCallsText — повні назви)
- [x] Тести: tsc чистий; набір задачі (edits, compaction, handoff, recall, stages, queue, repair, rows) — 505 pass / 0 fail, 5,3 с; `claude plugin validate` — passed
- [x] Docs sync: SP_CTX_02_27, 02_64, 01_05, константи §01_12, очікування, журнали змін
- [x] Рецензія (standard, раунд 1): warnings — 0 must, 1 should (дата `Updated` у 7 специфікаціях), 5 prefer (вступ після чужої компактизації без TOOL_NAMES → INTRO_WITH_NAMES; `see context_list` у звіті → повна назва; MAX_TRACE різав назву → цілі пункти й `, …`; тест TOOL_NAMES ⊇ TOOLS; дрібниці коду). Усі виправлено, підтверджено механічно (жодна не `must`): tsc чистий, 6 змінених файлів тестів — 468 pass / 0 fail, 3,4 с
- [x] Рефлексія: правило STRUCT-08 (should) — повні назви інструментів мода в текстах, перед якими немає їхнього виклику
- [x] Commit sign-off: розробник погодив коміт; outcome check `OUT_20261211_02` до 2026-12-18

**Next:** — (задачу завершено; outcome check 2026-12-18)

## Design Decisions

- Повні назви лише там, де в розмові немає прикладу правильного виклику (GUIDE_FRAME, INTRO_TEXT, слід, звіт); SKILL.md, curation.md й описи інструментів — без змін (межа SKILL.md 9000 символів, зараз ~8994). Відкинуто: повні назви всюди (виходить за межу навички, великий diff); лише старт сесії (не покриває помилок після застосувань — `9a12e9ac`: після кожного). — розробник, 2026-12-11

## Activity

- 2026-12-11 13:05 — `9d6074af` — задачу створено; аналіз транскриптів, причина знайдена.
- 2026-12-11 — `9d6074af` — design sign-off; реалізація, тести, docs sync. Паралельно в репозиторії працює сесія `06f11eb4` (adopt TokenEconomizer): її файли (`docs/_index.md`, `docs/ext_adoption/token-economizer*`, `.dev_flow/tasks/task_20261211_125855_*`) у коміт цієї задачі не входять.
- 2026-12-11 — `9d6074af` — рецензія standard (1 раунд, warnings), знахідки виправлено; правило STRUCT-08. Friction рецензента: ugrep відмовляє на обмежених повторах над UTF-8 (`exceeds complexity limits`, `2>/dev/null` сховав помилку) — уже є в `.dev_flow/profile/environment.md` (`grep`), бриф мав нести це в рядку `Shell:`.
