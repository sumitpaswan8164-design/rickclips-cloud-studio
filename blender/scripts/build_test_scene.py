"""Build a tiny validation scene without an external spec.

Usage:
  blender -b --factory-startup -P build_test_scene.py -- --out test.blend --preview test.png

This is the smoke test for the Blender pipeline: procedural set, save, and one
Workbench preview frame.
"""

import bpy
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from rickclips_scene import build_scene, render_preview, save_blend  # noqa: E402


SPEC = {
    "name": "test-set",
    "seed": 11,
    "palette": "day",
    "ground": {"color": [0.47, 0.39, 0.23]},
    "road": {"width": 6, "length": 140, "color": [0.34, 0.29, 0.25]},
    "buildings": [
        {"x": -12, "z": -14, "w": 6, "d": 7, "h": 5,
         "color": [0.78, 0.55, 0.36], "roof": "gable",
         "roof_color": [0.42, 0.18, 0.15]},
        {"x": 12, "z": -22, "w": 5, "d": 6, "h": 4,
         "color": [0.62, 0.66, 0.55], "roof": "flat",
         "roof_color": [0.3, 0.3, 0.28]},
    ],
    "trees": [
        {"x": 8, "z": -6, "h": 7, "r": 1.8},
        {"x": -18, "z": 2, "h": 6, "r": 1.5},
    ],
    "fence": {"from": [-16, 6], "to": [16, 6], "count": 14},
    "clouds": {"count": 5},
    "camera": {"pos": [14, 6, 22], "look": [0, 2.4, -10], "fov": 42},
    "sun": {"angle_deg": 2.5, "azimuth_deg": -35, "elevation_deg": 40, "energy": 4.0},
    "frame": {"start": 1, "end": 1800, "fps": 30},
}


def parse_args():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else []
    args = {"out": "test_scene.blend", "preview": None}
    i = 0
    while i < len(argv):
        if argv[i] == "--out":
            args["out"] = argv[i + 1]; i += 2
        elif argv[i] == "--preview":
            args["preview"] = argv[i + 1]; i += 2
        else:
            i += 1
    return args


def main():
    args = parse_args()
    scene = build_scene(SPEC)
    save_blend(args["out"])
    if args["preview"]:
        render_preview(scene, args["preview"], "workbench", 16, (960, 540))
    # machine-readable marker for the orchestrator
    print("[rickclips] TEST_SCENE_OK " + json.dumps({
        "out": os.path.abspath(args["out"]),
        "preview": os.path.abspath(args["preview"]) if args["preview"] else None,
        "objects": len(bpy.data.objects),
    }), flush=True)


if __name__ == "__main__":
    main()
