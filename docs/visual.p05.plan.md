# Мод графічного показу — Implementation Plan: фаза 5 — Розкладка діаграм: потік, послідовність, дерево

> **Code:** PL_VIS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_VIS](./visual.plan.md)

### Phase 5 — Розкладка діаграм: потік, послідовність, дерево (`hooks/draw/`) [DONE]  {#PL_VIS_P5}

**Depends on:** Phase 4
**Implements:** [SP_VIS_02_08](./visual.draw.sp.md#SP_VIS_02_08) (Flow, Sequence, Tree)
**Verify:** [SP_VIS_05_02](./visual.expectations.sp.md#SP_VIS_05_02) — геометричні інваріанти (вузли не перетинаються, підпис не накриває вузол, ребро не проходить крізь вузол) на п'яти описах проби й власних прикладах; [SP_VIS_05_01](./visual.expectations.sp.md#SP_VIS_05_01) — «Розкладка потоку»; [SP_VIS_05_04](./visual.expectations.sp.md#SP_VIS_05_04) — «Цикл у потоці»; плюс: пари PNG «мод — модель» для `flow`, `arch`, `seq`, `chart` у `.dev_flow/cache/live-test/vis-layout/`, самоперевірка за планкою §05_05 і ранній показ розробникові у звіті фази (схвалення — у фазі 10)

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Потік | `hooks/draw/flow.ts` | Кроки 1–11 §02_08: порядок, цикли, шари, проміжні точки, барицентр із групами, розміри, координати за напрямком і вибір напрямку за масштабом, маршрути ребер, підписи, рамки груп, тони |
| Послідовність | `hooks/draw/sequence.ts` | Стовпці учасників, лінії життя, `call`/`reply`/`note`, повідомлення собі |
| Дерево | `hooks/draw/tree.ts` | Слоти листків, центрування батьків, перехід до виду з відступами при масштабі < 0,6 |
| Спільна геометрія | `hooks/draw/shapes.ts` | Прямокутник і точка, лінії із заокругленими зламами, стрілки, підписи ребер, вузол потоку з формою й тоном (пункт дерева — той самий вузол) |
| Геометрія для тестів | `tests/geometry.ts` | Прямокутники вузлів, підписів і відрізків ребер; перевірка перетинів |
| Тести | `tests/layout.test.ts` | Інваріанти на описах проби й прикладах із циклами, групами, довгими ребрами |
| Скрипт перегляду | `.dev_flow/cache/live-test/vis-layout/preview.sh` | SVG моду → PNG, пари з SVG моделі (`out/<task>.svg.opus.1.svg`) через `magick` |
| Скорочення за позиціями | `hooks/notation/vocab.ts`, `hooks/notation/validate.ts` | Пункт беклогу на старті фази ([SP_VIS_DEC_12](./visual.decisions.sp.md#SP_VIS_DEC_12)): `Flow.edges` і `Sequence.messages` — `list<comp<…> \| slots<string>>`; порожня обов'язкова позиція — `null-required`, скорочення вилучено; порожній `label` — без підпису |

Notes:
- Скорочення за позиціями (2026-11-27, пункт беклогу з рецензії W14, повернення на старті фази; рішення розробника — [SP_VIS_DEC_12](./visual.decisions.sp.md#SP_VIS_DEC_12)): рядки словника `Flow` і `Sequence` — `slots<string>` замість `list<string>` у скороченні; `flowChecks` і `sequenceChecks` читають скорочення за позиціями: довжина з порожніми позиціями, порожні `from`/`to`/`text` — `null-required` на скороченні (`/edges/<k>`, `/messages/<k>`), порожній `label` — без підпису. TOOL_TEXT не змінюється. Verify: [SP_VIS_05_01](./visual.expectations.sp.md#SP_VIS_05_01) «Перевірка» — `["a", 1, "b"]` дає `type-mismatch` `/edges/0/1` і `null-required` `/edges/0`, ребра немає; `["a", "b", 1]` — ребро a→b без підпису; `["A", 1, "B", "hi"]` — повідомлення немає.
- З фази 4: малювання `Flow`, `Sequence`, `Tree` додається в `DRAWERS` модуля `draw.ts` (тип `Drawer`: вузол, ширина, DrawCtx → Block); прямокутники вузлів для `Drawing.nodes` додаються до Block, бо зсуви батьків знає лише `draw`; готові `MIN_SCALE`, `wrap(…, maxLines)`, `textLines`, `paletteColor`; `dump.sh` у `vis-layout/` уже малює описи проби поза хостом — `preview.sh` бере його SVG.

Pseudocode sketch:

    FUNCTION LayoutFlow(flow, width):
        order  = nodes in description order, implicit after
        back   = DFS by order -> reversed back edges (drawn in original direction)
        layer  = longest path from sources
        dummies for edges spanning > 1 layer
        FOR pass IN 1..4: sweep down, then up by neighbour barycentre; groups move as blocks
        size nodes (wrap ≤ 200, ≤ 3 lines, shape factors)
        place by direction; IF scale < 0.75: try the other direction, keep the larger scale
        route edges through dummies, spread ports per side; back edges on detour lanes
        place labels at the middle segment, shift ±25 %, ±40 % if over a node
        group frames under nodes (split per layer if a stranger falls inside)
        RETURN boxes, paths, labels, frames

Notes (результат):
- Результат (2026-11-27): `flow.ts` — `layoutFlow` (кроки 1–10, чиста геометрія: вузли, ребра `forward`/`back`/`loop` з точками й прямокутником підпису, рамки груп) і `drawFlow`; одна функція розкладки для обох напрямків — головна вісь уздовж шарів, поперечна — порядок у шарі. `sequence.ts` — `layoutSequence`/`drawSequence`; `tree.ts` — `layoutTree`/`drawTree` (дерево або вид із відступами); `shapes.ts` — спільна геометрія. `Block.nodes` несе прямокутники вузлів потоку через `Card`, `Row`, `Column` до `Drawing.nodes` (масштаб вмісту, один знак). Скорочення за позиціями — `vocab.ts`, `validate.ts` (`shorthand`). Тести `tests/layout.test.ts` (5): 8 описів потоку й архітектури проби, 4 послідовності, власні приклади й 150 випадкових потоків у трьох розкладках кожен (напрямок за шириною картки, `right` і `down` без обмеження ширини); цикл a→b→a; `Drawing.nodes`. Мутації ловляться: перекриття вузлів, доріжка зворотного ребра крізь вузли, підписи в одній доріжці. 89 тестів, `tsc` 0, `validate` пройдено. Пари PNG: `preview.sh` → `vis-layout/out/pairs/{flow,arch,seq,chart}.png`.
- Відхилення: (1) підписи одного проміжку, що перетиналися б, розходяться на доріжки, і кожна додає проміжку свою ширину (24 для `down`) — специфікація давала одну добавку на проміжок; без цього два підписи проби `flow` накривали один одного, а планка §05_05 вимагає підписів цілими (уточнення в §02_08, тест перевіряє й перекриття підписів); (2) `MIN_SCALE` переїхав у `svg.ts` (`draw.ts` реекспортує): `tree.ts` бере його без циклу імпорту значень; (3) тло нотатки `#fff8db` — `NOTE_FILL` у `theme.ts` (STRUCT-01); (4) петля стоїть на контурі фігури, не в куті прямокутника, а її підпис — поряд, коли місце вільне.
- Рецензія, раунд 1 (standard, 2026-11-27): FAIL — M1 (час розкладки кількох потоків не обмежений), S1–S5, P1–P3, O1–O2 поза диффом; рішення розробника 2026-11-27: «Не фіксуйся зараз на вторинному функціоналі та обмеженнях. Всі додаткові зауваження додавай у беклог, щоб не затягувати початковий варіант.»; S4, O1, O2 — «На фазу 10». Код фази не змінено: два пункти беклогу («Межа роботи розкладки потоків», «Читабельність розкладки потоку»), §02_01 `visual.sp.md` і §02_08 крок 8 `visual.draw.sp.md` описують поточну поведінку. Раунд 2 (standard, delta — лише документи): WARNINGS — N1–N4 і п'ять `prefer` про точність текстів (справжня межа ≈ 45 потоків / ≈ 15 с, точний повільний вхід, ніжки в `down` — із п'ятої, повернення межі — на старті фази 7), виправлено за приписами; раунд 3 — підтвердження.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | structural-event: фазу перенесено дослівно з [visual.plan.md](./visual.plan.md) — поділ плану по фазах; ID не змінено |
