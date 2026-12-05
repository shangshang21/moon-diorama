// ---------------------------------------------------------------
// 程序化布料纹理：全部在运行时用 Canvas 逐像素画出来，没有外部贴图。
// 每种布料返回颜色 + 高度，高度再算成法线贴图（缝线鼓起、绗缝鼓包、纱线起伏）。
// ---------------------------------------------------------------

// ---- 噪声 ----
function hash2(ix, iy, s) {
  let h = (ix * 374761393 + iy * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, s), b = hash2(ix + 1, iy, s), c = hash2(ix, iy + 1, s), d = hash2(ix + 1, iy + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(x, y, s, oct = 4) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += amp * vnoise(x * f, y * f, s + i * 17); f *= 2.03; amp *= 0.5; }
  return v;
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---- 纱线结构（返回 0..1 的高度，以及这根纱线的编号，用来给每根纱线一点色差）----
const W = { h: 0, id: 0 };
// 平纹：经纬交替上下
function weave(x, y, p) {
  const u = x / p, v = y / p;
  const iu = Math.floor(u), iv = Math.floor(v);
  const fu = u - iu, fv = v - iv;
  const prof = (t) => Math.pow(Math.sin(Math.PI * t), 0.7);
  if (((iu + iv) & 1) === 0) { W.h = prof(fu) * (0.55 + 0.45 * Math.sin(Math.PI * fv)); W.id = iu * 7 + 1; }
  else { W.h = prof(fv) * (0.55 + 0.45 * Math.sin(Math.PI * fu)); W.id = iv * 13 + 2; }
  return W;
}
// 针织：一列列 V 字形线圈
function knit(x, y, p, ph = 0.78) {
  const u = x / p, v = y / (p * ph);
  const iu = Math.floor(u), iv = Math.floor(v);
  const fu = u - iu, fv = v - iv;
  const leg = (cx, dx) => {
    // 线圈的一条腿：沿 (dx, 1) 方向拉长的椭圆
    const L = Math.hypot(dx, 1), ax = dx / L, ay = 1 / L;
    const qx = fu - cx, qy = fv - 0.5;
    const a = qx * ax + qy * ay, b = -qx * ay + qy * ax;
    const e = 1 - (a / 0.56) ** 2 - (b / 0.2) ** 2;
    if (e <= 0) return 0;
    const twist = 0.82 + 0.18 * Math.sin((a * 3 + b * 1.2) * 14);
    return Math.sqrt(e) * twist;
  };
  const l = leg(0.29, -0.42), r = leg(0.71, 0.42);
  W.h = Math.max(l, r); W.id = iu * 31 + iv * 3 + (l > r ? 0 : 1);
  return W;
}

// ---- 画布与贴图 ----
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// fn(x, y, out) 写 out[0..2] 颜色（0..255），out[3] 高度（任意单位，约 0..10）
function paint(w, h, fn) {
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h), d = img.data;
  const H = new Float32Array(w * h), out = [0, 0, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      fn(x, y, out);
      const i = y * w + x, j = i * 4;
      d[j] = out[0]; d[j + 1] = out[1]; d[j + 2] = out[2]; d[j + 3] = 255;
      H[i] = out[3];
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas: c, ctx, H, w, h };
}

// 绒毛：在颜色图上撒很多根短而弯的细纤维，让布面“起毛”
function fuzz(P, count, tint, alpha = 0.12, len = 7, seed = 3) {
  const ctx = P.ctx;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = hash2(i, 1, seed) * P.w, y = hash2(i, 2, seed) * P.h;
    const a = hash2(i, 3, seed) * Math.PI * 2, l = len * (0.4 + hash2(i, 4, seed));
    const light = hash2(i, 5, seed) > 0.45;
    ctx.strokeStyle = light ? `rgba(${tint[0]},${tint[1]},${tint[2]},${alpha})` : `rgba(20,16,10,${alpha * 0.7})`;
    ctx.lineWidth = 0.6 + hash2(i, 6, seed) * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
}

