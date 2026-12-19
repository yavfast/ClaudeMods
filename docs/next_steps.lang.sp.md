# Кроки плану агента без запиту до моделі — Specification: мова плану, інтерпретатор і навичка

> **Code:** SP_NEXT (дочірній файл набору)
> **Status:** active
> **Created:** 2026-12-18
> **Updated:** 2026-12-18
> **Umbrella:** [SP_NEXT](./next_steps.sp.md)
>
> §01_02–01_03, §02_06, §02_11 і §03_01–03_02 специфікації [SP_NEXT](./next_steps.sp.md): підмножина мови Code Mode, яку виконує мод, значення викликів інструментів (Receipt, ShellOutput, ShellError, FileValue), інтерпретатор від зупинки до наступного виклику, навичка мода з прикладами й перевірки скрипта та значень під час виконання. Читати тому, хто пише інтерпретатор мода чи навичку `next-steps:writing-plans`, або агентові, що хоче знати точні межі мови.

## Contents

Розділи цього файлу (позначення типів, стан PlanRun і StepCall, тексти й константи — у [парасольці](./next_steps.sp.md#SP_NEXT_01)):

- [01_02. PlanLanguage — мова плану](#SP_NEXT_01_02)
- [01_03. Значення викликів](#SP_NEXT_01_03)
- [02_06. Interpreter: Advance](#SP_NEXT_02_06)
- [02_11. Навичка `next-steps:writing-plans`](#SP_NEXT_02_11)
- [03_01. Скрипт](#SP_NEXT_03_01)
- [03_02. Значення під час виконання](#SP_NEXT_03_02)

## 01. Data Structures

### 01_02. PlanLanguage — мова плану  {#SP_NEXT_01_02}

Підмножина мови скриптів Code Mode (JavaScript), яку виконує інтерпретатор мода (§02_06). Межі підмножини обрав розробник ([DEC_01](./next_steps.sp.md#SP_NEXT_DEC_01)). Усе, чого немає в таблиці, — поза мовою. Синтаксична конструкція поза мовою дає відмову PLAN_UNSUPPORTED (§03_01), а ім'я чи метод поза мовою під час виконання — помилку `ReferenceError` чи `TypeError` з текстом `<name> is not in the plan language` (§03_02).

**Значення:** `undefined`, `null`, булеві, числа подвійної точності, рядки, масиви, звичайні об'єкти, функції скрипта, регулярні вирази, `Map`, `Set`, помилки (`Error`, `TypeError`, `RangeError`, `SyntaxError`, `ReferenceError`, ShellError), значення виклику CallValue і значення async-виклику TaskValue (§01_03), FileValue.

| Група | Що є в мові |
|-------|-------------|
| Літерали | числа; рядки в `'…'` і `"…"`; шаблонні рядки з `${…}`; `true`, `false`, `null`, `undefined`; масиви з `...`; об'єкти зі скороченими властивостями, обчисленими ключами й `...`; регулярні вирази `/…/` з прапорцями `g i m s u y` |
| Оголошення | `const`, `let`; деструктурування об'єктів і масивів зі значеннями за замовчуванням і залишком; `function` і `async function` — оголошення й вирази |
| Інструкції | вираз, блок, `if`/`else`, `for (…; …; …)`, `for…of`, `for…in`, `while`, `do…while`, `break` і `continue` без міток, `return`, `throw`, `try`/`catch`/`finally` (`catch` з параметром і без) |
| Функції | стрілкові, зокрема `async`; параметри за замовчуванням і залишок; замикання; рекурсія до MAX_DEPTH |
| Оператори | `+ - * / % **`; унарні `+ - !`; `typeof`; `delete` властивості; `=== !== == != < <= > >=`; `&& \|\| ??`; `?:`; `?.`, `?.[]`, `?.()`; `in`; `instanceof` з правою частиною `Error` (і підвиди), `Map`, `Set`, `RegExp`, `Array`, `Object`; присвоєння `= += -= *= /= %= **= &&= \|\|= ??=`; `++`, `--`; `await`; `...` у викликах |
| `new` | лише `Error`, `TypeError`, `RangeError`, `SyntaxError`, `ReferenceError`, `Map`, `Set`, `RegExp` |
| Глобальні імена | `JSON.parse`, `JSON.stringify`; `Math.abs ceil floor round trunc sign min max pow sqrt log exp random`; `Object.keys values entries fromEntries assign`; `Array.isArray`, `Array.from`; `Number`, `String`, `Boolean`, `parseInt`, `parseFloat`, `isNaN`, `isFinite`, `Number.isInteger`, `Number.isFinite`; `Promise.all` |
| Методи рядка | `length at charAt concat includes startsWith endsWith indexOf lastIndexOf slice substring split trim trimStart trimEnd padStart padEnd repeat replace replaceAll match matchAll search toLowerCase toUpperCase localeCompare`; `replace` і `replaceAll` беруть рядок або функцію заміни |
| Методи масиву | `length at push pop shift unshift splice slice concat join reverse sort indexOf lastIndexOf includes find findIndex findLast findLastIndex filter map flatMap flat forEach some every reduce keys entries`; `sort` — з функцією порівняння чи без |
| `RegExp`, `Map`, `Set`, помилки | `test exec source flags lastIndex`; `get set has delete clear size keys values entries forEach`; `name message` (без `stack`) |
| Виклики інструментів | `tools.<name>(input)` і `tools["<name>"](input)` — §01_03 |
| Обгортки Code Mode | `` $`…` `` і `$(command, timeoutMs?)` → виклик Bash; `file(path).text()`, `.lines()`, `.json()` → виклик Read — §01_03 |
| Вивід | `log(...)`, `console.log(...)` — рядок журналу (§02_07); `preview(value, n = PREVIEW_CHARS)` — рядок з першими `n` символами подання значення і `…`, коли подання обрізано |

`matchAll`, `keys`, `values` і `entries` дають у мові плану масиви, а не ітератори.

Поза мовою явно: класи, генератори й `yield`, `this`, `super`, `import` і `export`, `var`, мітки, `with`, `eval`, `Function`, геттери й сеттери, бітові оператори й зсуви, оператор кома, `void`, `Symbol`, `Proxy`, `Reflect`, `Date`, таймери, `fetch`, `require`, `process`; обгортки Code Mode `edit`, `write`, `sleep`, `searchTools`, `describeTool`, `running`; методи `$`-обіцянки `cwd` і `env`. Файли змінюють `tools.Edit` і `tools.Write`.

### 01_03. Значення викликів  {#SP_NEXT_01_03}

**CallValue** — значення, яке дає `tools.<name>(…)`, `` $`…` `` чи метод FileValue: виклик, поставлений у чергу виконання (§02_06). Виклик починається в момент обчислення виразу, а не в момент `await` ([DEC_05](./next_steps.sp.md#SP_NEXT_DEC_05)). Підсумок виклику — значення чи помилку — дає квитанція його кроку (§02_05).

**TaskValue** — значення, яке дає виклик `async function` чи async-стрілки або `Promise.all` ([DEC_17](./next_steps.sp.md#SP_NEXT_DEC_17)). Виклик async-функції виконує її тіло одразу, до першого `await` чи до кінця (будь-який `await` віддає керування, §02_06), і дає TaskValue; той, хто кликав, іде далі. Почата функція — задача інтерпретатора (§02_06). TaskValue функції отримує підсумком те, що функція повернула, або помилку, яку вона кинула; функція, що повертає CallValue чи TaskValue, завершує своє TaskValue підсумком цього значення, як JavaScript переймає повернену обіцянку. Задача верхнього рівня так само переймає незавершене значення, яке дає `return` чи остання інструкція-вираз: `return tools.X({})` дає в RETURNED Receipt, а помилка, яку так отримує верхній рівень, — помилка скрипта (§02_06). `Promise.all(list)` дає TaskValue, що завершується масивом підсумків у порядку списку, коли всі елементи мають підсумок, або помилкою, щойно її отримав елемент; елемент, що не є CallValue чи TaskValue, іде в масив як є. Якщо в момент виклику `Promise.all` якісь елементи вже мають помилку, TaskValue отримує першу з них за порядком списку; `Promise.all([])` дає TaskValue, уже завершене з `[]`. Так `await Promise.all(files.map(async f => tools.Read({ file_path: f })))` дає масив Receipt, як у `REPL`.

Незавершене значення — CallValue чи TaskValue без підсумку. `await` CallValue чи TaskValue дає його значення або кидає його помилку, коли той має підсумок; `await` будь-якого іншого значення дає саме це значення.

**Receipt** — підсумок `tools.<name>(input)`:

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `text` | string | yes | — | кінці рядків `\n` | Результат так, як його читає модель: `text` результату `tool.call`, а без нього — `result`, коли той рядок, інакше JSON поля `result` |
| `isError` | bool | yes | — | — | Інструмент повернув власну помилку (вердикт кроку `allow`, [§02_05](./next_steps.hooks.sp.md#SP_NEXT_02_05)). Помилка не кидається: рішення за скриптом. Результат з помилкою при вердикті `ask`, `deny` чи null у скрипт не приходить, а зупиняє план, навіть коли людина схвалила крок ([DEC_18](./next_steps.sp.md#SP_NEXT_DEC_18)) |
| `result` | JsonValue \| null | yes | — | — | Поле `result` результату `tool.call`: структурований результат інструмента, а для помилки — рядок `Error: …`; поля немає — null |

**ShellOutput** — підсумок `` $`…` ``:

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `stdout` | string | yes | — | кінці рядків `\n`; рядок статусу виходу прибрано | Стандартний вивід, за ним потік помилок, як їх дав хост; Code Mode теж зливає потоки |
| `exitCode` | int \| null | yes | — | — | Для результату без помилки — 1, коли `returnCodeInterpretation` — непорожній рядок (вихід, який хост протлумачив як не помилку: `grep` без збігів, зонд P1), інакше 0; для результату з помилкою — число з рядка статусу виходу `Exit code <n>` (ExitStatus, [§02_05](./next_steps.hooks.sp.md#SP_NEXT_02_05)); рядка немає — null |
| `text()` | → string | — | — | — | `stdout` без кінцевих переносів рядка |
| `lines()` | → list<string> | — | — | — | `text()`, розбитий за `\n`; порожній `text()` — порожній список |
| `json()` | → значення | — | — | — | `JSON.parse(stdout)`; неправильний JSON — `SyntaxError` |

`$`-обіцянка до `await` має методи `nothrow()` (ненульовий вихід кроку з вердиктом `allow` не кидає; крок з вердиктом `ask`, `deny` чи null, що не вдався, зупиняє план і з `nothrow()`, [DEC_18](./next_steps.sp.md#SP_NEXT_DEC_18)), `timeout(ms)` (поле `timeout` виклику Bash; ціле від 1 до BASH_MAX_TIMEOUT_MS), `quiet()` (нічого не змінює, є для сумісності з Code Mode), а також `text()`, `lines()` і `json()`, кожен з яких дає обіцянку відповідного значення. Інтерпольоване значення шаблону стає одним словом оболонки в одинарних лапках (лапка всередині — `'\''`), масив — окремим словом на кожен елемент, об'єкт `{ raw: s }` — рядком `s` без лапок. Рядок `$(command, timeoutMs?)` іде в Bash як є. Без `timeout` діє типовий тайм-аут інструмента Bash.

**ShellError** — помилка `` $`…` `` з ненульовим виходом без `nothrow()` у кроці з вердиктом `allow` (інакше — зупинка, [DEC_18](./next_steps.sp.md#SP_NEXT_DEC_18)): `name` = `ShellError`, `message` = `command failed with exit code <n>` (для null — `command failed`), `stdout`, `exitCode`. Вихід 1, коли останній простий виклик команди починається з `grep`, `egrep`, `fgrep`, `rg`, `find`, `diff`, `test`, `[`, `git diff` чи `git grep`, — підсумок, а не помилка, як у Code Mode. Вихід 1 простого `grep` хост і сам віддає без помилки (зонд P1). Результат без помилки ShellError не дає ніколи, зокрема з `exitCode` 1 за `returnCodeInterpretation`.

**FileValue** — значення `file(path)`. Сам `file(path)` нічого не кличе, кличуть його методи. `text()` робить один виклик Read з `file_path` = `path` (відносний шлях — від кореня проєкту сесії) і дає вміст файла без номерів рядків, з кінцями рядків `\n` (`result.file.content`, [§02_05](./next_steps.hooks.sp.md#SP_NEXT_02_05)). Якщо хост повернув не весь файл (`startLine` ≠ 1 чи `numLines` ≠ `totalLines`), це помилка `RangeError: file(path).text() got part of the file; use tools.Read with offset and limit`. Результат Read з помилкою — `Error` з текстом результату, коли вердикт кроку `allow`; при іншому вердикті — зупинка ([DEC_18](./next_steps.sp.md#SP_NEXT_DEC_18)). `lines()` і `json()` працюють над `text()`, як у ShellOutput.

## 02. Contracts

### 02_06. Interpreter: Advance  {#SP_NEXT_02_06}

> Implements: [C_NEXT_03_03](./next_steps.concept.md#C_NEXT_03_03), [C_NEXT_DEC_12](./next_steps.concept.md#C_NEXT_DEC_12)

Purpose: виконати скрипт від точки зупинки до наступного виклику, що чекає кроку, або до кінця.

```
FUNCTION Advance(run):
    LOOP:                                                 // during Advance every unsettled call is in run.queue (run.current is null)
        run the ready tasks of run.interp until no task is ready, the top-level task throws (or its adopted value gets an error),
            a call is created over the cap, or a slice limit is hit (operations > SLICE_OPS, wall time > SLICE_MS)
        IF a slice limit: RETURN Finish(run, limit-slice after the last settled call, or with no place)
        IF a call c was created while run.calls + len(run.queue) = MAX_CALLS: RETURN Finish(run, limit-calls before c)
        IF the script threw: run.queue → DROPPED; RETURN Finish(run, threw)   // queued calls never run
        IF run.queue is not empty: BREAK                  // the script, or its end, waits for a call
        IF the top-level task ended: RETURN Finish(run, ended)                // tasks that wait on each other are dropped; a still pending adopted value returns undefined
        the top-level task's await throws WAIT_CYCLE; the task becomes ready  // the script may catch it
    c = head of run.queue
    IF now − run.startedAt > PLAN_TOTAL_MS: RETURN Finish(run, limit-total before c)
    IF c.tool = plan tool: RETURN Finish(run, nested before c)
    IF c.tool is not in the session's tool list: RETURN Finish(run, refused(NO_TOOL) before c)
    v = Preflight(c)                                      // $.tool.check: runs nothing
    IF v.decision = "deny": RETURN Finish(run, refused(REFUSED_CHECK(v.reason)) before c)
    run.state = waiting
    RETURN waiting
```

Черга. Обчислення `tools.<name>(input)`, `` $`…` `` чи методу FileValue перевіряє аргументи (§03_02), будує StepCall з наступним `no` (для DESC_TOOLS — з полем опису мода, [§02_04](./next_steps.hooks.sp.md#SP_NEXT_02_04)), ставить його в кінець `run.queue` і дає CallValue. Кроки віддаються з голови черги по одному, у порядку створення. `await` віддає керування: задача стає в кінець черги готових задач одразу, коли значення не є незавершеним, а інакше — коли незавершене значення отримає підсумок. Створення виклику, коли `calls + len(queue)` уже дорівнює MAX_CALLS, зупиняє план (`limit-calls`, `before call {no}`), тож черга не росте понад межу. Кінець скрипта чекає всіх викликів, які скрипт почав ([DEC_05](./next_steps.sp.md#SP_NEXT_DEC_05)), і всіх задач. Очікуване значення — те, яке до кінця плану чекав `await`, яке стоїть у списку `Promise.all` чи яке повернула функція; помилки решти значень Finish називає в `unawaited`: виклику — текстом UNAWAITED, TaskValue — текстом UNAWAITED_TASK. Помилка скрипта не чекає: виклики черги, ще не віддані кроком, не виконуються й названі в DROPPED.

Задачі й залежні ([DEC_17](./next_steps.sp.md#SP_NEXT_DEC_17)). Верхній рівень скрипта — перша задача; кожен виклик async-функції — нова задача з власним стеком кадрів. Кожне незавершене значення тримає список залежних у порядку, в якому вони стали залежними: задачі, що його чекають, TaskValue `Promise.all`, у списку яких воно стоїть, і TaskValue функцій, що його повернули. Коли значення отримує підсумок (квитанція виклику, кінець задачі, `Promise.all`, переймання), мод проходить його залежних по порядку в ту саму мить: задача стає в кінець черги готових задач; TaskValue `Promise.all` записує елемент і завершується, коли настав його час; TaskValue, що переймає, отримує той самий підсумок. Кожне так завершене значення проходить своїх залежних тим самим правилом одразу, до наступного залежного попереднього значення; значення, що вже має підсумок, другого не отримує.

Інтерпретатор виконує готові задачі по черзі, у межах того самого зрізу й тих самих лічильників (операції, час). Це власне детерміноване правило мода: JavaScript витрачає додаткові кроки задач на `Promise.all` і на переймання, а мод — ні, тож порядок викликів, які різні задачі створюють між двома квитанціями, може відрізнятися від JavaScript; скрипт, якому потрібен порядок викликів між функціями, задає його через `await`. Стан `waiting` настає, коли готових задач немає, а голова черги чекає кроку. «Помилка скрипта» — помилка задачі верхнього рівня, яку скрипт не зловив, зокрема помилка значення, яке вона переймає (§01_03); помилка іншої задачі стає підсумком її TaskValue.

Взаємне очікування. Коли готових задач немає, а черга порожня (під час Advance кожен незавершений виклик стоїть у черзі), задачі, що не завершилися, чекають одна одну. Якщо задача верхнього рівня не завершилася, її `await` кидає WAIT_CYCLE ([§01_06](./next_steps.sp.md#SP_NEXT_01_06), §03_02), і задача стає готовою: скрипт може зловити помилку. Якщо завершилася, план закінчується (`ended`), задачі, що чекають, відкидаються, а незавершене значення, яке переймає верхній рівень, дає повернене `undefined`.

Перевірка наперед. Спершу мод шукає ім'я інструмента в переліку інструментів сесії (`$.tool.list()`): імені немає — зупинка `refused` з NO_TOOL. Перелік належить сесії, тож обмеженого набору інструментів субагента мод не бачить. Кроку з іменем, якого немає в сесії, мод не віддає; зонд P3 віддав такий крок сам, і хост відхилив його помилкою `No such tool available` без хуків `tool.call`. Так, імовірно, хост відхилить і інструмент поза набором субагента (не перевірено) чи ім'я, що зникло між перевіркою наперед і кроком; тоді план зупиняється з `lost` ([§02_04](./next_steps.hooks.sp.md#SP_NEXT_02_04)). Відкладений інструмент, якого модель ще не завантажила, є в переліку (без позначки відкладеного), і його крок виконується (зонд P3). Далі Preflight кличе `$.tool.check` з інструментом і входом виклику, нічого не виконуючи. Це запит плагіна: без `agentId`, з походженням плагіна й без хуків PreToolUse людини (типи хоста 2.1.347), тож заборону хука людини він не бачить — її дасть крок. Збій виклику або відповідь невідомої форми мод читає як `ask`: крок іде, а хост вирішує сам під час виклику ([DEC_07](./next_steps.sp.md#SP_NEXT_DEC_07)). Ім'я, якого немає в сесії, `$.tool.check` не судить, а кидає виняток (`no tool named "<name>" in this session`), тому перелік перевіряється першим. Вердикт запиту збігається з вердиктом ядра на крок з тим самим входом (режим acceptEdits — головний хід і субагент, зонд P3; режим auto — головний хід, зонд P12; `default` не перевірено), а запит з хуків `tool.run` і `tool.call` мода триває 1–12 мс.

Помилки під час виконання — `TypeError`, `ReferenceError`, `RangeError` (зокрема межі MAX_STRING_CHARS, MAX_ITEMS і MAX_DEPTH), `SyntaxError` з `JSON.parse`, ShellError і `Error` з FileValue кроку з вердиктом `allow`, будь-яке значення, кинуте `throw`, — скрипт ловить через `try`/`catch`. Зупинку (StopReason) скрипт не ловить: його `catch` і `finally` не виконуються ([DEC_03](./next_steps.sp.md#SP_NEXT_DEC_03)).

Finish(run, outcome) видаляє `runs[run.agent]` і віддає outcome з місцем для ReturnText. Номер рядка в THREW і THREW_VALUE — рядок інструкції, що кинула значення, а для помилки, яку верхній рівень переймає, — рядок того `return` чи останньої інструкції-виразу; в UNAWAITED_TASK — рядок виразу, що створив TaskValue (виклик async-функції чи `Promise.all`; для функції, яку викликав вбудований метод, — рядок виклику цього методу).

InterpreterState — призупинене виконання скрипта: задачі, кожна зі стеком кадрів функцій з їхніми змінними й точкою зупинки (вираз `await` або кінець скрипта, що чекає почавших викликів і задач), черга готових задач, списки залежних незавершених значень і лічильники зрізу (операції, час). Живе лише в пам'яті модуля й не серіалізується ([DEC_15](./next_steps.sp.md#SP_NEXT_DEC_15)).

### 02_11. Навичка `next-steps:writing-plans`  {#SP_NEXT_02_11}

> Implements: [C_NEXT_03_07](./next_steps.concept.md#C_NEXT_03_07)

Purpose: дати агентові можливість і приклади; коли писати план, вирішує агент.

Файл `skills/writing-plans/SKILL.md` мода: опис до 250 символів, файл до 9 000 символів, як у навичок інших модів. Зміст (за C_NEXT_03_07):

- коли план окупається й коли ні;
- мова плану стисло (§01_02) і кожна відмінність від `REPL`: підсумок `tools.<name>` — Receipt; `edit`, `write`, `sleep`, `searchTools`, `describeTool`, `running` немає; `$` без `cwd` і `env`, а ShellOutput — без окремого `stderr`, `output`, `truncated` і `running`; у Bash без `timeout` діє типовий тайм-аут інструмента; `console.log`, як і `log`, іде в повернений текст (у `REPL` вивід `console` моделі не доходить); відносний шлях `file()` — від кореня проєкту, а не від робочої теки; `file().text()` на неповному файлі кидає помилку; `matchAll`, `keys`, `values`, `entries` дають масиви; порядок викликів, які різні async-функції створюють між двома квитанціями, може відрізнятися від `REPL` (§02_06), тож потрібний порядок задає `await`; функції, що чекають одна одну, кидають помилку, а не висять; помилка кроку, який питав людину, мав заборону чи не мав вердикту мода, зупиняє план навіть після «так» людини: `nothrow()` і `catch` охоплюють лише кроки, що пройшли без питання;
- як виглядають кроки мода й де повернене;
- що відмова кроку, помилка кроку з вердиктом, що не `allow` (після питання дозволу, заборони чи без вердикту), чи межа зупиняє план повз `catch`, а зупинка без тексту (повідомлення людини, кінець ходу, кінець чи помилка скрипта після квитанції, яку мод прочитав з рядків розмови, бо плагін вище відповів на виклик сам) лишає в розмові лише кроки, що відбулися;
- дозвіл: у режимі auto класифікатор судить план цілком, тож скрипт не має обходити правила людини; той самий план класифікатор може заборонити в одному прогоні й дозволити в іншому, а заборонений план нічого не виконав; кожен крок проходить правила під іменем свого інструмента;
- іменовані значення: посилання на приховане значення пишуть подвоєною позначкою (`※※name`), тоді в скрипті лишається одинарна, і `named-values` розгортає її вже у виклику кроку ([DEC_09](./next_steps.sp.md#SP_NEXT_DEC_09));
- ціна: виграш — затримка й кількість запитів, а не токени;
- Code Mode: агент, що має `REPL`, пише той самий скрипт для `REPL`; агентові, що вже кликав `REPL`, `plan` відмовляє ([§02_09](./next_steps.hooks.sp.md#SP_NEXT_02_09)).

Приклади, кожен до 15 рядків: ланцюжок «збірка → тести», що повертає лише хвіст виводу при невдачі; та сама правка в кількох файлах (`tools.Grep` → `tools.Read` → `tools.Edit`); фільтр виводу пошуку; перевірка після дії. Тест `tests/skill-check.sh` перевіряє межі навички й те, що кожна обгортка й кожне глобальне ім'я з прикладів є в таблиці §01_02.

## 03. Validation Rules

### 03_01. Скрипт  {#SP_NEXT_03_01}

CheckScript перевіряє правила 1 і 2 по порядку, а правила 3 і 4 — одним проходом розбору; перше правило, що не виконалося, дає відмову, а з правил 3 і 4 — перша за текстом невдача:

1. PLAN_EMPTY — `script` відсутній, не рядок або порожній після обрізання пробілів.
2. PLAN_TOO_LONG — більше за MAX_SCRIPT_CHARS кодових точок.
3. PLAN_SYNTAX — лексика чи граматика підмножини не розбирається, зокрема `await` у функції, що не є `async` (на верхньому рівні й в async-функціях `await` дозволено, як у JavaScript); рядок і стовпець рахуються від 1.
4. PLAN_UNSUPPORTED — перша за текстом синтаксична конструкція поза §01_02: `class`, `function*`, `yield`, `import`, `export`, `var`, `with`, `this`, `super`, `void`, мітка, геттер чи сеттер, бітовий оператор чи зсув, оператор кома, `new` з іменем поза переліком.

Розбір читає граматику JavaScript настільки, щоб назвати конструкцію правила 4. Тож у `class A {}` невдача — PLAN_UNSUPPORTED на `class`, а в скрипті, де синтаксична помилка стоїть раніше за таку конструкцію, — PLAN_SYNTAX.

Глобальні імена й методи перевіряються під час виконання, бо видно їх лише за значенням (§03_02).

### 03_02. Значення під час виконання  {#SP_NEXT_03_02}

| Що | Правило | Порушення |
|----|---------|-----------|
| вхід `tools.<name>` | звичайний об'єкт; значення — рядки, скінченні числа, булеві, `null`, масиви й об'єкти з таких значень | `TypeError: tools.<name> takes a plain object of JSON values` |
| ім'я інструмента | рядок | `TypeError`; імені немає в переліку інструментів сесії — зупинка `refused` з NO_TOOL перед викликом (§02_06) |
| `$` | шаблон або рядок команди | `TypeError` |
| `timeoutMs`, `timeout(ms)` | ціле від 1 до BASH_MAX_TIMEOUT_MS | `RangeError` |
| `file(path)` | непорожній рядок | `TypeError` |
| ім'я чи метод на значенні мови | є в §01_02 | `ReferenceError` чи `TypeError`: `<name> is not in the plan language` |
| рядок, масив, `Map`, `Set` | MAX_STRING_CHARS, MAX_ITEMS | `RangeError` |
| вкладеність функцій | MAX_DEPTH | `RangeError: the plan's calls nest deeper than {MAX_DEPTH}` |
| задачі чекають одна одну (§02_06) | — | `Error` з текстом WAIT_CYCLE ([§01_06](./next_steps.sp.md#SP_NEXT_01_06)) в `await` задачі верхнього рівня |

## Changelog

| Date | Change |
|------|--------|
| 2026-12-18 | Поділ набору SP_NEXT за `soft_split`: розділи перенесено з [парасольки](./next_steps.sp.md) дослівно, якорі без змін |
| 2026-12-18 | Рецензія, раунд 1: межа черги й DROPPED (§02_06); NO_TOOL і запит плагіна в перевірці наперед; InterpreterState; ітераторні методи — масиви; `egrep`, `fgrep` у винятку виходу 1; відмінності від `REPL` і заборона плану в навичці (§02_11) |
| 2026-12-18 | Рецензія, раунд 2: REFUSED_CHECK у перевірці наперед; поле опису для DESC_TOOLS у черзі; зупинка без тексту після квитанції з рядків розмови й Code Mode агента в навичці (§02_11) |
| 2026-12-18 | Прогалина, знайдена фазою плану: що дає виклик async-функції — TaskValue (§01_03), задачі інтерпретатора (§02_06), `await` поза async-функцією — PLAN_SYNTAX (§03_01); [DEC_17](./next_steps.sp.md#SP_NEXT_DEC_17) — розробник |
| 2026-12-18 | Рецензія плану PL_NEXT, раунд 1: повернене незавершене значення переймається, `Promise.all` — TaskValue з відхиленням першою за часом помилкою (§01_03); `await` — крок черги готових задач, порядок задач, взаємне очікування WAIT_CYCLE (§02_06, §03_02); рядок UNAWAITED_TASK; порядок правил 3 і 4 (§03_01); відмінності від `REPL` (§02_11) |
| 2026-12-18 | Рецензія плану PL_NEXT, раунд 2: `await` віддає керування завжди (§01_03 узгоджено з §02_06); TaskValue `Promise.all`, переймання верхнім рівнем; залежні незавершених значень і власне детерміноване правило порядку замість твердження про порядок JavaScript (§02_06, §02_11); очікуване значення й рядок UNAWAITED_TASK; Advance — цикл із перевіркою помилки перед взаємним очікуванням |
| 2026-12-18 | Рецензія плану PL_NEXT, раунд 3: без твердження про збіг порядку з JavaScript (§02_06, §02_11); помилка значення, яке переймає верхній рівень, — помилка скрипта з рядком `return` чи останньої інструкції-виразу; незавершене перейняте значення — `undefined`; залежні проходяться одразу, повторного підсумку немає; рядок UNAWAITED_TASK для функції, яку викликав вбудований метод |
| 2026-12-18 | Фаза 1 PL_NEXT, зонди P1–P3: Receipt — `text` з рядкового `result`, `isError` лише при вердикті `allow`, `result` для помилки (§01_03); ExitStatus `Exit code <n>`, `grep` з виходом 1 у хоста (§01_03); FileValue — `result.file` (§01_03); перевірка наперед: виняток для імені поза сесією, відкладені інструменти, той самий вердикт (§02_06) |
| 2026-12-18 | Рецензія фази 1 PL_NEXT, раунд 1 ([DEC_18](./next_steps.sp.md#SP_NEXT_DEC_18)): Receipt `isError`, `nothrow()`, ShellError, FileValue і помилки під час виконання — лише для кроку з вердиктом `allow`, інакше зупинка (§01_03, §02_06); навичка — відмінність від `REPL` і зупинка (§02_11); `exitCode` 1 для результату з `returnCodeInterpretation`; перевірка наперед — ім'я поза сесією й режими рівності вердиктів (P3, P12) |
| 2026-12-18 | Рецензія фази 1 PL_NEXT, раунд 2: `exitCode` за непорожнім `returnCodeInterpretation`, ShellError лише для результату з помилкою (§01_03); перевірка наперед — ім'я поза сесією як спостереження зонда, `lost` — для субагента й зниклого імені (§02_06) |
