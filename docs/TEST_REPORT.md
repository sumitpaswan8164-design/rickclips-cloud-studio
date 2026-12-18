# Test Report — RickClips Cloud Studio

Generated: 2026-12-18 12:10:38 (full run)

**Result: 16/16 tests passed.**

## Small test project

- Slug: `studio-smoke` — idea: "Studio smoke test: a tiny town with a big problem"
- 6 scenes × 300 frames = 1800 frames (60.0 s), 1920×1080, 30 fps
- Tests render a 10-frame range (`output/final/studio-smoke_0-9.mp4`) and two small Remotion test compositions. **No full 60 s render was run during testing** — a full render is the next production step, after the tests pass.

## Environment

- Machine: AMD A4-5000 APU with Radeon(TM) HD Graphics · 3537 MB RAM · win32 10.0.19045 · x64
- Node v24.21.0 · npm 11.19.0 · Remotion 4.0.549
- FFmpeg: ffmpeg version 9.0.2-full_build-www.gyan.dev Copyright (c) 2000-2026 the FFmpeg developers
- Python: Python 3.11.7
- Blender: Blender 5.3.1 @ C:\Program Files\Blender Foundation\Blender 5.3\blender.exe
- Git: git version 2.55.0.windows.5
- GitHub CLI: authenticated

## Tests completed

| # | Test | Result | Time | Evidence |
|---|---|---|---|---|
| 1 | Environment doctor (node/npm/ffmpeg/python/blender/npm install) (`doctor`) | PASS | 9.6s | node, npm, ffmpeg, ffprobe, python, blender, gh (optional), npm install, memory, disk |
| 2 | Colab notebook is valid nbformat 4 JSON and regenerates (`notebook`) | PASS | 0.9s | 8 cells (6 code), reproducible, JSON valid |
| 3 | GitHub Actions render.yml parses and targets free runners + swangle (`workflow`) | PASS | 0.9s | workflow_dispatch inputs: composition, props, frames, crf, scale; 7 steps; timeout 45 min |
| 4 | All canvas2d / threejs / orchestrator modules pass node --check (`js-syntax`) | PASS | 5.2s | 10 modules OK |
| 5 | Orchestrator new → plan → build on small production "studio-smoke" (`cli-new-plan-build`) | PASS | 2.5s | 6 scenes / 6 captions / 1800 frames; state phase=built; cast=2 |
| 6 | FFmpeg audio: 64 s music bed + 3 SFX, non-silent, 48 kHz stereo (`audio`) | PASS | 11.2s | bed 64.0s 48kHz stereo, mean_volume -27.1 dB; 4 files written |
| 7 | Blender headless: build set, Workbench preview, manifest (`blender-build`) | PASS | 125.9s | 79 objects, 35 materials, engine BLENDER_WORKBENCH, 1-1800 @ 30 fps, preview 572 KB |
| 8 | Blender renders 4 PNG frames; validate_frames passes good set and rejects bad sets (`frame-validate`) | PASS | 73.6s | 4 frames 480x270 rendered; good set PASS; missing/corrupt/blank sets rejected (exit 2) |
| 9 | Colab package zip + instructions generated (status needs-manual) (`colab-prep`) | PASS | 6.3s | zip 9 entries / 851 KB; status=needs-manual |
| 10 | SheepIt package: packs assets, validates manifest, zips (status needs-manual) (`sheepit-prep`) | PASS | 133.7s | zip 269 KB; job frames=1-1800 PNG CYCLES 64spp; packed=true; status=needs-manual |
| 11 | Preview server serves canvas2d and threejs pages (`serve`) | PASS | 1.7s | canvas preview, threejs preview + module served; unknown path 404 |
| 12 | Remotion TestCard: 90 frames 640x360 H.264 (Canvas 2D pipeline) (`remotion-testcard`) | PASS | 116.1s | 90 frames, 0.17 MB, h264/yuv420p, 5 sampled non-blank; still → output/previews/testcard_frame40.png |
| 13 | Remotion ThreeTest: 30 frames 640x360 with three.js WebGL world (`remotion-threetest`) | PASS | 116.9s | 30 frames, 0.14 MB, h264/yuv420p, 5 sampled non-blank; still → output/previews/threetest_frame15.png |
| 14 | Orchestrator render of 10-frame range (frames 0-9) at 1920x1080 (`production-range-render`) | PASS | 185.8s | 10 frames 1920x1080 h264/yuv420p 0.19 MB, audio=yes, 5 non-blank; still → output/previews/smoke_frame5.png |
| 15 | verify CLI rejects a 10-frame clip as not a 1800-frame final (`verify-negative`) | PASS | 20.8s | verify CLI FAIL as expected: frames=10, expected 1800 · frames=10 expected=1800 |
| 16 | status / render_state.json reflect the smoke production (`status`) | PASS | 1.7s | phase=verify-failed (after the intentional verify-negative test; reset to smoke-tested at report end); cloud.colab=needs-manual; cloud.sheepit=needs-manual; state file ok |

## Visual review stills

These stills were extracted by the tests and inspected manually during the run:

- `output/previews/testcard_frame40.png` — Canvas 2D backdrop + two character cards + caption (640×360)
- `output/previews/threetest_frame15.png` — procedural three.js town inside Remotion with caption (640×360)
- `output/previews/smoke_frame5.png` — real production render at 1920×1080 (Canvas scene, frame 5 of 0-9)
- `productions/studio-smoke/blender/previews/studio-smoke_preview.png` — Blender Workbench preview (960×540)

## Services connected

