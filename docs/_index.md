# Documentation Index

Маршрутизатор по `docs/`: один рядок на файл і карта префіксів ID. Похідний перелік — документи є джерелом істини.

## Documents

| File | ID | Status | Що це |
|------|----|--------|-------|
| [context_editor.concept.md](context_editor.concept.md) | C_CTX | active | Концепт мода-редактора контексту (парасолька набору): спільні філософія й обмеження хоста, склад набору, покажчик рішень C_CTX_DEC_*; дочірні концепти — ядро й інструменти, методи оптимізації контексту, курування історії |
| [context_editor.sp.md](context_editor.sp.md) | SP_CTX | active | Специфікація (парасолька набору): правила валідації, відкат, покажчик рішень SP_CTX_DEC_*, перелік дочірніх файлів зі структурами, контрактами за модулями, станами і критеріями перевірки |
| [context_editor.plan.md](context_editor.plan.md) | PL_CTX | in-progress | План (парасолька): мета, технологічні рішення, прогрес, таблиця фаз, backlog, рішення; кожна фаза — у дочірньому `context_editor.p<NN>.plan.md`. Фази 1–47 виконано, фаза 48 (заголовок сесії) в роботі (38 — можливості хоста, 39–46 — курування історії, 47 — тека архівів від кореня проєкту сесії); backlog відкритий |
| [context_folds.concept.md](context_folds.concept.md) | C_FOLD | active | Концепт згорток і пам'яті завдань: згортка як єдина дія, вкладені області, покрокове розгортання в кінець контексту з поверненням, картки завдань, вставки після ходу, довіра за авторством; спирається на C_CTX і змінює шість його правил; відкрите рішення DEC_14 з тригером; безпекові механізми відкладено (DEC_15) |
| [context_folds.sp.md](context_folds.sp.md) | SP_FOLD | active | Специфікація згорток: облік згорток, інструмент розгортання `context_recall`, повернення згаданого, згортка зі словами людини й обходом пінів, ланцюжок областей, службові вставки; таблиця змінених розділів SP_CTX |
| [context_folds.plan.md](context_folds.plan.md) | PL_FOLD | completed | План: шість фаз у моді context-editor, усі виконано; фаза 4 — порівняльний прогін (перевагу карток не виміряв), далі вкладені області й вставки |
| [context_helper.concept.md](context_helper.concept.md) | C_HELP | active | Концепт помічника мода: питання агента до архівів згорток з цитатами, які мод перевіряє в архіві (помічник — один виклик sonnet поза розмовою); доручення з умовою про стан контексту з доставкою в безпечний момент; відкладені пакети правок без власного переписування кешу; спирається на C_CTX і C_FOLD і змінює сім їхніх правил; DEC_10 закрито зондом |
| [context_helper.sp.md](context_helper.sp.md) | SP_HELP | active | Специфікація помічника мода: інструмент `context_helper` (питання до архіву згорток з перевіреними цитатами, доручення з умовою), поле `defer` у `context_edit`, годинник кешу й простій, доставка в безпечний момент і пробудження; таблиця змінених розділів SP_CTX і SP_FOLD; парасолька й три дочірні файли (ask, errands, batches) |
| [context_helper.plan.md](context_helper.plan.md) | PL_HELP | completed | План реалізації помічника мода: дев'ять фаз — помічник і питання до архіву, годинник кешу, відкладені пакети в обробнику, поле `defer`, простій, новий процес, доручення й доставка, пробудження, живий прогін; порядок фаз — рішення розробника (DEC_01) |
| [visual.concept.md](visual.concept.md) | C_VIS | active | Концепт мода графічного показу (старіші рядки Changelog — в архіві [visual.concept.log.md](visual.concept.log.md)): агент описує графіку нотацією зі словника компонентів (підмножина OpenUI Lang), мод розкладає й малює її там, де вибрав агент (картка під викликом чи панель, DEC_02), у галереї й на сторінці з локального сервера мода (DEC_11); малює щоразу, коли відповідь має візуальну форму, таблиці — компонентом мода (DEC_05), малюнок не займає контексту агента; головна мета — формальна генерація зображень для C_SESS; перетворювачі на SVG (власна розкладка, зовнішні програми, експорт), перегляд і форми з поверненням значень; бюджет складності діаграм — порада й попередження понад неї (DEC_12); навичка вибору малюнка для агента (DEC_13); малюнок — сама відповідь, без переказу текстом (DEC_14); термінал — відкрите DEC_03 |
| [visual.sp.md](visual.sp.md) | SP_VIS | active | Специфікація мода графічного показу (набір із п'яти файлів і архіву Changelog [visual.sp.log.md](visual.sp.log.md)): запис візуалізації, помилки, галерея, інструменти `show` і `export`; нотація — підмножина OpenUI Lang 1.0 зі словником компонентів v1, розбір, перевірка, потоковий розбір ([visual.notation.sp.md](visual.notation.sp.md)); розкладка компонентів у SVG, перетворювачі mermaid/dot/d2/plantuml, текстова альтернатива, деградація за поверхнею, тема проєкту `.session-view/theme.json` з перевірками `dataviz` ([visual.draw.sp.md](visual.draw.sp.md)); картка виклику, панель-галерея, дії, форми з поданням запиту агентові, сторінка з локального сервера, команди, відновлення ([visual.places.sp.md](visual.places.sp.md)); критерії перевірки ([visual.expectations.sp.md](visual.expectations.sp.md)); навичка вибору малюнка (§02_19 у `visual.notation.sp.md`) |
| [visual.plan.md](visual.plan.md) | PL_VIS | completed | План реалізації мода графічного показу `mods/visual` (парасолька; кожна фаза — у дочірньому `visual.p<NN>.plan.md`): фази 1–18 виконано (18 — тема проєкту й правила `dataviz`: палітра мода, файл `.session-view/theme.json`, звіт агентові, навичка з рецептами; DEC_05 — читач `.session-view/` у ядрі; 17 — рядок кнопок картки й панелі над малюнком: іконка й слово, жирний поточний вид, група видів, список представлень окремим рядком; 16 — відповідь `/visual page` у розмові з кнопками «Open» і «Copy», C_VIS_DEC_17; 15 — діаграма Ганта й альтернативні представлення, 14 — навичка вибору малюнка) — каркас і перевірка хоста, нотація, потоковий розбір, малювання блоків і графіків, розкладка діаграм (власна, DEC_01), записи й інструменти `show`/`export` з перетворювачами, картка й показ під час запису, панель-галерея з формами, місце показу (`chat`/`pane`) і сторінка з локального сервера (Python), темна палітра й стабілізація, межа роботи й читабельність розкладки потоків, живий прогін у VS Code і терміналі з оцінкою малюнків розробником; бюджет складності діаграм (фаза 13); беклог |
| [session_view.concept.md](session_view.concept.md) | C_SESS | active | Концепт представлення сесії на основі C_VIS (парасолька з трьома дочірніми: [ядро](session_view.core.concept.md), [сторінка й макет](session_view.page.concept.md), [взаємодія](session_view.interaction.concept.md)): план завдання з етапами й статусами, робота головного агента й субагентів, дерево агентів з планами субагентів і поточними діями, карта об'єктів завдання чи проєкту з фокусом роботи й метрики (нові токени, контекст головного агента) на сторінці через локальний сервер мода, макет і скрипти якої агент проєктує під проєкт з опису можливостей і рекомендацій мода як частину проєкту з рецензією (презентація, вибір, повне керування) і смужка в чаті; зміст веде головний агент як ведучий з оповідачем мода, вимір — мод; запити зі сторінки — зовнішні; захист — аудит після прототипу |
| [session_view.sp.md](session_view.sp.md) | SP_SESS | active | Специфікація представлення сесії (парасолька з трьома дочірніми: [ядро](session_view.core.sp.md), [сторінка й макет](session_view.page.sp.md), [взаємодія](session_view.interaction.sp.md)): інструмент ведучого `session_view` з етапами й спробами, вимір мода з подій хоста, оповідач і нагадування, стан на диску; знімок для сторінки, мова макета зі шляхами `$/…` і шаблонами `_template`, каталог джерел, компоненти представлення, карта `.session-view/map.json`, смужка; запити зі сторінки з ціллю й ревізією, власна черга мода, рамка зовнішнього запиту, діалог вибору; опис і розгортання етапу в списку етапів; план субагента, нотатки дій, міра токенів і контекст, крапки дії, розгортання вузла агента; зміни SP_VIS (подія `session`, `CLIENTS`, два види сторінки) |
| [session_view.plan.md](session_view.plan.md) | PL_SESS | completed | План реалізації представлення сесії в моді `mods/visual` (парасолька; кожна фаза — у дочірньому `session_view.p<NN>.plan.md`): 17 фаз (14 — карта проєкту: три подання, навичка, підказка; 15 — план без прийняття етапів, опис етапу з розгортанням; 16 — смужка з кнопками, очікування сесії, сторінка на старті сесії; 17 — плани субагентів, нотатки дій, крапки, нові токени й контекст) — стан та інструмент ведучого, вимір і нагадування, карта й фокус, оповідач, мова макета в нотації C_VIS, дані й малювання секцій, макет, знімок і смужка, сторінка з двома видами, запити зі сторінки, діалог вибору, живий прогін, типовий макет «пульт завдання» (фаза 12), вузькі малюнки секцій (фаза 13); DEC_01 — частина вимкнена до фази 8 |
| [agent_mail.concept.md](agent_mail.concept.md) | C_MAIL | draft | Концепт мода «пошта агентів»: агенти різних проєктів на одній машині листуються без людини-посередника; адреса — проєкт, живій сесії лист передає вбудований канал хоста, а мод одержувача забирає його до утримання хоста й доставляє сам, закритій — скринька проєкту на диску з доставкою з найближчим промптом людини; лист у рамці «не від вашої людини», рівно один раз, ліміт нитки між промптами людини; DEC_01–DEC_05 — рішення розробника, DEC_08 і DEC_09 відкриті |

## Maps

| File | Що це |
|------|-------|
| [_framework.md](_framework.md) | Архітектурна карта коду мода: шари модулів `hooks/*.ts`, шаблон портів, де живе стан, заплановані абстракції з аудиту коду (ведуть лише onboard і `audit code`) |
| [_glossary.md](_glossary.md) | Канонічні терміни предметної області (область, згортка, згадане, вставка тощо) з посиланням на концепт, що їх визначає |

## Spikes

| File | Status | Що досліджено |
|------|--------|---------------|
| [context_editor_session.spike.md](context_editor_session.spike.md) | concluded | Нова сесія через новий файл транскрипту (схема B) |
| [context_editor_handoff_long.spike.md](context_editor_handoff_long.spike.md) | concluded | Передача через транскрипт для довгих сесій і хостів без `/resume` |
| [context_editor_attachments.spike.md](context_editor_attachments.spike.md) | concluded | Вкладення `queued_command` і компактизація від обробника |
| [context_editor_media.spike.md](context_editor_media.spike.md) | concluded | Медіа в промптах людини і межі вікон трьох подань |
| [context_editor_efficiency.spike.md](context_editor_efficiency.spike.md) | concluded | Модель ефективності стиснення контексту |
| [context_editor_cache.spike.md](context_editor_cache.spike.md) | concluded | Чому apply мода скидає кеш промпту всієї розмови |
| [context_editor_host_attachments.spike.md](context_editor_host_attachments.spike.md) | concluded | Застарілі вкладення хоста (`instructions`, `skill_listing`) після застосувань |
| [context_editor_authorship.spike.md](context_editor_authorship.spike.md) | concluded | Форма стиснутого рядка, у якій haiku і sonnet бачать своє авторство (заглушка + власний рядок, збережені виклики, тексти без префікса) |
| [context_editor_resume.spike.md](context_editor_resume.spike.md) | concluded | Дублікати відповідей після `--resume` сесії із застосуваннями мода (злиття за `message.id`, ремонт після відновлення, ToolSearch) |
| [context_editor_subagents.spike.md](context_editor_subagents.spike.md) | concluded | Мод у субагентах: читання й переписування розмови субагента (компактизація хоста з `agentId`, `session.append` з `tool-result`), доставка посібника й інструментів, економіка редагування реальних субагентів |
| [context_editor_probe.spike.md](context_editor_probe.spike.md) | concluded | Процес-зонд можливостей хоста: чи доходять хуки мода (`session.compact`, вкладення) на 2.1.296 і 2.1.299 |
| [context_editor_hostrows.spike.md](context_editor_hostrows.spike.md) | concluded | Рядки, які додає хост (`isMeta`: розгорнуті навички, звіти субагентів, примітки до команд): ні перегляд `$.session.messages()`, ні `e.messages` обробника їх не мають; після застосування хост повертає кожен за рядком перед ним, якщо той зберіг `handle`; мод записує їх при `session.append` |
| [context_editor_session_title.spike.md](context_editor_session_title.spike.md) | concluded | Заголовок сесії за темою задачі: `/rename` через `$.command.run` працює в терміналі й stream-json, заголовок доходить до людини й VS Code; ціна — три рядки в розмові на запуск, у терміналі ще нагадування «The user named this session» |
| [context_editor_uses.spike.md](context_editor_uses.spike.md) | concluded | Інші застосування вільного редагування попередніх повідомлень, крім стиснення: правка історії як важіль поведінки, урок замість сирої невдачі, «вигляд ≠ запис», «присвоювати дію, а не зміст»; thinking-підписи й авто-режим як обмеження |
| [context_service_info.spike.md](context_service_info.spike.md) | concluded | Службова інформація в контексті чату як універсальний інструмент агента: мод уже несе всі чотири класи, бракує узагальнення; «змінне поза контекстом, у хвіст лише незмінне», «справжність маркера дає канал»; 29 варіантів — 10 варті концепту, 13 потребують даних; думковий експеримент нескінченної сесії, рамка розробника, два живі зонди; джерело концепту C_FOLD |
| [context_supervisor.spike.md](context_supervisor.spike.md) | concluded | Субагент-наглядач за головним контекстом: механізми хоста 2.1.325 (`$.model.fork`/`complete`, `$.agent.spawn`, тригери, канали доставки порад), докази про монітори й критиків агента, сценарії для context-editor |
| [context_helper.spike.md](context_helper.spike.md) | concluded | Субагент-помічник для context-editor: автономні запити мода з відповіддю для розбору (sonnet; за часом, після простою, за умовою агента), делегування задач з основного контексту, докази про стиснення виводів і ізоляцію контексту |
| [render_surfaces.spike.md](render_surfaces.spike.md) | concluded | Що моди можуть малювати в чаті VS Code і терміналу: поверхня `vscode` на 2.1.331, `Svg` і `Markdown` у `ToolUse`, `AssistantMessage`, `CommandOutput`, `Pane`, `AbovePrompt`; `Markdown` і `Raster` у Konsole; інтерактивна сторінка з локального сервера мода в Simple Browser (Entry 5) |
| [session_view.spike.md](session_view.spike.md) | concluded | Хто веде представлення сесії C_SESS (головний агент, оповідач, мод, субагент — ціна й якість нотаток на одному завданні) і чи може мод відповісти на діалог вибору не з чату (C_SESS_DEC_02, DEC_09); аналоги панелей прогресу агентів |
| [agent_messaging.spike.md](agent_messaging.spike.md) | concluded | Обмін повідомленнями між агентами різних проєктів: вбудований канал хоста між сесіями (ListAgents, SendMessage, `$.session.send`, `session.receive`), що він дає і чого бракує для мода «пошта агентів» |

## ID prefixes

| Prefix | File |
|--------|------|
| `C_CTX_01`, `C_CTX_SET` (набір концептів), `C_CTX_DEC` (покажчик рішень), `C_CTX_DEC_32` | [context_editor.concept.md](context_editor.concept.md) |
| `C_CTX_02`, `C_CTX_03` (крім 03_02, 03_06, 03_09, 03_12), `C_CTX_04`; `C_CTX_DEC_01`–`03`, `05`–`10`, `18`, `20`–`22`, `24`–`26`, `28`, `29`, `31` | [context_editor.core.concept.md](context_editor.core.concept.md) |
| `C_CTX_03_02`, `C_CTX_03_06`, `C_CTX_03_09`, `C_CTX_03_12`; `C_CTX_DEC_04`, `11`–`17`, `19`, `23`, `27`, `30`, `41`–`44` | [context_editor.methods.concept.md](context_editor.methods.concept.md) |
| `C_CTX_06`; `C_CTX_DEC_33`–`40` | [context_editor.curation.concept.md](context_editor.curation.concept.md) |
| `SP_CTX_01`, `01_01`–`01_11` (структури) | [context_editor.structures.sp.md](context_editor.structures.sp.md) |
| `SP_CTX_01_12` (константи) | [context_editor.constants.sp.md](context_editor.constants.sp.md) |
| `SP_CTX_01_13`–`01_26` (реєстри і стан сесії) | [context_editor.records.sp.md](context_editor.records.sp.md) |
| `SP_CTX_02_01`–`02_03`, `02_05`, `02_09` (перегляд, правки) | [context_editor.edits.sp.md](context_editor.edits.sp.md) |
| `SP_CTX_02_04`, `02_07`, `02_10` (застосування, обробник компактизації, медіа) | [context_editor.apply.sp.md](context_editor.apply.sp.md) |
| `SP_CTX_02_06`, `02_08` (Flush, доставка звіту) | [context_editor.flush.sp.md](context_editor.flush.sp.md) |
| `SP_CTX_02_11`–`02_18` (теги, псевдоніми, поточна розмова) | [context_editor.tags.sp.md](context_editor.tags.sp.md) |
| `SP_CTX_02_19`–`02_26` (передача) | [context_editor.handoff.sp.md](context_editor.handoff.sp.md) |
| `SP_CTX_02_27`, `02_29`, `02_30`, `02_32`, `02_33`, `02_42`, `02_43` (вступ сесії, етапи, мітка, нотатки, `/compact` людини, рядок людини після застосування) | [context_editor.stages.sp.md](context_editor.stages.sp.md) |
| `SP_CTX_02_28`, `02_31`, `02_34`, `02_37`, `02_38` (телеметрія, журнал ефекту, оцінки, м'яке нагадування, кеш) | [context_editor.telemetry.sp.md](context_editor.telemetry.sp.md) |
| `SP_CTX_02_35`, `02_36` (доставки хоста посеред ходу) | [context_editor.deliveries.sp.md](context_editor.deliveries.sp.md) |
| `SP_CTX_02_39`–`02_41` (вкладення хоста) | [context_editor.hostattach.sp.md](context_editor.hostattach.sp.md) |
| `SP_CTX_02_44`–`02_48` (ремонт після відновлення: журнал входу, DropPulled, ремонт, ToolRefText) | [context_editor.resume.sp.md](context_editor.resume.sp.md) |
| `SP_CTX_02_50`–`02_52` (старі сесії: SweepSessions, PackSession, RestoreSession) | [context_editor.cleanup.sp.md](context_editor.cleanup.sp.md) |
| `SP_CTX_02_49` (результати субагентів: ShapeSubagentResult) | [context_editor.subagents.sp.md](context_editor.subagents.sp.md) |
| `SP_CTX_02_53`–`SP_CTX_02_57` (можливості хоста: Capabilities, дії при обході, CompactBrief, RunProbe, ProbeMode) | [context_editor.bypass.sp.md](context_editor.bypass.sp.md) |
| `SP_CTX_01_32`, `03_03`–`03_04`, `06_02`, `SP_CTX_DEC_39`–`44` (курування історії: парасолька — константи, перевірки, відкат, рішення) | [context_editor.curation.sp.md](context_editor.curation.sp.md) |
| `SP_CTX_01_27`, `01_28`, `01_30`, `02_58`, `02_59`, `02_62`–`02_66`, `02_68`, `02_69` (курування: правки, тексти замін, піни, правила навички) | [context_editor.curation.edits.sp.md](context_editor.curation.edits.sp.md) |
| `SP_CTX_01_29`, `02_67`, `04_08` (курування: пункти слота стану) | [context_editor.curation.slot.sp.md](context_editor.curation.slot.sp.md) |
| `SP_CTX_01_31`, `02_60`, `02_61`, `04_09` (курування: рядки хоста) | [context_editor.curation.hostrows.sp.md](context_editor.curation.hostrows.sp.md) |
| `SP_CTX_01_33`, `02_70`–`02_74`, `SP_CTX_DEC_46` (заголовок сесії) | [context_editor.title.sp.md](context_editor.title.sp.md) |
| `SP_CTX_05_05`–`05_08` (курування: критерії перевірки) | [context_editor.curation.verification.sp.md](context_editor.curation.verification.sp.md) |
| `SP_CTX_04` (переходи станів) | [context_editor.states.sp.md](context_editor.states.sp.md) |
| `SP_CTX_05_01` (модульні очікування; рядки — у `context_editor.expectations.<модуль>.sp.md`) | [context_editor.expectations.sp.md](context_editor.expectations.sp.md) |
| `SP_CTX_05_02`–`05_03` (інваріанти, сценарії) | [context_editor.scenarios.sp.md](context_editor.scenarios.sp.md) |
| `SP_CTX_05_04` (граничні випадки) | [context_editor.edges.sp.md](context_editor.edges.sp.md) |
| `SP_CTX_DEC_01`–`DEC_20` | [context_editor.decisions-01.sp.md](context_editor.decisions-01.sp.md) |
| `SP_CTX_DEC_21`–`DEC_38`, `DEC_45`, `DEC_47` | [context_editor.decisions-21.sp.md](context_editor.decisions-21.sp.md) |
| `SP_CTX_02`, `SP_CTX_03`, `SP_CTX_05`, `SP_CTX_06`, `SP_CTX_DEC` (покажчик рішень) | [context_editor.sp.md](context_editor.sp.md) |
| `PL_CTX` | [context_editor.plan.md](context_editor.plan.md) |
| `C_FOLD`, `C_FOLD_01`–`C_FOLD_04`, `C_FOLD_DEC_01`–`15` | [context_folds.concept.md](context_folds.concept.md) |
| `SP_FOLD`, `SP_FOLD_01`–`SP_FOLD_06`, `SP_FOLD_DEC_01`–`08` | [context_folds.sp.md](context_folds.sp.md) |
| `PL_FOLD`, `PL_FOLD_P1`–`P6`, `PL_FOLD_DEC_01`–`02` | [context_folds.plan.md](context_folds.plan.md) |
| `C_HELP`, `C_HELP_01`–`C_HELP_04`, `C_HELP_DEC_01`–`10` | [context_helper.concept.md](context_helper.concept.md) |
| `SP_HELP`, `SP_HELP_01`, `SP_HELP_01_08`–`01_09`, `SP_HELP_02`, `SP_HELP_02_13`–`02_14`, `SP_HELP_03`–`SP_HELP_06`, `SP_HELP_DEC_01`–`09` | [context_helper.sp.md](context_helper.sp.md) (парасолька) |
| `SP_HELP_01_01`–`01_04`, `SP_HELP_02_01`–`02_05` | [context_helper.ask.sp.md](context_helper.ask.sp.md) |
| `SP_HELP_01_05`, `SP_HELP_02_06`–`02_08` | [context_helper.errands.sp.md](context_helper.errands.sp.md) |
| `SP_HELP_01_06`–`01_07`, `SP_HELP_02_09`–`02_12` | [context_helper.batches.sp.md](context_helper.batches.sp.md) |
| `PL_HELP`, `PL_HELP_P1`–`P9`, `PL_HELP_DEC_01`–`04` | [context_helper.plan.md](context_helper.plan.md) |
| `C_VIS`, `C_VIS_01`–`C_VIS_04`, `C_VIS_DEC_01`–`20` | [visual.concept.md](visual.concept.md) |
| `SP_VIS`, `SP_VIS_01`, `SP_VIS_01_01`–`01_04`, `SP_VIS_01_11`, `SP_VIS_02`, `SP_VIS_02_01`–`02_02`, `SP_VIS_03`–`SP_VIS_06` (крім `SP_VIS_05_01`–`05_05`), `SP_VIS_DEC_01`–`18` | [visual.sp.md](visual.sp.md) (парасолька) |
| `SP_VIS_05_01`–`05_05` | [visual.expectations.sp.md](visual.expectations.sp.md) |
| `SP_VIS_01_05`–`01_07`, `SP_VIS_02_03`–`02_06`, `SP_VIS_02_19` | [visual.notation.sp.md](visual.notation.sp.md) |
| `SP_VIS_01_08`, `SP_VIS_01_14`, `SP_VIS_02_07`–`02_11`, `SP_VIS_02_20`–`02_21` | [visual.draw.sp.md](visual.draw.sp.md) |
| `SP_VIS_01_09`–`01_10`, `SP_VIS_01_12`–`01_13`, `SP_VIS_02_12`–`02_18` | [visual.places.sp.md](visual.places.sp.md) |
| `PL_VIS`, `PL_VIS_BACKLOG`, `PL_VIS_DEC_01`–`05` | [visual.plan.md](visual.plan.md) |
| `C_SESS`, `C_SESS_01`, `C_SESS_01_01`–`01_02`, `C_SESS_SET`, `C_SESS_DEC` | [session_view.concept.md](session_view.concept.md) |
| `C_SESS_02`, `C_SESS_02_01`–`02_02`, `C_SESS_03`, `C_SESS_03_01`–`03_02`, `C_SESS_03_08`–`03_09`, `C_SESS_04`, `C_SESS_04_01`–`04_03`, `C_SESS_DEC_02`, `05`, `07`, `08`, `17`, `27`–`30` | [session_view.core.concept.md](session_view.core.concept.md) |
| `C_SESS_03_03`–`03_04`, `C_SESS_DEC_01`, `10`–`16`, `19`–`26`, `31` | [session_view.page.concept.md](session_view.page.concept.md) |
| `C_SESS_03_05`–`03_07`, `C_SESS_DEC_03`, `04`, `06`, `09`, `18` | [session_view.interaction.concept.md](session_view.interaction.concept.md) |
| `SP_SESS`, `SP_SESS_01`, `SP_SESS_01_01`–`01_05`, `SP_SESS_02`, `SP_SESS_03`, `SP_SESS_03_01`–`03_02`, `SP_SESS_05`, `SP_SESS_05_02`–`05_04`, `SP_SESS_06`, `SP_SESS_06_01`, `SP_SESS_07`, `SP_SESS_DEC_01`–`03` | [session_view.sp.md](session_view.sp.md) |
| `SP_SESS_01_06`–`01_09`, `SP_SESS_02_01`–`02_06`, `SP_SESS_02_29`–`02_30`, `SP_SESS_03_03`, `SP_SESS_04_01`–`04_02`, `SP_SESS_04_06`, `SP_SESS_05_01`, `SP_SESS_DEC_04`–`07`, `SP_SESS_DEC_19`, `SP_SESS_DEC_33`–`36` | [session_view.core.sp.md](session_view.core.sp.md) |
| `SP_SESS_01_10`–`01_16`, `SP_SESS_02_07`–`02_16`, `SP_SESS_02_24`–`02_26`, `SP_SESS_02_31`–`02_32`, `SP_SESS_03_04`, `SP_SESS_04_03`, `SP_SESS_05_05`, `SP_SESS_DEC_08`–`12`, `SP_SESS_DEC_16`–`18`, `SP_SESS_DEC_20`–`32`, `SP_SESS_DEC_37`–`38` | [session_view.page.sp.md](session_view.page.sp.md) |
| `SP_SESS_01_17`–`01_19`, `SP_SESS_02_17`–`02_23`, `SP_SESS_03_05`, `SP_SESS_04_04`–`04_05`, `SP_SESS_05_06`, `SP_SESS_DEC_13`–`15` | [session_view.interaction.sp.md](session_view.interaction.sp.md) |
| `PL_SESS`, `PL_SESS_BACKLOG`, `PL_SESS_DEC`, `PL_SESS_DEC_01` | [session_view.plan.md](session_view.plan.md) |
| `C_MAIL`, `C_MAIL_01`–`C_MAIL_04`, `C_MAIL_DEC_01`–`09` | [agent_mail.concept.md](agent_mail.concept.md) |
| `PL_CTX_P<N>` | `context_editor.p<NN>.plan.md` (N двома цифрами, напр. `PL_CTX_P7` → [context_editor.p07.plan.md](context_editor.p07.plan.md)) |
| `PL_VIS_P<N>` | `visual.p<NN>.plan.md` (N двома цифрами, `PL_VIS_P1`–`P18`, напр. `PL_VIS_P15` → [visual.p15.plan.md](visual.p15.plan.md)) |
| `PL_SESS_P<N>` | `session_view.p<NN>.plan.md` (N двома цифрами, `PL_SESS_P1`–`P17`, напр. `PL_SESS_P1` → [session_view.p01.plan.md](session_view.p01.plan.md)) |

Старіші рядки Changelog документів — у `context_editor.{concept,sp,plan}.log.md` і `context_editor.{edits,structures}.sp.log.md` (поза перевірками цілісності).

## Adoption notes

Аналізи зовнішніх репозиторіїв (`/dev-flow adopt`): які їхні ідеї варто адаптувати тут. Advisory — без воріт, без traceable ID, не backlog.

| Source repo | Що приносить | Результат прогону |
|-------------|--------------|-------------------|
| [token-economizer](./ext_adoption/token-economizer.md) · [concept](./ext_adoption/token-economizer.concept.md) | TokenEconomizer @ `e428fc9` — запобіжник петель, облік вартості з власними накладними, життєвий цикл вивчених правил, рукави експерименту, журнал поведінки хостів | high — 0; medium — 4 (усі defer); похідні D1–D2 (D2 має запис: навичка plugin-hooks `stale`) |
| [openui](./ext_adoption/openui.md) · [concept](./ext_adoption/openui.concept.md) | OpenUI @ `bb01b38` — компактна рядкова мова опису UI, яку пише модель, словник компонентів як промпт, потоковий рендер «кожен префікс — валідний», поблажливість до помилок з підказками для моделі, інтерактивність без моделі, рендер у закритий набір елементів платформи (`channels`) | high — 3 (H1 опис замість SVG, H2 помилки, H3 потік); medium — 5 (M1 take, M2–M5 defer); похідні D1–D3; вхід для концепту мода показу вмісту |
| [plannotator](./ext_adoption/plannotator.md) · [concept](./ext_adoption/plannotator.concept.md) | plannotator @ `e5f0b3f` — локальна сторінка рішень людини для агентів (рецензія плану й коду, Inbox), плагін Claude Code з модулем функціональних хуків: рішення як хід плагіна, «Ask this session», повна ціль і ревізія рішення, чекліст прогресу й Grid, захист локального сервера | відносно C_SESS: high — 1 (H1 життєвий цикл запиту зі сторінки); medium — 4 (M1 take, M2–M4 defer); похідні D1–D3 |
| [loopforge](./ext_adoption/loopforge.md) · [concept](./ext_adoption/loopforge.concept.md) | LoopForge @ `611e752` — платформа доставки, що оркеструє CLI-агентів: LOOP із поверненнями й спробами, «виконано ≠ перевірено ≠ прийнято», людські дії із захистом від застарілого стану, облік токенів різних CLI, знімки SSE з курсорами | відносно C_SESS: high — 1 (H1 повернення етапу); medium — 5 (M1, M2 take; M3–M5 defer); похідні D1–D2 |
| [a2ui](./ext_adoption/a2ui.md) · [concept](./ext_adoption/a2ui.concept.md) | A2UI @ `36725ee` (протокол v1.0) — UI як дані за каталогом застосунку, модель даних окремо від структури з прив'язкою шляхом і шаблонами списків, Express-нотація, межі функцій і дій | відносно C_SESS і беклогу PL_VIS (TD_20261127_102133): high — 1 (H1 прив'язка шляхом); medium — 5 (M1 take, M2–M5 defer); похідна D1 |
| [diagram-design](./ext_adoption/diagram-design.md) · [concept](./ext_adoption/diagram-design.concept.md) | diagram-design @ `795eec4` (плагін 2.6.181) — навичка, з якою модель сама пише SVG за записаними правилами смаку, а код перевіряє: бюджет складності на тип і поділ на огляд і деталь, геометрична перевірка підписів, контракт контрасту за ролями, імпорт Mermaid як перемальовування, рейка етапів `steps` | відносно мода `visual` і C_SESS: high — 1 (H1 бюджет складності в описі `show` і попередження понад нього; запис — малюнок `arch` фази 12 і беклог читабельності потоку); medium — 4 (M1 перевірка власної розкладки з підказкою перебудови, M2 доступність, M3 Mermaid власними компонентами, M4 смуга етапів C_SESS — усі defer); похідна D1 (бюджет секцій макета C_SESS); спосіб джерела (модель пише SVG) ціль відкинула в C_VIS_DEC_01. Стан 2026-11-30: H1 — C_VIS_DEC_12, SP_VIS, фаза 13 PL_VIS; M4 і D1 — C_SESS 3.3; M1–M3 — беклог PL_VIS; 2026-12-01: навичка вибору малюнка — C_VIS_DEC_13 |
