// 极简的无头 Chrome 驱动：走 --remote-debugging-pipe，不需要开本地端口。
// 用来给打包好的 dist/index.html 截图、模拟点击和按键。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CANDIDATES = [
  process.env.CHROME,
  path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

export async function launch({ width = 1280, height = 800, mobile = false, dpr = 1 } = {}) {
  const bin = CANDIDATES.find((p) => fs.existsSync(p));
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-'));
  const proc = spawn(bin, [
    '--headless=new', '--remote-debugging-pipe', `--user-data-dir=${userDir}`,
    '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required',
    ...(process.env.GPU ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    '--allow-file-access-from-files',
    `--window-size=${width},${height}`,
    ...(process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split(' ') : []),
  ], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  const out = proc.stdio[3], inp = proc.stdio[4];
  let id = 0; const waiting = new Map(); const listeners = [];
  let buf = '';
  inp.on('data', (d) => {
    buf += d.toString('utf8');
    let i;
    while ((i = buf.indexOf('\0')) >= 0) {
      const msg = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
      if (msg.id && waiting.has(msg.id)) { const { res, rej } = waiting.get(msg.id); waiting.delete(msg.id); msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result); }
      else listeners.forEach((f) => f(msg));
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const m = { id: ++id, method, params }; if (sessionId) m.sessionId = sessionId;
    waiting.set(m.id, { res, rej });
    out.write(JSON.stringify(m) + '\0');
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const s = (method, params) => send(method, params, sessionId);
  await s('Page.enable'); await s('Runtime.enable');
  const logs = [];
  listeners.push((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  });
  await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
  if (mobile) await s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

  const waitEvent = (method) => new Promise((res) => {
    const f = (m) => { if (m.method === method) { listeners.splice(listeners.indexOf(f), 1); res(m.params); } };
    listeners.push(f);
  });
  const page = {
    logs,
    waitEvent,
    // 虚拟时间：先暂停，之后每次推进 ms 毫秒（rAF、定时器、CSS 动画都跟着走）
    async pauseTime() { await s('Emulation.setVirtualTimePolicy', { policy: 'pause' }); },
    async advance(ms) { const w = waitEvent('Emulation.virtualTimeBudgetExpired'); await s('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: ms }); await w; },
    send: s,
    async goto(url) { await s('Page.navigate', { url }); await sleep(800); },
    async eval(expr) { const r = await s('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'eval error'); return r.result.value; },
    async shot(file, quality) {
      const r = await s('Page.captureScreenshot', quality ? { format: 'jpeg', quality } : { format: 'png' });
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    },
    async mouse(type, x, y, extra = {}) { await s('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mouseReleased' ? 0 : 1, ...extra }); },
    async move(x, y) { await s('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 0 }); },
    async click(x, y) { await this.mouse('mousePressed', x, y); await sleep(40); await this.mouse('mouseReleased', x, y); },
    async key(key, type = 'both', code) {
      const k = { key, code: code || (key === ' ' ? 'Space' : key), windowsVirtualKeyCode: key === ' ' ? 32 : key === 'Enter' ? 13 : key === 'ArrowRight' ? 39 : key === 'ArrowLeft' ? 37 : key === 'ArrowUp' ? 38 : key.toUpperCase().charCodeAt(0) };
      if (type !== 'up') await s('Input.dispatchKeyEvent', { type: 'keyDown', ...k, text: key.length === 1 ? key : undefined });
      if (type !== 'down') await s('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
    },
    async close() { try { await send('Browser.close'); } catch { /* 已关闭 */ } proc.kill(); },
  };
  return page;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
