import type { VocabularyProgress, VocabularySet } from './mockDb';
import {
  VOCAB_POOL_ID,
  normalizeChildProfile,
  normalizeGamificationSettings,
  normalizeGamificationState,
  type VocabChildGamification,
  type VocabDiamondExchangeRequest,
  type VocabDiamondHistoryItem,
  type VocabGamificationState,
} from '../pages/vocabGamification.ts';
import {
  normalizeSpellingStore,
  type SpellingStoreState,
} from '../pages/spellingEngine.ts';
import {
  normalizeArcadeStore,
  type ArcadeGameId,
  type ArcadeScoreEntry,
  type ArcadeStoreState,
} from '../components/Arcade/arcadeTypes.ts';

export const VOCAB_GAMIFICATION_KEY = '__gamification';
export const SPELLING_STORE_KEY = '__spelling_v1';
export const ARCADE_STORE_KEY = '__arcade_v1';

const FORBIDDEN_RTDB_KEY_RE = /[.#$[\]/\x00-\x1F\x7F]/;
const ARCADE_GAME_IDS: ArcadeGameId[] = ['astro', 'hopper', 'breaker', 'defender', 'snake'];

/** Prüft, ob ein Key-Segment sicher als direkter Firebase-RTDB-Pfadbestandteil nutzbar ist. */
export function isSafeRtdbKeySegment(segment: string): boolean {
  return typeof segment === 'string' && segment.length > 0 && !FORBIDDEN_RTDB_KEY_RE.test(segment);
}

/**
 * Bereinigt Werte rekursiv für Firebase RTDB:
 * - entfernt `undefined`-Properties in Objekten
 * - entfernt `undefined`-Slots in Arrays
 * - wandelt nicht-finite Zahlen (`NaN`, `Infinity`) in `0` um
 */
export function sanitizeFirebaseValue<T>(value: T): T {
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter(item => item !== undefined)
      .map(item => sanitizeFirebaseValue(item)) as T;
  }
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        result[k] = sanitizeFirebaseValue(v);
      }
    }
    return result as T;
  }
  return value;
}

/** Normalisiert den Rohwert unter `family_hub_vocabulary` (Objekt oder Legacy-Array) in eine flache Kopie. */
export function normalizeVocabularyRaw(data: unknown): Record<string, unknown> {
  if (Array.isArray(data)) {
    return Object.fromEntries(
      data
        .filter((item): item is VocabularySet => Boolean(item && typeof item === 'object' && typeof (item as VocabularySet).id === 'string'))
        .map(item => [item.id, item])
    );
  }
  if (data && typeof data === 'object') {
    return { ...(data as Record<string, unknown>) };
  }
  return {};
}

function latestHistoryAt(profile: VocabChildGamification): number {
  return profile.history.reduce((max, item) => Math.max(max, Number(item?.at) || 0), 0);
}

function mergeUnseenHistoryDeductions(
  winner: VocabChildGamification,
  loser: VocabChildGamification,
  allowedKinds: ReadonlySet<VocabDiamondHistoryItem['kind']>
): { profile: VocabChildGamification; changed: boolean } {
  if (!loser.history.length) return { profile: winner, changed: false };

  const winnerIds = new Set(winner.history.map(item => item.id));
  const oldestWinnerAt =
    winner.history.length >= 60
      ? winner.history.reduce((min, item) => Math.min(min, Number(item?.at) || Infinity), Infinity)
      : -Infinity;

  const unseen = loser.history.filter(
    item =>
      item &&
      allowedKinds.has(item.kind) &&
      typeof item.id === 'string' &&
      !winnerIds.has(item.id) &&
      (Number(item.at) || 0) > oldestWinnerAt
  );

  if (unseen.length === 0) return { profile: winner, changed: false };

  const deltaSum = unseen.reduce((sum, item) => sum + (Number(item.delta) || 0), 0);
  const mergedHistory = [...unseen, ...winner.history]
    .sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))
    .slice(0, 60);

  return {
    changed: true,
    profile: {
      ...winner,
      diamonds: Math.max(0, winner.diamonds + deltaSum),
      history: mergedHistory,
    },
  };
}

