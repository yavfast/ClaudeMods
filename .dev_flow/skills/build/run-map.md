---
skill: RunMap
domain: build
topics: [build, test, run, tsc, plugin-test, plugin-validate, fixtures]
source: task_20261124_163414_visual-concept
updated: 2026-12-17
kind: procedural
promotion: established
freshness:
  written_against: 'Claude Code 2.1.332 (CLI і розширення VS Code OSS), typescript 5.6.3 через npx'
  state: stale
---

# Run Map

Команди перевірки й тестів кожного мода: що запускати і скільки це триває. Запускати з кореня репозиторію.

## Applicability Boundary

- **when_to_use:** перед першим запуском тестів чи перевірки типів у фазі implement, test, fix, verify мода з `mods/`.
- **when_not:** живі сценарії хоста (окремий `claude --debug`, GNU screen, stream-json) — `CLAUDE.md` § Live testing; пастки хоста — `claude-code/plugin-hooks.md`.
- **version_or_context_scope:** Claude Code 2.1.332 (установлений хост 2.1.333 — не перезвірено, `state: stale`); мод працює як керований плагін (маркетплейс `claudemods`), тож `--plugin-dir` хост відкидає і тека типів `.claude-plugin/types/` не з'являється.
- **promotion scope:** `established` — `mods/visual` у фазах 1–15 PL_VIS і 1–11 PL_SESS; `mods/context-editor` — рядок з 2026-12-03 (задача summary-limit), решта його команд — у `CLAUDE.md` § Commands.

## Карта

