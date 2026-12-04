# 发布版用：把 src/swatches.gen.js 里的布料小样（base64 JPEG）转成一个个 webp 文件（assets/sw-名字.webp），
# 比 base64 塞在 JSON 里小一半左右。本地版（dist/index.html）照旧内联。
# 用法：python3 tools/swatches_webp.py
import json, base64, io, os
from PIL import Image
s = open('src/swatches.gen.js', encoding='utf-8').read()
d = json.loads(s[s.index('{'):s.rindex('}') + 1])
tot = 0
for k, v in d.items():
    head, b64 = v.split(',', 1)
    im = Image.open(io.BytesIO(base64.b64decode(b64)))
    out = f'assets/sw-{k}.webp'
    im.convert('RGB' if im.mode not in ('L',) else 'L').save(out, quality=76, method=6)
    tot += os.path.getsize(out); print(out, im.size, im.mode, os.path.getsize(out) // 1024, 'KB')
print('total', tot // 1024, 'KB  (json was', len(s) // 1024, 'KB)')
