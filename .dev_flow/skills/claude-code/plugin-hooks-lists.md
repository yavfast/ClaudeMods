---
skill: ClaudeCodePluginHooksLists
domain: claude-code
topics: [skill.prompt, tool.list, command.list, command.register, tool.describe, isDeferred, engine-state, servers, plugins, session.version, sec-default, skills, Grep, Glob]
source: implementation
updated: 2026-12-19
kind: procedural
promotion: candidate
freshness:
  written_against: Claude Code 2.1.337
  state: stale
---

# Моди Claude Code: переліки хоста й текст навичок

Тематичний файл навички [ClaudeCodePluginHooks](plugin-hooks.md): пункти її списку пасток на цю тему, з тими самими номерами (якір `#p<N>`). Який пункт у якому файлі, каже лише [покажчик](plugin-hooks.md#pitfalls): туди ведуть посилання «plugin-hooks N» / «навичка, пункт N». Посилання «пункт N» / «pN» у тексті — на номер у тому самому списку, хоч би в якому тематичному файлі він лежав.

## Applicability Boundary

- **when_to_use:** мод читає, які інструменти, навички, команди, MCP-сервери й плагіни має сесія, або переписує текст власної навички (`skill.prompt`).
- **when_not:** класичні хуки `settings.json` (команди оболонки) — інший механізм.
- **version_or_context_scope:** CLI 2.1.337, термінал під screen і stream-json, 2026-12-06 (проба фази 1 PL_ENV, драйвери `.dev_flow/cache/live-test/env-probe/`, git-ignored); акаунт із `cc-plugin-sec-default` зовні, мод `context-editor` — керований плагін рівня `prepend`.

## Pitfalls

<a id="p143"></a>
143. **`skill.prompt` доходить до плагіна рівня `prepend`, а плагіна рівня `user` `cc-plugin-sec-default` пропускає** (CLI 2.1.337, протокол `env-probe/out/s1.*`, `s2.*`, `t1.*`). Пробний плагін з `--plugin-dir` (рівень `user`) не отримав жодної події `skill.prompt`, навіть для своєї навички; у журналі налагодження — «env-probe: skill.prompt bypassed by cc-plugin-sec-default (tier user); beneath runs», а модель отримала рядок про оминутий хук (пункт 80). Тимчасовий хук у керованому моді `context-editor` (рівень `prepend`) отримав подію в усіх трьох шляхах: Skill tool, `/context-editor:context-stages`, набране людиною, і Skill tool субагента. Поля: `skill` = `<plugin>:<name>` (`context-editor:context-stages`), `pluginName` = `context-editor` (без `@маркетплейсу`), `source` = `plugin`, `path` — абсолютний шлях до SKILL.md. Матчер `{ skill: 'context-editor:context-stages' }` спрацював, `{ skill: 'context-stages' }` — ні. Текст, який хук отримує від `next(e)`, починається рядком `Base directory for this skill: <тека навички>`, а за ним іде тіло файла. Відповідь `{ text }` замінює все, і модель читає переписаний текст у всіх трьох шляхах, у терміналі й у stream-json. Хуки одного плагіна вкладаються в порядку реєстрації (пункт 130): хук з матчером, зареєстрований пізніше, відповів раніше за хук без матчера.

<a id="p144"></a>
144. **`$.tool.list()` повертає й відкладені інструменти, й інструменти самого плагіна; інструмент `$.tool.register` має `mcp: true`; `$.command.list()` несе навички як команди** (CLI 2.1.337, `env-probe/out/s1.hooks.jsonl`). ToolInfo має лише `name`, `description`, `mcp`, `registeredBy`; позначки відкладеного немає (вона є лише в `tool.describe`, пункт 145). У переліку є відкладені інструменти (CronCreate, WebFetch, MCP-інструменти конекторів claude.ai) і `mcp__env-probe__probe_echo`, зареєстрований самим пробним плагіном. Примітка типів, що інструмент, доданий плагіном, не повертається йому, стосується хуків `tool.list`, а не `$.tool.register`. Інструмент плагіна з `$.tool.register` має `mcp: true` і `registeredBy` = `{ plugin: '<name>@<marketplace>' | '<name>@inline', tier }` (`context-editor@claudemods`/`prepend`, `visual@claudemods`/`user`, `env-probe@inline`/`user`). Інструмент MCP-сервера, оголошеного плагіном, `registeredBy` не має, а його назва — `mcp__plugin_<plugin>_<server>__<tool>` (context7). На `session.start` перелік неповний: 32 інструменти з 102, бо сервери ще `pending`; повним він стає до кінця першого ходу. `$.command.list()` (92 записи на `session.start`, 94 у кінці ходу): поля `name`, `description`, `source`, `plugin?`; навичка плагіна — `<plugin>:<name>` з `source: plugin` і `plugin`; навичка користувача (`~/.claude/skills`) — `source: user`; вбудованих — 52; промпт MCP-сервера — `source: mcp`, назва `<server>:<prompt> (MCP)`.

<a id="p145"></a>
145. **`tool.describe` приходить раз на інструмент за процес, коли хост уперше описує його моделі; engine state `servers`/`plugins` читається вже на `session.start`** (CLI 2.1.337, `env-probe/out/s1.hooks.jsonl`). За чотири ходи прийшло 95 подій на 95 інструментів, без повторів. Після першого ходу подій було 39: інструменти серверів, що під'єднались під час першого ходу, описано лише на запиті другого ходу. Субагент нових подій не дав. Подія несе `isDeferred: true` для відкладеного інструмента (78 з 95) і `provider` = `{ plugin: 'mcp:<назва сервера>', tier }` для MCP-інструмента (`mcp:claude.ai Claude Data`). `mcpServer` описує з'єднання (`{ type: 'claudeai-proxy', origin, connectorId }`), але назви сервера не містить. Хук рівня `user` не отримав подій для семи інструментів керованого `context-editor` (рівень `prepend`). `$.state.get({ plugin: 'engine', key: 'servers' })` на `session.start` дає `version: 1`, стан `pending`, а в кінці першого ходу — `version: 2`, `connected`; `scope` буває `plugin` і `claudeai` (конектори claude.ai, здебільшого `disabled`). `plugins`: `scope` `session` для `--plugin-dir`, `managed`, `user`, `builtin` (`cc-plugin-*`). `$.session.version()` → `{ version, base, builtAt }`.

<a id="p146"></a>
146. **`$.command.register` з іменем власної навички плагіна хост відхиляє винятком, і без `try` той обриває весь хук `session.start`** (CLI 2.1.337, stream-json, живий прогін фази 6 PL_ENV, `.dev_flow/cache/live-test/env-live/out/s1.debug.txt`). Мод `context-editor` має навичку `environment`; `$.command.register({ name: 'environment', … })` дав `[ERROR] context-editor: session.start hook skipped: threw context-editor: $.command.register: "/environment" refused: it is the plugin's /context-editor:environment`. Решта хука (усе після виклику) не виконалась, а хост продовжив подію без нього. Інше ім'я (`refresh-environment`) хост приймає: «$.command.register (context-editor): /refresh-environment listed». Тож реєстрацію команди — у власний `try`, а ім'я — не ім'я навички плагіна. Відповідь обробника команди `{ text }` у stream-json приходить подією `result` (і `assistant`) з префіксом `<плагін>: `, у терміналі — рядком `⎿ <плагін>: <text>`; рядок `$.ui.log` у терміналі — `∷ <плагін>: <text>` (2.1.337; раніше `●`, [пункт 62](plugin-hooks-commands.md#p62)): власний префікс мода в тексті дає його двічі.

<a id="p147"></a>
147. **Переліки сесії залежать від поверхні: термінал і stream-json одного хоста дають різні інструменти, команди, сервери й плагіни** (CLI 2.1.337, той самий проєкт і машина; `env-live/out/s*` і `t*`). Stream-json (`-p`): 101 інструмент, 95 навичок і команд (52 вбудовані), 5 MCP-серверів (не `disabled`), 11 плагінів. Термінал: 149 інструментів, 154 навички й команди (108 вбудованих), 8 MCP-серверів — додатково `ide`, `claude-artifacts` і `plugin:figma:figma` (`needs-auth`), 17 плагінів — додатково вбудовані плагіни термінала `cc-plugin-tips`, `cc-plugin-diff`, `cc-plugin-promos`, `cc-plugin-title-mark`, `cc-plugin-terminal-progress`, `cc-plugin-example-prompts`. Розширення VS Code має власний вбудований хост, версія якого буває іншою за версію CLI (на цій машині — 2.1.336 і 2.1.337 поруч у `~/.vscode-oss/extensions/`), тож мод, що зберігає переліки на проєкт, не може вважати їх спільними для всіх сесій проєкту.

<a id="p201"></a>
201. **Головні сесії хостів 2.1.337–2.1.352 на цій машині не мають інструментів `Grep` і `Glob`: пошук іде через Bash** (переліки інструментів середовища context-editor, `~/.claude/context-editor/.environment/projects/*.json`: головна сесія цього проєкту на 2.1.352, живі сесії `live7` на 2.1.346; субагент-рецензент фази 7 PL_NEXT, 2026-12-19, теж без них). Зондові сесії з обмеженим набором інструментів (2.1.340, 2.1.346: `Bash`, `Edit`, `Glob`, `Grep`, `Read`, `ToolSearch`, `Write`) їх мали. Наслідок для мода: текст для агента, приклад навички чи скрипт, що кличе `Grep` або `Glob` на ім'я, у звичайній сесії не знаходить інструмента (`next-steps`: зупинка NO_TOOL) — шукайте через Bash (`grep`, `rg`) або перевіряйте ім'я за `$.tool.list()`.

## Structural events

- 2026-12-06 — створено для пунктів 143–145 (проба фази 1 PL_ENV): у `plugin-hooks-api.md` (3638 слів) вони вивели б файл за `full_read_limit` 4000.
