# Task: Методи dataviz у моді visual: навичка, палітра, тема й рецепти проєкту

> **Task ID:** `task_20261202_141831_dataviz-project-theme`
> **Created:** 2026-12-02 14:18
> **Last updated:** 2026-12-02 19:59
> **Status:** `done`
> **Contributors:** `claude-session-5f52d0ac`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `plan` — [visual.p18.plan.md](../../docs/visual.p18.plan.md) (фаза 18 PL_VIS) |
| **Pipeline phase** | `done` |
| **Role style** | `deliberate` — default |
| **Stage** | `working` — мод працює щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `C_VIS` / `SP_VIS` / `PL_VIS` |

## Intent

- **Goal (why):** перенести в мод visual знання вбудованої навички хоста `dataviz` (вибір форми, правила кольору, перевірена палітра) і дати проєкту власний вигляд малюнків, бо зараз вигляд жорстко задає мод.
- **Target state:** розробник: «адаптувати dataviz: навичка picture-design + палітра theme.ts. Палітру та шаблони ai-агент повинен мати змогу змінювати під проєкт». Рішення в діалозі (2026-12-02): шаблони — «Рецепти проєкту»; палітра, що не пройшла перевірки, — «Попередити й малювати»; тека — «.session-view/».
- **Expected result:** навичка `visual:picture-design` несе правила `dataviz`, які залежать від агента; палітра мода за замовчуванням проходить перевірки `dataviz` в обох темах; агент пише `.session-view/theme.json` (палітра проєкту), мод малює нею всі малюнки й каже в результаті `show`/`export`, що прийняв і що не пройшло перевірки; агент веде рецепти проєкту в `.session-view/`, і навичка каже їх читати й доповнювати.

## Outcome

Фаза 18 PL_VIS (C_VIS_DEC_18–20, SP_VIS_01_14, SP_VIS_02_21, DEC_17–18): палітра мода — еталонна `dataviz`; тема проєкту `.session-view/theme.json` з перевірками `dataviz` і звітом агентові в першому `show`/`export` сесії й після зміни; навичка `visual:picture-design` — розділи `Charts` і `Project` (рецепти `.session-view/recipes.md`); план PL_VIS — completed.

**Commits:** 7638d46 (2026-12-02)

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261202_141831_dataviz-project-theme.md`.
