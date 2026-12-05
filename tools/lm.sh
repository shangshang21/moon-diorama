#!/bin/sh
# 第十轮：光照图重新配比 → png → webp，顺手把 lightMapIntensity 写回 src/scene.js 的 SLM.k
# 用法：sh tools/lm.sh 月光倍数 台灯倍数 暖光倍数
set -e
cd "$(dirname "$0")/.."
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/lm_mix.py -- "$@" 2>&1 | grep lightMap
python3 - <<'PY'
import json, re
from PIL import Image
im = Image.open('assets/raw/scene-lm.png').convert('RGB')
if im.width > 1024: im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
im.save('assets/scene-lm.webp', 'WEBP', quality=86, method=6)
k = json.load(open('assets/raw/scene-lm.json'))['lmIntensity']
s = open('src/scene.js').read()
s = re.sub(r"(const SLM = \{ X0: -12, Z0: -10.5, W: 24, k: )[0-9.]+", lambda m: m.group(1) + ('%.3f' % k), s)
open('src/scene.js', 'w').write(s)
print('scene-lm.webp', im.size, 'k', round(k, 3))
PY
