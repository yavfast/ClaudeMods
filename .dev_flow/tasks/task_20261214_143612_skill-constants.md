# Task: Константи без кроку створення: теки навичок і сесії як вбудовані значення named-values

> **Task ID:** `task_20261214_143612_skill-constants` (filename without `.md`)
> **Created:** 2026-12-14 14:36
> **Last updated:** 2026-12-14 15:50
> **Status:** `done`
> **Contributors:** `a2a3a659`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `plan` — фаза 12 PL_NVAL, `docs/named_values.p12.plan.md` |
| **Pipeline phase** | `done` |
| **Role style** | `meticulous` — review |
| **Stage** | `prototype` — мод named-values установлено на машині розробника в області user; зовнішніх користувачів немає |
| **Traceable ID** | `C_NVAL` / `SP_NVAL` / `PL_NVAL` |

## Intent

- **Goal (why):** агент пише повний шлях там, де немає константи; створити константу сам агент не здогадується (0 створених за 14 прогонів спайку named_values_aliases). Розробник: «1a, 1b» з рекомендацій агента — «Прибрати крок „створити аліас“ … Заздалегідь створені константи … Автоматичні константи від мода. Корінь навички, коли її завантажують …, сесійні теки, клони в ext_repos/».
- **Target state:** 1a — у GLOBAL записано константи RO тек навичок, якими користуються сесії машини; 1b — мод сам дає вбудовані константи тек навичок (і тек сесії), тож вони є з вмістом у переліку на початку сесії, у рядку субагента і в нагадуванні ConstantHint без жодного кроку агента.
- **Expected result:** у сесії, що працює з навичкою dev-flow, команди Bash з шляхами до теки навички йдуть через посилання; частку міряють скрипти аналізу транскриптів (`.dev_flow/cache/live-test/named-values-transcripts/`) так само, як до зміни.
- **Outcome check:** частка посилань серед шляхів теки навички dev-flow у Bash головного агента й субагентів — trigger: три сесії з dev-flow після коміту реалізації 1b (inferred)

## Description

Задача виросла з аналізу рекомендацій агента щодо аліасів (`/dev-flow do`, маршрут `ask`) і питання розробника, чи агенти не сприймають неправильно знак `※`. Відповідь за транскриптами: ні — 12 відмов на 1747 викликів з посиланнями за 200 сесій, усі навмисні тести або імена, яких ще не було; неправильно записаної форми жодної. Де константа є, Bash має посилання в 77–98 % викликів (4 сесії opus після протоколу аліасів, субагенти так само); повні шляхи лишаються там, де константи немає (тека навички dev-flow — 34–115 разів за сесію), і в `file_path` Read/Write/Edit (посилання в 0–4 з 11–104 викликів, ConstantHint діє лише на Bash). Сесія 4sharedFlutter (80371896) показала норму: 184 з 190 команд Bash з посиланням, дві константи RO для хешів дерева git створено самим агентом. — `a2a3a659`

## Subtasks

### Subtask: 1a константи GLOBAL; 1b вбудовані константи тек навичок і сесії
> Author: `a2a3a659` — Created: 14:36 — Last updated: 15:50 — Status: `done`

**Goal:** записати константи GLOBAL тек навичок (1a) і спроєктувати вбудовані константи мода для тек навичок і сесії (1b): концепт, специфікація, план фази 12 до погодження дизайну.

**Phase start:** `▶ implement · chat uk / docs uk · style focused · rules mods/*/hooks/**: CONC-01..03, STRUCT-01..09, ERR-01, PERF-01..03; docs: DOC-01, DOC-02; process: PROC-01 · skills claude-code: plugin-hooks-api, plugin-hooks-lists, plugin-hooks-context (stale); build: RunMap (stale); context-editing: NamedValuesEvidence (current) · tools — · stage prototype`

