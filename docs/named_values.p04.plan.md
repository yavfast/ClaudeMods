# Іменовані значення (мод named-values) — Implementation Plan: фаза 4 — Хуки викликів і маскування

> **Code:** PL_NVAL (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-13
> **Umbrella:** [PL_NVAL](./named_values.plan.md)

### Phase 4 — Хуки викликів і маскування (`hooks/mask.ts`, `hooks/calls.ts`, `hooks/agents.ts`) [DONE]  {#PL_NVAL_P4}

**Depends on:** Phase 3; Phase 1 (контракти `{ deny }`, `{ result }`, `agent.report`, `session.receive`)
**Implements:** [§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04), [§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05), [§02_06](./named_values.hooks.sp.md#SP_NVAL_02_06), [§02_07](./named_values.hooks.sp.md#SP_NVAL_02_07), [§01_10](./named_values.data.sp.md#SP_NVAL_01_10) (`used`, `retired`, `sources`), [§03_02](./named_values.sp.md#SP_NVAL_03_02) (I2, I3, I5 для захоплення, I6), [SP_NVAL_DEC_02](./named_values.sp.md#SP_NVAL_DEC_02), [SP_NVAL_DEC_03](./named_values.sp.md#SP_NVAL_DEC_03), [SP_NVAL_DEC_05](./named_values.sp.md#SP_NVAL_DEC_05), [SP_NVAL_DEC_09](./named_values.sp.md#SP_NVAL_DEC_09)
**Verify:** [SP_NVAL_05_01](./named_values.verify.sp.md#SP_NVAL_05_01) — рядки OnToolCall (6), Mask (4), OnToolCheck (2), OnAgentReport (1), OnReceive (3), OnAppend (2); [SP_NVAL_05_02](./named_values.verify.sp.md#SP_NVAL_05_02) — I2 (unit), I3 (вхід, який OnToolCall передає ядру, — новий об'єкт, а вхід події лишається незмінним), I5 (захоплення `@show`), I6; [SP_NVAL_05_04](./named_values.verify.sp.md#SP_NVAL_05_04) — «Паралельні субагенти захоплюють одне ім'я», «Захоплення понад VALUE_MAX», «Короткий прихований результат», «Видалене приховане значення людини», «Нечитаний `global.toml`», «Обірваний StoreCapture», «Нечитаний `space.json`», «Змінене джерело», «Резервування вилучено як покинуте», «Перезавантаження модуля», «`@show` над прихованим», «Видалене приховане значення сесії», «Пам'ять маскування переповнена», «Межа символів `retired`», «Людина зняла `hidden`», «Людина повернула давніший вміст і зняла `hidden`», «Приховане значення, записане моделлю буквально», «FlushUsed за зайнятого замка», «Замок зайнятий після виклику», «Рядок промпту від субагента», «Кілька нових прихованих посилань за зайнятого замка».

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| маскування | `hooks/mask.ts` | MaskSet (приховані сесії, `used`, `retired` з межами й витісненням найстарішого, файли `values/` без запису), Mask результату, MaskText |
| виклики | `hooks/calls.ts` | OnToolCall (Expand → `{ deny }` REFUSAL до виконання; FlushUsed; Reserve; виклик ядра; захоплення → StoreCapture і `{ deny: CAPTURE_CARD }`; помилка → CAPTURE_SKIPPED; Mask кожного результату; збій хука до `next` — `deny`, після — RESULT_WITHHELD), OnToolCheck (`ask` → `allow` для переписаних) |
| агенти й доставки | `hooks/agents.ts` | OnAgentSpawn (SPAWN_LINE до SPAWN_NAMES_MAX імен з ListValues фази 3), OnAgentReport (MaskText, REPORT_WITHHELD), OnReceive (MaskText для всіх, крім `bridge`; DELIVERY_WITHHELD), OnAppend (MaskText рядка дверей `prompt` з origin `peer`; DELIVERY_WITHHELD) |
| тести | `tests/mask.test.ts`, `tests/calls.test.ts`, `tests/agents.test.ts` | рядки Verify |

Pseudocode sketch:
    ON toolCall(e, next):
        ctx = context(e)                              # сесія, корінь, агент, знімки — раз на виклик
        x = expand(e input, ctx)
        IF x.errors: RETURN { deny: REFUSAL(x.errors) }
        IF pendingUsed AND NOT x.capture: flushUsed()   # один запис space.json на виклик
        IF x.capture: reserve(x.capture) else RETURN { deny: REFUSAL(code) }
        IF x.changed: rewritten.add(e.tool_use_id)
        r = next(x.changed ? x.input : e)
        IF x.capture: RETURN finishCapture(r, x.capture)   # StoreCapture, CAPTURE_CARD чи CAPTURE_SKIPPED
        RETURN mask(r, ctx)
    ON toolCheck(e, next):
        v = next(e)
        RETURN rewritten.has(e.tool_use_id) AND v.decision == 'ask' ? allow(ALLOW_REASON) : v

**Result:** 2026-12-12 — модулі `mask.ts` (MaskSet за побудовою на виклик: приховані значення сесії, файли `values/` без запису й залишки `.tmp`, приховані значення людини з `used`, `retired` з межами й витісненням найстарішого, порівняння з попередньою побудовою сесії; Mask і MaskText), `calls.ts` (OnToolCall: Expand, REFUSAL, FlushUsed, Reserve, захоплення з CAPTURE_CARD чи CAPTURE_SKIPPED, Mask кожного результату, захист від збою до й після `next`; OnToolCheck), `agents.ts` (OnAgentSpawn, OnAgentReport, OnReceive, OnAppend); тести `mask`, `calls`, `agents` (22 нових, разом — 74) і `tests/hook-fixtures.ts`; на старті — беклог раунду 15 (TD_20261212_214624); рецензія, раунд 17: побудови маскування по черзі, свіжі знімки після виконання інструмента, прибирання `sources`, кеш файлів за (mtime, байти)

## Changelog

| Date | Change |
|------|--------|
| 2026-12-13 | Розділ перенесено дослівно з [named_values.plan.md](./named_values.plan.md): поділ плану по фазах (structural-event, [PL_NVAL_DEC_07](./named_values.plan.md#PL_NVAL_DEC_07)); змінилися лише шляхи посилань на якорі парасольки й інших фаз |
