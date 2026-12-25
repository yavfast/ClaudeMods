# Редактор контексту агента — Implementation Plan: фаза 50 — Повернення ресурсів після стискання

> **Code:** PL_CTX (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-25
> **Umbrella:** [PL_CTX](./context_editor.plan.md)

### Phase 50 — Реєстр ресурсів, підказка перед стисканням, список повернення [DONE]  {#PL_CTX_P50}

**Goal:** після стискання етапу, області чи всього контексту агент дістає перелік навичок, файлів, їх частин та іншого, що пішло з контексту, з готовим викликом на кожен пункт, і сам відкриває потрібне наступному крокові (задача `task_20261225_114033_reload-after-compact`; розробник, 2026-12-25: після стискання агент забуває користуватись навичками й правилами, якими успішно користувався до нього).

**Depends on:** Phase 45 (записи рядків хоста, `hostrows.json`), Phase 18 (звіт про застосування з NowIndex), Phase 14 (етапи, `context_list`), Phase 15 (журнал ефекту), Phase 49 (StageEndText, START_MARK); PL_FOLD фаза 3 (FoldSpan — рядки, які забирає згортка).
**Implements:** [C_CTX_07](./context_editor.reload.concept.md#C_CTX_07), [C_CTX_DEC_47](./context_editor.reload.concept.md#C_CTX_DEC_47), [C_CTX_DEC_48](./context_editor.reload.concept.md#C_CTX_DEC_48); [SP_CTX_01_34](./context_editor.reload.sp.md#SP_CTX_01_34), [SP_CTX_01_35](./context_editor.reload.sp.md#SP_CTX_01_35), [SP_CTX_02_78](./context_editor.reload.sp.md#SP_CTX_02_78)–[SP_CTX_02_84](./context_editor.reload.sp.md#SP_CTX_02_84), [SP_CTX_03_05](./context_editor.reload.sp.md#SP_CTX_03_05), [SP_CTX_04_10](./context_editor.reload.sp.md#SP_CTX_04_10), [SP_CTX_DEC_50](./context_editor.reload.sp.md#SP_CTX_DEC_50)–[SP_CTX_DEC_53](./context_editor.reload.sp.md#SP_CTX_DEC_53).
**Verify:** рядки [§05](./context_editor.reload.sp.md#SP_CTX_RELOAD_05) у тестах (постійний тест — лише для рядків з `keep`); tsc, `claude plugin validate`, тести зачеплених модулів, `tests/skill-limits.sh`; наживо на sonnet — L1 (stream-json і термінал), L2 (stream-json), проба P1.

**Technology:** мова й середовище мода ті самі (модулі хуків за портами, тести `claude-code/testing`). Нових залежностей немає. Нова логіка — у чистому модулі з портом, прив'язка — лише в `register.ts` (правило STRUCT-02).

| Крок | Що | Де |
|------|----|----|
| 1 | Реєстр: типи, розбір файла, правила назви (ResourceName, Normal, RangeOf, Digest), AddResource, RemoveResource, Label, CallOf; Store і ланцюжок `resources`; константи | `hooks/resources.ts` (новий), `hooks/store.ts`, `hooks/rows.ts` (спільні READ_TOOL, SKILL_TOOL), `tests/resources.test.ts` (новий) |
| 2 | Назва навички: поле `name` запису рядка хоста, пам'ять кандидатів, NameOf; речення звіту про рядки хоста з назвою | `hooks/hostrows.ts`, `tests/hostrows.test.ts` |
| 3 | Matches, InContext, пункти списку, блок звіту (ReloadText, останнім після COMMAND_NOTE); обчислення в точці фіксації застосування з захистом від винятку; `listed` | `hooks/resources.ts`, `hooks/edits.ts` (поле `reload`), `hooks/compaction.ts` |
| 4 | Носії: поле `resources` у `context_edit` з рядками відповіді; операція `resource` у `context_tag`; `context_list` з `"resources": true` і рядок заголовка; схеми й описи інструментів | `hooks/queue.ts`, `hooks/tags.ts`, `hooks/stages.ts`, `hooks/tools.ts` |
| 5 | ReloadHint у відповіді `context_edit` | `hooks/resources.ts`, `hooks/queue.ts` |
| 6 | WholeReload: запис `whole` перед очищенням записів рядків хоста (обидва спостерігачі чужої компактизації — через `clearHostRowsAt` прив'язки), WholeText поруч зі вступним текстом у DeliverReport, зняття після входу промпту; список і перенесення реєстру в передачі (`carryResources`, у засіві й у передачі документом) | `hooks/register.ts`, `hooks/queue.ts` (DeliverReport), `hooks/handoff.ts` |
| 7 | Журнал `reload` і `reopen`, рядок телеметрії | `hooks/journal.ts`, `hooks/stages.ts` |
| 8 | Прив'язка: повторне відкриття у загальному хуку `tool.call` (`reopenAfterCall`) і при новому записі рядка навички, сховище реєстру, порти; кандидати назв — у `hooks/hostrows.ts` з рядків `session.append` | `hooks/register.ts`, `hooks/hostrows.ts` |
| 9 | Тексти: StageEndText, навичка (речення до START_MARK, розділ після нього) | `hooks/stageadvice.ts`, `skills/context-stages/SKILL.md`, `tests/skill-limits.sh` за потреби |
| 10 | Документи після коду: опис модуля, шар у таблиці, карта проєкту | `CLAUDE.md`, `docs/_framework.md`, `.session-view/map.json` |
| 11 | Наживо: L1, L2, P1; за результатом P1 — уточнити речення WholeText і факт H5; перевірити, що стара перевірка запису рядка хоста пропускає поле `name` (відкат, §06) | `.dev_flow/cache/live-test/reload-p50/` (драйвер), специфікація |

**Result (крок 11, 2026-12-25, хост 2.1.358, sonnet 5.5; драйвери й протоколи — `.dev_flow/cache/live-test/reload-p50/`):**

- **L1, stream-json** (`drive.py`, прогін `out/l1c`): відповідь `context_edit` несе рядок `resource r1: file rules.md` і підказку — навичка `rl50`, названий `r1`, неназване читання `notes.md`; малий файл підказка не називає. Звіт застосування закінчується блоком із двома рядками (`r1 file rules.md` з викликом `Read`, `skill rl50` з викликом `Skill`), речення про рядки хоста називає `h1 (skill rl50)`. Агент відкрив обидва, `Skill` дав повний текст (H3); телеметрія: `Reload lists: 1 (2 item(s), 2 opened again)`.
- **L1, термінал** (`term.py` під tmux, прогін `out/t1`): те саме — блок у промпті мода після застосування, `Skill(rl50)` і читання `rules.md` у наступному ході, у журналі `reopen` для `skill:rl50` і `r1`.
- **L2, stream-json**, передача документом (`out/l2d`) і засівом (`out/l2t`): нова сесія дістає блок із навичкою й записом, відкриває обидва готовими викликами; `Skill` у новій сесії дає повний текст (H6 підтверджено); реєстр нової сесії має запис `r1`, журнал — `reload` з `whole: seed`. Перший прогін документом (`out/l2`) показав, що цей шлях реєстру не переносив, — виправлено (`handDocument`).
- **P1, stream-json** (`out/p1`, `/compact host`): перший промпт після підсумку хоста несе WholeText (навичка названа, запис `r1` з викликом). Навичку на 27 798 символів хост повернув цілою; `Skill` після цього тексту не дає (H5) — речення WholeText переписано: обрізаний хвіст читати з файла навички; повторний прогін із новим реченням — `out/p1b`.
- **Відкат:** стара перевірка запису рядка хоста пропускає поле `name` (за кодом до зміни); журнал із записами `reload`/`reopen` стара версія не читає — це записано в [§06](./context_editor.reload.sp.md#SP_CTX_RELOAD_06).
- VS Code окремо не проганявся: розширення запускає той самий неінтерактивний хост у stream-json, а картки чи іншого малювання ця фаза не має.

Кроки 1 і 2 незалежні; 3 — після 1 і 2; 4 — після 1; 5 — після 3 і 4; 6 і 7 — після 3; 8 — після 2–7; 9 незалежний; 10–11 — після коду.

Поза фазою: підказка для замін із тегів `disposable` (їхнє застосування дає список); перевірка файла на диску ([SP_CTX_DEC_53](./context_editor.reload.sp.md#SP_CTX_DEC_53)); вставка тексту ресурсу модом для позначених записів (варіант C рішення [C_CTX_DEC_48](./context_editor.reload.concept.md#C_CTX_DEC_48), його умова повернення — у концепті); реєстр субагента.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-25 | Фаза створена за задачею `task_20261225_114033_reload-after-compact` |
| 2026-12-25 | Кроки 1–10 зроблено; уточнено кроки 3, 6, 8 за кодом; геш `digest` — у `hooks/rows.ts` |
| 2026-12-25 | Рецензія (раунд 1) і крок 11: результати живих прогонів; передача документом несе реєстр; фаза виконана |