/**
 * Anti-Regression-Merge für das Lern- & Diamantenprofil eines Kindes:
 * Ein veralteter Cloud-Snapshot (z. B. von einem anderen Gerät oder nach einem
 * verzögerten/abgebrochenen Sync) darf `blockCount`, `totalAnswers` oder geöffnete
 * Truhen niemals rückwärts springen lassen (z. B. 37 -> 36).
 * Gleichzeitig werden echte neuere Änderungen vom anderen Gerät (z. B. Eltern-Freigabe
 * eines Diamanten-Tauschs oder Spiel auf einem Zweitgerät) verlustfrei übernommen.
 */
export function mergeVocabProfile(
  userId: string,
  localRaw?: Partial<VocabChildGamification> | null,
  remoteRaw?: Partial<VocabChildGamification> | null,
  now: Date = new Date()
): { profile: VocabChildGamification; localAhead: boolean } {
  if (!localRaw && !remoteRaw) {
    return { profile: normalizeChildProfile(userId, undefined, now), localAhead: false };
  }
  if (!localRaw) {
    return { profile: normalizeChildProfile(userId, remoteRaw, now), localAhead: false };
  }
  const local = normalizeChildProfile(userId, localRaw, now);
  if (!remoteRaw) {
    const hasProgress =
      local.totalAnswers > 0 ||
      local.diamonds > 0 ||
      local.chestsOpened > 0 ||
      local.pendingChests.length > 0 ||
      local.history.length > 0;
    return { profile: local, localAhead: hasProgress };
  }

  const remote = normalizeChildProfile(userId, remoteRaw, now);
  const exchangeKinds = new Set<VocabDiamondHistoryItem['kind']>(['exchange']);
  const spendKinds = new Set<VocabDiamondHistoryItem['kind']>(['exchange', 'arcade']);

  // 1. Eindeutiger Fortschritts-Vergleich über totalAnswers (streng monoton pro Antwort)
  if (local.totalAnswers > remote.totalAnswers) {
    const merged = mergeUnseenHistoryDeductions(local, remote, exchangeKinds);
    return { profile: merged.profile, localAhead: true };
  }
  if (remote.totalAnswers > local.totalAnswers) {
    const merged = mergeUnseenHistoryDeductions(remote, local, spendKinds);
    return { profile: merged.profile, localAhead: merged.changed };
  }

  // 2. Gleiche Anzahl Antworten -> geöffnete Truhen prüfen
  if (local.chestsOpened > remote.chestsOpened) {
    const merged = mergeUnseenHistoryDeductions(local, remote, exchangeKinds);
    return { profile: merged.profile, localAhead: true };
  }
  if (remote.chestsOpened > local.chestsOpened) {
    const merged = mergeUnseenHistoryDeductions(remote, local, spendKinds);
    return { profile: merged.profile, localAhead: merged.changed };
  }

  // 3. Wartende Truhen / Truhen-Block-Fortschritt (darf bei gleichem totalAnswers nicht sinken)
  if (local.pendingChests.length > remote.pendingChests.length) {
    return { profile: local, localAhead: true };
  }
  if (remote.pendingChests.length > local.pendingChests.length) {
    return { profile: remote, localAhead: false };
  }
  if (local.blockCount > remote.blockCount) {
    return { profile: local, localAhead: true };
  }
  if (remote.blockCount > local.blockCount) {
    return { profile: remote, localAhead: false };
  }

  // 4. Jüngstes Diamanten-Verlaufs-Ereignis (z. B. Spielhalle oder Eltern-Tausch)
  const localLatest = latestHistoryAt(local);
  const remoteLatest = latestHistoryAt(remote);
  if (localLatest > remoteLatest) {
    return { profile: local, localAhead: true };
  }
  if (remoteLatest > localLatest) {
    return { profile: remote, localAhead: false };
  }

  // Gleichstand: Remote übernehmen, kein Reconcile-Write nötig
  return { profile: remote, localAhead: false };
}

