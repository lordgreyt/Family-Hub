import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import {
  sfxBounce,
  sfxExplosion,
  sfxGameOver,
  sfxHit,
  sfxLaser,
  sfxPowerup,
  sfxStart,
} from '../arcadeSounds';

interface NeonBreakerGameProps {
  onFinish: (score: number, stats: string) => void;
}

interface Brick {
  col: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  kind: 'normal' | 'armor' | 'bomb' | 'gold';
  color: string;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  trail: Array<{ x: number; y: number }>;
}

interface Drop {
  x: number;
  y: number;
  vy: number;
  kind: 'multi' | 'fire' | 'wide' | 'laser' | 'life';
}

interface LaserShot {
  x: number;
  y: number;
  vy: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

const W = 400;
const H = 600;
const COLS = 8;
const COLORS = ['#38BDF8', '#A855F7', '#EC4899', '#FACC15', '#34D399', '#FB923C'];

// 12 handgebaute Kristall-Formationen (8 Spalten × 6 Zeilen: '.' leer, '1' normal, '2' gepanzert, 'B' Bombe, 'G' Gold)
const LEVEL_MAPS: string[][] = [
  ['11111111', '11G11G11', '111BB111', '11111111', '.111111.', '..1111..'],
  ['.11..11.', '11111111', '11G22G11', '.11BB11.', '..1111..', '...11...'],
  ['1.1111.1', '111GG111', '211BB112', '11111111', '1.2222.1', '........'],
  ['...11...', '..1GG1..', '.12BB21.', '12211221', '.111111.', '..1..1..'],
  ['22222222', '1G1111G1', '11B11B11', '11122111', '11111111', '.11..11.'],
  ['12121212', '21G11G12', '121BB121', '21211212', '12111121', '........'],
  ['..2222..', '.21GG12.', '21B22B12', '21111112', '.211112.', '..2..2..'],
  ['11.22.11', '1G1BB1G1', '22111122', '112GG211', '.111111.', '..1111..'],
  ['22111122', '2G2BB2G2', '11222211', '1B1111B1', '221GG122', '........'],
  ['.222222.', '2G1BB1G2', '21222212', '2B1GG1B2', '.221122.', '..1111..'],
  ['2B2222B2', '22G11G22', '112BB211', '221GG122', '12211221', '.211112.'],
  ['222GG222', '2B2222B2', '22G22G22', '2B2BB2B2', '222GG222', '11111111'],
];

export const NeonBreakerGame: React.FC<NeonBreakerGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [hud, setHud] = useState({ score: 0, level: 1, lives: 3, fireSec: 0, laserSec: 0, wideSec: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    sfxStart();

    const paddle = {
      x: W / 2,
      y: H - 46,
      baseW: 84,
      w: 84,
      h: 15,
      wideTimer: 0,
      fireTimer: 0,
      laserTimer: 0,
      laserCd: 0,
    };

    let bricks: Brick[] = [];
    let balls: Ball[] = [];
    const drops: Drop[] = [];
    const lasers: LaserShot[] = [];
    const sparks: Spark[] = [];

    let score = 0;
    let level = 1;
    let lives = 3;
    let bricksBroken = 0;
    let gameOver = false;
    let hudTimer = 0;

    const spawnBall = (x = paddle.x, y = paddle.y - 16, angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.45) => {
      const speed = Math.min(470, 355 + level * 11);
      balls.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 7.5,
        trail: [],
      });
    };

    const loadLevel = (lvl: number) => {
      bricks = [];
      const map = LEVEL_MAPS[(lvl - 1) % LEVEL_MAPS.length];
      const padX = 12;
      const gap = 5;
      const bw = (W - padX * 2 - gap * (COLS - 1)) / COLS;
      const bh = 24;
      map.forEach((rowStr, rIdx) => {
        for (let c = 0; c < COLS; c += 1) {
          const ch = rowStr[c] || '.';
          if (ch === '.') continue;
          const kind: Brick['kind'] = ch === '2' ? 'armor' : ch === 'B' ? 'bomb' : ch === 'G' ? 'gold' : 'normal';
          const hp = kind === 'armor' ? (lvl >= 6 ? 3 : 2) : 1;
          bricks.push({
            col: c,
            row: rIdx,
            x: padX + c * (bw + gap),
            y: 66 + rIdx * (bh + gap),
            w: bw,
            h: bh,
            hp,
            maxHp: hp,
            kind,
            color:
              kind === 'bomb'
                ? '#F43F5E'
                : kind === 'gold'
                  ? '#FACC15'
                  : kind === 'armor'
                    ? '#94A3B8'
                    : COLORS[(rIdx + c + lvl) % COLORS.length],
          });
        }
      });
      balls = [];
      spawnBall();
    };

