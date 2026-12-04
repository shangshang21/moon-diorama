# ---------------------------------------------------------------
# 布房子：Blender 无界面脚本建模 + 烘焙光照（环境光遮蔽、窗户和门洒出来的暖光），导出 glb 和两张光照贴图。
#
# 用法（不需要插件）：
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/house.py -- assets/raw [render] [export] [lo]   （再跑 sh tools/pack.sh 压缩）
#   lo：低采样快速试一版
#
# 做法：
#   - 墙是一块块塞了棉花的毛毡石块（圆角、正面鼓一点），一层层错缝砌，转角处两面轮流压角；
#     石块之间露出后面一层深一点的底布，烘焙后缝隙自然变暗；
#   - 屋顶：厚软垫 + 6 排一束束压着的稻草卷，屋脊一根圆枕；烟囱是灰色针织石块一圈圈垒起来的；
#   - 门是 5 块竖木板（顶上跟着拱形走）加一扇圆小窗，窗户拱形、十字窗棂、窗台；
#   - 门边一枝爬藤，绿叶子加小白花；
#   - 所有静止的部件合成一个网格，第二套 UV（lm）展开后烘两张图：
#       house-ao   环境光遮蔽（Cycles AO）
#       house-light 窗户、门上小窗发出的暖光照到墙、窗台、门框、台阶上的亮度（只算光，不乘颜色）
#     网页里分别当 aoMap、lightMap 贴上去，月光和阴影照旧实时算；
#   - 石块、屋顶稻草排、门框边上要缝的针脚，折线存进节点的 extras（seams），网页里缝 3D 针脚。
# 坐标：Blender Z 朝上、房子正面朝 -Y；导出 glTF 后是 Y 朝上、正面朝 +Z，和网页里原来的程序化房子尺寸一致。
# ---------------------------------------------------------------
import bpy, bmesh, math, json, os, sys, random, time
from math import sin, cos, pi, atan2, sqrt, hypot
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS else '/tmp/house'
DO_RENDER = 'render' in ARGS
DO_EXPORT = 'export' in ARGS
LO = 'lo' in ARGS
os.makedirs(OUT, exist_ok=True)
rnd = random.Random(11)
T0 = time.time()

bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene

# 尺寸和网页里原来的房子一样（房子局部坐标，网页里再放大 1.3 倍摆到地上）
W, D, H, RISE = 1.7, 1.35, 1.05, 0.68
CORE = 0.035           # 底布比墙面往里收多少
BD = 0.075             # 石块厚度
WF = D / 2 - CORE + BD  # 正面石块外表面的 y（取负）：约 0.715

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import MAT

for n, c, r in [
    ('felt', 0xffffff, 0.95),        # 墙面石块（颜色在顶点色 tint 里）
    ('core', 0x9c8c70, 0.95),        # 石块后面的底布
    ('thatch', 0x9a6034, 0.95), ('thatch2', 0x7e4a28, 0.95), ('roofBase', 0x6e3e1e, 0.95),
    ('stone', 0x9a948a, 0.95), ('stone2', 0x7c776e, 0.95),
    ('wood', 0x6a4428, 0.9), ('woodDark', 0x4a2e1a, 0.9),
    ('metal', 0xd8b060, 0.4),
    ('stem', 0x4e7a2c, 0.9), ('leaf', 0x5f9a38, 0.9), ('petal', 0xf6f2e6, 0.9), ('flowerCtr', 0xe8b830, 0.8),
]:
    mat(n, c, r, vcol=(n == 'felt'))
mat('glass', 0xffb35a, 0.6, emit=6.0)

def wall_frame(side):
    """墙面局部坐标 → 房子坐标。墙面局部：x 沿墙、z 朝上、-y 朝外。side: front/back/left/right"""
    if side == 'front': return Matrix.Translation((0, -(D / 2 - CORE), 0))
    if side == 'back': return Matrix.Translation((0, D / 2 - CORE, 0)) @ Matrix.Rotation(pi, 4, 'Z')
    if side == 'right': return Matrix.Translation((W / 2 - CORE, 0, 0)) @ Matrix.Rotation(pi / 2, 4, 'Z')
    if side == 'left': return Matrix.Translation((-(W / 2 - CORE), 0, 0)) @ Matrix.Rotation(-pi / 2, 4, 'Z')

def arch_pts(w, h, cx, z0, n=16):
    """拱形开口的轮廓（从右下沿拱到左下），在墙面局部 x-z 平面"""
    pts = [(cx + w / 2, z0)]
    for i in range(n + 1):
        a = i / n * pi
        pts.append((cx + cos(a) * w / 2, z0 + h - w / 2 + sin(a) * w / 2))
    pts.append((cx - w / 2, z0))
    return pts

def arch_top(w, h, cx, z0):
    def f(x):
        dx = x - cx
        return z0 + h - w / 2 + sqrt(max(0.0, (w / 2) ** 2 - dx * dx))
    return f

B = Builder()

