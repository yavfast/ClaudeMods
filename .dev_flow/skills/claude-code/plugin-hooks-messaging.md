---
skill: ClaudeCodePluginHooksMessaging
domain: claude-code
topics: [session.send, session.receive, SendMessage, ListAgents, peer, cross-session, crossSessionInbound, sessions-registry, rename, rate-limit, prompt.submit, session.append, agent-teams, TeamCreate]
source: implementation
updated: 2026-12-12
kind: procedural
promotion: candidate
freshness:
  written_against: Claude Code 2.1.332
  state: stale
---

# Моди Claude Code: повідомлення між сесіями

Тематичний файл навички [ClaudeCodePluginHooks](plugin-hooks.md): пункти 108–115 її списку пасток, з тими самими номерами (якір `#p<N>`), тож посилання «plugin-hooks N» ведуть сюди через [покажчик](plugin-hooks.md#pitfalls). Свідчення — спайк [`docs/agent_messaging.spike.md`](../../../docs/agent_messaging.spike.md) (Entry 2–5) і журнали проби в `.dev_flow/cache/live-test/agent-messaging/`.

## Applicability Boundary

- **when_to_use:** мод надсилає повідомлення іншій сесії чи агентові (`$.session.send`), приймає їх (`session.receive`), шукає адреси інших сесій або веде власну пошту між проєктами.
- **when_not:** продовження власного субагента (`$.session.send({ to: { agentId } })`) — пункт 102 у [plugin-hooks-api.md](plugin-hooks-api.md#p102); канал MCP-сервера (`origin.kind = 'channel'`), `coordinator`, `projects-relay` і `notify_when_idle` не перевірено.
- **version_or_context_scope:** CLI 2.1.332 у терміналі під screen і в stream-json (`claude -p --input-format stream-json`), типи `plugin-authoring` 2.1.331, 2026-11-26; сесія VS Code 2.1.332 — лише справжній обмін головної сесії з іншою сесією розробника (пункт 109). На інших версіях не перевірено — після оновлення хоста перевірити заново.
- **promotion scope:** `candidate` — пробний плагін `mailprobe` спайка agent_messaging; жоден мод ще не підтвердив.

## Pitfalls

<a id="p108"></a>
108. **Адреси інших сесій мод бере з реєстру хоста `~/.claude/sessions/<pid>.json` або з `$.tool.call` інструмента ListAgents; API переліку сесій немає, а похідне ім'я сесії змінюється з кожним процесом** (2.1.332, спайк agent_messaging Entry 2). Кожна сесія слухає Unix-сокет `/run/user/<uid>/cc-socks/<pid>.sock` і веде рядок реєстру: `pid`, `sessionId`, `cwd`, `name`, `nameSource`, `kind`, `entrypoint`, `status` (idle/busy), `version`, `peerProtocol`, `peerFeatures`, `messagingSocketPath`; рядок зникає, коли сесія виходить. Сесія stream-json — теж пір (`kind: interactive`, `entrypoint: sdk-cli`). `$.agent.list()` дає лише власних агентів сесії. `$.tool.call({ tool: 'ListAgents' })` з плагіна рівня користувача працює (137 мс): `listing` і `sections[].rows { name, ref, type, status }` без `sessionId` і `cwd`, перший рядок — «This session is <name> [<ref>]». Адреса «за проєктом» — відбір рядків реєстру за `cwd`. Похідне ім'я — `<тека в нижньому регістрі>-<2 hex>` (`nameSource: derived`), після `--resume` нове, як і сокет і `ref`; сталі між процесами лише `sessionId` і ім'я з `/rename` (`nameSource: user`, переживає `--resume`, унікальне серед живих сесій: друге `/rename mail-a` дало `mail-a-fluffy-naur`).

<a id="p109"></a>
109. **`$.session.send` доставляє живій сесії іншої теки: у простої — окремий хід, у ході — на найближчому раунді інструментів; `session.receive` бачить увесь конверт у `text`, окремого поля адреси немає** (2.1.332, термінал і stream-json; Entry 2, 4). Адреса — `{ sessionId }`, ім'я з ListAgents або `uds:<socket>`; `{ isDelivered: true }` за 40–280 мс, з таймера мода, без ходу моделі. Одержувач: `session.receive` у мить надсилання з `origin` `{ kind: 'peer', plugin: '<назва>' }` від мода або `{ kind: 'peer' }` від моделі (`peer-send-message` не трапився); `text` = `<cross-session-message from="uds:…" from-name="…" from-mode="prompting|bypass">тіло</cross-session-message>`. У простої далі `prompt.submit` з `origin { kind: 'peer' }` без `turnId` — окремий хід; у ході — `prompt.submit` з `turnId` після результату найближчого інструмента (`queued_command` «…sent a message while you were working»); хід без інструментів — лист після нього, новим ходом. Адресу відповіді мод розбирає з атрибута `from`; відповідь `$.session.send({ to: from })` прямо з хука доходить за 43 мс. `from-plugin` хост дописує в рядок розмови вже після хука; `origin.plugin` — заява відправника. Сесія VS Code 2.1.332 (режим auto) отримала відповідь сесії в режимі `prompting` у поточний хід так само.

<a id="p110"></a>
110. **`$.session.send` — це `$.tool.call` інструмента SendMessage: без SendMessage у `--tools` мод не надсилає, хоча сесія приймає; інші плагіни бачать його як виклик SendMessage** (2.1.332, Entry 2, 4). У сесії, де `--tools` не дає SendMessage, — `{ isDelivered: false, reason: "this session has no SendMessage tool (messaging between sessions and agents is not on here)" }`, але сесія зареєстрована й приймає листи. Уточнює [пункт 102](plugin-hooks-api.md#p102): причина відмови — `--tools`, а не `-p`. Хуки `tool.call` інших плагінів бачать надсилання як SendMessage з `tool_use_id` `toolu_plugin_…`; власні хуки плагіна пропущено як re-entry, крім надсилання, яке почав його ж хук `session.receive`. Для моделі SendMessage відкладений: спершу `ToolSearch select:SendMessage`, інакше модель каже, що інструмента немає.

<a id="p111"></a>
111. **`{ isDelivered: true }` означає лише «в черзі одержувача»: утримання, схвалення, відмову й прострочку хост повідомляє пізніше промптом моделі відправника, навіть коли надсилав мод; відсутньому одержувачеві — відмова одразу, черги немає** (2.1.332, Entry 3).
   - **Сповіщення.** Всупереч типам (`isDelivered: false` для одержувача, що «відмовляє»), відмова `crossSessionInbound: "refuse"` теж дає `isDelivered: true`, а через ~1 с — `prompt.submit` з `origin { kind: 'unclassified' }` і текстом «[Cross-session delivery notice] …»; так само для утримання («held … NOT delivered»), схвалення («approved and released»), «Deny» і прострочки. Кожне сповіщення — хід моделі відправника; `session.receive` на нього не спрацьовує.
   - **`msg_id`.** Кожне сповіщення проби називає одержувача й `msg_id` («(recipient: uds:…; msg_id: <uuid>)»). Окремо хост додає інформаційні рядки розмови (`session.append`, system `informational`: «Cross-session message held by the receiving session …», «… released after approval …») без `msg_id`, з одержувачем `uds:…` або `@name`. Той самий `msg_id` є в результаті інструмента SendMessage (`{ success, message, display, msg_id }`), коли надсилає модель або хук `session.receive` плагіна. Результат `$.session.send` — лише `{ isDelivered }`; успішного результату `$.tool.call` SendMessage із плагіна проба не бачила. Тож мод, що надсилав сам, зіставляє сповіщення з листом за одержувачем і порядком надсилання.
   - **Відсутній одержувач** — `isDelivered: false` одразу: «No agent named '…' is reachable…» (невідоме ім'я чи сесія вийшла), «no live session on this machine has id …» (`sessionId`), «Failed to send to uds:…: ENOENT … stale» (старий сокет). Хост нічого не ставить у чергу: після `--resume` жоден відхилений лист не прийшов; надсилання за тим самим `sessionId` до відновленої сесії доходить.

<a id="p112"></a>
112. **Лист від сесії іншого класу режиму дозволів хост утримує для людини одержувача: у терміналі — діалог, у headless — 5 хв і скидання; auto й manual — один клас** (2.1.332, Entry 2–4). Класи — `prompting` (auto, `--permission-mode default`) і `bypass` (атрибут `from-mode`). Налаштування `crossSessionInbound`: `accept`, `hold`, `refuse`; без значення — паритет. Термінал: діалог «Held message from another session … [verified pid …] (peer claims name: …)» з «Deny» / «Deliver» / «ctrl+x a to always deliver». stream-json: подія stdout `{"type":"system","subtype":"peer_message_hold","state":"held","cause":"mode-mismatch",…}` і рівно через 5 хв `state: "dropped", outcome: "expired"`. Вебв'ю VS Code 2.1.332 на `peer_message_hold` лише вставляє мета-повідомлення з посиланням на налаштування; кнопки схвалення в коді не знайдено (наживо не перевірено). Утримання симетричне: відповідь утримується так само. `bypassPermissions` без діалогу-попередження: шар `--settings '{"skipDangerousModePermissionPrompt":true}'` — не змінює `~/.claude/settings.json`.

<a id="p113"></a>
113. **`session.receive` спрацьовує раніше за утримання хоста: `{ consumed }` забирає лист без ходу, без рядка розмови, без діалогу людини й без сповіщення відправникові** (2.1.332, Entry 2–3). Debug: «session.receive (peer): consumed by a hook (…); not queued». `next({ ...e, text })` міняє те, що прочитає модель. Відмову `crossSessionInbound: "refuse"` хост робить ще до `session.receive`. Мод, що забирає лист собі, забирає й рішення людини одержувача — його мод мусить робити сам.

<a id="p114"></a>
114. **Ліміт частоти — 31 лист до однієї сесії за короткий час; петлю модів з автовідповіддю хост зупиняє лише ним** (2.1.332, Entry 3). Два моди, що відповідають на кожен лист, обмінялися 31 листом у кожен бік за ~3 с; далі `isDelivered: false`, «Too many messages to this session just now: 31 were sent recently…». `hop-chain` (видно в debug) петлю плагінів не зупинив і до хука не доходить; вікно ліміту не міряли.

<a id="p115"></a>
115. **Хук `session.append` плагіна рівня користувача без матчера на рядку піра sec-default пропускає, і хост на кожну доставку кладе про це `task-notification` у розмову одержувача** (2.1.332, Entry 2). Модель коментує цей шум у своїй відповіді. Мод, що приймає листи, не вішає `session.append` без матчера. Окремо: сокет сесії приймає сирий рядок JSON (рецепт `socat` друкує debug при старті, «auth line optional here»); такий лист доходить до `session.receive` як `{ kind: 'peer' }` без конверта й без `from`. Сокет `0600` у теці `0700` — писати може лише той самий користувач.

<a id="p140"></a>
140. **Іменований рядок мода в чаті: `$.session.append` з `{ type: 'system', name: '<plugin>.<name>' }`** (CLI 2.1.334, термінал; VS Code 2.1.334 за кодом бандла; 2026-12-03; task_20261203_125424_strip-page-waiting, `.dev_flow/cache/live-test/strip-probe/` (проби 1–3), `strip-l11/` (живий прогін L11), проба 3 і L11). `name` — літерал `<plugin>.<name>`; рядок зберігається як `system`/`informational` з `pluginRow: { plugin, name, data }`, модель його не бачить. Термінал просить `ui.render` `{ plugin, component: '<name>' }` з `props { text, data? }` і `requestId` `row:<uuid>` і малює дерево мода (кнопки натискаються мишею); у пробі 3 рядок з'явився лише з наступним оновленням транскрипту, у L11 (рядок з `session.start` до першого запиту) — одразу. Відповідь `append` — `{ message, uuid }` або `{ deny }` (відмова плагіна вище): `deny` не кидає, тож його треба перевіряти. Розширення VS Code 2.1.334 `pluginRow` не обробляє (рядок `informational` пропускає) — там адреса йде рядком `$.ui.log` ([пункт 62](plugin-hooks-commands.md#p62)). Рядок, доданий з `session.start` у L11, ліг перед першим запитом, і наступний запит пройшов без `thinking_drop`; випадок посеред потокової відповіді ([пункт 86](plugin-hooks-context.md#p86)) для рядка `system` не перевірено.

<a id="p163"></a>
163. **Повідомлення субагента головній розмові (`SendMessage` до `main`) не проходить `session.receive`** (CLI 2.1.346, проба PL_NVAL фази 1, крок B: плагін `nv-probe` рівня user через `--plugin-dir`, sonnet, 2026-12-12; `.dev_flow/cache/live-test/named-values-probe/stepB/`; stream-json, p6, p6b, p6c). Воно приходить `prompt.submit` з `origin: { kind: 'peer' }`, `isMeta: true`, без `turnId`. Коли воно починає хід, переписаний `text` хост відкидає: «prompt.submit: the chain left another text and no row takes it (a slash command's typed line, or a hidden prompt); it stands as it came» (p6b). Переписаний рядок `session.append` дверей `prompt` з origin `peer` модель і транскрипт читають (p6c), але sec-default оминає частину дверей `session.append` плагіна рівня user ([пункт 154](plugin-hooks-context.md#p154)). Повідомлення, що приходить посеред ходу (`turnId` є), не перевірено; типи 2.1.339 кажуть, що тоді переписування `prompt.submit` діє.

<a id="p167"></a>
167. **У stream-json 2.1.346 команди агентів немає** (CLI 2.1.346, проба PL_NVAL фази 1, крок B: плагін `nv-probe` рівня user через `--plugin-dir`, sonnet, 2026-12-12; `.dev_flow/cache/live-test/named-values-probe/stepB/`; p6). Інструмента `TeamCreate` модель не отримує навіть з `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` і `teammateMode: "in-process"` у налаштуваннях; `Agent` з `name` дає фонового субагента без ознаки тімейта. Доставку тімейта (`session.receive` з повідомленням тімейта) у stream-json не спостерегти; у терміналі вона потребує tmux чи режиму в процесі, а tmux на цій машині немає.

## Structural events

- 2026-11-26 — створено: пункти 108–115 зі спайка `docs/agent_messaging.spike.md` (проба `mailprobe`, CLI 2.1.332), `claude-session-a8d9cb89`; окремий файл, бо `plugin-hooks-api.md` уже має 3376 слів при `full_read_limit` 4000.
- 2026-12-01 — пункти 127, 128 (власний `$.prompt.submit` плагіна і його хук `prompt.submit`) перенесено дослівно в [plugin-hooks-commands.md](plugin-hooks-commands.md) (audit skills 2026-12-01).
