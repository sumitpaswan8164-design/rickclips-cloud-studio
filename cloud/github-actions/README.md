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
`canvas2d/`, `threejs/` and the production's `timeline.json`) is pushed to
GitHub.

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

## Chunked full film (done for `my-short`, 2026-12-18)

For the 60 s film (1800 frames) run six jobs with `frames` set to
`0-299`, `300-599`, … `1500-1799`, download the six mp4s in frame order, and
assemble them.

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
- Colab and SheepIt remain `needs-manual` (no real runs recorded yet).
- The local orchestrator render path does not depend on Actions.
