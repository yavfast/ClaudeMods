# Spike: Віджети Claude — чи є в них API і чи доступні вони в чаті сесії Claude Code

> **Status:** concluded
> **Created:** 2026-12-15
> **Updated:** 2026-12-22
> **Author:** claude-session-0da8cc5e
> **Time-box:** Q1–Q2 — 1 сесія, до 10 джерел; Q3 — решта тієї ж сесії, до 10 джерел; Q4 — та сама сесія, один прототип; Q5 — та сама сесія, код SDK і живий запуск `basic-host`; Q6 — та сама сесія, оголошення API плагінів і один живий виклик; Q6 наживо — пробний мод, два прогони stream-json
> **Scope:** external (стаття й довідка claude.com, support.claude.com; для Q3 — Context7, modelcontextprotocol.io, репозиторії `modelcontextprotocol/ext-apps` і `modelcontextprotocol/modelcontextprotocol`, реєстр npm, документація конекторів claude.com) · codebase (інструменти цієї сесії, MCP артефактів, рядки бінарника CLI і бандла розширення VS Code) · prototype (Q4: тестовий MCP App, прогони CLI і сесії VS Code) · codebase і prototype (Q5: клон `ext-apps` v2.0.4, приклад `basic-host` наживо з пробою по HTTP, Simple Browser VS Code і headless Chromium) · codebase і prototype (Q6: оголошення API плагінів `$`, записані хостом 2.1.346, сервер сторінки мода `visual`, живий виклик `ReadMcpResourceTool`) · prototype (Q6 наживо: пробний мод `host-mod` з `--plugin-dir`, два прогони stream-json вкладеного бінарника 2.1.346 на sonnet)
> **Mode:** single
>
> **Target concept:** [C_VIS](./visual.concept.md) (як вхідні дані; рішення не потрібне)
> **Serves:** —
> **Question(s):** Q1 — що таке віджети зі статті «Make widgets» і яке в них API (як створюються, на чому побудовані, дані, оновлення, межі)? Q2 — чи доступні вони (або їхній механізм) у чаті сесії Claude Code: в інструментах агента, у MCP артефактів, в API плагінів `$`? Q3 — що таке MCP Apps: специфікація та її статус, SDK (сервер і вигляд), протокол між виглядом і хостом, які хости малюють вигляди і що з цього підтримує Claude Code? Q4 — що покаже чат сесії Claude Code у VS Code, якщо підключити справжній MCP App? Q5 — чи можна відкрити вигляд MCP App у вкладці Simple Browser VS Code або в системному браузері? Q6 — чи може мод бути тим хостом, який потрібен для роботи MCP App: дізнатися, що інструмент має вигляд, прочитати ресурс `ui://`, передати вигляду вхід і результат інструмента, пересилати його виклики й повідомлення в сесію?

## Context

Розробник дав посилання на статтю https://claude.com/resources/articles/make-widgets (опубліковано 2026-12-14) і спитав, яке API віджетів існує і чи доступне воно в чаті сесії. Мод `visual` (C_VIS) малює картинки в чаті через `ui.render`, тому новий спосіб показу інтерактивного вмісту в чаті — потенційна поверхня для мода.

## Exploration Log

### Entry 1 — 2026-12-15 — Стаття й довідка

**What was tried / researched:** стаття https://claude.com/resources/articles/make-widgets; довідка iOS https://support.claude.com/en/articles/18999074 і Android https://support.claude.com/en/articles/18999073 (WebFetch).

**Findings:**
- Віджет — це віджет головного екрана телефона (iPhone, iPad, Android). Людина просить Claude в чаті мобільного застосунку («Make me a Home Screen widget…») або бере шаблон у Settings > Widgets. В інкогніто-чатах віджет створити не можна.
- Віджет прив'язаний до артефакта: його відкривають «in Artifacts», а видалення віджета видаляє і його артефакт. На Android потрібен Android System WebView 140+, отже вміст — вебсторінка.
- Джерела даних: один підключений застосунок (конектор), Claude (30 запитів на день на пристрій), зовнішні сайти, заплановані завдання, чати, геолокація (лише iOS). Не підтримуються Claude Docs, Claude Data, більшість фінансових і медичних конекторів, а також **конектор, що запускає сесії Claude Code**.
- Оновлення раз на 15–60 хв (вирішує ОС). Якщо застосунок не відкривати сім днів, віджет показує «Update in Claude». Введені дані зберігаються лише на пристрої. Віджетами не можна ділитися.
- Вимоги: iOS або iPadOS 26.4+ (дуже великий розмір — iOS 27), Android 12+; бета на планах Pro, Max, Ultra. Створення, зміни, відповіді й перевірки безпеки зараховуються в ліміти плану.
- Жодне з трьох джерел не згадує API, SDK, маніфест, глобальні змінні сторінки чи програмний шлях створення.

**Open questions:**
- Чи можна зробити віджет з артефакта, опублікованого не з мобільного чату (наприклад, через MCP артефактів), — у джерелах не сказано.

---

### Entry 2 — 2026-12-15 — Інструменти цієї сесії і MCP артефактів

**What was tried / researched:** список інструментів сесії (VS Code, CLI 2.1.347), включно з відкладеними; `describe_capabilities` і `list_types` з запитом «widget» сервера `claude-artifacts`; `guide` того ж сервера.

