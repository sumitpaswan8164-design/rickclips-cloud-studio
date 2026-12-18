# Troubleshooting

Start with `node orchestrator/scripts/rickclips.mjs doctor`. Most failures fall
into one of the sections below. Re-run the failed command after a fix; renders
resume from verified chunks and never redo good work.

## Doctor / environment

| Symptom | Fix |
|---|---|
| `node` or `npm` missing | Install Node.js 20+ (free, nodejs.org). Reopen the terminal. |
| `ffmpeg`/`ffprobe` missing | Install FFmpeg and put its `bin` on `PATH`; verify `ffmpeg -version`. |
| `python` missing | Install Python 3.10+; the scripts use only the standard library (Pillow optional). |
| `blender` missing | Install Blender 5.3 (free) or set `BLENDER` to the full `blender.exe` path. |
| `npm install` not run | `npm install --no-audit --no-fund` in the studio root. |
| `gh` optional missing | Only needed for GitHub Actions; log in with `gh auth login` or use the web UI. |
| Low memory warning | Close browsers/apps; render one thing at a time; use `--concurrency=1`. |

### npm install warning about esbuild install scripts

Newer npm may skip `esbuild`'s postinstall script:

```
npm warn install-scripts esbuild@... (postinstall: node install.js)
```

Remotion bundles through esbuild. If a render fails with a missing esbuild
binary, run:

```powershell
npm rebuild esbuild
# or: npm install-scripts approve esbuild
```

## Remotion / Chrome

| Symptom | Fix |
|---|---|
| First render takes many minutes before frames start | Remotion is downloading Chrome Headless Shell (free, ~100–150 MB). Let it finish once; later renders reuse the cache. |
| Download fails / offline | Reconnect and retry, or run `npx remotion browser ensure`. |
| `Error: Failed to launch browser` | Close other Chrome instances; check antivirus; retry. `npx remotion browser ensure` repairs the download. |
| Render crashes / "got 0 frames" / browser dies | RAM pressure. Close apps, run `resume <slug>`; the orchestrator retries 3× then splits the chunk. If it still fails, render the range in smaller pieces: `render <slug> --frames 720-749 --composition RickClipsShort` then stitch. |
| WebGL/ANGLE errors on Windows | Keep `--gl=angle`; if the GPU driver is too old, try `--gl=swangle` (software, slower) or `--gl=egl` on Linux. |
| Render is extremely slow | `--concurrency=1`, `--jpeg-quality=90`, and lower `--scale` while iterating. Full quality is for the final pass. |
| Composition not found | Check `remotion/index.jsx` registration and pass `--composition TestCard`/`ThreeTest` for tests. |
| `--props` ignored / timeline not applied | Pass a repo-relative path: `--props=productions/<slug>/timeline.json`. Validate the timeline with `plan`. |

### Deterministic three.js frames

`Scene3D` renders once per frame with `preserveDrawingBuffer`. If frames look
black, check the browser console with `npx remotion studio remotion/index.jsx`
and confirm `--gl=angle` works on this machine. `ThreeTest` is the smallest
reproduction (60 frames, 640×360).

## Timeline / captions

| Error from `plan` | Meaning |
|---|---|
| `scene N: starts at X, expected Y` | Gap or overlap; let `plan` assign ranges or fix `from`/`to`. |
| `scenes end at X, expected 1800` | Total length must be exactly 60 s. |
| `length not a multiple of 30` | Scene lengths must be whole seconds. |
| `kind must be one of ...` | Use `canvas`, `3d` or `title`. |
| `palette must be one of ...` | Use `day`, `dusk` or `night`. |
| `caption N: longer than 64 chars` | Shorten the caption; one idea per card. |
| `caption N: bad range` | Captions must be inside 0–1800 and `from < to`. |

After editing `timeline.json`, always run `plan` again. `build` refuses an
invalid timeline.

## Blender

| Symptom | Fix |
|---|---|
| `Blender not found` | Set `BLENDER="C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"`. |
| Vulkan warning about old AMD GPU | Harmless. Workbench rendered the smoke scene; Cycles on this machine is CPU. |
| Eevee preview black/crashes headless | Use `--engine workbench` locally; use Cycles on Colab/SheepIt. Eevee headless is not promised. |
| Cycles has no GPU / falls back to CPU | Expected on this machine. Reduce `--samples` (16–32) and resolution for previews. |
| Build is slow | Blender startup is ~20 s on the reference machine; a full build with preview takes ~1–2 min. |
| `.blend` renders at the wrong size | The blend is saved at the spec resolution (1920×1080) **before** preview overrides. Rebuild with `blender <slug>` if an old blend was made by an earlier version. |
| Missing images in manifest | Pack textures (`package_sheepit.py` does it) or use procedural materials. Cloud packaging fails on missing images by design. |

## Colab

| Symptom | Fix |
|---|---|
| `apt-get`/download fails | Retry the Blender cell; it tries the official tarball, then `apt-get install blender`. |
| No GPU | Runtime → Change runtime type → T4 GPU. If unavailable, CPU still renders the preview (slower). |
| Session disconnects | Free Colab is interactive; rerun the cells. Download outputs before idling. |
| Upload fails | Keep the zip small (procedural sets are ~1 MB). Rebuild with `colab <slug>`. |
| Notebook won't open | Regenerate it with `python cloud/colab/build_notebook.py`; it is plain nbformat 4.5 JSON. |
| Notebook asks for a file that isn't there | Run `rickclips.mjs blender <slug>` then `rickclips.mjs colab <slug>` first. |

