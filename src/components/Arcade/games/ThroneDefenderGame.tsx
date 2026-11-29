import React, { useEffect, useRef, useState } from 'react';
import { FastForward, Pause, Play, Trash2, TrendingUp } from 'lucide-react';
import {
  sfxCoin,
  sfxExplosion,
  sfxFreeze,
  sfxGameOver,
  sfxHit,
  sfxLaser,
  sfxPowerup,
  sfxStart,
  sfxZap,
} from '../arcadeSounds';

interface ThroneDefenderGameProps {
  onFinish: (score: number, stats: string) => void;
}

type TowerType = 'arrow' | 'ice' | 'bolt';

interface Tower {
  spotIdx: number;
  x: number;
  y: number;
  type: TowerType;
  level: number; // 1..3
  cooldown: number;
  totalSpent: number;
}

interface Creep {
  id: number;
  kind: 'goblin' | 'orc' | 'shaman' | 'dragon';
  x: number;
  y: number;
  wpIndex: number;
  hp: number;
  maxHp: number;
  speed: number;
  slowTimer: number;
  reward: number;
  damage: number;
  r: number;
}

interface Projectile {
  x: number;
  y: number;
  targetId: number;
  speed: number;
  damage: number;
  kind: 'arrow' | 'ice';
  color: string;
}

interface LightningArc {
  points: Array<{ x: number; y: number }>;
  life: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

const W = 400;
const H = 520;
const MAX_WAVES = 12;

// Winding fantasy path from top-left gate to the Golden Word Throne at bottom-right
const WAYPOINTS: Array<{ x: number; y: number }> = [
  { x: -12, y: 66 },
  { x: 325, y: 66 },
  { x: 325, y: 185 },
  { x: 75, y: 185 },
  { x: 75, y: 318 },
  { x: 325, y: 318 },
  { x: 325, y: 446 },
  { x: 118, y: 446 },
];

// 10 tactical tower build spots alongside the S-road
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

const TOWER_META: Record<
  TowerType,
  { name: string; emoji: string; cost: number; range: number; damage: number; rate: number; color: string; desc: string }
> = {
  arrow: {
    name: 'Pfeil',
    emoji: '🏹',
    cost: 50,
    range: 125,
    damage: 18,
    rate: 0.45,
    color: '#34D399',
    desc: 'Schnell & weit',
  },
  ice: {
    name: 'Eis',
    emoji: '❄️',
    cost: 75,
    range: 112,
    damage: 13,
    rate: 0.85,
    color: '#38BDF8',
    desc: 'Friert Gegner ein',
  },
  bolt: {
    name: 'Blitz',
    emoji: '⚡',
    cost: 100,
    range: 118,
    damage: 24,
    rate: 0.95,
    color: '#FACC15',
    desc: 'Trifft 3 gleichzeitig',
  },
};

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

  const [hud, setHud] = useState({
    gold: 135,
    hp: 10,
    wave: 1,
    score: 0,
    nextWaveIn: 0,
    towersSnapshot: [] as Array<{ spotIdx: number; type: TowerType; level: number; totalSpent: number }>,
  });

