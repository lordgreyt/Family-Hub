/**
 * Synthetische Retro-Modern Arcade-Soundeffekte via Web Audio API.
 * Null externe Dateien, 0 ms Latenz, teilt sich den Mute-Status mit vocabSounds.
 */
import { isVocabSfxMuted } from '../../pages/vocabSounds';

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

export function sfxStart() {
  playTone(392, 0.09, 'triangle', 0.15, undefined, 0);
  playTone(523.25, 0.09, 'triangle', 0.15, undefined, 0.07);
  playTone(659.25, 0.14, 'triangle', 0.17, undefined, 0.14);
}

export function sfxLaser() {
  playTone(880, 0.07, 'sawtooth', 0.06, 260);
}

export function sfxExplosion(big = false) {
  playTone(big ? 140 : 190, big ? 0.32 : 0.16, 'sawtooth', big ? 0.18 : 0.11, 35);
  playTone(big ? 95 : 130, big ? 0.28 : 0.12, 'square', big ? 0.12 : 0.07, 28, 0.03);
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
  const f = Math.min(1200, 620 + combo * 55);
  playTone(f, 0.07, 'sine', 0.13, f * 1.25);
  playTone(f * 1.35, 0.1, 'triangle', 0.12, undefined, 0.05);
}

export function sfxZap() {
  playTone(1200, 0.08, 'sawtooth', 0.08, 420);
  playTone(900, 0.06, 'square', 0.06, 300, 0.03);
}

export function sfxFreeze() {
  playTone(1100, 0.12, 'sine', 0.09, 1500);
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
