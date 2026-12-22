# Task: Маскування `named-values` над чужим `context` результату (TD_20261219_143834)

> **Task ID:** `task_20261220_085852_named-values-context-mask`
> **Created:** 2026-12-20 08:58
> **Last updated:** 2026-12-20 09:27
> **Status:** `done`
> **Contributors:** `claude-session-c15f6098`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | [SP_NVAL_02_05](../../docs/named_values.hooks.sp.md#SP_NVAL_02_05) — Mask; todo [TD_20261219_143834_named-values-context-mask](../todos/_index.md) |
| **Pipeline phase** | `fix` — done |
| **Role style** | `meticulous` — default for `fix:verify` |
| **Stage** | `working` — моди працюють щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `C_NVAL` / `SP_NVAL` / `PL_NVAL` |

## Intent

- **Goal (why):** коли плагін нижче за `named-values` у ланцюгу `tool.call` додав до результату `context` з прихованим значенням (повернене `next-steps` при `named-values` вище — прогін nv3i), агент має отримати результат і нотатки замаскованими, а не відмову без змісту.
- **Target state:** розробник (`/dev-flow fix`, 2026-12-20): «fix TD_20261219_143834_named-values-context-mask»; запис TD: «Маскування `named-values` ламається, коли плагін нижче додав до результату `context` з прихованим значенням … витоку немає, губиться результат».
- **Expected result:** виклик, нотатки якого (від хуків нижче) містять приховане значення, повертає агентові вивід інструмента й ці нотатки з RefText замість вмісту; хост не відхиляє відповідь мода; `RESULT_WITHHELD` лишається лише для справжнього збою маскування; витоку прихованого вмісту немає.

## Outcome

SP_NVAL_DEC_24: Mask відповідає `{ deny }` із замаскованим результатом і нотатками хуків нижче, коли нотатка має приховане значення — хост бере записи `context` від `next` лише доповненими (plugin-hooks 207, зонд ctx-keep-probe c1; гіпотезу `ref` спростовано); живий прогін v1 pass; рецензія: раунд 1 WARNINGS (7 advisory) → раунд 2 confirm PASS; todo TD_20261220_092210_capture-notes.

**Commits:** 76c87c2 (2026-12-20)

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261220_085852_named-values-context-mask.md`.