  // Mutable shared command hooks into the game loop
  const actionsRef = useRef<{
    build: (spotIdx: number, type: TowerType) => void;
    upgrade: (spotIdx: number) => void;
    sell: (spotIdx: number) => void;
    sendNextWave: () => void;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    sfxStart();

    const throneImg = new Image();
    throneImg.src = '/vocab-game/word-throne.png';

    const towers: Tower[] = [];
    const creeps: Creep[] = [];
    const projectiles: Projectile[] = [];
    const arcs: LightningArc[] = [];
    const particles: Particle[] = [];

    let gold = 135;
    let throneHp = 10;
    let wave = 0;
    let score = 0;
    let kills = 0;
    let nextCreepId = 1;
    let waveQueue: Array<Creep['kind']> = [];
    let spawnTimer = 0;
    let interWaveTimer = 2.5;
    let gameOver = false;
    let hudTimer = 0;

    const syncHudNow = () => {
      setHud({
        gold,
        hp: throneHp,
        wave: Math.max(1, wave),
        score,
        nextWaveIn: waveQueue.length === 0 && creeps.length === 0 && wave < MAX_WAVES ? Math.ceil(interWaveTimer) : 0,
        towersSnapshot: towers.map(t => ({ spotIdx: t.spotIdx, type: t.type, level: t.level, totalSpent: t.totalSpent })),
      });
    };

    const burst = (x: number, y: number, color: string, count = 10) => {
      for (let i = 0; i < count; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = 45 + Math.random() * 110;
        particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35, color, size: 2.5 + Math.random() * 2.5 });
      }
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
        list.push('dragon'); // Boss wave!
      }
      waveQueue = list;
      spawnTimer = 0.25;
      syncHudNow();
    };

    const spawnCreep = (kind: Creep['kind']) => {
      const scale = 1 + (wave - 1) * 0.22;
      const base =
        kind === 'dragon'
          ? { hp: Math.round(220 * scale), speed: 44, reward: 65, damage: 3, r: 19 }
          : kind === 'orc'
            ? { hp: Math.round(78 * scale), speed: 48, reward: 20, damage: 1, r: 14 }
            : kind === 'shaman'
              ? { hp: Math.round(58 * scale), speed: 62, reward: 22, damage: 1, r: 13 }
              : { hp: Math.round(42 * scale), speed: 74, reward: 14, damage: 1, r: 11 };
      creeps.push({
        id: nextCreepId++,
        kind,
        x: WAYPOINTS[0].x,
        y: WAYPOINTS[0].y,
        wpIndex: 1,
        hp: base.hp,
        maxHp: base.hp,
        speed: base.speed,
        slowTimer: 0,
        reward: base.reward,
        damage: base.damage,
        r: base.r,
      });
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
          totalSpent: meta.cost,
        });
        sfxPowerup();
        burst(spot.x, spot.y, meta.color, 14);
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
        sfxPowerup();
        burst(t.x, t.y, '#FACC15', 16);
        setSelectedSpot(null);
        syncHudNow();
      },
      sell: (spotIdx: number) => {
        if (gameOver) return;
        const idx = towers.findIndex(item => item.spotIdx === spotIdx);
        if (idx === -1) return;
        const refund = Math.round(towers[idx].totalSpent * 0.7);
        gold += refund;
        burst(towers[idx].x, towers[idx].y, '#94A3B8', 10);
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
          startWave(wave + 1);
        }
      },
    };

    const onCanvasClick = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const cx = ((e.clientX - rect.left) / rect.width) * W;
      const cy = ((e.clientY - rect.top) / rect.height) * H;
      let hit: number | null = null;
      BUILD_SPOTS.forEach((spot, idx) => {
        if (Math.hypot(cx - spot.x, cy - spot.y) <= 27) hit = idx;
      });
      setSelectedSpot(prev => (prev === hit ? null : hit));
    };

    canvas.addEventListener('pointerdown', onCanvasClick);

    const damageCreep = (c: Creep, dmg: number, applySlow = false) => {
      c.hp -= dmg;
      if (applySlow) c.slowTimer = Math.max(c.slowTimer, 2.4);
      if (c.hp <= 0) {
        kills += 1;
        gold += c.reward;
        score += c.kind === 'dragon' ? 320 : c.kind === 'orc' ? 65 : 35;
        sfxExplosion(c.kind === 'dragon');
        burst(c.x, c.y, c.kind === 'dragon' ? '#FACC15' : '#FB7185', c.kind === 'dragon' ? 24 : 10);
      }
    };

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      rafId = requestAnimationFrame(frame);
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (pausedRef.current || gameOver) return;

      const dt = rawDt * (fastRef.current ? 1.9 : 1);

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
          const victoryBonus = 1000 + throneHp * 80;
          score += victoryBonus;
          sfxPowerup();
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
        const wp = WAYPOINTS[c.wpIndex];
        if (!wp) {
          creeps.splice(i, 1);
          throneHp = Math.max(0, throneHp - c.damage);
          sfxHit();
          burst(118, 446, '#FB7185', 16);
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
        if (t.cooldown > 0) t.cooldown -= dt;
        if (t.cooldown > 0) continue;
        const meta = TOWER_META[t.type];
        const range = meta.range + (t.level - 1) * 16;
        const dmg = Math.round(meta.damage * (1 + (t.level - 1) * 0.65));

        // Pick furthest-along creep inside range
        let best: Creep | null = null;
        for (const c of creeps) {
          if (c.hp <= 0) continue;
          if (Math.hypot(c.x - t.x, c.y - t.y) <= range) {
            if (!best || c.wpIndex > best.wpIndex) best = c;
          }
        }
        if (!best) continue;

        t.cooldown = meta.rate * (1 - (t.level - 1) * 0.12);

        if (t.type === 'bolt') {
          // Instant chain lightning hitting up to 3 enemies!
          sfxZap();
          const hitTargets: Creep[] = [best];
          const maxChain = 2 + t.level;
          let anchor = best;
          while (hitTargets.length < maxChain) {
            let nextHop: Creep | null = null;
            let bestDist = 92;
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
          const pts = [{ x: t.x, y: t.y - 8 }, ...hitTargets.map(c => ({ x: c.x, y: c.y }))];
          arcs.push({ points: pts, life: 0.18 });
          hitTargets.forEach((target, idx) => {
            damageCreep(target, Math.round(dmg * (idx === 0 ? 1 : 0.72)), false);
          });
        } else {
          if (t.type === 'ice') sfxFreeze();
          else sfxLaser();
          projectiles.push({
            x: t.x,
            y: t.y - 8,
            targetId: best.id,
            speed: t.type === 'arrow' ? 420 : 320,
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
        if (dist <= pr.speed * dt + target.r) {
          projectiles.splice(i, 1);
          if (pr.kind === 'ice') {
            // Frost splash radius
            for (const c of creeps) {
              if (c.hp > 0 && Math.hypot(c.x - target.x, c.y - target.y) <= 46) {
                damageCreep(c, pr.damage, true);
              }
            }
            burst(target.x, target.y, '#38BDF8', 8);
          } else {
            damageCreep(target, pr.damage, false);
          }
        } else {
          pr.x += (dx / dist) * pr.speed * dt;
          pr.y += (dy / dist) * pr.speed * dt;
        }
      }

      for (let i = arcs.length - 1; i >= 0; i -= 1) {
        arcs[i].life -= dt;
        if (arcs[i].life <= 0) arcs.splice(i, 1);
      }
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      hudTimer += rawDt;
      if (hudTimer >= 0.14) {
        hudTimer = 0;
        syncHudNow();
      }

      // ==================== RENDER ====================
      ctx.save();
      ctx.scale(dpr, dpr);

      // Enchanted Dark-Grass Battlefield
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#13243A');
      bg.addColorStop(1, '#1B153F');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Winding Cobblestone Road
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.22)';
      ctx.lineWidth = 42;
      ctx.beginPath();
      WAYPOINTS.forEach((wp, i) => (i === 0 ? ctx.moveTo(wp.x, wp.y) : ctx.lineTo(wp.x, wp.y)));
      ctx.stroke();

      ctx.strokeStyle = '#332C5C';
      ctx.lineWidth = 34;
      ctx.stroke();

      // Golden Word Throne Goal!
      ctx.save();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
      ctx.beginPath();
      ctx.arc(82, 446, 36, 0, Math.PI * 2);
      ctx.fill();
      if (throneImg.complete && throneImg.naturalWidth > 0) {
        ctx.drawImage(throneImg, 50, 412, 64, 64);
      } else {
        ctx.font = '32px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('👑', 82, 456);
      }
      ctx.restore();

      // Build Plots
      BUILD_SPOTS.forEach((spot, idx) => {
        const built = towers.find(t => t.spotIdx === idx);
        const isSel = selectedSpotRef.current === idx;

        if (isSel && built) {
          const r = TOWER_META[built.type].range + (built.level - 1) * 16;
          ctx.fillStyle = 'rgba(129, 140, 248, 0.14)';
          ctx.strokeStyle = 'rgba(165, 180, 252, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(spot.x, spot.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        if (!built) {
          ctx.fillStyle = isSel ? 'rgba(250, 204, 21, 0.28)' : 'rgba(255, 255, 255, 0.08)';
          ctx.strokeStyle = isSel ? '#FACC15' : 'rgba(167, 139, 250, 0.45)';
          ctx.lineWidth = isSel ? 2.5 : 1.5;
          ctx.beginPath();
          ctx.arc(spot.x, spot.y, 19, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isSel ? '#FEF08A' : '#94A3B8';
          ctx.font = '900 18px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+', spot.x, spot.y + 1);
        } else {
          const meta = TOWER_META[built.type];
          ctx.fillStyle = '#1E1B4B';
          ctx.strokeStyle = isSel ? '#FFFFFF' : meta.color;
          ctx.lineWidth = built.level === 3 ? 3.5 : 2.5;
          ctx.beginPath();
          ctx.arc(built.x, built.y, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.font = '18px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(meta.emoji, built.x, built.y + 1);

          // Level Stars below tower
          ctx.font = '9px sans-serif';
          ctx.fillStyle = '#FACC15';
          ctx.fillText('★'.repeat(built.level), built.x, built.y + 27);
        }
      });

      // Creeps
      for (const c of creeps) {
        if (c.hp <= 0) continue;
        ctx.save();
        const fill =
          c.kind === 'dragon'
            ? '#DC2626'
            : c.kind === 'orc'
              ? '#EA580C'
              : c.kind === 'shaman'
                ? '#A855F7'
                : '#22C55E';
        ctx.fillStyle = c.slowTimer > 0 ? '#38BDF8' : fill;
        ctx.strokeStyle = c.kind === 'dragon' ? '#FDE047' : '#FFFFFF';
        ctx.lineWidth = c.kind === 'dragon' ? 2.8 : 1.6;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = c.kind === 'dragon' ? '18px sans-serif' : '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.kind === 'dragon' ? '🐉' : c.kind === 'orc' ? '👹' : c.kind === 'shaman' ? '🧙' : '👺', c.x, c.y + 1);

        // HP bar
        const bw = c.r * 2.1;
        const pct = Math.max(0, c.hp / c.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(c.x - bw / 2, c.y - c.r - 8, bw, 4);
        ctx.fillStyle = pct > 0.5 ? '#34D399' : '#FB7185';
        ctx.fillRect(c.x - bw / 2, c.y - c.r - 8, bw * pct, 4);
        ctx.restore();
      }

      // Projectiles
      for (const pr of projectiles) {
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.kind === 'ice' ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Lightning Arcs
      for (const arc of arcs) {
        ctx.save();
        ctx.strokeStyle = '#FEF08A';
        ctx.shadowColor = '#FACC15';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 3;
        ctx.beginPath();
        arc.points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
        ctx.stroke();
        ctx.restore();
      }

      // Particles
      for (const pt of particles) {
        ctx.globalAlpha = Math.max(0, pt.life * 2.5);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', alignItems: 'center', width: '100%' }}>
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
          background: 'rgba(15, 23, 42, 0.85)',
          border: '1.5px solid rgba(168, 85, 247, 0.45)',
          color: '#FFFFFF',
          fontSize: '12px',
          fontWeight: 900,
        }}
      >
        <span style={{ color: '#FEF08A' }}>🪙 {hud.gold}</span>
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
              background: fast ? '#F59E0B' : 'rgba(255,255,255,0.1)',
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
              background: 'rgba(255,255,255,0.1)',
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
            border: '2px solid rgba(168, 85, 247, 0.5)',
            boxShadow: '0 16px 36px rgba(15, 23, 42, 0.5)',
            touchAction: 'none',
            userSelect: 'none',
            display: 'block',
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
            }}
          >
            <FastForward size={13} /> Welle starten (+15 🪙)
          </button>
        )}
      </div>

      {/* Contextual Build / Upgrade Bar */}
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          padding: '0.65rem 0.75rem',
          borderRadius: '18px',
          background: 'rgba(15, 23, 42, 0.85)',
          border: '1.5px solid rgba(167, 139, 250, 0.35)',
          color: '#FFFFFF',
        }}
      >
        {selectedSpot === null ? (
          <div style={{ textAlign: 'center', fontSize: '12px', fontWeight: 800, color: '#C4B5FD' }}>
            Tippe auf ein <strong style={{ color: '#FEF08A' }}>+ Feld</strong> zum Bauen oder auf einen Turm zum Upgraden!
          </div>
        ) : activeTower ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '12.5px', fontWeight: 900 }}>
              {TOWER_META[activeTower.type].emoji} {TOWER_META[activeTower.type].name}-Turm · Stufe {activeTower.level}/3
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
                    padding: '0.5rem 0.35rem',
                    borderRadius: '14px',
                    border: canBuy ? `1.5px solid ${meta.color}` : '1px solid rgba(255,255,255,0.12)',
                    background: canBuy ? 'rgba(30, 27, 75, 0.9)' : 'rgba(255,255,255,0.05)',
                    color: canBuy ? '#FFFFFF' : '#64748B',
                    fontFamily: 'inherit',
                    cursor: canBuy ? 'pointer' : 'default',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '2px',
                  }}
                >
                  <span style={{ fontSize: '20px', lineHeight: 1 }}>{meta.emoji}</span>
                  <span style={{ fontSize: '11.5px', fontWeight: 900 }}>{meta.name}</span>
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