# ---------------- 开口（墙面局部坐标：x 沿墙，z 从地面算）----------------
# 网页原来：门 x=0.34 宽 0.42 高 0.66 底 0.03；前窗 x=-0.4 中心高 0.62 宽 0.34 高 0.42；侧窗中心高 0.6 宽 0.32 高 0.4
OPEN = {
    'front': [dict(kind='door', cx=0.34, w=0.50, z0=0.0, h=0.74), dict(kind='win', cx=-0.4, w=0.40, z0=0.62 - 0.23, h=0.46)],
    'back': [],
    'right': [dict(kind='win', cx=0.05, w=0.38, z0=0.6 - 0.22, h=0.44)],
    'left': [dict(kind='win', cx=0.05, w=0.38, z0=0.6 - 0.22, h=0.44)],
}
GABLE_WIN = dict(cx=0.0, cz=H + 0.3, r=0.14)

# ---------------- 底布：一个收进去的盒子加两片山墙 ----------------
core = new_bm()
cw, cd = W / 2 - CORE, D / 2 - CORE
vs = [core.verts.new(p) for p in [(-cw, -cd, 0), (cw, -cd, 0), (cw, cd, 0), (-cw, cd, 0), (-cw, -cd, H), (cw, -cd, H), (cw, cd, H), (-cw, cd, H), (0, -cd, H + RISE), (0, cd, H + RISE)]]
for q in [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 8), (6, 7, 9), (5, 6, 9, 8), (7, 4, 8, 9)]:
    core.faces.new([vs[i] for i in q])
bmesh.ops.recalc_face_normals(core, faces=core.faces)
uvl = core.loops.layers.uv[UV]
for f in core.faces:
    n = f.normal
    for l in f.loops:
        p = l.vert.co
        l[uvl].uv = ((p.x if abs(n.y) > abs(n.x) else p.y) * 2, p.z * 2)
B.add(core, 'core')

# ---------------- 墙面石块 ----------------
PAL = [(0.96, 0.91, 0.80), (0.98, 0.95, 0.87), (0.92, 0.86, 0.74), (0.89, 0.83, 0.70), (0.94, 0.90, 0.84), (0.97, 0.89, 0.77)]
ROWS = 6
RH = H / ROWS
GAP = 0.012
blocks_n = 0

def wall_len(side):
    return W if side in ('front', 'back') else D

def gable_half(z):
    """山墙在高度 z 处的半宽（墙面局部）"""
    return max(0.0, (W / 2 - CORE) * (1 - (z - H) / RISE))

def add_block(side, x0, x1, z0, z1, rowi, overhang=0.0):
    global blocks_n
    L, Hh = x1 - x0 - GAP, z1 - z0 - GAP
    if L < 0.05 or Hh < 0.04: return
    jitter = (rnd.uniform(-0.004, 0.004), rnd.uniform(-0.006, 0.004))
    depth = BD + rnd.uniform(-0.008, 0.01)
    bm = pillow(L, Hh, depth, r=0.026, puff=0.014 + rnd.uniform(0, 0.008), uvscale=1.6, uvoff=(rnd.random(), rnd.random()))
    M = wall_frame(side) @ Matrix.Translation(((x0 + x1) / 2 + jitter[0], -depth / 2 + 0.004, (z0 + z1) / 2 + jitter[1])) @ Matrix.Rotation(rnd.uniform(-0.025, 0.025), 4, 'Y')
    place(bm, M)
    B.add(bm, 'felt', PAL[rnd.randrange(len(PAL))])
    blocks_n += 1
    # 一部分石块正面缝一圈虚线针脚
    if rnd.random() < 0.55:
        ins = 0.03
        a, b = L / 2 - ins, Hh / 2 - ins
        pts = []
        for lx, lz in rrect(a, b):
            p = M @ Vector((lx, -depth / 2 - 0.012, lz))
            pts.append(p)
        nrm = (wall_frame(side).to_3x3() @ Vector((0, -1, 0))).normalized()
        B.seam(pts, nrm, closed=True)

def rrect(a, b, ch=0.012):
    """圆角矩形的 8 个角点（针脚沿着走）"""
    return [(a - ch, -b), (a, -b + ch), (a, b - ch), (a - ch, b), (-a + ch, b), (-a, b - ch), (-a, -b + ch), (-a + ch, -b)]

def blocked(side, z0, z1):
    """这一行在墙上被开口挡住的 x 区间（墙面局部）"""
    out = []
    for o in OPEN[side]:
        top = o['z0'] + o['h']
        if z1 > o['z0'] + 0.01 and z0 < top - 0.01:
            out.append((o['cx'] - o['w'] / 2 - 0.02, o['cx'] + o['w'] / 2 + 0.02))
    return sorted(out)

