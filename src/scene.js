// ---------------------------------------------------------------
// 场景：拼布地面（真位移的绗缝鼓包）、缎带湖、布房子、成团的布树、灯笼、
//       星星穹顶、布月亮、毛毡小山、萤火虫
// 世界尺度：底座是一块约 12.8×9.2 的椭圆拼布
// ---------------------------------------------------------------
const GA = ISLAND.a, GB = ISLAND.b, GT = 0.32; // 布块半宽、半深（第九轮起是圆角矩形）、厚度
const LAKE_Y = GT * 0.62; // 湖面高度
let GROUND_LIFT = null; // 地面纹理里的绗缝鼓包高度

// 地面起伏（物件落地用；不含绗缝鼓包）
function groundY(x, z) {
  const r = islandR(x, z);
  const edge = r < 0.93 ? 1 : Math.sqrt(Math.max(0, 1 - ((r - 0.93) / 0.07) ** 2));
  const hill = (cx, cz, rx, rz, hh) => hh * Math.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2));
  let y = GT;
  // 第九轮照概念图重摆后的几处缓坡：房子坐在一个小土包上，菜园、中间那棵树、右前方的树下各一处
  y += hill(-3.45, -3.0, 2.6, 2.0, 0.42) + hill(-4.5, -0.4, 1.5, 1.3, 0.22) + hill(-0.26, -3.3, 1.6, 0.9, 0.3) + hill(4.55, 2.6, 1.5, 1.0, 0.24) + hill(-3.6, 3.0, 1.3, 0.9, 0.2) + hill(1.4, 1.6, 1.0, 0.8, 0.12);
  y += 0.04 * Math.sin(x * 1.3 + 0.5) * Math.sin(z * 1.1);
  // 湖岸往下沉到湖底
  const lm = TEX.lakeMask(x, z);
  y = y * (1 - lm) + (LAKE_Y - 0.14) * lm;
  return y * edge;
}
// 网格用的高度：再加上绗缝鼓包
function groundSurfaceY(x, z) {
  const r = islandR(x, z);
  const inner = r < 0.9 ? 1 : Math.max(0, 1 - (r - 0.9) / 0.06);
  return groundY(x, z) + (GROUND_LIFT ? GROUND_LIFT(x, z) * 0.075 * inner : 0);
}

// 第十轮：整场烘焙的光照图（scene-lm）怎么贴：俯视平铺，范围和 tools/blender/scene_bake.py 的 X0/Z0/W 一样
const SLM = { X0: -12, Z0: -10.5, W: 24, k: 6.621 }; // k = 存图时除掉的倍数（scene_bake.py 打印的 lightMapIntensity）
function addLmUV(geo, toWorld) {
  const P = geo.attributes.position, uv = new Float32Array(P.count * 2), v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (toWorld) toWorld(v); uv[i * 2] = (v.x - SLM.X0) / SLM.W; uv[i * 2 + 1] = 1 - (v.z - SLM.Z0) / SLM.W; }
  geo.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
}
// 烘过的面：光照图给大头（直接光、反弹光、影子都在里面），实时灯只留一小份（rtK），布纹的凹凸在灯下还看得出
function sceneLit(m, rtK = 0.3) {
  if (!SCENE_LM) return m;
  m.lightMap = SCENE_LM; m.lightMapIntensity = SLM.k;
  const prev = m.onBeforeCompile, key = (m.customProgramCacheKey && m.customProgramCacheKey()) || '';
  m.onBeforeCompile = function (sh, r) {
    prev && prev.call(this, sh, r);
    sh.uniforms.uRtK = { value: rtK };
    sh.fragmentShader = 'uniform float uRtK;\n' + sh.fragmentShader.replace('#include <lights_fragment_maps>', `
      irradiance *= uRtK; reflectedLight.directDiffuse *= uRtK;
      #include <lights_fragment_maps>`);
  };
  m.customProgramCacheKey = () => key + '|slm';
  m.needsUpdate = true;
  return m;
}
const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- 几何工具 ----
// 圆角“鼓起来”的盒子：先圆角，再让每个面的中间往外鼓，像塞了棉花
function puffyBox(w, h, d, r = 0.06, seg = 10, puff = 0.03) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ex = 1 - Math.abs(v.x) / (w / 2), ey = 1 - Math.abs(v.y) / (h / 2), ez = 1 - Math.abs(v.z) / (d / 2);
    c.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    n.copy(v).sub(c);
    n.divideScalar(n.length() || 1);
    // 面上离棱越远越鼓（沿两个方向都是正弦拱形）
    const f = (a, b) => Math.sin((Math.PI / 2) * Math.min(1, a * 1.4)) ** 0.8 * Math.sin((Math.PI / 2) * Math.min(1, b * 1.4)) ** 0.8;
    const ax = Math.abs(n.x) > 0.99 ? f(ey, ez) : Math.abs(n.y) > 0.99 ? f(ex, ez) : Math.abs(n.z) > 0.99 ? f(ex, ey) : 0;
    v.copy(c).addScaledVector(n, r + puff * ax);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// 布缝的球：沿几条经线往里收，像几片布缝起来
function pillowBall(panels = 6, pinch = 0.06, squash = 0.86, ws = 36, hs = 22) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const phi = Math.atan2(v.z, v.x);
    const s = Math.abs(Math.sin((phi * panels) / 2));
    const k = 1 - pinch * (1 - Math.pow(s, 0.45)) * Math.sqrt(1 - v.y * v.y);
    v.multiplyScalar(k); v.y *= squash;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// 鼓鼓的软垫圆盘（月亮、小山用）：车床旋转一个圆角截面
function cushionDisc(R = 1, T = 0.3, seg = 48) {
  const pts = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * Math.PI;
    pts.push(new THREE.Vector2(R - T * 0.5 + Math.cos(a) * T * 0.5, Math.sin(a) * T * 0.5));
  }
  // 正面中间再鼓一点
  pts.push(new THREE.Vector2(R * 0.6, T * 0.62)); pts.push(new THREE.Vector2(R * 0.25, T * 0.72)); pts.push(new THREE.Vector2(0.0001, T * 0.74));
  pts.unshift(new THREE.Vector2(R * 0.25, -T * 0.6)); pts.unshift(new THREE.Vector2(0.0001, -T * 0.62));
  const g = new THREE.LatheGeometry(pts, seg);
  g.rotateX(Math.PI / 2); // 盘面朝 +z
  // 平面投影 UV，布纹不被拉扯
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * R) + 0.5, p.getY(i) / (2 * R) + 0.5);
  return g;
}

function fabricMat(tex, { color = 0xffffff, sheen = 0.8, sheenColor = 0xffffff, rough = 0.92, normalScale = 1, emissive, detail, detailRep = 8, detailK = 0.55, detailN = 0.6 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color, map: tex.map, normalMap: tex.normalMap, roughness: rough, metalness: 0,
    sheen, sheenColor: new THREE.Color(sheenColor), sheenRoughness: 0.55,
  });
  m.normalScale.set(normalScale, normalScale);
  if (emissive) m.emissive = new THREE.Color(emissive);
  if (detail) addDetail(m, detail, detailRep, detailK, detailN);
  return m;
}

// ---- 3D 针脚：全部收集起来，最后合成一个实例化网格 ----
let STITCH_LO = false;
class Stitches {
  constructor() { this.list = []; }
  add(pos, dir, n, len = 0.075) { this.list.push({ pos: pos.clone(), dir: dir.clone().normalize(), n: n.clone().normalize(), len }); }
  along(points, normalFn, spacing = 0.12, dash = 0.07, lift = 0.012, closed = false) {
    const curve = new THREE.CatmullRomCurve3(points, closed);
    const L = curve.getLength(), n = Math.max(1, Math.floor(L / spacing));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const p = curve.getPointAt(t), d = curve.getTangentAt(t), nn = normalFn(p);
      this.add(p.addScaledVector(nn, lift), d, nn, dash);
    }
  }
  build(material, thick = 1, bend = 0.75) {
    // 第十轮：线粗一点、截面圆一点，贴一张斜纹（两股线拧在一起），远看是一段段鼓鼓的线，不是白点
    const geo = STITCH_LO ? new THREE.CapsuleGeometry(0.0165 * thick, 1, 1, 5) : new THREE.CapsuleGeometry(0.0165 * thick, 1, 2, 6); // 手机上截面少两条边，三角形减半
    geo.rotateZ(Math.PI / 2);
    geo.scale(1, 0.7, 1);
    // 两头往下弯，像线从布里钻出来又钻回去，不像一根根小棍浮在布面上
    { const p = geo.attributes.position, r = 0.0165 * thick; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) - bend * r * Math.min(1.2, (x / 0.5) ** 2)); } geo.computeVertexNormals(); }
    const mesh = new THREE.InstancedMesh(geo, material, this.list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), basis = new THREE.Matrix4();
    const side = new THREE.Vector3(), up = new THREE.Vector3();
    this.list.forEach((st, i) => {
      side.crossVectors(st.n, st.dir).normalize();
      up.crossVectors(st.dir, side).normalize();
      // 第十轮修：原来第三轴用的是 side，(dir, up, side) 是左手系，转成四元数会错——斜着走的针脚被拧成和 x 轴平行。第三轴要用 dir × up = -side
      basis.makeBasis(st.dir, up, side.negate());
      q.setFromRotationMatrix(basis);
      s.set(st.len / 1.03, 1, 1);
      m.compose(st.pos, q, s);
      mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = false; mesh.receiveShadow = true;
    return mesh;
  }
}

