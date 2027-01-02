# Мод графічного показу — Implementation Plan: фаза 7 — Картка під викликом і показ під час запису

> **Code:** PL_VIS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_VIS](./visual.plan.md)

### Phase 7 — Картка під викликом і показ під час запису (`hooks/places/`) [DONE]  {#PL_VIS_P7}

**Depends on:** Phases 3, 6
**Implements:** [SP_VIS_02_11](./visual.draw.sp.md#SP_VIS_02_11), [SP_VIS_02_12](./visual.places.sp.md#SP_VIS_02_12), [SP_VIS_02_06](./visual.notation.sp.md#SP_VIS_02_06) (потоковий малюнок), [SP_VIS_04_01](./visual.sp.md#SP_VIS_04_01) (`writing`, `interrupted`), [SP_VIS_02_18](./visual.places.sp.md#SP_VIS_02_18) (картка без запису, перерваний потік), [SP_VIS_02_14](./visual.places.sp.md#SP_VIS_02_14) (`view`)
**Verify:** тести `$.ui.mount` на `vscode` і `terminal`: картка для `shown`, `failed`, `interrupted`, з помилками, понад SVG_HOST_LIMIT, вид `source` і `data`, ключі `<id>-<роль>` з повним id (§02_12), малюнок ширший за DRAW_WIDTH — у `Box` з шириною в клітинках (DEC_13); [SP_VIS_05_03](./visual.expectations.sp.md#SP_VIS_05_03) — «Потоковий показ», «Термінал»; [SP_VIS_05_04](./visual.expectations.sp.md#SP_VIS_05_04) — «Перервано посеред опису», «Кілька show в одному ході», «Пара виклику стиснута редактором контексту»

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Тексти інтерфейсу | `hooks/places/texts.ts` | UI_* §02_12 і підписи кнопок; одне місце (STRUCT-01) |
| Пам'ять карток | `hooks/places/cards.ts` | Малюнки останніх CARD_MEMORY карток, читання файлу запису одне на картку, поки в польоті; запис з файлу чи з розбору входу (§02_18) |
| Вибір за поверхнею | `hooks/places/surface.ts` | Малюнок або альтернатива за `e.surface`; `alt` для `Svg`; примітка терміналу |
| Картка | `hooks/places/card.tsx` | Дерево картки з таблиці елементів `$.ui.resolve(e)`: малюнок або вид, місце керування (фаза 8), рядок кнопок, рядок стану |
| Потоковий режим перевірки | `hooks/notation/validate.ts` | Ознака потоку для Validate: перевірка значень переліку й попередження `unresolved-reference` чекають кінця потоку, помилки під час потоку не показуються (§02_05); тест — хвіст із недописаним значенням переліку не вилучає аргумент (рецензія фази 3, W2) |
| Потоки | `hooks/streams.ts` | Реєстр потоків ходу: відкриття за шматком `tool`, дописування `input`, закриття на `stop`, `invalidate` з обмеженням частоти; малюнок потоку для картки (часткове читання, потокова перевірка, Draw), коли JSON виріс; `interrupted` на `turn.complete` без `tool.call` |
| Прив'язка | `hooks/register.tsx` | `ui.render` для `ToolUse` (інші інструменти — `next(e)`), `turn.step` основного агента, `turn.complete` |
| Тести | `tests/card.test.tsx`, `tests/streams.test.ts` | Картка на двох поверхнях; потоки над фейковими шматками |

Notes:
- Кнопки картки в цій фазі малюються, а дії, крім `view`, під'єднує фаза 8; до того натискання пише рядок журналу налагодження.
- Відновлення картки без запису — розбір `e.props.input.source` (§02_18); галерея при цьому не змінюється.
- Елементи — з `$.ui.resolve(e)` зі звуженням за `e.surface`, без приведення до `Record<string, any>`, щоб типи перевіряли пропи `Svg` (рецензія фази 1, R8: заглушка фази 1 приводить тип).
- Відкрите питання розробника (2026-11-26, «Вирішити у фазі 7») вирішено на старті фази ([SP_VIS_DEC_13](./visual.decisions.sp.md#SP_VIS_DEC_13), «Прокрутка для ширших»): лише малюнок, ширший за DRAW_WIDTH, стоїть у `Box` з шириною ⌈`width` / CELL_PX⌉ клітинок; решта вміщується, як раніше.
- Кожне нове дерево картки й панелі — спершу тест `$.ui.mount` на `vscode`: хук, що падає, хост мовчки замінює своїм рядком (plugin-hooks 107: змінна `h` затінює JSX-фабрику).
- З фази 3: потік — `NotationStream` (`hooks/notation/stream.ts`): на шматок `input` — `inputPrefix(json)` на весь буфер JSON (`hooks/notation/jsonprefix.ts`, лінійний за довжиною — при малюванні картки, коли JSON виріс, §02_06; перемальовування мода — не частіше за REDRAW_MIN_MS) і `push` різниці `source`; `program()` — при перемальовуванні (підготовка всього тексту й лексика хвоста). Потік, довший за MAX_SOURCE_CHARS, далі не читається (рішення агента на старті фази, §02_06).
- Старт фази (2026-11-27): за типами хоста 2.1.331 (HookBudget) бюджет `turn.step` — 10 с власного часу на всю відповідь, `ui.render` — 10 с на кожне малювання, а `tool.call` власного інструмента бюджету не має; тож `turn.step` лише записує шматки й кличе `invalidate`, а малює потік рендер картки (§02_06). Межа роботи розкладки потоків до фази 7 не потрібна: виклик не обмежений, а патологічний опис (≈ 15 с) лише лишає картку рядком хоста на час потоку — пункт беклогу повертається на фазі 10. Рішення агента — у журналі змін специфікації (2026-11-27, фаза 7).
- Результат (2026-11-27): `hooks/streams.ts` (`Streams` — шматки `turn.step` основного агента, перемальовування не частіше за REDRAW_MIN_MS і завжди на `stop`; `readStream`, `streamPicture` — потоковий Validate і Draw без перетворювачів; `partialPicture`, `interruptedRecord`), `hooks/places/texts.ts` (тексти UI_*, мітки кнопок), `surface.ts` (`pictureSlot`: `Svg` з шириною в клітинках для ширшого за DRAW_WIDTH, альтернатива для терміналу й понад SVG_HOST_LIMIT), `cards.ts` (пам'ять карток CARD_MEMORY, `loadCard`, `fileCard`, стани `writing`/`shown`/`failed`/`interrupted`, `withView`), `card.tsx` (`cardBody`), `register.tsx` (`turn.step`, `turn.complete`, `ui.render` `ToolUse`, вид, заглушка решти дій); `validate` з `{ streaming }`; `show` — `drawing-too-large`, вид потоку в записі. Тести `tests/streams.test.ts` (4), `tests/card.test.tsx` (3, `$.ui.mount` на `vscode` і `terminal`), доповнено `tests/tools.test.ts`; 103 pass, `tsc` 0, `validate` пройдено. Рецензія: раунд 1 — FAIL (перетворювачі на відновленні картки, потік не скидався після кидка `show`), раунд 2 — WARNINGS, раунд 3 confirm — PASS. Verify наживо (2.1.332): VS Code — картка, виглядів Source/Data/Picture, відновлення з файлу; термінал (субагент, `.dev_flow/cache/live-test/vis-card/`) — потік, переривання, три `show` в одному ході, стиснута пара й експорт за `ref`, відновлення сесії. Дві знахідки Verify виправлено (раунд 4 confirm): після відновлення сесії із застосуваннями context-editor рядки `show` без `output` стояли на `Drawing…` — тепер лише файл запису (`fileCard`, §02_18); рання Escape до входу лишала порожній запис `interrupted` — тепер потік без `source` запису не лишає (§04_01).
- Відхилення: (1) у VS Code (2.1.332) рядка виклику до кінця входу немає, тож потоковий малюнок видно лише в терміналі (§02_06, §05_03 уточнено); у терміналі вхід інструмента приходить пізнім пакетом — картка росте 0,5–1,3 с; (2) рядки з роллю на `Box` з ключем, бо `Text`, `Svg` і `Code` ключа не беруть (§02_12); (3) рішення картки лишилися в `register.tsx` (STRUCT-02 — пункт беклогу «Рішення картки в `register.tsx`»).

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | structural-event: фазу перенесено дослівно з [visual.plan.md](./visual.plan.md) — поділ плану по фазах; ID не змінено |