## SheepIt

| Symptom | Fix |
|---|---|
| Queue never moves | Free priority depends on contributed points; new accounts wait. Render for others or use the local pipeline. |
| Upload rejected | Rebuild the zip with `sheepit <slug>`; check size and that `job.json` matches the blend. |
| Frames missing after download | `python cloud/sheepit/validate_frames.py --dir <dir> --expect <n>` lists the missing numbers. Re-request or re-render them. |
| "not a valid PNG" / corrupt frames | Re-download; do not rename partial files. The validator reads the PNG IHDR header. |
| Blank frames | Rendered with a wrong camera/engine or incomplete download. Validate with Pillow installed for blank detection. |
| Resolution mismatch | The job was uploaded from an old blend made before the save-order fix; rebuild and repackage. |
| No submission API | Correct — upload is manual. Status stays `needs-manual` until a real run is recorded. |

## GitHub Actions

| Symptom | Fix |
|---|---|
| Workflow not listed | Push to the default branch; Actions only shows workflows on the default branch. |
| `npm ci` fails | Commit `package-lock.json`; use Node 22 (workflow does). |
| `ffmpeg: command not found` | `ubuntu-latest` does not preinstall FFmpeg; the workflow installs `ffmpeg`/`ffprobe` via `apt-get` before rendering. |
| `npx remotion --version` prints help, or `npx render` is "not a valid npm command" | Remotion 4 has no `--version` subcommand and needs the `remotion` subcommand: read the version from `node_modules/remotion/package.json` and run `npx remotion render ...` (workflow fixed in `1bcdda0` / `5054d16`). |
| Direct `ffmpeg -f concat -c copy` of chunk mp4s gives 60.025 s / 60.073 s or an A/V start offset | Each chunk's AAC priming/edit list shifts timestamps. Concat video-only stream-copied files, concat per-chunk PCM audio trimmed to 10.000 s, encode AAC once, and mux — see `cloud/github-actions/README.md`. |
| Render times out | The job cap is 45 min. Render ranges (e.g. `0-299`) and stitch locally. |
| `--gl=swangle` crash | Lower `--concurrency` to 1 and `--scale` to 0.5; retry. Standard runners have no GPU. |
| Artifact expired | Artifacts last 14 days; re-run or download sooner. |
| Private minutes exhausted | Wait for the monthly reset or use the local renderer; the workflow does not enable billing. |
| YAML `on:` parsed oddly by a local YAML 1.1 parser | GitHub parses YAML 1.2 correctly. For local checks, `yaml.safe_load` sees `on` as boolean `True`; access both keys. |

## Audio

| Symptom | Fix |
|---|---|
| Final mp4 has no audio | Run `audio <slug>`, then `build <slug>`, then re-render. Check `timeline.audio.music` exists under `public/`. |
| Music too quiet/loud | Regenerate with `audio <slug>`; adjust `musicVolume` in `timeline.json`. Bed mean is ≈ −24 dBFS by design. |
| SFX missing at a cue | `from`/`duration` are in frames (30 = 1 s); the file must exist under `public/`. |
| FFmpeg filter error | The generator falls back to a simpler, quieter graph; keep FFmpeg current (tremolo needs `f >= 0.1`). |

## Render state / resume

- `status <slug>` shows phase, chunk progress and final path.
- `resume <slug>` skips every chunk whose frame count matches; it is always safe.
- A chunk with the wrong frame count is deleted and re-rendered.
- To force one chunk: `render <slug> --frames 600-899` (writes
  `output/final/<slug>_600-899.mp4`, does not touch the final).
- `productions/<slug>/render_state.json` is per-production; deleting it only
  forgets chunk bookkeeping, not the chunk files.
- An existing finished final (`_vN`) is never overwritten; the next render
  writes `_v(N+1)`.

## Verification

| Symptom | Fix |
|---|---|
| `frames=... expected=1800` | The stitch is incomplete; run `resume` or check the concat list. |
| `blank sampled frames` | A scene rendered empty (bad camera/GL); inspect the PNG stills in `output/previews/`, fix the composition, re-render that range. |
| `no audio stream` | See the Audio section. |
| `pix_fmt=yuvj420p` in output | Video frames were JPEG. Keep `Config.setVideoImageFormat('png')` in `remotion.config.js` and pass `--image-format=png` on CLI renders; PNG frames produce the required `yuv420p`. |
| `verify_video.py` says Pillow missing | `pip install pillow` (free) for blank-frame analysis; metadata checks still run without it. |
| `ffprobe` not found | Install FFmpeg and ensure `ffprobe` is on `PATH`. |

## Windows / PowerShell

- Quote paths with spaces: `& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" ...`
- Prefer `npm run` / `node ...` commands from the studio root.
- If a detached render dies with the terminal, use the orchestrator's chunked
  `resume` instead of a long-lived foreground process.
- The studio never touches the user's other projects; keep all paths inside
  `C:\Users\hp\Desktop\RickClips-Cloud-Studio`.

## Still stuck

1. Note the exact command and the last 30 log lines.
2. Check `productions/<slug>/render_state.json` and `verify.json`.
3. Re-run `doctor` and `test_pipeline.mjs --partial`.
4. If the blocker is a cloud account/quota, mark it `needs-manual` and continue
   locally — local rendering is always supported and free.
