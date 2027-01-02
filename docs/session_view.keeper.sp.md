# Представлення сесії — специфікація супроводу ведення: оповідач, нагадування, план субагента

> **Code:** SP_SESS (дочірній файл набору)
> **Status:** active
> **Created:** 2027-01-02
> **Updated:** 2027-01-02
> **Umbrella:** [SP_SESS](./session_view.sp.md)
> **Concept:** [ядро C_SESS](./session_view.core.concept.md)
>
> Що тримає план живим: оповідач, що переказує нотатки й складає план із подій, прохання й нагадування ведучому й субагентові, план субагента з переходами його етапу, навичка `visual:session-plan`. Читати, коли змінюєте тексти, моменти чи умови цих прохань або те, що пише субагент. Стан та інструмент — в [ядрі](./session_view.core.sp.md), події дій — у [вимірі](./session_view.measure.sp.md); рішення — у [рішеннях ядра](./session_view.core_decisions.sp.md), перевірки — у [перевірках ядра](./session_view.core_checks.sp.md).

## Contents

- [02. Contracts](#02-contracts) — оповідач, нагадування ведучому й субагентові, план субагента, навичка плану сесії
- [04. State Transitions](#04-state-transitions) — етап плану субагента
- [Changelog](#changelog)

## 02. Contracts

### 02_04. Оповідач  {#SP_SESS_02_04}

Виклик `$.model.complete` моделі sonnet поза розмовою.

**Коли.** Мод перевіряє умови після операцій `plan`, `stage` і `note`, на кожному `turn.start` (там видно зміну сесії, 02_06) і `turn.complete` головного агента, на `agent.spawn` і на кінцевому стані вузла субагента (`agent.report` чи кінцевий стан фонового агента зі списку хоста: там мод дописує подію), після події дій ([DEC_44](./session_view.core_decisions.sp.md#SP_SESS_DEC_44)), коли `clients` стає ≥ 1, після читання стану сесії ([02_06](./session_view.core.sp.md#SP_SESS_02_06)) і з відкладеної перевірки. Перевірка — крок ланцюга змін ([02_06](./session_view.core.sp.md#SP_SESS_02_06)): вона бачить кожну зміну, поставлену раніше. Сам виклик іде поза ланцюгом, а його відповідь — знову кроком ланцюга. Виклик іде, коли всі умови разом: `clients ≥ 1`; немає виклику в польоті; від попереднього виклику минуло `≥ NARRATOR_MIN_MS`; є робота — нотатки ведучого без переказу, межа етапу після попереднього виклику, поки плану ведучого немає (за нею йдуть нотатки оповідача), групи тек «з подій» без назви або потрібен план (немає плану ведучого й є `planDraft`, або плану ще немає й `mainTools ≥ EVENTS_PLAN_AFTER`, або є нові події після плану оповідача — з подій чи з режиму планування). Робота є, а не минуло `NARRATOR_MIN_MS` чи виклик у польоті → відкладена перевірка на `lastCallAt + NARRATOR_MIN_MS` (одна; `narrator.timer`). Так нотатка, додана всередині вікна, дістає переказ без нової події.

**Робота без відповіді.** Успішний виклик записує в `narration.unanswered` те, про що його просили, а він не відповів: план (`plan: null`, коли план просили), нотатки без `retold`, групи без назви. Така робота не рахується, поки в `narration.events` не з'явиться нова подія; нова подія очищає `unanswered`. Новий `planDraft` очищає `unanswered.plan`: це новий вхід плану; так само план не стає роботою без відповіді, коли новіший `planDraft` прийшов під час виклику. Так оповідач, що не дає плану чи назви, не викликається на кожній точці перевірки.

**Події оповідача.** Мод дописує в `narration.events` рядок (англійською) на межу етапу операції `stage` (`stage "<назва>" done; "<назва>" running (attempt 2)`), на запуск агента (`agent started (<тип>: <опис доручення>)`) і на його звіт — один раз, коли вузол дістає кінцевий стан (`agent done (…)`). На `turn.complete` головного агента мод дописує кількість прочитаних і змінених файлів цього ходу за теками верхнього рівня (`files this turn: docs/ read 1; src/ read 2, changed 1`): з журналу позначок фокусу `recent` від початку ходу, будь-якого агента, лише файлових інструментів (без `search`), кожен файл один раз; хід без файлів рядка не дає. План оповідача подій не дає: інакше кожна його зміна просила б план знову. Успішний виклик прибирає з `narration.events` ті події, які ніс, і дописує їх у `narration.told` (≤ `NARRATOR_HISTORY`, найстаріші йдуть); подія, що прийшла під час виклику, лишається.

**Подія дій** ([DEC_44](./session_view.core_decisions.sp.md#SP_SESS_DEC_44)). Довгий хід головного агента без субагентів інакше не дає оповідачеві жодної події до свого кінця. Поки плану ведучого немає, мод після нотатки дії виклику головного агента ([02_30](./session_view.measure.sp.md#SP_SESS_02_30)) рахує позначки дій головного агента з `at > activityAt` (без `activityAt` — усі позначки журналу `actions`). Їх стало `≥ NARRATOR_ACTIVITY_CALLS` → мод дописує подію `actions: <t1>; <t2>; …` — тексти цих позначок у порядку часу, крім голого підпису мода ([02_30](./session_view.measure.sp.md#SP_SESS_02_30), «Поточна дія»), кожен текст один раз (лишається найновіший його випадок), найновіші `NARRATOR_ACTIVITY_MAX`, найстаріші з них виходять, доки подія не вміститься в `NOTE_MAX` (подію довшу мод обрізав би з кінця й відтяв би найновіші), — і ставить `activityAt ← now`. Усі позначки — голі підписи → події немає, а `activityAt ← now` так само: наступний поріг рахується заново. `turn.complete` головного агента ставить `activityAt ← now` (кінець ходу дає свій рядок файлів). З планом ведучого події дій немає й `activityAt` не змінюється: подій оповідач тоді не переказує.

**Запит-команда** ([DEC_47](./session_view.core_decisions.sp.md#SP_SESS_DEC_47)). Для запиту людини, що запускає команду (`/dev-flow do <URL>`, `/survey tally`), текст `turn.start` — розмітка команди, а розгорнутий текст команди йде окремим рядком `isMeta` ([01_04](./session_view.sp.md#SP_SESS_01_04)); для навички це весь її `SKILL.md`, де аргументи стоять у кінці. Тому оповідач дістає як запит такого ходу рядок команди з її описом:

```
commandOf(text):
  t ← text без пробілів по краях
  t не починається з "<command-message>" і не з "<command-name>" → null
  name ← вміст першої пари <command-name>…</command-name> без пробілів по краях і без одного "/" на початку
  пари немає, name порожнє чи має пробіл → null
  args ← вміст першої пари <command-args>…</command-args> після неї без пробілів по краях; пари немає → ""
  → { name, args }

requestOf(text, about):            // about — опис команди або null
  cmd ← commandOf(text); cmd = null → text
  line ← "/" + cmd.name + (cmd.args ≠ "" ? " " + cmd.args : "")
  → about ≠ null ? line + " — command: " + about : line
```

`about` — `description` першого запису `$.command.list()` з `name = cmd.name` без пробілів по краях; порожній опис, запису немає, виклик відмовив чи не відповів за `COMMAND_LIST_MS` → `null`, і для відмови чи тайм-ауту — рядок у журнал налагодження. Хук `turn.start` головного агента питає список лише тоді, коли `commandOf(text) ≠ null`, і чекає відповіді (обмежено через `$.clock.after`) до того, як ставить свою реакцію в ланцюг змін ([02_03](./session_view.measure.sp.md#SP_SESS_02_03), [02_06](./session_view.core.sp.md#SP_SESS_02_06)): реакції ходу стоять там по порядку подій. `narration.firstPrompt ← clipText(cleanText(requestOf(text, about)), FIRST_PROMPT_MAX)`, якщо ще немає: опис стоїть після аргументів, тож обрізання з кінця забирає спершу його. Сутностей HTML в описі (`-&gt;` з frontmatter навички) мод не розкодовує. Звірка запитів сторінки на `turn.start` ([02_20](./session_view.interaction.sp.md#SP_SESS_02_20)) бере `text` без змін; хід субагента, хід, коли `firstPrompt` уже є, і текст, що не є розміткою команди, ведуть себе як до DEC_47.

**Вхід** (один JSON у тексті запиту після інструкції): `lang` мови сторінки (`Page.lang`; до макета — `en`); `task`; `stages` (`title`, `status`) чинного плану; `notes` — до `NARRATOR_BATCH` найстаріших нотаток ведучого без переказу (`id`, `text`); `events` — тексти `narration.events`; `history` — `narration.told` від найстарішої: `{ minAgo: int, text: string }`, де `minAgo` — повні хвилини від `at` події до миті виклику; `askPlan: bool` — чи просять план; `request` — `narration.firstPrompt`, лише коли просять план без `planDraft`; `planDraft` — текст, коли він є; `groups` — до `NARRATOR_BATCH` шляхів тек «з подій» без назви ([02_14](./session_view.map.sp.md#SP_SESS_02_14)); `keeperSilent: bool` — плану ведучого немає. Виклик просить лише роботу, що рахується: нотатки, план і групи з `narration.unanswered` у вхід не йдуть.

**Інструкція** (англійською, у коді дослівно): переказати кожну нотатку 0–3 реченнями простою мовою `lang` для аудиторії поза задачею, без оцінок, шляхів, ідентифікаторів і жаргону; не додавати фактів, яких немає у вході; коли просять план, скласти 3–7 етапів із запиту, історії, подій або `planDraft` і назвати поточний номером від 1; `request` виду `/<команда> <аргументи> — command: <опис>` — запит-команда: аргументи — слова людини, опис каже, яку роботу команда запускає; етапи з `stages` зберігати, доки вони підходять, у тому самому порядку й з тими самими назвами; коли події показують роботу пізнішого етапу (наприклад, рецензію чи перевірку після змін), поточним стає той етап; роботі, що не лягає на жоден етап, додати етап після виконаних і поточного, не перед ними; `history` — уже розказані події, тло для `events`; коли `keeperSilent`, додати до `NARRATOR_NOTES` нотаток про те, що сталося за подіями; дати кожній групі коротку зрозумілу назву; відповісти лише JSON.

**Вихід:** `{ "retold": [{ "id": string, "text": string }], "plan": null | { "title": string, "goal": string | null, "stages": [{ "title": string }], "current": int | null }, "notes": [{ "stage": int | null, "text": string }], "groups": [{ "path": string, "name": string }] }`; `notes` і `groups` можуть бути відсутні; `plan.stages` — від 1 до `MAX_STAGES` етапів з непорожньою назвою; `current` — номер етапу від 1. Одну огорожу коду навколо об'єкта мод знімає: JSON в огорожі — той самий JSON.

**Дія.** Для кожного `retold` з відомим `id` мод ставить `Note.retold` (обрізано до `RETELL_MAX`; переказ з 0 речень — порожній рядок) і `retoldAt`. `plan` мод бере лише тоді, коли його просили (`askPlan`) і ведучий плану не оголосив: `source` = `planmode`, якщо у вході був `planDraft` (тоді `planDraft ← null`, коли під час виклику не прийшов новіший) або чинний план оповідача — з режиму планування, інакше `events`; етапи `e1…` з `by: narrator`; `task` — від оповідача, коли завдання немає чи його задав оповідач. Статуси: до `current` — `done`, `current` — `running`, після — `planned`; `current = null` — усі `planned`. Спроби такого плану мод веде сам на кожну зміну `current`: спроба, що триває, закривається (`done`, або `skipped`, коли етап повернувся в `planned`), етап `current` відкриває спробу n+1. Етап попереднього плану оповідача з тим самим `id` зберігає спроби й пункти; етап, якого в новому плані немає, віддає метрики в кошик `""`, як у [02_02](./session_view.core.sp.md#SP_SESS_02_02). Зміна активного етапу посеред ходу головного агента ділить хід, як межа ведучого ([DEC_19](./session_view.core_decisions.sp.md#SP_SESS_DEC_19)). `notes` мод бере лише за `keeperSilent`: `Note` з `by: narrator`, етапом за номером плану оповідача (немає — до плану), текст обрізано до `NOTE_MAX`, щонайбільше `NARRATOR_NOTES`. `groups` зі шляхом, про який просили, — у `narration.groups`, назва обрізана до `TITLE_MAX`. `narration.unanswered` дістає роботу без відповіді лише тоді, коли під час виклику не прийшло нової події (для плану — ще й новішого `planDraft`): вони вже зробили її знову чинною. Рамка «з подій» чи «з плану агента» — на сторінці ([01_13](./session_view.layout.sp.md#SP_SESS_01_13)).

**Збій.** Тайм-аут `NARRATOR_TIMEOUT_MS`, помилка виклику, вихід не JSON чи не за схемою — стан не змінено, `narration.events` лишаються, рядок у журнал налагодження, `failures++`. Наступний виклик — не раніше за `NARRATOR_MIN_MS · 2^(failures − 1)`, але не пізніше за `10 · NARRATOR_MIN_MS` після попереднього; відкладена перевірка — на цю мить. Успішний виклик скидає `failures ← 0`. Режим презентації тоді показує нотатки ведучого як є ([C_SESS 3.9](./session_view.core.concept.md#C_SESS_03_09)).

### 02_05. Нагадування ведучому  {#SP_SESS_02_05}

Прохання й нагадування не залежать від того, чи відкрита сторінка: план — робочий список агента ([C_SESS_DEC_34](./session_view.core.concept.md#C_SESS_DEC_34), [DEC_52](./session_view.core_decisions.sp.md#SP_SESS_DEC_52)). Сторінку питає лише підказка про карту (нижче); оповідач працює лише за відкритої сторінки ([02_04](#SP_SESS_02_04)).

**Завершений план ведучого** ([DEC_54](./session_view.core_decisions.sp.md#SP_SESS_DEC_54)) — план ведучого (`source = keeper`), у якому жоден етап чинного плану (`earlierPlan = false`) не `planned` і не `running`. Етап попереднього плану, що лишився `planned` (`restart`, потім `plan` без нього), плану не відкриває, як не входить він і в прогрес ([02_03](./session_view.measure.sp.md#SP_SESS_02_03) «Прогрес») та рядок стану. План ведучого, що не завершений, — відкритий (`openKeeperPlan`).

**Нагадування «немає плану»** ([C_SESS_DEC_35](./session_view.core.concept.md#C_SESS_DEC_35)). Мод перевіряє умови на кожному `tool.call` головного агента, крім `session_view` і `AskUserQuestion`. Усі умови разом: плану ведучого немає (`plan` відсутній чи `source ≠ keeper`) або його завершено (вище); час роботи від `keeper.lastCallAt` (а без жодного виклику — від `task.startedAt`, без завдання — від `measure.startedAt`) `≥ KEEPER_STALE_MS`; від `keeper.lastRemindAt` минуло `≥ REMIND_EVERY_MS`. Час роботи від мітки `T` — сума перетинів інтервалів `work` з `measure.activity` ([02_03](./session_view.measure.sp.md#SP_SESS_02_03) «Активність») з проміжком `[T, now]`, а інтервал, що триває, — до `now`: очікування людини (`person`: жоден агент не працює або відкрито діалог вибору, зокрема `AskUserQuestion` головного агента, [02_22](./session_view.interaction.sp.md#SP_SESS_02_22)) і проміжки без мода (`gap`) не входять. Хід головного агента триває вже тому, що прийшов його `tool.call`: коли жоден інтервал не відкритий (перезавантаження модуля закрило його проміжком `gap`, а новий відкриє лише `turn.start`), час від кінця останнього інтервалу до `now` — теж робота.

**Як** ([DEC_07](./session_view.core_decisions.sp.md#SP_SESS_DEC_07)). Мод передає виклик `next(e)` і повертає його відповідь з дописаним `context`. `keeper.lastRemindAt ← now`. Відповідь — відмова (`deny`): `context` вона не несе ([01_04](./session_view.sp.md#SP_SESS_01_04)), тож мод повертає її без змін і не оновлює `lastRemindAt`; нагадування йде з наступним викликом.

**Текст** (англійською, дослівно; `<skill>` — `PLAN_SKILL`, `visual:session-plan`, [02_34](#SP_SESS_02_34)):

- є план оповідача: `The task has no plan from you, so the session page shows stages guessed from events: <stages>. Declare your plan now with one session_view call (op plan, each stage with its status): keep these stages or correct them, then mark each stage boundary when it happens. The skill <skill> says how.` — `<stages>` — етапи чинного плану оповідача (без `earlierPlan`) по порядку: `<n> "<title>" <status>`, через `; `;
- немає жодного плану: `The task has no plan from you. If it takes several steps, open the skill <skill> and declare your plan now with one session_view call (op plan, the stages with their status) — it is your working list, and the session page shows it to the person — then mark each stage boundary when it happens. If, having read the skill, you will keep no plan, tell the person in your reply why and what would make you.`
- план ведучого завершено: `Your session_view plan is finished: no stage is planned or running. If you have moved on to a new task of several steps, declare its plan now with one session_view call (op plan, new: true, the stages with their status), then mark each stage boundary when it happens. The skill <skill> says how.`

Нагадування — коротке пряме прохання з дією й ціною в один виклик, без тону системної вказівки ([DEC_43](./session_view.core_decisions.sp.md#SP_SESS_DEC_43)); не повторюється частіше за поріг.

**Коли план ведучого є й не завершений** ([C_SESS_DEC_35](./session_view.core.concept.md#C_SESS_DEC_35), [DEC_54](./session_view.core_decisions.sp.md#SP_SESS_DEC_54)), мод не нагадує про вік плану: межі ведучий позначає сам тим самим кроком, що й інші записи, за навичкою плану сесії ([02_34](#SP_SESS_02_34)), а сторінка показує вік останньої нотатки. Нагадування за часом з планом фази 21 прибрано. Події, що межують етапи, дають нагадування за подіями.

**Нагадування за подіями** ([DEC_52](./session_view.core_decisions.sp.md#SP_SESS_DEC_52), [DEC_54](./session_view.core_decisions.sp.md#SP_SESS_DEC_54)). Подія ведучого — кінцевий стан вузла субагента (`agent.report` чи кінцевий стан фонового агента зі списку хоста, [02_03](./session_view.measure.sp.md#SP_SESS_02_03); текст `the subagent "<опис, порожній — тип>" ended: <done | failed | stopped>`) і коміт головного агента ([02_03](./session_view.measure.sp.md#SP_SESS_02_03) «Коміт»; текст `a commit was made`). Подія йде в `keeperEvents` ([01_08](./session_view.measure.sp.md#SP_SESS_01_08)). На кожному `tool.call` головного агента, крім `session_view` і `AskUserQuestion`, мод вилучає події з `at ≤ keeper.lastCallAt` і перевіряє: події лишились; план ведучого є (`source = keeper`) і не завершений; від `keeper.lastRemindAt` минуло `≥ EVENT_REMIND_MS`. Тоді — той самий канал, що й нагадування «немає плану», з текстом `Since your last session_view update: <тексти подій через "; ">. If a stage ended or a result came, mark it now (op stage done, then the next; op note for the result).`, перенесенням рядка й рядком стану ведучого ([DEC_51](./session_view.core_decisions.sp.md#SP_SESS_DEC_51)); `keeperEvents ← []`, `keeper.lastRemindAt ← now`. Коміт цього самого виклику стає подією до перевірки, тож нагадування йде з відповіддю виклику коміту (живий прогін L15 r2). Відмова — без змін, події лишаються. Без плану ведучого чи з завершеним планом події вилучено: тоді план просять рядок доручення й нагадування «немає плану».

**Рядок доручення ведучому** ([DEC_43](./session_view.core_decisions.sp.md#SP_SESS_DEC_43), [DEC_52](./session_view.core_decisions.sp.md#SP_SESS_DEC_52)). На `prompt.submit` головного агента, коли всі умови разом: плану ведучого немає (`plan` відсутній чи `source ≠ keeper`) або його завершено (на початку розділу); запит — слова людини (`origin.kind` ∈ { `composer`, `bridge`, `sdk` }; у VS Code запит людини — `sdk`) і не `isMeta`; текст запиту не називає `session_view`. Тоді мод передає `next` подію з `context`, до якого дописано текст (англійською, дослівно; `<tool>` — `mcp__visual__session_view`, `<skill>` — `PLAN_SKILL`): `(If the request takes several steps, first open the skill <skill>, then declare the task's plan with the session_view tool (<tool>), op plan — it is your working list, and the session page shows it to the person — and mark each stage boundary when it happens, in the same step as your other records of it. If, having read the skill, you will keep no plan, tell the person in your reply why and what would make you.)`; за завершеного плану ведучого — `(Your session_view plan is finished. If this request takes several steps, declare its plan with the session_view tool (<tool>), op plan with new: true — the skill <skill> says how — and mark each stage boundary when it happens, in the same step as your other records of it.)` Рядок іде з кожним таким запитом, доки ведучий не оголосив плану (після завершеного — нового): він стоїть біля слів людини на старті роботи, і стиснення контексту його не губить — наступний запит несе його знову. `keeper.lastRemindAt` рядок не змінює. Запит, який мод чи інший плагін подає сам (`plugin`), сповіщення задачі, повідомлення іншої сесії й запланований запуск рядка не дістають. План ведучого мод читає зі стану сесії запиту: запит після `/clear` чи `/resume` приходить раніше за хід, що вантажить його сесію (тека запиту ≠ завантаженої), тож мод судить його як без плану ведучого. Запит-команда (`/dev-flow do <URL>` у сесії 4sharedFlutter; `command` задано) — теж слова людини.

**Підказка про карту.** Тим самим каналом і на тих самих викликах мод один раз за сесію каже ведучому, що проєкт не має файлу карти: умови (сторінку відкрито) й текст — у [02_25](./session_view.map.sp.md#SP_SESS_02_25). Підказка й нагадування можуть іти одним `context`.

**Рядок доручення** ([C_SESS_DEC_28](./session_view.core.concept.md#C_SESS_DEC_28), [DEC_35](./session_view.core_decisions.sp.md#SP_SESS_DEC_35) C, [DEC_52](./session_view.core_decisions.sp.md#SP_SESS_DEC_52)). На `agent.spawn` мод передає `next` подію з `prompt`, до якого після порожнього рядка дописано текст (англійською, дослівно; `<tool>` — повна назва інструмента, `mcp__visual__session_view`): `(If your task has several steps, first declare your own plan with the session_view tool (<tool>), op plan — the main agent and the session page see it under your node — then mark each stage with op stage as you go and add op note for a finding. The task's plan belongs to the main agent.)` Без змін лишається повторний запуск (`resume`: зміну промпту хост ігнорує й каже про це) і промпт, що не рядок, порожній (повторний запуск без повідомлення чи форк без тексту після команди) чи вже називає `session_view` як інструмент, коротким чи повним іменем, а не частиною шляху (`docs/session_view.sp.md`: `visual` стоїть нижче `named-values` і бачить промпт із дописаними константами, [SP_NVAL_DEC_25](./named_values.sp.md#SP_NVAL_DEC_25)) (головний агент попросив сам; заодно другий прохід рядка не повторює).

**Нагадування субагентові** — запасне до рядка доручення ([DEC_35](./session_view.core_decisions.sp.md#SP_SESS_DEC_35)). Мод перевіряє умови на кожному `tool.call` субагента `a`, крім `session_view`. Усі умови разом: `view.agentPlans` не має плану `a`; `tools` вузла `a` разом із цим викликом `≥ AGENT_PLAN_AFTER`; `a ∉ view.agentHints` і `a` немає в пам'яті нагадувань модуля; вузол `a` не в кінцевому стані. Тоді мод передає виклик `next(e)` і повертає його відповідь з дописаним `context`; `a` іде в пам'ять нагадувань одразу (як `remindAt`: два близькі виклики не несуть його обидва), а кроком ланцюга — у `view.agentHints`. Відповідь-відмова (`deny`) — без змін, без позначки; нагадування йде з наступним викликом. Одне нагадування на субагента за сесію: повторний запуск того самого агента нового не дає. Текст (англійською, дослівно): `Your work shows under your node in the session view's agent tree. Declare your own plan now with session_view op plan (the stages of your task), then mark each stage with op stage as you go and add op note for a finding; skip it only for a task of one or two steps. The task's plan belongs to the main agent.`

### 02_29. План субагента  {#SP_SESS_02_29}

Субагент веде план власної роботи тим самим інструментом ([C_SESS_DEC_28](./session_view.core.concept.md#C_SESS_DEC_28), [DEC_34](./session_view.core_decisions.sp.md#SP_SESS_DEC_34)). Агент `a` — `agentId` події `tool.call`; вхід агента не називає. Вузла `a` ще немає (виклик раніше за будь-яку подію субагента) → вузол створено, як у «Появі субагента» ([02_03](./session_view.measure.sp.md#SP_SESS_02_03)). Перевірка входу — та сама, що в ведучого ([03_03](./session_view.core.sp.md#SP_SESS_03_03)), з межами нижче; порядок — перевірка → зміна копії → запис `view.json` → відповідь; невдалий запис — `STORAGE`. Виклик субагента не змінює `keeper`, `task`, плану завдання, пунктів, пропозицій, карти, `narrator.lastBoundaryAt` і роботи оповідача.

```
plan_a(input):
  перевірити: title, goal?, reason? ≤ NOTE_MAX, 1 ≤ |stages| ≤ AGENT_STAGES_MAX (інакше LIMIT), id за формою й унікальні, status? ∈ StageStatus, щонайбільше один running; new не діє
  old ← agentPlans[a]
  running ← етап old зі status running
  якщо old і running і running.id ∉ input.stages.id → відмова PLAN_DROPS_RUNNING
  moves ← ходи етапів old за статусом з входу — те саме правило, що в plan ведучого (02_02, DEC_50): BAD_INPUT, REASON_REQUIRED, STAGE_BUSY
  якщо old і moves = [] і title, goal і перелік (id, title, goal) не змінились → unchanged
  stages ← для кожного s з input.stages:
    етап old з тим самим id ? {...він, title, goal}
      : { id, title, goal, status: s.status ?? planned, attempt: 0, startedAt: null, endedAt: null, reason: null, auto: null }
    новий етап з status ≠ planned → attempt ← 1, startedAt ← now; endedAt ← now, коли status кінцевий (DEC_50)
  moves → переходи 04_06 над stages, у тому самому порядку, що й у ведучого; перезапуск → reason ← input.reason
    і одна нотатка агента (note_a з stage = null) з reason на всі перезапущені етапи
  agentPlans[a] ← { agent: a, rev: nextRev++, title, goal, stages, at: old?.at ?? now, updatedAt: now }
  |agentPlans| > AGENT_PLANS_KEPT → вилучено план з найдавнішим updatedAt (не a)

stage_a(input):                              // input як у stage ведучого
  немає agentPlans[a] → NO_PLAN (hint «declare your own plan first: op plan»)
  s ← етап плану a за StageRef (номер 1…N або id); немає → UNKNOWN_STAGE
  перехід за 04_06 (unchanged, BAD_TRANSITION, STAGE_BUSY, REASON_REQUIRED) — та сама таблиця, що в ведучого (04_01, DEC_49);
    done чи fail етапу planned → підсумок «<id> started and <status>»; then і «still planned before» — як у stage ведучого
  return і restart → reason нотаткою агента (note_a з agentStage = s.id) перед note
  note → note_a(note, stage = s.id)
  rev ← nextRev++; updatedAt ← now

note_a(input):
  text ≤ NOTE_MAX; stage?: StageRef плану a (немає плану чи етапу → UNKNOWN_STAGE), null — без етапу плану a
  agentStage ← stage задано ? той етап (null для null) : етап плану a зі status running, інакше null
  n ← вузол a
  та сама нотатка, що й остання нотатка агента a, → unchanged
  notes += { by: agent, agent: a, agentStage, stageId: n.stageId, attempt: n.attempt, text, at: now, retold: null, retoldAt: null }
  понад MAX_NOTES — іде найстаріша нотатка (будь-якого автора)
  підсумок «note <id> on <agentStage> of your own plan» | «note <id> on your own plan» (agentStage = null)   // DEC_51

note_a_edit, note_a_remove(input):            // як note_edit, note_remove ведучого (02_02), DEC_51
  n ← нотатка з id і by = agent, agent = a; немає → UNKNOWN_NOTE
  stage у edit → agentStage ← етап плану a (null — без етапу); stageId і attempt нотатки не змінюються

close_a(final, lang, now):                    // вузол a дістав кінцевий стан (04_02): done | failed | stopped
  немає agentPlans[a] → нічого
  етап running → done (final = done) | failed (failed) | skipped з reason ← words(lang).stopped (stopped); endedAt ← now; auto ← running
  кожен етап planned → skipped: attempt ← attempt + 1, startedAt = endedAt = now, reason ← words(lang).notMarked; auto ← planned
  щось змінилось → rev ← nextRev++; updatedAt ← now

open_a(a):                                    // вузол a з кінцевого стану знову running (04_02), DEC_48
  немає agentPlans[a] → нічого
  етап з auto = running, жоден інший етап не running → status running, endedAt ← null   // та сама спроба
    reason ← null лише там, де його поставив close_a (вузол stopped: етап skipped з причиною stopped)
  етап з auto = running, інший етап уже running → як auto = planned (інваріант одного running)
  етап з auto = planned → status planned, attempt ← attempt − 1, startedAt ← null, endedAt ← null, reason ← null
    (причину перезапуску, яку close_a замінив на notMarked, план не зберігає)
  у кожного з них auto ← null; щось змінилось → rev ← nextRev++; updatedAt ← now
```

Етапи старого плану субагента, яких немає в новому, зникають разом зі статусами: план субагента не має етапів попереднього плану. Нотатку без плану мод приймає: короткий субагент може дати нотатку, не оголошуючи плану. Підсумки відповіді: `plan rev <rev>: <K> stages of your own plan`, а коли `M > 0` етапів прийшли зі старого плану зі статусом — ще `(<M> kept with their status: <id> <status>, …)`: кожен збережений етап названо зі статусом, як у ведучого ([02_02](./session_view.core.sp.md#SP_SESS_02_02); саме число «kept» читалося б як збережені означення, правило STRUCT-07); статуси з входу, ходи й перезапуски — як у ведучого; `stage` — як у ведучого; `note` — як у `note_a` вище: підсумок каже «your own plan», щоб субагент не читав нотатку як нотатку плану завдання (сесія 4sharedFlutter 2026-12-10: «note n14 on your task»). Кожна відповідь закінчується рядком стану власного плану ([01_09](./session_view.core.sp.md#SP_SESS_01_09)). Кінцевий стан вузла субагента закриває його план (`close_a`, [DEC_45](./session_view.core_decisions.sp.md#SP_SESS_DEC_45)): той самий крок ланцюга, що ставить кінцевий стан вузла, — `agent.report` чи кінцевий стан фонового агента зі списку хоста ([02_03](./session_view.measure.sp.md#SP_SESS_02_03)). `words(lang)` — підписи мови сторінки (`Page.lang`, до макета — `en`): `notMarked` — en `not marked by the agent before it ended`, uk `агент не позначив до кінця`; `stopped` — en `the agent was stopped`, uk `агента зупинено`; причина лишається тією мовою, якою була в мить кінця. Етапи `done`, `skipped` і `failed` кінець не чіпає. Закриття — не остаточне ([DEC_48](./session_view.core_decisions.sp.md#SP_SESS_DEC_48)): хост дає кінцевий статус і фоновому агентові, що закінчив хід, але чекає своєї фонової задачі; коли такий агент працює знову (повторний запуск, [04_02](./session_view.measure.sp.md#SP_SESS_04_02)), `open_a` знімає те, що поставив мод (`auto`), а етапи, які агент позначив сам, лишаються. Кінець повторного запуску закриває план знову. `new: true` плану завдання ([02_02](./session_view.core.sp.md#SP_SESS_02_02)) плани субагентів не чіпає, а нотатки субагентів прибирає разом з усіма нотатками.

### 02_34. Навичка плану сесії  {#SP_SESS_02_34}

Навичка мода `visual:session-plan` ([C_SESS_DEC_35](./session_view.core.concept.md#C_SESS_DEC_35), [DEC_54](./session_view.core_decisions.sp.md#SP_SESS_DEC_54)) — правила ведення плану, які агент читає перед першим планом сесії. Файл — `mods/visual/skills/session-plan/SKILL.md`, англійською; `name` і тека — `PLAN_SKILL` без `visual:` (`hooks/session/constants.ts`, поряд з `MAP_SKILL`); опис ≤ 250 символів, файл ≤ 9000 — перевіряє `tests/skill-check.sh`, як навички `picture-design` і `project-map` ([05_01](./session_view.core_checks.sp.md#SP_SESS_05_01)). Мод файлу не читає й не змінює: хост показує опис у переліку навичок, а тіло — коли агент відкриває навичку.

**Зміст**, розділами по порядку:

1. Навіщо план: робочий список агента, який бачить людина; мод відносить час, токени й виклики до етапу, що виконується в кожну мить ([02_03](./session_view.measure.sp.md#SP_SESS_02_03)).
2. Етапи: план — щойно склалися кроки; етап — фаза, через яку пройде робота (процес з названими фазами — ті самі фази), 3–8 етапів; короткі `id`, ті самі в кожному виклику; етап, пройдений до оголошення, — зі своїм статусом.
3. Межа тим самим кроком: позначка — частина кроку, що перетинає межу; запис межі деінде (файл задачі, список справ, рядок людині) — той самий крок; `stage done X then Y`; ціна пізньої позначки й наздоганяння одним планом (усі межі в одну мить, проміжні етапи без власного часу, лише разом із тим, де лежить робота, [DEC_55](./session_view.core_decisions.sp.md#SP_SESS_DEC_55)).
4. Субагенти: етап починають до запуску; субагент належить етапові, що виконується в мить запуску, а виклик `session_view`, що змінює етап одразу після запуску (у тому самому ході, без інших викликів між ними), переносить субагента, що ще працює ([02_03](./session_view.measure.sp.md#SP_SESS_02_03) «Переприв'язка субагента»); субагент веде власний план, і етапів плану завдання за нього не позначають.
5. Поточний етап: рядок стану в кінці відповіді `plan`, `stage`, `note`; операція `state`; після стиснення контексту чи довгої роботи — `state` перед наступною позначкою; про вік плану мод не нагадує, а після кінця субагента чи коміту нагадує позначити межу ([02_05](#SP_SESS_02_05)).
6. Повернення й перезапуск: невдала перевірка — `return`; змінилося завдання — `plan` з причиною; нове завдання — `new: true` (за завершеного плану мод просить новий план у рядку доручення до запиту людини).
7. Нотатки й пункти: нотатка — рішення, результат чи перешкода, одне-два речення до `NOTE_MAX` символів; пункт — робота етапу, що виконується.
8. Кінець: жодного етапу `planned` чи `running`.
9. Субагентові: власний план — для роботи з кількох кроків, з тими самими правилами меж.

**Де названо:** рядок «How to keep it» опису інструмента ([02_01](./session_view.core.sp.md#SP_SESS_02_01)), рядок доручення ведучому й нагадування «немає плану» ([02_05](#SP_SESS_02_05)). Три тексти, що просять відкрити навичку (рядок «How to keep it», рядок доручення без плану й нагадування «немає жодного плану»), кажуть, що ведучий винен проханню: вести план за навичкою або, прочитавши її, сказати людині у відповіді причину й умову ([C_SESS_DEC_40](./session_view.core.concept.md#C_SESS_DEC_40)); мод цього не перевіряє. Тексти, що називають навичку як довідку (`The skill <skill> says how`), цього речення не мають. Рядок доручення й нагадування субагентові навички не називають: план субагента короткий, а навичка коштувала б кожному субагентові до 9000 символів контексту ([DEC_54](./session_view.core_decisions.sp.md#SP_SESS_DEC_54)).

## 04. State Transitions

### 04_06. Етап плану субагента  {#SP_SESS_04_06}

Інваріант: у плані субагента щонайбільше один етап `running`. Переходи — таблиця [04_01](./session_view.core.sp.md#SP_SESS_04_01) (одна для обох планів, [DEC_49](./session_view.core_decisions.sp.md#SP_SESS_DEC_49)) без записів спроб і метрик етапу: спроба `n+1` — `attempt ← attempt + 1`, `startedAt ← now`, `endedAt` як у спроби (`now` для кінцевої, `null` для `running`), `reason` лишається з перезапуску; кінець `running` — `endedAt ← now`; `return` — `attempt++`, `reason`, `startedAt ← now`, `endedAt ← null`; `restart` — `status planned`, `reason ← reason`, а з `running` ще `endedAt ← now`; `reset` — `attempt ← 0`, `startedAt`, `endedAt`, `reason` ← `null`. Нотатки з `reason` — нотатки агента (`note_a`, [02_29](#SP_SESS_02_29)).

Кінцевий стан вузла субагента закриває план: етап `running` → `done`, `failed` чи `skipped` за станом вузла `done`, `failed` чи `stopped`; кожен `planned` → `skipped` з причиною `notMarked`; кожен змінений етап дістає `auto` — свій статус до закриття (`close_a`, [02_29](#SP_SESS_02_29), [DEC_45](./session_view.core_decisions.sp.md#SP_SESS_DEC_45)). Повторний запуск вузла ([04_02](./session_view.measure.sp.md#SP_SESS_04_02)) повертає етапам з `auto` статус до закриття (`open_a`, [DEC_48](./session_view.core_decisions.sp.md#SP_SESS_DEC_48)). Інваріант тримається: кінець дії `done` чи `fail` етапу `planned` нового `running` не дає, `close_a` не лишає `running`, а `open_a` відкриває `running` лише тоді, коли іншого немає.

## Changelog

| Date | Change |
|------|--------|
| 2027-01-02 | structural-event: виділено з [session_view.core.sp.md](./session_view.core.sp.md) дослівно; ID і якорі без змін, змінилися лише шляхи посилань; історія до поділу — у Changelog того файлу |
