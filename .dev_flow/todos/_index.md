<!-- Instantiated as `.dev_flow/todos/_index.md`; relative links below resolve from that directory. -->

# Todos Register

Відкладена робота, зафіксована `/dev-flow todo`, коли області ще не володіє жоден план (інакше пункт іде в `## Backlog` плану). Запис — заготовка: виконання через `/dev-flow do <опис>` заново робить повний аналіз і ставить `promoted`. Реєстр доглядає `audit`.

## Conventions

- **ID:** `TD_<YYYYMMDD_HHMMSS>_<slug>`; не змінюється.
- **Status:** `candidate` → `promoted` / `dropped`; `queued` (чекає на задачу), `contested` (незійдена знахідка рецензії) → `promoted` / `dropped` лише явно з причиною.
- **Return trigger:** дата, подія, завершення задачі, наступна зміна файлу-власника або частота перегляду; без «потім».
- **Suggested phase:** куди веде підхоплення (`fix` / `implement` / `spec` / …).
- Важкі нотатки — у сусідній `<ID>.md`.

## Register

| ID | Description | Scope | Phase | Trigger | Status |
|----|-------------|-------|-------|---------|--------|
| TD_20261124_165923_visual-terminal | Показ візуалізацій C_VIS у терміналі (рішення C_VIS_DEC_03) | Standard | concept | після верифікації першого плану C_VIS (частина VS Code) — до наступного планування | candidate |
| TD_20261125_080243_visual-companion | Супутнє розширення VS Code як ще одна поверхня C_VIS (рішення C_VIS_DEC_11) | Architectural | concept | після верифікації першого плану C_VIS (частина VS Code), разом із TD_20261124_165923_visual-terminal; раніше — якщо власна розкладка діаграм виявиться непропорційно дорогою або знадобляться натискання всередині схеми | dropped |
| TD_20261125_095218_session-view-lan | Сторінка представлення сесії з локальної мережі (C_SESS_DEC_04); захист — після аудиту безпеки TD_20261125_140833_session-view-security | Architectural | spec | перша потреба показати сторінку з іншого пристрою після того, як перший план SP_SESS перевірено на цій машині | candidate |
| TD_20261125_140833_session-view-security | Аудит безпеки представлення сесії й сторінки C_VIS після робочого прототипу: привілеї підключень, прив'язка до хоста, код підтвердження, ізоляція скриптів секцій, обмеження частоти запитів, токен сторінки C_VIS в аргументах процесу сервера, перетворювачі `show` в обмежених режимах (C_SESS_DEC_03, DEC_16; SP_VIS §02_09, §02_15) | Architectural | audit | є робочий прототип сторінки представлення сесії | candidate |
| TD_20261126_112039_phase-start-card-gaps | Рекомендації супровідникові dev-flow: 12 незакріплених поведінок картки `phase-start` v2, прогалини засіву без todo, оболонка в брифі ([повідомлення](TD_20261126_112039_phase-start-card-gaps.md)) | Standard | fix (репозиторій dev-flow) | коміт картки `phase-start` v3 у dev-flow → `/dev-flow audit tools` (перезасів відкладено 2026-11-26) | promoted |
| TD_20261201_132147_phase-start-card-v3 | Рекомендації супровідникові dev-flow: картка `phase-start` v3 — дві блокувальні знахідки рецензії (нелокальний `upstream` поза `effects.network`; ключі злиття YAML), мінімум git, зразок без входу підміни мережі, відкритий 3.3, 14 прогалин засіву ([повідомлення](TD_20261201_132147_phase-start-card-v3.md)) | Standard | fix (репозиторій dev-flow) | наступна версія картки `phase-start` (v4) → `/dev-flow audit tools` | candidate |
| TD_20261203_165141_task-file-times | Рекомендація супровідникові dev-flow: час у файлах задач (Activity, `Last updated`, рядок старту фази, тривалості run-map) ставить інструмент, а не агент; пара на сторінці «Сесія» — `TD_20261203_165141_stage-times` у backlog PL_SESS | Standard | fix (репозиторій dev-flow) | наступна версія навички dev-flow з інструментом часу або картка `phase-start` v4 → `/dev-flow audit tools`; раніше — третій випадок вигаданого часу в задачі ClaudeMods (тоді — пропозиція проєктного хука) | candidate |
| TD_20261212_102209_named-values-security | Аудит безпеки мода іменованих значень C_NVAL після прототипу: звуження власного allow мода, дозволені призначення секрету, права теки й файлів просторів, маскування перетворених і похідних значень, значення в класичних хуках і подіях SDK, ін'єкція через вміст значення, шифрування файлів просторів | Architectural | audit | основний функціонал мода `mods/named-values` працює стабільно | candidate |
| TD_20261212_111839_named-values-required | Декларація потрібних іменованих значень у визначенні субагента чи скілу (як `requires_vars` ролі C_VAR_AI_DSL): мод під час запуску називає відсутні імена | Standard | plan (беклог PL_NVAL) | пишеться план PL_NVAL | promoted |
| TD_20261212_171051_named-values-round9 | Знахідки рецензії SP_NVAL і PL_NVAL, раунд 9: правило замка «без вкладення», `share` у той самий простір, `share` із RUNTIME, примітка в WriteRules, причина без `$.store`, права кореня теки, Verify «Покинуте резервування», оцінки слів кроку A, NoteUsed для перенесеного прихованого | Standard | spec (крок A фази 1 PL_NVAL) | SP_NVAL поділено (крок A фази 1 PL_NVAL виконано) | promoted |
| TD_20261212_174135_named-values-round10 | Знахідки рецензії поділу SP_NVAL, раунд 10: `used` і копія `share`, `share` з `move` прихованого значення людини, `NV_LOCKED` після виклику, NoteUsed раз на операцію, `$.state` у причині, рядок фази 3 | Standard | spec (крок C фази 1 PL_NVAL) | крок C фази 1 PL_NVAL: результати проби правлять SP_NVAL | promoted |
| TD_20261212_191315_named-values-round12 | Знахідки рецензії кроку C фази 1 PL_NVAL, раунд 12: винятки режиму плану й інструментів людини в Goal і DEC_02, документація мода для меж маскування (`README.md`), рядок §05_04 без перезавантаження, нотатка фази 3 про NoteUsed, рядок навички про allow мода, Release у `.catch` у §04_02 | Standard | spec / plan (фаза 2 PL_NVAL) | починається фаза 2 PL_NVAL або наступна змістовна правка C_NVAL, SP_NVAL чи PL_NVAL | candidate |
| TD_20261212_160934_named-values-spec-backlog | Беклог PL_NVAL: рекомендаційні знахідки рецензії SP_NVAL, раунд 7 (замок сесії в `share`, залишок `retired` після зняття `hidden`, межа виводу джерела, три уточнення §04_02/§05_04/changelog) | Standard | spec (беклог PL_NVAL) | пишеться план PL_NVAL | promoted |

