# Task: Аудит інструмента phase-start

> **Task ID:** `task_20261201_124211_audit-phase-start`
> **Created:** 2026-12-01 12:42
> **Last updated:** 2026-12-01 13:36
> **Status:** `done`
> **Contributors:** `claude-session-9e215f88`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `tool` — `.dev_flow/tools/phase-start.py` (картка `.dev_flow/tools/cards/phase-start.yaml`) |
| **Pipeline phase** | `audit` |
| **Role style** | `meticulous` — default |
| **Stage** | `working` — мод працює щодня на машині розробника, зовнішніх користувачів немає (як у задачах сесії) |
| **Traceable ID** | `n/a` |

## Intent

- **Goal (why):** проєктний інструмент `phase-start` збирає факти старту фази, але досі `unverified` — кожна сесія мусить читати його код перед запуском (trust check `read-first`).
- **Target state:** інструмент перезасіяний з картки навички v3 і, якщо зразки й незалежна рецензія проходять, `active` з прив'язкою (binding) для цієї машини; інакше `failing` з причиною.
- **Expected result:** звіт аудиту з вердиктом довіри; картка й маршрутизатор `.dev_flow/tools/` оновлені; без коміту (аудит не комітить).

## Description

Розробник: «/dev-flow audit tools: phase-start». Засіяно з картки v2 (2026-11-26), навичка постачає v3 → рядок «reseed v2 → v3» (references/project-tools.md § Verification in audit), далі повна перевірка. Скоуп — лише `phase-start`; `gate-facts` у проєкті не засіяний — рядок звіту без дії. — claude-session-9e215f88

## Subtasks

### Subtask: audit tools — phase-start
> Author: `claude-session-9e215f88` — Created: 12:42 — Last updated: 13:36 — Status: `done`

**Goal:** перезасіяти `phase-start` v2 → v3, перевірити (контракт, зразки в чистому середовищі, незалежна рецензія), записати довіру.

**Phase start:** `▶ audit:tools · chat uk / docs uk · style meticulous · rules process: PROC-01 · skills — · tools phase-start (unverified — під аудитом) · stage working`

**Progress:**
- [x] Seed `reseed` v2 → v3 — делегат: `seeded`, 22/22, 14 прогалин картки, реалізація sha256 `9f78c90d…6e66`, стара → `prev/phase-start.py` (sha256 `81bba4de…ccd8` = HEAD)
- [x] Повна перевірка: контракт валідний; маніфест = картка v3 дослівно, одне відхилення (див. Activity); усі 22 зразки в чистому середовищі — PASS, дерево проєкту без змін
- [x] Незалежна рецензія (tool_review, scope full, opus, чистий контекст): `fail` — 2 blocking (effects: нелокальний вхід `upstream` веде до хоста поза `effects.network` — текст картки, `amend` не виправить; behavior: ключі злиття YAML `<<` не розгортаються), 1 limit (git min 2.29 проти `--diff-merges` 2.31)
- [x] Картка → `failing` (`failure.ref` = вердикт), маршрутизатор перебудовано, `prev/phase-start.py` лишається до прив'язки; `TD_20261126_112039_phase-start-card-gaps` → `promoted`; новий `TD_20261201_132147_phase-start-card-v3` (improvement, тригер — картка v4)
- [x] Звіт аудиту (Step 8); розробник: «Чекати картки v4 (Recommended)» — `amend` до v4 не запускати; «Так, після рецензії (Recommended)» — коміт результатів аудиту після рецензії
- [x] Задачу закрито перед комітом (status.md § On task completion)

