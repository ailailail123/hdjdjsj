// ============================================================================
// controls.js — نظام الأزرار والجويستيك المتجاوب (جوال / آيباد — طولي / عرضي)
// ============================================================================
import * as THREE from 'three';

const ICONS = {
  sword: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/><path d="M9.5 14.5L4 20"/><path d="M3 19l2 2"/></svg>`,
  bang: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8" stroke-dasharray="3 3"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/></svg>`,
  chains: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  crush: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 3a9 9 0 0 1 9 9"/><path d="M12 21a9 9 0 0 1-9-9"/><path d="M7 7l10 10M17 7L7 17" opacity="0.55"/></svg>`,
  jump: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M17 11l-5-5-5 5"/><path d="M17 18l-5-5-5 5"/></svg>`,
  dash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/><path d="M2 8h5M2 16h5" opacity="0.65"/></svg>`,
  transform: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c2.5 3.5 5 6 5 10a5 5 0 0 1-10 0c0-2 1-4 2.5-5.5C9.5 9 11 10 12 10c0-3-1-5.5 0-8z"/></svg>`,
  fly: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/><path d="M4 19h16" opacity="0.6"/></svg>`,
  coat: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3l4 3 4-3 4 3-2 6v9H6v-9L4 6l4-3z"/><path d="M12 6v15"/></svg>`,
  preset: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>`,
  soundOn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`,
  perf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`
};

export class GameControlsUI {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.joy = { x: 0, y: 0 };
    this.keys = {};
    this.camYaw = 0;
    this.camPitch = 0.34;
    this.camDist = 5.4;

    this._joyPointerId = null;
    this._camPointerId = null;
    this._lastCamX = 0;
    this._lastCamY = 0;
    this._moveVec = { moveX: 0, moveZ: 0, magnitude: 0 };

    this.injectStyles();
    this.buildDOM();
    this.bindEvents();
  }

  injectStyles() {
    if (document.getElementById('game-controls-styles')) return;
    const style = document.createElement('style');
    style.id = 'game-controls-styles';
    style.textContent = `
      .hud-top {
        position: fixed;
        top: max(10px, env(safe-area-inset-top));
        left: max(12px, env(safe-area-inset-left));
        right: max(12px, env(safe-area-inset-right));
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 10px;
        pointer-events: none;
        z-index: 30;
      }

      .status-card {
        background: rgba(15, 11, 26, 0.86);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        border: 1px solid rgba(244, 63, 94, 0.45);
        border-radius: 14px;
        padding: 9px 12px;
        width: clamp(200px, 28vw, 275px);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        flex-shrink: 0;
      }
      .status-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 6px;
        font-size: clamp(11.5px, 1.4vw, 13px);
        font-weight: 800;
        color: #fda4af;
        margin-bottom: 6px;
        white-space: nowrap;
      }
      .status-head span:first-child {
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .meter {
        width: 100%;
        height: 7px;
        background: rgba(255, 255, 255, 0.14);
        border-radius: 99px;
        overflow: hidden;
        margin-bottom: 5px;
      }
      .meter-hp {
        width: 100%;
        height: 100%;
        background: linear-gradient(90deg, #e11d48, #fb7185);
        transition: width 0.1s linear;
      }
      .meter-en {
        width: 100%;
        height: 100%;
        background: linear-gradient(90deg, #d97706, #facc15);
        transition: width 0.1s linear;
      }
      .status-meta {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 6px;
        font-size: 10.5px;
        color: #cbd5e1;
      }
      #stage-badge {
        color: #facc15;
        font-weight: 700;
      }

      .toolbar {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        align-items: center;
        gap: 6px;
        pointer-events: auto;
        max-width: 66vw;
      }
      .tool-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        background: rgba(18, 13, 30, 0.88);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        border: 1px solid rgba(255, 255, 255, 0.22);
        color: #f8fafc;
        padding: 6px 10px;
        border-radius: 10px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        touch-action: manipulation;
        transition: transform 0.08s ease, border-color 0.15s ease, background 0.15s ease;
      }
      .tool-btn svg {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
      }
      .tool-btn:active {
        transform: scale(0.93);
      }
      .tool-btn.active {
        border-color: #facc15;
        background: rgba(190, 24, 93, 0.82);
        color: #fef08a;
        box-shadow: 0 0 12px rgba(244, 63, 94, 0.45);
      }
      #fps-pill {
        background: rgba(6, 78, 59, 0.92);
        border: 1px solid #34d399;
        color: #a7f3d0;
        padding: 6px 9px;
        border-radius: 10px;
        font-size: 11px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
      }

      /* الجويستيك الأيسر */
      #joy-zone {
        position: fixed;
        bottom: max(20px, env(safe-area-inset-bottom));
        left: max(20px, env(safe-area-inset-left));
        width: clamp(114px, 16vmin, 146px);
        height: clamp(114px, 16vmin, 146px);
        border-radius: 50%;
        background: radial-gradient(circle, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.14) 100%);
        border: 2px solid rgba(255, 255, 255, 0.28);
        box-shadow: inset 0 0 18px rgba(0, 0, 0, 0.45), 0 6px 20px rgba(0, 0, 0, 0.35);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 35;
        touch-action: none;
      }
      .joy-dir {
        position: absolute;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.35);
        pointer-events: none;
      }
      .joy-dir.up { top: 10px; left: 50%; transform: translateX(-50%); }
      .joy-dir.down { bottom: 10px; left: 50%; transform: translateX(-50%); }
      .joy-dir.left { left: 10px; top: 50%; transform: translateY(-50%); }
      .joy-dir.right { right: 10px; top: 50%; transform: translateY(-50%); }

      #joy-knob {
        width: 42%;
        height: 42%;
        border-radius: 50%;
        background: radial-gradient(circle at 32% 30%, #fda4af, #e11d48 65%, #881337 100%);
        border: 2px solid rgba(255, 255, 255, 0.85);
        box-shadow: 0 4px 14px rgba(225, 29, 72, 0.65);
        pointer-events: none;
        will-change: transform;
      }

      /* مجموعة أزرار القتال والحركة اليمنى */
      .action-cluster {
        position: fixed;
        bottom: max(18px, env(safe-area-inset-bottom));
        right: max(18px, env(safe-area-inset-right));
        width: clamp(196px, 27vmin, 246px);
        height: clamp(196px, 27vmin, 246px);
        z-index: 35;
        pointer-events: none;
      }

      .skill-btn {
        position: absolute;
        border: 2px solid rgba(255, 255, 255, 0.32);
        background: rgba(18, 13, 32, 0.88);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        color: #fff;
        font-weight: 800;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        pointer-events: auto;
        touch-action: manipulation;
        cursor: pointer;
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.52);
        transition: transform 0.08s ease, opacity 0.15s ease, filter 0.15s ease;
      }
      .skill-btn svg {
        width: 44%;
        height: 44%;
        pointer-events: none;
      }
      .skill-btn small {
        font-size: clamp(8.5px, 1.15vmin, 10.5px);
        line-height: 1;
        letter-spacing: 0.2px;
        pointer-events: none;
      }
      .skill-btn:active {
        transform: scale(0.89);
      }
      .skill-btn.is-low-energy {
        opacity: 0.45;
        filter: grayscale(0.65);
      }

      /* 1. زر الضرب الرئيسي — شكل مثمّن/دائري مزدوج الحواف */
      #btn-atk {
        right: 0;
        bottom: 0;
        width: 37%;
        height: 37%;
        border-radius: 34% 50% 34% 50%;
        background: radial-gradient(circle at 30% 30%, #fb7185, #be123c 70%, #4c0519 100%);
        border: 2.5px solid #fecdd3;
        box-shadow: 0 0 20px rgba(225, 29, 72, 0.65), inset 0 0 10px rgba(255, 255, 255, 0.25);
      }

      /* 2. زر بانغ — حلقة تصويب ذهبية */
      #btn-bang {
        right: 43%;
        bottom: 2%;
        width: 26%;
        height: 26%;
        border-radius: 50%;
        background: radial-gradient(circle, rgba(120, 53, 15, 0.92), rgba(24, 16, 36, 0.92));
        border-color: #facc15;
        color: #fef08a;
      }

      /* 3. زر السلاسل — شكل معيّن مائل الحواف */
      #btn-chains {
        right: 38%;
        bottom: 35%;
        width: 26%;
        height: 26%;
        border-radius: 28%;
        background: radial-gradient(circle, rgba(136, 19, 55, 0.92), rgba(24, 16, 36, 0.92));
        border-color: #fb7185;
        color: #ffe4e6;
      }

      /* 4. زر السحق — شكل سداسي/درع بنفسجي */
      #btn-crush {
        right: 3%;
        bottom: 43%;
        width: 26%;
        height: 26%;
        border-radius: 42% 42% 24% 24%;
        background: radial-gradient(circle, rgba(88, 28, 135, 0.92), rgba(24, 16, 36, 0.92));
        border-color: #c084fc;
        color: #f3e8ff;
      }

      /* 5. زر القفز/الارتفاع — كبسولة سماوية */
      #btn-jump {
        right: 73%;
        bottom: 14%;
        width: 24%;
        height: 24%;
        border-radius: 50% 50% 36% 36%;
        background: radial-gradient(circle, rgba(6, 95, 70, 0.92), rgba(17, 24, 39, 0.92));
        border-color: #34d399;
        color: #d1fae5;
      }

      /* 6. زر الاندفاع — شكل انسيابي مائل */
      #btn-dash {
        right: 68%;
        bottom: 45%;
        width: 24%;
        height: 24%;
        border-radius: 50% 24% 50% 24%;
        background: radial-gradient(circle, rgba(3, 105, 161, 0.92), rgba(17, 24, 39, 0.92));
        border-color: #38bdf8;
        color: #e0f2fe;
      }

      /* تكيف الشاشة الطولية (جوال أو آيباد بالطول) */
      @media (orientation: portrait) {
        .hud-top {
          flex-direction: column;
          align-items: stretch;
          gap: 7px;
        }
        .status-card {
          width: 100%;
          max-width: 420px;
        }
        .toolbar {
          max-width: 100%;
          justify-content: flex-start;
        }
        .tool-btn {
          padding: 6px 8px;
          font-size: 10.5px;
        }
        #joy-zone {
          left: max(12px, env(safe-area-inset-left));
          bottom: max(18px, env(safe-area-inset-bottom));
          width: clamp(104px, 27vw, 136px);
          height: clamp(104px, 27vw, 136px);
        }
        .action-cluster {
          right: max(12px, env(safe-area-inset-right));
          bottom: max(16px, env(safe-area-inset-bottom));
          width: clamp(176px, 47vw, 232px);
          height: clamp(176px, 47vw, 232px);
        }
      }

      /* تكيف الشاشات الكبيرة (آيباد بالعرض) */
      @media (min-width: 768px) and (orientation: landscape) {
        #joy-zone {
          left: 30px;
          bottom: 28px;
          width: 142px;
          height: 142px;
        }
        .action-cluster {
          right: 30px;
          bottom: 26px;
          width: 238px;
          height: 238px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  buildDOM() {
    const hud = document.createElement('div');
    hud.className = 'hud-top';
    hud.innerHTML = `
      <div class="status-card">
        <div class="status-head">
          <span id="char-label">ماكيما — شيطان السيطرة</span>
          <span id="zone-badge" style="color:#facc15;font-size:11px;">طوكيو</span>
        </div>
        <div class="meter"><div class="meter-hp" id="hp-bar"></div></div>
        <div class="meter" style="height:5px;"><div class="meter-en" id="en-bar"></div></div>
        <div class="status-meta">
          <span>القضاء: <strong id="kills-badge">0</strong></span>
          <span id="stage-badge">الطور العادي</span>
          <span id="state-badge">IDLE</span>
        </div>
      </div>

      <div class="toolbar">
        <div id="fps-pill">60 FPS</div>
        <button class="tool-btn" id="btn-transform">${ICONS.transform}<span>تحول</span></button>
        <button class="tool-btn" id="btn-fly">${ICONS.fly}<span>طيران</span></button>
        <button class="tool-btn" id="btn-coat">${ICONS.coat}<span>المعطف</span></button>
        <button class="tool-btn" id="btn-preset">${ICONS.preset}<span>نمط</span></button>
        <button class="tool-btn active" id="btn-sound">${ICONS.soundOn}<span>الصوت</span></button>
        <button class="tool-btn active" id="btn-perf">${ICONS.perf}<span>60+ FPS</span></button>
      </div>
    `;
    document.body.appendChild(hud);

    const joyZone = document.createElement('div');
    joyZone.id = 'joy-zone';
    joyZone.innerHTML = `
      <span class="joy-dir up"></span>
      <span class="joy-dir down"></span>
      <span class="joy-dir left"></span>
      <span class="joy-dir right"></span>
      <div id="joy-knob"></div>
    `;
    document.body.appendChild(joyZone);

    const cluster = document.createElement('div');
    cluster.className = 'action-cluster';
    cluster.innerHTML = `
      <button class="skill-btn" id="btn-atk">${ICONS.sword}<small>ضرب</small></button>
      <button class="skill-btn" id="btn-bang">${ICONS.bang}<small>بانغ</small></button>
      <button class="skill-btn" id="btn-chains">${ICONS.chains}<small>سلاسل</small></button>
      <button class="skill-btn" id="btn-crush">${ICONS.crush}<small>سحق</small></button>
      <button class="skill-btn" id="btn-jump">${ICONS.jump}<small>قفز</small></button>
      <button class="skill-btn" id="btn-dash">${ICONS.dash}<small>اندفاع</small></button>
    `;
    document.body.appendChild(cluster);

    this.el = {
      joyZone,
      joyKnob: document.getElementById('joy-knob'),
      atk: document.getElementById('btn-atk'),
      bang: document.getElementById('btn-bang'),
      chains: document.getElementById('btn-chains'),
      crush: document.getElementById('btn-crush'),
      jump: document.getElementById('btn-jump'),
      dash: document.getElementById('btn-dash'),
      transform: document.getElementById('btn-transform'),
      fly: document.getElementById('btn-fly'),
      coat: document.getElementById('btn-coat'),
      preset: document.getElementById('btn-preset'),
      sound: document.getElementById('btn-sound'),
      perf: document.getElementById('btn-perf')
    };
  }

  updateJoyFromClient(clientX, clientY) {
    const rect = this.el.joyZone.getBoundingClientRect();
    const maxR = rect.width * 0.34;
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    this.el.joyKnob.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    this.joy.x = maxR > 0 ? dx / maxR : 0;
    this.joy.y = maxR > 0 ? dy / maxR : 0;
  }

  resetJoy() {
    this._joyPointerId = null;
    this.joy.x = 0;
    this.joy.y = 0;
    this.el.joyKnob.style.transform = 'translate3d(0, 0, 0)';
  }

  bindEvents() {
    // 1. الجويستيك عبر Pointer Capture
    const jz = this.el.joyZone;
    jz.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this._joyPointerId !== null) return;
      this._joyPointerId = e.pointerId;
      jz.setPointerCapture(e.pointerId);
      this.updateJoyFromClient(e.clientX, e.clientY);
    });
    jz.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._joyPointerId) return;
      e.preventDefault();
      this.updateJoyFromClient(e.clientX, e.clientY);
    });
    const endJoy = (e) => {
      if (e.pointerId === this._joyPointerId) this.resetJoy();
    };
    jz.addEventListener('pointerup', endJoy);
    jz.addEventListener('pointercancel', endJoy);

    // 2. تدوير الكاميرا بسحب الشاشة (متعدد اللمس مع الجويستيك والأزرار)
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this._camPointerId !== null) return;
      this._camPointerId = e.pointerId;
      this._lastCamX = e.clientX;
      this._lastCamY = e.clientY;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._camPointerId) return;
      const dx = e.clientX - this._lastCamX;
      const dy = e.clientY - this._lastCamY;
      this.camYaw -= dx * 0.0072;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0052, 0.08, 1.15);
      this._lastCamX = e.clientX;
      this._lastCamY = e.clientY;
    });
    const endCam = (e) => {
      if (e.pointerId === this._camPointerId) this._camPointerId = null;
    };
    this.canvas.addEventListener('pointerup', endCam);
    this.canvas.addEventListener('pointercancel', endCam);

    // 3. ربط أزرار المهارات بضغطة واحدة فورية بدون تكرار
    const bindAction = (btn, fn) => {
      if (!btn || !fn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      });
    };

    bindAction(this.el.atk, this.cb.onAttack);
    bindAction(this.el.bang, this.cb.onBang);
    bindAction(this.el.chains, this.cb.onChains);
    bindAction(this.el.crush, this.cb.onCrush);
    bindAction(this.el.jump, this.cb.onJump);
    bindAction(this.el.dash, this.cb.onDash);
    bindAction(this.el.transform, this.cb.onTransform);
    bindAction(this.el.fly, this.cb.onToggleFly);
    bindAction(this.el.coat, this.cb.onToggleCoat);
    bindAction(this.el.preset, this.cb.onCyclePreset);
    bindAction(this.el.sound, this.cb.onToggleSound);
    bindAction(this.el.perf, this.cb.onTogglePerf);

    // 4. اختصارات لوحة المفاتيح للآيباد مع كيبورد أو الكمبيوتر
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.repeat) return;
      if (e.code === 'Space') this.cb.onJump?.();
      if (e.code === 'ShiftLeft') this.cb.onDash?.();
      if (e.code === 'KeyJ') this.cb.onAttack?.();
      if (e.code === 'KeyK') this.cb.onBang?.();
      if (e.code === 'KeyL') this.cb.onChains?.();
      if (e.code === 'KeyU') this.cb.onCrush?.();
      if (e.code === 'KeyT') this.cb.onTransform?.();
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
  }

  // حساب متجه الحركة الصحيح بالنسبة لاتجاه الكاميرا:
  // للأمام (joy.y < 0 أو W) يبتعد عن الكاميرا، للخلف يقترب، يمين/يسار يطابق الشاشة
  getMovementWorldVector() {
    let forwardInput = -this.joy.y;
    let rightInput = this.joy.x;

    if (this.keys['KeyW'] || this.keys['ArrowUp']) forwardInput += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) forwardInput -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) rightInput += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) rightInput -= 1;

    const rawMag = Math.hypot(forwardInput, rightInput);
    if (rawMag < 0.05) {
      this._moveVec.moveX = 0;
      this._moveVec.moveZ = 0;
      this._moveVec.magnitude = 0;
      return this._moveVec;
    }

    const clampedMag = Math.min(1, rawMag);
    const fNorm = forwardInput / rawMag;
    const rNorm = rightInput / rawMag;

    // الكاميرا تقع خلف اللاعب بزاوية camYaw وتنظر باتجاه (+sin(camYaw), +cos(camYaw))
    const fwdX = Math.sin(this.camYaw);
    const fwdZ = Math.cos(this.camYaw);
    // متجه اليمين على الشاشة في نظام Three.js (forward × up)
    const rightX = -Math.cos(this.camYaw);
    const rightZ = Math.sin(this.camYaw);

    this._moveVec.moveX = (fwdX * fNorm + rightX * rNorm) * clampedMag;
    this._moveVec.moveZ = (fwdZ * fNorm + rightZ * rNorm) * clampedMag;
    this._moveVec.magnitude = clampedMag;
    return this._moveVec;
  }

  updateButtonStates({ energy, isFlying, isCoatOn, transformStage, isMuted, highPerf }) {
    this.el.bang.classList.toggle('is-low-energy', energy < 20);
    this.el.chains.classList.toggle('is-low-energy', energy < 25);
    this.el.crush.classList.toggle('is-low-energy', energy < 35);
    this.el.dash.classList.toggle('is-low-energy', energy < 12);

    this.el.jump.querySelector('small').textContent = isFlying ? 'ارتفاع' : 'قفز';
    this.el.fly.classList.toggle('active', isFlying);
    this.el.coat.classList.toggle('active', isCoatOn);

    this.el.transform.classList.toggle('active', transformStage.index > 0);
    this.el.transform.querySelector('span').textContent = transformStage.index === 0 ? 'تحول' : transformStage.name;

    this.el.sound.classList.toggle('active', !isMuted);
    this.el.sound.innerHTML = `${isMuted ? ICONS.soundOff : ICONS.soundOn}<span>${isMuted ? 'مكتوم' : 'الصوت'}</span>`;

    this.el.perf.classList.toggle('active', highPerf);
    this.el.perf.querySelector('span').textContent = highPerf ? '60+ FPS' : 'جودة عالية';
  }
}
