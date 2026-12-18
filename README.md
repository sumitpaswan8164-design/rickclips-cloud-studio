# RickClips Cloud Studio

A free, code-first production system for ~60 s cinematic Rick's Clips-inspired
animations. Everything is generated from source: Blender Python sets, three.js
worlds, Canvas 2D hand-drawn cards, Remotion compositions, FFmpeg sound and
encoding. No paid APIs, no GPU credits, no proprietary editor.

- **Output:** 1920x1080, 30 fps, 1800 frames, H.264 MP4, stereo sound.
- **Controller:** OpenCode reads `.opencode/skills/` and drives
  `orchestrator/scripts/rickclips.mjs`.
- **Cloud, free tiers only:** Google Colab (interactive Blender preview),
  SheepIt (distributed Blender frames), GitHub Actions (Remotion render).

## Requirements

| Tool | Check | Notes |
|---|---|---|
| Node.js 20+ | `node --version` | Remotion + orchestrator |
| npm | `npm --version` | installs Remotion/three |
| Blender 5.3 | `Test-Path "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"` | set `BLENDER` to override |
| Python 3.10+ | `python --version` | cloud packaging/validation |
| FFmpeg + ffprobe | `ffmpeg -version` | encoding, audio, verification |
| GitHub CLI (optional) | `gh auth status` | GitHub Actions workflow |

## Quick start

```powershell
cd C:\Users\hp\Desktop\RickClips-Cloud-Studio
npm install
node orchestrator/scripts/rickclips.mjs doctor
```

Create and plan a production:

```powershell
node orchestrator/scripts/rickclips.mjs new my-short --idea "A stubborn lighthouse keeper vs a very polite storm"
# edit productions/my-short/timeline.json + script.md, then:
node orchestrator/scripts/rickclips.mjs plan my-short
node orchestrator/scripts/rickclips.mjs audio my-short      # free FFmpeg music bed + SFX
node orchestrator/scripts/rickclips.mjs build my-short
node orchestrator/scripts/rickclips.mjs blender my-short    # Workbench preview by default
```

Preview and render:

```powershell
node orchestrator/scripts/rickclips.mjs serve            # http://localhost:8787/threejs/preview.html
node orchestrator/scripts/rickclips.mjs render my-short  # chunked Remotion render + stitch
node orchestrator/scripts/rickclips.mjs verify my-short
```

Cloud preparation:

```powershell
node orchestrator/scripts/rickclips.mjs colab  my-short  # zip + notebook instructions
node orchestrator/scripts/rickclips.mjs sheepit my-short # validated SheepIt package
```

The full end-to-end smoke test:

```powershell
node orchestrator/scripts/test_pipeline.mjs
```

## Structure

```
AGENTS.md                     OpenCode project instructions
.opencode/skills/             rickclips-production + cloud-blender-renderer
blender/scripts/              scene builder, preview renderer, manifest exporter
threejs/scenes|components/    procedural world, camera rig, lighting
canvas2d/illustrations|effects/ hand-drawn cards, ink, grain
remotion/compositions|components|audio/ data-driven compositions
cloud/colab/                  Blender preview notebook
cloud/sheepit/                packaging + frame validation + guide
cloud/github-actions/         GitHub Actions guide (workflow: .github/workflows/render.yml)
orchestrator/scripts/         CLI, chunk manager, state, tests
productions/<slug>/           one folder per video (created by `new`)
output/previews|blender-frames|final/
docs/                         pipeline, free-tier limits, troubleshooting, test report
```

## Zero-budget rules

- Only free services and free allowances. See `docs/FREE_TIER_LIMITS.md`.
- GitHub Actions: free for public repos on standard runners; private repos get
  2,000 min/month. The workflow is capped by `timeout-minutes`.
- SheepIt: free but points/queue based; submission is manual (web/client).
- Colab: free interactive sessions with usage limits; no guaranteed GPU and no
  background execution. The notebook is a preview tool, not a render farm.
- No paid API is called anywhere in this repo.

## Status

Run `node orchestrator/scripts/rickclips.mjs doctor` for live checks and
`docs/TEST_REPORT.md` for the latest local test results. Cloud integration is
never claimed as "tested" unless a real account run is recorded there.
