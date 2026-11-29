import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { sfxCoin, sfxExplosion, sfxGameOver, sfxJump, sfxPowerup, sfxStart } from '../arcadeSounds';

interface SkyHopperGameProps {
  onFinish: (score: number, stats: string) => void;
}

interface Platform {
  x: number;
  y: number;
  w: number;
  kind: 'normal' | 'moving' | 'fragile';
  vx: number;
  broken: boolean;
  hasSpring: boolean;
  hasJetpack: boolean;
  hasStar: boolean;
}

interface CloudMonster {
  x: number;
  y: number;
  vx: number;
  r: number;
  alive: boolean;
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
const H = 620;
const GRAVITY = 1280;
const JUMP_VY = -610;

export const SkyHopperGame: React.FC<SkyHopperGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [hud, setHud] = useState({ score: 0, heightM: 0, stars: 0, jetpackSec: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    sfxStart();

    // Load 3D Explorer Owl Sprite
    const owlImg = new Image();
    owlImg.src = '/vocab-game/hero-owl.png';

    const player = {
      x: W / 2,
      y: H - 120,
      vx: 0,
      vy: JUMP_VY,
      r: 22,
      squash: 1,
      jetpack: 0,
      facing: 1,
    };

    const platforms: Platform[] = [];
    const monsters: CloudMonster[] = [];
    const particles: Particle[] = [];

    // Guaranteed safe starter floor
    platforms.push({
      x: W / 2 - 48,
      y: H - 55,
      w: 96,
      kind: 'normal',
      vx: 0,
      broken: false,
      hasSpring: false,
      hasJetpack: false,
      hasStar: false,
    });

    let highestY = H - 55;
    let cameraY = 0;
    let maxHeight = 0;
    let bonusScore = 0;
    let starsCollected = 0;
    let monstersSquashed = 0;
    let gameOver = false;
    let hudTimer = 0;

    const spawnRow = (y: number) => {
      const difficulty = Math.min(1, maxHeight / 6500);
      const pw = Math.max(58, 82 - difficulty * 18);
      const x = 16 + Math.random() * (W - pw - 32);
      const roll = Math.random();
      const kind: Platform['kind'] =
        roll < 0.14 + difficulty * 0.22
          ? 'moving'
          : roll < 0.24 + difficulty * 0.18
            ? 'fragile'
            : 'normal';

      const hasJetpack = kind === 'normal' && maxHeight > 300 && Math.random() < 0.045;
      const hasSpring = !hasJetpack && kind !== 'fragile' && Math.random() < 0.14;
      const hasStar = !hasJetpack && Math.random() < 0.28;

      platforms.push({
        x,
        y,
        w: pw,
        kind,
        vx: kind === 'moving' ? (Math.random() < 0.5 ? -1 : 1) * (58 + difficulty * 65) : 0,
        broken: false,
        hasSpring,
        hasJetpack,
        hasStar,
      });

      // Occasional cloud monster above high platforms
      if (maxHeight > 500 && Math.random() < 0.08 + difficulty * 0.07) {
        monsters.push({
          x: 40 + Math.random() * (W - 80),
          y: y - 42,
          vx: (Math.random() < 0.5 ? -1 : 1) * (45 + difficulty * 40),
          r: 19,
          alive: true,
        });
      }
    };

    while (highestY > -200) {
      highestY -= 58 + Math.random() * 24;
      spawnRow(highestY);
    }

    const bgStars = Array.from({ length: 55 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1 + Math.random() * 1.8,
    }));

    const burst = (x: number, y: number, color: string, n = 10) => {
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = 60 + Math.random() * 140;
        particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.45, color, size: 2.5 + Math.random() * 3 });
      }
    };

    const keys = { left: false, right: false };
    let dragTargetX: number | null = null;

    const updatePointer = (clientX: number) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      dragTargetX = ((clientX - rect.left) / rect.width) * W;
    };

    const onPointerDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      updatePointer(e.clientX);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (dragTargetX === null) return;
      updatePointer(e.clientX);
    };
    const onPointerUp = () => {
      dragTargetX = null;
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
      const dt = Math.min(0.045, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (pausedRef.current || gameOver) return;

      // Horizontal control
      if (dragTargetX !== null) {
        const diff = dragTargetX - player.x;
        player.vx = Math.max(-440, Math.min(440, diff * 11));
      } else {
        const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        if (dir !== 0) {
          player.vx += dir * 1650 * dt;
          player.vx = Math.max(-340, Math.min(340, player.vx));
        } else {
          player.vx *= Math.pow(0.004, dt);
        }
      }
      if (Math.abs(player.vx) > 20) player.facing = player.vx > 0 ? 1 : -1;

      player.x += player.vx * dt;
      // Classic wrap-around edges
      if (player.x < -18) player.x = W + 18;
      if (player.x > W + 18) player.x = -18;

      // Vertical physics / Jetpack
      const prevBottom = player.y + player.r;
      if (player.jetpack > 0) {
        player.jetpack = Math.max(0, player.jetpack - dt);
        player.vy = -860;
        if (Math.random() < 0.7) {
          particles.push({
            x: player.x + (Math.random() - 0.5) * 14,
            y: player.y + 18,
            vx: (Math.random() - 0.5) * 40,
            vy: 160 + Math.random() * 90,
            life: 0.3,
            color: Math.random() < 0.5 ? '#FACC15' : '#FB923C',
            size: 4 + Math.random() * 3,
          });
        }
      } else {
        player.vy += GRAVITY * dt;
      }
      player.y += player.vy * dt;
      player.squash += (1 - player.squash) * Math.min(1, dt * 10);

      // Camera follows upward climb
      const targetCam = player.y - H * 0.42;
      if (targetCam < cameraY) {
        cameraY = targetCam;
        maxHeight = Math.max(maxHeight, Math.round(-cameraY));
      }

      // Generate new platforms ahead
      while (highestY > cameraY - 220) {
        const gap = Math.min(92, 56 + (maxHeight / 8500) * 32) + Math.random() * 20;
        highestY -= gap;
        spawnRow(highestY);
      }

      // Platform updates & landing
      for (let i = platforms.length - 1; i >= 0; i -= 1) {
        const p = platforms[i];
        if (p.kind === 'moving') {
          p.x += p.vx * dt;
          if (p.x < 10 || p.x + p.w > W - 10) p.vx *= -1;
        }
        if (p.y > cameraY + H + 90) {
          platforms.splice(i, 1);
          continue;
        }

        // Collect star
        if (p.hasStar) {
          const sx = p.x + p.w / 2;
          const sy = p.y - 24;
          if (Math.hypot(player.x - sx, player.y - sy) < player.r + 14) {
            p.hasStar = false;
            starsCollected += 1;
            bonusScore += 60;
            sfxCoin(2);
            burst(sx, sy, '#FDE047', 10);
          }
        }

        // Collect jetpack
        if (p.hasJetpack) {
          const jx = p.x + p.w / 2;
          const jy = p.y - 18;
          if (Math.hypot(player.x - jx, player.y - jy) < player.r + 18) {
            p.hasJetpack = false;
            player.jetpack = 2.4;
            bonusScore += 120;
            sfxPowerup();
            burst(jx, jy, '#FB923C', 16);
          }
        }

        // Landing check (only when falling)
        if (!p.broken && player.vy > 0) {
          const newBottom = player.y + player.r;
          if (
            prevBottom <= p.y + 10 &&
            newBottom >= p.y &&
            player.x + 14 >= p.x &&
            player.x - 14 <= p.x + p.w
          ) {
            if (p.kind === 'fragile') {
              p.broken = true;
              burst(p.x + p.w / 2, p.y, '#F59E0B', 12);
              player.vy = JUMP_VY * 0.94;
              player.squash = 1.25;
              sfxJump(false);
            } else if (p.hasSpring) {
              player.vy = JUMP_VY * 1.68;
              player.squash = 1.42;
              bonusScore += 40;
              sfxJump(true);
              burst(p.x + p.w / 2, p.y, '#FACC15', 14);
            } else {
              player.vy = JUMP_VY;
              player.squash = 1.24;
              sfxJump(false);
            }
          }
        }
      }

      // Cloud monsters
      for (let i = monsters.length - 1; i >= 0; i -= 1) {
        const m = monsters[i];
        if (!m.alive || m.y > cameraY + H + 80) {
          monsters.splice(i, 1);
          continue;
        }
        m.x += m.vx * dt;
        if (m.x < 24 || m.x > W - 24) m.vx *= -1;

        const dist = Math.hypot(player.x - m.x, player.y - m.y);
        if (dist < player.r + m.r - 3) {
          if (player.jetpack > 0 || (player.vy > 0 && player.y < m.y)) {
            // Squashed monster from above!
            m.alive = false;
            monstersSquashed += 1;
            bonusScore += 150;
            if (player.jetpack <= 0) player.vy = JUMP_VY * 1.25;
            sfxExplosion(false);
            burst(m.x, m.y, '#EC4899', 16);
          } else {
            // Hit from below -> fall
            gameOver = true;
            sfxGameOver();
            const total = Math.round(maxHeight / 4) + bonusScore;
            finishRef.current(total, `${Math.round(maxHeight / 15)} m Höhe · ${starsCollected} ⭐`);
            return;
          }
        }
      }

      // Fell below screen -> Game Over
      if (player.y - cameraY > H + 55) {
        gameOver = true;
        sfxGameOver();
        const total = Math.round(maxHeight / 4) + bonusScore;
        finishRef.current(
          total,
          `${Math.round(maxHeight / 15)} m Höhe · ${starsCollected} ⭐ · ${monstersSquashed} Monster`
        );
        return;
      }

      // Particles
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }

      const totalScore = Math.round(maxHeight / 4) + bonusScore;
      hudTimer += dt;
      if (hudTimer >= 0.1) {
        hudTimer = 0;
        setHud({
          score: totalScore,
          heightM: Math.round(maxHeight / 15),
          stars: starsCollected,
          jetpackSec: Math.ceil(player.jetpack),
        });
      }

      // ==================== RENDER ====================
      ctx.save();
      ctx.scale(dpr, dpr);

      // Sky evolves smoothly with altitude (Twilight -> Starry Night -> Aurora -> Deep Cosmos)
      const altT = Math.min(1, maxHeight / 4500);
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, altT < 0.5 ? '#1E1B4B' : '#09071A');
      sky.addColorStop(0.55, altT < 0.5 ? '#312E81' : '#1E1B4B');
      sky.addColorStop(1, altT < 0.5 ? '#0369A1' : '#4C1D95');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Parallax Stars
      for (const s of bgStars) {
        const sy = ((s.y - cameraY * 0.2) % H + H) % H;
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.arc(s.x, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(0, -cameraY);

      // Platforms
      for (const p of platforms) {
        if (p.broken) continue;
        const fill =
          p.kind === 'moving' ? '#38BDF8' : p.kind === 'fragile' ? '#F59E0B' : '#34D399';
        const rim =
          p.kind === 'moving' ? '#BAE6FD' : p.kind === 'fragile' ? '#FDE68A' : '#A7F3D0';
        ctx.fillStyle = fill;
        ctx.strokeStyle = rim;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, 14, 7);
        ctx.fill();
        ctx.stroke();

        // Cracks on fragile platform
        if (p.kind === 'fragile') {
          ctx.strokeStyle = '#78350F';
          ctx.beginPath();
          ctx.moveTo(p.x + p.w * 0.35, p.y);
          ctx.lineTo(p.x + p.w * 0.48, p.y + 8);
          ctx.lineTo(p.x + p.w * 0.62, p.y + 14);
          ctx.stroke();
        }

        // Golden Spring
        if (p.hasSpring) {
          ctx.fillStyle = '#FACC15';
          ctx.strokeStyle = '#FEF08A';
          ctx.beginPath();
          ctx.roundRect(p.x + p.w / 2 - 11, p.y - 9, 22, 9, 4);
          ctx.fill();
          ctx.stroke();
        }

        // Jetpack
        if (p.hasJetpack) {
          ctx.font = '22px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('🚀', p.x + p.w / 2, p.y - 6);
        }

        // Collectible Star
        if (p.hasStar) {
          ctx.font = '18px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⭐', p.x + p.w / 2, p.y - 16);
        }
      }

      // Cloud Monsters
      for (const m of monsters) {
        if (!m.alive) continue;
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.fillStyle = '#EC4899';
        ctx.strokeStyle = '#FBCFE8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, m.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(-6, -3, 4, 0, Math.PI * 2);
        ctx.arc(6, -3, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1E1B4B';
        ctx.beginPath();
        ctx.arc(-6, -3, 2, 0, Math.PI * 2);
        ctx.arc(6, -3, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Particles
      for (const pt of particles) {
        ctx.globalAlpha = Math.max(0, pt.life * 2);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Explorer Owl Hero!
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.scale(player.facing * (2 - player.squash), player.squash);
      if (owlImg.complete && owlImg.naturalWidth > 0) {
        ctx.drawImage(owlImg, -27, -27, 54, 54);
      } else {
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.restore();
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
          border: '1.5px solid rgba(250, 204, 21, 0.4)',
          color: '#FFFFFF',
          fontSize: '12.5px',
          fontWeight: 900,
        }}
      >
        <span style={{ color: '#FEF08A', fontVariantNumeric: 'tabular-nums' }}>🏆 {hud.score}</span>
        <span style={{ color: '#BAE6FD' }}>{hud.heightM} m</span>
        <span>⭐ {hud.stars}{hud.jetpackSec > 0 ? ` 🚀 ${hud.jetpackSec}s` : ''}</span>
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

      <div style={{ position: 'relative', width: '100%', maxWidth: '420px' }}>
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            aspectRatio: `${W} / ${H}`,
            borderRadius: '22px',
            border: '2px solid rgba(250, 204, 21, 0.45)',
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