## Entries

### TD_20261124_165923_visual-terminal — Показ візуалізацій C_VIS у терміналі

> **Status:** candidate — **Created:** 2026-11-24

- **Idea:** вирішити, що мод графічного показу малює в терміналі, де хост не малює SVG: текстові відповідники видів (таблиці, дерева й прості схеми псевдографікою, графіки блоковими символами, растр із символів для SVG) чи лише опис і шлях до файлу. Розробник у фазі concept: «З терміналом розберемося потім. Познач це як TODO».
- **Relevant docs:** [C_VIS](../../docs/visual.concept.md) (DEC_03, відкрите), спайк [render_surfaces](../../docs/render_surfaces.spike.md) (Entry 2 — що малює термінал), пастка хоста 94 (`.dev_flow/skills/claude-code/plugin-hooks-ui.md#p94`)
- **Feasibility (at capture):** feasible — термінал малює `Markdown` (таблиці псевдографікою), `Raster`, `Code`; `Svg` — ні; `Image` — лише kitty, Ghostty, iTerm2 3.5+ (розробник — Konsole).
- **Scope / suggested phase:** Standard — `concept` (закрити C_VIS_DEC_03), далі `spec`
- **Context snapshot:** до рішення мод на поверхні без малювання виду показує текстову альтернативу візуалізації (правило деградації C_VIS); `rsvg-convert` і `magick` на машині є, `mmdc`/`dot` — ні; підписи схем у растрі з символів нечитабельні.
- **Return trigger:** після верифікації першого плану C_VIS (частина VS Code) — до наступного планування.

### TD_20261125_080243_visual-companion — Супутнє розширення VS Code як ще одна поверхня C_VIS

> **Status:** dropped — **Created:** 2026-11-25 — **Dropped:** 2026-11-25: C_VIS_DEC_11 закрито варіантом D (сторінка з локального сервера мода, без розширення); розробник: «так». Супутнє розширення (варіант B) відхилено.

