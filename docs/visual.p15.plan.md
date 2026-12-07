# Мод графічного показу — Implementation Plan: фаза 15 — Діаграма Ганта й альтернативні представлення

> **Code:** PL_VIS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-01
> **Umbrella:** [PL_VIS](./visual.plan.md)

### Phase 15 — Діаграма Ганта й альтернативні представлення (`notation/`, `draw/`, `places/`, сторінка) [DONE]  {#PL_VIS_P15}

**Depends on:** [Phase 14](./visual.p14.plan.md#PL_VIS_P14)
**Implements:** [SP_VIS_01_07](./visual.notation.sp.md#SP_VIS_01_07) (рядок `Gantt`, `views` графіків, бюджет `rows`), [SP_VIS_01_06](./visual.notation.sp.md#SP_VIS_01_06) (`counts: rows`, бюджет класу `chart`), [SP_VIS_02_05](./visual.notation.sp.md#SP_VIS_02_05) (значення часу, `bad-interval`, `view-unfit`), [SP_VIS_02_06](./visual.notation.sp.md#SP_VIS_02_06) (рядок `list<enum>` і рядок про `views` у TOOL_TEXT), [SP_VIS_02_19](./visual.notation.sp.md#SP_VIS_02_19) (зміст навички), [SP_VIS_02_08](./visual.draw.sp.md#SP_VIS_02_08) і [SP_VIS_02_10](./visual.draw.sp.md#SP_VIS_02_10) (малювання й альтернатива `Gantt`), [SP_VIS_02_20](./visual.draw.sp.md#SP_VIS_02_20) (пасування й перетворення), [SP_VIS_01_01](./visual.sp.md#SP_VIS_01_01) (`ViewState.rep`), [SP_VIS_02_02](./visual.sp.md#SP_VIS_02_02) (експорт видом агента), [SP_VIS_01_12](./visual.places.sp.md#SP_VIS_01_12), [SP_VIS_01_13](./visual.places.sp.md#SP_VIS_01_13), [SP_VIS_02_12](./visual.places.sp.md#SP_VIS_02_12), [SP_VIS_02_14](./visual.places.sp.md#SP_VIS_02_14), [SP_VIS_02_15](./visual.places.sp.md#SP_VIS_02_15) (список представлень, дія й подія `rep`, `save`)
**Verify:** [SP_VIS_05_01](./visual.expectations.sp.md#SP_VIS_05_01) рядки «Перевірка, діаграма Ганта», «Пасування й перетворення представлень», «TOOL_TEXT, рядки `Gantt` і `views`», «Навичка вибору малюнка»; [SP_VIS_05_02](./visual.expectations.sp.md#SP_VIS_05_02) «Вибір представлення не змінює запису»; [SP_VIS_05_04](./visual.expectations.sp.md#SP_VIS_05_04) «`state.rep` не серед пропонованих»; [SP_VIS_05_03](./visual.expectations.sp.md#SP_VIS_05_03) «Діаграма Ганта й представлення» наживо з оцінкою розробника; решта рядків §05_01–05_04 лишається зеленою (повний набір тестів, `tsc`, `claude plugin validate`, `skill-check.sh`, `smoke.py`)

Мета фази ([C_VIS_DEC_15](./visual.core.concept.md#C_VIS_DEC_15), [C_VIS_DEC_16](./visual.core.concept.md#C_VIS_DEC_16); запит розробника 2026-12-01 на живому прогоні фази 14): роботи в часі агент малює діаграмою Ганта з інтервалів, а графік несе перелік `views` — інших видів тих самих даних, які людина вмикає під малюнком без ходу моделі.

What to do:
- `hooks/notation/time.ts` (новий, чистий): читання значення часу §02_05 — вид `number` | `clock` | `datetime` і секунди; одне читання для перевірки, малювання, альтернативи й перетворень (правило STRUCT-01).
- `hooks/notation/vocab.ts`: рядок `Gantt` (клас `chart`, `budget` `rows` ≤ 12), `views?: list<enum(…)>` у кінці `BarChart`, `LineChart`, `PieChart`; `BudgetCount` + `rows`; перевірка словника: бюджет класу `chart` лише в `Gantt`.
- `hooks/draw/views.ts` (новий, чистий; у шарі малювання, бо пасування читає дані так, як їх малює `charts.ts`): таблиця пасування (`fitOf(node, kind)` → причина або null), пропоновані представлення графіка й візуалізації (`offeredViews(tree)`), перетворення дерева (`withRep(tree, rep)`), тривалості `Gantt` і їхня одиниця; таблиці §02_20 дослівно.
- `hooks/notation/validate.ts`: власні перевірки `Gantt` (рядки, `bad-interval`, `limit-exceeded` рядків, `empty`), бюджет `rows`; елементи `views` перевіряє тип `list<enum>`.
- `hooks/notation/tooltext.ts`: показ `list<enum>` як переліку, рядок про `views` після рядка про поділ; TOOL_TEXT ≤ TOOL_TEXT_MAX (оцінка — 4 013 символів).
- `hooks/draw/charts.ts`: малювальник `Gantt` за §02_08 (колонка назв, вісь часу з кроками, смуги, підписи тривалості, рядки без смуги, `empty`); кожен малювальник графіка повідомляє `view-unfit` (§02_20), крім секцій макета; `hooks/draw/alt.ts`: альтернатива `Gantt`.
- `hooks/model.ts`: `ViewState.rep` (немає або не вид — `null`).
- Місця: малюнок картки, панелі й сторінки — з `withRep(tree, state.rep)` (`hooks/places/cards.ts`); список представлень (`Select`: `As drawn`, `Bars`, `Line`, `Pie`, `Table`) у картці й на панелі (`card.tsx`, ключ §02_12), не в терміналі; дія `rep` (`actions.ts`): `state.rep`, `state.view = picture`, запис, перемальовування, вид поза пропонованими — журнал; `save` — малюнок з представленням; `export` — без нього; `VisView.views`, `VisView.rep`, подія `rep` (`places/page.ts`); список представлень у `page/page.xhtml`.
- Навичка `skills/picture-design/SKILL.md`: рядок `Gantt` у «Component by content», `views` (§02_19), «timeline» прибрано з видів без компонента; `sh tests/skill-check.sh` — зелений; одноразово — копія з `` `Venn` `` дає код 1.
- Тести (keep — складна логіка й `spec`): `tests/notation.test.ts` — значення часу й рядки `Gantt`, `views` і `view-unfit`, TOOL_TEXT; `tests/draw.test.ts` — таблиці пасування й перетворення §02_20, `rep = null` дорівнює малюнку без `rep` байт у байт, `Gantt` у межах малюнка; `tests/actions.test.ts` і `card.test.tsx` — дія `rep` і список представлень; `tests/page.test.ts` — `VisView.views`/`rep` і подія `rep`.
- Docs sync: `CLAUDE.md` (абзац мода `visual`), `docs/_framework.md` (модулі `notation/time`, `draw/views`), карта запусків (`.dev_flow/skills/build/run-map.md`), коли зміниться кількість тестів.
- Живий прогін §05_03 «Діаграма Ганта й представлення»: свіжі сесії `claude -p` у stream-json (змінні `CLAUDE*` зняті), три прохання §05_03; із транскриптів — компонент, `views`, `view-unfit`; описи сесій показати в цій сесії `show`; список представлень у картці й на сторінці — у VS Code і на сторінці (знімок вікна); розробник оцінює малюнки й число бюджету `Gantt` (12).

Sketch:

    timeValue(v) -> {kind: number|clock|datetime, sec} | null            -- §02_05
    ganttRows(node) -> [{name, start?, end?}] + bad-interval per row      -- kind of the first row with a bar

    fitOf(chart, kind) -> null | reason                                   -- §02_20 table, checks in column order
    offered(chart)     = [k in views(chart) | fitOf(chart, k) = null]     -- order of views, once
    offeredViews(tree) = union of offered(chart) over charts, depth-first, first mention
    withRep(tree, rep) = rep ∉ offeredViews(tree) ? tree
                         : map charts c with rep ∈ offered(c) to convert(c, rep)   -- §02_20 conversion table

    card/pane/page picture = draw(withRep(tree, state.rep), …)            -- record, text alternative, data view: tree as is
    action rep(id, kind|null): rep ∈ offeredViews ∪ {null} ? state.rep = kind; view = picture; write; redraw : debug line

Risks: TOOL_TEXT росте до ≈ 4 013 символів із 4 096 — наступне доповнення опису інструмента впреться в межу; список представлень робить картку вищою; агент може не перелічувати `views` (припущення [C_VIS_DEC_16](./visual.core.concept.md#C_VIS_DEC_16) перевіряє живий прогін, рішення повертається розробникові з даними); вісь часу з кроками діб і місяців не має живого прикладу; кеш промпту хоста переписується раз на версію мода.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-01 | Створено: фаза 15 — діаграма Ганта й альтернативні представлення ([C_VIS_DEC_15](./visual.core.concept.md#C_VIS_DEC_15), [C_VIS_DEC_16](./visual.core.concept.md#C_VIS_DEC_16), [SP_VIS_02_20](./visual.draw.sp.md#SP_VIS_02_20); задача `task_20261201_092633_alt-views`) |
| 2026-12-01 | Рецензії й живий прогін: раунд 1 — WARNINGS W1–W13 без `must`, усе виправлено; раунд 2 — PASS; живий прогін — `Gantt` з `views`, `BarChart` і `PieChart` з `views`, `view-unfit` немає; за оцінкою розробника список представлень — випадаючий `Select` «Show as» замість ряду кнопок (картка, панель, сторінка); підпис тривалості біля правого краю — ліворуч від смуги |
| 2026-12-01 | [TODO] → [DONE] (задача `task_20261201_092633_alt-views`): значення часу й діаграма Ганта, `views` графіків, пасування й перетворення §02_20, `ViewState.rep`, список представлень у картці, на панелі й на сторінці, рядок `views` у TOOL_TEXT і навичці; раунд 3 — механічна звірка змін після раунду 2 |
