# Редактор контексту агента — Implementation Plan: фаза 51 — Відповідь на пораду і прохання відкрити навичку

> **Code:** PL_CTX (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-27
> **Umbrella:** [PL_CTX](./context_editor.plan.md)

### Phase 51 — Відповідь на пораду, прохання відкрити навичку [DONE]  {#PL_CTX_P51}

**Goal:** агент, що бачить пораду мода стиснути контекст, робить запропонований виклик або каже людині в чаті причину відмови й умови, за яких зробить, прочитавши навичку мода; і він відкриває навичку на початку багатокрокової роботи, бо мод просить про це рядком з умовою, дією та порядком (задача `task_20261227_122619_suggestion-answer`; розробник, 2026-12-27; привід — звіт агента сусіднього проєкту: шість порад за сесію, жодного виклику, жодного пояснення, навичку не відкрито).

**Depends on:** Phase 49 (StageEndAdvice, стан `hint`), Phase 50 (назви відкритих навичок з рядків `session.append`, список повернення), Phase 33 (SessionIntro, `introduced`, `reintroduce`).
**Implements:** [C_CTX_DEC_49](./context_editor.methods.concept.md#C_CTX_DEC_49), [C_CTX_DEC_50](./context_editor.methods.concept.md#C_CTX_DEC_50); [SP_CTX_02_85](./context_editor.stageadvice.sp.md#SP_CTX_02_85), [SP_CTX_02_86](./context_editor.stageadvice.sp.md#SP_CTX_02_86), [SP_CTX_DEC_54](./context_editor.stageadvice.sp.md#SP_CTX_DEC_54); зміни [SP_CTX_02_27](./context_editor.stages.sp.md#SP_CTX_02_27), [SP_CTX_02_37](./context_editor.telemetry.sp.md#SP_CTX_02_37), [SP_CTX_02_75](./context_editor.stageadvice.sp.md#SP_CTX_02_75), [SP_CTX_01_10](./context_editor.structures.sp.md#SP_CTX_01_10).
**Verify:** рядки [§05](./context_editor.stageadvice.sp.md#SP_CTX_STAGEADV_05) фази 51 у тестах (постійний тест — лише де логіка складна: OpensGuide, перенесення `given`); tsc, `claude plugin validate`, тести зачеплених модулів, `tests/skill-limits.sh`; наживо — S1, S2, S3 на Opus 5.6 і на Sonnet 5.6, вердикт на кожну модель.

**Technology:** мова й середовище мода ті самі. Нових залежностей і модулів немає: чисті функції — у наявних модулях за портами, прив'язка — у `register.ts`. Назв моделей у текстах мода немає.

| Крок | Що | Де |
|------|----|----|
| 1 | AnswerText, Given; поле `given` стану `hint` (тип, перевірка, перенесення в записах без рядка); SuggestionText з закінченням AnswerText для обох форм каналу розміру й каналу ходу | `hooks/hints.ts`, `hooks/tags.ts` (`isHintState`), `tests/hints.test.ts` |
| 2 | StageEndText: «кінець ходу — не зупинка», причина відмови, AnswerText; претензія пише `given` | `hooks/stageadvice.ts`, `tests/stageadvice.test.ts` |
| 3 | START_REQUEST, START_REQUEST_MAX, GUIDE_NAME, Intro (текст і `first`), OpensGuide; поле `guideOpened` реєстру (тип, перевірка, типове значення); вилучення INTRO_TEXT, INTRO_WITH_NAMES, GUIDE_FRAME, START_MARK, `guideText`, TOOL_NAMES як константи коду | `hooks/stages.ts`, `hooks/tags.ts`, `tests/stages.test.ts` і тести, що згадують вилучені константи (`queue`, `rows`, `handoff`) |
| 4 | Зняття `guideOpened`: спостерігач чужої компактизації (там, де ставиться `reintroduce`), копія реєстру в передачі | `hooks/tags.ts`, `hooks/handoff.ts`, їхні тести |
| 5 | Прив'язка: `intro` порту DeliverReport без читання файла навички (`skillGuide` вилучити), EnvPointer лише коли `first`; запис `guideOpened` з рядка `session.append` основної розмови поза вікном копій і ProbeMode, на ланцюжку реєстру | `hooks/register.ts`, `hooks/hostrows.ts` (якщо перевірку зручніше дати поруч із кандидатами назв) |
| 6 | Навичка: перше речення TOOL_NAMES, розділ «Suggestions» з прикладом відмови, позначка кінця етапу останнім викликом відповіді, «кінець ходу — не зупинка»; рядок START_MARK прибрати; уміститись у 9 000 символів скороченням наявного | `skills/context-stages/SKILL.md`, `tests/skill-limits.sh` (без перевірки стартової частини) |
| 7 | Документи після коду: опис мода (вступ сесії, порада), таблиця шарів за потреби | `CLAUDE.md`, `docs/_framework.md` |
| 8 | Наживо: S1, S2, S3 на двох моделях; результати — у §05 специфікації і сюди; пам'ять агента про модель живих прогонів оновити словом розробника від 2026-12-27 | `.dev_flow/cache/live-test/suggestion-answer/` (драйвер з `stage-advice/`), специфікація |

Кроки 1 і 3 незалежні; 2 — після 1; 4 — після 3; 5 — після 3 і 4; 6 незалежний; 7–8 — після коду.

**Ризики.** (1) Агент не відкриває навичку за рядком-проханням: тоді він не має й уривка, який мав досі; це показує S1, а умова повернення до варіанта A записана в [C_CTX_DEC_50](./context_editor.methods.concept.md#C_CTX_DEC_50). (2) SKILL.md сьогодні 9 037 символів за межі 9 000: новий розділ уміщується лише скороченням наявних. (3) Тести `stages.test.ts` згадують вилучені константи 34 рази — правки тестів більші за правки коду.

Поза фазою: правило відповіді для порад інших модів (`visual`, `named-values`, `next-steps`, `usage-limits`) — окремий запис після живого результату; розпізнавання відповіді модом, повтор і лічильник для людини (варіант C рішення [C_CTX_DEC_49](./context_editor.methods.concept.md#C_CTX_DEC_49), його умова повернення — у концепті); оцінка окупності за етапами плану (відхилено виміром, там само).

## Changelog

| Date | Change |
|------|--------|
| 2026-12-27 | Фаза створена за задачею `task_20261227_122619_suggestion-answer` |
| 2026-12-27 | Кроки 1–8 виконано. Рецензія: раунд 1 — 0 must, 8 should, 6 prefer, виправлено (порада називає інструменти повними назвами; вказівка на огляд середовища йде сама, коли навичку відкрито до першого промпту — IntroWith); раунд 2 — підтверджено. Живі S1–S3 на Sonnet 5.6 і Opus 5.6 — pass, вердикти в [§05](./context_editor.stageadvice.sp.md#SP_CTX_STAGEADV_05) |
