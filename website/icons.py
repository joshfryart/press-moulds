"""Draws the app's own icon (ic_launcher_fg.xml: a pendant disc with a five-petal rose) as PNGs."""
import pathlib
from PIL import Image, ImageDraw
here = pathlib.Path(__file__).resolve().parent; N = 2048; K = N / 108; Z = 1.15
P = lambda x, y: ((54 + (x - 54) * Z) * K, (54 + (y - 53) * Z) * K)
im = Image.new('RGB', (N, N), '#0F2A1C'); d = ImageDraw.Draw(im)
def disc(x, y, r, c): a, b = P(x, y); q = r * Z * K; d.ellipse([a - q, b - q, a + q, b + q], fill=c)
disc(54, 29, 6.5, '#F2C94C'); disc(54, 29, 3.5, '#0F2A1C'); disc(54, 58, 23, '#F2C94C'); disc(54, 58, 19, '#0F2A1C')
petals = ['58,52 60,44 54,42 48,44 50,52 54,58', '61,57 68,58 69,53 66,48 59,52 54,58', '58,64 63,71 67,67 67,61 60,60 54,58', '50,64 45,71 41,67 41,61 48,60 54,58', '47,57 40,58 39,53 42,48 49,52 54,58']
for s in petals:
    p = [tuple(map(float, q.split(','))) for q in s.split()]; at = (54, 58)
    for i in (0, 3):
        a, b, c = p[i:i + 3]
        for k in range(401):
            t = k / 400; w = ((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3)
            disc(sum(w[j] * q[0] for j, q in enumerate((at, a, b, c))), sum(w[j] * q[1] for j, q in enumerate((at, a, b, c))), 1.3, '#7BE0A8')
        at = c
for n, f in ((512, 'icon-512.png'), (192, 'icon-192.png'), (180, 'apple-touch-icon.png')): im.resize((n, n), Image.LANCZOS).save(here / f)
