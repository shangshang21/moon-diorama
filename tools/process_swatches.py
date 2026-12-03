# 把 Codex 画的布料小样处理成可平铺的灰度细节图，写进 src/swatches.gen.js（data URI）
# 1. 转灰度，除以大半径模糊 → 去掉大面积明暗起伏
# 2. 针织按自相关找出针目周期，裁成整数个周期，横竖都能对上
# 3. 错位半张 + 边缘渐变混合，消掉剩下的接缝
# 4. 均值拉到 0.5，缩到 512，存 JPEG
import base64, io, json, sys
from PIL import Image, ImageFilter, ImageChops, ImageStat

def period(profile, lo, hi):
    n = len(profile); m = sum(profile) / n
    p = [v - m for v in profile]
    best, bp = -1e18, lo
    for lag in range(lo, hi):
        s = sum(p[i] * p[i + lag] for i in range(n - lag)) / (n - lag)
        if s > best: best, bp = s, lag
    return bp

def process(path, out_size=512, structured=False, blend=0.12, prange=(40, 160)):
    im = Image.open(path).convert('L')
    W, H = im.size
    if structured:
        px = list(im.getdata())
        cols = [sum(px[y * W + x] for y in range(0, H, 4)) for x in range(W)]
        rows = [sum(px[y * W + x] for x in range(0, W, 4)) for y in range(H)]
        pxp = period(cols, *prange); pyp = period(rows, *prange)
        # 小周期时取整数倍，裁掉的边尽量少
        if pxp < 40: pxp *= max(1, 48 // pxp)
        if pyp < 40: pyp *= max(1, 48 // pyp)
        cw = (W // pxp) * pxp; ch = (H // pyp) * pyp
        im = im.crop(((W - cw) // 2, (H - ch) // 2, (W - cw) // 2 + cw, (H - ch) // 2 + ch))
        print(path, 'period', pxp, pyp, 'crop', cw, ch)
        W, H = im.size
    # 去掉低频明暗
    low = im.filter(ImageFilter.GaussianBlur(radius=W / 10))
    lo = list(low.getdata()); hi = list(im.getdata())
    mean = sum(lo) / len(lo)
    flat = Image.new('L', (W, H)); flat.putdata([max(0, min(255, int(h * mean / max(1, l)))) for h, l in zip(hi, lo)])
    # 错位半张做无缝
    rolled = ImageChops.offset(flat, W // 2, H // 2)
    mask = Image.new('L', (W, H))
    bw, bh = int(W * blend), int(H * blend)
    mp = []
    for y in range(H):
        wy = min(1, min(y, H - 1 - y) / bh)
        for x in range(W):
            wx = min(1, min(x, W - 1 - x) / bw)
            mp.append(int(255 * min(wx, wy)))
    mask.putdata(mp)
    seam = Image.composite(flat, rolled, mask)
    seam = seam.resize((out_size, out_size), Image.LANCZOS)
    # 均值拉到 128，对比度适中
    st = ImageStat.Stat(seam); m, sd = st.mean[0], st.stddev[0]
    seam = seam.point(lambda v: max(0, min(255, int(128 + (v - m) * (34 / max(1, sd))))))
    buf = io.BytesIO(); seam.save(buf, 'JPEG', quality=82)
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode(), seam

out = {}
prev = Image.new('L', (512 * 5, 512 * 2))
for i, (k, st, bl, pr) in enumerate([('knit', True, 0.06, (40, 160)), ('cotton', True, 0.03, (10, 30)), ('felt', False, 0.18, (40, 160)), ('knots', False, 0.16, (40, 160)), ('grass', False, 0.16, (40, 160))]):
    uri, im = process(f'assets/swatch/{k}.png', structured=st, blend=bl, prange=pr)
    out[k] = uri
    # 预览：2×2 平铺缩小，看接缝
    t = Image.new('L', (1024, 1024))
    for a in range(2):
        for b in range(2): t.paste(im, (a * 512, b * 512))
    prev.paste(t.resize((512, 512)), (i * 512, 0)); prev.paste(im, (i * 512, 512))
prev.save('tools/logs/swatch-tiles.png')
# 木桌：保留颜色，只做无缝混合
wood = Image.open('assets/swatch/wood.png').convert('RGB')
W, H = wood.size
rolled = ImageChops.offset(wood, W // 2, H // 2)
mask = Image.new('L', (W, H)); bw = int(W * 0.12); mp = []
for y in range(H):
    wy = min(1, min(y, H - 1 - y) / bw)
    for x in range(W):
        mp.append(int(255 * min(wy, min(1, min(x, W - 1 - x) / bw))))
mask.putdata(mp)
wood = Image.composite(wood, rolled, mask).resize((1024, 1024), Image.LANCZOS)
buf = io.BytesIO(); wood.save(buf, 'JPEG', quality=80)
out['wood'] = 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()
with open('src/swatches.gen.js', 'w') as f:
    f.write('// 由 tools/process_swatches.py 生成：Codex 布料小样（灰度、可平铺）\nconst SWATCH_SRC = ' + json.dumps(out) + ';\n')
print('ok', sum(len(v) for v in out.values()) // 1024, 'KB')
