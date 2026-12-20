# Состояние AssetLab

**20 декабря 2026 · DESIGN-001 и DESIGN-001-FIX-01 — APPROVED · TASK-007 и FIX-01–03 — APPROVED · TASK-008 и FIX-01–03 — APPROVED · TASK-005 и TASK-005-FIX-01–05 — APPROVED · TASK-006 — APPROVED**

Пользователь утвердил [завершение производства](tasks/TASK-003.md#approval-003) и [результаты независимого ревью](tasks/TASK-004.md#approval-004). Ассет `wooden-crate-a/v001` остаётся **IN_REVIEW**. Модель не утверждена, публикация не разрешена.

## PROCESS-001

**APPROVED** · Пользователь утвердил [протокол ревью](REVIEW_PROTOCOL.md) и [решение D07](DECISIONS.md#принятые-принципы) по [REVIEW-PROCESS-001](reviews/REVIEW-PROCESS-001.md). [RP001-01 закрыто](tasks/PROCESS-001.md#approval-process-001). Команда `git diff --name-only 5741aef 288f5cc` воспроизводит пять проверенных путей. Экономия пока не измерена.

## Рабочая копия

14 декабря 2026 года после [TASK-004](tasks/TASK-004.md) рабочие материалы и журнал перенесены в `~/Projects/asset-lab`. При переносе сверены SHA-256 всех 1 979 файлов. Упоминания двух рабочих копий в карточке ревью относятся к периоду до переноса. В `~/Documents/ChatGPT/asset-lab` осталась резервная копия на дату переноса.

В основной копии локально хранятся материалы стадий A–D в `work/wooden-crate-a/`, неизменяемая версия в `catalog/wooden-crate-a/v001/` и действующий журнал `catalog/acceptance.json`. Эти файлы не загружаются через Git.

## Текущая передача

**[TASK-019 · Принятие внешнего вида владельцем](tasks/TASK-019.md) · APPROVED.** Решение об облике записывается независимо от Technical и Web. FAIL или PENDING в этих направлениях блокируют утверждение и выпуск. [R019-01 закрыто](reviews/TASK-019-R01.md#решение-владельца-и-перепроверка).

**[TASK-018 · Мельница шести ветров](tasks/TASK-018.md) · PUBLISHED.** Владелец подтвердил права на выпуск `windmill-a/v001` A3 в текущем виде. Для сборки `726ba2d261b1` использована исходная техническая самопроверка 11/11 PASS, целевая проверка W1–W2 в Chrome прошла. Cloudflare Version ID `b1ce4577-247c-41f6-8ae5-c6a79d87a5a8`. Smoke-test сверил 11 файлов и 11 закрытых путей. Прежние три комплекта сохранены в публичной выдаче. Решение и выпуск закреплены в локальном журнале. [AssetLab](https://assetlab.payned.workers.dev).

**[TASK-017](tasks/TASK-017.md#проверки-и-выпуск) · APPROVED · PUBLISHED.** Сборка `726ba2d261b1` опубликована после целевых проверок WEB-03. Состав `wooden-crate-a/v002`, `flowering-bush-a/v003` и `azure-bush-a/v002` сохранён. [AssetLab](https://assetlab.payned.workers.dev).

**[TASK-015](tasks/TASK-015.md#приёмка-и-публикация) · APPROVED · PUBLISHED.** На сборке `61a513b16160` опубликованы `wooden-crate-a/v002`, `flowering-bush-a/v003` и `azure-bush-a/v002`. Для каждого комплекта подтверждены три PASS и записаны утверждение, разрешение и событие публикации. Smoke-тест подтвердил весь состав и хеши GLB и PNG. [AssetLab](https://assetlab.payned.workers.dev).

[TASK-012 · Лазурный куст](tasks/TASK-012.md#ревью-r01) — **AWAITING_WEB** для `azure-bush-a/v001` A5 по [REVIEW-012](reviews/REVIEW-012.md). Technical и Artistic **PASS**, Web **PENDING**. Открыты две рекомендации P3 к форме листвы и перекрытиям венчиков.

[TASK-011 · Цветущий куст](tasks/TASK-011.md#review-011) — **CHANGES_REQUIRED** для `flowering-bush-a/v001` A2 по [REVIEW-011](reviews/REVIEW-011.md). Technical и Web **PASS**, Artistic **FAIL**. Открыто R011-A01 (P1) по объёму кроны и естественности листвы. Решение об утверждении и разрешение на публикацию отсутствуют.

[TASK-011-FIX-01](tasks/TASK-011-FIX-01.md#повторное-ревью-r02) — **AWAITING_WEB** для `flowering-bush-a/v002` A3 по [R02](reviews/REVIEW-011-R02.md). Technical и Artistic **PASS**, R011-A01 закрыто для v002. R011-A02 остаётся рекомендацией P3. Web **PENDING**.

**[TASK-016](tasks/TASK-016.md#approval-016) · APPROVED.** 20 декабря 2026 пользователь утвердил четыре скилла AssetLab и WEB-03 для следующих выпусков. Действующий публичный выпуск сохраняется.

Пользователь утвердил [TASK-005 и пять исправлений](tasks/TASK-005.md#approval-005). [REVIEW-005-R6](reviews/REVIEW-005-R6.md) подтвердил 14/14 критериев на `5329d7c`. R005-01–08 закрыты.

Пользователь утвердил [TASK-006](tasks/TASK-006.md#approval-006) по итогам [REVIEW-006](reviews/REVIEW-006.md) на `957561b` (FULL, 11/11 PASS). Реализация `ceaa2b8` в `feat/web-platform-foundation`, [инструкция и матрица](WEB.md). Сборка `f0f012d451ad` содержит пустой публичный индекс. Самопроверка включает 117 тестов производства, 26 Vitest и 10 Playwright.

Пользователь утвердил [DESIGN-001](tasks/DESIGN-001.md#approval-design-001) и [DESIGN-001-FIX-01](tasks/DESIGN-001-FIX-01.md#approval-design-001). [R02](reviews/DESIGN-001-R02.md) (`9f67f5a`) подтвердило 5/5 PASS на `aee1b93`. D001-01 закрыто. Для веб-интерфейса действует [D08 · Developer Minimalism](DECISIONS.md#принятые-принципы).

## TASK-007

**APPROVED** · 17 декабря пользователь утвердил [TASK-007](tasks/TASK-007.md#approval-007), [FIX-01](tasks/TASK-007-FIX-01.md#approval-007), [FIX-02](tasks/TASK-007-FIX-02.md#approval-007) и [FIX-03](tasks/TASK-007-FIX-03.md#approval-007). [REVIEW-007-R02](reviews/REVIEW-007-R02.md) (`dea2866`) подтвердило 10/10 PASS на `fbfb64f`. Сборка `98b82e66fcf5`, PerspectiveCamera 30°, публичный индекс пуст.

U007-01, U007-02, R007-01 и R007-02 закрыты. Подтверждены два физических нажатия Escape, отсутствие горизонтального сдвига и ширина силуэтов 256 и 96 px.

## TASK-008

**APPROVED** · 20 декабря пользователь утвердил [TASK-008](tasks/TASK-008.md#approval-008), [FIX-01](tasks/TASK-008-FIX-01.md#approval-008), [FIX-02](tasks/TASK-008-FIX-02.md#approval-008) и [FIX-03](tasks/TASK-008-FIX-03.md#approval-008). [REVIEW-008-R04](reviews/REVIEW-008-R04.md) (`653bf59`) подтвердило 9/9 PASS на `6c6df58`. R008-01–03 закрыты. R008-04 и наблюдение о быстром повторном Enter отложены.

Ветка `feat/asset-gallery`, сборка `2b66d5f52990`. Локальная выдача содержит v001, демо — 500 записей. Публичный индекс пуст. Для v001 сохраняются **IN_REVIEW**, Artistic **PASS**, Technical **PENDING** (R004-T01) и Web Compatibility Gate **PENDING**. Условия Web определяет [WEB-02](WEB_QUALITY_GATE.md). Целевой ID в журнале не назначен. [Порядок запуска](WEB.md#task-008--галерея).

## Передача ассета

### TASK-009

[APPROVAL-009](tasks/TASK-009.md#approval-009) · TASK-009 и `wooden-crate-a/v002` **APPROVED** по [REVIEW-009](reviews/REVIEW-009.md) (7/7) и [REVIEW-009-WEB R03](reviews/REVIEW-009-R03-WEB.md) (6/6 на `fe6c5d1b47f2`). Technical, Artistic и Web **PASS**; R004-T01 и R003C-02 закрыты для v002. Пользователь отдельно разрешил выпуск GLB и PNG-превью в портфолио AssetLab с атрибуцией. Публичный отбор содержит только v002. Выпуск подтверждён в [TASK-010](tasks/TASK-010.md#первый-публичный-выпуск).

### TASK-010

**APPROVED** · Пользователь утвердил [TASK-010 и FIX-01](tasks/TASK-010.md#approval-010) по [REVIEW-010-R02](reviews/REVIEW-010-R02.md), 5/5 PASS. R010-01 закрыто. Отдельно разрешено первое размещение утверждённой сборки `fe6c5d1b47f2` в Cloudflare Workers Free / Static Assets. [AssetLab](https://assetlab.payned.workers.dev) доступен публично. Smoke-test прошёл, событие `PUBLICATION` зарегистрировано. [Доказательства выпуска](tasks/TASK-010.md#первый-публичный-выпуск).

### История v001

[Семенная почта · TASK-003](tasks/TASK-003.md#передача-d12) — первая локальная версия `wooden-crate-a/v001`, ревизия D1.2 в ветке `feat/wooden-crate-a`. Рабочие материалы в `work/wooden-crate-a/finalization/`. [Отчёт D](tasks/TASK-003-D.md) содержит [26 критериев](tasks/TASK-003-D.md#матрица-самопроверки), измерения шести вариантов, хеши и порядок повтора. Владение снято.

Редактируемый мастер C3 сохранён. После объединения по материалам и перепаковки PNG GLB занимает 1 545 884 байта, экономия 30,33%. Два меша и два примитива, 5 460 треугольников. SHA-256 GLB `31a2b71eafaf73784ff1c6d8f040bb7b197542f276c5a264265ebb410513da16`, манифеста `1051cc65fe1e4f2c9d6f02b8f6dcfd1624a1429a301a9bcf79564c61a58c97c5`.

Независимое ревью [TASK-004](tasks/TASK-004.md#передача-orchestrator) в `27e41d6` подтвердило 26/26 критериев стадии D для `09f3df1`. [Artistic](reviews/REVIEW-004-ARTISTIC.md) — PASS, [Technical](reviews/REVIEW-004-TECHNICAL.md) — PENDING до решения пользователя об условиях распространения (R004-T01). Web — PENDING до проверки галереи и согласованных устройств.

**[V001-01 закрыто](tasks/PROCESS-001.md#сверка-v001-01) 14 декабря.** Оба подтверждённых файла Finder перемещены в локальный карантин вне `catalog/`. Независимая сверка подтвердила 31/31 путей и SHA-256 по исходной описи, 8 428 526 байт и неизменность журнала. Зарегистрированные данные и критерии прежние.

**[V001-02 закрыто](reviews/REVIEW-005-R3.md#область-и-входы) 14 декабря.** Независимый R03 подтвердил [восстановление состава](tasks/TASK-005-FIX-02.md#v001-02) и карантин двух файлов Finder. Повторная сверка в FIX-03 подтвердила прежние 31/31 файлов, 8 428 526 байт и неизменность журнала.

## Утверждённые входы

14 декабря 2026 года пользователь утвердил [художественный оригинал C3](tasks/TASK-003-C.md) по [REVIEW-003-C](reviews/REVIEW-003-C.md), коммит `de4f185`, 25/25 PASS. [APPROVAL-003-C](tasks/TASK-003.md#approval-003-c) разрешает стадию D и локальную передачу. R003B-02–04 и R003C-01–02 проверены исполнителем в доступном окружении. Для R003C-02 выполнены [контроль просмотрщика](tasks/TASK-007.md#сравнение-с-blender) и [переход из галереи](tasks/TASK-008.md#web--pending). Для v002 сквозная проверка закрыта по WEB-02. [R03](reviews/REVIEW-009-R03-WEB.md#результаты-web-02).

13 декабря 2026 года пользователь утвердил геометрию B1 по [REVIEW-003-B](reviews/REVIEW-003-B.md), коммит `571f418`, 20/20 PASS. [APPROVAL-003-B](tasks/TASK-003.md#approval-003-b) разрешает стадию C. Приняты четыре рекомендации P3. R003B-01 проверена исполнителем, R003B-02–04 переданы на D. [B1 и её свидетельства](tasks/TASK-003-B.md) сохранены.

Пользователь утвердил блокинг A1 по [REVIEW-003-A](reviews/REVIEW-003-A.md), коммит `5cc91ff`, 16/16 PASS. [APPROVAL-003-A](tasks/TASK-003.md#approval-003-a) разрешает детализацию B. Обе рекомендации P3 приняты к учёту. [Исходник A1 и его свидетельства](tasks/TASK-003-A.md) сохранены без изменений.

Пользователь утвердил [Art Bible](art-direction/ART_BIBLE.md), [14 референсов](art-direction/REFERENCES.md), [руководство по материалам](art-direction/MATERIAL_GUIDE.md), [условия съёмки](art-direction/ASSET_PRESENTATION.md) и [бриф «Семенная почта»](art-direction/briefs/WOODEN_CRATE.md). В [APPROVAL-002](tasks/TASK-002.md#approval-002) указаны проверенная ревизия и решение по итогам [REVIEW-002](reviews/REVIEW-002.md). Все 16 критериев выполнены, блокирующих замечаний нет.

Для TASK-003 приняты к учёту [четыре рекомендации P3 из REVIEW-002](tasks/TASK-002.md#входные-данные-для-task-003) (R002-01–R002-04). Исправления и повторное ревью TASK-002 не требуются.

## Основание

Пользователь утвердил TASK-001, [TASK-001-FIX-01](tasks/TASK-001-FIX-01.md) и [TASK-001-FIX-02](tasks/TASK-001-FIX-02.md) по итогам [REVIEW-001-R3](reviews/REVIEW-001-R3.md). Все шесть замечаний закрыты. Решение и проверенная ревизия зафиксированы в [APPROVAL-001](tasks/TASK-001.md#approval-001).

## Подтверждённые этапы

| Этап | Статус по заданию пользователя | Доступные свидетельства |
|---|---|---|
| INFRA-001 | APPROVED · 6/6 PASS | Указан результат, отдельного отчёта в репозитории нет |
| INFRA-002 | APPROVED · 17/17 PASS | [Отчёт с итогом READY](../experiments/infra-002/reports/REPORT.md), [измерения](../experiments/infra-002/reports/verification.json), [сверка и ограничения](ENVIRONMENT.md) |
| TASK-001 | APPROVED | [Первое ревью](reviews/REVIEW-001.md), [закрытие R01-01–R01-05](reviews/REVIEW-001-R2.md), [закрытие R02-01](reviews/REVIEW-001-R3.md) |
| TASK-002 | APPROVED | [REVIEW-002](reviews/REVIEW-002.md) · 16/16 PASS · [APPROVAL-002](tasks/TASK-002.md#approval-002) |
| TASK-003-A | APPROVED · 16/16 PASS | [REVIEW-003-A](reviews/REVIEW-003-A.md) · [APPROVAL-003-A](tasks/TASK-003.md#approval-003-a) |
| TASK-003-B | APPROVED · 20/20 PASS | [REVIEW-003-B](reviews/REVIEW-003-B.md) · [APPROVAL-003-B](tasks/TASK-003.md#approval-003-b) |
| TASK-003-C | APPROVED · 25/25 PASS | [REVIEW-003-C](reviews/REVIEW-003-C.md) · [APPROVAL-003-C](tasks/TASK-003.md#approval-003-c) |
| TASK-003 | APPROVED · D1.2 · 26/26 PASS | [Матрица R01](tasks/TASK-004.md) · [APPROVAL-003](tasks/TASK-003.md#approval-003) |
| TASK-004 | APPROVED | [Заключения R01](tasks/TASK-004.md#передача-orchestrator) · [APPROVAL-004](tasks/TASK-004.md#approval-004) |
| PROCESS-001 | APPROVED | [REVIEW-PROCESS-001](reviews/REVIEW-PROCESS-001.md) · [APPROVAL-PROCESS-001](tasks/PROCESS-001.md#approval-process-001) |
| TASK-005 и TASK-005-FIX-01–05 | APPROVED · 14/14 PASS | [REVIEW-005-R6](reviews/REVIEW-005-R6.md) · [APPROVAL-005](tasks/TASK-005.md#approval-005) |

## Что остаётся открытым

- Для сравнения эффективности PROCESS-001 нет сопоставимых счётчиков токенов.
- Первое размещение v002 на Cloudflare ожидает закрытия [R010-01](reviews/REVIEW-010.md#r010-01--p1--запись-факта-первого-выпуска), утверждения TASK-010 и отдельной команды пользователя. Среди [открытых вопросов](DECISIONS.md#гипотезы-и-вопросы) — объём бинарных данных, лицензирование кода и проверка производительности.
