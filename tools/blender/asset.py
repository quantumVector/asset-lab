"""Изолированный экспорт, измерения, импорт и парные ракурсы статической модели."""
import hashlib
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate_surface(mesh, name):
    """Проверка фактических контуров до объединения и после импорта."""
    edges = mesh.edge_keys
    require(len(set(edges)) == len(edges), "Повтор ребра " + name)
    uses = [0] * len(edges)
    outlines = set()
    vertices = set()
    triangles = 0
    for polygon in mesh.polygons:
        cycle = list(polygon.vertices)
        require(len(cycle) >= 3 and len(set(cycle)) == len(cycle), "Контур грани " + name)
        vertices.update(cycle)
        triangles += len(cycle) - 2
        outline = set()
        for i, loop_index in enumerate(polygon.loop_indices):
            edge = mesh.loops[loop_index].edge_index
            ends = tuple(sorted((cycle[i], cycle[(i + 1) % len(cycle)])))
            require(edges[edge] == ends, "Ребро вне контура " + name)
            uses[edge] += 1
            outline.add(edge)
        key = frozenset(outline)
        require(key not in outlines, "Повтор контура " + name)
        outlines.add(key)
    require(all(n in (1, 2) for n in uses), "Смежность рёбер " + name)
    require(len(vertices) == len(mesh.vertices), "Изолированная вершина " + name)
    require(triangles == len(mesh.loop_triangles), "Триангуляция " + name)


def measure(scene, root_name):
    bpy.context.view_layer.update()
    root = scene.objects[root_name]
    require(root.parent is None and root.matrix_world == Matrix.Identity(4), "Корневой pivot")
    objects = [root, *root.children_recursive]
    require(set(objects) == set(scene.objects) == set(bpy.data.objects), "Лишние объекты")
    require(scene.unit_settings.scale_length == 1, "Ожидаются метры")
    require(not bpy.data.libraries and not bpy.utils.blend_paths(packed=False), "Внешние ресурсы")
    images = {}
    for material in bpy.data.materials:
        if not material.node_tree:
            continue
        for node in material.node_tree.nodes:
            if node.type != "TEX_IMAGE":
                continue
            image = node.image
            require(image and image.packed_file and min(image.size) > 0, "Изображение материала")
            images[image.name] = dict(sha256=hashlib.sha256(image.packed_file.data).hexdigest(),
                                      size=list(image.size), space=image.colorspace_settings.name)
    points, names, hierarchy = [], [], {}
    edges = polygons = triangles = 0
    coverage = {}
    for obj in objects:
        require(obj.type in {"MESH", "EMPTY"} and not obj.constraints and not obj.modifiers,
                f"Нужна подготовленная статическая геометрия {obj.name}")
        hierarchy[obj.name] = dict(parent=obj.parent.name if obj.parent else None,
                                   matrix=[list(row) for row in obj.matrix_local])
        if obj.type == "EMPTY":
            continue
        names.append(obj.name)
        mesh = obj.data
        mesh.calc_loop_triangles()
        require(mesh.polygons and len(mesh.vertices) >= 3, "Пустая деталь " + obj.name)
        validate_surface(mesh, obj.name)
        edges += len(mesh.edges)
        polygons += len(mesh.polygons)
        triangles += len(mesh.loop_triangles)
        points.extend(obj.matrix_world @ vertex.co for vertex in mesh.vertices)
        uv = mesh.uv_layers.active
        if any(m and m.node_tree and any(n.type == "TEX_IMAGE" for n in m.node_tree.nodes)
               for m in mesh.materials):
            require(uv and mesh.uv_layers.active_index == 0, "UV0 " + obj.name)
        for normal in mesh.corner_normals:
            require(abs(normal.vector.length - 1) < 0.001, "Нормаль " + obj.name)
        for face in mesh.loop_triangles:
            require(face.area > 0, "Площадь " + obj.name)
            material = mesh.materials[face.material_index].name if mesh.materials else ""
            row = coverage.setdefault(material, dict(faces=0, uv=0, normals=0))
            row["faces"] += 1
            row["normals"] += 3
            if uv:
                a, b, c = [uv.data[k].uv for k in face.loops]
                require(all(0 <= x <= 1 for point in [a, b, c] for x in point), "Диапазон UV")
                require(abs((b-a).cross(c-a)) > 0, "Площадь UV")
                row["uv"] += 3
    require(points and all(math.isfinite(x) for p in points for x in p), "Координаты")
    lo, hi = [[op(p[i] for p in points) for i in range(3)] for op in (min, max)]
    stats = dict(scene=scene.name, collection=sorted(bpy.data.collections.keys()), root=root.name,
                 objects=sorted(names), images=images, materials=sorted(bpy.data.materials.keys()),
                 pivot_m=list(root.location), vertices=len(points), triangles=triangles,
                 xyz_m=[b-a for a, b in zip(lo, hi)], bounds=[lo, hi])
    return dict(stats=stats, counts=[len(points), edges, polygons, triangles],
                hierarchy=hierarchy, coverage=coverage)


