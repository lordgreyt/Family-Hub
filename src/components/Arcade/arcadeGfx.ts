/**
 * Shared AAA 2D/3D-Sprite Canvas Graphics & Visual-Juice Engine
 * for all 5 Family Hub Deluxe Arcade Mini-Games.
 *
 * Features:
 * - Cached transparent PNG sprite loader with safe fallback
 * - Hit-Stop micro-freeze frames for visceral Supercell/Nintendo impact feel
 * - Ground/arena decals (meteor scorch craters, frost patches)
 * - Rich particle pool (sparks, 4-point stars, shards, smoke, rings)
 * - Expanding neon shockwaves + swirling magic portal renderer
 * - Outlined elastic floating score/callout popups
 */

const spriteCache = new Map<string, HTMLImageElement>();

export function getArcadeSprite(src: string): HTMLImageElement {
  const existing = spriteCache.get(src);
  if (existing) return existing;
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  spriteCache.set(src, img);
  return img;
}

export function isSpriteReady(img: HTMLImageElement | null | undefined): img is HTMLImageElement {
  return Boolean(img && img.complete && img.naturalWidth > 0);
}

export function preloadArcadeSprites(paths: string[]): void {
  for (const p of paths) getArcadeSprite(p);
}

export type ParticleShape = 'dot' | 'star' | 'shard' | 'ring' | 'smoke';

export interface JuiceParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  shape: ParticleShape;
  rot: number;
  rotSpeed: number;
  gravity: number;
  glow: boolean;
}

export interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

export interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  stroke: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface ArenaDecal {
  x: number;
  y: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
}

export class JuiceSystem {
  particles: JuiceParticle[] = [];
  waves: Shockwave[] = [];
  popups: FloatingPopup[] = [];
  decals: ArenaDecal[] = [];
  shake = 0;
  flashAlpha = 0;
  flashColor = '#FFFFFF';
  hitStop = 0;

  addHitStop(seconds = 0.045) {
    this.hitStop = Math.max(this.hitStop, Math.min(0.11, seconds));
  }

