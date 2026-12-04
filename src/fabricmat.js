// ---------------------------------------------------------------
// 材质增强：在 three 自带材质上“打补丁”
// 1) 细节贴图：Codex 画的真布料小样（灰度），高频乘到颜色上，法线也叠一层
// 2) 壳层绒毛：同一网格沿法线往外复制几层，每层按噪声丢掉一部分像素，轮廓就起毛了
// 3) 缎带湖面：顶点按几道正弦起伏（慢慢动），反射里加一道月亮的倒影
// ---------------------------------------------------------------
let DETAIL = null;
let WOOD = null; // Codex 画的胡桃木桌面（彩色） // { knit, cotton, felt }：每项 { map, normal }

function addDetail(mat, kind, repeat = 8, k = 0.55, kn = 0.6) {
  if (!DETAIL || !DETAIL[kind]) return mat;
  const d = DETAIL[kind];
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev && prev(sh, r);
    sh.uniforms.uDetail = { value: d.map };
    sh.uniforms.uDetailN = { value: d.normal };
    sh.uniforms.uDetailRep = { value: repeat };
    sh.uniforms.uDetailK = { value: new THREE.Vector2(k, kn) };
    sh.fragmentShader = 'uniform sampler2D uDetail; uniform sampler2D uDetailN; uniform float uDetailRep; uniform vec2 uDetailK;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float dd = texture2D(uDetail, vMapUv * uDetailRep).r; diffuseColor.rgb *= mix(1.0, 0.35 + dd * 1.3, uDetailK.x); }`)
      .replace('mapN.xy *= normalScale;', `mapN.xy *= normalScale;
        { vec3 dn = texture2D(uDetailN, vNormalMapUv * uDetailRep).xyz * 2.0 - 1.0; mapN.xy += dn.xy * uDetailK.y; }`);
  };
  const key = (mat.customProgramCacheKey && mat.customProgramCacheKey()) || '';
  mat.customProgramCacheKey = () => key + '|detail';
  return mat;
}

// 壳层绒毛：返回一个 InstancedMesh，实例号就是第几层
let FUR_TEX = null;
const FUR_MESHES = []; // 省电模式按档位改每个绒毛网格画几层
function furShells(geometry, baseMat, { layers = 6, length = 0.03, repeat = 60, droop = 0.35, tint = 1, mask = null, shift = null } = {}) {
  // mask：自定义遮罩（比如一根根的纤维）；shift：每往外一层，贴图坐标挪一点，纤维就顺着一个方向躺下去
  if (!FUR_TEX) FUR_TEX = TEX.furTexture(256);
  const m = new THREE.MeshStandardMaterial({ color: baseMat.color.clone().multiplyScalar(tint), map: baseMat.map, roughness: 1, metalness: 0 });
  // 烘焙过的物件：绒毛也贴同样的光照图，不然绒毛比底下的布暗一截
  if (baseMat.lightMap) { m.lightMap = baseMat.lightMap; m.lightMapIntensity = baseMat.lightMapIntensity; }
  if (baseMat.aoMap) { m.aoMap = baseMat.aoMap; m.aoMapIntensity = baseMat.aoMapIntensity; }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFurLen = { value: length };
    sh.uniforms.uLayers = { value: layers };
    sh.uniforms.uFur = { value: mask || FUR_TEX };
    sh.uniforms.uFurShift = { value: shift || new THREE.Vector2(0, 0) };
    sh.uniforms.uFurRep = { value: repeat };
    sh.vertexShader = 'uniform float uFurLen; uniform float uLayers; varying float vShell;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float shellK = (float(gl_InstanceID) + 1.0) / uLayers;
        transformed += normalize(objectNormal) * uFurLen * shellK;
        transformed.y -= uFurLen * ${droop.toFixed(2)} * shellK * shellK;
        vShell = shellK;`);
    sh.fragmentShader = 'uniform sampler2D uFur; uniform float uFurRep; uniform vec2 uFurShift; varying float vShell;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float fn = ${mask ? 'texture(uFur, (vMapUv + uFurShift * vShell) * uFurRep).r' : 'textureLod(uFur, vMapUv * uFurRep, 0.0).r'};
        if (fn < vShell * 0.92 + 0.06) discard;
        diffuseColor.rgb *= mix(0.72, 1.22, vShell);`);
  };
  m.customProgramCacheKey = () => 'fur' + layers + droop + (mask ? 'm' : '');
  const mesh = new THREE.InstancedMesh(geometry, m, layers);
  const I = new THREE.Matrix4();
  for (let i = 0; i < layers; i++) mesh.setMatrixAt(i, I);
  mesh.castShadow = false; mesh.receiveShadow = true;
  mesh.userData.layers = layers;
  FUR_MESHES.push(mesh);
  return mesh;
}

