# Task: Мод графічного показу в чаті й на панелі — концепт C_VIS, специфікація SP_VIS і план PL_VIS

> **Task ID:** `task_20261124_163414_visual-concept`
> **Created:** 2026-11-24 16:34
> **Last updated:** 2026-11-25 20:52
> **Status:** `in-progress`
> **Contributors:** `claude-session-a8d9cb89`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `implement` — мод `mods/visual`, план `docs/visual.plan.md` |
| **Pipeline phase** | `implement` |
| **Role style** | `formal` |
| **Stage** | `working` — мод context-editor щодня працює як керований плагін на машині розробника; зовнішніх користувачів немає |
| **Traceable ID** | `PL_VIS_P1` |

## Intent

- **Goal (why):** розробник просить (`/dev-flow concept`): «Вивід додаткової інформації у графічному представленні у контексті чату або на додатковій панелі. Додатково проаналізуй концепцію з проєкту https://github.com/thesysdev/openui». Відповіді агента в чаті — лише текст; схеми, SVG, графіки без мода показати не можна (спайк `docs/render_surfaces.spike.md`).
- **Target state:** концепт `docs/visual.concept.md` (C_VIS) проходить ворота Concept → Specification; рішення розробника записано; аналіз openui — `docs/ext_adoption/openui.{concept.md,md}`.
- **Expected result:** вхід для специфікації SP_VIS; без коду мода. Фаза spec (розробник: `/dev-flow spec для SP_VIS`, 2026-11-25): специфікація `docs/visual.sp.md` (SP_VIS) проходить ворота Specification → Plan; припущення DEC_01 і DEC_04 концепту перевірено наживо. Фаза plan (розробник: `/dev-flow plan`, 2026-11-25): план `docs/visual.plan.md` (PL_VIS) проходить ворота Plan → Code і погодження дизайну розробником. Фаза implement (розробник: `/dev-flow implement`, 2026-11-25): мод `mods/visual` за фазами PL_VIS; фаза 1 — каркас мода, константи §01_11, заглушка `show`, ввімкнення за DEC_02 і жива перевірка масштабу `Svg` (пункт навички).

## Subtasks

### Subtask: concept — C_VIS
> Author: `claude-session-a8d9cb89` — Created: 16:34 — Last updated: 2026-11-25 14:46 — Status: `done`

**Phase start:** ▶ concept · chat uk / docs uk · style deliberate · rules — (правил для `docs/**` у фазі concept немає; PROC-01 — для файлів задачі) · skills claude-code/plugin-hooks* (пункти 93–98 — 2.1.330/2.1.331), plugin-authoring 2.1.331 · tools — (інструменти dev-flow не засіяні) · stage working

**Goal:** концепт C_VIS з рішеннями розробника; аналіз openui як вхід.

**Progress:**
- [x] Аналіз openui (`adopt`, субагент): `docs/ext_adoption/openui.{concept.md,md}`, клон `ext_repos/openui/` @ `bb01b38`, рядок «Adoption notes» у `docs/_index.md`; висновки високої релевантності (потоковий контракт, порівняння з JSON) звірено з `spec/language.md` §4 і `benchmarks/README.md`.
- [x] Перевірка повторного використання: концептів малювання немає (C_CTX, C_FOLD, C_HELP — про контекст); код — лише проба `mods/ui-probe`; у `docs/ext_adoption/` — context-mode і token-economizer, не про інтерфейс. Новий концепт виправдано.
- [x] Глосарій: візуалізація, нотація, словник компонентів, перетворювач, поверхня, картка виклику, панель мода; неоднозначність «картка».
- [x] Інтерв'ю: DEC_01 «варіант B + додаткові інструменти конвертації візуальних компонентів, які представлені у високорівневому форматі в SVG»; DEC_02 «A — Картка + панель (Recommended)»; DEC_03 «З терміналом розберемося потім. Познач це як TODO» → `TD_20261124_165923_visual-terminal`; DEC_04 «A + C»; DEC_05 «A — Сам вирішує + на прохання (Recommended)»; DEC_06 (уточнення перетворювачів) «A, B, C».
- [x] Концепт `docs/visual.concept.md` (draft, 3.5 тис. слів), рядки в `docs/_index.md` (документ і префікс ID).
- [x] Ворота Concept → Specification: пройдено; два припущення з тригером перевірки на початку spec (DEC_01 — токени й помилки нотації; DEC_04 — подання запиту з натискання).
- [x] Звіт розробникові; перевірка mermaid розробником (унікальний блок у звіті): «Блок mermaid відображається як код».
- [x] Альтернатива «супутнє розширення VS Code» записана як відкрите C_VIS_DEC_11 (розробник: «3»), обмеження хоста в 1.2, `TD_20261125_080243_visual-companion` у реєстрі todos, ID у `docs/_index.md`.

