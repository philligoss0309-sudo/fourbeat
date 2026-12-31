"""Rewrites every PNG in a built site as lossless WebP under the same file name.

Usage: python3 scripts/shrink-pictures.py dist
Browsers read the picture type from its contents, so no address in the game changes. Each file is
decoded again and compared pixel for pixel, and stays a PNG if it differs or would not get smaller.
App icons are skipped because phones may read them outside the browser. Never run this on public/.
"""
import io
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image


def shrink(path: Path) -> tuple[int, int]:
    raw = path.read_bytes()
    picture = Image.open(io.BytesIO(raw))
    if picture.format != 'PNG' or picture.info.get('icc_profile') or 'gamma' in picture.info:
        return len(raw), len(raw)
    clear = 'A' in picture.getbands() or 'transparency' in picture.info
    pixels = picture.convert('RGBA' if clear else 'RGB')
    out = io.BytesIO()
    pixels.save(out, 'WEBP', lossless=True, quality=80, method=4, exact=True)
    small = out.getvalue()
    if len(small) >= len(raw) or Image.open(io.BytesIO(small)).convert(pixels.mode).tobytes() != pixels.tobytes():
        return len(raw), len(raw)
    path.write_bytes(small)
    return len(raw), len(small)


if __name__ == '__main__':
    root = Path(sys.argv[1])
    if not (root / 'index.html').is_file() or (root / 'package.json').exists() or not (root / 'assets').is_dir():
        sys.exit(f'{root} does not look like a built site')
    files = [p for p in root.rglob('*.png') if not p.name.startswith('icon-')]
    with ProcessPoolExecutor(os.cpu_count()) as pool:
        sizes = list(pool.map(shrink, files, chunksize=8))
    before, after = (sum(s[i] for s in sizes) / 1e6 for i in (0, 1))
    kept = sum(a == b for a, b in sizes)
    print(f'{len(files)} pictures: {before:.1f} MB to {after:.1f} MB, {kept} left as PNG')
