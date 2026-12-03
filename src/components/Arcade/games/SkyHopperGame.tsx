import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Sparkles } from 'lucide-react';
import {
  sfxCoin,
  sfxExplosion,
  sfxFever,
  sfxGameOver,
  sfxJump,
  sfxLevelUp,
  sfxPowerup,
  sfxShieldBreak,
  sfxStarShot,
  sfxStart,
} from '../arcadeSounds';
import {
  JuiceSystem,
  drawGlossyStar,
  drawPowerOrb,
  getArcadeSprite,
  isSpriteReady,
  lerpHexColor,
  preloadArcadeSprites,
} from '../arcadeGfx';

interface SkyHopperGameProps {
  onFinish: (score: number, stats: string) => void;
}

interface Platform {
  x: number;
  y: number;
  w: number;
  kind: 'normal' | 'moving' | 'fragile' | 'trampoline' | 'ice';
  vx: number;
  broken: boolean;
  bounceAnim: number;
  springStretch: number;
  hasSpring: boolean;
  hasJetpack: boolean;
  hasMagnet: boolean;
  hasStar: boolean;
  hasDiamond: boolean;
  hasShield: boolean;
}

interface CloudMonster {
  x: number;
  y: number;
  vx: number;
  r: number;
  alive: boolean;
  electric: boolean;
  phase: number;
}

