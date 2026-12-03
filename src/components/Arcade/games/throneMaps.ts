/**
 * Hochdetaillierte, illustrierte Fantasy-Schlachtfelder (Kingdom-Rush-Stil)
 * + Smooth-Curve Pfad-Sampler + taktische 12-Wellen-Kampagne & Endlos-Generator
 * für „Thron-Verteidiger Deluxe“.
 */

export type ThroneMapId = 'emerald' | 'volcano' | 'frost';
export type CreepKind = 'goblin' | 'runner' | 'orc' | 'shaman' | 'dragon';
export type TowerType = 'arrow' | 'ice' | 'bolt' | 'mortar';
export type TargetPriority = 'first' | 'strongest' | 'healer' | 'fastest';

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

export interface MapPropSpec {
  kind: 'cottage' | 'windmill' | 'tent' | 'ruin' | 'obelisk' | 'crystal' | 'bones' | 'signpost';
  x: number;
  y: number;
  scale?: number;
}

export interface ThroneMapConfig {
  id: ThroneMapId;
  name: string;
  subtitle: string;
  emoji: string;
  scoreMult: number;
  badgeColor: string;
  theme: 'emerald' | 'volcano' | 'frost';
  rawWaypoints: Vec2[];
  riverPoints: Vec2[];
  bridges: BridgeSpec[];
  buildSpots: Vec2[];
  spawnPos: Vec2;
  thronePos: Vec2;
  trees: Array<{ x: number; y: number; s: number; oak?: boolean }>;
  rocks: Array<{ x: number; y: number; r: number }>;
  torches: Vec2[];
  props: MapPropSpec[];
}

export const MAP_W = 400;
export const MAP_H = 540;

/** Eine einzige, knackig-taktisch ausbalancierte Kampagne (kein Schwierigkeits-Regler). */
export const CAMPAIGN_CONFIG = {
  startGold: 140,
  startHp: 8,
  campaignWaves: 12,
  earlyCallGold: 12,
  earlyCallCdReduction: 4,
  meteorCooldown: 20,
  iceNovaCooldown: 24,
  knightCooldown: 18,
  sellRefundRatio: 0.7,
} as const;

export const TOWER_META: Record<
  TowerType,
  {
    name: string;
    imgSrc: string;
    cost: number;
    range: number;
    damage: number;
    rate: number;
    color: string;
    desc: string;
    counterTag: string;
  }
> = {
  arrow: {
    name: 'Pfeil',
    imgSrc: '/vocab-game/sprite-tower-arrow.png',
    cost: 60,
    range: 100,
    damage: 16,
    rate: 0.54,
    color: '#34D399',
    desc: '+35% vs Heiler · Lv3 Krit 2×',
    counterTag: 'vs 🧙',
  },
  ice: {
    name: 'Eis',
    imgSrc: '/vocab-game/sprite-tower-ice.png',
    cost: 75,
    range: 92,
    damage: 10,
    rate: 0.94,
    color: '#38BDF8',
    desc: 'Bremst Sprinter · Lv3 Frost',
    counterTag: 'vs 🐺',
  },
  mortar: {
    name: 'Mörser',
    imgSrc: '/vocab-game/sprite-tower-mortar.png',
    cost: 95,
    range: 112,
    damage: 32,
    rate: 1.88,
    color: '#FB923C',
    desc: 'Rüstungsbruch · Lv3 Lavafeld',
    counterTag: 'vs 👹',
  },
  bolt: {
    name: 'Blitz',
    imgSrc: '/vocab-game/arcade-tower.png',
    cost: 100,
    range: 98,
    damage: 23,
    rate: 0.98,
    color: '#FACC15',
    desc: 'Kettenblitz · ignoriert Panzer',
    counterTag: 'vs 👹',
  },
};

export function getTowerUpgradeCost(type: TowerType, currentLevel: number): number {
  const base = TOWER_META[type].cost;
  return Math.round(base * (currentLevel === 1 ? 1.05 : 1.6));
}

export function getTowerCombatStats(type: TowerType, level: number) {
  const meta = TOWER_META[type];
  const lvlIdx = Math.max(0, Math.min(2, level - 1));
  const dmgMult = lvlIdx === 0 ? 1 : lvlIdx === 1 ? 1.72 : 2.65;
  const rateMult = lvlIdx === 0 ? 1 : lvlIdx === 1 ? 0.87 : 0.75;
  return {
    range: meta.range + lvlIdx * 11,
    damage: Math.round(meta.damage * dmgMult),
    rate: meta.rate * rateMult,
    splashR: type === 'mortar' ? 54 + lvlIdx * 9 : type === 'ice' ? 46 + lvlIdx * 6 : 0,
    chains: type === 'bolt' ? 2 + lvlIdx : 1,
    slowFactor: type === 'ice' ? 0.48 + lvlIdx * 0.06 : 0,
    freezeSec: type === 'ice' && level >= 3 ? 0.8 : 0,
    critChance: type === 'arrow' && level >= 3 ? 0.28 : 0,
    napalmSec: type === 'mortar' && level >= 3 ? 3.5 : 0,
  };
}

export interface CreepStatSpec {
  hp: number;
  speed: number;
  armor: number; // physische Schadensreduktion (0..1)
  magicResist: number; // magische Schadensreduktion (0..1)
  mortarDodge: number; // Ausweichchance gegen ungebremste Mörser-Flächenbomben
  slowResist: number;
  reward: number;
  damage: number;
  r: number;
}

