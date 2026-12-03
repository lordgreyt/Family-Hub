import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, Zap } from 'lucide-react';
import {
  sfxCoin,
  sfxFever,
  sfxFreeze,
  sfxGameOver,
  sfxPortal,
  sfxPowerup,
  sfxStart,
} from '../arcadeSounds';
import {
  JuiceSystem,
  drawGlossyStar,
  drawMagicPortal,
  drawPowerOrb,
  getArcadeSprite,
  isSpriteReady,
  preloadArcadeSprites,
} from '../arcadeGfx';

interface CrystalSnakeGameProps {
  onFinish: (score: number, stats: string) => void;
}

type ArenaId = 'portal' | 'labyrinth' | 'diamond';
type Dir = { x: number; y: number };

const GRID = 18;
const CELL = 22;
const SIZE = GRID * CELL;

const SPRITE_PATHS = [
  '/vocab-game/sprite-snake-head.png',
  '/vocab-game/diamond.png',
];

const ARENAS: Record<
  ArenaId,
  {
    name: string;
    emoji: string;
    mult: number;
    wrap: boolean;
    hasPortals: boolean;
    desc: string;
    accent: string;
    bgTop: string;
    bgBot: string;
    walls: Array<{ x: number; y: number }>;
  }
> = {
  portal: {
    name: 'Sternen-Portal',
    emoji: '🌌',
    mult: 1,
    wrap: true,
    hasPortals: true,
    desc: 'Teleporter-Portale & offene Ränder',
    accent: '#38BDF8',
    bgTop: '#061523',
    bgBot: '#0F1736',
    walls: [],
  },
  labyrinth: {
    name: 'Kristall-Labyrinth',
    emoji: '🧊',
    mult: 1.25,
    wrap: true,
    hasPortals: true,
    desc: '4 Kristall-Inseln + Portale · 1,25× Punkte',
    accent: '#818CF8',
    bgTop: '#0B1230',
    bgBot: '#1E1547',
    walls: [
      { x: 4, y: 4 }, { x: 5, y: 4 }, { x: 4, y: 5 },
      { x: 13, y: 4 }, { x: 12, y: 4 }, { x: 13, y: 5 },
      { x: 4, y: 13 }, { x: 5, y: 13 }, { x: 4, y: 12 },
      { x: 13, y: 13 }, { x: 12, y: 13 }, { x: 13, y: 12 },
    ],
  },
  diamond: {
    name: 'Diamant-Arena',
    emoji: '💎',
    mult: 1.5,
    wrap: false,
    hasPortals: false,
    desc: 'Laser-Wände · 1,5× Punkte!',
    accent: '#EC4899',
    bgTop: '#160A26',
    bgBot: '#290E38',
    walls: [],
  },
};

