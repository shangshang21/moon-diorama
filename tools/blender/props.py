# ---------------------------------------------------------------
# 摆件：菜园和栅栏、木栈桥、路灯杆和挂灯、毛毡石头。Blender 无界面脚本建模 + 烘焙，导出 glb 和两张光照图。
#
# 用法：/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/props.py -- assets/raw [render] [export] [lo]
#      再跑 sh tools/pack.sh 压缩
#
# 节点（网页里按名字取，各自摆到原来的位置）：
#   garden       菜园：软土床、三道垄、胡萝卜、卷心菜、番茄架，三面栅栏（前面留口），柱子上缝 X
#   dock         栈桥：原点在岸边那头的桥面中线，x 沿桥伸向湖里；布包木板，每块缝一圈针脚，柱子上缝 X
#   lampPost     弯钩灯柱：原点在地面；lampLantern 挂灯（原点在挂钩处，网页里绕它轻轻晃）
#   stoneA/B/C   三种毛毡石头：圆鼓、底下平一点，腰上一圈针脚；做成 0.2 倍大小（省贴图），网页里再放大 5 倍按原来的位置撒
# 烘焙：
#   props-ao     环境光遮蔽（栅栏和菜挤在一起的缝、桥板之间、石头贴地）
#   props-light  挂灯玻璃发的暖光照在灯柱弯钩和灯框上（网页里再叠一盏会闪的小点光）
# 坐标：Blender Z 朝上，网页坐标 (x, y, z) = Blender (x, z, -y)。
# ---------------------------------------------------------------
import bpy, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import MAT

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS else '/tmp/props'
DO_RENDER, DO_EXPORT, LO = 'render' in ARGS, 'export' in ARGS, 'lo' in ARGS
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
rnd = random.Random(21)

for n, c in [('soil', 0x4a3020), ('soilRow', 0x5a3a24), ('carrot', 0xe07a2a), ('leaf', 0x5f9a38), ('cabbage', 0xb8d08a), ('cabbageLeaf', 0x86a85a),
             ('tomato', 0xd2382a), ('stem', 0x4e7a2c), ('wood', 0x8a5a34), ('woodDark', 0x6a4228), ('rock', 0x8c8880), ('iron', 0x3a2a20)]:
    mat(n, c, 0.95)
mat('glass', 0xffb35a, 0.4, emit=6.0)

def xseam(B, c, out, size=0.06):
    """柱子上的 X：两针交叉（c=3 在网页里每条只缝一针）"""
    out = Vector(out).normalized()
    t1 = out.cross(Vector((0, 0, 1)))
    if t1.length < 0.1: t1 = Vector((1, 0, 0))
    t1.normalize(); t2 = t1.cross(out).normalized()
    for d in ((t1 + t2).normalized(), (t1 - t2).normalized()):
        B.seams.append((3, [(c - d * size / 2 + out * 0.004, out), (c + d * size / 2 + out * 0.004, out)]))

def flat_pillow(L, W, T, **kw):
    """平躺的软垫：长 L（x）、宽 W（y）、厚 T（z），鼓的那面朝上"""
    bm = pillow(L, W, T, back=True, **kw)
    return place(bm, Matrix.Rotation(-pi / 2, 4, 'X'))

def ring_seam(B, M, a, b, lift, ch=0.02):
    pts = [(a - ch, -b), (a, -b + ch), (a, b - ch), (a - ch, b), (-a + ch, b), (-a, b - ch), (-a, -b + ch), (-a + ch, -b)]
    nrm = (M.to_3x3() @ Vector((0, 0, 1))).normalized()
    B.seams.append((1, [(M @ Vector((x, y, lift)), nrm) for x, y in pts]))