**Activity:**
- 13:36 — відхилення маніфесту `glob-classes` (13:03): окремого рішення не знадобилось — інструмент записано `failing` за вердиктом рецензії, відхилення внесено в лист `TD_20261201_132147` § 2 (картка v4); рішення розробника «Чекати картки v4» покриває і його. Рецензент інструмента прогнав 22 зразки на власному матеріалі з рецепта: коди виходу й вивід збіглися, id одного коміту — ні (ідентичність його збирача).
- 13:34 — рішення розробника: `phase-start` лишається `failing` до картки v4 (`amend` не запускати — закінчився б запобіжником на знахідці картки); результати аудиту комітити після рецензії. Файли todo несуть і незакомічені зміни 2026-11-29 (запис «Тригер настав» того самого листа) — комітяться разом.
- 13:23 — Seed (делегат, implementer): `seeded`, 22/22, 14 прогалин → `TD_20261201_132147_phase-start-card-v3`. Friction: змінна з префіксом `env -i …` без поділу в zsh, `grep --include=*.md` без лапок — обидва застереження брифу, повторилися.
- 13:23 — рецензент: `fail`. Friction: бриф забороняв читати розділ рецепта зразків (ідентичність і дати git), тож id коміту в його матеріалі розійшовся з `expect.writes` — зайвий раунд; один вивід strace (19 700 символів) обрізано; рік появи `--diff-merges` у git (2.31) — з пам'яті, без мережі. Урок для брифу рецензента інструмента: дозволяти § Seeding from shipped cards → Sample recipe.
- 13:23 — `session_view`: план з id етапу, що вже був у попередньому плані (`check`), повернув етап зі статусом `done` — так задумано (злиття планів); id етапів — нові на кожну задачу.
- 13:03 — маніфест v3 порушує букву правила зразків (`references/project-tools.md:128`: інструмент з `effects.network` — кожен зразок задає `effects.replay_input`): зразок `glob-classes` не задає `upstream`. Мети правило досягає: корінь зразка не git-репозиторій, вивід `upstream: none (not a git repository)` — вибірки немає. Крок 1 повної перевірки каже «invalid → failing»; маніфест належить картці навички, проєкт його не змінює → рішення розробника, з рекомендацією.
- 13:03 — тригер `TD_20261126_112039_phase-start-card-gaps` настав і цей аудит його виконує: v3 (коміт навички `6276fee`) закріплює 1.1–2.8, 3.1, 3.2; відкритий 3.3 (вхід лише для зразків `--upstream` у рядку `run`) → новий todo `improvement` разом із прогалинами засіву v3. Файли todo мають незакомічені зміни від 2026-11-29 08:58 (запис «Тригер настав») — правки аудиту лягають поверх.
- 13:03 — навички проєкту тримають `state` і `written_against` на верхньому рівні фронтматера, а `references/procedural-skills.md:14` (dev-flow) — у полі `freshness`; тому `phase-start` друкує `no stamp` для всіх навичок. Не дефект інструмента — кандидат для `/dev-flow audit skills`.

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over |
|-------|-------|------|-------|----------|---------|------------|
| 1 (audit) | full (round 1) | full | formal — запис результатів аудиту; код інструмента вже пройшов повну незалежну рецензію аудиту (fail у `failure.ref`) | `57a2f427b7fab5f96c6c4a32904605587185f6f3` | PASS — 0 must, 2 should (заява про прогін зразків рецензентом; рішення про відхилення маніфесту не записане), 1 prefer (два рядки Relevant Context одного інструмента) — виправлено | — |
| 2 (audit) | delta | confirm | — | — | PASS — три правки звірено механічно (grep) | — |

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Tool | `.dev_flow/tools/phase-start` | unverified — seeded v2; під аудитом (superseded рядком нижче) — `claude-session-9e215f88` |
| Tool | `.dev_flow/tools/phase-start` | failing — reseed v3, рецензія 2026-12-01 fail (2 blocking) — `claude-session-9e215f88` |
| Todo | `.dev_flow/todos/TD_20261201_132147_phase-start-card-v3.md` | improvement для супровідника dev-flow, тригер — картка v4 — `claude-session-9e215f88` |
| Shipped card | `~/.claude/skills/dev-flow/tools/cards/phase-start.yaml` | v3, 22 зразки — `claude-session-9e215f88` |
| Todo | `.dev_flow/todos/TD_20261126_112039_phase-start-card-gaps.md` | рекомендації до картки v2; тригер настав — закривається цим аудитом — `claude-session-9e215f88` |

## Shared Activity Log

- 13:34 [claude-session-9e215f88] — task done: `phase-start` failing (reseed v3, рецензія fail), лист до картки v3 — TD_20261201_132147
- 12:42 [claude-session-9e215f88] — created task

---

*This is a shared file. Each contributor owns their own subtask block and their own tagged entries in shared sections. See `phases/status.md` (dev-flow skill) for the full protocol.*