**Progress:**
- [x] Факти: скан шляхів 40 сесій, скан форм посилань 60 сесій, відмов 200 сесій, записів `values` 120 сесій; розбір сесій 80371896, dcc243e8, c5a0168e, 39577d24 (скрипти в `.dev_flow/cache/live-test/named-values-transcripts/`)
- [x] Питання про знак `※` — відповідь розробникові (не проблема)
- [x] 1a — константи GLOBAL RO `dev_flow`, `jira_usage` (`~/.claude/named-values/global.toml`), перевірені в Bash і в `file_path` Read
- [x] Розвилка 1b — розробник: «Без спайку → концепт (Recommended)»
- [x] Концепт: [C_NVAL_DEC_21](../../docs/named_values.concept.md#C_NVAL_DEC_21) — розвилки розробника: «skill_dev_flow (Рекомендовано)», «Людини й проєкту (Рекомендовано)», «Транскрипти й пам'ять (Рекомендовано)»; 3.5, 3.8, 3.10, 2.1, 4.1, 4.2, DEC_14/DEC_20 Revised, глосарій; гейт Concept → Spec пройдено; phase checklist: `.dev_flow/checklists/concept.md` written
- [x] Специфікація SP_NVAL: storage §01_06, §02_02, §02_14, новий §02_15 FindSkills; data §01_08–§01_11 (TOOL_DESCRIPTION, BUILTIN_ABSENT, BUILTINS, SKILL_PREFIX, SKILL_FILE, MEMORY_FOLDER, `transcriptsDir`, `memoryDir`, `skills`, SkillFolder); refs і tool — `NV_RESERVED` для префікса; hooks §02_12 «Межі»; парасолька §03_01, §06_01, [SP_NVAL_DEC_15](../../docs/named_values.sp.md#SP_NVAL_DEC_15) (agent); verify §05_01, §05_03, §05_04; `docs/_index.md`; гейт Spec → Plan пройдено; phase checklist: `.dev_flow/checklists/spec.md` written
- [x] План: [named_values.p12.plan.md](../../docs/named_values.p12.plan.md) — фаза 12, кроки A–I; крок A — пункти беклогу «Дублі в коді мода» і «Видалення значення з іменем, яке стало вбудованим пізніше» (тригери спрацьовують від правок фази); у беклог PL_NVAL — 2b і 2c
- [x] Погодження дизайну — **Design sign-off:** 2026-12-14 15:08 — розробник: «Так, реалізуй фазу 12 (Рекомендовано)».
- [x] Реалізація фази 12, кроки A–H: `texts.ts` (BUILTINS, BUILTIN_CONSTANTS, SKILL_PREFIX, SKILL_FILE, MEMORY_FOLDER, BUILTIN_ABSENT, SKILL_ABSENT, FLAGS, TOOL_DESCRIPTION 3 431), новий `skills.ts` (FindSkills), `space.ts` (порти, пам'ять `skills`, `transcriptsDir`/`memoryDir`/`skills`, `isObject`), `resolve.ts` (`runtimeOwns`, `absentReason`, ListValues, ListConstants), `refs.ts`, `tool.ts`, `card.ts`, `register.ts`; тести — новий `skills.test.ts` (8 тестів), фікстури; навичка й `skill-check.sh`; README, CLAUDE.md, `_framework.md`, карта; `Test set:` увесь мод (150 тестів, 1,6 с), `tsc`, `claude plugin validate`, `skill-check.sh` — пройдено; phase checklist: `.dev_flow/checklists/implement.md` written
- [x] Рецензія, раунд 1 (full, standard, базова точка `77541d03`): WARNINGS — 11 зауважень should і prefer, блокувальних немає; виправлено всі 11 (`configFolder` у `space.ts`, FindSkills — кодові точки й пропуск окремої теки на збої хоста, речення про граматику в `SKILL.md`, псевдокод §02_02, перелік перевірок §01_11, SKILL_ABSENT у §01_08, статус фази в парасольці, зв'язок FLAGS у кроці A, причини збереження тестів, фаза задачі на дашборді); тести 150 pass, `tsc`, validate, skill-check
- [x] Рецензія, раунд 2 (confirm, дельта `77541d03` → `4b8c2a8d`): 10 зауважень прийнято, регресій немає; лишалось 8 — тест «Тексти» без причини збереження: перевірки злито з тестом текстів фази 11 (`tool.test.ts`), окремий тест прибрано; псевдокод §02_15 у порядку коду; 149 тестів, `tsc`
- [x] Живий крок I (verify): серія 1 VS Code після `/reload-plugins` розробника і серія 2 CLI stream-json sonnet — pass; `memory_dir` без теки — unobserved (хост створює теку `memory`); протокол `.dev_flow/cache/live-test/named-values-skills/protocol.md`; Result фази 12, статуси плану `completed`
- [x] Погодження коміту — розробник: «Так, коміть»; push — «Ні, лише коміт»; трейлери `Keep-Test` для 7 тестів `skills.test.ts`

**Permanent tests (keep reasons):** `tests/skills.test.ts` — FindSkills «імена й теки» `spec` (§05_01 keep); FindSkills «один пошук і збої» `complex` (один пошук на процес при паралельних операціях, ізоляція збоїв, тека налаштувань); Resolve «теки навичок і сесії» `spec` (§05_01 keep); ListConstants «теки навичок і сесії» `complex` (порядок джерел, затінення, нагадування); «Навичка посеред процесу», «Корінь проєкту — домашня тека», «Константа простору з тим самим вмістом» `complex` (пам'ять процесу, одна тека для двох областей, дедуплікація за порядком ListConstants); перевірки рядка «Тексти: теки навичок і сесії» злито з тестом текстів фази 11 у `tool.test.ts` (окремого тесту немає).

**Activity:**
- 14:36 — 1b без спайку: канал «у мить завантаження навички» (рядок `Base directory for this skill:` у `skill.prompt`, plugin-hooks 143: обходиться sec-default для мода рівня user) лишається відкритим рішенням з тригером; перевірка ефекту — тими самими скриптами аналізу транскриптів

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Concept | `docs/named_values.concept.md` | DEC_14 вбудовані значення, DEC_18 протокол і V3, DEC_19–20 константи на старті — `a2a3a659` |
| Concept | `docs/named_values.mechanisms.concept.md` | 3.5 простори й вбудовані значення, 3.10 константи й перелік на початку сесії — `a2a3a659` |
| Spike | `docs/named_values_aliases.spike.md` | V0–V4: агенти не створюють констант; V1 константи з вмістом дають посилання — `a2a3a659` |
| Cache | `.dev_flow/cache/live-test/named-values-transcripts/` | скрипти аналізу транскриптів (посилання, шляхи, відмови, записи) — `a2a3a659` |
| Task | `tasks/task_20261213_133158_verify-aliases.md` | фаза 11: `scratchpad`, `git_root`, ConstantHint — `a2a3a659` |

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over (identity → severity, recurrence, prescribed fix[, bypassed list]) |
|-------|-------|------|-------|----------|---------|--------------------------------------------------------------------------------|
| 1 | full (round 1) | full | standard — стандартна зміна за наявними контрактами, критичність supporting | `77541d033e52df67a8799e4e6c1662eb16bdfe79` | WARNINGS | — (11 зауважень should і prefer виправлено до підтвердження; STRUCT-02 і DOC-01 — `fail`, записів журналу втручань для них немає) |
| 2 | delta `77541d03` → `4b8c2a8d` | confirm | — | `4b8c2a8d3ae961ce9f0bd666e2a63bfb3f6efced` | FAIL (дорадче) | `skills.test.ts#test_economy:Тексти` → should, 1, прибрати тест або позначити рядок `keep` — виправлено: перевірки злито з тестом фази 11, тест прибрано (механічна перевірка: 149 тестів) |

## Shared Activity Log

- 14:36 [a2a3a659] — created task
- 15:06 [a2a3a659] — план фази 12: з беклогу PL_NVAL у крок A узято два пункти, чиї тригери спрацьовують від правок фази (рішення агента)
- 15:40 [a2a3a659] — рецензія раунд 1: WARNINGS, усі 11 зауважень виправлено; правило теки налаштувань перенесено з `register.ts` у `space.ts` (STRUCT-02)
- 15:46 [a2a3a659] — рецензія раунд 2 (confirm): 10 прийнято, тест «Тексти» злито з тестом фази 11; живий крок I — обидві серії pass; хост 2.1.346 створює порожню теку `memory` нового проєкту
- 15:50 [a2a3a659] — задачу закрито: фаза 12 PL_NVAL, план `completed`; перевірка результату — запис OUT_20261214_01 у `evidence/ledger.yaml`

## Proportionality

- created константи GLOBAL readonly `dev_flow`, `jira_usage` (крок 1a; після фази 12 дублюють вбудовані `skill_dev_flow`, `skill_jira_usage`) — `~/.claude/named-values/global.toml` — [a2a3a659] 2026-12-14

---

*This is a shared file. Each contributor owns their own subtask block and their own tagged entries in shared sections (Description paragraphs, Coordination Notes, Blocking Issues, Proportionality records, Relevant Context rows, Activity Log entries). Do not refactor others' content. Coordinate via Coordination Notes. See `phases/status.md` (dev-flow skill) for the full protocol.*
