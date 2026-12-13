# Іменовані значення (мод named-values) — Implementation Plan: фаза 3 — Простори, файли й розв'язання

> **Code:** PL_NVAL (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-13
> **Umbrella:** [PL_NVAL](./named_values.plan.md)

### Phase 3 — Простори, файли й розв'язання (`hooks/toml.ts`, `hooks/space.ts`, `hooks/lock.ts`, `hooks/resolve.ts`, `hooks/sweep.ts`) [DONE]  {#PL_NVAL_P3}

**Depends on:** Phase 2
**Implements:** [§01_01](./named_values.sp.md#SP_NVAL_01_01)–[§01_04](./named_values.storage.sp.md#SP_NVAL_01_04), [§01_06](./named_values.storage.sp.md#SP_NVAL_01_06), [§02_02](./named_values.storage.sp.md#SP_NVAL_02_02) (Resolve, `readSource`, `sources`), Lookup ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)), [§02_09](./named_values.storage.sp.md#SP_NVAL_02_09), [§02_10](./named_values.storage.sp.md#SP_NVAL_02_10), [§03_01](./named_values.sp.md#SP_NVAL_03_01), [§03_02](./named_values.sp.md#SP_NVAL_03_02) (I4, I6), [§04](./named_values.sp.md#SP_NVAL_04), [SP_NVAL_DEC_01](./named_values.sp.md#SP_NVAL_DEC_01), [SP_NVAL_DEC_06](./named_values.sp.md#SP_NVAL_DEC_06), [SP_NVAL_DEC_08](./named_values.sp.md#SP_NVAL_DEC_08)
**Verify:** [SP_NVAL_05_01](./named_values.verify.sp.md#SP_NVAL_05_01) — рядки Resolve (3) і WriteEntry (3, з них «файл понад FILE_MAX після запису»); [SP_NVAL_05_02](./named_values.verify.sp.md#SP_NVAL_05_02) — I4, I6; [SP_NVAL_05_04](./named_values.verify.sp.md#SP_NVAL_05_04) — «Файл людини з помилкою», «`PROJECT` іншого кореня з тим самим ключем», «Дві сесії пишуть `GLOBAL`» (на рівні простору: WITH lock і WriteEntry; `write` — у фазі 5), «Покинутий замок», «Команда-джерело висить», «Джерело змінено людиною», «`command` понад межу», «Таблиць понад межу», «Паралельні захоплення на межі», «Покинуте резервування» (половина простору: покинуте не рахується до межі й вилучається наступним записом; `write tok` — у фазі 5), «Вивід джерела понад межу». Плюс: перенесений розбір TOML проходить випадки прототипу спайку; частини рядків, які закінчуються маскуванням чи відповіддю хука й тому перевіряються у фазі 4 («Обірваний StoreCapture», «Нечитаний `space.json`», «Змінене джерело», «Резервування вилучено як покинуте»), тут — на рівні простору: StoreCapture повертає «не записано», нечитаний `space.json` відкладено вбік, `sources` тримає один запис на значення.

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| підмножина TOML | `hooks/toml.ts` | розбір за [§01_03](./named_values.storage.sp.md#SP_NVAL_01_03) з рядком помилки; хірургічний запис запису: інші байти, CRLF і кінцевий перенос — без змін |
| простори | `hooks/space.ts` | ReadSpace з кешем знімка, WriteEntry, простір сесії `space.json` і `values/<name>`, Reserve, Release, StoreCapture, NoteUsed, FlushUsed, позначка покинутого резервування в пам'яті процесу; порт `SpaceIO` (`read`, `write`, `rename`, `stat`, `list`, `remove`, `mkdir`, `now`) |
| замок | `hooks/lock.ts` | `takeLock` і `releaseLock` за алгоритмом context-editor, порт `LockIO` |
| розв'язання | `hooks/resolve.ts` | Resolve (затінення SESSION → PROJECT → GLOBAL, RUNTIME для вбудованих), Lookup для `share`, ListValues — доступні значення за просторами з затіненням (дані операції `list` фази 5 і SPAWN_LINE фази 4), `readSource` через порт `SourceIO` (`env`, `run`), `sources` — один запис на значення |
| прибирання | `hooks/sweep.ts` | SweepSessions: раз на добу (`.sweep`), теки без змін SESSION_KEEP_DAYS днів, крім поточної |
| тести | `tests/toml.test.ts`, `tests/space.test.ts`, `tests/resolve.test.ts`, `tests/sweep.test.ts` | рядки Verify; підробна файлова система в пам'яті |

Notes:
- Резервування живе з `at` не раніше за час завантаження модуля; покинуті вилучає наступний запис у `space.json` під замком.
- Наявне видиме значення, що стає прихованим, — спершу запис із `hidden = true`, потім вміст; новий вміст — спершу файл `values/<name>`, потім запис.
- Замок — без вкладення ([§02_09](./named_values.storage.sp.md#SP_NVAL_02_09)): крок бере замок на своє тіло й знімає до повернення, ніколи на час роботи інструмента; кілька замків — у порядку SESSION, PROJECT, GLOBAL; NoteUsed у Resolve лише додає відкладену зміну `used`, а FlushUsed пише відкладені зміни раз на виклик; усередині `share` із простору сесії NoteUsed пише під уже взятим замком сесії, а в `share` з `move` прихованого значення людини — під власним замком `space.json` після зняття замків просторів людини ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)); за зайнятого замка зміни лишаються відкладеними; Release чи StoreCapture без замка позначають резервування покинутим у пам'яті процесу.

**Result:** 2026-12-12 — модулі `toml.ts` (розбір і хірургічний запис підмножини, лічба кодових точок і байтів нативними regex), `lock.ts` (алгоритм context-editor і `withLock`), `space.ts` (ReadSpace з кешем знімка, WriteEntry у файл людини, простір сесії: `withSession`, Reserve, Release, StoreCapture, NoteUsed, FlushUsed, пам'ять процесу), `resolve.ts` (Resolve, джерела з одним записом на значення, Lookup, ListValues), `sweep.ts`; тести `toml`, `space`, `resolve`, `sweep` (32 нових після рецензії, разом із фазою 2 — 53) і `tests/fs-fixtures.ts` — підробна файлова система, замок і годинник у пам'яті. Код знайшов дві прогалини специфікації, закриті рішеннями агента до коду й оголошені розробникові: запис, після якого файл людини перейшов би FILE_MAX, — `NV_TOO_BIG`; файл `PROJECT` іншого кореня з тим самим ключем не переписується — `NV_SPACE_UNREADABLE`. Цикл по символах у середовищі хуків повільний (~130 нс на символ), тож лічба й перевірки рядків — нативними regex і `replace` (plugin-hooks 169). Порти: SpaceIO — ще `debug`; LockIO — ще `now`, `sleep`, `debug`. Рецензія, раунд 15: записи простору сесії — об'єкти без прототипу (імена `constructor`, `toString`, `__proto__`), тека замка — до замка (`withPersonLock`, `withSession`), відкладені зміни `used` — за станом на запис, розбір рядків `"…"` і `"""…"""` — лінійний; решта рекомендацій — TD_20261212_214624_named-values-round15.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-13 | Розділ перенесено дослівно з [named_values.plan.md](./named_values.plan.md): поділ плану по фазах (structural-event, [PL_NVAL_DEC_07](./named_values.plan.md#PL_NVAL_DEC_07)); змінилися лише шляхи посилань на якорі парасольки й інших фаз |
