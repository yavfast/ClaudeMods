# Представлення сесії — Implementation Plan: фаза 25 — Підсумок ресурсів у чаті

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-25
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 25 — Підсумок ресурсів у чаті на кінці етапу й завдання [DONE]  {#PL_SESS_P25}

**Depends on:** [Phase 2](./session_view.p02.plan.md#PL_SESS_P2) (вимір), [Phase 3](./session_view.p03.plan.md#PL_SESS_P3) (таблиця шляхів фокуса), [Phase 20](./session_view.p20.plan.md#PL_SESS_P20) (розмітка запиту-команди), [Phase 23](./session_view.p23.plan.md#PL_SESS_P23) (робота перед позначкою, спільний час); [PL_VIS](./visual.plan.md) — картка виклику й рідна таблиця.
**Implements:**
- Концепт: [C_SESS_DEC_39](./session_view.core.concept.md#C_SESS_DEC_39), [3.2](./session_view.core.concept.md#C_SESS_03_02) «Файли», «Навички», «Підсумок ресурсів».
- Підсумок ресурсів: [SP_SESS_01_20](./session_view.summary.sp.md#SP_SESS_01_20), [01_21](./session_view.summary.sp.md#SP_SESS_01_21), [02_36](./session_view.summary.sp.md#SP_SESS_02_36), [02_37](./session_view.summary.sp.md#SP_SESS_02_37), [02_38](./session_view.summary.sp.md#SP_SESS_02_38), [DEC_57](./session_view.summary.sp.md#SP_SESS_DEC_57)–[DEC_59](./session_view.summary.sp.md#SP_SESS_DEC_59).

**Verify:**
- [SP_SESS_05_07](./session_view.summary.sp.md#SP_SESS_05_07), усі рядки 02_36, 02_37, 02_38 — unit (`tests/session.use.test.ts`, `tests/session.summary.test.ts`).
- Регресія: `session.measure`, `session.stagetime`, `session.tool`, `session.state`, `session.narrator` і тести карток `show` зелені; стан без нових полів читається.
- `tsc`, `claude plugin validate mods/visual`, `sh mods/visual/tests/skill-check.sh` — зелені на кінцевому дереві.
- L18 ([SP_SESS_05_03](./session_view.sp.md#SP_SESS_05_03)) — термінал під `screen` (знімок панелі з карткою) і VS Code (знімок вікна); stream-json — запис `view.ends`, поля використання в `measure.json`, відповідь інструмента без чисел. Результат — за хостами (правило DOC-02).

What to do:

1. **Типи й константи** — `hooks/session/types.ts`: `FileUse`, `MainUse`, `StageEnd`; необов'язкові `AttemptMetric.main`, `AgentNode.files`, `AgentNode.skills`, `MeasureState.turn.use`, `ViewState.ends`. `hooks/session/constants.ts`: константи 01_21.
2. **Вимір використання** — новий чистий модуль `hooks/session/use.ts`: `fileKey` (нормалізація шляху й FNV-1a), додавання назви інструмента, файлу й навички з межами, `mainTarget` (UseTarget головного агента), `onUse` (крок реакції `tool.call` після `onTool`), `onCommandSkill` (назва з розмітки `turn.start`), `mergeUse`. Рід файлового інструмента й поле шляху — з таблиці `PATH_FIELDS` модуля `focus.ts` (один дім, правило STRUCT-01).
3. **Наявний вимір** — `measure.ts`: частка ходу на межі ведучого починає `turn.use` з порожнього, на межі оповідача лишає; `stagetime.ts` (`claimSegment`): злиття `turn.use` в `main` спроби. `narrator.ts` (`turnCommand`; `turnRequest` — обгортка): розбір запиту-команди повертає й назву команди — навичку ходу ([DEC_60](./session_view.summary.sp.md#SP_SESS_DEC_60): без фільтра за джерелом зі списку хоста).
4. **Запис кінця етапу** — новий чистий модуль `hooks/session/summary.ts`: `pruneEnds` (скасована позначка), `recordEnd`; виклик у `change()` модуля `tool.ts` для операцій головного агента; після зміни із записом — `io.redraw()`.
5. **Стан** — `state.ts`: читання нових необов'язкових полів (файл без них — як раніше), пам'ять `summaryTexts`.
6. **Дані й текст картки** — `summary.ts`: `summaryOf` (рядки агентів, «разом», спільний час, усі спроби, підсумок завдання) над тими самими функціями, що й дані сторінки (`newTokens`, `sharedAttempts`, `duration`); `summaryText` — Markdown з екрануванням і межами; підписи обома мовами — `labels.ts` (`summary`).
7. **Картка** — `hooks/session/summarybody.tsx`: рамка з одним `Markdown`; `register.tsx`: гілка хука `ui.render` `ToolUse` для `SUMMARY_TOOL` (пошук запису в пам'яті, без читання файлів; збій — рядок хоста й рядок журналу), перемалювання на кінці ходу головного агента й на кінцевому статусі субагента, поки є записи (умова — у `summary.ts`, правило STRUCT-02).
8. **Тести** — два нові файли: постійні тести лише з підставою (рядки `keep` таблиці 05_07 і складна логіка — нормалізація шляху, запис кінця, текст картки); решту рядків 05_07 перевірено тимчасовими тестами. Заглушки стану — з наявних помічників тестів `session.*`.
9. **Документи** — `CLAUDE.md` (абзац мода `visual`), `docs/_framework.md` (нові модулі в таблиці шарів), `docs/_index.md`; карта проєкту змін не потребує: прив'язка `hooks/session/**` охоплює модулі.
10. **Живий прогін L18** — драйвер у `.dev_flow/cache/live-test/sess-p25/` (git його не веде): термінал під `tmux` (вікно 150 × 120; `screen` без дисплея тримає 80 × 24), sonnet; VS Code — після `/reload-plugins` у вікні розробника, знімком. Потоковий режим (stream-json) карток не малює — поверхні там немає, тож окремого прогону не було.
    - **Result (термінал, хост 2.1.358, 2026-12-25):** під викликом, що завершив перший етап, — картка з рядком головного агента (4 виклики: Read 2, Agent 1, Edit 1; файли 2 / 1) і навичкою команди `l18`; під викликом, що завершив план, — етап із рядками головного агента й субагента (без позначки «працює»: він скінчив раніше) і таблиця завдання (7 викликів, файли 3 / 1, 1 субагент); картка стоїть між рядком виклику і його відповіддю; у відповіді інструмента чисел немає. Субагент, запущений перед межею першого етапу, стоїть у другому: його переніс наявний механізм вікна запуску ([C_SESS_DEC_36](./session_view.core.concept.md#C_SESS_DEC_36)).
    - **Result (VS Code, розширення 2.1.358, 2026-12-25):** після `/reload-plugins` у сесії розробника під викликом `session_view`, що завершив останній етап плану, стоїть картка в рамці мода («From the visual plugin»): таблиця етапу з рядками головного агента й «разом», заголовок завдання «— plan finished», таблиця з восьми етапів (час, токени, виклики, файли, субагенти) з рядком «total» і рядок інструментів; таблиці — рідні таблиці Markdown хоста. Сесію почато до цієї зміни, тож файли й назви інструментів головного агента за етапи до перезавантаження порожні («0 / 0»): попередній модуль їх не лічив; час, токени й кількість викликів — як на сторінці.

## Design Decisions

Хто й де показує підсумок — рішення розробника ([C_SESS_DEC_39](./session_view.core.concept.md#C_SESS_DEC_39)); де живе використання, як картка знає етап і звідки навичка команди — рішення агента ([DEC_57](./session_view.summary.sp.md#SP_SESS_DEC_57)–[DEC_60](./session_view.summary.sp.md#SP_SESS_DEC_60); DEC_60 замінив DEC_59 після проби списку команд). Технологічних розвилок фаза не має: мова, порти й тести — як у решти плану.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-25 | Фазу додано, задача `task_20261225_083733_stage-resources` |
