// ---------------------------------------------------------------
// 摆件：菜园（栅栏、胡萝卜、卷心菜、番茄）、木栈桥、小白花、毛线石头、
//       两个牵手的小人和一只小狗（沿小路慢慢走）
// 都用 scene.js 里的工具（ctx）搭，面料是程序化布纹 + Codex 小样细节
// ---------------------------------------------------------------
function buildProps(ctx) {
  const { root, place, groundY, stitches, F, fabricMat, furOn, updaters, mobile, tuftGeo, UP, shadowAll, S } = ctx;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const mats = {
    wood: fabricMat(S('knit', { color: 0x8a5a34, dark: 0x45281a, period: 10, seed: 31, size: 256, repeat: 1 }), { sheen: 0.5, sheenColor: 0xffc890, detail: 'knit', detailRep: 1.4 }),
    soil: fabricMat(S('knit', { color: 0x4a3020, dark: 0x22150c, period: 9, seed: 32, size: 256, repeat: 2 }), { sheen: 0.3, detail: 'knots', detailRep: 2 }),
    carrot: fabricMat(S('knit', { color: 0xe07a2a, dark: 0x9a4410, period: 8, seed: 33, size: 128, repeat: 1 }), { sheen: 0.5, sheenColor: 0xffc080, detail: 'knit', detailRep: 1 }),
    leaf: fabricMat(S('linen', { color: 0x5f9a38, dark: 0x2f5a1a, period: 4, seed: 34, size: 128, repeat: 1 }), { sheen: 0.6, sheenColor: 0xd0f0a0, detail: 'felt', detailRep: 1 }),
    cabbage: fabricMat(S('knit', { color: 0xb8d08a, dark: 0x6f8f44, period: 8, seed: 35, size: 128, repeat: 2 }), { sheen: 0.6, sheenColor: 0xf0ffd0, detail: 'knots', detailRep: 1 }),
    tomato: fabricMat(S('linen', { color: 0xd2382a, dark: 0x7a160c, period: 4, seed: 36, size: 128, repeat: 1 }), { sheen: 0.7, sheenColor: 0xffb0a0, detail: 'felt', detailRep: 1 }),
    petal: fabricMat(S('linen', { color: 0xf6f2e6, dark: 0xcfc6b0, period: 4, seed: 37, size: 128, repeat: 1, fuzz: 0 }), { sheen: 0.6, detail: 'felt', detailRep: 1 }),
    yellow: fabricMat(S('knit', { color: 0xe8b830, dark: 0x9a6a10, period: 6, seed: 38, size: 128, repeat: 1 }), { sheen: 0.5, detail: 'knots', detailRep: 1 }),
    stem: fabricMat(S('linen', { color: 0x4e7a2c, dark: 0x24401a, period: 4, seed: 39, size: 128, repeat: 1, fuzz: 0 }), { sheen: 0.3 }),
    rock: fabricMat(S('knit', { color: 0x8c8880, dark: 0x45423c, period: 10, seed: 40, size: 256, repeat: 3 }), { sheen: 0.15, sheenColor: 0xc0c4d0, detail: 'knit', detailRep: 1.5, detailK: 0.6 }),
    skin: fabricMat(S('tweed', { color: 0xf2cba8, dark: 0xe0b08c, alt: 0xf6d8bc, period: 2, seed: 41, size: 128, repeat: 1, fuzz: 0, normal: 0.25 }), { sheen: 0.8, sheenColor: 0xfff0e4, detail: 'felt', detailRep: 2, detailK: 0.25, detailN: 0.3 }),
    sweater: fabricMat(S('knit', { color: 0xeee2c4, dark: 0xb0a07c, period: 9, seed: 42, size: 256, repeat: 2 }), { sheen: 0.6, sheenColor: 0xfff6e0, detail: 'knit', detailRep: 1.2 }),
    scarf: fabricMat(S('knit', { color: 0xc42a22, dark: 0x6a0e0a, period: 8, seed: 43, size: 128, repeat: 2 }), { sheen: 0.6, sheenColor: 0xff9080, detail: 'knit', detailRep: 1 }),
    hair: fabricMat(S('knit', { color: 0x9a6236, dark: 0x4a2810, period: 7, seed: 44, size: 128, repeat: 3 }), { sheen: 0.5, sheenColor: 0xffb070, detail: 'knots', detailRep: 1 }),
    pants: fabricMat(S('knit', { color: 0x5a3a26, dark: 0x2a180e, period: 8, seed: 45, size: 128, repeat: 2 }), { sheen: 0.4, detail: 'knit', detailRep: 1 }),
    coat: fabricMat(S('linen', { color: 0xd88a8c, dark: 0x8e4a50, period: 5, seed: 46, size: 256, repeat: 2 }), { sheen: 0.8, sheenColor: 0xffd0d4, detail: 'felt', detailRep: 1.2 }),
    beanie: fabricMat(S('knit', { color: 0xefe4cc, dark: 0xb4a684, period: 9, seed: 47, size: 128, repeat: 3 }), { sheen: 0.6, sheenColor: 0xfff6e0, detail: 'knit', detailRep: 1 }),
    dog: fabricMat(S('tweed', { color: 0xf2e8d6, dark: 0xdcceb4, alt: 0xfbf6ea, period: 2, seed: 48, size: 128, repeat: 2, normal: 0.3 }), { sheen: 0.9, sheenColor: 0xffffff, detail: 'felt', detailRep: 2, detailK: 0.3, detailN: 0.35 }),
    dogBrown: fabricMat(S('tweed', { color: 0xa0603a, dark: 0x7a4422, alt: 0xb8784a, period: 2, seed: 49, size: 128, repeat: 2, normal: 0.3 }), { sheen: 0.8, sheenColor: 0xffc890, detail: 'felt', detailRep: 2, detailK: 0.3, detailN: 0.35 }),
    black: new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.35 }),
    cheek: new THREE.MeshStandardMaterial({ color: 0xe87a7a, roughness: 0.9, transparent: true, opacity: 0.75 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xffd38a, emissive: new THREE.Color(0xffa040), emissiveIntensity: 6, roughness: 0.3 }),
    iron: fabricMat(S('linen', { color: 0x3a2a20, dark: 0x1a120c, period: 4, seed: 50, size: 128, repeat: 1, fuzz: 0 }), { sheen: 0.3, rough: 0.7 }),
  };
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
  const ball = (r, sx = 1, sy = 1, sz = 1, seg = 16) => new THREE.SphereGeometry(r, seg, Math.max(8, seg * 0.7)).scale(sx, sy, sz);
  const cap = (r, len, seg = 10) => new THREE.CapsuleGeometry(r, len, 4, seg);
  // X 形针脚：两针交叉
  const xStitch = (c, n, size = 0.06) => {
    const t1 = new THREE.Vector3().crossVectors(n, UP); if (t1.lengthSq() < 0.01) t1.set(1, 0, 0); t1.normalize();
    const t2 = new THREE.Vector3().crossVectors(t1, n).normalize();
    const d1 = t1.clone().add(t2).normalize(), d2 = t1.clone().sub(t2).normalize();
    stitches.add(c.clone().addScaledVector(n, 0.012), d1, n, size);
    stitches.add(c.clone().addScaledVector(n, 0.014), d2, n, size);
  };
  // 合并一批“几何体 + 矩阵”成一个网格
  const merged = (list, mat) => { const m = new THREE.Mesh(mergeGeos(list), mat); m.castShadow = true; m.receiveShadow = true; root.add(m); return m; };
  const M4 = (pos, rot = [0, 0, 0], scl = [1, 1, 1]) => new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scl));

  // ---- 第八轮：Blender 做的摆件（tools/blender/props.py），烘了环境光遮蔽；没有就走下面原来的程序化版本 ----
  const PB = PROPS && PROPS.bake;
  // 摆件材质单独建一份（原来那份还给小花、小人的灯笼这些没有第二套 UV 的东西用，不能贴烘焙图）
  const PM = PROPS ? {
    soil: fabricMat(S('knit', { color: 0x4a3020, dark: 0x22150c, period: 9, seed: 32, size: 256, repeat: 2 }), { sheen: 0.3, detail: 'knots', detailRep: 2 }),
    soilRow: fabricMat(S('knit', { color: 0x5c3a22, dark: 0x26160c, period: 7, seed: 51, size: 256, repeat: 1 }), { sheen: 0.3, detail: 'knots', detailRep: 1.5 }),
    carrot: fabricMat(S('knit', { color: 0xe07a2a, dark: 0x9a4410, period: 8, seed: 33, size: 128, repeat: 1 }), { sheen: 0.5, sheenColor: 0xffc080, detail: 'knit', detailRep: 1 }),
    leaf: fabricMat(S('linen', { color: 0x5f9a38, dark: 0x2f5a1a, period: 4, seed: 34, size: 128, repeat: 1 }), { sheen: 0.6, sheenColor: 0xd0f0a0, detail: 'felt', detailRep: 1 }),
    cabbage: fabricMat(S('knit', { color: 0xb8d08a, dark: 0x6f8f44, period: 8, seed: 35, size: 128, repeat: 2 }), { sheen: 0.6, sheenColor: 0xf0ffd0, detail: 'knots', detailRep: 1 }),
    cabbageLeaf: fabricMat(S('knit', { color: 0x8fb060, dark: 0x4f7030, period: 8, seed: 52, size: 128, repeat: 2 }), { sheen: 0.6, sheenColor: 0xf0ffd0, detail: 'knots', detailRep: 1 }),
    tomato: fabricMat(S('linen', { color: 0xd2382a, dark: 0x7a160c, period: 4, seed: 36, size: 128, repeat: 1 }), { sheen: 0.7, sheenColor: 0xffb0a0, detail: 'felt', detailRep: 1 }),
    stem: fabricMat(S('linen', { color: 0x4e7a2c, dark: 0x24401a, period: 4, seed: 39, size: 128, repeat: 1, fuzz: 0 }), { sheen: 0.3 }),
    wood: fabricMat(S('knit', { color: 0x8a5a34, dark: 0x45281a, period: 10, seed: 31, size: 256, repeat: 1 }), { sheen: 0.5, sheenColor: 0xffc890, detail: 'knit', detailRep: 1.4 }),
    woodDark: fabricMat(S('knit', { color: 0x6a4228, dark: 0x2e1a0e, period: 9, seed: 53, size: 256, repeat: 1 }), { sheen: 0.5, sheenColor: 0xffc890, detail: 'knit', detailRep: 1.4 }),
    rock: fabricMat(S('knit', { color: 0x8c93a0, dark: 0x464c58, period: 10, seed: 40, size: 256, repeat: 3 }), { sheen: 0.3, sheenColor: 0xc8d0e0, detail: 'knit', detailRep: 1.5, detailK: 0.6 }), // 第九轮：冷一点的蓝灰，像概念图
  } : null;
  if (PM) for (const m of Object.values(PM)) bakedMat(m, PB);
  // 从 props.glb 取一个节点：换材质、开阴影，返回克隆
  const takeProp = (name) => {
    const src = PROPS && PROPS.scene.getObjectByName(name);
    if (!src) return null;
    const n = src.clone(true);
    n.traverse((o) => { if (o.isMesh) { const k = o.material.name; o.material = PM[k] || PM.wood; o.castShadow = true; o.receiveShadow = true; } });
    return n;
  };
  ctx.takeProp = takeProp; ctx.PM = PM;
  // ---------- 菜园 ----------
  const gardenNode = takeProp('garden');
  if (gardenNode) {
    const g = new THREE.Group();
    gardenNode.position.set(0, 0, 0); gardenNode.rotation.set(0, 0, 0);
    g.add(gardenNode);
    g.scale.setScalar(1.45);
    place(g, -4.5, -0.4, 0.47, 0.03);
    g.updateMatrixWorld(true);
    const furry = []; gardenNode.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && (o.material === PM.cabbage || o.material === PM.soilRow)) furry.push(o); });
    for (const o of furry) furOn(o, { length: o.material === PM.cabbage ? 0.012 : 0.018, repeat: 0.8, layers: 3 });
    glbSeams(stitches, gardenNode, { spacing: 0.06, dash: 0.036 });
  }
  if (!gardenNode) {
    const g = new THREE.Group();
    const GW = 2.0, GD = 1.3;
    const bed = mesh(puffyBox(GW, 0.16, GD, 0.07, 10, 0.035), mats.soil, 0, 0.06, 0);
    g.add(bed);
    furOn(bed, { length: 0.02, repeat: 0.6 });
    // 三道垄
    for (let r = 0; r < 3; r++) g.add(mesh(cap(0.08, GW - 0.35, 8).rotateZ(Math.PI / 2), mats.soil, 0, 0.15, -0.4 + r * 0.4));
    const items = { carrot: [], top: [], cab: [], cabLeaf: [], tom: [], tomLeaf: [], stem: [] };
    const carrotGeo = new THREE.ConeGeometry(0.06, 0.2, 10).rotateX(Math.PI); // 尖朝下
    const bladeGeo = new THREE.ConeGeometry(0.018, 0.16, 5);
    for (let i = 0; i < 6; i++) {
      const x = -GW / 2 + 0.25 + i * 0.3, z = -0.4;
      items.carrot.push({ geo: carrotGeo, matrix: M4(V3(x, 0.22, z), [0.15 * Math.sin(i), 0, 0.1 * Math.cos(i * 2)]) });
      for (let k = 0; k < 3; k++) items.top.push({ geo: bladeGeo, matrix: M4(V3(x + (k - 1) * 0.025, 0.38, z), [(k - 1) * 0.35, 0, (k - 1) * 0.3]) });
    }
    const cabGeo = pillowBall(5, 0.12, 0.85, 18, 12);
    const cabLeafGeo = ball(1, 1, 0.35, 1, 12);
    for (let i = 0; i < 5; i++) {
      const x = -GW / 2 + 0.28 + i * 0.36, z = 0.0;
      items.cab.push({ geo: cabGeo, matrix: M4(V3(x, 0.26, z), [0, i, 0], [0.12, 0.12, 0.12]) });
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + i;
        items.cabLeaf.push({ geo: cabLeafGeo, matrix: M4(V3(x + Math.cos(a) * 0.11, 0.24, z + Math.sin(a) * 0.11), [Math.sin(a) * 0.6, -a, -Math.cos(a) * 0.6], [0.11, 0.11, 0.09]) });
      }
    }
    const tomGeo = ball(0.055, 1, 0.9, 1, 12);
    for (let i = 0; i < 4; i++) {
      const x = -GW / 2 + 0.3 + i * 0.46, z = 0.4;
      items.stem.push({ geo: new THREE.CylinderGeometry(0.014, 0.018, 0.42, 6), matrix: M4(V3(x, 0.38, z)) });
      for (let k = 0; k < 4; k++) {
        const a = k * 1.7 + i;
        items.tom.push({ geo: tomGeo, matrix: M4(V3(x + Math.cos(a) * 0.07, 0.3 + k * 0.07, z + Math.sin(a) * 0.07)) });
        items.tomLeaf.push({ geo: cabLeafGeo, matrix: M4(V3(x - Math.cos(a) * 0.07, 0.34 + k * 0.07, z - Math.sin(a) * 0.07), [0.4, a, 0.3], [0.06, 0.06, 0.035]) });
      }
    }
    const mk = (list, mat) => { const m = new THREE.Mesh(mergeGeos(list), mat); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    mk(items.carrot, mats.carrot); mk(items.top.concat(items.tomLeaf), mats.leaf); furOn(mk(items.cab.concat(items.cabLeaf), mats.cabbage), { length: 0.012, repeat: 0.8, layers: 3 });
    mk(items.tom, mats.tomato); mk(items.stem, mats.stem);
    // 栅栏：后、左、右三面，前面开口；柱子上缝 X
    const posts = [];
    const fence = (ax, az, bx, bz, n) => { for (let i = 0; i <= n; i++) posts.push([ax + (bx - ax) * (i / n), az + (bz - az) * (i / n)]); return [[ax, az], [bx, bz]]; };
    const segs = [fence(-GW / 2 - 0.08, GD / 2 + 0.06, -GW / 2 - 0.08, -GD / 2 - 0.08, 3), fence(-GW / 2 - 0.08, -GD / 2 - 0.08, GW / 2 + 0.08, -GD / 2 - 0.08, 5), fence(GW / 2 + 0.08, -GD / 2 - 0.08, GW / 2 + 0.08, GD / 2 + 0.06, 3), fence(-GW / 2 - 0.08, GD / 2 + 0.06, -0.35, GD / 2 + 0.06, 2), fence(0.35, GD / 2 + 0.06, GW / 2 + 0.08, GD / 2 + 0.06, 2)];
    const postGeo = puffyBox(0.1, 0.46, 0.1, 0.035, 4, 0.012);
    const postList = [], railList = [];
    const seen = new Set();
    for (const [x, z] of posts) { const k = x.toFixed(2) + z.toFixed(2); if (seen.has(k)) continue; seen.add(k); postList.push({ geo: postGeo, matrix: M4(V3(x, 0.24, z)) }); }
    for (const [[ax, az], [bx, bz]] of segs) for (const y of [0.2, 0.38]) {
      const L = Math.hypot(bx - ax, bz - az);
      railList.push({ geo: cap(0.025, L, 6).rotateZ(Math.PI / 2), matrix: M4(V3((ax + bx) / 2, y, (az + bz) / 2), [0, -Math.atan2(bz - az, bx - ax), 0]) });
    }
    mk(postList, mats.wood); mk(railList, mats.wood);
    g.scale.setScalar(1.05);
    shadowAll(g);
    place(g, -3.05, 1.05, 0.28, 0.03);
    g.updateMatrixWorld(true);
    // 柱子上的 X 针脚（朝外那面）
    for (const [x, z] of posts) {
      const p = V3(x, 0.3, z).applyMatrix4(g.matrixWorld);
      const out = V3(x, 0, z).normalize().applyQuaternion(g.quaternion);
      xStitch(p.addScaledVector(out, 0.055), out, 0.07);
    }
  }

  // ---------- 木栈桥：布包的木条，柱子上缝 X ----------
  const dockNode = takeProp('dock');
  if (dockNode) {
    // 第九轮照概念图：栈桥长一点、宽一点，从小路右边的岸上伸进湖里
    const s0 = V3(0.7, 0, -1.1), s1 = V3(3.68, 0, -2.72);
    const dir = s1.clone().sub(s0).normalize();
    dockNode.position.set(s0.x, LAKE_Y + 0.17, s0.z); dockNode.scale.setScalar(1.55);
    dockNode.rotation.set(0, -Math.atan2(dir.z, dir.x), 0);
    root.add(dockNode);
    glbSeams(stitches, dockNode, { spacing: 0.05, dash: 0.03 });
  }
  if (!dockNode) {
    const s0 = V3(0.95, 0, -0.55), s1 = V3(3.05, 0, -1.05);
    const dir = s1.clone().sub(s0); const L = dir.length(); dir.normalize();
    const ang = -Math.atan2(dir.z, dir.x);
    const deckY = LAKE_Y + 0.17;
    const plankGeo = puffyBox(0.2, 0.07, 0.66, 0.03, 6, 0.015);
    const planks = [], postsL = [];
    const n = Math.floor(L / 0.23);
    for (let i = 0; i < n; i++) {
      const p = s0.clone().addScaledVector(dir, 0.12 + i * 0.23);
      const y = Math.max(deckY, groundY(p.x, p.z) + 0.04);
      planks.push({ geo: plankGeo, matrix: M4(V3(p.x, y, p.z), [0, ang, (TEX.hash2(i, 3, 3) - 0.5) * 0.06]) });
    }
    const side = V3(-dir.z, 0, dir.x);
    const postGeo = cap(0.055, 0.42, 8);
    const postPts = [];
    for (const k of [0.25, L * 0.55, L - 0.12]) for (const sd of [-1, 1]) {
      const p = s0.clone().addScaledVector(dir, k).addScaledVector(side, sd * 0.36);
      postsL.push({ geo: postGeo, matrix: M4(V3(p.x, deckY - 0.02, p.z)) });
      postPts.push([p, sd]);
    }
    merged(planks, mats.wood); merged(postsL, mats.wood);
    for (const [p, sd] of postPts) xStitch(V3(p.x, deckY + 0.1, p.z).addScaledVector(side, sd * 0.05), side.clone().multiplyScalar(sd), 0.07);
    // 每块木板两头各一针
    for (let i = 0; i < n; i++) {
      const p = s0.clone().addScaledVector(dir, 0.12 + i * 0.23);
      const y = Math.max(deckY, groundY(p.x, p.z) + 0.04) + 0.05;
      for (const sd of [-1, 1]) stitches.add(V3(p.x, y, p.z).addScaledVector(side, sd * 0.25), dir, UP, 0.07);
    }
  }

  // ---------- 小白花：沿小路两边和房前 ----------
  {
    const petals = [], centers = [], stems = [], leaves = [];
    const petalGeo = ball(1, 1, 0.22, 0.45, 10);
    const ctrGeo = ball(1, 1, 0.6, 1, 10);
    const stemGeo = new THREE.CylinderGeometry(0.008, 0.01, 1, 5);
    const bladeGeo = new THREE.ConeGeometry(0.02, 1, 4);
    const spots = [];
    const P = TEX.PATH_PTS;
    for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 3; k++) {
      const t = (k + 0.3 + TEX.hash2(i, k, 60) * 0.5) / 3;
      const x = P[i][0] + (P[i + 1][0] - P[i][0]) * t, z = P[i][1] + (P[i + 1][1] - P[i][1]) * t;
      const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], L = Math.hypot(dx, dz);
      const sd = TEX.hash2(i, k, 61) > 0.5 ? 1 : -1, off = TEX.PATH_HALF + 0.18 + TEX.hash2(i, k, 62) * 0.35;
      spots.push([x - dz / L * off * sd, z + dx / L * off * sd]);
    }
    for (const [x, z] of [[-1.2, 4.0], [-2.3, 3.6], [1.4, 3.6], [2.2, 1.0], [-1.1, -0.1], [-4.6, 2.4], [-0.9, 1.9], [1.7, 0.4], [-2.9, 2.6], [0.9, 4.3], [-2.0, 4.1], [-3.2, 3.3], [1.9, 3.9], [2.9, 2.8], [3.6, 1.2], [-0.4, 4.5], [1.2, 2.6], [-4.0, 3.0], [2.4, 3.6], [-1.6, 3.4]]) spots.push([x, z]);
    const count = mobile ? Math.min(spots.length, 34) : spots.length;
    for (let i = 0; i < count; i++) {
      const [x, z] = spots[i];
      if (TEX.lakeMask(x, z) > 0.2) continue;
      const h = 0.16 + TEX.hash2(i, 1, 63) * 0.1, y = groundY(x, z), s = 0.07 + TEX.hash2(i, 2, 63) * 0.03;
      const tilt = [0.35 + TEX.hash2(i, 3, 63) * 0.3, TEX.hash2(i, 4, 63) * 6, 0];
      const head = V3(x, y + h, z);
      stems.push({ geo: stemGeo, matrix: M4(V3(x, y + h / 2, z), [0, 0, 0], [1, h, 1]) });
      for (let k = 0; k < 2; k++) leaves.push({ geo: bladeGeo, matrix: M4(V3(x + (k - 0.5) * 0.03, y + 0.05, z), [(k - 0.5) * 0.7, i, (k - 0.5) * 0.5], [1, 0.1, 1]) });
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...tilt));
      centers.push({ geo: ctrGeo, matrix: new THREE.Matrix4().compose(head.clone().add(V3(0, 0.012, 0).applyQuaternion(q)), q, V3(s * 0.35, s * 0.35, s * 0.35)) });
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const local = V3(Math.cos(a) * s * 0.55, 0, Math.sin(a) * s * 0.55).applyQuaternion(q);
        const pq = q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0)));
        petals.push({ geo: petalGeo, matrix: new THREE.Matrix4().compose(head.clone().add(local), pq, V3(s * 0.55, s * 0.55, s * 0.55)) });
      }
    }
    merged(petals, mats.petal); merged(centers, mats.yellow); merged(stems, mats.stem); merged(leaves, mats.leaf);
  }

  // ---------- 草丛：一簇簇绣线似的草叶，前景多一些 ----------
  {
    const blades = [];
    const bladeGeo = new THREE.ConeGeometry(0.014, 1, 3).translate(0, 0.5, 0);
    const N = mobile ? 70 : 130;
    let placed = 0;
    for (let i = 0; i < 1200 && placed < N; i++) {
      const x = (TEX.hash2(i, 1, 70) - 0.5) * 2 * GA * 0.9, z = (TEX.hash2(i, 2, 70) - 0.5) * 2 * GB * 0.9;
      const r = islandR(x, z);
      if (r > 0.9 || TEX.lakeMask(x, z) > 0.15) continue;
      // 前景（z 大）多放
      if (TEX.hash2(i, 3, 70) > 0.25 + (z / GB) * 0.6) continue;
      let pd = 1e9; const P = TEX.PATH_PTS;
      for (let k = 0; k < P.length - 1; k++) { const [ax, az] = P[k], [bx, bz] = P[k + 1]; const vx = bx - ax, vz = bz - az; const tt = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); pd = Math.min(pd, Math.hypot(x - ax - vx * tt, z - az - vz * tt)); }
      if (pd < TEX.PATH_HALF + 0.12) continue;
      if (Math.abs(x + 3.05) < 1.25 && Math.abs(z - 1.05) < 0.9) continue; // 菜园
      if (Math.hypot(x + 2.45, z + 1.45) < 1.6) continue; // 房子
      placed++;
      const y = groundY(x, z) + 0.02, n = 5 + Math.floor(TEX.hash2(i, 4, 70) * 4);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + i, h = 0.1 + TEX.hash2(i, k + 9, 71) * 0.14;
        blades.push({ geo: bladeGeo, matrix: M4(V3(x + Math.cos(a) * 0.03, y, z + Math.sin(a) * 0.03), [Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45], [1, h, 1]) });
      }
    }
    merged(blades, mats.leaf);
  }

  // ---------- 毛线石头：灰色针织，沿小路和湖岸 ----------
  {
    const rocks = [];
    // 第八轮：Blender 的三种毛毡石头（0.2 倍大小做的，这里放大 5 倍），合成一个网格，带烘焙遮蔽和腰上一圈针脚
    const stoneGeos = PROPS ? ['stoneA', 'stoneB', 'stoneC'].map((n) => { const o = PROPS.scene.getObjectByName(n); let m = null; o && o.traverse((q) => { if (q.isMesh && !m) m = q; }); return m ? { node: o, geo: m.geometry } : null; }).filter(Boolean) : [];
    const add = stoneGeos.length
      ? (x, z, s, ry) => {
        const k = Math.floor(TEX.hash2(Math.round(x * 10), Math.round(z * 10), 61) * stoneGeos.length), sg = stoneGeos[k];
        // 第九轮：石头堆高一点（原来像一块块扁饼），针脚稀一点
        const M = M4(V3(x, groundY(x, z) - s * 0.12, z), [0, ry, 0], [s * 5, s * 8, s * 5]);
        rocks.push({ geo: sg.geo, matrix: M });
        const tmp = new THREE.Object3D(); tmp.userData.seams = sg.node.userData.seams; tmp.matrixAutoUpdate = false; tmp.matrix.copy(M); tmp.matrixWorld.copy(M);
        tmp.updateMatrixWorld = () => {};
        glbSeams(stitches, tmp, { spacing: 0.11, dash: 0.03 });
      }
      : (x, z, s, ry) => rocks.push({ geo: tuftGeo, matrix: M4(V3(x, groundY(x, z) + s * 0.25, z), [0, ry, 0], [s * 1.3, s * 0.72, s]) });
    for (let i = 0; i < 9; i++) {
      const a = 2.2 + i * 0.27, { cx, cz, rx, rz } = TEX.LAKE;
      const x = cx + Math.cos(a) * rx * 0.97, z = cz + Math.sin(a) * rz * 0.97;
      if (islandR(x, z) < 0.93) add(x, z, 0.14 + TEX.hash2(i, 2, 3) * 0.12, i);
    }
    [[0.9, 0.9, 0.26], [1.3, 1.15, 0.16], [-3.4, 2.7, 0.24], [3.4, 3.7, 0.22], [0.2, 3.7, 0.16], [2.5, 3.0, 0.2], [-5.3, 1.9, 0.2], [2.9, 1.6, 0.14]].forEach(([x, z, s], i) => add(x, z, s, i * 1.3));
    const m = merged(rocks, stoneGeos.length ? PM.rock : mats.rock);
    furOn(m, { length: 0.012, repeat: 0.5 });
  }

  // ---------- 两个小人和小狗：布偶做法 ----------
  // 布偶部件：一条平滑轮廓 [半径, 高度] 绕 Y 轴转一圈，前后压扁（flat），
  // 缝线那两边往里收一点（pinch；seam='side' 缝在左右，'fb' 缝在前后），看着像两片布缝起来再塞了棉花
  function plush(prof, { seg = 28, flat = 0.84, pinch = 0.06, seam = 'side', steps = 30 } = {}) {
    if (prof[0][1] > prof[prof.length - 1][1]) prof = prof.slice().reverse(); // 轮廓必须从下往上，否则面朝里
    const pts = new THREE.SplineCurve(prof.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(steps);
    const g = new THREE.LatheGeometry(pts, seg, seam === 'side' ? Math.PI / 2 : 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
      if (r < 1e-6) continue;
      const c = (seam === 'side' ? z : x) / r;
      const k = 1 - pinch * Math.exp(-((c / 0.2) ** 2));
      p.setXYZ(i, x * k, p.getY(i), z * k * flat);
    }
    g.computeVertexNormals();
    g.userData = { pts, flat, pinch, seam };
    return g;
  }
  const kAt = (u, a) => { const c = u.seam === 'side' ? Math.cos(a) : Math.sin(a); return 1 - u.pinch * Math.exp(-((c / 0.2) ** 2)); };
  const radAt = (pts, y) => { let b = pts[1]; for (const q of pts) if (Math.abs(q.y - y) < Math.abs(b.y - y)) b = q; return b.x; };
  // 侧缝：沿轮廓在左右两侧各走一行针脚
  function sideSeams(st, g, y0, y1, sp = 0.03) {
    const u = g.userData, k = 1 - u.pinch;
    for (const sx of [-1, 1]) {
      const line = u.pts.filter((q) => q.y >= y0 && q.y <= y1).map((q) => V3(sx * q.x * k, q.y, 0));
      if (line.length > 2) st.along(line, () => V3(sx, 0, 0), sp, sp * 0.55, 0.006);
    }
  }
  // 绕一圈的针脚（跟着压扁和收缝走）
  function ringSeam(st, g, y, sp = 0.026, lift = 0.005, rAdd = 0) {
    const u = g.userData, r = radAt(u.pts, y) + rAdd, ring = [];
    for (let q = 0; q < 56; q++) { const a = (q / 56) * Math.PI * 2, k = kAt(u, a); ring.push(V3(Math.sin(a) * r * k, y, Math.cos(a) * r * k * u.flat)); }
    st.along(ring, (p) => V3(p.x, 0, p.z / u.flat).normalize(), sp, sp * 0.55, lift, true);
  }
  // 麻花毛衣布料：同一张图，身体和袖子各用一份（只换铺几遍）
  const cableTex = (color, dark, seed) => S('cable', { color, dark, seed, size: 256, period: 5, cell: 64, twist: 56 });
  const cableMat = (tex, ru, rv, sheenColor) => {
    const t = { map: tex.map.clone(), normalMap: tex.normalMap.clone() };
    for (const m of [t.map, t.normalMap]) { m.repeat.set(ru, rv); m.needsUpdate = true; }
    return fabricMat(t, { sheen: 0.7, sheenColor, normalScale: 1.1, detail: 'knit', detailRep: 2.5, detailK: 0.18, detailN: 0.2 });
  };
  const creamCable = cableTex(0xf0e4c6, 0x9a8862, 61), pinkCable = cableTex(0xc87a7a, 0x6a3236, 62);
  const pm = {
    sweater: cableMat(creamCable, 1.5, 0.85, 0xfff6e0), sleeve: cableMat(creamCable, 0.5, 0.42, 0xfff6e0),
    coat: cableMat(pinkCable, 1.5, 0.85, 0xffd0d4), coatSleeve: cableMat(pinkCable, 0.5, 0.42, 0xffd0d4),
    ribCream: fabricMat(S('rib', { color: 0xeadcba, dark: 0x8c7a56, period: 6, seed: 63, size: 128, repeat: 4 }), { sheen: 0.6, sheenColor: 0xfff6e0 }),
    ribPink: fabricMat(S('rib', { color: 0xd8868c, dark: 0x7a3a42, period: 6, seed: 64, size: 128, repeat: 4 }), { sheen: 0.6, sheenColor: 0xffd0d4 }),
    ribRed: fabricMat(S('rib', { color: 0xc8302a, dark: 0x5a0c08, period: 6, seed: 65, size: 128, repeat: 3 }), { sheen: 0.6, sheenColor: 0xff9080 }),
    beanie: fabricMat(S('rib', { color: 0xf0e6d0, dark: 0xa89878, period: 7, seed: 66, size: 128, repeat: 3 }), { sheen: 0.6, sheenColor: 0xfff6e0 }),
    boot: fabricMat(S('linen', { color: 0x6a4428, dark: 0x3a2214, period: 4, seed: 67, size: 128, repeat: 2 }), { sheen: 0.5, sheenColor: 0xffc890, detail: 'felt', detailRep: 1.5 }),
  };
  const threadMat = new THREE.MeshPhysicalMaterial({ color: 0xf6ecd4, roughness: 0.7, sheen: 1, sheenColor: new THREE.Color(0xffffff), ...TEX.plyTexture() });
  const darkThread = new THREE.MeshPhysicalMaterial({ color: 0x4a2c1a, roughness: 0.8, sheen: 0.5, sheenColor: new THREE.Color(0xffc890) });
  const band = (r0, r1, y0, y1, opt) => plush([[r0, y0], [r1, y0 + 0.006], [r1 + 0.004, (y0 + y1) / 2], [r1, y1 - 0.006], [r0, y1]], { steps: 12, ...opt });

  function person(kind) {
    const g = new THREE.Group();
    const parts = {};
    const girl = kind === 'girl';
    const st = new Stitches();
    // 腿：短短软软的布筒 + 圆头靴子，靴子一圈深色针脚
    for (const sx of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(sx * 0.058, 0.2, 0);
      leg.add(mesh(plush([[0.001, 0.012], [0.042, 0.006], [0.054, -0.03], [0.05, -0.09], [0.045, -0.125], [0.001, -0.13]], { flat: 1, pinch: 0.04, seam: 'fb', seg: 18 }), mats.pants));
      const boot = mesh(ball(0.058, 1, 0.66, 1.28, 18), pm.boot, 0, -0.158, 0.018); leg.add(boot);
      const bs = new Stitches(), ring = [];
      for (let q = 0; q < 40; q++) { const a = (q / 40) * Math.PI * 2; ring.push(V3(Math.sin(a) * 0.058, -0.164, 0.018 + Math.cos(a) * 0.058 * 1.28)); }
      bs.along(ring, (p) => V3(p.x, 0, (p.z - 0.018) / 1.6).normalize(), 0.022, 0.011, 0.004, true);
      leg.add(bs.build(threadMat, 0.42, 0.3));
      g.add(leg); parts[sx < 0 ? 'legL' : 'legR'] = leg;
    }
    // 身体：圆鼓鼓的布偶躯干，左右两条侧缝；男孩麻花毛衣 + 罗纹下摆，女孩粉色麻花毛衣裙
    const prof = girl
      ? [[0.001, 0.182], [0.12, 0.184], [0.172, 0.2], [0.18, 0.236], [0.165, 0.3], [0.14, 0.38], [0.118, 0.45], [0.09, 0.51], [0.05, 0.54], [0.001, 0.55]]
      : [[0.001, 0.19], [0.1, 0.192], [0.148, 0.215], [0.162, 0.27], [0.16, 0.34], [0.145, 0.42], [0.118, 0.485], [0.072, 0.53], [0.001, 0.548]];
    const bg = plush(prof, { flat: 0.84, pinch: 0.06 });
    const body = mesh(bg, girl ? pm.coat : pm.sweater);
    g.add(body); parts.body = body;
    sideSeams(st, bg, girl ? 0.23 : 0.255, 0.47);
    if (girl) {
      // 下摆一圈米白针脚、前襟一排针脚和两颗纽扣，脖子一圈罗纹领
      ringSeam(st, bg, 0.228, 0.024, 0.006);
      const placket = [];
      for (let y = 0.25; y <= 0.49; y += 0.02) placket.push(V3(0, y, radAt(bg.userData.pts, y) * bg.userData.flat));
      st.along(placket, () => V3(0, 0.2, 1).normalize(), 0.032, 0.018, 0.006);
      for (const y of [0.31, 0.42]) g.add(mesh(ball(0.015, 1, 1, 0.6), mats.beanie, 0.032, y, radAt(bg.userData.pts, y) * bg.userData.flat - 0.004));
      g.add(mesh(band(0.05, 0.066, 0.515, 0.565, { flat: 0.9, pinch: 0 }), pm.ribPink));
    } else {
      // 罗纹下摆 + 接缝一圈
      g.add(mesh(band(0.15, 0.166, 0.19, 0.25, { flat: 0.84, pinch: 0.06 }), pm.ribCream));
      ringSeam(st, bg, 0.256, 0.024, 0.004);
      // 红围巾：软软一圈 + 后面垂下一条，末端几缕流苏
      const sc = mesh(new THREE.TorusGeometry(0.08, 0.038, 10, 22).rotateX(Math.PI / 2), pm.ribRed, 0, 0.535, 0); sc.scale.set(1, 0.9, 0.92); g.add(sc);
      const tail = new THREE.Group(); tail.position.set(0.055, 0.5, -0.085); tail.rotation.set(0.25, 0, 0.18); g.add(tail);
      const tm = mesh(plush([[0.001, 0.01], [0.034, 0.0], [0.036, -0.08], [0.034, -0.13], [0.001, -0.135]], { flat: 0.4, pinch: 0, seg: 14 }), pm.ribRed); tail.add(tm);
      for (let f = 0; f < 4; f++) tail.add(mesh(cap(0.006, 0.03, 5), pm.ribRed, -0.024 + f * 0.016, -0.15, 0));
      parts.scarf = tail;
    }
    // 手臂：布筒袖子 + 罗纹袖口 + 圆圆的手，从肩膀垂下、稍微往外张
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(sx * (girl ? 0.112 : 0.128), 0.468, 0);
      arm.add(mesh(plush([[0.001, 0.042], [0.034, 0.034], [0.047, 0.004], [0.045, -0.06], [0.042, -0.1], [0.034, -0.118], [0.001, -0.12]], { flat: 1, pinch: 0.05, seg: 18 }), girl ? pm.coatSleeve : pm.sleeve));
      arm.add(mesh(band(0.036, 0.047, -0.14, -0.1, { flat: 1, pinch: 0, seg: 18 }), girl ? pm.ribPink : pm.ribCream));
      arm.add(mesh(ball(0.037, 1, 1.1, 0.92), mats.skin, 0, -0.17, 0));
      arm.rotation.z = sx * 0.13;
      g.add(arm); parts[sx < 0 ? 'armL' : 'armR'] = arm;
    }
    // 头：保留原来的点点眼和腮红
    const head = new THREE.Group(); head.position.y = 0.68; g.add(head); parts.head = head;
    head.add(mesh(ball(0.135, 1, 0.96, 0.95, 20), mats.skin));
    const ey = girl ? -0.03 : 0.0; // 女孩的帽檐压得低，眼睛往下挪
    for (const sx of [-1, 1]) {
      head.add(mesh(ball(0.016), mats.black, sx * 0.05, ey, 0.12));
      head.add(mesh(ball(0.026, 1, 0.6, 0.4), mats.cheek, sx * 0.08, ey - 0.04, 0.105));
    }
    if (girl) {
      // 米白罗纹毛线帽 + 翻边 + 两条麻花辫
      const hat = mesh(new THREE.SphereGeometry(0.15, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), pm.beanie, 0, 0.02, -0.005);
      hat.scale.set(1, 1.05, 1);
      head.add(hat);
      head.add(mesh(new THREE.TorusGeometry(0.142, 0.032, 10, 24).rotateX(Math.PI / 2), pm.beanie, 0, 0.0, 0));
      for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) head.add(mesh(ball(0.035 - k * 0.003, 1, 1.15, 1), mats.hair, sx * 0.085, -0.07 - k * 0.055, -0.08 - k * 0.012));
      head.add(mesh(ball(0.12, 1.05, 0.8, 1), mats.hair, 0, -0.02, -0.04));
    } else {
      // 棕色头发：一顶毛茸茸的“帽子”
      const hair = mesh(new THREE.SphereGeometry(0.148, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), mats.hair, 0, 0.012, -0.012);
      head.add(hair);
      furOn(hair, { length: 0.006, repeat: 0.6, droop: 0.6, layers: 3 });
    }
    g.add(st.build(threadMat, 0.5, 0.3));
    shadowAll(g);
    return { g, parts };
  }
  let boy = person('boy'), girl = person('girl');
  // ---- Blender 做的布偶小人（tools/blender/figures.py → assets/figures.glb）----
  // 载入成功就换掉上面的程序化身体；节点名对应部位，轴心在关节处，走路动画照用
  const GF = (() => {
    if (!FIGS) return null;
    const repTex = (tex, ru, rv) => { const t = { map: tex.map.clone(), normalMap: tex.normalMap.clone() }; for (const m of [t.map, t.normalMap]) { m.repeat.set(ru, rv); m.needsUpdate = true; } return t; };
    const ribG = (color, dark, seed, sheenColor) => fabricMat(repTex(S('rib', { color, dark, period: 6, seed, size: 128, repeat: 1 }), 1, 1), { sheen: 0.6, sheenColor });
    const M = {
      sweater: cableMat(creamCable, 1.5, 1.6, 0xfff6e0), sleeve: cableMat(creamCable, 0.5, 0.16, 0xfff6e0),
      coat: cableMat(pinkCable, 1.5, 1.6, 0xffd8c8), coatSleeve: cableMat(pinkCable, 0.5, 0.16, 0xffd8c8),
      ribCream: ribG(0xeadcba, 0x8c7a56, 71, 0xfff6e0), ribPink: ribG(0xbe7070, 0x62302f, 72, 0xffd8cc),
      beanie: ribG(0xf0e6d0, 0xa89878, 73, 0xfff6e0), scarf: pm.ribRed,
      pants: mats.pants, boot: pm.boot,
      // 脸：细一点的毛呢，几乎看不出织纹（球面 UV 上原来那张会放得很大，像竹篮）
      skin: fabricMat(repTex(S('tweed', { color: 0xf2cba8, dark: 0xe6bc98, alt: 0xf6d8bc, period: 2, seed: 75, size: 128, repeat: 1, fuzz: 0, normal: 0.15 }), 6, 3), { sheen: 0.8, sheenColor: 0xfff0e4, detail: 'felt', detailRep: 3, detailK: 0.2, detailN: 0.2 }),
      hair: fabricMat(S('knit', { color: 0x5c3c28, dark: 0x22140a, period: 7, seed: 76, size: 128, repeat: 3 }), { sheen: 0.5, sheenColor: 0xffb070, detail: 'knots', detailRep: 1 }),
      girlHair: fabricMat(S('knit', { color: 0x8a5634, dark: 0x40240e, period: 7, seed: 74, size: 128, repeat: 3 }), { sheen: 0.5, sheenColor: 0xffb070, detail: 'knots', detailRep: 1 }),
      // 第八轮：男孩头发分深浅，底下一层深棕
      hairLight: fabricMat(S('knit', { color: 0x8c5a36, dark: 0x3a2212, period: 7, seed: 77, size: 128, repeat: 3 }), { sheen: 0.6, sheenColor: 0xffc080, detail: 'knots', detailRep: 1 }),
      hairDark: fabricMat(S('knit', { color: 0x40281a, dark: 0x1c1008, period: 7, seed: 78, size: 128, repeat: 3 }), { sheen: 0.3, detail: 'knots', detailRep: 1 }),
      eye: mats.black, nose: mats.black, cheek: mats.cheek, button: mats.beanie, dog: mats.dog, dogBrown: mats.dogBrown,
    };
    // 哪些布料加毛线壳层：长度是往外鼓的最大距离（小人约 0.7 高），fuzz 是散纤维多少
    const NOSHELL = new URLSearchParams(location.search).has('noshell');
    const SHELL = {
      sweater: { layers: 5, length: 0.014, fuzz: 0.3 }, coat: { layers: 5, length: 0.014, fuzz: 0.3 },
      sleeve: { layers: 5, length: 0.012, fuzz: 0.3 }, coatSleeve: { layers: 5, length: 0.012, fuzz: 0.3 },
      ribCream: { layers: 4, length: 0.009, fuzz: 0.35 }, ribPink: { layers: 4, length: 0.009, fuzz: 0.35 },
      beanie: { layers: 4, length: 0.011, fuzz: 0.35 }, scarf: { layers: 4, length: 0.011, fuzz: 0.4 },
      hair: { layers: 4, length: 0.008, fuzz: 0.6 }, hairLight: { layers: 4, length: 0.008, fuzz: 0.6 }, girlHair: { layers: 4, length: 0.008, fuzz: 0.6 },
      dog: { layers: 4, length: 0.01, fuzz: 0.7, keep: 0.05 }, dogBrown: { layers: 4, length: 0.01, fuzz: 0.7, keep: 0.05 },
    };
    // 缝线：Blender 打射线量好的折线，照着每隔一小段缝一针
    const LIFT = 0.008; // 第十轮：针脚浮到毛线壳层外面（壳层约 0.014），不然只露出一截截碎线头
    function seamStitches(node, thick, spacing) {
      let lines; try { lines = JSON.parse(node.userData.seams); } catch { return; }
      const st = new Stitches(), emb = new Stitches();
      for (const ln of lines) {
        const p = ln.p, P = [], N = [];
        for (let i = 0; i + 5 < p.length; i += 6) { P.push(V3(p[i], p[i + 1], p[i + 2])); N.push(V3(p[i + 3], p[i + 4], p[i + 5])); }
        if (ln.c) { P.push(P[0]); N.push(N[0]); }
        if (ln.c === 2) { embroid(emb, P, N); continue; }
        let acc = spacing * 0.5;
        for (let i = 0; i < P.length - 1; i++) {
          const a = P[i], b = P[i + 1], seg = a.distanceTo(b);
          if (seg < 1e-6) continue;
          const d = b.clone().sub(a).divideScalar(seg);
          while (acc < seg) { const t = acc / seg, nn = N[i].clone().lerp(N[i + 1], t).normalize(); st.add(a.clone().lerp(b, t).addScaledVector(nn, LIFT), d, nn, spacing * 0.7); acc += spacing; }
          acc -= seg;
        }
      }
      if (st.list.length) node.add(st.build(threadMat, thick * 1.35, 0.3)); // 第十轮：衣服接缝的线粗一点，盖过毛线壳层
      if (emb.list.length) node.add(emb.build(threadMat, thick * 1.0, 0.15)); // 刺绣线粗一点；针很短，两头不往下弯
    }
    // 下摆刺绣：一条细藤（短针）上每隔一段一对 V 字叶子，上下交替，叶子之间一个小结
    function embroid(st, P, N) {
      const sp = 0.016, q = new THREE.Vector3(), up = new THREE.Vector3();
      let acc = 0, k = 0;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1], seg = a.distanceTo(b);
        if (seg < 1e-6) continue;
        const d = b.clone().sub(a).divideScalar(seg);
        while (acc < seg) {
          const t = acc / seg, n = N[i].clone().lerp(N[i + 1], t).normalize(), p = a.clone().lerp(b, t).addScaledVector(n, LIFT);
          up.crossVectors(n, d).normalize();
          st.add(p, d, n, sp * 0.6); // 藤
          if (k % 3 === 1) { // 一对 V 字叶子，一上一下交替
            const sv = (k % 6 === 1) ? 1 : -1;
            for (const side of [-1, 1]) {
              const dir = up.clone().multiplyScalar(sv * Math.cos(0.75)).addScaledVector(d, side * Math.sin(0.75));
              q.copy(p).addScaledVector(dir, 0.013);
              st.add(q, dir, n, 0.022);
            }
          } else if (k % 3 === 2) st.add(p.clone().addScaledVector(up, (k % 6 === 2 ? -1 : 1) * 0.012), up, n, 0.005); // 小结
          acc += sp; k++;
        }
        acc -= seg;
      }
    }
    function take(kind, thick, spacing) {
      const g = FIGS.scene.getObjectByName(kind);
      if (!g) return null;
      g.parent && g.parent.remove(g);
      g.position.set(0, 0, 0);
      const seamNodes = [];
      const shellOn = [];
      g.traverse((o) => {
        if (o.isMesh && !o.isInstancedMesh) {
          const nm = o.material.name;
          o.material = warmFigure(M[nm] || o.material);
          if (SHELL[nm]) shellOn.push([o, SHELL[nm]]);
        }
        if (o.userData && o.userData.seams) seamNodes.push(o);
      });
      for (const o of seamNodes) seamStitches(o, thick, spacing);
      shadowAll(g);
      // 毛线壳层在 shadowAll 之后加，壳层不投影
      if (!NOSHELL) for (const [o, opt] of shellOn) knitShells(o, { ...opt, layers: mobile ? Math.max(2, opt.layers - 2) : opt.layers });
      return g;
    }
    function rig(kind) {
      const g = take(kind, 0.45, 0.026);
      if (!g) return null;
      const parts = {};
      for (const c of g.children) {
        const n = c.name.slice(kind.length + 1);
        if (n === 'body') parts.body = c;
        else if (n === 'head') parts.head = c;
        else if (n.startsWith('arm')) parts[c.position.x < 0 ? 'armL' : 'armR'] = c;
        else if (n.startsWith('leg')) parts[c.position.x < 0 ? 'legL' : 'legR'] = c;
      }
      parts.scarf = g.getObjectByName(kind + '_scarfTail') || null;
      parts.scarfBase = 0.04;
      for (const k of ['armL', 'armR']) parts[k] && parts[k].traverse((o) => { if (o.name.includes('_hand')) parts[k === 'armL' ? 'handL' : 'handR'] = o; });
      return parts.body && parts.head && parts.armL && parts.armR && parts.legL && parts.legR ? { g, parts } : null;
    }
    const b = rig('boy'), gi = rig('girl'), d = take('dog', 0.4, 0.02);
    return b && gi ? { boy: b, girl: gi, dog: d } : null;
  })();
  if (GF) { boy.g = GF.boy.g; boy.parts = GF.boy.parts; girl.g = GF.girl.g; girl.parts = GF.girl.parts; }
  // 牵手：里侧的手臂往中间斜
  // 两人背对镜头往前走时，男孩在左、女孩在右：男孩在本地 +x，女孩在 -x
  boy.parts.armL.rotation.z = -0.5; girl.parts.armR.rotation.z = 0.5;
  // 女孩外侧（本地 -x）的手提灯笼
  const lamp = new THREE.Group();
  lamp.position.set(0, -0.2, 0.02);
  if (girl.parts.handL) lamp.position.copy(girl.parts.handL.position).add(V3(0, -0.01, 0.0));
  girl.parts.armL.add(lamp);
  girl.parts.armL.rotation.z = -0.3; girl.parts.armL.rotation.x = -0.45;
  {
    // 第七轮：灯笼做大，照概念图的样子：六角玻璃身、深色铁框、每面一个 X 形窗格、圆顶、提环、底座
    const l = new THREE.Group(); l.position.y = -0.135; lamp.add(l);
    const GR = 0.05, GH = 0.12;
    l.add(mesh(new THREE.CylinderGeometry(GR, GR, GH, 6), mats.glass));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      l.add(mesh(new THREE.BoxGeometry(0.011, GH + 0.01, 0.011), mats.iron, Math.sin(a) * GR, 0, Math.cos(a) * GR));
      const fa = a + Math.PI / 6, fr = GR * Math.cos(Math.PI / 6) + 0.002;
      for (const sg of [1, -1]) {
        const bar = mesh(new THREE.BoxGeometry(0.005, Math.hypot(GH, GR) * 0.92, 0.004), mats.iron, Math.sin(fa) * fr, 0, Math.cos(fa) * fr);
        bar.rotation.set(0, fa, sg * Math.atan2(GR, GH)); l.add(bar);
      }
    }
    l.add(mesh(new THREE.CylinderGeometry(GR + 0.012, GR + 0.008, 0.016, 6), mats.iron, 0, GH / 2 + 0.006, 0));
    l.add(mesh(new THREE.SphereGeometry(GR + 0.006, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mats.iron, 0, GH / 2 + 0.012, 0));
    l.add(mesh(new THREE.TorusGeometry(0.026, 0.005, 6, 14), mats.iron, 0, GH / 2 + 0.085, 0));
    l.add(mesh(new THREE.CylinderGeometry(GR + 0.01, GR + 0.014, 0.018, 6), mats.iron, 0, -GH / 2 - 0.008, 0));
    lamp.userData.l = l;
  }
  const girlLight = new THREE.PointLight(0xff9a3c, 2.8, 4.6, 1.3); // 第七轮：灯笼照得更远，两个人的后背都染上暖色
  lamp.add(girlLight);
  girlLight.position.y = -0.135;
  // 脚底一块柔和的接触阴影，让人和狗踩在地上
  const blobTex = (() => { const c = TEX.makeCanvas(64, 64), x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
  const blob = (w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })); m.renderOrder = 1; return m; };
  // 第十一轮：照概念图缩小人和狗（对齐机位里概念图的人头宽约是第十轮的 0.63），岛才显得大
  const FIG_S = 1.65, DOG_S = 1.6, FK = FIG_S / 2.6;
  const pairBlob = blob(1.3 * FK, 0.8 * FK), dogBlob = blob(0.6 * FK, 0.8 * FK);
  root.add(pairBlob, dogBlob);
  const pair = new THREE.Group();
  const SPREAD = GF ? 0.22 : 0.15; // 布偶小人身子宽，两人站开一点
  boy.g.position.x = SPREAD; girl.g.position.x = -SPREAD;
  pair.add(boy.g, girl.g);
  pair.scale.setScalar(FIG_S);
  root.add(pair);

  // 小狗：米白布偶，背上一大块棕斑、一只眼睛一圈棕，耳朵下垂，尾巴翘起来；
  // 身体左右两条侧缝、嘴巴一圈针脚，跟两个小人是同一套做法
  const dog = new THREE.Group();
  const dparts = {};
  {
    const dg = plush([[0.001, -0.165], [0.055, -0.155], [0.083, -0.1], [0.09, -0.01], [0.086, 0.07], [0.065, 0.135], [0.001, 0.16]], { flat: 0.95, pinch: 0.07, seg: 26 });
    dg.rotateX(Math.PI / 2); // 轮廓的高度轴转成身体的前后（头在 +z）
    const body = mesh(dg, mats.dog, 0, 0.16, 0); body.scale.set(1.05, 1, 1); dog.add(body);
    const ds = new Stitches(), u = dg.userData;
    for (const sx of [-1, 1]) {
      const line = u.pts.filter((q) => Math.abs(q.y) < 0.13).map((q) => V3(sx * q.x * (1 - u.pinch) * 1.05, 0.16, q.y));
      ds.along(line, () => V3(sx, 0, 0), 0.028, 0.015, 0.006);
    }
    // 背上的大棕斑：一块压扁的软垫贴在背上偏后
    const patch = mesh(ball(0.085, 1.05, 0.5, 1.25, 16), mats.dogBrown, 0.012, 0.212, -0.035); patch.rotation.z = 0.15; dog.add(patch);
    const patch2 = mesh(ball(0.036, 1, 0.45, 1.1, 12), mats.dogBrown, -0.052, 0.222, 0.07); patch2.rotation.z = 0.75; dog.add(patch2);
    // 胸口一撮白
    dog.add(mesh(ball(0.05, 1, 1.1, 0.7, 12), mats.dog, 0, 0.17, 0.12));
    dog.add(ds.build(threadMat, 0.42, 0.3));
    const head = new THREE.Group(); head.position.set(0, 0.28, 0.15); dog.add(head); dparts.head = head;
    head.add(mesh(ball(0.08, 1.05, 0.95, 1, 20), mats.dog));
    head.add(mesh(ball(0.044, 1.05, 0.78, 1.12, 14), mats.dog, 0, -0.03, 0.068)); // 嘴
    head.add(mesh(ball(0.017, 1.2, 0.9, 1), mats.black, 0, -0.012, 0.117)); // 鼻子
    head.add(mesh(ball(0.036, 1, 1, 0.5, 12), mats.dogBrown, 0.035, 0.018, 0.052)); // 一只眼睛一圈棕
    const hs = new Stitches(), mz = [];
    for (let q = 0; q < 36; q++) { const a = (q / 36) * Math.PI * 2; mz.push(V3(Math.cos(a) * 0.045, -0.03 + Math.sin(a) * 0.033, 0.075)); }
    hs.along(mz, (p) => V3(p.x, p.y + 0.03, 0.5).normalize(), 0.017, 0.009, 0.004, true);
    // 头顶一道缝，从额头到后脑
    const crown = []; for (let a = -0.3; a <= 1.25; a += 0.1) crown.push(V3(0, Math.cos(a) * 0.08 * 0.95, Math.sin(a) * 0.08));
    hs.along(crown, (p) => p.clone().normalize(), 0.018, 0.01, 0.004);
    head.add(hs.build(threadMat, 0.36, 0.3));
    for (const sx of [-1, 1]) {
      head.add(mesh(ball(0.012), mats.black, sx * 0.032, 0.018, 0.075));
      // 垂耳：长椭球挂在头两侧，往下垂、往外翻一点
      const ear = new THREE.Group(); ear.position.set(sx * 0.068, 0.035, -0.005); head.add(ear);
      const em = mesh(ball(0.036, 0.5, 1.45, 1.05, 14), mats.dogBrown, 0, -0.042, 0); ear.add(em);
      ear.rotation.z = sx * 0.28; dparts['ear' + sx] = ear;
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Group(); leg.position.set(sx * 0.05, 0.11, sz * 0.078);
      leg.add(mesh(plush([[0.001, 0.02], [0.03, 0.012], [0.033, -0.04], [0.03, -0.07], [0.001, -0.075]], { flat: 1, pinch: 0.04, seg: 14, steps: 14 }), mats.dog));
      leg.add(mesh(ball(0.034, 1, 0.6, 1.25), mats.dog, 0, -0.085, 0.008));
      dog.add(leg); dparts['leg' + sx + sz] = leg;
    }
    // 尾巴：往上翘的一小段弧，尾尖棕色
    const tail = new THREE.Group(); tail.position.set(0, 0.2, -0.14); dog.add(tail); dparts.tail = tail;
    const tc = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0, 0.05, -0.035), V3(0, 0.11, -0.04), V3(0, 0.15, -0.015)]);
    tail.add(mesh(new THREE.TubeGeometry(tc, 12, 0.021, 8, false), mats.dog));
    tail.add(mesh(ball(0.027, 1, 1.3, 1), mats.dogBrown, 0, 0.15, -0.015));
    shadowAll(dog);
  }
  // 换成 Blender 的布偶小狗：同样的节点（头、两只耳朵、四条腿、尾巴）
  if (GF && GF.dog) {
    while (dog.children.length) dog.remove(dog.children[0]);
    for (const c of [...GF.dog.children]) dog.add(c);
    for (const c of dog.children) {
      const n = c.name.slice(4);
      if (n === 'head') { dparts.head = c; for (const e of c.children) if (e.name.includes('ear')) dparts['ear' + (e.position.x > 0 ? 1 : -1)] = e; }
      else if (n === 'tail') dparts.tail = c;
      else if (n.startsWith('leg')) dparts['leg' + (c.position.x > 0 ? 1 : -1) + (c.position.z > 0 ? 1 : -1)] = c;
    }
  }
  dog.scale.setScalar(DOG_S);
  root.add(dog);

  // ---- 沿小路走：从前沿走到门口，停一下转身，再走回来 ----
  const pathCurve = new THREE.CatmullRomCurve3(TEX.PATH_PTS.map(([x, z]) => V3(x, 0, z)));
  const PL = pathCurve.getLength();
  const SPEED = 0.21;
  const U0 = 0.12, U1 = 0.8; // 走到的范围（不走出底座、不撞门）
  const span = (U1 - U0) * PL / SPEED; // 单程秒数
  const TURN = 2.2;
  function walkState(t) {
    const cyc = 2 * (span + TURN), k = ((t % cyc) + cyc) % cyc;
    if (k < span) return { u: U0 + (U1 - U0) * (k / span), dir: 1, moving: true, turn: 0 };
    if (k < span + TURN) return { u: U1, dir: 1, moving: false, turn: (k - span) / TURN };
    if (k < 2 * span + TURN) return { u: U1 - (U1 - U0) * ((k - span - TURN) / span), dir: -1, moving: true, turn: 0 };
    return { u: U0, dir: -1, moving: false, turn: (k - 2 * span - TURN) / TURN };
  }
  const tmpT = V3(0, 0, 0);
  function posOn(u) { const p = pathCurve.getPointAt(Math.min(1, Math.max(0, u))); p.y = groundY(p.x, p.z) + 0.035; return p; }
  updaters.push((t) => {
    const st = walkState(t);
    const p = posOn(st.u);
    pathCurve.getTangentAt(Math.min(1, Math.max(0, st.u)), tmpT);
    let yaw = Math.atan2(tmpT.x, tmpT.z) + (st.dir < 0 ? Math.PI : 0);
    if (!st.moving) yaw += Math.PI * (st.turn * st.turn * (3 - 2 * st.turn));
    pair.position.copy(p); pair.rotation.y = yaw;
    const phase = t * 6.5;
    const sw = st.moving ? 0.45 : 0.05;
    // 布偶走路：每一步落地时身子轻轻一压（squash），抬脚时拉回来；身子往支撑脚那边摇（sway），头慢半拍
    const mv = st.moving ? 1 : 0;
    for (const who of [boy, girl]) {
      const off = who === girl ? Math.PI + 0.35 : 0;
      const s1 = Math.sin(phase + off), bob = Math.abs(s1);
      who.parts.legL.rotation.x = s1 * sw;
      who.parts.legR.rotation.x = -s1 * sw;
      const breathe = 0.008 * Math.sin(t * 2.2 + off);
      const sq = mv * (1 - bob) * 0.05 + (1 - mv) * breathe;
      who.g.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
      who.g.position.y = mv * bob * 0.016;
      const sway = Math.cos(phase + off) * (mv ? 0.055 : 0.012);
      who.g.rotation.z = sway;
      who.g.rotation.y = Math.sin(phase + off) * 0.04 * mv;
      who.parts.head.rotation.z = -sway * 0.7 + Math.sin(phase * 0.5 + off) * 0.03;
      who.parts.head.rotation.x = mv * (bob - 0.5) * 0.06;
    }
    if (boy.parts.scarf) boy.parts.scarf.rotation.x = (boy.parts.scarfBase ?? 0.25) + Math.sin(phase * 2 + 0.6) * 0.06 * mv + Math.sin(t * 1.1) * 0.03;
    boy.parts.armR.rotation.x = -Math.sin(phase) * sw * 0.6;
    lamp.userData.l.rotation.z = Math.sin(t * 1.7) * 0.25; lamp.userData.l.rotation.x = Math.sin(t * 1.3 + 1) * 0.15;
    girlLight.intensity = 2.8 * (1 + 0.06 * Math.sin(t * 9.1) + 0.04 * Math.sin(t * 14.3));
    // 小狗跟在后面一点、偏一侧
    const du = (1.05 * FK / PL) * (st.moving ? st.dir : (st.dir > 0 ? 1 : -1) * (1 - 2 * st.turn));
    const dp = posOn(st.u - du);
    const sideV = V3(Math.cos(yaw), 0, -Math.sin(yaw));
    dog.position.copy(dp).addScaledVector(sideV, (0.6 + 0.15 * Math.sin(t * 0.4)) * FK);
    dog.position.y = groundY(dog.position.x, dog.position.z) + 0.02 + (st.moving ? Math.abs(Math.sin(t * 9)) * 0.02 : 0);
    { const db = Math.abs(Math.sin(t * 9)), dq = st.moving ? (1 - db) * 0.05 : 0.008 * Math.sin(t * 2.6);
      dog.scale.set(DOG_S * (1 + dq * 0.5), DOG_S * (1 - dq), DOG_S * (1 + dq * 0.3)); }
    const look = pair.position.clone().sub(dog.position);
    dog.rotation.y = Math.atan2(look.x, look.z);
    dparts.tail.rotation.z = Math.sin(t * 14) * 0.55;
    dparts.ear1.rotation.x = dparts['ear-1'].rotation.x = Math.sin(t * 9) * (st.moving ? 0.15 : 0.04);
    pairBlob.position.copy(pair.position).setY(pair.position.y + 0.02); pairBlob.rotation.y = yaw;
    dogBlob.position.copy(dog.position).setY(groundY(dog.position.x, dog.position.z) + 0.055); dogBlob.rotation.y = dog.rotation.y;
    dparts.head.rotation.x = Math.sin(t * 2.1) * 0.08;
    const ls = st.moving ? 0.6 : 0.05;
    dparts['leg-1-1'].rotation.x = Math.sin(t * 9) * ls; dparts['leg11'].rotation.x = Math.sin(t * 9) * ls;
    dparts['leg1-1'].rotation.x = -Math.sin(t * 9) * ls; dparts['leg-11'].rotation.x = -Math.sin(t * 9) * ls;
  });
  return { pair, dog };
}
