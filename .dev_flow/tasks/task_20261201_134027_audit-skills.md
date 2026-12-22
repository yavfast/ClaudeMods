# Task: Аудит каталогу навичок

> **Task ID:** `task_20261201_134027_audit-skills`
> **Created:** 2026-12-01 13:40
> **Last updated:** 2026-12-01 15:03
> **Status:** `done`
> **Contributors:** `claude-session-742135fa`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `.dev_flow/skills/` — 4 домени, 14 файлів навичок |
| **Pipeline phase** | `audit` |
| **Role style** | `meticulous` — default |
| **Stage** | `working` — мод працює щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `n/a` |

## Intent

- **Goal (why):** каталог `.dev_flow/skills/` наростав у задачах PL_CTX, PL_VIS і PL_SESS; індекси, штампи свіжості й описи доменів розійшлися з файлами, а `phase-start` друкує `no stamp` для всіх навичок.
- **Target state:** індекси збігаються з файлами, штампи свіжості у формі `freshness:` навички dev-flow і відповідають установленому хосту, описи доменів — один рядок у межах `directive_max`; судження (злиття, видалення, поділ, суперечності) — пропозиціями розробникові.
- **Expected result:** звіт аудиту (Step 8); застосовані безпечні правки в `.dev_flow/skills/`; без коміту (аудит не комітить).

## Outcome

22 файли `.dev_flow/skills/`: штамп `freshness:`, поділ api → новий `plugin-hooks-dev.md`, 7 суперечностей звужено, 15 дублікатів прибрано, 25 мертвих вказівників позначено, `run-map` і `plugin-hooks.md` → `established`; рецензія formal без `must`.

**Commits:** e1a1752 (2026-12-01)

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Task | `task_20261201_124211_audit-phase-start.md` | Activity 13:03: навички тримають `state`/`written_against` на верхньому рівні фронтматера, а навичка dev-flow — у полі `freshness`; кандидат для цього аудиту — `claude-session-742135fa` |

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261201_134027_audit-skills.md`.
