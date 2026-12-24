# Редактор контексту агента — Implementation Plan: фаза 49 — Порада на кінці етапу плану

> **Code:** PL_CTX (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-24
> **Umbrella:** [PL_CTX](./context_editor.plan.md)

### Phase 49 — Порада на кінці етапу плану, мовчання за «невигідно», коротший старт [DONE]  {#PL_CTX_P49}

**Depends on:** Phase 23 (вердикт і CacheCost), Phase 33 (посібник першого промпту), Phase 14 (звіт блоку, `setListed`); PL_FOLD фаза 3 (`keep` у згортанні).
**Implements:** [C_CTX_DEC_45](./context_editor.methods.concept.md#C_CTX_DEC_45); [SP_CTX_02_75](./context_editor.stageadvice.sp.md#SP_CTX_02_75) StageEndAdvice, [SP_CTX_02_76](./context_editor.stageadvice.sp.md#SP_CTX_02_76) StartText, [SP_CTX_02_37](./context_editor.telemetry.sp.md#SP_CTX_02_37) (мовчання за `not-yet`), [SP_CTX_DEC_49](./context_editor.stageadvice.sp.md#SP_CTX_DEC_49).
**Verify:** рядки [§05](./context_editor.stageadvice.sp.md#SP_CTX_STAGEADV_05) у тестах; tsc, `claude plugin validate`, тести зачеплених модулів, `tests/skill-limits.sh`; живий сценарій §05 у stream-json на sonnet.

| Крок | Що | Де |
|------|----|----|
| 1 | Мовчання за `not-yet` в обох каналах; вилучити гілку тексту; поле `boundary` у HintState, його перевірка і перенесення претензіями | `hooks/hints.ts`, `hooks/tags.ts`; `tests/hints.test.ts`, `tests/tags.test.ts` |
| 2 | PlanStageEnd, діапазон блоку, StageEndAdvice, StageEndText (чисті, за портами HintIO; Key() і `setListed` — додаткові порти) | `hooks/stageadvice.ts` (новий), `tests/stageadvice.test.ts` (новий) |
| 3 | Прив'язка: виклик StageEndAdvice у хуку `tool.call` після результату PLAN_TOOL, перед рядками нагадувань | `hooks/register.ts` |
| 4 | START_MARK у GuideText, новий GUIDE_FRAME | `hooks/stages.ts`, `tests/stages.test.ts` |
| 5 | Перебудова навички: частина до START_MARK ≤ 3 000 символів, решта без повторів; перевірка межі | `skills/context-stages/SKILL.md`, `tests/skill-limits.sh` |
| 6 | Опис модуля і меж | `CLAUDE.md`, `.session-view/map.json` за потреби |

Кроки 1, 2 і 4–5 незалежні; 3 — після 2.

Поза фазою: інші сигнали кінця етапу (список завдань хоста, коміт); вступ після чужої компактизації (INTRO_TEXT); порівняльні прогони Opus 5.5 і 5.6 на одному хості — платні, окреме рішення розробника.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-24 | Рецензія 2 (pass with advisories), виправлення: діапазон не закінчується рядком самих роздумів |
| 2026-12-24 | Рецензія 1 (pass with advisories), виправлення: пари в діапазоні, доставки людини, `proposed`, `keep` лише для рядка зі словами |
| 2026-12-24 | Код, тести й живі прогони кроків 1–6; лишилась рецензія |
| 2026-12-24 | Фаза створена за задачею `stage-adoption` |
