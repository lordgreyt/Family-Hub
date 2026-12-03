import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import {
  sfxBounce,
  sfxExplosion,
  sfxGameOver,
  sfxHit,
  sfxLaser,
  sfxLevelUp,
  sfxPowerup,
  sfxStart,
} from '../arcadeSounds';
import { JuiceSystem, drawGlossyStar, drawPowerOrb } from '../arcadeGfx';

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
  kind: 'normal' | 'armor' | 'bomb' | 'gold' | 'prism';
  color: string;
  darkColor: string;
  hitFlash: number;
  spawnDelay: number;
  spawnAnim: number;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  stuckToPaddle: boolean;
  stuckOffset: number;
  stuckTimer: number;
  trail: Array<{ x: number; y: number }>;
}

interface Drop {
  x: number;
  y: number;
  vy: number;
  kind: 'multi' | 'fire' | 'wide' | 'laser' | 'net' | 'catch' | 'life';
}

interface LaserShot {
  x: number;
  y: number;
  vy: number;
}

interface BossBolt {
  x: number;
  y: number;
  vy: number;
}

const W = 400;
const H = 600;
const COLS = 8;

const PALETTE: Array<{ main: string; dark: string }> = [
  { main: '#38BDF8', dark: '#0369A1' },
  { main: '#A855F7', dark: '#581C87' },
  { main: '#EC4899', dark: '#9D174D' },
  { main: '#FACC15', dark: '#A16207' },
  { main: '#34D399', dark: '#065F46' },
  { main: '#FB923C', dark: '#9A3412' },
];

const LEVEL_MAPS: string[][] = [
  ['11111111', '11G11G11', '111BB111', '11P11P11', '.111111.', '..1111..'],
  ['.11..11.', '111P1111', '11G22G11', '.11BB11.', '..1111..', '...11...'],
  ['1.1111.1', '111GG111', '21PBBP12', '11111111', '1.2222.1', '........'],
  ['...11...', '..1GG1..', '.12BB21.', '12P11P21', '.111111.', '..1..1..'],
  ['22222222', '1G1PP1G1', '11B11B11', '11122111', '11111111', '.11..11.'],
  ['12121212', '21G11G12', '12PBBP21', '21211212', '12111121', '........'],
  ['..2222..', '.21GG12.', '21B22B12', '2P1111P2', '.211112.', '..2..2..'],
  ['11.22.11', '1G1BB1G1', '221PP122', '112GG211', '.111111.', '..1111..'],
  ['22111122', '2G2BB2G2', '11222211', '1B1PP1B1', '221GG122', '........'],
  ['.222222.', '2G1BB1G2', '212PP212', '2B1GG1B2', '.221122.', '..1111..'],
  ['2B2222B2', '22G11G22', '1P2BB2P1', '221GG122', '12211221', '.211112.'],
  ['222GG222', '2B2PP2B2', '22G22G22', '2B2BB2B2', '222GG222', '11111111'],
];

