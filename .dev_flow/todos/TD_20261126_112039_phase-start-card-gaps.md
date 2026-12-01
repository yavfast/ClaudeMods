# Рекомендації супровідникові dev-flow: картка `phase-start` v2 і засів

> **Для кого:** супровідник навички dev-flow (`~/.claude/skills/dev-flow`, коміт `98dac88`). **Від:** проєкт ClaudeMods, засів інструмента `phase-start` 2026-11-26 (Seed `first`, задача `task_20261124_163414_visual-concept`). **Запис у реєстрі:** `TD_20261126_112039_phase-start-card-gaps` у [реєстрі todos](_index.md).

## Коротко

1. **Картка `tools/cards/phase-start.yaml` v2 не закріплює 12 поведінок.** Реалізація ClaudeMods обрала для кожної один варіант. Інша реалізація з тієї самої картки може обрати інакше, і вивід розійдеться. Чотири з дванадцяти — це суперечність або двозначність самого тексту картки (розділ 1). Решта — поведінки, яких текст не називає (розділ 2).
2. **Засів губить прогалини.** Seed, крок 4, робить кожну прогалину todo `improvement`. Проте делегат пише лише шляхи кроків 6–7, а абзац «After the report» не доручає ініціаторові записати цей todo. У ClaudeMods прогалини три години жили лише рядком Activity: засів о 08:27, запис о 11:23 (розділ 3.1).
3. **Бриф делегата не називає оболонку.** Тут це zsh, і делегат засіву та рецензент на ній помилилися (розділ 3.2).

Номери рядків нижче — `tools/cards/phase-start.yaml` і `references/project-tools.md` на коміті `98dac88`. Довідкова реалізація з одним узгодженим набором рішень — `/home/yavfast/Projects/ClaudeMods/.dev_flow/tools/phase-start.py` (sha256 `81bba4de9ad7a985d0c96868cfad142b1767f85d5a676dc3acd0b65e45b7ccd8`, зразки 14/14).

## 1. Суперечності й двозначності тексту (пріоритет 1)

### 1.1 Збій `ls-remote --get-url`

- **Зараз.** За загальним правилом (р. 88–90), git-команда, потрібна факту, з ненульовим виходом дає `? git <subcommand> failed: …` замість усього факту. За р. 120–122, URL для рішення «локальний репозиторій» береться з `ls-remote --get-url`. Що робити, коли ця команда збоїть, не сказано. Буквальне читання дає `upstream: ? git ls-remote failed: …` без останнього отриманого стану.
- **Реалізація ClaudeMods.** Вибірки немає, вона вважається невдалою з причиною `ls-remote --get-url failed: <line>`, далі йде останній отриманий стан.
- **Пропозиція** (лишити вибір реалізації, бо він дає більше фактів):
  > When `ls-remote --get-url` fails, no fetch runs and the fetch counts as failed with the reason `ls-remote --get-url failed: <its first non-empty stderr line, else exit <code>>`.

### 1.2 Межа розділу профілю

- **Зараз.** Р. 193 (profile): «a `#` heading ends it». Р. 181–182 (styles): «ending at the next level-1 or level-2 heading». Неясно, чи `###` усередині `## <category>` закінчує розділ.
- **Реалізація ClaudeMods.** Як у styles: розділ закінчує лише заголовок рівня 1 або 2.
- **Пропозиція:**
  > per `## <category>` section (ending at the next level-1 or level-2 heading; lines before the first section are not entries)
- **Зразок** — дешевий: профіль з `### ` усередині розділу категорії.

### 1.3 Зупинка вибірки після 30 с