# ---------------- 菜园 ----------------
def garden():
    B = Builder()
    GW, GD = 2.0, 1.3
    bed = flat_pillow(GW, GD, 0.16, r=0.07, puff=0.03, uvscale=1.4)
    B.add(place(bed, Matrix.Translation((0, 0, 0.06))), 'soil')
    ring_seam(B, Matrix.Translation((0, 0, 0.06)), GW / 2 - 0.06, GD / 2 - 0.06, 0.08 + 0.012)
    # 三道垄（网页 z=-0.4 胡萝卜在后，0 卷心菜，+0.4 番茄在前 → Blender y = 0.4, 0, -0.4）
    for y in (0.4, 0.0, -0.4):
        pts = [Vector((-GW / 2 + 0.16 + i / 20 * (GW - 0.32), y + 0.01 * sin(i * 1.7), 0.15)) for i in range(21)]
        B.add(sweep(pts, 0.095, n=10, aspect=0.6, ref=Vector((0, 0, 1)), vscale=5, ply=0.06, plyFreq=30), 'soilRow')
    # 胡萝卜：橙色毛线锥，几道横纹；顶上一撮叶子
    for i in range(6):
        x, y = -GW / 2 + 0.25 + i * 0.3, 0.4
        tilt = Vector((0.03 * sin(i * 2.1), 0.02 * cos(i), 0))
        pts = [Vector((x, y, 0.1)) + tilt * 0, Vector((x, y, 0.19)) + tilt * 0.5, Vector((x, y, 0.29)) + tilt]
        B.add(sweep(pts, lambda t: 0.02 + 0.048 * t ** 0.7, n=10, vscale=8, ply=0.1, plyFreq=90), 'carrot')
        top = Vector((x, y, 0.3)) + tilt
        for k in range(4):
            a = k / 4 * 2 * pi + i
            d = Vector((cos(a) * 0.45, sin(a) * 0.45, 1)).normalized()
            B.add(sweep([top, top + d * 0.09 + Vector((0, 0, 0.02)), top + d * 0.17 + Vector((cos(a) * 0.02, sin(a) * 0.02, 0.02))], lambda t: 0.016 * (1 - t * 0.7), n=5, aspect=0.45, vscale=10), 'leaf')
    # 卷心菜：一团菜心 + 五片往外翻的叶子
    for i in range(5):
        x, y = -GW / 2 + 0.28 + i * 0.36, 0.0
        c = Vector((x, y, 0.25))
        core = ellipsoid(1, 14, 10, (0.1, 0.1, 0.085)); place(core, Matrix.Translation(c))
        B.add(core, 'cabbage')
        for k in range(6):
            a = k / 6 * 2 * pi + i * 0.7
            lf = ellipsoid(1, 10, 7, (0.1, 0.03, 0.095))
            place(lf, Matrix.Translation(c + Vector((cos(a) * 0.085, sin(a) * 0.085, -0.03))) @ Matrix.Rotation(a + pi / 2, 4, 'Z') @ Matrix.Rotation(-0.55, 4, 'X'))
            B.add(lf, 'cabbageLeaf' if k % 2 else 'cabbage')
    # 番茄：一根绿杆 + 四五个红果 + 叶子
    for i in range(4):
        x, y = -GW / 2 + 0.3 + i * 0.46, -0.4
        B.add(sweep([Vector((x, y, 0.12)), Vector((x + 0.01, y, 0.35)), Vector((x - 0.01, y, 0.58))], 0.014, n=6, vscale=10), 'stem')
        for k in range(5):
            a = k * 1.7 + i
            c = Vector((x + cos(a) * 0.075, y + sin(a) * 0.075, 0.28 + k * 0.065))
            t = ellipsoid(1, 12, 8, (0.056, 0.056, 0.05)); place(t, Matrix.Translation(c)); B.add(t, 'tomato')
            lf = ellipsoid(1, 8, 5, (0.06, 0.018, 0.035))
            place(lf, Matrix.Translation(Vector((x - cos(a) * 0.06, y - sin(a) * 0.06, 0.32 + k * 0.065))) @ Matrix.Rotation(-a, 4, 'Z') @ Matrix.Rotation(0.4, 4, 'Y'))
            B.add(lf, 'leaf')
    # 栅栏：后、左、右三面，前面中间留口；毛线包的圆柱，两道捻绳栏杆，柱子朝外那面缝 X
    X0, X1, Y0, Y1 = -GW / 2 - 0.08, GW / 2 + 0.08, -GD / 2 - 0.06, GD / 2 + 0.08   # 前面是 Y0（网页 +z）
    runs = [((X0, Y0), (X0, Y1), 3), ((X0, Y1), (X1, Y1), 5), ((X1, Y1), (X1, Y0), 3), ((X0, Y0), (-0.35, Y0), 2), ((0.35, Y0), (X1, Y0), 2)]
    posts = {}
    for (ax, ay), (bx, by), n in runs:
        for k in range(n + 1):
            x, y = ax + (bx - ax) * k / n, ay + (by - ay) * k / n
            posts[(round(x, 3), round(y, 3))] = (x, y)
        for zr in (0.2, 0.38):
            L = hypot(bx - ax, by - ay); m = max(8, int(L / 0.06))
            pts = [Vector((ax + (bx - ax) * j / m, ay + (by - ay) * j / m, zr + 0.006 * sin(j * 1.3))) for j in range(m + 1)]
            B.add(sweep(pts, 0.026, n=7, vscale=8, ply=0.18, plyFreq=110, caps=True), 'woodDark')
    for (x, y) in posts.values():
        h = 0.5 + rnd.uniform(-0.02, 0.03)
        B.add(sweep([Vector((x, y, 0.0)), Vector((x, y, h * 0.5)), Vector((x, y, h))], 0.055, n=12, vscale=6, ply=0.07, plyFreq=60), 'wood')
        out = Vector((x, y, 0)); out.z = 0
        out = out.normalized() if out.length > 1e-6 else Vector((0, -1, 0))
        # 朝外那面：贴近哪面就朝哪面
        if abs(abs(y) - abs(Y0)) < 0.02 and y < 0: out = Vector((0, -1, 0))
        elif abs(y - Y1) < 0.02: out = Vector((0, 1, 0))
        elif abs(x - X0) < 0.02: out = Vector((-1, 0, 0))
        elif abs(x - X1) < 0.02: out = Vector((1, 0, 0))
        xseam(B, Vector((x, y, h - 0.12)) + out * 0.058, out, 0.07)
    return finish_obj('garden', B)

