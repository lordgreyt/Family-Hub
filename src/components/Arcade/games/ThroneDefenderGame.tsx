import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Crown,
  FastForward,
  Flame,
  Pause,
  Play,
  Shield,
  Snowflake,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  sfxBossWarn,
  sfxCannon,
  sfxCoin,
  sfxExplosion,
  sfxFreeze,
  sfxGameOver,
  sfxHeal,
  sfxHit,
  sfxIceNova,
  sfxKnightHorn,
  sfxLaser,
  sfxLevelUp,
  sfxMeteorStrike,
  sfxPowerup,
  sfxStart,
  sfxSwordSlash,
  sfxZap,
} from '../arcadeSounds';
import {
  JuiceSystem,
  drawMagicPortal,
  getArcadeSprite,
  isSpriteReady,
  preloadArcadeSprites,
} from '../arcadeGfx';
import {
  CAMPAIGN_CONFIG,
  MAP_H,
  MAP_W,
  THRONE_MAPS,
  TOWER_META,
  buildSmoothPath,
  findNearestRoadPoint,
  getCreepStats,
  getTowerCombatStats,
  getTowerUpgradeCost,
  getWaveClearBonus,
  getWaveSpec,
  renderThroneMapOffscreen,
  summarizeWaveQueue,
  type CreepKind,
  type TargetPriority,
  type ThroneMapId,
  type TowerType,
} from './throneMaps';

interface ThroneDefenderGameProps {
  onFinish: (score: number, stats: string) => void;
}

interface Tower {
  spotIdx: number;
  x: number;
  y: number;
  type: TowerType;
  level: number; // 1..3
  priority: TargetPriority;
  cooldown: number;
  fireAnim: number;
  totalSpent: number;
  kills: number;
}

interface Creep {
  id: number;
  kind: CreepKind;
  x: number;
  y: number;
  facing: number;
  wpIndex: number;
  hp: number;
  maxHp: number;
  speed: number;
  armor: number; // 0..1 physical reduction (Orcs & Dragons)
  magicResist: number; // 0..1 magic reduction (Shamans & Dragons)
  mortarDodge: number; // splash dodge vs un-slowed Mortar (Runners)
  slowResist: number;
  slowTimer: number;
  slowFactor: number;
  freezeTimer: number;
  sunderTimer: number; // Mortar/Meteor armor shred!
  healCd: number;
  meleeCd: number;
  hitFlash: number;
  walkPhase: number;
  reward: number;
  damage: number;
  r: number;
  enraged?: boolean;
}

interface RoyalKnight {
  id: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  hp: number;
  maxHp: number;
  damage: number;
  attackCd: number;
  swingAnim: number;
  facing: number;
  life: number;
  maxLife: number;
  engagedCreepId: number | null;
}

interface Projectile {
  x: number;
  y: number;
  startX: number;
  startY: number;
  vx: number;
  vy: number;
  targetId: number;
  targetX: number;
  targetY: number;
  speed: number;
  flightT: number;
  flightDuration: number;
  damage: number;
  kind: 'arrow' | 'ice' | 'mortar';
  splashR: number;
  slowFactor: number;
  freezeSec: number;
  napalmSec: number;
  isCrit?: boolean;
  color: string;
  sourceSpotIdx: number;
}

interface MagmaPool {
  x: number;
  y: number;
  r: number;
  life: number;
  maxLife: number;
  tickCd: number;
  dps: number;
  sourceSpotIdx: number;
}

interface LightningArc {
  points: Array<{ x: number; y: number }>;
  life: number;
  maxLife: number;
}

interface HealBeam {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  life: number;
  maxLife: number;
}

interface CoinFloat {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  spin: number;
}

interface FallingMeteor {
  targetX: number;
  targetY: number;
  startX: number;
  startY: number;
  progress: number;
  damage: number;
}

const CAMPAIGN_WAVES = CAMPAIGN_CONFIG.campaignWaves;
const METEOR_COOLDOWN = CAMPAIGN_CONFIG.meteorCooldown;
const ICE_NOVA_COOLDOWN = CAMPAIGN_CONFIG.iceNovaCooldown;
const KNIGHT_COOLDOWN = CAMPAIGN_CONFIG.knightCooldown;

const PRIORITY_CYCLE: TargetPriority[] = ['first', 'strongest', 'healer', 'fastest'];
const PRIORITY_LABEL: Record<TargetPriority, string> = {
  first: 'Erster',
  strongest: 'Stärkster',
  healer: 'Heiler',
  fastest: 'Sprinter',
};

const SPRITE_PATHS = [
  '/vocab-game/word-throne.png',
  '/vocab-game/sprite-goblin.png',
  '/vocab-game/sprite-runner.png',
  '/vocab-game/sprite-orc.png',
  '/vocab-game/sprite-shaman.png',
  '/vocab-game/boss-dragon.png',
  '/vocab-game/sprite-tower-arrow.png',
  '/vocab-game/sprite-tower-ice.png',
  '/vocab-game/sprite-tower-mortar.png',
  '/vocab-game/arcade-tower.png',
  '/vocab-game/flame.png',
];

const MAP_CARD_GRADIENT: Record<ThroneMapId, string> = {
  emerald: 'linear-gradient(135deg, rgba(20, 83, 45, 0.72), rgba(15, 23, 42, 0.85))',
  volcano: 'linear-gradient(135deg, rgba(124, 45, 18, 0.72), rgba(28, 25, 23, 0.88))',
  frost: 'linear-gradient(135deg, rgba(12, 74, 110, 0.74), rgba(15, 23, 42, 0.88))',
};

function drawJaggedLine(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  const segs = 5;
  ctx.moveTo(x1, y1);
  for (let i = 1; i < segs; i += 1) {
    const t = i / segs;
    const jx = (Math.random() - 0.5) * 14;
    const jy = (Math.random() - 0.5) * 14;
    ctx.lineTo(x1 + (x2 - x1) * t + jx, y1 + (y2 - y1) * t + jy);
  }
  ctx.lineTo(x2, y2);
}

