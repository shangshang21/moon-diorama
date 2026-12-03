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
    dog: fabricMat(S('linen', { color: 0xf0e6d4, dark: 0xc4b498, period: 4, seed: 48, size: 128, repeat: 2 }), { sheen: 0.7, sheenColor: 0xffffff, detail: 'felt', detailRep: 1.5 }),
    dogBrown: fabricMat(S('linen', { color: 0x9a5a30, dark: 0x5a2e14, period: 4, seed: 49, size: 128, repeat: 2 }), { sheen: 0.6, sheenColor: 0xffc890, detail: 'felt', detailRep: 1.5 }),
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

  // ---------- 菜园 ----------
  {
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
  {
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
      const r = Math.hypot(x / GA, z / GB);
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
    const add = (x, z, s, ry) => rocks.push({ geo: tuftGeo, matrix: M4(V3(x, groundY(x, z) + s * 0.25, z), [0, ry, 0], [s * 1.3, s * 0.72, s]) });
    for (let i = 0; i < 9; i++) {
      const a = 2.2 + i * 0.27, { cx, cz, rx, rz } = TEX.LAKE;
      const x = cx + Math.cos(a) * rx * 0.97, z = cz + Math.sin(a) * rz * 0.97;
      if (Math.hypot(x / GA, z / GB) < 0.93) add(x, z, 0.14 + TEX.hash2(i, 2, 3) * 0.12, i);
    }
    [[1.6, 1.6, 0.26], [1.95, 1.8, 0.16], [-1.6, 3.0, 0.24], [3.0, 3.2, 0.22], [-0.95, 3.35, 0.16], [0.95, 3.1, 0.2], [-4.4, 1.9, 0.2], [2.6, 2.2, 0.14]].forEach(([x, z, s], i) => add(x, z, s, i * 1.3));
    const m = merged(rocks, mats.rock);
    furOn(m, { length: 0.012, repeat: 0.5 });
  }

  // ---------- 两个小人和小狗 ----------
  function person(kind) {
    const g = new THREE.Group();
    const parts = {};
    const girl = kind === 'girl';
    // 腿和靴子（腿各在一个组里，绕胯摆动）
    for (const sx of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(sx * 0.055, 0.2, 0);
      leg.add(mesh(cap(0.048, 0.12), girl ? mats.pants : mats.pants, 0, -0.08, 0));
      leg.add(mesh(ball(0.055, 1, 0.7, 1.35), mats.pants, 0, -0.17, 0.02));
      g.add(leg); parts[sx < 0 ? 'legL' : 'legR'] = leg;
    }
    // 身体：男孩是毛衣（圆柱鼓），女孩是往下张开的外套
    if (girl) {
      const prof = [V3(0.001, 0.2, 0), V3(0.17, 0.2, 0), V3(0.16, 0.26, 0), V3(0.13, 0.4, 0), V3(0.1, 0.5, 0), V3(0.06, 0.54, 0), V3(0.001, 0.545, 0)].map((v) => new THREE.Vector2(v.x, v.y));
      const coat = mesh(new THREE.LatheGeometry(prof, 20), mats.coat);
      g.add(coat); parts.body = coat;
      // 外套下摆一圈米白针脚、前襟一排针脚和两颗纽扣（针脚挂在人身上，跟着走）
      const st = new Stitches();
      const hem = []; for (let q = 0; q < 40; q++) { const a = (q / 40) * Math.PI * 2; hem.push(V3(Math.cos(a) * 0.172, 0.235, Math.sin(a) * 0.172)); }
      st.along(hem, (p) => V3(p.x, 0.2, p.z).normalize(), 0.026, 0.013, 0.004, true);
      const placket = [V3(0, 0.23, 0.17), V3(0, 0.36, 0.135), V3(0, 0.49, 0.09)];
      st.along(placket, () => V3(0, 0.25, 1).normalize(), 0.035, 0.02, 0.006);
      const stm = st.build(new THREE.MeshPhysicalMaterial({ color: 0xf6ecd4, roughness: 0.7, sheen: 1, sheenColor: new THREE.Color(0xffffff) }), 0.5);
      g.add(stm);
      for (const y of [0.3, 0.42]) g.add(mesh(ball(0.014, 1, 1, 0.6), mats.beanie, 0.03, y, 0.155 - (y - 0.3) * 0.25));
    } else {
      const body = mesh(cap(0.12, 0.16, 14), mats.sweater, 0, 0.37, 0);
      body.scale.set(1, 1, 0.85);
      g.add(body); parts.body = body;
      // 红围巾：脖子一圈 + 垂下来的一条
      g.add(mesh(new THREE.TorusGeometry(0.085, 0.04, 8, 16).rotateX(Math.PI / 2), mats.scarf, 0, 0.52, 0));
      const tail = mesh(cap(0.035, 0.13, 8), mats.scarf, 0.06, 0.43, -0.09); tail.rotation.z = 0.2; tail.scale.set(1.3, 1, 0.5);
      g.add(tail);
    }
    // 手臂（从肩膀摆）
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(sx * (girl ? 0.11 : 0.13), 0.49, 0);
      arm.add(mesh(cap(0.04, 0.14), girl ? mats.coat : mats.sweater, 0, -0.09, 0));
      arm.add(mesh(ball(0.038), mats.skin, 0, -0.19, 0));
      g.add(arm); parts[sx < 0 ? 'armL' : 'armR'] = arm;
    }
    // 头
    const head = new THREE.Group(); head.position.y = 0.68; g.add(head); parts.head = head;
    head.add(mesh(ball(0.135, 1, 0.96, 0.95, 20), mats.skin));
    const ey = girl ? -0.03 : 0.0; // 女孩的帽檐压得低，眼睛往下挪
    for (const sx of [-1, 1]) {
      head.add(mesh(ball(0.016), mats.black, sx * 0.05, ey, 0.12));
      head.add(mesh(ball(0.026, 1, 0.6, 0.4), mats.cheek, sx * 0.08, ey - 0.04, 0.105));
    }
    if (girl) {
      // 米白毛线帽 + 帽檐 + 两条麻花辫
      const hat = mesh(new THREE.SphereGeometry(0.15, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.beanie, 0, 0.02, -0.005);
      hat.scale.set(1, 1.05, 1);
      head.add(hat);
      head.add(mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 20).rotateX(Math.PI / 2), mats.beanie, 0, 0.0, 0));
      for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) head.add(mesh(ball(0.035 - k * 0.003, 1, 1.15, 1), mats.hair, sx * 0.085, -0.07 - k * 0.055, -0.08 - k * 0.012));
      head.add(mesh(ball(0.12, 1.05, 0.8, 1), mats.hair, 0, -0.02, -0.04));
    } else {
      // 棕色头发：一顶毛茸茸的“帽子”
      const hair = mesh(new THREE.SphereGeometry(0.148, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), mats.hair, 0, 0.012, -0.012);
      head.add(hair);
      furOn(hair, { length: 0.006, repeat: 0.6, droop: 0.6, layers: 3 });
    }
    shadowAll(g);
    return { g, parts };
  }
  const boy = person('boy'), girl = person('girl');
  // 牵手：里侧的手臂往中间斜
  // 两人背对镜头往前走时，男孩在左、女孩在右：男孩在本地 +x，女孩在 -x
  boy.parts.armL.rotation.z = -0.5; girl.parts.armR.rotation.z = 0.5;
  // 女孩外侧（本地 -x）的手提灯笼
  const lamp = new THREE.Group();
  lamp.position.set(0, -0.2, 0.02);
  girl.parts.armL.add(lamp);
  girl.parts.armL.rotation.z = -0.3; girl.parts.armL.rotation.x = -0.45;
  {
    const l = new THREE.Group(); l.position.y = -0.1; lamp.add(l);
    l.add(mesh(new THREE.BoxGeometry(0.07, 0.09, 0.07), mats.glass));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) l.add(mesh(new THREE.BoxGeometry(0.014, 0.11, 0.014), mats.iron, sx * 0.038, 0, sz * 0.038));
    l.add(mesh(new THREE.ConeGeometry(0.065, 0.05, 4).rotateY(Math.PI / 4), mats.iron, 0, 0.07, 0));
    l.add(mesh(new THREE.TorusGeometry(0.02, 0.005, 5, 10), mats.iron, 0, 0.11, 0));
    lamp.userData.l = l;
  }
  const girlLight = new THREE.PointLight(0xffa040, 1.8, 2.6, 1.6);
  lamp.add(girlLight);
  girlLight.position.y = -0.1;
  // 脚底一块柔和的接触阴影，让人和狗踩在地上
  const blobTex = (() => { const c = TEX.makeCanvas(64, 64), x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
  const blob = (w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })); m.renderOrder = 1; return m; };
  const pairBlob = blob(0.9, 0.55), dogBlob = blob(0.42, 0.55);
  root.add(pairBlob, dogBlob);
  const pair = new THREE.Group();
  boy.g.position.x = 0.15; girl.g.position.x = -0.15;
  pair.add(boy.g, girl.g);
  pair.scale.setScalar(1.8);
  root.add(pair);

  // 小狗：米白底 + 背上一大块棕斑、一只眼睛一圈棕，耳朵下垂，尾巴翘起来
  const dog = new THREE.Group();
  const dparts = {};
  {
    const body = mesh(cap(0.08, 0.15, 14).rotateX(Math.PI / 2), mats.dog, 0, 0.16, 0); body.scale.set(1.05, 0.95, 1); dog.add(body);
    // 背上的大棕斑：一块压扁的软垫贴在背上偏后
    const patch = mesh(ball(0.085, 1.05, 0.55, 1.25, 16), mats.dogBrown, 0.012, 0.205, -0.035); patch.rotation.z = 0.15; dog.add(patch);
    const patch2 = mesh(ball(0.04, 1, 0.5, 1.1, 12), mats.dogBrown, -0.06, 0.17, 0.06); patch2.rotation.z = 0.9; dog.add(patch2);
    // 胸口一撮白
    dog.add(mesh(ball(0.05, 1, 1.1, 0.7, 12), mats.dog, 0, 0.17, 0.12));
    const head = new THREE.Group(); head.position.set(0, 0.28, 0.15); dog.add(head); dparts.head = head;
    head.add(mesh(ball(0.078, 1.05, 0.95, 1, 20), mats.dog));
    head.add(mesh(ball(0.042, 1.05, 0.78, 1.15, 14), mats.dog, 0, -0.03, 0.068)); // 嘴
    head.add(mesh(ball(0.016, 1.2, 0.9, 1), mats.black, 0, -0.012, 0.115)); // 鼻子
    head.add(mesh(ball(0.036, 1, 1, 0.5, 12), mats.dogBrown, 0.035, 0.018, 0.05)); // 一只眼睛一圈棕
    for (const sx of [-1, 1]) {
      head.add(mesh(ball(0.011), mats.black, sx * 0.032, 0.018, 0.074));
      // 垂耳：长椭球挂在头两侧，往下垂、往外翻一点
      const ear = new THREE.Group(); ear.position.set(sx * 0.066, 0.035, -0.005); head.add(ear);
      const em = mesh(ball(0.034, 0.55, 1.45, 1.05, 14), mats.dogBrown, 0, -0.04, 0); ear.add(em);
      ear.rotation.z = sx * 0.28; dparts['ear' + sx] = ear;
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Group(); leg.position.set(sx * 0.048, 0.11, sz * 0.075);
      leg.add(mesh(cap(0.026, 0.06, 8), mats.dog, 0, -0.045, 0));
      leg.add(mesh(ball(0.03, 1, 0.6, 1.25), mats.dog, 0, -0.088, 0.008));
      dog.add(leg); dparts['leg' + sx + sz] = leg;
    }
    // 尾巴：往上翘的一小段弧，尾尖棕色
    const tail = new THREE.Group(); tail.position.set(0, 0.2, -0.14); dog.add(tail); dparts.tail = tail;
    const tc = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0, 0.05, -0.035), V3(0, 0.11, -0.04), V3(0, 0.15, -0.015)]);
    tail.add(mesh(new THREE.TubeGeometry(tc, 12, 0.02, 8, false), mats.dog));
    tail.add(mesh(ball(0.026, 1, 1.3, 1), mats.dogBrown, 0, 0.15, -0.015));
    shadowAll(dog);
  }
  dog.scale.setScalar(1.75);
  root.add(dog);

  // ---- 沿小路走：从前沿走到门口，停一下转身，再走回来 ----
  const pathCurve = new THREE.CatmullRomCurve3(TEX.PATH_PTS.map(([x, z]) => V3(x, 0, z)));
  const PL = pathCurve.getLength();
  const SPEED = 0.16;
  const U0 = 0.12, U1 = 0.86; // 走到的范围（不走出底座、不撞门）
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
    for (const who of [boy, girl]) {
      const off = who === girl ? Math.PI : 0;
      who.parts.legL.rotation.x = Math.sin(phase + off) * sw;
      who.parts.legR.rotation.x = -Math.sin(phase + off) * sw;
      who.g.position.y = st.moving ? Math.abs(Math.sin(phase + off)) * 0.018 : 0;
      who.parts.head.rotation.z = Math.sin(phase * 0.5 + off) * 0.04;
    }
    boy.parts.armR.rotation.x = -Math.sin(phase) * sw * 0.6;
    lamp.userData.l.rotation.z = Math.sin(t * 1.7) * 0.25; lamp.userData.l.rotation.x = Math.sin(t * 1.3 + 1) * 0.15;
    girlLight.intensity = 1.8 * (1 + 0.06 * Math.sin(t * 9.1) + 0.04 * Math.sin(t * 14.3));
    // 小狗跟在后面一点、偏一侧
    const du = (0.75 / PL) * (st.moving ? st.dir : (st.dir > 0 ? 1 : -1) * (1 - 2 * st.turn));
    const dp = posOn(st.u - du);
    const sideV = V3(Math.cos(yaw), 0, -Math.sin(yaw));
    dog.position.copy(dp).addScaledVector(sideV, 0.42 + 0.12 * Math.sin(t * 0.4));
    dog.position.y = groundY(dog.position.x, dog.position.z) + 0.02 + (st.moving ? Math.abs(Math.sin(t * 9)) * 0.02 : 0);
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
