/**
 * BALLISTICS LAB - Automated Syntax & DOM Verification
 * Run with: node tests/verify.js
 *
 * Performs:
 *  1. JavaScript syntax validation for every source module (vm.Script compile)
 *  2. HTML structural / DOM contract verification (every referenced element id exists)
 *  3. CSS / manifest / service-worker static assertions
 *  4. Cross-module symbol contract checks (globals exported vs consumed)
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
let failures = 0;
let checks = 0;

function pass(label) {
  checks++;
  console.log(`  \u2713 ${label}`);
}

function fail(label, detail) {
  checks++;
  failures++;
  console.log(`  \u2717 ${label}`);
  if (detail) console.log(`      ${detail}`);
}

function assert(condition, label, detail) {
  if (condition) pass(label);
  else fail(label, detail);
}

function section(title) {
  console.log(`\n\u2500\u2500 ${title} ${'\u2500'.repeat(Math.max(0, 52 - title.length))}`);
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

/* ------------------------------------------------------------------ */
section('1. Required Project Files');
/* ------------------------------------------------------------------ */

const requiredFiles = [
  'index.html',
  'styles.css',
  'guns.js',
  'range.js',
  'audio.js',
  'README.md',
  'manifest.json',
  'sw.js',
  'assets/banner.png',
  'assets/icon.png'
];

for (const f of requiredFiles) {
  const exists = fs.existsSync(path.join(ROOT, f));
  const size = exists ? fs.statSync(path.join(ROOT, f)).size : 0;
  assert(exists && size > 0, `${f} exists and is non-empty`, exists ? 'file is empty' : 'missing');
}

/* ------------------------------------------------------------------ */
section('2. JavaScript Syntax Verification');
/* ------------------------------------------------------------------ */

const jsFiles = ['audio.js', 'guns.js', 'range.js', 'sw.js'];
for (const f of jsFiles) {
  try {
    // eslint-disable-next-line no-new
    new vm.Script(read(f), { filename: f });
    pass(`${f} compiles without syntax errors`);
  } catch (err) {
    fail(`${f} compiles without syntax errors`, err.message);
  }
}

// The inline game-loop script inside index.html must also parse.
const html = read('index.html');
const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)]
  .map((m) => m[1])
  .filter((s) => s.trim().length > 0);

assert(inlineScripts.length >= 1, 'index.html contains at least one inline script', 'none found');
inlineScripts.forEach((code, i) => {
  try {
    // eslint-disable-next-line no-new
    new vm.Script(code, { filename: `index.html#inline-${i + 1}` });
    pass(`index.html inline script #${i + 1} compiles without syntax errors`);
  } catch (err) {
    fail(`index.html inline script #${i + 1} compiles without syntax errors`, err.message);
  }
});

/* ------------------------------------------------------------------ */
section('3. DOM Contract Verification');
/* ------------------------------------------------------------------ */

const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));

const requiredIds = [
  'app-container', 'top-nav', 'viewport-area', 'ballisticsCanvas', 'bottom-deck',
  'hud-score', 'hud-combo', 'hud-acc', 'hud-timer', 'hud-timer-label', 'hud-rank',
  'slowmo-fill', 'active-reload-container', 'reload-sweet', 'reload-cursor', 'reload-feedback',
  'toast-notice', 'welcome-overlay', 'btn-start-sim',
  'btn-laser-toggle', 'btn-slowmo-toggle', 'btn-reload-action', 'btn-fire-action',
  'btn-reset', 'btn-mute', 'btn-copy-scorecard',
  'center-ammo-current', 'center-ammo-max',
  'tab-ammo-p226', 'tab-ammo-m870', 'tab-ammo-m24'
];

for (const id of requiredIds) {
  assert(ids.has(id), `DOM element #${id} exists`);
}

