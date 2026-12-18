"""Print a JSON manifest for a .blend file (Blender 5.3+).

Usage:
  blender -b file.blend --factory-startup -P export_manifest.py -- --out manifest.json

Used by the SheepIt packager to detect unpacked/external assets.
"""

import bpy
import json
import os
import sys


def main():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else []
    out = None
    if "--out" in argv:
        out = argv[argv.index("--out") + 1]

    scene = bpy.context.scene
    images = []
    for img in bpy.data.images:
        if img.source == "FILE":
            images.append({
                "name": img.name,
                "filepath": bpy.path.abspath(img.filepath),
                "packed": img.packed_file is not None,
                "exists": os.path.exists(bpy.path.abspath(img.filepath)) if img.filepath else False,
            })

    manifest = {
        "file": bpy.data.filepath,
        "blender": bpy.app.version_string,
        "scene": scene.name,
        "frames": [scene.frame_start, scene.frame_end],
        "fps": scene.render.fps,
        "resolution": [scene.render.resolution_x, scene.render.resolution_y],
        "engine": scene.render.engine,
        "camera": scene.camera.name if scene.camera else None,
        "objects": len(bpy.data.objects),
        "meshes": len(bpy.data.meshes),
        "materials": len(bpy.data.materials),
        "lights": len([o for o in bpy.data.objects if o.type == "LIGHT"]),
        "cameras": len([o for o in bpy.data.objects if o.type == "CAMERA"]),
        "images": images,
        "external_paths": [p for p in bpy.utils.blend_paths(absolute=True)],
        "missing_images": [i["filepath"] for i in images if not i["packed"] and not i["exists"]],
    }
    text = json.dumps(manifest, indent=2)
    if out:
        with open(out, "w", encoding="utf-8") as f:
            f.write(text)
        print(f"[manifest] wrote {out}", flush=True)
    else:
        print(text, flush=True)


if __name__ == "__main__":
    main()
