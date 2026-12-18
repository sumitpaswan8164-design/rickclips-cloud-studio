"""RickClips procedural set builder (Blender 5.3+).

Builds a stylized town/field set from a JSON spec, saves a .blend and
optionally renders a preview still. No external assets required; textures can
be added later and must be packed before cloud packaging.

Spec coordinates are Y-up (three.js style: x right, y up, z toward camera).
They are converted to Blender's Z-up space internally.

Usage:
  blender -b --factory-startup -P rickclips_scene.py -- \
      --spec scene_spec.json --out scene.blend [--preview preview.png] \
      [--engine workbench|eevee|cycles] [--samples 32] [--res 960x540]

Spec keys (all optional except name):
  name, seed, palette(day|dusk|night), ground{color}, road{width,length,color},
  buildings[{x,z,w,d,h,color,roof,roof_color}], trees[{x,z,h,r}],
  fence{from:[x,z],to:[x,z],count}, hills{count,radius,distance},
  clouds{count}, camera{pos:[x,y,z],look:[x,y,z],fov},
  sun{angle_deg,azimuth_deg,energy,color}, frame{start,end,fps}
"""

import bpy
import json
import math
import os
import random
import sys
from mathutils import Vector


# ---------------------------------------------------------------- helpers

def log(msg):
    print(f"[rickclips] {msg}", flush=True)


def srgb(c):
    """Spec colors are 0..1 sRGB; Blender wants linear."""
    def f(v):
        v = max(0.0, min(1.0, float(v)))
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (f(c[0]), f(c[1]), f(c[2]), 1.0)


def P(x, y, z):
    """Spec (x right, y up, z toward camera) -> Blender (X, Y, Z)."""
    return (x, -z, y)


def S(sx, sy, sz):
    """Spec size (width, height, depth) -> Blender scale (X, Y, Z)."""
    return (sx, sz, sy)