function mergeProgressEntry(
  local?: VocabularyProgress | null,
  remote?: VocabularyProgress | null
): { entry: VocabularyProgress; localAhead: boolean } | null {
  if (!local && !remote) return null;
  if (!local) return { entry: remote!, localAhead: false };
  if (!remote) return { entry: local, localAhead: true };

  const localAttempts = (Number(local.correctCount) || 0) + (Number(local.wrongCount) || 0);
  const remoteAttempts = (Number(remote.correctCount) || 0) + (Number(remote.wrongCount) || 0);
  if (localAttempts > remoteAttempts) {
    return { entry: local, localAhead: true };
  }
  if (remoteAttempts > localAttempts) {
    return { entry: remote, localAhead: false };
  }

  const localAt = Number(local.lastReviewedAt) || 0;
  const remoteAt = Number(remote.lastReviewedAt) || 0;
  if (localAt > remoteAt) {
    return { entry: local, localAhead: true };
  }
  return { entry: remote, localAhead: false };
}

function mergeProgressByUser(
  localByUser: Record<string, Record<string, VocabularyProgress>> | undefined,
  remoteByUser: Record<string, Record<string, VocabularyProgress>> | undefined,
  pathPrefix: string,
  reconcilePatch: Record<string, unknown>,
  allowReconcile: boolean
): Record<string, Record<string, VocabularyProgress>> {
  const userIds = new Set([
    ...Object.keys(localByUser || {}),
    ...Object.keys(remoteByUser || {}),
  ]);
  const merged: Record<string, Record<string, VocabularyProgress>> = {};

  for (const uid of userIds) {
    const localMap = localByUser?.[uid] || {};
    const remoteMap = remoteByUser?.[uid] || {};
    const itemIds = new Set([...Object.keys(localMap), ...Object.keys(remoteMap)]);
    const userMerged: Record<string, VocabularyProgress> = {};

    for (const itemId of itemIds) {
      const res = mergeProgressEntry(localMap[itemId], remoteMap[itemId]);
      if (!res) continue;
      userMerged[itemId] = res.entry;
      if (allowReconcile && res.localAhead && isSafeRtdbKeySegment(uid) && isSafeRtdbKeySegment(itemId)) {
        reconcilePatch[`${pathPrefix}/${uid}/${itemId}`] = res.entry;
      }
    }

    if (Object.keys(userMerged).length > 0) {
      merged[uid] = userMerged;
    }
  }

  return merged;
}

function mergeExchangeRequests(
  localReqs: VocabDiamondExchangeRequest[],
  remoteReqs: VocabDiamondExchangeRequest[],
  nowMs: number
): { requests: VocabDiamondExchangeRequest[]; localAhead: boolean } {
  const byId = new Map<string, VocabDiamondExchangeRequest>();
  for (const req of remoteReqs) {
    if (req && typeof req.id === 'string') {
      byId.set(req.id, req);
    }
  }

  let localAhead = false;
  const recentWindowMs = 24 * 60 * 60 * 1000;

  for (const req of localReqs) {
    if (!req || typeof req.id !== 'string') continue;
    const remote = byId.get(req.id);
    if (!remote) {
      if (req.status === 'PENDING' && nowMs - (Number(req.createdAt) || 0) < recentWindowMs) {
        byId.set(req.id, req);
        localAhead = true;
      }
      continue;
    }
    // Ein bereits entschiedener Antrag (APPROVED/REJECTED) darf nie wieder auf PENDING zurückfallen
    if (req.status !== 'PENDING' && remote.status === 'PENDING') {
      byId.set(req.id, req);
      localAhead = true;
    }
  }

  const requests = Array.from(byId.values())
    .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
    .slice(0, 120);

  return { requests, localAhead };
}

