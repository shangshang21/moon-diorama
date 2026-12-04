# 毛线纤维贴图（茅草屋顶、头发用）：离线画好存成 webp，网页里直接用（在浏览器里现画要 4 秒）
#   strands-c.webp  颜色：深浅不一的棕色短弯纤维，大多顺着 u 方向
#   strands-n.webp  法线：从颜色的亮度算出来
#   strands-m.webp  遮罩：黑底白纤维，给壳层绒毛用（每层只留纤维，表面就是一根根的）
# 用法：python3 tools/strands.py
import math, random
from PIL import Image, ImageDraw, ImageFilter
S, N, SEED = 512, 2600, 3
rnd = random.Random(SEED)
BASE, LIGHT, DARK = (0x6e, 0x42, 0x26), (0xa8, 0x74, 0x48), (0x2c, 0x17, 0x0b)
mix = lambda a, b, t: tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
SS = 2  # 先画两倍大再缩小，抗锯齿
c = Image.new('RGB', (S * SS, S * SS), mix(DARK, BASE, 0.55)); dc = ImageDraw.Draw(c)
m = Image.new('L', (S * SS, S * SS), 0); dm = ImageDraw.Draw(m)
for i in range(N):
    x, y = rnd.random() * S, rnd.random() * S
    a = (rnd.random() - 0.5) * 0.76 + ((rnd.random() - 0.5) * 2.4 if rnd.random() < 0.12 else 0)
    L = 0.09 * S * (0.45 + rnd.random() * 1.1); bend = (rnd.random() - 0.5) * L * 0.5
    dx, dy = math.cos(a) * L, math.sin(a) * L; cx, cy = -math.sin(a) * bend, math.cos(a) * bend
    t = rnd.random(); col = mix(DARK, BASE, t * 2) if t < 0.5 else mix(BASE, LIGHT, (t - 0.5) * 2)
    w = 1.2 * (0.6 + rnd.random() * 0.9)
    pts = []
    for k in range(7):
        u = k / 6
        px = (1 - u) ** 2 * (x - dx / 2) + 2 * (1 - u) * u * (x + cx) + u * u * (x + dx / 2)
        py = (1 - u) ** 2 * (y - dy / 2) + 2 * (1 - u) * u * (y + cy) + u * u * (y + dy / 2)
        pts.append((px, py))
    for ox in (-S, 0, S):
        for oy in (-S, 0, S):
            if not (-L - 4 < x + ox < S + L + 4 and -L - 4 < y + oy < S + L + 4): continue
            q = [((px + ox) * SS, (py + oy) * SS) for px, py in pts]
            dc.line(q, fill=col, width=max(1, round(w * SS)), joint='curve')
            dm.line(q, fill=int(255 * (0.55 + 0.45 * rnd.random())), width=max(1, round(w * SS * 0.9)), joint='curve')
c = c.resize((S, S), Image.LANCZOS); m = m.resize((S, S), Image.LANCZOS)
# 法线：亮度当高度
g = c.convert('L').filter(ImageFilter.GaussianBlur(0.6)); H = g.load()
n = Image.new('RGB', (S, S)); P = n.load(); k = 2.2 / 255
for y in range(S):
    for x in range(S):
        hx = (H[(x + 1) % S, y] - H[(x - 1) % S, y]) * k; hy = (H[x, (y + 1) % S] - H[x, (y - 1) % S]) * k
        l = math.sqrt(hx * hx + hy * hy + 1)
        P[x, y] = (int((-hx / l * 0.5 + 0.5) * 255), int((hy / l * 0.5 + 0.5) * 255), int((1 / l * 0.5 + 0.5) * 255))
c.save('assets/strands-c.webp', quality=88, method=6); n.save('assets/strands-n.webp', quality=90, method=6); m.save('assets/strands-m.webp', quality=88, method=6)
import os
print({f: os.path.getsize('assets/' + f) // 1024 for f in ('strands-c.webp', 'strands-n.webp', 'strands-m.webp')})
