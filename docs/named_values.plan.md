# Implementation Plan: Іменовані значення (мод named-values)  {#PL_NVAL}

> **Code:** PL_NVAL
> **Status:** completed
> **Created:** 2026-12-12
> **Updated:** 2026-12-13
>
> **Concept:** [C_NVAL](./named_values.concept.md)
> **Specification:** [SP_NVAL](./named_values.sp.md)
> **Depends on:** —
> **Used by:** —
>
> Реалізація мода `mods/named-values` вісьмома фазами (восьма — навичка мода). Перша — поділ SP_NVAL на парасольку й дочірні файли та жива проба контрактів хоста на пробному плагіні: вона закриває перевірки DEC_02 і DEC_07 концепту та SP_NVAL_DEC_02. Далі — ядро посилань, простори й розв'язання, хуки викликів і маскування, інструмент `values`, зв'язування з хостом і, наостанок, живий прогін на моді з перевіркою цінності.

## Goal

Агент і субагенти повторюють у викликах ті самі шляхи, логіни, токени й великі проміжні результати. Кожен повтор коштує токенів, а секрет, який агент бачить, лишається в контексті й у транскрипті. Коли план виконано, мод `mods/named-values` — плагін маркетплейсу `claudemods` рівня user — дає агентові й субагентам іменовані значення ([C_NVAL](./named_values.concept.md)):

- посилання `※name`, `※SPACE::name`, `※name@sh`, `※name«text»` і екранування `※※` у будь-якому рядковому полі будь-якого виклику; мод розгортає їх поза моделлю;
- вміст прихованих значень мод маскує в результатах, відмовах, помилках інструментів, звітах субагентів і доставках;
- позначка `※→name` зберігає результат виклику як значення сесії, не показуючи його;
- інструмент `values` дає перелік, читання, запис, видалення й спільний вжиток значень у просторах SESSION, PROJECT і GLOBAL, а також вбудовані значення RUNTIME;
- виклик, вхід якого мод змінив, іде без діалогу дозволу, крім виклику під правилом `ask` людини, виклику, що не є читанням, у режимі плану, й інструмента, якому потрібна людина (межа хоста, DEC_02 і 3.8 концепту), а `deny` ядра лишається.

Очікуваний результат:

- у сесії з модом агент пише `ls ※PROJECT::repo_dir`, і команда виконується зі шляхом;
- після `gh auth token ※→tok` виклик `curl -H "Authorization: Bearer ※tok" …` проходить, а токена немає ні в контексті, ні в транскрипті;
- живий прогін перевіряє можливості на справжньому моді, рахує посилання, які мод відмовив через невідоме ім'я, і міряє ціну мода в токенах і часі — перевірка цінності з [1.2 концепту](./named_values.concept.md#C_NVAL_01_02) (мета мода — можливості агента, не економія токенів).
- навичка `named-values:using-values` вчить агента цих можливостей: короткий опис у тексті навички, сценарії й довідник — документи, які віддає операція `guide` інструмента `values` (фаза 8; [3.9 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_09)).

