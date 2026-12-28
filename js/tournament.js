// 3試合トーナメント（山組抽選・進行管理・事前準備状態・別山戦評）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Tournament = (function () {
  const { Config, Data, Maps } = window.Senbatsu;

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // 新規トーナメント山組を抽選生成
  function createTournament() {
    const r2Pool = ['nagasaki', 'yokosuka', 'shoheizaka'];
    const r3Pool = ['nisshinkan', 'zoshikan', 'yokendo'];
    const finalMaps = ['sekigahara', 'okehazama'];

    const r2SchoolId = pickRandom(r2Pool);
    const r3SchoolId = pickRandom(r3Pool);
    const finalMapId = pickRandom(finalMaps);

    // 別山（反対ブロック）の演出用カード
    const otherR2 = r2Pool.filter((id) => id !== r2SchoolId);
    const otherR3 = r3Pool.filter((id) => id !== r3SchoolId);

    return {
      id: `tour_${Date.now()}`,
      currentRound: 1,
      status: 'briefing', // briefing | playing | finished | champion
      retriesUsed: 0,
      rounds: {
        1: {
          round: 1,
          schoolId: 'sagamihara',
          mapId: 'sagami',
          status: 'upcoming', // upcoming | won | lost
          result: null
        },
        2: {
          round: 2,
          schoolId: r2SchoolId,
          mapId: 'uraga',
          status: 'locked',
          result: null
        },
        3: {
          round: 3,
          schoolId: r3SchoolId,
          mapId: finalMapId,
          status: 'locked',
          result: null
        }
      },
      // 別山の演出用対戦相手
      otherBracket: {
        r2OpponentName: Data.SCHOOLS[otherR2[0]].shortName,
        r3OpponentName: Data.SCHOOLS[otherR3[0]].shortName
      },
      // 試合前ブリーフィングの選択状態（試合ごとに変更可能）
      prep: {
        role: 'hq',
        formationId: 'standard',
        splitId: 'even',
        standingOrderId: 'standard'
      },
      history: []
    };
  }

  function getCurrentMatchSpec(tour) {
    const r = tour.currentRound || 1;
    const node = tour.rounds[r] || tour.rounds[1];
    const rule = Config.ROUND_RULES[r] || Config.ROUND_RULES[1];
    const school = Data.SCHOOLS[node.schoolId] || Data.SCHOOLS.sagamihara;
    const mapDef = Maps.getMap(node.mapId);
    return { round: r, node, rule, school, mapDef };
  }

  // 試合終了結果をトーナメントへ記録
  function recordMatchResult(tour, gameState) {
    const r = tour.currentRound || 1;
    const node = tour.rounds[r];
    if (!node) return tour;

    const won =
      gameState.resultType === 'WIN_HQ' ||
      gameState.resultType === 'WIN_DEPOT' ||
      gameState.resultType === 'WIN_ROUT' ||
      gameState.resultType === 'WIN_POINTS';

    node.result = {
      won,
      resultType: gameState.resultType,
      resultTitle: gameState.resultTitle,
      finalEval: gameState.lastEval,
      virtue: gameState.virtue,
      role: gameState.role,
      turns: gameState.turn
    };

    if (won) {
      node.status = 'won';
      tour.history.push({
        round: r,
        schoolName: Data.SCHOOLS[node.schoolId].shortName,
        mapName: Maps.getMap(node.mapId).name,
        ...node.result
      });
      if (r < 3) {
        tour.rounds[r + 1].status = 'upcoming';
      } else {
        tour.status = 'champion';
      }
    } else {
      node.status = 'lost';
    }
    return tour;
  }

  // 勝利後に次戦へ進む
  function advanceRound(tour) {
    if (tour.currentRound < 3 && tour.rounds[tour.currentRound].status === 'won') {
      tour.currentRound += 1;
      tour.status = 'briefing';
      // 1回戦→2回戦以降で前試合の選択はそのまま引き継ぐ
    }
    return tour;
  }

  // 敗退時に同じ試合へ再挑戦
  function retryCurrentRound(tour) {
    tour.retriesUsed = (tour.retriesUsed || 0) + 1;
    tour.rounds[tour.currentRound].status = 'upcoming';
    tour.status = 'briefing';
    return tour;
  }

  // デバッグ・練習用：特定のラウンド・対戦校・マップを差し替え
  function setMatchOverride(tour, round, schoolId, mapId) {
    const r = round || tour.currentRound;
    tour.currentRound = r;
    if (tour.rounds[r]) {
      if (schoolId && Data.SCHOOLS[schoolId]) tour.rounds[r].schoolId = schoolId;
      if (mapId && Maps.MAP_CATALOG[mapId]) tour.rounds[r].mapId = mapId;
      tour.rounds[r].status = 'upcoming';
    }
    tour.status = 'briefing';
    return tour;
  }

  return {
    createTournament,
    getCurrentMatchSpec,
    recordMatchResult,
    advanceRound,
    retryCurrentRound,
    setMatchOverride
  };
})();