**Next:** — (концепт закомічено `36108e1`; далі — підзадача spec)

**Activity:**
- 16:34 Аналіз openui делеговано субагенту (`adopt`, режим CREATE); головний контекст тим часом робить перевірку повторного використання.
- 16:37 Виправлено факт спайка: у бандлі вебв'ю VS Code 2.1.330/2.1.331 рендерера mermaid немає (0 збігів; KaTeX є) — «mermaid як діаграма» в Entry 1 і пастці 93 позначено виправленням; субагенту adopt надіслано поправку.
- 17:03 Субагент adopt — тертя: редактор контексту різав 5 великих виводів оболонки (джерело читав через `cat`/`sed`, а не Read); бриф ніс хибний факт про mermaid (виправлено посеред прогону); чи може модуль мода містити залежність npm — не встановлено.
- 17:03 Розробник попросив додатково перевірити mermaid у звичайній відповіді, «що не сплутати з нашими попередніми тестами»: знімок екрана 16:58 блоку не дістав (прокручено); у звіті — блок із вмістом, якого проба ніколи не малювала.
- 2026-11-25 08:00 Розробник: «Блок mermaid відображається як код» — виправлення спайка й пастки 93 підтверджено наживо (позначено в Entry 1, відкритому питанні спайка й пункті 93). Окремо з'ясовано: розширення Claude Code 2.1.331 не надає іншим розширенням точок підключення рендерерів (у `package.json` лише commands, configuration, jsonValidation, keybindings, menus, views, viewsContainers, walkthroughs; API не експортує) — у вебв'ю чату стороннє розширення нічого не намалює; супутнє розширення з власним webview — можлива альтернатива-поверхня для C_VIS, рішення розробника не прийнято.
- 2026-11-25 08:34 Проба `webview-probe` (варіант без розширення для DEC_11): мод + локальний сервер python3 + Simple Browser — розробник: «Відкрився зовнішній браузер. Все працює добре.», «У Simple Browser теж все працює нормально»; події сторінки → мод 2–48 мс, мод → сторінка через SSE, `prompt.submit` зі сторінки став ходом агента. Записано: спайк Entry 5, DEC_11 варіант D, пастка 99, todo.
- 2026-11-25 10:08 C_VIS_DEC_11 закрито варіантом D (розробник: «так»): сторінка з локального сервера мода — третє місце показу; концепт оновлено (огляд, 1.2, межі, 2.1, 2.2, 3.1, 3.2, 4.1–4.3, DEC_02, варіант C у DEC_03); `TD_20261125_080243_visual-companion` → dropped; мод-пробу `webview-probe` видалено (розробник: «так»); налаштування `workbench.externalUriOpeners` не додаємо (розробник: «ні»).
- 2026-11-25 14:46 Спільна рецензія з task_20261125_093011_session-view: раунд 1 standard FAIL (should), виправлено; раунд 2 confirm PASS.

### Subtask: spec — SP_VIS
> Author: `claude-session-a8d9cb89` — Created: 15:06 — Last updated: 2026-11-25 16:32 — Status: `done`

**Phase start:** ▶ spec · chat uk / docs uk · style deliberate · rules — (правил для `docs/**` у фазі spec немає; PROC-01 — для файлів задачі) · skills claude-code/plugin-hooks* (93–103, current 2.1.331), session-view/progress-view-evidence · tools — (`.dev_flow/tools/` немає) · stage working

