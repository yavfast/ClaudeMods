# Редактор контексту агента — Specification: Stage-End Advice and Start Text

> **Code:** SP_CTX (дочірній файл набору)
> **Status:** active
> **Created:** 2026-12-24
> **Updated:** 2026-12-25
> **Umbrella:** [SP_CTX](./context_editor.sp.md)
>
> Контракти 02_75–02_76 специфікації [SP_CTX](./context_editor.sp.md): порада стиснути завершений етап у мить, коли агент позначає його кінець у плані представлення сесії, і скорочений посібник першого промпту ([C_CTX_DEC_45](./context_editor.methods.concept.md#C_CTX_DEC_45)). Третя зміна того самого рішення, мовчання за вердикту «невигідно поки», — у [SP_CTX_02_37](./context_editor.telemetry.sp.md#SP_CTX_02_37).

## Contents

- [02_75. StageEndAdvice](#SP_CTX_02_75) — порада після `done`, `skip` чи `fail` етапу плану
- [02_76. StartText](#SP_CTX_02_76) — яка частина навички йде з першим промптом
- [05. Перевірка](#SP_CTX_STAGEADV_05) · [06. Відкат](#SP_CTX_STAGEADV_06) · [Рішення](#SP_CTX_DEC_49)

## 02. Contracts

### 02_75. StageEndAdvice  {#SP_CTX_02_75}

Purpose: третій канал м'якого нагадування ([SP_CTX_02_37](./context_editor.telemetry.sp.md#SP_CTX_02_37)): коли агент позначив кінець етапу плану, запропонувати згорнути завершене одним записом етапу — з готовим викликом. Канал лише радить: черги, етапів мода, тегів і плану не змінює.

Input: виклик інструмента основної розмови, його текст результату і порти SoftHint; доставки хоста посеред ходу ([SP_CTX_02_35](./context_editor.deliveries.sp.md#SP_CTX_02_35)); ідентифікатор виклику; Key() і `setListed`, як у звіті закриття ([SP_CTX_02_29](./context_editor.stages.sp.md#SP_CTX_02_29)).

Processing logic (pseudocode):
    FUNCTION PlanStageEnd(call, result) → string?:                       # чиста
        IF call.tool ≠ PLAN_TOOL OR call.input.op ≠ "stage" OR result is error: RETURN none
        # текст результату — `text` ядра, а коли на виклик відповів хук іншого мода (так робить PLAN_TOOL), — його рядок `result` (живий прогін r1)
        RETURN the stage id of the first line of result when it reads
               "session_view: stage ok — <id> done|failed|skipped …" or "… — <id> started and done|failed …", else none
               # «unchanged», відмова, start, return, restart, reset — не кінець етапу

    # на tool.call основної розмови, після результату; субагент, ProbeMode і обхід компактизації (SP_CTX_02_54) — без поради
    FUNCTION StageEndAdvice(id, callId, deadline):
        IF busy: RETURN none; busy = true; … ; finally busy = false      # спільний прапорець каналів SoftHint
        reg = TagRegistry; q = Queue; IF reg is not ok: RETURN none
        tokens, window = plain usage; IF tokens absent: RETURN none
        s = reg.hint
        IF s.boundary present AND s.boundary ≤ tokens < s.boundary + Step(window): RETURN none   # пораду нещодавно дано і лишено
        key = Key(); rows = CurrentRows()
        carrier = the row of callId, else rows.length                    # carrierRow, SP_CTX_02_11
        from = max(0, the last row of the last collapse record, MarkIndex(reg.lastClosed.end) if found)
                # рядок 0 згорнути не можна (HEAD_ROW); закритий інструментом блок свою пораду вже мав
        end = carrier less the text rows of its response right before it
        parts = the stretches of from + 1 .. end − 1 between the rows PersonDelivered (SP_CTX_02_58) holds for   # повідомлення людини, доставлене посеред ходу: такий результат context_edit згорнути не дасть
        each part = WholePairs(part)                                     # без країв, що розривають пару: виклик без результату в частині — з усім після нього, результат без виклику — з усім перед ним; і без рядків самих роздумів у кінці (UNTRACKED_END)
        first, last = the largest part by chars; none left: RETURN none
        IF a queued edit touches a row of first..last: RETURN none       # агент уже стискає
        keep = p = TurnPrompt(rows, carrier); IF p not in first..last OR PersonRow(p) = no (самі медіа): keep = none   # запит людини цього ходу лишається дослівно
        (conversation, whole, ratio) = Measure(rows, reg)
        freed = (chars(first..last) − chars(keep)) / ratio − STAGE_RECORD
        IF freed < max(HINT_CANDIDATES, HINT_BATCH · conversation): RETURN none
        cost = CacheCost(rows, first, freed, whole, ratio, margin = ∞, api)
        rStar = BreakEven(cost.rewrite, freed, STAGE_RECORD, tokens); rHat = Requests(rows, api)
        IF Verdict(rStar, rHat) = not-yet: RETURN none
        Claim({ tokens, marks: aliases.next, proposed: s.proposed, boundary: tokens }) — late or taken: RETURN none
        setListed(key)                                                   # індекси поради чинні, як після переліку
        RETURN StageEndText
    # строк — Bounded(STAGE_WAIT): кінець етапу рідкісний, а завантаженій машині HINT_WAIT замало; підсумок і час перевірки — у журнал налагодження

    StageEndText = SUGGESTION + ' stage "<id>" of your plan ended: rows #<first>..#<last>, not compressed yet (~<freed> of the ~<conversation> conversation) can become one stage record. Call mcp__context-editor__context_edit with {"edits":[{"op":"collapse","from_index":<first>,"to_index":<last>,' + (keep ? '"keep":[<keep>],' : '') + '"summary":"<goal; decisions with their reasons; facts with sources; changed files; open questions; the person\'s words still in force>"}]}, then end the turn with a one-line status: the session resumes by itself (when the request is finished, add "resume": false). It rewrites the prompt cache once (~<rewrite>); pays back after ~<rStar> requests, this conversation has made ~<rHat> → <verdict>. Leave it if the next stage still needs these rows; a skill or a file read in them goes too: the apply report lists what went, with the call to open each again. Your call: nothing runs unless you do it.'

Стан. Поле `boundary` стану `hint` ([SP_CTX_01_10](./context_editor.structures.sp.md#SP_CTX_01_10)) — розмір запиту в мить останньої поради цього каналу; ціле ≥ 0 або відсутнє. Решта каналів переносять його без змін, а зменшення контексту (`tokens < state.tokens`) знімає разом з усім станом. Файл попередньої версії поля не має — порада дозволена.

Вплив на інші канали: `tokens` і `marks` поради починають їхню лічбу заново, тож після поради канал розміру чекає росту на Step, а канал ходу — нової серії. `proposed` лишається від них: виграш згортання більший за їхні пакети, і порівняння з ним заглушило б канал ходу.

Edge cases:

| Випадок | Поведінка |
|---------|-----------|
| Мода `visual` немає, план вимкнено або агент плану не веде | сигналу немає; канали розміру й ходу працюють, як раніше |
| Мод, що відповідає на PLAN_TOOL, стоїть вище за цей і не кличе `next` | хук виклику не бачить; поради немає |
| Агент сам закриває етап `context_tag` у тій самій відповіді | звіт закриття і порада можуть прийти обидва: виклики паралельні |
| У діапазоні закріплені рядки, слот стану | згортання їх обходить ([SP_FOLD_02_04](./context_folds.sp.md#SP_FOLD_02_04)) |
| На шляху повідомлення людини, доставлене посеред ходу (до 13% кінців етапів за 20 днів) | пропонується найбільша частина навколо того результату; решта лишається іншим каналам і агентові |
| Останній блок закрито `context_tag` у паралельній відповіді (31 з 93 закриттів за 40 днів) | діапазон починається після результату виклику, на якому блок закінчився |
| Кілька `done` в одній відповіді; перевірка іншого каналу йде саме зараз | перша претензія дає пораду, решта — `busy` або `taken`; рядки ввійдуть у наступну пораду |

Errors: відмов немає; будь-який збій — результат виклику без рядка, стан не змінено.

Constants ([SP_CTX_01_12](./context_editor.constants.sp.md#SP_CTX_01_12)): PLAN_TOOL = `mcp__visual__session_view`; STAGE_RECORD = 1 500 токенів — оцінка запису етапу; STAGE_WAIT (`STAGE_WAIT_MS`) = 2 000 мс — скільки результат найдовше чекає на пораду.

### 02_76. StartText  {#SP_CTX_02_76}

Purpose: з першим промптом сесії йде лише те, що потрібно кожній довгій сесії, — етапи і стискання; решта посібника лишається в навичці, яку агент відкриває за потреби.

Processing logic (pseudocode):
    GuideText():                                                         # змінює SP_CTX_02_27
        body = file after its frontmatter, trimmed
        start = the part of body before the line START_MARK, trimmed; no such line: body
        RETURN start empty OR frontmatter left open OR read failed ? none : GUIDE_FRAME + start

    START_MARK = "<!-- start text ends here -->"                         # окремий рядок SKILL.md
    GUIDE_FRAME = "context-editor: the start of the guide of skill context-editor:context-stages: stages and compression. Open that skill for the rest: dead ends, trailers, telemetry, candidates, the state slot, notes, what the mod's rows mean. " + TOOL_NAMES + "\n\n"

Вимоги до частини перед START_MARK:

| Що | Вимога |
|----|--------|
| розмір | ≤ START_MAX (3 000) символів без frontmatter; перевіряє `tests/skill-limits.sh`, разом з наявністю рівно одного START_MARK |
| етапи | що таке етап і завдання; відкрити й закрити одним прикладом; **етапи плану `session_view` — ті самі етапи: їхні позначки достатньо, `context_tag` для них не потрібен** |
| стискання | коли (кінець етапу; порада `[context-editor: suggestion]` дає готовий виклик); одна `context_edit` на блок; що має запис етапу; що лишити дослівно; кінець ходу одним рядком, сесія продовжується сама |
| мітка | одне речення про `[context-editor: optimize]` у кінці ходу для людини |
| тексти мода | одне речення: `Later, your context_…` — власна заміна агента, `context_recall` її розгортає |

Після START_MARK — решта посібника: подробиці областей (`index`, `nested`, картка завдання), глухі кути, вставки, телеметрія, кандидати, слот стану, нотатки, рядки мода. Разом файл ≤ 9 000 символів, опис ≤ 250. Правило, сказане до START_MARK, після нього не повторюється.

INTRO_TEXT (збій читання, чужа компактизація) не змінюється.

## 05. Verification  {#SP_CTX_STAGEADV_05}

| Контракт | Випадок | Очікування |
|----------|---------|------------|
| PlanStageEnd | `done`, `done` з `then`, «started and done», `skip`, `fail` / `start`, `return`, «unchanged», відмова, інша операція, інший інструмент | ідентифікатор етапу / нічого |
| StageEndAdvice | великий блок, багато запитів | рядок з діапазоном, `keep` запиту людини, вердиктом; `hint.boundary` = розмір запиту; перелік індексів чинний |
| StageEndAdvice | готовий виклик із рядка, розібраний як JSON | `context_edit` приймає його на тих самих рядках |
| StageEndAdvice | після запису згортки; після закритого інструментом блока | діапазон починається за ними |
| StageEndAdvice | закриття в паралельній відповіді / повідомлення людини посеред ходу / запит із самих медіа | діапазон, який `context_edit` приймає / найбільша частина навколо того результату / без `keep` |
| StageEndAdvice | малий блок / вердикт `not-yet` / правка в черзі на рядках блоку / повтор до росту на Step | рядка немає, стан не змінено |
| StageEndAdvice | субагент / ProbeMode / обхід компактизації | рядка немає |
| SoftHint, TurnSuggestion | вердикт `not-yet` без кращого `keep` | рядка немає; наступна перевірка — за правилом «нічого не знайдено» |
| SoftHint | `not-yet` типово, `keep` кращий | рядок з `keep_cache`, як раніше |
| `hint` | `boundary` ціле / від'ємне | `ok` / `unreadable`; претензії інших каналів його зберігають, а порада зберігає їхній `proposed` |
| GuideText | START_MARK є / немає / нічого перед ним | частина до нього / увесь текст / нічого |
| `skill-limits.sh` | SKILL.md | рівно один START_MARK, частина до нього ≤ 3 000, файл ≤ 9 000 |

Живий сценарій (stream-json, sonnet, установлений мод): сесія читає кілька великих файлів, веде план `session_view` і завершує етап. Очікування: (1) перший промпт несе лише стартову частину; (2) результат `done` несе пораду з індексами; (3) виклик за нею прийнято, застосування згорнуло діапазон, запит людини лишився дослівно, сесія продовжилась сама. Термінал — `unobserved`, якщо його не проганяли: шлях той самий (`tool.call`), відмінностей хоста не очікується.

**Прогони 2026-12-24** (`.dev_flow/cache/live-test/stage-advice/`, хост 2.1.355, stream-json, sonnet): остаточний код — r4–r7, і r3 з меншим строком: порада прийшла в усіх п'яти за 113–267 мс (час r3 не міряно), агент щоразу виконав готовий виклик, застосування згорнуло діапазон (звільнено 86–116 тисяч токенів), сесія продовжилась сама, слово людини із запиту збереглося; у першому промпті — лише стартова частина. r1 виявив дефект (відповідь хука — у `result`), його виправлено. r2 із цим виправленням і строком 500 мс поради не дав: хост того разу завмирав — виклик `done` тривав 3,7 с (в інших прогонах 0,07–0,36 с), `Write` — 1,6 с (0,04–0,09 с), — а на його рядках ті самі правила пораду дають. Тож причина майже напевно строк; таку паузу не покриє й STAGE_WAIT, і рядки тоді ввійдуть у наступну пораду. Прогони йшли до виправлень рецензії 1; після них — r8: порада за 236 мс, виклик прийнято, звільнено ~86 тисяч токенів, сесія продовжилась. Доставку людини посеред ходу й закриття в паралельній відповіді наживо не проганяли. Термінал і VS Code — `unobserved`.

Результат для агента перевіряє повторний вимір `context-usage` після 10 нових сесій від 30 запитів на Opus 5.6 (база — задача `stage-adoption`): частка сесій зі стисканням і частка порад, після яких протягом 15 запитів була правка.

## 06. Відкат  {#SP_CTX_STAGEADV_06}

Повернення коду попередньої версії: поле `hint.boundary` стара перевірка пропускає (зайвих полів не відхиляє). Даних до перенесення немає.

## Рішення

### DEC_49 — Що пропонує порада на кінці етапу і чим мод її обмежує  {#SP_CTX_DEC_49}

> **Status:** resolved — «Ok» розробника на design sign-off фази 49 (рішення агента рівня специфікації)
> **Date:** 2026-12-24

**Question:** Концепт ([C_CTX_DEC_45](./context_editor.methods.concept.md#C_CTX_DEC_45)) дає пораду на кінці етапу плану. Який діапазон вона пропонує, коли мовчить і де живе її стан?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — згорнути все від останнього стиснутого блоку до цього кінця етапу; мовчати за малого виграшу, `not-yet` і до росту запиту на Step від минулої поради | невигідні ранні етапи не губляться, а входять у наступну пораду; відтворення на 64 сесіях: 863 кінці етапів, 312 порад, медіана 3 на сесію, звільняє в середині розподілу ~166 тисяч токенів |
| B — лише щойно завершений етап, від його позначки початку | діапазон точніший, але етап, що не окупився, лишається назавжди; потрібен власний запис початку кожного етапу |
| C — ті самі кандидати, що в інших каналах (`summarize` великих виводів) | мод рахує те саме, що вже рахує, але звільняє лише виводи; завершений етап непотрібен увесь |
| D — A з порогом повтору «пакет» (10% розмови) замість Step | 440 порад, медіана 5, найбільше 47 на сесію: більше рядків, які агент уже відхилив |

**Decision:** A.
**Rationale:** на кінці етапу весь його хід — робочий матеріал, тож згортка дає найбільше за одне переписування кешу; без власного запису початку мод не дублює план. Оцінка у відтворенні — верхня межа: вона вважає, що агент згортає весь діапазон.
**Rejected because:** B губить малі етапи; C недооцінює виграш; D шумить.