def fill_row(side, xa, xb, z0, z1, rowi, minL=0.2, maxL=0.34):
    # 一行里按随机长度切成石块；第一块按行号错开半块（错缝）
    x = xa
    first = True
    while xb - x > 0.06:
        L = rnd.uniform(minL, maxL)
        if first and rowi % 2: L *= 0.55
        first = False
        if xb - (x + L) < minL * 0.6: L = xb - x
        add_block(side, x, x + L, z0, z1, rowi)
        x += L

for side in ('front', 'back', 'left', 'right'):
    Lw = wall_len(side) / 2 - CORE
    for i in range(ROWS):
        z0, z1 = i * RH, (i + 1) * RH
        # 转角：前后墙在偶数行伸出去压住侧墙，奇数行反过来
        cover = (side in ('front', 'back')) == (i % 2 == 0)
        ext = BD if cover else -0.002
        xa, xb = -Lw - ext, Lw + ext
        segs = []
        cur = xa
        for a_, b_ in blocked(side, z0, z1):
            if a_ > cur: segs.append((cur, a_))
            cur = max(cur, b_)
        if cur < xb: segs.append((cur, xb))
        for a_, b_ in segs: fill_row(side, a_, b_, z0, z1, i)
    # 门窗拱顶上方：一块“过梁”石补住开口和上一行之间的空
    for o in OPEN[side]:
        top = o['z0'] + o['h']
        rtop = math.ceil((top - 0.01) / RH) * RH
        if rtop - top > 0.05:
            add_block(side, o['cx'] - o['w'] / 2 - 0.04, o['cx'] + o['w'] / 2 + 0.04, top + 0.005, rtop, 0)
    # 山墙（前后两面）
    if side in ('front', 'back'):
        gr = 4
        gh = RISE / gr
        for i in range(gr):
            z0, z1 = H + i * gh, H + (i + 1) * gh
            hw = gable_half(z0 + gh * 0.35) + 0.04
            if hw < 0.08: continue
            segs = [(-hw, hw)]
            if side == 'front':
                g = GABLE_WIN
                if z1 > g['cz'] - g['r'] - 0.02 and z0 < g['cz'] + g['r'] + 0.02:
                    segs = [(-hw, g['cx'] - g['r'] - 0.03), (g['cx'] + g['r'] + 0.03, hw)]
            for a_, b_ in segs:
                if b_ - a_ > 0.07: fill_row(side, a_, b_, z0, z1, i + 1, 0.16, 0.26)
print('BLOCKS', blocks_n, round(time.time() - T0, 1), 's')

# ---------------- 门 ----------------
FRONT = wall_frame('front')
FN = Vector((0, -1, 0))
door = OPEN['front'][0]
DW, DH = 0.42, 0.68
dcx = door['cx']
top = arch_top(DW, DH, 0.0, 0.02)
NPL = 5
for k in range(NPL):
    x0 = -DW / 2 + k * DW / NPL; x1 = x0 + DW / NPL
    xm = (x0 + x1) / 2
    hh = top(xm) - 0.02
    # 门板：顶边跟着拱形走
    bm = pillow(DW / NPL - 0.008, hh, 0.05, r=0.012, puff=0.004, segx=1, topfn=lambda x, xm=xm, hh=hh: top(x + xm) - 0.02 - hh / 2, uvscale=2.0, uvoff=(k * 0.37, 0))
    place(bm, FRONT @ Matrix.Translation((dcx + xm, -0.005, 0.02 + hh / 2)))
    B.add(bm, 'wood' if k % 2 else 'woodDark')
# 门上小圆窗
dwz = 0.48
ring = [Vector((dcx + cos(a) * 0.075, 0, dwz + sin(a) * 0.075)) for a in [i / 24 * 2 * pi for i in range(24)]]
bm = sweep([FRONT @ (p + Vector((0, -0.045, 0))) for p in ring], 0.018, n=8, closed=True, vscale=6)
B.add(bm, 'woodDark')
gl = new_bm(); uvl = gl.loops.layers.uv[UV]
cv = gl.verts.new(FRONT @ Vector((dcx, -0.036, dwz)))
rim = [gl.verts.new(FRONT @ Vector((dcx + cos(a) * 0.072, -0.036, dwz + sin(a) * 0.072))) for a in [i / 20 * 2 * pi for i in range(20)]]
for i in range(20):
    f = gl.faces.new((cv, rim[(i + 1) % 20], rim[i]))
    for l in f.loops:
        p = FRONT.inverted() @ l.vert.co
        l[uvl].uv = ((p.x - dcx) / 0.144 + 0.5, (p.z - dwz) / 0.144 + 0.5)
bmesh.ops.recalc_face_normals(gl, faces=gl.faces)
for f in gl.faces:
    if f.normal.y > 0: f.normal_flip()
