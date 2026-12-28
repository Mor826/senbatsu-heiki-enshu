// 防音隔室UI（常設助言バー・SVGポートレート・道中電文キュー・実績ベースHUD）＆ 地方放送リプレイUI
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.UI = (function () {
  const { Config, Data, Portraits, Replay, Utils } = window.Senbatsu;

  function el(id) {
    return document.getElementById(id);
  }

  // 上部HUDの更新（ダブルブラインド厳守：黒木の推定＆前回報告実績のみ表示）
  function renderHeader(state, mode) {
    const roleSel = el('role-select');
    if (roleSel && roleSel.value !== state.role) roleSel.value = state.role;

    const turnLabel =
      state.phase === 'deploy'
        ? '初期布陣フェーズ（敵影なし）'
        : Config.TURN_LABELS[state.turn] || `第${state.turn}刻`;
    el('hud-turn').textContent =
      state.phase === 'deploy' ? turnLabel : `${turnLabel}（${state.turn}/${state.maxTurns}）`;

    const w = Config.WEATHERS[state.truth.weather] || Config.WEATHERS.clear;
    const wBadge = el('hud-weather');
    wBadge.textContent = state.truth.isDusk ? `${w.icon} ${w.name}・🌇薄暮` : `${w.icon} ${w.name}`;
    wBadge.title = state.truth.isDusk ? `${w.desc} ／ 終盤薄暮により全隊視界-1` : w.desc;

    const matchMeta = el('hud-match-meta');
    if (matchMeta && Data.MATCH_INFO) {
      const rule = state.rule || Config.ROUND_RULES[state.round || 1];
      matchMeta.textContent = `${rule.shortLabel}：${Data.MATCH_INFO.mapName}（紅軍：横浜伝習所 vs 白軍：${Data.MATCH_INFO.whiteShort || Data.MATCH_INFO.whiteSchool}）`;
    }

    el('hud-flares').textContent =
      state.role === 'hq' ? `🔥 狼煙 残${state.flaresLeft}` : `⚖ 徳 ${state.virtue}`;

    if (state.role === 'hq') {
      const rEst = state.playerMap.wingEst.right;
      const lEst = state.playerMap.wingEst.left;
      const fmtWing = (label, est) => {
        if (est.missedAlert) return `${label} <span class="ng">応答途絶</span>`;
        if (!est.estConnected) return `${label} <span class="ng">遮断懸念(推定)</span>`;
        return `${label} <span class="ok">推定遅${est.estDelay}</span>(前報${est.lastReportTurn}刻)`;
      };
      el('hud-loc').innerHTML = `算助推定連絡線：${fmtWing('右翼', rEst)} ／ ${fmtWing('左翼', lEst)}`;
    } else {
      const wName = state.role === 'right' ? '右翼（歩兵＋騎兵）' : '左翼（歩兵＋砲兵）';
      const cutTxt = state.frontline.locCut
        ? '<span class="ng">本営連絡途絶（緊急独断免責）</span>'
        : '<span class="ok">本営と早馬接続中</span>';
      el('hud-loc').innerHTML = `担当陣幕：${wName} ／ ${cutTxt}`;
    }

    el('btn-resign').disabled = state.ended || mode === 'replay' || state.role !== 'hq';
    el('btn-open-replay').classList.toggle('hidden', !state.ended);
  }

  function renderCommandPanel(state, uiState) {
    const isFrontline = state.role !== 'hq';
    el('hq-controls').classList.toggle('hidden', isFrontline);
    el('frontline-controls').classList.toggle('hidden', !isFrontline);

    if (isFrontline) {
      const wLabel = state.role === 'right' ? '右翼・侍大将（歩兵＋騎兵）' : '左翼・侍大将（歩兵＋砲兵）';
      const ord = state.frontline.receivedOrder || { text: '本営からの軍令待機中', sentTurn: 0, receivedTurn: 0 };
      el('advisor-bar').innerHTML = `
        <div class="advisor-row">
          ${Portraits.getSvg('jiro', 34)}
          <div class="advisor-body">
            <div class="advisor-name">次郎 <small>${wLabel}・防音陣幕</small></div>
            <div class="advisor-text">視界は自翼の周囲2〜3マスのみ。本営（綾音総大将）の遅延電文に従うか、全責任を負って独断専行するか決断せよ！</div>
          </div>
        </div>
      `;
      el('fl-order-meta').textContent = `第${ord.sentTurn}刻発 → 第${ord.receivedTurn}刻着`;
      el('fl-received-order').textContent = `「${ord.text}」`;
      el('fl-exempt-badge').innerHTML = state.frontline.penaltyExempt
        ? '<span class="ok">※現在、連絡途絶または独断許可により【独断専行の損害ペナルティ免除】</span>'
        : '※独断専行で敵撃破なら徳+9／大損害(-45以上)を被ると全責任(徳-8)';

      const isAuto = state.pending.frontlineMode === 'autonomous';
      el('btn-fl-obey').classList.toggle('selected', !isAuto);
      el('btn-fl-auto').classList.toggle('selected', isAuto);

      const picker = el('fl-unit-picker');
      picker.classList.toggle('hidden', state.phase === 'deploy');
      if (state.phase === 'battle') {
        const myAlive = (state.frontline.units || []).filter((u) => u.strength > 0);
        picker.innerHTML = myAlive
          .map((u) => {
            const recHex = (state.frontline.recommendedMoves && state.frontline.recommendedMoves[u.id]) || u.hex;
            const dest = (state.pending.unitMoves && state.pending.unitMoves[u.id]) || recHex;
            const sel = uiState.selectedFlUnitId === u.id ? 'selected' : '';
            return `<button type="button" class="btn-sub fl-pick-btn ${sel}" data-uid="${u.id}">${Utils.escapeHtml(u.short)} (${u.hex}→${dest})</button>`;
          })
          .join('');
      }
      const deployTurns = (state.rule && state.rule.deployTurns) || 2;
      el('fl-move-hint').textContent =
        state.phase === 'deploy'
          ? `開戦前：ボタンを押すと初期布陣（${deployTurns}刻自動展開）を行い本戦へ入ります。`
          : '青枠＝侍大将の裁量内（横の敵攻撃や周辺展開も命令遵守・徳+1）／オレンジ枠＝命令逸脱（⚡独断専行）。部隊を選んで盤面クリックで移動先を指定！';

      const repInput = el('fl-report-input');
      if (repInput.value !== (state.pending.reportToHq || '')) repInput.value = state.pending.reportToHq || '';
      el('fl-report-count').textContent = `${repInput.value.length}/${Config.MAX_TELEGRAM_LEN}`;
    } else {
      // 常設：本営参謀2名（桐原先輩・黒木）の進言 ＋ 直近の前線肉声返電
      const hqAdv = state.playerMap.hqAdvice || {
        ayane: 'まずは初期布陣で西岸の要衝を押さえましょう！',
        kuroki: '兵站と連絡線の計算は任せてくれ。'
      };
      const ret = state.playerMap.lastReturnTelegram;
      const retCh = ret ? Data.CHARACTERS[ret.speaker] : null;
      const retHtml = ret && retCh
        ? `<div class="advisor-row advisor-return">
             ${Portraits.getSvg(ret.speaker, 28)}
             <div class="advisor-body">
               <div class="advisor-name">📨 ${Utils.escapeHtml(retCh.name)} <small>${Utils.escapeHtml(retCh.role)}・着信</small></div>
               <div class="advisor-text">${Utils.escapeHtml(ret.text)}</div>
             </div>
           </div>`
        : '';

      el('advisor-bar').innerHTML = `
        <div class="advisor-row advisor-ayane">
          ${Portraits.getSvg('ayane', 32)}
          <div class="advisor-body">
            <div class="advisor-name">綾音 <small>参謀長（先輩）・戦術進言</small></div>
            <div class="advisor-text">${Utils.escapeHtml(hqAdv.ayane)}</div>
          </div>
        </div>
        <div class="advisor-row advisor-kuroki">
          ${Portraits.getSvg('kuroki', 32)}
          <div class="advisor-body">
            <div class="advisor-name">算助 <small>兵站情報参謀・計算進言</small></div>
            <div class="advisor-text">${Utils.escapeHtml(hqAdv.kuroki)}</div>
          </div>
        </div>
        ${retHtml}
      `;
    }

    // 警告アラート（伝令未着・小荷駄未着・拠点侵入）
    const alertBox = el('room-alerts');
    if (state.playerMap.alerts && state.playerMap.alerts.length) {
      alertBox.classList.remove('hidden');
      alertBox.innerHTML = state.playerMap.alerts
        .map((a) => `<div class="alert-item">${Utils.escapeHtml(a)}</div>`)
        .join('');
    } else {
      alertBox.classList.add('hidden');
      alertBox.innerHTML = '';
    }

    // 初期布陣フェーズのみ「おまかせ初期布陣プリセット」を表示
    el('preset-opening-box').classList.toggle('hidden', state.phase !== 'deploy' || state.ended);

    // 移動本営ステータス
    const hq = state.playerMap.units.RED_HQ;
    const hqHexText = hq ? `${hq.hex}（${Data.HEX_MAP[hq.hex].label}）` : '喪失';
    const hqModeOn = Boolean(el('chk-hq-move-mode') && el('chk-hq-move-mode').checked);
    el('hq-pos-info').textContent = state.pending.hqMoveHex
      ? `現在：${hqHexText} → 移動予定：${state.pending.hqMoveHex}（${Data.HEX_MAP[state.pending.hqMoveHex].label}）`
      : hqModeOn
        ? `現在：${hqHexText}（緑枠ヘックスをクリックして親征先を指定）`
        : `現在：${hqHexText}（移動時は右のチェックをONにして指定）`;

    // 電文入力欄と文字数表示
    const rInput = el('tg-right');
    const lInput = el('tg-left');
    if (rInput.value !== state.pending.telegramRight) rInput.value = state.pending.telegramRight;
    if (lInput.value !== state.pending.telegramLeft) lInput.value = state.pending.telegramLeft;
    el('tg-right-count').textContent = `${rInput.value.length}/${Config.MAX_TELEGRAM_LEN}`;
    el('tg-left-count').textContent = `${lInput.value.length}/${Config.MAX_TELEGRAM_LEN}`;

    el('tg-box-right').classList.toggle('active-target', uiState.activeWingInput === 'right');
    el('tg-box-left').classList.toggle('active-target', uiState.activeWingInput === 'left');

    // 実際の翼編成（5隊／7隊・編成プリセット）を電文ラベルへ動的反映
    const fmtWingComp = (wingId) => {
      const units = (state.truth.redUnits || []).filter((u) => u.wing === wingId);
      const cnt = { infantry: 0, cavalry: 0, artillery: 0 };
      for (const u of units) {
        if (cnt[u.unitType] !== undefined) cnt[u.unitType] += 1;
      }
      const parts = [];
      if (cnt.infantry) parts.push(cnt.infantry > 1 ? `歩×${cnt.infantry}` : '歩兵');
      if (cnt.cavalry) parts.push(cnt.cavalry > 1 ? `騎×${cnt.cavalry}` : '騎兵');
      if (cnt.artillery) parts.push(cnt.artillery > 1 ? `砲×${cnt.artillery}` : '砲兵');
      return parts.join('＋') || '編成なし';
    };
    const rLbl = el('tg-right-label');
    const lLbl = el('tg-left-label');
    if (rLbl) rLbl.textContent = `右翼 侍大将・楓（${fmtWingComp('right')}）`;
    if (lLbl) lLbl.textContent = `左翼 侍大将・鉄平（${fmtWingComp('left')}）`;

    // 道中電文キュー（到着待ちの早馬）表示
    const queueBox = el('pending-telegrams-box');
    const pendingList = state.playerMap.pendingTelegrams || [];
    if (pendingList.length) {
      queueBox.classList.remove('hidden');
      queueBox.innerHTML =
        '<div class="queue-title">🐎 輸送中の早馬電文</div>' +
        pendingList
          .map(
            (tg) =>
              `<div class="queue-item">${tg.wing === 'right' ? '右翼宛' : '左翼宛'}「${Utils.escapeHtml(tg.text)}」（第${tg.arriveTurn}刻着予定）</div>`
          )
          .join('');
    } else {
      queueBox.classList.add('hidden');
      queueBox.innerHTML = '';
    }

    // 小荷駄派遣パネル（黒木担当）
    const idleCount = state.truth.convoys.filter((c) => c.side === 'red' && c.status === 'idle').length;
    el('supply-avail').textContent = `待機小荷駄：${idleCount} / ${Config.SUPPLY_CONVOYS_PER_SIDE}縦列`;
    el('btn-supply-right').classList.toggle('selected', state.pending.supplyWing === 'right');
    el('btn-supply-left').classList.toggle('selected', state.pending.supplyWing === 'left');
    el('btn-supply-right').disabled = idleCount === 0 && state.pending.supplyWing !== 'right';
    el('btn-supply-left').disabled = idleCount === 0 && state.pending.supplyWing !== 'left';

    document.querySelectorAll('.flare-btn').forEach((btn) => {
      const fid = btn.dataset.flare;
      btn.classList.toggle('selected', state.pending.flareId === fid);
      btn.disabled = state.flaresLeft <= 0 && state.pending.flareId !== fid;
    });

    const advBtn = el('btn-advance-turn');
    if (state.ended) {
      advBtn.textContent = '📺 地方放送・武芸祭中継リプレイを見る';
      advBtn.classList.add('broadcast-cta');
    } else if (state.phase === 'deploy') {
      const dTurns = (state.rule && state.rule.deployTurns) || 2;
      advBtn.textContent = `🚩 初期布陣を実行し、本戦へ（${dTurns}刻自動展開）`;
      advBtn.classList.remove('broadcast-cta');
    } else {
      advBtn.textContent = `第${state.turn + 1}刻へ進行（打電・裁定実行）`;
      advBtn.classList.remove('broadcast-cta');
    }
  }

  function renderStatusAndLog(state) {
    const unitBox = el('unit-status-list');
    const listToShow =
      state.role === 'hq'
        ? (state.truth.redUnits || []).map((u) => state.playerMap.units[u.id]).filter(Boolean)
        : (state.frontline.units || []);

    unitBox.innerHTML = listToShow
      .map((u) => {
        const stale = state.role === 'hq' ? state.turn - (u.reportedTurn || 0) : 0;
        const staleTag = stale > 0 ? `<span class="tag-stale">${stale}刻前報告</span>` : '<span class="tag-fresh">直視</span>';
        const strPct = Math.round((u.strength / Math.max(1, u.maxStrength)) * 100);
        return `
          <div class="unit-card ${u.strength <= 0 ? 'unit-dead' : ''}">
            <div class="unit-head">
              <strong>${Utils.escapeHtml(u.name)}</strong>
              <span>${u.hex} ${staleTag}</span>
            </div>
            <div class="unit-bars">
              <span>兵力 ${u.strength}/${u.maxStrength} (${strPct}%)</span>
              <span class="${u.ammo <= 25 ? 'warn-txt' : ''}">弾薬 ${u.ammo}</span>
              <span class="${u.food <= 25 ? 'warn-txt' : ''}">兵糧 ${u.food}</span>
            </div>
          </div>
        `;
      })
      .join('');

    const logBox = el('room-log-list');
    const recent = [...state.roomLog].reverse().slice(0, 22);
    logBox.innerHTML = recent
      .map((item) => {
        const ch = Data.CHARACTERS[item.speaker];
        const name = ch ? `${ch.name}（${ch.role}）` : '審判団・隔室端末';
        const cls = item.speaker === 'system' ? 'log-sys' : `log-${item.speaker}`;
        const icon = ch ? Portraits.getSvg(item.speaker, 28) : '';
        return `
          <div class="log-entry ${cls}">
            ${icon}
            <div class="log-body">
              <div class="log-meta">第${item.turn}刻｜${Utils.escapeHtml(name)}</div>
              <div class="log-text">${Utils.escapeHtml(item.text)}</div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderEndBanner(state) {
    const banner = el('end-banner');
    if (!state.ended) {
      banner.classList.add('hidden');
      return;
    }
    banner.classList.remove('hidden');
    el('end-title').textContent = state.resultTitle;
    el('end-summary').textContent = `${state.resultSummary}（終戦後、両軍十名は隔室を出て中央沙盤前で整列し拝礼した）`;
  }

  function renderReplayView(state, replayIdx) {
    const snap = state.history[replayIdx];
    if (!snap) return;

    const total = state.history.length - 1;
    const tpIdx = Replay.findTurningPointIndex(state.history);
    const tpTag = tpIdx === replayIdx ? ' ★勝負の分岐点' : '';
    const deployT = (state.rule && state.rule.deployTurns) || 2;
    const stageLabel =
      snap.stage === 'deploy_start'
        ? '開戦前・本陣集結'
        : snap.stage === 'deploy_done'
          ? `初期布陣完了（${deployT}刻展開後）`
          : Config.TURN_LABELS[snap.turn] || `第${snap.turn}刻`;
    const wInfo = Config.WEATHERS[snap.weather] || Config.WEATHERS.clear;
    const wBadgeTxt = snap.weather && snap.weather !== 'clear' ? ` ${wInfo.icon}${wInfo.name}` : '';
    el('replay-turn-badge').textContent = `${stageLabel}（${replayIdx}/${total}）${wBadgeTxt}${tpTag}`;
    el('replay-slider').max = total;
    el('replay-slider').value = replayIdx;

    const redPct = snap.evalRed;
    const whitePct = 100 - redPct;
    const whiteName = (Data.ACTIVE_SCHOOL && Data.ACTIVE_SCHOOL.shortName) || '白軍';
    el('eval-bar-red').style.width = `${redPct}%`;
    el('eval-bar-white').style.width = `${whitePct}%`;
    el('eval-label-red').textContent = `紅軍（横浜伝習所） ${redPct}%`;
    el('eval-label-white').textContent = `${whitePct}% 白軍（${whiteName}）`;

    renderEvalSparkline(state.history, replayIdx, tpIdx);

    const lines = Replay.buildCommentary(state.history, replayIdx, tpIdx, state.role);
    el('broadcast-subtitles').innerHTML = lines
      .map((ln) => {
        const sc = Data.SCHOOLS && Data.SCHOOLS[ln.speaker];
        const ch = Data.CHARACTERS[ln.speaker] || (sc ? { name: sc.commander, role: `${sc.shortName}・総大将` } : { name: ln.speaker, role: '' });
        return `
          <div class="sub-line sub-${ln.speaker}">
            ${Portraits.getSvg(ln.speaker, 36)}
            <div class="sub-body">
              <div class="sub-name">${Utils.escapeHtml(ch.name)} <small>${Utils.escapeHtml(ch.role)}</small></div>
              <div class="sub-text">${Utils.escapeHtml(ln.text)}</div>
            </div>
          </div>
        `;
      })
      .join('');

    // 放送席のみ公開：審判団・秘匿裁定ダイス一覧（先攻順）
    const diceBox = el('broadcast-dice-list');
    const rolls = snap.arbiterRolls || [];
    if (!rolls.length) {
      diceBox.innerHTML = '<div class="hint-mini">この刻の戦闘・ダイス裁定はありません。</div>';
    } else {
      diceBox.innerHTML = rolls
        .map((r, idx) => {
          const sideCls = r.side === 'red' ? 'dice-red' : 'dice-white';
          const tagCls = r.tag === 'CRIT' ? 'dice-crit' : r.tag === 'FUMBLE' ? 'dice-fumble' : '';
          const actTxt = r.fought ? `→${r.targetShort}(-${r.dmg})` : '非交戦';
          return `
            <div class="dice-pill ${sideCls} ${tagCls}">
              <span class="dice-order">${idx + 1}.</span>
              <strong>${Utils.escapeHtml(r.short)}</strong>
              <span class="dice-val">🎲${r.raw}</span>
              <span class="dice-act">${Utils.escapeHtml(actTxt)}</span>
            </div>
          `;
        })
        .join('');
    }
  }

  function renderEvalSparkline(history, activeIdx, tpIdx) {
    const svg = el('eval-sparkline');
    if (!svg || history.length < 2) return;
    const w = 320;
    const h = 48;
    const pts = history.map((s, i) => {
      const x = (i / Math.max(1, history.length - 1)) * (w - 20) + 10;
      const y = h - 8 - (s.evalRed / 100) * (h - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const ax = (activeIdx / Math.max(1, history.length - 1)) * (w - 20) + 10;
    const ay = h - 8 - (history[activeIdx].evalRed / 100) * (h - 16);

    let tpMarker = '';
    if (tpIdx > 0 && history[tpIdx]) {
      const tx = (tpIdx / Math.max(1, history.length - 1)) * (w - 20) + 10;
      const ty = h - 8 - (history[tpIdx].evalRed / 100) * (h - 16);
      tpMarker = `<text x="${tx.toFixed(1)}" y="${Math.max(11, ty - 6).toFixed(1)}" text-anchor="middle" fill="#ffd166" font-size="11">★</text>`;
    }

    svg.innerHTML = `
      <line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" stroke="rgba(255,255,255,0.2)" stroke-dasharray="3,3" />
      <polyline fill="none" stroke="#f56565" stroke-width="2.2" points="${pts.join(' ')}" />
      ${tpMarker}
      <circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="4.5" fill="#ffd166" stroke="#111" stroke-width="1.5" />
    `;
  }

  function initStaticControls(onChipClick, onFlareClick, onFlChipClick) {
    const chipWrap = el('telegram-chips');
    chipWrap.innerHTML = Config.TELEGRAM_CHIPS.map(
      (c) =>
        `<button type="button" class="chip-btn" data-chip="${Utils.escapeHtml(c.text)}" title="${Utils.escapeHtml(c.hint)}">${Utils.escapeHtml(c.text)}</button>`
    ).join('');
    chipWrap.querySelectorAll('.chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => onChipClick(btn.dataset.chip));
    });

    const flChipWrap = el('fl-report-chips');
    if (flChipWrap) {
      flChipWrap.innerHTML = Config.FRONTLINE_REPORT_CHIPS.map(
        (c) =>
          `<button type="button" class="chip-btn" data-chip="${Utils.escapeHtml(c.text)}" title="${Utils.escapeHtml(c.hint)}">${Utils.escapeHtml(c.text)}</button>`
      ).join('');
      flChipWrap.querySelectorAll('.chip-btn').forEach((btn) => {
        btn.addEventListener('click', () => onFlChipClick && onFlChipClick(btn.dataset.chip));
      });
    }

    const flareWrap = el('flare-buttons');
    flareWrap.innerHTML = Config.FLARE_SIGNALS.map(
      (f) =>
        `<button type="button" class="flare-btn" data-flare="${f.id}" title="${Utils.escapeHtml(f.desc)}">${Utils.escapeHtml(f.label)}</button>`
    ).join('');
    flareWrap.querySelectorAll('.flare-btn').forEach((btn) => {
      btn.addEventListener('click', () => onFlareClick(btn.dataset.flare));
    });
  }

  return {
    renderHeader,
    renderCommandPanel,
    renderStatusAndLog,
    renderEndBanner,
    renderReplayView,
    initStaticControls
  };
})();
