# ---------------------------------------------------------------
# 两个布偶小人 + 一只布偶小狗：Blender 无界面脚本建模、渲三视图、导出 glb。
#
# 用法（不需要插件）：
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/figures.py -- assets/raw [render] [export]   （再跑 sh tools/pack.sh 压缩）
#
# 做法：
#   - 大件（身体、头、靴子、小狗身体）都是“低模笼子 + 细分曲面”，细分后在缝线处往里压一道凹槽，
#     看着像两片布缝起来再塞了棉花；
#   - 头发、辫子、围巾、袖子、裤腿用沿路径扫出来的管子，毛线带三股捻的起伏；
#   - 每个部件一个节点，轴心放在关节处（脖子、肩膀、胯、狗耳朵根、尾巴根），网页里直接拿来做走路动画；
#   - 缝线位置用射线打到表面算出来，存进节点的 extras（seams），网页里照着缝 3D 针脚。
# 坐标：Blender Z 朝上、角色面朝 -Y；导出 glTF 时会变成 Y 朝上、面朝 +Z。
# ---------------------------------------------------------------
import bpy, bmesh, math, json, os, sys, random
from math import sin, cos, pi, atan2, exp, sqrt, hypot
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS else '/tmp/figures'
DO_RENDER = 'render' in ARGS
DO_EXPORT = 'export' in ARGS
os.makedirs(OUT, exist_ok=True)
rnd = random.Random(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene

# ---------------- 材质（Blender 里只用于预览；网页里按名字换成布料材质） ----------------
MAT = {}
def mat(name, rgb, rough=0.9, sheen=0.6, emit=None):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    bs = m.node_tree.nodes.get('Principled BSDF')
    c = tuple(((rgb >> s) & 255) / 255 for s in (16, 8, 0))
    lin = tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
    bs.inputs['Base Color'].default_value = (*lin, 1)
    bs.inputs['Roughness'].default_value = rough
    for k in ('Sheen Weight', 'Sheen'):
        if k in bs.inputs: bs.inputs[k].default_value = sheen; break
    if emit:
        bs.inputs['Emission Color'].default_value = (*lin, 1); bs.inputs['Emission Strength'].default_value = emit
    # 预览时加一点布面颗粒（凹凸）
    nt = m.node_tree
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 900; nz.inputs['Detail'].default_value = 2
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.25; bp.inputs['Distance'].default_value = 0.002
    nt.links.new(nz.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], bs.inputs['Normal'])
    MAT[name] = m
    return m

for n, c, r in [
    ('sweater', 0xeee2c4, 0.95), ('sleeve', 0xeee2c4, 0.95), ('ribCream', 0xe6d8b6, 0.95),
    ('coat', 0xc8806e, 0.95), ('coatSleeve', 0xc8806e, 0.95), ('ribPink', 0xbe7466, 0.95),
    ('scarf', 0xc42a22, 0.9), ('pants', 0x5e3c26, 0.95), ('boot', 0x6a4428, 0.85),
    ('skin', 0xf2cba8, 0.8), ('hair', 0x553624, 0.95), ('hairLight', 0x8a5a36, 0.95), ('hairDark', 0x2e1c10, 0.95), ('girlHair', 0x7a4a2c, 0.95), ('beanie', 0xefe4cc, 0.95),
    ('eye', 0x1a1210, 0.3), ('cheek', 0xe87a7a, 0.9), ('button', 0xf4ead4, 0.6),
    ('dog', 0xf0e6d4, 0.95), ('dogBrown', 0x9a5a30, 0.95), ('nose', 0x1a1210, 0.4),
]:
    mat(n, c, r)

UV = 'UVMap'

# ---------------- 几何工具 ----------------
def new_bm():
    bm = bmesh.new(); bm.loops.layers.uv.new(UV); return bm

def set_mat(bm, name, names):
    if name not in names: names.append(name)
    idx = names.index(name)
    for f in bm.faces: f.material_index = idx

def append(dst, src):
    """把 src 的几何（含材质编号和 UV）接到 dst 后面"""
    me = bpy.data.meshes.new('tmp'); src.to_mesh(me); src.free()
    dst.from_mesh(me); bpy.data.meshes.remove(me)

