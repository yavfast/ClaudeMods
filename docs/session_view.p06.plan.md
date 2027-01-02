# Представлення сесії — Implementation Plan: фаза 6 — Дані й малювання секцій

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 6 — Дані й малювання секцій (`hooks/session/viewdata.ts`, `expand.ts`, `hooks/draw/session.ts`) [DONE]  {#PL_SESS_P6}

**Depends on:** [Phase 2](./session_view.p02.plan.md#PL_SESS_P2) (вимір), [Phase 3](./session_view.p03.plan.md#PL_SESS_P3) (карта й фокус), [Phase 5](./session_view.p05.plan.md#PL_SESS_P5) (мова макета й каталог)
**Implements:**
- [SP_SESS_01_11](./session_view.layout.sp.md#SP_SESS_01_11): підписи мовою `lang`, ширина секції.
- [01_12](./session_view.layout.sp.md#SP_SESS_01_12): розгортання шляхів і шаблонів.
- [01_13](./session_view.layout.sp.md#SP_SESS_01_13): побудова ViewData зі стану.
- [01_14](./session_view.layout.sp.md#SP_SESS_01_14): малювання компонентів класу `session`, граматика й згортання смуги етапів, кольори агентів.
- [02_03](./session_view.measure.sp.md#SP_SESS_02_03): прогрес, рядок «зараз», словесний підсумок часу — як поля ViewData.
- [02_12](./session_view.page.sp.md#SP_SESS_02_12): розгортання, форматування значень, атрибути `data-sv`, `data-sv-node`, `data-sv-edge`, лічильники бюджету секції.
- [02_14](./session_view.map.sp.md#SP_SESS_02_14): `ObjectView` — тон і прив'язки за режимом; стан об'єкта, `more` і `lit` рахує фаза 3.
- [DEC_08](./session_view.page_decisions.sp.md#SP_SESS_DEC_08).

**Verify:**
- [SP_SESS_05_05](./session_view.page_checks.sp.md#SP_SESS_05_05):
  - «02_07 шлях і шаблон» — розгортання: рядок таблиці на етап, статуси за даними;
  - «01_14 смуга понад межу» — `✓ ×6 · 7 · 8 · 9 · 10` і `✓ ×2 · 3 · 4 · 5 · 6 · 7 · +13`;
  - «02_12 збій секції» — і збій розгортання, і малювальник, що кидає (секція `kind: error`, а не рамка `draw failed`).
- Поза специфікацією, форматування значень 02_12 за `uk` і `en`:
  - тривалість;
  - час;
  - ціле ≥ 10000;
  - `bool`;
  - `null`.
- Поза специфікацією:
  - тон етапу й об'єкта за 01_13;
  - знаки смуги;
  - JSON у `data-sv` розбирається;
  - ті самі дані → той самий SVG (детермінізм [SP_VIS_05_02](./visual.expectations.sp.md#SP_VIS_05_02)).
- Поза специфікацією: час малювання типового макета з 40 етапами й 100 показаними об'єктами — у межах `SNAPSHOT_MIN_MS`.

Мета фази: секція макета стає малюнком з поточного стану. Смуга етапів, дерево агентів, карта й метрики малюються тими самими засобами, що й візуалізації C_VIS.

What to do:
- `hooks/session/labels.ts`: таблиця підписів `en` і `uk` — назви компонентів, стани етапу й агента, хром, елементи керування, слова підсумку часу (STRUCT-01).
- `hooks/session/viewdata.ts`: ViewData зі `ViewState`, `MeasureState` і `RequestLog` для `mode` і `lang`:
  - `task` з прогресом і підсумком;
  - `StageView` з `attemptList`, `tone`, `sign`; поле `acceptable` — `false`, значення дає фаза 9;
  - `NoteView` з переказом у презентації;
  - `AgentView` у порядку дерева з кольором;
  - `metrics`;
  - `activity` (`line`, `summary`);
  - `map` з `ObjectView`;
  - `offers` і `requests` — поля є, дані дають фази 9–10.
- `hooks/session/expand.ts`:
  - розгортання тіла секції: шляхи → значення, `_template` → списки;
  - форматування 02_12 за `lang` — одна функція `format`: її беруть і розгортання шляхів, і малювальники через `DrawCtx.view`;
  - власні перевірки компонентів C_VIS над розгорнутим деревом — `Flow` і `Sequence` (неявні вузли, повтори), а також `Tree`, графіки й `PieChart` (у режимі `layout` перевірка фази 5 їх не робить, [SP_SESS_02_07](./session_view.layout.sp.md#SP_SESS_02_07) «Уточнення реалізації») — до `draw` і підрахунку бюджету: список `_template` може назвати в ребрах вузол, якого немає серед вузлів;
  - збій розгортання → помилка секції.
- `hooks/draw/session.ts` (смуга етапів — окремим `hooks/draw/stageband.ts`, якщо так легше читати): малювальники
  - `TaskHeader`;
  - `StageBand` — граматика, згортання до `STAGE_BAND_MAX` блоків, дії `accept` і `expand`;
  - `NowLine`;
  - `AgentTree` зі згортанням гілок;
  - `NoteFeed`;
  - `ObjectMap` — розкладка `Flow` з `draw/flow.ts` над показаними об'єктами, `data-sv-node`, `data-sv-edge`, дія `card`;
  - `Timeline`;
  - `Metrics`.

  Кольори агентів — вісім серій палітри `draw/theme.ts`, світлої й темної; `main` — перший.
- `hooks/draw/draw.ts`: `DrawCtx.view` = `{ data, labels, format }` — ViewData, таблиця підписів і форматувальник значень 02_12 мовою сторінки для компонентів класу `session` (типи через `import type`: малювання не імпортує значень із `session/`); таблиця малювальників з компонентами класу `session`.
- `hooks/notation/validate.ts`: експортовані функції — підрахунок із `budgetCheck` над `BudgetRule` і перевірки компонентів `Flow` і `Sequence` над деревом (неявні вузли, повтори). Одне джерело для `show` і для секцій (STRUCT-01).
- `hooks/session/budget.ts`: лічильники бюджету секції після розгортання — для `Flow` і `Sequence` через ту саму функцію ([SP_VIS_02_05](./visual.notation.sp.md#SP_VIS_02_05)); власний лише підрахунок `ObjectMap` з бюджетом `Flow` над показаними об'єктами й зв'язками. Попередження й `budgetWarned` — фаза 7.
- Тести — `tests/session.draw.test.ts`: рядки Verify.

Sketch:

    FUNCTION RenderSection(section, data, width, mode, lang):    -- §02_12
        format = formatter(lang)                                  -- one formatter for paths and drawers
        program = expand(section.body, data, format)              -- paths → values, _template → lists
        IF program.failed: RETURN { kind: error, error: program.reason }
        program.tree = componentChecks(program.tree)              -- implicit Flow nodes, repeats (SP_VIS)
        IF program.tree.errors: RETURN { kind: error, error: first error }
        drawing = draw(program.tree, theme, width, converted, { view: { data, labels: LABELS[lang], format } })
        failed = first problem of drawing WHERE code = draw-failed
        IF failed: RETURN { kind: error, error: failed.message }   -- §02_12: drawing failure → section error
        RETURN { kind: svg, svg: drawing.svg, budget: sectionBudget(program.tree, view) }   -- alt: phase 7

Risks:
- Розкладка `ObjectMap` через `flow.ts` на великій карті — межу роботи дає PL_VIS фаза 11, бюджет — фаза 7.
- Підписи й форматування двома мовами розходяться з «Довідкою» (фаза 7), якщо мають два джерела. Тому таблиця підписів одна.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Створено: фаза 6 плану PL_SESS |
| 2026-11-30 | Фаза 5: власні перевірки всіх компонентів C_VIS (не лише `Flow` і `Sequence`) — над розгорнутим деревом; у режимі `layout` перевірка фази 5 їх не робить |
| 2026-11-30 | Виконано: `session/labels.ts`, `viewdata.ts` (ViewData, `sessionDraw` — подання для малювальників), `expand.ts` (розгортання за типом місця, форматування, `renderSection`, ширина секцій), `budget.ts` (лічба `sectionBudget`), `draw/session.ts` (вісім малювальників, `bandBlocks`, `objectMapFlow`), `draw/flow.ts` (`flowBlock` з позначками), `notation/validate.ts` (`budgetCounts`, `checkExpanded`); уточнення — SP_SESS page 02_12 «Уточнення реалізації» (фаза 6) |
