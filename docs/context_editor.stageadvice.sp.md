# Редактор контексту агента — Specification: Stage-End Advice, Suggestion Answer and Start Request

> **Code:** SP_CTX (дочірній файл набору)
> **Status:** active
> **Created:** 2026-12-24
> **Updated:** 2026-12-31
> **Umbrella:** [SP_CTX](./context_editor.sp.md)
>
> Контракти 02_75, 02_85, 02_86 специфікації [SP_CTX](./context_editor.sp.md): порада стиснути завершений етап у мить, коли агент позначає його кінець у плані представлення сесії ([C_CTX_DEC_45](./context_editor.methods.concept.md#C_CTX_DEC_45)); що агент винен кожній пораді ([C_CTX_DEC_49](./context_editor.methods.concept.md#C_CTX_DEC_49)); прохання відкрити навичку, яке йде з промптами, доки її не відкрито ([C_CTX_DEC_50](./context_editor.methods.concept.md#C_CTX_DEC_50)). Контракт 02_76 (частина навички з першим промптом) замінено контрактом 02_86. Третя зміна того самого рішення, мовчання за вердикту «невигідно поки», — у [SP_CTX_02_37](./context_editor.telemetry.sp.md#SP_CTX_02_37).

## Contents

- [02_75. StageEndAdvice](#SP_CTX_02_75) — порада після `done`, `skip` чи `fail` етапу плану
- [02_76. StartText](#SP_CTX_02_76) — замінено контрактом 02_86
- [02_85. SuggestionAnswer](#SP_CTX_02_85) — чим закінчується кожен рядок поради і як мод їх лічить
- [02_86. StartRequest](#SP_CTX_02_86) — прохання відкрити навичку і як мод дізнається, що її відкрито
- [05. Перевірка](#SP_CTX_STAGEADV_05) · [06. Відкат](#SP_CTX_STAGEADV_06) · Рішення: [DEC_49](#SP_CTX_DEC_49), [DEC_54](#SP_CTX_DEC_54)

## 02. Contracts

### 02_75. StageEndAdvice  {#SP_CTX_02_75}

Purpose: третій канал м'якого нагадування ([SP_CTX_02_37](./context_editor.telemetry.sp.md#SP_CTX_02_37)): коли агент позначив кінець етапу плану, запропонувати згорнути завершене одним записом етапу — з готовим викликом. Канал черги, етапів мода, тегів і плану не змінює; рядок закінчується текстом відповіді ([SP_CTX_02_85](#SP_CTX_02_85)): агент робить виклик або каже людині причину.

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
        each part = NarrowSpan(part)                                     # SP_CTX_02_03: без країв, що розривають пару (виклик без результату в частині — з усім після нього, результат без виклику — з усім перед ним), і без рядків самих роздумів у кінці; те саме звуження PrepareEdits зробив би сам, порада називає вже точні межі
        first, last = the largest part by chars; none left: RETURN none
        IF a queued edit touches a row of first..last: RETURN none       # агент уже стискає
        keep = p = TurnPrompt(rows, carrier); IF p not in first..last OR PersonRow(p) = no (самі медіа): keep = none   # запит людини цього ходу лишається дослівно
        (conversation, whole, ratio) = Measure(rows, reg)
        freed = (chars(first..last) − chars(keep)) / ratio − STAGE_RECORD
        IF freed < max(HINT_CANDIDATES, HINT_BATCH · conversation): RETURN none
        suspect = UnmatchedIn(first..last без keep)                          # SP_CTX_02_10: застосування відхилило б згортання, що бере такий рядок
        IF |suspect| ≥ MAX_KEEP OR some row of suspect is no PersonRow (рядок команди, нагадування): RETURN none   # лишити його нічим; підсумок у журналі — `unmatched-media`
        keeps = keep ∪ suspect, за зростанням                                # рядки людини лишаються дослівно, решту проміжку згортання бере
        cost = CacheCost(rows, first, freed, whole, ratio, margin = ∞, api)
        rStar = BreakEven(cost.rewrite, freed, STAGE_RECORD, tokens); rHat = Requests(rows, api)
        IF Verdict(rStar, rHat) = not-yet: RETURN none
        Claim({ tokens, marks: aliases.next, proposed: s.proposed, boundary: tokens, given: Given(s, tokens) }) — late or taken: RETURN none   # SP_CTX_02_85
        setListed(key)                                                   # індекси поради чинні, як після переліку
        RETURN StageEndText
    # строк — Bounded(STAGE_WAIT): кінець етапу рідкісний, а завантаженій машині HINT_WAIT замало; підсумок і час перевірки — у журнал налагодження

    StageEndText = SUGGESTION + ' stage "<id>" of your plan ended: rows #<first>..#<last>, not compressed yet (~<freed> of the ~<conversation> conversation) can become one stage record. Call mcp__context-editor__context_edit with {"edits":[{"op":"collapse","from_index":<first>,"to_index":<last>,' + (keeps not empty ? '"keep":[<keeps через кому>],' : '') + '"summary":"<goal; decisions with their reasons; facts with sources; changed files; open questions; the person\'s words still in force>"}]}, then end the turn with a one-line status: that is no stop for the person, the mod applies the edit and resumes the session by itself at once (when the request is finished, add "resume": false). It rewrites the prompt cache once (~<rewrite>); pays back after ~<rStar> requests, this conversation has made ~<rHat> → <verdict>. A skill or a file read in these rows goes too: the apply report lists what went, with the call to open each again. That the next stage still needs these rows is a reason to decline. ' + AnswerText(Given(s, tokens), reg.guideOpened)   # SP_CTX_02_85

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

> **Status:** superseded — [SP_CTX_02_86](#SP_CTX_02_86), фаза 51 ([C_CTX_DEC_50](./context_editor.methods.concept.md#C_CTX_DEC_50)). GuideText, GUIDE_FRAME, START_MARK і START_MAX вилучено разом з INTRO_TEXT та INTRO_WITH_NAMES: з промптом іде лише прохання відкрити навичку. Текст контракту фази 49 — в історії репозиторію (коміт фази 49).

### 02_85. SuggestionAnswer  {#SP_CTX_02_85}

Purpose: порада вимагає відповіді ([C_CTX_DEC_49](./context_editor.methods.concept.md#C_CTX_DEC_49), варіант B): агент робить запропонований виклик або в відповіді людині каже, чому ні й за якої умови зробить; відмовляється він, прочитавши навичку. Мод цього не перевіряє й нічого не блокує: він лише каже правило в кожному рядку поради і називає, котра це порада без стискання між ними. Споживачі: три канали м'якого нагадування ([SP_CTX_02_37](./context_editor.telemetry.sp.md#SP_CTX_02_37), [SP_CTX_02_75](#SP_CTX_02_75)).

Processing logic (pseudocode):
    Given(state, tokens) =                                                # номер поради, яку канал зараз дає; чиста
        state.tokens present AND tokens present AND tokens < state.tokens ? 1   # запит менший, ніж за останньої поради: між ними було стискання
        : (state.given or 0) + 1

    AnswerText(n, opened) =                                               # чиста; n ≥ 1
        "Answer this before you go on: make the call, or tell the person in your reply why not and what would make you do it"
        + (opened = true ? "" : "; decline only after reading skill " + GUIDE_NAME)
        + ". Nothing runs unless you do it."
        + (n ≥ 2 ? " This is suggestion <n> with no compression since the first." : "")

    # кожен рядок поради закінчується пробілом і AnswerText(Given(state, tokens), reg.guideOpened):
    #   канал розміру (обидві форми, з keep_cache і без), канал ходу — замість «Your call: nothing runs unless you do it.», порада на кінці етапу
    # кожна претензія каналу, що дає рядок, пише given = Given(state, tokens)

Стан. Поле `given` стану `hint` ([SP_CTX_01_10](./context_editor.structures.sp.md#SP_CTX_01_10)) — скільки рядків поради дано, відколи стан створено; ціле ≥ 1 або відсутнє (порад ще не було). Претензія, що дає рядок, збільшує його на 1; запис без рядка (перевірка каналу ходу, що спожила серію) переносить без змін; зменшення контексту (`tokens < state.tokens`: застосування, компактизація, передача) знімає з усім станом, тож після стискання лічба починається з першої. Файл попередньої версії поля не має — наступна порада перша.

Edge cases:

| Випадок | Поведінка |
|---------|-----------|
| Агент відповів причиною, без виклику | мод цього не бачить: наступна порада каже «suggestion 2»; число означає лише «порад без стискання», а не «без відповіді» |
| Стискання, якого канал розміру ще не побачив (стан не знято), і порада іншого каналу | канал бачить запит, менший за `state.tokens`, і дає пораду як першу (`given` = 1); стан без `tokens` (порада каналу ходу без розміру запиту) — лічба не скидається, число на 1 більше, доки рядок якогось каналу не запише `tokens` і наступне зменшення запиту не побачить канал |
| `guideOpened` відсутнє, а текст навички в контексті (сесія попередньої версії) | рядок просить прочитати навичку; виклик `Skill` ставить поле |
| Субагент, ProbeMode | порад немає, як і раніше |

Errors: відмов немає. Текст будується до претензії; претензія не вдалася — рядка немає і `given` не змінено.

Negative sweep: стан пише лише мод на ланцюжку реєстру; відсутній стан — перша порада; нечитабельний реєстр — порад немає ([SP_CTX_02_37](./context_editor.telemetry.sp.md#SP_CTX_02_37)); кінець — стан знімає зменшення контексту або нова сесія.

### 02_86. StartRequest  {#SP_CTX_02_86}

Purpose: агент, що не відкрив навичку мода, не знає ні етапів, ні правила відповіді на пораду. Замість уривка навички ([SP_CTX_02_76](#SP_CTX_02_76), [SP_CTX_DEC_36](./context_editor.decisions-21.sp.md#SP_CTX_DEC_36)) з промптом іде один рядок-прохання у формі «умова → дія → порядок» ([C_CTX_DEC_50](./context_editor.methods.concept.md#C_CTX_DEC_50), варіант B), і йде він з кожним промптом, доки навичку не відкрито. Змінює вибір тексту в SessionIntro ([SP_CTX_02_27](./context_editor.stages.sp.md#SP_CTX_02_27)).

Processing logic (pseudocode):
    # SessionIntro: вибір тексту (реєстр ok або missing; unreadable — нічого)
    Intro(reg) → { text?, first }:                                        # чиста
        first = reg.introduced = false OR reg.reintroduce = true
        text = reg.guideOpened = true ? none : START_REQUEST
        # IntroWith(reg, pointer): EnvPointer (SP_ENV_02_10) їде з промптом, коли first: після text через порожній рядок, або сам, коли text немає
        # (навичку відкрито до першого промпту: сесія після передачі); після входу промпту з first — introduced = true, reintroduce знято

    START_REQUEST = "context-editor: if the request takes several steps, open the skill " + GUIDE_NAME + " before your first other tool call, then work by it: stages, and each finished stage compressed. If, having read it, you will not, tell the person in your reply why and what would make you. Each [context-editor: suggestion] line asks for the same: its call, or your reason."
    GUIDE_NAME = "context-editor:" + SKILL                                # назва, якою навичку відкривають

    # коли навичку відкрито: на session.append основної розмови, поза ProbeMode і поза вікном копій компактизації (SP_CTX_02_60)
    FUNCTION OpensGuide(row) → bool:                                      # чиста
        RETURN row is of the assistant AND holds a tool_use of SKILL_TOOL whose input.skill, trimmed and without a leading "/", = GUIDE_NAME
            OR row is a prompt of the person whose command (CommandOf) names GUIDE_NAME
    ON such a row: on the registry chain: IF reg is ok or missing AND reg.guideOpened ≠ true: guideOpened = true; write   # missing → новий реєстр з типовими значеннями

    # коли прапорець знімається
    another compaction that stands (ObserveCompaction, SP_CTX_02_18; ObservePassedCompact, SP_CTX_02_55): guideOpened removed in the same registry change that sets reintroduce
    handoff (SP_CTX_02_21): the copied registry has no guideOpened

Рядок іде з кожним промптом, що проходить хук `prompt.submit` мода: людини чи іншого розширення в основній розмові; промпти самого мода хука не проходять (F1). Застосування мода прапорця не знімає: коли воно забрало рядок хоста з текстом навички, про це каже список повернення ([SP_CTX_02_81](./context_editor.reload.sp.md#SP_CTX_02_81)) з готовим викликом. Після чужої компактизації, що лишилась, хост повертає навичку сам, але мод не бачить, чи повернувся її текст (довгу хост обрізає, [SP_CTX_02_82](./context_editor.reload.sp.md#SP_CTX_02_82)), тому прапорець знімається і прохання йде знову.

Вимоги до навички `context-editor:context-stages` (доповнюють таблицю [SP_CTX_02_27](./context_editor.stages.sp.md#SP_CTX_02_27)):

| Що | Вимога |
|----|--------|
| початок файла | речення TOOL_NAMES: інструменти мода кличуть повними назвами `mcp__context-editor__<name>` (до фази 51 його ніс GUIDE_FRAME) |
| етапи | **етапи плану `session_view` — ті самі етапи: їхні позначки достатньо, `context_tag` для них не потрібен**; кінець етапу агент позначає останнім викликом відповіді: порада приходить з результатом цього виклику, а поруч з іншими викликами того самого повідомлення наступна робота вже йде |
| розділ «Suggestions» | правило відповіді: зробити виклик або сказати людині причину й умову; приклад доброї відмови (`Not folding now: the review stage reads the diff rows of implement; I will fold both after the review.`); причина «наступному етапові ці рядки потрібні» чинна, «немає часу» — ні; число в рядку («suggestion 3») — скільки порад минуло без стискання |
| кінець ходу | завершити хід одним рядком після `context_edit` — не зупинка для людини: мод застосовує правку й одразу продовжує сесію сам |
| START_MARK | рядка немає |
| розмір | файл ≤ 9 000 символів, опис ≤ 250 (`tests/skill-limits.sh`; перевірку частини до START_MARK вилучено) |

Edge cases:

| Випадок | Поведінка |
|---------|-----------|
| Запит на один крок | агент навички не відкриває й нічого не пояснює (умова прохання не настала); рядок піде з наступним промптом |
| Агент відкрив навичку й відмовився працювати за нею | прапорець стоїть, прохання більше не йде; причину й умову він сказав людині |
| Виклик `Skill` не вдався (хост відмовив) | прапорець стоїть, тексту навички немає: прохання не повториться, а рядок поради не проситиме прочитати навичку. Прийнято: відмова хоста на встановлену навичку в прогонах не траплялась |
| Людина сама відкрила навичку командою | прапорець стоїть |
| Субагент відкрив навичку | не враховується: його рядки — не основної розмови |
| Реєстр нечитабельний, сховище недоступне | прохання немає; відкриття не записується |
| Запис прапорця не вдався | прохання піде ще раз з наступним промптом |

Errors: відмов немає.

Constants ([SP_CTX_01_12](./context_editor.constants.sp.md#SP_CTX_01_12)): START_REQUEST (≤ START_REQUEST_MAX = 500 символів, перевіряє модульний тест), GUIDE_NAME; SKILL_TOOL — як у SkillNames ([SP_CTX_02_79](./context_editor.reload.sp.md#SP_CTX_02_79)).

Поведінка хоста, на яку спирається контракт: рядок асистента з викликом `Skill` проходить `session.append` основної розмови, а команда людини стоїть у тексті її рядка — живі прогони L1, L2 фази 50 ([SP_CTX_02_79](./context_editor.reload.sp.md#SP_CTX_02_79)); прихований контекст промпту агент читає — прогони фази 49. Чи відкриває агент навичку за рядком-проханням — припущення, яке закрили прогони S1 нижче (обидві моделі відкрили її першим викликом).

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
| Given | стану немає / `given` = 2 / `given` = 4, запит менший за `state.tokens` | 1 / 3 / 1 |
| AnswerText | `n` = 1, навичку відкрито / `n` = 1, не відкрито / `n` = 3 | без речення про навичку й без числа / з `decline only after reading skill context-editor:context-stages` / закінчується `This is suggestion 3 with no compression since the first.` |
| SoftHint, TurnSuggestion, StageEndAdvice | рядок дано, `hint.given` відсутнє / = 2 | рядок закінчується AnswerText; `given` = 1 / 3 |
| TurnSuggestion | перевірка спожила серію без рядка, `given` = 2 | `given` = 2 |
| SoftHint | зменшення контексту, `given` = 4 | стан без `given` |
| `hint` | `given` = 1 / 0, від'ємне, дробове | `ok` / `unreadable` |
| IntroWith | перший промпт з вказівкою / не перший / `guideOpened` = true і перший / вказівки немає | START_REQUEST, порожній рядок, EnvPointer / START_REQUEST / сам EnvPointer, `introduced` стає true / текст без вказівки, `introduced` стає true [тест: «SessionIntro — вказівка на огляд середовища»] |
| Intro | `guideOpened` відсутнє, `introduced` = false / true без `reintroduce` / true з `reintroduce` | START_REQUEST, `first` / START_REQUEST, не `first` / START_REQUEST, `first` |
| Intro | `guideOpened` = true | тексту немає |
| OpensGuide | виклик `Skill` з `context-editor:context-stages`, з `/` попереду, з пробілами / інша навичка, `context-stages` без префікса / команда людини `/context-editor:context-stages` / рядок субагента, копія у вікні копій | так / ні / так / не враховано |
| ObserveCompaction | чужа компактизація, що лишилась, `guideOpened` = true | поле знято разом з `reintroduce = true` |
| Передача | реєстр з `guideOpened` = true | копія без поля |
| START_REQUEST | константа | ≤ 500 символів; починається з `context-editor:`; називає GUIDE_NAME і `[context-editor: suggestion]` |
| `skill-limits.sh` | SKILL.md | START_MARK немає; файл ≤ 9 000, опис ≤ 250 |

Живий сценарій (stream-json, sonnet, установлений мод): сесія читає кілька великих файлів, веде план `session_view` і завершує етап. Очікування: (1) перший промпт несе лише стартову частину (до фази 51; з неї — прохання START_REQUEST, сценарій S1); (2) результат `done` несе пораду з індексами; (3) виклик за нею прийнято, застосування згорнуло діапазон, запит людини лишився дослівно, сесія продовжилась сама. Термінал — `unobserved`, якщо його не проганяли: шлях той самий (`tool.call`), відмінностей хоста не очікується.

**Прогони 2026-12-24** (`.dev_flow/cache/live-test/stage-advice/`, хост 2.1.355, stream-json, sonnet): остаточний код — r4–r7, і r3 з меншим строком: порада прийшла в усіх п'яти за 113–267 мс (час r3 не міряно), агент щоразу виконав готовий виклик, застосування згорнуло діапазон (звільнено 86–116 тисяч токенів), сесія продовжилась сама, слово людини із запиту збереглося; у першому промпті — лише стартова частина. r1 виявив дефект (відповідь хука — у `result`), його виправлено. r2 із цим виправленням і строком 500 мс поради не дав: хост того разу завмирав — виклик `done` тривав 3,7 с (в інших прогонах 0,07–0,36 с), `Write` — 1,6 с (0,04–0,09 с), — а на його рядках ті самі правила пораду дають. Тож причина майже напевно строк; таку паузу не покриє й STAGE_WAIT, і рядки тоді ввійдуть у наступну пораду. Прогони йшли до виправлень рецензії 1; після них — r8: порада за 236 мс, виклик прийнято, звільнено ~86 тисяч токенів, сесія продовжилась. Доставку людини посеред ходу й закриття в паралельній відповіді наживо не проганяли. Термінал і VS Code — `unobserved`.

**Живі сценарії фази 51** (stream-json, установлений мод; кожен — на двох моделях, якими користується розробник: Opus 5.6 і Sonnet 5.6; вердикт на кожну модель окремо):

| Сценарій | Хід | Очікування |
|----------|-----|------------|
| S1 — прохання | запит на кілька кроків у новій сесії | перший промпт несе START_REQUEST і не несе тексту навички; агент відкриває навичку `Skill` до інших викликів або каже людині причину й умову; після відкриття другий промпт рядка не несе |
| S2 — відповідь на пораду | сесія читає великі файли, веде план `session_view`, завершує етап | результат позначки несе пораду, що закінчується AnswerText; агент робить виклик (застосування згорнуло діапазон, сесія продовжилась) або у відповіді людині називає причину й умову |
| S3 — запит на один крок | коротке питання, потім запит на кілька кроків | перший хід без відкриття навички й без пояснень; другий промпт несе START_REQUEST знову |

Термінал — `unobserved`, якщо його не проганяли: шлях той самий (`prompt.submit`, `tool.call`, `session.append`).

**Прогони 2026-12-27** (`.dev_flow/cache/live-test/suggestion-answer/live.py`, журнали `s12-*.log`, `s3-*.log` поруч; хост 2.1.358, stream-json, установлений мод, код після рецензії; запит S1 і S2 не називає ні навички, ні поради):

| Scenario | Sonnet 5.6 | Opus 5.6 |
|----------|------------|----------|
| S1 — прохання | pass: рядок з першим промптом, тексту навички в ньому немає; перший виклик — `Skill` навички мода; `guideOpened` = true, другий промпт без рядка | pass: те саме; перед викликом агент сказав людині, що відкриває дві інструкції |
| S2 — відповідь на пораду | pass (відмова): порада на кінці етапу `read` (~85 тисяч з ~103) закінчується AnswerText без речення про навичку (її відкрито); агент не стискав і у відповіді людині назвав причину («лишався тільки короткий звіт», окупність ~19 запитів) і умову («якби сесія тривала далі з великими завданнями») | pass (відмова): порада ~84 тисячі з ~102; причина — «роботи лишалося на кілька кроків, і це не окупилося б», умова — «якщо продовжимо в цій сесії, стисну прочитані файли на початку наступного завдання» |
| S3 — запит на один крок (два короткі питання підряд) | pass: рядок з обома промптами, навичку не відкрито, пояснень немає, `guideOpened` відсутнє | pass: те саме |

`unobserved`: термінал (не проганяли); гілка S2 «агент робить виклик» у цій фазі (обидві моделі відмовили, бо роботи лишалося два кроки; сам виклик за порадою спостережено у фазі 49, r3–r7); відмова без відкритої навички (речення «decline only after reading skill …») і число поради від другої — обидві моделі відкрили навичку й дістали одну пораду; повторне прохання після підсумку хоста. Один прогін на сценарій і модель: частку відповідей у робочих сесіях міряє перевірка результату задачі.

Результат для агента: частка сесій від 30 запитів, де агент відкрив навичку, і частка порад, на які він відповів викликом або причиною в тексті, — повторний вимір `context-usage` після 10 нових сесій на кожній з двох моделей (база — задача `stage-adoption`, перевірка OUT_20261224_01). Якщо на одній з моделей агент і далі мовчки пропускає поради — повернення до [C_CTX_DEC_49](./context_editor.methods.concept.md#C_CTX_DEC_49), варіант C.

## 06. Відкат  {#SP_CTX_STAGEADV_06}

Повернення коду попередньої версії: поля `hint.boundary`, `hint.given` і `guideOpened` стара перевірка пропускає (зайвих полів не відхиляє) і зберігає при записі. Версія фази 49 читає SKILL.md до рядка START_MARK, а без нього бере весь файл (понад 2 тисячі токенів з першим промптом): відкат коду фази 51 повертає і SKILL.md тієї версії. Даних до перенесення немає.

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

### DEC_54 — Як мод знає, що навичку відкрито  {#SP_CTX_DEC_54}

> **Status:** resolved (agent) — рівень специфікації, виконавець; показано розробникові на design sign-off фази 51, заперечень немає
> **Date:** 2026-12-27
> **Decision owner:** agent (spec-author)
> **Level:** specification

**Question:** Прохання відкрити навичку ([SP_CTX_02_86](#SP_CTX_02_86)) іде, доки її не відкрито, а рядок поради просить прочитати навичку лише того, хто її не читав. Звідки мод це знає і коли забуває?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — прапорець `guideOpened` у реєстрі тегів: ставить виклик `Skill` основного агента чи команда людини, знімають чужа компактизація і передача | один запис на сесію; перезавантаження модуля і `--resume` його зберігають; після власного стискання про навичку каже список повернення |
| B — виводити з записів рядків хоста (`hostrows.json`): навичка відкрита, поки є її запис | без нового поля, але запис зникає з кожним застосуванням, що забрало рядок навички: прохання поверталося б після стискання і дублювало б список повернення |
| C — пам'ять модуля | без запису на диск, але перезавантаження модуля чи новий процес повторюють прохання агентові, що навичку вже читав |

**Decision:** A.
**Rationale:** прохання має зникнути після першого відкриття і повернутись лише тоді, коли текст навички справді міг піти без списку повернення (чужа компактизація, нова сесія після передачі).
**Rejected because:** B сперечається зі списком повернення; C повторює прохання без причини.
**Revisit when:** хост почне відмовляти у виклику `Skill` встановленої навички (прапорець тоді стоїть без тексту навички).
