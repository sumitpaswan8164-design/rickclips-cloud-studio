# Google Colab previews (free tier)

`RickClips_Blender_Preview.ipynb` renders a low-sample Cycles preview of a
production's Blender set on a free Colab runtime. The notebook is regenerated
from `build_notebook.py` (plain JSON, nbformat 4.5, no extra dependencies).

## Flow

```powershell
node orchestrator/scripts/rickclips.mjs new my-short --idea "..."
node orchestrator/scripts/rickclips.mjs blender my-short
node orchestrator/scripts/rickclips.mjs colab my-short     # writes output/previews/my-short-colab.zip
```

Then, manually:

1. Open <https://colab.research.google.com> → **File → Upload notebook** →
   `cloud/colab/RickClips_Blender_Preview.ipynb`.
2. **Runtime → Change runtime type → T4 GPU** (optional).
3. Run cells in order; upload `output/previews/<slug>-colab.zip` when prompted.
4. Save the downloaded preview bundle to `output/previews/<slug>_colab/`.
5. Record the real run in `docs/TEST_REPORT.md` — until then the production's
   `cloud.colab.status` stays `needs-manual`.

## What the notebook does

| Cell | Action |
|---|---|
| 1 | Print Python, CPU and GPU info (`nvidia-smi`) |
| 2 | Download the newest free Blender Linux tarball (falls back to `apt-get install blender`) |
| 3 | Upload the studio zip |
| 4 | Extract to `/content/rickclips` |
| 5 | Render 1–2 frames at 960×540, Cycles 24 samples (GPU if present), falls back to Workbench if Cycles fails |
| 6 | Zip previews and download |

## Free-tier limits

- Free Colab is **interactive only**. There is no API, no scheduled run, no
  background execution, and notebooks stop when the browser tab is closed or
  the runtime idles out (~30–90 min).
- GPU model/availability is not guaranteed and free daily compute varies.
- Runtimes are ephemeral; anything not downloaded is lost.
- The notebook is a **preview** tool. Final 1800-frame renders are done locally,
  on SheepIt (free points), or on GitHub Actions free runners.
- Zero budget: no Colab Pro, no GPU credits, no paid APIs are used or suggested.
