# Представлення сесії — Implementation Plan: фаза 24 — Ліміти плану в шапці

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-24
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 24 — Ліміти плану підписки в шапці [DONE]  {#PL_SESS_P24}

**Depends on:** [Phase 2](./session_view.p02.plan.md#PL_SESS_P2) (вимір), [Phase 17](./session_view.p17.plan.md#PL_SESS_P17) (рядок вартості шапки, контекст головного агента).
**Implements:**
- Концепт: [C_SESS_DEC_38](./session_view.core.concept.md#C_SESS_DEC_38).
- Ядро: [SP_SESS_01_08](./session_view.measure.sp.md#SP_SESS_01_08) (`limits`, `limitsDueAt`), [02_35](./session_view.measure.sp.md#SP_SESS_02_35), [DEC_56](./session_view.core_decisions.sp.md#SP_SESS_DEC_56).
- Сторінка: [SP_SESS_01_13](./session_view.layout.sp.md#SP_SESS_01_13) (`limits`), [01_14](./session_view.layout.sp.md#SP_SESS_01_14) (пари шапки).

**Verify:**
- [SP_SESS_05_01](./session_view.core_checks.sp.md#SP_SESS_05_01), рядки 02_35 (розбір, події, подання, таймер простою); функціональна таблиця сторінки, «шапка: ліміти плану» — unit.
- Регресія: тести `session.measure`, `session.draw`, `session.layout`, `session.snapshot`, `session.state` зелені; шапка без лімітів малюється, як раніше.
- `tsc`, `claude plugin validate mods/visual` — зелені на кінцевому дереві.
- L17 ([SP_SESS_05_03](./session_view.sp.md#SP_SESS_05_03)) — жива сесія на підписці; звірка з `/usage`, хід із довгим фоновим субагентом.

What to do:

1. **Модуль** `hooks/session/limits.ts` — чистий: `parseLimits`, `afterList`, `afterRequest`, `atLoad` (мить виміру за подіями), `limitViews` (з текстом пари), `limitsDue`; `armLimits` над портом `after` і пам'яттю. Типи `PlanLimits`, `LimitWindow` — у `types.ts`; константи `LIMIT_WARN_PERCENT`, `LIMIT_STALE_MS`, `LIMIT_CLOCK_MS` — у `constants.ts`.
2. **Пам'ять** — `state.ts`: `limits`, `limitsDueAt`; зміна сесії їх не чіпає.
3. **Прив'язка** — `register.tsx`: хук `session.measure` (лише з частиною); `turn.step` — `at`; наявний виклик `$.session.usage()` на кінці ходу дає і вікно, і ліміти; один виклик на `session.start`, відповідь — кроком ланцюга після завантаження стану. Таймер — на порті `session.start`.
4. **Дані** — `viewdata.ts` і `catalog.ts`: джерело `limits`; `sessionDraw` дістає ліміти поруч зі станом хоста; `labels.ts` — підписи й дата обома мовами.
5. **Малювання** — `draw/session.ts`: `headerCost` дає пари лімітів після контексту з тоном; текстова альтернатива бере ті самі пари.
6. **Документи** — `CLAUDE.md`, `docs/_framework.md`, `docs/_index.md` (карта проєкту змін не потребує: прив'язка `hooks/session/**` уже охоплює модуль).

## Design Decisions

Джерело, місце й вигляд — рішення розробника ([C_SESS_DEC_38](./session_view.core.concept.md#C_SESS_DEC_38)); де живуть числа й що є миттю виміру — рішення агента ([DEC_56](./session_view.core_decisions.sp.md#SP_SESS_DEC_56)).

## Changelog

| Date | Change |
|------|--------|
| 2026-12-24 | Фазу додано й виконано, задача `task_C_LIM` |
