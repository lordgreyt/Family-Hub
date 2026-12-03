/**
 * Synthetische Retro-Modern Arcade-Soundeffekte + dynamische Spiel-Musik via Web Audio API.
 * Null externe Dateien, 0 ms Latenz, teilt sich den Mute-Status mit vocabSounds.
 */
import { isVocabSfxMuted } from '../../pages/vocabSounds';
import type { ArcadeGameId } from './arcadeTypes';

const MUSIC_MUTE_STORAGE = 'family_hub_arcade_music_muted';

let arcadeCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined' || isVocabSfxMuted()) return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!arcadeCtx) arcadeCtx = new Ctor();
    if (arcadeCtx.state === 'suspended') void arcadeCtx.resume();
    return arcadeCtx;
  } catch {
    return null;
  }
}

export function isArcadeMusicMuted(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(MUSIC_MUTE_STORAGE) === '1';
  } catch {
    return false;
  }
}

export function setArcadeMusicMuted(muted: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MUSIC_MUTE_STORAGE, muted ? '1' : '0');
    }
  } catch { /* ignore */ }
  if (muted) stopArcadeMusic();
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  volume = 0.14,
  endFreq?: number,
  delay = 0
) {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  } catch { /* ignore */ }
}

/* ==================== SFX ==================== */

export function sfxStart() {
  playTone(392, 0.09, 'triangle', 0.15, undefined, 0);
  playTone(523.25, 0.09, 'triangle', 0.15, undefined, 0.07);
  playTone(659.25, 0.14, 'triangle', 0.17, undefined, 0.14);
}

export function sfxLaser() {
  playTone(880, 0.065, 'sawtooth', 0.055, 250);
}

export function sfxStarShot() {
  playTone(740, 0.09, 'sine', 0.1, 1380);
  playTone(1046, 0.08, 'triangle', 0.07, 1560, 0.03);
}

export function sfxExplosion(big = false) {
  playTone(big ? 140 : 195, big ? 0.36 : 0.16, 'sawtooth', big ? 0.18 : 0.11, 32);
  playTone(big ? 92 : 130, big ? 0.3 : 0.12, 'square', big ? 0.12 : 0.07, 26, 0.03);
}

export function sfxNovaBlast() {
  playTone(220, 0.48, 'sawtooth', 0.18, 42, 0);
  playTone(880, 0.32, 'sine', 0.14, 180, 0.04);
  playTone(1320, 0.25, 'triangle', 0.11, 440, 0.08);
}

export function sfxMeteorStrike() {
  playTone(520, 0.22, 'sawtooth', 0.13, 120, 0);
  playTone(130, 0.42, 'sawtooth', 0.2, 28, 0.16);
  playTone(90, 0.36, 'square', 0.14, 24, 0.19);
}

export function sfxIceNova() {
  playTone(1480, 0.18, 'sine', 0.13, 660, 0);
  playTone(1100, 0.28, 'triangle', 0.12, 1760, 0.06);
  playTone(880, 0.35, 'sine', 0.1, 440, 0.14);
}

export function sfxHeal() {
  playTone(523.25, 0.1, 'sine', 0.08, 659.25, 0);
  playTone(659.25, 0.12, 'sine', 0.07, 783.99, 0.07);
}

export function sfxCannon() {
  playTone(170, 0.18, 'sawtooth', 0.15, 45, 0);
  playTone(110, 0.15, 'square', 0.1, 34, 0.02);
}

export function sfxPortal() {
  playTone(440, 0.12, 'sine', 0.13, 980, 0);
  playTone(660, 0.14, 'triangle', 0.11, 1320, 0.06);
}

export function sfxFever() {
  const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66, 1567.98];
  notes.forEach((n, i) => playTone(n, 0.12, 'triangle', 0.13, undefined, i * 0.055));
}

export function sfxPowerup() {
  playTone(523.25, 0.08, 'sine', 0.14, undefined, 0);
  playTone(659.25, 0.08, 'sine', 0.14, undefined, 0.06);
  playTone(783.99, 0.09, 'sine', 0.15, undefined, 0.12);
  playTone(1046.5, 0.18, 'triangle', 0.16, undefined, 0.18);
}

export function sfxBounce(pitch = 1) {
  playTone(320 * pitch, 0.06, 'triangle', 0.12, 460 * pitch);
}

export function sfxJump(superJump = false) {
  playTone(superJump ? 320 : 240, superJump ? 0.22 : 0.12, 'sine', 0.14, superJump ? 980 : 560);
}

export function sfxCoin(combo = 1) {
  const f = Math.min(1260, 620 + combo * 60);
  playTone(f, 0.07, 'sine', 0.13, f * 1.25);
  playTone(f * 1.35, 0.1, 'triangle', 0.12, undefined, 0.05);
}

export function sfxZap() {
  playTone(1240, 0.08, 'sawtooth', 0.08, 420);
  playTone(900, 0.06, 'square', 0.06, 300, 0.03);
}

export function sfxFreeze() {
  playTone(1120, 0.12, 'sine', 0.09, 1560);
}

export function sfxHit() {
  playTone(180, 0.16, 'sawtooth', 0.16, 70);
}

