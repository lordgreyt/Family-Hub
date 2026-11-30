import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_GAMIFICATION_SETTINGS,
  VOCAB_POOL_ID,
  createEmptyChildProfile,
  recordGamificationAnswer,
  resolveExchangeRequest,
} from '../src/pages/vocabGamification.ts';
import {
  ARCADE_STORE_KEY,
  SPELLING_STORE_KEY,
  VOCAB_GAMIFICATION_KEY,
  isSafeRtdbKeySegment,
  mergeVocabularySnapshots,
  sanitizeFirebaseValue,
} from '../src/services/vocabSync.ts';

const FIXED_NOW = new Date('2026-11-30T15:00:00+01:00');

function makeProfileAt(userId, blockCount, totalAnswers = blockCount, diamonds = 40) {
  const base = createEmptyChildProfile(userId, FIXED_NOW);
  return {
    ...base,
    diamonds,
    lifetimeDiamonds: diamonds,
    totalAnswers,
    totalCorrect: totalAnswers,
    blockCount,
    blockCorrect: blockCount,
    todayCount: blockCount,
  };
}

test('anti-regression: stale remote snapshot (36/50) NEVER rolls back local spelling progress (37/50)', () => {
  const before = makeProfileAt('Lennart', 36, 136, 25);
  const afterOne = recordGamificationAnswer({
    profile: before,
    settings: DEFAULT_GAMIFICATION_SETTINGS,
    entryId: 'spell_doppel_01',
    correct: true,
    wasHardOrNew: true,
    mode: 'choice',
    now: FIXED_NOW,
  }).profile;

  assert.equal(afterOne.blockCount, 37);
  assert.equal(afterOne.totalAnswers, 137);

  const localRaw = {
    [VOCAB_GAMIFICATION_KEY]: {
      settings: DEFAULT_GAMIFICATION_SETTINGS,
      profilesByUser: { Lennart: afterOne },
      exchangeRequests: [],
    },
    [SPELLING_STORE_KEY]: {
      progressByUser: {
        Lennart: {
          doppel_01: { correctCount: 1, wrongCount: 0, streak: 1, lastReviewedAt: 2000, nextReviewAt: 9000 },
        },
      },
      customWords: [],
    },
  };

  // Veralteter Cloud-Snapshot (z. B. anderes Gerät schrieb Spielhalle-Highscore mit altem Stand 36)
  const staleRemoteRaw = {
    [VOCAB_GAMIFICATION_KEY]: {
      settings: DEFAULT_GAMIFICATION_SETTINGS,
      profilesByUser: { Lennart: before },
      exchangeRequests: [],
    },
    [SPELLING_STORE_KEY]: {
      progressByUser: { Lennart: {} },
      customWords: [],
    },
    [ARCADE_STORE_KEY]: {
      scoresByGame: {
        defender: {
          Falko: { bestScore: 4200, lastScore: 4200, gamesPlayed: 1, updatedAt: 2500 },
        },
      },
    },
  };

  const { merged, reconcilePatch } = mergeVocabularySnapshots(localRaw, staleRemoteRaw, FIXED_NOW);

  // Lennarts Fortschritt bleibt bei 37/50 und springt NICHT auf 36 zurück!
  const mergedLennart = merged[VOCAB_GAMIFICATION_KEY].profilesByUser.Lennart;
  assert.equal(mergedLennart.blockCount, 37);
  assert.equal(mergedLennart.totalAnswers, 137);
  assert.equal(merged[SPELLING_STORE_KEY].progressByUser.Lennart.doppel_01.correctCount, 1);

  // Gleichzeitig bleibt Falkos neuer Arcade-Highscore aus dem Remote-Snapshot erhalten!
  assert.equal(merged[ARCADE_STORE_KEY].scoresByGame.defender.Falko.bestScore, 4200);

  // Reconcile-Patch enthält NUR gezielte Sub-Pfade (kein Überschreiben von __arcade_v1 oder settings!)
  assert.ok(reconcilePatch[`${VOCAB_GAMIFICATION_KEY}/profilesByUser/Lennart`]);
  assert.ok(reconcilePatch[`${SPELLING_STORE_KEY}/progressByUser/Lennart/doppel_01`]);
  assert.equal(reconcilePatch[VOCAB_GAMIFICATION_KEY], undefined);
  assert.equal(reconcilePatch[ARCADE_STORE_KEY], undefined);
});

