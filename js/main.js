// メイン制御（ダブルブラインド本営移動・おまかせ初期電文・競技ガイド・放送BGM・G2 resize対応）
window.Senbatsu = window.Senbatsu || {};

(function () {
  const { Audio, Config, Data, Hex, Modals, Online, Render, Replay, State, Storage, Tournament, UI } = window.Senbatsu;

  let tournament = null;
  let gameState = null;
  let viewMode = 'play'; // 'play' | 'replay'
  let replayIdx = 0;
  let replayTimer = null;
  let debugMode = /[?&]debug=1/.test(window.location.search);
  let debugGodView = false;

  const uiState = {
    selectedHex: null,
    activeWingInput: 'right',
    selectedFlUnitId: null,
    showTacticalOverlay: false,
    boardZoomed: false
  };

  function getSelectedFlUnit() {
    if (!gameState || gameState.role === 'hq') return null;
    const alive = (gameState.frontline.units || []).filter((u) => u.strength > 0);
    if (!alive.length) return null;
    let found = alive.find((u) => u.id === uiState.selectedFlUnitId);
    if (!found) {
      found = alive[0];
      uiState.selectedFlUnitId = found.id;
    }
    return found;
  }

  function getFlReachable() {
    const u = getSelectedFlUnit();
    if (!u || gameState.phase !== 'battle') return [];
    const visibleEnemies = (gameState.frontline.enemies || []).map((e) => ({ ...e, strength: 100, routed: false }));
    const myUnits = [
      ...(gameState.frontline.units || []).filter((x) => x.strength > 0),
      ...(gameState.frontline.visibleOtherAllies || [])
    ];
    return Hex.getReachableHexes(u, Data.HEX_MAP, visibleEnemies, myUnits, { weather: gameState.truth.weather });
  }

  function getFlDiscretionSet(flReachable) {
    const u = getSelectedFlUnit();
    const set = new Set();
    if (!u) return set;
    for (const r of flReachable || []) {
      if (State.isWithinOrderDiscretion(gameState, u, r.hex)) set.add(r.hex);
    }
    return set;
  }

  // 本営盤の移動可能枠は「既知の敵（playerMap.enemies）」のみで計算（霧の透視を完全根絶！）
  function getHqReachable() {
    if (!gameState || gameState.ended) return [];
    const hq = gameState.playerMap.units.RED_HQ;
    if (!hq || hq.strength <= 0) return [];
    const knownEnemies = Object.values(gameState.playerMap.enemies || {}).map((e) => ({
      ...e,
      strength: 100,
      routed: false
    }));
    const knownAllies = Object.values(gameState.playerMap.units || {}).filter((u) => u.strength > 0);
    return Hex.getReachableHexes(hq, Data.HEX_MAP, knownEnemies, knownAllies, { weather: gameState.truth.weather });
  }

  function renderAll() {
    const canvas = document.getElementById('board-canvas');
    UI.renderHeader(gameState, viewMode);
    UI.renderEndBanner(gameState);

    const playArea = document.getElementById('play-side-panel');
    const replayArea = document.getElementById('replay-side-panel');
    const broadcastHeader = document.getElementById('broadcast-banner');
    const hqModeChk = document.getElementById('chk-hq-move-mode');
    const showHqHighlights = Boolean(hqModeChk && hqModeChk.checked);

    if (viewMode === 'replay') {
      playArea.classList.add('hidden');
      replayArea.classList.remove('hidden');
      broadcastHeader.classList.remove('hidden');
      const snap = gameState.history[replayIdx] || gameState.history[0];
      Render.drawBoard(canvas, gameState, { isReplay: true, snapshot: snap, showTacticalOverlay: uiState.showTacticalOverlay });
      UI.renderReplayView(gameState, replayIdx);
    } else {
      playArea.classList.remove('hidden');
      replayArea.classList.add('hidden');
      broadcastHeader.classList.add('hidden');
      if (debugMode && debugGodView && gameState.history.length) {
        const latestSnap = gameState.history[gameState.history.length - 1];
        Render.drawBoard(canvas, gameState, { isReplay: true, snapshot: latestSnap, showTacticalOverlay: uiState.showTacticalOverlay });
      } else {
        const flReach = getFlReachable();
        Render.drawBoard(canvas, gameState, {
          isReplay: false,
          selectedHex: uiState.selectedHex,
          hqReachable: getHqReachable(),
          showHqMoveHighlights: showHqHighlights,
          pendingHqHex: gameState.pending.hqMoveHex,
          flReachable: flReach,
          flDiscretionSet: getFlDiscretionSet(flReach),
          showTacticalOverlay: uiState.showTacticalOverlay
        });
      }
      UI.renderCommandPanel(gameState, uiState);
      UI.renderStatusAndLog(gameState);
    }

    const dbgBar = document.getElementById('debug-bar');
    if (dbgBar) dbgBar.classList.toggle('hidden', !debugMode);
    const dbgBtn = document.getElementById('btn-debug-toggle');
    if (dbgBtn) dbgBtn.classList.toggle('hidden', !debugMode);

    // 66ヘックス（スマホ横スクロール）＆拡大トグルのクラス反映
    const wrap = document.getElementById('canvas-wrap');
    if (wrap) {
      const isLarge = Data.ACTIVE_MAP && Data.ACTIVE_MAP.cols >= 11;
      wrap.classList.toggle('large-map', Boolean(isLarge));
      wrap.classList.toggle('zoomed', Boolean(uiState.boardZoomed));
    }
    updateHexInspector(uiState.selectedHex);

    // 終戦バナーの次戦・再挑戦ボタン文言をトーナメント状態と同期
    const nextBtn = document.getElementById('btn-end-next-round');
    if (nextBtn && gameState.ended && tournament) {
      const node = tournament.rounds[tournament.currentRound];
      if (tournament.status === 'champion') {
        nextBtn.textContent = '🏆 優勝表彰・大会結果を見る';
      } else if (node && node.status === 'won') {
        nextBtn.textContent = `▶ 第${tournament.currentRound + 1}回戦の作戦会議へ`;
      } else if (node && node.status === 'upcoming') {
        nextBtn.textContent = `▶ 第${tournament.currentRound}回戦の作戦会議へ`;
      } else {
        nextBtn.textContent = '↻ この試合へ再挑戦（作戦会議へ）';
      }
    }
  }

  function insertIntoActiveTelegram(snippet) {
    const key = uiState.activeWingInput === 'right' ? 'telegramRight' : 'telegramLeft';
    const curr = gameState.pending[key] || '';
    gameState.pending[key] = (curr + snippet).slice(0, Config.MAX_TELEGRAM_LEN);
    Audio.playClick();
    renderAll();
  }

  function insertIntoFlReport(snippet) {
    const curr = gameState.pending.reportToHq || '';
    gameState.pending.reportToHq = (curr + snippet).slice(0, Config.MAX_TELEGRAM_LEN);
    Audio.playClick();
    renderAll();
  }

  function onBoardClick(ev) {
    const canvas = document.getElementById('board-canvas');
    const rect = canvas.getBoundingClientRect();
    const px = ((ev.clientX - rect.left) / rect.width) * Render.LOGICAL_W;
    const py = ((ev.clientY - rect.top) / rect.height) * Render.LOGICAL_H;
    const hexId = Hex.fromPixel(px, py);
    if (!hexId) return;

    // リプレイ中・終戦後はヘックスインスペクタ（地形・要衝・築城確認）のみ更新
    if (viewMode !== 'play' || gameState.ended) {
      uiState.selectedHex = hexId;
      updateHexInspector(hexId);
      return;
    }

    uiState.selectedHex = hexId;
    const cell = Data.HEX_MAP[hexId];

    // 前線・侍大将モード時のクリック処理（青枠＝裁量権内・命令遵守／オレンジ枠＝自動独断専行）
    if (gameState.role !== 'hq') {
      if (gameState.phase === 'battle') {
        // 自分の部隊コマをクリックしたらその部隊を選択
        const clickedMyUnit = (gameState.frontline.units || []).find((x) => x.strength > 0 && x.hex === hexId);
        if (clickedMyUnit && clickedMyUnit.id !== uiState.selectedFlUnitId) {
          uiState.selectedFlUnitId = clickedMyUnit.id;
          Audio.playClick();
          renderAll();
          return;
        }
        const u = getSelectedFlUnit();
        const reach = getFlReachable();
        if (u && reach.some((r) => r.hex === hexId && !r.isEnemyHex)) {
          gameState.pending.unitMoves = gameState.pending.unitMoves || {};
          gameState.pending.unitMoves[u.id] = hexId;
          // 全部隊の指定先をチェックし、1隊でも裁量外があれば自動で「独断専行」表示へ切替
          const anyOut = (gameState.frontline.units || []).some((unit) => {
            if (unit.strength <= 0) return false;
            const dest =
              (gameState.pending.unitMoves && gameState.pending.unitMoves[unit.id]) ||
              (gameState.frontline.recommendedMoves && gameState.frontline.recommendedMoves[unit.id]) ||
              unit.hex;
            return !State.isWithinOrderDiscretion(gameState, unit, dest);
          });
          gameState.pending.frontlineMode = anyOut ? 'autonomous' : 'obey';
          Audio.playClick();
          renderAll();
          return;
        }
      }
      // 移動範囲外タップで空の返電欄へ誤爆挿入されるのを防止（通行不可マスは無視＆返電入力中のみ座標挿入）
      const flInput = document.getElementById('fl-report-input');
      const isEditingReport =
        (flInput && document.activeElement === flInput) ||
        Boolean((gameState.pending.reportToHq || '').trim());
      if (!cell.impassable && isEditingReport) {
        insertIntoFlReport(`${hexId}(${cell.label.slice(0, 3)})`);
      } else {
        renderAll();
      }
      return;
    }

    const hq = gameState.playerMap.units.RED_HQ;
    const hqModeChk = document.getElementById('chk-hq-move-mode');

    if (hqModeChk && hqModeChk.checked) {
      const reachable = getHqReachable();
      const canMoveHqHere = hq && hexId !== hq.hex && reachable.some((r) => r.hex === hexId && !r.isEnemyHex);
      if (canMoveHqHere) {
        gameState.pending.hqMoveHex = gameState.pending.hqMoveHex === hexId ? null : hexId;
        Audio.playClick();
      } else if (hq && hexId === hq.hex) {
        gameState.pending.hqMoveHex = null;
        Audio.playClick();
      }
    } else {
      insertIntoActiveTelegram(`${hexId}(${cell.label.slice(0, 3)})`);
    }
    renderAll();
  }

  function enterReplayMode() {
    stopReplayAuto();
    viewMode = 'replay';
    replayIdx = 0;
    Audio.playBroadcastJingle();
    setTimeout(() => {
      if (viewMode === 'replay') Audio.startReplayBgm();
    }, 550);
    renderAll();
  }

  function leaveReplayMode() {
    stopReplayAuto();
    Audio.stopReplayBgm();
    viewMode = 'play';
    renderAll();
  }

  function stopReplayAuto() {
    if (replayTimer) {
      clearInterval(replayTimer);
      replayTimer = null;
    }
    const btn = document.getElementById('btn-replay-play');
    if (btn) btn.textContent = '▶ 自動再生';
  }

  function toggleReplayAuto() {
    if (replayTimer) {
      stopReplayAuto();
      return;
    }
    if (replayIdx >= gameState.history.length - 1) replayIdx = 0;
    document.getElementById('btn-replay-play').textContent = '⏸ 一時停止';
    replayTimer = setInterval(() => {
      if (replayIdx < gameState.history.length - 1) {
        replayIdx += 1;
        Audio.playTurnTick();
        renderAll();
      } else {
        stopReplayAuto();
      }
    }, 2300);
  }

  function startNewMatch(roleOverride) {
    if (!tournament || tournament.status === 'champion') {
      tournament = Tournament.createTournament();
    }
    if (roleOverride) tournament.prep.role = roleOverride;
    Storage.clear();
    Storage.saveTournament(tournament);
    startTournamentMatch();
  }

  function bindEvents() {
    document.getElementById('board-canvas').addEventListener('click', onBoardClick);

    const rInput = document.getElementById('tg-right');
    const lInput = document.getElementById('tg-left');
    // ボックス全体クリックで入力ターゲット切替（スマホ操作性向上）
    document.getElementById('tg-box-right').addEventListener('click', () => {
      uiState.activeWingInput = 'right';
      renderAll();
    });
    document.getElementById('tg-box-left').addEventListener('click', () => {
      uiState.activeWingInput = 'left';
      renderAll();
    });
    rInput.addEventListener('input', () => {
      gameState.pending.telegramRight = rInput.value.slice(0, Config.MAX_TELEGRAM_LEN);
      document.getElementById('tg-right-count').textContent = `${gameState.pending.telegramRight.length}/${Config.MAX_TELEGRAM_LEN}`;
    });
    lInput.addEventListener('input', () => {
      gameState.pending.telegramLeft = lInput.value.slice(0, Config.MAX_TELEGRAM_LEN);
      document.getElementById('tg-left-count').textContent = `${gameState.pending.telegramLeft.length}/${Config.MAX_TELEGRAM_LEN}`;
    });

    // 戦術六角（地形補正オーバーレイ）ON/OFF切替
    document.getElementById('btn-tactical-overlay').addEventListener('click', (e) => {
      uiState.showTacticalOverlay = !uiState.showTacticalOverlay;
      e.target.textContent = uiState.showTacticalOverlay ? '⬡ 地形補正 ON' : '⬡ 地形補正 OFF';
      e.target.classList.toggle('selected', uiState.showTacticalOverlay);
      Audio.playClick();
      renderAll();
    });

    // 本営移動モード切替で緑枠を即反映
    document.getElementById('chk-hq-move-mode').addEventListener('change', () => {
      Audio.playClick();
      renderAll();
    });

    // 開戦前おまかせ初期電文プリセット（アクティブマップの要衝座標を動的挿入）
    document.getElementById('btn-preset-orthodox').addEventListener('click', () => {
      const kh = (Data.ACTIVE_MAP && Data.ACTIVE_MAP.keyHexes) || { northHill: 'D1', northBridge: 'E2', southBridge: 'E4' };
      gameState.pending.telegramRight = `【死守】${kh.southBridge}を押さえ敵騎兵に警戒`;
      gameState.pending.telegramLeft = `【砲撃】${kh.northHill}へ展開、${kh.northBridge}死守`;
      Audio.playClick();
      renderAll();
    });
    document.getElementById('btn-preset-raid').addEventListener('click', () => {
      const kh = (Data.ACTIVE_MAP && Data.ACTIVE_MAP.keyHexes) || { northHill: 'D1', northBridge: 'E2', southBridge: 'E4' };
      gameState.pending.telegramRight = `【迂回】${kh.southBridge}突破し敵連絡線を狙え`;
      gameState.pending.telegramLeft = `【死守】${kh.northHill}と${kh.northBridge}を固めよ`;
      Audio.playClick();
      renderAll();
    });

    // 小荷駄ワンタップ派遣
    document.getElementById('btn-supply-right').addEventListener('click', () => {
      gameState.pending.supplyWing = gameState.pending.supplyWing === 'right' ? null : 'right';
      Audio.playClick();
      renderAll();
    });
    document.getElementById('btn-supply-left').addEventListener('click', () => {
      gameState.pending.supplyWing = gameState.pending.supplyWing === 'left' ? null : 'left';
      Audio.playClick();
      renderAll();
    });

    // 刻進行ボタン（初期布陣フェーズ → 本戦1〜10刻 → リプレイ）
    document.getElementById('btn-advance-turn').addEventListener('click', () => {
      if (gameState.ended) {
        enterReplayMode();
        return;
      }
      if (gameState.phase === 'deploy') {
        State.executeDeployment(gameState);
        Storage.save(gameState);
        Audio.playTelegram();
        renderAll();
        return;
      }
      const hadTg = Boolean(gameState.pending.telegramRight || gameState.pending.telegramLeft);
      const hadFlare = Boolean(gameState.pending.flareId);
      const prevWeather = gameState.truth.weather;

      State.advanceTurn(gameState);

      const weatherChanged = gameState.truth.weather !== prevWeather;
      const latestSnap = gameState.history[gameState.history.length - 1] || {};
      const enemyFlare = latestSnap.enemyFlareUsed;
      const duskStarted = Boolean(latestSnap.duskStarted);

      if (hadFlare || enemyFlare) Audio.playFlare();
      else if (weatherChanged || duskStarted) Audio.playWeatherCard();
      else if (gameState.playerMap.alerts.length) Audio.playAlert();
      else if (hadTg) Audio.playTelegram();
      else Audio.playTurnTick();

      if (!gameState.ended) {
        if (weatherChanged) {
          showWeatherPopup(gameState.truth.weather);
        } else if (duskStarted && enemyFlare) {
          showAnnouncePopup(
            '🌇🔥',
            'これより『薄暮』──さらに白軍陣地に狼煙を確認！',
            `陽が傾き全隊の視界が-1となった直後、${enemyFlare.school}陣地より非常信号の狼煙が上がった！意図は不明、終盤の急変に厳戒せよ！`
          );
        } else if (duskStarted) {
          showAnnouncePopup(
            '🌇',
            'これより戦場は『薄暮』へ移行する！',
            '陽が傾き全隊の視界が-1となった。ここからは奇襲と連絡線の防衛が勝負を分ける！'
          );
        } else if (enemyFlare) {
          showAnnouncePopup(
            '🔥',
            '白軍陣地より『非常信号の狼煙』を確認！',
            `${enemyFlare.school}陣地から連絡線無視の狼煙が上がった！防音隔室からは意図が判別不能──敵の総攻撃または本営防衛の急変に警戒せよ！`
          );
        }
      }
      if (gameState.ended) {
        finalizeMatchAndSave();
      } else {
        Storage.save(gameState);
      }

      renderAll();
    });

    // 軍扇の伏せ
    document.getElementById('btn-resign').addEventListener('click', () => {
      if (gameState.ended) return;
      if (!confirm('軍扇を盤上へ伏せて投了（終戦）しますか？\n無益な玉砕を避ける引き際は「徳ある投了」として評価されます。')) {
        return;
      }
      State.resignWithHonor(gameState);
      finalizeMatchAndSave();
      Audio.playFanClose();
      renderAll();
    });

    // リプレイ遷移＆操作
    document.getElementById('btn-open-replay').addEventListener('click', enterReplayMode);
    document.getElementById('btn-end-replay').addEventListener('click', enterReplayMode);
    document.getElementById('btn-end-next-round').addEventListener('click', () => handlePostMatchAdvance());
    document.getElementById('btn-back-to-room').addEventListener('click', leaveReplayMode);

    document.getElementById('btn-replay-prev').addEventListener('click', () => {
      stopReplayAuto();
      replayIdx = Math.max(0, replayIdx - 1);
      Audio.playClick();
      renderAll();
    });
    document.getElementById('btn-replay-next').addEventListener('click', () => {
      stopReplayAuto();
      replayIdx = Math.min(gameState.history.length - 1, replayIdx + 1);
      Audio.playClick();
      renderAll();
    });
    document.getElementById('btn-replay-play').addEventListener('click', toggleReplayAuto);
    document.getElementById('replay-slider').addEventListener('input', (e) => {
      stopReplayAuto();
      replayIdx = parseInt(e.target.value, 10) || 0;
      renderAll();
    });

    // 競技ガイドモーダル
    const guideModal = document.getElementById('modal-guide');
    document.getElementById('btn-guide').addEventListener('click', () => guideModal.classList.remove('hidden'));
    document.getElementById('btn-close-guide').addEventListener('click', () => guideModal.classList.add('hidden'));
    guideModal.addEventListener('click', (e) => {
      if (e.target === guideModal) guideModal.classList.add('hidden');
    });

    // 審判長・天候札宣言カットインモーダル
    const weatherModal = document.getElementById('modal-weather-card');
    document.getElementById('btn-close-weather-card').addEventListener('click', () => weatherModal.classList.add('hidden'));
    weatherModal.addEventListener('click', (e) => {
      if (e.target === weatherModal) weatherModal.classList.add('hidden');
    });

    // トーナメント表 ＆ 事前ブリーフィングモーダル
    const tourModal = document.getElementById('modal-tournament');
    document.getElementById('btn-tournament-lobby').addEventListener('click', () => openTournamentModal());
    document.getElementById('btn-close-tournament').addEventListener('click', () => tourModal.classList.add('hidden'));
    tourModal.addEventListener('click', (e) => {
      if (e.target === tourModal) tourModal.classList.add('hidden');
    });
    document.getElementById('btn-tour-reroll').addEventListener('click', () => {
      if (!confirm('現在の大会をリセットして、新しいトーナメント山組を抽選しますか？')) return;
      tournament = Tournament.createTournament();
      Storage.clear();
      Storage.saveTournament(tournament);
      Audio.playClick();
      openTournamentModal();
    });
    document.getElementById('btn-tour-start-match').addEventListener('click', () => {
      if (tournament.status === 'champion') {
        tournament = Tournament.createTournament();
        Storage.clear();
        Storage.saveTournament(tournament);
        openTournamentModal();
        return;
      }
      tourModal.classList.add('hidden');
      startTournamentMatch();
    });

    // 事前作戦準備セレクト連動
    document.getElementById('prep-formation').addEventListener('change', (e) => {
      tournament.prep.formationId = e.target.value;
      Storage.saveTournament(tournament);
      Modals.updatePrepDescriptions(tournament);
    });
    document.getElementById('prep-split').addEventListener('change', (e) => {
      tournament.prep.splitId = e.target.value;
      Storage.saveTournament(tournament);
      Modals.updatePrepDescriptions(tournament);
    });
    document.getElementById('prep-standing').addEventListener('change', (e) => {
      tournament.prep.standingOrderId = e.target.value;
      Storage.saveTournament(tournament);
      Modals.updatePrepDescriptions(tournament);
    });

    // デバッグ用：任意ラウンド・学校・マップ反映
    document.getElementById('btn-dbg-apply-match').addEventListener('click', () => {
      const r = parseInt(document.getElementById('dbg-tour-round').value, 10) || 1;
      const sc = document.getElementById('dbg-tour-school').value;
      const mp = document.getElementById('dbg-tour-map').value;
      Tournament.setMatchOverride(tournament, r, sc, mp);
      Storage.saveTournament(tournament);
      Audio.playClick();
      openTournamentModal();
    });

    // 盤面拡大トグル（スマホ66ヘックス対策）
    const zoomBtn = document.getElementById('btn-board-zoom');
    if (zoomBtn) {
      zoomBtn.addEventListener('click', () => {
        uiState.boardZoomed = !uiState.boardZoomed;
        zoomBtn.textContent = uiState.boardZoomed ? '🔍 拡大 ON' : '🔍 拡大 OFF';
        zoomBtn.classList.toggle('active', uiState.boardZoomed);
        Audio.playClick();
        renderAll();
      });
    }

    // 📜 戦績帳＆名門校図鑑モーダル ＆ 📚 完走特典アーカイブモーダル
    const recModal = document.getElementById('modal-records');
    document.getElementById('btn-records').addEventListener('click', () => Modals.openRecordsModal());
    document.getElementById('btn-close-records').addEventListener('click', () => recModal.classList.add('hidden'));
    recModal.addEventListener('click', (e) => {
      if (e.target === recModal) recModal.classList.add('hidden');
    });
    const archModal = document.getElementById('modal-archive');
    document.getElementById('btn-open-archive').addEventListener('click', () => Modals.openArchiveModal());
    document.getElementById('btn-close-archive').addEventListener('click', () => archModal.classList.add('hidden'));
    archModal.addEventListener('click', (e) => {
      if (e.target === archModal) archModal.classList.add('hidden');
    });

    // 🔊 音声設定モーダル（BGM/SE個別ON/OFF・音量）
    const audioModal = document.getElementById('modal-audio');
    document.getElementById('btn-audio').addEventListener('click', () => Modals.openAudioModal());
    document.getElementById('btn-close-audio').addEventListener('click', () => audioModal.classList.add('hidden'));
    audioModal.addEventListener('click', (e) => {
      if (e.target === audioModal) audioModal.classList.add('hidden');
    });
    document.getElementById('chk-audio-master').addEventListener('change', (e) => {
      if (Audio.isEnabled() !== e.target.checked) Audio.toggle();
      if (Audio.isEnabled() && viewMode === 'replay') Audio.startReplayBgm();
      updateAudioButtonLabel();
    });
    document.getElementById('chk-audio-bgm').addEventListener('change', (e) => {
      Audio.setBgmEnabled(e.target.checked);
      if (e.target.checked && Audio.isEnabled() && viewMode === 'replay') Audio.startReplayBgm();
    });
    document.getElementById('chk-audio-se').addEventListener('change', (e) => {
      Audio.setSeEnabled(e.target.checked);
      if (e.target.checked) Audio.playClick();
    });
    document.getElementById('range-audio-vol').addEventListener('input', (e) => {
      const pct = parseInt(e.target.value, 10) || 0;
      document.getElementById('audio-vol-val').textContent = `${pct}%`;
      Audio.setVolume(pct / 100);
    });

    // 終戦の儀（拝礼）カットインモーダル
    const ceremonyModal = document.getElementById('modal-ceremony');
    document.getElementById('btn-close-ceremony').addEventListener('click', () => ceremonyModal.classList.add('hidden'));
    document.getElementById('btn-ceremony-replay').addEventListener('click', () => {
      ceremonyModal.classList.add('hidden');
      enterReplayMode();
    });
    document.getElementById('btn-ceremony-next').addEventListener('click', () => {
      ceremonyModal.classList.add('hidden');
      handlePostMatchAdvance();
    });
    ceremonyModal.addEventListener('click', (e) => {
      if (e.target === ceremonyModal) ceremonyModal.classList.add('hidden');
    });

    // G2アクセシビリティ：Escapeキーで開いているモーダルを閉じる
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        ['modal-guide', 'modal-weather-card', 'modal-tournament', 'modal-ceremony', 'modal-records', 'modal-audio', 'modal-archive'].forEach((id) => {
          const m = document.getElementById(id);
          if (m) m.classList.add('hidden');
        });
      }
    });

    // 前線部隊ピッカーのイベント委譲（再バインド廃止）
    document.getElementById('frontline-controls').addEventListener('click', (e) => {
      const btn = e.target.closest('.fl-pick-btn');
      if (!btn) return;
      uiState.selectedFlUnitId = btn.dataset.uid;
      Audio.playClick();
      renderAll();
    });

    // 新規大会
    document.getElementById('btn-new-game').addEventListener('click', () => {
      if (!gameState.ended && gameState.turn > 0) {
        if (!confirm('進行中の演習を破棄して新しい大会を始めますか？')) return;
      }
      tournament = Tournament.createTournament();
      Storage.clear();
      Storage.saveTournament(tournament);
      openTournamentModal();
    });

    // デバッグモード
    const toggleDebug = () => {
      debugMode = !debugMode;
      renderAll();
    };
    document.getElementById('btn-debug-toggle').addEventListener('click', toggleDebug);
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        e.preventDefault();
        toggleDebug();
      }
    });
    document.getElementById('chk-debug-godview').addEventListener('change', (e) => {
      debugGodView = e.target.checked;
      renderAll();
    });
    document.getElementById('btn-debug-copy-md').addEventListener('click', async () => {
      const md = Replay.exportDebugMarkdown(gameState);
      const st = document.getElementById('debug-status');
      try {
        await navigator.clipboard.writeText(md);
        st.textContent = `全${gameState.history.length}刻の会戦ログをコピーしました！`;
      } catch (_e) {
        const ta = document.createElement('textarea');
        ta.value = md;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        st.textContent = `全${gameState.history.length}刻の会戦ログをコピーしました！`;
      }
    });
    document.getElementById('btn-debug-dl-json').addEventListener('click', () => {
      Storage.exportJSON(gameState, tournament);
      document.getElementById('debug-status').textContent = 'JSONをダウンロードしました。';
    });

    // タブ切替
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.getElementById('tab-orders').classList.toggle('hidden', target !== 'orders');
        document.getElementById('tab-status').classList.toggle('hidden', target !== 'status');
      });
    });

    // G2共通基盤：画面回転・リサイズ時のデバウンスCanvas再描画
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => renderAll(), 120);
    });

    // ロール切替（本営・総大将 ／ 右翼・侍大将 ／ 左翼・侍大将）
    document.getElementById('role-select').addEventListener('change', (e) => {
      const nextRole = e.target.value;
      if (!gameState.ended && gameState.turn > 0) {
        if (!confirm('担当ロールを切り替えて新しい演習を開始しますか？')) {
          e.target.value = gameState.role;
          return;
        }
      }
      startNewMatch(nextRole);
    });

    // 前線・侍大将モード：命令遵守（推奨へリセット）vs 独断専行＆返電入力
    document.getElementById('btn-fl-obey').addEventListener('click', () => {
      gameState.pending.frontlineMode = 'obey';
      gameState.pending.unitMoves = {};
      Audio.playClick();
      renderAll();
    });
    document.getElementById('btn-fl-auto').addEventListener('click', () => {
      gameState.pending.frontlineMode = 'autonomous';
      // 初期値として現在位置または推奨位置をセット
      gameState.pending.unitMoves = gameState.pending.unitMoves || {};
      for (const u of gameState.frontline.units || []) {
        if (!gameState.pending.unitMoves[u.id]) gameState.pending.unitMoves[u.id] = u.hex;
      }
      Audio.playClick();
      renderAll();
    });
    const flInput = document.getElementById('fl-report-input');
    flInput.addEventListener('input', () => {
      gameState.pending.reportToHq = flInput.value.slice(0, Config.MAX_TELEGRAM_LEN);
      document.getElementById('fl-report-count').textContent = `${gameState.pending.reportToHq.length}/${Config.MAX_TELEGRAM_LEN}`;
    });

    UI.initStaticControls(
      (chip) => insertIntoActiveTelegram(chip),
      (fid) => {
        gameState.pending.flareId = gameState.pending.flareId === fid ? null : fid;
        Audio.playClick();
        renderAll();
      },
      (chip) => insertIntoFlReport(chip)
    );
  }

  function showAnnouncePopup(icon, title, desc) {
    const modal = document.getElementById('modal-weather-card');
    if (!modal) return;
    document.getElementById('weather-card-icon').textContent = icon;
    document.getElementById('weather-card-title').textContent = title;
    document.getElementById('weather-card-desc').textContent = desc;
    modal.classList.remove('hidden');
  }

  function showWeatherPopup(weatherId) {
    const w = Config.WEATHERS[weatherId] || Config.WEATHERS.clear;
    showAnnouncePopup(
      w.icon,
      weatherId === 'clear'
        ? '天候は『晴天（標準）』へ回復した'
        : `これより天候を『${w.name}』とする！`,
      w.desc
    );
  }

  function updateHexInspector(hexId) {
    const el = document.getElementById('hex-inspector');
    if (!el || !gameState) return;
    if (!hexId || !Data.HEX_MAP[hexId]) {
      const isLarge = Data.ACTIVE_MAP && Data.ACTIVE_MAP.cols >= 11;
      el.textContent = isLarge
        ? 'ヘックスをタップすると地形補正・要衝情報を表示（決勝66ヘックスは横スワイプ／🔍拡大対応）'
        : 'ヘックスをタップすると地形補正・要衝・野戦築城の詳細を表示します。';
      return;
    }
    const c = Data.HEX_MAP[hexId];
    const tags = [`${c.id} ${c.label}（${c.terrainName}）`];
    if (c.impassable) {
      tags.push('通行不可');
    } else {
      tags.push(`防御+${c.defenseBonus || 0}`);
      tags.push(`移動コスト${c.moveCost || 1}`);
      if (!c.artilleryAllowed) tags.push('砲兵進入不可');
      if (c.hidesUnit) tags.push('雑木林隠蔽（距離1で発見）');
      const snap = viewMode === 'replay' ? (gameState.history[replayIdx] || gameState.history[0]) : null;
      const fdMap =
        viewMode === 'replay'
          ? (snap && snap.forwardDepots ? snap.forwardDepots : gameState.truth.forwardDepots)
          : gameState.role === 'hq'
            ? (gameState.playerMap.knownForwardDepots || {})
            : (gameState.frontline.knownForwardDepots || {});
      if (c.isForwardDepot && fdMap && Object.prototype.hasOwnProperty.call(fdMap, hexId)) {
        const ow = fdMap[hexId];
        tags.push(`前進兵站所[${ow === 'red' ? '紅軍確保中' : ow === 'white' ? '白軍確保中' : '中立'}]`);
      }
      // 既知の築城状況（リプレイ時は現在シーク中の刻スナップショットを参照、通常時はダブルブラインド厳守）
      const knownUnits =
        viewMode === 'replay'
          ? (snap ? [...(snap.redUnits || []), ...(snap.whiteUnits || [])] : []).filter((u) => u.strength > 0)
          : gameState.role === 'hq'
            ? [...Object.values(gameState.playerMap.units || {}), ...Object.values(gameState.playerMap.enemies || {})]
            : [...(gameState.frontline.units || []), ...(gameState.frontline.visibleOtherAllies || []), ...(gameState.frontline.enemies || [])];
      if (knownUnits.some((u) => u.hex === hexId && u.entrenched)) {
        tags.push('🛡 野戦築城中(+10)');
      }
    }
    el.textContent = tags.join(' ／ ');
  }

  function updateAudioButtonLabel() {
    const btn = document.getElementById('btn-audio');
    if (!btn) return;
    btn.textContent = Audio.isEnabled() ? '🔊 音設定' : '🔇 ミュート';
  }

  function openTournamentModal() {
    if (!tournament) tournament = Tournament.createTournament();
    Modals.openTournamentModal(tournament, debugMode);
  }

  function finalizeMatchAndSave() {
    Tournament.recordMatchResult(tournament, gameState);
    Storage.saveTournament(tournament);
    Storage.save(gameState);
    const isChamp = tournament.status === 'champion';
    const isPerfect = isChamp && (tournament.retriesUsed || 0) === 0;
    Storage.recordResult(gameState.resultType, gameState.lastEval, {
      role: gameState.role,
      schoolId: gameState.schoolId,
      isChampion: isChamp,
      isPerfect
    });
    if (Online && Online.trackEvent) {
      Online.trackEvent('match_end', {
        round: gameState.round || 1,
        role: gameState.role,
        school: gameState.schoolId,
        result: gameState.resultType,
        eval_red: gameState.lastEval
      });
    }
    Modals.showCeremonyModal(gameState, tournament);
  }

  function handlePostMatchAdvance() {
    if (!tournament) tournament = Tournament.createTournament();
    const node = tournament.rounds[tournament.currentRound];
    if (tournament.status === 'champion') {
      openTournamentModal();
    } else if (node && node.status === 'won') {
      Tournament.advanceRound(tournament);
      Storage.saveTournament(tournament);
      openTournamentModal();
    } else if (node && node.status === 'upcoming') {
      openTournamentModal();
    } else if (node && node.status === 'lost') {
      Tournament.retryCurrentRound(tournament);
      Storage.saveTournament(tournament);
      openTournamentModal();
    } else {
      openTournamentModal();
    }
  }

  function startTournamentMatch() {
    stopReplayAuto();
    Audio.stopReplayBgm();
    viewMode = 'play';
    const spec = Tournament.getCurrentMatchSpec(tournament);
    const prep = tournament.prep;
    gameState = State.createInitialState(prep.role, {
      round: spec.round,
      schoolId: spec.node.schoolId,
      mapId: spec.node.mapId,
      formationId: prep.formationId,
      splitId: prep.splitId,
      standingOrderId: prep.standingOrderId
    });
    tournament.status = 'playing';
    Storage.saveTournament(tournament);
    Storage.save(gameState);
    uiState.selectedHex = null;
    uiState.selectedFlUnitId = null;
    const chk = document.getElementById('chk-hq-move-mode');
    if (chk) chk.checked = false;
    Audio.playClick();
    if (Online && Online.trackEvent) {
      Online.trackEvent('match_start', { round: spec.round, role: prep.role, school: spec.node.schoolId, map: spec.node.mapId });
    }
    renderAll();
  }

  function init() {
    const savedTour = Storage.loadTournament();
    const savedGame = Storage.load();
    tournament = savedTour || Tournament.createTournament();
    Storage.saveTournament(tournament);
    bindEvents();
    if (debugMode) {
      const dbgBtn = document.getElementById('btn-debug-toggle');
      if (dbgBtn) dbgBtn.classList.remove('hidden');
    }

    if (savedGame && savedGame.mapId && savedGame.schoolId) {
      // リロード時も進行中の準決勝・決勝マップ＆試合状態をそのまま復帰！
      Data.setActiveMatch({ round: savedGame.round || 1, mapId: savedGame.mapId, schoolId: savedGame.schoolId });
      gameState = savedGame;
      updateAudioButtonLabel();
      renderAll();
      if (tournament.status === 'briefing' || gameState.ended) {
        openTournamentModal();
      }
    } else {
      const spec = Tournament.getCurrentMatchSpec(tournament);
      gameState = State.createInitialState(tournament.prep.role || 'hq', {
        round: spec.round,
        schoolId: spec.node.schoolId,
        mapId: spec.node.mapId,
        formationId: tournament.prep.formationId,
        splitId: tournament.prep.splitId,
        standingOrderId: tournament.prep.standingOrderId
      });
      updateAudioButtonLabel();
      renderAll();
      openTournamentModal();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
