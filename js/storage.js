// G2共通セーブ基盤（トーナメント永続化・schemaVersion検証・戦績帳＆名門校図鑑・マルチバース連動）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Storage = {
  KEY: 'senbatsu_save_v05',
  TOUR_KEY: 'senbatsu_tour_v05',
  META_KEY: 'senbatsu_meta_v2',
  MULTIVERSE_KEY: 'mor826_multiverse_v1',
  SCHEMA_VERSION: 5,

  validateSave(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.schemaVersion !== this.SCHEMA_VERSION) return false;
    if (typeof obj.turn !== 'number' || !obj.truth || !Array.isArray(obj.truth.redUnits)) return false;
    if (!obj.playerMap || !obj.playerMap.units || !obj.playerMap.wingEst) return false;
    if (!obj.role || !obj.frontline) return false;
    return true;
  },

  validateTournament(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.schemaVersion !== this.SCHEMA_VERSION) return false;
    if (!obj.rounds || !obj.rounds[1] || !obj.rounds[2] || !obj.rounds[3]) return false;
    if (!obj.prep || typeof obj.currentRound !== 'number') return false;
    return true;
  },

  save(state) {
    try {
      const payload = Object.assign({ schemaVersion: this.SCHEMA_VERSION }, state);
      localStorage.setItem(this.KEY, JSON.stringify(payload));
    } catch (e) {
      console.warn('オートセーブ失敗:', e);
    }
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return this.validateSave(parsed) ? parsed : null;
    } catch (_e) {
      return null;
    }
  },

  clear() {
    try {
      localStorage.removeItem(this.KEY);
    } catch (_e) {}
  },

  saveTournament(tour) {
    try {
      const payload = Object.assign({ schemaVersion: this.SCHEMA_VERSION }, tour);
      localStorage.setItem(this.TOUR_KEY, JSON.stringify(payload));
    } catch (e) {
      console.warn('トーナメント保存失敗:', e);
    }
  },

  loadTournament() {
    try {
      const raw = localStorage.getItem(this.TOUR_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return this.validateTournament(parsed) ? parsed : null;
    } catch (_e) {
      return null;
    }
  },

  clearTournament() {
    try {
      localStorage.removeItem(this.TOUR_KEY);
    } catch (_e) {}
  },

  exportJSON(state, tour) {
    const payload = {
      schemaVersion: this.SCHEMA_VERSION,
      gameState: state,
      tournament: tour || this.loadTournament()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `senbatsu-save-r${state.round || 1}-t${state.turn}.json`;
    a.click();
    URL.revokeObjectURL(url);
  },

  importJSON(jsonText) {
    const parsed = JSON.parse(jsonText);
    const gs = parsed && parsed.gameState ? parsed.gameState : parsed;
    if (!this.validateSave(gs)) {
      throw new Error('セーブデータの形式またはバージョンが一致しません。');
    }
    this.save(gs);
    if (parsed && parsed.tournament && this.validateTournament(parsed.tournament)) {
      this.saveTournament(parsed.tournament);
    }
    return gs;
  },

  loadMeta() {
    const def = {
      played: 0,
      wins: 0,
      honorableResigns: 0,
      bestEval: 50,
      championships: 0,
      perfectChampionships: 0,
      roleWins: { hq: 0, right: 0, left: 0 },
      roleChamps: { hq: 0, right: 0, left: 0 },
      schoolRecords: {}
    };
    try {
      const raw = localStorage.getItem(this.META_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      return Object.assign(def, parsed, {
        roleWins: Object.assign({ hq: 0, right: 0, left: 0 }, parsed.roleWins || {}),
        roleChamps: Object.assign({ hq: 0, right: 0, left: 0 }, parsed.roleChamps || {}),
        schoolRecords: Object.assign({}, parsed.schoolRecords || {})
      });
    } catch (_e) {
      return def;
    }
  },

  recordResult(resultType, evalScore, extra) {
    const meta = this.loadMeta();
    const isWin =
      resultType === 'WIN_DEPOT' ||
      resultType === 'WIN_HQ' ||
      resultType === 'WIN_POINTS' ||
      resultType === 'WIN_ROUT';
    meta.played += 1;
    if (isWin) meta.wins += 1;
    if (resultType === 'RESIGN_HONOR') meta.honorableResigns += 1;
    if (typeof evalScore === 'number' && evalScore > meta.bestEval) meta.bestEval = evalScore;

    const ex = extra || {};
    if (isWin && ex.role && meta.roleWins[ex.role] !== undefined) {
      meta.roleWins[ex.role] += 1;
    }
    if (ex.schoolId) {
      const rec = meta.schoolRecords[ex.schoolId] || { played: 0, wins: 0 };
      rec.played += 1;
      if (isWin) rec.wins += 1;
      meta.schoolRecords[ex.schoolId] = rec;
    }
    if (ex.isChampion) {
      meta.championships += 1;
      if (ex.isPerfect) meta.perfectChampionships += 1;
      if (ex.role && meta.roleChamps[ex.role] !== undefined) {
        meta.roleChamps[ex.role] += 1;
      }
    }

    try {
      localStorage.setItem(this.META_KEY, JSON.stringify(meta));
    } catch (_e) {}

    // 同一オリジン・マルチバース連動キーへ記録
    try {
      const raw = localStorage.getItem(this.MULTIVERSE_KEY);
      const st = raw ? JSON.parse(raw) : {};
      st.senbatsu = Object.assign({ cleared: false, won: false, champion: false }, st.senbatsu, {
        cleared: true,
        won: Boolean((st.senbatsu && st.senbatsu.won) || isWin),
        champion: Boolean((st.senbatsu && st.senbatsu.champion) || ex.isChampion),
        updatedAt: Date.now()
      });
      localStorage.setItem(this.MULTIVERSE_KEY, JSON.stringify(st));
    } catch (_e) {}
  }
};
