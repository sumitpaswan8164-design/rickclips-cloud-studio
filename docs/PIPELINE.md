# Pipeline

The studio turns one idea into a 60 s film through a fixed, resumable pipeline.
OpenCode is the controller; every step is a CLI command that can be re-run
safely. Nothing depends on a paid service.

```
idea
 └─ new        productions/<slug>/ (brief, script, storyboard, timeline)
     └─ plan   scene ranges + captions validated (exactly 1800 frames)
         ├─ audio   optional free FFmpeg music bed + SFX → public/audio/<slug>/
         └─ build   asset manifests (characters, captions, palette)
             └─ blender  scene_spec.json → .blend + manifest + preview
                 ├─ colab   preview zip + notebook instructions (manual run)
                 ├─ sheepit packed blend zip + checklist (manual upload)
                 └─ render  Remotion chunks 300f → retries/split → stitch vN.mp4
                     └─ verify  ffprobe + sampled frames + state → docs/TEST_REPORT.md
```

## Output contract

| Property | Value |
|---|---|
| Resolution | 1920 × 1080 |
| Frame rate | 30 fps |
| Duration | 1800 frames = 60.0 s |
| Video | H.264 (`libx264`), `yuv420p`, CRF 16 |
| Audio | stereo 48 kHz, AAC in the mp4 |
| Captions | burned in, lower third |
| Naming | `output/final/<slug>_vN.mp4` (never overwrites an earlier version) |

## Commands

All commands run from the studio root:

```powershell
node orchestrator/scripts/rickclips.mjs <command> [args]
```

| Command | What it does |
|---|---|
| `doctor [--json]` | Checks node, npm, ffmpeg/ffprobe, python, Blender, `gh`, `npm install`, RAM, disk |
| `new <slug> --idea "..." [--force]` | Creates `productions/<slug>/` with brief, script, storyboard, timeline, scene spec |
| `plan <slug>` | Fills scene `from`/`to`, generates captions, validates the timeline |
| `build <slug>` | Writes `assets/characters.json`, `palette.json`, `captions.json`; copies audio to `public/` |
| `audio <slug> [--seconds 64]` | Generates `bed.wav` + `hit/pop/thud.wav`, wires `timeline.audio` |
| `blender <slug> [--engine workbench\|eevee\|cycles] [--res 960x540] [--samples N]` | Builds the `.blend`, exports `manifest.json`, renders a preview still |
| `colab <slug>` | Validates the notebook, zips scripts + spec + blend, writes instructions |
| `sheepit <slug> [--frames 1-1800]` | Packs assets into a blend copy, re-validates, zips + checklist |
| `render <slug> [--chunk 300] [--crf 16] [--frames a-b] [--composition Name]` | Chunked render with resume, 3 retries, split fallback, stitch |
| `resume <slug>` | Same as `render`, logs that verified chunks are skipped |
| `verify <slug> [--file path] [--samples 12] [--json]` | Metadata + sampled-frame checks, writes `verify.json` and state |
| `status [slug] [--json]` | Production phases, chunk progress, cloud status, verify result |
| `serve [--port 8787]` | Static server for `canvas2d/preview.html` and `threejs/preview.html` |

## Production folder

```
productions/<slug>/
  project.json          slug, title, idea, format, created date
  timeline.json         the single source of truth for the film
  brief.md              story beats to fill in
  script.md             caption/VO table
  storyboard.json       6 beats with action notes
  assets/               characters.json, palette.json, captions.json
  audio/                optional source audio
  blender/
    scene_spec.json     procedural set spec
    <slug>.blend        built set (git-ignored)
    manifest.json       objects, frames, resolution, missing images
    previews/*.png      preview stills
  cloud/
    colab-instructions.md
    sheepit-checklist.md
  render_state.json     per-production chunk/render state
  verify.json           last verification report
```

## timeline.json

