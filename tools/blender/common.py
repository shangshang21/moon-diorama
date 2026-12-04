# ---------------------------------------------------------------
# Blender 脚本共用的工具：材质、圆角软块、沿线扫管子、椭球、往一个网格里攒部件、针脚折线
# house.py / trees.py / props.py 都 from common import *
# ---------------------------------------------------------------
import bpy, bmesh, math, json, os, sys, random, time
from math import sin, cos, pi, atan2, sqrt, hypot, exp
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

# ---------------- 材质（Blender 里用于预览和烘焙；网页里按名字换成布料材质） ----------------
MAT = {}
def lin(rgb):
    c = tuple(((rgb >> s) & 255) / 255 for s in (16, 8, 0))
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

def mat(name, rgb, rough=0.9, emit=None, vcol=False):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree
    bs = nt.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*lin(rgb), 1)
    bs.inputs['Roughness'].default_value = rough
    if vcol:
        a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'tint'
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        mix.inputs[6].default_value = (*lin(rgb), 1)
        nt.links.new(a.outputs['Color'], mix.inputs[7])
        nt.links.new(mix.outputs[2], bs.inputs['Base Color'])
    if emit:
        bs.inputs['Emission Color'].default_value = (*lin(rgb), 1); bs.inputs['Emission Strength'].default_value = emit
    MAT[name] = m
    return m


UV = 'UVMap'

# ---------------- 几何工具 ----------------
def new_bm():
    bm = bmesh.new(); bm.loops.layers.uv.new(UV); bm.loops.layers.color.new('tint'); return bm

class Builder:
    """所有部件都往一个 bmesh 里加，按材质名记编号；顺便收集针脚折线"""
    def __init__(self):
        self.bm = new_bm(); self.names = []; self.seams = []
    def add(self, src, matname, tint=(1, 1, 1)):
        if matname not in self.names: self.names.append(matname)
        idx = self.names.index(matname)
        cl = src.loops.layers.color.verify()
        for f in src.faces:
            f.material_index = idx
            for l in f.loops: l[cl] = (*tint, 1.0)
        me = bpy.data.meshes.new('tmp'); src.to_mesh(me); src.free()
        self.bm.from_mesh(me); bpy.data.meshes.remove(me)
    def seam(self, pts, nrm, closed=False):
        self.seams.append((closed, [(Vector(p), Vector(nrm) if not callable(nrm) else nrm(Vector(p))) for p in pts]))

def lattice_axis_front(c, r):
    """厚度方向：只有正面那一侧要圆角，贴墙那一侧直上直下"""
    r = min(r, c * 0.95)
    return [-c, -c + 0.3 * r, -c + r, c]

def lattice_axis(a, r, mid=True, extra=0, fine=False):
    """一条轴上的格点：两头各留一段圆角（r），中间平；mid=True 在正中加一条线（鼓包用）"""
    r = min(r, a * 0.95)
    xs = [-a, -a + 0.3 * r, -a + r] if fine else [-a, -a + r]
    inner = []
    n = 1 + extra
    if mid or extra:
        for k in range(1, n + 1): inner.append(-a + r + (2 * (a - r)) * k / (n + 1))
    xs += inner + ([a - r, a - 0.3 * r, a] if fine else [a - r, a])
    out = []
    for x in xs:
        if not out or abs(x - out[-1]) > 1e-6: out.append(x)
    return out

