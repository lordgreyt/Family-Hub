/**
 * Hochdetaillierte, illustrierte Fantasy-Schlachtfelder (Kingdom-Rush-Stil)
 * + Smooth-Curve Pfad-Sampler + taktische 12-Wellen-Kampagne & Endlos-Generator
 * für „Thron-Verteidiger Deluxe“.
 */

export type ThroneMapId = 'emerald' | 'volcano';
export type ThroneDifficultyId = 'normal' | 'hard' | 'nightmare';
export type CreepKind = 'goblin' | 'runner' | 'orc' | 'shaman' | 'dragon';

export interface Vec2 {
  x: number;
  y: number;
}

export interface BridgeSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
}

export interface ThroneMapConfig {
  id: ThroneMapId;
  name: string;
  subtitle: string;
  emoji: string;
  scoreMult: number;
  badgeColor: string;
  theme: 'emerald' | 'volcano';
  rawWaypoints: Vec2[];
  riverPoints: Vec2[];
  bridges: BridgeSpec[];
  buildSpots: Vec2[];
  spawnPos: Vec2;
  thronePos: Vec2;
  trees: Array<{ x: number; y: number; s: number; oak?: boolean }>;
  rocks: Array<{ x: number; y: number; r: number }>;
  torches: Vec2[];
}

export const MAP_W = 400;
export const MAP_H = 540;

export const DIFFICULTIES: Record<
  ThroneDifficultyId,
  {
    name: string;
    emoji: string;
    hpMult: number;
    speedMult: number;
    startGold: number;
    startHp: number;
    scoreMult: number;
    color: string;
    desc: string;
  }
> = {
  normal: {
    name: 'Taktik',
    emoji: '🛡️',
    hpMult: 1.0,
    speedMult: 1.0,
    startGold: 135,
    startHp: 10,
    scoreMult: 1.0,
    color: '#34D399',
    desc: 'Fordernd & fair · 10 👑',
  },
  hard: {
    name: 'Schwer',
    emoji: '⚔️',
    hpMult: 1.38,
    speedMult: 1.09,
    startGold: 125,
    startHp: 8,
    scoreMult: 1.35,
    color: '#F59E0B',
    desc: '+38% Gegner-HP · 1,35× Punkte',
  },
  nightmare: {
    name: 'Albtraum',
    emoji: '💀',
    hpMult: 1.78,
    speedMult: 1.17,
    startGold: 120,
    startHp: 6,
    scoreMult: 1.8,
    color: '#F43F5E',
    desc: 'Brutal schwer · 1,8× Punkte!',
  },
};

