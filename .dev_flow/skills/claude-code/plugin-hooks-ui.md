---
skill: ClaudeCodePluginHooksUi
domain: claude-code
topics: [ui.render, surfaces, vscode, terminal, svg, pane, markdown, mermaid, ui.press, simple-browser, local-server, prompt.submit, prompt.fill]
source: implementation
updated: 2026-11-25
kind: procedural
promotion: candidate
written_against: Claude Code 2.1.331
state: current
---

# Моди Claude Code: поверхні й малювання — VS Code, термінал, панелі, сторінка мода

Тематичний файл навички [ClaudeCodePluginHooks](plugin-hooks.md): пункти 93, 94, 95, 97, 99, 104 її списку пасток, дослівно і з тими самими номерами (якір `#p<N>`), тож посилання «plugin-hooks N» ведуть сюди через [покажчик](plugin-hooks.md#pitfalls). Посилання «пункт N» / «pN» у тексті — на номер у тому самому списку, хоч би в якому тематичному файлі він лежав.

## Applicability Boundary

- **when_to_use:** мод малює щось у розмові, на панелі чи смузі (`ui.render`, `$.ui.open`, `Svg`, `Markdown`), реагує на натискання або показує власну сторінку з локального сервера.
- **when_not:** класичні хуки `settings.json` (команди оболонки) — інший механізм; що робить мод без поверхні (`$.session.surfaces()` порожній) — пункти про `$.ui.log` і `$.ui.notify` у [plugin-hooks-commands.md](plugin-hooks-commands.md).
- **version_or_context_scope:** розширення VS Code 2.1.331 (Code - OSS 1.138.0) і термінал 2.1.330, 2026-11-24/25 (спайк `docs/render_surfaces.spike.md`); на інших версіях не перевірено — після оновлення хоста перевірити заново.

## Pitfalls

<a id="p93"></a>
93. **Розширення VS Code 2.1.331 малює дерева модів, але не всі компоненти** (2.1.331, VS Code, 2026-11-24; мод-проба `render-probe`, `.dev_flow/cache/live-test/render-probe/`, спайк `docs/render_surfaces.spike.md`, Entry 1). `$.session.surfaces()` — `["vscode"]`, і хост запитує в мода `ui.render` з `e.surface = "vscode"` для `AbovePrompt`, `UserMessage`, `ToolUse`, `ToolResult`, `AssistantMessage`, `Spinner`, `Pane` (у списку компонентів вебв'ю є ще `AskUserQuestion`, `ToolGroup`, `CommandOutput`, `AgentRow`, але їхніх запитів проба не бачила; на 2.1.296 поверхні не було: `$.ui.notify` → `no-surface`). Що видно розробникові: панель `$.ui.open` (`{ isPlaced: true }`) з `Svg`, SMIL-анімацією в ньому, `Markdown` з таблицею як таблицею; смугу `AbovePrompt`; картку в `ToolUse` (рамка під рядком інструмента, одразу, без розгортання; `e.props.isExpanded` — `undefined`).

    Блок відповіді (`AssistantMessage`) видно лише тоді, коли дерево мода замінює рядок хоста (свій `Markdown` з `e.props.text` + картка, без `await next(e)`); дерево «рядок хоста + картка» хук повертає, а на екрані його немає. VS Code запитує `AssistantMessage` лише для завершальних відповідей ходу, а не для проміжних текстових блоків перед викликами інструментів. `CommandOutput` для власної slash-команди мода VS Code не запитує взагалі: на місці виводу — текст `{ text }` хука `command.run`. Вебвʼю (`webview/index.js`) малює дерево в рядку, коли в ньому є видимий вміст (функція `Za`: рамка, фон, непорожній текст, `Markdown`, `Code` чи інший елемент); налаштування розширення для цього немає.

    Блок ` ```mermaid ` — код: у бандлі вебв'ю розширень 2.1.330 і 2.1.331 (`webview/index.js`, `extension.js`) рендерера mermaid немає: 0 збігів `mermaid`, `sequenceDiagram`, `classDiagram`, `gantt`, `dagre` (KaTeX — 25); найімовірніше, розробник прийняв за mermaid SVG-схему з тим самим змістом «concept → spec → plan» (перевірка коду 2026-11-24 16:36, фаза concept C_VIS; наживо підтверджено 2026-11-25: блок у звичайній відповіді з вмістом, якого проба не малювала (Kiwi7 → Mango3, Plum9), розробник бачить як код); урок проби: кожному елементу, який людина оцінює на око, давати власний зміст, а «малюється / не малюється» звіряти з кодом поверхні.

<a id="p94"></a>
94. **Термінал малює дерева в рядках розмови, але не `Svg`; панель без запиту — від 144 колонок** (CLI 2.1.330, GNU screen; `render-probe`, Entry 2 спайка `docs/render_surfaces.spike.md`). `$.session.surfaces()` — `["terminal"]`. Видно картки в `ToolUse`, `AssistantMessage` (рядок хоста + картка), `CommandOutput` і смугу `AbovePrompt`. `Markdown` малює таблицю псевдографікою, а блок mermaid — як код з підписом `mermaid`; `Raster` (клітинки `█` з кольорами) видно; `Svg` не малює нічого, без помилки. `$.ui.open` без запиту людини при 80 колонках повертає `{ isPlaced: false, reason: "unasked below 144 columns (80 now): placed when the person opens it, or when the terminal is widened to 144 columns" }`, при 160 — `isPlaced: true` і запит `Pane`. `Image` малюється лише в kitty, Ghostty, iTerm2 3.5+ (за типами хоста; не перевірено).

<a id="p95"></a>
95. **`$.ui.resolve(e)` під час виконання дає всі 14 елементів на будь-якій поверхні** (2.1.330 термінал, 2.1.331 VS Code; `render-probe`). Типи (`interface Elements`) звужують таблицю за поверхнею (немає `Svg` у терміналі, немає `Raster`, `Image`, `Client` у VS Code), а `Object.keys($.ui.resolve(e))` повертає `Box`, `Text`, `Button`, `Input`, `Select`, `Link`, `Code`, `Markdown`, `Progress`, `Client`, `Raster`, `Image`, `Svg`, `Shader` і там, і там. Перевірка «чи є елемент у таблиці» нічого не каже про те, чи поверхня його намалює: гілкуйте за `e.surface`.

<a id="p97"></a>
97. **Панель у VS Code 2.1.331: натискання доходять до мода, але накладання, прихований вміст за наведенням і події в SVG не працюють** (`render-probe`, розділ 15; `docs/render_surfaces.spike.md` Entry 3). `Button`, `Select`, `Input` у `Pane` піднімають `ui.press` з `surface=vscode` і викликають обробник мода. Не працюють: `hover` зі стилями `Box` (`borderColor` — рамка не змінюється), `Box position="absolute"` з `top`/`left` (VS Code ставить його в потік після попереднього вмісту, без накладання), `hover: { display: 'flex' }` для `Box` з `display: 'none'` (картка не з'являється), `Svg isInteractive` (CSS `:hover`, `<title>`, `<a href>`, `onclick` — нічого; як і кажуть типи). `Svg` у `Button` — помилка під час виконання при побудові дерева: `JSX element <Button key="…"> holds strings and Text, not <Svg>`; падає весь рендер компонента. Перемальовування за `$.ui.invalidate('ui.render')` кожні 150 мс VS Code, судячи з лічильників інших запитів, зводить приблизно до одного на 0,8 с (непрямий вимір).

    Документація модів ([reference](https://code.claude.com/docs/en/plugins/mods/reference), розширення станом на 2.1.299) перелічує, що VS Code ігнорує: `Box` — `position`/`top`/`left`/`right`/`bottom`, `alignSelf`, `borderDimColor`, `hover`; `Text` — `size`, `mono`, `tabular`, `hover`; `Button` — `hotkey`, `plain`, `autoFocus`, `action`, `hover`, `variant`, `role` (малює `label`, не дочірні); `Code` — `language`, `path`, `startLine`, `format`, `wrap`; `Input`/`Select` — `autoFocus`, `rows`; `Svg` — `isInteractive`. Там же: `$.prompt.suggest` у VS Code — `isShown: false`; панель у вікні від 800 px — `dock`, вужче — `inline`, 12 рядків.

<a id="p99"></a>
99. **Інтерактивна сторінка з локального сервера мода працює у Simple Browser VS Code; посилання з панелі відкривається в системному браузері** (розширення 2.1.331, Code - OSS 1.138.0; `webview-probe`, `docs/render_surfaces.spike.md` Entry 5). Мод запускає сервер через `$.process.spawn` у фоновому циклі (`void serve($)`), сервер живе, поки триває цикл читання, і вмирає з вивантаженням модуля (гаряче перезавантаження теж). Події сторінки (POST → рядок у stdout) доходять у мод за 2–48 мс, мод відповідає файлом стану, який сервер шле сторінці через SSE. Посилання з `Markdown` панелі розширення Claude Code відкриває через `$BROWSER`, інакше `vscode.env.openExternal`; Simple Browser для `localhost` реєструє відкривач лише з пріоритетом `Option`, тож без налаштування `"workbench.externalUriOpeners": {"localhost:*": "simpleBrowser.open"}` відкривається системний браузер (що з ним посилання відкриє Simple Browser — за кодом, наживо не перевірено: розробник налаштування не ставив). `$.prompt.submit` з циклу процесу: у вільній сесії хід починається одразу (0,2 с), під час ходу запит чекає в черзі, а проміс розв'язується лише після кінця ходу.

<a id="p104"></a>
104. **Натискання в картці виклику й на панелі подає запит агентові й кладе чернетку в поле вводу** (розширення 2.1.331, VS Code; мод-проба `submit-probe`, `.dev_flow/cache/live-test/submit-probe/`, 2026-11-25, фаза spec SP_VIS). Обробник `onPress` кнопки в `ToolUse` (рамка мода під рядком виклику свого інструмента) і в `Pane` викликає `$.prompt.submit({ text })` без очікування в самому обробнику: у вільній сесії хід починається через 55 мс (картка) і 122 мс (панель) після натискання, обіцянка розв'язується тоді ж з `{ text, origin: { kind: 'plugin', name } }`, а модель бачить рядок «The <mod> plugin sent a message: …». `$.prompt.fill({ text, mode: 'append' })` з обох місць розв'язується за 9–15 мс з `{ isFilled: true, text: "", cursor: 0 }` — чернетка з'являється в полі вводу (розробник надіслав її сам; поле `text` результату порожнє, хоча чернетка є). Під час ходу `prompt.submit` чекає на кінець ходу (п. 99). Картка виклику, у якій є лише ця рамка з кнопками, з'явилася на обох викликах проби.

## Structural events

- 2026-11-25 — створено поділом `plugin-hooks-api.md` (4164 слів > `full_read_limit` 4000): пункти 93, 94, 95, 97, 99 перенесено дослівно, номери збережено; уточнено джерело п. 93 (запити `AskUserQuestion` проба не бачила), п. 99 (налаштування відкривача наживо не перевірено) і поділено довгі абзаци п. 93 і 97 (рецензія задач render-probe, visual-concept, session-view).