function mergeArcadeStore(
  localRaw: Partial<ArcadeStoreState> | undefined,
  remoteRaw: Partial<ArcadeStoreState> | undefined,
  reconcilePatch: Record<string, unknown>
): ArcadeStoreState {
  const local = normalizeArcadeStore(localRaw);
  const remote = normalizeArcadeStore(remoteRaw);
  const merged = normalizeArcadeStore(remoteRaw);

  for (const gid of ARCADE_GAME_IDS) {
    const localMap = local.scoresByGame[gid] || {};
    const remoteMap = remote.scoresByGame[gid] || {};
    const userIds = new Set([...Object.keys(localMap), ...Object.keys(remoteMap)]);

    for (const uid of userIds) {
      const l = localMap[uid];
      const r = remoteMap[uid];
      if (!l) continue;
      if (!r) {
        merged.scoresByGame[gid][uid] = l;
        if (isSafeRtdbKeySegment(uid)) {
          reconcilePatch[`${ARCADE_STORE_KEY}/scoresByGame/${gid}/${uid}`] = l;
        }
        continue;
      }
      const bestScore = Math.max(l.bestScore, r.bestScore);
      const gamesPlayed = Math.max(l.gamesPlayed, r.gamesPlayed);
      const updatedAt = Math.max(l.updatedAt, r.updatedAt);
      const lastScore = l.updatedAt > r.updatedAt ? l.lastScore : r.lastScore;
      const entry: ArcadeScoreEntry = { bestScore, lastScore, gamesPlayed, updatedAt };
      merged.scoresByGame[gid][uid] = entry;

      const localAhead =
        l.bestScore > r.bestScore ||
        l.gamesPlayed > r.gamesPlayed ||
        (l.gamesPlayed === r.gamesPlayed && l.updatedAt > r.updatedAt);
      if (localAhead && isSafeRtdbKeySegment(uid)) {
        reconcilePatch[`${ARCADE_STORE_KEY}/scoresByGame/${gid}/${uid}`] = entry;
      }
    }
  }

  return merged;
}

/**
 * Führt einen eingehenden Cloud-Snapshot von `family_hub_vocabulary` verlustfrei mit dem
 * lokalen Stand zusammen.
 *
 * Gibt zurück:
 * - `merged`: der sichere, kombinierte lokale Zustand
 * - `reconcilePatch`: gezielte Sub-Pfade (für `firebaseUpdate`), falls lokal nachweislich
 *   neuerer Fortschritt vorlag, der in der Cloud von einem veralteten Client überschrieben
 *   wurde — so heilt sich auch die Cloud automatisch wieder.
 */