test('anti-regression: rapid multi-answer burst (36 -> 39) ignores intermediate stale snapshot (37)', () => {
  let profile = makeProfileAt('Lennart', 36, 136, 10);
  const snapshots = [];
  for (let i = 1; i <= 3; i++) {
    profile = recordGamificationAnswer({
      profile,
      settings: DEFAULT_GAMIFICATION_SETTINGS,
      entryId: `spell_ie_0${i}`,
      correct: i !== 2,
      mode: 'choice',
      now: FIXED_NOW,
    }).profile;
    snapshots.push(profile);
  }

  assert.equal(snapshots[0].blockCount, 37);
  assert.equal(snapshots[2].blockCount, 39);

  const localRaw = {
    [VOCAB_GAMIFICATION_KEY]: {
      settings: DEFAULT_GAMIFICATION_SETTINGS,
      profilesByUser: { Lennart: snapshots[2] },
      exchangeRequests: [],
    },
  };
  const delayedRemoteRaw = {
    [VOCAB_GAMIFICATION_KEY]: {
      settings: DEFAULT_GAMIFICATION_SETTINGS,
      profilesByUser: { Lennart: snapshots[0] },
      exchangeRequests: [],
    },
  };

  const { merged, reconcilePatch } = mergeVocabularySnapshots(localRaw, delayedRemoteRaw, FIXED_NOW);
  assert.equal(merged[VOCAB_GAMIFICATION_KEY].profilesByUser.Lennart.blockCount, 39);
  assert.equal(merged[VOCAB_GAMIFICATION_KEY].profilesByUser.Lennart.totalAnswers, 139);
  assert.equal(reconcilePatch[`${VOCAB_GAMIFICATION_KEY}/profilesByUser/Lennart`].blockCount, 39);
});

test('anti-regression: completing a 50-word chest (49 -> 0 + pending chest) is not reverted by stale 49', () => {
  const at49 = makeProfileAt('Lennart', 49, 149, 15);
  const outcome = recordGamificationAnswer({
    profile: at49,
    settings: DEFAULT_GAMIFICATION_SETTINGS,
    entryId: 'spell_satz_01',
    correct: true,
    mode: 'choice',
    now: FIXED_NOW,
  });

  assert.equal(outcome.profile.blockCount, 0);
  assert.equal(outcome.profile.pendingChests.length, 1);
  assert.equal(outcome.profile.totalAnswers, 150);

  const { merged, reconcilePatch } = mergeVocabularySnapshots(
    {
      [VOCAB_GAMIFICATION_KEY]: {
        settings: DEFAULT_GAMIFICATION_SETTINGS,
        profilesByUser: { Lennart: outcome.profile },
        exchangeRequests: [],
      },
    },
    {
      [VOCAB_GAMIFICATION_KEY]: {
        settings: DEFAULT_GAMIFICATION_SETTINGS,
        profilesByUser: { Lennart: at49 },
        exchangeRequests: [],
      },
    },
    FIXED_NOW
  );

  const p = merged[VOCAB_GAMIFICATION_KEY].profilesByUser.Lennart;
  assert.equal(p.totalAnswers, 150);
  assert.equal(p.blockCount, 0);
  assert.equal(p.pendingChests.length, 1);
  assert.ok(reconcilePatch[`${VOCAB_GAMIFICATION_KEY}/profilesByUser/Lennart`]);
});