export function getCreepStats(kind: CreepKind, wave: number): CreepStatSpec {
  const waveScale = Math.pow(1.245, Math.max(0, wave - 1));
  const spdScale = 1 + Math.min(0.27, Math.max(0, wave - 1) * 0.018);

  if (kind === 'dragon') {
    const lateBossBoost = wave >= 8 ? 1.06 : 1;
    return {
      hp: Math.round(445 * waveScale * lateBossBoost),
      speed: 48 * spdScale,
      armor: 0.28,
      magicResist: 0.28,
      mortarDodge: 0,
      slowResist: 0.48,
      reward: 36,
      damage: 3,
      r: 23,
    };
  }
  if (kind === 'orc') {
    return {
      hp: Math.round(148 * waveScale),
      speed: 52 * spdScale,
      armor: 0.58,
      magicResist: 0,
      mortarDodge: 0,
      slowResist: 0.15,
      reward: 11,
      damage: 1,
      r: 16,
    };
  }
  if (kind === 'shaman') {
    return {
      hp: Math.round(106 * waveScale),
      speed: 62 * spdScale,
      armor: 0,
      magicResist: 0.56,
      mortarDodge: 0,
      slowResist: 0.1,
      reward: 12,
      damage: 1,
      r: 15,
    };
  }
  if (kind === 'runner') {
    return {
      hp: Math.round(52 * waveScale),
      speed: 116 * spdScale,
      armor: 0,
      magicResist: 0,
      mortarDodge: 0.42,
      slowResist: 0,
      reward: 7,
      damage: 1,
      r: 12,
    };
  }
  return {
    hp: Math.round(76 * waveScale),
    speed: 78 * spdScale,
    armor: 0,
    magicResist: 0,
    mortarDodge: 0,
    slowResist: 0,
    reward: 7,
    damage: 1,
    r: 13,
  };
}

export function getWaveClearBonus(wave: number): number {
  return 13 + wave * 3;
}

export function summarizeWaveQueue(queue: CreepKind[]): string {
  const counts: Record<CreepKind, number> = { goblin: 0, runner: 0, orc: 0, shaman: 0, dragon: 0 };
  for (const k of queue) counts[k] += 1;
  const parts: string[] = [];
  if (counts.dragon) parts.push(`${counts.dragon}×🐉`);
  if (counts.orc) parts.push(`${counts.orc}×👹🛡️`);
  if (counts.shaman) parts.push(`${counts.shaman}×🧙🔮`);
  if (counts.runner) parts.push(`${counts.runner}×🐺💨`);
  if (counts.goblin) parts.push(`${counts.goblin}×👺`);
  return parts.join(' · ');
}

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
    props: [
      { kind: 'cottage', x: 34, y: 218, scale: 0.95 },
      { kind: 'windmill', x: 356, y: 118, scale: 0.95 },
      { kind: 'tent', x: 256, y: 518, scale: 0.9 },
      { kind: 'signpost', x: 94, y: 40 },
      { kind: 'signpost', x: 288, y: 266 },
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
    props: [
      { kind: 'ruin', x: 110, y: 24, scale: 0.95 },
      { kind: 'bones', x: 52, y: 274, scale: 1.0 },
      { kind: 'obelisk', x: 374, y: 124, scale: 0.95 },
      { kind: 'obelisk', x: 64, y: 404, scale: 0.85 },
      { kind: 'ruin', x: 146, y: 516, scale: 0.9 },
    ],
  },
  frost: {
    id: 'frost',
    name: 'Frost-Zitadelle',
    subtitle: 'Ewiger Gletscher, Runen-Brücken & Eissturm · +35% Punkte!',
    emoji: '❄️',
    scoreMult: 1.35,
    badgeColor: '#38BDF8',
    theme: 'frost',
    rawWaypoints: [
      { x: 28, y: 68 },
      { x: 312, y: 68 },
      { x: 328, y: 136 },
      { x: 310, y: 204 },
      { x: 88, y: 204 },
      { x: 72, y: 272 },
      { x: 88, y: 340 },
      { x: 310, y: 340 },
      { x: 326, y: 404 },
      { x: 308, y: 468 },
      { x: 146, y: 468 },
    ],
    riverPoints: [
      { x: 182, y: -12 },
      { x: 196, y: 68 },
      { x: 218, y: 140 },
      { x: 206, y: 204 },
      { x: 176, y: 272 },
      { x: 194, y: 340 },
      { x: 234, y: 468 },
      { x: 262, y: 552 },
    ],
    bridges: [
      { x: 196, y: 68, w: 48, h: 38, angle: 0 },
      { x: 206, y: 204, w: 48, h: 38, angle: 0 },
      { x: 194, y: 340, w: 48, h: 38, angle: 0 },
      { x: 234, y: 468, w: 48, h: 38, angle: 0 },
    ],
    buildSpots: [
      { x: 120, y: 136 },
      { x: 266, y: 136 },
      { x: 122, y: 272 },
      { x: 248, y: 272 },
      { x: 368, y: 272 },
      { x: 34, y: 204 },
      { x: 136, y: 404 },
      { x: 270, y: 404 },
      { x: 46, y: 404 },
      { x: 178, y: 516 },
    ],
    spawnPos: { x: 26, y: 68 },
    thronePos: { x: 102, y: 468 },
    trees: [
      { x: 86, y: 22, s: 0.95 },
      { x: 134, y: 24, s: 0.84 },
      { x: 258, y: 22, s: 1.0 },
      { x: 346, y: 24, s: 0.92 },
      { x: 374, y: 92, s: 0.9 },
      { x: 374, y: 178, s: 0.88 },
      { x: 28, y: 136, s: 0.92 },
      { x: 28, y: 296, s: 0.92 },
      { x: 372, y: 356, s: 0.95 },
      { x: 368, y: 464, s: 1.0 },
      { x: 334, y: 514, s: 0.9 },
      { x: 30, y: 514, s: 0.94 },
    ],
    rocks: [
      { x: 52, y: 24, r: 10 },
      { x: 298, y: 28, r: 9 },
      { x: 372, y: 224, r: 9 },
      { x: 26, y: 356, r: 9 },
      { x: 364, y: 418, r: 10 },
      { x: 292, y: 518, r: 9 },
    ],
    torches: [
      { x: 64, y: 40 },
      { x: 348, y: 68 },
      { x: 56, y: 204 },
      { x: 348, y: 340 },
      { x: 140, y: 436 },
      { x: 140, y: 500 },
    ],
    props: [
      { kind: 'crystal', x: 56, y: 134, scale: 1.0 },
      { kind: 'obelisk', x: 312, y: 274, scale: 0.92 },
      { kind: 'crystal', x: 360, y: 134, scale: 0.9 },
      { kind: 'ruin', x: 294, y: 516, scale: 0.9 },
      { kind: 'crystal', x: 38, y: 468, scale: 0.95 },
    ],
  },
};

