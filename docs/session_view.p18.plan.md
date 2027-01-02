# Представлення сесії — Implementation Plan: фаза 18 — Вкладка «Карта проєкту»

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-09
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 18 — Вкладка «Карта проєкту» [DONE]  {#PL_SESS_P18}

**Depends on:** [Phase 8](./session_view.p08.plan.md#PL_SESS_P8) (сторінка, хром, картка об'єкта), [Phase 12](./session_view.p12.plan.md#PL_SESS_P12) (типовий макет, сітка), [Phase 13](./session_view.p13.plan.md#PL_SESS_P13) (драбина вузьких малюнків), [Phase 14](./session_view.p14.plan.md#PL_SESS_P14) (подання карти).
**Implements:**
- [C_SESS_DEC_33](./session_view.page.concept.md#C_SESS_DEC_33): карта проєкту на окремій вкладці з основною й інформаційною панелями; [C_SESS 3.3](./session_view.page.concept.md#C_SESS_03_03), [3.4](./session_view.page.concept.md#C_SESS_03_04).
- Сторінка: [SP_SESS_01_10](./session_view.page.sp.md#SP_SESS_01_10) (`mapTab`, `MapTab`), [02_09](./session_view.layout.sp.md#SP_SESS_02_09) (довідка), [02_11](./session_view.layout.sp.md#SP_SESS_02_11) (`DEFAULT_LAYOUT` без карти), [02_12](./session_view.page.sp.md#SP_SESS_02_12) (`mapTab` у `render()`, дія `card`, `sv-sel`), [02_16](./session_view.page.sp.md#SP_SESS_02_16) (вид «Карта проєкту», `sess.width` з обох видів), [02_33](./session_view.map.sp.md#SP_SESS_02_33) (вкладка, панелі, вибір, інформаційна панель, підсвітка), [DEC_42](./session_view.page_decisions.sp.md#SP_SESS_DEC_42).
- Взаємодія: поле запиту про об'єкт в інформаційній панелі ([SP_SESS_02_21](./session_view.interaction.sp.md#SP_SESS_02_21), «Уточнення реалізації (фаза 9)»).
- Парасолька: константа `MAP_INFO_REM` ([SP_SESS_01_05](./session_view.sp.md#SP_SESS_01_05)), відкат [06_01](./session_view.sp.md#SP_SESS_06_01).

**Verify:**
- [SP_SESS_05_05](./session_view.page_checks.sp.md#SP_SESS_05_05): рядки 02_11 «типовий макет за режимом», 01_10 «вузькі малюнки», 02_33 «карта вкладки», 02_33 «збій карти вкладки» — unit.
- Регресія: сторінка зі знімком без `mapTab` показує вкладку з порожньою основною панеллю; секція `ObjectMap` макета проєкту малюється й веде себе, як до фази (бюджет закріпленого `graph`, перемикач подань).
- Живий прогін: рядок 02_33 «вкладка на сторінці» і 02_16 «блок агентів без сталої висоти» — на відкритій сторінці сесії (вікно браузера, знімок екрана).
- Тести, яких торкнулась фаза (тимчасова тека з `hooks/` і цими файлами тестів), `tsc`, `claude plugin validate mods/visual`, `page/smoke.py` — зелені на кінцевому дереві.

Мета фази — запит розробника (задача `task_20261209_080438_map-tab`): «Вміст блоку "Project Map" потрібно винести в окрему вкладку поряд з Session. Її вміст буде складатися з двох панелей: основна та інформаційна (детальна інформація про вибраний елемент)».

What to do:

**A. Мод (знімок, макет, підписи, довідка)**

1. **Константа** — `hooks/session/constants.ts`: `MAP_INFO_REM = 40` (удвічі ширша за першу, розробник після перегляду сторінки), `MAP_STACK_REM = 76` ([SP_SESS_01_05](./session_view.sp.md#SP_SESS_01_05)).
2. **Типовий макет** — `hooks/session/layout.ts`: `DEFAULT_LAYOUT` за [02_11](./session_view.layout.sp.md#SP_SESS_02_11) — `Row([plan, side])`, без секцій `objects` і `map`; `side` без `height` (доповнення [DEC_40](./session_view.page_decisions.sp.md#SP_SESS_DEC_40)).
3. **Карта вкладки** — `hooks/session/snapshot.ts`: тип `MapTab`, поле `SessionSnapshot.mapTab`; чиста `drawMapTab(view, mode, grid, size?)`: вузол `ObjectMap` без аргументів (типові `scope: session`, `view: auto`), ширина `grid − round(MAP_INFO_REM × remUnits(mode)) − SECTION_GAP`, а за розміру сторінки, вужчого за `MAP_STACK_REM` rem, — `grid` (панелі складено), малюнок через `renderSection`, щаблі — `narrowWidths(width, grid)`, як у `drawOne` (спільна `narrowDrawings`); збій — `svg: null`, `narrows: []`, `error: "the map failed: …"`. Бюджету карта вкладки не має, у `budget` знімка не йде. `hooks/session/render.ts` лише кладе `mapTab: drawMapTab(draw, mode, grid, s.view.pageSize)` у тіло знімка (STRUCT-02).
4. **Підписи** — `hooks/session/labels.ts`: `chrome.map` («Project map» / «Карта проєкту»); `page.links`, `page.moreLinks` (`{n}` — число), `page.mapPick`; `PageLabel` і обидві мови.
5. **Довідка** — `hooks/session/help.ts`: рядок видимості й рекомендація про презентацію без карти; рядок у `LAYOUT_TEXT`: карту сторінка показує на своїй вкладці, секція карти в макеті — лише коли проєкт хоче її поряд з планом; дія `actions` «select an object» замість «object card» ([02_09](./session_view.layout.sp.md#SP_SESS_02_09)). Межу `HELP_MAX_CHARS` перевіряє чинний тест довідки.

**B. Сторінка (`page/page.xhtml`)**

6. **Хром** — третя кнопка `#views` `data-v="map"` між «Сесія» й «Візуалізації» (не клас `tab`: його несуть вкладки виду малюнка галереї); `shown()` з видом `map`; кнопки «Сесія» й «Карта проєкту» — лише зі знімком `session`; режим, рівень і стан з'єднання діють для обох видів сесії.
7. **Вкладка й панелі** — елемент `#maptab` у `#sess` поряд з `#rows`: основна панель (рамка й тло секції, малюнок `mapTab` за правилом вибору вузького малюнка секції, рядок `error`), інформаційна панель шириною `info` rem праворуч, що лишається біля верхнього краю під час прокрутки; у вкладці, вужчій за `stack` rem, — під картою (клас `stack`: сторінка порівнює ширину вкладки з `stack` × 1 rem); проміжок 8 px.
8. **Вибір і панель** — змінна `picked`; дія `card` з будь-якого малюнка — `picked` і показ вкладки карти; панель за [02_33](./session_view.map.sp.md#SP_SESS_02_33) з коду картки (`drawCard` → `drawInfo`): рядки, зв'язки кнопками, що вибирають сусіда, рядок `moreLinks`, поле запиту з `cid` на об'єкт, підказка `mapPick`; спливну картку `#card` прибрати разом з її закриттям і стилями; `lit()`: `sv-sel` на вузлі `picked`, `sv-lit` на сусідах, ребрах `picked` і об'єкті варіанта під вказівником — у кожному малюнку карти документа; перебудова панелі й підсвітки на новий знімок.
9. **Розмір сторінки** — `sess.width` міряє видимий вид сесії (`#rows` чи `#maptab`), надсилає, коли видно будь-який з двох; повтор на фокус, видимість і відновлення з'єднання — як досі.

**C. Тести**

10. `tests/session.snapshot.test.ts`: рядки типового макета (без `objects` і `map`), драбина, ширини за розміром сторінки; нові — `mapTab` (ширини 672, 502, 472, 1912, 880 — складено, щаблі, `info`, `stack`, дії `card`, без бюджету поряд із секцією `graph` макета) і збій малювання карти вкладки.

**Ризик.** Сторінку тести не покривають: вигляд вкладки, вибір, панель і підсвітку перевіряє живий прогін зі знімком екрана; `page/smoke.py` перевіряє лише сервер.
