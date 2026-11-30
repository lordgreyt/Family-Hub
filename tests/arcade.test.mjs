import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_GAMIFICATION_SETTINGS,
  createExchangeRequest,
  normalizeGamificationSettings,
  normalizeGamificationState,
  spendDiamondsForArcadeRound,
} from '../src/pages/vocabGamification.ts';
import {
  ARCADE_GAMES,
  createEmptyArcadeStore,
  getArcadeLeaderboard,
  normalizeArcadeStore,
  recordArcadeScoreInStore,
} from '../src/components/Arcade/arcadeTypes.ts';
import {
  DIFFICULTIES,
  THRONE_MAPS,
  buildSmoothPath,
  getWaveSpec,
} from '../src/components/Arcade/games/throneMaps.ts';

test('arcadeRoundCost defaults to 3 and clamps cleanly to 0..50', () => {
  assert.equal(DEFAULT_GAMIFICATION_SETTINGS.arcadeRoundCost, 3);
  assert.equal(normalizeGamificationSettings({}).arcadeRoundCost, 3);
  assert.equal(normalizeGamificationSettings({ arcadeRoundCost: 0 }).arcadeRoundCost, 0);
  assert.equal(normalizeGamificationSettings({ arcadeRoundCost: -5 }).arcadeRoundCost, 0);
  assert.equal(normalizeGamificationSettings({ arcadeRoundCost: 12 }).arcadeRoundCost, 12);
  assert.equal(normalizeGamificationSettings({ arcadeRoundCost: 999 }).arcadeRoundCost, 50);
});

test('spendDiamondsForArcadeRound deducts diamonds, logs history, and blocks double-spending reserved diamonds', () => {
  let state = normalizeGamificationState({
    settings: { ...DEFAULT_GAMIFICATION_SETTINGS, arcadeRoundCost: 3 },
    profilesByUser: {
      Leon: {
        userId: 'Leon',
        diamonds: 10,
        lifetimeDiamonds: 10,
      },
    },
  });

  // First round costs 3 diamonds -> 7 left
  const first = spendDiamondsForArcadeRound({
    state,
    userId: 'Leon',
    gameTitle: 'Astro-Blaster Deluxe',
    now: new Date('2026-11-29T12:00:00Z'),
  });
  assert.equal(first.spent, 3);
  assert.equal(first.state.profilesByUser.Leon.diamonds, 7);
  assert.equal(first.state.profilesByUser.Leon.history[0].kind, 'arcade');
  assert.equal(first.state.profilesByUser.Leon.history[0].delta, -3);
  assert.match(first.state.profilesByUser.Leon.history[0].reason, /Astro-Blaster Deluxe/);

  // Reserve 6 diamonds for a parent exchange request -> only 1 free diamond left
  const reqRes = createExchangeRequest({
    state: first.state,
    userId: 'Leon',
    userName: 'Leon',
    diamonds: 6,
    rewardLabel: '15 Min Extra-Spielzeit',
  });
  state = reqRes.state;

  // Trying to spend 3 diamonds for another round must fail because 6 are reserved
  assert.throws(
    () =>
      spendDiamondsForArcadeRound({
        state,
        userId: 'Leon',
        gameTitle: 'Sky-Hopper Deluxe',
      }),
    /freie Diamanten/
  );

  // User with 0 diamonds gets clear insufficient-diamonds error
  assert.throws(
    () =>
      spendDiamondsForArcadeRound({
        state,
        userId: 'Mia',
        gameTitle: 'Neon-Brick-Breaker',
      }),
    /brauchst noch 3 Diamanten/
  );

  // Adults ALWAYS play for free even with 0 diamonds when round cost > 0
  const adultRes = spendDiamondsForArcadeRound({
    state,
    userId: 'Falko',
    gameTitle: 'Thron-Verteidiger',
    isAdult: true,
  });
  assert.equal(adultRes.spent, 0);
  assert.equal(adultRes.state.profilesByUser.Falko, undefined);

  // Free play mode (arcadeRoundCost = 0) works even with 0 free diamonds
  const freeState = {
    ...state,
    settings: { ...state.settings, arcadeRoundCost: 0 },
  };
  const freeRes = spendDiamondsForArcadeRound({
    state: freeState,
    userId: 'Leon',
    gameTitle: 'Kristall-Snake Deluxe',
  });
  assert.equal(freeRes.spent, 0);
  assert.equal(freeRes.state.profilesByUser.Leon.diamonds, 7);
});

