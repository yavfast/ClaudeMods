# Мод графічного показу — Specification: місця показу — запис сервера сторінки, запит форми, картка виклику, панель-галерея, дії, сторінка, форми, команди, відновлення

> **Code:** SP_VIS (дочірній файл набору)
> **Status:** draft
> **Created:** 2026-11-25
> **Updated:** 2026-11-25
> **Umbrella:** [SP_VIS](./visual.sp.md)
>
> §01_09–01_10, §01_12–01_13 і §02_12–02_18 специфікації [SP_VIS](./visual.sp.md) (концепт [C_VIS](./visual.concept.md) — 3.1 «Місця показу», «Взаємодія», «Збереження»; DEC_02, DEC_04, DEC_09–DEC_11). Де людина бачить візуалізацію і що може з нею зробити: картка під викликом, галерея на панелі, сторінка з локального сервера мода, дії без ходу моделі, форми з поданням запиту агентові, команди мода, відновлення після перезавантаження. Читати перед зміною будь-якого місця показу чи взаємодії.

## Contents

Розділи цього файлу (позначення типів — як у [§01 парасольки](./visual.sp.md#SP_VIS_01)):

- [01_09. PageRecord — запис сервера сторінки](#SP_VIS_01_09)
- [01_10. FormRequest — запит форми й вибору](#SP_VIS_01_10)
- [01_12. PageSnapshot — знімок для сторінки](#SP_VIS_01_12)
- [01_13. PageEvent — подія зі сторінки](#SP_VIS_01_13)
- [02_12. Картка виклику й тексти інтерфейсу](#SP_VIS_02_12)
- [02_13. Панель-галерея](#SP_VIS_02_13)
- [02_14. Дії](#SP_VIS_02_14)
- [02_15. Сторінка](#SP_VIS_02_15)
- [02_16. Форми й запити агентові](#SP_VIS_02_16)
- [02_17. Команди](#SP_VIS_02_17)
- [02_18. Відновлення](#SP_VIS_02_18)

## 01. Data Structures

### 01_09. PageRecord — запис сервера сторінки  {#SP_VIS_01_09}

Файл `page.json` теки сесії мода.

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| port | int | yes | 0 | 0 або 1024..65535 | Порт останнього запуску; 0 — ще не було |
| token | string | yes | — | 32 шістнадцяткові символи з криптографічного джерела випадковості хоста | Токен адреси; живе з текою сесії, щоб сторінка перепідключалася на ту саму адресу |
| wanted | bool | yes | false | — | Людина відкрила сторінку й не зупинила її; після перезавантаження модуля сервер повертається |
| status | `stopped` \| `starting` \| `running` \| `failed` | yes | `stopped` | переходи — [§04_02 парасольки](./visual.sp.md#SP_VIS_04_02) | Стан |
| reason | string \| null | yes | null | ≤ 200 символів | Причина `failed` |
| startedAt | int \| null | yes | null | — | Час рядка READY |

Адреса сторінки: `http://127.0.0.1:<port>/?t=<token>`.

### 01_10. FormRequest — запит форми й вибору  {#SP_VIS_01_10}

Текст, який мод подає агентові через `$.prompt.submit` ([C_VIS_04_02](./visual.concept.md#C_VIS_04_02), «агентові від людини»). Місце — `card`, `pane` або `page`.

Форма:
```
[visual] Form «<form title>» in «<vis title>» (vis:<id8>; place: <place>):
- <field label>: <value>
```
Вибір (`Choices`):
```
[visual] Choice «<option>» for «<name>» in «<vis title>» (vis:<id8>; place: <place>)
```

Правила: порожнє значення — `(empty)`; значення списку `Select` без вибору — `(not chosen)`; значення довше за FORM_VALUE_MAX — перші FORM_VALUE_MAX символів і `…`; переведення рядка в значенні — продовження з відступом двох пробілів; поля — у порядку опису. Запит з місця `page` агент сприймає як зовнішній — правило в TOOL_TEXT ([§02_06](./visual.notation.sp.md#SP_VIS_02_06)) і в [C_SESS 3.6](./session_view.concept.md#C_SESS_03_06).

### 01_12. PageSnapshot — знімок для сторінки  {#SP_VIS_01_12}

Файл `page/state.json` теки сесії мода. Мод пише його атомарно (сусідній файл і перейменування) після кожної зміни галереї, вибраного запису, його стану керування чи сервера; сервер віддає вміст подією SSE `snapshot` без змін (§02_15).

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| seq | int | yes | 0 | зростає з кожним записом; після завантаження модуля — `seq` наявного `page/state.json` + 1 (мод читає файл перед першим записом) | Номер знімка; сторінка відкидає старіший |
| gallery | GalleryItem[] | yes | [] | порядок `gallery.order` від новіших до старіших | Список галереї |
| selected | string \| null | yes | null | `id` одного з `gallery` або null | Вибрана візуалізація |
| vis | VisView \| null | yes | null | лише вибрана; null, коли `selected = null` | Що показати |
| status | `stopped` \| `starting` \| `running` \| `failed` | yes | — | PageRecord.status | Стан сервера |

GalleryItem: `{ id: string, id8: string, title: string, at: int }`, `at` — `createdAt` запису.

VisView:

| Field | Type | Required | Constraints | Description |
|-------|------|----------|-------------|-------------|
| id | string | yes | — | Повний id |
| title | string | yes | — | Заголовок |
| svg | string | yes | `Drawing.svg`; може бути порожнім | Малюнок |
| alt | string | yes | — | `alt` агента або текстова альтернатива (§02_10) |
| source | string | yes | — | Опис для виду «джерело» |
| data | string | yes | — | Текст виду «дані» (§02_10), Markdown як текст |
| nodes | NodeBox[] | yes | §01_08 | Області вузлів для кліку |
| controls | ControlView[] | yes | порядок дерева | Керування |
| view | `picture` \| `source` \| `data` | yes | ViewState.view | Поточний вид |
| node | string \| null | yes | ViewState.node | Вибраний вузол (`NodeBox.key`) |
| status | string \| null | yes | рядок стану §02_12 (UI_SENT, UI_PENDING, UI_NOT_SENT, UI_SAVED, рядок збою дії) або null | Рядок стану вибраної візуалізації |

ControlView:

| Field | Type | Required | Constraints | Description |
|-------|------|----------|-------------|-------------|
| key | string | yes | `ControlRef.key` (§01_08) | Ключ керування |
| kind | `form` \| `choices` | yes | — | Вид |
| title | string \| null | yes | `Form.title`; null для `choices` | Заголовок форми |
| name | string \| null | yes | `Choices.name`; null для `form` | Ім'я вибору |
| fields | FieldView[] | yes | [] для `choices` | Поля форми в порядку опису |
| submit | string \| null | yes | текст кнопки `Form.submit`; null для `choices` | Кнопка надсилання |
| options | string[] | yes | [] для `form` | Варіанти `Choices` |
| enabled | bool | yes | false, поки стадія не `shown` або запит `pending` (§04_03) | Чи можна надіслати |

FieldView: `{ kind: 'field' | 'select', name: string, label: string, placeholder: string | null, options: string[], value: string }`; `options` — варіанти `Select` ([] для `field`); `value` — `ViewState.values[<key>/<name>]`, інакше `Select.value` або порожній рядок.

### 01_13. PageEvent — подія зі сторінки  {#SP_VIS_01_13}

Тіло `POST /event`: JSON-об'єкт ≤ PAGE_EVENT_MAX_BYTES. `type` вибирає варіант; `id` — повний id візуалізації в кожному варіанті.

| type | Поля, крім `type` і `id` | Constraints | Дія (§02_14) |
|------|--------------------------|-------------|--------------|
| `select` | — | `id` — елемент галереї | `select` |
| `view` | `view`: `picture` \| `source` \| `data` | — | `view` |
| `input` | `key`: string, `value`: string | `key` — `<ключ керування>/<ім'я поля>`; довше за FORM_VALUE_MAX значення обрізається, як у дії `input` (§02_14) | `input` |
| `form` | `control`: string | ключ керування форми | `submit` |
| `choice` | `control`: string, `option`: string | ключ керування `Choices`; `option` — один із його варіантів | `choice` |
| `ask` | — | — | `ask` |
| `node` | `node`: string | `NodeBox.key` цієї візуалізації | `node` |
| `save` | — | — | `save` |

Подію з невідомим `type`, з `id` поза галереєю, з полем поза таблицею чи з невідповідним значенням мод пропускає з рядком журналу налагодження.

## 02. Contracts

### 02_12. Картка виклику й тексти інтерфейсу  {#SP_VIS_02_12}

Purpose: показати візуалізацію під рядком виклику `show` ([C_VIS_DEC_02](./visual.concept.md#C_VIS_DEC_02)).

Хук `ui.render` для `ToolUse`: виклик іншого інструмента — `next(e)` без змін. Для `mcp__visual__show`: рядок хоста (`await next(e)`) і під ним, у рамці з заокругленими кутами, у такому порядку:
1. Малюнок за поверхнею (§02_11 у [visual.draw.sp.md](./visual.draw.sp.md#SP_VIS_02_11)) або вид `source`/`data`.
2. Керування (§02_16).
3. Рядок кнопок: `Picture` · `Source` · `Data` · `To pane` · `Open interactively` · `Save` · `Ask about it`.
4. Рядок стану: за стадією й останньою дією (тексти нижче).

Звідки малюнок: потік (`writing`, §02_06) → запис у пам'яті чи у файлі → розбір `e.props.input.source` (§02_18). Перемальовування — `$.ui.invalidate('ui.render')` після кожної зміни запису, у потоці — не частіше REDRAW_MIN_MS. Ключі елементів — одна граматика `<id>-<роль>` з повним id візуалізації: роль — `picture`, `view-<вид>`, кнопка дії (`to-pane`, `open-page`, `save`, `ask`), `status`; для керування — `<ключ керування>/<ім'я поля>` (поле, список), `<ключ керування>#submit` (кнопка форми, поза простором імен полів) і `<ключ керування>/<i>` (варіант `Choices`). Ключі однакові між перемальовуваннями й різні між картками.

Тексти інтерфейсу (англійською, як службові рядки мода context-editor):

| Ключ | Текст | Де |
|------|-------|----|
| UI_DRAWING | `Drawing…` | Стан `writing` |
| UI_INTERRUPTED | `Interrupted — partial picture` | Стан `interrupted` |
| UI_FAILED | `Nothing drawn: <message першої помилки>` | Стан `failed` або відмова без запису (§04_01 парасольки; текст — з результату виклику `props.output`); далі — до CARD_ERROR_LINES рядків помилок |
| UI_PROBLEMS | `<k> errors, <m> warnings — see the tool result` | `shown` з помилками |
| UI_TOO_LARGE | `Picture too large for the card — open interactively` | §03_02 парасольки |
| UI_FORM_WAIT | `Form available when the description is complete` | Керування в `writing` |
| UI_SENT / UI_PENDING / UI_NOT_SENT | `Sent` / `Already sent, waiting for the session` / `Not sent: <reason>` | §04_03 парасольки |
| UI_SAVED | `Saved: <шлях відносно кореня>` | Дія `save` |
| UI_EMPTY_GALLERY | `No visualizations in this session yet` | Порожня панель |
| UI_PAGE | `Page: stopped` / `Page: starting…` / `Page: <адреса>` / `Page failed: <reason>` | Панель |
| Кнопки панелі | `Previous`, `Next` | Панель |
| Заголовок панелі | `Visualizations` | `$.ui.open` |

### 02_13. Панель-галерея  {#SP_VIS_02_13}

Purpose: усі візуалізації сесії в одному місці ([C_VIS_DEC_02](./visual.concept.md#C_VIS_DEC_02), [C_VIS_DEC_10](./visual.concept.md#C_VIS_DEC_10)).

- Відкриття — лише на дію людини: `To pane` у картці (вибирає цю візуалізацію), `Open interactively`, `/visual`. `$.ui.open({ id: 'visual', title: 'Visualizations' })`; панель сама не відкривається.
- Вміст зверху вниз: `Select` галереї (варіанти — `gallery.order` від новіших до старіших, підпис `<title> · <HH:MM>`), `Previous`/`Next`; вибрана візуалізація так само, як у картці (малюнок або вид, керування з місцем `pane`, кнопки без `To pane`); рядок сторінки `UI_PAGE` з посиланням Markdown і блоком `Code` з адресою, коли сервер працює; рядок останньої дії.
- Порожня галерея — UI_EMPTY_GALLERY.
- Вибір зберігається в `gallery.selected`; запис, якого вже немає, скидає вибір на найновіший.

### 02_14. Дії  {#SP_VIS_02_14}

Purpose: що робить натискання. Жодна дія, крім форм і вибору, не починає ходу моделі.

| Дія | Звідки | Що робить |
|-----|--------|-----------|
| `view` (`picture`/`source`/`data`) | картка, панель, сторінка | `state.view`, запис файлу, перемальовування |
| `to-pane` | картка | `gallery.selected = id`, відкриття панелі |
| `select`, `previous`, `next` | панель, сторінка | `gallery.selected` |
| `open-page` | картка, панель | Запуск сервера (§02_15), якщо не працює; `wanted = true`; відкриття панелі з адресою |
| `save` | картка, панель, сторінка | Малюнок у `<корінь проєкту>/.claude/visual/exports/<slug>-<id8>.svg`; `.claude/visual/exports/.gitignore` з `*`, якщо його немає; UI_SAVED. `slug` — заголовок у нижньому регістрі, кожна послідовність не-літер і не-цифр — `-`, ≤ 40 символів |
| `ask` | картка, панель, сторінка | `$.prompt.fill({ text, mode: 'append' })`, `text` = `[vis:<id8> «<title>»] `; зі сторінки з вибраним вузлом — `[vis:<id8> «<title>», node «<label>»] `; надсилає людина |
| `input` | картка, панель, сторінка | `state.values[<ключ керування>/<ім'я поля>]` = перші FORM_VALUE_MAX символів `value` (у кожному місці); запис файлу не частіше ніж раз на INPUT_SAVE_MS і завжди перед поданням |
| `node` | сторінка | `state.node = NodeBox.key` вузла; сторінка обводить вузол |
| `submit`, `choice` | картка, панель, сторінка | §02_16 |

Дії, крім `view`, над візуалізацією не в стадії `shown` ігноруються. Обробник натискання не чекає на довгу роботу: він запускає її й повертається; збій роботи пише рядок стану й один рядок журналу налагодження.

### 02_15. Сторінка  {#SP_VIS_02_15}

Purpose: інтерактивний вид галереї поза розмовою ([C_VIS_DEC_11](./visual.concept.md#C_VIS_DEC_11), D; перевірено — `webview-probe`, p99).

**Процес.** Локальний HTTP-сервер — окрема програма в теці мода. Мод запускає її через `$.process.spawn` у фоновому циклі читання з аргументами: тека сесії мода, бажаний порт (`page.port` або 0), токен, ідентифікатор батьківського процесу. Сервер слухає лише `127.0.0.1`; якщо бажаний порт зайнятий — бере вільний. Він пише в стандартний вихід рядок `READY {"port":<n>}` і далі рядки `EVENT <json>`; завершується, коли зникає батьківський процес, коли цикл читання мода закінчується (вивантаження модуля, p99) або на `/visual stop`.

**Кінцеві точки** (усі вимагають `t=<token>` у запиті; інакше — 403):

| Запит | Відповідь |
|-------|-----------|
| `GET /` | Документ сторінки, `application/xhtml+xml`; увесь CSS і JS усередині, жодних зовнішніх ресурсів |
| `GET /events` | Потік SSE: подія `snapshot` зі змістом `page/state.json` одразу й після кожної його зміни (перевірка кожні PAGE_POLL_MS); коментар `: ping` кожні PAGE_PING_MS |
| `POST /event` | Тіло — PageEvent (§01_13) ≤ PAGE_EVENT_MAX_BYTES → 204 і рядок `EVENT <json>`; невалідне тіло — 400 |

**Знімок для сторінки** — PageSnapshot (§01_12).

**Події** — PageEvent (§01_13); мод обробляє подію як дію з місцем `page` (§02_14).

**Документ сторінки.** Ліворуч — галерея (клік — `select`); праворуч — заголовок, вкладки видів, малюнок (той самий SVG, що в картці; сирий SVG усередині — зображення з даних, [DEC_08](./visual.sp.md#SP_VIS_DEC_08)), над вузлами потоку — прозорі області з `nodes`: клік — `node`, наведення — обведення; керування — елементи форм HTML (`input` із затримкою PAGE_INPUT_DELAY_MS, `form`, `choice`); кнопки `Ask about it`, `Save`; під керуванням — рядок стану `vis.status`. Поле, у якому зараз фокус, значенням зі знімка не перезаписується (знімок після затримки PAGE_INPUT_DELAY_MS міг би повернути старіше значення). Оболонка сторінки — за темою браузера (`prefers-color-scheme`), малюнок — своє тло. Розрив потоку — смуга `Disconnected — reconnecting…` і повторне підключення.

**Відкриття.** Вкладку відкриває людина: посилання Markdown на панелі (VS Code за замовчуванням відкриває його в системному браузері) або адреса з блоку `Code` у «Simple Browser: Show». Налаштування відкривача мод не змінює (розробник: «ні», 2026-11-25).

### 02_16. Форми й запити агентові  {#SP_VIS_02_16}

Purpose: значення від людини назад агентові ([C_VIS_DEC_04](./visual.concept.md#C_VIS_DEC_04), C; перевірено — `submit-probe`, p104).

Малювання керування в картці й на панелі:
- `Form` — заголовок жирним; поле `Field` — `Input` (ключ `<id>-<ключ керування>/<ім'я поля>`, підпис, підказка, значення зі `state.values`; `onInput` — дія `input`, `onSubmit` — подання форми); `Select` — `Select` з варіантами й значенням; кнопка з текстом `submit` (ключ `<id>-<ключ керування>#submit`).
- `Choices` — кнопка на кожен варіант (ключ `<id>-<ключ керування>/<i>`).
- Стадія `writing` — замість кнопок UI_FORM_WAIT.

Подання (форма — кнопка або Enter у полі; вибір — кнопка варіанта):

    FUNCTION Submit(vis, control, place):
        IF vis.stage != shown: ignore
        IF pending[vis.id, control.key]: status UI_PENDING; RETURN
        pending[...] = true; state.sent[control.key] += 1; save record
        text = FormRequest(vis, control, values, place)      -- §01_10
        r = await $.prompt.submit({ text })                   -- turn starts when the session is idle
        pending[...] = false
        status = r.drop ? UI_NOT_SENT(r.drop) : UI_SENT

Один натиск — один запит; повторний під час `pending` ігнорується (§04_03 парасольки). Запит подається без `asUser`: хост показує його як повідомлення плагіна `visual` («The visual plugin sent a message: …», плагін-хуки 104), тож агент бачить, звідки він, а запит зі сторінки лишається зовнішнім. Мод не повторює запит після `drop`. Запасний шлях концепту («форма заповнює поле вводу») не потрібен: подання перевірено наживо в картці й на панелі.

### 02_17. Команди  {#SP_VIS_02_17}

`/visual` — хук `command.run`, відповідає рядком:

| Аргументи | Дія | Відповідь |
|-----------|-----|-----------|
| порожні | Відкрити панель | `visual: pane opened` |
| `page` | Дія `open-page` | `visual: page <адреса>` або `visual: page failed: <reason>` |
| `stop` | Зупинити сервер, `wanted = false` | `visual: page stopped` |
| інше | — | `visual: usage: /visual [page \| stop]` |

### 02_18. Відновлення  {#SP_VIS_02_18}

Purpose: картки, галерея й сторінка після перезавантаження модуля, відновлення сесії чи зміни сесії ([C_VIS_DEC_09](./visual.concept.md#C_VIS_DEC_09)).

- **Завантаження модуля** (`session.start` або перша подія нового екземпляра): реєстрація інструментів і команди; `gallery.json` читається одразу, записи — за потреби, за `id`; `page.wanted = true` — запуск сервера з тим самим портом і токеном.
- **Картка без запису в пам'яті:** спершу `e.props.output` — якщо це відмова мода (`visual: nothing drawn — …`), картка показує UI_FAILED з її текстом без малюнка; інакше читання `vis/<id>.json`; файлу немає — розбір `e.props.input.source` (VS Code обрізає рядок входу картки до 65 536 символів, а опис не довший за MAX_SOURCE_CHARS) і малюнок без запису файлу й без зміни галереї; `isInterrupted` — позначка UI_INTERRUPTED.
- **Потік, перерваний перезавантаженням:** пам'ять потоку втрачено; наступний `tool.call` того самого `id` дає повний запис.
- **Зміна сесії** (`/clear`, `/resume`): тека визначається поточним `session_id` перед кожною операцією зі сховищем; сервер старої сесії зупиняється, нової — запускається лише за її `page.wanted`.
- **Пара виклику стиснута редактором контексту:** картки немає; запис і галерея лишаються, експорт за `ref` працює.
