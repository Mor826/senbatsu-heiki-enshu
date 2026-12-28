// 3層視界プロジェクション・裁量権判定・評価値算出・リプレイスナップショット（state.jsより分離）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Views = (function () {
  const { Arbiter, Combat, Data, Hex, Logistics, Utils } = window.Senbatsu;

  function cloneSimple(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // AI将棋風・紅軍評価値（完全決着時は100/0、判定決着時は実測値＋徳補正を維持）
  function computeEvalScore(state) {
    if (state.ended) {
      if (state.resultType === 'WIN_HQ' || state.resultType === 'WIN_DEPOT' || state.resultType === 'WIN_ROUT') return 100;
      if (state.resultType === 'LOSE_HQ' || state.resultType === 'LOSE_DEPOT' || state.resultType === 'LOSE_ROUT') return 0;
      if (state.resultType === 'RESIGN_HONOR') return Math.min(25, state.lastEval || 20);
    }

    const red = state.truth.redUnits;
    const white = state.truth.whiteUnits;
    const redStr = red.reduce((s, u) => s + Math.max(0, u.strength), 0);
    const whiteStr = white.reduce((s, u) => s + Math.max(0, u.strength), 0);
    const redMax = red.reduce((s, u) => s + u.maxStrength, 0);
    const whiteMax = white.reduce((s, u) => s + u.maxStrength, 0);

    let score = 50;
    score += ((redStr / redMax) - (whiteStr / whiteMax)) * 55;

    // マップ固有の要衝（keyPoint / strategicBonus）＋両軍輜重庫（敵輜重庫への侵入のみ加点）＋前進兵站所を動的に評価
    for (const cell of Object.values(Data.HEX_MAP)) {
      const rHas = red.some((u) => u.strength > 0 && u.hex === cell.id);
      const wHas = white.some((u) => u.strength > 0 && u.hex === cell.id);
      if (cell.ownerDepot === 'white') {
        if (rHas && !wHas) score += 14;
        continue;
      }
      if (cell.ownerDepot === 'red') {
        if (wHas && !rHas) score -= 14;
        continue;
      }
      let w = 0;
      if (cell.isForwardDepot) w = 6;
      else if (cell.strategicBonus) w = cell.strategicBonus;
      else if (cell.keyPoint) w = cell.isBridge ? 5 : 3;
      if (!w) continue;

      if (rHas && !wHas) score += w;
      else if (wHas && !rHas) score -= w;
    }
    if (state.truth.forwardDepots) {
      for (const owner of Object.values(state.truth.forwardDepots)) {
        if (owner === 'red') score += 3;
        else if (owner === 'white') score -= 3;
      }
    }

    const avgSupply = (arr) => {
      const alive = arr.filter((u) => u.strength > 0);
      if (!alive.length) return 0;
      return alive.reduce((s, u) => s + (u.ammo + u.food) / 2, 0) / alive.length;
    };
    score += ((avgSupply(red) - avgSupply(white)) / 100) * 14;

    if (!state.truth.wings.right.locConnected) score -= 5;
    if (!state.truth.wings.left.locConnected) score -= 5;
    if (state.truth.whiteWings) {
      if (state.truth.whiteWings.north && !state.truth.whiteWings.north.locConnected) score += 5;
      if (state.truth.whiteWings.south && !state.truth.whiteWings.south.locConnected) score += 5;
    }

    // 徳（70基準）による補正（独断専行リスクが評価値へ適度に響くよう 0.22 に引き締め）
    score += ((state.virtue || 70) - 70) * 0.22;

    return Math.round(Utils.clamp(score, 5, 95));
  }

  // 本営盤（Player Map）の更新：直視範囲は遅延0、前線報告は reportQueue 到着分のみ反映
  function refreshPlayerMapDirect(state) {
    const hq = state.truth.redUnits.find((u) => u.id === 'RED_HQ');
    const weather = state.truth.weather;
    const isDusk = Boolean(state.truth.isDusk);

    if (hq) {
      state.playerMap.units[hq.id] = {
        id: hq.id,
        name: hq.name,
        short: hq.short,
        wing: hq.wing,
        unitType: hq.unitType,
        hex: hq.hex,
        strength: hq.strength,
        maxStrength: hq.maxStrength,
        ammo: hq.ammo,
        food: hq.food,
        entrenched: Boolean(hq.entrenched),
        reportedTurn: state.turn,
        directSight: true
      };
    }

    if (state.truth.forwardDepots && !state.playerMap.knownForwardDepots) {
      state.playerMap.knownForwardDepots = cloneSimple(state.truth.forwardDepots);
    }

    if (hq && hq.strength > 0) {
      if (state.truth.forwardDepots) {
        for (const fHex of Object.keys(state.truth.forwardDepots)) {
          if (Combat.canUnitSpot(hq, fHex, weather, isDusk)) {
            state.playerMap.knownForwardDepots[fHex] = state.truth.forwardDepots[fHex];
          }
        }
      }
      for (const u of state.truth.redUnits) {
        if (u.id === 'RED_HQ') continue;
        if (Combat.canUnitSpot(hq, u.hex, weather, isDusk)) {
          state.playerMap.units[u.id] = {
            id: u.id,
            name: u.name,
            short: u.short,
            wing: u.wing,
            unitType: u.unitType,
            hex: u.hex,
            strength: u.strength,
            maxStrength: u.maxStrength,
            ammo: u.ammo,
            food: u.food,
            entrenched: Boolean(u.entrenched),
            reportedTurn: state.turn,
            directSight: true
          };
        } else if (state.playerMap.units[u.id]) {
          state.playerMap.units[u.id].directSight = false;
        }
      }

      for (const [eid, marker] of Object.entries(state.playerMap.enemies)) {
        const real = state.truth.whiteUnits.find((w) => w.id === eid);
        if (Combat.canUnitSpot(hq, marker.hex, weather, isDusk) && (!real || real.strength <= 0 || real.hex !== marker.hex)) {
          delete state.playerMap.enemies[eid];
        } else {
          marker.directSight = false;
        }
      }

      for (const e of state.truth.whiteUnits) {
        if (e.strength <= 0) continue;
        if (Combat.canUnitSpot(hq, e.hex, weather, isDusk)) {
          state.playerMap.enemies[e.id] = {
            id: e.id,
            short: e.short,
            name: e.name,
            unitType: e.unitType,
            hex: e.hex,
            entrenched: Boolean(e.entrenched),
            strengthApprox: e.strength >= 150 ? '充実' : e.strength >= 80 ? '損耗' : '寡兵',
            reportedTurn: state.turn,
            directSight: true
          };
        }
      }
    }

    state.playerMap.convoys = state.truth.convoys
      .filter((c) => c.side === 'red')
      .map((c) => {
        const inHqSight = hq && hq.strength > 0 && Combat.canUnitSpot(hq, c.hex, weather, isDusk);
        let uiStatus = c.status;
        if (c.status === 'destroyed' && !c.lossConfirmed) uiStatus = 'outbound';
        else if (c.status === 'destroyed' && c.lossConfirmed) uiStatus = 'overdue';
        return {
          id: c.id,
          label: c.label,
          targetWing: c.targetWing,
          status: uiStatus,
          hex: inHqSight || c.status === 'idle' ? c.hex : c.estimatedHex || c.hex,
          etaTurn: c.etaTurn || null,
          respawnIn: c.respawnIn
        };
      });

    state.playerMap.pendingTelegrams = state.truth.telegramQueue.map((tg) => ({
      id: tg.id,
      wing: tg.wing,
      text: tg.text,
      sentTurn: tg.sentTurn,
      arriveTurn: tg.arriveTurn
    }));

    Logistics.refreshEstimatedLoc(state);
  }

  // 前線・侍大将モード専用：担当翼の局所視界と推奨移動先を更新
  function refreshFrontlineView(state) {
    if (state.role === 'hq') return;
    const wingId = state.role;
    const weather = state.truth.weather;
    const isDusk = Boolean(state.truth.isDusk);
    const myUnits = state.truth.redUnits.filter((u) => u.wing === wingId);
    const aliveMy = myUnits.filter((u) => u.strength > 0 && !u.routed);

    state.frontline.units = cloneSimple(myUnits);
    // 視界内の他味方部隊（本営・他翼の視認表示およびスタック上限判定用）
    state.frontline.visibleOtherAllies = state.truth.redUnits
      .filter((a) => a.wing !== wingId && a.strength > 0 && aliveMy.some((u) => Combat.canUnitSpot(u, a.hex, weather, isDusk)))
      .map((a) => ({
        id: a.id,
        hex: a.hex,
        short: a.short,
        unitType: a.unitType,
        strength: a.strength,
        maxStrength: a.maxStrength,
        isHQ: Boolean(a.isHQ),
        entrenched: Boolean(a.entrenched)
      }));

    state.frontline.enemies = state.truth.whiteUnits
      .filter((e) => e.strength > 0 && aliveMy.some((u) => Combat.canUnitSpot(u, e.hex, weather, isDusk)))
      .map((e) => ({
        id: e.id,
        short: e.short,
        name: e.name,
        unitType: e.unitType,
        hex: e.hex,
        entrenched: Boolean(e.entrenched),
        strength: e.strength,
        maxStrength: e.maxStrength,
        strengthApprox: e.strength >= 150 ? '充実' : e.strength >= 80 ? '損耗' : '寡兵'
      }));

    state.frontline.convoys = state.truth.convoys
      .filter(
        (c) =>
          (c.status === 'outbound' || c.status === 'returning') &&
          aliveMy.some((u) => Combat.canUnitSpot(u, c.hex, weather, isDusk))
      )
      .map((c) => ({ id: c.id, side: c.side, label: c.label, hex: c.hex, status: c.status }));

    if (state.truth.forwardDepots) {
      if (!state.frontline.knownForwardDepots) {
        state.frontline.knownForwardDepots = cloneSimple(state.truth.forwardDepots);
      }
      for (const fHex of Object.keys(state.truth.forwardDepots)) {
        if (aliveMy.some((u) => Combat.canUnitSpot(u, fHex, weather, isDusk))) {
          state.frontline.knownForwardDepots[fHex] = state.truth.forwardDepots[fHex];
        }
      }
    }

    const prevActive = state.truth.wings[wingId].activeOrder;
    if (state.frontline.receivedOrder && state.frontline.receivedOrder.parsed) {
      state.truth.wings[wingId].activeOrder = state.frontline.receivedOrder.parsed;
    }
    const dec = Arbiter.decideRedWingActions(wingId, state);
    state.truth.wings[wingId].activeOrder = prevActive;

    const recMap = {};
    for (const m of dec.moves) recMap[m.unitId] = m.toHex;
    state.frontline.recommendedMoves = recMap;

    const kh = (Data.ACTIVE_MAP && Data.ACTIVE_MAP.keyHexes) || { northBridge: 'E2', southBridge: 'E4' };
    const ord = state.frontline.receivedOrder && state.frontline.receivedOrder.parsed;
    state.frontline.orderTargetHex = (ord && ord.targetHex) || (wingId === 'right' ? kh.southBridge : kh.northBridge);

    // 前線視点の連絡途絶認知（未着アラート認知済み・独断許可のみを反映し、真のLoC即時レーダー化を完全防止）
    const missed = Boolean(state.playerMap.wingEst[wingId] && state.playerMap.wingEst[wingId].missedAlert);
    state.frontline.locCut = missed;
    const freeHandAllowed = Boolean(ord && ord.freeHand);
    state.frontline.penaltyExempt = missed || freeHandAllowed;
  }

  // 指定ヘックスが「本営命令の裁量範囲内（青枠＝命令遵守）」か「命令逸脱（オレンジ枠＝独断専行）」かを判定
  function isWithinOrderDiscretion(state, unit, destHex) {
    if (!unit || !destHex || destHex === unit.hex) return true;
    const recHex = state.frontline.recommendedMoves && state.frontline.recommendedMoves[unit.id];
    if (destHex === recHex) return true;
    const goalHex = state.frontline.orderTargetHex || recHex || unit.hex;
    if (Hex.distance(destHex, goalHex) <= 2) return true;
    const adjEnemy = (state.frontline.enemies || []).some((e) => Hex.distance(destHex, e.hex) <= 1);
    if (adjEnemy) return true;
    return false;
  }

  function captureSnapshot(state, meta) {
    const evalRed = computeEvalScore(state);
    state.lastEval = evalRed;
    const snap = {
      turn: state.turn,
      stage: (meta && meta.stage) || (state.phase === 'deploy' ? 'deploy_start' : 'battle'),
      weather: state.truth.weather,
      isDusk: Boolean(state.truth.isDusk),
      duskStarted: Boolean(meta && meta.duskStarted),
      evalRed,
      redUnits: cloneSimple(state.truth.redUnits),
      whiteUnits: cloneSimple(state.truth.whiteUnits),
      convoys: cloneSimple(state.truth.convoys),
      forwardDepots: cloneSimple(state.truth.forwardDepots || {}),
      forwardDepotEvents: cloneSimple((meta && meta.forwardDepotEvents) || []),
      entrenchedUnits: cloneSimple((meta && meta.entrenchedUnits) || []),
      locRight: cloneSimple(state.truth.wings.right.locPath || []),
      locRightOk: state.truth.wings.right.locConnected,
      locLeft: cloneSimple(state.truth.wings.left.locPath || []),
      locLeftOk: state.truth.wings.left.locConnected,
      telegramEvents: cloneSimple((meta && meta.telegramEvents) || []),
      returnReports: cloneSimple((meta && meta.returnReports) || []),
      hqReaction: (meta && meta.hqReaction) || null,
      flareUsed: (meta && meta.flareUsed) || null,
      enemyFlareUsed: (meta && meta.enemyFlareUsed) || null,
      weatherChangedTo: (meta && meta.weatherChangedTo) || null,
      convoyAmbush: cloneSimple((meta && meta.convoyAmbush) || []),
      hqMoved: Boolean(meta && meta.hqMoved),
      hqMoveDir: (meta && meta.hqMoveDir) || 'lateral',
      hqHex: (state.truth.redUnits.find((u) => u.id === 'RED_HQ') || {}).hex || Data.RED_DEPOT_HEX,
      autonomousNotes: cloneSimple((meta && meta.autonomousNotes) || []),
      combatHighlights: cloneSimple((meta && meta.combatHighlights) || []),
      arbiterRolls: cloneSimple((meta && meta.arbiterRolls) || []),
      resultType: state.ended ? state.resultType : null
    };
    state.history.push(snap);
  }

  return {
    computeEvalScore,
    refreshPlayerMapDirect,
    refreshFrontlineView,
    isWithinOrderDiscretion,
    captureSnapshot
  };
})();