/** Findet den exakt nächstgelegenen Punkt auf jedem Straßen-Segment (für Ritter-Verstärkung per Tipp). */
export function findNearestRoadPoint(smoothRoad: Vec2[], x: number, y: number): { x: number; y: number; dist: number; wpIndex: number } {
  let bestX = smoothRoad[0]?.x ?? MAP_W / 2;
  let bestY = smoothRoad[0]?.y ?? MAP_H / 2;
  let bestDist = Infinity;
  let bestIdx = 0;

  for (let i = 0; i < smoothRoad.length - 1; i += 1) {
    const a = smoothRoad[i];
    const b = smoothRoad[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lenSq = abx * abx + aby * aby;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / lenSq)) : 0;
    const px = a.x + abx * t;
    const py = a.y + aby * t;
    const d = Math.hypot(px - x, py - y);
    if (d < bestDist) {
      bestDist = d;
      bestX = px;
      bestY = py;
      bestIdx = t >= 0.5 ? i + 1 : i;
    }
  }
  return { x: bestX, y: bestY, dist: bestDist, wpIndex: bestIdx };
}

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

function drawMapProp(ctx: CanvasRenderingContext2D, prop: MapPropSpec, theme: ThroneMapConfig['theme']) {
  const s = prop.scale ?? 1;
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(s, s);

  if (prop.kind === 'cottage') {
    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(2, 10, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Timber walls
    ctx.fillStyle = '#FEF3C7';
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-12, -4, 24, 15, 2);
    ctx.fill();
    ctx.stroke();
    // Warm lit cottage door & window
    ctx.fillStyle = '#92400E';
    ctx.fillRect(-3, 2, 6, 9);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(5, 1, 4, 4);
    ctx.fillRect(-9, 1, 4, 4);
    // Stone chimney
    ctx.fillStyle = '#64748B';
    ctx.fillRect(6, -15, 5, 9);
    // Pitched red-terracotta roof
    ctx.fillStyle = '#DC2626';
    ctx.strokeStyle = '#7F1D1D';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.lineTo(0, -16);
    ctx.lineTo(16, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(254, 202, 202, 0.32)';
    ctx.beginPath();
    ctx.moveTo(-12, -3);
    ctx.lineTo(0, -14);
    ctx.lineTo(2, -3);
    ctx.closePath();
    ctx.fill();
  } else if (prop.kind === 'windmill') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(2, 12, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Conical stone windmill body
    const wg = ctx.createLinearGradient(-10, 0, 10, 0);
    wg.addColorStop(0, '#E2E8F0');
    wg.addColorStop(1, '#64748B');
    ctx.fillStyle = wg;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-10, 11);
    ctx.lineTo(-7, -11);
    ctx.lineTo(7, -11);
    ctx.lineTo(10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Wooden roof cap
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.moveTo(-9, -10);
    ctx.lineTo(0, -20);
    ctx.lineTo(9, -10);
    ctx.closePath();
    ctx.fill();
    // Wooden windmill sails
    ctx.save();
    ctx.translate(0, -9);
    ctx.rotate(0.42);
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(16, 0);
    ctx.moveTo(0, -16);
    ctx.lineTo(0, 16);
    ctx.stroke();
    ctx.fillStyle = 'rgba(254, 249, 195, 0.88)';
    for (let k = 0; k < 4; k += 1) {
      ctx.rotate(Math.PI / 2);
      ctx.fillRect(3, 1, 12, 4.5);
    }
    ctx.restore();
  } else if (prop.kind === 'tent') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(1, 9, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2563EB';
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-13, 8);
    ctx.lineTo(0, -11);
    ctx.lineTo(13, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1E3A8A';
    ctx.beginPath();
    ctx.moveTo(-4, 8);
    ctx.lineTo(0, 0);
    ctx.lineTo(4, 8);
    ctx.closePath();
    ctx.fill();
    // Little gold pennant on top
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(7, -14);
    ctx.lineTo(0, -16);
    ctx.closePath();
    ctx.fill();
  } else if (prop.kind === 'ruin') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(2, 9, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme === 'volcano' ? '#44364E' : theme === 'frost' ? '#94A3B8' : '#64748B';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-13, -10, 6, 18);
    ctx.strokeRect(-13, -10, 6, 18);
    ctx.fillRect(7, -6, 6, 14);
    ctx.strokeRect(7, -6, 6, 14);
    ctx.fillRect(-15, -13, 21, 5);
    ctx.strokeRect(-15, -13, 21, 5);
  } else if (prop.kind === 'obelisk') {
    const glowColor = theme === 'volcano' ? 'rgba(249, 115, 22, 0.45)' : 'rgba(56, 189, 248, 0.48)';
    const runeColor = theme === 'volcano' ? '#FB923C' : '#7DD3FC';
    const g = ctx.createRadialGradient(0, -4, 2, 0, -4, 18);
    g.addColorStop(0, glowColor);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -4, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme === 'volcano' ? '#271E30' : '#334155';
    ctx.strokeStyle = runeColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-7, 10);
    ctx.lineTo(-5, -12);
    ctx.lineTo(0, -19);
    ctx.lineTo(5, -12);
    ctx.lineTo(7, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = runeColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 4);
    ctx.moveTo(-3, -5);
    ctx.lineTo(3, -1);
    ctx.stroke();
  } else if (prop.kind === 'crystal') {
    const g = ctx.createRadialGradient(0, -2, 2, 0, -2, 20);
    g.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
    g.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -2, 20, 0, Math.PI * 2);
    ctx.fill();
    const shards = [
      { dx: -7, dy: 4, w: 5, h: 14, rot: -0.35, c: '#38BDF8' },
      { dx: 7, dy: 4, w: 5, h: 12, rot: 0.35, c: '#0EA5E9' },
      { dx: 0, dy: 3, w: 7, h: 20, rot: 0, c: '#BAE6FD' },
    ];
    for (const sh of shards) {
      ctx.save();
      ctx.translate(sh.dx, sh.dy);
      ctx.rotate(sh.rot);
      ctx.fillStyle = sh.c;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-sh.w / 2, 4);
      ctx.lineTo(0, -sh.h);
      ctx.lineTo(sh.w / 2, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (prop.kind === 'bones') {
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let k = -1; k <= 1; k += 1) {
      ctx.beginPath();
      ctx.arc(k * 7, 2, 8, Math.PI * 1.15, Math.PI * 1.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.arc(-13, 3, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop.kind === 'signpost') {
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-1.5, -10, 3, 16);
    ctx.fillStyle = '#B45309';
    ctx.strokeStyle = '#451A03';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-7, -9);
    ctx.lineTo(7, -9);
    ctx.lineTo(10, -5.5);
    ctx.lineTo(7, -2);
    ctx.lineTo(-7, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Rendert das komplette illustrierte Fantasy-Schlachtfeld einmalig in eine Hi-DPI Offscreen-Canvas
 * (300+ handgezeichnete Kingdom-Rush-Umwelt-Details bei konstant 60 FPS!).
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
  const rand = mulberry32(map.theme === 'emerald' ? 4201 : map.theme === 'frost' ? 7331 : 9917);
  const isLava = map.theme === 'volcano';
  const isFrost = map.theme === 'frost';

  // 1. Rich Painterly Base Terrain Gradient
  const base = ctx.createLinearGradient(0, 0, MAP_W * 0.45, MAP_H);
  if (isLava) {
    base.addColorStop(0, '#2B1B2E');
    base.addColorStop(0.5, '#1F1326');
    base.addColorStop(1, '#140B1C');
  } else if (isFrost) {
    base.addColorStop(0, '#365878');
    base.addColorStop(0.45, '#2A4666');
    base.addColorStop(1, '#1B314E');
  } else {
    base.addColorStop(0, '#327B48');
    base.addColorStop(0.45, '#25603F');
    base.addColorStop(1, '#1A4634');
  }
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, MAP_W, MAP_H);

  // 2. Layered Sunlit / Snowdrift / Basalt Terraced Elevation Plateaus
  for (let i = 0; i < 22; i += 1) {
    const cx = rand() * MAP_W;
    const cy = rand() * MAP_H;
    const rx = 36 + rand() * 76;
    const ry = 22 + rand() * 44;
    const rot = (rand() - 0.5) * 0.6;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    // Subtle 3D cliff bottom rim
    ctx.fillStyle = isLava
      ? 'rgba(8, 4, 14, 0.35)'
      : isFrost
        ? 'rgba(15, 32, 56, 0.32)'
        : 'rgba(13, 44, 28, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 4, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isLava
      ? i % 2 === 0 ? 'rgba(68, 42, 62, 0.44)' : 'rgba(20, 12, 30, 0.38)'
      : isFrost
        ? i % 2 === 0 ? 'rgba(186, 230, 253, 0.24)' : 'rgba(96, 152, 196, 0.22)'
        : i % 2 === 0 ? 'rgba(82, 194, 102, 0.28)' : 'rgba(19, 58, 39, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3. Biome Ground Details (Meadow Grass & Wildflowers / Glowing Magma Fissures / Glacial Snowdrifts)
  if (isLava) {
    for (let i = 0; i < 28; i += 1) {
      let cx = rand() * MAP_W;
      let cy = rand() * MAP_H;
      const hot = rand() < 0.55;
      ctx.strokeStyle = hot ? 'rgba(249, 115, 22, 0.32)' : 'rgba(10, 6, 18, 0.68)';
      ctx.lineWidth = hot ? 1.8 : 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 3; s += 1) {
        cx += (rand() - 0.5) * 28;
        cy += (rand() - 0.5) * 28;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  } else if (isFrost) {
    // Wind-swept snow drifts & icy frost sparkles
    for (let i = 0; i < 90; i += 1) {
      const sx = rand() * MAP_W;
      const sy = rand() * MAP_H;
      ctx.fillStyle = rand() < 0.6 ? 'rgba(224, 242, 254, 0.28)' : 'rgba(125, 211, 252, 0.25)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6 + rand() * 14, 2.5 + rand() * 3.5, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 42; i += 1) {
      const fx = 10 + rand() * (MAP_W - 20);
      const fy = 10 + rand() * (MAP_H - 20);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.beginPath();
      ctx.arc(fx, fy, 1.4 + rand() * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    for (let i = 0; i < 165; i += 1) {
      const gx = rand() * MAP_W;
      const gy = rand() * MAP_H;
      ctx.strokeStyle = rand() < 0.5 ? 'rgba(134, 239, 172, 0.38)' : 'rgba(18, 72, 44, 0.48)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 2.6, gy - 5.2);
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + 2.6, gy - 4.8);
      ctx.stroke();
    }
    const flowerColors = ['#FEF08A', '#F9A8D4', '#FFFFFF', '#93C5FD', '#FCA5A5'];
    for (let i = 0; i < 58; i += 1) {
      const fx = 10 + rand() * (MAP_W - 20);
      const fy = 10 + rand() * (MAP_H - 20);
      ctx.fillStyle = flowerColors[Math.floor(rand() * flowerColors.length)];
      ctx.beginPath();
      ctx.arc(fx, fy, 1.9 + rand() * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Sparkling Crystal River / Molten Lava River / Frozen Glacial Stream!
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (isLava) {
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#0D0712';
    ctx.lineWidth = 44;
    ctx.stroke();
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = 33;
    ctx.stroke();
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 21;
    ctx.stroke();
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 7.5;
    ctx.stroke();
    // Lava glow bubbles along river path
    for (let i = 0; i < map.riverPoints.length - 1; i += 1) {
      const a = map.riverPoints[i];
      const b = map.riverPoints[i + 1];
      const bx = (a.x + b.x) / 2 + (rand() - 0.5) * 8;
      const by = (a.y + b.y) / 2 + (rand() - 0.5) * 8;
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (isFrost) {
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 44;
    ctx.stroke();
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 36;
    ctx.stroke();
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#0369A1';
    ctx.lineWidth = 28;
    ctx.stroke();
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = 17;
    ctx.stroke();
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 4.5;
    ctx.setLineDash([14, 10]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#133A2B';
    ctx.lineWidth = 46;
    ctx.stroke();
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#A88F60';
    ctx.lineWidth = 37;
    ctx.stroke();
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 29;
    ctx.stroke();
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 15;
    ctx.stroke();
    traceRiverSpline(ctx, map.riverPoints);
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 16]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Floating emerald lily pads with pink blossoms!
    for (let i = 0; i < map.riverPoints.length - 1; i += 1) {
      const a = map.riverPoints[i];
      const b = map.riverPoints[i + 1];
      const lx = (a.x + b.x) / 2 + (rand() - 0.5) * 10;
      const ly = (a.y + b.y) / 2 + (rand() - 0.5) * 10;
      ctx.fillStyle = '#16A34A';
      ctx.beginPath();
      ctx.arc(lx, ly, 4.8, 0.25, Math.PI * 2 - 0.25);
      ctx.lineTo(lx, ly);
      ctx.closePath();
      ctx.fill();
      if (i % 2 === 0) {
        ctx.fillStyle = '#F9A8D4';
        ctx.beginPath();
        ctx.arc(lx - 1, ly - 1, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // 5. Hand-Laid Curved Fantasy Cobblestone Road with Wheel Ruts & Beveled Flagstones
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  traceSmoothCurve(ctx, smoothRoad);
  ctx.strokeStyle = isLava ? 'rgba(9, 6, 15, 0.76)' : isFrost ? 'rgba(15, 23, 42, 0.65)' : 'rgba(18, 52, 34, 0.68)';
  ctx.lineWidth = 47;
  ctx.stroke();

  traceSmoothCurve(ctx, smoothRoad);
  ctx.strokeStyle = isLava ? '#443547' : isFrost ? '#64748B' : '#A68859';
  ctx.lineWidth = 39;
  ctx.stroke();

  traceSmoothCurve(ctx, smoothRoad);
  ctx.strokeStyle = isLava ? '#574659' : isFrost ? '#94A3B8' : '#C9B182';
  ctx.lineWidth = 31;
  ctx.stroke();

  traceSmoothCurve(ctx, smoothRoad);
  ctx.strokeStyle = isLava ? '#6A566B' : isFrost ? '#CBD5E1' : '#E2CDA2';
  ctx.lineWidth = 17;
  ctx.stroke();

  // Subtle wagon wheel tracks along center
  traceSmoothCurve(ctx, smoothRoad);
  ctx.strokeStyle = isLava ? 'rgba(20, 10, 26, 0.22)' : isFrost ? 'rgba(51, 65, 85, 0.2)' : 'rgba(120, 88, 48, 0.18)';
  ctx.lineWidth = 10;
  ctx.setLineDash([6, 8]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Individual shaded flagstones along the curved road
  for (let i = 0; i < smoothRoad.length - 1; i += 1) {
    const a = smoothRoad[i];
    const b = smoothRoad[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    const count = Math.max(1, Math.floor(segLen / 10));
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    for (let s = 0; s < count; s += 1) {
      const t = s / count;
      const off = (rand() - 0.5) * 20;
      const px = a.x + (b.x - a.x) * t + nx * off;
      const py = a.y + (b.y - a.y) * t + ny * off;
      const rw = 4.5 + rand() * 4.2;
      const rh = 3 + rand() * 2.5;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + (rand() - 0.5) * 0.4);
      ctx.fillStyle = isLava
        ? rand() < 0.5 ? 'rgba(26, 16, 36, 0.38)' : 'rgba(190, 170, 200, 0.16)'
        : isFrost
          ? rand() < 0.5 ? 'rgba(51, 65, 85, 0.3)' : 'rgba(255, 255, 255, 0.42)'
          : rand() < 0.5 ? 'rgba(130, 102, 62, 0.34)' : 'rgba(255, 248, 225, 0.36)';
      ctx.beginPath();
      ctx.roundRect(-rw / 2, -rh / 2, rw, rh, 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 6. Arched Wooden / Basalt / Frost-Rune Bridges with Water Foam & Lantern Posts
  for (const br of map.bridges) {
    ctx.save();
    ctx.translate(br.x, br.y);
    ctx.rotate(br.angle);

    // River rapids foam around bridge piers
    if (!isLava) {
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-br.w * 0.32, br.h / 2 + 4, 8, 0.1, Math.PI - 0.1);
      ctx.arc(br.w * 0.32, br.h / 2 + 4, 8, 0.1, Math.PI - 0.1);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.roundRect(-br.w / 2 + 2, -br.h / 2 + 5, br.w, br.h, 4);
    ctx.fill();

    ctx.fillStyle = isLava ? '#3F3647' : isFrost ? '#475569' : '#854D0E';
    ctx.strokeStyle = isLava ? '#1E1624' : isFrost ? '#0F172A' : '#451A03';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-br.w / 2, -br.h / 2, br.w, br.h, 4);
    ctx.fill();
    ctx.stroke();

    const planks = 6;
    const pw = br.w / planks;
    for (let k = 0; k < planks; k += 1) {
      const px = -br.w / 2 + k * pw;
      ctx.fillStyle = isLava
        ? k % 2 === 0 ? '#574C61' : '#473D50'
        : isFrost
          ? k % 2 === 0 ? '#94A3B8' : '#64748B'
          : k % 2 === 0 ? '#A16207' : '#92400E';
      ctx.fillRect(px + 1, -br.h / 2 + 4, pw - 2, br.h - 8);
    }

    // Raised guardrails & glowing lantern corner posts
    ctx.fillStyle = isLava ? '#78716C' : isFrost ? '#CBD5E1' : '#B45309';
    ctx.fillRect(-br.w / 2 - 2, -br.h / 2 - 2, br.w + 4, 5);
    ctx.fillRect(-br.w / 2 - 2, br.h / 2 - 3, br.w + 4, 5);
    ctx.fillStyle = isLava ? '#FB923C' : isFrost ? '#7DD3FC' : '#FEF08A';
    for (const [px, py] of [
      [-br.w / 2, -br.h / 2],
      [br.w / 2, -br.h / 2],
      [-br.w / 2, br.h / 2],
      [br.w / 2, br.h / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(px, py, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 7. Fortified Medieval Royal Citadel Courtyard + Twin Battlement Turrets around Word Throne!
  ctx.save();
  ctx.translate(map.thronePos.x, map.thronePos.y);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.arc(2, 6, 42, 0, Math.PI * 2);
  ctx.fill();

  const daisGrad = ctx.createRadialGradient(-8, -8, 6, 0, 0, 40);
  daisGrad.addColorStop(0, isFrost ? '#E0F2FE' : '#FEF3C7');
  daisGrad.addColorStop(0.55, '#CBD5E1');
  daisGrad.addColorStop(1, '#475569');
  ctx.fillStyle = daisGrad;
  ctx.strokeStyle = isFrost ? '#38BDF8' : '#F59E0B';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, 39, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner royal crimson carpet & gold mosaic ring
  ctx.fillStyle = isFrost ? '#1E3A8A' : '#9F1239';
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Twin miniature stone castle turrets guarding the throne!
  for (const [tx, ty] of [[-29, -24], [-29, 24], [29, -24], [29, 24]]) {
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(tx, ty, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isFrost ? '#38BDF8' : '#FACC15';
    ctx.beginPath();
    ctx.arc(tx, ty, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 8. Ancient Obsidian / Glacial Ruin Archway at Enemy Spawn
  ctx.save();
  ctx.translate(map.spawnPos.x, map.spawnPos.y);
  ctx.fillStyle = isFrost ? '#1E3A5F' : '#1E1B4B';
  ctx.strokeStyle = isFrost ? '#38BDF8' : '#7C3AED';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-16, -29, 32, 13, 4);
  ctx.roundRect(-16, 16, 32, 13, 4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 9. Carved Runic Stone Foundations for all Build Spots
  for (const sp of map.buildSpots) {
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(1, 5, 22, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    const pad = ctx.createRadialGradient(-4, -4, 3, 0, 0, 21);
    pad.addColorStop(0, isLava ? '#635370' : isFrost ? '#CBD5E1' : '#B0BCCB');
    pad.addColorStop(1, isLava ? '#2B2233' : isFrost ? '#475569' : '#475569');
    ctx.fillStyle = pad;
    ctx.strokeStyle = isLava ? '#A8A29E' : isFrost ? '#BAE6FD' : '#E2E8F0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 2, 21, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner stone inlay ring
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 2, 15, 10.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 10. Hand-Painted Fantasy Landmarks (Cottages, Windmills, Tents, Ruins, Obelisks, Crystals, Bones)
  for (const prop of map.props) {
    drawMapProp(ctx, prop, map.theme);
  }

  // 11. Shaded Mossy Boulders / Obsidian Spikes / Frosted Rocks
  for (const rk of map.rocks) {
    ctx.save();
    ctx.translate(rk.x, rk.y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(2, rk.r * 0.45, rk.r * 1.12, rk.r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();

    const rg = ctx.createRadialGradient(-rk.r * 0.3, -rk.r * 0.35, 1, 0, 0, rk.r);
    if (isLava) {
      rg.addColorStop(0, '#6B5B7B');
      rg.addColorStop(0.7, '#2E2338');
      rg.addColorStop(1, '#120C18');
    } else if (isFrost) {
      rg.addColorStop(0, '#F1F5F9');
      rg.addColorStop(0.55, '#94A3B8');
      rg.addColorStop(1, '#334155');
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
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.moveTo(0, -rk.r * 0.9);
      ctx.lineTo(3, -1);
      ctx.lineTo(-3, -1);
      ctx.closePath();
      ctx.fill();
    } else if (isFrost) {
      // Crisp snow cap on boulder
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(-1, -rk.r * 0.42, rk.r * 0.65, rk.r * 0.35, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 12. Detailed Multi-Layered Oak, Pine & Snow-Draped Alpine Trees!
  for (const tr of map.trees) {
    ctx.save();
    ctx.translate(tr.x, tr.y);
    ctx.scale(tr.s, tr.s);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(4, 11, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isFrost ? '#475569' : '#78350F';
    ctx.fillRect(-3.5, 1, 7, 10);

    if (tr.oak && !isFrost) {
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
      ctx.fillStyle = isFrost ? '#0F3D5E' : '#064E3B';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(15, 6);
      ctx.lineTo(-15, 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = isFrost ? '#0369A1' : '#059669';
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(12, -3);
      ctx.lineTo(-12, -3);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = isFrost ? '#E0F2FE' : '#34D399';
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(8, -11);
      ctx.lineTo(-8, -11);
      ctx.closePath();
      ctx.fill();

      if (isFrost) {
        // Fresh snow ledges on lower branches
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.moveTo(-10, -2);
        ctx.lineTo(-4, -5);
        ctx.lineTo(4, -5);
        ctx.lineTo(10, -2);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 13. Atmospheric Volumetric Sunbeams / Volcanic Magma Glow / Frost Aurora Vignette!
  ctx.save();
  if (isLava) {
    const vg = ctx.createRadialGradient(MAP_W * 0.55, MAP_H * 0.45, 70, MAP_W * 0.5, MAP_H * 0.5, MAP_H * 0.65);
    vg.addColorStop(0, 'rgba(249, 115, 22, 0.08)');
    vg.addColorStop(1, 'rgba(10, 4, 18, 0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, MAP_W, MAP_H);
  } else if (isFrost) {
    const ag = ctx.createLinearGradient(0, 0, MAP_W, MAP_H);
    ag.addColorStop(0, 'rgba(125, 211, 252, 0.14)');
    ag.addColorStop(0.5, 'rgba(56, 189, 248, 0.02)');
    ag.addColorStop(1, 'rgba(15, 23, 42, 0.34)');
    ctx.fillStyle = ag;
    ctx.fillRect(0, 0, MAP_W, MAP_H);
  } else {
    // Diagonal golden sunlight shafts across Smaragd-Tal!
    const sg = ctx.createLinearGradient(0, 0, MAP_W * 0.75, MAP_H * 0.65);
    sg.addColorStop(0, 'rgba(254, 240, 138, 0.15)');
    sg.addColorStop(0.45, 'rgba(254, 240, 138, 0.03)');
    sg.addColorStop(1, 'rgba(10, 30, 20, 0.28)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, MAP_W, MAP_H);
  }
  ctx.restore();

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
    const q: CreepKind[] = [];
    push(q, 'goblin', 5);
    q.push('runner');
    push(q, 'goblin', 5);
    q.push('runner');
    return {
      wave,
      title: 'Goblin-Vorhut',
      hint: 'Gib dein Startgold klug aus – am Ende sprinten 2 Schatten-Wölfe!',
      queue: q,
      spawnInterval: 0.7,
      isBossWave: false,
    };
  }
  if (wave === 2) {
    const q: CreepKind[] = [];
    for (let i = 0; i < 4; i += 1) {
      q.push('orc', 'goblin');
      if (i % 2 === 1) q.push('runner');
    }
    push(q, 'goblin', 2);
    q.push('runner');
    return {
      wave,
      title: 'Panzer-Keil',
      hint: '👹 Orks blocken 58% Pfeile! Baue jetzt Blitz oder Mörser!',
      queue: q,
      spawnInterval: 0.65,
      isBossWave: false,
    };
  }
  if (wave === 3) {
    const q: CreepKind[] = [];
    for (let i = 0; i < 4; i += 1) {
      push(q, 'runner', 2);
      q.push('goblin', 'orc');
    }
    push(q, 'runner', 2);
    return {
      wave,
      title: 'Schatten-Rudel',
      hint: '🐺 10 Sprinter weichen Mörsern aus! Eis-Turm bremst sie!',
      queue: q,
      spawnInterval: 0.52,
      isBossWave: false,
    };
  }
  if (wave === 4) {
    const q: CreepKind[] = [];
    for (let i = 0; i < 4; i += 1) {
      q.push('orc', 'shaman', 'goblin', 'runner');
    }
    push(q, 'orc', 2);
    return {
      wave,
      title: 'Heiler-Zirkel',
      hint: '🧙 Schamanen wehren Magie ab & heilen! Pfeil-Turm auf „Heiler“ stellen!',
      queue: q,
      spawnInterval: 0.56,
      isBossWave: false,
    };
  }
  if (wave === 5) {
    const q: CreepKind[] = [];
    push(q, 'orc', 3);
    push(q, 'shaman', 2);
    q.push('dragon');
    push(q, 'runner', 6);
    push(q, 'orc', 2);
    q.push('shaman');
    return {
      wave,
      title: '🐉 BOSS: Blut-Drache!',
      hint: 'Mörser bricht Rüstung · Eis-Nova + Meteor auf Drache & Heiler!',
      queue: q,
      spawnInterval: 0.54,
      isBossWave: true,
    };
  }
  if (wave === 6) {
    const q: CreepKind[] = [];
    for (let i = 0; i < 6; i += 1) {
      push(q, 'runner', 3);
      q.push('orc');
      if (i % 2 === 0) q.push('shaman');
    }
    return {
      wave,
      title: 'Sturmflut der Sprinter',
      hint: '🐺 18 Schatten-Sprinter in Serie! Zwei Eis-Zonen sichern!',
      queue: q,
      spawnInterval: 0.4,
      isBossWave: false,
    };
  }
  if (wave === 7) {
    const q: CreepKind[] = [];
    for (let i = 0; i < 6; i += 1) {
      push(q, 'orc', 2);
      q.push('shaman', 'runner');
    }
    return {
      wave,
      title: 'Eisen-Phalanx',
      hint: '👹 12 Panzer-Orks + 6 Heiler – Blitz + Mörser-Rüstungsbruch + Pfeile!',
      queue: q,
      spawnInterval: 0.46,
      isBossWave: false,
    };
  }
  if (wave === 8) {
    const q: CreepKind[] = [];
    push(q, 'orc', 4);
    push(q, 'shaman', 2);
    q.push('dragon');
    push(q, 'runner', 10);
    push(q, 'shaman', 2);
    q.push('dragon');
    push(q, 'orc', 3);
    return {
      wave,
      title: '🐉🐉 ZWILLINGS-DRACHEN!',
      hint: '2 Boss-Drachen + Eskorte! Upgrade auf Stufe 2 & 3!',
      queue: q,
      spawnInterval: 0.46,
      isBossWave: true,
    };
  }
  if (wave === 9) {
    const q: CreepKind[] = [];
    for (let i = 0; i < 8; i += 1) {
      push(q, 'runner', 2);
      q.push('orc', 'shaman');
    }
    push(q, 'orc', 2);
    return {
      wave,
      title: 'Schatten-Belagerung',
      hint: 'Misch-Armee auf hohem Tempo – kein Gold liegen lassen!',
      queue: q,
      spawnInterval: 0.38,
      isBossWave: false,
    };
  }
  if (wave === 10) {
    const q: CreepKind[] = [];
    push(q, 'orc', 5);
    push(q, 'shaman', 3);
    q.push('dragon');
    push(q, 'runner', 12);
    push(q, 'orc', 5);
    push(q, 'shaman', 3);
    q.push('dragon');
    return {
      wave,
      title: 'Kriegs-Titanen',
      hint: '🔥 Mörser Lv3 (Lavafeld) + ⚡ Blitz Lv3 gegen die Panzer-Wand!',
      queue: q,
      spawnInterval: 0.4,
      isBossWave: true,
    };
  }
  if (wave === 11) {
    const q: CreepKind[] = [];
    q.push('dragon');
    for (let i = 0; i < 6; i += 1) {
      push(q, 'runner', 3);
      push(q, 'orc', 2);
      q.push('shaman');
    }
    q.push('dragon');
    return {
      wave,
      title: 'Vorhut des Abgrunds',
      hint: '🐉 2 Drachen + 18 Sprinter – Eis-Nova perfekt timen!',
      queue: q,
      spawnInterval: 0.36,
      isBossWave: true,
    };
  }
  if (wave === 12) {
    const q: CreepKind[] = [];
    push(q, 'orc', 4);
    push(q, 'shaman', 3);
    q.push('dragon');
    push(q, 'runner', 10);
    push(q, 'orc', 4);
    push(q, 'shaman', 3);
    q.push('dragon');
    push(q, 'runner', 8);
    push(q, 'orc', 4);
    push(q, 'shaman', 2);
    q.push('dragon');
    return {
      wave,
      title: '👑 FINALE: DRACHEN-KÖNIGREICH!',
      hint: '3 Boss-Drachen + volle Armee – alles ausgeben & Zauber zünden!',
      queue: q,
      spawnInterval: 0.38,
      isBossWave: true,
    };
  }

  // ENDLOS-MODUS (Welle 13+): Brutal eskalierend für Familien-Legenden!
  const extra = wave - 12;
  const q: CreepKind[] = [];
  const dragons = Math.min(6, 2 + Math.floor((extra + 1) / 2));
  const groups = 7 + Math.min(10, extra);
  for (let i = 0; i < groups; i += 1) {
    q.push('orc', 'shaman', 'runner', 'runner');
    if (i < dragons) q.push('dragon');
  }
  return {
    wave,
    title: `🔥 ENDLOS-WELLE ${wave}`,
    hint: `${dragons}× Boss-Drachen · +${Math.round((Math.pow(1.26, wave - 1) - 1) * 100)}% Macht!`,
    queue: q,
    spawnInterval: Math.max(0.24, 0.36 - extra * 0.015),
    isBossWave: true,
  };
}
