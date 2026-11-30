# LoopForge → ClaudeMods: що запозичити

> **Документ:** advisory — вхід для автора специфікації, а не дозвіл на зміну; без traceable ID, без воріт, не backlog
> **Джерело:** [../../ext_repos/loopforge/](../../ext_repos/loopforge/) — `https://github.com/Tencent/LoopForge`, коміт `611e752` (2026-11-29), платформа 0.4.3
> **Аналіз джерела:** [loopforge.concept.md](./loopforge.concept.md) (§ посилаються на його розділ «Концепти»)
> **Дата:** 2026-11-29
> **Ціль:** ClaudeMods (`/home/yavfast/Projects/ClaudeMods`) — представлення сесії [C_SESS](../session_view.concept.md) (draft; частина мода `visual`; специфікації SP_SESS ще немає), що спирається на сторінку з локального сервера мода [C_VIS](../visual.concept.md)
> **Цитовані документи цілі:** [C_SESS](../session_view.concept.md) (2.1, 3.1–3.9, DEC_02, DEC_05, DEC_08), спайк [session_view](../session_view.spike.md) (Entry 1–2), навичка [progress-view-evidence](../../.dev_flow/skills/session-view/progress-view-evidence.md), [файл задачі session-view](../../.dev_flow/tasks/task_20261125_093011_session-view.md) (Review Rounds, Activity), [visual.plan.md](../visual.plan.md#PL_VIS_BACKLOG) (беклог), [visual.places.sp.md](../visual.places.sp.md#SP_VIS_01_12) (§01_12, §02_15), [реєстр todos](../../.dev_flow/todos/_index.md) (TD_20261125_140833), [token-economizer.md](./token-economizer.md), [CLAUDE.md](../../CLAUDE.md)

## Contents

- [Мета](#мета)
- [Що ціль уже має](#що-ціль-уже-має)
- [Найрелевантніше](#найрелевантніше)
- [Середня релевантність](#середня-релевантність)
- [Менш релевантне / не брати](#менш-релевантне--не-брати)
- [Похідні ідеї](#похідні-ідеї)
- [Рекомендований порядок](#рекомендований-порядок)
- [Джерела](#джерела)
- [Changelog](#changelog)

## Мета

LoopForge — серверна платформа командної доставки, що оркеструє зовнішні CLI-агенти (Claude Code серед них) ролями, пісочницями, гейтами й обліком; сторінки прогресу там — вигляд запусків LOOP (знімки SSE, журнали, телеметрія, Needs review). Масштаб інший, ніж у C_SESS (мод однієї сесії на одній машині), тому платформне — пісочниці, ролі, RSI, IM, облікові дані — до цілі не переходить. Переходить модель стану роботи: що таке статус етапу, повернення, спроба, прийняття людиною, як людські дії захищені від застарілого стану, як рахувати токени різних агентів. Документ відбирає ці ідеї для специфікації SP_SESS.

## Що ціль уже має

Попереднього документа про запозичення з LoopForge немає — звіряти нічого (перший прогін). Те, що в джерелі є, а ціль уже має або вирішила інакше:

| Концепт джерела | Що вже є в цілі |
|-----------------|-----------------|
| §2.6 рамку «хто говорить» будує шлюз, модель не підробить | [C_SESS 3.6](../session_view.interaction.concept.md#C_SESS_03_06): рамку зовнішнього запиту з джерелом (сторінка, рівень, секція) будує мод, текст запиту — дані в лапках; правило походження [C_FOLD_03_05](../context_folds.concept.md#C_FOLD_03_05) |
| §2.9 знімок SSE і heartbeat | Сервер сторінки C_VIS: подія `snapshot` зі змістом `page/state.json` і `: ping` кожні PAGE_PING_MS ([SP_VIS §01_12, §02_15](../visual.places.sp.md#SP_VIS_01_12)) |
| §2.4 повідомлення під час відповіді стають у чергу | [C_SESS 3.6](../session_view.interaction.concept.md#C_SESS_03_06) «Черга»: запит під час ходу стає наступним ходом |
| §2.12 usage ходу від хоста; невідоме ≠ 0 | [C_SESS 3.2](../session_view.core.concept.md#C_SESS_03_02): токени з кінця кожного ходу за агентом; [3.8](../session_view.core.concept.md#C_SESS_03_08): час, коли мод не працював, — проміжок без виміру |
| §2.15 питання вузла до людини через платформу | [C_SESS 3.1](../session_view.core.concept.md#C_SESS_03_01) операція «Пропозиція», [3.7](../session_view.interaction.concept.md#C_SESS_03_07) діалоги вибору на сторінці |
| §2.11 субагентам заборонено керівні інструменти на рівні шлюзу | [C_SESS 3.1](../session_view.core.concept.md#C_SESS_03_01): «Субагенти представлення не ведуть»; у репозиторії вже є такий запобіжник — context-editor відмовляє субагентам у своїх `context_*` ([CLAUDE.md](../../CLAUDE.md)); той самий підходить інструменту представлення |
| §2.3 стрічка Needs review | Частково: блок пропозицій типового макета й рядок «Активність» («хто чекає на людину», [3.2](../session_view.core.concept.md#C_SESS_03_02)) |

**Спостереження цього прогону.** Найближча до C_SESS частина джерела — не сторінки (код фронтенду не читався, заголовок [аналізу](./loopforge.concept.md)), а модель стану вузла й людських дій у `docs/api/orchestration.md`. Окремо: legacy-набір `local/` реалізує багатоагентний процес промптами без сервера (стан у `workflow-state.json`, ролі, гейти) — близько до самого dev-flow, а не до C_SESS; до цього прогону не входить.

## Найрелевантніше

Записи проблем — процес самого репозиторію (Review Rounds у файлах задач) і спайк session_view. Одна позиція.

**H1. Повернення етапу як законний перехід: «виконано → знову виконується» з причиною й номером спроби.**
- Де в джерелі: §2.1 (`maxAttempts`, `maxReworks`, ребра «відкат на крок»), §2.3 (`reject` → `targetId`, лічильники `attempt` і `reworkCount`); [README.md](../../ext_repos/loopforge/README.md) («How LOOPs work»), [docs/api/orchestration.md](../../ext_repos/loopforge/docs/api/orchestration.md) («LOOP», «Людські дії»).
- До чого в цілі: [C_SESS 2.1](../session_view.core.concept.md#C_SESS_02_01) «Етап плану» (заплановано → виконується → виконано, пропущено або невдало), [3.1](../session_view.core.concept.md#C_SESS_03_01) операція «Етап» і правило «Помилка повертається: … порушений порядок статусів — відмова», [3.9](../session_view.core.concept.md#C_SESS_03_09) «План змінився посеред роботи».
- Запис проблеми: процес цілі повертає етапи регулярно — [файл задачі session-view](../../.dev_flow/tasks/task_20261125_093011_session-view.md), Review Rounds: раунд 1 FAIL (14 `should`) → виправлення → раунд 2 PASS; маршрут dev-flow «issues → fix → Test → Review → Verify». Ведучий такої задачі мав би знову відкрити «Рецензію» чи «Код», а C_SESS у нинішньому вигляді відмовить («порушений порядок статусів») або змусить замінити план, і виконані етапи лишаться з позначкою «план змінено».
- Що взяти: перехід «виконано → виконується» (повернення) з короткою причиною; етап несе номер спроби, а час і метрики етапу — за спробами ([DEC_08](../session_view.core.concept.md#C_SESS_DEC_08)); на смузі етапів — позначка «спроба 2»; повернення — лише до вже пройденого етапу (як `reject → targetId`). Граф LOOP з паралельними гілками й умовами ребер не брати: план C_SESS лінійний ([DEC_05](../session_view.core.concept.md#C_SESS_DEC_05)).
- Ефект (верхня межа, яку підтримує запис): правдива історія етапів задачі з рецензією, що не пройшла з першого разу, замість відмови інструмента чи заміни плану.
- Ціна: мала — один дозволений перехід, лічильник, поле причини.
- Ризики для контрактів: правило порядку статусів у [3.1](../session_view.core.concept.md#C_SESS_03_01) — це зміна концепту (рядок у 2.1 і 3.1), а не лише специфікації; відсоток загального прогресу при поверненні зменшується — режим презентації має пояснити чому.

## Середня релевантність

Відсортовано за ефектом відносно ціни.

**M1. «Виконано» агентом ≠ «прийнято людиною»** — **take** (у SP_SESS, розділ статусів етапу й рівня «вибір»).
- Де в джерелі: §2.2, §2.3 (Needs review); [docs/bot-sop-controls.md](../../ext_repos/loopforge/docs/bot-sop-controls.md), [internal/engine/gate_submit.go](../../ext_repos/loopforge/internal/engine/gate_submit.go).
- До чого в цілі: [C_SESS 2.1](../session_view.core.concept.md#C_SESS_02_01) статуси етапу, [3.5](../session_view.interaction.concept.md#C_SESS_03_05) рівень «вибір», принцип 2 (на сторінці видно, що від кого), режим презентації ([3.3](../session_view.page.concept.md#C_SESS_03_03)).
- Записи проблеми: [спайк session_view, Entry 1](../session_view.spike.md) — «Самозвіти агента ненадійні посеред задачі» (arXiv 2609.08589: не керувати ходом задачі лише за самозвітом моделі); навичка [progress-view-evidence](../../.dev_flow/skills/session-view/progress-view-evidence.md) — метрики без самооцінки агента; на цих записах стоїть Rationale [C_SESS_DEC_02](../session_view.core.concept.md#C_SESS_DEC_02).
- Що взяти: статус етапу від ведучого — заява агента («агент: виконано»); окрема позначка «прийнято» — лише від людини (дія сторінки на рівні «вибір» і вище або команда мода в чаті), ніколи від оповідача чи мода; режим презентації показує «виконано» й «прийнято» по-різному. «Перевірено» — окремий факт із власним джерелом, не зі слів агента (у проєкті з dev-flow — D1).
- Чому середня: потрібне рішення, чи доходить «прийнято» до агента зовнішнім запитом ([3.6](../session_view.interaction.concept.md#C_SESS_03_06)) і хто бачить дію ([DEC_06](../session_view.interaction.concept.md#C_SESS_DEC_06)).
- Ціна: мала — поле стану й одна дія сторінки.

**M2. Людська дія несе стан, на якому її ухвалено (`expected {status, attempt, reworkCount}`); застаріла — відмова; людський контекст — з позначкою й межею довжини** — **take** (у SP_SESS, разом із M1 [plannotator.md](./plannotator.md)).
- Де в джерелі: §2.3, §2.4 (другий steer того самого generation відхиляється — дві вкладки); [docs/api/orchestration.md](../../ext_repos/loopforge/docs/api/orchestration.md), [internal/engine/human_context.go](../../ext_repos/loopforge/internal/engine/human_context.go).
- До чого в цілі: [C_SESS 3.6](../session_view.interaction.concept.md#C_SESS_03_06) «Перевірка форми», [3.7](../session_view.interaction.concept.md#C_SESS_03_07), [3.9](../session_view.core.concept.md#C_SESS_03_09) («Кілька підключень одночасно»).
- Запис проблеми (непрямий): [файл задачі session-view](../../.dev_flow/tasks/task_20261125_093011_session-view.md), Activity 2026-11-25 11:10 — відповідь не з чату після гарячого перезавантаження мода виявилась не тією, яку дала людина (докладно — plannotator M1).
- Що взяти: подія сторінки несе ревізію того, на що відповідає (пропозиція, етап, номер спроби з H1); мод відмовляє, якщо стан змінився, і пояснює це на сторінці; вільний текст рівня «повне керування» має межу довжини (у джерела — 8000 байт) і йде агентові з позначкою «людський контекст зі сторінки». Дві позиції з двох джерел — одна подія в SP_SESS.
- Ціна: мала.

**M3. Облік токенів: підсумки субагентів не додаються вдруге; кумулятивні лічильники хоста; невідоме ≠ 0** — **defer**. Тригер: перший випадок, коли сума токенів етапу більша за суму ходів агентів етапу. Дешево перевірити ще при написанні SP_SESS: чи входить usage субагентів у `usage` з `turn.complete` головного агента.
- Де в джерелі: §2.12; [docs/token-pricing.md](../../ext_repos/loopforge/docs/token-pricing.md) (визнає, що раніше збережені зведення могли бути подвоєні).
- До чого в цілі: [C_SESS_DEC_08](../session_view.core.concept.md#C_SESS_DEC_08) — токени субагента йдуть і в його вузол, і в етап, де його запущено; [3.2](../session_view.core.concept.md#C_SESS_03_02) «Токени».
- Записів проблеми в цілі немає (код не написано); у джерелі — визнане подвоєння в історичних зведеннях.

**M4. Знімок без важких полів і окремі послідовності (журнал, телеметрія) з номерами, курсорами й дельтами; id події = ревізія** — **defer**. Тригер: перший випадок, коли знімок сторінки C_SESS помітно гальмує оновлення або росте з довжиною задачі.
- Де в джерелі: §2.9; [internal/httpapi/stream.go](../../ext_repos/loopforge/internal/httpapi/stream.go), [docs/api/orchestration.md](../../ext_repos/loopforge/docs/api/orchestration.md) («SSE», «Логи, телеметрія»); те саме в plannotator — один `seq` сховища Inbox і наздоганяння за курсором ([plannotator.concept.md](./plannotator.concept.md) §3).
- До чого в цілі: [SP_VIS §01_12](../visual.places.sp.md#SP_VIS_01_12) — сервер віддає весь `page/state.json` подією `snapshot` після кожної зміни; стан C_SESS додається з часом (нотатки, позначки фокусу, метрики в часі, шкала часу — [3.3](../session_view.page.concept.md#C_SESS_03_03), [3.4](../session_view.page.concept.md#C_SESS_03_04)).
- Запис: беклог PL_VIS «Рецензія фази 9» F10 — знімок понад 4 МіБ (`$.fs.write`) не писався; взято у фазу 10 й розв'язано інакше (запис великого вмісту). Про ріст стану C_SESS записів ще немає.

**M5. Погодження з рівнями довіри: «затверджує лише поточний мовець», одноразова дія, автоматична відмова через час, «запобіжник, а не межа безпеки»** — **defer**. Тригер — [TD_20261125_140833_session-view-security](../../.dev_flow/todos/_index.md) (робочий прототип → аудит безпеки).
- Де в джерелі: §2.5, §2.6; [docs/conversation-native-cli.md](../../ext_repos/loopforge/docs/conversation-native-cli.md).
- До чого в цілі: [C_SESS_DEC_03](../session_view.interaction.concept.md#C_SESS_DEC_03) (вимога розробника: привілеї з прив'язкою до хоста клієнта й код підтвердження в головній сесії — відкладено до аудиту).
- Запис: TD_20261125_140833 (todo).

## Менш релевантне / не брати

- **§2.4 Steer, переривання, пауза LOOP із чату** — межі C_SESS: «зупинка ходу зі сторінки» не входить.
- **§2.7 RSI, §2.8 оцінка запуску** — C_SESS не оцінює й не змінює роботу агентів (принцип 6).
- **§2.10 робочі простори й пісочниці, §2.11 ролі як субагенти** — поза межами; запобіжник для субагентів уже є в репозиторії (таблиця вище).
- **§2.13 зовнішні процеси звітують про використання** — межі C_SESS: метрики інших сесій і проєктів не входять.
- **§2.14 IM-канали** — [C_SESS_DEC_04](../session_view.interaction.concept.md#C_SESS_DEC_04): лише ця машина.
- **§2.1 граф LOOP з паралельними гілками й умовами** — план C_SESS лінійний ([DEC_05](../session_view.core.concept.md#C_SESS_DEC_05)); з графа взято лише повернення (H1).
- **§2.16 `skills/` і legacy `local/`** — про dev-flow, а не про C_SESS.

## Похідні ідеї

**D1. «Перевірено» з артефактів процесу проєкту, а не зі слів агента.** *Inspired by:* §2.2 (перевірка — окремий факт із власним джерелом, `agentflow-gate-mcp`) і процес цілі ([C_SESS 4.1](../session_view.core.concept.md#C_SESS_04_01), «Процес проєкту» — dev-flow). У проєкті з dev-flow мод може читати файл активної задачі (`.dev_flow/tasks/*.md`: Progress, Review Rounds з вердиктом) і ставити етапу позначку «перевірено: рецензія PASS» як вимір, поряд із заявою ведучого й прийняттям людини (M1). Ризик — прив'язка до формату dev-flow, тоді як C_SESS — для будь-якого проєкту: необов'язкове джерело даних «процес проєкту», яке макет проєкту підключає сам ([3.3](../session_view.page.concept.md#C_SESS_03_03)).

**D2. Позначка «агент ходить по колу» — вимір мода.** *Inspired by:* §2.7 (monitor RSI: повтори кроків, зациклений виклик інструмента). Мод уже бачить вхід викликів усіх агентів ([3.2](../session_view.core.concept.md#C_SESS_03_02)); повтор того самого виклику з тим самим входом кілька разів поспіль — позначка в рядку «Активність» робочого режиму. Споріднене — «запобіжник петель» у [token-economizer.md](./token-economizer.md) (medium, defer): там — зупинка, тут — лише показ. Тригер — перший помічений випадок.

## Рекомендований порядок

1. **H1** — найдешевший виграш; правка концепту C_SESS (2.1, 3.1) до SP_SESS або першим рішенням SP_SESS.
2. **M1, M2** — у SP_SESS (статуси етапу, події сторінки); M2 разом із plannotator M1 — одна подія.
3. **M3** — коротка перевірка семантики `usage` під час SP_SESS (живий замір), далі за тригером.
4. **D1** — коли SP_SESS визначає джерела даних стану.
5. **M4, M5, D2** — за тригерами.

H1 і M2 пов'язані: номер спроби з H1 — частина стану, який несе дія сторінки в M2.

## Джерела

- Джерело: [README.md](../../ext_repos/loopforge/README.md), [docs/api/orchestration.md](../../ext_repos/loopforge/docs/api/orchestration.md), [docs/bot-sop-controls.md](../../ext_repos/loopforge/docs/bot-sop-controls.md), [docs/conversation-native-cli.md](../../ext_repos/loopforge/docs/conversation-native-cli.md), [docs/conversation-workspaces.md](../../ext_repos/loopforge/docs/conversation-workspaces.md), [docs/token-pricing.md](../../ext_repos/loopforge/docs/token-pricing.md), [docs/rsi-workbench.md](../../ext_repos/loopforge/docs/rsi-workbench.md), [internal/httpapi/stream.go](../../ext_repos/loopforge/internal/httpapi/stream.go)
- Аналіз: [loopforge.concept.md](./loopforge.concept.md)
- Ціль: [session_view.concept.md](../session_view.concept.md), [session_view.spike.md](../session_view.spike.md), [progress-view-evidence.md](../../.dev_flow/skills/session-view/progress-view-evidence.md), [task_20261125_093011_session-view.md](../../.dev_flow/tasks/task_20261125_093011_session-view.md), [visual.plan.md](../visual.plan.md#PL_VIS_BACKLOG), [visual.places.sp.md](../visual.places.sp.md), [todos/_index.md](../../.dev_flow/todos/_index.md), [token-economizer.md](./token-economizer.md)

## Changelog

| Дата | Коміт джерела | Зміна |
|------|---------------|-------|
| 2026-11-29 | `611e752` | Перший прогін (CREATE) відносно C_SESS: high — 1 (H1 повернення етапу); medium — 5 (M1, M2 take; M3–M5 defer); похідні D1–D2; M2 збігається з plannotator M1, M4 — з потоком Inbox plannotator |
