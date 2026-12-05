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
// GLTFLoader（three r160 自带的扩展）：把 import 换成从 THREE 里取，再整个包进一个函数里，只把 GLTFLoader 交出来
let gl = fs.readFileSync(path.join(root, 'vendor/GLTFLoader.js'), 'utf8');
gl = gl.replace(/import\s*\{([^}]*)\}\s*from\s*'three';/, (_, names) => `const {${names}} = THREE;`)
  .replace(/import\s*\{\s*toTrianglesDrawMode\s*\}\s*from\s*'[^']*';/, '')
  .replace(/export\s*\{\s*GLTFLoader\s*\};?/, '');
const bgu = fs.readFileSync(path.join(root, 'vendor/BufferGeometryUtils.js'), 'utf8');
const t0 = bgu.indexOf('function toTrianglesDrawMode('), t1 = bgu.indexOf('function computeMorphedAttributes(');
// meshopt 解码器（three r160 自带，wasm 以字符串内嵌在 js 里，不用另外下载）：gltfpack 压过的 glb 要靠它解
const mo = fs.readFileSync(path.join(root, 'vendor/meshopt_decoder.module.js'), 'utf8').replace(/export\s*\{\s*MeshoptDecoder\s*\};?/, '');
const gltfChunk = `${mo}\nconst GLTFLoader = (() => {\n${gl}\n${bgu.slice(t0, t1)}\nreturn GLTFLoader;\n})();\n`;
fs.writeFileSync(path.join(root, 'src/gltf.gen.js'), gltfChunk);
// 资源：Blender 做的模型（gltfpack 压过）和烘焙的光照贴图
//   本地版（dist/index.html）：base64 塞进页面，双击就能开；
//   发布版（dist/artifact.html）：单独的文件放在 dist/assets/，页面里边下边显示进度
const ASSET_FILES = ['figures.glb', 'house.glb', 'house-ao.webp', 'house-light.webp', 'trees.glb', 'trees-ao.webp', 'props.glb', 'props-ao.webp', 'props-light.webp', 'strands-c.webp', 'strands-n.webp', 'strands-m.webp', 'cc0-teddy-l.webp', 'cc0-boucle-n.webp', 'cc0-wood-d.webp', 'cc0-wood-n.webp', 'scene-lm.webp']
  .filter((f) => fs.existsSync(path.join(root, 'assets', f)));
const inlineList = ASSET_FILES.map((f) => { const b = fs.readFileSync(path.join(root, 'assets', f)); return `{name:'${f}',size:${b.length},b64:'${b.toString('base64')}'}`; });
fs.writeFileSync(path.join(root, 'src/assets.gen.js'), `const ASSET_LIST = [${inlineList.join(',')}];\n`);
const SRC = ['swatches.gen.js', 'assets.gen.js', 'gltf.gen.js', 'textures.js', 'fabricmat.js', 'scene.js', 'props.js', 'post.js', 'main.js'];
const files = SRC.map((f) => `// ==== ${f} ====\n` + fs.readFileSync(path.join(root, 'src', f), 'utf8'));
const bundle = `${three}\n{\n${files.join('\n')}\n}\n`;
const html = fs.readFileSync(path.join(root, 'index.template.html'), 'utf8').replace('/*__BUNDLE__*/', () => bundle);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/index.html'), html);
console.log('dist/index.html', (html.length / 1024).toFixed(0) + 'KB');
// 发布用的版本：three 从 jsDelivr 加载（Artifact 的 CSP 允许），页面里只剩自己写的代码
fs.mkdirSync(path.join(root, 'dist/assets'), { recursive: true });
// Artifact 不给 .glb 这种类型的文件，glb 转成 base64 文本（.glb.txt），下载后在页面里解回二进制；webp、json 原样
for (const f of fs.readdirSync(path.join(root, 'dist/assets'))) fs.unlinkSync(path.join(root, 'dist/assets', f));
const remote = [...ASSET_FILES.map((f) => {
  const b = fs.readFileSync(path.join(root, 'assets', f));
  if (f.endsWith('.glb')) { const t = b.toString('base64'); fs.writeFileSync(path.join(root, 'dist/assets', f + '.txt'), t); return { name: f, size: t.length, url: 'assets/' + f + '.txt', b64text: 1 }; }
  fs.writeFileSync(path.join(root, 'dist/assets', f), b); return { name: f, size: b.length, url: 'assets/' + f };
}), ...['knit', 'cotton', 'felt', 'knots', 'grass'].map((k) => { const f = `sw-${k}.webp`, b = fs.readFileSync(path.join(root, 'assets', f)); fs.writeFileSync(path.join(root, 'dist/assets', f), b); return { name: f, size: b.length, url: 'assets/' + f }; })];
// 第九轮：布料小样在发布版里是一个个 webp（tools/swatches_webp.py），不再是 base64 塞进 JSON
const remoteList = `const ASSET_LIST = ${JSON.stringify(remote)};\n`;
const files2 = SRC.filter((f) => f !== 'swatches.gen.js').map((f) => `// ==== ${f} ====\n` + (f === 'assets.gen.js' ? remoteList : fs.readFileSync(path.join(root, 'src', f), 'utf8')));
const cdn = `import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';\n{\n${files2.join('\n')}\n}\n`;
const html2 = fs.readFileSync(path.join(root, 'index.template.html'), 'utf8').replace('/*__BUNDLE__*/', () => cdn);
fs.writeFileSync(path.join(root, 'dist/artifact.html'), html2);
console.log('dist/artifact.html', (html2.length / 1024).toFixed(0) + 'KB', '+ assets', remote.map((a) => `${a.name} ${(a.size / 1024).toFixed(0)}KB`).join(', '));