// 小人专用的暖光：一层“灯笼回光”加一圈暖色轮廓光，背光那面不再只吃月光的冷色。
// 只改小人和小狗的材质，天空和湖面照旧是冷的
const FIG_WARM = { col: new THREE.Color(1.0, 0.58, 0.28), amb: 0.1, rim: 0.42 };
function warmFigure(mat, amb = 1, rim = 1) {
  if (!mat || mat.userData.warm) return mat;
  mat.userData.warm = true;
  const prev = mat.onBeforeCompile, key = (mat.customProgramCacheKey && mat.customProgramCacheKey()) || '';
  const K = new THREE.Vector2(FIG_WARM.amb * amb, FIG_WARM.rim * rim);
  mat.onBeforeCompile = function (sh, r) {
    prev && prev.call(this, sh, r);
    sh.uniforms.uWarmCol = { value: FIG_WARM.col };
    sh.uniforms.uWarmK = { value: K };
    sh.fragmentShader = 'uniform vec3 uWarmCol; uniform vec2 uWarmK;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float ndv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        totalEmissiveRadiance += diffuseColor.rgb * uWarmCol * (uWarmK.x + uWarmK.y * pow(1.0 - ndv, 2.5)); }`);
  };
  mat.customProgramCacheKey = () => key + '|warm';
  return mat;
}

// 毛线壳层：把网格沿法线往外复制几层，每层只留下织纹里鼓起来的那部分（按贴图亮度当高度），
// 再撒一点散开的纤维。剪影边上就是一针一针的起伏和一圈细绒，几何面数不变。
function knitShells(mesh, { layers = 4, length = 0.012, fuzz = 0.35, keep = 0.12 } = {}) {
  const base = mesh.material;
  if (!base || !base.map) return null;
  if (!FUR_TEX) FUR_TEX = TEX.furTexture(256);
  const m = base.clone();
  const prev = base.onBeforeCompile, key = (base.customProgramCacheKey && base.customProgramCacheKey()) || '';
  m.onBeforeCompile = function (sh, r) {
    prev && prev.call(this, sh, r);
    sh.uniforms.uShellLen = { value: length };
    sh.uniforms.uShellN = { value: layers };
    sh.uniforms.uFur = { value: FUR_TEX };
    sh.uniforms.uShellK = { value: new THREE.Vector2(fuzz, keep) };
    sh.vertexShader = 'uniform float uShellLen; uniform float uShellN; varying float vShell;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float shellK = (float(gl_InstanceID) + 1.0) / uShellN;
        transformed += normalize(objectNormal) * uShellLen * shellK;
        vShell = shellK;`);
    sh.fragmentShader = 'uniform sampler2D uFur; uniform vec2 uShellK; varying float vShell;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float lum = dot(sampledDiffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          float avg = dot(textureLod(map, vMapUv, 12.0).rgb, vec3(0.3, 0.59, 0.11)) + 1e-4;
          float h = clamp((lum / avg - 0.55) / 0.75, 0.0, 1.0);
          float fn = textureLod(uFur, vMapUv * 7.0, 0.0).r;
          float keepIt = h * (1.0 - uShellK.x * 0.5) + (fn - 0.5) * uShellK.x - vShell * 0.92;
          if (keepIt < uShellK.y) discard;
          diffuseColor.rgb *= mix(0.86, 1.08, vShell);
        }`);
  };
  m.customProgramCacheKey = () => key + '|knitshell' + layers;
  const shell = new THREE.InstancedMesh(mesh.geometry, m, layers);
  const I = new THREE.Matrix4();
  for (let i = 0; i < layers; i++) shell.setMatrixAt(i, I);
  shell.castShadow = false; shell.receiveShadow = true;
  shell.userData.layers = layers;
  shell.frustumCulled = false;
  FUR_MESHES.push(shell);
  mesh.add(shell);
  return shell;
}

