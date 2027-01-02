# Implementation Plan: Кроки плану агента без запиту до моделі (мод next-steps)  {#PL_NEXT}

> **Code:** PL_NEXT
> **Status:** completed
> **Created:** 2026-12-18
> **Updated:** 2026-12-29
>
> **Concept:** [C_NEXT](./next_steps.concept.md)
> **Specification:** [SP_NEXT](./next_steps.sp.md)
> **Depends on:** —
> **Used by:** —
>
> Реалізація мода `mods/next-steps` дев'ятьма фазами: зонди хоста, розбір скрипта, інтерпретатор, виклики й повернений текст, хуки мода, зміна годинника кешу context-editor, навичка й пакування, живі сценарії, серія verify з установленням. Кожна фаза закінчується тестами зміненого, рецензією чистим контекстом і комітом за словом розробника. Читати тому, хто реалізує чи рецензує фазу.

## Goal

Кожен крок агента — запит до моделі: ≈ 2 с і ≈ $0,012 з вагами кешу при контексті 57k (спайк [guarded_steps](./guarded_steps.spike.md), Q3). Розробник: «Якщо виграш 2 сек на крок, то це вже і є суттєвий виграш на довгих завданнях.» Коли план виконано, мод `mods/next-steps` — плагін маркетплейсу `claudemods` рівня user — дає агентові й субагентам інструмент `plan` ([C_NEXT](./next_steps.concept.md)):

