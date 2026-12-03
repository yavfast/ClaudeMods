# Task: Сторінка «Сесія»: після початку нового завдання не скинулись статуси етапів попереднього

> **Task ID:** `task_20261203_160950_new-task-stages`
> **Created:** 2026-12-03 16:09
> **Last updated:** 2026-12-03 16:42
> **Status:** `done`
> **Contributors:** `21643c58`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `code` — `mods/visual/hooks/session/keeper.ts` (`opPlan`); spec `SP_SESS_02_02`, concept `C_SESS_03_09` |
| **Pipeline phase** | `fix` |
| **Role style** | `n/a` — default |
| **Stage** | `working` — мод працює щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `SP_SESS_02_02` (операція `plan`), `C_SESS_03_09` (крайові випадки) |

## Intent

- **Goal (why):** у сесії 4sharedFlutter (`fe681b55`, сторінка на 127.0.0.1:39661) агент почав нове завдання й оголосив новий план, а сторінка показала етапи нового завдання вже виконаними (прогрес 83 % на старті).
- **Target state:** новий план нового завдання починається з усіх етапів `planned`; статуси, спроби, пункти, нотатки й метрики етапів попереднього завдання не переходять у нове.
- **Expected result:** у наступних сесіях після нового завдання сторінка показує прогрес від 0 і агент веде етапи без відмов `BAD_TRANSITION`.
- **Intent verdict:** met — `opPlan` з `new: true` починає всі етапи з `planned`, прибирає нотатки, метрики й позначки фокусу етапів попереднього завдання (тест регресії); перевірки наживо не було (`unobserved`: сесія 4sharedFlutter працює зі старим кодом мода).
- **Outcome check:** pending — перша сесія після коміту, де ведучий починає нове завдання: план з `new: true` показує прогрес 0 %; без `new` зі зміненою назвою — рядок `warning:` у відповіді.

## Description

Факти (транскрипт `~/.claude/projects/-home-yavfast-Projects-4sharedFlutter/fe681b55-….jsonl`, стан `~/.claude/visual/fe681b55-…/sess/view.json`), час UTC: 10:31 — `plan` «ANDROID-8024 — офлайн-режим, виправлення після QA (раунд 1)», етапи analysis, implement, review, verify, commit; 13:03 — усі `done`; 13:14 — людина: «Ок. Виправ виявлені помилки»; 13:18 — `plan` з іншою назвою й метою, етапи analysis, design, implement, review, verify, commit → `plan rev 24: 6 stages (5 kept from the earlier plan)`; 14:02 — `stage design done then implement` → `BAD_TRANSITION: design is planned`; нотатки нового завдання агент далі чіпляв до «виконаних» analysis і implement. Причина: `opPlan` (`keeper.ts`) зіставляє етапи нового плану зі старим лише за `id` і зберігає їхній статус, спроби й пункти — так велить SP_SESS_02_02, а концепт (C_SESS 3.9) знає лише «план змінився посеред роботи», не нове завдання в тій самій сесії. Id етапів dev-flow (analysis, implement, …) однакові від завдання до завдання. — `21643c58`

## Subtasks

### Subtask: Діагностика й виправлення
> Author: `21643c58` — Created: 16:09 — Last updated: 16:42 — Status: `done`

**Goal:** знайти причину й зробити так, щоб нове завдання починало план з нуля.

**Phase start:** `▶ fix:analysis · chat українська / docs українська · style n/a · rules concurrency, structure, error-handling, performance (mods/*/hooks/**) · skills session-view, claude-code · tools phase-start (failing → вручну) · stage working`

