# Task: Виміри FreeHand у навичку знань context-editing (M1)

> **Task ID:** `task_20261214_130018_freehand-evidence`
> **Created:** 2026-12-14 13:00
> **Last updated:** 2026-12-14 13:31
> **Status:** `done`
> **Contributors:** `claude-session-dcc243e8`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | навичка `.dev_flow/skills/context-editing/history-editing-evidence.md` (HistoryEditingEvidence) |
| **Pipeline phase** | `done` |
| **Role style** | `meticulous` — default для `review` — see `references/role-styles.md` (dev-flow skill) |
| **Stage** | `working` — моди встановлені й працюють у кожній сесії цієї машини (CLAUDE.md, «Live testing») |
| **Traceable ID** | `n/a` (знання проєкту; джерело — M1 у `docs/ext_adoption/free-hand.md`) |

## Intent

- **Goal (why):** перенести контрольовані виміри FreeHand у знання проєкту, щоб дизайн C_CTX, C_FOLD і C_HELP та читання практичних прогонів враховували рівень моделі й довжину задачі (розробник: «/dev-flow do M1»; M1 — **take** у `docs/ext_adoption/free-hand.md`).
- **Target state:** навичка `history-editing-evidence.md` — Key Concepts (вимір агента-редактора замість «не виміряний», рівень моделі, довжина задачі), Usage (як читати прогони), Pitfalls (числа не переносити напряму), References, штамп свіжості; доменний і кореневий `_index.yaml`.
- **Expected result:** оновлена навичка й індекси; без коду, специфікацій, планів (inferred: межі з M1 «Ціна — одна правка навички»).

## Outcome

Навичка HistoryEditingEvidence: вимір агента-редактора (табл. 7: виграш у ціні, не в точності), частота правок за довжиною задачі, рівень моделі, межі доказів; документи adopt виправлено (−58% — порівняння харнесів); рецензія: раунд 1 FAIL (4 should) → раунд 2 confirm PASS.

**Commits:** 86ccdb7 (2026-12-14)

## Relevant Context

- Аналіз джерела: `docs/ext_adoption/free-hand.concept.md` (§2.12, §2.13); запозичення: `docs/ext_adoption/free-hand.md` (M1).
- Стаття arXiv 2612.02442: `.dev_flow/cache/web/freehand/arxiv-2612.02442.txt` (група `freehand-paper` у `.dev_flow/cache/_index.yaml`).
- Практика: P18, P20–P22 у `.dev_flow/tasks/task_20261010_083402_stage-cleanup.md`; рішення C_CTX_DEC_15 (`docs/context_editor.methods.concept.md`).

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261214_130018_freehand-evidence.md`.
