# Audio

Three layers, all optional per production:

1. **Music bed** — one calm looped bed, generated locally with FFmpeg by
   `orchestrator/scripts/build_audio.mjs` (no paid assets) or replaced by a
   CC0 track the user provides. Target level: about −31 LUFS under narration,
   or the dominant level if the film is caption-only.
2. **SFX cues** — short generated/CC0 hits placed at visible actions
   (`timeline.audio.sfx[] = {src, from, duration, volume}`). Target −36…−40
   LUFS for light hits, −30…−34 for impacts. No whooshes, no meme sounds.
3. **Optional voice-over** — external, not generated here.

Files must live under `public/audio/<slug>/`; the orchestrator copies the mix
there and writes `timeline.audio`.

```json
{
  "music": "audio/<slug>/bed.wav",
  "musicVolume": 0.8,
  "sfx": [
    {"src": "audio/<slug>/hit.wav", "from": 120, "duration": 30, "volume": 0.6}
  ]
}
```

`build_audio.mjs` options are in `docs/PIPELINE.md`.
