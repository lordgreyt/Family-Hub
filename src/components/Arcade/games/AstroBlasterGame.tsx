import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Sparkles } from 'lucide-react';
import {
  sfxBossWarn,
  sfxCoin,
  sfxExplosion,
  sfxGameOver,
  sfxHit,
  sfxLaser,
  sfxLevelUp,
  sfxNovaBlast,
  sfxPowerup,
  sfxShieldBreak,
  sfxStart,
} from '../arcadeSounds';
import {
  JuiceSystem,
  drawPowerOrb,
  getArcadeSprite,
  isSpriteReady,
  preloadArcadeSprites,
} from '../arcadeGfx';

interface AstroBlasterGameProps {
  onFinish: (score: number, stats: string) => void;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fromEnemy?: boolean;
  homing?: boolean;
  damage?: number;
  grazed?: boolean;
  color: string;
  coreColor: string;
  r: number;
  len?: number;
}

interface Enemy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  shieldHp?: number;
  squadId?: number;
  kind: 'meteor' | 'mini_meteor' | 'scout' | 'shooter' | 'interceptor' | 'boss';
  age: number;
  shootTimer: number;
  dashState?: 'approach' | 'lock' | 'dash';
  dashTimer?: number;
  beamState?: 'idle' | 'charge' | 'fire';
  beamTimer?: number;
  rot: number;
  rotSpeed: number;
  hitFlash: number;
  bossPhase2?: boolean;
}

interface PowerUp {
  x: number;
  y: number;
  vy: number;
  age: number;
  kind: 'triple' | 'shield' | 'magnet' | 'slow' | 'drone' | 'missile' | 'heal' | 'gem';
}

const W = 400;
const H = 620;

const SPRITE_PATHS = [
  '/vocab-game/sprite-ship.png',
  '/vocab-game/sprite-alien-boss.png',
  '/vocab-game/sprite-alien-scout.png',
  '/vocab-game/sprite-meteor.png',
  '/vocab-game/diamond.png',
];