export const THRONE_MAPS: Record<ThroneMapId, ThroneMapConfig> = {
  emerald: {
    id: 'emerald',
    name: 'Smaragd-Tal',
    subtitle: 'Kristallfluss, 4 Holzbrücken & sonniger Märchenwald',
    emoji: '🌲',
    scoreMult: 1.0,
    badgeColor: '#34D399',
    theme: 'emerald',
    rawWaypoints: [
      { x: 22, y: 62 },
      { x: 318, y: 62 },
      { x: 334, y: 118 },
      { x: 316, y: 174 },
      { x: 84, y: 174 },
      { x: 66, y: 232 },
      { x: 84, y: 290 },
      { x: 316, y: 290 },
      { x: 334, y: 348 },
      { x: 316, y: 406 },
      { x: 196, y: 406 },
      { x: 196, y: 468 },
      { x: 112, y: 468 },
    ],
    riverPoints: [
      { x: 230, y: -12 },
      { x: 214, y: 85 },
      { x: 186, y: 186 },
      { x: 230, y: 295 },
      { x: 266, y: 410 },
      { x: 318, y: 552 },
    ],
    bridges: [
      { x: 217, y: 62, w: 46, h: 38, angle: 0 },
      { x: 188, y: 174, w: 46, h: 38, angle: 0 },
      { x: 228, y: 290, w: 46, h: 38, angle: 0 },
      { x: 264, y: 406, w: 46, h: 38, angle: 0 },
    ],
    buildSpots: [
      { x: 100, y: 118 },
      { x: 158, y: 118 },
      { x: 268, y: 118 },
      { x: 136, y: 232 },
      { x: 264, y: 232 },
      { x: 368, y: 232 },
      { x: 34, y: 348 },
      { x: 122, y: 348 },
      { x: 192, y: 348 },
      { x: 134, y: 408 },
      { x: 250, y: 470 },
    ],
    spawnPos: { x: 20, y: 62 },
    thronePos: { x: 74, y: 468 },
    trees: [
      { x: 128, y: 22, s: 0.95, oak: true },
      { x: 168, y: 20, s: 0.85 },
      { x: 288, y: 20, s: 1.0, oak: true },
      { x: 358, y: 24, s: 0.92 },
      { x: 378, y: 74, s: 0.9 },
      { x: 380, y: 148, s: 0.82, oak: true },
      { x: 28, y: 126, s: 0.95 },
      { x: 22, y: 184, s: 0.85, oak: true },
      { x: 24, y: 262, s: 0.9 },
      { x: 378, y: 316, s: 0.85 },
      { x: 376, y: 402, s: 0.95, oak: true },
      { x: 368, y: 472, s: 1.0 },
      { x: 344, y: 514, s: 0.9, oak: true },
      { x: 186, y: 518, s: 0.88 },
      { x: 26, y: 512, s: 0.95, oak: true },
      { x: 74, y: 404, s: 0.78 },
    ],
    rocks: [
      { x: 64, y: 22, r: 9 },
      { x: 254, y: 26, r: 8 },
      { x: 364, y: 186, r: 9 },
      { x: 46, y: 298, r: 8 },
      { x: 358, y: 438, r: 10 },
      { x: 152, y: 514, r: 8 },
    ],
    torches: [
      { x: 58, y: 36 },
      { x: 352, y: 58 },
      { x: 48, y: 174 },
      { x: 352, y: 290 },
      { x: 114, y: 436 },
      { x: 114, y: 500 },
    ],
  },
  volcano: {
    id: 'volcano',
    name: 'Drachen-Schlucht',
    subtitle: 'Glühender Lava-Fluss, kürzerer Pfad · +25% Punkte!',
    emoji: '🌋',
    scoreMult: 1.25,
    badgeColor: '#FB923C',
    theme: 'volcano',
    rawWaypoints: [
      { x: 378, y: 66 },
      { x: 84, y: 66 },
      { x: 66, y: 136 },
      { x: 84, y: 206 },
      { x: 318, y: 206 },
      { x: 334, y: 276 },
      { x: 318, y: 346 },
      { x: 126, y: 346 },
      { x: 108, y: 408 },
      { x: 126, y: 468 },
      { x: 288, y: 468 },
    ],
    riverPoints: [
      { x: 350, y: -12 },
      { x: 295, y: 66 },
      { x: 248, y: 140 },
      { x: 238, y: 206 },
      { x: 212, y: 280 },
      { x: 194, y: 346 },
      { x: 222, y: 468 },
      { x: 240, y: 552 },
    ],
    bridges: [
      { x: 295, y: 66, w: 48, h: 38, angle: 0 },
      { x: 238, y: 206, w: 48, h: 38, angle: 0 },
      { x: 194, y: 346, w: 48, h: 38, angle: 0 },
      { x: 222, y: 468, w: 48, h: 38, angle: 0 },
    ],
    buildSpots: [
      { x: 128, y: 136 },
      { x: 188, y: 136 },
      { x: 312, y: 136 },
      { x: 136, y: 276 },
      { x: 278, y: 276 },
      { x: 372, y: 276 },
      { x: 46, y: 348 },
      { x: 158, y: 408 },
      { x: 272, y: 408 },
      { x: 368, y: 400 },
    ],
    spawnPos: { x: 378, y: 66 },
    thronePos: { x: 326, y: 468 },
    trees: [],
    rocks: [
      { x: 44, y: 26, r: 12 },
      { x: 164, y: 22, r: 10 },
      { x: 286, y: 24, r: 11 },
      { x: 26, y: 124, r: 10 },
      { x: 28, y: 218, r: 11 },
      { x: 374, y: 186, r: 10 },
      { x: 34, y: 438, r: 12 },
      { x: 74, y: 514, r: 10 },
      { x: 210, y: 516, r: 11 },
      { x: 372, y: 514, r: 12 },
    ],
    torches: [
      { x: 340, y: 36 },
      { x: 48, y: 66 },
      { x: 356, y: 206 },
      { x: 96, y: 346 },
      { x: 284, y: 436 },
      { x: 284, y: 500 },
    ],
  },
};