**Progress:**
- [x] Аналіз: причина — зіставлення етапів за `id` без межі завдання (`opPlan`, SP_SESS_02_02)
- [x] Design sign-off — «за якою ознакою plan розпізнає нове завдання» → «Явне поле new: true»; «нотатки попереднього завдання» → «Прибрати зі сторінки (Recommended)». Рішення агента (SP_SESS_DEC_33): попередження NEW_TASK_HINT, коли назва змінилась без `new`, а етапи зберегли статус; `new` без плану ведучого — як перший план
- [x] Документи до коду: C_SESS_DEC_27, 3.1, 3.9 (`session_view.core.concept.md`, покажчик у парасольці); SP_SESS_02_01, 02_02, 05_01, DEC_33 (`session_view.core.sp.md`, покажчик у парасольці); `docs/_index.md`
- [x] Реалізація: `opPlan` — гілка `fresh`, підсумок зі статусами збережених етапів, попередження (`hooks/session/keeper.ts`); поле `new` і тип `boolean` (`hooks/session/tool.ts`); тест регресії (`tests/session.keeper.test.ts`)
- [x] Перевірка: tsc чистий (13 с); `claude plugin test mods/visual` — 192/192 (38 с, load ≈ 2,4); `claude plugin validate mods/visual` — passed; `TOOL_TEXT_SESS` — 2565 символів (≤ 3500)
- [x] Рецензія, раунд 1 (full, standard): WARNINGS — виправлено всі чотири: тест нового завдання з етапом, що виконується, поза новим планом; `new` діє над планом будь-якого джерела (DEC_33 переглянуто — моє звуження суперечило C_SESS_DEC_27 і рішенню розробника); DEC_27/DEC_33 у змісті; імена `keptFrom`, `keptStages`, `carried`. З розділу Unobserved — фокус об'єктів карти зберігав id етапів попереднього завдання: `dropStages` (`hooks/session/measure.ts`) прибирає їх з `ObjectFocus.stages`, `lastStage`, `FocusMark.stageId`; tsc чистий, 192/192
- [x] Рецензія, раунд 2 (delta, standard): WARNINGS — 4 знахідки раунду 1 закрито; нова (should, залишок ідентичності раунду 1 #2): нотатки бувають і без плану (`opNote` без `stage`, оповідач) — `fresh` = `new: true` і (план або нотатки); DEC_33, 05_01, тест; коментар `narrator.ts` про фокус
- [x] Раунд 3 (confirm, механічно — знахідка не `must`): `session.keeper`, `session.measure`, `session.state`, `session.narrator` — 14/14; tsc чистий
- [x] Harvest: правило STRUCT-07 (should, `rules/structure.md`) — відповідь інструмента називає збережений стан зі значеннями; run map — тривалості `mods/visual`
- [x] Commit sign-off — «Так, і todo про нотатки оповідача»: todo — у backlog PL_SESS («Нотатки оповідача після першого плану ведучого»)

**Next:** — (завдання закрито)

**Activity:**
- 16:09 — питання агентові сесії «ANDROID-8024 follow-up defects» (як зрозумів `5 kept`, який сигнал нового завдання природний)
- 16:10 — відповідь агента: мав на увазі нове завдання; «5 kept from the earlier plan» прочитав як збережені визначення етапів, не статуси; природний сигнал — змінена назва, ясніше — `new: true` або перелік збережених статусів у відповіді
- 16:38 — рецензія раунду 2: моє звуження DEC_33 («нотаток без плану не буває») хибне — `opNote` без `stage` приймає нотатку без плану; виправлено
- 16:42 — spotted: C_SESS 3.1 vs код щодо нотаток оповідача після першого плану ведучого → backlog PL_SESS

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over (identity → severity, recurrence, prescribed fix[, bypassed list]) |
|-------|-------|------|-------|----------|---------|--------------------------------------------------------------------------------|
| 1 | full (round 1) | full | standard — виконуваний код, змінений контракт `plan` (поле `new`, текст відповіді), скидання стану; виклики лише в частині сесії `mods/visual` | — (не знято) | WARNINGS | `tests/session.keeper.test.ts#test-gap:fresh-keeps-running-stage` → should, 1, вхід рядка 05_01 (a, c при b running) · `docs/session_view.core.sp.md#spec-conflict:fresh-needs-keeper-plan` → should, 1, (b) скидати над планом будь-якого джерела · `#docs-sync:contents-dec` → nit, 1, DEC_27/DEC_33 у змісті · `keeper.ts#naming:carried-vs-spec` → prefer, 1, імена коду за псевдокодом |
| 2 | delta of round 1 | delta | standard | знімок раунду 1 (`git diff HEAD` → scratchpad) | WARNINGS | carry-over 1–4 → fixed · `docs/session_view.core.sp.md#spec-conflict:notes-without-plan` → should, залишок #2, `fresh` = план або нотатки |
| 3 | fix of round 2 | confirm (mechanical) | — | — | PASS | — |
