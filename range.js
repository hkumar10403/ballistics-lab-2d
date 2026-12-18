/**
 * BALLISTICS LAB - Range Systems & Destructible Physics Targets (range.js)
 * Implements 4 Interactive Range Modes:
 * 1. Free-Fire Sandbox (Steel plates, glass bottles, swinging pendulums, explosive barrels)
 * 2. Steel Challenge (Time Trial with combo streaks, accuracy %, and S/A/B/C rankings)
 * 3. Aerial Clay Launcher (Trap/skeet shooting with varying arcs)
 * 4. Steel Ricochet Range (Angled armor plates reflecting bullets for trick bank shots behind cover)
 */

/**
 * Continuous (swept) collision helpers.
 * High-velocity rounds travel 40-60px per frame, so a naive point-in-shape test
 * lets bullets tunnel straight through targets. These helpers test the whole
 * segment travelled during the frame.
 */
function sweptCircleHit(p1, p2, cx, cy, radius) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const fx = p1.x - cx;
  const fy = p1.y - cy;
  const a = dx * dx + dy * dy;

  if (a === 0) {
    return (fx * fx + fy * fy) <= radius * radius ? 0 : -1;
  }

  let t = -(fx * dx + fy * dy) / a;
  t = Math.max(0, Math.min(1, t));
  const nx = p1.x + dx * t - cx;
  const ny = p1.y + dy * t - cy;
  return (nx * nx + ny * ny) <= radius * radius ? t : -1;
}

function sweptRectHit(p1, p2, left, top, right, bottom) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  let tMin = 0;
  let tMax = 1;

  const axis = (p, d, lo, hi) => {
    if (Math.abs(d) < 1e-8) {
      return p >= lo && p <= hi;
    }
    let t1 = (lo - p) / d;
    let t2 = (hi - p) / d;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    return tMax >= tMin;
  };

  if (!axis(p1.x, dx, left, right)) return -1;
  if (!axis(p1.y, dy, top, bottom)) return -1;
  return tMin;
}

function sweptEllipseHit(p1, p2, cx, cy, rx, ry, extra = 0) {
  // Transform into unit-circle space, then reuse the circle sweep.
  const ax = (p1.x - cx) / rx;
  const ay = (p1.y - cy) / ry;
  const bx = (p2.x - cx) / rx;
  const by = (p2.y - cy) / ry;
  const radius = 1 + extra / Math.min(rx, ry);
  return sweptCircleHit({ x: ax, y: ay }, { x: bx, y: by }, 0, 0, radius);
}

function pointOnSegment(p1, p2, t) {
  return { x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t };
}

class Particle {
  constructor(x, y, vx, vy, color, radius, life, gravity = 600) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.color = color;
    this.radius = radius;
    this.life = life;
    this.maxLife = life;
    this.gravity = gravity;
    this.alpha = 1.0;
  }

  update(dt, groundY) {
    this.life -= dt;
    this.alpha = Math.max(0, this.life / this.maxLife);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += this.gravity * dt;

    if (this.y >= groundY) {
      this.y = groundY;
      this.vy = -this.vy * 0.35;
      this.vx *= 0.7;
    }
  }

  draw(ctx) {
    if (this.alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = this.color;
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 4;
    ctx.fill();
    ctx.restore();
  }
}

class GlassShard {
  constructor(x, y, vx, vy) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.rot = Math.random() * Math.PI * 2;
    this.vRot = (Math.random() - 0.5) * 20;
    this.size = 3 + Math.random() * 6;
    this.life = 4.0;
    this.maxLife = 4.0;
    this.color = Math.random() > 0.5 ? 'rgba(76, 175, 80, 0.75)' : 'rgba(178, 223, 219, 0.85)';
  }

  update(dt, groundY) {
    this.life -= dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += 850 * dt;
    this.rot += this.vRot * dt;

    if (this.y >= groundY - this.size) {
      this.y = groundY - this.size;
      this.vy = -this.vy * 0.3;
      this.vx *= 0.65;
      this.vRot *= 0.5;
    }
  }

  draw(ctx) {
    const alpha = Math.max(0, this.life / this.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);

    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.moveTo(-this.size, -this.size / 2);
    ctx.lineTo(this.size, -this.size / 3);
    ctx.lineTo(this.size / 2, this.size);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  }
}

class SteelPlateTarget {
  constructor(x, y, radius = 24, isPopper = false) {
    this.type = 'steel_plate';
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.isPopper = isPopper;
    this.angle = 0; // tilt angle when hit
    this.angleVel = 0;
    this.spring = 45;
    this.damping = 8;
    this.isDown = false;
    this.downTimer = 0;
    this.scoreValue = 150;
    this.hits = 0;
  }

  checkHit(proj) {
    if (this.isDown) return false;
    const dx = proj.x - this.x;
    const dy = proj.y - this.y;
    return Math.hypot(dx, dy) <= (this.radius + proj.radius);
  }

  onHit(proj, range) {
    this.hits++;
    const knock = proj.knockback || 1.0;
    this.angleVel += 16 * knock;

    if (this.isPopper) {
      this.isDown = true;
      this.downTimer = 3.5; // auto-resets in 3.5s
    }

    // Metallic TING sound
    if (window.audioEngine) {
      const pitch = 1.0 + (30 - this.radius) * 0.02;
      window.audioEngine.playSteelHit(pitch);
    }

    // Spark shower
    range.spawnSparks(proj.x, proj.y, -proj.vx * 0.3, 14);

    return {
      points: this.scoreValue,
      label: this.isPopper ? 'STEEL POPPER DOWN!' : 'STEEL TING!'
    };
  }

