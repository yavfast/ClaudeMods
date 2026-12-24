# Ліміти плану — дані, тексти й константи

> **Parent:** [SP_LIM](./usage_limits.sp.md)
> **Status:** active
> **Updated:** 2026-12-24
>
> Структури мода `usage-limits`: вікно ліміту й виміри темпу, стан вікна, прохання про зупинку, запис зупинки, файли на диску, усі тексти для агента й константи. Читати разом із контрактами батьківського файла, коли пишеш код мода або міняєш текст чи число.

## Contents

- [01. Data Structures](#SP_LIM_01) — LimitWindow, Sample, WindowState, StopRequest, StopRecord, файли мода, тексти, константи

## 01. Data Structures  {#SP_LIM_01}

> Implements: [C_LIM_02](./usage_limits.concept.md#C_LIM_02)

Типи: `string`, `int`, `number`, `bool`, `Time` (мілісекунди від епохи), `list<T>`, `map<K, V>`, `T | null`, `enum(…)`. Головна розмова — розмова без `agentId` у події.

### 01_01. LimitWindow  {#SP_LIM_01_01}

Вікно ліміту з останнього виміру хоста. Лише пам'ять модуля.

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `kind` | enum(`five_hour`, `seven_day`) | yes | — | інших видів мод не бере | Яке вікно |
| `percent` | number | yes | — | ≥ 0 | Використано, як дав хост |
| `resetsAt` | Time \| null | yes | — | null, коли хост часу не назвав | Коли скинеться |

Довжина вікна WINDOW_MS: `five_hour` — 5 годин, `seven_day` — 168 годин. Початок — `resetsAt − WINDOW_MS`.

**Те саме вікно**: той самий `kind`, і `resetsAt` відрізняється не більше ніж на SAME_WINDOW_MS; два `null` — теж те саме вікно.

### 01_02. Sample  {#SP_LIM_01_02}

Вимір для темпу 5-годинного вікна: `{ at: Time, percent: number }`. Лише пам'ять модуля, список за часом. Виміри, старші за PACE_SPAN_MS, видаляються з кожним новим. Список очищується, коли вікно змінилося або новий відсоток менший за попередній більше ніж на 1 (інший обліковий запис), або 5-годинного вікна в новому списку немає.

### 01_03. WindowState  {#SP_LIM_01_03}

Стадія вікна й те, що агентові вже сказано. Зберігається у файлі сесії (§01_06).

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `kind` | enum(`five_hour`, `seven_day`) | yes | — | один запис на вид | Яке вікно |
| `resetsAt` | Time \| null | yes | — | — | За ним впізнають те саме вікно; у його межах — останній, який назвав хост |
| `stage` | enum(`normal`, `careful`, `stop`) | yes | `normal` | §04_01 | Стадія |
| `toldCareful` | bool | yes | false | не повертається у false в межах вікна | Повідомлення обережної стадії доставлено |
| `toldStop` | bool | yes | false | те саме | Прохання зупинитися доставлено |
| `owesClear` | bool | yes | false | true, щойно доставлено CAREFUL чи STOP; false, щойно доставлено CLEAR, RESUME або REMIND | Агент досі вважає, що ліміт закінчується. Новий стан вікна успадковує поле від попереднього вікна того самого виду |

### 01_04. StopRequest  {#SP_LIM_01_04}

Прохання про м'яку зупинку, що триває. Не більше одного. У файлі сесії лежать `kind`, `resetsAt`, `openedAt`, `delivered`, `answered`, `closed`, `quiet`; решта — лише в пам'яті модуля. Після перезавантаження модуля `agents` знімається з переліку хоста наново, `signalled` порожній (другий сигнал тому самому субагентові не шкодить), а `waitUntil` = null.

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `kind`, `resetsAt` | як у WindowState | yes | — | — | Вікно, через яке відкрито прохання; з двох вікон на `stop` — те, що скинеться пізніше |
| `openedAt` | Time | yes | — | — | Коли вікно перейшло до стадії `stop` |
| `agents` | map<string, { `name`: string \| null, `description`: string }> | yes | — | ключ — ідентифікатор субагента | Субагенти, що працюють: зняті на відкритті; ті, хто почав роботу, поки прохання є; ті, чий виклик інструмента мод побачив, а в переліку їх не було |
| `signalled` | set<string> | yes | ∅ | — | Кому сигнал уже надійшов |
| `ended` | set<string> | yes | ∅ | — | Хто звітував або завершився |
| `delivered` | bool | yes | false | — | Головний агент отримав прохання |
| `answered` | bool | yes | false | — | Агент передав запис або сказав, що продовжувати нічого; нове STOP знову false |
| `closed` | bool | yes | false | — | Хід, у якому прохання доставлено, завершився |
| `quiet` | bool | yes | false | — | Субагентам сигналів більше немає: людина написала посеред ходу після STOP або агент відповів `clear`; нове STOP знову false |
| `waitUntil` | Time \| null | yes | null | ставить перший виклик `wait` | Кінець єдиного очікування субагентів |

### 01_05. StopRecord  {#SP_LIM_01_05}

Запис зупинки. Не більше одного на сесію; чинний, доки існує.

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| `seq` | int | yes | — | зростає в межах сесії | Відрізняє новий запис від заміненого |
| `by` | enum(`agent`, `mod`) | yes | — | — | Хто написав |
| `why` | enum(`asked`, `silent`, `cut`) | yes | — | `asked` лише для `agent` | Чому створено: `asked` — агент передав сам; `silent` — хід завершився без відповіді; `cut` — ліміт обірвав хід |
| `cut` | bool | yes | false | true не змінюється до кінця запису | Ліміт обірвав хід, поки запис був чинний, або сам запис створено на обриві: продовження поступається хостові |
| `done` | string \| null | yes | null | ≤ MAX_FIELD_CHARS | Що зроблено |
| `left` | string | yes | — | 1…MAX_FIELD_CHARS | Що лишилося |
| `next` | string | yes | — | 1…MAX_FIELD_CHARS | З чого почати |
| `agents` | list<{ `id`: string, `left`: string }> | yes | [] | ≤ MAX_RECORD_AGENTS; `left` ≤ 300 символів | Субагенти, яких треба продовжити |
| `createdAt` | Time | yes | — | — | Коли створено |
| `resetsAt` | Time \| null | yes | — | найпізніше скидання серед вікон, через які зупинено | Після якого часу продовжувати |
| `remindOnly` | bool | yes | false | true не змінюється до кінця запису | Мод ходу не починає, лише нагадує |
| `reminded` | int | yes | 0 | ≤ REMIND_MAX | Скільки разів нагадано з промптом людини |
| `host` | string \| null | yes | — | ідентичність процесу хоста | Процес, у якому запис створено або востаннє обірвано; інший процес — сесію відкрили знову |

### 01_06. Файли мода  {#SP_LIM_01_06}

Тека `<домашня>/.claude/usage-limits/`, права 700; файли — 600.

| Файл | Вміст |
|------|-------|
| `sessions/<session_id>.json` | `{ version: 1, windows: list<WindowState>, request: StopRequest \| null, record: StopRecord \| null, streak: int, lastSeq: int }` — стан однієї сесії. `streak` — скільки продовжень поспіль мод почав без слова людини |
| `shared.json` | `{ version: 1, weekAskedFor: Time \| null }` — для якого тижневого вікна якийсь агент цієї машини вже питав людину про пріоритети |

**Факти процесу** — лише пам'ять модуля, спільна для всіх сесій процесу, бо `/clear` і `/resume` міняють сесію без нового `session.start` (навичка `claude-code`, пункт 8):

- `interactive: bool | null` — з події `session.start`, яка приходить і після перезавантаження модуля (пункт 180); null, доки її не було;
- `host: string | null` — ідентичність процесу хоста, `<токен>:<ppid>`, за [SP_CTX_01_14](./context_editor.records.sp.md#SP_CTX_01_14), але з власною змінною середовища `USAGE_LIMITS_HOST`: чужу змінну мод не читає й не ставить.

У файлах немає нічого, крім наведеного: ні тексту розмови, ні облікових даних. Текст запису зупинки пише агент; описи полів інструмента просять не класти туди таємниць.

### 01_07. Тексти мода  {#SP_LIM_01_07}

Англійською: їх читає модель, а рядки людині однакові в усіх модах. `{window}` — `5-hour window` або `weekly window`; `{reset}` — місцевий час і скільки лишилося: `17:30, in 1 h 40 min`; день додається, коли до часу понад добу; часу, якого хост не назвав, відповідає `a time the host does not name`.

| Ім'я | Текст |
|------|-------|
| CAREFUL | `usage-limits: at this pace the plan's {window} runs out about {exhaust}, before it resets ({reset}); {percent}% is used. Go on with the work in finished parts and save its state where the project keeps it. Do not start a large piece that will not finish in time, and do not launch many subagents at once. Otherwise work as usual: no rushing, no skipped checks.` |
| ASK_WEEK | `Tell the person when the weekly window runs out and ask which work matters most until it resets.` — додається до CAREFUL тижневого вікна, якщо людину ще не питали (§02_04) |
| STOP | `usage-limits: the plan's {window} is almost used up ({percent}%); it resets at {reset}. Stop softly now: 1) finish the piece in hand, start nothing new; 2) {agents_step} 3) save the state of the work; 4) call {TOOL} with op "stop" and say what is left and where to begin, or with op "clear" if nothing is left; 5) tell the person what is done, what is left and that the work goes on after the reset, then end the turn. If only a very small piece is left, finish it first and answer with op "clear". This is not a pause by the person: the task stays in progress. If the person tells you to keep working, or has extra usage, keep working and answer with op "clear" once the task is finished.` |
| AGENTS_STEP | є субагенти: `these subagents are asked to wrap up: {list}; wait for them once with op "wait", keep their results, then stop the ones still running and name them in the record;` немає: `no subagents are running;` |
| CLEAR | `usage-limits: the plan's {window} no longer runs out before its reset; the earlier warning is off. If you were stopping because of it, go on with the task. If a stop record of yours stands and you are doing that work, drop it with op "clear" of {TOOL}.` |
| SUB_RULE | `If the words "usage-limits: stop signal" come with a tool result, the usage limit is about to cut you off: finish the piece in hand, start nothing new, and return your report with what is done and what is left.` |
| SUB_STOP | `usage-limits: stop signal. The usage limit is about to run out. Finish the piece in hand, start nothing new, and return your report now: what is done, what is left.` |
| RESUME | `usage-limits: the usage limit has reset and your task is not finished; go on with it.` далі RECORD, далі RESUME_RULES |
| REMIND | `usage-limits: an unfinished task was stopped by the usage limit{since}. If the person's message does not say otherwise, go on with it after answering. When you take it up, or it is no longer needed, call {TOOL} with op "clear".` далі RECORD, далі RESUME_RULES |
| RECORD | `Done: {done}`, `Left: {left}`, `Begin with: {next}`, `Subagents to continue: {id} — {left}` — по рядку; порожніх немає |
| RESUME_RULES | `Files may have changed since; check them first. Continue a stopped subagent with SendMessage to its id: ask it to check the state of the files, do not retell what it did. If the task turns out to be finished, call {TOOL} with op "clear" and end the turn.` |
| CUT_LEFT / CUT_NEXT | `The usage limit cut your turn.` / `Check what the last steps really did, then go on with the task.` — `left` і `next` запису `cut` |
| SILENT_LEFT / SILENT_NEXT | `You were asked to stop and left no record.` / `Check whether the task is finished; if not, go on with it.` — запису `silent` |

`{since}` — `, which has reset since`, коли `resetsAt` запису минув; порожньо, коли часу скидання хост не назвав. `{TOOL}` — повне ім'я інструмента, коли він відкладений — з порадою завантажити: `mcp__usage-limits__limits (load it with ToolSearch if it is not among your tools)`. `{list}` — `{name або id} ({description})`, не більше 10, далі `and {n} more`.

### 01_08. Константи  {#SP_LIM_01_08}

| Константа | Значення | Що тримає |
|-----------|----------|-----------|
| SAME_WINDOW_MS | 10 хв | розбіжність часу скидання в межах одного вікна |
| PACE_SPAN_MS / PACE_MIN_MS | 30 хв / 10 хв | відрізок, за яким рахується темп 5-годинного вікна, і найменша його довжина |
| MIN_PERCENT | 10 | менше використано — прогнозу немає |
| WEEK_MIN_MS / WEEK_SURE_PERCENT | 24 год / 50 | раніше за добу від початку тижня прогноз є лише від 50 % |
| CLEAR_END | 90 | прогнозований відсоток на мить скидання, за якого попередження знімається |
| WRAP_MS | 10 хв | час, який закладено на згортання роботи ([DEC_02](./usage_limits.verify.sp.md#SP_LIM_DEC_02)) |
| RESERVE_MIN / RESERVE_MAX | 3 / 10 | межі запасу 5-годинного вікна, відсотки |
| RESERVE_WEEK | 2 | запас тижневого вікна, відсотки |
| SUB_WAIT_MS | 5 хв | єдине очікування субагентів |
| RESET_SLACK_MS | 1 хв | пауза після скидання перед ходом мода |
| HOST_YIELD_MS | 3 хв | те саме для запису `cut`: поступитися хостові |
| SETTLE_MS | 5 с | пауза після кінця ходу, коли час уже настав |
| TICK_MS | 5 хв | найдовший крок таймера |
| SLEEP_MAX_MS | 30 хв | більше запізнення — чекати людини |
| FAR_MS | 24 год | далі скидання — лише нагадати |
| STREAK_MAX | 3 | продовжень поспіль без слова людини |
| REMIND_MAX | 3 | нагадувань одного запису |
| MAX_FIELD_CHARS / MAX_RECORD_AGENTS | 2 000 / 20 | поля запису зупинки |
| KEEP_DAYS | 30 | скільки лежить файл сесії без змін |
| PERSON_ORIGINS | `composer`, `bridge`, `sdk` | походження промпту людини |

Числа, крім меж хоста (30 хвилин сну, доба, три продовження), — вибір агента; їх переглядають після перших справжніх зупинок ([DEC_02](./usage_limits.verify.sp.md#SP_LIM_DEC_02)).
