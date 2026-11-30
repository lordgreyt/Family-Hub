import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Crown,
  FastForward,
  Flame,
  Pause,
  Play,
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
import {
  DIFFICULTIES,
  MAP_H,
  MAP_W,
  THRONE_MAPS,
  buildSmoothPath,
  getWaveSpec,
  renderThroneMapOffscreen,
  type CreepKind,
  type ThroneDifficultyId,
  type ThroneMapId,
} from './throneMaps';

interface ThroneDefenderGameProps {
  onFinish: (score: number, stats: string) => void;
}

type TowerType = 'arrow' | 'ice' | 'bolt' | 'mortar';
type TargetPriority = 'first' | 'strongest';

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
  armor: number; // 0..1 physical reduction (Orcs!)
  slowResist: number;
  slowTimer: number;
  freezeTimer: number;
  healCd: number;
  hitFlash: number;
  walkPhase: number;
  reward: number;
  damage: number;
  r: number;
  enraged?: boolean;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetId: number;
  targetX: number;
  targetY: number;
  speed: number;
  damage: number;
  kind: 'arrow' | 'ice' | 'mortar';
  splashR: number;
  freezeSec: number;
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

const CAMPAIGN_WAVES = 12;
const METEOR_COOLDOWN = 18;
const ICE_NOVA_COOLDOWN = 22;

