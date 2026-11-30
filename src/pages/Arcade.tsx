import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Crown,
  Gamepad2,
  Music,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { mockDb, type User } from '../services/mockDb';
import {
  normalizeChildProfile,
  reservedDiamondsForUser,
  type VocabGamificationState,
} from './vocabGamification';
import { isVocabSfxMuted, setVocabSfxMuted } from './vocabSounds';
import {
  ARCADE_GAMES,
  getArcadeLeaderboard,
  type ArcadeGameId,
  type ArcadeGameMeta,
  type ArcadeStoreState,
} from '../components/Arcade/arcadeTypes';
import {
  isArcadeMusicMuted,
  setArcadeMusicMuted,
  sfxNewRecord,
  startArcadeMusic,
  stopArcadeMusic,
} from '../components/Arcade/arcadeSounds';
import { preloadArcadeSprites } from '../components/Arcade/arcadeGfx';
import { AstroBlasterGame } from '../components/Arcade/games/AstroBlasterGame';
import { SkyHopperGame } from '../components/Arcade/games/SkyHopperGame';
import { NeonBreakerGame } from '../components/Arcade/games/NeonBreakerGame';
import { ThroneDefenderGame } from '../components/Arcade/games/ThroneDefenderGame';
import { CrystalSnakeGame } from '../components/Arcade/games/CrystalSnakeGame';
import { HubIcon } from '../components/HubIcon';
import { AvatarEmoji } from '../components/AvatarEmoji';

interface RoundResult {
  gameId: ArcadeGameId;
  score: number;
  stats: string;
  isPersonalBest: boolean;
  isFamilyRecord: boolean;
  bestScore: number;
}

const MEDALS = ['🥇', '🥈', '🥉'] as const;

