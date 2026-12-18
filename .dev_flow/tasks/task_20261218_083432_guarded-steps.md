# Task: Спайк M4 HarnessMM — крок без запиту до моделі через `turn.step`

> **Task ID:** `task_20261218_083432_guarded-steps`
> **Created:** 2026-12-18 08:34
> **Last updated:** 2026-12-18 09:26
> **Status:** `done`
> **Contributors:** `claude-session-9aeb611f`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `research` — [docs/guarded_steps.spike.md](../../docs/guarded_steps.spike.md) |
| **Pipeline phase** | `done` |
| **Role style** | `meticulous` — `review` за мапою (фаза `research` — `exploratory`) — see `references/role-styles.md` (dev-flow skill) |
| **Stage** | `working` — моди встановлені й працюють у кожній сесії цієї машини (CLAUDE.md, «Live testing») |
| **Traceable ID** | `n/a` (спайк; ціль — M4 [harness-mm.md](../../docs/ext_adoption/harness-mm.md)) |

## Intent

- **Goal (why):** зняти невідоме, через яке M4 відкладено (розробник: «Досліди M4»): чи дає хост точку, де мод виконує наперед сплановану дію без запиту до моделі, чи переживає це API з мисленням і скільки це насправді заощаджує на Claude.
- **Target state:** спайк `docs/guarded_steps.spike.md` з вердиктом по трьох питаннях; довговічні факти хоста — у навичці `claude-code`.
- **Expected result:** знання й варіанти для майбутнього концепту; без коду мода, без рішень дизайну.

## Subtasks

### Subtask: research
> Author: `claude-session-9aeb611f` — Created: 08:34 — Last updated: 09:14 — Status: `done`

**Goal:** спайк single: зонд-плагін рівня user, живі прогони на sonnet, висновок.

**Phase start:** `▶ research · chat uk / docs uk · style exploratory · rules docs: DOC-01, DOC-02 (docs/**); process: PROC-01 (.dev_flow/tasks/**, active_context.md) · skills claude-code (за темою: plugin-hooks-api, -commands, -context; stale за `_index.yaml`), context-editing (фаза research) · tools — · stage working`

**Progress:**
- [x] Старт: чекліст `.dev_flow/checklists/research.md` перегенеровано (новіші джерела — індекси проєкту; вміст не змінився). Задача adopt HarnessMM чекає погодження коміту — окрема задача.
- [x] Рамка спайку: 3 питання, обсяг codebase + prototype, time-box 1 сесія / ≤ 12 прогонів / ≤ $3, режим single; рядок у `docs/_index.md`.
- [x] Дослідження (дослідник, субагент, 9 прогонів r1–r9 на `claude-sonnet-5-5`, ≈ $1,67 з $3): спайк `concluded` — Q1 так (крок без запиту, звичайний шлях дозволу; у режимі auto — fail closed без `allow` плагіна), Q2 так (наступний запит з мисленням, наступний хід і `--resume` прийнято; sec-default `turn.step` не оминав), Q3 — прибраний крок ≈ $0,0121 з вагами кешу проти $0,1184 без них, чистий виграш ≈ $0,008 і ≈ 2 с при 57k.
- [x] Точкова перевірка висновків: r5 — 4 запити `[API REQUEST]` проти 5 у r2; у журналі r5 — «answered turn.step without next()», «a hook answered without the request»; r6 — «Auto mode classifier unavailable … (fail closed)»; рядок транскрипту — `msg_hook_<uuid>`, нульовий `usage`, `answeredWithoutRequest: true`.
- [x] Step 4: пункт 191 навички `claude-code` (`plugin-hooks-context.md`, рядок у `plugin-hooks.md`, `_index.yaml` домену; файл 3974 слова); зонд і прогони — `.dev_flow/cache/live-test/guarded-steps-probe/` із записом у `.dev_flow/cache/_index.yaml`; спайк — «Artifacts to keep»; рядок `docs/_index.md` → concluded.
- [x] Step 5: `DEC_NN` спайк не закриває; концепту M4 немає — висновок розблоковує рішення розробника щодо M4 ([harness-mm.md](../../docs/ext_adoption/harness-mm.md) не змінювано: його задача чекає коміту).
- [x] Звіт розробнику (Step 6): вердикти Q1–Q3, збережене, відкриті питання; розробник — «Продовжуй» на «Запустити рецензію спайка й закомітити обидві задачі окремими комітами?».
- [x] Step 5 після коміту adopt (`3b0b62b`): у M4 [harness-mm.md](../../docs/ext_adoption/harness-mm.md) — результат спайка й рядок Changelog; вердикт і тригер M4 не змінено.
- [x] Work list `research` walked — end items 7 (— 1) · check 1 · report 0 · open 0


**Activity:**
- 08:34 — Cost gate: розробник прямо попросив дослідити («Досліди M4»), тож вилку A/B/C не показано; рамка й межі — у спайку.
- 08:55 — Friction дослідника: (1) sonnet 5.5 мислить лише з `alwaysThinkingEnabled` + `--effort max` і промптом, що вимагає міркування (r1 з `--effort high` — без thinking); зайвий прогін — тепер в умовах пункту 191; (2) дельти вкладень MCP першого ходу (11 465 токенів запису кешу) зіпсували r1 для Q3 — потрібен розігрівний хід; (3) питання промпту про авторство змішало спостереження про довше міркування — лишено відкритим питанням.
- 08:55 — Побічні сліди прогонів поза текою зонда: 8 транскриптів (r8 — продовження r3) у `~/.claude/projects/-tmp-claudemods-scratch-guarded-steps-probe-w/`, сховища керованих модів цих сесій (прибирають їхні свіпи), значення SESSION `gs_dir`.