export function sfxGameOver() {
  playTone(392, 0.15, 'triangle', 0.14, 349, 0);
  playTone(330, 0.16, 'triangle', 0.14, 293, 0.15);
  playTone(261.63, 0.32, 'sawtooth', 0.12, 165, 0.31);
}

export function sfxNewRecord() {
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((n, idx) => {
    playTone(n, idx === notes.length - 1 ? 0.36 : 0.11, 'triangle', 0.16, undefined, idx * 0.08);
  });
}

export function sfxBossWarn() {
  playTone(220, 0.18, 'sawtooth', 0.13, 165, 0);
  playTone(220, 0.18, 'sawtooth', 0.13, 165, 0.22);
  playTone(260, 0.28, 'sawtooth', 0.15, 130, 0.44);
}

export function sfxLevelUp() {
  const notes = [440, 554.37, 659.25, 880];
  notes.forEach((n, idx) => {
    playTone(n, idx === 3 ? 0.28 : 0.09, 'triangle', 0.15, undefined, idx * 0.07);
  });
}

export function sfxShieldBreak() {
  playTone(980, 0.12, 'sine', 0.13, 420, 0);
  playTone(620, 0.18, 'triangle', 0.11, 210, 0.06);
}

export function sfxKnightHorn() {
  playTone(293.66, 0.13, 'sawtooth', 0.08, undefined, 0);
  playTone(440, 0.14, 'triangle', 0.14, undefined, 0.08);
  playTone(587.33, 0.24, 'triangle', 0.16, undefined, 0.17);
}

export function sfxSwordSlash() {
  playTone(920, 0.055, 'sawtooth', 0.05, 340, 0);
  playTone(1380, 0.045, 'triangle', 0.045, 760, 0.015);
}

/* ==================== SUBTLE CHILL-ARCADE SYNTH MUSIC ENGINE ==================== */

interface MusicTheme {
  tempoMs: number;
  bass: number[];
  lead: number[];
  leadWave: OscillatorType;
}

const MUSIC_THEMES: Record<ArcadeGameId, MusicTheme> = {
  // Heroic Space Synthwave (A minor / C major)
  astro: {
    tempoMs: 175,
    bass: [110, 110, 146.83, 146.83, 130.81, 130.81, 164.81, 146.83],
    lead: [440, 0, 523.25, 659.25, 587.33, 0, 523.25, 440, 392, 0, 440, 523.25, 659.25, 783.99, 659.25, 0],
    leadWave: 'triangle',
  },
  // Bouncy Happy Sky Chiptune (C major pentatonic)
  hopper: {
    tempoMs: 185,
    bass: [130.81, 164.81, 196, 164.81, 174.61, 220, 196, 146.83],
    lead: [523.25, 659.25, 783.99, 0, 880, 783.99, 659.25, 0, 587.33, 659.25, 783.99, 1046.5, 880, 0, 783.99, 0],
    leadWave: 'sine',
  },
  // Driving Neon Synthwave (D minor)
  breaker: {
    tempoMs: 165,
    bass: [146.83, 146.83, 174.61, 174.61, 130.81, 130.81, 110, 130.81],
    lead: [587.33, 0, 698.46, 880, 0, 783.99, 698.46, 587.33, 523.25, 0, 659.25, 783.99, 659.25, 587.33, 523.25, 0],
    leadWave: 'triangle',
  },
  // Epic Medieval Fantasy Adventure (E minor)
  defender: {
    tempoMs: 215,
    bass: [164.81, 164.81, 196, 146.83, 130.81, 130.81, 146.83, 123.47],
    lead: [329.63, 392, 493.88, 659.25, 587.33, 493.88, 392, 0, 523.25, 493.88, 392, 440, 493.88, 0, 329.63, 0],
    leadWave: 'triangle',
  },
  // Groovy Crystal Neon Pulse (G minor)
  snake: {
    tempoMs: 180,
    bass: [98, 98, 116.54, 130.81, 146.83, 130.81, 116.54, 110],
    lead: [392, 0, 466.16, 587.33, 523.25, 0, 466.16, 392, 587.33, 698.46, 587.33, 0, 523.25, 466.16, 392, 0],
    leadWave: 'sine',
  },
};

let musicTimer: number | null = null;
let musicStep = 0;

export function startArcadeMusic(gameId: ArcadeGameId): void {
  stopArcadeMusic();
  if (typeof window === 'undefined' || isVocabSfxMuted() || isArcadeMusicMuted()) return;
  const theme = MUSIC_THEMES[gameId];
  musicStep = 0;

  musicTimer = window.setInterval(() => {
    if (isVocabSfxMuted() || isArcadeMusicMuted()) {
      stopArcadeMusic();
      return;
    }
    const ctx = getCtx();
    if (!ctx || ctx.state !== 'running') return;

    const leadFreq = theme.lead[musicStep % theme.lead.length];
    const bassFreq = theme.bass[Math.floor(musicStep / 2) % theme.bass.length];

    if (musicStep % 2 === 0 && bassFreq > 0) {
      playTone(bassFreq, 0.24, 'triangle', 0.032);
    }
    if (leadFreq > 0) {
      playTone(leadFreq, 0.14, theme.leadWave, 0.024);
    }
    musicStep += 1;
  }, theme.tempoMs);
}

export function stopArcadeMusic(): void {
  if (musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
}
