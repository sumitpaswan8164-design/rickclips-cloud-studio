# Test Report — RickClips Cloud Studio

Smoke suite generated: 2026-12-18 12:28:34 (full run) · Production record updated: 2026-12-18

**Result: 16/16 smoke tests passed.** The first full production, `my-short` ("What If Goku Was in Avengers: Doomsday?"), was then rendered on free GitHub Actions runners and verified: 1800 frames, 60.000 s, 1920×1080, 30 fps, H.264 `yuv420p`, stereo AAC — see **Production render record** below.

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
| 1 | Environment doctor (node/npm/ffmpeg/python/blender/npm install) (`doctor`) | PASS | 7.9s | node, npm, ffmpeg, ffprobe, python, blender, gh (optional), npm install, memory, disk |
| 2 | Colab notebook is valid nbformat 4 JSON and regenerates (`notebook`) | PASS | 0.6s | 8 cells (6 code), reproducible, JSON valid |
| 3 | GitHub Actions render.yml parses and targets free runners + swangle (`workflow`) | PASS | 0.8s | workflow_dispatch inputs: composition, props, frames, crf, scale; 8 steps; timeout 45 min |
| 4 | All canvas2d / threejs / orchestrator modules pass node --check (`js-syntax`) | PASS | 4.7s | 10 modules OK |
| 5 | Orchestrator new → plan → build on small production "studio-smoke" (`cli-new-plan-build`) | PASS | 3.5s | 6 scenes / 6 captions / 1800 frames; state phase=built; cast=2 |
| 6 | FFmpeg audio: 64 s music bed + 3 SFX, non-silent, 48 kHz stereo (`audio`) | PASS | 7.6s | bed 64.0s 48kHz stereo, mean_volume -27.1 dB; 4 files written |
| 7 | Blender headless: build set, Workbench preview, manifest (`blender-build`) | PASS | 82.9s | 79 objects, 35 materials, engine BLENDER_WORKBENCH, 1-1800 @ 30 fps, preview 572 KB |
| 8 | Blender renders 4 PNG frames; validate_frames passes good set and rejects bad sets (`frame-validate`) | PASS | 34.3s | 4 frames 480x270 rendered; good set PASS; missing/corrupt/blank sets rejected (exit 2) |
| 9 | Colab package zip + instructions generated (status needs-manual) (`colab-prep`) | PASS | 2.7s | zip 9 entries / 850 KB; status=needs-manual |
| 10 | SheepIt package: packs assets, validates manifest, zips (status needs-manual) (`sheepit-prep`) | PASS | 89.6s | zip 268 KB; job frames=1-1800 PNG CYCLES 64spp; packed=true; status=needs-manual |
| 11 | Preview server serves canvas2d and threejs pages (`serve`) | PASS | 3.1s | canvas preview, threejs preview + module served; unknown path 404 |
| 12 | Remotion TestCard: 90 frames 640x360 H.264 (Canvas 2D pipeline) (`remotion-testcard`) | PASS | 172.8s | 90 frames, 0.17 MB, h264/yuv420p, 5 sampled non-blank; still → output/previews/testcard_frame40.png |
| 13 | Remotion ThreeTest: 30 frames 640x360 with three.js WebGL world (`remotion-threetest`) | PASS | 114.8s | 30 frames, 0.14 MB, h264/yuv420p, 5 sampled non-blank; still → output/previews/threetest_frame15.png |
| 14 | Orchestrator render of 10-frame range (frames 0-9) at 1920x1080 (`production-range-render`) | PASS | 131.8s | 10 frames 1920x1080 h264/yuv420p 0.19 MB, audio=yes, 5 non-blank; still → output/previews/smoke_frame5.png |
| 15 | verify CLI rejects a 10-frame clip as not a 1800-frame final (`verify-negative`) | PASS | 36.3s | verify CLI FAIL as expected: frames=10, expected 1800 · frames=10 expected=1800 |
| 16 | status / render_state.json reflect the smoke production (`status`) | PASS | 2.4s | phase=verify-failed (after the intentional verify-negative test; reset to smoke-tested at report end); cloud.colab=needs-manual; cloud.sheepit=needs-manual; state file ok |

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
| GitHub Actions (free runners) | `.github/workflows/render.yml` renders Remotion with software WebGL (`--gl=swangle`); workflow fixes committed and exercised by real runs | working | **yes (2026-12-18)** — public repo `sumitpaswan8164-design/rickclips-cloud-studio`, test runs #7–#8 and 300-frame chunk runs #9–#16 for `my-short` (scene 4 and scene 6 re-rendered in #15–#16 after a caption-length trim); see **Cloud runs recorded** below |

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
3. **Start a real production**: `node orchestrator/scripts/rickclips.mjs new <slug> --idea "..."`, edit `script.md` + `timeline.json`, then `plan`, `build`, `audio`, `blender`, and `render` (local) or the GitHub Actions chunks described in `cloud/github-actions/README.md`.

