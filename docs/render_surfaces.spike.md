# Spike: Що моди можуть малювати в чаті VS Code і терміналу

> **Status:** concluded
> **Created:** 2026-11-24
> **Updated:** 2026-11-25
> **Author:** claude-session-a8d9cb89
> **Time-box:** 1 сесія (~1,5 год)
> **Scope:** codebase (типи хоста 2.1.331, навички проєкту), prototype (одноразовий мод-проба поза репозиторієм)
> **Mode:** single
>
> **Target concept:** [C_VIS](./visual.concept.md) (створено за висновками спайка)
> **Serves:** створення C_VIS; [C_VIS_DEC_11](./visual.places.concept.md#C_VIS_DEC_11) (Entry 5)
> **Question(s):**
> 1. Чи підключає розширення VS Code 2.1.331 поверхню `vscode` для модів: чи непорожній `$.session.surfaces()` і чи доходять до мода події `ui.render` з `e.surface = 'vscode'`?
> 2. Що з намальованого модом VS Code справді показує: `Svg` і `Markdown` з таблицею в компонентах `ToolUse` (під викликом інструмента), `AssistantMessage` (блок відповіді), `CommandOutput` (вивід команди), `Pane` (панель), `AbovePrompt` (смуга над полем вводу)?
> 3. Що з цього малює термінал (Konsole: `Markdown`, `Raster`; `Image` там не малюється за типами хоста)?
> 4. (додано 2026-11-25) Чи може мод показати у VS Code інтерактивну сторінку (XHTML, SVG з подіями, JS) у вкладці webview без власного розширення, і чи доходять події сторінки до мода й назад?

## Context

Розробник спитав (`/dev-flow ask`, 2026-11-24), чи можна модом або стандартними засобами виводити в чаті CLI і VS Code динамічно сформований вміст: схеми, діаграми, таблиці, SVG. Типи хоста 2.1.331 (`interface Elements`) дають поверхні `terminal` елементи `Markdown`, `Raster`, `Image`, `Client` без `Svg`, а поверхні `vscode` — `Svg` і `Markdown` без `Image`, `Raster`, `Client`. Компоненти `ToolUse`, `ToolResult`, `AssistantMessage`, `CommandOutput`, `Pane`, `AbovePrompt` хост піднімає на кожній підключеній поверхні. Проте типи застерігають: назва поверхні не обіцяє, що хост малює; під хостом без поверхні хуки працюють, а намальоване не видно, і `$.session.surfaces()` порожній.

Проба `mods/ui-probe` на VS Code 2.1.296 (2026-10-12, backlog у [context_editor.plan.md](context_editor.plan.md)) показала, що розширення тоді не малювало `$.ui.log`, `toast`, `status`, `notice`, а `$.ui.notify` повертав `reason: 'no-surface'`. Встановлені зараз розширення — 2.1.330 і 2.1.331, CLI — 2.1.330. Без живої перевірки концепт мода показу вмісту спирався б на здогадку.

## Exploration Log

### Entry 1 — 2026-11-24 — Проба `render-probe` у сесії VS Code 2.1.331

**What was tried / researched:**
Одноразовий мод `render-probe` (тека dev-mods сесії, гаряче завантаження в цю сесію VS Code) малює однаковий вміст — Markdown-таблицю, блок mermaid, SVG-схему «concept → spec → plan» з SMIL-анімацією, `Raster` — у компонентах `ToolUse` (рядок його інструмента `render_probe`), `AssistantMessage` (блок відповіді з міткою `[render-probe]`), `CommandOutput` (`/render-probe`), `Pane` (`$.ui.open`) і `AbovePrompt`. Окремий хук `ui.render` без фільтра записує в журнал кожен запит малювання з компонентом і поверхнею, а `session.start`, інструмент і команда — `$.session.surfaces()`. Розробник описав, що бачить, через діалог з варіантами.

**Findings:**
- Поверхня є: `$.session.surfaces()` = `["vscode"]` при `session.start` і під час виклику інструмента; до мода приходять запити `ui.render` з `e.surface = "vscode"` для `AbovePrompt`, `UserMessage`, `ToolUse`, `ToolResult`, `AssistantMessage`, `Spinner`, `Pane`. На 2.1.296 поверхні не було (`no-surface`), тож це зміна хоста.
- `$.ui.open({ id: 'render-probe' })` повернув `{ isPlaced: true }`; розробник бачить панель, і в ній усе: SVG-схема, анімація смужки (SMIL), Markdown-таблиця як таблиця, і блок ```mermaid намальований як діаграма. **Виправлення:** у бандлі вебв'ю розширень 2.1.330 і 2.1.331 (`webview/index.js`, `extension.js`) рендерера mermaid немає: 0 збігів `mermaid`, `sequenceDiagram`, `classDiagram`, `gantt`, `dagre` (KaTeX — 25); найімовірніше, розробник прийняв за mermaid SVG-схему з тим самим змістом «concept → spec → plan» (перевірка коду 2026-11-24 16:36, фаза concept C_VIS; наживо підтверджено 2026-11-25: блок у звичайній відповіді з вмістом, якого проба не малювала (Kiwi7 → Mango3, Plum9), розробник бачить як код); блок mermaid у VS Code — код.
- Смугу `AbovePrompt` («render-probe band on vscode») розробник бачить над полем вводу.
- Картка в `ToolUse`: після першого виклику розробник її не побачив; після другого виклику (мод перезавантажено правкою) картку видно під рядком інструмента одразу, без розгортання. Журнал проби підтверджує, що хук спрацював на обох рядках `render_probe` і повернув картку (`ToolUse matched <tool_use_id> on vscode`), а `e.props.isExpanded` у VS Code — `undefined`. Чому картку першого виклику не було видно, не з'ясовано: або розробник не помітив, або вебвʼю ще не знало про хук `ToolUse` до перезавантаження.
- Вебвʼю (`webview/index.js`) малює дерево мода в рядку інструмента, коли в ньому є видимий вміст: функція `Za` — рамка (`borderStyle`), фон, непорожній текст, `Markdown` чи `Code`, будь-який інший елемент. Список компонентів, які вебвʼю запитує: `["AbovePrompt","Pane","AskUserQuestion","UserMessage","AssistantMessage","ToolUse","ToolResult","ToolGroup","CommandOutput","Spinner","AgentRow"]`. Налаштування розширення, яке це вмикало б, немає: працює без налаштувань.
- Картка в `AssistantMessage` у вигляді «власний рядок хоста (`await next(e)`) + картка під ним»: хук спрацював на двох завершальних відповідях ходу з міткою `[render-probe]` (`AssistantMessage matched "▶ research · chat uk / docs uk · style e" on vscode`, `… "Картка під рядком інструмента у VS Code " on vscode`), але розробник картки під ними не бачить. Проміжні текстові блоки посеред ходу (за ними йдуть виклики інструментів) VS Code не запитує як `AssistantMessage`: блок з міткою `[render-probe]` посеред ходу не дав жодного спрацювання навіть після перезавантаження мода, коли всі рядки запитано знову.
- Вебвʼю (`function PO`) малює дерево `AssistantMessage` з урахуванням того, чи містить дерево власний рядок хоста (`Qa`: вузол `engine`), чи змінено текст (`props.text`) і стан рядка (`rowStanding`: `free` / `held` / `released`). Щоб перевірити варіант, де дерево замінює рядок хоста (Markdown з текстом + картка, без `await next(e)`), у пробу додано мітку `[render-probe:replace]`.
- Гаряче перезавантаження мода з теки dev-mods відбувається посеред ходу, не пізніше за наступний виклик інструмента самого мода: `session.start` виконується ще раз, журнал у пам'яті модуля починається заново. Через 3–5 с після правки, якщо мод не викликали, перезавантаження ще не було (двічі).
- `$.ui.resolve(e)` під час виконання повертає всі 14 елементів (`Box` … `Image`, `Svg`, `Shader`, `Raster`, `Client`) на будь-якій поверхні, хоча типи звужують таблицю за поверхнею. Перевірка «чи є елемент у таблиці» нічого не каже; гілка за `e.surface` — єдиний надійний спосіб.

- Варіант заміни: на завершальній відповіді з міткою `[render-probe:replace]` хук спрацював (`AssistantMessage replace matched "Тест картки під блоком відповіді у VS Co" on vscode`), і розробник підтвердив («1 - Ок»): дерево мода, що замінює рядок хоста (`Markdown` з `e.props.text` + картка), VS Code показує.
- `CommandOutput`: розробник ввів `/render-probe`; `command.run` виконався на `vscode` (`command.run surfaces=["vscode"]`), але жодного запиту `ui.render` для `CommandOutput` не було. На місці виводу — текст хука (`render-probe command output (plain text the engine would draw)`).
- Вебвʼю обрізає `input` інструмента в props `ToolUse` (`F2` → `xO(input, { chars: 262144 })`: кожен рядок — до 65 536 символів, вкладеність — до 32). Це видно з коду, наживо не перевірено. Мод, що малює велике SVG з `input` свого інструмента, має брати джерело з `tool.call` (за `tool_use_id`), а не з `e.props.input`.

**Open questions:**
- ~~Чи малює VS Code блок ` ```mermaid ` у звичайній відповіді моделі (без мода) як діаграму~~ — ні: у бандлі вебв'ю розширень 2.1.330 і 2.1.331 (`webview/index.js`, `extension.js`) рендерера mermaid немає: 0 збігів `mermaid`, `sequenceDiagram`, `classDiagram`, `gantt`, `dagre` (KaTeX — 25); найімовірніше, розробник прийняв за mermaid SVG-схему з тим самим змістом «concept → spec → plan» (перевірка коду 2026-11-24 16:36, фаза concept C_VIS; наживо підтверджено 2026-11-25: блок у звичайній відповіді з вмістом, якого проба не малювала (Kiwi7 → Mango3, Plum9), розробник бачить як код).

---

### Entry 2 — 2026-11-24 — Та сама проба в терміналі (CLI 2.1.330, GNU screen)

**What was tried / researched:**
Копія проби з окремим журналом у процесі `claude --plugin-dir … --model haiku` під GNU screen (драйвер за зразком `dec10-probe/term.py`): модель викликає `render_probe` і відповідає з міткою, драйвер вводить `/render-probe`, знімки екрана `hardcopy`. Перший прогін — 80×48, другий — `stty cols 160 rows 150`.

**Findings:**
- `$.session.surfaces()` = `["terminal"]`. Запити `ui.render`: `InfoNotice`, `AbovePrompt`, `PromptHint`, `SessionMode`, `UserMessage`, `Spinner`, `ToolUse`, `ToolResult`, `AssistantMessage`, `TurnDuration`, `CommandOutput`, `Pane`.
- На знімках видно картки `ToolUse` (у рамці під рядком інструмента), `AssistantMessage` і `CommandOutput` та смугу «render-probe band on terminal» над полем вводу. `Markdown` малює таблицю псевдографікою, а блок mermaid — як код з підписом `mermaid`; `Raster` 24×3 видно як блоки `█`; `Svg` у терміналі не малює нічого (порожньо, без помилки).
- Панель без запиту людини хост ставить лише в терміналі від 144 колонок: при 80 — `{ isPlaced: false, reason: "unasked below 144 columns (80 now): placed when the person opens it, or when the terminal is widened to 144 columns" }`; при 160 — `isPlaced: true` і запит `Pane` (журнал налагодження: `ui.open render-probe render-probe (unasked, 160 columns): placed`). Сам вміст панелі на знімку не видно: вікно screen лишилося 80 колонок.
- `Image` не перевірявся: розробник працює в Konsole, а хост малює `Image` лише в kitty, Ghostty та iTerm2 3.5+.

### Entry 3 — 2026-11-24 — Інтерактивні панелі у VS Code 2.1.331: керування, потік, інтерактивність SVG

**What was tried / researched:**
До проби додано дві панелі. `render-probe-ui` — розділи 1–13 з усіма елементами керування панелі (`Button`, `Input`, `Select`, перемикач вигляду, посилання з `onLinkPress`, `Progress` з таймером, `Code` diff, `prompt.fill`/`suggest`/`submit`, `ui.copy`/`focus`/`scroll`, `session.messages`, SVG → PNG, `$.store`, «Намалюй» через `$.model.complete`, hover, утримання панелі хуком `ui.close`). `render-probe-stream` — потоковий показ: А) вхід інструмента `render_probe {svg}` під час генерації (`turn.step`, шматки `input`) з частковою картинкою `Svg`; Б) текст відповіді наживо; В) вивід процесу (`process.spawn`) за натисканням. Далі в `render-probe-ui` додано розділ 15 «Інтерактивність SVG»: а) кнопки поряд зі схемою, мод перемальовує SVG з підсвіченим вузлом; б) кожен вузол — свій `Svg` у `Box` з рамкою (`hover: { borderColor }`) і кнопкою під ним; в) «гарячі зони» — `Box position="absolute"` з кнопками ● поверх схеми (`top`/`left` у клітинках); г) картка, прихована `display: 'none'`, що з'являється через `hover: { display: 'flex' }`; д) `Svg` усередині `Button`; е) SVG з CSS `:hover`, `<title>`, `<a href>`, `onclick` під `isInteractive`.

