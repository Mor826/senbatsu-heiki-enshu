// 初期化＆ターン進行オーケストレーター（logistics.js / views.js へ責務分離済・スリム構成）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.State = (function () {
  const { Arbiter, Combat, Config, Data, Hex, Logistics, Storage, Utils, Views } = window.Senbatsu;

  const WHITE_DOCTRINES = [
    { id: 'raid', label: '騎兵レイド型' },
    { id: 'artillery', label: '高台砲撃持久型' },
    { id: 'center_push', label: '中央強行渡河型' }
  ];

  function rollTraits(base) {
    const jitter = () => Math.floor(Math.random() * 17) - 8;
    return {
      courage: Utils.clamp(base.courage + jitter(), 20, 95),
      initiative: Utils.clamp(base.initiative + jitter(), 15, 95),
      discipline: Utils.clamp(base.discipline + jitter(), 20, 95)
    };
  }

  function cloneSimple(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function createEmptyPending() {
    return {
      hqMoveHex: null,
      telegramRight: '',
      telegramLeft: '',
      supplyWing: null,
      flareId: null,
      frontlineMode: 'obey',
      unitMoves: {},
      reportToHq: ''
    };
  }

  function createInitialState(role, matchOpts) {
    const opts = matchOpts || {};
    const round = opts.round || 1;
    const rule = Config.ROUND_RULES[round] || Config.ROUND_RULES[1];
    const mapId = opts.mapId || (round === 1 ? 'sagami' : round === 2 ? 'uraga' : 'sekigahara');
    const schoolId = opts.schoolId || 'sagamihara';
    const formationId = rule.enablePrepCustomization ? (opts.formationId || 'standard') : 'standard';
    const splitId = rule.enablePrepCustomization ? (opts.splitId || 'even') : 'even';
    const standingOrderId = rule.enablePrepCustomization ? (opts.standingOrderId || 'standard') : 'standard';

    Data.setActiveMatch({ round, mapId, schoolId });
    const mapDef = Data.ACTIVE_MAP;
    const school = Data.ACTIVE_SCHOOL;
    const kh = mapDef.keyHexes || { northHill: 'D1', northBridge: 'E2', center: 'E3', southBridge: 'E4', eastHill: 'F1' };

    const playerRole = role === 'right' || role === 'left' ? role : 'hq';
    const docPool = (school.doctrinePool && school.doctrinePool.length) ? school.doctrinePool : ['cavalry_raid'];
    const rawDoc = Utils.pickRandom(docPool) || docPool[0];
    const docMap = {
      cavalry_raid: { id: 'raid', label: '騎兵レイド型' },
      hill_artillery: { id: 'artillery', label: '高台砲撃持久型' },
      center_push: { id: 'center_push', label: '中央強行渡河型' }
    };
    const pickedDoc = docMap[rawDoc] || WHITE_DOCTRINES[0];

    const redUnits = Data.buildRedUnits({ mapDef, unitCount: rule.unitCount, formationId, splitId }).map((u) => ({
      ...u, hex: u.startHex, strength: u.maxStrength, routed: false, entrenched: false
    }));
    const whiteUnits = Data.buildWhiteUnits({ mapDef, school, unitCount: rule.unitCount }).map((u) => ({
      ...u, hex: u.startHex, strength: u.maxStrength, routed: false, entrenched: false
    }));

    // 前進兵站所（決勝66ヘックス）の初期所有権
    const forwardDepots = {};
    if (rule.enableForwardDepot) {
      if (mapDef.redForwardDepot) forwardDepots[mapDef.redForwardDepot] = 'red';
      if (mapDef.whiteForwardDepot) forwardDepots[mapDef.whiteForwardDepot] = 'white';
    }

    const convoys = [
      { id: 'RED_SUP_1', side: 'red', label: '紅小荷駄一番', status: 'idle', targetWing: null, hex: Data.RED_DEPOT_HEX, estimatedHex: Data.RED_DEPOT_HEX, path: [], etaTurn: 0, respawnIn: 0, lossConfirmed: false },
      { id: 'RED_SUP_2', side: 'red', label: '紅小荷駄二番', status: 'idle', targetWing: null, hex: Data.RED_DEPOT_HEX, estimatedHex: Data.RED_DEPOT_HEX, path: [], etaTurn: 0, respawnIn: 0, lossConfirmed: false },
      { id: 'WHT_SUP_1', side: 'white', label: '白小荷駄一番', status: 'idle', targetWing: null, hex: Data.WHITE_DEPOT_HEX, estimatedHex: Data.WHITE_DEPOT_HEX, path: [], etaTurn: 0, respawnIn: 0, lossConfirmed: false },
      { id: 'WHT_SUP_2', side: 'white', label: '白小荷駄二番', status: 'idle', targetWing: null, hex: Data.WHITE_DEPOT_HEX, estimatedHex: Data.WHITE_DEPOT_HEX, path: [], etaTurn: 0, respawnIn: 0, lossConfirmed: false }
    ];

    const initialUnitsMap = {};
    for (const u of redUnits) {
      initialUnitsMap[u.id] = {
        id: u.id, name: u.name, short: u.short, wing: u.wing, unitType: u.unitType,
        hex: u.hex, strength: u.strength, maxStrength: u.maxStrength, ammo: u.ammo, food: u.food,
        entrenched: false, reportedTurn: 0, directSight: u.id === 'RED_HQ'
      };
    }

    const deployTurns = rule.deployTurns || 2;
    const state = {
      turn: 0,
      round,
      rule: cloneSimple(rule),
      mapId: mapDef.id,
      schoolId: school.id,
      formationId,
      splitId,
      standingOrderId,
      role: playerRole,
      phase: 'deploy',
      maxTurns: rule.maxTurns || Config.MAX_TURNS,
      ended: false,
      resultType: null,
      resultTitle: '',
      resultSummary: '',
      virtue: 70,
      flaresLeft: Config.MAX_FLARES,
      enemyFlaresLeft: rule.enableEnemyFlares ? 2 : 0,
      lastEval: 50,
      weatherTriggeredCount: 0,
      pending: createEmptyPending(),

      truth: {
        weather: 'clear',
        weatherTurnsLeft: 0,
        isDusk: false,
        whiteDoctrine: pickedDoc.id,
        whiteDoctrineLabel: pickedDoc.label,
        lastPlayerReportToHq: '',
        redUnits,
        whiteUnits,
        convoys,
        forwardDepots,
        redDepotHoldTurns: 0,
        whiteDepotHoldTurns: 0,
        wings: {
          right: {
            commanderId: 'kaede',
            traits: rollTraits(Data.CHARACTERS.kaede.frontlineTraits),
            activeOrder: { raw: `【死守】${kh.southBridge}`, wing: 'right', posture: 'defend', targetHex: kh.southBridge, freeHand: false },
            locConnected: true, locDelay: 1, locPath: [Data.RED_DEPOT_HEX, mapDef.redStart.rInf]
          },
          left: {
            commanderId: 'teppei',
            traits: rollTraits(Data.CHARACTERS.teppei.frontlineTraits),
            activeOrder: { raw: `【死守】${kh.northBridge}`, wing: 'left', posture: 'defend', targetHex: kh.northBridge, freeHand: false },
            locConnected: true, locDelay: 1, locPath: [Data.RED_DEPOT_HEX, mapDef.redStart.lInf]
          }
        },
        telegramQueue: [],
        reportQueue: []
      },

      playerMap: {
        units: initialUnitsMap,
        enemies: {},
        convoys: [],
        pendingTelegrams: [],
        wingEst: {
          right: { estConnected: true, estDelay: 0, estPath: [Data.RED_DEPOT_HEX, mapDef.redStart.rInf], lastReportTurn: 0, missedAlert: false },
          left: { estConnected: true, estDelay: 0, estPath: [Data.RED_DEPOT_HEX, mapDef.redStart.lInf], lastReportTurn: 0, missedAlert: false }
        },
        alerts: [],
        hqAdvice: {
          ayane: `${rule.label}・軍令状開封！相手は${school.shortName}（${school.traitName}）よ。まずは${deployTurns}刻の初期布陣で要衝を押さえましょう！`,
          kuroki: `布陣${deployTurns}刻は兵糧消費ゼロだ。${rule.enableEntrench ? '余裕をもって着陣した部隊は【野戦築城(防+10)】を固められるぞ！' : `輜重庫（${Data.RED_DEPOT_HEX}）の小荷駄2縦列、いつでも発進可能だ。`}`
        },
        lastReturnTelegram: null
      },

      frontline: {
        units: [],
        visibleOtherAllies: [],
        enemies: [],
        convoys: [],
        receivedOrder: {
          text:
            playerRole === 'right'
              ? `【死守】${kh.southBridge}方面へ展開し、敵の南側機動に備えよ！（綾音総大将）`
              : `【砲撃】${kh.northHill}へ砲列を敷き、${kh.northBridge}を睨め！（綾音総大将）`,
          sentTurn: 0,
          receivedTurn: 0,
          parsed: Arbiter.parseTelegram(
            playerRole === 'right' ? `【死守】${kh.southBridge}` : `【砲撃】${kh.northHill}`,
            playerRole === 'left' ? 'left' : 'right'
          )
        },
        recommendedMoves: {},
        orderTargetHex: playerRole === 'right' ? kh.southBridge : kh.northBridge,
        locCut: false,
        penaltyExempt: false,
        autonomousCount: 0
      },

      roomLog:
        playerRole === 'hq'
          ? [
              { turn: 0, speaker: 'ayane', text: `防音隔室、封鎖完了！${mapDef.name}（${rule.shortLabel}）の開戦前よ。まずは初期布陣電文で自軍側のどこを押さえるか指示してね。` },
              { turn: 0, speaker: 'kuroki', text: `布陣の${deployTurns}刻は兵糧消費ゼロ。${rule.enableEntrench ? '早着して待機した隊は野戦築城（防+10）を築くぞ。' : ''}迷ったら「おまかせ初期布陣」で開戦しよう。` }
            ]
          : [
              { turn: 0, speaker: 'ayane', text: `【本営・綾音総大将より初期軍令】${playerRole === 'right' ? `右翼を任せるわ次郎！まずは${kh.southBridge}方面へ布陣して敵情を探って。` : `左翼を任せるわ次郎！まずは${kh.northHill}と${kh.northBridge}方面へ布陣して。`}` },
              { turn: 0, speaker: 'kuroki', text: '【本営・算助より】前線陣幕からは周囲2〜3マスしか見えない。弾薬や兵糧が苦しくなったら40文字返電で「小荷駄求」と飛ばしてくれ！' }
            ],

      history: []
    };

    Logistics.updateAllLoc(state);
    Views.refreshPlayerMapDirect(state);
    Views.refreshFrontlineView(state);
    Views.captureSnapshot(state, { stage: 'deploy_start' });
    return state;
  }

  // 初期布陣フェーズ実行（2〜3刻自動展開 → 余裕着で野戦築城 → 敵影確認＆肉声返電 → 本戦開始）
  function executeDeployment(state) {
    if (state.phase !== 'deploy' || state.ended) return state;

    const mapDef = Data.ACTIVE_MAP;
    const rule = state.rule || Config.ROUND_RULES[1];
    const deployTurns = rule.deployTurns || 2;
    const maxRedCol = mapDef.cols === 11 ? 4 : 3; // 45hex: A..D(0..3), 66hex: A..E(0..4)
    const minWhiteCol = mapDef.cols === 11 ? 6 : 5; // 45hex: F..I(5..8), 66hex: G..K(6..10)

    const roomLogs = [];
    for (const wingId of ['right', 'left']) {
      const txt = wingId === 'right' ? state.pending.telegramRight : state.pending.telegramLeft;
      const trimmed = String(txt || '').trim().slice(0, Config.MAX_TELEGRAM_LEN);
      if (trimmed) {
        const parsed = Arbiter.parseTelegram(trimmed, wingId);
        if (parsed) state.truth.wings[wingId].activeOrder = parsed;
      }
    }

    const hq = state.truth.redUnits.find((u) => u.id === 'RED_HQ');
    const desiredHqHex = state.pending.hqMoveHex || mapDef.defaultDeploy.red.hq;

    const moveWithinSide = (unitList, moves, maxCol, minCol) => {
      const movedIds = new Set();
      for (const m of moves) {
        const u = unitList.find((x) => x.id === m.unitId);
        if (!u || u.strength <= 0 || !m.toHex || m.toHex === u.hex) continue;
        const p = Hex.parseId(m.toHex);
        if (!p) continue;
        if (maxCol !== null && p.c > maxCol) continue;
        if (minCol !== null && p.c < minCol) continue;
        const allyCount = unitList.filter((x) => x.id !== u.id && x.strength > 0 && x.hex === m.toHex).length;
        if (allyCount >= 2) continue;
        u.hex = m.toHex;
        movedIds.add(u.id);
      }
      return movedIds;
    };

    let lastStepMoved = new Set();
    for (let step = 0; step < deployTurns; step++) {
      const stepMoved = new Set();
      if (hq && hq.strength > 0 && desiredHqHex && hq.hex !== desiredHqHex) {
        const p = Hex.parseId(desiredHqHex);
        if (p && p.c <= maxRedCol) {
          const reach = Hex.getReachableHexes(hq, Data.HEX_MAP, [], state.truth.redUnits, { weather: 'clear' });
          let best = hq.hex;
          let bestD = Hex.distance(hq.hex, desiredHqHex);
          for (const r of reach) {
            const rp = Hex.parseId(r.hex);
            if (!rp || rp.c > maxRedCol) continue;
            const d = Hex.distance(r.hex, desiredHqHex);
            if (d < bestD) { bestD = d; best = r.hex; }
          }
          if (best !== hq.hex) {
            hq.hex = best;
            stepMoved.add(hq.id);
          }
        }
      }

      const rightDec = Arbiter.decideRedWingActions('right', state);
      const leftDec = Arbiter.decideRedWingActions('left', state);
      for (const id of moveWithinSide(state.truth.redUnits, [...rightDec.moves, ...leftDec.moves], maxRedCol, null)) {
        stepMoved.add(id);
      }

      const whiteDec = Arbiter.decideWhiteActions(state);
      for (const id of moveWithinSide(state.truth.whiteUnits, whiteDec.moves, null, minWhiteCol)) {
        stepMoved.add(id);
      }
      lastStepMoved = stepMoved;
    }

    // 2回戦〜：初期布陣の最終刻に移動せず余裕着・待機していた部隊へ「野戦築城（防+10）」を自動付与
    const entrenchedUnits = [];
    if (rule.enableEntrench) {
      for (const u of [...state.truth.redUnits, ...state.truth.whiteUnits]) {
        if (u.strength > 0 && !lastStepMoved.has(u.id) && u.hex !== u.startHex) {
          u.entrenched = true;
          entrenchedUnits.push({ id: u.id, side: u.side, short: u.short, name: u.name, hex: u.hex });
        }
      }
      const redEnt = entrenchedUnits.filter((e) => e.side === 'red');
      if (redEnt.length > 0) {
        roomLogs.push({
          turn: 0,
          speaker: 'ayane',
          text: `余裕をもって着陣した ${redEnt.map((e) => `${e.short}(${e.hex})`).join('・')} が【野戦築城（防御+10）】を完了したわ！移動するまで堅固な陣地になるわよ。`
        });
      }
    }

    state.phase = 'battle';
    state.pending = createEmptyPending();
    Logistics.updateAllLoc(state);

    for (const u of state.truth.redUnits) {
      state.playerMap.units[u.id] = {
        id: u.id, name: u.name, short: u.short, wing: u.wing, unitType: u.unitType,
        hex: u.hex, strength: u.strength, maxStrength: u.maxStrength, ammo: u.ammo, food: u.food,
        entrenched: Boolean(u.entrenched), reportedTurn: 0, directSight: u.id === 'RED_HQ'
      };
    }

    let totalSpotted = 0;
    for (const wingId of ['right', 'left']) {
      const wingUnits = state.truth.redUnits.filter((u) => u.wing === wingId && u.strength > 0);
      const spotted = state.truth.whiteUnits.filter(
        (e) => e.strength > 0 && wingUnits.some((u) => Combat.canUnitSpot(u, e.hex, state.truth.weather, false))
      );
      totalSpotted += spotted.length;
      for (const e of spotted) {
        state.playerMap.enemies[e.id] = {
          id: e.id, short: e.short, name: e.name, unitType: e.unitType, hex: e.hex,
          entrenched: Boolean(e.entrenched), strengthApprox: '充実', reportedTurn: 0, directSight: false
        };
      }
      const anchor = wingUnits[0];
      const msg =
        wingId === 'right'
          ? spotted.length
            ? `【右翼布陣完了】${anchor.hex}展開！対岸${spotted[0].hex}に${spotted[0].short}を視認したよ、いつでも行けるわ！`
            : `【右翼布陣完了】${anchor.hex}展開。視認範囲に敵影なし！南岸は静かだね、次の下知を待ってるよ！`
          : spotted.length
            ? `【左翼布陣完了】${anchor.hex}布陣。${spotted[0].hex}に${spotted[0].short}を確認、砲列の照準を合わせる。`
            : `【左翼布陣完了】${anchor.hex}布陣。視認範囲に敵影なし。静かすぎるな……警戒を続ける。`;
      if (state.role === 'hq' || state.role === wingId) {
        roomLogs.push({ turn: 0, speaker: wingId === 'right' ? 'kaede' : 'teppei', text: msg });
      }
    }

    const summaryAdv =
      totalSpotted > 0
        ? '両翼の布陣完了！対岸に敵の先鋒を視認したわ。ここから本戦・第一刻、いよいよ本番よ！'
        : '両翼の布陣完了、視認範囲に敵影なし。敵が北と南のどちらに厚いかまだ不明よ——慎重に第一刻を踏み出しましょう！';
    state.playerMap.hqAdvice = {
      ayane: summaryAdv,
      kuroki: `推定連絡線は右翼遅${state.playerMap.wingEst.right.estDelay}・左翼遅${state.playerMap.wingEst.left.estDelay}。輜重庫（${Data.RED_DEPOT_HEX}）の小荷駄2縦列、いつでも発進可能だ。`
    };
    const latestWingLog = [...roomLogs].reverse().find((l) => l.speaker === 'kaede' || l.speaker === 'teppei');
    if (latestWingLog) state.playerMap.lastReturnTelegram = { speaker: latestWingLog.speaker, text: latestWingLog.text };
    roomLogs.push({ turn: 0, speaker: 'ayane', text: summaryAdv });

    Views.refreshPlayerMapDirect(state);
    Views.refreshFrontlineView(state);
    state.roomLog.push(...roomLogs);
    Views.captureSnapshot(state, { stage: 'deploy_done', hqMoved: hq && hq.hex !== Data.RED_DEPOT_HEX, entrenchedUnits });
    Storage.save(state);
    return state;
  }

  // 本営隔室の参謀2名（桐原先輩・黒木）の毎刻進言を更新
  function updateHqStaffAdvice(state, roomLogs) {
    if (state.ended || state.role !== 'hq') return;
    const units = Object.values(state.playerMap.units || {}).filter((u) => u.strength > 0);
    const enemies = Object.values(state.playerMap.enemies || {});
    const hqU = state.playerMap.units.RED_HQ;
    const rEst = state.playerMap.wingEst.right;
    const lEst = state.playerMap.wingEst.left;

    const kh = (Data.ACTIVE_MAP && Data.ACTIVE_MAP.keyHexes) || { northHill: 'D1', northBridge: 'E2', center: 'E3', southBridge: 'E4', eastHill: 'F1' };
    const lblOf = (hid) => (Data.HEX_MAP[hid] ? `${Data.HEX_MAP[hid].shortLabel || Data.HEX_MAP[hid].label}(${hid})` : hid);

    let ayaneMsg = `第${state.turn}刻終了。${lblOf(kh.northBridge)}・${lblOf(kh.southBridge)}と${lblOf(kh.northHill)}の支配を意識して次の40文字電文を組み立てましょう。`;
    const nearDepotThreat = enemies.find((e) => Hex.distance(e.hex, Data.RED_DEPOT_HEX) <= 2);
    const weakEnemy = enemies.find((e) => e.strengthApprox === '寡兵');
    const cavEnemy = enemies.find((e) => e.unitType === 'cavalry');
    if (nearDepotThreat) {
      ayaneMsg = `危ないわ！${nearDepotThreat.hex}に${nearDepotThreat.short}が迫っているのを確認。移動本営か右翼で輜重庫（${Data.RED_DEPOT_HEX}）を守って！`;
    } else if (rEst.missedAlert || lEst.missedAlert) {
      const wName = rEst.missedAlert ? '右翼（楓）' : '左翼（鉄平）';
      ayaneMsg = `${wName}への電文が未着よ！連絡線が切られている可能性が高いわ。本営で迎撃するか、非常時の狼煙を検討して！`;
    } else if (state.truth.weather !== 'clear' && state.turn === 5) {
      const w = Config.WEATHERS[state.truth.weather];
      ayaneMsg = `審判長から『${w.name}』の天候札！${w.desc} 戦術を切り替える好機よ。`;
    } else if (cavEnemy) {
      ayaneMsg = `${cavEnemy.hex}に敵騎兵の報告あり！連絡線と小荷駄を狙ってくるはず、南岸の警戒を怠らないで。`;
    } else if (weakEnemy) {
      ayaneMsg = `${weakEnemy.hex}の${weakEnemy.short}は「寡兵」との報告よ！一気に押し込んで撃破する好機だわ！`;
    } else if (hqU && Hex.distance(hqU.hex, kh.northBridge) >= 3 && state.turn >= 2 && state.turn <= 6) {
      ayaneMsg = '余裕があれば移動本営を少し前へ押し上げて、前線への遅延短縮と視界確保を狙うのも手よ。';
    }

    let kurokiMsg = `兵站は概ね良好。推定連絡線は右翼遅${rEst.estDelay}・左翼遅${lEst.estDelay}だ。`;
    const lowAmmoUnit = units.find((u) => !u.isHQ && u.ammo <= 35);
    const lowFoodUnit = units.find((u) => !u.isHQ && u.food <= 35);
    const idleConvoys = state.truth.convoys.filter((c) => c.side === 'red' && c.status === 'idle').length;
    const overdueConvoy = (state.playerMap.convoys || []).find((c) => c.status === 'overdue');
    if (overdueConvoy) {
      kurokiMsg = `警告：${overdueConvoy.label}が予定刻を過ぎても未着だ。敵騎兵に襲撃された公算が高い、護衛なしで送るなよ。`;
    } else if (lowFoodUnit || lowAmmoUnit) {
      const targetU = lowFoodUnit || lowAmmoUnit;
      const wLabel = targetU.wing === 'right' ? '右翼（楓）' : '左翼（鉄平）';
      kurokiMsg =
        idleConvoys > 0
          ? `${targetU.short}が弾薬${targetU.ammo}・兵糧${targetU.food}まで低下している。待機中の小荷駄を${wLabel}へ派遣すべきだ！`
          : `${targetU.short}の兵站（弾${targetU.ammo}/糧${targetU.food}）が逼迫中。小荷駄が戻り次第すぐ補給するぞ、無理攻めは禁物だ。`;
    } else if (rEst.estDelay >= 2 || lEst.estDelay >= 2) {
      kurokiMsg = '前線との距離が開き、推定遅延が2刻に延びている。先読みした40文字電文か、本営前進で遅延を縮めろ。';
    }

    state.playerMap.hqAdvice = { ayane: ayaneMsg, kuroki: kurokiMsg };
    const wingReply = [...roomLogs].reverse().find((l) => l.speaker === 'kaede' || l.speaker === 'teppei');
    if (wingReply) state.playerMap.lastReturnTelegram = { speaker: wingReply.speaker, text: wingReply.text };
    else if (rEst.missedAlert || lEst.missedAlert) state.playerMap.lastReturnTelegram = null;
  }

  // 1刻進行オーケストレーター
  function advanceTurn(state) {
    if (state.ended) return state;

    state.turn += 1;
    state.playerMap.alerts = [];

    const rule = state.rule || Config.ROUND_RULES[1];
    const whiteBonuses = rule.enableSchoolTraits ? (Data.ACTIVE_SCHOOL.bonuses || {}) : {};
    const roomLogs = [];
    const telegramEvents = [];
    const returnReports = [];
    const convoyAmbush = [];
    const forwardDepotEvents = [];
    const combatHighlights = [];
    const autonomousNotes = [];
    let weatherChangedTo = null;
    let duskStarted = false;
    let flareUsed = null;
    let enemyFlareUsed = null;
    let hqMoved = false;
    let hqMoveDir = 'lateral';

    // 1. 審判長の天候札（2回戦：第5刻に1回／3回戦決勝：第5刻と第9刻に最大2回）
    const weatherTriggerTurns = rule.maxWeatherChanges >= 2 ? [5, 9] : rule.maxWeatherChanges === 1 ? [5] : [];
    if (rule.enableWeather && weatherTriggerTurns.includes(state.turn) && (state.weatherTriggeredCount || 0) < rule.maxWeatherChanges) {
      state.weatherTriggeredCount = (state.weatherTriggeredCount || 0) + 1;
      const pool = ['fog', 'rain', 'wind'].filter((wId) => wId !== state.truth.weather);
      const picked = Utils.pickRandom(pool) || 'fog';
      state.truth.weather = picked;
      state.truth.weatherTurnsLeft = 3;
      weatherChangedTo = picked;
      const w = Config.WEATHERS[picked];
      roomLogs.push({ turn: state.turn, speaker: 'system', text: `【審判長・天候札宣言】「${w.icon} ${w.name}」が宣言された！（${w.desc}）` });
    } else if (state.truth.weatherTurnsLeft > 0) {
      state.truth.weatherTurnsLeft -= 1;
      if (state.truth.weatherTurnsLeft === 0) {
        state.truth.weather = 'clear';
        roomLogs.push({ turn: state.turn, speaker: 'system', text: '【審判長】天候が「☀️ 晴天（標準）」へ回復した。' });
      }
    }

    // 1b. 決勝終盤の「薄暮」（第10刻〜：全隊視界-1）
    if (rule.enableDusk && !state.truth.isDusk && state.turn >= (rule.duskStartTurn || 10)) {
      state.truth.isDusk = true;
      duskStarted = true;
      roomLogs.push({ turn: state.turn, speaker: 'system', text: '【審判長・日没宣言】「🌇 薄暮」へ移行！全隊の視界が-1され、終盤の奇襲戦へ突入する！' });
    }

    const isFrontline = state.role === 'right' || state.role === 'left';
    const hqAi = isFrontline ? Arbiter.decideHqAiActions(state) : null;

    // 2. 移動本営の移動
    const hq = state.truth.redUnits.find((u) => u.id === 'RED_HQ');
    const targetHqHex = isFrontline ? hqAi.hqMoveHex : state.pending.hqMoveHex;
    if (hq && hq.strength > 0 && targetHqHex && targetHqHex !== hq.hex) {
      const whiteAlive = state.truth.whiteUnits.filter((u) => u.strength > 0 && !u.routed);
      const redAlive = state.truth.redUnits.filter((u) => u.strength > 0 && !u.routed);
      const reach = Hex.getReachableHexes(hq, Data.HEX_MAP, whiteAlive, redAlive, { weather: state.truth.weather });
      if (reach.some((r) => r.hex === targetHqHex && !r.isEnemyHex)) {
        const oldHex = hq.hex;
        const oldP = Hex.parseId(oldHex);
        const newP = Hex.parseId(targetHqHex);
        hq.hex = targetHqHex;
        hq.entrenched = false; // 本営移動時も野戦築城バフを解除
        hqMoved = true;
        if (oldP && newP) hqMoveDir = newP.c > oldP.c ? 'forward' : newP.c < oldP.c ? 'retreat' : 'lateral';
        if (!isFrontline) {
          roomLogs.push({
            turn: state.turn,
            speaker: 'ayane',
            text:
              hqMoveDir === 'retreat'
                ? `総大将本営、${oldHex}から${hq.hex}（${Data.HEX_MAP[hq.hex].label}）へ後退し輜重庫の守りを固めたわ！`
                : `総大将本営、${oldHex}から${hq.hex}（${Data.HEX_MAP[hq.hex].label}）へ親征移動完了！前線との距離が変わるわね。`
          });
        }
      } else if (!isFrontline) {
        roomLogs.push({ turn: state.turn, speaker: 'ayane', text: `本営の${targetHqHex}への移動は途中の敵部隊・ZOCに阻まれて停止したわ！警戒して！` });
      }
    }

    // 3. 連絡線再計算 ＆ 4. 狼煙
    Logistics.updateAllLoc(state);
    if (!isFrontline && state.pending.flareId && state.flaresLeft > 0) {
      const f = Config.FLARE_SIGNALS.find((x) => x.id === state.pending.flareId);
      if (f) {
        state.flaresLeft -= 1;
        flareUsed = f;
        for (const wingId of ['right', 'left']) {
          state.truth.wings[wingId].activeOrder = {
            raw: `【狼煙:${f.short}】`, wing: wingId,
            posture: f.intent === 'freehand' ? 'advance' : f.intent,
            targetHex: null, freeHand: f.intent === 'freehand'
          };
        }
        roomLogs.push({ turn: state.turn, speaker: 'system', text: `🔥 非常信号【${f.short}】の狼煙を打ち上げた！連絡線の有無を問わず、即刻両翼へ伝達！` });
      }
    }

    // 5. 電文キュー投入 ＆ プレイヤー返電処理
    if (!isFrontline) {
      for (const wingId of ['right', 'left']) {
        const txt = wingId === 'right' ? state.pending.telegramRight : state.pending.telegramLeft;
        const trimmed = String(txt || '').trim().slice(0, Config.MAX_TELEGRAM_LEN);
        if (!trimmed) continue;
        const wingState = state.truth.wings[wingId];
        const estDelay = state.playerMap.wingEst[wingId].estDelay;
        const actualDelay = wingState.locConnected ? wingState.locDelay : Math.min(2, Math.max(1, estDelay));
        state.truth.telegramQueue.push({
          id: `TG_${state.turn}_${wingId}`, wing: wingId, text: trimmed,
          sentTurn: state.turn, arriveTurn: state.turn + actualDelay,
          path: cloneSimple(wingState.locPath || []), status: 'inflight'
        });
      }
    } else {
      if (hqAi.telegramToPlayer) {
        const wingState = state.truth.wings[state.role];
        const actualDelay = wingState.locConnected ? Math.max(1, wingState.locDelay) : 1;
        state.truth.telegramQueue.push({
          id: `TG_HQ_${state.turn}_${state.role}`, wing: state.role,
          text: hqAi.telegramToPlayer.slice(0, Config.MAX_TELEGRAM_LEN),
          sentTurn: state.turn, arriveTurn: state.turn + actualDelay,
          path: cloneSimple(wingState.locPath || []), status: 'inflight'
        });
      }
      const aiWing = state.role === 'right' ? 'left' : 'right';
      if (hqAi.aiOrder) state.truth.wings[aiWing].activeOrder = hqAi.aiOrder;
      if (hqAi.consumedReport) state.truth.lastPlayerReportToHq = '';

      const repTxt = String(state.pending.reportToHq || '').trim().slice(0, Config.MAX_TELEGRAM_LEN);
      if (repTxt) {
        if (state.truth.wings[state.role].locConnected) {
          state.truth.lastPlayerReportToHq = repTxt;
          state.truth.lastPlayerReportTurn = state.turn;
          returnReports.push({ from: state.role, status: 'delivered', text: repTxt });
          if (/(了解|承知)/.test(repTxt) && (state.frontline.ackBonusCount || 0) < 4) {
            state.frontline.ackBonusCount = (state.frontline.ackBonusCount || 0) + 1;
            state.virtue = Utils.clamp(state.virtue + 1, 0, 100);
            roomLogs.push({ turn: state.turn, speaker: 'jiro', text: `【本営へ了解返電】「${repTxt}」（通信確認＆規律+1）` });
          } else {
            roomLogs.push({ turn: state.turn, speaker: 'jiro', text: `【本営へ返電発出】「${repTxt}」` });
          }
        } else {
          returnReports.push({ from: state.role, status: 'intercepted', text: repTxt });
          telegramEvents.push({ wing: state.role, text: repTxt, status: 'intercepted', path: [] });
          state.playerMap.wingEst[state.role].missedAlert = true;
          roomLogs.push({ turn: state.turn, speaker: 'system', text: `⚠️ 本営宛の返電「${repTxt}」は連絡線遮断により未着（伝令討死）となった模様！` });
        }
      }
    }

    // 6. 下り電文キューの到着・討死判定
    const nextQueue = [];
    for (const tg of state.truth.telegramQueue) {
      if (tg.arriveTurn > state.turn) { nextQueue.push(tg); continue; }
      const wingState = state.truth.wings[tg.wing];
      const wLabel = tg.wing === 'right' ? '右翼（楓）' : '左翼（鉄平）';
      if (!wingState.locConnected) {
        telegramEvents.push({ wing: tg.wing, text: tg.text, status: 'intercepted', path: tg.path });
        state.playerMap.wingEst[tg.wing].missedAlert = true;
        if (!isFrontline) {
          state.playerMap.alerts.push(`⚠️ ${wLabel}宛の電文「${tg.text}」が予定刻を過ぎても未着！（伝令討死の恐れ）`);
          roomLogs.push({ turn: state.turn, speaker: 'kuroki', text: `まずいぞ次郎！第${tg.sentTurn}刻に送った${wLabel}宛の電文が未着だ。連絡線上で敵騎兵に討ち取られた公算が大きい！` });
        } else if (tg.wing === state.role) {
          state.playerMap.alerts.push('⚠️ 本営からの早馬が途絶！緊急独断専行（ペナルティ免除）が解禁されています。');
        }
      } else {
        const parsed = Arbiter.parseTelegram(tg.text, tg.wing);
        if (parsed) wingState.activeOrder = parsed;
        telegramEvents.push({ wing: tg.wing, text: tg.text, status: 'delivered', path: cloneSimple(wingState.locPath) });
        state.playerMap.wingEst[tg.wing].missedAlert = false;
        if (!isFrontline) {
          roomLogs.push({ turn: state.turn, speaker: 'kuroki', text: `${wLabel}より着信確認：「${tg.text}」を受領したとのことだ。` });
        } else if (tg.wing === state.role) {
          state.frontline.receivedOrder = { text: tg.text, sentTurn: tg.sentTurn, receivedTurn: state.turn, parsed };
          roomLogs.push({ turn: state.turn, speaker: 'ayane', text: `【本営・綾音総大将より電文着信（第${tg.sentTurn}刻発）】「${tg.text}」` });
        }
      }
    }
    state.truth.telegramQueue = nextQueue;

    // 7. 小荷駄派遣（前進兵站所があればそこから発進・同一翼への二重派遣防止ガード付き）
    const supplyTargetWing = isFrontline ? hqAi.supplyWing : state.pending.supplyWing;
    const alreadyOutboundForWing =
      supplyTargetWing &&
      state.truth.convoys.some((c) => c.side === 'red' && c.status === 'outbound' && c.targetWing === supplyTargetWing);
    if (supplyTargetWing && !(isFrontline && alreadyOutboundForWing)) {
      const idleConvoy = state.truth.convoys.find((c) => c.side === 'red' && c.status === 'idle');
      if (idleConvoy) {
        const startDepot = Logistics.getActiveDepotHex(state, 'red');
        const anchor = Logistics.getWingAnchorHex(Object.values(state.playerMap.units), supplyTargetWing, startDepot) || startDepot;
        idleConvoy.status = 'outbound';
        idleConvoy.targetWing = supplyTargetWing;
        idleConvoy.hex = startDepot;
        idleConvoy.estimatedHex = startDepot;
        idleConvoy.etaTurn = state.turn + Math.max(1, Math.ceil(Hex.distance(startDepot, anchor) / 2));
        idleConvoy.lossConfirmed = false;
        if (!isFrontline) {
          const wName = supplyTargetWing === 'right' ? '右翼（楓）' : '左翼（鉄平）';
          roomLogs.push({ turn: state.turn, speaker: 'kuroki', text: `${idleConvoy.label}を拠点（${startDepot}）より${wName}へ発進させた（到着予定：第${idleConvoy.etaTurn}刻）。` });
        }
      }
    }

    // 8. 前線移動 ＆ 独断専行判定
    let playerDeclaredAutonomous = false;
    let playerWingPreStr = 0;
    let redMoves = [];

    if (!isFrontline) {
      const rightDec = Arbiter.decideRedWingActions('right', state);
      const leftDec = Arbiter.decideRedWingActions('left', state);
      if (rightDec.autonomousNote) autonomousNotes.push(rightDec.autonomousNote);
      if (leftDec.autonomousNote) autonomousNotes.push(leftDec.autonomousNote);
      redMoves = [...rightDec.moves, ...leftDec.moves];
    } else {
      const playerWing = state.role;
      const aiWing = playerWing === 'right' ? 'left' : 'right';
      const aiDec = Arbiter.decideRedWingActions(aiWing, state);
      if (aiDec.autonomousNote) autonomousNotes.push(aiDec.autonomousNote);

      const myUnits = state.truth.redUnits.filter((u) => u.wing === playerWing && u.strength > 0);
      playerWingPreStr = myUnits.reduce((s, u) => s + u.strength, 0);

      const playerMoves = [];
      let anyOutside = state.pending.frontlineMode === 'autonomous';
      for (const u of myUnits) {
        const recHex = (state.frontline.recommendedMoves && state.frontline.recommendedMoves[u.id]) || u.hex;
        const chosen = (state.pending.unitMoves && state.pending.unitMoves[u.id]) || recHex;
        if (!Views.isWithinOrderDiscretion(state, u, chosen)) anyOutside = true;
        playerMoves.push({ unitId: u.id, toHex: chosen });
      }

      if (anyOutside) {
        playerDeclaredAutonomous = true;
        state.frontline.autonomousCount += 1;
        if (!state.frontline.penaltyExempt) {
          const pen = state.standingOrderId === 'opportunistic' ? 1 : 3;
          state.virtue = Utils.clamp(state.virtue - pen, 0, 100);
        }
        const wTitle = playerWing === 'right' ? '右翼侍大将・次郎' : '左翼侍大将・次郎';
        const exemptTag = state.frontline.penaltyExempt ? '（緊急独断・免責）' : '（全責任負担）';
        autonomousNotes.push(`${wTitle}が本営電文の裁量枠を越え【独断専行】を宣言${exemptTag}！`);
        roomLogs.push({ turn: state.turn, speaker: 'system', text: `⚡ 独断専行宣言${exemptTag}：本営命令の枠を越え、前線独自の判断で機動を開始！` });
      } else {
        state.virtue = Utils.clamp(state.virtue + 1, 0, 100);
      }
      redMoves = [...playerMoves, ...aiDec.moves];
    }

    // 8b. 決勝：敵総大将の非常信号「狼煙」発動判定（劣勢なら逆転の総攻撃、優勢なら逃げ切りの死守徹底）
    if (rule.enableEnemyFlares && (state.enemyFlaresLeft || 0) > 0 && (state.turn === 6 || state.turn === 10)) {
      const evNow = Views.computeEvalScore(state);
      const isDefendFlare = state.turn === 10 ? evNow <= 48 : evNow >= 56;
      const flareLabel = isDefendFlare ? '本営救援・死守徹底' : '全軍攻勢・総攻撃';
      state.enemyFlaresLeft -= 1;
      state.truth.whiteFlareMode = isDefendFlare ? 'defend' : 'attack';
      enemyFlareUsed = { short: flareLabel, school: Data.ACTIVE_SCHOOL.shortName, commander: Data.ACTIVE_SCHOOL.commander };
      // 敵狼煙の即時効果：白軍全生存隊の士気・弾薬を微回復し、防音室へ目視アラート
      for (const wu of state.truth.whiteUnits) {
        if (wu.strength > 0) wu.ammo = Utils.clamp(wu.ammo + 10, 0, 100);
      }
      roomLogs.push({
        turn: state.turn,
        speaker: 'system',
        text: `🔥 【敵陣狼煙視認】${Data.ACTIVE_SCHOOL.shortName}陣地より非常信号の狼煙が上がった！（意図は不明——敵の急変に警戒せよ）`
      });
    }

    const whiteDec = Arbiter.decideWhiteActions(state);
    if (whiteDec.supplyWing) {
      const wConvoy = state.truth.convoys.find((c) => c.side === 'white' && c.status === 'idle');
      if (wConvoy) {
        wConvoy.status = 'outbound';
        wConvoy.targetWing = whiteDec.supplyWing;
        wConvoy.hex = Logistics.getActiveDepotHex(state, 'white');
      }
    }

    const applyMoves = (unitList, enemyList, moves, moveOpts) => {
      const aliveEnemies = enemyList.filter((e) => e.strength > 0 && !e.routed);
      for (const m of moves) {
        const u = unitList.find((x) => x.id === m.unitId);
        if (!u || u.strength <= 0 || !m.toHex || m.toHex === u.hex) continue;
        // 真の敵ZOCで再検証（未視認の敵ZOCすり抜けを防止し、阻まれた場合は目的地に最も近い到達可能マスで停止）
        const aliveAllies = unitList.filter((a) => a.strength > 0 && !a.routed);
        const trueReach = Hex.getReachableHexes(u, Data.HEX_MAP, aliveEnemies, aliveAllies, moveOpts || {});
        const validReach = trueReach.filter(
          (r) =>
            !r.isEnemyHex &&
            !aliveEnemies.some((e) => e.hex === r.hex) &&
            unitList.filter((a) => a.id !== u.id && a.strength > 0 && a.hex === r.hex).length < 2
        );
        let finalHex = null;
        if (validReach.some((r) => r.hex === m.toHex)) {
          finalHex = m.toHex;
        } else if (validReach.length) {
          validReach.sort((a, b) => Hex.distance(a.hex, m.toHex) - Hex.distance(b.hex, m.toHex));
          if (validReach[0].hex !== u.hex) finalHex = validReach[0].hex;
        }
        if (!finalHex || finalHex === u.hex) continue;
        u.hex = finalHex;
        u.entrenched = false; // 移動すると野戦築城バフは解除
      }
    };
    applyMoves(state.truth.redUnits, state.truth.whiteUnits, redMoves, { weather: state.truth.weather });
    applyMoves(state.truth.whiteUnits, state.truth.redUnits, whiteDec.moves, {
      weather: state.truth.weather,
      fordBonus: Boolean(whiteBonuses.fordCostOne)
    });

    // 8c. 前進兵站所の占領判定（決勝66ヘックス）
    if (rule.enableForwardDepot) {
      Logistics.updateForwardDepots(state, roomLogs, forwardDepotEvents);
    }

    // 9. 自律小荷駄隊
    Logistics.stepConvoys(state, convoyAmbush, roomLogs);

    // 10. 審判団の秘匿ダイスによる先攻・後攻戦闘解決
    const weather = state.truth.weather;
    const isDusk = Boolean(state.truth.isDusk);
    const allCombatants = [...state.truth.redUnits, ...state.truth.whiteUnits].filter((u) => u.strength > 0 && !u.routed);
    const arbiterRolls = allCombatants.map((u) => Combat.rollTurnInitiative(u, weather, whiteBonuses));
    arbiterRolls.sort((a, b) => b.initiative - a.initiative);

    for (const roll of arbiterRolls) {
      const atk = allCombatants.find((u) => u.id === roll.unitId);
      if (!atk || atk.strength <= 0) continue;
      const allies = atk.side === 'red' ? state.truth.redUnits : state.truth.whiteUnits;
      const defenders = (atk.side === 'red' ? state.truth.whiteUnits : state.truth.redUnits).filter((d) => d.strength > 0 && !d.routed);
      const maxR = Combat.getEffectiveRange(atk, weather);
      const targets = defenders.filter(
        (d) =>
          Hex.distance(atk.hex, d.hex) <= maxR &&
          allies.some((al) => al.strength > 0 && !al.routed && Combat.canUnitSpot(al, d.hex, weather, isDusk))
      );
      if (!targets.length) continue;

      targets.sort((a, b) => ((a.unitType === 'artillery' ? -20 : 0) + a.strength) - ((b.unitType === 'artillery' ? -20 : 0) + b.strength));
      const def = targets[0];
      const res = Combat.resolveAttack(atk, def, {
        weather,
        flankingCount: Hex.countFlankingAllies(def.hex, allies),
        arbiterRoll: roll,
        whiteSchoolBonuses: whiteBonuses
      });
      def.strength = Math.max(0, def.strength - res.dmg);
      atk.ammo = Math.max(0, atk.ammo - res.ammoUsed);
      roll.fought = true;
      roll.targetShort = def.short;
      roll.dmg = res.dmg;
      roll.outcome = res.outcome;

      if (res.dmg >= 20 || def.strength === 0 || res.outcome === 'CRIT' || res.outcome === 'FUMBLE') {
        combatHighlights.push({
          attacker: atk.name, attackerSide: atk.side, attackerWing: atk.wing,
          defender: def.name, hex: def.hex, dmg: res.dmg, roll: res.roll,
          outcome: res.outcome, destroyed: def.strength === 0
        });
      }
    }

    // 11. 毎刻の兵糧消費（日新館など校風ボーナス反映＋本営は拠点隣接で自動回復／連絡線接続時は消費軽減）
    const redAliveForSupply = state.truth.redUnits.filter((x) => x.strength > 0 && !x.routed);
    const whiteAliveForSupply = state.truth.whiteUnits.filter((x) => x.strength > 0 && !x.routed);
    for (const u of [...state.truth.redUnits, ...state.truth.whiteUnits]) {
      if (u.strength <= 0) continue;
      let foodDrain = u.side === 'white' && whiteBonuses.foodSave ? Math.max(5, 11 - whiteBonuses.foodSave) : 11;
      if (u.isHQ) {
        const ownedDepots = Logistics.getOwnedDepots(state, u.side);
        if (ownedDepots.some((dep) => Hex.distance(u.hex, dep) <= 1)) {
          u.food = Utils.clamp(u.food + 15, 0, 100);
          u.ammo = Utils.clamp(u.ammo + 15, 0, 100);
          continue;
        }
        // 距離2以上の親征中でも、自軍輜重拠点との連絡線が通じていれば兵糧消費を半減（孤立時のみ通常消費）
        const allies = u.side === 'red' ? redAliveForSupply : whiteAliveForSupply;
        const enemies = u.side === 'red' ? whiteAliveForSupply : redAliveForSupply;
        const hqHasLoc = ownedDepots.some(
          (dep) => Hex.findLineOfCommunication(dep, u.hex, Data.HEX_MAP, enemies, allies, { weather }).connected
        );
        if (hqHasLoc) {
          foodDrain = Math.min(foodDrain, 5);
        }
      }
      u.food = Math.max(0, u.food - foodDrain);
      if (u.food === 0) u.strength = Math.max(0, u.strength - 8);
    }

    // 12. 連絡線再計算＆上り報告キュー
    Logistics.updateAllLoc(state);
    for (const wingId of ['right', 'left']) {
      const wingUnits = state.truth.redUnits.filter((u) => u.wing === wingId && u.strength > 0);
      if (!wingUnits.length || !state.truth.wings[wingId].locConnected) continue;

      const spotted = state.truth.whiteUnits
        .filter((e) => e.strength > 0 && wingUnits.some((u) => Combat.canUnitSpot(u, e.hex, weather, isDusk)))
        .map((e) => ({ id: e.id, short: e.short, name: e.name, unitType: e.unitType, hex: e.hex, entrenched: Boolean(e.entrenched), strengthApprox: e.strength >= 150 ? '充実' : e.strength >= 80 ? '損耗' : '寡兵' }));
      const clearedHexes = Object.keys(Data.HEX_MAP).filter((hid) => wingUnits.some((u) => Combat.canUnitSpot(u, hid, weather, isDusk)));
      const ambushedWhite = convoyAmbush.some((a) => a.side === 'white' && a.raiderWing === wingId);
      const returnText = Arbiter.buildWingReturnTelegram(wingId, wingUnits, spotted, { ambushedEnemyConvoy: ambushedWhite });
      const upDelay = state.truth.wings[wingId].locDelay <= 1 ? 0 : 1;

      state.truth.reportQueue.push({
        wing: wingId, sentTurn: state.turn, arriveTurn: state.turn + upDelay,
        unitsSnapshot: cloneSimple(wingUnits), spottedEnemies: spotted,
        clearedEnemyHexes: clearedHexes, returnText
      });
    }
    Logistics.processReturnReports(state, roomLogs);

    // 13. 前線・独断専行の戦果精算（最終刻の勝敗評価へ確実に反映させるため勝敗判定前に実行）
    if (isFrontline && playerDeclaredAutonomous) {
      const postStr = state.truth.redUnits.filter((u) => u.wing === state.role && u.strength > 0).reduce((s, u) => s + u.strength, 0);
      const loss = Math.max(0, playerWingPreStr - postStr);
      const scoredKill = combatHighlights.some((c) => c.attackerSide === 'red' && c.attackerWing === state.role && c.destroyed);
      const scoredAmbush = convoyAmbush.some((a) => a.side === 'white' && a.raiderWing === state.role);
      if (scoredKill || scoredAmbush) {
        state.virtue = Utils.clamp(state.virtue + 9, 0, 100);
        roomLogs.push({ turn: state.turn, speaker: 'system', text: '✨ 見事な独断専行！自翼の戦果により審判団評価（徳+9）が大きく上昇した！' });
      }
      if (loss >= 45 && !state.frontline.penaltyExempt) {
        state.virtue = Utils.clamp(state.virtue - 8, 0, 100);
        roomLogs.push({ turn: state.turn, speaker: 'system', text: `⚠️ 独断専行により自翼が甚大な損害（-${loss}）を被った。規定第六条により全責任（徳-8）を負う。` });
      }
    }

    // 14. 兵站拠点1刻維持カウント ＆ 15. 勝敗判定
    const redOnWhiteDepot = state.truth.redUnits.some((u) => u.strength > 0 && u.hex === Data.WHITE_DEPOT_HEX);
    const whiteOnRedDepot = state.truth.whiteUnits.some((u) => u.strength > 0 && u.hex === Data.RED_DEPOT_HEX);
    state.truth.whiteDepotHoldTurns = redOnWhiteDepot ? state.truth.whiteDepotHoldTurns + 1 : 0;
    state.truth.redDepotHoldTurns = whiteOnRedDepot ? state.truth.redDepotHoldTurns + 1 : 0;
    if (state.truth.whiteDepotHoldTurns === 1) roomLogs.push({ turn: state.turn, speaker: 'ayane', text: `白軍輜重庫（${Data.WHITE_DEPOT_HEX}）へ突入！競技規定により、あと1刻維持すれば完全勝利よ！` });
    if (state.truth.redDepotHoldTurns === 1) state.playerMap.alerts.push(`⚠️ 緊急：敵部隊が紅軍輜重庫（${Data.RED_DEPOT_HEX}）へ侵入！次刻までに奪還せねば敗北！`);

    const redHqAlive = state.truth.redUnits.some((u) => u.id === 'RED_HQ' && u.strength > 0);
    const whiteHqAlive = state.truth.whiteUnits.some((u) => u.id === 'WHT_HQ' && u.strength > 0);
    const redCombatCount = state.truth.redUnits.filter((u) => u.strength > 0).length;
    const whiteCombatCount = state.truth.whiteUnits.filter((u) => u.strength > 0).length;

    if (!whiteHqAlive) finishMatch(state, 'WIN_HQ', '紅軍勝利（白軍本営撃破）', `${Data.ACTIVE_SCHOOL.shortName}の本営を撃破！見事な指揮で決着をつけた。`);
    else if (!redHqAlive) finishMatch(state, 'LOSE_HQ', '白軍勝利（紅軍本営撃破）', '総大将本営が敵の急襲を受け撃破された……。');
    else if (state.truth.whiteDepotHoldTurns >= 2) finishMatch(state, 'WIN_DEPOT', '紅軍勝利（白軍兵站拠点1刻維持）', `白軍輜重庫（${Data.WHITE_DEPOT_HEX}）を1刻維持し、敵の継戦能力を完全に断った！`);
    else if (state.truth.redDepotHoldTurns >= 2) finishMatch(state, 'LOSE_DEPOT', '白軍勝利（紅軍兵站拠点陥落）', `紅軍輜重庫（${Data.RED_DEPOT_HEX}）を1刻占領され、兵站基盤が崩壊した……。`);
    else if (whiteCombatCount === 0) finishMatch(state, 'WIN_ROUT', '紅軍完勝（白軍継戦不能）', `${Data.ACTIVE_SCHOOL.shortName}の全戦力を撃破し、完勝を収めた！`);
    else if (redCombatCount === 0) finishMatch(state, 'LOSE_ROUT', '白軍勝利（紅軍継戦不能）', '紅軍の全戦力が失われ、審判団より継戦不能が宣告された。');
    else if (state.turn >= state.maxTurns) {
      const ev = Views.computeEvalScore(state);
      if (ev >= 52) finishMatch(state, 'WIN_POINTS', `紅軍判定勝利（第${state.maxTurns}刻終了）`, `規定の${state.maxTurns}刻を戦い抜き、総合評価（紅軍優勢 ${ev}%・徳 ${state.virtue}）により勝利を収めた！`);
      else if (ev <= 48) finishMatch(state, 'LOSE_POINTS', `白軍判定勝利（第${state.maxTurns}刻終了）`, `規定の${state.maxTurns}刻が終了。総合評価（紅軍 ${ev}%・徳 ${state.virtue}）により惜しくも敗れた。`);
      else finishMatch(state, 'DRAW', `引き分け（第${state.maxTurns}刻終了）`, '両軍一歩も譲らぬ名勝負の末、引き分けとなった！');
    }

    updateHqStaffAdvice(state, roomLogs);
    state.pending = createEmptyPending();

    Views.refreshPlayerMapDirect(state);
    Views.refreshFrontlineView(state);
    state.roomLog.push(...roomLogs);
    if (state.roomLog.length > 50) state.roomLog = state.roomLog.slice(-50);

    if (!isFrontline) {
      for (const lg of roomLogs) {
        if (lg.speaker === 'kaede' || lg.speaker === 'teppei') {
          returnReports.push({ from: lg.speaker, status: 'delivered', text: lg.text });
        }
      }
    }

    Views.captureSnapshot(state, {
      telegramEvents, returnReports, hqReaction: hqAi ? hqAi.hqReaction : null,
      flareUsed, enemyFlareUsed, weatherChangedTo, duskStarted, convoyAmbush,
      forwardDepotEvents, hqMoved, hqMoveDir,
      autonomousNotes, combatHighlights, arbiterRolls
    });

    Storage.save(state);
    return state;
  }

  function resignWithHonor(state) {
    if (state.ended) return state;
    const ev = Views.computeEvalScore(state);
    const isGraceful = ev <= 45;
    state.virtue = Utils.clamp(state.virtue + (isGraceful ? 15 : 5), 0, 100);
    finishMatch(
      state, 'RESIGN_HONOR', '軍扇の伏せ（潔き投了）',
      isGraceful
        ? '無益な玉砕を避け、総大将・次郎は静かに軍扇を盤上へ伏せた。審判団と放送席から「見事な引き際・徳ある投了」と称賛の拍手が送られた。'
        : '総大将・次郎は軍扇を盤上へ伏せ、試合終了を宣言した。両軍十名は隔室を出て中央沙盤前で整列し、互いに深く拝礼した。'
    );
    Views.captureSnapshot(state, {});
    Storage.save(state);
    return state;
  }

  function finishMatch(state, resultType, title, summary) {
    state.ended = true;
    state.resultType = resultType;
    state.resultTitle = title;
    state.resultSummary = summary;
  }

  return {
    createInitialState,
    executeDeployment,
    advanceTurn,
    resignWithHonor,
    computeEvalScore: Views.computeEvalScore,
    updateAllLoc: Logistics.updateAllLoc,
    isWithinOrderDiscretion: Views.isWithinOrderDiscretion
  };
})();
