// ---------------------------------------------------------------
// 场景：拼布地面（真位移的绗缝鼓包）、缎带湖、布房子、成团的布树、灯笼、
//       星星穹顶、布月亮、毛毡小山、萤火虫
// 世界尺度：底座是一块约 12.8×9.2 的椭圆拼布
// ---------------------------------------------------------------
const GA = 6.4, GB = 4.6, GT = 0.32; // 椭圆半轴、厚度
const LAKE_Y = GT * 0.62; // 湖面高度
let GROUND_LIFT = null; // 地面纹理里的绗缝鼓包高度

// 地面起伏（物件落地用；不含绗缝鼓包）
function groundY(x, z) {
  const r = Math.hypot(x / GA, z / GB);
  const edge = r < 0.93 ? 1 : Math.sqrt(Math.max(0, 1 - ((r - 0.93) / 0.07) ** 2));
  const hill = (cx, cz, rx, rz, hh) => hh * Math.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2));
  let y = GT;
  y += hill(-2.4, -1.5, 2.4, 1.7, 0.42) + hill(-4.2, 0.9, 1.4, 1.3, 0.3) + hill(-0.4, -3.0, 1.6, 0.9, 0.3) + hill(3.4, 2.4, 1.5, 1.0, 0.24) + hill(-2.0, 3.0, 1.3, 0.9, 0.2) + hill(1.4, 1.2, 1.0, 0.8, 0.12);
  y += 0.04 * Math.sin(x * 1.3 + 0.5) * Math.sin(z * 1.1);
  // 湖岸往下沉到湖底
  const lm = TEX.lakeMask(x, z);
  y = y * (1 - lm) + (LAKE_Y - 0.14) * lm;
  return y * edge;
}
// 网格用的高度：再加上绗缝鼓包
function groundSurfaceY(x, z) {
  const r = Math.hypot(x / GA, z / GB);
  const inner = r < 0.9 ? 1 : Math.max(0, 1 - (r - 0.9) / 0.06);
  return groundY(x, z) + (GROUND_LIFT ? GROUND_LIFT(x, z) * 0.075 * inner : 0);
}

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
  build(material) {
    const geo = new THREE.CapsuleGeometry(0.014, 1, 1, 5);
    geo.rotateZ(Math.PI / 2);
    geo.scale(1, 0.75, 1);
    const mesh = new THREE.InstancedMesh(geo, material, this.list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), basis = new THREE.Matrix4();
    const side = new THREE.Vector3(), up = new THREE.Vector3();
    this.list.forEach((st, i) => {
      side.crossVectors(st.n, st.dir).normalize();
      up.crossVectors(st.dir, side).normalize();
      basis.makeBasis(st.dir, up, side);
      q.setFromRotationMatrix(basis);
      s.set(st.len / 1.03, 1, 1);
      m.compose(st.pos, q, s);
      mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = false; mesh.receiveShadow = true;
    return mesh;
  }
}

function buildScene({ mobile }) {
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
      } else {
        const n = s.n.clone().applyMatrix3(nm).normalize();
        stitches.along(pts, () => n, s.spacing, s.dash, 0.004, s.closed);
      }
    }
    local = [];
  }

  // ---- 面料库 ----
  const S = TEX.swatch;
  const F = {
    wall: S('knit', { color: 0xe4d6b4, dark: 0xa89474, period: 9, seed: 2, size: 256, repeat: 2 }),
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
    moon: S('linen', { color: 0xf3e6c0, dark: 0xd2c094, period: 5, seed: 15, size: 256, repeat: 1 }),
    hillA: S('knit', { color: 0x2f5650, dark: 0x142a28, period: 10, seed: 16, size: 256, repeat: 3 }),
    hillB: S('tweed', { color: 0x3a6240, dark: 0x1a3322, alt: 0x7f9a60, period: 5, seed: 17, size: 256, repeat: 3 }),
    wool: TEX.woolTexture(),
  };
  const threadMat = new THREE.MeshPhysicalMaterial({ color: 0xf2e8cf, roughness: 0.7, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.4 });

  // ---- 木桌 ----
  const wood = TEX.woodTexture(512);
  const table = new THREE.Mesh(new THREE.CircleGeometry(26, 64), new THREE.MeshStandardMaterial({ map: wood.map, normalMap: wood.normalMap, roughness: 0.5 }));
  table.rotation.x = -Math.PI / 2; table.receiveShadow = true;
  root.add(table);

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
      const x = GA * r * Math.cos(phi), z = GB * r * Math.sin(phi);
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
    const mat = fabricMat(gtex, { sheen: 0.4, sheenColor: 0xa8c070, rough: 0.95, detail: 'cotton', detailRep: 70, detailK: 0.45, detailN: 0.5 });
    const ground = new THREE.Mesh(g, mat);
    ground.receiveShadow = true; ground.castShadow = true;
    root.add(ground);
    furOn(ground, { length: 0.022, repeat: 4.2, droop: 0.2, layers: mobile ? 3 : 4 });

    // 包边：格子布滚边，上沿一圈针脚
    const pts = [];
    for (let j = 0; j < 160; j++) { const a = (j / 160) * Math.PI * 2; pts.push(new THREE.Vector3(GA * 0.995 * Math.cos(a), GT * 0.5, GB * 0.995 * Math.sin(a))); }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 320, GT * 0.62, 14, true);
    const uvs = tube.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * 70, uvs.getY(i) * 1.0);
    const bindTex = { map: F.binding.map.clone(), normalMap: F.binding.normalMap.clone() };
    bindTex.map.needsUpdate = bindTex.normalMap.needsUpdate = true;
    const binding = new THREE.Mesh(tube, fabricMat(bindTex, { sheen: 0.9, sheenColor: 0xfff4d8, detail: 'cotton', detailRep: 3 }));
    binding.castShadow = true; binding.receiveShadow = true;
    root.add(binding);
    furOn(binding, { length: 0.03, repeat: 0.2 });
    const top = [];
    for (let j = 0; j < 220; j++) { const a = (j / 220) * Math.PI * 2; top.push(new THREE.Vector3(GA * 0.995 * Math.cos(a), GT * 1.1, GB * 0.995 * Math.sin(a))); }
    stitches.along(top, () => UP, 0.13, 0.08, 0.004, true);
  }

  // ---- 缎带湖面 ----
  let lakeMat;
  {
    const { cx, cz, rx, rz } = TEX.LAKE;
    const NX = mobile ? 90 : 140, NZ = mobile ? 70 : 110;
    const pos = [], uv = [], idx = [], keep = [];
    const x0 = cx - rx * 1.15, x1 = Math.min(GA, cx + rx * 1.15), z0 = Math.max(-GB, cz - rz * 1.15), z1 = cz + rz * 1.15;
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      let x = x0 + (x1 - x0) * (i / NX), z = z0 + (z1 - z0) * (j / NZ);
      // 落在底座外的点收回到边上，湖面贴着包边
      const r = Math.hypot(x / GA, z / GB);
      if (r > 0.975) { x *= 0.975 / r; z *= 0.975 / r; }
      pos.push(x, LAKE_Y, z); uv.push(x * 0.5, z * 0.5);
      keep.push(TEX.lakeMask(x, z) > 0.05 && r < 1.4);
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
  }

  const place = (obj, x, z, rotY = 0, sink = 0.02) => { obj.position.set(x, groundY(x, z) - sink, z); obj.rotation.y = rotY; root.add(obj); return obj; };
  const shadowAll = (o) => o.traverse((m) => { if (m.isMesh && !m.isInstancedMesh) { m.castShadow = true; m.receiveShadow = true; } });

  // ---- 布房子：塞了棉花的软盒子，边角圆、面鼓、接缝往里收 ----
  const warmLights = [];
  {
    const house = new THREE.Group();
    const W = 1.7, D = 1.35, H = 1.05, rise = 0.68;
    const wallMat = fabricMat(F.wall, { sheen: 0.6, sheenColor: 0xfff2d8, detail: 'knit', detailRep: 2.2, detailK: 0.5, detailN: 0.8 });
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
    for (const side of [-1, 1]) {
      const r = new THREE.Mesh(roofGeo, roofMat);
      r.rotation.z = -side * ang;
      const cx = side * (W / 4 + 0.03), cy = H + rise / 2 + 0.1;
      r.position.set(cx, cy, 0);
      house.add(r);
      furOn(r, { length: 0.025, repeat: 0.5 });
      const along = new THREE.Vector3(Math.cos(ang) * -side, Math.sin(ang), 0);
      const nUp = new THREE.Vector3(side * Math.sin(ang), Math.cos(ang), 0);
      // 屋顶上几道横向绗缝线 + 四周针脚
      for (const k of [-0.25, 0.08, 0.38]) {
        const c = new THREE.Vector3(cx, cy, 0).addScaledVector(along, k * slopeLen).addScaledVector(nUp, 0.17);
        localStitch([c.clone().setZ(-(D + 0.5) / 2 + 0.15), c.clone(), c.clone().setZ((D + 0.5) / 2 - 0.15)], nUp, 0.11, 0.065);
      }
      const e0 = new THREE.Vector3(cx, cy, 0).addScaledVector(along, -slopeLen / 2 + 0.1).addScaledVector(nUp, 0.13);
      localStitch([e0.clone().setZ(-(D + 0.5) / 2 + 0.1), e0.clone(), e0.clone().setZ((D + 0.5) / 2 - 0.1)], nUp);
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
    // 墙角和墙顶的针脚：沿着收进去的接缝
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (W / 2 - 0.035), z = sz * (D / 2 - 0.035);
      const n = new THREE.Vector3(sx, 0, sz).normalize();
      localStitch([new THREE.Vector3(x, 0.12, z), new THREE.Vector3(x, H / 2, z), new THREE.Vector3(x, H - 0.12, z)], n, 0.09, 0.055);
    }
    for (const sz of [-1, 1]) localStitch([new THREE.Vector3(-W / 2 + 0.12, H - 0.03, sz * (D / 2 + 0.01)), new THREE.Vector3(0, H - 0.03, sz * (D / 2 + 0.01)), new THREE.Vector3(W / 2 - 0.12, H - 0.03, sz * (D / 2 + 0.01))], new THREE.Vector3(0, 0.4, sz).normalize(), 0.09, 0.055);
    shadowAll(house);
    const glow = new THREE.PointLight(0xffa548, 5.0, 7, 1.4);
    glow.position.set(0.0, 0.7, D / 2 + 1.0);
    house.add(glow); warmLights.push(glow);
    const glow2 = new THREE.PointLight(0xffa548, 2.5, 5, 1.4);
    glow2.position.set(W / 2 + 0.9, 0.6, 0);
    house.add(glow2); warmLights.push(glow2);
    house.scale.setScalar(1.3);
    place(house, -2.45, -1.45, 0.28, 0.05);
    flush(house);

    // 烟：几团羊毛往上飘
    const smokeMat = new THREE.MeshStandardMaterial({ map: F.wool.map, normalMap: F.wool.normalMap, color: 0xeeeae2, emissive: new THREE.Color(0x3a3a44), roughness: 1, transparent: true, opacity: 0.9, depthWrite: false });
    const puffs = [];
    house.updateMatrixWorld(true);
    const chimWorld = new THREE.Vector3(-W * 0.27, H + rise * 0.78 + 0.48, -0.22).applyMatrix4(house.matrixWorld);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 2), smokeMat.clone());
      m.userData.phase = i / 9; root.add(m); puffs.push(m);
    }
    updaters.push((t) => {
      puffs.forEach((m) => {
        const k = (t * 0.09 + m.userData.phase) % 1;
        m.position.set(chimWorld.x + Math.sin(k * 5 + m.userData.phase * 9) * 0.12 + k * 0.35, chimWorld.y + k * 1.4, chimWorld.z - k * 0.2);
        m.scale.setScalar(0.7 + k * 1.8);
        m.material.opacity = 0.7 * Math.min(1, k * 6) * (1 - k) ** 1.5;
      });
    });
  }

  // ---- 树：针织树干 + 很多个布团，按面料合并成几个网格 ----
  const tuftGeo = mobile ? pillowBall(5, 0.08, 0.9, 20, 14) : pillowBall(5, 0.08, 0.9, 26, 18);
  const leafFabrics = [F.gingham, F.tweed, F.moss, F.plaid, F.lime];
  const leafMats = leafFabrics.map((f, i) => fabricMat(f, { sheen: 0.85, sheenColor: 0xd8f0a0, detail: 'felt', detailRep: 1.4, detailK: 0.5, detailN: 0.7, color: [0xffffff, 0xffffff, 0xffffff, 0xf0f0e0, 0xffffff][i] }));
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
      const inner = i >= nTufts - 4;
      const k = inner ? (i - (nTufts - 4) + 0.5) / 4 : (i + 0.5) / (nTufts - 4);
      const yy = inner ? 0.2 - k * 0.4 : 1 - k * 1.55; // 只铺上半部和腰部
      const rr = Math.sqrt(Math.max(0, 1 - yy * yy)), th = i * 2.39996 + seed;
      const s = inner ? 0.45 : 1;
      const p = new THREE.Vector3(Math.cos(th) * rr * RX * s, yy * RY * s, Math.sin(th) * rr * RX * s).add(C);
      const rad = (inner ? 0.42 : 0.26 + TEX.hash2(i, seed, 4) * 0.12);
      const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(TEX.hash2(i, seed, 5) * 0.6, TEX.hash2(i, seed, 6) * 6, 0)), new THREE.Vector3(rad, rad, rad));
      const gi = Math.floor(TEX.hash2(i, seed, 7) * pick.length);
      groups[gi].push({ geo: tuftGeo, matrix: m });
      // 每团朝外的那面缝一圈针脚
      if (!inner) {
        const out = p.clone().sub(C).normalize();
        const t1 = new THREE.Vector3().crossVectors(out, UP).normalize(); if (t1.lengthSq() < 0.1) t1.set(1, 0, 0);
        const t2 = new THREE.Vector3().crossVectors(out, t1).normalize();
        const ring = [];
        for (let q = 0; q < 14; q++) {
          const a = (q / 14) * Math.PI * 2;
          ring.push(p.clone().addScaledVector(out, rad * 0.62).addScaledVector(t1, Math.cos(a) * rad * 0.72).addScaledVector(t2, Math.sin(a) * rad * 0.72 * 0.9));
        }
        local.push({ pts: ring, center: p.clone(), spacing: 0.065, dash: 0.04, closed: true });
      }
    }
    groups.forEach((list, gi) => {
      if (!list.length) return;
      const mesh = new THREE.Mesh(mergeGeos(list), leafMats[pick[gi]]);
      tree.add(mesh);
      furOn(mesh, { length: 0.03, repeat: 1.0 });
    });
    tree.scale.setScalar(scale);
    shadowAll(tree);
    place(tree, x, z, seed);
    flush(tree);
    return tree;
  }
  makeTree(0.55, -2.55, 1.35, 1, mobile ? 18 : 22, [0, 1, 2, 4]);
  makeTree(-4.75, -0.9, 1.1, 2, mobile ? 14 : 18, [2, 3, 1]);
  makeTree(4.2, 2.0, 1.15, 3, mobile ? 14 : 18, [0, 4, 2, 1]);

  // ---- 灌木与石头 ----
  const bushMats = [leafMats[2], leafMats[1], leafMats[0]];
  const bush = (x, z, s, i) => {
    const g = new THREE.Group();
    [[0, 0.22, 0, 0.32], [0.3, 0.17, 0.05, 0.24], [-0.28, 0.16, 0.02, 0.25]].forEach(([bx, by, bz, br], k) => {
      const m = new THREE.Mesh(tuftGeo, bushMats[(i + k) % 3]);
      m.position.set(bx, by, bz); m.scale.setScalar(br); g.add(m);
      furOn(m, { length: 0.08, repeat: 0.35 });
    });
    g.scale.setScalar(s); shadowAll(g); place(g, x, z, i);
  };
  bush(-1.05, -0.55, 1, 0); bush(-3.9, -0.4, 1.1, 1); bush(-3.1, 1.3, 0.9, 2); bush(-3.8, 2.6, 1.0, 2); bush(2.4, 3.2, 0.9, 0); bush(-0.9, 3.9, 0.8, 1);
  const stoneTex = { map: F.stone.map.clone(), normalMap: F.stone.normalMap.clone() };
  stoneTex.map.repeat.set(3, 3); stoneTex.normalMap.repeat.set(3, 3); stoneTex.map.needsUpdate = stoneTex.normalMap.needsUpdate = true;
  const rockMat = fabricMat(stoneTex, { sheen: 0.4, sheenColor: 0xd0d0d0, color: 0xb8bcc4, detail: 'knit', detailRep: 1 });
  const rock = (x, z, s, ry) => {
    const m = new THREE.Mesh(tuftGeo, rockMat);
    m.scale.set(s * 1.25, s * 0.68, s); shadowAll(m); place(m, x, z, ry, 0.04);
    furOn(m, { length: 0.1, repeat: 0.3 });
  };
  // 沿湖岸摆一串石头，岸线就清楚了
  for (let i = 0; i < 9; i++) {
    const a = 2.2 + i * 0.27, { cx, cz, rx, rz } = TEX.LAKE;
    const x = cx + Math.cos(a) * rx * 0.97, z = cz + Math.sin(a) * rz * 0.97;
    if (Math.hypot(x / GA, z / GB) < 0.93) rock(x, z, 0.14 + TEX.hash2(i, 2, 3) * 0.12, i);
  }
  rock(1.6, 1.6, 0.24, 0.3); rock(-1.6, 3.0, 0.22, 2); rock(3.0, 3.2, 0.2, 1);

  // ---- 灯笼：弯钩灯柱 + 挂灯 ----
  const ironMat = fabricMat(F.iron, { sheen: 0.3, rough: 0.75 });
  function makeLantern(x, z, ry, k = 1) {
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
  makeLantern(0.75, 2.4, -0.4, 1);
  makeLantern(-0.35, -0.55, 0.6, 0.8);

  // ---- 星星穹顶、布月亮、毛毡小山（围着整张桌子，转到哪边都在）----
  const DOME_R = 12;
  let hillsRef = [];
  {
    const sky = TEX.skyTexture(mobile ? 1024 : 2048, mobile ? 512 : 1024);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(DOME_R, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: sky.map, normalMap: sky.normalMap, roughness: 1, side: THREE.BackSide, emissive: 0xffffff, emissiveMap: sky.map, emissiveIntensity: 0.55 }));
    root.add(dome);
    // 远处一圈毛毡小山
    const hillGeo = pillowBall(7, 0.05, 1, 32, 16);
    // 小山沿底座外面一圈，比底座大两三格
    const hills = [];
    const hillMats = [fabricMat(F.hillA, { sheen: 0.8, sheenColor: 0x9fd0c0, detail: 'felt', detailRep: 2 }), fabricMat(F.hillB, { sheen: 0.8, sheenColor: 0xb0d890, detail: 'felt', detailRep: 2 })];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + TEX.hash2(i, 1, 30) * 0.2;
      const off = 1.9 + TEX.hash2(i, 2, 30) * 0.8, s = 1.8 + TEX.hash2(i, 3, 30) * 1.0;
      const m = new THREE.Mesh(hillGeo, hillMats[i % 2]);
      m.position.set(Math.cos(a) * (GA + off), -0.15, Math.sin(a) * (GB + off));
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
  // 月亮：挂在湖后面的一块布垫子，线吊在穹顶上
  const moonPos = new THREE.Vector3(5.6, 2.3, -8.2);
  {
    const R = 1.15;
    const moonMat = fabricMat(F.moon, { sheen: 0.6, sheenColor: 0xffffff, emissive: 0xffe2a8, detail: 'felt', detailRep: 1.5, detailK: 0.4 });
    moonMat.emissiveMap = F.moon.map; moonMat.emissiveIntensity = 0.75;
    const moon = new THREE.Mesh(cushionDisc(R, 0.32, 56), moonMat);
    moon.position.copy(moonPos);
    moon.lookAt(new THREE.Vector3(0, moonPos.y, 4));
    root.add(moon);
    const ring = [];
    moon.updateMatrix();
    for (let q = 0; q < 40; q++) { const a = (q / 40) * Math.PI * 2; ring.push(new THREE.Vector3(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, 0.15).applyMatrix4(moon.matrix)); }
    stitches.along(ring, () => new THREE.Vector3(0, moonPos.y, 4).sub(moonPos).normalize(), 0.12, 0.075, 0.01, true);
    const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, DOME_R, 4), new THREE.MeshBasicMaterial({ color: 0x8a8070 }));
    thread.position.set(moonPos.x, moonPos.y + R + DOME_R / 2, moonPos.z);
    root.add(thread);
    // 月亮自己也发一点暖白光，照亮湖面这一侧
    const ml = new THREE.PointLight(0xffe6b0, 1.2, 10, 1.5);
    ml.position.copy(moonPos).add(new THREE.Vector3(-0.5, 0, 1.2));
    root.add(ml);
  }

  // ---- 针脚合成一个网格 ----
  const stitchMesh = stitches.build(threadMat);
  root.add(stitchMesh);
  const stitchCount = stitches.list.length;

  // ---- 灯光 ----
  scene.add(new THREE.HemisphereLight(0x5568a0, 0x6a4422, 0.85));
  const moon = new THREE.DirectionalLight(0xb0c0ff, 1.7);
  moon.position.set(5.5, 10, -7.5);
  moon.castShadow = true;
  moon.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  const sc = moon.shadow.camera; sc.left = -7.5; sc.right = 7.5; sc.top = 7.5; sc.bottom = -7.5; sc.near = 1; sc.far = 30;
  moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.02; moon.shadow.radius = 4; moon.shadow.blurSamples = 10;
  scene.add(moon);
  const fill = new THREE.DirectionalLight(0x6070b0, 0.5);
  fill.position.set(-4, 3, 8);
  scene.add(fill);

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
    vertexShader: `attribute float seed; uniform float uTime; uniform float uScale; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0);
        vA = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.3 + fract(seed) * 1.7) + seed), 3.0);
        gl_PointSize = uScale * (0.09 + 0.07 * vA) / -mv.z; gl_Position = projectionMatrix * mv; }`,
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
  updaters.push((t) => {
    ffMat.uniforms.uTime.value = t;
    for (let i = 0; i < FF; i++) {
      const [x, z, h] = ffHome[i], s = ffSeed[i];
      ffPos[i * 3] = x + Math.sin(t * 0.31 + s) * 0.5 + Math.sin(t * 0.73 + s * 2) * 0.2;
      ffPos[i * 3 + 2] = z + Math.cos(t * 0.27 + s * 1.3) * 0.5;
      ffPos[i * 3 + 1] = Math.max(groundY(x, z), LAKE_Y) + h + Math.sin(t * 0.6 + s * 3) * 0.18;
    }
    ffGeo.attributes.position.needsUpdate = true;
  });

  // 每帧：湖面倒影要知道月亮在视空间里的方向
  const lakeCenter = new THREE.Vector3(TEX.LAKE.cx, LAKE_Y, TEX.LAKE.cz);
  const moonDirW = moonPos.clone().sub(lakeCenter).normalize();
  function beforeRender(camera) {
    lakeMat.userData.U.uMoonDir.value.copy(moonDirW).transformDirection(camera.matrixWorldInverse);
    // 镜头在穹顶外面时，靠近镜头那半圈小山会挡在画面下方，藏起来
    const cx = camera.position.x, cz = camera.position.z;
    for (const h of hillsRef) h.userData.st.visible = h.visible = h.position.x * cx + h.position.z * cz < 0.35 * Math.hypot(cx, cz) * Math.hypot(h.position.x, h.position.z) || false;
  }

  return { scene, updaters, beforeRender, fireflies: ffMat, moon, warmLights, stitchCount };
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
