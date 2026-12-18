/**
 * BALLISTICS LAB - Responsive screenshot capture.
 * Renders the live game at desktop, Galaxy M34 5G portrait and landscape
 * viewports and saves PNGs for visual/layout inspection.
 *
 * Usage: node tests/screenshots.cjs [baseUrl]
 */
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE = process.argv[2] || 'http://127.0.0.1:8777/index.html?autostart=1';
const PORT = 9355;
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const VIEWPORTS = [
  { name: 'desktop-27in', width: 1920, height: 1080, dpr: 1, mobile: false },
  { name: 'm34-portrait', width: 412, height: 915, dpr: 2.625, mobile: true },
  { name: 'm34-landscape', width: 915, height: 412, dpr: 2.625, mobile: true }
];

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener('open', () => res());
      this.ws.addEventListener('error', () => rej(new Error('ws error')));
    });
    this.ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { resolve, reject } = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? reject(new Error(m.error.message)) : resolve(m.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('timeout ' + method)); } }, 30000);
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression: `(() => { ${expression} })()`, returnByValue: true, awaitPromise: true
    });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description);
    return res.result.value;
  }
}

async function fetchJson(url) {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (_) {}
    await sleep(250);
  }
  throw new Error('no cdp');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const dir = path.join(os.tmpdir(), `bl-shots-${Date.now()}`);
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox',
    '--disable-crash-reporter', '--disable-breakpad', '--mute-audio',
    '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`,
    '--window-size=1920,1080', 'about:blank'], { stdio: 'ignore' });

  let failures = 0;
  try {
    const v = await fetchJson(`http://127.0.0.1:${PORT}/json/version`);
    const b = new CDP(v.webSocketDebuggerUrl);
    await b.ready;
    const { targetId } = await b.send('Target.createTarget', { url: 'about:blank' });
    const list = await fetchJson(`http://127.0.0.1:${PORT}/json/list`);
    const page = list.find((t) => t.id === targetId);
    const cdp = new CDP(page.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false
    });

    for (const vp of VIEWPORTS) {
      console.log(`\n\u2500\u2500 ${vp.name} (${vp.width}x${vp.height} @${vp.dpr}x)`);
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.width, height: vp.height, deviceScaleFactor: vp.dpr, mobile: vp.mobile
      });
      await cdp.send('Page.navigate', { url: BASE });
      for (let i = 0; i < 60; i++) {
        const ok = await cdp.eval('return typeof window.__BL === "object";').catch(() => false);
        if (ok) break;
        await sleep(250);
      }
      await sleep(1200);

      // Drive a little action so the capture shows live range activity.
      await cdp.eval(`
        const { range, weaponManager } = window.__BL;
        weaponManager.selectWeapon('p226');
        weaponManager.fireTimer = 0;
        const plate = range.targets.find(t => t.type === 'steel_plate');
        weaponManager.targetAim.x = plate.x; weaponManager.targetAim.y = plate.y;
        weaponManager.triggerFire(plate.x, plate.y);
        weaponManager.toggleLaser();
        return true;
      `);
      await sleep(600);

      const metrics = await cdp.eval(`
        const deck = document.getElementById('bottom-deck').getBoundingClientRect();
        const nav = document.getElementById('top-nav').getBoundingClientRect();
        const canvas = document.getElementById('ballisticsCanvas');
        const fire = document.getElementById('btn-fire-action').getBoundingClientRect();
        const reload = document.getElementById('btn-reload-action').getBoundingClientRect();
        const slow = document.getElementById('btn-slowmo-toggle').getBoundingClientRect();
        return {
          vw: innerWidth, vh: innerHeight,
          canvas: { w: canvas.width, h: canvas.height,
                    cssW: Math.round(canvas.getBoundingClientRect().width),
                    cssH: Math.round(canvas.getBoundingClientRect().height) },
          deckH: Math.round(deck.height), navH: Math.round(nav.height),
          buttons: { fire: Math.round(fire.width), reload: Math.round(reload.width), slow: Math.round(slow.width),
                     fireH: Math.round(fire.height) },
          overflowX: document.documentElement.scrollWidth > innerWidth,
          overflowY: document.documentElement.scrollHeight > innerHeight
        };
      `);
      console.log('  metrics:', JSON.stringify(metrics));

      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      const file = path.join(OUT, `${vp.name}.png`);
      fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
      console.log(`  saved ${path.basename(file)} (${fs.statSync(file).size} bytes)`);

      const problems = [];
      if (metrics.overflowX) problems.push('horizontal overflow');
      if (metrics.overflowY) problems.push('vertical overflow');
      if (metrics.buttons.fireH < 40) problems.push('fire button below 40px touch height');
      if (metrics.canvas.cssH < 200) problems.push('canvas viewport too short');
      if (problems.length) {
        failures++;
        console.log(`  \u2717 ${problems.join('; ')}`);
      } else {
        console.log('  \u2713 layout fits the viewport with usable touch targets');
      }
    }
  } catch (e) {
    failures++;
    console.error('  \u2717 harness error:', e.message);
  } finally {
    chrome.kill();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
  }

  console.log(`\n${'='.repeat(58)}`);
  console.log(failures === 0
    ? 'RESPONSIVE LAYOUT VERIFICATION PASSED'
    : `RESPONSIVE LAYOUT VERIFICATION FAILED: ${failures} viewport(s) with problems`);
  process.exit(failures === 0 ? 0 : 1);
})();
