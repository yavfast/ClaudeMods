# Task: Шаблони команд named-values: специфікація, план, реалізація

> **Task ID:** `task_20261217_162611_command-templates`
> **Created:** 2026-12-17 16:26
> **Last updated:** 2026-12-17 22:20
> **Status:** `done`
> **Contributors:** `fc63a7c2`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `plan` — `docs/named_values.p13.plan.md` (фаза 13) і парасолька `docs/named_values.plan.md` (DEC_09, DEC_10); специфікація — набір SP_NVAL з `named_values.templates.sp.md`; концепт — C_NVAL 3.11, DEC_22, DEC_23 |
| **Pipeline phase** | `done` |
| **Role style** | `meticulous` — default для `verify` |
| **Stage** | `prototype` — мод named-values установлено на машині розробника в області user; зовнішніх користувачів немає |
| **Traceable ID** | `PL_NVAL` фаза 13 (`PL_NVAL_P13`); специфікація `SP_NVAL`; концепт `C_NVAL` §3.11 |
| **Todo** | `TD_20261217_160135_command-templates-spec` (promoted) |

## Intent

- **Goal (why):** людина розуміє, що запускає агент: семантичне ім'я шаблону з названими й описаними параметрами замість складної команди з незрозумілими прапорцями. Слова розробника (2026-12-17): «Основна проблема, яку вирішують аліаси - це те, що користувач не розуміє команд або назви та значення аргументів, тому це є спробою заміни та семантично зрозумілі поняття.» Токени — ціна, не мета.
- **Target state:** мод named-values виконує шаблони команд за C_NVAL 3.11, DEC_22, DEC_23: виклик `※ім'я(k=v, …)` у Bash, значення параметрів як дані (`sh -c` з аргументами), довідка шаблону окремими полями (запис `values`, файли просторів), відмова з довідкою до запуску, рядок команди шаблону для людини.
- **Expected result:** специфікація SP_NVAL для шаблонів команд, фаза плану PL_NVAL, код у `mods/named-values` з тестами, рецензія, перевірка наживо, коміт за згодою розробника (inferred: межі фаз — з запису todo «Architectural — spec, plan, implement, verify»).

## Outcome

фаза 13 PL_NVAL (план `completed`): шаблони команд — виклик `※ім'я(k=v, …)` у Bash, значення даними (`sh -c` з позиційними аргументами), лише змінна оболонки у значенні (SP_NVAL_DEC_22, розробник), довідка в `read`, переліку на старті й рядку субагента, рядок команди шаблону через `$.ui.log`, тема навички `templates`; специфікація `named_values.templates.sp.md` (DEC_16–DEC_23); рецензія: 7 раундів (1–6 FAIL → must закрито; 7 WARNINGS); verify: серія 1 pass (I8 наживо 44/44, §05_03), серія 2 — TD_20261217_221814.

**Commits:** 7b0704a (2026-12-17)

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261217_162611_command-templates.md`.