B.add(gl, 'glass')
# 门框：沿拱形一圈粗布条
fr = [FRONT @ Vector((x, -0.05, z)) for x, z in arch_pts(DW + 0.06, DH + 0.04, dcx, 0.0, 20)]
B.add(sweep(fr, 0.042, n=10, vscale=8, caps=True), 'wood')
B.seam([FRONT @ Vector((x, -0.095, z)) for x, z in arch_pts(DW + 0.06, DH + 0.04, dcx, 0.0, 20)][1:-1], FN)
# 门把手
kn = ellipsoid(0.03, 10, 8); place(kn, FRONT @ Matrix.Translation((dcx + 0.13, -0.08, 0.33)))
B.add(kn, 'metal')
# 台阶：两层灰石块，每层两块
for k, (w_, y_, z_) in enumerate([(0.62, 0.2, 0.06), (0.5, 0.09, 0.15)]):
    for s in (-1, 1):
        L = w_ / 2 - 0.01
        bm = pillow(L, 0.11, 0.2, r=0.035, puff=0.01, back=True, uvscale=1.5, uvoff=(rnd.random(), rnd.random()))
        place(bm, Matrix.Translation((dcx + s * (L / 2 + 0.005) + rnd.uniform(-0.01, 0.01), -(D / 2 - CORE) - y_, z_ - 0.005)) @ Matrix.Rotation(rnd.uniform(-0.04, 0.04), 4, 'Z'))
        B.add(bm, 'stone' if (k + (s > 0)) % 2 else 'stone2')

# ---------------- 窗户：拱形暖光玻璃 + 粗窗框 + 十字窗棂 + 窗台 ----------------
def window(side, o):
    M = wall_frame(side)
    nrm = (M.to_3x3() @ Vector((0, -1, 0))).normalized()
    w, h, cx, z0 = o['w'] - 0.06, o['h'] - 0.04, o['cx'], o['z0'] + 0.02
    # 玻璃（凹进去一点）
    g = new_bm(); uvl = g.loops.layers.uv[UV]
    outline = arch_pts(w, h, cx, z0, 16)
    c = g.verts.new(M @ Vector((cx, -0.01, z0 + h * 0.45)))
    rv = [g.verts.new(M @ Vector((x, -0.01, z))) for x, z in outline]
    for i in range(len(rv)):
        f = g.faces.new((c, rv[i], rv[(i + 1) % len(rv)]))
        for l in f.loops:
            p = M.inverted() @ l.vert.co
            l[uvl].uv = ((p.x - cx) / w + 0.5, (p.z - z0) / h)
    g.normal_update()
    for f in g.faces:
        if f.normal.dot(nrm) < 0: f.normal_flip()
    B.add(g, 'glass')
    # 窗框
    fr = [M @ Vector((x, -0.045, z)) for x, z in arch_pts(w + 0.05, h + 0.03, cx, z0 - 0.01, 20)]
    B.add(sweep(fr, 0.036, n=10, vscale=8), 'wood')
    B.seam([M @ Vector((x, -0.084, z)) for x, z in arch_pts(w + 0.05, h + 0.03, cx, z0 - 0.01, 20)][1:-1], nrm)
    # 十字窗棂
    for bx, bz, bl, bh in [(cx, z0 + h * 0.5, 0.026, h - 0.02), (cx, z0 + h * 0.5, w - 0.02, 0.026)]:
        bm = pillow(bl, bh, 0.03, r=0.011, puff=0.0, back=True)
        place(bm, M @ Matrix.Translation((bx, -0.03, bz)))
        B.add(bm, 'woodDark')
    # 窗台
    bm = pillow(w + 0.2, 0.07, 0.13, r=0.028, puff=0.006, back=True, uvscale=2.0)
    place(bm, M @ Matrix.Translation((cx, -0.09, z0 - 0.03)))
    B.add(bm, 'wood')

for side, ops in OPEN.items():
    for o in ops:
        if o['kind'] == 'win': window(side, o)
# 山墙上的圆窗
g = GABLE_WIN
gc = Vector((g['cx'], 0, g['cz']))
gl = new_bm(); uvl = gl.loops.layers.uv[UV]
cv = gl.verts.new(FRONT @ (gc + Vector((0, -0.01, 0))))
rim = [gl.verts.new(FRONT @ (gc + Vector((cos(a) * g['r'], -0.01, sin(a) * g['r'])))) for a in [i / 24 * 2 * pi for i in range(24)]]
for i in range(24):
    f = gl.faces.new((cv, rim[(i + 1) % 24], rim[i]))
    for l in f.loops:
        p = FRONT.inverted() @ l.vert.co
        l[uvl].uv = ((p.x - gc.x) / (2 * g['r']) + 0.5, (p.z - gc.z) / (2 * g['r']) + 0.5)
gl.normal_update()
for f in gl.faces:
    if f.normal.y > 0: f.normal_flip()
