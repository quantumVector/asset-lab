# REVIEW-005-R6 · История заключений и бинарные вложения

**APPROVED · 14/14 PASS.** 17 декабря 2026, Тбилиси. Codex, Independent Technical Reviewer, сеанс R005-R6. В реализации и исправлениях не участвовал. [R005-08](REVIEW-005-R5.md#r005-08--p1--повторный-раунд-прерывается-на-png-в-истории) закрыто, R005-01–07 остаются закрыты. Возвратов и оснований для остановки нет. Решение об утверждении TASK-005 остаётся за пользователем.

## Область и основания переноса

Корень по Git — `~/Projects/asset-lab`, ветка `feat/asset-production-pipeline`. База `22e10c4a1ea2eaf620461e11b331a849688ec763`, проверен `5329d7c48ce0515616cebd43cc05b8bfb0cf14e9`. STANDARD по [протоколу](../REVIEW_PROTOCOL.md). В `git diff 22e10c4 5329d7c` ровно пять путей. [bundle.ts](../../packages/asset-pipeline/bundle.ts) меняет лимит вывода Git для show и cat-file blob, [verdict.ts](../../packages/asset-pipeline/verdict.ts) отбирает исторические файлы для разбора. Остальное — четыре регрессии в [bundle.test.ts](../../tests/bundle.test.ts), [FIX-05](../tasks/TASK-005-FIX-05.md) и [статус](../STATUS.md). Проверены обе стороны описи work/fix-005-05/hashes и хеш cli.json по передаче. Цепочка влияния — чтение Git → история и привязки → journal → CLI. Изменение локально, измерители прежние.

D = `work/review-005-r6/`, B = `work/review-005-r5/`, R = `work/pipeline/be74ba97-bf9d-4de0-a0a7-059cdaea8fd2/`. Перенос в таблице означает [независимый FULL R05 на afa1655](REVIEW-005-R5.md#матрица-r05). До базы добавлен только отчёт R05. Сверены B/code.sha256 с Git, шесть GLB по B/fixtures.sha256, [матрица](../tasks/TASK-005.md#матрица-до-реализации), зависимости, схемы, проверка комплекта вне bindings, анализатор, адаптер, рецепт и условия съёмки. Для этих проверок входы, методы и область прежние. D/cli.py, compare.py и audit.py подтвердили [закреплённый SHA-256 B/summary.json](REVIEW-005-R5.md#воспроизведение-и-передача), все пять proof.sha256, 1 134/1 134 выхода replay и оба хеша каждой пары. Диагностические логи R05 проверены по содержимому и сводке. Повторный рендер и запуск Blender не требовались.

## Матрица R06

| ID | Итог | Новые доказательства R06 | Перенос из R05 |
|---|---|---|---|
| 01 | PASS | D/types.log, tests.log, код 0, 117/117 без пропусков за 11,635 с. UI отсутствует | B/frozen-system.log, установка по прежнему lockfile |
| 02 | PASS | — | B/contracts.json 55, counts 14, ind-counts 196, bounds 23, обе схемы |
| 03 | PASS | — | B/audit.log, contracts.json, R/bundle.json, состав, пути, ссылки и подмены |
| 04 | PASS | D/cli.json, binary.log, own-history.json, tests.log, оба перехода и отказы ниже | Прежний FAIL пересмотрен |
| 05 | PASS | — | B/geometry.json, 66 случаев, включая 14 сумм и 14 отказов |
| 06 | PASS | — | B/edges.json, extra.json, geometry.json, cli.json, INVALID и UNSUPPORTED, вырождения 2/1 |
| 07 | PASS | — | B/r004.json, geometry.json, axes.json, fresh.json, сцены 2/4/2, 5460/8828 и 5460 |
| 08 | PASS | — | R/glb.json и bundle.json → metrics, 1 545 884 байта, 8030 POSITION, 5460/5460, материалы и карты |
| 09 | PASS | — | R/export.json, import.json, controls.json, B/mesh.log, геометрия, UV, нормали и виды |
| 10 | PASS | — | R/reproduce.json, optimization.json, recipe.json, B/comparison.json, 6/6, выигрыш 30,33% |
| 11 | PASS | — | R/pairs.json, frames.json, B/reuse.json, восемь групп, 785 совпадений по пикселям, 678 по байтам |
| 12 | PASS | D/cli.json, 15/15 ожидаемых исходов, причины и SKIP по ID | R/report.json, успех 12/12, B/cli.json и absent.json вне исправления |
| 13 | PASS | D/before = D/after = B/before, diff проверен | — |
| 14 | PASS | Проверены передача FIX-05, команды, описи, ограничения и PROCESS-001 | — |

## R005-08 и регрессии

В копиях B/paired.json и resolved.json на базе PNG в docs/reviews/ вызвал ошибку UTF-8 на journal без journal.json при PASS → FAIL и FAIL → PASS с CLOSED. ID запусков `913675cf-9237-4a2a-9a8f-1d7378f6eb4e` и `0e8dd2df-f149-4844-a5d1-fb9921e38e17`. Контроли docs/figures/ прошли journal. SHA-256 PNG проверен из коммита R01, в R02 подтверждены наличие в первом случае и удаление во втором.

На 5329d7c все восемь комбинаций раунда, перехода и каталога дали ожидаемый latest.Technical. В частности, `8ec34301-0496-4f2f-b87f-c62ad0a6f4a9` дал FAIL, `5097bde8-2e29-4058-a5be-aeb311daf90b` дал PASS. Обе подмены SHA-256 PNG остановлены на journal. На v001 запуск `2c90b760-1395-49fb-a73b-c966419b45ae` дал равный R/journal.json по данным результат, четыре критерия и 18 доказательств.

D/binary.mjs, 4/4. Удалённое вложение bytes.md размером 2 097 168 байт с меткой assetlab-review прошло проверку, подмена хеша отклонена. Усечённый UTF-8 при верном хеше отклонён и в последнем, и в предыдущем событии. Фильтр применяется только к поиску старых блоков. Отчёт события всегда проходит строгий декодер. Git читает содержимое целиком, потребление памяти зависит от размера. В черновой пробе D/probe.log отсутствовало объявление items, исправлен только локальный сценарий и использован новый репозиторий.

R005-01 подтверждено. D/history.mjs, 8/8 с явным ожиданием PASS после PNG. Перестановка замечаний в перенесённом решении отклонена, содержательная правка принята. Автотесты также покрыли удалённый блок без расширения с BOM, CR и тильдами, влитую ветку, повтор blob и конфликтующие объявления.

## Воспроизведение и PROCESS-001

macOS 27.0.1, Node 26.11.1, pnpm 12.10.1, Python 3.12.16. Из корня на проверенной ревизии использовать новую папку D под work/, перенести fixture.ts, history.mjs, binary.mjs, cli.py, compare.py, audit.py с заменой пути R06. B и R оставить прежними. Команды и коды в D/steps.log.

1. Выполнить `sh work/review-005-r5/inventory.sh > "$D/before"`, `mkdir "$D/base"`, `git archive 22e10c4 packages tools/pipeline package.json | tar -x -C "$D/base"`.
2. Выполнить `pnpm run check`, `pnpm test`, `node "$D/history.mjs"`, `node "$D/binary.mjs"`, `python3.12 "$D/cli.py"`, `python3.12 "$D/compare.py"`, `python3.12 "$D/audit.py"`. Ожидается код 0 каждого сценария. Аргументы CLI в D/cli.log, BLENDER пуст.
3. Повторить опись в D/after и сравнить через cmp. D/cli.json содержит ID, пути report.json, коды, статусы и пропуски, SHA-256 `16fd69013a5da4d82efdcf07f9f0001ea0872eedf4beffdd3470e24b702e3b10`. База 20/44 шагов, PASS/FAIL/SKIP 16/4/24 за 562 мс. Исправление 62/122, 51/11/60 за 1416 мс. Все CLI вернули 1, на каждой ревизии два отказа journal, остальные на export без Blender. unchanged прошёл везде.

**Ассет** D-20261214-01-wooden-crate-a-v001, D1.2. [Хеши R05](REVIEW-005-R5.md#область-и-входы) совпали, 31 файл, 8 428 526 байт и журнал. Опись `e36e199d22c1fb71669adb998e395277d59e0d398f342ca737ef6e3e66e57246`, asset.json `1051cc65fe1e4f2c9d6f02b8f6dcfd1624a1429a301a9bcf79564c61a58c97c5`, GLB `31a2b71eafaf73784ff1c6d8f040bb7b197542f276c5a264265ebb410513da16`. По [таблице переходов](../QUALITY_GATES.md#переходы-и-повторная-приёмка) комплект, критерии и сборка прежние. IN_REVIEW, Technical PENDING по R004-T01, Artistic PASS, Web PENDING до стенда. Публикация не разрешена.

**PROCESS-001** · STANDARD, один сеанс, пять критериев повторно в области diff. От первой отметки сверки входов 20:13:20 UTC до оформления передачи 165 с без commit и push. Источники — системные часы, D/steps.log и журнал сеанса. Изображений передано 0. Обращения, весь ввод, кэшированный и некэшированный ввод, вывод, обработанные токены и максимум контекста — нет данных. FULL R05 отличается по объёму, экономия не установлена.
