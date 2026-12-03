// ---------------------------------------------------------------
// 场景：拼布地面、布艺小屋、格子布树、灯笼、灌木、石头、萤火虫
// 世界尺度：地面是一块约 12×8.8 的椭圆拼布，高约 0.3
// ---------------------------------------------------------------
const GA = 6.0, GB = 4.4, GT = 0.32; // 椭圆半轴、厚度

// 地面起伏（所有物件都用这个函数落地）
function groundY(x, z) {
  const r = Math.hypot(x / GA, z / GB);
  const edge = r < 0.93 ? 1 : Math.sqrt(Math.max(0, 1 - ((r - 0.93) / 0.07) ** 2));
  // 小屋所在的后方高台 + 几个缓坡
  const hill = (cx, cz, rx, rz, hh) => hh * Math.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2));
  let y = GT;
  y += hill(-2.2, -1.6, 2.4, 1.6, 0.36) + hill(2.0, -2.2, 1.7, 1.2, 0.3) + hill(-3.5, 1.5, 1.3, 1.1, 0.26) + hill(3.4, 1.4, 1.4, 1.0, 0.22) + hill(-1.6, 3.2, 1.2, 0.8, 0.16) + hill(2.2, 3.0, 1.0, 0.7, 0.14);
  y += 0.04 * Math.sin(x * 1.3 + 0.5) * Math.sin(z * 1.1);
  return y * edge;
}

// ---- 几何工具 ----
// 圆角“鼓起来”的盒子：先圆角，再让每个面的中间往外鼓一点，像塞了棉花
function puffyBox(w, h, d, r = 0.06, seg = 10, puff = 0.03) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // 面中心鼓起：离各条棱越远越鼓
    const ex = 1 - Math.abs(v.x) / (w / 2), ey = 1 - Math.abs(v.y) / (h / 2), ez = 1 - Math.abs(v.z) / (d / 2);
    c.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    const n = v.clone().sub(c);
    const len = n.length() || 1;
    n.divideScalar(len);
    const ax = Math.abs(n.x) > 0.99 ? Math.min(ey, ez) : Math.abs(n.y) > 0.99 ? Math.min(ex, ez) : Math.abs(n.z) > 0.99 ? Math.min(ex, ey) : 0;
    v.copy(c).addScaledVector(n, r + puff * Math.sin(Math.PI * Math.min(1, ax * 1.0)) ** 0.6);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// 布缝的球：沿几条经线向里收，像几片布缝起来的球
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

// 布料材质：粗糙 + 绒面光泽（sheen）
function fabricMat(tex, { color = 0xffffff, sheen = 0.8, sheenColor = 0xffffff, rough = 0.92, normalScale = 1, emissive } = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color, map: tex.map, normalMap: tex.normalMap, roughness: rough, metalness: 0,
    sheen, sheenColor: new THREE.Color(sheenColor), sheenRoughness: 0.55,
  });
  m.normalScale.set(normalScale, normalScale);
  if (emissive) m.emissive = new THREE.Color(emissive);
  return m;
}

