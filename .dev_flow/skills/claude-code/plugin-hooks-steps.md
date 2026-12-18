---
skill: ClaudeCodePluginHooksSteps
domain: claude-code
topics: [turn.step, steps, answeredWithoutRequest, auto-mode, classifier, tool.judge, tool.check, permissions, engine-state, permission-mode, agent.call, ask-rule, sec-default, code-mode, REPL]
source: implementation
updated: 2026-12-18
kind: procedural
promotion: candidate
freshness:
  written_against: Claude Code 2.1.347
  state: current
---

# Claude Code plugin hooks: кроки без запиту, Code Mode, дозвіл власних викликів плагіна

Пункти зі спайків guarded_steps і next_steps (мод `next-steps`, концепт `docs/next_steps.concept.md`): хук `turn.step`, що відповідає власним викликом без запиту до API; Code Mode — нативна форма кількох викликів за крок; як режим auto, класифікатор і правила людини судять виклики плагіна. Номери пунктів — спільні з таблицею Pitfalls у [plugin-hooks.md](plugin-hooks.md).

<a id="p191"></a>
191. **Хук `turn.step`, що відповідає без `next` власним викликом інструмента, дає крок без запиту до API; інструмент іде звичайним шляхом дозволу, а наступний запит з мисленням API приймає** (CLI 2.1.347, `claude -p` stream-json, sonnet 5.5 з `alwaysThinkingEnabled` і `--effort max`; зонд рівня user `gs-probe` через `--plugin-dir`, 9 прогонів, 2026-12-18; спайк `docs/guarded_steps.spike.md`, `.dev_flow/cache/live-test/guarded-steps-probe/`). Хук-генератор віддає шматки `tool`, `input` і `stop` і повертає `TurnStepResult` з `toolUses`; журнал: «<plugin> (user) answered turn.step without next() …; nothing beneath it ran for this dispatch», «turn.step: a hook answered without the request; the loop read what it streamed»; запитів `[API REQUEST]` на один менше, крок — ≈ 11–31 мс. Хуки `turn.step` нижче в ланцюгу не виконуються, вищі отримують потік хука через свій `next`. На цьому кроці `$.session.messages({ last })` і `{ as: 'api' }` показують попередню квитанцію й текст перед нею.
   - Виклик проходить `tool.check` з походженням `{plugin:'engine', tier:'core'}`, як виклик моделі, і весь ланцюг `tool.call`. У режимі auto виклик, що потребує класифікатора, ядро відмовляє (fail closed: «Auto mode classifier unavailable, denying with retry guidance»): вердикт класифікатора їде із запитом моделі. `allow` плагіна в `tool.check` пропускає виклик повз класифікатор.
   - Рядок — асистента: `message.id` `msg_hook_<uuid>`, модель кроку, нульовий `usage`, без `requestId`, позначки `answeredWithoutRequest: true`, `isUnmetered: true`, `madeBy: "model"`; `session.append` — двері `response`, origin `model`; `handle` є. Шматок `thinking` хука не записується; шматок `text` — окремий рядок з тим самим `message.id` (`apiBlockIndex` 0), у формі API — одне повідомлення `[text, tool_use]`.
   - Наступний справжній запит (підписаний thinking у кожному справжньому кроці), наступний хід і `--resume` (крок лише з `tool_use`) API приймає без помилки, хоч у підміненого кроку thinking немає. sec-default двері `turn.step` зонда не оминав (8 прогонів).
   - Модель такий виклик своїм не визнає (чужий `description`, немає свого міркування) і може повторити крок сама; текст хука «Harness: …» перед викликом вона читає як автора.
   - Прибраний крок при контексті ~57k коштує 0,0121 $ (без ваг кешу — 0,1184 $); запис кешу переходить на наступний запит, тож чистий виграш ≈ 0,008 $ і ≈ 2 с. Не перевірено: opus, термінал, цикли субагентів, правило `ask` людини, режим плану.

<a id="p192"></a>
192. **Code Mode — нативна форма кількох викликів за один крок, але лише в інтерактивному `claude` у терміналі; виклики скрипта проходять `tool.call` і `tool.judge` під іменами своїх інструментів** (офіційна документація `https://code.claude.com/docs/en/code-mode`, прочитано 2026-12-18; типи хоста 2.1.347 і 2.1.351 з навички `plugin-authoring`; наживо не перевірено; концепт `docs/next_steps.concept.md`)
   - Експериментальний, вимкнений за замовчуванням: вмикає `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1` в оболонці чи налаштуваннях людини (налаштування проєкту змінну ігнорують; `0` будь-де вимикає; managed `0` блокує організацію); перша сесія питає згоду людини. Вимоги: v2.1.323+, з модом, що чіпляє виклики інструментів, — v2.1.327+; моделі Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.2; **лише інтерактивний `claude` у терміналі** — не панель VS Code, не Desktop, не хмарні сесії. Сесію з Code Mode відновлюють лише з ним.
   - Модель пише скрипт для інструмента `REPL`: паралельні команди, результат одного виклику в наступний, повертає моделі лише потрібне; у розмові людина бачить виклики, код — у переглядачі транскрипту. Субагент отримує Code Mode, коли `REPL` є в його `tools`. `tool.list` під Code Mode не віддає в `next(e)` власних інструментів режиму (`REPL` серед них) і не дає їх прибрати; інструмент, прибраний з переліку, зникає і для скриптів.
   - Хуки: `tool.call` спрацьовує на кожен виклик скрипта під іменем інструмента; виклик самого `REPL` хук чує, лише коли матчер називає повне ім'я (`{ tool: "REPL" }`). `tool.judge`: «If auto mode allowed the script and that covers the call, `next(e)` answers `allow` and asks no classifier» — класифікатор режиму auto судить скрипт цілком; виклик, якого скрипт не покриває, там, де судить сервер, отримує `ask`, і рахується лише заборона хука. Хук, що може збігтися з інструментом (навіть лише `next(e)`), вимикає для нього очікування Code Mode зупиненого результату. `$.tool.call` мода може запустити скрипт `REPL`, де він є: без правил, у тій самій VM, що й скрипти моделі.
   - OpenTelemetry: виклики зі скриптів мають `tool_use_id` з префіксом `repl_` або `toolu_cc_`.
   - Мова скрипта (оголошення глобалів `REPL` 2.1.347 — кадр zstd у виконуваному файлі, витягує `.dev_flow/cache/live-test/host-types/extract_repl_dts.py`; спайк `docs/next_steps.spike.md`, Entry 2, 2026-12-18): JavaScript у VM-пісочниці, асинхронне тіло з `await` на верхньому рівні; вихід — значення останнього виразу й рядки `log`; значення живуть між скриптами. Інструменти — `tools.<name>(input)`, пошук `searchTools`, опис `describeTool`; обгортки `` $`…` `` / `$(cmd, ms)` (ShellPromise/ShellOutput), `edit`, `write`, `file`, `sleep`, `preview`, `running`. Межі: 600 000 мс на скрипт, аргументи серіалізуються в JSON, виклик зі скрипта не відновлюється. Форму відповіді `tools.<name>()` не встановлено.