/** Waving medieval royal pennant flag beside the Citadel Courtyard. */
function drawWavingBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  primary: string,
  trim: string,
  ts: number,
  phase: number
) {
  const wave1 = Math.sin(ts / 220 + phase) * 2.5;
  const wave2 = Math.cos(ts / 190 + phase) * 3.2;
  ctx.save();
  ctx.translate(x, y);
  // Pole shadow & wooden shaft
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.lineTo(0, -14);
  ctx.stroke();
  // Golden finial
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(0, -15, 2.3, 0, Math.PI * 2);
  ctx.fill();
  // Fluttering pennant cloth
  ctx.fillStyle = primary;
  ctx.strokeStyle = trim;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(1, -13);
  ctx.quadraticCurveTo(9, -12 + wave1, 17, -10 + wave2);
  ctx.lineTo(13, -7 + wave2 * 0.7);
  ctx.lineTo(17, -4 + wave2);
  ctx.quadraticCurveTo(9, -4 + wave1, 1, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Hand-crafted 3D-shaded Golden Royal Paladin Knight with animated sword slash & shield! */
function drawRoyalKnight(ctx: CanvasRenderingContext2D, k: RoyalKnight, ts: number) {
  const breathe = Math.sin(ts / 210 + k.id * 1.7) * 1.1;
  const fadeAlpha = k.life < 1.2 ? Math.max(0.25, k.life / 1.2) : 1;

  ctx.save();
  ctx.globalAlpha = fadeAlpha;
  ctx.translate(k.x, k.y);

  // Soft golden aura ring under boots
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 8, 12.5, 6.2, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 10.5, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(0, -breathe);
  ctx.scale(k.facing, 1);

  // Flowing royal-blue cape behind armor
  const capeWave = Math.sin(ts / 160 + k.id) * 2;
  ctx.fillStyle = '#1D4ED8';
  ctx.strokeStyle = '#93C5FD';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-4, -5);
  ctx.quadraticCurveTo(-13, 1 + capeWave, -11, 8);
  ctx.lineTo(-2, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Steel boots
  ctx.fillStyle = '#475569';
  ctx.fillRect(-5, 3, 4, 5);
  ctx.fillRect(1, 3, 4, 5);

  // 3D-shaded silver-gold breastplate
  const plateGrad = ctx.createLinearGradient(-7, -7, 7, 4);
  plateGrad.addColorStop(0, '#F8FAFC');
  plateGrad.addColorStop(0.5, '#CBD5E1');
  plateGrad.addColorStop(1, '#64748B');
  ctx.fillStyle = plateGrad;
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-6.5, -6, 13, 10.5, 3.5);
  ctx.fill();
  ctx.stroke();

  // Golden cross emblem on chest
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -4.2);
  ctx.lineTo(0, 2.5);
  ctx.moveTo(-3, -1.5);
  ctx.lineTo(3, -1.5);
  ctx.stroke();

  // Crested Paladin Helmet
  const helmGrad = ctx.createRadialGradient(-2, -13, 1, 0, -11, 7.5);
  helmGrad.addColorStop(0, '#FEF08A');
  helmGrad.addColorStop(0.55, '#EAB308');
  helmGrad.addColorStop(1, '#854D0E');
  ctx.fillStyle = helmGrad;
  ctx.strokeStyle = '#422006';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, -11, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Dark visor slit
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(1, -12, 4.5, 2.2);

  // Royal blue helmet plume
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(-1, -17);
  ctx.quadraticCurveTo(-8, -20 + capeWave * 0.5, -9, -13);
  ctx.quadraticCurveTo(-4, -14, 0, -16);
  ctx.closePath();
  ctx.fill();

  // Animated Steel Broadsword + Glowing Crescent Slash!
  const swingAngle = k.swingAnim > 0 ? -1.4 + (1 - k.swingAnim) * 2.55 : -0.45 + Math.sin(ts / 260) * 0.08;
  ctx.save();
  ctx.translate(6, -2);
  ctx.rotate(swingAngle);
  // Blade
  const bladeGrad = ctx.createLinearGradient(0, -15, 0, 2);
  bladeGrad.addColorStop(0, '#FFFFFF');
  bladeGrad.addColorStop(0.6, '#CBD5E1');
  bladeGrad.addColorStop(1, '#64748B');
  ctx.fillStyle = bladeGrad;
  ctx.beginPath();
  ctx.moveTo(-1.8, 0);
  ctx.lineTo(0, -16);
  ctx.lineTo(1.8, 0);
  ctx.closePath();
  ctx.fill();
  // Golden crossguard
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(-4, -1.2, 8, 2.4);
  ctx.restore();

  // Luminous slash arc when striking!
  if (k.swingAnim > 0.15) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(224, 242, 254, ${k.swingAnim * 0.92})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(4, -2, 16, -1.1, 0.85);
    ctx.stroke();
    ctx.strokeStyle = `rgba(250, 204, 21, ${k.swingAnim * 0.75})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(4, -2, 19, -0.95, 0.7);
    ctx.stroke();
    ctx.restore();
  }

  // Radiant Golden Kite Shield on front arm
  ctx.fillStyle = '#1E40AF';
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-8, -5);
  ctx.lineTo(-1, -5);
  ctx.lineTo(-1, 1);
  ctx.lineTo(-4.5, 6);
  ctx.lineTo(-8, 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();

  // Crisp HP bar + tiny golden timer line above knight
  const bw = 22;
  const hpPct = Math.max(0, k.hp / k.maxHp);
  const timePct = Math.max(0, k.life / k.maxLife);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -23, bw, 4, 2);
  ctx.fill();
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -23, bw * hpPct, 4, 2);
  ctx.fill();
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(-bw / 2, -18.5, bw * timePct, 1.5);

  ctx.restore();
}

/** Fallback 3D Mortar render only while PNG sprite loads. */
function drawMortarFallback(ctx: CanvasRenderingContext2D, level: number) {
  ctx.fillStyle = '#44403C';
  ctx.strokeStyle = level === 3 ? '#FACC15' : '#FB923C';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/** Draws a Tower with Lv1/Lv2/Lv3 visual evolution: rotating runes, orbiting elemental orbs & muzzle glow! */
function drawTowerWithEvolution(
  ctx: CanvasRenderingContext2D,
  built: Tower,
  spr: HTMLImageElement | undefined,
  isSel: boolean,
  ts: number
) {
  const meta = TOWER_META[built.type];
  const recoilScale = 1 + Math.sin(built.fireAnim * Math.PI) * 0.13;
  const squashY = built.type === 'mortar' ? 1 - Math.sin(built.fireAnim * Math.PI) * 0.12 : recoilScale;
  const levelScale = 1 + (built.level - 1) * 0.085;

  ctx.save();
  ctx.translate(built.x, built.y);

  // Soft drop shadow underneath tower foundation
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(2, 13, 22 + built.level * 1.5, 11 + built.level * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Level 3 Master Arcane Rune Circle (slowly rotating)
  if (built.level === 3) {
    ctx.save();
    ctx.translate(0, 10);
    ctx.scale(1, 0.56);
    ctx.rotate(ts / 1100);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.82)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // 4 glowing cardinal rune dots
    for (let r = 0; r < 4; r += 1) {
      const a = (r * Math.PI) / 2;
      ctx.fillStyle = meta.color;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 27, Math.sin(a) * 27, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Level 2+ or Selected Pedestal Halo Ring
  if (built.level >= 2 || isSel) {
    ctx.strokeStyle = isSel ? '#FFFFFF' : built.level === 3 ? '#FACC15' : meta.color;
    ctx.lineWidth = built.level === 3 ? 2.5 : 1.9;
    ctx.beginPath();
    ctx.ellipse(0, 10, 23, 12.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle ambient elemental aura for Lv3 master towers
  if (built.level === 3) {
    const aura = ctx.createRadialGradient(0, -4, 4, 0, -4, 30);
    aura.addColorStop(0, `${meta.color}44`);
    aura.addColorStop(1, `${meta.color}00`);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -4, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3D Tower Sprite with recoil squash & level scale
  ctx.save();
  ctx.scale(recoilScale * levelScale, squashY * levelScale);
  if (isSpriteReady(spr)) {
    const drawSz = built.type === 'mortar' ? 52 : 50;
    ctx.drawImage(spr, -drawSz / 2, -drawSz / 2 - 5, drawSz, drawSz);
  } else if (built.type === 'mortar') {
    drawMortarFallback(ctx, built.level);
  }

  // Muzzle blast flash when Mortar fires!
  if (built.type === 'mortar' && built.fireAnim > 0.35) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const mf = ctx.createRadialGradient(0, -21, 1, 0, -21, 14 * built.fireAnim);
    mf.addColorStop(0, '#FFFFFF');
    mf.addColorStop(0.45, '#FEF08A');
    mf.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = mf;
    ctx.beginPath();
    ctx.arc(0, -21, 14 * built.fireAnim, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Crackling Tesla Orb atop Bolt Tower!
  if (built.type === 'bolt') {
    const pulse = 0.75 + 0.35 * Math.sin(ts / 120 + built.spotIdx);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const eg = ctx.createRadialGradient(0, -22, 1, 0, -22, (6 + built.level * 2) * pulse);
    eg.addColorStop(0, '#FFFFFF');
    eg.addColorStop(0.5, '#FEF08A');
    eg.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(0, -22, (6 + built.level * 2) * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Orbiting Elemental Crystals/Orbs (Ice always orbits by level; Lv3 ANY tower gets orbiting elemental sparks!)
  const orbCount = built.type === 'ice' ? built.level : built.level === 3 ? 3 : 0;
  if (orbCount > 0) {
    const orbColor =
      built.type === 'ice'
        ? '#BAE6FD'
        : built.type === 'mortar'
          ? '#FDBA74'
          : built.type === 'bolt'
            ? '#FEF08A'
            : '#6EE7B7';
    for (let k = 0; k < orbCount; k += 1) {
      const ang = ts / (built.type === 'bolt' ? 320 : 480) + (k * Math.PI * 2) / orbCount;
      const ox = Math.cos(ang) * 19;
      const oy = Math.sin(ang) * 9 - 6;
      ctx.fillStyle = orbColor;
      ctx.beginPath();
      ctx.arc(ox, oy, built.level === 3 ? 3.2 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Crisp Level Stars Pill
  ctx.font = '900 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = built.level === 3 ? '#FDE047' : '#FEF08A';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 3.2;
  const stars = '★'.repeat(built.level);
  ctx.strokeText(stars, 0, 23);
  ctx.fillText(stars, 0, 23);
  ctx.restore();
}

/** Live Top-Canvas Boss Dragon HP Bar when 1+ Dragons march on the map! */
function drawBossHpBar(ctx: CanvasRenderingContext2D, dragons: Creep[], ts: number) {
  if (dragons.length === 0) return;
  const totalHp = dragons.reduce((sum, d) => sum + Math.max(0, d.hp), 0);
  const totalMax = dragons.reduce((sum, d) => sum + d.maxHp, 0) || 1;
  const pct = Math.max(0, Math.min(1, totalHp / totalMax));
  const anyEnraged = dragons.some(d => d.enraged);

  const barW = 248;
  const barH = 26;
  const bx = (MAP_W - barW) / 2;
  const by = 8;

  ctx.save();
  // Dark royal frame
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = anyEnraged
    ? `rgba(249, 115, 22, ${0.7 + 0.3 * Math.sin(ts / 90)})`
    : 'rgba(250, 204, 21, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, barH, 11);
  ctx.fill();
  ctx.stroke();

  // Label row
  ctx.font = '900 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FEF08A';
  const label = dragons.length > 1 ? `🐉 DRACHEN-BOSS (×${dragons.length})` : '🐉 BOSS-DRACHE';
  ctx.fillText(label, bx + 9, by + 9.5);

  ctx.textAlign = 'right';
  ctx.fillStyle = anyEnraged ? '#FB923C' : '#FDE68A';
  ctx.fillText(anyEnraged ? `🔥 WÜTEND · ${Math.ceil(pct * 100)}%` : `${Math.ceil(pct * 100)}%`, bx + barW - 9, by + 9.5);

  // Fill bar
  const trackX = bx + 9;
  const trackY = by + 16.5;
  const trackW = barW - 18;
  ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
  ctx.beginPath();
  ctx.roundRect(trackX, trackY, trackW, 6, 3);
  ctx.fill();

  const hpGrad = ctx.createLinearGradient(trackX, 0, trackX + trackW, 0);
  if (anyEnraged) {
    hpGrad.addColorStop(0, '#DC2626');
    hpGrad.addColorStop(0.5, '#F97316');
    hpGrad.addColorStop(1, '#FACC15');
  } else {
    hpGrad.addColorStop(0, '#B91C1C');
    hpGrad.addColorStop(0.6, '#EA580C');
    hpGrad.addColorStop(1, '#F59E0B');
  }
  ctx.fillStyle = hpGrad;
  ctx.beginPath();
  ctx.roundRect(trackX, trackY, trackW * pct, 6, 3);
  ctx.fill();
  ctx.restore();
}

export const ThroneDefenderGame: React.FC<ThroneDefenderGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const [started, setStarted] = useState(false);
  const [mapId, setMapId] = useState<ThroneMapId>('emerald');

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [fast, setFast] = useState(false);
  const fastRef = useRef(false);
  fastRef.current = fast;

  const [selectedSpot, setSelectedSpot] = useState<number | null>(null);
  const selectedSpotRef = useRef<number | null>(null);
  selectedSpotRef.current = selectedSpot;

  const [meteorAim, setMeteorAim] = useState(false);
  const meteorAimRef = useRef(false);
  meteorAimRef.current = meteorAim;

  const [knightAim, setKnightAim] = useState(false);
  const knightAimRef = useRef(false);
  knightAimRef.current = knightAim;

  const [victoryPrompt, setVictoryPrompt] = useState<{ score: number; kills: number } | null>(null);

  const [hud, setHud] = useState({
    gold: CAMPAIGN_CONFIG.startGold as number,
    hp: CAMPAIGN_CONFIG.startHp as number,
    maxHp: CAMPAIGN_CONFIG.startHp as number,
    wave: 1,
    endless: false,
    score: 0,
    nextWaveIn: 0,
    nextWaveRoster: '',
    nextWaveHint: '',
    meteorCdSec: 0,
    iceNovaCdSec: 0,
    knightCdSec: 0,
    towersSnapshot: [] as Array<{
      spotIdx: number;
      type: TowerType;
      level: number;
      priority: TargetPriority;
      totalSpent: number;
      kills: number;
    }>,
  });

  const actionsRef = useRef<{
    build: (spotIdx: number, type: TowerType) => void;
    upgrade: (spotIdx: number) => void;
    togglePriority: (spotIdx: number) => void;
    sell: (spotIdx: number) => void;
    sendNextWave: () => void;
    castMeteor: (x: number, y: number) => void;
    castKnights: (x: number, y: number) => void;
    castIceNova: () => void;
    claimVictory: () => void;
    continueEndless: () => void;
  } | null>(null);

  useEffect(() => {
    if (!started) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const map = THRONE_MAPS[mapId];
    const totalMult = map.scoreMult;
    const smoothRoad = buildSmoothPath(map.rawWaypoints, 26);

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = MAP_W * dpr;
    canvas.height = MAP_H * dpr;

    // Pre-render the ultra-detailed illustrated Kingdom-Rush battlefield ONCE!
    const mapOffscreen = renderThroneMapOffscreen(map, smoothRoad, dpr);

    preloadArcadeSprites(SPRITE_PATHS);
    const throneImg = getArcadeSprite('/vocab-game/word-throne.png');
    const goblinImg = getArcadeSprite('/vocab-game/sprite-goblin.png');
    const runnerImg = getArcadeSprite('/vocab-game/sprite-runner.png');
    const orcImg = getArcadeSprite('/vocab-game/sprite-orc.png');
    const shamanImg = getArcadeSprite('/vocab-game/sprite-shaman.png');
    const dragonImg = getArcadeSprite('/vocab-game/boss-dragon.png');
    const towerImgs: Record<TowerType, HTMLImageElement> = {
      arrow: getArcadeSprite('/vocab-game/sprite-tower-arrow.png'),
      ice: getArcadeSprite('/vocab-game/sprite-tower-ice.png'),
      mortar: getArcadeSprite('/vocab-game/sprite-tower-mortar.png'),
      bolt: getArcadeSprite('/vocab-game/arcade-tower.png'),
    };

    sfxStart();
    const juice = new JuiceSystem();

    // Ambient Biome Particles: Fireflies (emerald), Rising Embers (volcano), Falling Snowflakes (frost)
    const moteCount = map.theme === 'frost' ? 36 : 26;
    const ambientMotes = Array.from({ length: moteCount }, () => ({
      x: Math.random() * MAP_W,
      y: Math.random() * MAP_H,
      vx:
        map.theme === 'frost'
          ? -(10 + Math.random() * 14)
          : (Math.random() - 0.5) * 14,
      vy:
        map.theme === 'volcano'
          ? -(16 + Math.random() * 24)
          : map.theme === 'frost'
            ? 24 + Math.random() * 28
            : (Math.random() - 0.5) * 10,
      r: map.theme === 'frost' ? 1.2 + Math.random() * 2.1 : 1.3 + Math.random() * 1.7,
      phase: Math.random() * Math.PI * 2,
    }));

    // Drifting Cloud Shadows (emerald & frost) + High-Soaring Forest Birds (emerald)
    const clouds = [
      { x: 60, y: 120, rx: 95, ry: 42, vx: 11, vy: 4 },
      { x: 310, y: 360, rx: 110, ry: 48, vx: 8.5, vy: 3.2 },
    ];
    const birds =
      map.theme === 'emerald'
        ? [
            { x: -30, y: 95, vx: 26, vy: 6, phase: 0 },
            { x: -62, y: 115, vx: 25, vy: 5.5, phase: 2.1 },
          ]
        : [];

    const towers: Tower[] = [];
    const creeps: Creep[] = [];
    const knights: RoyalKnight[] = [];
    const projectiles: Projectile[] = [];
    const arcs: LightningArc[] = [];
    const healBeams: HealBeam[] = [];
    const coinFloats: CoinFloat[] = [];
    const meteors: FallingMeteor[] = [];
    const magmaPools: MagmaPool[] = [];

    let hoverPos: { x: number; y: number } | null = null;
    let gold: number = CAMPAIGN_CONFIG.startGold;
    let throneHp: number = CAMPAIGN_CONFIG.startHp;
    let wave = 0;
    let waveClearedRewarded = 0;
    let endlessMode = false;
    let waitingVictoryChoice = false;
    let score = 0;
    let kills = 0;
    let nextCreepId = 1;
    let nextKnightId = 1;
    let waveQueue: CreepKind[] = [];
    let currentSpawnInterval = 0.65;
    let spawnTimer = 0;
    let interWaveTimer = 4.2;
    let meteorCd = 0;
    let iceNovaCd = 0;
    let knightCd = 0;
    let waveBanner = { text: '', sub: '', life: 0, isBoss: false };
    let gameOver = false;
    let hudTimer = 0;

    const syncHudNow = () => {
      const nextSpec = getWaveSpec(wave + 1);
      setHud({
        gold,
        hp: throneHp,
        maxHp: CAMPAIGN_CONFIG.startHp,
        wave: Math.max(1, wave),
        endless: endlessMode,
        score,
        nextWaveIn:
          !waitingVictoryChoice && waveQueue.length === 0 && creeps.length === 0 && (endlessMode || wave < CAMPAIGN_WAVES)
            ? Math.ceil(interWaveTimer)
            : 0,
        nextWaveRoster: `Welle ${nextSpec.wave}: ${summarizeWaveQueue(nextSpec.queue)}`,
        nextWaveHint: nextSpec.hint,
        meteorCdSec: Math.ceil(meteorCd),
        iceNovaCdSec: Math.ceil(iceNovaCd),
        knightCdSec: Math.ceil(knightCd),
        towersSnapshot: towers.map(t => ({
          spotIdx: t.spotIdx,
          type: t.type,
          level: t.level,
          priority: t.priority,
          totalSpent: t.totalSpent,
          kills: t.kills,
        })),
      });
    };

    const startWave = (num: number) => {
      wave = num;
      const spec = getWaveSpec(num);
      waveQueue = spec.queue.slice();
      currentSpawnInterval = spec.spawnInterval;
      spawnTimer = 0.25;
      waveBanner = {
        text: `WELLE ${num}: ${spec.title}`,
        sub: spec.hint,
        life: spec.isBossWave ? 2.5 : 1.9,
        isBoss: spec.isBossWave,
      };
      if (spec.isBossWave) {
        sfxBossWarn();
        juice.addShake(7);
      }
      syncHudNow();
    };

    const spawnCreep = (kind: CreepKind) => {
      const base = getCreepStats(kind, wave);
      creeps.push({
        id: nextCreepId++,
        kind,
        x: smoothRoad[0].x,
        y: smoothRoad[0].y,
        facing: map.spawnPos.x < MAP_W / 2 ? 1 : -1,
        wpIndex: 1,
        hp: base.hp,
        maxHp: base.hp,
        speed: base.speed,
        armor: base.armor,
        magicResist: base.magicResist,
        mortarDodge: base.mortarDodge,
        slowResist: base.slowResist,
        slowTimer: 0,
        slowFactor: 0.48,
        freezeTimer: 0,
        sunderTimer: 0,
        healCd: 2.3 + Math.random() * 1.1,
        meleeCd: 0.55,
        hitFlash: 0,
        walkPhase: Math.random() * 6,
        reward: base.reward,
        damage: base.damage,
        r: base.r,
      });
    };

    const damageCreep = (
      c: Creep,
      rawDmg: number,
      damageType: 'physical' | 'magic' | 'explosive',
      options: {
        slowFactor?: number;
        freezeSec?: number;
        applySunder?: boolean;
        isCrit?: boolean;
        sourceSpotIdx?: number;
      } = {}
    ) => {
      if (c.hp <= 0) return;
      let mult = 1;
      let resisted = false;

      if (damageType === 'physical') {
        const effArmor = Math.max(0, c.armor - (c.sunderTimer > 0 ? 0.3 : 0));
        mult = 1 - effArmor;
        if (effArmor >= 0.35) resisted = true;
        // Pfeil-Türme & Ritter sind gezielte Jäger gegen ungeschützte Heiler & Sprinter!
        if (c.kind === 'shaman' || c.kind === 'runner') {
          mult *= 1.35;
        }
      } else if (damageType === 'magic') {
        mult = 1 - c.magicResist;
        if (c.magicResist >= 0.4) resisted = true;
      } else if (damageType === 'explosive') {
        if (c.mortarDodge > 0 && c.slowTimer <= 0 && c.freezeTimer <= 0) {
          mult = 1 - c.mortarDodge;
          resisted = true;
        }
      }

      const dmg = Math.max(1, Math.round(rawDmg * mult));
      c.hp -= dmg;
      c.hitFlash = 0.09;

      if (options.isCrit) {
        juice.addPopup(c.x, c.y - 22, `💥 ${dmg}!`, '#FEF08A', 12, 0.55);
      } else if (resisted && Math.random() < 0.25) {
        juice.addPopup(
          c.x,
          c.y - 18,
          damageType === 'magic' ? '🔮 RESIST' : damageType === 'explosive' ? '💨 AUSGEW.' : '🛡️ PANZER',
          '#CBD5E1',
          9.5,
          0.45
        );
      }

      if (options.applySunder && c.armor > 0) {
        const wasFresh = c.sunderTimer <= 0;
        c.sunderTimer = Math.max(c.sunderTimer, 4.2);
        if (wasFresh) {
          juice.addPopup(c.x, c.y - 22, '💥 RÜSTUNG GEBROCHEN!', '#FDBA74', 10.5, 0.7);
        }
      }
      if (options.slowFactor && options.slowFactor > 0) {
        c.slowTimer = Math.max(c.slowTimer, 2.4 * (1 - c.slowResist));
        c.slowFactor = Math.max(c.slowFactor, options.slowFactor);
      }
      if (options.freezeSec && options.freezeSec > 0) {
        c.freezeTimer = Math.max(c.freezeTimer, options.freezeSec * (1 - c.slowResist * 0.65));
      }
      // Dragon Enrage Sprint below 40% HP!
      if (c.kind === 'dragon' && !c.enraged && c.hp > 0 && c.hp <= c.maxHp * 0.4) {
        c.enraged = true;
        c.speed *= 1.3;
        juice.addWave(c.x, c.y, 62, '#F97316', 0.35, 3.5);
        juice.addPopup(c.x, c.y - 26, '🔥 DRACHEN-WUT!', '#FB923C', 13);
      }

      if (c.hp <= 0) {
        kills += 1;
        if (options.sourceSpotIdx !== undefined) {
          const killer = towers.find(t => t.spotIdx === options.sourceSpotIdx);
          if (killer) killer.kills += 1;
        }
        gold += c.reward;
        const basePts =
          c.kind === 'dragon' ? 520 : c.kind === 'orc' ? 105 : c.kind === 'shaman' ? 110 : c.kind === 'runner' ? 68 : 48;
        score += Math.round(basePts * totalMult);

        // Spawn spinning floating golden coin arcs on death!
        const coins = c.kind === 'dragon' ? 5 : c.kind === 'orc' || c.kind === 'shaman' ? 2 : 1;
        for (let ci = 0; ci < coins; ci += 1) {
          coinFloats.push({
            x: c.x + (Math.random() - 0.5) * 10,
            y: c.y - 6,
            vx: (Math.random() - 0.5) * 34,
            vy: -(48 + Math.random() * 34),
            life: 0.72,
            maxLife: 0.72,
            spin: Math.random() * Math.PI * 2,
          });
        }

        sfxExplosion(c.kind === 'dragon');
        if (c.kind === 'dragon') {
          juice.addHitStop(0.065);
          juice.addShake(16);
          juice.addFlash('#FEF08A', 0.28);
          juice.addWave(c.x, c.y, 108, '#FACC15', 0.52, 5);
          juice.burst(c.x, c.y, '#FACC15', { count: 38, speed: 245, shape: 'star', secondaryColor: '#FB7185' });
          juice.addPopup(c.x, c.y - 16, `🐉 DRACHE BESIEGT! +${c.reward}🪙`, '#FEF08A', 14, 1.2);
        } else {
          juice.burst(c.x, c.y, c.kind === 'shaman' ? '#C084FC' : c.kind === 'runner' ? '#F43F5E' : '#34D399', {
            count: 11,
            speed: 125,
            shape: 'star',
          });
          juice.addPopup(c.x, c.y - 12, `+${c.reward}🪙`, '#FEF08A', 11.5, 0.6);
        }
      }
    };

    actionsRef.current = {
      build: (spotIdx: number, type: TowerType) => {
        if (gameOver || waitingVictoryChoice) return;
        const meta = TOWER_META[type];
        if (gold < meta.cost || towers.some(t => t.spotIdx === spotIdx)) return;
        const spot = map.buildSpots[spotIdx];
        if (!spot) return;
        gold -= meta.cost;
        const defaultPriority: TargetPriority =
          type === 'arrow' ? 'healer' : type === 'ice' ? 'fastest' : type === 'bolt' ? 'strongest' : 'first';
        towers.push({
          spotIdx,
          x: spot.x,
          y: spot.y,
          type,
          level: 1,
          priority: defaultPriority,
          cooldown: 0,
          fireAnim: 0,
          totalSpent: meta.cost,
          kills: 0,
        });
        sfxPowerup();
        juice.addWave(spot.x, spot.y, 48, meta.color, 0.35, 3);
        juice.burst(spot.x, spot.y, meta.color, { count: 16, speed: 120, shape: 'star' });
        setSelectedSpot(null);
        syncHudNow();
      },
      upgrade: (spotIdx: number) => {
        if (gameOver || waitingVictoryChoice) return;
        const t = towers.find(item => item.spotIdx === spotIdx);
        if (!t || t.level >= 3) return;
        const upgCost = getTowerUpgradeCost(t.type, t.level);
        if (gold < upgCost) return;
        gold -= upgCost;
        t.level += 1;
        t.totalSpent += upgCost;
        sfxLevelUp();
        juice.addWave(t.x, t.y, 64, '#FACC15', 0.42, 4);
        juice.burst(t.x, t.y, '#FACC15', { count: 24, speed: 150, shape: 'star' });
        juice.addPopup(t.x, t.y - 28, t.level === 3 ? '👑 MEISTERTURM ★3!' : '★ STUFE 2!', '#FEF08A', 14);
        setSelectedSpot(null);
        syncHudNow();
      },
      togglePriority: (spotIdx: number) => {
        const t = towers.find(item => item.spotIdx === spotIdx);
        if (!t) return;
        const nextIdx = (PRIORITY_CYCLE.indexOf(t.priority) + 1) % PRIORITY_CYCLE.length;
        t.priority = PRIORITY_CYCLE[nextIdx];
        sfxCoin(1);
        syncHudNow();
      },
      sell: (spotIdx: number) => {
        if (gameOver || waitingVictoryChoice) return;
        const idx = towers.findIndex(item => item.spotIdx === spotIdx);
        if (idx === -1) return;
        const refund = Math.round(towers[idx].totalSpent * CAMPAIGN_CONFIG.sellRefundRatio);
        gold += refund;
        juice.burst(towers[idx].x, towers[idx].y, '#FACC15', { count: 12, speed: 110, shape: 'dot' });
        juice.addPopup(towers[idx].x, towers[idx].y - 16, `+${refund} 🪙`, '#FEF08A', 13);
        towers.splice(idx, 1);
        sfxCoin(1);
        setSelectedSpot(null);
        syncHudNow();
      },
      sendNextWave: () => {
        if (gameOver || waitingVictoryChoice || waveQueue.length > 0) return;
        if (!endlessMode && wave >= CAMPAIGN_WAVES) return;
        if (creeps.length === 0) {
          gold += CAMPAIGN_CONFIG.earlyCallGold;
          meteorCd = Math.max(0, meteorCd - CAMPAIGN_CONFIG.earlyCallCdReduction);
          iceNovaCd = Math.max(0, iceNovaCd - CAMPAIGN_CONFIG.earlyCallCdReduction);
          knightCd = Math.max(0, knightCd - CAMPAIGN_CONFIG.earlyCallCdReduction);
          sfxCoin(2);
          juice.addPopup(
            MAP_W - 96,
            48,
            `+${CAMPAIGN_CONFIG.earlyCallGold}🪙 · -${CAMPAIGN_CONFIG.earlyCallCdReduction}s ZAUBER`,
            '#FEF08A',
            12
          );
          startWave(wave + 1);
        }
      },
      castMeteor: (tx: number, ty: number) => {
        if (gameOver || waitingVictoryChoice || meteorCd > 0) return;
        meteorCd = METEOR_COOLDOWN;
        setMeteorAim(false);
        meteors.push({
          targetX: tx,
          targetY: ty,
          startX: tx + 135,
          startY: -70,
          progress: 0,
          damage: Math.round((130 + wave * 36) * Math.pow(1.13, Math.max(0, wave - 4))),
        });
        sfxMeteorStrike();
        syncHudNow();
      },
      castKnights: (tx: number, ty: number) => {
        if (gameOver || waitingVictoryChoice || knightCd > 0) return;
        knightCd = KNIGHT_COOLDOWN;
        setKnightAim(false);
        const snap = findNearestRoadPoint(smoothRoad, tx, ty);
        const kHp = Math.round(105 + Math.max(1, wave) * 42 * Math.pow(1.12, Math.max(0, wave - 4)));
        const kDmg = Math.round(16 + Math.max(1, wave) * 6);
        const offsets = [
          { dx: -11, dy: -4 },
          { dx: 11, dy: 4 },
        ];
        for (const off of offsets) {
          const kx = Math.max(24, Math.min(MAP_W - 24, snap.x + off.dx));
          const ky = Math.max(24, Math.min(MAP_H - 24, snap.y + off.dy));
          knights.push({
            id: nextKnightId++,
            x: kx,
            y: ky,
            homeX: kx,
            homeY: ky,
            hp: kHp,
            maxHp: kHp,
            damage: kDmg,
            attackCd: 0.25,
            swingAnim: 0,
            facing: off.dx < 0 ? 1 : -1,
            life: 14,
            maxLife: 14,
            engagedCreepId: null,
          });
        }
        sfxKnightHorn();
        juice.addWave(snap.x, snap.y, 46, '#FACC15', 0.42, 4);
        juice.burst(snap.x, snap.y, '#FEF08A', { count: 22, speed: 135, shape: 'star', secondaryColor: '#38BDF8' });
        juice.addPopup(snap.x, snap.y - 24, '🛡️ KÖNIGLICHE WACHE!', '#FEF08A', 13, 1.0);
        syncHudNow();
      },
      castIceNova: () => {
        if (gameOver || waitingVictoryChoice || iceNovaCd > 0) return;
        iceNovaCd = ICE_NOVA_COOLDOWN;
        sfxIceNova();
        juice.addHitStop(0.05);
        juice.addShake(8);
        juice.addFlash('#7DD3FC', 0.34);
        juice.addWave(MAP_W / 2, MAP_H / 2, 340, '#38BDF8', 0.65, 7);
        juice.addPopup(MAP_W / 2, MAP_H * 0.42, '❄️ EIS-NOVA! ALLE EINGEFROREN!', '#E0F2FE', 16, 1.25);
        const frostDmg = Math.round(32 + wave * 12);
        for (const c of creeps) {
          if (c.hp <= 0) continue;
          damageCreep(c, frostDmg, 'magic', { slowFactor: 0.52, freezeSec: 2.7 });
          juice.burst(c.x, c.y, '#BAE6FD', { count: 7, speed: 95, shape: 'shard' });
        }
        syncHudNow();
      },
      claimVictory: () => {
        if (gameOver) return;
        gameOver = true;
        const victoryBonus = Math.round((1600 + throneHp * 160) * totalMult);
        score += victoryBonus;
        sfxLevelUp();
        setVictoryPrompt(null);
        finishRef.current(score, `🏆 THRON GERETTET! ${map.name} · ${kills} Gegner`);
      },
      continueEndless: () => {
        endlessMode = true;
        waitingVictoryChoice = false;
        setVictoryPrompt(null);
        gold += 95;
        interWaveTimer = 4.2;
        sfxLevelUp();
        juice.addPopup(MAP_W / 2, MAP_H * 0.4, '🔥 ENDLOS-MODUS! +95 🪙', '#FEF08A', 17, 1.3);
        syncHudNow();
      },
    };

    const getCanvasCoords = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return {
        x: ((e.clientX - rect.left) / rect.width) * MAP_W,
        y: ((e.clientY - rect.top) / rect.height) * MAP_H,
      };
    };

    const onCanvasClick = (e: PointerEvent) => {
      const pos = getCanvasCoords(e);
      if (!pos) return;

      if (meteorAimRef.current) {
        actionsRef.current?.castMeteor(pos.x, pos.y);
        return;
      }
      if (knightAimRef.current) {
        actionsRef.current?.castKnights(pos.x, pos.y);
        return;
      }

      let hit: number | null = null;
      map.buildSpots.forEach((spot, idx) => {
        if (Math.hypot(pos.x - spot.x, pos.y - spot.y) <= 27) hit = idx;
      });
      setSelectedSpot(prev => (prev === hit ? null : hit));
    };

    const onPointerMove = (e: PointerEvent) => {
      hoverPos = getCanvasCoords(e);
    };
    const onPointerLeave = () => {
      hoverPos = null;
    };

    canvas.addEventListener('pointerdown', onCanvasClick);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      rafId = requestAnimationFrame(frame);
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (pausedRef.current || gameOver || waitingVictoryChoice) return;

      const frozen = juice.consumeHitStop(rawDt);
      const dt = frozen ? 0 : rawDt * (fastRef.current ? 1.85 : 1);

      if (!frozen) {
        if (waveBanner.life > 0) waveBanner.life = Math.max(0, waveBanner.life - rawDt);
        if (meteorCd > 0) meteorCd = Math.max(0, meteorCd - dt);
        if (iceNovaCd > 0) iceNovaCd = Math.max(0, iceNovaCd - dt);
        if (knightCd > 0) knightCd = Math.max(0, knightCd - dt);

        // Ambient motes, drifting clouds & forest birds
        for (const m of ambientMotes) {
          m.x += m.vx * rawDt + (map.theme === 'frost' ? Math.sin(ts / 650 + m.phase) * 9 * rawDt : 0);
          m.y += m.vy * rawDt;
          if (m.y < -12) {
            m.y = MAP_H + 12;
            m.x = Math.random() * MAP_W;
          }
          if (m.y > MAP_H + 12) {
            m.y = -12;
            m.x = Math.random() * MAP_W;
          }
          if (m.x < -12) m.x = MAP_W + 12;
          if (m.x > MAP_W + 12) m.x = -12;
        }
        for (const cl of clouds) {
          cl.x += cl.vx * rawDt;
          cl.y += cl.vy * rawDt;
          if (cl.x - cl.rx > MAP_W + 40) {
            cl.x = -cl.rx - 40;
            cl.y = 40 + Math.random() * (MAP_H - 120);
          }
        }
        for (const bd of birds) {
          bd.x += bd.vx * rawDt;
          bd.y += bd.vy * rawDt;
          if (bd.x > MAP_W + 80) {
            bd.x = -60 - Math.random() * 140;
            bd.y = 50 + Math.random() * 240;
          }
        }

        // Falling Meteors
        for (let i = meteors.length - 1; i >= 0; i -= 1) {
          const m = meteors[i];
          m.progress += rawDt * 3.4;
          const mx = m.startX + (m.targetX - m.startX) * Math.min(1, m.progress);
          const my = m.startY + (m.targetY - m.startY) * Math.min(1, m.progress);
          juice.emitOne({
            x: mx + (Math.random() - 0.5) * 10,
            y: my + (Math.random() - 0.5) * 10,
            vx: 30,
            vy: -40,
            life: 0.35,
            color: Math.random() < 0.5 ? '#FACC15' : '#FB923C',
            size: 6,
            shape: 'smoke',
          });
          if (m.progress >= 1) {
            meteors.splice(i, 1);
            juice.addHitStop(0.06);
            juice.addShake(16);
            juice.addFlash('#FB923C', 0.34);
            juice.addDecal(m.targetX, m.targetY, 46, '#0F172A', 7);
            juice.addWave(m.targetX, m.targetY, 102, '#FACC15', 0.45, 6);
            juice.addWave(m.targetX, m.targetY, 76, '#F43F5E', 0.35, 4);
            juice.burst(m.targetX, m.targetY, '#FB923C', {
              count: 34,
              speed: 240,
              size: 4.5,
              life: 0.65,
              shape: 'star',
              secondaryColor: '#FEF08A',
            });
            let hitCount = 0;
            for (const c of creeps) {
              if (c.hp > 0 && Math.hypot(c.x - m.targetX, c.y - m.targetY) <= 88) {
                hitCount += 1;
                damageCreep(c, m.damage, 'explosive', { applySunder: true });
              }
            }
            juice.addPopup(
              m.targetX,
              m.targetY - 22,
              hitCount > 0 ? `☄️ METEOR! (${hitCount}×)` : '☄️ METEOR-SCHLAG!',
              '#FEF08A',
              15,
              1.15
            );
          }
        }

        // Burning Magma Pools (Lv3 Mortar!)
        for (let i = magmaPools.length - 1; i >= 0; i -= 1) {
          const p = magmaPools[i];
          p.life -= dt;
          p.tickCd -= dt;
          if (p.tickCd <= 0) {
            p.tickCd = 0.45;
            for (const c of creeps) {
              if (c.hp > 0 && Math.hypot(c.x - p.x, c.y - p.y) <= p.r) {
                damageCreep(c, Math.round(p.dps * 0.45), 'explosive', {
                  applySunder: true,
                  sourceSpotIdx: p.sourceSpotIdx,
                });
              }
            }
          }
          if (Math.random() < 0.25) {
            juice.emitOne({
              x: p.x + (Math.random() - 0.5) * p.r * 1.4,
              y: p.y + (Math.random() - 0.5) * p.r * 0.9,
              vx: (Math.random() - 0.5) * 14,
              vy: -(24 + Math.random() * 24),
              life: 0.4,
              color: Math.random() < 0.5 ? '#FB923C' : '#FEF08A',
              size: 2.6,
              shape: 'dot',
            });
          }
          if (p.life <= 0) magmaPools.splice(i, 1);
        }

        // Update Royal Knights (road-blockers + melee slashes!)
        const engagedByKnight = new Map<number, RoyalKnight>();
        for (let i = knights.length - 1; i >= 0; i -= 1) {
          const k = knights[i];
          k.life -= dt;
          if (k.swingAnim > 0) k.swingAnim = Math.max(0, k.swingAnim - rawDt * 4.5);
          if (k.attackCd > 0) k.attackCd -= dt;

          if (k.life <= 0 || k.hp <= 0) {
            juice.burst(k.x, k.y, '#FACC15', { count: 10, speed: 95, shape: 'star' });
            knights.splice(i, 1);
            continue;
          }

          // Validate or pick an engagement target near the knight's road post
          let target = k.engagedCreepId !== null ? creeps.find(c => c.id === k.engagedCreepId && c.hp > 0) : undefined;
          if (!target || Math.hypot(target.x - k.homeX, target.y - k.homeY) > 48) {
            k.engagedCreepId = null;
            let bestTarget: Creep | undefined;
            let bestScore = -Infinity;
            for (const c of creeps) {
              if (c.hp <= 0) continue;
              const d = Math.hypot(c.x - k.homeX, c.y - k.homeY);
              if (d <= 44) {
                const alreadyClaimed = engagedByKnight.has(c.id) ? -100 : 0;
                const val = alreadyClaimed + c.wpIndex - d * 0.1;
                if (val > bestScore) {
                  bestScore = val;
                  bestTarget = c;
                }
              }
            }
            target = bestTarget;
            k.engagedCreepId = target ? target.id : null;
          }

          if (target) {
            engagedByKnight.set(target.id, k);
            const dx = target.x - k.x;
            const dy = target.y - k.y;
            const dist = Math.hypot(dx, dy);
            if (Math.abs(dx) > 0.5) k.facing = dx > 0 ? 1 : -1;

            // Step into melee range while staying near rally point
            if (dist > 15 && Math.hypot(k.x - k.homeX, k.y - k.homeY) < 26) {
              const step = Math.min(dist - 13, 86 * dt);
              k.x += (dx / (dist || 1)) * step;
              k.y += (dy / (dist || 1)) * step;
            }

            // Sword Slash!
            if (dist <= 26 && k.attackCd <= 0) {
              k.attackCd = 0.72;
              k.swingAnim = 1;
              sfxSwordSlash();
              damageCreep(target, k.damage, 'physical');
              juice.burst((k.x + target.x) / 2, (k.y + target.y) / 2, '#FEF08A', {
                count: 5,
                speed: 95,
                size: 2.2,
              });
            }
          } else {
            // Return smoothly to rally spot
            const hdx = k.homeX - k.x;
            const hdy = k.homeY - k.y;
            const hdist = Math.hypot(hdx, hdy);
            if (hdist > 1.5) {
              const step = Math.min(hdist, 72 * dt);
              k.x += (hdx / hdist) * step;
              k.y += (hdy / hdist) * step;
            }
          }
        }

        // Wave scheduling + Wave Clear Bonus
        if (waveQueue.length > 0) {
          spawnTimer -= dt;
          if (spawnTimer <= 0) {
            const next = waveQueue.shift()!;
            spawnCreep(next);
            spawnTimer = next === 'dragon' ? 1.3 : next === 'runner' ? currentSpawnInterval * 0.74 : currentSpawnInterval;
          }
        } else if (creeps.length === 0) {
          if (wave > 0 && waveClearedRewarded < wave) {
            waveClearedRewarded = wave;
            const bonus = getWaveClearBonus(wave);
            gold += bonus;
            score += Math.round((80 + wave * 35) * totalMult);
            sfxCoin(2);
            juice.addPopup(MAP_W / 2, 68, `✨ WELLE ${wave} GESCHAFFT! +${bonus} 🪙`, '#6EE7B7', 13, 1.15);
            syncHudNow();
          }
          if (!endlessMode && wave >= CAMPAIGN_WAVES) {
            waitingVictoryChoice = true;
            sfxLevelUp();
            const previewScore = score + Math.round((1600 + throneHp * 160) * totalMult);
            setVictoryPrompt({ score: previewScore, kills });
            syncHudNow();
            return;
          }
          interWaveTimer -= dt;
          if (interWaveTimer <= 0) {
            interWaveTimer = 6.0;
            startWave(wave + 1);
          }
        }

        // Move creeps + Shaman Healing Beams + Knight Melee Clash!
        for (let i = creeps.length - 1; i >= 0; i -= 1) {
          const c = creeps[i];
          if (c.hp <= 0) {
            creeps.splice(i, 1);
            continue;
          }
          if (c.slowTimer > 0) c.slowTimer = Math.max(0, c.slowTimer - dt);
          if (c.freezeTimer > 0) c.freezeTimer = Math.max(0, c.freezeTimer - dt);
          if (c.sunderTimer > 0) c.sunderTimer = Math.max(0, c.sunderTimer - dt);
          if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - rawDt);

          // Dark Shaman heals nearby wounded allies with visible Emerald Beams!
          if (c.kind === 'shaman' && c.freezeTimer <= 0) {
            c.healCd -= dt;
            if (c.healCd <= 0) {
              c.healCd = 2.9;
              let healedAny = false;
              for (const ally of creeps) {
                if (ally.hp > 0 && ally.hp < ally.maxHp && Math.hypot(ally.x - c.x, ally.y - c.y) <= 82) {
                  ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.16));
                  healedAny = true;
                  healBeams.push({
                    fromX: c.x,
                    fromY: c.y - 8,
                    toX: ally.x,
                    toY: ally.y - 6,
                    life: 0.42,
                    maxLife: 0.42,
                  });
                }
              }
              if (healedAny) {
                sfxHeal();
                juice.addWave(c.x, c.y, 82, '#34D399', 0.45, 3);
                juice.addPopup(c.x, c.y - 20, '+HEILUNG!', '#6EE7B7', 11.5, 0.75);
              }
            }
          }

          if (c.freezeTimer > 0) continue; // Frozen solid!

          // Engaged with a Royal Knight?
          const blocker = engagedByKnight.get(c.id);
          if (blocker && blocker.hp > 0 && Math.hypot(blocker.x - c.x, blocker.y - c.y) <= 28) {
            c.meleeCd -= dt;
            if (c.meleeCd <= 0) {
              c.meleeCd = 0.85;
              const counterDmg = Math.round((11 + Math.max(1, wave) * 3.8) * (c.kind === 'dragon' ? 1.55 : c.kind === 'orc' ? 1.25 : 1));
              blocker.hp -= counterDmg;
              juice.burst(blocker.x, blocker.y - 4, '#FB7185', { count: 4, speed: 75, size: 2 });
            }
            if (c.kind !== 'dragon') {
              c.walkPhase += dt * 4;
              continue; // Blocked in melee combat!
            }
          }

          // Subtle Shadow Runner speed wisps & Boss Dragon fire embers
          if (c.kind === 'runner' && Math.random() < 0.22) {
            juice.emitOne({
              x: c.x - c.facing * 8,
              y: c.y + (Math.random() - 0.5) * 6,
              vx: -c.facing * 24,
              vy: -6,
              life: 0.24,
              color: Math.random() < 0.5 ? '#A855F7' : '#F43F5E',
              size: 3.1,
              shape: 'dot',
            });
          } else if (c.kind === 'dragon' && Math.random() < (c.enraged ? 0.45 : 0.2)) {
            juice.emitOne({
              x: c.x + (Math.random() - 0.5) * 20,
              y: c.y - 6,
              vx: (Math.random() - 0.5) * 18,
              vy: -(22 + Math.random() * 20),
              life: 0.4,
              color: c.enraged ? '#EF4444' : '#FB923C',
              size: 3.2,
              shape: 'dot',
            });
          }

          c.walkPhase += dt * (c.slowTimer > 0 ? 5.5 : c.kind === 'runner' ? 14 : 10);

          const wp = smoothRoad[c.wpIndex];
          if (!wp) {
            creeps.splice(i, 1);
            throneHp = Math.max(0, throneHp - c.damage);
            sfxHit();
            juice.addShake(14);
            juice.addFlash('#F43F5E', 0.32);
            juice.addWave(map.thronePos.x, map.thronePos.y, 70, '#FB7185', 0.42, 4);
            juice.burst(map.thronePos.x, map.thronePos.y, '#FB7185', { count: 20, speed: 165, shape: 'shard' });
            juice.addPopup(map.thronePos.x, map.thronePos.y - 24, `-${c.damage} 👑`, '#FDA4AF', 16);
            if (throneHp <= 0) {
              gameOver = true;
              sfxGameOver();
              finishRef.current(score, `${map.name} · Welle ${wave} · ${kills} Gegner besiegt`);
              return;
            }
            continue;
          }

          const dx = wp.x - c.x;
          const dy = wp.y - c.y;
          const dist = Math.hypot(dx, dy);
          if (Math.abs(dx) > 0.6) c.facing = dx > 0 ? 1 : -1;
          const dragonBlockSlow = blocker && c.kind === 'dragon' ? 0.65 : 1;
          const move = c.speed * (c.slowTimer > 0 ? 1 - c.slowFactor : 1) * dragonBlockSlow * dt;
          if (dist <= move) {
            c.x = wp.x;
            c.y = wp.y;
            c.wpIndex += 1;
          } else {
            c.x += (dx / dist) * move;
            c.y += (dy / dist) * move;
          }
        }

        // Towers aim & fire (respecting 4 Target Priorities!)
        for (const t of towers) {
          if (t.fireAnim > 0) t.fireAnim = Math.max(0, t.fireAnim - dt * 5);
          if (t.cooldown > 0) t.cooldown -= dt;
          if (t.cooldown > 0) continue;

          const stats = getTowerCombatStats(t.type, t.level);
          const inRange = creeps.filter(c => c.hp > 0 && Math.hypot(c.x - t.x, c.y - t.y) <= stats.range);
          if (inRange.length === 0) continue;

          inRange.sort((a, b) => {
            if (t.priority === 'healer') {
              const ah = a.kind === 'shaman' ? 1 : 0;
              const bh = b.kind === 'shaman' ? 1 : 0;
              if (ah !== bh) return bh - ah;
            } else if (t.priority === 'strongest') {
              if (b.hp !== a.hp) return b.hp - a.hp;
            } else if (t.priority === 'fastest') {
              if (b.speed !== a.speed) return b.speed - a.speed;
            }
            return b.wpIndex - a.wpIndex;
          });
          const best = inRange[0];

          t.cooldown = stats.rate;
          t.fireAnim = 1;

          if (t.type === 'bolt') {
            sfxZap();
            const hitTargets: Creep[] = [best];
            let anchor = best;
            while (hitTargets.length < stats.chains) {
              let nextHop: Creep | null = null;
              let bestDist = 98;
              for (const c of creeps) {
                if (c.hp <= 0 || hitTargets.includes(c)) continue;
                const d = Math.hypot(c.x - anchor.x, c.y - anchor.y);
                if (d < bestDist) {
                  bestDist = d;
                  nextHop = c;
                }
              }
              if (!nextHop) break;
              hitTargets.push(nextHop);
              anchor = nextHop;
            }
            const pts = [{ x: t.x, y: t.y - 22 }, ...hitTargets.map(c => ({ x: c.x, y: c.y }))];
            arcs.push({ points: pts, life: 0.22, maxLife: 0.22 });
            hitTargets.forEach((target, idx) => {
              damageCreep(target, Math.round(stats.damage * (idx === 0 ? 1 : 0.72)), 'magic', {
                sourceSpotIdx: t.spotIdx,
              });
              juice.burst(target.x, target.y, '#FEF08A', { count: 5, speed: 95, size: 2.2 });
            });
          } else if (t.type === 'mortar') {
            sfxCannon();
            juice.burst(t.x, t.y - 20, '#FB923C', { count: 9, speed: 85, size: 3.8, shape: 'smoke' });
            const sx = t.x;
            const sy = t.y - 20;
            const d = Math.hypot(best.x - sx, best.y - sy);
            const dur = Math.max(0.34, Math.min(0.68, d / 240));
            projectiles.push({
              x: sx,
              y: sy,
              startX: sx,
              startY: sy,
              vx: 0,
              vy: 0,
              targetId: best.id,
              targetX: best.x,
              targetY: best.y,
              speed: 250,
              flightT: 0,
              flightDuration: dur,
              damage: stats.damage,
              kind: 'mortar',
              splashR: stats.splashR,
              slowFactor: 0,
              freezeSec: 0,
              napalmSec: stats.napalmSec,
              color: '#FB923C',
              sourceSpotIdx: t.spotIdx,
            });
          } else if (t.type === 'ice') {
            sfxFreeze();
            const dx = best.x - t.x;
            const dy = best.y - (t.y - 14);
            const len = Math.hypot(dx, dy) || 1;
            projectiles.push({
              x: t.x,
              y: t.y - 14,
              startX: t.x,
              startY: t.y - 14,
              vx: (dx / len) * 345,
              vy: (dy / len) * 345,
              targetId: best.id,
              targetX: best.x,
              targetY: best.y,
              speed: 345,
              flightT: 0,
              flightDuration: 1,
              damage: stats.damage,
              kind: 'ice',
              splashR: stats.splashR,
              slowFactor: stats.slowFactor,
              freezeSec: stats.freezeSec,
              napalmSec: 0,
              color: '#38BDF8',
              sourceSpotIdx: t.spotIdx,
            });
          } else {
            // Arrow Watchtower (Lv 3 Sniper Crits 2× + anti-healer hunter!)
            sfxLaser();
            const isCrit = stats.critChance > 0 && Math.random() < stats.critChance;
            const shotDmg = isCrit ? stats.damage * 2 : stats.damage;
            const dx = best.x - t.x;
            const dy = best.y - (t.y - 14);
            const len = Math.hypot(dx, dy) || 1;
            projectiles.push({
              x: t.x,
              y: t.y - 14,
              startX: t.x,
              startY: t.y - 14,
              vx: (dx / len) * 490,
              vy: (dy / len) * 490,
              targetId: best.id,
              targetX: best.x,
              targetY: best.y,
              speed: 490,
              flightT: 0,
              flightDuration: 1,
              damage: shotDmg,
              kind: 'arrow',
              splashR: 0,
              slowFactor: 0,
              freezeSec: 0,
              napalmSec: 0,
              isCrit,
              color: isCrit ? '#FACC15' : '#34D399',
              sourceSpotIdx: t.spotIdx,
            });
          }
        }

        // Move projectiles (Parabolic Mortar + Homing Ice & Arrow)
        for (let i = projectiles.length - 1; i >= 0; i -= 1) {
          const pr = projectiles[i];
          const target = creeps.find(c => c.id === pr.targetId && c.hp > 0);

          if (pr.kind === 'mortar') {
            if (target && pr.flightT < 0.38) {
              pr.targetX = target.x;
              pr.targetY = target.y;
            }
            pr.flightT += dt / pr.flightDuration;
            const tClamped = Math.min(1, pr.flightT);
            pr.x = pr.startX + (pr.targetX - pr.startX) * tClamped;
            pr.y = pr.startY + (pr.targetY - pr.startY) * tClamped;

            // Fiery ember trail in mid-air
            const distTotal = Math.hypot(pr.targetX - pr.startX, pr.targetY - pr.startY);
            const arcH = Math.sin(tClamped * Math.PI) * Math.min(68, 30 + distTotal * 0.24);
            if (Math.random() < 0.55) {
              juice.emitOne({
                x: pr.x,
                y: pr.y - arcH,
                vx: (Math.random() - 0.5) * 16,
                vy: -12,
                life: 0.26,
                color: Math.random() < 0.5 ? '#FB923C' : '#94A3B8',
                size: 3.4,
                shape: 'smoke',
              });
            }

            if (pr.flightT >= 1) {
              projectiles.splice(i, 1);
              sfxExplosion(false);
              juice.addShake(5);
              juice.addDecal(pr.targetX, pr.targetY, 24, '#0F172A', 3.5);
              juice.addWave(pr.targetX, pr.targetY, pr.splashR, '#FB923C', 0.34, 4);
              juice.burst(pr.targetX, pr.targetY, '#FB923C', {
                count: 16,
                speed: 155,
                shape: 'star',
                secondaryColor: '#FEF08A',
              });
              for (const c of creeps) {
                if (c.hp > 0 && Math.hypot(c.x - pr.targetX, c.y - pr.targetY) <= pr.splashR) {
                  damageCreep(c, pr.damage, 'explosive', {
                    applySunder: true,
                    sourceSpotIdx: pr.sourceSpotIdx,
                  });
                }
              }
              if (pr.napalmSec > 0) {
                magmaPools.push({
                  x: pr.targetX,
                  y: pr.targetY,
                  r: pr.splashR * 0.72,
                  life: pr.napalmSec,
                  maxLife: pr.napalmSec,
                  tickCd: 0.4,
                  dps: 28,
                  sourceSpotIdx: pr.sourceSpotIdx,
                });
              }
            }
            continue;
          }

          if (target) {
            pr.targetX = target.x;
            pr.targetY = target.y;
          } else if (pr.kind === 'arrow') {
            projectiles.splice(i, 1);
            continue;
          }

          const dx = pr.targetX - pr.x;
          const dy = pr.targetY - pr.y;
          const dist = Math.hypot(dx, dy);
          pr.vx = (dx / (dist || 1)) * pr.speed;
          pr.vy = (dy / (dist || 1)) * pr.speed;

          if (dist <= pr.speed * dt + (target ? target.r : 10)) {
            projectiles.splice(i, 1);
            if (pr.kind === 'ice') {
              juice.addWave(pr.targetX, pr.targetY, pr.splashR, '#38BDF8', 0.34, 3);
              juice.burst(pr.targetX, pr.targetY, '#7DD3FC', { count: 12, speed: 120, shape: 'shard' });
              for (const c of creeps) {
                if (c.hp > 0 && Math.hypot(c.x - pr.targetX, c.y - pr.targetY) <= pr.splashR) {
                  damageCreep(c, pr.damage, 'magic', {
                    slowFactor: pr.slowFactor,
                    freezeSec: pr.freezeSec,
                    sourceSpotIdx: pr.sourceSpotIdx,
                  });
                }
              }
            } else if (target) {
              damageCreep(target, pr.damage, 'physical', {
                isCrit: pr.isCrit,
                sourceSpotIdx: pr.sourceSpotIdx,
              });
              juice.burst(target.x, target.y, pr.isCrit ? '#FEF08A' : '#6EE7B7', {
                count: pr.isCrit ? 9 : 4,
                speed: 95,
                size: 2.3,
              });
            }
          } else {
            pr.x += pr.vx * dt;
            pr.y += pr.vy * dt;
          }
        }

        // Update transient FX arrays
        for (let i = arcs.length - 1; i >= 0; i -= 1) {
          arcs[i].life -= dt;
          if (arcs[i].life <= 0) arcs.splice(i, 1);
        }
        for (let i = healBeams.length - 1; i >= 0; i -= 1) {
          healBeams[i].life -= rawDt;
          if (healBeams[i].life <= 0) healBeams.splice(i, 1);
        }
        for (let i = coinFloats.length - 1; i >= 0; i -= 1) {
          const cf = coinFloats[i];
          cf.life -= rawDt;
          cf.x += cf.vx * rawDt;
          cf.y += cf.vy * rawDt;
          cf.vy += 125 * rawDt; // gravity hop!
          cf.spin += rawDt * 14;
          if (cf.life <= 0) coinFloats.splice(i, 1);
        }

        // Damaged Throne Warning Smoke when HP <= 3!
        if (throneHp <= 3 && Math.random() < 0.16) {
          juice.emitOne({
            x: map.thronePos.x + (Math.random() - 0.5) * 26,
            y: map.thronePos.y - 12,
            vx: (Math.random() - 0.5) * 14,
            vy: -(20 + Math.random() * 18),
            life: 0.75,
            color: Math.random() < 0.35 ? '#F97316' : '#334155',
            size: 5,
            shape: 'smoke',
          });
        }

        juice.update(rawDt);

        hudTimer += rawDt;
        if (hudTimer >= 0.13) {
          hudTimer = 0;
          syncHudNow();
        }
      }

      // ==================== RENDER ====================
      ctx.save();
      ctx.scale(dpr, dpr);
      if (juice.shake > 0) {
        ctx.translate((Math.random() - 0.5) * juice.shake, (Math.random() - 0.5) * juice.shake);
      }

      // 1. Blit Painter-Grade Pre-Rendered Illustrated Map (< 0.2ms!)
      ctx.drawImage(mapOffscreen, 0, 0, MAP_W, MAP_H);

      // 2. Animated River Flow / Molten Lava Pulse / Glacial Ice Shimmer!
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle =
        map.theme === 'volcano'
          ? 'rgba(254, 240, 138, 0.56)'
          : map.theme === 'frost'
            ? 'rgba(240, 249, 255, 0.62)'
            : 'rgba(224, 242, 254, 0.52)';
      ctx.lineWidth = map.theme === 'volcano' ? 4.2 : map.theme === 'frost' ? 3.5 : 3;
      ctx.setLineDash(map.theme === 'frost' ? [12, 26] : [8, 22]);
      ctx.lineDashOffset = -ts / (map.theme === 'volcano' ? 52 : map.theme === 'frost' ? 68 : 28);
      ctx.beginPath();
      map.riverPoints.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.restore();

      // 3. Scorch Decals & Sizzling Lv3 Mortar Magma Pools
      juice.renderDecals(ctx);
      for (const p of magmaPools) {
        const alpha = Math.min(1, p.life / 0.8);
        const pulse = 1 + Math.sin(ts / 90 + p.x) * 0.07;
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        const mg = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r * pulse);
        mg.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
        mg.addColorStop(0.5, 'rgba(249, 115, 22, 0.55)');
        mg.addColorStop(1, 'rgba(185, 28, 28, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Flickering Braziers / Torches (Warm Gold in Emerald/Volcano, Arcane Cyan in Frost!)
      for (const tc of map.torches) {
        const fl = 0.8 + 0.25 * Math.sin(ts / 95 + tc.x);
        const tg = ctx.createRadialGradient(tc.x, tc.y, 2, tc.x, tc.y, 21 * fl);
        if (map.theme === 'frost') {
          tg.addColorStop(0, 'rgba(125, 211, 252, 0.68)');
          tg.addColorStop(1, 'rgba(56, 189, 248, 0)');
        } else {
          tg.addColorStop(0, 'rgba(251, 191, 36, 0.64)');
          tg.addColorStop(1, 'rgba(251, 146, 60, 0)');
        }
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(tc.x, tc.y, 21 * fl, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = map.theme === 'frost' ? '#E0F2FE' : '#FEF08A';
        ctx.beginPath();
        ctx.arc(tc.x, tc.y, 2.8 * fl, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Swirling Enemy Spawn Portal + Imminent Wave Pulse Ring!
      const portalPrimary = map.theme === 'frost' ? '#38BDF8' : '#F472B6';
      const portalSecondary = map.theme === 'frost' ? '#6366F1' : '#9333EA';
      drawMagicPortal(ctx, map.spawnPos.x, map.spawnPos.y, 22, portalPrimary, portalSecondary, ts);
      if (waveQueue.length === 0 && creeps.length === 0 && interWaveTimer > 0 && (endlessMode || wave < CAMPAIGN_WAVES)) {
        const pRing = 24 + ((ts / 14) % 18);
        const pAlpha = Math.max(0, 1 - (pRing - 24) / 18) * 0.72;
        ctx.save();
        ctx.strokeStyle = `rgba(250, 204, 21, ${pAlpha})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(map.spawnPos.x, map.spawnPos.y, pRing, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 6. Radiant Golden Word Throne + Waving Citadel Banners + Danger Pulse
      const bannerColor = map.theme === 'frost' ? '#0284C7' : map.theme === 'volcano' ? '#B91C1C' : '#DC2626';
      drawWavingBanner(ctx, map.thronePos.x - 42, map.thronePos.y - 34, bannerColor, '#FACC15', ts, 0);
      drawWavingBanner(ctx, map.thronePos.x + 42, map.thronePos.y - 34, bannerColor, '#FACC15', ts, 1.8);

      ctx.save();
      ctx.translate(map.thronePos.x, map.thronePos.y);
      const tPulse = 1 + Math.sin(ts / (throneHp <= 3 ? 130 : 280)) * 0.09;
      const tg = ctx.createRadialGradient(0, 0, 8, 0, 0, 48 * tPulse);
      if (throneHp <= 3) {
        tg.addColorStop(0, 'rgba(244, 63, 94, 0.56)');
        tg.addColorStop(0.65, 'rgba(239, 68, 68, 0.16)');
        tg.addColorStop(1, 'rgba(239, 68, 68, 0)');
      } else {
        tg.addColorStop(0, 'rgba(250, 204, 21, 0.52)');
        tg.addColorStop(0.65, 'rgba(250, 204, 21, 0.14)');
        tg.addColorStop(1, 'rgba(250, 204, 21, 0)');
      }
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(0, 0, 48 * tPulse, 0, Math.PI * 2);
      ctx.fill();
      if (isSpriteReady(throneImg)) ctx.drawImage(throneImg, -33, -36, 66, 66);
      ctx.restore();

      // 7. Build Spots & 4 Full 3D-Sprite Towers with Lv1/Lv2/Lv3 Evolution & Next-Level Range Ring!
      map.buildSpots.forEach((spot, idx) => {
        const built = towers.find(t => t.spotIdx === idx);
        const isSel = selectedSpotRef.current === idx && !meteorAimRef.current && !knightAimRef.current;

        if (isSel) {
          const r = built ? getTowerCombatStats(built.type, built.level).range : 100;
          const rg = ctx.createRadialGradient(spot.x, spot.y, r * 0.25, spot.x, spot.y, r);
          rg.addColorStop(0, built ? 'rgba(129, 140, 248, 0.06)' : 'rgba(250, 204, 21, 0.04)');
          rg.addColorStop(1, built ? 'rgba(129, 140, 248, 0.22)' : 'rgba(250, 204, 21, 0.16)');
          ctx.fillStyle = rg;
          ctx.strokeStyle = built ? 'rgba(199, 210, 254, 0.85)' : 'rgba(250, 204, 21, 0.65)';
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.arc(spot.x, spot.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Next-Level Range Preview Dashed Gold Ring!
          if (built && built.level < 3) {
            const nextR = getTowerCombatStats(built.type, built.level + 1).range;
            ctx.save();
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.62)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.arc(spot.x, spot.y, nextR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }

        if (!built) {
          ctx.save();
          ctx.fillStyle = isSel ? 'rgba(250, 204, 21, 0.36)' : 'rgba(15, 23, 42, 0.45)';
          ctx.strokeStyle = isSel ? '#FACC15' : 'rgba(254, 240, 138, 0.58)';
          ctx.lineWidth = isSel ? 2.6 : 1.6;
          ctx.beginPath();
          ctx.arc(spot.x, spot.y, 17, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isSel ? '#FEF08A' : '#FFFFFF';
          ctx.font = '900 18px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+', spot.x, spot.y + 1);
          ctx.restore();
        } else {
          drawTowerWithEvolution(ctx, built, towerImgs[built.type], isSel, ts);
        }
      });

      // 8. Royal Knights (Road Blockers!)
      for (const k of knights) {
        drawRoyalKnight(ctx, k, ts);
      }

      // 9. 3D Sprite Creeps (ALL 5 unique 3D sprites: Goblin, Shadow Wolf Runner, Armored Orc, Healer Shaman, Boss Dragon!)
      for (const c of creeps) {
        if (c.hp <= 0) continue;
        const bob = c.freezeTimer > 0 ? 0 : Math.abs(Math.sin(c.walkPhase)) * (c.kind === 'dragon' ? 5 : 3.6);
        ctx.save();
        ctx.translate(c.x, c.y);

        // Ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.44)';
        ctx.beginPath();
        ctx.ellipse(0, c.r * 0.65, c.r * 0.94, c.r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();

        // Special Enemy Auras
        if (c.kind === 'dragon') {
          const da = ctx.createRadialGradient(0, -bob, 6, 0, -bob, c.r * 1.9);
          da.addColorStop(0, c.enraged ? 'rgba(239, 68, 68, 0.78)' : 'rgba(249, 115, 22, 0.52)');
          da.addColorStop(1, 'rgba(249, 115, 22, 0)');
          ctx.fillStyle = da;
          ctx.beginPath();
          ctx.arc(0, -bob, c.r * 1.9, 0, Math.PI * 2);
          ctx.fill();
        } else if (c.kind === 'runner') {
          // Dark violet-crimson shadow speed aura
          const ra = ctx.createRadialGradient(0, -bob, 2, 0, -bob, c.r * 1.6);
          ra.addColorStop(0, 'rgba(168, 85, 247, 0.55)');
          ra.addColorStop(0.6, 'rgba(244, 63, 94, 0.25)');
          ra.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = ra;
          ctx.beginPath();
          ctx.arc(0, -bob, c.r * 1.6, 0, Math.PI * 2);
          ctx.fill();
        } else if (c.kind === 'shaman') {
          ctx.strokeStyle = 'rgba(192, 132, 252, 0.7)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(0, -bob, c.r * 1.25 + Math.sin(ts / 180) * 2, 0, Math.PI * 2);
          ctx.stroke();
        }

        const spr =
          c.kind === 'dragon'
            ? dragonImg
            : c.kind === 'orc'
              ? orcImg
              : c.kind === 'shaman'
                ? shamanImg
                : c.kind === 'runner'
                  ? runnerImg
                  : goblinImg;
        const sz =
          c.kind === 'dragon'
            ? 62
            : c.kind === 'orc'
              ? 42
              : c.kind === 'shaman'
                ? 40
                : c.kind === 'runner'
                  ? 38
                  : 36;

        // Shadow Runner faint motion afterimage
        if (c.kind === 'runner' && c.freezeTimer <= 0 && isSpriteReady(spr)) {
          ctx.save();
          ctx.globalAlpha = 0.26;
          ctx.translate(-c.facing * 7, -bob - 3);
          ctx.scale(c.facing, 1);
          ctx.drawImage(spr, -sz / 2, -sz / 2, sz, sz);
          ctx.restore();
        }

        ctx.save();
        ctx.translate(0, -bob - 3);
        ctx.scale(c.facing, 1);
        if (isSpriteReady(spr)) ctx.drawImage(spr, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();

        // Ice Cube Freeze Overlay OR Frost Chill Ring
        if (c.freezeTimer > 0) {
          ctx.fillStyle = 'rgba(125, 211, 252, 0.44)';
          ctx.strokeStyle = '#E0F2FE';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.roundRect(-c.r * 1.05, -c.r * 1.15, c.r * 2.1, c.r * 2.1, 6);
          ctx.fill();
          ctx.stroke();
        } else if (c.slowTimer > 0) {
          ctx.strokeStyle = '#7DD3FC';
          ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, -bob, c.r * 1.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        if (c.hitFlash > 0) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.beginPath();
          ctx.arc(0, -bob, c.r * 0.95, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Crisp HP Bar + Armor / Magic-Ward Badges
        const bw = c.kind === 'dragon' ? 52 : 30;
        const pct = Math.max(0, c.hp / c.maxHp);
        const barY = c.y - (c.kind === 'dragon' ? 37 : 26);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
        ctx.beginPath();
        ctx.roundRect(c.x - bw / 2, barY, bw, 5, 3);
        ctx.fill();
        ctx.fillStyle = pct > 0.5 ? '#34D399' : pct > 0.25 ? '#FACC15' : '#FB7185';
        ctx.beginPath();
        ctx.roundRect(c.x - bw / 2, barY, bw * pct, 5, 3);
        ctx.fill();
        if (c.armor >= 0.25) {
          ctx.fillStyle = c.sunderTimer > 0 ? '#FB923C' : '#CBD5E1';
          ctx.strokeStyle = c.sunderTimer > 0 ? '#7C2D12' : '#0F172A';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(c.x - bw / 2 - 5, barY + 2.5, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        if (c.magicResist >= 0.25) {
          ctx.fillStyle = '#C084FC';
          ctx.strokeStyle = '#3B0764';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(c.x + bw / 2 + 5, barY + 2.5, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // 10. Shaman Emerald Healing Beams
      for (const hb of healBeams) {
        const a = Math.max(0, hb.life / hb.maxLife);
        const mx = (hb.fromX + hb.toX) / 2;
        const my = (hb.fromY + hb.toY) / 2 - 18;
        ctx.save();
        ctx.globalAlpha = a * 0.9;
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#34D399';
        ctx.shadowColor = '#10B981';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(hb.fromX, hb.fromY);
        ctx.quadraticCurveTo(mx, my, hb.toX, hb.toY);
        ctx.stroke();
        ctx.strokeStyle = '#ECFDF5';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }

      // 11. Projectiles (Parabolic Arcing Mortar Shells + Shadow + Reticle, Frost Orbs, Crit/Emerald Arrows)
      for (const pr of projectiles) {
        ctx.save();
        if (pr.kind === 'mortar') {
          const tC = Math.min(1, pr.flightT);
          const distTotal = Math.hypot(pr.targetX - pr.startX, pr.targetY - pr.startY);
          const arcH = Math.sin(tC * Math.PI) * Math.min(68, 30 + distTotal * 0.24);
          const shellScale = 1 + Math.sin(tC * Math.PI) * 0.36;

          // Pulsing target impact ring on the ground
          ctx.strokeStyle = `rgba(251, 146, 60, ${0.35 + tC * 0.45})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(pr.targetX, pr.targetY, 10 + (1 - tC) * 14, 0, Math.PI * 2);
          ctx.stroke();

          // Dark ground shadow moving under the high-arcing bomb
          ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
          ctx.beginPath();
          ctx.ellipse(pr.x, pr.y + 2, 6 * (1 - Math.sin(tC * Math.PI) * 0.25), 3.2, 0, 0, Math.PI * 2);
          ctx.fill();

          // Molten Iron Cannonball high in the air!
          const sy = pr.y - arcH;
          ctx.fillStyle = '#1C1917';
          ctx.strokeStyle = '#FB923C';
          ctx.shadowColor = '#F97316';
          ctx.shadowBlur = 14;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(pr.x, sy, 6.8 * shellScale, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(pr.x - 2, sy - 2, 2.6 * shellScale, 0, Math.PI * 2);
          ctx.fill();
        } else if (pr.kind === 'arrow') {
          const ang = Math.atan2(pr.vy, pr.vx);
          ctx.translate(pr.x, pr.y);
          ctx.rotate(ang);
          ctx.strokeStyle = pr.isCrit ? '#FDE047' : '#6EE7B7';
          ctx.shadowColor = pr.isCrit ? '#FACC15' : '#34D399';
          ctx.shadowBlur = pr.isCrit ? 12 : 8;
          ctx.lineWidth = pr.isCrit ? 3.2 : 2.5;
          ctx.beginPath();
          ctx.moveTo(-10, 0);
          ctx.lineTo(7, 0);
          ctx.stroke();
          ctx.fillStyle = pr.isCrit ? '#FFFFFF' : '#FEF08A';
          ctx.beginPath();
          ctx.moveTo(10, 0);
          ctx.lineTo(3, -3.6);
          ctx.lineTo(3, 3.6);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = '#BAE6FD';
          ctx.shadowColor = '#38BDF8';
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 6.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(pr.x - 1.5, pr.y - 1.5, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 12. Forked Chain Lightning Bolts
      for (const arc of arcs) {
        const a = Math.max(0, arc.life / arc.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#FACC15';
        ctx.shadowColor = '#FACC15';
        ctx.shadowBlur = 16;
        ctx.lineWidth = 5;
        ctx.beginPath();
        for (let k = 0; k < arc.points.length - 1; k += 1) {
          drawJaggedLine(ctx, arc.points[k].x, arc.points[k].y, arc.points[k + 1].x, arc.points[k + 1].y);
        }
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // 13. Blazing Falling Meteors
      for (const m of meteors) {
        const mx = m.startX + (m.targetX - m.startX) * Math.min(1, m.progress);
        const my = m.startY + (m.targetY - m.startY) * Math.min(1, m.progress);
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.88)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(m.targetX, m.targetY, 18 + (1 - m.progress) * 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalCompositeOperation = 'lighter';
        const fg = ctx.createRadialGradient(mx, my, 3, mx, my, 24);
        fg.addColorStop(0, '#FFFFFF');
        fg.addColorStop(0.4, '#FACC15');
        fg.addColorStop(0.8, '#EA580C');
        fg.addColorStop(1, 'rgba(234, 88, 12, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(mx, my, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 14. Spinning Floating Gold Coins!
      for (const cf of coinFloats) {
        const alpha = Math.min(1, cf.life / 0.25);
        const widthScale = Math.max(0.25, Math.abs(Math.cos(cf.spin)));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(cf.x, cf.y);
        ctx.scale(widthScale, 1);
        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FEF9C3';
        ctx.beginPath();
        ctx.arc(-1, -1, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 15. Living World Atmosphere: Drifting Cloud Shadows, Soaring Forest Birds & Biome Weather Motes!
      if (map.theme !== 'volcano') {
        ctx.save();
        for (const cl of clouds) {
          const cg = ctx.createRadialGradient(cl.x, cl.y, 10, cl.x, cl.y, cl.rx);
          cg.addColorStop(0, map.theme === 'frost' ? 'rgba(15, 23, 42, 0.09)' : 'rgba(15, 23, 42, 0.11)');
          cg.addColorStop(1, 'rgba(15, 23, 42, 0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.ellipse(cl.x, cl.y, cl.rx, cl.ry, -0.18, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (birds.length > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        for (const bd of birds) {
          const flap = Math.sin(ts / 140 + bd.phase) * 3.2;
          ctx.beginPath();
          ctx.moveTo(bd.x - 6, bd.y - flap);
          ctx.quadraticCurveTo(bd.x - 2, bd.y - 3, bd.x, bd.y);
          ctx.quadraticCurveTo(bd.x + 2, bd.y - 3, bd.x + 6, bd.y - flap);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      if (map.theme !== 'frost') ctx.globalCompositeOperation = 'lighter';
      for (const m of ambientMotes) {
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(ts / 420 + m.phase));
        ctx.fillStyle =
          map.theme === 'volcano'
            ? `rgba(251, 146, 60, ${tw * 0.78})`
            : map.theme === 'frost'
              ? `rgba(240, 249, 255, ${0.45 + tw * 0.45})`
              : `rgba(254, 240, 138, ${tw * 0.58})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 16. Interactive Spell Target Reticle (Meteor Blast Radius OR Snapped Royal Knight Pair!)
      if (meteorAimRef.current) {
        ctx.save();
        ctx.strokeStyle = `rgba(251, 146, 60, ${0.55 + 0.35 * Math.sin(ts / 120)})`;
        ctx.lineWidth = 5;
        ctx.strokeRect(3, 3, MAP_W - 6, MAP_H - 6);
        if (hoverPos) {
          ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
          ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.arc(hoverPos.x, hoverPos.y, 88, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      } else if (knightAimRef.current) {
        ctx.save();
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.58 + 0.32 * Math.sin(ts / 120)})`;
        ctx.lineWidth = 5;
        ctx.strokeRect(3, 3, MAP_W - 6, MAP_H - 6);
        if (hoverPos) {
          const snap = findNearestRoadPoint(smoothRoad, hoverPos.x, hoverPos.y);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(snap.x, snap.y, 26, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#FEF08A';
          ctx.font = '900 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('🛡️ 2× WACHE', snap.x, snap.y - 32);
        }
        ctx.restore();
      }

      juice.renderWorld(ctx);

      // 17. Live Top-Canvas Boss Dragon Health Bar!
      const liveDragons = creeps.filter(c => c.kind === 'dragon' && c.hp > 0);
      drawBossHpBar(ctx, liveDragons, ts);

      // 18. Wave / Boss Tactical Announcement Banner
      if (waveBanner.life > 0) {
        const alpha = Math.min(1, waveBanner.life * 1.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = waveBanner.isBoss ? 'rgba(153, 27, 27, 0.92)' : 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(0, MAP_H * 0.36 - 30, MAP_W, 60);
        ctx.strokeStyle = waveBanner.isBoss ? '#FACC15' : '#A855F7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, MAP_H * 0.36 - 30);
        ctx.lineTo(MAP_W, MAP_H * 0.36 - 30);
        ctx.moveTo(0, MAP_H * 0.36 + 30);
        ctx.lineTo(MAP_W, MAP_H * 0.36 + 30);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 15.5px system-ui, sans-serif';
        ctx.fillStyle = '#FEF08A';
        ctx.fillText(waveBanner.text, MAP_W / 2, MAP_H * 0.36 - 9);
        ctx.font = '700 11.5px system-ui, sans-serif';
        ctx.fillStyle = '#E2E8F0';
        ctx.fillText(waveBanner.sub, MAP_W / 2, MAP_H * 0.36 + 13);
        ctx.restore();
      }

      juice.renderScreenFlash(ctx, MAP_W, MAP_H);
      ctx.restore();
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onCanvasClick);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [started, mapId]);

  /* =========================================================================
   * PRE-GAME 3-MAP SELECTOR & TAKTIK-KODEX (1 knackige Master-Kampagne!)
   * ========================================================================= */
  if (!started) {
    return (
      <div
        style={{
          width: '100%',
          maxWidth: '430px',
          margin: '0 auto',
          padding: '1.15rem',
          borderRadius: '26px',
          background: 'linear-gradient(155deg, #17153B 0%, #312E81 52%, #4C1D95 100%)',
          border: '2px solid rgba(167, 139, 250, 0.55)',
          boxShadow: '0 18px 40px rgba(15, 23, 42, 0.5)',
          color: '#FFFFFF',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.8rem',
        }}
      >
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.22rem' }}>
          <img
            src="/vocab-game/word-throne.png"
            alt=""
            style={{ width: '56px', height: '56px', objectFit: 'contain', filter: 'drop-shadow(0 6px 14px rgba(250,204,21,0.5))' }}
          />
          <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.08em', color: '#FEF08A' }}>
            THRON-VERTEIDIGER DELUXE · TAKTIK-KAMPAGNE
          </div>
          <h3 style={{ margin: 0, fontSize: '1.16rem', fontWeight: 900 }}>Schlachtfeld wählen</h3>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#C4B5FD' }}>
            12 knallharte Wellen + Endlos · 8 👑 · 4 Türme · 3 Heldenzauber
          </div>
        </div>

        {/* 3 Fantasy Maps */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          {(['emerald', 'volcano', 'frost'] as const).map(id => {
            const m = THRONE_MAPS[id];
            const active = mapId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMapId(id)}
                style={{
                  padding: '0.68rem 0.85rem',
                  borderRadius: '16px',
                  border: active ? `2px solid ${m.badgeColor}` : '1.5px solid rgba(255,255,255,0.16)',
                  background: active ? MAP_CARD_GRADIENT[id] : 'rgba(15, 23, 42, 0.45)',
                  boxShadow: active ? `0 0 18px ${m.badgeColor}38` : 'none',
                  color: '#FFFFFF',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.68rem',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <span style={{ fontSize: '25px' }}>{m.emoji}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '13.5px', fontWeight: 900 }}>{m.name}</div>
                  <div style={{ fontSize: '10.8px', fontWeight: 700, color: '#CBD5E1' }}>{m.subtitle}</div>
                </div>
                {active && (
                  <span style={{ padding: '2px 8px', borderRadius: 99, background: m.badgeColor, color: '#0F172A', fontSize: '10px', fontWeight: 900 }}>
                    AKTIV
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Taktik-Kodex: Counter-System & 3 Heldenzauber */}
        <div
          style={{
            padding: '0.65rem 0.78rem',
            borderRadius: '16px',
            background: 'rgba(15, 23, 42, 0.56)',
            border: '1px solid rgba(250, 204, 21, 0.32)',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '0.4rem',
            fontSize: '10.3px',
            fontWeight: 800,
          }}
        >
          <div style={{ color: '#FDE68A' }}>👹 Panzer-Orks → ⚡ Blitz & 🔥 Mörser</div>
          <div style={{ color: '#6EE7B7' }}>🧙 Heiler (Magieschild) → 🏹 Pfeil</div>
          <div style={{ color: '#7DD3FC' }}>🐺 Schatten-Wölfe → ❄️ Eis-Turm</div>
          <div style={{ color: '#FDA4AF' }}>🛡️ Ritter-Wache blockt auf der Straße!</div>
        </div>

        <button
          type="button"
          onClick={() => setStarted(true)}
          style={{
            height: '48px',
            borderRadius: '16px',
            border: '1px solid rgba(255,255,255,0.35)',
            background: 'linear-gradient(180deg, #34D399, #10B981)',
            color: '#022C22',
            fontSize: '15px',
            fontWeight: 900,
            fontFamily: 'inherit',
            cursor: 'pointer',
            boxShadow: '0 5px 0 #047857',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.45rem',
          }}
        >
          <Play size={17} fill="currentColor" /> SCHLACHT STARTEN!
        </button>
      </div>
    );
  }

  const activeTower =
    selectedSpot !== null ? hud.towersSnapshot.find(t => t.spotIdx === selectedSpot) || null : null;
  const activeTowerStats = activeTower ? getTowerCombatStats(activeTower.type, activeTower.level) : null;
  const upgradeCost = activeTower ? getTowerUpgradeCost(activeTower.type, activeTower.level) : 0;
  const meteorReady = hud.meteorCdSec <= 0;
  const knightReady = hud.knightCdSec <= 0;
  const iceNovaReady = hud.iceNovaCdSec <= 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.48rem', alignItems: 'center', width: '100%' }}>
      {/* Top Defense HUD */}
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.35rem',
          padding: '0.48rem 0.75rem',
          borderRadius: '16px',
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(46, 16, 101, 0.9))',
          border: '1.5px solid rgba(168, 85, 247, 0.5)',
          color: '#FFFFFF',
          fontSize: '12px',
          fontWeight: 900,
        }}
      >
        <span style={{ color: '#FEF08A', fontVariantNumeric: 'tabular-nums' }}>🪙 {hud.gold}</span>
        <span style={{ color: hud.hp <= 3 ? '#FB7185' : '#FDA4AF' }}>👑 {hud.hp}/{hud.maxHp}</span>
        <span style={{ color: hud.endless ? '#FB923C' : '#C4B5FD' }}>
          {hud.endless ? `🔥 Welle ${hud.wave}` : `Welle ${hud.wave}/${CAMPAIGN_WAVES}`}
        </span>
        <div style={{ display: 'flex', gap: '0.25rem' }}>
          <button
            type="button"
            onClick={() => setFast(f => !f)}
            style={{
              height: '28px',
              padding: '0 0.5rem',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.22)',
              background: fast ? '#F59E0B' : 'rgba(255,255,255,0.12)',
              color: fast ? '#1E1B4B' : '#FFFFFF',
              fontSize: '11px',
              fontWeight: 900,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            {fast ? '2×' : '1×'}
          </button>
          <button
            type="button"
            onClick={() => setPaused(p => !p)}
            aria-label={paused ? 'Weiter' : 'Pause'}
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(255,255,255,0.12)',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            {paused ? <Play size={13} /> : <Pause size={13} />}
          </button>
        </div>
      </div>

      {/* Canvas Stage */}
      <div style={{ position: 'relative', width: '100%', maxWidth: '420px' }}>
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            aspectRatio: `${MAP_W} / ${MAP_H}`,
            borderRadius: '20px',
            border: meteorAim
              ? '2.5px solid #FB923C'
              : knightAim
                ? '2.5px solid #FACC15'
                : '2px solid rgba(168, 85, 247, 0.55)',
            boxShadow: meteorAim
              ? '0 0 28px rgba(251, 146, 60, 0.55)'
              : knightAim
                ? '0 0 28px rgba(250, 204, 21, 0.52)'
                : '0 18px 40px rgba(15, 23, 42, 0.55)',
            touchAction: 'none',
            userSelect: 'none',
            display: 'block',
            cursor: meteorAim || knightAim ? 'crosshair' : 'pointer',
          }}
        />

        {hud.nextWaveIn > 0 && !victoryPrompt && (
          <button
            type="button"
            onClick={() => actionsRef.current?.sendNextWave()}
            style={{
              position: 'absolute',
              top: '10px',
              right: '10px',
              height: '34px',
              padding: '0 0.72rem',
              borderRadius: '12px',
              border: '1.5px solid #FEF08A',
              background: 'linear-gradient(180deg, #FACC15, #F59E0B)',
              color: '#3B0764',
              fontSize: '11.2px',
              fontWeight: 900,
              fontFamily: 'inherit',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.28rem',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(245, 158, 11, 0.45)',
            }}
          >
            <FastForward size={13} /> Welle {hud.wave + 1} (+{CAMPAIGN_CONFIG.earlyCallGold}🪙 · -{CAMPAIGN_CONFIG.earlyCallCdReduction}s)
          </button>
        )}

        {/* Wave 12 Victory Choice: Claim Win OR Enter Endless Mode! */}
        {victoryPrompt && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '20px',
              background: 'rgba(15, 23, 42, 0.86)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '330px',
                padding: '1.2rem',
                borderRadius: '22px',
                background: 'linear-gradient(155deg, #1E1B4B, #4C1D95)',
                border: '2px solid #FACC15',
                color: '#FFFFFF',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.7rem',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 900, color: '#FEF08A', letterSpacing: '0.07em' }}>
                <Crown size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                ALLE 12 WELLEN BESIEGT!
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 900 }}>Der Wort-Thron ist sicher!</div>
              <div style={{ fontSize: '12px', color: '#CBD5E1', fontWeight: 700 }}>
                Du kannst jetzt deinen Sieg einlösen oder im brutalen Endlos-Modus (Welle 13+) auf Mega-Highscore weiterspielen!
              </div>
              <button
                type="button"
                onClick={() => actionsRef.current?.continueEndless()}
                style={{
                  height: '44px',
                  borderRadius: '14px',
                  border: 'none',
                  background: 'linear-gradient(180deg, #FB923C, #DC2626)',
                  color: '#FFFFFF',
                  fontSize: '13.5px',
                  fontWeight: 900,
                  fontFamily: 'inherit',
                  cursor: 'pointer',
                  boxShadow: '0 4px 0 #7F1D1D',
                }}
              >
                🔥 ENDLOS-MODUS (Welle 13+ · +95 🪙)
              </button>
              <button
                type="button"
                onClick={() => actionsRef.current?.claimVictory()}
                style={{
                  height: '42px',
                  borderRadius: '14px',
                  border: '1.5px solid #6EE7B7',
                  background: 'linear-gradient(180deg, #34D399, #10B981)',
                  color: '#022C22',
                  fontSize: '13px',
                  fontWeight: 900,
                  fontFamily: 'inherit',
                  cursor: 'pointer',
                }}
              >
                🏆 Sieg sichern ({victoryPrompt.score.toLocaleString('de-DE')} Pkt.)
              </button>
            </div>
          </div>
        )}

        {paused && !victoryPrompt && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '20px',
              background: 'rgba(9, 11, 36, 0.82)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.8rem',
              color: '#FFFFFF',
            }}
          >
            <div style={{ fontSize: '1.4rem', fontWeight: 900 }}>⏸ Pause</div>
            <button
              type="button"
              onClick={() => setPaused(false)}
              style={{
                height: '44px',
                padding: '0 1.4rem',
                borderRadius: '14px',
                border: '2px solid #6EE7B7',
                background: 'linear-gradient(180deg, #34D399, #10B981)',
                color: '#022C22',
                fontWeight: 900,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              Weiterspielen
            </button>
          </div>
        )}
      </div>

      {/* 3 Active Hero Spells: Meteor Strike · Royal Knights Roadblock · Map-Wide Ice Nova */}
      <div style={{ width: '100%', maxWidth: '420px', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.35rem' }}>
        <button
          type="button"
          disabled={!meteorReady}
          onClick={() => {
            setSelectedSpot(null);
            setKnightAim(false);
            setMeteorAim(v => !v);
          }}
          style={{
            height: '38px',
            borderRadius: '13px',
            border: meteorAim
              ? '2px solid #FEF08A'
              : meteorReady
                ? '1.5px solid rgba(251, 146, 60, 0.78)'
                : '1px solid rgba(255,255,255,0.14)',
            background: meteorAim
              ? 'linear-gradient(180deg, #FB923C, #DC2626)'
              : meteorReady
                ? 'linear-gradient(180deg, rgba(249, 115, 22, 0.36), rgba(185, 28, 28, 0.45))'
                : 'rgba(15, 23, 42, 0.78)',
            color: meteorReady ? '#FEF08A' : '#94A3B8',
            fontSize: '11.3px',
            fontWeight: 900,
            fontFamily: 'inherit',
            cursor: meteorReady ? 'pointer' : 'default',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.26rem',
          }}
        >
          <Flame size={13} />
          {meteorAim ? '🎯 Ziel!' : meteorReady ? '☄️ Meteor' : `☄️ ${hud.meteorCdSec}s`}
        </button>

        <button
          type="button"
          disabled={!knightReady}
          onClick={() => {
            setSelectedSpot(null);
            setMeteorAim(false);
            setKnightAim(v => !v);
          }}
          style={{
            height: '38px',
            borderRadius: '13px',
            border: knightAim
              ? '2px solid #FFFFFF'
              : knightReady
                ? '1.5px solid rgba(250, 204, 21, 0.8)'
                : '1px solid rgba(255,255,255,0.14)',
            background: knightAim
              ? 'linear-gradient(180deg, #FACC15, #CA8A04)'
              : knightReady
                ? 'linear-gradient(180deg, rgba(234, 179, 8, 0.36), rgba(161, 98, 7, 0.48))'
                : 'rgba(15, 23, 42, 0.78)',
            color: knightAim ? '#1E1B4B' : knightReady ? '#FEF08A' : '#94A3B8',
            fontSize: '11.3px',
            fontWeight: 900,
            fontFamily: 'inherit',
            cursor: knightReady ? 'pointer' : 'default',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.26rem',
          }}
        >
          <Shield size={13} />
          {knightAim ? '🛣️ Straße!' : knightReady ? '🛡️ Wache' : `🛡️ ${hud.knightCdSec}s`}
        </button>

        <button
          type="button"
          disabled={!iceNovaReady}
          onClick={() => {
            setMeteorAim(false);
            setKnightAim(false);
            actionsRef.current?.castIceNova();
          }}
          style={{
            height: '38px',
            borderRadius: '13px',
            border: iceNovaReady ? '1.5px solid rgba(56, 189, 248, 0.78)' : '1px solid rgba(255,255,255,0.14)',
            background: iceNovaReady
              ? 'linear-gradient(180deg, rgba(14, 165, 233, 0.36), rgba(29, 78, 216, 0.45))'
              : 'rgba(15, 23, 42, 0.78)',
            color: iceNovaReady ? '#E0F2FE' : '#94A3B8',
            fontSize: '11.3px',
            fontWeight: 900,
            fontFamily: 'inherit',
            cursor: iceNovaReady ? 'pointer' : 'default',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.26rem',
          }}
        >
          <Snowflake size={13} />
          {iceNovaReady ? '❄️ Eis-Nova' : `❄️ ${hud.iceNovaCdSec}s`}
        </button>
      </div>

      {/* Contextual Build (4 Towers!) / Upgrade + Kills + Priority Bar */}
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          padding: '0.6rem 0.7rem',
          borderRadius: '18px',
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(30, 27, 75, 0.9))',
          border: '1.5px solid rgba(167, 139, 250, 0.42)',
          color: '#FFFFFF',
        }}
      >
        {selectedSpot === null ? (
          <div style={{ textAlign: 'center', fontSize: '11px', fontWeight: 800, color: '#C4B5FD', display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {hud.nextWaveRoster ? (
              <>
                <span style={{ color: '#FEF08A', fontWeight: 900 }}>{hud.nextWaveRoster}</span>
                <span style={{ color: '#E2E8F0', fontSize: '10.5px' }}>{hud.nextWaveHint}</span>
              </>
            ) : (
              <span>Tippe auf ein <strong style={{ color: '#FEF08A' }}>+ Feld</strong> zum Bauen oder auf einen Turm zum Upgraden!</span>
            )}
          </div>
        ) : activeTower ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem' }}>
              <img src={TOWER_META[activeTower.type].imgSrc} alt="" style={{ width: '30px', height: '30px', objectFit: 'contain' }} />
              <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
                <span style={{ fontSize: '12px', fontWeight: 900 }}>
                  {TOWER_META[activeTower.type].name} Lv.{activeTower.level}
                </span>
                <span style={{ fontSize: '10px', fontWeight: 800, color: '#C4B5FD' }}>
                  ⚔️ {activeTower.kills} Kills · Rw. {activeTowerStats?.range ?? 0}
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.32rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => actionsRef.current?.togglePriority(selectedSpot)}
                title="Ziel-Priorität umschalten (Erster / Stärkster / Heiler / Sprinter)"
                style={{
                  height: '34px',
                  padding: '0 0.56rem',
                  borderRadius: '10px',
                  border: '1px solid rgba(167,139,250,0.45)',
                  background: 'rgba(139, 92, 246, 0.22)',
                  color: '#E9D5FF',
                  fontSize: '11px',
                  fontWeight: 900,
                  fontFamily: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.24rem',
                  cursor: 'pointer',
                }}
              >
                <Crosshair size={12} /> {PRIORITY_LABEL[activeTower.priority]}
              </button>
              {activeTower.level < 3 && (
                <button
                  type="button"
                  disabled={hud.gold < upgradeCost}
                  onClick={() => actionsRef.current?.upgrade(selectedSpot)}
                  style={{
                    height: '34px',
                    padding: '0 0.68rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: hud.gold >= upgradeCost ? 'linear-gradient(180deg, #34D399, #059669)' : 'rgba(255,255,255,0.1)',
                    color: hud.gold >= upgradeCost ? '#022C22' : '#94A3B8',
                    fontSize: '11.5px',
                    fontWeight: 900,
                    fontFamily: 'inherit',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.24rem',
                    cursor: hud.gold >= upgradeCost ? 'pointer' : 'default',
                  }}
                >
                  <TrendingUp size={13} /> {upgradeCost} 🪙
                </button>
              )}
              <button
                type="button"
                onClick={() => actionsRef.current?.sell(selectedSpot)}
                style={{
                  height: '34px',
                  padding: '0 0.56rem',
                  borderRadius: '10px',
                  border: '1px solid rgba(251,113,133,0.45)',
                  background: 'rgba(225,29,72,0.22)',
                  color: '#FDA4AF',
                  fontSize: '11.5px',
                  fontWeight: 900,
                  fontFamily: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.22rem',
                  cursor: 'pointer',
                }}
              >
                <Trash2 size={12} /> +{Math.round(activeTower.totalSpent * CAMPAIGN_CONFIG.sellRefundRatio)}
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.38rem' }}>
            {(['arrow', 'ice', 'mortar', 'bolt'] as const).map(type => {
              const meta = TOWER_META[type];
              const canBuy = hud.gold >= meta.cost;
              return (
                <button
                  key={type}
                  type="button"
                  disabled={!canBuy}
                  onClick={() => actionsRef.current?.build(selectedSpot, type)}
                  title={meta.desc}
                  style={{
                    padding: '0.42rem 0.25rem',
                    borderRadius: '13px',
                    border: canBuy ? `1.5px solid ${meta.color}` : '1px solid rgba(255,255,255,0.12)',
                    background: canBuy ? 'rgba(30, 27, 75, 0.92)' : 'rgba(255,255,255,0.05)',
                    color: canBuy ? '#FFFFFF' : '#64748B',
                    fontFamily: 'inherit',
                    cursor: canBuy ? 'pointer' : 'default',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '2px',
                  }}
                >
                  <img
                    src={meta.imgSrc}
                    alt={meta.name}
                    style={{
                      width: '30px',
                      height: '30px',
                      objectFit: 'contain',
                      opacity: canBuy ? 1 : 0.42,
                    }}
                  />
                  <span style={{ fontSize: '11px', fontWeight: 900 }}>{meta.name}</span>
                  <span style={{ fontSize: '9.5px', fontWeight: 800, color: meta.color }}>{meta.counterTag}</span>
                  <span style={{ fontSize: '10px', fontWeight: 800, color: canBuy ? '#FEF08A' : '#64748B' }}>{meta.cost} 🪙</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
