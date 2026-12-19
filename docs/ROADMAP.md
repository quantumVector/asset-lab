# Дорожная карта

Статусы экспериментов даны по постановке пользователя. [Окружение](ENVIRONMENT.md) показывает доступные свидетельства. [Статус проекта](STATUS.md) содержит текущую точку передачи.

| Этап | Название | Статус | Результат или план этапа |
|---|---|---|---|
| INFRA-001 | MCP Connectivity Test | APPROVED | Связность MCP, 6/6 PASS |
| INFRA-002 | Production Pipeline Test | APPROVED | Локальный цикл производства и повторного импорта, 17/17 PASS |
| TASK-001 | Project Foundation | APPROVED | Структура и документация с обоими исправлениями. [Решение пользователя](tasks/TASK-001.md#approval-001) по итогам [REVIEW-001-R3](reviews/REVIEW-001-R3.md) |
| TASK-002 | Art Direction and Art Bible | APPROVED | Художественное руководство и бриф «Семенная почта». [APPROVAL-002](tasks/TASK-002.md#approval-002) по итогам [REVIEW-002](reviews/REVIEW-002.md) |
| TASK-003 | First Stylized Wooden Crate | APPROVED | [APPROVAL-003](tasks/TASK-003.md#approval-003) · Завершены производство «Семенной почты» D1.2 и локальная передача `wooden-crate-a/v001` |
| TASK-004 | Independent Asset Review | APPROVED | [APPROVAL-004](tasks/TASK-004.md#approval-004) · 26/26 критериев D. Ассет IN_REVIEW, Artistic PASS, Technical PENDING (R004-T01), Web PENDING |
| PROCESS-001 | Agent Context & Token Efficiency | APPROVED | [APPROVAL-PROCESS-001](tasks/PROCESS-001.md#approval-process-001) · Принят протокол ревью и передачи. Эффективность предстоит измерить |
| TASK-005 и TASK-005-FIX-01–05 | Reusable Asset Production Pipeline | APPROVED | [APPROVAL-005](tasks/TASK-005.md#approval-005) · [REVIEW-005-R6](reviews/REVIEW-005-R6.md) · 14/14 PASS · [Критерии этапа](#ожидаемые-результаты-task-005) |
| TASK-006 | Web Platform Technical Foundation | APPROVED | [APPROVAL-006](tasks/TASK-006.md#approval-006) · [REVIEW-006](reviews/REVIEW-006.md) · 11/11 PASS · [Совместимость, стенд и проверка каталога](WEB.md) |
| DESIGN-001 | Web Visual Design System | APPROVED | [Developer Minimalism](tasks/DESIGN-001.md#approval-design-001) · [R02](reviews/DESIGN-001-R02.md), 5/5 PASS |
| DESIGN-001-FIX-01 | Полный экран просмотра | APPROVED | [D001-01 закрыто](tasks/DESIGN-001-FIX-01.md#approval-design-001) |
| TASK-007 | Asset Viewer | APPROVED | [TASK-007 и FIX-01–03](tasks/TASK-007.md#approval-007), [R02](reviews/REVIEW-007-R02.md) — 10/10 PASS. Перспективная камера 30°. Web PENDING |
| TASK-008 | Asset Gallery | APPROVED | [TASK-008 и FIX-01–03](tasks/TASK-008.md#approval-008) · [REVIEW-008-R04](reviews/REVIEW-008-R04.md) — 9/9 PASS. R008-01–03 закрыты, R007-03 проверено. R008-04 и наблюдение о быстром повторном Enter отложены. Ассет IN_REVIEW, Artistic PASS, Technical PENDING, Web PENDING |
| TASK-009 | «Семенная почта» для портфолио | APPROVED | [APPROVAL-009](tasks/TASK-009.md#approval-009) · v002 утверждена, выпуск GLB и PNG разрешён, публичный пакет проверен локально. Deployment отложен |

Каждый следующий этап требует отдельной постановки. Если инструмент из TASK-005 меняет файл переданного комплекта, новая версия проходит все три проверки. Исправление только сайта требует проверки Web новой сборки с тем же комплектом по [таблице переходов](QUALITY_GATES.md#переходы-и-повторная-приёмка). Публикация требует трёх актуальных PASS, утверждения модели и отдельного разрешения пользователя.

## Ожидаемые результаты TASK-005

- Объединить существующие проверки в управляемый запуск. Проверять воспроизводимость из отдельной папки, состав комплекта, хеши, привязки журнала, GLB, повторный импорт и все обязательные пары кадров. Сохранять локальные логи, машинный отчёт и краткую сводку с пропусками и ошибками.
- Независимо от проверяемого кода задать ожидаемые результаты положительных и отрицательных тестов. Включить повреждённую тестовую копию, несовпадение хеша и [контрольные примеры измерителя](ASSET_STANDARDS.md#контрольные-примеры) для нескольких сцен и повторных размещений по [R004-T02](reviews/REVIEW-004-TECHNICAL.md#происхождение-и-открытые-вопросы).
- По [протоколу PROCESS-001](REVIEW_PROTOCOL.md#метрики-эффективности) собрать доступные метрики обращений, токенов, контекста, изображений и времени. Сравнить с сопоставимым базовым прогоном при том же покрытии, указать ограничения измерения.

## После MVP

Расширение библиотеки на все категории, модульные окружения и полные сцены, пакетное производство, уровни детализации, варианты доставки и объектное хранилище рассматриваются отдельно. Для них нет зафиксированных сроков, бюджетов или обязательств.
