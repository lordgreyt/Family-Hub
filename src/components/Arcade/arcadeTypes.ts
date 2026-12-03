export type ArcadeGameId = 'astro' | 'hopper' | 'breaker' | 'defender' | 'snake';

export interface ArcadeGameMeta {
  id: ArcadeGameId;
  title: string;
  subtitle: string;
  badge: string;
  imgSrc: string;
  accent: string;
  gradient: string;
  controlsHint: string;
}

export interface ArcadeUserGameScore {
  bestScore: number;
  lastScore: number;
  gamesPlayed: number;
  updatedAt: number;
}

export interface ArcadeStoreState {
  scoresByGame: Record<ArcadeGameId, Record<string, ArcadeUserGameScore>>;
}

export interface ArcadeLeaderboardEntry {
  userId: string;
  bestScore: number;
  gamesPlayed: number;
}

export const ARCADE_GAMES: ArcadeGameMeta[] = [
  {
    id: 'astro',
    title: 'Astro-Blaster Deluxe',
    subtitle: '5× Hyper-Salve, Lenkraketen, Staffeln, Schild-Kreuzer & Streifschuss-Bonus!',
    badge: 'ACTION',
    imgSrc: '/vocab-game/arcade-astro.png',
    accent: '#38BDF8',
    gradient: 'linear-gradient(150deg, #0F172A 0%, #1E3A8A 55%, #4C1D95 100%)',
    controlsHint: 'Finger ziehen / Pfeiltasten · Nova-Button oder Leertaste',
  },
  {
    id: 'hopper',
    title: 'Sky-Hopper Deluxe',
    subtitle: 'Air-Kombo ×5, Sternen-Magnet, Eis-Wolken, Flügel-Stoß & Sternen-Fieber!',
    badge: 'JUMP & RUN',
    imgSrc: '/vocab-game/arcade-hopper.png',
    accent: '#FACC15',
    gradient: 'linear-gradient(150deg, #1E1B4B 0%, #4338CA 55%, #0284C7 100%)',
    controlsHint: 'Ziehen / Pfeiltasten · oben tippen oder Leertaste schießt Sterne',
  },
  {
    id: 'breaker',
    title: 'Neon-Brick-Breaker',
    subtitle: 'Prisma-Splitter, Boss-Kerne, Multiball, Laser-Paddle & Kombo-Überladung!',
    badge: 'ARCADE',
    imgSrc: '/vocab-game/arcade-breaker.png',
    accent: '#EC4899',
    gradient: 'linear-gradient(150deg, #1E1B4B 0%, #701A75 55%, #BE185D 100%)',
    controlsHint: 'Paddle mit Finger ziehen / Pfeiltasten · loslassen startet Ball',
  },
  {
    id: 'defender',
    title: 'Thron-Verteidiger Deluxe',
    subtitle: '3 Fantasy-Karten, 4 Türme mit Lv3-Evolution, Ritter-Wache, Meteor & Eis-Nova!',
    badge: 'STRATEGIE',
    imgSrc: '/vocab-game/arcade-tower.png',
    accent: '#A855F7',
    gradient: 'linear-gradient(150deg, #17153B 0%, #3B0764 55%, #6D28D9 100%)',
    controlsHint: 'Bauplatz antippen → 4 Türme · Meteor, Ritter-Wache & Eis-Nova taktisch zünden',
  },
  {
    id: 'snake',
    title: 'Kristall-Snake Deluxe',
    subtitle: '3 Neon-Arenen mit Energieschild, Kristall-Magnet, Portalen & 5er Gold-Rausch!',
    badge: 'KLASSIKER',
    imgSrc: '/vocab-game/arcade-snake.png',
    accent: '#34D399',
    gradient: 'linear-gradient(150deg, #022C22 0%, #065F46 55%, #0F766E 100%)',
    controlsHint: 'Wischen, Steuerkreuz oder Pfeiltasten + Turbo-Boost',
  },
];

export function createEmptyArcadeStore(): ArcadeStoreState {
  return {
    scoresByGame: {
      astro: {},
      hopper: {},
      breaker: {},
      defender: {},
      snake: {},
    },
  };
}

export function normalizeArcadeStore(raw?: Partial<ArcadeStoreState> | null): ArcadeStoreState {
  const base = createEmptyArcadeStore();
  if (!raw || typeof raw !== 'object' || !raw.scoresByGame || typeof raw.scoresByGame !== 'object') {
    return base;
  }
  const gameIds: ArcadeGameId[] = ['astro', 'hopper', 'breaker', 'defender', 'snake'];
  for (const gid of gameIds) {
    const rawMap = raw.scoresByGame[gid];
    if (!rawMap || typeof rawMap !== 'object') continue;
    for (const [uid, entry] of Object.entries(rawMap)) {
      if (!uid || !entry || typeof entry !== 'object') continue;
      base.scoresByGame[gid][uid] = {
        bestScore: Math.max(0, Math.floor(Number(entry.bestScore) || 0)),
        lastScore: Math.max(0, Math.floor(Number(entry.lastScore) || 0)),
        gamesPlayed: Math.max(0, Math.floor(Number(entry.gamesPlayed) || 0)),
        updatedAt: Number(entry.updatedAt) || 0,
      };
    }
  }
  return base;
}

export function recordArcadeScoreInStore(params: {
  store: ArcadeStoreState;
  gameId: ArcadeGameId;
  userId: string;
  score: number;
  now?: number;
}): {
  store: ArcadeStoreState;
  isPersonalBest: boolean;
  isFamilyRecord: boolean;
  bestScore: number;
} {
  const cleanScore = Math.max(0, Math.floor(Number(params.score) || 0));
  const now = params.now || Date.now();
  const normalized = normalizeArcadeStore(params.store);
  const gameMap = normalized.scoresByGame[params.gameId];

  const prevFamilyBest = Object.values(gameMap).reduce((max, s) => Math.max(max, s.bestScore), 0);
  const prevUser = gameMap[params.userId];
  const prevUserBest = prevUser?.bestScore || 0;
  const bestScore = Math.max(prevUserBest, cleanScore);
  const isPersonalBest = cleanScore > 0 && cleanScore > prevUserBest;
  const isFamilyRecord = cleanScore > 0 && cleanScore > prevFamilyBest;

  const nextStore: ArcadeStoreState = {
    scoresByGame: {
      ...normalized.scoresByGame,
      [params.gameId]: {
        ...gameMap,
        [params.userId]: {
          bestScore,
          lastScore: cleanScore,
          gamesPlayed: (prevUser?.gamesPlayed || 0) + 1,
          updatedAt: now,
        },
      },
    },
  };

  return { store: nextStore, isPersonalBest, isFamilyRecord, bestScore };
}

export function getArcadeLeaderboard(store: ArcadeStoreState, gameId: ArcadeGameId): ArcadeLeaderboardEntry[] {
  const map = normalizeArcadeStore(store).scoresByGame[gameId] || {};
  return Object.entries(map)
    .filter(([, s]) => s.bestScore > 0)
    .map(([userId, s]) => ({ userId, bestScore: s.bestScore, gamesPlayed: s.gamesPlayed }))
    .sort((a, b) => b.bestScore - a.bestScore);
}