```json
{
  "slug": "my-short",
  "title": "MY SHORT",
  "fps": 30,
  "width": 1920,
  "height": 1080,
  "scenes": [
    {"id": "s1", "kind": "canvas", "palette": "day", "title": "Hook",
     "caption": "You see, the town had one very loud problem.",
     "seed": 7, "weight": 1, "from": 0, "to": 300,
     "cast": [{"seed": 3, "mood": "smile", "hat": "cap", "prop": "shovel",
               "x": 0.08, "h": 0.62}]},
    {"id": "s2", "kind": "3d", "palette": "day", "camera": "push",
     "title": "The town", "seed": 10, "weight": 1, "from": 300, "to": 600}
  ],
  "captions": [
    {"from": 15, "to": 285, "text": "You see, the town had one very loud problem."}
  ],
  "audio": {
    "music": "audio/my-short/bed.wav",
    "musicVolume": 0.8,
    "sfx": [{"src": "audio/my-short/hit.wav", "from": 120, "duration": 30, "volume": 0.6}]
  }
}
```

Rules enforced by `plan`:

- exactly 6 scenes by default, at least 2, at most 10;
- scene ranges are contiguous, start at 0, end at 1800, lengths multiples of 30;
- `kind` is `canvas`, `3d` or `title`; `palette` is `day`, `dusk` or `night`;
- captions are inside 0–1800, non-empty, at most 64 characters;
- weights distribute the 60 s when `from`/`to` are omitted; integer seconds,
  snapped to 30-frame boundaries.

`plan` fills ranges from `weight` (or `seconds`); edit `timeline.json` and run
`plan` again after any story change.

## Stage notes

### 1. New

`new` writes the six-beat skeleton (hook → setup → escalation → turn → twist →
payoff), a brief, a caption script and a default Blender scene spec. It does not
invent final art: fill in `script.md`, `brief.md`, `storyboard.json` and
`timeline.json` first.

### 2. Plan

`plan` is the gate. It refuses gaps, overlaps, off-grid ranges, bad palettes,
empty captions and the wrong total frame count. It writes the plan errors into
the production state so `status` shows what failed.

### 3. Build

`build` derives `characters.json`, `palette.json` and `captions.json` from the
timeline. If `timeline.audio.music` points into `audio/<slug>/`, the file is
copied to `public/audio/<slug>/` because Remotion's `staticFile()` resolves
inside `public/`.

### 4. Audio

`build_audio.mjs` synthesizes a calm four-voice pad (D minor pentatonic, 84 BPM
design) and three short SFX with FFmpeg. No downloaded assets, no paid samples.

| Layer | Target | Notes |
|---|---|---|
| Music bed | ≈ −24 dBFS mean (−27.1 measured on the smoke test) | fade in/out 2 s, 48 kHz stereo |
| SFX | −36…−40 LUFS light hits | `hit` 180 Hz, `pop` 520 Hz, `thud` 70 Hz |
| Voice-over | external | optional, never generated here |

Replace `public/audio/<slug>/bed.wav` with any CC0 track and keep the timeline
path; re-run `build` so it is copied.

### 5. Blender

`rickclips_scene.py` builds a procedural set from `scene_spec.json`: ground,
road, gabled buildings with doors/windows, trees, fence, hills, clouds, one key
sun + fill, camera, 1920×1080 @ 30 fps. Spec space is Y-up (three.js style);
the script converts to Blender Z-up. It is deterministic for a given `seed`.

- **Local previews** use Workbench (`--engine workbench`, 960×540): reliable
  headless even without a GPU.
- **Cycles** is for Colab/SheepIt (`--engine cycles --samples 24..64`).
- **Eevee** is offered but not promised headless on this machine.
- The `.blend` is saved at the spec resolution **before** the preview override,
  so cloud jobs render 1920×1080.
- `export_manifest.py` records objects, frames, engine, external paths and
  missing images. Cloud packaging fails if images are missing after packing.

### 6. Colab (manual run)

`colab` validates `cloud/colab/RickClips_Blender_Preview.ipynb` (pure JSON,
nbformat 4.5, reproducible via `build_notebook.py`), zips the Blender scripts +
spec + blend + previews to `output/previews/<slug>-colab.zip`, and writes
`cloud/colab-instructions.md`. The notebook downloads a free Blender tarball,
renders 1–2 Cycles stills at 960×540 and downloads a zip. Free Colab has no
API, so the run is manual and stays `needs-manual` until recorded.

### 7. SheepIt (manual upload)

