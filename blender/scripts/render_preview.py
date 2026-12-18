"""Render a preview from an existing .blend (Blender 5.3+).

Usage:
  blender -b <file.blend> --factory-startup -P render_preview.py -- \
      --out out_dir --frames 1-3 [--engine workbench|eevee|cycles] \
      [--samples 32] [--percent 50] [--mp4 preview.mp4]

PNG sequence naming: frame_####.png in --out.
"""

import bpy
import os
import sys


def log(msg):
    print(f"[rickclips-preview] {msg}", flush=True)


def parse_args():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else []
    args = {"out": None, "frames": None, "engine": "workbench", "samples": 32,
            "percent": 100, "mp4": None}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--out":
            args["out"] = argv[i + 1]; i += 2
        elif a == "--frames":
            f = argv[i + 1]
            if "-" in f:
                a1, a2 = f.split("-")
                args["frames"] = (int(a1), int(a2))
            else:
                args["frames"] = (int(f), int(f))
            i += 2
        elif a == "--engine":
            args["engine"] = argv[i + 1]; i += 2
        elif a == "--samples":
            args["samples"] = int(argv[i + 1]); i += 2
        elif a == "--percent":
            args["percent"] = int(argv[i + 1]); i += 2
        elif a == "--mp4":
            args["mp4"] = argv[i + 1]; i += 2
        else:
            i += 1
    return args


def set_engine(scene, engine, samples):
    engine = engine.lower()
    if engine == "cycles":
        scene.render.engine = "CYCLES"
        scene.cycles.samples = samples
        scene.cycles.use_adaptive_sampling = False
        scene.cycles.seed = 0
        try:
            scene.cycles.device = "GPU"
            prefs = bpy.context.preferences.addons["cycles"].preferences
            prefs.compute_device_type = "CUDA"
            prefs.get_devices()
            for d in prefs.devices:
                d.use = True
        except Exception as e:
            log(f"GPU unavailable, using CPU: {e}")
            scene.cycles.device = "CPU"
    elif engine == "eevee":
        ids = []
        try:
            ids = [e.identifier for e in scene.render.bl_rna.properties["engine"].enum_items]
        except Exception:
            pass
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


def main():
    args = parse_args()
    if not args["out"]:
        raise SystemExit("usage: --out dir [--frames a-b] [--engine ...]")
    os.makedirs(args["out"], exist_ok=True)
    scene = bpy.context.scene
    set_engine(scene, args["engine"], args["samples"])
    scene.render.resolution_percentage = args["percent"]
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.join(os.path.abspath(args["out"]), "frame_")

    if args["frames"]:
        scene.frame_start, scene.frame_end = args["frames"]
    scene.frame_step = 1

    log(f"rendering frames {scene.frame_start}-{scene.frame_end} "
        f"engine={scene.render.engine} at {scene.render.resolution_x}x"
        f"{scene.render.resolution_y} ({args['percent']}%)")
    bpy.ops.render.render(animation=True)

    if args["mp4"]:
        # Blender's built-in FFMPEG encode of the rendered sequence.
        scene.render.image_settings.file_format = "FFMPEG"
        scene.render.ffmpeg.format = "MPEG4"
        scene.render.ffmpeg.codec = "H264"
        scene.render.ffmpeg.constant_rate_factor = "HIGH"
        scene.render.filepath = os.path.abspath(args["mp4"])
        bpy.ops.render.render(animation=True)
        log(f"mp4 -> {args['mp4']}")
    log("done")


if __name__ == "__main__":
    main()
