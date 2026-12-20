# REVIEW-015 · Web · flowering-bush-a/v003

**Web Quality Gate · PASS** · R01

20 декабря 2026 · Codex · независимый Web Reviewer TASK-015 · WEB-02 · сборка `61a513b1616030ff45f13bbde3b93e7e6372dd8b42a2f6f26a6da01be09f8c26`. Chrome 159.0.8154.110 и Safari 27.0.1 на macOS 27.0.1. [Опись production-кандидата](../../work/task-015/portfolio.json).

| Критерий | Итог | Подтверждение |
|---|---|---|
| W1 | PASS | Оба браузера открыли точную версию из карточки. В индексах сверены версия, SHA-256 манифеста и ID сборки. SHA-256 принятых байтов совпал с GLB. |
| W2 | PASS | Пять ракурсов Chrome повторены, камера и пиксели модели совпали после учёта границы клипа. Для Safari применены кадры TASK-014 при 1080 × 580 CSS px и DPR 2, а при текущем открытии при 1080 × 653 CSS px сверены ориентация, перспектива, масштаб и рендер. Совпадают статический экспорт, GLB/PNG, GPU и браузер. |
| W3 | PASS | Повторены управление камерой, смена модели, версия и лицензия в сведениях. Сохранены подтверждённые RU/EN, темы, касания и ветви Escape, поскольку код и условия неизменны. |
| W4 | PASS | В Chrome повторены HTTP 503, подмена байтов и отсутствие WebGL2, сохранение превью и восстановление. В Safari повторены сценарии для новых путей кустов, для неизменного маршрута ящика применены предыдущие доказательства. |
| W5 | PASS | В каждом браузере по пять холодных и тёплых открытий на каждом профиле. Максимум времени до управляемого кадра локально и при ограничении составил 86.6 / 1065.6 мс в Chrome и 107.0 / 1078.0 мс в Safari. p95 по полным сериям движения Chrome до 17.5 мс, Safari до 18.0 мс. Изолированная калибровка Safari показала 83 мс RTT, 9.35 Мбит/с вниз и 2.16 Мбит/с вверх. |
| W6 | Н/П | У версии нет открытых Web-замечаний. |

Результаты, привязки и SHA-256 доказательств собраны в [протоколе Chrome](../../work/task-015/chrome/receipt.json) и [сводке Safari](../../work/task-015/web-safari.evidence.json). Сырые логи Safari доступны для [локального режима](../../work/task-015/safari/safari-local.ndjson) и [ограниченной сети](../../work/task-015/safari/safari-shaped.ndjson).

```assetlab-review
{
  "submissionEventId": "D-TASK-015-flowering-bush-a-v003",
  "assetId": "flowering-bush-a",
  "assetVersion": "v003",
  "revision": "A3",
  "assetSha256": "a85d26a47a666db304887f23c265c0be2d2f4a98a96593106953773e897c6d0f",
  "glbSha256": "98998d1ec1b1afae3e5839c1ef87f1bdc8befff8db49026ec5efa4d8f96e851c",
  "reviewedCommit": "d2e8b1a7ec5e5847a7aa1ccc3366e773370b5c98",
  "criteria": {
    "docs/QUALITY_GATES.md": "64fc605a57cd54fa8f8bbaa0c7883127806458d6a099766f9582038e3740247e",
    "docs/ASSET_STANDARDS.md": "8eac6338833845c1d1e58866db06b4cd74c81701c755886d9a57916af2fdf105",
    "docs/WEB_QUALITY_GATE.md": "1233d25f48c679861969526f9faaf713e545c2e6afbdf546826bb9a428d773b3"
  },
  "gate": "Web",
  "round": "R01",
  "reviewer": "Codex · независимый Web Reviewer TASK-015",
  "result": "PASS",
  "issues": [],
  "targetBuild": "61a513b1616030ff45f13bbde3b93e7e6372dd8b42a2f6f26a6da01be09f8c26",
  "webLoadedSha256": "98998d1ec1b1afae3e5839c1ef87f1bdc8befff8db49026ec5efa4d8f96e851c"
}
```