// 湖面材质：缎面起伏 + 一条竖向的月光带（带里是几道银线绣）
function satinLakeMat(tex) {
  const m = new THREE.MeshPhysicalMaterial({
    // 第九轮：照概念图，湖是一大块深藏青缎子，褶子大、褶尖上有亮光
    color: 0x1c2c62, map: tex.map, normalMap: tex.normalMap, roughness: 0.32, metalness: 0,
    sheen: 0.8, sheenColor: new THREE.Color(0x6a84d0), sheenRoughness: 0.3,
    specularIntensity: 0.55, specularColor: new THREE.Color(0xa8b8ff),
  });
  m.normalScale.set(0.5, 0.5);
  const U = {
    uTime: { value: 0 }, uMoonW: { value: new THREE.Vector3() }, uCamW: { value: new THREE.Vector3() },
    uMoonCol: { value: new THREE.Color(1.0, 0.74, 0.4) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    const rip = `uniform float uTime; varying vec3 vWPos;
      float rip(vec2 p){ float t = uTime;
        // 缎子的大褶：两道长波交叉，再加细一点的皱
        return 0.065 * sin(p.x * 0.9 + p.y * 0.35 + t * 0.3) + 0.04 * sin(-p.x * 0.45 + p.y * 1.5 - t * 0.25)
             + 0.015 * sin(p.x * 2.9 + p.y * 1.1 + t * 0.5) + 0.007 * sin(p.x * 5.3 - p.y * 3.1 + t * 0.8); }\n`;
    sh.vertexShader = rip + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `float e = 0.03; float h0 = rip(position.xz) * clamp(position.y / 0.15, 0.0, 1.0);
        vec3 objectNormal = normalize(vec3(-(rip(position.xz + vec2(e, 0.0)) - rip(position.xz)) / e * 1.4, 1.0, -(rip(position.xz + vec2(0.0, e)) - rip(position.xz)) / e * 1.4));`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += h0;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `uniform vec3 uMoonW; uniform vec3 uCamW; uniform vec3 uMoonCol; uniform float uTime; varying vec3 vWPos;
      float h11(float x){ return fract(sin(x * 91.7) * 43758.5); }\n` + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // 月光带：从月亮正下方垂下来，远处（画面上方）宽而亮，近处窄而淡；
          // 由一行行银线组成，每行宽度和位置都抖一下，边缘就碎开了；底下只有很淡的光，缎面透得出来
          vec2 ax = normalize(uMoonW.xz - uCamW.xz);
          vec2 rel = vWPos.xz - uCamW.xz;
          float along = dot(rel, ax), side = dot(rel, vec2(-ax.y, ax.x));
          float total = length(uMoonW.xz - uCamW.xz);
          float k = clamp(along / total, 0.0, 1.0);
          float w = 0.14 + 1.05 * k * k;
          float wob = 0.35 * sin(side * 1.3 + uTime * 0.4) + 0.25 * sin(vWPos.x * 2.3 + vWPos.z * 1.7 + uTime * 0.6);
          float t = along * 6.5 + wob;
          float row = floor(t);
          float rw = w * (0.35 + 0.95 * h11(row + 11.0));
          float rs = (h11(row + 5.0) - 0.5) * w * 0.6;
          float inRow = 1.0 - smoothstep(rw * 0.45, rw, abs(side - rs));
          float line = smoothstep(0.22, 0.0, abs(fract(t) - 0.5) - 0.05);
          float dash = 0.55 + 0.45 * step(0.2, fract((side - rs) * 0.9 + h11(row + 3.0))); // 第九轮：不再是一段段银线，而是一道道暖色的碎光
          float bright = pow(k, 1.4) * (1.0 - smoothstep(0.93, 1.0, k)) * smoothstep(0.1, 0.4, k);
          float shimmer = 0.8 + 0.2 * sin(uTime * 1.3 + row * 1.7);
          float thread = line * dash * inRow * bright * shimmer;
          float glow = exp(-pow((side - rs * 0.5) / (w * 0.6), 2.0)) * bright * (0.4 + 0.6 * h11(row + 9.0));
          totalEmissiveRadiance += uMoonCol * (glow * 0.3 + thread * 0.3);
          // 缎子褶尖上的冷色亮光（概念图里整片湖都是一道道发亮的褶子）：法线比平面更朝后上方翘的地方亮
          float crest = smoothstep(0.986, 0.999, dot(normal, normalize(vec3(0.0, 0.97, 0.24))));
          totalEmissiveRadiance += vec3(0.32, 0.42, 0.78) * crest * 0.35;
        }`);
  };
  m.customProgramCacheKey = () => 'satin-lake-4';
  m.userData.U = U;
  return m;
}

// 合并若干几何体（都要有 position / normal / uv），每个带一个变换矩阵
function mergeGeos(list) {
  let nv = 0, ni = 0;
  for (const { geo } of list) { nv += geo.attributes.position.count; ni += geo.index ? geo.index.count : geo.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  const hasUv1 = list.every(({ geo }) => geo.attributes.uv1), uv1 = hasUv1 ? new Float32Array(nv * 2) : null; // 烘焙用的第二套 UV
  let ov = 0, oi = 0;
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { geo, matrix } of list) {
    nm.getNormalMatrix(matrix);
    const p = geo.attributes.position, n = geo.attributes.normal, t = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix); pos.set([v.x, v.y, v.z], (ov + i) * 3);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (ov + i) * 3);
      uv[(ov + i) * 2] = t.getX(i); uv[(ov + i) * 2 + 1] = t.getY(i);
      if (uv1) { const t1 = geo.attributes.uv1; uv1[(ov + i) * 2] = t1.getX(i); uv1[(ov + i) * 2 + 1] = t1.getY(i); }
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) idx[oi++] = geo.index.getX(i) + ov;
    else for (let i = 0; i < p.count; i++) idx[oi++] = i + ov;
    ov += p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (uv1) g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// 读入 Codex 的布料小样（灰度图，已在打包时压成 data URI）
async function loadDetails(srcs) {
  const out = {};
  for (const [k, src] of Object.entries(srcs || {})) {
    if (k === 'wood') { const img = new Image(); img.src = src; try { await img.decode(); } catch { continue; } const c = TEX.makeCanvas(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0); WOOD = c; continue; }
    const img = new Image(); img.src = src;
    try { await img.decode(); } catch { continue; }
    const c = TEX.makeCanvas(img.width, img.height), ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    const H = new Float32Array(c.width * c.height);
    for (let i = 0; i < H.length; i++) H[i] = data[i * 4] / 255 * 6;
    const map = TEX.toTexture(c, { srgb: false, aniso: 8 });
    const normal = TEX.toTexture(TEX.normalCanvas({ w: c.width, h: c.height, H }, 1.0), { srgb: false, aniso: 8 });
    out[k] = { map, normal };
  }
  DETAIL = out;
  return out;
}

// ---- 资源：本地版塞在页面里（base64），发布版一个个文件下载，边下边报进度 ----
const ASSETS = {};
async function loadAssets(onProgress) {
  const list = typeof ASSET_LIST !== 'undefined' ? ASSET_LIST : [];
  const total = list.reduce((a, b) => a + b.size, 0) || 1;
  let got = 0;
  const report = () => onProgress && onProgress(Math.min(1, got / total));
  await Promise.all(list.map(async (a) => {
    try {
      if (a.b64) { ASSETS[a.name] = Uint8Array.from(atob(a.b64), (c) => c.charCodeAt(0)).buffer; got += a.size; report(); return; }
      const res = await fetch(a.url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const chunks = []; let n = 0;
      if (res.body && res.body.getReader) {
        const rd = res.body.getReader();
        for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; got += value.length; report(); }
      } else { const b = new Uint8Array(await res.arrayBuffer()); chunks.push(b); n = b.length; got += n; report(); }
      const out = new Uint8Array(n); let o = 0;
      for (const c of chunks) { out.set(c, o); o += c.length; }
      // glb 在发布版里是 base64 文本（Artifact 不给 .glb 类型），解回二进制
      ASSETS[a.name] = a.b64text ? Uint8Array.from(atob(new TextDecoder().decode(out).trim()), (c) => c.charCodeAt(0)).buffer : out.buffer;
    } catch (e) { console.warn('资源下载失败，相关物件改用程序化版本：', a.name, e); }
  }));
  return ASSETS;
}
const NOGLB = new URLSearchParams(location.search).has('procfig');
async function parseGLB(name) {
  if (NOGLB || !ASSETS[name]) return null;
  try {
    const loader = new GLTFLoader();
    if (typeof MeshoptDecoder !== 'undefined') loader.setMeshoptDecoder(MeshoptDecoder);
    return await new Promise((res, rej) => loader.parse(ASSETS[name], '', res, rej));
  } catch (e) { console.warn(name + ' 解析失败，改用程序化版本', e); return null; }
}
// 烘焙贴图：webp 解成纹理，用第二套 UV（channel 1）
async function bakedTexture(name, srgb) {
  if (!ASSETS[name]) return null;
  try {
    const bmp = await createImageBitmap(new Blob([ASSETS[name]], { type: 'image/webp' }));
    const t = new THREE.Texture(bmp);
    t.flipY = false; t.channel = 1;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  } catch (e) { console.warn(name + ' 解码失败', e); return null; }
}
// 平铺用的贴图（第一套 UV，可重复）：离线画好的毛线纤维
async function tileTexture(name, srgb, aniso = 8) {
  const t = await bakedTexture(name, srgb);
  if (!t) return null;
  t.channel = 0; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}
let STRANDS = null; // { map, normalMap, mask }：茅草屋顶和头发的纤维
// 把烘焙好的环境光遮蔽和暖光贴到材质上；月光仍是实时的，遮蔽也压一点到月光上（缝隙里不会被月光照亮）
function bakedMat(m, B, { lmK = 2.4, aoK = 1, aoDirect = 0.55 } = {}) {
  if (!B) return m;
  if (B.light) { m.lightMap = B.light; m.lightMapIntensity = lmK; }
  if (B.ao) { m.aoMap = B.ao; m.aoMapIntensity = aoK; }
  const prev = m.onBeforeCompile, key = (m.customProgramCacheKey && m.customProgramCacheKey()) || '';
  m.onBeforeCompile = function (sh, r) {
    prev && prev.call(this, sh, r);
    sh.uniforms.uAoDirect = { value: aoDirect };
    sh.fragmentShader = 'uniform float uAoDirect;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      #ifdef USE_AOMAP
        reflectedLight.directDiffuse *= mix(1.0, ambientOcclusion, uAoDirect);
      #endif`);
  };
  m.customProgramCacheKey = () => key + '|baked';
  m.needsUpdate = true;
  return m;
}

