# ---------------------------------------------------------------
# 三棵布偶树：Blender 无界面脚本建模 + 烘焙环境光遮蔽，导出 glb 和一张遮蔽贴图（三棵树共用一张）。
#
# 用法：/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/trees.py -- assets/raw [render] [export] [lo]
#      再跑 sh tools/pack.sh 压缩
#
# 做法：
#   - 树冠是十几个鼓鼓的布团（格子布、粗花呢、苔绿针织……），像积云一样一层层叠：顶上一团、上下两圈、底下几团；
#     每团朝外那面离中心 60° 的地方往里压一道缝，缝上一圈针脚，中间那块就鼓起来，像包了边的软垫；
#     球的两极朝侧面摆，正对镜头那面是赤道，格子布不会在正面挤成一点；
#   - 树干是一股股捻在一起的粗毛线（扫管子 + 绳纹起伏），根部散开四条根，上面分出几根枝杈伸进树冠，
#     树干上两道竖着的白色跑针；
#   - 三棵树的第二套 UV 排进同一张图，烘一张环境光遮蔽：布团互相挡、树干被树冠罩住、根部贴地，
#     网页里当 aoMap 贴上，月光和阴影照旧实时算。
# 坐标：Blender Z 朝上；导出后 Y 朝上。树根在原点。
# ---------------------------------------------------------------
import bpy, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import MAT

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS else '/tmp/trees'
DO_RENDER, DO_EXPORT, LO = 'render' in ARGS, 'export' in ARGS, 'lo' in ARGS
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene

FAB = ['gingham', 'tweed', 'moss', 'plaid', 'lime']   # 和网页里 leafMats 的顺序一样
for n, c in [('gingham', 0x6f8a45), ('tweed', 0x7a9438), ('moss', 0x4d6e2c), ('plaid', 0x5f7f3a), ('lime', 0x8fa648), ('bark', 0x6a4a30)]:
    mat(n, c, 0.95)

def puff(center, R, out, seg=22, ring=14, groove=1.05, depth=0.085, squash=0.9):
    """一个布团：极轴朝侧面，离朝外方向 groove 弧度处压一道缝。返回 (bm, 缝线点列)"""
    out = Vector(out).normalized()
    side = out.cross(Vector((0, 0, 1)))
    if side.length < 0.2: side = Vector((1, 0, 0))
    side.normalize()
    bm = new_bm()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=1.0, calc_uvs=True)
    # 极轴转到 side 方向
    Rm = Vector((0, 0, 1)).rotation_difference(side).to_matrix()
    for v in bm.verts:
        d = (Rm @ v.co).normalized()
        th = math.acos(max(-1.0, min(1.0, d.dot(out))))
        r = 1.0 + 0.05 * max(0.0, cos(th)) - depth * exp(-((th - groove) / 0.11) ** 2)
        # 背面（朝树冠里面）压扁一点
        p = d * r
        k = p.dot(out)
        if k < 0: p -= out * k * (1 - squash)
        v.co = Vector(center) + p * R
    bm.normal_update()
    # 缝线：在压下去那道缝的正中
    t1 = side; t2 = out.cross(t1).normalized()
    ring_pts = []
    for i in range(28):
        a = i / 28 * 2 * pi
        d = (out * cos(groove) + (t1 * cos(a) + t2 * sin(a)) * sin(groove)).normalized()
        rr = (1.0 - depth + 0.03) * R
        ring_pts.append((Vector(center) + d * rr, d))
    return bm, ring_pts

