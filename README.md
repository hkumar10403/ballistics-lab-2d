# 🎯 BALLISTICS LAB // 2D Firearms & Ballistics Simulator

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Open%20Range-brightgreen?style=for-the-badge&logo=github)](https://hkumar10403.github.io/ballistics-lab-2d/)
[![GitHub Pages](https://img.shields.io/badge/Deploy-GitHub%20Pages-0092d6?style=for-the-badge&logo=githubactions)](https://github.com/hkumar10403/ballistics-lab-2d/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)
![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla-ffb300?style=for-the-badge&logo=javascript)
![Web Audio](https://img.shields.io/badge/Audio-100%25%20Procedural-00e676?style=for-the-badge)

![Ballistics Lab Banner](assets/banner.png)

> **BALLISTICS LAB** is a polished, tactile, physics-driven **2D Shooting Range & Ballistics Simulator**
> built for 60 FPS on both a 27-inch PC widescreen (mouse aim/fire + keyboard shortcuts) and a
> **Samsung Galaxy M34 5G** in portrait *and* landscape (touch drag-aim + crisp fire/reload buttons).
> Every sound is **procedurally synthesised** with the Web Audio API — **zero external assets, zero API keys.**

---

## 🔗 Live Game

### ➜ **[https://hkumar10403.github.io/ballistics-lab-2d/](https://hkumar10403.github.io/ballistics-lab-2d/)**

*(Jump straight into the range with [`?autostart=1`](https://hkumar10403.github.io/ballistics-lab-2d/?autostart=1))*

---

## 🎮 Controls

| Action / Feature | Desktop Widescreen | Mobile / Touch |
| :--- | :--- | :--- |
| **Aim** | Mouse Movement | Touch Drag on Viewport |
| **Fire** | Left Mouse Click | `FIRE` Button |
| **Active Reload** | `R` Key — hit the green sweet spot | `RELOAD` Button |
| **Bullet-Time Slow-Mo** | `Space` or Right-Click | `SLOW-MO` Button |
| **Switch Weapon** | `1` (P226), `2` (M870), `3` (M24) | Tap Weapon Card Tabs |
| **Toggle Laser Sight** | `L` Key | `LASER` Button |
| **Mute Audio** | `M` Key | `SFX` Header Button |
| **Share Scorecard** | `C` Key | `SHARE SCORE` Button |
| **Manual Clay Pull** | `P` Key (Aerial Clays mode) | *(automatic launcher)* |
| **Reset Range** | `RESET` Button | `RESET` Button |

---

## 🔥 Feature Overview

### 1️⃣ Three Detailed Firearms with Realistic Handling — `guns.js`

| Weapon | Specs | Signature Mechanics |
| :--- | :--- | :--- |
| **P226 9mm Tactical** | 15-round detachable magazine, 0.14 s semi-auto | Optional **red laser sight** toggle, crisp recoil-spring recovery, spinning 9mm brass ejection |
| **M870 12-Gauge Pump** | 8-pellet cone spread, 0.65 s shell loading | Heavy muzzle blast + camera-shake trauma, **shell-by-shell reload that can be interrupted mid-way to fire**, pump-rack animation, high knockback |
| **M24 Bolt-Action** | 5-round internal clip, 2400 px/s round | **Armor-piercing bullet that drills through up to 4 targets in a line**, true parabolic precision aim line with mil-dot ticks, mandatory bolt-action chamber cycle |

**Shared tactile systems**
- 🎇 Spinning **brass shell casings** eject, bounce and settle on the range floor
- 💥 Dynamic **muzzle-flash lighting** (radial light cast + starburst + smoke puffs)
- 📊 **Active reload bar** — release inside the green zone for a *TACTICAL RELOAD* instant top-off
- 🕰️ **Bullet-Time Focus** — 0.25× time dilation with a draining focus meter and low-pass audio muffling

### 2️⃣ Four Interactive Range Modes & Destructible Targets — `range.js`

| Mode | Contents |
| :--- | :--- |
| **Free-Fire Sandbox** | Zero timer. Steel reactive gongs, pop-up steel, an elevated shelf of **shattering glass bottles**, swinging **bullseye pendulums** (10× centre ring) and **explosive red barrels** with a chain-reaction blast radius |
| **Steel Challenge** | 30-second timed pop-up course, **combo streak multipliers** (2× / 3× / 5×), live accuracy %, and **S / A / B / C rank medals** persisted in `localStorage` |
| **Aerial Clay Launcher** | Fluorescent blaze-orange clay discs launched on varying arcs for mid-air trick shots (double-pull included) |
| **Steel Ricochet Range** | Angled armour plates that reflect rounds with spark trails and a Doppler *sizzle*, plus a ballistic **cover wall** hiding a target that is only reachable via a **bank shot** |

### 3️⃣ Synthesised Web Audio Ballistics — `audio.js`

100 % procedural synthesis — no audio files:

- **P226** sharp supersonic crack + body punch + slide snap
- **M870** sub-bass concussion + roaring wideband blast + two-stage pump rack
- **M24** whip shockwave + heavy .308 crack + long range echo + 4-stage bolt cycle
- **Metallic `ting!`** steel hits, **Doppler ricochet sizzle**, **glass shatter** crystal shards,
  **brass casing clinks**, **reload clicks**, **explosion roar**, **clay break** and UI pops
- Master **mute toggle** plus a slow-motion **low-pass filter** that muffles the whole mix

### 4️⃣ Polished Tactical UI

- Dark industrial / tactical theme with amber, cyan, green and red signal colours
- **Live range renders behind the title screen** — the simulation never stops
- **1-click Copy Range Scorecard** (clipboard + toast confirmation)
- Responsive layout verified at **1920×1080**, **412×915** and **915×412** (Galaxy M34 5G)
- Installable **PWA** (web app manifest + offline service worker)

---

## 📸 Screenshots

**Desktop — 27" widescreen (1920×1080)**

![Desktop screenshot](docs/screenshots/desktop-27in.png)

**Samsung Galaxy M34 5G — portrait (412×915 CSS)**

![Mobile portrait screenshot](docs/screenshots/m34-portrait.png)

**Samsung Galaxy M34 5G — landscape (915×412 CSS)**

![Mobile landscape screenshot](docs/screenshots/m34-landscape.png)

---

## 🧪 Automated Verification

The project ships with its own test harnesses — no framework install required.

```bash
# 1. Serve the game locally
python -m http.server 8777 --bind 127.0.0.1

# 2. Static syntax + DOM contract verification (119 checks)
node tests/verify.cjs

# 3. End-to-end runtime verification in headless Chrome (61 checks)
node tests/e2e.cjs

# 4. Responsive screenshot + layout verification
node tests/screenshots.cjs
```

`tests/e2e.cjs` drives the **real** game through the Chrome DevTools Protocol: it fires every
weapon, verifies ammo, recoil, casing ejection, target hits, glass shattering, barrel detonations,
ricochet bank shots, sniper penetration, the active-reload sweet spot, the interruptible shotgun
reload, slow-mo, ranking persistence, the scorecard copy button, keyboard shortcuts and the HUD —
then sweeps the console for uncaught exceptions and samples the frame rate.

`tests/analyse_scene.py` and `tests/analyse_shot.py` verify the rendered layout numerically
(prop positions, palette presence, overflow, touch-target sizes) from the captured screenshots.

---

## 📦 Project Structure

```text
BallisticsLab2D/
├── index.html            # Tactical HUD, title screen & 60 FPS game loop
├── styles.css            # Responsive dark industrial theme
├── guns.js               # Firearms, projectiles, brass casings, recoil, slow-mo
├── range.js              # Range modes, targets, shattering, ricochet physics
├── audio.js              # Procedural Web Audio synthesiser
├── manifest.json         # PWA web app manifest
├── sw.js                 # Service worker (offline caching)
├── package.json          # npm scripts for serve / verify / test
├── assets/
│   ├── banner.png        # Custom banner rendered with Python Pillow
│   ├── icon-192.png      # PWA icons
│   ├── icon-512.png
│   └── icon.png
├── tools/
│   └── make_assets.py    # Pillow banner + icon generator
├── docs/
│   └── screenshots/      # Desktop + Galaxy M34 portrait/landscape captures
└── tests/
    ├── verify.cjs        # Static syntax & DOM verification (119 checks)
    ├── e2e.cjs           # Headless Chrome end-to-end suite (61 checks)
    ├── screenshots.cjs   # Responsive capture + layout assertions
    ├── analyse_scene.py  # Numeric scene/prop layout analyser
    └── analyse_shot.py   # Screenshot band & palette analyser
```

---

## 🧪 Tech Stack

Vanilla JavaScript (ES2020) · HTML5 Canvas 2D · Web Audio API · CSS Grid/Flexbox ·
Service Worker · Python Pillow (asset generation) · Chrome DevTools Protocol (testing)

---

## 📜 License

Distributed under the **MIT License** — see [`LICENSE`](LICENSE).
