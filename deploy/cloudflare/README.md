# Размещение AssetLab в Cloudflare

Для [TASK-010](../../docs/tasks/TASK-010.md) используется **Workers Free / Static Assets**. Имя Worker — `assetlab`, предполагаемый адрес — `assetlab.<поддомен-аккаунта>.workers.dev`. Конфигурация без `main`, серверного кода и привязок. Публичный каталог содержит только выдачу для `wooden-crate-a/v002`. Запросы статических файлов бесплатны, лимиты Free составляют 20 000 файлов на версию и 25 MiB на файл. [Тарификация Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [Лимиты Workers](https://developers.cloudflare.com/workers/platform/limits/#static-assets).

## Последующие выпуски

Действует [текущий порядок DEPLOY](../../.agents/skills/assetlab-deploy/SKILL.md). Для команд ниже используй основную рабочую копию и тот же неизменяемый экспорт, на котором проверено открытие моделей в браузере.

1. После подтверждения прав и явного разрешения на выпуск внеси согласованный полный отбор в `catalog/public.json` и выполни `pnpm run catalog:public`. По квитанции `work/web/public.json` сверь ID сборки, путь снимка и хеши. Сборщик проверяет целостность и действующие разрешения для версий на этой сборке. Перед размещением сверь URL с разрешением.
2. В новой изолированной папке собери `site/` из проверенного `apps/web/out/` и только каталога доставки из публичного снимка, поместив его в `site/catalog/`. Скопируй рядом [wrangler.jsonc](wrangler.jsonc). Сохрани полный SHA-256 сборки, точную опись `SHA256SUMS` для конфигурации и всех файлов `site/` и проверь её командой `shasum -a 256 -c SHA256SUMS`. Сверь исходный экспорт и снимок, полный публичный состав, отсутствие исходников, локальных путей, лишних файлов и диагностических маршрутов. При расхождении остановись.
3. Сверь аккаунт, Worker, домен и сохранённый Version ID предыдущего исправного выпуска. Из папки пакета запусти `npx --yes wrangler@4.176.0 deploy --config wrangler.jsonc --dry-run`. После успеха и повторной сверки описи выполни ту же команду без `--dry-run`. Порядок доступа приведён в [разделе авторизации](#авторизация-владельца).
4. Сверь активный Version ID командой `npx --yes wrangler@4.176.0 deployments status --config wrangler.jsonc`. Для smoke-test проверь по HTTPS страницу, индекс и состав карточек, доставленные GLB и PNG с SHA-256 по описи, а также отсутствие приватных путей и файлов. Используй сценарий только после проверки, что он читает опись этого выпуска. При ошибке примени [откат](#откат). После успешного smoke-test [зарегистрируй публикацию](#регистрация-публикации-в-журнале) для каждой версии в составе.

## Проверка пакета TASK-010

Запускать из корня основной рабочей копии. Нужны установленные зависимости AssetLab, Node.js 24 или новее, Wrangler 4.176.0 и Google Chrome для проверки в браузере.

```sh
node tools/web/cloudflare.ts check
(cd work/task-010/fe6c5d1b47f2 && shasum -a 256 -c SHA256SUMS)
```

`check` заново читает локальный журнал и отбор, проверяет действующие критерии и разрешение конвейером каталога, затем сверяет готовый пакет. Публикуемый корень — `work/task-010/fe6c5d1b47f2/site/`. Конфигурация `wrangler.jsonc` и `SHA256SUMS` лежат рядом с `site/`. При отсутствии готового пакета выполнить `node tools/web/cloudflare.ts prepare`. Если отсутствует `apps/web/out/`, восстановить утверждённый экспорт из `work/review-009-web/frozen/apps/web/out/` после сверки с [описью ревью](../../work/review-009-web/target.json). При расхождении или утрате обоих экземпляров остановить выпуск и согласовать повторную проверку сборки.

```sh
(cd work/task-010/fe6c5d1b47f2 &&
  WRANGLER_SEND_METRICS=false npx --yes wrangler@4.176.0 deploy --config wrangler.jsonc --dry-run)
```

Для браузерной проверки запустить в одном терминале локальный Wrangler, а во втором — сценарий из корня репозитория. После проверки остановить Wrangler через Ctrl+C.

```sh
(cd work/task-010/fe6c5d1b47f2 &&
  WRANGLER_SEND_METRICS=false npx --yes wrangler@4.176.0 dev --config wrangler.jsonc --local --ip 127.0.0.1 --port 49100)
```

```sh
node tools/web/cloudflare-smoke.mjs http://127.0.0.1:49100
```

## Авторизация владельца

1. В [Cloudflare Dashboard](https://dash.cloudflare.com/) выбрать нужный аккаунт, убедиться, что действует Workers Free, и открыть **Workers & Pages**. Проверить поддомен аккаунта `workers.dev` и доступность имени `assetlab`. Если имя занято, остановиться и согласовать новое. Публикация под имеющимся именем обновляет соответствующий Worker. [Настройка workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/#configure-workersdev).
2. В локальном терминале выполнить OAuth и подтвердить доступ в браузере. Сверить вывод `whoami` с аккаунтом в панели. При нескольких аккаунтах указать ID выбранного аккаунта через `CLOUDFLARE_ACCOUNT_ID` в той же оболочке. Убедиться, что окружение не подменяет OAuth переменной `CLOUDFLARE_API_TOKEN`. Учётные данные хранятся средствами Wrangler вне пакета. [Команды авторизации Wrangler](https://developers.cloudflare.com/workers/wrangler/commands/general/#login).

```sh
npx --yes wrangler@4.176.0 login
npx --yes wrangler@4.176.0 whoami
```

## Первый выпуск после отдельного разрешения

Выпуск выполнять после независимой проверки TASK-010, утверждения пользователем и явной команды на размещение. Непосредственно перед загрузкой повторить `check`, проверку `SHA256SUMS` и dry-run. При любой ошибке остановиться. Работать из директории изолированного пакета с указанной конфигурацией. Wrangler загрузит файлы `site/` и направит трафик на новую версию. [Static Assets](https://developers.cloudflare.com/workers/static-assets/) · [Версии и развёртывания](https://developers.cloudflare.com/workers/versions-and-deployments/).

```sh
(cd work/task-010/fe6c5d1b47f2 &&
  npx --yes wrangler@4.176.0 deploy --config wrangler.jsonc)
```

Зафиксировать из вывода точный HTTPS URL и Version ID. Сверить активную версию командой `npx --yes wrangler@4.176.0 deployments status --config wrangler.jsonc` из директории пакета. Из корня репозитория запустить `node tools/web/cloudflare-smoke.mjs <HTTPS-URL>` с выданным адресом. Проверка подтверждает SHA-256 главной страницы, обоих JSON, GLB и PNG по HTTP, открытие модели и атрибуцию, а также 404 для десяти исключённых путей.

Сохранить локально вывод размещения, результат проверки, дату UTC, URL, Version ID, ID сборки и SHA-256 описи. После подтверждения публичной выдачи зарегистрировать выпуск по [Quality Gates](../../docs/QUALITY_GATES.md#переходы-и-повторная-приёмка).

### Регистрация публикации в журнале

Для последующего выпуска повторить сверку и регистрацию для каждого опубликованного комплекта. В примере подставить каталог конкретной версии и сравнить с её событием публикации. Вместо команды проверки исторического пакета повторить сверку действующего журнала и описи нового выпуска.

1. Взять действующее разрешающее событие `DISTRIBUTION` для опубликованных версии и сборки. Для первого выпуска это `P-20261220-01-wooden-crate-a-v002` и полный SHA-256 сборки из [TASK-010](../../docs/tasks/TASK-010.md#входы-и-границы).
2. Подготовить локальный JSON-документ события со значениями `assetId`, `assetVersion`, `revision`, `assetSha256`, `glbSha256`, `submissionEventId`, `targetBuild`, `criteria` и `status` из разрешения. Указать `type: "PUBLICATION"`, новый уникальный `eventId`, дату выпуска UTC (`YYYY-MM-DD`), автора записи в `author`, ID разрешения в `distributionEventId` и фактический HTTPS URL в `url`. Если дата UTC предшествует дате последнего события из-за перехода через полночь в местном часовом поясе, использовать местную дату выпуска, при которой порядок дат журнала сохраняется. Точное время UTC и основание для выбора даты зафиксировать в отчёте о выпуске.
3. Создать локальную копию журнала `catalog/acceptance.next.json`. В конец массива `events` добавить документ события с полем `evidence`, содержащим один относительный путь к документу и SHA-256 его байтов. Сам документ хранить вне публичного корня вместе со свидетельствами выпуска. Исходные события сохранить целиком.
4. Проверить копию из корня основной рабочей копии. Продолжать после успешного выхода команды и вывода полного SHA-256 сборки из шага 1.

```sh
node --input-type=module <<'JS'
import assert from "node:assert/strict";
import { bindings, inspectBundle, json } from "./packages/asset-pipeline/bundle.ts";
const ledger = "catalog/acceptance.next.json";
const { a, files } = inspectBundle("catalog/wooden-crate-a/v002");
const record = json(ledger).events.at(-1);
assert.equal(record.type, "PUBLICATION");
assert.equal(record.assetId, a.id);
assert.equal(record.assetVersion, a.version);
const { distributionBuild } = bindings(".", ledger, a, files);
assert.equal(distributionBuild, record.targetBuild);
console.log(distributionBuild);
JS
```

5. Сохранить резервную копию действующего журнала. Если журнал изменился с момента копирования, сверить события и повторить проверку на свежей копии. Заменить действующий журнал проверенной копией и выполнить `node tools/web/cloudflare.ts check`.

## Откат

- **Первый выпуск.** Предыдущей версии нет. В Dashboard открыть **Workers & Pages → assetlab → Settings → Domains & Routes** и отключить маршрут `workers.dev`. Сверить, что Version URLs отключены и дополнительных маршрутов нет. Снаружи проверить недоступность главной страницы и прямых URL GLB и PNG. До повторного явного разрешения не запускать `deploy` с подготовленной конфигурацией, поскольку она включает маршрут. [Отключение workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/#disabling-workersdev).
- **Последующие выпуски.** До обновления сохранить Version ID последнего исправного развёртывания и его опись, подтвердить актуальность разрешений на возвращаемый набор. Из директории пакета выполнить `npx --yes wrangler@4.176.0 rollback <VERSION_ID> --config wrangler.jsonc`. Затем сверить активный ID и проверить публичную выдачу по описи возвращённой версии. Если подходящей версии нет либо её разрешение утратило силу, отключить маршрут. [Откаты Cloudflare](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/).
