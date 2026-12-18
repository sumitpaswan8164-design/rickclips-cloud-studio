---
name: rickclips-production
description: Produce a ~60 s cinematic Rick's Clips-style animation (1920x1080, 30 fps, 1800 frames) in RickClips Cloud Studio using Blender Python sets, three.js worlds, Canvas 2D character cards, Remotion compositions, and FFmpeg sound. Use when the user gives a video idea, asks for a Rick's Clips-style short, or wants to run/prepare/verify a production in this project.
---

# RickClips production

One production = one folder in `productions/<slug>/`, driven by
`orchestrator/scripts/rickclips.mjs`. Read `AGENTS.md` first. Never use a
commercial video editor; everything here is code and free tools.

## Contract

- 1920x1080, 30 fps, 1800 frames (60.0 s), H.264 MP4, yuv420p, stereo audio.
- Loose hand-drawn 2D cards inside a lit 3D world; one key light; eased
  move-land-hold cameras; readable setup/beat/payoff gags.
- Burned-in captions (white heavy sans, black outline, lower third) unless the
  user asks for clean plates.
- Music bed + SFX only from generated/CC0 sources. No paid assets, no meme
  sounds, no whooshes.
- Output: `output/final/<slug>_vN.mp4`. Never overwrite a render the user saw.

## Phase 0 — check the machine

```powershell
node orchestrator/scripts/rickclips.mjs doctor
```

Fixes live in `docs/TROUBLESHOOTING.md`. If Blender is elsewhere, set the
`BLENDER` environment variable to `blender.exe`.

## Phase 1 — idea, brief, script

```powershell
node orchestrator/scripts/rickclips.mjs new <slug> --idea "<one line>" [--seconds 60]
```

This creates `project.json`, `brief.md`, `script.md`, `storyboard.json`,
`timeline.json`, `assets/`, `blender/`, `cloud/`.

Then the OpenCode agent writes the real script in `script.md` and fills
`timeline.json`:

```json
{
  "slug": "<slug>",
  "title": "…",
  "fps": 30, "width": 1920, "height": 1080,
  "scenes": [
    { "id": "s1", "kind": "3d|canvas|title", "title": "…",
      "caption": "…", "palette": "day|dusk|night", "camera": "push|orbit|pan|hold" }
  ],
  "captions": [ { "from": 0, "to": 90, "text": "…" } ],
  "audio": { "music": "audio/<slug>/bed.wav", "sfx": [] }
}
```

Rules: 2–10 scenes (6 × 300 frames by default), hook in the first 3 s, one
visual idea per sentence, payoff on the last word, no CTA. Captions max 64
chars (validation limit; aim for ~42). Total frames must be exactly 1800 after
`plan`.

Gate: user approves the script and beat sheet before any asset build.

## Phase 2 — plan

```powershell
node orchestrator/scripts/rickclips.mjs plan <slug>
```

Validates scene count, assigns `from`/`to` frame ranges (whole seconds:
multiples of 30 frames), checks captions, writes `timeline.json` + state.

## Phase 3 — assets

```powershell
node orchestrator/scripts/rickclips.mjs build <slug>
```

Generates `assets/characters.json`, `assets/palette.json`,
`assets/captions.json`, copies audio if present, and validates that every
scene kind is supported.

Audio (free, FFmpeg-synthesized — no paid samples):

```powershell
node orchestrator/scripts/rickclips.mjs audio <slug> [--seconds 64]
```

writes `public/audio/<slug>/{bed,hit,pop,thud}.wav` and wires
`timeline.audio.music` if it was empty. Run it before `build` (or re-run
`build`) so everything is in place.

Character cards are drawn at render time by
`canvas2d/illustrations/character_card.js` (same code used by the HTML preview
and Remotion). World/backdrop cards come from `threejs/scenes/template_scene.js`
or `canvas2d/effects/`.

Preview locally:

```powershell
node orchestrator/scripts/rickclips.mjs serve
# open http://localhost:8787/canvas2d/preview.html and /threejs/preview.html
```

## Phase 4 — Blender set

```powershell
node orchestrator/scripts/rickclips.mjs blender <slug> --preview
```

`blender/scripts/rickclips_scene.py` builds the stylized set from
`productions/<slug>/blender/scene_spec.json` and saves
`productions/<slug>/blender/<slug>.blend`. Preview stills go to
`productions/<slug>/blender/previews/`.

- Test engine locally: Workbench (fast, reliable headless).
- Beauty engine for cloud: Cycles GPU on Colab/SheepIt; Eevee needs a display
  and may fail headless — do not promise Eevee on Colab.
- One sun/moon key light, soft fill, crisp shadows, Poly Haven textures if the
  production has them, otherwise procedural materials.

Gate: one 960x540 preview still (or 3-frame turntable) approved before a full
Blender frame range is requested.

## Phase 5 — cloud preparation

```powershell
node orchestrator/scripts/rickclips.mjs colab  <slug>
node orchestrator/scripts/rickclips.mjs sheepit <slug>
```

- Colab: builds `output/previews/<slug>-colab.zip` and points at
  `cloud/colab/RickClips_Blender_Preview.ipynb`. Manual: upload zip, run cells,
  download previews. Free tier, no background execution.
- SheepIt: validates the `.blend` is packed, zips it with `job.json`, prints the
  manual submission checklist. SheepIt has no public submission API.

Never report these as "connected" until the user completes a real run and it
is recorded in `docs/TEST_REPORT.md`.

## Phase 6 — Remotion assembly

`remotion/compositions/RickClipsShort.jsx` reads the timeline props and builds
the film: scene backdrops, character cards, captions, grain, title cards,
audio. Components live in `remotion/components/`.

Local preview:

```powershell
npx remotion studio remotion/index.jsx
```

## Phase 7 — render + verify

```powershell
node orchestrator/scripts/rickclips.mjs render <slug> --chunk 300 --crf 16
node orchestrator/scripts/rickclips.mjs verify <slug>
```

The renderer splits 1800 frames into chunks, renders with
`--gl=angle --concurrency=1`, retries 3x, skips verified chunks on resume,
stitches with `ffmpeg -f concat -c copy`, and falls back to a re-encode if the
frame count is wrong. State: `orchestrator/render_state.json`.

Verification must report: 1800 frames, 60.0 s, 1920x1080, yuv420p, audio
present, no blank chunks (sample 1 frame per chunk).

## Art direction cheat sheet

- Characters: bean/barrel bodies, white wobbly heads, thick wobbly ink, flat
  matte fills + one shade crescent, paper grain, big heads (1/3 of height).
- World: saturated sky, layered hills, textured ground, small town props,
  depth haze; camera near eye level; one key sun.
- Camera: push-in lands 6–12 frames before the caption; hold 0.5–3 s; no
  crossfades; hard cuts on beats.
- Captions: one line, max ~42 chars, centered at ~71% height.
- Sound: bed at −31 LUFS, SFX −36…−40, dialogue/VO −14 if present.

## Failure recovery

- Chunk fails: `render --frames a-b` retries; if a crossfade/first chunk fails
  3x, render `a..a+3` and `a+4..b` separately and concat (see
  `orchestrator/scripts/lib/remotion.mjs`).
- Blender missing paths: run `blender/scripts/export_manifest.py`, pack assets,
  rebuild the `.blend`.
- OOM: close browsers, trim working sets, `--concurrency=1`, render smaller
  chunks.
