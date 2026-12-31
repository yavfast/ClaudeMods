# Task: context-editor — діапазон із кінцем на рядку із самим thinking звужується, а не відхиляється

> **Task ID:** `task_20261230_144436_thinking-range-end`
> **Created:** 2026-12-30 14:44
> **Last updated:** 2026-12-31 12:02
> **Status:** `done`
> **Contributors:** `da44d033`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `spec` — [SP_CTX_02_03 PrepareEdits](../../docs/context_editor.edits.sp.md#SP_CTX_02_03), [SP_CTX_02_02 context_edit](../../docs/context_editor.edits.sp.md#SP_CTX_02_02), [SP_CTX_02_11 context_tag](../../docs/context_editor.tags.sp.md#SP_CTX_02_11) |
| **Pipeline phase** | `fix` — завершено |
| **Role style** | `meticulous` — default |
| **Stage** | `working` — мод керований, працює в кожній сесії |
| **Traceable ID** | SP_CTX |

## Intent

- **Goal (why):** розбір закритих сесій (2026-12-30) показав, що найчастіша відмова `context_edit` — кінець діапазону на рядку із самим thinking: 102 рази в 42 сесіях, від 2026-12-22 — 34 з 266 викликів. Після кожної агент пише весь підсумок удруге (близько хвилини й тисячі токенів виводу). Розробник, 2026-12-30: «Продовжуй те, що вважаєш за пріорітетом» — після звіту, де цю відмову названо однією з двох відчутних невирішених проблем.
- **Target state:** `collapse` і діапазон тегу `disposable`, чий останній рядок має лише thinking, мод приймає: кінець сам переходить на останній попередній рядок із текстом, викликом чи результатом, а відповідь називає новий кінець. Відмова лишається тільки там, де такого рядка в діапазоні немає.
- **Expected result:** виклик із сесії 14071cf2 (`collapse #144..#263`, рядок #263 — лише thinking) ставиться в чергу як `#144..#262` з рядком про звуження; у наступному розборі транскриптів відмов `holds only thinking` для діапазону з іншими рядками немає.

## Description

Джерело — пункт беклогу PL_CTX `TD_20261230_142350_thinking-range-end` ([план](../../docs/context_editor.plan.md#PL_CTX_BACKLOG)). Рядок лише з thinking не має відбитка, за яким LocateSpan знайшов би кінець діапазону ([SP_CTX_02_03](../../docs/context_editor.edits.sp.md#SP_CTX_02_03)), тож якорем він бути не може; це лишається чинним. Змінюється реакція: такий рядок у кінці діапазону належить наступній відповіді моделі (thinking, потім текст чи виклик), і згортанню він не потрібен.

## Subtasks

### Subtask: Аналіз, специфікація, код, перевірка
> Author: `da44d033` — Created: 14:44 — Last updated: 2026-12-31 12:02 — Status: `done`

**Goal:** рішення, згода розробника, специфікація й код, тести, рецензія.

**Phase start:** `▶ fix:analysis · chat українська / docs українська · style meticulous · rules на шляхах: SPEC-01..06, DOC-01..02, CONC-01..03, STRUCT-01..09, ERR-01, PERF-01, PROC-01 · skills build/run-map · tools — · stage working`

**Progress:**
- [x] Маршрут: `fix` (Standard: поведінка в описаній специфікацією області, контракт PrepareEdits змінюється); нова задача; пункт беклогу → `promoted`
- [x] Аналіз (14:50), прочитано в коді:
  - `checkTarget` (`hooks/edits.ts`) для `collapse` відмовляє UNTRACKED_END, коли `thinkingOnly(rows[to])`; якорі правки — відбитки рядків `from`, `to` і рядків `keep`.
  - Діапазон тегу `disposable` (`hooks/tags.ts`) перевіряє себе тим самим `prepare` і бере `toAnchor` з рядка `to`, тож звуження має дійти й туди.
  - `regionOf` (`hooks/edits.ts`) дає згортці назву закритого блоку лише за точного збігу меж; звужена правка її втратила б.
  - Відповідь `context_edit` уже має канал рядків після відмов (`warnings` у `queueEdits`, `hooks/queue.ts`), відповідь `context_tag` — `out.lines`.
  - Порада кінця етапу (`hooks/stageadvice.ts`) кінець без рядків thinking рахує сама; звідки агенти беруть кінець на рядку thinking, у транскрипті 14071cf2 не видно (жоден текст мода його не називав).
- [x] Специфікація (14:51): NarrowEnd у [SP_CTX_02_03](../../docs/context_editor.edits.sp.md#SP_CTX_02_03), рядок NARROWED у 02_02 і 02_11, `region` у SP_FOLD_01_01, константа NARROWED, відсилки в 02_01, 02_32, пораді кінця етапу; очікування тестів — по рядку в `expectations.edits` і `expectations.tags`
- [x] Design sign-off (розробник: «Ок. Продовжуй»)
- [x] Код і тести (15:41): `narrowEnd`, `narrowed`, NARROWED і поле `notes` у `prepare` (`hooks/edits.ts`); `regionOf` порівнює звужений кінець блоку; `queueEdits` дає рядки у `warnings` (`hooks/queue.ts`); діапазон тегу (`hooks/tags.ts`); порада кінця етапу бере ту саму `narrowEnd` (`hooks/stageadvice.ts`). Тести: `edits.test.ts` (2), `tags.test.ts` (2). Набір задачі 959/959 у 24 файлах, `tsc` 0, validate і skill-limits пройшли. Живого прогону не було: зміна в чистих модулях, `unobserved` для хоста.
- [x] Рецензія (15:52): раунд 1, standard, full — без `must`; 2 `should`, 2 `prefer`, усі виправлено; раунд 2 — `confirm` головним агентом (diff проти приписаних виправлень, набір задачі зелений).
  - Fix `region-narrow-unreachable` (should): `regionOf` знову з двома параметрами; речення про `region` у SP_FOLD_01_01 і SP_CTX_02_03; тест з блоком `#1..#4`. Факт: кінець блоку — розрізняльний рядок, власник `markBefore`, `hooks/stages.ts`.
  - Fix `tag-narrowed-then-refused-untested` (should): випадок `index: 3, to: 5` у тесті TSTX-6 і в рядку очікувань.
  - Fix `stageadvice-doc-header` (prefer): дата файла і рядок у журналі парасольки SP_CTX (файл свого журналу не має).
  - Fix `active-context-stale` (prefer): рядок Resume і рядок задачі.
  - Поза обсягом → беклог PL_CTX `TD_20261230_155204_brief-collapse-end` (`targets()` у `hooks/capabilities.ts` бере кінець згортання з останнього якоря, тобто з рядка `keep`).
  - Тести задачі, причина лишити: «PrepareEdits — звуження і інші перевірки» — порядок перевірок і рядок NARROWED за відмови; «context_edit — згортання з кінцем лише з thinking» — відповідь інструмента, `region` і відкладений виклик.
- [x] Commit sign-off (2026-12-31 12:02): розробник — «Ok. Продовжуй»

**Рішення виконавця (рівень специфікації й коду, поза зоною розробника):**
- D1 — звужувати, а не відхиляти: кінець `to` переходить назад через рядки лише з thinking до першого іншого рядка, не далі за `from`. Діапазон лише з таких рядків відхиляється, як досі (UNTRACKED_END). owner: executor · level: spec.
- D2 — відповідь `context_edit` називає звуження рядком NARROWED після відмов, для правки прийнятої чи відхиленої пізнішою перевіркою (її відмова називає вже звужений діапазон); правка в черзі, звіти й журнал несуть нові межі. owner: executor · level: spec.
- D3 — назва закритого блоку (`region`) порівнюється з правкою після звуження; `regionOf` не змінено. owner: executor · level: code. Виправлено 15:52 за знахідкою рецензії: перша версія звужувала й кінець блоку, але блок на рядку thinking не закінчується (`markBefore` у `hooks/stages.ts` ставить межу на розрізняльний рядок), тож та гілка була недосяжна.
- D4 — діапазон тегу `disposable` звужується так само, і відповідь `context_tag` каже про це рядком; коли звужений кінець збігся б з першим рядком, відмова BAD_RANGE лишається (діапазон тегу має щонайменше два рядки). owner: executor · level: spec.
- D5 — діапазон нотатки (`context_note`, UNTRACKABLE) не змінюється: серед відмов у транскриптах його немає. owner: executor · level: spec.


## Activity Log

- 2026-12-30 14:44 — задачу відкрито з пункту беклогу `TD_20261230_142350_thinking-range-end` (`da44d033`)
- 2026-12-31 12:02 — задачу закрито: звуження кінця діапазону в коді й специфікації, рецензія пройдена, коміт погоджено (`da44d033`)