B.add(gl, 'glass')
ringp = [FRONT @ (gc + Vector((cos(a) * (g['r'] + 0.02), -0.045, sin(a) * (g['r'] + 0.02)))) for a in [i / 28 * 2 * pi for i in range(28)]]
B.add(sweep(ringp, 0.034, n=10, closed=True, vscale=8), 'wood')
B.seam([FRONT @ (gc + Vector((cos(a) * (g['r'] + 0.02), -0.082, sin(a) * (g['r'] + 0.02)))) for a in [i / 28 * 2 * pi for i in range(28)]], FN, closed=True)
for bl, bh in [(0.024, 2 * g['r']), (2 * g['r'], 0.024)]:
    bm = pillow(bl, bh, 0.03, r=0.01, puff=0.0, back=True)
    place(bm, FRONT @ Matrix.Translation((gc.x, -0.03, gc.z)))
    B.add(bm, 'woodDark')

# ---------------- 屋顶 ----------------
ang = atan2(RISE, W / 2)
slopeLen = hypot(W / 2, RISE) + 0.32
RZ = D + 0.5   # 屋顶沿屋脊方向的长度（前后各伸出 0.25）
for side in (-1, 1):
    # 屋面局部：x 沿坡往下（朝屋檐），y 沿屋脊，z 朝外
    cx, cz = side * (W / 4 + 0.03), H + RISE / 2 + 0.1
    down = Vector((side * cos(ang), 0, -sin(ang)))
    up_n = Vector((side * sin(ang), 0, cos(ang)))
    R = Matrix(((down.x, 0, up_n.x), (0, 1, 0), (down.z, 0, up_n.z))).to_4x4()
    base = Matrix.Translation((cx, 0, cz)) @ R
    # 软垫屋面（看得见的是下面和边，上面被稻草排盖住）
    bm = pillow(slopeLen, RZ, 0.2, r=0.07, puff=0.03, back=True, uvscale=1.2)
    # pillow 的“正面”朝 -y，这里要让厚度方向朝 z：先绕 x 转 90°
    place(bm, base @ Matrix.Rotation(-pi / 2, 4, 'X'))
    B.add(bm, 'roofBase')
    # 稻草排：从屋脊往屋檐 7 排，每排一束压扁的粗卷，往下压着下一排
    NR = 8
    for i in range(NR):
        t = i / (NR - 1)
        s = -slopeLen / 2 + 0.13 + t * (slopeLen - 0.26)
        pts = []
        for j in range(29):
            yy = -RZ / 2 + 0.13 + j / 28 * (RZ - 0.26)
            wob = 0.014 * sin(j * 0.77 + i * 2.1) + 0.006 * sin(j * 1.8 + i)
            pts.append(base @ Vector((s + wob, yy, 0.1 + 0.03 + 0.012 * t + 0.006 * sin(j * 1.26 + i))))
        rad = 0.1
        bm = sweep(pts, rad, n=10, aspect=0.42, ref=up_n, vscale=6, caps=True, ply=0.03, plyFreq=22)
        B.add(bm, 'thatch' if i % 2 else 'thatch2')
        # 每排上面一行白色跑针
        B.seam([base @ Vector((s - 0.02 + 0.012 * sin(j * 1.3 + i * 2.1), -RZ / 2 + 0.06 + j / 24 * (RZ - 0.12), 0.1 + 0.035 + rad * 0.55 + 0.012)) for j in range(25)], up_n)
    # 屋檐一圈：粗圆卷边
    eave = [base @ Vector((slopeLen / 2 - 0.02, -RZ / 2 + 0.03 + j / 32 * (RZ - 0.06), 0.06)) for j in range(33)]
    B.add(sweep(eave, 0.075, n=10, ref=up_n, vscale=6, ply=0.03, plyFreq=24), 'thatch2')
    B.seam([p + down * 0.02 + up_n * 0.075 for p in eave[1:-1]], up_n)
    # 前后山墙边：沿坡的卷边
    for e in (-1, 1):
        rake = [base @ Vector((-slopeLen / 2 + 0.06 + j / 24 * (slopeLen - 0.1), e * (RZ / 2 - 0.06), 0.12)) for j in range(25)]
        B.add(sweep(rake, 0.095, n=10, ref=Vector((0, e, 0)), vscale=6, ply=0.03, plyFreq=24), 'thatch')
        B.seam([p + Vector((0, e * 0.097, 0)) for p in rake[1:-1]], Vector((0, e, 0)))
# 屋脊圆枕
ridge = [Vector((0, -RZ / 2 - 0.03 + j / 24 * (RZ + 0.06), H + RISE + 0.22)) for j in range(25)]
B.add(sweep(ridge, 0.12, n=12, vscale=5, ply=0.03, plyFreq=22), 'thatch2')
B.seam([p + Vector((0, 0, 0.12)) for p in ridge[1:-1]], Vector((0, 0, 1)))

