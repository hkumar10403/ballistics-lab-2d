/**
 * BALLISTICS LAB - Firearms & Ballistics Engine (guns.js)
 * Implements 3 detailed weapons: P226 9mm, M870 12-Gauge, M24 Bolt-Action Sniper.
 * Features: active reload, brass casing ejection physics, muzzle flash dynamic lighting,
 * laser sights, recoil spring recovery, piercing ballistics, and bullet-time focus.
 */

/**
 * Shared projectile gravity (px/s²). Kept light so long range shots stay
 * satisfying, while still showing a visible, correctable ballistic arc.
 */
const BULLET_GRAVITY = 30;

class Projectile {
  constructor(options) {
    this.x = options.x;
    this.y = options.y;
    this.vx = options.vx;
    this.vy = options.vy;
    this.caliber = options.caliber || '9mm';
    this.damage = options.damage || 35;
    this.knockback = options.knockback || 1.0;
    this.penetration = options.penetration || 1; // 1 = stops on first solid, >1 = pierces
    this.maxPenetrations = this.penetration;
    this.piercedTargets = new Set();
    this.radius = options.radius || 3;
    this.color = options.color || '#ffe082';
    this.tracerColor = options.tracerColor || 'rgba(255, 215, 64, 0.85)';
    this.life = options.life || 3.0; // seconds
    this.trail = [];
    this.maxTrail = options.maxTrail || 8;
    this.ricochetCount = 0;
    this.maxRicochets = options.maxRicochets || 3;
    this.isPellet = options.isPellet || false;
    this.isPiercing = options.isPiercing || false;
  }

  update(dt, gravity = BULLET_GRAVITY) {
    this.life -= dt;
    this.trail.unshift({ x: this.x, y: this.y });
    if (this.trail.length > this.maxTrail) {
      this.trail.pop();
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += gravity * dt; // gentle ballistic drop over long distance
  }

  draw(ctx) {
    if (this.trail.length > 1) {
      ctx.beginPath();
      ctx.moveTo(this.trail[0].x, this.trail[0].y);
      for (let i = 1; i < this.trail.length; i++) {
        ctx.lineTo(this.trail[i].x, this.trail[i].y);
      }
      ctx.strokeStyle = this.tracerColor;
      ctx.lineWidth = this.radius * (this.isPiercing ? 1.8 : 1.2);
      ctx.lineCap = 'round';
      ctx.stroke();

      // Glowing core for high-velocity projectiles
      if (this.isPiercing) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = this.radius * 0.8;
        ctx.stroke();
      }
    }

    // Projectile head
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = this.color;
    ctx.shadowColor = this.color;
    ctx.shadowBlur = this.isPiercing ? 12 : 6;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

class BrassCasing {
  constructor(x, y, type = 'pistol') {
    this.x = x;
    this.y = y;
    this.type = type;

    // Type characteristics
    if (type === 'shotgun') {
      this.width = 16;
      this.height = 7;
      this.color = '#d32f2f'; // Red hull
      this.capColor = '#ffd54f'; // Brass base
      this.mass = 1.6;
    } else if (type === 'sniper') {
      this.width = 18;
      this.height = 5;
      this.color = '#ffb300'; // Amber brass
      this.capColor = '#ffe082';
      this.mass = 2.0;
    } else {
      // 9mm Pistol
      this.width = 10;
      this.height = 4.5;
      this.color = '#ffd54f';
      this.capColor = '#ffca28';
      this.mass = 1.0;
    }

    // Ejection impulse: up and back/right with spin
    const angle = -(Math.PI * 0.45 + (Math.random() * 0.3 - 0.15));
    const speed = 240 + Math.random() * 120;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.rot = Math.random() * Math.PI * 2;
    this.vRot = (Math.random() - 0.5) * 35;
    this.groundY = 0; // set by weapon manager or range
    this.bounces = 0;
    this.maxBounces = 3;
    this.settled = false;
    this.life = 12.0; // fades out after 12 seconds
    this.alpha = 1.0;
  }

  update(dt, groundY) {
    if (this.settled) {
      this.life -= dt;
      if (this.life < 2.0) {
        this.alpha = Math.max(0, this.life / 2.0);
      }
      return;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += 950 * dt; // strong realistic gravity
    this.rot += this.vRot * dt;

    // Ground bounce
    if (this.y >= groundY - this.height) {
      this.y = groundY - this.height;
      this.bounces++;

      // Trigger audio on first two bounces
      if (this.bounces <= 2 && window.audioEngine) {
        window.audioEngine.playCasingDrop(this.type);
      }

      // Restitution with friction
      this.vy = -this.vy * (0.35 + Math.random() * 0.15);
      this.vx *= 0.6;
      this.vRot *= 0.5;

      if (Math.abs(this.vy) < 40 || this.bounces >= this.maxBounces) {
        this.settled = true;
        this.vy = 0;
        this.vx = 0;
        this.vRot = 0;
        this.rot = (Math.random() * 0.2 - 0.1); // sits flat on ground
      }
    }
  }

  draw(ctx) {
    if (this.alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);

    // Draw casing body
    ctx.fillStyle = this.color;
    ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);

    // Draw rim / primer base
    ctx.fillStyle = this.capColor;
    ctx.fillRect(-this.width / 2, -this.height / 2, this.width * 0.25, this.height);

    // Outline
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-this.width / 2, -this.height / 2, this.width, this.height);

    ctx.restore();
  }
}

class WeaponManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.projectiles = [];
    this.casings = [];
    this.muzzleFlash = {
      active: false,
      x: 0,
      y: 0,
      radius: 0,
      intensity: 0,
      duration: 0.05,
      timer: 0,
      color: 'rgba(255, 200, 80, 0.9)'
    };
    this.smokeParticles = [];