## Cloud runs recorded

All rows below are real recorded runs on GitHub's free public-repo standard runners (`ubuntu-latest`, no GPU, no paid minutes, no secrets). Repo: <https://github.com/sumitpaswan8164-design/rickclips-cloud-studio>. Workflow: `.github/workflows/render.yml`, dispatched with `gh workflow run render.yml`.

| Date | Service | Production | Run details (runtime, GPU, minutes, files) | Recorded by |
|---|---|---|---|---|
| 2026-12-18 | GitHub Actions (free public repo) | `my-short` pipeline test — frames 0–29 (Canvas 2D scene) | Run #7, id `50306734782`, run #7 success: render step 19 s, whole run 58 s, 30 frames, 1920×1080 H.264 `yuv420p` 30 fps + AAC, artifact `RickClipsShort_gha_7.mp4` 0.49 MB; CPU-only `--gl=swangle` | assistant (real run) |
| 2026-12-18 | GitHub Actions (free public repo) | `my-short` pipeline test — frames 930–959 (three.js scene) | Run #8, id `50306745830`, success: render step 35 s, whole run 73 s, 30 frames, 1920×1080 H.264 `yuv420p` 30 fps + AAC, artifact `RickClipsShort_gha_8.mp4` 0.65 MB; CPU-only `--gl=swangle` | assistant (real run) |
| 2026-12-18 | GitHub Actions (free public repo) | `my-short` chunk 1 — frames 0–299 (scene 1, canvas, day) | Run #9, id `50307261186`, success: render 36 s, whole run 73 s, 300 frames 1920×1080, artifact 3.15 MB | assistant (real run) |
| 2026-12-18 | GitHub Actions (free public repo) | `my-short` chunk 2 — frames 300–599 (scene 2, three.js, day) | Run #10, id `50307278289`, success: render 79 s, whole run 107 s, 300 frames 1920×1080, artifact 4.53 MB | assistant (real run) |
| 2026-12-18 | GitHub Actions (free public repo) | `my-short` chunk 3 — frames 600–899 (scene 3, canvas, dusk) | Run #11, id `50307294266`, success: render 38 s, whole run 70 s, 300 frames 1920×1080, artifact 2.96 MB | assistant (real run) |
| 2026-12-18 | GitHub Actions (free public repo) | `my-short` chunk 4 — frames 900–1199 (scene 4, three.js, dusk) | Run #12, id `50307309053`, success: render 122 s, whole run 163 s, 300 frames 1920×1080, artifact 4.43 MB | assistant (real run) |
| 2026-12-18 | GitHub Actions (free public repo) | `my-short` chunk 5 — frames 1200–1499 (scene 5, canvas, night) | Run #13, id `50307324980`, success: render 34 s, whole run 102 s, 300 frames 1920×1080, artifact 2.95 MB | assistant (real run) |
| 2026-12-18 | GitHub Actions (free public repo) | `my-short` chunk 6 — frames 1500–1799 (scene 6, three.js, night) | Run #14, id `50307339249`, success: render 151 s, whole run 186 s, 300 frames 1920×1080, artifact 3.43 MB | assistant (real run) |
| 2026-12-18 | GitHub Actions (free public repo) | `my-short` chunk 4 re-render — frames 900–1199 (scene 4 caption trim, commit `b8c71fb`) | Run #15, id `50312770826`, success: render 119 s, whole run 150 s, 300 frames 1920×1080, artifact 4.44 MB | assistant (real run) |
| 2026-12-18 | GitHub Actions (free public repo) | `my-short` chunk 6 re-render — frames 1500–1799 (scene 6 caption trim, commit `b8c71fb`) | Run #16, id `50312790331`, success: render 153 s, whole run 195 s, 300 frames 1920×1080, artifact 3.42 MB | assistant (real run) |

Notes:

