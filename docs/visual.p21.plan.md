# Мод графічного показу — Implementation Plan: фаза 21 — Відповідь на прохання відкрити навичку вибору малюнка

> **Code:** PL_VIS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-29
> **Umbrella:** [PL_VIS](./visual.plan.md)

### Phase 21 — Відповідь на прохання відкрити навичку вибору малюнка (`hooks/skillask.ts`, `hooks/constants.ts`, `hooks/notation/tooltext.ts`, `register.tsx`)  {#PL_VIS_P21}

**Depends on:** [Phase 20](./visual.p20.plan.md#PL_VIS_P20)
**Implements:** [C_VIS_DEC_24](./visual.look.concept.md#C_VIS_DEC_24), [C_VIS_03_04](./visual.look.concept.md#C_VIS_03_04); [SP_VIS_02_24](./visual.sp.md#SP_VIS_02_24) (SkillAsk), [SP_VIS_02_06](./visual.notation.sp.md#SP_VIS_02_06) (другий рядок TOOL_TEXT), [SP_VIS_02_01](./visual.sp.md#SP_VIS_02_01), [SP_VIS_DEC_22](./visual.decisions.sp.md#SP_VIS_DEC_22)
**Verify:** [SP_VIS_02_24](./visual.sp.md#SP_VIS_02_24) «Перевірка»: модульні тести й живий сценарій показу
**Task:** `task_20261229_105706_skill-refusal-mods` (виконує запис TD_20261227_124400_skill-refusal-other-mods); разом з [PL_SESS_P26](./session_view.p26.plan.md#PL_SESS_P26), [PL_NVAL_P14](./named_values.p14.plan.md#PL_NVAL_P14), [PL_NEXT_P10](./next_steps.plan.md#PL_NEXT_P10)

**Goal:** агент, що малює без навички `visual:picture-design`, чує прохання відкрити її й правило відповіді (працювати за навичкою або, прочитавши її, сказати людині причину відмови й умову) в описі інструмента і в результаті першого показу сесії.

**Крок A — тексти** (`hooks/constants.ts`, `hooks/notation/tooltext.ts`): речення SKILL_ANSWER — одна константа для опису й рядка (STRUCT-01); другий рядок TOOL_TEXT закінчується ним. Тест опису: другий рядок, межа TOOL_TEXT_MAX.

**Крок B — новий модуль `hooks/skillask.ts`** (ядро, чистий; STRUCT-02): SkillAskMemory, SkillOpened над рядками розмови (виклик `Skill` з назвою навички, команда людини), SkillAsk з портом `session()`, `rows()`, `debug()`; текст SKILL_ASK. Позначка `asked` і прапорець `busy` ставляться до першого очікування (CONC-03); збій порту дає запис налагодження й жодного рядка (ERR-01). Тест `tests/skillask.test.ts`: рядки [SP_VIS_02_24](./visual.sp.md#SP_VIS_02_24) «Перевірка».

**Крок C — зв'язування** (`register.tsx`): хук `tool.call` інструмента `show` для події без `agentId` кличе SkillAsk і додає рядок у `context` відповіді; пам'ять — у пам'яті модуля. Відповідь `.catch` рядка не несе.

**Крок D — документи й карта.** Рядок модуля в таблиці шарів `docs/_framework.md`; карта проєкту `.session-view/map.json` (перевірка операцією `map` без полів); `CLAUDE.md` — абзац мода visual.

**Крок E — перевірка.** `claude plugin validate mods/visual`; тести задачі в тимчасовій теці (`skillask`, `notation`); `tsc` з тимчасовим tsconfig; `sh mods/visual/tests/skill-check.sh`. Живі прогони — один драйвер на три моди (`.dev_flow/cache/live-test/skill-ask/`, stream-json, як його пускає VS Code; Opus 5.6 і Sonnet 5.6; встановлені моди читаються з робочого дерева, тож `--plugin-dir` не потрібен). Сценарій мода: запит, що веде до першого виклику інструмента; очікування — або агент сам відкрив навичку до виклику (рядка немає), або відповідь першого виклику несе рядок SKILL_ASK, і тоді агент у тому ж ході відкриває навичку чи каже людині причину й умову; другий виклик тієї ж сесії рядка не несе. Результат — таблиця за моделлю й сценарієм (DOC-02).

**Ризики.** (1) Власна відповідь хука з `context` до моделі не доходить або рядок поточної відповіді ще не в читанні розмови — показує живий прогін; тоді рядок іде останнім рядком тексту результату ([SP_VIS_DEC_22](./visual.decisions.sp.md#SP_VIS_DEC_22), варіант D). (2) Агент відкриває навичку сам ще до показу, і рядка в прогоні не видно — тоді запит сценарію просить малюнок одразу.

**Result** (2026-12-29): кроки A–E. Модульні тести задачі — 103 pass у 8 файлах (`skillask`, `notation`, `session.measure`, `session.agentplan`, `session.map`, `tools`, `session.summary`, `session.use`); `tsc`, `claude plugin validate`, `skill-check.sh` — чисто. Рецензія, раунд 1: літерали `Skill` і розмітки команди мають один дім у `hooks/constants.ts` (STRUCT-01). Наживо (драйвер `.dev_flow/cache/live-test/skill-ask/live.py`, два запити в одній сесії; хост CLI 2.1.358, stream-json (`claude -p`, як його пускає VS Code), встановлені моди з робочого дерева. У терміналі, після `--resume` і з субагентом прогонів не було (unobserved): там рядок і його межі тримаються на модульних тестах і типах хоста):

| Сценарій | Sonnet 5.6 | Opus 5.6 |
|----------|------------|----------|
| direct — запит просить показ першою дією, без навички | pass ×2 (другий прогін — після виправлення рецензії): рядок SKILL_ASK у відповіді першого показу; перед другим показом агент відкрив навичку; другий показ без рядка | pass ×1: те саме |
| natural — запит не називає ні інструмента, ні навички | pass ×1: навичку відкрито до першого показу, рядка немає | pass ×1: те саме |
| same — `Skill` і `show` в одній відповіді, `Skill` перший | pass ×1: рядка немає | не запускали |

Ризик 1 не справдився: `context` власної відповіді хука доходить до моделі (plugin-hooks 215); зворотний порядок викликів в одній відповіді не перевірено (TD_20261229_121926_messages-current-call).