  update(dt) {
    if (this.isDown) {
      this.downTimer -= dt;
      if (this.downTimer <= 0) {
        this.isDown = false;
        this.angle = 0;
        this.angleVel = 0;
        if (window.audioEngine) window.audioEngine.playMechanicalClick(0.3, 2000);
      }
      return;
    }

    // Damped harmonic oscillation
    const force = -this.spring * this.angle - this.damping * this.angleVel;
    this.angleVel += force * dt;
    this.angle += this.angleVel * dt;
  }

  draw(ctx, groundY) {
    ctx.save();
    // Stand legs
    ctx.strokeStyle = '#37474f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(this.x, groundY);
    ctx.lineTo(this.x - 18, groundY);
    ctx.moveTo(this.x, groundY);
    ctx.lineTo(this.x + 18, groundY);
    ctx.stroke();

    // Hinge / Gong
    ctx.translate(this.x, this.y);
    if (this.isDown) {
      ctx.rotate(Math.PI * 0.45); // knocked flat
    } else {
      ctx.rotate(this.angle);
    }

    // Steel Plate Gong
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#b0bec5';
    ctx.fill();

    // Center bullseye ring on plate
    ctx.beginPath();
    ctx.arc(0, 0, this.radius * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = '#ff5252';
    ctx.fill();

    // Steel edge bevel
    ctx.strokeStyle = '#eceff1';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Shackle hanger
    ctx.fillStyle = '#263238';
    ctx.fillRect(-4, -this.radius - 8, 8, 8);

    ctx.restore();
  }
}

class GlassBottleTarget {
  constructor(x, y) {
    this.type = 'glass_bottle';
    this.x = x;
    this.y = y;
    this.width = 16;
    this.height = 36;
    this.destroyed = false;
    this.scoreValue = 250;
    this.color = Math.random() > 0.4 ? '#43a047' : '#00897b'; // Emerald or amber bottle
  }

  checkHit(proj) {
    if (this.destroyed) return false;
    return (
      proj.x >= this.x - this.width / 2 &&
      proj.x <= this.x + this.width / 2 &&
      proj.y >= this.y - this.height &&
      proj.y <= this.y
    );
  }

  onHit(proj, range) {
    if (this.destroyed) return null;
    this.destroyed = true;

    if (window.audioEngine) {
      window.audioEngine.playGlassShatter();
    }

    // Spawn 16 glass shards
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * 2 / 16) * i + Math.random() * 0.3;
      const speed = 120 + Math.random() * 220;
      range.glassShards.push(new GlassShard(
        this.x,
        this.y - this.height / 2,
        Math.cos(angle) * speed + proj.vx * 0.1,
        Math.sin(angle) * speed - 60
      ));
    }

    return {
      points: this.scoreValue,
      label: 'GLASS SHATTER!'
    };
  }

  update(dt) {}

  draw(ctx) {
    if (this.destroyed) return;
    ctx.save();
    ctx.translate(this.x, this.y);

    // Bottle body
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.moveTo(-this.width / 2, 0);
    ctx.lineTo(-this.width / 2, -this.height * 0.6);
    ctx.lineTo(-this.width * 0.25, -this.height * 0.85);
    ctx.lineTo(-this.width * 0.25, -this.height);
    ctx.lineTo(this.width * 0.25, -this.height);
    ctx.lineTo(this.width * 0.25, -this.height * 0.85);
    ctx.lineTo(this.width / 2, -this.height * 0.6);
    ctx.lineTo(this.width / 2, 0);
    ctx.closePath();
    ctx.fill();

    // Specular highlight stripe
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-this.width * 0.25, -4);
    ctx.lineTo(-this.width * 0.25, -this.height * 0.6);
    ctx.stroke();

    // Bottle cap
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(-this.width * 0.28, -this.height - 3, this.width * 0.56, 3);

    ctx.restore();
  }
}

class SwingingPendulumTarget {
  constructor(pivotX, pivotY, length = 160) {
    this.type = 'swinging_pendulum';
    this.pivotX = pivotX;
    this.pivotY = pivotY;
    this.length = length;
    this.theta = 0;
    this.thetaVel = 0;
    this.radius = 28;
    this.gravity = 980;
    this.damping = 0.985;
    this.scoreValue = 300;
  }

  getBobPosition() {
    return {
      x: this.pivotX + Math.sin(this.theta) * this.length,
      y: this.pivotY + Math.cos(this.theta) * this.length
    };
  }

  checkHit(proj) {
    const bob = this.getBobPosition();
    const dx = proj.x - bob.x;
    const dy = proj.y - bob.y;
    return Math.hypot(dx, dy) <= (this.radius + proj.radius);
  }

