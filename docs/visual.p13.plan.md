# Мод графічного показу — Implementation Plan: фаза 13 — Бюджет складності діаграм

> **Code:** PL_VIS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_VIS](./visual.plan.md)

### Phase 13 — Бюджет складності діаграм (`hooks/notation/`) [DONE]  {#PL_VIS_P13}

**Depends on:** [Phase 12](./visual.p12.plan.md#PL_VIS_P12)
**Implements:** [SP_VIS_01_06](./visual.notation.sp.md#SP_VIS_01_06) (поле `budget`, BudgetRule), [SP_VIS_01_07](./visual.notation.sp.md#SP_VIS_01_07) (бюджет v1), [SP_VIS_02_05](./visual.notation.sp.md#SP_VIS_02_05) (попередження `over-budget`), [SP_VIS_02_06](./visual.notation.sp.md#SP_VIS_02_06) (суфікс рядка компонента й рядок про поділ у TOOL_TEXT), [SP_VIS_03_02](./visual.sp.md#SP_VIS_03_02)
**Verify:** [SP_VIS_05_01](./visual.expectations.sp.md#SP_VIS_05_01) рядки «Перевірка, бюджет складності» і «TOOL_TEXT, суфікс бюджету»; [SP_VIS_05_03](./visual.expectations.sp.md#SP_VIS_05_03) «Бюджет складності» наживо, з оцінкою розробника; решта рядків §05_01–05_04 лишається зеленою — малюнок не змінюється (детермінізм §05_02)

Мета фази ([C_VIS_DEC_12](./visual.core.concept.md#C_VIS_DEC_12), аналіз [diagram-design](./ext_adoption/diagram-design.md) H1): агент знає, скільки елементів витримує читабельна діаграма, і ділить більшу на огляд і деталь; понад бюджет — попередження в тому самому ході, малюнок той самий.

What to do:
- `hooks/notation/vocab.ts`: тип BudgetRule, поле `budget` компонента, бюджет v1 для `Flow` і `Sequence` за §01_07; інваріанти словника (бюджет лише класу `diagram`, `counts` свого компонента не більше одного разу, `maxGrouped` ≤ `max`, `max` менший за межу елементів §01_11, де вона є) — у `makeVocabulary`: порушення кидає під час завантаження мода, як решта інваріантів §01_06; кожен випадок перевірено одноразовою перевіркою фази (постійного тесту немає: жодна причина зберігання dev-flow — `spec`, `complex`, `regression`, `rule` — не підходить).
- `hooks/notation/tooltext.ts`: суфікс `; readable up to …` за §02_06 і рядок про поділ після переліку компонентів, коли бюджет має хоч один компонент.
- `hooks/notation/validate.ts`: після перевірки компонента з `budget` — лічильники за §02_05 (неявні вузли й учасники рахуються, вилучені й повтори — ні, після відкидання `limit-exceeded`), одне `over-budget` на компонент з `message` і `hint` точно за §02_05, перед іншими попередженнями опису; у потоковому режимі — ні.
- `hooks/errors.ts`: коментар поля `hint` VisError — і порада поділу для `over-budget` (§01_02).
- `tests/notation.test.ts`: рядки §05_01 (на межі, понад, група, неявний вузол, дві частини в `Card`, `Sequence`), суфікс і рядок TOOL_TEXT; SVG описів проби DEC_01 до й після фази однаковий.
- Живий прогін §05_03 «Бюджет складності» у VS Code з новою сесією: схема архітектури мода (як `arch`) і потік dev-flow (як `flow`); розробник оцінює малюнки й числа; зміна чисел — правка §01_07 і словника одним комітом.

Sketch:

    FUNCTION BudgetCheck(component, rules, problems):       -- §02_05, after the component is validated
        IF rules empty OR streaming: RETURN
        n = { nodes: drawn nodes incl. implicit, edges: drawn edges, participants: drawn participants incl. implicit }
        limit(r) = (r.counts = nodes AND component has a group AND r.maxGrouped) ? r.maxGrouped : r.max
        IF ANY r IN rules: n[r.counts] > limit(r):
            problems += warning over-budget(statement, component, message over all rules, hint split)

Risks: TOOL_TEXT змінюється — кеш промпту хоста переписується раз на версію мода; стартові числа можуть виявитися затісними для архітектурних схем — їх звіряє живий прогін, а не тести.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Створено: фаза 13 — бюджет складності діаграм ([C_VIS_DEC_12](./visual.core.concept.md#C_VIS_DEC_12), аналіз [diagram-design](./ext_adoption/diagram-design.md) H1); рецензія раунд 1 — точний текст `message`, порядок попереджень, коментар `hint` |
| 2026-11-30 | [IN PROGRESS] → [DONE]: бюджет у словнику, суфікс і рядок поділу в TOOL_TEXT, `over-budget` у перевірці; інваріанти словника — у `makeVocabulary` (одноразова перевірка, без постійного тесту); рецензія раунд 1 — WARNINGS (0 `must`), усе виправлено, доповнення §05_01 — беклог «Поділ парасольки SP_VIS»; живий прогін §05_03 (VS Code і свіжі сесії stream-json): архітектуру агент ділить одразу, потік у межах — без попередження, картка понад бюджет — «0 errors, 1 warning»; розробник: числа — «Підтвердити (Recommended)» |