- The six initial chunk jobs (#9–#14) were dispatched in parallel and all finished in under 3.5 minutes wall-clock; the two caption-fix re-renders (#15–#16) ran in parallel in about 3.3 minutes wall-clock. Summed runner time for all ten successful runs: 1,177 s (19.6 run-minutes), of which the six chunks used in the final cut account for 36+79+38+119+34+153 s of render time. This is free under the public-repo standard-runner policy; no larger/GPU runners, no payment method, no secrets.
- First six workflow attempts (#1–#6, ids `50305674157` … `50306347372`) failed before rendering. Fixes committed and pushed: read the Remotion version from `package.json` instead of `npx remotion --version` (`1bcdda0`), install `ffmpeg`/`ffprobe` via apt on Ubuntu runners (`fb9b378`), and invoke `npx remotion render` instead of `npx render` (`5054d16`). Runs #7–#16 all succeeded after those fixes.
- Artifacts: all ten successful mp4s were downloaded locally; chunks are stored under `output/final/gha-full/` (git-ignored). IDs for the final cut are in `output/final/gha-final-sources.json`; the first pass is in `gha-runs.json` (runs #9–#14) and the re-renders in `gha-rerun-runs.json` (#15–#16).

## Production render record — `my-short` on GitHub Actions

**Title:** What If Goku Was in Avengers: Doomsday? · **Slug:** `my-short` · **Completed:** 2026-12-18

**Final file:** `output/final/my-short_gha_full.mp4` (git-ignored)

| Property | Verified value |
|---|---|
| Container duration (format, video, audio) | 60.000000 s / 60.000000 s / 60.000000 s |
| Video | H.264 High @ L4.0, 1920×1080, 16:9, 1:1 SAR, `yuv420p`, 30/1 fps (avg 30/1), 1800 decoded frames, 2.67 Mbps, starts at 0.000 s |
| Audio | AAC-LC, 48 kHz, stereo (2 channels), 193 kbps, 60.000 s, starts at 0.000 s; captions only, no voice-over |
| File | 21,547,507 bytes (20.55 MB), MP4 with `+faststart`; SHA-256 `A651360E9A43A95AFAE121D50F8DF5D14B21C7A24B23C44991A13D0045B80766` |
| Content | 6 scenes × 300 frames (day canvas → day three.js → dusk canvas → dusk three.js → night canvas → night three.js), 12 captions (max 50 chars, payoff ends on “snacks”), cast cards via `character_card.js`, 64 s synthesized music bed trimmed to 60 s + 10 SFX cues |
| Audio level | `volumedetect`: mean −29.0 dB, max −18.3 dB (non-silent) |

**Caption audit fix:** An audit before delivery found two captions were 53 and 54 characters while `productions/my-short/script.md` promised a 52-character limit. They were trimmed without losing meaning — “The Avengers had a six-step plan. Goku had one punch.” → “Avengers had a six-step plan. Goku had one punch.” (49) and “The Avengers didn't save the day. They brought snacks.” → “Avengers didn't save the day. They brought snacks.” (50) — then `plan`, `build`, scenes 4 and 6 chunks (#15, #16), final assembly and verification were re-run. All 12 captions are now ≤ 50 characters and the final spoken/visible word remains “snacks.”

**Assembly:** The six GitHub artifact MP4s used in the final cut come from runs #9 (0–299), #10 (300–599), #11 (600–899), #15 (900–1199), #13 (1200–1499) and #16 (1500–1799), assembled as described in `cloud/github-actions/README.md`: video streams stream-copied to video-only files and concatenated without re-encoding; each chunk's audio decoded to 48 kHz stereo PCM, trimmed to 10.000 s, concatenated to 60.000 s, then encoded once as AAC and muxed with copied video. A naive `ffmpeg -f concat -c copy` on the six mixed MP4s was rejected because chunk AAC priming/edit lists produced 60.025 s video (42.7 ms start offset, avg 29.9875 fps) and 60.073 s audio; the clean assembly removes that drift.

**Quality checks:**

- Full decode of the final file: `ffmpeg -v error -i output/final/my-short_gha_full.mp4 -f null -` → exit 0, no errors.
- Video bitstream unchanged by assembly (video-only stream copy); decoded video frames are identical to the chunk bitstreams.
- Scene stills inspected across both passes: frames 120, 430, 730, 1020, 1380, 1700 (first pass) and 120, 430, 730, 1120, 1380, 1720 (final pass) — cards, captions, aura, hood/mask/orb/shield/hammer/snacks, and three.js town all render; the two trimmed captions were checked at frames 1120 and 1720.
- Boundary frames around 298–301, 598–601, 898–901, 1198–1201, 1498–1501, 1798–1799 inspected on the final file — no blank frames or broken transitions.
- `rickclips.mjs verify my-short --file output/final/my-short_gha_full.mp4 --samples 18` → **PASS**, `frames=1800`, `duration=60.0s`, 18 non-blank sampled frames, 0 warnings, 0 problems; `productions/my-short/verify.json` and `orchestrator/render_state.json` updated (`phase=verified`).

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
        "bytes": 274855,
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
