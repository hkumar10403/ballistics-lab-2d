/**
 * BALLISTICS LAB - End-to-end runtime verification (Chrome DevTools Protocol).
 *
 * Launches headless Chrome against the locally served game and drives the real
 * runtime: fires weapons, verifies ammo/recoil/casing ejection, hits targets and
 * checks scoring, exercises every range mode, tests the active-reload sweet spot,
 * the shotgun interruptible reload, the sniper penetration, the ricochet bank shot,
 * the slow-mo toggle, the laser sight, the scorecard copy button and localStorage
 * rank persistence.
 *
 * Usage: node tests/e2e.js [http://127.0.0.1:8777/index.html]
 */

const { spawn } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL_UNDER_TEST = process.argv[2] || 'http://127.0.0.1:8777/index.html?autostart=1';
const PORT = 9333;

let failures = 0;
let checks = 0;

function pass(label, extra) {
  checks++;
  console.log(`  \u2713 ${label}${extra ? `  \u2014 ${extra}` : ''}`);
}
function fail(label, detail) {
  checks++;
  failures++;
  console.log(`  \u2717 ${label}`);
  if (detail !== undefined) console.log(`      got: ${JSON.stringify(detail)}`);
}
function assert(cond, label, detail) {
  cond ? pass(label, detail) : fail(label, detail);
}
function section(t) {
  console.log(`\n\u2500\u2500 ${t} ${'\u2500'.repeat(Math.max(0, 52 - t.length))}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ */
/* Minimal CDP client                                                   */
/* ------------------------------------------------------------------ */
class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', (e) => reject(new Error('CDP socket error')));
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 30000);
    });
  }

  /** Evaluate an expression in the page and return its JSON value. */
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression: `(() => { ${expression} })()`,
      returnByValue: true,
      awaitPromise: true
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || 'page exception');
    }
    return res.result.value;
  }
}

async function fetchJson(url, attempts = 40) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch (_) { /* retry */ }
    await sleep(700);
  }
  throw new Error(`Could not reach ${url}`);
}

/* ------------------------------------------------------------------ */
async function main() {
  const userDataDir = path.join(os.tmpdir(), `bl-e2e-${Date.now()}`);
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-crash-reporter',
    '--disable-breakpad',
    '--no-first-run',
    '--mute-audio',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${userDataDir}`,
    '--window-size=1600,900',
    'about:blank'
  ], { stdio: 'ignore' });

  let exitCode = 0;
  try {
    const version = await fetchJson(`http://127.0.0.1:${PORT}/json/version`);
    const wsUrl = version.webSocketDebuggerUrl;
    const browser = new CDP(wsUrl);
    await browser.ready;

    // Attach to a fresh page target.
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
    const targets = await fetchJson(`http://127.0.0.1:${PORT}/json/list`);
    const page = targets.find((t) => t.id === targetId);
    const cdp = new CDP(page.webSocketDebuggerUrl);
    await cdp.ready;

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');

    const consoleErrors = [];
    cdp.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Runtime.exceptionThrown') {
        consoleErrors.push({
          text: msg.params.exceptionDetails?.exception?.description || 'exception',
          url: ''
        });
      }
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        consoleErrors.push({
          text: msg.params.entry.text,
          url: msg.params.entry.url || ''
        });
      }
    });

    await cdp.send('Page.navigate', { url: URL_UNDER_TEST });
    // Wait for the game to boot.
    for (let i = 0; i < 60; i++) {
      const ready = await cdp.eval('return typeof window.__BL === "object" && window.__BL !== null;').catch(() => false);
      if (ready) break;
      await sleep(250);
    }

    section('1. Runtime Boot');
    const booted = await cdp.eval('return typeof window.__BL === "object" && window.__BL !== null;');
    assert(booted === true, 'Game bootstrap exposes live simulation handle');
    const title = await cdp.eval('return document.title;');
    assert(/BALLISTICS LAB/.test(title), 'Document title is the tactical BALLISTICS LAB title', title);
    const canvasSize = await cdp.eval(
      'const c = document.getElementById("ballisticsCanvas"); return { w: c.width, h: c.height };'
    );
    assert(canvasSize.w > 100 && canvasSize.h > 100, 'Canvas sized to the live viewport', canvasSize);
    const overlayHidden = await cdp.eval(
      'return document.getElementById("welcome-overlay").classList.contains("hidden");'
    );
    assert(overlayHidden === true, 'Autostart dismissed the title overlay');
    const hudText = await cdp.eval('return document.getElementById("hud-score").textContent;');
    assert(hudText === '0', 'HUD score initialises at 0', hudText);

    section('2. P226 9mm Tactical Pistol');
    await cdp.eval('window.__BL.weaponManager.selectWeapon("p226"); return true;');
    const p226Ammo = await cdp.eval('return window.__BL.weaponManager.current.currentAmmo;');
    assert(p226Ammo === 15, 'P226 loads a 15-round magazine', p226Ammo);

    await cdp.eval(`
      const wm = window.__BL.weaponManager;
      wm.fireTimer = 0;
      wm.triggerFire(800, 300);
      return true;
    `);
    await sleep(120);
    const afterShot = await cdp.eval(`
      const wm = window.__BL.weaponManager;
      return { ammo: wm.current.currentAmmo, projectiles: wm.projectiles.length, casings: wm.casings.length };
    `);
    assert(afterShot.ammo === 14, 'Firing consumes exactly one round', afterShot);
    assert(afterShot.projectiles > 0, 'A 9mm projectile is spawned', afterShot);
    assert(afterShot.casings > 0, 'Spinning brass casing is ejected', afterShot);

    // Laser sight toggle
    const laser = await cdp.eval('return window.__BL.weaponManager.toggleLaser();');
    assert(laser === true, 'P226 red laser sight toggles on');
    const laserOff = await cdp.eval('return window.__BL.weaponManager.toggleLaser();');
    assert(laserOff === false, 'P226 red laser sight toggles off');

    section('3. Target Hitting & Scoring');
    const shotInfo = await cdp.eval(`
      const { range, weaponManager } = window.__BL;
      // Aim directly at the first steel plate and fire a fast projectile.
      const plate = range.targets.find(t => t.type === 'steel_plate');
      weaponManager.fireTimer = 0;
      weaponManager.targetAim.x = plate.x;
      weaponManager.targetAim.y = plate.y;
      const muzzle = weaponManager.getMuzzlePosition();
      const fired = weaponManager.triggerFire(plate.x, plate.y);
      const p = weaponManager.projectiles[weaponManager.projectiles.length - 1];
      return {
        fired,
        plate: { x: plate.x, y: plate.y, r: plate.radius, down: plate.isDown },
        muzzle: { x: Math.round(muzzle.x), y: Math.round(muzzle.y) },
        proj: p ? { x: Math.round(p.x), y: Math.round(p.y), vx: Math.round(p.vx), vy: Math.round(p.vy) } : null,
        canvas: { w: weaponManager.canvas.width, h: weaponManager.canvas.height },
        targets: range.targets.length
      };
    `);
    await sleep(700);
    const scoreState = await cdp.eval(`
      const { range } = window.__BL;
      const plate = range.targets.find(t => t.type === 'steel_plate');
      return { score: range.score, hits: range.shotsHit, fired: range.shotsFired,
               combo: range.combo, plateHits: plate ? plate.hits : null,
               liveProjectiles: window.__BL.weaponManager.projectiles.length };
    `);
    if (scoreState.score <= 0) {
      console.log('      DEBUG shotInfo:', JSON.stringify(shotInfo));
      console.log('      DEBUG scoreState:', JSON.stringify(scoreState));
    }
    assert(scoreState.score > 0, 'Hitting a steel plate awards score', scoreState);
    assert(scoreState.hits >= 1, 'Hit counter increments', scoreState);
    assert(scoreState.fired >= 1, 'Shot counter increments', scoreState);
    assert(scoreState.combo >= 1, 'Combo streak starts on a hit', scoreState);

    section('4. Active Reload Sweet Spot');
    await cdp.eval('window.__BL.weaponManager.current.currentAmmo = 4; return true;');
    await cdp.eval('window.__BL.weaponManager.startReload(); return true;');
    await sleep(120);
    const reloadState = await cdp.eval(`
      const ar = window.__BL.weaponManager.activeReload;
      return { active: ar.active, progress: ar.progress, sweetStart: ar.sweetStart, sweetEnd: ar.sweetEnd };
    `);
    assert(reloadState.active === true, 'Active reload bar engages');
    // Jump the reload cursor into the green sweet zone and evaluate.
    await cdp.eval(`
      const wm = window.__BL.weaponManager;
      wm.activeReload.progress = (wm.activeReload.sweetStart + wm.activeReload.sweetEnd) / 2;
      wm.evaluateActiveReload();
      return true;
    `);
    const sweet = await cdp.eval(`
      const wm = window.__BL.weaponManager;
      return { ammo: wm.current.currentAmmo, state: wm.activeReload.state, reloading: wm.isReloading };
    `);
    assert(sweet.ammo === 15, 'Sweet-spot reload instantly tops the magazine', sweet);
    assert(sweet.state === 'perfect', 'Sweet-spot reload registers PERFECT state', sweet);
    assert(sweet.reloading === false, 'Perfect reload ends the reload cycle', sweet);

    section('5. M870 12-Gauge Pump Shotgun');
    await cdp.eval('window.__BL.weaponManager.selectWeapon("m870"); return true;');
    const shellReload = await cdp.eval(`
      const wm = window.__BL.weaponManager;
      wm.current.currentAmmo = 2;
      wm.startReload();
      return { isShellReload: wm.current.isShellReload, reloading: wm.isReloading };
    `);
    assert(shellReload.isShellReload === true, 'M870 uses shell-by-shell reload');
    await sleep(750);
    const shellLoaded = await cdp.eval('return window.__BL.weaponManager.current.currentAmmo;');
    assert(shellLoaded >= 3, 'M870 loads one shell at a time', shellLoaded);

    // Interrupt reload mid-way and fire
    const interrupt = await cdp.eval(`
      const wm = window.__BL.weaponManager;
      wm.current.currentAmmo = 3;
      wm.startReload();
      const reloadingBefore = wm.isReloading;
      wm.fireTimer = 0;
      const fired = wm.triggerFire(900, 300);
      return { reloadingBefore, fired, ammo: wm.current.currentAmmo, reloadingAfter: wm.isReloading };
    `);
    assert(interrupt.reloadingBefore === true, 'Shotgun reload is active before interrupt');
    assert(interrupt.fired === true, 'Shotgun CAN fire to interrupt a reload', interrupt);
    assert(interrupt.reloadingAfter === false, 'Interrupted reload is cancelled', interrupt);

    await cdp.eval(`
      const wm = window.__BL.weaponManager;
      wm.fireTimer = 0;
      wm.triggerFire(900, 300);
      return true;
    `);
    const pellets = await cdp.eval(`
      const wm = window.__BL.weaponManager;
      return wm.projectiles.filter(p => p.isPellet).length;
    `);
    assert(pellets >= 8, 'Shotgun fires an 8-pellet spread', pellets);

    section('6. M24 Bolt-Action Sniper Rifle');
    await cdp.eval('window.__BL.weaponManager.selectWeapon("m24"); return true;');
    const sniper = await cdp.eval(`
      const wm = window.__BL.weaponManager;
      wm.fireTimer = 0;
      wm.triggerFire(900, 300);
      const p = wm.projectiles[wm.projectiles.length - 1];
      return { piercing: p.isPiercing, penetration: p.penetration, cycling: wm.current.isCyclingBolt };
    `);
    assert(sniper.piercing === true, 'M24 round is flagged as a piercing projectile', sniper);
    assert(sniper.penetration >= 4, 'M24 bullet penetrates up to 4 targets in a line', sniper);
    assert(sniper.cycling === true, 'M24 starts its bolt-action chamber cycle', sniper);

    // Penetration: place two plates exactly on the bullet's real flight line.
    const pierce = await cdp.eval(`
      const { range, weaponManager } = window.__BL;
      range.setMode('free_fire');
      const plates = range.targets.filter(t => t.type === 'steel_plate').slice(0, 2);
      weaponManager.fireTimer = 0;
      weaponManager.current.isCyclingBolt = false;
      weaponManager.projectiles.length = 0;
      weaponManager.targetAim.x = 900; weaponManager.targetAim.y = 250;
      weaponManager.triggerFire(900, 250);
      const p = weaponManager.projectiles[weaponManager.projectiles.length - 1];
      // Use the projectile's true velocity vector to lay the plates out.
      const v = Math.hypot(p.vx, p.vy);
      const ux = p.vx / v, uy = p.vy / v;
      plates[0].x = p.x + ux * 380; plates[0].y = p.y + uy * 380;
      plates[1].x = p.x + ux * 700; plates[1].y = p.y + uy * 700;
      return { p0: { x: Math.round(plates[0].x), y: Math.round(plates[0].y) },
               p1: { x: Math.round(plates[1].x), y: Math.round(plates[1].y) },
               dir: { ux: Math.round(ux * 100) / 100, uy: Math.round(uy * 100) / 100 } };
    `);
    await sleep(1000);
    const pierceResult = await cdp.eval(`
      const { range } = window.__BL;
      const plates = range.targets.filter(t => t.type === 'steel_plate').slice(0, 2);
      return { hits: plates.map(p => p.hits) };
    `);
    assert(pierceResult.hits[0] >= 1 && pierceResult.hits[1] >= 1,
      'A single M24 round pierces two aligned steel plates', pierceResult);

    section('7. Destructible Targets');
    // Switch to the fast-firing pistol and clear any pending bolt cycle.
    await cdp.eval(`
      const wm = window.__BL.weaponManager;
      wm.selectWeapon('p226');
      wm.current.isCyclingBolt = false;
      wm.current.isPumping = false;
      wm.fireTimer = 0;
      return true;
    `);
    const destructibles = await cdp.eval(`
      const { range } = window.__BL;
      range.setMode('free_fire');
      const bottle = range.targets.find(t => t.type === 'glass_bottle');
      const barrel = range.targets.find(t => t.type === 'explosive_barrel');
      const pendulum = range.targets.find(t => t.type === 'swinging_pendulum');
      const before = { bottle: !!bottle, barrel: !!barrel, pendulum: !!pendulum };
      window.__shotBottle = bottle;
      window.__shotBarrel = barrel;
      window.__BL.weaponManager.fireTimer = 0;
      if (bottle) {
        window.__BL.weaponManager.targetAim.x = bottle.x;
        window.__BL.weaponManager.targetAim.y = bottle.y - 18;
        window.__BL.weaponManager.triggerFire(bottle.x, bottle.y - 18);
      }
      return before;
    `);
    await sleep(1200);
    const bottleBroken = await cdp.eval(`
      const { range } = window.__BL;
      const bottle = window.__shotBottle;
      return { destroyed: bottle ? bottle.destroyed : null, shards: range.glassShards.length };
    `);
    assert(destructibles.bottle === true, 'Sandbox spawns glass bottles');
    assert(bottleBroken.destroyed === true, 'Glass bottle shatters when shot', bottleBroken);
    assert(bottleBroken.shards > 0, 'Glass bottle spawns falling shards', bottleBroken);

    const barrelResult = await cdp.eval(`
      const { range, weaponManager } = window.__BL;
      const barrel = range.targets.find(t => t.type === 'explosive_barrel');
      weaponManager.fireTimer = 0;
      barrel.health = 1;
      weaponManager.targetAim.x = barrel.x;
      weaponManager.targetAim.y = barrel.y - 20;
      const fired = weaponManager.triggerFire(barrel.x, barrel.y - 20);
      return { fired, barrel: { x: Math.round(barrel.x), y: Math.round(barrel.y) } };
    `);
    await sleep(1000);
    const barrelState = await cdp.eval(`
      const { range } = window.__BL;
      const barrel = window.__shotBarrel;
      return { destroyed: barrel ? barrel.destroyed : null, particles: range.particles.length };
    `);
    assert(barrelState.destroyed === true, 'Explosive red barrel detonates', barrelState);
    assert(barrelState.particles > 0, 'Detonation spawns explosion particles', barrelState);

    const pendulum = await cdp.eval(`
      const { range, weaponManager } = window.__BL;
      const p = range.targets.find(t => t.type === 'swinging_pendulum');
      const bob = p.getBobPosition();
      weaponManager.fireTimer = 0;
      weaponManager.targetAim.x = bob.x;
      weaponManager.targetAim.y = bob.y;
      weaponManager.triggerFire(bob.x, bob.y);
      return { moving: Math.abs(p.thetaVel) > 0 };
    `);
    await sleep(1000);
    const pendulumState = await cdp.eval(`
      const { range } = window.__BL;
      const p = range.targets.find(t => t.type === 'swinging_pendulum');
      return { thetaVel: p.thetaVel };
    `);
    assert(Math.abs(pendulumState.thetaVel) > 0, 'Pendulum bullseye swings when struck', pendulumState);

    section('8. Range Modes');
    const modeSandbox = await cdp.eval(`
      window.__BL.range.setMode('free_fire');
      const r = window.__BL.range;
      return { mode: r.mode, targets: r.targets.length, plates: r.ricochetPlates.length };
    `);
    assert(modeSandbox.mode === 'free_fire' && modeSandbox.targets > 0,
      'Free-Fire Sandbox populates targets', modeSandbox);

    const modeChallenge = await cdp.eval(`
      window.__BL.range.setMode('steel_challenge');
      const r = window.__BL.range;
      return { mode: r.mode, timer: r.timer, active: r.isTimedCourseActive, targets: r.targets.length };
    `);
    assert(modeChallenge.mode === 'steel_challenge', 'Steel Challenge mode activates', modeChallenge);
    assert(modeChallenge.timer > 0 && modeChallenge.active === true,
      'Steel Challenge runs a timed pop-up course', modeChallenge);

    const modeClay = await cdp.eval(`
      window.__BL.range.setMode('clay_launcher');
      const r = window.__BL.range;
      r.launchClay(true);
      return { mode: r.mode, clays: r.targets.filter(t => t.type === 'clay_disc').length };
    `);
    assert(modeClay.mode === 'clay_launcher', 'Aerial Clay Launcher mode activates', modeClay);
    assert(modeClay.clays >= 1, 'Clay launcher spawns flying clay discs', modeClay);

    const modeRicochet = await cdp.eval(`
      window.__BL.range.setMode('ricochet');
      const r = window.__BL.range;
      return { mode: r.mode, plates: r.ricochetPlates.length, cover: !!r.coverWall };
    `);
    assert(modeRicochet.mode === 'ricochet', 'Steel Ricochet mode activates', modeRicochet);
    assert(modeRicochet.plates > 0, 'Ricochet mode places angled armor plates', modeRicochet);
    assert(modeRicochet.cover === true, 'Ricochet mode places a cover wall', modeRicochet);

    section('9. Ricochet Bank Shot');
    const bank = await cdp.eval(`
      const { range, weaponManager } = window.__BL;
      range.setMode('ricochet');
      const plate = range.ricochetPlates[0];
      weaponManager.projectiles.length = 0;
      weaponManager.fireTimer = 0;
      // Fire straight into the middle of the angled plate.
      const mx = (plate.x1 + plate.x2) / 2;
      const my = (plate.y1 + plate.y2) / 2;
      weaponManager.targetAim.x = mx;
      weaponManager.targetAim.y = my;
      weaponManager.triggerFire(mx, my);
      return true;
    `);
    await sleep(700);
    const bankState = await cdp.eval(`
      const { range, weaponManager } = window.__BL;
      const p = weaponManager.projectiles[weaponManager.projectiles.length - 1];
      return { ricochets: p ? p.ricochetCount : 0, bankShots: range.bankShots };
    `);
    assert(bankState.bankShots >= 1 || bankState.ricochets >= 1,
      'Bullets ricochet off angled armor plates', bankState);

    section('10. Bullet-Time Slow-Mo & Focus');
    const slow = await cdp.eval(`
      const wm = window.__BL.weaponManager;
      wm.focus = 100;
      const on = wm.toggleSlowMo();
      const scale = wm.timeScale;
      const off = wm.toggleSlowMo();
      return { on, scale, off, timeScaleAfter: wm.timeScale };
    `);
    assert(slow.on === true && slow.scale === 0.25, 'Bullet-Time engages at 0.25x time scale', slow);
    assert(slow.off === false && slow.timeScaleAfter === 1, 'Bullet-Time disengages back to 1x', slow);

    section('11. Ranking & localStorage Persistence');
    const rank = await cdp.eval(`
      const r = window.__BL.range;
      r.score = 15000; r.shotsFired = 10; r.shotsHit = 10;
      return { rank: r.getRank(), accuracy: r.accuracy };
    `);
    assert(rank.rank === 'S', 'S rank awarded for a high-score perfect run', rank);
    const persisted = await cdp.eval(`
      const r = window.__BL.range;
      r.setMode('steel_challenge');
      r.score = 9999; r.shotsFired = 10; r.shotsHit = 9;
      r.endSteelChallenge();
      const raw = localStorage.getItem('ballistics_lab_records');
      return { raw: raw ? JSON.parse(raw) : null };
    `);
    assert(persisted.raw !== null, 'Rank medals persist to localStorage');
    assert(persisted.raw && persisted.raw.steel_challenge.score === 9999,
      'Saved record stores score, accuracy and rank', persisted.raw && persisted.raw.steel_challenge);

    section('12. Scorecard Copy Button');
    const copy = await cdp.eval(`
      document.getElementById('btn-copy-scorecard').click();
      return true;
    `);
    await sleep(400);
    const toast = await cdp.eval(`
      const t = document.getElementById('toast-notice');
      return { text: t.textContent, shown: t.classList.contains('show') };
    `);
    assert(toast.shown === true, 'Copy Scorecard button shows a confirmation toast', toast);
    const card = await cdp.eval('return window.__BL.range.generateScorecardText();');
    assert(/BALLISTICS LAB/.test(card) && /Score/.test(card) && /Accuracy/.test(card),
      'Scorecard text contains score, accuracy and branding');
    assert(/https:\/\/hkumar10403\.github\.io\/ballistics-lab-2d\//.test(card),
      'Scorecard embeds the live game URL');

    section('13. Keyboard Shortcuts & HUD Wiring');
    const keys = await cdp.eval(`
      const fire = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      const before = window.__BL.weaponManager.currentWeaponId;
      fire('Digit3');
      const after = window.__BL.weaponManager.currentWeaponId;
      fire('Digit1');
      const back = window.__BL.weaponManager.currentWeaponId;
      return { before, after, back };
    `);
    assert(keys.after === 'm24', 'Keyboard "3" switches to the M24 sniper rifle', keys);
    assert(keys.back === 'p226', 'Keyboard "1" switches back to the P226 pistol', keys);

    const hudAmmo = await cdp.eval(`
      const wm = window.__BL.weaponManager;
      wm.selectWeapon('m870');
      wm.current.currentAmmo = 4;
      return true;
    `);
    await sleep(200);
    const hudText2 = await cdp.eval(`
      return {
        center: document.getElementById('center-ammo-current').textContent,
        tab: document.getElementById('tab-ammo-m870').textContent.trim()
      };
    `);
    assert(hudText2.center === '4', 'HUD centre ammo counter reflects live magazine', hudText2);
    assert(/4\s*\/\s*7/.test(hudText2.tab), 'Weapon tab ammo readout updates', hudText2);

    const mute = await cdp.eval(`
      document.getElementById('btn-mute').click();
      const label = document.getElementById('btn-mute').textContent;
      document.getElementById('btn-mute').click();
      const label2 = document.getElementById('btn-mute').textContent;
      return { label, label2 };
    `);
    assert(/MUTED/.test(mute.label), 'Mute toggle switches SFX off', mute);
    assert(/ON/.test(mute.label2), 'Mute toggle switches SFX back on', mute);

    section('14. Console Error Sweep');
    const realErrors = consoleErrors
      .filter((e) => !/favicon/i.test(e.url || '') && !/favicon/i.test(e.text || ''))
      .filter((e) => !/manifest|sw\.js|service ?worker/i.test(e.url || ''))
      .filter((e) => !/Failed to load resource/i.test(e.text || ''));
    assert(realErrors.length === 0, 'No uncaught runtime exceptions during the full session',
      realErrors.slice(0, 3).map((e) => e.text));

    section('15. Frame-Throughput Sampling');
    const fps = await cdp.eval(`
      return new Promise((resolve) => {
        let frames = 0;
        const t0 = performance.now();
        function tick() {
          frames++;
          if (performance.now() - t0 < 2000) requestAnimationFrame(tick);
          else resolve(Math.round((frames * 1000) / (performance.now() - t0)));
        }
        requestAnimationFrame(tick);
      });
    `);
    assert(fps >= 30, `Headless rAF throughput healthy (${fps} FPS sampled)`);

    // Screenshot the live range for the record.
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const shotPath = path.join(__dirname, 'shot-live-range.png');
    fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
    pass(`Live range screenshot captured (${path.basename(shotPath)})`);

    await cdp.send('Browser.close').catch(() => {});
  } catch (err) {
    failures++;
    checks++;
    console.log(`\n  \u2717 E2E harness error: ${err.message}`);
    console.log(err.stack);
  } finally {
    chrome.kill();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_) { /* ignore */ }
  }

  console.log(`\n${'='.repeat(58)}`);
  if (failures === 0) {
    console.log(`END-TO-END VERIFICATION PASSED  (${checks}/${checks})`);
    exitCode = 0;
  } else {
    console.log(`END-TO-END VERIFICATION FAILED: ${failures} of ${checks} checks failed`);
    exitCode = 1;
  }
  process.exit(exitCode);
}

main();