// glb 节点 extras 里的针脚折线（Blender 量好的，节点局部坐标）→ 世界坐标的 3D 针脚。
// c=1 闭合，c=3 是 X 针（每条只缝一针），其余是开口折线；法线取离采样点最近的那个点的
function glbSeams(stitches, node, { spacing = 0.06, dash = 0.036, lift = 0.004 } = {}) {
  let lines = [];
  try { lines = JSON.parse(node.userData.seams || '[]'); } catch (e) { return; }
  node.updateMatrixWorld(true);
  const M = node.matrixWorld, nm = new THREE.Matrix3().getNormalMatrix(M);
  for (const ln of lines) {
    const p = ln.p, P = [], N = [];
    for (let i = 0; i + 5 < p.length; i += 6) { P.push(new THREE.Vector3(p[i], p[i + 1], p[i + 2]).applyMatrix4(M)); N.push(new THREE.Vector3(p[i + 3], p[i + 4], p[i + 5]).applyMatrix3(nm).normalize()); }
    if (ln.c === 3) { const d = P[1].clone().sub(P[0]); const L = d.length(); stitches.add(P[0].clone().add(P[1]).multiplyScalar(0.5).addScaledVector(N[0], lift), d.normalize(), N[0], L); continue; }
    stitches.along(P, (q) => { let bi = 0, bd = 1e9; for (let i = 0; i < P.length; i++) { const d = P[i].distanceToSquared(q); if (d < bd) { bd = d; bi = i; } } return N[bi]; }, spacing, dash, lift, ln.c === 1);
  }
}