    // Gun recoil & handling
    this.recoilOffset = { x: 0, y: 0, angle: 0 };
    this.cameraShake = { x: 0, y: 0, trauma: 0 };

    // Slow-Mo Focus System
    this.isSlowMo = false;
    this.focusMax = 100;
    this.focus = 100;
    this.timeScale = 1.0;

    // Active Reload Mechanics
    this.activeReload = {
      active: false,
      progress: 0, // 0 to 1
      duration: 1.5, // total reload duration
      sweetStart: 0.45,
      sweetEnd: 0.65,
      state: 'idle', // 'idle', 'progress', 'perfect', 'failed'
      feedbackText: '',
      feedbackColor: '#00e676',
      feedbackTimer: 0
    };

    // Weapons Catalog
    this.weapons = {
      p226: {
        id: 'p226',
        name: 'P226 9mm Tactical',
        type: 'pistol',
        magCapacity: 15,
        currentAmmo: 15,
        fireRate: 0.14, // fast semi-auto
        recoilKick: 18,
        screenKick: 4,
        recoilRecovery: 18.0,
        reloadDuration: 1.6,
        sweetStart: 0.42,
        sweetEnd: 0.65,
        bulletSpeed: 1400,
        damage: 45,
        penetration: 1,
        laserActive: false,
        supportsLaser: true,
        chamberCycleRequired: false,
        isShellReload: false
      },
      m870: {
        id: 'm870',
        name: 'M870 12-Gauge Shotgun',
        type: 'shotgun',
        magCapacity: 7,
        currentAmmo: 7,
        fireRate: 0.85, // pump action interval
        recoilKick: 48,
        screenKick: 16,
        recoilRecovery: 10.0,
        reloadDuration: 0.65, // per shell
        sweetStart: 0.35,
        sweetEnd: 0.65,
        pelletCount: 8,
        pelletSpread: 0.085, // radians cone
        bulletSpeed: 1100,
        damage: 28, // x 8 = 224 max
        knockback: 3.5,
        penetration: 1,
        laserActive: false,
        supportsLaser: false,
        chamberCycleRequired: true,
        pumpTimer: 0,
        isShellReload: true,
        isPumping: false
      },
      m24: {
        id: 'm24',
        name: 'M24 Bolt-Action Sniper',
        type: 'sniper',
        magCapacity: 5,
        currentAmmo: 5,
        fireRate: 1.25, // manual bolt cycle
        recoilKick: 55,
        screenKick: 18,
        recoilRecovery: 7.0,
        reloadDuration: 2.2,
        sweetStart: 0.45,
        sweetEnd: 0.68,
        bulletSpeed: 2400,
        damage: 180,
        knockback: 2.5,
        penetration: 4, // Pierces up to 4 targets in line!
        laserActive: false,
        supportsLaser: false,
        chamberCycleRequired: true,
        boltCycleTimer: 0,
        isCyclingBolt: false,
        isShellReload: false
      }
    };

