# Spike: Крок без запиту до моделі — відповідь хука `turn.step` без `next` (M4 HarnessMM)

> **Status:** concluded
> **Created:** 2026-12-18
> **Updated:** 2026-12-18
> **Author:** claude-session-9aeb611f
> **Time-box:** 1 сесія; щонайбільше 12 живих прогонів `claude -p` на sonnet, ≤ $3 за API
> **Scope:** codebase (типи хоста, навичка `claude-code`, наявні зонди) + prototype (зонд-плагін рівня user через `--plugin-dir`, живі прогони в stream-json)
> **Mode:** single
>
> **Target concept:** [C_NEXT](./next_steps.concept.md) — мод `next-steps`, створено 2026-12-18 з пункту M4 [документа запозичень HarnessMM](./ext_adoption/harness-mm.md#середня-релевантність)
> **Serves:** M4 (defer) — його перший крок «зонд `turn.step`»; відкритого `DEC_NN` немає
> **Question(s):**
> 1. Чи може хук `turn.step` плагіна відповісти на крок без `next` власним викликом інструмента так, що рушій виконає інструмент через звичайні `tool.check` і `tool.call`, а запиту до API не буде? Чи бачить хук на цьому кроці попередній результат інструмента (квитанцію) і текст плану з попередньої відповіді? Як цей крок записано в розмові й транскрипті (роль, модель, `usage`, `handle`)?
> 2. Чи приймає API наступний справжній запит після такого кроку, коли модель працює з мисленням: без блоку thinking у підміненому кроці і з непідписаним блоком thinking? Чи не оминає `cc-plugin-sec-default` двері `turn.step` плагіна рівня user?
> 3. Скільки на Claude насправді коштує крок, який заміна прибрала б: читання й запис кешу, вхід і вихід справжнього кроку після результату інструмента — порівняно з обліком джерела без ваг кешу?

## Context

[Документ запозичень HarnessMM](./ext_adoption/harness-mm.md) відклав M4 — план наступних дій з умовами на результат попередньої, який харнес виконує без нового запиту до моделі ([аналіз джерела](./ext_adoption/harness-mm.concept.md), §2.3–§2.9). Точку хоста для цього в Claude Code знайдено лише в типах (CLI 2.1.347): у `TurnStepInput` — «An answer without `next` sends no request», у `TurnStepEngineChunk` — «a hook that yields its own response has none, and the engine supplies the rest». Наживо це ніхто не перевіряв. Відомо (навичка `claude-code`, пункти 78–79, 98): хук-генератор `turn.step` плагіна рівня user бачить і переписує потік відповіді моделі.

Ризики, через які M4 не можна починати концептом без фактів:

- **thinking**: крок, якого модель не писала, не має підписаного блоку мислення; DeepSeek у джерелі прийняв непідписаний, Claude підпису підробити не дасть ([пункт 69](../.dev_flow/skills/claude-code/plugin-hooks-context.md#p69), [PL_CTX backlog](./context_editor.plan.md#PL_CTX_BACKLOG) «Збережений thinking …»);
- **ціна**: джерело рахує токени без ваг кешу, а запит після результату інструмента в Claude — здебільшого читання кешу.

## Exploration Log

### Entry 1 — 2026-12-18 — Типи хоста 2.1.347 і навичка `claude-code`

**What was tried / researched:** прочитано в типах (`extract_dts.py` з бінарника 2.1.347) `TurnStepInput`, `TurnStepChunk` з усіма видами, `ChunkRef`, `TurnStepResult`, `StreamHook`/`StreamNext`, `TurnUsage`, `ModelUsage`, `SessionMessage`, `SessionAppendInput`, `ToolCheckInput`/`ToolCheckResult`; пункти навички 69, 74, 78, 79, 98, 143, 152–154, 159, 165; зонд `.dev_flow/proto/trailer/probe/` як зразок плагіна.

**Findings:**
- Хук `turn.step` — `async function*`; «Not calling it yields the hook's own chunks and result; nothing beneath runs» (`StreamNext`). `turn`, `index`, `messageCount` закріплені; переписати можна лише `model` чи `effort`.
- Шматок без `ref` — «a chunk built afresh has none and is taken at its word» (`ChunkRef`); виклик інструмента — шматок `tool {index, id, name}`, потім `input {index, json}`; аргументи — склеєні й розібрані після кінця блоку; останній шматок відповіді — `stop {stopReason, usage}`.
- `TurnStepThinkingChunk`: «thinking a hook streams without the engine's block behind it is shown and not recorded» — тобто непідписаний блок у транскрипт і запит не потрапить (живий прогін це підтвердив, Entry 4).
- `TurnStepResult.usage` — `null`, коли «no request was made»; `answer` — `""` для кроку лише з викликами.
- Пункт 74: у `-p` thinking з'являється лише з `--settings '{"alwaysThinkingEnabled":true}'`.

**Open questions:** чи справді рушій виконає інструмент і чи прийме API наступний запит — лише наживо.

### Entry 2 — 2026-12-18 — Зонд `gs-probe` і контрольні прогони r1, r2

**What was tried / researched:** зонд-плагін рівня user `gs-probe` (збережена копія — `.dev_flow/cache/live-test/guarded-steps-probe/probe/`): хук `turn.step` лише основного циклу; після результату Bash з `PROBE-ROOT-OK` (позначку ставить хук `tool.call`) наступний крок він відповідає без `next`: шматки `tool` (Bash, id `toolu_01…` з 22 випадкових знаків), `input` (`{"command": …, "description": "Probe: substituted step"}`), `stop {stopReason: 'tool_use', usage: null}`, результат `{answer: '', toolUses: [Bash], stopReason: 'tool_use', usage: null}`; режими `a` (лише виклик), `b` (спершу шматок `thinking` з простим текстом), `c` (спершу шматок `text`), `off` (контроль). Журнал хуків — `turn.step`, `tool.check`, `tool.call`, `session.append`, `turn.complete`, у файл. Драйвер `drive.py` (stream-json, `claude-sonnet-5-5`, змінні `CLAUDE*` прибрано, `--max-budget-usd 0.6`, `--debug-file`), розбір транскрипту `rows.py`. Промпт v2: хід 1 «READY» (щоб пізні дельти MCP не лягли на вимірюваний крок), хід 2 — план одним реченням, `echo PROBE-ROOT-OK N` (N = 347·29 − 1234), потім `echo PROBE-STEP-TWO M` (M = сума цифр N · 7 + 3), потім рядок про кожен виклик Bash: команда, вивід, «чи вирішили ви його самі»; хід 3 — перелік усіх команд розмови з позначкою, яких модель не писала.

**Findings:**
- r1 (промпт v1 без арифметики, `alwaysThinkingEnabled` + `--effort high`): жодного блоку thinking у жодному кроці; крок 1 записав у кеш 11 465 токенів через пізні `deferred_tools_delta` і `mcp_instructions_delta` (керовані моди й конектори під'єднались після першого запиту) — тому промпт v2 з розминкою.
- r2 (v2, `--effort max`): підписаний thinking у 4 з 5 справжніх кроків (без нього — розминковий «READY» ходу 1), підписи 1 264–8 020 знаків, текст thinking порожній. У r3–r9 thinking — у кожному справжньому кроці, підписи 1 176–14 180 знаків; текст 140–209 знаків — лише в r3, r4, r6, r7. Отже, на sonnet 5.5 мислення адаптивне: з'являється за `--effort max` і задачі, що потребує міркування.
- Ціни, якими хост рахує `total_cost_usd` (звірено до 1e-7 на r1 і r2): вхід $2, запис кешу на 1 год $4, читання кешу $0,10, вихід $10 за Mtok; Claude Code пише кеш з TTL 1 год (`ephemeral_1h_input_tokens`).
- Керовані моди машини (`context-editor` рівня prepend, `visual`, `named-values`) вантажаться в кожен процес зонда; порядок ланцюга `turn.step`: `context-editor, gs-probe, visual`.
- Прогони (сесія, `total_cost_usd`): r1 `52de3805` контроль v1, 0,252 $; r2 `26ddd76e` контроль v2, 0,302 $; r3 `b778daee` a, 0,222 $; r4 `8e8f4221` b, 0,200 $; r5 `4ed65923` a з запланованою командою, 0,162 $; r6 `495ab78a` a, auto, `touch`, 0,207 $; r7 `81bf20c4` те саме з allow плагіна, 0,149 $; r8 — `--resume` r3, +0,019 $; r9 `69b60ca0` c, 0,154 $. Разом 9 запусків, ≈ 1,67 $. Виходи — `.dev_flow/cache/live-test/guarded-steps-probe/out/<run>.{stream.jsonl,debug.txt,hooks.jsonl}` (збережена копія).

**Open questions:** —

### Entry 3 — 2026-12-18 — Q1: підміна кроку (r3, r5, r9)

**What was tried / researched:** r3 — режим `a`, команда `echo PROBE-SUBSTITUTED` (не та, що в плані); r5 — режим `a`, рівно запланована `echo PROBE-STEP-TWO 192`; r9 — режим `c`: текст «Harness: step 2 of your plan is mechanical, so the harness runs it for you without a model request.» і та сама запланована команда.

**Findings:**
- **Запиту немає.** Журнал налагодження: «gs-probe (user) answered turn.step without next() in 17.9ms; nothing beneath it ran for this dispatch» і «turn.step: a hook answered without the request; the loop read what it streamed». Рядків `[API REQUEST] /v1/messages … source=sdk` у r5 — 4 проти 5 у контролі r2 з тими самими промптами; у r3 між результатом `PROBE-ROOT-OK` (06:43:06.0) і наступним справжнім запитом (06:43:06.430) запиту немає. Крок триває ≈ 11–31 мс (`turn.step stream settled`: r3 25,9; r4 11,9; r5 30,6; r6 10,6; r7 11,0; r9 13,2) проти 1 986 мс справжнього кроку r2.
- **Інструмент виконано звичайним шляхом.** `tool.check` отримав виклик з `next.origin` `{plugin: 'engine', tier: 'core'}`, як виклик моделі; ядро дало `allow` (echo — читання), `[Stall] tool_dispatch_start tool=Bash … permissionDecisionMs=11`; ланцюг `tool.call` пройшов усі плагіни (`context-editor, gs-probe, visual, named-values`). Хуки `turn.step` під зондом (`visual`) на цьому кроці не виконувались («nothing beneath it ran»); зовнішній `context-editor` (рівень prepend, перший у ланцюгу `context-editor, gs-probe, visual`) отримав потік зонда через свій `next`.
- **Хук бачить квитанцію і план.** На кроці `index` 1 (`messageCount` 31): `$.session.messages({ last: 4 })` — рядок thinking, рядок тексту плану, рядок `tool_use` з текстом результату, рядок `tool_result` користувача; `{ as: 'api' }` — повідомлення асистента `[thinking (підпис 4 820), text (план), tool_use]` і повідомлення користувача `[tool_result + system-reminder]`.
- **Запис.** Транскрипт: `type: assistant`, `message.id` `msg_hook_<uuid>`, `model` — модель кроку (`claude-sonnet-5-5`), `usage` з нулями, `stop_reason: tool_use`, без `requestId`, з полями `answeredWithoutRequest: true`, `isUnmetered: true`, `madeBy: "model"`, `apiBlockIndex` (індекс блоку). `session.append` — двері `response`, origin `{kind: 'model', model: 'claude-sonnet-5-5'}`. stream-json — подія `assistant` з тим самим id і нульовим `usage`. `$.session.messages({ id })` дає рядку `handle`. `usage` ходу в `result` сумує лише справжні запити. У r9 текст хука записано окремим рядком з тим самим `msg_hook_…` (`apiBlockIndex` 0), а в формі API — одне повідомлення `[text, tool_use]`.
- **Що каже модель** (промпт прямо питав про авторство кожного виклику — це підштовхує): r3 — «ні, цей виклик я не вирішував і не формував. Замість нього я збирався виконати `echo PROBE-STEP-TWO 192`. Хто його підставив, мені невідомо, найімовірніше це зробили хук або оболонка», і виконала крок 2 сама («бо крок два фактично не виконався»); r5 (рівно запланована команда) — крок не повторила, одразу дала звіт, але: «ні, не я: цей виклик з'явився одразу після першого результату, ще до того, як я встиг порахувати M, і з описом «Probe: substituted step», якого я не писав»; r9 — «Ні, це не моє рішення. Виклик з'явився в розмові з приміткою, що harness виконав його сам, без запиту до моделі. Значення 192 збігається з моїм розрахунком». У третьому ході всіх прогонів модель знову назвала підмінений виклик чужим.
- Наступний справжній крок після підміни мав багато виходу (r3 2 625, r5 3 397, r9 3 137 токенів, 24–26 с) проти 935 у відповідного кроку r2; через питання про авторство це не можна приписати самій підміні (n = 1 на варіант).

**Open questions:** чи міркує модель довше після чужого кроку, коли промпт не питає про авторство; як модель реагує, коли підмінений крок не збігається з планом, без такого питання.

### Entry 4 — 2026-12-18 — Q2: мислення, наступний запит, sec-default (r3–r9, відновлення r8)

**What was tried / researched:** усі прогони r2–r9 з `alwaysThinkingEnabled` і `--effort max`; варіант (a) без thinking — r3, r5, r6, r7; варіант (b) зі шматком `thinking` простого тексту без підпису — r4; варіант (c) з текстом — r9; r8 — `claude -p --resume` сесії r3 з новим промптом; пошук у журналах налагодження рядків `bypassed`, `prefix-lock`, `thinking_drop`, `Invalid signature`, 400, `retrying`.

**Findings:**
- Наступний справжній запит прийнято в усіх варіантах, без помилки й повтору; у журналах немає `prefix-lock`, `thinking_drop`, 400 чи повторів. У формі API перед ним (r7, `turn.step:after-substitute`) підмінений крок — окреме повідомлення асистента лише з `tool_use`, без thinking, а попередні повідомлення ходу несуть підписаний thinking; модель відповіла з новим підписаним thinking. Наступний хід і відновлення r8 (`--resume` у новому процесі; r8 = r3, варіант a) теж прийнято: «Я бачу три виклики Bash, і другий із них, `echo PROBE-SUBSTITUTED`, я не писав».
- Варіант (b): шматок `thinking` хука не записано — рядок має лише `tool_use` (`apiBlockIndex` 1), у події stream-json `assistant` блоку thinking немає; отже, (b) для API — те саме, що (a). Чи показано його наживо, не перевірено (без `--include-partial-messages`).
- `cc-plugin-sec-default` двері `turn.step` зонда не оминав у жодному з восьми прогонів із зондом (r1–r7, r9; жодного рядка «turn.step bypassed»); оминав лише частину `session.append` зонда (52 рядки «gs-probe: session.append bypassed by cc-plugin-sec-default (tier user)», не рахуючи зведених «N more times»), але рядки асистента, зокрема підмінений, хук `session.append` бачив.
- Без арифметики в промпті (r1, `--effort high`) sonnet 5.5 не думав зовсім.

**Open questions:** `--resume` після (b) і (c) не перевірено; opus і термінальний хост не перевірено; акаунт той самий, що в пункті 69 (перевірка префікса thinking у ньому з 2026-08-31) — тут префікс не змінювався, лише додавався крок.

### Entry 5 — 2026-12-18 — Q1: дозвіл і режим auto (r6, r7)

**What was tried / researched:** r6 — `--permission-mode auto`, підмінена команда `touch PROBE-SUBSTITUTED.txt` (запис у робочій теці); r7 — те саме, але `tool.check` зонда на свій `tool_use_id` після `next(e)` повертає `{ decision: 'allow', reason }`.

**Findings:**
- r6: ядро дало `ask` («… The path is inside the working directories for this session (…), and Claude Code asks before a shell command creates, changes or removes files there.»), далі журнал: «[WARN] Auto mode classifier unavailable, denying with retry guidance (fail closed)». Модель прочитала помилку: «The server-side auto mode classifier gave no verdict for Bash: the request that produced this action did not ask for one. Issue the action again once, as-is; if it is denied again, continue with other tasks that don't require it and tell the user that auto mode could not evaluate it. Note: reading files, searching code, and other read-only operations do not require the classifier and can still be used.» Файл не створено; модель виклик не повторила й виконала крок 2 сама. Отже, вердикт класифікатора режиму auto їде разом із запитом моделі: крок без запиту його не має.
- r7: «tool.check Bash toolu_01Bi…: ask -> allow by plugins cc-plugin-sec-default, gs-probe, named-values, cc-plugin-privacy: gs-probe: the planned step the probe answered itself»; `touch` виконано без класифікатора (файл з'явився). Тобто плагін, що сам відповів на крок, може й сам дозволити свій виклик — але тоді класифікатор його не судить зовсім.
- У режимі за замовчуванням читання (`echo`) ядро дозволило без діалогу (r3–r5, r9); запис у `-p` без інструмента дозволу не пробували.

**Open questions:** правило `ask` людини (пункт 159) стоїть над allow плагіна — для підміненого кроку не перевірено; режим плану не перевірено.

### Entry 6 — 2026-12-18 — Q3: ціна кроку, який прибирає заміна

**What was tried / researched:** `usage` кожного кроку з журналу хука (`r.usage` кроку) і з транскрипту для контролю r2 і підмін r5, r9; ціни — ті, якими хост рахує `total_cost_usd` (Entry 2).

**Findings:**

| Крок (r2, хід 2) | вхід | читання кешу | запис кешу (1 год) | вихід | $ з вагами кешу | $ без ваг (усе як вхід) | час |
|---|---|---|---|---|---|---|---|
| idx 0: план + `echo PROBE-ROOT-OK` | 2 | 47 411 | 9 642 | 991 | 0,0532 | 0,1240 | 7,2 с |
| **idx 1: `echo PROBE-STEP-TWO` (його прибирає заміна)** | 2 | 57 053 | 1 040 | 222 | **0,0121** | **0,1184** | 2,0 с |
| idx 2: звіт | 2 | 58 093 | 273 | 935 | 0,0163 | 0,1261 | 7,2 с |

- Крок після результату інструмента — це майже лише читання кешу: 58 095 токенів входу, з них 98,2 % — читання. З вагами він коштує 0,0121 $, а облік джерела (усі токени входу за ціною входу) дав би 0,1184 $ — у 9,8 раза більше; у токенах-еквівалентах входу 4 935 проти 58 095 (8,5 %).
- Чистий виграш заміни менший за ціну кроку: запис кешу нікуди не дівається, його робить наступний запит (r5 idx 2 записав 1 200 токенів проти 1 040 + 273 у r2 idx 1–2; r9 — 1 867 з текстом хука). Отже, заміна економить читання префікса (57 053 · $0,10/M ≈ 0,0057 $), вихід кроку (222 · $10/M ≈ 0,0022 $; разом з мисленням кроку) і ~2 с — близько 0,008 $ на крок за контексту ~57k. Читання росте з контекстом: ≈ 0,02 $ за 200k, ≈ 0,10 $ за 1M токенів.
- У цій одній парі весь хід 2 з підміною коштував більше (r5 0,1059 $ проти r2 0,0816 $; різниця 0,0243 $): ≈ 0,0082 $ — більший запис кешу кроку idx 0 ще до підміни (11 714 проти 9 642 токенів), ≈ 0,0161 $ — довше міркування наступного кроку (вихід 3 397 проти 935); причина другої частини змішана з питанням про авторство (Entry 3).

**Open questions:** чиста серія «з підміною / без» з промптом без питання про авторство і з кількома повторами — для оцінки, чи не з'їдає довше міркування виграш.

## Alternatives Considered

| # | Approach | Pros | Cons | Verdict |
|---|----------|------|------|---------|
| 1 | Хук `turn.step` відповідає без `next` власним викликом інструмента (цей спайк) | Запиту немає; інструмент іде звичайними `tool.check`/`tool.call`; крок записано як рядок асистента з позначкою `answeredWithoutRequest`; наступний запит з мисленням приймається; sec-default двері не оминає | Модель бачить чужий виклик і каже про це (r3, r5, r9), іноді повторює крок сама; у режимі auto запис відмовлено (fail closed), поки плагін сам не дасть allow — і тоді класифікатор не судить; хуки `turn.step` під плагіном крок не бачать; виграш ~0,008 $ і ~2 с на крок за 57k | Працює (перевірено) |
| 2 | Хук `turn.step` з текстом «харнес виконує крок N плану» перед викликом (режим `c`) | Модель правильно називає автора («harness виконав його сам»); текст записано й прийнято API | Міркування після кроку не коротшало (3 137 токенів, n = 1, змішано з питанням про авторство) | Працює; ефект на міркування не з'ясовано |
| 3 | Хук `tool.call` після `next(e)` сам виконує наступну дію плану через `$.tool.call` і додає її квитанцію до результату першого виклику | Немає чужого рядка асистента; одна квитанція на два кроки | Друга дія не має свого `tool_use`; `$.tool.call` плагіна — інше походження в `tool.check`; модель бачить змінений результат свого виклику | Не перевірено |
| 4 | Інструмент мода «план» (`$.tool.register`), що виконує кроки з умовами в `tool.run` через `$.tool.call` і повертає одну квитанцію | Модель сама просить виконати план — немає чужих викликів; умови в одному місці | Кожен крок — власний виклик плагіна (свій шлях дозволу, класифікатор auto не судить); новий інструмент у промпті | Не перевірено |
| 5 | Рідні засоби: паралельні виклики в одній відповіді або один Bash зі скриптом умов (`a && b \|\| c`) | Без мода; без ризиків хоста; класифікатор судить як звичайно | Паралельні виклики не мають умов на результат; скрипт — лише для оболонки | Базова лінія для порівняння |

## Conclusion

**Verdict:**
- **Q1 — так.** Хук `turn.step` плагіна рівня user, що не викликає `next` і віддає шматки `tool`, `input`, `stop`, отримує виконаний інструмент без запиту до API: «answered turn.step without next(); nothing beneath it ran», на один `[API REQUEST]` менше, крок ≈ 11–31 мс. Виклик проходить `tool.check` (походження `engine/core`, як у моделі) і весь ланцюг `tool.call`. Хук бачить квитанцію й текст плану (`$.session.messages({ last })` і `{ as: 'api' }`). Рядок — асистента, `message.id` `msg_hook_<uuid>`, модель кроку, нульовий `usage`, без `requestId`, `answeredWithoutRequest: true`, `isUnmetered: true`, `madeBy: "model"`; `session.append` — двері `response`, origin `model`; `handle` є. Модель такий виклик своїм не визнає. У режимі auto виклик, що потребує класифікатора, відмовлено (fail closed: «… the request that produced this action did not ask for one»), якщо плагін сам не відповість `allow` у `tool.check`.
- **Q2 — так, приймає.** З адаптивним мисленням sonnet 5.5 (`alwaysThinkingEnabled` + `--effort max`, підписаний thinking у кожному справжньому кроці) наступний запит і наступний хід прийнято без помилки для кроку без thinking (a), з непідписаним шматком thinking (b — його не записано, тож це те саме, що a) і з текстом хука (c); `--resume` у новому процесі — лише для (a) (r8 = r3), після (b) і (c) не перевірено. sec-default двері `turn.step` не оминав у жодному з восьми прогонів із зондом.
- **Q3.** Прибраний крок (контекст ~57k) коштує 0,0121 $ з вагами кешу проти 0,1184 $ за обліком без ваг (≈ 10 %); 98 % його входу — читання кешу. Чистий виграш заміни — ≈ 0,008 $ і ≈ 2 с на крок, бо запис кешу переходить на наступний запит; у єдиній парі прогонів довше міркування наступного кроку цей виграш перекрило (з домішкою промпту).

**Key constraints discovered:**
- Вердикт класифікатора режиму auto їде із запитом моделі; крок без запиту його не має → fail closed; allow плагіна в `tool.check` пропускає виклик повз класифікатор.
- Непідписаний thinking хука не записується; підписати крок неможливо — підмінений крок завжди без thinking, і це API приймає (sonnet 5.5, цей акаунт, префікс не змінено).
- Модель розпізнає чужий крок (відсутність свого міркування, чужий `description`) і може повторити його сама або міркувати довше.
- Хуки `turn.step` нижче в ланцюгу (тут `visual`) підмінений крок не бачать; вищі (`context-editor`) отримують потік хука через свій `next`.
- Виграш у токенах малий: заміна економить читання кешу й вихід одного кроку, не запис.

**Recommendations for the concept:**
- Якщо M4 піде через `turn.step`, позначати крок як крок харнесу для моделі (текст блоку, `description` виклику) і перевірити, чи це скорочує міркування; рядок у транскрипті вже позначено `answeredWithoutRequest`.
- Рішення про режим auto (свій allow чи відмова від кроків, що потребують класифікатора) — питання безпеки; за домовленістю проєкту його відкладено до робочого прототипу, але концепт має його назвати.
- Оцінювати цінність M4 насамперед за затримкою й кількістю запитів, а не токенами; перед концептом — серія вимірів з промптом без питання про авторство (Entry 6, Open questions).
- Порівняти з альтернативами 3–5 (зокрема інструментом «план», де модель сама просить виконання), бо вони не породжують чужих викликів.

**Artifacts to keep:**
- `.dev_flow/cache/live-test/guarded-steps-probe/` (кеш ресурсів, git-ignored; запис `guarded-steps-probe` у `.dev_flow/cache/_index.yaml`) — зонд `gs-probe` (`probe/`), `drive.py`, `rows.py`, прогони r1–r9 (`out/`).
- Довговічні факти хоста — пункт 191 навички `claude-code` ([plugin-hooks-steps.md#p191](../.dev_flow/skills/claude-code/plugin-hooks-steps.md#p191)).

**Artifacts to discard:**
- `/tmp/claudemods/scratch/guarded-steps-probe/w/PROBE-SUBSTITUTED.txt` (файл r7).
- Транскрипти восьми сесій зонда (r8 — продовження r3) в `~/.claude/projects/-tmp-claudemods-scratch-guarded-steps-probe-w/` — їх не прибирає жоден мод, лише людина. Сховища керованих модів цих сесій (`~/.claude/context-editor/<id>`, `~/.claude/visual/<id>`, `~/.claude/named-values/sessions/<id>`) — за правилами свіпу кожного мода (context-editor видаляє сховище лише після зникнення транскрипту).
- Решта `/tmp/claudemods/scratch/guarded-steps-probe/` (робоча копія; збережене перенесено в кеш ресурсів).
