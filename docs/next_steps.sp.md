# Кроки плану агента без запиту до моделі — Specification  {#SP_NEXT}

> **Code:** SP_NEXT
> **Status:** active
> **Created:** 2026-12-18
> **Updated:** 2026-12-20
>
> **Concept:** [C_NEXT](./next_steps.concept.md)
> **Depends on:** [SP_HELP](./context_helper.sp.md) — годинник кешу context-editor ([SP_HELP_02_09](./context_helper.batches.sp.md#SP_HELP_02_09)), правило оновлення якого змінює §02_10; [SP_NVAL](./named_values.sp.md) — розгортання посилань у виклику кроку й власний вердикт хоста над дозволом плагіна ([SP_NVAL_02_06](./named_values.hooks.sp.md#SP_NVAL_02_06)), на які спираються §02_03 і DEC_09; [SP_CTX](./context_editor.sp.md) — рамки доставок посеред ходу ([SP_CTX_01_12](./context_editor.constants.sp.md#SP_CTX_01_12), `DELIVERY_FRAMES`), тексти яких повторює §01_07, бо модуль плагіна не імпортує модуля іншого плагіна
> **Used by:** —
> **Plan:** [PL_NEXT](./next_steps.plan.md) (completed)
> **Spike:** [guarded_steps.spike.md](./guarded_steps.spike.md), [next_steps.spike.md](./next_steps.spike.md)
> **Children:** [lang](./next_steps.lang.sp.md) — мова плану, інтерпретатор і навичка; [hooks](./next_steps.hooks.sp.md) — дозвіл, крок мода, квитанція, повернене, зупинки, Code Mode, годинник кешу; [verify](./next_steps.verify.sp.md) — критерії перевірки й зонди; таблиця «Дочірні файли набору» в [§02](#SP_NEXT_02)
>
> Мод `next-steps` реєструє інструмент `plan`. Агент передає ним скрипт підмножини мови Code Mode, мод виконує його власним інтерпретатором, і кожен виклик інструмента зі скрипта стає кроком ходу, на який мод відповідає сам: без запиту до API і з позначкою автора. Повернене скриптом модель читає в контексті результату останнього кроку. Відмова чи помилка кроку після питання дозволу, межа чи повідомлення людини зупиняє скрипт і повертає хід моделі; «ні» людини в діалозі дозволу кроку ще й перериває хід. Дозвіл залежить від режиму зі стану рушія: у режимі auto класифікатор судить план, а кроки, про які ядро питає за самим режимом, дозволяє мод; в інших режимах кроки судить ядро, як виклики моделі. Агента, що має `REPL` Code Mode, опис інструмента відсилає до `REPL`, а агентові, що вже кликав `REPL`, інструмент відмовляє. Читати тому, хто пише план чи код мода, змінює годинник кешу context-editor або перевіряє мод наживо.

## Contents

- [01. Data Structures](#SP_NEXT_01) — вхід плану, стан виконання, виклик кроку, тексти мода, константи; мова плану й значення викликів — у [lang](./next_steps.lang.sp.md)
- [02. Contracts](#SP_NEXT_02) — таблиця дочірніх файлів, хуки мода, реєстрація, виклик плану; дозвіл, крок мода, квитанція кроку, повернене, зупинки, Code Mode і годинник кешу context-editor — у [hooks](./next_steps.hooks.sp.md); інтерпретатор і навичка — у [lang](./next_steps.lang.sp.md)
- [03. Validation Rules](#SP_NEXT_03) — входи, що приходять з-поза мода; перевірки скрипта й значень під час виконання — у [lang](./next_steps.lang.sp.md)
- [04. State Transitions](#SP_NEXT_04) — життя виконання плану від прийняття до кінця
- [05. Verification](#SP_NEXT_05) — покажчик: критерії перевірки й зонди першої фази плану — у [verify](./next_steps.verify.sp.md)
- [06. Reversibility](#SP_NEXT_06) — вимкнення мода, план, перерваний посередині, і відкат зміни context-editor
- [07. Design Decisions](#SP_NEXT_DEC) — DEC_01–DEC_18: мова, повернене, зупинки, один виклик на крок, виклики без `await`, дозвіл за режимом, перевірка наперед, Code Mode, приховані значення, повідомлення людини, межі, годинник, сторінка «Сесія», підсумок виклику, стан у пам'яті, поле опису, async-функції, відмова після дозволу мода

## 01. Data Structures  {#SP_NEXT_01}

Позначення типів: `string`, `int` (ціле ≥ 0, якщо не сказано інше), `bool`, `list<T>`, `set<T>`, `map<K, V>`, `T | null`, `enum(…)`, `JsonValue` (будь-яке значення JSON). Значення мови плану ([§01_02](./next_steps.lang.sp.md#SP_NEXT_01_02)) живуть лише в інтерпретаторі мода й назовні виходять як JSON-вхід виклику (§01_05) або як текст поверненого (§02_07). Мова плану й значення викликів (§01_02–01_03) — у дочірньому файлі [lang](./next_steps.lang.sp.md) (таблиця набору — у [§02](#SP_NEXT_02)).

### 01_01. PlanInput  {#SP_NEXT_01_01}

Вхід інструмента `plan`.

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `script` | string | yes | — | від 1 до MAX_SCRIPT_CHARS кодових точок; програма мови плану (§01_02) | Текст скрипта — тіло асинхронної функції: `await` дозволено на верхньому рівні, `return` верхнього рівня закінчує скрипт його значенням; без `return` — значення останньої інструкції-виразу верхнього рівня, коли після неї стоять лише оголошення чи порожні інструкції, інакше `undefined` ([§01_03](./next_steps.lang.sp.md#SP_NEXT_01_03)) |

Інших полів немає (`additionalProperties: false`). Межу довжини названо в схемі (`maxLength`) і в описі інструмента (правило STRUCT-06).

### 01_04. PlanRun — стан виконання  {#SP_NEXT_01_04}

Один на агента. Живе лише в пам'яті модуля ([DEC_15](#SP_NEXT_DEC_15)).

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `agent` | string | yes | — | `agentId` події або `main` | Чий план |
| `judged` | bool | yes | — | — | План судив класифікатор режиму auto: перевірка виклику `plan` пройшла в режимі auto шляхом класифікатора (§02_03) |
| `state` | enum(`waiting`, `stepping`) | yes | — | — | `waiting` — скрипт стоїть, голова черги пройшла перевірку наперед і чекає кроку; `stepping` — крок віддано, квитанції ще немає |
| `startedAt` | int (мс) | yes | — | — | Коли план прийнято |
| `movedAt` | int (мс) | yes | — | ≥ `startedAt` | Останній рух: прийняття, крок, квитанція |
| `calls` | int | yes | 0 | ≤ MAX_CALLS | Скільки кроків віддано |
| `queue` | list<StepCall> | yes | [] | у порядку створення; довжина ≤ MAX_CALLS − `calls` | Виклики, які скрипт почав і які ще не віддано кроком |
| `current` | StepCall \| null | yes | null | не null тоді й лише тоді, коли `state = stepping` | Виклик, що його віддано кроком |
| `stepIds` | set<string> | yes | ∅ | — | Ідентифікатори `tool_use` кроків цього плану |
| `stop` | StopReason \| null | yes | null | лише `kind` = `person` з `place` = null | Причина зупинки, помічена між точками (повідомлення людини, §02_08); квитанція прив'язує її до виклику (`after`, §02_05), крок ходу — ні |
| `logs` | list<string> | yes | [] | не більше MAX_LOG_LINES | Перші рядки `log` |
| `logsDropped` | int | yes | 0 | — | Скільки рядків `log` понад MAX_LOG_LINES не збережено |
| `unawaited` | list<string> | yes | [] | — | Тексти UNAWAITED і UNAWAITED_TASK, які Finish складає для помилок значень, яких скрипт не чекав ([§02_06](./next_steps.lang.sp.md#SP_NEXT_02_06)) |
| `interp` | InterpreterState ([§02_06](./next_steps.lang.sp.md#SP_NEXT_02_06)) | yes | — | лише пам'ять модуля | Призупинене виконання скрипта |

**StopReason** — причина зупинки плану:

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `kind` | enum(`denied`, `asked`, `unjudged`, `refused`, `limit-calls`, `limit-slice`, `limit-total`, `person`, `nested`, `lost`, `turn-end`, `failure`) | yes | — | — | Що зупинило план |
| `place` | enum(`at`, `before`, `after`) \| null | yes | — | null лише тоді, коли виклику, до якого прив'язати зупинку, немає: межа зрізу до першого виклику, зупинка на кроці ходу (`person`, `limit-total`), `lost`, `turn-end`, `failure` | `at` — виклик відбувся й не вдався; `before` — виклик не відбувся; `after` — виклик відбувся, а далі план не пішов |
| `no` | int \| null | yes | — | не null тоді й лише тоді, коли `place` не null | Номер виклику |
| `tool` | string \| null | yes | — | не null тоді й лише тоді, коли `place` не null | Інструмент виклику |
| `reason` | string \| null | yes | null | не null лише для `refused` | Повний текст причини: NO_TOOL або REFUSED_CHECK (§01_06) |

Інваріанти: у агента не більше одного PlanRun; `calls` не спадає; `calls + len(queue) ≤ MAX_CALLS`; завершений план (кінець, помилка, зупинка) PlanRun не лишає — Finish видаляє його в тій самій події.

### 01_05. StepCall  {#SP_NEXT_01_05}

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `no` | int | yes | — | 1, 2, … у порядку створення | Номер виклику скрипта — той, що в позначці автора |
| `tool` | string | yes | — | рядок | Ім'я інструмента сесії |
| `input` | map<string, JsonValue> | yes | — | серіалізується в JSON | Вхід, обчислений скриптом; для DESC_TOOLS — з полем опису мода (§02_04) |
| `kind` | enum(`tool`, `shell`, `file`) | yes | — | — | Обгортка, що створила виклик: від неї залежить підсумок (Receipt, ShellOutput, вміст файла) |
| `shell` | {`nothrow`: bool, `as`: enum(`output`, `text`, `lines`, `json`)} \| null | yes | null | не null лише для `kind = shell` | Вибори `$`-обіцянки |
| `file` | enum(`text`, `lines`, `json`) \| null | yes | null | не null лише для `kind = file` | Метод FileValue |
| `id` | string \| null | yes | null | `toolu_01` і 22 символи `[A-Za-z0-9]` з криптографічного джерела | Ідентифікатор `tool_use`, коли виклик віддано кроком |
| `awaited` | bool | yes | false | — | Скрипт чекав цей виклик: `await`, список `Promise.all` чи значення, повернене async-функцією або верхнім рівнем ([§02_06](./next_steps.lang.sp.md#SP_NEXT_02_06)) |
| `verdict` | enum(`allow`, `ask`, `deny`) \| null | yes | null | ставить лише Check кроку | Вердикт, який мод повернув на крок у `tool.check` ([§02_03](./next_steps.hooks.sp.md#SP_NEXT_02_03)); Check піднімає до `allow` лише голий `ask` режиму, тож це й вердикт, який застосує хост, якщо плагін вище в ланцюгу `tool.check` його не змінить (§03_03, [DEC_18](#SP_NEXT_DEC_18)). За ним квитанція відрізняє помилку інструмента (`allow`) від зупинки (`ask`, `deny`, null; [§02_05](./next_steps.hooks.sp.md#SP_NEXT_02_05)); null — Check кроку не бачив |

### 01_06. Тексти мода  {#SP_NEXT_01_06}

Тексти англійською, бо їх читає модель. У коді це константи, а межі в них підставлено з констант, що ці межі тримають.

| Ім'я | Текст |
|------|-------|
| ACCEPTED | `next-steps: plan accepted. Its calls run next, one per step, each marked "next-steps: call N of your plan"; no model request is made between them. What the plan returns comes with the result of its last call.` |
| STEP_MARK | `next-steps: call {n} of your plan.` |
| DESC_OWN | `next-steps call {n}: {description}` |
| DESC_DEFAULT | `next-steps call {n} of the plan` |
| ENDED | `next-steps: your plan ended after {k} call(s).` |
| THREW | `next-steps: your plan threw after {k} call(s): {name}: {message} (line {line}).` |
| THREW_VALUE | `next-steps: your plan threw after {k} call(s) a value that is not an error: {preview} (line {line}).` — `preview` = `preview(value)` |
| STOPPED | `next-steps: your plan stopped {where}: {reason}. The rest of it did not run.` |
| STOPPED_BARE | `next-steps: your plan stopped: {reason}. The rest of it did not run.` — для `place` = null |
| DROPPED | `Call(s) {list} did not run: the plan threw first.` — `list`: `{n} ({tool})` через кому |
| LOGGED | `Logged:`, далі рядки журналу; понад MAX_LOG_LINES — рядок `({m} more lines not shown)` |
| RETURNED | `Returned:`, далі подання значення; для `undefined` — `Returned nothing.` |
| UNAWAITED | `Call {n} ({tool}), which the plan did not await, failed: {text}` — `text` обрізано до PREVIEW_CHARS символів |
| UNAWAITED_TASK | `An async call or Promise.all on line {line}, which the plan did not await, failed: {text}` — `line` — рядок виразу, що створив TaskValue (для функції, яку викликав вбудований метод, — рядок виклику методу); `text` = `{name}: {message}` для помилки, інакше `preview(value)`, обрізано до PREVIEW_CHARS символів |
| WAIT_CYCLE | `the plan's functions wait on each other` — текст `Error`, яке кидає `await` задачі верхнього рівня, коли задачі чекають одна одну ([§02_06](./next_steps.lang.sp.md#SP_NEXT_02_06)) |
| CUT | `[… {m} more characters cut]`; нижня межа — `[… at least {m} more characters cut]` |
| NO_TOOL | `no tool named {tool} in this session` |
| REFUSED_CHECK | `the permission check refuses it: {reason}` — `reason` перевірки без крапок у кінці, а без нього — `no reason given` |

`where`: `at call {n} ({tool})` (виклик відбувся й не вдався), `before call {n} ({tool})` (виклик не відбувся), `after call {n} ({tool})` (виклик відбувся, далі план не пішов). Межа зрізу після хоча б одного виклику має місце `after` останнього виклику з підсумком, а до першого — місця не має (STOPPED_BARE). Причини `reason`: `denied` — `the call was denied`; `asked` — `the call failed while its permission verdict was "ask": it was refused, or it ran and failed`; `unjudged` — `the call failed, and no permission verdict for it reached the plan`; `refused` — `{reason}`, тобто NO_TOOL або REFUSED_CHECK; `limit-calls` — `it reached {MAX_CALLS} calls`; `limit-slice` — `its code between two calls ran over {SLICE_MS} ms or {SLICE_OPS} operations`; `limit-total` — `it ran over {PLAN_TOTAL_MS ÷ 60 000} minutes`; `person` — `the person sent a message`; `nested` — `a plan cannot call the plan tool`.

Відмови інструмента `plan` (результат з `isError: true`):

| Код | Текст |
|-----|-------|
| PLAN_EMPTY | `next-steps: the plan has no script.` |
| PLAN_TOO_LONG | `next-steps: the script has {n} characters; the limit is {MAX_SCRIPT_CHARS}.` |
| PLAN_SYNTAX | `next-steps: syntax error at line {line}, column {col}: {message}.` |
| PLAN_UNSUPPORTED | `next-steps: line {line}: {construct} is not in the plan language (see the skill next-steps:writing-plans).` |
| PLAN_BUSY | `next-steps: a plan of yours is already running; its result comes with its last call.` |
| PLAN_CODE_MODE | `next-steps: you have Code Mode (you called the REPL tool); run the script with the REPL tool instead.` |
| PLAN_FAILED | `next-steps: the mod failed while it ran your plan; the rest of it did not run.` — збій хука `tool.run` (§02_08) |

### 01_07. Константи  {#SP_NEXT_01_07}

| Константа | Значення | Що тримає |
|-----------|----------|-----------|
| TOOL_NAME | `plan` | ім'я інструмента; повне ім'я — `mcp__next-steps__plan` |
| MAX_SCRIPT_CHARS | 20 000 | довжину скрипта в кодових точках |
| MAX_CALLS | 50 | кількість кроків одного плану |
| SLICE_OPS | 1 000 000 | операції інтерпретатора між двома викликами, до першого й після останнього; одна операція — один обчислений вузол синтаксичного дерева скрипта |
| SLICE_MS | 1 000 | мс роботи коду між двома викликами |
| PLAN_TOTAL_MS | 600 000 | мс від прийняття плану до останньої квитанції; число — як очікування коду в Code Mode, але мод рахує й час діалогів дозволу, а Code Mode — ні |
| STALE_RUN_MS | 660 000 | PlanRun у стані `waiting` без руху довше за цей час видаляється (§02_08) |
| MAX_DEPTH | 200 | глибину вкладених викликів функцій скрипта |
| MAX_NESTING | 200 | глибину синтаксичного дерева скрипта (рівень — кожен вузол дерева: сам скрипт, інструкція, оголошувач, вираз, властивість, шаблон деструктурування та його елемент; кожна ланка ланцюжка `a.b.c`, `f()()` і `x + y + z` — рівень) і вкладеність, яку проходить розбір (зокрема дужки, що вузла не дають); розбір та обхід дерева інтерпретатором рекурсивні, а стек хоста скінченний (§03_01, правило 3) |
| MAX_STRING_CHARS | 8 388 608 | довжину рядка, який створює скрипт, у кодових точках |
| MAX_ITEMS | 1 000 000 | кількість елементів масиву, `Map` чи `Set` |
| MAX_RETURN_CHARS | 20 000 | довжину поверненого тексту (§02_07) |
| MAX_LOG_LINES | 200 | рядки журналу в поверненому тексті |
| PREVIEW_CHARS | 200 | `n` у `preview` за замовчуванням |
| BASH_MAX_TIMEOUT_MS | 600 000 | найбільше значення `timeout` виклику Bash |
| PERSON_TOOLS | `AskUserQuestion`, `ExitPlanMode` | інструменти, що потребують людини (питання, схвалення плану): дозвіл плагіна діалогу не знімає (типи хоста, `ToolCheckResult.decision`), тож Check їхнього `ask` не піднімає (§02_03, [DEC_18](#SP_NEXT_DEC_18)) |
| DESC_TOOLS | `Bash`, `PowerShell`, `Agent` | інструменти, чиє поле `description` — підпис виклику, а не вміст (§02_04, [DEC_16](#SP_NEXT_DEC_16)) |
| STOP_FRAMES | `The user sent a new message while you were working:`; `Another Claude session sent a message while you were working:` | перший непорожній рядок доставки після відкривного тегу `<system-reminder…>`, з яким доставка зупиняє план (§02_08); тексти — з `DELIVERY_FRAMES` context-editor ([SP_CTX_01_12](./context_editor.constants.sp.md#SP_CTX_01_12)) |

Числа обрав агент ([DEC_11](#SP_NEXT_DEC_11)).

## 02. Contracts  {#SP_NEXT_02}

**Дочірні файли набору** (поділ 2026-12-18 за `soft_split`, тричі; якорі без змін; тут лишилися структури стану й тексти, реєстрація й виклик плану, входи з-поза мода, переходи станів, оборотність і рішення):

| File | Sections | Holds | Status |
|------|----------|-------|--------|
| [lang](./next_steps.lang.sp.md) | §01_02–01_03, §02_06, §02_11, §03_01–03_02 | мова плану, значення викликів, інтерпретатор (Advance), навичка `next-steps:writing-plans`, перевірки скрипта й значень під час виконання | active |
| [hooks](./next_steps.hooks.sp.md) | §02_03–02_05, §02_07–02_10 | дозвіл плану й кроків за режимом, крок мода без запиту, квитанція кроку, повернене, зупинки, Code Mode, годинник кешу context-editor | active |
| [verify](./next_steps.verify.sp.md) | §05_01–05_05 | тести контрактів, інваріанти, живі сценарії S1–S8, крайні випадки, зонди P1–P12 першої фази плану | active |

Хуки мода: `session.start` (реєстрація), `tool.run` інструмента `plan`, `tool.check` без матчера, `turn.step`, `tool.call` без матчера, `tool.call` з матчером `{ tool: "REPL" }`, `session.append` з дверима `delivery`, `agent.spawn`, `turn.complete` і `agent.report`. Кожен хук, що може відмовити, має `.catch` (§02_08). Поки PlanRun немає, кожен хук пропускає подію без змін (§05_02).

### 02_01. RegisterPlan  {#SP_NEXT_02_01}

> Implements: [C_NEXT_03_01](./next_steps.concept.md#C_NEXT_03_01), [C_NEXT_03_06](./next_steps.concept.md#C_NEXT_03_06)

Purpose: дати агентові інструмент `plan` у кожній сесії.

У `session.start` — `$.tool.register` зі специфікацією: `name` = TOOL_NAME, `description` = TOOL_DESCRIPTION, `inputSchema` — PlanInput (§01_01) з `maxLength`, `isDeferred: false`, `runsCode: true`. `isReadOnly` і `isConcurrencySafe` не задаються: тип хоста бере для них лише `true`. Code Mode реєстрації не скасовує ([DEC_08](#SP_NEXT_DEC_08), §02_09). Відмова хоста в реєстрації лишає рядок налагодження, і мод далі пропускає всі події без змін.

TOOL_DESCRIPTION — англійською, до 1 500 символів. Він каже: що скрипт кличе інструменти сесії, кожен виклик — крок з позначкою `next-steps` без запиту до моделі, а повернене приходить з результатом останнього кроку; коли план окупається (ланцюжок між інструментами, та сама зміна в багатьох файлах, фільтр виводу, перевірка після дії) і коли ні; що мова — підмножина мови Code Mode, а подробиці — у навичці `next-steps:writing-plans` (§02_11); межі MAX_SCRIPT_CHARS, MAX_CALLS і PLAN_TOTAL_MS; що кожен крок проходить правила людини, а відмова зупиняє план; що агент, який має `REPL`, пише той самий скрипт для `REPL`.

### 02_02. PlanCall  {#SP_NEXT_02_02}

> Implements: [C_NEXT_02_02](./next_steps.concept.md#C_NEXT_02_02) (потік 1), [C_NEXT_03_01](./next_steps.concept.md#C_NEXT_03_01), [C_NEXT_03_03](./next_steps.concept.md#C_NEXT_03_03)

Purpose: прийняти скрипт і виконати його до першого виклику.

Input: PlanInput з події `tool.run`; агент — `agentId` події або `main`.

Output: результат інструмента — ACCEPTED, повернений текст (§02_07) або відмова.

| Code | Condition | Guidance |
|------|-----------|----------|
| PLAN_CODE_MODE | цей агент уже кликав `REPL` (§02_09) | скрипт — через `REPL` |
| PLAN_EMPTY | `script` відсутній, не рядок або порожній після обрізання пробілів | дати скрипт |
| PLAN_TOO_LONG | довжина більша за MAX_SCRIPT_CHARS | розбити роботу на кілька планів |
| PLAN_SYNTAX | скрипт не розбирається, зокрема глибина дерева більша за MAX_NESTING | виправити синтаксис за рядком і стовпцем; глибоку вкладеність чи довгий ланцюжок розбити на змінні |
| PLAN_UNSUPPORTED | конструкція поза мовою (§03_01) | переписати в межах мови |
| PLAN_BUSY | у цього агента вже є PlanRun | дочекатися повернення |

```
FUNCTION PlanCall(input, agent):
    IF agent ∈ codeModeAgents: RETURN refusal(PLAN_CODE_MODE)
    rule = first failed rule of CheckScript(input)        // §03_01
    IF rule: RETURN refusal(rule)
    IF runs[agent] exists: RETURN refusal(PLAN_BUSY)
    run = new PlanRun(agent, judged = (e.tool_use_id ∈ judgedPlans), startedAt = now, movedAt = now)
    outcome = Advance(run)                                // §02_06
    IF outcome = waiting: runs[agent] = run; RETURN result(ACCEPTED)
    RETURN result(ReturnText(outcome))                    // no call at all (DEC_02), an error, STOPPED before call 1
```

Виклик `plan`, який заборонив класифікатор режиму auto, до `tool.run` не доходить: PlanRun немає, модель читає текст відмови хоста. Вердикт на той самий скрипт різниться між прогонами (спайк [next_steps](./next_steps.spike.md), Q1), і навичка каже про це ([§02_11](./next_steps.lang.sp.md#SP_NEXT_02_11)).

## 03. Validation Rules  {#SP_NEXT_03}

### 03_03. Входи з-поза мода  {#SP_NEXT_03_03}

Межі довіри. Скрипт — код агента, і довіра до нього та сама, що до викликів агента: мод не додає дій, яких скрипт не обчислив, і діє лише викликами інструментів сесії (принцип 4 [C_NEXT_01_01](./next_steps.concept.md#C_NEXT_01_01)), кожен з яких проходить ланцюг дозволу хоста під іменем свого інструмента (§02_03). Рядки кроків і результати в розмову пише хост; на диск мод нічого не пише ([DEC_15](#SP_NEXT_DEC_15)). У рядки кроків не повинні потрапляти приховані значення `named-values` ([DEC_09](#SP_NEXT_DEC_09)). Дизайну посилення захисту до робочого прототипу немає (домовленість проєкту); відомі вузькі моменти — операція хоста, довша за SLICE_MS (§05_04), і інструмент, який у режимі auto дозволяє лише класифікатор (за типами хоста — звіт субагента): хост ігнорує дозвіл плагіна на нього, тож його відмова прийшла б помилкою при вердикті `allow` і скрипт міг би її перехопити. Імені такого інструмента типи не дають; тригер — його ім'я з документації хоста чи прогону: тоді воно стає в PERSON_TOOLS ([DEC_18](#SP_NEXT_DEC_18)). Шлях без переліку — вважати `ask` вердиктом кроку, на `tool_use_id` якого спрацював `tool.judge` (хост не взяв дозволу мода), — потребує зонда й іде в посилення захисту, відкладене до прототипу. Ще один вузький момент — плагін вище Check у ланцюгу `tool.check`: він може змінити вердикт уже після Check (типи хоста: «A hook above may answer anything over it»). Послаблення: `named-values` робить `ask` ядра `allow` для виклику, чий вхід він змінив, тож у режимі з діалогом такий крок іде без питання; коли `named-values` стоїть вище, його провал зупиняє план з `asked`, а не дає ShellError чи підсумок `nothrow()`. Посилення: плагін вище робить `allow` питанням чи забороною, і відмова прийшла б при записаному `allow`. Живий прогін фази 8 (`--plugin-dir`, хост 2.1.347): `next-steps` стоїть вище за `named-values` і в `tool.check`, і в `tool.call`, тож Check записує `allow`, який дав `named-values` нижче, і провал такого кроку — власна помилка інструмента ([§05_04](./next_steps.verify.sp.md#SP_NEXT_05_04)); після встановлення з маркетплейсу порядок — як ключі `enabledPlugins` людини: установлення поставило `named-values` вище (nv2i — `asked`; nv3i — повернене з прихованим значенням приховано; після виправлення TD_20261219_143834 воно доходить замаскованим у тексті відмови останнього кроку, [SP_NVAL_DEC_24](./named_values.sp.md#SP_NVAL_DEC_24)), а на цій машині `next-steps` переставлено вище, як у фазі 8 (рішення розробника; nv2j, nv3j; Result [PL_NEXT_P9](./next_steps.plan.md#PL_NEXT_P9)).

Негативний огляд кожного входу, що перетинає межу мода:

| Вхід | Відсутній | Не розбирається | Чужий автор | Не там | Кінець, строк | Без змін |
|------|-----------|-----------------|-------------|--------|---------------|----------|
| PlanInput (агент → мод) | PLAN_EMPTY | PLAN_SYNTAX, PLAN_UNSUPPORTED | власник плану — з `agentId` події; людина інструмент не кличе | виклик `plan` зі скрипта — `nested` | кінець ходу, PLAN_TOTAL_MS | — |
| Результат кроку (`tool.call`) | квитанція не дійшла до хука (плагін вище відповів сам) — результат з рядків розмови на наступному кроці (§02_04) | невідома форма — Receipt з `text` і `result: null`, `exitCode` null | результат чужого виклику проходить без змін: мод збігає лише з `current.id`; помилку, яку дав плагін нижче, що відповів на виклик сам ще до перевірки дозволу (вердикту немає), мод не відрізнить від відмови — зупинка `unjudged` | — | перерваний хід — `turn-end` | — |
| Режим агента (стан рушія; `permissionMode` субагента з `agent.spawn`) | невідомий — жодного дозволу мода | не рядок — невідомий | — | — | зміну посеред плану мод бачить, бо читає режим на кожну перевірку | — |
| Доставка (`session.append`) | — | невідома рамка не зупиняє | доставка до субагента головного плану не зупиняє | — | — | — |
| Рядок розмови з результатом кроку (§02_04) | рядка немає — `lost` | рядок з помилкою — `lost`: відмову від помилки інструмента в рядку не відрізнити | — | — | — | — |
| Вердикт класифікатора на виклик `plan` | — | — | — | — | заборона — `tool.run` не настає, PlanRun немає (§02_02) | — |
| Вердикт перевірки наперед | імені немає в переліку інструментів сесії — `refused` з NO_TOOL; збій `$.tool.check` — як `ask` | невідома форма — як `ask` | — | — | — | — |

## 04. State Transitions  {#SP_NEXT_04}

```
                 PlanCall: Advance = waiting
   (немає) ─────────────────────────────────► waiting ──── turn.step: крок мода ────► stepping
      ▲                                         ▲                                        │
      │ PlanCall: кінець, помилка,               └──── квитанція: Advance = waiting ──────┘
      │ відмова до виклику 1                                                             │
      │                                                                                  │
      └──── Finish: кінець, помилка, відмова, межа, людина, втрата, кінець ходу, збій ◄──┘
```

| From | To | Condition | Side effects |
|------|----|-----------|--------------|
| (немає) | waiting | PlanCall: перевірки пройдено, Advance дійшов до виклику, перевірка наперед не `deny` | `runs[agent]`; результат ACCEPTED |
| (немає) | (немає) | PlanCall: відмова, скрипт без викликів, помилка чи зупинка до виклику 1 | результат з відмовою або з поверненим текстом |
| waiting | stepping | `turn.step` агента плану, `stop` = null, час у межі | крок з позначкою й викликом; `calls` + 1; `id` у `stepIds` |
| waiting | (немає) | `turn.step`: `stop` не null або вичерпано PLAN_TOTAL_MS | крок іде до моделі; тексту немає |
| stepping | waiting | квитанція без відмови, Advance дійшов до наступного виклику | результат кроку без змін |
| stepping | (немає) | квитанція з відмовою: `deny` або помилка при вердикті кроку, що не `allow` (`denied`, `asked`, `unjudged`; [DEC_18](#SP_NEXT_DEC_18)) | `deny` з реченням STOPPED |
| stepping | (немає) | квитанція, після якої скрипт закінчився, кинув помилку або зупинився перед наступним викликом | `context` з поверненим текстом |
| stepping | (немає) | квитанція, коли `stop` = `person` | `context` зі STOPPED `after call N` |
| stepping | waiting, stepping або (немає) | `turn.step` без квитанції в хуку; рядок результату є й без помилки | підсумок, Advance; наступний крок одразу або кінець без тексту |
| stepping | (немає) | `turn.step` без квитанції в хуку; рядка результату немає або він з помилкою | `lost`; крок іде до моделі |
| будь-який | (немає) | `turn.complete` ходу агента, `agent.report` субагента, STALE_RUN_MS (`waiting`), збій хука | PlanRun видаляється |

## 05. Verification  {#SP_NEXT_05}

Модульні тести — `tests/*.test.ts` мода з фальшивими портами (чисті модулі: розбір, інтерпретатор, квитанція, дозвіл, крок, повернений текст, CodeModeGate), як у інших модах (CLAUDE.md, «Ports pattern»). `keep` позначає складну логіку: розбір і інтерпретатор.

Критерії перевірки — контракти, інваріанти, живі сценарії, крайні випадки й зонди першої фази плану (§05_01–05_05) — у дочірньому файлі [verify](./next_steps.verify.sp.md).

## 06. Reversibility  {#SP_NEXT_06}

### 06_01. Rollback  {#SP_NEXT_06_01}

| Aspect | Rollback approach |
|--------|-------------------|
| Мод | вимкнути або видалити плагін: інструмента `plan` немає, кроки робить модель; стану на диску мод не має |
| План, перерваний посередині | вимкнення чи перезавантаження модуля стирає PlanRun; наступний крок іде до моделі |
| Зміна context-editor (§02_10) | повернути умову оновлення: годинник знову вважає кожен крок запитом, і вердикт холодного кешу запізнюється, як до зміни |
| Навичка | файл плагіна: іде разом з ним |
| Розмова | кроки мода лишаються рядками транскрипту; `--resume` відновлює їх як звичайні рядки (перевірено для кроку з одним `tool_use`, спайк [guarded_steps](./guarded_steps.spike.md), Q2) |

## 07. Design Decisions  {#SP_NEXT_DEC}

### DEC_01 — Підмножина мови плану  {#SP_NEXT_DEC_01}

> **Status:** resolved
> **Date:** 2026-12-18

**Question:** Яку частину мови скриптів Code Mode виконує інтерпретатор мода ([C_NEXT_DEC_12](./next_steps.concept.md#C_NEXT_DEC_12))?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Ядро, `$` і `file` | Значення, умови, цикли, функції, `try`/`catch`, методи рядків і масивів, JSON, регулярні вирази; виклики `tools.<name>`; обгортки `$` (Bash) і `file` (Read). Звичний код для `REPL` здебільшого працює й тут |
| B — Ядро без обгорток | Кожна команда оболонки — `tools.Bash` з розбором тексту результату вручну |
| C — Мінімальне ядро | Значення, умови й виклики без циклів і функцій; не покриває тієї самої зміни в багатьох файлах |

**Decision:** A. Розробник обрав «Ядро + $ і file (Recommended)» (AskUserQuestion «Підмножина», 2026-12-18).
**Rationale:** Команди оболонки й читання файлів — найчастіші виклики скрипта; той самий код, що для `REPL`, без вивчення другої мови.
**Rejected because:**

- B — ручний розбір виводу в кожному скрипті;
- C — без циклів план не робить повторених змін.

### DEC_02 — Де модель читає повернене  {#SP_NEXT_DEC_02}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Куди мод кладе повернене скриптом, коли скрипт закінчився після квитанції?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — `context` результату останнього кроку | Канал хоста для доповнень хука після результату (як PostToolUse); результат інструмента лишається таким, як його дав інструмент |
| B — Переписати текст результату | Текст мода змішується з виводом інструмента; власний `result` хука для інструмента ядра хост перевіряє за схемою виводу |
| C — Окремий крок мода лише з текстом | Крок без виклику закінчує хід, і модель цього тексту не прочитає |

**Decision:** A; скрипт без жодного виклику — результат інструмента `plan`.
**Rationale:** Модель читає підсумок разом з останнім результатом (C_NEXT_03_03), а вивід інструмента лишається чистим.
**Rejected because:**

- B — змішує авторів і ламається на схемі виводу інструментів ядра;
- C — закінчує хід без моделі.

### DEC_03 — Зупинки не перехоплюються  {#SP_NEXT_DEC_03}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Чи може скрипт перехопити відмову кроку чи межу через `try`/`catch`?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Ні: зупинка йде повз `catch` і `finally` | Відмова й межа завжди повертають хід моделі |
| B — Так, як звичайна помилка | Скрипт сам вирішує, що робити після відмови |

**Decision:** A.
**Rationale:** Після відмови хост каже моделі не робити забороненого іншим шляхом. Скрипт, що перехопив відмову, зробив би це без моделі. Перехоплена межа дала б нескінченний цикл.
**Rejected because:** B — обхід відмови без моделі й межі без сили.
**Note:** яку помилку кроку мод вважає відмовою, визначає [DEC_18](#SP_NEXT_DEC_18): помилку кроку з вердиктом `ask`, `deny` чи null, навіть після «так» людини.

### DEC_04 — Один виклик на крок  {#SP_NEXT_DEC_04}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Чи віддавати виклики `Promise.all` одним кроком?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Один виклик на крок, у порядку створення | Перевірений шлях хоста (спайк guarded_steps); виклики йдуть послідовно |
| B — Кілька викликів в одному кроці | Виклики могли б іти паралельно; що хост приймає кілька шматків `tool` у кроці хука, не перевірено |

**Decision:** A.
**Rationale:** Запитів обидва варіанти однаково не роблять, а B спирається на неперевірену поведінку хоста.
**Rejected because:** B — неперевірено.
**Resolution trigger:** зонд, що покаже: хост приймає й виконує кілька шматків `tool` одного кроку хука. Тоді B для `Promise.all` — рішення агента в плані.

### DEC_05 — Виклики без `await`  {#SP_NEXT_DEC_05}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Що робити з викликом, якого скрипт не чекав?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Виклик починається під час обчислення, кроки йдуть у порядку створення, кінець скрипта чекає всіх | Як у JavaScript: той самий код працює в `REPL` |
| B — Виклик виконується лише під час `await` | `tools.Write(…)` без `await` мовчки не виконався б, на відміну від `REPL` |
| C — Відмова плану з таким викликом | Статично не визначити (`const p = tools.X(); await p`) |

**Decision:** A. Помилка скрипта не чекає: виклики, ще не віддані кроком, не виконуються й названі в DROPPED (принцип 3 C_NEXT; рецензія SP_NEXT, раунд 1).
**Rationale:** Одна мова в обох режимах (C_NEXT_DEC_12); помилка повертає хід моделі без зайвих кроків.
**Rejected because:** B — розбіжність з `REPL`; C — нерозв'язно до виконання.

### DEC_06 — Дозвіл за режимом  {#SP_NEXT_DEC_06}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Коли мод дозволяє план і кроки сам? Спайк next_steps каже: кроки — дозвіл мода в перевірці дозволу. Принцип 5 концепту каже: у режимах, де питають людину, людина бачить діалог кожного кроку.

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — План: класифікатор у режимі auto, дозвіл мода в інших режимах. Кроки: дозвіл мода лише в режимі auto і лише для плану, який судив класифікатор (`judged`). Режим субагента — його `permissionMode`. Невідомий режим: жодного дозволу | Режим auto працює, як у Code Mode; в інших режимах людина бачить діалог кожного кроку, як для виклику моделі |
| B — Дозвіл мода на кроки в кожному режимі | У режимі `default` кроки пройшли б без діалогу людини |

**Decision:** A. Дозвіл мода на крок — лише на голий `ask` режиму ([DEC_18](#SP_NEXT_DEC_18)).
**Rationale:** У режимі auto кроку без запиту класифікатор не судить, тому дозвіл мода потрібен. В інших режимах він прибрав би діалог людини. За невідомого режиму мод іде в безпечний бік: у режимі auto крок, що пише, тоді відмовляє (fail closed), і план зупиняється. План, прийнятий в іншому режимі, класифікатор не судив, тож після перемикання сесії в auto його кроки дістають вердикт ядра (рецензія SP_NEXT, раунд 1).
**Rejected because:** B — обхід діалогу людини, який концепт відкидає.

### DEC_07 — Перевірка наперед  {#SP_NEXT_DEC_07}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Коли перевіряти дозвіл наступного виклику й куди йде пояснення відмови?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — `$.tool.check` наступного виклику ще в квитанції попереднього; `deny` зупиняє план, пояснення — у `context` цієї квитанції | Немає рядка кроку, приреченого на відмову; пояснення їде з останнім результатом |
| B — Без перевірки: крок іде, хост відмовляє | Зайвий рядок кроку з відмовою |

**Decision:** A (C_NEXT_03_04 «Перевірка наперед»). Збій перевірки чи невідома відповідь — `ask`: крок іде, а хост вирішує під час виклику.
**Rationale:** Модель отримує причину разом з останньою квитанцією плану.
**Rejected because:** B — зайвий крок.
**Resolution trigger:** зонд P3 покаже, що `$.tool.check` з хуків мода не працює або що його вердикт розходиться з вердиктом кроку так, що дає хибну відмову. Тоді B.
**Trigger check (фаза 1 PL_NEXT, 2026-12-18):** не спрацював у режимах acceptEdits і auto — запит з `tool.run` і `tool.call` мода відповідає за 1–12 мс, а його вердикт збігся з вердиктом ядра на крок на всіх входах (acceptEdits: `allow`, `ask`, `deny`, головний хід і субагент, зонд P3; auto: голий `ask`, `ask` правила людини, `allow`, головний хід, зонд P12). Режим `default` і субагент у режимі auto не перевірено: для них тригер лишається відкритим.

### DEC_08 — Впізнання Code Mode  {#SP_NEXT_DEC_08}

> **Status:** resolved
> **Date:** 2026-12-18

**Question:** Як мод співіснує з Code Mode (C_NEXT_03_06)? Перелік інструментів хоста `REPL` не показує. Змінна середовища й термінал хибно вказують на Code Mode, коли людина не дала згоди, модель його не підтримує або managed-налаштування його вимкнули.

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — `plan` у кожній сесії; опис і навичка відсилають до `REPL`; агентові, що вже кликав `REPL`, — PLAN_CODE_MODE | Хибних збігів немає; у сесії з Code Mode модель бачить обидва інструменти |
| B — Ворота: змінна CLAUDE_CODE_EXPERIMENTAL_CODE_MODE і поверхня `terminal` (і список моделей) | У сесіях з хибним збігом агент не має ні `plan`, ні `REPL` |
| C — Перелік інструментів | Неможливо: хост лишає інструменти режиму поза відповіддю `tool.list` |

**Decision:** A. Розробник обрав «plan завжди, опис → REPL (Recommended)» (AskUserQuestion «Code Mode», 2026-12-18, рецензія SP_NEXT, раунд 1). Рішення уточнює «мовчить» з C_NEXT_DEC_03.
**Rationale:** Мод дає можливість, агент вирішує; сесії без жодного з двох інструментів немає.
**Rejected because:**

- B — хибні збіги, яких мод не бачить;
- C — неможливо.

**Consequence:** хуки мода зареєстровані в кожній сесії. Хук, що може збігтися з інструментом, вимикає для нього очікування Code Mode зупиненого результату (пункт 192 навички `claude-code`); що це дає скриптам `REPL`, встановлює зонд P10 — у фазі 1 плану unobserved: Code Mode вимкнено в налаштуваннях людини на машині розробника ([§02_09](./next_steps.hooks.sp.md#SP_NEXT_02_09)).

### DEC_09 — Приховані значення в плані  {#SP_NEXT_DEC_09}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** `named-values` розгортає посилання у вході виклику `plan`, і значення потрапляє в код скрипта, а звідти — у входи кроків, які видно в розмові. Що робити з прихованими значеннями (C_NEXT_04_01)?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Навичка вчить подвоєної позначки: у скрипт іде посилання, а `named-values` розгортає його у виклику кроку; мод нічого не маскує | Нічого нового в моді; посилання, а не значення, лишається в рядку кроку |
| B — Мод маскує приховані значення в рядках кроків | Мод залежить від набору маскування `named-values` |
| C — Відмова плану з посиланнями | Агент втрачає іменовані значення в планах |

**Decision:** A. Посилення захисту — після робочого прототипу (домовленість проєкту).
**Rationale:** Мінімальність: механізм `named-values` уже працює на виклику кроку.
**Rejected because:** B — зв'язок модів до прототипу; C — забирає можливість.
**Resolution trigger:** прихований вміст у рядку кроку чи в поверненому тексті під час живого прогону. Тоді B — рішення розробника.
**Trigger check (фаза 8 PL_NEXT, 2026-12-19):** не спрацював — у рядку кроку лишилось посилання, результат і повернене текст несуть маску `named-values` (прогін nv1; `named-values` стояв нижче за мод).

### DEC_10 — Повідомлення людини посеред плану  {#SP_NEXT_DEC_10}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Які доставки посеред ходу зупиняють план?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Повідомлення людини й іншої сесії зупиняють; сповіщення задач і звіти субагентів — ні | Людина не чекає кінця плану; фонові події план не ламають |
| B — Ніщо не зупиняє | Повідомлення людини чекає до PLAN_TOTAL_MS |
| C — Будь-яка доставка зупиняє | Сповіщення фонової задачі ламає план без потреби |

**Decision:** A (C_NEXT_03_08).
**Rationale:** Хтось звернувся до агента — продовження плану стає невизначеним (принцип 3).
**Rejected because:** B — людина чекає до десяти хвилин; C — зайві зупинки.
**Resolution trigger:** зонд P4 покаже, що хост не доставляє повідомлення без запиту. Тоді повідомлення чекає кінця плану, і навичка каже про це.
**Trigger check (фаза 1 PL_NEXT, 2026-12-18):** не спрацював — хост доставляє `queued_command` людини між квитанцією кроку й наступним кроком, у stream-json і в терміналі (зонд P4, [§02_08](./next_steps.hooks.sp.md#SP_NEXT_02_08)).
**Live check (фаза 8 PL_NEXT, 2026-12-19):** план зупинено після кроку, модель відповіла людині, але сказала, що план іде далі — зупинка не дає моделі тексту (прогін t2a); примітка про зупинку — Backlog PL_NEXT.

### DEC_11 — Числа меж  {#SP_NEXT_DEC_11}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Які межі тримає мод (C_NEXT_03_03: числа визначає специфікація)?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Константи §01_07 | Обмежений вплив на контекст і на чуйність хоста |
| B — Лише час Code Mode | Цикл кроків без межі заповнює контекст |

**Decision:** A.
**Rationale:**

- MAX_CALLS 50 — кожен крок додає рядки до розмови;
- PLAN_TOTAL_MS — число як очікування коду в Code Mode; на відміну від Code Mode, мод рахує й час діалогів дозволу;
- SLICE_OPS і SLICE_MS — інтерпретатор працює в процесі хоста, і довгий код між викликами гальмував би інтерфейс;
- MAX_SCRIPT_CHARS 20 000 — план є коротким кодом;
- MAX_RETURN_CHARS 20 000 — менше за межу `context` хоста (100 000);
- MAX_NESTING 200 — скрипт до MAX_SCRIPT_CHARS символів може вкласти дужки, префіксні оператори чи ланки ланцюжка на ≈ 10 000 рівнів, а рекурсивний розбір і рекурсивний обхід дерева інтерпретатором вичерпали б стек хоста раніше; реальні плани вкладають кілька рівнів, а ланцюжок методів до сотні ланок (додано фазою 2 PL_NEXT).

**Rejected because:** B — контекст без межі.

### DEC_12 — Ознака кроку без запиту для годинника кешу  {#SP_NEXT_DEC_12}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** За якою ознакою годинник кешу context-editor пропускає крок без запиту (C_NEXT_04_01)?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — `stopReason` не null і `usage` null у результаті кроку | Дані, які хук уже читає; правило для будь-якого плагіна, що відповідає на крок |
| B — Префікс `msg_hook_` рядка | Префікс видно в транскрипті, а не в результаті кроку |
| C — Сигнал від `next-steps` | Зв'язок двох модів |

**Decision:** A.
**Rationale:** Хост ставить `stopReason` null, коли відповіді не було, а `usage` null — коли відповідь без обліку. Справжня відповідь API має облік.
**Rejected because:** B — немає в даних хука; C — зайвий зв'язок.

### DEC_13 — Сторінка «Сесія»  {#SP_NEXT_DEC_13}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Чи позначати дії кроків мода автором на сторінці «Сесія» (C_NEXT_04_01)?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Без змін `visual`: автора несе поле опису там, де інструмент його має | Нотатка дії сторінки бере опис виклику, тож для Bash автор видно |
| B — `visual` позначає дії кроків мода | Новий механізм у `visual` для мітки, яку вже несе опис |

**Decision:** A.
**Rationale:** Мінімальність.
**Rejected because:** B — зміна іншого мода без запиту.
**Resolution trigger:** розробник попросить автора на сторінці для інструментів без поля опису.

### DEC_14 — Підсумок `tools.<name>`  {#SP_NEXT_DEC_14}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Що дає скриптові `await tools.<name>(input)`? Форма підсумку в Code Mode не встановлена (спайк next_steps, Q3).

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Receipt {text, isError, result} | Текст, який читає модель, структура, коли вона є, і ознака помилки для рішення скрипта (для кроку з вердиктом `allow`; помилка кроку з іншим вердиктом — зупинка, [DEC_18](#SP_NEXT_DEC_18)) |
| B — Лише структурований результат | Не кожен інструмент його має |
| C — Лише текст | Немає ознаки помилки |

**Decision:** A.
**Rationale:** Повна квитанція (C_NEXT_02_01) без втрат.
**Rejected because:** B — не всюди; C — без ознаки помилки.
**Resolution trigger:** форма підсумку Code Mode стане відомою (документація чи зонд). Тоді Receipt вирівнюється з нею (одна мова, C_NEXT_DEC_12).

### DEC_15 — Стан лише в пам'яті модуля  {#SP_NEXT_DEC_15}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** Чи зберігати PlanRun на диску, щоб план пережив перезавантаження модуля?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Лише пам'ять модуля | Перезавантаження стирає план, і хід бере модель |
| B — Файл стану на план | Призупинене виконання інтерпретатора треба серіалізувати й відновлювати; споживача, крім рідкого перезавантаження, немає |

**Decision:** A.
**Rationale:** Скрипт живе в межах ходу (C_NEXT_01_02); перезавантаження посеред плану — рідкість, і модель продовжує сама.
**Rejected because:** B — складність без споживача.

### DEC_16 — Поле опису лише для закритого переліку  {#SP_NEXT_DEC_16}

> **Status:** resolved (agent)
> **Date:** 2026-12-18

**Question:** В які входи мод ставить позначку автора (C_NEXT_DEC_08 A: «опис виклику з назвою мода, де інструмент має таке поле»)?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Лише інструменти DESC_TOOLS, чиє поле `description` — підпис виклику | Вміст інших інструментів лишається таким, яким його обчислив скрипт |
| B — Кожен інструмент зі строковою властивістю `description` у схемі | `TaskCreate` і багато інструментів MCP тримають у `description` вміст (текст задачі, тіло запису): позначка мода потрапила б у збережені дані |
| C — Ніде | Людина й сторінка «Сесія» не бачать автора навіть для Bash (DEC_13) |

**Decision:** A (рецензія SP_NEXT, раунд 1).
**Rationale:** Принцип 1 C_NEXT — кожне значення входу обчислює скрипт; мод додає лише підпис виклику, і лише там, де поле є підписом.
**Rejected because:** B — псує дані; C — забирає автора в людини.
**Resolution trigger:** зонд P9 покаже інші імена чи поля інструментів DESC_TOOLS — перелік змінюється в плані.
**Trigger check (фаза 1 PL_NEXT, 2026-12-18):** не спрацював — на CLI 2.1.347 інструмент субагента зветься `Agent` (`Task` у переліку немає), `PowerShell` на Linux немає; `description` кроку Bash хост показує підписом діалогу дозволу (зонд P9).

### DEC_17 — Значення виклику async-функції  {#SP_NEXT_DEC_17}

> **Status:** resolved
> **Date:** 2026-12-18

**Question:** Що дає виклик `async function` чи async-стрілки мови плану? Мова їх має (§01_02), а §01_03 визначала лише значення викликів інструментів, тож `Promise.all(files.map(async f => …))` клав би результати функцій у масив «як є» (прогалину знайшла фаза плану PL_NEXT).

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Семантика JavaScript: виклик виконує функцію до першого очікування й дає TaskValue; повернене незавершене значення переймається; `await` і `Promise.all` (теж TaskValue) її приймають; кінець скрипта чекає початі функції; помилка функції, якої скрипт не чекав, — рядок UNAWAITED_TASK | Скрипти `REPL` з async-стрілками переносяться без змін (одна мова, C_NEXT_DEC_12); інтерпретатору потрібні задачі й черга готових задач (§02_06) |
| B — `async` поза мовою, `await` лише на верхньому рівні | Простіший інтерпретатор з одною задачею; скрипти `REPL` з async-стрілками дають PLAN_UNSUPPORTED, ланцюжок на кожен файл пишеться циклом |
| C — Виклик async-функції чекає її кінця й дає повернене | Простіше за A, але `Promise.all(xs.map(async …))` іде послідовно й мовчки відрізняється від `REPL` порядком кроків |

**Decision:** A. Розробник обрав «Семантика JS (Recommended)» (AskUserQuestion «async», 2026-12-18).
**Rationale:** Мова плану — підмножина мови Code Mode (C_NEXT_DEC_12, DEC_01): той самий скрипт має однаково працювати в `plan` і в `REPL`. Черга кроків не змінюється: виклики віддаються по одному в порядку створення (DEC_04), задачі лише визначають, коли скрипт їх створює. Порядок задач — власне детерміноване правило мода ([lang §02_06](./next_steps.lang.sp.md#SP_NEXT_02_06)): мод не витрачає додаткових кроків задач на `Promise.all` і переймання, тож порядок викликів різних задач між двома квитанціями може відрізнятися від JavaScript, а потрібний порядок скрипт задає через `await`; точне відтворення кроків задач JavaScript коштувало б інтерпретатору більше, ніж дає (рецензія плану PL_NEXT, раунди 2–3).
**Rejected because:** B — ламає перенесення скриптів між `plan` і `REPL`; C — тиха розбіжність з `REPL`.

### DEC_18 — Відмова кроку після власного дозволу мода  {#SP_NEXT_DEC_18}

> **Status:** resolved
> **Date:** 2026-12-18

**Question:** Як квитанція впізнає відмову кроку, якщо Check підняв його вердикт до `allow`, а хост лишив власний (правило `ask` людини, інструмент, що потребує людини)? Відмову хост віддає помилкою (зонд P7). Квитанція, що судить за піднятим вердиктом, назвала б її помилкою інструмента, і скрипт перехопив би її через `catch` чи `nothrow()` — діяв би проти волі людини, всупереч DEC_03 (рецензія фази 1 PL_NEXT, раунд 1).

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Чесний вердикт і зупинка: Check піднімає до `allow` лише голий `ask` режиму (без `rule`, `setting`, `hook`, `plugin`, `ceiling`, інструмент не з PERSON_TOOLS), інакше лишає вердикт ядра; помилка кроку з вердиктом `ask`, `deny` чи null — зупинка, навіть після «так» людини, з власною причиною | Записаний вердикт — той, що застосує хост (крім зміни плагіном вище в `tool.check`, §03_03); `nothrow()` і `catch` охоплюють лише кроки без питання; у режимі `default` провал схваленої команди повертає хід моделі |
| B — Той самий Check, але при `ask` помилка Bash з текстом `Exit code <n>` — помилка інструмента, будь-яка інша — зупинка | `nothrow()` працює і в режимах з діалогом; правило спирається на форму тексту хоста (невідомий текст — зупинка); потрібен прогін «так» з провалом і «ні» в терміналі |
| C — Квитанція судить за вердиктом ядра: помилка при вердикті ядра, що не `allow`, — зупинка | Найпростіше; у режимі auto ядро питає майже про кожен Bash, тож `nothrow()` і `catch` там майже не діють |

**Decision:** A. Розробник обрав «Чесний вердикт + стоп (Recommended)» (AskUserQuestion «Відмова», 2026-12-18).
**Rationale:** Квитанція судить за вердиктом, який хост справді застосує, а не за власним побажанням мода. Невизначеність — відмова чи провал після «так» — повертає хід моделі (принцип 3 C_NEXT), і скрипт не діє проти відповіді людини. Зонд P12 (режим auto, `claude -p`): вердикт ядра на правило `ask` людини несе `rule`, голий `ask` режиму — лише `decision` і `reason`; піднятий голий `ask` виконується, а його вихід 1 приходить звичайною помилкою інструмента.
**Rejected because:** B — залежність від тексту хоста; C — забирає `nothrow()` і `catch` у головного шляху (режим auto).
**Resolution trigger:** серія S8 чи живі прогони покажуть, що зупинки після схваленого провалу в режимах з діалогом часті. Тоді B — рішення розробника.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-18 | Initial version: інструмент `plan`, мова плану (рішення розробника «Ядро + $ і file»), крок мода, квитанція й повернене, дозвіл за режимом, зупинки, Code Mode, зміна годинника кешу context-editor, навичка; DEC_01–DEC_15; зонди P1–P9 першої фази плану |
| 2026-12-18 | Поділ за `soft_split` (9 558 слів): §01_02–01_03, §02_06, §02_11, §03_01–03_02 — у [lang](./next_steps.lang.sp.md), якорі без змін |
| 2026-12-18 | Status → active: ворота Spec → Plan пройдено (самоперевірка), слово розробника «Ок. Продовжуй» |
| 2026-12-18 | Рецензія, раунд 1 (FAIL: 3 `must`, 13 `should`, 15 `prefer`): межа черги (§01_04, §02_06); StopReason — структура з місцем, STOPPED_BARE, `logsDropped`; поле опису — лише DESC_TOOLS (DEC_16); квитанція з рядків розмови (§02_04); `judged` і режим субагента (§02_03, DEC_06); Code Mode — `plan` у кожній сесії, хук `REPL` з матчером (DEC_08 — розробник); NO_TOOL, DROPPED, THREW_VALUE; заборона плану класифікатором; Depends on SP_NVAL і SP_CTX, STOP_FRAMES; зонди P3, P6, P9 змінено, P10–P11 нові; розробник лишив критичність peripheral |
| 2026-12-18 | Поділ за `soft_split` (рецензія, раунд 1: 9 462 слова): §05_01–05_05 — у [verify](./next_steps.verify.sp.md), якорі без змін |
| 2026-12-18 | Рецензія, раунд 2 (0 `must`, 7 `should`, 5 `prefer`; застосовано): рядки розмови субагента з `agentId` (§02_04); `place` null для зупинки на кроці ходу; `judged` лише за вердиктом `ask` у режимі auto (дозвіл правилом — без класифікатора); позначка Code Mode — для агента, що кликав `REPL` (`codeModeAgents`); REFUSED_CHECK окремо від NO_TOOL; поле опису в StepCall — для DESC_TOOLS |
| 2026-12-18 | Прогалина, знайдена фазою плану PL_NEXT: значення виклику async-функції — TaskValue, задачі інтерпретатора, UNAWAITED_TASK (§01_04, §01_06, §02_07; [lang](./next_steps.lang.sp.md) §01_03, §02_06, §03_01), рядок журналу (§02_07); DEC_17 — розробник |
| 2026-12-18 | Рецензія плану PL_NEXT, раунд 1: DEC_17 — повернене незавершене значення й `Promise.all` як TaskValue (деталі — у [lang](./next_steps.lang.sp.md)); `undefined` у рядку журналу (§02_07) |
| 2026-12-18 | Рецензія плану PL_NEXT, раунд 2: `awaited` і `unawaited` за очікуваним значенням (§01_04, §01_05); UNAWAITED_TASK з рядком виразу, WAIT_CYCLE (§01_06); `[async value]` (§02_07); правило порядку задач у DEC_17 |
| 2026-12-18 | Рецензія плану PL_NEXT, раунд 3: рядок UNAWAITED_TASK для функції, яку викликав вбудований метод (§01_06); правило порядку в DEC_17 без твердження про збіг з JavaScript |
| 2026-12-18 | Поділ за `soft_split` (фаза 1 PL_NEXT, [PL_NEXT_DEC_05](./next_steps.plan.md#PL_NEXT_DEC_05)): §02_03–02_05 і §02_07–02_10 — у [hooks](./next_steps.hooks.sp.md), якорі без змін |
| 2026-12-18 | Фаза 1 PL_NEXT, зонди P1–P11: StepCall `verdict` (§01_05); переходи квитанції з відмовою (§04); тригери DEC_07, DEC_10, DEC_16 перевірено — не спрацювали; DEC_08 — P10 unobserved (Code Mode вимкнено в налаштуваннях людини); факти — у [hooks](./next_steps.hooks.sp.md) і [lang](./next_steps.lang.sp.md) |
| 2026-12-18 | Рецензія фази 1 PL_NEXT, раунд 1: DEC_18 — розробник (Check піднімає лише голий `ask`; помилка кроку з вердиктом `ask`, `deny` чи null — зупинка `asked`, `denied` чи `unjudged`); StopReason `asked`, `unjudged` (§01_04, §01_06); PERSON_TOOLS (§01_07); `verdict` (§01_05); §03_03 — помилка плагіна нижче без вердикту, інструмент лише для класифікатора; §04; примітка DEC_03, DEC_06, DEC_14; DEC_07 — режими перевірки (P3, P12) |
| 2026-12-18 | Рецензія фази 1 PL_NEXT, раунд 2: `verdict` і DEC_18 — крім зміни плагіном вище в `tool.check`; §03_03 — плагін вище в обидва боки, шлях закриття інструмента лише для класифікатора; текст `asked` без «питання»; Contents — DEC_18; зведення — дозвіл мода лише на голий `ask`; P1–P12 у таблиці дочірніх файлів |
| 2026-12-19 | Фаза 2 PL_NEXT (розбір): MAX_NESTING (§01_07, DEC_11) — межа вкладеності, яку приймає розбір; відмова за нею — PLAN_SYNTAX (lang §03_01) |
| 2026-12-19 | Рецензія фази 2 PL_NEXT, раунд 1: MAX_NESTING — глибина синтаксичного дерева, ланки ланцюжків зліва теж (§01_07, DEC_11); підказка PLAN_SYNTAX про глибину (§02_02) |
| 2026-12-19 | Фаза 3 PL_NEXT: `awaited` — значення, повернене async-функцією чи верхнім рівнем (§01_05) |
| 2026-12-19 | Рецензія фази 3 PL_NEXT, раунд 1: значення скрипта без `return` (§01_01); MAX_STRING_CHARS — у кодових точках (§01_07) |
| 2026-12-19 | Фаза 4 PL_NEXT: друга форма CUT (§01_06) |
| 2026-12-19 | Фаза 5 PL_NEXT: відповідь PLAN_FAILED на збій хука `tool.run` (§01_06); кінець ходу субагента і STALE_RUN_MS лише для `waiting` (§01_07, §04) |
| 2026-12-19 | Фаза 8 PL_NEXT (прогін s2a1): REFUSED_CHECK — причина перевірки без крапок у кінці (§01_06); прогони nv1, nv2a: порядок `next-steps` вище за `named-values`, Check записує `allow` плагіна нижче (§03_03); перевірки тригера DEC_09 і DEC_10 (прогони nv1, t2a) |
| 2026-12-19 | Рецензія фази 8, раунд 1 (DOC-01): огляд — «ні» людини перериває хід; §03_03 посилається на Verify фази 9 |
| 2026-12-19 | Фаза 9 PL_NEXT: §03_03 — порядок хуків після встановлення (ключі `enabledPlugins`; nv2i, nv2j, nv3i, nv3j) |
| 2026-12-19 | Рецензія фази 9, раунд 1 (DOC-01): Plan — completed |
| 2026-12-20 | Виправлення TD_20261219_143834 (задача task_20261220_085852_named-values-context-mask): §03_03 «Межі довіри» — повернене з прихованим значенням при `named-values` вище доходить замаскованим у тексті відмови ([SP_NVAL_DEC_24](./named_values.sp.md#SP_NVAL_DEC_24)) |
