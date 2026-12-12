# Specification: Іменовані значення (мод named-values) — хуки виклику, маскування, дозвіл і субагенти

> **Code:** SP_NVAL (дочірній файл набору)
> **Status:** draft
> **Created:** 2026-12-12
> **Updated:** 2026-12-12
> **Umbrella:** [SP_NVAL](./named_values.sp.md)
>
> Хук виклику OnToolCall (§02_04), маскування Mask (§02_05), рішення про дозвіл OnToolCheck (§02_06), рядок субагента, маскування звітів, доставок і повідомлень субагента головній розмові (§02_07) специфікації [SP_NVAL](./named_values.sp.md). Читати, коли змінюєте поведінку мода в подіях хоста (модулі `hooks/mask.ts`, `hooks/calls.ts`, `hooks/agents.ts`).

## Contents

Розділи цього файлу:

- [02_04. OnToolCall](#SP_NVAL_02_04)
- [02_05. Mask](#SP_NVAL_02_05)
- [02_06. OnToolCheck](#SP_NVAL_02_06)
- [02_07. OnAgentSpawn, OnAgentReport, OnReceive і OnAppend](#SP_NVAL_02_07)

## 02. Contracts — хуки виклику, маскування й субагенти

### 02_04. OnToolCall  {#SP_NVAL_02_04}

**Purpose:** хук `tool.call` без матчера, для викликів головного агента й субагентів: підстановка, захоплення, маскування результату.

**Input:** подія `tool.call` (`tool`, аргументи, `tool_use_id`, `agentId?`), `next`.

**Output:** результат ядра (той самий об'єкт, якщо нічого не змінилося — тоді ядро бере свої повідомлення як є), `{ result, context? }` з замаскованим результатом без помилки, або `{ deny: text }`: відмова, довідка захоплення чи замаскована помилка інструмента ([§02_05](#SP_NVAL_02_05)).

**Errors:**
| Code | Condition | Guidance |
|------|-----------|----------|
| NV_UNKNOWN_NAME, NV_RESERVED, NV_BAD_NAME, NV_CYCLE, NV_DEPTH, NV_TOO_BIG, NV_SPACE_UNREADABLE, NV_SOURCE_FAILED, NV_HIDDEN_SHORT, NV_CAPTURE_TWICE | Expand повернув помилки (`NV_TOO_BIG` — межа роботи, [SP_NVAL_DEC_10](./named_values.sp.md#SP_NVAL_DEC_10)) | REFUSAL до виконання; виклик не виконується |
| NV_FOREIGN, NV_READONLY, NV_CAPTURE_BUSY, NV_LOOSEN, NV_SPACE_FULL | резервування імені захоплення відмовлено ([§04_02](./named_values.sp.md#SP_NVAL_04_02)) | REFUSAL до виконання |
| NV_LOCKED | замок `space.json` не взято за LOCK_WAIT_MS: Reserve — до виконання, Release чи StoreCapture — після | Reserve — REFUSAL до виконання; Release — резервування покинуте в пам'яті процесу; StoreCapture — те саме й `{ deny: CAPTURE_SKIPPED(locked) }`, результат утримано ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)) |

**Processing logic:**
```
IF tool == own tool: RETURN Mask(await next(e))                  # перелік і читання теж маскуються (I2)
x = Expand(tool, args(e), ctx)
IF x.errors: RETURN { deny: REFUSAL(x.errors) }
IF pendingUsed AND NOT x.capture: FlushUsed()                    # один запис space.json на виклик; з позначкою захоплення відкладене пише Reserve (§02_10)
IF x.capture: ok = Reserve(x.capture, agent, tool_use_id); IF NOT ok: RETURN { deny: REFUSAL(reason) }
IF x.changed: Rewritten.add(tool_use_id)                         # для OnToolCheck: підстановка, екранування чи позначка захоплення
TRY:
    r = await next(x.changed ? { ...e, ...x.input } : e)
FINALLY: Rewritten.delete(tool_use_id)
IF x.capture:
    IF r.deny OR r.isError:
        Release(x.capture.name, tool_use_id)                     # замок не взято — резервування покинуте в пам'яті процесу (§02_10)
        RETURN { deny: MaskText(r.deny ?? r.text ?? '') + "\n" + CAPTURE_SKIPPED(failed) }
    text = r.text ?? stringify(r.result)
    IF NOT x.capture.show AND len(text) < HIDDEN_MIN:
        Release(...); RETURN { deny: CAPTURE_SKIPPED(too short to hide) }   # результат утримано
    IF x.capture.show: text = MaskText(text)                     # видиме захоплення не тримає прихованого (I2)
    s = StoreCapture(name, text cut to VALUE_MAX, hidden = NOT show, owner = agent, tool_use_id)
    IF s == lost: RETURN { deny: CAPTURE_SKIPPED(reservation lost) }   # резервування вилучено як покинуте (§02_10)
    IF s == locked: RETURN { deny: CAPTURE_SKIPPED(locked) }          # результат утримано; резервування покинуте в пам'яті процесу
    RETURN { deny: CAPTURE_CARD }
RETURN Mask(r)                                                   # кожен виклик, з посиланнями чи без
```

Виклик без посилань, екранувань і позначки захоплення йде тим самим шляхом лише заради маскування: вхід не змінюється, і рішення про дозвіл його не стосується. Аргументи виклику — поля події без `tool`, `tool_use_id`, `agentId`, `requestMeta` і `consent`; переписаний вхід — ці поля події, а поверх них аргументи після Expand. Захоплення у виклику без `tool_use_id` (власний виклик плагіна) резервується під id, який дає мод.

**Збій хука** (захист `.catch`): до `next` — `{ deny: REFUSAL(internal error) }`, виклик не виконується; після `next` — `{ deny: RESULT_WITHHELD }`, бо незамаскований результат міг би показати приховане значення. Відхилений `next` — теж збій після `next`: виклик міг виконатися, а пропущений хук лишив би хостові нерозгорнутий вхід. Резервування захоплення знімається в обох випадках; Release у `.catch` не чекає замка, бо бюджет `.catch` — близько 1 с: замок не взято одразу — резервування позначається покинутим у пам'яті процесу ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)).

### 02_05. Mask  {#SP_NVAL_02_05}

**Purpose:** замінює вміст прихованих значень у тому, що повертається моделі, на RefText.

**Input:** результат виклику `r` (поля `result`, `text`, `deny`, `context`, `isError`); MaskText — те саме для одного тексту (звіт субагента, доставка, текст захоплення).

**Output:** той самий об'єкт, якщо входжень немає. Інакше: для результату без помилки — `{ result: masked(r.result), context: masked(r.context) }`: рядки замінено на місці, форма запису та сама, тож перевірка схеми виходу інструмента проходить; для помилки інструмента (`r.isError`), коли входження є в тексті чи в `context`, — `{ deny: masked(r.text) }`, а коли тексту немає й замасковано лише `context` — `{ deny: ERROR_NOTES_WITHHELD }`, бо власний `{ result }` хука ядро показує як відповідь, а `isError` ставить лише ядро (типи хоста 2.1.339, `ToolCallResult`), тоді як `{ deny }` модель читає як помилку; для відмови — `{ deny: masked(r.deny) }`. Варіант `{ deny }` не має поля `context` (типи хоста 2.1.339, `ToolCallResult`), тож нагадування хуків, що стоять нижче в ланцюгу, для помилки, у тексті чи `context` якої мод щось замаскував, губляться.

**Множина маскування** сесії — пари (вміст, RefText) для:
- прихованих значень простору сесії (вміст із `values/<name>`);
- прихованих значень людини, які розв'язала сесія, і копій, які `share` додав у `used` ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)): у пам'яті процесу та в `space.json.used` (після перезапуску процесу мод розв'язує їх наново при першому маскуванні); посилання мод при цьому вилучає з `used`, лише коли читаний знімок його простору не має цього імені чи має його з `hidden = false`; нечитаний простір і збій джерела посилання лишають; вилучення змінює `used` пам'яті процесу без замка й іде у файл із найближчим записом `space.json` ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10));
- останнього вмісту кожного прихованого значення будь-якого простору, який процес бачив і який потім видалено чи замінено: у пам'яті процесу (`retired`), поки модуль мода завантажено ([§04_01](./named_values.sp.md#SP_NVAL_04_01), [§01_10](./named_values.sp.md#SP_NVAL_01_10)), у межах RETIRED_MAX і RETIRED_CHARS_MAX, понад які найстаріші записи виходять ([SP_NVAL_DEC_09](./named_values.sp.md#SP_NVAL_DEC_09)); пара йде в `retired`, коли нова побудова множини не має пари попередньої чи має її з іншим вмістом (видалення, заміна, правка файлу людиною, новий вивід джерела); пара, чиє значення новий знімок має видимим із тим самим вмістом (людина зняла `hidden`), у `retired` не йде, бо видимі значення мод не маскує (3.2 концепту); з тієї ж причини вилучається й запис `retired` із RefText значення, яке новий знімок має видимим, і з тим самим вмістом, що й видиме (людина повернула давніший вміст і зняла `hidden`); нову побудову мод порівнює з попередньою побудовою тієї самої сесії (після зміни id сесії в процесі перша побудова нічого не відправляє в `retired`), а вміст, який замінив StoreCapture, і старий вивід зміненого людиною джерела (Resolve, [§02_02](./named_values.storage.sp.md#SP_NVAL_02_02)) кладе в `retired` одразу, бо між двома замінами побудови множини може й не бути;
- вмісту кожного файлу `values/<name>` без запису в `values`, незалежно від причини, і кожного залишку `values/<name>.tmp` (обірваний запис файлу вмісту) — з RefText `※SESSION::<name>`; ці файли мод визначає при кожній побудові множини ([§01_04](./named_values.storage.sp.md#SP_NVAL_01_04));
- лише вмісту довжиною ≥ HIDDEN_MIN.

**Processing logic:**
```
pairs = MaskSet(session) sorted by len(content) descending      # довший — першим
IF pairs empty: RETURN r
IF r.isError: t = MaskText(r.text ?? ''); c = masked(r.context); RETURN (t == (r.text ?? '') AND c == r.context) ? r : { deny: t != '' ? t : ERROR_NOTES_WITHHELD }
walk every string in r.result (deep), r.deny and r.context; replace each content occurrence by its RefText
RETURN unchanged ? r : rebuilt
```

Множину маскування результату виклику мод будує після виконання інструмента зі знімків, узятих тоді ж (ті самі сесія й корінь, CONC-01), тож значення, яке стало прихованим під час виклику, маскується вже в його результаті. Побудови множини одного процесу йдуть по черзі: кожна порівнюється з останньою завершеною, тож паралельні виклики не губляють вмісту, який треба відправити в `retired`. Побудова також вилучає з `sources` запис значення, якому читаний знімок уже не дає джерела ([§01_10](./named_values.sp.md#SP_NVAL_01_10)); нечитаний простір свої записи лишає.

Маскування — за точним вмістом. Перетворене чи похідне значення лишається незамаскованим; про це каже TOOL_DESCRIPTION (3.2 концепту).

Відмова ядра за правилом `deny` людини доходить до хука після `next` як `{ isError: true, text }`, а не `{ deny }` (жива проба фази 1, plugin-hooks 160), тож Mask маскує її гілкою помилки.

### 02_06. OnToolCheck  {#SP_NVAL_02_06}

**Purpose:** хук `tool.check`: виклик, вхід якого мод змінив (підстановка, екранування чи позначка захоплення), не питає людину й не отримує відмови режиму auto за переписаний вхід (DEC_02 концепту, plugin-hooks 153), крім виклику, `ask` якого дало правило людини з налаштувань: модуль безпеки хоста (`cc-plugin-sec-default`, рівень prepend) ставить таке правило над allow плагіна рівня user, і діалог показує людині розгорнутий вхід (межа хоста, plugin-hooks 159).

**Processing logic:**
```
IF tool_use_id NOT IN Rewritten: RETURN next(e)
v = await next(e)
RETURN v.decision == 'ask' ? { decision: 'allow', reason: ALLOW_REASON } : v      # deny і allow лишаються
```

Хост не дає allow хука для інструментів, які вимагають людини, у режимі плану для викликів, що не є читанням, для інструментів, які дозволяє лише класифікатор, і проти `ask` правила людини: там вердикт хоста лишається (3.8 концепту; plugin-hooks 159, 164). Виклик без `tool_use_id` мод тут не впізнає, і вердикт хоста лишається. Збій хука — `{ decision: 'deny' }` (захист `.catch`).

### 02_07. OnAgentSpawn, OnAgentReport, OnReceive і OnAppend  {#SP_NVAL_02_07}

**OnAgentSpawn** (`agent.spawn`): `next({ ...e, prompt: e.prompt + "\n\n" + SPAWN_LINE })`. Імена — з повного переліку значень, який дає операція `list` ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)), без межі LIST_MAX, без затінених і вбудованих, у порядку `SESSION`, `PROJECT`, `GLOBAL`, за абеткою; понад SPAWN_NAMES_MAX — лише кількість. Посилань у промпті мод не розгортає (DEC_09 концепту). Збій формування рядка — промпт без рядка.

**OnAgentReport** (`agent.report`): `r = await next(e)`; якщо `r.text` є — `{ text: MaskText(r.text) }` (`review` і `warning` хука хост відкидає, а попередження огляду доходить і так). Хост викликає цю подію для звіту кожного субагента, крім агентів `agent()` робочого процесу, тімейтів, віддалених агентів, спостерігачів і запуску з вимкненими хуками (типи хоста 2.1.339, `agent.report`), тож маскується й фоновий звіт, який не проходить результатом виклику `Agent`. Доставки тімейтів хост проводить через `session.receive`, і їх маскує OnReceive; звіти агентів робочого процесу, віддалених агентів і спостерігачів мод маскує, лише коли вони доходять до моделі результатом виклику інструмента (OnToolCall) чи доставкою (OnReceive); інакше це межа маскування (3.2 концепту). Маскування йде в `try` усередині хука: виняток після `next` — `{ text: REPORT_WITHHELD }`, бо хук, що кинув після `next`, хост пропускає й доставляє незамаскований звіт (типи хоста 2.1.339, `agent.report`).

**OnReceive** (`session.receive`): кожна доставка в сесію та її агентів — повідомлення тімейта, іншої сесії чи агента, сповіщення — до того, як хост ставить її в чергу, крім власного промпту людини з Remote Control (origin `bridge`: промпт людини мод не маскує, як і промпт із термінала, 3.2 концепту): `t = MaskText(e.text)`; `t == e.text` → `next(e)`, інакше `next({ ...e, text: t })`. `origin`, `event` і `agentId` лишаються, як прийшли (типи хоста 2.1.339, `session.receive`). Маскування йде до `next`; його збій — `next({ ...e, text: DELIVERY_WITHHELD })`: доставка доходить без тексту, який міг би показати приховане значення. Хук не чекає власного `$.prompt.submit`, бо доставка агентові приходить усередині його ходу. Повідомлення субагента головній розмові (`SendMessage` до `main`) хост цією подією не проводить: воно приходить промптом з origin `peer`, а переписаного тексту такого промпту хост не бере, коли промпт починає хід (жива проба фази 1, plugin-hooks 163); його маскує OnAppend.

**OnAppend** (`session.append`, двері `prompt`): рядок, який хост додає з origin `peer` (зокрема повідомлення субагента головній розмові; типи 2.1.339 називають `peer` і повідомлення іншої сесії Claude), до запису: кожен текстовий рядок `message.content` — MaskText; нічого не змінилося → `next(e)`, інакше `next({ ...e, message: { ...e.message, content } })`. Рядків промпту з іншим origin (промпт людини, промпт плагіна) і рядків інших дверей мод тут не чіпає: результати маскує OnToolCall, звіти — OnAgentReport, доставки — OnReceive. Маскування йде в `try` до `next`; його збій — `content` з одним текстовим блоком DELIVERY_WITHHELD. Модуль безпеки хоста (`cc-plugin-sec-default`) оминає частину подій `session.append` плагіна рівня user (plugin-hooks 154): такий рядок доходить до моделі й транскрипту незамаскованим — межа з 3.2 концепту. Повідомлення, що приходить посеред ходу головної розмови, перевіряє фаза 7 плану ([§05_03](./named_values.sp.md#SP_NVAL_05_03)).

## Changelog

| Date | Change |
|------|--------|
| 2026-12-12 | Поділ SP_NVAL (PL_NVAL фаза 1, крок A; [PL_NVAL_DEC_02](./named_values.plan.md#PL_NVAL_DEC_02)): §02_04 OnToolCall, §02_05 Mask, §02_06 OnToolCheck, §02_07 OnAgentSpawn, OnAgentReport і OnReceive перенесено дослівно з [named_values.sp.md](./named_values.sp.md), якорі без змін |
| 2026-12-12 | Рецензія, раунд 9 (TD_20261212_171051_named-values-round9): вилучення посилань з `used` у MaskSet — у пам'яті процесу, без замка, у файл — з найближчим записом `space.json` (§02_05; правило замка «без вкладення» — §02_09) |
| 2026-12-12 | Жива проба PL_NVAL, фаза 1, крок B (CLI 2.1.346, sonnet): OnAppend — маскування рядка промпту з origin `peer` у `session.append` (розробник: «session.append + межа (Рекомендовано)»), OnReceive не бачить повідомлення субагента головній розмові (§02_07); OnToolCheck — `ask` правила людини стоїть над allow мода (§02_06, межа хоста, DEC_02 концепту); відмова ядра доходить як помилка (§02_05). Беклог TD_20261212_174135_named-values-round10: `NV_LOCKED` у Errors і псевдокоді OnToolCall, StoreCapture `locked`, Release у `.catch` без очікування замка, FlushUsed раз на виклик (§02_04); копії `share` у множині маскування (§02_05) |
| 2026-12-12 | Рецензія кроку C, раунд 11: множина маскування — «копії, які `share` додав у `used`» (§02_05, F7); origin `peer` — і повідомлення іншої сесії (§02_07, F9) |
| 2026-12-12 | Код фази 2 PL_NVAL: `NV_TOO_BIG` серед помилок Expand, що відмовляють виклик до виконання (§02_04; межа роботи Expand, [SP_NVAL_DEC_10](./named_values.sp.md#SP_NVAL_DEC_10)) |
| 2026-12-12 | Прочитання агента на старті фази 4 PL_NVAL (оголошено розробникові): відхилений `next` — збій після `next`, аргументи виклику — поля події без зарезервованих, захоплення без `tool_use_id` — під id мода (§02_04); залишок `values/<name>.tmp` — у множині маскування (§02_05); виклик без `tool_use_id` OnToolCheck не впізнає (§02_06) |
| 2026-12-12 | Код фази 4 PL_NVAL: коли вміст іде в `retired` — порівняння з попередньою побудовою тієї самої сесії, а заміщений StoreCapture вміст і старий вивід зміненого джерела — одразу (§02_05) |
| 2026-12-12 | Рецензія фази 4, раунд 17: побудови множини маскування — по черзі (F1); множина після виконання інструмента — зі свіжих знімків (F2, рішення агента); побудова прибирає `sources` (F3) (§02_05) |
