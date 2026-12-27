# Task: context-editor — агент відповідає на пораду мода, а не оминає її мовчки

> **Task ID:** `task_20261227_122619_suggestion-answer`
> **Created:** 2026-12-27 12:26
> **Last updated:** 2026-12-27 13:18
> **Status:** `done`
> **Contributors:** `775a4b64`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `spec` — [SP_CTX, порада й стартовий текст](../../docs/context_editor.stageadvice.sp.md), [SP_CTX_02_37](../../docs/context_editor.telemetry.sp.md) |
| **Pipeline phase** | `done` |
| **Role style** | `deliberate` — default |
| **Stage** | `working` — мод керований, працює в кожній сесії |
| **Traceable ID** | C_CTX / SP_CTX / PL_CTX (фаза 51) |

## Intent

- **Goal (why):** сесія на Opus 5.6 в іншому проєкті отримала шість порад стиснути контекст і жодної не зважила: ні виклику, ні причини відмови, навичку `context-stages` не відкрито. Розробник: «бери цю задачу у роботу. Додатково: коли агент бачить рекомендацю про використання навички та не хоче її використовувати, то він повинен аргументувати таку відмову у чаті та сформулювати умови, за яких він її застосує. Для цього він повинен прочитати відповідний SKILL.md».
- **Target state:** на пораду мода агент або діє, або каже в чаті причину відмови й умови, за яких застосує пораду; відмовляє він, прочитавши навичку. Тексти мода не прив'язані до версії моделі («До версії не прив'язуватись»).
- **Expected result:** у живих прогонах на Opus 5.6 і Sonnet 5.6 («Перевіряти на opus 5.6 та sonnet 5.6, бо попередньої версії моделі вже не буде») агент відповідає на кожну пораду. (Оцінку окупності за етапами плану, що лишилися, відхилено виміром: див. Progress, концепт.)
- **Outcome check:** частка порад із відповіддю (правка або відмова з причиною в чаті) у нових сесіях розробника — trigger: 10 нових сесій від 30 запитів після коміту; разом з OUT_20261224_01 задачі `stage-adoption`.

## Description

Джерело — повідомлення агента проєкту circuitjs1_desktop (сесія f25db886, 2026-12-27): знахідки й сім рекомендацій. Що з них береться (оцінка агента, показана розробникові перед «бери у роботу»):

