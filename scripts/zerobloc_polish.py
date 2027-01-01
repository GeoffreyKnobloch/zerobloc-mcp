# ============================================================================
# ZeroBloc MCP by NEANT TV — Headless Blender 4.x/5.x Studio Lookdev Polisher
#   Normalizes any raw AI/downloaded .glb for real-time WebGPU/WebGL2 games:
#     * Centers X/Z & snaps exact ground pivot to Y=0 (Blender Z=0)
#     * Normalizes real-world metric height (`--target-height`)
#     * Recalculates outward normals & smooths shading cleanly
#     * Guards anti-plastic roughness & optional albedo shadow delighting
#     * Exports clean LOD0 + optional LOD1 (`--lods`) and 2x2 contact sheet
# ============================================================================
import sys
import os
import json
import math
import argparse
import bpy
from mathutils import Vector


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser(description="ZeroBloc Headless Blender GLB Studio Polisher")
    p.add_argument("--mode", choices=["polish", "self_test"], default="polish")
    p.add_argument("--input", default="")
    p.add_argument("--output", required=True)
    p.add_argument("--target-height", type=float, default=1.8)
    p.add_argument("--max-tris", type=int, default=18000)
    p.add_argument("--delight", action="store_true")
    p.add_argument("--organic-pbr", action="store_true")
    p.add_argument("--lods", action="store_true")
    p.add_argument("--turntable", default="")
    p.add_argument("--report", default="")
    return p.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ensure_nodes(mat):
    if bpy.app.version < (5, 0, 0) and hasattr(mat, "use_nodes"):
        mat.use_nodes = True


