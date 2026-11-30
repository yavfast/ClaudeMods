# Мод графічного показу — Implementation Plan: фаза 8 — Панель-галерея, дії, форми, команда

> **Code:** PL_VIS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_VIS](./visual.plan.md)

### Phase 8 — Панель-галерея, дії, форми, команда (`hooks/places/`) [DONE]  {#PL_VIS_P8}

**Depends on:** Phase 7
**Implements:** [SP_VIS_01_10](./visual.places.sp.md#SP_VIS_01_10), [SP_VIS_02_13](./visual.places.sp.md#SP_VIS_02_13), [SP_VIS_02_14](./visual.places.sp.md#SP_VIS_02_14) (усі дії, крім `view`, `open-page` і `node`), [SP_VIS_02_16](./visual.places.sp.md#SP_VIS_02_16), [SP_VIS_02_17](./visual.places.sp.md#SP_VIS_02_17) (`/visual` без аргументів і `usage`), [SP_VIS_04_03](./visual.sp.md#SP_VIS_04_03)
**Verify:** [SP_VIS_05_01](./visual.expectations.sp.md#SP_VIS_05_01) — «Запит форми» (точний текст, обрізання на FORM_VALUE_MAX, `(empty)`, `(not chosen)`, продовження рядка); [SP_VIS_05_03](./visual.expectations.sp.md#SP_VIS_05_03) — «Галерея», «Форма з картки», «Choices»; тести `$.ui.mount`: порожня панель, вибір, `Previous`/`Next`, вибір зниклого запису скидається на найновіший; `ask` кладе в поле вводу текст точно за §02_14; повторне натискання під час `pending` — UI_PENDING; збереження пише `.claude/visual/exports/<slug>-<id8>.svg` і `.claude/visual/exports/.gitignore`; рядок `/visual` §05_01 — відповіді на порожні аргументи й невідомий аргумент

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Запит форми | `hooks/places/forms.ts` | FormRequest за шаблоном §01_10; стан `pending`; керування в картці й на панелі (`Input`, `Select`, кнопки варіантів) |
| Дії | `hooks/places/actions.ts` | `view`, `to-pane`, `select`, `previous`, `next`, `save` (slug), `ask`, `input` (запис не частіше 500 мс), `submit`, `choice`; лише для `shown`; довга робота — без очікування в обробнику |
| Панель | `hooks/places/pane.tsx` | Список галереї, `Previous`/`Next`, вибрана візуалізація, рядок сторінки (фаза 9 заповнює), рядок останньої дії |
| Рішення картки | `hooks/places/cards.ts` | Порядок джерел картки (`cardState`), вид під час виклику, записи `interrupted` кінця ходу — з `register.tsx` сюди за портом (беклог «Рішення картки в `register.tsx`», STRUCT-02) |
| Прив'язка | `hooks/register.tsx` | `ui.render` для `Pane` з `requestId: 'visual'`, `$.ui.open` за дією, `command.run` для `visual`, порти до `$.prompt.submit` і `$.prompt.fill` |
| Тести | `tests/forms.test.ts`, `tests/pane.test.tsx`, `tests/actions.test.ts` | Текст запиту, `pending`, дії над фейковими портами (`tests/fakehost.ts` — спільний фейковий хост з `tools.test.ts`), панель і форма картки на `vscode` |

Notes:
- Старт фази (2026-11-27): пункти беклогу з поверненням «старт фази 8» взято у фазу — «Вигляд, обраний під час виклику `show`» (F5, §02_14), «Рішення картки в `register.tsx`» (F7), «Дрібниці Verify фази 7 наживо» (позначка `• ` поточного виду, `1 component` і однина UI_PROBLEMS, відмова за входом у рядку без `output`; §02_01, §02_12, §02_18). Рішення агента записано в специфікації (журнал змін 2026-11-27, фаза 8).
- `open-page`, `node` і рядок сторінки з адресою — фаза 9; до неї `open-page` і `/visual page|stop` лише кажуть, що сторінки ще немає (§02_14, §02_17), а рядок сторінки панелі — `Page: stopped`.
- Відхилення (рецензія фази 8, F6): вибір, `Previous`/`Next` і вибір зниклого запису перевірено тестами дій над фейковим портом (`tests/actions.test.ts`), а не `$.ui.mount`: у тесті з `$.ui.mount` немає файлової системи, тож через монтування перевірено лише порожню панель і форму картки (`tests/pane.test.tsx`).
- Рецензія, раунд 1 (2026-11-27): PASS, без `must`; 11 знахідок `should`/`prefer`, усі відкладні. Правки документів — F3, F5, F7 (§02_13, §02_14) і F6 (рядок вище); решта — пункт беклогу «Рецензія фази 8: відкладені знахідки».
- Результат (2026-11-27): `hooks/places/port.ts` (порт PlacesIO, пам'ять місць), `forms.ts` (FormRequest і запит вибору за §01_10, `cutValue`, ключі керування), `gallery.ts` (показана візуалізація, `Previous`/`Next`, підписи), `actions.ts` (усі дії §02_14 і `/visual`), `pane.tsx` (панель); рішення картки — з `register.tsx` у `places/cards.ts` за портом (`cardState`, `settleShow`, `endTurn`); `register.tsx` — лише прив'язка. Тести `tests/forms.test.ts`, `actions.test.ts`, `pane.test.tsx`, спільний фейковий хост `tests/fakehost.ts`; 114 pass, `tsc` 0, `validate` пройдено. Verify наживо (2.1.332): термінал (субагент, `.dev_flow/cache/live-test/vis-card/out/p8.*`) і VS Code (знімки вікна, кнопки за кольором) — «Галерея», «Форма з картки», «Choices», `Save`, `Ask`, `/visual` з аргументами, позначка `• ` — pass; запит форми й вибору — точно за шаблоном §01_10. Вада Verify: відповідь `/visual` з подвійним `visual: visual:` (хост сам пише назву плагіна, plugin-hooks 120) — тексти без префікса, §02_17; confirm: 114 pass, `tsc` 0, наживо у VS Code — `pane opened`.
- Відхилення Verify: у терміналі `Input` форми не бере фокуса, а `Select` (галерея й форма) мишею не вибирає — сценарій «Форма з картки» зі значеннями пройдено лише у VS Code, у терміналі — подання з порожніми значеннями (`(empty)`, `(not chosen)`); пункт беклогу «Керування форм і галереї в терміналі».

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | structural-event: фазу перенесено дослівно з [visual.plan.md](./visual.plan.md) — поділ плану по фазах; ID не змінено |
