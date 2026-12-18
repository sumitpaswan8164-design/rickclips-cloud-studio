# SheepIt distributed frames (free render farm)

SheepIt is a free, community-powered render farm. You earn points by rendering
for others and spend them on your own jobs. There is **no public submission
API** — the studio prepares a validated zip and a checklist, and the upload
itself is a manual browser step. `cloud.sheepit.status` stays `needs-manual`
until a real run is recorded in `docs/TEST_REPORT.md`.

## Flow

```powershell
node orchestrator/scripts/rickclips.mjs blender my-short
node orchestrator/scripts/rickclips.mjs sheepit my-short --frames 1-1800
```

This runs `package_sheepit.py`:

1. Exports the `.blend` manifest with `blender/scripts/export_manifest.py`.
2. Saves a copy of the blend with all external images packed (`pack_all` + per-image `pack()`).
3. Re-exports the manifest and **fails** if any image is still missing.
4. Forces PNG output, the requested frame range, and Cycles samples into the copy.
5. Zips `my-short/my-short_sheepit.blend`, `job.json` and `README.txt` into
   `output/previews/<slug>-sheepit.zip` and runs a zip integrity check.

It writes `productions/<slug>/cloud/sheepit-checklist.md`.

## Manual submission

1. Create a free account at <https://www.sheepit-renderfarm.com>.
2. Upload `output/previews/<slug>-sheepit.zip` as a new job (PNG output,
   frames from `job.json`). You can also run the free SheepIt client and log
   in — no paid tier is needed.
3. Wait in the free queue. New accounts with few contributed points can wait
   hours or longer; rendering priority grows as you render for others.
4. Download the PNG frames into e.g. `output/blender-frames/<slug>/`.
5. Validate:

```powershell
python cloud/sheepit/validate_frames.py --dir output/blender-frames/my-short --expect 1800
```

6. Encode frames with FFmpeg (or composite as a layer in Remotion), then record
   the real run in `docs/TEST_REPORT.md`.

## Notes and limits

- Free only: no paid priority, no render-farm credits purchased.
- SheepIt is for **Blender** jobs. The three.js/Canvas/Remotion parts of the
  studio render locally or on GitHub Actions.
- Cycles CPU rendering on farm nodes is slower than a local GPU but needs no
  GPU on your machine; keep samples modest (32–64) and resolution 1920×1080.
- Packed textures make the zip self-contained; very large textures make the
  upload slow, so prefer procedural materials.
- `validate_frames.py --any-size` skips the 1920×1080 check if you rendered a
  different size on purpose.
- Blank-frame detection needs Pillow (`pip install pillow`, free); without it
  the validator still checks numbering, PNG headers, sizes and file integrity.
