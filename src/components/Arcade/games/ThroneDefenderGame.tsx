import React, { useEffect, useRef, useState } from 'react';
import { FastForward, Flame, Pause, Play, Trash2, TrendingUp } from 'lucide-react';
import {
  sfxBossWarn,
  sfxCoin,
  sfxExplosion,
  sfxFreeze,
  sfxGameOver,
  sfxHit,
  sfxLaser,
  sfxLevelUp,
  sfxMeteorStrike,
  sfxPowerup,
  sfxStart,
  sfxZap,
} from '../arcadeSounds';
import {
  JuiceSystem,
  drawMagicPortal,
  getArcadeSprite,
  isSpriteReady,
  preloadArcadeSprites,
} from '../arcadeGfx';

interface ThroneDefenderGameProps {
  onFinish: (score: number, stats: string) => void;
}

type TowerType = 'arrow' | 'ice' | 'bolt';

interface Tower {
  spotIdx: number;
  x: number;
  y: number;
  type: TowerType;
  level: number;
  cooldown: number;
  fireAnim: number;
  totalSpent: number;
}

interface Creep {
  id: number;
  kind: 'goblin' | 'orc' | 'shaman' | 'dragon';
  x: number;
  y: number;
  facing: number;
  wpIndex: number;
  hp: number;
  maxHp: number;
  speed: number;
  slowTimer: number;
  hitFlash: number;
  walkPhase: number;
  reward: number;
  damage: number;
  r: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetId: number;
  speed: number;
  damage: number;
  kind: 'arrow' | 'ice';
  color: string;
}

interface LightningArc {
  points: Array<{ x: number; y: number }>;
  life: number;
  maxLife: number;
}

interface FallingMeteor {
  targetX: number;
  targetY: number;
  startX: number;
  startY: number;
  progress: number;
  damage: number;
}

const W = 400;
const H = 520;
const MAX_WAVES = 12;
const METEOR_COOLDOWN = 16;

const SPRITE_PATHS = [
  '/vocab-game/word-throne.png',
  '/vocab-game/sprite-goblin.png',
  '/vocab-game/sprite-orc.png',
  '/vocab-game/sprite-shaman.png',
  '/vocab-game/boss-dragon.png',
  '/vocab-game/sprite-tower-arrow.png',
  '/vocab-game/sprite-tower-ice.png',
  '/vocab-game/arcade-tower.png',
];

const WAYPOINTS: Array<{ x: number; y: number }> = [
  { x: 16, y: 66 },
  { x: 325, y: 66 },
  { x: 325, y: 185 },
  { x: 75, y: 185 },
  { x: 75, y: 318 },
  { x: 325, y: 318 },
  { x: 325, y: 446 },
  { x: 112, y: 446 },
];

const BUILD_SPOTS: Array<{ x: number; y: number }> = [
  { x: 96, y: 124 },
  { x: 196, y: 124 },
  { x: 266, y: 124 },
  { x: 158, y: 250 },
  { x: 258, y: 250 },
  { x: 365, y: 250 },
  { x: 32, y: 250 },
  { x: 145, y: 382 },
  { x: 245, y: 382 },
  { x: 368, y: 382 },
];

const SCENERY_TREES = [
  { x: 24, y: 132, s: 0.9 },
  { x: 374, y: 118, s: 1.0 },
  { x: 376, y: 175, s: 0.8 },
  { x: 24, y: 356, s: 0.95 },
  { x: 28, y: 492, s: 0.9 },
  { x: 196, y: 496, s: 0.85 },
  { x: 274, y: 494, s: 1.0 },
  { x: 376, y: 472, s: 0.95 },
  { x: 162, y: 22, s: 0.85 },
  { x: 284, y: 20, s: 0.95 },
  { x: 372, y: 26, s: 0.85 },
];

const SCENERY_TORCHES = [
  { x: 56, y: 36 },
  { x: 354, y: 62 },
  { x: 42, y: 186 },
  { x: 354, y: 318 },
  { x: 112, y: 484 },
];

const TOWER_META: Record<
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
  }
