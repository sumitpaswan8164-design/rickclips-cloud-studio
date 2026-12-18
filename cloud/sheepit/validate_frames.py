"""Validate frames downloaded from SheepIt (or any PNG sequence renderer).

Usage:
  python cloud/sheepit/validate_frames.py --dir path/to/frames --expect 1800
  [--start 1] [--width 1920] [--height 1080] [--prefix frame_] [--json]

Checks per frame:
  - file name matches <prefix>####.png (also accepts bare ####.png / frame_#####.png)
  - contiguous numbering from --start for --expect frames
  - non-empty file with a valid PNG signature and IHDR dimensions
  - source resolution matches --width x --height when given
  - blank detection (frame mean/std via Pillow when installed; skipped otherwise)

Exit code 0 = all checks pass, 2 = problems found, 1 = usage/IO error.
"""
import argparse
import json
import os
import re
import struct
import sys
import zlib


def png_info(path):
    """Return (width, height) from the PNG IHDR chunk, or None if invalid."""
    try:
        with open(path, "rb") as f:
            head = f.read(24)
        if len(head) < 24 or head[:8] != b"\x89PNG\r\n\x1a\n":
            return None
        if head[12:16] != b"IHDR":
            return None
        w, h = struct.unpack(">II", head[16:24])
        return w, h
    except OSError:
        return None


def load_image_stats(path, pil_available):
    """Decode with Pillow when present; catch truncated/corrupt files."""
    if not pil_available:
        return None
    from PIL import Image, ImageStat
    try:
        with Image.open(path) as im:
            im.load()
            rgb = im.convert("RGB")
            rgb.thumbnail((320, 320))
            st = ImageStat.Stat(rgb)
            mean = sum(st.mean) / 3.0
            std = sum(st.stddev) / 3.0
            return {"mean": round(mean, 2), "std": round(std, 2),
                    "blank": bool(std < 4.0 or mean < 4.0 or mean > 251.0)}
    except Exception as e:
        return {"error": str(e)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True)
    ap.add_argument("--expect", type=int, default=1800)
    ap.add_argument("--start", type=int, default=None,
                    help="first expected frame number (default: 1, or 0 if a 0000 frame exists)")
    ap.add_argument("--width", type=int, default=1920)
    ap.add_argument("--height", type=int, default=1080)
    ap.add_argument("--any-size", action="store_true", help="skip resolution check")
    ap.add_argument("--no-blank-check", action="store_true")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    d = os.path.abspath(args.dir)
    if not os.path.isdir(d):
        print(json.dumps({"ok": False, "error": f"directory not found: {d}", "problems": []}))
        sys.exit(1)

    try:
        import PIL  # noqa: F401
        pil_available = True
    except Exception:
        pil_available = False

    name_re = re.compile(r"^(?:.*?[_-])?(\d{3,6})\.png$", re.IGNORECASE)
    numbered = {}
    other_pngs = []
    ignored = []
    for name in sorted(os.listdir(d)):
        full = os.path.join(d, name)
        if not os.path.isfile(full):
            continue
        if not name.lower().endswith(".png"):
            ignored.append(name)
            continue
        m = name_re.match(name)
        if not m:
            other_pngs.append(name)
            continue
        numbered[int(m.group(1))] = full

    problems = []
    if not numbered:
        problems.append("no numbered PNG frames found")
        start = args.start or 1
        frames = []
    else:
        nums = sorted(numbered)
        start = args.start if args.start is not None else (0 if nums[0] == 0 else 1)
        expected_nums = list(range(start, start + args.expect))
        frames = [{"n": n, "file": os.path.basename(numbered[n]), "bytes": os.path.getsize(numbered[n])}
                  for n in nums]
        missing = [n for n in expected_nums if n not in numbered]
        extra = [n for n in nums if n not in set(expected_nums)]
        if missing:
            problems.append(f"missing {len(missing)} frame(s), first: {missing[:12]}")
        if extra:
            problems.append(f"{len(extra)} unexpected extra frame(s), first: {extra[:12]}")
        if len(numbered) != args.expect:
            problems.append(f"found {len(numbered)} frames, expected {args.expect}")

    size_set = set()
    blank = []
    corrupt = []
    blank_checked = 0
    for fr in frames:
        path = numbered[fr["n"]]
        if fr["bytes"] <= 0:
            problems.append(f"frame {fr['n']}: empty file")
            corrupt.append(fr["n"])
            continue
        info = png_info(path)
        if info is None:
            problems.append(f"frame {fr['n']}: not a valid PNG")
            corrupt.append(fr["n"])
            continue
        w, h = info
        fr["width"], fr["height"] = w, h
        size_set.add(f"{w}x{h}")
        if not args.any_size and (w != args.width or h != args.height):
            if len(problems) < 20:
                problems.append(f"frame {fr['n']}: size {w}x{h}, expected {args.width}x{args.height}")
        if pil_available and (args.no_blank_check or fr["n"] % max(1, len(frames) // 24 or 1) == start % max(1, len(frames) // 24 or 1)):
            st = load_image_stats(path, pil_available)
            if st and st.get("error"):
                problems.append(f"frame {fr['n']}: corrupt image ({st['error'][:80]})")
                corrupt.append(fr["n"])
            elif st:
                blank_checked += 1
                if st["blank"]:
                    blank.append(fr["n"])
    if blank:
        problems.append(f"{len(blank)} blank frame(s): {blank[:20]}")
    if other_pngs:
        problems.append(f"{len(other_pngs)} PNG(s) without frame number: {other_pngs[:5]}")

    report = {
        "ok": len(problems) == 0,
        "dir": d,
        "expected": args.expect,
        "found": len(numbered),
        "start": start if numbered else None,
        "expectedEnd": (start + args.expect - 1) if numbered else None,
        "sizes": sorted(size_set),
        "expectedSize": None if args.any_size else f"{args.width}x{args.height}",
        "blankCheck": ("pillow" if pil_available else "unavailable (pip install pillow to enable)"),
        "blankChecked": blank_checked,
        "blankFrames": blank[:20],
        "corruptFrames": corrupt[:20],
        "otherPngs": other_pngs[:10],
        "ignoredFiles": ignored[:10],
        "problems": problems,
    }
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print(f"validate_frames: {'PASS' if report['ok'] else 'FAIL'} — {report['found']}/{report['expected']} frames in {d}")
        if numbered:
            print(f"  range {report['start']}..{report['expectedEnd']} · sizes {', '.join(report['sizes']) or '-'} · blank check: {report['blankCheck']} ({blank_checked} sampled)")
        for p in problems:
            print("  - " + p)
    sys.exit(0 if report["ok"] else 2)


if __name__ == "__main__":
    main()