- **Idea:** власне розширення VS Code з webview (вкладка редактора або бічна панель, скрипти увімкнено) малює візуалізації C_VIS довільним HTML/JS — mermaid, Graphviz, D3, натискання на вузли; мод передає опис через теку, за якою стежить розширення, або локальний HTTP, натискання вертаються тим самим шляхом. Розробник обрав записати альтернативу; рішення не прийнято.
- **Relevant docs:** [C_VIS](../../docs/visual.concept.md) (DEC_11, відкрите; обмеження хоста в 1.2), спайк [render_surfaces](../../docs/render_surfaces.spike.md) (Entry 4 — аналоги, #106767)
- **Feasibility (at capture):** feasible поза розмовою; у розмові — ні: розширення Claude Code 2.1.331 у `package.json` має лише commands, configuration, jsonValidation, keybindings, menus, views, viewsContainers, walkthroughs, API не експортує. Канал мод ↔ розширення не перевірено.
- **Scope / suggested phase:** Architectural — `concept` (закрити C_VIS_DEC_11), за потреби `research` (проба каналу), далі `spec`
- **Context snapshot:** 2026-11-25: варіант без розширення (локальний сервер мода + Simple Browser, C_VIS_DEC_11 D) перевірено наживо — спайк render_surfaces Entry 5. Другий компонент ставиться окремо (`.vsix` або Open VSX), працює лише у VS Code; малюнок поза потоком розмови; експорт у файл (C_VIS_DEC_06) уже дає ручний варіант без розширення.
- **Return trigger:** після верифікації першого плану C_VIS (частина VS Code), разом із TD_20261124_165923_visual-terminal; раніше — якщо власна розкладка діаграм виявиться непропорційно дорогою або знадобляться натискання всередині схеми.

### TD_20261125_140833_session-view-security — Аудит безпеки представлення сесії після прототипу

> **Status:** candidate — **Created:** 2026-11-25

- **Idea:** коли сторінка представлення сесії (і сторінка C_VIS) запрацює, перевірити й спроєктувати захист: привілеї окремих підключень і прив'язку до хоста, код підтвердження з головної сесії (вимога розробника в C_SESS_DEC_03), ізоляцію скриптів секцій від решти сторінки й токена (C_SESS_DEC_16), обмеження довжини й частоти запитів, підробку вигляду сторінки. Розробник: «Виключи режим параної. Коли буде робочий прототип, тоді зробимо аудит по безпеці.»
- **Relevant docs:** [C_SESS](../../docs/session_view.concept.md) (3.6, DEC_03, DEC_16), [C_VIS](../../docs/visual.concept.md) (DEC_11 D — сторінка з локального сервера), спайк [render_surfaces](../../docs/render_surfaces.spike.md) (Entry 4 — MCP Apps: HTML у пісочниці; Entry 5 — сторінка в Simple Browser)
- **Feasibility (at capture):** feasible; не перевірено, чи працює вкладений ізольований фрейм (sandbox без same-origin, CSP без мережі) у Simple Browser VS Code.
- **Scope / suggested phase:** Architectural — `audit` прототипу, за потреби `concept`/`spec` для змін
- **Context snapshot:** у прототипі — сервер лише на цій машині, секретний токен в адресі, рамка зовнішнього запиту для агента, рівень сесії від людини, вибір лише із запропонованих варіантів; більше нічого. Мережа — TD_20261125_095218_session-view-lan (після цього аудиту).
- **Return trigger:** є робочий прототип сторінки представлення сесії.

---

### TD_20261125_095218_session-view-lan — Сторінка представлення сесії з локальної мережі

> **Status:** candidate — **Created:** 2026-11-25

- **Idea:** сторінка представлення сесії доступна з інших пристроїв локальної мережі: підключення з іншого хоста починає з презентації й підвищує привілей кодом підтвердження з головної сесії. Розробник: «Спочатку лише localhost. Локальна мережа, як todo».
- **Relevant docs:** [C_SESS](../../docs/session_view.concept.md) (DEC_03, DEC_04, 3.6); захист підключень з іншого хоста — TD_20261125_140833_session-view-security
- **Feasibility (at capture):** feasible; сервер на локальній адресі перевірено (спайк render_surfaces, Entry 5); мережевий доступ і захист посилання й даних не перевірено.
- **Scope / suggested phase:** Architectural — `spec` (розділ привілеїв і мережі), далі `plan`
- **Context snapshot:** пам'ять проєкту: не проєктувати захист до стабільного ядра; токен в адресі сторінки; код одноразовий, короткоживучий, прив'язаний до хоста.
- **Return trigger:** перша потреба показати сторінку з іншого пристрою після того, як перший план SP_SESS перевірено на цій машині.

### TD_20261126_112039_phase-start-card-gaps — Рекомендації супровідникові dev-flow: картка `phase-start` v2

> **Status:** promoted (2026-12-01) — **Created:** 2026-11-26 — **Передано:** 2026-11-26, супровідник dev-flow узяв у роботу (сесія `dev-flow-0b`, задача dev-flow `task_20261126_112949_phase-start-v3`: приймає 14 пунктів; картки phase-start v3 і gate-facts v3)

- **Idea:** `improvement` для супровідника навички dev-flow (Seed, крок 4): картка `phase-start` v2 не закріплює 12 поведінок, 4 з них — суперечності тексту; засів не перетворює прогалини на todo; бриф делегата не називає оболонку. Розробник: «Напиши повідомлення з рекомендаціями для доопрацювання dev-flow». Повідомлення — [TD_20261126_112039_phase-start-card-gaps.md](TD_20261126_112039_phase-start-card-gaps.md).
- **Relevant docs:** картка інструмента [`.dev_flow/tools/cards/phase-start.yaml`](../tools/cards/phase-start.yaml) (`seeded_from` v2, `unverified`); навичка dev-flow: `tools/cards/phase-start.yaml`, `references/project-tools.md` (Seed), `references/delegation.md`; задача [task_20261124_163414_visual-concept](../tasks/task_20261124_163414_visual-concept.md) (Activity 08:27)
- **Feasibility (at capture):** feasible — правки тексту картки й двох довідок навички, кілька дешевих зразків; проєкт сам картку не змінює (поведінка засіяного інструмента належить картці).
- **Scope / suggested phase:** Standard — `fix` у репозиторії dev-flow (картка v3); тут — перезасів `phase-start`
- **Context snapshot:** реалізація ClaudeMods `.dev_flow/tools/phase-start.py` проходить 14/14 зразків і дає один узгоджений набір рішень для всіх 12 поведінок; після v3 її перезасіють, і `--phase=` з порожнім значенням, якщо пропозицію 1.4 приймуть, стане помилкою використання.
- **Return trigger:** коміт картки `phase-start` v3 у репозиторії dev-flow (звіт `dev-flow-0b` або коміт у `git -C ~/.claude/skills/dev-flow log`). Тоді `/dev-flow audit tools`: перезасів `reseed v2 → v3` і повна перевірка, а todo стає `promoted` або `dropped`. Перезасів відкладено 2026-11-26 13:44 рішенням розробника «Чекати коміту v3»: незакомічена v3 провалила власний audit tools о 13:39. До коміту відповідь SeedCheck `reseed` на старті фази не виконується.
- **Тригер настав (2026-11-27 16:06):** картки `phase-start` v3 і `gate-facts` v3 випущено, коміт навички `6276fee` (запушено в `origin/master`). Звіт `dev-flow-0b`: прийнято всі 14 пунктів, два з них у зміненій формі, серед них 3.2 — рядки брифу `Shell:`, `Cut limit:`, `Recovery points:`. Пункт 3.3 (вхід `--upstream`, призначений лише для зразків, у рядку запуску) в реєстрі не згадано: у v3 `invocation` досі містить `--upstream={upstream}`, тож пункт відкритий. Наступний крок за погодженням розробника — `/dev-flow audit tools`: перезасів `phase-start` v2 → v3 і повна перевірка; `gate-facts` тут не засіяний (засів при першій потребі).
- **Закрито (2026-12-01, `/dev-flow audit tools: phase-start`, задача `task_20261201_124211_audit-phase-start`):** `promoted` — картка v3 закріплює 1.1–2.8 листа, а `references/project-tools.md` і `delegation.md` — 3.1 і 3.2; перезасів `reseed v2 → v3` виконано. Відкритий 3.3 перенесено в `TD_20261201_132147_phase-start-card-v3` разом зі знахідками рецензії v3 і прогалинами засіву.


---

### TD_20261201_132147_phase-start-card-v3 — Рекомендації супровідникові dev-flow: картка `phase-start` v3

> **Status:** candidate — **Created:** 2026-12-01

- **Idea:** `improvement` для супровідника навички dev-flow (Seed, «After the report»): засів `phase-start` v3 лишив 14 прогалин; незалежна рецензія аудиту — `fail`: нелокальний вхід `upstream` веде до хоста поза `effects.network` (текст картки, `amend` не виправить), ключі злиття YAML не розгортаються; обмеження — мінімум git 2.29 проти `--diff-merges`; зразок `glob-classes` без входу `upstream` (буква `references/project-tools.md` § Acceptance samples); відкритий пункт 3.3 листа до v2. Повідомлення — [TD_20261201_132147_phase-start-card-v3.md](TD_20261201_132147_phase-start-card-v3.md).
- **Relevant docs:** картка [`.dev_flow/tools/cards/phase-start.yaml`](../tools/cards/phase-start.yaml) (`failing`, вердикт у `failure.ref`); навичка dev-flow: `tools/cards/phase-start.yaml` v3, `references/project-tools.md`; задача [task_20261201_124211_audit-phase-start](../tasks/task_20261201_124211_audit-phase-start.md); попередній лист — [TD_20261126_112039_phase-start-card-gaps.md](TD_20261126_112039_phase-start-card-gaps.md)
- **Feasibility (at capture):** feasible — правки тексту картки (`effects.network`, речення про ключі злиття, мінімум git, `not_for` чи `run` для `upstream`), два дешеві зразки; проєкт сам картку не змінює (поведінка засіяного інструмента належить картці).
- **Scope / suggested phase:** Standard — `fix` у репозиторії dev-flow (картка v4); тут — перезасів `phase-start`
- **Context snapshot:** `phase-start` у ClaudeMods — `failing` (2026-12-01), SeedCheck відповідає `manual`: факти старту фази — вручну. Наступний `/dev-flow audit tools` до v4 почне Seed `amend`, який не виправить 1.1 і закінчиться запобіжником.
- **Return trigger:** наступна версія картки `phase-start` (v4) у навичці dev-flow → `/dev-flow audit tools` (`reseed v3 → v4`, повна перевірка); тоді `promoted` або залишок відкритих пунктів.
- **Передано (2026-12-01):** у навичку dev-flow як пункт «Card findings and gaps from the ClaudeMods `phase-start` v3 seed and audit» у § Backlog плану PL_RTE (`docs/round_trip_economy.plan.md`, який володіє картками; тригер — наступна версія картки `phase-start`). Пункт стоїть одразу після власного пункту навички про прогалини засіву v3 і позначає, де вибір реалізації ClaudeMods від нього відрізняється. На дашборді навички додано рядок-позначку (план `done`).

---

### TD_20261203_165141_task-file-times — Рекомендація супровідникові dev-flow: час у файлах задач ставить інструмент

> **Status:** candidate — **Created:** 2026-12-03

- **Idea:** `improvement` для супровідника навички dev-flow: час у файлах задач — рядки Activity, `Last updated`, рядок `Phase start`, тривалості в run-map — агент вписує сам і помиляється. Правило [PROC-01](../rules/process.md#PROC-01) (`should`) велить брати час з `date` чи `git log`, але в [task_20261203_160950_new-task-stages](../tasks/task_20261203_160950_new-task-stages.md) агент двічі вписав оцінений час (виправлено за `date` і часом транскрипту). Розробник, 2026-12-03: «час повинен виставлятися автоматично інструментом, а не агентом». Хід: інструмент ставить час сам — напр. `phase-start` чи окремий інструмент запису кроку видає поточний час і пише `Last updated` і рядок Activity; тривалості — з часу транскрипту чи `git log`; PROC-01 піднімається сходинкою перевірності (`references/experience-capture.md`, Checkability rung).
- **Relevant docs:** правило [PROC-01](../rules/process.md#PROC-01); картка [`phase-start`](../tools/cards/phase-start.yaml) (`failing`); навичка dev-flow: `phases/status.md` (After a step, Activity), `references/experience-capture.md` (Checkability rung), `references/run-economy.md` (run map); пара на сторінці «Сесія» — `TD_20261203_165141_stage-times` у [backlog PL_SESS](../../docs/session_view.plan.md#PL_SESS_BACKLOG)
- **Feasibility (at capture):** здійсненне — інструмент чи скрипт у навичці dev-flow; у проєкті без нової версії навички — лише проєктний хук (сходинка перевірності, ставиться тільки з «так» розробника).
- **Scope / suggested phase:** Standard — `fix` у репозиторії dev-flow; тут — перезасів інструмента або правка PROC-01
- **Context snapshot:** `phase-start` у ClaudeMods — `failing`, факти старту фази агент збирає вручну, час бере своїм викликом `date`; порушення PROC-01 ловить лише рецензія чи розробник.
- **Return trigger:** наступна версія навички dev-flow з інструментом часу або картка `phase-start` v4 → `/dev-flow audit tools`; раніше — третій випадок вигаданого часу в задачі ClaudeMods (тоді — пропозиція проєктного хука).
- **Передано (2026-12-07 13:17):** сесії навички dev-flow (`dev-flow-64`) на її запит. Розробник навички записав пропозицію повтором у власний todo навички `TD_20261122_161500_activity-clock`, разом з іншими випадками вигаданого часу, у коміт `.dev_flow` навички. Рішення щодо інструмента часу ще немає, тому статус лишається `candidate`, а тригер повернення — той самий.

---

*Створює й доглядає `/dev-flow todo` і `/dev-flow audit`. Див. `phases/todo.md` (навичка dev-flow).*

---

### TD_20261212_102209_named-values-security — Аудит безпеки мода іменованих значень після прототипу

> **Status:** candidate — **Created:** 2026-12-12

- **Idea:** коли мод іменованих значень запрацює, перевірити й за потреби спроєктувати посилення, відкладене концептом: звуження власного allow мода для розгорнутих викликів (зараз він знімає `ask` ядра для кожного виклику, вхід якого змінив: з посиланням, екрануванням чи позначкою захоплення, зокрема для запису поза робочим каталогом); права 700/600 на теку й файли просторів, які мод знаходить ширшими (`global.toml` людина пише руками; рекомендація рецензії SP_NVAL, раунд 1); дозволені призначення секрету (інструменти, хости, шляхи); маскування перетворених (base64, екранування, частини) і похідних значень; значення, які бачать класичні хуки Pre/PostToolUse, події SDK і плагіни після мода в ланцюгу; ін'єкцію через вміст значення понад екранування аргументу оболонки; шифрування файлів просторів; секрет лише для названих типів субагентів (як `permissions.secrets` ролі в [C_VAR_AI_DSL](https://github.com/yavfast/AI_DSL/blob/main/docs/AI_DSL_variables.concept.md)); невдале приховане захоплення: текст помилки (вивід команди, що впала) модель отримує замаскованим лише за вже відомими значеннями, тож секрет у ньому може дійти до моделі — наприклад, віддавати замість тексту лише CAPTURE_SKIPPED з кодом виходу й розміром (це обмежує функцію «модель отримує текст помилки» C_NVAL 3.3; рекомендація рецензії SP_NVAL, раунд 2, ризик hypothetical); виняток «людина зняла `hidden`» у множині маскування (SP_NVAL §02_05) обмежити файлами людини PROJECT і GLOBAL (порада рецензії SP_NVAL, раунд 7); мод `visual` зберігає шляхи з розгорнутих входів (фокус смужки, файли ходу) у `~/.claude/visual/<session>/sess/` і показує їх на сторінці сесії, тож частина прихованого значення-шляху лежить у його стані (жива проба PL_NVAL фази 1, 2026-12-12); діалоги питання людині й виходу з режиму плану показують людині розгорнуті значення (там само); діалог дозволу за правилом `ask` людини (межа хоста, C_NVAL DEC_02) показує розгорнутий вхід, і пропозиції «не питати знову» хост будує з нього (plugin-hooks 152, спайк r5), тож один клік людини може записати приховане значення (наприклад, прихований шлях) відкритим текстом у правило дозволу її налаштувань (рецензія PL_NVAL, раунд 11, ризик hypothetical).
- **Relevant docs:** [C_NVAL](../../docs/named_values.concept.md) (DEC_02, DEC_06, DEC_12, 3.2, 3.3), спайк [named_values](../../docs/named_values.spike.md) (Q1 — що бачать хост і людина; Q2 — брокери облікових даних, межі маскування), навичка `context-editing/named-values-evidence.md`.
- **Feasibility (at capture):** feasible; брокер облікових даних (проксі виходу) — поза можливостями мода (спайк, альтернатива 6).
- **Scope / suggested phase:** Architectural — `audit` прототипу, за потреби `concept`/`spec` для змін.
- **Context snapshot:** у прототипі — підстановка поза моделлю, маскування результатів, відмов і звітів субагентів за вмістом, захоплення результату як прихованого значення, файли просторів лише для власника; власний allow мода для кожного зміненого виклику (рішення розробника C_NVAL_DEC_02, розширене 2026-12-12).
- **Return trigger:** основний функціонал мода `mods/named-values` працює стабільно й відповідає очікуванням.

### TD_20261212_160934_named-values-spec-backlog — Беклог PL_NVAL: рекомендаційні знахідки рецензії SP_NVAL, раунд 7

> **Status:** promoted (2026-12-12) — **Created:** 2026-12-12 — **Передано:** 2026-12-12, фаза plan задачі `task_20261212_085424_named-values`: W7-1…W7-5 і межу виводу джерела внесено в SP_NVAL (рядок changelog «Беклог плану PL_NVAL»), перевірка confirm — рецензія перед комітом плану

- **Idea:** закрити в специфікації SP_NVAL рекомендаційні знахідки раунду 7 рецензії (розробник: «V1–V5, перевірка, коміт» — нові рекомендаційні знахідки йдуть у беклог PL_NVAL, коміт без нових правок):
  - W7-1 (should) §02_08: при `space` = null `share` бере замок сесії до Resolve, а Resolve приховане значення PROJECT/GLOBAL викликає NoteUsed (пише `space.json` під тим самим неповторним замком → NV_LOCKED) і запускає джерело до SOURCE_TIMEOUT_MS під замком; «delete src by the delete rules» теж бере замок ще раз. Варіант: шукати ім'я в знімку SESSION під замком; знайшли — усе під ним, без повторного замка для видалення; не знайшли — зняти замок до розв'язання в PROJECT/GLOBAL; або `share` читає визначення без запуску джерела й без NoteUsed.
  - W7-2 (prefer) §02_05: вміст, що вже лежить у `retired` після давнішої заміни, лишається замаскованим після зняття `hidden` людиною — вилучати з `retired` запис із вмістом, який новий знімок має видимим у того самого значення, або назвати залишок прийнятим.
  - W7-3 (prefer) §05_04 «Людина зняла `hidden`»: додати передумову «`tok` з `used`».
  - W7-4 (prefer) §04_02 рядок Stored: «і резервування ще своє» (§02_10).
  - W7-5 (prefer) changelog SP_NVAL, рядок раунду 6: назвати §01_10.
  - Поза дельтою: вивід `readSource` не обмежено VALUE_MAX (§02_02), тож запис `retired` може перевищити RETIRED_CHARS_MAX.
- **Relevant docs:** [SP_NVAL](../../docs/named_values.sp.md) (§02_02, §02_05, §02_08, §04_02, §05_04, Changelog); задача [task_20261212_085424_named-values](../tasks/task_20261212_085424_named-values.md) (Review Rounds, раунд 7).
- **Feasibility (at capture):** feasible — правки тексту специфікації.
- **Scope / suggested phase:** Standard — `spec` на початку плану PL_NVAL, з перевіркою confirm.
- **Context snapshot:** раунд 7 (знімок `7dcfc7e`) — PASS, блокувальних знахідок немає.
- **Return trigger:** пишеться план PL_NVAL.

### TD_20261212_171051_named-values-round9 — Знахідки рецензії SP_NVAL і PL_NVAL, раунд 9

> **Status:** promoted (2026-12-12) — **Created:** 2026-12-12 — **Передано:** 2026-12-12, виконано в задачі [task_20261212_085424_named-values](../tasks/task_20261212_085424_named-values.md) після кроку A фази 1 PL_NVAL: F1–F9 і рекомендація безпеки — у дочірніх файлах SP_NVAL, парасольці й PL_NVAL; правило замка переписано як «без вкладення»

- **Idea:** виправити в дочірніх файлах SP_NVAL і в PL_NVAL рекомендаційні знахідки раунду 9 рецензії, одразу після поділу специфікації (розробник: «Коміт, правки після поділу»; специфікація має 12 374 слова, понад `hard_split`, тож новий текст іде лише після поділу):
  - F2 (should, DOC-01; та сама тема — W7-1 раунду 7 і S1 раунду 8) §02_09: правило замка суперечить само собі — Reserve, Release, StoreCapture, NoteUsed названо і кроками «під уже взятим замком», і кроками, що «самі беруть замок»; «одна операція бере кожен замок один раз» за визначенням операції з §01_10 (виклик інструмента) тримало б замок сесії весь час роботи інструмента (понад LOCK_STALE_MS його перебирає інший процес). Варіант рецензента: правило «без вкладення» — жоден код не бере замка, який уже тримає; `write`, `delete`, `share`, Reserve, Release, StoreCapture і NoteUsed беруть замок свого файлу на своє тіло й знімають до повернення, ніколи на час роботи інструмента; WriteRules, DeleteRules, WriteEntry і вилучення покинутих резервувань працюють усередині такого тіла; назвати, хто бере замок для вилучення посилань з `used` у MaskSet (§02_05), або що воно змінює лише пам'ять. Переписати правило заново, а не латати.
  - F1 (should, DOC-01) §05_04 «Дві сесії пишуть `GLOBAL`»: вхід — «два `write` у GLOBAL разом (кожен — WITH lock і WriteEntry)», очікування те саме.
  - F3 (should) §02_08: `share`, коли простір джерела = `to` (і при `space` = null, якщо затінення веде в `to`), з `move` видаляє значення, без `move` — міняє власника; відмова до запису (наприклад `NV_BAD_OP` «share into the same space») і рядок §05_04.
  - F4 (prefer) §02_08: `share` із `space: RUNTIME` — відмова до замків (`NV_NOT_FOUND` чи `NV_READONLY`).
  - F5 (prefer) §02_08: WriteRules не має параметра `note` — передавати явно (`write`: запитана примітка; `share`: запитана, інакше примітка джерела).
  - F6 (prefer) §01_10: хибна причина «сховища, що переживає перезавантаження… хост не дає» — `$.store` переживає гаряче перезавантаження (типи 2.1.339, `$.store`); причина — відхилений варіант C SP_NVAL_DEC_09 («секрети довше лежать на диску»).
  - F7 (prefer) PL_NVAL «Запис файлів»: `chmod 700` і на корінь теки мода, як `chmod 700 "$2" "$1"` у `mods/context-editor/hooks/register.ts`.
  - F8 (prefer) PL_NVAL фаза 3: рядок «Покинуте резервування» — у фазі 3 половина простору (покинуте не враховується й вилучається наступним записом), половина `write tok` — у Verify фази 5.
  - F9 (prefer) PL_NVAL крок A і PL_NVAL_DEC_02 варіант A: оцінки слів — виміряні після раунду 8 (парасолька 7 246, `storage` 1 803, `tool` 1 130).
  - Безпека (hypothetical, should): після перезавантаження модуля `share` з `move` прихованого значення сесії лишає копію поза `used` і поза `retired` — додати RefText копії в `used` (NoteUsed під уже взятим замком сесії).
- **Relevant docs:** [SP_NVAL](../../docs/named_values.sp.md) (§01_10, §05_04; після поділу §02_05 — у [hooks](../../docs/named_values.hooks.sp.md), §02_08 — у [tool](../../docs/named_values.tool.sp.md), §02_09 — у [storage](../../docs/named_values.storage.sp.md)); [PL_NVAL](../../docs/named_values.plan.md) (Technology Decisions, фаза 1 крок A, фаза 3, фаза 5, DEC_02); задача [task_20261212_085424_named-values](../tasks/task_20261212_085424_named-values.md) (Review Rounds, раунд 9).
- **Feasibility (at capture):** feasible — правки тексту документів.
- **Scope / suggested phase:** Standard — правки дочірніх файлів одразу після кроку A фази 1, з рецензією confirm до кроку B.
- **Context snapshot:** раунд 9 (знімок `12a9610`) — без блокувальних (межа раунду 3, критичність supporting); правки раунду 8 підтверджено.
- **Return trigger:** SP_NVAL поділено (крок A фази 1 PL_NVAL виконано).

### TD_20261212_174135_named-values-round10 — Знахідки рецензії поділу SP_NVAL, раунд 10

> **Status:** promoted (2026-12-12) — **Created:** 2026-12-12 — **Передано:** 2026-12-12, крок C фази 1 PL_NVAL задачі [task_20261212_085424_named-values](../tasks/task_20261212_085424_named-values.md): N1 — копії `share` у `used` (§01_04, §01_10, §02_05, SP_NVAL_DEC_03); N2 — NoteUsed копії після `share` з `move` (§02_08, §05_04); N3 — `NV_LOCKED` у Reserve, Release і StoreCapture, покинуте в пам'яті процесу резервування (§02_04, §02_10, §04_02, CAPTURE_SKIPPED); N4 — FlushUsed раз на виклик, втрачені відкладені додавання в межі §01_10; N5 — `$.state` (§01_10, SP_NVAL_DEC_09); N6 — рядок фази 3 PL_NVAL; `delete` перевіряє `RUNTIME` до замків (§02_08); перевірка — рецензія кроку C

- **Idea:** виправити рекомендаційні знахідки раунду 10 рецензії (confirm поділу SP_NVAL і правок раунду 9) разом із правками кроку C фази 1 PL_NVAL (розробник: «Коміт, N1–N6 у беклог»):
  - N1 (should, DOC-01): визначення `used` і множини маскування кажуть «розв'язала сесія», а `share` тепер додає й копію, якої сесія не розв'язувала — у [storage](../../docs/named_values.storage.sp.md) §01_04 (поле `used`), у [парасольці](../../docs/named_values.sp.md) §01_10 (рядок `used`) і SP_NVAL_DEC_03 Decision, у [hooks](../../docs/named_values.hooks.sp.md) §02_05 (пункт MaskSet) — дописати «або скопіював `share` з простору сесії».
  - N2 (should, безпека hypothetical): `share` з `move` прихованого значення людини (PROJECT чи GLOBAL), чий RefText є в `used`, після перезавантаження модуля лишає копію в `to` незамаскованою: джерело виходить з `used`, `retired` скинуто. Виправлення: NoteUsed(to, name), коли `move`, ціль прихована й RefText(src.space, name) ∈ `used` — шляхом NoteUsed із власним замком сесії після зняття замків просторів людини; рядок §05_04 ([tool](../../docs/named_values.tool.sp.md) §02_08).
  - N3 (should): за правилом «без вкладення» Release і StoreCapture беруть свій замок після `next`, а наслідок `NV_LOCKED` там не описано, як і `NV_LOCKED` у Reserve (немає в Errors §02_04); невдалий Release чи StoreCapture лишає резервування живим до кінця завантаження модуля (ім'я відповідає `NV_CAPTURE_BUSY`, порушення I6); Release у `.catch` може чекати LOCK_WAIT_MS 3000 при бюджеті `.catch` близько 1 с. Виправлення: `NV_LOCKED` після `next` → `{ deny: CAPTURE_SKIPPED(locked) }`, результат утримано, резервування позначено покинутим у пам'яті процесу (живі перевірки його пропускають, наступний запис `space.json` вилучає); `NV_LOCKED` — у Errors §02_04; рядок §05_04; Release у `.catch` — без очікування замка понад бюджет.
  - N4 (prefer): кожен NoteUsed нового посилання чекає замка знову — k нових прихованих посилань за зайнятого замка чекають до k × LOCK_WAIT_MS; відкладені додавання губляться, якщо модуль перезавантажився до наступного запису `space.json`, а межа §01_10 називає лише `retired`. Виправлення: замок раз на операцію (або Expand пише зібрані посилання одним записом); назвати втрачені відкладені додавання в межі §01_10.
  - N5 (prefer): причина в §01_10 і варіант C SP_NVAL_DEC_09 називають теку сесії й `$.store`, але не `$.state` (переживає гаряче перезавантаження в пам'яті хоста, його читає кожен плагін і може перехопити записи — типи хоста 2.1.339) — дописати «чи `$.state`, який читає кожен плагін».
  - N6 (prefer): рядок «Дві сесії пишуть `GLOBAL`» у Verify фази 3 [PL_NVAL](../../docs/named_values.plan.md) після F1 називає `write`, а операція `write` з'являється у фазі 5 — позначити «на рівні простору: WITH lock і WriteEntry; `write` — у фазі 5» або додати й у фазу 5.
  - Поза дельтою раунду (рецензент не підняв як знахідку): `delete` зі `space: RUNTIME` не має перевірки `RUNTIME` до `WITH lock(space file)` у §02_08, хоч рядок помилок каже «будь-яка зміна `RUNTIME`» → `NV_READONLY` — сусід F4.
- **Relevant docs:** [SP_NVAL](../../docs/named_values.sp.md) і дочірні файли [storage](../../docs/named_values.storage.sp.md), [hooks](../../docs/named_values.hooks.sp.md), [tool](../../docs/named_values.tool.sp.md); [PL_NVAL](../../docs/named_values.plan.md) (фаза 3); задача [task_20261212_085424_named-values](../tasks/task_20261212_085424_named-values.md) (Review Rounds, раунд 10).
- **Feasibility (at capture):** feasible — правки тексту документів.
- **Scope / suggested phase:** Standard — правки дочірніх файлів SP_NVAL на кроці C фази 1 PL_NVAL, з рецензією кроку C.
- **Context snapshot:** раунд 10 (знімок `cca9a5a`) — PASS with warnings, без блокувальних (межа раунду 3, критичність supporting).
- **Return trigger:** крок C фази 1 PL_NVAL: результати проби правлять SP_NVAL.

### TD_20261212_191315_named-values-round12 — Знахідки рецензії кроку C фази 1 PL_NVAL, раунд 12

> **Status:** candidate — **Created:** 2026-12-12

- **Idea:** виправити рекомендаційні знахідки раунду 12 рецензії (confirm правок F1–F10 раунду 11; розробник: «F1–F10, перевірка, коміт» — нові рекомендаційні знахідки йдуть у беклог без нових правок):
  - N1 (prefer): Goal [PL_NVAL](../../docs/named_values.plan.md) і наслідок DEC_02 [C_NVAL](../../docs/named_values.concept.md) називають лише виняток правила `ask` людини; виклики-не-читання в режимі плану й інструменти, яким потрібна людина, теж ідуть до людини (3.8 концепту, [hooks](../../docs/named_values.hooks.sp.md) §02_06, plugin-hooks 164) — дописати «…крім виклику під правилом `ask` людини, у режимі плану й інструментів, яким потрібна людина (межа хоста, DEC_02 і 3.8 концепту)».
  - N2 (prefer): 3.2 концепту каже, що всі межі маскування називає документація мода, а 3.8 — «Документація мода це називає», але PL_NVAL не має кроку, що її пише: у фазі 6 додати розділ `named-values` кореневого `README.md` з межами маскування 3.2 і межами діалогу й режиму плану 3.8 (або назвати в 3.2, який документ мається на увазі).
  - N3 (prefer): рядок §05_04 «`share` з `move` за зайнятого замка сесії» ([SP_NVAL](../../docs/named_values.sp.md)) бере «як у рядку вище» разом із перезавантаженням модуля, після якого відкладене додавання губиться (§01_10) — вхід «як у рядку вище, без перезавантаження модуля; інший процес тримає замок…», очікування — і «вивід із вмістом `tok` замасковано як `※PROJECT::tok`».
  - Поза дельтою (рецензент не підняв як знахідки): нотатка фази 3 PL_NVAL «NoteUsed лише додає відкладену зміну» оминає запис усередині `share` із простору сесії й власний замок у `share` з `move` (§02_10); рядок навички `context-editing/named-values-evidence.md` «Allow мода перекриває `ask` ядра» — без винятку правила `ask` людини й без уточнення «перевірено в auto»; §04_02 не має рядка для Release у `.catch`, що не чекає замка (є в [hooks](../../docs/named_values.hooks.sp.md) §02_04 і [storage](../../docs/named_values.storage.sp.md) §02_10).
- **Relevant docs:** C_NVAL (3.2, 3.8, DEC_02), SP_NVAL (§04_02, §05_04), PL_NVAL (Goal, фази 3 і 6), навичка `context-editing/named-values-evidence.md`; задача [task_20261212_085424_named-values](../tasks/task_20261212_085424_named-values.md) (Review Rounds, раунд 12).
- **Feasibility (at capture):** feasible — правки тексту документів.
- **Scope / suggested phase:** Standard — на старті фази 2 PL_NVAL або з наступною змістовною правкою цих документів.
- **Context snapshot:** раунд 12 (знімок `fe94372`) — PASS with warnings, F1–F10 раунду 11 підтверджено, без блокувальних.
- **Return trigger:** починається фаза 2 PL_NVAL або наступна змістовна правка C_NVAL, SP_NVAL чи PL_NVAL.

### TD_20261212_111839_named-values-required — Декларація потрібних іменованих значень

> **Status:** promoted (2026-12-12) — **Created:** 2026-12-12 — **Передано:** 2026-12-12, беклог [PL_NVAL](../../docs/named_values.plan.md) з тригером; здійсненність за типами хоста 2.1.339: `agent.spawn` несе `subagentType`; `skill.prompt` несе frontmatter навички, але до плагіна рівня user на машині з керованими налаштуваннями не доходить (plugin-hooks 143), тож для навичок — читання файлу навички за назвою; проба P5 фази 1 (CLI 2.1.346) показала: `agent.spawn` несе `tool_use_id`, `description`, `subagentType`, `provider`, `parentModel`, `permissionMode`, `background`, `fork`, `name` і не несе визначення агента (його інструментів), тож мод шукає файл визначення за `subagentType`

- **Idea:** визначення субагента (`.claude/agents/*.md`) чи скіл декларує імена значень, які йому потрібні, як `requires_vars` ролі в [C_VAR_AI_DSL](https://github.com/yavfast/AI_DSL/blob/main/docs/AI_DSL_variables.concept.md); мод під час запуску субагента чи відкриття скілу називає відсутні імена, а не чекає відмови першого виклику.
- **Relevant docs:** [C_NVAL](../../docs/named_values.concept.md) (1.2 — повторне використання, 3.6 — субагенти, DEC_09).
- **Feasibility (at capture):** невідомо, чи бачить мод визначення субагента й скілу під час запуску; перевірити в типах хоста у фазі plan.
- **Scope / suggested phase:** Standard — беклог плану PL_NVAL (вторинна можливість першої версії).
- **Context snapshot:** розробник під час порівняння з AI_DSL: «requires_vars — у беклог» (пропозиція агента, прийнята разом із вибором запозичень).
- **Return trigger:** пишеться план PL_NVAL.
