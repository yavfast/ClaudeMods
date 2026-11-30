# Implementation Plan: Представлення сесії  {#PL_SESS}

> **Code:** PL_SESS
> **Status:** in-progress
> **Created:** 2026-11-30
> **Updated:** 2026-11-30
>
> **Concept:** [C_SESS](./session_view.concept.md) (набір: [ядро](./session_view.core.concept.md), [сторінка й макет](./session_view.page.concept.md), [взаємодія](./session_view.interaction.concept.md))
> **Specification:** [SP_SESS](./session_view.sp.md) (парасолька й дочірні [ядро](./session_view.core.sp.md), [сторінка й макет](./session_view.page.sp.md), [взаємодія](./session_view.interaction.sp.md))
> **Depends on:** [PL_VIS](./visual.plan.md) — мод `visual`, фази 1–13 виконано
> **Used by:** —
>
> План реалізації частини «представлення сесії» мода `mods/visual`. Фази: стан та інструмент ведучого; вимір і нагадування; карта й фокус; оповідач; мова макета в нотації C_VIS; дані й малювання секцій; макет, знімок, довідка й смужка; сторінка з двома видами; пропозиції й запити зі сторінки; діалог вибору; живий прогін. Кожна фаза — у дочірньому файлі `session_view.p<NN>.plan.md`.

## Goal

Мета задачі `task_20261125_093011_session-view` (розробник): «альтернативне візуально-інформаційне представлення сесії Claude code з фокусом уваги на загальному прогресі виконання завдання». Воно має показувати:

- етапи зі статусами й загальним прогресом;
- поточні й виконані завдання головного агента й субагентів, дерево агентів;
- рівні взаємодії: лише інформація (презентація), вибір із пропонованих варіантів, повне управління;
- час, токени й виклики на завдання;
- режим презентації, зрозумілий аудиторії поза задачею.

«Агент (або окремий субагент) повинен свідомо керувати цим представленням та сприймати інтерактивні повідомлення як зовнішні, тобто з критичним їх сприйняттям». «Не потрібно виводити детально інформацію про проміжні думки агента, виклики кожного інструменту, достатньо лише нотатки про те, що реально відбувається або відбулося.»

**Цільовий стан:**