    const addSparks = (x: number, y: number, color: string, count = 10) => {
      for (let i = 0; i < count; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = 60 + Math.random() * 170;
        sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.4, color, size: 2.5 + Math.random() * 3 });
      }
    };

    const destroyBrick = (idx: number, fromExplosion = false) => {
      const b = bricks[idx];
      if (!b) return;
      bricks.splice(idx, 1);
      bricksBroken += 1;
      score += b.kind === 'gold' ? 90 : b.kind === 'bomb' ? 75 : b.kind === 'armor' ? 60 : 30;
      addSparks(b.x + b.w / 2, b.y + b.h / 2, b.color, b.kind === 'bomb' ? 20 : 10);

      if (b.kind === 'bomb' && !fromExplosion) {
        sfxExplosion(false);
        // 3×3 Kettenreaktion!
        for (let k = bricks.length - 1; k >= 0; k -= 1) {
          const nb = bricks[k];
          if (Math.abs(nb.col - b.col) <= 1 && Math.abs(nb.row - b.row) <= 1) {
            destroyBrick(k, true);
          }
        }
      }

      if (b.kind === 'gold' || Math.random() < 0.16) {
        const pool: Array<Drop['kind']> = ['multi', 'fire', 'wide', 'laser', 'life'];
        const chosen = pool[Math.floor(Math.random() * (lives >= 4 ? 4 : 5))];
        drops.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, vy: 125, kind: chosen });
      }
    };

    loadLevel(level);

    const keys = { left: false, right: false };
    let dragging = false;

    const movePaddleTo = (clientX: number) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      const nx = ((clientX - rect.left) / rect.width) * W;
      paddle.x = Math.max(paddle.w / 2 + 6, Math.min(W - paddle.w / 2 - 6, nx));
    };

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      canvas.setPointerCapture(e.pointerId);
      movePaddleTo(e.clientX);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      movePaddleTo(e.clientX);
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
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
      const dt = Math.min(0.035, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (pausedRef.current || gameOver) return;

      if (paddle.wideTimer > 0) paddle.wideTimer = Math.max(0, paddle.wideTimer - dt);
      if (paddle.fireTimer > 0) paddle.fireTimer = Math.max(0, paddle.fireTimer - dt);
      if (paddle.laserTimer > 0) paddle.laserTimer = Math.max(0, paddle.laserTimer - dt);

      const targetW = paddle.wideTimer > 0 ? 126 : paddle.baseW;
      paddle.w += (targetW - paddle.w) * Math.min(1, dt * 10);

      if (keys.left) paddle.x -= 420 * dt;
      if (keys.right) paddle.x += 420 * dt;
      paddle.x = Math.max(paddle.w / 2 + 6, Math.min(W - paddle.w / 2 - 6, paddle.x));

      // Laser Paddle auto-fire
      if (paddle.laserTimer > 0) {
        paddle.laserCd -= dt;
        if (paddle.laserCd <= 0) {
          paddle.laserCd = 0.28;
          sfxLaser();
          lasers.push({ x: paddle.x - paddle.w / 2 + 8, y: paddle.y - 10, vy: -520 });
          lasers.push({ x: paddle.x + paddle.w / 2 - 8, y: paddle.y - 10, vy: -520 });
        }
      }

      // Lasers vs Bricks
      for (let i = lasers.length - 1; i >= 0; i -= 1) {
        const l = lasers[i];
        l.y += l.vy * dt;
        if (l.y < -10) {
          lasers.splice(i, 1);
          continue;
        }
        for (let j = bricks.length - 1; j >= 0; j -= 1) {
          const b = bricks[j];
          if (l.x >= b.x && l.x <= b.x + b.w && l.y >= b.y && l.y <= b.y + b.h) {
            lasers.splice(i, 1);
            b.hp -= 1;
            if (b.hp <= 0) destroyBrick(j);
            else addSparks(l.x, l.y, '#FFFFFF', 4);
            break;
          }
        }
      }

      // Balls physics
      for (let bi = balls.length - 1; bi >= 0; bi -= 1) {
        const ball = balls[bi];
        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > 8) ball.trail.shift();

        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        // Walls
        if (ball.x - ball.r < 4) {
          ball.x = 4 + ball.r;
          ball.vx = Math.abs(ball.vx);
          sfxBounce(0.9);
        } else if (ball.x + ball.r > W - 4) {
          ball.x = W - 4 - ball.r;
          ball.vx = -Math.abs(ball.vx);
          sfxBounce(0.9);
        }
        if (ball.y - ball.r < 4) {
          ball.y = 4 + ball.r;
          ball.vy = Math.abs(ball.vy);
          sfxBounce(1.05);
        }

        // Paddle bounce
        if (
          ball.vy > 0 &&
          ball.y + ball.r >= paddle.y - paddle.h / 2 &&
          ball.y - ball.r <= paddle.y + paddle.h / 2 &&
          ball.x >= paddle.x - paddle.w / 2 - 4 &&
          ball.x <= paddle.x + paddle.w / 2 + 4
        ) {
          const hitPos = Math.max(-1, Math.min(1, (ball.x - paddle.x) / (paddle.w / 2)));
          const angle = -Math.PI / 2 + hitPos * 1.08;
          const speed = Math.min(510, Math.hypot(ball.vx, ball.vy) * 1.012);
          ball.vx = Math.cos(angle) * speed;
          ball.vy = Math.sin(angle) * speed;
          ball.y = paddle.y - paddle.h / 2 - ball.r - 1;
          sfxBounce(1.2);
          addSparks(ball.x, paddle.y - paddle.h / 2, '#38BDF8', 6);
        }

        // Brick collision
        for (let j = bricks.length - 1; j >= 0; j -= 1) {
          const b = bricks[j];
          const closestX = Math.max(b.x, Math.min(ball.x, b.x + b.w));
          const closestY = Math.max(b.y, Math.min(ball.y, b.y + b.h));
          const dx = ball.x - closestX;
          const dy = ball.y - closestY;
          if (dx * dx + dy * dy <= ball.r * ball.r) {
            const isFire = paddle.fireTimer > 0;
            if (!isFire) {
              if (Math.abs(dx) > Math.abs(dy)) ball.vx = -ball.vx;
              else ball.vy = -ball.vy;
            }
            b.hp -= isFire ? 9 : 1;
            if (b.hp <= 0) {
              destroyBrick(j);
              sfxBounce(1.35);
            } else {
              sfxBounce(0.8);
              addSparks(closestX, closestY, '#FFFFFF', 5);
            }
            if (!isFire) break;
          }
        }

        // Ball lost at bottom
        if (ball.y > H + 20) {
          balls.splice(bi, 1);
        }
      }

      if (balls.length === 0) {
        lives -= 1;
        sfxHit();
        if (lives <= 0) {
          gameOver = true;
          sfxGameOver();
          finishRef.current(score, `Level ${level} · ${bricksBroken} Kristalle zerstört`);
          return;
        }
        spawnBall();
      }

      // Level cleared!
      if (bricks.length === 0) {
        score += 300 + level * 50;
        level += 1;
        sfxPowerup();
        loadLevel(level);
      }

      // Power-up drops
      for (let i = drops.length - 1; i >= 0; i -= 1) {
        const d = drops[i];
        d.y += d.vy * dt;
        if (d.y > H + 20) {
          drops.splice(i, 1);
          continue;
        }
        if (Math.abs(d.x - paddle.x) < paddle.w / 2 + 14 && Math.abs(d.y - paddle.y) < 20) {
          drops.splice(i, 1);
          sfxPowerup();
          if (d.kind === 'multi') {
            const refBall = balls[0];
            if (refBall && balls.length < 6) {
              spawnBall(refBall.x, refBall.y, -Math.PI / 2 - 0.45);
              spawnBall(refBall.x, refBall.y, -Math.PI / 2 + 0.45);
            }
          } else if (d.kind === 'fire') {
            paddle.fireTimer = 7;
          } else if (d.kind === 'wide') {
            paddle.wideTimer = 12;
          } else if (d.kind === 'laser') {
            paddle.laserTimer = 9;
          } else if (d.kind === 'life') {
            lives = Math.min(5, lives + 1);
          }
        }
      }

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) sparks.splice(i, 1);
      }

      hudTimer += dt;
      if (hudTimer >= 0.1) {
        hudTimer = 0;
        setHud({
          score,
          level,
          lives,
          fireSec: Math.ceil(paddle.fireTimer),
          laserSec: Math.ceil(paddle.laserTimer),
          wideSec: Math.ceil(paddle.wideTimer),
        });
      }

      // ==================== RENDER ====================
      ctx.save();
      ctx.scale(dpr, dpr);

      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#120C2E');
      bg.addColorStop(1, '#261347');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Bricks
      for (const b of bricks) {
        ctx.save();
        ctx.fillStyle = b.color;
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 6);
        ctx.fill();
        ctx.stroke();

        // Top gloss highlight
        ctx.fillStyle = 'rgba(255,255,255,0.24)';
        ctx.fillRect(b.x + 3, b.y + 3, b.w - 6, 6);

        if (b.kind === 'bomb') {
          ctx.font = '13px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('💥', b.x + b.w / 2, b.y + b.h / 2 + 1);
        } else if (b.kind === 'gold') {
          ctx.font = '13px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★', b.x + b.w / 2, b.y + b.h / 2 + 1);
        } else if (b.kind === 'armor' && b.hp < b.maxHp) {
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(b.x + 8, b.y + 4);
          ctx.lineTo(b.x + b.w * 0.5, b.y + b.h * 0.55);
          ctx.lineTo(b.x + b.w - 8, b.y + b.h - 4);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Drops
      for (const d of drops) {
        const meta =
          d.kind === 'multi'
            ? { icon: '🔮', color: '#A855F7' }
            : d.kind === 'fire'
              ? { icon: '🔥', color: '#F97316' }
              : d.kind === 'wide'
                ? { icon: '↔️', color: '#38BDF8' }
                : d.kind === 'laser'
                  ? { icon: '⚡', color: '#FACC15' }
                  : { icon: '❤️', color: '#FB7185' };
        ctx.fillStyle = `${meta.color}44`;
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.icon, d.x, d.y + 1);
      }

      // Lasers
      ctx.fillStyle = '#FDE047';
      for (const l of lasers) {
        ctx.fillRect(l.x - 2, l.y - 10, 4, 14);
      }

      // Paddle
      const pGrad = ctx.createLinearGradient(paddle.x - paddle.w / 2, paddle.y, paddle.x + paddle.w / 2, paddle.y);
      pGrad.addColorStop(0, '#38BDF8');
      pGrad.addColorStop(0.5, '#818CF8');
      pGrad.addColorStop(1, '#EC4899');
      ctx.fillStyle = pGrad;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(paddle.x - paddle.w / 2, paddle.y - paddle.h / 2, paddle.w, paddle.h, 8);
      ctx.fill();
      ctx.stroke();

      // Balls + Comet Trail
      for (const ball of balls) {
        const fire = paddle.fireTimer > 0;
        ball.trail.forEach((tr, idx) => {
          ctx.globalAlpha = (idx + 1) / (ball.trail.length * 2.2);
          ctx.fillStyle = fire ? '#FB923C' : '#38BDF8';
          ctx.beginPath();
          ctx.arc(tr.x, tr.y, ball.r * ((idx + 1) / ball.trail.length), 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
        ctx.save();
        ctx.fillStyle = fire ? '#FEF08A' : '#FFFFFF';
        ctx.shadowColor = fire ? '#F97316' : '#38BDF8';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Sparks
      for (const s of sparks) {
        ctx.globalAlpha = Math.max(0, s.life * 2.5);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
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
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', alignItems: 'center', width: '100%' }}>
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.4rem',
          padding: '0.55rem 0.8rem',
          borderRadius: '16px',
          background: 'rgba(15, 23, 42, 0.8)',
          border: '1.5px solid rgba(236, 72, 153, 0.45)',
          color: '#FFFFFF',
          fontSize: '12.5px',
          fontWeight: 900,
        }}
      >
        <span style={{ color: '#FEF08A', fontVariantNumeric: 'tabular-nums' }}>💎 {hud.score}</span>
        <span style={{ color: '#F9A8D4' }}>Level {hud.level}</span>
        <span>{'❤️'.repeat(Math.max(0, hud.lives))}</span>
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

      {(hud.fireSec > 0 || hud.laserSec > 0 || hud.wideSec > 0) && (
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          {hud.fireSec > 0 && <span style={{ padding: '2px 8px', borderRadius: 99, background: 'rgba(249,115,22,0.25)', color: '#FED7AA', fontSize: '11px', fontWeight: 900 }}>🔥 Feuerball {hud.fireSec}s</span>}
          {hud.laserSec > 0 && <span style={{ padding: '2px 8px', borderRadius: 99, background: 'rgba(250,204,21,0.25)', color: '#FEF08A', fontSize: '11px', fontWeight: 900 }}>⚡ Laser {hud.laserSec}s</span>}
          {hud.wideSec > 0 && <span style={{ padding: '2px 8px', borderRadius: 99, background: 'rgba(56,189,248,0.25)', color: '#BAE6FD', fontSize: '11px', fontWeight: 900 }}>↔️ Riesen-Paddle {hud.wideSec}s</span>}
        </div>
      )}

      <div style={{ position: 'relative', width: '100%', maxWidth: '420px' }}>
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            aspectRatio: `${W} / ${H}`,
            borderRadius: '22px',
            border: '2px solid rgba(236, 72, 153, 0.5)',
            boxShadow: '0 16px 36px rgba(15, 23, 42, 0.5)',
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
              borderRadius: '22px',
              background: 'rgba(9, 11, 36, 0.78)',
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
    </div>
  );
};