function normalCanvas(P, strength = 1) {
  const { w, h, H } = P;
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) {
    const ym = ((y - 1 + h) % h) * w, yp = ((y + 1) % h) * w, y0 = y * w;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w, xp = (x + 1) % w;
      const dx = (H[y0 + xp] - H[y0 + xm]) * 0.5 * strength;
      const dy = (H[yp + x] - H[ym + x]) * 0.5 * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const j = (y0 + x) * 4;
      // 画布 y 向下 = 纹理 v 向下；three 的 flipY 会把它翻过来，所以绿色通道取 +dy
      d[j] = (-dx * inv * 0.5 + 0.5) * 255;
      d[j + 1] = (dy * inv * 0.5 + 0.5) * 255;
      d[j + 2] = (inv * 0.5 + 0.5) * 255;
      d[j + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function toTexture(canvas, { srgb = true, repeat = 1, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// ---- 小块可平铺的布料（物件用）----
// kind: 'linen' | 'knit' | 'gingham' | 'tweed' | 'plaid'
function swatch(kind, opt) {
  const size = opt.size || 256, s = opt.seed || 1;
  const base = hex(opt.color), alt = hex(opt.alt ?? 0xeee4cc), dark = opt.dark != null ? hex(opt.dark) : mix3(base, [0, 0, 0], 0.35);
  const p = opt.period || 6;
  const P = paint(size, size, (x, y, o) => {
    let col, h;
    if (kind === 'cable') {
      // 麻花针织：每一组 = 两列罗纹 + 一股两根交叉的麻花 + 反针底（横向小鼓包）
      const C = opt.cell || 64, T = opt.twist || 56;
      const lx = ((x % C) + C) % C, cx = C / 2;
      const kk = knit(x, y, opt.period || 5);
      const kh = kk.h, kid = kk.id;
      const ph = (y / T) * Math.PI * 2;
      const A = C * 0.12, sw = C * 0.15;
      const x1 = cx + A * Math.sin(ph), x2 = cx - A * Math.sin(ph);
      const prof = (d) => { const e = 1 - (d / sw) ** 2; return e > 0 ? Math.pow(e, 0.6) : 0; };
      // 交叉点在 y = k·T/2，谁压在上面一次一换
      const kc = Math.round(y / (T / 2)), dc = (y - kc * T / 2) / (T * 0.17);
      const cw = Math.exp(-dc * dc), s1 = (kc & 1) ? -1 : 1;
      const h1 = prof(lx - x1) * (1 + 0.5 * cw * s1), h2 = prof(lx - x2) * (1 - 0.5 * cw * s1);
      let hh = Math.max(h1, h2);
      hh = hh > 0 ? 0.35 + hh * (0.72 + 0.3 * kh) : 0;
      // 两侧罗纹（两列凸起的下针）
      const re = Math.min(lx, C - lx), rp = C * 0.075;
      if (re < rp * 2) { const f = (re % rp) / rp; hh = Math.max(hh, Math.pow(Math.sin(Math.PI * f), 0.7) * (0.55 + 0.35 * kh)); }
      // 反针底：一排排横向小鼓包
      const purl = 0.12 + 0.16 * Math.pow(Math.abs(Math.sin(Math.PI * y / 3.2 + vnoise(x * 0.3, y * 0.2, s) * 2)), 0.8);
      h = Math.max(hh, purl);
      const jit = (hash2(kid, 0, s) - 0.5) * 0.1;
      col = mix3(dark, base, clamp01(0.18 + 0.75 * h / 1.3));
      col = mix3(col, jit > 0 ? [255, 255, 255] : [0, 0, 0], Math.abs(jit));
      h *= 2.6;
    } else if (kind === 'rib') {
      // 1×1 罗纹：凸起的下针列和凹下去的上针列交替（袖口、下摆、帽檐）
      const kk = knit(x, y, p);
      const ci = Math.floor(x / p);
      if (ci % 2 === 0) { h = 0.4 + kk.h; col = mix3(dark, base, 0.4 + 0.6 * kk.h); }
      else { h = 0.15 + 0.15 * Math.abs(Math.sin(Math.PI * y / (p * 0.5))); col = mix3(dark, base, 0.2); }
      h *= 2.2;
    } else if (kind === 'knit') {
      const k = knit(x, y, p);
      const jit = (hash2(k.id, 0, s) - 0.5) * 0.12;
      col = mix3(dark, base, 0.35 + 0.65 * k.h);
      col = mix3(col, [255, 255, 255], Math.max(0, jit));
      col = mix3(col, [0, 0, 0], Math.max(0, -jit));
      h = k.h * 2.2;
    } else {
      const wv = weave(x, y, p);
      const slub = (vnoise(x * 0.07, y * 0.6, s + wv.id) - 0.5) * 0.18 + (hash2(wv.id, 1, s) - 0.5) * 0.1;
      if (kind === 'gingham') {
        const c = opt.check || 32;
        const bx = Math.floor(x / c) & 1, by = Math.floor(y / c) & 1;
        col = bx && by ? base : bx || by ? mix3(base, alt, 0.5) : alt;
      } else if (kind === 'plaid') {
        const c = opt.check || 64;
        const fx = (x % c) / c, fy = (y % c) / c;
        const band = (f) => (f < 0.3 ? 1 : f > 0.46 && f < 0.52 ? 0.6 : 0);
        const bx = band(fx), by = band(fy);
        col = mix3(base, dark, Math.max(bx, by) * 0.6 + bx * by * 0.3);
        const line = (f) => Math.abs(f - 0.75) < 0.025;
        if (line(fx) || line(fy)) col = alt;
      } else if (kind === 'tweed') {
        const m = fbm(x * 0.03, y * 0.03, s, 3);
        col = mix3(dark, base, 0.3 + m);
        const fl = hash2(Math.floor(x / 2), Math.floor(y / 2), s + 9);
        if (fl > 0.985) col = alt; else if (fl < 0.03) col = mix3(col, [0, 0, 0], 0.4);
      } else col = base;
      col = mix3(col, [0, 0, 0], (1 - wv.h) * 0.42);
      col = mix3(col, slub > 0 ? [255, 255, 255] : [0, 0, 0], Math.abs(slub));
      h = wv.h * 1.4;
    }
    // 纹理边缘的走线（opt.border：离边多少像素缝一圈虚线）
    if (opt.border) {
      const bd = opt.border, e = Math.min(x, y, size - 1 - x, size - 1 - y);
      const along = (x < bd + 3 || x > size - bd - 4) ? y : x;
      if (Math.abs(e - bd) < 2.2 && (along % 18) < 10) { col = hex(0xefe5cc); h += 2.5; }
    }
    o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = h;
  });
  if (opt.fuzz !== 0) fuzz(P, (size * size) / 90, mix3(base, [255, 255, 255], 0.4).map(Math.round), 0.1, p * 1.2, s);
  return {
    map: toTexture(P.canvas, { repeat: opt.repeat || 1 }),
    normalMap: toTexture(normalCanvas(P, opt.normal ?? 1.2), { srgb: false, repeat: opt.repeat || 1 }),
  };
}

// ---- 拼布地面：一整张，覆盖世界坐标 x,z ∈ [-HALF, HALF] ----
const GROUND_HALF = 6.7;
// 第九轮：布块的形状从椭圆改成圆角矩形（超椭圆，指数 3），照概念图：后面左边能放下房子和树
// 中心往后挪一点（cz），按概念图同角度机位反推：前沿到 z≈4.6，左后角要放得下房子和一棵树
// 第十轮：前半圈换成更圆的指数（nf），前面两个角收圆，桌面从画面左下、右下角露出来，像概念图里放在木桌上的一块布；后半圈照旧方一点，放得下房子和树
const ISLAND = { a: 6.2, b: 4.9, n: 3, nf: 2.05, cz: -0.3 };
function islandR(x, z) { const n = z > ISLAND.cz ? ISLAND.nf : ISLAND.n; return Math.pow(Math.pow(Math.abs(x / ISLAND.a), n) + Math.pow(Math.abs((z - ISLAND.cz) / ISLAND.b), n), 1 / n); }
// 方向 phi、相对半径 rr 处的点（rr=1 在边上）
function islandEdge(phi, rr = 1) {
  const c = Math.cos(phi), s = Math.sin(phi);
  const n = s > 0 ? ISLAND.nf : ISLAND.n;
  const k = 1 / Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(s), n), 1 / n);
  return [ISLAND.a * rr * c * k, ISLAND.b * rr * s * k + ISLAND.cz];
}
// 小路：从前沿弯到小屋门口（世界坐标）。第九轮照概念图重摆：从前沿偏左上来，弯一下到右转向门口
const PATH_PTS = [[-1.9, 5.1], [-1.85, 3.9], [-1.3, 2.6], [-0.85, 1.4], [-0.95, 0.3], [-1.3, -0.9], [-1.6, -1.8]];
// 湖：右后方一大片，岸线带一点起伏。返回 0（陆地）到 1（水下）
const LAKE = { cx: 3.9, cz: -2.6, rx: 4.1, rz: 3.6 };
function lakeMask(x, z) {
  const dx = (x - LAKE.cx) / LAKE.rx, dz = (z - LAKE.cz) / LAKE.rz;
  const a = Math.atan2(dz, dx);
  const d = Math.hypot(dx, dz) + 0.05 * Math.sin(a * 5 + 1) + 0.03 * Math.sin(a * 11);
  return smooth(1.0, 0.82, d);
}
const PATH_HALF = 0.42;
function pathDist(x, z) {
  let best = 1e9;
  for (let i = 0; i < PATH_PTS.length - 1; i++) {
    const [ax, az] = PATH_PTS[i], [bx, bz] = PATH_PTS[i + 1];
    const vx = bx - ax, vz = bz - az, wx = x - ax, wz = z - az;
    const t = clamp01((wx * vx + wz * vz) / (vx * vx + vz * vz));
    best = Math.min(best, Math.hypot(wx - vx * t, wz - vz * t));
  }
  return best;
}

function groundTexture(size) {
  const ppu = size / (GROUND_HALF * 2); // 每个世界单位多少像素
  // 小路的距离场：先在粗网格上算，再双线性插值
  const G = 160, sdf = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const x = (i / (G - 1) - 0.5) * GROUND_HALF * 2, z = (j / (G - 1) - 0.5) * GROUND_HALF * 2;
    // 路要弯得自然：在折线上叠一点低频扰动
    sdf[j * G + i] = pathDist(x + 0.12 * Math.sin(z * 1.7), z);
  }
  const sampleSdf = (u, v) => {
    const fx = u * (G - 1), fy = v * (G - 1);
    const ix = Math.min(G - 2, Math.floor(fx)), iy = Math.min(G - 2, Math.floor(fy));
    const tx = fx - ix, ty = fy - iy, k = iy * G + ix;
    return (sdf[k] * (1 - tx) + sdf[k + 1] * tx) * (1 - ty) + (sdf[k + G] * (1 - tx) + sdf[k + G + 1] * tx) * ty;
  };

  // 拼布块：把一大块布反复横竖切开，得到大小不一的长方形（像真拼布被子），整体再转一个小角度
  // 第九轮：照概念图往橄榄绿、苔绿靠（少一点蓝、暖一点）
  const greens = [hex(0x56692a), hex(0x6c8034), hex(0x43562a), hex(0x87913e), hex(0x4f652c), hex(0x76883c)];
  const cream = hex(0xe4dcbc), thread = hex(0xf1e8d0), tan = hex(0x9c8156), tanDark = hex(0x5a4228);
  const ROT = 0.21, cr = Math.cos(ROT), sr = Math.sin(ROT), C0 = size / 2;
  const rects = [];
  (function split(x0, y0, x1, y1, depth, seed) {
    const w = x1 - x0, h = y1 - y0, big = Math.max(w, h) / ppu;
    const stop = big < 0.8 || (big < 1.6 && hash2(seed, depth, 61) < 0.5); // 第九轮：布块切小一点，像概念图里密密的小块
    if (stop) { rects.push([x0, y0, x1, y1]); return rects.length - 1; }
    const t = 0.34 + hash2(seed, depth, 62) * 0.32;
    if (w > h) { const m = x0 + w * t; split(x0, y0, m, y1, depth + 1, seed * 2 + 1); split(m, y0, x1, y1, depth + 1, seed * 2 + 2); }
    else { const m = y0 + h * t; split(x0, y0, x1, m, depth + 1, seed * 2 + 1); split(x0, m, x1, y1, depth + 1, seed * 2 + 2); }
  })(-size * 0.25, -size * 0.25, size * 1.25, size * 1.25, 0, 1);
  // 粗网格加速：记下每个格子可能落在哪些长方形里
  const AG = 64, acc = Array.from({ length: AG * AG }, () => []);
  const span = size * 1.5, a0 = -size * 0.25;
  rects.forEach((r, i) => {
    const i0 = Math.max(0, Math.floor((r[0] - a0) / span * AG)), i1 = Math.min(AG - 1, Math.floor((r[2] - a0) / span * AG));
    const j0 = Math.max(0, Math.floor((r[1] - a0) / span * AG)), j1 = Math.min(AG - 1, Math.floor((r[3] - a0) / span * AG));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) acc[j * AG + k].push(i);
  });
  const vor = { ci: 0, cj: 0, edge: 0, along: 0, rx: 0, ry: 0 };
  function voronoi(x, y) {
    const rx = (x - C0) * cr - (y - C0) * sr + C0, ry = (x - C0) * sr + (y - C0) * cr + C0;
    const k = Math.min(AG - 1, Math.max(0, Math.floor((rx - a0) / span * AG))) + Math.min(AG - 1, Math.max(0, Math.floor((ry - a0) / span * AG))) * AG;
    let id = 0;
    for (const i of acc[k]) { const r = rects[i]; if (rx >= r[0] && rx < r[2] && ry >= r[1] && ry < r[3]) { id = i; break; } }
    const r = rects[id];
    const dl = rx - r[0], dr = r[2] - rx, dt = ry - r[1], db = r[3] - ry;
    const e = Math.min(dl, dr, dt, db);
    vor.ci = id; vor.cj = 0; vor.edge = e; vor.along = e === dl || e === dr ? ry : rx; vor.rx = rx; vor.ry = ry;
    return vor;
  }
  // 每块布的面料：0 格子 1 花呢 2 碎花平纹 3 针织 4 苏格兰格
  const kindOf = (ci, cj) => { const r = hash2(ci, cj, 77); return r < 0.13 ? 0 : r < 0.45 ? 1 : r < 0.66 ? 2 : r < 0.9 ? 3 : 4; };

  const lift = new Float32Array(size * size); // 绗缝鼓包的高度，给地面网格做真位移
  const P = paint(size, size, (x, y, o) => {
    const u = x / size, v = y / size;
    const wx = (u - 0.5) * GROUND_HALF * 2, wz = (v - 0.5) * GROUND_HALF * 2;
    const lm = lakeMask(wx, wz);
    const pd = sampleSdf(u, v) * ppu; // 离小路中心线的像素距离
    const halfPx = PATH_HALF * ppu;
    let col, h;

    const V = voronoi(x, y);
    const pi = V.ci, pj = V.cj, ds = V.edge;
    const kind = kindOf(pi, pj);
    const g0 = greens[Math.floor(hash2(pi, pj, 5) * greens.length)], gTone = (hash2(pi, pj, 6) - 0.5) * 0.12;
    // 绗缝鼓包：块中间鼓起，接缝处压下去
    const pillow = smooth(0, 0.42 * ppu, ds);
    // 纹路跟着布块方向；针织块有一半竖着放
    const flip = kind === 3 && hash2(pi, pj, 8) > 0.5;
    const rx = flip ? V.ry : V.rx, ry = flip ? V.rx : V.ry;

    if (kind === 0 || kind === 4) {
      const wv = weave(rx, ry, 4);
      if (kind === 0) {
        const c = 13, bx = Math.floor(rx / c) & 1, by = Math.floor(ry / c) & 1;
        col = bx && by ? g0 : bx || by ? mix3(g0, cream, 0.3) : mix3(cream, g0, 0.5);
      } else {
        const c = 58, fx = (((rx % c) + c) % c) / c, fy = (((ry % c) + c) % c) / c;
        const band = (f) => (f < 0.32 ? 1 : f > 0.48 && f < 0.54 ? 0.6 : 0);
        col = mix3(g0, mix3(g0, [10, 20, 5], 0.6), Math.max(band(fx), band(fy)) * 0.6 + band(fx) * band(fy) * 0.25);
        if (Math.abs(fx - 0.76) < 0.025 || Math.abs(fy - 0.76) < 0.025) col = mix3(col, [225, 205, 120], 0.8);
      }
      col = mix3(col, [0, 0, 0], (1 - wv.h) * 0.35);
      h = wv.h * 1.1;
    } else if (kind === 3) {
      const k = knit(rx, ry, 9);
      col = mix3(mix3(g0, [0, 0, 0], 0.45), g0, 0.3 + 0.7 * k.h);
      col = mix3(col, [255, 255, 255], (hash2(k.id, 4, 9) - 0.5) * 0.12 + 0.03);
      h = k.h * 2.0;
    } else {
      const wv = weave(rx, ry, 5);
      const m = fbm(x * 0.012, y * 0.012, pi * 7 + pj, 3);
      col = mix3(mix3(g0, [0, 0, 0], 0.25), mix3(g0, [235, 240, 160], 0.15), m);
      if (kind === 1) {
        const fl = hash2(Math.floor(rx / 2), Math.floor(ry / 2), 31);
        if (fl > 0.985) col = mix3(col, [225, 215, 120], 0.65); else if (fl < 0.02) col = mix3(col, [0, 0, 0], 0.35);
      }
      col = mix3(col, [0, 0, 0], (1 - wv.h) * 0.4);
      col = mix3(col, [255, 255, 255], (hash2(wv.id, pi, 3) - 0.5) * 0.12 + 0.02);
      h = wv.h * 1.2;
      if (kind === 2) {
        // 十字绣小白花：每块布里稀疏几朵
        const cs = 46, cx = Math.floor(x / cs), cy = Math.floor(y / cs);
        if (hash2(cx, cy, 91) > 0.7) {
          const ox = (hash2(cx, cy, 92) * 0.6 + 0.2) * cs, oy = (hash2(cx, cy, 93) * 0.6 + 0.2) * cs;
          const lx = x - cx * cs - ox, ly = y - cy * cs - oy, r = Math.hypot(lx, ly);
          if (r < 7) {
            const a = Math.atan2(ly, lx), petal = Math.abs(Math.cos(a * 2.5));
            if (r < 2.2) { col = hex(0xe8c14a); h += 2.4; }
            else if (r < 3 + petal * 4) { col = mix3([248, 246, 236], [200, 196, 180], r / 8); h += 2.2 * (1 - r / 8); }
          }
        }
      }
    }
    col = mix3(col, gTone > 0 ? [255, 250, 220] : [0, 0, 0], Math.abs(gTone));
    h = pillow * 5 + h;
    let lf = pillow;
    // 接缝的沟和缝份阴影
    col = mix3(col, [0, 0, 0], (1 - smooth(0, 7, ds)) * 0.5 + (1 - pillow) * 0.12);
    // 第十轮：接缝旁的平针不再画在贴图里，改成真的 3D 针脚（见 scene.js 的 patchStitches），这里只留针眼旁一点压痕

    // 小路：浅褐色粗纹布，两边各一道针脚
    if (pd < halfPx + 6) {
      const k = (x * 0.8 + y * 0.6), kk = (-x * 0.6 + y * 0.8);
      const wv = weave(k, kk, 6);
      const m = fbm(x * 0.02, y * 0.02, 55, 3);
      let pc = mix3(tanDark, tan, 0.35 + 0.6 * wv.h);
      pc = mix3(pc, [200, 180, 140], m * 0.3);
      pc = mix3(pc, [255, 255, 255], (hash2(wv.id, 7, 7) - 0.5) * 0.14 + 0.03);
      let ph = 4 + wv.h * 1.6 + smooth(halfPx + 4, halfPx - 10, pd) * 2;
      const edge = halfPx - 9;
      if (Math.abs(pd - edge) < 2 && (y * 0.7 + x * 0.7) % 16 < 9) { pc = thread; ph += 2.2; }
      const t = smooth(halfPx + 5, halfPx - 1, pd);
      col = mix3(col, pc, t); h = h * (1 - t) + ph * t; lf = lf * (1 - t) + 0.45 * t;
      // 路边压一道缝
      col = mix3(col, [0, 0, 0], (1 - smooth(0, 4, Math.abs(pd - halfPx))) * 0.4);
    }
    // 布块的侧面（肩往外）：一圈绿白格子布，和地面之间压一道缝
    {
      const rr = islandR(wx, wz);
      if (rr > 0.925) {
        const t = smooth(0.925, 0.945, rr);
        const c = 12, bx = Math.floor(x / c) & 1, by = Math.floor(y / c) & 1;
        const wv = weave(x, y, 4);
        let gc = bx && by ? hex(0x45622a) : bx || by ? mix3(hex(0x45622a), cream, 0.45) : mix3(cream, hex(0x45622a), 0.08);
        gc = mix3(gc, [0, 0, 0], (1 - wv.h) * 0.3);
        col = mix3(col, gc, t); h = h * (1 - t) + (wv.h * 1.2 + 3) * t; lf *= 1 - t;
        col = mix3(col, [0, 0, 0], (1 - smooth(0, 0.006, Math.abs(rr - 0.935))) * 0.45);
      }
    }
    // 湖底：深蓝，不鼓
    if (lm > 0.3) { const t = smooth(0.3, 0.7, lm); col = mix3(col, [18, 26, 58], t); lf *= 1 - t; }
    lift[y * size + x] = lf;
    o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = h;
  });
  fuzz(P, (size * size) / 55, [210, 225, 160], 0.11, 6, 21);
  return {
    // 第十轮：拼布块的长方形（旋转后的像素坐标），场景里沿每块布的边缝一圈真针脚
    patches: { rects, ROT, C0, size },
    map: toTexture(P.canvas, { aniso: 16 }),
    normalMap: toTexture(normalCanvas(P, 1.1), { srgb: false, aniso: 16 }),
    // 世界坐标取鼓包高度（双线性）
    liftAt(x, z) {
      const fx = Math.max(0, Math.min(size - 1.001, (x / (GROUND_HALF * 2) + 0.5) * size - 0.5));
      const fy = Math.max(0, Math.min(size - 1.001, (z / (GROUND_HALF * 2) + 0.5) * size - 0.5));
      const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, k = iy * size + ix;
      return (lift[k] * (1 - tx) + lift[k + 1] * tx) * (1 - ty) + (lift[k + size] * (1 - tx) + lift[k + size + 1] * tx) * ty;
    },
  };
}