# ---------------- 栈桥 ----------------
def dock():
    B = Builder()
    L = hypot(3.05 - 0.95, -1.05 + 0.55)
    n = int(L / 0.23)
    for i in range(n):
        x = 0.12 + i * 0.23
        pl = flat_pillow(0.2, 0.66, 0.07, r=0.03, puff=0.012, uvscale=2.0, uvoff=(rnd.random(), rnd.random()))
        M = Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(rnd.uniform(-0.03, 0.03), 4, 'X') @ Matrix.Rotation(rnd.uniform(-0.04, 0.04), 4, 'Z')
        B.add(place(pl, M), 'wood' if i % 3 else 'woodDark')
        ring_seam(B, M, 0.1 - 0.025, 0.33 - 0.03, 0.035 + 0.01, 0.015)
    for k in (0.25, L * 0.55, L - 0.12):
        for sd in (-1, 1):
            y = sd * 0.36
            B.add(sweep([Vector((k, y, -0.45)), Vector((k, y, -0.1)), Vector((k, y, 0.14))], 0.06, n=12, vscale=6, ply=0.07, plyFreq=60), 'wood')
            # 柱头上绕两圈粗线
            ringp = [Vector((k + cos(a) * 0.064, y + sin(a) * 0.064, 0.06)) for a in [j / 16 * 2 * pi for j in range(16)]]
            B.add(sweep(ringp, 0.012, n=6, closed=True, vscale=20), 'woodDark')
            xseam(B, Vector((k, y + sd * 0.062, 0.0)), Vector((0, sd, 0)), 0.07)
    return finish_obj('dock', B)