export const Arcade: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [gamification, setGamification] = useState<VocabGamificationState>(() =>
    mockDb.getVocabGamification()
  );
  const [arcadeStore, setArcadeStore] = useState<ArcadeStoreState>(() => mockDb.getArcadeStore());
  const [users, setUsers] = useState<User[]>(() => mockDb.getUsers());
  const [muted, setMuted] = useState<boolean>(() => isVocabSfxMuted());
  const [musicMuted, setMusicMuted] = useState<boolean>(() => isArcadeMusicMuted());

  const [activeGameId, setActiveGameId] = useState<ArcadeGameId | null>(null);
  const [roundKey, setRoundKey] = useState(0);
  const [roundResult, setRoundResult] = useState<RoundResult | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const finishedRoundRef = useRef<number>(-1);

  const refreshData = useCallback(() => {
    setGamification(mockDb.getVocabGamification());
    setArcadeStore(mockDb.getArcadeStore());
    setUsers(mockDb.getUsers());
  }, []);

  useEffect(() => {
    preloadArcadeSprites([
      '/vocab-game/sprite-ship.png',
      '/vocab-game/sprite-alien-boss.png',
      '/vocab-game/sprite-alien-scout.png',
      '/vocab-game/sprite-meteor.png',
      '/vocab-game/sprite-cloud-monster.png',
      '/vocab-game/sprite-goblin.png',
      '/vocab-game/sprite-orc.png',
      '/vocab-game/sprite-shaman.png',
      '/vocab-game/sprite-snake-head.png',
      '/vocab-game/sprite-tower-arrow.png',
      '/vocab-game/sprite-tower-ice.png',
      '/vocab-game/arcade-tower.png',
      '/vocab-game/arcade-hopper.png',
      '/vocab-game/hero-owl.png',
      '/vocab-game/word-throne.png',
      '/vocab-game/boss-dragon.png',
      '/vocab-game/diamond.png',
      '/vocab-game/flame.png',
    ]);
    window.addEventListener('db_updated', refreshData);
    return () => {
      window.removeEventListener('db_updated', refreshData);
      stopArcadeMusic();
    };
  }, [refreshData]);

  const userMap = useMemo(() => {
    const map = new Map<string, User>();
    for (const u of users) map.set(u.id, u);
    return map;
  }, [users]);

  const isAdult = !user?.isChild;
  const userId = user?.id || '';
  const profile = useMemo(
    () => normalizeChildProfile(userId, gamification.profilesByUser[userId]),
    [gamification.profilesByUser, userId]
  );
  const reserved = useMemo(
    () => reservedDiamondsForUser(gamification.exchangeRequests, userId),
    [gamification.exchangeRequests, userId]
  );
  const availableDiamonds = Math.max(0, profile.diamonds - reserved);
  const configuredRoundCost = gamification.settings.arcadeRoundCost;
  const roundCost = isAdult ? 0 : configuredRoundCost;
  const canAfford = isAdult || availableDiamonds >= roundCost;

  const activeGame: ArcadeGameMeta | null = useMemo(
    () => ARCADE_GAMES.find(g => g.id === activeGameId) || null,
    [activeGameId]
  );

  const toggleMute = () => {
    const next = !muted;
    setVocabSfxMuted(next);
    setMuted(next);
    if (next) {
      stopArcadeMusic();
    } else if (activeGameId && !roundResult && !musicMuted) {
      startArcadeMusic(activeGameId);
    }
  };

  const toggleMusic = () => {
    const next = !musicMuted;
    setArcadeMusicMuted(next);
    setMusicMuted(next);
    if (!next && !muted && activeGameId && !roundResult) {
      startArcadeMusic(activeGameId);
    }
  };

  const launchGame = (game: ArcadeGameMeta) => {
    if (!user) return;
    setErrorMsg(null);
    try {
      mockDb.startArcadeRound(user.id, game.title, isAdult);
      refreshData();
      setActiveGameId(game.id);
      setRoundResult(null);
      setConfirmExit(false);
      setRoundKey(k => k + 1);
      startArcadeMusic(game.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Runde konnte nicht gestartet werden.');
    }
  };

  const handleGameFinish = useCallback(
    (score: number, stats: string) => {
      if (!user || !activeGameId) return;
      if (finishedRoundRef.current === roundKey) return;
      finishedRoundRef.current = roundKey;
      stopArcadeMusic();

      const res = mockDb.recordArcadeScore(user.id, activeGameId, score);
      refreshData();
      setConfirmExit(false);
      setRoundResult({
        gameId: activeGameId,
        score: Math.max(0, Math.floor(score)),
        stats,
        isPersonalBest: res.isPersonalBest,
        isFamilyRecord: res.isFamilyRecord,
        bestScore: res.bestScore,
      });
      if (res.isFamilyRecord || res.isPersonalBest) {
        window.setTimeout(() => sfxNewRecord(), 220);
      }
    },
    [user, activeGameId, roundKey, refreshData]
  );

  const exitToHub = () => {
    stopArcadeMusic();
    setActiveGameId(null);
    setRoundResult(null);
    setConfirmExit(false);
    setErrorMsg(null);
  };

  if (!user) return null;

  /* =========================================================================
   * ACTIVE GAME ARENA VIEW
   * ========================================================================= */
  if (activeGame) {
    const activeLeaderboard = getArcadeLeaderboard(arcadeStore, activeGame.id);

    return (
      <div
        style={{
          maxWidth: '580px',
          margin: '0 auto',
          paddingBottom: '2rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
        }}
      >
        {/* Compact Arena Top Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
            padding: '0.65rem 0.85rem',
            borderRadius: '20px',
            background: 'linear-gradient(135deg, #0F172A, #1E1B4B)',
            border: `1.5px solid ${activeGame.accent}66`,
            boxShadow: '0 10px 26px rgba(15, 23, 42, 0.35)',
            color: '#FFFFFF',
          }}
        >
          <button
            type="button"
            onClick={() => {
              if (roundResult) {
                exitToHub();
              } else {
                setConfirmExit(true);
              }
            }}
            style={{
              height: '38px',
              padding: '0 0.75rem',
              borderRadius: '12px',
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(255,255,255,0.1)',
              color: '#FFFFFF',
              fontSize: '12.5px',
              fontWeight: 800,
              fontFamily: 'inherit',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <ArrowLeft size={15} /> Spielhalle
          </button>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              minWidth: 0,
              flex: 1,
              justifyContent: 'center',
            }}
          >
            <img
              src={activeGame.imgSrc}
              alt=""
              style={{
                width: '30px',
                height: '30px',
                objectFit: 'contain',
                flexShrink: 0,
              }}
            />
            <span
              style={{
                fontSize: '14px',
                fontWeight: 900,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {activeGame.title}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
            {isAdult ? (
              <span
                style={{
                  height: '34px',
                  padding: '0 0.65rem',
                  borderRadius: '999px',
                  background: 'rgba(250, 204, 21, 0.2)',
                  border: '1px solid rgba(250, 204, 21, 0.5)',
                  color: '#FEF08A',
                  fontSize: '11.5px',
                  fontWeight: 900,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                }}
              >
                <Crown size={13} /> Gratis
              </span>
            ) : (
              <span
                title={`${availableDiamonds} freie Diamanten`}
                style={{
                  height: '34px',
                  padding: '0 0.6rem',
                  borderRadius: '999px',
                  background: 'rgba(14, 165, 233, 0.25)',
                  border: '1px solid rgba(125, 211, 252, 0.5)',
                  fontSize: '13px',
                  fontWeight: 900,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {availableDiamonds}
                <img src="/vocab-game/diamond.png" alt="" style={{ width: '16px', height: '16px' }} />
              </span>
            )}

            <button
              type="button"
              onClick={toggleMusic}
              aria-label={musicMuted ? 'Musik einschalten' : 'Musik ausschalten'}
              title={musicMuted ? 'Musik einschalten' : 'Musik ausschalten'}
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.2)',
                background: musicMuted || muted ? 'rgba(255,255,255,0.06)' : 'rgba(168, 85, 247, 0.35)',
                color: musicMuted || muted ? '#64748B' : '#E9D5FF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <Music size={15} />
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Ton einschalten' : 'Ton ausschalten'}
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(255,255,255,0.1)',
                color: muted ? '#94A3B8' : '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          </div>
        </div>

        {/* Exit confirmation strip if leaving mid-round */}
        {confirmExit && !roundResult && (
          <div
            style={{
              padding: '0.75rem 0.9rem',
              borderRadius: '16px',
              background: 'linear-gradient(135deg, #450A0A, #7F1D1D)',
              border: '1.5px solid rgba(252, 165, 165, 0.55)',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.6rem',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '12.5px', fontWeight: 800 }}>
              {roundCost > 0
                ? `Runde wirklich abbrechen? Der Einsatz (${roundCost} 💎) wird nicht erstattet.`
                : 'Laufende Spielrunde wirklich beenden?'}
            </span>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                style={{
                  height: '32px',
                  padding: '0 0.7rem',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.3)',
                  background: 'rgba(255,255,255,0.12)',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 800,
                  fontFamily: 'inherit',
                  cursor: 'pointer',
                }}
              >
                Weiterspielen
              </button>
              <button
                type="button"
                onClick={exitToHub}
                style={{
                  height: '32px',
                  padding: '0 0.75rem',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#EF4444',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 900,
                  fontFamily: 'inherit',
                  cursor: 'pointer',
                }}
              >
                Abbrechen
              </button>
            </div>
          </div>
        )}

        {/* Game Canvas Stage + Game Over Overlay */}
        <div style={{ position: 'relative' }}>
          <div
            key={`${activeGame.id}-${roundKey}`}
            style={{
              opacity: roundResult ? 0.35 : 1,
              pointerEvents: roundResult ? 'none' : 'auto',
              transition: 'opacity 200ms ease',
            }}
          >
            {activeGame.id === 'astro' && <AstroBlasterGame onFinish={handleGameFinish} />}
            {activeGame.id === 'hopper' && <SkyHopperGame onFinish={handleGameFinish} />}
            {activeGame.id === 'breaker' && <NeonBreakerGame onFinish={handleGameFinish} />}
            {activeGame.id === 'defender' && <ThroneDefenderGame onFinish={handleGameFinish} />}
            {activeGame.id === 'snake' && <CrystalSnakeGame onFinish={handleGameFinish} />}
          </div>

          {/* Celebratory Game-Over / Highscore Overlay */}
          {roundResult && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0.85rem',
                zIndex: 20,
              }}
            >
              <div
                style={{
                  width: '100%',
                  maxWidth: '400px',
                  borderRadius: '26px',
                  padding: '1.35rem 1.2rem',
                  background: 'linear-gradient(155deg, #0F172A 0%, #1E1B4B 55%, #312E81 100%)',
                  border: roundResult.isFamilyRecord
                    ? '2.5px solid #FACC15'
                    : roundResult.isPersonalBest
                      ? '2.5px solid #38BDF8'
                      : `2px solid ${activeGame.accent}88`,
                  boxShadow: roundResult.isFamilyRecord
                    ? '0 20px 48px rgba(0,0,0,0.65), 0 0 36px rgba(250, 204, 21, 0.35)'
                    : '0 20px 48px rgba(0,0,0,0.65)',
                  color: '#FFFFFF',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '0.8rem',
                  textAlign: 'center',
                }}
              >
                {/* Record Banner */}
                {roundResult.isFamilyRecord ? (
                  <div
                    style={{
                      padding: '0.32rem 0.85rem',
                      borderRadius: '999px',
                      background: 'linear-gradient(90deg, #FACC15, #F59E0B)',
                      color: '#451A03',
                      fontSize: '12px',
                      fontWeight: 900,
                      letterSpacing: '0.04em',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      boxShadow: '0 0 18px rgba(250, 204, 21, 0.55)',
                    }}
                  >
                    <Crown size={14} /> NEUER FAMILIEN-REKORD!
                  </div>
                ) : roundResult.isPersonalBest ? (
                  <div
                    style={{
                      padding: '0.3rem 0.85rem',
                      borderRadius: '999px',
                      background: 'linear-gradient(90deg, #38BDF8, #6366F1)',
                      color: '#FFFFFF',
                      fontSize: '12px',
                      fontWeight: 900,
                      letterSpacing: '0.04em',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                    }}
                  >
                    <Sparkles size={14} /> NEUER PERSÖNLICHER REKORD!
                  </div>
                ) : (
                  <div
                    style={{
                      fontSize: '11.5px',
                      fontWeight: 900,
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      color: '#94A3B8',
                    }}
                  >
                    Runde beendet
                  </div>
                )}

                <img
                  src={activeGame.imgSrc}
                  alt={activeGame.title}
                  style={{
                    width: '68px',
                    height: '68px',
                    objectFit: 'contain',
                    filter: `drop-shadow(0 6px 18px ${activeGame.accent}88)`,
                  }}
                />

                <div>
                  <div
                    style={{
                      fontSize: '2.45rem',
                      fontWeight: 900,
                      lineHeight: 1,
                      fontVariantNumeric: 'tabular-nums',
                      color: '#FEF08A',
                      textShadow: '0 4px 16px rgba(250, 204, 21, 0.35)',
                    }}
                  >
                    {roundResult.score.toLocaleString('de-DE')}
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#CBD5E1', marginTop: '0.25rem' }}>
                    {roundResult.stats}
                  </div>
                  <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#7DD3FC', marginTop: '0.2rem' }}>
                    Dein Bestwert: {roundResult.bestScore.toLocaleString('de-DE')} Punkte
                  </div>
                </div>

                {/* Top 3 Family Leaderboard */}
                {activeLeaderboard.length > 0 && (
                  <div
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.75rem',
                      borderRadius: '16px',
                      background: 'rgba(15, 23, 42, 0.58)',
                      border: '1px solid rgba(255,255,255,0.12)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.35rem',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '10.5px',
                        fontWeight: 900,
                        letterSpacing: '0.07em',
                        textTransform: 'uppercase',
                        color: '#FDE047',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.3rem',
                      }}
                    >
                      <Trophy size={12} /> Familien-Bestenliste
                    </div>
                    {activeLeaderboard.slice(0, 3).map((entry, idx) => {
                      const u = userMap.get(entry.userId);
                      const isMe = entry.userId === user.id;
                      return (
                        <div
                          key={entry.userId}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0.3rem 0.5rem',
                            borderRadius: '10px',
                            background: isMe ? 'rgba(56, 189, 248, 0.2)' : 'transparent',
                            border: isMe ? '1px solid rgba(56, 189, 248, 0.45)' : '1px solid transparent',
                            fontSize: '12.5px',
                            fontWeight: 800,
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span>{MEDALS[idx] || `${idx + 1}.`}</span>
                            {u && (
                              <span
                                style={{
                                  width: '22px',
                                  height: '22px',
                                  borderRadius: '999px',
                                  overflow: 'hidden',
                                  background: u.avatarColor || '#4F46E5',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <AvatarEmoji emoji={u.avatar} size={22} />
                              </span>
                            )}
                            <span>{entry.userId}</span>
                          </span>
                          <span style={{ fontVariantNumeric: 'tabular-nums', color: '#FEF08A' }}>
                            {entry.bestScore.toLocaleString('de-DE')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {errorMsg && (
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#FDA4AF' }}>{errorMsg}</div>
                )}

                {/* Action Buttons */}
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.15rem' }}>
                  {canAfford ? (
                    <button
                      type="button"
                      onClick={() => launchGame(activeGame)}
                      style={{
                        width: '100%',
                        height: '48px',
                        borderRadius: '16px',
                        border: 'none',
                        background: 'linear-gradient(180deg, #34D399, #10B981)',
                        color: '#022C22',
                        fontSize: '14.5px',
                        fontWeight: 900,
                        fontFamily: 'inherit',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.4rem',
                        cursor: 'pointer',
                        boxShadow: '0 5px 0 #047857, 0 10px 22px rgba(16, 185, 129, 0.35)',
                      }}
                    >
                      <RotateCcw size={16} strokeWidth={2.8} />
                      {roundCost > 0 ? (
                        <>
                          NOCHMAL SPIELEN ({roundCost}
                          <img src="/vocab-game/diamond.png" alt="" style={{ width: '18px', height: '18px' }} />)
                        </>
                      ) : (
                        'KOSTENLOS NOCHMAL SPIELEN'
                      )}
                    </button>
                  ) : (
                    <div
                      style={{
                        padding: '0.65rem 0.8rem',
                        borderRadius: '14px',
                        background: 'rgba(15, 23, 42, 0.72)',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.45rem',
                      }}
                    >
                      <div style={{ fontSize: '12px', fontWeight: 800, color: '#BAE6FD' }}>
                        Noch {roundCost - availableDiamonds} 💎 bis zur nächsten Runde!
                      </div>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          type="button"
                          onClick={() => navigate('/vokabeln')}
                          style={{
                            flex: 1,
                            height: '36px',
                            borderRadius: '10px',
                            border: 'none',
                            background: 'linear-gradient(180deg, #6366F1, #4338CA)',
                            color: '#FFFFFF',
                            fontSize: '12px',
                            fontWeight: 900,
                            fontFamily: 'inherit',
                            cursor: 'pointer',
                          }}
                        >
                          📚 Vokabeln
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('/rechtschreibung')}
                          style={{
                            flex: 1,
                            height: '36px',
                            borderRadius: '10px',
                            border: 'none',
                            background: 'linear-gradient(180deg, #F59E0B, #D97706)',
                            color: '#451A03',
                            fontSize: '12px',
                            fontWeight: 900,
                            fontFamily: 'inherit',
                            cursor: 'pointer',
                          }}
                        >
                          👑 Rechtschreibung
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={exitToHub}
                    style={{
                      width: '100%',
                      height: '42px',
                      borderRadius: '14px',
                      border: '1.5px solid rgba(255,255,255,0.2)',
                      background: 'rgba(255,255,255,0.08)',
                      color: '#E2E8F0',
                      fontSize: '13px',
                      fontWeight: 800,
                      fontFamily: 'inherit',
                      cursor: 'pointer',
                    }}
                  >
                    Zur Spielhalle
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* =========================================================================
   * ARCADE HUB VIEW (5 DELUXE GAMES + LEADERBOARDS)
   * ========================================================================= */
  return (
    <div
      style={{
        maxWidth: '1060px',
        margin: '0 auto',
        paddingBottom: '2.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      {/* Neon Hero Header */}
      <div
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '28px',
          padding: '1.3rem 1.35rem',
          background: 'linear-gradient(145deg, #090D24 0%, #1E1B4B 48%, #4C1D95 100%)',
          border: '2px solid rgba(167, 139, 250, 0.45)',
          boxShadow: '0 18px 40px rgba(15, 23, 42, 0.36)',
          color: '#FFFFFF',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        {/* Ambient Glow Orbs */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: '-40px',
            right: '-30px',
            width: '180px',
            height: '180px',
            borderRadius: '999px',
            background: 'radial-gradient(circle, rgba(56, 189, 248, 0.32), transparent 70%)',
            pointerEvents: 'none',
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            bottom: '-50px',
            left: '-20px',
            width: '160px',
            height: '160px',
            borderRadius: '999px',
            background: 'radial-gradient(circle, rgba(236, 72, 153, 0.25), transparent 70%)',
            pointerEvents: 'none',
          }}
        />

        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.85rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0 }}>
            <HubIcon name="arcade" size={48} />
            <div>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 900,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: '#38BDF8',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <Gamepad2 size={13} /> 5 Deluxe Mini-Games · Familien-Highscores
              </div>
              <h2
                style={{
                  margin: '0.1rem 0 0',
                  fontSize: 'clamp(1.35rem, 4.5vw, 1.8rem)',
                  fontWeight: 900,
                  letterSpacing: '-0.02em',
                  lineHeight: 1.1,
                }}
              >
                Diamanten-Spielhalle
              </h2>
              <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#CBD5E1', marginTop: '0.2rem' }}>
                {isAdult
                  ? `Für Eltern komplett kostenlos (0 💎) · Kinder zahlen ${configuredRoundCost} 💎 pro Runde.`
                  : roundCost > 0
                    ? `Jede Spielrunde kostet ${roundCost} Diamanten aus deinem persönlichen Lern-Konto.`
                    : 'Aktuell ist Freispiel aktiv (0 Diamanten pro Runde)!'}
              </div>
            </div>
          </div>

          {/* Right Controls: Diamond Balance / Parent Free Badge + Music + Mute + Parent Settings Shortcut */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {isAdult ? (
              <div
                style={{
                  padding: '0.45rem 0.9rem',
                  borderRadius: '18px',
                  background: 'linear-gradient(135deg, rgba(250, 204, 21, 0.24), rgba(245, 158, 11, 0.14))',
                  border: '1.5px solid rgba(250, 204, 21, 0.55)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  color: '#FEF08A',
                }}
              >
                <Crown size={24} />
                <div>
                  <div style={{ fontSize: '13.5px', fontWeight: 900, lineHeight: 1.1 }}>Eltern-Freispiel</div>
                  <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#FDE68A' }}>Immer 0 💎</div>
                </div>
              </div>
            ) : (
              <div
                style={{
                  padding: '0.45rem 0.9rem',
                  borderRadius: '18px',
                  background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.28), rgba(56, 189, 248, 0.16))',
                  border: '1.5px solid rgba(125, 211, 252, 0.55)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  boxShadow: '0 6px 16px rgba(14, 165, 233, 0.22)',
                }}
              >
                <img
                  src="/vocab-game/diamond.png"
                  alt="Diamanten"
                  style={{
                    width: '32px',
                    height: '32px',
                    objectFit: 'contain',
                    filter: 'drop-shadow(0 0 10px rgba(56, 189, 248, 0.85))',
                  }}
                />
                <div>
                  <div
                    style={{
                      fontSize: '1.35rem',
                      fontWeight: 900,
                      lineHeight: 1,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {availableDiamonds}
                  </div>
                  <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#BAE6FD', marginTop: '2px' }}>
                    {reserved > 0 ? `frei (+${reserved} reserv.)` : `${user.id}s Diamanten`}
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={toggleMusic}
              title={musicMuted ? 'Spielmusik einschalten' : 'Spielmusik ausschalten'}
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '14px',
                border: '1.5px solid rgba(255,255,255,0.2)',
                background: musicMuted || muted ? 'rgba(15, 23, 42, 0.55)' : 'rgba(168, 85, 247, 0.35)',
                color: musicMuted || muted ? '#64748B' : '#E9D5FF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <Music size={18} />
            </button>

            <button
              type="button"
              onClick={toggleMute}
              title={muted ? 'Sound einschalten' : 'Sound ausschalten'}
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '14px',
                border: '1.5px solid rgba(255,255,255,0.2)',
                background: 'rgba(15, 23, 42, 0.55)',
                color: muted ? '#94A3B8' : '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
            </button>

            {isAdult && (
              <button
                type="button"
                onClick={() => navigate('/setup')}
                title="Rundenpreis für Kinder in den Eltern-Einstellungen ändern"
                style={{
                  height: '44px',
                  padding: '0 0.85rem',
                  borderRadius: '14px',
                  border: '1.5px solid rgba(250, 204, 21, 0.45)',
                  background: 'rgba(250, 204, 21, 0.14)',
                  color: '#FEF08A',
                  fontSize: '12px',
                  fontWeight: 900,
                  fontFamily: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  cursor: 'pointer',
                }}
              >
                <Settings size={15} /> Kinder: {configuredRoundCost} 💎
              </button>
            )}
          </div>
        </div>

        {/* Motivational Low-Diamond Banner */}
        {!canAfford && (
          <div
            style={{
              position: 'relative',
              padding: '0.8rem 0.95rem',
              borderRadius: '18px',
              background: 'rgba(15, 23, 42, 0.65)',
              border: '1.5px solid rgba(56, 189, 248, 0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#E0F2FE' }}>
              Du brauchst noch <strong style={{ color: '#FEF08A' }}>{roundCost - availableDiamonds} 💎</strong> für
              die nächste Spielrunde — schnapp sie dir beim Lernen!
            </div>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => navigate('/vokabeln')}
                style={{
                  height: '36px',
                  padding: '0 0.85rem',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(180deg, #6366F1, #4338CA)',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 900,
                  fontFamily: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  cursor: 'pointer',
                  boxShadow: '0 3px 0 #312E81',
                }}
              >
                <BookOpen size={14} /> Vokabeln
              </button>
              <button
                type="button"
                onClick={() => navigate('/rechtschreibung')}
                style={{
                  height: '36px',
                  padding: '0 0.85rem',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(180deg, #FACC15, #EAB308)',
                  color: '#451A03',
                  fontSize: '12px',
                  fontWeight: 900,
                  fontFamily: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  cursor: 'pointer',
                  boxShadow: '0 3px 0 #A16207',
                }}
              >
                <Crown size={14} /> Rechtschreibung
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            style={{
              padding: '0.65rem 0.85rem',
              borderRadius: '12px',
              background: 'rgba(239, 68, 68, 0.2)',
              border: '1px solid rgba(252, 165, 165, 0.5)',
              color: '#FECDD3',
              fontSize: '12.5px',
              fontWeight: 800,
            }}
          >
            {errorMsg}
          </div>
        )}
      </div>

      {/* 5 Deluxe Mini-Game Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
          gap: '0.95rem',
        }}
      >
        {ARCADE_GAMES.map(game => {
          const board = getArcadeLeaderboard(arcadeStore, game.id);
          const myEntry = arcadeStore.scoresByGame[game.id]?.[user.id];
          const myBest = myEntry?.bestScore || 0;

          return (
            <div
              key={game.id}
              style={{
                position: 'relative',
                overflow: 'hidden',
                borderRadius: '26px',
                padding: '1.15rem',
                background: game.gradient,
                border: `2px solid ${game.accent}66`,
                boxShadow: '0 14px 32px rgba(15, 23, 42, 0.34)',
                color: '#FFFFFF',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.8rem',
              }}
            >
              {/* Top Badge + Personal Best */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <span
                  style={{
                    padding: '0.2rem 0.6rem',
                    borderRadius: '999px',
                    background: 'rgba(15, 23, 42, 0.55)',
                    border: `1px solid ${game.accent}88`,
                    color: game.accent,
                    fontSize: '10.5px',
                    fontWeight: 900,
                    letterSpacing: '0.07em',
                  }}
                >
                  {game.badge}
                </span>
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 800,
                    color: myBest > 0 ? '#FEF08A' : '#CBD5E1',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {myBest > 0 ? `⭐ Dein Rekord: ${myBest.toLocaleString('de-DE')}` : 'Noch nicht gespielt'}
                </span>
              </div>

              {/* 3D Floating Cover Artwork + Title */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
                <div
                  style={{
                    width: '92px',
                    height: '92px',
                    borderRadius: '22px',
                    background: 'radial-gradient(circle, rgba(255,255,255,0.16) 0%, rgba(15,23,42,0.45) 75%)',
                    border: `1.5px solid ${game.accent}55`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={game.imgSrc}
                    alt={game.title}
                    style={{
                      width: '82px',
                      height: '82px',
                      objectFit: 'contain',
                      filter: `drop-shadow(0 8px 16px rgba(0, 0, 0, 0.55))`,
                    }}
                  />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: '1.2rem',
                      fontWeight: 900,
                      lineHeight: 1.15,
                    }}
                  >
                    {game.title}
                  </h3>
                  <p
                    style={{
                      margin: '0.3rem 0 0',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      color: '#E2E8F0',
                      lineHeight: 1.35,
                    }}
                  >
                    {game.subtitle}
                  </p>
                </div>
              </div>

              {/* Controls Hint */}
              <div
                style={{
                  fontSize: '11.5px',
                  fontWeight: 700,
                  color: '#CBD5E1',
                  padding: '0.45rem 0.65rem',
                  borderRadius: '12px',
                  background: 'rgba(15, 23, 42, 0.42)',
                  border: '1px solid rgba(255,255,255,0.1)',
                }}
              >
                🎮 {game.controlsHint}
              </div>

              {/* Top-3 Family Leaderboard */}
              <div
                style={{
                  padding: '0.6rem 0.7rem',
                  borderRadius: '16px',
                  background: 'rgba(15, 23, 42, 0.52)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.32rem',
                }}
              >
                <div
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 900,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    color: '#FDE047',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                  }}
                >
                  <Trophy size={12} /> Familien-Highscores
                </div>
                {board.length === 0 ? (
                  <div style={{ fontSize: '12px', fontWeight: 600, color: '#94A3B8', padding: '0.15rem 0' }}>
                    Noch kein Rekord — hol dir Platz 1! 👑
                  </div>
                ) : (
                  board.slice(0, 3).map((entry, idx) => {
                    const u = userMap.get(entry.userId);
                    const isMe = entry.userId === user.id;
                    return (
                      <div
                        key={entry.userId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.4rem',
                          fontSize: '12.5px',
                          fontWeight: isMe ? 900 : 700,
                          color: isMe ? '#7DD3FC' : '#F8FAFC',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.38rem', minWidth: 0 }}>
                          <span>{MEDALS[idx]}</span>
                          {u && (
                            <span
                              style={{
                                width: '20px',
                                height: '20px',
                                borderRadius: '999px',
                                overflow: 'hidden',
                                background: u.avatarColor || '#4F46E5',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              <AvatarEmoji emoji={u.avatar} size={20} />
                            </span>
                          )}
                          <span
                            style={{
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {entry.userId}
                          </span>
                        </span>
                        <span style={{ fontVariantNumeric: 'tabular-nums', color: '#FEF08A', flexShrink: 0 }}>
                          {entry.bestScore.toLocaleString('de-DE')}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Big Tactile 3D Play CTA */}
              <button
                type="button"
                disabled={!canAfford}
                onClick={() => launchGame(game)}
                style={{
                  marginTop: 'auto',
                  height: '50px',
                  borderRadius: '16px',
                  border: canAfford ? '1px solid rgba(255,255,255,0.35)' : '1px solid rgba(255,255,255,0.12)',
                  background: canAfford
                    ? 'linear-gradient(180deg, #34D399 0%, #10B981 100%)'
                    : 'rgba(15, 23, 42, 0.55)',
                  color: canAfford ? '#022C22' : '#94A3B8',
                  fontSize: '15px',
                  fontWeight: 900,
                  fontFamily: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  cursor: canAfford ? 'pointer' : 'not-allowed',
                  boxShadow: canAfford
                    ? '0 5px 0 #047857, 0 10px 24px rgba(16, 185, 129, 0.35)'
                    : 'none',
                  letterSpacing: '0.01em',
                }}
              >
                {canAfford ? (
                  <>
                    <Play size={17} fill="currentColor" />
                    {roundCost > 0 ? (
                      <>
                        SPIELEN · {roundCost}
                        <img src="/vocab-game/diamond.png" alt="" style={{ width: '19px', height: '19px' }} />
                      </>
                    ) : (
                      'KOSTENLOS SPIELEN'
                    )}
                  </>
                ) : (
                  <>Noch {roundCost - availableDiamonds} 💎 sammeln</>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
