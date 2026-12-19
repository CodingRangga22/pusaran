"""Smoke-pixel check for the cover: the brightest smoke pixel must sit within 40 px of the tail.

Usage: python tools/smoke-check.py with.png without.png TAILX TAILY
Smoke pixels are the ones that differ between the two renders (same frame, nosmoke=1 for the
second); the brightest is taken by luminance.
"""
import sys
from PIL import Image, ImageChops

a = Image.open(sys.argv[1]).convert('RGB')
n = Image.open(sys.argv[2]).convert('RGB')
tx, ty = float(sys.argv[3]), float(sys.argv[4])
mask = ImageChops.difference(a, n).convert('L').point(lambda v: 255 if v > 12 else 0)
lum = a.convert('L')
best, at = -1, None
W, H = a.size
mp, lp = mask.load(), lum.load()
for y in range(H):
    for x in range(W):
        if mp[x, y] and lp[x, y] > best:
            best, at = lp[x, y], (x, y)
# Among the pixels at that brightness, the nearest to the tail.
near = min(((x - tx) ** 2 + (y - ty) ** 2) ** 0.5 for y in range(H) for x in range(W) if mp[x, y] and lp[x, y] == best)
far = max(((x - tx) ** 2 + (y - ty) ** 2) ** 0.5 for y in range(H) for x in range(W) if mp[x, y] and lp[x, y] == best)
print(f'smoke px {sum(1 for y in range(H) for x in range(W) if mp[x, y])} · brightest {best} · nearest at {near:.0f} px, farthest at {far:.0f} px from tail {tx:.0f},{ty:.0f}')
print('PASS' if far <= 40 else 'FAIL', 'brightest smoke pixels within 40 px of the tail' if far <= 40 else 'some brightest smoke pixels are more than 40 px from the tail')
