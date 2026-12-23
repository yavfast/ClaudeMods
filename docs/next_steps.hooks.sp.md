# Кроки плану агента без запиту до моделі — Specification: дозвіл, крок мода, квитанція, повернене, зупинки, Code Mode і годинник кешу

> **Code:** SP_NEXT (дочірній файл набору)
> **Status:** active
> **Created:** 2026-12-18
> **Updated:** 2026-12-19
> **Umbrella:** [SP_NEXT](./next_steps.sp.md)
>
> §02_03–02_05 і §02_07–02_10 специфікації [SP_NEXT](./next_steps.sp.md): дозвіл плану й кроків за режимом агента, крок ходу без запиту до API, квитанція кроку й просування скрипта, текст поверненого і куди він іде, зупинки плану, співіснування з Code Mode і зміна годинника кешу context-editor. Читати тому, хто пише хуки мода, змінює годинник кешу context-editor або перевіряє мод наживо.

## Contents

Розділи цього файлу (позначення типів, стан PlanRun і StepCall, тексти й константи, реєстрація й виклик плану — у [парасольці](./next_steps.sp.md#SP_NEXT_01); інтерпретатор Advance — у [lang](./next_steps.lang.sp.md#SP_NEXT_02_06)):

- [02_03. PermissionCheck](#SP_NEXT_02_03)
- [02_04. ModStep](#SP_NEXT_02_04)
- [02_05. StepReceipt](#SP_NEXT_02_05)
- [02_07. ReturnText](#SP_NEXT_02_07)
- [02_08. Stops](#SP_NEXT_02_08)
- [02_09. CodeModeGate](#SP_NEXT_02_09)
- [02_10. Годинник кешу context-editor](#SP_NEXT_02_10)

## 02. Contracts

### 02_03. PermissionCheck  {#SP_NEXT_02_03}

> Implements: [C_NEXT_03_04](./next_steps.concept.md#C_NEXT_03_04), [C_NEXT_DEC_04](./next_steps.concept.md#C_NEXT_DEC_04)

Purpose: дозволити план і кроки за тією самою моделлю, що в Code Mode, і лишити людині діалог там, де його показує виклик моделі ([DEC_06](./next_steps.decisions.sp.md#SP_NEXT_DEC_06)).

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
        IF R.judged AND mode(agent) = "auto" AND Bare(e, v):
            v = allow("next-steps: a step of a plan the auto mode classifier allowed")
        IF R.current.id = e.tool_use_id: R.current.verdict = v.decision        // Receipt reads it (§02_05)
        RETURN v                                          // dialogs, rules, plan mode, an unjudged plan: the host's own verdict
    RETURN next(e)

FUNCTION Bare(e, v):                                      // an ask of the mode alone (DEC_18)
    RETURN v.decision = "ask" AND v.rule, v.setting, v.hook, v.plugin, v.ceiling are all absent AND e.tool ∉ PERSON_TOOLS
```

`judgedPlans` — множина ідентифікаторів `tool_use` викликів `plan` у пам'яті модуля; PlanCall бере з неї свій ідентифікатор, а кінець головного ходу її очищає. План, прийнятий не в режимі auto, класифікатор не судив, тож після перемикання сесії в auto його кроки дістають вердикт ядра ([DEC_06](./next_steps.decisions.sp.md#SP_NEXT_DEC_06)). Перевірка наперед ([§02_06](./next_steps.lang.sp.md#SP_NEXT_02_06)) — запит плагіна: `$.tool.check` іде без `agentId`, з походженням плагіна й без хуків PreToolUse людини (типи хоста 2.1.347). Check бачить його як чужий виклик і повертає вердикт ланцюга без змін; для перевірки наперед важить лише `deny`. Для правила `ask` людини, режиму плану й інструмента, що потребує людини, хост тримає власний вердикт над дозволом плагіна ([SP_NVAL_02_06](./named_values.hooks.sp.md#SP_NVAL_02_06); спайк [next_steps](./next_steps.spike.md), n3–n8), а межа організації (`ceiling`) його обмежує. Тому Check піднімає лише голий `ask` режиму, Bare ([DEC_18](./next_steps.decisions.sp.md#SP_NEXT_DEC_18)): вердикт ядра без правила (`rule`), опції (`setting`), класичного хука (`hook`), плагіна, що питає (`plugin`), і межі (`ceiling`), на інструмент не з PERSON_TOOLS. У режимі auto вердикт ядра на правило `ask` людини несе `rule`, а голий `ask` режиму — лише `decision` і `reason` (зонд P12). Збій хука: `.catch` відповідає `deny` з причиною `next-steps: the permission check of the plan failed` на план чи крок (вердикт кроку — `deny`), а чужий виклик пропускає (`next(e)` або повтор уже отриманого вердикту, коли `next` викликано). Вердикт, який Check повернув на крок, мод тримає в `current.verdict` (§01_05). Вердикту, який хост однаково лишив би собі, Check не піднімає, тож записаний вердикт — той, що застосує хост, якщо його не змінить плагін вище в ланцюгу `tool.check` ([§03_03](./next_steps.sp.md#SP_NEXT_03_03)), і квитанція судить про відмову за ним (§02_05). Запит перевірки наперед дає той самий вердикт, що ядро на крок з тим самим входом: у режимі acceptEdits — `allow`, `ask` і `deny`, у головному ході й у субагенті (зонд P3); у режимі auto — голий `ask`, `ask` правила людини й `allow`, у головному ході (зонд P12; §05_05). Режим `default` і субагента в режимі auto не перевірено.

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

Поле опису. Для інструментів DESC_TOOLS (§01_07), чиє поле `description` — підпис виклику, мод ставить `input.description` = DESC_OWN з описом, який дав скрипт, а без нього — DESC_DEFAULT ([DEC_16](./next_steps.decisions.sp.md#SP_NEXT_DEC_16)). Вхід інших інструментів лишається таким, яким його обчислив скрипт. Мод робить це, коли виклик стає в чергу (§02_06), тож перевірка наперед і крок бачать той самий вхід. Мислення в кроці немає. Крок несе один виклик ([DEC_04](./next_steps.decisions.sp.md#SP_NEXT_DEC_04)).

Квитанція, що не дійшла до хука. Плагін вище в ланцюгу може відповісти на `tool.call` кроку сам, без `next` (`named-values` так відповідає на `list`, `read` і `guide` свого інструмента; plugin-hooks 170). Хуки `tool.call` хост не кличе й тоді, коли імені інструмента кроку немає в сесії: результат — помилка `No such tool available` (зонд P3). Інструмент поза обмеженим набором субагента, імовірно, дає те саме, але цей випадок не перевірено. Тоді наступний `turn.step` бере результат з рядків розмови того агента, чий план іде (`$.session.messages` з `agentId` субагента; хук кроку бачить квитанцію попереднього виклику, пункт 191 навички `claude-code`). Рядок результату — `role` `user` з `toolResults`, де елемент кроку має `tool_use_id`, `text`, `isError` і `result` (зонд P11: у головному ході й у ході субагента). Рядок без помилки дає підсумок за правилами §02_05 з `text` і `result` елемента. Рядок з помилкою мод не читає як підсумок: вердикту Check у такого кроку може й не бути, тож відмову від помилки інструмента не відрізнити, і план зупиняється з `lost`.

Збій усередині хука: Finish з `failure`. Якщо хук ще нічого не віддав, він пропускає крок (`yield* next(e)`). Якщо віддав, `.catch` віддає ті шматки кроку, яких хук ще не віддав, і повертає підсумок кроку (TurnStepResult: STEP_MARK, виклик, `stopReason` `tool_use`, `usage` null); хост закінчує крок як є (після всіх чотирьох шматків — живий зонд px-c, після двох — px-e фази 8 PL_NEXT), а квитанція такого кроку PlanRun уже не знайде й пройде без змін. `.catch`, що не повертає підсумку, хост не вважає відповіддю: шматки хука лишаються, але хост робить запит до моделі в тому самому кроці, рядок моделі стає між блоком виклику й його результатом, і наступний запит бачить `[Tool result missing due to internal error]` (живий зонд px-a). `next(e)` обробника `.catch` на кроці моделі продовжує потік ланцюга нижче з місця збою: шматків, які хук уже віддав, хост удруге не дає (зонд px-b; збій потоку самого API не перевірено).

### 02_05. StepReceipt  {#SP_NEXT_02_05}

> Implements: [C_NEXT_03_03](./next_steps.concept.md#C_NEXT_03_03), [C_NEXT_03_04](./next_steps.concept.md#C_NEXT_03_04)

Purpose: перетворити результат кроку на підсумок виклику, просунути скрипт і, коли скрипт закінчився, дати моделі повернене.

```
FUNCTION Receipt(e, next):                                // tool.call, no matcher
    run = the run whose current.id = e.tool_use_id
    IF run absent: RETURN next(e)
    r = next(e)
    c = run.current
    IF r is { deny } OR (r.isError AND c.verdict ≠ "allow"):  // DEC_18; the host's refusal comes as an error result (probe P7)
        k = (r is { deny } OR c.verdict = "deny") ? denied : (c.verdict = "ask" ? asked : unjudged)
        Finish(run, k at c)
        RETURN { deny: RefusalText(r) + "\n\n" + ReturnText(k at c) }
    IF run.stop = person: Finish(run, person after c); RETURN r + context [ReturnText(person after c)]
    outcome = SettleAndAdvance(run, r)
    IF outcome = waiting: RETURN r
    RETURN r + context [ReturnText(outcome)]              // ended, threw, or stopped before the next call

FUNCTION SettleAndAdvance(run, r):                        // r: the hook's result, or a row of §02_04
    c = run.current; run.current = null; run.movedAt = now
    Settle(c, SettledValue(c, r))                         // a value, or a rejection
    RETURN Advance(run)                                   // §02_06: a slice, limits, the preflight of the next call
```

Відмова. Відмову кроку хост віддає хукові `tool.call` не як `{ deny }`, а як результат з помилкою: `isError`, `result` — рядок `Error: <причина>`, `text` — причина. Так приходять заборона правилом, `ask` у хості без людини (`This command requires approval`; у режимі auto на правило `ask` людини — `Claude requested permissions to use Bash, but you haven't granted it yet.`, зонд P12) і Esc у діалозі дозволу, який ще й закінчує хід (зонд P7). Відповідь «ні» в діалозі дає ту саму форму, що Esc: результат `The user doesn't want to proceed with this tool use. …` з `isError`, і хід перервано (прогін t3a фази 8 PL_NEXT). Тож мод судить за вердиктом, який Check повернув на цей крок і який застосує хост, якщо плагін вище в `tool.check` його не змінить (§02_03, [DEC_18](./next_steps.decisions.sp.md#SP_NEXT_DEC_18)): помилка при `allow` — власна помилка інструмента; при `deny` — зупинка `denied`; при `ask` — зупинка `asked`, бо відмову від провалу після «так» людини не відрізнити, і план повертає хід моделі (принцип 3 C_NEXT); при null — зупинка `unjudged`. Вердикт null буває, коли плагін вище сам відповів на `tool.check` кроку, коли плагін нижче в ланцюгу `tool.call` сам відповів на виклик ще до перевірки дозволу (`named-values` так відповідає на `list`, `read` і `guide`, plugin-hooks 170): тоді й власна помилка того плагіна зупиняє план, — і коли власна перевірка входу інструмента відмовила ще до перевірки дозволу (Bash хоста 2.1.347 не виконує окремої команди `sleep 75`: `Blocked: standalone sleep 75. …`, прогін s7a фази 8 PL_NEXT). RefusalText(r) — `r.deny`, інакше `r.text`, інакше `r.result` рядком, без однієї зовнішньої обгортки `<tool_use_error>…</tool_use_error>`, яку дає хост: `deny` мода хост обгортає знову (прогін s7a). `deny`, який мод повертає після `next`, хост приймає замість результату з помилкою, і модель читає `<tool_use_error>` з причиною хоста й реченням STOPPED (зонд P7); після «ні» людини хост лишає в рядку власний текст відмови, тож речення STOPPED до моделі не доходить, а наступний хід вона бачить відмову й перерваний хід (прогін t3a; для Esc форма результату та сама, а заміну `deny` плагіна не перевірено).

SettledValue отримує результат без помилки або помилку кроку з вердиктом `allow` (помилку з іншим вердиктом Receipt уже зупинив). За `c.kind`:

- `tool` — Receipt (§01_03). Його `text` — `text` результату, а без нього — `result`, коли той рядок (так відповідає `named-values` на `read`), інакше JSON поля `result`. Об'єкт у `result`, що трапляється двічі чи містить сам себе, дає одне значення.
- `shell` — ShellOutput. Результат з помилкою з ненульовим `exitCode` (чи null) без `nothrow()` і поза винятком для `grep` та інших (§01_03) дає відхилення ShellError. Результат без помилки без структурованого `stdout` дає `stdout` з `text`. З `as` = `text`, `lines` чи `json` підсумком стає значення відповідного методу.
- `file` — результат з `isError` дає відхилення `Error` з його текстом. Інакше вміст файла — `result.file.content` структурованого результату Read (`{ type: "text", file: { filePath, content, numLines, startLine, totalLines } }`, вміст без номерів рядків), а без нього — текст результату без префіксів номерів рядків (`<n>` з табуляцією чи `→` на початку рядка). Хост повернув увесь файл, коли `startLine` = 1 і `numLines` = `totalLines`; `numLines` рахує й порожній рядок після кінцевого переносу (зонд P2: файл з 2 500 рядків — увесь).

ExitStatus — перший рядок тексту результату Bash з помилкою, `Exit code <n>` (зонд P1). Для ненульового виходу хост дає `isError`, `result` — рядок `Error: Exit code <n>\n<вивід>`, `text` — `Exit code <n>\n<вивід>`: структурованого `stdout` тоді немає, і `stdout` ShellOutput — текст після рядка статусу. Результат без помилки має структурований `result` з `stdout`, куди хост уже злив потік помилок (`stderr` порожній), і `returnCodeInterpretation`; вихід 1 команди `grep` хост сам віддає без помилки (`No matches found`). Коду виходу результат без помилки не несе: `exitCode` — 1, коли `returnCodeInterpretation` — непорожній рядок (вихід, який хост протлумачив як не помилку; зонд P1 — `grep` без збігів, інші команди не перевірено), інакше 0: ключ є в кожному успішному результаті, але без значення (зонд P12). Результат без помилки ShellError не дає ніколи. Результат з помилкою без рядка ExitStatus має `exitCode` null. Мод читає рядок скануванням за індексом (PERF-01).

Значення хоста, що не вміщається в межі мови (рядок понад MAX_STRING_CHARS, масив понад MAX_ITEMS), у скрипт не приходить: підсумок виклику — відхилення `RangeError` з текстом межі (§03_02).

### 02_07. ReturnText  {#SP_NEXT_02_07}

> Implements: [C_NEXT_02_02](./next_steps.concept.md#C_NEXT_02_02) (потік 4), [C_NEXT_03_03](./next_steps.concept.md#C_NEXT_03_03)

Purpose: дати моделі те, що вона читає про кінець плану.

Текст складається з рядків через `\n`: заголовок (ENDED, THREW, THREW_VALUE, STOPPED або STOPPED_BARE), рядок DROPPED, коли помилка скрипта лишила невіддані виклики, рядки UNAWAITED і UNAWAITED_TASK, блок LOGGED, коли журнал не порожній (з рядком про `logsDropped`, коли він більший за 0), і блок RETURNED, лише для ENDED. Подання значення: рядок — як є; `undefined` — `Returned nothing.`; інші значення — JSON з відступом 2, де функція — `[function]`, `Map` — масив пар, `Set` — масив елементів, помилка — `name: message`, CallValue — `[call N]`, TaskValue — `[async value]`, регулярний вираз — `/source/flags`, об'єкт хоста (`tools`, `JSON`, FileValue) — `[<назва>]`, а число, якого JSON не тримає, — `NaN`, `Infinity` чи `-Infinity`; ці форми в масиві чи об'єкті — рядки JSON, а `undefined` там — `null` у масиві й пропущена властивість об'єкта, як у JSON. Структура, що містить сама себе, показує на місці повтору `"[circular]"`, а рівень, глибший за MAX_NESTING, — `"[…]"`. Рядок журналу — аргументи `log` чи `console.log` через пробіл: рядок — як є, `undefined` — `undefined`, інше значення — те саме подання в один рядок (JSON без відступу). Довжини — у кодових точках. Рядок журналу й значення, що не є рядком, мод будує лише до MAX_RETURN_CHARS + 1 символів: більшого текст однаково не покаже, а межа обмежує роботу побудови (структура зі спільними частинами дає текст, що росте експоненційно; PERF-02). Текст, довший за MAX_RETURN_CHARS, обрізається з кінця значення, потім з кінця рядків журналу (рядок, обрізаний до порожнього, зникає), і в кінець стає рядок CUT, так що весь текст з ним не довший за MAX_RETURN_CHARS; заголовок, рядки DROPPED, UNAWAITED, UNAWAITED_TASK, `Logged:`, рядок про `logsDropped` і `Returned:` лишаються, а коли вони самі довші за межу, обрізається й кінець решти тексту. `{m}` у CUT — скільки символів обрізано; коли обрізано частину, побудовану лише до межі, справжнє число більше, і рядок CUT має форму `[… at least {m} more characters cut]`.

Куди текст іде ([DEC_02](./next_steps.decisions.sp.md#SP_NEXT_DEC_02)):

| Де план закінчився | Куди йде текст |
|--------------------|----------------|
| у PlanCall | результат інструмента `plan` |
| після квитанції кроку | `context` результату цього кроку |
| на відмові кроку | продовження тексту `deny` (§02_05) |
| на кроці ходу, на кінці ходу чи збої (`lost`, `limit-total`, `person`, `turn-end`, `failure`), а також після квитанції, прочитаної з рядків розмови (§02_04) | ніде: модель бачить кроки мода в розмові, а зупинку без тексту пояснює навичка; збій хука `tool.run` — PLAN_FAILED у результаті інструмента `plan` (§02_08) |

### 02_08. Stops  {#SP_NEXT_02_08}

> Implements: [C_NEXT_03_08](./next_steps.concept.md#C_NEXT_03_08), принцип 3 [C_NEXT_01_01](./next_steps.concept.md#C_NEXT_01_01)

Purpose: повернути хід моделі за будь-якої події, яка робить продовження плану невизначеним ([DEC_10](./next_steps.decisions.sp.md#SP_NEXT_DEC_10)).

| Подія | Дія мода |
|-------|----------|
| `session.append`, двері `delivery`, рядок `queued_command` з рамкою STOP_FRAMES (§01_07): повідомлення людини або іншої сесії Claude, поки є PlanRun головного агента | `run.stop = person`; найближча точка — квитанція (§02_05) чи крок (§02_04) — зупиняє план |
| доставка з іншою рамкою (сповіщення фонової задачі, звіт субагента) або без рамки | нічого: модель прочитає її після плану |
| `turn.complete` ходу агента: головного (зокрема перерваного) чи субагента — його чують усі хуки (типи хоста 2.1.347), а тіммейт і агент `workflow()` `agent.report` не мають | PlanRun цього агента видаляється (`turn-end`); на кінці головного ходу `judgedPlans` очищається |
| `agent.report` субагента | PlanRun цього субагента, якщо кінець ходу його лишив, видаляється (`turn-end`), його режим з `agent.spawn` забуто |
| подія `plan`, перевірки, кроку чи квитанції, коли PlanRun у стані `waiting` не рухався довше за STALE_RUN_MS | цей PlanRun видаляється (`lost`) з рядком налагодження. PlanRun у стані `stepping` чекає квитанції, наступного кроку чи кінця ходу свого агента: крок може йти довше (`Agent`, діалог дозволу), а PLAN_TOTAL_MS зупиняє план з текстом перед наступним викликом |
| подія видалила PlanRun, поки хук мода чекав хоста (`next`, рядки розмови, перелік інструментів, перевірка наперед) | хук цей PlanRun далі не рухає (CONC-03): квитанція пропускає результат без змін, крок іде до моделі, `plan` відповідає ACCEPTED, а наступний крок іде до моделі |
| перезавантаження модуля | пам'ять зникла: крок ходу не знаходить PlanRun і йде до моделі |
| збій хука мода (зокрема `turn.complete`; агент події `agent.spawn` — `parentAgentId`) | `.catch` пише рядок налагодження, видаляє PlanRun агента події (`failure`) і пропускає подію далі: `next(e)` обробника `.catch` повторює вже отриманий результат (типи хоста 2.1.347), тож інструмент кроку, що вже виконався, удруге не виконується; для `tool.check` — §02_03; для `tool.run` — PlanRun, який створив цей виклик `plan`, видаляється, а відповідь — PLAN_FAILED |

Хост доставляє повідомлення людини посеред ходу й тоді, коли кроки йдуть без запитів: рядок `queued_command` з рамкою `The user sent a new message while you were working:` приходить після того, як хук `tool.call` кроку повернув квитанцію, і до наступного `turn.step` (зонд P4, stream-json і термінал). Тож зупинку `person` найчастіше робить крок (§02_04): план закінчується, а запит до моделі йде вже з повідомленням. Сповіщення фонової задачі має власну рамку (`[SYSTEM NOTIFICATION - NOT USER INPUT]`) і план не зупиняє.

### 02_09. CodeModeGate  {#SP_NEXT_02_09}

> Implements: [C_NEXT_03_06](./next_steps.concept.md#C_NEXT_03_06), [C_NEXT_DEC_03](./next_steps.concept.md#C_NEXT_DEC_03)

Purpose: відіслати до `REPL` агента, що має Code Mode, і не лишити без інструмента плану агента, що його не має ([DEC_08](./next_steps.decisions.sp.md#SP_NEXT_DEC_08)).

Інструмент `plan` є в кожній сесії (§02_01). Його опис і навичка кажуть: агент, що має інструмент `REPL`, пише той самий скрипт для `REPL`. Мод впізнає Code Mode лише за живим сигналом. Окремий хук `tool.call` з матчером `{ tool: "REPL" }` додає агента виклику (`agentId` події або `main`) до множини `codeModeAgents` у пам'яті модуля: хук без матчера виклику `REPL` не чує (пункт 192 навички `claude-code`). Субагент має Code Mode, лише коли `REPL` є в його інструментах, тож позначка належить агентові, а не процесу. Після неї `plan` відповідає цьому агентові PLAN_CODE_MODE, а його PlanRun, що вже йде, доходить до кінця. Змінна середовища й поверхні сесії рішення не дають: Code Mode не діє без згоди людини, на моделі, якої він не підтримує, і з managed-вимкненням, а цього мод не бачить.

Хуки мода зареєстровані в кожній сесії. Хук, що може збігтися з інструментом, навіть лише з `next(e)`, вимикає для нього очікування Code Mode зупиненого результату (пункт 192). Що це означає для скриптів `REPL` поруч з модом, встановлює зонд P10 (§05_05). У фазі 1 плану його не прогнано: на машині розробника Code Mode вимкнено в налаштуваннях людини (`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=0`), і розробник вирішив лишити зонд unobserved (2026-12-18); тригер — Code Mode, увімкнений на машині, де мод перевіряють.

### 02_10. Годинник кешу context-editor  {#SP_NEXT_02_10}

> Implements: [C_NEXT_04_01](./next_steps.concept.md#C_NEXT_04_01) (C_HELP); змінює [SP_HELP_02_09](./context_helper.batches.sp.md#SP_HELP_02_09), пункт «Оновлення»

Purpose: щоб крок без запиту не позначав кеш свіжим ([DEC_12](./next_steps.decisions.sp.md#SP_NEXT_DEC_12)).

Хук `turn.step` context-editor для головної розмови бере з результату кроку `usage` і `stopReason`. Результат з `stopReason` не null і `usage` null — це відповідь без запиту: плагін нижче в ланцюгу відповів сам. Для такого кроку час кінця в ClockMemory не ставиться. Решта лишається як є. Крок із запитом оновлює пам'ять. Крок без результату чи з `stopReason` null (запит упав або перерваний) теж оновлює пам'ять, як і нині. Підтвердження бере перший крок з `usage` не null.

Предикат AnsweredWithoutRequest(result) живе в чистому модулі годинника (`hooks/cacheclock.ts`) з тестом, поруч із `stepEnded` — кроком годинника, що пропускає такий крок. `stepDone` у `hooks/register.ts` після пропущеного кроку не запускає перевірки. Реалізовано у фазі 6 плану ([PL_NEXT_P6](./next_steps.plan.md#PL_NEXT_P6)); SP_HELP_02_09 «Оновлення» каже це як правило.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-18 | Файл виділено з парасольки [SP_NEXT](./next_steps.sp.md) за `soft_split` (фаза 1 PL_NEXT, [PL_NEXT_DEC_05](./next_steps.plan.md#PL_NEXT_DEC_05)): §02_03–02_05 і §02_07–02_10 дослівно, якорі без змін |
| 2026-12-18 | Фаза 1 PL_NEXT, зонди: Check тримає вердикт кроку (§02_03, P3); рядок квитанції з `toolResults` і інструмент поза агентом (§02_04, P3, P11); відмова хоста як результат з помилкою, RefusalText, ExitStatus `Exit code <n>`, вміст Read з `result.file` (§02_05, P1, P2, P7); доставка повідомлення людини між квитанцією й кроком (§02_08, P4); P10 unobserved (§02_09) |
| 2026-12-18 | Рецензія фази 1 PL_NEXT, раунд 1: Check піднімає лише голий `ask` (Bare, §02_03; [DEC_18](./next_steps.decisions.sp.md#SP_NEXT_DEC_18)); квитанція — зупинка `denied`, `asked` чи `unjudged` за вердиктом, вердикт null від плагіна нижче, що відповів сам (§02_05); «ні» в діалозі — unobserved; режими рівності вердиктів (P3, P12); ім'я поза сесією замість обмеженого набору субагента (§02_04); `exitCode` результату з `returnCodeInterpretation` |
| 2026-12-18 | Рецензія фази 1 PL_NEXT, раунд 2: записаний вердикт — якщо плагін вище в `tool.check` його не змінить (§02_03, §02_05); `exitCode` 1 лише для непорожнього `returnCodeInterpretation`, результат без помилки не дає ShellError (§02_05) |
| 2026-12-19 | Фаза 3 PL_NEXT: подання значення — регулярний вираз, об'єкт хоста, число поза JSON, форми в структурах, `"[circular]"` і `"[…]"` (§02_07) |
| 2026-12-19 | Фаза 4 PL_NEXT: межа побудови рядка журналу й значення, порядок обрізання, друга форма CUT (§02_07); `stdout` з `text`, префікси номерів рядків Read, значення понад межі мови й спільні об'єкти результату (§02_05) |
| 2026-12-19 | Фаза 5 PL_NEXT: причина `deny` обробника `.catch` перевірки (§02_03); `.catch` хука `tool.call` не виконує крок удруге, збій `tool.run` — PLAN_FAILED, звіт субагента забуває його режим (§02_08) |
| 2026-12-19 | Рецензія фази 5 PL_NEXT, раунди 1–2 (рішення агента за прогалинами специфікації): `judgedPlans` очищає кінець головного ходу (§02_03); PlanRun субагента видаляє кінець його ходу, `agent.report` — запасний шлях; STALE_RUN_MS прибирає лише `waiting`; PlanRun, видалений поки хук чекав хоста, далі не рухається; збій будь-якого хука, `turn.complete` теж, — `failure` з рядком налагодження (§02_08); PLAN_FAILED у таблиці §02_07 |
| 2026-12-19 | Фаза 6 PL_NEXT: §02_10 — зміну годинника context-editor реалізовано (`answeredWithoutRequest`, `stepEnded` у `hooks/cacheclock.ts`, `stepDone`); SP_HELP_02_09 без позначеного виключення |
| 2026-12-19 | Фаза 8 PL_NEXT (живі зонди px-a, px-b, px-c): `.catch` хука `turn.step` після шматків мода віддає решту шматків і повертає підсумок кроку — без підсумку хост робить запит до моделі в тому самому кроці; `next(e)` `.catch` на кроці моделі продовжує потік без повтору (§02_04) |
| 2026-12-19 | Фаза 8 PL_NEXT (прогони s2a1, s7a): вердикт null — і відмова власної перевірки входу інструмента до перевірки дозволу; RefusalText без зовнішньої обгортки `<tool_use_error>` (§02_05); «ні» в діалозі — та сама форма, що Esc, текст хоста лишається в рядку (прогін t3a) |
| 2026-12-19 | Рецензія фази 8, раунд 1: §02_04 — решта шматків з `.catch` після двох (зонд px-e); §02_05 — «ні» людини, для Esc заміну `deny` плагіна не перевірено |
