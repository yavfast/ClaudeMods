---
skill: ClaudeCodePluginHooks
domain: claude-code
topics: [hooks, session.compact, session.append, prompt.submit, tool.list, process.run, fs, resume, tests, command.run, transcript, headless, stream-json, vscode, prompt-cache, install, prompt.attachment, thinking, auto-mode]
source: implementation
updated: 2026-12-31
kind: procedural
promotion: established
freshness:
  written_against: Claude Code 2.1.296
  state: stale
---

# Моди Claude Code: поведінка хоста, яку треба знати

Вхідний файл навички: межі застосування, ключові поняття і покажчик пасток хоста. Самі пастки лежать у тематичних файлах цієї теки з тими самими номерами; посилання «plugin-hooks N» знаходить пункт через таблицю в [Pitfalls](#pitfalls). Перед будь-якою зміною хуків у `mods/` — відкрити тематичний файл за темою зміни.

## Contents

- [Applicability Boundary](#applicability-boundary) — коли застосовувати і на яких версіях хоста перевірено пункти
- [Context](#context) — звідки взялися пункти
- [Key Concepts](#key-concepts) — форма хука, валідатор, `.catch`, тести, типи
- [Usage in This Project](#usage-in-this-project) — де в `context-editor` застосовано компактизацію, команди і живі прогони
- [Pitfalls](#pitfalls) — покажчик пунктів (поведінка хоста, знайдена наживо; 69–70 і 192 — з документації, 75 — з бінарника, наживо не перевірено) → тематичні файли:
  - [plugin-hooks-api.md](plugin-hooks-api.md) — Базові API плагіна: модуль, `$.fs`, `$.process`, `$.tool`, `.catch`, ідентичність процесу, `$.model`, `$.agent`, порядок хуків
  - [plugin-hooks-commands.md](plugin-hooks-commands.md) — Команди, ходи й промпти плагіна: `$.command.run`, неінтерактивний хост, події ходу, `$.prompt.submit`, `$.ui.log`
  - [plugin-hooks-compaction.md](plugin-hooks-compaction.md) — Компактизація від обробника, `handle`, злиття за `message.id`, `--resume` і ремонт
  - [plugin-hooks-views.md](plugin-hooks-views.md) — Подання розмови: `$.session.messages()`, `{ as: 'api' }`, `e.messages`, вікна, медіа, вкладення, доставки, рядки `isMeta`
  - [plugin-hooks-context.md](plugin-hooks-context.md) — Розмір контексту, кеш промпту, thinking, субагенти й класифікатор авто-режиму
  - [plugin-hooks-steps.md](plugin-hooks-steps.md) — Кроки без запиту (`turn.step`), Code Mode, дозвіл власних викликів плагіна, порядок плагінів
  - [plugin-hooks-ui.md](plugin-hooks-ui.md) — Поверхні й малювання: VS Code, термінал, панелі, сторінка мода
  - [plugin-hooks-messaging.md](plugin-hooks-messaging.md) — Повідомлення між сесіями: `$.session.send`, `session.receive`, реєстр сесій, утримання, ліміт
  - [plugin-hooks-dev.md](plugin-hooks-dev.md) — Розробка й живі прогони: підключення, перезавантаження, драйвери проб
  - [plugin-hooks-lists.md](plugin-hooks-lists.md) — Переліки хоста й текст навичок: `$.tool.list()`, `$.command.list()`, `tool.describe`, engine state, `skill.prompt`
- [References](#references) — типи хоста, задача з раундами рев'ю

## Applicability Boundary

- **when_to_use:** пишете або змінюєте мод у `mods/` — хуки подій, виклики `$`, тести, живі сценарії.
- **when_not:** класичні хуки `settings.json` (команди оболонки) — інший механізм.
- **version_or_context_scope:** Claude Code ≥ 2.1.295 — старіші версії не підтримуються (рішення розробника 2026-10-09); пункти 1–15 перевірено на 2.1.294, 16–36 — на 2.1.295, інтерактивно й у stream-json; 37–38 — на 2.1.295 лише в stream-json, 39 — у `claude -p`, 40–42 — живі прогони фази 14, 43–45 — спайк вкладень (обидва хости), 46 — проба фази 15 (stream-json); 47–52 — спайк медіа в промптах на 2.1.296 (обидва хости, `docs/context_editor_media.spike.md`); 53–55 — спайк кешу промпту на 2.1.296 (`docs/context_editor_cache.spike.md`, проксі-журнал запитів); 56 — підключення мода до живої сесії у VS Code на 2.1.296 (частина (а) перевірено наживо, (б) — за документацією); 59 — спайк вкладень хоста на 2.1.296 (обидва хости, `docs/context_editor_host_attachments.spike.md`); 60 — живий прогін фази 25 PL_CTX на 2.1.296 (обидва хости); 61 — спайк авторства на 2.1.296 (stream-json і термінал, `docs/context_editor_authorship.spike.md`); 62 — проба `$.ui.log` і живий прогін фази 28 PL_CTX на 2.1.296 (термінал з `--resume`, stream-json; у VS Code — спостереження людини 2026-10-12); 78–83 — зонди й живі прогони на 2.1.325 (2026-11-14, stream-json, sonnet і opus; `docs/context_service_info.spike.md`, Entry 11–13, зонди `.dev_flow/proto/trailer/` і `.dev_flow/proto/recall/`); 84–87 — зонди спайку наглядача на 2.1.325 (2026-11-16, stream-json; `docs/context_supervisor.spike.md`, Entry 2); 88–90 і доповнення до 31, 80, 83 і 87 — зонди спайку помічника на 2.1.325 (2026-11-16, stream-json і термінал, sonnet, плагін рівня user; `docs/context_helper.spike.md`, Entry 2); 91–92 і доповнення до 89 — зонд DEC_10 керованого мода на 2.1.325 (2026-11-16, обидва хости; `docs/context_helper.batches.sp.md`, §02_11–02_12); 93–99 — проби спайку render_surfaces на 2.1.330 (термінал) і 2.1.331 (VS Code; 2026-11-24/25; `docs/render_surfaces.spike.md`); 100–103 — проби спайку session_view на 2.1.330 (`-p`) і 2.1.331 (VS Code; 2026-11-25; `docs/session_view.spike.md`); 104 — проба `submit-probe` фази spec SP_VIS на 2.1.331 (VS Code; 2026-11-25); решту пунктів на 2.1.325 не перезвірено, крім 7 і 63 (див. 82); після оновлення хоста факти нижче перевірити заново (типи в `.claude-plugin/types/claude-code/index.d.ts`).
- **promotion scope:** `established` — підтверджено двома модами (`context-editor`, `visual`; аудит skills 2026-12-01).

## Context

Типи хоста описують контракти, але кілька важливих поведінок видно лише наживо. Кожен пункт нижче коштував раунду налагодження або рев'ю в задачі `task_C_CTX`.

## Key Concepts

- **Хук — `($, e, next)`.** Без виклику `next` хук відповідає сам; `next({...e, x})` переписує вхід. Модуль не має Node і DOM — усе через `$`.
- **Валідатор модуля** (`claude plugin validate`) вимагає, щоб `$` передавався лише у функції, оголошені на верхньому рівні того самого файлу; замикання всередині хука можуть викликати `$.x.y()`. Шаблони `tool.call` з `${...}` у матчері дають `tool=?` — матчер пишіть рядковим літералом. Одну подію модуль може зареєструвати без матчера лише раз: два `on('session.compact', …)` без матчера валідатор відкидає («registered twice without a matcher») — об'єднуйте їх в одному хуку (перевірено на 2.1.295).
- **Хуки, що можуть відмовити** (`tool.call`, `prompt.submit`, `session.compact`, …), мають мати `.catch`; без нього збій хука пропускається і подія йде далі, як без хука.
- **Тести** — `claude plugin test <mod>`, файли `tests/*.test.ts`, набір `claude-code/testing`. Імітувати весь `$` дорого: логіку виносимо за порти (див. `QueueIO`, `CompactionIO`, `FlushIO`, `HandoffIO`) і тестуємо як чисті функції. Межа часу тесту — 5 с; довшому — `test(name, { timeoutMs: 20000 }, body)` (ключ `timeoutMs`, `TestOptions` типів хоста; невідомий ключ, напр. `timeout`, раннер мовчки ігнорує, лише `tsc` його ловить). Файли тестів ідуть паралельно: на завантаженій машині (load average понад кількість ядер) тести з межею часу й важкі тести падають за тайм-аутом — щоразу інші; повторити прогін, коли навантаження спаде (фаза 11 PL_VIS, 2.1.332).
- **Типи без глобального `tsc`:** `npx -p typescript@5.6.3 tsc -p <tsconfig>` з типами з `.claude-plugin/types/` (генеруються хостом при завантаженні мода). Коли мод увімкнено як керований плагін, хост теку типів не пише, а копію з `--plugin-dir` відхиляє («plugin is locked by managed settings»; 2.1.325, 2026-11-14). Тоді: тимчасовий tsconfig (strict, `noUncheckedIndexedAccess`, `moduleResolution: bundler`, `lib: ["es2022"]` — без нього типи DOM конфліктують з оголошеннями хоста, TS2403/TS2717; 2026-11-15) з `files: [<bundled-skills>/<версія>/<hash>/plugin-authoring/types/claude-code.d.ts]` (тека `/tmp/claude-<uid>/bundled-skills/`) та `include` на `hooks/` і `tests/` мода. На хості 2.1.347 теки `bundled-skills` немає (ні в `/tmp/claude-<uid>`, ні в `~/.claude`, `~/.cache`, `~/.local/share/claude`): `claude-code.d.ts` — кадр zstd усередині виконуваного файла `claude` (`/$bunfs/root/claude-code.d.ts-<hash>.txt.zst`, ≈1 МБ розпакованого); його дістає `.dev_flow/cache/live-test/host-types/extract_dts.py` (Python ≥ 3.14, `compression.zstd`; 2026-12-17, фаза 13 PL_NVAL). Для `.tsx` мода visual — ще `"jsx": "react", "jsxFactory": "h", "jsxFragmentFactory": "Fragment"`: без них TS2307 `react/jsx-runtime` (рецензент PL_SESS фази 22, 2026-12-11).

## Usage in This Project

- Застосування правок контексту через `session.compact`: `mods/context-editor/hooks/compaction.ts`, зв'язування — `mods/context-editor/hooks/register.ts`.
- Запуск компактизації командою `$.command.run({ command: 'compact', args: MARKER })` з відкладеної дії після `turn.complete` у тому самому плагіні: `mods/context-editor/hooks/flush.ts`; засів очищеної сесії (`/clear`, потім `/compact` з HANDOFF_MARKER): `mods/context-editor/hooks/handoff.ts`.
- Живий прогін: окремий `claude --debug` під GNU screen (tmux на цій машині немає) і в stream-json. Мод тут — керований плагін, тож `--plugin-dir mods/context-editor` хост відмовляє: поведінку хоста перевіряти окремим малим плагіном-зондом через `--plugin-dir` (пункти 89, 90); драйвери — `.dev_flow/cache/live-test/*-probe/`; журнал — `~/.claude/debug/<session>.txt` або `--debug-file <path>`.
- Жива перевірка малювання у VS Code: знімок вікна, не виводячи його наперед і не забираючи мишу, — `xdotool search --name '<тека проєкту> - Code - OSS'`, потім `import -window <id> <файл>.png` (X11, KWin з композитингом знімає й закрите іншим вікном; фаза 1 PL_VIS, 2026-11-25). Під час ходу агента чат прокручується донизу: картку вище в історії знімати після кінця ходу (фонова команда з паузою) або питати розробника, що видно.

## Pitfalls

Покажчик (поділ 2026-10-17): номер пункту → тематичний файл і якір. Номери не змінюються; новий пункт отримує наступний номер після найбільшого в таблиці, додається в тематичний файл за темою і рядком у цю таблицю.

| № | Пункт (заголовок) | Файл |
|---|-------------------|------|
| 1 | Плагін не бачить власної компактизації `$.session.compact()`. | [plugin-hooks-compaction.md#p1](plugin-hooks-compaction.md#p1) |
| 2 | Не чекати `$.prompt.submit` у хуку `session.compact`. | [plugin-hooks-compaction.md#p2](plugin-hooks-compaction.md#p2) |
| 3 | Відмова промпту — це `{ drop }`, а не виняток. | [plugin-hooks-commands.md#p3](plugin-hooks-commands.md#p3) |
| 4 | `session.compact` можна лише між ходами | [plugin-hooks-compaction.md#p4](plugin-hooks-compaction.md#p4) |
| 5 | Рядки, повернуті з `handle`, після межі компактизації посилаються на старі батьківські рядки. | [plugin-hooks-compaction.md#p5](plugin-hooks-compaction.md#p5) |
| 6 | Рядок без `handle` хост будує лише з тексту і блоків інструментів | [plugin-hooks-compaction.md#p6](plugin-hooks-compaction.md#p6) |
| 7 | `--resume` і компактизація від обробника (2.1.295). | [plugin-hooks-compaction.md#p7](plugin-hooks-compaction.md#p7) |
| 8 | `/clear` і `/resume` у тому самому процесі змінюють `session_id` без `session.start` | [plugin-hooks-commands.md#p8](plugin-hooks-commands.md#p8) |
| 9 | `$.fs.write` і `$.fs.read` мають межу 4 MiB | [plugin-hooks-api.md#p9](plugin-hooks-api.md#p9) |
| 10 | `$.session.messages()` і `{ as: 'api' }` | [plugin-hooks-views.md#p10](plugin-hooks-views.md#p10) |
| 11 | `$.tool.list()` | [plugin-hooks-api.md#p11](plugin-hooks-api.md#p11) |
| 12 | `.catch` має бюджет ~1 с | [plugin-hooks-api.md#p12](plugin-hooks-api.md#p12) |
| 13 | `$.session.messages()` повертає весь транскрипт, разом з рядками до межі компактизації | [plugin-hooks-views.md#p13](plugin-hooks-views.md#p13) |
| 14 | Модель читає перші 4096 символів `description` з `$.tool.register` (16384 через ToolSearch; на старих хостах — 2048) | [plugin-hooks-api.md#p14](plugin-hooks-api.md#p14) |
| 15 | Медіа від вбудованого Read не буває великим | [plugin-hooks-views.md#p15](plugin-hooks-views.md#p15) |
| 16 | `$.command.run` запускає вбудовані `/resume <id>` і `/clear` | [plugin-hooks-commands.md#p16](plugin-hooks-commands.md#p16) |
| 17 | Транскрипт сесії — `~/.claude/projects/<cwd з не-буквено-цифровими символами → '-'>/<id>.jsonl`, API для шляху немає. | [plugin-hooks-views.md#p17](plugin-hooks-views.md#p17) |
| 18 | Неінтерактивний хост (VS Code, SDK, `-p`) — інший набір можливостей. | [plugin-hooks-commands.md#p18](plugin-hooks-commands.md#p18) |
| 19 | `$.command.run({ command: 'compact', args })` — компактизація, що працює всюди | [plugin-hooks-compaction.md#p19](plugin-hooks-compaction.md#p19) |
| 20 | Засів очищеної сесії компактизацією. | [plugin-hooks-compaction.md#p20](plugin-hooks-compaction.md#p20) |
| 21 | Після вбудованої `/compact` | [plugin-hooks-compaction.md#p21](plugin-hooks-compaction.md#p21) |
| 22 | Команди, які запускає плагін (`$.command.run`), не породжують подій ходу | [plugin-hooks-commands.md#p22](plugin-hooks-commands.md#p22) |
| 23 | Черга команди залежить від походження таймера, а не від моменту виклику. | [plugin-hooks-commands.md#p23](plugin-hooks-commands.md#p23) |
| 24 | Рядки команди плагіна в TUI оминають `session.append` | [plugin-hooks-compaction.md#p24](plugin-hooks-compaction.md#p24) |
| 25 | Власні хуки `prompt.submit` плагіна пропускаються для промптів, які він надсилає сам | [plugin-hooks-commands.md#p25](plugin-hooks-commands.md#p25) |
| 26 | У stream-json `command.run('compact')` завершується до того, як повернені рядки потрапляють у `$.session.messages()` | [plugin-hooks-compaction.md#p26](plugin-hooks-compaction.md#p26) |
| 27 | У stream-json промпт людини проходить `session.append` з `origin` `unclassified` | [plugin-hooks-commands.md#p27](plugin-hooks-commands.md#p27) |
| 28 | `$.model.fork` дає форкнутому агенту інструменти | [plugin-hooks-api.md#p28](plugin-hooks-api.md#p28) |
| 29 | Після `--resume` сесії з вбудованою `/compact` `$.session.messages()` починається з рядка-підсумку | [plugin-hooks-compaction.md#p29](plugin-hooks-compaction.md#p29) |
| 30 | Хост зливає рядки асистента з однаковим `message.id` (одна відповідь моделі) при побудові запиту — навіть через рядки з іншим id. | [plugin-hooks-compaction.md#p30](plugin-hooks-compaction.md#p30) |
| 31 | Гаряче перезавантаження модуля — лише в терміналі й лише за зміни вмісту файлу | [plugin-hooks-dev.md#p31](plugin-hooks-dev.md#p31) |
| 32 | Ідентичність процесу хоста | [plugin-hooks-api.md#p32](plugin-hooks-api.md#p32) |
| 33 | Очищення старих результатів хостом | [plugin-hooks-context.md#p33](plugin-hooks-context.md#p33) |
| 34 | Один модуль хуків на плагін | [plugin-hooks-api.md#p34](plugin-hooks-api.md#p34) |
| 35 | Хук `session.compact`, що відповідає без `next`, ховає подію від плагінів, завантажених після нього | [plugin-hooks-compaction.md#p35](plugin-hooks-compaction.md#p35) |
| 36 | Модель з thinking пише одну відповідь кількома рядками з тим самим `message.id`: рядок лише з thinking, далі рядок з `tool_use`. | [plugin-hooks-compaction.md#p36](plugin-hooks-compaction.md#p36) |
| 37 | Розмір рядків розмови без незмінної частини | [plugin-hooks-context.md#p37](plugin-hooks-context.md#p37) |
| 38 | Промпт розширення після кінця ходу без команди | [plugin-hooks-commands.md#p38](plugin-hooks-commands.md#p38) |
| 39 | Плагін з function hooks може мати власні навички | [plugin-hooks-api.md#p39](plugin-hooks-api.md#p39) |
| 40 | Паралельні виклики — окремі рядки, перезібрані рядки — окремі повідомлення | [plugin-hooks-compaction.md#p40](plugin-hooks-compaction.md#p40) |
| 41 | Розбивка контексту одразу після `/compact` хоста | [plugin-hooks-context.md#p41](plugin-hooks-context.md#p41) |
| 42 | Живі прогони: закріплюйте версію хоста. | [plugin-hooks-dev.md#p42](plugin-hooks-dev.md#p42) |
| 43 | Доставки посеред ходу — вкладення `queued_command`, а не рядки | [plugin-hooks-views.md#p43](plugin-hooks-views.md#p43) |
| 44 | Обробник компактизації переносить вкладення лише разом з рядком з `handle`. | [plugin-hooks-compaction.md#p44](plugin-hooks-compaction.md#p44) |
| 45 | Хуки `classic.*` у модулі можуть не отримати подію | [plugin-hooks-api.md#p45](plugin-hooks-api.md#p45) |
| 46 | Текст навички, відкритої `Skill`, — не рядок розмови | [plugin-hooks-views.md#p46](plugin-hooks-views.md#p46) |
| 47 | Промпт людини з медіа в трьох поданнях | [plugin-hooks-views.md#p47](plugin-hooks-views.md#p47) |
| 48 | API-повідомлення `user` = відрізок суміжних рядків `user`, але не завжди. | [plugin-hooks-views.md#p48](plugin-hooks-views.md#p48) |
| 49 | Межі вікон | [plugin-hooks-views.md#p49](plugin-hooks-views.md#p49) |
| 50 | Термінал: під час компактизації `$.session.messages()` і `{ as: 'api' }` закінчуються рядком промпту `/compact <args>` | [plugin-hooks-views.md#p50](plugin-hooks-views.md#p50) |
| 51 | У stream-json компактизація від обробника дає подію `result` з порожнім `result` | [plugin-hooks-commands.md#p51](plugin-hooks-commands.md#p51) |
| 52 | Посеред ходу (хук `tool.call`) `$.session.messages()` і `{ as: 'api' }` уже мають рядок поточного виклику (2.1.296; на 2.1.346 `messages()` — ні, пункт 182; на 2.1.358 у stream-json керований мод бачить його в обох: проба `unmatched-media/probe.py`) | [plugin-hooks-views.md#p52](plugin-hooks-views.md#p52) |
| 53 | Будова запиту головної розмови і мітки кешу | [plugin-hooks-context.md#p53](plugin-hooks-context.md#p53) |
| 54 | Компактизація від обробника сама кешу не скидає | [plugin-hooks-context.md#p54](plugin-hooks-context.md#p54) |
| 55 | Після apply кеш читається лише до ~20 позицій перед новими мітками | [plugin-hooks-context.md#p55](plugin-hooks-context.md#p55) |
| 56 | Підключити мод до вже запущеної сесії | [plugin-hooks-dev.md#p56](plugin-hooks-dev.md#p56) |
| 57 | Хост обгортає кожен промпт, який надсилає плагін | [plugin-hooks-commands.md#p57](plugin-hooks-commands.md#p57) |
| 58 | `$.process.run`, схоже, обривається хостом за ~30 с | [plugin-hooks-api.md#p58](plugin-hooks-api.md#p58) |
| 59 | `prompt.attachment`: коли хост питає вкладення і що дає відповідь | [plugin-hooks-views.md#p59](plugin-hooks-views.md#p59) |
| 60 | Хук `command.run` на вбудовану `/compact` | [plugin-hooks-commands.md#p60](plugin-hooks-commands.md#p60) |
| 61 | Вставлений рядок асистента і збережені пари в поверненні обробника `session.compact` | [plugin-hooks-compaction.md#p61](plugin-hooks-compaction.md#p61) |
| 62 | `$.ui.log`: рядок для людини поза контекстом моделі | [plugin-hooks-commands.md#p62](plugin-hooks-commands.md#p62) |
| 63 | `--resume` вставляє рядки асистента всього файлу з тим самим `message.id`, не зважаючи на межу | [plugin-hooks-compaction.md#p63](plugin-hooks-compaction.md#p63) |
| 64 | Копія `tool_result`, повернена з `handle`, — єдина копія з батьком до межі; рядок з `handle` = оригінал, лише якщо не змінений | [plugin-hooks-compaction.md#p64](plugin-hooks-compaction.md#p64) |
| 65 | Чисте відновлення і ремонт | [plugin-hooks-compaction.md#p65](plugin-hooks-compaction.md#p65) |
| 66 | ToolSearch і перебудований результат | [plugin-hooks-compaction.md#p66](plugin-hooks-compaction.md#p66) |
| 67 | Субагенти: що плагін може з їхнім контекстом | [plugin-hooks-context.md#p67](plugin-hooks-context.md#p67) |
| 68 | `Read` поза робочим каталогом і `tool.check` | [plugin-hooks-api.md#p68](plugin-hooks-api.md#p68) |
| 69 | Thinking-блоки прив'язані до префікса розмови | [plugin-hooks-context.md#p69](plugin-hooks-context.md#p69) |
| 70 | Класифікатор авто-режиму бачить лише повідомлення людини й виклики інструментів | [plugin-hooks-context.md#p70](plugin-hooks-context.md#p70) |
| 71 | `$.prompt.submit` — повідомлення плагіна, а не людини | [plugin-hooks-commands.md#p71](plugin-hooks-commands.md#p71) |
| 72 | `$.session.messages()` не повертає рядків `isMeta` | [plugin-hooks-views.md#p72](plugin-hooks-views.md#p72) |
| 73 | Вставлений текст — у самому тексті рядка, в обгортці `<pasted_content id="X">…</pasted_content id="X">` | [plugin-hooks-views.md#p73](plugin-hooks-views.md#p73) |
| 74 | Thinking після правки посередині: недокументована поведінка хоста — лише спостереження, не основа дизайну | [plugin-hooks-context.md#p74](plugin-hooks-context.md#p74) |
| 75 | Повторне `Read` незміненого файлу — заглушка, а не вміст | [plugin-hooks-views.md#p75](plugin-hooks-views.md#p75) |
| 76 | `$.session.cwd()` іде за `cd` оболонки, `$.session.root()` — ні | [plugin-hooks-api.md#p76](plugin-hooks-api.md#p76) |
| 77 | `/rename` з плагіна змінює заголовок сесії в обох хостах; три рядки в розмові на запуск | [plugin-hooks-commands.md#p77](plugin-hooks-commands.md#p77) |
| 78 | Хук `session.append` може переписати рядок відповіді моделі; `turn.complete` бачить уже збережений текст | [plugin-hooks-commands.md#p78](plugin-hooks-commands.md#p78) |
| 79 | `turn.step`: хук-генератор може прибрати кінець відповіді ще з потоку | [plugin-hooks-commands.md#p79](plugin-hooks-commands.md#p79) |
| 80 | Про кожен оминутий хук плагіна хост повідомляє моделі | [plugin-hooks-api.md#p80](plugin-hooks-api.md#p80) |
| 81 | `--resume` приймає транскрипт, переписаний поза хостом | [plugin-hooks-compaction.md#p81](plugin-hooks-compaction.md#p81) |
| 82 | Перший хід після `--resume` переписаної сесії бачить рядки двічі | [plugin-hooks-compaction.md#p82](plugin-hooks-compaction.md#p82) |
| 83 | `tool.call` з відповіддю `{ result }` віддає текст як результат інструмента — власного й вбудованого | [plugin-hooks-api.md#p83](plugin-hooks-api.md#p83) |
| 84 | Форк `$.model.fork`: ціна, затримка й відставання посеред ходу | [plugin-hooks-api.md#p84](plugin-hooks-api.md#p84) |
| 85 | `$.session.append` у головній розмові: рядок `isMeta` без рамки | [plugin-hooks-commands.md#p85](plugin-hooks-commands.md#p85) |
| 86 | Безпечна точка для `$.session.append` посеред ходу | [plugin-hooks-context.md#p86](plugin-hooks-context.md#p86) |
| 87 | Відповідь `$.agent.spawn` головна модель не бачить у stream-json; у терміналі звіт будить основного агента | [plugin-hooks-api.md#p87](plugin-hooks-api.md#p87) |
| 88 | `$.model.complete` і `$.model.classify` на sonnet: формат відповіді й ціна | [plugin-hooks-api.md#p88](plugin-hooks-api.md#p88) |
| 89 | Таймер простою і `$.command.run('compact')` у простої | [plugin-hooks-commands.md#p89](plugin-hooks-commands.md#p89) |
| 90 | Живий зонд, запущений із сесії агента, успадковує її змінні `CLAUDE_CODE_*` | [plugin-hooks-dev.md#p90](plugin-hooks-dev.md#p90) |
| 91 | Після переривання хост відмовляє кожну команду плагіна до першого введення | [plugin-hooks-commands.md#p91](plugin-hooks-commands.md#p91) |
| 92 | Команда з таймера `session.start` виконується до першого промпту; повторного входу для неї не пропущено | [plugin-hooks-commands.md#p92](plugin-hooks-commands.md#p92) |
| 93 | Розширення VS Code 2.1.331 малює дерева модів, але не всі компоненти | [plugin-hooks-ui.md#p93](plugin-hooks-ui.md#p93) |
| 94 | Термінал малює дерева в рядках розмови, але не `Svg`; панель без запиту — від 144 колонок | [plugin-hooks-ui.md#p94](plugin-hooks-ui.md#p94) |
| 95 | `$.ui.resolve(e)` під час виконання дає всі 14 елементів на будь-якій поверхні | [plugin-hooks-ui.md#p95](plugin-hooks-ui.md#p95) |
| 96 | Мод із теки dev-mods сесії перезавантажується посеред ходу, не пізніше за наступний виклик його інструмента | [plugin-hooks-dev.md#p96](plugin-hooks-dev.md#p96) |
| 97 | Панель у VS Code: натискання доходять, але накладання, прихований вміст за наведенням і події в SVG не працюють | [plugin-hooks-ui.md#p97](plugin-hooks-ui.md#p97) |
| 98 | `turn.step` віддає вхід інструмента шматками ще до `tool.call` | [plugin-hooks-api.md#p98](plugin-hooks-api.md#p98) |
| 99 | Сторінка з локального сервера мода у Simple Browser; посилання — у системний браузер; `prompt.submit` під час ходу чекає | [plugin-hooks-ui.md#p99](plugin-hooks-ui.md#p99) |
| 100 | Бюджет `tool.call` 10 с власного часу; відповідь на `AskUserQuestion` не з чату (race з `next`), `annotations` до моделі; те саме в `tool.run` власного інструмента: `$.clock.sleep` рахується, виклик процесу — ні | [plugin-hooks-api.md#p100](plugin-hooks-api.md#p100) |
| 101 | Звіт субагента мода в VS Code іде головному агентові; `agent.report` `{ consumed }` | [plugin-hooks-api.md#p101](plugin-hooks-api.md#p101) |
| 102 | `$.session.send` продовжує субагента лише з SendMessage; форк копіює розмову; `agent.offer` блокує форк | [plugin-hooks-api.md#p102](plugin-hooks-api.md#p102) |
| 103 | Легкий агент мода — частки секунди на старт; запуск мода видно як `tool.call` `Agent` | [plugin-hooks-api.md#p103](plugin-hooks-api.md#p103) |
| 104 | Натискання в картці виклику й на панелі: `prompt.submit` — хід за 55–122 мс, `prompt.fill` — чернетка в полі | [plugin-hooks-ui.md#p104](plugin-hooks-ui.md#p104) |
| 105 | VS Code вписує `Svg` у ширину місця: з `width` — не ширше за `width`, без `width` — на всю ширину | [plugin-hooks-ui.md#p105](plugin-hooks-ui.md#p105) |
| 106 | Розкладка `Box` у VS Code: ширший за місце `Box` прокручує вбік усю картку чи панель, `overflowX="scroll"` стискає, рядковий `Box` переносить — мозаїка | [plugin-hooks-ui.md#p106](plugin-hooks-ui.md#p106) |
| 107 | Змінна `h` чи `Fragment` у `.tsx` ламає JSX; хост мовчки малює свій рядок — причину дає `$.ui.mount` у тесті | [plugin-hooks-ui.md#p107](plugin-hooks-ui.md#p107) |
| 108 | Адреси сесій — реєстр `~/.claude/sessions/<pid>.json` або `$.tool.call` ListAgents; API переліку немає; похідне ім'я нове з кожним процесом, стале — `/rename` | [plugin-hooks-messaging.md#p108](plugin-hooks-messaging.md#p108) |
| 109 | `$.session.send` живій сесії: у простої — окремий хід, у ході — на раунді інструментів; `session.receive` бачить конверт з `from` у `text` | [plugin-hooks-messaging.md#p109](plugin-hooks-messaging.md#p109) |
| 110 | `$.session.send` = `$.tool.call` SendMessage: без нього в `--tools` не надсилає, але приймає (уточнює 102) | [plugin-hooks-messaging.md#p110](plugin-hooks-messaging.md#p110) |
| 111 | `isDelivered: true` — лише «в черзі»; утримання, відмова, прострочка — пізніше ходом моделі відправника; відсутньому — відмова одразу, черги немає | [plugin-hooks-messaging.md#p111](plugin-hooks-messaging.md#p111) |
| 112 | Лист від іншого класу режиму (`prompting`/`bypass`) утримується: термінал — діалог, headless — 5 хв і скидання | [plugin-hooks-messaging.md#p112](plugin-hooks-messaging.md#p112) |
| 113 | `session.receive` раніше за утримання: `{ consumed }` без ходу, діалогу й сповіщення відправникові | [plugin-hooks-messaging.md#p113](plugin-hooks-messaging.md#p113) |
| 114 | Ліміт 31 лист до сесії (2.1.358: 33, пункт 220); петлю автовідповідей хост на 2.1.332 зупинив лише ним, документація називає ще запобіжники | [plugin-hooks-messaging.md#p114](plugin-hooks-messaging.md#p114) |
| 115 | `session.append` без матчера на рядку піра — `task-notification` про пропуск sec-default у розмові одержувача; сирий сокет без `from` | [plugin-hooks-messaging.md#p115](plugin-hooks-messaging.md#p115) |
| 116 | Рядок виклику під час входу: термінал малює, VS Code — лише після входу; вхід у терміналі — пізнім пакетом | [plugin-hooks-ui.md#p116](plugin-hooks-ui.md#p116) |
| 117 | `ToolUse` без `output` і не в роботі — після `--resume` зі стисненнями; Escape до входу відкочує хід | [plugin-hooks-ui.md#p117](plugin-hooks-ui.md#p117) |
| 118 | VS Code: `primary` як `secondary` у старому вигляді, кнопка мода без підказки при наведенні; `/reload-plugins` перечитує модуль з теки; кнопки терміналу — мишею | [plugin-hooks-ui.md#p118](plugin-hooks-ui.md#p118) |
| 119 | `$.ui.mount`: `key` лише на `Box`/`Button`/`Markdown`; без відповіді `$.env.get` хук пропускається | [plugin-hooks-ui.md#p119](plugin-hooks-ui.md#p119) |
| 120 | VS Code: `Input`/`Select` працюють; термінал: `Select` мишею не вибирає й забирає клавіатуру; відповідь `command.run` — з назвою плагіна; запити під час ходу — одним промптом | [plugin-hooks-ui.md#p120](plugin-hooks-ui.md#p120) |
| 121 | Дочірній процес на всю сесію — через `$` `session.start`, навіть із натискання (`ui.render`: 30 с `$`; `turn.start`: `next.signal` ходу); теми IDE не прочитати | [plugin-hooks-ui.md#p121](plugin-hooks-ui.md#p121) |
| 122 | `Svg` у VS Code іде за темою редактора: вебв'ю переписує `prefers-color-scheme` у `<style>` SVG за класом теми (`(grid: 0|1)`), для `light-dark()` — `color-scheme`; `color`/`font-family` кореня — від місця | [plugin-hooks-ui.md#p122](plugin-hooks-ui.md#p122) |
| 123 | VS Code: після перезавантаження вікна чат — від останньої компактизації (рядки обробника не малюються, `ui.render` `ToolUse` старших викликів не викликається); панель сама не відкривається | [plugin-hooks-ui.md#p123](plugin-hooks-ui.md#p123) |
| 124 | Термінал: виклик вимкненого MCP-плагіна — `Called <server>`; `$.fs.write` нового файлу крізь sec-default — вкладений `fs.stat` дає `[ERROR] hooks chain failed` у журналі, запис вдається | [plugin-hooks-ui.md#p124](plugin-hooks-ui.md#p124) |
| 125 | Субагент: `tool.call` і `turn.*` з `agentId`, вхід пласкими полями; `agent.spawn` — опис, тип, `parentAgentId`, `background` у вході, `agentId` у результаті, що приходить після `turn.start` субагента; Explore без `run_in_background` іде у фон, у stream-json 2.1.341 — і general-purpose | [plugin-hooks-api.md#p125](plugin-hooks-api.md#p125) |
| 126 | `turn.complete.usage` головного — без субагентів; субагента переднього плану після ходу немає в `$.agent.list()`; `usage` запису — після завершення; `tokenCount` — розмір контексту; `$.session.usage().cost` — уся сесія | [plugin-hooks-api.md#p126](plugin-hooks-api.md#p126) |
| 127 | `$.prompt.submit` під час ходу: злиття в один хід після нього, розв'язується лише останній проміс; повідомлення людини посеред ходу поглинає поточний хід | [plugin-hooks-commands.md#p127](plugin-hooks-commands.md#p127) |
| 128 | Власний `prompt.submit` хук не бачить свого `$.prompt.submit` (відкликати не можна); змінні середовища `claude` не доходять до дочірнього процесу | [plugin-hooks-commands.md#p128](plugin-hooks-commands.md#p128) |
| 129 | `userConfig` мода з маркетплейсу-теки: на один процес — `--settings` з `pluginConfigs`; рядок `/config` — `<title> · <плагін>`; `{ deny }` власного MCP-інструмента — `<tool_use_error>`; підставні `{ value }` у тестовому кіті | [plugin-hooks-api.md#p129](plugin-hooks-api.md#p129) |
| 130 | Хуки одного плагіна вкладаються в порядку реєстрації, перша — зовнішня; кидок після `next(e)` віддає відповідь `next`; у `claude -p` немає `TodoWrite`/`TaskCreate` | [plugin-hooks-api.md#p130](plugin-hooks-api.md#p130) |
| 131 | Термінал: `AbovePrompt` — рядок над рамкою вводу, `[текст](url)` → `текст (url)`; запит і Enter під `screen` — окремо, довгий текст — частинами | [plugin-hooks-ui.md#p131](plugin-hooks-ui.md#p131) |
| 132 | Термінал: діалог довіри до теки типово на «No, exit» — драйвер шле стрілку вниз перед Enter | [plugin-hooks-dev.md#p132](plugin-hooks-dev.md#p132) |
| 133 | Термінал в авто-режимі: окрему команду `sleep N` хост блокує (stream-json 2.1.341 — і `sleep N && …` субагента); довге очікування — `python3 -c "import time; time.sleep(N)"` на передньому плані | [plugin-hooks-dev.md#p133](plugin-hooks-dev.md#p133) |
| 134 | `/reload-plugins` перевантажує лише змінені модулі хуків; незмінений лишається тим самим екземпляром (пам'ять, дочірні процеси) | [plugin-hooks-dev.md#p134](plugin-hooks-dev.md#p134) |
| 135 | Термінальна проба в теці робочого простору VS Code перехоплює зв'язок VS Code з Claude Code (`/ide` повертає) | [plugin-hooks-dev.md#p135](plugin-hooks-dev.md#p135) |
| 136 | Вказівку моделі в описі інструмента — окремим рядком: у кінці довгого першого рядка частина сесій її пропускає | [plugin-hooks-api.md#p136](plugin-hooks-api.md#p136) |
| 137 | VS Code: однорядкова відповідь команди мода — роздільник без Markdown і посилань (обрізано `…`); з `\n` — Markdown з автопосиланнями; 2.1.333 просить `CommandOutput` мода (Button, `$.ui.copy`; `Link` — простим текстом) | [plugin-hooks-ui.md#p137](plugin-hooks-ui.md#p137) |
| 138 | Мод не може запустити власну команду: `$.command.run` своєї ж — `skipped: re-entry`, заглушка хоста в розмові як команда людини | [plugin-hooks-commands.md#p138](plugin-hooks-commands.md#p138) |
| 139 | `session.state`: `busy`/`waiting` (`waitingFor`)/`idle`, лише на зміну; на завантаженні в `idle` — `$.session.info().state` | [plugin-hooks-commands.md#p139](plugin-hooks-commands.md#p139) |
| 140 | Іменований рядок мода в чаті (`$.session.append`, `system`, `<plugin>.<name>`): малює термінал, не VS Code; `deny` не кидає | [plugin-hooks-messaging.md#p140](plugin-hooks-messaging.md#p140) |
| 141 | Тести з деревами: хук тіла тесту — плагін `test`; рядок плагіна не змонтувати; перше монтування 4–5,5 с під навантаженням | [plugin-hooks-dev.md#p141](plugin-hooks-dev.md#p141) |
| 142 | Смужка `AbovePrompt` з кнопками в терміналі: один рядок, `bodyColumns` без `[-]`, натискання мишею, `dismiss` звичайною кнопкою | [plugin-hooks-dev.md#p142](plugin-hooks-dev.md#p142) |
| 143 | `skill.prompt`: до плагіна рівня `prepend` доходить (Skill tool, `/name`, субагент; термінал і stream-json), плагіна рівня `user` `sec-default` пропускає; `skill` = `<plugin>:<name>`, матчер лише з повною назвою; текст починається з `Base directory for this skill:` | [plugin-hooks-lists.md#p143](plugin-hooks-lists.md#p143) |
| 144 | `$.tool.list()`: відкладені й власні інструменти плагіна є, позначки відкладеного немає, `$.tool.register` має `mcp: true`; на `session.start` неповний; `$.command.list()` несе навички (`<plugin>:<name>`, `source`) | [plugin-hooks-lists.md#p144](plugin-hooks-lists.md#p144) |
| 145 | `tool.describe` раз на інструмент за процес (коли вперше описано моделі): `isDeferred`, `provider` `mcp:<сервер>`, `mcpServer` без назви; engine state `servers`/`plugins` на `session.start` (`pending`), `scope` `claudeai` | [plugin-hooks-lists.md#p145](plugin-hooks-lists.md#p145) |
| 146 | `$.command.register` з іменем власної навички плагіна — виняток «refused: it is the plugin's /<plugin>:<name>», без `try` обриває весь `session.start`; рядок `$.ui.log` у терміналі — `∷ <плагін>: <text>` | [plugin-hooks-lists.md#p146](plugin-hooks-lists.md#p146) |
| 147 | Переліки сесії залежать від поверхні: термінал (більше інструментів, вбудованих команд, серверів `ide`/`claude-artifacts`, плагінів термінала) ≠ stream-json; вбудований хост VS Code — своєї версії | [plugin-hooks-lists.md#p147](plugin-hooks-lists.md#p147) |
| 148 | `ui.render` несе `e.viewport` (`columns` у клітинках шрифту коду, `rows`, `isFullscreen`); VS Code 2.1.337 дає `ToolUse` ширину смуги над полем вводу (≤ ≈ 850 CSS px), не місця картки, і при зміні ширини хук картки сам не викликає; `AbovePrompt` викликається відразу, `$.ui.invalidate('ui.render')` з нього перепитує всі картки (наживо) | [plugin-hooks-ui.md#p148](plugin-hooks-ui.md#p148) |
| 149 | VS Code 2.1.337: таблиця `Markdown` у картці й на панелі — на ширину місця (у картці — на всю ширину розмови, ширше за `e.viewport`), перенос клітинок по словах, стовпці під вміст; 9 стовпців у ≈ 465 px без прокрутки; `Svg`-таблиця 720 рве слова | [plugin-hooks-ui.md#p149](plugin-hooks-ui.md#p149) |
| 150 | `prompt.submit` плагіна користувацького рівня: `context` доходить до моделі поруч із sec-default, і для запиту-команди; `turn.start` команди — розмітка `<command-name>…<command-args>…`, не розгорнутий текст | [plugin-hooks-commands.md#p150](plugin-hooks-commands.md#p150) |
| 151 | Фоновий субагент, що закінчив хід під час власної фонової команди: `agent.report` `completed` і сповіщення головному; команда скінчилась — новий `turn.start` з тим самим `agentId` | [plugin-hooks-commands.md#p151](plugin-hooks-commands.md#p151) |
| 152 | `tool.call` переписує вхід: модель і транскрипт тримають вхід моделі; `tool.check`, правила, діалог дозволу, класичні хуки, `permission_denied` stream-json бачать переписаний; текст відмови цитує його — `{ deny }` | [plugin-hooks-context.md#p152](plugin-hooks-context.md#p152) |
| 153 | Режим auto: переписаному входу виклику з класифікатором відмовлено (текст цитує вхід); allow плагіна в `tool.check` для свого `tool_use_id` вирішує виклик без відмови й діалогу і перекриває `ask` ядра | [plugin-hooks-context.md#p153](plugin-hooks-context.md#p153) |
| 154 | `{ result }` у `tool.call` (коли `next` не дав `context`, пункт 207) переписує й `toolUseResult` транскрипту, оригіналу немає; PostToolUse бачить незамасковане; sec-default обходить частину `session.append` рівня user | [plugin-hooks-context.md#p154](plugin-hooks-context.md#p154) |
| 155 | Виклик `Agent` проходить `tool.call` раніше за `agent.spawn`; переписаний `prompt` доходить до субагента з обох місць; виклики субагента — `tool.call` з `agentId` | [plugin-hooks-context.md#p155](plugin-hooks-context.md#p155) |
| 156 | `$.env.set` → змінна в кожному Bash; команда з `$VAR` — `ask` ядра («A variable … can't be checked»), режим auto виконав без діалогу; видно лише ім'я | [plugin-hooks-api.md#p156](plugin-hooks-api.md#p156) |
| 157 | Драйвер під screen: `-X stuff` підставляє `$VAR` у набраний текст — `$` у набраному не вживати | [plugin-hooks-dev.md#p157](plugin-hooks-dev.md#p157) |
| 158 | Bash із `${{`: хост не розбирає команду — у режимі dontAsk відмовляє розбір дозволу, у режимі auto й на heredoc — перевірка безпеки («can't be sure it read this command»), ще до класифікатора; спецсимвол-маркер (`※`) проходить — файл писати `Write` | [plugin-hooks-context.md#p158](plugin-hooks-context.md#p158) |
| 159 | Правило `ask` людини стоїть над allow плагіна рівня user (sec-default), діалог показує переписаний вхід; `allowModsToOverrideDenyRules` у `--settings` не діє | [plugin-hooks-context.md#p159](plugin-hooks-context.md#p159) |
| 160 | Відмова ядра за `deny` доходить до `tool.call` як `{ isError, text }` з переписаним входом; Read каталогу з `deny` — відмова до `tool.check` | [plugin-hooks-context.md#p160](plugin-hooks-context.md#p160) |
| 161 | `{ deny }` після успіху — `is_error: true` з «… ran, and a plugin withheld its result:»; на помилку ядра — без префікса | [plugin-hooks-context.md#p161](plugin-hooks-context.md#p161) |
| 162 | `$.tool.register` без `isDeferred` — інструмент за ToolSearch; `isDeferred: false` — у переліку | [plugin-hooks-context.md#p162](plugin-hooks-context.md#p162) |
| 163 | `SendMessage` субагента до `main`: немає `session.receive`, переписаний `prompt.submit` хост відкидає на початку ходу; працює `session.append` дверей `prompt` з origin `peer` | [plugin-hooks-messaging.md#p163](plugin-hooks-messaging.md#p163) |
| 164 | Режим плану й інструменти людини: allow плагіна ігнорується; діалоги AskUserQuestion і ExitPlanMode показують переписаний вхід; безголовий режим плану розв'язує `ask` запитом `side_query` | [plugin-hooks-context.md#p164](plugin-hooks-context.md#p164) |
| 165 | sec-default оминає частину дверей `tool.describe` плагіна рівня user | [plugin-hooks-context.md#p165](plugin-hooks-context.md#p165) |
| 166 | `agent.spawn`: `subagentType`, `provider`, `parentModel`, `permissionMode`, `background`, `fork`, `name` — без визначення агента | [plugin-hooks-context.md#p166](plugin-hooks-context.md#p166) |
| 167 | stream-json 2.1.346: `TeamCreate` немає навіть з `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` | [plugin-hooks-messaging.md#p167](plugin-hooks-messaging.md#p167) |
| 168 | Транскрипти проби несуть пошту облікового запису (`session_context`) — замінити перед кешем; драйвер із сусіднім модулем — без `python3 -I` | [plugin-hooks-dev.md#p168](plugin-hooks-dev.md#p168) |
| 169 | Цикл по символах у модулі хуків ~130 нс на символ — лічба й перевірки рядків нативними regex, `indexOf`, `replace` | [plugin-hooks-dev.md#p169](plugin-hooks-dev.md#p169) |
| 170 | `tool.call` без `next()`: хуки `tool.call` плагінів нижче виклику не бачать, `tool.check` не йде; `{ deny }` після `next` — рядок WARN | [plugin-hooks-context.md#p170](plugin-hooks-context.md#p170) |
| 171 | Повідомлення `peer` посеред ходу: `prompt.submit` з `turnId` бере переписаний текст; далі вкладення `queued_command` дверей `delivery` | [plugin-hooks-messaging.md#p171](plugin-hooks-messaging.md#p171) |
| 172 | Поле `origin.body` вкладення `queued_command` у транскрипті — первісний текст peer, недосяжний для плагінів | [plugin-hooks-messaging.md#p172](plugin-hooks-messaging.md#p172) |
| 173 | Окремий `sleep` на передньому плані хост блокує; хід тримати зайнятим скриптом або until-циклом | [plugin-hooks-dev.md#p173](plugin-hooks-dev.md#p173) |
| 174 | stream-json: правило `ask` людини — відмова; режим плану одразу відмовляє інструментові MCP плагіна | [plugin-hooks-context.md#p174](plugin-hooks-context.md#p174) |
| 175 | Команди агентів немає й у терміналі 2.1.346 (`teammateMode: "in-process"`) | [plugin-hooks-messaging.md#p175](plugin-hooks-messaging.md#p175) |
| 176 | Службові рядки транскрипту (`api-request-*`, `queue-operation`) повторюють текст; суфікс `_ce…` у перебудованих парах | [plugin-hooks-dev.md#p176](plugin-hooks-dev.md#p176) |
| 177 | Плагін рівня prepend, що відповідає на свої інструменти без `next()`, закриває їх для плагінів рівня user | [plugin-hooks-context.md#p177](plugin-hooks-context.md#p177) |
| 178 | Переписаний рядок дверей `delivery` хост бере; `origin.body` прибирає лише справжня зміна `content`; запис черги — з `prompt.submit` | [plugin-hooks-messaging.md#p178](plugin-hooks-messaging.md#p178) |
| 179 | `screen -X stuff` мовчки губить довгий рядок (786 символів) — набирати частинами | [plugin-hooks-dev.md#p179](plugin-hooks-dev.md#p179) |
| 180 | `/reload-plugins` завантажує щойно встановлений плагін рівня user у запущену сесію: інструмент, навичку й хуки | [plugin-hooks-dev.md#p180](plugin-hooks-dev.md#p180) |
| 181 | VS Code: рядок MCP-інструмента плагіна показує лише `OUT`; картка мода `ui.render` `ToolUse` — під `OUT` у рамці плагіна; термінал показує вхід | [plugin-hooks-ui.md#p181](plugin-hooks-ui.md#p181) |
| 182 | `$.session.messages()` у `tool.call` без поточного виклику; плагін з `--plugin-dir` — вище встановленого плагіна рівня user | [plugin-hooks-api.md#p182](plugin-hooks-api.md#p182) |
| 183 | `context` `tool.call` — вкладення `hook_additional_context` `PostToolUse`, модель читає; `$VAR` за правила `Bash` — `allow` | [plugin-hooks-context.md#p183](plugin-hooks-context.md#p183) |
| 184 | Запис звіту `.md` субагентом відмовлено; позначка «UNREVIEWED» на частині звітів субагентів | [plugin-hooks-messaging.md#p184](plugin-hooks-messaging.md#p184) |
| 185 | Налаштування `language` людини переходить у дочірній `claude -p` | [plugin-hooks-dev.md#p185](plugin-hooks-dev.md#p185) |
| 186 | `$.session.info().scratchpadDir` немає в `claude -p`; у VS Code є, у субагентів та сама тека; `$.session.repo()` іде за `cd` оболонки — корінь git кореня проєкту дає `$.vcs.detect` | [plugin-hooks-api.md#p186](plugin-hooks-api.md#p186) |
| 187 | «Віджет» у CLI — вигляд MCP Apps (`ui://`, `read_widget_context`), малює хост-застосунок (Claude desktop, claude.ai), не CLI і не розширення VS Code (документація Claude: «doesn't render the UI»; наживо: UI в `initialize` не оголошено, `ui://` не читається, модель бачить лише `structuredContent`); віджети головного екрана Claude — без API, поза сесією; мод-хост: `$.mcp.call` і `ReadMcpResourceTool` є, `_meta` інструментів моду недоступне, у `ToolSpec` поля `_meta` немає; наживо: `ReadMcpResourceTool` дає моду весь ресурс, `$.mcp.call` не бачить app-only інструментів, `meta` результату лише в транскрипті | [plugin-hooks-ui.md#p187](plugin-hooks-ui.md#p187) |
| 188 | VS Code: рядок Bash з переписаним входом показує вхід моделі з позначкою «Claude's request, before it was changed» | [plugin-hooks-ui.md#p188](plugin-hooks-ui.md#p188) |
| 189 | Термінал: Bash — «Ran 1 shell command», команда лише в ctrl+o; `ToolUse` для вбудованого Bash — лише в докладному вигляді, вхід моделі | [plugin-hooks-ui.md#p189](plugin-hooks-ui.md#p189) |
| 190 | `$.ui.log` посеред ходу — між `tool_use` і `tool_result`; `\n` у тексті — U+FFFD | [plugin-hooks-commands.md#p190](plugin-hooks-commands.md#p190) |
| 191 | `turn.step` без `next` власним викликом: інструмент без запиту до API через `tool.check`/`tool.call`; рядок `msg_hook_…` з нульовим `usage`; наступний запит з мисленням приймається; у режимі auto — fail closed, поки плагін не дасть `allow` | [plugin-hooks-steps.md#p191](plugin-hooks-steps.md#p191) |
| 192 | Code Mode: скрипт `REPL` робить кілька викликів за крок; лише інтерактивний `claude` у терміналі (не панель VS Code); `tool.call` на кожен виклик скрипта, класифікатор auto судить скрипт цілком (`tool.judge`); вмикає `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1` людини | [plugin-hooks-steps.md#p192](plugin-hooks-steps.md#p192) |
| 193 | Модуль хуків: `new Function`/`eval`/`AsyncFunction` — `EvalError` (validate мовчить); 81 глобал без `process`/`fetch`; незавершений async живе між подіями; stdin `$.process.spawn` одноразовий | [plugin-hooks-dev.md#p193](plugin-hooks-dev.md#p193) |
| 194 | Режим дозволу — `$.state.get({ plugin: 'engine', key: 'mode' })`; у `ToolCheckInput` поля режиму немає | [plugin-hooks-steps.md#p194](plugin-hooks-steps.md#p194) |
| 195 | Режим auto: виклик інструмента плагіна судить класифікатор (вердикт різниться між прогонами); крок плагіна з `turn.step` — лише `allow` у `tool.check` (`allow` у `tool.judge` — fail closed); на `$.agent.call` `allow` у `tool.judge` стоїть; правила `ask`/`deny` людини — над `allow` плагіна; що хост лишить собі, видно у вердикті ядра (`rule` правила людини; голий `ask` — без полів) | [plugin-hooks-steps.md#p195](plugin-hooks-steps.md#p195) |
| 196 | Рівень user: sec-default оминає `classic.PermissionRequest` і `classic.UserPromptSubmit`; `PermissionRequest` у режимі auto не спрацьовує | [plugin-hooks-steps.md#p196](plugin-hooks-steps.md#p196) |
| 197 | Відмова виклику приходить у `tool.call` як результат з помилкою (`isError`, `Error: <причина>`), не `{ deny }`; `deny` плагіна після `next` її заміняє (`<tool_use_error>`), крім «ні» в діалозі (пункт 203; для Esc не перевірено); `context` на помилці доходить; Esc у діалозі закінчує хід | [plugin-hooks-steps.md#p197](plugin-hooks-steps.md#p197) |
| 198 | Результати в `tool.call`: Bash — `result.stdout` (stderr злито), ненульовий вихід — лише текст `Exit code <n>`; `grep` з виходом 1 — без помилки; Read — `result.file` без номерів; відповідь за Bash мусить мати форму Bash | [plugin-hooks-steps.md#p198](plugin-hooks-steps.md#p198) |
| 199 | `$.tool.check` з хука = вердикт виклику; ім'я поза сесією — виняток; `ToolInfo` без схеми й позначки відкладеного; крок невідомого інструмента — без хуків `tool.call` | [plugin-hooks-steps.md#p199](plugin-hooks-steps.md#p199) |
| 200 | Повідомлення людини між квитанцією кроку й наступним `turn.step`; `turn.step` субагента без `next` — крок; `agent.spawn` — режим батька й `agentId`; квитанція, на яку відповів хук вище, — у `$.session.messages`; `RegExp` з рядка в модулі працює | [plugin-hooks-steps.md#p200](plugin-hooks-steps.md#p200) |
| 201 | Головні сесії 2.1.337–2.1.352 без `Grep` і `Glob` (пошук через Bash); зондові сесії з обмеженим набором їх мають; ім'я інструмента в тексті для агента — за `$.tool.list()` | [plugin-hooks-lists.md#p201](plugin-hooks-lists.md#p201) |
| 202 | `.catch` хука `turn.step` після власних шматків має повернути TurnStepResult — без нього хост питає модель у тому самому кроці (пара `tool_use`/`tool_result` ламається); `next(e)` у `.catch` на кроці моделі продовжує потік без повтору | [plugin-hooks-steps.md#p202](plugin-hooks-steps.md#p202) |
| 203 | Перевірка входу Bash відмовляє до `tool.check` (окрема `sleep 75`, обгортка `<tool_use_error>`); «ні» в діалозі = форма Esc: текст хоста в рядку замість `deny` плагіна, хід перервано; «No» — варіант 4 у побачених діалогах | [plugin-hooks-steps.md#p203](plugin-hooks-steps.md#p203) |
| 204 | Плагін з `--plugin-dir` — вище за встановлений плагін рівня user у `tool.check` і `tool.call`; класифікатор судить виклик інструмента плагіна 2,6–3,3 с; агент `workflow()` має інструмент плагіна й кроки без запиту | [plugin-hooks-steps.md#p204](plugin-hooks-steps.md#p204) |
| 205 | Кроки хука без запиту не ставлять міток кешу: після довгої серії (звичайна сесія: 6 кроків — кеш влучав, 8 — ні; з `--max-budget-usd` — 4 — влучав, 5 — ні) наступний запит читає лише `tools` + `system` і пише розмову заново (≈ 3,9 $ за мільйон переписаних токенів) | [plugin-hooks-steps.md#p205](plugin-hooks-steps.md#p205) |
| 206 | Порядок хуків плагінів рівня user — порядок ключів `enabledPlugins`; відповідь `named-values` `{ result, context }` після `next()` хост відхилив (HooksError; причина — змінений запис `context`, пункт 207); `/reload-plugins` дає інструмент плагіна, увімкненого після старту сесії | [plugin-hooks-steps.md#p206](plugin-hooks-steps.md#p206) |
| 207 | Записи `context` від `next()` хука `tool.call` лише доповнюються: змінений чи пропущений запис — збій хука (HooksError, «returned a context without an entry a hook below attached…»), з `ref` чи без; рівна копія й дописаний запис — беруться; `{ deny }` — береться | [plugin-hooks-context.md#p207](plugin-hooks-context.md#p207) |
| 208 | Копія промпту людини після обробника компактизації лишає походження людини (`composer`), коли промпт прийшов з `origin: human` (так шле VS Code) і рядок повернувся зі своїм `handle`; копія навички — `plugin`, копія звіту субагента — `peer` | [plugin-hooks-compaction.md#p208](plugin-hooks-compaction.md#p208) |
| 209 | Двері `queue` у `session.append` — запис черги повідомлень, а не рядок розмови; іде просто перед звітом субагента, що закінчив між ходами | [plugin-hooks-compaction.md#p209](plugin-hooks-compaction.md#p209) |
| 210 | VS Code: рядок картки обтискає вміст; `Box` з `width` 1 000 і `flexShrink: 1` у рядку без переносу розтягує рамку на всю розмову, `width="100%"` — ні; рядок хоста (`next(e)`) у `Box` з розміром і `Svg` ширший за 4 096 хост відхиляє з усім деревом; `Svg` свого розміру — у `Box` з `flexShrink: 0` | [plugin-hooks-ui.md#p210](plugin-hooks-ui.md#p210) |
| 211 | Effort посеред ходу змінює навичка з полем `effort`, а не `turn.step` на результатах інструментів; кеш цілий; порядок джерел рівня субагента | [plugin-hooks-steps.md#p211](plugin-hooks-steps.md#p211) |
| 212 | Ліміти підписки: `$.session.usage().rateLimits` і `session.measure`, безкоштовно, після першої відповіді; відсотків моделі хост не показує, про ліміт каже лише на вичерпаному 5-годинному вікні | [plugin-hooks-steps.md#p212](plugin-hooks-steps.md#p212) |
| 213 | Промпт плагіна хост показує на місці повідомлення людини: закріплений заголовок ходу у VS Code, `last-prompt` і назва сесії в переліку; `isMeta` для `$.prompt.submit` немає | [plugin-hooks-commands.md#p213](plugin-hooks-commands.md#p213) |
| 214 | Після власного підсумку хост повертає відкриті навички вкладенням `invoked_skills` (довгу обрізає, зазвичай близько 20 000 символів, з приміткою про файл), і `Skill` такої навички тоді тексту не дає; після компактизації, яку відповів обробник плагіна, — ні, і тоді `Skill` тієї навички дає повний текст знову | [plugin-hooks-compaction.md#p214](plugin-hooks-compaction.md#p214) |
| 215 | `context` власної відповіді `tool.call` без `next()` і відповіді `tool.run` модель читає (`hook_additional_context`, `PostToolUse`); `$.session.messages()` у хуку виклику несе рядок виклику, що стоїть у поточній відповіді раніше (stream-json; рядок самого виклику — пункти 52, 182) | [plugin-hooks-context.md#p215](plugin-hooks-context.md#p215) |
| 216 | Хук мода запускає від'єднаний `claude -p` у теці іншого проєкту: моди машини, листи, рядок реєстру `sdk-cli`, розмова на диску й `--resume` | [plugin-hooks-messaging.md#p216](plugin-hooks-messaging.md#p216) |
| 217 | `-p --permission-prompts none`: `ask` ядра — відмова без діалогу, `deny` плагіна тримається й над `allow` named-values, `allow` виконує; `claude --bg` чекає людину | [plugin-hooks-messaging.md#p217](plugin-hooks-messaging.md#p217) |
| 218 | `crossSessionInbound`: `hold` після `session.receive`, `refuse` до нього; сповіщення хоста відкидає `{ drop }`; `$.settings.read` читає налаштування | [plugin-hooks-messaging.md#p218](plugin-hooks-messaging.md#p218) |
| 219 | Утримання листа: явне `hold` без діалогу й терміну, через клас режиму — діалог на 5 хв; слова чотирьох сповіщень; схвалений лист — промпт `peer`, який хук відкидає або доповнює | [plugin-hooks-messaging.md#p219](plugin-hooks-messaging.md#p219) |
| 220 | Власний промпт із `session.receive`; контекст результату повз плагін вище; named-values розгортає власне `$.session.send` плагіна; ліміт частоти 33; `entrypoint` реєстру | [plugin-hooks-messaging.md#p220](plugin-hooks-messaging.md#p220) |
| 221 | `-p`: `{ drop }` промпту запуску; `turn.complete` пише файли, запускає від'єднаний процес, несе `reason` і `answer`; установлений плагін над named-values; `isReadOnly` інструмента MCP; проба в окремому `HOME` | [plugin-hooks-messaging.md#p221](plugin-hooks-messaging.md#p221) |
| 222 | `$.process.run` з текстом від моделі (stdin чи argv) захисний плагін перевіряє як Bash і відхиляє: текст пишуть через `$.fs.write` | [plugin-hooks-dev.md#p222](plugin-hooks-dev.md#p222) |
| 223 | Інструмент плагіна відповідає зображенням: `content` з блоком `image` у `tool.run`; переживає правки context-editor і `--resume` | [plugin-hooks-views.md#p223](plugin-hooks-views.md#p223) |

## References

- Типи хоста: `.claude-plugin/types/claude-code/index.d.ts` у теці мода (або bundled-копія навички `plugin-authoring`).
- Задача й раунди рев'ю: `.dev_flow/tasks/task_C_CTX.md`.

## Structural events

- 2026-10-17 — поділ: 7760 слів > `full_read_limit` 4000; пункти 1–75 дослівно перенесено в `plugin-hooks-{api,commands,compaction,views,context}.md` з тими самими номерами (якорі `#p<N>`), тут лишились межі, поняття, покажчик (audit 2026-10-17, `claude-session-c265a77e`).
- 2026-12-01 — поділ `plugin-hooks-api.md` (4420 слів > `full_read_limit` 4000): пункти 31, 42, 56, 90, 96, 134 і з `plugin-hooks-ui.md` 132, 133, 135 — у новий [plugin-hooks-dev.md](plugin-hooks-dev.md); 127, 128 — з `plugin-hooks-messaging.md` у `plugin-hooks-commands.md`; номери й якорі збережено, рядки покажчика оновлено (audit skills 2026-12-01).
- 2026-12-22 — переліки номерів у вступах тематичних файлів і в `_index.yaml` прибрано: який пункт де лежить, каже лише таблиця [Pitfalls](#pitfalls) (audit 2026-12-22, `claude-session-02ede1f2`).