**Findings:**
- Серед інструментів сесії, зокрема відкладених, немає інструмента віджетів (`show_widget`, `read_widget_context` тощо).
- Runtime contract артефактів 0.2.110 дає сторінці можливості `artifact`, `assets`, `comments`, `db`, `desktop`, `dictation`, `downloads`, `files`, `mcp`, `room`, `sample`, `tts`, `ui`, `user`. Можливості `widget` або подібної немає; `list_types` за «widget» повертає порожній список; у темах `guide` віджетів немає.
- Найближче, що доступне з цього чату, — опублікувати сторінку-артефакт; з можливістю `desktop` її можна встановити як застосунок для комп'ютера. Це не віджет головного екрана.

---

### Entry 3 — 2026-12-15 — «Віджети» в бінарнику Claude Code

**What was tried / researched:** рядки встановленого бінарника CLI 2.1.347 (`~/.local/share/claude/versions/2.1.347`) і бандла розширення VS Code 2.1.346 (`resources/native-binary/claude` та решта файлів розширення), прочитані скриптом на `python3 -I`. Це докази присутності коду, а не поведінки: живого прогону не було.

**Findings:**
- У CLI «віджет» означає **вигляд MCP Apps** (SEP-1865), а не віджет головного екрана. CLI оголошує `offer:io.modelcontextprotocol/ui` і тип `text/html;profile=mcp-app`. Члени `_meta.ui` інструмента (`resourceUri` з `ui://`, `visibility: model | app`) він передає далі «for a host that renders the tool's `ui://` resource». Запит керування `mcp_read_resource` читає ресурс лише зі схемою `ui://`, а відповідь інструмента з `ui://`-ресурсом може мати до 8 388 608 байтів.
- Інструмент моделі `read_widget_context`: «Read the current state an MCP App view has shared with you. Views are drawn in the conversation from earlier tool calls…». Вигляд має `widget_id` (`widget_` і 8 символів); відповідь — JSON з `widget_id`, `tool_name`, `view`, `widget_reported_state` і зображеннями. Стан надсилає **віддалений клієнт** разом із промптом (`src/services/widgetContext/widgetContextWire.ts`), а в тексті він обрамлений як `untrusted-widget-state`.
- Можливість протоколу між CLI і хостом `ui_pane_widget_v1` стоїть поруч з іншими можливостями клієнта SDK. Отже, малює вигляди хост-застосунок (ймовірно, Claude desktop або claude.ai), а не сам CLI.
- `show_widget` разом із `read_me` з'являється в тексті промпту під прапорцем (`tengu_velvety_finch`): «call read_me for the elicitation module, then show_widget once». Це вбудовані в чат HTML-картки (`widget_code`, `.elicit-card`), якими хост-застосунок питає людину, наприклад про вибір дизайн-системи. У цій сесії такого інструмента немає.
- У бандлі розширення VS Code 2.1.346 маркери MCP Apps (`profile=mcp-app`, `io.modelcontextprotocol/ui`, `ui_pane_widget`, `widget_reported_state`, `McpApp`) є лише у вкладеному бінарнику CLI; у коді самого розширення (webview) їх немає. Рендерера виглядів MCP Apps у чаті VS Code не знайдено.

**Open questions:**
- Чи приймає `$.tool.register` (інструменти плагінів, такі як `mcp__visual__show`) `_meta.ui` і чи передає його хосту, як члени `_meta` інструментів MCP-сервера.
- Який хост малює вигляди MCP Apps з сесії Claude Code (вкладка Code застосунку desktop, claude.ai/code) — не перевірено наживо.

---

### Entry 4 — 2026-12-15 — MCP Apps: специфікація, SDK, хости (Q3)

**What was tried / researched:** Context7 `/modelcontextprotocol/ext-apps` (три запити); https://modelcontextprotocol.io/extensions/apps/overview; матриця підтримки розширень — сирий `docs/extensions/client-matrix.mdx` репозиторію `modelcontextprotocol/modelcontextprotocol`, бо в markdown-версії сторінки позначки підтримки зникають; специфікації `specification/2026-01-26/apps.mdx` і `specification/draft/apps.mdx` репозиторію `modelcontextprotocol/ext-apps`; реєстр npm для `@modelcontextprotocol/ext-apps`; документація claude.com: `connectors/building/mcp-apps/quickstart`, `getting-started`, `app-tools`; один вебпошук; рядки бінарника CLI 2.1.347 (скрипт з Entry 3).

**Findings:**
- **Специфікація.** SEP-1865 «MCP Apps: Interactive User Interfaces for MCP», трек Extensions, статус Stable (2026-01-26), створено 2025-11-21. Ідентифікатор розширення — `io.modelcontextprotocol/ui`; це перше офіційне розширення MCP. У репозиторії дві редакції, `2026-01-26` і `draft`. Draft додає `ui/download-file`, `ui/notifications/request-teardown` і `sampling/createMessage` з вигляду.
- **Модель даних.** Інструмент оголошує `_meta.ui.resourceUri` (`ui://…`) і `visibility` (за замовчуванням `["model", "app"]`; лише `app` — інструмент для виклику з вигляду, моделі він не видимий). Плаский ключ `_meta["ui/resourceUri"]` застарів і зникне до GA. Ресурс — HTML з MIME `text/html;profile=mcp-app`. У `_meta.ui` ресурсу є:
  - `csp`: `connectDomains`, `resourceDomains`, `frameDomains`, `baseUriDomains`; порожнє поле означає, що зовнішніх джерел немає;
  - `permissions`: camera, microphone, geolocation, clipboardWrite;
  - `domain`: окреме походження sandbox, формат якого визначає хост;
  - `prefersBorder`.
  
  Хост може завантажити ресурс ще до виклику інструмента.
