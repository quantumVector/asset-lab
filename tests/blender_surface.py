"""Запуск в чистом фоновом Blender, только синтетические меши в памяти."""
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools/blender"))
from asset import validate_surface


def check(label, faces, expected, error=None):
    mesh = bpy.data.meshes.new(label)
    try:
        count = max(max(face) for face in faces) + 1
        mesh.from_pydata([(i, i*i, i*i*i) for i in range(count)], [], faces)
        mesh.calc_loop_triangles()
        actual = (len(mesh.vertices), len(mesh.edges), len(mesh.polygons), len(mesh.loop_triangles))
        if actual != expected:
            raise AssertionError((label, actual, expected))
        try:
            validate_surface(mesh, label)
        except ValueError as exc:
            if not error or error not in str(exc):
                raise
        else:
            if error:
                raise AssertionError(label)
        print("PASS", label, actual)
    finally:
        bpy.data.meshes.remove(mesh)


# Одинаковые V/E/F/T. В первом меше полоса, во втором три грани на ребре 0–1.
check("strip", [(0, 1, 2), (2, 1, 3), (2, 3, 4), (4, 3, 5)], (6, 9, 4, 4))
check("triple", [(0, 1, 2), (1, 0, 3), (0, 1, 4), (2, 1, 5)], (6, 9, 4, 4), "Смежность")
check("tetrahedron", [(0, 1, 2), (1, 0, 3), (2, 1, 3), (0, 2, 3)], (4, 6, 4, 4))
check("pentagon", [(0, 1, 2, 3, 4)], (5, 5, 1, 3))
check("duplicate", [(0, 1, 2), (2, 1, 0)], (3, 3, 2, 2), "Повтор контура")