def pillow(L, Hh, Dd, r=0.022, puff=0.012, back=False, segx=0, segz=0, topfn=None, uvscale=1.0, uvoff=(0, 0), fine=False):
    """圆角软块：长 L（x）、高 Hh（z）、厚 Dd（往 -y 是正面）。中心在原点，正面在 y=-Dd/2。
    正面中间鼓起 puff；back=False 时不要背面（贴墙那面看不见）。topfn(x)->顶边高度（门板顶跟着拱走）"""
    bm = new_bm(); uvl = bm.loops.layers.uv[UV]
    a, b, c = L / 2, Hh / 2, Dd / 2
    re = min(r, a * 0.95, b * 0.95, c * 0.9)
    xs = lattice_axis(a, re, True, segx, fine); zs = lattice_axis(b, re, True, segz, fine); ys = lattice_axis(c, re, False, 0, fine) if back else lattice_axis_front(c, re)
    V = {}
    ia, iy, iz = a - re, c - re, b - re
    def P(x, y, z):
        # 圆角盒：先夹到内框，再沿方向推出 re（没有背面时，背面一侧不收圆角）
        cx, cy, cz = max(-ia, min(ia, x)), max(-iy, min(iy if back else c, y)), max(-iz, min(iz, z))
        d = Vector((x - cx, y - cy, z - cz))
        p = Vector((cx, cy, cz)) + (d.normalized() * re if d.length > 1e-9 else d)
        # 正面鼓包
        if y < 0:
            u, v = x / a, z / b
            k = max(0.0, (1 - u * u) * (1 - v * v))
            p.y -= puff * k * min(1.0, (-y) / c)
        if topfn:
            p.z = -b + (p.z + b) / (2 * b) * (topfn(p.x) + b)
        return p
    def key(x, y, z): return (round(x, 6), round(y, 6), round(z, 6))
    def vert(x, y, z):
        k = key(x, y, z)
        if k not in V: V[k] = bm.verts.new(P(x, y, z))
        return V[k]
    def face(q, uvs):
        try:
            f = bm.faces.new(q)
        except ValueError:
            return
        for l, uv in zip(f.loops, uvs): l[uvl].uv = (uv[0] * uvscale + uvoff[0], uv[1] * uvscale + uvoff[1])
    # 正面（y=-c）与背面
    for sy, yy in ((-1, -c), (1, c)):
        if sy > 0 and not back: continue
        for i in range(len(xs) - 1):
            for j in range(len(zs) - 1):
                q = [vert(xs[i], yy, zs[j]), vert(xs[i + 1], yy, zs[j]), vert(xs[i + 1], yy, zs[j + 1]), vert(xs[i], yy, zs[j + 1])]
                uv = [(xs[i], zs[j]), (xs[i + 1], zs[j]), (xs[i + 1], zs[j + 1]), (xs[i], zs[j + 1])]
                if sy > 0: q.reverse(); uv.reverse()
                face(q, uv)
    # 上下（z=±b）
    for sz, zz in ((-1, -b), (1, b)):
        for i in range(len(xs) - 1):
            for j in range(len(ys) - 1):
                q = [vert(xs[i], ys[j], zz), vert(xs[i + 1], ys[j], zz), vert(xs[i + 1], ys[j + 1], zz), vert(xs[i], ys[j + 1], zz)]
                uv = [(xs[i], ys[j]), (xs[i + 1], ys[j]), (xs[i + 1], ys[j + 1]), (xs[i], ys[j + 1])]
                if sz < 0: q.reverse(); uv.reverse()
                face(q, uv)
    # 左右（x=±a）
    for sx, xx in ((-1, -a), (1, a)):
        for i in range(len(ys) - 1):
            for j in range(len(zs) - 1):
                q = [vert(xx, ys[i], zs[j]), vert(xx, ys[i + 1], zs[j]), vert(xx, ys[i + 1], zs[j + 1]), vert(xx, ys[i], zs[j + 1])]
                uv = [(ys[i], zs[j]), (ys[i + 1], zs[j]), (ys[i + 1], zs[j + 1]), (ys[i], zs[j + 1])]
                if sx < 0: q.reverse(); uv.reverse()
                face(q, uv)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm

def place(bm, M):
    for v in bm.verts: v.co = M @ v.co
    if M.to_3x3().determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.normal_update()
    return bm

def sweep(pts, radius, n=8, closed=False, aspect=1.0, ref=None, vscale=10.0, caps=True, ply=0.0, plyFreq=0.0):
    """沿折线扫一根管子（和小人脚本里的一样）"""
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
        r = radius(L[i] / tot) if callable(radius) else radius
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

def ellipsoid(r, seg=10, ring=7, scale=(1, 1, 1)):
    bm = new_bm()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=r, calc_uvs=True)
    for v in bm.verts: v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
    return bm


# ---------------- 烘焙 / 导出（trees.py、props.py 用；house.py 里有自己的一份） ----------------
def setup_cycles():
    SC = bpy.context.scene
    SC.render.engine = 'CYCLES'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'; prefs.get_devices()
        for d in prefs.devices: d.use = True
        SC.cycles.device = 'GPU'
    except Exception as e:
        print('GPU 不可用，用 CPU', e)
    w = bpy.data.worlds.new('w'); SC.world = w
    try: w.use_nodes = True
    except Exception: pass
    return w.node_tree.nodes.get('Background')