// 天幕：深蓝棉布，斜向绗缝，绣上四角星
function skyTexture(w, h) {
  const stars = [];
  for (let i = 0; i < 26; i++) stars.push([hash2(i, 1, 70) * w, hash2(i, 2, 70) * h * 0.85, 5 + hash2(i, 3, 70) * 9]);
  const P = paint(w, h, (x, y, o) => {
    const wv = weave(x, y, 4);
    const m = fbm(x * 0.01, y * 0.01, 71, 3);
    let col = mix3([10, 16, 44], [26, 38, 86], m * 0.9);
    col = mix3(col, [0, 0, 0], (1 - wv.h) * 0.35);
    let hh = wv.h;
    // 斜向绗缝线：压下去，留一道浅色针脚
    const q = 46, a = ((x + y) % q + q) % q, b = ((x - y) % q + q) % q;
    const dq = Math.min(a, q - a, b, q - b);
    hh += smooth(0, 14, dq) * 4;
    col = mix3(col, [0, 0, 0], (1 - smooth(0, 4, dq)) * 0.35);
    if (dq < 1.2 && ((x + y * 0.3) % 11) < 6) { col = mix3(col, [70, 84, 130], 0.45); hh += 1.0; }
    for (const [sx, sy, sr] of stars) {
      const dx = x - sx, dy = y - sy;
      if (Math.abs(dx) > sr || Math.abs(dy) > sr) continue;
      // 四角星：两条细菱形相交
      const star = Math.max(1 - (Math.abs(dx) / (sr * 0.22) + Math.abs(dy) / sr), 1 - (Math.abs(dy) / (sr * 0.22) + Math.abs(dx) / sr));
      if (star > 0) { col = mix3([238, 205, 120], [255, 240, 190], star); hh += 2 + star * 2; }
    }
    o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = hh;
  });
  fuzz(P, (w * h) / 120, [90, 110, 170], 0.12, 6, 72);
  const map = toTexture(P.canvas, { aniso: 4 }); map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  return { map, normalMap: toTexture(normalCanvas(P, 1.0), { srgb: false, aniso: 4 }), stars };
}