interface StarShot {
  x: number;
  y: number;
  vy: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

const W = 400;
const H = 620;
const GRAVITY = 1250;
const JUMP_VY = -622;

const SPRITE_PATHS = [
  '/vocab-game/hero-owl.png',
  '/vocab-game/sprite-cloud-monster.png',
  '/vocab-game/diamond.png',
  '/vocab-game/flame.png',
  '/vocab-game/arcade-hopper.png',
];

const SKY_BIOMES = [
  { alt: 0, top: '#0284C7', mid: '#38BDF8', bot: '#BAE6FD' },
  { alt: 1200, top: '#312E81', mid: '#9D174D', bot: '#FB923C' },
  { alt: 2800, top: '#0F172A', mid: '#1E1B4B', bot: '#0F766E' },
  { alt: 4800, top: '#050819', mid: '#17153B', bot: '#3B0764' },
  { alt: 7200, top: '#020410', mid: '#12082E', bot: '#4C1D95' },
];

function sampleSky(maxHeight: number) {
  for (let i = 0; i < SKY_BIOMES.length - 1; i += 1) {
    const a = SKY_BIOMES[i];
    const b = SKY_BIOMES[i + 1];
    if (maxHeight <= b.alt) {
      const t = Math.max(0, Math.min(1, (maxHeight - a.alt) / (b.alt - a.alt)));
      return {
        top: lerpHexColor(a.top, b.top, t),
        mid: lerpHexColor(a.mid, b.mid, t),
        bot: lerpHexColor(a.bot, b.bot, t),
        starAlpha: Math.max(0, Math.min(1, (maxHeight - 900) / 2200)),
        auroraAlpha:
          maxHeight > 1800 && maxHeight < 5600
            ? Math.sin(((maxHeight - 1800) / 3800) * Math.PI)
            : 0,
      };
    }
  }
  const last = SKY_BIOMES[SKY_BIOMES.length - 1];
  return { top: last.top, mid: last.mid, bot: last.bot, starAlpha: 1, auroraAlpha: 0.25 };
}

export const SkyHopperGame: React.FC<SkyHopperGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const shootRef = useRef<(() => void) | null>(null);
  const flapRef = useRef<(() => void) | null>(null);

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [hud, setHud] = useState({
    score: 0,
    heightM: 0,
    stars: 0,
    combo: 1,
    jetpackSec: 0,
    magnetSec: 0,
    feverSec: 0,
    flapCdSec: 0,
    shield: false,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    preloadArcadeSprites(SPRITE_PATHS);
    const owlImg = getArcadeSprite('/vocab-game/hero-owl.png');
    const monsterImg = getArcadeSprite('/vocab-game/sprite-cloud-monster.png');
    const diamondImg = getArcadeSprite('/vocab-game/diamond.png');
    const flameImg = getArcadeSprite('/vocab-game/flame.png');
    const jetpackImg = getArcadeSprite('/vocab-game/arcade-hopper.png');

    sfxStart();
    const juice = new JuiceSystem();

    const player = {
      x: W / 2,
      y: H - 120,
      vx: 0,
      vy: JUMP_VY,
      r: 22,
      squash: 1,
      jetpack: 0,
      magnet: 0,
      fever: 0,
      flapCd: 0,
      shield: false,
      invuln: 0,
      facing: 1,
      shootCd: 0,
      trail: [] as Array<{ x: number; y: number }>,
    };

    const platforms: Platform[] = [];
    const monsters: CloudMonster[] = [];
    const shots: StarShot[] = [];
    const shootingStars: ShootingStar[] = [];

    platforms.push({
      x: W / 2 - 58,
      y: H - 56,
      w: 116,
      kind: 'normal',
      vx: 0,
      broken: false,
      bounceAnim: 0,
      springStretch: 0,
      hasSpring: false,
      hasJetpack: false,
      hasMagnet: false,
      hasStar: false,
      hasDiamond: false,
      hasShield: false,
    });

    let highestY = H - 56;
    let cameraY = 0;
    let maxHeight = 0;
    let bonusScore = 0;
    let starsCollected = 0;
    let starFeverCount = 0;
    let airCombo = 1;
    let airComboTimer = 0;
    let monstersDefeated = 0;
    let nextMilestone = 100;
    let shootingStarCd = 2.5;
    let gameOver = false;
    let hudTimer = 0;

    const bumpCombo = () => {
      airCombo = airComboTimer > 0 ? Math.min(5, airCombo + 1) : 1;
      airComboTimer = 3.5;
      return airCombo;
    };

    const bgClouds = Array.from({ length: 12 }, (_, i) => ({
      x: Math.random() * W,
      y: i * 95 + Math.random() * 40,
      scale: 0.6 + Math.random() * 0.85,
      speed: 8 + Math.random() * 14,
    }));
    const bgStars = Array.from({ length: 85 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 0.9 + Math.random() * 1.9,
      phase: Math.random() * Math.PI * 2,
    }));

    const fireStarShot = () => {
      if (gameOver || pausedRef.current || player.shootCd > 0) return;
      player.shootCd = 0.28;
      sfxStarShot();
      shots.push({ x: player.x, y: player.y - 24, vy: -820 });
      juice.burst(player.x, player.y - 24, '#FEF08A', { count: 6, speed: 90, size: 2.4, shape: 'star' });
    };
    shootRef.current = fireStarShot;

    const triggerAirFlap = () => {
      if (gameOver || pausedRef.current || player.flapCd > 0 || player.jetpack > 0) return;
      player.flapCd = 9;
      player.vy = JUMP_VY * 1.15;
      player.squash = 1.42;
      sfxJump(true);
      juice.addWave(player.x, player.y + 12, 68, '#FEF08A', 0.36, 4);
      juice.burst(player.x, player.y + 14, '#FEF08A', { count: 16, speed: 155, shape: 'star', secondaryColor: '#38BDF8' });
      juice.addPopup(player.x, player.y - 24, '🪶 FLÜGEL-STOSS!', '#FEF08A', 13.5, 0.85);
    };
    flapRef.current = triggerAirFlap;

    const spawnRow = (y: number) => {
      const difficulty = Math.min(1, maxHeight / 6800);
      const pw = Math.max(60, 86 - difficulty * 20);
      const x = 16 + Math.random() * (W - pw - 32);
      const roll = Math.random();
      const kind: Platform['kind'] =
        roll < 0.08
          ? 'trampoline'
          : maxHeight > 900 && roll < 0.16
            ? 'ice'
            : roll < 0.26 + difficulty * 0.2
              ? 'moving'
              : roll < 0.36 + difficulty * 0.16
                ? 'fragile'
                : 'normal';

      const hasJetpack = kind === 'normal' && maxHeight > 280 && Math.random() < 0.055;
      const hasMagnet = !hasJetpack && kind === 'normal' && maxHeight > 220 && Math.random() < 0.055;
      const hasShield = !hasJetpack && !hasMagnet && kind === 'normal' && !player.shield && maxHeight > 450 && Math.random() < 0.045;
      const hasSpring = !hasJetpack && !hasMagnet && !hasShield && kind !== 'fragile' && kind !== 'trampoline' && Math.random() < 0.14;
      const hasDiamond = !hasJetpack && !hasMagnet && !hasShield && Math.random() < 0.095;
      const hasStar = !hasJetpack && !hasMagnet && !hasShield && !hasDiamond && (player.fever > 0 ? Math.random() < 0.72 : Math.random() < 0.34);

      platforms.push({
        x,
        y,
        w: pw,
        kind,
        vx: kind === 'moving' ? (Math.random() < 0.5 ? -1 : 1) * (58 + difficulty * 65) : 0,
        broken: false,
        bounceAnim: 0,
        springStretch: 0,
        hasSpring,
        hasJetpack,
        hasMagnet,
        hasStar,
        hasDiamond,
        hasShield,
      });

      if (maxHeight > 420 && Math.random() < 0.095 + difficulty * 0.08) {
        const electric = maxHeight > 2100 && Math.random() < 0.38;
        monsters.push({
          x: 42 + Math.random() * (W - 84),
          y: y - 46,
          vx: (Math.random() < 0.5 ? -1 : 1) * (electric ? 78 + difficulty * 50 : 46 + difficulty * 42),
          r: electric ? 24 : 22,
          alive: true,
          electric,
          phase: Math.random() * Math.PI * 2,
        });
      }
    };

    while (highestY > -240) {
      highestY -= 58 + Math.random() * 22;
      spawnRow(highestY);
    }

    const keys = { left: false, right: false };
    let dragTargetX: number | null = null;

    const updatePointer = (clientX: number) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      dragTargetX = ((clientX - rect.left) / rect.width) * W;
    };