    this.currentWeaponId = 'p226';
    this.fireTimer = 0;
    this.isReloading = false;
    this.targetAim = { x: 400, y: 300 };
    this.currentAim = { x: 400, y: 300 };
    this.gunOrigin = { x: 120, y: 480 };
  }

  get current() {
    return this.weapons[this.currentWeaponId];
  }

  selectWeapon(id) {
    if (!this.weapons[id] || this.currentWeaponId === id) return;
    this.currentWeaponId = id;
    this.isReloading = false;
    this.activeReload.active = false;
    this.activeReload.state = 'idle';
    this.fireTimer = 0.2; // brief switch delay
    if (window.audioEngine) {
      window.audioEngine.playMechanicalClick(0.7, 1600);
    }
  }

  toggleLaser() {
    if (this.current.supportsLaser) {
      this.current.laserActive = !this.current.laserActive;
      if (window.audioEngine) {
        window.audioEngine.playMechanicalClick(0.4, 3000);
      }
      return this.current.laserActive;
    }
    return false;
  }

  toggleSlowMo() {
    if (this.isSlowMo) {
      this.isSlowMo = false;
      this.timeScale = 1.0;
      if (window.audioEngine) window.audioEngine.setSlowMotion(false);
    } else {
      if (this.focus > 15) {
        this.isSlowMo = true;
        this.timeScale = 0.25;
        if (window.audioEngine) window.audioEngine.setSlowMotion(true);
      }
    }
    return this.isSlowMo;
  }

  startReload() {
    const w = this.current;
    if (this.isReloading || w.currentAmmo >= w.magCapacity) {
      // If already reloading and is an active reload attempt, check timing!
      if (this.isReloading && this.activeReload.active) {
        this.evaluateActiveReload();
      }
      return;
    }

    this.isReloading = true;
    this.activeReload.active = true;
    this.activeReload.progress = 0;
    this.activeReload.duration = w.reloadDuration;
    this.activeReload.sweetStart = w.sweetStart;
    this.activeReload.sweetEnd = w.sweetEnd;
    this.activeReload.state = 'progress';

    if (window.audioEngine) {
      window.audioEngine.playActiveReload('start');
    }
  }

  evaluateActiveReload() {
    const ar = this.activeReload;
    if (!ar.active || ar.state !== 'progress') return;

    if (ar.progress >= ar.sweetStart && ar.progress <= ar.sweetEnd) {
      // PERFECT TACTICAL RELOAD!
      ar.state = 'perfect';
      ar.feedbackText = '★ TACTICAL RELOAD ★';
      ar.feedbackColor = '#00e676';
      ar.feedbackTimer = 1.2;

      const w = this.current;
      if (w.isShellReload) {
        // Instant top-off for shotgun!
        w.currentAmmo = w.magCapacity;
      } else {
        w.currentAmmo = w.magCapacity;
      }

      this.isReloading = false;
      ar.active = false;

      if (window.audioEngine) {
        window.audioEngine.playActiveReload('sweet');
      }
    } else {
      // FUMBLED / MISSED ACTIVE RELOAD!
      ar.state = 'failed';
      ar.feedbackText = 'RELOAD FUMBLED';
      ar.feedbackColor = '#ff5252';
      ar.feedbackTimer = 1.0;

      // Penalize with extra delay
      ar.progress = Math.max(0, ar.progress - 0.25);

      if (window.audioEngine) {
        window.audioEngine.playActiveReload('fail');
      }
    }
  }

  triggerFire(targetX, targetY) {
    const w = this.current;

    // Shotgun reload interrupt: CAN INTERRUPT RELOAD MID-WAY TO FIRE!
    if (this.isReloading && w.isShellReload && w.currentAmmo > 0) {
      this.isReloading = false;
      this.activeReload.active = false;
      this.activeReload.state = 'idle';
      // Proceed immediately to shoot with loaded shells!
    } else if (this.isReloading) {
      // Other weapons cannot shoot while reloading
      return false;
    }

    // Chamber cycle checks
    if (w.type === 'shotgun' && w.isPumping) return false;
    if (w.type === 'sniper' && w.isCyclingBolt) return false;

    // Fire rate check
    if (this.fireTimer > 0) return false;

    // Out of ammo check
    if (w.currentAmmo <= 0) {
      if (window.audioEngine) window.audioEngine.playDryFire();
      this.fireTimer = 0.25;
      this.startReload();
      return false;
    }

    // Consume ammo
    w.currentAmmo--;
    this.fireTimer = w.fireRate;

    // Notify the range so shot statistics stay accurate on every firing path.
    if (typeof this.onShotFired === 'function') {
      this.onShotFired();
    }

    // Calculate barrel muzzle position
    const muzzle = this.getMuzzlePosition();

    // Spawn Projectile(s)
    const dx = targetX - muzzle.x;
    const dy = targetY - muzzle.y;
    const baseAngle = Math.atan2(dy, dx);

    if (w.type === 'shotgun') {
      // 8-Pellet Spread Physics
      for (let i = 0; i < w.pelletCount; i++) {
        const spread = (Math.random() - 0.5) * w.pelletSpread;
        const speed = w.bulletSpeed * (0.92 + Math.random() * 0.16);
        const pAngle = baseAngle + spread;
        this.projectiles.push(new Projectile({
          x: muzzle.x,
          y: muzzle.y,
          vx: Math.cos(pAngle) * speed,
          vy: Math.sin(pAngle) * speed,
          caliber: '12ga',
          damage: w.damage,
          knockback: w.knockback,
          penetration: 1,
          radius: 2.2,
          color: '#ffe082',
          tracerColor: 'rgba(255, 193, 7, 0.7)',
          isPellet: true,
          life: 2.2
        }));
      }

      // Shotgun recoil kick
      this.applyRecoil(w.recoilKick, w.screenKick);

      // Play blast sound
      if (window.audioEngine) window.audioEngine.playShotgun();

      // Trigger pump rack after short pause
      w.isPumping = true;
      w.pumpTimer = 0.45;

    } else if (w.type === 'sniper') {
      // M24 High-Velocity Piercing Bullet
      const speed = w.bulletSpeed;
      this.projectiles.push(new Projectile({
        x: muzzle.x,
        y: muzzle.y,
        vx: Math.cos(baseAngle) * speed,
        vy: Math.sin(baseAngle) * speed,
        caliber: '.308 Win',
        damage: w.damage,
        knockback: w.knockback,
        penetration: w.penetration, // pierces multiple targets!
        radius: 4.0,
        color: '#ffffff',
        tracerColor: 'rgba(255, 235, 59, 0.95)',
        isPiercing: true,
        maxTrail: 16,
        life: 3.5
      }));

      // Heavy recoil kick
      this.applyRecoil(w.recoilKick, w.screenKick);

      // Play sniper sound
      if (window.audioEngine) window.audioEngine.playSniper();

      // Trigger bolt cycle
      w.isCyclingBolt = true;
      w.boltCycleTimer = 0.85;

    } else {
      // P226 9mm Tactical Pistol
      const speed = w.bulletSpeed;
      this.projectiles.push(new Projectile({
        x: muzzle.x,
        y: muzzle.y,
        vx: Math.cos(baseAngle) * speed,
        vy: Math.sin(baseAngle) * speed,
        caliber: '9mm',
        damage: w.damage,
        knockback: 1.0,
        penetration: 1,
        radius: 3.0,
        color: '#ffd54f',
        tracerColor: 'rgba(255, 213, 79, 0.85)',
        life: 2.5
      }));

      // Eject 9mm brass casing immediately
      this.ejectCasing(muzzle.x - 20, muzzle.y, 'pistol');

      // Crisp recoil recovery
      this.applyRecoil(w.recoilKick, w.screenKick);

      // Play pistol sound
      if (window.audioEngine) window.audioEngine.playPistol();
    }

    // Dynamic Muzzle Flash & Smoke
    this.triggerMuzzleFlash(muzzle.x, muzzle.y, w.type);

    return true;
  }

  applyRecoil(gunKick, screenKick) {
    this.recoilOffset.y += gunKick;
    this.recoilOffset.x -= gunKick * 0.2;
    this.recoilOffset.angle -= 0.12;

    // Screen Shake Trauma (0 to 1)
    this.cameraShake.trauma = Math.min(1.0, this.cameraShake.trauma + screenKick / 20);
  }

  ejectCasing(x, y, type) {
    this.casings.push(new BrassCasing(x, y, type));
  }

  triggerMuzzleFlash(x, y, type) {
    let radius = 60;
    let color = 'rgba(255, 210, 110, 0.95)';
    if (type === 'shotgun') {
      radius = 110;
      color = 'rgba(255, 170, 60, 0.95)';
    } else if (type === 'sniper') {
      radius = 90;
      color = 'rgba(255, 240, 180, 0.98)';
    }

    this.muzzleFlash.active = true;
    this.muzzleFlash.x = x;
    this.muzzleFlash.y = y;
    this.muzzleFlash.radius = radius;
    this.muzzleFlash.intensity = 1.0;
    this.muzzleFlash.timer = 0.06;
    this.muzzleFlash.color = color;

    // Spawn smoke puff particles
    const smokeCount = type === 'shotgun' ? 12 : 6;
    for (let i = 0; i < smokeCount; i++) {
      this.smokeParticles.push({
        x: x + (Math.random() * 20 - 10),
        y: y + (Math.random() * 20 - 10),
        vx: 40 + Math.random() * 60,
        vy: -20 - Math.random() * 40,
        radius: 8 + Math.random() * 12,
        alpha: 0.5 + Math.random() * 0.3,
        life: 0.6 + Math.random() * 0.5
      });
    }
  }

  getMuzzlePosition() {
    // Computes dynamic muzzle position on screen considering canvas dimensions and weapon model
    const w = this.canvas.width;
    const h = this.canvas.height;
    // Gun origin stationed on lower left tactical firing bench
    const originX = Math.min(160, w * 0.18);
    const originY = h - Math.min(160, h * 0.22);

    const aimX = this.targetAim.x;
    const aimY = this.targetAim.y;
    const angle = Math.atan2(aimY - originY, aimX - originX);

    let barrelLength = 100;
    if (this.current.type === 'shotgun') barrelLength = 145;
    if (this.current.type === 'sniper') barrelLength = 190;

    return {
      x: originX + Math.cos(angle) * barrelLength + this.recoilOffset.x,
      y: originY + Math.sin(angle) * barrelLength - this.recoilOffset.y,
      angle: angle,
      originX: originX,
      originY: originY
    };
  }

  update(rawDt, groundY) {
    const dt = rawDt * this.timeScale;

    // Slow-Mo Focus Meter management
    if (this.isSlowMo) {
      this.focus = Math.max(0, this.focus - rawDt * 22);
      if (this.focus <= 0) {
        this.toggleSlowMo(); // auto exit when drained
      }
    } else {
      // Focus recharge
      this.focus = Math.min(this.focusMax, this.focus + rawDt * 14);
    }

    // Fire cooldown timer
    if (this.fireTimer > 0) {
      this.fireTimer -= dt;
    }

    // Shotgun pump cycle update
    const w = this.current;
    if (w.type === 'shotgun' && w.isPumping) {
      w.pumpTimer -= dt;
      if (w.pumpTimer <= 0) {
        w.isPumping = false;
        if (window.audioEngine) window.audioEngine.playPumpRack();
        const muzzle = this.getMuzzlePosition();
        this.ejectCasing(muzzle.x - 30, muzzle.y, 'shotgun');
      }
    }

    // Sniper bolt cycle update
    if (w.type === 'sniper' && w.isCyclingBolt) {
      w.boltCycleTimer -= dt;
      if (w.boltCycleTimer <= 0) {
        w.isCyclingBolt = false;
        if (window.audioEngine) window.audioEngine.playBoltCycle();
        const muzzle = this.getMuzzlePosition();
        this.ejectCasing(muzzle.x - 40, muzzle.y, 'sniper');
      }
    }

    // Active Reload Progress
    if (this.isReloading) {
      this.activeReload.progress += (rawDt / this.activeReload.duration);

      if (w.isShellReload) {
        // M870 Shell-by-Shell loading: loads 1 shell every reload step
        if (this.activeReload.progress >= 1.0) {
          w.currentAmmo++;
          if (window.audioEngine) window.audioEngine.playMechanicalClick(0.65, 1800);
          if (w.currentAmmo < w.magCapacity) {
            // Load next shell
            this.activeReload.progress = 0;
          } else {
            // Fully loaded
            this.isReloading = false;
            this.activeReload.active = false;
            this.activeReload.state = 'idle';
            if (window.audioEngine) window.audioEngine.playPumpRack();
          }
        }
      } else {
        // Magazine reloads (P226, M24)
        if (this.activeReload.progress >= 1.0) {
          w.currentAmmo = w.magCapacity;
          this.isReloading = false;
          this.activeReload.active = false;
          this.activeReload.state = 'idle';
          if (window.audioEngine) window.audioEngine.playActiveReload('success');
        }
      }
    }

    // Reload feedback text fading
    if (this.activeReload.feedbackTimer > 0) {
      this.activeReload.feedbackTimer -= rawDt;
    }

    // Crisp Recoil spring recovery
    this.recoilOffset.y += (0 - this.recoilOffset.y) * Math.min(1.0, dt * w.recoilRecovery);
    this.recoilOffset.x += (0 - this.recoilOffset.x) * Math.min(1.0, dt * w.recoilRecovery);
    this.recoilOffset.angle += (0 - this.recoilOffset.angle) * Math.min(1.0, dt * w.recoilRecovery);

    // Camera Shake decay
    if (this.cameraShake.trauma > 0) {
      this.cameraShake.trauma = Math.max(0, this.cameraShake.trauma - rawDt * 1.8);
      const shakeAmount = Math.pow(this.cameraShake.trauma, 2) * 12;
      this.cameraShake.x = (Math.random() - 0.5) * shakeAmount;
      this.cameraShake.y = (Math.random() - 0.5) * shakeAmount;
    } else {
      this.cameraShake.x = 0;
      this.cameraShake.y = 0;
    }

    // Muzzle flash timer
    if (this.muzzleFlash.active) {
      this.muzzleFlash.timer -= dt;
      if (this.muzzleFlash.timer <= 0) {
        this.muzzleFlash.active = false;
      }
    }

    // Smoke particles update
    for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
      const p = this.smokeParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.radius += dt * 15;
      p.alpha -= dt * 0.6;
      p.life -= dt;
      if (p.life <= 0 || p.alpha <= 0) {
        this.smokeParticles.splice(i, 1);
      }
    }

    // Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.update(dt);
      if (proj.life <= 0 || proj.x > this.canvas.width + 100 || proj.y > groundY + 20) {
        this.projectiles.splice(i, 1);
      }
    }

    // Update Casings
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.update(dt, groundY);
      if (c.life <= 0) {
        this.casings.splice(i, 1);
      }
    }
  }

  draw(ctx, groundY) {
    // 1. Draw Casings on the ground
    for (const c of this.casings) {
      c.draw(ctx);
    }

    // 2. Draw Projectiles & Tracers
    for (const proj of this.projectiles) {
      proj.draw(ctx);
    }

    // 3. Draw Smoke Particles
    for (const p of this.smokeParticles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(180, 180, 180, ${Math.max(0, p.alpha * 0.35)})`;
      ctx.fill();
    }

    // 4. Draw Laser Sight (if P226 laser toggle is active)
    if (this.current.laserActive) {
      this.drawLaserSight(ctx);
    }

    // 5. Draw M24 Precision Aim Line (if sniper is equipped)
    if (this.current.type === 'sniper') {
      this.drawSniperPrecisionAim(ctx);
    }

    // 6. Draw Tactile Weapon Silhouette & Firing Bench
    this.drawFirearm(ctx);

    // 7. Draw Dynamic Muzzle Flash Lighting
    if (this.muzzleFlash.active) {
      this.drawMuzzleFlash(ctx);
    }
  }

  drawLaserSight(ctx) {
    const muzzle = this.getMuzzlePosition();
    const aimX = this.targetAim.x;
    const aimY = this.targetAim.y;

    // Laser beam ray
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(muzzle.x, muzzle.y);
    ctx.lineTo(aimX, aimY);
    ctx.strokeStyle = 'rgba(255, 23, 68, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Intense center core
    ctx.strokeStyle = 'rgba(255, 128, 128, 0.85)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Laser Dot at target point
    ctx.beginPath();
    ctx.arc(aimX, aimY, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ff1744';
    ctx.shadowColor = '#ff1744';
    ctx.shadowBlur = 10;
    ctx.fill();

    // Laser dot bloom
    ctx.beginPath();
    ctx.arc(aimX, aimY, 7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 23, 68, 0.25)';
    ctx.fill();
    ctx.restore();
  }

  drawSniperPrecisionAim(ctx) {
    const muzzle = this.getMuzzlePosition();
    const aimX = this.targetAim.x;
    const aimY = this.targetAim.y;

    ctx.save();

    // Predicted ballistic trajectory (true parabolic arc with gravity).
    const speed = this.current.bulletSpeed;
    const dx = aimX - muzzle.x;
    const dy = aimY - muzzle.y;
    const dist = Math.hypot(dx, dy);
    const vx = (dx / dist) * speed;
    const vy = (dy / dist) * speed;

    // Time of flight to the aim point
    const tof = Math.max(0.08, Math.abs(dist / (vx || 1)));
    const steps = 26;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = (tof * i) / steps;
      const px = muzzle.x + vx * t;
      const py = muzzle.y + vy * t + 0.5 * BULLET_GRAVITY * t * t;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(0, 230, 118, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Impact marker showing where the round actually lands
    const impactY = aimY + 0.5 * BULLET_GRAVITY * tof * tof;
    ctx.beginPath();
    ctx.arc(aimX, impactY, 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 230, 118, 0.85)';
    ctx.fill();

    // Mil-dot style range ticks along the trajectory
    ctx.fillStyle = 'rgba(0, 230, 118, 0.6)';
    for (let i = 1; i < 5; i++) {
      const t = (tof * i) / 5;
      const px = muzzle.x + vx * t;
      const py = muzzle.y + vy * t + 0.5 * BULLET_GRAVITY * t * t;
      ctx.fillRect(px - 1, py - 5, 2, 4);
    }

    // Reticle brackets around the aim point
    ctx.strokeStyle = 'rgba(0, 230, 118, 0.7)';
    ctx.lineWidth = 1.5;
    const size = 14;

    // Top-left
    ctx.beginPath();
    ctx.moveTo(aimX - size, aimY - size + 5);
    ctx.lineTo(aimX - size, aimY - size);
    ctx.lineTo(aimX - size + 5, aimY - size);
    ctx.stroke();

    // Top-right
    ctx.beginPath();
    ctx.moveTo(aimX + size, aimY - size + 5);
    ctx.lineTo(aimX + size, aimY - size);
    ctx.lineTo(aimX + size - 5, aimY - size);
    ctx.stroke();

    // Bottom-left
    ctx.beginPath();
    ctx.moveTo(aimX - size, aimY + size - 5);
    ctx.lineTo(aimX - size, aimY + size);
    ctx.lineTo(aimX - size + 5, aimY + size);
    ctx.stroke();

    // Bottom-right
    ctx.beginPath();
    ctx.moveTo(aimX + size, aimY + size - 5);
    ctx.lineTo(aimX + size, aimY + size);
    ctx.lineTo(aimX + size - 5, aimY + size);
    ctx.stroke();

    ctx.restore();
  }

  drawFirearm(ctx) {
    const muzzle = this.getMuzzlePosition();
    const originX = muzzle.originX;
    const originY = muzzle.originY;
    const angle = muzzle.angle;
    const w = this.current;

    ctx.save();
    ctx.translate(originX, originY);
    ctx.rotate(angle + this.recoilOffset.angle * 0.2);
    ctx.translate(this.recoilOffset.x * 0.3, -this.recoilOffset.y * 0.3);

    // Draw weapon base / silhouette
    if (w.type === 'pistol') {
      // P226 Tactical Pistol
      // Slide
      ctx.fillStyle = '#263238';
      ctx.fillRect(0, -14, 90, 16);
      // Serrations
      ctx.fillStyle = '#1e272c';
      for (let i = 8; i < 30; i += 4) {
        ctx.fillRect(i, -14, 2, 12);
      }
      // Frame / Grip
      ctx.fillStyle = '#1a1f24';
      ctx.beginPath();
      ctx.moveTo(10, 2);
      ctx.lineTo(24, 45);
      ctx.lineTo(44, 45);
      ctx.lineTo(40, 2);
      ctx.closePath();
      ctx.fill();

      // Laser module under barrel
      if (w.supportsLaser) {
        ctx.fillStyle = '#37474f';
        ctx.fillRect(50, 2, 32, 8);
        if (w.laserActive) {
          ctx.fillStyle = '#ff1744';
          ctx.beginPath();
          ctx.arc(82, 6, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Highlight bevel
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(0, -14, 90, 16);

    } else if (w.type === 'shotgun') {
      // M870 12-Gauge Pump
      // Barrel
      ctx.fillStyle = '#212121';
      ctx.fillRect(0, -12, 135, 12);
      // Tubular magazine underneath
      ctx.fillStyle = '#2e393f';
      ctx.fillRect(0, 0, 115, 10);
      // Pump forearm (slides back if cycling)
      const pumpSlide = w.isPumping ? -18 : 0;
      ctx.fillStyle = '#424242';
      ctx.fillRect(55 + pumpSlide, -2, 40, 14);
      // Receiver
      ctx.fillStyle = '#1c2226';
      ctx.fillRect(-25, -16, 50, 24);
      // Stock
      ctx.fillStyle = '#4e342e'; // Dark synthetic wood stock
      ctx.beginPath();
      ctx.moveTo(-25, -16);
      ctx.lineTo(-65, -8);
      ctx.lineTo(-70, 30);
      ctx.lineTo(-30, 22);
      ctx.closePath();
      ctx.fill();

    } else if (w.type === 'sniper') {
      // M24 Bolt-Action Sniper
      // Heavy Fluted Match Barrel
      ctx.fillStyle = '#1c2328';
      ctx.fillRect(0, -10, 180, 10);
      // Muzzle brake
      ctx.fillStyle = '#0f1418';
      ctx.fillRect(175, -13, 15, 16);
      // Scope mount & Tactical Scope
      ctx.fillStyle = '#2c3e50';
      ctx.fillRect(15, -28, 75, 12);
      ctx.fillRect(10, -32, 20, 18); // eyepiece
      ctx.fillRect(75, -34, 25, 22); // objective bell
      ctx.fillStyle = '#00e676';
      ctx.fillRect(99, -32, 2, 18); // coated lens tint
      // Receiver & Bolt handle
      ctx.fillStyle = '#263238';
      ctx.fillRect(-20, -12, 55, 18);
      // Bolt handle (rotates up if cycling)
      ctx.fillStyle = '#b0bec5';
      const boltAngle = w.isCyclingBolt ? -0.4 : 0;
      ctx.save();
      ctx.translate(10, -10);
      ctx.rotate(boltAngle);
      ctx.fillRect(-3, -8, 6, 8);
      ctx.beginPath();
      ctx.arc(0, -10, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Match Stock
      ctx.fillStyle = '#37474f';
      ctx.beginPath();
      ctx.moveTo(-20, -12);
      ctx.lineTo(-80, -4);
      ctx.lineTo(-85, 34);
      ctx.lineTo(-35, 25);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  drawMuzzleFlash(ctx) {
    const flash = this.muzzleFlash;
    ctx.save();

    // Radial dynamic light cast onto surroundings
    const radGrd = ctx.createRadialGradient(flash.x, flash.y, 4, flash.x, flash.y, flash.radius);
    radGrd.addColorStop(0, '#ffffff');
    radGrd.addColorStop(0.3, flash.color);
    radGrd.addColorStop(1, 'rgba(255, 200, 50, 0)');

    ctx.beginPath();
    ctx.arc(flash.x, flash.y, flash.radius, 0, Math.PI * 2);
    ctx.fillStyle = radGrd;
    ctx.fill();

    // Starburst spikes
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    const spikeCount = 5;
    for (let i = 0; i < spikeCount; i++) {
      const angle = (Math.PI * 2 / spikeCount) * i + Math.random() * 0.4;
      const len = flash.radius * (0.6 + Math.random() * 0.4);
      ctx.beginPath();
      ctx.moveTo(flash.x, flash.y);
      ctx.lineTo(flash.x + Math.cos(angle) * len, flash.y + Math.sin(angle) * len);
      ctx.stroke();
    }

    ctx.restore();
  }
}

window.WeaponManager = WeaponManager;
window.Projectile = Projectile;
window.BrassCasing = BrassCasing;
window.BULLET_GRAVITY = BULLET_GRAVITY;