- **Узгодження.** Хост оголошує в `initialize` `capabilities.extensions["io.modelcontextprotocol/ui"] = { mimeTypes: ["text/html;profile=mcp-app"] }`. Сервер перевіряє це (`getUiCapability`) і повинен мати текстовий запасний шлях: `content` обов'язковий і тоді, коли UI є.
- **Транспорт.** Вигляд — це iframe. Він обмінюється з хостом JSON-RPC через `postMessage`, «власним діалектом MCP». Веб-хост МУСИТЬ ставити проміжний Sandbox proxy з іншим походженням (`allow-scripts`, `allow-same-origin`): proxy надсилає `ui/notifications/sandbox-proxy-ready`, хост відповідає `ui/notifications/sandbox-resource-ready` з HTML, а proxy вантажить вигляд з CSP за `ui.csp` і `object-src 'none'`.
- **Повідомлення.** View → Host:
  - `ui/initialize`, потім `ui/notifications/initialized`;
  - `tools/call` — інструменти свого сервера через хост;
  - `resources/read`;
  - `notifications/message` — журнал;
  - `ui/open-link`;
  - `ui/message` — повідомлення в чат від імені `user`;
  - `ui/update-model-context` — контекст для наступних ходів моделі; кожен запит заміщує попередній;
  - `ui/request-display-mode` — `inline`, `fullscreen` або `pip`;
  - `ui/notifications/size-changed`;
  - `ping`.
  
  Host → View:
  - `ui/notifications/tool-input-partial` — 0..n разів, аргументи під час стрімінгу;
  - `ui/notifications/tool-input` — рівно раз;
  - `ui/notifications/tool-result` або `ui/notifications/tool-cancelled`;
  - `ui/notifications/host-context-changed`;
  - `ui/resource-teardown`.
- **Контекст і можливості хоста.** `hostContext` у відповіді на `ui/initialize` має поля `toolInfo`, `theme`, `styles.variables` (стандартні CSS-змінні) і `styles.css.fonts`, `displayMode`, `availableDisplayModes`, `containerDimensions`, `locale`, `timeZone`, `userAgent`, `platform`, `deviceCapabilities`, `safeAreaInsets`. Можливості хоста (`McpUiHostCapabilities`): `openLinks`, `downloadFile`, `serverTools`, `serverResources`, `logging`, `sandbox`, `updateModelContext`, `message`, `sampling`, `experimental`.
- **SDK.** Пакет npm `@modelcontextprotocol/ext-apps`: 38 версій, latest 2.0.4 від 2026-10-27. Лінія 1.x працює з MCP SDK 1.x (`@modelcontextprotocol/sdk`), лінія 2.x — з `@modelcontextprotocol/server`. Частини пакета:
  - `/server`: `registerAppTool`, `registerAppResource`, `RESOURCE_MIME_TYPE`, `getUiCapability`;
  - клас `App` у вигляді: `connect()` сам вибирає транспорт; обробники `ontoolinput`, `ontoolresult`, `onhostcontextchanged`, `onteardown`; методи `callServerTool`, `sendMessage`, `updateModelContext`, `requestDisplayMode`, `sendSizeChanged`, а від 1.7.0 — `registerTool`; помічники `applyDocumentTheme`, `applyHostStyleVariables`, `applyHostFonts`;
  - модуль `app-bridge` (`AppBridge`) для власного хоста.
  
  Є приклади й шаблони для React, Vue, Svelte, Preact, Solid і vanilla JS. Для сторонніх хостів є клієнт `@mcp-ui/client`. SDK не обов'язковий: протокол можна писати напряму. Для Claude Code є плагін навичок `mcp-apps@mcp-apps` (`/plugin marketplace add modelcontextprotocol/ext-apps`).
- **Хости.** У матриці спільноти позначку MCP Apps мають Claude (web), Claude Desktop, VS Code GitHub Copilot, Microsoft 365 Copilot, Goose, ChatGPT, Cursor, Glean, Paperclip, Postman, MCPJam, mcp-use, Mastra, Archestra.AI і agentgateway. Частково підтримують Kiro, Cherry Studio і MCP Inspector. **У Claude Code позначки немає**, хоча Skills і Tasks у нього позначені.
- **Claude як хост (claude.com/docs).** Документація каже прямо: «Rendering the UI takes a host that supports MCP Apps, such as the Claude desktop app. Claude Code calls the tool as text and doesn't render the UI.» Якщо інструмент повертає `structuredContent`, Claude Code отримує його в `tool_result` як JSON-рядок. Claude як хост дає:
  - бічну панель і повний екран;
  - точки входу зі сторінки Artifacts;
  - App tools: вигляд реєструє інструменти через `app.registerTool`, і Claude викликає їх з дозволу людини. Межі: 64 інструменти, 1 MiB визначень, 45 с на відповідь, 100 000 символів результату. Працює лише з віддаленим конектором, в «unified Claude experience» і не в кожній організації;
  - повідомлення з вигляду, вбудовані сайти, завантаження файлів.
  
  Походження sandbox — перші 32 hex-символи SHA-256 від URL сервера плюс `.claudemcpcontent.com`. Перед показом вигляду Claude питає дозволу (Allow once / Always allow). Сервер, доданий за URL, Claude досягає з інфраструктури Anthropic, тому `localhost` не підходить.
