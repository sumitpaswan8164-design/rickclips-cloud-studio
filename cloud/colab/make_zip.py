"""Package a production for a free Google Colab preview run.

Usage:
  python cloud/colab/make_zip.py --root <studio root> --slug <slug> --out output/previews/<slug>-colab.zip

Includes: blender scripts, the production's scene spec, .blend (if built),
manifest and preview stills, plus a short instructions file.
"""
import argparse
import json
import os
import sys
import zipfile


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--slug", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    root = os.path.abspath(args.root)
    out = os.path.abspath(args.out)
    prod = os.path.join(root, "productions", args.slug)
    if not os.path.isdir(prod):
        print(f"production not found: {prod}", file=sys.stderr)
        sys.exit(1)

    files = []
    scripts_dir = os.path.join(root, "blender", "scripts")
    for name in sorted(os.listdir(scripts_dir)):
        if name.endswith(".py"):
            files.append((os.path.join(scripts_dir, name), f"blender/scripts/{name}"))

    bdir = os.path.join(prod, "blender")
    if os.path.isdir(bdir):
        for name in ("scene_spec.json", f"{args.slug}.blend", "manifest.json"):
            p = os.path.join(bdir, name)
            if os.path.exists(p):
                files.append((p, f"production/blender/{name}"))
        pdir = os.path.join(bdir, "previews")
        if os.path.isdir(pdir):
            for name in sorted(os.listdir(pdir)):
                if name.lower().endswith(".png"):
                    files.append((os.path.join(pdir, name), f"production/blender/previews/{name}"))
    else:
        print(f"warning: {bdir} missing — run 'blender {args.slug}' first", file=sys.stderr)

    if not any(dst.endswith("scene_spec.json") for _, dst in files):
        tmpl = os.path.join(root, "blender", "templates", "scene_spec.example.json")
        if os.path.exists(tmpl):
            files.append((tmpl, "production/blender/scene_spec.json"))

    os.makedirs(os.path.dirname(out), exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for src, dst in files:
            z.write(src, dst)
        z.writestr(
            "README.txt",
            f"RickClips Colab preview package for '{args.slug}'.\n"
            "Upload this zip when the notebook's upload cell asks for it.\n"
            "Generated locally by cloud/colab/make_zip.py.\n",
        )

    with zipfile.ZipFile(out) as z:
        bad = z.testzip()
        names = z.namelist()
    size = os.path.getsize(out)
    if bad:
        print(f"zip integrity check failed at {bad}", file=sys.stderr)
        sys.exit(2)
    print("COLAB_ZIP " + json.dumps({
        "out": out, "slug": args.slug, "files": len(names), "bytes": size,
        "has_blend": any(n.endswith(".blend") for n in names),
    }))


if __name__ == "__main__":
    main()
