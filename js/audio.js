// G2共通オーディオ基盤（DynamicsCompressor＋BGM専用バス＋防音隔室SE＋放送リプレイBGM＋永続設定）
window.Senbatsu = window.Senbatsu || {};

window.Senbatsu.Audio = (function () {
  const PREF_KEY = 'senbatsu_audio_pref_v2';
  let ctx = null;
  let masterGain = null;
  let bgmBus = null;
  let enabled = true;
  let bgmEnabled = true;
  let seEnabled = true;
  let volume = 0.78;
  let bgmTimer = null;
  let bgmStep = 0;

  function initPrefs() {
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (typeof p.enabled === 'boolean') enabled = p.enabled;
        if (typeof p.bgmEnabled === 'boolean') bgmEnabled = p.bgmEnabled;
        if (typeof p.seEnabled === 'boolean') seEnabled = p.seEnabled;
        if (typeof p.volume === 'number') volume = Math.max(0, Math.min(1, p.volume));
      }
    } catch (_e) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ enabled, bgmEnabled, seEnabled, volume }));
    } catch (_e) {}
  }

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;

      masterGain = ctx.createGain();
      masterGain.gain.value = volume;
      masterGain.connect(comp);
      comp.connect(ctx.destination);

      // 放送リプレイ用BGM専用バス（ローパス＋軽やかな残響）
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2100;
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.22;
      const fb = ctx.createGain();
      fb.gain.value = 0.2;
      const bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.25;

      filter.connect(bgmGain);
      filter.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(bgmGain);
      bgmGain.connect(masterGain);
      bgmBus = filter;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, dur = 0.1, type = 'sine', gainVal = 0.08, delay = 0, useBgmBus = false) {
    if (!useBgmBus && !seEnabled) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(g);
    g.connect(useBgmBus && bgmBus ? bgmBus : masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  // 地方放送・武芸祭特番リプレイ専用：爽やかなメジャーペンタトニック（青春スポーツ中継風）
  function startReplayBgm() {
    if (!enabled || !bgmEnabled || bgmTimer) return;
    // Cメジャーペンタ（C D E G A C5 D5 E5）
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
    const melody = [5, 4, 3, 5, 6, 5, 4, 3, 2, 3, 5, 4, 3, 2, 0, 3];
    const bass = [0, 0, 3, 3, 4, 4, 3, 3];
    const playStep = () => {
      if (!enabled || !bgmEnabled) return;
      const mIdx = melody[bgmStep % melody.length];
      playTone(scale[mIdx], 0.34, 'triangle', 0.042, 0, true);
      if (bgmStep % 2 === 0) {
        const bIdx = bass[Math.floor(bgmStep / 2) % bass.length];
        playTone(scale[bIdx] * 0.5, 0.58, 'sine', 0.05, 0, true);
      }
      bgmStep = (bgmStep + 1) % 16;
    };
    playStep();
    bgmTimer = setInterval(playStep, 390);
  }

  function stopReplayBgm() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  initPrefs();

  return {
    isEnabled() {
      return enabled;
    },
    getPrefs() {
      return { enabled, bgmEnabled, seEnabled, volume };
    },
    setBgmEnabled(val) {
      bgmEnabled = Boolean(val);
      if (!bgmEnabled) stopReplayBgm();
      savePrefs();
    },
    setSeEnabled(val) {
      seEnabled = Boolean(val);
      savePrefs();
    },
    setVolume(val) {
      volume = Math.max(0, Math.min(1, Number(val)));
      if (masterGain && ctx) {
        masterGain.gain.setValueAtTime(volume, ctx.currentTime);
      }
      savePrefs();
    },
    toggle() {
      enabled = !enabled;
      if (!enabled) stopReplayBgm();
      savePrefs();
      return enabled;
    },
    startReplayBgm,
    stopReplayBgm,
    playClick() {
      playTone(540, 0.045, 'triangle', 0.06, 0);
    },
    playTelegram() {
      playTone(780, 0.055, 'square', 0.045, 0);
      playTone(980, 0.065, 'square', 0.045, 0.07);
      playTone(780, 0.08, 'square', 0.04, 0.15);
    },
    playTurnTick() {
      playTone(320, 0.07, 'triangle', 0.08, 0);
      playTone(440, 0.12, 'triangle', 0.07, 0.09);
    },
    playFlare() {
      playTone(130, 0.35, 'sawtooth', 0.12, 0);
      playTone(620, 0.28, 'triangle', 0.09, 0.12);
    },
    playAlert() {
      playTone(420, 0.12, 'sawtooth', 0.07, 0);
      playTone(310, 0.18, 'sawtooth', 0.07, 0.14);
    },
    playWeatherCard() {
      playTone(260, 0.14, 'triangle', 0.09, 0);
      playTone(392, 0.22, 'triangle', 0.09, 0.1);
      playTone(523, 0.3, 'sine', 0.08, 0.22);
    },
    playFanClose() {
      playTone(293.66, 0.25, 'triangle', 0.09, 0);
      playTone(220, 0.45, 'sine', 0.08, 0.18);
    },
    playBroadcastJingle() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => playTone(f, 0.24, 'triangle', 0.08, i * 0.11));
    }
  };
})();
