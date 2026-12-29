// 連絡線（LoC）・自律小荷駄隊・上り報告キュー管理レイヤー（state.jsより分離）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Logistics = (function () {
  const { Config, Data, Hex, Utils } = window.Senbatsu;

  function getWingAnchorHex(units, wingId, hqHex) {
    const list = (units || []).filter((u) => u.wing === wingId && u.strength > 0 && !u.routed);
    if (!list.length) return null;
    list.sort((a, b) => Hex.distance(a.hex, hqHex) - Hex.distance(b.hex, hqHex));
    return list[0].hex;
  }

  // 両翼の真の連絡線（Ground Truth：紅軍＆白軍双方）を再計算
  function updateAllLoc(state) {
    const hq = state.truth.redUnits.find((u) => u.id === 'RED_HQ');
    const hqHex = hq && hq.strength > 0 ? hq.hex : Data.RED_DEPOT_HEX;
    const whiteAlive = state.truth.whiteUnits.filter((u) => u.strength > 0 && !u.routed);
    const redAlive = state.truth.redUnits.filter((u) => u.strength > 0 && !u.routed);

    for (const wingId of ['right', 'left']) {
      const anchor = getWingAnchorHex(state.truth.redUnits, wingId, hqHex);
      if (!anchor) {
        state.truth.wings[wingId].locConnected = false;
        state.truth.wings[wingId].locDelay = 99;
        state.truth.wings[wingId].locPath = [];
        continue;
      }
      const res = Hex.findLineOfCommunication(hqHex, anchor, Data.HEX_MAP, whiteAlive, redAlive, {
        weather: state.truth.weather
      });
      state.truth.wings[wingId].locConnected = res.connected;
      state.truth.wings[wingId].locDelay = res.delay;
      state.truth.wings[wingId].locPath = res.path;
    }

    // 白軍（敵）の連絡線（LoC）判定：紅軍が敵の兵站・連絡線を断つ戦術を評価・成立させる
    if (!state.truth.whiteWings) {
      state.truth.whiteWings = {
        north: { locConnected: true, locDelay: 1, locPath: [] },
        south: { locConnected: true, locDelay: 1, locPath: [] }
      };
    }
    const wHq = state.truth.whiteUnits.find((u) => u.id === 'WHT_HQ');
    const wHqHex = wHq && wHq.strength > 0 ? wHq.hex : Data.WHITE_DEPOT_HEX;
    for (const wWing of ['north', 'south']) {
      const wAnchor = getWingAnchorHex(state.truth.whiteUnits, wWing, wHqHex);
      if (!wAnchor) {
        state.truth.whiteWings[wWing].locConnected = false;
        state.truth.whiteWings[wWing].locDelay = 99;
        state.truth.whiteWings[wWing].locPath = [];
        continue;
      }
      const wRes = Hex.findLineOfCommunication(wHqHex, wAnchor, Data.HEX_MAP, redAlive, whiteAlive, {
        weather: state.truth.weather
      });
      state.truth.whiteWings[wWing].locConnected = wRes.connected;
      state.truth.whiteWings[wWing].locDelay = wRes.delay;
      state.truth.whiteWings[wWing].locPath = wRes.path;
    }
  }

  // 本営盤上の「黒木推定連絡線」を既知情報（playerMap）のみから計算（ダブルブラインド厳守）
  function refreshEstimatedLoc(state) {
    const hq = state.playerMap.units.RED_HQ;
    const hqHex = hq && hq.strength > 0 ? hq.hex : Data.RED_DEPOT_HEX;
    const knownEnemies = Object.values(state.playerMap.enemies || {}).map((e) => ({
      ...e,
      strength: 100,
      routed: false
    }));
    const knownAllies = Object.values(state.playerMap.units || {}).filter((u) => u.strength > 0);

    for (const wingId of ['right', 'left']) {
      const anchor = getWingAnchorHex(knownAllies, wingId, hqHex);
      if (!anchor) {
        state.playerMap.wingEst[wingId].estConnected = false;
        state.playerMap.wingEst[wingId].estDelay = 99;
        state.playerMap.wingEst[wingId].estPath = [];
        continue;
      }
      const res = Hex.findLineOfCommunication(hqHex, anchor, Data.HEX_MAP, knownEnemies, knownAllies, {
        weather: state.truth.weather
      });
      state.playerMap.wingEst[wingId].estConnected = res.connected;
      state.playerMap.wingEst[wingId].estDelay = res.delay;
      state.playerMap.wingEst[wingId].estPath = res.path;
    }
  }

  // 自軍が現在支配している全兵站拠点（主輜重＋支配中の任意の前進兵站所）
  function getOwnedDepots(state, side) {
    const baseDepot = side === 'red' ? Data.RED_DEPOT_HEX : Data.WHITE_DEPOT_HEX;
    const list = [baseDepot];
    if (state.truth.forwardDepots) {
      for (const [hexId, owner] of Object.entries(state.truth.forwardDepots)) {
        if (owner === side && !list.includes(hexId)) list.push(hexId);
      }
    }
    return list;
  }

  // 前進兵站所（決勝66ヘックス）の所有状況を加味した小荷駄出発・帰還拠点（refHex指定時は最寄り支配拠点）
  function getActiveDepotHex(state, side, refHex) {
    const depots = getOwnedDepots(state, side);
    if (depots.length === 1) return depots[0];
    if (refHex) {
      return [...depots].sort((a, b) => Hex.distance(a, refHex) - Hex.distance(b, refHex))[0];
    }
    const forwards = depots.slice(1);
    forwards.sort((a, b) => {
      const pa = Hex.parseId(a);
      const pb = Hex.parseId(b);
      if (!pa || !pb) return 0;
      return side === 'red' ? pb.c - pa.c : pa.c - pb.c;
    });
    return forwards[0] || depots[0];
  }

  // 前進兵站所の占領判定（毎刻の移動後に呼ぶ）
  function updateForwardDepots(state, roomLogs, events) {
    if (!state.truth.forwardDepots) return;
    const redAlive = state.truth.redUnits.filter((u) => u.strength > 0 && !u.routed);
    const whiteAlive = state.truth.whiteUnits.filter((u) => u.strength > 0 && !u.routed);

    for (const hexId of Object.keys(state.truth.forwardDepots)) {
      const prevOwner = state.truth.forwardDepots[hexId];
      const rOn = redAlive.some((u) => u.hex === hexId);
      const wOn = whiteAlive.some((u) => u.hex === hexId);
      let nextOwner = prevOwner;
      if (rOn && !wOn) nextOwner = 'red';
      else if (wOn && !rOn) nextOwner = 'white';

      if (nextOwner !== prevOwner) {
        state.truth.forwardDepots[hexId] = nextOwner;
        const cell = Data.HEX_MAP[hexId];
        const label = (cell && cell.label) || hexId;
        if (events) {
          events.push({ hex: hexId, label, prevOwner, newOwner: nextOwner });
        }
        if (nextOwner === 'red') {
          roomLogs.push({
            turn: state.turn,
            speaker: 'kuroki',
            text: `${label}(${hexId})を確保した！前進兵站所から小荷駄を送り出せるので補給往復が一気に短縮されるぞ！`
          });
        } else if (prevOwner === 'red' && nextOwner === 'white') {
          roomLogs.push({
            turn: state.turn,
            speaker: 'kuroki',
            text: `警告！前進兵站所 ${label}(${hexId})が敵に奪われた！小荷駄の補給線が本陣(${Data.RED_DEPOT_HEX})まで延びてしまう！`
          });
        }
      }
    }
  }

  // 自律小荷駄隊の移動・襲撃・補給・ETA超過未着アラート
  function stepConvoys(state, convoyAmbushEvents, roomLogs) {
    const redAlive = state.truth.redUnits.filter((u) => u.strength > 0 && !u.routed);
    const whiteAlive = state.truth.whiteUnits.filter((u) => u.strength > 0 && !u.routed);

    for (const c of state.truth.convoys) {
      const activeDepot = getActiveDepotHex(state, c.side);
      if (c.status === 'destroyed') {
        if (c.side === 'red' && !c.lossConfirmed && state.turn >= (c.etaTurn || state.turn)) {
          c.lossConfirmed = true;
          const wName = c.targetWing === 'right' ? '右翼' : '左翼';
          state.playerMap.alerts.push(`⚠️ ${c.label}（${wName}宛）が予定刻（第${c.etaTurn}刻）を過ぎても未着！連絡線上で襲撃された恐れ！`);
          roomLogs.push({
            turn: state.turn,
            speaker: 'kuroki',
            text: `まずいぞ次郎！${c.label}が到着予定刻を過ぎても応答がない。連絡線上で敵騎兵に襲撃・撃破された公算が高い！`
          });
        }
        c.respawnIn = Math.max(0, c.respawnIn - 1);
        if (c.respawnIn === 0) {
          c.status = 'idle';
          c.hex = activeDepot;
          c.estimatedHex = c.hex;
          c.targetWing = null;
          c.lossConfirmed = false;
          c.etaTurn = 0;
          if (c.side === 'red' && state.role === 'hq') {
            roomLogs.push({ turn: state.turn, speaker: 'kuroki', text: `${c.label}の再編成が完了した。拠点（${activeDepot}）から再派遣可能だ。` });
          }
        }
        continue;
      }
      if (c.status === 'idle') {
        c.hex = activeDepot;
        c.estimatedHex = activeDepot;
        c.suppliedHqThisTrip = false;
        continue;
      }

      const allies = c.side === 'red' ? redAlive : whiteAlive;
      const enemies = c.side === 'red' ? whiteAlive : redAlive;
      const depotHex = activeDepot;

      let goalHex = depotHex;
      if (c.status === 'outbound') {
        const wingUnits = allies.filter((u) => u.wing === c.targetWing);
        if (!wingUnits.length) {
          c.status = 'returning';
        } else {
          wingUnits.sort((a, b) => Hex.distance(c.hex, a.hex) - Hex.distance(c.hex, b.hex));
          goalHex = wingUnits[0].hex;
        }
      }

      const path = Hex.findSupplyPath(c.hex, goalHex, Data.HEX_MAP, enemies, allies);
      c.path = path;
      const steps = Math.min(2, Math.max(0, path.length - 1));
      let ambushedBy = null;

      const myHq = allies.find((a) => a.isHQ);
      for (let i = 1; i <= steps; i++) {
        c.hex = path[i];
        const allyGuard = allies.some((a) => a.hex === c.hex);
        if (!allyGuard) {
          const raider = enemies.find(
            (e) => e.hex === c.hex || (e.unitType === 'cavalry' && Hex.distance(e.hex, c.hex) <= 1)
          );
          if (raider) {
            ambushedBy = raider;
            break;
          }
        }
        // 小荷駄が自軍本営のマスまたは隣接1マスを通過したら、ついでに本営へも補給（1往復1回）
        if (myHq && !c.suppliedHqThisTrip && Hex.distance(c.hex, myHq.hex) <= 1 && (myHq.food < 95 || myHq.ammo < 95)) {
          myHq.food = Utils.clamp(myHq.food + 35, 0, 100);
          myHq.ammo = Utils.clamp(myHq.ammo + 30, 0, 100);
          c.suppliedHqThisTrip = true;
          if (c.side === 'red' && state.role === 'hq') {
            roomLogs.push({
              turn: state.turn,
              speaker: 'kuroki',
              text: `${c.label}が本営（${myHq.hex}）付近を通過した際、ついでに本営へ兵糧+35・弾薬+30を補充したぞ。`
            });
          }
        }
      }

      if (path.length > 1) {
        c.estimatedHex = path[Math.min(2, path.length - 1)];
      }

      if (ambushedBy) {
        c.status = 'destroyed';
        c.respawnIn = Config.SUPPLY_RESPAWN_TURNS;
        c.lossConfirmed = false;
        convoyAmbushEvents.push({
          side: c.side,
          convoyLabel: c.label,
          hex: c.hex,
          raiderName: ambushedBy.name,
          raiderSide: ambushedBy.side,
          raiderWing: ambushedBy.wing
        });
        if (c.side === 'white' && (state.role === 'hq' || state.role === ambushedBy.wing)) {
          roomLogs.push({
            turn: state.turn,
            speaker: 'ayane',
            text: `やったわ！${ambushedBy.name}が${c.hex}付近で白軍の小荷駄隊を捕捉・撃破したとの報せ！敵前線の兵站に大打撃よ！`
          });
        }
        continue;
      }

      if (c.status === 'outbound' && Hex.distance(c.hex, goalHex) <= 1) {
        const wingUnits = allies.filter((u) => u.wing === c.targetWing);
        for (const u of wingUnits) {
          u.ammo = Utils.clamp(u.ammo + 45, 0, 100);
          u.food = Utils.clamp(u.food + 45, 0, 100);
        }
        c.status = 'returning';
        if (c.side === 'red' && (state.role === 'hq' || state.role === c.targetWing)) {
          const wName = c.targetWing === 'right' ? '右翼' : '左翼';
          roomLogs.push({
            turn: state.turn,
            speaker: 'kuroki',
            text: `${c.label}が${wName}へ無事到着。弾薬・兵糧+45補給完了、現在輜重庫へ帰還中だ。`
          });
        }
      } else if (c.status === 'returning' && c.hex === depotHex) {
        c.status = 'idle';
        c.targetWing = null;
        c.etaTurn = 0;
        c.suppliedHqThisTrip = false;
      }
    }
  }

  // 上り報告（前線→本営）のキュー処理：連絡線遅延を経て本営盤と肉声返電を反映
  function processReturnReports(state, roomLogs) {
    const nextReports = [];
    for (const rep of state.truth.reportQueue) {
      if (rep.arriveTurn > state.turn) {
        nextReports.push(rep);
        continue;
      }
      if (!state.truth.wings[rep.wing].locConnected) {
        continue;
      }
      state.playerMap.wingEst[rep.wing].lastReportTurn = rep.sentTurn;
      state.playerMap.wingEst[rep.wing].missedAlert = false;

      for (const u of rep.unitsSnapshot) {
        const prev = state.playerMap.units[u.id];
        if (!prev || (prev.reportedTurn || 0) <= rep.sentTurn) {
          state.playerMap.units[u.id] = { ...u, reportedTurn: rep.sentTurn, directSight: false };
        }
      }
      for (const e of rep.spottedEnemies) {
        const prev = state.playerMap.enemies[e.id];
        if (!prev || (prev.reportedTurn || 0) <= rep.sentTurn) {
          state.playerMap.enemies[e.id] = { ...e, reportedTurn: rep.sentTurn, directSight: false };
        }
      }
      for (const [eid, marker] of Object.entries(state.playerMap.enemies)) {
        if (rep.clearedEnemyHexes.includes(marker.hex) && !rep.spottedEnemies.some((se) => se.id === eid)) {
          delete state.playerMap.enemies[eid];
        }
      }
      // 報告視界内の前進兵站所所有状態を本営盤へ同期（ダブルブラインド準拠）
      if (state.truth.forwardDepots) {
        if (!state.playerMap.knownForwardDepots) state.playerMap.knownForwardDepots = {};
        for (const fHex of Object.keys(state.truth.forwardDepots)) {
          if (rep.clearedEnemyHexes.includes(fHex)) {
            state.playerMap.knownForwardDepots[fHex] = state.truth.forwardDepots[fHex];
          }
        }
      }
      if (rep.returnText && state.role === 'hq') {
        roomLogs.push({
          turn: state.turn,
          speaker: rep.wing === 'right' ? 'kaede' : 'teppei',
          text: `${rep.returnText}（第${rep.sentTurn}刻発）`
        });
      }
    }
    state.truth.reportQueue = nextReports;
  }

  return {
    getWingAnchorHex,
    getOwnedDepots,
    getActiveDepotHex,
    updateForwardDepots,
    updateAllLoc,
    refreshEstimatedLoc,
    stepConvoys,
    processReturnReports
  };
})();
