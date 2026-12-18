"""Package a validated .blend for manual upload to the free SheepIt render farm.

Usage:
  python cloud/sheepit/package_sheepit.py --blend productions/x/blender/x.blend \
      --out output/previews/x-sheepit.zip --name x --frames 1-1800
  [--blender "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe"]
  [--no-pack] [--samples 64] [--engine cycles]

Steps:
  1. Verify the blend exists and export its manifest via Blender
     (blender/scripts/export_manifest.py).
  2. Pack external files into a copy of the blend (default; --no-pack to skip),
     then re-export the manifest and confirm there are no missing images.
  3. Force PNG output, frame range and Cycles settings inside the packed copy.
  4. Zip the packed blend + job.json + README + studio preview script.

Prints one machine-readable line:
  SHEEPIT_PACKAGE {"zip": "...", "frames": "...", ...}

SheepIt has no public submission API — the zip is uploaded manually at
https://www.sheepit-renderfarm.com (see cloud/sheepit/README.md).
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile

DEFAULT_BLENDERS = [
    r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe",
    r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe",
    r"C:\Program Files\Blender Foundation\Blender 4.5\blender.exe",
]


def find_blender(explicit=None):
    cands = [explicit, os.environ.get("BLENDER")] + DEFAULT_BLENDERS + ["/usr/bin/blender"]
    for c in cands:
        if c and os.path.exists(c):
            return c
    which = shutil.which("blender")
    return which


def parse_range(text):
    text = str(text).strip()
    if "-" in text:
        a, b = text.split("-", 1)
        a, b = int(a), int(b)
    else:
        a = b = int(text)
    if a < 1 or b < a:
        raise ValueError(f"invalid frame range: {text}")
    return a, b


PREP_SCRIPT = r'''
import bpy, json, os, sys
argv = sys.argv
argv = argv[argv.index("--") + 1:] if "--" in argv else []
start, end, samples, engine = int(argv[0]), int(argv[1]), int(argv[2]), argv[3]
scene = bpy.context.scene
scene.frame_start = start
scene.frame_end = end
scene.frame_step = 1
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.image_settings.compression = 15
scene.render.use_file_extension = True
scene.render.filepath = "//sheepit_frames/frame_"
scene.render.film_transparent = False
if engine == "cycles":
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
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
else:
    scene.render.engine = "BLENDER_WORKBENCH"
bpy.ops.wm.save_mainfile()
print("[sheepit] prepared engine=%s frames=%d-%d samples=%d res=%dx%d" % (scene.render.engine, start, end, samples, scene.render.resolution_x, scene.render.resolution_y), flush=True)
'''


def run_blender(blender, blend, script, args, timeout=300):
    full = [blender, "-b", blend, "--factory-startup", "-P", script, "--"] + args
    return subprocess.run(full, capture_output=True, text=True, timeout=timeout)


def manifest(blender, export_script, blend):
    r = run_blender(blender, blend, export_script, [])
    if r.returncode != 0:
        raise RuntimeError("manifest export failed: " + (r.stderr or r.stdout)[-500:])
    text = r.stdout
    s, e = text.find("{"), text.rfind("}")
    if s < 0 or e <= s:
        raise RuntimeError("manifest JSON not found in Blender output")
    return json.loads(text[s:e + 1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--blend", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--name", default=None)
    ap.add_argument("--frames", default="1-1800")
    ap.add_argument("--blender", default=None)
    ap.add_argument("--no-pack", action="store_true")
    ap.add_argument("--samples", type=int, default=64)
    ap.add_argument("--engine", default="cycles", choices=["cycles", "eevee", "workbench"])
    ap.add_argument("--export-script", default=None,
                    help="path to blender/scripts/export_manifest.py (auto-detected)")
    args = ap.parse_args()

    blend = os.path.abspath(args.blend)
    if not os.path.exists(blend):
        print(f"blend not found: {blend}", file=sys.stderr)
        sys.exit(1)
    if not blend.lower().endswith(".blend"):
        print("not a .blend file", file=sys.stderr)
        sys.exit(1)
    try:
        start, end = parse_range(args.frames)
    except ValueError as e:
        print(str(e), file=sys.stderr)
        sys.exit(1)

    name = args.name or os.path.splitext(os.path.basename(blend))[0]
    blender = find_blender(args.blender)
    if not blender:
        print("Blender not found — pass --blender or set BLENDER", file=sys.stderr)
        sys.exit(1)

    here = os.path.dirname(os.path.abspath(__file__))
    root = os.path.abspath(os.path.join(here, "..", ".."))
    export_script = args.export_script or os.path.join(root, "blender", "scripts", "export_manifest.py")
    if not os.path.exists(export_script):
        print(f"export_manifest.py not found at {export_script}", file=sys.stderr)
        sys.exit(1)

    src_manifest = manifest(blender, export_script, blend)

    tmpdir = tempfile.mkdtemp(prefix="rickclips-sheepit-")
    try:
        packed_blend = os.path.join(tmpdir, f"{name}_sheepit.blend")
        pack_lines = [
            "import bpy, sys",
            f"bpy.ops.wm.open_mainfile(filepath=r'''{blend}''')",
        ]
        if not args.no_pack:
            pack_lines += [
                "try:",
                "    bpy.ops.file.pack_all()",
                "except Exception as e:",
                "    print('[sheepit] pack_all warning:', e)",
                "for img in bpy.data.images:",
                "    if img.source == 'FILE' and img.filepath:",
                "        try:",
                "            if not img.packed_file: img.pack()",
                "        except Exception: pass",
            ]
        pack_lines += [
            f"bpy.ops.wm.save_as_mainfile(filepath=r'''{packed_blend}''')",
            "print('[sheepit] packed copy saved')",
        ]
        pack_script = os.path.join(tmpdir, "pack.py")
        with open(pack_script, "w", encoding="utf-8") as f:
            f.write("\n".join(pack_lines) + "\n")
        r = run_blender(blender, blend, pack_script, [])
        if r.returncode != 0 or not os.path.exists(packed_blend):
            print("pack step failed: " + (r.stderr or r.stdout)[-800:], file=sys.stderr)
            sys.exit(1)

        # prepare render settings in the packed copy
        prep_script = os.path.join(tmpdir, "prep.py")
        with open(prep_script, "w", encoding="utf-8") as f:
            f.write(PREP_SCRIPT)
        r = run_blender(blender, packed_blend, prep_script,
                        [str(start), str(end), str(args.samples), args.engine])
        if r.returncode != 0:
            print("prepare step failed: " + (r.stderr or r.stdout)[-800:], file=sys.stderr)
            sys.exit(1)

        packed_manifest = manifest(blender, export_script, packed_blend)
        missing = packed_manifest.get("missing_images", [])
        external = packed_manifest.get("external_paths", [])
        if missing:
            print(f"missing external images after packing: {missing}", file=sys.stderr)
            sys.exit(2)

        out = os.path.abspath(args.out)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        job = {
            "name": name,
            "blend": f"{name}_sheepit.blend",
            "frames": f"{start}-{end}",
            "frameCount": end - start + 1,
            "fps": packed_manifest.get("fps"),
            "resolution": packed_manifest.get("resolution"),
            "engine": packed_manifest.get("engine"),
            "samples": args.samples,
            "outputFormat": "PNG",
            "outputPattern": "frame_####.png",
            "sourceBlend": os.path.basename(blend),
            "packed": not args.no_pack,
            "missingImages": missing,
            "objects": packed_manifest.get("objects"),
            "sourceBlender": packed_manifest.get("blender"),
        }
        readme = (
            f"SheepIt job package for '{name}'\n"
            f"Frames: {start}-{end} ({end - start + 1}) · PNG · engine {packed_manifest.get('engine')}\n\n"
            "Manual upload steps (SheepIt has no public API):\n"
            " 1. Create a free account at https://www.sheepit-renderfarm.com\n"
            " 2. Upload this zip as a new project/job (output: PNG, frames as in job.json).\n"
            " 3. Wait for the free queue (priority grows with contributed points).\n"
            " 4. Download the frames and validate:\n"
            "      python cloud/sheepit/validate_frames.py --dir <folder> --expect <frameCount>\n"
        )
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            z.write(packed_blend, f"{name}/{name}_sheepit.blend")
            z.writestr(f"{name}/job.json", json.dumps(job, indent=2) + "\n")
            z.writestr(f"{name}/README.txt", readme)
        with zipfile.ZipFile(out) as z:
            bad = z.testzip()
            n = len(z.namelist())
        if bad:
            print(f"zip integrity check failed at {bad}", file=sys.stderr)
            sys.exit(3)

        summary = {
            "zip": out, "name": name, "frames": f"{start}-{end}", "frameCount": end - start + 1,
            "bytes": os.path.getsize(out), "entries": n, "blend": os.path.basename(packed_blend),
            "packed": not args.no_pack, "missing_images": missing,
            "external_paths": external, "objects": packed_manifest.get("objects"),
            "engine": packed_manifest.get("engine"), "fps": packed_manifest.get("fps"),
            "resolution": packed_manifest.get("resolution"),
            "source_missing_images": src_manifest.get("missing_images", []),
        }
        print("SHEEPIT_PACKAGE " + json.dumps(summary))
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


if __name__ == "__main__":
    main()
