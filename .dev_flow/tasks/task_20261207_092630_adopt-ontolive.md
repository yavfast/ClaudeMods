# Task: Аналіз запозичень з ontolive і специфікації Turtle (adopt)

> **Task ID:** `task_20261207_092630_adopt-ontolive`
> **Created:** 2026-12-07
> **Last updated:** 2026-12-07 10:48
> **Status:** `done`
> **Contributors:** `claude-session-53d04612`
> **Autonomy:** `checkpoints`
> **Stage:** `working`

## Intent

- **Goal (why):** знайти в `vishalmysore/ontolive` і в специфікації W3C Turtle ідеї, корисні ClaudeMods (розробник: «/dev-flow adopt https://github.com/vishalmysore/ontolive & https://www.w3.org/TR/turtle/»); ціль не названо — уся система, найближчі області — мод `visual` (C_VIS: `Diagram` mermaid, потоковий показ) і карта проєкту C_SESS (`.session-view/map.json`).
- **Target state:** `docs/ext_adoption/ontolive.concept.md` (аналіз джерела; Turtle — супутнє джерело-специфікація, не git) і `docs/ext_adoption/ontolive.md` (запозичення); рядок у `docs/_index.md` «Adoption notes»; копія специфікації в `.dev_flow/cache/web/turtle/`.
- **Expected result:** advisory-документи; без коду, специфікацій, планів і todo.

## Current Work Item

| Field | Value |
|-------|-------|
| Pipeline phase | done |
| Role style | `meticulous` |

## Outcome

Аналіз запозичень з ontolive і RDF 1.1 Turtle: high 0; medium M1–M3 defer (Pele для `Diagram` mermaid, околиця в `graph` карти, запобіжники карти), M4 decline, M5–M6 defer (з RDF: підстава `uses` з імпортів, зворотний рядок `←`); похідна D1. `docs/ext_adoption/ontolive.{concept.md,md}`: high 0; medium 6 — M1–M3, M5, M6 defer, M4 decline; похідна D1; Turtle як формат — low.

**Commits:** a86bb3d (2026-12-07)

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261207_092630_adopt-ontolive.md`.