- **Бінарник CLI 2.1.347.** Регулярний вираз `(?:^|__)(?:list_widget_tools|read_widget_context|widget_context_v0)$` стоїть серед інструментів хост-застосунку (`set_session_title`, `run_in_terminal`, `list_terminal_tabs`, `detach_session`, `start_session`, `list_scheduled_tasks`). Поруч є шляхи `/api/cowork/widgets_mcp` і `https://sandbox.claudemcpcontent.com/imagine_mcp`. Це ознака, що застосунок Claude desktop (Code або Cowork) дає сесії Claude Code інструменти виглядів: перелік App tools вигляду (`list_widget_tools`) і читання його стану (`read_widget_context`). Наживо не перевірено.

**Open questions:**
- Чи малює вкладка Code застосунку Claude desktop вигляди MCP Apps з MCP-серверів сесії Claude Code: бінарник на це вказує, документація мовчить.

### Entry 5 — 2026-12-15 — Тестовий MCP App наживо (Q4)

**What was tried / researched:** мінімальний MCP App у `.dev_flow/cache/live-test/mcp-app-probe/` (git його ігнорує; опис у `.dev_flow/cache/_index.yaml`, група `mcp-app-probe`). Це сервер stdio на `@modelcontextprotocol/ext-apps` 2.0.4 і `@modelcontextprotocol/server` 2.5.0, що запускається командою `node server.ts`. Інструмент `show_probe_card` має `_meta.ui.resourceUri` `ui://mcp-app-probe/card.html`. Вигляд — один HTML-файл (vite singlefile), який після підключення викликає службовий інструмент `probe_ping` (`visibility: ["app"]`). Сервер пише в журнал кожне повідомлення хоста. Прогонів було три:
- перевірка з імітацією клієнта, що оголошує розширення;
- CLI 2.1.347 у stream-json (sonnet, `--mcp-config`);
- сесія VS Code: сервер у local scope проєкту, Reload Window, виклик інструмента з чату.

**Findings:**
- Сервер робочий: з клієнтом, що оголошує `io.modelcontextprotocol/ui`, `tools/list` віддає `_meta.ui` (і застарілий `ui/resourceUri`), а `resources/read` віддає HTML з MIME `text/html;profile=mcp-app`.
- CLI 2.1.347 у stream-json і вкладений бінарник розширення VS Code 2.1.346 (його запускає розширення з `--output-format stream-json --input-format stream-json`) поводяться однаково:
  - в `initialize` (протокол `2025-11-25`) оголошують лише `roots` і `elicitation`, без `extensions`;
  - перед `initialize` надсилають `server/discover`;
  - після нього надсилають `tools/list` і `resources/list`;
  - запиту `resources/read` ресурсу `ui://` немає;
  - виклику `probe_ping` немає, тобто вигляд не запускався.
- Модель отримує в `tool_result` лише `structuredContent` як JSON-рядок; текст із `content` (запасний шлях для хостів без UI) до неї не доходить.
- Рядок `offer:io.modelcontextprotocol/ui` з бінарника (Entry 3) у цих двох режимах не вмикає розширення. Ймовірно, його вмикає клієнт, який сам пропонує UI (застосунок desktop), але це не перевірено.

**Open questions:**
- Те саме, що в Entry 4: вкладка Code застосунку Claude desktop.

### Entry 6 — 2026-12-15 — Вигляд поза чатом: браузер і Simple Browser (Q5)

**What was tried / researched:** код SDK `ext-apps` (клон тегу v2.0.4: `src/app.ts`, `src/message-transport.ts`, приклад `examples/basic-host`) і код проби `server.ts`. Потім живий запуск: проба з входом Streamable HTTP (`PROBE_HTTP_PORT=3001`) як окремий процес, копія `basic-host` 2.0.4 під `node`, сторінка хоста в headless Chromium і у вкладці Simple Browser VS Code.

**Findings:**
- Відкритий як звичайна сторінка, вигляд не працює. `App.connect()` без аргументів створює `PostMessageTransport(window.parent, window.parent)` і чекає відповіді на `ui/initialize`. У вкладці верхнього рівня `window.parent` — це сама вкладка, тож хоста, який відповів би, немає: вигляд не отримує ні вхід, ні результат інструмента і не може викликати інструменти сервера.
- Малювати вигляди у звичайній вкладці вміє хост-приклад SDK `examples/basic-host` (README: «can also be used to test MCP Apps during local development»):
  - сторінка хоста працює на порту 8080, sandbox-проксі — на 8081 (окреме походження), а сам вигляд — це внутрішній iframe із `srcdoc`;
  - до серверів хост підключається через Streamable HTTP або SSE (за замовчуванням `http://localhost:3001/mcp`, список задає змінна `SERVERS`); stdio він не вміє;
  - `ui/message` і `ui/update-model-context` хост лише пише в консоль і показує на сторінці, а `ui/open-link` відкриває нову вкладку;
  - скрипт `serve` запускає `bun --watch serve.ts`, але `serve.ts` — звичайний Express, і `node serve.ts` (Node 26, вирізання типів) теж працює.
