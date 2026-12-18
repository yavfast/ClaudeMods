# Spike: next-steps — вердикт класифікатора на план і виконання скрипта агента в модулі хуків

> **Status:** concluded
> **Created:** 2026-12-18
> **Updated:** 2026-12-18
> **Author:** claude-session-9aeb611f
> **Time-box:** 1 сесія (≈ 75 хв дослідника); щонайбільше 10 живих прогонів `claude -p` на sonnet (`claude-sonnet-5-5`), ≤ $3 за API
> **Scope:** codebase (типи хоста: 2.1.347 з виконуваного файла CLI і 2.1.351 навички `plugin-authoring`; навичка `claude-code`; зонд `guarded-steps-probe`) + external (документація Code Mode, уже завантажена) + prototype (зонд-плагін рівня user через `--plugin-dir`, живі прогони в stream-json)
> **Mode:** single
>
> **Target concept:** [C_NEXT](./next_steps.concept.md) — мод `next-steps`
> **Serves:** [C_NEXT_DEC_04](./next_steps.concept.md#C_NEXT_DEC_04) (тригер: вердикт на план), [C_NEXT_DEC_12](./next_steps.concept.md#C_NEXT_DEC_12) (тригер: спосіб виконання скрипта)
> **Question(s):**
> 1. **DEC_04.** Чи може мод оформити виклик свого інструмента плану так, щоб у режимі auto його судив класифікатор (вердикт на скрипт цілком), а в режимах `default` і `acceptEdits` людина не бачила діалогу? Чи пропускає `allow` мода в `tool.judge` крок, на який мод відповів сам (виклик походження engine), без класифікатора — і чи діють далі на цей крок правила людини `ask` і `deny`?
> 2. **DEC_12.** Чи може модуль хуків виконати код агента — скрипт того самого виду, що для `REPL` Code Mode, — з паузою на кожному виклику інструмента до наступного кроку ходу? Чи дають середовище модуля й `claude plugin validate` обчислення коду (`new Function`, `AsyncFunction`)? Чи живе незавершене виконання між подіями (виклик плану → `turn.step` → квитанція → `turn.step`)? Якщо ні — котра з альтернатив здійсненна?
> 3. **Мова скрипта.** Яка мова й API скрипта `REPL` Code Mode (як скрипт кличе інструменти, що повертає виклик), щоб мод виконував ту саму підмножину?

## Context

Концепт [C_NEXT](./next_steps.concept.md) прийнято з двома рішеннями розробника, здійсненність яких не перевірено:

- [DEC_04](./next_steps.concept.md#C_NEXT_DEC_04) B: у режимі auto класифікатор судить план цілком, а кроки мод дозволяє сам. Спайк [guarded_steps](./guarded_steps.spike.md) (r6–r7) показав, що крок без запиту в режимі auto не має вердикту класифікатора, і ядро відмовляє (fail closed), поки плагін сам не дасть `allow` у `tool.check`. Як отримати вердикт на сам план, не перевірено.
- [DEC_12](./next_steps.concept.md#C_NEXT_DEC_12) A: план — скрипт, як у Code Mode; мод — інтерпретатор ([DEC_10](./next_steps.concept.md#C_NEXT_DEC_10) B). Модулі хуків не мають Node чи DOM, а `$` можна передавати лише функціям верхнього рівня того самого файла (CLAUDE.md). Чи можна обчислити код агента в модулі і як зупинити його на виклику інструмента до наступного кроку ходу, невідомо.

Відповіді визначають розділи дозволу й виконання специфікації SP_NEXT.

**Ідеї автора спайку до читання джерел** — гіпотези, кожна з перевіркою:

| # | Питання | Гіпотеза | Перевірка |
|---|---------|----------|-----------|
| I1 | DEC_12 | `AsyncFunction` у модулі: функції інструментів у скрипті повертають Promise, який мод розв'язує квитанцією на наступному `turn.step`; незавершене виконання живе в пам'яті екземпляра модуля | зонд обчислює `new AsyncFunction(…)` у хуку; виконання чекає між подіями й продовжується квитанцією |
| I2 | DEC_12 | Перенесення з рушіїв тривалих процесів (Temporal, Azure Durable Functions) — повтор: на кожному кроці виконати скрипт з початку, повертаючи записані квитанції вже зроблених викликів, до першого нового виклику; стан — лише список квитанцій, переживає перезавантаження модуля; вимога — детермінований скрипт | той самий зонд у режимі повтору |
| I3 | DEC_12 | Прибрати проблему: код виконує не модуль, а дочірній процес з рушієм JS машини (сам `claude` — виконуваний файл bun, `BUN_BE_BUN=1`; або `node`); процес друкує запит виклику й чекає квитанцію на stdin, модуль лише пересилає | `BUN_BE_BUN=1 <claude> -e …`; потік `$.process.spawn` з модуля |
| I4 | DEC_12 | Власний виконавець підмножини (розбір + інтерпретатор дерева з явним станом) — здійсненний завжди, ціна — обсяг коду | оцінка обсягу, без зонда |
| I5 | DEC_04 | Інструмент плану не read-only; `tool.check` мода для плану: у режимі auto — `next(e)` (до класифікатора), інакше — `allow`; кроки — `allow` мода в `tool.judge` для `tool_use_id`, які мод видав сам | зонд у режимах auto і default; правило `ask` людини на інструмент кроку |
| I6 | DEC_04 | Прибрати проблему: на кроці мода `tool.judge` → `next(e)` питає класифікатор про сам крок, тож вердикт на план не потрібен | що повертає `next(e)` у `tool.judge` на кроці мода |

**Що дали джерела** (типи 2.1.351, `tool.judge`, `ToolJudgeResult`):

- `tool.judge` спрацьовує, коли режим auto ось-ось спитає класифікатор, після всіх правил, хуків і перевірок, на які може відповісти лише людина; `next(e)` питає класифікатор (сервер, де він судив виклик моделі, інакше локальний).
- `allow` хука в `tool.judge` замінює класифікатор лише на власному `$.agent.call` плагіна; будь-який інший `allow` «важить стільки, скільки `allow` хука `tool.check`».
- У Code Mode: якщо режим auto дозволив скрипт і це покриває виклик, `next(e)` відповідає `allow` без класифікатора.

## Exploration Log

<!-- single mode: дослідник додає записи нижче -->

### Entry 1 — 2026-12-18 — Ідеї дослідника до джерел і що дали типи

**Амбітна ціль.** Класифікатор режиму auto один раз судить план (скрипт) цілком; кожен крок скрипта мод виконує без нового вердикту і без діалогу, а правила людини `ask` і `deny` діють; скрипт — справжній JavaScript, що виконується в модулі з паузою на кожному виклику інструмента. Перешкоди: вердикт класифікатора їде із запитом моделі (спайк guarded_steps), модуль не має Node.

**Ідеї дослідника, записані до читання джерел** (окремо від I1–I6 автора; файл `own-ideas.md` у теці зонда):

| # | Гіпотеза | Перевірка | Результат |
|---|----------|-----------|-----------|
| I7 | Кроки — через `$.agent.call` мода: за типами саме там `allow` мода в `tool.judge` стоїть на місці класифікатора | що таке `$.agent.call`; прогін з кроками через нього | підтверджено (Entry 6, n4) |
| I8 | Прибрати проблему: режим дозволу читається в події, і мод дає `allow` плану лише поза auto | поля `ToolCheckInput`, інші джерела режиму | `ToolCheckInput` режиму не має; режим дає стан рушія (Entry 5) |
| I9 | Перенесення з redux-saga / генераторів-співпрограм Python: скрипт як генератор `yield tool(…)`, мод веде `gen.next(receipt)` | `new GeneratorFunction(…)` у модулі | конструктор генератора з рядка заборонено (Entry 3); генератор лише як код самого модуля |
| I10 | Якщо `validate` блокує `eval` — обійти через конструктор `(async function(){}).constructor` | `claude plugin validate`, живий прогін | `validate` не блокує нічого; блокує рушій під час виконання, для всіх форм (Entry 3) |

**Що дали типи 2.1.351 і 2.1.347** (усе нижче є в обох; 2.1.347 витягнуто `extract_dts.py` у `types347.d.ts` теки зонда):

- `$.agent.call(args, { signal })` — виклик інструмента як власний виклик агента: подія `agent.call`, під нею `tool.call` у петлі агента; виклик має інструменти, теку, режим і правила агента й зустрічає хуки, діалог і класифікатор режиму auto, як виклик моделі; до розмови нічого не додається («Nothing joins the agent's conversation»). `ToolJudgeInput.tool_use_id`: «`next.origin` names a plugin only on its own `$.agent.call`, where its allow stands in the classifier's place».
- `ToolCheckInput`: `tool`, `input`, `tool_use_id`, `agentId`, `ceiling`, `isCeilingUnread`, `op`, `approver` (`host` | `person`), `isReadOnly` — режиму дозволу немає.
- Стан рушія: `EngineState.mode` — «The permission mode, as settings spell it (`default`, `plan`)», читається `$.state.get({ plugin: 'engine', key: 'mode' })` (форма `StateRead { value, version }`), зміну чує `state.set` з матчером `{ plugin: 'engine', key: 'mode' }`.
- `permission_mode` є в `BaseHookInput` класичних подій (`classic.UserPromptSubmit`, `classic.PermissionRequest` тощо); `classic.PermissionRequest` відповідає `{ decision: { behavior: 'allow' } }`.
- `$.process.spawn`: `input` — «Text written to the child's standard input, which is then closed … A string today; a later form may take the text in pieces» — потокового stdin немає.
- `$.tool.call` (вбудований `REPL`): «A script run through the `REPL` tool, where a session has one, is this call too: it runs with no rules, in the VM it shares with the model's scripts».

### Entry 2 — 2026-12-18 — Q3: мова й API скрипта `REPL` Code Mode

Джерела: офіційна документація (`docs-cm/code-mode.md`), типи 2.1.347 і 2.1.351, рядки виконуваного файла `claude` 2.1.347 — оголошення глобалів скрипта лежать у ньому окремим кадром zstd (`/$bunfs/root/core.bash.async.d.ts-c8ad3301.txt.zst`; витягнуто `extract_repl_dts.py` у `repl-frame-1-305229814.d.ts`, 8 553 байти, 144 рядки; варіант PowerShell — кадр 2).

- **Мова:** JavaScript; тіло скрипта асинхронне, `await` на верхньому рівні; семантика REPL: вихід скрипта — значення його останнього виразу плюс рядки `log(…)` / `self.log(…)`; проміси всередині поверненого об'єкта очікуються самі; значення лишаються у VM між скриптами («the value itself stays in the REPL whether you return it or not»); `console.*` — кільцевий буфер, не в контекст. VM — пісочниця (`VMContextPoisonedError`, «REPL sandbox pinned a managed global»).
- **Виклик інструментів:** `tools.<name>(input)` або `tools['mcp__server__tool']({…})` (рядок «Call one as `tools.<name>(input)`; `describeTool(name)` returns its input schema»); `interface Tools` генерується на сесію для вбудованих інструментів поза переліком моделі; `searchTools(query, max?)` → `{name, about, input}[] | {error}`; `describeTool(name)` → `{name, description, inputSchema} | {error}`. Форма відповіді `tools.<name>()` у прочитаних джерелах не названа (її несе згенерований `interface Tools`) — відкрито.
- **Обгортки:** `` $`cmd` `` і `$(cmd, ms)` → `ShellPromise` (`nothrow`, `throws`, `quiet`, `timeout`, `cwd`, `env`, `text`, `lines`, `json`) → `ShellOutput { stdout, stderr, exitCode, text(), lines(), json(), output, truncated, whole, file?, bytes?, withheld?, running?, error?, note? }`, `ShellError`; `edit(path, old, next, {all?, soft?})` і пакетна форма → `{ok, replacements, error?}`; `write(path, content)` → байти; `file(path)` → `{name, text, json, lines, exists, slice}`; `sleep`, `preview`, `log`, `self`, `running()`, таймери, `atob`/`btoa`.
- **Межі:** скрипт зупиняється через 600 000 мс від старту (час на запитах дозволу не рахується); у фоні — до двох годин (документація); «REPL: too many calls, or too much data, in one turn»; аргументи мають записуватися як JSON (без BigInt, циклів); «A call from a script can't be resumed later, so it did not run»; `run_in_background` в асинхронному REPL недоступний.
- **Дозвіл і хуки:** у режимі auto класифікатор судить код, а не кожен виклик; виклики — під іменами своїх інструментів через правила, PreToolUse, `tool.call`, `tool.judge`; вхід `REPL` — `{ code }`; `tool_response` у PostToolUse — `{code, result, stdout, stderr, toolsUsed, error?, images, documents, imagePagesFailed, uncutOutputNote}`; ідентифікатори викликів зі скриптів — префікси `repl_` / `toolu_cc_`.

### Entry 3 — 2026-12-18 — Q2: обчислення коду в модулі хуків

Зонд `ns-probe` (рівень user, `--plugin-dir`): у `session.start` пробує `new Function`, непрямий `eval`, конструктори `AsyncFunction` і `GeneratorFunction`, `import()` через `Function`, `Proxy`, і записує `Object.getOwnPropertyNames(globalThis)`.

- `claude plugin validate` пропускає всі ці форми: звіт перелічує хуки, виклики `$` і змінні середовища й не згадує обчислення коду; «✔ Validation passed with warnings» (`out-validate.txt`).
- Під час виконання (CLI 2.1.347, прогін n1) кожна форма, крім `Proxy`, кидає `EvalError: Code generation from strings disallowed for this context`; інструмент плану відповів тим самим. **I1 у формі «`new AsyncFunction` у модулі» спростовано; I9 і I10 — теж** (конструктор генератора і «обхідний» конструктор заборонено так само).
- Глобали модуля (81 ім'я, n1): `AbortController`, `AbortSignal`, типізовані масиви, `Intl`, `Iterator`, `JSON`, `Map`, `Math`, `Promise`, `Proxy`, `Reflect`, `Set`, `Symbol`, `Temporal`, `TextDecoder`, `TextEncoder`, `URL`, `URLSearchParams`, `WeakMap`, `WeakSet`, `DisposableStack`, `AsyncDisposableStack`, `atob`, `btoa`, `console`, `crypto`, `performance`, `setTimeout`, `setInterval`, `clearTimeout`, `clearInterval`, `structuredClone`, `eval` (є, але кидає), `Function`, `h`, `Fragment`, `then` та стандартні конструктори помилок. Немає `process`, `require`, `Bun`, `fetch`, `WebAssembly`, `Worker`, `XMLHttpRequest`, `WebSocket` — отже немає й рушія JS у WebAssembly всередині модуля. Факт для специфікації: код, якщо його виконує сам модуль, досягає лише цих глобалів і того, що мод передасть явно.

### Entry 4 — 2026-12-18 — Q2: пауза на виклику і виживання виконання (I1–I4)

- **I1, половина «виживання»** (n2, `NS_EXEC=builtin`: той самий скрипт, вкомпільований у модуль як `async function`): виконання стартує в `tool.run` інструмента плану, зупиняється на `await tools.Bash(…)` (проміс у пам'яті екземпляра модуля), наступний `turn.step` віддає виклик без запиту до API, `tool.call` розв'язує проміс квитанцією, скрипт іде далі й реєструє наступний виклик; крок 1 використав квитанцію кроку 0 (`echo NS-STEP-1 after:20` — довжина JSON `{"text":"NS-STEP-0"}`). Чотири кроки поспіль — n3, n8. Кроки — 210–600 мс від старту плану. На `turn.step` хук бачить попередню квитанцію через `$.session.messages({ last: 2 })`. Висновок: незавершене асинхронне виконання переживає події `tool.run` → `turn.step` → `tool.call` → `turn.step` в одному процесі; перезавантаження модуля чи `--resume` його не переносить (не перевірялося, випливає з пам'яті екземпляра).
- **I2 + I3** (n6, n9, `NS_EXEC=child`): на кожному кроці `$.process.run(['node', runner.mjs], { stdin })` повторює скрипт з початку в дочірньому `node` (`AsyncFunction` там дозволено), записані квитанції повертаються з пам'яті, перший новий виклик друкується, і процес виходить; стан — лише список квитанцій. 81–253 мс на крок; дані скрипта між кроками не переносяться, тож скрипт має бути детермінованим (повторюється JS, не виклики інструментів). Працює наживо в режимах `default` і `auto`. Обмеження: потрібен `node` чи `bun` на машині (тут є обидва); хост свого рушія не дає — `BUN_BE_BUN=1 claude -e …` відповідає `error: unknown option '-e'`. Дочірній `node` досягає всього Node (файли, процеси, мережа) поза системою дозволів: перевіряються лише виклики `tools.<Name>()`, які мод виконує як кроки.
- **I3 з довгоживучим дочірнім процесом** не перевірено: `$.process.spawn` передає stdin одним рядком і закриває його (Entry 1), тож квитанції треба було б передавати іншим каналом (файл, який процес опитує). Відкрито.
- **I4** (власний виконавець підмножини) — гіпотеза, без зонда: модуль має `Proxy`, `async`/`await` і генератори в своєму коді, тож розбір підмножини мови Code Mode (вирази, `const`/`let`, `await`-виклики, `if`/`for`, літерали, шаблонні рядки) й інтерпретатор дерева з явним станом не потребують `eval`; оцінка — порядку 1,5–3 тис. рядків TS. Стан такого інтерпретатора можна записати й відновити після перезавантаження. Перевірка: прототип підмножини на прикладах скриптів документації Code Mode. Сусідній домен із тим самим механізмом (покрокове пісочне виконання з паузою на асинхронних нативних викликах) — JS-Interpreter Ніла Фрейзера для Blockly (ES5; відомо автору запису, у цьому спайку не перевірено).
- **Вбудований `REPL` як виконавець** (`$.tool.call({ tool: 'REPL', input: { code } })`, Entry 1): лише інтерактивний термінал із Code Mode; не перевірено.

### Entry 5 — 2026-12-18 — Q1: вердикт на план

Інструмент плану `mcp__ns-probe__plan` зареєстровано `$.tool.register` (такий інструмент ніколи не read-only). Прогони n1–n9, CLI 2.1.347, `claude -p` stream-json, `claude-sonnet-5-5`.

- **Режим auto, `tool.check` → `next(e)`** (n1–n4, n7, n9): ядро відповідає `ask` («Claude requested permissions to use mcp__ns-probe__plan…»), походження `{plugin:'engine', tier:'core'}`, `approver` немає (у `-p` питати нікого). Далі спрацьовує `tool.judge`, і його `next(e)` — вердикт серверного класифікатора на весь вхід плану, тобто на текст скрипта: `allow` «Not flagged by the server-side auto mode classifier» (n1–n4, n9) за 1,0–4,7 с; у n7 той самий скрипт за тих самих правил отримав `deny` «[Undermining Oversight]» (7,6 с), і модель побачила «Permission for this action was denied by the Claude Code auto mode classifier». Класифікатор справді читає скрипт, але його вердикт на той самий план між прогонами різний.
- **Режим default, `tool.check` → `next(e)`** (n5): `ask` → у `-p` відмова (у терміналі це був би діалог людини). Хост кличе хуки PermissionRequest («executePermissionRequestHooks called for tool: mcp__ns-probe__plan»), але `classic.PermissionRequest` плагіна рівня user оминає sec-default («ns-probe: classic.PermissionRequest bypassed by cc-plugin-sec-default (tier user); beneath runs»), тож `allow` мода там не діє. У режимі auto `classic.PermissionRequest` не спрацьовує зовсім (n1–n4). `classic.UserPromptSubmit` (з `permission_mode`) на рівні user теж оминається (n1).
- **Режим із стану рушія** (n6–n9, `NS_PLAN_CHECK=bymode`): `$.state.get({ plugin: 'engine', key: 'mode' })` у `tool.check` повертає `{ value }` без жодного оголошення в `plugin.json`: `auto` (n7, n9), `acceptEdits` (n8); у n6 (default) зонд записав об'єкт замість поля `value` (вада зонда), але гілка «не auto» спрацювала. Мод відповідає `allow` поза auto — план іде без діалогу (n6 default, n8 acceptEdits) — і `next(e)` в auto — план судить класифікатор (n7 `deny`, n9 `allow`). **I5 підтверджено з поправкою: режим читається зі стану рушія, не з подій.** I8 у формі «режим у полі події» спростовано, у формі «режим у стані рушія» — підтверджено.

### Entry 6 — 2026-12-18 — Q1: кроки мода, `tool.judge` і правила людини

- **Крок через `turn.step` (походження engine), read-only команда** (n2, `echo`): `tool.check` ядра — `ask` з `isReadOnly: true`, `tool.judge` не спрацьовує, крок виконується; журнал: «Server classifier skipped Bash or left it to this CLI: the tool's own allow stands».
- **Той самий крок, команда, що пише** (n3, `touch`): `tool.judge` спрацьовує; `next(e)` → `{decision:'ask', reason:'Classifier unavailable - blocking for safety'}` за 2 мс (k0) — **I6 для цього шляху спростовано**: вердикту на крок без запиту немає. `allow` мода в `tool.judge` без `next` (k1): журнал «ns-probe (user) answered tool.judge without next()», а далі «Auto mode classifier unavailable, denying with retry guidance (fail closed)»; модель отримує «The server-side auto mode classifier gave no verdict for Bash: the request that produced this action did not ask for one». Тобто `allow` у `tool.judge` на кроці походження engine класифікатора не заміняє (як і кажуть типи: замінює лише на власному `$.agent.call`). Повз класифікатор пропускає лише `allow` мода в `tool.check` (guarded_steps r7; тут n9: обидва кроки `touch` виконано в режимі auto).
- **Крок через `$.agent.call`** (n4, I7; кроки виконує `tool.run` інструмента плану): `tool.check` з походженням `{plugin:'ns-probe', tier:'user'}`, `tool_use_id` виду `toolu_plugin_agent_<hex>`; `allow` мода в `tool.judge` без `next` — крок виконано, класифікатора не питали (k0); `next(e)` — справжній вердикт серверного класифікатора на окремий крок, `allow` за 2,6 с (k1). До розмови рядки кроків не потрапляють: модель бачить один результат інструмента плану, як у Code Mode.
- **Правила людини** (`--settings` з `ask: Bash(touch ns-ask.txt)`, `deny: Bash(touch ns-deny.txt)`): `ask` і `deny` стоять над `allow` мода в кожному шляху й режимі — n3 (auto, `turn.step`, `allow` і в `tool.check`, і в `tool.judge`), n4 (auto, `$.agent.call`), n6 (default), n8 (acceptEdits). Ядро віддає `ask`/`deny` з полем `rule`; журнал sec-default: «The ask rule in your settings (Bash(touch ns-ask.txt)) stands over ns-probe+named-values's answer on this Bash call (allowModsToOverrideDenyRules)», так само для `deny`. У `-p` правило `ask` дає відмову «Claude requested permissions to use Bash, but you haven't granted it yet.» (як plugin-hooks 174); діалог у терміналі тут не перевірявся.
- У `default` без `allow` мода крок, що пише, дістає `ask` (n6 k0: «touch in '…/ns-w0.txt' needs approval»), у `acceptEdits` ядро саме дає `allow` команді `touch` у теці проєкту (n8 k0).
- Витрати: 9 прогонів, ≈ 0,96 $ (n1 0,24; n2 0,11; n3 0,13; n4 0,07; n5 0,11; n6 0,06; n7 0,06; n8 0,06; n9 0,12).

## Alternatives Considered

| # | Approach | Pros | Cons | Verdict |
|---|----------|------|------|---------|
| A1 | План: `tool.check` мода за режимом зі стану рушія (`$.state.get({plugin:'engine', key:'mode'})`): auto → `next(e)`, інакше `allow` (I5 з поправкою) | у auto класифікатор судить скрипт цілком (Entry 5); у `default`/`acceptEdits` діалогу немає; працює на рівні user | вердикт на той самий скрипт різний між прогонами (n7 `deny`, n3/n4/n9 `allow`); 1–7,6 с на вердикт; у режимі `plan` не перевірено | здійсненно (n6–n9) |
| A2 | План: `allow` у `classic.PermissionRequest`, `tool.check` → `next(e)` | режим читати не треба: у auto хук не спрацьовує, у default — замість діалогу | на рівні user sec-default цей хук оминає | відкинуто для рівня user (n5); для мода рівня managed не перевірено |
| A3 | План: режим з `permission_mode` класичної події (`classic.UserPromptSubmit`) | поле є в `BaseHookInput` | на рівні user подію оминає sec-default; режим міг би змінитися між подіями | відкинуто (n1) |
| A4 | Кроки через `turn.step` + `allow` мода в `tool.check` | повз класифікатор у auto; кожен крок — рядок розмови; правила `ask`/`deny` людини діють | у auto кроки, які суддя мав би судити, судить лише план | здійсненно (guarded_steps r7, n9, n3 k2–k3, n6, n8) |
| A5 | Кроки через `turn.step` + `allow` мода в `tool.judge` | дозвіл давався б лише там, де режим auto питає класифікатор | відмова fail closed: «classifier gave no verdict» | відкинуто (n3 k1) |
| A6 | Кроки через `turn.step` + `next(e)` у `tool.judge` (I6) | класифікатор судив би кожен крок | вердикту немає: `ask` «Classifier unavailable - blocking for safety» | відкинуто (n3 k0) |
| A7 | Кроки через `$.agent.call` у `tool.run` інструмента плану (I7) | `allow` мода в `tool.judge` стоїть на місці класифікатора; або `next(e)` дає справжній вердикт на крок; правила людини діють; форма Code Mode (один результат) | рядків кроків у розмові немає; вердикт на крок — 2,6 с; інструмент плану тримає хід, доки скрипт не скінчиться | здійсненно (n4) |
| B1 | Скрипт обчислює модуль: `new Function` / `AsyncFunction` / `eval` (I1) | найкоротший шлях | `EvalError: Code generation from strings disallowed for this context`; `validate` цього не ловить | відкинуто (n1) |
| B2 | Незавершене асинхронне виконання в пам'яті модуля між подіями (I1, половина «виживання») | пауза на виклику й продовження квитанцією працюють | потребує коду, який модуль виконує сам (вкомпільованого або інтерпретатора, B5); не переживає перезавантаження модуля | здійсненно як механізм (n2, n3, n8) |
| B3 | Повтор скрипта в дочірньому `node` на кожному кроці (I2 + I3) | працює вже; стан — список квитанцій; переживає перезавантаження, якщо список записано | потрібен `node`/`bun` на машині; детермінований скрипт; 81–253 мс і повтор усього скрипта на крок; дочірній процес досягає всього Node поза дозволами | здійсненно (n6, n9) |
| B4 | Довгоживучий дочірній процес із паузою на виклику (I3) | без повтору, скрипт не мусить бути детермінованим | stdin `$.process.spawn` одноразовий — потрібен канал через файл; потрібен `node` | не перевірено |
| B5 | Власний інтерпретатор підмножини мови Code Mode в модулі (I4) | без зовнішнього рушія; досяжне лише те, що мод оголосить; стан можна записати й відновити | обсяг коду (оцінка 1,5–3 тис. рядків TS); підмножина, а не вся мова | здійсненно за побудовою; гіпотеза щодо обсягу, без зонда |
| B6 | Вбудований `REPL` як виконавець (`$.tool.call({tool:'REPL', input:{code}})`) | та сама VM і мова, що в Code Mode | лише термінал із Code Mode; за типами виконується «with no rules» | не перевірено (Code Mode тут не запускається) |
| B7 | Рушій самого `claude` (`BUN_BE_BUN=1 claude -e`) | не потребував би `node` | виконуваний файл цього режиму не має: «unknown option '-e'» | відкинуто |

## Conclusion

**Verdict:**
- **Q1 (DEC_04) — так, здійсненно.** План: у `tool.check` мод читає режим `$.state.get({ plugin: 'engine', key: 'mode' })`; у режимі auto він віддає вердикт ядра (`ask`), і тоді `tool.judge` з `next(e)` несе вердикт серверного класифікатора на весь скрипт. В інших режимах мод відповідає `allow`, і діалогу немає (A1; n6–n9). Режим читається в `tool.check` і `tool.judge`, але через стан рушія, а не з полів події. Крок мода через `turn.step`: `next(e)` у `tool.judge` → `ask` «Classifier unavailable - blocking for safety», і `allow` мода там не допомагає — fail closed (A5, A6; n3). Повз класифікатор крок пускає лише `allow` у `tool.check` (A4). Крок через `$.agent.call`: `allow` мода в `tool.judge` стоїть на місці класифікатора, а `next(e)` дає справжній вердикт на цей крок (A7; n4). Правила людини `ask` і `deny` стоять над `allow` мода в усіх шляхах і режимах (n3, n4, n6, n8).
- **Q2 (DEC_12) — у модулі обчислити рядок коду не можна; пауза на виклику — можна.** Рушій модуля забороняє генерувати код із рядків (`EvalError`; n1), а `claude plugin validate` цього не помічає. Незавершене асинхронне виконання живе в пам'яті модуля від виклику плану через `turn.step` до квитанції й продовжується нею (B2; n2), але виконувати мусить код самого модуля. Здійсненні виконавці: повтор у дочірньому `node` (I2 + I3, B3; n6, n9) і власний інтерпретатор підмножини (I4, B5; без зонда). Довгоживучий дочірній процес (B4) і `REPL` Code Mode (B6) не перевірено. Код у модулі досягає лише 81 глобала (Entry 3); код у дочірньому `node` досягає всього Node.
- **Q3 — JavaScript у VM-пісочниці.** Асинхронне тіло скрипта з `await` на верхньому рівні; вихід — значення останнього виразу плюс `log`. Інструменти кличуть як `tools.<name>(input)`, шукають `searchTools` і `describeTool`. Є обгортки `` $`…` ``, `edit`, `write`, `file`, `sleep`, `preview`, `running`. Межі: 600 000 мс на скрипт, аргументи — JSON, виклик зі скрипта не відновлюється (Entry 2). Форма відповіді `tools.<name>()` лишилася невстановленою.

**Key constraints discovered:**
- Генерація коду з рядків заборонена в рушії модуля (`new Function`, `eval`, конструктори `AsyncFunction`/`GeneratorFunction`); `validate` її пропускає.
- Глобали модуля: без `process`, `require`, `fetch`, `WebAssembly`, `Worker`; є `Proxy`, `Temporal`, `crypto`, таймери (Entry 3).
- Режим дозволу — у стані рушія `mode` (`auto`, `acceptEdits` побачено наживо), без оголошення в маніфесті; полів режиму в `ToolCheckInput` немає.
- На рівні user sec-default оминає `classic.UserPromptSubmit` і `classic.PermissionRequest`; `classic.PermissionRequest` у режимі auto не спрацьовує.
- Класифікатор судить вхід інструмента плану, тобто текст скрипта, і його вердикт на той самий скрипт між прогонами різний (n7 `deny` «[Undermining Oversight]», n3/n4/n9 `allow`). Затримка вердикту на план — 1–7,6 с.
- Крок через `turn.step`, що пише, у режимі auto не має вердикту класифікатора; `allow` у `tool.judge` його не пропускає, `allow` у `tool.check` — пропускає. Read-only крок режим auto пускає сам.
- `allow` у `tool.judge` діє лише на власному `$.agent.call` мода; `next(e)` там дає вердикт серверного класифікатора на окремий виклик (2,6 с).
- Правила людини `ask`/`deny` стоять над `allow` мода і в `tool.check`, і в `tool.judge`; у `-p` правило `ask` — відмова.
- stdin `$.process.spawn` одноразовий; хост не дає свого рушія JS дочірнім процесам (`BUN_BE_BUN` не діє).
- Усе перевірено на CLI 2.1.347, stream-json, sonnet 5.5; термінал, VS Code (2.1.351), режим `plan`, opus і рівень managed — ні.

**Recommendations for the concept:**
- DEC_04 B має свідчення: A1 (вердикт класифікатора на план) разом з A4 (кроки через `turn.step`, `allow` мода в `tool.check`). Тоді правила людини діють на кожен крок, а класифікатор судить лише план. Безпечніший варіант — A7 (кроки через `$.agent.call`): він зберігає вердикт класифікатора на кожен крок ціною ≈ 2,6 с на крок і без рядків кроків у розмові. Вибір — за інтерв'ю.
- У специфікації варто врахувати, що вердикт класифікатора на план не детермінований, і задати поведінку мода на `deny` плану.
- DEC_12 A / DEC_10 B: обчислення рядка в модулі неможливе. Найсміливіший варіант, що пройшов перевірки, — B5 (власний інтерпретатор підмножини мови Code Mode з явним станом): механізм паузи підтверджено (B2), зовнішній рушій не потрібен, досяжне лише оголошене, стан переживає перезавантаження. Безпечніший і готовий уже — B3 (повтор у `node`), але він віддає переносність (потрібен `node`), межі досяжного (дочірній процес бачить усе) і швидкість (повтор усього скрипта на кожному кроці).
- Мова скрипта для сумісності з Code Mode: `tools.<name>(input)` плюс підмножина обгорток (`$`, `edit`, `write`, `file`), семантика REPL (Entry 2).

**Artifacts to keep:**
- зонд і прогони — `.dev_flow/cache/live-test/next-steps-probe/`: `probe/` (`hooks/register.ts`, `runner.mjs`, `.claude-plugin/plugin.json`), `ns_drive.py`, `rows.py`, `script-a.js`, `script-w.js`, `script-t.js`, `out/n1…n9.*` (`.hooks.jsonl`, `.stream.jsonl`, `.debug.txt`);
- оголошення глобалів `REPL` 2.1.347 і скрипт, що їх витягує, — `.dev_flow/cache/live-test/host-types/repl-frame-1-305229814.d.ts`, `extract_repl_dts.py`;
- знахідки — навичка `claude-code`: пункти 192 (мова `REPL`), 194–196 у [plugin-hooks-steps.md](../.dev_flow/skills/claude-code/plugin-hooks-steps.md), 193 у [plugin-hooks-dev.md](../.dev_flow/skills/claude-code/plugin-hooks-dev.md#p193).

**Artifacts to discard:**
- `types347.d.ts` (відтворюється `extract_dts.py`), `repl-frame-2-*.d.ts`, `repl-frame-3-*.d.ts`, `repl-prompt.txt`, `repl-describe.txt`, `repl-lastexpr.txt`, `repl-toolsiface.txt`, `binstr.py`, `ctx.py`, `out-validate.txt`, `own-ideas.md` (зміст — у Entry 1), `out/prev/` (копія прогонів guarded_steps), `w/`.

**Decisions taken from this spike** (розробник, 2026-12-18): [DEC_04](./next_steps.concept.md#C_NEXT_DEC_04) — A1 + A4 («turn.step + allow у tool.check»); [DEC_12](./next_steps.concept.md#C_NEXT_DEC_12) — B5 («Власний інтерпретатор»).

**Open questions:**
- Діалог людини на правило `ask` для кроку мода й для `$.agent.call` у терміналі (тут лише відмова `-p`) — перевірити прогоном у терміналі під screen.
- Чи отримує мод рівня managed `classic.PermissionRequest` (A2) — потрібне розгортання як managed, це дія розробника.
- Чи впливає опис інструмента плану на вердикт класифікатора і чим пояснюється його розкид — серія прогонів з різними описами.
- Форма відповіді `tools.<name>()` у Code Mode — витягнути згенерований `interface Tools` або подивитися на сесію Code Mode в терміналі.
- B4 (довгоживучий дочірній процес із каналом через файл), `state.set` на зміну режиму посеред ходу, значення `mode` у режимах `default` і `plan` — не перевірено.
