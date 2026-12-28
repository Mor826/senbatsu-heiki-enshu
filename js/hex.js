// 45/66ヘックス可変幾何・ZOC・BFS移動範囲・連絡線（LoC）遮断判定・小荷駄安全経路
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Hex = (function () {
  const ALL_COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];
  let COLS = 9; // デフォルト9列（A..I）
  let ROWS = 5; // デフォルト5行（1..5）
  let COL_LABELS = ALL_COL_LABELS.slice(0, COLS);

  // Canvas 論理サイズ 860x540 に均等配置する flat-top odd-q ヘックス
  let HEX_R = 48;
  let ORIGIN_X = 142;
  let ORIGIN_Y = 82;
  let DX = HEX_R * 1.5;          // 72px
  let DY = Math.sqrt(3) * HEX_R; // 約83.1px

  // マップサイズに応じてグリッド幾何（半径・原点）を再計算
  function configureGrid(cols, rows) {
    COLS = Math.max(5, Math.min(12, cols || 9));
    ROWS = Math.max(4, Math.min(8, rows || 5));
    COL_LABELS = ALL_COL_LABELS.slice(0, COLS);
    if (COLS === 9 && ROWS === 5) {
      HEX_R = 48;
      ORIGIN_X = 142;
      ORIGIN_Y = 82;
    } else if (COLS === 11 && ROWS === 6) {
      HEX_R = 40;
      ORIGIN_X = 130;
      ORIGIN_Y = 66;
    } else {
      const rW = (860 - 120) / (1.5 * (COLS - 1) + 2);
      const rH = (540 - 70) / (Math.sqrt(3) * (ROWS + 0.5));
      HEX_R = Math.floor(Math.min(rW, rH));
      DX = HEX_R * 1.5;
      DY = Math.sqrt(3) * HEX_R;
      const totalW = (COLS - 1) * DX + HEX_R * 2;
      const totalH = (ROWS - 1) * DY + DY * 1.5;
      ORIGIN_X = Math.round((860 - totalW) / 2 + HEX_R);
      ORIGIN_Y = Math.round((540 - totalH) / 2 + DY / 2);
      return;
    }
    DX = HEX_R * 1.5;
    DY = Math.sqrt(3) * HEX_R;
  }

  function getGridInfo() {
    return { cols: COLS, rows: ROWS, hexR: HEX_R, colLabels: COL_LABELS.slice() };
  }

  function getRadius() {
    return HEX_R;
  }

  function idFromCR(c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
    return `${COL_LABELS[c]}${r + 1}`;
  }

  function parseId(hexId) {
    if (!hexId || typeof hexId !== 'string') return null;
    const c = COL_LABELS.indexOf(hexId[0].toUpperCase());
    const r = parseInt(hexId.slice(1), 10) - 1;
    if (c < 0 || c >= COLS || Number.isNaN(r) || r < 0 || r >= ROWS) return null;
    return { c, r };
  }

  function offsetToCube(c, r) {
    const x = c;
    const z = r - ((c - (c & 1)) >> 1);
    const y = -x - z;
    return { x, y, z };
  }

  function distance(idA, idB) {
    const a = parseId(idA);
    const b = parseId(idB);
    if (!a || !b) return 99;
    const ca = offsetToCube(a.c, a.r);
    const cb = offsetToCube(b.c, b.r);
    return Math.max(Math.abs(ca.x - cb.x), Math.abs(ca.y - cb.y), Math.abs(ca.z - cb.z));
  }

  function getNeighbors(hexId) {
    const p = parseId(hexId);
    if (!p) return [];
    const { c, r } = p;
    const isOdd = (c & 1) === 1;
    const dirs = isOdd
      ? [
          [0, -1], [1, 0], [1, 1],
          [0, 1], [-1, 1], [-1, 0]
        ]
      : [
          [0, -1], [1, -1], [1, 0],
          [0, 1], [-1, 0], [-1, -1]
        ];
    const res = [];
    for (const [dc, dr] of dirs) {
      const nid = idFromCR(c + dc, r + dr);
      if (nid) res.push(nid);
    }
    return res;
  }

  function toPixel(hexId) {
    const p = parseId(hexId);
    if (!p) return { x: 0, y: 0 };
    const x = ORIGIN_X + p.c * DX;
    const y = ORIGIN_Y + p.r * DY + ((p.c & 1) ? DY / 2 : 0);
    return { x, y };
  }

  function fromPixel(px, py) {
    let bestId = null;
    let bestDist = HEX_R * 1.05;
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        const id = idFromCR(c, r);
        const pt = toPixel(id);
        const d = Math.hypot(pt.x - px, pt.y - py);
        if (d < bestDist) {
          bestDist = d;
          bestId = id;
        }
      }
    }
    return bestId;
  }

  // 指定陣営の戦闘部隊が張っているZOC（敵隣接6ヘックス）
  function computeEnemyZocSet(enemyUnits) {
    const zoc = new Set();
    for (const e of enemyUnits || []) {
      if (!e || e.strength <= 0 || e.routed || e.unitType === 'supply') continue;
      for (const n of getNeighbors(e.hex)) {
        zoc.add(n);
      }
    }
    return zoc;
  }

  // 指定陣営の「騎兵」が張っているZOC（連絡線の完全遮断・小荷駄襲撃用）
  function computeEnemyCavalryZocSet(enemyUnits) {
    const zoc = new Set();
    for (const e of enemyUnits || []) {
      if (!e || e.strength <= 0 || e.routed || e.unitType !== 'cavalry') continue;
      for (const n of getNeighbors(e.hex)) {
        zoc.add(n);
      }
    }
    return zoc;
  }

  // 地形・ZOC・天候（豪雨コスト増）・兵糧切れを考慮したBFS到達可能ヘックス
  function getReachableHexes(unit, hexMap, enemyUnits, allyUnits, opts) {
    const startHex = unit.hex;
    const weather = opts && opts.weather;
    let maxMp = unit.movePoints || (unit.unitType === 'artillery' ? 1 : 2);
    if (unit.food !== undefined && unit.food <= 0) {
      maxMp = Math.max(1, maxMp - 1);
    }

    const enemyZoc = computeEnemyZocSet(enemyUnits);
    const enemyOccupied = new Set(
      (enemyUnits || []).filter((e) => e.strength > 0 && e.unitType !== 'supply').map((e) => e.hex)
    );
    const allyCountAt = {};
    for (const a of allyUnits || []) {
      if (a.id !== unit.id && a.strength > 0 && a.unitType !== 'supply') {
        allyCountAt[a.hex] = (allyCountAt[a.hex] || 0) + 1;
      }
    }

    const bestCost = { [startHex]: 0 };
    const queue = [{ hex: startHex, cost: 0, stoppedByZoc: false }];

    while (queue.length) {
      const curr = queue.shift();
      if (curr.stoppedByZoc) continue;

      for (const nextId of getNeighbors(curr.hex)) {
        const cell = hexMap[nextId];
        if (!cell || cell.impassable) continue;
        if (unit.unitType === 'artillery' && !cell.artilleryAllowed) continue;
        if ((allyCountAt[nextId] || 0) >= 2) continue;

        let stepCost = cell.moveCost || 1;
        // 校風ボーナス（長崎：浅瀬の移動コスト軽減）
        if (opts && opts.fordBonus && cell.terrainId === 'ford') {
          stepCost = 1;
        }
        // 豪雨時は街道以外の移動コスト+1
        if (weather === 'rain' && !cell.isRoad) {
          stepCost += 1;
        }
        // 1歩目だけはMP上限内で最低移動保証
        if (curr.cost === 0 && stepCost > maxMp) stepCost = maxMp;

        const nextCost = curr.cost + stepCost;
        if (nextCost > maxMp) continue;

        const isEnemyHex = enemyOccupied.has(nextId);
        // 砲兵・小荷駄・本営は敵占拠ヘックスへの直接突入不可
        if (isEnemyHex && (unit.unitType === 'artillery' || unit.unitType === 'supply')) continue;

        const entersZoc = enemyZoc.has(nextId) || isEnemyHex;
        if (bestCost[nextId] === undefined || nextCost < bestCost[nextId]) {
          bestCost[nextId] = nextCost;
          queue.push({ hex: nextId, cost: nextCost, stoppedByZoc: entersZoc });
        }
      }
    }

    return Object.keys(bestCost).map((hid) => ({
      hex: hid,
      cost: bestCost[hid],
      entersZoc: enemyZoc.has(hid),
      isEnemyHex: enemyOccupied.has(hid)
    }));
  }

  // 連絡線（LoC）のBFS判定：本営 ⇔ 前線翼が敵ZOCに分断されていないか検証
  function findLineOfCommunication(fromHex, toHex, hexMap, enemyUnits, allyUnits, opts) {
    if (!fromHex || !toHex) {
      return { connected: false, path: [], delay: 99, reason: '座標不正' };
    }
    if (fromHex === toHex) {
      return { connected: true, path: [fromHex], delay: 0, cost: 0 };
    }

    const weather = opts && opts.weather;
    const enemyOccupied = new Set(
      (enemyUnits || []).filter((e) => e.strength > 0 && e.unitType !== 'supply').map((e) => e.hex)
    );
    const enemyZoc = computeEnemyZocSet(enemyUnits);
    const enemyCavZoc = computeEnemyCavalryZocSet(enemyUnits);
    // 味方戦闘部隊が占拠しているヘックスは敵ZOCを打ち消して伝令通過可能
    const allyOccupied = new Set(
      (allyUnits || []).filter((a) => a.strength > 0 && a.unitType !== 'supply').map((a) => a.hex)
    );

    // ダイクストラ法（コスト最小＝街道優先）で安全経路探索
    const distMap = { [fromHex]: 0 };
    const prevMap = {};
    const visited = new Set();
    const open = [fromHex];

    while (open.length) {
      open.sort((a, b) => distMap[a] - distMap[b]);
      const curr = open.shift();
      if (visited.has(curr)) continue;
      visited.add(curr);
      if (curr === toHex) break;

      for (const nextId of getNeighbors(curr)) {
        const cell = hexMap[nextId];
        if (!cell || cell.impassable) continue;
        if (enemyOccupied.has(nextId) && nextId !== toHex) continue;

        // 敵「騎兵」ZOCのみ連絡線を完全遮断（味方が抑えているマス・目的地最終1歩は除く）
        const isBlockedByCav = enemyCavZoc.has(nextId) && !allyOccupied.has(nextId) && nextId !== toHex;
        if (isBlockedByCav) continue;

        let stepCost = cell.isRoad ? 1 : (cell.moveCost || 1) + 0.5;
        // 敵歩兵・砲兵のZOCは遮断せず迂回コスト増（＝遅延が増えやすいが伝令は突破可能）
        if (enemyZoc.has(nextId) && !allyOccupied.has(nextId) && nextId !== toHex) {
          stepCost += 2.0;
        }
        const alt = distMap[curr] + stepCost;
        if (distMap[nextId] === undefined || alt < distMap[nextId]) {
          distMap[nextId] = alt;
          prevMap[nextId] = curr;
          open.push(nextId);
        }
      }
    }

    if (distMap[toHex] === undefined) {
      return { connected: false, path: [], delay: 99, reason: '敵騎兵ZOC・包囲により連絡線遮断' };
    }

    // 経路復元
    const path = [];
    let cur = toHex;
    while (cur) {
      path.unshift(cur);
      cur = prevMap[cur];
    }

    const hops = path.length - 1;
    const totalCost = distMap[toHex];
    // 隣接（1ヘックス）は即刻（遅延0）、近距離（<=3コスト）は1刻遅延、遠距離/悪路は2刻遅延
    let delay = hops <= 1 ? 0 : totalCost <= 3.5 ? 1 : 2;
    if (weather === 'wind') delay += 1; // 強風札：伝令遅延+1刻

    return {
      connected: true,
      path,
      hops,
      cost: totalCost,
      delay
    };
  }

  // 小荷駄隊（自律補給縦列）用の安全経路探索（敵ZOCを極力避けて迂回）
  function findSupplyPath(fromHex, toHex, hexMap, enemyUnits, allyUnits) {
    if (!fromHex || !toHex || fromHex === toHex) return [fromHex];

    const enemyOccupied = new Set(
      (enemyUnits || []).filter((e) => e.strength > 0 && e.unitType !== 'supply').map((e) => e.hex)
    );
    const enemyZoc = computeEnemyZocSet(enemyUnits);
    const allyOccupied = new Set(
      (allyUnits || []).filter((a) => a.strength > 0 && a.unitType !== 'supply').map((a) => a.hex)
    );

    const distMap = { [fromHex]: 0 };
    const prevMap = {};
    const visited = new Set();
    const open = [fromHex];

    while (open.length) {
      open.sort((a, b) => distMap[a] - distMap[b]);
      const curr = open.shift();
      if (visited.has(curr)) continue;
      visited.add(curr);
      if (curr === toHex) break;

      for (const nextId of getNeighbors(curr)) {
        const cell = hexMap[nextId];
        if (!cell || cell.impassable) continue;
        if (enemyOccupied.has(nextId)) continue;

        let stepCost = cell.isRoad ? 1 : (cell.moveCost || 1) + 0.8;
        // 敵ZOCは味方が護衛していなければ非常に高い迂回コストを課す
        if (enemyZoc.has(nextId) && !allyOccupied.has(nextId)) {
          stepCost += 12;
        }
        const alt = distMap[curr] + stepCost;
        if (distMap[nextId] === undefined || alt < distMap[nextId]) {
          distMap[nextId] = alt;
          prevMap[nextId] = curr;
          open.push(nextId);
        }
      }
    }

    if (distMap[toHex] === undefined) return [fromHex];
    const path = [];
    let cur = toHex;
    while (cur) {
      path.unshift(cur);
      cur = prevMap[cur];
    }
    return path;
  }

  function countFlankingAllies(targetHex, allyUnits) {
    const neighbors = new Set([targetHex, ...getNeighbors(targetHex)]);
    return (allyUnits || []).filter(
      (u) => u.strength > 0 && !u.routed && u.unitType !== 'supply' && neighbors.has(u.hex)
    ).length;
  }

  return {
    get COLS() { return COLS; },
    get ROWS() { return ROWS; },
    get HEX_R() { return HEX_R; },
    configureGrid,
    getGridInfo,
    getRadius,
    idFromCR,
    parseId,
    distance,
    getNeighbors,
    toPixel,
    fromPixel,
    computeEnemyZocSet,
    getReachableHexes,
    findLineOfCommunication,
    findSupplyPath,
    countFlankingAllies
  };
})();
