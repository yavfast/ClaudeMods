# Task: опис інструмента `values` у межу хоста

> **Task ID:** `task_20261228_115020_values-description`
> **Created:** 2026-12-28 11:50
> **Last updated:** 2026-12-28 14:17
> **Status:** `done`
> **Contributors:** `d7114bae`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `spec` — [SP_NVAL_01_08](../../docs/named_values.data.sp.md#SP_NVAL_01_08) |
| **Pipeline phase** | `done` |
| **Role style** | `meticulous` — default |
| **Stage** | `working` — мод встановлено, працює в кожній сесії |
| **Traceable ID** | SP_NVAL |

## Intent

- **Goal (why):** хост 2.1.358 передає моделі лише перші 4 096 символів опису, а він мав 4 358: порада про робочу теку субагента, відмова невідомого імені й вказівка на навичку до моделі не доходили (беклог PL_NVAL).
- **Target state:** модель читає опис `values` цілим; довший за межу опис не проходить тест.
- **Expected result:** у терміналі немає рядка «reaches the model up to its first 4096», а агент бачить кінець опису.

## Subtasks

### Subtask: Скорочення, перевірка
> Author: `d7114bae` — Created: 11:50 — Status: `done`

**Progress:**
- [x] Згода розробника на задачу — «Ок. Продовжуй» на пропозицію скоротити опис
- [x] Текст, DESCRIPTION_MAX, тест, специфікація, пункт беклогу
- [x] Тести (`tool`, `agents`, `start`): 39 pass; tsc — чисто; `plugin validate` — passed; `skill-check.sh` — чисто
- [x] Живий прогін у терміналі (2.1.358, sonnet): рядка хоста про обрізання немає; агент дослівно процитував два останні речення опису. VS Code і stream-json — `unobserved`: межа та сама в хості
- [x] Рецензія, раунд 1 (чистий контекст, standard): pass; 0 must · 1 should · 2 prefer; виправлено всі три
- [x] Раунд 2 — confirm у головному контексті: виправлення за приписом, рядок специфікації дорівнює коду
- [x] Commit sign-off — «ок» розробника на коміт і push

**Рішення виконавця:**
- D1 — межа стоїть у тесті текстів, а не в `tests/skill-check.sh`, як казав беклог: тест читає сам рядок, а скрипт витягав би його з коду регулярним виразом. owner: executor · level: code
- D2 — прибрано лише те, що є в схемі чи навичці, і повтор імен RUNTIME; протокол аліасів розробника дослівний. owner: executor · level: spec

**Fix records (раунд 1 → 2):**
- W1 — правило імен повернуто записом `[A-Za-z_][A-Za-z0-9_]*`, опис — 4 086 символів; рядок §01_08, довжини, вираз у тесті текстів: без правила ім'я з дефісом мовчки обрізається
- W2 — коментар DESCRIPTION_MAX з ID, без порожнього рядка; W3 — `scratchpad` без дужок
- Spotted — пункт 14 plugin-hooks доповнено спостереженням на 2.1.358

**Baseline:** `ddd5bf1bf03f4d8a1a318e361e2a15b76cf2c887`, full, standard

## Shared Activity Log

- 2026-12-28 11:50 [d7114bae] — created task
- 2026-12-28 14:17 [d7114bae] — subtask "Скорочення, перевірка" → done; task done