1. Правило відповіді на пораду (рек. 1, слова розробника вище): діяти або відмовити з причиною й умовами в чаті, прочитавши навичку.
2. Тригер навички у формі «умова, дія, порядок» (рек. 3) — як у `session_view`, де він спрацював у тій самій сесії.
3. Оцінка окупності зважає на етапи плану, що лишилися (рек. 6): у тій сесії три «на межі» окупилися б, дві «вигідно зараз» наприкінці — ні.
4. Текст про мить і дешевий шлях (рек. 4, 5): кінець етапу — окремим повідомленням; кінець ходу для застосування — не зупинка для людини.
5. Лічильник порад без відповіді в самій пораді (рек. 2, м'яка частина). Відмову в старті наступного етапу не беремо: мод дає можливість, рішення за агентом.
6. Перевірка (рек. 7, змінена розробником): Opus 5.6 і Sonnet 5.6, одна версія мода; міряти частку порад із відповіддю.

**Обмеження:** моди дають можливість, рішення за агентом; без хуків, що стежать за власними правилами агента; затримка й токени кожного рядка рахуються.

## Subtasks

### Subtask: Проєкт змін і реалізація
> Author: `775a4b64` — Created: 12:26 — Last updated: 13:18 — Status: `done`

**Goal:** концепт, специфікація, план фази 51 PL_CTX; після згоди розробника — код, тести, рецензія, живі прогони.

**Phase start:** `▶ implement · chat українська / docs українська · style deliberate · rules CONC-01..03, STRUCT-01..09, ERR-01, PERF-01..03, TEST-01..02, DOC-01..02, PROC-01 · skills claude-code/plugin-hooks, build/run-map · tools — · stage working`

**Progress:**
- [x] Маршрут: architectural (змінюється рішення C_CTX_DEC_45 «мод лише радить»), нова задача, upstream: 0 incoming · 0 unpushed
- [x] Концепт: C_CTX_DEC_49 (правило відповіді, варіант B) і C_CTX_DEC_50 (прохання відкрити навичку замість уривка, варіант B) — обидва `proposed` до design sign-off; §3.2 методів, §1 парасольки, §4 ядра, покажчик, глосарій (2 терміни). Рек. 6 (оцінка за етапами плану) відхилено виміром: `context-usage/forecast.py`, 1 419 кінців етапів, чинне правило точне в 1 237 з 1 350
- [x] Специфікація: SP_CTX_02_85 SuggestionAnswer (AnswerText у кожному рядку поради, лічильник `hint.given`), SP_CTX_02_86 StartRequest (START_REQUEST замість уривка навички, прапорець `guideOpened`; замінив 02_76), SP_CTX_DEC_54 (агент); узгоджено 02_27, 02_37, 02_75, 01_10, константи, очікування, C_ENV 02_10, reload 02_84
- [x] План: PL_CTX_P51 — 8 кроків, `docs/context_editor.p51.plan.md`; парасолька `active`
- [x] Design sign-off 12:43 — розробник: C_CTX_DEC_49 = B, C_CTX_DEC_50 = B, межі — лише context-editor (інші моди — todo `TD_20261227_124400_skill-refusal-other-mods`)
- [x] Код і тести, кроки 1–7 плану (12:53): 550 тестів 10 файлів (hints, stageadvice, stages, queue, rows, handoff, tags, hostrows, compaction, capabilities), tsc, `plugin validate`, `skill-limits.sh` (SKILL.md 8985/9000) — чисто; пам'ять агента про моделі живих прогонів оновлено
- [x] Рецензія (13:14): раунд 1 `full` — 0 must, 8 should, 6 prefer, усі виправлено; раунд 2 `confirm` — підтверджено (564 тести 11 файлів, tsc, `plugin validate`, `skill-limits.sh` 8999/9000)
- [x] Живі прогони S1–S3 (13:22), драйвер `.dev_flow/cache/live-test/suggestion-answer/live.py`: Sonnet 5.6 і Opus 5.6 — pass у всіх трьох; обидві моделі відкрили навичку першим викликом, на пораду відповіли відмовою з причиною й умовою (роботи лишалося два кроки); вердикти й `unobserved` — §05 специфікації
- [x] Commit sign-off (13:18): розробник — «commit & push»

**Review Rounds:**

| Round | Mode | Level | Baseline | Result | Carry-over |
|-------|------|-------|----------|--------|------------|
| 1 | full | standard | `e668ce127bdd1536556c1df7f16433df9662ef68` | 0 must · 8 should · 6 prefer | bare-tool-names-without-skill, env-pointer-lost-when-guide-opened, intro-pointer-gate-in-register, skill-lost-required-sentences, stale-statements-of-changed-rule, person-prompt-vs-any-prompt, decision-records-form, new-tests-keep-reasons, given-without-tokens-row, stale-code-comments, small-code-points, dec54-rationale-long-skill, tool-names-check-narrowed, task-file-consistency |
| 2 | confirm (головний контекст) | — | `60aee6d486de21ec91f5a7e45bf16b970a326d37` | кожне виправлення звірено з приписаним; набір тестів задачі зелений | — (person-prompt-vs-any-prompt: речення варіанта B концепту — назвати розробникові на commit sign-off) |

**Fix records (раунд 1 → 2):**
- F1 bare-tool-names: `suggestionText` пише `${OWN_TOOLS}context_edit|context_tag|context_list`. Новий факт: повна назва = `mcp__context-editor__<name>` — власник `hooks/rows.ts:298` (OWN_TOOLS); правило — `.dev_flow/rules/structure.md` STRUCT-08. Рядок псевдоніма (`aliases.ts:180`, поза diff) лишено голим: іде з кожним викликом, після нього завжди стоїть виклик.
- F2/F3 env-pointer, gate-in-register: `introWith(read, pointer)` у `hooks/stages.ts`; `DeliverIO.intro` повертає `{ text?, first }`, `markIntroduced` — коли `first` і промпт увійшов; `withPointer` вилучено. Нові факти: вказівка сама, коли навичку відкрито (власник — SP_ENV_02_10, оновлено); `introduced = true` незалежно від тексту (власник — псевдокод SP_CTX_02_27, так і було написано). Тест: «SessionIntro — вказівка на огляд середовища».
- F4 skill sentences: SKILL.md «queued when `context_tag` closes the stage»; решту вимог знято з таблиць SP_CTX_02_27 і SP_CTX_02_84 з приміткою фази 51. Факт «позначка етапу плану замін не ставить» — власник SP_CTX_02_75.
- F5, F6, F7, F9, F12, F14: рядки документів, названі у звіті, вирівняно; DEC_54 дістав owner і level, покажчик — рядок; «Spotted» STRUCT-08 — приклад оновлено.
- F10, F11: чотири коментарі; `guideOpened` у перевірці реєстру лише `true` (власник SP_CTX_01_10); `skillNameOf` у `hostrows.ts`; один імпорт.
- F13: `skill-limits.sh` перевіряє кожну назву `context_*` з `hooks/*.ts` у першому реченні навички.
- F8 keep reasons (трейлери `Keep-Test:` коміту): «OpensGuide — навичку відкрито» — complex (вікно копій, двері, походження); «SuggestionAnswer — лічба» — complex (три записувачі одного стану); «SessionIntro — вказівка на огляд середовища» — complex (чотири стани реєстру × вказівка); «SessionIntro — Intro», «SessionIntro — START_REQUEST», «AnswerText — що агент винен пораді» — spec (літерали, які читає агент: рядки констант і §05 SP_CTX_02_85/02_86); рядки `standingTags` у capabilities — доповнення наявного тесту. Коментарі `// keep:` з тестів прибрано.

**Work list:** `concept` · closed 12:31 — check 0 · report 1 (primer refreshed v7 → v8: названо у звіті design sign-off) · open 1 → carried

**Work list:** `verify` · closed 13:18 — check 0 · report 4 (названо на commit sign-off: primer v7 → v8; todo collapse-unmatched-media; todo skill-refusal-other-mods; речення варіанта B «з кожним промптом людини» проти коду) · open 0

Перевірка результату OUT_20261224_01 (`stage-adoption`) лишається відкритою в журналі зі своїм тригером; цю задачу міряє OUT_20261227_01.

**Activity:**
- 2026-12-27 12:26 — задачу відкрито за повідомленням агента іншого проєкту й словом розробника

## Coordination Notes

—

## Blocking Issues

—

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Task | [task_20261224_102000_stage-adoption](task_20261224_102000_stage-adoption.md) | попередня задача: фаза 49, виміри 99 сесій — `775a4b64` |
| Spec | `docs/context_editor.stageadvice.sp.md` | SP_CTX_02_75–02_76, DEC_49: порада на кінці етапу, стартовий текст — `775a4b64` |
| Cache | `.dev_flow/cache/live-test/context-usage/` | скрипти виміру й відтворення кінців етапів — `775a4b64` |

## Shared Activity Log

- 2026-12-27 12:26 [775a4b64] — created task
- 2026-12-27 13:18 [775a4b64] — done: порада мода закінчується правилом відповіді, з промптом іде прохання відкрити навичку; живі S1–S3 на Sonnet 5.6 і Opus 5.6 — pass

---

*This is a shared file. Each contributor owns their own subtask block and their own tagged entries in shared sections. See `phases/status.md` (dev-flow skill) for the full protocol.*
