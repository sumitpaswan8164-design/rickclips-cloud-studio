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

## Chunked full film

For the 60 s film (1800 frames) run six jobs with `frames` set to
`0-299`, `300-599`, … `1500-1799` (or `0-149`, … for smaller pieces when a
300-frame chunk is too slow at full quality), download the six mp4s, then:

```powershell
ffmpeg -f concat -safe 0 -i chunks.txt -c copy output/final/short_gha.mp4
ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 output/final/short_gha.mp4
```

`verify_video.py` accepts any 1800-frame 1920×1080 H.264 mp4, so a stitched
GitHub build can be checked with:

```powershell
python orchestrator/scripts/verify_video.py --video output/final/short_gha.mp4 --expect 1800
```

## Status

- Workflow YAML: present and lint-checked locally.
- Real cloud run: **not yet recorded** — requires the user's GitHub account and
  a pushed repo. Until then it is listed as `needs-manual` in
  `docs/TEST_REPORT.md`.
- The local orchestrator render path does not depend on Actions.
