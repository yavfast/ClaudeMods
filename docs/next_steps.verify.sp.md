# Кроки плану агента без запиту до моделі — Specification: перевірка

> **Code:** SP_NEXT (дочірній файл набору)
> **Status:** active
> **Created:** 2026-12-18
> **Updated:** 2026-12-18
> **Umbrella:** [SP_NEXT](./next_steps.sp.md)
>
> §05_01–05_05 специфікації [SP_NEXT](./next_steps.sp.md): модульні тести контрактів, перевірка інваріантів, живі сценарії на sonnet, крайні випадки й зонди хоста P1–P11, якими починається план. Читати тому, хто пише план PL_NEXT, тести мода `next-steps` чи веде живі прогони.

## Contents

Розділи цього файлу (контракти, структури й рішення — у [парасольці](./next_steps.sp.md), мова плану й інтерпретатор — у [lang](./next_steps.lang.sp.md)):

- [05_01. Contract Tests](#SP_NEXT_05_01)
- [05_02. Invariant Verification](#SP_NEXT_05_02)
- [05_03. Integration Scenarios](#SP_NEXT_05_03)
- [05_04. Edge Cases](#SP_NEXT_05_04)
- [05_05. Зонди першої фази плану](#SP_NEXT_05_05)

## 05. Verification

### 05_01. Contract Tests  {#SP_NEXT_05_01}

| Contract | Scenario | Input | Expected outcome | Test |
|----------|----------|-------|------------------|------|
| RegisterPlan | будь-яка сесія | `session.start` | інструмент зареєстровано, схема з `maxLength` = MAX_SCRIPT_CHARS, без `isReadOnly` і `isConcurrencySafe` | unit |
| PlanCall | відмови | порожній, задовгий, синтаксична помилка, `class`, другий план; `class` перед пізнішою синтаксичною помилкою; синтаксична помилка перед `class` | PLAN_EMPTY, PLAN_TOO_LONG, PLAN_SYNTAX з рядком і стовпцем, PLAN_UNSUPPORTED, PLAN_BUSY; PLAN_UNSUPPORTED; PLAN_SYNTAX | unit, keep |
| PlanCall | скрипт без викликів | `return 1 + 1` | результат ENDED з `Returned:` і `2`, PlanRun немає | unit |
| PlanCall | перший виклик заборонено | перевірка наперед `deny` | STOPPED `before call 1`, PlanRun немає | unit |
| PlanCall | звичайний план | два виклики | ACCEPTED; PlanRun `waiting`, у черзі виклик 1 | unit |
| PermissionCheck | план у режимі auto, режим невідомий | вердикт ядра `ask` | `ask` без змін; у режимі auto ідентифікатор плану — у `judgedPlans` | unit |
| PermissionCheck | план у `acceptEdits` | `ask` | `allow`; `deny` лишається `deny` | unit |
| PermissionCheck | крок плану з `judged` у режимі auto | `ask`; `deny` | `allow`; `deny` | unit |
| PermissionCheck | крок плану без `judged` у режимі auto (план прийнято в `acceptEdits`) | `ask` | `ask` без змін | unit |
| PermissionCheck | план у режимі auto, ядро дозволило правилом людини | вердикт ядра `allow` з правилом | `allow` без змін; ідентифікатора немає в `judgedPlans`; кроки — вердикт ядра | unit |
| PermissionCheck | субагент з `permissionMode` | `agent.spawn` з `permissionMode: default`, сесія в auto, план субагента | план: `ask` → `allow`; крок: вердикт ядра | unit |
| PermissionCheck | крок у `default` | `ask` | `ask` без змін | unit |
| PermissionCheck | чужий виклик, збій хука на чужому виклику | — | `next(e)` | unit |
| ModStep | PlanRun `waiting` | `turn.step` | шматки text, tool, input, stop; `id` за форматом; `usage` null; `description` лише для DESC_TOOLS, вхід `TaskCreate` без змін | unit |
| ModStep | PlanRun `stepping`, квитанція до хука не дійшла | рядок результату без помилки; з помилкою; рядка немає | підсумок і наступний крок; `lost`; `lost` | unit |
| StepReceipt | ланцюжок | квитанція виклику 1 | підсумок у скрипті; результат без змін; виклик 2 в голові черги | unit |
| StepReceipt | відмова кроку | `{ deny }` | `deny` з реченням STOPPED `at call N`; PlanRun немає | unit |
| StepReceipt | кінець після квитанції | квитанція останнього виклику | `context` з ENDED і `Returned:` | unit |
| StepReceipt | ShellOutput | ненульовий вихід; `nothrow()`; вихід 1 від `grep` | ShellError; підсумок з `exitCode`; підсумок без помилки | unit, keep |
| StepReceipt | FileValue | вміст; помилка Read; частина файла | текст без номерів; `Error`; `RangeError` | unit |
| Advance | черга й `Promise.all` | три виклики без `await`, потім `Promise.all` | кроки 1, 2, 3 по порядку; масив підсумків | unit, keep |
| Advance | виклик без `await` | `tools.Write(…)` і кінець | крок іде; кінець чекає його квитанції (помилка інструмента лишається в Receipt, §01_03) | unit, keep |
| Advance | async-функції | `await Promise.all(['a', 'b'].map(async f => (await tools.Read({ file_path: f })).text.length))`; async-функція без `await`, що кидає; `await` у функції без `async` | кроки 1, 2 по порядку, масив довжин; кінець чекає задачу, рядок UNAWAITED_TASK; PLAN_SYNTAX | unit, keep |
| Advance | повернене незавершене значення й `Promise.all` як значення | `await Promise.all(xs.map(async f => tools.Read({ file_path: f })))`; `const all = Promise.all([tools.A({}), tools.B({})])`, далі інший код і `await all`; три `$`-виклики в `Promise.all`, другий з ненульовим виходом | масив Receipt; масив підсумків; відхилення ShellError виклику 2 одразу після його квитанції | unit, keep |
| Advance | верхній рівень переймає; неочікувані значення | `return tools.X({})`; останній вираз `tools.X({})`; `` $`false` `` без `await` не останньою інструкцією (далі `return 1`); `` Promise.all([$`false`]) `` без `await` у рядку 3, далі `return 1`; `` await Promise.all(files.map(async f => $`…`)) `` з ненульовим виходом; `` return Promise.all([$`false`, $`echo`]) ``; останній вираз `` $`false` `` | RETURNED з Receipt; RETURNED з Receipt; рядок UNAWAITED; рядок UNAWAITED_TASK з `line 3`; THREW (чи помилка в `catch`) без рядка UNAWAITED; THREW з рядком `return` і DROPPED з викликом 2; THREW з рядком цього виразу | unit, keep |
| Advance | порядок задач і взаємне очікування | `const p = (async () => { await 0; tools.Bash({ command: 'echo A' }) })(); tools.Bash({ command: 'echo B' }); await p`; дві задачі, що чекають одна одну, з `try` навколо `await` верхнього рівня | кроки B, потім A; `catch` отримав `Error: the plan's functions wait on each other` | unit, keep |
| Advance | межі | нескінченний цикл до першого виклику, зокрема в `try { … } finally { … }`; 60 викликів без `await` у циклі; виклик `plan` | STOPPED_BARE з `limit-slice`, `finally` не виконано; `limit-calls before call 51`, черга не довша за 50; `nested` | unit, keep |
| Advance | помилка при непорожній черзі | `tools.A({}); tools.B({}); throw new Error('x')` | THREW і DROPPED з викликами 1 і 2; кроків немає | unit, keep |
| Advance | інструмента немає | `await tools.Nope({})` | STOPPED `before call 1` з NO_TOOL | unit |
| Advance | зупинка повз `catch` | `try { await tools.X() } catch {}` з відмовою | `catch` і `finally` не виконано | unit, keep |
| Advance | помилки ловляться | `JSON.parse('x')` у `try` | `catch` отримав `SyntaxError` | unit, keep |
| ReturnText | обрізання й журнал | значення 30 000 символів, 300 рядків журналу; `throw 'x'`; UNAWAITED з текстом 1 000 символів | рядок CUT, `(100 more lines not shown)`, заголовок цілий; THREW_VALUE; текст UNAWAITED — PREVIEW_CHARS | unit |
| Stops | доставка людини чи іншої сесії | `queued_command` з рамкою STOP_FRAMES | `stop = person`; наступна точка зупиняє | unit |
| Stops | сповіщення задачі | `queued_command` з рамкою задачі | нічого | unit |
| Stops | кінець ходу, застарілий план | `turn.complete`; `movedAt` старший за STALE_RUN_MS | PlanRun немає | unit |
| CodeModeGate | живий сигнал | `tool.call` з матчером `{ tool: "REPL" }` від головного агента | головному — PLAN_CODE_MODE, його PlanRun, що йде, не зупинено; субагентові без `REPL` — ACCEPTED | unit |
| Годинник context-editor | крок без запиту | `{ stopReason: "tool_use", usage: null }` | AnsweredWithoutRequest = true; `tick` не викликано | unit (context-editor) |
| Годинник context-editor | запит упав, звичайний запит | `{ stopReason: null }`; `usage` не null | `tick`; `tick` і перевірка | unit (context-editor) |
| Навичка | межі й словник | `SKILL.md` | опис ≤ 250, файл ≤ 9 000; імена з прикладів — у §01_02 | `tests/skill-check.sh` |

### 05_02. Invariant Verification  {#SP_NEXT_05_02}

| Invariant | Verification method | Test |
|-----------|---------------------|------|
| Без PlanRun кожен хук мода пропускає подію без змін | подія кожного виду з порожнім станом; вихід дорівнює входу | unit |
| У агента не більше одного PlanRun | другий PlanCall під час першого | unit |
| Кожен крок мода несе STEP_MARK, а його `id` є в `stepIds` | перевірка шматків кроку | unit |
| Мод ніколи не віддає мислення | шматки кроку без `thinking` | unit |
| `calls + len(queue)` ≤ MAX_CALLS | скрипт з 60 викликами без `await` | unit |
| Зупинка не виконує `catch` і `finally` | лічильник у скрипті | unit |
| Мод нічого не пише на диск | порт файлів у тестах не має запису | unit |
| План у режимі auto не дозволяє мод; крок мод дозволяє лише в режимі auto й лише для плану з `judged` | таблиця режимів × вердиктів × `judged` | unit |

### 05_03. Integration Scenarios  {#SP_NEXT_05_03}

Живі прогони на `claude-sonnet-5-5`: stream-json, як у VS Code, і термінал під GNU screen для Code Mode й діалогів (CLAUDE.md, «Live testing»).

| Scenario | Preconditions | Steps | Expected result | Test |
|----------|---------------|-------|-----------------|------|
| S1 Ланцюжок | stream-json, режим `default`, правило людини дозволяє Bash | задача «збери й, якщо вдалося, запусти тести»; агент пише план | один запит на відповідь з планом; k кроків з рядками `msg_hook_`, нульовим обліком і STEP_MARK; повернене в `context` останнього кроку; наступна відповідь моделі спирається на нього | live |
| S2 Режим auto | stream-json, `auto`; правило `deny` людини на одну команду | план з кроками, що пишуть, і забороненим кроком; той самий план у кількох прогонах | класифікатор судить план; кроки, що пишуть, проходять з дозволом мода; заборонений крок — `deny` і STOPPED; план, який класифікатор заборонив, — PlanRun немає, модель читає відмову хоста | live |
| S3 Діалог людини | термінал, режим `default` | крок Bash без правила | людина бачить діалог кроку; «ні» — STOPPED `at call N` | live |
| S4 Субагент | stream-json | субагент загального призначення пише план | кроки в ході субагента без запиту ([C_NEXT_DEC_05](./next_steps.concept.md#C_NEXT_DEC_05)) | live |
| S5 Code Mode | термінал, змінна `1`, згода дана | сесія з задачею на ланцюжок | агент обирає `REPL` за описом `plan`; після виклику `REPL` `plan` відмовляє цьому агентові (PLAN_CODE_MODE); зонд P10 | live |
| S6 Повідомлення людини | термінал, план з довгими кроками | людина пише посеред плану | план зупинено; модель відповідає людині | live |
| S7 Годинник кешу | stream-json, план з кроками | хід з планом, телеметрія `context_list` | `lastRequestAt` — час останнього справжнього запиту | live |
| S8 Серія verify | однакові задачі | 6–10 прогонів з модом і без нього | затримка ходу, кількість запитів, довжина виходу кроку моделі після кроків мода, частота повторених моделлю кроків ([C_NEXT_DEC_06](./next_steps.concept.md#C_NEXT_DEC_06)) | live |

### 05_04. Edge Cases  {#SP_NEXT_05_04}

| Case | Input | Expected behavior | Test |
|------|-------|-------------------|------|
| Одна операція хоста триває довше за SLICE_MS (регулярний вираз з катастрофічним поверненням над довгим рядком) | `/(a+)+$/.test(long)` | межа спрацьовує лише після операції; посилення захисту відкладено до прототипу | unit (межа після операції) |
| Ім'я інструмента з дефісом; плагін вище відповідає на виклик сам | `tools["mcp__named-values__values"]({ op: "read", … })` — `named-values` відповідає на `list`, `read` і `guide` без `next` (plugin-hooks 170) | квитанцію мод бере з рядків розмови на наступному кроці (§02_04) | unit; live |
| Порожній `Promise.all` | `await Promise.all([])` | `[]` без кроку | unit |
| План у режимі плану | `mode = plan` | план — вердикт ядра (дозвіл мода хост ігнорує); кроки — вердикт ядра | unit (дозвіл) |
| Модель повторює крок мода | — | мод не забороняє; частоту міряє S8 | live (S8) |
| Два виклики `plan` в одній відповіді | — | другий — PLAN_BUSY | unit |
| `plan` разом з іншими викликами відповіді | — | кроки плану йдуть після всіх результатів відповіді | live (S1) |
| Скрипт кличе `AskUserQuestion` | — | крок іде; вердикт і діалог — хоста | live |
| `tools.Bash({ command, run_in_background: true })` | — | крок іде, як дає інструмент; ідентифікатор задачі — у Receipt | unit |
| Повернене з прихованим значенням | скрипт повертає розгорнуте значення | маскування залежить від порядку хуків двох плагінів рівня user: `named-values` маскує `context` (`hooks/mask.ts`), коли його `tool.call` стоїть вище за хук `next-steps`; живий прогін записує порядок; тригер [DEC_09](./next_steps.sp.md#SP_NEXT_DEC_09) | live |

### 05_05. Зонди першої фази плану  {#SP_NEXT_05_05}

Факти хоста, яких спайки не встановили. Кожен вирішує деталь контракту, а не його форму. Зонд — перша фаза плану, як у C_NEXT_DEC_05.

| Зонд | Питання | Що вирішує |
|------|---------|------------|
| P1 | Форма результату Bash з ненульовим виходом: рядок статусу (текст, місце), поля структурованого результату (`stdout`, `stderr`) | ExitStatus, ShellOutput (§01_03, §02_05) |
| P2 | Структурований результат Read: вміст без номерів рядків, ознака неповного файла | FileValue |
| P3 | `$.tool.check` з хуків `tool.run` і `tool.call` мода: не блокується; його вердикт (запит плагіна без `agentId` і без хуків PreToolUse) проти вердикту кроку на той самий вхід — у головному ході й у субагенті; форма відповіді для імені, якого немає; відкладений, не завантажений інструмент — чи є він у `$.tool.list()` і що повертає його крок | перевірка наперед (§02_06, [DEC_07](./next_steps.sp.md#SP_NEXT_DEC_07)) |
| P4 | Повідомлення людини, поки кроки йдуть без запитів: чи з'являється `queued_command`, і в якому порядку щодо `tool.call` кроку | зупинка `person` ([DEC_10](./next_steps.sp.md#SP_NEXT_DEC_10)) |
| P5 | `turn.step` з `agentId`, на який відповіли без `next` | охоплення субагентів ([C_NEXT_DEC_05](./next_steps.concept.md#C_NEXT_DEC_05)) |
| P6 | `permissionMode` субагента в `agent.spawn`: чи приходить і чи збігається з режимом, у якому хост судить його виклики | режим агента (§02_03, [DEC_06](./next_steps.sp.md#SP_NEXT_DEC_06)) |
| P7 | Хост приймає подовжений текст `deny` | речення STOPPED на відмові (§02_05) |
| P8 | `Edit` після кроку мода з `Read` того самого файла: правило хоста «спершу прочитати» зараховує крок мода | приклад навички з правкою |
| P9 | Імена й поле `description` інструментів DESC_TOOLS у переліку хоста (`Agent` чи `Task`, `PowerShell`) | DESC_TOOLS (§01_07, [DEC_16](./next_steps.sp.md#SP_NEXT_DEC_16)) |
| P10 | Сесія з Code Mode і модом: чи чекає виклик скрипта `REPL` зупиненого результату, коли хуки мода зареєстровані; чи чує хук з матчером `{ tool: "REPL" }` виклик `REPL` | §02_09, [DEC_08](./next_steps.sp.md#SP_NEXT_DEC_08) |
| P11 | Рядок результату кроку в `$.session.messages({ last: 2 })` (у субагенті — з його `agentId`), коли плагін вище відповів на `tool.call` сам: текст, ознака помилки; у головному ході й у ході субагента | §02_04 |

## Changelog

| Date | Change |
|------|--------|
| 2026-12-18 | Поділ набору SP_NEXT за `soft_split` (рецензія, раунд 1: парасолька виросла до 9 462 слів): §05_01–05_05 перенесено з [парасольки](./next_steps.sp.md) дослівно, якорі без змін |
| 2026-12-18 | Рецензія, раунд 2: інваріанти черги й `judged` (§05_02); дозвіл правилом у режимі auto й позначка Code Mode агента (§05_01); P3 — відкладений інструмент; P11 — у ході субагента |
| 2026-12-18 | Async-функції ([DEC_17](./next_steps.sp.md#SP_NEXT_DEC_17)): рядок тесту Advance (§05_01) |
| 2026-12-18 | Рецензія плану PL_NEXT, раунд 1: рядки Advance — повернене незавершене значення й `Promise.all` як значення, порядок задач і взаємне очікування (§05_01) |
| 2026-12-18 | Рецензія плану PL_NEXT, раунд 2: порядок правил 3 і 4 у відмовах; межа зрізу в `try`/`finally`; переймання верхнім рівнем і неочікувані значення (§05_01) |
| 2026-12-18 | Рецензія плану PL_NEXT, раунд 3: неочікувані значення не останньою інструкцією; помилка перейнятого верхнім рівнем значення — THREW (§05_01) |