test('cross-device sync: legitimately newer remote progress (36 -> 38) is accepted with zero reconcile writes', () => {
  const local36 = makeProfileAt('Lennart', 36, 136, 20);
  const remote38 = makeProfileAt('Lennart', 38, 138, 20);

  const { merged, reconcilePatch } = mergeVocabularySnapshots(
    {
      [VOCAB_GAMIFICATION_KEY]: {
        settings: DEFAULT_GAMIFICATION_SETTINGS,
        profilesByUser: { Lennart: local36 },
        exchangeRequests: [],
      },
    },
    {
      [VOCAB_GAMIFICATION_KEY]: {
        settings: DEFAULT_GAMIFICATION_SETTINGS,
        profilesByUser: { Lennart: remote38 },
        exchangeRequests: [],
      },
    },
    FIXED_NOW
  );

  assert.equal(merged[VOCAB_GAMIFICATION_KEY].profilesByUser.Lennart.blockCount, 38);
  assert.equal(merged[VOCAB_GAMIFICATION_KEY].profilesByUser.Lennart.totalAnswers, 138);
  assert.deepEqual(reconcilePatch, {});
});

test('no spurious reconcile loop when Firebase strips empty arrays and empty objects on equal profiles', () => {
  const localProfile = makeProfileAt('Lennart', 37, 137, 25);
  // Simuliert Firebase RTDB: leere Arrays/Objekte fehlen beim Lesen komplett
  const firebaseStrippedProfile = { ...localProfile };
  delete firebaseStrippedProfile.pendingChests;
  delete firebaseStrippedProfile.badges;
  delete firebaseStrippedProfile.history;
  delete firebaseStrippedProfile.blockWordCounts;
  delete firebaseStrippedProfile.todayUniqueCorrectIds;
  delete firebaseStrippedProfile.claimedDayMilestones;
  delete firebaseStrippedProfile.weekActiveDays;

  const { merged, reconcilePatch } = mergeVocabularySnapshots(
    {
      [VOCAB_GAMIFICATION_KEY]: {
        settings: DEFAULT_GAMIFICATION_SETTINGS,
        profilesByUser: { Lennart: localProfile },
        exchangeRequests: [],
      },
    },
    {
      [VOCAB_GAMIFICATION_KEY]: {
        settings: DEFAULT_GAMIFICATION_SETTINGS,
        profilesByUser: { Lennart: firebaseStrippedProfile },
      },
    },
    FIXED_NOW
  );

  assert.equal(merged[VOCAB_GAMIFICATION_KEY].profilesByUser.Lennart.blockCount, 37);
  assert.deepEqual(reconcilePatch, {});
});

test('concurrent parent diamond exchange approval + child spelling answer preserves BOTH progress and deduction', () => {
  const baseProfile = makeProfileAt('Lennart', 36, 136, 40);
  const pendingReq = {
    id: 'exch_1',
    userId: 'Lennart',
    userName: 'Lennart',
    diamonds: 20,
    rewardLabel: '2,00 €',
    status: 'PENDING',
    createdAt: FIXED_NOW.getTime() - 10_000,
  };

  // Kind beantwortet auf eigenem Handy Aufgabe 37
  const childAfterAnswer = recordGamificationAnswer({
    profile: baseProfile,
    settings: DEFAULT_GAMIFICATION_SETTINGS,
    entryId: 'spell_dehnh_01',
    correct: true,
    mode: 'choice',
    now: FIXED_NOW,
  }).profile;

  // Gleichzeitig genehmigt Elternteil auf Eltern-Handy (mit Stand 36) den 20-Diamanten-Tausch
  const parentApprovedGam = resolveExchangeRequest({
    state: {
      settings: DEFAULT_GAMIFICATION_SETTINGS,
      profilesByUser: { Lennart: baseProfile },
      exchangeRequests: [pendingReq],
    },
    requestId: 'exch_1',
    decision: 'APPROVED',
    resolvedBy: 'Falko',
    now: new Date(FIXED_NOW.getTime() + 1000),
  });

  const { merged, reconcilePatch } = mergeVocabularySnapshots(
    {
      [VOCAB_GAMIFICATION_KEY]: {
        settings: DEFAULT_GAMIFICATION_SETTINGS,
        profilesByUser: { Lennart: childAfterAnswer },
        exchangeRequests: [pendingReq],
      },
    },
    {
      [VOCAB_GAMIFICATION_KEY]: parentApprovedGam,
    },
    FIXED_NOW
  );

  const p = merged[VOCAB_GAMIFICATION_KEY].profilesByUser.Lennart;
  // Fortschritt 37/50 bleibt erhalten!
  assert.equal(p.blockCount, 37);
  assert.equal(p.totalAnswers, 137);
  // UND die 20 eingetauschten Diamanten wurden korrekt abgezogen!
  assert.equal(p.diamonds, 20);
  assert.equal(merged[VOCAB_GAMIFICATION_KEY].exchangeRequests[0].status, 'APPROVED');
  assert.ok(reconcilePatch[`${VOCAB_GAMIFICATION_KEY}/profilesByUser/Lennart`]);
});