# ---------------- 路灯 ----------------
HOOK = Vector((0.33, 0, 1.0))
def lamp():
    B = Builder()
    pts = [Vector((0, 0, 0)), Vector((0, 0, 0.7)), Vector((0.02, 0, 1.05)), Vector((0.14, 0, 1.2)), Vector((0.3, 0, 1.13)), Vector((0.33, 0, 1.02))]
    sm = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        for k in range(8):
            t = k / 8
            sm.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    sm.append(pts[-1])
    B.add(sweep(sm, lambda t: 0.055 * (1 - t * 0.3), n=12, vscale=6, ply=0.07, plyFreq=60), 'wood')
    # 底座一圈粗线
    B.add(sweep([Vector((cos(a) * 0.07, sin(a) * 0.07, 0.05)) for a in [j / 16 * 2 * pi for j in range(16)]], 0.022, n=6, closed=True, vscale=12), 'woodDark')
    line = [(p + Vector((0, -0.058, 0)), Vector((0, -1, 0))) for p in sm[3:28]]
    B.seams.append((0, line))
    post = finish_obj('lampPost', B)
    # 挂灯：六角玻璃 + 铁框 + 圆顶 + 吊环（原点在挂钩）
    L = Builder()
    GR, GH, gz = 0.075, 0.17, -0.2
    g = new_bm(); uvl = g.loops.layers.uv[UV]
    bmesh.ops.create_cone(g, cap_ends=True, segments=6, radius1=GR, radius2=GR, depth=GH)
    for v in g.verts: v.co.z += gz
    for f in g.faces:
        for l in f.loops:
            p = l.vert.co; l[uvl].uv = (atan2(p.y, p.x) / (2 * pi) + 0.5, (p.z - gz) / GH + 0.5)
    L.add(g, 'glass')
    for k in range(6):
        a = k / 6 * 2 * pi
        c = Vector((cos(a) * GR * 1.02, sin(a) * GR * 1.02, gz))
        L.add(sweep([c + Vector((0, 0, -GH / 2 - 0.01)), c + Vector((0, 0, GH / 2 + 0.01))], 0.009, n=6, vscale=10), 'iron')
    for zz in (gz - GH / 2, gz + GH / 2):
        L.add(sweep([Vector((cos(a) * (GR + 0.012), sin(a) * (GR + 0.012), zz)) for a in [j / 6 * 2 * pi for j in range(6)]], 0.012, n=6, closed=True, vscale=10), 'iron')
    dome = ellipsoid(1, 12, 8, (GR + 0.02, GR + 0.02, 0.06))
    for v in dome.verts:
        if v.co.z < 0: v.co.z *= 0.15
    place(dome, Matrix.Translation((0, 0, gz + GH / 2 + 0.005))); L.add(dome, 'iron')
    base = ellipsoid(1, 12, 6, (GR + 0.018, GR + 0.018, 0.022)); place(base, Matrix.Translation((0, 0, gz - GH / 2 - 0.01))); L.add(base, 'iron')
    L.add(sweep([Vector((0.035 * cos(a), 0, gz + GH / 2 + 0.07 + 0.035 * sin(a))) for a in [j / 16 * 2 * pi for j in range(16)]], 0.008, n=6, closed=True, vscale=20), 'iron')
    for v in L.bm.verts: v.co += HOOK
    lan = finish_obj('lampLantern', L)
    # 原点挪到挂钩
    for v in lan.data.vertices: v.co -= HOOK
    lan.location = HOOK
    return post, lan

# ---------------- 石头 ----------------
SS = 0.2
def stone(name, seed):
    r = random.Random(seed)
    B = Builder()
    bm = new_bm()
    bmesh.ops.create_uvsphere(bm, u_segments=22, v_segments=14, radius=1.0, calc_uvs=True)
    ph = [r.uniform(0, 6.3) for _ in range(6)]
    for v in bm.verts:
        d = v.co.normalized()
        k = 1 + 0.06 * sin(3 * atan2(d.y, d.x) + ph[0]) * cos(d.z * 2 + ph[1]) + 0.04 * sin(5 * atan2(d.y, d.x) + ph[2])
        p = d * k
        if p.z < -0.35: p.z = -0.35 + (p.z + 0.35) * 0.3   # 底下平一点
        v.co = Vector((p.x * 1.3, p.y * 1.0, p.z * 0.72 + 0.25)) * SS
    bm.normal_update()
    B.add(bm, 'rock')
    ring = []
    for i in range(36):
        a = i / 36 * 2 * pi
        d = Vector((cos(a), sin(a), 0.62)).normalized()
        k = 1 + 0.06 * sin(3 * a + ph[0]) * cos(d.z * 2 + ph[1]) + 0.04 * sin(5 * a + ph[2])
        p = Vector((d.x * k * 1.3, d.y * k, d.z * k * 0.72 + 0.25))
        n = Vector((p.x / 1.69, p.y, (p.z - 0.25) / 0.52)).normalized()
        ring.append(((p + n * 0.06) * SS, n))
    B.seams.append((1, ring))
    return finish_obj(name, B)

