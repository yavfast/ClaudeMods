# Task: context-editor: ваги ціни кешу без прив'язки до версії моделі — одне середнє відносне значення (H1 TokenEconomizer)

> **Task ID:** `task_20261211_133153_cost-ratios-average`
> **Created:** 2026-12-11 13:31
> **Last updated:** 2026-12-11 14:04
> **Status:** `done`
> **Contributors:** `06f11eb4`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | spec `SP_CTX_01_12` (CostRatios — `docs/context_editor.constants.sp.md`), `SP_CTX_02_37`–`02_38` (Propose, CostRatios, BreakEven — `docs/context_editor.telemetry.sp.md`), очікування (`docs/context_editor.expectations.stages.sp.md`) |
| **Pipeline phase** | `commit` — розробник погодив коміт (2026-12-11), без push |
| **Role style** | `fix:verify` = meticulous |
| **Stage** | `working` — мод працює щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `SP_CTX_01_12`, `SP_CTX_02_38` |

## Intent

- **Goal (why):** вердикт м'якої підказки (точка беззбитковості R*) бере ваги ціни кешу з таблиці за версією моделі; таблиця застаріла (Fable / Mythos 5.2 і Sonnet 5.5 не ті, що в ній) і застарілатиме з кожною новою моделлю (H1 з `docs/ext_adoption/token-economizer.md`).
- **Target state:** розробник: «прибрати прив'язку до версій моделей та прив'язуватись до середнього відносного коефіцієнту вартості кешу, а не до абсолютної вартості» — одні відносні ваги (запис 1h і вихід над читанням кешу) для будь-якої моделі, без `$.session.model()` і без регулярних виразів за ідентифікатором.
- **Expected result:** нова модель чи нова ціна не робить вагу хибною й не вимагає правки мода; вердикт для поширених моделей Claude Code не гірший, ніж зараз.
- **Outcome check:** —

## Outcome

[SP_CTX_DEC_48](../../docs/context_editor.decisions-21.sp.md#SP_CTX_DEC_48): CostRatios — одна стала 40 / 100 для будь-якої моделі (середнє геометричне читання кешу 0,025×–0,1× входу), без `$.session.model()`; backlog «Розбіжність цін Sonnet» закрито.

**Commits:** a327ea0 (2026-12-11)

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261211_133153_cost-ratios-average.md`.