# ---------------- 烟囱：灰色针织石块垒四圈，顶上一圈粗边 ----------------
CH = Vector((-W * 0.27, 0.22, H + RISE * 0.78))   # 中心（和网页原来的一样）
CS, CHH = 0.34, 0.74
cb = new_bm()
bmesh.ops.create_cube(cb, size=1.0)
for v in cb.verts: v.co = Vector((v.co.x * (CS - 0.04), v.co.y * (CS - 0.04), v.co.z * CHH)) + CH
B.add(cb, 'stone2')
for i in range(4):
    z0 = CH.z - CHH / 2 + i * CHH / 4
    for k, rot in enumerate((0, pi / 2, pi, -pi / 2)):
        cover = (k % 2) == (i % 2)
        L = CS + (0.08 if cover else -0.07)
        M = Matrix.Translation(CH) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Translation((0, -(CS / 2 - 0.035), z0 - CH.z + CHH / 8))
        bm = pillow(L, CHH / 4 - 0.016, 0.075, r=0.024, puff=0.012, uvscale=1.6, uvoff=(rnd.random(), rnd.random()))
        place(bm, M @ Matrix.Translation((rnd.uniform(-0.01, 0.01), -0.0375, 0)))
        B.add(bm, 'stone' if (i + k) % 2 else 'stone2')
        if rnd.random() < 0.7:
            a, b = L / 2 - 0.028, (CHH / 4 - 0.016) / 2 - 0.026
            loop = rrect(a, b)
            nrm = (Matrix.Rotation(rot, 4, 'Z').to_3x3() @ Vector((0, -1, 0)))
            B.seam([M @ Vector((x, -0.075 - 0.016, z)) for x, z in loop], nrm, closed=True)
# 顶上一圈粗边
lip = [CH + Vector((cos(a) * 0.215, sin(a) * 0.215, CHH / 2 + 0.03)) for a in [i / 32 * 2 * pi for i in range(32)]]
lip = [CH + Vector((max(-0.2, min(0.2, cos(a) * 0.3)), max(-0.2, min(0.2, sin(a) * 0.3)), CHH / 2 + 0.03)) for a in [i / 40 * 2 * pi for i in range(40)]]
B.add(sweep(lip, 0.05, n=10, closed=True, vscale=6, ply=0.04, plyFreq=30), 'stone')
top_ = new_bm()
bmesh.ops.create_grid(top_, x_segments=1, y_segments=1, size=0.19)
for v in top_.verts: v.co += CH + Vector((0, 0, CHH / 2 + 0.03))
B.add(top_, 'woodDark')

# ---------------- 爬藤：门和窗之间爬到屋檐，再绕过门顶 ----------------
def front_bvh():
    bm = B.bm
    bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    return BVHTree.FromBMesh(bm)
bvh = front_bvh()
def on_wall(x, z):
    loc, nor, idx, dist = bvh.ray_cast(Vector((x, -2.0, z)), Vector((0, 1, 0)))
    return (loc if loc is not None else Vector((x, -WF, z))) + Vector((0, -0.02, 0))
vr = random.Random(5)
NLEAF = 0
def vine(path):
    global NLEAF
    pts = [on_wall(x, z) for x, z in path]
    # 细分成平滑曲线（Catmull-Rom）
    sm = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        for k in range(4):
            t = k / 4
            sm.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    sm.append(pts[-1])
    B.add(sweep(sm, 0.014, n=6, vscale=20), 'stem')
    L = [0.0]
    for i in range(1, len(sm)): L.append(L[-1] + (sm[i] - sm[i - 1]).length)
    NL = int(L[-1] / 0.036)
    for i in range(NL):
        s = 0.02 + (i / NL) * (L[-1] - 0.03)
        j = next(k for k in range(1, len(L)) if L[k] >= s)
        t = (s - L[j - 1]) / max(1e-6, L[j] - L[j - 1])
        p = sm[j - 1].lerp(sm[j], t); tg = (sm[j] - sm[j - 1]).normalized()
        side = 1 if i % 2 else -1
        r1 = vr.random()
        nx = Vector((-tg.z, 0, tg.x)).normalized() * side
        c = p + nx * (0.05 + 0.025 * r1) + Vector((0, -0.012 - 0.01 * r1, 0))
        lf = ellipsoid(1, 7, 5, (0.036 + 0.01 * r1, 0.011, 0.064 + 0.015 * r1))
        rot = atan2(tg.x, tg.z) + side * (0.9 + 0.4 * r1)
        place(lf, Matrix.Translation(c) @ Matrix.Rotation(-rot, 4, 'Y') @ Matrix.Rotation(0.35 * side, 4, 'Z') @ Matrix.Rotation(-0.3, 4, 'X'))
        B.add(lf, 'leaf'); NLEAF += 1
        if i % 3 == 1 or i % 5 == 3:
            fc = p + nx * -0.045 + Vector((0, -0.03, 0.01))
            for k in range(5):
                a = k / 5 * 2 * pi + r1
                pt = ellipsoid(1, 6, 3, (0.015, 0.006, 0.031))
                place(pt, Matrix.Translation(fc + Vector((cos(a + pi / 2) * -0.029, 0, sin(a + pi / 2) * 0.029))) @ Matrix.Rotation(-a, 4, 'Y'))
                B.add(pt, 'petal')
            ct = ellipsoid(1, 6, 4, (0.015, 0.01, 0.015)); place(ct, Matrix.Translation(fc + Vector((0, -0.008, 0))))
            B.add(ct, 'flowerCtr')