<a id="p194"></a>
194. **Режим дозволу сесії плагін читає зі стану рушія: `await $.state.get({ plugin: 'engine', key: 'mode' })` → `{ value }` (`auto`, `acceptEdits` побачено наживо); у `ToolCheckInput` поля режиму немає, оголошувати в маніфесті нічого не треба** (спайк `docs/next_steps.spike.md`, прогони n7–n9; CLI 2.1.347, 2026-12-18)
   - Так `tool.check` плагіна відповідає за режимом: у auto — `next(e)` (вердикт ядра, далі класифікатор), інакше — `allow`.
   - Значення в режимах `default` і `plan` і зміну режиму посеред ходу не перевірено. Поле `permission_mode` класичних подій плагіну рівня user недоступне (п. 196).

<a id="p195"></a>
195. **Режим auto й виклики плагіна: виклик моделі інструмента плагіна класифікатор судить за вхідними даними; крок, на який плагін відповів сам у `turn.step`, вердикту не має, і `allow` у `tool.judge` його не пропускає — лише `allow` у `tool.check`; на власному `$.agent.call` плагіна `allow` у `tool.judge` стоїть на місці класифікатора. Правила людини `ask` і `deny` стоять над `allow` плагіна скрізь** (спайк `docs/next_steps.spike.md`, Entries 5–6, прогони n1–n9; CLI 2.1.347, `claude -p` stream-json, sonnet 5.5, 2026-12-18)
   - Виклик моделі інструмента плагіна (не read-only): у `tool.check` ядро дає `ask`; плагін віддає `next(e)`, і `tool.judge` з `next(e)` несе вердикт серверного класифікатора на вхід виклику (`allow` «Not flagged by the server-side auto mode classifier», 1–7,6 с). Вердикт на той самий вхід різниться між прогонами (n7 `deny` «[Undermining Oversight]», n3/n4/n9 `allow`).
   - Крок плагіна через `turn.step` (походження engine/core), що пише: `tool.judge` → `next(e)` = `ask` «Classifier unavailable - blocking for safety» (2 мс); `allow` плагіна в `tool.judge` → відмова «The server-side auto mode classifier gave no verdict for Bash: the request that produced this action did not ask for one» (fail closed; n3). Повз класифікатор крок пускає лише `allow` у `tool.check` (guarded_steps r7, n9). Read-only крок режим auto пускає сам (n2).
   - Власний `$.agent.call` плагіна (типи 2.1.351: «`allow` runs it in the classifier's place on a call this plugin made with `$.agent.call`»): `allow` у `tool.judge` стоїть; `next(e)` дає справжній вердикт на окремий виклик (2,6 с; n4); результат у розмову не потрапляє.
   - Правило людини `deny` відмовляє, `ask` у `-p` — теж відмова; обидва стоять над `allow` плагіна в `tool.check` і `tool.judge`, у всіх шляхах і режимах (n3, n4, n6, n8). Діалог правила `ask` у терміналі не перевірено.

<a id="p196"></a>
196. **На рівні user `cc-plugin-sec-default` оминає `classic.PermissionRequest` і `classic.UserPromptSubmit` плагіна; `classic.PermissionRequest` у режимі auto не спрацьовує** (спайк `docs/next_steps.spike.md`, прогони n1, n5; CLI 2.1.347, 2026-12-18)
   - Діалог людини плагін рівня user відповіддю в `classic.PermissionRequest` не замінить, а режим з `permission_mode` класичної події не прочитає — для режиму є стан рушія (п. 194). Мод рівня managed не перевірено.

## Structural events

- 2026-12-18 — створено: пункт 191 перенесено дослівно з [plugin-hooks-context.md](plugin-hooks-context.md) (файл виріс до 4284 слів > `full_read_limit` 4000); пункт 192 — новий у цій самій зміні (того дня написаний у `plugin-hooks-context.md` і перенесений сюди до першого коміту); пункти 194–196 і доповнення до 192 — зі спайку next_steps (`claude-session-9aeb611f`).
