# Task: правило відповіді на прохання відкрити навичку — моди visual, named-values, next-steps, usage-limits

> **Task ID:** `task_20261229_105706_skill-refusal-mods`
> **Created:** 2026-12-29 10:58
> **Last updated:** 2026-12-29 12:30
> **Status:** `done`
> **Contributors:** `38e3789b`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | код `mods/visual`, `mods/named-values`, `mods/next-steps` за PL_VIS_P21, PL_SESS_P26, PL_NVAL_P14, PL_NEXT_P10 |
| **Pipeline phase** | `verify` |
| **Role style** | `meticulous` — default |
| **Stage** | `working` — моди встановлені й працюють у кожній сесії цієї машини |
| **Traceable ID** | C_VIS_DEC_24, C_SESS_DEC_40, C_NVAL_DEC_25, C_NEXT_DEC_13, C_LIM_DEC_13; SP_VIS_02_24, SP_NVAL_02_20, SP_NEXT_02_12 |

## Intent

- **Goal (why):** правило розробника від 2026-12-27: «коли агент бачить рекомендацю про використання навички та не хоче її використовувати, то він повинен аргументувати таку відмову у чаті та сформулювати умови, за яких він її застосує. Для цього він повинен прочитати відповідний SKILL.md». У context-editor його зроблено фазою 51 (C_CTX_DEC_49, C_CTX_DEC_50); решта модів просить відкрити навичку без цього правила, і агент оминає прохання мовчки.
- **Target state:** кожне прохання відкрити навичку в модах `visual`, `named-values`, `next-steps`, `usage-limits` каже, що агент винен: працювати за навичкою або, прочитавши її, сказати людині в чаті причину відмови й умову, за якої він її застосує. Мод нічого не блокує й не перевіряє (inferred: як у фазі 51).
- **Expected result:** у живих прогонах на Opus 5.6 і Sonnet 5.6 агент перед першим використанням інструмента відкриває навичку або відповідає причиною й умовою (inferred: як сценарії S1–S3 фази 51).
- **Outcome check:** частка сесій, де навичку мода відкрито до другого виклику його інструмента (`show`, `values`, `plan`), за журналами (`skill_use.py`: до зміни 5 з 8, 0 з 5, 1 з 4) — trigger: 30 нових сесій з викликами цих інструментів після коміту; нижче за 2 з 3 → варіант B (рядок до промпту), Revisit рішень C_VIS_DEC_24, C_NVAL_DEC_25, C_NEXT_DEC_13.

## Description

Виконує запис `TD_20261227_124400_skill-refusal-other-mods` (тригер — живий результат фази 51 PL_CTX на Opus 5.6 і Sonnet 5.6 — настав 2026-12-27: S1–S3 pass).

Вимір на журналах сесій від 2026-12-24 (`skill_use.py` у теці сесії, 75 сесій з викликами; проби відкинуто): навичку відкрито до першого використання інструмента — `session_view` op plan 28 з 29 справжніх сесій (прохання йде рядком до промпту: умова, дія, порядок), `show` 5 з 8, `plan` мода next-steps 1 з 4, `values` 0 з 5, `limits` 0 з 3 (прохання лише в описі інструмента); 31 сесія писала посилання named-values, не відкривши навички.

## Subtasks

### Subtask: Проєкт змін і реалізація
> Author: `38e3789b` — Created: 10:58 — Last updated: 12:30 — Status: `done`

**Goal:** рішення концепту про форму правила в чотирьох модах, специфікація, план; після згоди розробника — тексти й код, тести, рецензія, живі прогони.

**Phase start:** `▶ verify · chat українська / docs українська · style meticulous · rules DOC-01..02, PROC-01, CONC/STRUCT/ERR/PERF (mods/*/hooks) · skills build/run-map, claude-code/plugin-hooks* · tools — · stage working`

