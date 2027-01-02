# Представлення сесії — Implementation Plan: фаза 23 — Час етапів, позначених пізно

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-23
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 23 — Час етапів, позначених пізно, і нотатки оповідача [DONE]  {#PL_SESS_P23}

**Depends on:** [Phase 2](./session_view.p02.plan.md#PL_SESS_P2) (вимір), [Phase 4](./session_view.p04.plan.md#PL_SESS_P4) (оповідач), [Phase 22](./session_view.p22.plan.md#PL_SESS_P22) (переприв'язка субагента, навичка плану).
**Implements:**
- Концепт: [C_SESS_DEC_37](./session_view.core.concept.md#C_SESS_DEC_37); [C_SESS 3.1](./session_view.core.concept.md#C_SESS_03_01) — перший план ведучого замінює й нотатки «з подій» (рішення розробника, 2026-12-22).
- Ядро: [SP_SESS_01_07](./session_view.measure.sp.md#SP_SESS_01_07) (`turn.tools`, `turn.usage`), [02_02](./session_view.core.sp.md#SP_SESS_02_02), [02_03](./session_view.measure.sp.md#SP_SESS_02_03) («Робота перед позначкою», «Спільний час»), [DEC_55](./session_view.core_decisions.sp.md#SP_SESS_DEC_55).
- Сторінка: [SP_SESS_01_13](./session_view.layout.sp.md#SP_SESS_01_13) (`with`), [01_14](./session_view.layout.sp.md#SP_SESS_01_14) (колонка часу).

**Verify:**
- [SP_SESS_05_01](./session_view.core_checks.sp.md#SP_SESS_05_01): «робота перед позначкою», «спільний час», «нотатки оповідача й перший план ведучого» — unit.
- Регресія: тести частини `session/` зелені; старі `view.json` і `measure.json` читаються.
- Правило спільного часу над збереженими сесіями від 2026-12-12: нулі названо спільним часом, крім тих, що не мають сусідки.
- Живий прогін на sonnet: план після кількох викликів і три позначки пачкою.
- `tsc`, `claude plugin validate mods/visual`, `sh mods/visual/tests/skill-check.sh` — зелені на кінцевому дереві.

What to do:

1. **Модуль** `hooks/session/stagetime.ts`: `sharedAttempts` і `sharedStage` (спільний час спроби й етапу, чисті функції над планом і виміром), `claimTarget` і `claimSegment` (робота перед позначкою). Константа `SHARED_MS`.
2. **Вимір** — `measure.ts`: рахунок відрізка в `measure.turn` (`onTool`, `onRequest`; `shareTurn` починає його з нуля, крім межі оповідача); перенесення одного вузла `moveNode` виділено з `relocateLaunched`, бо ним користуються обидва правила (STRUCT-01).
3. **Зміна ведучого** — `tool.ts` `change()`: переприв'язка субагентів вікна, далі робота перед позначкою, інакше частка ходу за [DEC_19](./session_view.core_decisions.sp.md#SP_SESS_DEC_19); слова — в першому рядку відповіді (STRUCT-07).
4. **Нотатки оповідача** — `keeper.ts` `opPlan`: без плану ведучого й без `new` нотатки `by: narrator` зникають, підсумок називає їх кількість.
5. **Показ** — `viewdata.ts`, `catalog.ts`, `labels.ts`, `draw/session.ts`, `stateview.ts`.
6. **Навичка** `visual:session-plan` — ціна пачки; `CLAUDE.md`, `docs/_framework.md`, `docs/_index.md`.

## Design Decisions

Розвилки концепту обрав розробник ([C_SESS_DEC_37](./session_view.core.concept.md#C_SESS_DEC_37)); рішення агента — в [DEC_55](./session_view.core_decisions.sp.md#SP_SESS_DEC_55). `Timeline(kind: stages)` і далі малює спробу зі спільним часом позначкою нульової ширини: у типовому макеті цієї секції немає. Етапи власних планів субагентів часу на сторінці не показують, тож правило їх не стосується.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-23 | Фазу додано й виконано, задача `task_20261223_081743_stage-times` |