| Service | What is connected | Status | Real run recorded? |
|---|---|---|---|
| Local toolchain (Node, Remotion + headless Chrome, three.js, Canvas 2D, Blender 5.3, FFmpeg, Python) | Fully wired and tested above | working | yes (local) |
| Google Colab (free) | Notebook generated + package zip built + manual instructions | `needs-manual` | **no** — free Colab has no API; user uploads notebook + zip manually |
| SheepIt render farm (free) | Packed blend zip validated + manual checklist | `needs-manual` | **no** — no public submission API; user uploads zip manually |
| GitHub Actions (free runners) | `.github/workflows/render.yml` lint-checked | `needs-manual` | **no** — needs repo pushed to GitHub and a manual `workflow_dispatch` run |

No cloud integration is claimed as working until one real recorded run per service is added below. The local render path is complete on its own.

## Free-tier limits (short form — details in `docs/FREE_TIER_LIMITS.md`)

- **Everything is zero budget**: no paid APIs, no GPU credits, no Colab Pro, no paid runners, no SheepIt priority purchase.
- **Google Colab free**: interactive sessions only, GPU (T4) not guaranteed, idle disconnect ~30–90 min, ephemeral disk, no background/API runs. Used for previews only.
- **SheepIt free**: points/queue based; new accounts wait longer; Blender jobs only; no public API. Good for Cycles frames, not for Remotion frames.
- **GitHub Actions free**: public repos free standard runners (fair use); private repos 2,000 minutes/month on Linux 2-core; no GPU; workflow uses `--gl=swangle` software WebGL and caps jobs at 45 min — render the 60 s film in chunks.
- **Local**: 1920×1080 Remotion + angle GL works with ~3.5 GB RAM at `--concurrency=1`; chunked render with resume and split fallback handles memory pressure.

## Remaining manual steps

1. **Colab real run**: open <https://colab.research.google.com> → upload `cloud/colab/RickClips_Blender_Preview.ipynb` → select T4 GPU → run cells → upload `output/previews/studio-smoke-colab.zip` → download preview bundle → save into `output/previews/studio-smoke_colab/` and add a "Cloud runs recorded" row below.
2. **SheepIt real run**: create a free account at <https://www.sheepit-renderfarm.com> → upload `output/previews/studio-smoke-sheepit.zip` as a PNG job (`1-1800`) → wait for the free queue → download frames → `python cloud/sheepit/validate_frames.py --dir <dir> --expect 1800` → record the run below.
3. **GitHub Actions real run**: push this repo to GitHub (public = free minutes), then `gh workflow run render.yml -f composition=RickClipsShort -f props=productions/studio-smoke/timeline.json -f frames=0-299 -f crf=16 -f scale=1` → download artifact → record the run below.
4. **Start a real production**: `node orchestrator/scripts/rickclips.mjs new <slug> --idea "..."`, edit `script.md` + `timeline.json`, then `plan`, `build`, `audio`, `blender`, and `render` (local) or cloud steps above.

## Cloud runs recorded

| Date | Service | Production | Run details (runtime, GPU, minutes, files) | Recorded by |
|---|---|---|---|---|
| — | — | — | _none yet — statuses stay `needs-manual` until a real run is recorded here_ | — |

## Artifacts produced by this run

- `productions/studio-smoke/` — project.json, timeline.json, brief.md, script.md, storyboard.json, storyboard assets, blender/scene_spec.json, blender/studio-smoke.blend, blender/manifest.json, blender/previews/studio-smoke_preview.png, cloud/colab-instructions.md, cloud/sheepit-checklist.md, verify.json (intentional negative test: a 10-frame clip must fail the 1800-frame contract — not a failed build)
- `output/previews/studio-smoke-colab.zip`, `output/previews/studio-smoke-sheepit.zip`
- `output/previews/testcard.mp4`, `testcard_frame40.png`, `threetest.mp4`, `threetest_frame15.png`, `smoke_frame5.png`
- `output/final/studio-smoke_0-9.mp4`
- `public/audio/studio-smoke/{bed,hit,pop,thud}.wav`
- `orchestrator/render_state.json`

## Test project state snapshot

```json
{
  "phase": "smoke-tested",
  "blender": {
    "blend": "productions/studio-smoke/blender/studio-smoke.blend",
    "preview": "productions/studio-smoke/blender/previews/studio-smoke_preview.png",
    "engine": "workbench",
    "objects": 79,
    "frames": [
      1,
      1800
    ],
    "missingImages": 0,
    "renderer": "BLENDER_WORKBENCH"
  },
  "cloud": {
    "colab": {
      "status": "needs-manual",
      "zip": "output/previews/studio-smoke-colab.zip",
      "notebook": "cloud/colab/RickClips_Blender_Preview.ipynb",
      "cells": 8
    },
    "sheepit": {
      "status": "needs-manual",
      "zip": "output/previews/studio-smoke-sheepit.zip",
      "frames": "1-1800",
      "summary": {
        "zip": "C:\\Users\\hp\\Desktop\\RickClips-Cloud-Studio\\output\\previews\\studio-smoke-sheepit.zip",
        "name": "studio-smoke",
        "frames": "1-1800",
        "frameCount": 1800,
        "bytes": 274994,
        "entries": 3,
        "blend": "studio-smoke_sheepit.blend",
        "packed": true,
        "missing_images": [],
        "external_paths": [],
        "objects": 79,
        "engine": "CYCLES",
        "fps": 30,
        "resolution": [
          1920,
          1080
        ],
        "source_missing_images": []
      }
    }
  },
  "verify": {
    "ok": false,
    "video": "output/final/studio-smoke_0-9.mp4",
    "frames": 10,
    "duration": 0.341,
    "sizeMB": 0.19,
    "hasAudio": true,
    "warnings": [
      "frames=10, expected 1800"
    ],
    "sampled": 10,
    "problems": [
      "frames=10 expected=1800"
    ]
  }
}
```
