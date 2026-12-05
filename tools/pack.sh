#!/bin/sh
# Blender 导出的原始 glb（assets/raw/）→ gltfpack 量化 + meshopt 压缩 → assets/；烘焙的 png → webp
# 用法：sh tools/pack.sh
set -e
cd "$(dirname "$0")/.."
GP="npx -y gltfpack@0.25.0"
for n in figures house trees props; do
  if [ -f "assets/raw/$n.glb" ]; then
    # -kv 保留没被贴图用到的 UV 和顶点色（网页里自己配材质），-vpf/-vtf 位置和 UV 不量化，绒毛和针脚按真实尺寸算
    $GP -i "assets/raw/$n.glb" -o "assets/$n.glb" -cc -kv -kn -km -ke -vtf -vpf -vn 10
  fi
done
python3 - <<'PY'
import os
from PIL import Image
for f in sorted(os.listdir('assets/raw')):
    if not f.endswith('.png'): continue
    im = Image.open(os.path.join('assets/raw', f)).convert('RGB')
    if '-light' in f or f == 'scene-lm.png': im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)  # 暖光很柔，一半分辨率就够
    out = os.path.join('assets', f[:-4] + '.webp')
    im.save(out, 'WEBP', quality=86, method=6)
    print(out, im.size, os.path.getsize(out) // 1024, 'KB')
PY
ls -la assets