export function mergeVocabularySnapshots(
  localRawInput: unknown,
  remoteRawInput: unknown,
  now: Date = new Date()
): { merged: Record<string, unknown>; reconcilePatch: Record<string, unknown> } {
  const localRaw = normalizeVocabularyRaw(localRawInput);
  const remoteRaw = normalizeVocabularyRaw(remoteRawInput);
  const merged: Record<string, unknown> = { ...remoteRaw };
  const reconcilePatch: Record<string, unknown> = {};

  // 1. Gamification (__gamification): Profile pro Kind + Anträge anti-regressiv zusammenführen
  const localGamRaw = localRaw[VOCAB_GAMIFICATION_KEY] as Partial<VocabGamificationState> | undefined;
  const remoteGamRaw = remoteRaw[VOCAB_GAMIFICATION_KEY] as Partial<VocabGamificationState> | undefined;
  if (localGamRaw || remoteGamRaw) {
    const localGam = localGamRaw ? normalizeGamificationState(localGamRaw, now) : null;
    const remoteGam = remoteGamRaw ? normalizeGamificationState(remoteGamRaw, now) : null;

    const userIds = new Set([
      ...Object.keys(localGam?.profilesByUser || {}),
      ...Object.keys(remoteGam?.profilesByUser || {}),
    ]);
    const profilesByUser: Record<string, VocabChildGamification> = {};
    for (const uid of userIds) {
      const { profile, localAhead } = mergeVocabProfile(
        uid,
        localGam?.profilesByUser[uid],
        remoteGam?.profilesByUser[uid],
        now
      );
      profilesByUser[uid] = profile;
      if (localAhead && isSafeRtdbKeySegment(uid)) {
        reconcilePatch[`${VOCAB_GAMIFICATION_KEY}/profilesByUser/${uid}`] = profile;
      }
    }

    const reqMerge = mergeExchangeRequests(
      localGam?.exchangeRequests || [],
      remoteGam?.exchangeRequests || [],
      now.getTime()
    );
    if (reqMerge.localAhead) {
      reconcilePatch[`${VOCAB_GAMIFICATION_KEY}/exchangeRequests`] = reqMerge.requests;
    }

    const settings = remoteGamRaw?.settings
      ? normalizeGamificationSettings(remoteGamRaw.settings)
      : normalizeGamificationSettings(localGamRaw?.settings);

    merged[VOCAB_GAMIFICATION_KEY] = {
      settings,
      profilesByUser,
      exchangeRequests: reqMerge.requests,
    } satisfies VocabGamificationState;
  }

  // 2. Rechtschreib-Fortschritt (__spelling_v1): Fortschritt pro Kind & Aufgabe nie zurückrollen
  const localSpellRaw = localRaw[SPELLING_STORE_KEY] as Partial<SpellingStoreState> | undefined;
  const remoteSpellRaw = remoteRaw[SPELLING_STORE_KEY] as Partial<SpellingStoreState> | undefined;
  if (localSpellRaw || remoteSpellRaw) {
    const localSpell = normalizeSpellingStore(localSpellRaw);
    const remoteSpell = normalizeSpellingStore(remoteSpellRaw);
    const mergedProgress = mergeProgressByUser(
      localSpell.progressByUser,
      remoteSpell.progressByUser,
      `${SPELLING_STORE_KEY}/progressByUser`,
      reconcilePatch,
      true
    );
    merged[SPELLING_STORE_KEY] = {
      progressByUser: mergedProgress,
      customWords: remoteSpellRaw ? remoteSpell.customWords : localSpell.customWords,
    } satisfies SpellingStoreState;
  }

  // 3. Vokabel-Pool (vocab_pool): Wort-Fortschritt pro Kind & Eintrag nie zurückrollen
  const localPoolRaw = localRaw[VOCAB_POOL_ID] as Partial<VocabularySet> | undefined;
  const remotePoolRaw = remoteRaw[VOCAB_POOL_ID] as Partial<VocabularySet> | undefined;
  if (remotePoolRaw && typeof remotePoolRaw === 'object') {
    const mergedPoolProgress = mergeProgressByUser(
      localPoolRaw?.progressByUser,
      remotePoolRaw.progressByUser,
      `${VOCAB_POOL_ID}/progressByUser`,
      reconcilePatch,
      true
    );
    merged[VOCAB_POOL_ID] = {
      ...remotePoolRaw,
      progressByUser: mergedPoolProgress,
    };
  } else if (localPoolRaw && typeof localPoolRaw === 'object' && Object.keys(remoteRaw).length === 0) {
    merged[VOCAB_POOL_ID] = localPoolRaw;
  }

  // 4. Diamanten-Spielhalle (__arcade_v1): Highscores & gespielte Runden monoton erhalten
  const localArcadeRaw = localRaw[ARCADE_STORE_KEY] as Partial<ArcadeStoreState> | undefined;
  const remoteArcadeRaw = remoteRaw[ARCADE_STORE_KEY] as Partial<ArcadeStoreState> | undefined;
  if (localArcadeRaw || remoteArcadeRaw) {
    merged[ARCADE_STORE_KEY] = mergeArcadeStore(localArcadeRaw, remoteArcadeRaw, reconcilePatch);
  }

  return { merged, reconcilePatch };
}