// 绗缝小山：底色 + 一道道起伏的横向绗缝沟，沟边一行虚线针脚
function quiltTexture(color, dark, seed = 1) {
  const size = 256, base = hex(color), dk = hex(dark), thread = [230, 222, 196];
  const P = paint(size, size, (x, y, o) => {
    const wv = weave(x, y, 4);
    const wave = y + 6 * Math.sin((x / size) * Math.PI * 2 * 2 + seed) + 3 * Math.sin((x / size) * Math.PI * 2 * 5);
    const q = 42, f = ((wave % q) + q) % q, dq = Math.min(f, q - f);
    let col = mix3(dk, base, 0.35 + 0.65 * smooth(0, 16, dq));
    col = mix3(col, [0, 0, 0], (1 - wv.h) * 0.3);
    let h = smooth(0, 18, dq) * 5 + wv.h;
    if (Math.abs(dq - 7) < 1.3 && (x % 14) < 8) { col = mix3(thread, col, 0.25); h += 1.5; }
    o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = h;
  });
  fuzz(P, 900, mix3(base, [255, 255, 255], 0.4).map(Math.round), 0.1, 6, seed + 80);
  return { map: toTexture(P.canvas, { repeat: 1 }), normalMap: toTexture(normalCanvas(P, 1.2), { srgb: false, repeat: 1 }) };
}