- мод `mods/visual` реалізує набір SP_SESS;
- частина ввімкнена за замовчуванням ([SP_SESS_DEC_01](./session_view.sp.md#SP_SESS_DEC_01)), починаючи з фази 8 ([DEC_01](#PL_SESS_DEC_01));
- живі сценарії L1–L10 ([SP_SESS_05_03](./session_view.sp.md#SP_SESS_05_03)) пройдено у VS Code і в терміналі;
- розробник оцінив читабельність режиму презентації (L9) і стартові пороги часу ([SP_SESS_01_05](./session_view.sp.md#SP_SESS_01_05)).

**Очікуваний результат:**

- код частини в `mods/visual/hooks/session/`;
- зміни нотації, малювання й сторінки SP_VIS ([SP_SESS_02_16](./session_view.page.sp.md#SP_SESS_02_16));
- тести `claude plugin test mods/visual` і перевірка сервера `page/smoke.py`;
- пункти навички хоста за знахідками живого прогону;
- відкриті TODO з тригерами.

## Technology Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Мова й середовище | TypeScript, function hooks хоста Claude Code ≥ 2.1.331, як PL_VIS; модулі ES, без Node і DOM | стандарт проєкту; факти хоста [SP_SESS_01_04](./session_view.sp.md#SP_SESS_01_04) — з 2.1.331–2.1.332 |
| Розкладка коду | чисті модулі в новій теці `hooks/session/` за портом `SessionIO` (`hooks/session/port.ts`). Малювальники компонентів класу `session` — `hooks/draw/session.ts`. Мова макета — у модулях `hooks/notation/`. `register.tsx` лише прив'язує | правило STRUCT-02; шари [`_framework.md`](./_framework.md#мод-visual). `session/` — новий шар над ядром: імпортує основу, нотацію, малювання й ядро, але жодного значення з `places/`. Нотація й малювання не імпортують значень із `session/`: перевірник шляхів, дані й підписи приходять параметрами (`ValidateOptions.paths`, `DrawCtx.view` = `{ data, labels }`). Місця (`places/`) звертаються до частини лише через члени порту `PlacesIO`, які прив'язує `register.tsx`. `SESSION_TOOL` бере `register.tsx` із `session/tool.ts`, а не ядро `hooks/tools.ts`. Записувач `PageSnapshot` переходить з `places/page.ts` у модуль ядра `hooks/snapshotfile.ts`, яким користуються обидва (фаза 7) |
| Порт `SessionIO` | файли теки сесії й `.session-view/`, процеси (`grep`, `git`, `realpath`), годинник і таймер, `$.model.complete` (окремий порт `NarratorPort` з фази 4: заглушки `SessionIO` тестів фаз 1–3 його не знають), `$.prompt.submit`, `$.agent.list()`, журнал налагодження, стан сервера сторінки й кількість підключень `clients()`. Лічильник підключень живе в пам'яті модуля з фази 2; до фази 8, що живить його рядками `CLIENTS`, він 0, тож нагадування й оповідач у живих сесіях мовчать. Таймери, оповідач і подання запитів ідуть через `$` хука `session.start` | `$` хука, що запланував дію, може згаснути раніше за неї ([пункт 121](../.dev_flow/skills/claude-code/plugin-hooks-ui.md#p121)); так само тримається цикл сервера в PL_VIS |
| Хуки частини | `session.start`, `turn.start`, `turn.complete` і `turn.step` — гілки частини в наявних хуках `register.tsx` без матчера. Нові хуки: `agent.spawn`, `agent.report`, `tool.call` без матчера (наявний має матчер `mcp__visual__show`; реєструється раніше за нього, бо хук `show` відповідає без `next`), `tool.call` на `AskUserQuestion` (фаза 10), `tool.call` на `mcp__visual__session_view` (відповідає сам, без `next`, раніше за перевірку дозволів, як `show`: інструмент пише лише в теку сесії мода; вимір і нагадування цей інструмент і так не беруть, тож порядок щодо хука без матчера йому байдужий), `ui.render` на `AbovePrompt` | модуль може зареєструвати подію без матчера лише раз; друга реєстрація — відмова валідатора чи завантаження, і впав би весь мод разом із `show` і `export` (`CLAUDE.md`, «Host behavior you must know») |
| Перемикач частини | `userConfig.sessionView` (boolean) у `.claude-plugin/plugin.json`; значення — з `register(on, options)`; default `false` у фазах 1–7, `true` з фази 8 | [DEC_01](#PL_SESS_DEC_01); тип хоста `PluginOptions` (2.1.331): значення полів `userConfig` маніфесту з типовими |
| Сховище | `sess/view.json`, `sess/measure.json`, `sess/requests.json`, `page/session.json` пишуться помічниками теки сесії `hooks/store.ts`, як `vis/`: права 700, атомарний запис, `.bad`, запис понад `FS_WRITE_MAX` через `sh`. Зміни — один послідовний ланцюг на сесію, запис — черга на файл | [SP_SESS_02_06](./session_view.core.sp.md#SP_SESS_02_06); правила CONC-01, CONC-02 |
| Оповідач | `$.model.complete` з моделлю `sonnet`; тайм-аут `NARRATOR_TIMEOUT_MS` через `AbortSignal` | [SP_SESS_02_04](./session_view.core.sp.md#SP_SESS_02_04) |
| Прив'язки карти | власний збіг глобів (`*`, `**`, `?`) у `hooks/session/map.ts`. `id:` — один `grep -rlE`, «без збігу» — один `git ls-files -co --exclude-standard`; обидва — `$.process.run` з аргументами списком і тайм-аутом, без оболонки | [SP_SESS_01_15](./session_view.page.sp.md#SP_SESS_01_15); правила PERF-02, PERF-03 |
| Ревізія об'єкта, ідентифікатор запиту | власна функція FNV-1a (31 біт) над канонічним JSON; 8 hex з `crypto.getRandomValues` | [SP_SESS_01_19](./session_view.interaction.sp.md#SP_SESS_01_19), [01_18](./session_view.interaction.sp.md#SP_SESS_01_18) |
| Документ сторінки | той самий `page/page.xhtml` з CSS і JS усередині; вид «Сесія» — окремі блоки `<style>` і `<script>` (CDATA) поряд із галереєю | [SP_VIS_02_15](./visual.places.sp.md#SP_VIS_02_15): `GET /` — увесь CSS і JS усередині, жодних зовнішніх ресурсів |
| Сервер сторінки | `page/server.py` (Python 3, стандартна бібліотека). Додано подію SSE `session` з `page/session.json` і рядки stdout `CLIENTS <n>` | [SP_SESS_02_16](./session_view.page.sp.md#SP_SESS_02_16); [PL_VIS_DEC_03](./visual.plan.md#PL_VIS_DEC_03) |
| Смужка | `ui.render` на `AbovePrompt` — рядок ≤ `STRIP_MAX` | [SP_SESS_01_16](./session_view.page.sp.md#SP_SESS_01_16), [02_15](./session_view.page.sp.md#SP_SESS_02_15) |
| Тести | `claude plugin test mods/visual`, кит `claude-code/testing`. Чисті модулі — прямими викликами з підробленим `SessionIO`. Реєстрація — зі значенням `sessionView` плагіна під тестом. Події хоста — `tests/fakehost.ts` і фікстури проб Q1–Q4 | тести не мають fs, мережі й процесів (типи 2.1.331) |
| Перевірка сторінки | сервер — `python3 -I mods/visual/page/smoke.py`. Документ (JS у браузері) — жива перевірка: агент сам знімає вікно VS Code (Simple Browser) і системного браузера | у тестах немає DOM |
| Живі проби | окремий процес `claude -p` stream-json зі знятими змінними `CLAUDE*`, частина ввімкнена значенням `userConfig` лише для проби; драйвери з `.dev_flow/cache/live-test/` | `CLAUDE.md` «Live testing». Спосіб увімкнути частину лише для проби, не чіпаючи щоденних сесій, перевіряє фаза 1 |
| Перевірка типів | `npx -p typescript@5.6.3 tsc` з тимчасовим tsconfig над типами хоста | як PL_VIS (`CLAUDE.md`, «Типи без глобального `tsc`») |

## Required Knowledge

| Kind | Ref | Applies to | Note |
|------|-----|-----------|------|
| rule | STRUCT-01 | усі фази коду | Одне місце для спільного: константи SP_SESS_01_05 — у `hooks/session/constants.ts`, підписи мовою сторінки — у `hooks/session/labels.ts`. Рядки операцій інструмента — одна таблиця для опису, схеми й перевірки ([SP_SESS_02_01](./session_view.core.sp.md#SP_SESS_02_01)) |
| rule | STRUCT-02 | Фази 1–4, 7–10 | Розгалуження над станом — у модулях `hooks/session/` з тестом; `register.tsx` лише прив'язує події до портів |
| rule | STRUCT-03 | Фази 3, 7 | Корінь проєкту (`.session-view/`, шляхи фокусу, `git ls-files`, `grep`) — лише `$.session.root()` через `projectRoot` у `register.tsx` |
| rule | CONC-01 | Фази 1–4, 7, 9, 10 | Тека сесії береться один раз на зміну стану; зміна сесії між `await` не пише в чужу теку ([SP_SESS_02_06](./session_view.core.sp.md#SP_SESS_02_06), «Читання») |
| rule | CONC-02 | Фази 1, 7, 9, 10 | Запис файлів стану й знімка — після останньої перевірки відмови; відмова лишає стан без змін |
| rule | ERR-01 | Фази 2–4, 7–9 | Збій оповідача, запису виміру, читання карти, `git` чи `grep`, сервера, подання запиту — один рядок журналу налагодження з міткою й помилкою, без тексту нотаток і запитів |
| rule | PERF-01 | Фази 1, 3, 9 | Обробку рядків ведучого, розбір прив'язок і пошук маркера `req:<id>` у тексті ходу робити проходом за індексом, а не регулярними виразами із сусідніми квантифікаторами |
| rule | PERF-02 | Фаза 3 | `MAP_FILES_MAX` рахує прочитані рядки переліку git, а не збіги |
| rule | PERF-03 | Фази 3, 6 | Збіг шляхів із прив'язками й показані об'єкти — через множини, а не перебір списків |
| rule | PROC-01 | усі фази | Час у файлах задачі — з годинника або git |
| skill (apply) | claude-code/plugin-hooks-api (пункти 96, 98, 100, 101, 103, 125, 126) | Фази 1, 2, 10 | Перезавантаження модуля посеред ходу, вхід у `turn.step`, бюджет `tool.call` і гонка з `AskUserQuestion`, події субагента з `agentId`, `usage` головного без субагентів, список агентів |
| skill (apply) | claude-code/plugin-hooks-messaging (пункти 127, 128) | Фаза 9 | Злиття запитів плагіна в один хід, розв'язання лише останнього промісу; власний `prompt.submit` не видно |
| skill (apply) | claude-code/plugin-hooks-ui (пункти 97, 99, 104, 116–122) | Фази 7, 8 | Сторінка в Simple Browser, тема VS Code у SVG, `$` довгої дії, `prompt.submit` з дії |
| skill (apply) | claude-code/plugin-hooks (загальні пастки) | усі фази коду | Літерал у матчері `tool.call`, `.catch` у хуках, що можуть відмовити, передавання `$`, межа `$.fs` 4 МіБ |
| skill (apply) | session-view/progress-view-evidence | Фази 2, 4, 11 | Заміри ведучого й оповідача зі спайку (ціна, якість нотаток), аналоги |
| skill (update) | claude-code/plugin-hooks-api, claude-code/plugin-hooks-ui | Фази 1, 7, 8, 11 | Читання `userConfig` мода з маркетплейсу-теки; `AbovePrompt` у VS Code і терміналі; нові пастки живого прогону |

## Progress

- [x] [Phase 1 — Каркас частини, стан та інструмент ведучого](./session_view.p01.plan.md#PL_SESS_P1)
- [x] [Phase 2 — Вимір і нагадування ведучому](./session_view.p02.plan.md#PL_SESS_P2)
- [x] [Phase 3 — Карта проєкту й завдання, фокус](./session_view.p03.plan.md#PL_SESS_P3)
- [x] [Phase 4 — Оповідач](./session_view.p04.plan.md#PL_SESS_P4)
- [x] [Phase 5 — Мова макета в нотації C_VIS](./session_view.p05.plan.md#PL_SESS_P5)
- [x] [Phase 6 — Дані й малювання секцій](./session_view.p06.plan.md#PL_SESS_P6)
- [x] [Phase 7 — Макет, знімок, довідка й смужка](./session_view.p07.plan.md#PL_SESS_P7)
- [x] [Phase 8 — Сторінка: сервер, два види, хром, скрипти](./session_view.p08.plan.md#PL_SESS_P8)
- [ ] [Phase 9 — Пропозиції, запити зі сторінки й рівень](./session_view.p09.plan.md#PL_SESS_P9)
- [ ] [Phase 10 — Діалог вибору на сторінці](./session_view.p10.plan.md#PL_SESS_P10)
- [ ] [Phase 11 — Живий прогін і стартові числа](./session_view.p11.plan.md#PL_SESS_P11)
- [backlog] Масштаб карти, експорт карти, режим на вкладку, зображення сторінки для агента, локальна мережа, аудит безпеки — [Backlog](#PL_SESS_BACKLOG)

## Phases

Кожна фаза — у дочірньому файлі `session_view.p<NN>.plan.md` (номер двома цифрами), як у наборах [PL_CTX](./context_editor.plan.md) і [PL_VIS](./visual.plan.md).

| Фаза | Залежить від | Файл | Status |
|------|--------------|------|--------|
| [Phase 1 — Каркас частини, стан та інструмент ведучого](./session_view.p01.plan.md#PL_SESS_P1) | PL_VIS | `session_view.p01.plan.md` | DONE |
| [Phase 2 — Вимір і нагадування ведучому](./session_view.p02.plan.md#PL_SESS_P2) | 1 | `session_view.p02.plan.md` | DONE |
| [Phase 3 — Карта проєкту й завдання, фокус](./session_view.p03.plan.md#PL_SESS_P3) | 2 | `session_view.p03.plan.md` | DONE |
| [Phase 4 — Оповідач](./session_view.p04.plan.md#PL_SESS_P4) | 2, 3 | `session_view.p04.plan.md` | DONE |
| [Phase 5 — Мова макета в нотації C_VIS](./session_view.p05.plan.md#PL_SESS_P5) | 1 | `session_view.p05.plan.md` | DONE |
| [Phase 6 — Дані й малювання секцій](./session_view.p06.plan.md#PL_SESS_P6) | 2, 3, 5 | `session_view.p06.plan.md` | DONE |
| [Phase 7 — Макет, знімок, довідка й смужка](./session_view.p07.plan.md#PL_SESS_P7) | 6 | `session_view.p07.plan.md` | DONE |
| [Phase 8 — Сторінка: сервер, два види, хром, скрипти](./session_view.p08.plan.md#PL_SESS_P8) | 7 | `session_view.p08.plan.md` | DONE |
| [Phase 9 — Пропозиції, запити зі сторінки й рівень](./session_view.p09.plan.md#PL_SESS_P9) | 8 | `session_view.p09.plan.md` | TODO |
| [Phase 10 — Діалог вибору на сторінці](./session_view.p10.plan.md#PL_SESS_P10) | 9 | `session_view.p10.plan.md` | TODO |
| [Phase 11 — Живий прогін і стартові числа](./session_view.p11.plan.md#PL_SESS_P11) | 1–10 | `session_view.p11.plan.md` | TODO |

**Порядок.** Фази 1–4 дають стан і вимір без сторінки. Фази 5–7 — макет і те, що на ньому малюється. Фаза 8 показує сесію людині й вмикає частину за замовчуванням. Фази 9–10 відкривають шлях від людини до агента. Фаза 5 залежить лише від типів фази 1, тож її можна зробити раніше за 2–4, якщо так зручніше.

**Крайові випадки** ([SP_SESS_05_04](./session_view.sp.md#SP_SESS_05_04)). Рядки C_SESS 3.9 перевіряють рядки функціональних таблиць 05_01, 05_05 і 05_06, що їх називають. Кожен такий рядок стоїть у Verify фази, яка реалізує його контракт.

## Backlog  {#PL_SESS_BACKLOG}

Відкладене специфікацією, кожне з тригером повернення:

- **Масштаб і прокрутка карти на сторінці** ([SP_SESS_02_14](./session_view.page.sp.md#SP_SESS_02_14), «Відкладене»). Повернути, коли: живий прогін показує карту, яку не прочитати в секції навіть з `scope: stage`.
- **Експорт карти як SVG** інструментом `export` з джерелом `session:<секція>` (зміна SP_VIS). Повернути, коли: розробник просить зберегти карту.
- **Режим на вкладку** ([SP_SESS_DEC_11](./session_view.page.sp.md#SP_SESS_DEC_11), варіант B). Повернути, коли: показ аудиторії й робота водночас ідуть на двох вкладках.
- **Зображення сторінки для агента в операції `layout`** ([SP_SESS_DEC_10](./session_view.page.sp.md#SP_SESS_DEC_10), варіант B). Повернути, коли: живий прогін показує ваду макета, якої текстовий план не видає.
- **Доступ із локальної мережі** — `TD_20261125_095218_session-view-lan` (тригер — у записі TODO, [todos](../.dev_flow/todos/_index.md)).
- **Аудит безпеки сторінки й скриптів секцій.** Скрипт може надіслати будь-яку подію сторінки, зокрема `sess.level` ([SP_SESS_02_13](./session_view.page.sp.md#SP_SESS_02_13), [02_23](./session_view.interaction.sp.md#SP_SESS_02_23)). Запис — `TD_20261125_140833_session-view-security` (тригер — у записі TODO).
- **Порожня стрічка нотаток поточного етапу.** `NoteFeed()` типового макета (`scope: current`) пише «нотаток ще немає», коли нотатки є в інших етапах (живий прогін фази 8). Повернути, коли: живий прогін L1–L10 фази 11 чи розробник назве напис оманливим.
- **Адреса сторінки в смужці терміналу.** Термінал показує посилання смужки як `текст (адреса)` ([plugin-hooks 131](../.dev_flow/skills/claude-code/plugin-hooks-ui.md#p131)): адреса з токеном займає ~55 символів понад `STRIP_MAX`. Можливий хід — посилання лише на поверхні, де воно клікається. Повернути, коли: смужка не вміщується в ширину терміналу в щоденній роботі або розробник просить (знахідка Verify фази 7).

## Design Decisions  {#PL_SESS_DEC}

### DEC_01 — Коли вмикати частину під час побудови  {#PL_SESS_DEC_01}

> **Status:** resolved
> **Date:** 2026-11-30

**Question:** мод `visual` з робочої теки завантажує кожна сесія на машині розробника. Чи вмикати частину за замовчуванням ([SP_SESS_DEC_01](./session_view.sp.md#SP_SESS_DEC_01)) уже з фази 1, коли сторінки ще немає?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Вимкнено до фази сторінки | `default: false` у фазах 1–7; тести й живі проби вмикають частину явно. Фаза 8, де сторінка вже показує сесію, ставить `true`, як у специфікації |
| B — Увімкнено одразу, як у специфікації | Кожна сесія з фази 1 платить за опис інструмента (≈3,5 тис. символів) і виклики ведучого, хоча людина ще нічого не бачить; ведення обкатується на справжній роботі з початку |
| C — Вимкнено до живого прогону | `default: false` до фази 11; найдешевше для щоденних сесій, але сторінку в роботі розробник побачить лише наприкінці |

**Decision:** A. Розробник: «Вимкнено до фази сторінки (Recommended)».
**Rationale:** до фази 8 ведення нічого не показує людині, а платить за нього кожна сесія.
**Rejected because:** B — ціна без видимого результату; C — сторінка в роботі лише наприкінці.

Це тимчасове відхилення коду від SP_SESS_DEC_01; специфікацію не змінено. `plugin.json` у фазах 1–7 має `default: false`, фаза 8 ставить `true` (зроблено 2026-11-30).

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Initial version: 11 фаз за набором SP_SESS, DEC_01 розробника (увімкнення частини під час побудови), беклог із тригерами специфікації |
| 2026-11-30 | Фаза 1 виконана; «Хуки частини»: `session_view` відповідає хук `tool.call` (раніше за перевірку дозволів, як `show`) |
| 2026-11-30 | Фаза 2 виконана: вимір і нагадування; порядок хуків одного модуля — за типами хоста й живим прогоном; SP_SESS_DEC_19 розробника — час ходу головного агента ділиться на межах етапу |
| 2026-11-30 | Фаза 3 виконана: карти, прив'язки, «без збігу», фокус шляхів і операцій `map`/`focus`, відбір об'єктів сторінки; `grep -roE` і `git ls-files -z` замість текстів специфікації (SP_SESS 01_15 виправлено) |
| 2026-11-30 | Фаза 4 виконана: оповідач (`hooks/session/narrator.ts`), окремий порт `NarratorPort` на `$` хука `session.start`; рішення агента — у SP_SESS 02_04 (рядок історії реалізації фази 4) |
| 2026-11-30 | Фаза 5 виконана: мова макета — режим `layout` нотації (шляхи, `_template`, словник макета), каталог ViewData і перевірник шляхів (`session/catalog.ts`), перевірка макета (`session/layout.ts`); `show` з частиною — `layout-only` і підказка про макет; поділ парасольки SP_VIS |
| 2026-11-30 | Фаза 6 виконана: ViewData і подання для малювальників (`session/viewdata.ts`), підписи мов (`labels.ts`), розгортання й малювання секції (`expand.ts`, `draw/session.ts`), лічба бюджету (`budget.ts`); рішення агента — у SP_SESS page 02_12 «Уточнення реалізації» (фаза 6) |
| 2026-11-30 | Фаза 7 виконана: чинний макет, операції `layout` і `help`, знімок `page/session.json` (`session/render.ts`, `session/snapshot.ts`, механіка запису в `hooks/snapshotfile.ts`), смужка `AbovePrompt`, альтернатива секцій; відхилення — у changelog [фази 7](./session_view.p07.plan.md) |
| 2026-11-30 | Фаза 8 виконана: сервер (`page/session.json` → подія `session`, рядки `CLIENTS`), вид «Сесія» з хромом, елементами керування, карткою об'єкта й скриптами (`page/page.xhtml`), події `sess.*` (`hooks/session/events.ts`) через члени `PlacesIO.onClients` і `PlacesIO.session`, `ObjectView.stages`; частина ввімкнена за замовчуванням; перевірки у VS Code перенесено у фазу 11 |