- Отже, у системному браузері чи у вкладці Simple Browser VS Code вигляд можна побачити лише через такий хост, а хост не пов'язаний із сесією Claude Code: повідомлення вигляду до моделі не доходять, і модель вигляду не бачить.
- Пробний сервер `mcp-app-probe` отримав другий вхід: зі змінною `PROBE_HTTP_PORT` він слухає Streamable HTTP на `/mcp` (без стану, новий сервер на кожен запит, як у прикладах SDK; пакети `@modelcontextprotocol/node` 2.1.2 і `@modelcontextprotocol/express` 2.0.2). Це окремий процес, не той, що його запускає сесія.
- Наживо (журнал `runs/browser-probe.log`):
  - сторінка `http://localhost:8080/index.html?server=mcp-app-probe&tool=show_probe_card&call=true` сама викликає інструмент; хост робить `tools/call`, потім `resources/read` ресурсу `ui://mcp-app-probe/card.html`, вигляд підключається і викликає `probe_ping` з контекстом хоста (`MCP Apps Host` 1.0.0, `platform: web`, `displayMode: inline`);
  - у вкладці Simple Browser VS Code вигляд працює так само: вкладені iframe іншого походження (8080 → 8081 → `srcdoc`) показуються, тема приходить `dark` (у headless Chromium — `light`), а кнопка вигляду доходить до сервера (`probe_ping` з `reason: button`);
  - `basic-host` шле в `initialize` порожні `capabilities` і розширення `io.modelcontextprotocol/ui` не оголошує: вигляд він знаходить за `_meta.ui` інструмента (`getToolUiResourceUri`); тож `getUiCapability` на сервері дає `null`, хоча вигляд малюється;
  - можливості хоста, які бачить вигляд: `openLinks`, `serverTools`, `serverResources`, `updateModelContext` (text), без `message`.
- Дві вади на шляху, обидві не в SDK: копія `basic-host` лежить під `.dev_flow/`, і Express `sendFile` віддавав 404 на `sandbox.html`, бо шлях має теку з крапкою (у копії додано `dotfiles: "allow"`); вигляд проби малював часткове `host-context-changed` замість злитого `getHostContext()` і затирав тему на `?` (виправлено).
- Claude Code приховує від моделі інструменти з `visibility: ["app"]`: у списку відкладених інструментів сесії VS Code є `mcp__mcp-app-probe__show_probe_card`, а `probe_ping` немає.

**Open questions:**
- Сторінка сесії мода `visual` як хост MCP Apps (`AppBridge`, пересилання `ui/message` у сесію, як роблять запити сторінки): розібрано в Entry 7 (Q6).

### Entry 7 — 2026-12-15 — Мод як хост MCP Apps (Q6)

**What was tried / researched:** оголошення API плагінів `$`, які хост 2.1.346 записав у `mods/named-values/.claude-plugin/types/claude-code/index.d.ts` (`$.mcp`, `$.tool.call`, `ToolInfo`, `ToolSpec`, `ToolDescribeInput.mcpServer`, `ToolResultSummary.meta`, таблиці елементів `ui.render`); живий виклик `ListMcpResourcesTool` і `ReadMcpResourceTool` до сервера `mcp-app-probe` з цієї сесії (VS Code, вкладений бінарник 2.1.346); код сервера сторінки мода `visual` (`mods/visual/page/server.py`).

**Findings:**
- Роботи хоста MCP Apps і що з них дає моду API `$`:

  | Робота хоста | Чим її зробить мод | Стан |
  |---|---|---|
  | Дізнатися, що інструмент має вигляд (`_meta.ui.resourceUri` з `tools/list`) | Нічим: `ToolInfo` з `$.tool.list()` має `name`, `description`, `mcp`, `registeredBy` і риси, без `_meta`; `tool.describe` дає `mcpServer` {`type`, `origin`, `connectorId`} | бракує |
  | Прочитати ресурс `ui://` | `$.tool.call({ tool: "ReadMcpResourceTool", server, uri })`; власного `resources/read` у `$` немає | наживо: так, і моду — повний текст у `result` (Entry 8) |
  | Передати вигляду вхід і результат інструмента | Хук `tool.call` бачить виклик `mcp__<server>__<tool>`, його вхід і результат | за типами |
  | Виклики інструментів сервера з вигляду (`tools/call`) | `$.mcp.call(server, tool, args)`: з'єднання й облікові дані сесії, без діалогу; повертає `content`, `isError`, `structuredContent` | наживо: інструменти моделі — так, але в формі результату моделі; app-only — ні (Entry 8) |
  | `ui/message` до моделі | `$.prompt.submit`, як форми `visual` (`[visual] …`), або запит сторінки через DeliveryPort | є в `visual` |
  | `ui/update-model-context` | Прихований контекст наступного prompt або `context` виклику | є в модах |
  | `ui/open-link` | Системна команда відкриття, як кнопка «Open» у `/visual page` | є в `visual` |
  | Показати вигляд | Лише на сторінці в браузері: таблиця елементів `ui.render` для VS Code (Box, Text, Button, Input, Select, Svg, Link, Code, Markdown, Progress, Image) не має HTML чи iframe | сторінка |

- Наживо: `ListMcpResourcesTool` для `mcp-app-probe` відповів «No resources found», хоча сервер реєструє ресурс вигляду; `ReadMcpResourceTool` з точним URI `ui://mcp-app-probe/card.html` віддав JSON `{"contents":[{"uri","mimeType":"text/html;profile=mcp-app","text"}]}` на 223 КБ (моделі — як збережений у файл вивід). Ресурс вигляду можна прочитати, але не можна знайти.
- Отже прогалина одна: URI вигляду інструмента. Шляхи її закрити:
  - власне з'єднання мода з сервером лише для `tools/list`: для stdio це другий процес сервера з тієї ж конфігурації, для HTTP — адреса з конфігурації (у `mcpServer.origin` немає шляху), віддалений сервер із входом — без токена;
  - відповідність «інструмент → `ui://`» у файлі проєкту, яку пише людина чи агент;
  - сервер, що співпрацює, кладе URI в `_meta["claude/plugins"]` результату: мод бачить це як `meta` (`ToolResultSummary`, `tool.call`), але за типами воно «Off by default», і як його ввімкнути, не знайдено. Наживо моду воно не доходить; обхід — читання транскрипту (Entry 8).
