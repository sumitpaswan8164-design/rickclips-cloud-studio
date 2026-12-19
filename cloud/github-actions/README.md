# GitHub Actions final renders (free runners)

The workflow at `.github/workflows/render.yml` renders Remotion compositions
on GitHub's free standard Linux runners using **software WebGL**
(`--gl=swangle`), because free runners have no GPU. It is a manual
`workflow_dispatch` job: no secrets, no paid runners, no paid minutes.

## Free-tier facts (2026)

| Repo type | Free standard-runner minutes | Notes |
|---|---|---|
| Public | Free (fair-use policy) | Artifacts storage and bandwidth are free within fair use |
| Private | 2,000 minutes/month | Linux 2-core is the 1× multiplier; overage stops unless you add a payment method |

- Only **standard** runners are used. Larger runners and GPU runners are paid
  and are never requested by this workflow.
- Job timeout is capped at 45 minutes in the workflow; a full 1800-frame
  render is done as chunks (locally with `rickclips.mjs render`, or by running
  this workflow per range) to stay well inside the cap.
- Actions artifacts expire after 14 days — download the mp4 from the run page.

## How to run

Prerequisites: the studio repo (including `package-lock.json`, `remotion/`,
`remotion/three/`, `canvas2d/`, `threejs/`, the production's `timeline.json`,
and static assets under `public/models`, `public/tex`, `public/sky`) is pushed
to GitHub.

Audio: `public/audio/` is git-ignored locally (it is regenerated free with
FFmpeg). Before rendering, the workflow checks the timeline's `audio.music`
entry; if the file is missing from the checkout and `productions/<slug>/`
exists, it runs `rickclips.mjs audio <slug>` on the runner to recreate the
generated bed + SFX. If you use your own CC0 track instead, commit it under
`public/audio/<slug>/` (or adapt the step) so the runner can serve it.

```powershell
# Requires an authenticated GitHub CLI (free account):
gh workflow run render.yml -f composition=RickClipsShort `
  -f props=productions/demo/timeline.json -f frames=0-299 -f crf=16 -f scale=1