  onHit(proj, range) {
    const bob = this.getBobPosition();
    const distFromCenter = Math.hypot(proj.x - bob.x, proj.y - bob.y);
    const impulse = (proj.knockback || 1.0) * (proj.vx > 0 ? 1 : -1) * 3.5;
    this.thetaVel += impulse;

    if (window.audioEngine) {
      window.audioEngine.playSteelHit(1.2);
    }
    range.spawnSparks(proj.x, proj.y, -proj.vx * 0.2, 12);

    let multiplier = 1;
    let label = 'BULLSEYE HIT!';
    if (distFromCenter <= this.radius * 0.3) {
      multiplier = 3;
      label = '🎯 DEAD CENTER 10X BULLSEYE!';
    } else if (distFromCenter <= this.radius * 0.65) {
      multiplier = 2;
      label = 'INNER RING 9X!';
    }

    return {
      points: this.scoreValue * multiplier,
      label: label
    };
  }

  update(dt) {
    // Pendulum physics: theta'' = - (g/L) * sin(theta)
    const accel = -(this.gravity / this.length) * Math.sin(this.theta);
    this.thetaVel += accel * dt;
    this.thetaVel *= Math.pow(this.damping, dt * 60);
    this.theta += this.thetaVel * dt;
  }

  draw(ctx) {
    const bob = this.getBobPosition();

    ctx.save();
    // Cable
    ctx.strokeStyle = '#90a4ae';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.pivotX, this.pivotY);
    ctx.lineTo(bob.x, bob.y);
    ctx.stroke();

    // Pivot mount
    ctx.fillStyle = '#455a64';
    ctx.beginPath();
    ctx.arc(this.pivotX, this.pivotY, 6, 0, Math.PI * 2);
    ctx.fill();

    // Concentric Target Rings
    // Ring 7 (White)
    ctx.beginPath();
    ctx.arc(bob.x, bob.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Ring 8 (Black)
    ctx.beginPath();
    ctx.arc(bob.x, bob.y, this.radius * 0.75, 0, Math.PI * 2);
    ctx.fillStyle = '#212121';
    ctx.fill();

    // Ring 9 (Blue)
    ctx.beginPath();
    ctx.arc(bob.x, bob.y, this.radius * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = '#1e88e5';
    ctx.fill();

    // Bullseye 10 (Red/Gold)
    ctx.beginPath();
    ctx.arc(bob.x, bob.y, this.radius * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd54f';
    ctx.fill();

    ctx.restore();
  }
}

class ExplosiveBarrelTarget {
  constructor(x, y) {
    this.type = 'explosive_barrel';
    this.x = x;
    this.y = y;
    this.width = 38;
    this.height = 54;
    this.health = 3; // 3 pistol shots or 1 heavy shot
    this.destroyed = false;
    this.scoreValue = 500;
    this.leakTimer = 0;
  }

  checkHit(proj) {
    if (this.destroyed) return false;
    return (
      proj.x >= this.x - this.width / 2 &&
      proj.x <= this.x + this.width / 2 &&
      proj.y >= this.y - this.height &&
      proj.y <= this.y
    );
  }

  onHit(proj, range) {
    if (this.destroyed) return null;
    const damage = proj.damage >= 100 ? 3 : 1;
    this.health -= damage;

    range.spawnSparks(proj.x, proj.y, -proj.vx * 0.2, 10);

    if (this.health <= 0) {
      return this.detonate(range);
    } else {
      if (window.audioEngine) window.audioEngine.playSteelHit(0.85);
      return {
        points: 50,
        label: 'BARREL DAMAGED!'
      };
    }
  }

  detonate(range) {
    if (this.destroyed) return null;
    this.destroyed = true;

    if (window.audioEngine) {
      window.audioEngine.playExplosion();
    }

    // Screen Shake Trauma
    range.weaponManager.cameraShake.trauma = 1.0;

    // Spawn massive fiery explosion particles
    const blastCenter = { x: this.x, y: this.y - this.height / 2 };
    const blastRadius = 220;

    for (let i = 0; i < 45; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 320;
      const colors = ['#ff5722', '#ff9800', '#ffeb3b', '#e64a19', '#d84315'];
      range.particles.push(new Particle(
        blastCenter.x,
        blastCenter.y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 120,
        colors[Math.floor(Math.random() * colors.length)],
        4 + Math.random() * 8,
        0.8 + Math.random() * 0.7,
        250
      ));
    }

    // Blast shockwave affects nearby targets
    for (const target of range.targets) {
      if (target === this || target.destroyed) continue;
      const tPos = target.getBobPosition ? target.getBobPosition() : { x: target.x, y: target.y };
      const dist = Math.hypot(tPos.x - blastCenter.x, tPos.y - blastCenter.y);
      if (dist < blastRadius) {
        if (target.type === 'glass_bottle') {
          target.onHit({ vx: 500, vy: -200 }, range);
        } else if (target.type === 'steel_plate') {
          target.angleVel += 25 * (1 - dist / blastRadius);
        } else if (target.type === 'explosive_barrel') {
          setTimeout(() => target.detonate(range), 120);
        } else if (target.type === 'swinging_pendulum') {
          target.thetaVel += 15 * (1 - dist / blastRadius);
        }
      }
    }

    return {
      points: this.scoreValue,
      label: '💥 MASSIVE DETONATION!'
    };
  }

  update(dt, groundY, range) {
    if (this.destroyed) return;
    if (this.health < 3) {
      // Leaking sparks / flame
      this.leakTimer -= dt;
      if (this.leakTimer <= 0 && range && range.particles) {
        this.leakTimer = 0.08;
        range.particles.push(new Particle(
          this.x + (Math.random() * 20 - 10),
          this.y - this.height * 0.7,
          (Math.random() - 0.5) * 40,
          -60 - Math.random() * 60,
          '#ff9800',
          3,
          0.3,
          -50
        ));
      }
    }
  }

  draw(ctx) {
    if (this.destroyed) return;
    ctx.save();
    ctx.translate(this.x, this.y);

    // Barrel Drum Body (Red)
    ctx.fillStyle = '#d32f2f';
    ctx.fillRect(-this.width / 2, -this.height, this.width, this.height);

    // Barrel Ribs
    ctx.fillStyle = '#b71c1c';
    ctx.fillRect(-this.width / 2, -this.height * 0.75, this.width, 5);
    ctx.fillRect(-this.width / 2, -this.height * 0.35, this.width, 5);

    // Flammable / Hazard Sign
    ctx.fillStyle = '#ffeb3b';
    ctx.beginPath();
    ctx.moveTo(0, -this.height * 0.65);
    ctx.lineTo(8, -this.height * 0.45);
    ctx.lineTo(-8, -this.height * 0.45);
    ctx.closePath();
    ctx.fill();

    // Flame icon
    ctx.fillStyle = '#d32f2f';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FLAM', 0, -this.height * 0.15);

    // Highlights & Outline
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-this.width / 2, -this.height, this.width, this.height);

    ctx.restore();
  }
}

class ClayDiscTarget {
  constructor(x, y, vx, vy) {
    this.type = 'clay_disc';
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.radiusX = 18;
    this.radiusY = 8;
    this.destroyed = false;
    this.rot = 0;
    this.vRot = 12;
    this.scoreValue = 350;
    this.life = 6.0;
  }