// Blender 做的布偶小人和房子：开场前解析好；失败就用程序化版本兜底
let FIGS = null, HOUSE = null, TREES = null, PROPS = null;
async function loadFigures() {
  FIGS = await parseGLB('figures.glb');
  HOUSE = await parseGLB('house.glb');
  if (HOUSE) HOUSE.bake = { ao: await bakedTexture('house-ao.webp', false), light: await bakedTexture('house-light.webp', true) };
  { const [map, normalMap, mask] = await Promise.all([tileTexture('strands-c.webp', true), tileTexture('strands-n.webp', false), tileTexture('strands-m.webp', false, 4)]);
    if (map && normalMap && mask) STRANDS = { map, normalMap, mask }; }
  // 第九轮：Poly Haven 的照片扫描布料（CC0）当墙面的细节贴图：圈圈纱（wool_boucle）的法线，配卷毛羊羔绒（curly_teddy_natural）的明暗
  if (DETAIL && !new URLSearchParams(location.search).has('nocc0')) {
    const [tl, bn] = await Promise.all(['cc0-teddy-l.webp', 'cc0-boucle-n.webp'].map((n) => tileTexture(n, false, 8)));
    if (tl && bn) DETAIL.boucle = { map: tl, normal: bn };
  }
  TREES = await parseGLB('trees.glb');
  if (TREES) TREES.bake = { ao: await bakedTexture('trees-ao.webp', false) };
  PROPS = await parseGLB('props.glb');
  if (PROPS) PROPS.bake = { ao: await bakedTexture('props-ao.webp', false), light: await bakedTexture('props-light.webp', true) };
  return FIGS;
}
