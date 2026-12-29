// オフライン標準裁定（40文字電文解析＋前線侍大将AI＆肉声返電＋白軍3ドクトリンAI）※将来Gemini BYOK差し込み口
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Arbiter = (function () {
  const { Combat, Data, Hex } = window.Senbatsu;

  // アクティブマップから動的に地名辞書を構築して解決（4マップ完全対応）
  function resolvePlaceKeyword(raw) {
    const mapDef = Data.ACTIVE_MAP || {};
    const kh = mapDef.keyHexes || { northHill: 'D1', northBridge: 'E2', center: 'E3', southBridge: 'E4', eastHill: 'F1' };

    // 1. 具体的なヘックス地名（label / shortLabel）の一致を最優先（笹尾山・松尾山・田楽狭間・台場跡など）
    const cells = Object.values(Data.HEX_MAP || {}).filter((c) => !c.impassable);
    cells.sort((a, b) => (b.label || '').length - (a.label || '').length);
    for (const c of cells) {
      if (c.label && c.label.length >= 2 && raw.includes(c.label)) return c.id;
      if (c.shortLabel && c.shortLabel.length >= 2 && raw.includes(c.shortLabel)) return c.id;
    }

    // 2. 汎用戦術呼称をアクティブマップの要衝座標へ動的解決（「敵本営」「白本営」等を必ず味方本陣より先に判定）
    const dynamicRules = [
      { re: /(敵前進|白前進|敵中継|白中継)/, hex: Data.WHITE_FORWARD_DEPOT || kh.eastHill },
      { re: /(自軍前進|紅前進|前進兵站|味方中継|紅中継)/, hex: Data.RED_FORWARD_DEPOT || kh.center },
      { re: /(敵の?輜重|白軍?の?輜重|敵の?本陣|敵の?本営|白軍?の?本陣|白軍?の?本営|敵の?拠点|敵旗本)/, hex: Data.WHITE_DEPOT_HEX || 'I3' },
      { re: /(自軍の?輜重|紅軍?の?輜重|自軍の?本陣|味方の?本陣|自軍の?本営|味方の?本営|本陣|本営|拠点)/, hex: Data.RED_DEPOT_HEX || 'A3' },
      { re: /(北の?石?橋|北橋|北街道|北ルート|北の?干潟)/, hex: kh.northBridge },
      { re: /(南の?木?橋|南橋|南街道|南ルート|南の?峠)/, hex: kh.southBridge },
      { re: /(西高台|北高台|台場|左高台)/, hex: kh.northHill },
      { re: /(東高台|敵高台|右高台)/, hex: kh.eastHill },
      { re: /(浅瀬|中央湿地|渡渉|中央)/, hex: kh.center }
    ];
    for (const rule of dynamicRules) {
      if (rule.re.test(raw) && rule.hex && Data.HEX_MAP[rule.hex] && !Data.HEX_MAP[rule.hex].impassable) {
        return rule.hex;
      }
    }
    return null;
  }

  // 40文字早馬電文を構造化命令へ解析
  function parseTelegram(text, wing) {
    const raw = String(text || '').trim();
    if (!raw) return null;

    let targetHex = null;
    const coordMatch = raw.toUpperCase().match(/\b([A-L][1-8])\b/);
    if (coordMatch && Data.HEX_MAP[coordMatch[1]] && !Data.HEX_MAP[coordMatch[1]].impassable) {
      targetHex = coordMatch[1];
    } else {
      targetHex = resolvePlaceKeyword(raw);
    }

    let posture = 'hold';
    // 1. 明示的な略号チップを最優先で解釈
    if (/【(攻勢|急進)】/.test(raw)) posture = 'advance';
    else if (/【(迂回|敵兵站断|敵補給断)】/.test(raw)) posture = 'raid';
    else if (/【死守】/.test(raw)) posture = 'defend';
    else if (/【砲撃】/.test(raw)) posture = 'artillery';
    else if (/【連絡線】/.test(raw)) posture = /(敵|白|切|断|狙|襲|攻|叩)/.test(raw) ? 'raid' : 'rescue';
    else if (/【退避】/.test(raw)) posture = 'retreat';
    else if (/【敵本営】/.test(raw)) posture = 'advance';
    // 2. 自由記述キーワード（「敵連絡線」「切断」はraid、「確保」はdefend/advanceへ正しく分類）
    else if (/(敵の?連絡線|切断|迂回|側面|裏|小荷駄|奇襲|斬り込)/.test(raw)) posture = 'raid';
    else if (/(急進|前進|攻|突撃|奪|突破|押)/.test(raw)) posture = 'advance';
    else if (/(救援|護衛|戻|自軍連絡線|連絡線回復)/.test(raw)) posture = 'rescue';
    else if (/(退避|後退|引|離脱)/.test(raw)) posture = 'retreat';
    else if (/(死守|守|防衛|固守|確保|待|糧乏)/.test(raw)) posture = 'defend';
    else if (/(砲撃|支援|撃)/.test(raw)) posture = 'artillery';
    else if (targetHex) posture = 'advance';

    const freeHand = /(独断|一任|任せ)/.test(raw);
    return { raw, wing, posture, targetHex, freeHand };
  }

  function pickBestMoveTowards(unit, goalHex, reachable, state, opts) {
    if (!reachable || !reachable.length) return unit.hex;
    const preferDefense = Boolean(opts && opts.preferDefense);
    const keepRange = Boolean(opts && opts.keepRange);
    const reservedHexes = (opts && opts.reservedHexes) || new Set();
    const enemyUnits = (opts && opts.knownEnemies) || (unit.side === 'red' ? state.truth.whiteUnits : state.truth.redUnits);
    const allyUnits = unit.side === 'red' ? state.truth.redUnits : state.truth.whiteUnits;

    let bestHex = unit.hex;
    let bestScore = -9999;

    for (const r of reachable) {
      const cell = Data.HEX_MAP[r.hex];
      if (!cell || r.isEnemyHex) continue;

      const dGoal = Hex.distance(r.hex, goalHex);
      let score = -dGoal * 14;

      if (preferDefense) score += (cell.defenseBonus || 0) * 0.9;
      if (cell.highGround && unit.unitType === 'artillery') score += 18;
      if (cell.isBridge && !preferDefense) score += 6;
      if (cell.hidesUnit && unit.unitType === 'cavalry') score += 5;

      // ZOC面を広げるため、無意味な2隊スタックを避ける（高台での砲兵護衛だけは例外的に許容）
      const allyHere =
        reservedHexes.has(r.hex) ||
        allyUnits.some((a) => a.id !== unit.id && a.strength > 0 && a.hex === r.hex);
      if (allyHere) {
        const isHighGroundArtyPair = cell.highGround && (unit.unitType === 'artillery' || unit.unitType === 'infantry');
        score -= isHighGroundArtyPair ? 4 : unit.unitType === 'cavalry' ? 22 : 14;
      }

      // 騎兵は敵の側面へ回り込んで挟撃・ZOC網を広げるインセンティブを付与
      if (unit.unitType === 'cavalry' && !allyHere) {
        const adjEnemy = enemyUnits.find((e) => e.strength > 0 && Hex.distance(r.hex, e.hex) === 1);
        if (adjEnemy) score += 7;
      }

      if (keepRange || unit.unitType === 'artillery') {
        const nearest = Combat.findNearestEnemy(r.hex, enemyUnits);
        if (nearest) {
          const dEnemy = Hex.distance(r.hex, nearest.hex);
          if (dEnemy <= 1) score -= 35;
          else if (dEnemy === 2 || dEnemy === 3) score += 12;
        }
      }

      if (r.hex === unit.hex) score += 1.5;
      if (score > bestScore) {
        bestScore = score;
        bestHex = r.hex;
      }
    }
    return bestHex;
  }

  // 前線侍大将（楓・鉄平）の1刻の行動決定
  function decideRedWingActions(wingId, state) {
    const units = state.truth.redUnits.filter((u) => u.wing === wingId && u.strength > 0 && !u.routed);
    if (!units.length) return { moves: [], autonomousNote: null };

    const mapDef = Data.ACTIVE_MAP;
    const kh = mapDef.keyHexes || { northHill: 'D1', northBridge: 'E2', center: 'E3', southBridge: 'E4', eastHill: 'F1' };
    const wingState = state.truth.wings[wingId];
    const order = wingState.activeOrder;
    const charDef = wingId === 'right' ? Data.CHARACTERS.kaede : Data.CHARACTERS.teppei;
    const traits = wingState.traits || charDef.frontlineTraits;
    const weather = state.truth.weather;
    const isDusk = Boolean(state.truth.isDusk);
    const standing = state.standingOrderId || 'standard';

    const whiteAlive = state.truth.whiteUnits.filter((u) => u.strength > 0 && !u.routed);
    const redAlive = state.truth.redUnits.filter((u) => u.strength > 0 && !u.routed);
    const hqUnit = state.truth.redUnits.find((u) => u.id === 'RED_HQ');

    const visibleEnemies = whiteAlive.filter((e) =>
      units.some((u) => Combat.canUnitSpot(u, e.hex, weather, isDusk))
    );
    const visibleEnemyConvoys = state.truth.convoys.filter(
      (c) =>
        c.side === 'white' &&
        (c.status === 'outbound' || c.status === 'returning') &&
        units.some((u) => Combat.canUnitSpot(u, c.hex, weather, isDusk))
    );

    const locCut = !wingState.locConnected;
    let autonomousNote = null;
    let effectivePosture = order ? order.posture : 'defend';
    let effectiveGoal = order && order.targetHex ? order.targetHex : wingId === 'right' ? kh.southBridge : kh.northBridge;

    if (locCut) {
      autonomousNote = `${charDef.name}：本営との連絡途絶を確認。競技規定により緊急独断専行へ移行！`;
      if (standing === 'holdFast') {
        effectivePosture = 'defend';
      } else if (hqUnit && visibleEnemies.some((e) => Hex.distance(e.hex, hqUnit.hex) <= 2)) {
        effectivePosture = 'rescue';
        effectiveGoal = hqUnit.hex;
      } else if (visibleEnemyConvoys.length > 0 && wingId === 'right') {
        effectivePosture = 'raid';
        effectiveGoal = visibleEnemyConvoys[0].hex;
      }
    } else if (order && order.freeHand) {
      if (!order.freeHandNotified) {
        order.freeHandNotified = true;
        autonomousNote = `${charDef.name}：総大将より独断許可を受領。現地判断で最適機動を実施。`;
      }
      if (visibleEnemyConvoys.length > 0) {
        effectivePosture = 'raid';
        effectiveGoal = visibleEnemyConvoys[0].hex;
      }
    } else if (wingId === 'right' && (traits.initiative >= 70 || standing === 'opportunistic') && effectivePosture === 'defend') {
      const juicyTarget =
        visibleEnemyConvoys[0] || visibleEnemies.find((e) => e.unitType === 'artillery' || e.isHQ);
      if (juicyTarget && Math.random() < (standing === 'opportunistic' ? 0.65 : 0.45)) {
        effectivePosture = 'raid';
        effectiveGoal = juicyTarget.hex;
        autonomousNote = `${charDef.name}：「好機！本営の返信を待てば逃がす——独断専行で${juicyTarget.hex}へ斬り込む！」`;
      }
    }

    const moves = [];
    const reservedHexes = new Set();
    for (const u of units) {
      // 視認済みの敵のみを用いて経路探索＆移動先選定（未視認敵の覗き見を完全防止）
      const reachable = Hex.getReachableHexes(u, Data.HEX_MAP, visibleEnemies, redAlive, { weather });
      let goal = effectiveGoal;
      let preferDefense = effectivePosture === 'defend';
      let keepRange = u.unitType === 'artillery';

      if (standing === 'preserve' && u.strength / Math.max(1, u.maxStrength) < 0.35) {
        goal = hqUnit && hqUnit.strength > 0 ? hqUnit.hex : Data.RED_DEPOT_HEX;
        preferDefense = true;
      } else if (effectivePosture === 'retreat') {
        goal = hqUnit && hqUnit.strength > 0 ? hqUnit.hex : Data.RED_DEPOT_HEX;
        preferDefense = true;
      } else if (effectivePosture === 'rescue') {
        const threat = Combat.findNearestEnemy(Data.RED_DEPOT_HEX, visibleEnemies);
        goal = threat && Hex.distance(threat.hex, Data.RED_DEPOT_HEX) <= 4 ? threat.hex : (hqUnit ? hqUnit.hex : mapDef.defaultDeploy.red.hq);
      } else if (effectivePosture === 'raid') {
        if (u.unitType === 'cavalry') {
          if (visibleEnemyConvoys.length) goal = visibleEnemyConvoys[0].hex;
          else if (Data.WHITE_FORWARD_DEPOT && (!order || !order.targetHex)) goal = Data.WHITE_FORWARD_DEPOT;
          else if (!order || !order.targetHex) goal = Data.WHITE_DEPOT_HEX;
        } else {
          goal = order && order.targetHex ? order.targetHex : kh.southBridge;
        }
      } else if (effectivePosture === 'artillery') {
        if (u.unitType === 'artillery') {
          goal = kh.northHill;
          keepRange = true;
        } else {
          goal = order && order.targetHex ? order.targetHex : kh.northBridge;
          preferDefense = true;
        }
      } else if (effectivePosture === 'advance') {
        if (u.unitType === 'artillery') {
          goal = kh.northHill;
          keepRange = true;
        } else if (u.unitType === 'cavalry' && Data.WHITE_FORWARD_DEPOT && (!order || !order.targetHex)) {
          goal = Data.WHITE_FORWARD_DEPOT;
        } else if (!order || !order.targetHex) {
          goal = wingId === 'right' ? kh.southBridge : kh.northBridge;
        }
      } else {
        if (u.unitType === 'artillery') {
          goal = kh.northHill;
          keepRange = true;
        } else if (!order || !order.targetHex) {
          goal = wingId === 'right' ? mapDef.defaultDeploy.red.right : mapDef.defaultDeploy.red.left;
        }
      }

      const nextHex = pickBestMoveTowards(u, goal, reachable, state, { preferDefense, keepRange, reservedHexes, knownEnemies: visibleEnemies });
      reservedHexes.add(nextHex);
      moves.push({ unitId: u.id, toHex: nextHex, posture: effectivePosture });
    }

    return { moves, autonomousNote };
  }

  // 前線侍大将（楓・鉄平）からの「40文字・肉声返電」を生成
  function buildWingReturnTelegram(wingId, units, visibleEnemies, opts) {
    if (!units || !units.length) return null;
    const anchor = units[0];
    const minAmmo = Math.min(...units.map((u) => u.ammo));
    const minFood = Math.min(...units.map((u) => u.food));
    const lowStr = units.some((u) => u.strength / Math.max(1, u.maxStrength) <= 0.45);
    const enemy = visibleEnemies && visibleEnemies[0];

    if (wingId === 'right') {
      if (opts && opts.ambushedEnemyConvoy) {
        return `【右翼報】敵小荷駄を撃破！馬の脚はまだ軽いよ、このまま押し切るわ！`;
      }
      if (minFood <= 30 || minAmmo <= 30) {
        return `【右翼報】${anchor.hex}展開中。弾薬${minAmmo}・兵糧${minFood}、小荷駄を急ぎお願い！`;
      }
      if (lowStr) {
        return `【右翼報】${anchor.hex}で激戦、損耗大！でも一歩も引かないよ、援護お願い！`;
      }
      if (enemy) {
        return `【右翼報】${anchor.hex}進出、${enemy.hex}に${enemy.short}確認！隙を見て斬り込むね！`;
      }
      return `【右翼報】${anchor.hex}確保。南岸異常なし、次の下知を待ってるよ！`;
    } else {
      if (minAmmo <= 30 || minFood <= 30) {
        return `【左翼報】${anchor.hex}布陣。砲弾${minAmmo}・兵糧${minFood}、早急に小荷駄を願う。`;
      }
      if (lowStr) {
        return `【左翼報】${anchor.hex}にて防戦中、損害あり。陣地は死守する、指示を請う。`;
      }
      if (enemy) {
        const hasArty = units.some((u) => u.unitType === 'artillery' && u.strength > 0);
        return hasArty
          ? `【左翼報】${anchor.hex}より測量完了、${enemy.hex}の${enemy.short}を射程内に捕捉。`
          : `【左翼報】${anchor.hex}にて${enemy.hex}の${enemy.short}を確認。歩兵にて陣地を固守する。`;
      }
      return `【左翼報】${anchor.hex}堅守中。北翼の戦線異常なし、引き続き待機する。`;
    }
  }

  // 白軍（敵）の視界準拠＆3ドクトリン・校風対応AI（45/66ヘックス両対応）
  function decideWhiteActions(state) {
    const mapDef = Data.ACTIVE_MAP;
    const kh = mapDef.keyHexes || { northHill: 'D1', northBridge: 'E2', center: 'E3', southBridge: 'E4', eastHill: 'F1' };
    const weather = state.truth.weather;
    const isDusk = Boolean(state.truth.isDusk);
    const doctrine = state.truth.whiteDoctrine || 'raid';
    const bonuses = (state.rule && state.rule.enableSchoolTraits && Data.ACTIVE_SCHOOL.bonuses) || {};
    const redAlive = state.truth.redUnits.filter((u) => u.strength > 0 && !u.routed);
    const whiteAlive = state.truth.whiteUnits.filter((u) => u.strength > 0 && !u.routed);

    // 白軍自身の視界で捕捉している紅軍ユニット・小荷駄のみ参照（神の視点透視を廃止）
    const spottedRedUnits = redAlive.filter((r) =>
      whiteAlive.some((w) => Combat.canUnitSpot(w, r.hex, weather, isDusk))
    );
    const spottedRedConvoys = state.truth.convoys.filter(
      (c) =>
        c.side === 'red' &&
        (c.status === 'outbound' || c.status === 'returning') &&
        whiteAlive.some((w) => Combat.canUnitSpot(w, c.hex, weather, isDusk))
    );

    const moves = [];
    const whiteReserved = new Set();
    const flareMode = state.truth.whiteFlareMode || null;
    const isEndgameBehind = state.turn >= Math.max(6, state.maxTurns - 4) && (state.lastEval || 50) >= 52;
    const pushAttack = flareMode === 'attack' || isEndgameBehind;
    const holdDefend = flareMode === 'defend' && !isEndgameBehind;

    for (const u of whiteAlive) {
      const reachable = Hex.getReachableHexes(u, Data.HEX_MAP, spottedRedUnits, whiteAlive, {
        weather,
        fordBonus: Boolean(bonuses.fordCostOne)
      });
      let goal = u.hex;
      let preferDefense = false;
      let keepRange = u.unitType === 'artillery';

      if (u.unitType === 'hq') {
        const nearDepotEnemy = Combat.findNearestEnemy(Data.WHITE_DEPOT_HEX, spottedRedUnits);
        if (nearDepotEnemy && Hex.distance(nearDepotEnemy.hex, Data.WHITE_DEPOT_HEX) <= 3) {
          goal = Data.WHITE_DEPOT_HEX;
          preferDefense = true;
        } else if (holdDefend) {
          goal = Data.WHITE_FORWARD_DEPOT || mapDef.defaultDeploy.white.hq;
          preferDefense = true;
        } else if (state.turn >= 3 && state.turn <= state.maxTurns - 2) {
          goal = Data.WHITE_FORWARD_DEPOT || mapDef.defaultDeploy.white.hq;
          preferDefense = true;
        } else {
          goal = mapDef.defaultDeploy.white.hq;
          preferDefense = true;
        }
      } else if (u.unitType === 'cavalry') {
        if (spottedRedConvoys.length > 0) {
          goal = spottedRedConvoys[0].hex;
        } else if (holdDefend) {
          const nearHqThreat = Combat.findNearestEnemy(Data.WHITE_FORWARD_DEPOT || mapDef.defaultDeploy.white.hq, spottedRedUnits);
          goal = nearHqThreat ? nearHqThreat.hex : (Data.WHITE_FORWARD_DEPOT || mapDef.defaultDeploy.white.hq);
        } else if (pushAttack) {
          goal = Data.RED_FORWARD_DEPOT || Data.RED_DEPOT_HEX;
        } else if (Data.RED_FORWARD_DEPOT && state.truth.forwardDepots && state.truth.forwardDepots[Data.RED_FORWARD_DEPOT] === 'red' && state.turn >= 2) {
          goal = Data.RED_FORWARD_DEPOT;
        } else if (doctrine === 'raid') {
          goal = state.turn <= 2 ? kh.southBridge : Data.RED_DEPOT_HEX;
        } else if (doctrine === 'artillery') {
          goal = state.turn <= 4 ? mapDef.defaultDeploy.white.south : kh.southBridge;
          preferDefense = state.turn <= 3;
        } else {
          goal = state.turn <= 3 ? kh.center : Data.RED_DEPOT_HEX;
        }
      } else if (u.unitType === 'artillery') {
        // 終盤攻勢時は砲兵も1〜2歩前へ寄せて射程内へ入れる
        goal = pushAttack ? (Data.WHITE_FORWARD_DEPOT || kh.center) : kh.eastHill;
        keepRange = true;
      } else if (u.wing === 'north') {
        if (pushAttack) {
          const nearE = Combat.findNearestEnemy(u.hex, spottedRedUnits);
          goal = nearE && Hex.distance(u.hex, nearE.hex) <= 3 ? nearE.hex : kh.center;
        } else if (holdDefend) {
          goal = Data.WHITE_FORWARD_DEPOT || kh.northBridge;
          preferDefense = true;
        } else if (doctrine === 'artillery') {
          goal = kh.northBridge;
          preferDefense = true;
        } else if (doctrine === 'center_push') {
          const nearE = Combat.findNearestEnemy(u.hex, spottedRedUnits);
          if (state.turn <= 3) {
            goal = kh.northBridge;
          } else if (u.hex === kh.center && nearE && Hex.distance(u.hex, nearE.hex) <= 3) {
            // 中央要衝確保後に敵が近距離なら砲撃の的になり続けず押し出す
            goal = nearE.hex;
          } else {
            goal = kh.center;
          }
        } else {
          goal = kh.northBridge;
          preferDefense = state.turn >= 6;
        }
      } else {
        if (pushAttack) {
          const nearE = Combat.findNearestEnemy(u.hex, spottedRedUnits);
          goal = nearE && Hex.distance(u.hex, nearE.hex) <= 3 ? nearE.hex : (Data.RED_FORWARD_DEPOT || kh.southBridge);
        } else if (holdDefend) {
          goal = Data.WHITE_FORWARD_DEPOT || mapDef.defaultDeploy.white.south;
          preferDefense = true;
        } else if (doctrine === 'artillery') {
          goal = mapDef.defaultDeploy.white.south;
          preferDefense = true;
        } else if (doctrine === 'center_push') {
          const nearE = Combat.findNearestEnemy(u.hex, spottedRedUnits);
          const centerAlreadyHeld = whiteAlive.some((a) => a.id !== u.id && a.hex === kh.center);
          if (centerAlreadyHeld && nearE && Hex.distance(u.hex, nearE.hex) <= 3) {
            // 既に僚隊が中央要衝を抑えているなら2隊スタック棒立ちを避け側面・敵陣へ押し出す
            goal = nearE.hex;
          } else if (centerAlreadyHeld && state.turn >= 5) {
            goal = Data.RED_FORWARD_DEPOT || kh.southBridge;
          } else {
            goal = kh.center;
          }
        } else {
          goal = kh.southBridge;
        }
      }

      const nextHex = pickBestMoveTowards(u, goal, reachable, state, { preferDefense, keepRange, reservedHexes: whiteReserved, knownEnemies: spottedRedUnits });
      whiteReserved.add(nextHex);
      moves.push({ unitId: u.id, toHex: nextHex });
    }

    let supplyWing = null;
    const alreadyOutboundForWhiteWing = (wId) =>
      state.truth.convoys.some((c) => c.side === 'white' && c.status === 'outbound' && c.targetWing === wId);
    const northLow = whiteAlive.some((u) => u.wing === 'north' && (u.ammo < 55 || u.food < 55)) && !alreadyOutboundForWhiteWing('north');
    const southLow = whiteAlive.some((u) => u.wing === 'south' && (u.ammo < 55 || u.food < 55)) && !alreadyOutboundForWhiteWing('south');
    if (northLow) supplyWing = 'north';
    else if (southLow) supplyWing = 'south';

    return { moves, supplyWing };
  }

  // 前線・侍大将モード専用：本営AI（総大将代行・綾音先輩＋算助）の行動＆40文字電文生成（全4マップ動的対応）
  function decideHqAiActions(state) {
    const mapDef = Data.ACTIVE_MAP;
    const kh = mapDef.keyHexes || { northHill: 'D1', northBridge: 'E2', center: 'E3', southBridge: 'E4', eastHill: 'F1' };
    const hLabel = (hid) => {
      const c = Data.HEX_MAP[hid];
      return c ? `${hid}(${c.shortLabel || c.label})` : hid;
    };

    const playerWing = state.role; // 'right' | 'left'
    const aiWing = playerWing === 'right' ? 'left' : 'right';
    const weather = state.truth.weather;
    const redAlive = state.truth.redUnits.filter((u) => u.strength > 0 && !u.routed);
    const whiteAlive = state.truth.whiteUnits.filter((u) => u.strength > 0 && !u.routed);
    const hq = state.truth.redUnits.find((u) => u.id === 'RED_HQ');

    const knownEnemies = Object.values(state.playerMap.enemies || {});
    let hqMoveHex = hq ? hq.hex : mapDef.defaultDeploy.red.hq;

    const lastRep = String(state.truth.lastPlayerReportToHq || '').trim();
    const repCoordMatch = lastRep.toUpperCase().match(/\b([A-L][1-8])\b/);
    const repHex = repCoordMatch && Data.HEX_MAP[repCoordMatch[1]] ? repCoordMatch[1] : null;
    const playerRequestedSupply = /(小荷駄|糧|弾|補給)/.test(lastRep);
    const playerRequestedAttack = /(攻撃許可|攻撃させ|敵本営|敵輜重|好機|突撃|独断)/.test(lastRep);
    const playerRequestedRescue = /(増援|救援|連絡線危|敵騎兵)/.test(lastRep);
    const playerRequestedRetreat = /(退避|苦戦|損耗|後退)/.test(lastRep);
    const playerAcked = /(了解|承知|任せて)/.test(lastRep);

    let hqReaction = null;
    let hqAdvancedForward = false;

    if (hq && hq.strength > 0) {
      const reach = Hex.getReachableHexes(hq, Data.HEX_MAP, whiteAlive, redAlive, { weather });
      const depotThreat = knownEnemies.find((e) => Hex.distance(e.hex, Data.RED_DEPOT_HEX) <= 2);
      const fwdHq = Data.RED_FORWARD_DEPOT || (Data.HEX_MAP.C3 ? 'C3' : mapDef.defaultDeploy.red.hq);
      const holdingForwardDepot = Boolean(
        Data.RED_FORWARD_DEPOT &&
        state.truth.forwardDepots &&
        state.truth.forwardDepots[Data.RED_FORWARD_DEPOT] === 'red'
      );
      let goal = depotThreat
        ? Data.RED_DEPOT_HEX
        : holdingForwardDepot
          ? Data.RED_FORWARD_DEPOT // 敵脅威がない限り前進兵站所を手放さない
          : state.turn >= 2 && state.turn <= state.maxTurns - 3
            ? fwdHq
            : mapDef.defaultDeploy.red.hq;
      if (playerRequestedRescue && !depotThreat) {
        goal = repHex || (playerWing === 'right' ? mapDef.defaultDeploy.red.right : mapDef.defaultDeploy.red.left);
        hqReaction = `増援具申を受理：本営旗本隊を${goal}方面の救援へ機動`;
      }
      hqMoveHex = pickBestMoveTowards(hq, goal, reach, state, { preferDefense: true });
      const oldP = Hex.parseId(hq.hex);
      const newP = Hex.parseId(hqMoveHex);
      if (oldP && newP && newP.c > oldP.c) hqAdvancedForward = true;
    }

    let telegramToPlayer = null;
    const myUnitsKnown = Object.values(state.playerMap.units || {}).filter((u) => u.wing === playerWing && u.strength > 0);
    const lowSupply = myUnitsKnown.some((u) => u.ammo <= 45 || u.food <= 45);
    const hasOutboundConvoy = (w) =>
      state.truth.convoys.some((c) => c.side === 'red' && c.status === 'outbound' && c.targetWing === w);
    const hasFreshReturnConvoy = (w) =>
      state.truth.convoys.some((c) => c.side === 'red' && c.status === 'returning' && c.targetWing === w);
    // 小荷駄派遣済み／直近補給済みの場合は「兵站が尽きかけている」却下から除外
    const effectiveLowSupply = lowSupply && !hasOutboundConvoy(playerWing) && !hasFreshReturnConvoy(playerWing);
    const repTurnTag = state.truth.lastPlayerReportTurn ? `[第${state.truth.lastPlayerReportTurn}刻具申]` : '';

    if (lastRep) {
      const depotInDanger = knownEnemies.some((e) => Hex.distance(e.hex, Data.RED_DEPOT_HEX) <= 2);
      const lowTrust = (state.virtue || 70) < 60;
      if (playerRequestedAttack) {
        if (depotInDanger || effectiveLowSupply || lowTrust) {
          const safe = playerWing === 'right' ? kh.southBridge : kh.northHill;
          const reason = depotInDanger
            ? `輜重庫${Data.RED_DEPOT_HEX}が危ない！`
            : effectiveLowSupply
              ? '兵站が尽きかけている！'
              : '先の独断で信頼が揺らいでいる。';
          telegramToPlayer = `【死守】${repTurnTag}却下！${reason}${safe}を固めよ！`;
          hqReaction = `攻撃具申を却下（理由：${reason}）→ ${safe}死守を厳命`;
        } else {
          const tgt = repHex || (playerWing === 'right' ? (Data.WHITE_FORWARD_DEPOT || kh.center) : kh.northBridge);
          telegramToPlayer = `【急進】【独断許】${repTurnTag}採択！${tgt}方面へ一気に叩け！`;
          hqReaction = `攻撃具申を採択：${tgt}への攻撃＆独断許可を発出`;
        }
      } else if (playerRequestedRetreat) {
        const safe = playerWing === 'right' ? mapDef.defaultDeploy.red.right : mapDef.defaultDeploy.red.left;
        telegramToPlayer = `【退避】${repTurnTag}了解！${safe}へ下がり再編せよ、小荷駄を回す！`;
        hqReaction = `退避具申を採択：${safe}への後退許可＆補給手配`;
      } else if (playerRequestedRescue) {
        const tgt = repHex || (playerWing === 'right' ? mapDef.defaultDeploy.red.right : mapDef.defaultDeploy.red.left);
        telegramToPlayer = `【死守】${repTurnTag}了解！本営旗本隊を${tgt}へ急行させる！`;
      } else if (playerRequestedSupply) {
        telegramToPlayer = `【死守】${repTurnTag}補給要請受領！算助が小荷駄を急行させた！`;
        hqReaction = '補給要請を受理：小荷駄隊を最優先派遣';
      } else if (playerAcked) {
        hqReaction = '前線より【了解】着信確認（連携良好）';
      }
    }

    // 本陣前進・他翼優勢・他翼苦戦の戦況共有電文（防音隔室ごしの連携感を強化）
    const aiUnitsNow = redAlive.filter((u) => u.wing === aiWing);
    const aiStrRatio =
      aiUnitsNow.reduce((s, u) => s + u.strength, 0) /
      Math.max(1, state.truth.redUnits.filter((u) => u.wing === aiWing).reduce((s, u) => s + u.maxStrength, 0));
    const aiWingLabel = aiWing === 'right' ? '右翼（楓）' : '左翼（鉄平）';
    const aiWingTag = aiWing === 'right' ? '右翼' : '左翼';

    if (!telegramToPlayer && hqAdvancedForward && state.turn >= 2) {
      telegramToPlayer = `【本陣前進】本営が${hLabel(hqMoveHex)}へ親征！側面を援護せよ！`;
    } else if (!telegramToPlayer && state.turn >= 4 && state.turn % 2 === 0 && aiStrRatio < 0.55) {
      telegramToPlayer = `【${aiWingTag}苦戦】${aiWingLabel}が押されている！敵を引きつけ支えよ！`;
    } else if (!telegramToPlayer && state.turn >= 4 && state.turn % 2 === 0 && aiStrRatio >= 0.85 && (state.lastEval || 50) >= 56) {
      telegramToPlayer = `【${aiWingTag}優勢】${aiWingLabel}が敵を圧倒中！好機を逃さず連携せよ！`;
    }

    if (!telegramToPlayer && (state.turn === 1 || state.turn % 2 === 1 || effectiveLowSupply)) {
      if (playerWing === 'right') {
        if (knownEnemies.some((e) => Hex.distance(e.hex, Data.RED_DEPOT_HEX) <= 2)) {
          telegramToPlayer = `【連絡線】敵が輜重庫${Data.RED_DEPOT_HEX}へ接近！右翼は即刻${mapDef.defaultDeploy.red.hq}方面へ戻り迎撃せよ！`;
        } else if (lowSupply) {
          telegramToPlayer = `【死守】${hLabel(kh.southBridge)}を維持し耐えよ！算助が小荷駄を急行させる！`;
        } else if (state.turn <= 3) {
          telegramToPlayer = `【急進】${hLabel(kh.southBridge)}を奪取し、騎兵で敵南翼の側面を圧迫せよ！`;
        } else if (state.turn <= 6) {
          const raidTgt = Data.WHITE_FORWARD_DEPOT || kh.center;
          telegramToPlayer = `【迂回】${hLabel(raidTgt)}方面を突破し敵連絡線と小荷駄を狙え！無理なら独断可`;
        } else {
          telegramToPlayer = `【急進】終盤戦だ！${kh.southBridge}を押さえ、隙あらば${hLabel(Data.WHITE_DEPOT_HEX)}を衝け！`;
        }
      } else {
        if (knownEnemies.some((e) => Hex.distance(e.hex, Data.RED_DEPOT_HEX) <= 2)) {
          telegramToPlayer = `【連絡線】敵が本陣方面へ浸透！左翼は${mapDef.defaultDeploy.red.left}へ下がり防衛せよ！`;
        } else if (lowSupply) {
          telegramToPlayer = `【死守】${hLabel(kh.northHill)}を固守せよ！算助が小荷駄を手配済みだ！`;
        } else if (state.turn <= 3) {
          telegramToPlayer = `【砲撃】${hLabel(kh.northHill)}へ砲列を敷き、${hLabel(kh.northBridge)}の敵を制圧せよ！`;
        } else if (state.turn <= 6) {
          telegramToPlayer = `【急進】${hLabel(kh.northBridge)}を奪取し${hLabel(kh.eastHill)}の敵砲陣へ圧力をかけよ！`;
        } else {
          telegramToPlayer = `【死守】${hLabel(kh.northHill)}と${hLabel(kh.northBridge)}を最後まで守り抜け！砲撃支援を頼む！`;
        }
      }
    }

    // AI担当のもう片翼への自動方針更新（第6刻以降、担当戦線の敵を掃討済みなら中央・敵前進兵站所へ連動進軍！）
    const aiUnits = redAlive.filter((u) => u.wing === aiWing);
    const aiVisibleEnemies = whiteAlive.filter((e) =>
      aiUnits.some((u) => Combat.canUnitSpot(u, e.hex, weather, Boolean(state.truth.isDusk)))
    );
    const aiPushForward = state.turn >= 6 && aiVisibleEnemies.length === 0;
    const pushTarget = Data.WHITE_FORWARD_DEPOT || kh.center;
    const aiOrder =
      aiWing === 'left'
        ? parseTelegram(
            aiPushForward
              ? `【急進】${pushTarget}へ連動進軍し敵主力を挟撃`
              : state.turn <= 4
                ? `【砲撃】${kh.northHill}から${kh.northBridge}支援`
                : `【死守】${kh.northBridge}と${kh.northHill}を確保`,
            'left'
          )
        : parseTelegram(
            aiPushForward
              ? `【急進】${pushTarget}へ連動進軍し敵連絡線を圧迫`
              : state.turn <= 4
                ? `【迂回】${kh.southBridge}から敵連絡線へ`
                : `【死守】${kh.southBridge}と連絡線を確保`,
            'right'
          );

    // 算助AIによる小荷駄派遣判断（同一翼へのoutbound重複派遣を完全防止！）
    let supplyWing = null;
    if ((playerRequestedSupply || playerRequestedRetreat || effectiveLowSupply) && !hasOutboundConvoy(playerWing)) {
      supplyWing = playerWing;
    } else if (aiUnits.some((u) => u.ammo <= 50 || u.food <= 50) && !hasOutboundConvoy(aiWing)) {
      supplyWing = aiWing;
    }

    return { hqMoveHex, telegramToPlayer, aiOrder, supplyWing, hqReaction, consumedReport: Boolean(lastRep) };
  }

  return {
    parseTelegram,
    decideRedWingActions,
    buildWingReturnTelegram,
    decideHqAiActions,
    decideWhiteActions
  };
})();