**Findings:**
- Натискання й вибір у панелі VS Code доходять до мода: `ui.press element=<key> component=Pane requestId=<pane> surface=vscode`, далі `onPress`. Розділи 1–13 розробник окремо не звітував; у журналі видно натискання кнопок (`count`, `spawn`, `sel-*`, `part-btn-*`, `hot-btn-*`, `svgbtn-try`).
- Потік (розробник: «Все працює, як очікувалося»): А) SVG 4122 символи надійшов 1368 шматками `input` (4777 символів JSON) за ~23,5 с ще до `tool.call`, часткова картинка росла; Б) текст відповіді оновлювався наживо; В) `process.spawn` — 30 шматків, `code=0`, ~6,5 с. Мод просив перемальовування кожні 150 мс, а VS Code, судячи з лічильників інших запитів (`AbovePrompt` 1→30, `Spinner` 4→37 за ті ж ~23,5 с), перемальовує приблизно раз на 0,8 с (непрямий вимір: лічильника запитів панелі не було).
- Розділ 15 (розробник: «а, б - працюють; в - кнопки з крапками виводяться після зображення; г, е - не працюють; д - призводить до помилки»):
  - а) кнопки поряд + перемальовування SVG — працює;
  - б) схема з частин: окремі `Svg` у `Box` з рамкою, кнопка під кожним — натискання працюють (`part-btn-*` у журналі); `hover: { borderColor }` не діє (розробник після уточнення: «hover не працював, це мені здалося на темній темі через вплив курсора»; документація теж каже, що VS Code ігнорує `hover`, Entry 4); на знімку екрана (`.dev_flow/cache/live-test/render-probe/out-vscode/section15-1620.png`) окремої рамки `Box` навколо вузлів не видно — лише власні контури SVG; кнопки ● пункту в стоять стовпцем під картинкою;
  - в) `position: 'absolute'` у VS Code не накладає `Box` на попередній вміст: кнопки стоять у потоці після картинки; натискання доходять;
  - г) `hover: { display: 'flex' }` прихованого `Box` картку не показує;
  - д) `Svg` у `Button` — помилка під час виконання при побудові дерева: `JSX element <Button key="svgbtn"> holds strings and Text, not <Svg>`; падає весь рендер панелі (хук показав текст помилки), як і обіцяють типи («any other element refused»);
  - е) `isInteractive` у VS Code ігнорується: `:hover`, `<title>`, `<a href>`, `onclick` не працюють — подій усередині SVG немає.

