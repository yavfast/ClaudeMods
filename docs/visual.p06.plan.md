# Мод графічного показу — Implementation Plan: фаза 6 — Записи, тека сесії, інструменти show і export, перетворювачі

> **Code:** PL_VIS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_VIS](./visual.plan.md)

### Phase 6 — Записи, тека сесії, інструменти show і export, перетворювачі (`hooks/`) [DONE]  {#PL_VIS_P6}

**Depends on:** Phases 2, 4, 5
**Implements:** [SP_VIS_01_01](./visual.sp.md#SP_VIS_01_01), [SP_VIS_01_02](./visual.sp.md#SP_VIS_01_02), [SP_VIS_01_03](./visual.sp.md#SP_VIS_01_03), [SP_VIS_01_04](./visual.sp.md#SP_VIS_01_04), [SP_VIS_02_01](./visual.sp.md#SP_VIS_02_01), [SP_VIS_02_02](./visual.sp.md#SP_VIS_02_02) з [SP_VIS_DEC_10](./visual.decisions.sp.md#SP_VIS_DEC_10), [SP_VIS_02_09](./visual.draw.sp.md#SP_VIS_02_09), [SP_VIS_03_01](./visual.sp.md#SP_VIS_03_01), [SP_VIS_03_03](./visual.sp.md#SP_VIS_03_03), [SP_VIS_04_01](./visual.sp.md#SP_VIS_04_01) (переходи до `shown` і `failed`)
**Verify:** [SP_VIS_05_01](./visual.expectations.sp.md#SP_VIS_05_01) — рядки `show` і `export` (зокрема «За посиланням» байт у байт, «Поза коренем»); [SP_VIS_05_04](./visual.expectations.sp.md#SP_VIS_05_04) — «Опис рівно MAX_SOURCE_CHARS», «Опис більший», «Потік більший за межу», «Тека сесії пошкоджена»; [SP_VIS_05_02](./visual.expectations.sp.md#SP_VIS_05_02) — «Запис ніколи не містить малюнка»; плюс: текст результату точно за форматом §02_01 (порожні частини пункту пропущено, `… and <n> more`); без `mmdc` — `converter-missing` і джерело як код; власний час обробника `show` на найбільшому описі проби — менше 1 с без перетворювачів

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Модель даних | `hooks/model.ts` | VisRecord, ViewState, VisError, GalleryIndex; перевірка полів при читанні; `id8` |
| Тека сесії | `hooks/store.ts` | Шлях теки за `session_id`, створення з правами 700, читання з `.bad`, атомарний запис, витіснення галереї; порт `StoreIO` |
| Показ | `hooks/show.ts` | Логіка `Show` §02_01 над портами: перевірка входу, розбір, перевірка, малювання, запис, галерея, текст результату |
| Експорт | `hooks/export.ts` | Логіка `Export` §02_02: аргументи, нормалізація шляху в межах кореня, `.svg`, запис файлу |
| Перетворювачі | `hooks/converters.ts` | Наявність програм, запуск у `tmp/` з бюджетом, кеш `conv/<sha256>.svg`, коди `converter-*` |
| Метадані інструментів | `hooks/tools.ts` | Імена, описи (TOOL_TEXT із фази 2), JSON-схеми з порядком `title`, `source`, `alt` |
| Прив'язка | `hooks/register.tsx` | Хук `tool.call` для `show` з `.catch` (`visual: nothing drawn — internal: <kind>`), хук `tool.run` для `export` з `.catch` (`visual: nothing exported — internal: <kind>`) — після перевірки дозволів хоста ([SP_VIS_DEC_10](./visual.decisions.sp.md#SP_VIS_DEC_10)); порти до `$.fs`, `$.process.run`, `$.session.root()`, `$.session.id()` |
| Тести | `tests/tools.test.ts` | Показ і експорт над фейковими портами, межі, `.bad`, текст результату, бюджет перетворювачів |

Notes:
- Корінь проєкту береться однією функцією `projectRoot($)` (STRUCT-03); тека сесії — один раз на операцію (CONC-01).
- Вимір власного часу обробника — у тесті над фейковими портами й наживо в журналі налагодження; бюджет хоста 10 с (плагін-хуки 100).
- Результат (2026-11-27): `model.ts` (VisRecord, ViewState, GalleryIndex, `id8`, `withShown`, перевірка полів `asRecord`/`asGallery`), `store.ts` (порт `HostIO`, `sessionDir`/`openFolder` з пам'яттю підготовлених тек, `readJson` з `.bad`, атомарний `writeJson`, `Chains` — один ланцюг на файл, щоб паралельні `show` не губили галерею), `converters.ts` (`Programs` — наявність раз на екземпляр модуля, `diagramsOf`, `sha256Hex`, `convert`: кеш, запуск із залишком бюджету, файли запуску видаляються), `show.ts` (`checkShowInput`, `componentCount`, `drawPicture` — спільне малювання `show` і `export`, `show`), `export.ts` (`resolvePath`, `findShown`, `exportPicture`), `tools.ts` (TOOL_TEXT, EXPORT_TEXT, схеми), `register.tsx` — лише прив'язка: `tool.call` для `show`, `tool.run` для `export`, рядок журналу налагодження з часом обробника. Тести `tests/tools.test.ts` (7) над фейковим хостом; мутації (зайвий байт у файлі експорту, кеш перетворювача вимкнено, перевірка кореня вимкнена; після рецензії — бюджет на кожну діаграму окремо, галерея без ланцюга, незаписаний вхідний файл як збій виклику, запис покинутого виклику) тести ловлять. Рецензія, раунд 1 (WARNINGS, без `must`): збій запису вхідного файлу — `converter-failed`, а не `internal`; покинутий виклик (`next.signal`) нічого не пише; рядки журналу налагодження про неперейменований `.bad` і невидалені файли запуску (`HostIO.debug`); одна таблиця команд форматів; шлях експорту обрізається один раз; один обрізувач тексту `cutText` в `errors.ts`. 96 тестів, `tsc` 0, `validate` пройдено.
- Відхилення: (1) текст результату — окремий модуль `hooks/result.ts` (`problemLine`, `sections`, `refusalLine`, `fatalText`), спільний для обох інструментів; `ToolContext` живе в `show.ts`, `export.ts` його розширює коренем проєкту; порт зветься `HostIO` (не `StoreIO` з таблиці: ним користуються й перетворювачі), VisError лишився в `hooks/errors.ts` (фаза 2), у `model.ts` — лише записи й галерея; (2) опис без картинних компонентів (лише `Form`/`Choices`) експорт пише порожнім файлом, як дає Draw (§01_08) — пункт беклогу «Експорт опису без малюнка».
- Старт фази (2026-11-27): у `$.fs` немає `mkdir`, перейменування й видалення — тека з правами 700 (`umask 077 && mkdir -p`), `.bad` і атомарний запис (`mv -f`), видалення файлів запуску (`rm -f`) ідуть через `$.process.run`, як у мода context-editor; sha256 кешу — `crypto.subtle.digest` середовища модуля. Заглушку фази 1 (лінійки під `show` і на панелі, `$.ui.open`) фаза знімає: картку малює фаза 7, тож до неї під викликом — лише рядок хоста з результатом. TOOL_TEXT — 2 829 символів, у межі опису 4 096 (типи 2.1.331; плагін-хуки 14 називає застарілі 2 048).

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | structural-event: фазу перенесено дослівно з [visual.plan.md](./visual.plan.md) — поділ плану по фазах; ID не змінено |
