# Task: Навичка мода named-values — `named-values:using-values`

> **Task ID:** `task_20261213_083812_named-values-skill`
> **Created:** 2026-12-13 08:38
> **Last updated:** 2026-12-13 09:31
> **Status:** `done`
> **Contributors:** `claude-session-a66b7f48`
> **Autonomy:** `checkpoints`
> **Stage:** `working`

## Intent

- **Goal (why):** агент має знати, як розширювати роботу з власним контекстом іменованими значеннями (назви понять і значень, проміжні результати поза контекстом, передача субагентам, секрети без показу), а не лише граматику з опису інструмента (розробник: «потрібно ще додати навичку до цього мода named-values»; мета мода — «розширення можливостей та функціоналу агента по роботі з власним контекстом»).
- **Target state:** мод `mods/named-values` постачає навичку `named-values:using-values`: SKILL.md — загальний короткий опис; сценарії й довідник — окремі документи навички (розробник: «Загальний короткий опис. Сценарії та довідник в окремих документах»); на навичку вказують перелік навичок, опис інструмента `values` і рядок, який мод додає до промпту субагента (розробник: «Перелік, опис і субагенти»); концепт C_NVAL, специфікація SP_NVAL і план PL_NVAL описують навичку.
- **Expected result:** агент і субагент знаходять навичку й відкривають її документи без діалогу дозволу людини; перевірено скриптом меж і живим прогоном на sonnet.

## Current Work Item

| Field | Value |
|-------|-------|
| Pipeline phase | done |
| Role style | `formal` |
| Change class | architectural — новий складник мода (навичка), нова операція інструмента, змінені тексти опису й рядка субагента |

## Subtasks

### claude-session-a66b7f48 — do: навичка мода (done)

> Author: `claude-session-a66b7f48` — Created: 2026-12-13 08:38 — Last updated: 2026-12-13 09:31 — Status: done

**Phase start:** ▶ concept · chat uk / docs uk · style deliberate · rules docs (DOC-01, DOC-02), process (PROC-01); категорії `mods/*/hooks/**` — на кроці коду · skills plugin-hooks 143 (`skill.prompt` плагіна рівня user `sec-default` пропускає), named-values-evidence (current) · tools phase-start (failing — пункти вручну) · stage working

- [x] Старт: файл задачі, рядки панелі й каталогу; upstream look (0 вхідних, 16 невідправлених, найстаріший — 3 дні); праймери проєкту — версія 2 (поточна).
- [x] Розвилки розробника: зміст, назва, вказівка.
- [x] Концепт C_NVAL: розділ 3.9 «Навичка мода», операція посібника (3.4), рядок субагента (3.6), два рядки 3.8, 4.1, 4.2, DEC_15 (розробник), DEC_16 (агент); глосарій — «Навичка значень», «Посібник (операція)». Ворота Concept→Spec пройдено.
- [x] Специфікація SP_NVAL: §01_11 файли навички й скрипт перевірки; §01_08 TOOL_DESCRIPTION (операція `guide`, речення навички; той самий текст у `texts.ts`), SPAWN_LINE, GUIDE_FAILED; §01_09 константи; tool §02_08 `guide`; hooks §02_04; verify §05_01 (6 рядків), §05_03 (1); §06_01; SP_NVAL_DEC_11 (агент). Ворота Spec→Plan пройдено.
- [x] План PL_NVAL: фаза 8 (кроки A–E; A — поділ концепту, PL_NVAL_DEC_05), Goal, Technology Decisions, Required Knowledge, беклог — поділ парасольки SP_NVAL (8 300 слів); статус `active`; `docs/_index.md`.
- [x] Design sign-off — розробник на AskUserQuestion: «Так, реалізуй фазу 8 (Рекомендовано)» (2026-12-13 08:48); DEC_15 — його відповіді; агента — C_NVAL_DEC_16, SP_NVAL_DEC_11, PL_NVAL_DEC_05, повна назва інструмента в навичці.
- [x] Фаза 8 PL_NVAL: крок A — поділ концепту; B — `guide`, вказівки в текстах, тести (113); C — навичка й `tests/skill-check.sh`; D — README, CLAUDE.md, `_framework.md`, карта; E — живий прогін на sonnet (2 запуски, протокол у `.dev_flow/cache/live-test/named-values-skill/`).
- [x] Рецензія (раунди 1–2) → «Ready to commit?»: розробник — «Ok».

**Phase start (implement):** ▶ implement · chat uk / docs uk · style formal · rules structure (STRUCT-01, STRUCT-02, STRUCT-06, STRUCT-08), error-handling (ERR-01), docs (DOC-01, DOC-02), process (PROC-01) · skills plugin-hooks 143, 170 (`stale`), named-values-evidence (current) · tools phase-start (failing — пункти вручну) · stage working

