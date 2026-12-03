// 打包：three.module.min.js 去掉末尾的 export，换成一个 THREE 对象；再把 src/ 里的文件按顺序接上。
// 结果是单个 HTML（dist/index.html），双击能开，也能直接发布。
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let three = fs.readFileSync(path.join(root, 'vendor/three.module.min.js'), 'utf8');
const m = three.match(/export\s*\{([^}]*)\};?\s*$/);
if (!m) throw new Error('找不到 three 的 export 语句');
const pairs = m[1].split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
  const [local, , exported] = s.split(/\s+/);
  return `${exported || local}:${local}`;
});
three = three.slice(0, m.index) + `\nconst THREE={${pairs.join(',')}};\n`;
const files = ['swatches.gen.js', 'textures.js', 'fabricmat.js', 'scene.js', 'props.js', 'post.js', 'main.js'].map((f) => `// ==== ${f} ====\n` + fs.readFileSync(path.join(root, 'src', f), 'utf8'));
const bundle = `${three}\n{\n${files.join('\n')}\n}\n`;
const html = fs.readFileSync(path.join(root, 'index.template.html'), 'utf8').replace('/*__BUNDLE__*/', () => bundle);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/index.html'), html);
console.log('dist/index.html', (html.length / 1024).toFixed(0) + 'KB');
// 发布用的版本：three 从 jsDelivr 加载（Artifact 的 CSP 允许），页面里只剩自己写的代码
const cdn = `import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';\n{\n${files.join('\n')}\n}\n`;
const html2 = fs.readFileSync(path.join(root, 'index.template.html'), 'utf8').replace('/*__BUNDLE__*/', () => cdn);
fs.writeFileSync(path.join(root, 'dist/artifact.html'), html2);
console.log('dist/artifact.html', (html2.length / 1024).toFixed(0) + 'KB');
