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
  CAMPAIGN_CONFIG,
  THRONE_MAPS,
  TOWER_META,
  buildSmoothPath,
  findNearestRoadPoint,
  getCreepStats,
  getTowerCombatStats,
  getTowerUpgradeCost,
  getWaveClearBonus,
  getWaveSpec,
  summarizeWaveQueue,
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

test('Throne Defender single tactical campaign: 2 towers fail early, tactical full-spend combined arms wins all 12 waves on all 3 maps', () => {
  assert.ok(THRONE_MAPS.emerald.buildSpots.length >= 10);
  assert.ok(THRONE_MAPS.volcano.buildSpots.length >= 10);
  assert.ok(THRONE_MAPS.frost.buildSpots.length >= 10);
  assert.equal(THRONE_MAPS.emerald.bridges.length, 4);
  assert.equal(THRONE_MAPS.volcano.bridges.length, 4);
  assert.equal(THRONE_MAPS.frost.bridges.length, 4);
  assert.ok(THRONE_MAPS.emerald.props.length >= 4);
  assert.ok(THRONE_MAPS.volcano.props.length >= 4);
  assert.ok(THRONE_MAPS.frost.props.length >= 4);
  assert.equal(CAMPAIGN_CONFIG.campaignWaves, 12);
  assert.equal(CAMPAIGN_CONFIG.startHp, 8);
  assert.ok(CAMPAIGN_CONFIG.knightCooldown > 0);
  assert.equal(TOWER_META.mortar.imgSrc, '/vocab-game/sprite-tower-mortar.png');

  const smooth = buildSmoothPath(THRONE_MAPS.frost.rawWaypoints);
  assert.ok(smooth.length > THRONE_MAPS.frost.rawWaypoints.length * 3);
  const snapped = findNearestRoadPoint(smooth, 180, 200);
  assert.ok(snapped.dist < 20);
  assert.ok(snapped.wpIndex >= 0 && snapped.wpIndex < smooth.length);

  // Wave 12 finale has 3 dragons; Endless wave 15 scales beyond 12 cleanly
  const w12 = getWaveSpec(12);
  assert.equal(w12.isBossWave, true);
  assert.equal(w12.queue.filter(k => k === 'dragon').length, 3);
  assert.ok(summarizeWaveQueue(w12.queue).includes('3×🐉'));
  const w15 = getWaveSpec(15);
  assert.equal(w15.isBossWave, true);
  assert.ok(w15.queue.length >= 25);

  // Headless tactical balance simulation verifying:
  // 1) Lazy 2-tower strategy CANNOT pass wave 2 (never mind wave 8!)
  // 2) Arrow-only monoculture CANNOT pass armored Orcs
  // 3) Balanced combined arms spending all gold + spells WINS all 12 waves on both maps!
  function runSim(mapId, strategy) {
    const map = THRONE_MAPS[mapId];
    const road = buildSmoothPath(map.rawWaypoints, 26);
    let gold = CAMPAIGN_CONFIG.startGold;
    let hp = CAMPAIGN_CONFIG.startHp;
    const towers = [];
    let meteorCd = 0;
    let iceNovaCd = 0;

    const build = (spotIdx, type, priority = 'first') => {
      const cost = TOWER_META[type].cost;
      if (gold < cost || towers.some(t => t.spotIdx === spotIdx) || !map.buildSpots[spotIdx]) return false;
      gold -= cost;
      const sp = map.buildSpots[spotIdx];
      towers.push({ spotIdx, x: sp.x, y: sp.y, type, level: 1, priority, cd: 0 });
      return true;
    };
    const upgrade = spotIdx => {
      const t = towers.find(x => x.spotIdx === spotIdx);
      if (!t || t.level >= 3) return false;
      const cost = getTowerUpgradeCost(t.type, t.level);
      if (gold < cost) return false;
      gold -= cost;
      t.level += 1;
      return true;
    };

    let maxUnspentBeforeWave = 0;

    for (let wave = 1; wave <= 12; wave += 1) {
      strategy(wave, { build, upgrade });
      maxUnspentBeforeWave = Math.max(maxUnspentBeforeWave, gold);
      const spec = getWaveSpec(wave);
      const q = spec.queue.slice();
      const creeps = [];
      const pools = [];
      let spawnT = 0.2;
      let tElapsed = 0;

      while ((q.length > 0 || creeps.length > 0) && tElapsed < 140 && hp > 0) {
        const dt = 0.05;
        tElapsed += dt;
        if (meteorCd > 0) meteorCd = Math.max(0, meteorCd - dt);
        if (iceNovaCd > 0) iceNovaCd = Math.max(0, iceNovaCd - dt);

        if (q.length > 0) {
          spawnT -= dt;
          if (spawnT <= 0) {
            const kind = q.shift();
            const st = getCreepStats(kind, wave);
            creeps.push({
              kind,
              x: road[0].x,
              y: road[0].y,
              wp: 1,
              hp: st.hp,
              maxHp: st.hp,
              speed: st.speed,
              armor: st.armor,
              magicResist: st.magicResist,
              mortarDodge: st.mortarDodge,
              slowResist: st.slowResist,
              reward: st.reward,
              damage: st.damage,
              slowT: 0,
              freezeT: 0,
              sunderT: 0,
              healCd: 2.8,
              enraged: false,
            });
            spawnT = kind === 'dragon' ? 1.3 : kind === 'runner' ? spec.spawnInterval * 0.75 : spec.spawnInterval;
          }
        }

        const applyDmg = (c, raw, type, slowFactor = 0, freezeSec = 0, sunder = false) => {
          if (c.hp <= 0) return;
          let mult = 1;
          if (type === 'physical') {
            const effArmor = Math.max(0, c.armor - (c.sunderT > 0 ? 0.3 : 0));
            mult = 1 - effArmor;
            if (c.kind === 'shaman' || c.kind === 'runner') mult *= 1.35;
          } else if (type === 'magic') {
            mult = 1 - c.magicResist;
          } else if (type === 'explosive') {
            if (c.mortarDodge > 0 && c.slowT <= 0 && c.freezeT <= 0) mult = 1 - c.mortarDodge;
          }
          c.hp -= Math.max(1, Math.round(raw * mult));
          if (sunder) c.sunderT = Math.max(c.sunderT, 4.2);
          if (slowFactor > 0) c.slowT = Math.max(c.slowT, 2.4 * (1 - c.slowResist));
          if (freezeSec > 0) c.freezeT = Math.max(c.freezeT, freezeSec * (1 - c.slowResist * 0.65));
          if (c.kind === 'dragon' && !c.enraged && c.hp > 0 && c.hp <= c.maxHp * 0.4) {
            c.enraged = true;
            c.speed *= 1.3;
          }
          if (c.hp <= 0) gold += c.reward;
        };

        if (strategy.useSpells && creeps.length > 0) {
          const bossOrPack =
            creeps.find(c => c.kind === 'dragon' && c.wp > 10) ||
            (creeps.length >= 6 ? creeps[Math.floor(creeps.length / 2)] : null);
          if (meteorCd <= 0 && bossOrPack) {
            meteorCd = CAMPAIGN_CONFIG.meteorCooldown;
            const mDmg = Math.round((130 + wave * 36) * Math.pow(1.13, Math.max(0, wave - 4)));
            for (const c of creeps) {
              if (c.hp > 0 && Math.hypot(c.x - bossOrPack.x, c.y - bossOrPack.y) <= 88) {
                applyDmg(c, mDmg, 'explosive', 0, 0, true);
              }
            }
          }
          if (iceNovaCd <= 0 && (creeps.some(c => c.kind === 'dragon' && c.wp > 16) || creeps.some(c => c.wp > road.length * 0.6))) {
            iceNovaCd = CAMPAIGN_CONFIG.iceNovaCooldown;
            for (const c of creeps) {
              if (c.hp > 0) applyDmg(c, Math.round(32 + wave * 12), 'magic', 0.52, 2.7, false);
            }
          }
        }

        for (let i = pools.length - 1; i >= 0; i -= 1) {
          const p = pools[i];
          p.life -= dt;
          p.tick -= dt;
          if (p.tick <= 0) {
            p.tick = 0.45;
            for (const c of creeps) {
              if (c.hp > 0 && Math.hypot(c.x - p.x, c.y - p.y) <= p.r) applyDmg(c, p.dps * 0.45, 'explosive', 0, 0, true);
            }
          }
          if (p.life <= 0) pools.splice(i, 1);
        }

        for (let i = creeps.length - 1; i >= 0; i -= 1) {
          const c = creeps[i];
          if (c.hp <= 0) {
            creeps.splice(i, 1);
            continue;
          }
          if (c.slowT > 0) c.slowT = Math.max(0, c.slowT - dt);
          if (c.freezeT > 0) c.freezeT = Math.max(0, c.freezeT - dt);
          if (c.sunderT > 0) c.sunderT = Math.max(0, c.sunderT - dt);
          if (c.kind === 'shaman' && c.freezeT <= 0) {
            c.healCd -= dt;
            if (c.healCd <= 0) {
              c.healCd = 2.9;
              for (const a of creeps) {
                if (a.hp > 0 && a.hp < a.maxHp && Math.hypot(a.x - c.x, a.y - c.y) <= 82) {
                  a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.16));
                }
              }
            }
          }
          if (c.freezeT > 0) continue;
          const wp = road[c.wp];
          if (!wp) {
            creeps.splice(i, 1);
            hp = Math.max(0, hp - c.damage);
            continue;
          }
          const dx = wp.x - c.x;
          const dy = wp.y - c.y;
          const dist = Math.hypot(dx, dy);
          const mv = c.speed * (c.slowT > 0 ? 0.48 : 1) * dt;
          if (dist <= mv) {
            c.x = wp.x;
            c.y = wp.y;
            c.wp += 1;
          } else {
            c.x += (dx / dist) * mv;
            c.y += (dy / dist) * mv;
          }
        }

        for (const t of towers) {
          if (t.cd > 0) t.cd -= dt;
          if (t.cd > 0) continue;
          const st = getTowerCombatStats(t.type, t.level);
          const inR = creeps.filter(c => c.hp > 0 && Math.hypot(c.x - t.x, c.y - t.y) <= st.range);
          if (!inR.length) continue;
          inR.sort((a, b) => {
            if (t.priority === 'healer') {
              const ah = a.kind === 'shaman' ? 1 : 0;
              const bh = b.kind === 'shaman' ? 1 : 0;
              if (ah !== bh) return bh - ah;
            } else if (t.priority === 'strongest') {
              if (b.hp !== a.hp) return b.hp - a.hp;
            } else if (t.priority === 'fastest') {
              if (b.speed !== a.speed) return b.speed - a.speed;
            }
            return b.wp - a.wp;
          });
          const best = inR[0];
          t.cd = st.rate;
          if (t.type === 'bolt') {
            const hit = [best];
            let anc = best;
            while (hit.length < st.chains) {
              let nh = null;
              let bd = 98;
              for (const c of creeps) {
                if (c.hp <= 0 || hit.includes(c)) continue;
                const d = Math.hypot(c.x - anc.x, c.y - anc.y);
                if (d < bd) {
                  bd = d;
                  nh = c;
                }
              }
              if (!nh) break;
              hit.push(nh);
              anc = nh;
            }
            hit.forEach((tg, idx) => applyDmg(tg, Math.round(st.damage * (idx === 0 ? 1 : 0.72)), 'magic'));
          } else if (t.type === 'mortar') {
            for (const c of creeps) {
              if (c.hp > 0 && Math.hypot(c.x - best.x, c.y - best.y) <= st.splashR) {
                applyDmg(c, st.damage, 'explosive', 0, 0, true);
              }
            }
            if (st.napalmSec > 0) pools.push({ x: best.x, y: best.y, r: st.splashR * 0.72, life: st.napalmSec, tick: 0.45, dps: 28 });
          } else if (t.type === 'ice') {
            for (const c of creeps) {
              if (c.hp > 0 && Math.hypot(c.x - best.x, c.y - best.y) <= st.splashR) {
                applyDmg(c, st.damage, 'magic', st.slowFactor, st.freezeSec);
              }
            }
          } else {
            const expectedCrit = st.critChance > 0 ? 1 + st.critChance : 1;
            applyDmg(best, Math.round(st.damage * expectedCrit), 'physical');
          }
        }
      }
      if (hp <= 0) return { survivedWaves: wave - 1, hp: 0, maxUnspentBeforeWave };
      gold += getWaveClearBonus(wave);
    }
    return { survivedWaves: 12, hp, maxUnspentBeforeWave };
  }

  const twoTowers = (w, api) => {
    if (w === 1) {
      api.build(1, 'arrow');
      api.build(3, 'arrow');
    }
  };
  const arrowSpam = (_w, api) => {
    for (let i = 0; i < 10; i += 1) api.build(i, 'arrow');
    for (let i = 0; i < 10; i += 1) api.upgrade(i);
  };
  const lv1OnlyNoUpgrades = (_w, api) => {
    const plan = [
      [1, 'arrow', 'healer'],
      [3, 'ice', 'fastest'],
      [2, 'bolt', 'strongest'],
      [4, 'mortar', 'strongest'],
      [0, 'arrow', 'healer'],
      [7, 'bolt', 'strongest'],
      [8, 'ice', 'fastest'],
      [9, 'mortar', 'first'],
      [5, 'arrow', 'healer'],
      [6, 'bolt', 'strongest'],
    ];
    for (const [sp, tp, pr] of plan) api.build(sp, tp, pr);
  };
  lv1OnlyNoUpgrades.useSpells = true;

  const noIceNoCounter = (_w, api) => {
    const plan = [
      [1, 'arrow', 'first'],
      [2, 'bolt', 'first'],
      [3, 'mortar', 'first'],
      [4, 'bolt', 'first'],
      [0, 'arrow', 'first'],
      [7, 'mortar', 'first'],
      [8, 'bolt', 'first'],
      [9, 'arrow', 'first'],
    ];
    for (const [sp, tp, pr] of plan) api.build(sp, tp, pr);
    for (const [sp] of plan) api.upgrade(sp);
    for (const [sp] of plan) api.upgrade(sp);
  };
  noIceNoCounter.useSpells = true;

  const smartTactical = (_w, api) => {
    // Phase 1: Core 6 choke-point counter towers first
    const core = [
      [1, 'arrow', 'healer'],
      [3, 'ice', 'fastest'],
      [2, 'bolt', 'strongest'],
      [4, 'mortar', 'strongest'],
      [0, 'arrow', 'healer'],
      [7, 'bolt', 'strongest'],
    ];
    for (const [sp, tp, pr] of core) api.build(sp, tp, pr);
    // Phase 2: Upgrade core killzone to Lv2 BEFORE expanding to outer spots
    for (const sp of [2, 4, 1, 3, 7, 0]) api.upgrade(sp);
    // Phase 3: Expand second killzone & upgrade to Lv3
    const late = [
      [8, 'ice', 'fastest'],
      [9, 'mortar', 'first'],
      [5, 'arrow', 'healer'],
      [6, 'bolt', 'strongest'],
    ];
    for (const [sp, tp, pr] of late) api.build(sp, tp, pr);
    for (const sp of [2, 4, 1, 3, 7, 0, 8, 9, 5, 6]) api.upgrade(sp);
    for (const sp of [8, 9, 5, 6]) api.upgrade(sp);
  };
  smartTactical.useSpells = true;

  for (const mapId of ['emerald', 'volcano', 'frost']) {
    // 2 towers MUST NOT survive early waves
    assert.ok(runSim(mapId, twoTowers).survivedWaves <= 2);
    // Arrow-only monoculture MUST fail against armored Orcs
    assert.ok(runSim(mapId, arrowSpam).survivedWaves <= 2);
    // Building Lv1 towers without spending gold on upgrades MUST fail before finale
    assert.ok(runSim(mapId, lv1OnlyNoUpgrades).survivedWaves < 10);
    // Ignoring Ice counters & target priorities MUST fail before finale
    assert.ok(runSim(mapId, noIceNoCounter).survivedWaves < 12);
    // Smart tactical combined-arms spending all gold + upgrading choke points + spells WINS all 12 waves!
    const win = runSim(mapId, smartTactical);
    assert.equal(win.survivedWaves, 12);
    assert.ok(win.hp > 0);
    assert.ok(win.maxUnspentBeforeWave < 130);
  }
});