def lightmap_uv(objs, margin=0.003, angle=55):
    """几个物体一起展开第二套 UV（lm），排在同一张图里"""
    for o in objs:
        me = o.data
        if 'lm' not in me.uv_layers: me.uv_layers.new(name='lm')
        me.uv_layers.active = me.uv_layers['lm']
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs:
        me = o.data
        me.uv_layers.active = me.uv_layers[UV]
        for l in me.uv_layers: l.active_render = (l.name == UV)

def bake_to(objs, res, name, typ, samples, **kw):
    SC = bpy.context.scene
    img = bpy.data.images.new(name, res, res, float_buffer=True)
    mats = {m for o in objs for m in o.data.materials}
    for m in mats:
        nt = m.node_tree; n = nt.nodes.new('ShaderNodeTexImage'); n.image = img; n.name = 'BAKE'; nt.nodes.active = n
    SC.cycles.samples = samples
    t = time.time()
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.bake(type=typ, uv_layer='lm', margin=6, margin_type='EXTEND', use_clear=True, **kw)
    print('BAKED', name, round(time.time() - t, 1), 's')
    for m in mats:
        nt = m.node_tree; nt.nodes.remove(nt.nodes['BAKE'])
    return img

def save_png(img, res, path, fn=None):
    import numpy as np
    px = np.empty(res * res * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(res, res, 4)
    rgb = fn(px[:, :, :3]) if fn else px[:, :, :1].repeat(3, axis=2)
    k = np.array([1, 4, 6, 4, 1], np.float32); k /= k.sum()
    for ax in (0, 1):
        rgb = sum(np.roll(rgb, s - 2, axis=ax) * k[s] for s in range(5))
    out = bpy.data.images.new(os.path.basename(path), res, res, alpha=False)
    out.colorspace_settings.name = 'Non-Color'
    o = np.ones((res, res, 4), np.float32); o[:, :, :3] = np.clip(rgb, 0, 1)
    out.pixels.foreach_set(o.ravel())
    out.filepath_raw = path; out.file_format = 'PNG'; out.save()

def seams_json(seams):
    """[(closed, [(p, n)])] → glTF 坐标（x, z, -y）的扁平数组"""
    lines = []
    for closed, pl in seams:
        flat = []
        for p, nrm in pl:
            flat += [round(p.x, 4), round(p.z, 4), round(-p.y, 4), round(nrm.x, 3), round(nrm.z, 3), round(-nrm.y, 3)]
        if len(flat) >= 12: lines.append({'c': int(closed), 'p': flat})
    return json.dumps(lines)

def finish_obj(name, B, smooth=True):
    """Builder → 物体，材质按名字挂上，针脚存进 extras"""
    me = bpy.data.meshes.new(name)
    B.bm.normal_update(); B.bm.to_mesh(me); B.bm.free()
    for nm in B.names: me.materials.append(MAT[nm])
    for p in me.polygons: p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if 'tint' in me.color_attributes:
        me.color_attributes.active_color = me.color_attributes['tint']; me.color_attributes.render_color_index = me.color_attributes.active_color_index
    ob['seams'] = seams_json(B.seams)
    return ob

def export_glb(path):
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA') or o.name.startswith('_'): bpy.data.objects.remove(o)
    kw = dict(filepath=path, export_format='GLB', export_extras=True, export_yup=True, export_apply=True, export_texcoords=True,
              export_normals=True, export_materials='EXPORT', export_image_format='NONE', export_animations=False)
    try:
        bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)
    print('EXPORTED', path)

def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)

def ground_plane(rgb=0x3e5a26, size=6):
    fb = bmesh.new(); bmesh.ops.create_grid(fb, x_segments=1, y_segments=1, size=size)
    gme = bpy.data.meshes.new('_ground'); fb.to_mesh(gme); fb.free()
    g = bpy.data.objects.new('_ground', gme); bpy.context.scene.collection.objects.link(g)
    gme.materials.append(mat('_groundMat', rgb, 0.95))
    return g
