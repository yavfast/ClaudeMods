# Task: Концепт нового мода: кроки плану агента без запиту до моделі (M4 HarnessMM)

> **Task ID:** `task_20261218_103808_guarded-steps-mod`
> **Created:** 2026-12-18 10:38
> **Last updated:** 2026-12-19 15:17
> **Status:** `done`
> **Contributors:** `claude-session-9aeb611f`, `claude-session-79f7c881`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `plan` — `docs/next_steps.plan.md` (PL_NEXT), фаза 9 — серія verify S8 і встановлення (done); PL_NEXT completed |
| **Pipeline phase** | `implement` |
| **Role style** | `formal` — default for `implement` — see `references/role-styles.md` (dev-flow skill) |
| **Stage** | `working` — моди встановлені й працюють у кожній сесії цієї машини (CLAUDE.md, «Live testing») |
| **Traceable ID** | `C_NEXT` — мод `next-steps` (розробник, інтерв'ю раунд 2) |

## Intent

- **Goal (why):** кожен крок агента — запит до моделі (≈ 2 с і ≈ $0,012 з вагами кешу при 57k, спайк guarded_steps Q3). Розробник: «Якщо виграш 2 сек на крок, то це вже і є суттєвий виграш на довгих завданнях.» Розробник обрав місце механізму M4: «Новий мод (Recommended)» (AskUserQuestion «Де M4», 2026-12-18).
- **Target state:** агент може дати моду план наступних дій з умовами на результат попередньої; мод виконує кроки, чиї умови справдилися, без запиту до моделі, кожен позначений як виклик мода з назвою автора, і повертає хід моделі за будь-якої невизначеності. Розробник: «Всі додадкові виклики повинні позначатися як додаткові виклики від інструменту з назвою автора. Агент може сам спланувати такі виклики або усвідомлювати їх наявність.»; «Навичка ClaudeMods надає можливість та приклади, а агент вже приймає самостійно рішення, як цим користуватися.»
- **Expected result:** концепт нового мода в `docs/` з рішеннями розробника за розвилками; далі специфікація, план і код у `mods/` (inferred).

## Outcome

мод `next-steps` реалізовано й встановлено (PL_NEXT completed, фази 1–9): інструмент `plan` зі скриптом підмножини JavaScript Code Mode, кроки без запиту до моделі з позначкою автора, дозвіл за SP_NEXT_DEC_18, навичка `next-steps:writing-plans`; серія S8 — у acceptEdits хід коротший на 1,8–3,9 с, злам кешу після довгого плану (6 кроків — влучав, 8 — ні), DEC_06 закрито розробником; user scope, `next-steps` вище `named-values` в `enabledPlugins`; todo TD_20261219_143834.

**Commits:** 11 комітів, c60335c (2026-12-18) … 0438f6a (2026-12-19) — `git log -- .dev_flow/tasks/task_20261218_103808_guarded-steps-mod.md`

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Adoption | `docs/ext_adoption/harness-mm.md` | M4 — джерело механізму — `claude-session-9aeb611f` |
| Adoption | `docs/ext_adoption/harness-mm.concept.md` | §2.3–§2.9: GDR, CCS, контракт банку, сертифікат заміни — `claude-session-9aeb611f` |
| Spike | `docs/guarded_steps.spike.md` | Q1–Q3 факти хоста, альтернативи 1–5 — `claude-session-9aeb611f` |
| Skill | `.dev_flow/skills/claude-code/plugin-hooks-steps.md` | пп. 191–192, 194–196 (191 перенесено з `plugin-hooks-context.md`) — `claude-session-9aeb611f` |
| Cache | `.dev_flow/cache/live-test/guarded-steps-probe/` | зонд, прогони r1–r9 — `claude-session-9aeb611f` |

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261218_103808_guarded-steps-mod.md`.
