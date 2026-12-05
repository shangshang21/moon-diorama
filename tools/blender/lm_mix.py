# 第十轮：整场光照图的三组光（月光+天光、台灯、灯笼和窗户）按新的配比重新合成，不用重烘（Blender 自带 numpy）
# 用法：Blender -b --factory-startup -P tools/blender/lm_mix.py -- 月光倍数 台灯倍数 暖光倍数   然后 sh tools/pack.sh
import bpy, sys, json, os
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
km, kl, kw = (float(x) for x in (a[:3] if len(a) >= 3 else (1, 1, 1)))
OUT = os.path.abspath('assets/raw')
L = np.load(os.path.join(OUT, 'scene-lm-layers.npz'))
E = L['moon'].astype(np.float32) * km + L['lamp'].astype(np.float32) * kl + L['warm'].astype(np.float32) * kw
RES = E.shape[0]
p995 = float(np.percentile(E.max(axis=2), 99.5)); SCALE = 0.92 / p995
c = np.clip(E * SCALE, 0, 1)
c = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)
k = np.array([1, 4, 6, 4, 1], np.float32); k /= k.sum()
for ax in (0, 1): c = sum(np.roll(c, s - 2, axis=ax) * k[s] for s in range(5))
img = bpy.data.images.new('scene-lm', RES, RES, alpha=False); img.colorspace_settings.name = 'Non-Color'
o = np.ones((RES, RES, 4), np.float32); o[:, :, :3] = np.clip(c, 0, 1)
img.pixels.foreach_set(o.ravel()); img.filepath_raw = os.path.join(OUT, 'scene-lm.png'); img.file_format = 'PNG'; img.save()
meta = json.load(open(os.path.join(OUT, 'scene-lm.json'))); meta.update(lmIntensity=1 / SCALE, mix=[km, kl, kw]); json.dump(meta, open(os.path.join(OUT, 'scene-lm.json'), 'w'))
print('lightMapIntensity', round(1 / SCALE, 3))
