// ---------------------------------------------------------------
// 入口：渲染器、相机（俯视约 40°，慢慢转，可拖动）、自适应画质
// ---------------------------------------------------------------
const params = new URLSearchParams(location.search);
const SHOT = params.has('shot'); // 截图模式：时间和机位固定
const mobile = params.has('mobile') || (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 820);

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: SHOT });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCF 才认 shadow.radius，边缘更软
renderer.toneMapping = THREE.NoToneMapping;
renderer.info.autoReset = false; // 一帧里有好几个后期 pass，手动清零才能统计整帧

let distScale = 1;
let dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.6 : 2);
const post = makePost(renderer, { mobile });

const status = document.getElementById('status');
status.textContent = '正在缝…… 0%';
if (SHOT) document.body.classList.add('shot');

const camera = new THREE.PerspectiveCamera(22, 1, 0.3, 90);
// 第九轮：横屏默认机位和概念图同角度（用地标拟合出来的：俯视 31°、视角 22°、距离 23）
const target = new THREE.Vector3(0.0, 0.3, -1.6);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const view = { az: 0.04, pitch: (31 * Math.PI) / 180, dist: 23, autoSpin: !SHOT && !reduceMotion };
const HERO_AZ = 0.04;

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  camera.aspect = w / h;
  // 竖屏：视角放宽一点，再按需要的水平视野把相机拉远，整块布才放得进画面
  const a = w / h;
  camera.fov = SHOT && params.has('fov') ? Number(params.get('fov')) : (a < 1 ? 34 : 22);
  // 竖屏（手机）：镜头抬高一点、近一点，布块在竖直方向占得更满，下面少一截空桌面；手指动过以后就不再改
  if (!view.touched) {
    const portrait = a < 1;
    view.pitch = ((portrait ? 38 : 31) * Math.PI) / 180;
    view.dist = portrait ? 18.5 : 23;
    target.set(portrait ? -1.2 : 0.0, portrait ? 0.9 : 0.3, portrait ? -1.0 : -1.6);
  }
  const needHalfTan = Math.tan((11 * Math.PI) / 180) * 1.5; // 横屏 3:2 时的水平半视角
  distScale = a < 1.5 ? Math.max(1, (needHalfTan / (Math.tan((camera.fov * Math.PI) / 360) * a)) * 0.7) : 1;
  camera.updateProjectionMatrix();
  post.setSize(Math.round(w * dpr), Math.round(h * dpr));
}

// 先让“正在缝”显示出来，再开始生成纹理（纹理生成会占住主线程一两秒）
// 加载：先下资源（发布版有进度），再解析模型、生成纹理
const bar = document.getElementById('bar');
const setProgress = (k, label) => { if (bar) bar.style.transform = `scaleX(${k.toFixed(3)})`; status.textContent = label || `正在缝…… ${Math.round(k * 100)}%`; };
requestAnimationFrame(() => setTimeout(async () => {
  await loadAssets((k) => setProgress(k * 0.85));
  setProgress(0.88, '正在缝…… 拆包');
  let sw = typeof SWATCH_SRC !== 'undefined' ? SWATCH_SRC : null;
  if (!sw) { // 发布版：小样是一个个 webp 文件
    const ks = Object.keys(ASSETS).filter((k) => k.startsWith('sw-'));
    if (ks.length) sw = Object.fromEntries(ks.map((k) => [k.slice(3, -5), URL.createObjectURL(new Blob([ASSETS[k]], { type: 'image/webp' }))]));
  }
  await loadDetails(sw);
  await loadFigures();
  setProgress(0.95, '正在缝…… 最后几针');
  await new Promise((r) => requestAnimationFrame(r));
  start();
}, 30));

