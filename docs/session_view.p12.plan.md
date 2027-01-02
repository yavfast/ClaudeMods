# Представлення сесії — Implementation Plan: фаза 12 — Типовий макет «пульт завдання»

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-01
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 12 — Типовий макет «пульт завдання» [DONE]  {#PL_SESS_P12}

**Depends on:** [Phases 6–10](./session_view.plan.md#PL_SESS) (малювання секцій, знімок, сторінка, пропозиції, діалог)
**Implements:**
- [SP_SESS_01_10](./session_view.page.sp.md#SP_SESS_01_10): поля `width`, `narrowWidth` знімка й `narrow` секції ([SP_SESS_DEC_23](./session_view.page_decisions.sp.md#SP_SESS_DEC_23)).
- [01_11](./session_view.layout.sp.md#SP_SESS_01_11), [02_12](./session_view.page.sp.md#SP_SESS_02_12) «Уточнення (фаза 12)»: ширина сітки режиму, `SECTION_GAP`, кегль, малювання `TaskHeader`, `StageList`, `AgentTree`, `NowLine`.
- [01_13](./session_view.layout.sp.md#SP_SESS_01_13): `task.state`.
- [01_14](./session_view.layout.sp.md#SP_SESS_01_14): шапка завдання, компонент `StageList` і його граматика.
- [02_11](./session_view.layout.sp.md#SP_SESS_02_11): `DEFAULT_LAYOUT`.
- [02_16](./session_view.page.sp.md#SP_SESS_02_16) «Уточнення (фаза 12)»: хром, сітка з перенесенням, смуга уваги, `RequestBox`, презентація.
- [01_05](./session_view.sp.md#SP_SESS_01_05): `STAGE_LIST_MAX`, `CHAPTER_LABEL_MIN`, `PRESENTATION_WIDTH`, `SECTION_GAP`, `NARROW_SHARE`.

**Verify:**
- [SP_SESS_05_05](./session_view.page_checks.sp.md#SP_SESS_05_05): рядки «стан завдання», «шапка завдання», «список етапів», «список понад межу», «типовий макет за режимом» — unit; «сторінка „пульта“» — live.
- Чинні рядки 05_05, яких зміна торкається: «смуга понад межу» (`StageBand` не змінено), «збій секції», «бюджет карти, що росте» (карта тепер у `Column` секції `side`).
- Живий прогін драйвером `.dev_flow/cache/live-test/sess-p8/` (план ведучого, сторінка, безвіконний Chromium): знімки робочого режиму, відкритої пропозиції, презентації, темної теми й вікна 600 px — агент порівнює з макетом [`.dev_flow/proto/session-redesign/`](../.dev_flow/proto/session-redesign/mockup.html) і показує розробникові.
  - **Результат (2026-12-01).** Драйвер — `.dev_flow/cache/live-test/sess-p12/` (`live.py` + `cdp.mjs`, прогін `out/r1`; `preview.sh` — знімки зі зразкового стану без сесії): дев'ять кроків звіту `true` — сторінка завантажилась, «прийняти» в списку етапів дійшло до агента, повернутий етап з пунктами й нотатками, смуга уваги в обох режимах, вибір варіанта, смуга зникла після відповіді. Після прогону виправлено три розбіжності (проміжок після жирної назви етапу, нотатка з причиною повернення двічі, розтягнута секція в перенесеному рядку) — перевірено `preview.sh`.
- Висота сторінки на плані з п'яти етапів за ширини 1300 px — не більша за 700 px (було близько 1090 px). **Результат:** 513 px у живому прогоні (`shot-2-working.png`: 5 етапів, третій — друга спроба з пунктами й нотатками; карта — три об'єкти з короткими назвами), 564 px з відкритою пропозицією. З більшою картою права колонка вища за план: вісім об'єктів навколо одного дають близько 514 одиниць самої колонки — запис у беклозі плану.
- Тести, `tsc`, `claude plugin validate mods/visual`, `page/smoke.py` — зелені на кінцевому дереві. **Результат:** 171 тест з 171, `tsc` без помилок, `validate` і `smoke.py` пройшли.

Мета фази: типовий макет показує стан завдання одним екраном — компактніше й з більшою кількістю даних, ніж перший макет ([C_SESS_DEC_19](./session_view.page.concept.md#C_SESS_DEC_19), [C_SESS_DEC_20](./session_view.page.concept.md#C_SESS_DEC_20)).

What to do:
1. **Константи й ширина сітки** — `hooks/session/constants.ts`: `PRESENTATION_WIDTH`, `STAGE_LIST_MAX`, `CHAPTER_LABEL_MIN`, `SECTION_GAP = 8` (переїжджає з `hooks/session/expand.ts`, правило STRUCT-01); `sectionWidths(weights, width)` у `expand.ts`; `hooks/session/snapshot.ts` бере ширину за режимом, знімок несе `width` (`hooks/session/render.ts`).
2. **Дані й підписи** — `hooks/session/viewdata.ts`: `task.state`; `hooks/session/catalog.ts`: поле каталогу; `hooks/session/labels.ts` (en, uk): стани завдання, «етап k з N», «виконано k з N», підписи вартості, «План», назви колонок, «k з m», «ще N раніше», «прийнято», назва компонента `StageList`, слова хрому й `RequestBox`.
3. **Словник** — `hooks/notation/vocab.ts`: рядок `StageList`, опис `TaskHeader`.
4. **Малювання** — `hooks/draw/session.ts`: `drawTaskHeader` (три рядки шапки), новий `drawStageList` (рядки, розкритий етап, згортання через `bandBlocks` з `STAGE_LIST_MAX`), `drawAgentTree` (колонки), `drawNowLine`, кегль; `hooks/draw/alt.ts`: альтернатива `StageList` (усі пункти й нотатки) і шапки; `countsOf` у `snapshot.ts` для текстового плану.
5. **Типовий макет і довідка** — `hooks/session/layout.ts`: `DEFAULT_LAYOUT`; `hooks/session/help.ts`: рядки про ширину сітки, дію «прийняти» (`StageList` і `StageBand`), приклад макета.
6. **Сторінка** — `page/page.xhtml`: хром одним рядком (рівень — список вибору), проміжки 8 px, перенесення секцій рядка за базовою шириною, секція без заголовка, смуга уваги (схована, поки порожня; стиль `warn`), `RequestBox` в один рядок з трьома останніми запитами, шрифт елементів керування в презентації.
7. **Тести** — `tests/session.draw.test.ts` (шапка, список етапів, згортання, дерево агентів), `tests/session.snapshot.test.ts` (типовий макет за режимом, `width`), тест `viewdata` для `task.state` у чинному файлі; оновити очікування, що називають старий типовий макет.
8. **Живий прогін** за Verify; розбіжності з макетом — виправлення в цій фазі.
9. **Docs sync:** `CLAUDE.md` (розділ мода `visual`, якщо називає секції типового макета), [`_framework.md`](./_framework.md) — без змін шарів; статус фази й плану.

Порядок: 1–3 не залежать одне від одного; 4 — після 1–3; 5 — після 4; 6 — після 1 і 5; 7 іде разом з 1–5.

Risks:
- **Макети проєктів.** Словник лише росте ([SP_SESS_DEC_20](./session_view.page_decisions.sp.md#SP_SESS_DEC_20)), але шапка `TaskHeader`, `AgentTree`, `NowLine` і проміжок секцій змінюють вигляд і в макеті проєкту. У цьому репозиторії макета проєкту немає (`.session-view/` відсутня); для інших проєктів зміна — лише вигляд, без помилок перевірки.
- **Перенесення секцій** у Simple Browser VS Code не перевірено (беклог «Живий прогін у VS Code»); у терміналі з Chromium — у Verify.
- **Відкат** — `git revert` коміту фази: стан сесії й файли проєктів зміна не чіпає, знімок перебудовується на наступному оновленні.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-01 | Створено: фаза 12 плану PL_SESS — новий типовий макет за рішеннями розробника C_SESS_DEC_19, C_SESS_DEC_20 |
| 2026-12-01 | Фазу виконано. Понад план: вузький малюнок широкої секції ([SP_SESS_DEC_23](./session_view.page_decisions.sp.md#SP_SESS_DEC_23)), нотатки до плану під рядками списку, діти `Row` і `Column` у текстовому плані `layout`, межа розтягування малюнка масштабом сторінки |
| 2026-12-01 | Рецензія (раунд 1, без блокуючих): карта в `Column` стискається сама, нотатки до плану без етапів, список рівня скидає невдалий вибір, довідка й покажчики приведено до нового макета; тести на шапку в презентації, ширину плану, альтернативу `NoteFeed` |
