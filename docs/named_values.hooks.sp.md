# Specification: Іменовані значення (мод named-values) — хуки виклику, маскування, дозвіл і субагенти

> **Code:** SP_NVAL (дочірній файл набору)
> **Status:** active
> **Created:** 2026-12-12
> **Updated:** 2026-12-29
> **Umbrella:** [SP_NVAL](./named_values.sp.md)
>
> Хук виклику OnToolCall (§02_04), маскування Mask (§02_05), рішення про дозвіл OnToolCheck (§02_06), рядок субагента, маскування звітів, доставок і повідомлень субагента головній розмові (§02_07), перелік значень на початку сесії (§02_12), нагадування про буквальний вміст константи (§02_13) специфікації [SP_NVAL](./named_values.sp.md). Читати, коли змінюєте поведінку мода в подіях хоста (модулі `hooks/mask.ts`, `hooks/calls.ts`, `hooks/agents.ts`, `hooks/start.ts`).

## Contents

Розділи цього файлу:

- [02_04. OnToolCall](#SP_NVAL_02_04)
- [02_05. Mask](#SP_NVAL_02_05)
- [02_06. OnToolCheck](#SP_NVAL_02_06)
- [02_07. OnAgentSpawn, OnAgentReport, OnReceive, OnAppend і OnSubmit](#SP_NVAL_02_07)
- [02_12. StartList](#SP_NVAL_02_12)
- [02_13. ConstantHint](#SP_NVAL_02_13)
- [02_20. SkillAsk](#SP_NVAL_02_20)

## 02. Contracts — хуки виклику, маскування й субагенти

### 02_04. OnToolCall  {#SP_NVAL_02_04}

**Purpose:** хук `tool.call` без матчера, для викликів головного агента й субагентів: підстановка, захоплення, маскування результату.

**Input:** подія `tool.call` (`tool`, аргументи, `tool_use_id`, `agentId?`), `next`.

**Output:** результат ядра (той самий об'єкт, якщо нічого не змінилося — тоді ядро бере свої повідомлення як є), `{ result, context? }` з замаскованим результатом без помилки й нотатками хуків нижче як вони прийшли, або `{ deny: text }`: відмова, довідка захоплення, замаскована помилка інструмента чи результат, нотатки якого мод замаскував, — текстом ([§02_05](#SP_NVAL_02_05)).

**Errors:**
| Code | Condition | Guidance |
|------|-----------|----------|
| NV_UNKNOWN_NAME, NV_RESERVED, NV_BAD_NAME, NV_BAD_CALL, NV_CYCLE, NV_DEPTH, NV_TOO_BIG, NV_SPACE_UNREADABLE, NV_SOURCE_FAILED, NV_HIDDEN_SHORT, NV_CAPTURE_TWICE | Expand повернув помилки (`NV_TOO_BIG` — межа роботи, [SP_NVAL_DEC_10](./named_values.sp.md#SP_NVAL_DEC_10)) | REFUSAL до виконання; виклик не виконується |
| NV_FOREIGN, NV_READONLY, NV_CAPTURE_BUSY, NV_LOOSEN, NV_SPACE_FULL | резервування імені захоплення відмовлено ([§04_02](./named_values.sp.md#SP_NVAL_04_02)) | REFUSAL до виконання |
| NV_LOCKED | замок `space.json` не взято за LOCK_WAIT_MS: Reserve — до виконання, Release чи StoreCapture — після | Reserve — REFUSAL до виконання; Release — резервування покинуте в пам'яті процесу; StoreCapture — те саме й `{ deny: CAPTURE_SKIPPED(locked) }`, результат утримано ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)) |

**Processing logic:**
```
IF tool == own tool: RETURN Mask(await next(e))                  # перелік, читання й посібник теж маскуються (I2)
x = Expand(tool, args(e), ctx)
IF x.errors: RETURN { deny: REFUSAL(x.errors, x.helps) }      # helps — довідка шаблонів, виклик яких відмовлено (templates §02_17)
IF pendingUsed AND NOT x.capture: FlushUsed()                    # один запис space.json на виклик; з позначкою захоплення відкладене пише Reserve (§02_10)
IF x.capture: ok = Reserve(x.capture, agent, tool_use_id); IF NOT ok: RETURN { deny: REFUSAL(reason) }
IF x.changed: Rewritten.add(tool_use_id)                         # для OnToolCheck: підстановка, екранування чи позначка захоплення
IF x.calls: TemplateLog(x.calls)                                 # templates §02_19: рядок команди шаблону людині, до next і діалогу; збій — рядок налагодження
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
m = Mask(r)                                                      # кожен виклик, з посиланнями чи без
RETURN ConstantHint(e, m)                                        # команда Bash з буквальним вмістом константи — нагадування в context (§02_13)
```

Виклик без посилань, екранувань і позначки захоплення йде тим самим шляхом лише заради маскування: вхід не змінюється, і рішення про дозвіл його не стосується. Для `list`, `read` і `guide` власного інструмента `values` хук прив'язки дає як `next` сам інструмент — `valuesNext` ([tool §02_08](./named_values.tool.sp.md#SP_NVAL_02_08)): відповідь іде до перевірки дозволу. `write`, `delete` і `share` OnToolCall передає хостові звичайним `next`: вони проходять перевірку дозволу (§02_06), і на дозволений виклик відповідає хук `tool.run` мода тим самим інструментом. Обидві відповіді OnToolCall маскує ще раз. Аргументи виклику — поля події без `tool`, `tool_use_id`, `agentId`, `requestMeta` і `consent`; переписаний вхід — ці поля події, а поверх них аргументи після Expand. Захоплення у виклику без `tool_use_id` (власний виклик плагіна) резервується під id, який дає мод. Нагадування ConstantHint — останній крок і лише після виконання: відмова мода й захоплення його не дають ([§02_13](#SP_NVAL_02_13)). Виклик шаблону команди Expand перевіряє й розгортає в полі `command` команди Bash ([templates §02_17](./named_values.templates.sp.md#SP_NVAL_02_17)); вхід змінено, тож рішення про дозвіл — як для будь-якого переписаного входу (§02_06): `ask` ядра стає `allow`, правило `ask` людини показує діалог із повним розгортанням, а правило заборони людини бачить запуск `sh`, а не команди тіла ([C_NVAL_DEC_22](./named_values.concept.md#C_NVAL_DEC_22)).

**Виклик, якого хук не бачить.** На який виклик плагін вище відповів у `tool.call` без `next`, того OnToolCall не отримує (plugin-hooks 170): посилання в ньому лишаються текстом. Так відповідають `show` і `session_view` мода `visual`, тож `named-values` має стояти в `enabledPlugins` вище за нього ([DEC_25](./named_values.sp.md#SP_NVAL_DEC_25)). Так само відповідають інструменти `context_*` мода `context-editor`; він стоїть на рівні prepend, над усіма плагінами людини, і жоден порядок `enabledPlugins` посилань у їхньому вході не розгорне.

**Збій хука** (захист `.catch`): до `next` — `{ deny: REFUSAL(internal error) }`, виклик не виконується; після `next` — `{ deny: RESULT_WITHHELD }`, бо незамаскований результат міг би показати приховане значення. Відхилений `next` — теж збій після `next`: виклик міг виконатися, а пропущений хук лишив би хостові нерозгорнутий вхід. Резервування захоплення знімається в обох випадках; Release у `.catch` не чекає замка, бо бюджет `.catch` — близько 1 с: замок не взято одразу — резервування позначається покинутим у пам'яті процесу ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)).

### 02_05. Mask  {#SP_NVAL_02_05}

**Purpose:** замінює вміст прихованих значень у тому, що повертається моделі, на RefText.

**Input:** результат виклику `r` (поля `result`, `text`, `deny`, `context`, `isError`); MaskText — те саме для одного тексту (звіт субагента, доставка, текст захоплення).

**Output:** той самий об'єкт, якщо входжень немає. Інакше:
- для результату без помилки, коли входження є лише в `r.result`, — `{ result: masked(r.result), context: r.context }`: рядки замінено на місці, форма запису та сама, тож перевірка схеми виходу інструмента проходить, а нотатки хуків нижче (`context`) ідуть ті самі;
- для результату без помилки, коли входження є в записі `context`, — `{ deny: DenyText(RESULT_AS_TEXT + '\n' + текст результату, masked(r.context)) }`: хост не бере відповіді хука `tool.call`, що змінює чи пропускає запис `context`, який дав `next`, — «returned a context without an entry a hook below attached (a hook adds to the context its next gave it; it may not leave an entry out)»; той самий масив (v3, без `ref`), рівна копія (v7, без `ref`) і дописаний у кінець запис (v5 з `ref`, v6 без) приймаються (типи хоста: `context` «Kept whole from `next`»; зонд `ctx-keep-probe` c1, CLI 2.1.347, [DEC_24](./named_values.sp.md#SP_NVAL_DEC_24)), тож без витоку мод відповідає лише `{ deny }`; текст результату — замаскований `r.text` ядра, а без нього (власний `{ result }` хука нижче) — JSON замаскованого `r.result`, замаскований ще й як текст (MaskDeep обходить лише прості об'єкти); блоки, що не є текстом (зображення), до відмови не йдуть;
- для помилки інструмента (`r.isError`), коли входження є в тексті чи в `context`, — `{ deny: DenyText(masked(r.text) або ERROR_NO_TEXT, коли тексту немає, masked(r.context)) }`, бо власний `{ result }` хука ядро показує як відповідь, а `isError` ставить лише ядро (типи хоста 2.1.339, `ToolCallResult`), тоді як `{ deny }` модель читає як помилку;
- для відмови — `{ deny: masked(r.deny) }`.

DenyText(head, notes) — `head`, а коли `notes` не порожній, далі рядок NOTES_HEAD і кожен запис з нового рядка. Варіант `{ deny }` не має поля `context` (типи хоста 2.1.339, `ToolCallResult`), тож нотатки хуків нижче, усі, а не лише ті, де мод щось замаскував, ідуть у текст відмови замаскованими й не губляться ([DEC_24](./named_values.sp.md#SP_NVAL_DEC_24)). Хост показує таку відмову після виконаного інструмента як `<tool> ran, and a plugin withheld its result: <text>`.

**Множина маскування** сесії — пари (вміст, RefText) для:
- прихованих значень простору сесії (вміст із `values/<name>`);
- прихованих значень людини, записаних як `value = …` у читаному файлі, — розв'язала їх сесія чи ні: для цього не треба нічого запускати, вміст уже в знімку файлу ([SP_NVAL_DEC_03](./named_values.sp.md#SP_NVAL_DEC_03), живий прогін фази 7);
- прихованих значень людини з джерелом (`env`, `command`), які розв'язала сесія, і копій, які `share` додав у `used` ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)): у пам'яті процесу та в `space.json.used` (після перезапуску процесу мод розв'язує їх наново при першому маскуванні); посилання мод при цьому вилучає з `used`, лише коли читаний знімок його простору не має цього імені чи має його з `hidden = false`; нечитаний простір і збій джерела посилання лишають; ці значення мод розв'язує до того, як побудова стає в чергу (абзац про чергу нижче); вилучення змінює `used` пам'яті процесу без замка й іде у файл із найближчим записом `space.json` ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10));
- останнього вмісту кожного прихованого значення будь-якого простору, який процес бачив і який потім видалено чи замінено: у пам'яті процесу (`retired`), поки модуль мода завантажено ([§04_01](./named_values.sp.md#SP_NVAL_04_01), [§01_10](./named_values.data.sp.md#SP_NVAL_01_10)), у межах RETIRED_MAX і RETIRED_CHARS_MAX, понад які найстаріші записи виходять ([SP_NVAL_DEC_09](./named_values.sp.md#SP_NVAL_DEC_09)); пара йде в `retired`, коли нова побудова множини не має пари попередньої чи має її з іншим вмістом (видалення, заміна, правка файлу людиною, новий вивід джерела); пара, чиє значення новий знімок має видимим із тим самим вмістом (людина зняла `hidden`), у `retired` не йде, бо видимі значення мод не маскує (3.2 концепту); з тієї ж причини вилучається й запис `retired` із RefText значення, яке новий знімок має видимим, і з тим самим вмістом, що й видиме (людина повернула давніший вміст і зняла `hidden`); нову побудову мод порівнює з попередньою побудовою тієї самої сесії (після зміни id сесії в процесі перша побудова нічого не відправляє в `retired`), а вміст, який замінив StoreCapture, вміст прихованого значення, яке `write` чи `share` замінив або `delete` видалив ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)), і старий вивід зміненого людиною джерела (Resolve, [§02_02](./named_values.storage.sp.md#SP_NVAL_02_02)) кладе в `retired` одразу, бо між двома замінами побудови множини може й не бути;
- вмісту кожного файлу `values/<name>` без запису в `values`, незалежно від причини, і кожного залишку `values/<name>.tmp` (обірваний запис файлу вмісту) — з RefText `※SESSION::<name>`; ці файли мод визначає при кожній побудові множини ([§01_04](./named_values.storage.sp.md#SP_NVAL_01_04));
- лише вмісту довжиною ≥ HIDDEN_MIN.

**Processing logic:**
```
pairs = MaskSet(session) sorted by len(content) descending      # довший — першим
IF pairs empty: RETURN r
IF r.deny: t = MaskText(r.deny); RETURN t == r.deny ? r : { deny: t }
c = masked(r.context)                                      # every entry; the same array when untouched
IF r.isError:
    t = MaskText(r.text ?? '')
    IF t == (r.text ?? '') AND c == r.context: RETURN r
    RETURN { deny: DenyText(t != '' ? t : ERROR_NO_TEXT, c) }
res = masked(r.result)                                     # every string, deep; the same object when untouched
IF res == r.result AND c == r.context: RETURN r
IF c == r.context: RETURN c absent ? { result: res } : { result: res, context: c }   # the notes as next gave them
text = r.text != absent ? MaskText(r.text) : MaskText(TextOf(res))    # TextOf: a string as it is, else its JSON; MaskText again: MaskDeep skips an object that is not plain
RETURN { deny: DenyText(RESULT_AS_TEXT + '\n' + text, c) }

DenyText(head, c) = c empty or absent ? head : head + '\n' + NOTES_HEAD + '\n' + join(c, '\n')
```

Множину маскування результату виклику мод будує після виконання інструмента зі знімків, узятих тоді ж (ті самі сесія й корінь, CONC-01), тож значення, яке стало прихованим під час виклику, маскується вже в його результаті. Побудови множини одного процесу йдуть по черзі: кожна порівнюється з останньою завершеною, тож паралельні виклики не гублять вмісту, який треба відправити в `retired`. Очікування в цій черзі хост рахує у власний бюджет хука (10 с, plugin-hooks 100: годинник стоїть, лише поки в польоті `next` чи виклик `$` цього хука, типи 2.1.339), тож у черзі джерело не запускається: приховані значення людини з `used` — єдиний крок побудови, який може запустити джерело, — мод розв'язує до входу в чергу, у власному очікуванні виклику `$`. Джерело, яке в побудові не відповіло, наступні побудови не запускають, доки файл людини тримає той самий запис і не минуло FAILED_RETRY_MS (`failed`, [§01_10](./named_values.data.sp.md#SP_NVAL_01_10)); розв'язання виклику (Expand) запускає його, як завжди, і вдалий вивід побудова бере з `sources`. Тож хук доставки чи звіту не чекає в черзі чужого джерела й не перебирає бюджету (N1, раунд 18). Побудова також вилучає з `sources` запис значення, якому читаний знімок уже не дає джерела ([§01_10](./named_values.data.sp.md#SP_NVAL_01_10)); нечитаний простір свої записи лишає.

Маскування — за точним вмістом. Перетворене чи похідне значення лишається незамаскованим; про це каже TOOL_DESCRIPTION (3.2 концепту).

Відмова ядра за правилом `deny` людини доходить до хука після `next` як `{ isError: true, text }`, а не `{ deny }` (жива проба фази 1, plugin-hooks 160), тож Mask маскує її гілкою помилки.

### 02_06. OnToolCheck  {#SP_NVAL_02_06}

**Purpose:** хук `tool.check`: виклик, вхід якого мод змінив (підстановка, екранування чи позначка захоплення), і зміна власного інструмента (`write`, `delete`, `share` — `list`, `read` і `guide` до перевірки не доходять, [tool §02_08](./named_values.tool.sp.md#SP_NVAL_02_08)) не питає людину й не отримує відмови режиму auto за переписаний вхід (DEC_02 концепту, plugin-hooks 153), крім виклику, `ask` якого дало правило людини з налаштувань: модуль безпеки хоста (`cc-plugin-sec-default`, рівень prepend) ставить таке правило над allow плагіна рівня user, і діалог показує людині розгорнутий вхід (межа хоста, plugin-hooks 159).

**Processing logic:**
```
own = e.tool == ownTool                                                             # зміна власного інструмента
IF NOT own AND tool_use_id NOT IN Rewritten: RETURN next(e)
v = await next(e)
RETURN v.decision == 'ask' ? { decision: 'allow', reason: own ? ALLOW_OWN_REASON : ALLOW_REASON } : v      # deny і allow лишаються
```

Хост не дає allow хука для інструментів, які вимагають людини, у режимі плану для викликів, що не є читанням, для інструментів, які дозволяє лише класифікатор, і проти `ask` правила людини: там вердикт хоста лишається (3.8 концепту; plugin-hooks 159, 164). Виклик без `tool_use_id`, крім власного інструмента, мод тут не впізнає, і вердикт хоста лишається; виклик чи запит `values` без `tool_use_id` (`$.tool.call` чи `$.tool.check` іншого плагіна) отримує `allow` з ALLOW_OWN_REASON, як і з ним. Збій хука — `{ decision: 'deny' }` (захист `.catch`).

### 02_07. OnAgentSpawn, OnAgentReport, OnReceive, OnAppend і OnSubmit  {#SP_NVAL_02_07}

**OnAgentSpawn** (`agent.spawn`): `next({ ...e, prompt: e.prompt + "\n\n" + SPAWN_LINE })`. Рядок будує свіжа операція: `pairs` — MaskSet ([§02_05](#SP_NVAL_02_05)); константи — ListConstants(op, [SESSION, PROJECT, GLOBAL], show = MaskText(·, `pairs`)) без затінених ([storage §02_14](./named_values.storage.sp.md#SP_NVAL_02_14)), кожна — CONSTANT_ROW без примітки, а шаблон команди — TemplateRow без затінення в частині шаблонів ([templates §02_18](./named_values.templates.sp.md#SP_NVAL_02_18)), ще раз цілком через MaskText; решта — імена повного переліку значень, який дає операція `list` ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)), без межі LIST_MAX, без затінених, вбудованих, констант і шаблонів, у порядку `SESSION`, `PROJECT`, `GLOBAL`, за абеткою. Позиції йдуть по черзі, доки їх не більше SPAWN_NAMES_MAX і рядок не довший за SPAWN_LINE_MAX; решта — кількістю ([data §01_08](./named_values.data.sp.md#SP_NVAL_01_08)). Посилань у промпті мод не розгортає (DEC_09 концепту). Збій формування рядка — промпт без рядка.

**OnAgentReport** (`agent.report`): `r = await next(e)`; якщо `r.text` є — `{ text: MaskText(r.text) }` (`review` і `warning` хука хост відкидає, а попередження огляду доходить і так). Хост викликає цю подію для звіту кожного субагента, крім агентів `agent()` робочого процесу, тімейтів, віддалених агентів, спостерігачів і запуску з вимкненими хуками (типи хоста 2.1.339, `agent.report`), тож маскується й фоновий звіт, який не проходить результатом виклику `Agent`. Доставки тімейтів хост проводить через `session.receive`, і їх маскує OnReceive; звіти агентів робочого процесу, віддалених агентів і спостерігачів мод маскує, лише коли вони доходять до моделі результатом виклику інструмента (OnToolCall) чи доставкою (OnReceive); інакше це межа маскування (3.2 концепту). Маскування йде в `try` усередині хука: виняток після `next` — `{ text: REPORT_WITHHELD }`, бо хук, що кинув після `next`, хост пропускає й доставляє незамаскований звіт (типи хоста 2.1.339, `agent.report`).

**OnReceive** (`session.receive`): кожна доставка в сесію та її агентів — повідомлення тімейта, іншої сесії чи агента, сповіщення — до того, як хост ставить її в чергу, крім власного промпту людини з Remote Control (origin `bridge`: промпт людини мод не маскує, як і промпт із термінала, 3.2 концепту): `t = MaskText(e.text)`; `t == e.text` → `next(e)`, інакше `next({ ...e, text: t })`. `origin`, `event` і `agentId` лишаються, як прийшли (типи хоста 2.1.339, `session.receive`). Маскування йде до `next`; його збій — `next({ ...e, text: DELIVERY_WITHHELD })`: доставка доходить без тексту, який міг би показати приховане значення. Хук не чекає власного `$.prompt.submit`, бо доставка агентові приходить усередині його ходу. Повідомлення субагента головній розмові (`SendMessage` до `main`) хост цією подією не проводить: воно приходить промптом з origin `peer`, а переписаного тексту такого промпту хост не бере, коли промпт починає хід (жива проба фази 1, plugin-hooks 163): тоді його маскує OnAppend, а посеред ходу — OnSubmit.

**OnAppend** (`session.append`, двері `prompt` і `delivery`): рядок, який хост додає з origin `peer` (зокрема повідомлення субагента головній розмові; типи 2.1.339 називають `peer` і повідомлення іншої сесії Claude) — рядок промпту дверей `prompt` чи вкладення `queued_command` дверей `delivery`, — до запису: кожен текстовий рядок `message.content` — MaskText; нічого не змінилося → `next(e)`, інакше `next({ ...e, message: { ...e.message, content } })`. Рядків з іншим origin (промпт людини, повідомлення людини, набране посеред ходу, промпт плагіна), інших вкладень і рядків інших дверей мод тут не чіпає: результати маскує OnToolCall, звіти — OnAgentReport, доставки — OnReceive. Маскування йде в `try` до `next`; його збій — `content` з одним текстовим блоком DELIVERY_WITHHELD. Модуль безпеки хоста (`cc-plugin-sec-default`) оминає частину подій `session.append` плагіна рівня user (plugin-hooks 154): такий рядок доходить до моделі й транскрипту незамаскованим — межа з 3.2 концепту. Посеред ходу головної розмови таке повідомлення хост спершу подає подією `prompt.submit` (його маскує OnSubmit), а потім додає вкладенням `queued_command` дверей `delivery`: у живому прогоні фази 7 (CLI 2.1.346, обидва хости) текст вкладення вже приходив замаскованим, тож OnAppend на цих дверях — запас на випадок, коли переписаного тексту хост не візьме: копія мода з вимкненим OnSubmit показала, що хост бере й переписаний текст рядка дверей `delivery` (plugin-hooks 178). Транскрипт головної розмови при цьому тримає первісний текст повідомлення: з OnSubmit — у полі `origin.body` вкладення, якого жодна подія плагіна не несе (у подіях `origin` має лише `kind`), бо хост прибирає це поле лише тоді, коли `content` рядка справді змінено; з одним OnAppend — у записі черги, текст якого хост бере лише з `prompt.submit` (plugin-hooks 172, 178). Модель вмісту не отримує в жодному з варіантів; транскрипт його тримає — межа з 3.2 концепту.

**OnSubmit** (`prompt.submit`): промпт з origin `peer`, який хост доставляє в хід, що йде (`turnId` є; зокрема повідомлення субагента головній розмові посеред її ходу): `t = MaskText(e.text)`; `t == e.text` → `next(e)`, інакше `next({ ...e, text: t })`. Переписаний текст такого промпту хост бере (типи 2.1.339, `isMeta` і `turnId`; живий прогін фази 7: «prompt.submit: text rewritten by a hook»), і замаскований текст доходить до запису черги, вкладення `queued_command` і запиту до моделі (plugin-hooks 171). Промпт, що починає хід (без `turnId`), переписаного тексту не бере (plugin-hooks 163) — його маскує OnAppend; промптів з іншим origin мод не чіпає. Маскування йде в `try` до `next`; його збій — `next({ ...e, text: DELIVERY_WITHHELD })`. Кожне маскування OnAppend і OnSubmit пише рядок налагодження без вмісту, що називає двері чи подію.

**Збій хука прив'язки.** Кожен із п'яти хуків має `.catch` з тією самою відповіддю, що й його гілка збою: промпт субагента без рядка, звіт REPORT_WITHHELD (спожитий звіт — як прийшов), доставка DELIVERY_WITHHELD (промпт людини з Remote Control — як прийшов), рядок з origin `peer` дверей `prompt` чи `delivery` — один текстовий блок DELIVERY_WITHHELD (інший рядок — як прийшов), промпт `peer`, доставлений у хід, — текст DELIVERY_WITHHELD (інший промпт — як прийшов): хук, що кинув виняток, хост пропускає, і звіт чи доставка пішли б незамаскованими. Залежності події, які не прочиталися (сесія, корінь, домашня тека), ведуть у ті самі гілки.

### 02_12. StartList  {#SP_NVAL_02_12}

Перелік значень простору проєкту й глобального на початку сесії ([3.10 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_10), [C_NVAL_DEC_19](./named_values.concept.md#C_NVAL_DEC_19)).

**Подія.** Той самий хук `prompt.submit`, що й OnSubmit ([§02_07](#SP_NVAL_02_07)): модуль може зареєструвати подію без зіставника лише раз, тож хук спершу будує StartList і додає перелік до контексту події, а тоді передає її OnSubmit, що кличе один `next`. Умови двох кроків не перетинаються: StartList — промпт без `turnId` і не `peer`, OnSubmit — промпт `peer` з `turnId`.

**Коли.** Промпт без `turnId` (він починає хід головної розмови) з origin, відмінним від `peer` (origin відсутній — промпт людини), сесії, якої ще немає в `listed` — множині id сесій у пам'яті модуля поза ResolveContext; вона тримається, поки модуль мода завантажено ([SP_NVAL_DEC_13](./named_values.sp.md#SP_NVAL_DEC_13)). Сесію мод додає в `listed` до того, як будує текст: порожній перелік і збій не повторюються на наступних промптах. Промпт з `turnId` і промпт `peer` сесії в `listed` не додають. Промпт, який ланцюг відкинув (`{ drop: <причина> }` у відповіді OnSubmit; `drop: undefined` — промпт увійшов), не ввійшов: коли він ніс перелік, сесія виходить із `listed` (AfterSubmit), і перелік дає наступний промпт; порожній перелік і збій лишаються в `listed`. Подія не несе `agentId`: промпт субагента приходить подією `agent.spawn`, і його рядок дає OnAgentSpawn.

**Текст.** Свіжа операція, як для `valuesNext` ([tool §02_08](./named_values.tool.sp.md#SP_NVAL_02_08)): `pairs` — MaskSet ([§02_05](#SP_NVAL_02_05)). Спершу рядки констант: ListConstants(op, [PROJECT, GLOBAL], show = MaskText(·, `pairs`)) ([storage §02_14](./named_values.storage.sp.md#SP_NVAL_02_14)) — вбудовані константи, тоді константи `PROJECT` і `GLOBAL`, кожна — CONSTANT_ROW з приміткою й затіненням ([data §01_08](./named_values.data.sp.md#SP_NVAL_01_08)), а шаблон команди з будь-яким правом — TemplateRow з затіненням ([templates §02_18](./named_values.templates.sp.md#SP_NVAL_02_18)). Далі — рядки, що дає `list` для просторів `PROJECT` і `GLOBAL` (рядок нечитаного простору теж), без значень з `readonly` і шаблонів (вони вже стоять серед констант), у її порядку й формі, з попереднім переглядом видимого вмісту через MaskText(·, `pairs`) до його обрізання, без межі LIST_MAX. Потім кожен рядок цілком ще раз проходить MaskText(·, `pairs`), як OnToolCall маскує відповідь `list` (примітка може тримати прихований вміст), і межу START_LIST_MAX рахує замаскований текст. Вбудована константа `project_root` є в кожній сесії, тож перелік з'являється завжди ([C_NVAL_DEC_20](./named_values.concept.md#C_NVAL_DEC_20)); без жодного рядка — `next(e)` без контексту. Інакше текст — START_LIST і рядки, кожен з нового рядка, доки довжина тексту не перейде START_LIST_MAX; решта рядків — їхньою кількістю в START_TAIL. Хук передає `next({ ...e, context: [...(e.context ?? []), текст] })`: модель читає контекст поруч із промптом, людина його не бачить (типи хоста 2.1.339, `PromptSubmitInput.context`).

```
StartList(e, sid):
  IF e.turnId OR e.origin?.kind == 'peer' OR sid IN listed: RETURN null
  listed.add(sid)
  op = Operation(session sid); pairs = MaskSet(op)
  show = c -> MaskText(c, pairs)
  cons = [c.params ? TemplateRow(c, withNote) : ConstantRow(c) FOR c IN ListConstants(op, [PROJECT, GLOBAL], show)]   # вбудовані, тоді PROJECT і GLOBAL
  rest = ListLines(op, show, spaces = {PROJECT, GLOBAL}, readonly = false, templates = false)   # рядки `list` без констант і шаблонів; нечитаний простір теж
  rows = [MaskText(line, pairs) FOR line IN cons + rest]                        # кожен рядок замаскований цілком
  IF rows is empty: RETURN null
  text = START_LIST; n = 0
  FOR r IN rows: IF len(text) + 1 + len(r) > START_LIST_MAX: BREAK
                 text = text + "\n" + r; n = n + 1
  IF n < len(rows): text = text + "\n" + START_TAIL(len(rows) - n)
  RETURN text

AfterSubmit(sid, text, result):          # після відповіді OnSubmit
  IF text != null AND result.drop is a string: listed.remove(sid)    # { drop: <reason> }; drop: undefined — the prompt entered
```

**Збій.** Читання просторів, MaskSet чи формування тексту кидає → рядок налагодження без вмісту (`named-values: start list failed: <error>`), промпт іде без контексту: перелік — підказка агентові, а не умова роботи. `.catch` хука `prompt.submit` лишає відповідь OnSubmit ([§02_07](#SP_NVAL_02_07)) і для StartList додає нічого.

**Межі.** Перелік стоїть один раз у хвості й застаріває посеред сесії; свіжий дає `list`. Теки навичок стоять серед вбудованих констант, перед константами просторів, тож за багатьох навичок межа START_LIST_MAX (і SPAWN_NAMES_MAX рядка субагента) обрізає першими константи просторів ([SP_NVAL_DEC_15](./named_values.sp.md#SP_NVAL_DEC_15), з тригером). Стиснення розмови, яке прибирає прихований контекст першого промпту, прибирає й перелік (3.8 концепту). Після відновлення сесії в новому процесі чи перезавантаження модуля мода перший промпт без `turnId` дає перелік знову.

### 02_13. ConstantHint  {#SP_NVAL_02_13}

**Purpose:** нагадує агентові, що команда Bash пише буквально вміст константи, і називає посилання на неї ([3.10 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_10), [C_NVAL_DEC_20](./named_values.concept.md#C_NVAL_DEC_20)): спайк [named_values_aliases](./named_values_aliases.spike.md) показав, що вказівки в описі інструмента поведінки не змінюють, а нагадування біля дії, за дослідженнями, працює.

**Коли.** Останній крок OnToolCall ([§02_04](#SP_NVAL_02_04)) для виклику інструмента `Bash` головного агента чи субагента, який пройшов до ядра й повернув результат чи помилку: відмова мода, відмова ядра у формі `{ deny }` і захоплення нагадування не дають. Поле `command` входу — як його написала модель (до Expand), не довше HINT_COMMAND_MAX символів; довшої команди мод не перевіряє.

**Константи.** ListConstants(op, [SESSION, PROJECT, GLOBAL]) операції, що будувала множину маскування після виконання ([storage §02_14](./named_values.storage.sp.md#SP_NVAL_02_14)): лише видимі константи без параметрів (тіло шаблону — не буквальний вміст команди), з вмістом, не коротшим за HINT_MIN символів, затінені теж; однаковий вміст дає одну константу — першу за порядком ListConstants (вбудована, тоді `SESSION`, `PROJECT`, `GLOBAL`), тож корінь git, що збігається з коренем проєкту, нагадування називає `project_root`. Прихованої константи мод не шукає: нагадування підтвердило б, що команда тримає секрет.

**Збіг.** Вміст стоїть у команді, символ перед ним — не літера, цифра, `_`, `.`, `-` чи `/`, а символ після нього — не літера, цифра, `_`, `.` чи `-` (вміст, що кінчається на `/`, після не перевіряється): вміст як початок довшого шляху під константою (`<вміст>/файл`) — збіг; як кінець іншого слова чи шляху — ні; сусідня тека (`<вміст>2`, `<вміст>-old`, `<вміст>.bak`) — ні, бо жодне посилання її не пише. Константи переглядаються від довшого вмісту до коротшого, і кожне входження довшого вмісту займає своє місце — і тоді, коли його константа вже вичерпала HINT_REPEAT_MAX: коротший вміст шукається лише поза всіма зайнятими місцями, тож корінь проєкту всередині будь-якого входження теки під ним окремо не рахується. Константа з однаковим вмістом — перша в порядку ListConstants; нагадування називає не більше HINT_NAMES_MAX констант.

**Частота.** Одне нагадування на виклик, до HINT_NAMES_MAX констант. Константа, про яку мод уже нагадав цьому агентові цієї сесії HINT_REPEAT_MAX разів, у нагадуванні не названа, але свої місця в команді займає: коротший вміст усередині них не шукається; `hinted` — лічильники за (сесія, агент, RefText) у пам'яті модуля поза ResolveContext; вони тримаються, поки модуль мода завантажено, як `listed` ([SP_NVAL_DEC_14](./named_values.sp.md#SP_NVAL_DEC_14)).

**Вихід.** `{ ...r, context: [...(r.context ?? []), CONSTANT_HINT(refs)] }` — результат тієї самої форми (без помилки чи з помилкою `isError`) з одним рядком контексту; відмова `{ deny }` поля `context` не має, тож нагадування в ній немає. Модель читає нагадування після результату, людина його не бачить (типи хоста 2.1.339, `ToolCallResult.context`). Рядок називає лише RefText, без вмісту (I2).

```
ConstantHint(e, r):
  c = args(e).command
  IF e.tool != 'Bash' OR r.deny OR c is not a string OR len(c) > HINT_COMMAND_MAX: RETURN r
  cs = first-by-content(x IN ListConstants(op, [SESSION, PROJECT, GLOBAL]) WHERE x.content != null AND x.params is empty AND len(x.content) >= HINT_MIN)
  taken = []; refs = []
  FOR x IN cs sorted by len(x.content) descending:
      found = every index of x.content in c outside taken (and outside found) whose previous char is not [A-Za-z0-9_./-]
              and whose next char is not [A-Za-z0-9_.-] (not checked after a content that ends with /)
      IF found is empty: CONTINUE
      taken.add(every [i, i + len(x.content)) of found)
      IF hinted[sid, agent, x.ref] < HINT_REPEAT_MAX: refs.add(x.ref)    # a constant at its limit still takes its places
      IF len(refs) == HINT_NAMES_MAX: BREAK
  IF refs is empty: RETURN r
  FOR ref IN refs: hinted[sid, agent, ref] += 1
  RETURN { ...r, context: [...(r.context ?? []), CONSTANT_HINT(refs)] }
```

**Збій.** ListConstants чи пошук кидає → рядок налагодження без вмісту (`named-values: constant hint failed: <error>`), результат як є: нагадування — підказка, а не умова роботи.

### 02_20. SkillAsk — прохання відкрити навичку при першому виклику `values`  {#SP_NVAL_02_20}

> Implements: [C_NVAL_03_09](./named_values.mechanisms.concept.md#C_NVAL_03_09) «Відповідь на прохання відкрити навичку», [C_NVAL_DEC_25](./named_values.concept.md#C_NVAL_DEC_25)

Purpose: агент, що починає працювати зі значеннями без навички мода, чує прохання й правило відповіді в мить використання.

Input: відповідь OnToolCall ([02_04](#SP_NVAL_02_04)) на виклик власного інструмента після Mask; подія виклику; id сесії з Ids виклику; пам'ять модуля `asked` — множина id сесій; порт `rows()` — рядки головної розмови (`$.session.messages()`).

Output: та сама відповідь або вона ж із рядком SKILL_ASK останнім у `context`.

Коли, усе разом: виклик власного інструмента; подія головного агента (`agentId` відсутній); операція не `guide` (посібник — уже читання документів навички); відповідь — результат без помилки (не `deny`, не `isError`). Захоплення й виклики інших інструментів рядка не несуть: відповідь захоплення — картка в `deny`, де `context` не йде.

```
FUNCTION SkillAsk(memory, session, port):
    IF session ∈ memory.asked: RETURN none
    memory.asked.add(session)                    // before the first wait (CONC-03)
    IF SkillOpened(port.rows(), SKILL): RETURN none
    RETURN SKILL_ASK

FUNCTION SkillOpened(rows, skill):
    RETURN any row of rows:
        role = assistant AND some toolUse: tool = "Skill" AND Name(input.skill) = skill
        OR role = user AND Name(the command name in the row's text) = skill
    // Name: a string trimmed, without a leading "/"; anything else gives no name
```

SKILL_ASK (англійською, дослівно; `SKILL` — `named-values:using-values`, [§01_11](./named_values.data.sp.md#SP_NVAL_01_11)):

> `named-values: before your next call that names, reads or uses a value, open the skill named-values:using-values: this conversation shows no opening of it. If, having read it, you will not work by it, tell the person in your reply why and what would make you. The mod says this once per session and blocks nothing.`

- **Раз на сесію в одному процесі хоста.** `asked` живе в пам'яті модуля. Новий процес (`--resume`, перезавантаження вікна) перший виклик перевіряє знову: рядок приходить ще раз лише тоді, коли відкриття навички в рядках і далі немає.
- **Що таке відкриття.** Рядок асистента з викликом інструмента `Skill`, поле `skill` якого називає навичку, або рядок людини з командою цієї навички (`<command-name>` у тексті рядка, як його пише хост). Відкриття в тій самій відповіді моделі рахується, коли виклик `Skill` стоїть у ній перед викликом інструмента: його рядок на ту мить уже є в читанні. Зворотний порядок (інструмент, тоді `Skill`) не перевірено; найгірше в ньому — зайвий рядок.
- **Мод не перевіряє відповіді** й нічого не блокує: рядок — прохання, причину відмови бачить людина в чаті.
- **Збій** читання сесії чи рядків: рядка немає, у журналі налагодження — запис; відповідь інструмента йде як є.
- **Межі.** Відкриття, старше за вікно читання хоста (4096 рядків), мод не бачить: рядок тоді приходить, хоч навичку колись відкрито. Після згортки context-editor у тому самому процесі читання дає й оригінали (plugin-hooks 13), тож відкриття видно, хоч тексту навички в контексті вже немає: про неї тоді каже список повернення context-editor ([SP_CTX_02_81](./context_editor.reload.sp.md#SP_CTX_02_81)).
- **Чому читання рядків, а не облік подій** — рішення [SP_VIS_DEC_22](./visual.decisions.sp.md#SP_VIS_DEC_22), одне для трьох модів.
- **Маскування.** Рядок дописується після Mask і не містить значень; відповідь з `context`, який дописав хук нижче, лишає його записи цілими.

**На що спирається в хості** (SPEC-06): `$.session.messages()` у хуку виклику несе рядки асистента з їхніми викликами (`toolUses`: `tool`, `input`; типи хоста 2.1.358, `SessionMessage`, `ToolUseSummary`), серед них і рядок виклику `Skill`, що стоїть у поточній відповіді перед викликом інструмента (plugin-hooks 215; чи є там рядок самого поточного виклику, контракт не питає: пункти 52 і 182); відповідь хука з `result` несе `context`, який модель читає після результату, а людина не бачить (типи хоста 2.1.358; підказка константи named-values, [SP_NVAL_02_13](./named_values.hooks.sp.md#SP_NVAL_02_13), — для відповіді з `next`). Власну відповідь хука з `context` (без `next()` і з `tool.run`) і рядок попереднього виклику `Skill` тієї самої відповіді в читанні розмови підтвердили живі прогони цієї задачі: CLI 2.1.358, stream-json (plugin-hooks 215, драйвер `.dev_flow/cache/live-test/skill-ask/live.py`); у терміналі й після `--resume` прогонів не було. Форма рядка команди людини (`<command-name>/назва</command-name>`) — та сама розмітка, яку хост дає в `turn.start` (plugin-hooks 150) і яку в рядках розмови читає `commandOf` мода context-editor (`hooks/rows.ts`); прогону цієї задачі з командою людини не було.

**Перевірка.** Модульні тести: рядок на першому виклику головного агента без навички (у тесті — `list`); жодного — субагентові, операції `guide`, відмові, другому виклику сесії, сесії з викликом `Skill` чи командою людини в рядках; збій читання рядків лишає відповідь як є; TOOL_DESCRIPTION у межі DESCRIPTION_MAX. Наживо (Opus 5.6 і Sonnet 5.6): перший виклик `values` без навички дає рядок, агент відкриває навичку або каже людині причину й умову.

**Відкат.** Рядок живе лише в пам'яті модуля й у `context` однієї відповіді.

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
| 2026-12-12 | Беклог TD_20261212_231655_named-values-round17 на старті фази 5 PL_NVAL: приховані значення людини з `used` мод розв'язує до черги побудов маскування, у черзі джерело не запускається, збій джерела пам'ятається до зміни файлу людини (`failed`; N1, раунд 18; §02_05); «не губляють» → «не гублять» (N4) |
| 2026-12-12 | Код фази 5 PL_NVAL: у `retired` одразу йде й вміст прихованого значення, яке `write` замінив чи `delete` видалив (§02_05) |
| 2026-12-13 | Рецензія фази 5, раунд 19: джерело, що не відповіло в побудові, — знову після FAILED_RETRY_MS (S2); `retired` одразу — і після `share` поверх прихованого (S3) (§02_05) |
| 2026-12-13 | Фаза 6 PL_NVAL: §02_04 — `next` власного інструмента `values` — сам інструмент (`valuesNext`), до перевірки дозволу; §02_07 — `.catch` чотирьох хуків прив'язки з відповідями їхніх гілок збою |
| 2026-12-13 | Рецензія фази 6, раунд 21: §02_04 — `next` власного інструмента лише для `list` і `read`, зміни — звичайним `next` і хуком `tool.run`; §02_06 — allow і для змін власного інструмента, ALLOW_OWN_REASON (F3) |
| 2026-12-13 | Беклог рецензії фази 6, раунд 22 (N1): §02_06 — виклик без `tool_use_id` лишає вердикт хоста, крім власного інструмента `values`, який отримує `allow` з ALLOW_OWN_REASON (DOC-01) |
| 2026-12-13 | Живий прогін фази 7: §02_05 — множина маскування бере кожне приховане значення людини, записане як `value = …`, і без `used` (SP_NVAL_DEC_03 → D) |
| 2026-12-13 | Живий прогін фази 7: §02_07 — повідомлення субагента посеред ходу головної розмови маскує OnSubmit (`prompt.submit` з `turnId` і origin `peer`), OnAppend — ще й на дверях `delivery` (вкладення `queued_command`); межа: поле `origin.body` вкладення в транскрипті (plugin-hooks 171, 172) |
| 2026-12-13 | Третя серія фази 7: §02_07 — двері `delivery` перевірено наживо (запас OnAppend працює); межа транскрипту для повідомлення посеред ходу в обох варіантах (plugin-hooks 172, 178) |
| 2026-12-13 | Навичка мода: §02_04 — `guide` власного інструмента теж відповідає `valuesNext` до перевірки дозволу; SPAWN_LINE називає навичку ([§01_08](./named_values.data.sp.md#SP_NVAL_01_08)) |
| 2026-12-13 | Рецензія фази 8, раунд 1 (F1): §02_06 і псевдокод §02_04 — `guide`, як `list` і `read`, до перевірки дозволу не доходить і маскується |
| 2026-12-13 | §02_12 StartList — перелік значень проєкту й глобального на початку сесії в тому самому хуку `prompt.submit`, що й OnSubmit ([C_NVAL_DEC_19](./named_values.concept.md#C_NVAL_DEC_19), розробник; [SP_NVAL_DEC_13](./named_values.sp.md#SP_NVAL_DEC_13)) |
| 2026-12-13 | Код фази 10 PL_NVAL: §02_12 — порядок кроків у хуку `prompt.submit`, як його робить код (StartList, потім OnSubmit з подією з переліком) |
| 2026-12-13 | Рецензія фаз 9–10, раунд 1: StartList маскує кожен рядок цілком (примітку теж) і рахує межу за замаскованим текстом (F1); відкинутий промпт з переліком повертає сесію з `listed` — AfterSubmit (F2); псевдокод — рядок нечитаного простору (P5) |
| 2026-12-13 | Вбудовані константи з вмістом і нагадування ([C_NVAL_DEC_20](./named_values.concept.md#C_NVAL_DEC_20)): §02_04 — останній крок ConstantHint; §02_07 — рядок субагента з константами (ListConstants, SPAWN_LINE_MAX); §02_12 — перелік на початку сесії з рядками констант першими, перелік є в кожній сесії; новий §02_13 ConstantHint |
| 2026-12-13 | рецензія фази 11, раунд 1: §02_13 «Збіг» — кожне входження довшого вмісту займає місце (і за вичерпаного HINT_REPEAT_MAX), сусідня тека не збіг (S1, P1); §02_12 AfterSubmit — `drop` лише рядком (S8) |
| 2026-12-14 | C_NVAL_DEC_21: §02_12 «Межі» — теки навичок перед константами просторів (SP_NVAL_DEC_15) |
| 2026-12-17 | Шаблони команд (задача task_20261217_162611_command-templates): §02_04 — `NV_BAD_CALL`, крок TemplateLog до `next`, дозвіл виклику шаблону; §02_07 — шаблони в рядку субагента; §02_12 — шаблони в переліку на початку сесії; §02_13 — нагадування без шаблонів |
| 2026-12-20 | Виправлення TD_20261219_143834, задача task_20261220_085852_named-values-context-mask ([DEC_24](./named_values.sp.md#SP_NVAL_DEC_24), розробник): §02_04 Output, §02_05 — нотатки хуків нижче, де мод щось замаскував, ідуть у `{ deny }` текстом разом із замаскованим результатом (DenyText, RESULT_AS_TEXT, NOTES_HEAD); помилка без тексту — ERROR_NO_TEXT замість ERROR_NOTES_WITHHELD, і нотатки помилки теж ідуть у текст; хост не бере відповіді, що змінює чи пропускає запис `context` від `next` (зонд `ctx-keep-probe` c1) |
| 2026-12-20 | Рецензія задачі task_20261220_085852, раунд 1: §02_05 — форми, які хост бере, з номерами варіантів зонда c1 і `ref`; текст результату без `r.text` — ще й MaskText поверх JSON |
| 2026-12-28 | task_20261228_111100_show-references: §02_04 — виклик, на який плагін вище відповів без `next` ([DEC_25](./named_values.sp.md#SP_NVAL_DEC_25)) |
| 2026-12-29 | §02_20 SkillAsk — прохання відкрити навичку з правилом відповіді в `context` першого виклику `values` без навички ([C_NVAL_DEC_25](./named_values.concept.md#C_NVAL_DEC_25); `task_20261229_105706_skill-refusal-mods`) |
