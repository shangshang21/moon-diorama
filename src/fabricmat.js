// ---------------------------------------------------------------
// 材质增强：在 three 自带材质上“打补丁”
// 1) 细节贴图：Codex 画的真布料小样（灰度），高频乘到颜色上，法线也叠一层
// 2) 壳层绒毛：同一网格沿法线往外复制几层，每层按噪声丢掉一部分像素，轮廓就起毛了
// 3) 缎带湖面：顶点按几道正弦起伏（慢慢动），反射里加一道月亮的倒影
// ---------------------------------------------------------------
let DETAIL = null; // { knit, cotton, felt }：每项 { map, normal }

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
function furShells(geometry, baseMat, { layers = 6, length = 0.03, repeat = 60, droop = 0.35, tint = 1 } = {}) {
  if (!FUR_TEX) FUR_TEX = TEX.furTexture(256);
  const m = new THREE.MeshStandardMaterial({ color: baseMat.color.clone().multiplyScalar(tint), map: baseMat.map, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFurLen = { value: length };
    sh.uniforms.uLayers = { value: layers };
    sh.uniforms.uFur = { value: FUR_TEX };
    sh.uniforms.uFurRep = { value: repeat };
    sh.vertexShader = 'uniform float uFurLen; uniform float uLayers; varying float vShell;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float shellK = (float(gl_InstanceID) + 1.0) / uLayers;
        transformed += normalize(objectNormal) * uFurLen * shellK;
        transformed.y -= uFurLen * ${droop.toFixed(2)} * shellK * shellK;
        vShell = shellK;`);
    sh.fragmentShader = 'uniform sampler2D uFur; uniform float uFurRep; varying float vShell;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float fn = textureLod(uFur, vMapUv * uFurRep, 0.0).r;
        if (fn < vShell * 0.92 + 0.06) discard;
        diffuseColor.rgb *= mix(0.72, 1.22, vShell);`);
  };
  m.customProgramCacheKey = () => 'fur' + layers + droop;
  const mesh = new THREE.InstancedMesh(geometry, m, layers);
  const I = new THREE.Matrix4();
  for (let i = 0; i < layers; i++) mesh.setMatrixAt(i, I);
  mesh.castShadow = false; mesh.receiveShadow = true;
  return mesh;
}

// 湖面材质
function satinLakeMat(tex) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0x16224a, map: tex.map, normalMap: tex.normalMap, roughness: 0.5, metalness: 0,
    sheen: 0.45, sheenColor: new THREE.Color(0x3a5090), sheenRoughness: 0.3,
    specularIntensity: 0.12,
  });
  m.normalScale.set(0.5, 0.5);
  const U = { uTime: { value: 0 }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonCol: { value: new THREE.Color(1.0, 0.88, 0.6).multiplyScalar(1.6) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    const rip = `uniform float uTime;

      float rip(vec2 p){ float t = uTime;
        return 0.028 * sin(p.x * 1.9 + p.y * 0.6 + t * 0.55) + 0.016 * sin(-p.x * 0.8 + p.y * 2.9 - t * 0.42)
             + 0.009 * sin(p.x * 4.7 + p.y * 1.5 + t * 0.9) + 0.006 * sin(p.x * 7.9 - p.y * 5.1 + t * 1.3)
             + 0.0035 * sin(p.x * 13.0 + p.y * 9.0 - t * 1.7) + 0.0025 * sin(-p.x * 17.0 + p.y * 14.0 + t * 2.1); }\n`;
    sh.vertexShader = rip + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `float e = 0.03; float h0 = rip(position.xz);
        vec3 objectNormal = normalize(vec3(-(rip(position.xz + vec2(e, 0.0)) - h0) / e, 1.0, -(rip(position.xz + vec2(0.0, e)) - h0) / e));`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += h0;');
    sh.fragmentShader = 'uniform vec3 uMoonDir; uniform vec3 uMoonCol;\n' + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 V = normalize(vViewPosition); vec3 R = reflect(-V, normal);
          float c = max(dot(R, uMoonDir), 0.0);
          totalEmissiveRadiance += uMoonCol * (pow(c, 1400.0) * 2.4 + pow(c, 160.0) * 0.06); }`);
  };
  m.customProgramCacheKey = () => 'satin-lake';
  m.userData.U = U;
  return m;
}

// 合并若干几何体（都要有 position / normal / uv），每个带一个变换矩阵
function mergeGeos(list) {
  let nv = 0, ni = 0;
  for (const { geo } of list) { nv += geo.attributes.position.count; ni += geo.index ? geo.index.count : geo.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { geo, matrix } of list) {
    nm.getNormalMatrix(matrix);
    const p = geo.attributes.position, n = geo.attributes.normal, t = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix); pos.set([v.x, v.y, v.z], (ov + i) * 3);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (ov + i) * 3);
      uv[(ov + i) * 2] = t.getX(i); uv[(ov + i) * 2 + 1] = t.getY(i);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) idx[oi++] = geo.index.getX(i) + ov;
    else for (let i = 0; i < p.count; i++) idx[oi++] = i + ov;
    ov += p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// 读入 Codex 的布料小样（灰度图，已在打包时压成 data URI）
async function loadDetails(srcs) {
  const out = {};
  for (const [k, src] of Object.entries(srcs || {})) {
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
