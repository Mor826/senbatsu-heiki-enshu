// 自軍5名＆放送席キャラクター・全国名門対戦校カタログ・動的マップ＆部隊ビルダー
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Data = (function () {
  const Maps = window.Senbatsu.Maps;
  const Config = window.Senbatsu.Config;
  const Hex = window.Senbatsu.Hex;

  // 自軍5名＋放送席キャラクター（元服前の仮名呼び統一）
  const CHARACTERS = {
    jiro: {
      id: 'jiro',
      name: '次郎',
      role: '総大将',
      gender: 'M',
      age: 15,
      bio: '武州横浜伝習所付属高等予備学校・選抜隊総大将。国司元服を目指す15歳。',
      avatarInitial: '次',
      color: '#b83227',
      hqDoctrine: 'balanced',
      frontlineTraits: { courage: 72, initiative: 55, discipline: 70 }
    },
    ayane: {
      id: 'ayane',
      name: '綾音',
      role: '参謀長（先輩）',
      gender: 'F',
      age: 16,
      bio: '兵棋演習部部長の先輩。女性国司元服を目指す実力派。地形定石と仲間の癖を熟知。',
      avatarInitial: '綾',
      color: '#7a3b69',
      hqDoctrine: 'orthodox',
      frontlineTraits: { courage: 70, initiative: 48, discipline: 88 }
    },
    kuroki: {
      id: 'kuroki',
      name: '算助',
      role: '兵站情報参謀',
      gender: 'M',
      age: 15,
      bio: '陰陽寮（算博士）志望の同級生。弾薬・兵糧・遅延刻数・連絡線維持確率の計算担当。',
      avatarInitial: '算',
      color: '#2b4c7e',
      hqDoctrine: 'logistics',
      frontlineTraits: { courage: 58, initiative: 35, discipline: 90 }
    },
    kaede: {
      id: 'kaede',
      name: '楓',
      role: '右翼侍大将',
      gender: 'F',
      age: 15,
      bio: '庶民上がり（馬借筋）の馬術部エース。機動突破と敵連絡線遮断を担う切り込み役。',
      avatarInitial: '楓',
      color: '#c95f1e',
      hqDoctrine: 'aggressive',
      frontlineTraits: { courage: 84, initiative: 74, discipline: 58 }
    },
    teppei: {
      id: 'teppei',
      name: '鉄平',
      role: '左翼侍大将',
      gender: 'M',
      age: 15,
      bio: '鍛冶屋出身・工部省伝習所志望。測量と砲術に長け、高台と橋梁を堅守する要。',
      avatarInitial: '鉄',
      color: '#3f6a4e',
      hqDoctrine: 'defensive',
      frontlineTraits: { courage: 68, initiative: 32, discipline: 86 }
    },
    takase: {
      id: 'takase',
      name: '宗一郎',
      role: '放送席・学生解説',
      gender: 'M',
      age: 15,
      bio: '弁論と兵棋演習解説で鳴らす歴史オタク。防音室の外から神の視点で鋭くツッコミを入れる。',
      avatarInitial: '宗',
      color: '#8b4513'
    },
    mizuno: {
      id: 'mizuno',
      name: '水野アナ',
      role: '横浜地方放送・実況',
      gender: 'F',
      age: 26,
      bio: '武芸祭特番を担当する地方放送局アナウンサー。落ち着いた実況で宗一郎の解説を引き出す。',
      avatarInitial: '実',
      color: '#1f4e5f'
    }
  };

  // 全国名門・付属高等予備学校群カタログ（1回戦／2回戦／3回戦）
  const SCHOOLS = {
    sagamihara: {
      id: 'sagamihara',
      round: 1,
      name: '相模原公立高等予備学校',
      shortName: '相模原公立',
      commander: '慎之介',
      tag: '近隣公立・標準型',
      doctrinePool: ['cavalry_raid', 'hill_artillery', 'center_push'],
      traitName: '標準演習隊',
      traitDesc: '癖のない三兵バランス編成。基本の連絡線と小荷駄運用を確かめる好敵手。',
      bonuses: {},
      unitProfile: 'standard',
      briefing: {
        ayane: '初戦は近隣の相模原公立、総大将は慎之介よ。基本に忠実だから、まずは40文字電文と連絡線の間合いを掴みましょう。',
        kuroki: '相模川演習図は全8刻・晴天固定です。北の石橋(E2)と南の木橋(E4)のどちらに敵騎兵が回るか、小荷駄の安全経路に注意しましょう。',
        kaede: '相手がどう出てきても、南の林から一気に敵の連絡線を叩いてあげるわよ！',
        teppei: '西高台(D1)を確保できれば北橋の制圧は盤石だ。落ち着いて測量するよ。'
      },
      ceremonyQuotes: {
        preMatch: '「横浜伝習所が相手か、燃えるな！胸を借りるつもりで全力でぶつかるぞ！」',
        redWon: '「完敗だ！横浜伝習所の連絡線運用と前線の粘り、さすが名門だな。次の準決勝も応援してるぞ！」',
        redLost: '「やったぞ、横浜伝習所から金星だ！紙一重の勝負だった、またいつでも練習試合しよう！」',
        resign: '「見事な引き際だな。横浜の軍扇の伏せ、いい勉強になったよ。」',
        followup: '「また相模川の盤上で手合わせ願おう。武芸祭の本戦、健闘を祈る！」',
        rengaUpper: '相模川　流れを制す　紅の旗',
        rengaLower: '良き手合わせに　秋風ぞ吹く'
      }
    },
    nagasaki: {
      id: 'nagasaki',
      round: 2,
      name: '肥前長崎伝習所付属',
      shortName: '長崎伝習所',
      commander: '龍馬（仮名・龍太）',
      tag: '蘭学・渡河奇襲のダークホース',
      doctrinePool: ['cavalry_raid', 'center_push'],
      traitName: '海戦渡河術',
      traitDesc: '浅瀬・干潟の移動コストが1になり、水辺からの側面奇襲と騎兵機動に優れる。',
      bonuses: { fordCostOne: true, flankAtkBonus: 8 },
      unitProfile: 'mobile',
      briefing: {
        ayane: '準決勝の相手は肥前長崎伝習所付属！航海・蘭学の名門で、浅瀬を平地同然に渡ってくる「渡河奇襲」が持ち味よ。',
        kuroki: '浦賀水道・沿岸演習図は北の干潟(D2〜F2)が要注意です。野戦築城と天候札もこの試合から解禁されますよ！',
        kaede: '海辺の連中に機動力で負けるわけにはいかないもんね！騎兵同士の化かし合い、受けて立つよ！',
        teppei: '台場跡(C2)から干潟を見下ろせれば、連中の上陸奇襲も砲撃で叩き潰せるはずだ。'
      },
      scoutReport: '長崎伝習所付属は1回戦で小石川養生所付属を干潟からの電撃渡河で撃破。北側水辺の警戒が必須。',
      ceremonyQuotes: {
        preMatch: '「武州横浜の三兵伝習か！わしら長崎の渡河奇襲、潮の目ごと見切れるかのう！」',
        redWon: '「おんしら、潮の目まで読み切ったがか！見事な陸戦指揮ぜよ。決勝でも思い切り暴れてこい！」',
        redLost: '「干潟の風はわしら長崎の味方ぜよ！じゃが横浜の三兵連携、最後まで肝が冷えたわい！」',
        resign: '「退き時を知るんが本当の船頭ぜよ。見事な軍扇の伏せ、敬意を表する！」',
        followup: '「ははっ、いい勝負じゃった！次は海戦図上演習でも手合わせしようぜよ！」',
        rengaUpper: '潮風を　読み切りしかな　武州の陣',
        rengaLower: '波路を越えて　また相見ん'
      }
    },
    yokosuka: {
      id: 'yokosuka',
      round: 2,
      name: '相州横須賀伝習所付属',
      shortName: '横須賀伝習所',
      commander: '重蔵',
      tag: '製鉄・重砲＆厚い兵站',
      doctrinePool: ['hill_artillery'],
      traitName: '製鉄重砲隊',
      traitDesc: '砲兵の火力+12%・弾薬消費軽減。高台・台場跡に陣取られると正面突破は至難。',
      bonuses: { artilleryAtkPct: 12, ammoSave: 4 },
      unitProfile: 'artillery',
      briefing: {
        ayane: '準決勝は隣町の宿敵・横須賀伝習所付属ね。工部省の大技術士候補が揃う重砲と兵站の学校よ。',
        kuroki: '東台場跡(G2)に砲列を敷かれて野戦築城までされると厄介です。算盤上は、砲兵の懐へ騎兵を潜り込ませるのが最善手ですね。',
        kaede: '大砲ばっかり並べる頭でっかちさんたちめ、南の山道から小荷駄ごと引っかき回してあげるよ！',
        teppei: '横須賀の砲術か……同じ工部省志望として、測量と砲戦の精度で負けるわけにはいかないな。'
      },
      scoutReport: '横須賀伝習所付属は1回戦で浅草天文台付属を圧倒的な砲撃戦で粉砕。砲兵陣地を築かれる前の先手が鍵。',
      ceremonyQuotes: {
        preMatch: '「隣町の横浜か。製鉄所仕込みの重砲と兵站の厚み、浦賀の台場で見せてやるぜ！」',
        redWon: '「くっ……俺たちの砲列を懐から崩すとはな。さすが横浜だ、決勝は隣町の分まで勝ってこい！」',
        redLost: '「製鉄所仕込みの火力と兵站が勝ったな。だが横浜の機動戦、紙一重の冷や汗だったぜ。」',
        resign: '「無駄な消耗を避ける合理的な判断だ。工部省志望として、その計算高さに敬意を表する。」',
        followup: '「次はもっと精度の高い砲列を組んでみせる。お互い元服まで腕を磨こうぜ！」',
        rengaUpper: '黒鉄の　砲声抜けて　駆くる駒',
        rengaLower: '技を競いて　明日を拓かん'
      }
    },
    shoheizaka: {
      id: 'shoheizaka',
      round: 2,
      name: '昌平坂学問所付属',
      shortName: '昌平坂学問所',
      commander: '直正',
      tag: '文系最高峰・古式正攻法',
      doctrinePool: ['hill_artillery', 'center_push'],
      traitName: '律令正攻法',
      traitDesc: '全隊の防御+8・規律と陣形維持が極めて堅い。正面からの力押しを跳ね返す。',
      bonuses: { defenseFlat: 8 },
      unitProfile: 'orthodox',
      briefing: {
        ayane: '準決勝は文系最高峰・昌平坂学問所付属よ。太政官官僚ルートらしく、古式に則った鉄壁の正攻法と野戦築城で来るわ。',
        kuroki: '正面の撃ち合いでは防御補正でジリ貧になります。事前ブリーフィングの兵力傾斜配分で一点突破か、連絡線狙いが有効です。',
        kaede: 'お堅いお坊ちゃんたちには、教科書に載ってない奇襲をお見舞いしてあげようよ！',
        teppei: '隙がない相手ほど、こちらの砲撃と築城も丁寧さが問われる。焦らず崩そう。'
      },
      scoutReport: '昌平坂学問所付属は1回戦を無傷に近い陣形維持で判定勝ち。正面の堅さをどう揺さぶるかが焦点。',
      ceremonyQuotes: {
        preMatch: '「横浜伝習所の洋学運用、かねてより興味深く見ておりました。正攻法にてお相手いたします。」',
        redWon: '「古式の定石を破る横浜の洋学運用、まことに見事。礼を尽くした良き一戦であった。」',
        redLost: '「正攻法と陣形の理が通りましたね。されど横浜伝習所の鋭い一手、大いに学ばせていただきました。」',
        resign: '「『徳ある投了』とはまさにこのこと。見事な礼節と引き際、敬服いたします。」',
        followup: '「文武両道の名に恥じぬ名勝負でした。また大学寮や朝廷の場でお会いしましょう。」',
        rengaUpper: '古の　法を超えゆく　新しき風',
        rengaLower: '礼に始まり　礼に結ばん'
      }
    },
    nisshinkan: {
      id: 'nisshinkan',
      round: 3,
      name: '会津・日新館（名門藩校）',
      shortName: '会津・日新館',
      commander: '甚八郎',
      tag: '名門藩校・鉄壁の持久戦',
      doctrinePool: ['hill_artillery'],
      traitName: '什の掟・鉄壁持久',
      traitDesc: '高台・築城の防御+10、兵糧消費-3/刻。前進兵站所を固めて粘り勝つ全国屈指の強豪。',
      bonuses: { defenseFlat: 10, foodSave: 3 },
      unitProfile: 'defensive_7',
      briefing: {
        ayane: 'ついに決勝——相手は名門藩校、会津・日新館よ！鉄壁の防御と粘り強い持久戦、そして66ヘックス7隊の大合戦ね。',
        kuroki: '日新館は3刻の初期布陣で要衝へ野戦築城を固め、前進兵站所を軸に長期戦へ持ち込みます。第10刻以降の「薄暮（視界-1）」も見据えてください！',
        kaede: 'どんなに堅い盾だって、前進兵站所と小荷駄を断てば干上がるわよ！決勝、最高に燃えてきた！',
        teppei: '横浜伝習所の洋学と、会津藩校の伝統の激突だな。俺の砲列で高台の築城をこじ開けてみせる！'
      },
      scoutReport: '【別山準決勝戦評】会津・日新館は加賀・明倫堂との死闘を鉄壁の野戦築城と兵糧戦術で制し決勝進出。要衝を先に譲ると極めて崩しにくい。',
      ceremonyQuotes: {
        preMatch: '「武州横浜伝習所か。洋学の機動戦、お手並み拝見しよう。会津・日新館の『什の掟』、甘く見るなよ。」',
        redWon: '「見事な指揮と粘りだった……。横浜伝習所の洋学、侮り難し。来年の武芸祭では、什の掟にかけて負けぬ！」',
        redLost: '「鉄壁の陣を最後まで崩させなんだ！されど横浜の気迫と知略、決勝に相応しき好敵手であった！」',
        resign: '「無益な玉砕を退けるは真の武士の徳。横浜伝習所の礼節に、会津・日新館一同深く拝礼する！」',
        followup: '「……良い目をしている。元服してそれぞれの任地へ赴いても、今日のこの盤面は生涯忘れぬ。またいつか、酒でも酌み交わしながら語ろう。」',
        rengaUpper: '秋霧を　裂きて進みし　洋の風',
        rengaLower: '磐梯の嶺に　誉れ残さん'
      }
    },
    zoshikan: {
      id: 'zoshikan',
      round: 3,
      name: '薩摩・造士館（名門藩校）',
      shortName: '薩摩・造士館',
      commander: '吉之助',
      tag: '名門藩校・猛烈白兵＆奇襲',
      doctrinePool: ['center_push', 'cavalry_raid'],
      traitName: 'チェスト・猛烈白兵',
      traitDesc: '近接戦闘の攻撃力+14%・先攻イニシアチブ+8。薄暮や霧の中で一気に距離を詰めてくる。',
      bonuses: { meleeAtkPct: 14, initBonus: 8 },
      unitProfile: 'assault_7',
      briefing: {
        ayane: '決勝の相手は薩摩・造士館！全国屈指の白兵突撃と奇襲を誇る名門藩校よ。受けに回ると一瞬で戦線を食い破られるわ。',
        kuroki: '造士館は先攻ダイス補正が高く、白兵火力が凄まじいです。3刻布陣で野戦築城を固め、前進兵站所を死守しつつ砲兵の十字砲火で迎え撃ちましょう！',
        kaede: '真っ向から斬り込んでくるなら、こっちも負けずに側面からカウンターを叩き込んであげる！',
        teppei: '近づかれる前に削るしかない。俺の左翼砲兵で足を止め、本営への突撃を絶対に許さないぞ！'
      },
      scoutReport: '【別山準決勝戦評】薩摩・造士館は仙台・養賢堂を猛烈な中央突破と本営奇襲で撃破。近接戦の破壊力に警戒せよ。',
      ceremonyQuotes: {
        preMatch: '「横浜の連中か、良か目をしておるな！薩摩・造士館のチェスト白兵、霧ごと突き破ってやるわい！」',
        redWon: '「わっぜ強か！おいどんらの突撃を受け切って押し返すとはな……！横浜、見事な優勝じゃ！」',
        redLost: '「チェストー！押し切ったど！じゃが横浜の電文と連絡線捌き、魂が震える好勝負じゃった！」',
        resign: '「潔か引き際じゃ！命と兵を粗末にせぬ総大将こそ、真の強者じゃと敬意を表する！」',
        followup: '「ははっ、礼を言うぞ！元服して国司になっても、今日の一戦は絶対に忘れん。またいつか盤を囲んで語り合おうな！」',
        rengaUpper: '隼人の　刃を受けし　紅の盾',
        rengaLower: '桜島まで　轟く名勝負'
      }
    },
    yokendo: {
      id: 'yokendo',
      round: 3,
      name: '仙台・養賢堂（名門藩校）',
      shortName: '仙台・養賢堂',
      commander: '小十郎',
      tag: '名門藩校・高速騎馬＆連絡線遮断',
      doctrinePool: ['cavalry_raid'],
      traitName: '伊達騎馬軍団',
      traitDesc: '騎兵の視界+1・攻撃+12%。前進兵站所と小荷駄を狙い撃つ変幻自在の機動戦。',
      bonuses: { cavVisionBonus: 1, cavAtkPct: 12 },
      unitProfile: 'cavalry_7',
      briefing: {
        ayane: '決勝は東北の雄、仙台・養賢堂よ！騎馬隊の機動と連絡線遮断にかけては全国一。油断すると本営の背後を突かれるわ。',
        kuroki: '養賢堂は騎兵の視界が広く、前進兵站所(D3/D4)や小荷駄を徹底的に狙ってきます。連絡線を守る護衛歩兵の配置が命綱です！',
        kaede: '伊達の騎馬隊と決勝でやり合えるなんて最高じゃない！馬術部エースの名にかけて、機動戦で上回ってみせるよ！',
        teppei: '動き回る騎兵には高台と築城で軸をぶらさずに迎え撃つのが鉄則だ。連携して包囲しよう。'
      },
      scoutReport: '【別山準決勝戦評】仙台・養賢堂は会津・日新館の小荷駄縦列を2度撃破し、連絡線遮断で逆転勝利。前進兵站所の防衛が最優先。',
      ceremonyQuotes: {
        preMatch: '「横浜伝習所か、噂は聞いているぜ。伊達の騎馬軍団が、お前らの連絡線をどこまで揺さぶれるか楽しみだ！」',
        redWon: '「伊達の騎馬軍団を逆に手玉に取るとは……！横浜伝習所の兵站と機動、脱帽だ。見事な優勝おめでとう！」',
        redLost: '「速さと連絡線戦は仙台の十八番だ！だが横浜の粘り強さには最後の刻まで気を抜けなかったぜ！」',
        resign: '「盤面が見えているからこその潔い軍扇の伏せだな。爽やかな一戦だった、礼を言う！」',
        followup: '「くそっ、悔しいけど最高に面白い決勝だったぜ！元服して大人になったら、また別の戦場で再戦しよう！」',
        rengaUpper: '三日月の　騎馬をも凌ぐ　早馬かな',
        rengaLower: '青葉の風よ　また競い合わん'
      }
    }
  };

  // アクティブ試合状態（試合開始時に setActiveMatch で切り替える）
  let activeMap = Maps.getMap('sagami');
  let activeSchool = SCHOOLS.sagamihara;
  let activeRound = 1;
  let activeMatchInfo = {
    id: 'match_01_sagami',
    round: 1,
    title: '武芸祭・選抜兵棋演習 第一回戦（練習試合）',
    mapId: 'sagami',
    mapName: activeMap.name,
    redSchool: '武州横浜伝習所付属高等予備学校',
    whiteSchool: activeSchool.name,
    whiteShort: activeSchool.shortName,
    whiteCommander: `${activeSchool.shortName}・総大将 ${activeSchool.commander}`,
    whiteSchoolId: activeSchool.id,
    whiteDoctrine: 'balanced_raid',
    desc: activeMap.desc
  };

  function setActiveMatch(opts) {
    const round = (opts && opts.round) || 1;
    const mapId = (opts && opts.mapId) || (round === 1 ? 'sagami' : round === 2 ? 'uraga' : 'sekigahara');
    const schoolId = (opts && opts.schoolId) || 'sagamihara';
    activeRound = round;
    activeMap = Maps.getMap(mapId);
    activeSchool = SCHOOLS[schoolId] || SCHOOLS.sagamihara;
    Hex.configureGrid(activeMap.cols, activeMap.rows);

    const rule = Config.ROUND_RULES[round] || Config.ROUND_RULES[1];
    activeMatchInfo = {
      id: `match_r${round}_${mapId}_${schoolId}`,
      round,
      title: `武芸祭・選抜兵棋演習 ${rule.label}`,
      mapId: activeMap.id,
      mapName: activeMap.name,
      redSchool: '武州横浜伝習所付属高等予備学校',
      whiteSchool: activeSchool.name,
      whiteShort: activeSchool.shortName,
      whiteCommander: `${activeSchool.shortName}・総大将 ${activeSchool.commander}`,
      whiteSchoolId: activeSchool.id,
      whiteDoctrine: activeSchool.doctrinePool[0] || 'cavalry_raid',
      desc: activeMap.desc
    };
    return activeMatchInfo;
  }

  // 兵力傾斜配分を適用して整数化
  function scaleStr(base, mod) {
    return Math.max(80, Math.round((base * (mod || 1)) / 5) * 5);
  }

  // 紅軍（自軍）初期部隊ビルダー（5隊 or 7隊、編成プリセット＆兵力傾斜配分反映）
  function buildRedUnits(opts) {
    const mapDef = (opts && opts.mapDef) || activeMap;
    const unitCount = (opts && opts.unitCount) || 5;
    const formationId = (opts && opts.formationId) || 'standard';
    const splitId = (opts && opts.splitId) || 'even';
    const split = Config.STRENGTH_SPLITS[splitId] || Config.STRENGTH_SPLITS.even;
    const st = mapDef.redStart;

    const units = [
      {
        id: 'RED_HQ', side: 'red', wing: 'hq', commanderId: 'jiro',
        name: '総大将本営（旗本隊）', short: '本営', unitType: 'hq',
        startHex: st.hq, maxStrength: scaleStr(180, split.hqMod),
        movePoints: 2, rangeMax: 1, vision: 2, ammo: 100, food: 100, isHQ: true
      }
    ];

    if (unitCount >= 7) {
      // 決勝7隊編成（本営1＋右翼3＋左翼3）
      const r2Type = formationId === 'mobile' ? 'cavalry' : 'infantry';
      const l2Type = formationId === 'firepower' ? 'artillery' : 'infantry';
      units.push(
        {
          id: 'RED_R_INF', side: 'red', wing: 'right', commanderId: 'kaede',
          name: '右翼第一歩兵隊', short: '右歩一', unitType: 'infantry',
          startHex: st.rInf, maxStrength: scaleStr(220, split.rightMod),
          movePoints: 2, rangeMax: 1, vision: 2, ammo: 100, food: 100
        },
        {
          id: 'RED_R_INF2', side: 'red', wing: 'right', commanderId: 'kaede',
          name: r2Type === 'cavalry' ? '右翼第二騎兵隊' : '右翼第二歩兵隊',
          short: r2Type === 'cavalry' ? '右騎二' : '右歩二',
          unitType: r2Type,
          startHex: st.rInf2 || st.rInf, maxStrength: scaleStr(r2Type === 'cavalry' ? 160 : 200, split.rightMod),
          movePoints: r2Type === 'cavalry' ? 3 : 2, rangeMax: 1, vision: r2Type === 'cavalry' ? 3 : 2,
          ammo: r2Type === 'cavalry' ? 90 : 100, food: 100
        },
        {
          id: 'RED_R_CAV', side: 'red', wing: 'right', commanderId: 'kaede',
          name: '右翼遊撃騎兵隊', short: '右騎', unitType: 'cavalry',
          startHex: st.rCav, maxStrength: scaleStr(160, split.rightMod),
          movePoints: 3, rangeMax: 1, vision: 3, ammo: 90, food: 100
        },
        {
          id: 'RED_L_INF', side: 'red', wing: 'left', commanderId: 'teppei',
          name: '左翼第一歩兵隊', short: '左歩一', unitType: 'infantry',
          startHex: st.lInf, maxStrength: scaleStr(220, split.leftMod),
          movePoints: 2, rangeMax: 1, vision: 2, ammo: 100, food: 100
        },
        {
          id: 'RED_L_INF2', side: 'red', wing: 'left', commanderId: 'teppei',
          name: l2Type === 'artillery' ? '左翼第二砲兵隊' : '左翼第二歩兵隊',
          short: l2Type === 'artillery' ? '左砲二' : '左歩二',
          unitType: l2Type,
          startHex: st.lInf2 || st.lInf, maxStrength: scaleStr(l2Type === 'artillery' ? 125 : 200, split.leftMod),
          movePoints: l2Type === 'artillery' ? 1 : 2, rangeMax: l2Type === 'artillery' ? 3 : 1, vision: 2,
          ammo: 100, food: 100
        },
        {
          id: 'RED_L_ART', side: 'red', wing: 'left', commanderId: 'teppei',
          name: '左翼主力砲兵隊', short: '左砲', unitType: 'artillery',
          startHex: st.lArt, maxStrength: scaleStr(130, split.leftMod),
          movePoints: 1, rangeMax: 3, vision: 2, ammo: 100, food: 100
        }
      );
    } else {
      // 1〜2回戦 5隊編成（本営1＋右翼2＋左翼2：firepowerは左砲+20の代わりに左歩-20で総兵力等価）
      const r1Type = formationId === 'mobile' ? 'cavalry' : 'infantry';
      const lArtStr = formationId === 'firepower' ? 150 : 130;
      const lInfStr = formationId === 'firepower' ? 200 : 220;
      const r1Str = formationId === 'mobile' ? 175 : 220;
      units.push(
        {
          id: 'RED_R_INF', side: 'red', wing: 'right', commanderId: 'kaede',
          name: r1Type === 'cavalry' ? '右翼先鋒騎兵隊' : '右翼歩兵隊',
          short: r1Type === 'cavalry' ? '右騎一' : '右歩',
          unitType: r1Type,
          startHex: st.rInf, maxStrength: scaleStr(r1Str, split.rightMod),
          movePoints: r1Type === 'cavalry' ? 3 : 2, rangeMax: 1, vision: r1Type === 'cavalry' ? 3 : 2,
          ammo: r1Type === 'cavalry' ? 95 : 100, food: 100
        },
        {
          id: 'RED_R_CAV', side: 'red', wing: 'right', commanderId: 'kaede',
          name: '右翼騎兵隊', short: '右騎', unitType: 'cavalry',
          startHex: st.rCav, maxStrength: scaleStr(160, split.rightMod),
          movePoints: 3, rangeMax: 1, vision: 3, ammo: 90, food: 100
        },
        {
          id: 'RED_L_INF', side: 'red', wing: 'left', commanderId: 'teppei',
          name: '左翼歩兵隊', short: '左歩', unitType: 'infantry',
          startHex: st.lInf, maxStrength: scaleStr(lInfStr, split.leftMod),
          movePoints: 2, rangeMax: 1, vision: 2, ammo: 100, food: 100
        },
        {
          id: 'RED_L_ART', side: 'red', wing: 'left', commanderId: 'teppei',
          name: formationId === 'firepower' ? '左翼強化砲兵隊' : '左翼砲兵隊',
          short: '左砲', unitType: 'artillery',
          startHex: st.lArt, maxStrength: scaleStr(lArtStr, split.leftMod),
          movePoints: 1, rangeMax: 3, vision: 2, ammo: 100, food: 100
        }
      );
    }
    return units;
  }

  // 白軍（敵校）初期部隊ビルダー（校風プロファイル反映）
  function buildWhiteUnits(opts) {
    const mapDef = (opts && opts.mapDef) || activeMap;
    const school = (opts && opts.school) || activeSchool;
    const unitCount = (opts && opts.unitCount) || 5;
    const st = mapDef.whiteStart;
    const prof = school.unitProfile || 'standard';
    const cavVis = 3 + ((school.bonuses && school.bonuses.cavVisionBonus) || 0);

    const units = [
      {
        id: 'WHT_HQ', side: 'white', wing: 'hq',
        name: `${school.shortName}本営`, short: '白本', unitType: 'hq',
        startHex: st.hq, maxStrength: 185,
        movePoints: 2, rangeMax: 1, vision: 2, ammo: 100, food: 100, isHQ: true
      }
    ];

    if (unitCount >= 7) {
      // 決勝7隊（日新館＝重歩兵＆砲厚め／造士館＝精鋭歩兵＆奇襲騎兵／養賢堂＝騎兵2隊）
      const n2Type = prof === 'defensive_7' ? 'artillery' : 'infantry';
      const s2Type = prof === 'cavalry_7' ? 'cavalry' : 'infantry';
      units.push(
        {
          id: 'WHT_N_INF', side: 'white', wing: 'north',
          name: '白軍北翼第一歩兵', short: '白北一', unitType: 'infantry',
          startHex: st.nInf, maxStrength: prof === 'defensive_7' ? 235 : 220,
          movePoints: 2, rangeMax: 1, vision: 2, ammo: 100, food: 100
        },
        {
          id: 'WHT_N_INF2', side: 'white', wing: 'north',
          name: n2Type === 'artillery' ? '白軍北翼第二砲兵' : '白軍北翼第二歩兵',
          short: n2Type === 'artillery' ? '白砲二' : '白北二',
          unitType: n2Type,
          startHex: st.nInf2 || st.nInf, maxStrength: n2Type === 'artillery' ? 130 : 210,
          movePoints: n2Type === 'artillery' ? 1 : 2, rangeMax: n2Type === 'artillery' ? 3 : 1, vision: 2,
          ammo: 100, food: 100
        },
        {
          id: 'WHT_N_ART', side: 'white', wing: 'north',
          name: '白軍北翼砲兵', short: '白北砲', unitType: 'artillery',
          startHex: st.nArt, maxStrength: 135,
          movePoints: 1, rangeMax: 3, vision: 2, ammo: 100, food: 100
        },
        {
          id: 'WHT_S_INF', side: 'white', wing: 'south',
          name: '白軍南翼第一歩兵', short: '白南一', unitType: 'infantry',
          startHex: st.sInf, maxStrength: prof === 'assault_7' ? 235 : 220,
          movePoints: 2, rangeMax: 1, vision: 2, ammo: 100, food: 100
        },
        {
          id: 'WHT_S_INF2', side: 'white', wing: 'south',
          name: s2Type === 'cavalry' ? '白軍南翼第二騎兵' : '白軍南翼第二歩兵',
          short: s2Type === 'cavalry' ? '白騎二' : '白南二',
          unitType: s2Type,
          startHex: st.sInf2 || st.sInf, maxStrength: s2Type === 'cavalry' ? 165 : 210,
          movePoints: s2Type === 'cavalry' ? 3 : 2, rangeMax: 1, vision: s2Type === 'cavalry' ? cavVis : 2,
          ammo: s2Type === 'cavalry' ? 95 : 100, food: 100
        },
        {
          id: 'WHT_S_CAV', side: 'white', wing: 'south',
          name: '白軍南翼騎兵', short: '白南騎', unitType: 'cavalry',
          startHex: st.sCav, maxStrength: prof === 'cavalry_7' ? 175 : 160,
          movePoints: 3, rangeMax: 1, vision: cavVis, ammo: 90, food: 100
        }
      );
    } else {
      // 1〜2回戦 5隊（長崎＝騎兵2寄り／横須賀＝砲兵強化／昌平坂＝歩兵厚め）
      const sInfType = prof === 'mobile' ? 'cavalry' : 'infantry';
      const nArtStr = prof === 'artillery' ? 150 : 130;
      const nInfStr = prof === 'orthodox' ? 235 : 220;
      units.push(
        {
          id: 'WHT_N_INF', side: 'white', wing: 'north',
          name: '白軍北翼歩兵', short: '白北歩', unitType: 'infantry',
          startHex: st.nInf, maxStrength: nInfStr,
          movePoints: 2, rangeMax: 1, vision: 2, ammo: 100, food: 100
        },
        {
          id: 'WHT_N_ART', side: 'white', wing: 'north',
          name: prof === 'artillery' ? '白軍重砲兵' : '白軍北翼砲兵',
          short: '白北砲', unitType: 'artillery',
          startHex: st.nArt, maxStrength: nArtStr,
          movePoints: 1, rangeMax: 3, vision: 2, ammo: 100, food: 100
        },
        {
          id: 'WHT_S_INF', side: 'white', wing: 'south',
          name: sInfType === 'cavalry' ? '白軍南翼先鋒騎兵' : '白軍南翼歩兵',
          short: sInfType === 'cavalry' ? '白騎一' : '白南歩',
          unitType: sInfType,
          startHex: st.sInf, maxStrength: sInfType === 'cavalry' ? 170 : nInfStr,
          movePoints: sInfType === 'cavalry' ? 3 : 2, rangeMax: 1, vision: sInfType === 'cavalry' ? cavVis : 2,
          ammo: sInfType === 'cavalry' ? 95 : 100, food: 100
        },
        {
          id: 'WHT_S_CAV', side: 'white', wing: 'south',
          name: '白軍南翼騎兵', short: '白南騎', unitType: 'cavalry',
          startHex: st.sCav, maxStrength: 160,
          movePoints: 3, rangeMax: 1, vision: cavVis, ammo: 90, food: 100
        }
      );
    }
    return units;
  }

  return {
    TERRAINS: Maps.TERRAINS,
    CHARACTERS,
    SCHOOLS,
    setActiveMatch,
    buildRedUnits,
    buildWhiteUnits,
    get ACTIVE_MAP() { return activeMap; },
    get ACTIVE_SCHOOL() { return activeSchool; },
    get ACTIVE_ROUND() { return activeRound; },
    get HEX_MAP() { return activeMap.hexMap; },
    get MATCH_INFO() { return activeMatchInfo; },
    get RED_DEPOT_HEX() { return activeMap.redDepot; },
    get WHITE_DEPOT_HEX() { return activeMap.whiteDepot; },
    get RED_FORWARD_DEPOT() { return activeMap.redForwardDepot; },
    get WHITE_FORWARD_DEPOT() { return activeMap.whiteForwardDepot; },
    get RED_UNITS() { return buildRedUnits({ mapDef: activeMap, unitCount: 5 }); },
    get WHITE_UNITS() { return buildWhiteUnits({ mapDef: activeMap, school: activeSchool, unitCount: 5 }); }
  };
})();
