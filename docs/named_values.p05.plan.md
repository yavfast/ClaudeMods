# Іменовані значення (мод named-values) — Implementation Plan: фаза 5 — Інструмент values

> **Code:** PL_NVAL (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-13
> **Umbrella:** [PL_NVAL](./named_values.plan.md)

### Phase 5 — Інструмент values (`hooks/tool.ts`) [DONE]  {#PL_NVAL_P5}

**Depends on:** Phases 3, 4
**Implements:** [§02_08](./named_values.tool.sp.md#SP_NVAL_02_08) (`list`, `read`, `write`, `delete`, `share` з Lookup і замками), LIST_TAIL ([§01_08](./named_values.data.sp.md#SP_NVAL_01_08)), I5 і половина I7 для `share` ([§03_02](./named_values.sp.md#SP_NVAL_03_02))
**Verify:** [SP_NVAL_05_01](./named_values.verify.sp.md#SP_NVAL_05_01) — рядки values (6); [SP_NVAL_05_02](./named_values.verify.sp.md#SP_NVAL_05_02) — I5, I7 (`share` захопленого значення лишає `origin = capture`); [SP_NVAL_05_04](./named_values.verify.sp.md#SP_NVAL_05_04) — «Запис у захоплюване ім'я», «`share` захоплюваного імені», «`share` прихованого значення людини з джерелом», «`share` у той самий простір», «`share` із `RUNTIME`», «`share` прихованого значення сесії», «Замок не тримається під час роботи інструмента», «Покинуте резервування» (`write tok` проходить), «Обірване приховане захоплення поверх власного видимого» (`read` — `NV_HIDDEN_READ`), «`share` з `move` прихованого значення людини з `used`», «`share` з `move` за зайнятого замка сесії», «`delete` у `RUNTIME`», «Дві сесії пишуть `GLOBAL`» (два `write`). Плюс: схема інструмента називає кожну межу входу (STRUCT-06).

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| інструмент | `hooks/tool.ts` | п'ять операцій, права (власник, `overwrite`, лише посилення, RO), межі (VALUES_MAX, LIST_MAX, READ_MAX, SEARCH_MAX), відповіді за форматом §02_08; відповідь проходить Mask |
| схема | `hooks/texts.ts` | JSON-схема входу з межами й переліками; TOOL_DESCRIPTION |
| тести | `tests/tool.test.ts` | рядки Verify |

**Result:** 2026-12-12 — модуль `tool.ts` (п'ять операцій за §02_08: WriteRules і DeleteRules для обох видів простору, `share` із замком сесії перед Lookup, умови перенесення до копії, NoteUsed копії прихованого значення; відповіді й відмови VALUES_ERROR, збій порту VALUES_FAILED), у `texts.ts` — схема входу VALUES_SCHEMA з усіма межами (STRUCT-06) і тексти відповідей, у `space.ts` — PutSessionValue і RemoveSessionValue (StoreCapture пише через першу); тести `tool` (15, разом — 95). На старті — беклог раундів 17–18 (TD_20261212_231655): значення `used` розв'язуються до черги побудов маскування, збій джерела пам'ятається до зміни файлу людини (`failed`), тести мутацій, що вижили. Прочитання коду, внесені в специфікацію: форми рядків `list` і `read`, тексти відповідей (§01_08), NV_BAD_OP для полів, `share` відмовляє за живого резервування імені до Lookup, старий прихований вміст після `write` і `delete` — у `retired` одразу, рядок §05_04 зайнятого замка — зі `space: GLOBAL`. Рецензія, раунд 19: `read` і `list` маскують вміст до рядків, пошуку, обрізання й перегляду (F1 must: інакше прихований вміст у видимому значенні виходив частинами, а пошук ставав оракулом підрядків) — `ToolDeps.pairs`; тести на 12 перевірок без тесту (S1), повтор джерела після FAILED_RETRY_MS (S2), `retired` після `share` (S3); решта — TD_20261213_000823_named-values-round19.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-13 | Розділ перенесено дослівно з [named_values.plan.md](./named_values.plan.md): поділ плану по фазах (structural-event, [PL_NVAL_DEC_07](./named_values.plan.md#PL_NVAL_DEC_07)); змінилися лише шляхи посилань на якорі парасольки й інших фаз |
