// 45ヘックス盤面Canvas描画（本営盤モード／中央電子沙盤・放送リプレイモード共用）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Render = (function () {
  const { Combat, Data, Hex, Utils } = window.Senbatsu;

  const LOGICAL_W = 860;
  const LOGICAL_H = 540;

  function drawHexPath(ctx, cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 180) * (60 * i);
      const x = cx + r * Math.cos(ang);
      const y = cy + r * Math.sin(ang);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function unitIcon(type) {
    if (type === 'hq') return '⚑';
    if (type === 'cavalry') return '🐎';
    if (type === 'artillery') return '💣';
    if (type === 'supply') return '📦';
    return '⚔';
  }

  // 本営盤（防音隔室・戦場の霧あり）または中央電子沙盤（神の視点リプレイ）を描画
  function drawBoard(canvas, state, opts) {
    const ctx = Utils.setupHiDPICanvas(canvas, LOGICAL_W, LOGICAL_H);
    if (!ctx) return;

    const isReplay = Boolean(opts && opts.isReplay);
    const isFrontline = !isReplay && state.role !== 'hq';
    const snap = isReplay ? opts.snapshot : null;
    const selectedHex = (opts && opts.selectedHex) || null;
    const hqReachable = (opts && opts.hqReachable) || [];
    const showHqMoveHighlights = Boolean(opts && opts.showHqMoveHighlights);
    const pendingHqHex = (opts && opts.pendingHqHex) || null;
    const flReachable = (opts && opts.flReachable) || [];
    const flDiscretionSet = (opts && opts.flDiscretionSet) || new Set();
    const showTacticalOverlay = Boolean(opts && opts.showTacticalOverlay);
    const weather = isReplay ? snap.weather : state.truth.weather;
    const isDusk = isReplay ? Boolean(snap.isDusk) : Boolean(state.truth.isDusk);
    const forwardDepots = isReplay
      ? (snap.forwardDepots || {})
      : isFrontline
        ? (state.frontline.knownForwardDepots || {})
        : (state.playerMap.knownForwardDepots || {});
    const hexR = Hex.getRadius();
    const isLargeMap = hexR <= 42;

    // 背景
    ctx.fillStyle = isReplay ? '#111a24' : '#1b222c';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // 視界範囲セット（本営盤＝移動本営の直視範囲、前線陣幕盤＝担当翼の視界範囲）
    const directSightSet = new Set();
    if (!isReplay) {
      if (isFrontline) {
        const myUnits = (state.frontline && state.frontline.units) || [];
        for (const id of Object.keys(Data.HEX_MAP)) {
          if (myUnits.some((u) => u.strength > 0 && Combat.canUnitSpot(u, id, weather, isDusk))) {
            directSightSet.add(id);
          }
        }
      } else {
        const hq = state.playerMap.units.RED_HQ;
        if (hq && hq.strength > 0) {
          const vis = Combat.getEffectiveVision(
            state.truth.redUnits.find((u) => u.id === 'RED_HQ') || { vision: 2 },
            weather,
            isDusk
          );
          for (const id of Object.keys(Data.HEX_MAP)) {
            if (Hex.distance(hq.hex, id) <= vis) directSightSet.add(id);
          }
        }
      }
    }

    // 既知の築城済みヘックス（地形補正表示用・ダブルブラインド厳守）
    const entrenchedHexSet = new Set();
    if (isReplay) {
      for (const u of [...(snap.redUnits || []), ...(snap.whiteUnits || [])]) {
        if (u.strength > 0 && u.entrenched) entrenchedHexSet.add(u.hex);
      }
    } else if (isFrontline) {
      for (const u of [...(state.frontline.units || []), ...(state.frontline.enemies || [])]) {
        if (u.entrenched) entrenchedHexSet.add(u.hex);
      }
    } else {
      for (const u of [...Object.values(state.playerMap.units || {}), ...Object.values(state.playerMap.enemies || {})]) {
        if (u.entrenched) entrenchedHexSet.add(u.hex);
      }
    }

    const reachableSet = new Set(hqReachable.filter((r) => !r.isEnemyHex).map((r) => r.hex));
    const flReachSet = new Set(flReachable.filter((r) => !r.isEnemyHex).map((r) => r.hex));

    // 1. ヘックス地形描画
    for (const cell of Object.values(Data.HEX_MAP)) {
      const pt = Hex.toPixel(cell.id);
      drawHexPath(ctx, pt.x, pt.y, hexR - 1.5);

      ctx.fillStyle = cell.color;
      ctx.fill();

      // 戦場の霧ベール（前線モードは視界外がより濃く、孤独な陣幕を表現）
      if (!isReplay && !directSightSet.has(cell.id)) {
        ctx.fillStyle = isFrontline ? 'rgba(12, 18, 28, 0.58)' : 'rgba(20, 28, 40, 0.24)';
        ctx.fill();
      }

      // 移動本営の到達可能ハイライト（本営モード＆移動ON時）
      if (!isReplay && !isFrontline && showHqMoveHighlights && reachableSet.has(cell.id) && cell.id !== (state.playerMap.units.RED_HQ || {}).hex) {
        ctx.fillStyle = 'rgba(46, 160, 67, 0.25)';
        ctx.fill();
      }
      // 前線モード：選択部隊の到達可能マスを「青枠＝裁量権内（命令遵守）」「オレンジ枠＝独断専行」で色分け表示
      if (isFrontline && state.phase === 'battle' && flReachSet.has(cell.id)) {
        const inDiscretion = flDiscretionSet.has(cell.id);
        ctx.fillStyle = inDiscretion ? 'rgba(59, 130, 246, 0.28)' : 'rgba(249, 115, 22, 0.28)';
        ctx.fill();
      }

      // 枠線（前進兵站所の所有陣営も反映）
      const fOwner = cell.isForwardDepot ? forwardDepots[cell.id] : null;
      ctx.lineWidth = cell.keyPoint || fOwner ? 2.2 : 1;
      ctx.strokeStyle =
        cell.id === selectedHex
          ? '#f6c343'
          : cell.id === pendingHqHex
            ? '#38d39f'
            : cell.ownerDepot === 'red' || fOwner === 'red'
              ? '#c83e37'
              : cell.ownerDepot === 'white' || fOwner === 'white'
                ? '#3b73b9'
                : 'rgba(30, 38, 50, 0.45)';
      ctx.stroke();

      // 街道・橋・高台・林の簡易シンボル＆座標（66ヘックス時も視認しやすい最小フォント確保）
      const idOffY = isLargeMap ? -19 : -26;
      const lblOffY = isLargeMap ? 26 : 33;
      ctx.fillStyle = cell.impassable ? '#ffffff' : '#2a313b';
      ctx.font = isLargeMap ? 'bold 10px sans-serif' : 'bold 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cell.id, pt.x, pt.y + idOffY);

      ctx.font = isLargeMap ? '9.5px sans-serif' : '10px sans-serif';
      ctx.fillStyle = cell.impassable ? '#eaf4fb' : '#3d4552';
      const displayLbl = cell.shortLabel || cell.label;
      const maxChars = isLargeMap ? 4 : 5;
      const shortLabel = displayLbl.length > maxChars ? displayLbl.slice(0, maxChars) : displayLbl;
      ctx.fillText(shortLabel, pt.x, pt.y + lblOffY);

      // 要衝シンボル（tacticalOverlay ON時でも紅輜重・中継所・▲高台・═橋═を常に維持）
      if (cell.isDepot) {
        ctx.font = isLargeMap ? 'bold 9.5px sans-serif' : 'bold 11px sans-serif';
        ctx.fillStyle = cell.ownerDepot === 'red' ? '#a61e1e' : '#1e4fa6';
        ctx.fillText(cell.ownerDepot === 'red' ? '紅輜重' : '白輜重', pt.x, pt.y + (isLargeMap ? -10 : -14));
      } else if (cell.isForwardDepot) {
        ctx.font = isLargeMap ? 'bold 9px sans-serif' : 'bold 10px sans-serif';
        ctx.fillStyle = fOwner === 'red' ? '#b91c1c' : fOwner === 'white' ? '#1d4ed8' : '#78350f';
        ctx.fillText(fOwner === 'red' ? '⚑紅中継' : fOwner === 'white' ? '⚑白中継' : '中継所', pt.x, pt.y + (isLargeMap ? -10 : -14));
      } else if (cell.highGround) {
        ctx.font = isLargeMap ? '9px sans-serif' : '10px sans-serif';
        ctx.fillStyle = '#6b4f1d';
        ctx.fillText('▲高台', pt.x, pt.y + (isLargeMap ? -10 : -14));
      } else if (cell.isBridge) {
        ctx.font = isLargeMap ? '9px sans-serif' : '10px sans-serif';
        ctx.fillStyle = '#5e4418';
        ctx.fillText('═橋═', pt.x, pt.y + (isLargeMap ? -10 : -14));
      }

      if (showTacticalOverlay && !cell.impassable) {
        // 戦術六角オーバーレイ（防御補正＋野戦築城＋移動コスト＋砲兵不可＋林隠蔽）
        const tags = [];
        const hasEntrench = entrenchedHexSet.has(cell.id);
        const totalDef = (cell.defenseBonus || 0) + (hasEntrench ? 10 : 0);
        if (hasEntrench) tags.push(`築防+${totalDef}`);
        else if (cell.defenseBonus > 0) tags.push(`防+${cell.defenseBonus}`);
        if (cell.moveCost > 1) tags.push(`移${cell.moveCost}`);
        if (!cell.artilleryAllowed) tags.push('砲×');
        if (cell.hidesUnit) tags.push('隠');
        if (tags.length) {
          const boxW = isLargeMap ? 50 : 58;
          const boxY = isLargeMap ? pt.y + 8 : pt.y + 12;
          ctx.fillStyle = hasEntrench ? 'rgba(20, 83, 45, 0.86)' : 'rgba(15, 23, 42, 0.78)';
          ctx.fillRect(pt.x - boxW / 2, boxY, boxW, 12.5);
          ctx.fillStyle = hasEntrench ? '#86efac' : '#fde68a';
          ctx.font = 'bold 8.5px sans-serif';
          ctx.fillText(tags.join(' '), pt.x, boxY + 9.5);
        }
      }
    }

    // 2. 連絡線（LoC）ライン描画
    const drawLocLine = (path, ok, color) => {
      if (!path || path.length < 2) return;
      ctx.save();
      ctx.beginPath();
      path.forEach((hid, idx) => {
        const pt = Hex.toPixel(hid);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.strokeStyle = ok ? color : 'rgba(235, 64, 52, 0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash(ok ? [6, 5] : [3, 4]);
      ctx.stroke();
      ctx.restore();
    };

    if (isReplay) {
      drawLocLine(snap.locRight, snap.locRightOk, 'rgba(240, 140, 40, 0.7)');
      drawLocLine(snap.locLeft, snap.locLeftOk, 'rgba(70, 175, 110, 0.7)');
      // 伝令討死✕マーカー
      for (const tg of snap.telegramEvents || []) {
        if (tg.status === 'intercepted' && tg.path && tg.path.length) {
          const midHex = tg.path[Math.floor(tg.path.length / 2)];
          const pt = Hex.toPixel(midHex);
          ctx.fillStyle = '#ff3b30';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('✕伝令討死', pt.x, pt.y - 4);
        }
      }
    } else if (!isFrontline) {
      // 本営盤モードでは黒木の推定連絡線（既知の敵のみ考慮）を描画（ダブルブラインド厳守）
      const rEst = state.playerMap.wingEst && state.playerMap.wingEst.right;
      const lEst = state.playerMap.wingEst && state.playerMap.wingEst.left;
      if (rEst && rEst.estConnected && rEst.estPath) {
        drawLocLine(rEst.estPath, true, 'rgba(240, 140, 40, 0.5)');
      }
      if (lEst && lEst.estConnected && lEst.estPath) {
        drawLocLine(lEst.estPath, true, 'rgba(70, 175, 110, 0.5)');
      }
    }

    // 3. 移動矢印（本営モード＝親征矢印、前線モード＝命令遵守の推奨矢印 or 独断専行の指定矢印）
    if (!isReplay && !isFrontline && pendingHqHex && state.playerMap.units.RED_HQ) {
      const fromPt = Hex.toPixel(state.playerMap.units.RED_HQ.hex);
      const toPt = Hex.toPixel(pendingHqHex);
      ctx.save();
      ctx.strokeStyle = '#38d39f';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(fromPt.x, fromPt.y);
      ctx.lineTo(toPt.x, toPt.y);
      ctx.stroke();
      ctx.fillStyle = '#38d39f';
      ctx.beginPath();
      ctx.arc(toPt.x, toPt.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (isFrontline && state.phase === 'battle') {
      for (const u of state.frontline.units || []) {
        if (!u || u.strength <= 0) continue;
        const recDest = (state.frontline.recommendedMoves && state.frontline.recommendedMoves[u.id]) || u.hex;
        const chosen = (state.pending.unitMoves && state.pending.unitMoves[u.id]) || recDest;
        if (!chosen || chosen === u.hex) continue;
        const isAutoDest = !window.Senbatsu.State.isWithinOrderDiscretion(state, u, chosen);
        const fromPt = Hex.toPixel(u.hex);
        const toPt = Hex.toPixel(chosen);
        ctx.save();
        ctx.strokeStyle = isAutoDest ? '#f97316' : '#60a5fa';
        ctx.lineWidth = 3;
        if (!isAutoDest) ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(fromPt.x, fromPt.y);
        ctx.lineTo(toPt.x, toPt.y);
        ctx.stroke();
        ctx.fillStyle = isAutoDest ? '#f97316' : '#60a5fa';
        ctx.beginPath();
        ctx.arc(toPt.x, toPt.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 4. 自律小荷駄隊コマの描画
    const convoysToDraw = isReplay
      ? snap.convoys.filter((c) => c.status === 'outbound' || c.status === 'returning')
      : isFrontline
        ? state.frontline.convoys || []
        : state.playerMap.convoys.filter((c) => c.status === 'outbound' || c.status === 'returning' || c.status === 'overdue');

    for (const c of convoysToDraw) {
      const pt = Hex.toPixel(c.hex);
      ctx.save();
      ctx.globalAlpha = !isReplay && c.status === 'overdue' ? 0.5 : isReplay ? 0.95 : 0.78;
      ctx.fillStyle = c.side === 'white' ? '#4a7ec7' : '#d9822b';
      ctx.beginPath();
      ctx.arc(pt.x + 22, pt.y + 16, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(c.status === 'overdue' ? '？' : '荷', pt.x + 22, pt.y + 20);
      ctx.restore();
    }

    // リプレイ時：小荷駄襲撃の爆発マーカー
    if (isReplay && snap.convoyAmbush && snap.convoyAmbush.length) {
      for (const amb of snap.convoyAmbush) {
        const pt = Hex.toPixel(amb.hex);
        ctx.fillStyle = '#ff5722';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('💥小荷駄襲撃!', pt.x, pt.y - 28);
      }
    }

    // 5. 戦闘部隊コマの描画
    const unitsList = [];
    if (isReplay) {
      for (const u of snap.redUnits) if (u.strength > 0) unitsList.push({ ...u, stale: 0 });
      for (const u of snap.whiteUnits) if (u.strength > 0) unitsList.push({ ...u, stale: 0 });
    } else if (isFrontline) {
      for (const u of state.frontline.units || []) if (u.strength > 0) unitsList.push({ ...u, side: 'red', stale: 0 });
      for (const a of state.frontline.visibleOtherAllies || []) if (a.strength > 0) unitsList.push({ ...a, side: 'red', stale: 0, isOtherAlly: true });
      for (const e of state.frontline.enemies || []) unitsList.push({ ...e, side: 'white', stale: 0, isEnemyEst: true });
    } else {
      for (const u of Object.values(state.playerMap.units)) {
        if (u.strength > 0) unitsList.push({ ...u, side: 'red', stale: state.turn - (u.reportedTurn || 0) });
      }
      for (const e of Object.values(state.playerMap.enemies)) {
        unitsList.push({ ...e, side: 'white', stale: state.turn - (e.reportedTurn || 0), isEnemyEst: true });
      }
    }

    const byHex = {};
    for (const u of unitsList) {
      if (!byHex[u.hex]) byHex[u.hex] = [];
      byHex[u.hex].push(u);
    }

    for (const [hexId, list] of Object.entries(byHex)) {
      const basePt = Hex.toPixel(hexId);
      list.forEach((u, idx) => {
        const offX = list.length > 1 ? (idx === 0 ? -15 : 15) : 0;
        const offY = list.length > 1 ? (idx === 0 ? -4 : 6) : 0;
        const cx = basePt.x + offX;
        const cy = basePt.y + offY;

        ctx.save();
        if (u.stale >= 2) ctx.globalAlpha = 0.62;

        // 駒の本体（和風将棋駒寄りの角丸バッジ・66ヘックス時は微縮小）
        const w = isLargeMap ? 38 : 44;
        const h = isLargeMap ? 24 : 28;
        ctx.fillStyle = u.side === 'red' ? (u.isHQ ? '#8f1d1d' : '#c6362c') : (u.isHQ ? '#1c3e70' : '#2f65ad');
        ctx.beginPath();
        ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 5);
        ctx.fill();

        ctx.lineWidth = u.isHQ ? 2.2 : 1.4;
        ctx.strokeStyle = u.isHQ ? '#f8d26a' : '#f4f0e6';
        ctx.stroke();

        // 部隊略称＋アイコン
        ctx.fillStyle = '#ffffff';
        ctx.font = isLargeMap ? 'bold 9.5px sans-serif' : 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${unitIcon(u.unitType)}${u.short}`, cx, cy + 1);

        // 兵力バーまたは推定ラベル
        if (!u.isEnemyEst) {
          const ratio = Utils.clamp(u.strength / Math.max(1, u.maxStrength || 200), 0, 1);
          const barW = w - 10;
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fillRect(cx - barW / 2, cy + 5, barW, 4);
          ctx.fillStyle = ratio > 0.5 ? '#5ce082' : ratio > 0.25 ? '#f5c542' : '#ff5a52';
          ctx.fillRect(cx - barW / 2, cy + 5, barW * ratio, 4);
        } else {
          ctx.fillStyle = '#dbeaff';
          ctx.font = '8.5px sans-serif';
          ctx.fillText(u.strengthApprox || '?', cx, cy + 10);
        }

        // 野戦築城バッジ（防御+10）
        if (u.entrenched) {
          ctx.fillStyle = '#15803d';
          ctx.fillRect(cx + w / 2 - 11, cy - h / 2 - 4, 13, 11);
          ctx.fillStyle = '#dcfce7';
          ctx.font = 'bold 8.5px sans-serif';
          ctx.fillText('築', cx + w / 2 - 4.5, cy - h / 2 + 4.5);
        }

        // 報告遅延バッジ（1刻以上古い情報）
        if (!isReplay && u.stale >= 1) {
          ctx.fillStyle = '#ffd166';
          ctx.font = 'bold 9px sans-serif';
          ctx.fillText(`${u.stale}刻前`, cx, cy - h / 2 - 3);
        }
        ctx.restore();
      });
    }

    // 6. 天候エフェクト（濃霧・豪雨・強風）＋ 終盤「薄暮」夕闇ベール
    if (isDusk) {
      const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      grad.addColorStop(0, 'rgba(30, 27, 75, 0.22)');
      grad.addColorStop(1, 'rgba(124, 45, 18, 0.18)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }
    if (weather === 'fog') {
      ctx.fillStyle = 'rgba(220, 230, 238, 0.22)';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    } else if (weather === 'rain') {
      ctx.save();
      ctx.strokeStyle = 'rgba(170, 210, 255, 0.35)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 65; i++) {
        const x = (i * 37) % LOGICAL_W;
        const y = (i * 53) % LOGICAL_H;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 10, y + 24);
        ctx.stroke();
      }
      ctx.restore();
    } else if (weather === 'wind') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 248, 220, 0.28)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 14; i++) {
        const y = 30 + i * 36;
        ctx.beginPath();
        ctx.moveTo(20, y);
        ctx.quadraticCurveTo(LOGICAL_W / 2, y - 10, LOGICAL_W - 20, y + 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. 左上ウォーターマーク（本営盤 vs 前線陣幕盤 vs 中央電子沙盤）
    ctx.fillStyle = isReplay ? 'rgba(220, 38, 38, 0.88)' : isFrontline ? 'rgba(194, 65, 12, 0.88)' : 'rgba(18, 25, 34, 0.82)';
    ctx.fillRect(12, 10, isReplay ? 245 : isFrontline ? 295 : 258, 24);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11.5px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      isReplay
        ? '● 中央電子沙盤（放送中継・神の視点）'
        : isFrontline
          ? `前線陣幕盤（${state.role === 'right' ? '右翼' : '左翼'}の局所視界のみ・他隔室非公開）`
          : '本営盤（移動本営周囲のみ直視・遅延あり）',
      20,
      26
    );
  }

  return {
    LOGICAL_W,
    LOGICAL_H,
    drawBoard
  };
})();