// ---- 3D 针脚：所有针脚收集起来，最后合成一个实例化网格 ----
class Stitches {
  constructor() { this.list = []; }
  // 在 a→b 方向上放一针，n 是所在表面的法线
  add(pos, dir, n, len = 0.075) { this.list.push({ pos: pos.clone(), dir: dir.clone().normalize(), n: n.clone().normalize(), len }); }
  // 沿一串点走：每 spacing 放一针，针长 dash
  along(points, normalFn, spacing = 0.12, dash = 0.07, lift = 0.012) {
    const curve = new THREE.CatmullRomCurve3(points);
    const L = curve.getLength(), n = Math.max(1, Math.floor(L / spacing));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const p = curve.getPointAt(t), d = curve.getTangentAt(t), nn = normalFn(p);
      this.add(p.addScaledVector(nn, lift), d, nn, dash);
    }
  }
  build(material) {
    const geo = new THREE.CapsuleGeometry(0.014, 1, 1, 5);
    geo.rotateZ(Math.PI / 2); // 沿 x 轴
    geo.scale(1, 0.75, 1); // 线是扁的，贴着布
    const mesh = new THREE.InstancedMesh(geo, material, this.list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), basis = new THREE.Matrix4();
    const side = new THREE.Vector3(), up = new THREE.Vector3();
    this.list.forEach((st, i) => {
      side.crossVectors(st.n, st.dir).normalize();
      up.crossVectors(st.dir, side).normalize();
      basis.makeBasis(st.dir, up, side);
      q.setFromRotationMatrix(basis);
      // 胶囊总长 = 1 + 2r，按针长缩放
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
  scene.background = new THREE.Color(0x07080f);
  const root = new THREE.Group();
  scene.add(root);
  const stitches = new Stitches();
  const UP = new THREE.Vector3(0, 1, 0);
  const updaters = [];
  let stitchesLocal = [];

  // ---- 面料库 ----
  const S = TEX.swatch;
  const F = {
    linen: S('linen', { color: 0xe2d4b2, dark: 0xb09e7a, period: 5, seed: 2, size: 256, repeat: 2 }),
    roof: S('knit', { color: 0x8a4f26, dark: 0x4a2611, period: 12, seed: 3, size: 256, repeat: 2 }),
    stone: S('knit', { color: 0x9a948a, dark: 0x57524b, period: 12, seed: 4, size: 256, repeat: 1 }),
    bark: S('knit', { color: 0x584638, dark: 0x2a2018, period: 11, seed: 5, size: 256, repeat: 1 }),
    door: S('knit', { color: 0x6a4428, dark: 0x352010, period: 10, seed: 6, size: 256, repeat: 1 }),
    gingham: S('gingham', { color: 0x46682c, alt: 0xe9e1c4, period: 4, check: 22, seed: 7, size: 256, repeat: 2 }),
    tweed: S('tweed', { color: 0x7a9438, dark: 0x2e4a1f, alt: 0xd6d483, period: 5, seed: 8, size: 256, repeat: 2 }),
    moss: S('knit', { color: 0x4d6e2c, dark: 0x22391a, period: 10, seed: 9, size: 256, repeat: 2 }),
    plaid: S('plaid', { color: 0x6f8f3a, dark: 0x2f4b22, alt: 0xe6dcb6, period: 4, check: 64, seed: 10, size: 256, repeat: 2 }),
    binding: S('gingham', { color: 0x3f5f26, alt: 0xe8dfc3, period: 4, check: 32, seed: 11, size: 256, repeat: 1 }),
    iron: S('linen', { color: 0x2c2420, dark: 0x120d0a, period: 4, seed: 12, size: 128, repeat: 1, fuzz: 0 }),
    wool: TEX.woolTexture(),
  };
  const threadMat = new THREE.MeshPhysicalMaterial({ color: 0xf2e8cf, roughness: 0.7, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.4 });

  // ---- 木桌 ----
  const wood = TEX.woodTexture(512);
  const table = new THREE.Mesh(new THREE.CircleGeometry(26, 64), new THREE.MeshStandardMaterial({ map: wood.map, normalMap: wood.normalMap, roughness: 0.5, color: 0xffffff }));
  table.rotation.x = -Math.PI / 2; table.receiveShadow = true;
  root.add(table);

  // ---- 拼布地面：极坐标网格的椭圆 ----
  const gtex = TEX.groundTexture(mobile ? 1536 : 2048);
  {
    const RINGS = mobile ? 60 : 90, SEG = mobile ? 128 : 180;
    const pos = [], uv = [], idx = [];
    const H2 = TEX.GROUND_HALF * 2;
    for (let i = 0; i <= RINGS; i++) {
      const r = (i / RINGS) ** 0.85; // 外圈更密，边缘才圆
      for (let j = 0; j <= SEG; j++) {
        const a = (j / SEG) * Math.PI * 2;
        const x = GA * r * Math.cos(a), z = GB * r * Math.sin(a);
        pos.push(x, groundY(x, z), z);
        uv.push(x / H2 + 0.5, 0.5 - z / H2);
      }
    }
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEG; j++) {
      const a = i * (SEG + 1) + j, b = a + SEG + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mat = fabricMat(gtex, { sheen: 0.4, sheenColor: 0xa8c070, rough: 0.95, normalScale: 1.0 });
    const ground = new THREE.Mesh(g, mat);
    ground.receiveShadow = true;
    root.add(ground);

    // 包边：沿椭圆边一圈格子布滚边，上面一圈针脚
    const pts = [];
    for (let j = 0; j < 160; j++) { const a = (j / 160) * Math.PI * 2; pts.push(new THREE.Vector3(GA * 0.995 * Math.cos(a), GT * 0.5, GB * 0.995 * Math.sin(a))); }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const tube = new THREE.TubeGeometry(curve, 320, GT * 0.62, 14, true);
    // 包边纹理沿管子方向重复
    const uvs = tube.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * 70, uvs.getY(i) * 1.0);
    const bindTex = { map: F.binding.map.clone(), normalMap: F.binding.normalMap.clone() };
    bindTex.map.needsUpdate = bindTex.normalMap.needsUpdate = true;
    const binding = new THREE.Mesh(tube, fabricMat(bindTex, { sheen: 0.9, sheenColor: 0xfff4d8 }));
    binding.castShadow = true; binding.receiveShadow = true;
    root.add(binding);
    const top = [];
    for (let j = 0; j <= 220; j++) { const a = (j / 220) * Math.PI * 2; top.push(new THREE.Vector3(GA * 0.995 * Math.cos(a), GT * 0.5 + GT * 0.6, GB * 0.995 * Math.sin(a))); }
    stitches.along(top, () => UP, 0.13, 0.08, 0.004);
  }

  // 让物件坐在地面上
  const place = (obj, x, z, rotY = 0, sink = 0.02) => { obj.position.set(x, groundY(x, z) - sink, z); obj.rotation.y = rotY; root.add(obj); return obj; };
  const shadowAll = (o) => o.traverse((m) => { if (m.isMesh && !m.isInstancedMesh) { m.castShadow = true; m.receiveShadow = true; } });

  // ---- 小屋 ----
  const warmLights = [];
  {
    const house = new THREE.Group();
    const W = 1.7, D = 1.3, H = 1.05, roofRise = 0.72;
    // 墙：五边形侧影挤出，带倒角 → 边缘软软的
    const shape = new THREE.Shape();
    shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(W / 2, H); shape.lineTo(0, H + roofRise * 0.98); shape.lineTo(-W / 2, H); shape.closePath();
    const wallGeo = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4, curveSegments: 4 });
    wallGeo.translate(0, 0, -D / 2);
    boxUV(wallGeo, 0.9);
    const walls = new THREE.Mesh(wallGeo, fabricMat(F.linen, { sheen: 0.6, sheenColor: 0xfff2d8 }));
    house.add(walls);
    // 屋顶：两片鼓鼓的针织布
    const slopeLen = Math.hypot(W / 2, roofRise) + 0.22;
    const roofGeo = puffyBox(slopeLen, 0.16, D + 0.42, 0.07, 12, 0.035);
    const roofMat = fabricMat(F.roof, { sheen: 0.7, sheenColor: 0xffc890 });
    const ang = Math.atan2(roofRise, W / 2);
    for (const side of [-1, 1]) {
      const r = new THREE.Mesh(roofGeo, roofMat);
      r.rotation.z = -side * ang;
      r.position.set(side * (W / 4 + 0.02), H + roofRise / 2 + 0.1, 0);
      house.add(r);
      // 屋檐边的针脚
      const cx = side * (W / 4 + 0.02), cy = H + roofRise / 2 + 0.1;
      const along = new THREE.Vector3(Math.cos(ang) * -side, Math.sin(ang), 0); // 沿坡向上
      const nUp = new THREE.Vector3(side * Math.sin(ang), Math.cos(ang), 0);
      for (const zEdge of [-(D + 0.42) / 2 + 0.07, (D + 0.42) / 2 - 0.07]) {
        const a = new THREE.Vector3(cx, cy, zEdge).addScaledVector(along, -slopeLen / 2 + 0.08).addScaledVector(nUp, 0.085);
        const b = new THREE.Vector3(cx, cy, zEdge).addScaledVector(along, slopeLen / 2 - 0.08).addScaledVector(nUp, 0.085);
        stitchesLocal.push({ pts: [a, a.clone().lerp(b, 0.5), b], n: nUp.clone() });
      }
      // 下檐
      const e0 = new THREE.Vector3(cx, cy, 0).addScaledVector(along, -slopeLen / 2 + 0.07).addScaledVector(nUp, 0.085);
      stitchesLocal.push({ pts: [e0.clone().setZ(-(D + 0.42) / 2 + 0.1), e0.clone(), e0.clone().setZ((D + 0.42) / 2 - 0.1)], n: nUp.clone() });
    }
    // 屋脊
    const ridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, D + 0.3, 4, 10).rotateX(Math.PI / 2), roofMat);
    ridge.position.set(0, H + roofRise + 0.13, 0);
    house.add(ridge);
    // 烟囱
    const chim = new THREE.Mesh(puffyBox(0.3, 0.62, 0.3, 0.05, 8, 0.02), fabricMat(F.stone, { sheen: 0.5 }));
    chim.position.set(-W * 0.26, H + roofRise * 0.75, -0.2);
    house.add(chim);
    const chimTop = new THREE.Mesh(puffyBox(0.38, 0.1, 0.38, 0.04, 6, 0.015), fabricMat(F.stone, { sheen: 0.5 }));
    chimTop.position.set(-W * 0.26, H + roofRise * 0.75 + 0.34, -0.2);
    house.add(chimTop);
    // 门：拱顶布片
    const door = new THREE.Shape();
    door.moveTo(-0.2, 0); door.lineTo(0.2, 0); door.lineTo(0.2, 0.5); door.absarc(0, 0.5, 0.2, 0, Math.PI, false); door.lineTo(-0.2, 0);
    const doorGeo = new THREE.ExtrudeGeometry(door, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3 });
    boxUV(doorGeo, 0.7);
    const doorM = new THREE.Mesh(doorGeo, fabricMat(F.door, { sheen: 0.6, sheenColor: 0xffb070 }));
    doorM.position.set(0.32, 0.02, D / 2 + 0.06);
    house.add(doorM);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd8b060, roughness: 0.4, metalness: 0.6 }));
    knob.position.set(0.44, 0.32, D / 2 + 0.14);
    house.add(knob);
    // 门的轮廓针脚
    {
      const pts = [];
      for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; pts.push(new THREE.Vector3(0.32 + Math.cos(a) * 0.17, 0.52 + Math.sin(a) * 0.17, D / 2 + 0.14)); }
      pts.unshift(new THREE.Vector3(0.49, 0.08, D / 2 + 0.14)); pts.push(new THREE.Vector3(0.15, 0.08, D / 2 + 0.14));
      stitchesLocal.push({ pts, n: new THREE.Vector3(0, 0, 1) });
    }
    // 门口台阶
    const step = new THREE.Mesh(puffyBox(0.55, 0.1, 0.28, 0.04, 6, 0.02), fabricMat(F.stone, { sheen: 0.5 }));
    step.position.set(0.32, 0.03, D / 2 + 0.2);
    house.add(step);
    // 窗：前墙一扇（门左边）、侧墙两扇
    const wtex = TEX.windowTexture();
    const winMat = new THREE.MeshStandardMaterial({ map: wtex, emissiveMap: wtex, emissive: new THREE.Color(0xffb35a), emissiveIntensity: 3.2, roughness: 0.6 });
    const frameMat = fabricMat(F.door, { sheen: 0.6, sheenColor: 0xffb070 });
    const addWindow = (x, y, z, ry, s = 0.36) => {
      const g = new THREE.Group();
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(s, s), winMat);
      pane.position.z = 0.012;
      g.add(pane);
      // 窗框：四根小布条
      const t = 0.06;
      for (const [w, h, px, py] of [[s + t * 2, t, 0, s / 2 + t / 2], [s + t * 2, t, 0, -s / 2 - t / 2], [t, s, s / 2 + t / 2, 0], [t, s, -s / 2 - t / 2, 0]]) {
        const f = new THREE.Mesh(puffyBox(w, h, 0.06, 0.025, 4, 0.01), frameMat);
        f.position.set(px, py, 0.02); g.add(f);
      }
      g.position.set(x, y, z); g.rotation.y = ry;
      house.add(g);
      return g;
    };
    addWindow(-0.38, 0.6, D / 2 + 0.06, 0);
    addWindow(W / 2 + 0.06, 0.6, -0.05, Math.PI / 2, 0.34);
    addWindow(-W / 2 - 0.06, 0.6, 0.05, -Math.PI / 2, 0.34);
    addWindow(0, H + 0.28, D / 2 + 0.06, 0, 0.22);
    // 墙角的竖向针脚
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (W / 2 + 0.035), z = sz * (D / 2 + 0.055);
      const n = new THREE.Vector3(sx, 0, sz).normalize();
      stitchesLocal.push({ pts: [new THREE.Vector3(x, 0.06, z), new THREE.Vector3(x, H / 2, z), new THREE.Vector3(x, H - 0.04, z)], n });
    }
    shadowAll(house);
    // 窗里透出来的暖光：一盏点光放在前窗外，一盏在门口
    const glow = new THREE.PointLight(0xffa548, 5.0, 7, 1.4);
    glow.position.set(0.0, 0.7, D / 2 + 1.0);
    house.add(glow); warmLights.push(glow);
    const glow2 = new THREE.PointLight(0xffa548, 2.5, 5, 1.4);
    glow2.position.set(W / 2 + 0.9, 0.6, 0);
    house.add(glow2); warmLights.push(glow2);

    house.scale.setScalar(1.3);
    place(house, -1.9, -1.55, 0.38, 0.06);
    flushStitches(house);

    // 烟：几团羊毛往上飘、变大、变淡
    const smokeMat = new THREE.MeshStandardMaterial({ map: F.wool.map, normalMap: F.wool.normalMap, color: 0xeeeae2, emissive: new THREE.Color(0x3a3a44), roughness: 1, transparent: true, opacity: 0.9, depthWrite: false });
    const puffs = [];
    house.updateMatrixWorld(true);
    const chimWorld = new THREE.Vector3(-W * 0.26, H + roofRise * 0.75 + 0.42, -0.2).applyMatrix4(house.matrixWorld);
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
        m.rotation.set(k * 2, k * 3, 0);
      });
    });
  }

  // 把物件局部坐标里收集的针脚转成世界坐标
  function flushStitches(obj) {
    obj.updateMatrixWorld(true);
    const nm = new THREE.Matrix3().getNormalMatrix(obj.matrixWorld);
    for (const s of stitchesLocal) {
      const pts = s.pts.map((p) => p.clone().applyMatrix4(obj.matrixWorld));
      const n = s.n.clone().applyMatrix3(nm).normalize();
      stitches.along(pts, () => n, 0.1, 0.06, 0.004);
    }
    stitchesLocal = [];
  }

  // ---- 树：针织树干 + 一簇布缝的球 ----
  const ballGeo = mobile ? pillowBall(6, 0.07, 0.86, 30, 18) : pillowBall(6, 0.07, 0.86);
  function makeTree(x, z, scale = 1, fabrics, seed = 1) {
    const tree = new THREE.Group();
    const trunkPts = [new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(0.03, 0.5, 0), new THREE.Vector3(-0.04, 1.0, 0.02), new THREE.Vector3(0.02, 1.4, 0)];
    const trunkGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trunkPts), 24, 1, 12, false);
    // 根部粗、上面细
    {
      const p = trunkGeo.attributes.position, uvs = trunkGeo.attributes.uv, c = new THREE.CatmullRomCurve3(trunkPts);
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        const t = uvs.getX(i); const cp = c.getPointAt(t);
        v.fromBufferAttribute(p, i).sub(cp);
        const r = 0.15 * (1 - t * 0.45) + 0.12 * Math.max(0, 0.12 - t) / 0.12;
        v.multiplyScalar(r / (v.length() || 1)).add(cp);
        p.setXYZ(i, v.x, v.y, v.z);
        uvs.setXY(i, uvs.getY(i) * 2, t * 3);
      }
      trunkGeo.computeVertexNormals();
    }
    const barkMat = fabricMat(F.bark, { sheen: 0.6, sheenColor: 0xffb880 });
    tree.add(new THREE.Mesh(trunkGeo, barkMat));
    // 两根枝
    for (const [dx, dz, h] of [[0.45, 0.1, 0.95], [-0.38, -0.15, 1.1]]) {
      const pts = [new THREE.Vector3(0, h - 0.25, 0), new THREE.Vector3(dx * 0.5, h, dz * 0.5), new THREE.Vector3(dx, h + 0.32, dz)];
      tree.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.055, 8, false), barkMat));
    }
    // 树冠：一簇球，大的在中间
    const balls = [[0, 1.8, 0, 0.5], [0.52, 1.52, 0.12, 0.4], [-0.5, 1.56, -0.04, 0.42], [0.12, 1.5, 0.52, 0.38], [-0.12, 1.5, -0.5, 0.4], [0.36, 2.12, -0.16, 0.36], [-0.32, 2.08, 0.2, 0.36], [0.42, 1.85, 0.42, 0.33], [-0.45, 1.88, -0.38, 0.33], [0.0, 2.38, 0.05, 0.3], [-0.4, 1.4, 0.4, 0.3]];
    balls.forEach(([bx, by, bz, br], i) => {
      const f = fabrics[(i + seed) % fabrics.length];
      const m = new THREE.Mesh(ballGeo, fabricMat(f, { sheen: 0.85, sheenColor: 0xd8f0a0 }));
      m.position.set(bx, by, bz); m.scale.setScalar(br);
      m.rotation.y = TEX.hash2(i, seed, 3) * 6;
      tree.add(m);
      // 沿收口的经线缝针脚（只缝朝外的几条）
      for (let k = 0; k < 6; k++) {
        const phi = (k / 6) * Math.PI * 2 + m.rotation.y * -1; // 跟着球转
        const pts = [];
        for (let j = 1; j < 10; j++) {
          const th = (j / 10) * Math.PI;
          const local = new THREE.Vector3(Math.sin(th) * Math.cos(phi), Math.cos(th) * 0.86, Math.sin(th) * Math.sin(phi)).multiplyScalar(0.955);
          pts.push(local.multiplyScalar(br).add(new THREE.Vector3(bx, by, bz)));
        }
        const c = new THREE.Vector3(bx, by, bz);
        stitchesLocal.push({ pts, n: null, center: c });
      }
    });
    tree.scale.setScalar(scale);
    shadowAll(tree);
    place(tree, x, z, seed);
    // 球面针脚：法线 = 离球心的方向
    tree.updateMatrixWorld(true);
    for (const s of stitchesLocal) {
      const pts = s.pts.map((p) => p.clone().applyMatrix4(tree.matrixWorld));
      const c = s.center.clone().applyMatrix4(tree.matrixWorld);
      stitches.along(pts, (p) => p.clone().sub(c).normalize(), 0.085 * scale, 0.05 * scale, 0.006);
    }
    stitchesLocal = [];
    return tree;
  }
  stitchesLocal = [];
  // 主角树：格子布；另外两棵小一点的陪衬
  makeTree(1.55, -1.9, 1.35, [F.gingham, F.tweed, F.plaid, F.moss], 1);
  makeTree(-4.2, -0.5, 1.05, [F.moss, F.gingham, F.tweed], 2);
  makeTree(4.1, 0.9, 1.0, [F.plaid, F.tweed, F.gingham], 3);

  // ---- 灌木与石头 ----
  const bushMats = [F.moss, F.tweed, F.gingham].map((f) => fabricMat(f, { sheen: 0.85, sheenColor: 0xd8f0a0 }));
  const stoneTex = { map: F.stone.map.clone(), normalMap: F.stone.normalMap.clone() };
  stoneTex.map.repeat.set(3, 3); stoneTex.normalMap.repeat.set(3, 3); stoneTex.map.needsUpdate = stoneTex.normalMap.needsUpdate = true;
  const stoneMat = fabricMat(stoneTex, { sheen: 0.4, sheenColor: 0xd0d0d0, color: 0xd8d2c8 });
  const bush = (x, z, s, i) => {
    const g = new THREE.Group();
    [[0, 0.22, 0, 0.32], [0.3, 0.17, 0.05, 0.24], [-0.28, 0.16, 0.02, 0.25]].forEach(([bx, by, bz, br], k) => {
      const m = new THREE.Mesh(ballGeo, bushMats[(i + k) % 3]);
      m.position.set(bx, by, bz); m.scale.setScalar(br); g.add(m);
    });
    g.scale.setScalar(s); shadowAll(g); place(g, x, z, i);
  };
  bush(-0.6, -1.05, 1, 0); bush(-3.3, -1.0, 1.1, 1); bush(-2.6, 0.7, 0.9, 2); bush(2.7, -0.6, 0.8, 1); bush(-3.6, 2.1, 1.0, 2); bush(2.6, 2.7, 0.9, 0);
  const rock = (x, z, s, ry) => {
    const m = new THREE.Mesh(ballGeo, stoneMat);
    m.scale.set(s * 1.2, s * 0.65, s); shadowAll(m); place(m, x, z, ry, 0.04);
  };
  rock(1.4, 0.6, 0.26, 0.3); rock(1.75, 0.85, 0.17, 1.2); rock(-1.5, 2.9, 0.24, 2); rock(3.2, -1.6, 0.22, 0.6); rock(-0.9, 3.7, 0.18, 1);

  // ---- 灯笼：弯钩灯柱 + 挂着的灯 ----
  let lantern;
  {
    const g = new THREE.Group();
    const postPts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.7, 0), new THREE.Vector3(0.02, 1.05, 0), new THREE.Vector3(0.14, 1.2, 0), new THREE.Vector3(0.3, 1.13, 0), new THREE.Vector3(0.33, 1.02, 0)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(postPts), 40, 0.045, 10, false), fabricMat(F.bark, { sheen: 0.6, sheenColor: 0xffb880 })));
    const ironMat = fabricMat(F.iron, { sheen: 0.3, rough: 0.75 });
    const lamp = new THREE.Group();
    lamp.position.set(0.33, 0.8, 0);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.15), new THREE.MeshStandardMaterial({ color: 0xffd38a, emissive: new THREE.Color(0xffa040), emissiveIntensity: 6, roughness: 0.3 }));
    lamp.add(glass);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.03), ironMat); bar.position.set(sx * 0.08, 0, sz * 0.08); lamp.add(bar);
    }
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.1, 4), ironMat); cap.position.y = 0.15; cap.rotation.y = Math.PI / 4; lamp.add(cap);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.2), ironMat); base.position.y = -0.115; lamp.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 12), ironMat); ring.position.y = 0.21; lamp.add(ring);
    g.add(lamp);
    const light = new THREE.PointLight(0xffa040, 4.0, 5.5, 1.4);
    light.position.set(0.33, 0.78, 0.0);
    g.add(light); warmLights.push(light);
    shadowAll(g);
    glass.castShadow = false;
    place(g, 0.95, 1.55, -0.4);
    lantern = { group: g, glass, light };
    updaters.push((t) => {
      const f = 1 + 0.06 * Math.sin(t * 7.3) + 0.04 * Math.sin(t * 13.1 + 1);
      light.intensity = 4.0 * f; glass.material.emissiveIntensity = 6 * f;
      lamp.rotation.z = Math.sin(t * 0.9) * 0.03;
    });
  }

  // ---- 针脚合成一个网格 ----
  const stitchMesh = stitches.build(threadMat);
  root.add(stitchMesh);
  const stitchCount = stitches.list.length;

  // ---- 灯光 ----
  const hemi = new THREE.HemisphereLight(0x5568a0, 0x6a4422, 0.9);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xa8baff, 1.6);
  moon.position.set(4.5, 10, -4.5);
  moon.castShadow = true;
  moon.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  const sc = moon.shadow.camera; sc.left = -7.5; sc.right = 7.5; sc.top = 7.5; sc.bottom = -7.5; sc.near = 1; sc.far = 30;
  moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.02; moon.shadow.radius = 5; moon.shadow.blurSamples = 10;
  scene.add(moon);
  // 一点从前方来的冷色补光，让暗面不至于死黑
  const fill = new THREE.DirectionalLight(0x6070b0, 0.5);
  fill.position.set(-4, 3, 8);
  scene.add(fill);

  // ---- 萤火虫 ----
  const FF = mobile ? 18 : 28;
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
      ffPos[i * 3 + 1] = groundY(x, z) + h + Math.sin(t * 0.6 + s * 3) * 0.18;
    }
    ffGeo.attributes.position.needsUpdate = true;
  });

  return { scene, updaters, fireflies: ffMat, moon, warmLights, lantern, stitchCount };
}

// 盒式投影的 UV：按每个三角面朝向选平面，适合重复的布纹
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
