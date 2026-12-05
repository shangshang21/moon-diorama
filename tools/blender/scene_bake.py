# ---------------------------------------------------------------
# 第十轮：整场烘焙。把网页里搭好的静止网格（tools/dump.mjs 倒出来的，世界坐标）读进 Cycles，
# 给地面、布垫、桌面烘一张俯视平铺的光照图（scene-lm）：月光 + 天光、侧面的台灯、灯笼和窗户的暖光，
# 直接光和反弹光都算，房子、树、石头、栈桥的影子也在里面。
# 三组光分开烘，再按“地上该有多亮”配比（见 TARGET），最后合成一张。
# 用法：/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/scene_bake.py -- assets/raw [lo]
# ---------------------------------------------------------------
import bpy, bmesh, json, os, sys, time, math
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'assets/raw')
LO = 'lo' in argv
RES = 512 if LO else 1024
SAMPLES = 32 if LO else 200
T0 = time.time()

# 俯视平铺的范围（网页坐标 x、z）：u = (x - X0) / W，v = (z - Z0) / W；网页里 uv1 = (u, 1 - v)
X0, Z0, W = -12.0, -10.5, 24.0

# 布块形状（和 src/textures.js 的 ISLAND 一样）
IS = dict(a=6.2, b=4.9, n=3.0, nf=2.05, cz=-0.3)
MAT_OUT = 0.55
def island_r(x, z, grow=0.0):
    a, b = IS['a'] + grow, IS['b'] + grow
    n = np.where(z > IS['cz'], IS['nf'], IS['n'])
    return (np.abs(x / a) ** n + np.abs((z - IS['cz']) / b) ** n) ** (1 / n)

bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
SC.render.engine = 'CYCLES'
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = True
    SC.cycles.device = 'GPU'
except Exception as e:
    print('GPU 不可用', e)
SC.cycles.max_bounces = 4; SC.cycles.diffuse_bounces = 3
world = bpy.data.worlds.new('w'); SC.world = world
world.use_nodes = True
BG = world.node_tree.nodes['Background']

def srgb2lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def hex_lin(h):
    return tuple(srgb2lin(((h >> s) & 255) / 255) for s in (16, 8, 0))

