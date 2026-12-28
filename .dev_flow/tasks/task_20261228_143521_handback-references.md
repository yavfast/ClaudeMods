# Task: named-values: підсумковий звіт субагента лишається текстом

> **Task ID:** `task_20261228_143521_handback-references`
> **Created:** 2026-12-28 14:32
> **Last updated:** 2026-12-28 15:13
> **Status:** `done`
> **Contributors:** `d7114bae`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `concept` — [C_NVAL_DEC_24](../../docs/named_values.concept.md#C_NVAL_DEC_24); `spec` — [SP_NVAL_02_03](../../docs/named_values.refs.sp.md#SP_NVAL_02_03) |
| **Pipeline phase** | `done` |
| **Role style** | `meticulous` — default |
| **Stage** | `working` — мод встановлено, працює в кожній сесії |
| **Traceable ID** | C_NVAL / SP_NVAL |

## Intent

- **Goal (why):** звіт субагента, що цитує посилання чи виклик шаблону, мод відмовляв цілком або мовчки міняв (TD_20261217_155500_handback-references).
- **Target state:** текст підсумкового звіту мод не розгортає й не відмовляє; тексти мода кажуть це субагентові.
- **Expected result:** живий прогін — звіт з невідомим посиланням і позначкою захоплення приймають з першого разу, головний агент дістає його дослівно.

## Subtasks

### Subtask: Рішення, код, перевірка
> Author: `d7114bae` — Created: 14:32 — Status: `done`

**Progress:**
- [x] Причина й обсяг: 164 звіти в транскриптах проєкту від 2026-12-12, 57 з позначкою. До речення про подвоєння — 7 відмов; після (81 звіт) — 0 відмов, 1 тихе захоплення, 1 підстановка відомого імені — `observed`. Повідомлення між агентами (`SendMessage`): 182, жодної відмови
- [x] Згода розробника — «Ок. Продовжуй» на пропозицію, щоб цитата у звіті лишалася текстом
- [x] C_NVAL_DEC_24, 3.1, 3.6; специфікація (refs §02_03, data §01_08, verify, tool)
- [x] Код: UNEXPANDED_FIELDS, TOOL_DESCRIPTION, SPAWN_LINE; тест у `refs.test.ts`
- [x] Тести (`refs`, `tool`, `agents`, `constants`, `templatehooks`): 75 pass; tsc — чисто; `plugin validate` — passed; `skill-check.sh` — чисто
- [x] Живий прогін `.dev_flow/cache/live-test/handback/run.py` (2.1.358, stream-json, Sonnet 5.6): режим auto — `SubagentHandback` прийнято з першого разу, цитата дослівна в головного агента; типовий режим — інструмента немає, звіт іде кінцевим текстом, теж дослівно. Термінал і VS Code — `unobserved`. До зміни — відмови в транскриптах
- [x] Рецензія, раунд 1 (чистий контекст, standard): 0 must · 5 should · 7 prefer; виправлено все, крім SKILL.md (файл на межі 4 000 символів, виняток названо в `reference.md`)
- [x] Раунд 2 — confirm у головному контексті: виправлення за приписом, числа перелічено; 75 pass, tsc і перевірки чисті, живий прогін повторено в режимах auto й типовому — дослівно
- [x] Commit sign-off — «ок» розробника на коміт з правками концепту і push

**Рішення виконавця:**
- D1 — подвоєна позначка у звіті доходить подвоєною: згортати її означало б знову правити текст звіту. owner: executor · level: spec
- D2 — `SendMessage` лишається з розгортанням: іншій сесії значення SESSION не видно, а відмов не було. owner: executor · level: spec
- D3 — місце в описі звільнено словами «named-values» і «own» та сполучником; протокол аліасів дослівний. owner: executor · level: spec

**Fix records (раунд 1 → 2):**
- S1, S2, S3 — C_NVAL_DEC_24: лічба звітів, підстави відмови від C, Rationale; refs §02_03
- S4 — навичка `named-values-evidence.md`; S5 — діапазони рішень до DEC_24
- P — core.concept (Updated, Changelog), README, SPAWN_LINE (`SendMessage` розгортається), `agent_id`, кома в 3.6, аргумент режиму в `run.py`
- Spotted — plugin-hooks 101: коли хост дає `SubagentHandback`

**Baseline:** `e64f2d2`

## Shared Activity Log

- 2026-12-28 14:32 [d7114bae] — created task
- 2026-12-28 14:49 [d7114bae] — рецензія пройшла, чекає згоди на коміт
- 2026-12-28 15:13 [d7114bae] — subtask "Рішення, код, перевірка" → done; task done
