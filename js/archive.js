// 完走特典アーカイブ（Utils.loadScriptOnce による遅延ロード専用）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Archive = (function () {
  const { Utils, Portraits } = window.Senbatsu;
  const av = (id) => (Portraits && Portraits.getSvg ? Portraits.getSvg(id, 44) : '');

  function loadMultiverse() {
    try {
      const raw = localStorage.getItem('mor826_multiverse_v1');
      return raw ? JSON.parse(raw) : {};
    } catch (_e) {
      return {};
    }
  }

  function renderInto(container, meta) {
    const mv = loadMultiverse();
    const hasGungitaku = Boolean(mv.gungitaku && (mv.gungitaku.cleared || mv.gungitaku.won));
    const hasTaisei = Boolean(mv.taisei && mv.taisei.cleared);
    const hasLab = Boolean((mv.labScale && mv.labScale.cleared) || (mv.labscale && mv.labscale.cleared));

    const mvNotes = [];
    if (hasGungitaku) {
      mvNotes.push('🍶 『軍議卓：鳥羽伏見の戦い』クリア記録を確認：十数年後、元服を経てそれぞれの道へ進んだ次郎・黒木（算助）・高瀬（宗一郎）は、官位も大型タイピンも外して15歳に戻れる聖域『OB会館』の酒席で再び盤を囲むことになる。その席で負けた方が詠む「罰ゲーム和歌」の起源こそ、この武芸祭の『終戦の連歌』であった。');
    }
    if (hasTaisei) {
      mvNotes.push('📜 『大政稟議』クリア記録を確認：幕末の直轄伝習所・学問所がそのまま名門付属高等予備学校群として受け継がれ、国司元服・国司裳着・省令元服の登竜門となっている。');
    }
    if (hasLab) {
      mvNotes.push('🧪 『ラボ・スケール』クリア記録を確認：異なる時代と立場であっても、限られた情報と予算・兵站の中で現場と本部の板挟みに向き合う構図は変わらない。');
    }

    container.innerHTML = `
      <section class="manual-sec">
        <h3>📺 横浜地方放送・武芸祭特番『選抜兵棋演習』制作資料</h3>
        <p>毎年秋に開催される高等予備学校・武芸祭は、実馬に騎乗して行う<strong>騎馬戦</strong>（棒武装＋鉢巻奪取＆風船割り）、<strong>徒士戦（組打）</strong>、<strong>通し矢</strong>、<strong>馬術競争</strong>、<strong>駅伝競走</strong>、そして看板競技であるダブルブラインド図上演習<strong>『選抜兵棋演習』</strong>で構成される。全国大会の経過は地方放送局で生中継され、観客席と中継ブースだけが「中央電子沙盤（神の視点）」と「審判団の秘匿ダイス」を見守る。</p>
        <p><strong>元服前の「仮名呼び」文化</strong>：高等予備学校生はまだ元服（成人認定）を経ておらず家名を公に名乗る（家を代表する）権限を持たないため、学内では全員が仮名（通称）で呼び合うのが礼法である。算助（のちの黒木算助）や宗一郎（のちの高瀬宗一郎）も、この頃はみな仮名で呼び合っていた（※なお前段の中等学校が単位制で修業年数不定［家業手伝いで10年かける者もいる］なため、高等予備学校の生徒の年齢は本来バラバラだが、武芸祭の選抜代表には各校とも飛び級組のエース級［15〜16歳前後の俊英］を揃えてくる傾向が強い）。</p>
        <p><strong>終戦の連歌と拝礼</strong>：勝敗が決すると、両軍10名は防音隔室を出て中央電子沙盤前に整列し、互いに礼を交わしたうえで敗者が上の句（五・七・五）、勝者の総大将が下の句（七・七）を詠み継ぐのが古式に則った武芸祭の締めくくりである。</p>
      </section>

      <section class="manual-sec">
        <h3>⚖ 高等予備学校と「元服・進学制度」ガイド</h3>
        <p>公武合体によって幕府の制度が受け継がれたこの国では、統治者たる者に<strong>文武両道</strong>が求められており、<strong>「武士」とは本来「文系行政職 兼 武官」を育成する制度</strong>である（なお純粋な武官専門の養成には別途<strong>兵学寮</strong>が置かれている）。ゆえに武士は律令実務・大福帳の簿記・和歌の品性から武芸・馬術・兵棋演習までを一体で修める。広義の<strong>「元服（成人認定）」</strong>を経て初めて国政選挙権と独立財産権（大福帳・分家）を持つ公民となり、<strong>高等予備学校（旧制中学相当）</strong>は正規の元服を勝ち取るための勝負の場である。</p>
        <details class="archive-details">
          <summary>📖 元服制度の詳しい仕組み（国司元服・国司裳着・省令元服 ＆ 進路レンジ一覧）</summary>
          <div class="archive-details-body">
            <ul>
              <li><strong>国司元服（本来の正規元服）→ 武士（旗本級）→ 高等学校で武士（大名級）</strong>：国司が運営する厳正な実力試験（何歳でも受験可・忖度一切なし）。<strong>合格した時点で即元服</strong>でき、早い者は<strong>15歳前後</strong>で<strong>武士（旗本級）</strong>となり、家名・分家・大福帳と廃刀令の代替特権<strong>「帯刀（大型タイピン）」</strong>が許される。さらに<strong>20歳以下の武士（旗本級）</strong>は完全国営の<strong>高等学校（旧制の帝国大学相当）</strong>を受験でき、卒業すれば<strong>武士（大名級）</strong>へ昇る。</li>
              <li><strong>国司裳着 → 女史 → 研修修了で才媛</strong>：高等予備学校を修了して裳着試験に合格すると<strong>女史</strong>（家中での経済独立権・実家継承権）となり、優秀者は国司推薦の研修を修了して<strong>才媛</strong>（国二準キャリア扱い）へ進む。なお歴史上、女性でも武芸・馬術免除を断り<strong>正面から国司元服（武士）を突破する道</strong>も確立されており、志望に応じて双方を選べる。</li>
              <li><strong>省令元服（学士・技術士による読み替え元服）</strong>：国司元服試験を受けずに大学寮（文系）・陰陽寮（理数）・典薬寮（医薬）・工部省伝習所（工学）へ進学し、<strong>「学士」「技術士（親方）」</strong>を取得すると省令の読み替えが働いて元服同等とみなされる制度。一般の庶民が普通に専門課程へ進む場合、<strong>20代前半</strong>での省令元服となる。一方、<strong>名門伝習所・学問所付属へ通う層は、10代後半で先に国司元服試験を突破して旗本級となった上で各専門機関へ進学し、学士・博士・大技術士を目指す</strong>のが王道である。</li>
            </ul>
            <div class="table-scroll" style="margin:8px 0 0;">
              <table class="manual-table">
                <thead>
                  <tr>
                    <th>進路レンジ</th>
                    <th>元服・目標の到達点</th>
                    <th>代表的な学校群（武芸祭での位置づけ）</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>実務・旗本コース</strong></td>
                    <td>10代後半で国司元服（旗本級）／ 女史</td>
                    <td><strong>相模原公立高等予備学校</strong>（1回戦）── 国司庁運営の実業寄り標準課程。堅実に旗本・女史資格を取り地域や実務の現場へ出る。</td>
                  </tr>
                  <tr>
                    <td><strong>旗本＋専門最高峰コース</strong></td>
                    <td>10代後半で国司元服（旗本級）<br>→ 専門機関で<strong>学士・博士・大技術士</strong></td>
                    <td><strong>長崎・横須賀・昌平坂・小石川・浅草天文台</strong>（2回戦）── 20代前半の省令元服を待たず、先に旗本資格を取った上で各寮・工部省の頂点を極める。</td>
                  </tr>
                  <tr>
                    <td><strong>大名級・総合統率コース</strong></td>
                    <td>20歳以下で国司元服（旗本級）<br>→ <strong>高等学校（武士・大名級）</strong></td>
                    <td><strong>武州横浜伝習所付属 ＆ 全国名門『藩校』</strong>［日新館・造士館・養賢堂・明倫堂］（決勝）── 文武・洋学・馬術・兵棋すべてを極める王道エリート。</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </details>

        <details class="archive-details">
          <summary>📝 国司元服試験の詳細（受験資格・学識試験・4つの実技試験）</summary>
          <div class="archive-details-body">
            <p style="margin:0;">そもそも<strong>「武芸初段2科目＋馬術・日馬連C級」</strong>が試験を受けるための<strong>受験資格</strong>——要は「この水準に満たない者は実技で怪我をするからお引き取りください」という安全足切りである（通達で緩和された現行基準であり、名門武家や藩校では「目録・B級が当然」という暗黙圧が健在）。その上で、和書・唐宋漢文・洋書（蘭語／英語）・和算・政治経済を問う全国共通の<strong>学識試験（センター試験相当）</strong>に加え、<strong>実技・実務試験</strong>として①一合（一文）の誤差も許されない<strong>大福帳（簿記・算術）</strong>、②律令条文から不徳を避ける判断を問う<strong>律令実務ケーススタディ</strong>、③即興で一首詠んで品性を確かめる<strong>『和歌』</strong>（次郎の大の苦手科目）、④<strong>武芸・馬術実技</strong>（次郎は代々の家風で目録・B級まで仕込まれていたため全く苦にしなかった）のすべてで規定点以上を求められる。</p>
          </div>
        </details>
      </section>

      <section class="manual-sec">
        <h3>🚩 武州横浜伝習所付属 選抜チーム横顔</h3>
        <div class="archive-grid">
          <div class="archive-card with-avatar">
            <div class="archive-avatar">${av('jiro')}</div>
            <div class="archive-card-body">
              <strong>次郎（15歳・本営総大将／前線侍大将）</strong>
              <p>国司元服を目指す本家後継。代々の武家の気風ゆえ剣・弓の目録と馬術日馬連B級まで仕込まれた実力派で、大局観と仲間を信じる度量が持ち味。ただし元服試験の最終関門「即興和歌」だけは大の苦手で、終戦の連歌では宗一郎によく茶化される。</p>
            </div>
          </div>
          <div class="archive-card with-avatar">
            <div class="archive-avatar">${av('ayane')}</div>
            <div class="archive-card-body">
              <strong>綾音（16歳・参謀長／前線プレイ時総大将）</strong>
              <p>横浜伝習所付属の女傑先輩。大局を見渡す冷静な進言と、前線からの具申を的確に捌く統率力でチームを束ねる。才媛・女性武士のいずれにも届く文武の才を持ち、終戦の連歌では雅な返歌を即興で詠んで会場から拍手を浴びる。</p>
            </div>
          </div>
          <div class="archive-card with-avatar">
            <div class="archive-avatar">${av('kuroki')}</div>
            <div class="archive-card-body">
              <strong>算助（15歳・兵站情報参謀）</strong>
              <p>国司元服を経て陰陽寮（算博士）を志す和算・測量の鬼才。連絡線遅延・小荷駄往復刻・弾薬兵糧の消耗を暗算で弾き出す本営の頭脳。浅草天文台付属のライバルたちとは計算速度を競い合う仲。</p>
            </div>
          </div>
          <div class="archive-card with-avatar">
            <div class="archive-avatar">${av('kaede')}</div>
            <div class="archive-card-body">
              <strong>楓（15歳・右翼侍大将）</strong>
              <p>庶民上がり（馬借筋）の馬術部エース。出自や性別を問わず実力と徳で国司元服を目指せる横浜の校風を体現する切り込み隊長。騎兵の機動力を活かした連絡線遮断と敵小荷駄襲撃にかけては全国屈指。</p>
            </div>
          </div>
          <div class="archive-card with-avatar">
            <div class="archive-avatar">${av('teppei')}</div>
            <div class="archive-card-body">
              <strong>鉄平（15歳・左翼侍大将）</strong>
              <p>鍛冶屋出身・国司元服から工部省伝習所（技術士・大親方）を志す砲術＆築城スペシャリスト。高台と橋梁を測量図どおりに固守するチームの盾。隣町の横須賀伝習所付属には強い対抗心を燃やしている。</p>
            </div>
          </div>
          <div class="archive-card with-avatar">
            <div class="archive-avatar">${av('takase')}</div>
            <div class="archive-card-body">
              <strong>宗一郎（15歳・放送席学生解説）</strong>
              <p>歴史と兵学をこよなく愛する弁論部の名物解説員。水野アナとの軽妙な掛け合いで、防音隔室の中のすれ違いや秘匿ダイスのドラマを視聴者へ分かりやすく届ける。</p>
            </div>
          </div>
        </div>
      </section>

      <section class="manual-sec">
        <h3>🏛 旧直轄伝習所・学問所系 付属高等予備学校ガイド（1〜2回戦・専門名門）</h3>
        <p class="small-note" style="margin-bottom:8px;">幕末の直轄伝習所・学問所がそのまま発展した国立・名門付属校群。なおこの国の語学教育では、唐・宋代の律令法典や古典籍を読み解く<strong>「漢文」が全校共通の第一外国語（絶対必修）</strong>であり、その上に<strong>蘭語（オランダ語）・英語</strong>（一部専門校で仏語）が第二外国語として配される。</p>
        <div class="archive-grid">
          <div class="archive-card">
            <strong>武州横浜伝習所付属（母校・紅軍）</strong>
            <p>横浜三兵伝習所の系譜。出自や性別を問わず実力と徳で選抜隊を編成し、連絡線と小荷駄を駆使する近代戦術が校風。</p>
            <p class="archive-curriculum">📚 特色履修：第一外国語（漢文）＋第二外国語<strong>英語</strong>（仏語兵学講読）／近代兵学・三兵教練・馬術・兵站管理</p>
          </div>
          <div class="archive-card">
            <strong>肥前長崎伝習所付属（総大将：龍太）</strong>
            <p>長崎海軍伝習所の系譜。武芸祭の名物はカッター競漕と海戦図上演習だが、陸戦でも干潟や浅瀬を平地同然に駆ける「海戦渡河術」のダークホース。</p>
            <p class="archive-curriculum">📚 特色履修：第一外国語（漢文）＋第二外国語<strong>蘭語（オランダ語）</strong>・通商英語／造船工学・天測航海術・鴻臚館（電子関所）実務</p>
          </div>
          <div class="archive-card">
            <strong>相州横須賀伝習所付属（総大将：重蔵）</strong>
            <p>横須賀製鉄所の系譜。工部省大技術士（大親方）への登竜門で、製鉄所仕込みの重砲火力と厚い弾薬兵站を誇る隣町の宿敵。</p>
            <p class="archive-curriculum">📚 特色履修：第一外国語（漢文）＋第二外国語（英・蘭）＋<strong>仏語技術原書</strong>／製鉄冶金・精密機械・弾道測量・重砲運用</p>
          </div>
          <div class="archive-card">
            <strong>昌平坂学問所付属（総大将：直正）</strong>
            <p>太政官官僚・大学寮ルートの文系最高峰。古式典礼に則った鉄壁の正攻法と陣形維持、「徳ある投了」を尊ぶ高い礼節が持ち味。</p>
            <p class="archive-curriculum">📚 特色履修：<strong>第一外国語（唐宋漢文・律令原典）特化</strong>・四書五経・国史・和歌（連歌実作）・古式典礼</p>
          </div>
          <div class="archive-card">
            <strong>小石川養生所（御薬園）付属</strong>
            <p>目安箱から生まれた医薬系エリート校（典薬寮への登竜門）。内科は本草・漢方系、外科は解体新書方式の蘭学口語が伝統。今大会は1回戦で長崎伝習所と激突。</p>
            <p class="archive-curriculum">📚 特色履修：<strong>第一外国語（漢文：内科・本草学）＋第二外国語（蘭語：解体新書系外科）</strong>／調剤実習（御薬園）・公衆衛生</p>
          </div>
          <div class="archive-card">
            <strong>浅草天文台（天文方）付属</strong>
            <p>陰陽寮・天文博士／算博士志望が集う理数系聖地。精密な天候予測と弾道計算を得意とする。今大会は1回戦で横須賀伝習所と激突。</p>
            <p class="archive-curriculum">📚 特色履修：第一外国語（漢文）＋第二外国語（蘭・英理数原書）／<strong>和算（関流算学）</strong>・天文学・精密測量・情報工学</p>
          </div>
          <div class="archive-card">
            <strong>相模原公立高等予備学校（総大将：慎之介）</strong>
            <p>相模国司庁が運営する実業寄りの実力派国公立校。堅実に旗本級・女史資格を目指す標準三兵編成が持ち味で、隣国の武州横浜伝習所付属とは毎年武芸祭の幕開けを飾る良き好敵手。</p>
            <p class="archive-curriculum">📚 特色履修：第一外国語（漢文）＋第二外国語（英／蘭選択）・基礎和算・標準三兵教練（旗本・実務課程）</p>
          </div>
        </div>
      </section>

      <section class="manual-sec">
        <h3>🏯 決勝の宿敵：全国名門私立『藩校』系ガイド（国司元服・文武両道エリート）</h3>
        <p class="small-note" style="margin-bottom:8px;">旧大名家・名望家が運営する私立『藩校』群。入学枠には旧家への貢献度に応じた推薦枠もあるが、国司が運営する元服試験そのものには忖度は一切ない。全国決勝では歴史に敬意を表し、<strong>関ヶ原・桶狭間</strong>の史実地形図（66ヘックス・7隊大編成・前進兵站所・薄暮あり）で覇を競う。</p>
        <div class="archive-grid">
          <div class="archive-card">
            <strong>会津・日新館（総大将：甚八郎）</strong>
            <p>『什の掟』を掲げる東北の不屈の名門。初期3刻の野戦築城で高台と前進兵站所をいち早く要塞化し、少ない兵糧消費と鉄壁の防御補正で相手を消耗させ切る持久戦の王者。</p>
            <p class="archive-curriculum">📚 特色履修：漢文・朱子学・『什の掟』講話／槍剣武芸・馬術・野戦築城工学・兵糧持久戦術</p>
          </div>
          <div class="archive-card">
            <strong>薩摩・造士館（総大将：吉之助）</strong>
            <p>示現流の気迫を近代兵棋へ昇華した「チェスト・猛烈白兵」の雄。全国屈指の近接火力と高い先攻イニシアチブで、濃霧や薄暮の視界不良を逆手に取って一気に間合いを詰める。</p>
            <p class="archive-curriculum">📚 特色履修：漢文＋<strong>英語洋学</strong>・郷中議論会／示現流白兵武芸・夜間行軍・実戦兵棋演習</p>
          </div>
          <div class="archive-card">
            <strong>仙台・養賢堂（総大将：小十郎）</strong>
            <p>伊達家の伝統を受け継ぐ「伊達騎馬軍団」の機動戦エリート。広視界・高火力の騎兵隊で敵の連絡線を断ち、前進兵站所や自律移動中の小荷駄縦列を正確に狩り取る。</p>
            <p class="archive-curriculum">📚 特色履修：漢文＋<strong>蘭学</strong>・東北農政兵站学／伊達馬術・騎馬斥候術・連絡線機動演習</p>
          </div>
          <div class="archive-card">
            <strong>加賀・明倫堂（別山強豪）</strong>
            <p>百万石の豊かな財力と学問の伝統を誇る北陸の雄。厚い兵站と堅実な多方面運用に定評があり、今大会では別山準決勝で会津・日新館と息詰まる持久戦の死闘を繰り広げた。</p>
            <p class="archive-curriculum">📚 特色履修：漢文・経世済民（財政学）・蘭学・工芸美術教養／総合兵站運用</p>
          </div>
        </div>
      </section>

      <section class="manual-sec">
        <h3>🏅 あなたの大会記録 ＆ シリーズ連動アーカイブ</h3>
        <p>通算戦績：<strong>${meta.wins || 0}勝 / ${meta.played || 0}戦</strong> ／ 全国優勝：<strong>${meta.championships || 0}回</strong>（完全優勝：${meta.perfectChampionships || 0}回）</p>
        ${
          mvNotes.length
            ? `<ul>${mvNotes.map((n) => `<li>${Utils.escapeHtml(n)}</li>`).join('')}</ul>`
            : '<p class="small-note">※同一ブラウザで他作品（『軍議卓』『大政稟議』『ラボ・スケール』等）を完走すると、ここに連動メモが追加されます。</p>'
        }
      </section>
    `;
  }

  return { renderInto };
})();