def tree(name, seed, pick, n_upper=5, n_lower=6, n_bottom=3):
    rnd = random.Random(seed)
    B = Builder()
    C = Vector((0, 0, 2.05))
    lay = [(Vector((0, 0, 0.46)), 0.36)]
    ph = rnd.random() * 2 * pi
    for k in range(n_upper):
        a = ph + k / n_upper * 2 * pi
        lay.append((Vector((cos(a) * 0.46, sin(a) * 0.46, 0.2 + rnd.uniform(-0.04, 0.05))), 0.32 + rnd.uniform(-0.03, 0.04)))
    for k in range(n_lower):
        a = ph + (k + 0.5) / n_lower * 2 * pi
        lay.append((Vector((cos(a) * 0.62, sin(a) * 0.62 * 0.92, -0.12 + rnd.uniform(-0.05, 0.05))), 0.3 + rnd.uniform(-0.03, 0.04)))
    for k in range(n_bottom):
        a = ph + 0.7 + k / n_bottom * 2 * pi
        lay.append((Vector((cos(a) * 0.4, sin(a) * 0.4, -0.3)), 0.27 + rnd.uniform(-0.02, 0.03)))
    # 树冠里面塞一个大团，把缝隙挡住（看不太见，用深苔绿）
    core, _ = puff(C + Vector((0, 0, 0.02)), 0.62, (0, 0, 1), seg=16, ring=10, depth=0.0)
    for v in core.verts: v.co = C + (v.co - C) * Vector((1.05, 1.0, 0.82)) if False else v.co
    B.add(core, 'moss')
    for i, (off, R) in enumerate(lay):
        cen = C + off
        out = off.copy(); out.z *= 0.8
        out = (out.normalized() if out.length > 1e-6 else Vector((0, 0, 1)))
        out = (out + Vector((0, 0, 0.35))).normalized()
        bm, ring_pts = puff(cen, R, out)
        fab = FAB[pick[rnd.randrange(len(pick))]] if i else FAB[pick[0]]
        B.add(bm, fab)
        if out.z > -0.5: B.seams.append((True, ring_pts))
    # 树干：粗毛线捻成的，往上细、根部散开
    path = [Vector((0, 0, -0.06)), Vector((0.03, 0.0, 0.45)), Vector((-0.03, 0.02, 0.9)), Vector((0.01, 0.0, 1.35)), Vector((0.0, 0.0, 1.8))]
    sm = []
    for i in range(len(path) - 1):
        p0, p1, p2, p3 = path[max(i - 1, 0)], path[i], path[i + 1], path[min(i + 2, len(path) - 1)]
        for k in range(6):
            t = k / 6
            sm.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    sm.append(path[-1])
    rad = lambda t: 0.17 * (1 - t * 0.5) + 0.13 * max(0.0, 0.12 - t) / 0.12
    B.add(sweep(sm, rad, n=14, vscale=3, ply=0.09, plyFreq=26), 'bark')
    # 根
    for k in range(4):
        a = k / 4 * 2 * pi + rnd.uniform(-0.3, 0.3) + 0.4
        d = Vector((cos(a), sin(a), 0))
        pts = [Vector((0, 0, 0.3)) + d * 0.05, Vector((0, 0, 0.12)) + d * 0.16, d * 0.32 + Vector((0, 0, 0.02)), d * 0.42 + Vector((0, 0, -0.03))]
        B.add(sweep(pts, lambda t: 0.08 * (1 - t * 0.65), n=8, vscale=3, ply=0.08, plyFreq=26), 'bark')
    # 枝杈：伸进树冠
    nb = 3
    for k in range(nb):
        a = k / nb * 2 * pi + rnd.uniform(-0.3, 0.3) + 0.5
        d = Vector((cos(a), sin(a), 0))
        z0 = 0.95 + 0.12 * k
        pts = [Vector((0, 0, z0)), Vector((0, 0, z0 + 0.2)) + d * 0.12, Vector((0, 0, z0 + 0.48)) + d * 0.3, Vector((0, 0, z0 + 0.78)) + d * 0.42]
        B.add(sweep(pts, lambda t: 0.09 * (1 - t * 0.45), n=10, vscale=3, ply=0.08, plyFreq=26), 'bark')
    # 树干上两道竖着的跑针
    for a in (-0.5, 1.2):
        d = Vector((cos(a - pi / 2), sin(a - pi / 2), 0))
        line = []
        for i in range(2, len(sm) - 4):
            t = i / (len(sm) - 1)
            line.append((sm[i] + d * (rad(t) * 1.1 + 0.006), d))
        B.seams.append((False, line))
    ob = finish_obj(name, B)
    print(name, 'TRIS', tri_count(ob), 'PUFFS', len(lay))
    return ob

objs = [tree('treeA', 1, [0, 1, 2, 4], 6, 7, 3), tree('treeB', 2, [2, 3, 1], 5, 6, 3), tree('treeC', 3, [0, 4, 2, 1], 5, 7, 3)]
for i, o in enumerate(objs): o.location.x = (i - 1) * 2.6   # 烘焙时排开，互不遮挡

bgn = setup_cycles()
lightmap_uv(objs, margin=0.003)
g = ground_plane()
RES = 512 if LO else 1024
if DO_EXPORT:
    SC.world.light_settings.distance = 0.4
    ao = bake_to(objs, RES, 'trees-ao', 'AO', 48 if LO else 256)
    save_png(ao, RES, os.path.join(OUT, 'trees-ao.png'))

if DO_RENDER:
    SC.cycles.samples = 48 if LO else 128
    SC.render.resolution_x, SC.render.resolution_y = 1500, 700
    SC.view_settings.view_transform = 'AgX'
    bgn.inputs[0].default_value = (0.03, 0.035, 0.06, 1); bgn.inputs[1].default_value = 1.0
    ld = bpy.data.lights.new('moon', 'SUN'); ld.energy = 2.2; ld.color = (0.9, 0.9, 1.0); ld.angle = 0.15
    lo = bpy.data.objects.new('moon', ld); SC.collection.objects.link(lo)
    lo.rotation_euler = (Vector((0, 0, 0)) - Vector((5.5, -7.5, 10))).to_track_quat('-Z', 'Y').to_euler()
    cam_d = bpy.data.cameras.new('cam'); cam_d.lens = 40
    cam = bpy.data.objects.new('cam', cam_d); SC.collection.objects.link(cam); SC.camera = cam
    cam.location = (0, -8.5, 2.6)
    cam.rotation_euler = (Vector((0, 0, 1.4)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    SC.render.filepath = os.path.join(OUT, 'trees.png')
    bpy.ops.render.render(write_still=True)

if DO_EXPORT:
    for o in objs: o.location.x = 0
    bpy.data.objects.remove(g)
    export_glb(os.path.join(OUT, 'trees.glb'))
print('DONE', round(time.time() - T0, 1), 's')