gh run list --workflow render.yml --limit 3
gh run watch <run-id>
```

From the GitHub web UI: **Actions → render → Run workflow**, fill the inputs,
then download the artifact named `<composition>-<run number>`.

## Chunked full film (done for `my-short`, 2026-12-18, and `my-short-3d`, 2026-12-19)

For the 60 s film (1800 frames) run six jobs with `frames` set to
`0-299`, `300-599`, … `1500-1799`, download the six mp4s in frame order, and
assemble them.

**3D remake (`my-short-3d`, composition `Doomsday3D`):**

```powershell
# 1) small benchmark first (6 frames) to confirm swangle speed and no errors
gh workflow run render.yml --ref main -f composition=Doomsday3D `
  -f props=productions/my-short-3d/timeline.json -f frames=1200-1205 -f crf=16 -f scale=1
# 2) six 300-frame chunks in parallel (each 26-34 min on free ubuntu-latest, cap 45 min)
foreach ($r in '0-299','300-599','600-899','900-1199','1200-1499','1500-1799') {
  gh workflow run render.yml --ref main -f composition=Doomsday3D `
    -f props=productions/my-short-3d/timeline.json -f frames=$r -f crf=16 -f scale=1
  Start-Sleep -Seconds 3
}
```

- Benchmark run #17 (id `50443650222`): 6 frames in 59 s render step (84 s whole run), artifact `Doomsday3D_gha_17.mp4` 0.23 MB — the full 3D world (Blender GLB via GLTFLoader, ink/lens-blur/bloom/grade post chain, hero cards, captions, audio) renders under `swangle`.
- Final chunks: run #18 `50444427538` (0–299, render 30.6 min), #19 `50444436525` (300–599, 26.8 min), #20 `50444444592` (600–899, 32.4 min), #21 `50444452780` (900–1199, 33.0 min), #22 `50444461834` (1200–1499, 34.1 min), #23 `50444472244` (1500–1799, 26.0 min); all succeeded first try at ~5.2–6.8 s/frame; artifacts `Doomsday3D_gha_18.mp4` … `Doomsday3D_gha_23.mp4`.
- Assembled with the recipe below into `output/final/my-short-3d_gha_full.mp4` (58.23 MiB, SHA-256 `976131185A2D0D6C3D9194FBA939CD0C536FA05E3E55FCAA55C61BC4CE827A07`), verified PASS (1800 frames, 60.000 s, 1920×1080 H.264 `yuv420p` 30 fps, AAC 48 kHz stereo). The earlier 2D cut `my-short_gha_full.mp4` was not overwritten.

Do **not** stream-copy the six MP4s directly (`ffmpeg -f concat -c copy`): each
chunk carries its own AAC priming/edit list, so the concatenated timestamps
drift (on `my-short` the direct concat measured 60.025 s video / 60.073 s audio
with a 42.7 ms video start offset). Assemble video and audio separately instead:

1. Video: `-map 0:v:0 -c:v copy -an` each chunk, concat those video-only files
   with `-c copy` (timestamps stay 0.000 s, 10.000 s per chunk → 1800 frames,
   60.000 s, no re-encode).
2. Audio: decode each chunk to 48 kHz stereo PCM WAV, trimming to exactly
   `atrim=start=0:end=10,asetpts=PTS-STARTPTS`, concat the WAVs (60.000 s), then
   encode one AAC track and mux with the copied video (`-c:v copy -c:a aac
   -b:a 192k -t 60 -movflags +faststart`).

Working PowerShell recipe (chunks in `$chunks`, frame order):

```powershell
$work = 'output/final/stitch'; New-Item -ItemType Directory -Force $work | Out-Null
$vlist = @(); $alist = @()
for ($i = 0; $i -lt $chunks.Count; $i++) {
  $v = (Resolve-Path $work).Path + "\v$i.mp4"; $a = (Resolve-Path $work).Path + "\a$i.wav"
  ffmpeg -y -v error -i $chunks[$i] -map 0:v:0 -c:v copy -an -movflags +faststart $v
  ffmpeg -y -v error -i $chunks[$i] -map 0:a:0 -vn -af "atrim=start=0:end=10,asetpts=PTS-STARTPTS" -ac 2 -ar 48000 -c:a pcm_s16le $a
  $vlist += "file '" + ($v -replace '\\','/') + "'"; $alist += "file '" + ($a -replace '\\','/') + "'"
}
Set-Content "$work/vlist.txt" $vlist -Encoding ascii; Set-Content "$work/alist.txt" $alist -Encoding ascii
ffmpeg -y -v error -f concat -safe 0 -i "$work/vlist.txt" -c copy -an "$work/video_full.mp4"
ffmpeg -y -v error -f concat -safe 0 -i "$work/alist.txt" -c:a pcm_s16le "$work/audio_full.wav"
ffmpeg -y -v error -i "$work/video_full.mp4" -i "$work/audio_full.wav" -map 0:v:0 -map 1:a:0 `
  -c:v copy -c:a aac -b:a 192k -ar 48000 -ac 2 -t 60 -movflags +faststart output/final/short_gha.mp4
ffprobe -v error -count_frames -show_entries stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,avg_frame_rate,nb_read_frames,channels,sample_rate,duration -of default=nw=1 output/final/short_gha.mp4
```

`verify_video.py` accepts any 1800-frame 1920×1080 H.264 mp4, so a stitched
GitHub build can be checked with:

```powershell
python orchestrator/scripts/verify_video.py --video output/final/short_gha.mp4 --expect 1800
```

## Status

- Workflow YAML: present, lint-checked locally, and exercised on real runs.
- Real cloud run: **recorded 2026-12-18** — `my-short` rendered on free public
  standard runners (`sumitpaswan8164-design/rickclips-cloud-studio`): two
  30-frame pipeline tests (runs #7–#8), six 300-frame chunks in parallel
  (runs #9–#14, render steps 34–151 s each), then scenes 4 and 6 re-rendered
  after a caption-length trim (runs #15–#16, 119 s / 153 s) and re-assembled
  into the verified 60.000 s final. See `docs/TEST_REPORT.md`.
  First six attempts (#1–#6) failed on workflow fixes now committed: FFmpeg is
  not preinstalled on `ubuntu-latest`, `npx remotion --version` is not a valid
  version check, and `npx render` was missing the `remotion` subcommand.
- Real cloud runs: **recorded 2026-12-19** — the true-3D remake `my-short-3d`
  (composition `Doomsday3D`) rendered on the same free public standard runners:
  6-frame benchmark run #17 (render 59 s) and six 300-frame chunk runs #18–#23
  (render steps 26.0–34.1 min each, all under the 45-min cap), assembled into
  the verified 60.000 s `output/final/my-short-3d_gha_full.mp4`. See
  `docs/TEST_REPORT.md`.
- Colab and SheepIt remain `needs-manual` (no real runs recorded yet).
- The local orchestrator render path does not depend on Actions.