def export(scene, root, settings, dest):
    require(not dest.exists(), "Файл уже существует")
    require(settings.get("export_format") == "GLB" and settings.get("use_selection") and
            settings.get("export_yup") and not settings.get("export_cameras") and
            not settings.get("export_lights"), "Параметры экспорта")
    bpy.ops.object.select_all(action="DESELECT")
    for obj in [root, *root.children_recursive]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root
    require(set(bpy.context.selected_objects) == set(scene.objects), "Выделение")
    require("FINISHED" in bpy.ops.export_scene.gltf(filepath=str(dest), **settings), "Экспорт")
    return digest(dest)


def merge_static(root):
    groups = {}
    for obj in root.children_recursive:
        if obj.type != "MESH":
            continue
        require(not obj.children and obj.parent == root and len(obj.data.materials) == 1,
                "Объединение поддерживает одноуровневые детали с одним материалом")
        groups.setdefault(obj.data.materials[0].name, []).append(obj)
    for group in groups.values():
        if len(group) < 2:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for obj in group:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = min(group, key=lambda obj: obj.name)
        require("FINISHED" in bpy.ops.object.join(), "Объединение")


def controls(scene, bounds, out):
    # Дополнительные парные виды, кадрирование по диагонали проверяемого объекта.
    low, high = map(Vector, bounds)
    center, diameter = (low+high)/2, (high-low).length
    require(diameter > 0, "Размер модели")
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 4
    scene.cycles.seed = 0
    scene.cycles.use_denoising = scene.cycles.use_adaptive_sampling = False
    scene.render.resolution_x = scene.render.resolution_y = 384
    scene.render.resolution_percentage = 100
    scene.render.dither_intensity = 0
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"
    scene.world = bpy.data.worlds.new("review")
    scene.world.color = (.3, .3, .3)
    lamp = bpy.data.lights.new("key", "SUN")
    lamp.energy = 2.5
    light = bpy.data.objects.new("key", lamp)
    scene.collection.objects.link(light)
    light.rotation_euler = Vector((1, 1, -2)).to_track_quat("-Z", "Y").to_euler()
    camera = bpy.data.objects.new("review", bpy.data.cameras.new("review"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 1.08*diameter
    camera.data.clip_start, camera.data.clip_end = .01*diameter, 10*diameter
    rows = {}
    for name, direction in [("front", (1, -2, 1)), ("back", (-1, 2, .5))]:
        delta = Vector(direction).normalized()*3*diameter
        camera.location = center + delta
        camera.rotation_euler = (-delta).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(out / (name+".png"))
        require("FINISHED" in bpy.ops.render.render(write_still=True), "Рендер")
        rows[name] = dict(matrix=[list(row) for row in camera.matrix_world],
                          scale=camera.data.ortho_scale, light=list(light.rotation_euler),
                          energy=lamp.energy, world=list(scene.world.color), resolution=[384, 384])
    return rows


def run(mode, bundle, out):
    require(bpy.app.background and not bpy.data.filepath and not bpy.data.is_dirty and
            bpy.context.scene.name == "Scene", "Нужен чистый фоновый Blender")
    require(not out.exists() and not out.is_relative_to(bundle), "Нужна новая папка вне входа")
    out.mkdir()
    asset = json.loads((bundle / "asset.json").read_text())
    recipe = json.loads((bundle / asset["paths"]["recipe"]).read_text())
    master = recipe["master"]
    source = mode in {"export", "join"}
    require(source or mode in {"import", "baseline", "candidate"}, "Операция")
    key = asset["paths"]["source" if source else "glb"]
    path = bundle / key
    expected = asset["files"][key]["sha256"]
    if mode in {"baseline", "candidate"}:
        label = "baseline" if mode == "baseline" else "final"
        path = out.parent / ("export" if mode == "baseline" else "join") / "model.glb"
        expected = recipe["expected_glb_sha256"][label]
    require(digest(path) == expected, "Ревизия входа")
    if source:
        require("FINISHED" in bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False,
                                                       use_scripts=False), "Открытие")
        require(not bpy.data.is_dirty and Path(bpy.data.filepath) == path and
                list(bpy.data.scenes.keys()) == [master["scene"]] and
                list(bpy.data.collections.keys()) == [master["collection"]], "Состав мастера")
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        require("FINISHED" in bpy.ops.import_scene.gltf(filepath=str(path), **recipe["reimport"]), "Импорт")
    scene = bpy.context.scene
    report = measure(scene, master["root"])
    report.update(input=expected, blender=bpy.app.version_string, build=bpy.app.build_hash.decode())
    if source:
        require(report["stats"]["objects"] == sorted(master["parts"]), "Состав деталей")
        root = scene.objects[master["root"]]
        if mode == "join":
            merge_static(root)
            report["merged"] = measure(scene, master["root"])
        report["glb"] = export(scene, root, recipe["export"], out / "model.glb")
    else:
        report["views"] = controls(scene, report["stats"]["bounds"], out)
    require(digest(path) == expected, "Изменился вход")
    (out / "stats.json").write_text(json.dumps(report, ensure_ascii=False, allow_nan=False, indent=2))


if __name__ == "__main__":
    operation, src, dst = sys.argv[sys.argv.index("--")+1:]
    run(operation, Path(src).resolve(), Path(dst).resolve())