**Progress:**
- [x] Маршрут: standard → concept (запис todo називає фазу concept; рішення про форму правила — рівня концепту), нова задача, upstream: 0 incoming · 1 unpushed
- [x] Вимір: частка сесій, де навичку відкрито до першого використання інструмента (числа — в Description)
- [x] Розвилки концепту — розробник у діалозі: форма для навичок при інструменті (show, values, plan мода next-steps) — «A — у результаті першого виклику»; usage-limits — «C — лишити як є»
- [x] Концепт: C_VIS_DEC_24, C_SESS_DEC_40, C_NVAL_DEC_25, C_NEXT_DEC_13 (розробник), C_LIM_DEC_13 (розробник: без змін); механізми 3.4 C_VIS, 3.1–3.2 C_SESS, 3.9 C_NVAL, 3.7 C_NEXT; термін глосарію «Прохання при першому виклику»
- [x] Специфікація: SkillAsk — SP_VIS_02_24, SP_NVAL_02_20, SP_NEXT_02_12; тексти SP_VIS_02_06, SP_SESS_02_01/02_05/02_34/02_25, data §01_08 SP_NVAL, SP_NEXT_02_01; SP_VIS_DEC_22 (agent: читання рядків розмови в мить першого виклику, рядок у `context`)
- [x] План: PL_VIS_P21 (visual.p21.plan.md), PL_SESS_P26 (session_view.p26.plan.md), PL_NVAL_P14 (named_values.p14.plan.md), PL_NEXT_P10 (next_steps.plan.md)
- [x] Design sign-off — форма правила: «A — у результаті першого виклику» (розробник); usage-limits: «C — лишити як є» (розробник); схвалено («Так, реалізовувати»): тексти CL/CLP/CLS/CLM і SKILL_ASK, SP_VIS_DEC_22 (agent · spec), плани PL_VIS_P21, PL_SESS_P26, PL_NVAL_P14, PL_NEXT_P10
- [x] Work list `concept` walked — end items 15 (— 0) · check 0 · report 2 · open 0
- [x] Код: тексти (PL_SESS_P26), `hooks/skillask.ts` і зв'язування у visual (PL_VIS_P21), named-values (PL_NVAL_P14), next-steps (PL_NEXT_P10); тести `tests/skillask.test.ts` у трьох модах
- [x] Тести задачі: visual 98 (6 файлів), named-values 77 (7), next-steps 36 (8); `tsc` ×3 чисто; validate ×3; skill-check ×3
- [x] Жива проба хоста до рецензії (драйвер `.dev_flow/cache/live-test/skill-ask/live.py`, хост 2.1.358, 17 прогонів): direct — рядок у відповіді першого виклику 10 з 10; natural — навичку відкрито до першого виклику 6 з 6, рядка немає; `show same` — `Skill` і `show` в одній відповіді, рядка немає
- [x] Рядок SKILL_ASK мода named-values уточнено після проби: «before your next call that names, reads or uses a value» (було «before you name, capture or hand over a value»: 2 з 3 прогонів відклали навичку без читання; після зміни 3 з 3 відкрили її перед наступним викликом)
- [x] Docs sync: `docs/_framework.md` (три модулі), `CLAUDE.md`, `.session-view/map.json` (перевірено: 51 об'єкт, ok), plugin-hooks 215, специфікації цитують пункт 215, `.dev_flow/cache/_index.yaml`, run-map
- [x] Work list `implement` walked — end items 10 (— 0) · check 0 · report 6 · open 0
- [x] Рецензія, раунд 1 (full, standard, знімок 84df18c): WARNINGS — жодної `must`; шість `should` (F1–F6: за матеріальністю advisory або deferrable, блокувальних немає) і п'ять `prefer`; застосовано F1, F2, F4, F6 і зауваги (записи виправлень нижче), F5 — у verify разом зі статусами планів, F3 — розвилка рівня концепту, розробникові
- [x] F3 — розробник у діалозі: «Лишити широкий рядок»; речення Rationale C_NVAL_DEC_25 і механізм 3.9 узгоджено з рядком, опис інструмента без змін
- [x] Раунд 2 `confirm` (головний контекст): дельта 84df18c → d373463 відповідає приписаним виправленням; `tsc` visual чисто, тести visual 103 pass (8 файлів), validate пройшов; код named-values і next-steps у дельті не мінявся — їхні записи прогонів чинні
- [x] Work list `review` walked — end items 11 (— 0) · check 0 · report 9 · open 0
- [x] Verify: регресія — набори тестів задачі (visual 103, named-values 77, next-steps 36; записи named-values і next-steps чинні, їхній код після прогонів не мінявся); наживо — 18 прогонів (17 до рецензії, `show direct` Sonnet після виправлення F1: pass); Result і статуси у PL_VIS_P21, PL_SESS_P26, PL_NVAL_P14, PL_NEXT_P10, парасольки й `docs/_index.md` (F5); unobserved — термінал, `--resume`, субагент, повні набори тестів модів
- [x] Intent verdict: met — у живих прогонах на обох моделях агент відкриває навичку до першого виклику (natural 6 з 6) або перед наступним після рядка (direct, текст у коді: 8 з 8); usage-limits без змін за рішенням розробника; outcome pending — вимір за журналами після 30 сесій
- [x] Work list `verify` walked — end items 14 (— 0) · check 0 · report 10 · open 0
- [x] Commit sign-off: розробник — «Так, комітити»; push — «Запушити»

**Test report — keep reasons** (трейлери `Keep-Test:` коміту; сім нових постійних тестів у трьох нових файлах `tests/skillask.test.ts`):
- visual «SkillOpened: a Skill call of the skill, …» — complex: розбір рядків розмови (виклик `Skill` з похилою рискою й пробілами, команда людини в рамці `<command-name>`, цитата асистента не рахується); контракт SP_VIS_02_24
- visual «SkillAsk: the line once per session, …» — complex: стан «раз на сесію» з вартою паралельного виклику й звільненням після збою читання (CONC-03, ERR-01)
- named-values «SkillOpened: …» — complex: той самий розбір у власному модулі мода (моди не імпортують один одного); SP_NVAL_02_20
- named-values «the first values call of the main agent without the skill carries the request once; …» — complex: гілка власного інструмента в `onToolCall` (головний агент, не `guide`, не відмова, навичку не відкрито) після Mask
- next-steps «SkillOpened: …» — complex: той самий розбір у модулі мода; SP_NEXT_02_12
- next-steps «the first accepted plan of the main agent without the skill carries the request once; …» — complex: `planCall` додає `context` лише прийнятому плану головного агента; відмова сесію не позначає
- next-steps «SkillAsk: a parallel call gets none; a failed read …» — complex: варта `busy` і її звільнення після збою порту

**Test set (файли):** visual — `skillask`, `notation`, `session.measure`, `session.agentplan`, `session.map`, `tools` (98 pass; після виправлення F1 ще `session.summary`, `session.use`: 103 pass); named-values — `agents`, `calls`, `constants`, `skillask`, `start`, `templatehooks`, `tool` (77 pass); next-steps — `invariants`, `permission`, `receipt`, `run`, `skillask`, `step`, `stops`, `texts` (36 pass)

**Activity:**
- 12:30 — commit sign-off: «Так, комітити», push схвалено; задачу закрито
- 12:28 — verify: живий прогін після F1 pass; Result і статуси фаз записано; урок рецензії — у накладку рецензента (набір тестів файлами, варіанти діалогу, усі пункти plugin-hooks про те саме читання) і в профіль (форма grep для `.wdiff`)
- 12:24 — рецензію закрито: раунд 1 WARNINGS, раунд 2 confirm PASS; F3 вирішив розробник («Лишити широкий рядок»)
- 12:20 — рецензія, раунд 1: WARNINGS; тертя рецензента — бриф не ніс пунктів plugin-hooks 182 і 52 (знайшов пізнім grep), списку файлів набору тестів (його 7 файлів named-values дали 69, не 77) і текстів варіантів діалогу (C_SESS_DEC_40 не звірено зі словами розробника); перший `ls` теки дифів обрізано (повні шляхи); рядки `npm notice` перед виводом `tsc` схожі на пробний запуск
- 12:20 — рецензент лишив поза своєю текою: значення сесії `ws` (named-values, простір цієї сесії, зникне з її прибиранням) і, можливо, кеш `~/.npm/_npx`
- 12:20 — Spotted рецензента → три записи todo: TD_20261229_121925_repl-matcher-type, TD_20261229_121926_messages-current-call, TD_20261229_121927_framework-visual-count
- 11:55 — код і тести трьох модів готові; жива проба: рядок доходить у трьох формах відповіді хука; текст SKILL_ASK named-values уточнено
- 11:36 — design sign-off: розробник схвалив («Так, реалізовувати»)
- 11:31 — документи проєктування написано (концепт, специфікація, план); модуль `skillask.ts` у кожному з трьох модів, usage-limits без змін
- 11:18 — розробник обрав у діалозі: правило — рядком у результаті першого виклику інструмента без навички (visual show, named-values, next-steps); usage-limits без змін (навичка — довідка)
- 10:58 — задачу відкрито за записом todo й словом розробника («do TD_20261227_124400_skill-refusal-other-mods»)

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over (identity → severity, recurrence, prescribed fix[, bypassed list]) |
|-------|-------|------|-------|----------|---------|------|
| 1 | full | full | standard — виконуваний код у трьох модах, новий контракт SkillAsk, виклики з кількох модулів | 84df18c5807e0cb34d345f50ebb3ab95a7fe2fc3 | WARNINGS — блокувальних немає (F1, F5: should × peripheral → deferrable; F2: advisory для named-values, deferrable для visual і next-steps; F3, F4, F6: should × supporting → advisory) | — |
| 2 | delta | confirm | — | d373463b2a6cebd0ab9e6b834a3324b611ce0077 | PASS — застосовані зауваги раунду 1 підтверджено | — |

**Fix records:**
- 1 · F1 `mods/visual/hooks/skillask.ts:16` duplicate-literal — in the author's form (літерали `SKILL_TOOL`, `COMMAND_NAME`, `COMMAND_NAME_END` — у `hooks/constants.ts`; розбір назви лишився в `skillask.ts` з коментарем, чому не `commandOf`) · new facts: ядро не імпортує `session/` ← docs/_framework.md:100; розмітка команди хоста, plugin-hooks 150 ← mods/visual/hooks/session/text.ts:72 · other places: changed (`session/constants.ts` переекспортує, `session/text.ts` імпортує)
- 1 · F2 `docs/visual.sp.md:347` host-claim-wider-than-run — in the author's form · new facts: порядок рядків у прогоні `show same` (`CALL Skill`, `RESULT`, `CALL show`) ← звіт рецензента раунду 1 (журнал `live/show-same-sonnet.log`); пункти 52 і 182 розходяться ← .dev_flow/skills/claude-code/plugin-hooks.md:120, :250; оригінали в читанні ← plugin-hooks.md:81 (пункт 13); розмітка в `turn.start` ← plugin-hooks.md:218 (пункт 150); `commandOf` читає рядок розмови ← mods/context-editor/hooks/rows.ts:342–345; прогонів у терміналі, після `--resume` і з командою людини не було ← 17 журналів `live/*.log` (direct, natural, same) · other places: changed (три специфікації, пункт 215 у двох файлах навички)
- 1 · F4 `docs/named_values.sp.md:86` missing-index-entry — as prescribed · new facts: — · other places: —
- 1 · F6 `CLAUDE.md:117` plan-step-partly-done — as prescribed · new facts: — · other places: —
- 1 · заувага «втрачений рядок» `mods/visual/hooks/skillask.ts:71` — in the author's form (речення в «Межі» SP_VIS_02_24 і SP_NEXT_02_12; коду не змінено) · new facts: відповідь із `deny` картки захоплення не несе `context` знизу ← mods/named-values/hooks/calls.ts:157 і CLAUDE.md (абзац usage-limits: «those answer without the `context` a hook below them attached when a call captures its result into a value»); named-values стоїть вище за visual ← CLAUDE.md (абзац next-steps: «`visual` stands after `named-values`») · other places: left — SP_NVAL_02_20 уже каже це для захоплення `values`
- 1 · зауваги-дрібниці — as prescribed (`port.conversation()` у псевдокоді SP_NEXT_02_12; посилання на список повернення SP_CTX_02_81 ← docs/context_editor.reload.sp.md:183; «17 прогонів» ← 17 журналів `live/*.log`; тест рядка — `list`; порядок `skillask` → `calls` у `_framework.md` ← mods/named-values/hooks/calls.ts:13; глосарій «в одному процесі хоста») · new facts: названі · other places: changed
- 1 · F3 `mods/named-values/hooks/texts.ts:109` scope-contradiction — as prescribed (розробник у діалозі: «Лишити широкий рядок»; змінено речення Rationale C_NVAL_DEC_25 і механізм 3.9, текст рядка й опис інструмента без змін) · new facts: рядок приходить лише з першим викликом `values` ← docs/named_values.hooks.sp.md §02_20 «Коли»; 2 з 3 і 3 з 3 прогонів ← журнали `live/values-direct-*.log` · other places: changed (changelog концепту); left — TOOL_DESCRIPTION і опис навички кажуть про час до першого виклику

## Coordination Notes

- 10:58 [38e3789b] — upstream: 0 incoming · 1 unpushed (6d0cc3d, запас у текстах модів, 2026-12-29)

## Blocking Issues

—

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Task | [task_20261227_122619_suggestion-answer](task_20261227_122619_suggestion-answer.md) | фаза 51 PL_CTX: те саме правило в context-editor — `38e3789b` |
| Spec | `docs/context_editor.stageadvice.sp.md` | SP_CTX_02_85 AnswerText, SP_CTX_02_86 StartRequest — зразок форми — `38e3789b` |

## Shared Activity Log

- 2026-12-29 10:58 [38e3789b] — created task
- 2026-12-29 12:30 [38e3789b] — subtask "Проєкт змін і реалізація" → done; task done

---

*This is a shared file. Each contributor owns their own subtask block and their own tagged entries in shared sections. See `phases/status.md` (dev-flow skill) for the full protocol.*
