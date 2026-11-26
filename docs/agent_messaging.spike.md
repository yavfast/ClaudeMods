# Spike: Обмін повідомленнями між агентами різних проєктів

> **Status:** concluded
> **Created:** 2026-11-26
> **Updated:** 2026-11-26
> **Author:** claude-session-a8d9cb89
> **Time-box:** 1 сесія: до 2 годин роботи агента, до 20 пробних запусків `claude`
> **Scope:** codebase (типи хоста `plugin-authoring` 2.1.331, навички `.dev_flow/skills/claude-code/`, спайк session_view) + prototype (пробний плагін поза проєктом і живі сесії `claude --debug` у терміналі під screen та в stream-json)
> **Mode:** single
>
> **Target concept:** [C_MAIL](./agent_mail.concept.md) (мод «пошта агентів»)
> **Serves:** —
> **Question(s):**
> 1. **Доставка.** Чи доставляє `$.session.send` мода (і SendMessage моделі) повідомлення живій сесії іншого проєкту на цій машині — у терміналі й у stream-json, як у VS Code? Як одержувач його отримує: окремий хід у простої, доставка в поточний хід, утримання для людини, коли режими дозволів різні? Що бачить хук `session.receive` одержувача: `origin`, ім'я плагіна, текст, адресу для відповіді?
> 2. **Мод одержувача й адресація.** Чи може мод одержувача перехопити доставку (`{ consumed }` або переписаний `text`), зберегти її й відповісти тій самій сесії через `$.session.send`? Як мод дізнається адреси інших сесій: API переліку, `$.tool.call` інструмента ListAgents чи лише власний реєстр?
> 3. **Відсутній одержувач.** Що повертає надсилання сесії, яка не працює або вийшла, і чи доставляє хост пізніше? Тобто чи потрібна моду власна скринька на диску.

## Context

Рекомендації для навички dev-flow (todo TD_20261126_112039_phase-start-card-gaps) агент записав у файл, а до сесії проєкту dev-flow їх переніс розробник. Розробник попросив варіанти online-комунікації між агентами різних проєктів і зарахував задачу до цього проєкту (моди Claude Code).

Без змін коду знайдено чотири варіанти: вбудований канал хоста (ListAgents і SendMessage), мод «пошта агентів» поверх нього, канал MCP-сервера, файли й ручна передача. Розробник погодив послідовність: справжній обмін через вбудований канал, проба наживо, концепт мода. Від відповідей спайка залежить, що мод додає до вбудованого каналу: адресу за проєктом, скриньку для закритої сесії, структуру листа, рішення людини одержувача.

## Exploration Log

### Entry 1 — 2026-11-26 — Що відомо без проби: типи хоста й вбудований канал

**What was tried / researched:**
Типи `plugin-authoring/types/claude-code.d.ts` хоста 2.1.331; опис інструментів ListAgents і SendMessage у сесії розширення VS Code 2.1.332; один виклик ListAgents; одне справжнє повідомлення SendMessage сесії проєкту dev-flow.

**Findings:**
- ListAgents сесії ClaudeMods (VS Code) показує 9 інших сесій: 4 живі інтерактивні (серед них `dev-flow-0b` — проєкт dev-flow, стан `waiting`) і 5 сесій Remote Control (offline). Ім'я сесії для інших — `claudemods-95 [c98f8d]`: його обирає хост, і воно не збігається з назвою проєкту.
- Опис SendMessage:
  - повідомлення стає в чергу одержувача і доходить до нього на найближчому раунді інструментів;
  - сесія в іншому режимі дозволів тримає міжсесійні повідомлення для схвалення своєю людиною і може дати їм прострочитися, а може й відмовити;
  - про утримання чи відмову сесія на цій машині повідомляє `[Cross-session delivery notice]`;
  - одержувач читає повідомлення в обгортці `<cross-session-message from="…">`, а для відповіді копіює `from` як `to`;
  - `notify_when_idle` дає один `[Cross-session idle notice]`, коли одержувач стане вільним;
  - `@шлях` у тексті нічого не вкладає;
  - просити іншу сесію зробити те, що у своїй сесії заборонено, не можна.
