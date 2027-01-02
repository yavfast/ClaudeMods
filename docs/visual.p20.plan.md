# Мод графічного показу — Implementation Plan: фаза 20 — Рамка на всю ширину чату, малюнок за шириною вмісту

> **Code:** PL_VIS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-23
> **Umbrella:** [PL_VIS](./visual.plan.md)

### Phase 20 — Рамка картки на всю ширину чату, малюнок і стовпці таблиці за шириною вмісту (`draw/`, `places/`, ядро, `register.tsx`) [DONE]  {#PL_VIS_P20}

**Depends on:** [Phase 19](./visual.p19.plan.md#PL_VIS_P19)
**Implements:** [SP_VIS_01_15](./visual.places.sp.md#SP_VIS_01_15) (Need, W), [SP_VIS_02_22](./visual.places.sp.md#SP_VIS_02_22) (рамка, малюнок свого розміру), [SP_VIS_02_07](./visual.draw.sp.md#SP_VIS_02_07) (ширина — число або `null`), [SP_VIS_02_08](./visual.draw.sp.md#SP_VIS_02_08) (`Row`, `Table` з `ColumnWidths`, `Text`, `Flow`, `Sequence`, `Tree`), [SP_VIS_02_11](./visual.draw.sp.md#SP_VIS_02_11), [SP_VIS_01_11](./visual.sp.md#SP_VIS_01_11), [SP_VIS_DEC_21](./visual.decisions.sp.md#SP_VIS_DEC_21), [SP_SESS_02_15](./session_view.page.sp.md#SP_SESS_02_15) (хук `AbovePrompt` — лише з частиною)
**Verify:** [SP_VIS_05_01](./visual.expectations.sp.md#SP_VIS_05_01) — «Потрібна ширина», «Стовпці таблиці», «Представлення з пам'яті, збій», «Рамка картки»; [SP_VIS_05_02](./visual.expectations.sp.md#SP_VIS_05_02) — детермінізм, один SVG для всіх місць; [SP_VIS_05_03](./visual.expectations.sp.md#SP_VIS_05_03) — «Рамка й ширина малюнка» у VS Code 2.1.357 зі знімками вікна; [SP_VIS_05_04](./visual.expectations.sp.md#SP_VIS_05_04). Плюс `tsc`, `claude plugin validate mods/visual`, тести `draw/`, `places/` і секцій сторінки

Мета фази (задача `task_20261223_123038_content-width`, [C_VIS_DEC_23](./visual.places.concept.md#C_VIS_DEC_23)): рамка картки сягає правого краю розмови; малюнок має ширину свого вмісту, однакову в усіх місцях; слова в таблиці не рвуться; вужча панель прокручує картку.

What to do (порядок — порядок залежностей):
- **Константи.** `hooks/constants.ts` — CONTENT_MAX, TEXT_MAX, WORD_MAX, CHART_WIDTH, SEQ_COLUMN_MAX, IMAGE_MAX, FRAME_CELLS; прибрати DRAW_WIDTH, CELL_PX, PLACE_CELL_PX, CARD_MARGIN_PX, PANE_MARGIN_PX, BAND_FULL_COLS, WIDTH_*.
- **Need.** Новий чистий модуль `hooks/draw/need.ts`: тип Need, `needOf(node, ctx)` з пам'яттю на виклик `Draw`; потреби компонентів — функції поруч із їхніми креслярами (`blocks.ts`, `charts.ts`, `flow.ts`, `sequence.ts`, `tree.ts`, `ready.ts`), зібрані в `draw.ts` так само, як креслярі.
- **Draw.** `width: number | null`; `null` — W із Need кореня, без масштабу; `DrawCtx.fit` — «за вмістом» чи «задана ширина».
- **Компоненти.** `columnWidths` і таблиця без розтягування; `Row` за потребами; текст, заголовок і примітка до TEXT_MAX; потік бере розкладку, зроблену для Need; послідовність не ширша за want; дерево — слоти чи відступи за CONTENT_MAX.
- **Місце тексту** (§01_08) — `roomWidth`: широкі літери 0,9, решта великих 0,7, жирні × 1,1; лише для потреб, переносу за ними й таблиці: малювання зразків показало, що слово з великих літер («ШИРИНА КОНТЕЙНЕРА») виходить за стовпець, порахований за вмістом. Проста модель решти малювання — без змін.
- **Місця.** `CardPicture` без `width`; `placedPicture` → `repPicture` за ключем (тема, представлення); `PlaceView` → ознака рідної таблиці; `pictureSlot` без клітинок; прибрати `places/width.ts`, WidthMemory і стеження в `AbovePrompt`.
- **Рамка.** `card.tsx` — обгортка FRAME_CELLS (лише поверхні зі `Svg`) і `Box` малюнка з `flexShrink: 0`; `register.tsx` лише передає рядок хоста.
- **Тести.** Нові — за рядками §05_01; `tests/width.test.ts` замінюється; тести, що читали 720 чи `width` картки, — за новим контрактом.
- **Документи.** `docs/_framework.md`, `CLAUDE.md` (абзац про `visual`), карта проєкту `.session-view/map.json`, якщо вона називає `width.ts`; навичка `claude-code` — чим розтягнути рамку картки у VS Code.

**Не входить:** пропозиція агентові іншої межі CONTENT_MAX; секції сторінки «Сесія» поза стовпцями таблиці.

**Result** (2026-12-23):
- Набір тестів задачі, `tsc`, `claude plugin validate`, перевірка навичок — зелені; новий файл `tests/need.test.ts` замість `tests/width.test.ts`.
- Живий прогін VS Code (розширення 2.1.357, знімки вікна): рамка — до правого краю розмови за ширини чату ≈ 1 750 і ≈ 950 пікселів; діаграма з показником і таблицею — слова цілі; послідовність, ширша за чат, прокручується вбік; рідна таблиця — у рамці на всю ширину; на панелі малюнок свого розміру з прокруткою.
- Термінал: наживо не дивилися; тест картки — обгортки рамки там немає.
- `unobserved` наживо: місце жирних і широких літер (`roomWidth`) і межа WORD_MAX 520 — додані після знімків, перевірено тестами й малюнками поза хостом; поверхні `desktop` і `mobile`.
- Рецензія: раунд 1 — BLOCK, раунд 2 — PASS, його зауваження виправлено.
