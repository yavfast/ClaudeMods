# Implementation Plan: Мод графічного показу  {#PL_VIS}

> **Code:** PL_VIS
> **Status:** in-progress
> **Created:** 2026-11-25
> **Updated:** 2026-11-26
>
> **Concept:** [C_VIS](./visual.concept.md)
> **Specification:** [SP_VIS](./visual.sp.md) (парасолька й дочірні [notation](./visual.notation.sp.md), [draw](./visual.draw.sp.md), [places](./visual.places.sp.md))
> **Depends on:** none
> **Used by:** —
>
> План реалізації нового мода `mods/visual`. Десять фаз: каркас і перевірка хоста; нотація з розбором і перевіркою; потоковий розбір; малювання блоків, даних і графіків; розкладка діаграм; записи, тека сесії, інструменти `show` і `export`, перетворювачі; картка під викликом і показ під час запису; панель-галерея, дії й форми; сторінка з локального сервера; живий прогін, оцінка якості розкладки розробником. Мод context-editor план не змінює.

## Goal

Мета задачі `task_20261124_163414_visual-concept`: агент показує графіку в чаті Claude Code, а не лише текст. Агент описує схему, послідовність, дерево, графік, таблицю чи форму компактною нотацією зі словника компонентів, а мод сам розкладає й малює її. Малюнок з'являється в картці під викликом інструмента, у галереї на панелі мода й на інтерактивній сторінці з локального сервера. Форми й кнопки вибору повертають значення агентові новим запитом.

Цільовий стан: мод `mods/visual` реалізує набір SP_VIS, працює у VS Code (розширення ≥ 2.1.331) з репозиторію на машині розробника, проходить живі сценарії §05_03. Розробник схвалює п'ять малюнків розкладки поруч зі зразками SVG моделей ([SP_VIS_05_05](./visual.sp.md#SP_VIS_05_05)).

Очікуваний результат: мод у робочій теці, тести `claude plugin test mods/visual`, пункти навички хоста за знахідками, відкриті TODO з тригерами (термінал — `TD_20261124_165923_visual-terminal`).

