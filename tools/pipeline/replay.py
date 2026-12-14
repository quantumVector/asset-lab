"""Адаптер доверенного локального рецепта rebuild.py --full."""
import hashlib
import json
import os
import subprocess
import sys
import time
from pathlib import Path


def digest(path):
    return hashlib.file_digest(path.open("rb"), "sha256").hexdigest()


def inventory(root):
    result = {}
    for path in sorted(root.rglob("*")):
        if path.is_symlink() or not (path.is_dir() or path.is_file()):
            raise ValueError(path)
        if path.is_file():
            result[path.relative_to(root).as_posix()] = digest(path)
    return result


def replay(bundle, trusted, run):
    if bundle.is_symlink() or digest(bundle / "asset.json") != trusted:
        raise ValueError("Недоверенный манифест")
    files = json.loads((bundle / "asset.json").read_text())["files"]
    expected = {key: row["sha256"] for key, row in files.items()}
    if "source/rebuild.py" not in expected or "asset.json" in expected:
        raise ValueError("Неверный состав рецепта")
    expected["asset.json"] = trusted
    if inventory(bundle) != expected:
        raise ValueError("Состав комплекта")
    blender = Path(os.environ["BLENDER"])
    if not blender.is_absolute() or not blender.is_file():
        raise ValueError("BLENDER")
    dest = run / "reproduction"
    if dest.exists() or dest.is_symlink():
        raise FileExistsError(dest)
    command = [sys.executable, "-B", "rebuild.py", str(dest), "--full"]
    receipt = {"inputs": expected, "command": command, "blender": str(blender),
               "adapter": digest(Path(__file__)), "started": time.time()}
    with (run / "replay.out").open("xb") as out, (run / "replay.err").open("xb") as err:
        code = subprocess.run(command, cwd=bundle / "source", stdout=out, stderr=err,
                              env={**os.environ, "PYTHONOPTIMIZE": "0"}).returncode
    receipt.update(exit=code, ended=time.time())
    if not code:
        if inventory(bundle) != expected:
            raise ValueError("Вход изменился")
        receipt["outputs"] = inventory(dest)
    (run / "replay.json").write_text(json.dumps(receipt, indent=2))
    sys.exit(code)


if __name__ == "__main__":
    replay(Path(sys.argv[1]).absolute(), sys.argv[2], Path.cwd())