// Every getElementById('x') used by the inline script must exist in the markup.
const referencedIds = [...html.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
const missingRefs = referencedIds.filter((id) => !ids.has(id));
assert(missingRefs.length === 0, 'All getElementById() references resolve to real elements',
  missingRefs.length ? `missing: ${missingRefs.join(', ')}` : '');

// Mode buttons
const modeButtons = [...html.matchAll(/data-mode="([a-z_]+)"/g)].map((m) => m[1]);
const expectedModes = ['free_fire', 'steel_challenge', 'clay_launcher', 'ricochet'];
for (const m of expectedModes) {
  assert(modeButtons.includes(m), `Mode button data-mode="${m}" present`);
}
assert(modeButtons.length === expectedModes.length, 'Exactly 4 range mode buttons declared',
  `found ${modeButtons.length}`);

// Weapon cards
const weaponCards = [...html.matchAll(/data-weapon="([a-z0-9]+)"/g)].map((m) => m[1]);
for (const w of ['p226', 'm870', 'm24']) {
  assert(weaponCards.includes(w), `Weapon card data-weapon="${w}" present`);
}
assert(weaponCards.length === 3, 'Exactly 3 firearm cards declared', `found ${weaponCards.length}`);

// Script / stylesheet links resolve to real files
const linkedFiles = [...html.matchAll(/<(?:script[^>]*src=|link[^>]*href=)["']([^"']+)["']/g)]
  .map((m) => m[1])
  .filter((p) => !p.startsWith('http'));
for (const f of linkedFiles) {
  assert(fs.existsSync(path.join(ROOT, f)), `Linked asset "${f}" exists on disk`);
}

// Viewport meta for mobile
assert(/name="viewport"/.test(html) && /width=device-width/.test(html),
  'Responsive viewport meta tag configured for mobile');
assert(/manifest\.json/.test(html), 'PWA manifest linked from index.html');
assert(/sw\.js/.test(html), 'Service worker registered from index.html');

/* ------------------------------------------------------------------ */
section('4. Cross-Module Symbol Contract');
/* ------------------------------------------------------------------ */

const guns = read('guns.js');
const range = read('range.js');
const audio = read('audio.js');

const moduleExports = [
  ['guns.js', guns, ['WeaponManager', 'Projectile', 'BrassCasing']],
  ['range.js', range, ['BallisticsRange', 'SteelPlateTarget', 'GlassBottleTarget',
    'SwingingPendulumTarget', 'ExplosiveBarrelTarget', 'ClayDiscTarget', 'RicochetPlate']],
  ['audio.js', audio, ['SoundSystem']]
];

for (const [file, src, names] of moduleExports) {
  for (const n of names) {
    assert(new RegExp(`window\\.${n}\\s*=`).test(src), `${file} exports window.${n}`);
  }
}

// The inline bootstrap must consume only exported globals.
const usedGlobals = [...new Set([
  ...[...html.matchAll(/new\s+([A-Z][A-Za-z0-9_]*)\(/g)].map((m) => m[1]),
  ...[...html.matchAll(/window\.([A-Z][A-Za-z0-9_]*)/g)].map((m) => m[1])
])];
const exportedNames = new Set(moduleExports.flatMap(([, , names]) => names));
const unknownGlobals = usedGlobals.filter((g) =>
  !exportedNames.has(g) && !/^(AudioContext|URLSearchParams|KineticMemory)$/.test(g));
assert(unknownGlobals.length === 0, 'Inline bootstrap only consumes exported globals',
  unknownGlobals.length ? `unexpected: ${unknownGlobals.join(', ')}` : '');

/* ------------------------------------------------------------------ */
section('5. Feature Requirement Assertions');
/* ------------------------------------------------------------------ */

const featureChecks = [
  ['P226 15-round magazine', /p226[\s\S]{0,900}magCapacity:\s*15/.test(guns)],
  ['P226 laser sight toggle', /toggleLaser\s*\(/.test(guns) && /supportsLaser:\s*true/.test(guns)],
  ['M870 8-pellet spread', /pelletCount:\s*8/.test(guns)],
  ['M870 shell-by-shell reload', /isShellReload:\s*true/.test(guns)],
  ['M870 interruptible reload', /can interrupt reload|isReloading && w\.isShellReload/.test(guns) || /isReloading && w\.isShellReload/.test(guns)],
  ['M24 piercing penetration', /penetration:\s*4/.test(guns)],
  ['M24 bolt-action cycle', /isCyclingBolt/.test(guns) && /playBoltCycle/.test(audio)],
  ['Brass casing bounce physics', /class BrassCasing/.test(guns) && /maxBounces/.test(guns)],
  ['Muzzle flash dynamic lighting', /triggerMuzzleFlash/.test(guns) && /createRadialGradient/.test(guns)],
  ['Active reload sweet spot', /sweetStart/.test(guns) && /evaluateActiveReload/.test(guns)],
  ['Bullet-Time slow-mo toggle', /toggleSlowMo/.test(guns) && /timeScale\s*=\s*0\.25/.test(guns)],
  ['Free-Fire Sandbox mode', /setupFreeFireSandbox/.test(range)],
  ['Steel Challenge time trial', /setupSteelChallenge/.test(range) && /courseDuration/.test(range)],
  ['Combo streak scoring', /comboMult/.test(range)],
  ['Accuracy percentage', /get accuracy/.test(range)],
  ['S / A / B / C rank medals', /getRank/.test(range) && /return 'S'/.test(range) && /return 'A'/.test(range) && /return 'B'/.test(range) && /return 'C'/.test(range)],
  ['Rank persisted to localStorage', /localStorage\.setItem\('ballistics_lab_records'/.test(range)],
  ['Aerial clay launcher arcs', /launchClay/.test(range) && /class ClayDiscTarget/.test(range)],
  ['Ricochet bank-shot reflection', /checkBulletIntersection/.test(range) && /ricochetCount/.test(range)],
  ['Glass shatter shards', /class GlassShard/.test(range) && /playGlassShatter/.test(audio)],
  ['Explosive barrels', /class ExplosiveBarrelTarget/.test(range) && /playExplosion/.test(audio)],
  ['Procedural pistol gunshot', /playPistol/.test(audio)],
  ['Procedural shotgun + pump rack', /playShotgun/.test(audio) && /playPumpRack/.test(audio)],
  ['Procedural sniper crack + bolt', /playSniper/.test(audio) && /playBoltCycle/.test(audio)],
  ['Metallic ting ricochet sfx', /playSteelHit/.test(audio) && /playRicochet/.test(audio)],
  ['Brass casing clink sfx', /playCasingDrop/.test(audio)],
  ['Reload click sfx', /playActiveReload/.test(audio) && /playMechanicalClick/.test(audio)],
  ['Mute toggle', /toggleMute/.test(audio) && /btn-mute/.test(html)],
  ['Copy scorecard button', /btn-copy-scorecard/.test(html) && /navigator\.clipboard\.writeText/.test(html)],
  ['60 FPS requestAnimationFrame loop', /requestAnimationFrame\(gameLoop\)/.test(html)]
];

for (const [label, ok] of featureChecks) {
  assert(ok, label);
}

/* ------------------------------------------------------------------ */
section('6. Stylesheet & PWA Manifest');
/* ------------------------------------------------------------------ */

const css = read('styles.css');
const manifest = JSON.parse(read('manifest.json'));

assert(/@media\s*\(max-width:\s*900px\)/.test(css), 'Mobile responsive breakpoint present');
assert(/min-height:\s*48px/.test(css), 'Touch targets sized for mobile ergonomics');
assert(css.includes('--accent-amber'), 'Tactical amber accent theme defined');
assert(manifest.name === 'Ballistics Lab 2D', 'Manifest name configured');
assert(manifest.icons && manifest.icons.length > 0, 'Manifest declares app icons');
assert(manifest.display === 'fullscreen', 'Manifest configured for fullscreen play');
assert(fs.existsSync(path.join(ROOT, manifest.icons[0].src)), 'Manifest icon file resolves on disk');

const sw = read('sw.js');
assert(/addEventListener\('install'/.test(sw) && /addEventListener\('fetch'/.test(sw),
  'Service worker implements install + fetch caching');

/* ------------------------------------------------------------------ */
section('7. README & Deployment Metadata');
/* ------------------------------------------------------------------ */

const readme = read('README.md');
assert(readme.includes('https://hkumar10403.github.io/ballistics-lab-2d/'),
  'README contains the live GitHub Pages URL');
assert(readme.includes('assets/banner.png'), 'README embeds the custom Pillow banner');
assert(/## .*Controls/i.test(readme) && readme.includes('| **Aim** |'), 'README contains a controls table');
assert(readme.includes('P226') && readme.includes('M870') && readme.includes('M24'),
  'README documents all three firearms');

/* ------------------------------------------------------------------ */
console.log(`\n${'='.repeat(58)}`);
if (failures === 0) {
  console.log(`ALL VERIFICATION CHECKS PASSED  (${checks}/${checks})`);
  process.exit(0);
} else {
  console.log(`VERIFICATION FAILED: ${failures} of ${checks} checks failed`);
  process.exit(1);
}
