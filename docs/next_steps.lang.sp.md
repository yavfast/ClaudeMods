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

**Значення:** `undefined`, `null`, булеві, числа подвійної точності, рядки, масиви, звичайні об'єкти, функції скрипта, регулярні вирази, `Map`, `Set`, помилки (`Error`, `TypeError`, `RangeError`, `SyntaxError`, `ReferenceError`, ShellError), значення виклику CallValue (§01_03), FileValue.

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

**CallValue** — значення, яке дає `tools.<name>(…)`, `` $`…` `` чи метод FileValue: виклик, поставлений у чергу виконання (§02_06). Виклик починається в момент обчислення виразу, а не в момент `await` ([DEC_05](./next_steps.sp.md#SP_NEXT_DEC_05)). `await` дає підсумок виклику або кидає його помилку. `Promise.all(list)` дає масив підсумків у порядку списку або кидає першу за порядком списку помилку; елемент списку, що не є CallValue, іде в масив як є.

**Receipt** — підсумок `tools.<name>(input)`:

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `text` | string | yes | — | кінці рядків `\n` | Результат так, як його читає модель: `text` результату `tool.call`, а без нього — JSON поля `result` |
| `isError` | bool | yes | — | — | Інструмент повернув власну помилку. Помилка не кидається: рішення за скриптом |
| `result` | JsonValue \| null | yes | — | — | Структурований результат, коли хост його дає; інакше null |

**ShellOutput** — підсумок `` $`…` ``:

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `stdout` | string | yes | — | кінці рядків `\n`; рядок статусу виходу прибрано | Стандартний вивід, за ним потік помилок, як їх дав хост; Code Mode теж зливає потоки |
| `exitCode` | int \| null | yes | — | — | 0 для результату без помилки; для результату з помилкою — число з рядка статусу виходу (ExitStatus, §02_05); рядка немає — null |
| `text()` | → string | — | — | — | `stdout` без кінцевих переносів рядка |
| `lines()` | → list<string> | — | — | — | `text()`, розбитий за `\n`; порожній `text()` — порожній список |
| `json()` | → значення | — | — | — | `JSON.parse(stdout)`; неправильний JSON — `SyntaxError` |

`$`-обіцянка до `await` має методи `nothrow()` (ненульовий вихід не кидає), `timeout(ms)` (поле `timeout` виклику Bash; ціле від 1 до BASH_MAX_TIMEOUT_MS), `quiet()` (нічого не змінює, є для сумісності з Code Mode), а також `text()`, `lines()` і `json()`, кожен з яких дає обіцянку відповідного значення. Інтерпольоване значення шаблону стає одним словом оболонки в одинарних лапках (лапка всередині — `'\''`), масив — окремим словом на кожен елемент, об'єкт `{ raw: s }` — рядком `s` без лапок. Рядок `$(command, timeoutMs?)` іде в Bash як є. Без `timeout` діє типовий тайм-аут інструмента Bash.

**ShellError** — помилка `` $`…` `` з ненульовим виходом без `nothrow()`: `name` = `ShellError`, `message` = `command failed with exit code <n>` (для null — `command failed`), `stdout`, `exitCode`. Вихід 1, коли останній простий виклик команди починається з `grep`, `egrep`, `fgrep`, `rg`, `find`, `diff`, `test`, `[`, `git diff` чи `git grep`, — підсумок, а не помилка, як у Code Mode.

**FileValue** — значення `file(path)`. Сам `file(path)` нічого не кличе, кличуть його методи. `text()` робить один виклик Read з `file_path` = `path` (відносний шлях — від кореня проєкту сесії) і дає вміст файла без номерів рядків, з кінцями рядків `\n`. Якщо хост повернув не весь файл, це помилка `RangeError: file(path).text() got part of the file; use tools.Read with offset and limit`. Результат Read з помилкою — `Error` з текстом результату. `lines()` і `json()` працюють над `text()`, як у ShellOutput.

## 02. Contracts

### 02_06. Interpreter: Advance  {#SP_NEXT_02_06}

> Implements: [C_NEXT_03_03](./next_steps.concept.md#C_NEXT_03_03), [C_NEXT_DEC_12](./next_steps.concept.md#C_NEXT_DEC_12)

Purpose: виконати скрипт від точки зупинки до наступного виклику, що чекає кроку, або до кінця.

```
FUNCTION Advance(run):
    run the interpreter from run.interp until the script awaits an unsettled call, ends, throws,
        creates a call over the cap, or hits a slice limit (operations > SLICE_OPS, wall time > SLICE_MS)
    IF a slice limit: RETURN Finish(run, limit-slice after the last settled call, or with no place)
    IF a call c was created while run.calls + len(run.queue) = MAX_CALLS: RETURN Finish(run, limit-calls before c)
    IF the script threw: run.queue → DROPPED; RETURN Finish(run, threw)       // queued calls never run
    IF the script ended AND run.queue is empty AND no started call is unsettled: RETURN Finish(run, ended)
    c = head of run.queue                                 // the script waits, or its end waits for started calls
    IF now − run.startedAt > PLAN_TOTAL_MS: RETURN Finish(run, limit-total before c)
    IF c.tool = plan tool: RETURN Finish(run, nested before c)
    IF c.tool is not in the session's tool list: RETURN Finish(run, refused(NO_TOOL) before c)
    v = Preflight(c)                                      // $.tool.check: runs nothing
    IF v.decision = "deny": RETURN Finish(run, refused(REFUSED_CHECK(v.reason)) before c)
    run.state = waiting
    RETURN waiting
```

Черга. Обчислення `tools.<name>(input)`, `` $`…` `` чи методу FileValue перевіряє аргументи (§03_02), будує StepCall з наступним `no` (для DESC_TOOLS — з полем опису мода, [§02_04](./next_steps.sp.md#SP_NEXT_02_04)), ставить його в кінець `run.queue` і дає CallValue. Кроки віддаються з голови черги по одному, у порядку створення. `await` значення, що вже має підсумок, іде далі без зупинки; `await` незавершеного виклику зупиняє скрипт. Створення виклику, коли `calls + len(queue)` уже дорівнює MAX_CALLS, зупиняє план (`limit-calls`, `before call {no}`), тож черга не росте понад межу. Кінець скрипта чекає всіх викликів, які скрипт почав ([DEC_05](./next_steps.sp.md#SP_NEXT_DEC_05)); відхилення виклику, якого скрипт не чекав, іде в `unawaited`. Помилка скрипта не чекає: виклики черги, ще не віддані кроком, не виконуються й названі в DROPPED.

Перевірка наперед. Спершу мод шукає ім'я інструмента в переліку інструментів сесії (`$.tool.list()`): імені немає — зупинка `refused` з NO_TOOL. Перелік належить сесії, тож обмеженого набору інструментів субагента мод не бачить: такий виклик хост відхиляє на кроці (§02_05). Далі Preflight кличе `$.tool.check` з інструментом і входом виклику, нічого не виконуючи. Це запит плагіна: без `agentId`, з походженням плагіна й без хуків PreToolUse людини (типи хоста 2.1.347), тож заборону хука людини він не бачить — її дасть крок. Збій виклику або відповідь невідомої форми мод читає як `ask`: крок іде, а хост вирішує сам під час виклику ([DEC_07](./next_steps.sp.md#SP_NEXT_DEC_07)). Чи збігається вердикт запиту з вердиктом кроку, встановлює зонд P3.

Помилки під час виконання — `TypeError`, `ReferenceError`, `RangeError` (зокрема межі MAX_STRING_CHARS, MAX_ITEMS і MAX_DEPTH), `SyntaxError` з `JSON.parse`, ShellError, `Error` з FileValue і будь-яке значення, кинуте `throw`, — скрипт ловить через `try`/`catch`. Зупинку (StopReason) скрипт не ловить: його `catch` і `finally` не виконуються ([DEC_03](./next_steps.sp.md#SP_NEXT_DEC_03)).

Finish(run, outcome) видаляє `runs[run.agent]` і віддає outcome з місцем для ReturnText. Номер рядка в THREW і THREW_VALUE — рядок інструкції, що кинула значення.

InterpreterState — призупинене виконання скрипта: стек кадрів функцій з їхніми змінними, точка зупинки (вираз `await` або кінець скрипта, що чекає почавших викликів) і лічильники зрізу (операції, час). Живе лише в пам'яті модуля й не серіалізується ([DEC_15](./next_steps.sp.md#SP_NEXT_DEC_15)).

### 02_11. Навичка `next-steps:writing-plans`  {#SP_NEXT_02_11}

> Implements: [C_NEXT_03_07](./next_steps.concept.md#C_NEXT_03_07)

Purpose: дати агентові можливість і приклади; коли писати план, вирішує агент.

Файл `skills/writing-plans/SKILL.md` мода: опис до 250 символів, файл до 9 000 символів, як у навичок інших модів. Зміст (за C_NEXT_03_07):

- коли план окупається й коли ні;
- мова плану стисло (§01_02) і кожна відмінність від `REPL`: підсумок `tools.<name>` — Receipt; `edit`, `write`, `sleep`, `searchTools`, `describeTool`, `running` немає; `$` без `cwd` і `env`, а ShellOutput — без окремого `stderr`, `output`, `truncated` і `running`; у Bash без `timeout` діє типовий тайм-аут інструмента; `console.log`, як і `log`, іде в повернений текст (у `REPL` вивід `console` моделі не доходить); відносний шлях `file()` — від кореня проєкту, а не від робочої теки; `file().text()` на неповному файлі кидає помилку; `matchAll`, `keys`, `values`, `entries` дають масиви;
- як виглядають кроки мода й де повернене;
- що відмова кроку чи межа зупиняє план повз `catch`, а зупинка без тексту (повідомлення людини, кінець ходу, кінець чи помилка скрипта після квитанції, яку мод прочитав з рядків розмови, бо плагін вище відповів на виклик сам) лишає в розмові лише кроки, що відбулися;
- дозвіл: у режимі auto класифікатор судить план цілком, тож скрипт не має обходити правила людини; той самий план класифікатор може заборонити в одному прогоні й дозволити в іншому, а заборонений план нічого не виконав; кожен крок проходить правила під іменем свого інструмента;
- іменовані значення: посилання на приховане значення пишуть подвоєною позначкою (`※※name`), тоді в скрипті лишається одинарна, і `named-values` розгортає її вже у виклику кроку ([DEC_09](./next_steps.sp.md#SP_NEXT_DEC_09));
- ціна: виграш — затримка й кількість запитів, а не токени;
- Code Mode: агент, що має `REPL`, пише той самий скрипт для `REPL`; агентові, що вже кликав `REPL`, `plan` відмовляє ([§02_09](./next_steps.sp.md#SP_NEXT_02_09)).

Приклади, кожен до 15 рядків: ланцюжок «збірка → тести», що повертає лише хвіст виводу при невдачі; та сама правка в кількох файлах (`tools.Grep` → `tools.Read` → `tools.Edit`); фільтр виводу пошуку; перевірка після дії. Тест `tests/skill-check.sh` перевіряє межі навички й те, що кожна обгортка й кожне глобальне ім'я з прикладів є в таблиці §01_02.

## 03. Validation Rules

### 03_01. Скрипт  {#SP_NEXT_03_01}

CheckScript перевіряє правила по порядку, і перше правило, що не виконалося, дає відмову:

1. PLAN_EMPTY — `script` відсутній, не рядок або порожній після обрізання пробілів.
2. PLAN_TOO_LONG — більше за MAX_SCRIPT_CHARS кодових точок.
3. PLAN_SYNTAX — лексика чи граматика підмножини не розбирається; рядок і стовпець рахуються від 1.
4. PLAN_UNSUPPORTED — перша за текстом синтаксична конструкція поза §01_02: `class`, `function*`, `yield`, `import`, `export`, `var`, `with`, `this`, `super`, `void`, мітка, геттер чи сеттер, бітовий оператор чи зсув, оператор кома, `new` з іменем поза переліком.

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

## Changelog

| Date | Change |
|------|--------|
| 2026-12-18 | Поділ набору SP_NEXT за `soft_split`: розділи перенесено з [парасольки](./next_steps.sp.md) дослівно, якорі без змін |
| 2026-12-18 | Рецензія, раунд 1: межа черги й DROPPED (§02_06); NO_TOOL і запит плагіна в перевірці наперед; InterpreterState; ітераторні методи — масиви; `egrep`, `fgrep` у винятку виходу 1; відмінності від `REPL` і заборона плану в навичці (§02_11) |
| 2026-12-18 | Рецензія, раунд 2: REFUSED_CHECK у перевірці наперед; поле опису для DESC_TOOLS у черзі; зупинка без тексту після квитанції з рядків розмови й Code Mode агента в навичці (§02_11) |
