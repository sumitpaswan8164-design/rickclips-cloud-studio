"""Generate RickClips_Blender_Preview.ipynb (nbformat 4.5, pure JSON).

Run:  python cloud/colab/build_notebook.py
No nbformat dependency needed; the notebook is validated with plain json.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "RickClips_Blender_Preview.ipynb")


def md(text):
    return {"cell_type": "markdown", "metadata": {}, "source": text.strip("\n").splitlines(keepends=True)}


def code(text):
    return {
        "cell_type": "code",
        "execution_count": None,
        "metadata": {},
        "outputs": [],
        "source": text.strip("\n").splitlines(keepends=True),
    }


CELLS = [
    md("""
# RickClips Cloud Studio — free Google Colab Blender preview

Renders a low-sample **Cycles preview** of a RickClips set built with the studio's
Blender scripts. Everything here runs on a **free Colab runtime** — no paid APIs,
no GPU credits, no Colab Pro features.

## How to use
1. Build a production locally first:
   `node orchestrator/scripts/rickclips.mjs new my-short --idea "..."` →
   `node orchestrator/scripts/rickclips.mjs blender my-short` →
   `node orchestrator/scripts/rickclips.mjs colab my-short`
2. In Colab: **File → Upload notebook** → this file.
3. **Runtime → Change runtime type → T4 GPU** (optional; CPU works but is slower).
4. Run the cells top to bottom. When asked, upload `output/previews/<slug>-colab.zip`.
5. The last cell downloads a zip with preview stills.

## Free-tier limits (as of 2026)
- Free Colab sessions are **interactive only**: no API, no scheduled or background runs.
- GPU type and availability are **not guaranteed**; sessions disconnect after idle
  time (roughly 30–90 min) or after the free daily compute allowance is used.
- Free runtimes are ephemeral: files not downloaded are lost on disconnect.
- Previews here are **stills only** (a few frames at 960×540). Final 1800-frame
  renders happen locally or via SheepIt / GitHub Actions.
"""),
    code("""
# 1) Runtime check
import os, shutil, subprocess, sys, textwrap

print("Python:", sys.version.split()[0])
print("CPU cores:", os.cpu_count())
try:
    gpu = subprocess.run(
        ["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"],
        capture_output=True, text=True, timeout=20,
    )
    print("GPU:", gpu.stdout.strip() or gpu.stderr.strip() or "nvidia-smi returned nothing")
except Exception as e:
    print("GPU: not visible (", e, ") — preview will run on CPU, slower.")
"""),
    code("""
# 2) Get a free Blender build (preinstalled by download.blender.org or apt)
import glob, os, re, shutil, subprocess, tarfile, urllib.request

def find_blender():
    for c in [shutil.which("blender")] + glob.glob("/opt/blender*/blender") + glob.glob("/content/blender*/blender"):
        if c and os.path.exists(c):
            return c
    return None

def install_blender():
    # Preferred: official Linux tarball (free, GPL). Pick the newest 5.x/4.x listed.
    try:
        base = "https://download.blender.org/release/"
        html = urllib.request.urlopen(base, timeout=30).read().decode("utf-8", "ignore")
        versions = sorted(set(re.findall(r"(Blender\\d+\\.\\d+)", html)), reverse=True)
        print("Release folders:", versions[:6])
        for v in versions:
            listing = urllib.request.urlopen(base + v + "/", timeout=30).read().decode("utf-8", "ignore")
            names = re.findall(r'href="(blender-[0-9.]+-linux-x64\\.tar\\.xz)"', listing)
            if not names:
                continue
            name = sorted(names, reverse=True)[0]
            url = base + v + "/" + name
            print("Downloading", url)
            dst = "/content/" + name
            urllib.request.urlretrieve(url, dst)
            with tarfile.open(dst) as tf:
                tf.extractall("/content")
            exe = glob.glob("/content/blender-*/blender")
            if exe:
                os.chmod(exe[0], 0o755)
                return exe[0]
    except Exception as e:
        print("Tarball download failed:", e)
    # Fallback: Ubuntu package from apt (older Blender, basic API is compatible)
    subprocess.run(["apt-get", "-qq", "update"], check=False)
    subprocess.run(["apt-get", "-qq", "-y", "install", "blender"], check=False)
    return shutil.which("blender")

BLENDER = find_blender() or install_blender()
print("Blender:", BLENDER)
!$BLENDER --version | head -n 2
"""),
    code("""
# 3) Upload the package made by:  rickclips.mjs colab <slug>
from google.colab import files

uploaded = files.upload()
zip_name = next(iter(uploaded))
print("Uploaded:", zip_name, len(uploaded[zip_name]), "bytes")
"""),
    code("""