objs = [garden(), dock(), *lamp(), stone('stoneA', 1), stone('stoneB', 2), stone('stoneC', 3)]
for o in objs: print(o.name, 'TRIS', tri_count(o))
# 烘焙时各自排开（灯笼要挂在灯柱上，两者一起挪）
offs = {'garden': (0, 0), 'dock': (0, 3), 'lampPost': (3, 0), 'lampLantern': (3, 0), 'stoneA': (-3, 0), 'stoneB': (-3, 3), 'stoneC': (-3, -3)}
for o in objs:
    dx, dy = offs[o.name]; o.location = o.location + Vector((dx, dy, 0))
dock_ob = bpy.data.objects['dock']; dock_ob.location.z = 0.6   # 桥面高出“湖面”一截（地面当湖面）
bgn = setup_cycles()
bake_objs = [o for o in objs]
lightmap_uv(bake_objs, margin=0.003)
g = ground_plane(0x3e5a26, 8)
RES = 512 if LO else 1024
LIGHT_SCALE = 1.0
if DO_EXPORT:
    import numpy as np
    SC.world.light_settings.distance = 0.3
    ao = bake_to(bake_objs, RES, 'props-ao', 'AO', 48 if LO else 256)
    save_png(ao, RES, os.path.join(OUT, 'props-ao.png'))
    bgn.inputs[0].default_value = (0, 0, 0, 1); bgn.inputs[1].default_value = 0.0
    MAT['glass'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 40.0
    lt = bake_to(bake_objs, RES, 'props-light', 'DIFFUSE', 64 if LO else 512, pass_filter={'DIRECT', 'INDIRECT'})
    px = np.empty(RES * RES * 4, np.float32); lt.pixels.foreach_get(px); px = px.reshape(RES, RES, 4)[:, :, :3]
    nz = px.max(axis=2); nz = nz[nz > 1e-4]
    LIGHT_SCALE = 0.9 / max(float(np.percentile(nz, 99.5)) if nz.size else 1.0, 1e-6)
    def enc(c):
        c = np.clip(c * LIGHT_SCALE, 0, 1)
        return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)
    save_png(lt, RES, os.path.join(OUT, 'props-light.png'), enc)
    MAT['glass'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 6.0

if DO_RENDER:
    bgn.inputs[0].default_value = (0.03, 0.035, 0.06, 1); bgn.inputs[1].default_value = 1.0
    SC.cycles.samples = 48 if LO else 128
    SC.render.resolution_x, SC.render.resolution_y = 1500, 800
    SC.view_settings.view_transform = 'AgX'
    MAT['glass'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 20.0
    ld = bpy.data.lights.new('moon', 'SUN'); ld.energy = 2.2; ld.color = (0.9, 0.9, 1.0); ld.angle = 0.15
    lo = bpy.data.objects.new('moon', ld); SC.collection.objects.link(lo)
    lo.rotation_euler = (Vector((0, 0, 0)) - Vector((5.5, -7.5, 10))).to_track_quat('-Z', 'Y').to_euler()
    cam_d = bpy.data.cameras.new('cam'); cam_d.lens = 32
    cam = bpy.data.objects.new('cam', cam_d); SC.collection.objects.link(cam); SC.camera = cam
    cam.location = (0.5, -7.5, 4.2)
    cam.rotation_euler = (Vector((0.5, 0.3, 0.3)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    SC.render.filepath = os.path.join(OUT, 'props.png')
    bpy.ops.render.render(write_still=True)

if DO_EXPORT:
    for o in objs:
        dx, dy = offs[o.name]; o.location = o.location - Vector((dx, dy, 0))
    dock_ob.location.z = 0
    bpy.data.objects.remove(g)
    for o in list(bpy.data.objects):
        if o.name == 'lampLantern': o['lightScale'] = LIGHT_SCALE
    export_glb(os.path.join(OUT, 'props.glb'))
print('DONE', round(time.time() - T0, 1), 's')