export const AstroBlasterGame: React.FC<AstroBlasterGameProps> = ({ onFinish }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const triggerNovaRef = useRef<(() => void) | null>(null);

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [hud, setHud] = useState({
    score: 0,
    wave: 1,
    lives: 3,
    combo: 1,
    novaPct: 0,
    shield: false,
    tripleSec: 0,
    hyperSec: 0,
    missileSec: 0,
    magnetSec: 0,
    slowSec: 0,
    droneSec: 0,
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

    preloadArcadeSprites(SPRITE_PATHS);
    const shipImg = getArcadeSprite('/vocab-game/sprite-ship.png');
    const bossImg = getArcadeSprite('/vocab-game/sprite-alien-boss.png');
    const scoutImg = getArcadeSprite('/vocab-game/sprite-alien-scout.png');
    const meteorImg = getArcadeSprite('/vocab-game/sprite-meteor.png');
    const diamondImg = getArcadeSprite('/vocab-game/diamond.png');

    sfxStart();
    const juice = new JuiceSystem();

    const starColors = ['#FFFFFF', '#BAE6FD', '#E9D5FF', '#FEF08A', '#93C5FD'];
    const stars = Array.from({ length: 120 }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      layer: i % 3,
      speed: 22 + (i % 3) * 48 + Math.random() * 14,
      size: 0.9 + (i % 3) * 0.85,
      color: starColors[i % starColors.length],
      twinkleOffset: Math.random() * Math.PI * 2,
    }));

    const nebulae = [
      { x: 95, y: 150, r: 175, color: 'rgba(139, 92, 246, 0.24)', speed: 9 },
      { x: 320, y: 420, r: 200, color: 'rgba(14, 165, 233, 0.21)', speed: 12 },
      { x: 200, y: -120, r: 170, color: 'rgba(236, 72, 153, 0.17)', speed: 8 },
    ];
    const planet = { x: 315, y: 120, r: 35, speed: 6.5 };
    const moon = { x: 75, y: 420, r: 17, speed: 9.5 };

    const player = {
      x: W / 2,
      y: H - 82,
      targetX: W / 2,
      targetY: H - 82,
      vx: 0,
      tilt: 0,
      r: 20,
      lives: 3,
      invuln: 0,
      shield: false,
      tripleTimer: 0,
      hyperTimer: 0,
      missileTimer: 0,
      missileCd: 0,
      magnetTimer: 0,
      slowTimer: 0,
      droneTimer: 0,
      droneAngle: 0,
      droneCd: 0,
      fireCd: 0,
      muzzleFlash: 0,
    };

    const bullets: Bullet[] = [];
    const enemies: Enemy[] = [];
    const powerUps: PowerUp[] = [];
    const squadRemaining = new Map<number, number>();
    let nextSquadId = 1;

    let score = 0;
    let wave = 1;
    let waveKills = 0;
    let killsNeeded = 10;
    let totalKills = 0;
    let combo = 1;
    let comboTimer = 0;
    let novaCharge = 35; // starts partly charged so kids reach first Nova fast!
    let spawnTimer = 0.6;
    let bossActive = false;
    let bossWarnBanner = 0;
    let warpTimer = 0.8;
    let gameOver = false;
    let hudTimer = 0;

    const keys = { left: false, right: false, up: false, down: false };
    let pointerActive = false;

    const spawnBoss = (waveNum: number) => {
      bossActive = true;
      bossWarnBanner = 2.0;
      sfxBossWarn();
      juice.addShake(9);
      juice.addFlash('#F43F5E', 0.25);
      const hp = 30 + waveNum * 12;
      enemies.push({
        x: W / 2,
        y: -85,
        vx: 76 + waveNum * 4.5,
        vy: 56,
        r: 46,
        hp,
        maxHp: hp,
        kind: 'boss',
        age: 0,
        shootTimer: 1.35,
        beamState: 'idle',
        beamTimer: 4.5,
        rot: 0,
        rotSpeed: 0,
        hitFlash: 0,
        bossPhase2: false,
      });
    };

    const spawnEnemy = () => {
      if (bossActive) return;
      const roll = Math.random();
      const speedScale = 1 + (wave - 1) * 0.085;
      // Coordinated V-Formation Squad (wiping all grants +250 STAFFEL-BONUS!)
      if (wave >= 2 && roll < 0.14) {
        const sid = nextSquadId++;
        const cx = 85 + Math.random() * (W - 170);
        const count = wave >= 4 ? 5 : 3;
        squadRemaining.set(sid, count);
        const hp = 2 + Math.floor(wave / 4);
        for (let k = 0; k < count; k += 1) {
          const offset = k - (count - 1) / 2;
          enemies.push({
            x: Math.max(26, Math.min(W - 26, cx + offset * 34)),
            y: -30 - Math.abs(offset) * 26,
            vx: 0,
            vy: (102 + wave * 4) * speedScale * 0.92,
            r: 18,
            hp,
            maxHp: hp,
            squadId: sid,
            kind: 'scout',
            age: 0,
            shootTimer: 99,
            rot: 0,
            rotSpeed: 0,
            hitFlash: 0,
          });
        }
        return;
      }
      // Laser-Lock Kamikaze Interceptor (wave 2+)
      if (wave >= 2 && roll < 0.27) {
        enemies.push({
          x: 42 + Math.random() * (W - 84),
          y: -32,
          vx: 0,
          vy: 120,
          r: 19,
          hp: 2 + Math.floor(wave / 5),
          maxHp: 2 + Math.floor(wave / 5),
          kind: 'interceptor',
          dashState: 'approach',
          dashTimer: 0.7,
          age: 0,
          shootTimer: 99,
          rot: 0,
          rotSpeed: 0,
          hitFlash: 0,
        });
        return;
      }
      if (roll < 0.56) {
        const r = 18 + Math.random() * 12;
        const hp = r > 23 ? 3 : 2;
        enemies.push({
          x: 30 + Math.random() * (W - 60),
          y: -36,
          vx: (Math.random() - 0.5) * 44,
          vy: (76 + Math.random() * 52) * speedScale,
          r,
          hp,
          maxHp: hp,
          kind: 'meteor',
          age: 0,
          shootTimer: 99,
          rot: Math.random() * 6,
          rotSpeed: (Math.random() - 0.5) * 3.1,
          hitFlash: 0,
        });
      } else if (roll < 0.8) {
        const hp = 2 + Math.floor(wave / 4);
        enemies.push({
          x: 42 + Math.random() * (W - 84),
          y: -32,
          vx: (Math.random() < 0.5 ? -1 : 1) * (82 + Math.random() * 38),
          vy: (92 + Math.random() * 34) * speedScale,
          r: 20,
          hp,
          maxHp: hp,
          kind: 'scout',
          age: Math.random() * 6,
          shootTimer: 99,
          rot: 0,
          rotSpeed: 0,
          hitFlash: 0,
        });
      } else {
        const hp = 3 + Math.floor(wave / 3);
        const shieldHp = wave >= 2 ? 2 : 0;
        enemies.push({
          x: 46 + Math.random() * (W - 92),
          y: -34,
          vx: (Math.random() - 0.5) * 42,
          vy: (62 + Math.random() * 24) * speedScale,
          r: 22,
          hp,
          maxHp: hp,
          shieldHp,
          kind: 'shooter',
          age: 0,
          shootTimer: 1.05 + Math.random() * 0.75,
          rot: 0,
          rotSpeed: 0,
          hitFlash: 0,
        });
      }
    };

    const maybeDropLoot = (x: number, y: number, guaranteedPower = false) => {
      const r = Math.random();
      if (guaranteedPower || r < 0.21) {
        const pool: Array<PowerUp['kind']> =
          player.lives < 3
            ? ['triple', 'missile', 'shield', 'magnet', 'slow', 'drone', 'heal']
            : ['triple', 'missile', 'shield', 'magnet', 'slow', 'drone'];
        powerUps.push({ x, y, vy: 86, age: 0, kind: pool[Math.floor(Math.random() * pool.length)] });
      } else if (r < 0.64) {
        powerUps.push({ x, y, vy: 94, age: 0, kind: 'gem' });
      }
    };

    const triggerNova = () => {
      if (gameOver || pausedRef.current || novaCharge < 100) return;
      novaCharge = 0;
      sfxNovaBlast();
      juice.addHitStop(0.065);
      juice.addShake(18);
      juice.addFlash('#FEF08A', 0.42);
      juice.addWave(player.x, player.y, 380, '#FACC15', 0.65, 8);
      juice.addWave(player.x, player.y, 260, '#38BDF8', 0.5, 5);
      juice.burst(player.x, player.y, '#FACC15', {
        count: 40,
        speed: 320,
        size: 4.5,
        life: 0.75,
        shape: 'star',
        secondaryColor: '#38BDF8',
      });
      juice.addPopup(W / 2, H * 0.42, '💥 NOVA-SCHOCKWELLE!', '#FEF08A', 20, 1.25);

      // Vaporize ALL enemy bullets
      for (let i = bullets.length - 1; i >= 0; i -= 1) {
        if (bullets[i].fromEnemy) {
          juice.burst(bullets[i].x, bullets[i].y, '#38BDF8', { count: 4, speed: 80, size: 2 });
          bullets.splice(i, 1);
        }
      }

      // Massive damage to all enemies
      let novaKills = 0;
      for (let i = enemies.length - 1; i >= 0; i -= 1) {
        const e = enemies[i];
        if (e.kind === 'boss') {
          e.hp = Math.max(1, e.hp - 16);
          e.hitFlash = 0.25;
          juice.burst(e.x, e.y, '#FACC15', { count: 22, speed: 210, shape: 'star' });
          juice.addPopup(e.x, e.y, '-16 NOVA!', '#FEF08A', 16);
        } else {
          enemies.splice(i, 1);
          novaKills += 1;
          totalKills += 1;
          waveKills += 1;
          score += 55;
          juice.burst(e.x, e.y, '#FACC15', { count: 12, speed: 170, shape: 'shard' });
        }
      }
      if (novaKills > 0 && !bossActive && waveKills >= killsNeeded) {
        if (wave % 3 === 0) spawnBoss(wave);
        else {
          wave += 1;
          waveKills = 0;
          killsNeeded = 10 + wave * 2;
          warpTimer = 0.9;
          sfxLevelUp();
        }
      }
    };
    triggerNovaRef.current = triggerNova;

    const damagePlayer = () => {
      if (player.invuln > 0 || gameOver) return;
      combo = 1;
      comboTimer = 0;
      if (player.shield) {
        player.shield = false;
        player.invuln = 1.25;
        sfxShieldBreak();
        juice.addShake(9);
        juice.addWave(player.x, player.y, 72, '#38BDF8', 0.4, 4);
        juice.burst(player.x, player.y, '#38BDF8', {
          count: 22,
          speed: 220,
          shape: 'shard',
          secondaryColor: '#BAE6FD',
        });
        juice.addPopup(player.x, player.y - 28, 'SCHILD ABGEWEHRT!', '#7DD3FC', 13);
        return;
      }
      player.lives -= 1;
      player.invuln = 1.65;
      sfxHit();
      juice.addHitStop(0.045);
      juice.addShake(15);
      juice.addFlash('#FB7185', 0.36);
      juice.addWave(player.x, player.y, 65, '#FB7185', 0.35, 4);
      juice.burst(player.x, player.y, '#FB7185', {
        count: 26,
        speed: 230,
        shape: 'star',
        secondaryColor: '#FACC15',
      });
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
      const ny = ((clientY - rect.top) / rect.height) * H - 38;
      player.targetX = Math.max(28, Math.min(W - 28, nx));
      player.targetY = Math.max(92, Math.min(H - 40, ny));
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
      if (e.key === ' ') {
        e.preventDefault();
        triggerNova();
      }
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

      const frozen = juice.consumeHitStop(rawDt);
      const worldTime = player.slowTimer > 0 ? 0.5 : 1;
      const dt = frozen ? 0 : rawDt;
      const eDt = frozen ? 0 : rawDt * worldTime;

      if (!frozen) {
        if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
        if (player.tripleTimer > 0) player.tripleTimer = Math.max(0, player.tripleTimer - dt);
        if (player.hyperTimer > 0) player.hyperTimer = Math.max(0, player.hyperTimer - dt);
        if (player.missileTimer > 0) player.missileTimer = Math.max(0, player.missileTimer - dt);
        if (player.magnetTimer > 0) player.magnetTimer = Math.max(0, player.magnetTimer - dt);
        if (player.slowTimer > 0) player.slowTimer = Math.max(0, player.slowTimer - dt);
        if (player.droneTimer > 0) player.droneTimer = Math.max(0, player.droneTimer - dt);
        if (player.muzzleFlash > 0) player.muzzleFlash = Math.max(0, player.muzzleFlash - dt);
        if (bossWarnBanner > 0) bossWarnBanner = Math.max(0, bossWarnBanner - dt);
        if (warpTimer > 0) warpTimer = Math.max(0, warpTimer - dt);
        if (comboTimer > 0) {
          comboTimer -= dt;
          if (comboTimer <= 0) combo = 1;
        }

        const kSpeed = 340;
        if (keys.left) player.targetX = Math.max(28, player.targetX - kSpeed * dt);
        if (keys.right) player.targetX = Math.min(W - 28, player.targetX + kSpeed * dt);
        if (keys.up) player.targetY = Math.max(92, player.targetY - kSpeed * dt);
        if (keys.down) player.targetY = Math.min(H - 40, player.targetY + kSpeed * dt);

        const prevX = player.x;
        player.x += (player.targetX - player.x) * Math.min(1, dt * 18);
        player.y += (player.targetY - player.y) * Math.min(1, dt * 18);
        player.vx = dt > 0 ? (player.x - prevX) / dt : 0;
        const targetTilt = Math.max(-0.26, Math.min(0.26, player.vx * 0.00075));
        player.tilt += (targetTilt - player.tilt) * Math.min(1, dt * 14);
        player.droneAngle += dt * 3.8;

        // Thruster spark trail
        if (Math.random() < 0.75) {
          const side = Math.random() < 0.5 ? -9 : 9;
          juice.emitOne({
            x: player.x + side + (Math.random() - 0.5) * 3,
            y: player.y + 22,
            vx: (Math.random() - 0.5) * 24,
            vy: 95 + Math.random() * 60,
            life: 0.2,
            color: Math.random() < 0.55 ? '#38BDF8' : '#FACC15',
            size: 2.2 + Math.random() * 1.8,
            shape: 'dot',
            glow: true,
          });
        }

        // Auto-fire lasers (2-Way -> 3-Way -> 5-Way HYPER-SALVE!)
        player.fireCd -= dt;
        if (player.fireCd <= 0) {
          player.fireCd = player.hyperTimer > 0 ? 0.13 : player.tripleTimer > 0 ? 0.145 : 0.175;
          player.muzzleFlash = 0.06;
          sfxLaser();
          if (player.hyperTimer > 0) {
            bullets.push({ x: player.x, y: player.y - 28, vx: 0, vy: -630, color: '#FACC15', coreColor: '#FFFFFF', r: 5, len: 22 });
            bullets.push({ x: player.x - 13, y: player.y - 20, vx: -72, vy: -595, color: '#F97316', coreColor: '#FEF08A', r: 4.2, len: 18 });
            bullets.push({ x: player.x + 13, y: player.y - 20, vx: 72, vy: -595, color: '#F97316', coreColor: '#FEF08A', r: 4.2, len: 18 });
            bullets.push({ x: player.x - 20, y: player.y - 12, vx: -165, vy: -540, color: '#38BDF8', coreColor: '#E0F2FE', r: 3.8, len: 16 });
            bullets.push({ x: player.x + 20, y: player.y - 12, vx: 165, vy: -540, color: '#38BDF8', coreColor: '#E0F2FE', r: 3.8, len: 16 });
          } else if (player.tripleTimer > 0) {
            bullets.push({ x: player.x, y: player.y - 26, vx: 0, vy: -600, color: '#FACC15', coreColor: '#FFFFFF', r: 4.5, len: 20 });
            bullets.push({ x: player.x - 14, y: player.y - 18, vx: -105, vy: -565, color: '#38BDF8', coreColor: '#E0F2FE', r: 4, len: 17 });
            bullets.push({ x: player.x + 14, y: player.y - 18, vx: 105, vy: -565, color: '#38BDF8', coreColor: '#E0F2FE', r: 4, len: 17 });
          } else {
            bullets.push({ x: player.x - 11, y: player.y - 20, vx: 0, vy: -575, color: '#38BDF8', coreColor: '#FFFFFF', r: 3.8, len: 18 });
            bullets.push({ x: player.x + 11, y: player.y - 20, vx: 0, vy: -575, color: '#38BDF8', coreColor: '#FFFFFF', r: 3.8, len: 18 });
          }
        }

        // Homing Plasma Missiles auto-launch!
        if (player.missileTimer > 0) {
          player.missileCd -= dt;
          if (player.missileCd <= 0 && enemies.length > 0) {
            player.missileCd = 0.62;
            bullets.push({
              x: player.x - 18,
              y: player.y - 4,
              vx: -135,
              vy: -260,
              homing: true,
              damage: 3,
              color: '#FB923C',
              coreColor: '#FEF08A',
              r: 5.5,
              len: 16,
            });
            bullets.push({
              x: player.x + 18,
              y: player.y - 4,
              vx: 135,
              vy: -260,
              homing: true,
              damage: 3,
              color: '#FB923C',
              coreColor: '#FEF08A',
              r: 5.5,
              len: 16,
            });
          }
        }

        // Wingman Orbital Drones auto-fire
        if (player.droneTimer > 0) {
          player.droneCd -= dt;
          if (player.droneCd <= 0) {
            player.droneCd = 0.34;
            const dOffY = Math.sin(player.droneAngle) * 5;
            bullets.push({ x: player.x - 36, y: player.y + dOffY - 6, vx: 0, vy: -540, color: '#34D399', coreColor: '#FFFFFF', r: 3.2, len: 14 });
            bullets.push({ x: player.x + 36, y: player.y - dOffY - 6, vx: 0, vy: -540, color: '#34D399', coreColor: '#FFFFFF', r: 3.2, len: 14 });
          }
        }

        const warpMult = warpTimer > 0 ? 3.8 : 1;
        for (const s of stars) {
          s.y += s.speed * warpMult * eDt;
          if (s.y > H + 12) {
            s.y = -12;
            s.x = Math.random() * W;
          }
        }
        for (const n of nebulae) {
          n.y += n.speed * eDt;
          if (n.y - n.r > H + 40) {
            n.y = -n.r - 40;
            n.x = 50 + Math.random() * (W - 100);
          }
        }
        planet.y += planet.speed * eDt;
        if (planet.y - planet.r > H + 80) {
          planet.y = -90;
          planet.x = 70 + Math.random() * (W - 140);
        }
        moon.y += moon.speed * eDt;
        if (moon.y - moon.r > H + 50) {
          moon.y = -50;
          moon.x = 40 + Math.random() * (W - 80);
        }

        spawnTimer -= eDt;
        if (spawnTimer <= 0 && !bossActive) {
          spawnEnemy();
          spawnTimer = Math.max(0.32, 0.94 - wave * 0.055);
        }

        // Bullets (including Homing Missiles & Near-Miss Graze Bonus!)
        for (let i = bullets.length - 1; i >= 0; i -= 1) {
          const b = bullets[i];
          if (b.homing && !b.fromEnemy && enemies.length > 0) {
            let nearest: Enemy | null = null;
            let bestD = Infinity;
            for (const en of enemies) {
              const d = Math.hypot(en.x - b.x, en.y - b.y);
              if (d < bestD) {
                bestD = d;
                nearest = en;
              }
            }
            if (nearest) {
              const desiredVx = ((nearest.x - b.x) / (bestD || 1)) * 470;
              const desiredVy = ((nearest.y - b.y) / (bestD || 1)) * 470;
              b.vx += (desiredVx - b.vx) * Math.min(1, dt * 8.5);
              b.vy += (desiredVy - b.vy) * Math.min(1, dt * 8.5);
              if (Math.random() < 0.65) {
                juice.emitOne({
                  x: b.x,
                  y: b.y,
                  vx: -b.vx * 0.08,
                  vy: -b.vy * 0.08,
                  life: 0.22,
                  color: '#FB923C',
                  size: 3,
                  shape: 'smoke',
                });
              }
            }
          }
          const mult = b.fromEnemy ? eDt : dt;
          b.x += b.vx * mult;
          b.y += b.vy * mult;
          if (b.y < -35 || b.y > H + 35 || b.x < -35 || b.x > W + 35) {
            bullets.splice(i, 1);
            continue;
          }
          if (b.fromEnemy) {
            const dx = b.x - player.x;
            const dy = b.y - player.y;
            const dSq = dx * dx + dy * dy;
            if (dSq < (b.r + player.r - 5) ** 2) {
              bullets.splice(i, 1);
              damagePlayer();
            } else if (!b.grazed && player.invuln <= 0 && dSq < (b.r + player.r + 19) ** 2) {
              b.grazed = true;
              score += 25;
              novaCharge = Math.min(100, novaCharge + 7);
              juice.burst((b.x + player.x) / 2, (b.y + player.y) / 2, '#7DD3FC', { count: 6, speed: 120, size: 2.2 });
              juice.addPopup(player.x, player.y - 30, '⚡ KNAPP! +25', '#7DD3FC', 11, 0.55);
            }
          }
        }

        // Enemies
        let bossHpPct = 0;
        for (let i = enemies.length - 1; i >= 0; i -= 1) {
          const e = enemies[i];
          e.age += eDt;
          e.rot += e.rotSpeed * eDt;
          if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

          if (e.kind === 'boss') {
            if (e.y < 112) {
              e.y += e.vy * eDt;
            } else {
              const enraged = e.hp <= e.maxHp * 0.5;
              if (enraged && !e.bossPhase2) {
                e.bossPhase2 = true;
                juice.addHitStop(0.05);
                juice.addShake(11);
                juice.addWave(e.x, e.y, 115, '#F43F5E', 0.5, 5);
                juice.addPopup(e.x, e.y - 36, '🔥 BOSS-WUT!', '#FB7185', 16, 1.1);
              }
              // Pause horizontal slide slightly while firing mega-beam
              const moveMult = e.beamState === 'fire' ? 0.25 : enraged ? 1.32 : 1;
              e.x += e.vx * moveMult * eDt;
              if (e.x < 66 || e.x > W - 66) e.vx *= -1;

              // Telegraphed Mega-Beam state machine
              e.beamTimer = (e.beamTimer ?? 4) - eDt;
              if (e.beamState === 'idle' && e.beamTimer <= 0) {
                e.beamState = 'charge';
                e.beamTimer = 1.05;
                sfxBossWarn();
              } else if (e.beamState === 'charge' && e.beamTimer <= 0) {
                e.beamState = 'fire';
                e.beamTimer = 0.95;
                juice.addShake(8);
              } else if (e.beamState === 'fire') {
                // Check player inside crimson mega-beam column
                if (Math.abs(player.x - e.x) < 22 + player.r * 0.5 && player.y > e.y + 30) {
                  damagePlayer();
                }
                if (e.beamTimer <= 0) {
                  e.beamState = 'idle';
                  e.beamTimer = enraged ? 3.8 : 5.2;
                }
              }
            }
            e.shootTimer -= eDt;
            if (e.shootTimer <= 0 && e.beamState === 'idle') {
              const enraged = Boolean(e.bossPhase2);
              e.shootTimer = Math.max(0.58, (enraged ? 1.05 : 1.32) - wave * 0.035);
              const angles = enraged
                ? [-0.55, -0.32, -0.1, 0.1, 0.32, 0.55]
                : [-0.42, -0.2, 0, 0.2, 0.42];
              for (const angle of angles) {
                bullets.push({
                  x: e.x + Math.sin(angle) * 20,
                  y: e.y + 38,
                  vx: Math.sin(angle) * (enraged ? 235 : 210),
                  vy: Math.cos(angle) * (enraged ? 235 : 210),
                  fromEnemy: true,
                  color: enraged ? '#F43F5E' : '#EC4899',
                  coreColor: '#FEF08A',
                  r: 5.8,
                });
              }
            }
            bossHpPct = Math.max(0, Math.round((e.hp / e.maxHp) * 100));
          } else if (e.kind === 'interceptor') {
            if (e.dashState === 'approach') {
              e.y += e.vy * eDt;
              if (e.y >= 115) {
                e.dashState = 'lock';
                e.dashTimer = 0.65;
              }
            } else if (e.dashState === 'lock') {
              e.x += (player.x - e.x) * Math.min(1, eDt * 5.2);
              e.dashTimer = (e.dashTimer ?? 0.6) - eDt;
              if (e.dashTimer <= 0) {
                e.dashState = 'dash';
                e.vy = 455;
                sfxLaser();
              }
            } else {
              e.y += e.vy * eDt;
            }
          } else if (e.kind === 'scout') {
            e.x += Math.sin(e.age * 3.8) * (e.squadId ? 68 : 126) * eDt;
            e.x = Math.max(24, Math.min(W - 24, e.x));
            e.y += e.vy * eDt;
          } else if (e.kind === 'shooter') {
            e.x += e.vx * eDt;
            if (e.x < 28 || e.x > W - 28) e.vx *= -1;
            e.y += e.vy * eDt;
            e.shootTimer -= eDt;
            if (e.shootTimer <= 0 && e.y > 22 && e.y < H - 155) {
              e.shootTimer = 1.55;
              const dx = player.x - e.x;
              const dy = player.y - e.y;
              const len = Math.hypot(dx, dy) || 1;
              bullets.push({
                x: e.x,
                y: e.y + 18,
                vx: (dx / len) * 218,
                vy: (dy / len) * 218,
                fromEnemy: true,
                color: '#F43F5E',
                coreColor: '#FDE047',
                r: 5,
              });
            }
          } else {
            e.x += e.vx * eDt;
            e.y += e.vy * eDt;
          }

          if (e.y > H + 60) {
            enemies.splice(i, 1);
            continue;
          }

          // Player collision
          const pdx = e.x - player.x;
          const pdy = e.y - player.y;
          if (pdx * pdx + pdy * pdy < (e.r + player.r - 6) ** 2) {
            if (e.kind !== 'boss') {
              enemies.splice(i, 1);
              juice.burst(e.x, e.y, '#FB923C', { count: 16, speed: 185, shape: 'shard' });
            }
            damagePlayer();
            continue;
          }

          // Player bullets vs Enemy (Cruiser Shield + Homing Missile damage!)
          let destroyed = false;
          for (let j = bullets.length - 1; j >= 0; j -= 1) {
            const b = bullets[j];
            if (b.fromEnemy) continue;
            const dx = b.x - e.x;
            const dy = b.y - e.y;
            if (dx * dx + dy * dy < (b.r + e.r) ** 2) {
              bullets.splice(j, 1);
              let dmgLeft = b.damage || 1;
              if (e.shieldHp && e.shieldHp > 0) {
                const absorbed = Math.min(e.shieldHp, dmgLeft);
                e.shieldHp -= absorbed;
                dmgLeft -= absorbed;
                juice.burst(b.x, b.y, '#38BDF8', { count: 10, speed: 155, shape: 'shard', secondaryColor: '#BAE6FD' });
                if (e.shieldHp === 0) {
                  sfxShieldBreak();
                  juice.addWave(e.x, e.y, e.r * 2, '#38BDF8', 0.3, 3);
                  juice.addPopup(e.x, e.y - 16, 'SCHILD GEBROCHEN!', '#7DD3FC', 11, 0.7);
                }
              }
              if (dmgLeft > 0) {
                e.hp -= dmgLeft;
              }
              e.hitFlash = 0.08;
              juice.burst(b.x, b.y, b.homing ? '#FB923C' : '#7DD3FC', { count: b.homing ? 12 : 5, speed: b.homing ? 165 : 110, size: 2.5, life: 0.28 });
              if (e.hp <= 0) {
                destroyed = true;
                break;
              }
            }
          }

          if (destroyed) {
            enemies.splice(i, 1);
            totalKills += 1;
            combo = comboTimer > 0 ? Math.min(5, combo + 1) : 1;
            comboTimer = 2.7;
            novaCharge = Math.min(100, novaCharge + (e.kind === 'boss' ? 40 : e.kind === 'mini_meteor' ? 5 : 10));

            if (e.squadId) {
              const rem = (squadRemaining.get(e.squadId) || 1) - 1;
              if (rem <= 0) {
                squadRemaining.delete(e.squadId);
                score += 250;
                novaCharge = Math.min(100, novaCharge + 15);
                sfxLevelUp();
                juice.addWave(e.x, e.y, 95, '#FACC15', 0.45, 4);
                juice.addPopup(e.x, e.y - 24, '🌟 STAFFEL-BONUS +250!', '#FEF08A', 15, 1.15);
              } else {
                squadRemaining.set(e.squadId, rem);
              }
            }

            if (e.kind === 'boss') {
              bossActive = false;
              warpTimer = 1.05;
              sfxExplosion(true);
              sfxLevelUp();
              juice.addHitStop(0.075);
              juice.addShake(20);
              juice.addFlash('#FEF08A', 0.38);
              juice.addWave(e.x, e.y, 155, '#FACC15', 0.62, 6);
              juice.addWave(e.x, e.y, 100, '#EC4899', 0.45, 4);
              juice.burst(e.x, e.y, '#FACC15', {
                count: 46,
                speed: 320,
                size: 4.5,
                life: 0.82,
                shape: 'star',
                secondaryColor: '#EC4899',
              });
              const pts = 500 + wave * 140;
              score += pts;
              juice.addPopup(e.x, e.y, `BOSS BESIEGT! +${pts}`, '#FEF08A', 17, 1.3);
              maybeDropLoot(e.x - 22, e.y, true);
              maybeDropLoot(e.x + 22, e.y, true);
              wave += 1;
              waveKills = 0;
              killsNeeded = 10 + wave * 2;
            } else {
              sfxExplosion(false);
              // Giant crystal meteor splits into 2 fast mini-shards!
              if (e.kind === 'meteor' && e.r > 23) {
                for (const sign of [-1, 1]) {
                  enemies.push({
                    x: e.x + sign * 12,
                    y: e.y,
                    vx: sign * (68 + Math.random() * 35),
                    vy: e.vy * 1.18,
                    r: 12.5,
                    hp: 1,
                    maxHp: 1,
                    kind: 'mini_meteor',
                    age: 0,
                    shootTimer: 99,
                    rot: Math.random() * 6,
                    rotSpeed: sign * 5.2,
                    hitFlash: 0,
                  });
                }
              }
              const basePts =
                e.kind === 'shooter'
                  ? 75
                  : e.kind === 'interceptor'
                    ? 85
                    : e.kind === 'scout'
                      ? 45
                      : e.kind === 'mini_meteor'
                        ? 18
                        : 28;
              const pts = Math.round(basePts * (1 + (combo - 1) * 0.25));
              score += pts;
              if (e.kind !== 'mini_meteor') waveKills += 1;
              juice.addShake(3.2);
              juice.addWave(
                e.x,
                e.y,
                e.r * 2.1,
                e.kind === 'meteor' || e.kind === 'mini_meteor' ? '#38BDF8' : e.kind === 'shooter' ? '#FB7185' : '#C084FC',
                0.3,
                3
              );
              juice.burst(e.x, e.y, e.kind === 'meteor' ? '#38BDF8' : '#C084FC', {
                count: 14,
                speed: 175,
                shape: e.kind === 'meteor' || e.kind === 'mini_meteor' ? 'shard' : 'star',
                secondaryColor: '#FACC15',
              });
              juice.addPopup(
                e.x,
                e.y,
                combo >= 3 ? `+${pts} ×${combo}!` : `+${pts}`,
                combo >= 3 ? '#FDE047' : '#BAE6FD',
                combo >= 3 ? 14 : 12
              );
              if (e.kind !== 'mini_meteor') maybeDropLoot(e.x, e.y, false);
              if (waveKills >= killsNeeded) {
                if (wave % 3 === 0) {
                  spawnBoss(wave);
                } else {
                  wave += 1;
                  waveKills = 0;
                  killsNeeded = 10 + wave * 2;
                  warpTimer = 0.9;
                  sfxLevelUp();
                  juice.addPopup(W / 2, 165, `⚡ WELLE ${wave}!`, '#FEF08A', 18, 1.15);
                }
              }
            }
          }
        }

        // Power-ups & Diamonds
        for (let i = powerUps.length - 1; i >= 0; i -= 1) {
          const p = powerUps[i];
          p.age += dt;
          if (player.magnetTimer > 0 && p.kind === 'gem') {
            const dx = player.x - p.x;
            const dy = player.y - p.y;
            const d = Math.hypot(dx, dy) || 1;
            p.x += (dx / d) * 400 * dt;
            p.y += (dy / d) * 400 * dt;
          } else {
            p.y += p.vy * dt;
          }
          if (p.y > H + 34) {
            powerUps.splice(i, 1);
            continue;
          }
          if (Math.hypot(p.x - player.x, p.y - player.y) < player.r + 18) {
            powerUps.splice(i, 1);
            if (p.kind === 'gem') {
              score += 40;
              novaCharge = Math.min(100, novaCharge + 5);
              sfxCoin(Math.min(4, combo));
              juice.burst(p.x, p.y, '#38BDF8', { count: 9, speed: 120, shape: 'star' });
              juice.addPopup(p.x, p.y, '+40 💎', '#7DD3FC', 13);
            } else {
              sfxPowerup();
              juice.addWave(player.x, player.y, 60, '#FACC15', 0.35, 3);
              if (p.kind === 'triple') {
                if (player.tripleTimer > 0) {
                  player.hyperTimer = 7.5;
                  player.tripleTimer = 10;
                  juice.addWave(player.x, player.y, 90, '#F97316', 0.45, 5);
                  juice.addPopup(p.x, p.y, '🔥 5× HYPER-SALVE!', '#FEF08A', 16);
                } else {
                  player.tripleTimer = 10;
                  juice.addPopup(p.x, p.y, '⚡ DREIFACH-LASER!', '#FDE047', 14);
                }
              } else if (p.kind === 'missile') {
                player.missileTimer = 11;
                juice.addPopup(p.x, p.y, '🚀 LENKRAKETEN!', '#FDBA74', 15);
              } else if (p.kind === 'shield') {
                player.shield = true;
                juice.addPopup(p.x, p.y, '🛡️ ENERGIESCHILD!', '#38BDF8', 14);
              } else if (p.kind === 'magnet') {
                player.magnetTimer = 10;
                juice.addPopup(p.x, p.y, '🧲 DIAMANT-MAGNET!', '#F472B6', 14);
              } else if (p.kind === 'slow') {
                player.slowTimer = 6.5;
                juice.addPopup(p.x, p.y, '❄️ ZEITLUPE!', '#A5F3FC', 14);
              } else if (p.kind === 'drone') {
                player.droneTimer = 12;
                juice.addPopup(p.x, p.y, '🤖 KAMPF-DROHNEN!', '#34D399', 14);
              } else if (p.kind === 'heal') {
                player.lives = Math.min(4, player.lives + 1);
                juice.addPopup(p.x, p.y, '❤️ +1 LEBEN!', '#FDA4AF', 14);
              }
            }
          }
        }

        juice.update(dt);

        hudTimer += dt;
        if (hudTimer >= 0.09) {
          hudTimer = 0;
          setHud({
            score,
            wave,
            lives: player.lives,
            combo,
            novaPct: Math.round(novaCharge),
            shield: player.shield,
            tripleSec: Math.ceil(player.tripleTimer),
            hyperSec: Math.ceil(player.hyperTimer),
            missileSec: Math.ceil(player.missileTimer),
            magnetSec: Math.ceil(player.magnetTimer),
            slowSec: Math.ceil(player.slowTimer),
            droneSec: Math.ceil(player.droneTimer),
            bossHpPct,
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
      bg.addColorStop(0, '#040717');
      bg.addColorStop(0.5, '#111035');
      bg.addColorStop(1, '#25134C');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      for (const n of nebulae) {
        const g = ctx.createRadialGradient(n.x, n.y, 12, n.x, n.y, n.r);
        g.addColorStop(0, n.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distant Ringed Planet + Ice Moon
      ctx.save();
      ctx.translate(planet.x, planet.y);
      ctx.globalAlpha = 0.58;
      const pg = ctx.createRadialGradient(-10, -10, 4, 0, 0, planet.r);
      pg.addColorStop(0, '#C4B5FD');
      pg.addColorStop(0.6, '#4338CA');
      pg.addColorStop(1, '#1E1B4B');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(0, 0, planet.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(-0.28);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.58)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, planet.r * 1.75, planet.r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(moon.x, moon.y);
      ctx.globalAlpha = 0.45;
      const mg = ctx.createRadialGradient(-4, -5, 2, 0, 0, moon.r);
      mg.addColorStop(0, '#BAE6FD');
      mg.addColorStop(1, '#0F172A');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(0, 0, moon.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Stars + Warp Streaks
      for (const s of stars) {
        const tw = 0.55 + 0.45 * Math.sin(ts / 320 + s.twinkleOffset);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = (0.3 + s.layer * 0.25) * tw;
        if (warpTimer > 0) {
          ctx.fillRect(s.x - s.size * 0.5, s.y - s.speed * 0.08, s.size, s.speed * 0.16);
        } else {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      if (player.slowTimer > 0) {
        const frost = ctx.createRadialGradient(W / 2, H / 2, W * 0.25, W / 2, H / 2, H * 0.68);
        frost.addColorStop(0, 'rgba(56, 189, 248, 0)');
        frost.addColorStop(1, 'rgba(56, 189, 248, 0.24)');
        ctx.fillStyle = frost;
        ctx.fillRect(0, 0, W, H);
      }

      if (player.magnetTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(236, 72, 153, 0.42)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        for (const p of powerUps) {
          if (p.kind !== 'gem') continue;
          ctx.beginPath();
          ctx.moveTo(player.x, player.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Power-Ups & 3D Diamonds
      for (const p of powerUps) {
        if (p.kind === 'gem') {
          const pulse = 1 + Math.sin(p.age * 7) * 0.1;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(pulse, pulse);
          const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
          aura.addColorStop(0, 'rgba(56, 189, 248, 0.68)');
          aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(0, 0, 18, 0, Math.PI * 2);
          ctx.fill();
          if (isSpriteReady(diamondImg)) ctx.drawImage(diamondImg, -13, -13, 26, 26);
          ctx.restore();
        } else {
          const meta =
            p.kind === 'triple'
              ? { color: '#FACC15', label: '3×' }
              : p.kind === 'missile'
                ? { color: '#FB923C', label: '🚀' }
                : p.kind === 'shield'
                  ? { color: '#38BDF8', label: '🛡️' }
                  : p.kind === 'magnet'
                    ? { color: '#EC4899', label: '🧲' }
                    : p.kind === 'drone'
                      ? { color: '#34D399', label: '🤖' }
                      : p.kind === 'heal'
                        ? { color: '#FB7185', label: '+♥' }
                        : { color: '#67E8F9', label: '❄' };
          drawPowerOrb(ctx, p.x, p.y, 15, meta.color, meta.label, ts);
        }
      }

      // Boss Telegraphed Mega-Beam & Interceptor Crimson Laser Sightline!
      for (const e of enemies) {
        if (e.kind === 'interceptor' && e.dashState === 'lock') {
          const blink = 0.4 + 0.5 * Math.sin(ts / 45);
          ctx.save();
          ctx.strokeStyle = `rgba(244, 63, 94, ${blink})`;
          ctx.lineWidth = 2.2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y + 18);
          ctx.lineTo(e.x, H);
          ctx.stroke();
          ctx.restore();
        }
        if (e.kind !== 'boss') continue;
        if (e.beamState === 'charge') {
          const blink = 0.35 + 0.5 * Math.sin(ts / 55);
          ctx.save();
          ctx.strokeStyle = `rgba(251, 113, 133, ${blink})`;
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y + 38);
          ctx.lineTo(e.x, H);
          ctx.stroke();
          ctx.fillStyle = `rgba(254, 240, 138, ${blink})`;
          ctx.beginPath();
          ctx.arc(e.x, e.y + 38, 12 + Math.sin(ts / 50) * 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (e.beamState === 'fire') {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const bGrad = ctx.createLinearGradient(e.x - 24, 0, e.x + 24, 0);
          bGrad.addColorStop(0, 'rgba(244, 63, 94, 0)');
          bGrad.addColorStop(0.28, 'rgba(244, 63, 94, 0.85)');
          bGrad.addColorStop(0.5, '#FEF08A');
          bGrad.addColorStop(0.72, 'rgba(244, 63, 94, 0.85)');
          bGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = bGrad;
          ctx.fillRect(e.x - 24, e.y + 34, 48, H - e.y);
          ctx.restore();
        }
      }

      // Glowing Bullets
      for (const b of bullets) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 12;
        if (b.fromEnemy) {
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r * 1.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = b.coreColor;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r * 0.55, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const ang = Math.atan2(b.vy, b.vx) + Math.PI / 2;
          ctx.translate(b.x, b.y);
          ctx.rotate(ang);
          const len = b.len || 18;
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.roundRect(-b.r * 0.72, -len / 2, b.r * 1.44, len, b.r);
          ctx.fill();
          ctx.fillStyle = b.coreColor;
          ctx.beginPath();
          ctx.roundRect(-b.r * 0.32, -len * 0.38, b.r * 0.64, len * 0.76, b.r);
          ctx.fill();
        }
        ctx.restore();
      }

      // Enemies (All 3D Sprites)
      for (const e of enemies) {
        ctx.save();
        ctx.translate(e.x, e.y);
        if (e.kind === 'meteor' || e.kind === 'mini_meteor') {
          ctx.rotate(e.rot);
          const sz = e.r * 2.45;
          if (isSpriteReady(meteorImg)) ctx.drawImage(meteorImg, -sz / 2, -sz / 2, sz, sz);
        } else if (e.kind === 'scout') {
          ctx.rotate(Math.cos(e.age * 3.8) * 0.2);
          const eng = ctx.createRadialGradient(0, -e.r * 0.9, 1, 0, -e.r * 0.9, 14);
          eng.addColorStop(0, 'rgba(232, 121, 249, 0.85)');
          eng.addColorStop(1, 'rgba(232, 121, 249, 0)');
          ctx.fillStyle = eng;
          ctx.beginPath();
          ctx.arc(0, -e.r * 0.9, 14, 0, Math.PI * 2);
          ctx.fill();
          const sz = e.r * 2.55;
          if (isSpriteReady(scoutImg)) ctx.drawImage(scoutImg, -sz / 2, -sz / 2, sz, sz);
        } else if (e.kind === 'interceptor') {
          const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, e.r * 1.6);
          glow.addColorStop(0, e.dashState === 'dash' ? 'rgba(251, 146, 60, 0.7)' : 'rgba(244, 63, 94, 0.5)');
          glow.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 1.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = e.dashState === 'dash' ? '#FB923C' : '#F43F5E';
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, 20);
          ctx.lineTo(15, -12);
          ctx.lineTo(0, -5);
          ctx.lineTo(-15, -12);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (e.kind === 'shooter') {
          const pulse = 0.55 + 0.45 * Math.sin(e.age * 9);
          const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, e.r * 1.65);
          aura.addColorStop(0, `rgba(244, 63, 94, ${0.44 * pulse})`);
          aura.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 1.65, 0, Math.PI * 2);
          ctx.fill();
          const sz = e.r * 2.65;
          if (isSpriteReady(scoutImg)) ctx.drawImage(scoutImg, -sz / 2, -sz / 2, sz, sz);
          ctx.fillStyle = '#FEF08A';
          ctx.shadowColor = '#F43F5E';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(0, 6, 4.5, 0, Math.PI * 2);
          ctx.fill();
          if (e.shieldHp && e.shieldHp > 0) {
            ctx.strokeStyle = '#38BDF8';
            ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(0, 0, e.r + 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        } else if (e.kind === 'boss') {
          const pulse = 1 + Math.sin(ts / 140) * 0.08;
          const aura = ctx.createRadialGradient(0, 0, 14, 0, 0, e.r * 1.65 * pulse);
          aura.addColorStop(0, e.bossPhase2 ? 'rgba(244, 63, 94, 0.58)' : 'rgba(192, 132, 252, 0.44)');
          aura.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 1.65 * pulse, 0, Math.PI * 2);
          ctx.fill();
          const sz = e.r * 2.55;
          if (isSpriteReady(bossImg)) ctx.drawImage(bossImg, -sz / 2, -sz / 2, sz, sz);
        }

        if (e.hitFlash > 0) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        if (e.kind !== 'boss' && e.hp < e.maxHp) {
          const bw = e.r * 1.5;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.fillRect(e.x - bw / 2, e.y - e.r - 10, bw, 4);
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(e.x - bw / 2, e.y - e.r - 10, bw * (e.hp / e.maxHp), 4);
        }
      }

      // Orbital Wingman Drones
      if (player.droneTimer > 0) {
        const dOffY = Math.sin(player.droneAngle) * 5;
        for (const [dx, dy] of [[-36, dOffY], [36, -dOffY]]) {
          ctx.save();
          ctx.translate(player.x + dx, player.y + dy);
          ctx.fillStyle = 'rgba(52, 211, 153, 0.25)';
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#34D399';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(0, -9);
          ctx.lineTo(8, 5);
          ctx.lineTo(0, 2);
          ctx.lineTo(-8, 5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3D Hero Starfighter
      if (player.invuln <= 0 || Math.floor(player.invuln * 16) % 2 === 0) {
        ctx.save();
        ctx.translate(player.x, player.y);
        ctx.rotate(player.tilt);

        const fLen = 14 + Math.random() * 11;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const ox of [-9, 9]) {
          const fg = ctx.createLinearGradient(ox, 16, ox, 18 + fLen);
          fg.addColorStop(0, '#FFFFFF');
          fg.addColorStop(0.35, '#38BDF8');
          fg.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.moveTo(ox - 4.5, 16);
          ctx.lineTo(ox, 18 + fLen);
          ctx.lineTo(ox + 4.5, 16);
          ctx.closePath();
          ctx.fill();
        }
        if (player.muzzleFlash > 0) {
          ctx.fillStyle = player.tripleTimer > 0 ? 'rgba(250, 204, 21, 0.78)' : 'rgba(125, 211, 252, 0.72)';
          ctx.beginPath();
          ctx.arc(-11, -21, 7, 0, Math.PI * 2);
          ctx.arc(11, -21, 7, 0, Math.PI * 2);
          if (player.tripleTimer > 0) ctx.arc(0, -27, 9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        if (isSpriteReady(shipImg)) ctx.drawImage(shipImg, -30, -30, 60, 60);

        if (player.shield) {
          const sp = 1 + Math.sin(ts / 150) * 0.05;
          ctx.save();
          ctx.scale(sp, sp);
          const sg = ctx.createRadialGradient(0, 0, 18, 0, 0, 34);
          sg.addColorStop(0, 'rgba(56, 189, 248, 0.04)');
          sg.addColorStop(0.75, 'rgba(56, 189, 248, 0.24)');
          sg.addColorStop(1, 'rgba(186, 230, 253, 0.75)');
          ctx.fillStyle = sg;
          ctx.strokeStyle = '#7DD3FC';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, 34, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      juice.renderWorld(ctx);

      if (bossWarnBanner > 0) {
        const alpha = Math.min(1, bossWarnBanner) * (0.65 + 0.35 * Math.sin(ts / 75));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(159, 18, 57, 0.88)';
        ctx.fillRect(0, H * 0.38 - 26, W, 52);
        ctx.strokeStyle = '#FDA4AF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, H * 0.38 - 26);
        ctx.lineTo(W, H * 0.38 - 26);
        ctx.moveTo(0, H * 0.38 + 26);
        ctx.lineTo(W, H * 0.38 + 26);
        ctx.stroke();
        ctx.font = '900 18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FEF08A';
        ctx.fillText(`⚠️ ALIEN-BOSS WELLE ${wave}!`, W / 2, H * 0.38);
        ctx.restore();
      }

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

  const novaReady = hud.novaPct >= 100;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', alignItems: 'center', width: '100%' }}>
      {/* Live HUD Bar */}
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
          border: '1.5px solid rgba(56, 189, 248, 0.45)',
          color: '#FFFFFF',
          fontSize: '12.5px',
          fontWeight: 900,
        }}
      >
        <span style={{ color: '#FEF08A', fontVariantNumeric: 'tabular-nums' }}>
          ⭐ {hud.score.toLocaleString('de-DE')}
          {hud.combo > 1 && <span style={{ marginLeft: 5, color: '#38BDF8' }}>×{hud.combo}</span>}
        </span>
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

      {/* Boss HP or Active Power-Ups Bar */}
      {(hud.bossHpPct > 0 || hud.tripleSec > 0 || hud.hyperSec > 0 || hud.missileSec > 0 || hud.magnetSec > 0 || hud.slowSec > 0 || hud.droneSec > 0) && (
        <div style={{ width: '100%', maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          {hud.bossHpPct > 0 && (
            <div style={{ padding: '0.38rem 0.68rem', borderRadius: '12px', background: 'rgba(159, 18, 57, 0.42)', border: '1.5px solid #FB7185' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', fontWeight: 900, color: '#FECDD3', marginBottom: '3px' }}>
                <span>👾 ALIEN-MUTTERSCHIFF</span>
                <span>{hud.bossHpPct}%</span>
              </div>
              <div style={{ height: '8px', borderRadius: '999px', background: 'rgba(0,0,0,0.45)', overflow: 'hidden' }}>
                <div style={{ width: `${hud.bossHpPct}%`, height: '100%', background: 'linear-gradient(90deg, #F43F5E, #FACC15)', transition: 'width 90ms linear' }} />
              </div>
            </div>
          )}
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            {hud.hyperSec > 0 ? (
              <span style={{ padding: '2px 9px', borderRadius: 99, background: 'rgba(249,115,22,0.3)', border: '1px solid rgba(251,146,60,0.75)', color: '#FEF08A', fontSize: '11px', fontWeight: 900 }}>🔥 5× Hyper {hud.hyperSec}s</span>
            ) : hud.tripleSec > 0 ? (
              <span style={{ padding: '2px 9px', borderRadius: 99, background: 'rgba(250,204,21,0.24)', border: '1px solid rgba(250,204,21,0.5)', color: '#FEF08A', fontSize: '11px', fontWeight: 900 }}>⚡ Dreifach {hud.tripleSec}s</span>
            ) : null}
            {hud.missileSec > 0 && <span style={{ padding: '2px 9px', borderRadius: 99, background: 'rgba(251,146,60,0.26)', border: '1px solid rgba(251,146,60,0.6)', color: '#FDBA74', fontSize: '11px', fontWeight: 900 }}>🚀 Raketen {hud.missileSec}s</span>}
            {hud.droneSec > 0 && <span style={{ padding: '2px 9px', borderRadius: 99, background: 'rgba(52,211,153,0.24)', border: '1px solid rgba(52,211,153,0.5)', color: '#A7F3D0', fontSize: '11px', fontWeight: 900 }}>🤖 Drohnen {hud.droneSec}s</span>}
            {hud.magnetSec > 0 && <span style={{ padding: '2px 9px', borderRadius: 99, background: 'rgba(236,72,153,0.24)', border: '1px solid rgba(236,72,153,0.5)', color: '#F9A8D4', fontSize: '11px', fontWeight: 900 }}>🧲 Magnet {hud.magnetSec}s</span>}
            {hud.slowSec > 0 && <span style={{ padding: '2px 9px', borderRadius: 99, background: 'rgba(56,189,248,0.24)', border: '1px solid rgba(56,189,248,0.5)', color: '#BAE6FD', fontSize: '11px', fontWeight: 900 }}>❄️ Zeitlupe {hud.slowSec}s</span>}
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
            border: '2px solid rgba(56, 189, 248, 0.55)',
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
              background: 'rgba(5, 8, 25, 0.82)',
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

      {/* Chargeable NOVA-SCHOCKWELLE Ultimate Bar / Button */}
      <button
        type="button"
        disabled={!novaReady}
        onClick={() => triggerNovaRef.current?.()}
        style={{
          width: '100%',
          maxWidth: '420px',
          height: '44px',
          borderRadius: '15px',
          position: 'relative',
          overflow: 'hidden',
          border: novaReady ? '2px solid #FEF08A' : '1.5px solid rgba(56, 189, 248, 0.35)',
          background: 'rgba(15, 23, 42, 0.88)',
          color: novaReady ? '#451A03' : '#BAE6FD',
          fontSize: '13px',
          fontWeight: 900,
          fontFamily: 'inherit',
          cursor: novaReady ? 'pointer' : 'default',
          boxShadow: novaReady ? '0 4px 0 #A16207, 0 0 22px rgba(250, 204, 21, 0.55)' : 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.4rem',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: `${hud.novaPct}%`,
            background: novaReady
              ? 'linear-gradient(90deg, #FACC15, #F97316, #FACC15)'
              : 'linear-gradient(90deg, rgba(56, 189, 248, 0.35), rgba(168, 85, 247, 0.45))',
            transition: 'width 120ms linear',
          }}
        />
        <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <Sparkles size={15} />
          {novaReady ? '💥 NOVA-SCHOCKWELLE ZÜNDEN! (Leertaste)' : `⚡ Nova-Energie lädt… ${hud.novaPct}%`}
        </span>
      </button>
    </div>
  );
};
