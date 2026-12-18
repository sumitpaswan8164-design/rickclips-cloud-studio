"""Verify a rendered video file: metadata + sampled frames (blank detection).

Usage:
  python orchestrator/scripts/verify_video.py --video output/final/x_v1.mp4 --expect 1800 --samples 12
Prints a JSON report. Exit code 0 when all hard checks pass.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


def probe(video):
    r = run(["ffprobe", "-v", "error", "-count_frames", "-print_format", "json",
             "-show_streams", "-show_format", video])
    if r.returncode != 0:
        return {"ok": False, "error": r.stderr.strip()[:400]}
    j = json.loads(r.stdout)
    v = next((s for s in j.get("streams", []) if s.get("codec_type") == "video"), None)
    a = next((s for s in j.get("streams", []) if s.get("codec_type") == "audio"), None)
    if not v:
        return {"ok": False, "error": "no video stream"}
    frames = v.get("nb_read_frames") or v.get("nb_frames") or "0"
    try:
        frames = int(frames)
    except Exception:
        frames = 0
    return {
        "ok": True,
        "frames": frames,
        "nb_frames_declared": v.get("nb_frames"),
        "width": v.get("width"),
        "height": v.get("height"),
        "pix_fmt": v.get("pix_fmt"),
        "codec": v.get("codec_name"),
        "r_frame_rate": v.get("r_frame_rate"),
        "duration": float(j.get("format", {}).get("duration", 0) or 0),
        "size_mb": round(os.path.getsize(video) / 1048576, 2),
        "has_audio": a is not None,
        "audio_codec": a.get("codec_name") if a else None,
    }


def sample_frames(video, frames, samples, tmpdir):
    """Extract up to `samples` evenly spaced frames as PNGs."""
    out = []
    if frames <= 0:
        return out
    n = max(1, min(int(samples), frames))
    idxs = sorted(set(int(round(i * (frames - 1) / max(1, n - 1))) for i in range(n)))
    for k, idx in enumerate(idxs):
        dst = os.path.join(tmpdir, f"v_{idx:05d}.png")
        r = run(["ffmpeg", "-y", "-v", "error", "-i", video,
                 "-vf", f"select=eq(n\\,{idx})", "-frames:v", "1", dst])
        if r.returncode == 0 and os.path.exists(dst):
            out.append((idx, dst))
    return out


def analyze(paths):
    try:
        from PIL import Image, ImageStat
    except Exception as e:
        return {"available": False, "error": str(e), "frames": []}
    results = []
    for idx, p in paths:
        im = Image.open(p).convert("RGB")
        im.thumbnail((320, 320))
        st = ImageStat.Stat(im)
        mean = sum(st.mean) / 3.0
        std = sum(st.stddev) / 3.0
        results.append({
            "frame": idx,
            "mean": round(mean, 2),
            "std": round(std, 2),
            "blank": bool(std < 4.0 or mean < 4.0 or mean > 251.0),
            "size": list(Image.open(p).size),
        })
    return {"available": True, "frames": results}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    ap.add_argument("--expect", type=int, default=1800)
    ap.add_argument("--samples", type=int, default=12)
    ap.add_argument("--width", type=int, default=1920)
    ap.add_argument("--height", type=int, default=1080)
    ap.add_argument("--fps", type=float, default=30.0)
    ap.add_argument("--require-audio", action="store_true")
    args = ap.parse_args()

    video = os.path.abspath(args.video)
    if not os.path.exists(video):
        print(json.dumps({"ok": False, "error": "file not found: " + video}))
        sys.exit(1)

    info = probe(video)
    problems = []
    if not info.get("ok"):
        problems.append(info.get("error", "probe failed"))
    else:
        if info["frames"] != args.expect:
            problems.append(f"frames={info['frames']} expected={args.expect}")
        if [info["width"], info["height"]] != [args.width, args.height]:
            problems.append(f"resolution={info['width']}x{info['height']}")
        if info["codec"] != "h264":
            problems.append(f"codec={info['codec']}")
        if info["pix_fmt"] != "yuv420p":
            problems.append(f"pix_fmt={info['pix_fmt']}")
        num, _, den = str(info.get("r_frame_rate", "0/1")).partition("/")
        try:
            fps = float(num) / float(den or 1)
        except Exception:
            fps = 0
        if abs(fps - args.fps) > 0.05:
            problems.append(f"fps={fps:.3f}")
        if args.require_audio and not info.get("has_audio"):
            problems.append("no audio stream")

    tmpdir = tempfile.mkdtemp(prefix="rickclips-verify-")
    try:
        samples = []
        frame_analysis = {"available": False, "frames": []}
        if info.get("ok") and info.get("frames", 0) > 0:
            paths = sample_frames(video, info["frames"], args.samples, tmpdir)
            frame_analysis = analyze(paths)
            samples = [{"frame": f["frame"], "mean": f["mean"], "std": f["std"], "blank": f["blank"]}
                       for f in frame_analysis["frames"]]
            blanks = [s for s in samples if s["blank"]]
            if blanks:
                problems.append(f"blank sampled frames: {[b['frame'] for b in blanks]}")
        report = {
            "ok": len(problems) == 0,
            "video": video,
            "info": info,
            "samples": samples,
            "frame_analysis_available": frame_analysis.get("available", False),
            "problems": problems,
        }
        print(json.dumps(report, indent=2))
        sys.exit(0 if report["ok"] else 2)
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


if __name__ == "__main__":
    main()
