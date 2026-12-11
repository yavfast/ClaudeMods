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

## Description

H1 (high) аналізу TokenEconomizer @ `7993da5`: CostRatios (SP_CTX_01_12, `COST_RATIOS` у `mods/context-editor/hooks/cache.ts`) вибирає ваги за родиною й версією моделі з опублікованих цін; за поточним прайсом (довідка `claude-api`, кеш таблиці 2026-11-03) читання кешу — 0,025× входу на Fable / Mythos 5.2 і 5.1, 0,05× на Opus 5.5 і Sonnet 5.5, 0,1× на інших; запис 1h — 2× входу, вихід — 5× входу для всіх. Таблиця мода дає Fable / Mythos 5.2 — 20 / 50 (має бути 80 / 200), Sonnet 5.5 — 20 / 50 (має бути 40 / 100). — `06f11eb4`

## Progress

- [x] Аналіз (fix Step 1): виклики — `costRatios` у `hints.ts` (`propose`, `costContext`), порт `model` у `register.ts`, `breakEven` у `cache.ts`; тести `cache.test.ts`, `hints.test.ts`
- [x] Design sign-off (fix Step 2): розробник обрав «0,05× → 40 / 100 (Recommended)» і закрити пункт backlog «Розбіжність цін Sonnet»
- [x] Специфікація: SP_CTX_01_12, 02_37–02_38, очікування, SP_CTX_DEC_48 (індекси `context_editor.sp.md`, `docs/_index.md`)
- [x] Реалізація (fix Step 3): `hooks/cache.ts` (COST_RATIOS = 40 / 100, `breakEven` без ваг, `costRatios` і DEFAULT_RATIOS прибрано), `hooks/hints.ts` (без порту `model` і `ratios` Propose), `hooks/register.ts` (без `$.session.model()`); тести `cache.test.ts`, `hints.test.ts`
- [x] Перевірка (fix Step 4): tsc чистий (≈ 13 с); набір задачі (`batches`, `cache`, `defer`, `hints`) — 77 pass / 0 fail, 2,1 с; `claude plugin validate` — passed
- [x] Docs sync (Step 5): специфікації вище, backlog PL_CTX (пункт закрито), спайк ефективності (оновлення), `docs/ext_adoption/token-economizer.md` (статус H1, спостереження 2)
- [x] Рецензія (standard, раунд 1): warnings — 0 must, 2 should (псевдокод SoftHint і Propose у 02_37–02_38 ще передавав `ratios`), 2 prefer (зміст і заголовок §07 `decisions-21`, речення про DEC_45/47 у `context_editor.sp.md`); усі виправлено, підтверджено механічно (жодна не `must`)
- [x] Commit sign-off: розробник погодив коміт; push — «Ні, без push»

**Next:** — (задачу завершено)

## Design Decisions

- Ваги ціни кешу — одне середнє для будь-якої моделі: читання 0,05× входу (середнє геометричне меж 0,025×–0,1×), COST_RATIOS = 40 / 100 ([SP_CTX_DEC_48](../../docs/context_editor.decisions-21.sp.md#SP_CTX_DEC_48)). Відкинуто: середнє арифметичне (≈34 / 86), обережна межа 80 / 200, таблиця за версією (порада H1). — розробник, 2026-12-11
- Пункт backlog PL_CTX «Розбіжність цін Sonnet» закрито. — розробник, 2026-12-11
- Агент: обіцянку «невідома модель — найбільші ваги» знято разом із вибором за моделлю; окремого тесту сталої немає — її значення фіксує тест BreakEven (P22 → 150).

## Activity

- 2026-12-11 13:31 — `06f11eb4` — задачу створено з `/dev-flow fix H1 …`; аналіз.
- 2026-12-11 13:43 — `06f11eb4` — design sign-off; специфікація, код, перевірка, docs sync.
- 2026-12-11 13:47 — `06f11eb4` — рецензія standard (1 раунд, warnings), знахідки виправлено. PROC-01: час двох записів цього файлу спершу вписано оцінкою (13:52 замість 13:43 за годинником) — виправлено до знімка рецензії; запису PROC-01 у `evidence/ledger.yaml` немає, тож спостереження — тут. Friction рецензента: `grep --include` без лапок під zsh — у брифі вже був рядок `Shell:` про лапки.
- 2026-12-11 14:04 — `06f11eb4` — commit sign-off: коміт погоджено, push — ні; задачу закрито.
