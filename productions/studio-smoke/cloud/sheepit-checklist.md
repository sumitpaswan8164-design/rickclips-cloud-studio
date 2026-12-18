# SheepIt package — studio-smoke

Package: output/previews/studio-smoke-sheepit.zip
Frames: 1-1800 · Blend: studio-smoke_sheepit.blend · Packed assets: yes

## Manual submission (SheepIt has no public API)
1. Create a free account at https://www.sheepit-renderfarm.com
2. Install the SheepIt client (free) and log in, OR use the web upload form.
3. Upload the zip, set output format PNG, frame range 1-1800.
4. Wait for the queue (priority depends on contributed points), then download frames.
5. Validate the frames locally:

   python cloud/sheepit/validate_frames.py --dir <download dir> --expect 1800
