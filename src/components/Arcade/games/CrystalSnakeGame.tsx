import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, Zap } from 'lucide-react';
import { sfxCoin, sfxFreeze, sfxGameOver, sfxPowerup, sfxStart } from '../arcadeSounds';

interface CrystalSnakeGameProps {
  onFinish: (score: number, stats: string) => void;
}

type ArenaId = 'portal' | 'labyrinth' | 'diamond';
type Dir = { x: number; y: number };

const GRID = 18;
const CELL = 22;
const SIZE = GRID * CELL; // 396 × 396

const ARENAS: Record<
  ArenaId,
  { name: string; emoji: string; mult: number; wrap: boolean; desc: string; walls: Array<{ x: number; y: number }> }
> = {
  portal: {
    name: 'Sternen-Portal',
    emoji: '🌌',
    mult: 1,
    wrap: true,
    desc: 'Portal-Wände (links raus → rechts rein)',
    walls: [],
  },
  labyrinth: {
    name: 'Kristall-Labyrinth',
    emoji: '🧊',
    mult: 1.25,
    wrap: true,
    desc: '4 Kristall-Inseln · 1,25× Punkte',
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
    desc: 'Geschlossene Wände · 1,5× Punkte!',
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

  const [hud, setHud] = useState({ score: 0, length: 4, combo: 1, slowSec: 0 });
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

    sfxStart();

    const cfg = ARENAS[arena];
    const wallSet = new Set(cfg.walls.map(w => `${w.x},${w.y}`));

    const snake: Array<{ x: number; y: number }> = [
      { x: 9, y: 9 },
      { x: 8, y: 9 },
      { x: 7, y: 9 },
      { x: 6, y: 9 },
    ];
    let dir: Dir = { x: 1, y: 0 };
    const dirQueue: Dir[] = [];

    const isFree = (x: number, y: number) =>
      !wallSet.has(`${x},${y}`) && !snake.some(s => s.x === x && s.y === y);

    const randomFreeCell = (): { x: number; y: number } => {
      for (let tries = 0; tries < 200; tries += 1) {
        const x = Math.floor(Math.random() * GRID);
        const y = Math.floor(Math.random() * GRID);
        if (isFree(x, y)) return { x, y };
      }
      return { x: 1, y: 1 };
    };

    let food = randomFreeCell();
    let bonus: { x: number; y: number; kind: 'star' | 'ice'; ttl: number } | null = null;
    const particles: Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }> = [];

    let score = 0;
    let eaten = 0;
    let combo = 1;
    let comboTimer = 0;
    let slowTimer = 0;
    let moveAcc = 0;
    let gameOver = false;

    const burst = (gx: number, gy: number, color: string, n = 12) => {
      const px = gx * CELL + CELL / 2;
      const py = gy * CELL + CELL / 2;
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = 50 + Math.random() * 110;
        particles.push({ x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.4, color });
      }
    };

    const queueDir = (next: Dir) => {
      const refDir = dirQueue.length > 0 ? dirQueue[dirQueue.length - 1] : dir;
      if (refDir.x + next.x === 0 && refDir.y + next.y === 0) return; // no 180° reverse
      if (refDir.x === next.x && refDir.y === next.y) return;
      if (dirQueue.length < 2) dirQueue.push(next);
    };
    steerRef.current = queueDir;

    // Touch swipe on canvas
    let swipeStart: { x: number; y: number } | null = null;
    const onPointerDown = (e: PointerEvent) => {
      swipeStart = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!swipeStart) return;
      const dx = e.clientX - swipeStart.x;
      const dy = e.clientY - swipeStart.y;
      if (Math.hypot(dx, dy) < 22) return;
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
      if (e.key === ' ') setBoost(true);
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

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (pausedRef.current || gameOver) return;

      if (comboTimer > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) combo = 1;
      }
      if (slowTimer > 0) slowTimer = Math.max(0, slowTimer - dt);
      if (bonus) {
        bonus.ttl -= dt;
        if (bonus.ttl <= 0) bonus = null;
      }

      const baseStep = Math.max(0.085, 0.165 - eaten * 0.0022);
      const stepDuration = slowTimer > 0 ? baseStep * 1.45 : boostRef.current ? baseStep * 0.6 : baseStep;
      moveAcc += dt;

      while (moveAcc >= stepDuration && !gameOver) {
        moveAcc -= stepDuration;
        if (dirQueue.length > 0) dir = dirQueue.shift()!;

        let nx = snake[0].x + dir.x;
        let ny = snake[0].y + dir.y;

        if (cfg.wrap) {
          nx = (nx + GRID) % GRID;
          ny = (ny + GRID) % GRID;
        } else if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) {
          gameOver = true;
          sfxGameOver();
          finishRef.current(score, `${cfg.name} · Länge ${snake.length} · ${eaten} Kristalle`);
          return;
        }

        if (wallSet.has(`${nx},${ny}`) || snake.slice(0, -1).some(s => s.x === nx && s.y === ny)) {
          gameOver = true;
          sfxGameOver();
          finishRef.current(score, `${cfg.name} · Länge ${snake.length} · ${eaten} Kristalle`);
          return;
        }

        snake.unshift({ x: nx, y: ny });

        if (nx === food.x && ny === food.y) {
          eaten += 1;
          combo = comboTimer > 0 ? Math.min(4, combo + 1) : 1;
          comboTimer = 4.2;
          const pts = Math.round(25 * combo * cfg.mult * (boostRef.current ? 1.25 : 1));
          score += pts;
          sfxCoin(combo);
          burst(nx, ny, '#34D399', 14);
          food = randomFreeCell();

          // Spawn special Gold Star or Ice Crystal every 4 apples
          if (!bonus && eaten % 4 === 0) {
            const spot = randomFreeCell();
            bonus = { x: spot.x, y: spot.y, kind: Math.random() < 0.72 ? 'star' : 'ice', ttl: 7.5 };
          }
        } else {
          snake.pop();
        }

        if (bonus && nx === bonus.x && ny === bonus.y) {
          if (bonus.kind === 'star') {
            score += Math.round(150 * cfg.mult);
            sfxPowerup();
            burst(nx, ny, '#FACC15', 18);
          } else {
            slowTimer = 5;
            score += Math.round(60 * cfg.mult);
            sfxFreeze();
            burst(nx, ny, '#38BDF8', 16);
          }
          bonus = null;
        }

        setHud({ score, length: snake.length, combo, slowSec: Math.ceil(slowTimer) });
      }

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      // ==================== RENDER ====================
      ctx.save();
      ctx.scale(dpr, dpr);

      // Subtle checkerboard neon arena
      ctx.fillStyle = '#0A1624';
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.fillStyle = 'rgba(255,255,255,0.028)';
      for (let gx = 0; gx < GRID; gx += 1) {
        for (let gy = 0; gy < GRID; gy += 1) {
          if ((gx + gy) % 2 === 0) ctx.fillRect(gx * CELL, gy * CELL, CELL, CELL);
        }
      }

      // Solid red/pink border for closed Diamond Arena
      if (!cfg.wrap) {
        ctx.strokeStyle = '#EC4899';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, SIZE - 4, SIZE - 4);
      }

      // Labyrinth Crystal Walls
      for (const w of cfg.walls) {
        ctx.fillStyle = '#312E81';
        ctx.strokeStyle = '#818CF8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(w.x * CELL + 2, w.y * CELL + 2, CELL - 4, CELL - 4, 5);
        ctx.fill();
        ctx.stroke();
      }

      // Food Crystal Gem
      const pulse = 1 + Math.sin(ts / 180) * 0.12;
      ctx.save();
      ctx.translate(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#38BDF8';
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(8, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Special Timed Bonus
      if (bonus) {
        ctx.save();
        ctx.translate(bonus.x * CELL + CELL / 2, bonus.y * CELL + CELL / 2);
        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(bonus.kind === 'star' ? '⭐' : '❄️', 0, 1);
        ctx.restore();
      }

      // Glowing Dragon-Snake
      for (let i = snake.length - 1; i >= 0; i -= 1) {
        const seg = snake[i];
        const isHead = i === 0;
        const t = i / Math.max(1, snake.length);
        const pad = isHead ? 1.5 : 2.5 + t * 2.5;
        ctx.fillStyle = isHead
          ? '#6EE7B7'
          : slowTimer > 0
            ? '#38BDF8'
            : i % 2 === 0
              ? '#10B981'
              : '#059669';
        ctx.beginPath();
        ctx.roundRect(seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2, isHead ? 7 : 6);
        ctx.fill();

        if (isHead) {
          // Cute glowing eyes facing movement direction
          const cx = seg.x * CELL + CELL / 2;
          const cy = seg.y * CELL + CELL / 2;
          const perpX = -dir.y * 4;
          const perpY = dir.x * 4;
          const fwdX = dir.x * 3.5;
          const fwdY = dir.y * 3.5;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(cx + fwdX + perpX, cy + fwdY + perpY, 3, 0, Math.PI * 2);
          ctx.arc(cx + fwdX - perpX, cy + fwdY - perpY, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0F172A';
          ctx.beginPath();
          ctx.arc(cx + fwdX * 1.2 + perpX, cy + fwdY * 1.2 + perpY, 1.5, 0, Math.PI * 2);
          ctx.arc(cx + fwdX * 1.2 - perpX, cy + fwdY * 1.2 - perpY, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Particles
      for (const pt of particles) {
        ctx.globalAlpha = Math.max(0, pt.life * 2.5);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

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

  // Arena Selector before starting
  if (!arena) {
    return (
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          margin: '0 auto',
          padding: '1.2rem',
          borderRadius: '24px',
          background: 'linear-gradient(155deg, #022C22 0%, #064E3B 55%, #0F766E 100%)',
          border: '2px solid rgba(52, 211, 153, 0.5)',
          color: '#FFFFFF',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.08em', color: '#6EE7B7' }}>KRISTALL-SNAKE DELUXE</div>
          <h3 style={{ margin: '0.15rem 0 0', fontSize: '1.25rem', fontWeight: 900 }}>Wähle deine Arena!</h3>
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
                border: '1.5px solid rgba(110, 231, 183, 0.45)',
                background: 'rgba(15, 23, 42, 0.55)',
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
              <span style={{ padding: '0.25rem 0.6rem', borderRadius: 99, background: '#10B981', color: '#022C22', fontSize: '11.5px', fontWeight: 900 }}>
                LOS!
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  const dpadBtn: React.CSSProperties = {
    width: '54px',
    height: '46px',
    borderRadius: '14px',
    border: '1.5px solid rgba(110, 231, 183, 0.4)',
    background: 'rgba(15, 23, 42, 0.78)',
    color: '#A7F3D0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    boxShadow: '0 3px 0 rgba(2, 44, 34, 0.9)',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', alignItems: 'center', width: '100%' }}>
      <div
        style={{
          width: '100%',
          maxWidth: '400px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.55rem 0.8rem',
          borderRadius: '16px',
          background: 'rgba(15, 23, 42, 0.85)',
          border: '1.5px solid rgba(52, 211, 153, 0.45)',
          color: '#FFFFFF',
          fontSize: '12.5px',
          fontWeight: 900,
        }}
      >
        <span style={{ color: '#FEF08A', fontVariantNumeric: 'tabular-nums' }}>🐍 {hud.score}</span>
        <span style={{ color: '#6EE7B7' }}>Länge {hud.length}</span>
        {hud.combo > 1 && <span style={{ color: '#FACC15' }}>🔥 ×{hud.combo}</span>}
        {hud.slowSec > 0 && <span style={{ color: '#7DD3FC' }}>❄️ {hud.slowSec}s</span>}
        <button
          type="button"
          onClick={() => setPaused(p => !p)}
          aria-label={paused ? 'Weiter' : 'Pause'}
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.2)',
            background: 'rgba(255,255,255,0.1)',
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

      <canvas
        ref={canvasRef}
        style={{
          width: '100%',
          maxWidth: '400px',
          aspectRatio: '1 / 1',
          borderRadius: '20px',
          border: '2px solid rgba(52, 211, 153, 0.5)',
          boxShadow: '0 16px 36px rgba(2, 44, 34, 0.5)',
          touchAction: 'none',
          userSelect: 'none',
          display: 'block',
        }}
      />

      {/* Touch D-Pad + Turbo Boost */}
      <div style={{ width: '100%', maxWidth: '400px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', padding: '0.2rem 0.4rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 54px)', gap: '5px' }}>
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
            height: '86px',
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
