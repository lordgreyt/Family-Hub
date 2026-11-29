import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import {
  sfxCoin,
  sfxExplosion,
  sfxGameOver,
  sfxHit,
  sfxLaser,
  sfxPowerup,
  sfxStart,
} from '../arcadeSounds';

interface AstroBlasterGameProps {
  onFinish: (score: number, stats: string) => void;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fromEnemy?: boolean;
  color: string;
  r: number;
}

interface Enemy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  kind: 'meteor' | 'scout' | 'shooter' | 'boss';
  age: number;
  shootTimer: number;
  rot: number;
  rotSpeed: number;
  verts?: number[];
}

interface PowerUp {
  x: number;
  y: number;
  vy: number;
  kind: 'triple' | 'shield' | 'magnet' | 'slow' | 'gem';
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

const W = 400;
const H = 620;

export const AstroBlasterGame: React.FC<AstroBlasterGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [hud, setHud] = useState({
    score: 0,
    wave: 1,
    lives: 3,
    shield: false,
    tripleSec: 0,
    magnetSec: 0,
    slowSec: 0,
    bossHpPct: 0,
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

    // Starfield (3 Parallax layers)
    const stars = Array.from({ length: 75 }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      speed: 24 + (i % 3) * 38,
      size: 1 + (i % 3) * 0.8,
      alpha: 0.35 + (i % 3) * 0.25,
    }));

    const player = {
      x: W / 2,
      y: H - 78,
      targetX: W / 2,
      targetY: H - 78,
      r: 19,
      lives: 3,
      invuln: 0,
      shield: false,
      tripleTimer: 0,
      magnetTimer: 0,
      slowTimer: 0,
      fireCd: 0,
    };

    const bullets: Bullet[] = [];
    const enemies: Enemy[] = [];
    const powerUps: PowerUp[] = [];
    const particles: Particle[] = [];
    const texts: FloatingText[] = [];

    let score = 0;
    let wave = 1;
    let waveKills = 0;
    let killsNeeded = 10;
    let totalKills = 0;
    let spawnTimer = 0.6;
    let shake = 0;
    let bossActive = false;
    let gameOver = false;
    let hudTimer = 0;

    const keys = { left: false, right: false, up: false, down: false };
    let pointerActive = false;