| module | check | build | test | full | off | time |
|--------|-------|-------|------|------|-----|------|
| `mods/visual` | `npx -y -p typescript@5.6.3 tsc -p <tsconfig>` (тимчасовий, нижче) | — (хост вантажить `.ts`/`.tsx` сам) | набір задачі: тимчасова тека з `hooks/`, `.claude-plugin/`, `tests/fakehost.ts` і файлами тестів набору → `claude plugin test <тека>` (runner фільтра файлів не має; див. «Набір тестів задачі» нижче); повний `claude plugin test mods/visual` — лише verify чи прохання розробника | `claude plugin validate mods/visual` + test + check | — | check 9,3 с, test 22,9 с (220 тестів, 30 файлів), набір задачі (5 файлів `session.*`, 23 тести) 3,7 с, validate 9,9 с — 2026-12-09 (map-tab); check 14,6 с, test 35,4 с (213 тестів, 28 файлів, load ≈ 2,8) — 2026-12-07 (map-block); check 12,8 с, test 36,9 с (209 тестів, 28 файлів, load ≈ 3) — 2026-12-07; check 13 с — 2026-12-03; test 38 с (192 тести, 25 файлів, load ≈ 2,4) і 54 с (load ≈ 3,2) — 2026-12-03; вузький прогін у тимчасовій теці (`hooks/` + `tests/fakehost.ts` + 4 файли `session.*`, 14 тестів) — 5,9 с; раніше: test 8–14 с на ненавантаженій машині (171 тест, 23 файли після фази 12 PL_SESS — 16,5 с при load ≈ 2; 170 тестів, 23 файли після фази 16 PL_VIS — 35,3 с при load ≈ 4,7–8,8, без падінь (раніший прогін при load ≈ 7 — 1 падіння межі часу картки, файл картки окремо 4/4); 166 тестів, 22 файли після фази 15 PL_VIS — під load ≈ 12 від чужих процесів 2 хв і 13 падінь меж часу, файл картки окремо 4/4; 159 тестів, 22 файли, 14,8 с при load ≈ 0,6 у фазі 11 PL_SESS; 158 тестів, 22 файли, 14,1 с при load ≈ 1,2 після фази 10 PL_SESS; 155 тестів, 21 файл, 13,9 с при load ≈ 0,3 після фази 9; 152 тести, 20 файлів, 13 с після фази 8; 151 тест, 19 файлів, 12,7 с після фази 7; 148 тестів, 18 файлів, 11,3 с при load ≈ 0,5 після фази 6; 146 тестів, 17 файлів, 10,5 с при load ≈ 0,7 після фази 5 (16 с при load ≈ 2,9; файли частини `session.*` окремо — 2–4 с у тимчасовій теці); найдовші — `layout.test.ts`, `pane.test.tsx`, `card.test.tsx`, `stream.test.ts`); validate 10 с — 2026-12-01 |
| `mods/context-editor` | той самий тимчасовий `tsconfig.json` з `include` `<repo>/mods/context-editor/hooks` і `…/tests` (без `jsx*`) | — | один чи кілька файлів: тимчасова тека з `hooks/`, `tests/*-fixtures.ts` (тести їх імпортують) і потрібними `tests/<name>.test.ts`, тоді `claude plugin test <тека>`; увесь мод — `claude plugin test mods/context-editor` | `claude plugin validate mods/context-editor` + `sh mods/context-editor/tests/skill-limits.sh` | — | увесь мод 1262 тести, 42 файли — 16 с; 5 файлів (`environment`, `envrefresh`, `envcollect`, `flush`, `cleanup`) — 117 тестів, < 1 с; tsc ≈ 10 с (тимчасовий tsconfig над bundled types, CLAUDE.md § Commands) — 2026-12-06; живий сеанс stream-json `env-live/drive.py <name> skill,env,waitlog` — 36 с, ≈ $0.28 — 2026-12-06; раніше: 5 файлів (`capabilities`, `defer`, `edits`, `boundary`, `queue`), 205 тестів — 4 с; validate ≈ 10 с; tsc ≈ 30 с — 2026-12-03 |
| `mods/named-values` | той самий тимчасовий `tsconfig.json` (strict) з `include` `<repo>/mods/named-values/hooks` і `…/tests` (без `jsx*`); мод установлено в області user, тож теки типів `.claude-plugin/types/` немає: `files` — типи хоста, які `python3.14 -I .dev_flow/cache/live-test/host-types/extract_dts.py <claude> <out.d.ts>` дістає з виконуваного файла (2.1.347 не має `bundled-skills`) | — | увесь мод: `claude plugin test mods/named-values` (15 файлів); набір задачі — тимчасова тека: `.claude-plugin/` без `types/`, `hooks/`, `tests/hook-fixtures.ts`, `tests/fs-fixtures.ts` і вибрані `*.test.ts`; живий прогін шаблонів — `.dev_flow/cache/live-test/named-values-templates/verify13.py A|B <мітка>` (stream-json, sonnet; `clean <мітка>` прибирає свої файли); зміна в `texts.ts`, `space.ts` чи `resolve.ts` доходить майже до всіх файлів — тоді набір задачі і є весь мод | `claude plugin validate mods/named-values` (попередження ICON_MISSING, як в інших модів) + test + check | — | test ≈ 2 с (177 тестів, 15 файлів), validate ≈ 10 с, `skill-check.sh` < 1 с, живий прогін 31–37 с — 2026-12-17 (PL_NVAL фаза 13) |
| `mods/next-steps` | той самий тимчасовий `tsconfig.json` (strict) з `include` `<repo>/mods/next-steps/hooks` і `…/tests` (без `jsx*`); `files` — типи хоста з `extract_dts.py` (2.1.347), як у `named-values`, але `lib: ["es2023"]` (`findLast` в `builtins`); теки `.claude-plugin/types/` немає — мод ще не завантажувався | — | увесь мод: `claude plugin test mods/next-steps` (усі тести мода — тести задачі; окремий файл — тимчасова тека з `hooks/` і вибраними `*.test.ts`; `tests/run.ts` — драйвер інтерпретатора над підробним портом, його беруть `interp` і `builtins`; `tests/steps.ts` — драйвер над викликами й підсумками мода, його беруть `calls` і `settle`; `tests/host.ts` — підробний хост (HostPort) і драйвер порядку подій плану, його беруть тести хуків `run`, `permission`, `step`, `receipt`, `stops`, `invariants`; `texts` — опис інструмента) | `claude plugin validate mods/next-steps` (ICON_MISSING, як в інших модів) + test + `sh mods/next-steps/tests/skill-check.sh` (навичка: межі, повне ім'я інструмента, межі за константами, словник прикладів; потребує `python3`) + check | — | test ≈ 5,8 с (107 тестів, 15 файлів; тест зрізу в `interp` міряє справжній годинник, ≈ 0,35 с; тест зрізу в `run` — робота до SLICE_OPS на сталому годиннику підробного хоста, ≈ 1,4 с), tsc ≈ 3 с, validate ≈ 10 с, skill-check ≈ 0,1 с — 2026-12-19 (PL_NEXT фаза 7) |

## Як

- **tsconfig для перевірки типів.** Глобального `tsc` немає, тека типів мода не з'являється (керований плагін). Покласти в робочу теку сесії `tsconfig.json`:
  ```json
  {
    "compilerOptions": {
      "target": "es2023", "lib": ["es2023"], "types": [],
      "module": "esnext", "moduleResolution": "bundler",
      "strict": true, "noUncheckedIndexedAccess": true,
      "noEmit": true, "skipLibCheck": true,
      "jsx": "react", "jsxFactory": "h", "jsxFragmentFactory": "Fragment"
    },
    "files": ["<типи хоста>"],
    "include": ["<repo>/mods/visual/hooks", "<repo>/mods/visual/tests"]
  }
  ```
  Типи хоста: `ls -d /tmp/claude-$(id -u)/bundled-skills/*/*/plugin-authoring/types/claude-code.d.ts` — найновіша версія. Після перезавантаження машини теки немає: її розпаковує відкриття навички `plugin-authoring` (інструмент Skill); не писати в `~/.claude/dev-mods` — це викликає запит на ввімкнення модів (2026-12-09). `jsx*` потрібні для `.tsx` (класична фабрика `h`): ім'я змінної `h` чи `Fragment` у модулі `.tsx` затіняє фабрику, і `tsc` цього не ловить (plugin-hooks 107).
- **Один тестовий файл.** `claude plugin test` бере лише теку: тимчасова тека з `.claude-plugin/plugin.json`, `hooks/` мода і `tests/` з одним файлом.
- **Нове дерево `ui.render`.** Перш ніж просити `/reload-plugins`, змонтувати його тестом `$.ui.mount({ plugin, surface: 'vscode', component, requestId, props: {}, viewport })` у тимчасовій теці — тест друкує причину відмови хоста (plugin-hooks 107).
- **Фікстури OpenUI.** `python3 -I mods/visual/tests/fixtures/make_fixtures.py` перегенеровує `tests/fixtures/openui.ts` з клону `ext_repos/openui` (git його ігнорує; коміт `bb01b38f`); вихід має бути байт-у-байт тим самим, доки клон не оновлено.
- **Сторінка сесії поза сесією.** `sh .dev_flow/cache/live-test/sess-p12/preview.sh` (~30 с, без моделі): модулі `hooks/session/` у CommonJS малюють типовий макет зі зразкового стану (операції ведучого), справжній `page/server.py` віддає знімок, Chromium через DevTools робить знімки робочого режиму, смуги уваги, презентації, темної теми й вікна 600 px; висоти сторінки — в `out/preview/shots.json`. Свій сценарій без правки драйвера: `tsc -p tsconfig.preview.json` у теці драйвера, копія `preview.cjs` у робочу теку сесії з абсолютним шляхом `out/js/hooks` і зміненим станом, тоді `node <копія> <out>` і `node shots.mjs <out>` (2026-12-07, ~40 с). `chromium --screenshot` на сторінці не завершується (відкритий потік подій) — лише DevTools. З кліками по сторінці (вкладки, вузли карти, сусіди в інформаційній панелі): `.dev_flow/cache/live-test/sess-p18/` — `node preview18.cjs <out> && node shots18.mjs <out>`, ~1 хв (2026-12-09).
- **Малюнки поза хостом.** `sh .dev_flow/cache/live-test/vis-layout/dump.sh` (~15 с): `tsc` 5.6.3 компілює модулі нотації й малювання в CommonJS (CommonJS знаходить імпорти без розширення), `node` малює описи проби в `out/svg/*.svg` і `.alt.md`, `rsvg-convert` — PNG; код виходу 1, коли `rsvg-convert` відмовив. `npx` нового пакета (esbuild) дозволи сесії не пропускають. Пари «мод — модель» для планки §05_05: `sh .dev_flow/cache/live-test/vis-layout/preview.sh` (dump.sh, SVG моделі `vis-notation-probe/out/<task>.svg.opus.1.svg` → PNG, `magick` поруч) → `out/pairs/{flow,arch,seq,chart}.png`.
- **Живі сценарії next-steps (важкі, sonnet, платні).** `python3 -I .dev_flow/cache/live-test/next-steps-live/ns_live.py <name> <scenario> <робоча тека поза репозиторієм>` — один stream-json прогін справжнього мода через `--plugin-dir` (≈ 8–15 с і ≈ $0,13 на сценарій; s7 з кроком 75 с ≈ 85 с; субагент і `workflow()` ≈ $0,3–0,6); `term_live.py <name> t1|t2|t3 <тека>` — термінал під GNU screen з `--permission-mode default` (≈ 30–75 с). Окрема команда `sleep N` у кроці хост блокує до перевірки дозволу — довгий крок через `python3 -c 'import time; time.sleep(N)'` (PL_NEXT фаза 8, 2026-12-19).
- **Проби часу й мутацій поза тестами.** Модулі, скомпільовані `dump.sh` у CommonJS (`.dev_flow/cache/live-test/vis-layout/out/js/`), `require` з `node`-скрипта в робочій теці сесії: заміри `process.hrtime.bigint()` навколо `validate(parse(src), VOCAB_V1)` і `draw(tree)`, без `claude plugin test` (фільтра немає, а таймінг тестів містить запуск хоста). Знімок рецензії — та сама компіляція з тимчасовим `tsconfig` (`module: commonjs`, `outDir` у робочій теці).
- **Модуль поза хостом.** `node --experimental-strip-types` відкидає параметри-властивості TypeScript (`parse.ts`), тож модулі мода запускати через `claude plugin test`, не через `node`.
- **Вивід тестів.** `claude plugin test` пише `console.log` тестів у stderr, не в stdout.
- **Усі файли тестів «the file did not load — vocabulary: description of <Name>».** Опис компонента в `hooks/notation/vocab.ts` довший за `MAX_DESCRIPTION` (90 символів) чи має перенос рядка: модуль словника кидає виняток на завантаженні, і жоден файл тестів не вантажиться (2026-12-07).
- **Навичка мода.** `sh mods/visual/tests/skill-check.sh` — межі й назви компонентів навички `visual:picture-design` (SP_VIS §02_19), менше секунди; запускати після кожної правки `skills/picture-design/SKILL.md` або словника (фаза 14 PL_VIS, 2026-12-01).
- **Набір тестів задачі — типовий прогін** (розробник, 2026-12-07: «Для чого ти запускаєш всі тести мода, а не лише ті, що стосуються зміненого функціоналу?»). Файли тестів, що імпортують змінені модулі: `grep -lE "hooks/(<модулі>)'" mods/visual/tests/*.ts mods/visual/tests/*.tsx`; коли зміна модуля — лише нові константи, типи чи необов'язкові поля, набір звужено до файлів, чия поведінка змінилась. Тимчасова тека в scratchpad: `hooks/`, `.claude-plugin/`, `tests/fakehost.ts` і вибрані файли (у zsh цієї машини `cp` — псевдонім `cp -i`: копія поверх наявного файлу чекає відповіді й вішає фоновий прогін — `\cp -f` або нова тека; `PIPESTATUS` у zsh немає — код виходу окремим `; echo $?`); `claude plugin test <тека>` — 2 файли `session.*` (11 тестів) за 7,3 с проти 68 с повного прогону під навантаженням (задача page-width-type). Повний прогін — лише на прохання розробника або коли зміна досягає більшості модулів.
- **Навантаження машини.** Тести з таймаутом раннера 5 с (картка, панель, «stream equals batch at every split: probe flow») і з межею часу 1 с («reads that place nothing count too…») під load average > 5 на 4 ядрах падають, щоразу різні, а прогін триває 20–30 с замість 8–14 (фаза 13 PL_VIS, 2026-11-30). Перш ніж шукати регресію — `uptime`; якщо навантаження високе, порівняти з базою: `git archive HEAD mods/visual | tar -x -C <тека>` і `claude plugin test <тека>/mods/visual` одразу поруч, або заміряти ту саму роботу поза хостом (модулі в CommonJS, як «Проби часу» вище).
- **Підвішений тест.** Прогін без кінця `claude plugin test` сам не обриває — лише таймаут виконавця (120 с).

## Check

Команда з карти завершилась з кодом 0 на поточному дереві; час у колонці `time` — з останнього такого запуску.
