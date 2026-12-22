# Task: Кнопки картки й панелі: рядок над малюнком, іконки замість назв, окрема група видів

> **Task ID:** `task_20261202_084109_card-toolbar-icons`
> **Created:** 2026-12-02 08:41
> **Last updated:** 2026-12-02 13:42
> **Status:** `done`
> **Contributors:** `claude-session-0add5ec7`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `spec` — [visual.places.sp.md](../../docs/visual.places.sp.md) §02_12 (картка), §02_13 (панель) |
| **Pipeline phase** | `fix` |
| **Role style** | `investigative` — default (`fix:analysis`) |
| **Stage** | `working` — мод працює щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `SP_VIS` / `PL_VIS` |

## Intent

- **Goal (why):** розробник у чаті й на панелі VS Code бачить рядок кнопок під малюнком і довгі текстові мітки; хоче компактніший і зрозуміліший рядок керування.
- **Target state:** розробник: «панель з кнопками перенести над зображенням; назви замінити на відповідні іконки з емодзі або спеціальних унікодних символів; кнопки з групи Picture | Source | Data якось відділити від інших».
- **Expected result:** у картці під викликом `show` і на панелі `Visualizations` рядок кнопок стоїть над малюнком, кнопки показують іконки, група видів (`Picture` · `Source` · `Data`) візуально відділена від дій.

## Outcome

Фаза 17 PL_VIS (SP_VIS_02_12–02_13): рядок кнопок над малюнком, мітки «іконка + слово», поточний вид — жирні літери Unicode, роздільник `│` між видами й діями, «Show as» окремим рядком (`Box` REPS_CELLS = 25); висоту й стиль тексту кнопки у VS Code мод не задає.

**Commits:** a4c9df0 (2026-12-02)

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261202_084109_card-toolbar-icons.md`.