Activity:
- 2026-12-13 08:38 Розвилки (AskUserQuestion): зміст — «Загальний короткий опис. Сценарії та довідник в окремих документах»; назва — «named-values:using-values (Рекомендовано)»; вказівка — «Перелік, опис і субагенти».
- 2026-12-13 08:38 Незакомічені правки мети мода з попередньої задачі (концепт 1.1, 1.2, 3.4; план; `CLAUDE.md`; `named-values-evidence.md`; розробник: «Цей мод не про економію токенів, а про розширення можливостей та функціоналу агента по роботі з власним контекстом.») йдуть із комітом цієї задачі — на «Ready to commit?».
- 2026-12-13 08:47 Рішення агента: C_NVAL_DEC_16 — документи навички віддає операція `guide` (як `context_list` з `rules` у context-editor, SP_CTX_DEC_43); SP_NVAL_DEC_11 — SKILL.md ≤ 4000 символів, документ ≤ 9000, `guide` цілком; PL_NVAL_DEC_05 — поділ концепту на парасольку й `named_values.mechanisms.concept.md`; повна назва `mcp__named-values__values` у навичці (STRUCT-08 за тією самою причиною). Парасолька SP_NVAL — 8 235 слів, понад `soft_split`: поділ — у беклозі плану.
- 2026-12-13 09:05 Фаза 8 виконана: концепт поділено (якорі без змін); `guide` і вказівки на навичку; навичка (SKILL.md 3 253, scenarios.md 5 114, reference.md 7 708 символів); `tests/skill-check.sh` — 12 мутацій зловлено. Неоднозначність: перша версія скрипту перевіряла тему словом і пропустила мутацію — тепер скрипт вимагає виклик `guide` з `"topic": "<тема>"` у `SKILL.md` (за рядком `SKILL.md` таблиці §01_11; специфікацію не змінено).
- 2026-12-13 09:05 Живий прогін (stream-json, sonnet): навичка в переліку — pass; агент сам відкрив навичку першим викликом (skill1); `guide` без діалогу й без перевірки дозволу (skill2); рядок субагента називає навичку; субагенти навички не відкривали. `~/.claude/named-values` видалено.
- 2026-12-13 09:17 Рецензія фази 8, раунд 1 — PASS із зауваженнями (0 must; F1–F3 should, F4–F6 prefer). Розробник: «F1–F6, confirm, коміт (Рекомендовано)». Виправлено F1–F6; F5 — уточнення `@<слово>` скрипт тепер перевіряє за видом посилання, §01_11 вирівняно (правка одного речення парасольки SP_NVAL — уточнення, не новий матеріал; поділ парасольки лишається в беклозі плану). Keep-Test нових постійних тестів (F3): complex «tests/tool.test.ts::[SP_NVAL_02_08] values: guide gives a document of the skill whole, read through the port on every call» (кеш: документ читається на кожен виклик, без застарілої копії); complex «tests/tool.test.ts::[SP_NVAL_02_08] values: guide without a topic or with one outside GUIDE_TOPICS is NV_BAD_OP» (розбір входу: бракує, поза переліком, не рядок); complex «tests/tool.test.ts::[SP_NVAL_02_08] values: an unreadable document is GUIDE_FAILED naming the topic, a debug line names the file; the other ops work» (маршрут збою: Failed, Refused, збій порту; стан після збою); rule STRUCT-06 «tests/tool.test.ts::[SP_NVAL_01_08] the tool description, the subagent line and the schema point at the skill and its documents» (межа `topic` у схемі); complex «tests/calls.test.ts::[SP_NVAL_02_04] valuesNext: guide is answered at `tool.call`, ahead of the permission check, and its answer is masked» (порядок: відповідь у `tool.call` до перевірки, потім маскування).
- 2026-12-13 09:27 Рецензія, раунд 2 (confirm) — PASS; N1 і коментар `answersAtCall` — у беклог (TD_20261213_092711_named-values-skill-round2), без правок, за порядком розробника.
- 2026-12-13 09:27 Розробник установив мод у user scope (`named-values@claudemods`) і завантажив його командою `/reload-plugins` у цю сесію; перевірено: `values` `list`, посилання `RUNTIME` у Bash. Мої слова «потрібна нова сесія» були хибні — пункт plugin-hooks 180. Оновлено: план (DEC_04, пункт беклогу знято), CLAUDE.md, README (встановлення, вимога ≥ 2.1.346). Поза рецензією (стан, а не зміна поведінки).
- 2026-12-13 09:27 Інцидент: тригер TD_20261213_023829_named-values-round24 («наступна змістовна правка C_NVAL, SP_NVAL чи PL_NVAL») спрацював на старті цієї задачі, а я його не застосував; пропоную розробникові окремим кроком після коміту.
- 2026-12-13 09:27 Friction рецензента раунду 2: мод, завантажений посеред його ходу, відхилив звіт із прикладами посилань (NV_UNKNOWN_NAME, NV_CAPTURE_TWICE) — обхід: подвоєні маркери; бриф цього не казав (повідомлення в теку вхідних надіслано запізно). Урок: бриф субагента, коли мод активний, називає подвоєний маркер для буквального.
- 2026-12-13 09:31 Задачу завершено: розробник на «Ready to commit?» — «Ok»; закриття (файл задачі, панель, каталог) — у коміті фази 8.

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over (identity → severity, recurrence, prescribed fix[, bypassed list]) |
|-------|-------|------|-------|----------|---------|--------------------------------------------------------------------------------|
| 1 | full: фаза 8 (поділ концепту, `guide`, навичка, скрипт, документи) + правки мети мода | full | standard | HEAD 8399fce → snapshot fcae516 | PASS with warnings (0 must) | F1 DOC-01 should (`guide` до перевірки: 6 тверджень) → fixed; F2 should (довжина TOOL_DESCRIPTION) → fixed; F3 should (Keep-Test) → fixed (Activity); F4 prefer (картка як помилка) → fixed; F5 prefer (уточнення за видом посилання) → fixed; F6 prefer (текст навички) → fixed |
| 2 | confirm: дельта правок раунду 1 | confirm | standard | fcae516 → snapshot 8669fc5 | PASS | F1–F6 confirmed; N1 prefer (цитата картки в `scenarios.md`) і коментар `answersAtCall` поза дельтою → TD_20261213_092711_named-values-skill-round2; Keep-Test — шляхи від кореня репозиторію (`mods/named-values/tests/…`) у трейлерах коміту |

## Coordination Notes

## Blocking Issues