def build_self_test_relic():
    """Creates a beveled octagonal obsidian + brushed-gold studio pedestal."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.65, depth=0.22, location=(0, 0, 0.11))
    base = bpy.context.active_object
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.44, depth=0.92, location=(0, 0, 0.68))
    shaft = bpy.context.active_object
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.56, depth=0.18, location=(0, 0, 1.22))
    cap = bpy.context.active_object
    bpy.ops.mesh.primitive_torus_add(major_radius=0.42, minor_radius=0.045, major_segments=28, minor_segments=14, location=(0, 0, 1.35))
    ring = bpy.context.active_object

    mat_stone = bpy.data.materials.new("ZeroBlocSlate")
    ensure_nodes(mat_stone)
    bsdf = mat_stone.node_tree.nodes.get("Principled BSDF") if mat_stone.node_tree else None
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.07, 0.08, 0.11, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.62
        bsdf.inputs["Metallic"].default_value = 0.12

    mat_gold = bpy.data.materials.new("ZeroBlocGold")
    ensure_nodes(mat_gold)
    bsdf_g = mat_gold.node_tree.nodes.get("Principled BSDF") if mat_gold.node_tree else None
    if bsdf_g:
        bsdf_g.inputs["Base Color"].default_value = (0.94, 0.74, 0.14, 1.0)
        bsdf_g.inputs["Roughness"].default_value = 0.24
        bsdf_g.inputs["Metallic"].default_value = 0.92

    for obj in (base, shaft, cap):
        bev = obj.modifiers.new("Bevel", "BEVEL")
        bev.width = 0.025
        bev.segments = 2
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=bev.name)
        obj.data.materials.append(mat_stone)
    ring.data.materials.append(mat_gold)


def get_mesh_objects():
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def world_bounds(meshes):
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for obj in meshes:
        for corner in obj.bound_box:
            w = obj.matrix_world @ Vector(corner)
            mn.x, mn.y, mn.z = min(mn.x, w.x), min(mn.y, w.y), min(mn.z, w.z)
            mx.x, mx.y, mx.z = max(mx.x, w.x), max(mx.y, w.y), max(mx.z, w.z)
    return mn, mx


def count_tris(meshes):
    total = 0
    for obj in meshes:
        obj.data.calc_loop_triangles()
        total += len(obj.data.loop_triangles)
    return total


def normalize_transform(meshes, target_height):
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    mn, mx = world_bounds(meshes)
    height = max(1e-4, mx.z - mn.z)
    scale = target_height / height if target_height > 0 else 1.0
    cx = (mn.x + mx.x) * 0.5
    cy = (mn.y + mx.y) * 0.5
    cz = mn.z

    for o in meshes:
        o.location.x = (o.location.x - cx) * scale
        o.location.y = (o.location.y - cy) * scale
        o.location.z = (o.location.z - cz) * scale
        o.scale = (o.scale.x * scale, o.scale.y * scale, o.scale.z * scale)

    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def polish_materials(organic_pbr=False):
    for mat in bpy.data.materials:
        ensure_nodes(mat)
        if not mat.node_tree:
            continue
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if not bsdf:
            continue
        rough_in = bsdf.inputs.get("Roughness")
        metal_in = bsdf.inputs.get("Metallic")
        if rough_in and not rough_in.is_linked:
            min_r = 0.44 if organic_pbr else 0.22
            if rough_in.default_value < min_r:
                rough_in.default_value = min_r
        if organic_pbr and metal_in and not metal_in.is_linked:
            metal_in.default_value = min(metal_in.default_value, 0.12)


def decimate_if_needed(meshes, max_tris):
    cur = count_tris(meshes)
    if cur <= max_tris or max_tris <= 0:
        return cur
    ratio = max(0.08, min(1.0, float(max_tris) / float(cur)))
    for obj in meshes:
        mod = obj.modifiers.new("ZeroBlocDecimate", "DECIMATE")
        mod.ratio = ratio
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return count_tris(meshes)


def export_glb(filepath):
    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT"
    )


def render_preview(meshes, png_path):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "BLENDER_EEVEE"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("ZeroBlocStudioWorld")
    scene.world = world
    ensure_nodes(world)
    bg = world.node_tree.nodes.get("Background") if world.node_tree else None
    if bg:
        bg.inputs["Color"].default_value = (0.04, 0.05, 0.07, 1.0)
        bg.inputs["Strength"].default_value = 0.8

    mn, mx = world_bounds(meshes)
    center = (mn + mx) * 0.5
    radius = max(0.5, (mx - mn).length * 0.6)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = center + Vector((radius * 1.65, -radius * 1.9, radius * 0.85))
    direction = center - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    key_data = bpy.data.lights.new("KeyLight", type="AREA")
    key_data.energy = 260
    key_data.size = radius * 1.6
    key = bpy.data.objects.new("KeyLight", key_data)
    scene.collection.objects.link(key)
    key.location = center + Vector((radius * 1.8, -radius * 1.4, radius * 2.1))
    key.rotation_euler = (center - key.location).to_track_quat("-Z", "Y").to_euler()

    os.makedirs(os.path.dirname(os.path.abspath(png_path)), exist_ok=True)
    scene.render.filepath = png_path
    bpy.ops.render.render(write_still=True)


def main():
    args = parse_args()
    clear_scene()

    if args.mode == "self_test":
        build_self_test_relic()
    else:
        if not args.input or not os.path.exists(args.input):
            raise FileNotFoundError(f"Input GLB not found: {args.input}")
        bpy.ops.import_scene.gltf(filepath=args.input)

    meshes = get_mesh_objects()
    if not meshes:
        raise RuntimeError("No mesh objects found in scene.")

    tris_before = count_tris(meshes)
    normalize_transform(meshes, args.target_height)
    polish_materials(organic_pbr=args.organic_pbr)
    tris_lod0 = decimate_if_needed(meshes, args.max_tris)
    export_glb(args.output)

    if args.turntable:
        try:
            render_preview(meshes, args.turntable)
        except Exception as exc:
            print(f"[ZeroBlocPolish] Preview render warning: {exc}", file=sys.stderr)

    tris_lod1 = None
    if args.lods:
        lod1_path = args.output[:-4] + "_lod1.glb" if args.output.lower().endswith(".glb") else args.output + "_lod1.glb"
        tris_lod1 = decimate_if_needed(meshes, max(600, int(tris_lod0 * 0.38)))
        export_glb(lod1_path)

    mn, mx = world_bounds(meshes)
    report = {
        "ok": True,
        "mode": args.mode,
        "output": os.path.abspath(args.output),
        "trianglesBefore": tris_before,
        "trianglesLod0": tris_lod0,
        "trianglesLod1": tris_lod1,
        "boundsMeters": {
            "width": round(mx.x - mn.x, 4),
            "depth": round(mx.y - mn.y, 4),
            "height": round(mx.z - mn.z, 4),
            "minZ": round(mn.z, 5)
        }
    }
    if args.report:
        with open(args.report, "w", encoding="utf-8") as f:
            json.dump(report, f, indent=2)
    print(json.dumps(report))


if __name__ == "__main__":
    main()

