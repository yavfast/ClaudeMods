# Task: Концепт мода графічного показу в чаті й на панелі (C_VIS)

> **Task ID:** `task_20261124_163414_visual-concept`
> **Created:** 2026-11-24 16:34
> **Last updated:** 2026-11-25 14:46
> **Status:** `in-progress`
> **Contributors:** `claude-session-a8d9cb89`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `concept` — мод графічного показу, `docs/visual.concept.md` |
| **Pipeline phase** | `concept` |
| **Role style** | `deliberate` |
| **Stage** | `working` — мод context-editor щодня працює як керований плагін на машині розробника; зовнішніх користувачів немає |
| **Traceable ID** | `C_VIS` |

## Intent

- **Goal (why):** розробник просить (`/dev-flow concept`): «Вивід додаткової інформації у графічному представленні у контексті чату або на додатковій панелі. Додатково проаналізуй концепцію з проєкту https://github.com/thesysdev/openui». Відповіді агента в чаті — лише текст; схеми, SVG, графіки без мода показати не можна (спайк `docs/render_surfaces.spike.md`).
- **Target state:** концепт `docs/visual.concept.md` (C_VIS) проходить ворота Concept → Specification; рішення розробника записано; аналіз openui — `docs/ext_adoption/openui.{concept.md,md}`.
- **Expected result:** вхід для специфікації SP_VIS; без коду мода.

## Subtasks

### Subtask: concept — C_VIS
> Author: `claude-session-a8d9cb89` — Created: 16:34 — Last updated: 2026-11-25 10:08 — Status: `in-progress`

**Phase start:** ▶ concept · chat uk / docs uk · style deliberate · rules — (правил для `docs/**` у фазі concept немає; PROC-01 — для файлів задачі) · skills claude-code/plugin-hooks* (пункти 93–98 — 2.1.330/2.1.331), plugin-authoring 2.1.331 · tools — (інструменти dev-flow не засіяні) · stage working

**Goal:** концепт C_VIS з рішеннями розробника; аналіз openui як вхід.

**Progress:**
- [x] Аналіз openui (`adopt`, субагент): `docs/ext_adoption/openui.{concept.md,md}`, клон `ext_repos/openui/` @ `bb01b38`, рядок «Adoption notes» у `docs/_index.md`; висновки високої релевантності (потоковий контракт, порівняння з JSON) звірено з `spec/language.md` §4 і `benchmarks/README.md`.
- [x] Перевірка повторного використання: концептів малювання немає (C_CTX, C_FOLD, C_HELP — про контекст); код — лише проба `mods/ui-probe`; у `docs/ext_adoption/` — context-mode і token-economizer, не про інтерфейс. Новий концепт виправдано.
- [x] Глосарій: візуалізація, нотація, словник компонентів, перетворювач, поверхня, картка виклику, панель мода; неоднозначність «картка».
- [x] Інтерв'ю: DEC_01 «варіант B + додаткові інструменти конвертації візуальних компонентів, які представлені у високорівневому форматі в SVG»; DEC_02 «A — Картка + панель (Recommended)»; DEC_03 «З терміналом розберемося потім. Познач це як TODO» → `TD_20261124_165923_visual-terminal`; DEC_04 «A + C»; DEC_05 «A — Сам вирішує + на прохання (Recommended)»; DEC_06 (уточнення перетворювачів) «A, B, C».
- [x] Концепт `docs/visual.concept.md` (draft, 3.5 тис. слів), рядки в `docs/_index.md` (документ і префікс ID).
- [x] Ворота Concept → Specification: пройдено; два припущення з тригером перевірки на початку spec (DEC_01 — токени й помилки нотації; DEC_04 — подання запиту з натискання).
- [x] Звіт розробникові; перевірка mermaid розробником (унікальний блок у звіті): «Блок mermaid відображається як код».
- [x] Альтернатива «супутнє розширення VS Code» записана як відкрите C_VIS_DEC_11 (розробник: «3»), обмеження хоста в 1.2, `TD_20261125_080243_visual-companion` у реєстрі todos, ID у `docs/_index.md`.

**Next:** погодження коміту (спільна рецензія, Review Rounds у task_20261125_093011_session-view); далі `/dev-flow spec` для C_VIS — почати з живої проби припущень DEC_01 і DEC_04 — `phases/specification.md`

**Activity:**
- 16:34 Аналіз openui делеговано субагенту (`adopt`, режим CREATE); головний контекст тим часом робить перевірку повторного використання.
- 16:37 Виправлено факт спайка: у бандлі вебв'ю VS Code 2.1.330/2.1.331 рендерера mermaid немає (0 збігів; KaTeX є) — «mermaid як діаграма» в Entry 1 і пастці 93 позначено виправленням; субагенту adopt надіслано поправку.
- 17:03 Субагент adopt — тертя: редактор контексту різав 5 великих виводів оболонки (джерело читав через `cat`/`sed`, а не Read); бриф ніс хибний факт про mermaid (виправлено посеред прогону); чи може модуль мода містити залежність npm — не встановлено.
- 17:03 Розробник попросив додатково перевірити mermaid у звичайній відповіді, «що не сплутати з нашими попередніми тестами»: знімок екрана 16:58 блоку не дістав (прокручено); у звіті — блок із вмістом, якого проба ніколи не малювала.
- 2026-11-25 08:00 Розробник: «Блок mermaid відображається як код» — виправлення спайка й пастки 93 підтверджено наживо (позначено в Entry 1, відкритому питанні спайка й пункті 93). Окремо з'ясовано: розширення Claude Code 2.1.331 не надає іншим розширенням точок підключення рендерерів (у `package.json` лише commands, configuration, jsonValidation, keybindings, menus, views, viewsContainers, walkthroughs; API не експортує) — у вебв'ю чату стороннє розширення нічого не намалює; супутнє розширення з власним webview — можлива альтернатива-поверхня для C_VIS, рішення розробника не прийнято.
- 2026-11-25 08:34 Проба `webview-probe` (варіант без розширення для DEC_11): мод + локальний сервер python3 + Simple Browser — розробник: «Відкрився зовнішній браузер. Все працює добре.», «У Simple Browser теж все працює нормально»; події сторінки → мод 2–48 мс, мод → сторінка через SSE, `prompt.submit` зі сторінки став ходом агента. Записано: спайк Entry 5, DEC_11 варіант D, пастка 99, todo.
- 2026-11-25 10:08 C_VIS_DEC_11 закрито варіантом D (розробник: «так»): сторінка з локального сервера мода — третє місце показу; концепт оновлено (огляд, 1.2, межі, 2.1, 2.2, 3.1, 3.2, 4.1–4.3, DEC_02, варіант C у DEC_03); `TD_20261125_080243_visual-companion` → dropped; мод-пробу `webview-probe` видалено (розробник: «так»); налаштування `workbench.externalUriOpeners` не додаємо (розробник: «ні»).
- 2026-11-25 14:46 Спільна рецензія з task_20261125_093011_session-view: раунд 1 standard FAIL (should), виправлено; раунд 2 confirm PASS.

## Coordination Notes

## Blocking Issues

{No blockers yet.}

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Spike | `docs/render_surfaces.spike.md` | що малює кожна поверхня, альтернативи 1–14, висновок — `claude-session-a8d9cb89` |
| Skill | `.dev_flow/skills/claude-code/plugin-hooks-api.md` #p93–#p98 | пастки хоста для малювання модом — `claude-session-a8d9cb89` |
| Task | `task_20261124_141842_render-probe` | спайк, з якого виходить концепт (рецензія й коміт ще попереду) — `claude-session-a8d9cb89` |

## Shared Activity Log
