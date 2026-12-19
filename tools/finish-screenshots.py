"""Turn the raw PNG renders in out-shots/ into the hand-in screenshots and review sheets.

- screenshots/N-name.jpg: 1280x800 JPEG, quality lowered until each is under 240 KB (gate cap 256 KiB).
- out-shots/review-300/: every shot shrunk to 300 px wide, for the readability pass.
- contact-sheet-<milestone>.png: the cover at 768x480 on top, the others at 250 px beneath,
  the way the judge sees the entry.

Usage: python tools/finish-screenshots.py m1
"""
import json
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAX_BYTES = 240 * 1000
milestone = sys.argv[1] if len(sys.argv) > 1 else 'm1'

shots = json.load(open(os.path.join(ROOT, 'shots.json'), encoding='utf-8'))
os.makedirs(os.path.join(ROOT, 'screenshots'), exist_ok=True)
review = os.path.join(ROOT, 'out-shots', 'review-300')
os.makedirs(review, exist_ok=True)

finished = []
for s in shots:
    name = s['name']
    raw = Image.open(os.path.join(ROOT, 'out-shots', name.replace('.jpg', '.png'))).convert('RGB')
    if raw.size != (1280, 800):
        raw = raw.resize((1280, 800), Image.LANCZOS)
    dest = os.path.join(ROOT, 'screenshots', name)
    for q in range(90, 40, -4):
        raw.save(dest, 'JPEG', quality=q, optimize=True, progressive=True)
        if os.path.getsize(dest) <= MAX_BYTES:
            break
    size = os.path.getsize(dest)
    raw.resize((300, round(300 * 800 / 1280)), Image.LANCZOS).save(os.path.join(review, name.replace('.jpg', '.png')))
    finished.append((name, raw))
    print(f'{name}: 1280x800 JPEG q{q} {size} bytes {"OK" if size <= MAX_BYTES else "OVER"}')

# Contact sheet: cover large, the rest small beneath, on a dark ground.
cover = finished[0][1].resize((768, 480), Image.LANCZOS)
small = [im.resize((250, round(250 * 800 / 1280)), Image.LANCZOS) for _, im in finished[1:]]
gap = 9
sheet = Image.new('RGB', (768, 480 + gap + small[0].height), (18, 20, 24))
sheet.paste(cover, (0, 0))
x = 0
for im in small:
    sheet.paste(im, (x, 480 + gap))
    x += im.width + gap
out = os.path.join(ROOT, f'contact-sheet-{milestone}.png')
sheet.save(out)
print(f'contact sheet: {os.path.basename(out)} {sheet.size[0]}x{sheet.size[1]}')