def make_mat(name, color, roughness=0.85, metallic=0.0, emission=None, strength=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = srgb(color)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = srgb(emission)
            bsdf.inputs["Emission Strength"].default_value = strength
    mat.diffuse_color = srgb(color)  # workbench color
    return mat


def set_mat(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return obj


def cube(name, spec_loc, spec_size, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=P(*spec_loc), rotation=rot)
    obj = bpy.context.object
    obj.name = name
    obj.scale = S(*spec_size)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return set_mat(obj, mat)


def cylinder(name, spec_loc, radius, depth, mat, verts=24, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth,
                                        location=P(*spec_loc), rotation=rot)
    obj = bpy.context.object
    obj.name = name
    return set_mat(obj, mat)


def uv_sphere(name, spec_loc, radius, mat, segments=24, rings=12, spec_scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings,
                                         radius=radius, location=P(*spec_loc))
    obj = bpy.context.object
    obj.name = name
    obj.scale = S(*spec_scale)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return set_mat(obj, mat)


def plane(name, spec_loc, spec_size, mat):
    bpy.ops.mesh.primitive_plane_add(size=1, location=P(*spec_loc))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (spec_size[0], spec_size[1], 1)  # XY plane in Blender
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return set_mat(obj, mat)


def look_at(obj, spec_target):
    direction = Vector(P(*spec_target)) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def gable_roof(name, spec_loc, w, d, h, mat):
    """Triangular prism roof in spec space, ridge along X."""
    # spec corners: base rectangle w x d at y=0, ridge at y=h along x
    v = [
        (-w / 2, 0, -d / 2), (w / 2, 0, -d / 2),
        (w / 2, 0, d / 2), (-w / 2, 0, d / 2),
        (-w / 2, h, 0), (w / 2, h, 0),
    ]
    verts = [P(*p) for p in v]
    faces = [(0, 1, 5, 4), (3, 4, 5, 2), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = P(*spec_loc)
    return set_mat(obj, mat)


def palette_colors(palette):
    if palette == "night":
        return dict(sky=(0.02, 0.03, 0.08), ground=(0.10, 0.12, 0.10),
                    sun=(0.6, 0.7, 1.0), energy=0.8)
    if palette == "dusk":
        return dict(sky=(0.95, 0.48, 0.25), ground=(0.32, 0.22, 0.14),
                    sun=(1.0, 0.55, 0.3), energy=2.5)
    return dict(sky=(0.42, 0.66, 0.92), ground=(0.48, 0.40, 0.24),
                sun=(1.0, 0.94, 0.82), energy=4.0)


# ---------------------------------------------------------------- builder

def build_scene(spec):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    rng = random.Random(spec.get("seed", 7))
    pal = palette_colors(spec.get("palette", "day"))

    # world
    world = bpy.data.worlds.new("RickWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = srgb(pal["sky"])
    bg.inputs[1].default_value = 1.0
    scene.world = world
    world.color = pal["sky"]

    # ground
    g = spec.get("ground", {})
    ground_mat = make_mat("Ground", g.get("color", pal["ground"]), roughness=1.0)
    plane("Ground", (0, 0, 0), (400, 400), ground_mat)

    # road
    road = spec.get("road")
    if road:
        road_mat = make_mat("Road", road.get("color", (0.32, 0.28, 0.24)), roughness=0.95)
        w = road.get("width", 6)
        length = road.get("length", 160)
        plane("Road", (0, 0.02, 20 - length / 2), (w, length), road_mat)

    # buildings
    for i, b in enumerate(spec.get("buildings", [])):
        x, z = b.get("x", 0), b.get("z", 0)
        w, d, h = b.get("w", 5), b.get("d", 6), b.get("h", 4)
        col = b.get("color", (0.78, 0.55, 0.36))
        cube(f"Building_{i}", (x, h / 2, z), (w, h, d),
             make_mat(f"Wall_{i}", col))
        if b.get("roof", "gable") == "gable":
            rcol = b.get("roof_color", (0.45, 0.2, 0.16))
            gable_roof(f"Roof_{i}", (x, h, z), w + 0.5, d + 0.5, b.get("roof_h", 2.0),
                       make_mat(f"RoofMat_{i}", rcol, roughness=0.9))
        else:
            cube(f"Roof_{i}", (x, h + 0.3, z), (w + 0.4, 0.6, d + 0.4),
                 make_mat(f"RoofMat_{i}", b.get("roof_color", (0.4, 0.2, 0.15))))
        # door + windows
        cube(f"Door_{i}", (x, 1.1, z + d / 2 + 0.01), (1.1, 2.2, 0.08),
             make_mat(f"DoorMat_{i}", (0.25, 0.15, 0.1)))
        for wx in (-w / 3, w / 3):
            cube(f"Window_{i}_{wx}", (x + wx, h * 0.62, z + d / 2 + 0.01),
                 (1.0, 1.0, 0.06),
                 make_mat(f"WinMat_{i}_{wx}", (0.55, 0.75, 0.8), roughness=0.2))

    # trees
    for i, t in enumerate(spec.get("trees", [])):
        x, z = t.get("x", 0), t.get("z", 0)
        h = t.get("h", 6)
        r = t.get("r", 1.6)
        cylinder(f"TreeTrunk_{i}", (x, h * 0.3, z), r * 0.16, h * 0.6,
                 make_mat(f"Bark_{i}", (0.32, 0.22, 0.13)))
        leaf = make_mat(f"Leaf_{i}", (0.20, 0.42, 0.18), roughness=0.95)
        uv_sphere(f"TreeCrown_{i}", (x, h * 0.72, z), r, leaf,
                  spec_scale=(1.0, 1.15, 1.0))
        uv_sphere(f"TreeCrown2_{i}", (x + r * 0.4, h * 0.6, z + r * 0.2), r * 0.7, leaf)

    # fence
    fence = spec.get("fence")
    if fence:
        ax, az = fence["from"]
        bx, bz = fence["to"]
        n = max(2, int(fence.get("count", 12)))
        wood = make_mat("FenceWood", (0.42, 0.30, 0.18), roughness=0.95)
        for i in range(n):
            t = i / (n - 1)
            x = ax + (bx - ax) * t
            z = az + (bz - az) * t
            cube(f"FencePost_{i}", (x, 0.7, z), (0.16, 1.4, 0.16), wood)
        mx, mz = (ax + bx) / 2, (az + bz) / 2
        length = math.hypot(bx - ax, bz - az)
        angle = math.atan2(bz - az, bx - ax)
        for j, y in enumerate((1.05, 0.55)):
            cube(f"FenceRail{j}", (mx, y, mz), (length, 0.12, 0.08), wood,
                 rot=(0, 0, -angle))

    # distant hills
    hills = spec.get("hills", {"count": 7, "radius": 60, "distance": 160})
    hill_mat = make_mat("Hills", (0.24, 0.34, 0.26), roughness=1.0)
    for i in range(int(hills.get("count", 7))):
        ang = (i / max(1, hills["count"])) * math.tau + rng.uniform(-0.2, 0.2)
        dist = hills["distance"] * rng.uniform(0.85, 1.15)
        r = hills["radius"] * rng.uniform(0.7, 1.3)
        uv_sphere(f"Hill_{i}",
                  (math.cos(ang) * dist, -r * 0.45, math.sin(ang) * dist - 60),
                  r, hill_mat, segments=24, rings=12, spec_scale=(1.0, 0.45, 1.0))

    # clouds
    cloud_mat = make_mat("Cloud", (0.95, 0.96, 1.0), roughness=1.0,
                         emission=(0.9, 0.92, 1.0), strength=0.25)
    for i in range(int(spec.get("clouds", {}).get("count", 6))):
        x = rng.uniform(-120, 120)
        z = rng.uniform(-160, 40)
        y = rng.uniform(28, 46)
        s = rng.uniform(6, 14)
        uv_sphere(f"Cloud_{i}", (x, y, z), s, cloud_mat,
                  segments=16, rings=8, spec_scale=(1.6, 0.5, 1.0))

    # sun + fill
    sun = spec.get("sun", {})
    energy = sun.get("energy", pal["energy"])
    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = energy
    sun_data.angle = math.radians(sun.get("angle_deg", 2.5))
    sun_data.color = pal["sun"]
    sun_obj = bpy.data.objects.new("Sun", sun_data)
    bpy.context.collection.objects.link(sun_obj)
    az = math.radians(sun.get("azimuth_deg", -35))
    el = math.radians(sun.get("elevation_deg", 38))
    sun_obj.rotation_euler = (math.pi / 2 - el, 0, az)

    fill_data = bpy.data.lights.new("Fill", type="SUN")
    fill_data.energy = max(0.3, energy * 0.18)
    fill_data.angle = math.radians(60)
    fill_data.color = (0.65, 0.75, 1.0)
    fill_obj = bpy.data.objects.new("Fill", fill_data)
    bpy.context.collection.objects.link(fill_obj)
    fill_obj.rotation_euler = (math.radians(55), 0, az + math.pi * 0.8)

    # camera
    cam_spec = spec.get("camera", {})
    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens_unit = "FOV"
    cam_data.angle = math.radians(cam_spec.get("fov", 42))
    cam_obj = bpy.data.objects.new("Camera", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = P(*cam_spec.get("pos", [16, 7, 26]))
    look_at(cam_obj, cam_spec.get("look", [0, 2.5, -12]))
    scene.camera = cam_obj

    # render settings
    frame = spec.get("frame", {})
    scene.frame_start = int(frame.get("start", 1))
    scene.frame_end = int(frame.get("end", 1800))
    scene.render.fps = int(frame.get("fps", 30))
    scene.render.resolution_x = int(spec.get("width", 1920))
    scene.render.resolution_y = int(spec.get("height", 1080))
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    set_engine(scene, "workbench")

    log(f"built scene '{spec.get('name', 'set')}' with {len(bpy.data.objects)} objects")
    return scene


def available_engines(scene):
    try:
        return [e.identifier for e in
                scene.render.bl_rna.properties["engine"].enum_items]
    except Exception:
        return []


def set_engine(scene, engine, samples=32):
    ids = available_engines(scene)
    engine = (engine or "workbench").lower()
    if engine == "cycles":
        scene.render.engine = "CYCLES"
        scene.cycles.samples = samples
        scene.cycles.use_adaptive_sampling = False
        scene.cycles.use_denoising = True
        scene.cycles.seed = 0
    elif engine == "eevee":
        for cand in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
            if not ids or cand in ids:
                scene.render.engine = cand
                break
        try:
            scene.eevee.taa_render_samples = samples
        except Exception:
            pass
    else:
        scene.render.engine = "BLENDER_WORKBENCH"
        sh = scene.display.shading
        sh.light = "STUDIO"
        sh.color_type = "MATERIAL"
        sh.show_shadows = True
        sh.show_cavity = True
        sh.cavity_type = "WORLD"
        sh.curvature_ridge_factor = 1.2
        sh.curvature_valley_factor = 1.0
        sh.background_type = "WORLD"


def render_preview(scene, out_png, engine="workbench", samples=32, res=None):
    set_engine(scene, engine, samples)
    if res:
        scene.render.resolution_x, scene.render.resolution_y = res
        scene.render.resolution_percentage = 100
    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
    scene.render.filepath = os.path.abspath(out_png)
    scene.frame_set(scene.frame_start)
    bpy.ops.render.render(write_still=True)
    log(f"preview -> {out_png}")


def save_blend(out_blend):
    os.makedirs(os.path.dirname(os.path.abspath(out_blend)), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out_blend))
    log(f"saved -> {out_blend}")


# ---------------------------------------------------------------- CLI

def parse_args():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else []
    args = {"spec": None, "out": None, "preview": None, "engine": "workbench",
            "samples": 32, "res": None}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--spec":
            args["spec"] = argv[i + 1]; i += 2
        elif a == "--out":
            args["out"] = argv[i + 1]; i += 2
        elif a == "--preview":
            args["preview"] = argv[i + 1]; i += 2
        elif a == "--engine":
            args["engine"] = argv[i + 1]; i += 2
        elif a == "--samples":
            args["samples"] = int(argv[i + 1]); i += 2
        elif a == "--res":
            w, h = argv[i + 1].lower().split("x")
            args["res"] = (int(w), int(h)); i += 2
        else:
            i += 1
    return args


def main():
    args = parse_args()
    if not args["spec"] or not args["out"]:
        raise SystemExit("usage: --spec scene_spec.json --out scene.blend "
                         "[--preview png] [--engine workbench|eevee|cycles] "
                         "[--samples 32] [--res 960x540]")
    with open(args["spec"], "r", encoding="utf-8") as f:
        spec = json.load(f)
    scene = build_scene(spec)
    # Save first: the preview override (smaller resolution) must not leak into
    # the production .blend that SheepIt/Colab will render at full size.
    save_blend(args["out"])
    if args["preview"]:
        render_preview(scene, args["preview"], args["engine"], args["samples"], args["res"])


if __name__ == "__main__":
    main()
