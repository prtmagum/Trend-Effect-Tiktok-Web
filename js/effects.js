/**
 * iPhone FaceTime Reactions-style real-time visual effects on HTML5 Canvas 2D.
 *
 * Effects:
 *   - 'rain'      : Volumetric storm cloud + 3-layer pouring rain + lightning + moody grade
 *   - 'love'      : Pre-rendered 3D glossy red hearts popping out from user's hands
 *   - 'laser'     : Darkened club mood + sweeping volumetric neon lasers BEHIND the person!
 *   - 'fireworks' : Bursting colorful glowing firework sparks (bonus)
 *   - 'confetti'  : 3D tumbling multi-colored confetti shower (bonus)
 */

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Generate a plump 3D glossy Apple-style heart sprite on an offscreen canvas.
 */
function create3DHeartSprite(size = 128, baseRgb = [242, 34, 38]) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // First pass: implicit heart field f(x,y) <= 0
  const inside = new Float32Array(size * size);
  const fVals = new Float32Array(size * size);

  for (let py = 0; py < size; py++) {
    const yyRaw = -1.35 + (2.7 * py) / (size - 1);
    const yy = -yyRaw + 0.08;
    for (let px = 0; px < size; px++) {
      const xx = -1.35 + (2.7 * px) / (size - 1);
      const t = xx * xx + yy * yy - 1.0;
      const f = t * t * t - xx * xx * yy * yy * yy;
      const idx = py * size + px;
      fVals[idx] = f;
      inside[idx] = clamp(0.5 - f * 7.5, 0, 1);
    }
  }

  // Smooth approximate height dome from -f (normalized softly)
  const zMap = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    if (inside[i] > 0.001) {
      const depth = clamp(-fVals[i] * 2.1, 0, 1);
      zMap[i] = Math.sqrt(clamp(1.0 - (1.0 - Math.pow(depth, 0.45)) ** 2, 0, 1));
    }
  }

  const lx = -0.42;
  const ly = -0.52;
  const lz = 0.74;
  const hLen = Math.hypot(lx, ly, lz + 1.0);
  const hx = lx / hLen;
  const hy = ly / hLen;
  const hz = (lz + 1.0) / hLen;

  const [r0, g0, b0] = baseRgb.map((v) => v / 255);

  for (let py = 0; py < size; py++) {
    const yyRaw = -1.35 + (2.7 * py) / (size - 1);
    const yy = -yyRaw + 0.08;
    for (let px = 0; px < size; px++) {
      const idx = py * size + px;
      const alpha = inside[idx];
      if (alpha <= 0.002) continue;

      const xx = -1.35 + (2.7 * px) / (size - 1);
      const xm = Math.max(0, px - 1);
      const xp = Math.min(size - 1, px + 1);
      const ym = Math.max(0, py - 1);
      const yp = Math.min(size - 1, py + 1);

      const gx = (zMap[py * size + xp] - zMap[py * size + xm]) * 0.5;
      const gy = (zMap[yp * size + px] - zMap[ym * size + px]) * 0.5;

      let nx = -gx * 15.0;
      let ny = -gy * 15.0;
      let nz = 1.0;
      const nLen = Math.hypot(nx, ny, nz) + 1e-6;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      const ndotl = clamp(nx * lx + ny * ly + nz * lz, 0, 1);
      const ndoth = clamp(nx * hx + ny * hy + nz * hz, 0, 1);
      const spec = Math.pow(ndoth, 24) * 0.46;
      const rim = Math.pow(clamp(1.0 - nz, 0, 1), 2.2) * 0.22;

      const hl = Math.exp(-(((xx + 0.44) / 0.20) ** 2 + ((yy - 0.48) / 0.14) ** 2)) * 0.25;
      const shade = 0.44 + 0.68 * ndotl;

      const outR = clamp(r0 * shade + spec * 0.92 + rim * 0.30 + hl, 0, 1);
      const outG = clamp(g0 * shade + spec * 0.80 + rim * 0.16 + hl, 0, 1);
      const outB = clamp(b0 * shade + spec * 0.80 + rim * 0.14 + hl, 0, 1);

      const p4 = idx * 4;
      data[p4] = Math.round(outR * 255);
      data[p4 + 1] = Math.round(outG * 255);
      data[p4 + 2] = Math.round(outB * 255);
      data[p4 + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Create a fluffy volumetric storm cloud offscreen sprite spanning the top.
 */
function createStormCloudSprite(width, height) {
  const cw = Math.round(width * 1.18);
  const ch = Math.max(Math.round(height * 0.28), 140);
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d');

  // Seeded deterministic puffs for consistent fluffy thundercloud shape
  const puffs = [
    [0.50, 0.28, 0.30, 0.34, 'rgba(175,180,190,0.85)', 'rgba(90,96,108,0.0)'],
    [0.26, 0.26, 0.24, 0.29, 'rgba(185,190,200,0.82)', 'rgba(95,102,115,0.0)'],
    [0.74, 0.26, 0.24, 0.29, 'rgba(185,190,200,0.82)', 'rgba(95,102,115,0.0)'],
    [0.12, 0.20, 0.18, 0.23, 'rgba(195,200,210,0.72)', 'rgba(110,115,128,0.0)'],
    [0.88, 0.20, 0.18, 0.23, 'rgba(195,200,210,0.72)', 'rgba(110,115,128,0.0)'],
    [0.39, 0.42, 0.22, 0.28, 'rgba(120,126,138,0.82)', 'rgba(70,76,88,0.0)'],
    [0.61, 0.42, 0.22, 0.28, 'rgba(120,126,138,0.82)', 'rgba(70,76,88,0.0)'],
    [0.50, 0.48, 0.20, 0.24, 'rgba(100,106,118,0.78)', 'rgba(60,65,75,0.0)'],
    [0.32, 0.36, 0.16, 0.20, 'rgba(210,214,222,0.58)', 'rgba(130,136,148,0.0)'],
    [0.68, 0.36, 0.16, 0.20, 'rgba(210,214,222,0.58)', 'rgba(130,136,148,0.0)'],
    [0.50, 0.20, 0.22, 0.24, 'rgba(220,224,232,0.68)', 'rgba(140,146,158,0.0)'],
  ];

  for (const [rx, ry, radX, radY, c0, c1] of puffs) {
    const px = rx * cw;
    const py = ry * ch;
    const r = Math.max(radX * cw, radY * ch);
    ctx.save();
    ctx.translate(px, py);
    ctx.scale((radX * cw) / r, (radY * ch) / r);
    const grad = ctx.createRadialGradient(0, -r * 0.15, r * 0.08, 0, 0, r);
    grad.addColorStop(0, c0);
    grad.addColorStop(0.62, c0.replace(/[\d.]+\)$/, '0.45)'));
    grad.addColorStop(1, c1);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return c;
}

class RainEffect {
  constructor() {
    this.intensity = 0;
    this._cloud = null;
    this._cloudDims = [0, 0];
    this._drops = [];
    this._time = 0;
    this._flash = 0;
    this._nextFlash = 1.6;
  }

  _ensureCloud(w, h) {
    if (this._cloudDims[0] !== w || this._cloudDims[1] !== h) {
      this._cloud = createStormCloudSprite(w, h);
      this._cloudDims = [w, h];
    }
  }

  _spawnDrop(w, h, randomY = false) {
    const r = Math.random();
    const layer = r < 0.40 ? 0 : r < 0.80 ? 1 : 2;
    const speed = [h * 1.15, h * 1.65, h * 2.25][layer] * rand(0.85, 1.18);
    const length = [h * 0.036, h * 0.062, h * 0.095][layer] * rand(0.85, 1.2);
    return {
      x: rand(w * 0.03, w * 0.97),
      y: randomY ? rand(h * 0.05, h * 0.95) : rand(h * 0.04, h * 0.16),
      speed,
      length,
      layer,
    };
  }

  render(ctx, w, h, active, dt) {
    this._time += dt;
    const target = active ? 1 : 0;
    const rate = active ? 2.6 : 1.5;
    this.intensity += (target - this.intensity) * Math.min(1, dt * rate);
    if (this.intensity < 0.01 && this._drops.length === 0) {
      this.intensity = 0;
      return;
    }

    this._ensureCloud(w, h);

    const desired = active ? Math.round(190 * this.intensity) : 0;
    while (this._drops.length < desired) {
      this._drops.push(this._spawnDrop(w, h, this._drops.length < 50 && this.intensity < 0.3));
    }

    const windX = -w * 0.06;
    const alive = [];
    for (const d of this._drops) {
      d.x += windX * dt;
      d.y += d.speed * dt;
      if (d.y - d.length < h) {
        alive.push(d);
      } else if (active && this.intensity > 0.15) {
        alive.push(this._spawnDrop(w, h, false));
      }
    }
    this._drops = alive;

    if (active && this.intensity > 0.65) {
      this._nextFlash -= dt;
      if (this._nextFlash <= 0) {
        this._flash = 0.42;
        this._nextFlash = rand(1.8, 3.8);
      }
    }
    this._flash = Math.max(0, this._flash - dt * 2.8);

    const k = this.intensity;

    // 1. Cool moody stormy atmosphere tint
    ctx.save();
    ctx.fillStyle = `rgba(18, 30, 48, ${(0.28 * k).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);

    if (this._flash > 0.04) {
      const lGrad = ctx.createRadialGradient(w * 0.5, h * 0.12, 10, w * 0.5, h * 0.12, w * 0.65);
      lGrad.addColorStop(0, `rgba(220, 238, 255, ${(this._flash * 0.65).toFixed(3)})`);
      lGrad.addColorStop(1, 'rgba(220, 238, 255, 0)');
      ctx.fillStyle = lGrad;
      ctx.fillRect(0, 0, w, h * 0.5);
    }

    // 2. Multi-layered misty rain streaks
    ctx.lineCap = 'round';
    const layerStyles = [
      { color: `rgba(185, 200, 220, ${(0.34 * k).toFixed(3)})`, width: 1.0 },
      { color: `rgba(215, 226, 240, ${(0.48 * k).toFixed(3)})`, width: 1.4 },
      { color: `rgba(242, 248, 255, ${(0.64 * k).toFixed(3)})`, width: 2.1 },
    ];
    for (let layer = 0; layer < 3; layer++) {
      ctx.strokeStyle = layerStyles[layer].color;
      ctx.lineWidth = layerStyles[layer].width;
      ctx.beginPath();
      for (const d of this._drops) {
        if (d.layer !== layer) continue;
        const x2 = d.x - windX * (d.length / Math.max(d.speed, 1));
        const y2 = d.y - d.length;
        ctx.moveTo(x2, y2);
        ctx.lineTo(d.x, d.y);
      }
      ctx.stroke();
    }

    // 3. Fluffy volumetric storm cloud drifting at top
    if (this._cloud && k > 0.01) {
      const driftX = Math.sin(this._time * 0.7) * (w * 0.025);
      const slideY = (1 - k) * (-this._cloud.height * 0.55);
      ctx.globalAlpha = Math.min(1, k * 1.12);
      ctx.drawImage(
        this._cloud,
        (w - this._cloud.width) * 0.5 + driftX,
        -this._cloud.height * 0.10 + slideY
      );
    }
    ctx.restore();
  }
}

class LoveEffect {
  constructor() {
    this.intensity = 0;
    this._sprites = [
      create3DHeartSprite(128, [242, 34, 38]),  // Apple red
      create3DHeartSprite(128, [252, 46, 62]),  // Vivid crimson
      create3DHeartSprite(128, [254, 62, 108]), // Warm rose-red
    ];
    this._particles = [];
    this._spawnAcc = 0;
  }

  _spawnHeart(origin, w, h) {
    const [ox, oy] = origin;
    const scaleBase = Math.min(w, h) / 600;
    return {
      x: ox + rand(-w * 0.06, w * 0.06),
      y: oy + rand(-h * 0.03, h * 0.03),
      vx: rand(-w * 0.22, w * 0.22),
      vy: -rand(h * 0.24, h * 0.42),
      targetScale: rand(0.42, 0.96) * Math.max(0.75, scaleBase),
      age: 0,
      maxAge: rand(2.0, 3.0),
      swayAmp: rand(22, 52),
      swayFreq: rand(1.8, 3.4),
      swayPhase: rand(0, Math.PI * 2),
      tiltAmp: rand(0.12, 0.30),
      variant: Math.floor(Math.random() * this._sprites.length),
    };
  }

  render(ctx, w, h, active, dt, origin = null) {
    const target = active ? 1 : 0;
    this.intensity += (target - this.intensity) * Math.min(1, dt * (active ? 3.2 : 2.0));
    const spawnPt = origin || [w * 0.5, h * 0.62];

    if (active) {
      if (this._particles.length === 0) {
        for (let i = 0; i < 4; i++) this._particles.push(this._spawnHeart(spawnPt, w, h));
      }
      this._spawnAcc += dt * 7.5;
      while (this._spawnAcc >= 1) {
        this._spawnAcc -= 1;
        if (this._particles.length < 40) {
          this._particles.push(this._spawnHeart(spawnPt, w, h));
        }
      }
    }

    if (this.intensity < 0.01 && this._particles.length === 0) {
      this.intensity = 0;
      return;
    }

    ctx.save();
    if (this.intensity > 0.01) {
      ctx.fillStyle = `rgba(255, 110, 165, ${(0.10 * this.intensity).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }

    const alive = [];
    for (const p of this._particles) {
      p.age += dt;
      if (p.age >= p.maxAge || p.y < -120) continue;
      p.vx *= Math.max(0, 1 - dt * 1.6);
      p.x += (p.vx + Math.cos(p.age * p.swayFreq + p.swayPhase) * p.swayAmp) * dt;
      p.y += p.vy * dt;
      alive.push(p);
    }
    this._particles = alive;

    const sorted = [...this._particles].sort((a, b) => a.targetScale - b.targetScale);
    for (const p of sorted) {
      const tLife = p.age / p.maxAge;
      const pop = Math.min(1, p.age / 0.24);
      const popEase = 1 - (1 - pop) ** 3;
      const scale = p.targetScale * (0.25 + 0.85 * popEase) * (1 + 0.15 * tLife);

      let alpha = 1;
      if (tLife > 0.72) alpha = Math.max(0, 1 - (tLife - 0.72) / 0.28);
      alpha *= Math.min(1, p.age / 0.12);

      const pxSize = Math.max(16, 128 * scale);
      const angle = Math.sin(p.age * p.swayFreq + p.swayPhase) * p.tiltAmp;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(angle);
      ctx.drawImage(this._sprites[p.variant], -pxSize * 0.5, -pxSize * 0.5, pxSize, pxSize);
      ctx.restore();
    }
    ctx.restore();
  }
}

class LaserEffect {
  static PALETTES = [
    [[255, 72, 32], [255, 170, 48]],   // Fiery red-orange (referensi 2)
    [[215, 255, 38], [110, 255, 42]],  // Electric yellow-lime (referensi 2)
    [[35, 220, 255], [190, 95, 255]],  // Cyber cyan-magenta
    [[255, 58, 240], [160, 50, 255]],  // Neon purple-pink
  ];

  constructor() {
    this.intensity = 0;
    this._time = 0;
    this._sparkles = [];

    // Reusable offscreen layers to avoid GC pressure at 60 FPS
    this._laserBuf = document.createElement('canvas');
    this._fgBuf = document.createElement('canvas');
  }

  _ensureSize(buf, w, h) {
    if (buf.width !== w || buf.height !== h) {
      buf.width = w;
      buf.height = h;
    }
  }

  /**
   * Render volumetric neon lasers. When personMaskCanvas is provided,
   * lasers sweep BEHIND the person with glowing neon rim-light around hair/shoulders!
   */
  render(ctx, sourceCanvas, w, h, active, dt, personMaskCanvas = null) {
    this._time += dt;
    const target = active ? 1 : 0;
    const rate = active ? 4.0 : 2.2;
    this.intensity += (target - this.intensity) * Math.min(1, dt * rate);
    if (this.intensity < 0.01) {
      this.intensity = 0;
      this._sparkles = [];
      return;
    }

    const k = this.intensity;

    // Cycle vivid neon palettes every ~1.15s
    const palPos = this._time / 1.15;
    const pIdx = Math.floor(palPos) % LaserEffect.PALETTES.length;
    const pNext = (pIdx + 1) % LaserEffect.PALETTES.length;
    const frac = palPos - Math.floor(palPos);
    const blend = Math.max(0, (frac - 0.78) / 0.22);

    const [c1a, c2a] = LaserEffect.PALETTES[pIdx];
    const [c1b, c2b] = LaserEffect.PALETTES[pNext];
    const col1 = [0, 1, 2].map((i) => Math.round(c1a[i] * (1 - blend) + c1b[i] * blend));
    const col2 = [0, 1, 2].map((i) => Math.round(c2a[i] * (1 - blend) + c2b[i] * blend));

    // 1. Darken the background room + subtle color wash
    ctx.save();
    const bgDark = personMaskCanvas ? 0.62 * k : 0.54 * k;
    ctx.fillStyle = `rgba(4, 6, 14, ${bgDark.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = `rgba(${col1[0]}, ${col1[1]}, ${col1[2]}, ${(0.11 * k).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // 2. Render volumetric laser beams + sparkles onto dedicated additive laser buffer
    this._ensureSize(this._laserBuf, w, h);
    const lctx = this._laserBuf.getContext('2d');
    lctx.clearRect(0, 0, w, h);
    lctx.save();
    lctx.globalCompositeOperation = 'lighter';

    const emitters = [
      [0.05 * w, -0.02 * h, 0.0, col1],
      [0.95 * w, -0.02 * h, Math.PI * 0.5, col2],
      [0.32 * w, -0.04 * h, 1.3, col1],
      [0.68 * w, -0.04 * h, 2.4, col2],
    ];

    const beamLen = Math.hypot(w, h) * 1.25;
    const pulse = 0.86 + 0.14 * Math.sin(this._time * 14.0);

    for (let idxE = 0; idxE < emitters.length; idxE++) {
      const [ex, ey, phase, col] = emitters[idxE];
      for (let b = 0; b < 2; b++) {
        let baseAngle = Math.PI * 0.5;
        if (idxE === 0) baseAngle = Math.PI * 0.30;
        else if (idxE === 1) baseAngle = Math.PI * 0.70;

        const sweep = Math.sin(this._time * (2.4 + 0.35 * idxE) + phase + b * 1.45) * 0.42;
        const ang = baseAngle + sweep + (b - 0.5) * 0.22;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const tx = ex + dx * beamLen;
        const ty = ey + dy * beamLen;

        // Volumetric soft fan cone
        const px = -dy;
        const py = dx;
        const spread = beamLen * 0.046;
        const coneGrad = lctx.createLinearGradient(ex, ey, tx, ty);
        coneGrad.addColorStop(0, `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${(0.42 * k * pulse).toFixed(3)})`);
        coneGrad.addColorStop(0.7, `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${(0.18 * k * pulse).toFixed(3)})`);
        coneGrad.addColorStop(1, `rgba(${col[0]}, ${col[1]}, ${col[2]}, 0)`);

        lctx.fillStyle = coneGrad;
        lctx.beginPath();
        lctx.moveTo(ex, ey);
        lctx.lineTo(tx + px * spread, ty + py * spread);
        lctx.lineTo(tx - px * spread, ty - py * spread);
        lctx.closePath();
        lctx.fill();

        // Outer neon glow beam
        lctx.strokeStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${(0.55 * k * pulse).toFixed(3)})`;
        lctx.lineWidth = Math.max(12, w * 0.022);
        lctx.lineCap = 'round';
        lctx.beginPath();
        lctx.moveTo(ex, ey);
        lctx.lineTo(tx, ty);
        lctx.stroke();

        // Saturated mid beam
        lctx.strokeStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${(0.85 * k * pulse).toFixed(3)})`;
        lctx.lineWidth = Math.max(5, w * 0.009);
        lctx.beginPath();
        lctx.moveTo(ex, ey);
        lctx.lineTo(tx, ty);
        lctx.stroke();

        // White-hot laser core
        const cr = Math.min(255, Math.round(215 + col[0] * 0.16));
        const cg = Math.min(255, Math.round(215 + col[1] * 0.16));
        const cb = Math.min(255, Math.round(215 + col[2] * 0.16));
        lctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${(0.95 * k * pulse).toFixed(3)})`;
        lctx.lineWidth = Math.max(2, w * 0.0035);
        lctx.beginPath();
        lctx.moveTo(ex, ey);
        lctx.lineTo(tx, ty);
        lctx.stroke();
      }
    }

    // Floating disco bokeh sparkles
    if (active && this._sparkles.length < 22 && Math.random() < dt * 16) {
      this._sparkles.push({
        x: rand(w * 0.08, w * 0.92),
        y: rand(h * 0.08, h * 0.85),
        age: 0,
        maxAge: rand(0.5, 1.1),
      });
    }
    const nextSp = [];
    for (const s of this._sparkles) {
      s.age += dt;
      if (s.age >= s.maxAge) continue;
      nextSp.push(s);
      const a = Math.sin((s.age / s.maxAge) * Math.PI) * k;
      const r = Math.max(2, 5 * a);
      const g = lctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 2.4);
      g.addColorStop(0, `rgba(255, 255, 255, ${a.toFixed(3)})`);
      g.addColorStop(0.5, `rgba(${col2[0]}, ${col2[1]}, ${col2[2]}, ${(a * 0.7).toFixed(3)})`);
      g.addColorStop(1, `rgba(${col2[0]}, ${col2[1]}, ${col2[2]}, 0)`);
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(s.x, s.y, r * 2.4, 0, Math.PI * 2);
      lctx.fill();
    }
    this._sparkles = nextSp;
    lctx.restore();

    // Add full lasers onto background
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(this._laserBuf, 0, 0);
    ctx.restore();

    // 3. If person mask is available, place the person IN FRONT of the lasers with neon rim glow!
    if (personMaskCanvas) {
      this._ensureSize(this._fgBuf, w, h);
      const fctx = this._fgBuf.getContext('2d');
      fctx.clearRect(0, 0, w, h);

      // Draw original person video into fgBuf
      fctx.globalCompositeOperation = 'source-over';
      fctx.drawImage(sourceCanvas, 0, 0, w, h);

      // Slightly dim person to match dark club atmosphere + subtle neon spill
      fctx.fillStyle = `rgba(4, 6, 14, ${(0.32 * k).toFixed(3)})`;
      fctx.fillRect(0, 0, w, h);
      fctx.fillStyle = `rgba(${col1[0]}, ${col1[1]}, ${col1[2]}, ${(0.07 * k).toFixed(3)})`;
      fctx.fillRect(0, 0, w, h);

      // Mask to person silhouette cleanly (softly feathered via mask canvas)
      fctx.globalCompositeOperation = 'destination-in';
      fctx.drawImage(personMaskCanvas, 0, 0, w, h);
      fctx.globalCompositeOperation = 'source-over';

      // Draw neon backlight rim halo right behind the person cutout, then the person on top!
      ctx.save();
      ctx.shadowColor = `rgba(${col1[0]}, ${col1[1]}, ${col1[2]}, ${(0.88 * k).toFixed(3)})`;
      ctx.shadowBlur = Math.max(14, w * 0.028);
      ctx.drawImage(this._fgBuf, 0, 0);
      ctx.shadowBlur = 0;
      ctx.drawImage(this._fgBuf, 0, 0);

      // Subtle 13% atmospheric club haze wrap in front of person
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.13 * k;
      ctx.drawImage(this._laserBuf, 0, 0);
      ctx.restore();
    }
  }
}

class FireworksEffect {
  static COLORS = [
    [255, 220, 60],
    [55, 195, 255],
    [255, 75, 205],
    [255, 120, 80],
    [130, 255, 95],
  ];

  constructor() {
    this.intensity = 0;
    this._sparks = [];
    this._timer = 0;
  }

  _spawnBurst(w, h) {
    const bx = rand(w * 0.18, w * 0.82);
    const by = rand(h * 0.14, h * 0.48);
    const color = FireworksEffect.COLORS[Math.floor(Math.random() * FireworksEffect.COLORS.length)];
    const count = 52;
    const minDim = Math.min(w, h);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + rand(-0.08, 0.08);
      const spd = rand(minDim * 0.18, minDim * 0.48);
      this._sparks.push({
        x: bx,
        y: by,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        age: 0,
        maxAge: rand(0.9, 1.5),
        size: rand(2.0, 4.2),
      });
    }
  }

  render(ctx, w, h, active, dt) {
    const target = active ? 1 : 0;
    this.intensity += (target - this.intensity) * Math.min(1, dt * 3.0);

    if (active) {
      this._timer -= dt;
      if (this._timer <= 0) {
        this._spawnBurst(w, h);
        this._timer = rand(0.42, 0.76);
      }
    }

    if (this.intensity < 0.01 && this._sparks.length === 0) {
      this.intensity = 0;
      return;
    }

    ctx.save();
    ctx.fillStyle = `rgba(6, 8, 18, ${(0.26 * this.intensity).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const gravity = h * 0.42;
    const alive = [];

    for (const s of this._sparks) {
      const prevX = s.x;
      const prevY = s.y;
      s.age += dt;
      if (s.age >= s.maxAge) continue;
      const drag = Math.max(0, 1 - dt * 1.4);
      s.vx *= drag;
      s.vy = s.vy * drag + gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      alive.push(s);

      const fade = Math.max(0, 1 - s.age / s.maxAge);
      const tw = 0.75 + 0.25 * Math.sin(s.age * 35);
      const [r, g, b] = s.color;
      const tailX = s.x - (s.x - prevX) * 3.5;
      const tailY = s.y - (s.y - prevY) * 3.5;

      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(fade * tw).toFixed(3)})`;
      ctx.lineWidth = s.size;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 255, 255, ${(fade * 0.9).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    this._sparks = alive;
    ctx.restore();
  }
}

class ConfettiEffect {
  static COLORS = [
    '#ff4b4b', '#ffd629', '#32c3ff', '#55e16e', '#ff55cd', '#8c6eff', '#ff9632',
  ];

  constructor() {
    this._pieces = [];
    this._spawnAcc = 0;
  }

  _spawn(w, h) {
    return {
      x: rand(w * 0.02, w * 0.98),
      y: rand(-h * 0.12, -10),
      vx: rand(-w * 0.08, w * 0.08),
      vy: rand(h * 0.22, h * 0.44),
      w: rand(9, 16),
      h: rand(5, 10),
      angle: rand(0, Math.PI * 2),
      spin: rand(-4.5, 4.5),
      tumble: rand(0, Math.PI * 2),
      tumbleSpeed: rand(5, 11),
      color: ConfettiEffect.COLORS[Math.floor(Math.random() * ConfettiEffect.COLORS.length)],
      age: 0,
      maxAge: rand(3.0, 4.5),
    };
  }

  render(ctx, w, h, active, dt) {
    if (active) {
      this._spawnAcc += dt * 45;
      while (this._spawnAcc >= 1) {
        this._spawnAcc -= 1;
        if (this._pieces.length < 150) this._pieces.push(this._spawn(w, h));
      }
    }

    if (this._pieces.length === 0) return;

    ctx.save();
    const alive = [];
    for (const p of this._pieces) {
      p.age += dt;
      if (p.age >= p.maxAge || p.y > h + 30) continue;
      p.angle += p.spin * dt;
      p.tumble += p.tumbleSpeed * dt;
      p.x += (p.vx + Math.sin(p.age * 3.5 + p.tumble) * 35) * dt;
      p.y += p.vy * dt;
      alive.push(p);

      const ch = Math.max(1.5, p.h * Math.abs(Math.cos(p.tumble)));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -ch * 0.5, p.w, ch);
      ctx.restore();
    }
    this._pieces = alive;
    ctx.restore();
  }
}

export class EffectsManager {
  static LABELS = {
    rain: { title: 'Hujan Badai', hint: '2 Jempol ke Bawah', emoji: '🌧️', accent: '#60a5fa' },
    love: { title: 'Love 3D', hint: 'Tangan Bentuk Love', emoji: '❤️', accent: '#fb7185' },
    laser: { title: 'Laser Disko', hint: '2 Tangan Rock', emoji: '🪩', accent: '#a3e635' },
    fireworks: { title: 'Kembang Api', hint: '2 Jempol ke Atas', emoji: '🎆', accent: '#fbbf24' },
    confetti: { title: 'Konfeti', hint: '2 Tangan Peace', emoji: '🎉', accent: '#c084fc' },
  };

  constructor() {
    this.rain = new RainEffect();
    this.love = new LoveEffect();
    this.laser = new LaserEffect();
    this.fireworks = new FireworksEffect();
    this.confetti = new ConfettiEffect();
  }

  needsPersonMask(activeGesture) {
    return activeGesture === 'laser' || this.laser.intensity > 0.01;
  }

  render(ctx, sourceCanvas, w, h, activeGesture, dt, origin = null, personMaskCanvas = null) {
    const safeDt = Math.min(Math.max(dt, 1e-4), 0.1);
    this.laser.render(ctx, sourceCanvas, w, h, activeGesture === 'laser', safeDt, personMaskCanvas);
    this.rain.render(ctx, w, h, activeGesture === 'rain', safeDt);
    this.fireworks.render(ctx, w, h, activeGesture === 'fireworks', safeDt);
    this.confetti.render(ctx, w, h, activeGesture === 'confetti', safeDt);
    this.love.render(ctx, w, h, activeGesture === 'love', safeDt, origin);
  }
}
