// ゲーム設定定数（刻数・天候札・狼煙・略号チップ・評価値重み）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Config = {
  VERSION: '1.0.2',
  MAX_TURNS: 10,
  MAX_TELEGRAM_LEN: 40,
  MAX_FLARES: 2,
  SUPPLY_CONVOYS_PER_SIDE: 2,
  SUPPLY_RESPAWN_TURNS: 3,

  // トーナメント・ラウンド別ルール定義（段階的スケールアップ）
  ROUND_RULES: {
    1: {
      round: 1,
      label: '第一回戦（練習試合）',
      shortLabel: '1回戦・練習',
      maxTurns: 8,
      deployTurns: 2,
      unitCount: 5,
      enableWeather: false,
      maxWeatherChanges: 0,
      enableEntrench: false,
      enableSchoolTraits: false,
      enablePrepCustomization: false,
      enableForwardDepot: false,
      enableDusk: false,
      duskStartTurn: 99,
      enableEnemyFlares: false,
      desc: '全8刻・晴天固定・5隊編成。40文字電文・遅延・連絡線・小荷駄の基本演習。'
    },
    2: {
      round: 2,
      label: '第二回戦（準決勝・専門名門校）',
      shortLabel: '2回戦・準決勝',
      maxTurns: 10,
      deployTurns: 2,
      unitCount: 5,
      enableWeather: true,
      maxWeatherChanges: 1,
      enableEntrench: true,
      enableSchoolTraits: true,
      enablePrepCustomization: true,
      enableForwardDepot: false,
      enableDusk: false,
      duskStartTurn: 99,
      enableEnemyFlares: false,
      desc: '全10刻・天候札1回・野戦築城＆校風特性＆事前編成カスタマイズ解禁。'
    },
    3: {
      round: 3,
      label: '決勝戦（名門藩校ダービー・史実地形図）',
      shortLabel: '決勝・史実図',
      maxTurns: 12,
      deployTurns: 3,
      unitCount: 7,
      enableWeather: true,
      maxWeatherChanges: 2,
      enableEntrench: true,
      enableSchoolTraits: true,
      enablePrepCustomization: true,
      enableForwardDepot: true,
      enableDusk: true,
      duskStartTurn: 10,
      enableEnemyFlares: true,
      desc: '全12刻・66ヘックス史実図・7隊大編成・前進兵站所・終盤薄暮(視界-1)・敵狼煙解禁。'
    }
  },

  // 事前準備：自軍の兵科編成プリセット（2回戦〜）
  FORMATIONS: {
    standard: {
      id: 'standard',
      label: '標準三兵編成',
      desc: '右翼＝歩＋騎（決勝＋歩）／左翼＝歩＋砲（決勝＋歩）。バランス重視の横浜定石。'
    },
    mobile: {
      id: 'mobile',
      label: '機動遊撃編成',
      desc: '右翼を騎兵厚め（5隊時は騎＋騎、7隊時は歩＋騎＋騎）に変更。連絡線遮断と前進兵站所奪取に特化。'
    },
    firepower: {
      id: 'firepower',
      label: '重砲支援編成',
      desc: '左翼の砲兵を厚く（5隊時は歩＋強化砲、7隊時は歩＋砲＋砲）。高台からの制圧射撃に特化。'
    }
  },

  // 事前準備：兵力傾斜配分（2回戦〜）
  STRENGTH_SPLITS: {
    even:       { id: 'even',       label: '均等配分',     desc: '全翼へ標準どおりの兵力を配分（±0%）',     hqMod: 1.0,  rightMod: 1.0,  leftMod: 1.0 },
    rightHeavy: { id: 'rightHeavy', label: '右翼重点',     desc: '楓の右翼を増強（+15%）、左翼を薄く（-15%）', hqMod: 1.0,  rightMod: 1.15, leftMod: 0.85 },
    leftHeavy:  { id: 'leftHeavy',  label: '左翼重点',     desc: '鉄平の左翼を増強（+15%）、右翼を薄く（-15%）', hqMod: 1.0,  rightMod: 0.85, leftMod: 1.15 },
    hqHeavy:    { id: 'hqHeavy',    label: '本営旗本重点', desc: '総大将本営を増強（+25%）、両翼を微減（-8%）', hqMod: 1.25, rightMod: 0.92, leftMod: 0.92 }
  },

  // 事前準備：事前訓令（交戦規定・2回戦〜）
  STANDING_ORDERS: {
    standard:  { id: 'standard',  label: '標準訓令',     desc: '規定どおり本営電文に従い、連絡途絶時のみ緊急独断へ移行。' },
    holdFast:  { id: 'holdFast',  label: '死守徹底訓令', desc: '連絡途絶や判断迷い時に後退せず陣地・築城の維持を最優先する。' },
    opportunistic: { id: 'opportunistic', label: '好機独断訓令', desc: '敵本営・前進兵站所の隙を見た際の前線独断を事前承認（独断ペナルティ軽減）。' },
    preserve:  { id: 'preserve',  label: '兵力温存訓令', desc: '損耗35%未満となった部隊は無理な玉砕を避け、自動的に一歩後退して再編を図る。' }
  },

  // 審判長の「天候札」定義
  WEATHERS: {
    clear: {
      id: 'clear',
      name: '晴天（標準）',
      icon: '☀️',
      desc: '視界・移動・伝令ともに標準条件。',
      visionMod: 0,
      artyRangeMod: 0,
      shootAccMod: 0,
      delayMod: 0
    },
    fog: {
      id: 'fog',
      name: '濃霧',
      icon: '🌫️',
      desc: '全隊の視界-1・砲兵の最大射程-1。近接奇襲と騎兵潜入の好機。',
      visionMod: -1,
      artyRangeMod: -1,
      shootAccMod: -5,
      delayMod: 0
    },
    rain: {
      id: 'rain',
      name: '豪雨',
      icon: '🌧️',
      desc: '街道以外の移動コスト+1・射撃命中-15。白兵と陣地防衛が有利。',
      visionMod: 0,
      artyRangeMod: 0,
      shootAccMod: -15,
      delayMod: 0
    },
    wind: {
      id: 'wind',
      name: '強風',
      icon: '💨',
      desc: '遠距離射撃-10・早馬伝令の遅延+1刻。移動本営の前進や狼煙が鍵。',
      visionMod: 0,
      artyRangeMod: 0,
      shootAccMod: -10,
      delayMod: 1
    }
  },

  // 非常信号「狼煙／号砲」（連絡線遮断を無視して1語即伝達）
  FLARE_SIGNALS: [
    { id: 'ALL_ADVANCE', label: '🔥 全軍前進', short: '全軍前進', intent: 'advance', desc: '両翼へ即座に攻勢・前進を指示' },
    { id: 'HOLD_LINE', label: '🛡️ 死守徹底', short: '死守徹底', intent: 'defend', desc: '両翼へ現在地・要衝の徹底防衛を指示' },
    { id: 'RESCUE_HQ', label: '🐎 本営救援', short: '本営救援', intent: 'rescue', desc: '両翼へ本営・兵站拠点の救援と連絡線回復を指示' },
    { id: 'FREE_HAND', label: '⚡ 独断許可', short: '独断許可', intent: 'freehand', desc: '両翼へ侍大将の独断専行を正式許可（ペナルティ免除）' }
  ],

  // 40文字早馬電文用「軍用略号チップ」（本営モード用）
  TELEGRAM_CHIPS: [
    { text: '【攻勢】', hint: '目標へ全力前進・攻勢' },
    { text: '【死守】', hint: '現在地・目標地点を固守' },
    { text: '【迂回】', hint: '騎兵で側面・敵後方へ回り込む' },
    { text: '【敵兵站断】', hint: '敵の連絡線・小荷駄・前進兵站所を遮断' },
    { text: '【敵本営】', hint: '敵本営・敵輜重方向を目標に指定' },
    { text: '【砲撃】', hint: '砲兵の火力支援を要請' },
    { text: '【連絡線】', hint: '味方連絡線の確保・敵騎兵排除' },
    { text: '【退避】', hint: '無理せず後退・再編' },
    { text: '【独断許】', hint: '現地判断での独断専行を許可' },
    { text: '糧乏待', hint: '小荷駄向かう、持久せよ' }
  ],

  // 40文字返電用チップ（前線・侍大将モード → 本営宛）
  FRONTLINE_REPORT_CHIPS: [
    { text: '【了解】', hint: '本営命令を受領・了解を返信（連絡確認＆規律+1）' },
    { text: '【攻撃許可求】', hint: '好機・敵本営等への攻撃＆独断許可を具申' },
    { text: '【小荷駄求】', hint: '算助へ弾薬・兵糧の補給を要請' },
    { text: '【増援求】', hint: '本営旗本隊の救援を要請' },
    { text: '【連絡線危】', hint: '敵騎兵の浸透・連絡線の危機を警告' },
    { text: '【敵本営発見】', hint: '敵本営・主力の座標を報告して攻撃具申' },
    { text: '【退避具申】', hint: '損耗大につき後退・再編の許可を具申' }
  ],

  // プレイヤー担当ロール定義
  ROLES: {
    hq:    { id: 'hq',    label: '⚑ 本営・総大将',     wing: 'hq',    desc: '次郎が総大将として防音本営から両翼へ40文字電文＆小荷駄を指揮。' },
    right: { id: 'right', label: '🐎 右翼・侍大将',   wing: 'right', desc: '次郎が右翼陣幕（歩兵＋騎兵）を担当。綾音総大将AIの遅延電文に対し命令遵守か独断専行かを選ぶ。' },
    left:  { id: 'left',  label: '💣 左翼・侍大将',   wing: 'left',  desc: '次郎が左翼陣幕（歩兵＋砲兵）を担当。綾音総大将AIの遅延電文に対し命令遵守か独断専行かを選ぶ。' }
  },

  // 刻の進行ラベル（最大12刻・決勝終盤は薄暮）
  TURN_LABELS: [
    '開戦前',
    '第一刻（午前九時・開戦）',
    '第二刻（午前十一時・先鋒接触）',
    '第三刻（午後一時・要衝争奪）',
    '第四刻（午後三時・中盤機動）',
    '第五刻（午後五時・天候転機）',
    '第六刻（暮六つ前・連絡線攻防）',
    '第七刻（夕刻・持久戦）',
    '第八刻（終盤戦・総力戦）',
    '第九刻（決戦前夜・最終局面）',
    '第十刻（薄暮・視界低下）',
    '第十一刻（宵闇・最終機動）',
    '第十二刻（終戦の刻・決着）'
  ]
};