- агент передає скрипт підмножини мови Code Mode, мод виконує його власним інтерпретатором, і кожен виклик інструмента зі скрипта стає кроком ходу без запиту до API, з позначкою STEP_MARK і, для Bash, PowerShell та Agent, описом виклику з назвою мода. Розробник: «Всі додадкові виклики повинні позначатися як додаткові виклики від інструменту з назвою автора. Агент може сам спланувати такі виклики або усвідомлювати їх наявність.»;
- кожен крок проходить ланцюг дозволу хоста під іменем свого інструмента; у режимі auto класифікатор судить план цілком, а кроки, про які ядро питає за самим режимом, дозволяє мод; відмова чи помилка кроку після питання дозволу, межа, повідомлення людини чи кінець ходу зупиняє план і повертає хід моделі, а «ні» людини в діалозі — перериває хід ([SP_NEXT_DEC_18](./next_steps.decisions.sp.md#SP_NEXT_DEC_18));
- повернене скриптом модель читає з результатом останнього кроку;
- агента, що має `REPL` Code Mode, опис інструмента відсилає до `REPL`;
- навичка `next-steps:writing-plans` дає можливість і приклади, а коли писати план, вирішує агент. Розробник: «Навичка ClaudeMods надає можливість та приклади, а агент вже приймає самостійно рішення, як цим користуватися.»;
- годинник кешу context-editor не вважає крок мода запитом.

Очікуваний результат:

- задача «збери й, якщо вдалося, запусти тести» в сесії з модом дає одну відповідь моделі з планом і k кроків мода з нульовим обліком; наступна відповідь моделі спирається на повернене (S1);
- серія S8 вимірює затримку ходу, кількість запитів, довжину виходу моделі після кроків мода й частоту повторених кроків, з модом і без; її числа закривають [C_NEXT_DEC_06](./next_steps.concept.md#C_NEXT_DEC_06) рішенням розробника;
- мод установлено в user scope за словом розробника.

## Technology Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Мова й місце | TypeScript, `mods/next-steps/`: `.claude-plugin/plugin.json`, `hooks/hooks.json` (`{ "modules": ["./register.ts"] }`), `hooks/*.ts`, `tests/*.test.ts`, `tests/skill-check.sh`, `skills/writing-plans/SKILL.md`, `tsconfig.json` | модулі хуків хоста й шаблон портів (CLAUDE.md, «Ports pattern»); STRUCT-02 |
| Розклад модулів | `texts.ts`, `lexer.ts`, `parser.ts`, `values.ts`, `builtins.ts`, `interp.ts`, `calls.ts`, `settle.ts`, `returntext.ts`, `run.ts`, `permission.ts`, `step.ts`, `receipt.ts`, `stops.ts` — чисті модулі за контрактами SP_NEXT; `register.ts` лише зв'язує | [DEC_04](#PL_NEXT_DEC_04) |
| Розбір скрипта | власний лексер (скан за індексом) і розбір рекурсивним спуском з Pratt для виразів, лише граматика [§01_02](./next_steps.lang.sp.md#SP_NEXT_01_02) | [DEC_02](#PL_NEXT_DEC_02) — розробник; PERF-01 |
| Модель виконання | обхід синтаксичного дерева: задача — генератор хоста, `await` віддає керування планувальникові готових задач; піддерева без `await`, позначені розбором, обчислює синхронний обхід; лічильник вузлів і `performance.now()` для зрізу | [DEC_03](#PL_NEXT_DEC_03); задачі [SP_NEXT_DEC_17](./next_steps.decisions.sp.md#SP_NEXT_DEC_17) |
| Значення скрипта | об'єкт скрипта — `Map` (ключі пише агент); масив, `Map`, `Set` — обгортки з межею MAX_ITEMS; рядки й числа — значення хоста; регулярний вираз — `RegExp` хоста з тексту літерала (фаза 1 перевіряє, що модуль хуків будує `RegExp` з рядка) | STRUCT-09; модуль хуків не виконує код з рядка (plugin-hooks 193) |
| Стан | пам'ять модуля: `runs: Map<agent, PlanRun>`, `judgedPlans: Set`, `codeModeAgents: Set`, `agentModes: Map` (режим субагента з `agent.spawn`); на диск нічого | [SP_NEXT_DEC_15](./next_steps.decisions.sp.md#SP_NEXT_DEC_15) |
| Хуки й сервіси хоста | `session.start` (`$.tool.register`), `tool.run` з матчером інструмента `plan`, `tool.check` і `tool.call` без матчера, `tool.call` з матчером `{ tool: "REPL" }`, `turn.step`, `session.append` з дверима `delivery`, `agent.spawn`, `turn.complete`, `agent.report`; `$.tool.list()`, `$.tool.check`, `$.state.get({ plugin: 'engine', key: 'mode' })`, `$.session.messages({ agentId, last: 2 })` | контракти §02 SP_NEXT; спайки guarded_steps і next_steps |
| Ідентифікатор кроку | `toolu_01` і 22 символи `[A-Za-z0-9]` з `crypto.getRandomValues` (відкидання байтів ≥ 248, щоб розподіл був рівним) | [§01_05](./next_steps.sp.md#SP_NEXT_01_05); типи хоста 2.1.347 |
| Час | `Date.now()` для `startedAt`, `movedAt`, STALE_RUN_MS і PLAN_TOTAL_MS; `performance.now()` для SLICE_MS — через порт годинника | тести підставляють годинник |
| Тести й типи | `claude plugin test` над тимчасовою текою з `hooks/` і тестами фази; `tsc` з тимчасовим tsconfig над типами хоста з `extract_dts.py`; `claude plugin validate mods/next-steps` | CLAUDE.md, «Commands»; пам'ять проєкту «лише зачеплені тести» |
| Розробка й установлення | живі прогони — окремий процес `claude --plugin-dir mods/next-steps` зі знятими змінними `CLAUDE*` (plugin-hooks 90); рядок `next-steps` у `.claude-plugin/marketplace.json`; установлення в user scope — після фази 9 за словом розробника | як [PL_NVAL_DEC_04](./named_values.plan.md#PL_NVAL_DEC_04) |
| Моделі живих прогонів | `claude-sonnet-5-5` з мисленням, як у спайках guarded_steps і next_steps | пам'ять проєкту «живі прогони на sonnet» |

## Required Knowledge

| Kind | Ref | Applies to | Note |
|------|-----|-----------|------|
| rule | STRUCT-01 | фази 2–5 | тексти, константи, коди відмов, STOP_FRAMES і DESC_TOOLS — лише в `texts.ts` |
| rule | STRUCT-02 | фази 2–6 | рішення — у чистих модулях з тестами; `register.ts` лише зв'язує |
| rule | STRUCT-05 | фаза 5 | не застосовується, з обґрунтуванням: `plan` за задумом служить і субагентам ([C_NEXT_DEC_05](./next_steps.concept.md#C_NEXT_DEC_05)), стан — окремий PlanRun на агента |
| rule | STRUCT-06 | фази 2, 5 | схема PlanInput називає `maxLength` = MAX_SCRIPT_CHARS; опис — MAX_SCRIPT_CHARS, MAX_CALLS і PLAN_TOTAL_MS |
| rule | STRUCT-07 | фаза 4 | повернений текст називає кількість кроків і зупинку з місцем і номером виклику |
| rule | STRUCT-08 | фази 2, 7 | PLAN_UNSUPPORTED і TOOL_DESCRIPTION називають навичку `next-steps:writing-plans`; навичка — повну назву `mcp__next-steps__plan` |
| rule | STRUCT-09 | фази 3, 5 | об'єкти скрипта, `runs`, `agentModes`, перелік інструментів — `Map` чи `Set`: ключі пишуть агент і хост |
| rule | PERF-01 | фаза 2 | лексер — скан за індексом, без регулярних виразів над текстом скрипта |
| rule | PERF-02 | фаза 3 | SLICE_OPS рахує кожен обчислений вузол, зокрема вузли зворотних функцій вбудованих методів; SLICE_MS — увесь час зрізу |
| rule | PERF-03 | фази 3, 5 | `stepIds`, `judgedPlans`, `codeModeAgents`, глобальні імена й методи мови — `Set` чи `Map` |
| rule | CONC-03 | фаза 5 | PlanRun змінюється між `await` хуків (перевірка наперед, `next`): стан ставиться до `await`, а після нього хук перевіряє, що PlanRun той самий |
| rule | ERR-01 | фаза 5 | відмова реєстрації, збій хука, `lost` і `failure` — рядок налагодження з міткою й помилкою, без входу кроків |
| rule | DOC-01 | фази 1, 6, 8 | факти зондів і зміна SP_HELP_02_09 — у всіх твердженнях концепту, специфікації й глосарія тією самою правкою |
| rule | DOC-02 | фази 1, 8, 9 | перед DONE — Verify проти протоколу за хостом; Result — вердикти за хостом і серією |
| rule | PROC-01 | усі | час у документах і файлі задачі — з годинника чи git |
| skill (apply) | `claude-code/plugin-hooks-steps.md` (пункти 191, 192, 194–200) | фази 1, 5, 8 | `current`: крок без запиту, дозвіл плагіна, Code Mode, рядки кроку |
| skill (apply) | `claude-code/plugin-hooks-dev.md` (пункт 193) | фази 2–5 | `claude plugin validate` пропускає `eval`, рушій модуля — ні: інтерпретатор не генерує код з рядка |
| skill (apply) | `claude-code/plugin-hooks-api.md`, `plugin-hooks-messaging.md` | фаза 5 | `$.tool.register`; двері `delivery` хука `session.append` |
| skill (apply) | `context-editing/helper-evidence.md` | фаза 6 | годинник кешу [SP_HELP_02_09](./context_helper.batches.sp.md#SP_HELP_02_09) |
| skill (apply) | `build/run-map.md` | фази 2–7 | `stale`: команди перевірки; час запусків звірити |
| skill (update) | `claude-code/plugin-hooks-steps.md` | фази 1, 8 | нові пункти за зондами P1–P12 і живими сценаріями |
| skill (update) | `build/run-map.md` | фаза 7 | рядок мода `next-steps`: команди й час |
| tool | `claude plugin validate`, `claude plugin test`, `tsc` (тимчасовий tsconfig над типами з `extract_dts.py`), драйвери `drive.py` і `term.py` (`.dev_flow/cache/live-test/next-steps-p1/`, фаза 1), `ns_drive.py` (`.dev_flow/cache/live-test/next-steps-probe/`, спайк), `ns_live.py` і `term_live.py` (`.dev_flow/cache/live-test/next-steps-live/`, фаза 8), `term.py`, `order.py`, `usage.py` (`.dev_flow/cache/live-test/dec10-probe/`) | фази 1–9 | команди з CLAUDE.md і кешу живих тестів |

## Progress

- [x] [Phase 1 — Поділ парасольки SP_NEXT і зонди хоста](#PL_NEXT_P1)
- [x] [Phase 2 — Скелет мода, тексти, лексер і розбір](#PL_NEXT_P2)
- [x] [Phase 3 — Інтерпретатор](#PL_NEXT_P3)
- [x] [Phase 4 — Виклики, підсумки й повернений текст](#PL_NEXT_P4)
- [x] [Phase 5 — Хуки мода й зв'язування](#PL_NEXT_P5)
- [x] [Phase 6 — Годинник кешу context-editor](#PL_NEXT_P6)
- [x] [Phase 7 — Навичка й пакування](#PL_NEXT_P7)
- [x] [Phase 8 — Живі сценарії](#PL_NEXT_P8)
- [x] [Phase 9 — Серія verify й установлення](#PL_NEXT_P9)
- [x] [Phase 10 — Відповідь на прохання відкрити навичку](#PL_NEXT_P10)

## Phases

### Phase 1 — Поділ парасольки SP_NEXT і зонди хоста (`.dev_flow/cache/live-test/next-steps-p1/`) [DONE]  {#PL_NEXT_P1}

**Depends on:** none
**Implements:** [SP_NEXT_05_05](./next_steps.verify.sp.md#SP_NEXT_05_05) (зонди P1–P12, P12 додала рецензія фази 1; P5 — тригер [C_NEXT_DEC_05](./next_steps.concept.md#C_NEXT_DEC_05))
**Verify:** [SP_NEXT_05_05](./next_steps.verify.sp.md#SP_NEXT_05_05) — кожен зонд має відповідь зі станом доказу (`observed`, або `unobserved` з причиною) за хостом і серією (DOC-02); факти лягли в SP_NEXT тією самою правкою з усіма твердженнями (DOC-01), а тригери [DEC_07](./next_steps.decisions.sp.md#SP_NEXT_DEC_07), [DEC_10](./next_steps.decisions.sp.md#SP_NEXT_DEC_10), [DEC_16](./next_steps.decisions.sp.md#SP_NEXT_DEC_16) і C_NEXT_DEC_05 закрито або переглянуто; плюс: модуль хуків будує `new RegExp(source, flags)` з рядка (передумова регулярних виразів скрипта, фаза 3); парасолька SP_NEXT нижче `soft_split`, якорі набору ті самі, і пошук не знаходить посилання `next_steps.sp.md#` на перенесений якір

Кроки:

| Крок | Що | Результат |
|------|----|-----------|
| A | Поділ парасольки SP_NEXT ([DEC_05](#PL_NEXT_DEC_05)): §02_03–02_05 і §02_07–02_10 дослівно — у `docs/next_steps.hooks.sp.md` | таблиця дочірніх файлів §02, рядок `docs/_index.md`, Changelog; якорі ті самі; кожне посилання на перенесений якір (план, концепт, `lang`, глосарій, SP_HELP) → `./next_steps.hooks.sp.md#…`, а відносні посилання в перенесеному тексті → `./next_steps.sp.md#…` |
| B | Пробний плагін `probe/hooks/register.ts` (`nsp`, з основи `next-steps-probe/`), `drive.py` і `term.py` у `next-steps-p1/`: сценарії P1–P12 і перевірка `RegExp` | прогони на sonnet у stream-json (CLI); P4, P7 і P10 — ще й у терміналі під GNU screen |
| C | Записи: факти в SP_NEXT, нові пункти `plugin-hooks-steps.md`, рядок `.dev_flow/cache/_index.yaml` | Changelog SP_NEXT; Result фази за хостом і серією |

Що вирішує кожен зонд:

| Зонд | Що встановити | Куди лягає |
|------|---------------|------------|
| P1 | рядок статусу ненульового виходу Bash (текст, місце), поля структурованого результату | ExitStatus, ShellOutput ([lang §01_03](./next_steps.lang.sp.md#SP_NEXT_01_03), §02_05) |
| P2 | структурований результат Read: вміст без номерів, ознака неповного файла | FileValue |
| P3 | `$.tool.check` з `tool.run` і `tool.call` мода: не блокується; вердикт проти вердикту кроку на той самий вхід — у головному ході й у субагенті; відповідь для імені, якого немає; відкладений інструмент у `$.tool.list()` і його крок | перевірка наперед ([lang §02_06](./next_steps.lang.sp.md#SP_NEXT_02_06)), DEC_07 |
| P4 | повідомлення людини, поки кроки йдуть без запитів: `queued_command` і його порядок щодо `tool.call` кроку | зупинка `person`, DEC_10 |
| P5 | `turn.step` з `agentId`, на який відповіли без `next` | охоплення субагентів, C_NEXT_DEC_05 |
| P6 | `permissionMode` в `agent.spawn` (за типами хоста 2.1.347 — режим батька, який субагент успадковує): чи приходить і чи збігається з режимом, у якому хост судить виклики субагента; `agentId` з результату `next(e)` — той самий, що в подіях субагента (типи `AgentSpawnResult`) | режим агента (§02_03, [DEC_06](./next_steps.decisions.sp.md#SP_NEXT_DEC_06)) |
| P7 | хост приймає подовжений текст `deny` | речення STOPPED на відмові (§02_05) |
| P8 | `Edit` після кроку мода з `Read` того самого файла | приклад навички з правкою |
| P9 | імена й поле `description` інструментів DESC_TOOLS у переліку хоста | DESC_TOOLS (§01_07, DEC_16) |
| P10 | сесія з Code Mode і пробним плагіном: чи чекає виклик скрипта `REPL` зупиненого результату, чи чує хук з матчером `{ tool: "REPL" }` виклик `REPL` | [§02_09](./next_steps.hooks.sp.md#SP_NEXT_02_09), [DEC_08](./next_steps.decisions.sp.md#SP_NEXT_DEC_08) |
| P11 | рядок результату кроку в `$.session.messages({ last: 2 })`, коли плагін вище відповів на `tool.call` сам (крок `mcp__named-values__values` з `op: "read"`), у головному ході й у ході субагента | §02_04 |
| P12 | режим auto (додано рецензією фази 1, раунд 1): поля вердикту ядра на правило `ask` людини і на голий `ask`; чи виконується піднятий голий `ask` і як приходить його помилка; відмова хоста на правило `ask` без людини | Bare і зупинка `asked` ([DEC_18](./next_steps.decisions.sp.md#SP_NEXT_DEC_18)) |

Notes:

- Спайк next_steps коштував ≈ $0,96 за 9 прогонів; на фазу очікується 10–14 прогонів.
- P10 потребує `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1` в оболонці процесу й інтерактивного `claude` у терміналі (Code Mode, пункт 192).
- Зонд, який розходиться з контрактом так, що змінюється його форма, а не деталь, зупиняє фазу: escalation до SP_NEXT з рішенням розробника.
- P7 розійшовся з контрактом у деталі: відмову хоста хук `tool.call` отримує як результат з помилкою, а не `deny`. Квитанція впізнає її за вердиктом, який Check повернув на крок (поле StepCall `verdict`); речення STOPPED іде, як і задумано, у `deny`, який мод повертає після `next`.

**Result** (2026-12-18; CLI 2.1.347, `claude-sonnet-5-5`; зонд `.dev_flow/cache/live-test/next-steps-p1/`: плагін `nsp` рівня user через `--plugin-dir`, `drive.py` — stream-json, `term.py` — термінал під GNU screen). Прогони: a1 (інструмент плану без дозволу — зонд виправлено), a2, e1, b1, f1, c1 — stream-json у режимі acceptEdits, разом ≈ $2,31; h1 — stream-json у режимі auto (P12, після рецензії, раунд 1), $0,34; t4, t7, t10 — термінал. VS Code для всіх зондів — `unobserved`: розширення має власний вбудований хост, його перевіряють живі сценарії фази 8.

| Зонд | Хост і прогони | Стан | Відповідь | Куди лягло |
|------|----------------|------|-----------|------------|
| P1 | stream-json: a2, e1 | observed | успіх — `result` з `stdout` (потік помилок злито, `stderr` порожній) і `returnCodeInterpretation`; `grep` з виходом 1 — без помилки; ненульовий вихід — `isError`, `text` `Exit code <n>\n<вивід>`, `result` — рядок `Error: …` | hooks §02_05 (ExitStatus), lang §01_03 |
| P2 | stream-json: a2, e1 | observed | `result.file` = `{ filePath, content, numLines, startLine, totalLines }`, вміст без номерів; 2 500 рядків — увесь файл | hooks §02_05, lang §01_03 (FileValue) |
| P3 | stream-json: a2, b1 (субагент); термінал: t7 | observed | `$.tool.check` з `tool.run` і `tool.call` — 1–12 мс, вердикт = вердикт ядра на крок (`allow`, `ask`, `deny`; режим acceptEdits, головний хід і субагент); ім'я поза сесією — виняток; відкладений `CronList` — у переліку, крок виконується; крок невідомого інструмента — помилка без хуків `tool.call` | lang §02_06, hooks §02_03–02_04, DEC_07 |
| P4 | stream-json: c1; термінал: t4 | observed | `queued_command` з рамкою людини — після квитанції кроку, до наступного `turn.step` | hooks §02_08, DEC_10 |
| P5 | stream-json: b1 | observed | `turn.step` з `agentId` без `next` — кроки в ході субагента з позначкою | концепт §3.5, C_NEXT_DEC_05 |
| P6 | stream-json: b1 | observed | `agent.spawn`: `permissionMode` = режим батька (`acceptEdits`); `next(e).agentId` = `agentId` подій субагента; вердикти кроків — за цим режимом | hooks §02_03 (без змін) |
| P7 | stream-json: a2, e1; термінал: t7 | observed | відмова (правило, `ask` без людини, Esc у діалозі; «ні» не натискали — unobserved) приходить у `tool.call` як результат з помилкою, не `deny`; `deny` плагіна після `next` з подовженим текстом модель читає як `<tool_use_error>`; `context` на помилці доходить; Esc закінчує хід | hooks §02_03, §02_05, StepCall `verdict`, §04, verify §05_01 |
| P8 | stream-json: a2, f1 | observed | `Edit` після кроку `Read` проходить; `Read` мода входить у стан файлів хоста; `Edit` непрочитаного файла на 2.1.347 теж проходить | приклад навички (фаза 7) |
| P9 | stream-json: a2; термінал: t7 | observed | у переліку `Agent` (`Task` немає), `PowerShell` на Linux немає; `description` кроку — підпис діалогу дозволу | DEC_16 (без змін) |
| P10 | термінал: t10 | unobserved | Code Mode вимкнено в налаштуваннях людини (`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=0`), `REPL` немає; розробник: лишити unobserved | hooks §02_09, DEC_08; тригер — Code Mode, увімкнений на машині |
| P11 | stream-json: c1, b1, a2; термінал: t4 | observed | хук вище відповів без `next` — квитанція в `$.session.messages({ last: 2 })` (з `agentId` у субагенті): `toolResults` з `tool_use_id`, `text`, `isError`, `result`; рядок без помилки субагента — unobserved (той самий запит) | hooks §02_04 |
| P12 | stream-json: h1 (режим auto) | observed | вердикт ядра на правило `ask` людини — `{ decision: ask, reason, rule }`, на голий `ask` режиму — лише `decision` і `reason`; піднятий голий `ask` виконується, його вихід 1 — звичайна помилка (`Exit code 1`); на правило `ask` (Check лишив `ask`) хост відмовляє `Claude requested permissions to use Bash, but you haven't granted it yet.`; перевірка наперед = вердикт ядра на всіх чотирьох кроках | [DEC_18](./next_steps.decisions.sp.md#SP_NEXT_DEC_18), hooks §02_03, §02_05, verify §05_01 |
| `RegExp` | stream-json: a2 | observed | `new RegExp(source, flags)` у модулі хуків: прапорці `g i u y s`, іменовані групи, `replace`, `split`, `matchAll`; хибне джерело — `SyntaxError` | передумова фази 3 |

Verify проти протоколу (DOC-02): кожен зонд має стан доказу за хостом і прогоном; факти лягли в SP_NEXT разом з усіма твердженнями (концепт §3.5 і DEC_05, парасолька §01_05, §04, DEC_07, DEC_08, DEC_10, DEC_16, hooks, lang, verify); тригери DEC_07, DEC_10, DEC_16 і C_NEXT_DEC_05 не спрацювали; парасолька — 6 869 слів (нижче `soft_split`), якорі ті самі, пошук `next_steps.sp.md#` перенесених якорів — 0. Розходження з контрактом: зонди дали деталь (відмову хоста квитанція впізнає за вердиктом Check, а не за `deny`), а рецензія фази 1, раунд 1, знайшла в ній зміну форми — відмову після власного `allow` мода; її вирішив розробник ([DEC_18](./next_steps.decisions.sp.md#SP_NEXT_DEC_18), зонд P12), і рішення лягло в усі твердження (парасолька §01_04–01_07, §03_03, §04, DEC_03, DEC_06, DEC_07, DEC_14; hooks; lang; verify; концепт §3.3–3.4; глосарій).

### Phase 2 — Скелет мода, тексти, лексер і розбір (`mods/next-steps/hooks/parser.ts`) [DONE]  {#PL_NEXT_P2}

**Depends on:** Phase 1 (DESC_TOOLS і тексти, які зонди можуть змінити)
**Implements:** [SP_NEXT_01_01](./next_steps.sp.md#SP_NEXT_01_01), [SP_NEXT_01_06](./next_steps.sp.md#SP_NEXT_01_06), [SP_NEXT_01_07](./next_steps.sp.md#SP_NEXT_01_07), [SP_NEXT_03_01](./next_steps.lang.sp.md#SP_NEXT_03_01), синтаксис [SP_NEXT_01_02](./next_steps.lang.sp.md#SP_NEXT_01_02)
**Verify:** [SP_NEXT_05_01](./next_steps.verify.sp.md#SP_NEXT_05_01) PlanCall «відмови» (PLAN_EMPTY, PLAN_TOO_LONG, PLAN_SYNTAX з рядком і стовпцем, PLAN_UNSUPPORTED), «вкладеність» (MAX_NESTING), «області й теговані шаблони» (повторне оголошення — PLAN_SYNTAX; екранування, яке JavaScript дозволяє лише в тегованому шаблоні, у `` $`…` `` — null в обробленому шматку) і рядок «async-функції» (`await` у функції без `async` — PLAN_SYNTAX), тести `keep`; плюс: кожна конструкція таблиці §01_02 розбирається, кожна заборонена з §03_01 дає PLAN_UNSUPPORTED на своєму рядку й стовпці; `claude plugin validate mods/next-steps`; `tsc`

What to create:

| Entity | Module | Purpose |
|--------|--------|---------|
| маніфест | `.claude-plugin/plugin.json` | `next-steps`, версія 0.1.0, опис, автор — як у `mods/named-values` |
| модулі | `hooks/hooks.json` | `{ "modules": ["./register.ts"] }` |
| заготовка | `hooks/register.ts` | порожній `session.start`; зв'язування — фаза 5 |
| тексти | `hooks/texts.ts` | тексти й коди відмов §01_06, константи §01_07, STOP_FRAMES, DESC_TOOLS, схема PlanInput, TOOL_DESCRIPTION (чернетка; остаточний — фаза 7) |
| лексер | `hooks/lexer.ts` | токени з рядком і стовпцем: числа, рядки, шаблонні рядки з вкладеними `${…}`, регулярні вирази (`/` розрізняє попередній токен), коментарі, ідентифікатори, ключові слова, пунктуація |
| розбір | `hooks/parser.ts` | дерево підмножини; CheckScript за порядком §03_01; контекст `async` для `await`; верхній рівень — тіло async-функції |
| тести | `tests/lexer.test.ts`, `tests/parser.test.ts` | `keep` |
| типи | `tsconfig.json` | як у `mods/named-values` |
| мапа | `.session-view/map.json` | об'єкт `next` (мод, `mods/next-steps/hooks/**`) і зв'язки; перевірка `session_view` op `map` |

Notes:

- Правила 3 і 4 §03_01 — один прохід розбору: відмову дає перша за текстом невдача, синтаксична помилка (PLAN_SYNTAX) чи конструкція поза мовою (PLAN_UNSUPPORTED); розбір читає граматику JavaScript настільки, щоб назвати конструкцію (`class`, `function*`, `var`, мітка, бітовий оператор…).
- Розбір позначає піддерева без `await`: їх обчислює синхронний обхід ([DEC_03](#PL_NEXT_DEC_03)).
- Вузол дерева несе рядок свого початку: THREW і THREW_VALUE називають рядок інструкції, UNAWAITED_TASK — рядок виразу, що створив TaskValue (lang §02_06).
- Знахідка фази (2026-12-19): рекурсивний розбір скрипта до MAX_SCRIPT_CHARS символів з глибокою вкладеністю (`((…))`, `!!…x`, `a = b = …`) вичерпав би стек хоста, а SP_NEXT межі не мав → MAX_NESTING (SP_NEXT §01_07, DEC_11) і відмова PLAN_SYNTAX за нею (lang §03_01, правило 3). Рецензія, раунд 1: межа тримає й глибину дерева (висота вузла в `mk`, ланки ланцюжків зліва теж), тож обхід дерева інтерпретатором фази 3 рекурсивний не глибше за MAX_NESTING рівнів. Явний перелік конструкцій поза мовою доповнено тим, чого немає в таблиці §01_02 (`switch`, метод у літералі об'єкта, `for await` та інше; lang §01_02, правило 4); правило 3 — повторні оголошення в області (розбір веде області) й екранування тегованого шаблону.
- Дерево для фази 3: шматок `quasis` шаблону `` $`…` `` може бути null (екранування, яке JavaScript дозволяє лише в тегованому шаблоні); `raws` — завжди текст.

Result (2026-12-19): Verify виконано — 25 тестів `keep` (`tests/lexer.test.ts` 12, `tests/parser.test.ts` 13) зелені, `tsc` над типами хоста 2.1.347 — 0 помилок, `claude plugin validate mods/next-steps` — passed. Розходження з контрактом: межі вкладеності SP_NEXT не мав → MAX_NESTING (§01_07, DEC_11), правило 3 lang §03_01 доповнено ранніми помилками JavaScript, які перевіряє розбір, і місцем відмови за глибиною; точне місце на межі — Backlog. Рецензія — три раунди (FAIL → WARNINGS → `confirm` PASS).

### Phase 3 — Інтерпретатор (`mods/next-steps/hooks/interp.ts`) [DONE]  {#PL_NEXT_P3}

**Depends on:** Phase 2; Phase 1 (`RegExp` з рядка в модулі хуків)
**Implements:** [SP_NEXT_01_02](./next_steps.lang.sp.md#SP_NEXT_01_02) (значення, глобальні імена, методи), [SP_NEXT_01_03](./next_steps.lang.sp.md#SP_NEXT_01_03) (CallValue і TaskValue як незавершені значення), [SP_NEXT_02_06](./next_steps.lang.sp.md#SP_NEXT_02_06) (виконання, задачі, зріз, межа черги, помилка й DROPPED, кінець), [SP_NEXT_03_02](./next_steps.lang.sp.md#SP_NEXT_03_02)
**Verify:** [SP_NEXT_05_01](./next_steps.verify.sp.md#SP_NEXT_05_01) рядки Advance над підробним портом викликів: черга й `Promise.all`, виклик без `await`, async-функції, повернене незавершене значення й `Promise.all` як значення, верхній рівень переймає й неочікувані значення, порядок задач і взаємне очікування, межі (`limit-slice` до першого виклику, зокрема в `try`/`finally`, `limit-calls before call 51`), помилка при непорожній черзі (DROPPED), помилки ловляться — `keep`; [SP_NEXT_05_04](./next_steps.verify.sp.md#SP_NEXT_05_04): довга операція хоста — межа після операції, порожній `Promise.all`; плюс: кожне глобальне ім'я й метод §01_02 має тест, ім'я поза мовою дає `<name> is not in the plan language`, MAX_DEPTH, MAX_STRING_CHARS і MAX_ITEMS дають `RangeError`; тест записує, скільки вузлів інтерпретатор обчислює за SLICE_MS

What to create:

| Entity | Module | Purpose |
|--------|--------|---------|
| значення | `hooks/values.ts` | об'єкт скрипта на `Map`, масив, `Map`, `Set`, помилки з `name` і `message`, функція-замикання, `RegExp`, CallValue, TaskValue, об'єкт хоста (HostObject: FileValue — об'єкт хоста, який будує `calls.ts` фази 4); подання значення й `preview` (спільні з фазою 4) |
| вбудовані | `hooks/builtins.ts` | таблиця глобальних імен і методів §01_02 (`Map` імені → реалізація); `matchAll`, `keys`, `values`, `entries` — масиви |
| інтерпретатор | `hooks/interp.ts` | задачі-генератори, черга готових задач, кадри й області видимості, `try`/`catch`/`finally`, лічильник вузлів, межі; порт створення виклику й порт годинника |
| тести | `tests/interp.test.ts`, `tests/builtins.test.ts` | `keep` |

Інтерфейс для фази 5: `start(tree, ports)` дає InterpreterState; `advance(state)` дає `waiting` (голова черги чекає кроку), `ended` (значення), `threw` (значення, рядок, невіддані виклики), `limit-slice` чи `limit-calls` (виклик); взаємне очікування задач `advance` розв'язує сам (WAIT_CYCLE чи `ended`); `settle(state, call, value | error)` записує підсумок виклику й проходить його залежних; `unawaited(state)` дає помилки неочікуваних значень для рядків UNAWAITED і UNAWAITED_TASK. Черга викликів (StepCall) належить PlanRun, а інтерпретатор створює виклик через порт, який перевіряє межу MAX_CALLS.

Pseudocode sketch (lang §02_06, «Задачі й залежні»):

    ON advance(state):
        sliceStart = clock(); ops = 0
        LOOP:
            WHILE state.ready not empty:
                task = state.ready.shift()
                step = task.gen.next(task.resume)          // nodes count ops; a limit throws SliceLimit
                IF step awaits a pending value p: p.dependents.push(task)
                ELSE IF step awaits any other value: task.resume = that value or its outcome; state.ready.push(task)
                ELSE IF step returns a pending value p: p.dependents.push(task.value)      // adoption
                ELSE IF step returns or throws: settle(task.value, the outcome)
                IF the top-level task threw or its adopted value got an error: RETURN threw
            IF a call is queued: RETURN waiting
            IF the top-level task ended: RETURN ended          // waiting tasks are dropped; a still pending adopted value returns undefined
            the top-level task's await throws WAIT_CYCLE; state.ready.push(the top-level task)

    ON settle(p, outcome):                         // a receipt, a task's end, Promise.all, adoption
        IF p already has an outcome: RETURN
        p.outcome = outcome
        FOR d IN p.dependents, in registration order:    // depth first: a value settled here walks its own dependents before the next d
            a task: d.resume = outcome; state.ready.push(d)
            a Promise.all value: record the item; settle(d, …) at its first error or once every item has a result
            an adopting TaskValue: settle(d, outcome)

    ON node evaluation (generator path or synchronous subtree alike):
        ops += 1
        IF ops > SLICE_OPS OR clock() − sliceStart > SLICE_MS: throw SliceLimit      // the script's catch never sees it, its finally never runs

Notes:

- Зупинка (відмова кроку, межа, людина) — рішення фази 5: PlanRun відкидає InterpreterState, тож `catch` і `finally` скрипта не виконуються ([SP_NEXT_DEC_03](./next_steps.decisions.sp.md#SP_NEXT_DEC_03)). Межа зрізу — виняток хоста власного класу, якого `catch` скрипта не бачить і за якого `finally` скрипта не виконується; MAX_DEPTH, MAX_STRING_CHARS і MAX_ITEMS — `RangeError`, який скрипт ловить ([lang §02_06](./next_steps.lang.sp.md#SP_NEXT_02_06)).
- Помилка значення, якого скрипт не чекав, — рядок UNAWAITED (виклик) чи UNAWAITED_TASK (TaskValue), складений при Finish; помилка верхньої задачі — THREW чи THREW_VALUE.
- Глибина дерева не більша за MAX_NESTING (розбір фази 2), тож рекурсивний обхід дерева не переповнює стек хоста.

**Result** (2026-12-19): `values.ts`, `builtins.ts`, `interp.ts` за DEC_03 A — задачі-генератори для шляху до `await`, синхронний обхід решти; залежні проходяться ітеративно (ланцюжок на 20 000 ланок не переповнює стек хоста); помилка хоста, поки виконується код скрипта, — помилка скрипта з рядком, де виникла. 31 новий тест `keep` (усього в моді 56, ≈ 4 с): рядки Advance §05_01 і §05_04, кожне глобальне ім'я й метод §01_02, межі MAX_DEPTH, MAX_STRING_CHARS, MAX_ITEMS, подання значення. Зріз: 1 000 001 вузол за ≈ 340 мс у середовищі `claude plugin test` — SLICE_OPS настає раніше за SLICE_MS; рекурсія глибиною 199 з важким тілом і 1000 async-рівнів — без переповнення. Уточнення SP_NEXT (рішення агента): методи `Set`, подання значення, очікуване значення, значення верхнього рівня без `return`, помилки хоста, MAX_STRING_CHARS у кодових точках. Рецензія — 3 раунди (WARNINGS, WARNINGS, confirm PASS). Середовище хоста (генератори, глибина стека, швидкість у живому модулі) не міряне — фази 5 і 8.

### Phase 4 — Виклики, підсумки й повернений текст (`mods/next-steps/hooks/settle.ts`) [DONE]  {#PL_NEXT_P4}

**Depends on:** Phase 3; Phase 1 (ExitStatus, результат Read, DESC_TOOLS)
**Implements:** [SP_NEXT_01_05](./next_steps.sp.md#SP_NEXT_01_05), Receipt, ShellOutput, ShellError і FileValue [SP_NEXT_01_03](./next_steps.lang.sp.md#SP_NEXT_01_03), SettledValue [SP_NEXT_02_05](./next_steps.hooks.sp.md#SP_NEXT_02_05), поле опису [SP_NEXT_02_04](./next_steps.hooks.sp.md#SP_NEXT_02_04), [SP_NEXT_02_07](./next_steps.hooks.sp.md#SP_NEXT_02_07), аргументи викликів [SP_NEXT_03_02](./next_steps.lang.sp.md#SP_NEXT_03_02)
**Verify:** [SP_NEXT_05_01](./next_steps.verify.sp.md#SP_NEXT_05_01) StepReceipt «ShellOutput» (`keep`) і «FileValue» (без випадку помилки Read при вердикті `ask` — фаза 5), ReturnText «обрізання й журнал», ModStep — `description` лише для DESC_TOOLS, вхід `TaskCreate` без змін; [SP_NEXT_05_04](./next_steps.verify.sp.md#SP_NEXT_05_04): Bash з `run_in_background` — ідентифікатор задачі в Receipt; плюс: лапки оболонки для слова з `'`, масиву й `{ raw }`; `$(command, timeoutMs)`; кожна команда винятку виходу 1

What to create:

| Entity | Module | Purpose |
|--------|--------|---------|
| виклики | `hooks/calls.ts` | StepCall з `tools.<name>`, `` $`…` `` і методів FileValue; перевірка аргументів §03_02; лапки оболонки; DESC_OWN і DESC_DEFAULT для DESC_TOOLS |
| підсумки | `hooks/settle.ts` | SettledValue за `kind`: Receipt, ShellOutput і ShellError (ExitStatus, виняток виходу 1, `nothrow`, `as`), вміст Read і ознака неповного файла |
| повернений текст | `hooks/returntext.ts` | заголовок, DROPPED, UNAWAITED, UNAWAITED_TASK, LOGGED з рядком про `logsDropped`, RETURNED; рядок журналу; обрізання до MAX_RETURN_CHARS з рядком CUT |
| тести | `tests/calls.test.ts`, `tests/settle.test.ts`, `tests/returntext.test.ts` | ShellOutput — `keep` |

Notes:

- Q1 (рецензія фази 2) — вирішено за оголошеннями `REPL` (`.dev_flow/cache/live-test/host-types/repl-frame-1-305229814.d.ts`): команда — сирий текст шматків, де лише `` \` `` і `\${` втрачають зворотну скісну, як у `$` Code Mode (lang [§01_03](./next_steps.lang.sp.md#SP_NEXT_01_03)).
- P6 (рецензія фази 3) — вирішено: `logLine` і значення, що не є рядком, будуються до MAX_RETURN_CHARS + 1 символів (`BUILD_BOUND`); точне число CUT — коли жодну обрізану частину не будовано до межі, інакше форма `at least` (hooks [§02_07](./next_steps.hooks.sp.md#SP_NEXT_02_07)).

**Result:** `calls.ts` (StepCall, `tools`, `` $`…` `` і `$(command, timeoutMs)`, `file(path)`, `enqueueStep` з полем опису DESC_TOOLS), `settle.ts` (Receipt, ShellOutput з методами прототипу, ShellError з ExitStatus і винятком виходу 1, вміст файла), `returntext.ts` (заголовки, DROPPED, UNAWAITED, LOGGED, RETURNED, обрізання з CUT і `at least`); `values.ts` — межа побудови рядка журналу, `ScriptObject.methods`; 18 нових тестів (`spec` — ShellOutput, решта `complex`), 74 у моді; тимчасова перевірка поля опису DESC_TOOLS, входу `TaskCreate` і `run_in_background` — pass; рецензія: WARNINGS (8 `should`, 2 `prefer`) → confirm PASS; уточнення SP_NEXT (lang §01_03, §02_11, §03_02; hooks §02_05, §02_07; парасолька §01_06; verify §05_04); правило SPEC-04.

### Phase 5 — Хуки мода й зв'язування (`mods/next-steps/hooks/register.ts`) [DONE]  {#PL_NEXT_P5}

**Depends on:** Phases 2–4; Phase 1 (P3, P4, P6, P7, P11)
**Implements:** [SP_NEXT_01_04](./next_steps.sp.md#SP_NEXT_01_04), [SP_NEXT_02_01](./next_steps.sp.md#SP_NEXT_02_01), [SP_NEXT_02_02](./next_steps.sp.md#SP_NEXT_02_02), [SP_NEXT_02_03](./next_steps.hooks.sp.md#SP_NEXT_02_03), [SP_NEXT_02_04](./next_steps.hooks.sp.md#SP_NEXT_02_04), хук квитанції [SP_NEXT_02_05](./next_steps.hooks.sp.md#SP_NEXT_02_05), обгортка Advance [SP_NEXT_02_06](./next_steps.lang.sp.md#SP_NEXT_02_06) (PLAN_TOTAL_MS, `nested`, NO_TOOL, Preflight), [SP_NEXT_02_08](./next_steps.hooks.sp.md#SP_NEXT_02_08), [SP_NEXT_02_09](./next_steps.hooks.sp.md#SP_NEXT_02_09), [SP_NEXT_03_03](./next_steps.sp.md#SP_NEXT_03_03), [SP_NEXT_04](./next_steps.sp.md#SP_NEXT_04)
**Verify:** [SP_NEXT_05_01](./next_steps.verify.sp.md#SP_NEXT_05_01) RegisterPlan, PlanCall («скрипт без викликів», «перший виклик заборонено», «звичайний план»), усі рядки PermissionCheck, ModStep (`waiting`; `stepping` без квитанції — три випадки), StepReceipt («ланцюжок», «відмова кроку», «режим auto, план з `judged`, правило `ask` людини», «помилка інструмента», «кінець після квитанції», «FileValue» — помилка Read при вердикті `ask`), Advance «інструмента немає», «межі» (`nested`) і «зупинка повз `catch`», Stops, CodeModeGate; [SP_NEXT_05_02](./next_steps.verify.sp.md#SP_NEXT_05_02) — усі інваріанти, зокрема `calls + len(queue) ≤ MAX_CALLS` і зупинка без `catch` і `finally`; [SP_NEXT_05_04](./next_steps.verify.sp.md#SP_NEXT_05_04): два виклики `plan` в одній відповіді — PLAN_BUSY, режим плану — вердикт ядра; плюс: `claude plugin validate`, `tsc`; димовий прогін у stream-json з `--plugin-dir mods/next-steps` на sonnet: план з двох викликів дає два ідентифікатори `msg_hook_` (у кожного — рядки text і tool_use, plugin-hooks 191) і повернене в `context` останнього кроку

What to create:

| Entity | Module | Purpose |
|--------|--------|---------|
| виконання плану | `hooks/run.ts` | PlanRun і його реєстр, PlanCall, обгортка Advance (межа черги, PLAN_TOTAL_MS, `nested`, NO_TOOL, Preflight), Finish з StopReason |
| дозвіл | `hooks/permission.ts` | Check за режимом агента, `judgedPlans`, Bare (голий `ask`, PERSON_TOOLS; [DEC_18](./next_steps.decisions.sp.md#SP_NEXT_DEC_18)), `current.verdict`, `.catch`-відповіді |
| крок | `hooks/step.ts` | ModStep: шматки кроку, квитанція з рядків розмови, `lost` |
| квитанція | `hooks/receipt.ts` | Receipt: відмова (`deny` чи результат з помилкою при вердикті кроку не `allow`: `denied`, `asked`, `unjudged`) — `deny` з реченням STOPPED; зупинка `person`, SettleAndAdvance, `context` з поверненим |
| зупинки | `hooks/stops.ts` | доставка з рамкою STOP_FRAMES, кінець ходу, звіт субагента, STALE_RUN_MS, позначка Code Mode агента |
| зв'язування | `hooks/register.ts` | хуки й порти до `$`; пам'ять модуля |
| тести | `tests/run.test.ts`, `tests/permission.test.ts`, `tests/step.test.ts`, `tests/receipt.test.ts`, `tests/stops.test.ts`, `tests/invariants.test.ts` | підробні порти хоста |

Порт хоста (`HostPort`): `now()`, `perf()`, `random(n)`, `toolNames()` (`$.tool.list()`), `check(tool, input)` (`$.tool.check`), `mode(agent)`, `rows(agentId)` (`$.session.messages`), `debug(label, error)`.

Pseudocode sketch (зв'язування):

    session.start:   register(spec from texts.ts); a refusal → debug line, every hook passes events unchanged
    tool.run {plan}: PlanCall(memory, input, agentOf(e), host)
    tool.check:      Check(memory, e, next, host)         .catch → deny for a plan or a step; next(e) or the verdict already got otherwise
    turn.step:       yield* Step(memory, e, next, host)   .catch → Finish(failure); yield* next(e) when nothing was yielded
    tool.call:       Receipt(memory, e, next, host)       .catch → Finish(failure); next(e)
    tool.call {tool: "REPL"}: codeModeAgents.add(agentOf(e)); RETURN next(e)
    session.append door delivery: NoteDelivery(memory, row)
    agent.spawn:     r = await next(e); IF r.agentId: agentModes.set(r.agentId, e.permissionMode); RETURN r     // absent on deny and for a remote agent
    turn.complete:   TurnEnd(memory, agentOf(e))        agent.report: AgentEnd(memory, agentOf(e))

Notes:

- `agentId` субагента — з результату `next(e)` хука `agent.spawn` (типи хоста 2.1.347, `AgentSpawnResult`); `permissionMode` — режим батька, який субагент успадковує; зонд P6 підтверджує обидва наживо. Субагент без запису в `agentModes` читає режим сесії.
- Мод рівня user стоїть під керованим context-editor і поруч з `named-values` рівня user; порядок хуків двох плагінів рівня user записує фаза 8 (маскування поверненого, [SP_NEXT_DEC_09](./next_steps.decisions.sp.md#SP_NEXT_DEC_09)).

**Result** (2026-12-19; CLI 2.1.347, `claude-sonnet-5-5`, stream-json; `.dev_flow/cache/live-test/next-steps-p5/`): `run.ts` (HostPort з `now` і монотонним `perf`, пам'ять модуля, PlanRun, PlanCall, обгортка Advance з виходом `gone`, Finish, `hookFailed`, `errorLine`, STALE_RUN_MS лише для `waiting`), `permission.ts`, `step.ts`, `receipt.ts`, `stops.ts` (кінець ходу будь-якого агента), `register.ts` (`.catch` на кожному хуку, `turn.complete` теж; `session.append` з дверима `delivery`); 30 нових тестів `keep`, увесь мод 106/106, `tsc` 0, `validate` ✔ (попередження типів матчера `REPL`). Димовий прогін — pass: s1 до рецензії ($0,34) і s2 після (одна відповідь моделі з `plan` на два виклики, два кроки `msg_hook_` з нульовим обліком, ≈ 0,1 с кожен, повернене в `context` останнього кроку, модель відповіла за ним; рядків збою мода в журналі немає; $0,22). Рецензія — три раунди (WARNINGS, WARNINGS, confirm PASS); прогалини STALE_RUN_MS у `stepping` і кінця ходу субагента вирішено рішенням агента в SP_NEXT §02_08; unobserved — у Notes фази 8.

### Phase 6 — Годинник кешу context-editor (`mods/context-editor/hooks/cacheclock.ts`) [DONE]  {#PL_NEXT_P6}

**Depends on:** Phase 1 (крок A: §02_10 — у `next_steps.hooks.sp.md`); до фази 8
**Implements:** [SP_NEXT_02_10](./next_steps.hooks.sp.md#SP_NEXT_02_10); змінює [SP_HELP_02_09](./context_helper.batches.sp.md#SP_HELP_02_09) «Оновлення»
**Verify:** [SP_NEXT_05_01](./next_steps.verify.sp.md#SP_NEXT_05_01) рядки «Годинник context-editor»: `{ stopReason: "tool_use", usage: null }` — AnsweredWithoutRequest = true, `tick` не викликано; `{ stopReason: null }` — `tick`; `usage` не null — `tick` і перевірка; плюс: SP_HELP_02_09 «Оновлення» — остаточний текст без позначеного виключення, останній абзац §02_10 SP_NEXT каже, що зміну реалізовано (DOC-01); тести `cacheclock.test.ts` і `idle.test.ts` (обидва імпортують `hooks/cacheclock.ts`) через тимчасову теку; `tsc` context-editor

What to change:

| Entity | Module | Change |
|--------|--------|--------|
| предикат | `mods/context-editor/hooks/cacheclock.ts` | AnsweredWithoutRequest(result): `stopReason` не null і `usage` null |
| хук кроку | `mods/context-editor/hooks/register.ts` (`stepDone`, хук `turn.step`) | крок без запиту не ставить час кінця в ClockMemory |
| тест | `mods/context-editor/tests/cacheclock.test.ts` | три випадки Verify |
| документи | `docs/context_helper.batches.sp.md`, `docs/next_steps.hooks.sp.md` (§02_10 після поділу фази 1) | остаточний текст; Changelog обох |

Notes:

- context-editor — керований плагін: кожна нова сесія машини читає робоче дерево, тож зміна діє одразу після правки; S7 фази 8 перевіряє її наживо.

**Result** (2026-12-19): `StepEnd`, `answeredWithoutRequest` і `stepEnded` у `mods/context-editor/hooks/cacheclock.ts`; `stepDone` у `register.ts` бере результат кроку й після кроку без запиту не ставить часу й не запускає перевірки; тест «CacheClock — крок без запиту» (`keep`, `spec`); `cacheclock.test.ts` і `idle.test.ts` — 35/35, `tsc` context-editor — 0, `validate` ✔. Документи: SP_HELP_02_09 «Оновлення» — правило замість позначеного виключення; узгоджено §01_07, §03_03 і діаграму §04_04 SP_HELP, преамбулу SP_CTX §02, §02_12 і рядок CLAUDE.md; SP_NEXT §02_10 — реалізовано. Рядок verify «`usage` не null — `tick` і перевірка»: тест перевіряє `tick`; виклик перевірки в зв'язуванні не змінився — наживо його перевіряє S7 фази 8. Обмеження [SP_NEXT_DEC_12](./next_steps.decisions.sp.md#SP_NEXT_DEC_12): відповідь API без `usage` зі `stopReason` годинник прочитав би як крок без запиту — не перевірено для сторонніх провайдерів.

### Phase 7 — Навичка й пакування (`mods/next-steps/skills/writing-plans/SKILL.md`) [DONE]  {#PL_NEXT_P7}

**Depends on:** Phase 5 (тексти остаточні); Phase 1 (P8 для прикладу з правкою)
**Implements:** [SP_NEXT_02_11](./next_steps.lang.sp.md#SP_NEXT_02_11), остаточний TOOL_DESCRIPTION [SP_NEXT_02_01](./next_steps.sp.md#SP_NEXT_02_01)
**Verify:** [SP_NEXT_05_01](./next_steps.verify.sp.md#SP_NEXT_05_01) «Навичка»: `tests/skill-check.sh` — опис ≤ 250 символів, файл ≤ 9 000, кожна обгортка й глобальне ім'я з прикладів є в таблиці `hooks/builtins.ts`; плюс: TOOL_DESCRIPTION ≤ 1 500 символів і називає навичку; `claude plugin validate mods/next-steps`; рядок маркетплейсу — за формою рядка `named-values`

What to create:

| Entity | Module | Purpose |
|--------|--------|---------|
| навичка | `skills/writing-plans/SKILL.md` | зміст §02_11: коли план окупається, мова й відмінності від `REPL`, кроки й повернене, зупинки, дозвіл, іменовані значення, ціна, Code Mode; 4 приклади до 15 рядків |
| перевірка | `tests/skill-check.sh` | межі й словник прикладів |
| маркетплейс | `.claude-plugin/marketplace.json` | рядок `next-steps` з `./mods/next-steps` |
| документи репозиторію | `CLAUDE.md`, `docs/_framework.md` | мод у «What this repo is», команди, абзац архітектури; шари мода, якщо таблиця шарів їх називає |
| мапа | `.session-view/map.json` | `next.skill`, `next.tests`; op `map` |

**Result** (2026-12-19): навичка `skills/writing-plans/SKILL.md` (опис 220 з 250, файл 7 537 з 9 000 символів; чотири приклади до 8 рядків, кожен пройшов через інтерпретатор з очікуваним значенням); остаточний TOOL_DESCRIPTION (1 107 символів, називає навичку) з тестом `tests/texts.test.ts` (`keep`, `spec`); `tests/skill-check.sh` — назва й тека, межі, повне ім'я інструмента, межі плану за константами (з SLICE_MS), кожне вільне ім'я, член глобального об'єкта, метод і ім'я після `new` прикладів — за таблицями `builtins.ts`, `calls.ts`, `settle.ts` (вбудований `python3 -I`; на зіпсованих копіях відмовляє за кожним видом порушення); рядок `next-steps` маркетплейсу `claudemods` (мод не встановлено — фаза 9); CLAUDE.md, README, `docs/_framework.md` (розділ «Мод next-steps»), `docs/_index.md`, мапа (`next.skill`), run-map; увесь мод 107/107, `tsc` 0 (`lib es2023`), `validate` ✔. Ескалація до SP_NEXT §02_11 (рішення агента): головні сесії хостів 2.1.337–2.1.352 не мають `Grep` і `Glob` (plugin-hooks 201) — приклад правки шукає через `$`, навичка каже про NO_TOOL; правило SPEC-05. Рецензія — 2 раунди (WARNINGS: 4 `should`, 5 `prefer` — виправлено за приписами; confirm PASS). Навичка в живій сесії (перелік хоста, агент її відкриває) — фаза 8.

### Phase 8 — Живі сценарії (`.dev_flow/cache/live-test/next-steps-live/`) [DONE]  {#PL_NEXT_P8}

**Depends on:** Phases 5–7
**Implements:** [SP_NEXT_05_03](./next_steps.verify.sp.md#SP_NEXT_05_03) S1–S7, живі рядки [SP_NEXT_05_04](./next_steps.verify.sp.md#SP_NEXT_05_04)
**Verify:** S1–S7 — очікуваний результат кожного сценарію за хостом (stream-json CLI; термінал під GNU screen для S3, S5, S6) і серією (DOC-02); крайні випадки: `plan` разом з іншими викликами відповіді (S1), крок `AskUserQuestion`, крок `mcp__named-values__values` з `read` (квитанція з рядків розмови), повернене з прихованим значенням — порядок хуків записано, модель повторює крок мода — лічильник; тригери DEC_09 і C_NEXT_DEC_05 (S4) закрито або переглянуто

**Result** (2026-12-19): stream-json (`ns_live.py`, `claude-sonnet-5-5`, `--plugin-dir mods/next-steps`): S1 — pass (s1b1: навичку відкрито перед планом, один запит на відповідь з планом, 2 кроки `msg_hook_` з нульовим обліком і STEP_MARK, повернене в `context` останнього кроку, відповідь моделі спирається на нього); без підказки (s1a1) агент обрав `&&` одним Bash — можливість, не обов'язок; `plan` поряд з Read в одній відповіді (s1p1) — pass, крок плану після обох результатів. S2 — pass (s2a1, s2a2: класифікатор судить план — рядок `Slow permission decision` 2 631 мс у s2a1 і 3 287 мс у s2c1, у s2a2 і s2b1 рядка немає; три кроки з дозволом мода, крок під `deny` людини — зупинка перевіркою наперед `before call 4`; s2b1: крок під `ask` людини — `asked`); план, який класифікатор заборонив, — unobserved (s2c1: класифікатор дозволив дослівний план `curl … | sh` до хоста `.invalid`; s2d1: план з відправленням файла секретів модель відмовилась викликати сама; шлях — стандартна відмова хоста до `tool.run`, вердикт мода — unit `permission.test`). S4 — pass (s4a; агент `workflow()` — wf1). S7 — pass за рядком телеметрії (s7b: `Cache clock: warm — the last request was 1 min ago` з кроку мода одразу після 75-секундного кроку); читання реєстру context-editor після ходу дало `cache: None` в s7a і s7b. Термінал (`term_live.py`, GNU screen, `--permission-mode default`): S3 — pass (t1b: діалог на кожен крок з підписом опису, провал після «так» — `asked`); «ні» (t3a) дає ту саму форму, що Esc: план зупинено (`asked`), але хост лишає в рядку власний текст відмови, тож речення STOPPED до моделі не доходить, і хід перервано (hooks §02_05 виправлено); S6 — pass (t2a: план зупинено після кроку 1, модель відповіла людині), але модель сказала, що план іде далі: зупинка `person` не дає тексту (Backlog); S5 — unobserved (`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=0` у налаштуваннях людини вимикає Code Mode за будь-якої змінної оболонки). Крайні випадки: крок AskUserQuestion — pass у терміналі (t1a у режимі auto, t1b у default; у stream-json інструмента немає); крок `read` `named-values`: квитанція в хук мода — pass (nv1: `next-steps` з `--plugin-dir` стоїть вище за `named-values` у `tool.check` і `tool.call`), шлях з рядків розмови — unobserved наживо (порядок під `--plugin-dir` протилежний; зонд P11 — лише факт хоста); приховане значення — у рядку кроку посилання, у результаті й поверненому — маска (nv1, тригер DEC_09 не спрацював); крок, чий вхід розгорнув `named-values`, не вдається — власна помилка інструмента (nv2a, порядок у §03_03); повторених моделлю кроків мода — 0 у 16 прогонах з кроками. Тригер C_NEXT_DEC_05 не спрацював і наживо (s4a, wf1). Зонди Notes (плагін `nsx`): `.catch` хука `turn.step` без підсумку після шматків мода — хост питає модель у тому самому кроці й ламає пару `tool_use`/`tool_result` (px-a), з підсумком — крок закінчено після всіх чотирьох шматків (px-c) і після двох, коли `.catch` віддав решту (px-e); `next(e)` у `.catch` на кроці моделі продовжує потік без повтору (px-b); тіммейти — unobserved (у сесії немає `TeamCreate`); кінець ходу агента `workflow()` — unobserved (план закінчився сам). Виправлено в цій фазі: `.catch` хука `turn.step` віддає решту шматків і повертає підсумок кроку (`step.ts`, `run.ts`, `register.ts`), REFUSED_CHECK без подвійної крапки, RefusalText без подвійної обгортки `<tool_use_error>`; вердикт null — і відмова власної перевірки входу інструмента (окрема `sleep 75`). VS Code не запускали: stream-json стоїть за нього (§05_03). Мод 107/107, `tsc` 0; прогони ≈ $5.

Notes:

- Драйвери: `ns_live.py` (stream-json) і `term_live.py` (термінал під GNU screen, `--permission-mode default`) у `.dev_flow/cache/live-test/next-steps-live/`; процес `claude --plugin-dir mods/next-steps` зі знятими змінними `CLAUDE*`.
- S5 — термінал з Code Mode; не запускався: `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=0` у налаштуваннях людини вимикає його за будь-якої змінної оболонки. S7 — зміна фази 6 у робочому дереві context-editor.
- Знахідки хоста — нові пункти `plugin-hooks-steps.md`; розбіжність з контрактом — escalation до SP_NEXT.
- Unobserved з рецензії фази 5 (зонд у цій фазі): `.catch` хука `turn.step` після шматків мода повертає `undefined` — чи хост закінчує крок як є, а не кличе `next(e)` замість хука (hooks §02_04); `.catch` на кроці моделі, чий потік зламався посередині, кличе `next(e)` знову — чи повтор не дублює шматки (інваріант «подія без PlanRun — без змін», §05_02); чи кличе `plan` тіммейт і агент `workflow()` і чи чує мод кінець їхнього ходу (§02_08).

### Phase 9 — Серія verify й установлення (`.dev_flow/cache/live-test/next-steps-live/`) [DONE]  {#PL_NEXT_P9}

**Depends on:** Phase 8
**Implements:** [SP_NEXT_05_03](./next_steps.verify.sp.md#SP_NEXT_05_03) S8; [C_NEXT_DEC_06](./next_steps.concept.md#C_NEXT_DEC_06); відкат [SP_NEXT_06_01](./next_steps.sp.md#SP_NEXT_06_01)
**Verify:** S8 — 6–10 прогонів з модом і стільки ж без нього на однакових задачах (sonnet, stream-json): затримка ходу, кількість запитів, довжина виходу кроку моделі після кроків мода, частота повторених моделлю кроків; таблиця чисел для розробника (DOC-02); C_NEXT_DEC_06 записує числа й рішення розробника; після слова розробника — `claude plugin install next-steps@claudemods --scope user` і порядок `next-steps`/`named-values` у `tool.check` і `tool.call` після встановлення (налагодження; прогін на кшталт nv2a фази 8: від нього залежать зупинка `asked` проти власної помилки й квитанція `read` з рядків, [§03_03](./next_steps.sp.md#SP_NEXT_03_03)), і `/reload-plugins` у сесії, що йде, дає інструмент `plan` (plugin-hooks 180); відкат за §06_01: після вимкнення плагіна в новій сесії інструмента `plan` немає, і план, що йшов, не продовжується

**Result** (2026-12-19): серія S8 (`s8.py`, `s8_table.py` у `.dev_flow/cache/live-test/next-steps-live/`; хост 2.1.347, `claude-sonnet-5-5`, stream-json; 16 прогонів, 3,43 $). Задачі: ta — перейменування через Read/Edit і перевірка (9–10 викликів), tb — конвеєр Bash з умовами (5 викликів), td — пошук за журналом (2–4 виклики). По 2 прогони з модом (промпт просить один план) і без мода; режим acceptEdits для всіх задач, auto — для tb. Середні — хід і запити (у дужках — без запиту навички): ta 11,3 проти 15,2 с, 3,5 (2,5) проти 5; tb 7,6 проти 10,9 с, 3 (2) проти 6; td 9,3 проти 11,2 с, 3,5 (2,5) проти 5; tb в auto 11,2 проти 7,0 с (без мода агент дав 3 виклики Bash замість 6). Вихід запиту після кроків мода — 45–166 токенів проти 46–99; повторених моделлю кроків 0; перевірки задач пройдено в усіх 16 прогонах. Злам кешу: з прапорцем драйвера `--max-budget-usd` (хост додає рядок бюджету після кожного результату) після кожного плану з 5+ кроків (ta, tb — 6 з 6) наступний запит читає лише tools+system і переписує ≈ 31–34 тис. токенів розмови, +0,12 $ на прогін; плани до 4 кроків (td) — без зламу. Дозаміри без прапорця на встановленому моді (n5m, n6m, n8m, n9m; 0,87 $): 5 і 6 кроків — без зламу, 8 і 10 — злам (7 не міряно). Ціна без першого запиту (середні за групою): з модом 0,08–0,21 $, без мода 0,07–0,09 $. У режимі auto (tb) без мода агент сам склав команди в 3 виклики Bash, і хід без плану був коротший. Рішення розробника — «Закрити DEC_06 зараз» ([C_NEXT_DEC_06](./next_steps.concept.md#C_NEXT_DEC_06)); шляхи зменшити злам — у Backlog.

Встановлення — за словом розробника «Так, встановити»: `next-steps@claudemods`, user scope (14:28). Порядок після встановлення — як ключі `enabledPlugins`: `named-values` вище за `next-steps` і в `tool.check`, і в `tool.call`. Прогони: nv2i — провал під `nothrow()` зупиняє план з `asked`; nv1i — квитанція `read` приходить з рядків, план іде далі; nv3i — повернене з прихованим значенням `named-values` приховує цілком, витоку немає (TD_20261219_143834_named-values-context-mask). За рішенням розробника ключ `next-steps` переставлено перед `named-values` у `~/.claude/settings.json`: nv2j — `nothrow()` дає `{ exitCode: 3 }`, nv3j — маска в результаті, повернене ціле. `/reload-plugins` у сесії терміналу, відкритій з вимкненим модом, після `claude plugin enable` дає інструмент `plan` (rl1: план повернув `reloaded`). Відкат: після `claude plugin disable` нова сесія без `plan`, кроки робить модель (rb1). План, перерваний вимкненням посередині, — unobserved: вимкнення посеред плану не відтворювали; PlanRun живе лише в пам'яті модуля. Verify проти протоколу (DOC-02): S8 і дозаміри — stream-json, режими acceptEdits і auto; порядок і відкат — stream-json; `/reload-plugins` — термінал; VS Code не перевірено.

Notes:

- 12–20 прогонів на sonnet; за ціною спайку next_steps — ≈ $2.

### Phase 10 — Відповідь на прохання відкрити навичку (`mods/next-steps/hooks/skillask.ts`) [DONE]  {#PL_NEXT_P10}

**Depends on:** Phase 9
**Implements:** [C_NEXT_DEC_13](./next_steps.concept.md#C_NEXT_DEC_13), [C_NEXT_03_07](./next_steps.concept.md#C_NEXT_03_07); [SP_NEXT_02_12](./next_steps.sp.md#SP_NEXT_02_12) (SkillAsk), [SP_NEXT_02_01](./next_steps.sp.md#SP_NEXT_02_01) (останнє речення TOOL_DESCRIPTION), [SP_NEXT_02_02](./next_steps.sp.md#SP_NEXT_02_02) (результат з `context`); [SP_VIS_DEC_22](./visual.decisions.sp.md#SP_VIS_DEC_22)
**Verify:** [SP_NEXT_02_12](./next_steps.sp.md#SP_NEXT_02_12) «Перевірка»: модульні тести й живий сценарій першого плану
**Task:** `task_20261229_105706_skill-refusal-mods`; разом з [PL_VIS_P21](./visual.p21.plan.md#PL_VIS_P21) і [PL_NVAL_P14](./named_values.p14.plan.md#PL_NVAL_P14)

- **A — тексти** (`hooks/texts.ts`): речення SKILL_ANSWER, останнє речення TOOL_DESCRIPTION з ним, SKILL_ASK; тест межі опису 1 500 символів і `tests/skill-check.sh`.
- **B — `hooks/skillask.ts`** (чистий; імпортує лише `texts.ts`): SkillAskMemory, SkillOpened, SkillAsk над HostPort (`session()`, `conversation()`, `debug()`); `asked` і `busy` — до першого очікування (CONC-03); збій порту — запис налагодження й жодного рядка (ERR-01). Тест `tests/skillask.test.ts`.
- **C — PlanCall і зв'язування** (`hooks/run.ts`, `hooks/register.ts`): HostPort дістає `session` і `conversation`; Memory — `skillAsk`; відповідь PlanCall з результатом для події без `agentId` несе рядок у `context`. Підробки HostPort у наявних тестах дістають нові члени.
- **D — документи:** таблиця шарів `docs/_framework.md`, карта проєкту, `CLAUDE.md` — абзац мода next-steps.
- **E — перевірка:** `claude plugin validate mods/next-steps`; тести задачі в тимчасовій теці (`skillask`, `run`, `texts`); `tsc` з тимчасовим tsconfig (`lib: ["es2023"]`); `sh mods/next-steps/tests/skill-check.sh`. Живі прогони — один драйвер на три моди (`.dev_flow/cache/live-test/skill-ask/`, stream-json, як його пускає VS Code; Opus 5.6 і Sonnet 5.6; встановлені моди читаються з робочого дерева, тож `--plugin-dir` не потрібен). Сценарій мода: запит, що веде до першого виклику інструмента; очікування — або агент сам відкрив навичку до виклику (рядка немає), або відповідь першого виклику несе рядок SKILL_ASK, і тоді агент у тому ж ході відкриває навичку чи каже людині причину й умову; другий виклик тієї ж сесії рядка не несе. Результат — таблиця за моделлю й сценарієм (DOC-02).

**Result** (2026-12-29): кроки A–E. Модульні тести задачі — 36 pass у 8 файлах (`skillask`, `run`, `receipt`, `step`, `stops`, `permission`, `invariants`, `texts`); `tsc`, `skill-check.sh` — чисто, `claude plugin validate` — з попередженням, старшим за фазу (TD_20261229_121925_repl-matcher-type). Наживо (драйвер `.dev_flow/cache/live-test/skill-ask/live.py`, два запити в одній сесії; хост CLI 2.1.358, stream-json (`claude -p`, як його пускає VS Code), встановлені моди з робочого дерева. У терміналі, після `--resume` і з субагентом прогонів не було (unobserved): там рядок і його межі тримаються на модульних тестах і типах хоста):

| Сценарій | Sonnet 5.6 | Opus 5.6 |
|----------|------------|----------|
| direct — запит просить план першою дією, без навички | pass ×1: рядок SKILL_ASK у відповіді прийнятого плану; перед другим планом агент відкрив навичку; другий план без рядка | pass ×1: те саме, агент сказав людині, що спершу відкриє навичку |
| natural — запит не називає ні інструмента, ні навички | pass ×1: навичку відкрито до першого плану, рядка немає | pass ×1: те саме |

## Backlog

Items deferred from the current implementation cycle (each names the trigger that returns it to scope, or the owner who decides):

- Злам кешу після довгого плану (фаза 9, S8): кроки мода не ставлять міток кешу, тож після довгого плану (у звичайній сесії 8 кроків уже ламали, 6 — ні, 7 не міряно; з рядком бюджету `--max-budget-usd` — від 5) наступний запит пише розмову заново (≈ 3,9 $ за мільйон переписаних токенів). Шляхи: позначка кроку в тексті результату замість окремого блоку тексту (менше позицій на крок); кілька незалежних викликів в одному кроці (`Promise.all`, зонд кроку з кількома викликами нижче); межа кроків плану за вікном кешу. Повернутися, коли розробник скаже про ціну, коли API змінить правило пошуку кешу (~20 позицій) або коли довгі плани стануть типовим шляхом у навичці.
- Примітка про зупинку без тексту (`person`, «ні» в діалозі): у прогоні t2a фази 8 модель після зупинки `person` сказала людині, що план іде далі. Шляхи: мод дописує до доставленого рядка `queued_command` речення про зупинку (рамка мода, не слова людини), або навичка й опис інструмента прямо кажуть, що наступний запит після такого повідомлення означає кінець плану. Тригер: повтор у прогоні з повідомленням людини посеред плану (на кшталт t2a) чи слово розробника.
- Кілька викликів `Promise.all` одним кроком: зонд, чи хост приймає й виконує кілька шматків `tool` одного кроку хука (тригер [SP_NEXT_DEC_04](./next_steps.decisions.sp.md#SP_NEXT_DEC_04)) — return when: S8 покаже плани з `Promise.all` на 3 і більше виклики щонайменше в третині прогонів, або розробник попросить. Перевірка тригера (фаза 9): у S8 і дозамірах 0 з 13 планів мали `Promise.all` — не спрацював.
- Посилення захисту: приховані значення в рядках кроків ([SP_NEXT_DEC_09](./next_steps.decisions.sp.md#SP_NEXT_DEC_09) B), операція хоста довша за SLICE_MS (§05_04), інструмент, який у режимі auto дозволяє лише класифікатор, і плагін вище Check у `tool.check` (SP_NEXT §03_03, [DEC_18](./next_steps.decisions.sp.md#SP_NEXT_DEC_18); шлях — вердикт `ask` для кроку, на який спрацював `tool.judge`, потребує зонда) — return when: мод працює стабільно після фази 9 (пам'ять проєкту «спершу прототип»), рішення розробника.
- Автор на сторінці «Сесія» для інструментів без поля опису ([SP_NEXT_DEC_13](./next_steps.decisions.sp.md#SP_NEXT_DEC_13)) — return when: розробник попросить.
- Receipt за формою підсумку Code Mode ([SP_NEXT_DEC_14](./next_steps.decisions.sp.md#SP_NEXT_DEC_14)) — return when: форма підсумку `REPL` стане відомою з документації чи зонда.
- Живі прогони на opus — return when: розробник попросить (пам'ять проєкту: живі прогони на sonnet).
- Робота на Windows (`PowerShell` як `$`) — return when: мод запускають на Windows.
- Точне місце відмови за глибиною на межі MAX_NESTING (рецензія фази 2, раунд 2, F2): розбір бачить висоту вузла-контейнера (скрипт, блок, масив, виклик) лише після його останньої частини, тож за глибини рівно на межі відмова називає початок контейнера, а помилка правила 3 чи 4 в його пізнішій частині йде першою (виняток записано в lang [§03_01](./next_steps.lang.sp.md#SP_NEXT_03_01) правило 3); шляхи — у `mk` порівнювати висоту з кількістю відкритих вузлів, які напевно стануть предками, або перевіряти глибину останньою, після розбору, і називати перший за текстом надто глибокий вузол; тим самим кроком — точніший текст для `await` у параметрах async-функції — return when: відмову за глибиною зустріне живий прогін чи серія S8, або розробник попросить.

## Design Decisions  {#PL_NEXT_DEC}

### DEC_01 — Порядок фаз: зонди хоста до коду мода  {#PL_NEXT_DEC_01}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Коли встановлювати факти хоста P1–P11, від яких залежать деталі контрактів: до коду, разом із кодом чи наприкінці?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Зонди першою фазою на пробному плагіні спайку | ExitStatus, форма Read, DESC_TOOLS, ключ режиму субагента й рядок квитанції відомі до фаз 4 і 5; пробний плагін і драйвер уже є |
| B — Тонкий робочий мод на всю вертикаль, зонди на ньому | Код раніше, але розбіжність з хостом переробляє вже написані фази 4 і 5 |
| C — Живі перевірки лише в фазі 8 | Найдешевше спочатку, найбільший ризик переробки |

**Decision:** A
**Rationale:** C_NEXT_DEC_05 і SP_NEXT_05_05 називають зонди першою фазою плану; так зроблено в [PL_NVAL_DEC_01](./named_values.plan.md#PL_NVAL_DEC_01) і PL_ENV.
**Rejected because:** B — переробка фаз 4 і 5; C — те саме пізніше й дорожче.

### DEC_02 — Розбір скрипта  {#PL_NEXT_DEC_02}

> **Status:** resolved
> **Date:** 2026-12-18

**Question:** Як розбирати скрипт підмножини JavaScript у модулі хуків без npm і API Node?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Власний лексер і розбір рекурсивним спуском з Pratt, лише граматика §01_02 | Власні тексти PLAN_SYNTAX і PLAN_UNSUPPORTED з рядком і стовпцем; ≈ 1,5–2 тис. рядків з тестами `keep`; без стороннього коду |
| B — Копія acorn (MIT, ≈ 6 тис. рядків) і перевірка дерева на підмножину | Повна граматика ES і зрілі помилки, але чужий код у моді, його розмір і адаптація до правил модуля хуків |

**Decision:** A. Розробник обрав «Власний розбір (Recommended)» (AskUserQuestion «Розбір», 2026-12-18).
**Rationale:** Граматика підмножини обмежена таблицею §01_02, а відмова PLAN_UNSUPPORTED має називати першу конструкцію поза мовою за текстом — це простіше у власному розборі, ніж у перевірці чужого дерева.
**Rejected because:** B — сторонній код і його супровід у моді заради граматики, більшу частину якої мод відкидає.

### DEC_03 — Модель виконання інтерпретатора  {#PL_NEXT_DEC_03}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Як інтерпретатор зупиняється на `await` незавершеного виклику й продовжує в наступній події хоста, з кількома задачами async-функцій ([SP_NEXT_DEC_17](./next_steps.decisions.sp.md#SP_NEXT_DEC_17))?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Обхід дерева, де задача — генератор хоста, а `await` віддає керування планувальникові; піддерева без `await`, позначені розбором, обчислює синхронний обхід | Зупинка й продовження — `next()` генератора; ціну генератора платять лише вузли на шляху до `await`; лічильник вузлів синхронний, тож зріз міряється точно; стан не серіалізується (його й не треба, SP_NEXT_DEC_15) |
| B — Явний стек кадрів або байткод | Стан можна серіалізувати, але інтерпретатор у кілька разів більший, а серіалізація не потрібна |
| C — Обхід async-функціями хоста з обіцянками, які розв'язує квитанція | Кожен вузол — мікрозадача: зріз SLICE_OPS повільний, а час зрізу мішається з часом подій хоста |
| D — Генератор на кожен вузол, без синхронного обходу | Простіше за A, але кожен вузол платить ціну генератора, і межа SLICE_OPS може не спрацювати раніше за SLICE_MS |

**Decision:** A
**Rationale:** Спайк next_steps показав, що призупинене виконання живе між подіями модуля; генератори хоста дають таку зупинку без власного стека, а синхронний обхід тримає межі SLICE_OPS і SLICE_MS.
**Rejected because:** B — обсяг без потреби; C — повільний і неточний зріз; D — ціна генератора на вузлах, які ніколи не чекають.

### DEC_04 — Розклад модулів  {#PL_NEXT_DEC_04}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Як поділити код мода на модулі?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Чисті модулі за контрактами SP_NEXT (`texts`, `lexer`, `parser`, `values`, `builtins`, `interp`, `calls`, `settle`, `returntext`, `run`, `permission`, `step`, `receipt`, `stops`) і `register.ts` | Кожен модуль тестується з підробним портом; фази 2–5 зачіпають свої модулі; більше файлів |
| B — Кілька великих модулів (`language.ts`, `hooks.ts`) | Менше файлів, але тести й правки зачіпають чужі контракти |

**Decision:** A
**Rationale:** Шаблон портів обох наявних модів (CLAUDE.md), STRUCT-02 і пам'ять проєкту «лише зачеплені тести».
**Rejected because:** B — ширші запуски тестів і змішані контракти.

### DEC_05 — Поділ парасольки SP_NEXT  {#PL_NEXT_DEC_05}

> **Status:** resolved (agent)
> **Date:** 2026-12-18
> **Доповнено:** 2026-12-23, [DEC_06](#PL_NEXT_DEC_06) — варіант C виконано після реалізації

**Question:** Парасолька SP_NEXT після DEC_17 і рецензії плану має 8 323 слова, понад `soft_split` (8 000), а фаза 1 допише в неї факти зондів. Ділити її і як?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Першим кроком фази 1: §02_03–02_05 і §02_07–02_10 (дозвіл, крок, квитанція, повернене, зупинки, Code Mode, годинник) — у `next_steps.hooks.sp.md` | Факти P3–P7, P10, P11 лягають у дочірній файл хуків; у парасольці лишаються структури, тексти, PlanCall, межі довіри, переходи, оборотність і рішення (≈ 6 400 слів); фаза 5 читає `hooks` і парасольку |
| B — Не ділити до `hard_split` (12 000) | Без роботи зараз; кожна наступна правка парасольки йде понад `soft_split` |
| C — Винести рішення §07 | Рішення відриваються від структур, на які посилаються найчастіше |

**Decision:** A
**Rationale:** dev-flow Docs Scaling: понад `soft_split` поділ планується на наступній змістовній правці, а наступна змістовна правка — фаза 1; контракти хуків групуються з модулями фази 5, як дочірні файли SP_NVAL за модулями ([PL_NVAL_DEC_02](./named_values.plan.md#PL_NVAL_DEC_02)).
**Rejected because:** B — текст понад межею під час усієї реалізації; C — рішення найкраще читати поруч зі структурами й PlanCall.

### DEC_06 — Другий поділ парасольки SP_NEXT: рішення §07  {#PL_NEXT_DEC_06}

> **Status:** resolved
> **Date:** 2026-12-23
> **Decision owner:** developer
> **Level:** plan

**Question:** Після реалізації парасолька SP_NEXT знову понад `soft_split`: 8 332 слова, з них 40 % — §07 з рішеннями. [DEC_05](#PL_NEXT_DEC_05) відхилила винесення §07. Чи ділити далі і як?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Винести DEC_01–DEC_18 у `next_steps.decisions.sp.md`, у §07 лишити покажчик | Парасолька ≈ 5 300 слів; хто міняє правило, відкриває рішення окремо, за посиланням з контракту; зразок — SP_CTX |
| B — Прибрати старі рядки Changelog | ≈ 7 600 слів; наступна зміна мода знову може перейти поріг |

**Decision:** A. Розробник: «D — Поділ специфікації next-steps» (2026-12-22), план — «Ok» (2026-12-23).
**Rationale:** Підстава відмови в DEC_05 — «рішення найкраще читати поруч зі структурами й PlanCall» — стосувалась часу реалізації, коли рішення ще мінялись разом зі структурами. Нова обставина: реалізацію завершено (фази 1–9), рішення читають лише тоді, коли міняють контракт. Цей план (≈ 9 300 слів, `completed`) не ділимо: його фази завершено, далі в ньому з'являються лише записи рішень і пункти беклогу.
**Rejected because:** B — знімає перевищення лише до наступної зміни.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-18 | Initial version: дев'ять фаз, зонди першими (DEC_01); власний розбір — розробник (DEC_02); прогалину async-функцій SP_NEXT закрито до плану ([SP_NEXT_DEC_17](./next_steps.decisions.sp.md#SP_NEXT_DEC_17)) |
| 2026-12-18 | Рецензія, раунд 3 (без `must`; S4 — `should`, повтор 2, deferrable за критичності peripheral, застосовано): ескіз фази 3 — помилка перейнятого верхнім рівнем значення, повторного підсумку немає, обхід залежних углиб; рядок вузла |
| 2026-12-18 | Рецензія, раунд 2 (FAIL: 1 `must` — §01_03 і §02_06 SP_NEXT по-різному читали `await`): ескіз фази 3 — залежні незавершених значень, переймання, `Promise.all`, цикл із взаємним очікуванням; `unawaited(state)`; межа зрізу без `finally`; `agentId` лише коли є |
| 2026-12-18 | Рецензія, раунд 1 (FAIL: 1 `must` у SP_NEXT DEC_17 — повернене незавершене значення й `Promise.all`): Verify фаз 3 і 5 розведено за модулями; залежність фази 6 від кроку A фази 1; посилання при поділі; `agentId` субагента з `next(e)` `agent.spawn`; синхронний обхід піддерев без `await` (DEC_03 A, варіант D) |
| 2026-12-18 | Фаза 1: поділ парасольки SP_NEXT (крок A), зонди P1–P11 у `next-steps-p1/` (крок B), Result за хостом і прогоном; Status → in-progress; модуль `receipt.ts` — відмова за вердиктом кроку (P7) |
| 2026-12-18 | Рецензія фази 1, раунд 1: зонд P12 (режим auto, h1) і рядок Result; P3 і P7 — режим і «ні» unobserved; рішення розробника [DEC_18](./next_steps.decisions.sp.md#SP_NEXT_DEC_18) у Result фази 1 і модулях `permission.ts`, `receipt.ts`; драйвери фази 1 і пункти навички 197–200 у Relevant Context |
| 2026-12-18 | Рецензія фази 1, раунд 2: рядок P12 у таблиці зондів; Verify фаз 4–5 — рядки StepReceipt, яких вимагає DEC_18; рядок P12 Result без «тримає»; Backlog — інструмент лише для класифікатора й плагін вище в `tool.check` |
| 2026-12-19 | Фаза 2: Verify — рядок «вкладеність»; примітка про MAX_NESTING і доповнений перелік конструкцій поза мовою |
| 2026-12-19 | Рецензія фази 2, раунд 1: примітка фази 2 — глибина дерева, області, null у шматку тегованого шаблону; фаза 3 — обхід не глибше за MAX_NESTING; фаза 4 — відкрите питання Q1 (сирий чи оброблений текст `$`) |
| 2026-12-19 | Рецензія фази 2, раунд 2: Verify фази 2 — рядок «області й теговані шаблони»; Backlog — точне місце відмови за глибиною на межі MAX_NESTING (F2) |
| 2026-12-19 | Фаза 3: Q1 фази 4 — інтерпретатор віддає тегові `cooked` і `raw`; рецензія фази 3, раунд 1 — FileValue як об'єкт хоста фази 4 (W5), межа побудови рядка журналу — у Notes фази 4 (P6) |
| 2026-12-19 | Фаза 4 → DONE: Notes Q1 і P6 вирішено, Result; Backlog — поділ парасольки SP_NEXT за `soft_split` |
| 2026-12-19 | Фаза 5 → DONE: Result; ескіз зв'язування — TurnEnd агента події; Notes фази 8 — unobserved рецензії фази 5 |
| 2026-12-19 | Фаза 6 → DONE: Result (годинник кешу context-editor, рецензія 2 раунди) |
| 2026-12-19 | Фаза 7 → DONE: Result (навичка, перевірка, пакування; приклад правки без `Grep`, рецензія 2 раунди) |
| 2026-12-19 | Фаза 8 DONE: Result за хостами й серіями; виправлення `.catch` хука `turn.step` і текстів відмови; Backlog — примітка про зупинку без тексту |
| 2026-12-19 | Рецензія фази 8, раунд 1: Result — шлях квитанції з рядків unobserved, S7 за телеметрією, час класифікатора за рядками, зонд px-e; Notes — драйвери й S5; тригер Backlog; Verify фази 9 — порядок `next-steps`/`named-values` після встановлення |
| 2026-12-19 | Фаза 9 DONE: серія S8 і рішення DEC_06; встановлення, порядок хуків (`next-steps` вище за рішенням розробника), `/reload-plugins`, відкат; Backlog — злам кешу після довгого плану; план completed |
| 2026-12-19 | Рецензія фази 9, раунд 1: Result — дозаміри без `--max-budget-usd`, числа, auto; Backlog — межа зламу, перевірка тригера `Promise.all`, розмір плану |
| 2026-12-22 | Рішення розробника ([task_20261222_115931_audit-decisions](../.dev_flow/tasks/task_20261222_115931_audit-decisions.md)): поділ парасольки SP_NEXT взято в роботу |
| 2026-12-23 | [DEC_06](#PL_NEXT_DEC_06): рішення SP_NEXT винесено в дочірній файл; пункт беклогу про поділ виконано ([task_20261223_092818_next-decisions](../.dev_flow/tasks/task_20261223_092818_next-decisions.md)) |
| 2026-12-29 | Фаза 10 — правило відповіді на прохання відкрити навичку: речення в описі й рядок у результаті першого плану без навички ([C_NEXT_DEC_13](./next_steps.concept.md#C_NEXT_DEC_13), [SP_NEXT_02_12](./next_steps.sp.md#SP_NEXT_02_12); `task_20261229_105706_skill-refusal-mods`); фазу виконано того ж дня, статус `completed` |
