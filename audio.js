// ============================================================================
// audio.js — الهندسة الصوتية السينمائية المرعبة لقدرات ماكيما والقتال
// ============================================================================

export class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.distortionCurve = null;
  }

  // [ANTI-GLITCH] تفعيل الصوت بأمان مع أول لمسة على الآيباد والموبايل
  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.distortionCurve = this.makeDistortionCurve(45);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  makeDistortionCurve(amount = 40) {
    const nSamples = 44100;
    const curve = new Float32Array(nSamples);
    const deg = Math.PI / 180;
    for (let i = 0; i < nSamples; ++i) {
      const x = (i * 2) / nSamples - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  createNoiseBuffer(durationSec, decayPower = 0.35) {
    const len = Math.floor(this.ctx.sampleRate * durationSec);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * decayPower));
    }
    return buf;
  }

  // صوت السيف القرمزي (مع رنين فولاذي حاد وموجة طاقة في الضربة الثالثة)
  playSlash(comboStep = 1) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;

    // 1. صوت شق الهواء
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(0.22, 0.32);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650 + comboStep * 310, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.21);
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.21);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);

    // 2. رنين النصل المعدني
    const ring = this.ctx.createOscillator();
    const ringGain = this.ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(1850 + comboStep * 280, now);
    ring.frequency.exponentialRampToValueAtTime(920, now + 0.16);
    ringGain.gain.setValueAtTime(0.11, now);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    ring.connect(ringGain);
    ringGain.connect(this.ctx.destination);
    ring.start(now);
    ring.stop(now + 0.18);
  }

  // صوت إصابة العدو
  playHit(isCrit = false) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isCrit ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isCrit ? 580 : 340, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.18);

    gain.gain.setValueAtTime(isCrit ? 0.44 : 0.34, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  // 1. صوت (بانغ!) المرعب: فرقعة أصابع + انفجار فراغ زلزالي + موجة ضغط
  playBang() {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;

    // أ) فرقعة الإشارة الخاطفة (Finger Gun Snap)
    const snap = this.ctx.createOscillator();
    const snapGain = this.ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(2400, now);
    snap.frequency.exponentialRampToValueAtTime(280, now + 0.035);
    snapGain.gain.setValueAtTime(0.5, now);
    snapGain.gain.exponentialRampToValueAtTime(0.01, now + 0.04);
    snap.connect(snapGain);
    snapGain.connect(this.ctx.destination);
    snap.start(now);
    snap.stop(now + 0.045);

    // ب) هبوط زلزالي عميق (Sub-Bass Shock Drop)
    const sub = this.ctx.createOscillator();
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.distortionCurve;
    const subGain = this.ctx.createGain();

    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(175, now + 0.02);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.62);

    subGain.gain.setValueAtTime(0.68, now + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.008, now + 0.65);

    sub.connect(shaper);
    shaper.connect(subGain);
    subGain.connect(this.ctx.destination);
    sub.start(now + 0.02);
    sub.stop(now + 0.66);

    // ج) عصف اختراق جدار الصوت
    const blast = this.ctx.createBufferSource();
    blast.buffer = this.createNoiseBuffer(0.48, 0.25);
    const bFilter = this.ctx.createBiquadFilter();
    bFilter.type = 'bandpass';
    bFilter.frequency.setValueAtTime(1400, now + 0.02);
    bFilter.frequency.exponentialRampToValueAtTime(95, now + 0.46);
    bFilter.Q.value = 1.1;

    const bGain = this.ctx.createGain();
    bGain.gain.setValueAtTime(0.62, now + 0.02);
    bGain.gain.exponentialRampToValueAtTime(0.01, now + 0.48);

    blast.connect(bFilter);
    bFilter.connect(bGain);
    bGain.connect(this.ctx.destination);
    blast.start(now + 0.02);

    // د) طنين التوتر المعدني بعد الانفجار
    [440, 466.16].forEach((freq) => {
      const ring = this.ctx.createOscillator();
      const rGain = this.ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(freq, now + 0.04);
      rGain.gain.setValueAtTime(0.09, now + 0.04);
      rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      ring.connect(rGain);
      rGain.connect(this.ctx.destination);
      ring.start(now + 0.04);
      ring.stop(now + 0.56);
    });
  }

  // 2. صوت (سلاسل السيطرة): قعقعة سلاسل معدنية ثقيلة + همهمة مظلمة + امتصاص
  playChains() {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;

    // أ) همهمة شيطان السيطرة المنخفضة (Ominous Dark Drone)
    [55, 82.41].forEach((freq) => {
      const drone = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      drone.type = 'sawtooth';
      drone.frequency.setValueAtTime(freq, now);
      drone.frequency.linearRampToValueAtTime(freq * 1.12, now + 0.85);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(260, now);

      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.008, now + 0.9);

      drone.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      drone.start(now);
      drone.stop(now + 0.92);
    });

    // ب) قعقعة حلقات السلاسل المعدنية المتتالية أثناء اندفاعها
    for (let i = 0; i < 12; i++) {
      const t = now + i * 0.036;
      const clink = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      clink.type = i % 2 === 0 ? 'square' : 'triangle';
      const baseF = 1350 + (i % 4) * 420 + Math.random() * 250;
      clink.frequency.setValueAtTime(baseF, t);
      clink.frequency.exponentialRampToValueAtTime(baseF * 0.58, t + 0.09);

      cGain.gain.setValueAtTime(0.18, t);
      cGain.gain.exponentialRampToValueAtTime(0.005, t + 0.095);

      clink.connect(cGain);
      cGain.connect(this.ctx.destination);
      clink.start(t);
      clink.stop(t + 0.1);
    }
  }

  // 3. صوت (السحق السماوي): جرس طقوس مخيف + سحب جاذبية + ارتطام كارثي
  playCrush() {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;

    // أ) جرس الطقوس السماوية المشؤوم
    [880, 1318.5, 1760].forEach((freq, idx) => {
      const bell = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq, now);
      bGain.gain.setValueAtTime(0.14 / (idx + 1), now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      bell.connect(bGain);
      bGain.connect(this.ctx.destination);
      bell.start(now);
      bell.stop(now + 0.76);
    });

    // ب) ارتطام الجاذبية الساحق
    const slam = this.ctx.createOscillator();
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.distortionCurve;
    const sGain = this.ctx.createGain();

    slam.type = 'sine';
    slam.frequency.setValueAtTime(160, now + 0.12);
    slam.frequency.exponentialRampToValueAtTime(22, now + 0.92);

    sGain.gain.setValueAtTime(0.75, now + 0.12);
    sGain.gain.exponentialRampToValueAtTime(0.008, now + 0.95);

    slam.connect(shaper);
    shaper.connect(sGain);
    sGain.connect(this.ctx.destination);
    slam.start(now + 0.12);
    slam.stop(now + 0.96);

    // ج) رعد وتحطم الأرضية
    const thunder = this.ctx.createBufferSource();
    thunder.buffer = this.createNoiseBuffer(0.75, 0.28);
    const tFilter = this.ctx.createBiquadFilter();
    tFilter.type = 'lowpass';
    tFilter.frequency.setValueAtTime(420, now + 0.12);
    tFilter.frequency.exponentialRampToValueAtTime(75, now + 0.85);

    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.65, now + 0.12);
    tGain.gain.exponentialRampToValueAtTime(0.01, now + 0.86);

    thunder.connect(tFilter);
    tFilter.connect(tGain);
    tGain.connect(this.ctx.destination);
    thunder.start(now + 0.12);
  }

  playJump(isDouble = false) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const base = isDouble ? 360 : 210;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 2.1, now + 0.16);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.17);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playDash() {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.22);

    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.23);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playHurt() {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.16);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.17);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }
}
