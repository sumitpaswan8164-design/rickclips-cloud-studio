# AGENTS.md — RickClips Cloud Studio

This project is a standalone, zero-budget animation studio. OpenCode is the
controller. All source is reproducible from this folder.

## Read first

1. `.opencode/skills/rickclips-production/SKILL.md`
2. `.opencode/skills/cloud-blender-renderer/SKILL.md`
3. `docs/PIPELINE.md`, `docs/FREE_TIER_LIMITS.md`, `docs/TROUBLESHOOTING.md`

## Hard rules

- **Never** install, import, depend on, inspect, integrate or reference the
  commercial video editor the user banned. This studio is independent.
- **Zero budget:** no paid APIs, GPU credits, paid cloud, or free-tier bypass.
  If a service cannot do a thing for free, use an alternative and document it.
- **Test small first.** Every new component is proven on a short test
  production before a 60 s render. `node orchestrator/scripts/test_pipeline.mjs`
  is the gate.
- **Do not claim cloud integration works without a real run.** Colab, SheepIt
  and GitHub Actions require accounts/authorization; mark them `needs-manual`
  until a run is recorded in `docs/TEST_REPORT.md`.
- **Never overwrite a render the user has seen.** New outputs get `_vN` names.
- Keep all work inside `C:\Users\hp\Desktop\RickClips-Cloud-Studio`.

## Standard workflow

```
doctor → new → plan → build → blender → colab/sheepit (prep) → render → verify
```

Use the orchestrator CLI instead of hand-running tools:

```powershell
node orchestrator/scripts/rickclips.mjs <command> [args]
```

Commands: `doctor`, `new`, `plan`, `build`, `blender`, `colab`, `sheepit`,
`render`, `verify`, `status`, `resume`, `serve`, `audio`.

State lives in `orchestrator/render_state.json`; one folder per production in
`productions/<slug>/`. Final videos go to `output/final/`.

## Video contract

- 1920x1080, 30 fps, 1800 frames (60.0 s), H.264 MP4, yuv420p.
- Rick's Clips style: loose hand-drawn 2D cards in a lit 3D world, one key
  light, eased move-land-hold cameras, readable gags, calm music bed + real
  SFX. No crossfades or meme sounds.
- Captions are burned in (white heavy sans, black outline) unless the user
  asks otherwise.

## When something fails

1. Read the error in the log path printed by the orchestrator.
2. Check `docs/TROUBLESHOOTING.md`.
3. Fix the smallest thing, re-run the failed command; the chunk manager skips
   verified frames.
4. If a cloud service is the blocker, mark it manual and continue locally.