- `$.tool.register` не дасть вигляд інструменту мода: у `ToolSpec` є `name`, `description`, `inputSchema`, `isDeferred`, `isReadOnly`, `isConcurrencySafe`, `isDestructive`, `runsCode`, `searchHint`, `whenToUse`, `title`, а поля `_meta` немає. Свій вигляд мод може дати лише справжнім MCP-сервером, як `mcp-app-probe`.
- Сервер сторінки `visual` (`page/server.py`) слухає одне походження `127.0.0.1:<port>` і має маршрути `/` (сторінка XHTML), `/events` (SSE) і `/event` (POST), з токеном на кожен запит. Для хоста MCP Apps йому бракує:
  - другого походження під sandbox-проксі (ще один порт) із CSP з `_meta.ui.csp` ресурсу;
  - вигляду у внутрішньому iframe із `srcdoc`;
  - моста `postMessage`: `AppBridge` з `@modelcontextprotocol/ext-apps/app-bridge` у збірці сторінки або власна мінімальна реалізація JSON-RPC хоста;
  - пересилання запитів вигляду до мода через POST `/event` і відповідей назад через SSE.
- За типами `$.tool.call` там, де стоїть `sec-default`, спершу відповідає моду людини `{ deny }`, поки такий виклик не дозволено. Наживо пробний мод людини на цій машині викликав `ReadMcpResourceTool` без правила дозволу й без відмови (Entry 8).

**Open questions:**
- Три відкриті пункти (повний текст ресурсу для мода, app-only інструмент через `$.mcp.call`, `meta` результату) перевірено пробним модом наживо: Entry 8.

### Entry 8 — 2026-12-15 — Пробний мод-хост наживо (Q6)

**What was tried / researched:** пробний мод `.dev_flow/cache/live-test/mcp-app-probe/host-mod/` (`mcp-host-probe` 0.1.0, з `--plugin-dir`), два прогони stream-json вкладеного бінарника VS Code 2.1.346 на sonnet (драйвер `host-mod/drive.py`, журнали `runs/hostmod-r1.*` і `runs/hostmod-r2.*`). Сервер проби працює по stdio з окремої конфігурації (`--mcp-config --strict-mcp-config`), а його результат `show_probe_card` тепер має `_meta["claude/plugins"]`. Модель один раз викликає `show_probe_card`, і хук `tool.call` мода записує, що бачить. Після ходу мод робить перевірки: `$.tool.list()`; `$.mcp.call` інструментів `probe_ping` і `show_probe_card`; `$.tool.call` інструментів `ListMcpResourcesTool` і `ReadMcpResourceTool`; `$.session.messages()`; у другому прогоні ще й читання файлу транскрипту. Для порівняння — прямий обмін JSON-RPC із сервером без хоста.

**Findings:**
- `ReadMcpResourceTool` через `$.tool.call`: `result` — повний об'єкт `{contents:[{uri, mimeType: "text/html;profile=mcp-app", text}]}` з текстом на 223 762 символи (`<!DOCTYPE html>…`). Скорочений вигляд для моделі є лише в полі `text` (`<persisted-output>`, прев'ю 2 КБ). Отже мод отримує весь HTML вигляду. На цій машині (managed settings із sec-default) виклик пройшов без правила дозволу й без `{ deny }`.
- `$.mcp.call("mcp-app-probe", "probe_ping", …)` відмовив: «no connected MCP tool "probe_ping" on a server named "mcp-app-probe"». Сервер віддає `probe_ping` у `tools/list` з `_meta.ui.visibility: ["app"]`, а хост такі інструменти відкидає: їх немає ні в `$.tool.list()`, ні для `$.mcp.call`. Тож app-only інструменти вигляду мод через з'єднання сесії викликати не може.
- `$.mcp.call("mcp-app-probe", "show_probe_card", …)` спрацював, але повернув лише `content` і `isError`. У `content` — рядок JSON `structuredContent`, як і в моделі. Ні `structuredContent`, ні `_meta`, ні початкового тексту `content` від сервера там немає. Щоправда, інструмент проби не оголошує `outputSchema`, а за типами `structuredContent` приходить лише тоді.
- `$.tool.list()`: записи інструментів мають лише `name`, `description` і `mcp`, без `_meta`. `ListMcpResourcesTool` через `$.tool.call` дав `result: []` і «No resources found» — так само, як моделі.
- Хук `tool.call` на виклику моделі отримує вхід пласкими полями (`tool`, `tool_use_id`, `note`). `next(e)` відповідає `{ ref, result, text }`, де `result` — той самий рядок JSON; `meta` немає.
- `_meta["claude/plugins"]` результату: сервер його надсилає (у прямому обміні ключі результату — `_meta`, `content`, `structuredContent`). Хост зберігає його в транскрипті (рядок `user`, поле `mcpMeta` з `_meta` і `structuredContent`) і віддає клієнту SDK у stream-json (`tool_use_result` з `content`, `_meta`, `structuredContent`). А моду `$.session.messages()` його не дає: `meta` немає ні в `toolUses`, ні в `toolResults`. Перемикача для «Off by default» не знайдено ні в оголошеннях типів, ні в рядках бінарника.
- Обхід: мод сам читає файл транскрипту (`$.session.info().transcriptPath`, `$.fs.read`) і бере з рядка результату `mcpMeta`, тобто `_meta` і `structuredContent` виклику моделі. Другий прогін це підтвердив. Але `$.fs.read` обмежений 4 МіБ, довший транскрипт доведеться читати через `$.process.run`. До того ж це читання внутрішнього формату, а не API.
- Висновок для мода-хоста: без власного з'єднання з сервером не обійтися. Воно потрібне і для `tools/list` (`_meta.ui.resourceUri`), і для app-only інструментів вигляду. Зі з'єднання сесії лишаються читання `ui://` і результат виклику моделі (з транскрипту — повний).

