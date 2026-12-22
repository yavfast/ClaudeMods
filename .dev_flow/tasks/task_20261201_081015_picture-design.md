# Task: Навичка вибору малюнка мода visual; малюнок — сама відповідь

> **Task ID:** `task_20261201_081015_picture-design`
> **Created:** 2026-12-01
> **Last updated:** 2026-12-01 09:21
> **Status:** `done`
> **Contributors:** `claude-session-9e215f88`
> **Autonomy:** `checkpoints`
> **Stage:** `working`

## Intent

- **Goal (why):** агент сам обирає вид і дизайн малюнка за змістом і місцем запиту, а малюнок у відповіді стоїть сам, без переказу текстом. Слова розробника (2026-12-01): «Потрібно створити навичку щодо вибору дизайну та типу відображення в залежності від контексту. За основу можна взяти https://github.com/cathrynlavery/diagram-design/blob/main/skills/diagram-design/SKILL.md» і «Зображення у відповіді вже є відповідю, тому його вже не потрібно додатково коментувати».
- **Target state:** мод `visual` постачає навичку `visual:picture-design` (`mods/visual/skills/picture-design/SKILL.md`); опис інструмента `show` (TOOL_TEXT) називає навичку й правило «малюнок — відповідь»; C_VIS (принцип 5, межі, нове рішення про навичку), SP_VIS і PL_VIS (фаза 14) описують це. Рамка запиту зі сторінки сесії не змінюється — розробник: «Ні, лише навичка й опис show» (2026-12-01).
- **Expected result:** свіжа сесія на прохання показати щось обирає компонент за змістом, тримає бюджет і не переказує малюнок текстом; навичка — у переліку навичок як `visual:picture-design`.

## Current Work Item

| Field | Value |
|-------|-------|
| Pipeline phase | done |
| Role style | `formal` |

## Outcome

Фаза 14 PL_VIS: навичка `visual:picture-design`, TOOL_TEXT — малювати щоразу, коли відповідь має візуальну форму (C_VIS_DEC_05 D), малюнок без переказу (DEC_14), навичка окремим рядком; беклог — діаграма Ганта й альтернативні представлення.

**Commits:** 4574608 (2026-12-01)

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261201_081015_picture-design.md`.