  checkHit(proj) {
    if (this.destroyed) return false;
    const dx = (proj.x - this.x) / this.radiusX;
    const dy = (proj.y - this.y) / this.radiusY;
    return (dx * dx + dy * dy) <= 1.2;
  }

  onHit(proj, range) {
    if (this.destroyed) return null;
    this.destroyed = true;

    if (window.audioEngine) {
      window.audioEngine.playClayBreak();
    }

    // Orange clay ceramic fragments
    for (let i = 0; i < 14; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 180;
      range.particles.push(new Particle(
        this.x,
        this.y,
        Math.cos(angle) * speed + proj.vx * 0.1,
        Math.sin(angle) * speed - 60,
        '#ff6d00',
        3 + Math.random() * 4,
        0.8 + Math.random() * 0.5,
        700
      ));
    }

    return {
      points: this.scoreValue,
      label: 'CLAY SHATTERED!'
    };
  }

  update(dt, groundY) {
    if (this.destroyed) return;
    this.life -= dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += 320 * dt; // aerodynamic glide gravity
    this.rot += this.vRot * dt;

    if (this.y >= groundY - this.radiusY || this.life <= 0) {
      this.destroyed = true;
    }
  }

  draw(ctx) {
    if (this.destroyed) return;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot * 0.1);