test('vocab_pool per-entry progress also resists stale rollback', () => {
  const localRaw = {
    [VOCAB_POOL_ID]: {
      id: VOCAB_POOL_ID,
      title: 'Vokabel-Pool',
      entries: [{ id: 'v1', front: 'dog', back: 'Hund' }],
      progressByUser: {
        Lennart: {
          v1: { correctCount: 3, wrongCount: 1, streak: 2, lastReviewedAt: 5000, nextReviewAt: 9000 },
        },
      },
    },
  };
  const staleRemoteRaw = {
    [VOCAB_POOL_ID]: {
      id: VOCAB_POOL_ID,
      title: 'Vokabel-Pool',
      entries: [{ id: 'v1', front: 'dog', back: 'Hund' }],
      progressByUser: {
        Lennart: {
          v1: { correctCount: 2, wrongCount: 1, streak: 1, lastReviewedAt: 3000, nextReviewAt: 7000 },
        },
      },
    },
  };

  const { merged, reconcilePatch } = mergeVocabularySnapshots(localRaw, staleRemoteRaw, FIXED_NOW);
  assert.equal(merged[VOCAB_POOL_ID].progressByUser.Lennart.v1.correctCount, 3);
  assert.equal(reconcilePatch[`${VOCAB_POOL_ID}/progressByUser/Lennart/v1`].correctCount, 3);
});

test('sanitizeFirebaseValue strips undefined in objects/arrays and replaces NaN/Infinity', () => {
  const dirty = {
    a: 1,
    b: undefined,
    c: [1, undefined, Number.NaN, Infinity, { x: undefined, y: 'ok' }],
    d: Number.NEGATIVE_INFINITY,
  };
  const clean = sanitizeFirebaseValue(dirty);
  assert.deepEqual(clean, {
    a: 1,
    c: [1, 0, 0, { y: 'ok' }],
    d: 0,
  });
});

test('isSafeRtdbKeySegment accepts valid user/task IDs and rejects forbidden RTDB key chars', () => {
  assert.equal(isSafeRtdbKeySegment('Lennart'), true);
  assert.equal(isSafeRtdbKeySegment('doppel_01'), true);
  assert.equal(isSafeRtdbKeySegment('custom_abc123_xy'), true);
  assert.equal(isSafeRtdbKeySegment(''), false);
  assert.equal(isSafeRtdbKeySegment('bad.key'), false);
  assert.equal(isSafeRtdbKeySegment('bad/key'), false);
  assert.equal(isSafeRtdbKeySegment('bad#key'), false);
  assert.equal(isSafeRtdbKeySegment('bad$key'), false);
  assert.equal(isSafeRtdbKeySegment('bad[0]'), false);
});
