# Tasks Directory Index

Each file here is the shared working space for one research topic, feature, or fix; several agents may contribute in parallel.

The parent file [`../active_context.md`](../active_context.md) is a thin dashboard derived from these files; if it ever drifts, this directory wins.

## Conventions

**Filename:**
- `task_<TRACEABLE_ID>.md` when the task is tied to a concept/spec/plan (e.g. `task_C_CTX.md`, `task_PL_AUD_CTX.md`).
- `task_YYYYMMDD_HHMMSS_<slug>.md` otherwise. The slug is 1–3 kebab-case words (e.g. `task_20261010_083402_stage-cleanup.md`).

**Collaboration model:** a task is a shared file. Each contributor owns one **Subtask block** and its own tagged entries, appends to shared sections, and **must not rewrite another contributor's content**. Coordination happens via the file's **Coordination Notes**. Full rules: `phases/status.md` → Collaboration Model (dev-flow skill).

**Lifecycle:**
- A task is created with one Subtask (the creator's work).
- Other contributors join by adding a new Subtask block. They are also added to the task's `Contributors` field.
- Each Subtask is marked `done` by its author when finished.
- When all Subtasks are `done`, any contributor may set the task's overall `Status: done`.
- Completed tasks stay here for ~30 days, then move to [`../session_history/`](../session_history/) — except a task file that still holds an open proportionality row. Completed subtask blocks are archived there by date.

**No exclusive locks** and no time-based takeover. To continue a stale line of work, add a *new* Subtask block referencing the original; the original stays untouched as a historical record.

## Active Tasks

- [task_20261205_090810_session-view-additions](task_20261205_090810_session-view-additions.md) — `311bda71` — `done` — Сторінка «Сесія»: плани субагентів, нотатки викликів, крапки дії, лічильники токенів, заголовок завдання
- [task_20261126_113903_agent-messaging](task_20261126_113903_agent-messaging.md) — `a8d9cb89` — `concept` — Обмін повідомленнями між агентами різних проєктів (спайк agent_messaging concluded; концепт мода «пошта агентів», C_MAIL)
- [task_C_CTX](task_C_CTX.md) — `bd80217a, 8e44a3be, a3902d56, decd4bc6, d5614704, 4118db51, 4cdf50ec, 355660b2, af2d71e6, a477d71d` — `plan` — Редактор контексту агента: фази PL_CTX 1–48 закомічені, відкрите — backlog PL_CTX
- [task_20261010_083402_stage-cleanup](task_20261010_083402_stage-cleanup.md) — `decd4bc6, d5614704, 355660b2` — `verify` — Динамічна оптимізація частини контексту за етапами; практика на реальних задачах (P1–P25)

## Recently Completed

- [task_20261214_100246_audit-phase-start-v4](task_20261214_100246_audit-phase-start-v4.md) — `c5a0168e` — `done` 2026-12-14 — Аудит інструмента phase-start: засів v4 (27/27), рецензію інструмента зупинено, інструмент видалено рішенням розробника (навичка прибрала картку); файли-чеклисти `do` і `review`; рецензія: 2 раунди
- [task_20261213_133158_verify-aliases](task_20261213_133158_verify-aliases.md) — `a66b7f48, c5a0168e` — `done` 2026-12-14 — Перевірка аліасів у Bash і скриптах: спайк named_values_aliases, фаза 11 PL_NVAL (вбудовані константи `scratchpad` і `git_root`, константи з вмістом, ConstantHint, протокол аліасів); рецензія: 3 раунди
- [task_20261213_104117_values-card](task_20261213_104117_values-card.md) — `a66b7f48` — `done` 2026-12-13 — Картка виклику `values` для людини; константи й перелік значень на початку сесії, фази 9–10 PL_NVAL
- [task_20261213_083812_named-values-skill](task_20261213_083812_named-values-skill.md) — `a66b7f48` — `done` 2026-12-13 — Навичка мода named-values: `named-values:using-values` (короткий опис, сценарії й довідник через операцію `guide`), поділ концепту C_NVAL, фаза 8 PL_NVAL
- [task_20261212_085424_named-values](task_20261212_085424_named-values.md) — `a66b7f48` — `done` 2026-12-13 — Іменовані значення: спайки named_values і named_values_forms, концепт C_NVAL, специфікація SP_NVAL (парасолька й п'ять дочірніх), план PL_NVAL (7 фаз, `completed`) і мод `mods/named-values`; живий прогін на sonnet; мод не встановлено (слово розробника)
- [task_20261211_133153_cost-ratios-average](task_20261211_133153_cost-ratios-average.md) — `06f11eb4` — `done` 2026-12-11 — context-editor: ваги ціни кешу — одна стала 40 / 100 для будь-якої моделі замість таблиці за версією (H1 TokenEconomizer, SP_CTX_DEC_48)
- [task_20261211_130524_bare-tool-names](task_20261211_130524_bare-tool-names.md) — `9d6074af` — `done` 2026-12-11 — context-editor: голі назви інструментів мода → «No such tool available»; повні назви в GUIDE_FRAME (TOOL_NAMES), вступі без посібника (INTRO_WITH_NAMES), сліді й звіті (SP_CTX_02_27, 02_64, 01_05), правило STRUCT-08
- [task_20261211_125855_adopt-token-economizer](task_20261211_125855_adopt-token-economizer.md) — `06f11eb4` — `done` 2026-12-11 — Повторний аналіз запозичень з TokenEconomizer (UPDATE @ `7993da5`): high 1 (H1 ваги ціни кешу за версією моделі), medium M1–M5 defer, D1–D2
- [task_20261211_095253_stage-ids](task_20261211_095253_stage-ids.md) — `9d392dd0` — `done` 2026-12-11 — Сторінка «Сесія»: поточний етап — навичка плану сесії `visual:session-plan`, переприв'язка субагента, запущеного перед межею, завершений план = немає (фаза 22 PL_SESS, C_SESS_DEC_35–36, SP_SESS_DEC_53–54)
- [task_20261210_110818_keeper-transitions](task_20261210_110818_keeper-transitions.md) — `2bb0282f` — `done` 2026-12-10 — Сторінка «Сесія»: робочий список агента — рядок стану й `state`, одна таблиця переходів з `restart`/`reset`, ходи в `plan`, відкриття плану субагента, нагадування без сторінки, за часом роботи й подіями (C_SESS_DEC_34, SP_SESS_DEC_48–52, фаза 21 PL_SESS)
- [task_20261210_083849_adopt-agent-recall-axi](task_20261210_083849_adopt-agent-recall-axi.md) — `8e67d943` — `done` 2026-12-10 — Аналіз запозичень з agent-recall-axi відносно context-editor: high 0; medium M1–M3 defer (пошук стиснутого по транскрипту поточної сесії, пакет відновлення після підсумку хоста, дайджест наглядача); похідні D1 (читач транскрипту поруч), D2 (архів як вказівник у транскрипт)
- [task_20261209_134449_narrator-command-request](task_20261209_134449_narrator-command-request.md) — `fc6780cb` — `done` 2026-12-09 — Сторінка «Сесія»: запит оповідача для запиту-команди — рядок команди з описом зі списку команд хоста (SP_SESS_DEC_47, фаза 20 PL_SESS)
- [task_20261209_120957_progress-statuses](task_20261209_120957_progress-statuses.md) — `fc6780cb` — `done` 2026-12-09 — Сторінка «Сесія»: статуси прогресу за роботою (діагностика сесії 4sharedFlutter; фаза 19 PL_SESS, SP_SESS_DEC_43–46): рядок доручення ведучому в запиті людини, наказове нагадування з етапами оповідача, подія дій та історія оповідача, план зі статусами одним викликом, план субагента закривається на кінцевому стані вузла
- [task_20261209_080438_map-tab](task_20261209_080438_map-tab.md) — `35c4c2d9` — `done` 2026-12-09 — Сторінка: карта проєкту окремою вкладкою «Карта проєкту» з основною панеллю й інформаційною панеллю деталей вибраного об'єкта (фаза 18 PL_SESS, C_SESS_DEC_33, SP_SESS_DEC_42); типовий макет без карти, блок агентів без сталої висоти
- [task_20261207_132048_adaptive-width](task_20261207_132048_adaptive-width.md) — `17c7b5a9` — `done` 2026-12-07 — Ширина малюнка мода `visual` за шириною місця (фаза 19 PL_VIS, C_VIS_DEC_21–22): картка й панель розкладають малюнок на ширині свого місця з перемальовуванням через `AbovePrompt`, таблиця — рідна Markdown хоста; C_VIS поділено на парасольку й ядро / місця показу / вигляд
- [task_20261207_121413_page-width-type](task_20261207_121413_page-width-type.md) — `53d04612` — `done` 2026-12-07 — Сторінка «Сесія»: вміст на всю ширину, текст блоків у rem (подія `sess.width`, сітка за розміром сторінки), дерево агентів без колонки стану, крапка на початку активного рядка блимає замість трьох крапок (SP_SESS_DEC_41, C_SESS_DEC_32)
- [task_20261207_110100_map-block](task_20261207_110100_map-block.md) — `53d04612` — `done` 2026-12-07 — Сторінка «Сесія»: карта проєкту окремим блоком у правій колонці, блок агентів фіксованої висоти з прокруткою, активні й нові субагенти першими (SP_SESS_DEC_40)
- [task_20261207_092630_adopt-ontolive](task_20261207_092630_adopt-ontolive.md) — `53d04612` — `done` 2026-12-07 — Аналіз запозичень з ontolive і RDF 1.1 Turtle: high 0; medium M1–M3 defer (Pele для `Diagram` mermaid, околиця в `graph` карти, запобіжники карти), M4 decline, M5–M6 defer (з RDF: підстава `uses` з імпортів, зворотний рядок `←`); похідна D1
- [task_20261207_084515_last-action](task_20261207_084515_last-action.md) — `7e0887f0` — `done` 2026-12-07 — Сторінка «Сесія»: остання інформативна дія агента замість «running» у рядку «зараз» і дереві агентів, без дії — лише крапки; тема субагента у два рядки в дереві й пунктах етапу (SP_SESS_DEC_39)
- [task_20261206_083232_env-skill](task_20261206_083232_env-skill.md) — `dcf48886` — `done` 2026-12-06 — Огляд середовища агента (C_ENV, SP_ENV, PL_ENV completed): навичка `context-editor:environment` з оглядом сесії й машини та порадами sonnet, актуалізація з новою версією хоста й `/refresh-environment`, вказівка у вступі сесії
- [task_20261203_160950_new-task-stages](task_20261203_160950_new-task-stages.md) — `21643c58` — `done` 2026-12-03 — Сторінка «Сесія»: `plan` з `new: true` починає нове завдання без статусів, нотаток, метрик і фокусу етапів попереднього (C_SESS_DEC_27, SP_SESS_DEC_33); правило STRUCT-07
- [task_20261203_152135_summary-limit](task_20261203_152135_summary-limit.md) — `e8e0a15f` — `done` 2026-12-03 — Ліміт тексту правки `context_edit`: порада 8000 у схемі, не відмова (SP_CTX_DEC_47); Fit брифу `/compact` хоста; правило STRUCT-06
- [task_20261203_125424_strip-page-waiting](task_20261203_125424_strip-page-waiting.md) — `3a2dfc47` — `done` 2026-12-03 — Смужка з кнопками сторінки й закриттям, «чекає на вас»/«ваш хід» на сторінці «Сесія», сервер сторінки на старті сесії й адреса в чаті (фаза 16 PL_SESS, C_SESS_DEC_24–26, SP_SESS_02_27–02_28)
- [task_20261202_141831_dataviz-project-theme](task_20261202_141831_dataviz-project-theme.md) — `5f52d0ac` — `done` 2026-12-02 — Методи dataviz у моді visual (фаза 18 PL_VIS): палітра мода — еталонна `dataviz`, тема проєкту `.session-view/theme.json` з перевірками й звітом агентові, навичка з розділами `Charts` і `Project` (рецепти проєкту); план PL_VIS — completed
- [task_20261202_142500_stage-descriptions](task_20261202_142500_stage-descriptions.md) — `05cdb6f3` — `done` 2026-12-02 — План на сторінці «Сесія» (фаза 15 PL_SESS): без прийняття етапів, опис етапу під назвою до двох рядків з розгортанням до повного опису (C_SESS_DEC_18 переглянуто, C_SESS_DEC_23, SP_SESS_02_26)
- [task_20261202_084109_card-toolbar-icons](task_20261202_084109_card-toolbar-icons.md) — `0add5ec7` — `done` 2026-12-02 — Кнопки картки й панелі мода visual (фаза 17 PL_VIS): рядок над малюнком, мітки «іконка + слово», жирний поточний вид літерами Unicode, роздільник групи видів, «Show as» окремим рядком; висоту кнопки у VS Code не задати (спробу відкочено)
- [task_20261202_085957_project-map](task_20261202_085957_project-map.md) — `aae3b45d`, `05cdb6f3` — `done` 2026-12-02 — Карта проєкту на сторінці «Сесія» (фаза 14 PL_SESS): карта репозиторію `.session-view/map.json`, навичка `visual:project-map` з підказкою ведучому, подання дерево / плитки / граф з перемикачем
- [task_20261202_074539_session-narrow-drawings](task_20261202_074539_session-narrow-drawings.md) — `aae3b45d` — `done` 2026-12-02 — Сторінка «Сесія» у вузькому вікні: драбина вузьких малюнків (фаза 13 PL_SESS, SP_SESS_DEC_24), текст у панелі 400–450 px у масштабі 0,82–0,91 замість 0,6
- [task_20261201_192423_session-view-redesign](task_20261201_192423_session-view-redesign.md) — `aae3b45d` — `done` 2026-12-01 — Редизайн сторінки «Сесія»: типовий макет «пульт завдання» (фаза 12 PL_SESS, C_SESS_DEC_19–20, SP_SESS_DEC_20–23), сторінка вдвічі нижча й показує пункти, підсумки й вартість етапів
- [task_20261201_182934_visual-page-link](task_20261201_182934_visual-page-link.md) — `742135fa` — `done` 2026-12-01 — Відповідь `/visual page` у чаті з кнопками Open і Copy (фікс → фаза 16 PL_VIS, C_VIS_DEC_17)
- [task_20261201_134027_audit-skills](task_20261201_134027_audit-skills.md) — `742135fa` — `done` 2026-12-01 — Аудит каталогу навичок: 22 файли `.dev_flow/skills/`: штамп `freshness:`, поділ api → новий `plugin-hooks-dev.md`, 7 суперечностей звужено, 15 дублікатів прибрано, 25 мертвих вказівників позначено, `run-map` і `plugin-hooks.md` → `established`; рецензія formal без `must`
- [task_20261201_124211_audit-phase-start](task_20261201_124211_audit-phase-start.md) — `9e215f88` — `done` 2026-12-01 — Аудит інструмента phase-start: reseed v2 → v3, рецензія fail (дефект картки v3 + ключі злиття YAML), failing до картки v4; TD_20261201_132147
- [task_20261201_092633_alt-views](task_20261201_092633_alt-views.md) — `9e215f88` — `done` 2026-12-01 — Діаграма Ганта й альтернативні представлення мода visual: фаза 15 PL_VIS — `Gantt` з інтервалів (бюджет 12), `views` графіків, список «Show as» у картці, на панелі й на сторінці (C_VIS_DEC_15, DEC_16); PL_VIS completed
- [task_20261201_081015_picture-design](task_20261201_081015_picture-design.md) — `9e215f88` — `done` 2026-12-01 — Навичка вибору малюнка мода visual (`visual:picture-design`), малюнок — сама відповідь, C_VIS_DEC_05 D (малювати щоразу, коли відповідь має візуальну форму); фаза 14 PL_VIS, PL_VIS completed
- [task_20261125_093011_session-view](task_20261125_093011_session-view.md) — `a8d9cb89`, `353a45a5`, `9e215f88` — `done` 2026-12-01 — Представлення сесії: C_SESS і SP_SESS active, PL_SESS completed (фази 1–11: частина мода `visual` — ведучий, вимір, оповідач, карта, макет, сторінка, запити, діалог; живий прогін у терміналі; VS Code — беклог)
- [task_20261130_101053_vis-budget](task_20261130_101053_vis-budget.md) — `9e215f88` — `done` 2026-11-30 — Бюджет складності діаграм мода visual: фаза 13 PL_VIS — бюджет у словнику, TOOL_TEXT і перевірці (`over-budget`); живий прогін, числа підтверджено; PL_VIS completed
- [task_20261130_083922_adopt-diagram-design](task_20261130_083922_adopt-diagram-design.md) — `9e215f88` — `done` 2026-11-30 — Аналіз запозичень з diagram-design і рекомендації: бюджет складності діаграм (C_VIS_DEC_12, SP_VIS, фаза 13 PL_VIS — TODO), C_SESS 3.3 (D1, M4), беклог M1–M3; поділ PL_VIS по фазах і C_SESS на набір
- [task_20261124_163414_visual-concept](task_20261124_163414_visual-concept.md) — `a8d9cb89` — `done` 2026-11-29 — Мод графічного показу: концепт C_VIS, специфікація SP_VIS і план PL_VIS (`docs/visual.concept.md`, `docs/visual.sp.md`, `docs/visual.plan.md`)
- [task_20261124_141842_render-probe](task_20261124_141842_render-probe.md) — `a8d9cb89` — `done` 2026-11-25 — Спайк: що моди можуть малювати в чаті VS Code і терміналу (`docs/render_surfaces.spike.md`, пастки хоста 93–99)
- [task_20261116_141010_helper-concept](task_20261116_141010_helper-concept.md) — `9a12e9ac` — `done` 2026-11-17 — Помічник мода: C_HELP і SP_HELP active, PL_HELP completed (фази 1–9: питання до архіву з перевіреними цитатами, годинник кешу, відкладені пакети з простоєм і новим процесом, доручення з умовою, пробудження; живий прогін понад годину)
- [task_20261116_123729_helper](task_20261116_123729_helper.md) — `9a12e9ac` — `done` 2026-11-16 — Спайк: субагент-помічник для context-editor (`docs/context_helper.spike.md`, навичка `helper-evidence`)
- [task_20261116_102446_supervisor](task_20261116_102446_supervisor.md) — `9a12e9ac` — `done` 2026-11-16 — Спайк: субагент-наглядач за головним контекстом (`docs/context_supervisor.spike.md`, навичка `supervisor-evidence`)
- [task_C_FOLD](task_C_FOLD.md) — `90e21609, 85408971` — `done` 2026-11-15 — Згортки й пам'ять завдань: PL_FOLD фази 1–6 (облік згорток, розгортання з поверненням, згортка зі словами людини, вкладені області й завдання, вставки)
- [task_20261114_135602_service-info](task_20261114_135602_service-info.md) — `90e21609` — `done` 2026-11-14 — Спайк: службова інформація в контексті чату (`docs/context_service_info.spike.md`, навичка `service-info-evidence`)
- [task_20261110_093704_fix-autocontinue](task_20261110_093704_fix-autocontinue.md) — `23a7a081` — `done` 2026-11-10 — Автоматичне продовження після застосування на початку етапу
- [task_20261031_211349_adopt-token-economizer](task_20261031_211349_adopt-token-economizer.md) — `d4fbce3a` — `done` — Аналіз запозичень з TokenEconomizer (advisory, `docs/ext_adoption/`)
- [task_20261029_073500_session-title](task_20261029_073500_session-title.md) — `72a009d8` — `done` — Заголовок сесії за темою задачі: фаза 48 (C_CTX_03_12, SP_CTX_02_70–02_74)
- [task_20261019_155837_adopt-context-mode](task_20261019_155837_adopt-context-mode.md) — `9841457b` — `done` — Аналіз запозичень з context-mode (advisory, `docs/ext_adoption/`)

- [task_PL_AUD_CTX](task_PL_AUD_CTX.md) — done 2026-10-11 — рефакторинг context-editor за аудитом коду: 12 фаз (+Ф6a), 528 → 677 тестів

---

*Tasks index is regenerable. Any dev-flow command may rebuild it by listing `task_*.md` files in this directory. See `phases/status.md` (dev-flow skill).*