def wavy(x0, z0, z1, amp, ph):
    return [(x0 + amp * sin(t * 5.5 + ph) + t * 0.05, z0 + (z1 - z0) * t) for t in [i / 14 for i in range(15)]]
vine(wavy(0.0, 0.05, H - 0.06, 0.045, 0.0))
vine(wavy(0.06, 0.25, H * 0.75, 0.035, 2.0))
vine(wavy(-0.08, 0.1, H * 0.6, 0.04, 4.0))
vine([(0.03, 0.55), (0.08, 0.72), (0.18, 0.84), (0.34, 0.88), (0.5, 0.85), (0.6, 0.76)])
print('LEAVES', NLEAF)

# ---------------- 合成一个网格 ----------------
me = bpy.data.meshes.new('house')
B.bm.normal_update(); B.bm.to_mesh(me); B.bm.free()
for nm in B.names: me.materials.append(MAT[nm])
for p in me.polygons: p.use_smooth = True
house = bpy.data.objects.new('house', me); SC.collection.objects.link(house)
if 'tint' in me.color_attributes:
    me.color_attributes.active_color = me.color_attributes['tint']; me.color_attributes.render_color_index = me.color_attributes.active_color_index
# 布料部分平滑着色，石块之间的硬边靠圆角本身；用自动平滑会把圆角压出棱，这里全平滑
lines = []
for closed, pl in B.seams:
    flat = []
    for p, nrm in pl:
        flat += [round(p.x, 4), round(p.z, 4), round(-p.y, 4), round(nrm.x, 3), round(nrm.z, 3), round(-nrm.y, 3)]
    if len(flat) >= 12: lines.append({'c': int(closed), 'p': flat})
house['seams'] = json.dumps(lines)
house['chimney'] = json.dumps([round(CH.x, 4), round(CH.z + CHH / 2 + 0.05, 4), round(-CH.y, 4)])
tris = sum(len(p.vertices) - 2 for p in me.polygons)
print('TRIS', tris, 'SEAMS', len(lines), round(time.time() - T0, 1), 's')

