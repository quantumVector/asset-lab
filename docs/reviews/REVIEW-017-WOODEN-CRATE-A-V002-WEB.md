# REVIEW-017 · wooden-crate-a/v002

**Web Quality Gate · PASS** · R05

Сборка `726ba2d261b1b37004b05efa466d463ec8585aa62c36f1521b21d978dbb36023`, Chrome 159.0.8154.110, macOS 27.0.1 arm64. Для модели использовано окно 1440 × 900 CSS px, DPR 1. [Лог и измерения](../../work/web-03-interface/browser.json).

- W1. Из карточки открыта точная версия. Сверены сборка, манифест, PNG и SHA-256 фактически полученного GLB.
- W2. Кадр совпал с контрольным кадром целиком. Масштаб, положение камеры, кадрирование, материалы, текстуры и освещение соответствуют контрольному виду. [Новый кадр](../../work/web-03-interface/wooden-crate-a-Q.png) · [контрольный кадр](../../work/task-015/chrome/shots/chrome-wooden-crate-a-Q.png).
- W3. Общий Platform Check подтвердил карточки и доступные имена, поиск, метаданные и переход между моделями, RU/EN, обе темы, вёрстку на 1440 и 360 px и возврат фокуса. Четыре сценария Chrome и четыре целевых Vitest прошли.
- W3–W6. Покрытие TASK-015 применено к сохранившимся ветвям управления, деградации, тракту загрузки и рендера и закрытым замечаниям. Логика этих ветвей, зависимости и файлы моделей совпадают. [Предыдущее заключение](REVIEW-015-CRATE-WEB.md) · [сравнение платформы](../../work/web-03-interface/platform.diff).

```assetlab-review
{
  "submissionEventId": "D-20261220-01-wooden-crate-a-v002",
  "assetId": "wooden-crate-a",
  "assetVersion": "v002",
  "revision": "D1.2",
  "assetSha256": "b1013e0c4324f2f8631d8d242570e16a67acb6b3cfe5d7010b1968b3f1c99157",
  "glbSha256": "31a2b71eafaf73784ff1c6d8f040bb7b197542f276c5a264265ebb410513da16",
  "reviewedCommit": "29e96ce037fbb16bd16c676185fca5c73bd9695f",
  "criteria": {
    "docs/QUALITY_GATES.md": "64fc605a57cd54fa8f8bbaa0c7883127806458d6a099766f9582038e3740247e",
    "docs/ASSET_STANDARDS.md": "8eac6338833845c1d1e58866db06b4cd74c81701c755886d9a57916af2fdf105",
    "docs/WEB_QUALITY_GATE.md": "d9d2aa598ae5a221d151a84bd60c2aed5e0d6fe575d4a87d58eef0735b2643e4"
  },
  "gate": "Web",
  "round": "R05",
  "reviewer": "Codex · независимая Web-проверка TASK-017",
  "result": "PASS",
  "issues": [
    {
      "id": "R003C-02",
      "priority": "P3",
      "status": "CLOSED",
      "note": "Автоматизированные Chrome и Safari подтвердили применимые контрольные виды, фильтры, дугу, силуэты 256/96 px и сквозной возврат ящика по WEB-02."
    }
  ],
  "targetBuild": "726ba2d261b1b37004b05efa466d463ec8585aa62c36f1521b21d978dbb36023",
  "webLoadedSha256": "31a2b71eafaf73784ff1c6d8f040bb7b197542f276c5a264265ebb410513da16"
}
```