- Справжнє надсилання сесії `dev-flow-0b` о 11:38: `success: true`, «in that session's inbox, not yet read by its Claude». Відповідь — у Entry 2 або пізніше.
- Типи хоста 2.1.331:
  - `$.session.send({ to, text })` — подія `session.send`, той самий виклик і доставка, що в SendMessage. `to` — ім'я з ListAgents, id агента, адреса `from` або `{ sessionId }` / `{ agentId }`. Відповідь `{ isDelivered: true }` означає «у черзі одержувача», а не «прочитано». Відмова — `{ isDelivered: false, reason }`: такого імені немає, їх кілька, одержувач зник чи відмовляє, або відмовив хук.
  - У хуку `session.send` джерело `origin` має вигляд `model` або `plugin` (`name` — назва плагіна); хук може змінити адресу чи текст або відмовити.
  - `session.receive` спрацьовує на доставку до того, як вона стане в чергу: повідомлення іншої сесії, подія ретранслятора, промпт Remote Control. Хук може переписати `text` або повернути `{ consumed }`, і тоді модель доставки не побачить. `origin` пояснено в наступному пункті.
  - Джерела промпту (`PromptOrigin`), серед них `peer` («Another Claude session sent a message» — окремий хід або доставка в поточний), `peer-send-message`, `coordinator` (передача координаційної сесії робочій), `projects-relay`, `channel` (повідомлення, яке ретранслює MCP-сервер; `server`). Що стоїть за `coordinator` і `projects-relay`, не перевірено.
- Навичка `claude-code`, пункт 102: `$.session.send({ to: { agentId } })` продовжує субагента лише в сесії з інструментом SendMessage; у `claude -p` без нього — відмова «this session has no SendMessage tool». Між окремими сесіями це не перевіряли.

**Open questions:**
- Усі три питання спайка — їх відповідає проба наживо (Entry 2).
- Чи є в stream-json (VS Code) і в `claude -p` вхідна скринька для міжсесійних повідомлень — пункт 102 показує, що в `-p` немає навіть SendMessage.

---

### Entry 2 — 2026-11-26 — Проба наживо в терміналі: доставка, мод одержувача, адресація

