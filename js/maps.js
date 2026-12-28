// 全4マップ定義（45ヘックス2種：相模川・浦賀水道／66ヘックス決勝史実2種：関ヶ原・桶狭間）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Maps = (function () {
  // 共通地形プリセット
  const TERRAINS = {
    plain:    { id: 'plain',    name: '平地',       moveCost: 1, defenseBonus: 0,  artilleryAllowed: true,  impassable: false, isRoad: false, color: '#e9e4d3' },
    road:     { id: 'road',     name: '街道',       moveCost: 1, defenseBonus: 2,  artilleryAllowed: true,  impassable: false, isRoad: true,  color: '#e5d5b3' },
    hill:     { id: 'hill',     name: '高台',       moveCost: 2, defenseBonus: 18, artilleryAllowed: true,  impassable: false, isRoad: false, color: '#d2c29d', highGround: true },
    forest:   { id: 'forest',   name: '雑木林',     moveCost: 2, defenseBonus: 10, artilleryAllowed: true,  impassable: false, isRoad: false, color: '#c4d2b4', hidesUnit: true },
    bridge:   { id: 'bridge',   name: '橋梁',       moveCost: 1, defenseBonus: 10, artilleryAllowed: true,  impassable: false, isRoad: true,  color: '#cbb68e', isBridge: true },
    ford:     { id: 'ford',     name: '浅瀬湿地',   moveCost: 2, defenseBonus: 4,  artilleryAllowed: false, impassable: false, isRoad: false, color: '#b7c9c7' },
    river:    { id: 'river',    name: '河川・海域', moveCost: 99, defenseBonus: 0, artilleryAllowed: false, impassable: true,  isRoad: false, color: '#7ea8c4' },
    depot:    { id: 'depot',    name: '兵站拠点',   moveCost: 1, defenseBonus: 15, artilleryAllowed: true,  impassable: false, isRoad: true,  color: '#dfd0a8', isDepot: true },
    outpost:  { id: 'outpost',  name: '前進兵站所', moveCost: 1, defenseBonus: 12, artilleryAllowed: true,  impassable: false, isRoad: true,  color: '#e6d39c', isForwardDepot: true }
  };

  function buildHexMap(layout) {
    const map = {};
    for (const [id, spec] of Object.entries(layout)) {
      const base = TERRAINS[spec.t] || TERRAINS.plain;
      map[id] = {
        id,
        terrainId: base.id,
        terrainName: base.name,
        label: spec.label || base.name,
        shortLabel: spec.shortLabel || spec.label || base.name,
        moveCost: base.moveCost,
        defenseBonus: base.defenseBonus,
        artilleryAllowed: base.artilleryAllowed,
        impassable: base.impassable,
        isRoad: Boolean(base.isRoad),
        isBridge: Boolean(base.isBridge),
        isDepot: Boolean(base.isDepot),
        isForwardDepot: Boolean(base.isForwardDepot),
        highGround: Boolean(base.highGround),
        hidesUnit: Boolean(base.hidesUnit),
        ownerDepot: spec.ownerDepot || null,
        initialOutpostOwner: spec.initialOutpostOwner || null,
        keyPoint: Boolean(spec.keyPoint),
        strategicBonus: spec.strategicBonus || 0,
        color: base.color
      };
    }
    return map;
  }

  // 1回戦（練習試合）：相模川演習図（9×5 = 45ヘックス）
  const SAGAMI_LAYOUT = {
    A1: { t: 'forest', label: '西林' },
    A2: { t: 'plain',  label: '西丘裾' },
    A3: { t: 'depot',  label: '紅軍輜重庫', ownerDepot: 'red', keyPoint: true },
    A4: { t: 'plain',  label: '南原' },
    A5: { t: 'forest', label: '西南林' },
    B1: { t: 'plain',  label: '北野' },
    B2: { t: 'road',   label: '西街道北' },
    B3: { t: 'road',   label: '紅軍本陣跡' },
    B4: { t: 'road',   label: '西街道南' },
    B5: { t: 'plain',  label: '草地' },
    C1: { t: 'plain',  label: '北砲座前' },
    C2: { t: 'road',   label: '北分岐' },
    C3: { t: 'plain',  label: '中央原' },
    C4: { t: 'road',   label: '南分岐' },
    C5: { t: 'forest', label: '南西林' },
    D1: { t: 'hill',   label: '西高台', keyPoint: true },
    D2: { t: 'road',   label: '北橋西詰' },
    D3: { t: 'plain',  label: '川原西' },
    D4: { t: 'road',   label: '南橋西詰' },
    D5: { t: 'forest', label: '南西茂み' },
    E1: { t: 'river',  label: '相模川上流' },
    E2: { t: 'bridge', label: '北の石橋', keyPoint: true },
    E3: { t: 'ford',   label: '中央浅瀬' },
    E4: { t: 'bridge', label: '南の木橋', keyPoint: true },
    E5: { t: 'river',  label: '相模川下流' },
    F1: { t: 'hill',   label: '東高台', keyPoint: true },
    F2: { t: 'road',   label: '北橋東詰' },
    F3: { t: 'plain',  label: '川原東' },
    F4: { t: 'road',   label: '南橋東詰' },
    F5: { t: 'forest', label: '南東茂み' },
    G1: { t: 'plain',  label: '東砲座前' },
    G2: { t: 'road',   label: '東分岐北' },
    G3: { t: 'plain',  label: '東中央原' },
    G4: { t: 'road',   label: '東分岐南' },
    G5: { t: 'forest', label: '南東林' },
    H1: { t: 'plain',  label: '北東野' },
    H2: { t: 'road',   label: '東街道北' },
    H3: { t: 'road',   label: '白軍本陣跡' },
    H4: { t: 'road',   label: '東街道南' },
    H5: { t: 'plain',  label: '東草地' },
    I1: { t: 'forest', label: '東林' },
    I2: { t: 'plain',  label: '東丘裾' },
    I3: { t: 'depot',  label: '白軍輜重庫', ownerDepot: 'white', keyPoint: true },
    I4: { t: 'plain',  label: '東南原' },
    I5: { t: 'forest', label: '東南林' }
  };

  // 2回戦（準決勝）：浦賀水道・沿岸演習図（9×5 = 45ヘックス）
  // 北側に海・干潟浅瀬、中央に砲台丘陵と街道、南側に山林迂回路
  const URAGA_LAYOUT = {
    A1: { t: 'river',  label: '浦賀外海' },
    A2: { t: 'plain',  label: '西浜辺' },
    A3: { t: 'depot',  label: '紅軍輜重庫', ownerDepot: 'red', keyPoint: true },
    A4: { t: 'road',   label: '西山道' },
    A5: { t: 'forest', label: '西尾根林' },
    B1: { t: 'ford',   label: '西干潟' },
    B2: { t: 'road',   label: '沿岸道西' },
    B3: { t: 'road',   label: '西本陣跡' },
    B4: { t: 'plain',  label: '南西丘裾' },
    B5: { t: 'forest', label: '西南雑木林' },
    C1: { t: 'ford',   label: '北浅瀬西' },
    C2: { t: 'hill',   label: '西台場跡', keyPoint: true },
    C3: { t: 'road',   label: '中央街道西' },
    C4: { t: 'forest', label: '南西杉林' },
    C5: { t: 'plain',  label: '南谷西' },
    D1: { t: 'river',  label: '入江口' },
    D2: { t: 'ford',   label: '渡海浅瀬西', keyPoint: true },
    D3: { t: 'road',   label: '観音崎西' },
    D4: { t: 'hill',   label: '南西丘陵', keyPoint: true },
    D5: { t: 'road',   label: '南山道西' },
    E1: { t: 'river',  label: '浦賀水道' },
    E2: { t: 'ford',   label: '中洲干潟', keyPoint: true },
    E3: { t: 'bridge', label: '水道石橋', keyPoint: true },
    E4: { t: 'plain',  label: '中央鞍部' },
    E5: { t: 'forest', label: '南峠林' },
    F1: { t: 'river',  label: '東入江' },
    F2: { t: 'ford',   label: '渡海浅瀬東', keyPoint: true },
    F3: { t: 'road',   label: '観音崎東' },
    F4: { t: 'hill',   label: '南東丘陵', keyPoint: true },
    F5: { t: 'road',   label: '南山道東' },
    G1: { t: 'ford',   label: '北浅瀬東' },
    G2: { t: 'hill',   label: '東台場跡', keyPoint: true },
    G3: { t: 'road',   label: '中央街道東' },
    G4: { t: 'forest', label: '南東杉林' },
    G5: { t: 'plain',  label: '南谷東' },
    H1: { t: 'ford',   label: '東干潟' },
    H2: { t: 'road',   label: '沿岸道東' },
    H3: { t: 'road',   label: '東本陣跡' },
    H4: { t: 'plain',  label: '南東丘裾' },
    H5: { t: 'forest', label: '東南雑木林' },
    I1: { t: 'river',  label: '東京湾口' },
    I2: { t: 'plain',  label: '東浜辺' },
    I3: { t: 'depot',  label: '白軍輜重庫', ownerDepot: 'white', keyPoint: true },
    I4: { t: 'road',   label: '東山道' },
    I5: { t: 'forest', label: '東尾根林' }
  };

  // 3回戦（決勝・史実地形図①）：関ヶ原演習図（11×6 = 66ヘックス）
  // 北：笹尾山・伊吹山裾／中央：中山道決戦盆地／南：松尾山・南宮山／前進兵站所：D3・H3
  const SEKIGAHARA_LAYOUT = {
    // A列（紅軍・西軍本陣帯）
    A1: { t: 'forest', label: '伊吹西林' },
    A2: { t: 'plain',  label: '今須北原' },
    A3: { t: 'depot',  label: '西軍輜重庫', ownerDepot: 'red', keyPoint: true },
    A4: { t: 'road',   label: '中山道西口' },
    A5: { t: 'plain',  label: '西山裾' },
    A6: { t: 'forest', label: '大谷西林' },
    // B列
    B1: { t: 'plain',  label: '北国脇道西' },
    B2: { t: 'road',   label: '笹尾裏道' },
    B3: { t: 'road',   label: '西軍本陣跡' },
    B4: { t: 'plain',  label: '関ヶ原西野' },
    B5: { t: 'road',   label: '南西連絡道' },
    B6: { t: 'forest', label: '藤川林' },
    // C列
    C1: { t: 'hill',   label: '相川西高台' },
    C2: { t: 'plain',  label: '笹尾西裾' },
    C3: { t: 'road',   label: '中山道西' },
    C4: { t: 'plain',  label: '天満山前' },
    C5: { t: 'forest', label: '松尾西茂み' },
    C6: { t: 'plain',  label: '松尾西麓' },
    // D列（紅軍 前進兵站所 D3 ＋ 笹尾山 D1）
    D1: { t: 'hill',   label: '笹尾山', keyPoint: true, strategicBonus: 4 },
    D2: { t: 'road',   label: '北国街道西' },
    D3: { t: 'outpost', label: '西前進兵站所', shortLabel: '西兵站', initialOutpostOwner: 'red', keyPoint: true },
    D4: { t: 'plain',  label: '宇喜多陣跡' },
    D5: { t: 'road',   label: '松尾北道' },
    D6: { t: 'hill',   label: '松尾西峰' },
    // E列
    E1: { t: 'hill',   label: '笹尾東尾根', keyPoint: true },
    E2: { t: 'plain',  label: '黒血川西' },
    E3: { t: 'road',   label: '開戦地西', keyPoint: true },
    E4: { t: 'plain',  label: '中央盆地西' },
    E5: { t: 'forest', label: '松尾北林' },
    E6: { t: 'hill',   label: '松尾山山頂', shortLabel: '松尾山', keyPoint: true, strategicBonus: 5 },
    // F列（中央ライン）
    F1: { t: 'forest', label: '伊吹南麓林' },
    F2: { t: 'ford',   label: '黒血川浅瀬' },
    F3: { t: 'road',   label: '関ヶ原中央', keyPoint: true, strategicBonus: 4 },
    F4: { t: 'plain',  label: '中央盆地' },
    F5: { t: 'ford',   label: '藤古川浅瀬' },
    F6: { t: 'hill',   label: '松尾東尾根', keyPoint: true },
    // G列
    G1: { t: 'hill',   label: '岡山（丸山）', keyPoint: true },
    G2: { t: 'plain',  label: '黒血川東' },
    G3: { t: 'road',   label: '開戦地東', keyPoint: true },
    G4: { t: 'plain',  label: '中央盆地東' },
    G5: { t: 'forest', label: '南宮西林' },
    G6: { t: 'plain',  label: '南宮西麓' },
    // H列（白軍 前進兵站所 H3）
    H1: { t: 'plain',  label: '岡山東裾' },
    H2: { t: 'road',   label: '北東連絡道' },
    H3: { t: 'outpost', label: '東前進兵站所', shortLabel: '東兵站', initialOutpostOwner: 'white', keyPoint: true },
    H4: { t: 'plain',  label: '福島陣跡' },
    H5: { t: 'road',   label: '伊勢街道' },
    H6: { t: 'hill',   label: '南宮山麓', keyPoint: true },
    // I列
    I1: { t: 'forest', label: '垂井北林' },
    I2: { t: 'hill',   label: '桃配山', keyPoint: true, strategicBonus: 4 },
    I3: { t: 'road',   label: '中山道東' },
    I4: { t: 'plain',  label: '垂井西原' },
    I5: { t: 'forest', label: '南宮北茂み' },
    I6: { t: 'plain',  label: '南東原' },
    // J列
    J1: { t: 'plain',  label: '北東野' },
    J2: { t: 'road',   label: '桃配裏道' },
    J3: { t: 'road',   label: '東軍本陣跡' },
    J4: { t: 'plain',  label: '垂井原' },
    J5: { t: 'road',   label: '南東連絡道' },
    J6: { t: 'forest', label: '南東林' },
    // K列（白軍・東軍本陣帯）
    K1: { t: 'forest', label: '美濃北林' },
    K2: { t: 'plain',  label: '垂井北丘' },
    K3: { t: 'depot',  label: '東軍輜重庫', ownerDepot: 'white', keyPoint: true },
    K4: { t: 'road',   label: '中山道東口' },
    K5: { t: 'plain',  label: '垂井南原' },
    K6: { t: 'forest', label: '美濃南林' }
  };

  // 3回戦（決勝・史実地形図②）：桶狭間演習図（11×6 = 66ヘックス）
  // 深い雑木林と谷間が入り組むダブルブラインド奇襲特化マップ／前進兵站所：D4・H3
  const OKEHAZAMA_LAYOUT = {
    // A列（紅軍・清洲側本陣帯）
    A1: { t: 'forest', label: '熱田西林' },
    A2: { t: 'plain',  label: '西丘裾' },
    A3: { t: 'depot',  label: '紅軍輜重庫', ownerDepot: 'red', keyPoint: true },
    A4: { t: 'road',   label: '鎌倉街道西' },
    A5: { t: 'plain',  label: '海辺原' },
    A6: { t: 'river',  label: '伊勢湾入江' },
    // B列
    B1: { t: 'forest', label: '北西深林' },
    B2: { t: 'road',   label: '善照寺道' },
    B3: { t: 'road',   label: '紅軍本陣跡' },
    B4: { t: 'plain',  label: '鳴海西野' },
    B5: { t: 'ford',   label: '干潟縁' },
    B6: { t: 'river',  label: '入江浅海' },
    // C列
    C1: { t: 'forest', label: '太子ヶ根西' },
    C2: { t: 'plain',  label: '中嶋砦西' },
    C3: { t: 'forest', label: '鳴海北林' },
    C4: { t: 'road',   label: '鎌倉街道' },
    C5: { t: 'plain',  label: '丹下原' },
    C6: { t: 'forest', label: '南西茂み' },
    // D列（紅軍 前進兵站所 D4 ＋ 善照寺砦 D2）
    D1: { t: 'forest', label: '北尾根密林' },
    D2: { t: 'hill',   label: '善照寺砦', keyPoint: true, strategicBonus: 4 },
    D3: { t: 'road',   label: '中嶋砦', keyPoint: true },
    D4: { t: 'outpost', label: '鳴海前進兵站', shortLabel: '鳴海兵站', initialOutpostOwner: 'red', keyPoint: true },
    D5: { t: 'forest', label: '丸根西林' },
    D6: { t: 'plain',  label: '南海岸原' },
    // E列
    E1: { t: 'hill',   label: '太子ヶ根', keyPoint: true },
    E2: { t: 'forest', label: '狭間北西林' },
    E3: { t: 'forest', label: '釜ヶ谷', keyPoint: true },
    E4: { t: 'road',   label: '鳴海街道' },
    E5: { t: 'hill',   label: '丸根砦跡', keyPoint: true },
    E6: { t: 'forest', label: '南谷林' },
    // F列（中央：田楽狭間）
    F1: { t: 'forest', label: '北密林' },
    F2: { t: 'forest', label: '桶狭間北林' },
    F3: { t: 'plain',  label: '田楽狭間', keyPoint: true, strategicBonus: 5 },
    F4: { t: 'forest', label: '狭間南林' },
    F5: { t: 'ford',   label: '大高川湿地' },
    F6: { t: 'road',   label: '大高南道' },
    // G列
    G1: { t: 'hill',   label: '桶狭間山', keyPoint: true, strategicBonus: 4 },
    G2: { t: 'forest', label: '狭間北東林' },
    G3: { t: 'road',   label: '沓掛街道西' },
    G4: { t: 'forest', label: '大高北林' },
    G5: { t: 'hill',   label: '鷲津砦跡', keyPoint: true },
    G6: { t: 'plain',  label: '大高南原' },
    // H列（白軍 前進兵站所 H3）
    H1: { t: 'forest', label: '北東深林' },
    H2: { t: 'plain',  label: '沓掛西野' },
    H3: { t: 'outpost', label: '大高前進兵站', shortLabel: '大高兵站', initialOutpostOwner: 'white', keyPoint: true },
    H4: { t: 'road',   label: '大高城道' },
    H5: { t: 'forest', label: '鷲津東林' },
    H6: { t: 'plain',  label: '知多北原' },
    // I列
    I1: { t: 'forest', label: '境川北林' },
    I2: { t: 'road',   label: '沓掛街道' },
    I3: { t: 'plain',  label: '沓掛原' },
    I4: { t: 'forest', label: '大高東林' },
    I5: { t: 'road',   label: '東連絡道' },
    I6: { t: 'forest', label: '南東茂み' },
    // J列
    J1: { t: 'plain',  label: '北東丘' },
    J2: { t: 'road',   label: '東街道北' },
    J3: { t: 'road',   label: '白軍本陣跡' },
    J4: { t: 'plain',  label: '沓掛南原' },
    J5: { t: 'road',   label: '東街道南' },
    J6: { t: 'forest', label: '南東林' },
    // K列（白軍・駿河側本陣帯）
    K1: { t: 'forest', label: '三河北林' },
    K2: { t: 'plain',  label: '東丘裾' },
    K3: { t: 'depot',  label: '白軍輜重庫', ownerDepot: 'white', keyPoint: true },
    K4: { t: 'road',   label: '東海道口' },
    K5: { t: 'plain',  label: '東南原' },
    K6: { t: 'forest', label: '三河南林' }
  };

  const MAP_CATALOG = {
    sagami: {
      id: 'sagami',
      name: '相模川演習図',
      category: 'round1',
      cols: 9,
      rows: 5,
      redDepot: 'A3',
      whiteDepot: 'I3',
      redForwardDepot: null,
      whiteForwardDepot: null,
      redDeployCols: ['A', 'B', 'C', 'D'],
      whiteDeployCols: ['F', 'G', 'H', 'I'],
      keyHexes: { northHill: 'D1', northBridge: 'E2', center: 'E3', southBridge: 'E4', eastHill: 'F1' },
      redStart: { hq: 'A3', rInf: 'B4', rCav: 'A4', lInf: 'B2', lArt: 'A2' },
      whiteStart: { hq: 'I3', nInf: 'H2', nArt: 'I2', sInf: 'H4', sCav: 'I4' },
      defaultDeploy: {
        red: { hq: 'B3', right: 'D4', left: 'D2', leftArt: 'C2' },
        white: { hq: 'H3', north: 'F2', northArt: 'G2', south: 'F4' }
      },
      desc: '中央の相模川を挟む二本の橋と北高台・南林を巡る基本演習図。敵騎兵の南迂回に警戒せよ。',
      briefingTip: '北の石橋(E2)と西高台(D1)の砲兵連携、南の木橋(E4)での騎兵機動が鍵になる標準戦場。',
      hexMap: buildHexMap(SAGAMI_LAYOUT)
    },
    uraga: {
      id: 'uraga',
      name: '浦賀水道・沿岸演習図',
      category: 'round2',
      cols: 9,
      rows: 5,
      redDepot: 'A3',
      whiteDepot: 'I3',
      redForwardDepot: null,
      whiteForwardDepot: null,
      redDeployCols: ['A', 'B', 'C', 'D'],
      whiteDeployCols: ['F', 'G', 'H', 'I'],
      keyHexes: { northHill: 'C2', northBridge: 'E2', center: 'E3', southBridge: 'D4', eastHill: 'G2' },
      redStart: { hq: 'A3', rInf: 'B4', rCav: 'A4', lInf: 'B2', lArt: 'A2' },
      whiteStart: { hq: 'I3', nInf: 'H2', nArt: 'I2', sInf: 'H4', sCav: 'I4' },
      defaultDeploy: {
        red: { hq: 'B3', right: 'D4', left: 'C2', leftArt: 'C2' },
        white: { hq: 'H3', north: 'F2', northArt: 'G2', south: 'F4' }
      },
      desc: '北に干潟浅瀬、中央に台場跡と石橋、南に丘陵と山道が並ぶ非対称沿岸マップ。校風の違いが色濃く出る。',
      briefingTip: '北の干潟(D2〜F2)は砲兵不可だが渡河奇襲の抜け道。中央の台場跡(C2/G2)と南丘陵(D4/F4)の制圧が勝負を分ける。',
      hexMap: buildHexMap(URAGA_LAYOUT)
    },
    sekigahara: {
      id: 'sekigahara',
      name: '関ヶ原演習図（史実決勝）',
      category: 'final',
      cols: 11,
      rows: 6,
      redDepot: 'A3',
      whiteDepot: 'K3',
      redForwardDepot: 'D3',
      whiteForwardDepot: 'H3',
      redDeployCols: ['A', 'B', 'C', 'D', 'E'],
      whiteDeployCols: ['G', 'H', 'I', 'J', 'K'],
      keyHexes: { northHill: 'D1', northBridge: 'E3', center: 'F3', southBridge: 'E6', eastHill: 'I2' },
      redStart: { hq: 'A3', rInf: 'B4', rInf2: 'B5', rCav: 'A5', lInf: 'B2', lInf2: 'B1', lArt: 'A2' },
      whiteStart: { hq: 'K3', nInf: 'J2', nInf2: 'J1', nArt: 'K2', sInf: 'J4', sInf2: 'J5', sCav: 'K5' },
      defaultDeploy: {
        red: { hq: 'C3', right: 'E5', left: 'E2', leftArt: 'D1' },
        white: { hq: 'I3', north: 'G2', northArt: 'I2', south: 'G5' }
      },
      desc: '北に笹尾山、南に松尾山、中央を中山道が貫く天下分け目の66ヘックス史実地形図。前進兵站所(D3/H3)の攻防が勝敗を分ける。',
      briefingTip: '笹尾山(D1)・松尾山(E6)・関ヶ原中央(F3)の三大要衝と、前進兵站所(D3/H3)の奪い合いが決勝の要。3刻布陣で野戦築城を活かせ。',
      hexMap: buildHexMap(SEKIGAHARA_LAYOUT)
    },
    okehazama: {
      id: 'okehazama',
      name: '桶狭間演習図（史実決勝）',
      category: 'final',
      cols: 11,
      rows: 6,
      redDepot: 'A3',
      whiteDepot: 'K3',
      redForwardDepot: 'D4',
      whiteForwardDepot: 'H3',
      redDeployCols: ['A', 'B', 'C', 'D', 'E'],
      whiteDeployCols: ['G', 'H', 'I', 'J', 'K'],
      keyHexes: { northHill: 'D2', northBridge: 'E3', center: 'F3', southBridge: 'E5', eastHill: 'G1' },
      redStart: { hq: 'A3', rInf: 'B4', rInf2: 'B5', rCav: 'A5', lInf: 'B2', lInf2: 'B1', lArt: 'A2' },
      whiteStart: { hq: 'K3', nInf: 'J2', nInf2: 'J1', nArt: 'K2', sInf: 'J4', sInf2: 'J5', sCav: 'K5' },
      defaultDeploy: {
        red: { hq: 'C3', right: 'E5', left: 'D2', leftArt: 'D2' },
        white: { hq: 'I3', north: 'G2', northArt: 'G1', south: 'G5' }
      },
      desc: '深い雑木林と谷間が視界を遮る66ヘックス史実奇襲マップ。田楽狭間(F3)と両軍前進兵站所(D4/H3)を巡り、濃霧と豪雨の中で本営を探り合う。',
      briefingTip: '雑木林は距離1まで視認できない。善照寺砦(D2)・桶狭間山(G1)で高所を取りつつ、騎兵で敵本営と前進兵站所(H3)を突け。',
      hexMap: buildHexMap(OKEHAZAMA_LAYOUT)
    }
  };

  function getMap(mapId) {
    return MAP_CATALOG[mapId] || MAP_CATALOG.sagami;
  }

  return {
    TERRAINS,
    MAP_CATALOG,
    getMap
  };
})();
