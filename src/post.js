// ---------------------------------------------------------------
// 后期：移轴景深（中间清楚、上下和四角虚）+ 泛光 + 暗角 + ACES + 颗粒
// 思路参考 Papertrails（MIT）的 post.js：屏幕空间的移轴 CoC、金角盘形采样、高光加权、
// 低分辨率泛光。代码是这里重新写的简化版，没有用景深贴图。
// ---------------------------------------------------------------
const POST_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COC_GLSL = `
uniform vec4 uFocus; // x: 焦点 y, y: 清晰带半宽, z: 过渡宽度, w: 下方（近处）增益
float cocAt(vec2 uv){
  float dy = uv.y - uFocus.x;
  float dx = (uv.x - 0.5) * 0.3; // 第十一轮：左右两角少糊
  float d = length(vec2(dx, dy * (dy < 0.0 ? uFocus.w : 0.62)));
  return clamp((d - uFocus.y) / uFocus.z, 0.0, 1.0);
}`;

function makePost(renderer, { mobile }) {
  const isGL2 = renderer.capabilities.isWebGL2;
  const rt = (w, h, samples = 0) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0 || false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const T = {};
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: POST_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });

  const focus = { value: new THREE.Vector4(0.48, 0.36, 0.34, 0.75) }; // 第十一轮：清晰带放宽、近处增益降低，只让最远和最前沿轻微虚

  // 1) 降到一半分辨率（顺便 4 点平均）
  const mDown = mat(`varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel;
    void main(){ vec3 c = texture2D(tSrc, vUv + uTexel*vec2(-0.5,-0.5)).rgb + texture2D(tSrc, vUv + uTexel*vec2(0.5,-0.5)).rgb
      + texture2D(tSrc, vUv + uTexel*vec2(-0.5,0.5)).rgb + texture2D(tSrc, vUv + uTexel*vec2(0.5,0.5)).rgb;
      gl_FragColor = vec4(c*0.25, 1.0); }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });

  // 2) 景深：金角盘形采样，亮的点权重大（灯笼和窗户虚化成光斑）
  const TAPS = mobile ? 16 : 28;
  const mDof = mat(`varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uMaxR; ${COC_GLSL}
    void main(){
      float coc = cocAt(vUv);
      float r = coc * uMaxR;
      vec3 acc = vec3(0.0); float wsum = 0.0;
      for (int i = 0; i < ${TAPS}; i++){
        float fi = float(i);
        float rr = sqrt((fi + 0.5) / ${TAPS}.0) * r;
        float a = fi * 2.39996323;
        vec2 o = vec2(cos(a), sin(a)) * rr * uTexel;
        vec3 s = texture2D(tSrc, vUv + o).rgb;
        float l = dot(s, vec3(0.299, 0.587, 0.114));
        float w = 1.0 + 1.6 * smoothstep(0.8, 3.0, l);
        acc += s * w; wsum += w;
      }
      gl_FragColor = vec4(acc / wsum, coc);
    }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uMaxR: { value: 10 }, uFocus: focus });

  // 3) 泛光：取亮部 + 两级可分离高斯
  const mBright = mat(`varying vec2 vUv; uniform sampler2D tSrc; uniform float uTh;
    void main(){ vec3 c = texture2D(tSrc, vUv).rgb; float l = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * smoothstep(uTh, uTh * 2.2, l), 1.0); }`, { tSrc: { value: null }, uTh: { value: 0.9 } });
  const mBlur = mat(`varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uDir;
    void main(){ vec3 c = texture2D(tSrc, vUv).rgb * 0.227;
      c += (texture2D(tSrc, vUv + uDir*1.385).rgb + texture2D(tSrc, vUv - uDir*1.385).rgb) * 0.316;
      c += (texture2D(tSrc, vUv + uDir*3.231).rgb + texture2D(tSrc, vUv - uDir*3.231).rgb) * 0.070;
      gl_FragColor = vec4(c, 1.0); }`, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });

  // 4) 合成
  const mComp = mat(`varying vec2 vUv; uniform sampler2D tScene; uniform sampler2D tDof; uniform sampler2D tB1; uniform sampler2D tB2;
    uniform float uExposure; uniform float uBloom; uniform float uTime; uniform vec2 uRes; uniform float uDofOn; ${COC_GLSL}
    vec3 aces(vec3 x){ const float a=2.51, b=0.03, c=2.43, d=0.59, e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e), 0.0, 1.0); }
    vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
    float h12(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 sharp = texture2D(tScene, vUv).rgb;
      vec4 dof = texture2D(tDof, vUv);
      float k = smoothstep(0.02, 0.35, cocAt(vUv)) * uDofOn;
      vec3 c = mix(sharp, dof.rgb, k);
      c += (texture2D(tB1, vUv).rgb * 0.6 + texture2D(tB2, vUv).rgb * 0.8) * uBloom;
      c *= uExposure;
      // 暗角：四周压暗一点，像微距镜头
      vec2 q = vUv - 0.5; q.x *= uRes.x / uRes.y * 0.75;
      c *= mix(1.0, 0.55, smoothstep(0.35, 0.95, length(q)));
      c = aces(c);
      // 冷暖分离：暗部偏蓝、亮部偏暖
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c * vec3(0.97, 0.98, 1.04), c * vec3(1.06, 1.0, 0.9), smoothstep(0.12, 0.65, l)); // 第六轮：暗部少推一点蓝
      c = toSRGB(clamp(c, 0.0, 1.0));
      c += (h12(vUv * uRes + fract(uTime) * 91.0) - 0.5) * 0.028;
      gl_FragColor = vec4(c, 1.0);
    }`, {
    tScene: { value: null }, tDof: { value: null }, tB1: { value: null }, tB2: { value: null },
    uExposure: { value: 1.35 }, uBloom: { value: 0.9 }, uDofOn: { value: 1 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2() }, uFocus: focus,
  });

  let W = 1, H = 1;
  function setSize(w, h) {
    W = w; H = h;
    for (const k in T) T[k].dispose();
    T.scene = rt(w, h, isGL2 ? (mobile ? 2 : 4) : 0);
    T.scene.depthBuffer = true;
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    T.half = rt(hw, hh); T.dof = rt(hw, hh);
    T.q1 = rt(Math.max(1, w >> 2), Math.max(1, h >> 2)); T.q2 = rt(Math.max(1, w >> 2), Math.max(1, h >> 2));
    T.e1 = rt(Math.max(1, w >> 3), Math.max(1, h >> 3)); T.e2 = rt(Math.max(1, w >> 3), Math.max(1, h >> 3));
    mComp.uniforms.uRes.value.set(w, h);
  }
  function pass(m, target) { quad.material = m; renderer.setRenderTarget(target); renderer.render(quad, cam); }

  function render(scene, camera, t, opts = {}) {
    renderer.setRenderTarget(T.scene);
    renderer.render(scene, camera);
    // 半分辨率
    mDown.uniforms.tSrc.value = T.scene.texture; mDown.uniforms.uTexel.value.set(1 / W, 1 / H);
    pass(mDown, T.half);
    // 景深（最大半径按画面高度缩放）
    const dofOn = opts.dof !== false && (opts.dofScale ?? 1) > 0;
    if (dofOn) {
      mDof.uniforms.tSrc.value = T.half.texture; mDof.uniforms.uTexel.value.set(1 / T.half.width, 1 / T.half.height);
      mDof.uniforms.uMaxR.value = (T.half.height / 540) * 6 * (opts.dofScale ?? 1);
      pass(mDof, T.dof);
    }
    mComp.uniforms.uDofOn.value = dofOn ? 1 : 0;
    mComp.uniforms.uBloom.value = 0.9 * (opts.bloomScale ?? 1);
    // 泛光
    mBright.uniforms.tSrc.value = T.half.texture; pass(mBright, T.q1);
    mBlur.uniforms.tSrc.value = T.q1.texture; mBlur.uniforms.uDir.value.set(1 / T.q1.width, 0); pass(mBlur, T.q2);
    mBlur.uniforms.tSrc.value = T.q2.texture; mBlur.uniforms.uDir.value.set(0, 1 / T.q1.height); pass(mBlur, T.q1);
    mDown.uniforms.tSrc.value = T.q1.texture; mDown.uniforms.uTexel.value.set(1 / T.q1.width, 1 / T.q1.height); pass(mDown, T.e1);
    mBlur.uniforms.tSrc.value = T.e1.texture; mBlur.uniforms.uDir.value.set(1.5 / T.e1.width, 0); pass(mBlur, T.e2);
    mBlur.uniforms.tSrc.value = T.e2.texture; mBlur.uniforms.uDir.value.set(0, 1.5 / T.e1.height); pass(mBlur, T.e1);
    // 合成到屏幕
    Object.assign(mComp.uniforms, {});
    mComp.uniforms.tScene.value = T.scene.texture; mComp.uniforms.tDof.value = T.dof.texture;
    mComp.uniforms.tB1.value = T.q1.texture; mComp.uniforms.tB2.value = T.e1.texture;
    mComp.uniforms.uTime.value = t;
    if (opts.exposure != null) mComp.uniforms.uExposure.value = opts.exposure;
    if (opts.bloom != null) mComp.uniforms.uBloom.value = opts.bloom;
    pass(mComp, null);
  }
  return { setSize, render, focus: focus.value, uniforms: mComp.uniforms };
}