    // Clay saucer dome
    ctx.beginPath();
    ctx.ellipse(0, 0, this.radiusX, this.radiusY, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ff6d00'; // Fluorescent blaze orange
    ctx.fill();

    // Inner ridge
    ctx.beginPath();
    ctx.ellipse(0, 0, this.radiusX * 0.65, this.radiusY * 0.65, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#e65100';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }
}

class RicochetPlate {
  constructor(x1, y1, x2, y2) {
    this.x1 = x1;
    this.y1 = y1;
    this.x2 = x2;
    this.y2 = y2;

    // Normal vector
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    this.nx = -dy / len;
    this.ny = dx / len;
    this.length = len;
  }

  checkBulletIntersection(p1, p2) {
    // Ray-segment intersection
    const x1 = this.x1;
    const y1 = this.y1;
    const x2 = this.x2;
    const y2 = this.y2;
    const x3 = p1.x;
    const y3 = p1.y;
    const x4 = p2.x;
    const y4 = p2.y;

    const denom = (y4 - y3) * (x2 - x1) - (x4 - x3) * (y2 - y1);
    if (Math.abs(denom) < 0.0001) return null;

    const ua = ((x4 - x3) * (y1 - y3) - (y4 - y3) * (x1 - x3)) / denom;
    const ub = ((x2 - x1) * (y1 - y3) - (y2 - y1) * (x1 - x3)) / denom;

    if (ua >= 0 && ua <= 1 && ub >= 0 && ub <= 1) {
      return {
        x: x1 + ua * (x2 - x1),
        y: y1 + ua * (y2 - y1),
        t: ub
      };
    }
    return null;
  }

  draw(ctx) {
    ctx.save();
    // Heavy Armored Plate
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(this.x1, this.y1);
    ctx.lineTo(this.x2, this.y2);
    ctx.stroke();

    // Steel backing
    ctx.strokeStyle = '#37474f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.x1, this.y1);
    ctx.lineTo(this.x2, this.y2);
    ctx.stroke();

    // Rivet studs
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(this.x1, this.y1, 4, 0, Math.PI * 2);
    ctx.arc(this.x2, this.y2, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

class BallisticsRange {
  constructor(canvas, weaponManager) {
    this.canvas = canvas;
    this.weaponManager = weaponManager;
    this.mode = 'free_fire'; // 'free_fire', 'steel_challenge', 'clay_launcher', 'ricochet'

    this.targets = [];
    this.ricochetPlates = [];
    this.particles = [];
    this.glassShards = [];
    this.scorePopups = [];

    // Session Stats & Ranking
    this.score = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.bankShots = 0;
    this.timer = 0;
    this.isTimedCourseActive = false;
    this.courseDuration = 30.0;
    this.clayAutoTimer = 0;

    // Load High Scores from LocalStorage
    this.highScores = this.loadHighScores();

    this.groundY = 520;
    this.initLayout();
  }

  loadHighScores() {
    try {
      const data = localStorage.getItem('ballistics_lab_records');
      return data ? JSON.parse(data) : {
        steel_challenge: { score: 0, accuracy: 0, rank: 'C', maxCombo: 0 },
        clay_launcher: { score: 0, claysHit: 0 }
      };
    } catch (e) {
      return {
        steel_challenge: { score: 0, accuracy: 0, rank: 'C', maxCombo: 0 },
        clay_launcher: { score: 0, claysHit: 0 }
      };
    }
  }

  saveHighScores() {
    try {
      localStorage.setItem('ballistics_lab_records', JSON.stringify(this.highScores));
    } catch (e) {}
  }

  initLayout() {
    this.groundY = this.canvas.height - Math.min(100, this.canvas.height * 0.15);
    this.setMode(this.mode);
  }

  setMode(mode) {
    this.mode = mode;
    this.targets = [];
    this.ricochetPlates = [];
    this.bottleShelf = null;
    this.combo = 0;
    this.bankShots = 0;

    if (mode === 'free_fire') {
      this.setupFreeFireSandbox();
    } else if (mode === 'steel_challenge') {
      this.setupSteelChallenge();
    } else if (mode === 'clay_launcher') {
      this.setupClayLauncher();
    } else if (mode === 'ricochet') {
      this.setupRicochetRange();
    }
  }

  setupFreeFireSandbox() {
    const w = this.canvas.width;
    const gY = this.groundY;

    // 1. Steel Reactive Gongs & Poppers (staggered so they never blanket the
    //    firing line to the bottles and barrels behind them)
    this.targets.push(new SteelPlateTarget(w * 0.38, gY - 90, 26, false));
    this.targets.push(new SteelPlateTarget(w * 0.50, gY - 120, 20, false));
    this.targets.push(new SteelPlateTarget(w * 0.60, gY - 60, 28, true)); // Popper

    // 2. Elevated shelf of glass bottles (above the plate line so it stays
    //    reachable from the firing bench)
    this.bottleShelf = { x: w * 0.80, y: gY - 230, width: 128, height: 8 };
    for (let i = 0; i < 4; i++) {
      this.targets.push(new GlassBottleTarget(this.bottleShelf.x + i * 26, this.bottleShelf.y));
    }

    // 3. Swinging Pendulum Bullseye
    this.targets.push(new SwingingPendulumTarget(w * 0.5, 40, Math.min(180, gY * 0.4)));

    // 4. Explosive Red Barrels
    this.targets.push(new ExplosiveBarrelTarget(w * 0.68, gY));
    this.targets.push(new ExplosiveBarrelTarget(w * 0.90, gY));
  }

  setupSteelChallenge() {
    this.score = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.timer = this.courseDuration;
    this.isTimedCourseActive = true;
    this.spawnSteelChallengeWave();
  }

  spawnSteelChallengeWave() {
    this.targets = [];
    const w = this.canvas.width;
    const gY = this.groundY;

    // Randomize 5 steel plates across range depths
    const plateCount = 5;
    const step = (w * 0.65) / plateCount;
    for (let i = 0; i < plateCount; i++) {
      const x = w * 0.32 + i * step + (Math.random() * 40 - 20);
      const y = gY - (40 + Math.random() * 140);
      const radius = 18 + Math.random() * 12;
      const isPopper = Math.random() > 0.4;
      this.targets.push(new SteelPlateTarget(x, y, radius, isPopper));
    }
  }

  setupClayLauncher() {
    this.score = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.combo = 0;
    this.targets = [];
    this.clayAutoTimer = 1.0;
  }

  launchClay(doublePull = false) {
    const w = this.canvas.width;
    const gY = this.groundY;

    // Launch from left or right with varied trajectory
    const launchFromLeft = Math.random() > 0.3;
    const startX = launchFromLeft ? 40 : w - 40;
    const startY = gY - 40;

    const angle = launchFromLeft
      ? -(Math.PI * 0.28 + Math.random() * 0.18)
      : -(Math.PI * 0.72 + Math.random() * 0.18);
    const speed = 480 + Math.random() * 180;

    this.targets.push(new ClayDiscTarget(
      startX,
      startY,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed
    ));

    if (doublePull) {
      setTimeout(() => {
        const angle2 = angle + (Math.random() * 0.15 - 0.07);
        this.targets.push(new ClayDiscTarget(
          startX,
          startY,
          Math.cos(angle2) * speed * 0.95,
          Math.sin(angle2) * speed * 0.95
        ));
      }, 250);
    }

    if (window.audioEngine) {
      window.audioEngine.playMechanicalClick(0.6, 900);
    }
  }

  setupRicochetRange() {
    this.targets = [];
    this.ricochetPlates = [];
    const w = this.canvas.width;
    const gY = this.groundY;

    // Armor steel ricochet deflector plates
    // Plate 1: Angled plate in mid-air (reflects shot downward or upward)
    this.ricochetPlates.push(new RicochetPlate(w * 0.45, gY - 240, w * 0.55, gY - 140));

    // Plate 2: Upper ceiling reflector
    this.ricochetPlates.push(new RicochetPlate(w * 0.65, 80, w * 0.78, 140));

    // Cover Wall / Ballistic Bunker Shield blocking direct sight
    this.coverWall = {
      x: w * 0.68,
      y: gY - 180,
      width: 22,
      height: 180
    };

    // Hidden Target BEHIND the cover wall! (Only reachable via bank shot)
    this.targets.push(new SteelPlateTarget(w * 0.85, gY - 60, 24, false));
    this.targets.push(new GlassBottleTarget(w * 0.88, gY - 120));
    this.targets.push(new ExplosiveBarrelTarget(w * 0.92, gY));
  }

  spawnSparks(x, y, baseVx, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.random() - 0.5) * Math.PI;
      const speed = 120 + Math.random() * 260;
      this.particles.push(new Particle(
        x,
        y,
        baseVx + Math.cos(angle) * speed,
        Math.sin(angle) * speed - 60,
        Math.random() > 0.3 ? '#ffe082' : '#ffffff',
        1.5 + Math.random() * 1.5,
        0.25 + Math.random() * 0.35,
        800
      ));
    }
  }

  addScorePopup(text, x, y, color = '#ffd54f') {
    this.scorePopups.push({
      text: text,
      x: x,
      y: y,
      color: color,
      life: 1.2,
      maxLife: 1.2
    });
  }

  update(rawDt) {
    const dt = rawDt * this.weaponManager.timeScale;
    this.groundY = this.canvas.height - Math.min(100, this.canvas.height * 0.15);

    // Update targets
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      t.update(dt, this.groundY, this);
      if (t.destroyed && t.type === 'clay_disc') {
        this.targets.splice(i, 1);
      }
    }

    // Steel Challenge Wave Progression
    if (this.mode === 'steel_challenge' && this.isTimedCourseActive) {
      this.timer -= rawDt;
      // If all targets cleared in wave, spawn next wave with bonus!
      const activeTargets = this.targets.filter(t => !t.isDown);
      if (activeTargets.length === 0) {
        this.score += 500;
        this.addScorePopup('STAGE CLEARED +500', this.canvas.width / 2, 120, '#00e676');
        this.spawnSteelChallengeWave();
      }

      if (this.timer <= 0) {
        this.timer = 0;
        this.endSteelChallenge();
      }
    }

    // Clay Launcher Auto-Launch
    if (this.mode === 'clay_launcher') {
      this.clayAutoTimer -= dt;
      if (this.clayAutoTimer <= 0) {
        const double = Math.random() > 0.7;
        this.launchClay(double);
        this.clayAutoTimer = 2.8 + Math.random() * 1.5;
      }
    }

    // Handle Projectile Physics & Collisions
    this.handleCollisions();

    // Update Glass Shards
    for (let i = this.glassShards.length - 1; i >= 0; i--) {
      const s = this.glassShards[i];
      s.update(dt, this.groundY);
      if (s.life <= 0) {
        this.glassShards.splice(i, 1);
      }
    }

    // Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.update(dt, this.groundY);
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    // Update Score Popups
    for (let i = this.scorePopups.length - 1; i >= 0; i--) {
      const pop = this.scorePopups[i];
      pop.life -= rawDt;
      pop.y -= rawDt * 30;
      if (pop.life <= 0) {
        this.scorePopups.splice(i, 1);
      }
    }
  }

  handleCollisions() {
    const projectiles = this.weaponManager.projectiles;

    for (let pIdx = projectiles.length - 1; pIdx >= 0; pIdx--) {
      const proj = projectiles[pIdx];
      const prevPos = proj.trail[0] || {
        x: proj.x - proj.vx * 0.016,
        y: proj.y - proj.vy * 0.016
      };

      let segStart = prevPos;
      let consumed = false;

      // Resolve every hit along the segment travelled this frame, nearest first,
      // so a piercing round can chain through several aligned targets.
      for (let pass = 0; pass < 6 && !consumed; pass++) {
        const hit = this.findNearestHit(segStart, proj, proj);
        if (!hit) break;

        const impact = pointOnSegment(segStart, proj, hit.t);
        proj.x = impact.x;
        proj.y = impact.y;

        // --- Ballistic cover wall stops the round ---
        if (hit.kind === 'wall') {
          this.spawnSparks(proj.x, proj.y, -proj.vx * 0.2, 8);
          if (window.audioEngine) window.audioEngine.playMechanicalClick(0.5, 400);
          consumed = true;
          break;
        }

        // --- Angled armor plate deflects the round (bank shot) ---
        if (hit.kind === 'plate') {
          const plate = hit.ref;
          proj.ricochetCount++;
          this.bankShots++;
          const dot = proj.vx * plate.nx + proj.vy * plate.ny;
          proj.vx = (proj.vx - 2 * dot * plate.nx) * 0.92;
          proj.vy = (proj.vy - 2 * dot * plate.ny) * 0.92;

          if (window.audioEngine) window.audioEngine.playRicochet();
          this.spawnSparks(impact.x, impact.y, proj.vx * 0.1, 16);
          this.addScorePopup(`BANK SHOT x${proj.ricochetCount}`, impact.x, impact.y - 20, '#00e5ff');
          // The deflected round leaves along the reflected vector from the next frame.
          break;
        }

        // --- Destructible target hit ---
        const target = hit.ref;
        proj.piercedTargets.add(target);
        this.shotsHit++;
        this.combo++;
        if (this.combo > this.maxCombo) {
          this.maxCombo = this.combo;
        }

        // Combo Multiplier: 1x, 2x, 3x, 5x
        let comboMult = 1.0;
        if (this.combo >= 15) comboMult = 5.0;
        else if (this.combo >= 10) comboMult = 3.0;
        else if (this.combo >= 5) comboMult = 2.0;

        // Bank Shot Multiplier
        const bankMult = proj.ricochetCount > 0 ? (proj.ricochetCount + 1) : 1;

        const hitResult = target.onHit(proj, this);
        if (hitResult) {
          const finalPoints = Math.round(hitResult.points * comboMult * bankMult);
          this.score += finalPoints;

          let labelText = `${hitResult.label} +${finalPoints}`;
          if (comboMult > 1) labelText += ` (${comboMult}x COMBO)`;
          this.addScorePopup(labelText, proj.x, proj.y - 25, comboMult > 1 ? '#00e676' : '#ffd54f');
        }

        // Penetration physics check
        proj.penetration--;
        if (proj.penetration <= 0) {
          consumed = true;
          break;
        }
        segStart = impact;
      }

      if (consumed) {
        projectiles.splice(pIdx, 1);
      }
    }
  }

  /**
   * Find the closest collision along a projectile segment, considering the
   * ballistic cover wall, ricochet plates and every destructible target.
   * Returns { t, kind, ref } or null.
   */
  findNearestHit(p1, p2, proj) {
    let best = null;

    // Ballistic cover wall (Steel Ricochet Range)
    if (this.mode === 'ricochet' && this.coverWall) {
      const cw = this.coverWall;
      const t = sweptRectHit(p1, p2, cw.x, cw.y, cw.x + cw.width, cw.y + cw.height);
      if (t >= 0 && (!best || t < best.t)) {
        best = { t, kind: 'wall', ref: cw };
      }
    }

    // Angled armor plates
    for (const plate of this.ricochetPlates) {
      if (proj.ricochetCount >= proj.maxRicochets) break;
      const hit = plate.checkBulletIntersection(p1, p2);
      if (hit && (!best || hit.t < best.t)) {
        best = { t: hit.t, kind: 'plate', ref: plate };
      }
    }

    // Destructible targets
    for (const target of this.targets) {
      if (proj.piercedTargets.has(target)) continue;
      const t = this.sweptTargetHit(target, p1, p2, proj);
      if (t >= 0 && (!best || t < best.t)) {
        best = { t, kind: 'target', ref: target };
      }
    }

    return best;
  }

  /**
   * Continuous collision test of a projectile segment against one target.
   * Returns the parametric hit position (0..1) or -1 when there is no hit.
   */
  sweptTargetHit(target, p1, p2, proj) {
    const bulletR = proj && proj.radius ? proj.radius : 3;

    switch (target.type) {
      case 'steel_plate': {
        if (target.isDown) return -1;
        return sweptCircleHit(p1, p2, target.x, target.y, target.radius + bulletR);
      }
      case 'swinging_pendulum': {
        const bob = target.getBobPosition();
        return sweptCircleHit(p1, p2, bob.x, bob.y, target.radius + bulletR);
      }
      case 'glass_bottle': {
        if (target.destroyed) return -1;
        return sweptRectHit(p1, p2,
          target.x - target.width / 2, target.y - target.height,
          target.x + target.width / 2, target.y);
      }
      case 'explosive_barrel': {
        if (target.destroyed) return -1;
        return sweptRectHit(p1, p2,
          target.x - target.width / 2, target.y - target.height,
          target.x + target.width / 2, target.y);
      }
      case 'clay_disc': {
        if (target.destroyed) return -1;
        return sweptEllipseHit(p1, p2, target.x, target.y,
          target.radiusX, target.radiusY, bulletR);
      }
      default:
        return -1;
    }
  }

  recordShotFired() {
    this.shotsFired++;
  }

  get accuracy() {
    if (this.shotsFired === 0) return 0;
    return Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 1000) / 10);
  }

