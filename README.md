# 🎯 BALLISTICS LAB // 2D Firearms & Ballistics Simulator

[![Live Demo](https://img.shields.io/badge/Live-Demo-brightgreen?style=for-the-badge&logo=github)](https://hkumar10403.github.io/ballistics-lab-2d/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

![Ballistics Lab Banner](assets/banner.png)

**BALLISTICS LAB** is a polished, tactile, physics-driven 2D Shooting Range & Ballistics Simulator designed to run flawlessly at 60 FPS across both widescreen desktop setups (Mouse aim/fire + keyboard shortcuts) and mobile devices (touch drag-aim + crisp fire/reload buttons), featuring 100% procedural Web Audio synthesis with zero external assets required.

---

## 🔥 Key Features

### 1. Three Detailed Firearms with Realistic Handling (`guns.js`)
* **P226 9mm Tactical Pistol:** Fast semi-auto fire rate, optional red laser sight toggle (`L`), crisp recoil recovery spring, and a 15-round detachable magazine.
* **M870 12-Gauge Pump Shotgun:** Heavy muzzle blast concussion & camera shake trauma, 8-pellet spread physics, shell-by-shell reload (**can interrupt reload mid-way to fire instantly!**), and pump-action rack animation.
* **M24 Bolt-Action Sniper Rifle:** High-velocity piercing armor-penetrating bullet (passes through multiple targets in a straight line), precision mil-dot aim overlay, manual bolt-action chamber cycle, and 5-round internal clip.
* **Tactical Mechanics:** Spinning brass shell casings that eject and bounce on the ground, dynamic muzzle flash lighting and smoke particles, active reload bar (**hit the green sweet spot for a fast tactical reload**), and Bullet-Time Slow-Mo focus toggle (`Space` or `Right-Click`).

### 2. Four Interactive Range Modes & Destructible Targets (`range.js`)
* **Free-Fire Sandbox:** Zero timer sandbox to spawn or test against steel reactive plates, shattering glass bottles, swinging bullseye pendulums, and explosive red barrels.
* **Steel Challenge (Time Trial):** Timed pop-up target course with combo streaks, accuracy tracking, and saved `S` / `A` / `B` / `C` rank medals stored securely in `localStorage`.
* **Aerial Clay Launcher:** Launch fluorescent blaze-orange clay discs across varying arcs for high-flying trick shots.
* **Steel Ricochet Range:** Angled armor plates that reflect bullets with spark trails and Doppler sound sweeps, allowing players to pull off bank shots behind ballistic cover walls.

### 3. Procedural Web Audio Ballistics (`audio.js`)
* Procedurally synthesized gunfire acoustics (9mm pistol crack, 12-gauge shotgun blast + pump rack, heavy sniper rifle pop + bolt cycle).
* Dynamic metallic `ting!` ricochets on steel targets, glass shatters, casing drop clinks, and active reload chimes.

---

## 🎮 Controls Table

| Action / Feature | Desktop Widescreen | Mobile / Touch |
| :--- | :--- | :--- |
| **Aim** | Mouse Movement | Touch Drag on Viewport |
| **Fire** | Left Mouse Click | `FIRE` Button |
| **Active Reload** | `R` Key | `RELOAD` Button |
| **Bullet-Time Slow-Mo** | `Space` or Right-Click | `SLOW-MO` Button |
| **Switch Weapon** | `1` (9mm), `2` (Shotgun), `3` (.308) | Tap Weapon Card Tabs |
| **Toggle Laser Sight** | `L` Key | `LASER` Button |
| **Mute Audio** | `M` Key | Header Mute Button |
| **Share Scorecard** | `C` Key | `SHARE SCORE` Button |

---

## 🚀 Live Demo & Deployment

* **Live GitHub Pages URL:** [https://hkumar10403.github.io/ballistics-lab-2d/](https://hkumar10403.github.io/ballistics-lab-2d/)

## 📦 Project File Architecture

```text
BallisticsLab2D/
├── index.html        # Main tactical HUD & game loop view
├── styles.css        # Responsive dark tactical industrial theme
├── guns.js           # Firearms, projectiles, brass casings, recoil, slow-mo
├── range.js          # Range modes, targets, glass shatters, ricochet physics
├── audio.js          # Procedural Web Audio synthesizer
├── manifest.json     # PWA Web App manifest
├── sw.js             # Service Worker for offline caching
└── assets/
    ├── banner.png    # Custom banner image generated via Python Pillow
    └── icon.png      # App icon
```

---

## 📜 License

Distributed under the **MIT License**. See `LICENSE` for more information.