`package_sheepit.py` exports the manifest, packs all external images into a copy
of the blend, re-exports and refuses to continue if anything is missing, forces
PNG output + frame range + Cycles samples, then zips the blend, `job.json` and
README. Upload is manual at <https://www.sheepit-renderfarm.com>. Validate
downloaded frames with `cloud/sheepit/validate_frames.py` (numbering, PNG
headers, size, blank/corrupt detection).

### 8. Render

`renderProduction` (in `orchestrator/scripts/lib/remotion.mjs`):

1. Splits 0–1799 into 300-frame chunks (6 chunks by default).
2. Probes each existing chunk; a chunk with the exact frame count is skipped.
3. Renders with `--concurrency=1 --gl=angle --image-format=png` and Remotion's
   `--frames=a-b`; verifies the frame count with ffprobe. PNG video frames are
   required: JPEG frames make the compositor output full-range `yuvj420p`, which
   fails the `yuv420p` contract.
4. Retries a failing chunk up to 3 times, then renders it as two pieces
   (`a..a+3` + `a+4..b`) and concatenates — the split fallback for
   crossfade-heavy or memory-starved chunks.
5. Stitches all chunks with `ffmpeg concat -c copy`; if the copy stitch does not
   probe to 1800 frames, re-encodes the concat.
6. Writes `productions/<slug>/render_state.json` after every chunk, so
   `resume` continues exactly where it stopped.
7. Names the final `output/final/<slug>_vN.mp4`; an existing finished version is
   never overwritten.

`--frames a-b` renders a single range (used by the smoke test) without touching
the chunk state or final name.

### 9. Verify

`verify_video.py` checks:

- frame count, resolution, codec, pixel format, frame rate;
- optional audio stream;
- 12 evenly spaced frames decoded with FFmpeg and analyzed with Pillow for
  blank/near-solid frames (needs `pillow`, free).

`verify` writes `verify.json` and sets the production phase to `verified` or
`verify-failed`.

### 10. Previews

`serve` hosts the studio root: `/canvas2d/preview.html` (backdrop + character
cards + grain) and `/threejs/preview.html` (town scene, palette/camera
switchers). The same modules are imported by Remotion, so what you preview is
what renders.

## Remotion compositions

| Composition | Size | Frames | Purpose |
|---|---|---|---|
| `RickClipsShort` | 1920×1080 | 1800 | the film; data-driven from `timeline.json` via `--props` |
| `TestCard` | 640×360 | 90 | Canvas 2D pipeline smoke test |
| `ThreeTest` | 640×360 | 60 | three.js-in-Remotion smoke test |

`Scene3D` creates one renderer, updates the camera from the eased
move-land-hold rig and renders once per Remotion frame; `preserveDrawingBuffer`
keeps DOM screenshots deterministic. Character cards and the backdrop are drawn
on Canvas 2D from seeds, so re-renders match.

## Art direction (Rick's Clips rules)

- Loose hand-drawn 2D cards, flat to camera, ink outline, always inside a lit
  3D world with a single key light and crisp shadows.
- One idea per caption; the joke lands on the last word; no CTA.
- Cameras move, land, and hold (eased cubic); no hard stops mid-gag.
- Palettes: day / dusk / night; saturated sky, warm ground, fog for depth.
- Grain + vignette + a hand-drawn ink border tie the layers together.
- Calm music bed; SFX only on visible actions. No whooshes or meme sounds.

## Reproducibility and state

- Seeds make Canvas/three.js/Blender output deterministic.
- `orchestrator/render_state.json` is the global registry; each production also
  has `render_state.json` for chunks and `verify.json` for QA.
- Generated media is git-ignored (`output/*`, `productions/*/blender/*.blend`,
  previews, renders); source and manifests are committed.
- `npm run test:pipeline` is the gate before any 60 s render.

## Low-RAM work

This studio is proven on a 3.5 GB Windows machine:

- `--concurrency=1` everywhere;
- run tests and renders **sequentially**, not in parallel;
- prefer Workbench previews and 960×540 while iterating;
- if a chunk fails with 0 frames, close other apps and run `resume`; the split
  fallback handles stubborn chunks;
- a full 1800-frame local render can take hours on this hardware — that is
  expected, not a fault. Cloud free tiers are optional accelerators.