  getRank() {
    const acc = this.accuracy;
    const scr = this.score;
    if (scr >= 12000 && acc >= 90) return 'S';
    if (scr >= 8000 && acc >= 75) return 'A';
    if (scr >= 5000 && acc >= 60) return 'B';
    return 'C';
  }

  endSteelChallenge() {
    this.isTimedCourseActive = false;
    const rank = this.getRank();
    const prev = this.highScores.steel_challenge;

    if (this.score > prev.score) {
      this.highScores.steel_challenge = {
        score: this.score,
        accuracy: this.accuracy,
        rank: rank,
        maxCombo: this.maxCombo
      };
      this.saveHighScores();
    }

    if (window.audioEngine) {
      window.audioEngine.playActiveReload('sweet');
    }
  }

  generateScorecardText() {
    const weaponName = this.weaponManager.current.name;
    const rank = this.getRank();
    const acc = this.accuracy;
    return `🎯 BALLISTICS LAB - RANGE SCORECARD 🎯
══════════════════════════════════════
• Weapon: ${weaponName}
• Mode: ${this.mode.replace('_', ' ').toUpperCase()}
• Score: ${this.score.toLocaleString()} PTS
• Accuracy: ${acc}% (${this.shotsHit}/${this.shotsFired})
• Max Combo: ${this.maxCombo}x Streak
• Bank Shots: ${this.bankShots}
• Rating Rank: [${rank}]
══════════════════════════════════════
Play Ballistics Lab: https://hkumar10403.github.io/ballistics-lab-2d/`;
  }

