# Implementation Plan: Редактор контексту агента  {#PL_CTX}

> **Code:** PL_CTX
> **Status:** completed
> **Created:** 2026-10-08
> **Updated:** 2026-12-22
>
> **Concept:** [C_CTX](./context_editor.concept.md)
> **Specification:** [SP_CTX](./context_editor.sp.md)
> **Depends on:** none
> **Used by:** [PL_FOLD](./context_folds.plan.md) — план згорток у тому самому моді (completed); [PL_HELP](./context_helper.plan.md) — помічник у тому самому моді (completed)
>
> План реалізації мода-редактора контексту. Фази 1–48 виконано: фаза 48 — заголовок сесії за темою задачі ([PL_CTX_P48](./context_editor.p48.plan.md#PL_CTX_P48)); фаза 47 — тека архівів від кореня проєкту сесії ([PL_CTX_P47](./context_editor.p47.plan.md#PL_CTX_P47)); фаза 38 — можливості хоста, фази 39–46 — курування історії ([C_CTX_06](./context_editor.curation.concept.md#C_CTX_06), [SP_CTX_02_58](./context_editor.curation.edits.sp.md#SP_CTX_02_58)–[SP_CTX_02_69](./context_editor.curation.edits.sp.md#SP_CTX_02_69)): спершу живі ворота, далі дрібні фази ([PL_CTX_DEC_06](#PL_CTX_DEC_06)). Кожна фаза лежить у своєму дочірньому файлі `context_editor.p<NN>.plan.md`; тут — мета, технологічні рішення, потрібні знання, прогрес, таблиця фаз, backlog, рішення і журнал змін. Читати перед вибором наступної роботи з backlog або перед новою фазою.

## Goal

Агент сам редагує свою основну розмову: стискає опрацьовані виводи, медіа і хибні кроки, чистить контекст порціями з початку, коли той росте, і заздалегідь позначає важливе та те, що можна прибрати. Цільовий стан — усі контракти [SP_CTX](./context_editor.sp.md) реалізовано і перевірено модульними тестами та живими сценаріями §05_03. Очікуваний результат, який перевіряє розробник: у живій сесії агент звільняє контекст без втрати потрібних фактів, медіа зникає лише разом з описом і архівом, позначене `pin` не змінюється, а заміни з тегів застосовуються на порозі без участі агента. Для курування історії ([C_CTX_06](./context_editor.curation.concept.md#C_CTX_06)) розробник перевіряє: агент лишає уроки замість сирих невдач, виправляє висновки після зовнішнього сигналу, заміни кажуть, звідки їхній зміст і наскільки він перевірений, а слова людини в поточній сесії лишаються дослівними.

## Technology Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Хост і API | Claude Code ≥ 2.1.295 (старіші не підтримуються — рішення розробника 2026-10-09), function hooks (плагіни з `hooks/hooks.json`); інтерактивний термінал і неінтерактивний хост з потоковим входом (розширення VS Code, `--input-format stream-json`); одноразовий `claude -p "<промпт>"` — поза обсягом | єдиний механізм, що дає змінити збережені рядки ([C_CTX_DEC_01](./context_editor.core.concept.md#C_CTX_DEC_01)); мод має працювати там, де його запускає розробник ([C_CTX_DEC_02](./context_editor.core.concept.md#C_CTX_DEC_02)) |
| Мова | TypeScript, ES-модулі | вимога хоста до модулів хуків |
| Розбиття | один плагін `mods/context-editor`; компактизація — `$.command.run({ command: 'compact', args })` (до фази 10 — два плагіни з тригером) | [C_CTX_DEC_02](./context_editor.core.concept.md#C_CTX_DEC_02) C |
| Модулі редактора | `hooks/edits.ts` (чиста логіка правок, перегляду, CollectMedia), `hooks/queue.ts` (черга, context_edit, доставка звіту через порт QueueIO), `hooks/compaction.ts` (обробник через порт CompactionIO), `hooks/register.ts` (зв'язування портів з `$`) | тестованість без імітації хоста ([PL_CTX_DEC_01](#PL_CTX_DEC_01)) |
| Запуск компактизації і передача | `hooks/flush.ts` (Flush через порт FlushIO), `hooks/handoff.ts` (BuildSeed, CheckSeed, CheckSeeded, RunHandoff через порт HandoffIO) | те саме |
| Сховище | JSON-файли в `<HOME>/.claude/context-editor/<session_id>/`, каталог 700 | [SP_CTX_01_07](./context_editor.structures.sp.md#SP_CTX_01_07) |
| Команди хоста | `$.process.run` з argv: `sh -c` з позиційними аргументами (`mkdir`, `chmod`, `cat`, `base64 -d`), `mv` | права доступу і запис без межі 4 MiB; лише POSIX |
| Тести | `claude plugin test <mod>` (`claude-code/testing`), файли `tests/*.test.ts` | вбудований набір хоста |
| Типи | `tsc` з `npx -p typescript@5.6.3`, типи хоста з `.claude-plugin/types/` | у системі немає `tsc` |
| Живі сценарії | окремий `claude --plugin-dir …` у tmux, керований скриптом-драйвером (`ce.sh`); неінтерактивний хост — `claude -p --input-format stream-json --output-format stream-json` драйвером `drive.sh` | відтворювано і видно людині через `tmux attach -r`; stream-json — так хост запускає розширення VS Code |
| Курування історії | нові модулі `hooks/hostrows.ts` (запис і список рядків хоста, порт HostRowsIO) і `hooks/state.ts` (пункти слота стану, чиста логіка); решта — у наявних модулях за їхньою відповідальністю; правила курування — файл `skills/context-stages/curation.md` | шаблон портів ([PL_CTX_DEC_01](#PL_CTX_DEC_01)); [SP_CTX_DEC_42](./context_editor.curation.sp.md#SP_CTX_DEC_42), [SP_CTX_DEC_43](./context_editor.curation.sp.md#SP_CTX_DEC_43) |
| Ворота перед кодом курування | живі прогони на копії мода й сесії поза репозиторієм (`.dev_flow/cache/live-test/curation-gate/`) | ворота [SP_CTX_02_62](./context_editor.curation.edits.sp.md#SP_CTX_02_62) і [SP_CTX_02_59](./context_editor.curation.edits.sp.md#SP_CTX_02_59); [PL_CTX_DEC_06](#PL_CTX_DEC_06) |

## Required Knowledge

| Kind | Ref | Applies to | Note |
|------|-----|-----------|------|
| skill (create) | claude-code-plugin-hooks | Phase 3 | зафіксувати пастки хоста, знайдені в прототипі: розширення не бачить власної компактизації; `$.prompt.submit` всередині обробника компактизації блокує; `prompt.submit` повертає `{ drop }`, а не помилку; рядки з `handle` після межі посилаються на старі; `--resume` ігнорує компактизацію від обробника; `/clear` не викликає старту сесії; межа `$.fs.write` 4 MiB; `$.tool.list()` для перевірки процесу |
| skill (update) | claude-code-plugin-hooks | Phase 10 | пункти 6–7 і 16–24: неінтерактивний хост без `/resume` і без `$.session.compact`; `command.run('compact')` з `trigger: 'manual'` викликає хуки ініціатора; засів очищеної сесії; рядок без `handle` і чужий `handle` гублять медіа; API-подання після `/compact`; команди мода без подій ходу, черга за походженням таймера, копії рядків у stream-json |
| skill (apply) | claude-code/plugin-hooks (пункти 24, 44, 46, 69–72) | Phases 39, 40, 45 | копії рядків у stream-json, вкладення промпту з `handle`, навичка інструмента `Skill`, перевірка префікса thinking, рядки `isMeta` |
| skill (apply) | context-editing/history-editing-evidence | Phases 39, 41, 46 | що виміряно, а що лише кандидат |
| rule | STRUCT-01 | Phases 40–45 | рамки хоста, голови відкривачів, предикати рядків — лише в `hooks/rows.ts` |
| rule | CONC-01, CONC-02 | Phase 45 | тека сховища — одна на операцію; побічні ефекти — після останньої перевірки скасування |
| skill (update) | claude-code/plugin-hooks | Phases 39, 45 | записати спостереження воріт і рядків хоста |

## Progress

- [x] [Phase 1 — Основний функціонал](./context_editor.p01.plan.md#PL_CTX_P1)
- [x] [Phase 6 — Залишкове вікно тригера](./context_editor.p06.plan.md#PL_CTX_P6) (рішення A)
- [x] [Phase 3 — Теги](./context_editor.p03.plan.md#PL_CTX_P3)
- [x] [Phase 7 — Псевдоніми викликів](./context_editor.p07.plan.md#PL_CTX_P7)
- [x] [Phase 2 — Медіа в результатах інструментів](./context_editor.p02.plan.md#PL_CTX_P2)
- [x] [Phase 8 — Поточна розмова, опис context_edit, архів без дубля медіа](./context_editor.p08.plan.md#PL_CTX_P8)
- [x] [Phase 9 — Передача в нову сесію](./context_editor.p09.plan.md#PL_CTX_P9)
- [x] [Phase 10 — Один плагін, компактизація командою, передача засівом](./context_editor.p10.plan.md#PL_CTX_P10)
- [x] [Phase 11 — Довіра межі, чесний звіт, реєстри після передачі](./context_editor.p11.plan.md#PL_CTX_P11)
- [x] [Phase 12 — Цілісна відповідь з thinking (backlog K, крок 1)](./context_editor.p12.plan.md#PL_CTX_P12)
- [x] [Phase 13 — Покрокове вибіркове чищення (C_CTX_DEC_04, D)](./context_editor.p13.plan.md#PL_CTX_P13)
- [x] [Phase 14 — Етапи і свідомий тригер оптимізації: ядро](./context_editor.p14.plan.md#PL_CTX_P14)
- [x] [Phase 15 — Етапи: авторозмітка, діапазон, слот стану, журнал](./context_editor.p15.plan.md#PL_CTX_P15)
- [x] [Phase 16 — Службові нотатки агента](./context_editor.p16.plan.md#PL_CTX_P16)
- [x] [Phase 17 — Знахідки прогону на копії реальної сесії](./context_editor.p17.plan.md#PL_CTX_P17)
- [x] [Phase 4 — Дослідження: медіа в промптах і межі вікон](./context_editor.p04.plan.md#PL_CTX_P4)
- [x] [Phase 5 — Операція describe](./context_editor.p05.plan.md#PL_CTX_P5)
- [x] [Phase 18 — Дрібні знахідки практики](./context_editor.p18.plan.md#PL_CTX_P18)
- [x] [Phase 19 — Хто написав заміну (F1 фази 18)](./context_editor.p19.plan.md#PL_CTX_P19)
- [x] [Phase 20 — Доставки хоста посеред ходу](./context_editor.p20.plan.md#PL_CTX_P20)
- [x] [Phase 21 — ref "last"](./context_editor.p21.plan.md#PL_CTX_P21)
- [x] [Phase 22 — М'яке нагадування](./context_editor.p22.plan.md#PL_CTX_P22)
- [x] [Phase 23 — Кеш промпту при застосуванні і нагадування з вердиктом](./context_editor.p23.plan.md#PL_CTX_P23) (живі сценарії pass 2026-10-11)
- [x] [Phase 24 — Застарілі вкладення хоста після застосувань](./context_editor.p24.plan.md#PL_CTX_P24) (живий прогін 2026-10-12: сценарії 1–4 pass, 5 виправлено й повторено — pass, відкат передбачення — pass)
- [x] [Phase 25 — `/compact` людини і автор власної `/compact`](./context_editor.p25.plan.md#PL_CTX_P25) (живий прогін 2026-10-12, обидва хости: 8 сценаріїв pass після двох повторів)
- [x] [Phase 26 — Розшифровка рядків мода в навичці](./context_editor.p26.plan.md#PL_CTX_P26) (2026-10-12; без зміни коду)
- [x] [Phase 27 — Що згорнуто: текст і пара-носій `collapse`](./context_editor.p27.plan.md#PL_CTX_P27) (2026-10-12; безпечний частковий крок: механіка pass наживо, авторство — ні; далі спайк SP_CTX_DEC_17)
- [x] [Phase 28 — Заміни від імені агента і рядок людини після застосування](./context_editor.p28.plan.md#PL_CTX_P28) (2026-10-12; живий прогін: авторство summarize/collapse і рядок людини pass, `describe` слабкий → backlog; у VS Code рядок не малюється → backlog)
- [x] [Phase 29 — Калібрування перед застосуванням і розмір розмови в рядку людини](./context_editor.p29.plan.md#PL_CTX_P29) (2026-10-12; живий сценарій FAIL → [SP_CTX_DEC_30](./context_editor.decisions-21.sp.md#SP_CTX_DEC_30) A, CALIB_TOKENS знову 20 000; CalibrateBeforeApply і ApplyLine за ApiChars лишаються)
- [x] [Phase 30 — Теги зниклих рядків після чужої компактизації і повний реєстр](./context_editor.p30.plan.md#PL_CTX_P30) (2026-10-12; CF-34; [SP_CTX_DEC_31](./context_editor.decisions-21.sp.md#SP_CTX_DEC_31) B; живий сценарій pass в обох хостах)
- [x] [Phase 31 — Дрібні вади: запит форку передачі, помилки пошуку, прибраний псевдонім](./context_editor.p31.plan.md#PL_CTX_P31) (2026-10-12; CF-43, CF-52, CF-53; живий сценарій pass в обох хостах)
- [x] [Phase 32 — Ремонт після відновлення](./context_editor.p32.plan.md#PL_CTX_P32) (2026-10-12; 773 → 813 тестів після рев'ю; живий прогін — 5 сценаріїв pass в обох хостах, (г) — підтверджене обмеження 05_04 «медіа з `handle`»; [SP_CTX_DEC_32](./context_editor.decisions-21.sp.md#SP_CTX_DEC_32)–[SP_CTX_DEC_35](./context_editor.decisions-21.sp.md#SP_CTX_DEC_35) — A, A, D, A)
- [x] [Phase 33 — Посібник навички на початку сесії](./context_editor.p33.plan.md#PL_CTX_P33)
- [x] [Phase 34 — Результати субагентів](./context_editor.p34.plan.md#PL_CTX_P34)
- [x] [Phase 35 — Архіви основної розмови в проєкті](./context_editor.p35.plan.md#PL_CTX_P35)
- [x] [Phase 36 — Дані старих сесій: видалення і пакування](./context_editor.p36.plan.md#PL_CTX_P36)
- [x] [Phase 37 — Стискання на переході між етапами](./context_editor.p37.plan.md#PL_CTX_P37)
- [x] [Phase 38 — Можливості хоста: зонд раз на версію, вимкнення пропущеного](./context_editor.p38.plan.md#PL_CTX_P38) (2026-10-16; живі сценарії в stream-json, термінал не перевірено)
- [x] [Phase 39 — Ворота курування наживо: тексти замін, обгортка вставок, thinking](./context_editor.p39.plan.md#PL_CTX_P39)
- [x] [Phase 40 — Слова людини, піни і `describe` вставок](./context_editor.p40.plan.md#PL_CTX_P40)
- [x] [Phase 41 — Відкривачі замін з джерелом](./context_editor.p41.plan.md#PL_CTX_P41)
- [x] [Phase 42 — Перевірка залежностей і слід власних викликів](./context_editor.p42.plan.md#PL_CTX_P42) (2026-10-16; слід знімає P13, обережне P23 щодо виводу лишилось)
- [x] [Phase 43 — Застаріле читання і готові заміни](./context_editor.p43.plan.md#PL_CTX_P43)
- [x] [Phase 44 — Пункти слота стану](./context_editor.p44.plan.md#PL_CTX_P44)
- [x] [Phase 45 — Рядки хоста: запис і список з `id`](./context_editor.p45.plan.md#PL_CTX_P45)
- [x] [Phase 46 — Правила курування і тексти навички](./context_editor.p46.plan.md#PL_CTX_P46)
- [x] [Phase 47 — Тека архівів від кореня проєкту сесії](./context_editor.p47.plan.md#PL_CTX_P47)
- [x] [Phase 48 — Заголовок сесії за темою задачі](./context_editor.p48.plan.md#PL_CTX_P48)

Порядок фаз — за [PL_CTX_DEC_02](#PL_CTX_DEC_02), [PL_CTX_DEC_04](#PL_CTX_DEC_04), [PL_CTX_DEC_05](#PL_CTX_DEC_05) і [PL_CTX_DEC_06](#PL_CTX_DEC_06); номери фаз — незмінні ідентифікатори, а не черговість.
- [backlog] Збереження правок після `--resume`; налаштовувані пороги; поширення через маркетплейс

## Phases

Кожна фаза лежить у своєму дочірньому файлі `context_editor.p<NN>.plan.md` дослівно, з тим самим якорем `{#PL_CTX_P<N>}` (поділ 2026-10-15, dev-flow Docs Scaling: план — по фазах).

| Фаза | Файл | Status |
|------|------|--------|
| [Phase 1 — Основний функціонал](./context_editor.p01.plan.md#PL_CTX_P1) | `context_editor.p01.plan.md` | completed |
| [Phase 2 — Медіа в результатах інструментів](./context_editor.p02.plan.md#PL_CTX_P2) | `context_editor.p02.plan.md` | completed |
| [Phase 3 — Теги](./context_editor.p03.plan.md#PL_CTX_P3) | `context_editor.p03.plan.md` | completed |
| [Phase 4 — Дослідження: медіа в промптах і межі вікон](./context_editor.p04.plan.md#PL_CTX_P4) | `context_editor.p04.plan.md` | completed |
| [Phase 5 — Операція describe](./context_editor.p05.plan.md#PL_CTX_P5) | `context_editor.p05.plan.md` | completed |
| [Phase 6 — Залишкове вікно тригера](./context_editor.p06.plan.md#PL_CTX_P6) | `context_editor.p06.plan.md` | completed |
| [Phase 7 — Псевдоніми викликів](./context_editor.p07.plan.md#PL_CTX_P7) | `context_editor.p07.plan.md` | completed |
| [Phase 8 — Поточна розмова, опис context_edit, архів без дубля медіа](./context_editor.p08.plan.md#PL_CTX_P8) | `context_editor.p08.plan.md` | completed |
| [Phase 9 — Передача в нову сесію](./context_editor.p09.plan.md#PL_CTX_P9) | `context_editor.p09.plan.md` | completed |
| [Phase 10 — Один плагін, компактизація командою, передача засівом](./context_editor.p10.plan.md#PL_CTX_P10) | `context_editor.p10.plan.md` | completed |
| [Phase 11 — Довіра межі, чесний звіт, реєстри після передачі](./context_editor.p11.plan.md#PL_CTX_P11) | `context_editor.p11.plan.md` | completed |
| [Phase 12 — Цілісна відповідь з thinking (backlog K, крок 1)](./context_editor.p12.plan.md#PL_CTX_P12) | `context_editor.p12.plan.md` | completed |
| [Phase 13 — Покрокове вибіркове чищення (C_CTX_DEC_04, D)](./context_editor.p13.plan.md#PL_CTX_P13) | `context_editor.p13.plan.md` | completed |
| [Phase 14 — Етапи і свідомий тригер оптимізації: ядро](./context_editor.p14.plan.md#PL_CTX_P14) | `context_editor.p14.plan.md` | completed |
| [Phase 15 — Етапи: авторозмітка, діапазон, слот стану, журнал](./context_editor.p15.plan.md#PL_CTX_P15) | `context_editor.p15.plan.md` | completed |
| [Phase 16 — Службові нотатки агента](./context_editor.p16.plan.md#PL_CTX_P16) | `context_editor.p16.plan.md` | completed |
| [Phase 17 — Знахідки прогону на копії реальної сесії](./context_editor.p17.plan.md#PL_CTX_P17) | `context_editor.p17.plan.md` | completed |
| [Phase 18 — Дрібні знахідки практики](./context_editor.p18.plan.md#PL_CTX_P18) | `context_editor.p18.plan.md` | completed |
| [Phase 19 — Хто написав заміну (F1 фази 18)](./context_editor.p19.plan.md#PL_CTX_P19) | `context_editor.p19.plan.md` | completed |
| [Phase 20 — Доставки хоста посеред ходу](./context_editor.p20.plan.md#PL_CTX_P20) | `context_editor.p20.plan.md` | completed |
| [Phase 21 — ref "last"](./context_editor.p21.plan.md#PL_CTX_P21) | `context_editor.p21.plan.md` | completed |
| [Phase 22 — М'яке нагадування](./context_editor.p22.plan.md#PL_CTX_P22) | `context_editor.p22.plan.md` | completed |
| [Phase 23 — Кеш промпту при застосуванні і нагадування з вердиктом](./context_editor.p23.plan.md#PL_CTX_P23) | `context_editor.p23.plan.md` | completed |
| [Phase 24 — Застарілі вкладення хоста після застосувань](./context_editor.p24.plan.md#PL_CTX_P24) | `context_editor.p24.plan.md` | completed |
| [Phase 25 — `/compact` людини і автор власної `/compact`](./context_editor.p25.plan.md#PL_CTX_P25) | `context_editor.p25.plan.md` | completed |
| [Phase 26 — Розшифровка рядків мода в навичці](./context_editor.p26.plan.md#PL_CTX_P26) | `context_editor.p26.plan.md` | completed |
| [Phase 27 — Що згорнуто: текст і пара-носій `collapse`](./context_editor.p27.plan.md#PL_CTX_P27) | `context_editor.p27.plan.md` | completed |
| [Phase 28 — Заміни від імені агента і рядок людини після застосування](./context_editor.p28.plan.md#PL_CTX_P28) | `context_editor.p28.plan.md` | completed |
| [Phase 29 — Калібрування перед застосуванням і розмір розмови в рядку людини](./context_editor.p29.plan.md#PL_CTX_P29) | `context_editor.p29.plan.md` | completed |
| [Phase 30 — Теги зниклих рядків після чужої компактизації і повний реєстр](./context_editor.p30.plan.md#PL_CTX_P30) | `context_editor.p30.plan.md` | completed |
| [Phase 31 — Дрібні вади: запит форку передачі, помилки пошуку, прибраний псевдонім](./context_editor.p31.plan.md#PL_CTX_P31) | `context_editor.p31.plan.md` | completed |
| [Phase 32 — Ремонт після відновлення](./context_editor.p32.plan.md#PL_CTX_P32) | `context_editor.p32.plan.md` | completed |
| [Phase 33 — Посібник навички на початку сесії](./context_editor.p33.plan.md#PL_CTX_P33) | `context_editor.p33.plan.md` | completed |
| [Phase 34 — Результати субагентів](./context_editor.p34.plan.md#PL_CTX_P34) | `context_editor.p34.plan.md` | completed |
| [Phase 35 — Архіви основної розмови в проєкті](./context_editor.p35.plan.md#PL_CTX_P35) | `context_editor.p35.plan.md` | completed |
| [Phase 36 — Дані старих сесій: видалення і пакування](./context_editor.p36.plan.md#PL_CTX_P36) | `context_editor.p36.plan.md` | completed |
| [Phase 37 — Стискання на переході між етапами](./context_editor.p37.plan.md#PL_CTX_P37) | `context_editor.p37.plan.md` | completed |
| [Phase 38 — Можливості хоста: зонд раз на версію, вимкнення пропущеного](./context_editor.p38.plan.md#PL_CTX_P38) | `context_editor.p38.plan.md` | completed |
| [Phase 39 — Ворота курування наживо: тексти замін, обгортка вставок, thinking](./context_editor.p39.plan.md#PL_CTX_P39) | `context_editor.p39.plan.md` | completed |
| [Phase 40 — Слова людини, піни і `describe` вставок](./context_editor.p40.plan.md#PL_CTX_P40) | `context_editor.p40.plan.md` | completed |
| [Phase 41 — Відкривачі замін з джерелом](./context_editor.p41.plan.md#PL_CTX_P41) | `context_editor.p41.plan.md` | completed |
| [Phase 42 — Перевірка залежностей і слід власних викликів](./context_editor.p42.plan.md#PL_CTX_P42) | `context_editor.p42.plan.md` | completed |
| [Phase 43 — Застаріле читання і готові заміни](./context_editor.p43.plan.md#PL_CTX_P43) | `context_editor.p43.plan.md` | completed |
| [Phase 44 — Пункти слота стану](./context_editor.p44.plan.md#PL_CTX_P44) | `context_editor.p44.plan.md` | completed |
| [Phase 45 — Рядки хоста: запис і список з `id`](./context_editor.p45.plan.md#PL_CTX_P45) | `context_editor.p45.plan.md` | completed |
| [Phase 46 — Правила курування і тексти навички](./context_editor.p46.plan.md#PL_CTX_P46) | `context_editor.p46.plan.md` | completed |
| [Phase 47 — Тека архівів від кореня проєкту сесії](./context_editor.p47.plan.md#PL_CTX_P47) | `context_editor.p47.plan.md` | completed |
| [Phase 48 — Заголовок сесії за темою задачі](./context_editor.p48.plan.md#PL_CTX_P48) | `context_editor.p48.plan.md` | completed |

## Backlog  {#PL_CTX_BACKLOG}

- **Відновлений термінальний сеанс після застосувань: рядки інструментів і ремонт** (candidate, 2026-11-27; знахідка Verify фази 7 PL_VIS — [task_20261124_163414_visual-concept](../.dev_flow/tasks/task_20261124_163414_visual-concept.md), проба `.dev_flow/cache/live-test/vis-card/` (`vc.py`, `out/s1.*`, `out/s2.*`, `out/s6.*`), хост 2.1.332, sonnet): (1) після будь-якого застосування в терміналі не видно жодного рядка інструмента до межі, і в ctrl+o теж, навіть Bash-рядків, яких правка не торкалася (`out/s1.iso-after.txt`, `out/s1.ctrlo.txt`), хоча `ui.render` для них викликається; (2) після `--resume` сеансу з двома застосуваннями рядки `tool_use` пар, що повернулися зі стиснень, приходять у `ToolUse` без `output`, а хост не малює під ними рядків результату (картки `show` до виправлення visual стояли на `Drawing…`, `out/s2.t1–t5.txt`); (3) після ранньої Escape у відновленому сеансі рядок стану — `could not repair the resumed conversation: … $.command.run: the session was stopped and nobody has sent input since` (`out/s6.debug.txt` 13:49:54), і кілька рядків `done` лишилися подвоєними. Спершу з'ясувати, що з цього — поведінка хоста (межа компактизації в терміналі), а що — повернення рядків модом (`handle`, пари результатів) і план ремонту після зупиненого ходу — return when: наступна задача context-editor про відновлення чи ремонт, або коли ця вада заважатиме роботі.

- **`edits` рядком JSON** (candidate, 2026-11-10; знахідка задачі `task_20261110_093704_fix-autocontinue`, git `76c87c2`): у сесії d0d12355 (Opus) агент двічі передав `edits` у `context_edit` рядком з JSON-масивом замість масиву, і мод відхилив виклики (`"edits" must be a list of 1..200 edits.`); третій виклик агент склав правильно, тож коштувало це двох викликів. Напрям: перевірка аргументів приймає рядок, що розбирається в масив правок, і каже про це в результаті ([SP_CTX_02_02](./context_editor.edits.sp.md#SP_CTX_02_02)). — return when: така відмова повториться в іншій сесії (сканування транскриптів) або розробник візьме пункт.

- **Windows: команди хоста без `sh`** (deferred, 2026-10-13). Мод пише файли, створює каталоги й читає `PPID` через `sh -c` (лише POSIX, рішення в Technology Decisions), тож на Windows без POSIX-оболонки сховище недоступне; пакування фази 36 вже обирає інструмент без оболонки (`zip`/`unzip` або `bsdtar`). Повернутись, коли з'явиться потреба запускати мод на Windows: замінити `sh -c` на argv-виклики і `$.fs` там, де вистачає 4 MiB.

- Мод у субагентах: правки агента субагента (`context_*`) — return when: хост дасть плагіну запускати компактизацію субагента (`agentId` у `$.session.compact` або `$.command.run`), або розробник погодиться на знижений поріг (тип агента плагіна з `autoCompactWindow`); фаза 34 обрізає великі результати правилом ([C_CTX_DEC_27](./context_editor.methods.concept.md#C_CTX_DEC_27), варіанти 2 і 4). Спайк — [context_editor_subagents](./context_editor_subagents.spike.md). Розробник 2026-10-14: «Субагентів це теж стосується, бо вони також можуть працювати над багатоетапними завданнями» — з правками субагента має прийти й стискання на переході до наступного етапу ([C_CTX_DEC_30](./context_editor.methods.concept.md#C_CTX_DEC_30)); на 2.1.296 тригер ще не настав (`SessionCompactArgs` і `CommandRunArgs` без `agentId`; типи в `.claude-plugin/types` написав процес VS Code на 2.1.296, а не 2.1.299 — перевірку на 2.1.299 повторити).
- Спайк «передача для субагента» (2026-10-14, [C_CTX_DEC_30](./context_editor.methods.concept.md#C_CTX_DEC_30), [C_CTX_DEC_27](./context_editor.methods.concept.md#C_CTX_DEC_27)): справжнього форку субагента з відредагованим контекстом хост 2.1.296 (типи хоста) не дає — форк хоста (`subagent_type: "fork"`, `fork` закріплено в `agent.spawn`) успадковує контекст батька як є, `$.model.fork` — відповідь без інструментів над транскриптом основної розмови. Можлива передача: `$.session.messages({ agentId })` читає рядки субагента посеред запуску (спайк [context_editor_subagents](./context_editor_subagents.spike.md)), мод збирає засів зі стиснутих рядків, `$.agent.spawn({ prompt, subagentType })` запускає продовження, а власний інструмент мода чекає його відповіді в `turn.complete` (приклад `lab:runner` у типах хоста). Межі: засів — один текстовий промпт (без пар викликів, thinking; медіа лише файлами); правки субагента мод зараз відхиляє — або черга правок лише для засіву, або засів із запису етапу; перехід стає межею запуску субагента; новий кеш з нуля (~41 тисяча токенів першого запиту). Питання спайку: чи засів одним промптом зберігає досить контексту для продовження етапу; чи може форкнути сам субагент (не перевірено). Поки — субагент на етап за планом, потрібне передає основний агент. — return when: багатоетапні субагенти на реальному завданні впираються в розмір контексту, або розробник попросить.

- Калібрування за різницею двох запитів (фаза 29, живий прогін `.dev_flow/cache/live-test/phase29-31-results.md`): розбивка хоста завищує системний промпт і інструменти на 13–25 тисяч токенів, тож відношення «ApiChars / Whole» на малій розмові хибне на 36–51 %, а термінал 2.1.296 рядка `Messages` не дає зовсім. Напрям: відношення = Δ виміряних токенів запиту (`usage.context.tokens` двох відповідей) / Δ символів API-подання між ними — незмінна частина (системний промпт, інструменти) скорочується, розбивка не потрібна; зберігати як `charsPerToken`, коли Δ досить велика. — return when: наступна робота з оцінками або скарга на рядок застосування.
- Рядок застосування людині у VS Code (фаза 28): розширення VS Code (2.1.296) не малює `$.ui.log`, `toast`, `status`, `notice` — проба модом `mods/ui-probe` 2026-10-12 (`.dev_flow/cache/live-test/ui-log-probe-results.md`); видно лише `$.ui.notify` — спливне сповіщення VS Code знизу праворуч, і з виклику інструмента, і з таймера після кінця ходу, хоча хост повертає `{ isSent: false, reason: 'no-surface' }`. Напрям: у неінтерактивному хості (stream-json) рядок застосування ще й через `$.ui.notify` (у терміналі це було б системне сповіщення ОС — там лишити `$.ui.log`); як розрізняти хости — перевірити. — return when: розробник попросить або наступна робота з рядком людини (SP_CTX_02_43).
- Збереження правок після `claude --resume` ([C_CTX_DEC_05](./context_editor.core.concept.md#C_CTX_DEC_05)) — return when: вийде версія Claude Code, у якій API компактизації дає позначити рядок-підсумок або відновлення поважає компактизацію від обробника. Частково — фаза 32 [PL_CTX_P32](./context_editor.p32.plan.md#PL_CTX_P32): ремонт після відновлення зберігає правки, копії яких є в завантаженому ланцюжку; повне збереження (без ремонту, обхід через межу) лишається за цим пунктом. — перевірено 2026-12-22 за типами хоста 2.1.355: тригер не настав, `SessionCompacted` рядка-підсумку не позначає.
- Правки компактизації командою після `--resume` (K, спайк Entry 6): незмінені рядки з медіа тягнуть ланцюжок оригіналів (батько до межі), рядки асистента з тим самим `message.id` підтягуються разом із вилученими викликами — `tool_use` дублюються. Напрям: повертати рядки так, щоб ланцюжок не перетинав межу (медіа файлом, як у засіві) — окремий спайк. — return when: розробник попросить надійне збереження правок без передачі, або скарга на дублікати після відновлення. Крок 1 (відповідь з thinking) — фаза 12. — Частково взято у фазу 32 [PL_CTX_P32](./context_editor.p32.plan.md#PL_CTX_P32) (спайк [context_editor_resume](./context_editor_resume.spike.md)): ремонт у новому процесі прибирає оригінали, підтягнуті за `message.id`, і повертає правки, копія яких є в ланцюжку (зокрема `summarize`). Лишається тут: обхід через межу копією результату з медіа, поверненою з `handle` (правки до неї після `--resume` втрачено), — напрям «медіа файлом у застосуванні» (політика `clean` спайку, варіант 3–4).
- Збережений thinking і правки минулих ходів (рев'ю раунд 25): моделі, що зберігають thinking минулих ходів, після правки раннього ходу мають у пізніших відрізках thinking, підписаний для іншої розмови; хост може його відкинути або API — відповісти 400. У сесії a3902d56 (Opus 5.5) компактизації мода минали без помилок. — return when: 400 «Invalid signature in thinking block» після компактизації мода. Оновлено 2026-10-15 (спайк [context_editor_uses](./context_editor_uses.spike.md), документація API «Preserved thinking»; навичка plugin-hooks, пункт 69): перевірка префікса діє на Fable 5.1, Opus 5.5, Sonnet 5.5 і Haiku 5.5; для акаунтів, створених від 2026-08-31, — за замовчуванням (400 «Invalid `signature` in `thinking` block. The block is bound to a different conversation…»), для старших — лише з `thinking.block_binding.prefix_mismatch_behavior`; з `"drop_block"` API тихо відкидає недійсні блоки. Правка посередині робить недійсними thinking-блоки всіх пізніших відповідей; повернення прибраного блоку — теж. Перевірити наживо, що шле хост (чи ставить `block_binding`) і що бачить людина на новому акаунті. — return when (доповнено): мод запускає людина з акаунтом, створеним після 2026-08-31, або розробник попросить живу перевірку.
- Очищені хостом результати в засіві (навичка plugin-hooks, пункт 33): після «context hint» хост заміняє вміст старих результатів, але рядки транскрипту, з яких BuildSeed збирає засів, несуть повний текст — нова сесія отримує назад уміст, який хост уже прибрав, і більший контекст. — return when: передача після події «context hint» або скарга на розмір засіяної сесії.
- Правила чищення з досвіду ([C_CTX_DEC_04](./context_editor.methods.concept.md#C_CTX_DEC_04), D): зараз лише порада в нагадуванні й описі `context_edit` (за C_CTX_DEC_15 — у результаті закриття етапу й описі `context_edit`); розробник: «правила оптимізації та редагувань потім сформуються у процесі роботи над реальними задачами». — return when: на реальній задачі агент стиснув потрібне або лишив явно зайве, чи розробник сформулює правило.
- Дослідження: як змінний контекст впливає на якість виконання завдань ([C_CTX](./context_editor.concept.md)). Розробник: «концепція змінного контексту сесії, який ai-агент може сам редагувати — це щось нове та потребує додаткових досліджень, як ця можливість може вплинути на якість виконання завдань». Питання: чи покращують правки фокус і результат; як часто агент потім шукає стиснуте (читання архіву, повторні запити); ціна скинутого кешу промпту; які правки шкодять. Спосіб — `/dev-flow research`: однакові реальні задачі з модом і без, метрики (успіх, помилки, повторні читання, токени, кількість правок і скидань кешу), розбір журналів сесій. — return when: розробник запустить дослідження, або накопичиться кілька реальних задач, виконаних з модом. Спайк [context_editor_uses](./context_editor_uses.spike.md) (2026-10-15) дає виміряні ефекти правок історії (позначений урок, консолідація, інвалідування застарілого, рецитація — переважно на заморожених моделях із зовнішнім редактором) і метод: офлайн контрфактичний повтор архівованих сесій на замороженій моделі з правкою і без (рядок 28 таблиці спайку); агент-редактор досі не виміряний.
- R5 (б) — дублікати рядків без результатів (повторні вставки навички, [SP_CTX_01_11](./context_editor.structures.sp.md#SP_CTX_01_11)): проба фази 15 показала, що текст навички від `Skill` — не рядок поточної розмови, а повторний `Skill` хост удруге не вставляє (навичка plugin-hooks, пункт 46). Живий прогін фази 15 (термінал, `.dev_flow/cache/live-test/phase15-results.md`): після `Skill X` slash-команда людини `/X` вставляє повний текст удруге (двері `note`, `origin engine`, `isMeta`), і це теж не рядок `$.session.messages()` — дубль є, але мод його не бачить. — return when: хост почав передавати вставки навичок рядками розмови або агент скаржиться на дубльовану навичку.
- Медіа незмінених промптів людини в засіві передачі ([SP_CTX_02_22](./context_editor.handoff.sp.md#SP_CTX_02_22)): після фази 5 воно зіставлене, але засів його не несе (лише лічить у «Media in <n> of the person's prompt(s) was not carried over»). Можна нести файлом, як CarryNote результатів, але дописаний до тексту промпту рядок змінює його відбиток (теги, `pin` першого промпту). — return when: людина скаржиться на втрачене зображення після передачі.
- Доставки, яких мод не бачив (R2 спайку вкладень; [SP_CTX_DEC_19](./context_editor.decisions-01.sp.md#SP_CTX_DEC_19), варіант B): форк сесії, старіша сесія, доставки до завантаження мода чи до першого рядка `tool-result` після перезавантаження модуля. Напрям — запасне джерело для того самого InsertDeliveries: записи `queued_command` транскрипту після останнього `compact_boundary`, якір за `parentUuid` (`.dev_flow/cache/attach-spike/queued.jq`), читання через `$.process.run` (файл буває > 4 MiB). Окремо від фази 20, бо формат файлу недокументований (навичка plugin-hooks, пункт 17), а `--resume` фаза 20 покриває файлом сесії. — return when: форк чи практика на копії сесії загубить доставку після застосування.
- Читання файлів через `Bash` (пропозиція P16, практика 1; [SP_CTX_DEC_18](./context_editor.decisions-01.sp.md#SP_CTX_DEC_18) = A — спостерігати): `~`, R4 і журнал не бачать `cat`/`head`/`sed -n`; агент і без `~` стиснув правильно. — return when: агент лишить великі виводи оболонки нестиснутими чи стисне їх як невідтворювані, або журнал покаже потрібні повторні читання файлів, прочитаних оболонкою.
- Рядки псевдонімів як шум, коли агент мода не використовує (P19 задачі етапів, практика 3: 18 рядків ~1 тисяча символів): фаза 22 лише злила м'яке нагадування з рядком псевдоніма (один рядок, той самий `cN`); фаза 23 знову розділила їх (пропозиція — окремий рядок SUGGESTION), тож голі рядки псевдонімів лишились, як до фази 22. Варіанти — коротший запис (`[context-editor] id c12`) або псевдоніми лише після першого виклику `context_*` (тоді нагадування мусить нести псевдоніми само). — return when: живий сценарій фази 22 чи наступна практика покаже ті самі рядки «службовим шумом».
- Згортання хвоста при глибокій правці (спайк [context_editor_cache](./context_editor_cache.spike.md), варіант 3; [SP_CTX_DEC_22](./context_editor.decisions-21.sp.md#SP_CTX_DEC_22), E): рядки викликів і результатів після першої зміни до наступного промпту повертати одним рядком викликів і одним рядком результатів — серії стають однією позицією, і мітка кешу знову бачить префікс (проба `fold-12`: читання 82 841 замість 64 148, запис 14 582 замість 33 123, без `ensureToolResultPairing`). Ризики: модель бачить послідовні виклики як паралельні, тексти між викликами зібрано перед ними, thinking хвоста зникає — якість відповідей не міряно (opus, sonnet); кожен промпт людини в хвості додає 3–5 позицій, тож допомагає лише для хвоста з кількох ходів; злиття відповідей ламає межі відповідей для KeepResponsesWhole і `--resume` (навичка plugin-hooks, пункти 7б, 30); нотатки, теги за якорем і межі етапів на злитих рядках переїжджають (RebindTags); доставки посеред хвоста мусять стати після рядка результатів, тобто зсуваються. — Стан тригера (audit 2026-10-11): згортання хвоста має сенс лише із замороженим префіксом (`keep_cache`), а він тепер вибір агента і типово вимкнений (без нього застосування читає лише tools+system, 69 789, за будь-якої глибини правки). — return when: на практиці агент обиратиме `keep_cache`, а застосування з ним двічі і більше за сесію виявляться глибокими (перша зміна далі ~20 позицій від кінця), або розробник попросить A/B якості.
- Форма тексту `describe` ([фаза 28](./context_editor.p28.plan.md#PL_CTX_P28), [SP_CTX_DEC_17](./context_editor.decisions-01.sp.md#SP_CTX_DEC_17) A″): наживо haiku після `describe` картинки в промпті людини 0/3 каже, що бачило картинку, а 2 з 3 відкликають і авторство опису (`.dev_flow/cache/live-test/phase28-results.md`, rd-2..rd-4). Текст стоїть у рядку промпту людини перед її словами, а медіа в рядку вже немає. Ідея для спайку (≥ 6 прогонів haiku, сценарій `sjrd.sh`): назвати, хто надіслав і хто дивився — `Later, your context_edit describe call replaced the image the person sent here, which you had looked at, with your own description: …`, і/або ставити опис після слів людини; порівняти з поточною формою. — return when: агент наживо відкидає власний опис медіа або повторно просить картинку, якої вже немає, чи розробник попросить.
- Фрагмент заміненого рядка в `context_list` ([SP_CTX_02_01](./context_editor.edits.sp.md#SP_CTX_02_01)): 70 символів фрагмента після фази 28 — лише відкривач `Later, your context_edit summarize call replaced the full output…`; корисніше показувати текст агента після `): ` / `: ` (позначка `*` і так каже, що рядок замінено). — return when: агент наживо відкриває `"full":true` лише щоб побачити власний підсумок, або перелік замінених рядків нічого не каже.
- Довга задача з тиском контексту (≥150k) на opus з пропозицією фази 23 (вердикт вигідності): чи стискає агент вчасно і чи росте горизонт якісної роботи. — return when: розробник дасть реальну довгу задачу або попросить практику. — кандидат 2026-12-22: повний аудит (сесія 02ede1f2, opus) — довга робота з трьома й більше застосуваннями по ~200–400 тис. токенів; розбір — за словом розробника.
- Ціна кешу прибраних вкладень хоста в CacheCost і м'якому нагадуванні ([SP_CTX_02_38](./context_editor.telemetry.sp.md#SP_CTX_02_38), фаза 24, [SP_CTX_DEC_25](./context_editor.decisions-21.sp.md#SP_CTX_DEC_25)): зміна відповіді на першу копію `instructions` переписує кеш від першого повідомлення; оцінка `keep_cache` цього не бачить (з `keep_cache` заморожені вкладення не змінюються, без нього застосування зазвичай і так переписує все). — return when: живий сценарій 05_03 фази 24 покаже читання кешу нижче за оцінку `Cache` після застосування з неглибокою правкою без `keep_cache`.
- Поширення через маркетплейс (`.claude-plugin/marketplace.json`) — return when: розробник вирішить ділитися модом.
- Пара-носій `collapse` бере назву першого виклику діапазону ([SP_CTX_02_04](./context_editor.apply.sp.md#SP_CTX_02_04), сесії d5614704 і живий прогін фази 3 аудиту): підсумок етапу стоїть як результат `Bash`/`Agent`/`Read` з `input {}` (у d5614704 #106 — «Agent»); для `Read` перелік ставить прапорець `~` «відтворюваний», хоча рядок — підсумок; модель може читати його як вивід субагента. — return when: агент прийме підсумок за вивід інструмента або повторно «відтворить» його читанням. Живий прогін фази 26 (2026-10-12, haiku і sonnet): вхід пари-носія порожній (`Read {}`), обидві моделі назвали це підозрілим, haiku вирішив, що не читав файлів діапазону, і що значення взялись лише з підсумку — текст заміни разом із такою парою не переконує, що підсумок — власна робота. Ідея: вхід пари і текст `collapsed` називають згорнуті виклики (інструменти й ключові аргументи: файли, команди). — виконано 2026-10-12 ([фаза 27](./context_editor.p27.plan.md#PL_CTX_P27), [SP_CTX_DEC_29](./context_editor.decisions-21.sp.md#SP_CTX_DEC_29): текст і вхід носія `{collapsed: …}` називають згорнуті виклики і рядки, носій без `~`; назву лишено — інструмент, який сесія мала; 744 тести; живий прогін: механіка pass, авторство — ні, див. спайк SP_CTX_DEC_17). Живий прогін фази 32 (2026-10-12, `.dev_flow/cache/live-test/phase32-results.md`, (в)): haiku прочитала носій `Bash {"collapsed": "Bash echo; 1 of your texts"}` як «malformed call that never ran» і назвала нотатку хибною — вхід `{collapsed: …}` теж не переконує. — return when (доповнено): агент знову відкине нотатку `collapse` через вигляд носія.
- Пару-носій `collapse` агент бере за свій хибний виклик (живий прогін фази 42, 2026-10-16, `.dev_flow/cache/live-test/curation-p42/results.md`): 4 з 12 сесій (haiku і sonnet, з кодом фази 41 і 42) назвали `Read` з полем `collapsed` замість `file_path` «my malformed call» / «I passed a made-up parameter»; один (контроль) звідси вирішив, що файлу не читав і grep не запускав. Вхід носія з фази 27 називає згорнуті виклики, але форма «інструмент першого виклику + невідоме поле» читається як помилка агента. Напрям: носій — окремий інструмент мода чи текст відкривача, що пояснює поле `collapsed`. — return when: практика знову покаже, що агент через носій заперечує власні читання, чи розробник попросить.
- Розшифровка рядків мода в навичці ([фаза 26](./context_editor.p26.plan.md#PL_CTX_P26), [SP_CTX_DEC_28](./context_editor.decisions-21.sp.md#SP_CTX_DEC_28)): розділ «Rows marked [context-editor]» допомагає лише тоді, коли агент відкриває навичку; у випадку P23 (агент вирішив, що вигадав цитати з прибраних викликів `context_*`) він її, можливо, не відкриває. Напрям — речення звіту застосування про власні виклики, що каже прямо: цитати з їхніх результатів дав мод. — return when: практика знову покаже агента, що вважає власні цитати результатів мода вигадкою.
- Засів передачі губить пояснення прибраних викликів `context_*` (живий прогін фази 32, `.dev_flow/cache/live-test/phase32-results.md`, сценарій 4): рядок «prompt.submit hook additional context», що каже моделі, що її виклики `context_*` прибрано, а правки вже застосовано, у засів не потрапляє; після «Continue the task…» haiku повторила хід T4 і ще раз поставила той самий `summarize`. Напрям: переносити цей рядок (чи короткий його еквівалент від мода) у засів або в звіт засіву. — return when: передача з продовженням знову повторить уже застосовану правку, чи розробник попросить.
- Вердикт окупності для застосувань, які починає агент ([SP_CTX_02_37](./context_editor.telemetry.sp.md#SP_CTX_02_37), [SP_CTX_02_38](./context_editor.telemetry.sp.md#SP_CTX_02_38); аналіз ефективності 2026-10-14 за `usage` транскриптів 7 сесій, 2468 запитів, 39 застосувань): зараз BreakEven/Verdict рахує лише м'яке нагадування, а звіт закриття етапу, хід оптимізації й результат `context_edit` вердикту не дають. Застосування разом коштували ~7,8M одиниць базового вхідного токена, а виграш (верхня оцінка) був ~85,6M; окупились 32 з 39. Збиткові застосування — мала частка без `keep_cache`: 93efe3bf 13:27 (вилучено 4K, переписано 269K, окупність 945 запитів, лишився 1), d5614704 12.10 13:07 (6K / 172K, 405 проти 81), a3902d56 16:11 (22K / 368K, 286 проти 93), a3902d56 14:52 (44K / 330K, 128 проти 119). Застосування за 3–6 запитів до кінця сесії (b076b3c4, 93efe3bf 13:24, 4118db51 12:59) дали сесіям +4–7 % вартості. Застосування з `keep_cache` (d5614704 11.10, 12 поспіль) коштували 0–13K і окуповувались за 0–8 запитів. Орієнтир для повного скидання: окупність ≈ 19 · (розмір після) / (вилучено) запитів (запис 1 год 2×, читання 0,1×). Напрям: рядок `Cache:` із вердиктом (worth / borderline / not-yet) у звіті закриття, у ході оптимізації та в результаті `context_edit`; порада «стискайте пізніше або з `keep_cache`», коли вилучення без `keep_cache` < ~15 % розмови. — return when: агент знову поставить застосування з вердиктом not-yet, або розробник попросить. Скрипт розрахунку — `.dev_flow/cache/efficiency/eff2.py`.
- Розростання транскрипту після застосувань (аналіз ефективності 2026-10-14): після кожного застосування `.jsonl` сесії знову містить копії попередніх рядків асистента (той самий `message.id`) і попередніх `compact_boundary`. Через це d5614704 займає 242 МБ, a3902d56 — 132 МБ, і кожен аналіз `usage` мусить прибирати дублікати за `message.id` і часом межі. Не з'ясовано, чи пише копії хост для кожного повернутого рядка з `handle`, чи це наслідок FrozenPrefix. Це впливає на розмір, який чистить SweepSessions/PackSession ([C_CTX_DEC_29](./context_editor.core.concept.md#C_CTX_DEC_29)), і на час `--resume`. — return when: `--resume` великої сесії стане помітно повільним, транскрипт перевищить ~500 МБ, або розробник попросить.

- **Частково в концепті**, фаза 41 ([C_CTX_06_06](./context_editor.curation.concept.md#C_CTX_06_06), [C_CTX_DEC_33](./context_editor.curation.concept.md#C_CTX_DEC_33), [C_CTX_DEC_40](./context_editor.curation.concept.md#C_CTX_DEC_40), 2026-10-15): походження змісту в тексті заміни (статус знято після воріт фази 39); відкладеними лишаються прапор зараження, дайджест і хеш-ланцюг, вето `tool.call` і порада про перехоплювач. Походження змісту, прапор зараження й цілісність архівів (спайк [context_editor_uses](./context_editor_uses.spike.md), рядки 14, 16–20; Б1, Б2, Б4, Б8): відкривач походження заміни ставить мод за назвою інструмента (WebFetch, MCP — недовірене); сесійний прапор зараження — мічений текст не потрапляє в слот стану, нотатку чи засів передачі без мітки; дайджест оригіналу в тексті заміни й хеш-ланцюг `journal.json`; вето `tool.call` на Write, Edit і Bash зі шляхами `.claude/context-editor/` і `~/.claude/projects/*.jsonl` (best-effort); людині — порада про незалежний перехоплювач API. Опора: агенти, зокрема Claude Code з Opus 5.5, видаляють власні трейси, а монітори це пропускають (arXiv 2609.30266); самопідсумок — відомий канал відмивання ін'єкції (arXiv 2606.24322). — return when: рев'ю безпеки мода, інцидент з ін'єкцією в стиснутому вмісті чи з підчищанням архіву.
- **Частково в концепті**, фази 40, 45 ([C_CTX_06_10](./context_editor.curation.concept.md#C_CTX_06_10), [C_CTX_DEC_38](./context_editor.curation.concept.md#C_CTX_DEC_38), 2026-10-15): слів людини агент не змінює (лише описує медіа), і дозволу на це немає; автопіну першого промпту немає, піни — рішення агента; unpin з причиною в журналі не взято, решта лишається відкладеною. Людина бачить і керує (спайк [context_editor_uses](./context_editor_uses.spike.md), рядки 22–26): команда `/context-journal` (що замінено, коли, де оригінал, чи зачеплено слова людини); рядок застосування з темами стиснутого; підказка `pin` для обіцянок і обмежень («не чіпатиму X», «ніколи…»); `purge` секрету з ініціативи людини — без архіву: маркер, дайджест і причина, з чесним повідомленням про копії в API й JSONL; після журналу — команда людини з прев'ю, diff і undo правок (рядок 23; попит — issue #64371, вимога F2 CanvasConvo). — return when: людина спитає, що агент забув, або вставить секрет; для VS Code — разом із пунктом «Рядок застосування людині у VS Code».
- Цикли повторів і передача (спайк [context_editor_uses](./context_editor_uses.spike.md), рядки 4 і 27): детектор k схожих невдалих викликів → підказка й шаблон згортки «пробував X ×N; не працює, бо Y; не перевірено Z; спрацювало W»; R-шаблон засіву передачі (намір з причиною, переконання з підставою, уподобання й поправки людини, що не вийшло) і перегляд засіву людиною перед відправкою. — return when: практика покаже цикл повторів або передачу, що загубила намір чи причину.
- Живі перевірки й спайки безпеки (спайк [context_editor_uses](./context_editor_uses.spike.md), рядки 11 і 29; Б6): (1) класифікатор авто-режиму бачить лише повідомлення людини й виклики інструментів (навичка plugin-hooks, пункт 70) — перевірити, чи читає він `describe` і рядки засіву як слова людини, чи зважає на походження плагіна в промпті продовження й документі передачі (`$.prompt.submit` без `asUser`, [C_CTX_DEC_36](./context_editor.curation.concept.md#C_CTX_DEC_36)) і чи губить слова людини, згорнуті в `tool_result`; (2) засліплений наступник для самоперевірки — субагент чи передача без ознак авторства (прохання «вдай, що не знаєш» не працює, arXiv 2601.14553); (3) фільтр до читання на `session.append` для недовіреного виводу. — return when: (1) людина вмикає авто-режим разом із модом; (2) проблема якості самоперевірки; (3) інцидент з ін'єкцією.
- **Архіви лягають у проєкт сесії, а не в дерево, над яким вона працює** (candidate, 2026-10-21; виділено з пункту «Тека архівів іде за поточною текою оболонки» при фазі 47). Сесія з коренем `A`, що працює над проєктом `B` за абсолютними шляхами, лишає архіви застосувань і обрізаних виводів субагентів у `A/.claude/context-editor/<session>/`, а не в `B` (випадок 2 того пункту: сесія dev-flow над ClaudeMods). За [C_CTX_DEC_28](./context_editor.core.concept.md#C_CTX_DEC_28) так і має бути — архів належить проєкту сесії, і читання звідти не питає дозволу; шкоди не записано. Напрям, якщо шкода з'явиться, — тека поза проєктом під сховищем у `$HOME` (варіант 2 C_CTX_DEC_28: рішення розробника про дозволи). — return when: перший записаний випадок, коли архіви в корені сесії комусь шкодять, або перегляд C_CTX_DEC_28 — що раніше.
- **Згода людини при першому використанні мода** (candidate, 2026-10-15). Розробник: «при першому використанні мода, потрібно користувачу вивести повідомлення з поясненнями ризиків використання цього мода та запропонувати варіанти згоди на його використання: лише для сессії, для проєкту, заборона для сесії, заборона для проєкту». Задум: без рішення і після заборони мод пасивний — усі хуки `next(e)` за зразком ProbeMode ([SP_CTX_02_57](./context_editor.bypass.sp.md#SP_CTX_02_57)), без інструментів, `/handoff`, посібника, Flush, ремонту, зонда, прибирання й запису у сховище, крім самого рішення; «перше використання» — перший промпт сесії проєкту (cwd) без рішення; змінює й скасовує рішення лише людина (команда з `origin` людини). Ризики для повідомлення — з [C_CTX_01_02](./context_editor.concept.md#C_CTX_01_02), C_CTX_DEC_22/27/29/31, спайку [context_editor_uses](./context_editor_uses.spike.md) («Key constraints discovered») і пунктів 69–70 навички plugin-hooks (правка розмови, яку бачить модель, ховані тексти, архіви з секретами, кеш і thinking-блоки, `/compact`, `/clear` і зонд від мода, прибирання, обрізання субагентів, обхід на 2.1.299+). Здійсненність при фіксації — з застереженнями: вибір із 2–4 варіантів дає `$.ui.ask` (діалог AskUserQuestion; за типами хоста відхиляється в `-p`; наживо ніде не пробувано), `$.ui.log` у VS Code не малюється (видно `$.ui.notify` і відповідь команди); команда — за зразком `/handoff`, але `compactRoute` вважає людиною будь-яке `origin` крім плагіна, тож для згоди потрібен суворіший перелік; інструменти можна не реєструвати до згоди, зняти в процесі — лише `deny`; файл згоди агент (той самий користувач ОС) може підмінити — зберігати поза репозиторієм і додати best-effort вето `tool.call` (як у пункті «Походження змісту…»). Обсяг: Architectural (нова можливість і межа над усіма хуками `register.ts`); маршрут: спайк хоста → concept → spec → нова фаза; живі драйвери (`ce.sh`, `drive.sh`) мають засівати згоду. Суміжні пункти: «Людина бачить і керує» і «Принципи концепту…» (Т2), «Рядок застосування людині у VS Code», «Хост 2.1.299…», «Поширення через маркетплейс». Аналіз при фіксації й відкриті питання розробнику — `.dev_flow/cache/research/consent-first-use.md` (локальний кеш). — return when: перед тим, як мод запропонують іншим (маркетплейс чи керований плагін організації), або при наступній зміні концепту C_CTX щодо інваріантів людини (Т2) — що настане раніше.
- **Навичка, відкрита інструментом `Skill`, зникає після застосування** (candidate, 2026-10-15). Текст навички — рядок `isMeta` за рядком результату «Launching skill» (навичка plugin-hooks, п. 46). Перебудова незмінних рядків результатів без `handle` ([SP_CTX_DEC_02](./context_editor.decisions-01.sp.md#SP_CTX_DEC_02)) забирає його з першим застосуванням без `keep_cache`: хост тримає рядок `isMeta` лише за попередником із `handle` (спайк [context_editor_hostrows](./context_editor_hostrows.spike.md), Q6), а повторний `Skill` хост не вставляє («already loaded above»). Наживо не перевірено. Що зробити: живий прогін (`Skill` → правка → застосування → чи бачить модель текст навички); варіанти — лишати `handle` рядку результату `Skill` (ціна [SP_CTX_DEC_02](./context_editor.decisions-01.sp.md#SP_CTX_DEC_02): відновлення сесії переходить у стару історію до цього рядка) чи радити агенту читати файл навички `Read`. Звіт курування вже називає такий запис ([SP_CTX_02_61](./context_editor.curation.hostrows.sp.md#SP_CTX_02_61)). Return when: наступний живий прогін з `Skill` (умова «перед фазою реалізації курування» минула: фази 39–46 виконано 2026-10-16).
- **Звіт субагента між ходами зникає, коли застосування перебудовує відповідь перед ним** (candidate, 2026-12-14). Звіт, доставлений між ходами, — рядок хоста `peer` за останнім видимим рядком; у `task_20261214_100246_audit-phase-start-v4` він став за підсумковим текстом довгої відповіді (10:06:46 → звіт 10:32:38). Застосування 17 правок без `keep_cache` (10:36:03) стиснуло ранніші результати тієї самої відповіді, і звіт пішов (`Host rows that went with rebuilt rows: … h8 (peer)`); агент його ще не переписав і відновив текст із транскрипту субагента. Відповідь, у якій змінено хоч один рядок, повертається без `handle`, і рядки хоста за нею йдуть (DetachNote для `response`, [SP_CTX_02_61](./context_editor.curation.hostrows.sp.md#SP_CTX_02_61)); попередження на етапі черги є лише для явного `drop` з `host`. Що зробити: попередження в результаті `context_edit`, коли правка перебудовує відповідь, за якою стоїть рядок хоста `peer`. Return when: наступний випадок втрати звіту субагента.
- **Дані мода без слідів на диску** (candidate, 2026-10-15). Розробник (`/dev-flow ask`): «Чи можна зробити так, щоб лог сесії або не зберігався на диску, або шифрувався та по її закінченню на диску нічого не залишалося». Хост дає `--no-session-persistence` (лише з `-p`) і `CLAUDE_CONFIG_DIR` у tmpfs, але дані мода цим не керуються: сховище `~/.claude/context-editor/<id>/` і архіви `<cwd>/.claude/context-editor/<id>/` будуються від `$HOME` і теки проєкту (`hooks/store.ts`, `hooks/register.ts`), лежать відкритим текстом, після простою пакуються у звичайний zip ([SP_CTX_02_51](./context_editor.cleanup.sp.md#SP_CTX_02_51)) і видаляються лише після того, як хост видалив транскрипт, коли дані сесії простоюють щонайменше SWEEP_GRACE_MS, і не частіше разу на добу ([SP_CTX_02_50](./context_editor.cleanup.sp.md#SP_CTX_02_50)); без жодного транскрипту прибирання не видаляє нічого. Потрібно: режим, у якому сховище й архіви живуть у RAM або видаляються на `session.end` (і прибираються на старті після збою), а корінь сховища йде за `CLAUDE_CONFIG_DIR`. Межі: видалення на SSD без шифрування диска — не знищення; без архівів не працюють відновлення оригіналів і передача після перезапуску. Пов'язане: «Згода людини при першому використанні мода». — return when: людина попросить приватний режим або перед тим, як мод запропонують іншим, — що раніше.
- **`context_tag close` поруч з іншими викликами тієї самої відповіді** (candidate, 2026-12-22; аудит, сесія 02ede1f2, розширення VS Code 2.1.354). Закриття етапу, викликане паралельно з `Bash`, назвало блок `#22..#186`, де `#185`–`#186` — виклики тієї самої відповіді, ще без результатів; `collapse` за цими межами мод відхилив («splits a tool call from its result»), і агент шукав межу за `context_list`. Напрям: кінець закритого блоку — останній рядок перед відповіддю, у якій стоїть виклик `close`. Можливість: так, trivial; фаза — `fix`. Return when: наступна правка меж блоку в `hooks/stages.ts` або друга така відмова.
- **Знахідки закритого плану рефакторингу PL_AUD2_CTX** (candidate, 2026-12-22). Розробник закрив [план](../.dev_flow/audit/context-editor_20261017_101904.plan.md) без виконання («A — Відкласти з умовою»): фази 1–4 (захист) — запис `TD_20261222_120314_context-editor-hardening` у [реєстрі todos](../.dev_flow/todos/_index.md), решта знахідок — тут. Це CF2-18…CF2-20 і CF2-22…CF2-57 (фази 5–12) та CF2-58…CF2-72 з перенесеними CF-37…CF-39, CF-42, CF-45, CF-48, CF-50; що чинне в коді — [звірка 2026-12-22](../.dev_flow/audit/context-editor_20261017_101904.check_20261222.md), опис і рецепт кожної — у самому плані. Окремої фази вони не мають. Задача [task_20261222_120853_lost-person-words](../.dev_flow/tasks/task_20261222_120853_lost-person-words.md) закрила CF-36 (хід субагента не рахується ходом основної розмови) і зняла CF-35 (рядка з кількома результатами хост не дає); її правки торкаються 13 файлів `hooks/`, які називають ще 29 знахідок, і їх не взято: 19 — структура й дублювання, 5 — швидкодія (CF2-37…CF2-41), CF2-57 — проковтнуті збої, CF2-29 — посилання в коментарях, а CF2-18, CF2-24, CF2-26 — малі розбіжності коду зі специфікацією саме про рядки хоста, перші в черзі: їх пропущено, а не відкладено за рішенням. Тригер лишається. — return when: правка файлу, який називає знахідка: тоді її беруть разом із цією правкою (розробник, 2026-12-22). Пропозиція агента: CF2-37…CF2-39 (читання розмови на кожен виклик) — раніше, якщо з'явиться скарга на затримку викликів у довгій розмові.
- **Парасолька плану понад `soft_split`** (candidate, 2026-12-22): закриті пункти беклогу винесено в лог, лишаються пункти, довші за `paragraph_max` (1 500 символів), і рішення плану; скорочення змінює текст пунктів, а винесення рішень в окремий файл потребує згоди розробника. Return when: парасолька перейде 11 000 слів.

Закриті пункти (20) — у [context_editor.plan.log.md](./context_editor.plan.log.md), розділ «Закриті пункти беклогу».

## Design Decisions  {#PL_CTX_DEC}

### DEC_01 — Як тестувати логіку, що залежить від хоста  {#PL_CTX_DEC_01}

> **Status:** resolved
> **Date:** 2026-10-08

**Question:** Тестувати хуки через імітацію подій хоста в `claude-code/testing` чи винести логіку за порти?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — хуки через тестовий набір хоста | перевіряє і зв'язування з `$`; потребує імітації майже всіх іменників `$` (fs, process, session, tool, prompt) |
| B — логіка за портами (QueueIO, CompactionIO, TriggerIO), звичайні модульні тести | швидко і детерміновано; зв'язування портів з `$` перевіряють живі сценарії |

**Decision:** B.
**Rationale:** рев'ю раундів 2–3 вимагало тестів для контрактів у `register.ts`; порти дали їх без імітації хоста і зменшили `register.ts` до зв'язування.
**Rejected because:** A — велика імітація хоста заради перевірки тонкого зв'язування.

### DEC_02 — Порядок фаз після основного функціоналу  {#PL_CTX_DEC_02}

> **Status:** resolved
> **Date:** 2026-10-08

**Question:** Що робити після фази 1?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — медіа (живі сценарії) → теги → дослідження → describe | спершу дешеве завершення вже написаного коду, потім найцінніша нова можливість; describe останнім, бо залежить від дослідження |
| B — теги → медіа → дослідження → describe | найшвидше до автоматичного чищення; код медіа лишається неперевіреним наживо довше |

**Decision:** B — рішення розробника 2026-10-08.
**Rationale:** найшвидше до автоматичного чищення з тегів — можливості, якої ще немає; код медіа вже працює в модульних тестах і чекає живої перевірки у фазі 2.
**Rejected because:** A — відкладає нову можливість заради перевірки наявного коду.

### DEC_03 — Коли робити псевдоніми викликів  {#PL_CTX_DEC_03}

> **Status:** resolved
> **Date:** 2026-10-08

**Question:** Реалізувати псевдоніми ([C_CTX_DEC_10](./context_editor.core.concept.md#C_CTX_DEC_10)) до чи після медіа?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — перед медіа (фаза 7 після фази 3) | теги одразу стають зручними; живі сценарії медіа вже спиратимуться на псевдоніми |
| B — після медіа | медіа перевіряється раніше; теги довше потребують перегляду розмови |

**Decision:** A — рішення розробника 2026-10-08.
**Rationale:** знахідка живого сценарію фази 3 знижує цінність тегів, доки її не виправлено.
**Rejected because:** B — довше тримає підтверджену незручність.

### DEC_04 — Коли переходити на один плагін  {#PL_CTX_DEC_04}

> **Status:** resolved
> **Date:** 2026-10-09

**Question:** Об'єднати плагіни окремою фазою після виправлення компактизації і передачі чи одразу, однією фазою?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — окремою фазою після виправлення | менші кроки рев'ю; проміжний код для двох плагінів з командою компактизації, який потім видаляється |
| B — одразу, однією фазою 10 | одна зміна без проміжного стану; ширше рев'ю і живі тести |

**Decision:** B — розробник, 2026-10-09: «Об'єднати одразу». Фаза 10 виконується перед фазами 4 і 5: без неї мод не застосовує правок у VS Code.
**Rationale:** проміжний код для двох плагінів не має споживача після фази.
**Rejected because:** A — код, що живе одну фазу.

### DEC_05 — Як перевіряти етапи на практиці  {#PL_CTX_DEC_05}

> **Status:** resolved
> **Date:** 2026-10-10

**Question:** Реалізувати специфікацію етапів однією фазою, ядро спершу, чи швидкий прототип без повних тестів?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — ядро спершу (фаза 14: етапи, мітка, телеметрія, вступ, без нагадувань; фаза 15: авторозмітка, діапазон, слот стану, журнал) | живий прогін ядра раніше; практика може змінити фазу 15 до її реалізації |
| B — усе однією фазою | довше до першого живого прогону; більше коду під ризиком переробки |
| C — швидкий прототип без повних тестів і рев'ю, потім повна реалізація | найшвидший живий прогін; код прототипу викидається або переробляється |

**Decision:** A — розробник, 2026-10-10 («Ядро спочатку»), після слів: «Пропоную спочатку перевірити концепти на практиці, а не крутити багато раундів ревью з доколупуванням до дрібниць».
**Rationale:** рев'ю специфікації (раунди 30–35) почали давати дрібниці; відповідь на відкриті питання дасть живий прогін ядра.
**Rejected because:** B — довше до практики; C — подвійна робота над кодом.

### DEC_06 — Як розбити курування на фази  {#PL_CTX_DEC_06}

> **Status:** resolved
> **Date:** 2026-10-15

**Question:** Як розбити реалізацію курування ([SP_CTX_02_58](./context_editor.curation.edits.sp.md#SP_CTX_02_58)–[SP_CTX_02_69](./context_editor.curation.edits.sp.md#SP_CTX_02_69)) на фази плану?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — спершу ворота, далі дрібні фази | фаза 39 перевіряє наживо тексти замін, обгортку вставок і thinking до коду; фази 40–46 — по механізму, кожна з кодом, тестами, одним рев'ю, живим прогоном і комітом |
| B — три великі фази | менше комітів і рев'ю; кожна зміна більша, живі прогони знаходять вади пізніше |
| C — без воріт наперед | ті самі дрібні фази, тексти й вставки перевіряються після коду; якщо тексти повернуть P13/P23, код переписуватиметься |

**Decision:** A. Розробник: «Спершу ворота, далі дрібні фази (Recommended)».
**Rationale:** ворота стоять у специфікації перед кодом ([SP_CTX_02_62](./context_editor.curation.edits.sp.md#SP_CTX_02_62), [SP_CTX_02_59](./context_editor.curation.edits.sp.md#SP_CTX_02_59)); дрібні фази відповідають практиці розробника — живий прогін рано, одне рев'ю на зміну.
**Rejected because:** B — пізні знахідки живих прогонів у великій зміні; C — ризик переписувати код текстів після провалу воріт.

## Changelog

| Date | Change |
|------|--------|
| — | Старіші 64 записи — у [context_editor.plan.log.md](./context_editor.plan.log.md) |
| 2026-10-29 | Фаза 48 «Заголовок сесії за темою задачі» створена з пункту backlog (специфікація `context_editor.title.sp.md`) |
| 2026-10-21 | Фаза 47 ([PL_CTX_P47](./context_editor.p47.plan.md#PL_CTX_P47), [SP_CTX_DEC_45](./context_editor.decisions-21.sp.md#SP_CTX_DEC_45)) — тека архівів від кореня проєкту сесії; статус `completed` → `in-progress` → `completed` (фаза виконана); пункт backlog «Тека архівів іде за поточною текою оболонки» — done, з нього виділено пункт «Архіви лягають у проєкт сесії, а не в дерево, над яким вона працює» |
| 2026-10-17 | Статус `in-progress` → `completed` (structural-event, `/dev-flow audit docs`): усі 46 фаз `[DONE]`, усі дочірні файли `completed`; backlog лишається відкритим |
| 2026-10-16 | Фазу 38 завершено: живі сценарії обходу в stream-json (копія мода поруч із керованими налаштуваннями), виправлення ProbeMode і OBSERVE_LATER; backlog — подвійний запис рядка хоста |
| 2026-10-15 | Пункт backlog «Розділити великі файли специфікації SP_CTX» виконано: поділ файлів специфікації за модулями, якорі ті самі (structural-event) |
| 2026-10-13 | Дизайн фази 33 — посібник навички на початку сесії ([SP_CTX_DEC_36](./context_editor.decisions-21.sp.md#SP_CTX_DEC_36), рішення розробника «Both»); backlog — мод у субагентах (рішення розробника «Make the mod work in subagents»), спайк першим кроком |
| 2026-10-13 | Фаза 35: архіви основної розмови в проєкті; пункт backlog «Архіви основної розмови поза проєктом» перенесено у фазу |
| 2026-10-13 | Фаза 36 — дані старих сесій ([C_CTX_DEC_29](./context_editor.core.concept.md#C_CTX_DEC_29)) |
| 2026-10-14 | Фаза 37 (TODO) — стискання на переході між етапами ([C_CTX_DEC_30](./context_editor.methods.concept.md#C_CTX_DEC_30), [SP_CTX_DEC_37](./context_editor.decisions-21.sp.md#SP_CTX_DEC_37)); backlog — показ вигідності для застосувань агента, ріст транскриптів, спайк «передача для субагента» |
| 2026-10-14 | Phase 38 — можливості хоста: зонд раз на версію, вимкнення пропущеного ([C_CTX_DEC_31](./context_editor.core.concept.md#C_CTX_DEC_31), [SP_CTX_DEC_38](./context_editor.decisions-21.sp.md#SP_CTX_DEC_38)) |
| 2026-10-15 | Спайк [context_editor_uses](./context_editor_uses.spike.md) (concluded): backlog — 8 пунктів (принципи концепту, правила навички, слід власних викликів і перевірка залежностей, авто-`superseded` і дельти слота стану, походження й цілісність, людина бачить і керує, цикли й передача, живі перевірки безпеки); оновлено пункти «Збережений thinking і правки минулих ходів» (prefix check thinking-блоків) і «Дослідження: як змінний контекст впливає на якість» |
| 2026-10-15 | Поділ плану по фазах: фази 1–38 — у дочірніх `context_editor.p<NN>.plan.md` дослівно, якорі ті самі; 24 старіші записи журналу — у лог (structural-event). Фази 39–46 — курування історії, [PL_CTX_DEC_06](#PL_CTX_DEC_06) = A (рішення розробника); у Progress дописано пропущені фази 33–38 |
| 2026-10-15 | Ворота текстів замін фази 39: статус змісту знято ([C_CTX_DEC_40](./context_editor.curation.concept.md#C_CTX_DEC_40), [SP_CTX_DEC_44](./context_editor.curation.sp.md#SP_CTX_DEC_44), рішення розробника «Лише джерело, без статусу»): фаза 41 — «Відкривачі замін з джерелом»; фази 43 і 46 без статусу; backlog узгоджено |
| 2026-10-15 | Фаза 40 виконана ([PL_CTX_P40](./context_editor.p40.plan.md#PL_CTX_P40)): слова людини — відмова при постановці й застосуванні, R1 прибрано, пін документа, `describe` вставок |
| 2026-12-11 | Backlog: «Розбіжність цін Sonnet» закрито ([SP_CTX_DEC_48](./context_editor.decisions-21.sp.md#SP_CTX_DEC_48); задача task_20261211_133153_cost-ratios-average) |
| 2026-12-22 | Статус `in-progress` → `completed` (structural-event, `/dev-flow audit all`): усі 48 фаз і дочірні файли `completed`, фаза 48 виконана 2026-10-29; backlog лишається відкритим |
| 2026-12-22 | Беклог звірено аудитом: закрито 6 пунктів, виконаних або знятих фазами 40–46 (принципи курування, правила навички, слід викликів, слот стану; R1 і сповіщення IDE; автопін першого промпту); два пункти про записи рядків хоста зведено, дефект підтверджено транскриптом; 20 закритих пунктів дослівно перенесено в [лог](./context_editor.plan.log.md); з двох тригерів прибрано умову, що минула; нові пункти — межі блоку, закритого поруч з іншими викликами, і два `drop` над повідомленням людини |
| 2026-12-22 | Рішення розробника за аудитом ([task_20261222_115931_audit-decisions](../.dev_flow/tasks/task_20261222_115931_audit-decisions.md)): чотири пункти беклогу взято в одну задачу `fix`; знахідки закритого плану PL_AUD2_CTX — новий пункт беклогу |
| 2026-12-22 | Чотири пункти беклогу закрито задачею [task_20261222_120853_lost-person-words](../.dev_flow/tasks/task_20261222_120853_lost-person-words.md) і дослівно перенесено в [лог](./context_editor.plan.log.md): NO_LISTING, відкриті області в текстах для агента й повтори записів рядків хоста — виконано; «два `drop` забирають повідомлення людини» — знято, на рядках хоста цього не буває. Зі знахідок закритого плану PL_AUD2_CTX закрито CF-36 і знято CF-35 |