// 对机位用的地标（世界坐标），和概念图里同一个东西的像素位置配对，拟合出同角度的机位
const LANDMARKS = {};
const TIMING = {}; let tMark = 0; const lap = (k) => { const n = performance.now(); if (tMark) TIMING[k] = Math.round(n - tMark); tMark = n; };
function buildScene({ mobile }) {
  STITCH_LO = mobile;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a18);
  const root = new THREE.Group();
  scene.add(root);
  const stitches = new Stitches();
  const UP = new THREE.Vector3(0, 1, 0);
  const updaters = [];
  const FUR = mobile ? 4 : 6; // 壳层数
  const NOFUR = new URLSearchParams(location.search).has('nofur');
  const furOn = (mesh, opt) => { if (NOFUR) return null; const f = furShells(mesh.geometry, mesh.material, { layers: FUR, ...opt }); mesh.add(f); return f; };
  // 物件局部坐标里收集的针脚，放好物件后再转成世界坐标
  let local = [];
  const localStitch = (pts, n, spacing = 0.1, dash = 0.06) => local.push({ pts, n, spacing, dash });
  function flush(obj) {
    obj.updateMatrixWorld(true);
    const nm = new THREE.Matrix3().getNormalMatrix(obj.matrixWorld);
    for (const s of local) {
      const pts = s.pts.map((p) => p.clone().applyMatrix4(obj.matrixWorld));
      if (s.center) {
        const c = s.center.clone().applyMatrix4(obj.matrixWorld);
        stitches.along(pts, (p) => p.clone().sub(c).normalize(), s.spacing, s.dash, 0.005, s.closed);
      } else if (s.N) {
        // 逐点法线（Blender 量好的）：取离采样点最近的那个点的法线
        const NN = s.N.map((n) => n.clone().applyMatrix3(nm).normalize());
        stitches.along(pts, (p) => { let bi = 0, bd = 1e9; for (let i = 0; i < pts.length; i++) { const d = pts[i].distanceToSquared(p); if (d < bd) { bd = d; bi = i; } } return NN[bi]; }, s.spacing, s.dash, 0.004, s.closed);
      } else {
        const n = s.n.clone().applyMatrix3(nm).normalize();
        stitches.along(pts, () => n, s.spacing, s.dash, 0.004, s.closed);
      }
    }
    local = [];
  }

  lap('start');
  // ---- 面料库 ----
  const S = TEX.swatch;
  const F = {
    wall: (() => { const t = TEX.patchworkTexture(mobile ? 384 : 512, 9); t.map.repeat.set(1.4, 1.4); t.normalMap.repeat.set(1.4, 1.4); return t; })(), // 拼缝墙布，不再像石膏
    roof: S('knit', { color: 0x8c5229, dark: 0x4a2611, period: 12, seed: 3, size: 256, repeat: 2 }),
    stone: S('knit', { color: 0x9a948a, dark: 0x57524b, period: 12, seed: 4, size: 256, repeat: 1 }),
    bark: S('knit', { color: 0x6a4a30, dark: 0x2e2015, period: 11, seed: 5, size: 256, repeat: 1 }),
    door: S('knit', { color: 0x6a4428, dark: 0x352010, period: 10, seed: 6, size: 256, repeat: 1 }),
    gingham: S('gingham', { color: 0x46682c, alt: 0xe9e1c4, period: 4, check: 22, seed: 7, size: 256, repeat: 2 }),
    tweed: S('tweed', { color: 0x7a9438, dark: 0x2e4a1f, alt: 0xd6d483, period: 5, seed: 8, size: 256, repeat: 2 }),
    moss: S('knit', { color: 0x4d6e2c, dark: 0x22391a, period: 10, seed: 9, size: 256, repeat: 2 }),
    lime: S('linen', { color: 0x8fa648, dark: 0x4e6526, period: 5, seed: 13, size: 256, repeat: 2 }),
    plaid: S('plaid', { color: 0x6f8f3a, dark: 0x2f4b22, alt: 0xe6dcb6, period: 4, check: 64, seed: 10, size: 256, repeat: 2 }),
    binding: S('gingham', { color: 0x3f5f26, alt: 0xe8dfc3, period: 4, check: 32, seed: 11, size: 256, repeat: 1 }),
    iron: S('linen', { color: 0x2c2420, dark: 0x120d0a, period: 4, seed: 12, size: 128, repeat: 1, fuzz: 0 }),
    satin: S('linen', { color: 0x9fb2e8, dark: 0x5e70a8, period: 3, seed: 14, size: 256, repeat: 6, fuzz: 0, normal: 0.6 }),
    moon: S('linen', { color: 0xf1e2b8, dark: 0xb9a676, period: 6, seed: 15, size: 256, repeat: 3, normal: 1.6 }),
    hillA: TEX.quiltTexture(0x3d7468, 0x163430, 1),
    hillB: TEX.quiltTexture(0x4f7f4a, 0x1c3a22, 2),
    gold: S('linen', { color: 0xf0c868, dark: 0x9a7020, period: 3, seed: 18, size: 128, repeat: 2, fuzz: 0 }),
    wool: TEX.woolTexture(),
  };
  const threadMat = new THREE.MeshPhysicalMaterial({ color: 0xf6ead0, roughness: 0.75, sheen: 1, sheenColor: new THREE.Color(0xfff6e0), sheenRoughness: 0.45, ...TEX.plyTexture() });

  lap('fabrics');
  // ---- 木桌 ----
  let tableMat;
  if (WOOD_CC0) {
    // 第十轮：Poly Haven 照片扫描的深色胡桃木（CC0），木板缝和木纹是真的；一块贴图大约 3.5 个单位见方
    for (const t of [WOOD_CC0.map, WOOD_CC0.normalMap]) t.repeat.set(15, 15);
    tableMat = new THREE.MeshPhysicalMaterial({ map: WOOD_CC0.map, normalMap: WOOD_CC0.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.35, color: 0xb09080 });
  } else if (WOOD) {
    // 木桌：Codex 的胡桃木图，亮度当作凹凸再算一张法线，木纹在灯下才看得出
    const ctx = WOOD.getContext('2d'), d = ctx.getImageData(0, 0, WOOD.width, WOOD.height).data, Hh = new Float32Array(WOOD.width * WOOD.height);
    for (let i = 0; i < Hh.length; i++) Hh[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255 * 3;
    const map = TEX.toTexture(WOOD, { repeat: 4, aniso: 16 });
    const nmap = TEX.toTexture(TEX.normalCanvas({ w: WOOD.width, h: WOOD.height, H: Hh }, 1.2), { srgb: false, repeat: 4, aniso: 16 });
    tableMat = new THREE.MeshPhysicalMaterial({ map, normalMap: nmap, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.5, color: 0x9c7c64 }); // 第九轮：桌面压暗、偏暖，像概念图四角的深色胡桃木
  } else {
    const wood = TEX.woodTexture(512);
    tableMat = new THREE.MeshStandardMaterial({ map: wood.map, normalMap: wood.normalMap, roughness: 0.5 });
  }
  // 第九轮：远处那圈深色桌子边是穹顶太大露出来的；穹顶收到小山后面以后，后面的桌面被穹顶挡住，前面照旧看得到木桌
  const table = new THREE.Mesh(new THREE.CircleGeometry(26, 64), tableMat);
  table.rotation.x = -Math.PI / 2; table.receiveShadow = true; table.name = 'table';
  addLmUV(table.geometry, (v) => v.set(v.x, 0, -v.y)); sceneLit(tableMat, 0.25);
  root.add(table);

  // ---- 第十轮：布块底下垫一块燕麦色亚麻布垫，边上一圈锈红色的锁边针（blanket stitch）----
  // 形状跟布块一样，往外放 0.55；边缘圆圆地卷下去贴着桌面
  const MAT_OUT = 0.55, MAT_H = 0.05;
  const matEdge = (phi, k = 1) => { const [x, z] = islandEdge(phi, 1); const sx = 1 + MAT_OUT / GA, sz = 1 + MAT_OUT / GB; return [x * sx * k, ISLAND.cz + (z - ISLAND.cz) * sz * k]; };
  {
    const NP = mobile ? 200 : 280, rings = [0, 0.86, 0.95, 0.965, 0.98, 0.99, 0.997, 1];
    const pos = [], uv = [], idx = [];
    for (const rk of rings) for (let j = 0; j < NP; j++) {
      const [x, z] = matEdge((j / NP) * Math.PI * 2, rk);
      // 布块底下那一圈压扁贴着桌面（不然布垫会从布块的包边底下拱出来），露在外面的一圈鼓起来，边缘圆圆地卷到桌面
      const e = rk < 0.965 ? 0 : (rk - 0.965) / 0.035;
      const y = rk <= 0.86 ? 0.004 : rk <= 0.95 ? 0.004 + (MAT_H - 0.004) * 0.5 : 0.004 + (MAT_H - 0.004) * Math.sqrt(Math.max(0, 1 - e * e));
      pos.push(x, y, z); uv.push(x * 0.5, z * 0.5);
    }
    for (let r = 0; r < rings.length - 1; r++) for (let j = 0; j < NP; j++) {
      const a = r * NP + j, b = r * NP + (j + 1) % NP, c = a + NP, d = b + NP;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(NP * 2) < 0) { g.index.array.reverse(); g.computeVertexNormals(); }
    const linen = S('linen', { color: 0xbca580, dark: 0x8a7352, period: 5, seed: 41, size: 256, repeat: 3 });
    addLmUV(g);
    const matMesh = new THREE.Mesh(g, sceneLit(fabricMat(linen, { sheen: 0.7, sheenColor: 0xfff0d0, rough: 0.95, detail: 'cotton', detailRep: 2.5, detailK: 0.5 })));
    matMesh.receiveShadow = true; matMesh.name = 'mat';
    root.add(matMesh);
    // 锁边针：沿边缘一根线压着，每隔一段往里扎一针（⊥ 形），线是锈红色的，和燕麦色、胡桃木都对得上
    // 锁边针：边上压一根线（顺着边走），每隔一段一针从边往里扎（⊥ 形）
    const bs = new Stitches(), N = Math.round((mobile ? 0.8 : 1) * 300);
    const topAt = (a, rk) => { const [x, z] = matEdge(a, rk); return new THREE.Vector3(x, MAT_H + 0.006, z); };
    for (let j = 0; j < N; j++) {
      const a0 = (j / N) * Math.PI * 2, a1 = ((j + 1) / N) * Math.PI * 2;
      const p0 = topAt(a0, 0.978), p1 = topAt(a1, 0.978);
      p0.y = p1.y = 0.004 + (MAT_H - 0.004) * Math.sqrt(1 - (0.013 / 0.035) ** 2) + 0.008;
      bs.add(p0.clone().add(p1).multiplyScalar(0.5), p1.clone().sub(p0), UP, p0.distanceTo(p1) * 0.98); // 边上那根线
      if (j % 2 === 0) { const pi = topAt(a0, 0.95); pi.y = MAT_H + 0.008; const pe = p0.clone(); bs.add(pi.clone().add(pe).multiplyScalar(0.5), pe.clone().sub(pi), UP, pi.distanceTo(pe)); }
    }
    const rustThread = new THREE.MeshPhysicalMaterial({ color: 0xa4502a, roughness: 0.75, sheen: 1, sheenColor: new THREE.Color(0xffc8a0), sheenRoughness: 0.45, ...TEX.plyTexture() });
    const bsm = bs.build(rustThread, 1.15, 0.2); root.add(bsm);
  }

  // ---- 拼布地面：方格映射到椭圆盘（每个格子差不多一样大），顶点按绗缝鼓包真位移 ----
  const gtex = TEX.groundTexture(mobile ? 1536 : 2048);
  GROUND_LIFT = gtex.liftAt;
  {
    const N = mobile ? 150 : 190;
    const pos = [], uv = [], idx = [];
    const H2 = TEX.GROUND_HALF * 2;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      // Shirley–Chiu 同心映射：正方形 → 圆盘
      const a = (i / N) * 2 - 1, b = (j / N) * 2 - 1;
      let r, phi;
      if (a === 0 && b === 0) { r = 0; phi = 0; }
      else if (Math.abs(a) > Math.abs(b)) { r = a; phi = (Math.PI / 4) * (b / a); }
      else { r = b; phi = Math.PI / 2 - (Math.PI / 4) * (a / b); }
      const [x, z] = islandEdge(phi, r);
      pos.push(x, groundSurfaceY(x, z), z);
      uv.push(x / H2 + 0.5, 0.5 - z / H2);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + N + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // 确保朝上（映射在某些象限会把三角形翻过来）
    if (g.attributes.normal.getY(Math.floor(g.attributes.normal.count / 2)) < 0) { g.index.array.reverse(); g.computeVertexNormals(); }
    addLmUV(g);
    const mat = sceneLit(fabricMat(gtex, { sheen: 0.4, sheenColor: 0xa8c070, rough: 0.95, detail: 'grass', detailRep: 26, detailK: 0.55, detailN: 0.9 }));
    const ground = new THREE.Mesh(g, mat);
    ground.receiveShadow = true; ground.castShadow = true;
    ground.name = 'ground';
    root.add(ground);
    { const f = furOn(ground, { length: 0.022, repeat: 4.2, droop: 0.2, layers: mobile ? 3 : 4 }); if (f) sceneLit(f.material); }

    // 包边：格子布滚边，只包陆地那一段；湖那一侧不包，缎面水直接铺出去
    const edgeLake = (a) => TEX.lakeMask(...islandEdge(a, 0.99));
    // 找到湖那一段的起止角度，从湖的一头绕陆地走到另一头
    let aStart = 0;
    for (let j = 0; j < 720; j++) { const a = (j / 720) * Math.PI * 2; if (edgeLake(a) > 0.25 && edgeLake(a + 0.01) <= 0.25) { aStart = a + 0.01; break; } }
    let aEnd = aStart;
    for (let j = 1; j < 720; j++) { const a = aStart + (j / 720) * Math.PI * 2; if (edgeLake(a) > 0.25) { aEnd = a; break; } }
    // 布块边缘：侧面是一圈格子布（画在地面纹理里），底下一根细包边绳贴着桌面，
    // 肩上两道针脚（一道包边缝线、一道绗缝线）。不再用粗管子，免得像盘子边
    const ring = (rr, yFn, n = 260) => { const out = []; for (let j = 0; j <= n; j++) { const a = aStart + (aEnd - aStart) * (j / n); const [x, z] = islandEdge(a, rr); out.push(new THREE.Vector3(x, yFn(x, z), z)); } return out; };
    const cord = ring(1.0, () => 0.045, 200);
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cord), 400, 0.05, 8, false);
    const uvs = tube.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * 120, uvs.getY(i) * 1.0);
    const cordTex = { map: F.binding.map.clone(), normalMap: F.binding.normalMap.clone() };
    cordTex.map.needsUpdate = cordTex.normalMap.needsUpdate = true;
    const cordMesh = new THREE.Mesh(tube, fabricMat(cordTex, { sheen: 0.9, sheenColor: 0xfff4d8, detail: 'knit', detailRep: 1 }));
    cordMesh.receiveShadow = true;
    root.add(cordMesh);
    const onSurf = (rr) => ring(rr, (x, z) => groundSurfaceY(x, z) + 0.01);
    const outN = (p) => new THREE.Vector3(Math.sign(p.x) * Math.pow(Math.abs(p.x / GA), (p.z > ISLAND.cz ? ISLAND.nf : ISLAND.n) - 1) / GA, 0, Math.sign(p.z - ISLAND.cz) * Math.pow(Math.abs((p.z - ISLAND.cz) / GB), (p.z > ISLAND.cz ? ISLAND.nf : ISLAND.n) - 1) / GB).normalize().multiplyScalar(0.6).add(new THREE.Vector3(0, 0.8, 0)).normalize();
    stitches.along(onSurf(0.958), outN, 0.13, 0.085, 0.006, false);
    stitches.along(onSurf(0.915), () => UP, 0.11, 0.06, 0.006, false);

    // 第十轮：每块拼布沿上边和左边缝一道真的平针（每条接缝一道），像《小小大星球》里布块的边——
    // 原来是画在贴图里的虚线，只缝了一半的布块，近看是平的
    const { rects, ROT, C0, size: TS } = gtex.patches;
    const cr = Math.cos(ROT), sr = Math.sin(ROT), inset = 0.075 * TS / H2, ppw = TS / H2;
    const toWorld = (rx, ry) => { const x = (rx - C0) * cr + (ry - C0) * sr + C0, y = -(rx - C0) * sr + (ry - C0) * cr + C0; return [(x / TS - 0.5) * H2, (y / TS - 0.5) * H2]; };
    const okAt = (x, z) => islandR(x, z) < 0.905 && TEX.lakeMask(x, z) < 0.02 && TEX.pathDist(x + 0.12 * Math.sin(z * 1.7), z) > TEX.PATH_HALF + 0.06;
    let nPatch = 0; const patchSt = new Stitches();
    const seamRun = (ax, ay, bx, by) => {
      const L = Math.hypot(bx - ax, by - ay) / ppw, n = Math.max(2, Math.ceil(L / 0.08));
      let run = [];
      const flush = () => { if (run.length >= 3) { patchSt.along(run, () => UP, 0.14, 0.09, 0, false); nPatch++; } run = []; };
      for (let i = 0; i <= n; i++) {
        const t = i / n, [x, z] = toWorld(ax + (bx - ax) * t, ay + (by - ay) * t);
        if (okAt(x, z)) run.push(new THREE.Vector3(x, groundSurfaceY(x, z) + 0.012, z)); else flush();
      }
      flush();
    };
    for (const [x0, y0, x1, y1] of rects) {
      if (x1 - x0 < 2 * inset + 4 || y1 - y0 < 2 * inset + 4) continue;
      seamRun(x0 + inset, y0 + inset, x1 - inset, y0 + inset); // 上边
      seamRun(x0 + inset, y0 + inset, x0 + inset, y1 - inset); // 左边
    }
    TIMING.patchSeams = nPatch;
    root.add(patchSt.build(threadMat, 1.45, 1.0)); // 地上的针脚粗一点，远远看得出一道道

  }

  // ---- 缎带湖面：一直铺到远山脚下，出了底座就垂到桌面 ----
  let lakeMat;
  {
    const { cx, cz, rx, rz } = TEX.LAKE;
    const NX = mobile ? 110 : 170, NZ = mobile ? 80 : 120;
    const pos = [], uv = [], idx = [], keep = [];
    const x0 = cx - rx * 1.15, x1 = GA * 1.5, z0 = -GB * 1.55, z1 = cz + rz * 1.15;
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const x = x0 + (x1 - x0) * (i / NX), z = z0 + (z1 - z0) * (j / NZ);
      const r = islandR(x, z);
      let y = LAKE_Y, k;
      if (r <= 0.975) k = TEX.lakeMask(x, z) > 0.05;
      else {
        // 底座外：看它正对的底座边是不是湖
        const le = TEX.lakeMask(x / r * 0.97 * 1, z / r * 0.97);
        k = le > 0.12 && r < 1.5;
        y = LAKE_Y * smooth01(0.12, 0.5, le) * (1 - smooth01(1.3, 1.48, r));
      }
      pos.push(x, y, z); uv.push(x * 0.5, z * 0.5);
      keep.push(k);
    }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i, b = a + NX + 1;
      if (keep[a] || keep[b] || keep[a + 1] || keep[b + 1]) idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    lakeMat = satinLakeMat(F.satin);
    const lake = new THREE.Mesh(g, lakeMat);
    lake.receiveShadow = true;
    root.add(lake);
    updaters.push((t) => { lakeMat.userData.U.uTime.value = t; });

    // 岸边：草地的布边压在水面上（一道毛茸茸的绿布条 + 针脚）
    const shore = [];
    for (let j = 0; j < 260; j++) {
      const th = (j / 260) * Math.PI * 2;
      let lo = 0.4, hi = 1.5;
      for (let it = 0; it < 22; it++) { const m = (lo + hi) / 2; TEX.lakeMask(cx + Math.cos(th) * m * rx, cz + Math.sin(th) * m * rz) > 0.62 ? (lo = m) : (hi = m); }
      const x = cx + Math.cos(th) * lo * rx, z = cz + Math.sin(th) * lo * rz;
      shore.push(islandR(x, z) < 0.955 ? new THREE.Vector3(x, LAKE_Y + 0.03, z) : null);
    }
    // 取最长的一段连续的点（绕一圈要接上）
    let best = [], cur = [];
    for (let j = 0; j < 520; j++) { const p = shore[j % 260]; if (p) { cur.push(p); if (cur.length > best.length) best = cur.slice(); if (cur.length >= 260) break; } else cur = []; }
    if (best.length > 8) {
      const curve = new THREE.CatmullRomCurve3(best);
      const tg = new THREE.TubeGeometry(curve, best.length * 2, 0.085, 10, false);
      tg.scale(1, 1, 1);
      const shoreMat = fabricMat(F.moss, { sheen: 0.4, sheenColor: 0xc0e090, detail: 'felt', detailRep: 0.6 });
      const piping = new THREE.Mesh(tg, shoreMat);
      piping.scale.set(1, 0.7, 1); piping.position.y = LAKE_Y * 0.3;
      piping.receiveShadow = true; piping.castShadow = true;
      root.add(piping);
      furOn(piping, { length: 0.04, repeat: 0.25 });
      stitches.along(best.map((p) => p.clone().setY(LAKE_Y * 0.3 + (LAKE_Y + 0.03) * 0.7 + 0.06)), () => UP, 0.1, 0.06, 0.0);
    }
  }

  const place = (obj, x, z, rotY = 0, sink = 0.02) => { obj.position.set(x, groundY(x, z) - sink, z); obj.rotation.y = rotY; root.add(obj); return obj; };
  const shadowAll = (o) => o.traverse((m) => { if (m.isMesh && !m.isInstancedMesh) { m.castShadow = true; m.receiveShadow = true; } });

  lap('ground+lake');
  // ---- 布房子：塞了棉花的软盒子，边角圆、面鼓、接缝往里收 ----
  const warmLights = [];
  let WIN_W = new THREE.Vector3(-3, 1, -2);
  {
    const house = new THREE.Group();
    const W = 1.7, D = 1.35, H = 1.05, rise = 0.68;
    let chimLocal = new THREE.Vector3(-W * 0.27, H + rise * 0.78 + 0.42, -0.22);
    if (HOUSE) {
      // 第八轮：Blender 建模 + 烘焙光照的房子（tools/blender/house.py）。几何、第二套 UV、两张光照贴图都从那边来，
      // 网页里按材质名换成布料材质，再贴上烘焙的环境光遮蔽和窗户暖光；月光、阴影、绒毛、针脚照旧实时
      const B = HOUSE.bake;
      const knit = (o, f) => fabricMat(S('knit', o), f);
      // 茅草纤维：离线画好的贴图（tools/strands.py）；没下到就退回针织小样
      const THATCH = STRANDS ? { map: STRANDS.map.clone(), normalMap: STRANDS.normalMap.clone(), mask: STRANDS.mask } : { ...S('knit', { color: 0x7e4a2a, dark: 0x301a0a, period: 6, seed: 81, size: 128, repeat: 1 }), mask: null };
      for (const t of [THATCH.map, THATCH.normalMap]) { t.repeat.set(2.2, 2.2); t.needsUpdate = true; }
      const HM = {
        // 第九轮：墙面石块的主纹理换成照片扫描的圈圈纱（Poly Haven，CC0），底色是素的米白平纹；没下到就用原来的针织
        felt: DETAIL && DETAIL.boucle
          ? fabricMat(F.wool, { color: 0xfff6e6, sheen: 0.7, sheenColor: 0xfff2d8, detail: 'boucle', detailRep: 1.5, detailK: 0.65, detailN: 2.0 })
          : knit({ color: 0xf3ede2, dark: 0xb8a88e, period: 7, seed: 91, size: 256, repeat: 1 }, { sheen: 0.6, sheenColor: 0xfff2d8, detail: 'felt', detailRep: 1.4, detailK: 0.4, detailN: 0.8 }),
        core: fabricMat(S('linen', { color: 0xa8977a, dark: 0x5e503c, period: 5, seed: 92, size: 128, repeat: 1 }), { sheen: 0.3 }),
        // 第九轮：茅草屋顶换成一根根棕色毛线纤维（不再是光溜溜的红棕针织），光泽压低
        thatch: fabricMat(THATCH, { sheen: 0.3, sheenColor: 0xd8a870, rough: 1, normalScale: 1.2, color: new THREE.Color(1.5, 1.32, 1.12) }),
        thatch2: fabricMat(THATCH, { sheen: 0.3, sheenColor: 0xd8a870, rough: 1, normalScale: 1.2, color: new THREE.Color(1.3, 1.15, 1.0) }),
        roofBase: knit({ color: 0x6e3e1e, dark: 0x2e170a, period: 8, seed: 3, size: 128, repeat: 2 }, { sheen: 0.5, sheenColor: 0xffc890 }),
        stone: fabricMat(F.stone, { sheen: 0.5, detail: 'knit', detailRep: 1.2 }),
        stone2: knit({ color: 0x847e74, dark: 0x45413a, period: 12, seed: 93, size: 256, repeat: 1 }, { sheen: 0.5, detail: 'knit', detailRep: 1.2 }),
        wood: fabricMat(F.door, { sheen: 0.6, sheenColor: 0xffb070, detail: 'knit', detailRep: 1.2 }),
        woodDark: knit({ color: 0x55361e, dark: 0x24140a, period: 10, seed: 94, size: 256, repeat: 1 }, { sheen: 0.6, sheenColor: 0xffb070, detail: 'knit', detailRep: 1.2 }),
        metal: new THREE.MeshStandardMaterial({ color: 0xd8b060, roughness: 0.4, metalness: 0.6 }),
        stem: knit({ color: 0x4e7a2c, dark: 0x1e3a10, period: 5, seed: 83, size: 64, repeat: 1 }, { sheen: 0.5, sheenColor: 0xc0e090 }),
        leaf: fabricMat(S('linen', { color: 0x5f9a38, dark: 0x2f5a1a, period: 4, seed: 84, size: 128, repeat: 1 }), { sheen: 0.6, sheenColor: 0xd0f0a0, detail: 'felt', detailRep: 1 }),
        petal: fabricMat(S('linen', { color: 0xf6f2e6, dark: 0xcfc6b0, period: 4, seed: 85, size: 128, repeat: 1, fuzz: 0 }), { sheen: 0.6, detail: 'felt', detailRep: 1 }),
        flowerCtr: new THREE.MeshStandardMaterial({ color: 0xe8b830, roughness: 0.8 }),
      };
      HM.felt.vertexColors = true;
      // 窗玻璃：中间亮、往边上发橙，自己发光（不贴烘焙图）
      const gc = TEX.makeCanvas(64, 64), gx = gc.getContext('2d'), gg = gx.createRadialGradient(32, 30, 2, 32, 32, 40);
      gg.addColorStop(0, '#fff4c8'); gg.addColorStop(0.55, '#ffc062'); gg.addColorStop(1, '#e07a26');
      gx.fillStyle = gg; gx.fillRect(0, 0, 64, 64);
      const gtex = TEX.toTexture(gc, {});
      HM.glass = new THREE.MeshStandardMaterial({ map: gtex, emissiveMap: gtex, emissive: new THREE.Color(0xffb35a), emissiveIntensity: 3.4, roughness: 0.6 });
      for (const [k, m] of Object.entries(HM)) if (k !== 'glass') bakedMat(m, B, { lmK: k === 'felt' || k === 'core' ? 1.0 : 0.9 });
      const hs = HOUSE.scene;
      const furry = [];
      hs.traverse((o) => {
        if (!o.isMesh) return;
        const nm = o.material && o.material.name;
        if (HM[nm]) o.material = HM[nm];
        o.castShadow = nm !== 'glass' && nm !== 'petal' && nm !== 'flowerCtr'; o.receiveShadow = nm !== 'glass';
        if (nm === 'thatch' || nm === 'thatch2' || nm === 'roofBase') furry.push(o);
      });
      house.add(hs);
      house.updateMatrixWorld(true);
      for (const o of furry) furOn(o, { length: 0.035, repeat: 1, layers: mobile ? 4 : 6, droop: 0.15, mask: THATCH.mask, shift: new THREE.Vector2(0.025, 0.004) });
      const node = hs.getObjectByName('house') || hs;
      try { const c = JSON.parse(node.userData.chimney); chimLocal = new THREE.Vector3(c[0], c[1], c[2]); } catch (e) { /* 用默认烟囱位置 */ }
      // 针脚：Blender 里量好的折线（石块一圈、稻草排、屋檐、门窗框）
      let lines = [];
      try { lines = JSON.parse(node.userData.seams); } catch (e) { /* 没有针脚数据 */ }
      for (const ln of lines) {
        const p = ln.p, P = [];
        for (let i = 0; i + 5 < p.length; i += 6) P.push(new THREE.Vector3(p[i], p[i + 1], p[i + 2]));
        local.push({ pts: P, n: new THREE.Vector3(p[3], p[4], p[5]), spacing: ln.c ? 0.062 : 0.085, dash: ln.c ? 0.04 : 0.056, closed: !!ln.c }); // 第十轮：针脚长一点，像一段段平针，不像一排白点
      }
    }
    if (!HOUSE) {
    const wallMat = fabricMat(F.wall, { sheen: 0.6, sheenColor: 0xfff2d8, detail: 'cotton', detailRep: 3, detailK: 0.3, detailN: 0.5 });
    const body = new THREE.Mesh(puffyBox(W, H, D, 0.16, 16, 0.075), wallMat);
    body.position.y = H / 2;
    house.add(body);
    // 山墙：圆角三角柱
    const tri = new THREE.Shape();
    tri.moveTo(-W / 2 + 0.12, 0); tri.lineTo(W / 2 - 0.12, 0); tri.lineTo(0, rise); tri.closePath();
    const gable = new THREE.ExtrudeGeometry(tri, { depth: D - 0.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 6, curveSegments: 4 });
    gable.translate(0, 0, -(D - 0.3) / 2);
    boxUV(gable, 1.1);
    const gm = new THREE.Mesh(gable, wallMat);
    gm.position.y = H - 0.08;
    house.add(gm);
    // 屋顶：两片厚厚的针织软垫
    const slopeLen = Math.hypot(W / 2, rise) + 0.3;
    const roofMat = fabricMat(F.roof, { sheen: 0.7, sheenColor: 0xffc890, detail: 'knit', detailRep: 2, detailK: 0.55, detailN: 0.9 });
    const roofGeo = puffyBox(slopeLen, 0.24, D + 0.5, 0.11, 14, 0.06);
    const ang = Math.atan2(rise, W / 2);
    const roofSlabs = [];
    for (const side of [-1, 1]) {
      const r = new THREE.Mesh(roofGeo, roofMat);
      r.rotation.z = -side * ang;
      const cx = side * (W / 4 + 0.03), cy = H + rise / 2 + 0.1;
      r.position.set(cx, cy, 0);
      house.add(r);
      furOn(r, { length: 0.025, repeat: 0.5 });
      const along = new THREE.Vector3(Math.cos(ang) * -side, Math.sin(ang), 0);
      const nUp = new THREE.Vector3(side * Math.sin(ang), Math.cos(ang), 0);
      roofSlabs.push({ r, along, nUp, cx, cy });
      const e0 = new THREE.Vector3(cx, cy, 0).addScaledVector(along, -slopeLen / 2 + 0.1).addScaledVector(nUp, 0.13);
      localStitch([e0.clone().setZ(-(D + 0.5) / 2 + 0.1), e0.clone(), e0.clone().setZ((D + 0.5) / 2 - 0.1)], nUp);
    }
    // 第七轮：稻草绣屋顶。每片屋顶上横着铺 9 排粗毛线，下一排压着上一排，像一束束稻草被钉线固定住；
    // 每排贴着屋顶表面（打射线找高度），带一点起伏和捻纹
    {
      const thatchMat = fabricMat(S('knit', { color: 0x9a6034, dark: 0x3e2210, period: 6, seed: 81, size: 128, repeat: 1 }), { sheen: 0.7, sheenColor: 0xffc080, detail: 'knots', detailRep: 1 });
      const thatchMat2 = fabricMat(S('knit', { color: 0x7e4a28, dark: 0x301a0a, period: 6, seed: 82, size: 128, repeat: 1 }), { sheen: 0.7, sheenColor: 0xffc080, detail: 'knots', detailRep: 1 });
      house.updateMatrixWorld(true);
      const rc = new THREE.Raycaster();
      const rowsA = [], rowsB = [];
      const ZL = (D + 0.5) / 2 - 0.05;
      for (const { r, along, nUp, cx, cy } of roofSlabs) {
        const NR = 9;
        for (let i = 0; i < NR; i++) {
          const k = -0.47 + (i / (NR - 1)) * 0.9;
          const pts = [];
          for (let j = 0; j <= 28; j++) {
            const z = -ZL + (j / 28) * 2 * ZL;
            const o = new THREE.Vector3(cx, cy, z).addScaledVector(along, k * slopeLen).addScaledVector(nUp, 0.6);
            rc.set(o, nUp.clone().negate());
            const hit = rc.intersectObject(r, false)[0];
            const base = hit ? hit.point : o.clone().addScaledVector(nUp, -0.45);
            pts.push(base.addScaledVector(nUp, 0.035 + 0.012 * Math.sin(j * 1.7 + i * 2.3)).addScaledVector(along, 0.012 * Math.sin(j * 0.9 + i)));
          }
          const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, 0.058 - i * 0.0015, 7, false);
          const uv = tg.attributes.uv;
          for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) * 14 + uv.getY(q) * 0.8, uv.getY(q));
          (i % 2 ? rowsB : rowsA).push({ geo: tg, matrix: new THREE.Matrix4() });
        }
      }
      for (const [rows, m] of [[rowsA, thatchMat], [rowsB, thatchMat2]]) {
        const tm = new THREE.Mesh(mergeGeos(rows), m);
        house.add(tm);
        furOn(tm, { length: 0.018, repeat: 0.6, layers: 3 });
      }
    }
    const ridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, D + 0.32, 6, 12).rotateX(Math.PI / 2), roofMat);
    ridge.position.set(0, H + rise + 0.2, 0);
    house.add(ridge);
    // 烟囱：一摞软软的灰石头
    const stoneMat = fabricMat(F.stone, { sheen: 0.5, detail: 'knit', detailRep: 1.5 });
    const chim = new THREE.Mesh(puffyBox(0.34, 0.7, 0.34, 0.1, 10, 0.04), stoneMat);
    chim.position.set(-W * 0.27, H + rise * 0.78, -0.22);
    house.add(chim);
    const chimTop = new THREE.Mesh(puffyBox(0.44, 0.14, 0.44, 0.06, 8, 0.02), stoneMat);
    chimTop.position.set(-W * 0.27, H + rise * 0.78 + 0.38, -0.22);
    house.add(chimTop);
    // 拱门：厚布片 + 一圈布条门框
    const zf = D / 2 + 0.07;
    const arch = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0); return s; };
    const archPath = (w, h, cx, cy, z) => {
      const pts = [new THREE.Vector3(cx + w / 2, cy, z)];
      for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; pts.push(new THREE.Vector3(cx + Math.cos(a) * w / 2, cy + h - w / 2 + Math.sin(a) * w / 2, z)); }
      pts.push(new THREE.Vector3(cx - w / 2, cy, z));
      return pts;
    };
    const doorMat = fabricMat(F.door, { sheen: 0.6, sheenColor: 0xffb070, detail: 'knit', detailRep: 1.2 });
    const doorGeo = new THREE.ExtrudeGeometry(arch(0.42, 0.66), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 4 });
    boxUV(doorGeo, 0.9);
    const door = new THREE.Mesh(doorGeo, doorMat);
    door.position.set(0.34, 0.03, zf - 0.02);
    house.add(door);
    const frameGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archPath(0.5, 0.72, 0.34, 0.03, zf + 0.04)), 40, 0.045, 8, false);
    house.add(new THREE.Mesh(frameGeo, doorMat));
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd8b060, roughness: 0.4, metalness: 0.6 }));
    knob.position.set(0.47, 0.34, zf + 0.06);
    house.add(knob);
    localStitch(archPath(0.32, 0.56, 0.34, 0.1, zf + 0.065), new THREE.Vector3(0, 0, 1), 0.07, 0.045);
    // 台阶
    for (let k = 0; k < 2; k++) {
      const st = new THREE.Mesh(puffyBox(0.62 - k * 0.1, 0.11, 0.24, 0.05, 6, 0.025), stoneMat);
      st.position.set(0.34, 0.05 + k * 0.1, zf + 0.22 - k * 0.12);
      house.add(st);
    }
    // 窗：拱形暖光玻璃 + 布条窗框 + 十字窗棂
    const wtex = TEX.windowTexture();
    const winMat = new THREE.MeshStandardMaterial({ map: wtex, emissiveMap: wtex, emissive: new THREE.Color(0xffb35a), emissiveIntensity: 3.4, roughness: 0.6 });
    const addWindow = (x, y, z, ry, w = 0.34, h = 0.42) => {
      const g = new THREE.Group();
      const sg = new THREE.ShapeGeometry(arch(w, h), 12);
      const p = sg.attributes.position, uv = sg.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h);
      const pane = new THREE.Mesh(sg, winMat);
      pane.position.set(0, -h / 2, 0.01);
      g.add(pane);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archPath(w + 0.05, h + 0.02, 0, -h / 2, 0.03)), 48, 0.04, 8, false), doorMat));
      const sill = new THREE.Mesh(puffyBox(w + 0.2, 0.07, 0.12, 0.03, 4, 0.01), doorMat);
      sill.position.set(0, -h / 2 - 0.02, 0.05); g.add(sill);
      g.position.set(x, y, z); g.rotation.y = ry;
      house.add(g);
    };
    addWindow(-0.4, 0.62, zf - 0.01, 0);
    addWindow(W / 2 + 0.06, 0.6, -0.05, Math.PI / 2, 0.32, 0.4);
    addWindow(-W / 2 - 0.06, 0.6, 0.05, -Math.PI / 2, 0.32, 0.4);
    addWindow(0, H + 0.3, zf - 0.1, 0, 0.2, 0.24);
    // 第七轮：门和左窗之间一枝爬藤，从地面爬到屋檐，绿叶子加小白花
    {
      house.updateMatrixWorld(true);
      const rc = new THREE.Raycaster();
      const onWall = (x, y) => { rc.set(new THREE.Vector3(x, y, D), new THREE.Vector3(0, 0, -1)); const h = rc.intersectObject(body, false)[0]; return h ? h.point.clone() : new THREE.Vector3(x, y, D / 2 + 0.05); };
      const stemMat = fabricMat(S('knit', { color: 0x4e7a2c, dark: 0x1e3a10, period: 5, seed: 83, size: 64, repeat: 1 }), { sheen: 0.5, sheenColor: 0xc0e090 });
      const leafMat = fabricMat(S('linen', { color: 0x5f9a38, dark: 0x2f5a1a, period: 4, seed: 84, size: 128, repeat: 1 }), { sheen: 0.6, sheenColor: 0xd0f0a0, detail: 'felt', detailRep: 1 });
      const petMat = fabricMat(S('linen', { color: 0xf6f2e6, dark: 0xcfc6b0, period: 4, seed: 85, size: 128, repeat: 1, fuzz: 0 }), { sheen: 0.6, detail: 'felt', detailRep: 1 });
      const ctrMat = new THREE.MeshStandardMaterial({ color: 0xe8b830, roughness: 0.8 });
      const stems = [], leaves = [], pets = [], ctrs = [];
      const leafGeo = new THREE.SphereGeometry(1, 8, 6), petGeo = new THREE.SphereGeometry(1, 8, 5), ctrGeo = new THREE.SphereGeometry(1, 8, 6);
      const rnd = (i) => TEX.hash2(i, 31, 7);
      const vine = (x0, y0, y1, amp, ph, seed, path) => {
        const pts = [];
        if (path) for (const [x, y] of path) pts.push(onWall(x, y).add(new THREE.Vector3(0, 0, 0.03)));
        else for (let i = 0; i <= 14; i++) { const t = i / 14, y = y0 + (y1 - y0) * t; pts.push(onWall(x0 + amp * Math.sin(t * 5.5 + ph) + t * 0.05, y).add(new THREE.Vector3(0, 0, 0.025))); }
        const c = new THREE.CatmullRomCurve3(pts);
        stems.push({ geo: new THREE.TubeGeometry(c, 40, 0.014, 5, false), matrix: new THREE.Matrix4() });
        const NL = Math.round(c.getLength() / 0.034);
        for (let i = 0; i < NL; i++) {
          const t = 0.04 + (i / NL) * 0.94, p = c.getPointAt(t), tg = c.getTangentAt(t);
          const side = i % 2 ? 1 : -1, r1 = rnd(seed * 50 + i);
          const nrm = new THREE.Vector3(-tg.y, tg.x, 0).normalize();
          const off = nrm.multiplyScalar(side * (0.05 + 0.025 * r1)).add(new THREE.Vector3(0, 0, 0.015 + 0.01 * r1));
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, side * 0.35, side * (0.9 + 0.4 * r1) + Math.atan2(tg.x, tg.y)));
          leaves.push({ geo: leafGeo, matrix: new THREE.Matrix4().compose(p.clone().add(off), q, new THREE.Vector3(0.036 + 0.01 * r1, 0.064 + 0.015 * r1, 0.01)) });
          if (i % 3 === 1 || (i % 5 === 3)) { // 小白花：五片花瓣 + 黄心
            const fc = p.clone().add(new THREE.Vector3(-side * 0.045, 0.01, 0.03));
            for (let k = 0; k < 5; k++) {
              const a = (k / 5) * Math.PI * 2 + r1;
              const pq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a));
              pets.push({ geo: petGeo, matrix: new THREE.Matrix4().compose(fc.clone().add(new THREE.Vector3(Math.cos(a + Math.PI / 2) * -0.028, Math.sin(a + Math.PI / 2) * 0.028, 0)), pq, new THREE.Vector3(0.014, 0.03, 0.006)) });
            }
            ctrs.push({ geo: ctrGeo, matrix: new THREE.Matrix4().compose(fc.clone().add(new THREE.Vector3(0, 0, 0.008)), new THREE.Quaternion(), new THREE.Vector3(0.014, 0.014, 0.01)) });
          }
        }
      };
      vine(0.0, 0.05, H - 0.06, 0.045, 0.0, 1);
      vine(0.06, 0.25, H * 0.75, 0.035, 2.0, 2);
      vine(-0.06, 0.1, H * 0.6, 0.04, 4.0, 3);
      // 一枝从门框左上绕过门顶
      vine(0, 0, 0, 0, 0, 4, [[0.03, 0.55], [0.08, 0.72], [0.18, 0.82], [0.32, 0.86], [0.46, 0.83], [0.56, 0.74]]);
      for (const [list, m] of [[stems, stemMat], [leaves, leafMat], [pets, petMat], [ctrs, ctrMat]]) house.add(new THREE.Mesh(mergeGeos(list), m));
    }
    // 墙角和墙顶的针脚：沿着收进去的接缝
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (W / 2 - 0.035), z = sz * (D / 2 - 0.035);
      const n = new THREE.Vector3(sx, 0, sz).normalize();
      localStitch([new THREE.Vector3(x, 0.12, z), new THREE.Vector3(x, H / 2, z), new THREE.Vector3(x, H - 0.12, z)], n, 0.09, 0.055);
    }
    for (const sz of [-1, 1]) localStitch([new THREE.Vector3(-W / 2 + 0.12, H - 0.03, sz * (D / 2 + 0.01)), new THREE.Vector3(0, H - 0.03, sz * (D / 2 + 0.01)), new THREE.Vector3(W / 2 - 0.12, H - 0.03, sz * (D / 2 + 0.01))], new THREE.Vector3(0, 0.4, sz).normalize(), 0.09, 0.055);
    shadowAll(house);
    } // 程序化房子（glb 载入失败时的退路）结束
    const glow = new THREE.PointLight(0xffa548, HOUSE ? 2.6 : 5.0, 7, 1.4); // 烘焙版：墙上的暖光大半已经烘进贴图了
    glow.position.set(0.0, 0.7, D / 2 + 1.0);
    if (!SCENE_LM) { house.add(glow); warmLights.push(glow); } // 第十轮：窗户照在地上的暖光烘进了整场光照图，这盏实时灯不要了
    // 第九轮照概念图：房子放大、往左后挪，转过来让山墙（门那面）朝右前方
    house.scale.setScalar(1.62);
    place(house, -3.45, -3.0, 0.75, 0.05);
    house.updateMatrixWorld(true); WIN_W = new THREE.Vector3(0.0, 0.75, D / 2 + 0.05).applyMatrix4(house.matrixWorld); // 第十轮：湖面倒影里的窗户暖光
    flush(house);

    // 烟：两缕卷曲的毛线从烟囱里冒出来，越往上越细，轻轻摆
    house.updateMatrixWorld(true);
    const chimWorld = chimLocal.clone().applyMatrix4(house.matrixWorld);
    LANDMARKS.chimney = chimWorld.clone(); LANDMARKS.door = new THREE.Vector3(0.34, 0.37, D / 2 + 0.05).applyMatrix4(house.matrixWorld);
    const yarnMat = fabricMat(F.wool, { color: 0xd8d4cc, sheen: 0.8, sheenColor: 0xffffff, detail: 'felt', detailRep: 1.5, emissive: 0x24242c });
    const smoke = new THREE.Group(); smoke.position.copy(chimWorld); root.add(smoke);
    const strands = [];
    for (const [r0, turns, hgt, ph, rad] of [[0.07, 2.2, 1.5, 0, 0.055], [0.05, 1.6, 1.0, 2.2, 0.035]]) {
      const pts = [];
      for (let i = 0; i <= 60; i++) {
        const k = i / 60, a = ph + k * turns * Math.PI * 2;
        const rr = r0 + k * 0.22;
        pts.push(new THREE.Vector3(Math.cos(a) * rr + k * k * 0.35, k * hgt, Math.sin(a) * rr * 0.7 - k * 0.1));
      }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, rad, 10, false);
      // 往上越来越细
      const p = g.attributes.position, uv = g.attributes.uv, c = new THREE.CatmullRomCurve3(pts), v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        const t = uv.getX(i), cp = c.getPointAt(t);
        v.fromBufferAttribute(p, i).sub(cp).multiplyScalar(1 - 0.85 * t * t).add(cp);
        p.setXYZ(i, v.x, v.y, v.z);
        uv.setXY(i, t * 6, uv.getY(i));
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, yarnMat);
      smoke.add(m); strands.push(m);
      furOn(m, { length: 0.02, repeat: 0.5, layers: 4 });
    }
    updaters.push((t) => {
      smoke.rotation.y = Math.sin(t * 0.25) * 0.35;
      smoke.rotation.z = Math.sin(t * 0.4) * 0.06;
      strands.forEach((m, i) => { m.rotation.y = t * (0.12 + i * 0.05); });
    });
  }

  lap('house');
  // ---- 树：针织树干 + 很多个布团，按面料合并成几个网格 ----
  const tuftGeo = mobile ? pillowBall(5, 0.08, 0.9, 20, 14) : pillowBall(5, 0.08, 0.9, 26, 18);
  const leafFabrics = [F.gingham, F.tweed, F.moss, F.plaid, F.lime];
  const leafMats = leafFabrics.map((f, i) => fabricMat(f, { sheen: 0.25, sheenColor: 0xd8f0a0, rough: 1, detail: 'knots', detailRep: 1.6, detailK: 0.75, detailN: 1.4, color: [0xffffff, 0xffffff, 0xffffff, 0xf0f0e0, 0xffffff][i] }));
  function makeTree(x, z, scale, seed, nTufts = 20, pick = [0, 1, 2, 3, 4]) {
    const tree = new THREE.Group();
    const trunkPts = [new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(0.03, 0.5, 0), new THREE.Vector3(-0.04, 1.0, 0.02), new THREE.Vector3(0.02, 1.45, 0)];
    const trunkGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trunkPts), 24, 1, 12, false);
    {
      const p = trunkGeo.attributes.position, uvs = trunkGeo.attributes.uv, c = new THREE.CatmullRomCurve3(trunkPts), v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        const t = uvs.getX(i); const cp = c.getPointAt(t);
        v.fromBufferAttribute(p, i).sub(cp);
        const r = 0.16 * (1 - t * 0.45) + 0.14 * Math.max(0, 0.14 - t) / 0.14;
        v.multiplyScalar(r / (v.length() || 1)).add(cp);
        p.setXYZ(i, v.x, v.y, v.z);
        uvs.setXY(i, uvs.getY(i) * 2, t * 3);
      }
      trunkGeo.computeVertexNormals();
    }
    const barkMat = fabricMat(F.bark, { sheen: 0.6, sheenColor: 0xffb880, detail: 'knit', detailRep: 1.5 });
    tree.add(new THREE.Mesh(trunkGeo, barkMat));
    for (const [dx, dz, h] of [[0.45, 0.1, 0.95], [-0.38, -0.15, 1.1], [0.1, -0.4, 1.2]]) {
      const pts = [new THREE.Vector3(0, h - 0.25, 0), new THREE.Vector3(dx * 0.5, h, dz * 0.5), new THREE.Vector3(dx, h + 0.32, dz)];
      tree.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.055, 8, false), barkMat));
    }
    // 树冠：在一个扁椭球上撒小团（斐波那契分布），里面再塞几团把空隙填上
    const groups = pick.map(() => []);
    const C = new THREE.Vector3(0, 1.95, 0), RX = 0.78, RY = 0.62;
    for (let i = 0; i < nTufts; i++) {
      const inner = i >= nTufts - 5;
      const k = inner ? (i - (nTufts - 5) + 0.5) / 5 : (i + 0.5) / (nTufts - 5);
      const yy = inner ? 0.2 - k * 0.4 : 1 - k * 1.55; // 只铺上半部和腰部
      const rr = Math.sqrt(Math.max(0, 1 - yy * yy)), th = i * 2.39996 + seed;
      const s = inner ? 0.45 : 1;
      const p = new THREE.Vector3(Math.cos(th) * rr * RX * s, yy * RY * s, Math.sin(th) * rr * RX * s).add(C);
      const rad = (inner ? 0.4 : 0.19 + TEX.hash2(i, seed, 4) * 0.1);
      const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(TEX.hash2(i, seed, 5) * 0.6, TEX.hash2(i, seed, 6) * 6, 0)), new THREE.Vector3(rad, rad * 0.82, rad));
      const gi = Math.floor(TEX.hash2(i, seed, 7) * pick.length);
      groups[gi].push({ geo: tuftGeo, matrix: m });
      // 每团朝外的那面缝一圈针脚
      if (!inner) {
        const out = p.clone().sub(C).normalize();
        const t1 = new THREE.Vector3().crossVectors(out, UP).normalize(); if (t1.lengthSq() < 0.1) t1.set(1, 0, 0);
        const t2 = new THREE.Vector3().crossVectors(out, t1).normalize();
        const ring = [];
        for (let q = 0; q < 10; q++) {
          const a = (q / 10) * Math.PI * 2;
          ring.push(p.clone().addScaledVector(out, rad * 0.62).addScaledVector(t1, Math.cos(a) * rad * 0.72).addScaledVector(t2, Math.sin(a) * rad * 0.72 * 0.9));
        }
        if (TEX.hash2(i, seed, 9) > 0.72) local.push({ pts: ring, center: p.clone(), spacing: 0.06, dash: 0.036, closed: true });
      }
    }
    groups.forEach((list, gi) => {
      if (!list.length) return;
      const mesh = new THREE.Mesh(mergeGeos(list), leafMats[pick[gi]]);
      tree.add(mesh);
      furOn(mesh, { length: 0.055, repeat: 1.3, droop: 0.5, layers: mobile ? 5 : 9 });
    });
    tree.scale.setScalar(scale);
    shadowAll(tree);
    place(tree, x, z, seed);
    flush(tree);
    return tree;
  }
  // 第八轮：Blender 做的树（tools/blender/trees.py）：大布团积云树冠 + 粗毛线树干，烘了环境光遮蔽；载入失败用上面的程序化树
  function bakedTree(name, x, z, scale, rotY) {
    LANDMARKS[name] = new THREE.Vector3(x, groundY(x, z), z);
    const src = TREES.scene.getObjectByName(name);
    if (!src) return false;
    const tree = new THREE.Group();
    const node = src.clone(true);
    node.position.set(0, 0, 0);
    tree.add(node);
    node.traverse((o) => {
      if (!o.isMesh) return;
      const nm = o.material.name;
      o.material = TREE_MATS[nm] || TREE_MATS.moss;
      o.castShadow = true; o.receiveShadow = true;
    });
    tree.scale.setScalar(scale);
    place(tree, x, z, rotY);
    tree.updateMatrixWorld(true);
    const leafy = []; node.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.material !== TREE_MATS.bark) leafy.push(o); });
    for (const o of leafy) furOn(o, { length: 0.032, repeat: 1.8, droop: 0.4, layers: mobile ? 4 : 6 });
    let lines = [];
    try { lines = JSON.parse(node.userData.seams || src.userData.seams); } catch (e) { /* 没有针脚 */ }
    for (const ln of lines) {
      const p = ln.p, P = [], N = [];
      for (let i = 0; i + 5 < p.length; i += 6) { P.push(new THREE.Vector3(p[i], p[i + 1], p[i + 2])); N.push(new THREE.Vector3(p[i + 3], p[i + 4], p[i + 5])); }
      local.push({ pts: P, N, spacing: ln.c ? 0.06 : 0.08, dash: ln.c ? 0.036 : 0.05, closed: !!ln.c });
    }
    flush(tree);
    return true;
  }
  let TREE_MATS = null;
  if (TREES) {
    const B = TREES.bake;
    const mk = (f, i) => bakedMat(fabricMat(f, { sheen: 0.25, sheenColor: 0xd8f0a0, rough: 1, detail: 'knots', detailRep: 1.6, detailK: 0.75, detailN: 1.4, color: [0xffffff, 0xffffff, 0xffffff, 0xf0f0e0, 0xffffff][i] }), B, { aoK: 1, aoDirect: 0.6 });
    TREE_MATS = { gingham: mk(F.gingham, 0), tweed: mk(F.tweed, 1), moss: mk(F.moss, 2), plaid: mk(F.plaid, 3), lime: mk(F.lime, 4),
      bark: bakedMat(fabricMat(F.bark, { sheen: 0.6, sheenColor: 0xffb880, detail: 'knit', detailRep: 1.5 }), B, { aoK: 1, aoDirect: 0.5 }) };
  }
  // 第九轮照概念图重摆：中间那棵在房子右后方，左边那棵在左后角，右边那棵在右前方湖边；都放大一点
  if (!(TREES && bakedTree('treeA', -0.26, -3.3, 1.6, 1))) makeTree(-0.26, -3.3, 1.6, 1, mobile ? 26 : 34, [0, 1, 2, 4]);
  if (!(TREES && bakedTree('treeB', -5.4, -3.4, 1.35, 2))) makeTree(-5.4, -3.4, 1.35, 2, mobile ? 22 : 28, [2, 3, 1]);
  if (!(TREES && bakedTree('treeC', 4.55, 2.6, 1.5, 3))) makeTree(4.55, 2.6, 1.5, 3, mobile ? 22 : 28, [0, 4, 2, 1]);

  lap('trees');
  // ---- 灌木与石头 ----
  const bushMats = [leafMats[2], leafMats[1], leafMats[0]];
  const bush = (x, z, s, i) => {
    const g = new THREE.Group();
    [[0, 0.22, 0, 0.32], [0.3, 0.17, 0.05, 0.24], [-0.28, 0.16, 0.02, 0.25]].forEach(([bx, by, bz, br], k) => {
      const m = new THREE.Mesh(tuftGeo, bushMats[(i + k) % 3]);
      m.position.set(bx, by, bz); m.scale.setScalar(br); g.add(m);
      furOn(m, { length: 0.16, repeat: 0.45, droop: 0.5 });
    });
    g.scale.setScalar(s); shadowAll(g); place(g, x, z, i);
  };
  bush(-0.75, -1.95, 1, 0); bush(-5.5, 1.5, 1.2, 1); bush(-4.1, 2.5, 1.0, 2); bush(-2.95, 3.6, 0.85, 2); bush(3.3, 3.9, 0.9, 0); bush(0.7, 4.2, 0.8, 1); bush(-1.0, -3.2, 0.8, 1);
  // ---- 灯笼：弯钩灯柱 + 挂灯 ----
  const ironMat = fabricMat(F.iron, { sheen: 0.3, rough: 0.75 });
  let lampPM = null; // 摆件材质（buildProps 之前先建一份给路灯用）
  function bakedLantern(x, z, ry, k) {
    const ps = PROPS && PROPS.scene.getObjectByName('lampPost'), ls = PROPS && PROPS.scene.getObjectByName('lampLantern');
    if (!ps || !ls) return false;
    const B = PROPS.bake;
    if (!lampPM) lampPM = {
      wood: bakedMat(fabricMat(S('knit', { color: 0x8a5a34, dark: 0x45281a, period: 10, seed: 31, size: 256, repeat: 1 }), { sheen: 0.5, sheenColor: 0xffc890, detail: 'knit', detailRep: 1.4 }), B, { lmK: 1.6 }),
      woodDark: bakedMat(fabricMat(S('knit', { color: 0x6a4228, dark: 0x2e1a0e, period: 9, seed: 53, size: 256, repeat: 1 }), { sheen: 0.5, sheenColor: 0xffc890, detail: 'knit', detailRep: 1.4 }), B, { lmK: 1.6 }),
      iron: bakedMat(fabricMat(F.iron, { sheen: 0.3, rough: 0.75 }), B, { lmK: 1.6 }),
    };
    const g = new THREE.Group();
    const post = ps.clone(true), lan = ls.clone(true);
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xffd38a, emissive: new THREE.Color(0xffa040), emissiveIntensity: 6, roughness: 0.3 });
    for (const n of [post, lan]) n.traverse((o) => { if (o.isMesh) { const nm = o.material.name; o.material = nm === 'glass' ? glassMat : (lampPM[nm] || lampPM.wood); o.castShadow = nm !== 'glass'; o.receiveShadow = true; } });
    g.add(post, lan);
    const light = new THREE.PointLight(0xffa040, 3.2 * k, 5.5, 1.4); // 灯柱上的暖光已经烘进去了，实时这盏小一点，只管闪
    light.position.set(0.33, 0.78, 0);
    if (!SCENE_LM) { g.add(light); warmLights.push(light); } // 第十轮：地上的光池烘进了整场光照图，实时灯省掉
    place(g, x, z, ry);
    g.updateMatrixWorld(true); LANDMARKS['lamp' + (z > 0 ? 'Front' : 'House')] = new THREE.Vector3(0.33, 0.8, 0).applyMatrix4(g.matrixWorld);
    glbSeams(stitches, post, { spacing: 0.06, dash: 0.036 });
    const ph = x * 3.1;
    updaters.push((t) => {
      const f = 1 + 0.06 * Math.sin(t * 7.3 + ph) + 0.04 * Math.sin(t * 13.1 + 1 + ph);
      light.intensity = 3.2 * k * f; glassMat.emissiveIntensity = 6 * f;
      lan.rotation.z = Math.sin(t * 0.9 + ph) * 0.04;
    });
    return true;
  }
  function makeLantern(x, z, ry, k = 1) {
    if (bakedLantern(x, z, ry, k)) return;
    const g = new THREE.Group();
    const postPts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.7, 0), new THREE.Vector3(0.02, 1.05, 0), new THREE.Vector3(0.14, 1.2, 0), new THREE.Vector3(0.3, 1.13, 0), new THREE.Vector3(0.33, 1.02, 0)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(postPts), 40, 0.05, 10, false), fabricMat(F.bark, { sheen: 0.6, sheenColor: 0xffb880, detail: 'knit', detailRep: 1 })));
    const lamp = new THREE.Group();
    lamp.position.set(0.33, 0.8, 0);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.15), new THREE.MeshStandardMaterial({ color: 0xffd38a, emissive: new THREE.Color(0xffa040), emissiveIntensity: 6, roughness: 0.3 }));
    lamp.add(glass);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.03), ironMat); bar.position.set(sx * 0.08, 0, sz * 0.08); lamp.add(bar); }
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.1, 4), ironMat); cap.position.y = 0.15; cap.rotation.y = Math.PI / 4; lamp.add(cap);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.2), ironMat); base.position.y = -0.115; lamp.add(base);
    g.add(lamp);
    const light = new THREE.PointLight(0xffa040, 4.0 * k, 5.5, 1.4);
    light.position.set(0.33, 0.78, 0);
    g.add(light); warmLights.push(light);
    shadowAll(g); glass.castShadow = false;
    place(g, x, z, ry);
    const ph = x * 3.1;
    updaters.push((t) => {
      const f = 1 + 0.06 * Math.sin(t * 7.3 + ph) + 0.04 * Math.sin(t * 13.1 + 1 + ph);
      light.intensity = 4.0 * k * f; glass.material.emissiveIntensity = 6 * f;
      lamp.rotation.z = Math.sin(t * 0.9 + ph) * 0.03;
    });
  }
  makeLantern(1.63, 3.62, Math.PI, 1);
  makeLantern(0.15, -2.5, 0, 0.8);

  // ---- 星星穹顶、布月亮、毛毡小山（围着整张桌子，转到哪边都在）----
  // 第九轮：穹顶收小、做成扁的椭球，罩住布块和一圈小山就好——原来半径 12，小山和穹顶之间露出一圈深色桌面
  const DOME_R = 12, DX = GA + 2.4, DZ = GB + 2.4, DH = 9.5;
  let hillsRef = [], starsRef = null;
  {
    const sky = TEX.skyTexture(mobile ? 1024 : 2048, mobile ? 512 : 1024);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2).scale(DX, DH, DZ).translate(0, 0, ISLAND.cz),
      new THREE.MeshStandardMaterial({ map: sky.map, normalMap: sky.normalMap, roughness: 1, side: THREE.BackSide, emissive: 0xffffff, emissiveMap: sky.map, emissiveIntensity: 0.55 }));
    dome.name = 'skip';
    root.add(dome);
    // 远处一圈毛毡小山
    const hillGeo = pillowBall(7, 0.05, 1, 32, 16);
    // 小山沿底座外面一圈，比底座大两三格
    const hills = [];
    const hillMats = [fabricMat(F.hillA, { sheen: 0.6, sheenColor: 0x9fd0c0, detail: 'cotton', detailRep: 3, detailK: 0.4 }), fabricMat(F.hillB, { sheen: 0.6, sheenColor: 0xb0d890, detail: 'cotton', detailRep: 3, detailK: 0.4 })];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + TEX.hash2(i, 1, 30) * 0.2;
      const off = 0.5 + TEX.hash2(i, 2, 30) * 0.7, s = 1.6 + TEX.hash2(i, 3, 30) * 0.9;
      const m = new THREE.Mesh(hillGeo, hillMats[i % 2]); m.name = 'skip';
      { const [ex, ez] = islandEdge(a, 1), L = Math.hypot(ex, ez - ISLAND.cz); m.position.set(ex + ex / L * off, -0.15, ez + (ez - ISLAND.cz) / L * off); }
      m.scale.set(s * 1.6, 0.7 + TEX.hash2(i, 4, 30) * 0.6, s * 0.7);
      m.rotation.y = -Math.atan2(Math.sin(a) * GA, Math.cos(a) * GB) + Math.PI / 2;
      root.add(m); hills.push(m); hillsRef = hills;
      // 山顶一道针脚
      const top = [];
      for (let q = -6; q <= 6; q++) {
        const u = q / 7;
        m.updateMatrix();
        top.push(new THREE.Vector3(u, Math.sqrt(1 - u * u) * 0.98, 0).applyMatrix4(m.matrix));
      }
      const hs = new Stitches(); hs.along(top, (p) => p.clone().sub(m.position).normalize(), 0.16, 0.1, 0.01);
      const sm = hs.build(threadMat); root.add(sm); m.userData.st = sm;
    }
  }
  // 针绣的四角星：钉在穹顶内侧，金线、鼓一点，轻轻闪
  {
    const star = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 2, r = i % 2 === 0 ? 1 : 0.28;
      i === 0 ? star.moveTo(Math.cos(a) * r, Math.sin(a) * r) : star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    star.closePath();
    const sg = new THREE.ExtrudeGeometry(star, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 3, curveSegments: 1 });
    sg.center();
    const p = sg.attributes.position, uv = sg.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 0.5 + 0.5, p.getY(i) * 0.5 + 0.5);
    const starMat = fabricMat(F.gold, { sheen: 1, sheenColor: 0xfff0c0, rough: 0.55, emissive: 0xffc860, detail: 'cotton', detailRep: 2 });
    starMat.emissiveIntensity = 0.55;
    const list = [], twinkle = [];
    for (let i = 0; i < 22; i++) {
      const az = (i / 22) * Math.PI * 2 + TEX.hash2(i, 1, 90) * 0.25;
      const el = 0.32 + TEX.hash2(i, 2, 90) * 0.5;
      const pos = new THREE.Vector3(Math.cos(az) * Math.cos(el) * DX * 0.97, Math.sin(el) * DH * 0.97, Math.sin(az) * Math.cos(el) * DZ * 0.97 + ISLAND.cz);
      const y = pos.y;
      const s = 0.18 + TEX.hash2(i, 3, 90) * 0.22;
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, new THREE.Vector3(0, y * 0.6, 0), new THREE.Vector3(0, 1, 0)));
      q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, TEX.hash2(i, 4, 90) * 0.4)));
      list.push({ pos, matrix: new THREE.Matrix4().compose(pos, q, new THREE.Vector3(s, s, s * 0.6)) });
    }
    // 一个实例化网格；靠近镜头那半圈的星星每帧缩成 0（不然手机竖屏时会飘在布块前面）
    const stars = new THREE.InstancedMesh(sg, starMat, list.length);
    list.forEach((it, i) => stars.setMatrixAt(i, it.matrix));
    stars.userData.list = list; starsRef = stars;
    root.add(stars);
    updaters.push((t) => { starMat.emissiveIntensity = 0.5 + 0.12 * Math.sin(t * 1.7); });
  }
  // 月亮：挂在湖后面的一块布垫子，线吊在穹顶上
  // 第九轮：穹顶收小了，月亮挂到右后方穹顶里面，正好落在概念图里月亮的位置（同角度机位下）
  const moonPos = new THREE.Vector3(4.6, 2.55, -4.7);
  LANDMARKS.moon = moonPos.clone(); LANDMARKS.front = new THREE.Vector3(0, groundY(0, GB * 0.98), GB); LANDMARKS.left = new THREE.Vector3(-GA, groundY(-GA * 0.98, 0), 0);
  { const s0 = new THREE.Vector3(0.7, LAKE_Y + 0.2, -1.1), d = new THREE.Vector3(2.98, 0, -1.62).normalize(); LANDMARKS.dockNear = s0.clone().addScaledVector(d, 0.3); LANDMARKS.dockFar = s0.clone().addScaledVector(d, 3.2); }
  {
    const R = 1.15;
    const moonMat = fabricMat(F.moon, { sheen: 0.7, sheenColor: 0xfff6e0, emissive: 0xffe2a8, detail: 'cotton', detailRep: 2.5, detailK: 0.5, detailN: 0.8 });
    moonMat.emissiveMap = F.moon.map; moonMat.emissiveIntensity = 0.28;
    const T = 0.5;
    const moon = new THREE.Mesh(cushionDisc(R, T, 64), moonMat);
    moon.position.copy(moonPos);
    moon.lookAt(new THREE.Vector3(0, moonPos.y, 4));
    moon.name = 'skip';
    root.add(moon);
    const ring = [];
    moon.updateMatrix();
    const facing = new THREE.Vector3(0, moonPos.y, 4).sub(moonPos).normalize();
    // 外圈一道粗针脚（压在鼓边上），里面一圈细的绗缝线
    for (const [rr, zz, sp, da] of [[0.9, 0.2, 0.13, 0.085], [0.6, 0.31, 0.1, 0.06]]) {
      const ring = [];
      for (let q = 0; q < 48; q++) { const a = (q / 48) * Math.PI * 2; ring.push(new THREE.Vector3(Math.cos(a) * R * rr, Math.sin(a) * R * rr, zz).applyMatrix4(moon.matrix)); }
      stitches.along(ring, () => facing, sp, da, 0.01, true);
    }
    // 只照月亮自己的近光，让鼓边有明暗
    const mFront = new THREE.PointLight(0xfff0d0, 2.2, 3.2, 2);
    mFront.position.copy(moonPos).addScaledVector(facing, 1.5).add(new THREE.Vector3(-0.6, 0.9, 0));
    root.add(mFront);
    const TL = DH - moonPos.y - R;
    const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, TL, 4), new THREE.MeshBasicMaterial({ color: 0x8a8070 }));
    thread.position.set(moonPos.x, moonPos.y + R + TL / 2, moonPos.z);
    root.add(thread);
    // 月亮自己也发一点暖白光，照亮湖面这一侧
  }

  lap('lamps+sky');
  // ---- 摆件：菜园、栈桥、小白花、石头、小人和小狗 ----
  const props = buildProps({ root, place, groundY, stitches, F, fabricMat, furOn, updaters, mobile, tuftGeo, UP, shadowAll, S });

  lap('props');
  // ---- 针脚合成一个网格 ----
  const stitchMesh = stitches.build(threadMat);
  root.add(stitchMesh);
  const stitchCount = stitches.list.length;

  // ---- 灯光 ----
  scene.add(new THREE.HemisphereLight(0x7a7088, 0x6e4826, 0.9)); // 第六轮：天光少一点蓝
  const moon = new THREE.DirectionalLight(0xe6dcc8, 1.6); // 第六轮：月光偏暖的月白，奶白毛衣和小狗不再发蓝发灰
  moon.position.set(5.5, 10, -7.5);
  moon.castShadow = true;
  moon.shadow.mapSize.set(mobile ? (SCENE_LM ? 768 : 1024) : 2048, mobile ? (SCENE_LM ? 768 : 1024) : 2048); // 第十轮：地上的影子烘进去了，手机上实时影子只管小人，小一点
  const sc = moon.shadow.camera; sc.left = -7.5; sc.right = 7.5; sc.top = 7.5; sc.bottom = -7.5; sc.near = 1; sc.far = 30;
  moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.02; moon.shadow.radius = 4; moon.shadow.blurSamples = 10;
  scene.add(moon);
  if (SCENE_LM) {
    // 第十轮：台灯——画面左前方桌上一盏暖色聚光灯，和 scene_bake.py 里同一个位置；地面、布垫、桌面的那份已经烘进去了，
    // 这盏实时灯照的是房子、树、小人这些立着的东西（不投影子，影子在烘焙里）
    const lamp = new THREE.SpotLight(0xffb070, 175, 0, (33 * Math.PI) / 180, 0.8, 2);
    lamp.position.set(-8.5, 7.8, 7.5); lamp.target.position.set(0, 0, -0.5);
    scene.add(lamp, lamp.target);
  } else {
    const fill = new THREE.DirectionalLight(0xd09868, 0.55); // 第七轮：镜头这一侧的补光从灰紫换成暖琥珀，往家走的背影不再发灰发紫
    fill.position.set(-4, 3, 8);
    scene.add(fill);
  }

  // ---- 萤火虫 ----
  const FF = mobile ? 18 : 30;
  const ffGeo = new THREE.BufferGeometry();
  const ffPos = new Float32Array(FF * 3), ffSeed = new Float32Array(FF);
  for (let i = 0; i < FF; i++) ffSeed[i] = TEX.hash2(i, 9, 4) * 100;
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  ffGeo.setAttribute('seed', new THREE.BufferAttribute(ffSeed, 1));
  const ffMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
    vertexShader: `attribute float seed; attribute float boost; uniform float uTime; uniform float uScale; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0);
        vA = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.3 + fract(seed) * 1.7) + seed), 3.0);
        vA = min(2.5, vA + boost); gl_PointSize = uScale * (0.09 + 0.07 * vA) / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d);
        float core = smoothstep(0.12, 0.0, r); float halo = smoothstep(0.5, 0.0, r) * 0.35;
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.38) * (core * 5.0 + halo * 1.6) * vA, (core + halo) * vA); }`,
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.frustumCulled = false;
  root.add(fireflies);
  const ffHome = [];
  for (let i = 0; i < FF; i++) {
    const a = TEX.hash2(i, 1, 8) * Math.PI * 2, r = 0.25 + TEX.hash2(i, 2, 8) * 0.7;
    const x = Math.cos(a) * GA * r * 0.8, z = Math.sin(a) * GB * r * 0.8;
    ffHome.push([x, z, 0.35 + TEX.hash2(i, 3, 8) * 1.3]);
  }
  // 点一下：附近的萤火虫被吹散，亮一下，再慢慢飞回来
  const ffOff = new Float32Array(FF * 3), ffVel = new Float32Array(FF * 3), ffBoost = new Float32Array(FF);
  ffGeo.setAttribute('boost', new THREE.BufferAttribute(ffBoost, 1));
  let lastT = null;
  updaters.push((t) => {
    ffMat.uniforms.uTime.value = t;
    const dt = lastT == null ? 0 : Math.min(0.05, Math.max(0, t - lastT)); lastT = t;
    for (let i = 0; i < FF; i++) {
      const [x, z, h] = ffHome[i], s = ffSeed[i];
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k;
        ffVel[j] += -ffOff[j] * 1.2 * dt;
        ffVel[j] *= Math.exp(-1.6 * dt);
        ffOff[j] += ffVel[j] * dt;
      }
      ffBoost[i] *= Math.exp(-1.2 * dt);
      ffPos[i * 3] = x + Math.sin(t * 0.31 + s) * 0.5 + Math.sin(t * 0.73 + s * 2) * 0.2 + ffOff[i * 3];
      ffPos[i * 3 + 2] = z + Math.cos(t * 0.27 + s * 1.3) * 0.5 + ffOff[i * 3 + 2];
      ffPos[i * 3 + 1] = Math.max(groundY(x, z), LAKE_Y) + h + Math.sin(t * 0.6 + s * 3) * 0.18 + ffOff[i * 3 + 1];
    }
    ffGeo.attributes.position.needsUpdate = true;
    ffGeo.attributes.boost.needsUpdate = true;
  });
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.7), hit = new THREE.Vector3();
  function onTap(nx, ny, camera) {
    ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
    if (!ray.ray.intersectPlane(plane, hit)) return;
    for (let i = 0; i < FF; i++) {
      const dx = ffPos[i * 3] - hit.x, dy = ffPos[i * 3 + 1] - hit.y, dz = ffPos[i * 3 + 2] - hit.z;
      const d = Math.hypot(dx, dz);
      const R = 3.2;
      if (d > R) continue;
      const k = (1 - d / R) * 3.2 + 0.6;
      const inv = 1 / (d || 1);
      ffVel[i * 3] += dx * inv * k; ffVel[i * 3 + 2] += dz * inv * k; ffVel[i * 3 + 1] += 1.2 + Math.abs(dy) * 0.3 + (1 - d / R) * 1.5;
      ffBoost[i] = Math.min(1.5, ffBoost[i] + 1 - d / R);
    }
  }

  // 第十轮：湖面倒影里的三点暖光（两盏灯笼、房子的窗户）
  { const L = lakeMat.userData.U.uLamps.value; const a = LANDMARKS.lampFront, b = LANDMARKS.lampHouse; if (a) L[0].set(a.x, a.y, a.z, 1); if (b) L[1].set(b.x, b.y, b.z, 1.2); L[2].set(WIN_W.x, WIN_W.y, WIN_W.z, 0.9); }
  // 每帧：湖面倒影要知道月亮在视空间里的方向
  function beforeRender(camera) {
    lakeMat.userData.U.uMoonW.value.copy(moonPos);
    lakeMat.userData.U.uCamW.value.copy(camera.position);
    // 镜头在穹顶外面时，靠近镜头那半圈小山会挡在画面下方，藏起来
    const cx = camera.position.x, cz = camera.position.z;
    for (const h of hillsRef) h.userData.st.visible = h.visible = h.position.x * cx + h.position.z * cz < -0.3 * Math.hypot(cx, cz) * Math.hypot(h.position.x, h.position.z) || false;
    if (starsRef) {
      const Z = starsRef.userData.zero || (starsRef.userData.zero = new THREE.Matrix4().makeScale(0, 0, 0));
      starsRef.userData.list.forEach((it, i) => starsRef.setMatrixAt(i, it.pos.x * cx + it.pos.z * cz < 0.2 * Math.hypot(cx, cz) * Math.hypot(it.pos.x, it.pos.z) ? it.matrix : Z));
      starsRef.instanceMatrix.needsUpdate = true;
    }
  }

  // 第十轮：整场烘焙用——把静止的网格（世界坐标）倒出来给 Blender（tools/blender/scene_bake.py）。
  // 小人、小狗、影子贴片、穹顶、小山、月亮、实例化的东西（针脚、绒毛、草）都不要
  function dumpForBake() {
    const metas = [], chunks = []; let bytes = 0;
    const dyn = new Set(); for (const g of [props.pair, props.dog]) g && g.traverse((o) => dyn.add(o));
    root.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || dyn.has(o) || !o.visible) return;
      for (let q = o; q; q = q.parent) if (q.name === 'skip' || !q.visible) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (mat.transparent || mat.side === THREE.BackSide) return;
      const g = o.geometry, P = g.attributes.position; if (!P) return;
      const pos = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
      const idx = g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: P.count }, (_, i) => i);
      const e = mat.emissive ? mat.emissive.clone().multiplyScalar(mat.emissiveIntensity || 0) : null;
      const emit = e && Math.max(e.r, e.g, e.b) > 0.3 ? [e.r, e.g, e.b] : null;
      const c = mat.color || new THREE.Color(1, 1, 1);
      metas.push({ name: o.name || '', kind: ['ground', 'mat', 'table'].includes(o.name) ? o.name : emit ? 'emit' : 'occ', emit, col: [c.r, c.g, c.b], nv: P.count, ni: idx.length });
      chunks.push(new Uint8Array(pos.buffer), new Uint8Array(idx.buffer)); bytes += pos.byteLength + idx.byteLength;
    });
    const buf = new Uint8Array(bytes); let o = 0; for (const c of chunks) { buf.set(c, o); o += c.length; }
    window.__dumpBuf = buf;
    return JSON.stringify({ metas, bytes });
  }
  return { dumpForBake, scene, updaters, beforeRender, onTap, fireflies: ffMat, moon, warmLights, stitchCount, landmarks: LANDMARKS, timing: (lap('rest'), TIMING) };
}

// 盒式投影 UV：按每个三角面朝向选平面，适合重复的布纹
function boxUV(geo, scale = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) { geo.copy(g); }
  geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < 3; k++) { nx += n.getX(i + k); ny += n.getY(i + k); nz += n.getZ(i + k); }
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    for (let k = 0; k < 3; k++) {
      const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k);
      let u, v;
      if (ax >= ay && ax >= az) { u = z; v = y; } else if (ay >= az) { u = x; v = z; } else { u = x; v = y; }
      uv[(i + k) * 2] = u * scale; uv[(i + k) * 2 + 1] = v * scale;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