def subdivide(bm, levels=2):
    me = bpy.data.meshes.new('tmp'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('tmp', me); SC.collection.objects.link(ob)
    md = ob.modifiers.new('ss', 'SUBSURF'); md.levels = levels; md.render_levels = levels
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    nm = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    out = bmesh.new(); out.from_mesh(nm)
    if not out.loops.layers.uv: out.loops.layers.uv.new(UV)
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.meshes.remove(nm)
    return out

def lathe_cage(profile, n=12, flat=1.0):
    """轮廓 [(半径, 高度)] 从下往上，绕 Z 轴一圈；两端用 n 边形封口（细分后是圆的）"""
    bm = bmesh.new()
    rings = [[bm.verts.new((r * cos(2 * pi * k / n), r * sin(2 * pi * k / n) * flat, z)) for k in range(n)] for r, z in profile]
    for i in range(len(rings) - 1):
        for k in range(n):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm

def cyl_uv(bm, zscale=1.0, axis='z'):
    """圆柱展开：u 绕一圈（正面在 0.5、接缝在背后），v 沿轴向"""
    uvl = bm.loops.layers.uv.verify()
    for f in bm.faces:
        us = []
        for l in f.loops:
            x, y, z = l.vert.co
            us.append(atan2(x, -y) / (2 * pi) + 0.5 if axis == 'z' else atan2(x, z) / (2 * pi) + 0.5)
        if max(us) - min(us) > 0.5: us = [u + 1 if u < 0.5 else u for u in us]
        for l, u in zip(f.loops, us):
            l[uvl].uv = (u, (l.vert.co.z if axis == 'z' else -l.vert.co.y) * zscale)

def sphere(r, seg=32, ring=20, scale=(1, 1, 1), at=(0, 0, 0)):
    bm = new_bm()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=r, calc_uvs=True)
    for v in bm.verts:
        v.co = Vector((v.co.x * scale[0] + at[0], v.co.y * scale[1] + at[1], v.co.z * scale[2] + at[2]))
    return bm