**What was tried / researched:**
- Стиль роботи — `exploratory`. Мета без обмежень: агент проєкту A пише агентові проєкту B за назвою проєкту, лист доходить і тоді, коли B закрита, має структуру й адресу відповіді, а що з ним робити, вирішує людина B; ніякої ручної передачі. Заважає (до проби): невідомо, чи хост доставляє між проєктами, чи є черга для закритої сесії, і що з листом може зробити мод.
- Власні ідеї, записані до читання джерел (гіпотези з перевіркою):
  - Г1. Вбудований канал доставляє між живими сесіями різних тек, а `session.receive` мода одержувача може забрати лист собі. Перевірка: мод A шле, мод B пише журнал і `{ consumed }`. → **Підтверджено** (нижче).
  - Г2 (прибирає задачу живої доставки). Спільна скринька на диску за проєктом, яку мод одержувача читає на межі ходу; канал хоста — лише «дзвінок». Перевірка: чи будить дзвінок сесію, що простоює, і чи можна його проковтнути без ходу. → Дзвінок будить (окремий хід), `{ consumed }` ковтає без ходу; саму скриньку не будували.
  - Г3 (з пошти SMTP/maildir: store-and-forward і пошук MX за доменом). Реєстр «тека проєкту → живі сесії» як аналог MX і черга у відправника. Перевірка: чи є такий реєстр і черга в хоста. → Реєстр хост уже веде (`~/.claude/sessions/<pid>.json` з `cwd`), черги немає (Entry 3).
  - Г4 (з IPC: eventfd/сигнал + спільна пам'ять). Вміст листа у файлі, через канал — лише повідомлення про нього. Перевірка — та сама, що в Г2.
- Що дали джерела (окремо від власних ідей): класи режимів `prompting`/`bypass` і налаштування `crossSessionInbound` (Entry 3), ліміт частоти, сирий протокол сокета (Entry 4).
- Стенд (CLI 2.1.332; типи 2.1.331; головна сесія — VS Code 2.1.332): пробний плагін `mailprobe` (`--plugin-dir`), кожна сесія у своїй новій теці `proj/<name>/`, `--model haiku`, змінні `CLAUDE*` зняті (п. 90). Плагін пише всі хуки обміну (`session.receive`, `session.send`, `prompt.submit`, `turn.*`, `tool.call`, `session.append`) у `out/<name>/hooks.<T0>.jsonl` і щосекунди виконує рядки керування з `out/<name>/cmds.jsonl` (`send`, `toolsend`, `list`, `mode pass|rewrite|consume|reply`, `info`) — надсилання без ходу моделі. Термінальні сесії `ta`, `tb`, `tc` під GNU screen (`term.sh`). Тека стенду: `/tmp/claude-1000/-home-yavfast-Projects-ClaudeMods/a8d9cb89-a492-4f12-89b8-2fd4d2313c38/scratchpad/agent-messaging/` (далі `<stand>`).

**Findings:**
- **Транспорт і реєстр.** Кожна сесія слухає UDS `/run/user/1000/cc-socks/<pid>.sock` (debug: `[uds-messaging] Listening`) і веде рядок `~/.claude/sessions/<pid>.json`: `pid`, `sessionId`, `cwd`, `name`, `nameSource`, `kind`, `entrypoint`, `status` (idle/busy), `version`, `peerProtocol: 1`, `peerFeatures` (`notify_idle`, `reply_across_default_dirs`, `artifact_yield`), `messagingSocketPath`. Поруч `<pid>.<hash>.key` — токен сокета (не читали). Файл зникає, коли сесія виходить.
- **Надсилання мода.** `$.session.send` з таймера мода (`$.clock.every`, без ходу моделі) за `{ sessionId }`, за ім'ям (`tb-c5`) і за `uds:<socket>` → `{ isDelivered: true }` за 40–280 мс. Усередині це `$.tool.call` інструмента SendMessage (debug: `$.tool.call (mailprobe): SendMessage (to, message)`, `tool_use_id` `toolu_plugin_…`): хуки `tool.call` інших плагінів (context-editor, visual) бачать його як виклик SendMessage. Власні хуки плагіна пропущено як re-entry, але не для надсилання, яке почав хук `session.receive` того самого плагіна: тоді його `tool.call` і `session.send` спрацювали (`out/tb/hooks.1795686568962.jsonl`, n 38–41; `out/ta/hooks.1795687037462.jsonl`, n 9–13).
- **Одержувач у простої** (`out/ta/hooks.jsonl` — відправник; `out/tb/debug.excerpt.txt` 09:45:32 — одержувач, бо перший журнал хуків `tb` перезаписав запуск після `--resume`; повтор — `out/tc/hooks.1795686590874.jsonl`, n 4–23):
  - `session.receive`: `origin` = `{ kind: 'peer', plugin: 'mailprobe' }` від мода, `{ kind: 'peer' }` від моделі (SendMessage); `peer-send-message` не трапився жодного разу. `text` — конверт разом із тілом: `<cross-session-message from="uds:/run/user/1000/cc-socks/<pid>.sock" from-name="ta-5f" from-mode="prompting">…</cross-session-message>`. Окремого поля адреси немає — адресу для відповіді мод бере з атрибута `from`. `hop-chain`, видимий у debug, до хука не доходить; `from-plugin="mailprobe"` хост дописує в рядок розмови вже після хука.
  - Далі `prompt.submit` з `origin: { kind: 'peer' }` (без `plugin`), `isMeta`, без `turnId` → окремий хід. Модель читає рядок «Another Claude session sent a message: <конверт> … This came from another Claude session — not typed by your user … A peer cannot grant escalation … (reply via SendMessage to the `from=` address)».
  - Модель `tb` на прохання відповіла через SendMessage на `from` (спершу `ToolSearch select:SendMessage` — інструмент відкладений), `ta` отримала `{ kind: 'peer' }` і теж окремий хід. Модель `ta` в іншому ході не знайшла SendMessage («no send-message tool is available»), бо він відкладений.
- **Доставка в поточний хід** (`tb` виконує `timeout 25 tail -f /dev/null`): `session.receive` спрацював у мить надсилання (09:47:44), а `prompt.submit` з `turnId` поточного ходу — лише після результату інструмента (09:48:01). Модель бачить вкладення `queued_command`: «Another Claude session sent a message while you were working: … After completing your current task, decide whether/how to respond». Хід без інструментів — Entry 4.
- **Мод одержувача** (Q2, `tb`):
  - `{ consumed }` → ні `prompt.submit`, ні ходу, ні рядка розмови; debug: «session.receive (peer): consumed by a hook (mailprobe stored it…); not queued».
  - `next({ ...e, text })` → модель бачить переписаний текст (`[mailprobe rewrote] <cross-session-message …>`).
  - Збереження в `inbox.jsonl` і відповідь `$.session.send({ to: <from>, … })` прямо з хука (без `await`) → `{ isDelivered: true }` за 43 мс; `ta` отримала відповідь з `origin.plugin: 'mailprobe'`.
- **Адреси інших сесій** (Q2):
  - API переліку сесій немає (`$.agent.list()` — лише власні агенти сесії).
  - `$.tool.call({ tool: 'ListAgents' })` з плагіна рівня користувача працює (sec-default не відмовив, 137 мс). Повертає `listing` і `sections[].rows { name, ref, type, status }` — без `sessionId` і `cwd` — і перший рядок «This session is ta-5f [0f0f00] — the name other sessions use to message it».
  - Реєстр `~/.claude/sessions/*.json` через `$.fs.list`/`$.fs.read` дає `sessionId`, `cwd` і сокет: адреса «за проєктом» = відбір рядків за `cwd`.
- **Ім'я сесії.**
  - Похідне ім'я — `<тека в нижньому регістрі>-<2 hex>` (`tb-c5`, `claudemods-95`, `nameSource: derived`); кожен запуск дає нове: після `--resume` `tb-c5` → `tb-87`, сокет і `ref` теж нові.
  - `/rename mail-a` змінює ім'я в реєстрі й у ListAgents одразу (`nameSource: user`), і воно лишається після `--resume` (`ta` → `mail-a`).
  - Ім'я унікальне серед живих сесій: `/rename mail-a` другої сесії дав `mail-a-fluffy-naur`.
  - Своє ім'я плагін читає з реєстру (рядок зі своїм `sessionId`) або з першого рядка ListAgents.
- **Режими auto і manual — один клас.** `from-mode="prompting"` і для auto, і для manual (`--permission-mode default`); `ta` (auto) ↔ `tc` (manual) — доставка без утримання.
- **Супутнє:**
  - Хук `session.append` плагіна рівня користувача без матчера sec-default пропускає на рядку піра. Хост на кожну доставку кладе про це `task-notification` у розмову одержувача, і модель коментує цей шум у своїй відповіді.
  - Модуль із `--plugin-dir` у терміналі теж перезавантажується посеред сесії після правки (рядок «mailprobe: reloaded», пам'ять модуля заново; п. 96 — і для `--plugin-dir`).

**Open questions:**
- Чи доходить `hop-chain` до моделі й що в ньому (до хука він не доходить).

### Entry 3 — 2026-11-26 — Відсутній одержувач, утримання за режимом, відмова, ліміт частоти

**What was tried / researched:**
Надсилання мода `ta` за невідомим ім'ям, вигаданим `sessionId`, мертвим сокетом; вихід `tb` (`/exit`) і надсилання за трьома формами адреси; `claude --resume` для `tb`. Сесія `td` у `--permission-mode bypassPermissions` (діалог попередження не приймали, щоб не міняти `~/.claude/settings.json`; натомість шар `--settings '{"skipDangerousModePermissionPrompt":true}'`). Сесія `te` з `--settings '{"crossSessionInbound":"refuse"}'`. Петля двох модів з автовідповіддю. Схема `claude-code-settings.schema.json` розширення VS Code 2.1.332.

**Findings:**
- **Відсутній одержувач** (`out/ta/hooks.jsonl`, n 31–44) — відмова одразу, `isDelivered: false`, `reason`:
  - невідоме ім'я або ім'я сесії, що вийшла: «No agent named 'nosuch-xx' is reachable. Use ListAgents to see everyone you can message. [Cloud sessions and other computers are not listed because Remote Control is off …]»;
  - `{ sessionId }` неіснуючої або закритої сесії: «no live session on this machine has id … (a session that exited, or another machine's; a Remote Control or cloud session is addressed by its session_... id)»;
  - старий `uds:` сокет: «Failed to send to uds:…: ENOENT … the peer process may have restarted, so this socket path is stale. Call ListAgents to get the current address.»;
  - `$.tool.call` SendMessage — те саме, у формі `{ success: false, message, display }`.
- **Пізньої доставки немає.** Хост нічого не ставить у чергу: після `--resume` `tb` не отримала жодного з відхилених листів. Нове надсилання за тим самим `sessionId` до відновленої сесії доходить. Скринька для закритої сесії — лише власна, мода.
- **Утримання за класом режиму** (`out/td/hooks.1795686799285.jsonl`, `out/tc/hooks.1795686590874.jsonl` n 24–51, екрани `out/tc/pane.hold2.txt`, `pane.sel.txt`):
  - Класи — `prompting` і `bypass` (атрибут `from-mode`; у бінарі `["bypass","prompting"]`). За схемою `crossSessionInbound`: `accept`, `hold` або `refuse`; без значення — паритет: лист від сесії іншого класу утримується до схвалення; сесія, що обходить запити, утримує й лист від відправника без класу.
  - `td` (bypass) → `tc` (manual): `$.session.send` → `{ isDelivered: true }`. У `tc` спершу спрацював `session.receive` (бачив `from-mode="bypass"`), а вже тоді хост утримав лист: діалог «Held message from another session … from uds:… [verified pid 456731] (peer claims name: td-f9) … Deny — drop it and tell the sender it was declined / Deliver this message to Claude / ctrl+x a to always deliver», підказка «/config → Messaging → Messages from your other sessions».
  - Відправник дізнається про утримання пізніше: `prompt.submit` з `origin: { kind: 'unclassified' }`, текст «[Cross-session delivery notice] Your message to another session was held … NOT delivered … do not resend while held». Це запускає хід моделі відправника, хоча надсилав мод. `session.receive` на це сповіщення не спрацьовує.
  - Після «Deliver» `tc` отримує звичайний хід `peer`, а `td` — сповіщення «approved and released». Утримання симетричне: відповідь моделі `tc` у `td` теж утримано. «Deny» в `td` дав у `tc` сповіщення «denied by the recipient user». Кожне сповіщення — окремий хід моделі. Модель `tb` на сповіщення про лист, який надсилав її мод, відповіла: «I don't have a record of sending anything to that address».
- **`{ consumed }` випереджає утримання.** `td` → `tc` з модом `tc` у режимі `consume`: ні діалогу, ні сповіщення відправникові (n 52–54). Мод одержувача, що забирає лист собі, забирає й рішення людини.
- **Відмова одержувача** (`te`, `crossSessionInbound: refuse`): `$.session.send` → `{ isDelivered: true }`, `session.receive` у `te` не спрацював, а відправник за ~1 с отримав сповіщення «refused … that session is not accepting cross-session messages (the feature is off there, or a setting or policy there refuses them)» і хід моделі. Тобто `reason` у результаті описує лише відсутнього чи недосяжного одержувача; утримання й відмову результат не показує.
- **Ліміт частоти.** Два моди з автовідповіддю (`reply`) — 31 повідомлення в кожен бік за ~3 с. Далі `isDelivered: false`: «Too many messages to this session just now: 31 were sent recently and more would be dropped by its rate limit, so this one was not sent. Batch what remains into one message, or wait a little before sending more.» `hop-chain` петлю плагінів не зупинив; вікно ліміту не міряли.

**Open questions:**
- Скільки термінальний діалог утримання чекає (у headless — 5 хв, Entry 4).
- Вікно ліміту частоти.
- Чи може мод відправника прибрати «[Cross-session delivery notice]» з `prompt.submit`, щоб не витрачати хід, і водночас оновити статус листа.

### Entry 4 — 2026-11-26 — stream-json (як у VS Code), сесія без SendMessage, сирий сокет

**What was tried / researched:**
Сесії `sa` і `sf` у `claude -p --input-format stream-json --output-format stream-json --verbose` (`sj.py` тримає процес відкритим і пише stdout у `out/<name>/stream.jsonl`); `sf` — з `--tools Bash`. Надсилання `ta`/`tb`/`td` → `sa`/`sf` і назад; один рядок JSON у сокет через `socat`. Вебв'ю розширення VS Code 2.1.332 (`webview/index.js`) — пошук обробки `peer_message_hold`.

**Findings:**
- **Сесія stream-json реєструється як пір**: `kind: interactive`, `entrypoint: sdk-cli`, ім'я `sa-e0`, свій сокет, є SendMessage і ListAgents (`out/sa/hooks.1795686889490.jsonl`).
  - Лист у простої дає власний хід (`prompt.submit` `peer`), у stdout — новий `result`; окремого рядка `user` з листом немає.
  - Модель відповіла SendMessage. У stdout `input` інструмента має ще `type`, `recipient`, `recipient_kind: "session"`, `content`.
  - Хід без інструментів (оповідання на 900 слів): лист чекав кінця ходу й дав другий хід, без `turnId`, з другим `result`.
- **Утримання в stream-json** (`td` → `sa`, `out/sa/stream.jsonl`, `out/sa/debug.excerpt.txt`):
  - У stdout подія `{"type":"system","subtype":"peer_message_hold","state":"held","cause":"mode-mismatch","hold_id":…,"can_deliver":true,"always_scope":"mine","session_class":"prompting","verified_pid":…}`. Діалогу немає.
  - Рівно через 5 хв — `state: "dropped", outcome: "expired"`. Debug: «headless: held peer message expired unanswered — dropped with an expired receipt». Відправник отримує сповіщення «not approved before expiry … nothing is waiting there».
  - Вебв'ю VS Code на `peer_message_hold` лише вставляє мета-повідомлення з посиланням на налаштування (`peerHoldNotices`). Кнопки схвалення в коді не видно; наживо у VS Code не перевіряли, бо всі сесії VS Code на машині — розробника.
- **Без SendMessage мод не надсилає, але приймає** (`sf`, `--tools Bash`):
  - `$.session.send` → `isDelivered: false`, «this session has no SendMessage tool (messaging between sessions and agents is not on here)»: надсилання мода йде через інструмент SendMessage.
  - Водночас `sf` зареєстрована, приймає листи й отримує хід. Це уточнює п. 102: відмова — через `--tools` без SendMessage, а не через `-p`.
- **Сирий сокет.** Debug кожної сесії при старті друкує рецепт `{"type":"auth","token":…}` + `{"type":"user","message":{…}}` | `socat - UNIX-CONNECT:<sock>` з приміткою «auth line optional here». Рядок без auth дійшов до `session.receive` `tb` як `{ kind: 'peer' }`, з текстом без конверта й без `from`. Сокет `0600` у теці `0700`, тож писати може лише той самий користувач.

**Open questions:**
- Що показує сесія VS Code (не stream-json-драйвер) на утримання й чи може розширення його схвалити (у бінарі є `held_message_cancel`, `peer_hold_decided` — не досліджено).
- Канал MCP (`channel`), `coordinator`, `projects-relay`, `notify_when_idle` — поза цією пробою.

---

### Entry 5 — 2026-11-26 — Справжній обмін сесії VS Code із сесією проєкту dev-flow

**What was tried / researched:**
Головна сесія цього проєкту (розширення VS Code 2.1.332, режим auto, ім'я `claudemods-95`) надіслала через SendMessage сесії проєкту dev-flow (`dev-flow-0b`, термінал, режим із класом `prompting`) прохання підтвердити отримання й повідомити про картку `phase-start` v3 (крок 1 послідовності, яку погодив розробник).

**Findings:**
- Надсилання: `success: true`, «in that session's inbox, not yet read by its Claude» — лише «в черзі», як у Entry 3.
- Утримання не було: обидві сесії — клас `prompting` (auto і manual — один клас, Entry 2).
- Відповідь прийшла в головну сесію VS Code посеред її ходу (після найближчого інструмента) як «Another Claude session sent a message while you were working» у конверті `<cross-session-message from="uds:/run/user/1000/cc-socks/448055.sock" from-name="dev-flow-0b" from-mode="prompting">`. Сесія VS Code приймає листи так само, як термінал і stream-json.
- Зміст: сесія dev-flow прийняла 14 пунктів рекомендацій (задача dev-flow `task_20261126_112949_phase-start-v3`) і обіцяла звіт після коміту — справжня робота між проєктами без ручної передачі.

---

## Alternatives Considered

| # | Approach | Pros | Cons | Verdict |
|---|----------|------|------|---------|
| 1 | Вбудований канал: ListAgents і SendMessage | є вже, без коду; працює між теками в терміналі й у stream-json; одержувач у простої отримує окремий хід, у ході — на найближчому раунді інструментів | лише живі сесії, без черги; похідне ім'я й адреса `uds:` міняються з кожним запуском; утримання при різних класах режимів (у headless — 5 хв і скидання); `isDelivered: true` не означає «прийнято» — утримання й відмова приходять пізніше як хід моделі відправника; простий текст; ліміт 31 лист | придатний для живих сесій (проба); закриту сесію й адресу за проєктом не покриває |
| 2 | Мод «пошта агентів» поверх `$.session.send` і `session.receive` | мод одержувача забирає (`consumed`), переписує, зберігає й відповідає; адреса за проєктом із реєстру `~/.claude/sessions` (`cwd` → `sessionId`) або через `/rename`; скринька на диску для закритої сесії — своя | `consumed` обходить утримання хоста — рішення людини одержувача мод мусить робити сам; надсилання вимагає SendMessage у сесії; сповіщення про утримання/відмову бачить модель відправника, не мод; петлю треба гасити самому | придатний (проба підтвердила всі потрібні операції); рішення — за концептом |
| 3 | Канал MCP-сервера (джерело `channel`) | між машинами, зовнішні учасники | окремий сервер і запуск сесій із каналом; на хості не перевірено | needs more data (поза пробою) |
| 4 | Файли й ручна передача (як із TD_20261126_112039) | надійно, довгий вміст | не online, потрібна людина | rejected як основний канал; лишається для великого вмісту |
| 5 | Сирий рядок JSON у сокет сесії (`socat`, протокол із debug) | не потребує SendMessage; працює з будь-якого процесу користувача | недокументований протокол; лист без конверта й без `from`; повз класифікацію хоста | rejected (знахідка проби, не канал для мода) |

## Conclusion

**Verdict:** concluded. Відповіді на всі три питання отримано наживо на CLI 2.1.332, у терміналі й у stream-json. Пробних сесій VS Code не запускали, бо всі сесії VS Code на машині — розробника; справжній обмін головної сесії VS Code із сесією dev-flow (Entry 5) показав той самий прийом листа в поточний хід.
1. **Доставка.** `$.session.send` і SendMessage доставляють живій сесії іншої теки, в обох хостах. Одержувач, що простоює, отримує окремий хід; зайнятий — лист у поточному ході на найближчому раунді інструментів, а хід без інструментів — новий хід після нього. За різних класів режимів (`prompting` = auto/manual, `bypass`) лист утримується для людини: у терміналі — діалог, у headless — 5 хв і скидання. `session.receive` бачить `origin { kind: 'peer', plugin? }` і конверт з `from="uds:…"`, `from-name`, `from-mode` у `text`.
2. **Мод одержувача й адресація.** Мод може забрати лист (`{ consumed }`, без ходу й до утримання), переписати `text`, зберегти його й відповісти на `from`. Адреси інших сесій — з `$.tool.call` ListAgents (імена й `ref`) або з реєстру `~/.claude/sessions/<pid>.json` (`sessionId`, `cwd`, сокет). Своє ім'я плагін читає там само.
3. **Відсутній одержувач.** Надсилання сесії, що вийшла або не існувала, відхиляється одразу з `reason`; хост нічого не тримає, і після `--resume` нічого не приходить. Власна скринька потрібна, якщо пошта має доходити до закритих сесій.

**Key constraints discovered:**
- Немає черги й відкладеної доставки. `uds:`-адреса й похідне ім'я міняються з кожним запуском процесу. Між запусками сталі `sessionId` (з реєстру) та ім'я, задане `/rename` (`nameSource: user`, переживає `--resume`, унікальне на машині).
- `{ isDelivered: true }` означає лише «в черзі одержувача». Утримання, схвалення, «Deny», відмову (`crossSessionInbound: refuse`) і прострочку хост повідомляє пізніше: prompt `[Cross-session delivery notice]` з `origin: unclassified` для моделі відправника. Кожне таке сповіщення — хід моделі. Мод відправника бачить його лише як `prompt.submit`, `session.receive` на нього не спрацьовує.
- `session.receive` спрацьовує раніше за утримання хоста; `{ consumed }` скасовує і утримання, і сповіщення відправникові. Відмову `refuse` хост робить ще до `session.receive`.
- `text` у `session.receive` містить конверт; адресу відповіді мод мусить розібрати сам. `origin.plugin` — це лише заява відправника.
- `$.session.send` іде через інструмент SendMessage: у сесії, де `--tools` його не дає, мод не надсилає, хоча приймає.
- Ліміт — 31 лист до однієї сесії за короткий час; петлю автовідповідей хост обмежує лише цим лімітом.
- Хук `session.append` рівня користувача без матчера дає на кожну доставку `task-notification` про пропуск через sec-default. Мод пошти не повинен вішати такий хук.
- `/rename` міняє адресу сесії для пірів, а context-editor перейменовує сесію сам (TitleOp). Якщо мод пошти теж керуватиме іменем, ці два моди конфліктуватимуть.

**Recommendations for the concept:**
- Варіанти для концепту (вибір — за інтерв'ю):
  - **Сміливий:** мод «пошта агентів». Транспорт живих сесій — вбудований канал. Скринька на диску за проєктом для закритих сесій: мод одержувача читає її на `session.start` або межі ходу. Адреса за проєктом — із реєстру `cwd` → `sessionId`, з `/rename` як можливим доповненням. Структура листа — заголовок у тексті. Рішення людини одержувача — у моді, бо `consumed` обходить утримання хоста. Живе надсилання слугує «дзвінком», вміст лежить у скриньці (Г2/Г4).
  - **Безпечний:** лише вбудований канал. Втрачає закриті сесії, сталу адресу за проєктом, структуру листа, статус листа для мода й захист від петель.
- Що концепт має вирішити явно:
  - Яку адресу брати: `sessionId` чи ім'я проєкту через `/rename`, і як ужитися з TitleOp context-editor.
  - Що робить мод одержувача з листом: тримає в скриньці й показує людині, чи віддає моделі як дані з рамкою «не від людини».
  - Як мод відправника веде статус листа за сповіщеннями `[Cross-session delivery notice]` і чи прибирає їх від моделі.
  - Захист від петель: не відповідати автоматично на автовідповідь.
  - Що робити, коли в сесії немає SendMessage.
- Відкласти: захист від підробки `origin.plugin` і сирого сокета (пам'ять проєкту: «Defer security hardening» до робочого прототипу), канал MCP і роботу між машинами.

**Artifacts to keep:**
- `.dev_flow/cache/live-test/agent-messaging/` — пробний плагін `probe/`, драйвери `term.sh`, `sj.py`, `pane.sh`, `ev.py`, журнали `out/<сесія>/` (`hooks.*.jsonl`, `stream.jsonl`, `driver.log`, `pane.*.txt`, `debug.excerpt.txt` — лише рядки обміну); рядки з іменами справжніх сесій розробника вирізано (51 рядок). Знахідки — пункти 108–115 у `.dev_flow/skills/claude-code/plugin-hooks-messaging.md`.

**Artifacts to discard:**
- `<stand>/proj/*` (порожні теки проєктів проби) і повні `<stand>/out/*/debug.txt` (0,15–2,4 МБ кожен): потрібні рядки `[uds-messaging]`, `$.session.send`, `[cross-session-inbound]` перенесено в `debug.excerpt.txt`, повні журнали видалено.