function start() {
  const t0 = performance.now();
  const world = buildScene({ mobile });
  const buildMs = performance.now() - t0;
  resize();
  addEventListener('resize', resize);
  status.textContent = '';
  setProgress(1, '');
  document.body.classList.add('ready');

  // ---- 拖动旋转 / 滚轮与双指缩放 ----
  const pointers = new Map();
  let lastPinch = 0, idleT = 0;
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); view.autoSpin = false; idleT = 0; });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const [px, py] = pointers.get(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    view.touched = true;
    if (pointers.size === 1) {
      view.az -= (e.clientX - px) * 0.006;
      view.pitch = Math.min(1.2, Math.max(0.3, view.pitch + (e.clientY - py) * 0.004));
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (lastPinch) view.dist = Math.min(38, Math.max(10, view.dist * (lastPinch / d)));
      lastPinch = d;
    }
  });
  // 轻点（没拖动）= 吹散附近的萤火虫
  const downAt = new Map();
  canvas.addEventListener('pointerdown', (e) => downAt.set(e.pointerId, [e.clientX, e.clientY, performance.now()]));
  const up = (e) => {
    const d = downAt.get(e.pointerId); downAt.delete(e.pointerId);
    if (d && pointers.size === 1 && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 8 && performance.now() - d[2] < 450) {
      const r = canvas.getBoundingClientRect();
      world.onTap(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, camera);
    }
    pointers.delete(e.pointerId); if (pointers.size < 2) lastPinch = 0;
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.dist = Math.min(38, Math.max(10, view.dist * (1 + e.deltaY * 0.001))); }, { passive: false });

  // ---- 画质档位（省电模式）----
  // 0 全开；1 降分辨率；2 绒毛减半；3 关景深、泛光减半；4 绒毛全关、分辨率 1 倍
  const TIERS = [
    { dprMax: 2, fur: 1, dof: true, bloom: 1 },
    { dprMax: 1.5, fur: 1, dof: true, bloom: 1 },
    { dprMax: 1.5, fur: 0.5, dof: true, bloom: 1 },
    { dprMax: 1.25, fur: 0.5, dof: false, bloom: 0.6 },
    { dprMax: 1, fur: 0, dof: false, bloom: 0.6 },
  ];
  const lowEnd = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3;
  let tier = 0;
  function setTier(n) {
    tier = n;
    const T = TIERS[n];
    for (const m of FUR_MESHES) { m.count = Math.round(m.userData.layers * T.fur); m.visible = m.count > 0; }
    const want = Math.min(window.devicePixelRatio || 1, mobile ? 1.6 : 2, T.dprMax);
    if (Math.abs(want - dpr) > 0.01) { dpr = want; resize(); }
  }
  if (params.has('lite')) setTier(3); else if (lowEnd) setTier(2);

  // ---- 主循环 ----
  let last = null, foregroundTime = 0, t = SHOT ? Number(params.get('t') || 14) : 0;
  const frameTimes = [];
  const fpsEl = params.has('fps') ? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'fps' }) : null;
  let fpsAcc = 0, fpsN = 0;
  // 切回前台时重新取时间基准，避免把后台停顿算成掉帧。
  document.addEventListener('visibilitychange', () => { last = null; });
  function frame(now) {
    if (document.hidden) { last = null; requestAnimationFrame(frame); return; }
    // 只限制动画步长。帧率和画质判断都使用实际的前台帧间隔。
    const elapsed = last === null ? 0 : (now - last) / 1000;
    last = now;
    const dt = Math.min(0.05, elapsed);
    foregroundTime += elapsed;
    if (!SHOT) t += dt;
    if (!view.autoSpin && pointers.size === 0) { idleT += dt; if (idleT > 6 && !reduceMotion) view.autoSpin = true; }
    if (view.autoSpin) view.az += dt * 0.07;
    const az = SHOT ? Number(params.get('az') || HERO_AZ) : view.az;
    const pitch = SHOT && params.has('pitch') ? (Number(params.get('pitch')) * Math.PI) / 180 : view.pitch;
    const dist = (SHOT && params.has('dist') ? Number(params.get('dist')) : view.dist) * distScale;
    if (SHOT && params.has('tx')) target.set(Number(params.get('tx')), Number(params.get('ty') || 0.6), Number(params.get('tz')));
    camera.position.set(target.x + Math.sin(az) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(az) * Math.cos(pitch) * dist);
    camera.lookAt(target);
    renderer.info.reset();
    world.updaters.forEach((f) => f(t));
    world.fireflies.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    world.beforeRender(camera);
    post.render(world.scene, camera, t, { dofScale: params.has('nodof') ? 0 : 1, dof: TIERS[tier].dof, bloomScale: TIERS[tier].bloom });

    // 省电模式：每 90 帧看一次平均帧时，太慢就降一档（只降不升），前 25 秒内有效
    if (!SHOT && elapsed > 0 && foregroundTime < 25) {
      frameTimes.push(elapsed);
      if (frameTimes.length === 90) {
        const avg = frameTimes.slice(20).reduce((a, b) => a + b, 0) / 70;
        frameTimes.length = 0;
        if (avg > 1 / 40 && tier < TIERS.length - 1) setTier(tier + 1);
      }
    }
    if (fpsEl && elapsed > 0) { fpsAcc += elapsed; fpsN++; if (fpsAcc > 0.5) { fpsEl.textContent = `${Math.round(fpsN / fpsAcc)} fps · ${dpr.toFixed(1)}x · 档位 ${tier} · ${renderer.info.render.calls} calls`; fpsAcc = 0; fpsN = 0; } }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__diorama = { ready: true, buildMs, renderer, view, post, world, get dpr() { return dpr; } };
}
