# Представлення сесії — Implementation Plan: фаза 14 — Карта проєкту: три подання, навичка, підказка

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-02
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 14 — Карта проєкту: три подання, навичка, підказка [DONE]  {#PL_SESS_P14}

**Depends on:** [Phase 3](./session_view.p03.plan.md#PL_SESS_P3) (карта й фокус), [Phase 6](./session_view.p06.plan.md#PL_SESS_P6) (малювання секцій), [Phase 8](./session_view.p08.plan.md#PL_SESS_P8) (сторінка й події), [Phase 12](./session_view.p12.plan.md#PL_SESS_P12) (типовий макет)
**Implements:**
- [C_SESS_DEC_21](./session_view.page.concept.md#C_SESS_DEC_21), [C_SESS_DEC_22](./session_view.page.concept.md#C_SESS_DEC_22).
- [SP_SESS_02_24](./session_view.map.sp.md#SP_SESS_02_24): заголовок блоку «Карта проєкту», подання `tree`, `tiles`, `graph`, структура за `partOf`, згортання ([DEC_25](./session_view.page_decisions.sp.md#SP_SESS_DEC_25), [DEC_26](./session_view.page_decisions.sp.md#SP_SESS_DEC_26)).
- [SP_SESS_02_25](./session_view.map.sp.md#SP_SESS_02_25): навичка `visual:project-map`, підказка ведучому, рядок відповіді `map` про прив'язки ([DEC_27](./session_view.page_decisions.sp.md#SP_SESS_DEC_27)).
- [01_14](./session_view.layout.sp.md#SP_SESS_01_14): аргумент `view` компонента `ObjectMap`; [02_12](./session_view.page.sp.md#SP_SESS_02_12): бюджет карти лише для закріпленого `graph`.
- [01_06](./session_view.core.sp.md#SP_SESS_01_06): `view.mapView`, `keeper.mapHintAt`; [02_18](./session_view.interaction.sp.md#SP_SESS_02_18): подія `sess.mapview`; [01_05](./session_view.sp.md#SP_SESS_01_05): константи карти.

**Verify:**
- [SP_SESS_05_05](./session_view.page_checks.sp.md#SP_SESS_05_05): рядки 02_24 («структура карти», «дерево», «згортання дерева», «плитки», «подання й перемикач», «без карти») і 02_25 («підказка про карту», «відповідь `map` про прив'язки») — unit; «навичка» — `tests/skill-check.sh`.
- Переглядач `.dev_flow/cache/live-test/sess-p12/preview.sh` зі зразковим станом на карті цього репозиторію (32 об'єкти): три подання у світлій і темній темі на 1300 і 450 px; права колонка з деревом не вища за план зі зразковими п'ятьма етапами.
- Жива сесія цього репозиторію: сторінка показує «Карта проєкту» з `.session-view/map.json`; перемикач міняє подання без ходу агента.
- Тести, `tsc`, `claude plugin validate mods/visual`, `page/smoke.py`, `tests/skill-check.sh` — зелені на кінцевому дереві.

Мета фази: карта на сторінці відповідає структурі проєкту й лишається короткою на великих картах; людина вибирає подання; проєкт без карти дістає її від ведучого.

What to do:
1. **Карта репозиторію** — `.session-view/map.json`: об'єкти модів, їхніх модулів, наборів документів і стану dev-flow; ієрархія `partOf`.
2. **Стан і подія** — `hooks/session/types.ts`, `state.ts`: необов'язкові `view.mapView` і `keeper.mapHintAt`; `events.ts`: `sess.mapview`.
3. **Структура** — `hooks/session/focus.ts`: `mapStructure(index)` (батько за `partOf`, коло, назви, вихідні зв'язки); `viewdata.ts`: структура й вибране подання в `SessionDraw`.
4. **Малювання** — `hooks/draw/session.ts`: заголовок блоку з перемикачем; рядки дерева (чиста функція рядків + малювальник); плитки; граф з заголовком; `hooks/draw/alt.ts`: альтернатива дерева й плиток; `hooks/session/budget.ts`: бюджет лише для `view: graph`.
5. **Словник, підписи, довідка** — `hooks/notation/vocab.ts` (аргумент `view`), `hooks/session/labels.ts` (група `map`, en і uk), `hooks/session/help.ts`, `constants.ts` (`MAP_*`).
6. **Сторінка** — `page/page.xhtml`: дія `mapview` → подія. Підсвітку `sv-lit` рядка й плитки та курсор значків дають наявні правила сторінки для `data-sv-node` і `data-sv`: змін не треба.
7. **Підказка** — `hooks/session/remind.ts`: `mapHintDue`, `mapHintAnswer`, `markMapHinted`; `hooks/register.tsx`: підказка в `context` поряд з нагадуванням; `hooks/session/tool.ts`: рядок відповіді `map` про прив'язки без збігу.
8. **Навичка** — `skills/project-map/SKILL.md`; `tests/skill-check.sh` перевіряє обидві навички; текст інструмента `session_view` називає навичку.
9. **Тести** — `tests/session.draw.test.ts` (структура, дерево, згортання, плитки, перемикач, без карти), `tests/session.map.test.ts` (карта, складена в сесії), `tests/session.snapshot.test.ts` і тест бюджету (закріплений `graph`), тест подій (`sess.mapview`), тест нагадувань (підказка), тест операції `map` (рядок про прив'язки).
10. **Docs sync:** статус фази й плану, беклог, `docs/_index.md`, `CLAUDE.md` (навичка й карта в описі мода visual).

Порядок: 2 → 3 → 4 → 5 → 6; 7 і 8 не залежать від 3–6; 9 іде разом з кожним кроком.

11. **За живим прогоном** (r1–r3, `.dev_flow/cache/live-test/sess-p14/`): текст підказки називає джерело й термін (перший варіант агент проігнорував); `hooks/session/focus.ts` — `refileOutside`: карта, складена чи змінена в сесії, забирає шляхи «поза картою», які тепер мають об'єкт ([02_14](./session_view.map.sp.md#SP_SESS_02_14)); виклик — у `SessionMemory.indexMaps`.

**Виконано 2026-12-02.** Перевірено: тести частини 49 з 49, `tsc`, `claude plugin validate`, `page/smoke.py`, `tests/skill-check.sh` — зелені; переглядач на карті цього репозиторію (32 об'єкти, 9 зачеплених): сторінка 1300 px з деревом — 750 px, плитками — 661 px, графом — 603 px; живий прогін r3 (термінал, sonnet, проєкт без карти): підказка пішла з першим `Read`, агент склав карту з 6 об'єктів за навичкою й перевірив її операцією `map`; сторінка показала «6 objects · 2 touched» з файлами, зачепленими до карти; перемикач міняє подання за ~0,4 с без ходу агента; презентація — без перемикача; картка об'єкта відкривається з рядка дерева.

Risks:
- **Стан попередніх версій.** `view.json` без `mapView` і `mapHintAt` має читатися (поля необов'язкові), інакше стан живої сесії піде в `.bad`.
- **Сторінка, відкрита до оновлення мода.** Стара сторінка не знає дії `mapview`: значки нічого не роблять до перезапуску сторінки.
- **Підказка в чужих проєктах.** Ведучий створює файл у проєкті без питання людині — рішення розробника ([C_SESS_DEC_22](./session_view.page.concept.md#C_SESS_DEC_22)); відмова — порожня карта.
- **Макети проєктів з `ObjectMap`** дістають дерево замість графа й втрачають попередження бюджету; граф повертає `ObjectMap(null, null, "graph")`.
- **Відкат** — `git revert` коміту фази; поля стану лишаються у файлах і не заважають старому коду (перевірка полів пропускає зайві).

## Changelog

| Date | Change |
|------|--------|
| 2026-12-02 | Фазу виконано: крок 11 за живим прогоном (текст підказки, `refileOutside`), результати перевірки |
| 2026-12-02 | Створено: фаза 14 плану PL_SESS — карта проєкту: три подання з перемикачем, навичка, підказка ([C_SESS_DEC_21](./session_view.page.concept.md#C_SESS_DEC_21), [DEC_22](./session_view.page.concept.md#C_SESS_DEC_22), [SP_SESS_DEC_25](./session_view.page_decisions.sp.md#SP_SESS_DEC_25)–[DEC_27](./session_view.page_decisions.sp.md#SP_SESS_DEC_27)) |