export const NeonBreakerGame: React.FC<NeonBreakerGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [hud, setHud] = useState({
    score: 0,
    level: 1,
    lives: 3,
    combo: 0,
    fireSec: 0,
    laserSec: 0,
    wideSec: 0,
    netSec: 0,
    catchSec: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    sfxStart();
    const juice = new JuiceSystem();

    const dust = Array.from({ length: 48 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vy: 10 + Math.random() * 18,
      r: 0.9 + Math.random() * 1.6,
      alpha: 0.15 + Math.random() * 0.35,
    }));

    const paddle = {
      x: W / 2,
      y: H - 52,
      baseW: 90,
      w: 90,
      h: 16,
      recoil: 0,
      wideTimer: 0,
      shrinkTimer: 0,
      fireTimer: 0,
      laserTimer: 0,
      netTimer: 0,
      catchTimer: 0,
      laserCd: 0,
    };

    // Moving deflector bumper + Neon Boss-Core on boss levels (4, 8, 12...)
    const bumper = {
      active: false,
      x: W / 2,
      y: 292,
      w: 88,
      h: 11,
      vx: 105,
    };

    const bossCore = {
      active: false,
      x: W / 2,
      y: 44,
      r: 20,
      vx: 85,
      hp: 0,
      maxHp: 12,
      shootCd: 2.2,
      hitFlash: 0,
    };

    let bricks: Brick[] = [];
    let balls: Ball[] = [];
    const drops: Drop[] = [];
    const lasers: LaserShot[] = [];
    const bossBolts: BossBolt[] = [];

    let score = 0;
    let level = 1;
    let lives = 3;
    let combo = 0;
    let bricksBroken = 0;
    let wallFlashL = 0;
    let wallFlashR = 0;
    let wallFlashT = 0;
    let gameOver = false;
    let hudTimer = 0;

    const launchAngle = () => -Math.PI / 2 + (Math.random() - 0.5) * 0.42;

    const spawnBall = (
      x = paddle.x,
      y = paddle.y - 18,
      angle = launchAngle(),
      stuck = false
    ) => {
      const speed = Math.min(485, 365 + level * 11);
      balls.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 8,
        stuckToPaddle: stuck,
        stuckOffset: 0,
        stuckTimer: stuck ? 2.2 : 0,
        trail: [],
      });
    };

    const releaseStuckBalls = () => {
      for (const b of balls) {
        if (!b.stuckToPaddle) continue;
        b.stuckToPaddle = false;
        const speed = Math.min(485, 365 + level * 11);
        const hitPos = Math.max(-0.85, Math.min(0.85, b.stuckOffset / (paddle.w / 2)));
        const ang = -Math.PI / 2 + hitPos * 0.85 + (Math.random() - 0.5) * 0.08;
        b.vx = Math.cos(ang) * speed;
        b.vy = Math.sin(ang) * speed;
        sfxBounce(1.18);
      }
    };

    const loadLevel = (lvl: number, announce = false) => {
      bricks = [];
      const map = LEVEL_MAPS[(lvl - 1) % LEVEL_MAPS.length];
      const padX = 12;
      const gap = 5;
      const bw = (W - padX * 2 - gap * (COLS - 1)) / COLS;
      const bh = 25;
      map.forEach((rowStr, rIdx) => {
        for (let c = 0; c < COLS; c += 1) {
          const ch = rowStr[c] || '.';
          if (ch === '.') continue;
          const kind: Brick['kind'] =
            ch === '2' ? 'armor' : ch === 'B' ? 'bomb' : ch === 'G' ? 'gold' : ch === 'P' ? 'prism' : 'normal';
          const hp = kind === 'armor' ? (lvl >= 6 ? 3 : 2) : 1;
          const pal = PALETTE[(rIdx + c + lvl) % PALETTE.length];
          bricks.push({
            col: c,
            row: rIdx,
            x: padX + c * (bw + gap),
            y: 78 + rIdx * (bh + gap),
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
                  : kind === 'prism'
                    ? '#22D3EE'
                    : kind === 'armor'
                      ? '#94A3B8'
                      : pal.main,
            darkColor:
              kind === 'bomb'
                ? '#881337'
                : kind === 'gold'
                  ? '#92400E'
                  : kind === 'prism'
                    ? '#7E22CE'
                    : kind === 'armor'
                      ? '#334155'
                      : pal.dark,
            hitFlash: 0,
            spawnDelay: rIdx * 0.055 + c * 0.015,
            spawnAnim: 0,
          });
        }
      });
      bumper.active = lvl % 4 === 0;
      bumper.x = W / 2;
      bossCore.active = lvl % 4 === 0;
      bossCore.x = W / 2;
      bossCore.maxHp = 8 + lvl * 2;
      bossCore.hp = bossCore.maxHp;
      bossCore.shootCd = 2.0;
      bossBolts.length = 0;
      balls = [];
      combo = 0;
      spawnBall(paddle.x, paddle.y - 18, launchAngle(), true);
      if (announce) {
        juice.addPopup(
          W / 2,
          H * 0.48,
          bumper.active ? `⚡ BOSS-KERN LEVEL ${lvl}!` : `✨ LEVEL ${lvl}!`,
          '#FEF08A',
          20,
          1.3
        );
        juice.addWave(W / 2, H * 0.44, 145, '#EC4899', 0.55, 5);
      }
    };

    const destroyBrick = (idx: number, fromExplosion = false) => {
      const b = bricks[idx];
      if (!b) return;
      bricks.splice(idx, 1);
      bricksBroken += 1;
      combo += 1;
      const overchargeMult = combo >= 10 ? 1.5 : 1;
      const mult = Math.min(4, 1 + Math.floor(combo / 4));
      const basePts =
        b.kind === 'gold' ? 95 : b.kind === 'prism' ? 110 : b.kind === 'bomb' ? 80 : b.kind === 'armor' ? 65 : 30;
      const pts = Math.round(basePts * mult * overchargeMult);
      score += pts;

      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;

      juice.burst(cx, cy, b.color, {
        count: b.kind === 'bomb' || b.kind === 'prism' ? 28 : 12,
        speed: b.kind === 'bomb' ? 250 : 175,
        shape: b.kind === 'gold' || b.kind === 'prism' ? 'star' : 'shard',
        gravity: 260,
        secondaryColor: '#FFFFFF',
      });

      if (b.kind === 'prism' && !fromExplosion) {
        sfxPowerup();
        juice.addWave(cx, cy, 92, '#22D3EE', 0.4, 4);
        juice.addPopup(cx, cy, '💎 PRISMA-SPLITTER!', '#A5F3FC', 14.5, 1.0);
        // Destroy cross neighbors (same row +-1 or same col +-1) AND split a ball!
        for (let k = bricks.length - 1; k >= 0; k -= 1) {
          const nb = bricks[k];
          if ((nb.row === b.row && Math.abs(nb.col - b.col) === 1) || (nb.col === b.col && Math.abs(nb.row - b.row) === 1)) {
            destroyBrick(k, true);
          }
        }
        if (balls.length < 5) {
          spawnBall(cx, cy, -Math.PI / 2 + (Math.random() - 0.5) * 0.9, false);
        }
      } else if (b.kind === 'bomb' && !fromExplosion) {
        sfxExplosion(true);
        juice.addHitStop(0.05);
        juice.addShake(12);
        juice.addFlash('#FB7185', 0.24);
        juice.addWave(cx, cy, 115, '#F43F5E', 0.45, 5);
        juice.addPopup(cx, cy, '💥 MEGA-BOMBE!', '#FEF08A', 15, 1.05);
        for (let k = bricks.length - 1; k >= 0; k -= 1) {
          const nb = bricks[k];
          if (Math.abs(nb.col - b.col) <= 1 && Math.abs(nb.row - b.row) <= 1) {
            destroyBrick(k, true);
          }
        }
      } else if (b.kind === 'gold') {
        juice.addWave(cx, cy, 50, '#FACC15', 0.3, 3);
        juice.addPopup(cx, cy, `+${pts} ★`, '#FEF08A', 13);
      } else if (combo > 0 && combo % 5 === 0) {
        juice.addPopup(cx, cy, `COMBO ×${mult}! +${pts}`, '#7DD3FC', 14);
      }

      if (b.kind === 'gold' || Math.random() < 0.19) {
        const pool: Array<Drop['kind']> = ['multi', 'fire', 'wide', 'laser', 'net', 'catch', 'life'];
        const limit = lives >= 4 ? 6 : 7;
        const chosen = pool[Math.floor(Math.random() * limit)];
        drops.push({ x: cx, y: cy, vy: 128, kind: chosen });
      }
    };

    loadLevel(level, false);

    const keys = { left: false, right: false };
    let dragging = false;

    const movePaddleTo = (clientX: number) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      const nx = ((clientX - rect.left) / rect.width) * W;
      paddle.x = Math.max(paddle.w / 2 + 8, Math.min(W - paddle.w / 2 - 8, nx));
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
      releaseStuckBalls();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
      if (e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        releaseStuckBalls();
      }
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
      const rawDt = Math.min(0.035, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (pausedRef.current || gameOver) return;

      const frozen = juice.consumeHitStop(rawDt);
      const dt = frozen ? 0 : rawDt;

      if (!frozen) {
        if (paddle.wideTimer > 0) paddle.wideTimer = Math.max(0, paddle.wideTimer - dt);
        if (paddle.shrinkTimer > 0) paddle.shrinkTimer = Math.max(0, paddle.shrinkTimer - dt);
        if (paddle.fireTimer > 0) paddle.fireTimer = Math.max(0, paddle.fireTimer - dt);
        if (paddle.laserTimer > 0) paddle.laserTimer = Math.max(0, paddle.laserTimer - dt);
        if (paddle.netTimer > 0) paddle.netTimer = Math.max(0, paddle.netTimer - dt);
        if (paddle.catchTimer > 0) paddle.catchTimer = Math.max(0, paddle.catchTimer - dt);
        if (paddle.recoil > 0) paddle.recoil = Math.max(0, paddle.recoil - dt * 7);
        if (wallFlashL > 0) wallFlashL = Math.max(0, wallFlashL - dt * 4);
        if (wallFlashR > 0) wallFlashR = Math.max(0, wallFlashR - dt * 4);
        if (wallFlashT > 0) wallFlashT = Math.max(0, wallFlashT - dt * 4);

        const targetW = paddle.wideTimer > 0 ? 136 : paddle.shrinkTimer > 0 ? 64 : paddle.baseW;
        paddle.w += (targetW - paddle.w) * Math.min(1, dt * 11);

        if (keys.left) paddle.x -= 435 * dt;
        if (keys.right) paddle.x += 435 * dt;
        paddle.x = Math.max(paddle.w / 2 + 8, Math.min(W - paddle.w / 2 - 8, paddle.x));

        // Patrolling bumper & Neon Boss-Core on boss levels (4, 8, 12...)
        if (bumper.active) {
          bumper.x += bumper.vx * dt;
          if (bumper.x - bumper.w / 2 < 16 || bumper.x + bumper.w / 2 > W - 16) {
            bumper.vx *= -1;
          }
        }
        if (bossCore.active && bossCore.hp > 0) {
          if (bossCore.hitFlash > 0) bossCore.hitFlash = Math.max(0, bossCore.hitFlash - dt);
          bossCore.x += bossCore.vx * dt;
          if (bossCore.x < 46 || bossCore.x > W - 46) bossCore.vx *= -1;
          bossCore.shootCd -= dt;
          if (bossCore.shootCd <= 0) {
            bossCore.shootCd = Math.max(1.35, 2.35 - level * 0.08);
            bossBolts.push({ x: bossCore.x, y: bossCore.y + bossCore.r, vy: 215 });
          }
        }
        for (let i = bossBolts.length - 1; i >= 0; i -= 1) {
          const bb = bossBolts[i];
          bb.y += bb.vy * dt;
          if (bb.y > H + 16) {
            bossBolts.splice(i, 1);
            continue;
          }
          if (Math.abs(bb.x - paddle.x) < paddle.w / 2 + 6 && Math.abs(bb.y - paddle.y) < 16) {
            bossBolts.splice(i, 1);
            if (paddle.netTimer <= 0) {
              paddle.shrinkTimer = 4.2;
              sfxHit();
              juice.addShake(6);
              juice.burst(bb.x, paddle.y, '#F43F5E', { count: 14, speed: 150, shape: 'shard' });
              juice.addPopup(paddle.x, paddle.y - 24, '⚡ SCHRUMPF-BOLZEN!', '#FDA4AF', 12.5);
            }
          }
        }

        for (const d of dust) {
          d.y += d.vy * dt;
          if (d.y > H + 6) {
            d.y = -6;
            d.x = Math.random() * W;
          }
        }
        for (const b of bricks) {
          if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
          if (b.spawnDelay > 0) {
            b.spawnDelay = Math.max(0, b.spawnDelay - dt);
          } else if (b.spawnAnim < 1) {
            b.spawnAnim = Math.min(1, b.spawnAnim + dt * 5.2);
          }
        }

        // Laser Paddle auto-fire
        if (paddle.laserTimer > 0) {
          paddle.laserCd -= dt;
          if (paddle.laserCd <= 0) {
            paddle.laserCd = 0.25;
            sfxLaser();
            lasers.push({ x: paddle.x - paddle.w / 2 + 10, y: paddle.y - 12, vy: -550 });
            lasers.push({ x: paddle.x + paddle.w / 2 - 10, y: paddle.y - 12, vy: -550 });
          }
        }

        // Lasers vs Bricks
        for (let i = lasers.length - 1; i >= 0; i -= 1) {
          const l = lasers[i];
          l.y += l.vy * dt;
          if (l.y < -12) {
            lasers.splice(i, 1);
            continue;
          }
          if (bossCore.active && bossCore.hp > 0 && Math.hypot(l.x - bossCore.x, l.y - bossCore.y) <= bossCore.r + 4) {
            lasers.splice(i, 1);
            bossCore.hp -= 1;
            bossCore.hitFlash = 0.12;
            score += 40;
            juice.burst(l.x, l.y, '#FACC15', { count: 6, speed: 120, size: 2.2 });
            if (bossCore.hp <= 0) {
              bossCore.active = false;
              score += 800;
              sfxExplosion(true);
              juice.addHitStop(0.06);
              juice.addShake(15);
              juice.addWave(bossCore.x, bossCore.y, 150, '#FACC15', 0.55, 6);
              juice.addPopup(bossCore.x, bossCore.y + 12, '💥 BOSS-KERN ZERSTÖRT! +800!', '#FEF08A', 16, 1.3);
            }
            continue;
          }
          for (let j = bricks.length - 1; j >= 0; j -= 1) {
            const b = bricks[j];
            if (l.x >= b.x && l.x <= b.x + b.w && l.y >= b.y && l.y <= b.y + b.h) {
              lasers.splice(i, 1);
              b.hp -= 1;
              b.hitFlash = 0.12;
              if (b.hp <= 0) destroyBrick(j);
              else juice.burst(l.x, l.y, '#FFFFFF', { count: 5, speed: 95, size: 2.2 });
              break;
            }
          }
        }

        // Balls physics
        for (let bi = balls.length - 1; bi >= 0; bi -= 1) {
          const ball = balls[bi];
          if (ball.stuckToPaddle) {
            ball.x = Math.max(14, Math.min(W - 14, paddle.x + ball.stuckOffset));
            ball.y = paddle.y - paddle.h / 2 - ball.r - 2;
            ball.stuckTimer -= dt;
            if (ball.stuckTimer <= 0) releaseStuckBalls();
            continue;
          }

          ball.trail.push({ x: ball.x, y: ball.y });
          if (ball.trail.length > 12) ball.trail.shift();

          ball.x += ball.vx * dt;
          ball.y += ball.vy * dt;

          if (ball.x - ball.r < 6) {
            ball.x = 6 + ball.r;
            ball.vx = Math.abs(ball.vx);
            wallFlashL = 1;
            sfxBounce(0.9);
            juice.burst(6, ball.y, '#38BDF8', { count: 5, speed: 90, size: 2.2 });
          } else if (ball.x + ball.r > W - 6) {
            ball.x = W - 6 - ball.r;
            ball.vx = -Math.abs(ball.vx);
            wallFlashR = 1;
            sfxBounce(0.9);
            juice.burst(W - 6, ball.y, '#EC4899', { count: 5, speed: 90, size: 2.2 });
          }
          if (ball.y - ball.r < 6) {
            ball.y = 6 + ball.r;
            ball.vy = Math.abs(ball.vy);
            wallFlashT = 1;
            sfxBounce(1.05);
            juice.burst(ball.x, 6, '#A855F7', { count: 5, speed: 90, size: 2.2 });
          }

          // Neon Safety Net bounce at bottom!
          if (paddle.netTimer > 0 && ball.vy > 0 && ball.y + ball.r >= H - 14) {
            ball.y = H - 14 - ball.r;
            ball.vy = -Math.abs(ball.vy);
            sfxBounce(1.3);
            juice.addWave(ball.x, H - 14, 42, '#38BDF8', 0.28, 3);
            juice.burst(ball.x, H - 14, '#7DD3FC', { count: 9, speed: 120, size: 2.5 });
          }

          // Boss-level patrolling deflector bumper
          if (
            bumper.active &&
            ball.x + ball.r >= bumper.x - bumper.w / 2 &&
            ball.x - ball.r <= bumper.x + bumper.w / 2 &&
            ball.y + ball.r >= bumper.y - bumper.h / 2 &&
            ball.y - ball.r <= bumper.y + bumper.h / 2
          ) {
            ball.vy = ball.y < bumper.y ? -Math.abs(ball.vy) : Math.abs(ball.vy);
            sfxBounce(0.75);
            juice.burst(ball.x, bumper.y, '#FACC15', { count: 6, speed: 110, size: 2.4 });
          }

          // Paddle bounce / Magnet catch
          if (
            ball.vy > 0 &&
            ball.y + ball.r >= paddle.y - paddle.h / 2 &&
            ball.y - ball.r <= paddle.y + paddle.h / 2 &&
            ball.x >= paddle.x - paddle.w / 2 - 5 &&
            ball.x <= paddle.x + paddle.w / 2 + 5
          ) {
            paddle.recoil = 1;
            combo = 0;
            if (paddle.catchTimer > 0 && balls.length === 1) {
              ball.stuckToPaddle = true;
              ball.stuckOffset = Math.max(-paddle.w * 0.4, Math.min(paddle.w * 0.4, ball.x - paddle.x));
              ball.stuckTimer = 2.6;
              sfxBounce(1.35);
            } else {
              const hitPos = Math.max(-1, Math.min(1, (ball.x - paddle.x) / (paddle.w / 2)));
              const angle = -Math.PI / 2 + hitPos * 1.08;
              const speed = Math.min(530, Math.hypot(ball.vx, ball.vy) * 1.012);
              ball.vx = Math.cos(angle) * speed;
              ball.vy = Math.sin(angle) * speed;
              ball.y = paddle.y - paddle.h / 2 - ball.r - 1;
              sfxBounce(1.2);
              juice.burst(ball.x, paddle.y - paddle.h / 2, '#38BDF8', { count: 8, speed: 120, size: 2.5 });
            }
          }

          // Boss-Core Ball Collision!
          if (bossCore.active && bossCore.hp > 0) {
            const bdx = ball.x - bossCore.x;
            const bdy = ball.y - bossCore.y;
            const bdist = Math.hypot(bdx, bdy);
            if (bdist <= ball.r + bossCore.r) {
              const nx = bdx / (bdist || 1);
              const ny = bdy / (bdist || 1);
              const spd = Math.hypot(ball.vx, ball.vy);
              ball.vx = nx * spd;
              ball.vy = ny * spd;
              ball.x = bossCore.x + nx * (ball.r + bossCore.r + 2);
              ball.y = bossCore.y + ny * (ball.r + bossCore.r + 2);
              bossCore.hp -= paddle.fireTimer > 0 ? 3 : 1;
              bossCore.hitFlash = 0.14;
              score += 75;
              sfxBounce(1.45);
              juice.addShake(4.5);
              juice.burst(ball.x, ball.y, '#F43F5E', { count: 12, speed: 165, shape: 'star' });
              if (bossCore.hp <= 0) {
                bossCore.active = false;
                score += 800;
                sfxExplosion(true);
                juice.addHitStop(0.06);
                juice.addShake(15);
                juice.addFlash('#FACC15', 0.34);
                juice.addWave(bossCore.x, bossCore.y, 150, '#FACC15', 0.55, 6);
                juice.burst(bossCore.x, bossCore.y, '#FACC15', { count: 38, speed: 260, shape: 'star', secondaryColor: '#EC4899' });
                juice.addPopup(bossCore.x, bossCore.y + 12, '💥 BOSS-KERN ZERSTÖRT! +800!', '#FEF08A', 16, 1.3);
                drops.push({ x: bossCore.x - 18, y: bossCore.y, vy: 120, kind: 'multi' });
                drops.push({ x: bossCore.x + 18, y: bossCore.y, vy: 120, kind: 'laser' });
              }
            }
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
              b.hitFlash = 0.14;
              if (b.hp <= 0) {
                destroyBrick(j);
                sfxBounce(Math.min(1.85, 1.2 + combo * 0.05));
              } else {
                sfxBounce(0.78);
                juice.addShake(2.5);
                juice.burst(closestX, closestY, '#E2E8F0', { count: 7, speed: 120, shape: 'shard' });
              }
              if (!isFire) break;
            }
          }

          if (ball.y > H + 24) {
            balls.splice(bi, 1);
          }
        }

        if (balls.length === 0) {
          lives -= 1;
          combo = 0;
          sfxHit();
          juice.addShake(11);
          juice.addFlash('#FB7185', 0.3);
          if (lives <= 0) {
            gameOver = true;
            sfxGameOver();
            finishRef.current(score, `Level ${level} · ${bricksBroken} Kristalle zerstört`);
            return;
          }
          spawnBall(paddle.x, paddle.y - 18, launchAngle(), true);
        }

        if (bricks.length === 0) {
          const lvlBonus = 300 + level * 60;
          score += lvlBonus;
          level += 1;
          sfxLevelUp();
          loadLevel(level, true);
        }

        // Power-up drops
        for (let i = drops.length - 1; i >= 0; i -= 1) {
          const d = drops[i];
          d.y += d.vy * dt;
          if (d.y > H + 24) {
            drops.splice(i, 1);
            continue;
          }
          if (Math.abs(d.x - paddle.x) < paddle.w / 2 + 15 && Math.abs(d.y - paddle.y) < 22) {
            drops.splice(i, 1);
            sfxPowerup();
            juice.addWave(paddle.x, paddle.y, 64, '#FACC15', 0.34, 3);
            if (d.kind === 'multi') {
              const refBall = balls.find(b => !b.stuckToPaddle) || balls[0];
              if (refBall && balls.length < 6) {
                refBall.stuckToPaddle = false;
                spawnBall(refBall.x, refBall.y, -Math.PI / 2 - 0.45, false);
                spawnBall(refBall.x, refBall.y, -Math.PI / 2 + 0.45, false);
              }
              juice.addPopup(paddle.x, paddle.y - 24, '🔮 MULTIBALL!', '#C084FC', 15);
            } else if (d.kind === 'fire') {
              paddle.fireTimer = 7.5;
              juice.addPopup(paddle.x, paddle.y - 24, '🔥 FEUERBALL!', '#FB923C', 15);
            } else if (d.kind === 'wide') {
              paddle.wideTimer = 12;
              juice.addPopup(paddle.x, paddle.y - 24, '↔️ RIESEN-PADDLE!', '#38BDF8', 15);
            } else if (d.kind === 'laser') {
              paddle.laserTimer = 9;
              juice.addPopup(paddle.x, paddle.y - 24, '⚡ DOPPEL-LASER!', '#FEF08A', 15);
            } else if (d.kind === 'net') {
              paddle.netTimer = 10;
              juice.addPopup(paddle.x, paddle.y - 24, '🛡️ SCHUTZNETZ!', '#38BDF8', 15);
            } else if (d.kind === 'catch') {
              paddle.catchTimer = 11;
              juice.addPopup(paddle.x, paddle.y - 24, '🧲 MAGNET-FANG!', '#EC4899', 15);
            } else if (d.kind === 'life') {
              lives = Math.min(5, lives + 1);
              juice.addPopup(paddle.x, paddle.y - 24, '❤️ +1 LEBEN!', '#FDA4AF', 15);
            }
          }
        }

        juice.update(dt);

        hudTimer += dt;
        if (hudTimer >= 0.09) {
          hudTimer = 0;
          setHud({
            score,
            level,
            lives,
            combo,
            fireSec: Math.ceil(paddle.fireTimer),
            laserSec: Math.ceil(paddle.laserTimer),
            wideSec: Math.ceil(paddle.wideTimer),
            netSec: Math.ceil(paddle.netTimer),
            catchSec: Math.ceil(paddle.catchTimer),
          });
        }
      }

      // ==================== RENDER ====================
      ctx.save();
      ctx.scale(dpr, dpr);
      if (juice.shake > 0) {
        ctx.translate((Math.random() - 0.5) * juice.shake, (Math.random() - 0.5) * juice.shake);
      }

      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#09061E');
      bg.addColorStop(0.5, '#190C38');
      bg.addColorStop(1, '#2B0D47');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const glow1 = ctx.createRadialGradient(60, 120, 10, 60, 120, 180);
      glow1.addColorStop(0, 'rgba(56, 189, 248, 0.15)');
      glow1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow1;
      ctx.fillRect(0, 0, W, H);

      const glow2 = ctx.createRadialGradient(W - 50, H - 140, 10, W - 50, H - 140, 200);
      glow2.addColorStop(0, 'rgba(236, 72, 153, 0.17)');
      glow2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow2;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = 'rgba(167, 139, 250, 0.07)';
      ctx.lineWidth = 1;
      for (let x = 25; x < W; x += 25) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 25; y < H; y += 25) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      for (const d of dust) {
        ctx.fillStyle = `rgba(224, 231, 255, ${d.alpha})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = `rgba(56, 189, 248, ${0.25 + wallFlashL * 0.75})`;
      ctx.fillRect(0, 0, 4, H);
      ctx.fillStyle = `rgba(236, 72, 153, ${0.25 + wallFlashR * 0.75})`;
      ctx.fillRect(W - 4, 0, 4, H);
      ctx.fillStyle = `rgba(168, 85, 247, ${0.25 + wallFlashT * 0.75})`;
      ctx.fillRect(0, 0, W, 4);

      // Neon Energy Safety Net at Bottom!
      if (paddle.netTimer > 0) {
        const pulse = 0.65 + 0.35 * Math.sin(ts / 110);
        ctx.save();
        ctx.strokeStyle = `rgba(56, 189, 248, ${pulse})`;
        ctx.shadowColor = '#38BDF8';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(8, H - 14);
        ctx.lineTo(W - 8, H - 14);
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      // Boss-Core Orb & Crimson Boss Bolts on Boss Levels
      if (bossCore.active && bossCore.hp > 0) {
        ctx.save();
        const hpRatio = Math.max(0, bossCore.hp / bossCore.maxHp);
        const pulse = 1 + Math.sin(ts / 120) * 0.08;
        const cg = ctx.createRadialGradient(bossCore.x, bossCore.y, 4, bossCore.x, bossCore.y, bossCore.r * 1.8 * pulse);
        cg.addColorStop(0, bossCore.hitFlash > 0 ? '#FFFFFF' : '#FEF08A');
        cg.addColorStop(0.45, '#F43F5E');
        cg.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(bossCore.x, bossCore.y, bossCore.r * 1.8 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = bossCore.hitFlash > 0 ? '#FFFFFF' : '#9F1239';
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(bossCore.x, bossCore.y, bossCore.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Circular HP Ring around Boss-Core
        ctx.strokeStyle = '#34D399';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(bossCore.x, bossCore.y, bossCore.r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
        ctx.stroke();

        ctx.fillStyle = '#FEF08A';
        ctx.font = '900 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('👾', bossCore.x, bossCore.y + 1);
        ctx.restore();
      }

      for (const bb of bossBolts) {
        ctx.save();
        ctx.fillStyle = '#F43F5E';
        ctx.shadowColor = '#FB7185';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(bb.x, bb.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(bb.x, bb.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Boss-Level Patrolling Deflector Bumper
      if (bumper.active) {
        ctx.save();
        const bgGrad = ctx.createLinearGradient(bumper.x - bumper.w / 2, bumper.y, bumper.x + bumper.w / 2, bumper.y);
        bgGrad.addColorStop(0, '#F59E0B');
        bgGrad.addColorStop(0.5, '#FEF08A');
        bgGrad.addColorStop(1, '#F59E0B');
        ctx.fillStyle = bgGrad;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.shadowColor = '#FACC15';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.roundRect(bumper.x - bumper.w / 2, bumper.y - bumper.h / 2, bumper.w, bumper.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Faceted 3D Crystal Bricks with Spawn Pop-In & Specular Sweep
      const shimmerSweep = ((ts / 1200) % 2.4) - 0.5;
      for (const b of bricks) {
        if (b.spawnAnim <= 0.01) continue;
        const sc = 0.3 + 0.7 * (1 - Math.pow(1 - b.spawnAnim, 3));
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(sc, sc);
        ctx.translate(-cx, -cy);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        ctx.beginPath();
        ctx.roundRect(b.x + 2, b.y + 4, b.w, b.h, 6);
        ctx.fill();

        const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
        grad.addColorStop(0, b.hitFlash > 0 ? '#FFFFFF' : b.color);
        grad.addColorStop(1, b.darkColor);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 6);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.beginPath();
        ctx.roundRect(b.x + 3, b.y + 2.5, b.w - 6, 6, 3);
        ctx.fill();

        // Diagonal crystal facet glint
        ctx.fillStyle = b.kind === 'gold' && Math.abs(shimmerSweep - b.col / COLS) < 0.25 ? 'rgba(255,255,255,0.45)' : 'rgba(255, 255, 255, 0.12)';
        ctx.beginPath();
        ctx.moveTo(b.x + 4, b.y + b.h - 3);
        ctx.lineTo(b.x + b.w * 0.42, b.y + 3);
        ctx.lineTo(b.x + b.w * 0.58, b.y + 3);
        ctx.lineTo(b.x + b.w * 0.2, b.y + b.h - 3);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = b.kind === 'gold' ? '#FEF9C3' : 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 6);
        ctx.stroke();

        if (b.kind === 'bomb') {
          const pulse = 0.65 + 0.35 * Math.sin(ts / 120 + b.col);
          ctx.fillStyle = `rgba(254, 240, 138, ${pulse})`;
          ctx.shadowColor = '#F43F5E';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#881337';
          ctx.beginPath();
          ctx.arc(cx, cy, 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else if (b.kind === 'gold') {
          ctx.translate(cx, cy);
          drawGlossyStar(ctx, 7.5, '#FEF08A', '#FFFFFF');
        } else if (b.kind === 'prism') {
          ctx.translate(cx, cy);
          ctx.rotate(ts / 350);
          ctx.fillStyle = '#ECFEFF';
          ctx.strokeStyle = '#F0ABFC';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(0, -8);
          ctx.lineTo(7, 0);
          ctx.lineTo(0, 8);
          ctx.lineTo(-7, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (b.kind === 'armor') {
          ctx.fillStyle = '#E2E8F0';
          for (const [rx, ry] of [
            [b.x + 5, b.y + 5],
            [b.x + b.w - 5, b.y + 5],
            [b.x + 5, b.y + b.h - 5],
            [b.x + b.w - 5, b.y + b.h - 5],
          ]) {
            ctx.beginPath();
            ctx.arc(rx, ry, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
          if (b.hp < b.maxHp) {
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(b.x + 9, b.y + 3);
            ctx.lineTo(cx, cy + 2);
            ctx.lineTo(b.x + b.w - 9, b.y + b.h - 3);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Power-Up Orbs
      for (const d of drops) {
        const meta =
          d.kind === 'multi'
            ? { label: '3×', color: '#A855F7' }
            : d.kind === 'fire'
              ? { label: '🔥', color: '#F97316' }
              : d.kind === 'wide'
                ? { label: '↔', color: '#38BDF8' }
                : d.kind === 'laser'
                  ? { label: '⚡', color: '#FACC15' }
                  : d.kind === 'net'
                    ? { label: '🛡️', color: '#38BDF8' }
                    : d.kind === 'catch'
                      ? { label: '🧲', color: '#EC4899' }
                      : { label: '+♥', color: '#FB7185' };
        drawPowerOrb(ctx, d.x, d.y, 13.5, meta.color, meta.label, ts);
      }

      // Lasers
      for (const l of lasers) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.shadowColor = '#FACC15';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.roundRect(l.x - 2.5, l.y - 12, 5, 16, 2.5);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(l.x - 1, l.y - 10, 2, 12);
        ctx.restore();
      }

      // Sci-Fi Hover Paddle
      const py = paddle.y + Math.sin(paddle.recoil * Math.PI) * 4.5;
      ctx.save();
      const uGlow = ctx.createRadialGradient(paddle.x, py + 10, 4, paddle.x, py + 10, paddle.w * 0.65);
      uGlow.addColorStop(
        0,
        paddle.catchTimer > 0
          ? 'rgba(236, 72, 153, 0.58)'
          : paddle.fireTimer > 0
            ? 'rgba(249, 115, 22, 0.58)'
            : 'rgba(56, 189, 248, 0.52)'
      );
      uGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = uGlow;
      ctx.beginPath();
      ctx.ellipse(paddle.x, py + 10, paddle.w * 0.65, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      if (paddle.laserTimer > 0) {
        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = '#FEF9C3';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(paddle.x - paddle.w / 2 + 6, py - paddle.h / 2 - 8, 8, 10, 3);
        ctx.roundRect(paddle.x + paddle.w / 2 - 14, py - paddle.h / 2 - 8, 8, 10, 3);
        ctx.fill();
        ctx.stroke();
      }

      const pGrad = ctx.createLinearGradient(paddle.x - paddle.w / 2, py, paddle.x + paddle.w / 2, py);
      pGrad.addColorStop(0, '#38BDF8');
      pGrad.addColorStop(0.5, paddle.fireTimer > 0 ? '#FB923C' : paddle.catchTimer > 0 ? '#EC4899' : '#818CF8');
      pGrad.addColorStop(1, '#EC4899');
      ctx.fillStyle = pGrad;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(paddle.x - paddle.w / 2, py - paddle.h / 2, paddle.w, paddle.h, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.roundRect(paddle.x - paddle.w / 2 + 8, py - paddle.h / 2 + 2.5, paddle.w - 16, 4, 2);
      ctx.fill();
      ctx.restore();

      // Comet Balls + Aiming Guide
      for (const ball of balls) {
        const fire = paddle.fireTimer > 0 || combo >= 10;
        if (ball.stuckToPaddle) {
          const hitPos = Math.max(-0.85, Math.min(0.85, ball.stuckOffset / (paddle.w / 2)));
          const ang = -Math.PI / 2 + hitPos * 0.85;
          ctx.save();
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
          ctx.setLineDash([5, 5]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(ball.x, ball.y - 8);
          ctx.lineTo(ball.x + Math.cos(ang) * 84, ball.y + Math.sin(ang) * 84);
          ctx.stroke();
          ctx.restore();
        }
        ball.trail.forEach((tr, idx) => {
          const t = (idx + 1) / ball.trail.length;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = t * 0.55;
          ctx.fillStyle = fire ? '#FB923C' : '#38BDF8';
          ctx.beginPath();
          ctx.arc(tr.x, tr.y, ball.r * t * 0.95, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
        ctx.save();
        const bGrad = ctx.createRadialGradient(ball.x - 2.5, ball.y - 2.5, 1, ball.x, ball.y, ball.r);
        bGrad.addColorStop(0, '#FFFFFF');
        bGrad.addColorStop(0.55, fire ? '#FEF08A' : '#BAE6FD');
        bGrad.addColorStop(1, fire ? '#EA580C' : '#0284C7');
        ctx.fillStyle = bGrad;
        ctx.shadowColor = fire ? '#F97316' : '#38BDF8';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      juice.renderWorld(ctx);
      juice.renderScreenFlash(ctx, W, H);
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', alignItems: 'center', width: '100%' }}>
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.4rem',
          padding: '0.52rem 0.8rem',
          borderRadius: '16px',
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(49, 16, 82, 0.9))',
          border: '1.5px solid rgba(236, 72, 153, 0.5)',
          color: '#FFFFFF',
          fontSize: '12.5px',
          fontWeight: 900,
        }}
      >
        <span style={{ color: '#FEF08A', fontVariantNumeric: 'tabular-nums' }}>
          💎 {hud.score.toLocaleString('de-DE')}
          {hud.combo >= 4 && <span style={{ marginLeft: 5, color: '#38BDF8' }}>🔥×{Math.min(4, 1 + Math.floor(hud.combo / 4))}</span>}
        </span>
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

      {(hud.fireSec > 0 || hud.laserSec > 0 || hud.wideSec > 0 || hud.netSec > 0 || hud.catchSec > 0) && (
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          {hud.fireSec > 0 && <span style={{ padding: '2px 9px', borderRadius: 99, background: 'rgba(249,115,22,0.26)', border: '1px solid rgba(249,115,22,0.5)', color: '#FED7AA', fontSize: '11px', fontWeight: 900 }}>🔥 Feuerball {hud.fireSec}s</span>}
          {hud.laserSec > 0 && <span style={{ padding: '2px 9px', borderRadius: 99, background: 'rgba(250,204,21,0.26)', border: '1px solid rgba(250,204,21,0.5)', color: '#FEF08A', fontSize: '11px', fontWeight: 900 }}>⚡ Laser {hud.laserSec}s</span>}
          {hud.wideSec > 0 && <span style={{ padding: '2px 9px', borderRadius: 99, background: 'rgba(56,189,248,0.26)', border: '1px solid rgba(56,189,248,0.5)', color: '#BAE6FD', fontSize: '11px', fontWeight: 900 }}>↔️ Riesen-Paddle {hud.wideSec}s</span>}
          {hud.netSec > 0 && <span style={{ padding: '2px 9px', borderRadius: 99, background: 'rgba(56,189,248,0.26)', border: '1px solid rgba(56,189,248,0.5)', color: '#7DD3FC', fontSize: '11px', fontWeight: 900 }}>🛡️ Netz {hud.netSec}s</span>}
          {hud.catchSec > 0 && <span style={{ padding: '2px 9px', borderRadius: 99, background: 'rgba(236,72,153,0.26)', border: '1px solid rgba(236,72,153,0.5)', color: '#F9A8D4', fontSize: '11px', fontWeight: 900 }}>🧲 Magnet {hud.catchSec}s</span>}
        </div>
      )}

      <div style={{ position: 'relative', width: '100%', maxWidth: '420px' }}>
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            aspectRatio: `${W} / ${H}`,
            borderRadius: '22px',
            border: '2px solid rgba(236, 72, 153, 0.55)',
            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.55)',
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
    </div>
  );
};