- **Зараз.** Р. 127–128: «its process group is stopped (SIGTERM, SIGKILL 5 seconds later)». Р. 36 сама картка визнає, що цю зупинку зразок не закріплює. Буквально: SIGKILL завжди через 5 с.
- **Реалізація ClaudeMods.** SIGTERM групі процесів. SIGKILL групі — щойно вибірка завершилась або минуло 5 с, що настане раніше. Так прибираються залишки групи, як-от `ssh` чи помічник облікових даних, без зайвого очікування.
- **Пропозиція:**
  > past that its process group gets SIGTERM, then SIGKILL as soon as the fetch has exited or 5 seconds have passed, whichever comes first
- **Зразок.** Щоб закріпити зупинку, картці потрібен вхід лише для зразків із коротшим лімітом (як `upstream`) і повільна локальна сторона вибірки. Без цього достатньо тексту.

### 1.4 `--phase=` з порожнім значенням

- **Зараз.** За р. 56, помилка використання — це, серед іншого, «value-less» опція або відсутній `--phase` (вихід 3). За р. 55, невідома фаза — cannot-decide `unknown phase <phase>` (вихід 2). За р. 72, порожнім можна дати лише необов'язковий вхід: «An optional input given empty counts as omitted». Як читати порожній `--phase=`, не сказано.
- **Реалізація ClaudeMods.** Вихід 2, `cannot-decide: unknown phase ` (з порожнім ім'ям).
- **Пропозиція** (рекомендую помилку використання — обов'язковий вхід, даний порожнім, не має значення так само, як необов'язковий):
  > `--phase=` with an empty value is a usage error, as a missing --phase is.
- **Зразок** — дешевий: `--phase=` → вихід 3. Після v3 реалізацію ClaudeMods тут перезасіють.

## 2. Незакріплені поведінки (пріоритет 2)

| # | Факт | Картка зараз | Реалізація ClaudeMods | Пропозиція (текст картки) |
|---|------|--------------|-----------------------|---------------------------|
| 2.1 | `task`: порожнє значення заголовка чи рядка (`> **Status:**` без тексту) | р. 101–102: «`—` when the line or row is missing»; порожнє значення дає порожнє поле | `—` | «`—` when the line or row is missing or its value is empty» |
| 2.2 | `upstream`: `git --version` без `<major>.<minor>` | р. 110–111: визначено лише «older than 2.29» | вибірка виконується | «an output with no `<major>.<minor>` → the fetch runs» |
| 2.3 | `upstream`: після невдалої вибірки збоїть ще й наступна git-команда | р. 89–90 і 139–140 окремо, разом — ні | `? fetch failed: <reason> — last fetched state: ? git <sub> failed: …` | «the prefix stays; the rest of the value is the failed command's `? git …` value» |
| 2.4 | `upstream`: «oldest outgoing commit» | р. 137–138: дата коміту з `log --format=%ct @{u}..HEAD`, без правила вибору | найменший `%ct` | «the smallest committer date among them» (після rebase порядок `log` і порядок дат розходяться) |
| 2.5 | `rules`: порядок важливості | р. 150: «must, should, prefer, any other severity after prefer» | точне порівняння з урахуванням регістру (`Must` іде після `prefer`) | «severities compare exactly, case-sensitive» — або нечутливо до регістру, але назвати |
| 2.6 | `start`: стан навички | р. 206: `(<state or no stamp>)`; у `skills` (р. 164–167) чотири наслідки | `missing` — файлу немає; `no stamp` — штампа немає; `—` — є `written_against`, немає `state` | «(<freshness.state>; `no stamp` or `missing` as in skills; `—` when the stamp has no state)» |
| 2.7 | `budget`: «value cell» рядка `activation_budget` | р. 177–178 не каже, яка колонка | колонка із заголовком `Value` (`references/docs-scaling.md:32`: `\| Constant \| Value \| Metric \|`), без такого заголовка — колонка 2 | «the cell under the `Value` header (column 2 when no header names it)» |
| 2.8 | `task`: `next`, коли останній незавершений блок не має рядка `**Next:**` | р. 102–105: «none → `—`»; можна прочитати як повернення до раннішого блоку | `—`, ранніші блоки не читаються | «that block having no Next line → `—`; no earlier block is read» (низький пріоритет — текст це вже має на увазі) |

## 3. Процес

### 3.1 Прогалини засіву не стають todo

- **Зараз.** `references/project-tools.md`, Seed:
  - крок 4 (р. 390): «A behaviour the card does not pin is a gap — an `improvement` todo for the skill maintainer»;
  - крок 6 дозволяє делегатові писати лише свої шляхи;
  - крок 8 повертає `gaps` у звіті;
  - «After the report» (р. 406) доручає ініціаторові лише звіт фази, повідомлення коміту, рядок Relevant Context і рядок Activity. Todo серед цього немає.
- **Наслідок.** У ClaudeMods 12 прогалин три години (засів о 08:27, запис о 11:23) лежали в одному рядку Activity, поки розробник не попросив цей запис.
- **Пропозиція** — дописати до «After the report»:
  > When the report lists `gaps`, the initiator files them as one `improvement` todo for the skill maintainer (`/dev-flow todo`), named in the phase report and the commit sign-off.

  Варто також назвати шлях такого todo: він лишається в проєкті, до супровідника його несе розробник, а після засіву нової версії картки (SeedCheck → `seed (reseed)`) його закривають як `promoted` або `dropped`.

### 3.2 Оболонка в брифі делегата

- **Зараз.** `references/delegation.md`, «The brief names the role by path» (р. 107), і рольові файли не називають оболонку. Тут вона zsh: змінна без лапок не ділиться на слова, а шаблон без збігу дає помилку.
- **Наслідок.** Делегат засіву отримав п'ять однакових результатів перевірки помилок використання — `"x y --phase"` дійшов до інструмента одним аргументом. Він помітив це і повторив перевірку з `${=a}`. Рецензент наступив на те саме.
- **Пропозиція.** Бриф делегата, що запускає команди оболонки, називає оболонку, коли вона не bash, наприклад: `Shell: zsh — quote globs; split a variable with ${=var}`. Інший варіант: рольові файли implementer, reviewer і tester велять делегатові звірити оболонку з блоком середовища перед першою складеною командою.

### 3.3 Вхід лише для зразків у рядку виклику (додано 2026-11-26 13:44)

- **Що сталося.** Рядок `run` маршрутизатора містить `--upstream={upstream}` поруч із реальними входами. Агент ClaudeMods двічі передав `--upstream=origin/main` у реальному запуску (старти фаз `concept` і `audit`); інструмент спробував вибірку зі шляху `<root>/origin/main` і повідомив `fetch failed`. Опис входу каже «(samples)», але рядок виклику цього не показує.
- **Пропозиція.** Позначити вхід лише для зразків у самому рядку виклику або в `applies_to` чи `not_for` (наприклад, `not_for: ["--upstream in a real run: omit it, the tool fetches the upstream remote"]`). Інший варіант: прибрати його з `run` маршрутизатора й лишити тільки в `invocation` зразків.

## 4. Після змін

- Зміна контракту чи зразків — `version: 3` у картці й у `tools/_index.yaml` в одній зміні (правило каталогу).
- ClaudeMods перезасіє `phase-start` після коміту v3. Тоді цей todo закривається як `promoted` або `dropped`.
- **Відкладено (2026-11-26 13:44, `/dev-flow audit tools`).** Рядок засіву `reseed v2 → v3` настав: картка v3 уже лежить у робочому дереві навички. Але вона не закомічена, а її власний `audit tools` о 13:39 дав `fail` (8 блокувальних знахідок і 2 обмеження для `phase-start`). Номер версії лишиться 3, тож виправлену картку SeedCheck тут не помітить. Розробник обрав «Чекати коміту v3». До коміту SeedCheck на старті фази відповідатиме `reseed`, і засівати тоді не треба. `phase-start` лишається `unverified` v2, `gate-facts` не засіяно.