const SPRITE_PATHS = [
  '/vocab-game/word-throne.png',
  '/vocab-game/sprite-goblin.png',
  '/vocab-game/sprite-orc.png',
  '/vocab-game/sprite-shaman.png',
  '/vocab-game/boss-dragon.png',
  '/vocab-game/sprite-tower-arrow.png',
  '/vocab-game/sprite-tower-ice.png',
  '/vocab-game/arcade-tower.png',
  '/vocab-game/flame.png',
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
    cost: 55,
    range: 132,
    damage: 21,
    rate: 0.42,
    color: '#34D399',
    desc: 'Schnell · Lv3 Doppelschuss',
  },
  ice: {
    name: 'Eis',
    imgSrc: '/vocab-game/sprite-tower-ice.png',
    cost: 80,
    range: 118,
    damage: 15,
    rate: 0.84,
    color: '#38BDF8',
    desc: 'Frost-Splash · Lv3 Einfrieren',
  },
  mortar: {
    name: 'Mörser',
    imgSrc: '/vocab-game/flame.png',
    cost: 95,
    range: 136,
    damage: 42,
    rate: 1.55,
    color: '#FB923C',
    desc: 'Flächen-Bombe · Panzerbrecher',
  },
  bolt: {
    name: 'Blitz',
    imgSrc: '/vocab-game/arcade-tower.png',
    cost: 110,
    range: 122,
    damage: 28,
    rate: 0.88,
    color: '#FACC15',
    desc: 'Kettenblitz · ignoriert Rüstung',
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

/** Custom 3D-shaded Siege Cannon Mortar Tower renderer. */
function drawMortarTower(ctx: CanvasRenderingContext2D, level: number, fireAnim: number) {
  // Fortified iron turret base
  const g = ctx.createRadialGradient(-5, -6, 3, 0, 0, 20);
  g.addColorStop(0, '#78716C');
  g.addColorStop(0.65, '#44403C');
  g.addColorStop(1, '#1C1917');
  ctx.fillStyle = g;
  ctx.strokeStyle = level === 3 ? '#FACC15' : '#FB923C';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Heavy bronze-iron mortar barrel pointing slightly up
  const recoilY = Math.sin(fireAnim * Math.PI) * 5;
  ctx.save();
  ctx.translate(0, recoilY);
  const bg = ctx.createLinearGradient(-10, -18, 10, 4);
  bg.addColorStop(0, '#57534E');
  bg.addColorStop(0.5, '#A8A29E');
  bg.addColorStop(1, '#292524');
  ctx.fillStyle = bg;
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-9, -20, 18, 22, 6);
  ctx.fill();
  ctx.stroke();

  // Glowing molten cannon mouth
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.ellipse(0, -18, 7, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = fireAnim > 0.2 ? '#FEF08A' : '#EA580C';
  ctx.beginPath();
  ctx.ellipse(0, -18, 4.5, 2.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export const ThroneDefenderGame: React.FC<ThroneDefenderGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const [started, setStarted] = useState(false);
  const [mapId, setMapId] = useState<ThroneMapId>('emerald');
  const [diffId, setDiffId] = useState<ThroneDifficultyId>('normal');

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

  const [victoryPrompt, setVictoryPrompt] = useState<{ score: number; kills: number } | null>(null);

  const [hud, setHud] = useState({
    gold: 135,
    hp: 10,
    maxHp: 10,
    wave: 1,
    endless: false,
    score: 0,
    nextWaveIn: 0,
    nextWaveHint: '',
    meteorCdSec: 0,
    iceNovaCdSec: 0,
    towersSnapshot: [] as Array<{
      spotIdx: number;
      type: TowerType;
      level: number;
      priority: TargetPriority;
      totalSpent: number;
    }>,
  });

  const actionsRef = useRef<{
    build: (spotIdx: number, type: TowerType) => void;
    upgrade: (spotIdx: number) => void;
    togglePriority: (spotIdx: number) => void;
    sell: (spotIdx: number) => void;
    sendNextWave: () => void;
    castMeteor: (x: number, y: number) => void;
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
    const diff = DIFFICULTIES[diffId];
    const totalMult = map.scoreMult * diff.scoreMult;
    const smoothRoad = buildSmoothPath(map.rawWaypoints, 26);

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = MAP_W * dpr;
    canvas.height = MAP_H * dpr;

    // Pre-render the ultra-detailed illustrated Kingdom-Rush battlefield ONCE!
    const mapOffscreen = renderThroneMapOffscreen(map, smoothRoad, dpr);

    preloadArcadeSprites(SPRITE_PATHS);
    const throneImg = getArcadeSprite('/vocab-game/word-throne.png');
    const goblinImg = getArcadeSprite('/vocab-game/sprite-goblin.png');
    const orcImg = getArcadeSprite('/vocab-game/sprite-orc.png');
    const shamanImg = getArcadeSprite('/vocab-game/sprite-shaman.png');
    const dragonImg = getArcadeSprite('/vocab-game/boss-dragon.png');
    const towerImgs: Partial<Record<TowerType, HTMLImageElement>> = {
      arrow: getArcadeSprite('/vocab-game/sprite-tower-arrow.png'),
      ice: getArcadeSprite('/vocab-game/sprite-tower-ice.png'),
      bolt: getArcadeSprite('/vocab-game/arcade-tower.png'),
    };

    sfxStart();
    const juice = new JuiceSystem();

    // Ambient drifting fireflies / volcanic embers
    const ambientMotes = Array.from({ length: 24 }, () => ({
      x: Math.random() * MAP_W,
      y: Math.random() * MAP_H,
      vx: (Math.random() - 0.5) * 14,
      vy: map.theme === 'volcano' ? -(14 + Math.random() * 20) : (Math.random() - 0.5) * 10,
      r: 1.3 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
    }));

    const towers: Tower[] = [];
    const creeps: Creep[] = [];
    const projectiles: Projectile[] = [];
    const arcs: LightningArc[] = [];
    const meteors: FallingMeteor[] = [];

    let gold = diff.startGold;
    let throneHp = diff.startHp;
    let wave = 0;
    let endlessMode = false;
    let waitingVictoryChoice = false;
    let score = 0;
    let kills = 0;
    let nextCreepId = 1;
    let waveQueue: CreepKind[] = [];
    let currentSpawnInterval = 0.65;
    let spawnTimer = 0;
    let interWaveTimer = 3.2;
    let meteorCd = 0;
    let iceNovaCd = 0;
    let waveBanner = { text: '', sub: '', life: 0, isBoss: false };
    let gameOver = false;
    let hudTimer = 0;

    const syncHudNow = () => {
      const nextSpec = getWaveSpec(wave + 1);
      setHud({
        gold,
        hp: throneHp,
        maxHp: diff.startHp,
        wave: Math.max(1, wave),
        endless: endlessMode,
        score,
        nextWaveIn:
          !waitingVictoryChoice && waveQueue.length === 0 && creeps.length === 0 && (endlessMode || wave < CAMPAIGN_WAVES)
            ? Math.ceil(interWaveTimer)
            : 0,
        nextWaveHint: nextSpec.hint,
        meteorCdSec: Math.ceil(meteorCd),
        iceNovaCdSec: Math.ceil(iceNovaCd),
        towersSnapshot: towers.map(t => ({
          spotIdx: t.spotIdx,
          type: t.type,
          level: t.level,
          priority: t.priority,
          totalSpent: t.totalSpent,
        })),
      });
    };

    const startWave = (num: number) => {
      wave = num;
      const spec = getWaveSpec(num);
      waveQueue = spec.queue.slice();
      currentSpawnInterval = spec.spawnInterval / (diff.speedMult > 1.1 ? 1.08 : 1);
      spawnTimer = 0.25;
      waveBanner = {
        text: `WELLE ${num}: ${spec.title}`,
        sub: spec.hint,
        life: spec.isBossWave ? 2.4 : 1.85,
        isBoss: spec.isBossWave,
      };
      if (spec.isBossWave) {
        sfxBossWarn();
        juice.addShake(7);
      }
      syncHudNow();
    };

    const spawnCreep = (kind: CreepKind) => {
      // Exponential scaling so waves 5..12+ get genuinely fierce!
      const waveScale = Math.pow(1.24, wave - 1) * diff.hpMult;
      const spdScale = diff.speedMult * (1 + Math.min(0.28, (wave - 1) * 0.016));
      const base =
        kind === 'dragon'
          ? { hp: Math.round(285 * waveScale), speed: 46 * spdScale, armor: 0.15, slowResist: 0.48, reward: 55, damage: 4, r: 23 }
          : kind === 'orc'
            ? { hp: Math.round(92 * waveScale), speed: 50 * spdScale, armor: 0.42, slowResist: 0.15, reward: 18, damage: 1, r: 16 }
            : kind === 'shaman'
              ? { hp: Math.round(68 * waveScale), speed: 60 * spdScale, armor: 0, slowResist: 0.1, reward: 22, damage: 1, r: 15 }
              : kind === 'runner'
                ? { hp: Math.round(36 * waveScale), speed: 102 * spdScale, armor: 0, slowResist: 0, reward: 12, damage: 1, r: 12 }
                : { hp: Math.round(46 * waveScale), speed: 74 * spdScale, armor: 0, slowResist: 0, reward: 11, damage: 1, r: 13 };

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
        slowResist: base.slowResist,
        slowTimer: 0,
        freezeTimer: 0,
        healCd: 2.6 + Math.random() * 1.4,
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
      applySlow = false,
      freezeSec = 0
    ) => {
      if (c.hp <= 0) return;
      const armorFactor = damageType === 'physical' ? 1 - c.armor : 1;
      const dmg = Math.max(1, Math.round(rawDmg * armorFactor));
      c.hp -= dmg;
      c.hitFlash = 0.09;
      if (applySlow) {
        c.slowTimer = Math.max(c.slowTimer, 2.4 * (1 - c.slowResist));
      }
      if (freezeSec > 0) {
        c.freezeTimer = Math.max(c.freezeTimer, freezeSec * (1 - c.slowResist * 0.65));
      }
      // Dragon Enrage Sprint below 35% HP!
      if (c.kind === 'dragon' && !c.enraged && c.hp > 0 && c.hp <= c.maxHp * 0.35) {
        c.enraged = true;
        c.speed *= 1.32;
        juice.addWave(c.x, c.y, 55, '#F97316', 0.35, 3);
        juice.addPopup(c.x, c.y - 26, '🔥 DRACHEN-WUT!', '#FB923C', 13);
      }

      if (c.hp <= 0) {
        kills += 1;
        gold += c.reward;
        const basePts =
          c.kind === 'dragon' ? 420 : c.kind === 'orc' ? 85 : c.kind === 'shaman' ? 80 : c.kind === 'runner' ? 55 : 40;
        score += Math.round(basePts * totalMult);
        sfxExplosion(c.kind === 'dragon');
        if (c.kind === 'dragon') {
          juice.addHitStop(0.065);
          juice.addShake(16);
          juice.addFlash('#FEF08A', 0.28);
          juice.addWave(c.x, c.y, 105, '#FACC15', 0.52, 5);
          juice.burst(c.x, c.y, '#FACC15', { count: 36, speed: 240, shape: 'star', secondaryColor: '#FB7185' });
          juice.addPopup(c.x, c.y - 16, `🐉 DRACHE BESIEGT! +${c.reward}🪙`, '#FEF08A', 14, 1.2);
        } else {
          juice.burst(c.x, c.y, c.kind === 'shaman' ? '#C084FC' : c.kind === 'runner' ? '#F43F5E' : '#34D399', {
            count: 11,
            speed: 125,
            shape: 'star',
          });
          juice.addPopup(c.x, c.y - 12, `+${c.reward}🪙`, '#FEF08A', 11.5, 0.65);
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
        towers.push({
          spotIdx,
          x: spot.x,
          y: spot.y,
          type,
          level: 1,
          priority: type === 'bolt' || type === 'arrow' ? 'first' : 'first',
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
        if (gameOver || waitingVictoryChoice) return;
        const t = towers.find(item => item.spotIdx === spotIdx);
        if (!t || t.level >= 3) return;
        const upgCost = Math.round(TOWER_META[t.type].cost * (t.level === 1 ? 0.95 : 1.4));
        if (gold < upgCost) return;
        gold -= upgCost;
        t.level += 1;
        t.totalSpent += upgCost;
        sfxLevelUp();
        juice.addWave(t.x, t.y, 62, '#FACC15', 0.42, 4);
        juice.burst(t.x, t.y, '#FACC15', { count: 22, speed: 145, shape: 'star' });
        juice.addPopup(t.x, t.y - 28, `★ STUFE ${t.level}!`, '#FEF08A', 14);
        setSelectedSpot(null);
        syncHudNow();
      },
      togglePriority: (spotIdx: number) => {
        const t = towers.find(item => item.spotIdx === spotIdx);
        if (!t) return;
        t.priority = t.priority === 'first' ? 'strongest' : 'first';
        sfxCoin(1);
        syncHudNow();
      },
      sell: (spotIdx: number) => {
        if (gameOver || waitingVictoryChoice) return;
        const idx = towers.findIndex(item => item.spotIdx === spotIdx);
        if (idx === -1) return;
        const refund = Math.round(towers[idx].totalSpent * 0.72);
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
          gold += 18;
          sfxCoin(2);
          juice.addPopup(MAP_W - 88, 48, '+18 🪙 FRÜHSTART', '#FEF08A', 13);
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
          damage: Math.round((125 + wave * 34) * Math.pow(1.12, Math.max(0, wave - 4))),
        });
        sfxMeteorStrike();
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
        const frostDmg = Math.round(30 + wave * 12);
        for (const c of creeps) {
          if (c.hp <= 0) continue;
          damageCreep(c, frostDmg, 'magic', true, 2.7);
          juice.burst(c.x, c.y, '#BAE6FD', { count: 7, speed: 95, shape: 'shard' });
        }
        syncHudNow();
      },
      claimVictory: () => {
        if (gameOver) return;
        gameOver = true;
        const victoryBonus = Math.round((1200 + throneHp * 110) * totalMult);
        score += victoryBonus;
        sfxLevelUp();
        setVictoryPrompt(null);
        finishRef.current(
          score,
          `🏆 THRON GERETTET! ${map.name} (${diff.name}) · ${kills} Gegner`
        );
      },
      continueEndless: () => {
        endlessMode = true;
        waitingVictoryChoice = false;
        setVictoryPrompt(null);
        gold += 90;
        interWaveTimer = 4.0;
        sfxLevelUp();
        juice.addPopup(MAP_W / 2, MAP_H * 0.4, '🔥 ENDLOS-MODUS! +90 🪙', '#FEF08A', 17, 1.3);
        syncHudNow();
      },
    };

    const onCanvasClick = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const cx = ((e.clientX - rect.left) / rect.width) * MAP_W;
      const cy = ((e.clientY - rect.top) / rect.height) * MAP_H;

      if (meteorAimRef.current) {
        actionsRef.current?.castMeteor(cx, cy);
        return;
      }

      let hit: number | null = null;
      map.buildSpots.forEach((spot, idx) => {
        if (Math.hypot(cx - spot.x, cy - spot.y) <= 27) hit = idx;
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
      if (pausedRef.current || gameOver || waitingVictoryChoice) return;

      const frozen = juice.consumeHitStop(rawDt);
      const dt = frozen ? 0 : rawDt * (fastRef.current ? 1.85 : 1);

      if (!frozen) {
        if (waveBanner.life > 0) waveBanner.life = Math.max(0, waveBanner.life - rawDt);
        if (meteorCd > 0) meteorCd = Math.max(0, meteorCd - dt);
        if (iceNovaCd > 0) iceNovaCd = Math.max(0, iceNovaCd - dt);

        for (const m of ambientMotes) {
          m.x += m.vx * rawDt;
          m.y += m.vy * rawDt;
          if (m.y < -10) {
            m.y = MAP_H + 10;
            m.x = Math.random() * MAP_W;
          }
          if (m.y > MAP_H + 10) m.y = -10;
          if (m.x < -10) m.x = MAP_W + 10;
          if (m.x > MAP_W + 10) m.x = -10;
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
                damageCreep(c, m.damage, 'explosive', false);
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

        // Wave scheduling
        if (waveQueue.length > 0) {
          spawnTimer -= dt;
          if (spawnTimer <= 0) {
            const next = waveQueue.shift()!;
            spawnCreep(next);
            spawnTimer = next === 'dragon' ? 1.35 : next === 'runner' ? currentSpawnInterval * 0.72 : currentSpawnInterval;
          }
        } else if (creeps.length === 0) {
          if (!endlessMode && wave >= CAMPAIGN_WAVES) {
            waitingVictoryChoice = true;
            sfxLevelUp();
            const previewScore = score + Math.round((1200 + throneHp * 110) * totalMult);
            setVictoryPrompt({ score: previewScore, kills });
            syncHudNow();
            return;
          }
          interWaveTimer -= dt;
          if (interWaveTimer <= 0) {
            interWaveTimer = 5.5;
            startWave(wave + 1);
          }
        }

        // Move creeps + Shaman Healing Aura!
        for (let i = creeps.length - 1; i >= 0; i -= 1) {
          const c = creeps[i];
          if (c.hp <= 0) {
            creeps.splice(i, 1);
            continue;
          }
          if (c.slowTimer > 0) c.slowTimer = Math.max(0, c.slowTimer - dt);
          if (c.freezeTimer > 0) c.freezeTimer = Math.max(0, c.freezeTimer - dt);
          if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - rawDt);

          // Dark Shaman heals nearby wounded allies!
          if (c.kind === 'shaman' && c.freezeTimer <= 0) {
            c.healCd -= dt;
            if (c.healCd <= 0) {
              c.healCd = 3.6;
              let healedAny = false;
              for (const ally of creeps) {
                if (ally.hp > 0 && ally.hp < ally.maxHp && Math.hypot(ally.x - c.x, ally.y - c.y) <= 78) {
                  ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.18));
                  healedAny = true;
                }
              }
              if (healedAny) {
                sfxHeal();
                juice.addWave(c.x, c.y, 76, '#34D399', 0.45, 3);
                juice.addPopup(c.x, c.y - 20, '+HEILUNG!', '#6EE7B7', 11.5, 0.75);
              }
            }
          }

          if (c.freezeTimer > 0) continue; // Frozen solid!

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
              finishRef.current(
                score,
                `${map.name} (${diff.name}) · Welle ${wave} · ${kills} Gegner besiegt`
              );
              return;
            }
            continue;
          }

          const dx = wp.x - c.x;
          const dy = wp.y - c.y;
          const dist = Math.hypot(dx, dy);
          if (Math.abs(dx) > 0.6) c.facing = dx > 0 ? 1 : -1;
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

        // Towers aim & fire (respecting Target Priority!)
        for (const t of towers) {
          if (t.fireAnim > 0) t.fireAnim = Math.max(0, t.fireAnim - dt * 5);
          if (t.cooldown > 0) t.cooldown -= dt;
          if (t.cooldown > 0) continue;

          const meta = TOWER_META[t.type];
          const range = meta.range + (t.level - 1) * 16;
          const dmg = Math.round(meta.damage * (1 + (t.level - 1) * 0.72));

          const inRange = creeps.filter(c => c.hp > 0 && Math.hypot(c.x - t.x, c.y - t.y) <= range);
          if (inRange.length === 0) continue;

          inRange.sort((a, b) =>
            t.priority === 'strongest' ? b.hp - a.hp : b.wpIndex - a.wpIndex
          );
          const best = inRange[0];

          t.cooldown = meta.rate * (1 - (t.level - 1) * 0.12);
          t.fireAnim = 1;

          if (t.type === 'bolt') {
            sfxZap();
            const hitTargets: Creep[] = [best];
            const maxChain = 2 + t.level;
            let anchor = best;
            while (hitTargets.length < maxChain) {
              let nextHop: Creep | null = null;
              let bestDist = 102;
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
              damageCreep(target, Math.round(dmg * (idx === 0 ? 1 : 0.75)), 'magic', false);
              juice.burst(target.x, target.y, '#FEF08A', { count: 5, speed: 95, size: 2.2 });
            });
          } else if (t.type === 'mortar') {
            sfxCannon();
            juice.burst(t.x, t.y - 18, '#FB923C', { count: 7, speed: 80, size: 3.5, shape: 'smoke' });
            const dx = best.x - t.x;
            const dy = best.y - (t.y - 16);
            const len = Math.hypot(dx, dy) || 1;
            const speed = 265;
            projectiles.push({
              x: t.x,
              y: t.y - 16,
              vx: (dx / len) * speed,
              vy: (dy / len) * speed,
              targetId: best.id,
              targetX: best.x,
              targetY: best.y,
              speed,
              damage: dmg,
              kind: 'mortar',
              splashR: 54 + t.level * 10,
              freezeSec: 0,
              color: '#FB923C',
            });
          } else if (t.type === 'ice') {
            sfxFreeze();
            const dx = best.x - t.x;
            const dy = best.y - (t.y - 12);
            const len = Math.hypot(dx, dy) || 1;
            projectiles.push({
              x: t.x,
              y: t.y - 12,
              vx: (dx / len) * 340,
              vy: (dy / len) * 340,
              targetId: best.id,
              targetX: best.x,
              targetY: best.y,
              speed: 340,
              damage: dmg,
              kind: 'ice',
              splashR: 48 + t.level * 6,
              freezeSec: t.level === 3 ? 0.85 : 0,
              color: '#38BDF8',
            });
          } else {
            // Arrow Watchtower (Lv 3 shoots a double volley!)
            sfxLaser();
            const targets = t.level === 3 ? inRange.slice(0, 2) : [best];
            for (const tgt of targets) {
              const dx = tgt.x - t.x;
              const dy = tgt.y - (t.y - 12);
              const len = Math.hypot(dx, dy) || 1;
              projectiles.push({
                x: t.x,
                y: t.y - 12,
                vx: (dx / len) * 470,
                vy: (dy / len) * 470,
                targetId: tgt.id,
                targetX: tgt.x,
                targetY: tgt.y,
                speed: 470,
                damage: dmg,
                kind: 'arrow',
                splashR: 0,
                freezeSec: 0,
                color: '#34D399',
              });
            }
          }
        }

        // Move projectiles
        for (let i = projectiles.length - 1; i >= 0; i -= 1) {
          const pr = projectiles[i];
          const target = creeps.find(c => c.id === pr.targetId && c.hp > 0);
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
            if (pr.kind === 'mortar') {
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
                  damageCreep(c, pr.damage, 'explosive', false);
                }
              }
            } else if (pr.kind === 'ice') {
              juice.addWave(pr.targetX, pr.targetY, pr.splashR, '#38BDF8', 0.34, 3);
              juice.burst(pr.targetX, pr.targetY, '#7DD3FC', { count: 12, speed: 120, shape: 'shard' });
              for (const c of creeps) {
                if (c.hp > 0 && Math.hypot(c.x - pr.targetX, c.y - pr.targetY) <= pr.splashR) {
                  damageCreep(c, pr.damage, 'magic', true, pr.freezeSec);
                }
              }
            } else if (target) {
              damageCreep(target, pr.damage, 'physical', false);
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

      // 1. Blit Ultra-Detailed Pre-Rendered Illustrated Map (< 0.2ms!)
      ctx.drawImage(mapOffscreen, 0, 0, MAP_W, MAP_H);

      // 2. Animated Water Ripples / Lava Glow Pulse along River!
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = map.theme === 'volcano' ? 'rgba(254, 240, 138, 0.52)' : 'rgba(224, 242, 254, 0.5)';
      ctx.lineWidth = map.theme === 'volcano' ? 4 : 3;
      ctx.setLineDash([8, 22]);
      ctx.lineDashOffset = -ts / (map.theme === 'volcano' ? 50 : 28);
      ctx.beginPath();
      map.riverPoints.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.restore();

      // 3. Scorch Decals (Meteors & Mortar Blasts)
      juice.renderDecals(ctx);

      // 4. Flickering Campfire Torches & Waving Citadel Banners
      for (const tc of map.torches) {
        const fl = 0.8 + 0.25 * Math.sin(ts / 95 + tc.x);
        const tg = ctx.createRadialGradient(tc.x, tc.y, 2, tc.x, tc.y, 20 * fl);
        tg.addColorStop(0, 'rgba(251, 191, 36, 0.62)');
        tg.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(tc.x, tc.y, 20 * fl, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(tc.x, tc.y, 2.8 * fl, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Swirling Enemy Spawn Portal
      drawMagicPortal(ctx, map.spawnPos.x, map.spawnPos.y, 21, '#F472B6', '#9333EA', ts);

      // 6. Radiant Golden Word Throne + Animated Golden Aura
      ctx.save();
      ctx.translate(map.thronePos.x, map.thronePos.y);
      const tPulse = 1 + Math.sin(ts / 280) * 0.08;
      const tg = ctx.createRadialGradient(0, 0, 8, 0, 0, 46 * tPulse);
      tg.addColorStop(0, 'rgba(250, 204, 21, 0.5)');
      tg.addColorStop(0.65, 'rgba(250, 204, 21, 0.14)');
      tg.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(0, 0, 46 * tPulse, 0, Math.PI * 2);
      ctx.fill();
      if (isSpriteReady(throneImg)) ctx.drawImage(throneImg, -33, -36, 66, 66);
      ctx.restore();

      // 7. Build Spots & 4 Tower Types (3 Real 3D Sprites + Detailed 3D Siege Mortar!)
      map.buildSpots.forEach((spot, idx) => {
        const built = towers.find(t => t.spotIdx === idx);
        const isSel = selectedSpotRef.current === idx && !meteorAimRef.current;

        if (isSel) {
          const r = built ? TOWER_META[built.type].range + (built.level - 1) * 16 : 124;
          ctx.fillStyle = built ? 'rgba(129, 140, 248, 0.16)' : 'rgba(250, 204, 21, 0.1)';
          ctx.strokeStyle = built ? 'rgba(199, 210, 254, 0.72)' : 'rgba(250, 204, 21, 0.52)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(spot.x, spot.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        if (!built) {
          ctx.save();
          ctx.fillStyle = isSel ? 'rgba(250, 204, 21, 0.35)' : 'rgba(15, 23, 42, 0.45)';
          ctx.strokeStyle = isSel ? '#FACC15' : 'rgba(254, 240, 138, 0.55)';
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
          const meta = TOWER_META[built.type];
          const recoilScale = 1 + Math.sin(built.fireAnim * Math.PI) * 0.13;
          const levelScale = 1 + (built.level - 1) * 0.08;
          ctx.save();
          ctx.translate(built.x, built.y);

          if (built.level >= 2 || isSel) {
            ctx.strokeStyle = isSel ? '#FFFFFF' : built.level === 3 ? '#FACC15' : meta.color;
            ctx.lineWidth = built.level === 3 ? 2.6 : 1.8;
            ctx.beginPath();
            ctx.ellipse(0, 10, 24, 13, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.scale(recoilScale * levelScale, recoilScale * levelScale);
          if (built.type === 'mortar') {
            drawMortarTower(ctx, built.level, built.fireAnim);
          } else {
            const spr = towerImgs[built.type];
            if (isSpriteReady(spr)) ctx.drawImage(spr, -25, -31, 50, 50);
          }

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

          ctx.font = '900 10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FEF08A';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 3;
          ctx.strokeText('★'.repeat(built.level), built.x, built.y + 23);
          ctx.fillText('★'.repeat(built.level), built.x, built.y + 23);
        }
      });

      // 8. 3D Sprite Creeps (Goblin, Shadow Runner, Armored Orc, Healer Shaman, Boss Dragon)
      for (const c of creeps) {
        if (c.hp <= 0) continue;
        const bob = c.freezeTimer > 0 ? 0 : Math.abs(Math.sin(c.walkPhase)) * (c.kind === 'dragon' ? 5 : 3.6);
        ctx.save();
        ctx.translate(c.x, c.y);

        // Ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.44)';
        ctx.beginPath();
        ctx.ellipse(0, c.r * 0.65, c.r * 0.92, c.r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();

        // Special Enemy Auras
        if (c.kind === 'dragon') {
          const da = ctx.createRadialGradient(0, -bob, 6, 0, -bob, c.r * 1.8);
          da.addColorStop(0, c.enraged ? 'rgba(239, 68, 68, 0.72)' : 'rgba(249, 115, 22, 0.5)');
          da.addColorStop(1, 'rgba(249, 115, 22, 0)');
          ctx.fillStyle = da;
          ctx.beginPath();
          ctx.arc(0, -bob, c.r * 1.8, 0, Math.PI * 2);
          ctx.fill();
        } else if (c.kind === 'runner') {
          // Dark crimson speed aura
          const ra = ctx.createRadialGradient(0, -bob, 2, 0, -bob, c.r * 1.5);
          ra.addColorStop(0, 'rgba(244, 63, 94, 0.55)');
          ra.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = ra;
          ctx.beginPath();
          ctx.arc(0, -bob, c.r * 1.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (c.kind === 'shaman') {
          // Emerald healing staff aura
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
          ctx.lineWidth = 1.5;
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
                : goblinImg;
        const sz =
          c.kind === 'dragon'
            ? 60
            : c.kind === 'orc'
              ? 41
              : c.kind === 'shaman'
                ? 39
                : c.kind === 'runner'
                  ? 31
                  : 35;

        ctx.save();
        ctx.translate(0, -bob - 3);
        ctx.scale(c.facing, 1);
        if (isSpriteReady(spr)) ctx.drawImage(spr, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();

        // Ice Cube Freeze Overlay OR Frost Chill Ring
        if (c.freezeTimer > 0) {
          ctx.fillStyle = 'rgba(125, 211, 252, 0.42)';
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

        // Crisp HP Bar + Armor Shield Icon on Armored Orcs
        const bw = c.kind === 'dragon' ? 50 : 30;
        const pct = Math.max(0, c.hp / c.maxHp);
        const barY = c.y - (c.kind === 'dragon' ? 36 : 25);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.beginPath();
        ctx.roundRect(c.x - bw / 2, barY, bw, 5, 3);
        ctx.fill();
        ctx.fillStyle = pct > 0.5 ? '#34D399' : pct > 0.25 ? '#FACC15' : '#FB7185';
        ctx.beginPath();
        ctx.roundRect(c.x - bw / 2, barY, bw * pct, 5, 3);
        ctx.fill();
        if (c.armor >= 0.3) {
          ctx.fillStyle = '#CBD5E1';
          ctx.beginPath();
          ctx.arc(c.x - bw / 2 - 5, barY + 2.5, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 9. Projectiles (Arrows, Frost Orbs, Fiery Mortar Shells)
      for (const pr of projectiles) {
        ctx.save();
        if (pr.kind === 'mortar') {
          ctx.fillStyle = '#1C1917';
          ctx.strokeStyle = '#FB923C';
          ctx.shadowColor = '#F97316';
          ctx.shadowBlur = 12;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(pr.x - 2, pr.y - 2, 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (pr.kind === 'arrow') {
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

      // 10. Forked Chain Lightning Bolts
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

      // 11. Blazing Falling Meteors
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

      // 12. Ambient Floating Fireflies / Volcanic Embers
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const m of ambientMotes) {
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(ts / 420 + m.phase));
        ctx.fillStyle = map.theme === 'volcano' ? `rgba(251, 146, 60, ${tw * 0.72})` : `rgba(254, 240, 138, ${tw * 0.55})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (meteorAimRef.current) {
        ctx.save();
        ctx.strokeStyle = `rgba(251, 146, 60, ${0.55 + 0.35 * Math.sin(ts / 120)})`;
        ctx.lineWidth = 5;
        ctx.strokeRect(3, 3, MAP_W - 6, MAP_H - 6);
        ctx.restore();
      }

      juice.renderWorld(ctx);

      // Wave / Boss Tactical Announcement Banner
      if (waveBanner.life > 0) {
        const alpha = Math.min(1, waveBanner.life * 1.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = waveBanner.isBoss ? 'rgba(153, 27, 27, 0.9)' : 'rgba(15, 23, 42, 0.88)';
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
    };
  }, [started, mapId, diffId]);

  /* =========================================================================
   * PRE-GAME MAP & DIFFICULTY SELECTOR
   * ========================================================================= */
  if (!started) {
    return (
      <div
        style={{
          width: '100%',
          maxWidth: '430px',
          margin: '0 auto',
          padding: '1.2rem',
          borderRadius: '26px',
          background: 'linear-gradient(155deg, #17153B 0%, #312E81 52%, #4C1D95 100%)',
          border: '2px solid rgba(167, 139, 250, 0.55)',
          boxShadow: '0 18px 40px rgba(15, 23, 42, 0.5)',
          color: '#FFFFFF',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
        }}
      >
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' }}>
          <img
            src="/vocab-game/word-throne.png"
            alt=""
            style={{ width: '58px', height: '58px', objectFit: 'contain', filter: 'drop-shadow(0 6px 14px rgba(250,204,21,0.5))' }}
          />
          <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.08em', color: '#FEF08A' }}>
            THRON-VERTEIDIGER DELUXE
          </div>
          <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 900 }}>Schlachtfeld & Schwierigkeit wählen</h3>
        </div>

        {/* Map Selector */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.06em', color: '#C4B5FD', textTransform: 'uppercase' }}>
            1. Schlachtfeld
          </div>
          {(['emerald', 'volcano'] as const).map(id => {
            const m = THRONE_MAPS[id];
            const active = mapId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMapId(id)}
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: '16px',
                  border: active ? `2px solid ${m.badgeColor}` : '1.5px solid rgba(255,255,255,0.16)',
                  background: active ? 'rgba(15, 23, 42, 0.78)' : 'rgba(15, 23, 42, 0.4)',
                  color: '#FFFFFF',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.7rem',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <span style={{ fontSize: '26px' }}>{m.emoji}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '13.5px', fontWeight: 900 }}>{m.name}</div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#CBD5E1' }}>{m.subtitle}</div>
                </div>
                {active && (
                  <span style={{ padding: '2px 8px', borderRadius: 99, background: m.badgeColor, color: '#0F172A', fontSize: '10.5px', fontWeight: 900 }}>
                    AKTIV
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Difficulty Selector */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.06em', color: '#C4B5FD', textTransform: 'uppercase' }}>
            2. Schwierigkeitsgrad (12 Wellen + Endlos-Modus)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem' }}>
            {(['normal', 'hard', 'nightmare'] as const).map(id => {
              const d = DIFFICULTIES[id];
              const active = diffId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDiffId(id)}
                  style={{
                    padding: '0.6rem 0.4rem',
                    borderRadius: '14px',
                    border: active ? `2px solid ${d.color}` : '1.5px solid rgba(255,255,255,0.15)',
                    background: active ? 'rgba(15, 23, 42, 0.85)' : 'rgba(15, 23, 42, 0.4)',
                    color: '#FFFFFF',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '3px',
                    textAlign: 'center',
                  }}
                >
                  <span style={{ fontSize: '20px' }}>{d.emoji}</span>
                  <span style={{ fontSize: '12px', fontWeight: 900, color: active ? d.color : '#FFFFFF' }}>{d.name}</span>
                  <span style={{ fontSize: '9.5px', fontWeight: 700, color: '#CBD5E1', lineHeight: 1.2 }}>{d.desc}</span>
                </button>
              );
            })}
          </div>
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
  const upgradeCost = activeTower
    ? Math.round(TOWER_META[activeTower.type].cost * (activeTower.level === 1 ? 0.95 : 1.4))
    : 0;
  const meteorReady = hud.meteorCdSec <= 0;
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
        <span style={{ color: '#FDA4AF' }}>👑 {hud.hp}/{hud.maxHp}</span>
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
            border: meteorAim ? '2.5px solid #FB923C' : '2px solid rgba(168, 85, 247, 0.55)',
            boxShadow: meteorAim ? '0 0 28px rgba(251, 146, 60, 0.55)' : '0 18px 40px rgba(15, 23, 42, 0.55)',
            touchAction: 'none',
            userSelect: 'none',
            display: 'block',
            cursor: meteorAim ? 'crosshair' : 'pointer',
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
            <FastForward size={13} /> Welle {hud.wave + 1} starten (+18 🪙)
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
                🔥 ENDLOS-MODUS (Welle 13+ · +90 🪙)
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

      {/* 2 Active Hero Spells: Meteor Strike & Map-Wide Ice Nova */}
      <div style={{ width: '100%', maxWidth: '420px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
        <button
          type="button"
          disabled={!meteorReady}
          onClick={() => {
            setSelectedSpot(null);
            setMeteorAim(v => !v);
          }}
          style={{
            height: '38px',
            borderRadius: '13px',
            border: meteorAim
              ? '2px solid #FEF08A'
              : meteorReady
                ? '1.5px solid rgba(251, 146, 60, 0.75)'
                : '1px solid rgba(255,255,255,0.14)',
            background: meteorAim
              ? 'linear-gradient(180deg, #FB923C, #DC2626)'
              : meteorReady
                ? 'linear-gradient(180deg, rgba(249, 115, 22, 0.35), rgba(185, 28, 28, 0.45))'
                : 'rgba(15, 23, 42, 0.78)',
            color: meteorReady ? '#FEF08A' : '#94A3B8',
            fontSize: '12px',
            fontWeight: 900,
            fontFamily: 'inherit',
            cursor: meteorReady ? 'pointer' : 'default',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.35rem',
          }}
        >
          <Flame size={14} />
          {meteorAim ? '🎯 Ziel tippen!' : meteorReady ? '☄️ Meteor bereit' : `☄️ ${hud.meteorCdSec}s`}
        </button>

        <button
          type="button"
          disabled={!iceNovaReady}
          onClick={() => actionsRef.current?.castIceNova()}
          style={{
            height: '38px',
            borderRadius: '13px',
            border: iceNovaReady ? '1.5px solid rgba(56, 189, 248, 0.75)' : '1px solid rgba(255,255,255,0.14)',
            background: iceNovaReady
              ? 'linear-gradient(180deg, rgba(14, 165, 233, 0.35), rgba(29, 78, 216, 0.45))'
              : 'rgba(15, 23, 42, 0.78)',
            color: iceNovaReady ? '#E0F2FE' : '#94A3B8',
            fontSize: '12px',
            fontWeight: 900,
            fontFamily: 'inherit',
            cursor: iceNovaReady ? 'pointer' : 'default',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.35rem',
          }}
        >
          <Snowflake size={14} />
          {iceNovaReady ? '❄️ Eis-Nova bereit' : `❄️ ${hud.iceNovaCdSec}s`}
        </button>
      </div>

      {/* Contextual Build (4 Towers!) / Upgrade / Priority Bar */}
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
          <div style={{ textAlign: 'center', fontSize: '11.5px', fontWeight: 800, color: '#C4B5FD' }}>
            {hud.nextWaveHint ? (
              <span>Nächste Welle: <strong style={{ color: '#FEF08A' }}>{hud.nextWaveHint}</strong></span>
            ) : (
              <span>Tippe auf ein <strong style={{ color: '#FEF08A' }}>+ Feld</strong> zum Bauen oder auf einen Turm zum Upgraden!</span>
            )}
          </div>
        ) : activeTower ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '12px', fontWeight: 900, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <img src={TOWER_META[activeTower.type].imgSrc} alt="" style={{ width: '26px', height: '26px', objectFit: 'contain' }} />
              {TOWER_META[activeTower.type].name} Lv.{activeTower.level}
            </div>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => actionsRef.current?.togglePriority(selectedSpot)}
                title="Ziel-Priorität umschalten"
                style={{
                  height: '34px',
                  padding: '0 0.6rem',
                  borderRadius: '10px',
                  border: '1px solid rgba(167,139,250,0.45)',
                  background: 'rgba(139, 92, 246, 0.22)',
                  color: '#E9D5FF',
                  fontSize: '11px',
                  fontWeight: 900,
                  fontFamily: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  cursor: 'pointer',
                }}
              >
                <Crosshair size={12} /> {activeTower.priority === 'first' ? 'Erster' : 'Stärkster'}
              </button>
              {activeTower.level < 3 && (
                <button
                  type="button"
                  disabled={hud.gold < upgradeCost}
                  onClick={() => actionsRef.current?.upgrade(selectedSpot)}
                  style={{
                    height: '34px',
                    padding: '0 0.7rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: hud.gold >= upgradeCost ? 'linear-gradient(180deg, #34D399, #059669)' : 'rgba(255,255,255,0.1)',
                    color: hud.gold >= upgradeCost ? '#022C22' : '#94A3B8',
                    fontSize: '11.5px',
                    fontWeight: 900,
                    fontFamily: 'inherit',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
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
                  padding: '0 0.6rem',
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
                <Trash2 size={12} /> +{Math.round(activeTower.totalSpent * 0.72)}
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