    const spawnParticles = (x: number, y: number, color: string, count = 12, speed = 150) => {
      for (let i = 0; i < count; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = speed * (0.3 + Math.random() * 0.85);
        particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
          color,
          size: 2 + Math.random() * 3.5,
        });
      }
    };

    const addText = (x: number, y: number, text: string, color = '#FEF08A') => {
      texts.push({ x, y, text, color, life: 0.9 });
    };

    const spawnBoss = (waveNum: number) => {
      bossActive = true;
      const hp = 26 + waveNum * 10;
      enemies.push({
        x: W / 2,
        y: -70,
        vx: 75 + waveNum * 4,
        vy: 55,
        r: 44,
        hp,
        maxHp: hp,
        kind: 'boss',
        age: 0,
        shootTimer: 1.4,
        rot: 0,
        rotSpeed: 0,
      });
      addText(W / 2, 130, `⚠️ ALIEN-BOSS WELLE ${waveNum}!`, '#FB7185');
    };

    const spawnEnemy = () => {
      if (bossActive) return;
      const roll = Math.random();
      const speedScale = 1 + (wave - 1) * 0.08;
      if (roll < 0.45) {
        const r = 16 + Math.random() * 11;
        const verts = Array.from({ length: 8 }, () => 0.75 + Math.random() * 0.45);
        enemies.push({
          x: 28 + Math.random() * (W - 56),
          y: -30,
          vx: (Math.random() - 0.5) * 45,
          vy: (78 + Math.random() * 55) * speedScale,
          r,
          hp: r > 22 ? 3 : 2,
          maxHp: r > 22 ? 3 : 2,
          kind: 'meteor',
          age: 0,
          shootTimer: 99,
          rot: Math.random() * 6,
          rotSpeed: (Math.random() - 0.5) * 3.4,
          verts,
        });
      } else if (roll < 0.78) {
        enemies.push({
          x: 40 + Math.random() * (W - 80),
          y: -25,
          vx: (Math.random() < 0.5 ? -1 : 1) * (85 + Math.random() * 40),
          vy: (95 + Math.random() * 35) * speedScale,
          r: 17,
          hp: 2 + Math.floor(wave / 4),
          maxHp: 2 + Math.floor(wave / 4),
          kind: 'scout',
          age: Math.random() * 6,
          shootTimer: 99,
          rot: 0,
          rotSpeed: 0,
        });
      } else {
        enemies.push({
          x: 45 + Math.random() * (W - 90),
          y: -28,
          vx: (Math.random() - 0.5) * 35,
          vy: (65 + Math.random() * 25) * speedScale,
          r: 19,
          hp: 3 + Math.floor(wave / 3),
          maxHp: 3 + Math.floor(wave / 3),
          kind: 'shooter',
          age: 0,
          shootTimer: 1.1 + Math.random() * 0.8,
          rot: 0,
          rotSpeed: 0,
        });
      }
    };

    const maybeDropLoot = (x: number, y: number, guaranteedPower = false) => {
      const r = Math.random();
      if (guaranteedPower || r < 0.16) {
        const types: Array<PowerUp['kind']> = ['triple', 'shield', 'magnet', 'slow'];
        powerUps.push({ x, y, vy: 88, kind: types[Math.floor(Math.random() * types.length)] });
      } else if (r < 0.58) {
        powerUps.push({ x, y, vy: 95, kind: 'gem' });
      }
    };

    const damagePlayer = () => {
      if (player.invuln > 0 || gameOver) return;
      if (player.shield) {
        player.shield = false;
        player.invuln = 1.1;
        shake = 8;
        sfxBounce(0.7);
        spawnParticles(player.x, player.y, '#38BDF8', 18, 200);
        addText(player.x, player.y - 24, 'SCHILD ABGEWEHRT!', '#38BDF8');
        return;
      }
      player.lives -= 1;
      player.invuln = 1.6;
      shake = 12;
      sfxHit();
      spawnParticles(player.x, player.y, '#FB7185', 22, 220);
      if (player.lives <= 0) {
        gameOver = true;
        sfxExplosion(true);
        sfxGameOver();
        finishRef.current(score, `Welle ${wave} · ${totalKills} Gegner besiegt`);
      }
    };

    const setPointerPos = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((clientX - rect.left) / rect.width) * W;
      const ny = ((clientY - rect.top) / rect.height) * H - 36; // slight finger offset so thumb doesn't cover ship
      player.targetX = Math.max(24, Math.min(W - 24, nx));
      player.targetY = Math.max(90, Math.min(H - 36, ny));
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerActive = true;
      canvas.setPointerCapture(e.pointerId);
      setPointerPos(e.clientX, e.clientY);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!pointerActive) return;
      setPointerPos(e.clientX, e.clientY);
    };
    const onPointerUp = () => {
      pointerActive = false;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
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
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (pausedRef.current || gameOver) return;

      const worldTime = player.slowTimer > 0 ? 0.52 : 1;
      const dt = rawDt;
      const eDt = rawDt * worldTime;

      // Update timers
      if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
      if (player.tripleTimer > 0) player.tripleTimer = Math.max(0, player.tripleTimer - dt);
      if (player.magnetTimer > 0) player.magnetTimer = Math.max(0, player.magnetTimer - dt);
      if (player.slowTimer > 0) player.slowTimer = Math.max(0, player.slowTimer - dt);
      if (shake > 0) shake = Math.max(0, shake - dt * 28);

      // Keyboard steering
      const kSpeed = 330;
      if (keys.left) player.targetX = Math.max(24, player.targetX - kSpeed * dt);
      if (keys.right) player.targetX = Math.min(W - 24, player.targetX + kSpeed * dt);
      if (keys.up) player.targetY = Math.max(90, player.targetY - kSpeed * dt);
      if (keys.down) player.targetY = Math.min(H - 36, player.targetY + kSpeed * dt);

      player.x += (player.targetX - player.x) * Math.min(1, dt * 18);
      player.y += (player.targetY - player.y) * Math.min(1, dt * 18);

      // Auto-fire lasers
      player.fireCd -= dt;
      if (player.fireCd <= 0) {
        player.fireCd = player.tripleTimer > 0 ? 0.16 : 0.19;
        sfxLaser();
        if (player.tripleTimer > 0) {
          bullets.push({ x: player.x, y: player.y - 22, vx: 0, vy: -560, color: '#FACC15', r: 4.5 });
          bullets.push({ x: player.x - 12, y: player.y - 16, vx: -95, vy: -540, color: '#38BDF8', r: 4 });
          bullets.push({ x: player.x + 12, y: player.y - 16, vx: 95, vy: -540, color: '#38BDF8', r: 4 });
        } else {
          bullets.push({ x: player.x - 9, y: player.y - 18, vx: 0, vy: -550, color: '#38BDF8', r: 3.8 });
          bullets.push({ x: player.x + 9, y: player.y - 18, vx: 0, vy: -550, color: '#38BDF8', r: 3.8 });
        }
      }

      // Stars
      for (const s of stars) {
        s.y += s.speed * eDt;
        if (s.y > H) {
          s.y = -2;
          s.x = Math.random() * W;
        }
      }

      // Spawning
      spawnTimer -= eDt;
      if (spawnTimer <= 0 && !bossActive) {
        spawnEnemy();
        spawnTimer = Math.max(0.32, 0.95 - wave * 0.055);
      }

      // Bullets
      for (let i = bullets.length - 1; i >= 0; i -= 1) {
        const b = bullets[i];
        const mult = b.fromEnemy ? eDt : dt;
        b.x += b.vx * mult;
        b.y += b.vy * mult;
        if (b.y < -30 || b.y > H + 30 || b.x < -30 || b.x > W + 30) {
          bullets.splice(i, 1);
          continue;
        }
        if (b.fromEnemy) {
          const dx = b.x - player.x;
          const dy = b.y - player.y;
          if (dx * dx + dy * dy < (b.r + player.r - 4) ** 2) {
            bullets.splice(i, 1);
            damagePlayer();
          }
        }
      }

      // Enemies
      let bossHpPct = 0;
      for (let i = enemies.length - 1; i >= 0; i -= 1) {
        const e = enemies[i];
        e.age += eDt;
        e.rot += e.rotSpeed * eDt;

        if (e.kind === 'boss') {
          if (e.y < 105) e.y += e.vy * eDt;
          else {
            e.x += e.vx * eDt;
            if (e.x < 62 || e.x > W - 62) e.vx *= -1;
          }
          e.shootTimer -= eDt;
          if (e.shootTimer <= 0) {
            e.shootTimer = Math.max(0.7, 1.35 - wave * 0.04);
            for (const angle of [-0.4, -0.18, 0, 0.18, 0.4]) {
              bullets.push({
                x: e.x,
                y: e.y + 34,
                vx: Math.sin(angle) * 210,
                vy: Math.cos(angle) * 210,
                fromEnemy: true,
                color: '#FB7185',
                r: 5.5,
              });
            }
          }
          bossHpPct = Math.max(0, Math.round((e.hp / e.maxHp) * 100));
        } else if (e.kind === 'scout') {
          e.x += Math.sin(e.age * 3.8) * 125 * eDt;
          e.x = Math.max(20, Math.min(W - 20, e.x));
          e.y += e.vy * eDt;
        } else if (e.kind === 'shooter') {
          e.x += e.vx * eDt;
          if (e.x < 24 || e.x > W - 24) e.vx *= -1;
          e.y += e.vy * eDt;
          e.shootTimer -= eDt;
          if (e.shootTimer <= 0 && e.y > 20 && e.y < H - 150) {
            e.shootTimer = 1.6;
            const dx = player.x - e.x;
            const dy = player.y - e.y;
            const len = Math.hypot(dx, dy) || 1;
            bullets.push({
              x: e.x,
              y: e.y + 14,
              vx: (dx / len) * 215,
              vy: (dy / len) * 215,
              fromEnemy: true,
              color: '#F472B6',
              r: 4.5,
            });
          }
        } else {
          e.x += e.vx * eDt;
          e.y += e.vy * eDt;
        }

        if (e.y > H + 50) {
          enemies.splice(i, 1);
          continue;
        }

        // Player collision
        const pdx = e.x - player.x;
        const pdy = e.y - player.y;
        if (pdx * pdx + pdy * pdy < (e.r + player.r - 5) ** 2) {
          if (e.kind !== 'boss') {
            enemies.splice(i, 1);
            spawnParticles(e.x, e.y, '#FB923C', 14, 180);
          }
          damagePlayer();
          continue;
        }

        // Player bullet collisions
        let destroyed = false;
        for (let j = bullets.length - 1; j >= 0; j -= 1) {
          const b = bullets[j];
          if (b.fromEnemy) continue;
          const dx = b.x - e.x;
          const dy = b.y - e.y;
          if (dx * dx + dy * dy < (b.r + e.r) ** 2) {
            bullets.splice(j, 1);
            e.hp -= 1;
            spawnParticles(b.x, b.y, '#7DD3FC', 4, 90);
            if (e.hp <= 0) {
              destroyed = true;
              break;
            }
          }
        }

        if (destroyed) {
          enemies.splice(i, 1);
          totalKills += 1;
          if (e.kind === 'boss') {
            bossActive = false;
            shake = 16;
            sfxExplosion(true);
            spawnParticles(e.x, e.y, '#FACC15', 38, 280);
            spawnParticles(e.x, e.y, '#EC4899', 26, 220);
            const pts = 500 + wave * 120;
            score += pts;
            addText(e.x, e.y, `BOSS BESIEGT! +${pts}`, '#FDE047');
            maybeDropLoot(e.x - 16, e.y, true);
            maybeDropLoot(e.x + 16, e.y, true);
            wave += 1;
            waveKills = 0;
            killsNeeded = 10 + wave * 2;
          } else {
            sfxExplosion(false);
            const pts = e.kind === 'shooter' ? 60 : e.kind === 'scout' ? 40 : 25;
            score += pts;
            waveKills += 1;
            spawnParticles(e.x, e.y, e.kind === 'meteor' ? '#F97316' : '#A855F7', 12, 160);
            addText(e.x, e.y, `+${pts}`, '#BAE6FD');
            maybeDropLoot(e.x, e.y, false);
            if (waveKills >= killsNeeded) {
              if (wave % 3 === 0) {
                spawnBoss(wave);
              } else {
                wave += 1;
                waveKills = 0;
                killsNeeded = 10 + wave * 2;
                addText(W / 2, 140, `⚡ WELLE ${wave}!`, '#FEF08A');
              }
            }
          }
        }
      }

      // Power-ups & Gems
      for (let i = powerUps.length - 1; i >= 0; i -= 1) {
        const p = powerUps[i];
        if (player.magnetTimer > 0 && p.kind === 'gem') {
          const dx = player.x - p.x;
          const dy = player.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          p.x += (dx / d) * 320 * dt;
          p.y += (dy / d) * 320 * dt;
        } else {
          p.y += p.vy * dt;
        }
        if (p.y > H + 30) {
          powerUps.splice(i, 1);
          continue;
        }
        if (Math.hypot(p.x - player.x, p.y - player.y) < player.r + 16) {
          powerUps.splice(i, 1);
          if (p.kind === 'gem') {
            score += 35;
            sfxCoin(2);
            addText(p.x, p.y, '+35', '#7DD3FC');
          } else {
            sfxPowerup();
            if (p.kind === 'triple') {
              player.tripleTimer = 10;
              addText(p.x, p.y, '⚡ DREIFACH-LASER!', '#FACC15');
            } else if (p.kind === 'shield') {
              player.shield = true;
              addText(p.x, p.y, '🛡️ ENERGIESCHILD!', '#38BDF8');
            } else if (p.kind === 'magnet') {
              player.magnetTimer = 10;
              addText(p.x, p.y, '🧲 MAGNET!', '#EC4899');
            } else if (p.kind === 'slow') {
              player.slowTimer = 6;
              addText(p.x, p.y, '❄️ ZEITLUPE!', '#A5F3FC');
            }
          }
        }
      }

      // Particles & Floating texts
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      for (let i = texts.length - 1; i >= 0; i -= 1) {
        const t = texts[i];
        t.y -= 42 * dt;
        t.life -= dt;
        if (t.life <= 0) texts.splice(i, 1);
      }

      // Throttle React HUD updates
      hudTimer += dt;
      if (hudTimer >= 0.1) {
        hudTimer = 0;
        setHud({
          score,
          wave,
          lives: player.lives,
          shield: player.shield,
          tripleSec: Math.ceil(player.tripleTimer),
          magnetSec: Math.ceil(player.magnetTimer),
          slowSec: Math.ceil(player.slowTimer),
          bossHpPct,
        });
      }

      // ==================== RENDER ====================
      ctx.save();
      ctx.scale(dpr, dpr);
      if (shake > 0) {
        ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      }

      // Nebula Sky Gradient
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#090B24');
      bg.addColorStop(0.55, '#17153B');
      bg.addColorStop(1, '#2B1B54');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Slow-mo blue frost tint
      if (player.slowTimer > 0) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
        ctx.fillRect(0, 0, W, H);
      }

      // Stars
      for (const s of stars) {
        ctx.fillStyle = `rgba(255,255,255,${s.alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // PowerUps
      for (const p of powerUps) {
        ctx.save();
        ctx.translate(p.x, p.y);
        if (p.kind === 'gem') {
          ctx.fillStyle = '#38BDF8';
          ctx.shadowColor = '#38BDF8';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.lineTo(8, 0);
          ctx.lineTo(0, 10);
          ctx.lineTo(-8, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          const color =
            p.kind === 'triple' ? '#FACC15' : p.kind === 'shield' ? '#38BDF8' : p.kind === 'magnet' ? '#EC4899' : '#67E8F9';
          const icon = p.kind === 'triple' ? '⚡' : p.kind === 'shield' ? '🛡' : p.kind === 'magnet' ? '🧲' : '❄';
          ctx.fillStyle = `${color}33`;
          ctx.strokeStyle = color;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.font = '15px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(icon, 0, 1);
        }
        ctx.restore();
      }

      // Bullets
      for (const b of bullets) {
        ctx.save();
        ctx.fillStyle = b.color;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        if (b.fromEnemy) {
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        } else {
          ctx.roundRect(b.x - 2.5, b.y - 10, 5, 16, 3);
        }
        ctx.fill();
        ctx.restore();
      }

      // Enemies
      for (const e of enemies) {
        ctx.save();
        ctx.translate(e.x, e.y);
        if (e.kind === 'meteor' && e.verts) {
          ctx.rotate(e.rot);
          ctx.fillStyle = '#78350F';
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          e.verts.forEach((v, idx) => {
            const ang = (idx / e.verts!.length) * Math.PI * 2;
            const px = Math.cos(ang) * e.r * v;
            const py = Math.sin(ang) * e.r * v;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (e.kind === 'scout') {
          ctx.fillStyle = '#A855F7';
          ctx.strokeStyle = '#E9D5FF';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, e.r);
          ctx.lineTo(-e.r, -e.r * 0.7);
          ctx.lineTo(0, -e.r * 0.25);
          ctx.lineTo(e.r, -e.r * 0.7);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (e.kind === 'shooter') {
          ctx.fillStyle = '#E11D48';
          ctx.strokeStyle = '#FDA4AF';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 0.85, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(-6, -2, 3.5, 0, Math.PI * 2);
          ctx.arc(6, -2, 3.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (e.kind === 'boss') {
          // Alien Mothership Boss
          const grad = ctx.createRadialGradient(0, -8, 6, 0, 0, e.r);
          grad.addColorStop(0, '#F472B6');
          grad.addColorStop(0.55, '#9D174D');
          grad.addColorStop(1, '#3B0764');
          ctx.fillStyle = grad;
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, e.r);
          ctx.lineTo(-e.r * 1.15, 0);
          ctx.lineTo(-e.r * 0.7, -e.r * 0.85);
          ctx.lineTo(e.r * 0.7, -e.r * 0.85);
          ctx.lineTo(e.r * 1.15, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Glowing Boss Core
          ctx.fillStyle = '#38BDF8';
          ctx.shadowColor = '#38BDF8';
          ctx.shadowBlur = 14;
          ctx.beginPath();
          ctx.arc(0, 4, 13, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Player Starfighter
      if (player.invuln <= 0 || Math.floor(player.invuln * 16) % 2 === 0) {
        ctx.save();
        ctx.translate(player.x, player.y);

        // Twin thruster flame
        const flameH = 12 + Math.random() * 10;
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(-9, 14);
        ctx.lineTo(-4, 14 + flameH);
        ctx.lineTo(-1, 14);
        ctx.moveTo(1, 14);
        ctx.lineTo(4, 14 + flameH);
        ctx.lineTo(9, 14);
        ctx.fill();

        // Ship Hull
        const hull = ctx.createLinearGradient(0, -24, 0, 18);
        hull.addColorStop(0, '#60A5FA');
        hull.addColorStop(0.6, '#4F46E5');
        hull.addColorStop(1, '#312E81');
        ctx.fillStyle = hull;
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -24);
        ctx.lineTo(18, 12);
        ctx.lineTo(7, 16);
        ctx.lineTo(0, 10);
        ctx.lineTo(-7, 16);
        ctx.lineTo(-18, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cockpit
        ctx.fillStyle = '#BAE6FD';
        ctx.beginPath();
        ctx.ellipse(0, -4, 4.5, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Active Energy Shield Ring
        if (player.shield) {
          ctx.strokeStyle = '#38BDF8';
          ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 29, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Particles
      for (const pt of particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating Texts
      ctx.font = '900 13px Figtree, sans-serif';
      ctx.textAlign = 'center';
      for (const t of texts) {
        ctx.globalAlpha = Math.min(1, t.life * 1.4);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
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
      {/* Live HUD Bar */}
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
          border: '1.5px solid rgba(167, 139, 250, 0.35)',
          color: '#FFFFFF',
          fontSize: '12.5px',
          fontWeight: 900,
        }}
      >
        <span style={{ color: '#FEF08A', fontVariantNumeric: 'tabular-nums' }}>⭐ {hud.score}</span>
        <span style={{ color: '#BAE6FD' }}>Welle {hud.wave}</span>
        <span>{'❤️'.repeat(Math.max(0, hud.lives))}{hud.shield ? ' 🛡️' : ''}</span>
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

      {/* Boss HP or Active Power-Ups Bar */}
      {(hud.bossHpPct > 0 || hud.tripleSec > 0 || hud.magnetSec > 0 || hud.slowSec > 0) && (
        <div style={{ width: '100%', maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          {hud.bossHpPct > 0 && (
            <div style={{ padding: '0.35rem 0.65rem', borderRadius: '12px', background: 'rgba(190, 24, 93, 0.35)', border: '1px solid #FB7185' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', fontWeight: 900, color: '#FECDD3', marginBottom: '3px' }}>
                <span>👾 ALIEN-BOSS</span>
                <span>{hud.bossHpPct}%</span>
              </div>
              <div style={{ height: '7px', borderRadius: '999px', background: 'rgba(0,0,0,0.4)', overflow: 'hidden' }}>
                <div style={{ width: `${hud.bossHpPct}%`, height: '100%', background: 'linear-gradient(90deg, #FB7185, #FACC15)' }} />
              </div>
            </div>
          )}
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            {hud.tripleSec > 0 && <span style={{ padding: '2px 8px', borderRadius: 99, background: 'rgba(250,204,21,0.22)', color: '#FEF08A', fontSize: '11px', fontWeight: 900 }}>⚡ Dreifach {hud.tripleSec}s</span>}
            {hud.magnetSec > 0 && <span style={{ padding: '2px 8px', borderRadius: 99, background: 'rgba(236,72,153,0.22)', color: '#F9A8D4', fontSize: '11px', fontWeight: 900 }}>🧲 Magnet {hud.magnetSec}s</span>}
            {hud.slowSec > 0 && <span style={{ padding: '2px 8px', borderRadius: 99, background: 'rgba(56,189,248,0.22)', color: '#BAE6FD', fontSize: '11px', fontWeight: 900 }}>❄️ Zeitlupe {hud.slowSec}s</span>}
          </div>
        </div>
      )}

      {/* Touch Canvas */}
      <div style={{ position: 'relative', width: '100%', maxWidth: '420px' }}>
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            aspectRatio: `${W} / ${H}`,
            borderRadius: '22px',
            border: '2px solid rgba(56, 189, 248, 0.45)',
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