### Entry 4 — 2026-11-24 — Пошук аналогів в інтернеті (на прохання розробника)

**What was tried / researched:**
Пошук спроб будувати інтерактивні панелі й схеми в чаті VS Code: документація модів Claude Code, issues `anthropics/claude-code`, MCP Apps (SEP-1865), Chat Output Renderer API і вбудований Mermaid у чаті Copilot.

**Findings:**
- **Документація модів Claude Code** ([interface](https://code.claude.com/docs/en/plugins/mods/interface#draw-in-the-vs-code-extension), [reference](https://code.claude.com/docs/en/plugins/mods/reference); покриває розширення VS Code станом на 2.1.299) перелічує, що розширення ігнорує й малює так, ніби властивості немає: `Box` — `position` з `top`/`left`/`right`/`bottom`, `alignSelf`, `borderDimColor`, `hover`; `Text` — `size`, `mono`, `tabular`, `hover`; `Button` — `hotkey`, `plain`, `autoFocus`, `action`, `hover`, `variant`, `role`; `Code` — `language`, `path`, `startLine`, `format`, `wrap` (diff показується сирим текстом); `Input`/`Select` — `autoFocus`, `rows`; `Svg` — `isInteractive`. `Client`, `Raster`, `Image` у VS Code немає. `Button` приймає дочірніми лише рядки й `Text` («Claude Code refuses any other element inside a `Button`»), а у VS Code малює свій `label`. Панель: у вікні від 800 px — збоку (`placement: 'dock'`), вужче — над полем вводу, 12 рядків до прокрутки; `$.prompt.suggest` у VS Code повертає `isShown: false`. Це збігається з Entry 3 (б — `hover`, в, г, д, е); розбіжність щодо `hover` у пункті б розробник зняв: рамка не змінювалась.
- **[anthropics/claude-code#106767](https://github.com/anthropics/claude-code/issues/106767)** (Desktop, 2.1.309, відкрите, мітка `stale`, відповідей мейнтейнерів немає): той самий запит — інтерактивний `Svg` у панелі. `Svg` малюється картинкою або фреймом без скриптів, «No pointer events reach the mod»; `Client` має `onPointer`, але без `Svg` і лише з координатами клітинок (~9×20 CSS px), тож перетягування вузла з абсолютних `Box` стрибає на рядок. Обхідний шлях автора: мод запускає локальний HTTP-сервер і окреме вікно браузера з інтерактивним графом.
- **MCP Apps** ([блог VS Code, 2026-01-26](https://code.visualstudio.com/blogs/2026/01/26/mcp-apps-support), [блог MCP](https://blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps/)): інструмент MCP указує `_meta.ui.resourceUri` на ресурс `ui://` з HTML, хост малює його в ізольованому iframe просто в чаті, зі скриптами; натискання йдуть у хост через JSON-RPC (`postMessage`) як виклики інструментів, результат повертається моделі. Підтримують Claude (веб, Desktop), ChatGPT, Goose і **Copilot у VS Code**. Сам Claude Code UI-ресурси не малює: [#95149](https://github.com/anthropics/claude-code/issues/95149) (відкрите; обхід — повертати поруч з текстом блок-картинку), а документація [MCP у Claude Code](https://code.claude.com/docs/en/mcp) лише каже, що UI-ресурси відфільтровано. Сторонній запис ([Esonhugh/claude-code#1120](https://github.com/Esonhugh/claude-code/issues/1120)) стверджує, що 2.1.310+ під `CLAUDE_CODE_MCP_APPS_HOST=1` оголошує розширення `io.modelcontextprotocol/ui` і передає `_meta.ui` хосту-обгортці (Desktop), але сам не малює; не перевірено.
- **Chat Output Renderer API** VS Code ([1.103](https://code.visualstudio.com/updates/v1_103)): розширення реєструє рендерер для MIME-типу результату інструмента й малює його у webview в чаті; приклад — Mermaid. Proposed API (не публікується в Marketplace) і лише для чату Copilot, не для панелі Claude Code; скарги — iframe повільні, діаграма зникає при прокрутці ([#265117](https://github.com/microsoft/vscode/issues/265117), [#293060](https://github.com/microsoft/vscode/issues/293060)).
- **Mermaid у чаті Copilot** з [1.109](https://code.visualstudio.com/updates/v1_109) (січень 2026): вбудований інструмент `renderMermaidDiagram`, масштаб і зсув з Alt, «відкрити в редакторі», «копіювати джерело»; вибору вузлів і експорту немає ([#298869](https://github.com/microsoft/vscode/issues/298869)). Для розширення Claude Code запит на Mermaid закрито як NOT_PLANNED ([#20529](https://github.com/anthropics/claude-code/issues/20529)), а `Markdown` у панелі мода показує блок mermaid кодом (виправлення в Entry 1).

---

### Entry 5 — 2026-11-25 — Інтерактивна сторінка у webview без розширення: мод + локальний сервер + Simple Browser

**What was tried / researched:**
Одноразовий мод `webview-probe` у теці dev-mods сесії (розширення Claude Code 2.1.331; Code - OSS 1.138.0). Мод через `$.process.spawn` запускає `server.py` (python3, лише стандартна бібліотека; слухає тільки `127.0.0.1`, порт дає ОС, кожен запит несе токен з `secrets`). Сервер віддає `page.xhtml` як `application/xhtml+xml`, шле потік SSE (точку графіка щопів секунди і файл стану мода, щойно той змінився) і кожну подію сторінки (`POST /event`) друкує рядком у stdout. Мод читає ці рядки з потоку `spawn`, пише файл стану (лічильник, остання подія, вміст для сторінки) і перемальовує свою панель; запит «агентові» подає через `$.prompt.submit`. Сторінка: SVG-схема (клік, наведення з `:hover` і `<title>`, перетягування вузлів зі стрілками, що йдуть за ними, анімація ребер CSS), форма XHTML, живий графік, блок вмісту від мода чи агента (фрагмент XHTML через `DOMParser`; клік по елементу з `data-id` повертається в мод), кнопки «Надіслати агентові» і «Пінг». Перевірив розробник: спершу кліком по посиланню в панелі мода, потім через «Simple Browser: Show».

**Findings:**
- **Посилання з панелі мода** розширення Claude Code відкриває через `$BROWSER`, а без нього — через `vscode.env.openExternal` (код `extension.js` 2.1.331). Simple Browser реєструє для `localhost` лише варіант відкриття (пріоритет `Option`), тож клік відкрив **системний браузер** (розробник: «Відкрився зовнішній браузер. Все працює добре.»). Відкривати у VS Code за замовчуванням мало б налаштування `"workbench.externalUriOpeners": {"localhost:*": "simpleBrowser.open"}` (не перевірено); викликати команду VS Code мод не може.
- **Simple Browser** («Simple Browser: Show» + адреса): сторінка у webview VS Code (UA `code-oss/1.138.0 … Electron/42.11.10`), XHTML, темна тема через `prefers-color-scheme`, SSE підключився. Розробник: «У Simple Browser теж все працює нормально».
- **Сторінка → мод:** перетягування, клік, форма, пінг і клік по вмісту від агента доходять у мод за 2–18 мс (одне перетягування — 48 мс), перше завантаження — 83–101 мс. **Мод → сторінка:** файл стану → SSE; на сторінці з'являються підтвердження «✓ мод отримав #N», вміст з панелі мода (кнопка «Надіслати на сторінку», `ui.press` з `surface=vscode`) і від агента (інструмент мода `push`, XHTML із вбудованим SVG).
- **`$.prompt.submit` з циклу читання процесу:** коли сесія вільна, хід почався за 0,2 с (запит зі сторінки «Що зараз вибрано на схемі?» став ходом агента). Під час ходу запит чекає в черзі: проміс розв'язався лише після кінця ходу (через 12 с), і запит став наступним ходом. Тож форма на сторінці може повертати значення агентові.
- **У сам чат стороннє розширення не дістається:** `package.json` розширення Claude Code 2.1.331 у `contributes` має лише `commands`, `configuration`, `jsonValidation`, `keybindings`, `menus`, `views`, `viewsContainers`, `walkthroughs` — жодних розширень Markdown, рендерерів блокнота чи виводу чату; `extensionDependencies` і експортованого API немає (перевірено 2026-11-25). Тому інтерактивний вміст — лише в окремій вкладці.
- **Життя сервера** (типи хоста, `$.process.spawn`): дочірній процес живе, поки триває цикл читання; вихід із циклу, `next.signal` чи вивантаження модуля (зокрема гаряче перезавантаження) його вбиває. Сервер проби ще й завершується сам, коли файл стану називає інший id сервера.
- Ціна: лише python3 (є на машині) і мод, розширення не потрібне; вкладку людина відкриває сама (або посиланням, якщо налаштовано відкривач).

**Impact on direction:** у вкладці VS Code можлива повна інтерактивність (XHTML, SVG з подіями, JS, потокові оновлення) без власного розширення — як окремий режим «відкрити інтерактивно» поряд із карткою й панеллю мода. Це новий варіант для відкритого рішення C_VIS_DEC_11.

---

## Alternatives Considered

| # | Approach | Pros | Cons | Verdict |
|---|----------|------|------|---------|
| 1 | Без мода: Markdown у відповіді (таблиці, код, ASCII-схеми) | Нічого будувати; обидві поверхні | Немає SVG і картинок; mermaid у терміналі — код | chosen як базовий рівень |
| 2 | Без мода: артефакт на claude.ai (HTML, вбудований SVG, Mermaid) | Повна графіка, інтерактивність | Поза чатом, у браузері; вміст іде на claude.ai | chosen для великих схем, коли поза чатом прийнятно |
| 3 | Без мода: файл `.svg`/`.html`/`.md`, відкритий у VS Code | Локально | Людина відкриває вручну; не в чаті | rejected як основний шлях |
| 4 | Мод: картка `ToolUse` під рядком власного інструмента (модель викликає інструмент з SVG/mermaid/таблицею) | Видно одразу в обох поверхнях; місце в розмові; не змінює рядки хоста | Джерело йде через `input` і коштує токенів; `Svg` у терміналі порожній — треба запасний шлях | chosen — основа концепту |
| 5 | Мод: панель `Pane` (`$.ui.open`) | У VS Code малює SVG, анімацію, таблицю (mermaid — код, див. виправлення в Entry 1); живе поза рядками | Одна на мод, не в потоці розмови; у терміналі без запиту — від 144 колонок | chosen як доповнення («остання схема») |
| 6 | Мод: заміна блоку відповіді `AssistantMessage` (наприклад, блок ` ```svg ` → `Svg`) | Модель пише SVG прямо в тексті, без інструмента | У VS Code — лише завершальні відповіді і лише повна заміна рядка хоста (мод малює весь текст сам); зберігається лише малюнок, не повідомлення | needs more data (заміна в терміналі не перевірена) |
| 7 | Мод: вивід власної команди `CommandOutput` | Людина викликає показ сама | VS Code не запитує `CommandOutput` | rejected для VS Code |
| 8 | Мод: смуга `AbovePrompt` | Видно в обох поверхнях | Мала висота; одна на мод | rejected для схем (годиться для стану) |
| 9 | Мод: інтерактивна панель — кнопки, `Select`, поле вводу поряд зі схемою; мод перемальовує SVG за станом (Entry 3) | Перевірено у VS Code: натискання доходять, схема оновлюється; можна дії «зберегти», «PNG», «у запит», «намалюй» | Перемальовування ~раз на 0,8 с; клік — по кнопці, не по точці схеми | chosen як спосіб взаємодії з панеллю |
| 10 | Мод: події всередині SVG — клік або наведення на вузол, «гарячі зони» поверх картинки, `Svg` у `Button`, картка при наведенні | Звичний для діаграм спосіб | VS Code: `isInteractive` ігнорується, `position: 'absolute'` не накладає, `Svg` у `Button` — помилка, `hover` з `display` не діє (Entry 3) | rejected |
| 11 | Мод: потоковий показ SVG, поки модель пише вхід інструмента (`turn.step`, шматки `input`) | Схема росте на очах; не чекає кінця виклику | Часткове SVG треба закривати самому; ~1 кадр на 0,8 с | chosen як можливість концепту (Entry 3) |
| 12 | MCP App: сервер MCP з ресурсом `ui://` (HTML зі скриптами в iframe чату) | Повна інтерактивність; стандарт; працює в Claude Desktop/веб і Copilot у VS Code | Claude Code (CLI і його розширення VS Code) UI-ресурси не малює (#95149) (Entry 4) | rejected зараз; стежити за #95149 |
| 13 | Мод + локальний HTTP-сервер і окреме вікно браузера (обхід із #106767) | Повний JS: перетягування, масштаб, клік по вузлу | Поза панеллю; свій сервер, токен, життєвий цикл; модулі мода без мережевого сервера — потрібен окремий процес (`$.process.spawn`) | перевірено (Entry 5): працює в Simple Browser VS Code і в системному браузері; обрано — C_VIS_DEC_11, варіант D (2026-11-25) |
| 14 | Окреме розширення VS Code з Webview-панеллю поруч із Claude Code (зв'язок через файли чи MCP) | Webview VS Code має скрипти й події миші | Окремий продукт і встановлення; не в чаті Claude Code | відхилено — C_VIS_DEC_11 закрито варіантом D (2026-11-25); варіант 13 дає те саме без розширення, крім автоматичного відкриття вкладки |

## Conclusion

**Verdict:** концепт мода показу динамічного вмісту здійсненний. VS Code 2.1.331 підключає поверхню `vscode` і малює дерева модів: панель, смугу, картку під рядком інструмента, блок відповіді (лише як повну заміну рядка хоста) з `Svg`, SMIL-анімацією, Markdown-таблицями (mermaid — код на обох поверхнях, виправлення в Entry 1). Термінал (2.1.330) малює картки в рядках розмови, Markdown і `Raster`, але не `Svg`.

**Key constraints discovered:**
- Поверхню визначає `e.surface`; таблиця `$.ui.resolve(e)` під час виконання однакова (14 елементів) на всіх поверхнях — перевіркою наявності елемента не можна вибрати гілку.
- VS Code: `AssistantMessage` — лише завершальні відповіді ходу і лише дерево без `await next(e)`; `CommandOutput` не запитується; `input` у props `ToolUse` обрізано до 65 536 символів на рядок (з коду).
- Термінал: `Svg` не малюється; mermaid лишається кодом; `Image` — лише kitty, Ghostty, iTerm2 3.5+ (розробник працює в Konsole); панель без запиту — від 144 колонок.
- Модуль мода не має DOM: mermaid він сам не намалює на жодній поверхні (VS Code теж не має рендерера mermaid, Entry 1); на машині немає `mmdc` і `dot`, є `rsvg-convert` і `magick` (SVG → растр через `$.process.run`).
- Хост `Svg`: `source` ≤ 131 072 символи, `alt` обов'язковий, без скриптів; підказки `<title>` і наведення у VS Code не працюють (за типами; підтверджено наживо, Entry 3).
- Інтерактивність у VS Code — лише через елементи керування поряд зі схемою і перемальовування: подій усередині SVG немає, `Svg` у `Button` — помилка рендера; `position`, `hover`, `isInteractive`, `Code format` VS Code ігнорує (Entry 3; перелік ігнорованих властивостей — у документації, Entry 4). Аналогів з подіями всередині SVG у чаті Claude Code немає: схожий запит для Desktop (#106767) відкритий без відповіді, MCP Apps Claude Code не малює.
- Повна інтерактивність можлива лише поза розмовою: сторінка з локального сервера, який запускає мод, у Simple Browser VS Code або в системному браузері (Entry 5). Вкладку мод відкрити не може; посилання з панелі за замовчуванням іде в системний браузер.

**Recommendations for the concept:**
- Окремий мод, не частина `context-editor`. Основа — власний інструмент (альтернатива 4): модель передає SVG або таблицю (mermaid не малюється ніде — схему дає лише SVG, яке пише модель або будує мод; рішення — у концепті C_VIS); картка `ToolUse` малює `Svg`/`Markdown` у VS Code, а в терміналі — `Markdown` і растр SVG у `Raster` (через `rsvg-convert`/`magick`), з `alt` як останнім запасним варіантом.
- Джерело брати з `tool.call` за `tool_use_id`, не з `e.props.input` (обрізання у VS Code).
- Розглянути панель «остання схема» (альтернатива 5) як доповнення для VS Code, з керуванням поряд зі схемою (альтернатива 9): вибір вузла чи вигляду, дії «зберегти», «PNG», «у запит».
- Малювати SVG потоком, поки модель пише вхід інструмента (альтернатива 11): часткове SVG закривати (`partialSvg` проби) і не просити перемальовування частіше, ніж VS Code малює.
- Заміну блоків ` ```svg ` у відповіді (альтернатива 6) відкласти: потребує перевірки в терміналі й рішення щодо того, що мод малює весь текст відповіді сам.
- Не включати: `CommandOutput` для VS Code, `Image` (Konsole), `Client`.
- Для інтерактивного режиму (перетягування, клік по вузлу, форми) — сторінка з локального сервера мода (альтернатива 13, Entry 5), обрано рішенням C_VIS_DEC_11 (варіант D).

**Artifacts to keep:**
- `.dev_flow/cache/live-test/render-probe/` — мод-проба, драйвер термінала, знімки екрана й журнали подій (запис у `.dev_flow/cache/_index.yaml`).
- `.dev_flow/cache/live-test/webview-probe/` — мод-проба Entry 5 (мод, `server.py`, `page.xhtml`) і журнал подій.

**Artifacts to discard:**
- Мод-проба в теці dev-mods сесії `~/.claude/dev-mods/a8d9cb89-…/render-probe/` (вимкнути або видалити після спайка: інакше вона малює смугу й картки в цій сесії VS Code) — видалено 2026-11-24 16:24 на прохання розробника; копія джерел — `.dev_flow/cache/live-test/render-probe/probe/`.
- Робочі копії в scratchpad сесії (`rp-term/`, `render-probe/`, `webview-probe/`).
- Мод-проба `~/.claude/dev-mods/a8d9cb89-…/webview-probe/` (Entry 5) — видалено 2026-11-25 10:04 після звірки з копією джерел у `.dev_flow/cache/live-test/webview-probe/`.
