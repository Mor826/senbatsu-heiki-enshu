// 半決定論戦闘エンジン（兵力比・地形防御・4兵科相性・天候札・二軸兵站ペナルティ）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Combat = (function () {
  const { Config, Data, Hex, Utils } = window.Senbatsu;

  function getEffectiveRange(unit, weatherId) {
    const w = Config.WEATHERS[weatherId] || Config.WEATHERS.clear;
    const base = unit.rangeMax || 1;
    if (unit.unitType === 'artillery') {
      return Math.max(1, base + (w.artyRangeMod || 0));
    }
    return base;
  }

  function getEffectiveVision(unit, weatherId, isDusk) {
    const w = Config.WEATHERS[weatherId] || Config.WEATHERS.clear;
    const duskMod = isDusk ? -1 : 0;
    return Math.max(1, (unit.vision || 2) + (w.visionMod || 0) + duskMod);
  }

  // 雑木林（hidesUnit）の視界遮蔽を含む発見判定（林の中は距離1以内でないと発見不可）
  function canUnitSpot(observer, targetHex, weatherId, isDusk) {
    if (!observer || observer.strength <= 0 || !targetHex) return false;
    const d = Hex.distance(observer.hex, targetHex);
    const cell = Data.HEX_MAP[targetHex];
    if (cell && cell.hidesUnit) {
      return d <= 1;
    }
    return d <= getEffectiveVision(observer, weatherId, isDusk);
  }

  function findNearestEnemy(fromHex, enemyUnits) {
    let best = null;
    let bestDist = Infinity;
    for (const e of enemyUnits || []) {
      if (!e || e.strength <= 0 || e.routed || e.unitType === 'supply') continue;
      const d = Hex.distance(fromHex, e.hex);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  // 毎刻、全生存部隊に対して審判団が裏で振る秘匿ダイス（先攻後攻イニシアチブ＆戦果補正）
  function rollTurnInitiative(unit, weatherId, schoolBonuses) {
    const raw = Math.floor(Math.random() * 100) + 1;
    let initMod = 0;
    if (unit.unitType === 'cavalry') initMod += 15;
    else if (unit.unitType === 'hq') initMod += 5;
    else if (unit.unitType === 'artillery') initMod -= 10;
    if (unit.food <= 0) initMod -= 15;
    if (weatherId === 'fog' && unit.unitType === 'cavalry') initMod += 6;
    if (unit.side === 'white' && schoolBonuses && schoolBonuses.initBonus) {
      initMod += schoolBonuses.initBonus;
    }

    const tag = raw >= 99 ? 'CRIT' : raw <= 2 ? 'FUMBLE' : 'NORMAL';
    return {
      unitId: unit.id,
      side: unit.side,
      short: unit.short,
      name: unit.name,
      unitType: unit.unitType,
      raw,
      initMod,
      initiative: raw + initMod,
      tag
    };
  }

  // 単発交戦のダメージ算出（攻撃側→防御側・審判団の秘匿ダイスを反映）
  function resolveAttack(attacker, defender, opts) {
    if (!attacker || !defender || attacker.strength <= 0 || defender.strength <= 0) {
      return { dmg: 0, roll: 50, outcome: 'MISS', ammoUsed: 0 };
    }
    const weatherId = (opts && opts.weather) || 'clear';
    const w = Config.WEATHERS[weatherId] || Config.WEATHERS.clear;
    const flankingCount = (opts && opts.flankingCount) || 1;
    const arbiterRoll = opts && opts.arbiterRoll;
    const whiteBonuses = (opts && opts.whiteSchoolBonuses) || {};

    const dist = Hex.distance(attacker.hex, defender.hex);
    const atkCell = Data.HEX_MAP[attacker.hex];
    const defCell = Data.HEX_MAP[defender.hex];

    // 審判団の1d100素出目＋戦術補正
    let mod = 0;
    if (dist > 1 || attacker.unitType === 'artillery') {
      mod += w.shootAccMod || 0;
    }
    if (atkCell && atkCell.highGround && (!defCell || !defCell.highGround)) {
      mod += 10;
    }
    if (defCell && defCell.highGround && (!atkCell || !atkCell.highGround) && dist <= 1) {
      mod -= 10;
    }
    if (flankingCount >= 2) {
      mod += 12;
      if (attacker.side === 'white' && whiteBonuses.flankAtkBonus) mod += whiteBonuses.flankAtkBonus;
    }
    if (attacker.ammo <= 0) mod -= 25;
    if (attacker.food <= 15) mod -= 15;

    const rawRoll = arbiterRoll ? arbiterRoll.raw : Math.floor(Math.random() * 100) + 1;
    const total = rawRoll + mod;
    // クリティカルは素出目99〜100(2%)のみ、ファンブルは素出目1〜2(2%)のみ
    const outcome =
      rawRoll <= 2
        ? 'FUMBLE'
        : rawRoll >= 99
          ? 'CRIT'
          : total >= 50
            ? 'HIT'
            : total >= 25
              ? 'GRAZE'
              : 'MISS';

    // 基準ダメージ
    const baseByOutcome =
      outcome === 'CRIT' ? 46 : outcome === 'HIT' ? 27 : outcome === 'GRAZE' ? 13 : outcome === 'FUMBLE' ? 2 : 5;
    const effStr = opts && typeof opts.snapshotStrength === 'number' ? opts.snapshotStrength : attacker.strength;
    const ratio = Utils.clamp(effStr / Math.max(100, attacker.maxStrength || 200), 0.18, 1.2);
    const strFactor = Math.sqrt(ratio);

    // 地形防御軽減 ＋ 野戦築城(+10) ＋ 校風防御ボーナス（日新館・昌平坂の高防御特性が潰れないよう下限0.42へ緩和）
    let defBonus = defCell ? defCell.defenseBonus || 0 : 0;
    if (defender.entrenched) defBonus += 10;
    if (defender.side === 'white' && whiteBonuses.defenseFlat) defBonus += whiteBonuses.defenseFlat;
    const terrainFactor = Utils.clamp(1 - defBonus * 0.014, 0.42, 1.0);

    // 4兵科相性 ＋ 校風火力ボーナス
    let matchup = 1.0;
    if (attacker.unitType === 'cavalry' && defender.unitType === 'artillery' && dist <= 1) {
      matchup = 1.6; // 騎兵の砲陣斬り込み
    } else if (attacker.unitType === 'artillery' && defender.unitType === 'infantry' && dist >= 2) {
      matchup = 1.2; // 遠距離砲撃の歩兵圧迫
    } else if (attacker.unitType === 'artillery' && dist <= 1) {
      matchup = 0.6; // 至近距離の砲兵は不利
    } else if (attacker.unitType === 'infantry' && defender.unitType === 'cavalry' && defCell && !defCell.isRoad) {
      matchup = 1.15;
    }
    if (attacker.side === 'white') {
      if (attacker.unitType === 'artillery' && whiteBonuses.artilleryAtkPct) {
        matchup *= 1 + whiteBonuses.artilleryAtkPct / 100;
      }
      if (dist <= 1 && whiteBonuses.meleeAtkPct) {
        matchup *= 1 + whiteBonuses.meleeAtkPct / 100;
      }
      if (attacker.unitType === 'cavalry' && whiteBonuses.cavAtkPct) {
        matchup *= 1 + whiteBonuses.cavAtkPct / 100;
      }
    }

    // 兵站切れペナルティ
    let supplyFactor = 1.0;
    if (attacker.ammo <= 0) supplyFactor *= 0.48;
    if (attacker.food <= 0) supplyFactor *= 0.72;
    if (defender.food <= 0) supplyFactor *= 1.2;

    const dmg = Utils.clamp(Math.round(baseByOutcome * strFactor * terrainFactor * matchup * supplyFactor), 2, 72);
    let ammoUsed = attacker.unitType === 'artillery' ? 18 : 12;
    if (attacker.side === 'white' && whiteBonuses.ammoSave) {
      ammoUsed = Math.max(6, ammoUsed - whiteBonuses.ammoSave);
    }

    return {
      dmg,
      roll: rawRoll,
      mod,
      outcome,
      ammoUsed
    };
  }

  return {
    getEffectiveRange,
    getEffectiveVision,
    canUnitSpot,
    findNearestEnemy,
    rollTurnInitiative,
    resolveAttack
  };
})();
