# Task: Спайк M4 HarnessMM — крок без запиту до моделі через `turn.step`

> **Task ID:** `task_20261218_083432_guarded-steps`
> **Created:** 2026-12-18 08:34
> **Last updated:** 2026-12-18 09:26
> **Status:** `done`
> **Contributors:** `claude-session-9aeb611f`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `research` — [docs/guarded_steps.spike.md](../../docs/guarded_steps.spike.md) |
| **Pipeline phase** | `done` |
| **Role style** | `meticulous` — `review` за мапою (фаза `research` — `exploratory`) — see `references/role-styles.md` (dev-flow skill) |
| **Stage** | `working` — моди встановлені й працюють у кожній сесії цієї машини (CLAUDE.md, «Live testing») |
| **Traceable ID** | `n/a` (спайк; ціль — M4 [harness-mm.md](../../docs/ext_adoption/harness-mm.md)) |

## Intent

- **Goal (why):** зняти невідоме, через яке M4 відкладено (розробник: «Досліди M4»): чи дає хост точку, де мод виконує наперед сплановану дію без запиту до моделі, чи переживає це API з мисленням і скільки це насправді заощаджує на Claude.
- **Target state:** спайк `docs/guarded_steps.spike.md` з вердиктом по трьох питаннях; довговічні факти хоста — у навичці `claude-code`.
- **Expected result:** знання й варіанти для майбутнього концепту; без коду мода, без рішень дизайну.

## Outcome

спайк guarded_steps concluded (9 прогонів, sonnet 5.5, ≈ $1,67): хук `turn.step` без `next` — крок без запиту до API звичайним шляхом дозволу (auto — fail closed без `allow` плагіна); наступний запит з мисленням приймається; прибраний крок ≈ $0,012 з вагами кешу; plugin-hooks 191; рецензія: раунд 1 FAIL (4 should) → раунд 2 confirm PASS.

**Commits:** 8d61ddb (2026-12-18)

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Doc | `docs/ext_adoption/harness-mm.md` | M4 — пункт, який спайк розблоковує — `claude-session-9aeb611f` |
| Probe | `.dev_flow/proto/trailer/` | наявний зонд `turn.step` (пункти 78–79), основа нового — `claude-session-9aeb611f` |

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261218_083432_guarded-steps.md`.