## Technology Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Мова й місце | TypeScript, `mods/named-values/` (`.claude-plugin/plugin.json`, `hooks/hooks.json`, `hooks/*.ts`, `tests/*.test.ts`, `tsconfig.json`) | модулі хуків хоста, шаблон портів (CLAUDE.md, «Ports pattern»); правило STRUCT-02 |
| Розклад модулів | чисті модулі за контрактами SP_NVAL: `texts.ts` (тексти, константи, схема інструмента), `refs.ts` (граматика, ParseItems, Expand, ShellQuote, RefText), `toml.ts` (підмножина TOML: розбір і хірургічний запис), `space.ts` (файли просторів, простір сесії, резервування), `lock.ts` (замок), `resolve.ts` (Resolve, Lookup, джерела, вбудовані), `mask.ts` (множина маскування, `retired`, Mask, MaskText), `calls.ts` (OnToolCall, OnToolCheck), `agents.ts` (OnAgentSpawn, OnAgentReport, OnReceive, OnAppend), `tool.ts` (`values`), `sweep.ts`; `register.ts` лише зв'язує | [PL_NVAL_DEC_03](#PL_NVAL_DEC_03); модулі згруповано за дочірніми частинами специфікації (крок A фази 1): `refs` — `refs.sp`; `toml`, `space`, `lock`, `resolve`, `sweep` — `storage.sp`; `mask`, `calls`, `agents` — `hooks.sp`; `tool` — `tool.sp`; `texts` — §01_07–§01_09 парасольки |
| Розбір посилань і маскування | скан за індексом (`indexOf` від `※`), без регулярних виразів із суміжними квантифікаторами; маскування — від довшого вмісту до коротшого, заміна циклом `indexOf`; членство — `Set` | PERF-01, PERF-03; вхід пишуть модель і людина |
| Підмножина TOML | власний розбір і хірургічний запис, перенесені з прототипу спайку `q2-toml-subset.js` (`.dev_flow/cache/live-test/named-values-forms/`) | модулі хуків без залежностей npm; [SP_NVAL_DEC_01](./named_values.sp.md#SP_NVAL_DEC_01) |
| Запис файлів | `$.fs.write` у `<file>.tmp` поруч, потім `$.fs.rename` поверх файлу: перенесення одним кроком на тому самому пристрої, новий файл належить лише власникові (типи хоста 2.1.339, `fs.rename`, `fs.copy`); теки — `$.process.run(['sh', '-c', 'umask 077 && mkdir -p "$1" && chmod 700 "$2" "$1"', 'sh', dir, root])`, як `mkdir` у `mods/context-editor/hooks/register.ts` (`chmod 700 "$2" "$1"`): `root` — тека мода `$HOME/.claude/named-values/`, її режим 700 ставиться й тоді, коли тека вже була; у `$.fs` немає створення теки, а `mkdir -m` дає режим лише останній теці; теки мода створюються до першого `$.fs.write`, бо `$.fs.write` сам створює відсутні теки з режимом за umask | [§02_09](./named_values.storage.sp.md#SP_NVAL_02_09), режими 700 і 600 з [§01_01](./named_values.sp.md#SP_NVAL_01_01) |
| Замок | тека `<file>.lock`, створена `mkdir` через `$.process.run` (атомарно); покинутий замок перебирається перейменуванням — алгоритм `takeLock`/`releaseLock` з `mods/context-editor/hooks/lock.ts`, скопійований, бо плагін не імпортує модулі іншого плагіна | форма SP_ENV_02_02, яку називає [§02_09](./named_values.storage.sp.md#SP_NVAL_02_09) |
| Джерела | `$.process.run(['printenv', NAME])` для `env`; `$.process.run(argv, { timeoutMs: SOURCE_TIMEOUT_MS })` для `command`, без оболонки; вивід понад VALUE_MAX — `NV_SOURCE_FAILED` | [§02_02](./named_values.storage.sp.md#SP_NVAL_02_02); `$.env.get` читає лише імена-літерали |
| Пам'ять процесу | пам'ять модуля в `register.ts`: час завантаження модуля, множина переписаних викликів за `tool_use_id`, кеш знімків за (час зміни, розмір), `sources`, `used`, `retired`; чисті модулі отримують її як порт. Перезавантаження модуля скидає її: `sources` читаються наново, `used` відновлюється з `space.json`, `retired` — ні (межа з [§01_10](./named_values.sp.md#SP_NVAL_01_10)) | [§01_10](./named_values.sp.md#SP_NVAL_01_10), [§02_10](./named_values.storage.sp.md#SP_NVAL_02_10) |
| Хуки хоста | `tool.call` і `tool.check` без матчера (по одному в модулі), `agent.spawn`, `agent.report`, `session.receive`, `session.append` (двері `prompt` і `delivery`, origin `peer`), `prompt.submit` (промпт `peer`, доставлений у хід, що йде), `session.start` (прибирання); інструмент — `$.tool.register` з `isDeferred: false`; на `list`, `read` і `guide` інструмента `values` відповідає той самий хук `tool.call` мода через `valuesNext`, до перевірки дозволу (хуки `tool.call` плагінів під модом їх не бачать, plugin-hooks 170); `write`, `delete` і `share` проходять перевірку дозволу (OnToolCheck: `ask` ядра → `allow`), і відповідає на них хук `tool.run` з матчером повної назви | одинадцять можливостей хоста з [4.1 концепту](./named_values.concept.md#C_NVAL_04_01); хук `tool.call` без матчера вже мають context-editor і visual, тож нових утрат (фонове перенесення веб-запиту, живий вивід) мод не додає |
| Навичка мода | файли `mods/named-values/skills/using-values/` (`SKILL.md`, `scenarios.md`, `reference.md`); хост знаходить навичку в теці `skills/` плагіна сам; документи читає порт операції `guide` через `$.fs.read` від `$.plugin.root`; межі й узгодженість із `texts.ts` — скрипт `tests/skill-check.sh` за зразком `mods/visual/tests/skill-check.sh` (тести мода файлів не читають) |
| Повна назва інструмента | `<tool>` у REFUSAL, CAPTURE_CARD і SPAWN_LINE — назва з відповіді `$.tool.register` на `session.start` (до неї — OWN_TOOL `mcp__named-values__values`, форма назв інструментів context-editor); матчер хука `tool.run` пише ту саму назву літералом | STRUCT-08; фаза 6 звірила назву (димовий запуск) |
| Тести й типи | `claude plugin test mods/named-values` (`claude-code/testing`, підробні порти); під час фаз — лише тести зміненого (тимчасова тека з `hooks/` і вибраними файлами тестів); `tsc` — `tsconfig.json` над `.claude-plugin/types/`, яку хост пише при `--plugin-dir` (мод не керований), інакше тимчасовий tsconfig із вбудованими типами | CLAUDE.md, «Commands»; пам'ять проєкту «лише зачеплені тести» |
| Розробка й установлення | розробка й живі прогони — окремий процес `claude --plugin-dir mods/named-values`; рядок `named-values` у `.claude-plugin/marketplace.json`; установлення в user scope — після фази 7, за словом розробника | [PL_NVAL_DEC_04](#PL_NVAL_DEC_04); `visual@claudemods` встановлено так само |
| Моделі живих прогонів | `claude-sonnet-5-5` для всіх живих прогонів: проба фази 1, димовий запуск фази 6, прогін фази 7 | розробник на кроці B фази 1: «Краще перевіряти лише на sonnet»; [§05_03](./named_values.verify.sp.md#SP_NVAL_05_03) («sonnet; довша сесія») |

## Required Knowledge

| Kind | Ref | Applies to | Note |
|------|-----|-----------|------|
| rule | CONC-01 | фази 3–6 | сесія, корінь і тека сховища — один раз на операцію (виклик чи операцію `values`) |
| rule | CONC-02 | фази 3, 4 | StoreCapture і WriteEntry комітять після останньої перевірки резервування й замка |
| rule | STRUCT-01 | фази 2–6 | тексти, константи, коди помилок і список виключених полів — лише в `texts.ts` |
| rule | STRUCT-02 | фази 2–6 | рішення — у чистих модулях з тестами; `register.ts` лише зв'язує |
| rule | STRUCT-03 | фази 3, 6 | корінь проєкту (ключ PROJECT, вбудоване `project_root`) — з `$.session.root()`, ніколи з `$.session.cwd()` |
| rule | STRUCT-05 | фаза 5 | не застосовується, з обґрунтуванням: `values` за задумом служить і субагентам (3.6 концепту), стан просторів спільний для всіх агентів сесії |
| rule | STRUCT-06 | фаза 5 | схема `values` називає кожну межу: VALUE_MAX для `value`, 500 символів `note`, формат `lines`, переліки `op`, `space`, `to` |
| rule | STRUCT-07 | фаза 5 | відповіді `list`, `write`, `share` називають значення й простір, не лише кількість |
| rule | STRUCT-08 | фази 2, 6 | REFUSAL, CAPTURE_CARD, SPAWN_LINE — з повною назвою інструмента |
| rule | ERR-01 | фази 3, 6 | збої прибирання, NoteUsed і фонової роботи — рядок налагодження з міткою й помилкою, без вмісту значень |
| rule | PERF-01, PERF-02, PERF-03 | фази 2–4 | скан за індексом; межа часу джерела рахує весь запуск, межа роботи Expand — кожне вставлене посилання й кожен розібраний і дописаний символ ([SP_NVAL_DEC_10](./named_values.sp.md#SP_NVAL_DEC_10)); `Set` для членства |
| rule | DOC-01 | фази 1, 7 | зміна правила за результатами проби чи прогону — у всіх твердженнях концепту, специфікації й глосарія тією самою правкою |
| rule | PROC-01 | усі | час у документах і файлі задачі — з годинника чи git |
| rule | STRUCT-08 | фаза 8 | навичка й документи називають `mcp__named-values__values` у кожному прикладі виклику: агент читає їх без виклику інструмента перед ними |
| skill (apply) | `claude-code/plugin-hooks-lists.md` (пункт 143) | фаза 8 | `skill.prompt` плагіна рівня user `sec-default` оминає: текст навички статичний, поточних значень у ньому немає |
| skill (apply) | `claude-code/plugin-hooks.md` (+ теми `api`, `context`, `dev`; пункти 152–168, з них 159–168 — проба фази 1 на 2.1.346; `messaging` — пункти 109 і 113 про `session.receive`, 163 і 167; `lists` — пункт 143: `skill.prompt` не доходить до плагіна рівня user) | фази 1, 4, 6 | здебільшого `stale`: фаза 1 звіряє наживо те, на що спираються фази 4 і 6 |
| skill (apply) | `context-editing/named-values-evidence.md` | фази 1, 2, 7 | `current`: ціна форм і маркерів у токенах, точність, TOML проти YAML, пастки 6–8 |
| skill (update) | `claude-code/plugin-hooks-context.md`, `plugin-hooks-api.md` | фаза 1 | нові пункти: `agent.report` і `session.receive` у плагіні рівня user, текст `{ deny }` після виконання, режим плану, якщо проба покаже нове |
| skill (update) | `context-editing/named-values-evidence.md` | фази 1, 7 | точність форм на sonnet, виміри економії й накладних витрат |
| tool | `claude plugin validate`, `claude plugin test`, `tsc`, драйвери `drive.py` і `term.py` (`.dev_flow/cache/live-test/named-values-probe/`), `usage.py` (`dec10-probe`) | фази 1–7 | команди з CLAUDE.md і кешу живих тестів |

## Progress

- [x] [Phase 1 — Поділ SP_NVAL і жива проба контрактів хоста](#PL_NVAL_P1)
- [x] [Phase 2 — Скелет мода й ядро посилань](#PL_NVAL_P2)
- [x] [Phase 3 — Простори, файли й розв'язання](#PL_NVAL_P3)
- [x] [Phase 4 — Хуки викликів і маскування](#PL_NVAL_P4)
- [x] [Phase 5 — Інструмент values](#PL_NVAL_P5)
- [x] [Phase 6 — Зв'язування з хостом і пакування](#PL_NVAL_P6)
- [x] [Phase 7 — Живий прогін на моді й перевірка цінності](#PL_NVAL_P7)
- [x] [Phase 8 — Навичка мода](#PL_NVAL_P8)

## Phases

### Phase 1 — Поділ SP_NVAL і жива проба контрактів хоста [DONE]  {#PL_NVAL_P1}

**Depends on:** none
**Implements:** поділ специфікації ([PL_NVAL_DEC_02](#PL_NVAL_DEC_02)); перевірки [DEC_02](./named_values.concept.md#C_NVAL_DEC_02) (`deny` правил людини лишається) і [DEC_07](./named_values.concept.md#C_NVAL_DEC_07) (модель пише форми за описом інструмента) концепту; розв'язання [SP_NVAL_DEC_02](./named_values.sp.md#SP_NVAL_DEC_02) (довідка захоплення через `{ deny }`)
**Verify:** [SP_NVAL_05_03](./named_values.verify.sp.md#SP_NVAL_05_03) — усі рядки на пробному плагіні, крім доставки тімейта, коли команда агентів на цій машині не запускається: тоді `unobserved` з причиною й пункт беклогу (прогін P6); [SP_NVAL_05_02](./named_values.verify.sp.md#SP_NVAL_05_02) — I2 (живі шляхи) і I3; [SP_NVAL_05_04](./named_values.verify.sp.md#SP_NVAL_05_04) — «Режим плану, інструмент людини». Плюс: набір якорів корпусу до й після поділу однаковий; протокол проби з версією хоста — у `.dev_flow/cache/live-test/named-values-probe/`, з рядком у `_index.yaml` кешу.
**Result:** крок A — SP_NVAL поділено (коміт `3e14e0a`). Крок B — 12 запусків `claude` 2.1.346 на sonnet (протокол `.dev_flow/cache/live-test/named-values-probe/stepB/protocol.md`): форми за описом інструмента — 21 з 22; режим auto, довідка захоплення через `{ deny }`, субагент і фоновий звіт, маскування й схема виходу, режим плану, порядок із context-editor — pass; `deny` правил людини лишається; `ask` правила людини стоїть над allow мода — межа хоста (DEC_02 концепту); повідомлення субагента головній розмові не проходить `session.receive` — маскування в `session.append` (§02_07); доставка тімейта — unobserved (беклог). Крок C — результати в концепті, специфікації, навичці `plugin-hooks` (пункти 159–168) і `named-values-evidence`; беклог раунду 10 (TD_20261212_174135_named-values-round10) закрито.

**Крок A — поділ SP_NVAL.** Після правок раунду 8 рецензії специфікація має 12 374 слова: це понад `hard_split` (12 000), тож новий текст у неї йде лише після поділу, а результати проби лягають уже в дочірні файли. Розділи переносяться дослівно, з тими самими якорями:

| Файл | Розділи | Слів (виміряно після поділу) |
|------|---------|---------------|
| `named_values.sp.md` — парасолька | вступ, Contents, таблиця дочірніх файлів, §01_01, §01_02, §01_07–§01_10, §03, §04, §05, §06, DEC_01–DEC_09, Changelog | 7 423 |
| `named_values.refs.sp.md` | §01_05, §02_01, §02_03 | 1 092 |
| `named_values.storage.sp.md` | §01_03, §01_04, §01_06, §02_02, §02_09, §02_10 | 1 993 |
| `named_values.hooks.sp.md` | §02_04–§02_07 | 1 363 |
| `named_values.tool.sp.md` | §02_08 | 1 234 |

Порядок — процедура поділу з довідника масштабування документів: перевірити набір якорів, перенести розділи, переписати парасольку, виправити частину шляху в кожному посиланні корпусу (концепт, глосарій, цей план, пункти `todos`, навичка `named-values-evidence`, файл задачі), записати рядок `structural-event` у Changelog парасольки й кожного дочірнього файлу. `docs/_index.md` лишає в таблиці документів один рядок парасольки, а мапа префіксів веде кожен якір до файлу, що його тримає (як для SP_CTX). Фаза коду читає дочірній файл своїх модулів, спільні розділи парасольки (§01_01, §01_02, §01_07–§01_10, §03, §04, §05, DEC) і названі в її Implements розділи інших файлів — наприклад, Lookup з §02_08 у фазі 3.

**Крок B — пробний плагін.** Розширити `nv-probe` (`.dev_flow/cache/live-test/named-values-probe/probe/hooks/register.ts`), не пишучи мода:

- підробні значення з `probe/values.json`, серед них приховане `s` довжиною від 12 символів;
- найпростіше розгортання `※name`, `※SPACE::name`, `※name@sh`, `※name«text»`, `※※` і захоплення `※→name`; це не код мода, а стенд для поведінки хоста;
- `tool.check`: `ask` → `allow` з ALLOW_REASON для переписаних викликів;
- після виконання з позначкою захоплення — `{ deny: CAPTURE_CARD }`;
- маскування результату, `{ deny }` для помилки, `agent.spawn` із SPAWN_LINE, маскування в `agent.report` і `session.receive`;
- заглушка інструмента `values` зі справжнім TOOL_DESCRIPTION з [§01_08](./named_values.sp.md#SP_NVAL_01_08) — для сценарію форм;
- кожна подія пише в `out/<run>.hooks.jsonl`, що хук побачив і що повернув.

Прогони (усі — на sonnet, за словом розробника; ≤ 12 запусків `claude`; змінні `CLAUDE*` знято, plugin-hooks 90; `--permission-mode` явно; `※` через `screen -X stuff` — без `$`-розгортання, plugin-hooks 157; лише підробні значення):

| # | Сценарій ([§05_03](./named_values.verify.sp.md#SP_NVAL_05_03)) | Поверхня й режим | Модель | Записати |
|---|----------|------------------|--------|----------|
| P1 | Модель пише форми за описом інструмента | stream-json, default | sonnet | ≥ 10 задач, по кілька на кожну форму, без підказок у промпті; скільки форм записано за граматикою |
| P2 | Режим default без діалогу; правило заборони на розгорнутий вхід | термінал під screen, правило `ask` для Bash і `deny` на шлях зі значення | sonnet | діалогу немає; `deny` ядра лишається (DEC_02 концепту); текст відмови замасковано |
| P3 | Режим auto | stream-json, `--permission-mode auto`; другий запуск без пробного плагіна | sonnet | відмови класифікатора немає; без плагіна команда йде з буквальним `※` |
| P4 | Довідка захоплення | stream-json | sonnet | модель читає «… withheld its result: named-values: captured …»; другий виклик іде з токеном, результат замасковано; транскрипт тримає посилання (I3) |
| P5 | Субагент і фоновий звіт | stream-json | sonnet | SPAWN_LINE у промпті; виклик субагента розгорнуто; `agent.report` маскує фоновий звіт; що несе `agent.spawn` про тип субагента (для пункту беклогу `requires_vars`) |
| P6 | Доставка тімейта | термінал, команда агентів | sonnet | `session.receive` у процесі лідера маскує текст; якщо команда агентів на цій машині не запускається (tmux немає), — `unobserved` з причиною, пункт беклогу |
| P7 | Маскування й схема виходу | stream-json | sonnet | `{ result }` з RefText проходить перевірку схеми Read і Bash; помилку модель читає як помилку, замасковану |
| P8 | Режим плану, інструмент людини ([§05_04](./named_values.verify.sp.md#SP_NVAL_05_04)) | термінал | sonnet | вердикт хоста лишається |
| P9 | Порядок із context-editor | будь-який з P4–P7 (керований context-editor стоїть зовні) | — | його записи й архіви тримають посилання й замасковані результати |

**Крок C — результати.** SP_NVAL_DEC_02 → `resolved` з датою й посиланням на протокол, або змінене рішення разом із правкою контрактів. Перевірки DEC_02 і DEC_07 концепту — рядки в changelog концепту. Контракт, якого хост не тримає, змінює концепт і специфікацію до фази 4 (DOC-01). Нові пункти навички `plugin-hooks` — з номерами й версією хоста; точність форм на sonnet — у `named-values-evidence.md`.

### Phase 2 — Скелет мода й ядро посилань (`mods/named-values/`, `hooks/texts.ts`, `hooks/refs.ts`) [DONE]  {#PL_NVAL_P2}

**Depends on:** Phase 1 (форми й тексти, підтверджені наживо)
**Implements:** [§01_05](./named_values.refs.sp.md#SP_NVAL_01_05), [§01_07](./named_values.sp.md#SP_NVAL_01_07), [§01_08](./named_values.sp.md#SP_NVAL_01_08), [§01_09](./named_values.sp.md#SP_NVAL_01_09), [§01_10](./named_values.sp.md#SP_NVAL_01_10) (Item, Error), [§02_01](./named_values.refs.sp.md#SP_NVAL_02_01), [§02_03](./named_values.refs.sp.md#SP_NVAL_02_03), [§03_02](./named_values.sp.md#SP_NVAL_03_02) (I1, I7), [SP_NVAL_DEC_04](./named_values.sp.md#SP_NVAL_DEC_04), [SP_NVAL_DEC_07](./named_values.sp.md#SP_NVAL_DEC_07), [SP_NVAL_DEC_10](./named_values.sp.md#SP_NVAL_DEC_10)
**Verify:** [SP_NVAL_05_01](./named_values.verify.sp.md#SP_NVAL_05_01) — рядки ParseItems (5) і Expand (7, з межею роботи); [SP_NVAL_05_02](./named_values.verify.sp.md#SP_NVAL_05_02) — I1, I7 (з підробним Resolve); [SP_NVAL_05_04](./named_values.verify.sp.md#SP_NVAL_05_04) — «Ключ словника AI_DSL у файлі, який пише агент», «`※` перед кирилицею чи цифрою», «Два захоплення в одному виклику», «Уточнення після запасного вмісту». Плюс: `claude plugin validate` і `tsc` проходять на скелеті.
**Result:** скелет `mods/named-values/` (маніфест, `hooks.json`, `tsconfig.json`, `register.ts` без хуків), `hooks/texts.ts` (тексти §01_08, TOOL_DESCRIPTION дослівно зі специфікації, константи §01_09, коди помилок, закритий перелік полів), `hooks/refs.ts` (ParseItems, Expand з межею роботи [SP_NVAL_DEC_10](./named_values.sp.md#SP_NVAL_DEC_10) — прогалину знайшов код, рішення розробника «Посилання + символи», ShellQuote, RefText), `tests/refs.test.ts` — 21 тест; `claude plugin validate` і `tsc` strict проходять; рецензія — раунди 13 (full) і 14 (confirm), без блокувальних; рекомендаційні знахідки раунду 14 — у беклозі задачі.

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| маніфест і хуки | `.claude-plugin/plugin.json`, `hooks/hooks.json`, `tsconfig.json` | плагін `named-values`; `register.ts` спершу без хуків, щоб `validate` проходив |
| тексти й константи | `hooks/texts.ts` | §01_08 і §01_09; коди помилок; список виключених полів (власний вхід мода, `prompt` і `description` Agent, `description` Bash) |
| ядро посилань | `hooks/refs.ts` | ParseItems, Expand над портом `resolve(name, space)`, ShellQuote, RefText |
| тести | `tests/refs.test.ts` | рядки з позначкою `keep` у §05_01 — тести, що лишаються в наборі |

Notes:
- Expand ходить по кожному рядковому полю входу вглиб і пропускає виключені поля за назвою інструмента; вкладені посилання розгортає з лічбою глибини й перевіркою циклу; вміст захопленого значення лишається непрозорим.
- Помилки збираються всі, а не до першої: REFUSAL називає кожну причину.

Pseudocode sketch:
    ON parseItems(s):
        i = 0; items = []
        WHILE (j = s.indexOf(MARK, i)) >= 0:
            push text s[i..j]
            IF s[j+1] == MARK: push text MARK; i = j + 2; CONTINUE
            IF s[j+1] == '→': capture = readName(j+2) + modifiers(@show|@overwrite)
            ELSE IF startsName(s[j+1]): ref = [SPACE '::'] name, modifiers(@sh), [«fallback до першого », modifiers(@sh)]
            ELSE: push text MARK; i = j + 1; CONTINUE
            push capture or ref; i = end of it
        push text s[i..]; RETURN merged items

### Phase 3 — Простори, файли й розв'язання (`hooks/toml.ts`, `hooks/space.ts`, `hooks/lock.ts`, `hooks/resolve.ts`, `hooks/sweep.ts`) [DONE]  {#PL_NVAL_P3}

**Depends on:** Phase 2
**Implements:** [§01_01](./named_values.sp.md#SP_NVAL_01_01)–[§01_04](./named_values.storage.sp.md#SP_NVAL_01_04), [§01_06](./named_values.storage.sp.md#SP_NVAL_01_06), [§02_02](./named_values.storage.sp.md#SP_NVAL_02_02) (Resolve, `readSource`, `sources`), Lookup ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)), [§02_09](./named_values.storage.sp.md#SP_NVAL_02_09), [§02_10](./named_values.storage.sp.md#SP_NVAL_02_10), [§03_01](./named_values.sp.md#SP_NVAL_03_01), [§03_02](./named_values.sp.md#SP_NVAL_03_02) (I4, I6), [§04](./named_values.sp.md#SP_NVAL_04), [SP_NVAL_DEC_01](./named_values.sp.md#SP_NVAL_DEC_01), [SP_NVAL_DEC_06](./named_values.sp.md#SP_NVAL_DEC_06), [SP_NVAL_DEC_08](./named_values.sp.md#SP_NVAL_DEC_08)
**Verify:** [SP_NVAL_05_01](./named_values.verify.sp.md#SP_NVAL_05_01) — рядки Resolve (3) і WriteEntry (3, з них «файл понад FILE_MAX після запису»); [SP_NVAL_05_02](./named_values.verify.sp.md#SP_NVAL_05_02) — I4, I6; [SP_NVAL_05_04](./named_values.verify.sp.md#SP_NVAL_05_04) — «Файл людини з помилкою», «`PROJECT` іншого кореня з тим самим ключем», «Дві сесії пишуть `GLOBAL`» (на рівні простору: WITH lock і WriteEntry; `write` — у фазі 5), «Покинутий замок», «Команда-джерело висить», «Джерело змінено людиною», «`command` понад межу», «Таблиць понад межу», «Паралельні захоплення на межі», «Покинуте резервування» (половина простору: покинуте не рахується до межі й вилучається наступним записом; `write tok` — у фазі 5), «Вивід джерела понад межу». Плюс: перенесений розбір TOML проходить випадки прототипу спайку; частини рядків, які закінчуються маскуванням чи відповіддю хука й тому перевіряються у фазі 4 («Обірваний StoreCapture», «Нечитаний `space.json`», «Змінене джерело», «Резервування вилучено як покинуте»), тут — на рівні простору: StoreCapture повертає «не записано», нечитаний `space.json` відкладено вбік, `sources` тримає один запис на значення.

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| підмножина TOML | `hooks/toml.ts` | розбір за [§01_03](./named_values.storage.sp.md#SP_NVAL_01_03) з рядком помилки; хірургічний запис запису: інші байти, CRLF і кінцевий перенос — без змін |
| простори | `hooks/space.ts` | ReadSpace з кешем знімка, WriteEntry, простір сесії `space.json` і `values/<name>`, Reserve, Release, StoreCapture, NoteUsed, FlushUsed, позначка покинутого резервування в пам'яті процесу; порт `SpaceIO` (`read`, `write`, `rename`, `stat`, `list`, `remove`, `mkdir`, `now`) |
| замок | `hooks/lock.ts` | `takeLock` і `releaseLock` за алгоритмом context-editor, порт `LockIO` |
| розв'язання | `hooks/resolve.ts` | Resolve (затінення SESSION → PROJECT → GLOBAL, RUNTIME для вбудованих), Lookup для `share`, ListValues — доступні значення за просторами з затіненням (дані операції `list` фази 5 і SPAWN_LINE фази 4), `readSource` через порт `SourceIO` (`env`, `run`), `sources` — один запис на значення |
| прибирання | `hooks/sweep.ts` | SweepSessions: раз на добу (`.sweep`), теки без змін SESSION_KEEP_DAYS днів, крім поточної |
| тести | `tests/toml.test.ts`, `tests/space.test.ts`, `tests/resolve.test.ts`, `tests/sweep.test.ts` | рядки Verify; підробна файлова система в пам'яті |

Notes:
- Резервування живе з `at` не раніше за час завантаження модуля; покинуті вилучає наступний запис у `space.json` під замком.
- Наявне видиме значення, що стає прихованим, — спершу запис із `hidden = true`, потім вміст; новий вміст — спершу файл `values/<name>`, потім запис.
- Замок — без вкладення ([§02_09](./named_values.storage.sp.md#SP_NVAL_02_09)): крок бере замок на своє тіло й знімає до повернення, ніколи на час роботи інструмента; кілька замків — у порядку SESSION, PROJECT, GLOBAL; NoteUsed у Resolve лише додає відкладену зміну `used`, а FlushUsed пише відкладені зміни раз на виклик; усередині `share` із простору сесії NoteUsed пише під уже взятим замком сесії, а в `share` з `move` прихованого значення людини — під власним замком `space.json` після зняття замків просторів людини ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)); за зайнятого замка зміни лишаються відкладеними; Release чи StoreCapture без замка позначають резервування покинутим у пам'яті процесу.

**Result:** 2026-12-12 — модулі `toml.ts` (розбір і хірургічний запис підмножини, лічба кодових точок і байтів нативними regex), `lock.ts` (алгоритм context-editor і `withLock`), `space.ts` (ReadSpace з кешем знімка, WriteEntry у файл людини, простір сесії: `withSession`, Reserve, Release, StoreCapture, NoteUsed, FlushUsed, пам'ять процесу), `resolve.ts` (Resolve, джерела з одним записом на значення, Lookup, ListValues), `sweep.ts`; тести `toml`, `space`, `resolve`, `sweep` (32 нових після рецензії, разом із фазою 2 — 53) і `tests/fs-fixtures.ts` — підробна файлова система, замок і годинник у пам'яті. Код знайшов дві прогалини специфікації, закриті рішеннями агента до коду й оголошені розробникові: запис, після якого файл людини перейшов би FILE_MAX, — `NV_TOO_BIG`; файл `PROJECT` іншого кореня з тим самим ключем не переписується — `NV_SPACE_UNREADABLE`. Цикл по символах у середовищі хуків повільний (~130 нс на символ), тож лічба й перевірки рядків — нативними regex і `replace` (plugin-hooks 169). Порти: SpaceIO — ще `debug`; LockIO — ще `now`, `sleep`, `debug`. Рецензія, раунд 15: записи простору сесії — об'єкти без прототипу (імена `constructor`, `toString`, `__proto__`), тека замка — до замка (`withPersonLock`, `withSession`), відкладені зміни `used` — за станом на запис, розбір рядків `"…"` і `"""…"""` — лінійний; решта рекомендацій — TD_20261212_214624_named-values-round15.

### Phase 4 — Хуки викликів і маскування (`hooks/mask.ts`, `hooks/calls.ts`, `hooks/agents.ts`) [DONE]  {#PL_NVAL_P4}

**Depends on:** Phase 3; Phase 1 (контракти `{ deny }`, `{ result }`, `agent.report`, `session.receive`)
**Implements:** [§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04), [§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05), [§02_06](./named_values.hooks.sp.md#SP_NVAL_02_06), [§02_07](./named_values.hooks.sp.md#SP_NVAL_02_07), [§01_10](./named_values.sp.md#SP_NVAL_01_10) (`used`, `retired`, `sources`), [§03_02](./named_values.sp.md#SP_NVAL_03_02) (I2, I3, I5 для захоплення, I6), [SP_NVAL_DEC_02](./named_values.sp.md#SP_NVAL_DEC_02), [SP_NVAL_DEC_03](./named_values.sp.md#SP_NVAL_DEC_03), [SP_NVAL_DEC_05](./named_values.sp.md#SP_NVAL_DEC_05), [SP_NVAL_DEC_09](./named_values.sp.md#SP_NVAL_DEC_09)
**Verify:** [SP_NVAL_05_01](./named_values.verify.sp.md#SP_NVAL_05_01) — рядки OnToolCall (6), Mask (4), OnToolCheck (2), OnAgentReport (1), OnReceive (3), OnAppend (2); [SP_NVAL_05_02](./named_values.verify.sp.md#SP_NVAL_05_02) — I2 (unit), I3 (вхід, який OnToolCall передає ядру, — новий об'єкт, а вхід події лишається незмінним), I5 (захоплення `@show`), I6; [SP_NVAL_05_04](./named_values.verify.sp.md#SP_NVAL_05_04) — «Паралельні субагенти захоплюють одне ім'я», «Захоплення понад VALUE_MAX», «Короткий прихований результат», «Видалене приховане значення людини», «Нечитаний `global.toml`», «Обірваний StoreCapture», «Нечитаний `space.json`», «Змінене джерело», «Резервування вилучено як покинуте», «Перезавантаження модуля», «`@show` над прихованим», «Видалене приховане значення сесії», «Пам'ять маскування переповнена», «Межа символів `retired`», «Людина зняла `hidden`», «Людина повернула давніший вміст і зняла `hidden`», «Приховане значення, записане моделлю буквально», «FlushUsed за зайнятого замка», «Замок зайнятий після виклику», «Рядок промпту від субагента», «Кілька нових прихованих посилань за зайнятого замка».

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| маскування | `hooks/mask.ts` | MaskSet (приховані сесії, `used`, `retired` з межами й витісненням найстарішого, файли `values/` без запису), Mask результату, MaskText |
| виклики | `hooks/calls.ts` | OnToolCall (Expand → `{ deny }` REFUSAL до виконання; FlushUsed; Reserve; виклик ядра; захоплення → StoreCapture і `{ deny: CAPTURE_CARD }`; помилка → CAPTURE_SKIPPED; Mask кожного результату; збій хука до `next` — `deny`, після — RESULT_WITHHELD), OnToolCheck (`ask` → `allow` для переписаних) |
| агенти й доставки | `hooks/agents.ts` | OnAgentSpawn (SPAWN_LINE до SPAWN_NAMES_MAX імен з ListValues фази 3), OnAgentReport (MaskText, REPORT_WITHHELD), OnReceive (MaskText для всіх, крім `bridge`; DELIVERY_WITHHELD), OnAppend (MaskText рядка дверей `prompt` з origin `peer`; DELIVERY_WITHHELD) |
| тести | `tests/mask.test.ts`, `tests/calls.test.ts`, `tests/agents.test.ts` | рядки Verify |

Pseudocode sketch:
    ON toolCall(e, next):
        ctx = context(e)                              # сесія, корінь, агент, знімки — раз на виклик
        x = expand(e input, ctx)
        IF x.errors: RETURN { deny: REFUSAL(x.errors) }
        IF pendingUsed AND NOT x.capture: flushUsed()   # один запис space.json на виклик
        IF x.capture: reserve(x.capture) else RETURN { deny: REFUSAL(code) }
        IF x.changed: rewritten.add(e.tool_use_id)
        r = next(x.changed ? x.input : e)
        IF x.capture: RETURN finishCapture(r, x.capture)   # StoreCapture, CAPTURE_CARD чи CAPTURE_SKIPPED
        RETURN mask(r, ctx)
    ON toolCheck(e, next):
        v = next(e)
        RETURN rewritten.has(e.tool_use_id) AND v.decision == 'ask' ? allow(ALLOW_REASON) : v

**Result:** 2026-12-12 — модулі `mask.ts` (MaskSet за побудовою на виклик: приховані значення сесії, файли `values/` без запису й залишки `.tmp`, приховані значення людини з `used`, `retired` з межами й витісненням найстарішого, порівняння з попередньою побудовою сесії; Mask і MaskText), `calls.ts` (OnToolCall: Expand, REFUSAL, FlushUsed, Reserve, захоплення з CAPTURE_CARD чи CAPTURE_SKIPPED, Mask кожного результату, захист від збою до й після `next`; OnToolCheck), `agents.ts` (OnAgentSpawn, OnAgentReport, OnReceive, OnAppend); тести `mask`, `calls`, `agents` (22 нових, разом — 74) і `tests/hook-fixtures.ts`; на старті — беклог раунду 15 (TD_20261212_214624); рецензія, раунд 17: побудови маскування по черзі, свіжі знімки після виконання інструмента, прибирання `sources`, кеш файлів за (mtime, байти)

### Phase 5 — Інструмент values (`hooks/tool.ts`) [DONE]  {#PL_NVAL_P5}

**Depends on:** Phases 3, 4
**Implements:** [§02_08](./named_values.tool.sp.md#SP_NVAL_02_08) (`list`, `read`, `write`, `delete`, `share` з Lookup і замками), LIST_TAIL ([§01_08](./named_values.sp.md#SP_NVAL_01_08)), I5 і половина I7 для `share` ([§03_02](./named_values.sp.md#SP_NVAL_03_02))
**Verify:** [SP_NVAL_05_01](./named_values.verify.sp.md#SP_NVAL_05_01) — рядки values (6); [SP_NVAL_05_02](./named_values.verify.sp.md#SP_NVAL_05_02) — I5, I7 (`share` захопленого значення лишає `origin = capture`); [SP_NVAL_05_04](./named_values.verify.sp.md#SP_NVAL_05_04) — «Запис у захоплюване ім'я», «`share` захоплюваного імені», «`share` прихованого значення людини з джерелом», «`share` у той самий простір», «`share` із `RUNTIME`», «`share` прихованого значення сесії», «Замок не тримається під час роботи інструмента», «Покинуте резервування» (`write tok` проходить), «Обірване приховане захоплення поверх власного видимого» (`read` — `NV_HIDDEN_READ`), «`share` з `move` прихованого значення людини з `used`», «`share` з `move` за зайнятого замка сесії», «`delete` у `RUNTIME`», «Дві сесії пишуть `GLOBAL`» (два `write`). Плюс: схема інструмента називає кожну межу входу (STRUCT-06).

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| інструмент | `hooks/tool.ts` | п'ять операцій, права (власник, `overwrite`, лише посилення, RO), межі (VALUES_MAX, LIST_MAX, READ_MAX, SEARCH_MAX), відповіді за форматом §02_08; відповідь проходить Mask |
| схема | `hooks/texts.ts` | JSON-схема входу з межами й переліками; TOOL_DESCRIPTION |
| тести | `tests/tool.test.ts` | рядки Verify |

**Result:** 2026-12-12 — модуль `tool.ts` (п'ять операцій за §02_08: WriteRules і DeleteRules для обох видів простору, `share` із замком сесії перед Lookup, умови перенесення до копії, NoteUsed копії прихованого значення; відповіді й відмови VALUES_ERROR, збій порту VALUES_FAILED), у `texts.ts` — схема входу VALUES_SCHEMA з усіма межами (STRUCT-06) і тексти відповідей, у `space.ts` — PutSessionValue і RemoveSessionValue (StoreCapture пише через першу); тести `tool` (15, разом — 95). На старті — беклог раундів 17–18 (TD_20261212_231655): значення `used` розв'язуються до черги побудов маскування, збій джерела пам'ятається до зміни файлу людини (`failed`), тести мутацій, що вижили. Прочитання коду, внесені в специфікацію: форми рядків `list` і `read`, тексти відповідей (§01_08), NV_BAD_OP для полів, `share` відмовляє за живого резервування імені до Lookup, старий прихований вміст після `write` і `delete` — у `retired` одразу, рядок §05_04 зайнятого замка — зі `space: GLOBAL`. Рецензія, раунд 19: `read` і `list` маскують вміст до рядків, пошуку, обрізання й перегляду (F1 must: інакше прихований вміст у видимому значенні виходив частинами, а пошук ставав оракулом підрядків) — `ToolDeps.pairs`; тести на 12 перевірок без тесту (S1), повтор джерела після FAILED_RETRY_MS (S2), `retired` після `share` (S3); решта — TD_20261213_000823_named-values-round19.

### Phase 6 — Зв'язування з хостом і пакування (`hooks/register.ts`, `hooks/hooks.json`, `.claude-plugin/marketplace.json`, `.session-view/map.json`, `CLAUDE.md`, `docs/_framework.md`, `README.md`) [DONE]  {#PL_NVAL_P6}

**Depends on:** Phases 1, 5
**Implements:** зв'язування десяти можливостей (одинадцята, подання промпту, — з фази 7) з [4.1 концепту](./named_values.concept.md#C_NVAL_04_01); SweepSessions на `session.start` ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)); тека сховища ([§01_01](./named_values.sp.md#SP_NVAL_01_01)); пам'ять процесу ([§01_10](./named_values.sp.md#SP_NVAL_01_10))
**Verify:** `claude plugin validate mods/named-values`, `claude plugin test mods/named-values` (увесь набір), `tsc`. Плюс: димовий запуск в окремому процесі (`--plugin-dir mods/named-values`, stream-json, sonnet) — одне посилання розгорнуто, одне захоплення, `values op=list`; інструмент `values` стоїть у переліку інструментів моделі (`isDeferred: false`); повна назва `values` з `$.tool.list()` збігається з `<tool>` у текстах; перевірка карти проєкту (`session_view` op `map`) — ok.

What to implement:
- `register.ts`: хуки `tool.call` і `tool.check` без матчера, `agent.spawn`, `agent.report`, `session.receive`, `session.append` (двері `prompt`), `session.start`; `$.tool.register` інструмента `values` з `isDeferred: false`; порти `SpaceIO`, `LockIO`, `SourceIO` над `$.fs` і `$.process.run`; пам'ять модуля; `.catch` у хуках, які можуть відмовити (`tool.call`, `tool.check`), за §02_04 і §02_06.
- Рядок `named-values` у маркетплейсі `claudemods`; відкат — за [§06_01](./named_values.sp.md#SP_NVAL_06_01): плагін вимикають чи прибирають із маркетплейсу, тека `$HOME/.claude/named-values/` лишається.
- Карта проєкту: об'єкт мода й його модулів, зв'язок із `docs.nval`; CLAUDE.md — третій мод у «What this repo is», «Commands» і «Architecture»; `docs/_framework.md` — розділ мода (шари модулів, де живе стан); `README.md` — розділ `named-values` поруч із розділами context-editor і visual: що робить мод, форми посилань, межі маскування з [3.2 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_02) і межі діалогу й режиму плану з [3.8](./named_values.mechanisms.concept.md#C_NVAL_03_08) — це «документація мода», яку називають 3.2 і 3.8 концепту.

**Result:** 2026-12-13 — на старті парасольку SP_NVAL поділено (§05 → `named_values.verify.sp.md`, 7 137 слів; пункт беклогу знято) і внесено N1–N4 раунду 20 (TD_20261213_000823; P1, P5 лишаються за тригером). `register.ts` зв'язує `session.start` (реєстрація `values` з `isDeferred: false`, SweepSessions у фоні), `tool.call` і `tool.check` без матчера, `agent.spawn`, `agent.report`, `session.receive`, `session.append` (двері `prompt`) і порти `SpaceIO`, `LockIO`, `SourceIO`; на `list` і `read` відповідає `valuesNext` (`calls.ts`) до перевірки дозволу, на `write`, `delete` і `share` — хук `tool.run` після перевірки, де мод дає allow (раунд 21, F3); залежності агентської події, що не прочиталися, ведуть у гілки збою хуків, і кожен хук має `.catch` з відповіддю своєї гілки збою. Маркетплейс, карта, CLAUDE.md, `docs/_framework.md`, README — розділи мода. Тести — 106; `tsc`, `validate` — ok. Димовий запуск на sonnet (`.dev_flow/cache/live-test/named-values-smoke/`): `values` у переліку з першого запиту, повна назва `mcp__named-values__values` = OWN_TOOL, посилання, захоплення, маскування, `values op=list`, відмова невідомого імені — pass; захопленого токена немає в транскрипті, потоці й журналі; теки 700, файли 600. Друга серія після раунду 21: `values write` — через `tool.check` (`ask` → `allow` мода) і `tool.run`; у режимі плану модель сама не викликала `write` (рядок режиму плану — фаза 7).

### Phase 7 — Живий прогін на моді й перевірка цінності [DONE]  {#PL_NVAL_P7}

**Depends on:** Phase 6
**Implements:** [§05_03](./named_values.verify.sp.md#SP_NVAL_05_03) — усі рядки на справжньому моді; перевірка цінності з [1.2 концепту](./named_values.concept.md#C_NVAL_01_02)
**Verify:** [SP_NVAL_05_03](./named_values.verify.sp.md#SP_NVAL_05_03) — усі рядки в терміналі й stream-json, з тим самим винятком доставки тімейта, що у фазі 1; рядок «Повідомлення субагента головній розмові» — і на початку ходу головної розмови, і посеред ходу; [SP_NVAL_05_04](./named_values.verify.sp.md#SP_NVAL_05_04) — «Режим плану, інструмент людини». Плюс: виміри записано в протокол `.dev_flow/cache/live-test/named-values-live/` з рядком у `_index.yaml` кешу.

What to measure:
| Вимір | Як | Записати |
|-------|----|----------|
| Економія токенів | три типові задачі проєкту, кожна двічі — без мода й з модом: довгий шлях, що повторюється в кількох викликах; великий вивід, захоплений і вжитий знову; токен через захоплення | вхідні й вихідні токени кожного запуску з транскрипту (`usage.py`), різниця |
| Невідомі імена | довша сесія на sonnet зі значеннями в трьох просторах | скільки посилань мод відмовив з `NV_UNKNOWN_NAME`, на скільки посилань загалом |
| Накладні витрати | рядки налагодження мода з часом від входу в `tool.call` до виклику ядра | медіана й 95-й перцентиль на виклик без посилань і з посиланнями |

Після прогону — питання розробникові про встановлення мода в user scope ([PL_NVAL_DEC_04](#PL_NVAL_DEC_04)); на його «так» — установлення й одна сесія, у якій мод завантажено з маркетплейсу.

**Result:** 2026-12-13 — на старті внесено беклог раунду 22 (TD_20261213_011319). 31 запуск `claude` 2.1.346 на sonnet у трьох серіях (дослідник `live7_20261213_011918`; протокол `.dev_flow/cache/live-test/named-values-live/protocol.md`, таблиця «Вердикти за хостами»). stream-json: рядки §05_03 — pass (форми, default без діалогу, auto, заборона, довідка захоплення, субагент, фоновий звіт, повідомлення субагента на початку ходу й посеред ходу — для моделі, маскування й схема виходу, порядок із context-editor); правило `ask` людини — відмова замість діалогу. Термінал (третя серія, за рецензією раунду 23, F1): default без діалогу, правило `ask` людини (діалог із розгорнутим входом), auto, заборона, довідка захоплення, субагент, фоновий звіт, повідомлення субагента на початку ходу й посеред ходу, маскування в Read, Bash і помилці, порядок із context-editor — pass. Форми (§05_03, перший рядок) прогнано лише в stream-json — рішення агента (Autonomy: full): опис інструмента й модель ті самі в обох хостах. «Доставка тімейта» — `unobserved` в обох хостах (команди агентів немає, plugin-hooks 175). §05_04: режим плану для `values write` — діалог у терміналі, одразу відмова в stream-json; правило `ask` людини на власний інструмент — `list` без діалогу, `write` — діалог у терміналі, відмова в stream-json. Перша серія знайшла дві прогалини маскування, виправлені в цій фазі: повідомлення субагента посеред ходу (тепер OnSubmit, `prompt.submit` з `turnId`; запас — OnAppend на дверях `delivery`) і приховане значення людини до першого вжитку (SP_NVAL_DEC_03 → D); друга й третя серії підтвердили обидва виправлення для моделі. Межа: транскрипт головної розмови тримає первісний текст повідомлення посеред ходу — у полі `origin.body` вкладення, а з вимкненим OnSubmit — у записі черги (plugin-hooks 172, 178). Виміри: економії токенів у трьох задачах немає (+2,6 %, +55 %, +3,3 % вхідних, −10…14 % вихідних; визначення інструмента ≈1 280 кешованих токенів у запиті); невідомих імен 0 на 128 посилань; накладні витрати — медіана 4–6 мс на виклик (p95 9–11 мс), тож пункт беклогу «швидший шлях маскування» не спрацював. Накладні міряла копія мода з рядками часу лише в теці дослідника (диф — `out/b3-measure.diff` протоколу).

### Phase 8 — Навичка мода (`mods/named-values/skills/using-values/`, `hooks/texts.ts`, `hooks/tool.ts`, `hooks/register.ts`) [DONE]  {#PL_NVAL_P8}

**Depends on:** Phase 7
**Implements:** [3.9 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_09) з [DEC_15](./named_values.concept.md#C_NVAL_DEC_15) і [DEC_16](./named_values.concept.md#C_NVAL_DEC_16); [§01_11](./named_values.sp.md#SP_NVAL_01_11), [§01_08](./named_values.sp.md#SP_NVAL_01_08) (TOOL_DESCRIPTION, SPAWN_LINE, GUIDE_FAILED), [§01_09](./named_values.sp.md#SP_NVAL_01_09) (SKILL_NAME, SKILL_DESC_MAX, SKILL_MAX, GUIDE_TOPICS, GUIDE_MAX), [§02_08](./named_values.tool.sp.md#SP_NVAL_02_08) (`guide`), [§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04) (`guide` у `valuesNext`), [§06_01](./named_values.sp.md#SP_NVAL_06_01) (рядок навички), [SP_NVAL_DEC_11](./named_values.sp.md#SP_NVAL_DEC_11); поділ концепту ([PL_NVAL_DEC_05](#PL_NVAL_DEC_05))
**Verify:** [SP_NVAL_05_01](./named_values.verify.sp.md#SP_NVAL_05_01) — рядки values «посібник», «тема посібника», «документ не читається», valuesNext «посібник до перевірки дозволу», Тексти «вказівки на навичку» (unit) і «skill-check.sh» (script); [SP_NVAL_05_03](./named_values.verify.sp.md#SP_NVAL_05_03) — «Навичка в переліку й посібник» (live, stream-json, sonnet). Плюс: `claude plugin validate mods/named-values`, `claude plugin test mods/named-values`, `tsc`, `sh mods/named-values/tests/skill-check.sh`.

**Крок A — поділ концепту C_NVAL** ([PL_NVAL_DEC_05](#PL_NVAL_DEC_05)). Після розділу 3.9 концепт має 9 830 слів, понад `soft_split` (8000). Розділ 3 (3.1–3.9, близько 2 830 слів) дослівно переходить у дочірній файл `named_values.mechanisms.concept.md` з тими самими якорями; парасолька тримає lead, Contents, розділи 1, 2, 4, DEC_01–DEC_16, Changelog і таблицю дочірніх файлів (близько 7 200 слів). Посилання на `#C_NVAL_03_*` з інших файлів (специфікація, план, глосарій, навички проєкту, задачі) отримують шлях дочірнього файлу, так само посилання між парасолькою й дочірнім файлом; мапа префіксів `docs/_index.md` веде `C_NVAL_03_*` до дочірнього файлу; рядок змін структурної події — в обох файлах. Перевірка — скрипт якорів: набір якорів до й після однаковий, жодне посилання не бите.

**Крок B — код.** `texts.ts`: SKILL_NAME, SKILL_DESC_MAX, SKILL_MAX, GUIDE_TOPICS, GUIDE_MAX, `guide` в OPS і READ_OPS, `topic` у VALUES_SCHEMA (перелік GUIDE_TOPICS), GUIDE_FAILED(topic), речення навички в SPAWN_LINE (TOOL_DESCRIPTION змінено разом зі специфікацією). `tool.ts`: операція `guide` через порт `ToolDeps.guide(topic)`. `register.ts`: порт — `$.fs.read` файлу `${$.plugin.root}/skills/${SKILL_NAME}/${topic}.md`. Тести: tool (посібник, тема, документ не читається), calls (`valuesNext` для `guide`), тексти (вказівки на навичку й схема).

```
guide(d, args):
    topic = args.topic
    IF topic NOT IN GUIDE_TOPICS: Refused(NV_BAD_OP, BAD_FIELD('topic', GUIDE_TOPICS))
    TRY text = await d.guide(topic)
    CATCH err: debug('guide ' + topic + ': ' + reason); RETURN GUIDE_FAILED(topic)   # помилка виклику, як VALUES_FAILED
    RETURN text                                       # цілком; маскування — в OnToolCall
```

**Крок C — навичка.** `skills/using-values/SKILL.md` (≤ SKILL_MAX), `scenarios.md` і `reference.md` (кожен ≤ GUIDE_MAX) англійською за §01_11, з повною назвою `mcp__named-values__values` у прикладах викликів; `tests/skill-check.sh` за §01_11. Довідник звіряється з кодом: форми, уточнення, простори, операції й коди помилок — з `texts.ts`.

**Крок D — документи й карта.** README (розділ `named-values`: навичка й операція `guide`), CLAUDE.md (Commands — скрипт навички; розділ мода — навичка й `guide`), `docs/_framework.md` (навичка в розкладці мода), `.session-view/map.json` (об'єкт навички).

**Крок E — живий прогін** рядка §05_03 «Навичка в переліку й посібник»: один-два запуски `claude` у stream-json на sonnet з `--plugin-dir mods/named-values`, вигадані значення, змінні `CLAUDE*` знято; протокол у `.dev_flow/cache/live-test/named-values-skill/` з рядком у `.dev_flow/cache/_index.yaml`; теку `~/.claude/named-values` після прогону видалити. Записати: чи навичка є в переліку навичок, чи агент відкрив навичку й викликав `guide` без діалогу, чи рядок субагента назвав навичку і чи субагент її відкрив.

**Result:** 2026-12-13 — крок A: концепт поділено (парасолька 7 149 слів, [named_values.mechanisms.concept.md](./named_values.mechanisms.concept.md) — 3 082; 37 якорів без змін, посилання глосарія, плану й специфікації на `C_NVAL_03_*` ведуть у дочірній файл, мапа префіксів `docs/_index.md`). Код: операція `guide` (`tool.ts`, порт `ToolDeps.guide`; `register.ts` читає `${$.plugin.root}/skills/using-values/<тема>.md`, шлях дає `guideFile` з `texts.ts`), `guide` у READ_OPS — відповідь `valuesNext` до перевірки дозволу; TOOL_DESCRIPTION, SPAWN_LINE і VALUES_SCHEMA вказують на навичку; 113 тестів, `validate`, `tsc`. Навичка: `SKILL.md` 3 253 / 4 000, `scenarios.md` 5 114 / 9 000, `reference.md` 7 708 / 9 000 символів; `tests/skill-check.sh` — 12 навмисних поломок файлів навички зловлено всі (тему скрипт перевіряє викликом `guide` з `"topic": "<тема>"` у `SKILL.md`, як велить рядок `SKILL.md` таблиці §01_11). Живий прогін (`.dev_flow/cache/live-test/named-values-skill/protocol.md`; stream-json, sonnet, 2 запуски): навичка в переліку навичок — pass (skill1, skill2); агент відкрив навичку першим викликом без підказки в промпті — pass (skill1); `guide` без діалогу й без перевірки дозволу — pass (skill2, за проханням промпту); рядок субагента називає навичку — pass (skill1, skill2); субагент навички не відкривав (skill1, skill2: промпт головного агента давав йому готовий виклик); термінал не запускали.

## Backlog

- Декларація потрібних значень у визначенні субагента чи навички, як `requires_vars` у C_VAR_AI_DSL (TD_20261212_111839_named-values-required). Здійсненність за типами хоста 2.1.339: `agent.spawn` несе `subagentType`, за яким мод знаходить файл визначення субагента; подія `skill.prompt` несе frontmatter навички (`SkillPromptInput.frontmatter`), але до плагіна рівня user на машині з керованими налаштуваннями `sec-default` її не пропускає (plugin-hooks 143), тож для навичок лишається читати файл навички за назвою з виклику Skill; проба P5 (2.1.346) показала, що `agent.spawn` несе `tool_use_id`, `description`, `subagentType`, `provider`, `parentModel`, `permissionMode`, `background`, `fork`, `name` і не несе визначення агента, тож мод шукає файл визначення за `subagentType` (plugin-hooks 166) — return when: прогін фази 7 чи робота розробника покаже відмови перших викликів субагентів або навичок через відсутні значення, або розробник попросить після того, як перша версія стане стабільною.
- Посилення безпеки (TD_20261212_102209_named-values-security) — return when: тригер пункту «основний функціонал мода `mods/named-values` працює стабільно».
- Швидший шлях маскування (кеш множини маскування між викликами, без читання `space.json` і переліку `values/` на кожен виклик) — return when: медіана накладних витрат понад 20 мс на виклик (фаза 7: 4–6 мс, не спрацював).
- Живий сценарій доставки тімейта: у фазі 1 — `unobserved`, бо в stream-json 2.1.346 інструмента `TeamCreate` немає навіть з `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` і `teammateMode: "in-process"`, а tmux на машині немає (plugin-hooks 167); у фазі 7 — і в терміналі з `teammateMode: "in-process"` (plugin-hooks 175) — return when: команда агентів запускається на цій машині (tmux чи режим у процесі в терміналі).
- Виклик під правилом `ask` людини без діалогу: ключ `allowModsToOverrideDenyRules` у керованих чи користувацьких налаштуваннях або мод рівня prepend, що змінює DEC_01 концепту; за рішенням розробника діалог лишається — межа хоста (DEC_02 концепту, plugin-hooks 159) — return when: розробник попросить прибрати цей діалог.
- Замок як умовний `$.fs.write` (`ifVersion: 0`) замість теки через процес — return when: виміри фази 7 покажуть час замка помітною частиною запису.
- Робота на Windows (`printenv`, `mkdir -m`) — return when: мод запускають на Windows.
- Чистий транскрипт для повідомлення субагента посеред ходу: з OnSubmit первісний текст лишається в полі `origin.body` вкладення, з одним OnAppend на дверях `delivery` — у записі черги (третя серія фази 7, plugin-hooks 172, 178); не перевірено варіант, де OnSubmit маскує, а OnAppend справді змінює текст рядка дверей `delivery` (хост прибирає `origin.body` лише за справжньої зміни) — return when: розробник попросить чистий транскрипт або настане аудит безпеки (TD_20261212_102209).
- Поділ парасольки SP_NVAL (після специфікації навички — близько 8 300 слів, понад `soft_split` 8000; кандидат — тексти, константи й навичка, §01_08–§01_11, в окремий дочірній файл; ідентифікатори й якорі не змінюються) — return when: наступна змістовна правка парасольки SP_NVAL.
- Ціна визначення інструмента: фаза 7 виміряла ≈1 280 кешованих токенів у кожному запиті й не знайшла економії в трьох задачах; варіанти — коротший TOOL_DESCRIPTION чи `isDeferred: true` (тоді інструмент за ToolSearch, plugin-hooks 162; реєстрацію з `isDeferred: false` обрав розробник) — розробник після фази 7: «Лишити як є» (2026-12-13) — return when: розробник попросить зменшити ціну визначення.

## Design Decisions  {#PL_NVAL_DEC}

### DEC_01 — Порядок фаз: проба хоста до коду мода  {#PL_NVAL_DEC_01}

> **Status:** resolved (agent)
> **Date:** 2026-12-12

**Question:** коли перевіряти наживо контракти хоста, на які спирається мод: до коду, разом із першим кодом чи наприкінці?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — проба на пробному плагіні першою фазою, справжній мод — повторний прогін наприкінці | контракти `{ deny }` після виконання, `{ result }` проти схеми, `agent.report` і `session.receive` у плагіні рівня user, `deny` ядра під allow мода відомі до фаз 4 і 6; два живі прогони |
| B — спершу тонкий робочий мод на всю вертикаль, проба на ньому | код раніше, але несподіванка хоста переробляє вже написані фази |
| C — живі перевірки лише наприкінці | найдешевше спочатку, найбільший ризик переробки |

**Decision:** A
**Rationale:** так зроблено в PL_ENV (фаза 1 — проба), і специфікація вже позначає живі сценарії §05_03 як «план, фаза 1». Пробний плагін спайку й драйвери вже є, тож проба коштує мало. SP_NVAL_DEC_02 має тригер перегляду саме за цією перевіркою.
**Rejected because:** B — переробка фаз 4 і 6 у разі розбіжності з хостом; C — те саме, але пізніше й дорожче.

### DEC_02 — Поділ SP_NVAL  {#PL_NVAL_DEC_02}

> **Status:** resolved
> **Date:** 2026-12-12

**Question:** ділити специфікацію на парасольку й дочірні файли зараз, на початку фази 1, чи згодом?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — поділ за модулями першим кроком фази 1: парасолька + `refs`, `storage`, `hooks`, `tool` | результати проби й уточнення реалізації лягають у малі файли; кожна фаза коду читає дочірній файл своїх модулів і спільні розділи парасольки; парасолька 7 423 слова після поділу, нижче `soft_split` |
| B — один файл до переходу `hard_split` | без роботи зараз, але результати фази 1 майже напевно перейдуть 12 000, а тоді поділ обов'язковий до нового тексту, посеред фази (після рецензії плану файл уже має 12 374 слова) |
| C — поділ після реалізації, як беклог PL_ENV | порушує правило «поділ до нового матеріалу» за `hard_split` |

**Decision:** A — розробник на design sign-off: «Першим кроком фази 1».
**Rationale:** дочірні файли згруповано за модулями коду (DEC_03), тож фаза коду читає один дочірній файл і спільні розділи парасольки; якорі не змінюються, змінюється лише частина шляху посилань.
**Rejected because:** B — поділ посеред фази 1 і текст, дописаний до файлу понад межею; C — те саме, і великий файл під час усієї реалізації.

### DEC_03 — Розклад модулів  {#PL_NVAL_DEC_03}

> **Status:** resolved (agent)
> **Date:** 2026-12-12

**Question:** як поділити код мода на модулі?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — чисті модулі за контрактами SP_NVAL (`refs`, `toml`, `space`, `lock`, `resolve`, `mask`, `calls`, `agents`, `tool`, `sweep`, `texts`) + `register.ts` | кожен модуль тестується з підробним портом; модулі групуються за дочірніми файлами специфікації; більше файлів |
| B — кілька великих модулів (`core.ts`, `storage.ts`, `hooks.ts`) | менше файлів, але тести й правки зачіпають чужі контракти |

**Decision:** A
**Rationale:** шаблон портів обох наявних модів (CLAUDE.md), правило STRUCT-02, а пам'ять проєкту велить запускати лише зачеплені тести, тож малі модулі з власними тестами дешевші під час фаз.
**Rejected because:** B — ширші запуски тестів і змішані контракти.

### DEC_04 — Розробка й установлення мода  {#PL_NVAL_DEC_04}

> **Status:** resolved (agent)
> **Date:** 2026-12-12

**Question:** як мод потрапляє в сесії розробника під час реалізації й після неї?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — розробка й прогони в окремому процесі з `--plugin-dir`; установлення в user scope після фази 7 за словом розробника | сесії розробника не зачіпає недороблений хук на кожен виклик; установлення — окреме рішення людини |
| B — установлення одразу після фази 6 | реальна робота з модом раніше, але хук `tool.call` недоробленого мода стоїть у кожній сесії розробника |

**Decision:** A
**Rationale:** мод не керований, тож `--plugin-dir` для нього працює (на відміну від context-editor); установлення змінює всі сесії розробника, тож це його рішення в момент, коли прогін фази 7 пройшов.
**Rejected because:** B — ризик для щоденної роботи розробника до живої перевірки.
**Після фази 7** (2026-12-13): прогін пройшов, і розробник на питання про встановлення відповів «Поки не встановлювати»; мод лишається в репозиторії й запускається з `--plugin-dir mods/named-values` (пункт беклогу «Встановлення в user scope»).
**Після фази 8** (2026-12-13): розробник установив мод у user scope (`named-values@claudemods`, читання на місці з `mods/named-values`) і завантажив його в запущену сесію командою `/reload-plugins`; у тій сесії з'явились інструмент `values` і навичка, `values` з `op: list` віддав значення `RUNTIME`, посилання на `RUNTIME::date` у Bash розгорнулось (plugin-hooks 180). Пункт беклогу знято.

### DEC_05 — Поділ концепту C_NVAL  {#PL_NVAL_DEC_05}

> **Status:** resolved (agent)
> **Date:** 2026-12-13

**Question:** Як поділити концепт, коли розділ 3.9 підняв його до 9 830 слів, понад `soft_split`?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — один дочірній файл із розділом 3 (механізми, близько 2 830 слів); парасолька — lead, 1, 2, 4, DEC, Changelog (близько 7 200) | парасолька нижче `soft_split`; механізми читає той, хто змінює поведінку мода |
| B — дочірній файл на групу механізмів (підстановка й маскування; інструмент, простори, субагенти, навичка) | менші файли, але 3.8 «Крайові випадки» посилається на всі механізми й мусить стати в один із них |
| C — рішення DEC у дочірній файл | склад парасольки за правилом поділу тримає DEC у ній |

**Decision:** A.
**Rationale:** пункт беклогу «поділ концепту» мав тригер «наступна змістовна правка концепту» — це розділ 3.9. Одного дочірнього файлу досить, щоб парасолька лягла нижче `soft_split`; той самий підхід, що в кроці A фази 1 для SP_NVAL ([PL_NVAL_DEC_02](#PL_NVAL_DEC_02)).
**Rejected because:** B — зайвий поділ, а крайові випадки лишаються без одного дому; C — правило складу парасольки.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-12 | Перша версія: сім фаз; до плану в SP_NVAL внесено рекомендаційні знахідки раунду 7 рецензії (TD_20261212_160934_named-values-spec-backlog) і повну назву інструмента в текстах (STRUCT-08) |
| 2026-12-12 | Рецензія, раунд 8: форма створення тек (`umask 077`, `chmod 700`, теки до першого `$.fs.write`); пам'ять процесу скидає перезавантаження модуля; рядки Verify — у фазі, що будує результат (фази 3 → 4, 4 → 5), ListValues у `resolve.ts`; I3 у фазі 4, I7 для `share` у фазі 5; виняток доставки тімейта у Verify фаз 1 і 7; групи модулів за дочірніми файлами специфікації й правило читання фаз; Mask (4); навички `messaging` (109, 113) і `lists` (143) у Required Knowledge; здійсненність `requires_vars` без `skill.prompt` для плагіна рівня user |
| 2026-12-12 | Фаза 1, крок A: SP_NVAL поділено (слова в таблиці кроку A й у варіанті A PL_NVAL_DEC_02 — виміряні після поділу); мапа префіксів `docs/_index.md` веде кожен якір до його файлу, як для SP_CTX, — речення кроку A виправлено. Рецензія, раунд 9 (TD_20261212_171051_named-values-round9): `chmod 700` і на теку мода; замок «без вкладення» в нотатках фази 3; «Покинуте резервування» — половина простору у фазі 3, `write tok` у фазі 5; нові рядки §05_04 — у Verify фаз 4 і 5 |
| 2026-12-12 | Фаза 1, крок B: усі прогони проби — на sonnet замість haiku; розробник: «Краще перевіряти лише на sonnet» |
| 2026-12-12 | Фаза 1 → `[DONE]` з рядком Result. Крок C: моделі всіх живих прогонів — sonnet (розробник: «Краще перевіряти лише на sonnet»), димовий запуск фази 6 теж; хук `session.append` (двері `prompt`, origin `peer`) і `isDeferred: false` у Technology Decisions і фазі 6, вісім можливостей хоста; OnAppend, FlushUsed і нові рядки Verify у фазах 2–5; рядок фази 3 «Дві сесії пишуть `GLOBAL`» — на рівні простору (N6 раунду 10); фаза 7 — повідомлення субагента на початку й посеред ходу; беклог — доставка тімейта з причиною, діалог правила `ask` людини, поля `agent.spawn` для `requires_vars`, поділ парасольки SP_NVAL (`split-planned`, 8 413 слів) |
| 2026-12-12 | Рецензія кроку C, раунд 11: Goal — виняток правила `ask` людини, `agents.ts` з OnAppend, Required Knowledge — пункти 159–168 (F4); Verify фази 4 — «FlushUsed за зайнятого замка» (F6); Verify фази 5 — «Дві сесії пишуть `GLOBAL`» і «`share` з `move` за зайнятого замка сесії» (F10, F2) |
| 2026-12-12 | Беклог TD_20261212_191315_named-values-round12 на старті фази 2: Goal — винятки межі хоста й для режиму плану та інструментів людини (N1); фаза 6 — розділ `named-values` у `README.md` як документація мода з 3.2 і 3.8 концепту (N2); нотатка фази 3 — NoteUsed усередині `share` (поза дельтою раунду 12) |
| 2026-12-12 | Фаза 2: межа роботи Expand (SP_NVAL_DEC_10, розробник: «Посилання + символи (Рекомендовано)») — у Implements і Verify фази 2 та в рядку PERF-02 |
| 2026-12-12 | Фаза 2 → `[DONE]` з рядком Result (рецензія, раунди 13–14) |
| 2026-12-12 | Фаза 3 → [DONE]: Result; рядки Verify WriteEntry — і «файл понад FILE_MAX після запису»; дві прогалини специфікації, знайдені кодом (FILE_MAX після запису, файл `PROJECT` іншого кореня), закрито рішеннями агента |
| 2026-12-12 | Фаза 3, рецензія раунду 15: Result — виправлення M1, S1–S9, P1, P7, P9; решта prefer — TD_20261212_214624_named-values-round15 |
| 2026-12-12 | Фаза 4 → [DONE]: Result; беклог TD_20261212_214624_named-values-round15 внесено на старті |
| 2026-12-12 | Фаза 4, рецензія раунду 17: Implements — і `sources` з §01_10; Result — правки F1–F5, F7; F6 — TD_20261212_231655_named-values-round17 |
| 2026-12-12 | Фаза 5 → [DONE]: інструмент `values`, беклог раундів 17–18 на старті (Result) |
| 2026-12-13 | Фаза 6: поділ парасольки SP_NVAL (§05 → `named_values.verify.sp.md`) — пункт беклогу виконано й знято; рядок «Хуки хоста» — відповідь на `values` у `tool.call` до перевірки дозволу (рішення агента, Autonomy: full) |
| 2026-12-13 | Фаза 6 → [DONE]: Result |
| 2026-12-13 | Рецензія фази 6, раунд 21: рядки «Хуки хоста» і «Повна назва інструмента» — `list` і `read` до перевірки дозволу, зміни через неї й хук `tool.run`; назва з відповіді `$.tool.register` (F3, F6); Result |
| 2026-12-13 | Беклог рецензії фази 6, раунд 22 (N2): «десять можливостей хоста» в рядку «Хуки хоста» й у фазі 6 — за 4.1 концепту |
| 2026-12-13 | Фаза 7 → [DONE]: Result; рядок «Хуки хоста» — `prompt.submit` і двері `delivery` (одинадцять можливостей хоста); беклог: виміри фази 7 у пунктах швидшого маскування й доставки тімейта, новий пункт про ціну визначення інструмента |
| 2026-12-13 | Беклог: поділ концепту C_NVAL (8 802 слова, понад `soft_split`) — за наступною змістовною правкою концепту |
| 2026-12-13 | Фаза 7, рецензія раунду 23 (F1): Result за хостами — третя серія в терміналі; форми лише в stream-json (рішення агента); беклог — чистий транскрипт для повідомлення субагента посеред ходу |
| 2026-12-13 | Статус `completed`: усі сім фаз виконано (фаза 7 — живий прогін і перевірка цінності) |
| 2026-12-13 | Після фази 7: DEC_04 — розробник відклав установлення («Поки не встановлювати»), пункт беклогу; ціна визначення інструмента — «Лишити як є» |
| 2026-12-13 | Goal і беклог: мета мода — можливості агента в роботі з власним контекстом, не економія токенів (розробник: «Цей мод не про економію токенів, а про розширення можливостей та функціоналу агента по роботі з власним контекстом.») |
| 2026-12-13 | Фаза 8 — навичка мода (C_NVAL 3.9, DEC_15, DEC_16; SP_NVAL §01_11, DEC_11): крок A — поділ концепту ([PL_NVAL_DEC_05](#PL_NVAL_DEC_05), пункт беклогу знято), кроки B–E; статус `active`; Goal, Technology Decisions, Required Knowledge; беклог — поділ парасольки SP_NVAL |
| 2026-12-13 | Фаза 8 [DONE]: поділ концепту, операція `guide`, вказівки на навичку в текстах, навичка `using-values` і `tests/skill-check.sh`, живий прогін на sonnet (Result фази 8); статус плану `completed` |
| 2026-12-13 | Рецензія фази 8, раунд 1: Technology Decisions, «Хуки хоста» — `guide` відповідає `valuesNext` до перевірки дозволу (F1); Keep-Test нових тестів фази 8 — у файлі задачі (F3) |
| 2026-12-13 | DEC_04: розробник установив мод у user scope і завантажив його `/reload-plugins` у запущену сесію; пункт беклогу «Встановлення в user scope» знято; рецензія фази 8, раунд 2 — PASS, N1 і коментар `answersAtCall` — у беклог (TD_20261213_092711_named-values-skill-round2) |