**Goal:** специфікація SP_VIS за концептом C_VIS; спершу жива перевірка припущень DEC_01 (нотація проти SVG: токени, час, частка описів без помилок) і DEC_04 (подання запиту з натискання на панелі).

**Progress:**
- [x] Ворота Concept → Specification: C_VIS draft, рішення закриті, крім DEC_03 (відкрите з тригером); два припущення з перевіркою на початку spec.
- [x] Чернетка словника компонентів для проби (`.dev_flow/cache/live-test/vis-notation-probe/vocab.py`): без значень переліку в сигнатурах модель вигадувала `LR`, `dotted` — значення додано.
- [x] Проба DEC_01 (28 запусків, opus 5.5 і sonnet 5.5, п'ять видів): нотація — у 3–12 разів менше видимих токенів, ніж SVG, у opus з міркуванням — у 7–14 разів, час — у 3–7 разів коротший; 0 помилок перевірки в 20 описах, 1 із 20 — загублене ребро (сирота). Припущення підтверджено.
- [x] Проба DEC_04 (`submit-probe`, VS Code 2.1.331): кнопка в картці виклику — хід через 55 мс, на панелі — 122 мс; `prompt.fill` — чернетка в полі (розробник надіслав обидві). Пастка хоста 104. Проба видалена з dev-mods, копія в кеші.
- [x] Специфікація — набір з чотирьох файлів: `docs/visual.sp.md` (парасолька), `visual.notation.sp.md`, `visual.draw.sp.md`, `visual.places.sp.md`; рядки в `docs/_index.md` (документ і префікси ID), глосарій (Інструкція, Малюнок, Текстова альтернатива, Запит форми); концепт: DEC_01 і DEC_04 — «Verified».
- [x] Самоперевірка й ворота Specification → Plan: пройдено; рішення DEC_01–DEC_09 агента; відкрите DEC_03 концепту (термінал) успадковано з тригером.
- [x] Звіт розробникові; розробник обрав `/dev-flow plan` (рецензія специфікації — разом із планом).

**Next:** — (підзадача plan)

**Activity:**
- 15:13 Проба DEC_01: 28 прогонів `claude -p` (без інструментів, `--strict-mcp-config`); перші 2 описи потоку з вигаданими значеннями переліку (`LR`, `dotted`) — у сигнатури додано значення, далі 0 помилок.
- 15:20 Проба DEC_04: розробник натиснув кнопки на панелі й у картці; «те саме в картці під викликом — це де?» — картку довелося пояснити й викликати інструмент ще раз (картка першого виклику була вище в розмові).
- 15:34 Специфікація SP_VIS написана одразу набором із чотирьох файлів (парасолька 4,8 тис. слів, дочірні 1,9–2,6 тис.); перевірка посилань-якорів — 0 зламаних.

### Subtask: plan — PL_VIS
> Author: `claude-session-a8d9cb89` — Created: 16:32 — Last updated: 2026-11-25 17:14 — Status: `done`

**Phase start:** ▶ plan · chat uk / docs uk · style deliberate · rules structure (STRUCT-01, STRUCT-02, STRUCT-03), concurrency (CONC-01, CONC-02), error-handling (ERR-01) — для `mods/*/hooks/**` у фазах коду, план їх називає; PROC-01 — для файлів задачі · skills claude-code/plugin-hooks, plugin-hooks-ui, plugin-hooks-api (current, 2.1.331) · tools — (`.dev_flow/tools/` немає) · stage working

**Goal:** план PL_VIS за набором SP_VIS: фази з технологіями, шляхами й переліком перевірок; погодження дизайну розробником перед кодом.

**Progress:**
- [x] Ворота Specification → Plan: пройдено наприкінці spec, специфікація відтоді не змінювалась.
- [x] Факти хоста для технологій (типи 2.1.331, reference plugin-authoring): модуль імпортує файли плагіна `.ts`/`.js`/`.mjs` як ES-модулі; `crypto.subtle`, `crypto.getRandomValues`; `$.process.run` з `timeoutMs`; `$.fs` — лише read, write, list, exists, stat (тека й перейменування — через `sh`); тести без fs; маркетплейс-тека читається на місці, `/reload-plugins` бере зміни.
- [x] Відбір фікстур OpenUI 1.0 за підмножиною: 15 кандидатів (grammar 5, streaming 2, errors 8), остаточно — генератор у фазі 2.
- [x] План `docs/visual.plan.md` (draft, 10 фаз, 4,5 тис. слів): рішення DEC_01, DEC_03, DEC_04 агента, DEC_02 — питання розробникові; рядки в `docs/_index.md`; посилання-якорі — 0 зламаних, усі розділи SP_VIS мають фазу.
- [x] Ворота Plan → Code: покриття, технології з обґрунтуванням, залежності фаз, поле Verify у кожній фазі; DEC_02 `proposed`.
- [x] Design sign-off — DEC_02 «Рівень користувача (Recommended)»; план PL_VIS погоджено («Так, спершу рецензія (Recommended)»): рішення агента DEC_01, DEC_03, DEC_04 без заперечень.
- [x] Рецензія, раунд 1 (standard, full): FAIL — must M1 (PageSnapshot і PageEvent без таблиць полів), M2 (ключ форми), M3 (правила `null`, кореня й порівняння фікстур проти OpenUI); виправлено разом із should S1–S8 і частиною prefer.
- [x] Рецензія, раунд 2 (standard, full, delta): WARNINGS — M1–M3 закрито; 11 should і 5 prefer виправлено, перевірка застосування — раунд 3 confirm у головному контексті.
- [x] Погодження коміту: розробник — «Ок».

**Next:** — (специфікацію й план закомічено; далі — підзадача implement, фаза 1 PL_VIS)

**Activity:**
- 16:32 План: розкладку графів пишемо самі за §02_08 (DEC_01), бо збірки dagre/elkjs під ES-модуль хоста не перевірено; повернення — тригер у беклозі.
- 16:55 Рецензія, раунд 1: 3 must у специфікації (структури сторінки без типів, ключ форми, відхилення від правил OpenUI для `null` і кореня), 8 should; H1 прийнято як SP_VIS_DEC_10 (`export` на `tool.run`), H2 — у TODO аудиту безпеки. Тертя рецензента: великі виводи Bash обрізав context-editor (зайві Read); у брифі не названо фікстури `entry/`.
- 17:10 Рецензія, раунд 2: must закрито; виправлено N1–N16 (рядок стану й `seq` сторінки, ключі, шлях вузла, відмови `show`, `.catch` для `export`, сценарій дозволу); `grammar/006` відкинуто; обмежені режими перетворювачів — у TODO аудиту безпеки. Тертя рецензента: дельта 744 рядки понад межу Read, пункти раунду 1 у брифі лише мітками.

### Subtask: implement — PL_VIS, фаза 1
> Author: `claude-session-a8d9cb89` — Created: 18:45 — Last updated: 2026-11-25 20:52 — Status: `done`

**Phase start:** ▶ implement · chat uk / docs uk · style formal · rules structure (STRUCT-01…04), concurrency (CONC-01, CONC-02), error-handling (ERR-01) для `mods/*/hooks/**`; PROC-01 для файлів задачі · skills claude-code/plugin-hooks, plugin-hooks-ui, plugin-hooks-api (current, 2.1.331) · tools — (`.dev_flow/tools/` немає) · stage working

**Goal:** фаза 1 PL_VIS — каркас мода `mods/visual` (маніфест, константи §01_11, заглушка `show`, запис у маркетплейсі, ввімкнення за DEC_02) і жива перевірка, як VS Code вписує широкий `Svg` (§02_11).

**Progress:**
- [x] Ворота Plan → Code: погодження дизайну — у підзадачі plan; фаза 1 має `Verify:`; Intent перечитано; досяжність — нові файли й один рядок маркетплейсу, викликачів немає; точка відновлення — git (`.claude-plugin/marketplace.json` закомічено).
- [x] Файли: `mods/visual/.claude-plugin/plugin.json`, `hooks/hooks.json`, `hooks/constants.ts` (усі константи §01_11 і VOCAB_VERSION), `hooks/register.tsx` (заглушка `show`: чотири лінійки 720/1400 одиниць з `width` і без, картка `ToolUse` і панель `visual`), `tsconfig.json`; запис `visual` у `.claude-plugin/marketplace.json`.
- [x] `claude plugin validate mods/visual`: пройдено, `error TS` — 0 (попередження каталогу: LICENSE, іконка); `tsc` з типами 2.1.331 — без помилок.
- [x] Ввімкнення `visual@claudemods` на рівні користувача (DEC_02) і `/reload-plugins` у VS Code — розробник: «1, 2 виконав»; `claude plugin list`: `Read from: mods/visual`, `Scope: user`, enabled.
- [x] Жива перевірка масштабу `Svg` (розширення 2.1.332): малюнок цілий у картці й на панелі; з `width` — не ширше за `width`, без — на всю ширину місця (розробник: «1 - вужче. Інші - на всю ширину»; панель — знімок вікна). Пункт навички plugin-hooks 105 (`plugin-hooks-ui.md#p105`); §02_11 у `docs/visual.draw.sp.md` — факт замість «не перевірено», контракт без змін; рядок у Changelog SP_VIS.
- [x] Рецензія чистого контексту, раунд 1 (standard, full): PASS, 0 must; should/prefer R1–R10 (усі deferrable за `peripheral`) виправлено до коміту, крім R8 — перенесено в нотатки фази 7 плану (заглушку замінить картка); раунд 2 — confirm у головному контексті.
- [x] Ввімкнення на рівні користувача поводилось як у reference plugin-authoring (маркетплейс-тека читається на місці, `/reload-plugins` підхопив інструмент) — пункт у `plugin-hooks-commands` не потрібен (умовний пункт Required Knowledge плану).
- [x] Погодження коміту: розробник — `/dev-flow commit`.

**Deviations:** (1) заглушка малює чотири лінійки замість двох тестових SVG (Verify фази 1) — 720 і 1400 одиниць, кожна з пропом `width` і без: поведінка без пропа відрізнялась від типів; (2) нотатка плану «Вміщення лишається для експорту й сторінки» — «Вміщення» лишається для всіх місць (один SVG, сталий `width`; хост не має межі масштабу), нотатку фази 1 доповнено результатом.

**Next:** — (фазу 1 закомічено; далі — підзадача implement, фаза 2 PL_VIS: нотація)

**Activity:**
- 18:45 Сесія VS Code працює на розширенні 2.1.332 (`/proc/$PPID/exe`), план писано під 2.1.331; типи для `tsc` — 2.1.331 (теки 2.1.332 у `bundled-skills` немає). Знахідку масштабу записати з версією 2.1.332.
- 18:45 `claude plugin install visual@claudemods --scope user` заблокував класифікатор автоматичного режиму (зміна `~/.claude/settings.json`); копія налаштувань не знадобилась — команда не виконалась. Ввімкнення — розробником.
- 19:06 Жива перевірка: знімок вікна VS Code без виведення наперед — `xdotool search --name` + `import -window` (KWin з композитингом знімає закрите вікно); під час ходу агента чат прокручується донизу, тож картку вище в історії оцінив розробник (записано в п. 105). Тестів у фазі 1 немає: логіки немає (константи й заглушка) — Test `unobserved`, причина — фаза без логіки; Verify фази — `validate`, `tsc` і жива перевірка.
- 19:16 Рецензія, раунд 1: PASS; виправлено R1 (абзац §02_11 і п. 105 — хост стискає без межі, мод межі в картці не задає), R2–R7, R9, R10. Невиконане: проба можливостей context-editor (`claude -p`) тепер теж вантажить `visual` рівня користувача — мод не чіпає `session.compact` і `prompt.attachment`, ризик низький, перевірка — при наступному запуску проби. Тертя рецензента: context-editor обрізав виводи Bash із `reviewer.ai.md` і `visual.plan.md` (перечитував частинами); у брифі не сказано, що `vis-p1` немає в `.dev_flow/cache/_index.yaml`; знімок показує картку частково.
- 20:52 Після рецензії додано, без окремого раунду (сказано на погодженні коміту; коду мода не змінює): розділ «Working as a subagent» у `CLAUDE.md` — субагент читає файли через `Read`, бо context-editor обрізає великий вивід Bash (усуває тертя рецензента); абзац фактів із коду вебв'ю 2.1.332 у п. 105 (зображення в `Markdown` → текст `alt`, таблиця прокручується вбік, `Box overflowX` обрізає; наживо не перевірено).

## Coordination Notes

## Blocking Issues

{No blockers yet.}

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Spike | `docs/render_surfaces.spike.md` | що малює кожна поверхня, альтернативи 1–14, висновок — `claude-session-a8d9cb89` |
| Skill | `.dev_flow/skills/claude-code/plugin-hooks-api.md` #p93–#p98 | пастки хоста для малювання модом — `claude-session-a8d9cb89` |
| Task | `task_20261124_141842_render-probe` | спайк, з якого виходить концепт (рецензія й коміт ще попереду) — `claude-session-a8d9cb89` |

## Shared Activity Log

## Review Rounds

| Round | Snapshot (baseline) | Level | Mode | Scope | Result | Carry-over |
|-------|---------------------|-------|------|-------|--------|------------|
| 1 | `85c310b6d8ebf8f155447b01399d758dff1e56f3` | standard — новий набір специфікації й план, лише документи | full | full | FAIL | M1 must, recurrence 1: знімок сторінки й PageEvent без типів (`visual.places.sp.md` §02_15) — fix: таблиці полів PageSnapshot (з VisView і ControlView: kind, ключ форми, title, fields[{kind,name,label,placeholder?,options?,value}], submit, options) і PageEvent (рядок на варіант, типи полів, формат `key`) у §01 places, ID у `docs/_index.md`; M2 must, recurrence 1: у форми немає ключа, хоча на нього посилаються ViewState.values, ViewState.sent, `pending`, `state.sent`, ключ Input і PageEvent `form`, а роздільники ключів різні — fix: ключ форми з ControlRef.path (§01_08) і ключ Choices, ужиті в ViewState.values (`<ключ>/<поле>`), ViewState.sent, ключі `pending`, Input і PageEvent `form`, одна граматика всіх ключів елементів; M3 must, recurrence 1: §02_05 суперечить фікстурам OpenUI і TOOL_TEXT — fix: (1) явний `null` елементом списку лишається й нічого не малює, без помилки; (2) `null` у необов'язковому аргументі — відсутній, діє типове, без помилки; (3) `root`, чиє значення не компонент, — фатальна `no-root` без запасного кореня, сироти повідомляються; (4) §05_05: `unresolved-reference` і `orphan` порівнюються з множинами `unresolved`/`orphans` і не входять до мультимножини `errors`, план (фаза 2) на це посилається |
| 2 | `99e30897cd4f00b67c8047cee5daaf6f62328c97` | standard — повтор після must | full | delta ∪ carry-over | WARNINGS | — (M1–M3 закрито; should/prefer N1–N16 виправлено поза циклом, перевірка — раунд 3 confirm) |
| 3 | робоче дерево після виправлень N1–N16 | — | confirm (головний контекст) | виправлення раунду 2 | PASS | — (кожне виправлення знайдено за його текстом; якорі — 0 зламаних; `<форма>`, `<id8>-` і `/submit` у ключах — 0) |
| 1 (implement, фаза 1) | `d7b9d67f820d9c50e6af59d41df8e8e7ca462782` | standard — нові сутності: мод `mods/visual`, модуль констант за таблицею §01_11, запис маркетплейсу (фаза 1 PL_VIS) | full | full | PASS | — (R1–R10 should/prefer, deferrable; виправлено до коміту, R8 — у нотатки фази 7) |
| 2 (implement, фаза 1) | робоче дерево після виправлень R1–R10 | — | confirm (головний контекст) | виправлення раунду 1 | PASS | — (кожне виправлення знайдено в дельті; `validate` — 0 `error TS`; R8 — у нотатках фази 7) |
