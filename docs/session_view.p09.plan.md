# Представлення сесії — Implementation Plan: фаза 9 — Пропозиції, запити зі сторінки й рівень

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 9 — Пропозиції, запити зі сторінки й рівень (`hooks/session/offers.ts`, `requests.ts`, `frame.ts`) [DONE]  {#PL_SESS_P9}

**Depends on:** [Phase 8](./session_view.p08.plan.md#PL_SESS_P8)
**Implements:**
- [SP_SESS_01_17](./session_view.interaction.sp.md#SP_SESS_01_17): `Offer`, `OfferView`.
- [01_18](./session_view.interaction.sp.md#SP_SESS_01_18), [01_19](./session_view.interaction.sp.md#SP_SESS_01_19).
- [02_17](./session_view.interaction.sp.md#SP_SESS_02_17), з підсвіткою об'єкта варіанта на карті.
- [02_16](./session_view.page.sp.md#SP_SESS_02_16): поле запиту картки об'єкта на рівні `full`; команда `/visual level` (SP_VIS 02_17).
- [02_18](./session_view.interaction.sp.md#SP_SESS_02_18): `sess.request`.
- [02_19](./session_view.interaction.sp.md#SP_SESS_02_19): усе, крім гілки `dialog` — фаза 10.
- [02_20](./session_view.interaction.sp.md#SP_SESS_02_20), [02_21](./session_view.interaction.sp.md#SP_SESS_02_21).
- [02_23](./session_view.interaction.sp.md#SP_SESS_02_23): позначка «прийнято», рівень, `/visual level`, зниження рівня.
- [03_05](./session_view.interaction.sp.md#SP_SESS_03_05), [04_04](./session_view.interaction.sp.md#SP_SESS_04_04), [04_05](./session_view.interaction.sp.md#SP_SESS_04_05) (пропозиція).
- [02_06](./session_view.core.sp.md#SP_SESS_02_06): утримані запити на завантаженні, `batch ← null`.
- [DEC_13](./session_view.interaction.sp.md#SP_SESS_DEC_13), [DEC_14](./session_view.interaction.sp.md#SP_SESS_DEC_14), [DEC_15](./session_view.interaction.sp.md#SP_SESS_DEC_15).
- Факти хоста [01_04](./session_view.sp.md#SP_SESS_01_04): проби Q3–Q4.

**Verify:**
- [SP_SESS_05_06](./session_view.interaction.sp.md#SP_SESS_05_06), рядки «02_19»:
  - вибір на рівні `choice`;
  - рівень нижчий;
  - застаріла відповідь;
  - друга відповідь;
  - значення з мода;
  - «прийнято»;
  - «прийнято» скриптом;
  - `BUSY` без наслідків.
- [SP_SESS_05_06](./session_view.interaction.sp.md#SP_SESS_05_06), рядки «02_20»:
  - вибір під час ходу;
  - вибір відхилено до доставки;
  - людина зупинила агента;
  - без ходу після подання;
  - перезавантаження посеред ходу;
  - злиття кількох;
  - зниження рівня;
  - застаріле до подання;
  - втрачений.
- [SP_SESS_05_06](./session_view.interaction.sp.md#SP_SESS_05_06): «02_21 рамка»; «02_23 `/visual level`».
- [SP_SESS_05_01](./session_view.core_checks.sp.md#SP_SESS_05_01): «02_06 дія сторінки посеред операції».
- [SP_SESS_05_02](./session_view.sp.md#SP_SESS_05_02): «Ревізія цілі змінюється лише разом із ціллю»; «До агента не доходить жоден запит, що не пройшов перевірку рівня, форми й ревізії».
- Поза специфікацією: маркер `req:<id>` знаходиться в тексті злитого ходу з кількома рамками й поряд із текстом людини.
- Поза специфікацією: запит про об'єкт із картки дає в рамці рядок `About object: "<name>" (<bind>)`; об'єкт змінився до доставки → відмова `STALE`; варіант з `object` підсвічує об'єкт на карті.

Мета фази: людина вибирає варіант, приймає етап чи пише агентові зі сторінки. Агент отримує це як зовнішній запит, прив'язаний до того, що бачила людина. Рівень сесії вирішує людина.

What to do:
- `hooks/session/offers.ts`: операція `offer` — виставити або закрити:
  - коди `OFFER_FORM`, `UNKNOWN_OFFER`, `UNKNOWN_OBJECT`, `LIMIT`;
  - `unchanged` для тієї самої відкритої пропозиції;
  - попередження на рівні `presentation`.
- `hooks/session/requests.ts`:
  - `accept()` 02_19: форма → рівень → ціль; усі відмови до першої зміни цілі; `fixed` — зі стану мода, а не з події;
  - `enqueue`, `flush`, `release`, `чинна`;
  - звірка на `turn.start` головного агента (гілка в наявному хуку, як у фазі 2): маркер шукається проходом за індексом (PERF-01), `turnsSeen`, пізній маркер після `LOST`;
  - звірка на `turn.complete`: `taken` → `done`, `aborted` не подає;
  - зниження рівня → `LEVEL_LOWERED` для утриманих;
  - таймер `REQUEST_START_MS` лише за `turnSeen`;
  - журнал ≤ `REQUESTS_KEPT`; `RequestView` з підписами мовою сторінки.
- `hooks/session/frame.ts`: текст рамки 02_21 з `fixed`; рядки JSON у лапках.
- `hooks/session/port.ts`: `submit(text)` — `$.prompt.submit` без очікування в хуку; `drop` → `release(HOST_REFUSED)`. Подання й таймер ідуть через `$` хука `session.start`.
- `hooks/places/actions.ts` (`visualCommand`): `/visual level <presentation|choice|full>`, відповідь `visual: session level <level>`, рядок використання; з вимкненою частиною — `visual: session view is off (/config → Session view)`. Рівень і черга — у частині; команда звертається до неї через член порту `PlacesIO.session`.
- `hooks/session/events.ts`: `sess.request` → `accept()`; `sess.level` — разом із наслідками для черги.
- `hooks/session/tool.ts`: рядок операції `offer`.
- `hooks/session/viewdata.ts`: `offers`, `requests` і значення `acceptable` у `StageView` (поле дає фаза 6).
- `page/page.xhtml`:
  - дії `Offers`, `RequestBox` і `accept` смуги надсилають `sess.request` з `cid`;
  - картка об'єкта на рівні `full` має поле запиту ([02_16](./session_view.page.sp.md#SP_SESS_02_16), «Картка об'єкта»; [01_19](./session_view.interaction.sp.md#SP_SESS_01_19), «Запит про об'єкт карти»): `sess.request` з `kind: message` і ціллю `{ kind: object, id, rev }`, де `rev` — з `ObjectView` у `data.map`;
  - варіант пропозиції з `object` підсвічує об'єкт на карті ([02_17](./session_view.interaction.sp.md#SP_SESS_02_17));
  - стан запиту біля форми (слова 04_04); «відповідь у чаті» для `taken` і `done`.
- Тести — `tests/session.requests.test.ts`: рядки Verify з підробленим `submit` і годинником.
- Docs sync фази: `visual.places.sp.md` §02_17 «Команди» — `/visual level` ([SP_SESS_02_16](./session_view.page.sp.md#SP_SESS_02_16), рядок «Команда»).

Sketch:

    ON turn.complete(main, reason):                             -- §02_20
        turnSeen = true; taken → done; batch = null
        IF reason = aborted: RETURN                             -- held requests wait
        flush(held); held = []

    FUNCTION flush(ids):
        ok = [r IN ids WHERE valid(r)] ; others → reject(STALE "changed before delivery")
        IF ok empty: RETURN
        batch = { ids: ok, at: now }
        IF turnSeen AND mainTurn = null: after(REQUEST_START_MS, no turn.start since → release(ok, LOST))
        submit(frames(ok)).then(res → IF res.drop: release(ok, HOST_REFUSED))

Risks:
- Хост зливає запити плагіна в один хід, і розв'язується лише останній проміс ([пункт 127](../.dev_flow/skills/claude-code/plugin-hooks-commands.md#p127)). Тому «агент узяв» стоїть лише на маркері в тексті ходу.
- VS Code може зливати чи впорядковувати запити інакше, ніж термінал: L3–L4 у VS Code — фаза 11.
- Між `turn.complete` і поданням людина може почати хід. Запит тоді доходить після ходу людини — рядок «людина в чаті» в живому прогоні.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Створено: фаза 9 плану PL_SESS |
| 2026-11-30 | Виконано. Відхилення й уточнення (рішення агента): запит сторінки записується до подання, як подія сторінки 02_06; `cid`, `kind` і `script` — форма події (пропуск з рядком налагодження), решта — `BAD_REQUEST`; без порту подання запити утримано; відповідь на діалог до фази 10 — `STALE` «not answerable» чи `ANSWERED_IN_CHAT`; `/visual level` — через `PlacesIO.session` як подія `sess.level`; тест каталогу (`session.draw.test.ts`) тепер бачить `OfferView` і `RequestView`. Живий прогін маркера в ході — Verify фази |
| 2026-11-30 | Рецензія раунду 1 (WARNINGS: 9 `should`, 5 `prefer`), усе виправлено: поле картки без карти; утримані запити після завантаження — за картами сесії; `/visual level` з `immediate` і відповіддю за результатом; підсвітка знімається з перебудовою варіантів; рядок налагодження для подання без хоста й таймера; маркер в одному місці (`frame.ts`); `both` замість копії; тести дії посеред операції (SP_SESS_05_01) і запиту про змінений об'єкт; журнал не витісняє новий запит; `release` не подає поверх нового подання; склад реакцій ходу в `session/requests.ts`; літерали рівнів, видів і станів — у `types.ts` |
| 2026-11-30 | Verify наживо (`.dev_flow/cache/live-test/sess-p9/`, r1–r2): вибір, «прийнято» з черги мода після ходу, запит із картки об'єкта, підсвітка об'єкта варіанта — усе дійшло до агента й завершилось; знахідки — беклог «Об'єкт варіанта поза картою», «Шум `[ERROR]` у журналі хоста від перевірки макета» |
