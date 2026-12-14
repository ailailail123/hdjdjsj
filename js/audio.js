(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  let ctx = null;

  function ensureCtx() {
    if (G.state && G.state.muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function tone(freqStart, freqEnd, duration, type, gainVal) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(gainVal || 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  G.Audio = {
    unlock: function () {
      ensureCtx();
    },
    slash: function (combo) {
      const base = 320 + (combo || 0) * 85;
      tone(base, 110, 0.14, 'sawtooth', 0.1);
    },
    hit: function () {
      tone(180, 65, 0.12, 'triangle', 0.16);
    },
    dash: function () {
      tone(520, 180, 0.16, 'sine', 0.09);
    },
    skill: function (idx) {
      if (idx === 0) tone(440, 880, 0.22, 'sine', 0.12);
      else if (idx === 1) tone(260, 620, 0.28, 'sawtooth', 0.12);
      else if (idx === 2) tone(330, 660, 0.35, 'triangle', 0.14);
      else tone(190, 920, 0.48, 'sawtooth', 0.15);
    },
    chest: function () {
      tone(523, 659, 0.15, 'triangle', 0.14);
      setTimeout(function () { tone(659, 784, 0.18, 'triangle', 0.14); }, 90);
      setTimeout(function () { tone(784, 1046, 0.3, 'sine', 0.16); }, 180);
    },
    levelUp: function () {
      [440, 554, 659, 880].forEach(function (f, i) {
        setTimeout(function () { tone(f, f * 1.05, 0.22, 'triangle', 0.14); }, i * 80);
      });
    },
    ui: function () {
      tone(620, 740, 0.06, 'sine', 0.06);
    }
  };
})();