  draw(ctx) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const gY = this.groundY;

    // 1. Tactical Shooting Range Background Environment
    this.drawRangeEnvironment(ctx, w, h, gY);

    // 2. Draw Ricochet Plates
    for (const plate of this.ricochetPlates) {
      plate.draw(ctx);
    }

    // 3. Draw Cover Wall in Ricochet Mode
    if (this.mode === 'ricochet' && this.coverWall) {
      const cw = this.coverWall;
      ctx.fillStyle = '#263238';
      ctx.fillRect(cw.x, cw.y, cw.width, cw.height);
      ctx.strokeStyle = '#ff9800';
      ctx.lineWidth = 2;
      ctx.strokeRect(cw.x, cw.y, cw.width, cw.height);
      // Hazard diagonal warning stripes
      ctx.save();
      ctx.beginPath();
      ctx.rect(cw.x, cw.y, cw.width, cw.height);
      ctx.clip();
      ctx.strokeStyle = '#ffa726';
      ctx.lineWidth = 4;
      for (let y = cw.y - 20; y < cw.y + cw.height + 40; y += 16) {
        ctx.beginPath();
        ctx.moveTo(cw.x - 5, y);
        ctx.lineTo(cw.x + cw.width + 5, y + 20);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Elevated bottle shelf (drawn under the bottles so they read as a set)
    if (this.bottleShelf) {
      const s = this.bottleShelf;
      ctx.save();
      ctx.fillStyle = '#3b4a52';
      ctx.fillRect(s.x - s.width / 2, s.y, s.width, s.height);
      ctx.fillStyle = '#263238';
      ctx.fillRect(s.x - s.width / 2, s.y + s.height, s.width, 6);
      // Bracket supports
      ctx.strokeStyle = '#455a64';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x - s.width / 2 + 10, s.y + s.height);
      ctx.lineTo(s.x - s.width / 2 + 10, gY);
      ctx.moveTo(s.x + s.width / 2 - 10, s.y + s.height);
      ctx.lineTo(s.x + s.width / 2 - 10, gY);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Draw Destructible Targets
    for (const t of this.targets) {
      t.draw(ctx, gY);
    }

    // 5. Draw Glass Shards
    for (const s of this.glassShards) {
      s.draw(ctx);
    }

    // 6. Draw Particles & Sparks
    for (const p of this.particles) {
      p.draw(ctx);
    }

    // 7. Draw Floating Score Popups
    for (const pop of this.scorePopups) {
      const alpha = Math.max(0, pop.life / pop.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 15px "Courier New", monospace';
      ctx.fillStyle = pop.color;
      ctx.shadowColor = pop.color;
      ctx.shadowBlur = 8;
      ctx.textAlign = 'center';
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }

  drawRangeEnvironment(ctx, w, h, gY) {
    // Range Back Wall (Industrial reinforced concrete & ballistic baffle panels)
    const wallGrd = ctx.createLinearGradient(0, 0, 0, gY);
    wallGrd.addColorStop(0, '#101418');
    wallGrd.addColorStop(0.7, '#161c22');
    wallGrd.addColorStop(1, '#1c242c');
    ctx.fillStyle = wallGrd;
    ctx.fillRect(0, 0, w, gY);

    // Ballistic distance lane markers & grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    for (let x = w * 0.25; x < w; x += 100) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, gY);
      ctx.stroke();

      // Distance tag
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.font = '10px monospace';
      ctx.fillText(`${Math.round((x / w) * 50)}M`, x + 5, 25);
    }

    // Ceiling baffle girders
    ctx.fillStyle = '#1e2830';
    ctx.fillRect(0, 0, w, 28);
    ctx.fillStyle = '#263440';
    for (let x = 60; x < w; x += 120) {
      ctx.fillRect(x, 0, 16, 32);
    }

    // Range Floor (Rubberized ballistic trap & concrete firing apron)
    const floorGrd = ctx.createLinearGradient(0, gY, 0, h);
    floorGrd.addColorStop(0, '#1a1f24');
    floorGrd.addColorStop(1, '#0e1215');
    ctx.fillStyle = floorGrd;
    ctx.fillRect(0, gY, w, h - gY);

    // Ground limit line
    ctx.strokeStyle = '#ff9800';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, gY);
    ctx.lineTo(w, gY);
    ctx.stroke();

    // Red safety line on apron
    ctx.strokeStyle = '#d32f2f';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(0, gY + 18);
    ctx.lineTo(w, gY + 18);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

window.BallisticsRange = BallisticsRange;
window.SteelPlateTarget = SteelPlateTarget;
window.GlassBottleTarget = GlassBottleTarget;
window.SwingingPendulumTarget = SwingingPendulumTarget;
window.ExplosiveBarrelTarget = ExplosiveBarrelTarget;
window.ClayDiscTarget = ClayDiscTarget;
window.RicochetPlate = RicochetPlate;
