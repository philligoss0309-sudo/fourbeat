#!/usr/bin/env python3
"""Packs the 48-frame animated crowd overlays into static WebP atlases.

WebKit's drawImage shows only one frame of an animated WebP, so the game draws
cells from a static sheet instead. Crop rects must match src/stage/fan-crowd.ts.

Usage: python3 scripts/build-crowd-atlases.py <overlays-dir> [out-dir] [duo-overlays-dir]
"""
import sys
from pathlib import Path
from PIL import Image

CHARS = ('neon', 'ginger', 'cherry', 'sage', 'cadence', 'drifa')
FRAMES, COLS = 48, 6
# size: (source w, source h), tier: crop (left, top, right, bottom)
LAYOUT = {
    'desktop': ((664, 583), {'neutral': (82, 328, 418, 480), 'high': (0, 328, 664, 480), 'peak': (0, 300, 664, 486)}),
    'phone': ((748, 1282), {'neutral': (80, 782, 486, 1012), 'high': (0, 786, 748, 1012), 'peak': (0, 742, 748, 1024)}),
}

src = Path(sys.argv[1])
out = Path(sys.argv[2] if len(sys.argv) > 2 else 'public/crowd')
out.mkdir(parents=True, exist_ok=True)
DUO_PAIRS = ('neon-ginger', 'cherry-sage', 'neon-cherry', 'ginger-sage', 'neon-sage', 'ginger-cherry',
             'cadence-neon', 'cadence-ginger', 'cadence-cherry', 'cadence-sage',
             'drifa-neon', 'drifa-ginger', 'drifa-cherry', 'drifa-sage', 'drifa-cadence')


def pack(source, target, dims, box):
    im = Image.open(source)
    assert im.size == dims and im.n_frames == FRAMES, (source, im.size, im.n_frames)
    cw, ch = box[2] - box[0], box[3] - box[1]
    sheet = Image.new('RGBA', (cw * COLS, ch * (FRAMES // COLS)), (0, 0, 0, 0))
    for i in range(FRAMES):
        im.seek(i)
        frame = im.convert('RGBA')
        a = frame.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox()
        assert not a or (a[0] >= box[0] and a[1] >= box[1] and a[2] <= box[2] and a[3] <= box[3]), (source, a)
        sheet.paste(frame.crop(box), ((i % COLS) * cw, (i // COLS) * ch))
    sheet.save(target, 'WEBP', quality=90, alpha_quality=100, method=5)
    print(target.name, sheet.size, flush=True)


duo_src = Path(sys.argv[3]) if len(sys.argv) > 3 else None
for size, (dims, tiers) in LAYOUT.items():
    for tier, box in tiers.items():
        for char in CHARS:
            pack(src / f'crowdfan-{char}-{size}-{tier}-overlay-loop.webp', out / f'{char}-{size}-{tier}.webp', dims, box)
        if duo_src and tier != 'neutral':
            for pair in DUO_PAIRS:
                pack(duo_src / f'crowdduo-{pair}-{size}-{tier}-overlay-loop.webp', out / f'duo-{pair}-{size}-{tier}.webp', dims, box)