## Technology Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Мова й середовище | TypeScript, function hooks хоста Claude Code 2.1.331; модулі ES, без Node і DOM; JSX — глобальні `h` і `Fragment` хоста | стандарт проєкту (`CLAUDE.md`); типи хоста: модуль імпортує файли плагіна `.ts`, `.tsx`, `.js`, `.mjs` |
| Розкладка коду | шаблон портів: чисті модулі в `hooks/notation/`, `hooks/draw/`, `hooks/places/` і `hooks/*.ts`; `hooks/register.tsx` лише прив'язує порти до `$` | правило STRUCT-02; валідатор дозволяє передавати `$` лише функціям верхнього рівня того самого файлу |
| Розкладка графів | власна реалізація контракту §02_08 у `hooks/draw/flow.ts`: шари за найдовшим шляхом, 4 проходи барицентра, ламані маршрути, обхідні доріжки для зворотних ребер | [DEC_01](#PL_VIS_DEC_01) |
| Як мод підключено на машині | запис `visual` у `.claude-plugin/marketplace.json` (джерело `./mods/visual`) і `claude plugin install visual@claudemods --scope user` (запис `enabledPlugins` у `~/.claude/settings.json`); керовані налаштування й context-editor не змінюються | [DEC_02](#PL_VIS_DEC_02); маркетплейс-тека читається на місці, `/reload-plugins` бере зміни без перевстановлення (reference plugin-authoring 2.1.331) |
| Сервер сторінки | Python 3, лише стандартна бібліотека (`http.server.ThreadingHTTPServer`), файл `mods/visual/page/server.py`; запуск `$.process.spawn(['python3', '-u', …])` у фоновому циклі читання | [DEC_03](#PL_VIS_DEC_03); перевірено пробою `webview-probe` (плагін-хуки 99) |
| Документ сторінки | один файл `mods/visual/page/page.xhtml` з CSS і JS усередині; сервер віддає його як є, дані — потоком SSE зі знімка | §02_15: без зовнішніх ресурсів і без збирання |
| Сховище | JSON-файли теки сесії через `$.fs.read`/`$.fs.write`; тека з правами 700 і атомарний запис (сусідній файл + `mv`) — через `$.process.run(['sh', '-c', …])`, як у context-editor; `.bad` для пошкодженого файлу | `$.fs` має лише read, write, list, exists, stat; §01_04 |
| Хеш і токен | `crypto.subtle.digest('SHA-256', …)` для ключа кешу перетворювачів; `crypto.getRandomValues` для токена сторінки | веб-API середовища модуля (типи 2.1.331) |
| Перетворювачі | наявність — один запуск `sh -c 'command -v …'` на екземпляр модуля; запуск — `$.process.run(argv, { cwd: tmp, timeoutMs: залишок бюджету })`, усі `Diagram` виклику — `Promise.all` | §02_09, [SP_VIS_DEC_05](./visual.sp.md#SP_VIS_DEC_05) |
| Потоковий показ | хук `turn.step` як генератор, що пропускає потік (`yield` кожного шматка, `return await` результату), лише без `agentId`; перемальовування — `$.ui.invalidate('ui.render')` з таймером не частіше REDRAW_MIN_MS | плагін-хуки 98; §02_06 |
| Тести | `claude plugin test mods/visual`, кит `claude-code/testing`; чисті модулі — прямими викликами, картка й панель — `$.ui.mount` на поверхнях `vscode` і `terminal` | тести не мають fs, мережі й процесів (типи 2.1.331) |
| Фікстури | TS-модуль `tests/fixtures/openui.ts`, згенерований скриптом `tests/fixtures/make_fixtures.py` з `ext_repos/openui/spec/fixtures/1.0/` (MIT, ліцензія в заголовку модуля) і п'яти описів проби в `tests/fixtures/probe.ts` | [DEC_04](#PL_VIS_DEC_04); §05_05 |
| Перевірка типів | `npx -p typescript@5.6.3 tsc` з тимчасовим tsconfig, що називає типи хоста з `/tmp/claude-<uid>/bundled-skills/<версія>/plugin-authoring/types/claude-code.d.ts` | мод із маркетплейсу-теки хост читає без теки `.claude-plugin/types/` (`CLAUDE.md`, «Типи без глобального `tsc`») |
| Перегляд малюнків поза хостом | `rsvg-convert` (SVG → PNG) і `magick` (пари поруч) у скрипті кешу `.dev_flow/cache/live-test/vis-layout/` | обидві програми встановлені; кеш поза git |

## Required Knowledge

| Kind | Ref | Applies to | Note |
|------|-----|-----------|------|
| rule | STRUCT-01 | Фази 2–9 | Одне місце для спільних літералів: тексти UI_*, константи §01_11, ключі елементів |
| rule | STRUCT-02 | Фази 1, 6–9 | Розгалуження над станом — у модулі портів із тестом, не в `register.tsx` |
| rule | STRUCT-03 | Фази 6, 8 | Корінь проєкту для `export` і `save` — лише `$.session.root()` через одну функцію, ніколи `$.session.cwd()` |
| rule | CONC-01 | Фази 6–9 | Тека сесії береться один раз на операцію; зміна сесії між await не пише в чужу теку (§02_18) |
| rule | CONC-02 | Фази 6, 8, 9 | Запис файлу й перемальовування — після останньої перевірки скасування |
| rule | ERR-01 | Фази 6–9 | Кожен проковтнутий збій фонової роботи (перетворювач, сервер, дія, запис файлу) — один рядок журналу налагодження з міткою й помилкою, без вмісту |
| rule | PROC-01 | усі фази | Час у файлах задачі — з годинника або git |
| skill (apply) | claude-code/plugin-hooks-ui (пункти 93–95, 97, 99, 104–107) | Фази 1, 7–9 | Що малює VS Code, однаковий набір елементів, події панелі, сторінка через Simple Browser, `prompt.submit` з кнопки |
| skill (apply) | claude-code/plugin-hooks-api (пункти 96, 98, 100) | Фази 1, 3, 6, 7 | Гаряче перезавантаження, шматки входу інструмента в `turn.step`, бюджет хука `tool.call` 10 с |
| skill (apply) | claude-code/plugin-hooks (загальні пастки) | усі фази коду | Літерал у матчері `tool.call`, `.catch` у хуках, що можуть відмовити, передавання `$` |
| skill (update) | claude-code/plugin-hooks-ui | Фаза 1 | Як VS Code масштабує `Svg`, ширший за картку й панель (§02_11, відкрите питання специфікації) |
| skill (update) | claude-code/plugin-hooks-commands | Фаза 1 | Мод з маркетплейсу-теки ввімкнено на рівні користувача поруч із керованим context-editor — якщо поведінка відрізняється від reference |

## Progress

- [x] [Phase 1 — Каркас мода й перевірка хоста](#PL_VIS_P1)
- [x] [Phase 2 — Нотація: лексика, розбір, перевірка, TOOL_TEXT](#PL_VIS_P2)
- [x] [Phase 3 — Потоковий розбір і часткове читання входу](#PL_VIS_P3)
- [x] [Phase 4 — Малювання: каркас SVG, блоки, дані, графіки, готові формати, текстова альтернатива](#PL_VIS_P4)
- [ ] [Phase 5 — Розкладка діаграм: потік, послідовність, дерево](#PL_VIS_P5)
- [ ] [Phase 6 — Записи, тека сесії, інструменти show і export, перетворювачі](#PL_VIS_P6)
- [ ] [Phase 7 — Картка під викликом і показ під час запису](#PL_VIS_P7)
- [ ] [Phase 8 — Панель-галерея, дії, форми, команда](#PL_VIS_P8)
- [ ] [Phase 9 — Сторінка з локального сервера](#PL_VIS_P9)
- [ ] [Phase 10 — Живий прогін і планка якості розкладки](#PL_VIS_P10)
- [backlog] Малюнок у терміналі; вендорна бібліотека розкладки; темна палітра; іменовані джерела даних; мозаїка складених показів — [Backlog](#PL_VIS_BACKLOG)

## Phases

### Phase 1 — Каркас мода й перевірка хоста (`mods/visual/`) [DONE]  {#PL_VIS_P1}

**Depends on:** none
**Implements:** [SP_VIS_01_11](./visual.sp.md#SP_VIS_01_11) (модуль констант), [SP_VIS_02_11](./visual.draw.sp.md#SP_VIS_02_11) (живе питання про масштаб `Svg` у VS Code)
**Verify:** `claude plugin validate mods/visual` без рядків `error TS`; перевірка типів без помилок; після `/reload-plugins` мод видно в сесії VS Code; заглушка `show` малює під викликом картку з двома тестовими SVG шириною 720 і 1400 одиниць, на панелі — ті самі; як хост їх масштабує, записано пунктом навички `plugin-hooks-ui` з версією розширення

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Маніфест | `mods/visual/.claude-plugin/plugin.json` | Ім'я `visual`, версія `0.1.0`, опис |
| Список модулів | `mods/visual/hooks/hooks.json` | `{ "modules": ["./register.tsx"] }` |
| Константи | `mods/visual/hooks/constants.ts` | Усі константи §01_11 і VOCAB_VERSION; одне місце (STRUCT-01) |
| Прив'язка | `mods/visual/hooks/register.tsx` | Тимчасово: інструмент `show` з тестовими SVG, рендер `ToolUse` і `Pane`; фази 6–9 замінюють заглушки |
| Налаштування TS | `mods/visual/tsconfig.json` | Як у context-editor |
| Маркетплейс | `.claude-plugin/marketplace.json` | Запис `visual` з джерелом `./mods/visual` |
| Ввімкнення | за [DEC_02](#PL_VIS_DEC_02) | `visual@claudemods` увімкнено; context-editor не змінюється |

Notes:
- Заглушка інструмента — не частина контракту: її вхід і текст результату не мусять збігатися з §02_01; фаза 6 її замінює.
- Масштаб: якщо VS Code вписує широкий `Svg` у ширину картки сам, правило «Вміщення» §02_07 лишається для експорту й сторінки; якщо обрізає або прокручує — масштаб у моді обов'язковий для всіх місць. Знахідка йде в навичку, а якщо вона змінює контракт — спершу в §02_11 специфікації.
- Результат (2026-11-25, розширення 2.1.332): VS Code вписує `Svg` сам, без обрізання, але без нижньої межі масштабу; з `width` — не ширше за `width`, без — на всю ширину місця (plugin-hooks 105). «Вміщення» §02_07 лишається для всіх місць: один SVG на картку, панель і експорт (§05_02), сталий `width` тримає розмір тексту; контракт §02_11 не змінився, абзац уточнено. Заглушка малює чотири лінійки замість двох тестових SVG — 720 і 1400 одиниць, кожна з пропом `width` і без, бо поведінка без пропа відрізнялась від типів.

### Phase 2 — Нотація: лексика, розбір, перевірка, TOOL_TEXT (`hooks/notation/`) [DONE]  {#PL_VIS_P2}

**Depends on:** Phase 1
**Implements:** [SP_VIS_01_05](./visual.notation.sp.md#SP_VIS_01_05), [SP_VIS_01_06](./visual.notation.sp.md#SP_VIS_01_06), [SP_VIS_01_07](./visual.notation.sp.md#SP_VIS_01_07), [SP_VIS_02_03](./visual.notation.sp.md#SP_VIS_02_03), [SP_VIS_02_04](./visual.notation.sp.md#SP_VIS_02_04), [SP_VIS_02_05](./visual.notation.sp.md#SP_VIS_02_05), [SP_VIS_02_06](./visual.notation.sp.md#SP_VIS_02_06) (TOOL_TEXT), [SP_VIS_03_04](./visual.sp.md#SP_VIS_03_04)
**Verify:** [SP_VIS_05_01](./visual.sp.md#SP_VIS_05_01) — рядки «Розбір» і «Перевірка» (фікстури OpenUI підмножини та власні випадки); [SP_VIS_05_04](./visual.sp.md#SP_VIS_05_04) — «Ребро до невідомого вузла»; плюс: TOOL_TEXT однаковий байт у байт між двома побудовами й починається з тексту §02_06; тест сигнатур v1 фіксує порядок і імена аргументів (захист §03_04)

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Лексика | `hooks/notation/lex.ts` | Огородження, коментарі, лексеми §02_03 |
| Розбір | `hooks/notation/parse.ts` | Program з Statement і Expr; `unsupported`, повтор імені, межа інструкцій |
| Модель словника | `hooks/notation/vocab.ts` | ComponentSpec, ArgSpec, TypeSpec (розбір рядка типу), словник v1 таблицею §01_07 |
| Перевірка | `hooks/notation/validate.ts` | Корінь, посилання з підняттям, цикли, сироти, відповідність аргументів, скорочення, неявні вузли, межі; Tree і VisError з `hint` |
| Опис інструмента | `hooks/notation/tooltext.ts` | TOOL_TEXT і опис `export` зі словника |
| Фікстури | `tests/fixtures/make_fixtures.py` → `tests/fixtures/openui.ts`; `tests/fixtures/probe.ts` | Див. відбір нижче |
| Тести | `tests/notation.test.ts` | Фікстури, власні випадки помилок, TOOL_TEXT, сигнатури |

Відбір фікстур OpenUI 1.0 (кандидати за автоматичною перевіркою синтаксису поза підмножиною, 2026-11-25; генератор підтверджує кожен і пише причину відкидання в заголовок модуля):
- `grammar/`: `003-fence-multiple-joined`, `004-comment-strip`, `005-lex-escapes`, `010-roundtrip-tree`; відкинуто `006` (віднімання), `008` (оператори, об'єкти), `009` (доступ до полів).
- `streaming/`: `005-fence-arrives-late`, `006-truncated-string-escape`; відкинуто `001` (`Query`, `@`, об'єкти), `003` (умова, `$`).
- `errors/`: `001`, `003`, `005`, `006`, `007`, `008`, `009`, `012`; відкинуто `002` (`@`-функція), `010` (`Query`, об'єкти), `013` (об'єкти), `014` (`@`-функція).
- `entry/`: `001`–`004`; відкинуто `005`, `006` (змінні стану, умова), `007` (результат залежить від кореневого компонента бібліотеки, а запасний корінь мода свідомо інший — SP_VIS §02_05).
- Тестовий словник — компоненти з `library.json` з тими самими позиційними сигнатурами, без `$binding` і дій; порівняння — за [SP_VIS_05_05](./visual.sp.md#SP_VIS_05_05): `root` (дерево `{type, props}`), `errors` як мультимножина `{code, statementId}` усіх помилок і попереджень мода, крім `unresolved-reference` і `orphan`, які порівнюються з множинами `unresolved` і `orphans`; `message` і `hint` не порівнюються.
- Ліцензія: MIT, текст ліцензії OpenUI — у заголовку згенерованого модуля; джерело й коміт клону (`bb01b38`) — там само.

Notes:
- Результат (2026-11-26): модулі `hooks/notation/` (`lex.ts`, `parse.ts`, `vocab.ts`, `validate.ts`, `tooltext.ts`), генератор `tests/fixtures/make_fixtures.py` → `openui.ts` (18 випадків — рівно відбір вище; тестовий словник — 8 компонентів `library.json`, без `Button`, `Input`, `Col`, `Table`: їхні типи поза підмножиною), `tests/fixtures/probe.ts`, `tests/notation.test.ts` (43 тести). Рецензія, раунд 1: розбір зациклювався на `}` без своєї `{` усередині виклику чи списку (блокер); виправлено разом із повідомленням кожного вилучення окремо, повним кроком 1 підготовки за OpenUI §1.2 (перенесено `stripFences` з OpenUI lang-core, MIT) і типовими значеннями обов'язкових аргументів у частинах зі скорочення; тест-фазер на 5000 випадкових описів ловить старе зациклення вже на 2000. Рецензія, раунд 2: регулярний вираз рядка огородження, перенесений з еталона, повертався без кінця на CR, U+2028 чи U+2029 після довгого ряду пробілів (вада еталона) — тепер рядок вирішується за один прохід з тим самим результатом (тест рівності з регулярним виразом на коротких рядках); `unknown-component` спільної інструкції — один раз. Раунд 3 — WARNINGS (лише `prefer`: `fenceLine` відкидає й `\n`), раунд 4 confirm — PASS. Рішення розробника перед кодом: член групи поза вузлами — неявний вузол, повтор учасника — `duplicate-node` (§02_05).
- Відхилення: (1) VisError — у `hooks/errors.ts`, а не в `validate.ts`: його будують розбір і перевірка, далі — малювання й інструменти, а тип у `validate.ts` дав би цикл імпорту `parse` ↔ `validate`; `RESERVED_CALLS` — у `vocab.ts` з тієї ж причини; (2) Validate повертає, крім дерева й помилок, `entry`, `unresolved` і `orphans` — для порівняння з фікстурами й для сторінки; (3) `ArgSpec.default` — літерал (`string | number | bool`), вужче за `Value`: словник v1 інших типових не має; (4) `probe.ts` скопійовано одноразово з кешу проби, генератор його не пише: кеш поза git.
- Межі дерева (2026-11-26, після коміту фази; пункт беклогу W3 з рецензії фази 2, рішення розробника — «Додай ліміти, які ти рекомендуєш»): MAX_EXPANDED_VALUES = 60 000 прочитаних перевіркою виразів (посилання теж) і MAX_NESTING = 64 рівні вкладеності (SP_VIS §01_11, §02_04–02_05). Вимір до змін: ланцюг подвоєних посилань ріс експоненційно (16 рівнів — 0,58 с, 20 — 11,9 с), а 5 000 вкладених дужок (≈ 10 000 символів, у межах MAX_SOURCE_CHARS) валили розбір переповненням стека. Рецензія, раунд 1: перша версія рахувала лише вирази, поставлені в дерево, тож посилання й відкинуте глибиною лишалися поза межею, а підказку невідомого компонента перевірка будувала при кожному розкритті — 8–11 тис. символів перевірялися 11–12 с, 776 символів — 32 с; тепер рахується кожне прочитане, підказка — раз на виклик. Раунд 2: перевірка учасників `Sequence` і членів групи `Flow` шукала в списку на кожен елемент, тож копія через посилання коштувала квадрат свого списку (10 000 учасників — 2,7 с) — тепер множина поруч зі списком; ланцюг посилань самого кореня теж рахується. Після: усі ці входи й ланцюг подвоєних посилань — 50–200 мс з одним `limit-exceeded` на межу, 5 000 дужок — 34 мс і одне попередження розбору. Межа значень — 60 000, а не запропоновані раніше 30 000: щільний опис без повторних посилань дає до ≈ 40 000 прочитаних виразів, а до 60 000 такий опис не доходить ніколи (кожен вираз починається з окремого символу). Пам'ятати результат інструкції раз на прохід (варіант `resolveRef` OpenUI lang-core) не довелося: межі вистачає, шляхи §01_05 не змінено. Імена констант не `MAX_TREE_*`/`MAX_DEPTH`: «Tree» в іменах констант — компонент `Tree`, а `MAX_DEPTH` уже має SP_FOLD. Тести — 49.

Pseudocode sketch:

    FUNCTION Validate(program, vocab) -> (tree, problems):
        entry = program has 'root' ? 'root' : first unreferenced non-part call  -- warning no-root
        IF none OR root value is not a non-part component: RETURN fatal no-root (orphans still computed)
        tree = resolve(entry, path='/', seen={})       -- hoisted refs; cycle -> error, ref unresolved
        FOR each call node: match args by ArgSpec order; check TypeSpec; recover per §02_05 table
        Flow/Sequence: expand shorthands, add implicit nodes (warning), dedupe nodes, group overlap
        limits: keep first N in description order, warning limit-exceeded
        orphans = statements not reachable from entry -> one warning orphan
        RETURN tree, problems

### Phase 3 — Потоковий розбір і часткове читання входу (`hooks/notation/`) [DONE]  {#PL_VIS_P3}

**Depends on:** Phase 2
**Implements:** [SP_VIS_02_06](./visual.notation.sp.md#SP_VIS_02_06) (часткове читання входу, потоковий розбір)
**Verify:** [SP_VIS_05_01](./visual.sp.md#SP_VIS_05_01) — «Потоковий розбір», «Часткове читання входу»; [SP_VIS_05_02](./visual.sp.md#SP_VIS_05_02) — «Потік дорівнює пакету» на всіх межах поділу п'яти описів проби й прикладів граматики; плюс: потокові фікстури OpenUI `005`, `006`

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Префікс JSON | `hooks/notation/jsonprefix.ts` | Значення `title` і `source` з префікса JSON входу: ключ на глибині 1, декодування рядка до кінця буфера, відкидання незавершеного екранування |
| Потоковий розбір | `hooks/notation/stream.ts` | Кеш завершених інструкцій, неявне закриття хвоста, правило заміни, скидання при огородженні; кінець потоку — пакетний розбір |
| Тести | `tests/stream.test.ts` | Усі межі поділу, порізаний JSON посеред екранування й `\uXXX` |

Notes:
- Результат (2026-11-26): `hooks/notation/stream.ts` (`NotationStream`: `push` лише дописує, `program()` — потоковий Program на запит, `end()` — кінцевий), `hooks/notation/jsonprefix.ts` (`inputPrefix(json) → {title, source}` одним проходом за індексом), `tests/stream.test.ts` (27 тестів; усього 76). Розбір поділено, щоб потік і пакет ішли одним кодом: `lex.ts` — `prepareStart` (підготовка без обрізання кінця, зсуви — у всьому підготовленому тексті) і `lex(text, from)`; `parse.ts` — `statementRanges`, `parseStatement`, `parseFrom` (інструкції від межі до кінця тексту: пакет читає від 0, кінець потоку — від останньої завершеної), `assemble` (межа інструкцій, повтор імені, `parse-failed`, `entry`); пакетний `parse` поводиться як раніше; таблиця JSON-екранувань і `HEX4` — одні в `lex.ts` для рядка нотації й часткового читання входу. Перевірено: два шматки на кожній межі символу з читанням між ними — кінець дорівнює `parse` для п'яти описів проби, усіх 18 випадків OpenUI і власного опису, обірваного посеред рядка; по символу — Validate потокового результату не падає; без огородження кожна завершена інструкція дорівнює пакетній з тим самим зсувом, з огородженням — свіжому потоку того самого префікса. Порізаний JSON на кожному символі (екранування, `\uXXX`, сурогатна пара, ключі-приманки глибше) — без хибних символів, значення лише росте. Мутації коду (без скидання кешу, без правила 3, кінець без обрізання, відкинуті зсуви, залишене часткове екранування чи старша половина пари) тести ловлять.
- Відхилення: (1) хвіст розбирається при читанні результату, а не на кожному шматку (p98: 4 122 символи SVG — 1 368 шматків, розбір на кожному — квадрат довжини; фаза 7 читає не частіше за REDRAW_MIN_MS) — §02_06, пункт 2, уточнено; (2) поле фікстур OpenUI `incomplete` (хвосту знадобилося неявне закриття) не порівнюється: `Statement.complete` мода означає «прийшло переведення рядка», а кінець потоку мода — пакетний результат; фікстури `005`, `006` перевіряють, що потокове дерево дорівнює пакетному, а пакет із фікстурами вже звіряє `notation.test.ts`; (3) старша половина сурогатної пари в кінці буфера відкидається (доповнення §02_06: недійсний символ у SVG посеред потоку).
- Ціна тестів: прогін набору — ~10,6 с замість ~4 с, бо «на всіх межах поділу» (§05_02) — квадрат довжини опису (проба `flow` — ~3,4 с); на виклик `program()` після символу — ~80 мкс на описі 1 732 символи.

Pseudocode sketch:

    FUNCTION Push(state, chunk) -> program:
        state.text += chunk
        prepared = Prepare(state.text)                 -- §02_03
        IF NOT prepared.startsWith(state.donePrefix): reset cache
        FOR each newly completed statement: parse once, append to cache
        tail = close_implicitly(rest after last completed)
        RETURN cache + parse(tail) where incomplete never replaces a complete name

### Phase 4 — Малювання: каркас SVG, блоки, дані, графіки, готові формати, текстова альтернатива (`hooks/draw/`) [DONE]  {#PL_VIS_P4}

**Depends on:** Phase 2
**Implements:** [SP_VIS_01_08](./visual.draw.sp.md#SP_VIS_01_08), [SP_VIS_02_07](./visual.draw.sp.md#SP_VIS_02_07), [SP_VIS_02_08](./visual.draw.sp.md#SP_VIS_02_08) (компонування, дані, графіки, готові формати), [SP_VIS_02_10](./visual.draw.sp.md#SP_VIS_02_10), [SP_VIS_03_02](./visual.sp.md#SP_VIS_03_02) (межі елементів)
**Verify:** [SP_VIS_05_02](./visual.sp.md#SP_VIS_05_02) — «Детермінізм», «Помилка не валить малюнок»; [SP_VIS_05_01](./visual.sp.md#SP_VIS_05_01) — «Текстова альтернатива» для кожного класу цієї фази; плюс: описи проби `chart` і `form` дають SVG, який `rsvg-convert` перетворює без помилок; виняток у компоненті дає рамку `draw failed` і `draw-failed`

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Запис SVG | `hooks/draw/svg.ts` | Елементи, екранування XML, числа з одним знаком, документ з `viewBox` |
| Текст | `hooks/draw/text.ts` | Модель ширини символів, перенос за словами, обрізання з `…` |
| Тема | `hooks/draw/theme.ts` | THEME §01_08 |
| Контракт | `hooks/draw/draw.ts` | `Draw(tree, theme, width) → Drawing`: блокова модель, вміщення, збій компонента, `controls` |
| Компонування й дані | `hooks/draw/blocks.ts` | Card, Row, Column, Text, Table, Metric, Progress, Code |
| Графіки | `hooks/draw/charts.ts` | Шкала, осі, легенда, BarChart, LineChart, PieChart |
| Готові формати | `hooks/draw/ready.ts` | `Svg` як зображення з даних (розбір кореня, розмір, вписування); `Diagram` — малюнок з кешу перетворювача або блок `Code` з рядком причини |
| Альтернатива | `hooks/draw/alt.ts` | Текстова альтернатива й вид «дані» для всіх класів (потік, послідовність і дерево — теж тут) |
| Тести | `tests/draw.test.ts` | Детермінізм, альтернатива, збій компонента, межі таблиці й графіків |

Notes:
- `Diagram` у цій фазі отримує вже готовий SVG через параметр малювання (словник `format+source → svg`); запуск програм — фаза 6.
- `Svg` вкладається як `data:image/svg+xml;base64,…`; кодування — `TextEncoder` і власна функція base64, без залежності від `btoa`.
- Результат (2026-11-26): `hooks/draw/` — `svg.ts` (елементи, екранування XML, числа з одним знаком, документ, `base64`, `svgDataUri`), `text.ts` (модель ширини §01_08, перенос за словами з `maxLines`, `ellipsize`, `textLines`), `theme.ts` (THEME), `nodes.ts` (читання дерева, клас компонента за VOCAB_V1, `pictured`), `draw.ts` (`draw(tree, theme, width, converted) → Drawing`, Block, DrawCtx, ControlRef, NodeBox, MIN_SCALE; рамка збою; вміщення на рівні малюнка), `blocks.ts`, `charts.ts` (`niceScale`, `chartOf`, `pieOf`), `ready.ts` (`svgSize`, PROGRAMS, `diagramKey`), `alt.ts` (`alternative`, `textAlternative`); `tests/draw.test.ts` (7 тестів; усього 83). Модулі малювання не імпортують `draw.ts` як значення (лише типи), спільне читання дерева — у `nodes.ts`; альтернатива бере ті самі `tableOf`, `progressOf`, `codeLines`, `chartOf`, `pieOf`, що й малювання. Перевірено: подвійне малювання п'яти описів проби — той самий SVG; `chart` і `form` — без помилок, `rsvg-convert` перетворює всі шість малюнків (п'ять проби й змішаний приклад: від'ємні значення, пропуски лінії, похилі мітки, число праворуч у таблиці, обрізаний рядок коду, сектори, вкладений SVG, запасний блок `Diagram`); скрипт `.dev_flow/cache/live-test/vis-layout/dump.sh`. Мутації коду (екранування, низ шкали, рамка збою, межа таблиці, керування в SVG, зведення секторів, вузли без ребер в альтернативі) тести ловлять. Рецензія, раунд 1 (FAIL): `niceScale` не повертався для значень поза межами double (`1e999`) чи біля них (блокер — цикл без межі в синхронному `tool.call`); порожній графік малювався порожніми осями чи колом замість рамки «empty» (блокер, §02_05). Виправлено: шкала з обмеженою кількістю спроб і межами діапазону як запасом, нескінченні числа — пропуск чи відкинутий сектор, частки секторів — відносно найбільшого значення, рамки `draw failed` і `empty` — одна `noticeBlock` у `blocks.ts`; там само межа таблиці будує лише рядки, що вміщаються (`rowsWithin`; таблиця 5000 × 6000 — 99 мс замість 5,2 с), ряди графіка не доповнюються пропусками (6000 міток × 3000 рядів — 104 мс замість 5,3 с), альтернатива графіка — під межею таблиці; `listOf` і `relative` — спільні з `validate.ts`. Рецензія, раунд 2 (FAIL): `Svg` з величезним явним розміром (`height='1e308'`) робив висоту всього документа `Infinity` (блокер) — рамка зображення не вища за 10 × свою ширину (рішення розробника: межа за пропорцією, картинка вписується цілою); підпис поділки для значень < 1e-100 кидав виняток `toFixed` (`draw failed`) — понад 20 знаків пишеться найкоротший запис; верхній підпис поділки графіка без `unit` обрізався вгорі, широкий (`10000000`) — ліворуч; альтернатива графіка без значень — `<Component>: empty`. Раунд 3 (WARNINGS, без блокерів): розширена ліва вісь виштовхувала область побудови за межі вузького графіка — блок графіка ширшає понад W (область побудови не вужча за 1, далі вміщення §02_07); рішення «нема що малювати» — один предикат `drawnValues` для малюнка й альтернативи; формулювання шкали уточнено «для шкали від 0». Раунд 4 (`confirm`) — PASS.
- Відхилення: (1) `Flow`, `Sequence`, `Tree` до фази 5 не мають малювання — `draw` дає їм рамку `draw failed` (шлях збою §02_07); `Drawing.nodes` порожній; (2) `Svg` — читаються лише пролог і початковий тег кореня, без повного розбору XML (модуль без DOM); (3) вид «дані» — та сама функція `alternative(tree)`, окремої немає; (4) `Diagram` без результату перетворювача — причина `not converted` (у фазі 6 результат має кожен `Diagram`); (5) решта прочитань специфікації — у §02_07, §02_08, §02_10 (журнал змін SP_VIS, 2026-11-26).

### Phase 5 — Розкладка діаграм: потік, послідовність, дерево (`hooks/draw/`) [TODO]  {#PL_VIS_P5}

**Depends on:** Phase 4
**Implements:** [SP_VIS_02_08](./visual.draw.sp.md#SP_VIS_02_08) (Flow, Sequence, Tree)
**Verify:** [SP_VIS_05_02](./visual.sp.md#SP_VIS_05_02) — геометричні інваріанти (вузли не перетинаються, підпис не накриває вузол, ребро не проходить крізь вузол) на п'яти описах проби й власних прикладах; [SP_VIS_05_01](./visual.sp.md#SP_VIS_05_01) — «Розкладка потоку»; [SP_VIS_05_04](./visual.sp.md#SP_VIS_05_04) — «Цикл у потоці»; плюс: пари PNG «мод — модель» для `flow`, `arch`, `seq`, `chart` у `.dev_flow/cache/live-test/vis-layout/`, самоперевірка за планкою §05_05 і ранній показ розробникові у звіті фази (схвалення — у фазі 10)

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Потік | `hooks/draw/flow.ts` | Кроки 1–11 §02_08: порядок, цикли, шари, проміжні точки, барицентр із групами, розміри, координати за напрямком і вибір напрямку за масштабом, маршрути ребер, підписи, рамки груп, тони |
| Послідовність | `hooks/draw/sequence.ts` | Стовпці учасників, лінії життя, `call`/`reply`/`note`, повідомлення собі |
| Дерево | `hooks/draw/tree.ts` | Слоти листків, центрування батьків, перехід до виду з відступами при масштабі < 0,6 |
| Геометрія для тестів | `tests/geometry.ts` | Прямокутники вузлів, підписів і відрізків ребер; перевірка перетинів |
| Тести | `tests/layout.test.ts` | Інваріанти на описах проби й прикладах із циклами, групами, довгими ребрами |
| Скрипт перегляду | `.dev_flow/cache/live-test/vis-layout/preview.sh` | SVG моду → PNG, пари з SVG моделі (`out/<task>.svg.opus.1.svg`) через `magick` |

Notes:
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

### Phase 6 — Записи, тека сесії, інструменти show і export, перетворювачі (`hooks/`) [TODO]  {#PL_VIS_P6}

**Depends on:** Phases 2, 4, 5
**Implements:** [SP_VIS_01_01](./visual.sp.md#SP_VIS_01_01), [SP_VIS_01_02](./visual.sp.md#SP_VIS_01_02), [SP_VIS_01_03](./visual.sp.md#SP_VIS_01_03), [SP_VIS_01_04](./visual.sp.md#SP_VIS_01_04), [SP_VIS_02_01](./visual.sp.md#SP_VIS_02_01), [SP_VIS_02_02](./visual.sp.md#SP_VIS_02_02) з [SP_VIS_DEC_10](./visual.sp.md#SP_VIS_DEC_10), [SP_VIS_02_09](./visual.draw.sp.md#SP_VIS_02_09), [SP_VIS_03_01](./visual.sp.md#SP_VIS_03_01), [SP_VIS_03_03](./visual.sp.md#SP_VIS_03_03), [SP_VIS_04_01](./visual.sp.md#SP_VIS_04_01) (переходи до `shown` і `failed`)
**Verify:** [SP_VIS_05_01](./visual.sp.md#SP_VIS_05_01) — рядки `show` і `export` (зокрема «За посиланням» байт у байт, «Поза коренем»); [SP_VIS_05_04](./visual.sp.md#SP_VIS_05_04) — «Опис рівно MAX_SOURCE_CHARS», «Опис більший», «Потік більший за межу», «Тека сесії пошкоджена»; [SP_VIS_05_02](./visual.sp.md#SP_VIS_05_02) — «Запис ніколи не містить малюнка»; плюс: текст результату точно за форматом §02_01 (порожні частини пункту пропущено, `… and <n> more`); без `mmdc` — `converter-missing` і джерело як код; власний час обробника `show` на найбільшому описі проби — менше 1 с без перетворювачів

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Модель даних | `hooks/model.ts` | VisRecord, ViewState, VisError, GalleryIndex; перевірка полів при читанні; `id8` |
| Тека сесії | `hooks/store.ts` | Шлях теки за `session_id`, створення з правами 700, читання з `.bad`, атомарний запис, витіснення галереї; порт `StoreIO` |
| Показ | `hooks/show.ts` | Логіка `Show` §02_01 над портами: перевірка входу, розбір, перевірка, малювання, запис, галерея, текст результату |
| Експорт | `hooks/export.ts` | Логіка `Export` §02_02: аргументи, нормалізація шляху в межах кореня, `.svg`, запис файлу |
| Перетворювачі | `hooks/converters.ts` | Наявність програм, запуск у `tmp/` з бюджетом, кеш `conv/<sha256>.svg`, коди `converter-*` |
| Метадані інструментів | `hooks/tools.ts` | Імена, описи (TOOL_TEXT із фази 2), JSON-схеми з порядком `title`, `source`, `alt` |
| Прив'язка | `hooks/register.tsx` | Хук `tool.call` для `show` з `.catch` (`visual: nothing drawn — internal: <kind>`), хук `tool.run` для `export` з `.catch` (`visual: nothing exported — internal: <kind>`) — після перевірки дозволів хоста ([SP_VIS_DEC_10](./visual.sp.md#SP_VIS_DEC_10)); порти до `$.fs`, `$.process.run`, `$.session.root()`, `$.session.id()` |
| Тести | `tests/tools.test.ts` | Показ і експорт над фейковими портами, межі, `.bad`, текст результату, бюджет перетворювачів |

Notes:
- Корінь проєкту береться однією функцією `projectRoot($)` (STRUCT-03); тека сесії — один раз на операцію (CONC-01).
- Вимір власного часу обробника — у тесті над фейковими портами й наживо в журналі налагодження; бюджет хоста 10 с (плагін-хуки 100).

### Phase 7 — Картка під викликом і показ під час запису (`hooks/places/`) [TODO]  {#PL_VIS_P7}

**Depends on:** Phases 3, 6
**Implements:** [SP_VIS_02_11](./visual.draw.sp.md#SP_VIS_02_11), [SP_VIS_02_12](./visual.places.sp.md#SP_VIS_02_12), [SP_VIS_02_06](./visual.notation.sp.md#SP_VIS_02_06) (потоковий малюнок), [SP_VIS_04_01](./visual.sp.md#SP_VIS_04_01) (`writing`, `interrupted`), [SP_VIS_02_18](./visual.places.sp.md#SP_VIS_02_18) (картка без запису, перерваний потік)
**Verify:** тести `$.ui.mount` на `vscode` і `terminal`: картка для `shown`, `failed`, `interrupted`, з помилками, понад SVG_HOST_LIMIT, вид `source` і `data`, ключі `<id8>-<роль>`; [SP_VIS_05_03](./visual.sp.md#SP_VIS_05_03) — «Потоковий показ», «Термінал»; [SP_VIS_05_04](./visual.sp.md#SP_VIS_05_04) — «Перервано посеред опису», «Кілька show в одному ході», «Пара виклику стиснута редактором контексту»

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Тексти інтерфейсу | `hooks/places/texts.ts` | UI_* §02_12 і підписи кнопок; одне місце (STRUCT-01) |
| Вибір за поверхнею | `hooks/places/surface.ts` | Малюнок або альтернатива за `e.surface`; `alt` для `Svg`; примітка терміналу |
| Картка | `hooks/places/card.tsx` | Дерево картки з таблиці елементів `$.ui.resolve(e)`: малюнок або вид, місце керування (фаза 8), рядок кнопок, рядок стану |
| Потоковий режим перевірки | `hooks/notation/validate.ts` | Ознака потоку для Validate: перевірка значень переліку й попередження `unresolved-reference` чекають кінця потоку, помилки під час потоку не показуються (§02_05); тест — хвіст із недописаним значенням переліку не вилучає аргумент (рецензія фази 3, W2) |
| Потоки | `hooks/streams.ts` | Реєстр потоків ходу: відкриття за шматком `tool`, дописування `input`, закриття на `stop`, перемальовування з обмеженням частоти, `interrupted` на `turn.complete` без `tool.call` |
| Прив'язка | `hooks/register.tsx` | `ui.render` для `ToolUse` (інші інструменти — `next(e)`), `turn.step` основного агента, `turn.complete` |
| Тести | `tests/card.test.tsx`, `tests/streams.test.ts` | Картка на двох поверхнях; потоки над фейковими шматками |

Notes:
- Кнопки картки в цій фазі малюються, а дії, крім `view`, під'єднує фаза 8; до того натискання пише рядок журналу налагодження.
- Відновлення картки без запису — розбір `e.props.input.source` (§02_18); галерея при цьому не змінюється.
- Елементи — з `$.ui.resolve(e)` зі звуженням за `e.surface`, без приведення до `Record<string, any>`, щоб типи перевіряли пропи `Svg` (рецензія фази 1, R8: заглушка фази 1 приводить тип).
- Відкрите питання розробника (2026-11-26, «Вирішити у фазі 7»): малюнок, який вміщення стиснуло б нижче межі 0,6 (§02_07), — вміщувати далі чи обгорнути `Svg` у `Box` із шириною в клітинках, щоб картка чи панель прокручувалась вбік (VS Code 2.1.332: прокручується весь вміст, смуга внизу; `overflowX="scroll"` стискає, не прокручує — plugin-hooks 106). Поставити на початку фази, до коду картки; ширину в клітинках мод бере з запасом, бо розміру клітинки в пікселях не знає.
- Кожне нове дерево картки й панелі — спершу тест `$.ui.mount` на `vscode`: хук, що падає, хост мовчки замінює своїм рядком (plugin-hooks 107: змінна `h` затінює JSX-фабрику).
- З фази 3: потік — `NotationStream` (`hooks/notation/stream.ts`): на шматок `input` — `inputPrefix(json)` на весь буфер JSON (`hooks/notation/jsonprefix.ts`, лінійний за довжиною — викликати при перемальовуванні, не частіше за REDRAW_MIN_MS) і `push` різниці `source`; `program()` — при перемальовуванні (підготовка всього тексту й лексика хвоста). Специфікація мовчить про потік, довший за MAX_SOURCE_CHARS (кеш тримає всі завершені інструкції): вирішити на початку фази — перестати дописувати чи малювати лише межу.

### Phase 8 — Панель-галерея, дії, форми, команда (`hooks/places/`) [TODO]  {#PL_VIS_P8}

**Depends on:** Phase 7
**Implements:** [SP_VIS_01_10](./visual.places.sp.md#SP_VIS_01_10), [SP_VIS_02_13](./visual.places.sp.md#SP_VIS_02_13), [SP_VIS_02_14](./visual.places.sp.md#SP_VIS_02_14) (усі дії, крім `open-page` і `node`), [SP_VIS_02_16](./visual.places.sp.md#SP_VIS_02_16), [SP_VIS_02_17](./visual.places.sp.md#SP_VIS_02_17) (`/visual` без аргументів і `usage`), [SP_VIS_04_03](./visual.sp.md#SP_VIS_04_03)
**Verify:** [SP_VIS_05_01](./visual.sp.md#SP_VIS_05_01) — «Запит форми» (точний текст, обрізання на FORM_VALUE_MAX, `(empty)`, `(not chosen)`, продовження рядка); [SP_VIS_05_03](./visual.sp.md#SP_VIS_05_03) — «Галерея», «Форма з картки», «Choices»; тести `$.ui.mount`: порожня панель, вибір, `Previous`/`Next`, вибір зниклого запису скидається на найновіший; `ask` кладе в поле вводу текст точно за §02_14; повторне натискання під час `pending` — UI_PENDING; збереження пише `.claude/visual/exports/<slug>-<id8>.svg` і `.claude/visual/exports/.gitignore`; рядок `/visual` §05_01 — відповіді на порожні аргументи й невідомий аргумент

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Запит форми | `hooks/places/forms.ts` | FormRequest за шаблоном §01_10; стан `pending`; керування в картці й на панелі (`Input`, `Select`, кнопки варіантів) |
| Дії | `hooks/places/actions.ts` | `view`, `to-pane`, `select`, `previous`, `next`, `save` (slug), `ask`, `input` (запис не частіше 500 мс), `submit`, `choice`; лише для `shown`; довга робота — без очікування в обробнику |
| Панель | `hooks/places/pane.tsx` | Список галереї, `Previous`/`Next`, вибрана візуалізація, рядок сторінки (фаза 9 заповнює), рядок останньої дії |
| Прив'язка | `hooks/register.tsx` | `ui.render` для `Pane` з `requestId: 'visual'`, `$.ui.open` за дією, `command.run` для `visual`, порти до `$.prompt.submit` і `$.prompt.fill` |
| Тести | `tests/forms.test.ts`, `tests/pane.test.tsx` | Текст запиту, `pending`, дії над фейковими портами, панель на `vscode` |

### Phase 9 — Сторінка з локального сервера (`mods/visual/page/`, `hooks/places/page.ts`) [TODO]  {#PL_VIS_P9}

**Depends on:** Phase 8
**Implements:** [SP_VIS_01_09](./visual.places.sp.md#SP_VIS_01_09), [SP_VIS_01_12](./visual.places.sp.md#SP_VIS_01_12), [SP_VIS_01_13](./visual.places.sp.md#SP_VIS_01_13), [SP_VIS_02_15](./visual.places.sp.md#SP_VIS_02_15), [SP_VIS_04_02](./visual.sp.md#SP_VIS_04_02), [SP_VIS_02_14](./visual.places.sp.md#SP_VIS_02_14) (`open-page`, `node`, місце `page`), [SP_VIS_02_17](./visual.places.sp.md#SP_VIS_02_17) (`page`, `stop`), [SP_VIS_02_18](./visual.places.sp.md#SP_VIS_02_18) (сервер після перезавантаження, зміна сесії)
**Verify:** [SP_VIS_05_03](./visual.sp.md#SP_VIS_05_03) — «Сторінка», «Відновлення»; [SP_VIS_05_04](./visual.sp.md#SP_VIS_05_04) — «Порт зайнятий при перезапуску сервера»; [SP_VIS_05_01](./visual.sp.md#SP_VIS_05_01) — рядок `/visual` для `page` і `stop`; плюс: знімок і події точно за полями §01_12–01_13 (тест розбору подій із невідомим `type`, чужим `id` і зайвим полем); димовий тест сервера скриптом поза хостом — без токена 403, `GET /` як `application/xhtml+xml`, SSE `snapshot` одразу й після зміни знімка, `POST /event` 204 і рядок `EVENT`, невалідне тіло 400, тіло понад 16 КіБ відхилено, вихід після зникнення батьківського процесу; документ сторінки — коректний XML

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Сервер | `mods/visual/page/server.py` | `127.0.0.1`, бажаний порт або вільний, токен, `READY`/`EVENT`, SSE зі знімка з опитуванням PAGE_POLL_MS, ping 15 с, сторож батьківського процесу |
| Документ | `mods/visual/page/page.xhtml` | Галерея ліворуч, вкладки видів, малюнок, прозорі області вузлів (клік, наведення), форми HTML із затримкою 300 мс, `Ask about it`, `Save`, смуга розриву й повторне підключення, оболонка за `prefers-color-scheme` |
| Логіка сторінки | `hooks/places/page.ts` | PageRecord, переходи §04_02, PageSnapshot (лише вибрана візуалізація), PageEvent → дія з місцем `page`, токен, адреса; рішення про перезапуск за `wanted` і зупинку сервера старої сесії (STRUCT-02) |
| Прив'язка | `hooks/register.tsx` | Лише прив'язка: фоновий цикл `$.process.spawn`, що передає рядки сервера в `page.ts`, і виклики `page.ts` з `session.start` та зі зміни сесії |
| Димовий тест | `mods/visual/page/smoke.py` | Перевірки рядка Verify; запуск вручну (`python3 -I mods/visual/page/smoke.py`), не в `claude plugin test` |
| Тести | `tests/page.test.ts` | Переходи стану, знімок, розбір рядків сервера, події над фейковими портами |

Notes:
- Сервер стартує лише на дію людини (`Open interactively`, `/visual page`) або за `wanted` після перезавантаження; панель показує адресу посиланням Markdown і блоком `Code` (§02_15, налаштування відкривача мод не змінює).
- Запит зі сторінки має місце `page`; правило зовнішнього запиту — у TOOL_TEXT (фаза 2). Захист сторінки понад токен і `127.0.0.1` — поза планом ([Backlog](#PL_VIS_BACKLOG), аудит після прототипу).

### Phase 10 — Живий прогін і планка якості розкладки [TODO]  {#PL_VIS_P10}

**Depends on:** Phases 1–9
**Implements:** [SP_VIS_05_03](./visual.sp.md#SP_VIS_05_03), [SP_VIS_05_04](./visual.sp.md#SP_VIS_05_04), [SP_VIS_05_05](./visual.sp.md#SP_VIS_05_05), [SP_VIS_06_01](./visual.sp.md#SP_VIS_06_01)
**Verify:** усі сценарії §05_03 у VS Code (розширення ≥ 2.1.331) і сценарій «Термінал» у CLI; граничні випадки §05_04, не покриті тестами; [SP_VIS_05_02](./visual.sp.md#SP_VIS_05_02) — «Картка, панель і експорт однієї візуалізації малюють той самий SVG»; розробник схвалює п'ять малюнків описів проби, чотири з них — поруч зі зразками SVG моделей (§05_05); відкат: мод вимкнено — розмова з викликами `show` відкривається без помилок, context-editor працює далі

What to do:
- Прогін сценаріїв по одному, з рядком журналу налагодження на кожен; знахідки хоста — пункти навички `plugin-hooks-ui`/`plugin-hooks-api` з версією.
- Пари «мод — модель» для `flow`, `arch`, `seq`, `chart` і малюнок `form` — розробникові; до двох раундів виправлень розкладки за його зауваженнями; третій раунд без схвалення — питання про [вендорну бібліотеку](#PL_VIS_DEC_01).
- Синхронізація документів після останньої правки коду: специфікація за знахідками, цей план, `docs/_index.md`, `CLAUDE.md` (новий мод у розділі архітектури й команд).

## Backlog  {#PL_VIS_BACKLOG}

Items deferred from the current implementation cycle (each with a return trigger):
- Малюнок у терміналі (`Raster`, `Image` або інше; [C_VIS_DEC_03](./visual.concept.md#C_VIS_DEC_03) відкрите, `TD_20261124_165923_visual-terminal`) — return when: фазу 10 виконано й план верифіковано, перед наступним плануванням C_VIS.
- Вендорна бібліотека розкладки графів (`@dagrejs/dagre` у збірці ES-модуля або інша без Node API) — return when: розробник не схвалює малюнки потоку після двох раундів виправлень власної розкладки у фазі 10 ([DEC_01](#PL_VIS_DEC_01)).
- Друга палітра для темної теми ([SP_VIS_DEC_03](./visual.sp.md#SP_VIS_DEC_03)) — return when: розробник назве світлу картку в темній темі незручною.
- Іменовані джерела даних у нотації (openui M4) — return when: специфікація SP_SESS називає залежність від них ([C_SESS](./session_view.concept.md)).
- Мозаїка для складених показів (кілька графіків поруч, галерея): рядковий `Box` з плитками `Svg`, що переносяться рядами за шириною місця (VS Code 2.1.332, plugin-hooks 106), замість одного SVG на показ (§05_02 SP_VIS) — return when: фазу 7 виконано й розробник просить складений показ; рішення розробника 2026-11-26 — «Вирішити пізніше».
- Позиційний елемент списку неправильного типу (`Table` рядки, значення `BarChart`/`LineChart`/`PieChart`) — `null` (пропуск, порожня клітинка) з `type-mismatch` замість вилучення, що зсуває дані: `PieChart(["a","b","c"], [1, "x", 3])` малює 3 під «b» (§02_05 у `visual.notation.sp.md`, `validate.ts`; рецензія фази 4, W14; рішення розробника 2026-11-26 — окрема зміна) — return when: фазу 4 закомічено, перед фазою 5.
- Прибирання старих тек сесії мода (`$HOME/.claude/visual/<session_id>/` з кешем `conv/`) — return when: тека `~/.claude/visual/` перевищить 100 МБ або розробник попросить; зразок — прибирання context-editor (`hooks/cleanup.ts`).
- Захист сторінки понад токен і `127.0.0.1` (зокрема токен в аргументах процесу сервера, рецензія 2026-11-25, H2) і запуск перетворювачів `show` в обмежених режимах (plantuml `!include`, імпорти d2; рецензія 2026-11-25, раунд 2) — return when: є робочий прототип сторінки й розробник запускає аудит безпеки (`TD_20261125_140833_session-view-security`, та сама сторінка).

## Design Decisions  {#PL_VIS_DEC}

### DEC_01 — Розкладка графів: власна чи вендорна  {#PL_VIS_DEC_01}

> **Status:** resolved (agent)
> **Date:** 2026-11-25

**Question:** реалізувати шарову розкладку потоку самому за §02_08 чи підключити готову бібліотеку.

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Власна реалізація кроків §02_08 у `hooks/draw/flow.ts` | Код під контролем, детермінізм і правила груп, підписів і напрямку — точно за специфікацією; кілька сотень рядків і ризик якості на першій ітерації |
| B — `@dagrejs/dagre` як вендорний ES-модуль | Перевірена розкладка; збірка під ES без Node треба перевірити, контракт §02_08 (вибір напрямку, групи, підписи) частково доведеться писати поверх; ліцензія й оновлення бібліотеки |
| C — `elkjs` | Найкраща якість шарової розкладки; великий згенерований код CommonJS, робітник або синхронний режим, перевірка завантаження в модулі хоста |

**Decision:** A.
**Rationale:** специфікація вже задає алгоритм покроково й планку якості; модулі хоста імпортують лише ES-файли без Node, а збірки B і C під це не перевірено. Ризик якості закриває рання самоперевірка у фазі 5 і схвалення розробника у фазі 10, а повернення до B має тригер у беклозі.
**Rejected because:** B — невідома збірка й подвійна робота над контрактом; C — розмір, CommonJS і невідоме завантаження.

### DEC_02 — Де ввімкнути мод на машині розробника  {#PL_VIS_DEC_02}

> **Status:** resolved
> **Date:** 2026-11-25

**Question:** як увімкнути `visual@claudemods`, щоб кожна сесія VS Code і CLI брала мод з робочої теки.

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Рівень користувача: `claude plugin install visual@claudemods --scope user` (запис `enabledPlugins` у `~/.claude/settings.json`) | Без sudo; маркетплейс `claudemods` уже оголошено в керованих налаштуваннях; мод вимикається однією командою |
| B — Керовані налаштування: `enabledPlugins` у `/etc/claude-code/managed-settings.json`, як context-editor | Однаково з context-editor; потрібен sudo; вимкнення — правка системного файлу |
| C — Лише тека dev-mods поточної сесії (посилання на `mods/visual`) | Нічого не змінює в налаштуваннях; працює в одній сесії, гаряче перезавантаження; нова сесія — нове посилання |

**Decision:** A — розробник: «Рівень користувача (Recommended)».
**Rationale:** мод не потребує подій, які обходить `sec-default` (`session.compact`, `prompt.attachment`, `session.append`), тож рівень користувача достатній; маркетплейс-тека читається на місці.
**Rejected because:** B — sudo і правка системного файлу без потреби; C — посилання для кожної нової сесії.

### DEC_03 — Мова сервера сторінки  {#PL_VIS_DEC_03}

> **Status:** resolved (agent)
> **Date:** 2026-11-25

**Question:** на чому писати локальний сервер сторінки.

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Python 3, стандартна бібліотека | Перевірено пробою `webview-probe` (SSE, POST, сторож батьківського процесу); `python3` є на машині |
| B — Node.js, вбудовані модулі | `node` є; можна поділити код із модом лише за умови спільного формату, а сторінці малюнок приходить уже готовим |

**Decision:** A.
**Rationale:** сервер лише віддає документ, знімок і події; логіка й малювання лишаються в моді. Перевірений код проби знімає ризик.
**Rejected because:** B — переваги немає, а перевірку довелося б повторити.

### DEC_04 — Фікстури без доступу до файлів у тестах  {#PL_VIS_DEC_04}

> **Status:** resolved (agent)
> **Date:** 2026-11-25

**Question:** як дати тестам фікстури OpenUI й описи проби, якщо `claude plugin test` не має fs.

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Згенерований TS-модуль у `tests/fixtures/` і скрипт-генератор поруч | Тести самодостатні; генератор відтворює модуль з клону; ліцензія в заголовку |
| B — Окремий запуск тестів поза хостом (Node) | Читання файлів; інше середовище, ніж у модуля, і другий спосіб запуску тестів |

**Decision:** A.
**Rationale:** один спосіб запуску тестів (`claude plugin test`) і те саме середовище, що в хуків.
**Rejected because:** B — розбіжність середовищ і подвійна інфраструктура.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-25 | Initial version: десять фаз, рішення DEC_01, DEC_03, DEC_04 агента; DEC_02 — рівень користувача (розробник) |
| 2026-11-25 | Рецензія, раунд 1: відбір фікстур `entry/` і правила порівняння за SP_VIS_05_05; `export` на `tool.run` (SP_VIS_DEC_10); фаза 9 — PageSnapshot і PageEvent (§01_12–01_13), рішення про перезапуск сервера в `page.ts`; перевірки `/visual`; беклог — прибирання тек сесії |
| 2026-11-25 | Рецензія, раунд 2: `grammar/006` відкинуто (віднімання), `.catch` для `export`, правило кореня в ескізі фази 2, обмежені режими перетворювачів — у беклог аудиту безпеки |
| 2026-11-26 | Проба розкладки `Box` у VS Code (plugin-hooks 106–107): фаза 7 — відкрите питання про прокрутку вбік замість стискання нижче 0,6 і тест `$.ui.mount` кожного дерева; беклог — мозаїка складених показів |
| 2026-11-26 | Рецензія фази 2, раунд 1: виправлення у фазі 2 (нотатка «Результат»); беклог — межа розгорнутого дерева (W3, перед фазою 3); Required Knowledge — пункти 105–107 `plugin-hooks-ui` |
| 2026-11-26 | Рецензія фази 2, раунд 2: виправлення у фазі 2 (нотатка «Результат») |
| 2026-11-26 | Фаза 2 — [DONE]: рецензія, раунд 3 — WARNINGS, раунд 4 confirm — PASS; перевірка — 43 тести, `tsc` і `validate` без помилок |
| 2026-11-26 | Межі дерева MAX_EXPANDED_VALUES і MAX_NESTING (беклог W3 закрито, нотатка фази 2); рецензія, раунд 1 — FAIL (посилання й відкинуте глибиною поза межею; підказка невідомого компонента при кожному розкритті), раунд 2 — WARNINGS (квадратична перевірка учасників і членів групи на копію), раунд 3 confirm — PASS; 49 тестів |
| 2026-11-26 | Фаза 3 — [DONE]: рецензія, раунд 1 — WARNINGS (§02_04 узгоджено з §02_06 п. 3 і концептом; рядок «Потоковий режим перевірки» у фазі 7; `parseFrom`, спільні JSON-екранування, перевірка `end()` після посимвольного потоку; правило PERF-03 відділено від PERF-02), раунд 2 confirm — PASS; перевірка — 76 тестів, `tsc` і `validate` без помилок |
| 2026-11-26 | Фаза 4 — код і тести (нотатки «Результат», «Відхилення»); фаза 5 — примітка про `DRAWERS`, `Drawing.nodes` і `dump.sh` |
| 2026-11-26 | Фаза 4 — рецензія, раунд 1 — FAIL: шкала без кінця на числах поза межами double, порожній графік без рамки «empty»; виправлення й межі роботи таблиці та графіка (нотатка «Результат») |
| 2026-11-26 | Фаза 4 — рецензія, раунд 2 — FAIL: висота документа `Infinity` від `Svg` з величезним розміром; межа рамки зображення, підписи поділок (нотатка «Результат»); беклог — позиційний елемент неправильного типу (W14) |
| 2026-11-26 | Фаза 4 — рецензія, раунд 3 — WARNINGS: блок вузького графіка ширшає з віссю; раунд 4 (`confirm`) — PASS; verify — регресія 83/83, `rsvg-convert` усіх малюнків проб; фаза [DONE] |