// 绒毛噪声：每个像素一根纤维的“长度”，壳层按它决定画不画
function furTexture(size = 256) {
  const d = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.pow(hash2(i % size, Math.floor(i / size), 99), 1.8) * 255;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// 木桌
function woodTexture(size) {
  const P = paint(size, size, (x, y, o) => {
    const g = fbm(x * 0.004, y * 0.05, 4, 4);
    const ring = Math.sin((y * 0.06 + g * 9) * 1.0) * 0.5 + 0.5;
    const fine = vnoise(x * 0.02, y * 0.9, 8);
    let c = mix3(hex(0x2a170d), hex(0x4a2c18), ring * 0.6 + fine * 0.3);
    c = mix3(c, hex(0x1a0e07), smooth(0.6, 1, vnoise(x * 0.01, y * 0.2, 11)) * 0.5);
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = ring * 0.6 + fine * 0.4;
  });
  return { map: toTexture(P.canvas, { repeat: 3 }), normalMap: toTexture(normalCanvas(P, 0.6), { srgb: false, repeat: 3 }) };
}

// 窗户：暖光玻璃 + 十字窗棂（emissive 用同一张，窗棂处为黑）
function windowTexture() {
  const s = 128, c = makeCanvas(s, s), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s * 0.7);
  g.addColorStop(0, '#fff3c4'); g.addColorStop(0.5, '#ffc768'); g.addColorStop(1, '#e98a2c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#3a2214';
  ctx.fillRect(s / 2 - 6, 0, 12, s); ctx.fillRect(0, s / 2 - 6, s, 12);
  ctx.lineWidth = 14; ctx.strokeStyle = '#4a2c18'; ctx.strokeRect(0, 0, s, s);
  return toTexture(c, { aniso: 4 });
}

// 烟和小毛球用的“羊毛”球面：浅灰、蓬松
function woolTexture() {
  const P = paint(128, 128, (x, y, o) => {
    const n = fbm(x * 0.08, y * 0.08, 3, 4);
    const c = mix3([150, 150, 150], [235, 232, 225], n);
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = n * 3;
  });
  fuzz(P, 900, [255, 255, 255], 0.25, 9, 5);
  return { map: toTexture(P.canvas, { aniso: 2 }), normalMap: toTexture(normalCanvas(P, 1.5), { srgb: false, aniso: 2 }) };
}

// 拼缝墙布：一张图反复横竖切成大小不一的布块，每块不同的米色平纹或粗呢，
// 块和块之间一道压下去的接缝，离缝几个像素再缝一圈虚线针脚；切线都落在图边上，所以能无缝平铺
function patchworkTexture(size = 512, seed = 9) {
  const rects = [];
  const split = (x, y, w, h, d) => {
    const r = hash2(x + d * 7, y + 3, seed);
    if (d >= 4 || (w < 140 && h < 140) || (d >= 2 && r < 0.3)) { rects.push([x, y, w, h]); return; }
    if (w >= h) { const k = Math.round(w * (0.32 + 0.36 * r)); split(x, y, k, h, d + 1); split(x + k, y, w - k, h, d + 1); }
    else { const k = Math.round(h * (0.32 + 0.36 * r)); split(x, y, w, k, d + 1); split(x, y + k, w, h - k, d + 1); }
  };
  split(0, 0, size, size, 0);
  const pal = [0xe8dcc0, 0xdccdaa, 0xefe5ce, 0xd6c49e, 0xe4d2b0, 0xcfbf9c].map(hex);
  const thread = hex(0xf4ecd8);
  const P = paint(size, size, (x, y, o) => {
    let ri = 0;
    for (let i = 0; i < rects.length; i++) { const r = rects[i]; if (x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]) { ri = i; break; } }
    const [rx, ry, rw, rh] = rects[ri];
    const base = pal[ri % pal.length], dark = mix3(base, [60, 40, 20], 0.45);
    const tweedy = hash2(ri, 5, seed) > 0.6;
    const wv = weave(x, y, tweedy ? 3 : 4);
    let col = mix3(dark, base, 0.45 + 0.55 * wv.h);
    if (tweedy) { const fl = hash2(x >> 1, y >> 1, seed + ri); if (fl > 0.97) col = mix3(col, [120, 90, 60], 0.5); }
    col = mix3(col, [0, 0, 0], (vnoise(x * 0.02, y * 0.02, seed + ri) - 0.5) * 0.12);
    let h = wv.h * 1.2;
    const ex = Math.min(x - rx, rx + rw - 1 - x), ey = Math.min(y - ry, ry + rh - 1 - y), e = Math.min(ex, ey);
    // 接缝：边上压下去一道，颜色暗一点；布块中间微微鼓起
    h += 1.6 * smooth(0, 26, e);
    if (e < 3) { col = mix3(col, [40, 28, 16], 0.45 * (1 - e / 3)); h -= 1.2; }
    const along = ex < ey ? y : x;
    if (Math.abs(e - 9) < 1.6 && (along % 16) < 9) { col = thread; h += 1.8; }
    o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = h;
  });
  fuzz(P, (size * size) / 120, [250, 244, 230], 0.08, 6, seed);
  return { map: toTexture(P.canvas), normalMap: toTexture(normalCanvas(P, 1.4), { srgb: false }) };
}

// 第十轮：线的斜纹（两股拧在一起），给 3D 针脚用；u 绕线一圈，v 顺着线
let PLY = null;
function plyTexture() {
  if (PLY) return PLY;
  const N = 64;
  const P = paint(N, N, (x, y, o) => {
    const f = ((x / N) * 2 + (y / N) * 3) % 1; // 绕一圈两股，顺着线走三圈
    const h = Math.pow(Math.sin(f * Math.PI), 0.6);
    const c = 150 + 105 * h;
    o[0] = c; o[1] = c; o[2] = c * 0.97; o[3] = h * 3;
  });
  const map = toTexture(P.canvas, {}); const normalMap = toTexture(normalCanvas(P, 1.5), { srgb: false });
  map.wrapS = map.wrapT = normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  PLY = { map, normalMap };
  return PLY;
}
const TEX = { plyTexture, pathDist, islandR, islandEdge, ISLAND, patchworkTexture, swatch, quiltTexture, groundTexture, woodTexture, windowTexture, woolTexture, skyTexture, furTexture, lakeMask, LAKE, GROUND_HALF, PATH_PTS, PATH_HALF, fbm, vnoise, hash2, normalCanvas, toTexture, makeCanvas };
