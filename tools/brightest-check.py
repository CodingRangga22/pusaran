"""The brightest pixel of the whole frame must sit at the tail, where the smoke is born.

    python tools/brightest-check.py shot.png TAIL_X TAIL_Y [RADIUS]

Luminance is Rec.601 (0.299 R + 0.587 G + 0.114 B). Every pixel within half a level of the
frame's maximum must lie within RADIUS px (default 40) of the tail. The same test runs on the
300 px review copy (area-averaged, as the review copies are, so no resampling overshoot), with the
radius scaled. Prints one line per scale; exit 1 on a failure.
"""
import sys
import numpy as np
from PIL import Image


def brightest(im, tail, radius):
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    lum = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
    top = float(lum.max())
    ys, xs = np.nonzero(lum >= top - 0.5)
    d = np.hypot(xs - tail[0], ys - tail[1])
    far = float(d.max())
    return far <= radius, top, len(xs), far


def check(png, tail, radius=40.0):
    im = Image.open(png)
    lines, ok_all = [], True
    for label, img, t, r in (('1280', im, tail, radius), ('300', im.resize((300, round(300 * im.height / im.width)), Image.BOX), (tail[0] * 300 / im.width, tail[1] * 300 / im.width), radius * 300 / im.width)):
        ok, top, n, far = brightest(img, t, r)
        ok_all &= ok
        lines.append(f'{"PASS" if ok else "FAIL"} brightest pixel at {label} px: luminance {top:.1f}, {n} px at the max, farthest {far:.1f} px from the tail (limit {r:.1f})')
    return ok_all, lines


if __name__ == '__main__':
    ok, lines = check(sys.argv[1], (float(sys.argv[2]), float(sys.argv[3])), float(sys.argv[4]) if len(sys.argv) > 4 else 40.0)
    print('\n'.join(lines))
    sys.exit(0 if ok else 1)