**Open questions:**
- Власне з'єднання зі stdio-сервером — це другий процес сервера з окремим станом. Для сервера зі станом вигляд і модель бачитимуть різне. Як із цим бути — питання концепту.

---

## Alternatives Considered

| # | Approach | Pros | Cons | Verdict |
|---|----------|------|------|---------|
| 1 | Віджет головного екрана з сесії Claude Code | Живий віджет на телефоні, оновлюється без застосунку | API немає; створюється лише в чаті мобільного застосунку; конектор сесій Claude Code не підтримується як джерело | rejected |
| 2 | Вигляд MCP Apps (`ui://`) з інструмента мода в чаті | Інтерактивний HTML у чаті; стан вигляду доходить до моделі через `read_widget_context` | Claude Code (CLI 2.1.347, розширення VS Code 2.1.346) вигляди не малює — так каже документація Claude і матриця підтримки, наживо підтверджено (Entry 5); вкладку Code застосунку desktop наживо не перевірено; `ToolSpec` для `$.tool.register` поля `_meta` не має (Entry 7) | needs more data |
| 5 | Окремий MCP-сервер мода з MCP App (SDK `ext-apps`) | Стандарт (Stable 2026-01-26); один код для Claude Desktop, claude.ai, VS Code GitHub Copilot, ChatGPT та інших хостів; текстовий запасний шлях обов'язковий | У сесії Claude Code вигляд не малюється, лишається лише текст; для claude.ai сервер має бути віддаленим (HTTPS), бо `localhost` недосяжний | out of scope (поверхні в Claude Code немає) |
| 3 | Сторінка-артефакт через MCP `claude-artifacts` | Доступна з цього чату вже зараз; можливості `db`, `mcp`, `sample`, `desktop` | Відкривається на claude.ai або як застосунок для комп'ютера, а не в чаті; це не віджет головного екрана | available (поза чатом) |
| 4 | Власні картки мода `visual` (`ui.render`) | Уже працюють у чаті VS Code і в терміналі | Без довільного HTML і JS (C_VIS) | available (наявне) |
| 6 | Мод як хост MCP Apps: сторінка `visual` із sandbox і мостом, MCP-сервери сесії через `$.mcp.call` і `ReadMcpResourceTool` | Вигляди будь-якого MCP App сесії в браузері чи Simple Browser, пов'язані з сесією: результат виклику моделі, виклики сервера через з'єднання сесії, повідомлення вигляду до моделі | Моду недоступний `_meta.ui.resourceUri`, а app-only інструменти вигляду через `$.mcp.call` не викликаються (Entry 8), тож потрібне власне з'єднання мода з сервером; для stdio-сервера це другий процес з окремим станом; вигляд не в чаті; сторінці потрібні другий порт і міст | feasible (потрібне власне з'єднання з сервером) |

## Conclusion

**Verdict:** Віджети зі статті — функція мобільного застосунку Claude (бета, iOS 26.4+ і Android 12+). У них немає публічного API, і з чату сесії Claude Code вони недоступні: інструмента для них немає, MCP артефактів не має відповідної можливості, а конектор сесій Claude Code вони як джерело не підтримують. Те, що в Claude Code 2.1.347 називається «widget», — інша річ: вигляди MCP Apps, які CLI передає хосту, що вміє їх малювати, і картки `show_widget` хост-застосунку. Чат VS Code (розширення 2.1.346) не малює ні того, ні іншого.

Q3: MCP Apps — стабільне з 2026-01-26 офіційне розширення MCP (SEP-1865, `io.modelcontextprotocol/ui`). Сервер оголошує HTML-ресурс `ui://` і прив'язує його до інструмента через `_meta.ui.resourceUri`. Хост малює ресурс у sandbox-iframe і обмінюється з ним JSON-RPC через `postMessage`: вхід і результат інструмента, виклики інструментів сервера, повідомлення в чат, оновлення контексту моделі, режими показу. SDK — `@modelcontextprotocol/ext-apps` (2.0.4): серверні помічники, клас `App` для вигляду і `AppBridge` для хоста. Малюють вигляди Claude Desktop, claude.ai та інші хости. Claude Code, за документацією Claude, викликає такий інструмент як текстовий і UI не малює; у матриці підтримки його позначки немає. Бінарник CLI вказує, що застосунок Claude desktop дає своїм сесіям Claude Code інструменти виглядів (`list_widget_tools`, `read_widget_context`), але це не перевірено наживо.

Q4: у чаті VS Code тестовий MCP App показав лише JSON. Його бачила й модель. Вкладений бінарник розширення 2.1.346, як і CLI 2.1.347 у stream-json, не оголошує серверу розширення MCP Apps і не читає ресурс `ui://`, тож вигляд не запускається. Модель отримує `structuredContent` JSON-рядком замість тексту `content` (Entry 5).

Q5: відкритий напряму, вигляд MCP App не працює, бо йому потрібен батьківський хост, що відповідає на `ui/initialize`. У системному браузері чи вкладці Simple Browser його можна показати через хост-приклад SDK `basic-host`: той підключається до сервера по HTTP і тримає sandbox-проксі на окремому порту. Наживо підтверджено і в headless Chromium, і у вкладці Simple Browser VS Code: вигляд підключається, отримує результат інструмента і викликає інструменти сервера. Але такий хост не пов'язаний із сесією Claude Code, і сервер для нього — окремий процес із входом HTTP (Entry 6).

