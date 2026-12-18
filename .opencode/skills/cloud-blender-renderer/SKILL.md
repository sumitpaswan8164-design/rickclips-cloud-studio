---
name: cloud-blender-renderer
description: Prepare and run free cloud rendering for RickClips Cloud Studio: Google Colab Blender previews, SheepIt distributed frames, and GitHub Actions Remotion renders. Use when the user asks to render in the cloud, set up Colab/SheepIt/Actions, package a .blend, validate frames, or troubleshoot a cloud render.
---

# Cloud Blender / Remotion renderer

Zero budget only. Colab, SheepIt and GitHub Actions free allowances are
limited and partly manual; never claim a cloud run succeeded without a real
recorded run in `docs/TEST_REPORT.md`.

## 1. Google Colab — interactive Blender previews

Files: `cloud/colab/RickClips_Blender_Preview.ipynb`, guide in
`cloud/colab/README.md`.

Prepare locally:

```powershell
node orchestrator/scripts/rickclips.mjs colab <slug>
```

This validates the notebook JSON, zips the production's Blender scripts, spec,
blend and previews into `output/previews/<slug>-colab.zip`, and writes
`productions/<slug>/cloud/colab-instructions.md`. The notebook itself
(`cloud/colab/RickClips_Blender_Preview.ipynb`) is uploaded separately to Colab.

Manual steps (user):

1. Open https://colab.research.google.com → File → Upload notebook → the `.ipynb`.
2. Runtime → Change runtime type → T4 GPU (free; availability not guaranteed).
3. Run the cells: the notebook downloads a free Blender Linux build, asks for
   the `<slug>-colab.zip` upload, extracts it, renders 1–2 preview stills at
   960x540 with Cycles (24 samples; Workbench fallback), then zips and
   downloads them.
4. Save the bundle in `output/previews/<slug>_colab/` and record the run in
   `docs/TEST_REPORT.md`.

Limits: free sessions are interactive, time-limited and can be reclaimed;
no background jobs; GPU is not guaranteed; disk is ephemeral. Do not use Colab
for final 1800-frame renders.

## 2. SheepIt — distributed Blender frames

Files: `cloud/sheepit/package_sheepit.py`, `validate_frames.py`,
`README.md` (full guide).

Prepare:

```powershell
node orchestrator/scripts/rickclips.mjs sheepit <slug>
# or directly
python cloud/sheepit/package_sheepit.py --blend productions/<slug>/blender/<slug>.blend --out output/previews/<slug>-sheepit.zip --frames 1-1800
```

The packager:
- opens the `.blend` with Blender and lists external paths (`export_manifest.py`),
- packs all external images into a copy of the blend, re-exports the manifest
  and **fails** if any image is still missing,
- forces PNG output, frame range and Cycles samples inside the copy,
- writes `job.json` (frames, output pattern, resolution, fps, engine, samples),
- zips the packed `.blend` + `job.json` + README and checks zip integrity,
- the orchestrator writes `productions/<slug>/cloud/sheepit-checklist.md`.

Validation after download (numbering, PNG headers, size, corrupt/blank frames):
optional `pip install pillow` enables blank-frame detection; without Pillow the
validator still checks numbering, PNG structure, sizes and truncation.

```powershell
python cloud/sheepit/validate_frames.py --dir output/blender-frames/<slug> --expect 1800
```

Checks count, naming, dimensions and blank frames (mean/std thresholds).

Manual steps (user): create a free SheepIt account, install the client, add the
project zip, set the frame range from `job.json`, submit, wait in the queue,
download frames. SheepIt has no public submission API and priority depends on
contributed points. Document the queue/points reality in the report.

## 3. GitHub Actions — Remotion final render

Active workflow: `.github/workflows/render.yml` (guide in
`cloud/github-actions/README.md`).

Trigger manually (Actions → render → Run workflow) with inputs:
`composition` (default `RickClipsShort`), `props` (repo-relative
`timeline.json`, e.g. `productions/<slug>/timeline.json`), `frames`
(e.g. `0-299`; empty = all 1800), `crf`, `scale`. Or from the CLI:

```powershell
gh workflow run render.yml -f composition=RickClipsShort -f props=productions/<slug>/timeline.json -f frames=0-299 -f crf=16 -f scale=1
```

The job uses `ubuntu-latest`, Node 22, `npm ci`, regenerates generated audio
if it is missing from the checkout, renders with `--gl=swangle` (software GL;
no GPU on free runners) and `--image-format=png` (JPEG frames would produce
`yuvj420p` instead of `yuv420p`), runs `ffprobe`, uploads the MP4 as an artifact
(14-day retention).

Limits: public repos = free standard-runner minutes (fair use); private repos =
2,000 min/month shared with other jobs. Standard runners have no GPU; the job
cap is 45 minutes, so render the 60 s film in chunks (six 300-frame ranges) and
stitch locally with `ffmpeg -f concat -c copy`. Never request paid larger/GPU
runners. No secrets are needed.

## 4. Local fallback

If cloud is unavailable, render locally:

```powershell
node orchestrator/scripts/rickclips.mjs render <slug> --chunk 300
```

Cloud is an accelerator, never a dependency: the local path must always work.

## 5. Troubleshooting quick table

| Symptom | Fix |
|---|---|
| Colab: `blender: command not found` | re-run install cell; check `/content/blender/blender` |
| Colab: Eevee crashes headless | use Cycles (`--engine cycles --samples 32`) |
| SheepIt: missing textures | pack all (`bpy.ops.file.pack_all()`), repackage |
| SheepIt: frames blank | check camera/frame range; render 1 frame locally first |
| Actions: GL context error | use `--gl=swangle`, not `angle` |
| Actions: timeout | render fewer frames per job, split ranges |
| Artifact too big | raise CRF / lower bitrate, upload zip of frames instead |

## 6. Honesty rules

- Colab/SheepIt/GitHub need account authorization and manual execution; mark
  them `needs-manual` in state until the user runs them.
- Record what was actually tested (notebook JSON validity, package contents,
  workflow YAML) separately from "service run".
- If a free tier cannot provide a feature (e.g., guaranteed GPU, API
  submission), document the limitation and the alternative used.