/**
 * Glättet eckige Waypoints mit quadratischen Eck-Rundungen in feine Wegpunkte,
 * sodass Straße und Gegner sanft um jede Kurve schwingen!
 */
export function buildSmoothPath(pts: Vec2[], cornerRadius = 26): Vec2[] {
  if (pts.length < 3) return pts.slice();
  const out: Vec2[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const d1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const d2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(cornerRadius, d1 * 0.42, d2 * 0.42);
    const pStart = {
      x: curr.x - ((curr.x - prev.x) / (d1 || 1)) * r,
      y: curr.y - ((curr.y - prev.y) / (d1 || 1)) * r,
    };
    const pEnd = {
      x: curr.x + ((next.x - curr.x) / (d2 || 1)) * r,
      y: curr.y + ((next.y - curr.y) / (d2 || 1)) * r,
    };
    const steps = 6;
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const it = 1 - t;
      out.push({
        x: it * it * pStart.x + 2 * it * t * curr.x + t * t * pEnd.x,
        y: it * it * pStart.y + 2 * it * t * curr.y + t * t * pEnd.y,
      });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Deterministic PRNG for consistent organic rocks, grass tufts & flowers. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function traceSmoothCurve(ctx: CanvasRenderingContext2D, pts: Vec2[]) {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
}

function traceRiverSpline(ctx: CanvasRenderingContext2D, pts: Vec2[]) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i += 1) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

/**
 * Rendert das komplette illustrierte Fantasy-Schlachtfeld einmalig in eine Hi-DPI Offscreen-Canvas
 * (200+ handgezeichnete Umwelt-Details bei konstant 60 FPS!).
 */
export function renderThroneMapOffscreen(
  map: ThroneMapConfig,
  smoothRoad: Vec2[],
  dpr: number
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = MAP_W * dpr;
  off.height = MAP_H * dpr;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  ctx.save();
  ctx.scale(dpr, dpr);
  const rand = mulberry32(map.theme === 'emerald' ? 4201 : 9917);
  const isLava = map.theme === 'volcano';

  // 1. Lush Base Terrain Gradient
  const base = ctx.createLinearGradient(0, 0, MAP_W * 0.4, MAP_H);
  if (isLava) {
    base.addColorStop(0, '#271928');
    base.addColorStop(0.5, '#1F1426');
    base.addColorStop(1, '#150E1E');
  } else {
    base.addColorStop(0, '#2B6E41');
    base.addColorStop(0.45, '#22593B');
    base.addColorStop(1, '#1A4333');
  }
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, MAP_W, MAP_H);

  // 2. Organic Sunlit Highland / Ash Plateaus (creates rich Kingdom-Rush elevation feel!)
  for (let i = 0; i < 18; i += 1) {
    const cx = rand() * MAP_W;
    const cy = rand() * MAP_H;
    const rx = 36 + rand() * 72;
    const ry = 22 + rand() * 44;
    const rot = (rand() - 0.5) * 0.6;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = isLava
      ? i % 2 === 0
        ? 'rgba(58, 36, 54, 0.42)'
        : 'rgba(18, 10, 26, 0.35)'
      : i % 2 === 0
        ? 'rgba(74, 178, 96, 0.24)'
        : 'rgba(17, 52, 37, 0.26)';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3. Subtle Grass Tufts & Wildflowers OR Glowing Magma Floor Cracks
  if (!isLava) {
    for (let i = 0; i < 140; i += 1) {
      const gx = rand() * MAP_W;
      const gy = rand() * MAP_H;
      ctx.strokeStyle = rand() < 0.5 ? 'rgba(110, 231, 130, 0.34)' : 'rgba(20, 74, 46, 0.45)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 2.5, gy - 5);
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + 2.5, gy - 4.5);
      ctx.stroke();
    }
    const flowerColors = ['#FEF08A', '#F9A8D4', '#FFFFFF', '#93C5FD'];
    for (let i = 0; i < 48; i += 1) {
      const fx = 10 + rand() * (MAP_W - 20);
      const fy = 10 + rand() * (MAP_H - 20);
      ctx.fillStyle = flowerColors[Math.floor(rand() * flowerColors.length)];
      ctx.beginPath();
      ctx.arc(fx, fy, 1.8 + rand() * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Glowing volcanic basalt fissures
    for (let i = 0; i < 24; i += 1) {
      let cx = rand() * MAP_W;
      let cy = rand() * MAP_H;
      ctx.strokeStyle = rand() < 0.55 ? 'rgba(249, 115, 22, 0.26)' : 'rgba(15, 10, 22, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 3; s += 1) {
        cx += (rand() - 0.5) * 26;
        cy += (rand() - 0.5) * 26;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }

  // 4. Sparkling Enchanted River OR Molten Lava River!
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (isLava) {
    // Scorched obsidian bank
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#0F0A14';
    ctx.lineWidth = 42;
    ctx.stroke();

    // Glowing magma rim
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = 31;
    ctx.stroke();

    // Molten orange core
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 20;
    ctx.stroke();

    // White-hot lava vein
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 7;
    ctx.stroke();
  } else {
    // Lush dark mossy river bank
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#153E2F';
    ctx.lineWidth = 44;
    ctx.stroke();

    // Warm sandy shore edge
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#A18A5E';
    ctx.lineWidth = 35;
    ctx.stroke();

    // Deep turquoise water
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 28;
    ctx.stroke();

    // Sparkling cyan shallow center stream
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 14;
    ctx.stroke();

    // Subtle white foam strokes along water
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.42)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 16]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // 5. Hand-Laid Curved Fantasy Cobblestone Road (layered depth!)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft outer earth shadow
  traceSmoothCurve(ctx, smoothRoad);
  ctx.strokeStyle = isLava ? 'rgba(9, 6, 15, 0.72)' : 'rgba(21, 56, 36, 0.65)';
  ctx.lineWidth = 46;
  ctx.stroke();

  // Warm sandy dirt / volcanic ash shoulders
  traceSmoothCurve(ctx, smoothRoad);
  ctx.strokeStyle = isLava ? '#443547' : '#A68859';
  ctx.lineWidth = 38;
  ctx.stroke();

  // Main cobblestone roadbed
  traceSmoothCurve(ctx, smoothRoad);
  ctx.strokeStyle = isLava ? '#574659' : '#C9B182';
  ctx.lineWidth = 31;
  ctx.stroke();

  // Inner sunlit worn path center
  traceSmoothCurve(ctx, smoothRoad);
  ctx.strokeStyle = isLava ? '#6A566B' : '#DEC79A';
  ctx.lineWidth = 17;
  ctx.stroke();
  ctx.restore();

  // Individual shaded flagstones along the curved road!
  for (let i = 0; i < smoothRoad.length - 1; i += 1) {
    const a = smoothRoad[i];
    const b = smoothRoad[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    const count = Math.max(1, Math.floor(segLen / 11));
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    for (let s = 0; s < count; s += 1) {
      const t = s / count;
      const off = (rand() - 0.5) * 19;
      const px = a.x + (b.x - a.x) * t + nx * off;
      const py = a.y + (b.y - a.y) * t + ny * off;
      const rw = 4.5 + rand() * 4;
      const rh = 3 + rand() * 2.5;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + (rand() - 0.5) * 0.4);
      ctx.fillStyle = isLava
        ? rand() < 0.5
          ? 'rgba(30, 20, 38, 0.35)'
          : 'rgba(180, 160, 190, 0.16)'
        : rand() < 0.5
          ? 'rgba(130, 102, 62, 0.32)'
          : 'rgba(255, 248, 225, 0.32)';
      ctx.beginPath();
      ctx.roundRect(-rw / 2, -rh / 2, rw, rh, 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 6. Arched Wooden / Basalt Bridges cleanly spanning the River Crossings!
  for (const br of map.bridges) {
    ctx.save();
    ctx.translate(br.x, br.y);
    ctx.rotate(br.angle);

    // Bridge shadow on water
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.roundRect(-br.w / 2 + 2, -br.h / 2 + 5, br.w, br.h, 4);
    ctx.fill();

    // Planks / basalt deck
    ctx.fillStyle = isLava ? '#3F3647' : '#854D0E';
    ctx.strokeStyle = isLava ? '#1E1624' : '#451A03';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-br.w / 2, -br.h / 2, br.w, br.h, 4);
    ctx.fill();
    ctx.stroke();

    // Individual horizontal timber planks / stone slabs
    const planks = 6;
    const pw = br.w / planks;
    for (let k = 0; k < planks; k += 1) {
      const px = -br.w / 2 + k * pw;
      ctx.fillStyle = isLava
        ? k % 2 === 0 ? '#574C61' : '#473D50'
        : k % 2 === 0 ? '#A16207' : '#92400E';
      ctx.fillRect(px + 1, -br.h / 2 + 4, pw - 2, br.h - 8);
    }

    // Raised wooden guardrails & corner posts
    ctx.fillStyle = isLava ? '#78716C' : '#B45309';
    ctx.fillRect(-br.w / 2 - 2, -br.h / 2 - 2, br.w + 4, 5);
    ctx.fillRect(-br.w / 2 - 2, br.h / 2 - 3, br.w + 4, 5);
    ctx.fillStyle = isLava ? '#F59E0B' : '#FEF08A';
    for (const [px, py] of [
      [-br.w / 2, -br.h / 2],
      [br.w / 2, -br.h / 2],
      [-br.w / 2, br.h / 2],
      [br.w / 2, br.h / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(px, py, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 7. Royal Golden Citadel Courtyard around the Word Throne!
  ctx.save();
  ctx.translate(map.thronePos.x, map.thronePos.y);
  // Stone castle courtyard octagon
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.arc(2, 5, 39, 0, Math.PI * 2);
  ctx.fill();

  const daisGrad = ctx.createRadialGradient(-8, -8, 6, 0, 0, 38);
  daisGrad.addColorStop(0, '#FEF3C7');
  daisGrad.addColorStop(0.55, '#CBD5E1');
  daisGrad.addColorStop(1, '#64748B');
  ctx.fillStyle = daisGrad;
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 37, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner royal crimson carpet circle
  ctx.fillStyle = '#9F1239';
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 8. Ancient Obsidian Ruin Archway at Enemy Spawn
  ctx.save();
  ctx.translate(map.spawnPos.x, map.spawnPos.y);
  ctx.fillStyle = '#1E1B4B';
  ctx.strokeStyle = '#6D28D9';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-16, -28, 32, 12, 4);
  ctx.roundRect(-16, 16, 32, 12, 4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 9. Carved Stone Foundations for all Build Spots
  for (const sp of map.buildSpots) {
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(1, 5, 22, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    const pad = ctx.createRadialGradient(-4, -4, 3, 0, 0, 21);
    pad.addColorStop(0, isLava ? '#574B63' : '#94A3B8');
    pad.addColorStop(1, isLava ? '#2B2233' : '#475569');
    ctx.fillStyle = pad;
    ctx.strokeStyle = isLava ? '#78716C' : '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 2, 21, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 10. Shaded Mossy Boulders / Obsidian Spikes
  for (const rk of map.rocks) {
    ctx.save();
    ctx.translate(rk.x, rk.y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(2, rk.r * 0.45, rk.r * 1.1, rk.r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();

    const rg = ctx.createRadialGradient(-rk.r * 0.3, -rk.r * 0.35, 1, 0, 0, rk.r);
    if (isLava) {
      rg.addColorStop(0, '#6B5B7B');
      rg.addColorStop(0.7, '#2E2338');
      rg.addColorStop(1, '#120C18');
    } else {
      rg.addColorStop(0, '#CBD5E1');
      rg.addColorStop(0.65, '#64748B');
      rg.addColorStop(1, '#334155');
    }
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, rk.r, 0, Math.PI * 2);
    ctx.fill();

    if (isLava) {
      // Glowing magma crystal vein on rock
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.moveTo(0, -rk.r * 0.9);
      ctx.lineTo(3, -1);
      ctx.lineTo(-3, -1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 11. Detailed Multi-Layered Oak & Pine Fantasy Trees (with sunlit crowns & shadows!)
  for (const tr of map.trees) {
    ctx.save();
    ctx.translate(tr.x, tr.y);
    ctx.scale(tr.s, tr.s);
    // Cast shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(4, 11, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-3.5, 1, 7, 10);

    if (tr.oak) {
      // Fluffy multi-puff sunlit oak canopy
      ctx.fillStyle = '#14532D';
      ctx.beginPath();
      ctx.arc(-7, -2, 10, 0, Math.PI * 2);
      ctx.arc(7, -2, 10, 0, Math.PI * 2);
      ctx.arc(0, -9, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#16A34A';
      ctx.beginPath();
      ctx.arc(-5, -5, 8.5, 0, Math.PI * 2);
      ctx.arc(6, -4, 8, 0, Math.PI * 2);
      ctx.arc(0, -11, 9.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.arc(-3, -11, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Layered Alpine Pine Tree
      ctx.fillStyle = '#064E3B';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(15, 6);
      ctx.lineTo(-15, 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(12, -3);
      ctx.lineTo(-12, -3);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.moveTo(0, -27);
      ctx.lineTo(7, -11);
      ctx.lineTo(-7, -11);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
  return off;
}

/**
 * Taktisch anspruchsvolle 12-Wellen-Kampagne + Endlos-Skalierung ab Welle 13!
 * Jede Welle hat echte Gegner-Synergien (Panzer-Orks, Heiler-Schamanen, schnelle Sprinter, Boss-Drachen).
 */
export interface WaveSpec {
  wave: number;
  title: string;
  hint: string;
  queue: CreepKind[];
  spawnInterval: number;
  isBossWave: boolean;
}

export function getWaveSpec(wave: number): WaveSpec {
  const push = (arr: CreepKind[], kind: CreepKind, n: number) => {
    for (let i = 0; i < n; i += 1) arr.push(kind);
  };

  if (wave === 1) {
    return {
      wave,
      title: 'Goblin-Spähtrupp',
      hint: '👺 Schnelle Goblins – starte mit Pfeil- oder Eis-Turm!',
      queue: ['goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin'],
      spawnInterval: 0.72,
      isBossWave: false,
    };
  }
  if (wave === 2) {
    const q: CreepKind[] = [];
    for (let i = 0; i < 4; i += 1) {
      push(q, 'goblin', 2);
      q.push('orc');
    }
    return {
      wave,
      title: 'Erste Panzer-Orks',
      hint: '👹 Orks haben Rüstung! Blitz & Mörser brechen sie!',
      queue: q,
      spawnInterval: 0.68,
      isBossWave: false,
    };
  }
  if (wave === 3) {
    const q: CreepKind[] = [];
    for (let i = 0; i < 5; i += 1) {
      q.push('runner');
      push(q, 'goblin', 2);
    }
    q.push('orc', 'orc');
    return {
      wave,
      title: 'Schatten-Sprinter!',
      hint: '🐺 Extrem schnell! Eis-Turm bremst sie aus!',
      queue: q,
      spawnInterval: 0.56,
      isBossWave: false,
    };
  }
  if (wave === 4) {
    const q: CreepKind[] = [];
    push(q, 'orc', 3);
    push(q, 'shaman', 2);
    q.push('dragon');
    push(q, 'goblin', 6);
    return {
      wave,
      title: '🐉 BOSS: Roter Drache!',
      hint: '🧙 Schamanen heilen! Nutze Meteor & Eis-Nova!',
      queue: q,
      spawnInterval: 0.62,
      isBossWave: true,
    };
  }
  if (wave === 5) {
    const q: CreepKind[] = [];
    for (let i = 0; i < 6; i += 1) {
      q.push('orc', 'shaman', 'runner');
    }
    return {
      wave,
      title: 'Heiler-Phalanx',
      hint: '👹 Panzer-Orks + 🧙 Heiler-Schamanen!',
      queue: q,
      spawnInterval: 0.54,
      isBossWave: false,
    };
  }
  if (wave === 6) {
    const q: CreepKind[] = [];
    push(q, 'runner', 14);
    push(q, 'orc', 5);
    push(q, 'shaman', 3);
    return {
      wave,
      title: 'Blitz-Sturmflut!',
      hint: '🐺 14 Schatten-Sprinter im Dauerlauf!',
      queue: q,
      spawnInterval: 0.42,
      isBossWave: false,
    };
  }
  if (wave === 7) {
    const q: CreepKind[] = [];
    for (let i = 0; i < 5; i += 1) {
      push(q, 'orc', 2);
      q.push('shaman');
      push(q, 'runner', 2);
    }
    return {
      wave,
      title: 'Eiserne Belagerung',
      hint: '👹 10 Panzer-Orks geschützt von Heilern!',
      queue: q,
      spawnInterval: 0.48,
      isBossWave: false,
    };
  }
  if (wave === 8) {
    const q: CreepKind[] = [];
    push(q, 'orc', 4);
    q.push('dragon');
    push(q, 'shaman', 3);
    push(q, 'runner', 8);
    q.push('dragon');
    return {
      wave,
      title: '🐉🐉 DOPPEL-DRACHEN!',
      hint: 'Zwei Boss-Drachen mit Heiler-Eskorte!',
      queue: q,
      spawnInterval: 0.52,
      isBossWave: true,
    };
  }
  if (wave === 9) {
    const q: CreepKind[] = [];
    for (let i = 0; i < 8; i += 1) {
      q.push('runner', 'orc', 'shaman');
    }
    return {
      wave,
      title: 'Schatten-Armee',
      hint: 'Upgrade deine Türme auf Stufe 3!',
      queue: q,
      spawnInterval: 0.42,
      isBossWave: false,
    };
  }
  if (wave === 10) {
    const q: CreepKind[] = [];
    push(q, 'orc', 12);
    push(q, 'shaman', 6);
    push(q, 'runner', 10);
    return {
      wave,
      title: 'Titanen-Marsch',
      hint: '🔥 Mörser + ⚡ Blitz-Obelisken gegen die Panzer-Wand!',
      queue: q,
      spawnInterval: 0.4,
      isBossWave: false,
    };
  }
  if (wave === 11) {
    const q: CreepKind[] = [];
    q.push('dragon');
    for (let i = 0; i < 7; i += 1) {
      q.push('runner', 'runner', 'orc', 'shaman');
    }
    return {
      wave,
      title: 'Vorhut des Königs',
      hint: '🐉 Drache voraus + massive Sprinter-Welle!',
      queue: q,
      spawnInterval: 0.38,
      isBossWave: true,
    };
  }
  if (wave === 12) {
    const q: CreepKind[] = [];
    push(q, 'orc', 5);
    push(q, 'shaman', 4);
    q.push('dragon');
    push(q, 'runner', 10);
    q.push('dragon');
    push(q, 'orc', 5);
    push(q, 'shaman', 3);
    q.push('dragon');
    return {
      wave,
      title: '👑 FINALE: DRACHEN-ARMEE!',
      hint: '3 Boss-Drachen + volle Eskorte — alles reinwerfen!',
      queue: q,
      spawnInterval: 0.42,
      isBossWave: true,
    };
  }

  // ENDLOS-MODUS (Welle 13+): Brutal eskalierend für Familien-Legenden!
  const extra = wave - 12;
  const q: CreepKind[] = [];
  const dragons = Math.min(6, 1 + Math.floor((extra + 1) / 2));
  const groups = 6 + Math.min(10, extra);
  for (let i = 0; i < groups; i += 1) {
    q.push('orc', 'shaman', 'runner', 'runner');
    if (i < dragons) q.push('dragon');
  }
  return {
    wave,
    title: `🔥 ENDLOS-WELLE ${wave}`,
    hint: `${dragons}× Boss-Drachen · +${Math.round((Math.pow(1.25, wave - 1) - 1) * 100)}% Macht!`,
    queue: q,
    spawnInterval: Math.max(0.26, 0.38 - extra * 0.015),
    isBossWave: true,
  };
}
