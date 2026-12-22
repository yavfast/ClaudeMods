# Task: План на сторінці «Сесія» — без прийняття етапів, опис етапу під назвою з розгортанням

> **Task ID:** `task_20261202_142500_stage-descriptions`
> **Created:** 2026-12-02 14:25
> **Last updated:** 2026-12-02 19:19
> **Status:** `done`
> **Contributors:** `claude-session-05cdb6f3`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `plan` — [session_view.p15.plan.md](../../docs/session_view.p15.plan.md) (фаза 15 PL_SESS); концепт [session_view.interaction.concept.md](../../docs/session_view.interaction.concept.md) DEC_18 (переглянуто), [session_view.page.concept.md](../../docs/session_view.page.concept.md) §3.3, DEC_23; специфікація [session_view.page.sp.md](../../docs/session_view.page.sp.md) §02_26, DEC_28–29, [session_view.interaction.sp.md](../../docs/session_view.interaction.sp.md) §01_18–02_23 |
| **Pipeline phase** | done — [фаза 15 PL_SESS](../../docs/session_view.p15.plan.md#PL_SESS_P15) |
| **Role style** | `deliberate` — default |
| **Stage** | `working` — мод працює щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `C_SESS` / `SP_SESS` / `PL_SESS` (фаза 15) |

## Intent

- **Goal (why):** кнопка «прийняти» в кожному рядку плану не дає розробникові користі («Я не бачу практичного сенсу у цій процедурі прийняття кожного етапу»), а її колонка забирає місце в опису етапу, який обрізається.
- **Target state:** розробник: «Можна її прибрати, щоб збільшити місце для опису. Також, під сам опис можна збільшити місце»; про вигляд: «Під назвою, згорнутий до 2 рядків, але з можливістю розгорнути та прочитати повний опис. Можливо, структура опису буде більш складна, наприклад, складатися з підпунктів».
- **Expected result:** на сторінці немає кнопки «прийняти» й позначки «прийнято», агент не дістає запитів про прийняття; назва етапу стоїть у рядку повністю, опис — під нею до двох рядків; людина розгортає етап і читає повний опис: мету, пункти як підпункти, усі нотатки.

## Outcome

Фаза 15 PL_SESS (C_SESS_DEC_18 переглянуто, C_SESS_DEC_23, SP_SESS_02_26, DEC_28–29): позначку «прийнято» з її запитом до агента прибрано; опис етапу під назвою до двох рядків, етап розгортається натисканням до повного опису (подія `sess.stageopen`, стан `view.openStages`); рецензія — 3 раунди; тести 177 з 177.

**Commits:** 746bafd (2026-12-02)

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261202_142500_stage-descriptions.md`.
