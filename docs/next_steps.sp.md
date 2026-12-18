# Кроки плану агента без запиту до моделі — Specification  {#SP_NEXT}

> **Code:** SP_NEXT
> **Status:** active
> **Created:** 2026-12-18
> **Updated:** 2026-12-18
>
> **Concept:** [C_NEXT](./next_steps.concept.md)
> **Depends on:** [SP_HELP](./context_helper.sp.md) — годинник кешу context-editor ([SP_HELP_02_09](./context_helper.batches.sp.md#SP_HELP_02_09)), правило оновлення якого змінює §02_10; [SP_NVAL](./named_values.sp.md) — розгортання посилань у виклику кроку й власний вердикт хоста над дозволом плагіна ([SP_NVAL_02_06](./named_values.hooks.sp.md#SP_NVAL_02_06)), на які спираються §02_03 і DEC_09; [SP_CTX](./context_editor.sp.md) — рамки доставок посеред ходу ([SP_CTX_01_12](./context_editor.constants.sp.md#SP_CTX_01_12), `DELIVERY_FRAMES`), тексти яких повторює §01_07, бо модуль плагіна не імпортує модуля іншого плагіна
> **Used by:** —
> **Plan:** [PL_NEXT](./next_steps.plan.md) (draft)
> **Spike:** [guarded_steps.spike.md](./guarded_steps.spike.md), [next_steps.spike.md](./next_steps.spike.md)
> **Children:** [lang](./next_steps.lang.sp.md) — мова плану, інтерпретатор і навичка; [verify](./next_steps.verify.sp.md) — критерії перевірки й зонди; таблиця «Дочірні файли набору» в [§02](#SP_NEXT_02)
>
> Мод `next-steps` реєструє інструмент `plan`. Агент передає ним скрипт підмножини мови Code Mode, мод виконує його власним інтерпретатором, і кожен виклик інструмента зі скрипта стає кроком ходу, на який мод відповідає сам: без запиту до API і з позначкою автора. Повернене скриптом модель читає в контексті результату останнього кроку. Відмова, межа чи повідомлення людини зупиняє скрипт і повертає хід моделі. Дозвіл залежить від режиму зі стану рушія: у режимі auto класифікатор судить план, а кроки дозволяє мод; в інших режимах кроки судить ядро, як виклики моделі. Агента, що має `REPL` Code Mode, опис інструмента відсилає до `REPL`, а агентові, що вже кликав `REPL`, інструмент відмовляє. Читати тому, хто пише план чи код мода, змінює годинник кешу context-editor або перевіряє мод наживо.

## Contents

- [01. Data Structures](#SP_NEXT_01) — вхід плану, стан виконання, виклик кроку, тексти мода, константи; мова плану й значення викликів — у [lang](./next_steps.lang.sp.md)
- [02. Contracts](#SP_NEXT_02) — таблиця дочірніх файлів, реєстрація, виклик плану, дозвіл, крок мода, квитанція кроку, повернене, зупинки, Code Mode, годинник кешу context-editor; інтерпретатор і навичка — у [lang](./next_steps.lang.sp.md)
- [03. Validation Rules](#SP_NEXT_03) — входи, що приходять з-поза мода; перевірки скрипта й значень під час виконання — у [lang](./next_steps.lang.sp.md)
- [04. State Transitions](#SP_NEXT_04) — життя виконання плану від прийняття до кінця
- [05. Verification](#SP_NEXT_05) — покажчик: критерії перевірки й зонди першої фази плану — у [verify](./next_steps.verify.sp.md)
- [06. Reversibility](#SP_NEXT_06) — вимкнення мода, план, перерваний посередині, і відкат зміни context-editor
- [07. Design Decisions](#SP_NEXT_DEC) — DEC_01–DEC_17: мова, повернене, зупинки, один виклик на крок, виклики без `await`, дозвіл за режимом, перевірка наперед, Code Mode, приховані значення, повідомлення людини, межі, годинник, сторінка «Сесія», підсумок виклику, стан у пам'яті, поле опису, async-функції

## 01. Data Structures  {#SP_NEXT_01}

Позначення типів: `string`, `int` (ціле ≥ 0, якщо не сказано інше), `bool`, `list<T>`, `set<T>`, `map<K, V>`, `T | null`, `enum(…)`, `JsonValue` (будь-яке значення JSON). Значення мови плану ([§01_02](./next_steps.lang.sp.md#SP_NEXT_01_02)) живуть лише в інтерпретаторі мода й назовні виходять як JSON-вхід виклику (§01_05) або як текст поверненого (§02_07). Мова плану й значення викликів (§01_02–01_03) — у дочірньому файлі [lang](./next_steps.lang.sp.md) (таблиця набору — у [§02](#SP_NEXT_02)).

### 01_01. PlanInput  {#SP_NEXT_01_01}

Вхід інструмента `plan`.

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `script` | string | yes | — | від 1 до MAX_SCRIPT_CHARS кодових точок; програма мови плану (§01_02) | Текст скрипта — тіло асинхронної функції: `await` дозволено на верхньому рівні, `return` верхнього рівня закінчує скрипт його значенням; без `return` скрипт повертає значення останньої інструкції-виразу верхнього рівня, як у Code Mode |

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
| `kind` | enum(`denied`, `refused`, `limit-calls`, `limit-slice`, `limit-total`, `person`, `nested`, `lost`, `turn-end`, `failure`) | yes | — | — | Що зупинило план |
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
| `awaited` | bool | yes | false | — | Скрипт чекав цей виклик: `await`, список `Promise.all` чи повернене функцією значення ([§02_06](./next_steps.lang.sp.md#SP_NEXT_02_06)) |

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
| CUT | `[… {m} more characters cut]` |
| NO_TOOL | `no tool named {tool} in this session` |
| REFUSED_CHECK | `the permission check refuses it: {reason}` — `reason` перевірки, а без нього — `no reason given` |

`where`: `at call {n} ({tool})` (виклик відбувся й не вдався), `before call {n} ({tool})` (виклик не відбувся), `after call {n} ({tool})` (виклик відбувся, далі план не пішов). Межа зрізу після хоча б одного виклику має місце `after` останнього виклику з підсумком, а до першого — місця не має (STOPPED_BARE). Причини `reason`: `denied` — `the call was denied`; `refused` — `{reason}`, тобто NO_TOOL або REFUSED_CHECK; `limit-calls` — `it reached {MAX_CALLS} calls`; `limit-slice` — `its code between two calls ran over {SLICE_MS} ms or {SLICE_OPS} operations`; `limit-total` — `it ran over {PLAN_TOTAL_MS ÷ 60 000} minutes`; `person` — `the person sent a message`; `nested` — `a plan cannot call the plan tool`.

Відмови інструмента `plan` (результат з `isError: true`):

| Код | Текст |
|-----|-------|
| PLAN_EMPTY | `next-steps: the plan has no script.` |
| PLAN_TOO_LONG | `next-steps: the script has {n} characters; the limit is {MAX_SCRIPT_CHARS}.` |
| PLAN_SYNTAX | `next-steps: syntax error at line {line}, column {col}: {message}.` |
| PLAN_UNSUPPORTED | `next-steps: line {line}: {construct} is not in the plan language (see the skill next-steps:writing-plans).` |
| PLAN_BUSY | `next-steps: a plan of yours is already running; its result comes with its last call.` |
| PLAN_CODE_MODE | `next-steps: you have Code Mode (you called the REPL tool); run the script with the REPL tool instead.` |

### 01_07. Константи  {#SP_NEXT_01_07}

| Константа | Значення | Що тримає |
|-----------|----------|-----------|
| TOOL_NAME | `plan` | ім'я інструмента; повне ім'я — `mcp__next-steps__plan` |
| MAX_SCRIPT_CHARS | 20 000 | довжину скрипта в кодових точках |
| MAX_CALLS | 50 | кількість кроків одного плану |
| SLICE_OPS | 1 000 000 | операції інтерпретатора між двома викликами, до першого й після останнього; одна операція — один обчислений вузол синтаксичного дерева скрипта |
| SLICE_MS | 1 000 | мс роботи коду між двома викликами |
| PLAN_TOTAL_MS | 600 000 | мс від прийняття плану до останньої квитанції; число — як очікування коду в Code Mode, але мод рахує й час діалогів дозволу, а Code Mode — ні |
| STALE_RUN_MS | 660 000 | PlanRun без руху довше за цей час видаляється (§02_08) |
| MAX_DEPTH | 200 | глибину вкладених викликів функцій скрипта |
| MAX_STRING_CHARS | 8 388 608 | довжину рядка, який створює скрипт |
| MAX_ITEMS | 1 000 000 | кількість елементів масиву, `Map` чи `Set` |
| MAX_RETURN_CHARS | 20 000 | довжину поверненого тексту (§02_07) |
| MAX_LOG_LINES | 200 | рядки журналу в поверненому тексті |
| PREVIEW_CHARS | 200 | `n` у `preview` за замовчуванням |
| BASH_MAX_TIMEOUT_MS | 600 000 | найбільше значення `timeout` виклику Bash |
| DESC_TOOLS | `Bash`, `PowerShell`, `Agent` | інструменти, чиє поле `description` — підпис виклику, а не вміст (§02_04, [DEC_16](#SP_NEXT_DEC_16)) |
| STOP_FRAMES | `The user sent a new message while you were working:`; `Another Claude session sent a message while you were working:` | перший непорожній рядок доставки після відкривного тегу `<system-reminder…>`, з яким доставка зупиняє план (§02_08); тексти — з `DELIVERY_FRAMES` context-editor ([SP_CTX_01_12](./context_editor.constants.sp.md#SP_CTX_01_12)) |

Числа обрав агент ([DEC_11](#SP_NEXT_DEC_11)).

## 02. Contracts  {#SP_NEXT_02}

**Дочірні файли набору** (поділ 2026-12-18 за `soft_split`, двічі; якорі без змін; тут лишилися структури стану й тексти, решта контрактів, входи з-поза мода, переходи станів, перевірка, оборотність і рішення):

| File | Sections | Holds | Status |
|------|----------|-------|--------|
| [lang](./next_steps.lang.sp.md) | §01_02–01_03, §02_06, §02_11, §03_01–03_02 | мова плану, значення викликів, інтерпретатор (Advance), навичка `next-steps:writing-plans`, перевірки скрипта й значень під час виконання | active |
| [verify](./next_steps.verify.sp.md) | §05_01–05_05 | тести контрактів, інваріанти, живі сценарії S1–S8, крайні випадки, зонди P1–P11 першої фази плану | active |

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
| PLAN_SYNTAX | скрипт не розбирається | виправити синтаксис за рядком і стовпцем |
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

### 02_03. PermissionCheck  {#SP_NEXT_02_03}

> Implements: [C_NEXT_03_04](./next_steps.concept.md#C_NEXT_03_04), [C_NEXT_DEC_04](./next_steps.concept.md#C_NEXT_DEC_04)

Purpose: дозволити план і кроки за тією самою моделлю, що в Code Mode, і лишити людині діалог там, де його показує виклик моделі ([DEC_06](#SP_NEXT_DEC_06)).

Режим агента мод читає на кожну перевірку. Для субагента це `permissionMode`, який мод запам'ятав з його `agent.spawn`, коли той його дав; інакше — режим сесії `$.state.get({ plugin: 'engine', key: 'mode' })`. Значення, що не є рядком, або збій читання означають невідомий режим.

```
FUNCTION Check(e, next):                                  // tool.check, no matcher
    IF e.tool = plan tool:
        v = next(e)
        IF mode(agent) = "auto":
            IF v.decision = "ask": judgedPlans.add(e.tool_use_id)   // the classifier judges the whole script
            RETURN v                                      // an allow by a rule: no classifier, no judged
        IF mode(agent) unknown: RETURN v
        RETURN v.decision = "ask" ? allow("next-steps: each step of the plan is checked on its own") : v
    IF e.tool_use_id ∈ stepIds of a run R:
        v = next(e)
        IF R.judged AND mode(agent) = "auto" AND v.decision ≠ "deny":
            RETURN allow("next-steps: a step of a plan the auto mode classifier allowed")
        RETURN v                                          // dialogs, rules, plan mode, an unjudged plan: the host's own verdict
    RETURN next(e)
```

`judgedPlans` — множина ідентифікаторів `tool_use` викликів `plan` у пам'яті модуля; PlanCall бере з неї свій ідентифікатор, а кінець ходу її очищає. План, прийнятий не в режимі auto, класифікатор не судив, тож після перемикання сесії в auto його кроки дістають вердикт ядра ([DEC_06](#SP_NEXT_DEC_06)). Перевірка наперед ([§02_06](./next_steps.lang.sp.md#SP_NEXT_02_06)) — запит плагіна: `$.tool.check` іде без `agentId`, з походженням плагіна й без хуків PreToolUse людини (типи хоста 2.1.347). Check бачить його як чужий виклик і повертає вердикт ланцюга без змін; для перевірки наперед важить лише `deny`. Для правила `ask` людини, режиму плану й інструмента, що потребує людини, хост тримає власний вердикт над дозволом плагіна ([SP_NVAL_02_06](./named_values.hooks.sp.md#SP_NVAL_02_06); спайк [next_steps](./next_steps.spike.md), n3–n8). Збій хука: `.catch` відповідає `deny` на план чи крок, а чужий виклик пропускає (`next(e)` або повтор уже отриманого вердикту, коли `next` викликано).

### 02_04. ModStep  {#SP_NEXT_02_04}

> Implements: [C_NEXT_02_02](./next_steps.concept.md#C_NEXT_02_02) (потік 2), [C_NEXT_03_02](./next_steps.concept.md#C_NEXT_03_02), [C_NEXT_DEC_08](./next_steps.concept.md#C_NEXT_DEC_08)

Purpose: віддати наступний виклик скрипта кроком ходу без запиту до API.

```
FUNCTION Step(e, next):                                   // turn.step
    run = runs[e.agentId ?? "main"]
    IF run absent: RETURN yield* next(e)
    IF run.state = stepping:                              // the step's tool.call never reached the mod
        row = the result of run.current.id in $.session.messages({ agentId: the run's agentId (left out for main), last: 2 })
        IF row absent OR row is an error: Finish(run, lost); RETURN yield* next(e)
        IF SettleAndAdvance(run, row) ≠ waiting: RETURN yield* next(e)     // §02_05; no text reaches the model
    IF run.stop ≠ null: Finish(run, run.stop); RETURN yield* next(e)
    IF now − run.startedAt > PLAN_TOTAL_MS: Finish(run, limit-total); RETURN yield* next(e)
    c = run.queue.shift(); c.id = NewToolUseId()
    run.current = c; run.stepIds.add(c.id); run.calls += 1; run.state = stepping; run.movedAt = now
    yield { kind: "text", index: 0, text: STEP_MARK(c.no) }
    yield { kind: "tool", index: 1, id: c.id, name: c.tool }
    yield { kind: "input", index: 1, json: JSON(c.input) }
    yield { kind: "stop", stopReason: "tool_use", usage: null }
    RETURN { turnId: e.turnId, index: e.index, answer: STEP_MARK(c.no),
             toolUses: [{ name: c.tool, input: c.input }], stopReason: "tool_use", usage: null }
```

Поле опису. Для інструментів DESC_TOOLS (§01_07), чиє поле `description` — підпис виклику, мод ставить `input.description` = DESC_OWN з описом, який дав скрипт, а без нього — DESC_DEFAULT ([DEC_16](#SP_NEXT_DEC_16)). Вхід інших інструментів лишається таким, яким його обчислив скрипт. Мод робить це, коли виклик стає в чергу (§02_06), тож перевірка наперед і крок бачать той самий вхід. Мислення в кроці немає. Крок несе один виклик ([DEC_04](#SP_NEXT_DEC_04)).

Квитанція, що не дійшла до хука. Плагін вище в ланцюгу може відповісти на `tool.call` кроку сам, без `next` (`named-values` так відповідає на `list`, `read` і `guide` свого інструмента; plugin-hooks 170). Тоді наступний `turn.step` бере результат з рядків розмови того агента, чий план іде (`$.session.messages` з `agentId` субагента; хук кроку бачить квитанцію попереднього виклику, пункт 191 навички `claude-code`). Рядок з помилкою мод не читає як підсумок: відмову від помилки інструмента в рядку не відрізнити, тож план зупиняється з `lost`. Форму рядка встановлює зонд P11 (§05_05).

Збій усередині хука: Finish з `failure`. Якщо хук ще нічого не віддав, він пропускає крок (`yield* next(e)`). Якщо віддав, хост закінчує крок як є, а квитанція такого кроку PlanRun уже не знайде й пройде без змін.

### 02_05. StepReceipt  {#SP_NEXT_02_05}

> Implements: [C_NEXT_03_03](./next_steps.concept.md#C_NEXT_03_03), [C_NEXT_03_04](./next_steps.concept.md#C_NEXT_03_04)

Purpose: перетворити результат кроку на підсумок виклику, просунути скрипт і, коли скрипт закінчився, дати моделі повернене.

```
FUNCTION Receipt(e, next):                                // tool.call, no matcher
    run = the run whose current.id = e.tool_use_id
    IF run absent: RETURN next(e)
    r = next(e)
    c = run.current
    IF r is { deny }:
        Finish(run, denied at c)
        RETURN { deny: r.deny + "\n\n" + ReturnText(denied at c) }
    IF run.stop = person: Finish(run, person after c); RETURN r + context [ReturnText(person after c)]
    outcome = SettleAndAdvance(run, r)
    IF outcome = waiting: RETURN r
    RETURN r + context [ReturnText(outcome)]              // ended, threw, or stopped before the next call

FUNCTION SettleAndAdvance(run, r):                        // r: the hook's result, or a row of §02_04
    c = run.current; run.current = null; run.movedAt = now
    Settle(c, SettledValue(c, r))                         // a value, or a rejection
    RETURN Advance(run)                                   // §02_06: a slice, limits, the preflight of the next call
```

SettledValue за `c.kind`:

- `tool` — Receipt (§01_03).
- `shell` — ShellOutput. Ненульовий `exitCode` (чи null при `isError`) без `nothrow()` і поза винятком для `grep` та інших (§01_03) дає відхилення ShellError. З `as` = `text`, `lines` чи `json` підсумком стає значення відповідного методу.
- `file` — результат з `isError` дає відхилення `Error` з його текстом. Інакше вміст файла: поле вмісту структурованого результату Read, коли хост його дає, а без нього — текст результату без префіксів номерів рядків. Чи хост повернув увесь файл, мод читає з того самого результату. Форму обох результатів встановлює зонд P2 (§05_05).

ExitStatus — рядок, яким хост позначає ненульовий вихід команди Bash у тексті результату. Його форму й місце встановлює зонд P1 (§05_05). Доки він невідомий, результат з помилкою без такого рядка має `exitCode` null. Рядок прибирається зі `stdout`.

Текст до `deny` (§01_06 STOPPED) хост має прийняти як причину відмови — це зонд P7. Якщо не прийме, мод повертає `deny` хоста без змін, і модель бачить у розмові крок мода з відмовою, але не речення мода.

### 02_07. ReturnText  {#SP_NEXT_02_07}

> Implements: [C_NEXT_02_02](./next_steps.concept.md#C_NEXT_02_02) (потік 4), [C_NEXT_03_03](./next_steps.concept.md#C_NEXT_03_03)

Purpose: дати моделі те, що вона читає про кінець плану.

Текст складається з рядків через `\n`: заголовок (ENDED, THREW, THREW_VALUE, STOPPED або STOPPED_BARE), рядок DROPPED, коли помилка скрипта лишила невіддані виклики, рядки UNAWAITED і UNAWAITED_TASK, блок LOGGED, коли журнал не порожній (з рядком про `logsDropped`, коли він більший за 0), і блок RETURNED, лише для ENDED. Подання значення: рядок — як є; `undefined` — `Returned nothing.`; інші значення — JSON з відступом 2, де функція — `[function]`, `Map` — масив пар, `Set` — масив елементів, помилка — `name: message`, CallValue — `[call N]`, а TaskValue — `[async value]`. Рядок журналу — аргументи `log` чи `console.log` через пробіл: рядок — як є, `undefined` — `undefined`, інше значення — те саме подання в один рядок (JSON без відступу). Текст, довший за MAX_RETURN_CHARS, обрізається з кінця значення, а потім журналу, з рядком CUT; заголовок і рядки DROPPED, UNAWAITED та UNAWAITED_TASK лишаються.

Куди текст іде ([DEC_02](#SP_NEXT_DEC_02)):

| Де план закінчився | Куди йде текст |
|--------------------|----------------|
| у PlanCall | результат інструмента `plan` |
| після квитанції кроку | `context` результату цього кроку |
| на відмові кроку | продовження тексту `deny` (§02_05) |
| на кроці ходу, на кінці ходу чи збої (`lost`, `limit-total`, `person`, `turn-end`, `failure`), а також після квитанції, прочитаної з рядків розмови (§02_04) | ніде: модель бачить кроки мода в розмові, а зупинку без тексту пояснює навичка |

### 02_08. Stops  {#SP_NEXT_02_08}

> Implements: [C_NEXT_03_08](./next_steps.concept.md#C_NEXT_03_08), принцип 3 [C_NEXT_01_01](./next_steps.concept.md#C_NEXT_01_01)

Purpose: повернути хід моделі за будь-якої події, яка робить продовження плану невизначеним ([DEC_10](#SP_NEXT_DEC_10)).

| Подія | Дія мода |
|-------|----------|
| `session.append`, двері `delivery`, рядок `queued_command` з рамкою STOP_FRAMES (§01_07): повідомлення людини або іншої сесії Claude, поки є PlanRun головного агента | `run.stop = person`; найближча точка — квитанція (§02_05) чи крок (§02_04) — зупиняє план |
| доставка з іншою рамкою (сповіщення фонової задачі, звіт субагента) або без рамки | нічого: модель прочитає її після плану |
| `turn.complete` головного ходу, зокрема перерваного | PlanRun головного агента видаляється (`turn-end`); `judgedPlans` очищається |
| `agent.report` субагента | PlanRun цього субагента видаляється (`turn-end`) |
| будь-яка подія мода, коли PlanRun не рухався довше за STALE_RUN_MS | цей PlanRun видаляється (`lost`) |
| перезавантаження модуля | пам'ять зникла: крок ходу не знаходить PlanRun і йде до моделі |
| збій хука мода | `.catch` видаляє PlanRun агента події (`failure`) і пропускає подію далі; для `tool.check` — §02_03 |

Чи доставляє хост повідомлення людини посеред ходу, коли кроки йдуть без запитів, і в якому порядку щодо `tool.call` кроку, встановлює зонд P4 (§05_05).

### 02_09. CodeModeGate  {#SP_NEXT_02_09}

> Implements: [C_NEXT_03_06](./next_steps.concept.md#C_NEXT_03_06), [C_NEXT_DEC_03](./next_steps.concept.md#C_NEXT_DEC_03)

Purpose: відіслати до `REPL` агента, що має Code Mode, і не лишити без інструмента плану агента, що його не має ([DEC_08](#SP_NEXT_DEC_08)).

Інструмент `plan` є в кожній сесії (§02_01). Його опис і навичка кажуть: агент, що має інструмент `REPL`, пише той самий скрипт для `REPL`. Мод впізнає Code Mode лише за живим сигналом. Окремий хук `tool.call` з матчером `{ tool: "REPL" }` додає агента виклику (`agentId` події або `main`) до множини `codeModeAgents` у пам'яті модуля: хук без матчера виклику `REPL` не чує (пункт 192 навички `claude-code`). Субагент має Code Mode, лише коли `REPL` є в його інструментах, тож позначка належить агентові, а не процесу. Після неї `plan` відповідає цьому агентові PLAN_CODE_MODE, а його PlanRun, що вже йде, доходить до кінця. Змінна середовища й поверхні сесії рішення не дають: Code Mode не діє без згоди людини, на моделі, якої він не підтримує, і з managed-вимкненням, а цього мод не бачить.

Хуки мода зареєстровані в кожній сесії. Хук, що може збігтися з інструментом, навіть лише з `next(e)`, вимикає для нього очікування Code Mode зупиненого результату (пункт 192). Що це означає для скриптів `REPL` поруч з модом, встановлює зонд P10 (§05_05).

### 02_10. Годинник кешу context-editor  {#SP_NEXT_02_10}

> Implements: [C_NEXT_04_01](./next_steps.concept.md#C_NEXT_04_01) (C_HELP); змінює [SP_HELP_02_09](./context_helper.batches.sp.md#SP_HELP_02_09), пункт «Оновлення»

Purpose: щоб крок без запиту не позначав кеш свіжим ([DEC_12](#SP_NEXT_DEC_12)).

Хук `turn.step` context-editor для головної розмови бере з результату кроку `usage` і `stopReason`. Результат з `stopReason` не null і `usage` null — це відповідь без запиту: плагін нижче в ланцюгу відповів сам. Для такого кроку час кінця в ClockMemory не ставиться. Решта лишається як є. Крок із запитом оновлює пам'ять. Крок без результату чи з `stopReason` null (запит упав або перерваний) теж оновлює пам'ять, як і нині. Підтвердження бере перший крок з `usage` не null.

Предикат AnsweredWithoutRequest(result) живе в чистому модулі годинника (`hooks/cacheclock.ts`) з тестом. Код (`stepDone` у `hooks/register.ts`) і остаточний текст SP_HELP_02_09 змінює фаза плану, яка це реалізує. До того SP_HELP_02_09 «Оновлення» несе позначене виключення, що чекає реалізації, з посиланням сюди (правило DOC-01).

## 03. Validation Rules  {#SP_NEXT_03}

### 03_03. Входи з-поза мода  {#SP_NEXT_03_03}

Межі довіри. Скрипт — код агента, і довіра до нього та сама, що до викликів агента: мод не додає дій, яких скрипт не обчислив, і діє лише викликами інструментів сесії (принцип 4 [C_NEXT_01_01](./next_steps.concept.md#C_NEXT_01_01)), кожен з яких проходить ланцюг дозволу хоста під іменем свого інструмента (§02_03). Рядки кроків і результати в розмову пише хост; на диск мод нічого не пише ([DEC_15](#SP_NEXT_DEC_15)). У рядки кроків не повинні потрапляти приховані значення `named-values` ([DEC_09](#SP_NEXT_DEC_09)). Дизайну посилення захисту до робочого прототипу немає (домовленість проєкту); відомий вузький момент — операція хоста, довша за SLICE_MS (§05_04).

Негативний огляд кожного входу, що перетинає межу мода:

| Вхід | Відсутній | Не розбирається | Чужий автор | Не там | Кінець, строк | Без змін |
|------|-----------|-----------------|-------------|--------|---------------|----------|
| PlanInput (агент → мод) | PLAN_EMPTY | PLAN_SYNTAX, PLAN_UNSUPPORTED | власник плану — з `agentId` події; людина інструмент не кличе | виклик `plan` зі скрипта — `nested` | кінець ходу, PLAN_TOTAL_MS | — |
| Результат кроку (`tool.call`) | квитанція не дійшла до хука (плагін вище відповів сам) — результат з рядків розмови на наступному кроці (§02_04) | невідома форма — Receipt з `text` і `result: null`, `exitCode` null | результат чужого виклику проходить без змін: мод збігає лише з `current.id` | — | перерваний хід — `turn-end` | — |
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
| stepping | waiting | квитанція без `deny`, Advance дійшов до наступного виклику | результат кроку без змін |
| stepping | (немає) | квитанція з `deny` | `deny` з реченням STOPPED |
| stepping | (немає) | квитанція, після якої скрипт закінчився, кинув помилку або зупинився перед наступним викликом | `context` з поверненим текстом |
| stepping | (немає) | квитанція, коли `stop` = `person` | `context` зі STOPPED `after call N` |
| stepping | waiting, stepping або (немає) | `turn.step` без квитанції в хуку; рядок результату є й без помилки | підсумок, Advance; наступний крок одразу або кінець без тексту |
| stepping | (немає) | `turn.step` без квитанції в хуку; рядка результату немає або він з помилкою | `lost`; крок іде до моделі |
| будь-який | (немає) | `turn.complete` головного ходу, `agent.report` субагента, STALE_RUN_MS, збій хука | PlanRun видаляється |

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

**Decision:** A.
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

**Consequence:** хуки мода зареєстровані в кожній сесії. Хук, що може збігтися з інструментом, вимикає для нього очікування Code Mode зупиненого результату (пункт 192 навички `claude-code`); що це дає скриптам `REPL`, встановлює зонд P10.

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
- MAX_RETURN_CHARS 20 000 — менше за межу `context` хоста (100 000).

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
| A — Receipt {text, isError, result} | Текст, який читає модель, структура, коли вона є, і ознака помилки для рішення скрипта |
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