# 4) Extract it
import os, zipfile

WORK = "/content/rickclips"
os.makedirs(WORK, exist_ok=True)
with zipfile.ZipFile(zip_name) as z:
    z.extractall(WORK)
for root, dirs, fs in os.walk(WORK):
    for f in fs:
        print(os.path.relpath(os.path.join(root, f), WORK))
"""),
    code("""
# 5) Render a low-sample Cycles preview (GPU if available, CPU otherwise)
import glob, os, subprocess, time

os.makedirs("/content/rickclips_preview", exist_ok=True)
out_blend = "/content/rickclips_preview/preview.blend"
out_png = "/content/rickclips_preview/preview_cycles.png"

blends = glob.glob(f"{WORK}/**/*.blend", recursive=True)
specs = glob.glob(f"{WORK}/**/scene_spec.json", recursive=True)
scripts = glob.glob(f"{WORK}/**/blender/scripts/*.py", recursive=True)
scripts_dir = os.path.dirname(scripts[0]) if scripts else None
scene_script = os.path.join(scripts_dir, "rickclips_scene.py") if scripts_dir else None

if blends:
    print("Using uploaded blend:", blends[0])
    cmd = [BLENDER, "-b", blends[0], "--factory-startup", "-P", scene_script,
           "--", "--out", "/content/rickclips_preview", "--frames", "1-2",
           "--engine", "cycles", "--samples", "24", "--percent", "50"]
elif scene_script and specs:
    print("Building from spec:", specs[0])
    cmd = [BLENDER, "-b", "--factory-startup", "-P", scene_script,
           "--", "--spec", specs[0], "--out", out_blend,
           "--preview", out_png, "--engine", "cycles", "--samples", "24", "--res", "960x540"]
else:
    raise SystemExit("Package has neither a .blend nor a scene_spec.json — rebuild it with: rickclips.mjs colab <slug>")

t0 = time.time()
r = subprocess.run(cmd, capture_output=True, text=True)
print(r.stdout[-2500:])
print(r.stderr[-1500:])
print("exit:", r.returncode, "in", round(time.time() - t0, 1), "s")

pngs = sorted(glob.glob("/content/rickclips_preview/*.png"))
if not pngs or r.returncode != 0:
    print("Cycles preview failed or wrote no PNG — retrying with Workbench (always works headless).")
    if blends:
        cmd2 = [BLENDER, "-b", blends[0], "--factory-startup", "-P", scene_script,
                "--", "--out", "/content/rickclips_preview", "--frames", "1-2",
                "--engine", "workbench", "--percent", "50"]
        r2 = subprocess.run(cmd2, capture_output=True, text=True)
    else:
        cmd2 = [BLENDER, "-b", "--factory-startup", "-P", scene_script,
                "--", "--spec", specs[0], "--out", out_blend,
                "--preview", out_png, "--engine", "workbench", "--res", "960x540"]
        r2 = subprocess.run(cmd2, capture_output=True, text=True)
    print(r2.stdout[-1500:])
    pngs = sorted(glob.glob("/content/rickclips_preview/*.png"))

print("PNGs:", pngs)
assert pngs, "No preview image was produced."
from IPython.display import Image, display
for p in pngs[:3]:
    display(Image(filename=p))
"""),
    code("""
# 6) Zip the previews and download them
import shutil
from google.colab import files

bundle = "/content/rickclips_preview_bundle"
shutil.make_archive(bundle, "zip", "/content/rickclips_preview")
print("Bundle:", bundle + ".zip", os.path.getsize(bundle + ".zip"), "bytes")
files.download(bundle + ".zip")
"""),
    md("""
## Recording a real run

The studio keeps Colab at `needs-manual` until a real run is recorded:

1. Put the downloaded preview PNGs under `output/previews/<slug>_colab/`.
2. Append a row to `docs/TEST_REPORT.md` (date, runtime type, GPU name, run
   time, files) and set the production's cloud status with a manual note.
3. Free Colab cannot be automated from a script — that is expected, not a bug.
"""),
]

NB = {
    "cells": CELLS,
    "metadata": {
        "colab": {"provenance": [], "gpuType": "T4", "toc_visible": True},
        "kernelspec": {"display_name": "Python 3", "name": "python3"},
        "language_info": {"name": "python"},
        "accelerator": "GPU",
    },
    "nbformat": 4,
    "nbformat_minor": 5,
}


def main():
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        json.dump(NB, f, indent=1, ensure_ascii=False)
        f.write("\n")
    print(f"wrote {OUT} ({len(CELLS)} cells)")


if __name__ == "__main__":
    main()
