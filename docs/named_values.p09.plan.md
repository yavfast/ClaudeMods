# Іменовані значення (мод named-values) — Implementation Plan: фаза 9 — Картка виклику values

> **Code:** PL_NVAL (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-13
> **Umbrella:** [PL_NVAL](./named_values.plan.md)

### Phase 9 — Картка виклику values (`hooks/card.ts`, `hooks/texts.ts`, `hooks/register.ts`) [DONE]  {#PL_NVAL_P9}

**Depends on:** Phase 8
**Implements:** [3.4 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_04) («Картка виклику для людини») з [DEC_17](./named_values.concept.md#C_NVAL_DEC_17); [§02_11](./named_values.tool.sp.md#SP_NVAL_02_11), [§01_08](./named_values.data.sp.md#SP_NVAL_01_08) (CARD_NOTE, CARD_HIDDEN, CARD_MORE), [§01_09](./named_values.data.sp.md#SP_NVAL_01_09) (CARD_VALUE_MAX, CARD_LINES_MAX), [SP_NVAL_DEC_12](./named_values.sp.md#SP_NVAL_DEC_12); поділ парасольки SP_NVAL ([PL_NVAL_DEC_06](./named_values.plan.md#PL_NVAL_DEC_06)).
**Verify:** [SP_NVAL_05_01](./named_values.verify.sp.md#SP_NVAL_05_01) — рядки ValuesCard (unit); [SP_NVAL_05_03](./named_values.verify.sp.md#SP_NVAL_05_03) «Картка виклику values» — live у VS Code (знімок вікна цієї сесії після `/reload-plugins`) і в терміналі (GNU screen, `hardcopy`).

**Крок A — поділ парасольки SP_NVAL** ([PL_NVAL_DEC_06](./named_values.plan.md#PL_NVAL_DEC_06)): §01_08–§01_11 дослівно в [named_values.data.sp.md](./named_values.data.sp.md); зроблено разом зі специфікацією картки, до нового матеріалу; якорі без змін.

**Крок B — код.** `texts.ts`: CARD_VALUE_MAX, CARD_LINES_MAX, тексти CARD_NOTE, CARD_HIDDEN, CARD_MORE. `card.ts` (чистий): OutputText, ValuesCard(input, text, state, expanded, pairs) → рядки картки; CardTree(kit, row, lines) — глобальною фабрикою `h`, без JSX. `register.ts`: хук `ui.render` `{ component: 'ToolUse' }` лише для власного інструмента (назва з реєстрації), пари — `mm.prev` поточної сесії, збій — рядок хоста й рядок налагодження. Тести `tests/card.test.ts`.

```
on ui.render ToolUse (e):
    IF e.props.tool != ownTool: RETURN next(e)
    row = await next(e)
    TRY
        pairs = mm.prev AND mm.prev.session == session id ? mm.prev.pairs : empty
        lines = ValuesCard(e.props.input, OutputText(e.props.output), stateOf(e.props), e.props.isExpanded == true, pairs)
        RETURN lines empty ? row : CardTree(resolve(e), row, lines)
    CATCH err: debug('values card: ' + reason); RETURN row
```

**Крок C — документи й карта.** README (розділ `named-values`: що бачить людина), CLAUDE.md (розділ мода: картка), `docs/_framework.md` (модуль `card`), `.session-view/map.json` (модуль картки), довідник навички `reference.md` (що бачить людина).

**Крок D — жива перевірка** рядка §05_03: у VS Code — ця сесія після `/reload-plugins`: запис видимого значення з кількох рядків і прихованого, знімок вікна; у терміналі — один запуск `claude` на sonnet під GNU screen у тимчасовій теці (мод установлено в user scope, тож `--plugin-dir` не треба), лише значення сесії; протокол у `.dev_flow/cache/live-test/named-values-card/`.

**Result:** 2026-12-13 — крок A: парасольку SP_NVAL поділено (5 959 слів; [named_values.data.sp.md](./named_values.data.sp.md) — 2 868; якорі без змін, посилання восьми файлів ведуть у дочірній). Крок B: `card.ts` (ValuesCard, OutputText, CardTree), хук `ui.render` `{ component: 'ToolUse' }` у `register.ts`, `MaskMemory.prev.masked` (набір останньої побудови для картки), тексти й межі в `texts.ts`; 8 тестів картки й 58 тестів маскування, викликів, інструмента й агентів проходять; `tsc`, валідатор плагіна й `skill-check.sh` — чисто. Крок C: README, CLAUDE.md, `docs/_framework.md` (модуль `card`), карта (об'єкт `nval.tool`), довідник навички. Крок D (протокол `.dev_flow/cache/live-test/named-values-card/protocol.md`, рядок §05_03 «Картка виклику values»): термінал — чотири запуски `claude` 2.1.346 на sonnet під GNU screen: поки `write` іде — рядок операції й примітка без вмісту, після — вміст видимого значення, прихований запис — `hidden, 22 chars`, `read` — рядок параметрів — pass (межа хоста: рядок хоста над карткою друкує вхід виклику, тож і `value` прихованого запису, plugin-hooks-ui 181; картка його не ховає); VS Code (розширення 2.1.346, ця сесія після `/reload-plugins`, знімок вікна) — картка під рядком `OUT` хоста в рамці плагіна: вміст видимого значення, прихований — `hidden, 26 chars` — pass.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-13 | Розділ перенесено дослівно з [named_values.plan.md](./named_values.plan.md): поділ плану по фазах (structural-event, [PL_NVAL_DEC_07](./named_values.plan.md#PL_NVAL_DEC_07)); змінилися лише шляхи посилань на якорі парасольки й інших фаз |
| 2026-12-13 | Рецензія фаз 9–10, раунд 1: Result — межа терміналу для прихованого запису (F3) |