def sweep(pts, radius, n=8, closed=False, aspect=1.0, ply=0.0, plyFreq=0.0, ref=None, vscale=10.0, caps=True):
    """沿折线扫一根管子。radius 可以是数或 f(t)；ply>0 时加三股捻的螺旋起伏（毛线）"""
    bm = new_bm(); uvl = bm.loops.layers.uv[UV]
    pts = [Vector(p) for p in pts]; N = len(pts)
    T = []
    for i in range(N):
        a = pts[(i - 1) % N] if closed else pts[max(i - 1, 0)]
        b = pts[(i + 1) % N] if closed else pts[min(i + 1, N - 1)]
        T.append((b - a).normalized())
    r0 = ref or (Vector((0, 0, 1)) if abs(T[0].z) < 0.9 else Vector((1, 0, 0)))
    Nn = (r0 - T[0] * r0.dot(T[0])).normalized()
    L = [0.0]
    for i in range(1, N): L.append(L[-1] + (pts[i] - pts[i - 1]).length)
    tot = L[-1] or 1.0
    rings = []
    for i in range(N):
        if i > 0:
            Nn = T[i - 1].rotation_difference(T[i]) @ Nn
            Nn = (Nn - T[i] * Nn.dot(T[i])).normalized()
        B = T[i].cross(Nn)
        t = L[i] / tot
        r = radius(t) if callable(radius) else radius
        ring = []
        for k in range(n):
            a = 2 * pi * k / n
            rr = r * (1 + ply * cos(3 * a - plyFreq * L[i]))
            ring.append(bm.verts.new(pts[i] + (Nn * cos(a) + B * sin(a) * aspect) * rr))
        rings.append((ring, r, Nn.copy(), B.copy()))
    def quad(i, j):
        ra, rb = rings[i][0], rings[j][0]
        for k in range(n):
            f = bm.faces.new((ra[k], ra[(k + 1) % n], rb[(k + 1) % n], rb[k]))
            for l, (u, v) in zip(f.loops, [(k / n, L[i] * vscale), ((k + 1) / n, L[i] * vscale), ((k + 1) / n, (L[j] if j else tot) * vscale), (k / n, (L[j] if j else tot) * vscale)]):
                l[uvl].uv = (u, v)
    for i in range(N - 1): quad(i, i + 1)
    if closed: quad(N - 1, 0)
    elif caps:
        # 两头收成圆头：再加一圈缩小的环和一个顶点
        for end, sgn in ((0, -1), (N - 1, 1)):
            ring, r, Nn_, B_ = rings[end]
            tdir = T[end] * sgn
            mid = [bm.verts.new(pts[end] + tdir * r * 0.45 + (Nn_ * cos(2 * pi * k / n) + B_ * sin(2 * pi * k / n) * aspect) * r * 0.72) for k in range(n)]
            tip = bm.verts.new(pts[end] + tdir * r * 0.7)
            for k in range(n):
                q = (ring[k], ring[(k + 1) % n], mid[(k + 1) % n], mid[k])
                bm.faces.new(q if sgn > 0 else tuple(reversed(q)))
                tr = (mid[k], mid[(k + 1) % n], tip)
                bm.faces.new(tr if sgn > 0 else tuple(reversed(tr)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm

def transform(bm, M):
    for v in bm.verts: v.co = M @ v.co
    return bm

def dent(bm, fn):
    """fn(co) -> 往里收的比例（0 不动）；沿 XY 平面朝轴心收"""
    for v in bm.verts:
        k = fn(v.co)
        if k:
            v.co.x *= 1 - k; v.co.y *= 1 - k
    bm.normal_update()

def bvh_of(bm):
    bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    return BVHTree.FromBMesh(bm)

def ray_line(bvh, rays, lift=0.0):
    out = []
    for o, d in rays:
        loc, nor, idx, dist = bvh.ray_cast(Vector(o), Vector(d).normalized())
        if loc is not None: out.append((loc + nor * lift, nor))
    return out

def finish(name, bm, names, parent=None, loc=(0, 0, 0), seams=None, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.normal_update(); bm.to_mesh(me); bm.free()
    for nm in names: me.materials.append(MAT[nm])
    for p in me.polygons: p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me); SC.collection.objects.link(ob)
    ob.parent = parent; ob.location = loc
    if seams:
        # 换到 glTF 坐标（x, z, -y），相对这个节点的原点
        lines = []
        for closed, pl in seams:
            flat = []
            for p, nrm in pl:
                q = Vector(p) - Vector(loc) if False else Vector(p)
                flat += [round(q.x, 4), round(q.z, 4), round(-q.y, 4), round(nrm.x, 3), round(nrm.z, 3), round(-nrm.y, 3)]
            if len(flat) >= 12: lines.append({'c': int(closed), 'p': flat})  # c=2：下摆刺绣（网页里绣成叶子藤）
        ob['seams'] = json.dumps(lines)
    return ob

def empty(name, parent=None, loc=(0, 0, 0)):
    ob = bpy.data.objects.new(name, None); SC.collection.objects.link(ob)
    ob.parent = parent; ob.location = loc; ob.empty_display_size = 0.03
    return ob

def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons) if ob.type == 'MESH' else 0

def sph(el, ph):
    """方向：ph=0 是正前方（-Y），el 是仰角"""
    return Vector((sin(ph) * cos(el), -cos(ph) * cos(el), sin(el)))

# ---------------- 小人 ----------------
def person(kind):
    girl = kind == 'girl'
    root = empty(kind)
    tris = 0
    # ---- 身体（低模笼子 + 细分 + 侧缝和下摆凹槽）----
    if girl:
        prof = [(0.11, 0.155), (0.178, 0.17), (0.178, 0.215), (0.158, 0.29), (0.134, 0.37), (0.108, 0.43), (0.07, 0.465), (0.045, 0.48)]
    else:
        prof = [(0.1, 0.165), (0.164, 0.19), (0.174, 0.255), (0.16, 0.335), (0.13, 0.405), (0.088, 0.452), (0.052, 0.474), (0.04, 0.482)]
    bm = subdivide(lathe_cage(prof, n=12, flat=0.84), 2)
    zh = 0.205 if girl else 0.228
    dent(bm, lambda co: 0.075 * exp(-((co.y / max(1e-6, hypot(co.x, co.y))) / 0.14) ** 2) * (1 if 0.19 < co.z < 0.46 else 0)
         + 0.035 * exp(-((co.z - zh) / 0.007) ** 2))
    cyl_uv(bm, zscale=1.0)
    names = []
    set_mat(bm, 'coat' if girl else 'sweater', names)
    bvh = bvh_of(bm)
    seams = []
    zs = [0.21 + i * 0.01 for i in range(24)] if girl else [0.24 + i * 0.01 for i in range(19)]
    for sx in (-1, 1):
        seams.append((False, ray_line(bvh, [((0, 0, z), (sx, 0, 0)) for z in zs], 0.002)))
    ring = lambda z: ray_line(bvh, [((0, 0, z), (cos(a), sin(a), 0)) for a in [2 * pi * k / 64 for k in range(64)]], 0.002)
    seams.append((True, ring(zh + (0.012 if girl else 0.0))))
    if girl: seams.append((2, ring(zh + 0.036)))  # 第七轮：下摆上方一圈白色叶子藤刺绣
    body = bm
    # 罗纹边：贴着身体表面一圈（打射线量出每个角度的半径）
    def band(z0, z1, off, matname, nring=5, nseg=56):
        b = new_bm(); uvl = b.loops.layers.uv[UV]
        rows = []
        for i in range(nring):
            t = i / (nring - 1); z = z0 + (z1 - z0) * t
            bulge = off * (0.55 + 0.45 * sin(pi * t))
            row = []
            for k in range(nseg):
                a = 2 * pi * k / nseg
                hit = bvh.ray_cast(Vector((0, 0, z)), Vector((cos(a), sin(a), 0)))
                p = hit[0] if hit[0] is not None else Vector((cos(a) * 0.1, sin(a) * 0.1, z))
                d = Vector((p.x, p.y, 0)).normalized()
                row.append(b.verts.new(p + d * bulge))
            rows.append(row)
        for i in range(nring - 1):
            for k in range(nseg):
                f = b.faces.new((rows[i][k], rows[i][(k + 1) % nseg], rows[i + 1][(k + 1) % nseg], rows[i + 1][k]))
                for l, (u, v) in zip(f.loops, [(k / nseg, i), ((k + 1) / nseg, i), ((k + 1) / nseg, i + 1), (k / nseg, i + 1)]):
                    l[uvl].uv = (u * 3, v / (nring - 1))
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        set_mat(b, matname, names)
        return b
    if girl:
        collar = band(0.44, 0.478, 0.012, 'ribPink')
        # 前襟一排针脚 + 两颗纽扣
        pl = ray_line(bvh, [((0, 0, z), (0, -1, 0)) for z in [0.215 + i * 0.01 for i in range(22)]], 0.002)
        seams.append((False, pl))
        for z in (0.27, 0.36):
            hit = bvh.ray_cast(Vector((0.03, 0, z)), Vector((0, -1, 0)))
            bt = sphere(0.014, 12, 8, (1, 1, 1), (0, 0, 0))
            for v in bt.verts:
                v.co = hit[0] + Vector((v.co.x, v.co.y * 0.45, v.co.z)) + hit[1] * 0.003
            set_mat(bt, 'button', names); append(body, bt)
        append(body, collar)
    else:
        hem = band(0.17, 0.228, 0.01, 'ribCream')
        append(body, hem)
        # 红围巾：脖子一圈（粗、软、有罗纹的起伏）
        loop = [Vector((0.082 * cos(a), 0.072 * sin(a), 0.462 + 0.012 * sin(a))) for a in [2 * pi * k / 40 for k in range(40)]]
        sc = sweep(loop, 0.042, n=12, closed=True, aspect=0.85, ply=0.06, plyFreq=90, ref=Vector((0, 0, 1)))
        set_mat(sc, 'scarf', names); append(body, sc)
    ob_body = finish(kind + '_body', body, names, root, seams=seams)
    # ---- 围巾垂下来的一截（单独节点，网页里会甩）----
    if not girl:
        n2 = []
        top = Vector((0.07, 0.05, 0.455))
        path = [Vector((0, 0, 0)), Vector((0.02, 0.035, -0.04)), Vector((0.036, 0.06, -0.1)), Vector((0.044, 0.07, -0.17)), Vector((0.048, 0.074, -0.23))]
        tail = sweep(path, lambda t: 0.034 + 0.004 * t, n=12, aspect=0.3, ply=0.05, plyFreq=120, ref=Vector((1, 0, 0)))
        set_mat(tail, 'scarf', n2)
        end = path[-1]
        for f in range(5):
            fx = -0.022 + f * 0.011
            fr = sweep([end + Vector((fx, 0.002, 0.005)), end + Vector((fx * 1.15, 0.006, -0.03))], 0.005, n=5)
            set_mat(fr, 'scarf', n2); append(tail, fr)
        finish(kind + '_scarfTail', tail, n2, ob_body, loc=top)
    # ---- 腿和靴子（轴心在胯）----
    for sx, nm in ((1, 'L'), (-1, 'R')):
        # 角色的左边是 +X（面朝 -Y）
        n3 = []
        leg = sweep([Vector((0, 0, 0.02)), Vector((0, 0, -0.06)), Vector((0, -0.004, -0.13))], lambda t: 0.056 - 0.006 * t, n=14, ply=0.0)
        set_mat(leg, 'pants', n3)
        boot = subdivide(lathe_cage([(0.03, -0.205), (0.052, -0.2), (0.06, -0.18), (0.056, -0.15), (0.046, -0.13)], n=8, flat=1.0), 2)
        for v in boot.verts:  # 鞋头往前伸
            k = max(0.0, (-0.14 - v.co.z) / 0.065)
            v.co.y = v.co.y * (1 + 0.45 * k) - 0.02 * k
        cyl_uv(boot); set_mat(boot, 'boot', n3)
        bb = bvh_of(boot)
        bs = ray_line(bb, [((0, -0.015, -0.188), (cos(a), sin(a), 0)) for a in [2 * pi * k / 48 for k in range(48)]], 0.002)
        append(leg, boot)
        lo = finish(f'{kind}_leg{nm}', leg, n3, root, loc=(sx * 0.064, 0, 0.205), seams=[(True, bs)])
    # ---- 手臂（轴心在肩膀，手的位置放一个空节点）----
    sh = (0.092 if girl else 0.1, 0, 0.392)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        n4 = []
        path = [Vector((0, 0, 0.0)), Vector((sx * 0.04, 0, -0.035)), Vector((sx * 0.058, -0.006, -0.09)), Vector((sx * 0.064, -0.014, -0.15))]
        arm = sweep(path, lambda t: 0.05 - 0.007 * t, n=14)
        set_mat(arm, 'coatSleeve' if girl else 'sleeve', n4)
        cp = path[-1]
        cuff = sweep([cp + Vector((sx * 0.002, -0.002, 0.008)), cp + Vector((sx * 0.004, -0.004, -0.016))], 0.05, n=18, ply=0.0, caps=True)
        set_mat(cuff, 'ribPink' if girl else 'ribCream', n4)
        hand = sphere(0.042, 16, 10, (1, 0.92, 1.08), tuple(cp + Vector((sx * 0.006, -0.006, -0.05))))
        set_mat(hand, 'skin', n4)
        append(arm, cuff); append(arm, hand)
        ao = finish(f'{kind}_arm{nm}', arm, n4, root, loc=(sx * sh[0], 0, sh[2]))
        empty(f'{kind}_hand{nm}', ao, tuple(cp + Vector((sx * 0.006, -0.006, -0.06))))
    # ---- 头（轴心在脖子）----
    R = 0.165; HS = (1.04, 0.97, 0.94); HC = Vector((0, 0, 0.15))
    n5 = []
    head = sphere(R, 36, 22, HS, tuple(HC)); set_mat(head, 'skin', n5)
    hb = bvh_of(head.copy())
    def on_head(el, ph, lift=0.0):
        d = sph(el, ph)
        loc, nor, _, _ = hb.ray_cast(HC, d)
        return loc + nor * lift, nor
    # 点点眼和腮红（保留）
    for sx in (-1, 1):
        p, nrm = on_head(-0.1 if not girl else -0.13, sx * 0.34)
        e = sphere(0.019, 14, 10, (1, 1, 1), (0, 0, 0))
        for v in e.verts: v.co = p + v.co * 1.0 - nrm * 0.006
        set_mat(e, 'eye', n5); append(head, e)
        p, nrm = on_head(-0.33 if not girl else -0.36, sx * 0.6)
        ck = sphere(0.032, 14, 8, (1, 1, 1), (0, 0, 0))
        M = Matrix.Translation(p - nrm * 0.004) @ nrm.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((1.15, 0.8, 0.22, 1))
        transform(ck, M); set_mat(ck, 'cheek', n5); append(head, ck)
    # 发际线：前面在眉毛上，两侧到耳朵，后面到脖子
    def hairline(ph):
        f = (1 + cos(ph)) / 2
        # 第七轮：后脑的头发一直盖到后颈（原来停在 -0.5，后面露出一圈光头皮）
        return -0.98 + 1.26 * f ** 1.6
    def hair_cap(matname, el_top=pi / 2, scale=1.012):
        cap = sphere(R * scale, 36, 22, HS, tuple(HC))
        kill = []
        for v in cap.verts:
            d = (v.co - HC); d = Vector((d.x / HS[0], d.y / HS[1], d.z / HS[2])).normalized()
            el = math.asin(max(-1, min(1, d.z))); ph = atan2(d.x, -d.y)
            if el < hairline(ph) - 0.04 or el > el_top: kill.append(v)
        bmesh.ops.delete(cap, geom=kill, context='VERTS')
        set_mat(cap, matname, n5)
        return cap
    def strand(el0, ph0, el1, ph1, r=0.016, lift=0.012, nseg=10, curl=0.0):
        pts = []
        for i in range(nseg + 1):
            t = i / nseg
            el = el0 + (el1 - el0) * t; ph = ph0 + (ph1 - ph0) * t
            d = sph(el, ph)
            p = Vector((d.x * R * HS[0], d.y * R * HS[1], d.z * R * HS[2])) + HC
            nrm = Vector((d.x / HS[0], d.y / HS[1], d.z / HS[2])).normalized()
            pts.append(p + nrm * (lift + 0.012 * sin(pi * t) + curl * t * t))
        return sweep(pts, lambda t: r * (1 - 0.35 * t * t), n=5, ply=0.14, plyFreq=260)
    if not girl:
        # 第八轮：底下那层头皮换成深棕，一绺绺之间的缝看着就是“深”的；毛线分深浅两色，后脑再压一层粗绺，
        # 发梢在后颈往外翘一点，背影的轮廓是一绺一绺的，不再是一颗光溜溜的暗球
        cap = hair_cap('hairDark'); append(head, cap)
        # 一绺绺毛线：从头顶偏后的旋儿往四周梳到发际线
        cnt = 54
        for i in range(cnt):
            ph = 2 * pi * i / cnt + rnd.uniform(-0.03, 0.03)
            el1 = hairline(ph) + rnd.uniform(-0.03, 0.02)
            front = (1 + cos(ph)) / 2
            s = strand(1.36, ph + 0.25, el1, ph, r=0.019 + 0.004 * rnd.random(), lift=0.01, curl=0.014 * front, nseg=9)
            set_mat(s, 'hairLight' if i % 3 == 1 else 'hair', n5); append(head, s)
        # 后脑一层粗绺：从头顶往后颈梳，发梢往外翘
        for i in range(16):
            ph = pi * 0.55 + (pi * 0.9) * i / 15 + rnd.uniform(-0.04, 0.04)
            el1 = hairline(ph) + rnd.uniform(-0.02, 0.04)
            s = strand(1.05 + rnd.uniform(-0.08, 0.08), ph + rnd.uniform(-0.12, 0.12), el1, ph + rnd.uniform(-0.06, 0.06), r=0.026 + 0.005 * rnd.random(), lift=0.026, curl=0.03, nseg=8)
            set_mat(s, 'hairLight' if i % 2 else 'hair', n5); append(head, s)
        # 头顶一圈短的，像旋儿
        for i in range(10):
            ph = 2 * pi * i / 10
            s = strand(1.56, ph, 1.22, ph + 0.6, r=0.016, lift=0.006, nseg=5)
            set_mat(s, 'hair', n5); append(head, s)
    else:
        # 后脑和两侧露出来的头发（从帽檐底下开始）
        elb = lambda ph: -0.1 + 0.24 * ((1 + cos(ph)) / 2) ** 1.2
        cap = hair_cap('girlHair', el_top=0.1); append(head, cap)
        for i in range(34):
            ph = pi * 0.42 + (2 * pi - 2 * pi * 0.42) * i / 33
            s = strand(elb(ph) - 0.04, ph, hairline(ph) + 0.02, ph + rnd.uniform(-0.05, 0.05), r=0.015, lift=0.002, nseg=5)
            set_mat(s, 'girlHair', n5); append(head, s)
        # 米白毛线帽：帽身 + 翻边（罗纹）
        hat = sphere(R * 1.055, 36, 22, HS, tuple(HC))
        kill = []
        uvl = hat.loops.layers.uv[UV]
        for v in hat.verts:
            d = (v.co - HC); d = Vector((d.x / HS[0], d.y / HS[1], d.z / HS[2])).normalized()
            if math.asin(max(-1, min(1, d.z))) < elb(atan2(d.x, -d.y)) - 0.02: kill.append(v)
        bmesh.ops.delete(hat, geom=kill, context='VERTS')
        for v in hat.verts:  # 帽顶稍微尖一点、松一点
            d = v.co - HC
            v.co += Vector((0, 0.006, 0.012)) * max(0.0, d.z / R) ** 3
        for f in hat.faces:
            us = [atan2(l.vert.co.x, -l.vert.co.y) / (2 * pi) + 0.5 for l in f.loops]
            if max(us) - min(us) > 0.5: us = [u + 1 if u < 0.5 else u for u in us]
            for l, u in zip(f.loops, us): l[uvl].uv = (u * 3, (l.vert.co.z - HC.z) * 6)
        set_mat(hat, 'beanie', n5); append(head, hat)
        brim = []
        for k in range(64):
            ph = 2 * pi * k / 64; d = sph(elb(ph), ph)
            brim.append(Vector((d.x * R * HS[0], d.y * R * HS[1], d.z * R * HS[2])) * 1.03 + HC + Vector((0, 0, -0.006)))
        bt = sweep(brim, 0.027, n=12, closed=True, aspect=0.5, ref=Vector((0, 0, 1)))
        set_mat(bt, 'beanie', n5); append(head, bt)
        # 第七轮：一条粗麻花辫从后颈垂到后背中间（概念图背影就是这一条），三股真的编起来
        ctrl = [Vector((0, 0.128, 0.07)), Vector((0, 0.15, 0.0)), Vector((0, 0.158, -0.06)), Vector((0, 0.17, -0.13)), Vector((0, 0.18, -0.19))]
        def along(t):
            x = t * (len(ctrl) - 1); i = min(int(x), len(ctrl) - 2); f = x - i
            return ctrl[i].lerp(ctrl[i + 1], f)
        for j in range(3):
            pts = []
            for i in range(41):
                t = i / 40
                ph = t * 5 * pi + j * 2 * pi / 3
                w = 0.028 * (1 - 0.35 * t)
                pts.append(along(t) + Vector((w * sin(ph), w * 0.55 * sin(2 * ph), 0)))
            br = sweep(pts, lambda t: 0.021 * (1 - 0.35 * t), n=7, ply=0.1, plyFreq=320)
            set_mat(br, 'girlHair', n5); append(head, br)
        a1 = ctrl[-1]
        tie = sweep([a1 + Vector((0, 0, 0.007)), a1 + Vector((0, 0, -0.009))], 0.02, n=10)
        set_mat(tie, 'ribPink', n5); append(head, tie)
        for j in range(7):
            q = a1 + Vector((0.004 * (j - 3), 0.003 * (j % 2), -0.012))
            tf = sweep([q, q + Vector((0.005 * (j - 3), 0.008 * (j % 2), -0.04))], 0.0075, n=5)
            set_mat(tf, 'girlHair', n5); append(head, tf)
    ho = finish(kind + '_head', head, n5, root, loc=(0, 0, 0.47))
    return root

# ---------------- 小狗 ----------------
def projected_patch(bvh, center, rad, axis, outward, matname, names, lift=0.004, rings=6, seg=40, seed=0):
    """一块不规则轮廓的贴布：在平面上画好，沿 axis 方向打到表面上，再往外抬一点"""
    b = new_bm(); uvl = b.loops.layers.uv[UV]
    axis = Vector(axis).normalized()
    t1 = axis.orthogonal().normalized(); t2 = axis.cross(t1)
    rr = random.Random(seed)
    ph = [rr.uniform(0, 6.28) for _ in range(3)]
    def edge(a):
        return rad * (1 + 0.14 * sin(3 * a + ph[0]) + 0.08 * sin(5 * a + ph[1]) + 0.05 * sin(7 * a + ph[2]))
    grid = []
    for i in range(rings + 1):
        row = []
        for k in range(seg if i else 1):
            a = 2 * pi * k / seg
            r = edge(a) * i / rings
            q = Vector(center) + (t1 * cos(a) + t2 * sin(a)) * r
            o = q + Vector(outward) * 0.3
            loc, nor, _, _ = bvh.ray_cast(o, -Vector(outward))
            if loc is None: loc, nor = q, Vector(outward)
            row.append(b.verts.new(loc + nor * lift))
        grid.append(row)
    for k in range(seg):
        f = b.faces.new((grid[0][0], grid[1][k], grid[1][(k + 1) % seg]))
    for i in range(1, rings):
        for k in range(seg):
            b.faces.new((grid[i][k], grid[i + 1][k], grid[i + 1][(k + 1) % seg], grid[i][(k + 1) % seg]))
    for f in b.faces:
        for l in f.loops: l[uvl].uv = (l.vert.co.x * 8, l.vert.co.y * 8)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    for f in b.faces:
        if f.normal.dot(Vector(outward)) < 0: f.normal_flip()
    set_mat(b, matname, names)
    # 贴布外圈一圈针脚
    edge_pts = []
    for k in range(seg):
        a = 2 * pi * k / seg
        q = Vector(center) + (t1 * cos(a) + t2 * sin(a)) * edge(a) * 0.9
        loc, nor, _, _ = bvh.ray_cast(q + Vector(outward) * 0.3, -Vector(outward))
        if loc is not None: edge_pts.append((loc + nor * (lift + 0.002), nor))
    return b, edge_pts

def dog():
    root = empty('dog')
    names = []
    ZC = 0.155
    prof = [(0.05, -0.17), (0.084, -0.13), (0.094, -0.04), (0.092, 0.05), (0.078, 0.125), (0.055, 0.16)]
    cage = lathe_cage(prof, n=10, flat=1.0)
    # 轮廓轴是 Z，转成身体前后（头在 -Y）
    for v in cage.verts: v.co = Vector((v.co.x, -v.co.z, v.co.y + ZC))
    bm = subdivide(cage, 2)
    for v in bm.verts:
        dz = v.co.z - ZC; r = hypot(v.co.x, dz)
        if r < 1e-6: continue
        k = 0.07 * exp(-((dz / r) / 0.15) ** 2)
        v.co.x *= 1 - k; v.co.z = ZC + dz * (1 - k)
    bm.normal_update()
    cyl_uv(bm, 1.0, axis='y')
    set_mat(bm, 'dog', names)
    bvh = bvh_of(bm)
    seams = []
    for sx in (-1, 1):
        seams.append((False, ray_line(bvh, [((0, y, ZC), (sx, 0, 0)) for y in [-0.12 + i * 0.012 for i in range(21)]], 0.002)))
    # 背上一大块棕色贴布（偏后、往左边垂下来一点），边上一圈针脚
    patch, pe = projected_patch(bvh, (0.018, 0.04, ZC), 0.085, (0, 0, 1), (0.25, 0, 1), 'dogBrown', names, seed=3)
    seams.append((True, pe))
    append(bm, patch)
    chest = sphere(0.052, 16, 10, (1, 0.7, 1.1), (0, -0.12, 0.16)); set_mat(chest, 'dog', names); append(bm, chest)
    finish('dog_body', bm, names, root, seams=seams)
    # 头（大一点，布偶的头身比）
    n2 = []
    HR = 0.092
    head = sphere(HR, 28, 18, (1.05, 1.0, 0.96), (0, 0, 0)); set_mat(head, 'dog', n2)
    hbv = bvh_of(head.copy())
    mz = sphere(0.05, 18, 12, (1.05, 1.1, 0.78), (0, -0.074, -0.034)); set_mat(mz, 'dog', n2)
    mzb = bvh_of(mz.copy())
    hs = []
    hs.append((True, ray_line(mzb, [((0, -0.066, -0.034), (cos(a), 0.35, sin(a) * 0.8)) for a in [2 * pi * k / 36 for k in range(36)]], 0.002)))
    hs.append((False, ray_line(hbv, [((0, 0, 0), (0, -cos(a), sin(a))) for a in [0.15 + i * 0.1 for i in range(13)]], 0.002)))
    # 一只眼睛一圈棕（贴布）
    ep, epe = projected_patch(hbv, (0.04, -0.06, 0.022), 0.036, (0, 1, 0), (0.2, -1, 0.1), 'dogBrown', n2, lift=0.003, rings=4, seg=28, seed=5)
    append(head, ep); append(head, mz)
    nose = sphere(0.02, 14, 10, (1.25, 0.9, 0.85), (0, -0.128, -0.014)); set_mat(nose, 'nose', n2); append(head, nose)
    for sx in (-1, 1):
        loc, nor, _, _ = hbv.ray_cast(Vector((0, 0, 0)), Vector((sx * 0.38, -1, 0.24)).normalized())
        e = sphere(0.013, 12, 8, (1, 1, 1), tuple(loc + nor * 0.004)); set_mat(e, 'eye', n2); append(head, e)
    ho = finish('dog_head', head, n2, root, loc=(0, -0.155, 0.275), seams=hs)
    # 垂耳（轴心在耳朵根，挂在头两侧外面）
    for sx, nm in ((1, 'L'), (-1, 'R')):
        n3 = []
        ear = sphere(0.046, 16, 12, (0.4, 0.95, 1.55), (0, 0, -0.058)); set_mat(ear, 'dogBrown', n3)
        eo = finish('dog_ear' + nm, ear, n3, ho, loc=(sx * 0.088, 0.01, 0.05))
        eo.rotation_euler = (0, -sx * 0.42, 0)
    # 四条腿：短粗（轴心在腿根）
    for sx in (1, -1):
        for sy in (1, -1):
            n4 = []
            leg = sweep([Vector((0, 0, 0.02)), Vector((0, 0, -0.05))], 0.036, n=12, caps=True)
            cyl_uv(leg); set_mat(leg, 'dog', n4)
            paw = sphere(0.039, 14, 10, (1, 1.25, 0.62), (0, -0.008, -0.068)); set_mat(paw, 'dog', n4); append(leg, paw)
            finish(f'dog_leg{"L" if sx > 0 else "R"}{"B" if sy > 0 else "F"}', leg, n4, root, loc=(sx * 0.052, sy * 0.08, 0.09))
    # 尾巴（轴心在尾巴根，往上翘，尾尖棕色）
    n5 = []
    tp = [Vector((0, 0, 0)), Vector((0, 0.035, 0.05)), Vector((0, 0.04, 0.11)), Vector((0, 0.015, 0.15))]
    tail = sweep(tp, lambda t: 0.023 - 0.004 * t, n=10); set_mat(tail, 'dog', n5)
    tip = sphere(0.028, 12, 10, (1, 1, 1.3), (0, 0.015, 0.15)); set_mat(tip, 'dogBrown', n5); append(tail, tip)
    finish('dog_tail', tail, n5, root, loc=(0, 0.15, 0.19))
    return root

boy = person('boy'); girl = person('girl'); pup = dog()
bpy.context.evaluated_depsgraph_get().update()

stats = {}
for r in (boy, girl, pup):
    stats[r.name] = sum(tri_count(o) for o in r.children_recursive)
print('TRIS', json.dumps(stats))

# ---------------- 渲三视图 ----------------
if DO_RENDER:
    SC.render.engine = 'BLENDER_EEVEE'
    try: SC.eevee.taa_render_samples = 48
    except Exception: pass
    SC.render.resolution_x, SC.render.resolution_y = 1500, 900
    SC.render.film_transparent = False
    SC.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in SC.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'
    w = bpy.data.worlds.new('w'); SC.world = w
    try: w.use_nodes = True
    except Exception: pass
    bg = w.node_tree.nodes.get('Background')
    bg.inputs[0].default_value = (0.035, 0.03, 0.045, 1); bg.inputs[1].default_value = 1.0
    # 地面
    me = bpy.data.meshes.new('floor'); fb = bmesh.new(); bmesh.ops.create_grid(fb, x_segments=1, y_segments=1, size=3); fb.to_mesh(me); fb.free()
    fl = bpy.data.objects.new('floor', me); SC.collection.objects.link(fl)
    fm = mat('floorMat', 0x3a3026, 0.9, 0.0); me.materials.append(fm)
    def light(name, kind, loc, energy, color, size=1.0):
        ld = bpy.data.lights.new(name, kind); ld.energy = energy; ld.color = color
        if kind == 'AREA': ld.size = size
        lo = bpy.data.objects.new(name, ld); SC.collection.objects.link(lo); lo.location = loc
        d = Vector((0, 0, 0.35)) - Vector(loc); lo.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        return lo
    cam_d = bpy.data.cameras.new('cam'); cam_d.lens = 70
    cam = bpy.data.objects.new('cam', cam_d); SC.collection.objects.link(cam); SC.camera = cam
    views = {'front': (0, -1), 'side': (1, 0), 'back': (0, 1)}
    lights = []
    for view, (dx, dy) in views.items():
        # 正面、背面横着排；侧面沿镜头的横向排开，免得互相挡住
        if view == 'side': boy.location = (0, 0.42, 0); girl.location = (0, 0, 0); pup.location = (0, -0.44, 0)
        else: boy.location = (-0.42, 0, 0); girl.location = (0.0, 0, 0); pup.location = (0.44, 0, 0)
        for l in lights: bpy.data.objects.remove(l)
        cpos = Vector((dx * 3.6, dy * 3.6, 0.75))
        side = Vector((-dy, dx, 0))
        lights = [light('key', 'AREA', tuple(cpos * 0.7 + side * 1.6 + Vector((0, 0, 1.4))), 160, (1.0, 0.86, 0.7), 1.5),
                  light('fill', 'AREA', tuple(cpos * 0.8 - side * 1.8 + Vector((0, 0, 0.6))), 50, (0.75, 0.8, 1.0), 2.0),
                  light('rim', 'AREA', tuple(-cpos * 0.7 + Vector((0, 0, 1.2))), 90, (1.0, 0.9, 0.8), 1.0)]
        cam.location = cpos
        cam.rotation_euler = (Vector((0, 0, 0.38)) - cpos).to_track_quat('-Z', 'Y').to_euler()
        SC.render.filepath = os.path.join(OUT, f'view-{view}.png')
        bpy.ops.render.render(write_still=True)
    boy.location = girl.location = pup.location = (0, 0, 0)
    for o in ('floor',): bpy.data.objects.remove(bpy.data.objects[o])

# ---------------- 导出 glb ----------------
if DO_EXPORT:
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA'): bpy.data.objects.remove(o)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'figures.glb'), export_format='GLB', export_extras=True,
                              export_yup=True, export_apply=True, export_texcoords=True, export_normals=True,
                              export_materials='EXPORT', export_image_format='NONE', export_animations=False)
    print('EXPORTED', os.path.join(OUT, 'figures.glb'))
