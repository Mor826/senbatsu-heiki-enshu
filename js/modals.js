// モーダルUI管理（トーナメント表＆ブリーフィング・終戦の儀＆連歌・戦績帳＆名門校図鑑・音声設定・完走特典アーカイブ）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Modals = (function () {
  const { Audio, Config, Data, Maps, Portraits, Storage, Tournament, Utils } = window.Senbatsu;
  const CACHE_BUST = '20261229v100';

  async function copyTextWithFallback(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (_e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
  }

  function openAudioModal() {
    const p = Audio.getPrefs();
    document.getElementById('chk-audio-master').checked = p.enabled;
    document.getElementById('chk-audio-bgm').checked = p.bgmEnabled;
    document.getElementById('chk-audio-se').checked = p.seEnabled;
    const pct = Math.round((p.volume || 0.78) * 100);
    document.getElementById('range-audio-vol').value = String(pct);
    document.getElementById('audio-vol-val').textContent = `${pct}%`;
    document.getElementById('modal-audio').classList.remove('hidden');
  }

  function openRecordsModal() {
    const meta = Storage.loadMeta();
    const sumEl = document.getElementById('records-summary');
    const roleBadge = (r, lbl) => `${lbl}:${meta.roleChamps[r] || 0}勝`;
    sumEl.innerHTML = `
      <div class="record-stat"><strong>${meta.championships || 0}回</strong><span>武芸祭 優勝（無敗:${meta.perfectChampionships || 0}）</span></div>
      <div class="record-stat"><strong>${meta.wins || 0}勝 / ${meta.played || 0}戦</strong><span>通算勝敗（最高評価 ${meta.bestEval || 50}%）</span></div>
      <div class="record-stat"><strong>${meta.honorableResigns || 0}回</strong><span>徳ある投了（軍扇の伏せ）</span></div>
      <div class="record-stat"><strong>${roleBadge('hq', '本')} / ${roleBadge('right', '右')} / ${roleBadge('left', '左')}</strong><span>ロール別 優勝回数</span></div>
    `;

    // 完走特典アーカイブ開放ボタン（1勝以上または優勝で開放）
    const archBtn = document.getElementById('btn-open-archive');
    if (archBtn) {
      const unlocked = (meta.wins || 0) >= 1 || (meta.championships || 0) >= 1;
      archBtn.classList.toggle('hidden', !unlocked);
    }

    const gridEl = document.getElementById('records-school-grid');
    gridEl.innerHTML = Object.values(Data.SCHOOLS)
      .map((sc) => {
        const rec = (meta.schoolRecords && meta.schoolRecords[sc.id]) || { played: 0, wins: 0 };
        const cls = rec.wins > 0 ? 'beaten' : rec.played === 0 ? 'unseen' : '';
        const statusTxt =
          rec.wins > 0
            ? `✅ 撃破済み（${rec.wins}勝 / ${rec.played}戦）`
            : rec.played > 0
              ? `⚔ 対戦済み（0勝 / ${rec.played}戦）`
              : '未対戦';
        const rengaMemo =
          rec.wins > 0 && sc.ceremonyQuotes && sc.ceremonyQuotes.rengaUpper
            ? `<div class="school-renga-memo">📜 礼歌『${Utils.escapeHtml(sc.ceremonyQuotes.rengaUpper)}』</div>`
            : '';
        return `
          <div class="school-card ${cls}">
            ${Portraits.getSvg(sc.id, 46)}
            <div class="school-card-body">
              <strong>[R${sc.round}] ${Utils.escapeHtml(sc.commander)}（${Utils.escapeHtml(sc.name)}・総大将）</strong>
              <div>校風【${Utils.escapeHtml(sc.traitName)}】${Utils.escapeHtml(sc.traitDesc)}</div>
              <div style="margin-top:4px;color:#fde68a;font-weight:700;">${statusTxt}</div>
              ${rengaMemo}
            </div>
          </div>
        `;
      })
      .join('');
    document.getElementById('modal-records').classList.remove('hidden');
  }

  async function openArchiveModal() {
    const body = document.getElementById('archive-body');
    const modal = document.getElementById('modal-archive');
    if (!body || !modal) return;
    body.innerHTML = '<p class="small-note">特典アーカイブを読み込み中…</p>';
    modal.classList.remove('hidden');
    try {
      await Utils.loadScriptOnce(`js/archive.js?v=${CACHE_BUST}`);
      if (window.Senbatsu.Archive && window.Senbatsu.Archive.renderInto) {
        window.Senbatsu.Archive.renderInto(body, Storage.loadMeta());
      }
    } catch (e) {
      body.innerHTML = `<p class="small-note">アーカイブの読み込みに失敗しました（${Utils.escapeHtml(e.message)}）。</p>`;
    }
  }

  function updatePrepDescriptions(tournament) {
    const f = Config.FORMATIONS[tournament.prep.formationId] || Config.FORMATIONS.standard;
    const s = Config.STRENGTH_SPLITS[tournament.prep.splitId] || Config.STRENGTH_SPLITS.even;
    const o = Config.STANDING_ORDERS[tournament.prep.standingOrderId] || Config.STANDING_ORDERS.standard;
    document.getElementById('prep-formation-desc').textContent = f.desc;
    document.getElementById('prep-split-desc').textContent = s.desc;
    document.getElementById('prep-standing-desc').textContent = o.desc;
  }

  function openTournamentModal(tournament, debugMode) {
    const spec = Tournament.getCurrentMatchSpec(tournament);
    const { round, rule, school, mapDef } = spec;

    // 優勝バナー（優勝特報シェアボタン付き）
    const champBanner = document.getElementById('tour-champion-banner');
    if (tournament.status === 'champion') {
      const perfectTag = tournament.retriesUsed === 0 ? '🏅【完全優勝（無敗）】' : `（再挑戦 ${tournament.retriesUsed}回）`;
      const finalNode = tournament.rounds[3];
      const finalSchool = Data.SCHOOLS[finalNode.schoolId];
      const finalMap = Maps.getMap(finalNode.mapId);
      const finalRenga =
        finalSchool.ceremonyQuotes && finalSchool.ceremonyQuotes.rengaUpper
          ? `\n📜 終戦の連歌『${finalSchool.ceremonyQuotes.rengaUpper}』`
          : '';
      champBanner.innerHTML = `
        <strong>🏆 祝・武芸祭『選抜兵棋演習』全国優勝！ ${perfectTag}</strong><br>
        武州横浜伝習所付属高等予備学校が全三戦を制覇！決勝（${Utils.escapeHtml(finalMap.name)}）で${Utils.escapeHtml(finalSchool.name)}を下し、次郎・綾音・算助・楓・鉄平の5名は中央電子沙盤前で万雷の拍手を浴びた。
        <div class="champion-actions">
          <button id="btn-share-champ" type="button" class="btn-broadcast">📰 優勝特報をコピー（Xシェア用）</button>
          <button id="btn-champ-archive" type="button" class="btn-sub">📚 完走特典アーカイブを開く</button>
          <span id="share-champ-status" class="hint-mini"></span>
        </div>
      `;
      champBanner.classList.remove('hidden');
      const shareBtn = document.getElementById('btn-share-champ');
      if (shareBtn) {
        shareBtn.addEventListener('click', async () => {
          const histTxt = (tournament.history || [])
            .map((h) => `R${h.round}:${h.schoolName}(${h.finalEval}%)`)
            .join(' → ');
          const shareText = `🏆 武芸祭『選抜兵棋演習』全国優勝！${perfectTag}\n武州横浜伝習所付属 vs ${finalSchool.shortName}（${finalMap.name}）\n戦績：${histTxt}${finalRenga}\nhttps://mor826.github.io/senbatsu-heiki-enshu/\n#選抜兵棋演習`;
          await copyTextWithFallback(shareText);
          const st = document.getElementById('share-champ-status');
          if (st) st.textContent = '優勝特報テキストをコピーしました！';
        });
      }
      const archBtn = document.getElementById('btn-champ-archive');
      if (archBtn) {
        archBtn.addEventListener('click', () => openArchiveModal());
      }
    } else {
      champBanner.classList.add('hidden');
    }

    // 3試合トーナメント山組カード
    const bracketEl = document.getElementById('tour-bracket');
    bracketEl.innerHTML = [1, 2, 3]
      .map((r) => {
        const n = tournament.rounds[r];
        const sc = Data.SCHOOLS[n.schoolId];
        const mp = Maps.getMap(n.mapId);
        const rRule = Config.ROUND_RULES[r];
        const cls =
          n.status === 'won'
            ? 'won'
            : n.status === 'lost'
              ? 'lost'
              : r === tournament.currentRound
                ? 'active'
                : '';
        const stTxt =
          n.status === 'won'
            ? `✅ 勝利（紅軍 ${n.result.finalEval}%）`
            : n.status === 'lost'
              ? '❌ 敗退（再挑戦可）'
              : r === tournament.currentRound
                ? '▶ 次の試合'
                : '🔒 未開放';
        return `
          <div class="tour-node ${cls}">
            <div class="tour-node-round">${Utils.escapeHtml(rRule.label)}</div>
            <div class="tour-node-school">vs ${Utils.escapeHtml(sc.shortName)}（${Utils.escapeHtml(sc.commander)}）</div>
            <div class="tour-node-map">🗺 ${Utils.escapeHtml(mp.name)}（${mp.cols}×${mp.rows} / ${rRule.maxTurns}刻）</div>
            <div class="tour-node-status">${stTxt}</div>
          </div>
        `;
      })
      .join('');

    // 別山戦評（2回戦以降）
    const scoutEl = document.getElementById('tour-scout-box');
    if (round >= 2 && school.scoutReport) {
      scoutEl.textContent = `📰 ${school.scoutReport}`;
      scoutEl.classList.remove('hidden');
    } else {
      scoutEl.classList.add('hidden');
    }

    // 次戦カード（対戦校総大将のSVGポートレート付き）
    const rivalPort = document.getElementById('tour-rival-portrait');
    if (rivalPort) rivalPort.innerHTML = Portraits.getSvg(school.id, 52);
    document.getElementById('tour-match-badge').textContent = `${rule.label}（全${rule.maxTurns}刻・${rule.unitCount}隊）`;
    document.getElementById('tour-match-title').textContent = `vs ${school.name}（総大将：${school.commander}）`;
    document.getElementById('tour-match-map').textContent = `🗺 戦場：${mapDef.name}（${mapDef.cols * mapDef.rows}ヘックス） ／ ${mapDef.briefingTip}`;
    document.getElementById('tour-match-trait').innerHTML = `<strong>校風【${Utils.escapeHtml(school.traitName)}】</strong>：${Utils.escapeHtml(school.traitDesc)}${
      school.ceremonyQuotes && school.ceremonyQuotes.preMatch
        ? `<div class="tour-prematch-quote">💬 ${Utils.escapeHtml(school.commander)}：${Utils.escapeHtml(school.ceremonyQuotes.preMatch)}</div>`
        : ''
    }`;
    document.getElementById('tour-match-rules').textContent = `📋 本戦ルール：${rule.desc}`;

    // 部室ブリーフィング掛け合い（綾音・算助・楓・鉄平）
    const bLines = document.getElementById('tour-briefing-lines');
    const speakers = [
      { id: 'ayane', label: '綾音（参謀長）' },
      { id: 'kuroki', label: '算助（兵站情報）' },
      { id: 'kaede', label: '楓（右翼侍大将）' },
      { id: 'teppei', label: '鉄平（左翼侍大将）' }
    ];
    bLines.innerHTML = speakers
      .map(
        (sp) => `
        <div class="briefing-row">
          ${Portraits.getSvg(sp.id, 30)}
          <div>
            <strong>${sp.label}</strong>
            <span>${Utils.escapeHtml((school.briefing && school.briefing[sp.id]) || '')}</span>
          </div>
        </div>
      `
      )
      .join('');

    // 事前作戦準備（2回戦〜解禁）
    const prepSec = document.getElementById('tour-prep-section');
    const canPrep = Boolean(rule.enablePrepCustomization);
    prepSec.classList.toggle('locked', !canPrep);
    document.getElementById('tour-prep-lock-note').textContent = canPrep
      ? '✨ 解禁中（相手校に合わせて調整可能）'
      : '🔒 1回戦（練習試合）は標準編成固定・2回戦から解禁';

    const fillSel = (id, dict, curVal) => {
      const sel = document.getElementById(id);
      sel.innerHTML = Object.values(dict)
        .map((item) => `<option value="${item.id}">${Utils.escapeHtml(item.label)}</option>`)
        .join('');
      sel.value = canPrep ? curVal : Object.keys(dict)[0];
      sel.disabled = !canPrep;
    };
    fillSel('prep-formation', Config.FORMATIONS, tournament.prep.formationId);
    fillSel('prep-split', Config.STRENGTH_SPLITS, tournament.prep.splitId);
    fillSel('prep-standing', Config.STANDING_ORDERS, tournament.prep.standingOrderId);
    updatePrepDescriptions(tournament);

    // 担当ロール3カード選択
    const grid = document.getElementById('role-cards-grid');
    const cards = [
      { id: 'hq', charId: 'jiro', title: '⚑ 本営・総大将', sub: '参謀長：綾音先輩 ／ 兵站：算助', desc: '防音本営から両翼へ40文字電文を打電し、小荷駄と移動本営を率いる王道ロール。' },
      { id: 'right', charId: 'kaede', title: '🐎 右翼・侍大将', sub: '担当：右翼部隊 ／ 本営AI：綾音総大将', desc: '狭い視界で戦い、本営の遅延電文に従うか独断専行かを選ぶ機動ロール。' },
      { id: 'left', charId: 'teppei', title: '💣 左翼・侍大将', sub: '担当：左翼部隊 ／ 本営AI：綾音総大将', desc: '高台と要衝を巡る火力戦の要。本営へ進言を上げつつ陣地を支え抜く堅守ロール。' }
    ];
    grid.innerHTML = cards
      .map(
        (c) => `
        <button type="button" class="role-card-btn ${tournament.prep.role === c.id ? 'selected' : ''}" data-role="${c.id}">
          ${Portraits.getSvg(c.charId, 46)}
          <div class="role-card-title">${c.title}</div>
          <div class="role-card-sub">${c.sub}</div>
          <div class="role-card-desc">${c.desc}</div>
        </button>
      `
      )
      .join('');
    grid.querySelectorAll('.role-card-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        tournament.prep.role = btn.dataset.role;
        Storage.saveTournament(tournament);
        grid.querySelectorAll('.role-card-btn').forEach((b) => b.classList.toggle('selected', b === btn));
        Audio.playClick();
      });
    });

    // デバッグ用オーバーライドバー
    const dbgOv = document.getElementById('tour-debug-override');
    dbgOv.classList.toggle('hidden', !debugMode);
    if (debugMode) {
      document.getElementById('dbg-tour-round').value = String(round);
      const scSel = document.getElementById('dbg-tour-school');
      scSel.innerHTML = Object.values(Data.SCHOOLS)
        .map((s) => `<option value="${s.id}">[R${s.round}] ${Utils.escapeHtml(s.shortName)}</option>`)
        .join('');
      scSel.value = school.id;
      const mpSel = document.getElementById('dbg-tour-map');
      mpSel.innerHTML = Object.values(Maps.MAP_CATALOG)
        .map((m) => `<option value="${m.id}">${Utils.escapeHtml(m.name)} (${m.cols}×${m.rows})</option>`)
        .join('');
      mpSel.value = mapDef.id;
    }

    const startBtn = document.getElementById('btn-tour-start-match');
    startBtn.textContent =
      tournament.status === 'champion'
        ? '🎲 新しい大会を抽選してもう一周挑む'
        : `⚔ この作戦で防音隔室へ入る（${rule.shortLabel}・開始）`;

    document.getElementById('modal-tournament').classList.remove('hidden');
  }

  function showCeremonyModal(state, tournament) {
    const modal = document.getElementById('modal-ceremony');
    if (!modal) return;
    const isWin = state.resultType && state.resultType.startsWith('WIN_');
    const isResign = state.resultType === 'RESIGN_HONOR';
    const isFinal = (state.round || 1) === 3;
    const isFrontline = state.role !== 'hq';
    const school = Data.SCHOOLS[state.schoolId] || Data.ACTIVE_SCHOOL;
    const portEl = document.getElementById('ceremony-rival-portrait');
    const redCmdId = isFrontline ? 'ayane' : 'jiro';
    if (portEl && school) {
      portEl.innerHTML = `${Portraits.getSvg(redCmdId, 54)}<span class="ceremony-vs">🙇‍♂️ 礼 🙇‍♂️</span>${Portraits.getSvg(school.id, 54)}`;
    }

    document.getElementById('ceremony-title').textContent = state.resultTitle || '終戦 ── 両軍、拝礼';
    document.getElementById('ceremony-summary').textContent = state.resultSummary;

    // 戦況ハイライトを拾う（薄暮判定は isDusk / duskStarted 両対応）
    const hist = state.history || [];
    const hadOutpostFlip = hist.some((s) => s.forwardDepotEvents && s.forwardDepotEvents.length);
    const hadDusk = hist.some((s) => s.isDusk || s.duskStarted);
    const hadAuto = isFrontline && (state.frontline.autonomousCount || 0) > 0;
    const battleNote = hadOutpostFlip
      ? '前進兵站所を巡るあの熾烈な奪い合い、実に見事だった。'
      : hadAuto
        ? '防音隔室の向こうからの鋭い独断専行、完全に裏をかかれたぞ。'
        : hadDusk
          ? '終盤の薄暮の中、最後まで陣形を崩さなかった胆力に敬服する。'
          : '';

    const q = (school && school.ceremonyQuotes) || {};
    const rivalLine1 = isResign
      ? q.resign || '「見事な引き際でした。横浜伝習所の軍扇の伏せ、敬意を表します。」'
      : isWin
        ? `${battleNote ? `「${battleNote} ` : ''}${(q.redWon || '「完敗だ！見事な指揮だった。」').replace(/^「/, battleNote ? '' : '「')}`
        : q.redLost || '「良い勝負だった！紙一重のところで押し切れたが、最後まで冷や汗をかいたぞ。」';

    // 全員「名前（所属・肩書）」の統一フォーマット
    const rivalDisplayName = `${school.commander}（${school.shortName}・総大将）`;
    const redCommanderName = isFrontline ? '綾音（横浜・総大将代行）' : '次郎（横浜・総大将）';
    const redReply = isFrontline
      ? isWin
        ? `「ありがとうございます、${school.commander}さん！${school.shortName}の${school.traitName}、防音室の中で何度も背筋が凍りました。${state.role === 'right' ? '右翼' : '左翼'}の次郎たちがよく粘ってくれたお陰です！」`
        : isResign
          ? `「礼を言います、${school.commander}さん。これ以上の損耗を避けるのが総大将の務め……次は必ずリベンジしますわ！」`
          : `「お見事でした、${school.commander}さん！${school.shortName}の気迫に一歩及びませんでしたわ。この悔しさは必ず次へ繋げます！」`
      : isWin
        ? `「ありがとうございました、${school.commander}さん！${school.shortName}の${school.traitName}、防音室の中で何度もヒヤッとしました。本当に紙一重の名勝負でした！」`
        : isResign
          ? `「ありがとうございました、${school.commander}さん。見事な攻めに脱帽です。次は必ず最後まで競り合ってみせます！」`
          : `「お見事でした、${school.commander}さん！${school.shortName}の勝負強さに一本取られました。また必ず再戦してください！」`;

    const dialogueRows = [
      { speakerId: school.id, name: rivalDisplayName, text: rivalLine1 },
      { speakerId: redCmdId, name: redCommanderName, text: redReply }
    ];

    if (isFinal) {
      if (isFrontline) {
        dialogueRows.push({
          speakerId: 'jiro',
          name: `次郎（横浜・${state.role === 'right' ? '右翼' : '左翼'}侍大将）`,
          text: isWin
            ? `「前線でも${school.shortName}の圧力を肌で感じました！最高の決勝戦をありがとうございました！」`
            : `「くそっ、悔しい……！でも${school.shortName}とこの大舞台で戦えて最高でした、ありがとうございました！」`
        });
      }
      if (q.followup) {
        dialogueRows.push({ speakerId: school.id, name: rivalDisplayName, text: q.followup });
      }
    }

    // 終戦の連歌（競技規定 第七条・礼歌）
    const isDraw = state.resultType === 'DRAW';
    let upperBy = '';
    let upperVerse = '';
    let lowerBy = '';
    let lowerVerse = '';
    let rengaNote = '';

    if (isWin) {
      upperBy = `上の句（敗者・${school.commander}）`;
      upperVerse = q.rengaUpper || '秋風に　見事な陣を　讃えつつ';
      if (isFrontline) {
        lowerBy = '下の句（勝者・綾音）';
        lowerVerse = isFinal ? '盤の縁（えにし）は　末世（すえ）まで結ばん' : '礼を交わして　また相見ん';
        rengaNote = `※${school.commander}「お見事な下の句だ……まさに文武両道だな。」`;
      } else {
        lowerBy = '下の句（勝者・次郎）';
        lowerVerse = isFinal ? 'またやろうぜと　扇をたたむ' : 'いい勝負だった　ありがとうな';
        rengaNote = `※${school.commander}「ははっ、風雅とはいかぬが実直でいい下の句だ！」（背後で綾音先輩が小さく苦笑）`;
      }
    } else if (!isDraw) {
      if (isFrontline) {
        upperBy = '上の句（敗者・綾音）';
        upperVerse = isResign ? '秋風に　軍扇を伏せて　礼をなす' : '惜しみなく　技を尽くせし　秋の盤';
        rengaNote = `※${school.commander}「格調高き上の句、ありがたく受け取った！」`;
      } else {
        upperBy = '上の句（敗者・次郎）';
        upperVerse = isResign ? 'くやしいが　ここで扇を　伏せますぞ' : '負けたけど　お前の陣は　固かった';
        rengaNote = `※${school.commander}「ははっ、飾らぬ上の句だな！気に入ったぜ！」（算助「次郎、五七五の情緒が……」)`;
      }
      lowerBy = `下の句（勝者・${school.commander}）`;
      lowerVerse = q.rengaLower || 'その志こそ　勝者に勝る';
    } else {
      upperBy = `上の句（${school.commander}）`;
      upperVerse = q.rengaUpper || '秋風に　両軍譲らぬ　盤の上';
      lowerBy = isFrontline ? '下の句（綾音）' : '下の句（次郎）';
      lowerVerse = isFrontline ? '引き分けなれど　心は晴れり' : '次は白黒　つけような！';
      rengaNote = '※引き分けにつき両総大将で一首を結び、互いに深く拝礼した。';
    }

    const rengaHtml = `
      <div class="ceremony-renga">
        <div class="renga-title">📜 終戦の連歌（競技規定 第七条・礼歌）</div>
        <div class="renga-verse"><span>${Utils.escapeHtml(upperBy)}：</span><strong>『${Utils.escapeHtml(upperVerse)}』</strong></div>
        <div class="renga-verse"><span>${Utils.escapeHtml(lowerBy)}：</span><strong>『${Utils.escapeHtml(lowerVerse)}』</strong></div>
        <div class="renga-note">${Utils.escapeHtml(rengaNote)}</div>
      </div>
    `;

    document.getElementById('ceremony-rival-quote').innerHTML =
      rengaHtml +
      dialogueRows
        .map(
          (d) => `
          <div class="ceremony-line">
            ${Portraits.getSvg(d.speakerId, 34)}
            <div>
              <strong>${Utils.escapeHtml(d.name)}</strong>
              <span>${Utils.escapeHtml(d.text)}</span>
            </div>
          </div>
        `
        )
        .join('');

    // Xシェアボタン（連歌＆戦績）を毎回最新戦果にバインド
    const shareBtn = document.getElementById('btn-ceremony-share');
    if (shareBtn) {
      shareBtn.onclick = async () => {
        const roleName = (Config.ROLES[state.role] && Config.ROLES[state.role].label) || state.role;
        const text = `【選抜兵棋演習：武芸祭】${Data.MATCH_INFO.mapName}\n武州横浜伝習所 vs ${school.shortName}（${roleName}）\n結果：${state.resultTitle}（紅軍 ${state.lastEval}%・徳 ${state.virtue}）\n📜 終戦の連歌\n『${upperVerse}』\n『${lowerVerse}』\nhttps://mor826.github.io/senbatsu-heiki-enshu/\n#選抜兵棋演習`;
        const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(intentUrl, '_blank', 'noopener');
      };
    }

    const nextBtn = document.getElementById('btn-ceremony-next');
    if (nextBtn && tournament) {
      if (tournament.status === 'champion') nextBtn.textContent = '🏆 優勝表彰を見る';
      else if (isWin) nextBtn.textContent = `▶ 第${tournament.currentRound + 1}回戦の作戦会議へ`;
      else nextBtn.textContent = '↻ 再挑戦（作戦会議へ）';
    }
    modal.classList.remove('hidden');
  }

  return {
    openAudioModal,
    openRecordsModal,
    openArchiveModal,
    updatePrepDescriptions,
    openTournamentModal,
    showCeremonyModal
  };
})();
