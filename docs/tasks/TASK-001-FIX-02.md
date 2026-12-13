# TASK-001-FIX-02 — область действия правил Git для веб-отчётов

**13 декабря 2026 · READY FOR RE-REVIEW · Самопроверка исполнителя**

[Замечание R02-01, P2](../reviews/REVIEW-001-R2.md#L25-L46) · База `origin/main` на `10952e4d18fd47a71e82fd5bb8c450e2b78ab645` · Ветка `fix/task-001-gitignore`.

В [корневом .gitignore](../../.gitignore#L39-L44) три правила для каталогов `coverage`, `playwright-report` и `test-results` заменены шестью. Git исключает эти каталоги только в корне проекта и непосредственно в `apps/web/`. Одноимённые ID комплектов и каталоги текстур доступны обычному отбору. Остальные правила сохранены.

Для отобранных доказательств Web использовать `docs/reviews/web/`. Проверены пути снимка `docs/reviews/web/frame.png` и отчёта `docs/reviews/web/performance.json`. Оба видны. Проверка имён не создаёт файлов и не оценивает содержимое отчётов.

## Результаты

Git 2.51.0, из корня проекта, с отключёнными глобальными исключениями и без учёта индекса. В таблице указано число **игнорируемых** путей. Группы пересекаются.

| [Контроль R02](../reviews/REVIEW-001-R2.md#L132-L142) | До | После |
|---|---:|---:|
| Три ID × шесть файлов по [структуре комплекта](../ARCHITECTURE.md#L41-L51) | 18/18 | 0/18 |
| Текстуры `oak` на двух глубинах для каждого из трёх имён | 6/6 | 0/6 |
| Снимок, HTML и JSON под одноимёнными каталогами в `docs/reviews/` | 3/3 | 0/3 |
| Рабочие отчёты в корне и в `apps/web/` | 6/6 | 6/6 |
| [R01-05](TASK-001-FIX-01.md#L55-L68) — приватные пути и временный GLB | 8/8 | 8/8 |
| R01-05 — шаблоны, фиксация зависимостей, комплект `oak`, журнал и список выпуска | 0/16 | 0/16 |
| Дополнительные исключения, включая три отчёта в `apps/web/` | 31/31 | 31/31 |
| Дополнительные видимые пути, включая два доказательства Web | 0/9 | 0/9 |
| Входная опись R02 — служебные файлы и остальные пути | 7/43 | 7/43 |

В исходном примере из шести путей после правки исключён только `apps/web/test-results/x` по строке 44. Отдельная проверка `catalog/test-results/v001/exports/test-results.glb` без `-v -n` до правки вернула путь и код 0, после — пустой вывод и код 1.

В R02 часть примеров описана по категориям, включая вторую текстуру. Для них выбраны конкретные пути ниже. Входная опись из 43 путей проверена отдельно по именам из ревью.

## Повторная проверка

Выполнить из корня на исправленной ветке. Скрипт сравнивает точный набор исключённых путей с ожидаемым в каждой группе. При расхождении он выводит проблемные пути и завершается с ошибкой.

```sh
python3 - <<'PY'
from pathlib import Path
import re
import subprocess

def check(label, paths, hidden=False):
    paths = list(paths)
    result = subprocess.run(
        ["git", "-c", "core.excludesFile=/dev/null", "check-ignore",
         "--no-index", "--stdin"], input="\n".join(paths) + "\n",
        text=True, capture_output=True)
    if result.returncode not in (0, 1):
        raise SystemExit(result.stderr)
    actual = set(result.stdout.splitlines())
    expected = set(paths) if hidden else set()
    print(label, len(paths), "ignored", len(actual))
    if actual != expected:
        raise SystemExit(sorted(actual ^ expected))

names = ("coverage", "playwright-report", "test-results")
for name in names:
    check(name, [f"catalog/{name}/v001/{p}" for p in (
        "asset.json", f"source/{name}.blend", "source/recipe.json",
        f"exports/{name}.glb", f"previews/{name}.png", "reports/metrics.json")])
check("textures", [f"catalog/oak/v001/source/textures/{p}" for n in names
                   for p in (f"{n}/roughness.png", f"bark/{n}/normal.png")])
check("evidence", ["docs/reviews/test-results/screenshots/frame.png",
                   "docs/reviews/playwright-report/index.html",
                   "docs/reviews/coverage/web.json"])
check("root", [f"{n}/x" for n in names], True)
check("local", """
.DS_Store Thumbs.db .idea/.gitignore .idea/discord.xml .idea/misc.xml
.idea/workspace.xml .vscode/settings.json .env .tools/bin/tool
oak.blend1 oak.blend22 oak.blend@ work/oak.blend work/preview.png
.venv/bin/python tools/__pycache__/x.pyc tools/x.pyc .pytest_cache/x
.ruff_cache/x apps/web/node_modules/x .pnpm-store/x apps/web/.next/x
apps/web/.vercel/x apps/web/out/index.html apps/web/tsconfig.tsbuildinfo
apps/web/coverage/x apps/web/playwright-report/x apps/web/test-results/x
apps/web/.env.local experiments/.DS_Store experiments/infra-002/.DS_Store
""".split(), True)
check("visible", """
catalog/oak/v001/source/textures/bark.png catalog/oak/v001/previews/oak.webp
docs/reviews/REVIEW-001.md docs/reviews/web/frame.png docs/reviews/web/performance.json
experiments/infra-002/reports/REPORT.md experiments/infra-002/reports/verification.json
experiments/infra-002/exports/technical-demo.glb experiments/infra-002/source/technical-demo.blend
""".split())
check("R01-05 private", """
.env.local .mcp.json .codex/config.toml .npmrc local.key secrets/local.pem
apps/web/credentials.local.json catalog/oak/v001/exports/oak.glb.tmp
""".split(), True)
check("R01-05 public", """
.env.example apps/web/.env.example .mcp.json.example .codex/config.example.toml
.npmrc.example apps/web/credentials.example.json pnpm-lock.yaml uv.lock
catalog/oak/v001/source/oak.blend catalog/oak/v001/exports/oak.glb
catalog/oak/v001/previews/oak.png catalog/oak/v001/asset.json
catalog/oak/v001/reports/metrics.json catalog/oak/v001/source/recipe.json
catalog/acceptance.json catalog/public.json
""".split())
review = Path("docs/reviews/REVIEW-001-R2.md").read_text()
files = re.findall(r"^[0-9a-f]{64}  (.+)$", review, re.M)
assert len(files) == 43
check("R02 local", [p for p in files if p.startswith(".idea/") or p.endswith(".DS_Store")], True)
check("R02 visible", [p for p in files if not p.startswith(".idea/") and not p.endswith(".DS_Store")])
PY
```

Изменены только `.gitignore` и эта карточка. Blender не запускался. R02-01 передаётся на независимое повторное ревью. TASK-001 ожидает утверждения пользователем, TASK-002 заблокирована и не начата.