### Subtask: review
> Author: `claude-session-9aeb611f` — Created: 09:14 — Last updated: 09:26 — Status: `done`

**Goal:** рецензія перед комітом субагентом із чистим контекстом.

**Phase start:** `▶ review · chat uk / docs uk · style meticulous · rules docs: DOC-01, DOC-02 (docs/**); process: PROC-01 (.dev_flow/tasks/**, active_context.md) · skills — (рівень formal: не в брифі) · tools — · stage working`

**Progress:**
- [x] Чекліст `.dev_flow/checklists/review.md` свіжий (перегенеровано о 08:05, mtime файлу; нові зміни джерел — лише `docs/_index.md`, `.dev_flow/skills/claude-code/_index.yaml` цієї задачі, набори правил і навичок ті самі).
- [x] Раунд 1: знімок — дерево `621fc8be`; обсяг — уся різниця задачі відносно `3b0b62b`; режим `full`; рівень `formal` — у різниці немає виконуваного коду, контракту чи механізму: спайк, пункт навички знань, рядки індексів, пункт advisory-документа, файли задачі. Stage `working` не змінюється. Бриф дозволив відкривати докази зонда й транскрипти лише для звірки цитат і чисел.
- [x] Раунд 1 — FAIL: 4 знахідки `should` (blocking за unstated criticality), 10 попереджень `prefer`. B1 підтверджено (r9: два рядки з одним `msg_hook_…` — `text` і `tool_use`); твердження «вищі хуки бачать крок» (рецензент не встановив) переформульовано за порядком ланцюга в журналі r5 (`context-editor, gs-probe, visual`; «nothing beneath it ran»).
- [x] Виправлення: B1 — пункт 191: `text` — окремий рядок з тим самим `message.id`; B2 — `--resume` лише для (a), (b)/(c) — у відкритих питаннях Entry 4; B3 — `harness-mm.md`: чотири рядки «зонд ще не зроблено» й ще два «наживо не перевірено» (Мета, Джерела) вирівняно з результатом; B4 — цифри thinking по прогонах. W1–W10 застосовано (≈ 11–31 мс, шапка `harness-mm.md`, вісім транскриптів і хто їх прибирає, дві частини різниці r5/r2, зайву рекомендацію прибрано, мітка шаблону, шляхи Entry 2 на кеш, `updated` `plugin-hooks.md`, рядки задачі, висяче посилання `out/latest` у кеші прибрано).
- [x] Раунд 2 — `confirm`, PASS: дельта `621fc8be`→`92c0b3e7` містить усі чотири приписані виправлення й попередження (перевірено пошуком); посилання 108, 0 зламаних; пункт 191 — 3985 слів; тест-набору немає.
- [x] Погодження коміту: розробник — «Продовжуй» на «Запустити рецензію спайка й закомітити обидві задачі окремими комітами?»; закриття — у цьому коміті.
- [x] Work list `review` walked — end items 9 (— 2) · check 1 · report 0 · open 0

**Activity:**
- 09:14 — Ворота Test → Review: `n/a` — для документів тест-набору немає.

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over |
|-------|-------|------|-------|----------|---------|------------|
| 1 | full (уся різниця задачі відносно `3b0b62b`) | full | formal — у різниці немає виконуваного коду, контракту чи механізму | `621fc8be` | FAIL — 4 `should`, 10 попереджень `prefer` | B1 пункт 191: `text` «в той самий рядок» (should, 1) — окремий рядок з тим самим `message.id`; B2 `--resume` заявлено для (b), (c) (should, 1) — лише (a), решта у відкриті питання; B3 `harness-mm.md` — рядки «зонд ще не зроблено» поруч з результатом (should, 1) — вирівняти; B4 цифри thinking r2 (should, 1) — по прогонах |
| 2 | delta ∪ carry-over | confirm | — | `92c0b3e7` | PASS | — |

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Doc | `docs/ext_adoption/harness-mm.md` | M4 — пункт, який спайк розблоковує — `claude-session-9aeb611f` |
| Probe | `.dev_flow/proto/trailer/` | наявний зонд `turn.step` (пункти 78–79), основа нового — `claude-session-9aeb611f` |

## Shared Activity Log
- 2026-12-18 09:26 `{s:pin}` [claude-session-9aeb611f] — спайк guarded_steps concluded: хук `turn.step` без `next` виконує свій виклик без запиту до API звичайним шляхом дозволу (у режимі auto — fail closed без `allow` плагіна); наступний запит з мисленням приймається; прибраний крок ≈ 0,012 $ з вагами кешу. Навичка `claude-code` — пункт 191; зонд і прогони — `.dev_flow/cache/live-test/guarded-steps-probe/`; результат — у M4 `harness-mm.md`. Рецензія: раунд 1 FAIL (4 should) → раунд 2 confirm PASS.
