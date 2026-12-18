# Free-tier limits

This studio is **zero budget**. No paid API, GPU credit, paid cloud tier,
subscription, or free-tier bypass is used anywhere. This page records what each
free service actually allows, what the studio uses it for, and where the manual
steps are.

> Limits below are the documented free allowances as of December 2026. Free
> tiers change; re-check the provider page before relying on a number. None of
> the studio's core rendering depends on a cloud service — the local path is
> always available.

## At a glance

| Service | Free allowance | Studio use | Automated? |
|---|---|---|---|
| Local machine | Your hardware | All Remotion/Canvas/three.js renders, Blender Workbench previews, audio, encoding | yes |
| Google Colab | Free interactive CPU/GPU sessions with usage limits | Cycles preview stills of a Blender set | **no** — manual notebook run |
| SheepIt | Free community render farm, points-based | Cycles frames of a packed .blend | **no** — manual upload/download |
| GitHub Actions | Public repos: free standard runners; private: 2,000 min/month | Remotion render of a frame range, artifact download | **no** — manual workflow dispatch (or `gh` CLI by the user) |
| GitHub (repo/artifacts) | Public repos free; private storage/bandwidth limits | Source + rendered artifact retention | user-controlled |

## Google Colab (free)

**What is free:** interactive notebooks with a CPU runtime, and a GPU runtime
when capacity allows (commonly a T4). No payment method is required for the
free tier.

**Actual limits:**

- Free sessions are **interactive only**. There is no API to start a notebook,
  no scheduled execution, no background jobs, and the runtime stops when the
  browser tab is closed or the session idles out (roughly 30–90 minutes,
  variable).
- GPU model and availability are **not guaranteed**. You may get a T4, a
  different GPU, or CPU only.
- Free compute is subject to daily/weekly usage limits that vary by region and
  demand; heavy use can lock you out of GPU for a period.
- The runtime disk is **ephemeral**; download outputs before disconnecting.
- Colab Pro/Pro+ and paid compute units are **not** used or required.

**What the studio does:** `cloud/colab/RickClips_Blender_Preview.ipynb` downloads
a free Blender Linux build, uploads a zip made by `rickclips.mjs colab <slug>`,
renders 1–2 Cycles stills at 960×540 (24 samples) and downloads them. It is a
look-development preview tool, not a frame farm.

**Manual steps:** upload the notebook, pick a runtime, run the cells, upload the
zip, download the preview bundle, record the run in `docs/TEST_REPORT.md`.

## SheepIt (free render farm)

**What is free:** a community render farm where you earn points by rendering
other people's Blender jobs and spend points to render yours. There is a free
web account and a free desktop client.

**Actual limits:**

- **No public submission API.** Jobs are uploaded through the website or the
  client; automation beyond packaging is not possible.
- Queue priority depends on contributed points. New accounts with zero points
  can wait a long time; rendering for others is how you earn priority.
- Farm nodes render **Blender jobs** (Cycles/Eevee/Workbench). It does not
  render Remotion/three.js/Canvas frames.
- Node availability, speed and GPU/CPU mix vary; there is no SLA.
- Paid priority/credits exist on the site but are **not** used.
- Large packed textures slow uploads and can hit size limits; the studio's sets
  are procedural, so packs stay small.

**What the studio does:** `rickclips.mjs sheepit <slug>` runs
`package_sheepit.py`, which packs every external image into a copy of the blend,
re-exports the manifest, refuses missing assets, forces PNG + frame range +
Cycles samples, and produces a zip with `job.json` and a checklist. Download
frames are validated with `validate_frames.py` (numbering, PNG header,
resolution, corrupt/blank detection).

**Manual steps:** create a free account, upload the zip, wait for the queue,
download frames, validate, then encode/composite locally. Record the real run.

## GitHub Actions (free runners)

**What is free:**

| Repo type | Standard-runner minutes | Notes |
|---|---|---|
| Public | Free (subject to GitHub's fair-use policy) | Standard Linux runners |
| Private | 2,000 minutes/month | Linux 2-core counts 1×; Windows 2×; macOS 10× |

- **Standard runners have no GPU.** The workflow renders with
  `--gl=swangle` (software WebGL) at `--concurrency=2`.
- Jobs are capped at **45 minutes** in `.github/workflows/render.yml`; a full
  1800-frame 1080p render is done in ranges (six 300-frame jobs) and stitched
  locally, or rendered locally with the orchestrator.
- Artifact storage/bandwidth counts against account limits for private repos;
  artifacts expire after 14 days. Public-repo artifacts are free within fair
  use.
- Larger runners and GPU runners are **paid** and are never requested.
- Actions minutes do not roll over; private-repo overage stops the workflow
  unless billing is enabled.

**What the studio does:** a `workflow_dispatch`-only workflow with inputs
(`composition`, `props`, `frames`, `crf`, `scale`), `npm ci`, a Remotion render,
`ffprobe` verification and an artifact upload. No secrets are required.

**Manual steps:** push the repo to GitHub (public = free minutes), run the
workflow from the Actions tab or `gh workflow run ...`, download the artifact,
stitch chunks, record the run.

## Local machine

Everything essential runs locally, free:

- Remotion 4 with headless Chrome, `--gl=angle`, `--concurrency=1`,
  `--image-format=png` (PNG frames give true `yuv420p`; JPEG frames give
  `yuvj420p`).
- Blender 5.3 Workbench previews and Cycles CPU (GPU optional, not required).
- FFmpeg audio synthesis/encoding and ffprobe QA.
- Python packaging/validation (Pillow optional for blank-frame checks).

**Known limits of the reference machine:** ~3.5 GB RAM, integrated AMD GPU
without modern Vulkan. That means:

- no promise of Eevee headless; Workbench for previews, Cycles for cloud;
- one render at a time; heavy tests sequentially;
- full 1080p renders take hours; chunking + resume is mandatory;
- Blender startup is slow (~20 s), so cloud packaging takes a minute or two.

None of this costs money. A faster machine only changes speed, not capability.

## Assets and APIs

- All art is generated from code: Canvas 2D cards/backdrops, procedural three.js
  worlds, procedural Blender sets, FFmpeg-synthesized audio.
- Optional CC0 assets (music, textures) may be added by the user; they must be
  free for commercial use and recorded in the production folder.
- No paid TTS, image, video, or LLM API is called by any script in this repo.
- No trial that requires a payment method, no multiple-account quota farming, no
  VPN/region tricks, no free-tier bypass.

## Verifying "zero budget"

1. `git grep -n -i -E "api[_-]?key|bearer|openai|elevenlabs|runway|paid" -- ':!package-lock.json'` — the only hits should be documentation that says those services are **not** used (run after `git init` + first commit; otherwise use `rg` with `-g '!node_modules/**' -g '!package-lock.json'`).
2. Every script runs offline except: npm install, Blender/Chrome downloads
   (free), and the user-initiated cloud uploads.
3. Cloud steps never require a billing account; if a provider asks for payment,
   stop and use the local path instead.