Q6: так, мод може бути хостом MCP Apps для MCP-серверів своєї сесії, але показати вигляд зможе лише на сторінці в браузері чи у вкладці Simple Browser, не в чаті. API плагінів дає для цього майже все: виклики інструментів сервера через з'єднання сесії (`$.mcp.call`), читання ресурсу `ui://` вбудованим `ReadMcpResourceTool` через `$.tool.call`, вхід і результат виклику моделі в хуку `tool.call`, повідомлення до моделі тими самими шляхами, що вже має `visual`. Пробний мод наживо (Entry 8) показав, що ресурс `ui://` мод отримує повністю, а `structuredContent` і `_meta` виклику моделі — лише з файлу транскрипту. Бракує двох речей. Мод не бачить `_meta.ui.resourceUri` інструментів. І не може викликати app-only інструменти вигляду, бо хост відкидає їх для всіх, `$.mcp.call` включно. Тож мод-хосту потрібне власне з'єднання з сервером; для stdio-сервера це другий процес з окремим станом. Своєму інструменту з `$.tool.register` мод вигляд не дасть: у `ToolSpec` немає `_meta`.

**Key constraints discovered:**
- Наживо (Entry 5): Claude Code у VS Code і в stream-json не оголошує `io.modelcontextprotocol/ui` в `initialize` і не читає `ui://`. Коли є `structuredContent`, текст `content` до моделі не доходить, тож запасний текст для Claude Code треба дублювати в `structuredContent` або не давати `structuredContent`.
- Віджет головного екрана створюється лише в чаті мобільного застосунку і прив'язаний до артефакта; програмного шляху немає.
- Вигляди MCP Apps малює хост-застосунок; CLI лише передає `_meta.ui`, читає ресурси `ui://` для хоста і віддає моделі стан вигляду.
- Розширення VS Code 2.1.346 не має рендерера MCP Apps.
- API плагінів 2.1.346 не дає моду `_meta` інструментів MCP і не має `resources/read`. Ресурс `ui://` читається лише вбудованим `ReadMcpResourceTool` за точним URI, а `ListMcpResourcesTool` його не показує (Entry 7).
- Наживо на 2.1.346 (Entry 8): `$.mcp.call` не досягає інструментів з `visibility: ["app"]` і повертає результат у формі моделі (`content` з рядком JSON `structuredContent`, без `_meta`); `meta` результату в `$.session.messages()` немає, хоча транскрипт зберігає його як `mcpMeta`.
- Документація Claude: «Claude Code calls the tool as text and doesn't render the UI»; у матриці підтримки розширень у Claude Code немає позначки MCP Apps.
- MCP App у Claude — це віддалений або локальний MCP-сервер конектора; App tools і точки входу працюють лише з віддаленим сервером і не в кожній організації.

**Recommendations for the concept:**
- C_VIS: нового не потрібно; у чаті VS Code лишаються картки `ui.render`.
- Відкласти з тригером «вигляд MCP Apps для мода `visual`»: `ToolSpec` для `$.tool.register` поля `_meta` не має (Entry 7), тож вигляд інструменту мода можна дати лише окремим MCP-сервером; перевірити знову, коли `ToolSpec` отримає `_meta` або розширення VS Code почне малювати MCP Apps. Ознака тригера: Claude Code отримує позначку MCP Apps у матриці https://modelcontextprotocol.io/extensions/client-matrix або документація Claude перестає казати «doesn't render the UI».
- Віджет головного екрана людина може зробити сама в мобільному застосунку; зі сторони модів для цього нічого не потрібно.
- Мод-хост MCP Apps (альтернатива 6) — кандидат у todo. Пробний мод (Entry 8) показав, що без власного з'єднання мода з сервером не обійтися. Наступний крок — концепт для `visual` (C_VIS), якщо розробник захоче таку фічу.

**Artifacts to keep:**
- тестовий MCP App `.dev_flow/cache/live-test/mcp-app-probe/` (git його ігнорує): сервер (stdio або HTTP з `PROBE_HTTP_PORT`), вигляд, копія `basic-host/` (залежності прибрано 2026-12-22: спершу `npm ci` у теці проби й у `basic-host/`; запуск `node serve.ts` після `INPUT=index.html npx vite build` і `INPUT=sandbox.html npx vite build`), журнали прогонів `runs/`. Ним можна перевірити наступну версію хоста або застосунок desktop.
- пробний мод `host-mod/` у тій самій теці: запуск `python3 -I host-mod/drive.py <name> [allowed tool …]`, журнали `runs/hostmod-<name>.*`. Ним можна перевірити `$.mcp.call`, `ReadMcpResourceTool` і `meta` на наступній версії хоста.
- сторінки публічні й доступні повторно; рядки бінарника відтворюються скриптом з Entry 3 на тій самій версії

**Artifacts to discard:**
- скрипти пошуку рядків бінарника в теці сесії `scratchpad` (`ctx.py`, `ctx2.py`) і клон `ext-apps` там само
- запис сервера `mcp-app-probe` у local scope проєкту (`~/.claude.json`) — прибрано 2026-12-22 за згодою розробника (`claude mcp remove mcp-app-probe -s local`); повернути: `claude mcp add mcp-app-probe -s local -e PROBE_LOG=<журнал> -- node <тека проби>/server.ts`
