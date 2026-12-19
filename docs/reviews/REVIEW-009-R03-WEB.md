# REVIEW-009 · Web · «Семенная почта» · R03

**Web Quality Gate · PASS** · R03

20 декабря 2026 · Codex, независимый Technical Reviewer · FULL по сохранённым доказательствам. Объём переоценки — Web для того же комплекта и production-экспорта. Ранее выполненные браузерные прогоны не повторялись. [Предыдущее заключение R02](REVIEW-009-WEB.md) сохранено в исходном виде, R01 закреплён в `80bb75f`.

Пользователь утвердил [D10](../DECISIONS.md#принятые-принципы) и [WEB-02](../WEB_QUALITY_GATE.md). При переходе изменился допустимый метод подтверждения, а пороги, требования к загруженным байтам и остальные условия сохранены. Физические устройства, ручной ввод и непрерывное визуальное наблюдение в R01–R03 не подтверждались. Заключение относится к выполненным автоматизированным сериям Chrome и Safari на macOS.

`wooden-crate-a/v002`, D1.2, ревизия сайта `90f0b56b6fd69a89d249faeb7b9ff0f619e4853f`. Манифест `b1013e0c4324f2f8631d8d242570e16a67acb6b3cfe5d7010b1968b3f1c99157`. SHA-256 полученного GLB, 1 545 884 байта, — `31a2b71eafaf73784ff1c6d8f040bb7b197542f276c5a264265ebb410513da16`. Сборка `fe6c5d1b47f2b526cbe33ea3d4c412ec85396f93dc0054e5f410d780b056a7c6`. По локальной копии проверены полный комплект, описи замороженного экспорта и каталога, ID сборки и 38 SHA-256 файлов доказательств R01/R02. [Машинная сверка](../../work/review-009-web/r03/evidence.json).

## Результаты WEB-02

| ID | Результат | Основание |
|---|---|---|
| W1 | PASS | В Chrome и Safari карточка открыла v002, хеш фактических байтов GLB совпал. Привязка к манифесту и сборке подтверждена. [Chrome](../../work/review-009-web/gallery.json), [Safari](../../work/review-009-web/resume/mac-shaped.json). |
| W2 | PASS | Q/F/S/B и левый профиль сверены с эталонами. Силуэт цел, расположение и читаемость элементов подтверждены. Камера просмотра перспективная, контактная тень в браузере светлее. [Кадры Chrome](../../work/review-009-web/comparison.png), [кадры Safari](../../work/review-009-web/resume/mac-comparison.png). |
| W3 | PASS | Chrome и Safari подтвердили камеру, сброс, RU/EN и темы. В Chrome автоматизация дала поворот 32→60°, масштаб 2× щипком и возврат к 1×. Протокол Chrome подтвердил 4/4 ветви Escape, включая два события с сохранением модальности после первого и возвратом фокуса после второго. Регрессии Chrome 102/102. [Касания CDP](../../work/review-009-web/touch.json), [Escape](../../work/review-009-web/escape-auto-1797716470630.json), [E2E](../../work/review-009-web/e2e.json), [Safari UI](../../work/review-009-web/safari-ui.json), [состояния камеры Safari](../../work/review-009-web/resume/mac-visual.json). |
| W4 | PASS | Chrome и Safari обнаружили HTTP 503 и подмену GLB, сохранили превью и восстановились после повтора. При отсутствии WebGL2 запрос GLB не отправлен. [Chrome](../../work/review-009-web/ui.json), [Safari 503](../../work/review-009-web/resume/mac-fault-503.json), [Safari целостность](../../work/review-009-web/resume/mac-fault-integrity.json), [Safari WebGL2](../../work/review-009-web/resume/mac-fault-webgl2.json). |
| W5 | PASS | По пять пар холодного и тёплого открытия на каждый из четырёх профилей браузер × сеть. Максимум до управления локально 172 мс в Chrome и 1714 мс в Safari при пороге 3000 мс. Под ограничением CDP в Chrome и HTTP в Safari — 2129 и 2161 мс при пороге 5000 мс. В восьми полных сериях движения, включая изменение окна, p95 не выше 18 мс при пороге 33,3 мс. Первый кадр дал два вызова в карту тени и три на экран в обоих браузерах. [Полная таблица и условия R02](REVIEW-009-WEB.md#замеры), [повторный расчёт](../../work/review-009-web/r03/evidence.json). |
| W6 | PASS | **R003C-02 · P3 · закрыто по WEB-02.** В обоих браузерах сквозной переход ящик → фонарь → ящик вернул исходную камеру и тот же кадр. Подтверждены параметры mip и семплеров, двусторонняя дуга из 241 кадра в каждом браузере и силуэты 256/96 px. В сохранённых контрольных кадрах читаются два семени на 256 px, две опоры и просвет на 96 px. На выборке кадров Safari по дуге заметной посторонней полосы на кромках и металле не обнаружено. [Chrome](../../work/review-009-web/gallery.json), [дуга Chrome](../../work/review-009-web/arc.json), [дуга Safari](../../work/review-009-web/resume/mac-arc-strip.png), [малые виды Safari](../../work/review-009-web/resume/mac-small.png). |

Technical и Artistic остаются **PASS** по прежним основаниям. Вместе с Web **PASS** это даёт **READY_FOR_APPROVAL**. Для состояния **APPROVED** и для разрешения выпуска нужны отдельные решения пользователя, публичный список пуст.

PROCESS-001 · FULL по сохранённым доказательствам · пересчёт выполнен локальным [сценарием](../../work/review-009-web/r03/evidence.mjs), 6/6 критериев и восемь полных серий движения. Среда, артефакты и измерения приведены в R02. Сопоставимой статистики времени ревью, токенов и экономии для R03 нет.

```assetlab-review
{
  "submissionEventId": "D-20261220-01-wooden-crate-a-v002",
  "assetId": "wooden-crate-a",
  "assetVersion": "v002",
  "revision": "D1.2",
  "assetSha256": "b1013e0c4324f2f8631d8d242570e16a67acb6b3cfe5d7010b1968b3f1c99157",
  "glbSha256": "31a2b71eafaf73784ff1c6d8f040bb7b197542f276c5a264265ebb410513da16",
  "reviewedCommit": "90f0b56b6fd69a89d249faeb7b9ff0f619e4853f",
  "criteria": {
    "docs/QUALITY_GATES.md": "64fc605a57cd54fa8f8bbaa0c7883127806458d6a099766f9582038e3740247e",
    "docs/ASSET_STANDARDS.md": "8eac6338833845c1d1e58866db06b4cd74c81701c755886d9a57916af2fdf105",
    "docs/WEB_QUALITY_GATE.md": "1233d25f48c679861969526f9faaf713e545c2e6afbdf546826bb9a428d773b3"
  },
  "gate": "Web",
  "round": "R03",
  "reviewer": "Codex · Technical Reviewer · review-009-web",
  "result": "PASS",
  "issues": [
    {
      "id": "R003C-02",
      "priority": "P3",
      "status": "CLOSED",
      "note": "Автоматизированные Chrome и Safari подтвердили применимые контрольные виды, фильтры, дугу, силуэты 256/96 px и сквозной возврат ящика по WEB-02."
    }
  ],
  "targetBuild": "fe6c5d1b47f2b526cbe33ea3d4c412ec85396f93dc0054e5f410d780b056a7c6",
  "webLoadedSha256": "31a2b71eafaf73784ff1c6d8f040bb7b197542f276c5a264265ebb410513da16"
}
```