# ---------------- 第二套 UV + 烘焙 ----------------
lm = me.uv_layers.new(name='lm')
me.uv_layers.active = lm
bpy.context.view_layer.objects.active = house
house.select_set(True)
VINE = {B.names.index(n) for n in ('stem', 'leaf', 'petal', 'flowerCtr') if n in B.names}
bpy.ops.object.mode_set(mode='EDIT')
for part, (u0, v0, su, sv) in ((False, (0.0, 0.0, 1.0, 0.86)), (True, (0.0, 0.87, 1.0, 0.13))):
    ebm = bmesh.from_edit_mesh(me)
    for f in ebm.faces: f.select = ((f.material_index in VINE) == part)
    bmesh.update_edit_mesh(me)
    bpy.ops.uv.smart_project(angle_limit=math.radians(55), island_margin=0.002 if not part else 0.004, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    ebm = bmesh.from_edit_mesh(me); luv = ebm.loops.layers.uv['lm']
    for f in ebm.faces:
        if (f.material_index in VINE) == part:
            for l in f.loops:
                u, v = l[luv].uv; l[luv].uv = (u0 + u * su, v0 + v * sv)
    bmesh.update_edit_mesh(me)
bpy.ops.object.mode_set(mode='OBJECT')
me.uv_layers.active = me.uv_layers[UV]
for i, l in enumerate(me.uv_layers): l.active_render = (l.name == UV)
print('UV done', round(time.time() - T0, 1), 's')

# 烘焙用的地面（不导出）：深绿草地，房子底部有接触阴影，窗光也会从地面反一点上来
fb = bmesh.new(); bmesh.ops.create_grid(fb, x_segments=1, y_segments=1, size=4)
gme = bpy.data.meshes.new('ground'); fb.to_mesh(gme); fb.free()
ground = bpy.data.objects.new('ground', gme); SC.collection.objects.link(ground)
gme.materials.append(mat('groundMat', 0x3e5a26, 0.95))

SC.render.engine = 'CYCLES'
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices: d.use = True
    SC.cycles.device = 'GPU'
except Exception as e:
    print('GPU 不可用，用 CPU', e)
world = bpy.data.worlds.new('w'); SC.world = world
try: world.use_nodes = True
except Exception: pass
bgn = world.node_tree.nodes.get('Background')
world.light_settings.distance = 0.22

RES = 1024 if LO else 2048
def bake_image(name, typ, samples, **kw):
    img = bpy.data.images.new(name, RES, RES, float_buffer=True)
    for m in me.materials:
        nt = m.node_tree
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = img; n.name = 'BAKE'
        nt.nodes.active = n
    SC.cycles.samples = samples
    t = time.time()
    bpy.ops.object.select_all(action='DESELECT')
    house.select_set(True); bpy.context.view_layer.objects.active = house
    bpy.ops.object.bake(type=typ, uv_layer='lm', margin=6, margin_type='EXTEND', use_clear=True, **kw)
    print('BAKED', name, round(time.time() - t, 1), 's')
    for m in me.materials:
        nt = m.node_tree; nt.nodes.remove(nt.nodes['BAKE'])
    return img

import numpy as np
def to_png(img, path, fn):
    px = np.empty(RES * RES * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(RES, RES, 4)
    rgb = fn(px[:, :, :3])
    # 轻轻糊一下，去掉采样颗粒
    k = np.array([1, 4, 6, 4, 1], np.float32); k /= k.sum()
    for ax in (0, 1):
        rgb = sum(np.roll(rgb, s - 2, axis=ax) * k[s] for s in range(5))
    out = bpy.data.images.new(os.path.basename(path), RES, RES, alpha=False)
    out.colorspace_settings.name = 'Non-Color'
    o = np.ones((RES, RES, 4), np.float32); o[:, :, :3] = np.clip(rgb, 0, 1)
    out.pixels.foreach_set(o.ravel())
    out.filepath_raw = path; out.file_format = 'PNG'; out.save()
    return rgb

LIGHT_SCALE = 1.0
if DO_EXPORT:
    # 1) 环境光遮蔽
    bgn.inputs[0].default_value = (1, 1, 1, 1); bgn.inputs[1].default_value = 1.0
    ao = bake_image('ao', 'AO', 64 if LO else 256)
    to_png(ao, os.path.join(OUT, 'house-ao.png'), lambda c: c[:, :, :1].repeat(3, axis=2))
    # 2) 暖光：世界全黑，只有玻璃发光，只烘“照到多少光”（不乘颜色）
    bgn.inputs[0].default_value = (0, 0, 0, 1); bgn.inputs[1].default_value = 0.0
    MAT['glass'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 40.0
    lt = bake_image('light', 'DIFFUSE', 128 if LO else 768, pass_filter={'DIRECT', 'INDIRECT'})
    px = np.empty(RES * RES * 4, np.float32); lt.pixels.foreach_get(px); px = px.reshape(RES, RES, 4)[:, :, :3]
    lum = px.max(axis=2)
    nz = lum[lum > 1e-4]
    p995 = float(np.percentile(nz, 99.5)) if nz.size else 1.0
    LIGHT_SCALE = 0.9 / max(p995, 1e-6)
    print('LIGHT p99.5', p995, 'scale', LIGHT_SCALE)
    # 存成 sRGB 编码（暗部精度高）：网页里贴图按 sRGB 解码回线性
    def enc(c):
        c = np.clip(c * LIGHT_SCALE, 0, 1)
        return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)
    to_png(lt, os.path.join(OUT, 'house-light.png'), enc)
    house['lightScale'] = LIGHT_SCALE
    MAT['glass'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 6.0
    bgn.inputs[0].default_value = (0.035, 0.03, 0.045, 1); bgn.inputs[1].default_value = 1.0

# ---------------- 预览渲染 ----------------
if DO_RENDER:
    SC.cycles.samples = 64 if LO else 160
    SC.render.resolution_x, SC.render.resolution_y = 1200, 900
    SC.view_settings.view_transform = 'AgX'
    bgn.inputs[0].default_value = (0.02, 0.025, 0.05, 1); bgn.inputs[1].default_value = 1.0
    MAT['glass'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 25.0
    ld = bpy.data.lights.new('moon', 'SUN'); ld.energy = 1.6; ld.color = (0.85, 0.88, 1.0); ld.angle = 0.1
    lo = bpy.data.objects.new('moon', ld); SC.collection.objects.link(lo)
    lo.rotation_euler = (Vector((0, 0, 0)) - Vector((5.5, 7.5, 10))).to_track_quat('-Z', 'Y').to_euler()
    cam_d = bpy.data.cameras.new('cam'); cam_d.lens = 50
    cam = bpy.data.objects.new('cam', cam_d); SC.collection.objects.link(cam); SC.camera = cam
    for nm, pos in [('front', (1.6, -5.2, 2.4)), ('side', (-4.6, -3.0, 2.6))]:
        cam.location = pos
        cam.rotation_euler = (Vector((0, 0, 0.95)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
        SC.render.filepath = os.path.join(OUT, f'house-{nm}.png')
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(lo); bpy.data.objects.remove(cam)
    MAT['glass'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 6.0

# ---------------- 导出 glb ----------------
if DO_EXPORT:
    bpy.data.objects.remove(ground)
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA'): bpy.data.objects.remove(o)
    kw = dict(filepath=os.path.join(OUT, 'house.glb'), export_format='GLB', export_extras=True,
              export_yup=True, export_apply=True, export_texcoords=True, export_normals=True,
              export_materials='EXPORT', export_image_format='NONE', export_animations=False)
    try:
        bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_meshopt_compression_enable=True)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)
    print('EXPORTED', os.path.join(OUT, 'house.glb'), round(time.time() - T0, 1), 's')