test('arcade store tracks all 5 games, personal bests, family records, and sorted leaderboards', () => {
  assert.equal(ARCADE_GAMES.length, 5);
  let store = createEmptyArcadeStore();

  // First score ever -> both personal best and family record
  const r1 = recordArcadeScoreInStore({
    store,
    gameId: 'astro',
    userId: 'Leon',
    score: 1250,
    now: 1000,
  });
  assert.equal(r1.isPersonalBest, true);
  assert.equal(r1.isFamilyRecord, true);
  assert.equal(r1.bestScore, 1250);
  store = r1.store;

  // Lower score from Leon -> not personal best, not family record, gamesPlayed increments
  const r2 = recordArcadeScoreInStore({
    store,
    gameId: 'astro',
    userId: 'Leon',
    score: 900,
    now: 2000,
  });
  assert.equal(r2.isPersonalBest, false);
  assert.equal(r2.isFamilyRecord, false);
  assert.equal(r2.bestScore, 1250);
  assert.equal(r2.store.scoresByGame.astro.Leon.gamesPlayed, 2);
  store = r2.store;

  // Sibling Mia beats Leon's score -> both personal best and new family record
  const r3 = recordArcadeScoreInStore({
    store,
    gameId: 'astro',
    userId: 'Mia',
    score: 2100,
    now: 3000,
  });
  assert.equal(r3.isPersonalBest, true);
  assert.equal(r3.isFamilyRecord, true);
  store = r3.store;

  // Parent Falko gets 1500 -> personal best, NOT family record
  const r4 = recordArcadeScoreInStore({
    store,
    gameId: 'astro',
    userId: 'Falko',
    score: 1500,
    now: 4000,
  });
  assert.equal(r4.isPersonalBest, true);
  assert.equal(r4.isFamilyRecord, false);
  store = r4.store;

  const board = getArcadeLeaderboard(store, 'astro');
  assert.deepEqual(
    board.map(e => [e.userId, e.bestScore]),
    [
      ['Mia', 2100],
      ['Falko', 1500],
      ['Leon', 1250],
    ]
  );

  // Normalization handles corrupt/null data safely
  const safe = normalizeArcadeStore(null);
  assert.deepEqual(getArcadeLeaderboard(safe, 'snake'), []);
});

test('Throne Defender maps, difficulties, smooth path, 12 hard waves & endless waves work cleanly', () => {
  assert.ok(THRONE_MAPS.emerald.buildSpots.length >= 10);
  assert.ok(THRONE_MAPS.volcano.buildSpots.length >= 10);
  assert.equal(THRONE_MAPS.emerald.bridges.length, 4);
  assert.equal(THRONE_MAPS.volcano.bridges.length, 4);
  assert.ok(DIFFICULTIES.nightmare.hpMult > DIFFICULTIES.hard.hpMult);
  assert.ok(DIFFICULTIES.hard.hpMult > DIFFICULTIES.normal.hpMult);

  const smooth = buildSmoothPath(THRONE_MAPS.emerald.rawWaypoints);
  assert.ok(smooth.length > THRONE_MAPS.emerald.rawWaypoints.length * 3);

  // Wave 12 finale has 3 dragons; Endless wave 15 scales beyond 12 cleanly
  const w12 = getWaveSpec(12);
  assert.equal(w12.isBossWave, true);
  assert.equal(w12.queue.filter(k => k === 'dragon').length, 3);
  const w15 = getWaveSpec(15);
  assert.equal(w15.isBossWave, true);
  assert.ok(w15.queue.length >= 25);
});