  /** Consumes hit-stop timer; returns true if simulation should freeze this frame for punchy impact! */
  consumeHitStop(rawDt: number): boolean {
    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - rawDt);
      if (this.shake > 0) this.shake = Math.max(0, this.shake - rawDt * 18);
      return true;
    }
    return false;
  }

  addShake(amount: number) {
    this.shake = Math.min(22, Math.max(this.shake, amount));
  }

  addFlash(color = '#FFFFFF', alpha = 0.25) {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  addDecal(x: number, y: number, r: number, color = '#0F172A', duration = 4.5) {
    this.decals.push({ x, y, r, color, life: duration, maxLife: duration });
    if (this.decals.length > 16) this.decals.shift();
  }

  addWave(x: number, y: number, maxR: number, color: string, duration = 0.36, lineWidth = 4) {
    this.waves.push({ x, y, r: 4, maxR, life: duration, maxLife: duration, color, lineWidth });
  }

  addPopup(
    x: number,
    y: number,
    text: string,
    color = '#FEF08A',
    size = 14,
    duration = 0.95,
    stroke = '#090D24'
  ) {
    this.popups.push({
      x,
      y,
      vy: -48,
      text,
      color,
      stroke,
      size,
      life: duration,
      maxLife: duration,
    });
  }

  burst(
    x: number,
    y: number,
    color: string,
    opts?: {
      count?: number;
      speed?: number;
      size?: number;
      life?: number;
      shape?: ParticleShape;
      gravity?: number;
      glow?: boolean;
      secondaryColor?: string;
    }
  ) {
    const count = opts?.count ?? 14;
    const speed = opts?.speed ?? 160;
    const baseSize = opts?.size ?? 3.5;
    const baseLife = opts?.life ?? 0.5;
    const shape = opts?.shape ?? 'dot';
    const gravity = opts?.gravity ?? 0;
    const glow = opts?.glow ?? true;

    for (let i = 0; i < count; i += 1) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const sp = speed * (0.28 + Math.random() * 0.85);
      const maxLife = baseLife * (0.65 + Math.random() * 0.65);
      const chosenColor = opts?.secondaryColor && i % 2 === 1 ? opts.secondaryColor : color;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: maxLife,
        maxLife,
        color: chosenColor,
        size: baseSize * (0.65 + Math.random() * 0.8),
        shape,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 9,
        gravity,
        glow,
      });
    }
    if (this.particles.length > 380) {
      this.particles.splice(0, this.particles.length - 380);
    }
  }

  emitOne(p: Partial<JuiceParticle> & { x: number; y: number; color: string }) {
    const maxLife = p.maxLife ?? p.life ?? 0.4;
    this.particles.push({
      x: p.x,
      y: p.y,
      vx: p.vx ?? 0,
      vy: p.vy ?? 0,
      life: maxLife,
      maxLife,
      color: p.color,
      size: p.size ?? 3,
      shape: p.shape ?? 'dot',
      rot: p.rot ?? 0,
      rotSpeed: p.rotSpeed ?? 0,
      gravity: p.gravity ?? 0,
      glow: p.glow ?? true,
    });
    if (this.particles.length > 380) this.particles.shift();
  }

  update(dt: number) {
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 34);
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.45);

    for (let i = this.decals.length - 1; i >= 0; i -= 1) {
      this.decals[i].life -= dt;
      if (this.decals[i].life <= 0) this.decals.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.18, dt);
      p.rot += p.rotSpeed * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.waves.length - 1; i >= 0; i -= 1) {
      const w = this.waves[i];
      w.life -= dt;
      const t = 1 - Math.max(0, w.life / w.maxLife);
      w.r = 4 + (w.maxR - 4) * (1 - Math.pow(1 - t, 3));
      if (w.life <= 0) this.waves.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const pop = this.popups[i];
      pop.y += pop.vy * dt;
      pop.vy *= Math.pow(0.25, dt);
      pop.life -= dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  renderDecals(ctx: CanvasRenderingContext2D) {
    for (const d of this.decals) {
      const alpha = Math.min(1, d.life / Math.min(1.2, d.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha * 0.55;
      const g = ctx.createRadialGradient(d.x, d.y, 2, d.x, d.y, d.r);
      g.addColorStop(0, d.color);
      g.addColorStop(0.65, `${d.color}88`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderWorld(ctx: CanvasRenderingContext2D) {
    // 1. Shockwaves
    for (const w of this.waves) {
      const alpha = Math.max(0, w.life / w.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.92;
      ctx.strokeStyle = w.color;
      ctx.lineWidth = Math.max(1, w.lineWidth * alpha);
      ctx.shadowColor = w.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Particles
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.glow) {
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;

      if (p.shape === 'star') {
        const r = p.size * (0.5 + alpha * 0.7);
        ctx.beginPath();
        for (let s = 0; s < 4; s += 1) {
          const ang = (s * Math.PI) / 2;
          ctx.lineTo(Math.cos(ang) * r * 1.6, Math.sin(ang) * r * 1.6);
          ctx.lineTo(Math.cos(ang + Math.PI / 4) * r * 0.45, Math.sin(ang + Math.PI / 4) * r * 0.45);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'shard') {
        const r = p.size * (0.6 + alpha * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.35);
        ctx.lineTo(r * 0.78, 0);
        ctx.lineTo(0, r * 1.35);
        ctx.lineTo(-r * 0.78, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'smoke') {
        const r = p.size * (1.9 - alpha * 0.85);
        ctx.globalAlpha = alpha * 0.38;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const r = p.size * (0.4 + alpha * 0.7);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Outlined Elastic Popups
    for (const pop of this.popups) {
      const t = 1 - pop.life / pop.maxLife;
      const scale = t < 0.16 ? 0.5 + (t / 0.16) * 0.65 : t < 0.3 ? 1.15 - ((t - 0.16) / 0.14) * 0.15 : 1;
      const alpha = t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pop.x, pop.y);
      ctx.scale(scale, scale);
      ctx.font = `900 ${pop.size}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = pop.stroke;
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
  }

  renderScreenFlash(ctx: CanvasRenderingContext2D, w: number, h: number) {
    if (this.flashAlpha <= 0.005) return;
    ctx.save();
    ctx.globalAlpha = this.flashAlpha;
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

/** Draw a crisp 5-point glossy gold star at (0,0) with radius r. */
export function drawGlossyStar(ctx: CanvasRenderingContext2D, r: number, fill = '#FACC15', rim = '#FEF9C3') {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = rim;
  ctx.stroke();
}

/** Linearly interpolate between two #RRGGBB hex colors. */
export function lerpHexColor(a: string, b: string, t: number): string {
  const clamp = Math.max(0, Math.min(1, t));
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ra = (pa >> 16) & 255;
  const ga = (pa >> 8) & 255;
  const ba = pa & 255;
  const rb = (pb >> 16) & 255;
  const gb = (pb >> 8) & 255;
  const bb = pb & 255;
  const r = Math.round(ra + (rb - ra) * clamp);
  const g = Math.round(ga + (gb - ga) * clamp);
  const bl = Math.round(ba + (bb - ba) * clamp);
  return `rgb(${r},${g},${bl})`;
}

/** Draw a swirling magical vortex portal at (x, y). */
export function drawMagicPortal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  colorA: string,
  colorB: string,
  ts: number
) {
  ctx.save();
  ctx.translate(x, y);
  const pulse = 1 + Math.sin(ts / 190) * 0.08;
  ctx.scale(pulse, pulse);

  const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.55);
  aura.addColorStop(0, `${colorA}DD`);
  aura.addColorStop(0.55, `${colorB}88`);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(ts / 320);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.stroke();

  ctx.rotate(-ts / 180);
  ctx.strokeStyle = colorA;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.45, 0, Math.PI * 1.45);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Draw a glossy 3D glass power-up orb with specular sheen and aura. */
export function drawPowerOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  label: string,
  ts: number
) {
  const pulse = 1 + Math.sin(ts / 150) * 0.08;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);

  const aura = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.55);
  aura.addColorStop(0, `${color}88`);
  aura.addColorStop(1, `${color}00`);
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
  ctx.fill();

  const orb = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 1, 0, 0, r);
  orb.addColorStop(0, '#FFFFFF');
  orb.addColorStop(0.32, color);
  orb.addColorStop(1, '#0F172A');
  ctx.fillStyle = orb;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.28, -r * 0.36, r * 0.32, r * 0.16, -0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = `900 ${Math.round(r * 0.9)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 4;
  ctx.fillText(label, 0, 1);

  ctx.restore();
}