export const CrystalSnakeGame: React.FC<CrystalSnakeGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const [arena, setArena] = useState<ArenaId | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [boost, setBoost] = useState(false);
  const boostRef = useRef(false);
  boostRef.current = boost;

  const [hud, setHud] = useState({ score: 0, length: 4, combo: 1, slowSec: 0, magnetSec: 0, feverSec: 0, shield: false });
  const steerRef = useRef<((d: Dir) => void) | null>(null);

  useEffect(() => {
    if (!arena) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = SIZE * dpr;
    canvas.height = SIZE * dpr;

    preloadArcadeSprites(SPRITE_PATHS);
    const headImg = getArcadeSprite('/vocab-game/sprite-snake-head.png');
    const diamondImg = getArcadeSprite('/vocab-game/diamond.png');

    sfxStart();
    const juice = new JuiceSystem();

    const cfg = ARENAS[arena];
    const wallSet = new Set(cfg.walls.map(w => `${w.x},${w.y}`));

    const snake: Array<{ x: number; y: number }> = [
      { x: 9, y: 9 },
      { x: 8, y: 9 },
      { x: 7, y: 9 },
      { x: 6, y: 9 },
    ];
    let prevSnake: Array<{ x: number; y: number }> = snake.map(s => ({ ...s }));
    let dir: Dir = { x: 1, y: 0 };
    const dirQueue: Dir[] = [];

    let portalA: { x: number; y: number } | null = null;
    let portalB: { x: number; y: number } | null = null;
    let portalCooldown = 0;

    const foods: Array<{ x: number; y: number }> = [];

    const isFree = (x: number, y: number) =>
      !wallSet.has(`${x},${y}`) &&
      !snake.some(s => s.x === x && s.y === y) &&
      !foods.some(f => f.x === x && f.y === y) &&
      !(portalA && portalA.x === x && portalA.y === y) &&
      !(portalB && portalB.x === x && portalB.y === y);

    const randomFreeCell = (): { x: number; y: number } => {
      for (let tries = 0; tries < 240; tries += 1) {
        const x = Math.floor(Math.random() * GRID);
        const y = Math.floor(Math.random() * GRID);
        if (isFree(x, y)) return { x, y };
      }
      return { x: 1, y: 1 };
    };

    const spawnPortals = () => {
      if (!cfg.hasPortals) return;
      portalA = null;
      portalB = null;
      const a = randomFreeCell();
      portalA = a;
      let b = randomFreeCell();
      for (let t = 0; t < 20; t += 1) {
        if (Math.hypot(b.x - a.x, b.y - a.y) >= 6) break;
        b = randomFreeCell();
      }
      portalB = b;
    };

    foods.push(randomFreeCell());
    spawnPortals();

    let bonus: { x: number; y: number; kind: 'star' | 'ice' | 'shield' | 'magnet'; ttl: number; maxTtl: number } | null = null;

    let score = 0;
    let eaten = 0;
    let combo = 1;
    let comboTimer = 0;
    let slowTimer = 0;
    let magnetTimer = 0;
    let shieldActive = false;
    let stepTick = 0;
    let feverTimer = 0;
    let chompAnim = 0;
    let readyCountdown = 1.25; // Brief ready beat so player can orient!
    let moveAcc = 0;
    let gameOver = false;

    const queueDir = (next: Dir) => {
      readyCountdown = 0; // Immediate start on any input!
      const refDir = dirQueue.length > 0 ? dirQueue[dirQueue.length - 1] : dir;
      if (refDir.x + next.x === 0 && refDir.y + next.y === 0) return;
      if (refDir.x === next.x && refDir.y === next.y) return;
      if (dirQueue.length < 2) dirQueue.push(next);
    };
    steerRef.current = queueDir;

    let swipeStart: { x: number; y: number } | null = null;
    const onPointerDown = (e: PointerEvent) => {
      swipeStart = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!swipeStart) return;
      const dx = e.clientX - swipeStart.x;
      const dy = e.clientY - swipeStart.y;
      if (Math.hypot(dx, dy) < 20) return;
      if (Math.abs(dx) > Math.abs(dy)) queueDir(dx > 0 ? { x: 1, y: 0 } : { x: -1, y: 0 });
      else queueDir(dy > 0 ? { x: 0, y: 1 } : { x: 0, y: -1 });
      swipeStart = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = () => {
      swipeStart = null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); queueDir({ x: 0, y: -1 }); }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); queueDir({ x: 0, y: 1 }); }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); queueDir({ x: -1, y: 0 }); }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); queueDir({ x: 1, y: 0 }); }
      if (e.key === ' ') { e.preventDefault(); setBoost(true); }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') setBoost(false);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const sparkles = Array.from({ length: 30 }, () => ({
      x: Math.random() * SIZE,
      y: Math.random() * SIZE,
      r: 0.9 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
    }));

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (pausedRef.current || gameOver) return;

      if (readyCountdown > 0) {
        readyCountdown = Math.max(0, readyCountdown - dt);
      } else {
        if (comboTimer > 0) {
          comboTimer -= dt;
          if (comboTimer <= 0) combo = 1;
        }
        if (slowTimer > 0) slowTimer = Math.max(0, slowTimer - dt);
        if (magnetTimer > 0) magnetTimer = Math.max(0, magnetTimer - dt);
        if (feverTimer > 0) {
          feverTimer = Math.max(0, feverTimer - dt);
          if (feverTimer <= 0 && foods.length > 1) {
            foods.splice(1);
          }
        }
        if (portalCooldown > 0) portalCooldown = Math.max(0, portalCooldown - dt);
        if (chompAnim > 0) chompAnim = Math.max(0, chompAnim - dt * 5);
        if (bonus) {
          bonus.ttl -= dt;
          if (bonus.ttl <= 0) bonus = null;
        }

        const baseStep = Math.max(0.088, 0.165 - eaten * 0.0021);
        const stepDuration = slowTimer > 0 ? baseStep * 1.45 : boostRef.current ? baseStep * 0.6 : baseStep;
        moveAcc += dt;

        while (moveAcc >= stepDuration && !gameOver) {
          moveAcc -= stepDuration;
          stepTick += 1;
          prevSnake = snake.map(s => ({ ...s }));
          if (dirQueue.length > 0) dir = dirQueue.shift()!;

          // Magnet Pulse pulls nearby crystals toward the snake head!
          if (magnetTimer > 0 && stepTick % 2 === 0) {
            const hx = snake[0].x;
            const hy = snake[0].y;
            for (const f of foods) {
              const dist = Math.hypot(f.x - hx, f.y - hy);
              if (dist > 0.5 && dist <= 4.5) {
                const stepX = f.x === hx ? 0 : f.x < hx ? 1 : -1;
                const stepY = f.y === hy ? 0 : f.y < hy ? 1 : -1;
                const tx = Math.max(0, Math.min(GRID - 1, f.x + stepX));
                const ty = Math.max(0, Math.min(GRID - 1, f.y + stepY));
                if (!wallSet.has(`${tx},${ty}`) && !foods.some(o => o !== f && o.x === tx && o.y === ty)) {
                  f.x = tx;
                  f.y = ty;
                }
              }
            }
          }

          let nx = snake[0].x + dir.x;
          let ny = snake[0].y + dir.y;

          if (cfg.wrap) {
            nx = (nx + GRID) % GRID;
            ny = (ny + GRID) % GRID;
          } else if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) {
            if (shieldActive) {
              shieldActive = false;
              nx = (nx + GRID) % GRID;
              ny = (ny + GRID) % GRID;
              if (snake.length > 5) snake.splice(-3);
              sfxPowerup();
              juice.addShake(8);
              juice.addWave(nx * CELL + CELL / 2, ny * CELL + CELL / 2, 56, '#38BDF8', 0.4, 4);
              juice.addPopup(SIZE / 2, SIZE * 0.45, '🛡️ SCHILD GERETTET!', '#7DD3FC', 15);
            } else {
              gameOver = true;
              sfxGameOver();
              finishRef.current(score, `${cfg.name} · Länge ${snake.length} · ${eaten} Kristalle`);
              return;
            }
          }

          // Magic Portal Teleport!
          if (portalA && portalB && portalCooldown <= 0) {
            let dest: { x: number; y: number } | null = null;
            if (nx === portalA.x && ny === portalA.y) dest = portalB;
            else if (nx === portalB.x && ny === portalB.y) dest = portalA;
            if (dest) {
              const ex = nx * CELL + CELL / 2;
              const ey = ny * CELL + CELL / 2;
              nx = (dest.x + dir.x + GRID) % GRID;
              ny = (dest.y + dir.y + GRID) % GRID;
              if (wallSet.has(`${nx},${ny}`)) {
                nx = dest.x;
                ny = dest.y;
              }
              const ox = nx * CELL + CELL / 2;
              const oy = ny * CELL + CELL / 2;
              portalCooldown = 1.6;
              const pBonus = Math.round(60 * cfg.mult);
              score += pBonus;
              sfxPortal();
              juice.addWave(ex, ey, 42, '#38BDF8', 0.35, 3);
              juice.addWave(ox, oy, 46, '#EC4899', 0.38, 3);
              juice.burst(ox, oy, '#C084FC', { count: 16, speed: 140, shape: 'star', secondaryColor: '#38BDF8' });
              juice.addPopup(ox, oy - 12, `🌀 +${pBonus} PORTAL!`, '#E9D5FF', 13);
            }
          }

          if (wallSet.has(`${nx},${ny}`) || snake.slice(0, -1).some(s => s.x === nx && s.y === ny)) {
            if (shieldActive) {
              shieldActive = false;
              const safe = randomFreeCell();
              nx = safe.x;
              ny = safe.y;
              if (snake.length > 5) snake.splice(-3);
              sfxPowerup();
              juice.addShake(9);
              juice.addWave(nx * CELL + CELL / 2, ny * CELL + CELL / 2, 62, '#38BDF8', 0.42, 4);
              juice.addPopup(SIZE / 2, SIZE * 0.45, '🛡️ SCHILD GERETTET!', '#7DD3FC', 15);
            } else {
              gameOver = true;
              sfxGameOver();
              finishRef.current(score, `${cfg.name} · Länge ${snake.length} · ${eaten} Kristalle`);
              return;
            }
          }

          snake.unshift({ x: nx, y: ny });
          const px = nx * CELL + CELL / 2;
          const py = ny * CELL + CELL / 2;

          const foodIdx = foods.findIndex(f => f.x === nx && f.y === ny);
          if (foodIdx !== -1) {
            eaten += 1;
            chompAnim = 1;
            const prevCombo = combo;
            combo = comboTimer > 0 ? Math.min(4, combo + 1) : 1;
            comboTimer = 4.6;
            const feverMult = feverTimer > 0 ? 2 : 1;
            const pts = Math.round(25 * combo * cfg.mult * feverMult * (boostRef.current ? 1.25 : 1));
            score += pts;
            sfxCoin(combo);
            juice.addWave(px, py, 38, feverTimer > 0 ? '#FACC15' : '#38BDF8', 0.3, 3);
            juice.burst(px, py, feverTimer > 0 ? '#FACC15' : '#38BDF8', {
              count: 14,
              speed: 130,
              shape: 'star',
              secondaryColor: '#6EE7B7',
            });
            juice.addPopup(
              px,
              py - 8,
              feverTimer > 0 ? `🔥 +${pts}!` : combo > 1 ? `+${pts} ×${combo}!` : `+${pts}`,
              feverTimer > 0 || combo >= 3 ? '#FEF08A' : '#7DD3FC',
              combo >= 3 ? 14 : 12
            );

            foods.splice(foodIdx, 1);
            foods.push(randomFreeCell());

            // Trigger GOLD-RAUSCH Fever when reaching Combo ×4!
            if (combo === 4 && prevCombo < 4 && feverTimer <= 0) {
              feverTimer = 7.0;
              sfxFever();
              juice.addShake(6);
              juice.addFlash('#FACC15', 0.25);
              juice.addPopup(SIZE / 2, SIZE * 0.34, '🔥 GOLD-RAUSCH! 5 KRISTALLE & 2×!', '#FEF08A', 16, 1.3);
              while (foods.length < 5) foods.push(randomFreeCell());
            }

            if (cfg.hasPortals && eaten % 8 === 0) {
              spawnPortals();
            }

            if (!bonus && eaten % 4 === 0) {
              const spot = randomFreeCell();
              const roll = Math.random();
              const kind: 'star' | 'ice' | 'shield' | 'magnet' =
                roll < 0.42 ? 'star' : roll < 0.64 ? 'ice' : roll < 0.84 && !shieldActive ? 'shield' : 'magnet';
              bonus = { x: spot.x, y: spot.y, kind, ttl: 8.5, maxTtl: 8.5 };
            }
          } else {
            snake.pop();
          }

          if (bonus && nx === bonus.x && ny === bonus.y) {
            chompAnim = 1;
            if (bonus.kind === 'star') {
              const bPts = Math.round(160 * cfg.mult * (feverTimer > 0 ? 2 : 1));
              score += bPts;
              sfxPowerup();
              juice.addShake(5);
              juice.addWave(px, py, 58, '#FACC15', 0.4, 4);
              juice.burst(px, py, '#FACC15', { count: 22, speed: 165, shape: 'star', secondaryColor: '#FFFFFF' });
              juice.addPopup(px, py - 10, `⭐ +${bPts}!`, '#FEF08A', 15);
            } else if (bonus.kind === 'shield') {
              const bPts = Math.round(80 * cfg.mult);
              shieldActive = true;
              score += bPts;
              sfxPowerup();
              juice.addWave(px, py, 60, '#34D399', 0.4, 4);
              juice.burst(px, py, '#6EE7B7', { count: 18, speed: 150, shape: 'star' });
              juice.addPopup(px, py - 10, `🛡️ SCHUTZSCHILD +${bPts}`, '#A7F3D0', 14);
            } else if (bonus.kind === 'magnet') {
              const bPts = Math.round(75 * cfg.mult);
              magnetTimer = 7.0;
              score += bPts;
              sfxPowerup();
              juice.addWave(px, py, 60, '#EC4899', 0.4, 4);
              juice.burst(px, py, '#F472B6', { count: 18, speed: 150, shape: 'star' });
              juice.addPopup(px, py - 10, `🧲 KRISTALL-MAGNET!`, '#F9A8D4', 14);
            } else {
              const bPts = Math.round(65 * cfg.mult);
              slowTimer = 5.5;
              score += bPts;
              sfxFreeze();
              juice.addWave(px, py, 58, '#38BDF8', 0.4, 4);
              juice.burst(px, py, '#7DD3FC', { count: 18, speed: 150, shape: 'shard' });
              juice.addPopup(px, py - 10, `❄️ ZEITLUPE +${bPts}`, '#BAE6FD', 14);
            }
            bonus = null;
          }

          if ((boostRef.current || feverTimer > 0) && snake.length > 1) {
            const tail = snake[snake.length - 1];
            juice.emitOne({
              x: tail.x * CELL + CELL / 2,
              y: tail.y * CELL + CELL / 2,
              vx: (Math.random() - 0.5) * 40,
              vy: (Math.random() - 0.5) * 40,
              life: 0.28,
              color: '#FACC15',
              size: 2.8,
              shape: 'star',
            });
          }

          setHud({
            score,
            length: snake.length,
            combo,
            slowSec: Math.ceil(slowTimer),
            magnetSec: Math.ceil(magnetTimer),
            feverSec: Math.ceil(feverTimer),
            shield: shieldActive,
          });
        }
      }

      juice.update(dt);

      const baseStep = Math.max(0.088, 0.165 - eaten * 0.0021);
      const stepDuration = slowTimer > 0 ? baseStep * 1.45 : boostRef.current ? baseStep * 0.6 : baseStep;
      const interp = readyCountdown > 0 ? 1 : Math.max(0, Math.min(1, moveAcc / Math.max(0.01, stepDuration)));
      const getRenderPos = (idx: number) => {
        const cur = snake[idx];
        const prev = prevSnake[Math.min(idx, prevSnake.length - 1)] || cur;
        const jumped = Math.abs(cur.x - prev.x) > 1 || Math.abs(cur.y - prev.y) > 1;
        const rx = jumped ? cur.x : prev.x + (cur.x - prev.x) * interp;
        const ry = jumped ? cur.y : prev.y + (cur.y - prev.y) * interp;
        return { x: rx * CELL + CELL / 2, y: ry * CELL + CELL / 2 };
      };

      // ==================== RENDER ====================
      ctx.save();
      ctx.scale(dpr, dpr);
      if (juice.shake > 0) {
        ctx.translate((Math.random() - 0.5) * juice.shake, (Math.random() - 0.5) * juice.shake);
      }

      const bg = ctx.createLinearGradient(0, 0, SIZE, SIZE);
      bg.addColorStop(0, cfg.bgTop);
      bg.addColorStop(1, cfg.bgBot);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, SIZE, SIZE);

      const cGlow = ctx.createRadialGradient(SIZE / 2, SIZE / 2, 20, SIZE / 2, SIZE / 2, SIZE * 0.65);
      cGlow.addColorStop(0, feverTimer > 0 ? 'rgba(250, 204, 21, 0.18)' : `${cfg.accent}1A`);
      cGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cGlow;
      ctx.fillRect(0, 0, SIZE, SIZE);

      for (let gx = 0; gx < GRID; gx += 1) {
        for (let gy = 0; gy < GRID; gy += 1) {
          if ((gx + gy) % 2 === 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
            ctx.fillRect(gx * CELL, gy * CELL, CELL, CELL);
          }
        }
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.lineWidth = 1;
      for (let i = 1; i < GRID; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * CELL, 0);
        ctx.lineTo(i * CELL, SIZE);
        ctx.moveTo(0, i * CELL);
        ctx.lineTo(SIZE, i * CELL);
        ctx.stroke();
      }

      for (const sp of sparkles) {
        const tw = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(ts / 450 + sp.phase));
        ctx.fillStyle = `rgba(255,255,255,${tw * 0.45})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!cfg.wrap) {
        const lp = 0.72 + 0.28 * Math.sin(ts / 180);
        ctx.save();
        ctx.strokeStyle = `rgba(236, 72, 153, ${lp})`;
        ctx.shadowColor = '#EC4899';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 4.5;
        ctx.strokeRect(2.5, 2.5, SIZE - 5, SIZE - 5);
        ctx.restore();
      } else {
        ctx.save();
        ctx.strokeStyle = feverTimer > 0 ? 'rgba(250, 204, 21, 0.65)' : `${cfg.accent}55`;
        ctx.setLineDash([12, 12]);
        ctx.lineDashOffset = -ts / 35;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(1.5, 1.5, SIZE - 3, SIZE - 3);
        ctx.restore();
      }

      // Labyrinth Walls
      for (const w of cfg.walls) {
        const wx = w.x * CELL + 1.5;
        const wy = w.y * CELL + 1.5;
        const ws = CELL - 3;
        ctx.save();
        const wg = ctx.createLinearGradient(wx, wy, wx + ws, wy + ws);
        wg.addColorStop(0, '#A5B4FC');
        wg.addColorStop(0.45, '#4F46E5');
        wg.addColorStop(1, '#1E1B4B');
        ctx.fillStyle = wg;
        ctx.strokeStyle = '#C7D2FE';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(wx, wy, ws, ws, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(wx + 3, wy + 3, ws - 6, 4);
        ctx.restore();
      }

      // Linked Magic Vortex Portals!
      if (portalA && portalB) {
        drawMagicPortal(ctx, portalA.x * CELL + CELL / 2, portalA.y * CELL + CELL / 2, 11.5, '#38BDF8', '#0284C7', ts);
        drawMagicPortal(ctx, portalB.x * CELL + CELL / 2, portalB.y * CELL + CELL / 2, 11.5, '#F472B6', '#9333EA', -ts);
      }

      // Food 3D Diamonds (multiple during Gold Rush!)
      const fPulse = 1 + Math.sin(ts / 170) * 0.12;
      for (const f of foods) {
        const fx = f.x * CELL + CELL / 2;
        const fy = f.y * CELL + CELL / 2;
        ctx.save();
        ctx.translate(fx, fy);
        const fAura = ctx.createRadialGradient(0, 0, 2, 0, 0, 17 * fPulse);
        fAura.addColorStop(0, feverTimer > 0 ? 'rgba(250, 204, 21, 0.8)' : 'rgba(56, 189, 248, 0.72)');
        fAura.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = fAura;
        ctx.beginPath();
        ctx.arc(0, 0, 17 * fPulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.scale(fPulse, fPulse);
        if (isSpriteReady(diamondImg)) ctx.drawImage(diamondImg, -12, -12, 24, 24);
        ctx.restore();
      }

      // Timed Bonus (Star, Ice, Shield, Magnet)
      if (bonus) {
        const bx = bonus.x * CELL + CELL / 2;
        const by = bonus.y * CELL + CELL / 2;
        const ratio = Math.max(0, bonus.ttl / bonus.maxTtl);
        ctx.save();
        ctx.strokeStyle =
          bonus.kind === 'star'
            ? '#FACC15'
            : bonus.kind === 'shield'
              ? '#34D399'
              : bonus.kind === 'magnet'
                ? '#EC4899'
                : '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(bx, by, 13.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.stroke();
        if (bonus.kind === 'star') {
          ctx.translate(bx, by);
          ctx.rotate(Math.sin(ts / 200) * 0.2);
          ctx.shadowColor = '#FACC15';
          ctx.shadowBlur = 10;
          drawGlossyStar(ctx, 10);
        } else if (bonus.kind === 'shield') {
          drawPowerOrb(ctx, bx, by, 10, '#34D399', '🛡️', ts);
        } else if (bonus.kind === 'magnet') {
          drawPowerOrb(ctx, bx, by, 10, '#EC4899', '🧲', ts);
        } else {
          drawPowerOrb(ctx, bx, by, 10, '#38BDF8', '❄', ts);
        }
        ctx.restore();
      }

      // Silky 60-FPS Interpolated Crystal Dragon-Snake
      const pts = snake.map((_, idx) => getRenderPos(idx));
      for (let i = pts.length - 1; i >= 1; i -= 1) {
        const a = pts[i];
        const b = pts[i - 1];
        if (Math.hypot(a.x - b.x, a.y - b.y) > CELL * 2.2) continue;
        const t = i / Math.max(1, pts.length);
        const radius = (9.5 - t * 4.2) * (boostRef.current || feverTimer > 0 ? 1.07 : 1);

        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle =
          slowTimer > 0
            ? '#0284C7'
            : feverTimer > 0 || boostRef.current
              ? '#D97706'
              : '#047857';
        ctx.lineWidth = radius * 2 + 2.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.strokeStyle =
          slowTimer > 0
            ? i % 2 === 0 ? '#7DD3FC' : '#38BDF8'
            : feverTimer > 0 || boostRef.current
              ? i % 2 === 0 ? '#FDE047' : '#F59E0B'
              : i % 2 === 0 ? '#34D399' : '#10B981';
        ctx.lineWidth = radius * 1.8;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.beginPath();
        ctx.arc(a.x, a.y, Math.max(1.8, radius * 0.36), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Magnet tether beams to nearby crystals
      if (magnetTimer > 0) {
        const headPos = pts[0];
        ctx.save();
        ctx.strokeStyle = 'rgba(236, 72, 153, 0.52)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        for (const f of foods) {
          if (Math.hypot(f.x - snake[0].x, f.y - snake[0].y) <= 5) {
            ctx.beginPath();
            ctx.moveTo(headPos.x, headPos.y);
            ctx.lineTo(f.x * CELL + CELL / 2, f.y * CELL + CELL / 2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 3D Crystal Dragon Head + Flickering Tongue + Energy Shield + Direction Arrow!
      const head = pts[0];
      const headAngle = Math.atan2(dir.y, dir.x) + Math.PI / 2;
      const chompScale = 1 + Math.sin(chompAnim * Math.PI) * 0.26;
      const nearFood = foods.some(f => Math.hypot(f.x - snake[0].x, f.y - snake[0].y) <= 3);
      ctx.save();
      ctx.translate(head.x, head.y);
      ctx.rotate(headAngle);

      // Subtle forward aim chevron so rapid turns feel razor-sharp
      ctx.fillStyle = 'rgba(110, 231, 183, 0.45)';
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(4.5, -18);
      ctx.lineTo(-4.5, -18);
      ctx.closePath();
      ctx.fill();

      ctx.scale(chompScale, chompScale);

      if (shieldActive) {
        ctx.strokeStyle = '#6EE7B7';
        ctx.fillStyle = 'rgba(52, 211, 153, 0.18)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 18.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      if (nearFood || Math.sin(ts / 340) > 0.72) {
        const flick = 4 + Math.sin(ts / 45) * 2.5;
        ctx.strokeStyle = '#FB7185';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -13);
        ctx.lineTo(0, -16 - flick);
        ctx.lineTo(-3, -19 - flick);
        ctx.moveTo(0, -16 - flick);
        ctx.lineTo(3, -19 - flick);
        ctx.stroke();
      }

      const hAura = ctx.createRadialGradient(0, 0, 3, 0, 0, 19);
      hAura.addColorStop(0, feverTimer > 0 || boostRef.current ? 'rgba(250, 204, 21, 0.6)' : 'rgba(52, 211, 153, 0.45)');
      hAura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hAura;
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.fill();

      if (isSpriteReady(headImg)) ctx.drawImage(headImg, -15, -16, 30, 30);
      ctx.restore();

      // Gentle Start Countdown Pill
      if (readyCountdown > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(6, 21, 35, 0.58)';
        ctx.beginPath();
        ctx.roundRect(SIZE / 2 - 78, SIZE * 0.24 - 22, 156, 44, 14);
        ctx.fill();
        ctx.strokeStyle = '#34D399';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = '900 18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FEF08A';
        ctx.fillText(readyCountdown > 0.45 ? 'BEREIT…' : 'LOS! 🐍', SIZE / 2, SIZE * 0.24);
        ctx.restore();
      }

      juice.renderWorld(ctx);
      juice.renderScreenFlash(ctx, SIZE, SIZE);
      ctx.restore();
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [arena]);

  if (!arena) {
    return (
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          margin: '0 auto',
          padding: '1.25rem',
          borderRadius: '26px',
          background: 'linear-gradient(155deg, #022C22 0%, #064E3B 55%, #0F766E 100%)',
          border: '2px solid rgba(52, 211, 153, 0.55)',
          boxShadow: '0 18px 38px rgba(2, 44, 34, 0.45)',
          color: '#FFFFFF',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
        }}
      >
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem' }}>
          <img
            src="/vocab-game/sprite-snake-head.png"
            alt=""
            style={{ width: '58px', height: '58px', objectFit: 'contain', filter: 'drop-shadow(0 6px 14px rgba(52,211,153,0.5))' }}
          />
          <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.08em', color: '#6EE7B7' }}>KRISTALL-SNAKE DELUXE</div>
          <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900 }}>Wähle deine Arena!</h3>
        </div>
        {(['portal', 'labyrinth', 'diamond'] as const).map(id => {
          const item = ARENAS[id];
          return (
            <button
              key={id}
              type="button"
              onClick={() => setArena(id)}
              style={{
                padding: '0.9rem 1rem',
                borderRadius: '18px',
                border: `1.5px solid ${item.accent}88`,
                background: 'rgba(15, 23, 42, 0.62)',
                color: '#FFFFFF',
                textAlign: 'left',
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                cursor: 'pointer',
                fontFamily: 'inherit',
                boxShadow: '0 4px 0 rgba(2, 44, 34, 0.85)',
              }}
            >
              <span style={{ fontSize: '28px' }}>{item.emoji}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '14px', fontWeight: 900 }}>{item.name}</div>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#A7F3D0' }}>{item.desc}</div>
              </div>
              <span style={{ padding: '0.28rem 0.65rem', borderRadius: 99, background: '#10B981', color: '#022C22', fontSize: '11.5px', fontWeight: 900 }}>
                LOS!
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  const dpadBtn: React.CSSProperties = {
    width: '56px',
    height: '48px',
    borderRadius: '14px',
    border: '1.5px solid rgba(110, 231, 183, 0.45)',
    background: 'rgba(15, 23, 42, 0.85)',
    color: '#A7F3D0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    boxShadow: '0 3px 0 rgba(2, 44, 34, 0.9)',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', alignItems: 'center', width: '100%' }}>
      <div
        style={{
          width: '100%',
          maxWidth: '400px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.52rem 0.8rem',
          borderRadius: '16px',
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(6, 78, 59, 0.88))',
          border: '1.5px solid rgba(52, 211, 153, 0.5)',
          color: '#FFFFFF',
          fontSize: '12.5px',
          fontWeight: 900,
        }}
      >
        <span style={{ color: '#FEF08A', fontVariantNumeric: 'tabular-nums' }}>🐍 {hud.score.toLocaleString('de-DE')}</span>
        <span style={{ color: '#6EE7B7' }}>Länge {hud.length}{hud.shield ? ' 🛡️' : ''}</span>
        {hud.feverSec > 0 ? (
          <span style={{ color: '#FACC15' }}>🔥 2× {hud.feverSec}s</span>
        ) : (
          hud.combo > 1 && <span style={{ color: '#FACC15' }}>⚡ ×{hud.combo}</span>
        )}
        {hud.magnetSec > 0 && <span style={{ color: '#F9A8D4' }}>🧲 {hud.magnetSec}s</span>}
        {hud.slowSec > 0 && <span style={{ color: '#7DD3FC' }}>❄️ {hud.slowSec}s</span>}
        <button
          type="button"
          onClick={() => setPaused(p => !p)}
          aria-label={paused ? 'Weiter' : 'Pause'}
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.22)',
            background: 'rgba(255,255,255,0.12)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          {paused ? <Play size={14} /> : <Pause size={14} />}
        </button>
      </div>

      <div style={{ position: 'relative', width: '100%', maxWidth: '400px' }}>
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            aspectRatio: '1 / 1',
            borderRadius: '20px',
            border: hud.feverSec > 0 ? '2.5px solid #FACC15' : '2px solid rgba(52, 211, 153, 0.55)',
            boxShadow: hud.feverSec > 0 ? '0 0 28px rgba(250, 204, 21, 0.45)' : '0 18px 40px rgba(2, 44, 34, 0.55)',
            touchAction: 'none',
            userSelect: 'none',
            display: 'block',
          }}
        />
        {paused && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '20px',
              background: 'rgba(6, 21, 35, 0.82)',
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

      {/* Touch D-Pad + Turbo Boost */}
      <div style={{ width: '100%', maxWidth: '400px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', padding: '0.2rem 0.4rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 56px)', gap: '5px' }}>
          <div />
          <button type="button" onPointerDown={() => steerRef.current?.({ x: 0, y: -1 })} style={dpadBtn} aria-label="Hoch">
            <ArrowUp size={20} />
          </button>
          <div />
          <button type="button" onPointerDown={() => steerRef.current?.({ x: -1, y: 0 })} style={dpadBtn} aria-label="Links">
            <ArrowLeft size={20} />
          </button>
          <button type="button" onPointerDown={() => steerRef.current?.({ x: 0, y: 1 })} style={dpadBtn} aria-label="Runter">
            <ArrowDown size={20} />
          </button>
          <button type="button" onPointerDown={() => steerRef.current?.({ x: 1, y: 0 })} style={dpadBtn} aria-label="Rechts">
            <ArrowRight size={20} />
          </button>
        </div>

        <button
          type="button"
          onPointerDown={() => setBoost(true)}
          onPointerUp={() => setBoost(false)}
          onPointerLeave={() => setBoost(false)}
          onPointerCancel={() => setBoost(false)}
          style={{
            flex: 1,
            height: '92px',
            borderRadius: '20px',
            border: boost ? '2px solid #FEF08A' : '2px solid rgba(250, 204, 21, 0.5)',
            background: boost
              ? 'linear-gradient(180deg, #FACC15, #EA580C)'
              : 'linear-gradient(180deg, rgba(250, 204, 21, 0.25), rgba(234, 88, 12, 0.35))',
            color: boost ? '#1E1B4B' : '#FEF08A',
            fontSize: '13px',
            fontWeight: 900,
            fontFamily: 'inherit',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            cursor: 'pointer',
            userSelect: 'none',
            touchAction: 'none',
            boxShadow: '0 4px 0 rgba(120, 53, 15, 0.85)',
          }}
        >
          <Zap size={22} />
          <span>TURBO</span>
          <span style={{ fontSize: '10px', opacity: 0.85 }}>+25% Punkte</span>
        </button>
      </div>
    </div>
  );
};