    const onPointerDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      const rect = canvas.getBoundingClientRect();
      if (rect.height && (e.clientY - rect.top) / rect.height < 0.36) {
        fireStarShot();
      }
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
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        fireStarShot();
      }
      if (e.key === 'Shift' || e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        triggerAirFlap();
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
      const rawDt = Math.min(0.045, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (pausedRef.current || gameOver) return;

      const frozen = juice.consumeHitStop(rawDt);
      const dt = frozen ? 0 : rawDt;

      if (!frozen) {
        if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
        if (player.shootCd > 0) player.shootCd = Math.max(0, player.shootCd - dt);
        if (player.flapCd > 0) player.flapCd = Math.max(0, player.flapCd - dt);
        if (player.magnet > 0) player.magnet = Math.max(0, player.magnet - dt);
        if (player.fever > 0) player.fever = Math.max(0, player.fever - dt);
        if (airComboTimer > 0) {
          airComboTimer -= dt;
          if (airComboTimer <= 0) airCombo = 1;
        }

        if (dragTargetX !== null) {
          const diff = dragTargetX - player.x;
          player.vx = Math.max(-465, Math.min(465, diff * 11.5));
        } else {
          const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
          if (dir !== 0) {
            player.vx += dir * 1700 * dt;
            player.vx = Math.max(-355, Math.min(355, player.vx));
          } else {
            player.vx *= Math.pow(0.004, dt);
          }
        }
        if (Math.abs(player.vx) > 20) player.facing = player.vx > 0 ? 1 : -1;

        player.x += player.vx * dt;
        if (player.x < -20) player.x = W + 20;
        if (player.x > W + 20) player.x = -20;

        const prevBottom = player.y + player.r;
        if (player.jetpack > 0) {
          player.jetpack = Math.max(0, player.jetpack - dt);
          player.vy = -890;
          for (let k = 0; k < 2; k += 1) {
            juice.emitOne({
              x: player.x + (Math.random() - 0.5) * 16,
              y: player.y + 24,
              vx: (Math.random() - 0.5) * 45,
              vy: 190 + Math.random() * 120,
              life: 0.34,
              color: Math.random() < 0.5 ? '#FACC15' : '#FB923C',
              size: 4 + Math.random() * 3.5,
              shape: Math.random() < 0.35 ? 'star' : 'dot',
            });
          }
        } else {
          player.vy += GRAVITY * dt;
        }
        player.y += player.vy * dt;
        player.squash += (1 - player.squash) * Math.min(1, dt * 11);

        if (player.fever > 0 && Math.random() < 0.55) {
          juice.emitOne({
            x: player.x + (Math.random() - 0.5) * 20,
            y: player.y + 12,
            vx: (Math.random() - 0.5) * 35,
            vy: 60,
            life: 0.35,
            color: '#FDE047',
            size: 3.4,
            shape: 'star',
          });
        }

        player.trail.push({ x: player.x, y: player.y });
        if (player.trail.length > 10) player.trail.shift();

        const targetCam = player.y - H * 0.42;
        if (targetCam < cameraY) {
          cameraY = targetCam;
          maxHeight = Math.max(maxHeight, Math.round(-cameraY));
        }

        // Shooting Stars in high sky
        if (maxHeight > 1400) {
          shootingStarCd -= dt;
          if (shootingStarCd <= 0) {
            shootingStarCd = 2.4 + Math.random() * 3.2;
            shootingStars.push({
              x: Math.random() * W,
              y: Math.random() * (H * 0.45),
              vx: 260 + Math.random() * 120,
              vy: 140 + Math.random() * 80,
              life: 0.65,
            });
          }
        }
        for (let i = shootingStars.length - 1; i >= 0; i -= 1) {
          const st = shootingStars[i];
          st.x += st.vx * dt;
          st.y += st.vy * dt;
          st.life -= dt;
          if (st.life <= 0) shootingStars.splice(i, 1);
        }

        // Height milestones
        const currentM = Math.round(maxHeight / 15);
        if (currentM >= nextMilestone) {
          const label =
            nextMilestone === 100
              ? '🌅 100 m · ABENDROT!'
              : nextMilestone === 200
                ? '✨ 200 m · POLARLICHT!'
                : nextMilestone === 350
                  ? '🌙 350 m · STRATOSPHÄRE!'
                  : nextMilestone === 500
                    ? '🪐 500 m · KOSMOS!'
                    : `🏆 ${nextMilestone} m REKORDHÖHE!`;
          bonusScore += 120;
          sfxLevelUp();
          juice.addPopup(W / 2, cameraY + 130, label, '#FEF08A', 17, 1.4);
          juice.addWave(player.x, player.y, 95, '#FACC15', 0.5, 4);
          nextMilestone = nextMilestone < 200 ? 200 : nextMilestone < 350 ? 350 : nextMilestone < 500 ? 500 : nextMilestone + 250;
        }

        while (highestY > cameraY - 240) {
          const gap = Math.min(90, 56 + (maxHeight / 8500) * 30) + Math.random() * 19;
          highestY -= gap;
          spawnRow(highestY);
        }

        for (const c of bgClouds) {
          c.x += c.speed * dt;
          if (c.x > W + 70) c.x = -70;
        }

        // Star Shots vs Monsters
        for (let i = shots.length - 1; i >= 0; i -= 1) {
          const sh = shots[i];
          sh.y += sh.vy * dt;
          if (sh.y < cameraY - 50) {
            shots.splice(i, 1);
            continue;
          }
          for (const m of monsters) {
            if (!m.alive) continue;
            const my = m.y + Math.sin(m.phase) * 5;
            if (Math.hypot(sh.x - m.x, sh.y - my) < m.r + 12) {
              m.alive = false;
              shots.splice(i, 1);
              monstersDefeated += 1;
              const cMult = bumpCombo();
              const basePts = m.electric ? 340 : 180;
              const pts = Math.round(basePts * (player.fever > 0 ? 2 : 1) * (1 + (cMult - 1) * 0.2));
              bonusScore += pts;
              sfxExplosion(false);
              juice.addHitStop(0.04);
              juice.addShake(7);
              juice.addWave(m.x, my, 76, m.electric ? '#38BDF8' : '#FACC15', 0.38, 4);
              juice.burst(m.x, my, m.electric ? '#38BDF8' : '#FACC15', { count: 22, speed: 210, shape: 'star', secondaryColor: '#C084FC' });
              juice.addPopup(m.x, my - 16, cMult > 1 ? `⭐ TREFFER ×${cMult}! +${pts}` : `⭐ TREFFER! +${pts}`, '#FEF08A', 15);
              break;
            }
          }
        }

        // Platforms & Collectibles
        for (let i = platforms.length - 1; i >= 0; i -= 1) {
          const p = platforms[i];
          if (p.bounceAnim > 0) p.bounceAnim = Math.max(0, p.bounceAnim - dt * 5);
          if (p.springStretch > 0) p.springStretch = Math.max(0, p.springStretch - dt * 4);
          if (p.kind === 'moving') {
            p.x += p.vx * dt;
            if (p.x < 10 || p.x + p.w > W - 10) p.vx *= -1;
          }
          if (p.y > cameraY + H + 90) {
            platforms.splice(i, 1);
            continue;
          }

          const cx = p.x + p.w / 2;
          const mult = player.fever > 0 ? 2 : 1;
          const pickupRange = player.magnet > 0 ? 185 : player.r + 17;

          if (p.hasStar && Math.hypot(player.x - cx, player.y - (p.y - 26)) < pickupRange) {
            p.hasStar = false;
            starsCollected += 1;
            starFeverCount += 1;
            const cMult = bumpCombo();
            const pts = Math.round(65 * mult * (1 + (cMult - 1) * 0.18));
            bonusScore += pts;
            sfxCoin(Math.min(4, starFeverCount));
            juice.burst(cx, p.y - 26, '#FDE047', { count: 12, speed: 130, shape: 'star' });
            juice.addPopup(cx, p.y - 34, cMult > 1 ? `+${pts} ⭐ ×${cMult}` : `+${pts} ⭐`, '#FEF08A', 13);
            if (starFeverCount >= 6 && player.fever <= 0) {
              starFeverCount = 0;
              player.fever = 6;
              sfxFever();
              juice.addFlash('#FACC15', 0.25);
              juice.addWave(player.x, player.y, 110, '#FACC15', 0.5, 5);
              juice.addPopup(W / 2, cameraY + 180, '🔥 STERNEN-FIEBER! 2× PUNKTE!', '#FEF08A', 16, 1.3);
            }
          }

          if (p.hasDiamond && Math.hypot(player.x - cx, player.y - (p.y - 28)) < Math.max(pickupRange, player.r + 18)) {
            p.hasDiamond = false;
            starsCollected += 2;
            const cMult = bumpCombo();
            const pts = Math.round(160 * mult * (1 + (cMult - 1) * 0.2));
            bonusScore += pts;
            sfxPowerup();
            juice.addWave(cx, p.y - 28, 56, '#38BDF8', 0.35, 3);
            juice.burst(cx, p.y - 28, '#38BDF8', { count: 16, speed: 165, shape: 'shard', secondaryColor: '#BAE6FD' });
            juice.addPopup(cx, p.y - 36, cMult > 1 ? `+${pts} 💎 ×${cMult}` : `+${pts} 💎`, '#7DD3FC', 15);
          }

          if (p.hasMagnet && Math.hypot(player.x - cx, player.y - (p.y - 22)) < player.r + 19) {
            p.hasMagnet = false;
            player.magnet = 8.5;
            bonusScore += 90;
            sfxPowerup();
            juice.addWave(player.x, player.y, 70, '#EC4899', 0.4, 3);
            juice.addPopup(cx, p.y - 30, '🧲 STERNEN-MAGNET!', '#F9A8D4', 14);
          }

          if (p.hasShield && Math.hypot(player.x - cx, player.y - (p.y - 22)) < player.r + 18) {
            p.hasShield = false;
            player.shield = true;
            bonusScore += 80;
            sfxPowerup();
            juice.addWave(player.x, player.y, 60, '#38BDF8', 0.4, 3);
            juice.addPopup(cx, p.y - 30, '🛡️ SCHUTZ-BLASE!', '#7DD3FC', 14);
          }

          if (p.hasJetpack && Math.hypot(player.x - cx, player.y - (p.y - 22)) < player.r + 22) {
            p.hasJetpack = false;
            player.jetpack = 2.7;
            bonusScore += 150;
            sfxPowerup();
            juice.addHitStop(0.04);
            juice.addShake(7);
            juice.addWave(cx, p.y - 20, 82, '#FB923C', 0.45, 4);
            juice.burst(cx, p.y - 20, '#FB923C', { count: 22, speed: 195, shape: 'star', secondaryColor: '#FACC15' });
            juice.addPopup(cx, p.y - 30, '🚀 TURBO-JETPACK!', '#FEF08A', 16);
          }

          // Landing
          if (!p.broken && player.vy > 0) {
            const newBottom = player.y + player.r;
            if (
              prevBottom <= p.y + 12 &&
              newBottom >= p.y &&
              player.x + 15 >= p.x &&
              player.x - 15 <= p.x + p.w
            ) {
              p.bounceAnim = 1;
              if (p.kind === 'fragile') {
                p.broken = true;
                juice.burst(cx, p.y + 6, '#F59E0B', { count: 14, speed: 130, shape: 'shard', gravity: 440, glow: false });
                player.vy = JUMP_VY * 0.96;
                player.squash = 1.28;
                sfxJump(false);
              } else if (p.kind === 'ice') {
                player.vy = JUMP_VY * 1.2;
                player.squash = 1.32;
                bonusScore += 25;
                sfxJump(true);
                juice.burst(player.x, p.y + 2, '#E0F2FE', { count: 12, speed: 110, shape: 'shard' });
              } else if (p.kind === 'trampoline') {
                player.vy = JUMP_VY * 1.9;
                player.squash = 1.5;
                const cMult = bumpCombo();
                bonusScore += 75 * cMult;
                sfxJump(true);
                juice.addShake(5);
                juice.addWave(cx, p.y, 75, '#C084FC', 0.4, 4);
                juice.burst(cx, p.y, '#C084FC', { count: 18, speed: 180, shape: 'star', secondaryColor: '#FACC15' });
                juice.addPopup(cx, p.y - 22, `⚡ MEGA-TRAMPOLIN! +${75 * cMult}`, '#E9D5FF', 14);
              } else if (p.hasSpring) {
                p.springStretch = 1;
                player.vy = JUMP_VY * 1.72;
                player.squash = 1.46;
                const cMult = bumpCombo();
                bonusScore += 50 * cMult;
                sfxJump(true);
                juice.addWave(cx, p.y, 58, '#FACC15', 0.35, 3);
                juice.burst(cx, p.y, '#FACC15', { count: 16, speed: 165, shape: 'star' });
                juice.addPopup(cx, p.y - 20, `SUPER-SPRUNG! +${50 * cMult}`, '#FEF08A', 13);
              } else {
                player.vy = JUMP_VY;
                player.squash = 1.25;
                sfxJump(false);
                juice.burst(player.x, p.y + 2, p.kind === 'moving' ? '#7DD3FC' : '#A7F3D0', {
                  count: 6,
                  speed: 75,
                  size: 2.6,
                  life: 0.28,
                });
              }
            }
          }
        }

        // Storm Cloud Monsters
        for (let i = monsters.length - 1; i >= 0; i -= 1) {
          const m = monsters[i];
          if (!m.alive || m.y > cameraY + H + 90) {
            monsters.splice(i, 1);
            continue;
          }
          m.phase += dt * 4;
          m.x += m.vx * dt;
          if (m.x < 28 || m.x > W - 28) m.vx *= -1;
          const my = m.y + Math.sin(m.phase) * 5;

          const dist = Math.hypot(player.x - m.x, player.y - my);
          if (dist < player.r + m.r - 4) {
            if (player.jetpack > 0 || (player.vy > 0 && player.y < my + 4)) {
              m.alive = false;
              monstersDefeated += 1;
              const cMult = bumpCombo();
              const basePts = m.electric ? 340 : 200;
              const pts = Math.round(basePts * (player.fever > 0 ? 2 : 1) * (1 + (cMult - 1) * 0.2));
              bonusScore += pts;
              if (player.jetpack <= 0) player.vy = JUMP_VY * 1.38;
              player.squash = 1.36;
              sfxExplosion(false);
              juice.addHitStop(0.045);
              juice.addShake(8);
              juice.addWave(m.x, my, 78, m.electric ? '#38BDF8' : '#C084FC', 0.4, 4);
              juice.burst(m.x, my, m.electric ? '#38BDF8' : '#C084FC', { count: 24, speed: 210, shape: 'star', secondaryColor: '#FACC15' });
              juice.addPopup(m.x, my - 18, cMult > 1 ? `⚡ STOMP ×${cMult}! +${pts}` : `⚡ STOMP! +${pts}`, '#FDE047', 15);
            } else if (player.shield && player.invuln <= 0) {
              player.shield = false;
              player.invuln = 1.25;
              m.alive = false;
              player.vy = JUMP_VY * 1.15;
              sfxShieldBreak();
              juice.addShake(8);
              juice.addWave(player.x, player.y, 70, '#38BDF8', 0.4, 4);
              juice.addPopup(player.x, player.y - 26, 'BLASE GERETTET!', '#7DD3FC', 14);
            } else if (player.invuln <= 0) {
              gameOver = true;
              sfxGameOver();
              const total = Math.round(maxHeight / 4) + bonusScore;
              finishRef.current(total, `${currentM} m Höhe · ${starsCollected} ⭐ · ${monstersDefeated} Monster`);
              return;
            }
          }
        }

        if (player.y - cameraY > H + 60) {
          gameOver = true;
          sfxGameOver();
          const total = Math.round(maxHeight / 4) + bonusScore;
          finishRef.current(total, `${currentM} m Höhe · ${starsCollected} ⭐ · ${monstersDefeated} Monster`);
          return;
        }

        juice.update(dt);

        const totalScore = Math.round(maxHeight / 4) + bonusScore;
        hudTimer += dt;
        if (hudTimer >= 0.09) {
          hudTimer = 0;
          setHud({
            score: totalScore,
            heightM: currentM,
            stars: starsCollected,
            combo: airCombo,
            jetpackSec: Math.ceil(player.jetpack),
            magnetSec: Math.ceil(player.magnet),
            feverSec: Math.ceil(player.fever),
            flapCdSec: Math.ceil(player.flapCd),
            shield: player.shield,
          });
        }
      }

      // ==================== RENDER ====================
      ctx.save();
      ctx.scale(dpr, dpr);
      if (juice.shake > 0) {
        ctx.translate((Math.random() - 0.5) * juice.shake, (Math.random() - 0.5) * juice.shake);
      }

      const skyInfo = sampleSky(maxHeight);
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, skyInfo.top);
      skyGrad.addColorStop(0.55, skyInfo.mid);
      skyGrad.addColorStop(1, skyInfo.bot);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Stars + Shooting Stars
      if (skyInfo.starAlpha > 0.02) {
        for (const s of bgStars) {
          const sy = (((s.y - cameraY * 0.18) % H) + H) % H;
          const tw = 0.5 + 0.5 * Math.sin(ts / 350 + s.phase);
          ctx.fillStyle = `rgba(255,255,255,${skyInfo.starAlpha * 0.85 * tw})`;
          ctx.beginPath();
          ctx.arc(s.x, sy, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (const st of shootingStars) {
        ctx.save();
        ctx.strokeStyle = `rgba(254, 240, 138, ${Math.min(1, st.life * 2)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x - st.vx * 0.12, st.y - st.vy * 0.12);
        ctx.stroke();
        ctx.restore();
      }

      // Ringed Planet in Deep Space (> 320 m)
      if (maxHeight > 4200) {
        const pAlpha = Math.min(0.65, (maxHeight - 4200) / 1800);
        ctx.save();
        ctx.globalAlpha = pAlpha;
        ctx.translate(310, 145);
        const pg = ctx.createRadialGradient(-8, -8, 4, 0, 0, 32);
        pg.addColorStop(0, '#FDE68A');
        pg.addColorStop(0.6, '#EC4899');
        pg.addColorStop(1, '#3B0764');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, 0, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.rotate(-0.3);
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.7)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(0, 0, 56, 13, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Waving Aurora Curtains
      if (skyInfo.auroraAlpha > 0.05) {
        ctx.save();
        ctx.globalAlpha = skyInfo.auroraAlpha * 0.36;
        ctx.globalCompositeOperation = 'lighter';
        for (let band = 0; band < 2; band += 1) {
          const baseY = 120 + band * 110;
          const grad = ctx.createLinearGradient(0, baseY - 60, 0, baseY + 90);
          grad.addColorStop(0, 'rgba(52, 211, 153, 0)');
          grad.addColorStop(0.5, band === 0 ? '#34D399' : '#A855F7');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, baseY + 80);
          for (let x = 0; x <= W; x += 25) {
            const waveY = baseY + Math.sin(x * 0.018 + ts / 900 + band * 2) * 28;
            ctx.lineTo(x, waveY);
          }
          ctx.lineTo(W, baseY + 80);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Fluffy Parallax Clouds
      const cloudAlpha = Math.max(0, 1 - maxHeight / 3600);
      if (cloudAlpha > 0.04) {
        ctx.save();
        ctx.globalAlpha = cloudAlpha * 0.34;
        ctx.fillStyle = '#FFFFFF';
        for (const c of bgClouds) {
          const cy = (((c.y - cameraY * 0.25) % (H + 140)) + (H + 140)) % (H + 140) - 70;
          ctx.save();
          ctx.translate(c.x, cy);
          ctx.scale(c.scale, c.scale);
          ctx.beginPath();
          ctx.arc(-22, 4, 18, 0, Math.PI * 2);
          ctx.arc(0, -6, 24, 0, Math.PI * 2);
          ctx.arc(24, 4, 17, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      if (cameraY > -260) {
        ctx.save();
        ctx.translate(0, -cameraY * 0.55);
        ctx.fillStyle = 'rgba(15, 118, 110, 0.38)';
        ctx.beginPath();
        ctx.moveTo(0, H);
        ctx.lineTo(75, H - 125);
        ctx.lineTo(165, H - 55);
        ctx.lineTo(270, H - 150);
        ctx.lineTo(360, H - 70);
        ctx.lineTo(W, H - 105);
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Golden Fever Vignette
      if (player.fever > 0) {
        const fv = ctx.createRadialGradient(W / 2, H / 2, W * 0.28, W / 2, H / 2, H * 0.7);
        fv.addColorStop(0, 'rgba(250, 204, 21, 0)');
        fv.addColorStop(1, 'rgba(250, 204, 21, 0.24)');
        ctx.fillStyle = fv;
        ctx.fillRect(0, 0, W, H);
      }

      // ==================== WORLD LAYER ====================
      ctx.save();
      ctx.translate(0, -cameraY);

      for (const p of platforms) {
        if (p.broken) continue;
        const py = p.y + Math.sin(p.bounceAnim * Math.PI) * 5;
        ctx.save();

        ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
        ctx.beginPath();
        ctx.roundRect(p.x + 2, py + 6, p.w, 15, 8);
        ctx.fill();

        const pGrad = ctx.createLinearGradient(p.x, py, p.x, py + 16);
        if (p.kind === 'trampoline') {
          pGrad.addColorStop(0, '#F0ABFC');
          pGrad.addColorStop(0.5, '#A855F7');
          pGrad.addColorStop(1, '#581C87');
        } else if (p.kind === 'ice') {
          pGrad.addColorStop(0, '#E0F2FE');
          pGrad.addColorStop(0.5, '#38BDF8');
          pGrad.addColorStop(1, '#0284C7');
        } else if (p.kind === 'moving') {
          pGrad.addColorStop(0, '#7DD3FC');
          pGrad.addColorStop(0.5, '#0EA5E9');
          pGrad.addColorStop(1, '#1D4ED8');
        } else if (p.kind === 'fragile') {
          pGrad.addColorStop(0, '#FDE68A');
          pGrad.addColorStop(0.45, '#D97706');
          pGrad.addColorStop(1, '#78350F');
        } else {
          pGrad.addColorStop(0, '#86EFAC');
          pGrad.addColorStop(0.45, '#10B981');
          pGrad.addColorStop(1, '#065F46');
        }
        ctx.fillStyle = pGrad;
        ctx.strokeStyle = p.kind === 'trampoline' ? '#FEF08A' : p.kind === 'ice' ? '#E0F2FE' : 'rgba(255,255,255,0.62)';
        ctx.lineWidth = p.kind === 'trampoline' ? 2.2 : 1.6;
        ctx.beginPath();
        ctx.roundRect(p.x, py, p.w, 16, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.36)';
        ctx.beginPath();
        ctx.roundRect(p.x + 5, py + 2.5, p.w - 10, 4.5, 3);
        ctx.fill();

        if (p.kind === 'trampoline') {
          // Glowing bounce chevrons
          ctx.fillStyle = '#FEF08A';
          ctx.font = '900 10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('▲ ▲', p.x + p.w / 2, py + 12);
        }

        if (p.kind === 'moving') {
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.arc(p.x + 12, py + 17, 3.5, 0, Math.PI * 2);
          ctx.arc(p.x + p.w - 12, py + 17, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }

        if (p.kind === 'fragile') {
          ctx.strokeStyle = '#451A03';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(p.x + p.w * 0.34, py + 1);
          ctx.lineTo(p.x + p.w * 0.46, py + 9);
          ctx.lineTo(p.x + p.w * 0.58, py + 15);
          ctx.stroke();
        }

        const cx = p.x + p.w / 2;

        if (p.hasSpring) {
          const sh = 10 + p.springStretch * 12;
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(cx - 8, py);
          ctx.lineTo(cx + 8, py - sh * 0.35);
          ctx.lineTo(cx - 8, py - sh * 0.7);
          ctx.lineTo(cx + 8, py - sh);
          ctx.stroke();
          ctx.fillStyle = '#F59E0B';
          ctx.strokeStyle = '#FEF9C3';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(cx - 13, py - sh - 6, 26, 7, 3.5);
          ctx.fill();
          ctx.stroke();
        }

        if (p.hasStar) {
          const bob = Math.sin(ts / 220 + p.x) * 4;
          ctx.save();
          ctx.translate(cx, py - 26 + bob);
          ctx.rotate(Math.sin(ts / 400 + p.y) * 0.22);
          ctx.shadowColor = '#FACC15';
          ctx.shadowBlur = 10;
          drawGlossyStar(ctx, 11);
          ctx.restore();
        }

        if (p.hasDiamond) {
          const bob = Math.sin(ts / 190 + p.x) * 5;
          ctx.save();
          ctx.translate(cx, py - 28 + bob);
          const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
          aura.addColorStop(0, 'rgba(56, 189, 248, 0.65)');
          aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(0, 0, 18, 0, Math.PI * 2);
          ctx.fill();
          if (isSpriteReady(diamondImg)) ctx.drawImage(diamondImg, -14, -14, 28, 28);
          ctx.restore();
        }

        if (p.hasMagnet) {
          drawPowerOrb(ctx, cx, py - 22, 13, '#EC4899', '🧲', ts);
        }

        if (p.hasShield) {
          drawPowerOrb(ctx, cx, py - 22, 13, '#38BDF8', '🛡️', ts);
        }

        if (p.hasJetpack) {
          const bob = Math.sin(ts / 170 + p.x) * 4;
          ctx.save();
          ctx.translate(cx, py - 24 + bob);
          const ja = ctx.createRadialGradient(0, 0, 4, 0, 0, 22);
          ja.addColorStop(0, 'rgba(251, 146, 60, 0.72)');
          ja.addColorStop(1, 'rgba(251, 146, 60, 0)');
          ctx.fillStyle = ja;
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.fill();
          if (isSpriteReady(jetpackImg)) ctx.drawImage(jetpackImg, -19, -19, 38, 38);
          else drawPowerOrb(ctx, 0, 0, 15, '#F97316', '🚀', ts);
          ctx.restore();
        }
        ctx.restore();
      }

      // Star Shots
      for (const sh of shots) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(sh.x, sh.y);
        ctx.rotate(ts / 80);
        ctx.shadowColor = '#FACC15';
        ctx.shadowBlur = 12;
        drawGlossyStar(ctx, 9, '#FEF08A', '#FFFFFF');
        ctx.restore();
      }

      // Storm-Cloud Monsters (with Electric Storm Elite aura!)
      for (const m of monsters) {
        if (!m.alive) continue;
        const my = m.y + Math.sin(m.phase) * 5;
        ctx.save();
        ctx.translate(m.x, my);
        const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, m.r * 1.75);
        aura.addColorStop(0, m.electric ? 'rgba(56, 189, 248, 0.62)' : 'rgba(168, 85, 247, 0.45)');
        aura.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, m.r * 1.75, 0, Math.PI * 2);
        ctx.fill();
        if (m.electric) {
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, m.r * 1.12 + Math.sin(ts / 60) * 3, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (isSpriteReady(monsterImg)) {
          const sz = m.r * 2.55;
          ctx.drawImage(monsterImg, -sz / 2, -sz / 2, sz, sz);
        }
        ctx.restore();
      }

      // Motion Trail behind Owl
      if (player.vy < -280 || player.jetpack > 0 || player.fever > 0) {
        for (let i = 0; i < player.trail.length - 1; i += 1) {
          const t = (i + 1) / player.trail.length;
          ctx.fillStyle =
            player.fever > 0
              ? `rgba(250, 204, 21, ${t * 0.44})`
              : player.jetpack > 0
                ? `rgba(251, 146, 60, ${t * 0.4})`
                : `rgba(186, 230, 253, ${t * 0.25})`;
          ctx.beginPath();
          ctx.arc(player.trail[i].x, player.trail[i].y + 6, 14 * t, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3D Owl Hero
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(Math.max(-0.22, Math.min(0.22, player.vx * 0.0005)));

      if (player.jetpack > 0 && isSpriteReady(flameImg)) {
        const fs = 26 + Math.sin(ts / 40) * 5;
        ctx.save();
        ctx.scale(1, -1);
        ctx.drawImage(flameImg, -fs / 2, -46, fs, fs + 12);
        ctx.restore();
      }

      ctx.scale(player.facing * (2 - player.squash), player.squash);
      if (isSpriteReady(owlImg)) ctx.drawImage(owlImg, -30, -30, 60, 60);
      ctx.restore();

      if (player.magnet > 0) {
        ctx.save();
        ctx.strokeStyle = `rgba(236, 72, 153, ${0.42 + 0.25 * Math.sin(ts / 110)})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(player.x, player.y, 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (player.shield) {
        ctx.save();
        ctx.translate(player.x, player.y);
        const sg = ctx.createRadialGradient(-8, -8, 4, 0, 0, 34);
        sg.addColorStop(0, 'rgba(255,255,255,0.28)');
        sg.addColorStop(0.7, 'rgba(56,189,248,0.12)');
        sg.addColorStop(1, 'rgba(125,211,252,0.75)');
        ctx.fillStyle = sg;
        ctx.strokeStyle = '#BAE6FD';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      juice.renderWorld(ctx);
      ctx.restore();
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
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(30, 27, 75, 0.9))',
          border: '1.5px solid rgba(250, 204, 21, 0.48)',
          color: '#FFFFFF',
          fontSize: '12.5px',
          fontWeight: 900,
        }}
      >
        <span style={{ color: '#FEF08A', fontVariantNumeric: 'tabular-nums' }}>
          🏆 {hud.score.toLocaleString('de-DE')}
          {hud.combo > 1 && <span style={{ marginLeft: 5, color: '#38BDF8' }}>×{hud.combo}</span>}
        </span>
        <span style={{ color: '#BAE6FD' }}>{hud.heightM} m</span>
        <span>
          ⭐ {hud.stars}
          {hud.shield ? ' 🛡️' : ''}
          {hud.magnetSec > 0 ? ` 🧲${hud.magnetSec}s` : ''}
          {hud.feverSec > 0 ? ` 🔥2×` : ''}
          {hud.jetpackSec > 0 ? ` 🚀${hud.jetpackSec}s` : ''}
        </span>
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

      <div style={{ position: 'relative', width: '100%', maxWidth: '420px' }}>
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            aspectRatio: `${W} / ${H}`,
            borderRadius: '22px',
            border: '2px solid rgba(250, 204, 21, 0.5)',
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

      {/* Dual Action Bar: Star-Shot Blaster + Clutch Emergency Air-Flap */}
      <div style={{ width: '100%', maxWidth: '420px', display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: '0.45rem' }}>
        <button
          type="button"
          onPointerDown={() => shootRef.current?.()}
          style={{
            height: '44px',
            borderRadius: '15px',
            border: '1.5px solid rgba(250, 204, 21, 0.6)',
            background: 'linear-gradient(180deg, rgba(250, 204, 21, 0.25), rgba(168, 85, 247, 0.35))',
            color: '#FEF08A',
            fontSize: '12.5px',
            fontWeight: 900,
            fontFamily: 'inherit',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.35rem',
            touchAction: 'none',
            boxShadow: '0 4px 0 rgba(49, 46, 129, 0.85)',
          }}
        >
          <Sparkles size={14} /> ⭐ STERN-SCHUSS
        </button>

        <button
          type="button"
          disabled={hud.flapCdSec > 0}
          onPointerDown={() => flapRef.current?.()}
          style={{
            height: '44px',
            borderRadius: '15px',
            border: hud.flapCdSec <= 0 ? '1.5px solid rgba(56, 189, 248, 0.72)' : '1px solid rgba(255,255,255,0.14)',
            background:
              hud.flapCdSec <= 0
                ? 'linear-gradient(180deg, rgba(14, 165, 233, 0.35), rgba(37, 99, 235, 0.45))'
                : 'rgba(15, 23, 42, 0.78)',
            color: hud.flapCdSec <= 0 ? '#E0F2FE' : '#94A3B8',
            fontSize: '12px',
            fontWeight: 900,
            fontFamily: 'inherit',
            cursor: hud.flapCdSec <= 0 ? 'pointer' : 'default',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.3rem',
            touchAction: 'none',
            boxShadow: hud.flapCdSec <= 0 ? '0 4px 0 rgba(30, 58, 138, 0.85)' : 'none',
          }}
        >
          {hud.flapCdSec <= 0 ? '🪶 FLÜGEL-STOSS!' : `🪶 ${hud.flapCdSec}s`}
        </button>
      </div>
    </div>
  );
};