def diffuse_mat(name, rgb, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = (*rgb, 1); bs.inputs['Roughness'].default_value = 1.0
    if emit is not None:
        bs.inputs['Emission Color'].default_value = (*emit, 1); bs.inputs['Emission Strength'].default_value = 1.0
    return m

# ---------- 读网格 ----------
metas = json.load(open(os.path.join(OUT, 'scene-dump.json')))
raw = open(os.path.join(OUT, 'scene-dump.bin'), 'rb').read()
off = 0
targets, emitters = {}, []
for i, m in enumerate(metas):
    nv, ni = m['nv'], m['ni']
    pos = np.frombuffer(raw, np.float32, nv * 3, off).reshape(-1, 3); off += nv * 12
    idx = np.frombuffer(raw, np.uint32, ni, off).reshape(-1, 3); off += ni * 4
    me = bpy.data.meshes.new(f"{m['kind']}_{i}")
    bv = np.empty((nv, 3), np.float32); bv[:, 0] = pos[:, 0]; bv[:, 1] = -pos[:, 2]; bv[:, 2] = pos[:, 1]  # 网页 y 朝上 → Blender z 朝上
    me.vertices.add(nv); me.vertices.foreach_set('co', bv.ravel())
    me.loops.add(ni); me.loops.foreach_set('vertex_index', idx.ravel().astype(np.int32))
    me.polygons.add(ni // 3); me.polygons.foreach_set('loop_start', np.arange(0, ni, 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(ni // 3, 3, np.int32))
    me.update(); me.validate()
    ob = bpy.data.objects.new(me.name, me); SC.collection.objects.link(ob)
    col = tuple(min(1.0, c) * 0.7 for c in m['col'])
    if m['kind'] in ('ground', 'mat', 'table'):
        alb = {'ground': (0.09, 0.13, 0.04), 'mat': (0.5, 0.4, 0.27), 'table': (0.07, 0.04, 0.025)}[m['kind']]
        me.materials.append(diffuse_mat('t_' + m['kind'], alb))
        # 俯视平铺 UV
        uvl = me.uv_layers.new(name='lm')
        lv = idx.ravel()
        u = (pos[lv, 0] - X0) / W; v = (pos[lv, 2] - Z0) / W
        uvl.data.foreach_set('uv', np.stack([u, v], 1).astype(np.float32).ravel())
        targets[m['kind']] = ob
    elif m['kind'] == 'emit':
        e = m['emit']; mx = max(e)
        me.materials.append(diffuse_mat('e_%d' % i, col, emit=tuple(c / mx for c in e)))
        emitters.append((ob, e))
    else:
        me.materials.append(diffuse_mat('o_%d' % i, col))
print('读入', len(metas), '个网格', round(time.time() - T0, 1), 's')

# ---------- 灯 ----------
def to_b(p):  # 网页坐标 → Blender
    return Vector((p[0], -p[2], p[1]))
lights = {}
def add_light(group, kind, pos, energy, color, aim=None, **kw):
    ld = bpy.data.lights.new(f'{group}_{len(lights)}', kind); ld.energy = energy; ld.color = color
    for k, v in kw.items(): setattr(ld, k, v)
    lo = bpy.data.objects.new(ld.name, ld); SC.collection.objects.link(lo)
    lo.location = to_b(pos)
    if aim is not None: lo.rotation_euler = (to_b(aim) - to_b(pos)).to_track_quat('-Z', 'Y').to_euler()
    lights.setdefault(group, []).append(lo)
    return lo

# 月光（和网页里的 DirectionalLight 同方向），强度先给 1，最后按 TARGET 配
add_light('moon', 'SUN', (5.5, 10, -7.5), 1.0, hex_lin(0xe6dcc8), aim=(0, 0, 0), angle=math.radians(3))
# 台灯：画面左前方、桌面上方，一盏暖色聚光灯（2700K 左右），软一点的影子
LAMP_POS, LAMP_AIM = (-8.5, 7.8, 7.5), (0.0, 0.0, -0.5)
add_light('lamp', 'SPOT', LAMP_POS, 1.0, (1.0, 0.7, 0.42), aim=LAMP_AIM, spot_size=math.radians(66), spot_blend=0.8, shadow_soft_size=1.2)
# 灯笼和窗户：每块发光的玻璃（按连在一起的块分开）前面放一盏小点光
for ob, e in emitters:
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table()
    seen = set(); comps = []
    for v0 in bm.verts:
        if v0.index in seen: continue
        stack = [v0]; comp = []; seen.add(v0.index)
        while stack:
            v = stack.pop(); comp.append(v)
            for ed in v.link_edges:
                w = ed.other_vert(v)
                if w.index not in seen: seen.add(w.index); stack.append(w)
        comps.append(comp)
    for comp in comps:
        if len(comp) < 4: continue
        c = sum((v.co for v in comp), Vector()) / len(comp)
        n = sum((v.normal for v in comp), Vector())
        n = n.normalized() if n.length > 1e-3 else Vector((0, 0, 0))
        p = c + n * 0.12
        mx = max(e)
        ld = bpy.data.lights.new(f'warm_{len(lights)}', 'POINT'); ld.energy = 1.0; ld.color = tuple(x / mx for x in e); ld.shadow_soft_size = 0.06
        lo = bpy.data.objects.new(ld.name, ld); SC.collection.objects.link(lo); lo.location = p
        lights.setdefault('warm', []).append(lo)
    bm.free()
print('灯：', {k: len(v) for k, v in lights.items()})

# ---------- 分组烘焙 ----------
SKY = hex_lin(0x7a7088)
def only(group):
    for g, ls in lights.items():
        for lo in ls: lo.hide_render = (g != group)
    for ob, e in emitters:
        bs = ob.data.materials[0].node_tree.nodes['Principled BSDF']
        bs.inputs['Emission Strength'].default_value = max(e) if group == 'warm' else 0.0
    if group == 'moon':
        BG.inputs[0].default_value = (*SKY, 1); BG.inputs[1].default_value = 0.9 / math.pi  # 天光：和网页里的半球光一样亮
    else:
        BG.inputs[0].default_value = (0, 0, 0, 1); BG.inputs[1].default_value = 0.0

def bake(group):
    only(group)
    imgs = {}
    for k, ob in targets.items():
        img = bpy.data.images.new(f'{group}_{k}', RES, RES, float_buffer=True)
        nt = ob.data.materials[0].node_tree
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = img; n.name = 'BAKE'; nt.nodes.active = n
        imgs[k] = img
    SC.cycles.samples = SAMPLES
    bpy.ops.object.select_all(action='DESELECT')
    for ob in targets.values(): ob.select_set(True)
    bpy.context.view_layer.objects.active = targets['ground']
    t = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, uv_layer='lm', margin=4, margin_type='EXTEND', use_clear=True)
    print('BAKED', group, round(time.time() - t, 1), 's')
    out = {}
    for k, img in imgs.items():
        px = np.empty(RES * RES * 4, np.float32); img.pixels.foreach_get(px)
        out[k] = px.reshape(RES, RES, 4)[:, :, :3].copy()
        ob = targets[k]; nt = ob.data.materials[0].node_tree; nt.nodes.remove(nt.nodes['BAKE'])
    return out

# 每个纹素的世界坐标（Blender 图像第 0 行在下面 → v=0）
g = (np.arange(RES) + 0.5) / RES
UU, VV = np.meshgrid(g, g)
XX, ZZ = X0 + UU * W, Z0 + VV * W
R_IS = island_r(XX, ZZ)
sx, sz = 1 + MAT_OUT / IS['a'], 1 + MAT_OUT / IS['b']
R_MAT = island_r(XX / sx, IS['cz'] + (ZZ - IS['cz']) / sz)
def compose(layers):
    # 布块上用地面的，布垫上用布垫的，其余是桌面
    out = layers['table'].copy()
    m = R_MAT < 1.0; out[m] = layers['mat'][m]
    i = R_IS < 0.999; out[i] = layers['ground'][i]
    return out
def at(img, x, z, r=0.25):
    m = (XX - x) ** 2 + (ZZ - z) ** 2 < r * r
    return float(img[m].max(axis=1).mean())

res = {}
for grp in ('moon', 'lamp', 'warm'):
    res[grp] = compose(bake(grp))
# 烘出来的是 E/π（Cycles 的漫反射“光”）；乘 π 回到照度，和网页里的灯一个单位
for k in res: res[k] *= math.pi

# ---------- 配比：地上该有多亮（照度，网页里月光平地约 1.2） ----------
TARGET = {
    'moon': 1.0,   # 月光 + 天光照原样（灯的强度已经按网页里的给了：强度 1 的太阳 → 后面乘 1.6）
    'lamp': 0.95,  # 台灯照在布块中间的照度（试过 1.5，整片发白、没了明暗）
    'warm': 2.6,   # 灯柱底下半个单位处的照度
}
moon = res['moon'] * 1.2  # 太阳强度给的是 1；网页里月光 1.6，这里给 1.2（天光一起乘，台灯是主光）
lamp_ref = at(res['lamp'], 0.0, 0.5, 0.6)
warm_ref = at(res['warm'], 1.63 + 0.5, 3.62, 0.15)
print('参考点：台灯', lamp_ref, '灯柱', warm_ref, '月光平地', at(moon, 2.0, 1.5, 0.4))
lamp = res['lamp'] * (TARGET['lamp'] / max(lamp_ref, 1e-6))
warm = res['warm'] * (TARGET['warm'] / max(warm_ref, 1e-6))
E = moon + lamp + warm

# 存一份分量，方便以后只改配比不重烘
np.savez_compressed(os.path.join(OUT, 'scene-lm-layers.npz'), moon=moon.astype(np.float16), lamp=lamp.astype(np.float16), warm=warm.astype(np.float16))

lum = E.max(axis=2)
p995 = float(np.percentile(lum, 99.5))
SCALE = 0.92 / p995
print('照度 p99.5', p995, '存图缩放', SCALE, '→ 网页 lightMapIntensity =', 1 / SCALE)
c = np.clip(E * SCALE, 0, 1)
c = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)
# 轻轻糊一下，去掉采样噪点
k = np.array([1, 4, 6, 4, 1], np.float32); k /= k.sum()
for ax in (0, 1):
    c = sum(np.roll(c, s - 2, axis=ax) * k[s] for s in range(5))
img = bpy.data.images.new('scene-lm', RES, RES, alpha=False)
img.colorspace_settings.name = 'Non-Color'
o = np.ones((RES, RES, 4), np.float32); o[:, :, :3] = np.clip(c, 0, 1)  # Blender 图像第 0 行在下面，存出来的 png 是正的
img.pixels.foreach_set(o.ravel()); img.filepath_raw = os.path.join(OUT, 'scene-lm.png'); img.file_format = 'PNG'; img.save()
json.dump({'lmIntensity': 1 / SCALE, 'X0': X0, 'Z0': Z0, 'W': W, 'res': RES}, open(os.path.join(OUT, 'scene-lm.json'), 'w'))
print('DONE', round(time.time() - T0, 1), 's')