> = {
  arrow: {
    name: 'Pfeil',
    imgSrc: '/vocab-game/sprite-tower-arrow.png',
    cost: 50,
    range: 130,
    damage: 19,
    rate: 0.43,
    color: '#34D399',
    desc: 'Schnell & weit',
  },
  ice: {
    name: 'Eis',
    imgSrc: '/vocab-game/sprite-tower-ice.png',
    cost: 75,
    range: 116,
    damage: 14,
    rate: 0.82,
    color: '#38BDF8',
    desc: 'Eis-Splash',
  },
  bolt: {
    name: 'Blitz',
    imgSrc: '/vocab-game/arcade-tower.png',
    cost: 100,
    range: 122,
    damage: 25,
    rate: 0.9,
    color: '#FACC15',
    desc: 'Kettenblitz',
  },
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

export const ThroneDefenderGame: React.FC<ThroneDefenderGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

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

  const [hud, setHud] = useState({
    gold: 145,
    hp: 10,
    wave: 1,
    score: 0,
    nextWaveIn: 0,
    meteorCdSec: 0,
    towersSnapshot: [] as Array<{ spotIdx: number; type: TowerType; level: number; totalSpent: number }>,
  });

  const actionsRef = useRef<{
    build: (spotIdx: number, type: TowerType) => void;
    upgrade: (spotIdx: number) => void;
    sell: (spotIdx: number) => void;
    sendNextWave: () => void;
    castMeteor: (x: number, y: number) => void;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    preloadArcadeSprites(SPRITE_PATHS);
    const throneImg = getArcadeSprite('/vocab-game/word-throne.png');
    const goblinImg = getArcadeSprite('/vocab-game/sprite-goblin.png');
    const orcImg = getArcadeSprite('/vocab-game/sprite-orc.png');
    const shamanImg = getArcadeSprite('/vocab-game/sprite-shaman.png');
    const dragonImg = getArcadeSprite('/vocab-game/boss-dragon.png');
    const towerImgs: Record<TowerType, HTMLImageElement> = {
      arrow: getArcadeSprite('/vocab-game/sprite-tower-arrow.png'),
      ice: getArcadeSprite('/vocab-game/sprite-tower-ice.png'),
      bolt: getArcadeSprite('/vocab-game/arcade-tower.png'),
    };

    sfxStart();
    const juice = new JuiceSystem();

    const stones: Array<{ x: number; y: number; r: number; shade: string }> = [];
    for (let i = 0; i < WAYPOINTS.length - 1; i += 1) {
      const a = WAYPOINTS[i];
      const b = WAYPOINTS[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.floor(len / 14);
      for (let s = 0; s < steps; s += 1) {
        const t = s / Math.max(1, steps);
        const px = a.x + (b.x - a.x) * t + (((i * 7 + s * 13) % 15) - 7);
        const py = a.y + (b.y - a.y) * t + (((i * 11 + s * 5) % 15) - 7);
        stones.push({
          x: px,
          y: py,
          r: 2.8 + ((s * 3) % 3),
          shade: s % 2 === 0 ? 'rgba(226, 232, 240, 0.14)' : 'rgba(15, 23, 42, 0.28)',
        });
      }
    }

    const towers: Tower[] = [];
    const creeps: Creep[] = [];
    const projectiles: Projectile[] = [];
    const arcs: LightningArc[] = [];
    const meteors: FallingMeteor[] = [];

    let gold = 145;
    let throneHp = 10;
    let wave = 0;
    let score = 0;
    let kills = 0;
    let nextCreepId = 1;
    let waveQueue: Array<Creep['kind']> = [];
    let spawnTimer = 0;
    let interWaveTimer = 2.6;
    let meteorCd = 0; // Ready immediately for fun first-wave action!
    let dragonBanner = 0;
    let gameOver = false;
    let hudTimer = 0;

    const syncHudNow = () => {
      setHud({
        gold,
        hp: throneHp,
        wave: Math.max(1, wave),
        score,
        nextWaveIn: waveQueue.length === 0 && creeps.length === 0 && wave < MAX_WAVES ? Math.ceil(interWaveTimer) : 0,
        meteorCdSec: Math.ceil(meteorCd),
        towersSnapshot: towers.map(t => ({ spotIdx: t.spotIdx, type: t.type, level: t.level, totalSpent: t.totalSpent })),
      });
    };

    const startWave = (num: number) => {
      wave = num;
      const list: Array<Creep['kind']> = [];
      const count = 6 + num * 2;
      for (let i = 0; i < count; i += 1) {
        if (num >= 3 && i % 4 === 2) list.push('orc');
        else if (num >= 5 && i % 5 === 4) list.push('shaman');
        else list.push('goblin');
      }
      if (num % 4 === 0) {
        list.push('dragon');
        dragonBanner = 2.1;
        sfxBossWarn();
        juice.addShake(7);
      } else {
        juice.addPopup(W / 2, 115, `⚔️ WELLE ${num} / ${MAX_WAVES}`, '#FEF08A', 16, 1.1);
      }
      waveQueue = list;
      spawnTimer = 0.25;
      syncHudNow();
    };

    const spawnCreep = (kind: Creep['kind']) => {
      const scale = 1 + (wave - 1) * 0.22;
      const base =
        kind === 'dragon'
          ? { hp: Math.round(230 * scale), speed: 44, reward: 75, damage: 3, r: 22 }
          : kind === 'orc'
            ? { hp: Math.round(80 * scale), speed: 48, reward: 22, damage: 1, r: 16 }
            : kind === 'shaman'
              ? { hp: Math.round(60 * scale), speed: 63, reward: 24, damage: 1, r: 15 }
              : { hp: Math.round(42 * scale), speed: 75, reward: 15, damage: 1, r: 13 };
      creeps.push({
        id: nextCreepId++,
        kind,
        x: WAYPOINTS[0].x,
        y: WAYPOINTS[0].y,
        facing: 1,
        wpIndex: 1,
        hp: base.hp,
        maxHp: base.hp,
        speed: base.speed,
        slowTimer: 0,
        hitFlash: 0,
        walkPhase: Math.random() * 6,
        reward: base.reward,
        damage: base.damage,
        r: base.r,
      });
    };

    const damageCreep = (c: Creep, dmg: number, applySlow = false) => {
      if (c.hp <= 0) return;
      c.hp -= dmg;
      c.hitFlash = 0.09;
      if (applySlow) c.slowTimer = Math.max(c.slowTimer, 2.5);
      if (c.hp <= 0) {
        kills += 1;
        gold += c.reward;
        score += c.kind === 'dragon' ? 350 : c.kind === 'orc' ? 70 : c.kind === 'shaman' ? 60 : 35;
        sfxExplosion(c.kind === 'dragon');
        if (c.kind === 'dragon') {
          juice.addHitStop(0.06);
          juice.addShake(15);
          juice.addFlash('#FEF08A', 0.28);
          juice.addWave(c.x, c.y, 100, '#FACC15', 0.5, 5);
          juice.burst(c.x, c.y, '#FACC15', { count: 34, speed: 230, shape: 'star', secondaryColor: '#FB7185' });
          juice.addPopup(c.x, c.y - 14, `🐉 DRACHE BESIEGT! +${c.reward}🪙`, '#FEF08A', 14, 1.2);
        } else {
          juice.burst(c.x, c.y, c.kind === 'shaman' ? '#C084FC' : '#34D399', {
            count: 12,
            speed: 125,
            shape: 'star',
          });
          juice.addPopup(c.x, c.y - 12, `+${c.reward}🪙`, '#FEF08A', 12, 0.7);
        }
      }
    };

    actionsRef.current = {
      build: (spotIdx: number, type: TowerType) => {
        if (gameOver) return;
        const meta = TOWER_META[type];
        if (gold < meta.cost || towers.some(t => t.spotIdx === spotIdx)) return;
        const spot = BUILD_SPOTS[spotIdx];
        if (!spot) return;
        gold -= meta.cost;
        towers.push({
          spotIdx,
          x: spot.x,
          y: spot.y,
          type,
          level: 1,
          cooldown: 0,
          fireAnim: 0,
          totalSpent: meta.cost,
        });
        sfxPowerup();
        juice.addWave(spot.x, spot.y, 48, meta.color, 0.35, 3);
        juice.burst(spot.x, spot.y, meta.color, { count: 16, speed: 120, shape: 'star' });
        setSelectedSpot(null);
        syncHudNow();
      },
      upgrade: (spotIdx: number) => {
        if (gameOver) return;
        const t = towers.find(item => item.spotIdx === spotIdx);
        if (!t || t.level >= 3) return;
        const upgCost = Math.round(TOWER_META[t.type].cost * (t.level === 1 ? 0.9 : 1.35));
        if (gold < upgCost) return;
        gold -= upgCost;
        t.level += 1;
        t.totalSpent += upgCost;
        sfxLevelUp();
        juice.addWave(t.x, t.y, 60, '#FACC15', 0.42, 4);
        juice.burst(t.x, t.y, '#FACC15', { count: 22, speed: 145, shape: 'star' });
        juice.addPopup(t.x, t.y - 28, `★ STUFE ${t.level}!`, '#FEF08A', 14);
        setSelectedSpot(null);
        syncHudNow();
      },
      sell: (spotIdx: number) => {
        if (gameOver) return;
        const idx = towers.findIndex(item => item.spotIdx === spotIdx);
        if (idx === -1) return;
        const refund = Math.round(towers[idx].totalSpent * 0.7);
        gold += refund;
        juice.burst(towers[idx].x, towers[idx].y, '#FACC15', { count: 12, speed: 110, shape: 'dot' });
        juice.addPopup(towers[idx].x, towers[idx].y - 16, `+${refund} 🪙`, '#FEF08A', 13);
        towers.splice(idx, 1);
        sfxCoin(1);
        setSelectedSpot(null);
        syncHudNow();
      },
      sendNextWave: () => {
        if (gameOver || waveQueue.length > 0 || wave >= MAX_WAVES) return;
        if (creeps.length === 0) {
          gold += 15;
          sfxCoin(2);
          juice.addPopup(W - 80, 48, '+15 🪙 FRÜHSTART', '#FEF08A', 13);
          startWave(wave + 1);
        }
      },
      castMeteor: (tx: number, ty: number) => {
        if (gameOver || meteorCd > 0) return;
        meteorCd = METEOR_COOLDOWN;
        setMeteorAim(false);
        meteors.push({
          targetX: tx,
          targetY: ty,
          startX: tx + 135,
          startY: -70,
          progress: 0,
          damage: 115 + wave * 22,
        });
        sfxMeteorStrike();
        syncHudNow();
      },
    };

    const onCanvasClick = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const cx = ((e.clientX - rect.left) / rect.width) * W;
      const cy = ((e.clientY - rect.top) / rect.height) * H;

      if (meteorAimRef.current) {
        actionsRef.current?.castMeteor(cx, cy);
        return;
      }

      let hit: number | null = null;
      BUILD_SPOTS.forEach((spot, idx) => {
        if (Math.hypot(cx - spot.x, cy - spot.y) <= 28) hit = idx;
      });
      setSelectedSpot(prev => (prev === hit ? null : hit));
    };

    canvas.addEventListener('pointerdown', onCanvasClick);

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      rafId = requestAnimationFrame(frame);
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (pausedRef.current || gameOver) return;

      const frozen = juice.consumeHitStop(rawDt);
      const dt = frozen ? 0 : rawDt * (fastRef.current ? 1.9 : 1);

      if (!frozen) {
        if (dragonBanner > 0) dragonBanner = Math.max(0, dragonBanner - rawDt);
        if (meteorCd > 0) meteorCd = Math.max(0, meteorCd - dt);

        // Update Falling Meteors!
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
            juice.addDecal(m.targetX, m.targetY, 46, '#0F172A', 6);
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
                damageCreep(c, m.damage, false);
              }
            }
            juice.addPopup(
              m.targetX,
              m.targetY - 22,
              hitCount > 0 ? `☄️ METEOR! (${hitCount}×)` : '☄️ METEOR-SCHLAG!',
              '#FEF08A',
              16,
              1.15
            );
          }
        }

        // Wave scheduling
        if (waveQueue.length > 0) {
          spawnTimer -= dt;
          if (spawnTimer <= 0) {
            const next = waveQueue.shift()!;
            spawnCreep(next);
            spawnTimer = next === 'dragon' ? 1.4 : Math.max(0.45, 0.92 - wave * 0.03);
          }
        } else if (creeps.length === 0) {
          if (wave >= MAX_WAVES) {
            gameOver = true;
            const victoryBonus = 1000 + throneHp * 90;
            score += victoryBonus;
            sfxLevelUp();
            finishRef.current(score, `🏆 THRON GERETTET! Alle 12 Wellen · ${kills} Gegner besiegt`);
            return;
          }
          interWaveTimer -= dt;
          if (interWaveTimer <= 0) {
            interWaveTimer = 5.5;
            startWave(wave + 1);
          }
        }

        // Move creeps
        for (let i = creeps.length - 1; i >= 0; i -= 1) {
          const c = creeps[i];
          if (c.hp <= 0) {
            creeps.splice(i, 1);
            continue;
          }
          if (c.slowTimer > 0) c.slowTimer = Math.max(0, c.slowTimer - dt);
          if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - rawDt);
          c.walkPhase += dt * (c.slowTimer > 0 ? 5 : 10);

          const wp = WAYPOINTS[c.wpIndex];
          if (!wp) {
            creeps.splice(i, 1);
            throneHp = Math.max(0, throneHp - c.damage);
            sfxHit();
            juice.addShake(12);
            juice.addFlash('#F43F5E', 0.28);
            juice.addWave(82, 446, 65, '#FB7185', 0.4, 4);
            juice.burst(88, 446, '#FB7185', { count: 18, speed: 160, shape: 'shard' });
            juice.addPopup(88, 420, `-${c.damage} 👑`, '#FDA4AF', 15);
            if (throneHp <= 0) {
              gameOver = true;
              sfxGameOver();
              finishRef.current(score, `Welle ${wave} von ${MAX_WAVES} · ${kills} Gegner besiegt`);
              return;
            }
            continue;
          }
          const dx = wp.x - c.x;
          const dy = wp.y - c.y;
          const dist = Math.hypot(dx, dy);
          if (Math.abs(dx) > 1) c.facing = dx > 0 ? 1 : -1;
          const move = c.speed * (c.slowTimer > 0 ? 0.5 : 1) * dt;
          if (dist <= move) {
            c.x = wp.x;
            c.y = wp.y;
            c.wpIndex += 1;
          } else {
            c.x += (dx / dist) * move;
            c.y += (dy / dist) * move;
          }
        }

        // Towers fire
        for (const t of towers) {
          if (t.fireAnim > 0) t.fireAnim = Math.max(0, t.fireAnim - dt * 5);
          if (t.cooldown > 0) t.cooldown -= dt;
          if (t.cooldown > 0) continue;

          const meta = TOWER_META[t.type];
          const range = meta.range + (t.level - 1) * 16;
          const dmg = Math.round(meta.damage * (1 + (t.level - 1) * 0.65));

          let best: Creep | null = null;
          for (const c of creeps) {
            if (c.hp <= 0) continue;
            if (Math.hypot(c.x - t.x, c.y - t.y) <= range) {
              if (!best || c.wpIndex > best.wpIndex) best = c;
            }
          }
          if (!best) continue;

          t.cooldown = meta.rate * (1 - (t.level - 1) * 0.12);
          t.fireAnim = 1;

          if (t.type === 'bolt') {
            sfxZap();
            const hitTargets: Creep[] = [best];
            const maxChain = 2 + t.level;
            let anchor = best;
            while (hitTargets.length < maxChain) {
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
            const pts = [{ x: t.x, y: t.y - 16 }, ...hitTargets.map(c => ({ x: c.x, y: c.y }))];
            arcs.push({ points: pts, life: 0.22, maxLife: 0.22 });
            hitTargets.forEach((target, idx) => {
              damageCreep(target, Math.round(dmg * (idx === 0 ? 1 : 0.74)), false);
              juice.burst(target.x, target.y, '#FEF08A', { count: 5, speed: 95, size: 2.2 });
            });
          } else {
            if (t.type === 'ice') sfxFreeze();
            else sfxLaser();
            const dx = best.x - t.x;
            const dy = best.y - (t.y - 12);
            const len = Math.hypot(dx, dy) || 1;
            const speed = t.type === 'arrow' ? 450 : 340;
            projectiles.push({
              x: t.x,
              y: t.y - 12,
              vx: (dx / len) * speed,
              vy: (dy / len) * speed,
              targetId: best.id,
              speed,
              damage: dmg,
              kind: t.type,
              color: meta.color,
            });
          }
        }

        // Move projectiles
        for (let i = projectiles.length - 1; i >= 0; i -= 1) {
          const pr = projectiles[i];
          const target = creeps.find(c => c.id === pr.targetId && c.hp > 0);
          if (!target) {
            projectiles.splice(i, 1);
            continue;
          }
          const dx = target.x - pr.x;
          const dy = target.y - pr.y;
          const dist = Math.hypot(dx, dy);
          pr.vx = (dx / (dist || 1)) * pr.speed;
          pr.vy = (dy / (dist || 1)) * pr.speed;
          if (dist <= pr.speed * dt + target.r) {
            projectiles.splice(i, 1);
            if (pr.kind === 'ice') {
              juice.addWave(target.x, target.y, 48, '#38BDF8', 0.34, 3);
              juice.burst(target.x, target.y, '#7DD3FC', { count: 12, speed: 120, shape: 'shard' });
              for (const c of creeps) {
                if (c.hp > 0 && Math.hypot(c.x - target.x, c.y - target.y) <= 48) {
                  damageCreep(c, pr.damage, true);
                }
              }
            } else {
              damageCreep(target, pr.damage, false);
              juice.burst(target.x, target.y, '#6EE7B7', { count: 4, speed: 80, size: 2 });
            }
          } else {
            pr.x += pr.vx * dt;
            pr.y += pr.vy * dt;
          }
        }

        for (let i = arcs.length - 1; i >= 0; i -= 1) {
          arcs[i].life -= dt;
          if (arcs[i].life <= 0) arcs.splice(i, 1);
        }

        juice.update(rawDt);

        hudTimer += rawDt;
        if (hudTimer >= 0.14) {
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

      // 1. Enchanted Forest Meadow
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0D2A29');
      bg.addColorStop(0.5, '#12313B');
      bg.addColorStop(1, '#171C44');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = 'rgba(52, 211, 153, 0.08)';
      ctx.beginPath();
      ctx.ellipse(180, 125, 130, 46, 0, 0, Math.PI * 2);
      ctx.ellipse(210, 252, 110, 40, 0, 0, Math.PI * 2);
      ctx.ellipse(205, 382, 120, 42, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. Cobblestone Fantasy Road
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.lineWidth = 46;
      ctx.beginPath();
      WAYPOINTS.forEach((wp, i) => (i === 0 ? ctx.moveTo(wp.x, wp.y) : ctx.lineTo(wp.x, wp.y)));
      ctx.stroke();

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 39;
      ctx.stroke();

      ctx.strokeStyle = '#312E59';
      ctx.lineWidth = 33;
      ctx.stroke();

      // Subtle animated directional rune flow along road
      ctx.save();
      ctx.strokeStyle = 'rgba(196, 181, 253, 0.2)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 14]);
      ctx.lineDashOffset = -ts / 45;
      ctx.stroke();
      ctx.restore();

      for (const st of stones) {
        ctx.fillStyle = st.shade;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Meteor Scorch Crater Decals on Road!
      juice.renderDecals(ctx);

      // 3. Pine Trees & Flickering Warm Torches
      for (const tr of SCENERY_TREES) {
        ctx.save();
        ctx.translate(tr.x, tr.y);
        ctx.scale(tr.s, tr.s);
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.ellipse(0, 10, 13, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#065F46';
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(13, 7);
        ctx.lineTo(-13, 7);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.moveTo(0, -21);
        ctx.lineTo(9.5, -2);
        ctx.lineTo(-9.5, -2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      for (const tc of SCENERY_TORCHES) {
        const fl = 0.8 + 0.25 * Math.sin(ts / 95 + tc.x);
        const tg = ctx.createRadialGradient(tc.x, tc.y, 2, tc.x, tc.y, 22 * fl);
        tg.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
        tg.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(tc.x, tc.y, 22 * fl, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(tc.x, tc.y, 3 * fl, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Swirling Enemy Spawn Portal
      drawMagicPortal(ctx, 18, 66, 20, '#F472B6', '#9333EA', ts);

      // 5. Radiant Golden Word Throne
      ctx.save();
      ctx.translate(78, 446);
      const tPulse = 1 + Math.sin(ts / 280) * 0.07;
      const tg = ctx.createRadialGradient(0, 0, 8, 0, 0, 44 * tPulse);
      tg.addColorStop(0, 'rgba(250, 204, 21, 0.5)');
      tg.addColorStop(0.65, 'rgba(250, 204, 21, 0.16)');
      tg.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(0, 0, 44 * tPulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 6, 26, 0, Math.PI * 2);
      ctx.stroke();
      if (isSpriteReady(throneImg)) ctx.drawImage(throneImg, -34, -36, 68, 68);
      ctx.restore();

      // 6. Build Plots & REAL 3D TOWER SPRITES!
      BUILD_SPOTS.forEach((spot, idx) => {
        const built = towers.find(t => t.spotIdx === idx);
        const isSel = selectedSpotRef.current === idx && !meteorAimRef.current;

        if (isSel) {
          const r = built ? TOWER_META[built.type].range + (built.level - 1) * 16 : 118;
          ctx.fillStyle = built ? 'rgba(129, 140, 248, 0.15)' : 'rgba(250, 204, 21, 0.09)';
          ctx.strokeStyle = built ? 'rgba(165, 180, 252, 0.65)' : 'rgba(250, 204, 21, 0.45)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(spot.x, spot.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        if (!built) {
          ctx.save();
          ctx.fillStyle = isSel ? 'rgba(250, 204, 21, 0.3)' : 'rgba(15, 23, 42, 0.52)';
          ctx.strokeStyle = isSel ? '#FACC15' : 'rgba(148, 163, 184, 0.55)';
          ctx.lineWidth = isSel ? 2.6 : 1.6;
          ctx.beginPath();
          ctx.arc(spot.x, spot.y, 19, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isSel ? '#FEF08A' : '#CBD5E1';
          ctx.font = '900 18px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+', spot.x, spot.y + 1);
          ctx.restore();
        } else {
          const meta = TOWER_META[built.type];
          const recoilScale = 1 + Math.sin(built.fireAnim * Math.PI) * 0.14;
          const levelScale = 1 + (built.level - 1) * 0.08;
          ctx.save();
          ctx.translate(built.x, built.y);

          // Ground shadow
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.beginPath();
          ctx.ellipse(0, 14, 21, 10, 0, 0, Math.PI * 2);
          ctx.fill();

          // Level glow aura ring under tower
          if (built.level >= 2 || isSel) {
            ctx.strokeStyle = isSel ? '#FFFFFF' : built.level === 3 ? '#FACC15' : meta.color;
            ctx.lineWidth = built.level === 3 ? 2.6 : 1.8;
            ctx.beginPath();
            ctx.ellipse(0, 10, 24, 13, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.scale(recoilScale * levelScale, recoilScale * levelScale);
          const spr = towerImgs[built.type];
          if (isSpriteReady(spr)) {
            ctx.drawImage(spr, -25, -30, 50, 50);
          } else {
            ctx.fillStyle = meta.color;
            ctx.beginPath();
            ctx.arc(0, 0, 18, 0, Math.PI * 2);
            ctx.fill();
          }

          // Orbiting frost shards on Ice Spire
          if (built.type === 'ice') {
            for (let k = 0; k < built.level; k += 1) {
              const ang = ts / 450 + (k * Math.PI * 2) / built.level;
              ctx.fillStyle = '#BAE6FD';
              ctx.beginPath();
              ctx.arc(Math.cos(ang) * 19, Math.sin(ang) * 10 - 6, 3, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();

          // Level Stars Pill
          ctx.font = '900 10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FEF08A';
          ctx.fillText('★'.repeat(built.level), built.x, built.y + 24);
        }
      });

      // 7. 3D Sprite Creeps
      for (const c of creeps) {
        if (c.hp <= 0) continue;
        const bob = Math.abs(Math.sin(c.walkPhase)) * (c.kind === 'dragon' ? 5 : 3.5);
        ctx.save();
        ctx.translate(c.x, c.y);

        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.ellipse(0, c.r * 0.65, c.r * 0.9, c.r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();

        if (c.kind === 'dragon') {
          const da = ctx.createRadialGradient(0, -bob, 6, 0, -bob, c.r * 1.7);
          da.addColorStop(0, 'rgba(249, 115, 22, 0.52)');
          da.addColorStop(1, 'rgba(249, 115, 22, 0)');
          ctx.fillStyle = da;
          ctx.beginPath();
          ctx.arc(0, -bob, c.r * 1.7, 0, Math.PI * 2);
          ctx.fill();
        }

        const spr =
          c.kind === 'dragon'
            ? dragonImg
            : c.kind === 'orc'
              ? orcImg
              : c.kind === 'shaman'
                ? shamanImg
                : goblinImg;
        const sz = c.kind === 'dragon' ? 58 : c.kind === 'orc' ? 40 : c.kind === 'shaman' ? 38 : 34;

        ctx.save();
        ctx.translate(0, -bob - 3);
        ctx.scale(c.facing, 1);
        if (isSpriteReady(spr)) ctx.drawImage(spr, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();

        if (c.slowTimer > 0) {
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

        const bw = c.kind === 'dragon' ? 48 : 28;
        const pct = Math.max(0, c.hp / c.maxHp);
        const barY = c.y - (c.kind === 'dragon' ? 34 : 24);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
        ctx.beginPath();
        ctx.roundRect(c.x - bw / 2, barY, bw, 5, 3);
        ctx.fill();
        ctx.fillStyle = pct > 0.5 ? '#34D399' : pct > 0.25 ? '#FACC15' : '#FB7185';
        ctx.beginPath();
        ctx.roundRect(c.x - bw / 2, barY, bw * pct, 5, 3);
        ctx.fill();
      }

      // 8. Arrows & Frost Orbs
      for (const pr of projectiles) {
        ctx.save();
        if (pr.kind === 'arrow') {
          const ang = Math.atan2(pr.vy, pr.vx);
          ctx.translate(pr.x, pr.y);
          ctx.rotate(ang);
          ctx.strokeStyle = '#6EE7B7';
          ctx.shadowColor = '#34D399';
          ctx.shadowBlur = 8;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(-9, 0);
          ctx.lineTo(7, 0);
          ctx.stroke();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.moveTo(9, 0);
          ctx.lineTo(3, -3.5);
          ctx.lineTo(3, 3.5);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = '#BAE6FD';
          ctx.shadowColor = '#38BDF8';
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 9. Forked Chain Lightning Bolts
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

      // 10. Blazing Falling Meteors!
      for (const m of meteors) {
        const mx = m.startX + (m.targetX - m.startX) * Math.min(1, m.progress);
        const my = m.startY + (m.targetY - m.startY) * Math.min(1, m.progress);
        // Target impact ring on ground
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(m.targetX, m.targetY, 18 + (1 - m.progress) * 42, 0, Math.PI * 2);
        ctx.stroke();
        // Fiery meteor fireball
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

      // Meteor Aim Mode Border Glow
      if (meteorAimRef.current) {
        ctx.save();
        ctx.strokeStyle = `rgba(251, 146, 60, ${0.55 + 0.35 * Math.sin(ts / 120)})`;
        ctx.lineWidth = 5;
        ctx.strokeRect(3, 3, W - 6, H - 6);
        ctx.restore();
      }

      juice.renderWorld(ctx);

      if (dragonBanner > 0) {
        const alpha = Math.min(1, dragonBanner) * (0.65 + 0.35 * Math.sin(ts / 80));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(153, 27, 27, 0.88)';
        ctx.fillRect(0, H * 0.38 - 24, W, 48);
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, H * 0.38 - 24);
        ctx.lineTo(W, H * 0.38 - 24);
        ctx.moveTo(0, H * 0.38 + 24);
        ctx.lineTo(W, H * 0.38 + 24);
        ctx.stroke();
        ctx.font = '900 17px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FEF08A';
        ctx.fillText(`🐉 DRACHEN-BOSS · WELLE ${wave}!`, W / 2, H * 0.38);
        ctx.restore();
      }

      juice.renderScreenFlash(ctx, W, H);
      ctx.restore();
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onCanvasClick);
    };
  }, []);

  const activeTower =
    selectedSpot !== null ? hud.towersSnapshot.find(t => t.spotIdx === selectedSpot) || null : null;
  const upgradeCost = activeTower
    ? Math.round(TOWER_META[activeTower.type].cost * (activeTower.level === 1 ? 0.9 : 1.35))
    : 0;
  const meteorReady = hud.meteorCdSec <= 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'center', width: '100%' }}>
      {/* Top Defense HUD */}
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.35rem',
          padding: '0.5rem 0.75rem',
          borderRadius: '16px',
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(46, 16, 101, 0.9))',
          border: '1.5px solid rgba(168, 85, 247, 0.5)',
          color: '#FFFFFF',
          fontSize: '12px',
          fontWeight: 900,
        }}
      >
        <span style={{ color: '#FEF08A', fontVariantNumeric: 'tabular-nums' }}>🪙 {hud.gold}</span>
        <span style={{ color: '#FDA4AF' }}>👑 {hud.hp}/10</span>
        <span style={{ color: '#C4B5FD' }}>Welle {hud.wave}/{MAX_WAVES}</span>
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

      {/* Canvas */}
      <div style={{ position: 'relative', width: '100%', maxWidth: '420px' }}>
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            aspectRatio: `${W} / ${H}`,
            borderRadius: '20px',
            border: meteorAim ? '2.5px solid #FB923C' : '2px solid rgba(168, 85, 247, 0.55)',
            boxShadow: meteorAim ? '0 0 28px rgba(251, 146, 60, 0.55)' : '0 18px 40px rgba(15, 23, 42, 0.55)',
            touchAction: 'none',
            userSelect: 'none',
            display: 'block',
            cursor: meteorAim ? 'crosshair' : 'pointer',
          }}
        />
        {hud.nextWaveIn > 0 && (
          <button
            type="button"
            onClick={() => actionsRef.current?.sendNextWave()}
            style={{
              position: 'absolute',
              top: '10px',
              right: '10px',
              height: '34px',
              padding: '0 0.75rem',
              borderRadius: '12px',
              border: '1.5px solid #FEF08A',
              background: 'linear-gradient(180deg, #FACC15, #F59E0B)',
              color: '#3B0764',
              fontSize: '11.5px',
              fontWeight: 900,
              fontFamily: 'inherit',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(245, 158, 11, 0.45)',
            }}
          >
            <FastForward size={13} /> Welle starten (+15 🪙)
          </button>
        )}
        {paused && (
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

      {/* Active Hero Ability: Meteor Strike */}
      <button
        type="button"
        disabled={!meteorReady}
        onClick={() => {
          setSelectedSpot(null);
          setMeteorAim(v => !v);
        }}
        style={{
          width: '100%',
          maxWidth: '420px',
          height: '40px',
          borderRadius: '14px',
          border: meteorAim
            ? '2px solid #FEF08A'
            : meteorReady
              ? '1.5px solid rgba(251, 146, 60, 0.7)'
              : '1px solid rgba(255,255,255,0.14)',
          background: meteorAim
            ? 'linear-gradient(180deg, #FB923C, #DC2626)'
            : meteorReady
              ? 'linear-gradient(180deg, rgba(249, 115, 22, 0.35), rgba(185, 28, 28, 0.45))'
              : 'rgba(15, 23, 42, 0.78)',
          color: meteorReady ? '#FEF08A' : '#94A3B8',
          fontSize: '12.5px',
          fontWeight: 900,
          fontFamily: 'inherit',
          cursor: meteorReady ? 'pointer' : 'default',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.4rem',
        }}
      >
        <Flame size={15} />
        {meteorAim
          ? '🎯 Tippe jetzt auf die Straße für den Meteor-Einschlag! (Abbrechen)'
          : meteorReady
            ? '☄️ METEOR-SCHLAG BEREIT! (Tippen & Ziel wählen)'
            : `☄️ Meteor lädt nach… ${hud.meteorCdSec}s`}
      </button>

      {/* Contextual Build / Upgrade Bar with 3D Tower Art */}
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          padding: '0.65rem 0.75rem',
          borderRadius: '18px',
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(30, 27, 75, 0.9))',
          border: '1.5px solid rgba(167, 139, 250, 0.42)',
          color: '#FFFFFF',
        }}
      >
        {selectedSpot === null ? (
          <div style={{ textAlign: 'center', fontSize: '12px', fontWeight: 800, color: '#C4B5FD' }}>
            Tippe auf ein <strong style={{ color: '#FEF08A' }}>+ Feld</strong> zum Bauen oder auf einen Turm zum Upgraden!
          </div>
        ) : activeTower ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '12.5px', fontWeight: 900, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <img src={TOWER_META[activeTower.type].imgSrc} alt="" style={{ width: '28px', height: '28px', objectFit: 'contain' }} />
              {TOWER_META[activeTower.type].name}-Turm · Stufe {activeTower.level}/3
            </div>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              {activeTower.level < 3 && (
                <button
                  type="button"
                  disabled={hud.gold < upgradeCost}
                  onClick={() => actionsRef.current?.upgrade(selectedSpot)}
                  style={{
                    height: '36px',
                    padding: '0 0.8rem',
                    borderRadius: '12px',
                    border: 'none',
                    background: hud.gold >= upgradeCost ? 'linear-gradient(180deg, #34D399, #059669)' : 'rgba(255,255,255,0.1)',
                    color: hud.gold >= upgradeCost ? '#022C22' : '#94A3B8',
                    fontSize: '12px',
                    fontWeight: 900,
                    fontFamily: 'inherit',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    cursor: hud.gold >= upgradeCost ? 'pointer' : 'default',
                  }}
                >
                  <TrendingUp size={14} /> Upgrade ({upgradeCost} 🪙)
                </button>
              )}
              <button
                type="button"
                onClick={() => actionsRef.current?.sell(selectedSpot)}
                style={{
                  height: '36px',
                  padding: '0 0.7rem',
                  borderRadius: '12px',
                  border: '1px solid rgba(251,113,133,0.45)',
                  background: 'rgba(225,29,72,0.22)',
                  color: '#FDA4AF',
                  fontSize: '12px',
                  fontWeight: 900,
                  fontFamily: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  cursor: 'pointer',
                }}
              >
                <Trash2 size={13} /> +{Math.round(activeTower.totalSpent * 0.7)} 🪙
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem' }}>
            {(['arrow', 'ice', 'bolt'] as const).map(type => {
              const meta = TOWER_META[type];
              const canBuy = hud.gold >= meta.cost;
              return (
                <button
                  key={type}
                  type="button"
                  disabled={!canBuy}
                  onClick={() => actionsRef.current?.build(selectedSpot, type)}
                  style={{
                    padding: '0.45rem 0.35rem',
                    borderRadius: '14px',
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
                      width: '34px',
                      height: '34px',
                      objectFit: 'contain',
                      opacity: canBuy ? 1 : 0.45,
                    }}
                  />
                  <span style={{ fontSize: '11.5px', fontWeight: 900 }}>{meta.name}</span>
                  <span style={{ fontSize: '10px', opacity: 0.78 }}>{meta.desc}</span>
                  <span style={{ fontSize: '10.5px', fontWeight: 800, color: canBuy ? '#FEF08A' : '#64748B' }}>{meta.cost} 🪙</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
