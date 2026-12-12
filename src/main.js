import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";
import { createForestWorld } from "./world.js";
import { MonsterSystem } from "./monsters.js";
import { CombatSystem } from "./combat.js";
import { MakimaCharacter } from "./character.js";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function getNetworkStats() {
  try {
    const list = window.performance?.getEntriesByType?.("resource") || [];
    let bytes = 0;
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      bytes += r.transferSize || r.encodedBodySize || r.decodedBodySize || 0;
    }
    return { count: list.length, bytes };
  } catch {
    return { count: 0, bytes: 0 };
  }
}

function fmtSize(bytes) {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

class PalaceGameEngine {
  constructor() {
    this.isPlaying = false;
    this.isReady = false;
    this.clock = new THREE.Clock();
    this.moveInput = { x: 0, z: 0 };
    this.keys = {};
    this.cameraOrbitYaw = Math.PI;

    // فيزياء القفز والجاذبية
    this.playerY = 0;
    this.playerVy = 0;
    this.isGrounded = true;
    this.jumpsRemaining = 2;

    this.loader = {
      step: 0,
      totalSteps: 6,
      managerLoaded: 0,
      managerTotal: 0,
      charState: "قيد التجهيز...",
      charError: "",
      currentFile: "تهيئة النظام..."
    };

    const cfg = GAME_CONFIG || {};
    const prog = cfg.progression || {};
    const ply = cfg.player || {};

    this.state = {
      level: 1,
      xp: 0,
      xpToNext: prog.baseXpToLevel || 100,
      hp: ply.baseHp || 100,
      maxHp: ply.baseHp || 100,
      mp: ply.baseMp || 80,
      maxMp: ply.baseMp || 80,
      souls: 0,
      kills: 0,
      weaponLevel: 1,
      equipped: {
        weapon: "starter_blade",
        armor: "iron_pauldron",
        accessory: null
      },
      inventory: (cfg.itemsCatalog || cfg.items || []).map((x) => ({ ...x }))
    };

    this.bootScreen = document.getElementById("boot-screen");
    this.counterBox = document.getElementById("boot-counter-box");
    this.progressBar = document.getElementById("boot-progress-bar");
    this.startBtn = document.getElementById("start-adventure-btn");
    this.hudLayer = document.getElementById("hud-layer");

    this.hookLoadingManager();
    this.bindControls();
    this.stepProgress("تم تشغيل وحدة البداية بنجاح...");
    this.init();
  }

  hookLoadingManager() {
    THREE.DefaultLoadingManager.onStart = (_url, loaded, total) => {
      this.loader.managerLoaded = loaded;
      this.loader.managerTotal = Math.max(this.loader.managerTotal, total);
      this.renderCounter();
    };
    THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => {
      this.loader.managerLoaded = loaded;
      this.loader.managerTotal = Math.max(this.loader.managerTotal, total);
      const name = String(url || "").split("/").pop()?.split("?")[0];
      if (name) this.loader.currentFile = `تحميل: ${name}`;
      this.renderCounter();
    };
    THREE.DefaultLoadingManager.onLoad = () => {
      this.loader.managerLoaded = this.loader.managerTotal;
      this.renderCounter();
    };
  }

  updateCharacterLoadStatus(text) {
    this.loader.charState = text;
    this.renderCounter();
  }

  stepProgress(label) {
    this.loader.step = Math.min(this.loader.totalSteps, this.loader.step + 1);
    if (label) this.loader.currentFile = label;
    this.renderCounter();
  }

  renderCounter() {
    const net = getNetworkStats();
    const total = this.loader.totalSteps + this.loader.managerTotal;
    const done = this.loader.step + this.loader.managerLoaded;
    const pct = total > 0 ? clamp(Math.round((done / total) * 100), 0, 100) : 0;
    const shownPct = this.isReady ? 100 : pct;

    if (this.progressBar) {
      this.progressBar.style.width = `${shownPct}%`;
    }

    const errBlock = this.loader.charError
      ? `<div style="color:#f87171;font-size:12px;margin-top:6px;font-weight:700;">⚠️ ${this.loader.charError}</div>`
      : "";

    if (this.counterBox) {
      this.counterBox.innerHTML = `
        <div style="font-weight:800;color:${this.isReady ? "#34d399" : "#fda4af"};">
          ${this.isReady ? "✅ اكتمل تحميل جميع الملفات ومجسم ماكيما" : "⏳ عدّاد البيانات والملفات الحقيقي"}: ${shownPct}%
        </div>
        <div>المراحل المكتملة: <b>${this.loader.step} / ${this.loader.totalSteps}</b> | ملفات الشبكة: <b>${net.count}</b> (${fmtSize(net.bytes)})</div>
        <div>حالة مجسم ماكيما: <b>${this.loader.charState}</b></div>
        <div style="color:#94a3b8;font-size:11px;">الخطوة الحالية: ${this.loader.currentFile}</div>
        ${errBlock}
      `;
    }
  }

  verifyCharacterReady() {
    const root = this.character?.root;
    if (!root || !root.parent || !this.character?.modelObject) return false;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.character.modelObject);
    const height = box.max.y - box.min.y;
    return Number.isFinite(height) && height >= 1.1;
  }

  async loadCharacter() {
    this.loader.charError = "";
    this.loader.charState = "جاري البحث وتحميل مجسمك من assets...";
    this.renderCounter();

    this.character = new MakimaCharacter(this.scene, this);
    try {
      await this.character.load();
    } catch (err) {
      this.loader.charError = err?.message || "فشل تحميل مجسم ماكيما من assets";
      this.renderCounter();
      return false;
    }

    if (!this.verifyCharacterReady()) {
      this.loader.charError = "تم تحميل الملف لكن المجسم غير ظاهر أو أبعاده فارغة";
      this.renderCounter();
      return false;
    }

    const sp = GAME_CONFIG?.player?.spawnPos || { x: 0, y: 0, z: 9.5 };
    this.character.root.position.set(sp.x, 0, sp.z);
    this.character.root.rotation.y = Math.PI;
    this.character.root.visible = true;
    return true;
  }

  async init() {
    this.isReady = false;
    if (this.startBtn) {
      this.startBtn.style.display = "none";
      this.startBtn.disabled = true;
    }

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      58,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.15,
      140
    );
    this.camera.position.set(0, 10.5, 13.5);
    this.camera.lookAt(0, 1.5, -5);

    const canvas = document.getElementById("game-canvas");
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    window.addEventListener("resize", () => this.onResize());
    this.stepProgress("بناء القصر الملكي وقاعة العرش...");

    try {
      this.world = createForestWorld(this.scene);
    } catch (e) {
      console.warn("World init error:", e);
    }
    this.stepProgress("تهيئة الوحوش ونظام القدرات...");

    try {
      this.monsters = new MonsterSystem(this);
    } catch (e) {
      console.warn("Monsters init error:", e);
    }
    try {
      this.combat = new CombatSystem(this);
    } catch (e) {
      console.warn("Combat init error:", e);
    }
    this.stepProgress("تحميل وتنظيف مجسم ماكيما من assets...");

    const charOk = await this.loadCharacter();
    this.stepProgress("تحديث الحقيبة والواجهة...");
    this.renderBagItems();

    this.stepProgress("تجميع شيدرات المشهد ثلاثي الأبعاد...");
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {}

    this.stepProgress(charOk ? "اكتمل التحميل 100%" : "بانتظار إكمال تحميل المجسم");
    this.isReady = charOk && this.verifyCharacterReady();
    this.renderCounter();

    if (this.isReady && this.startBtn) {
      this.startBtn.disabled = false;
      this.startBtn.style.display = "block";
    }

    this.clock.getDelta();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  fireBasicAttack() {
    this.character?.triggerAttackAnim?.();
    if (!this.combat) return;
    if (typeof this.combat.triggerBasicAttack === "function") return this.combat.triggerBasicAttack();
    if (typeof this.combat.basicAttack === "function") return this.combat.basicAttack();
    if (typeof this.combat.attack === "function") return this.combat.attack();
  }

  fireSkill(num) {
    this.character?.triggerSkillAnim?.();
    if (!this.combat) return;
    if (typeof this.combat.triggerSkill === "function") return this.combat.triggerSkill(num);
    if (typeof this.combat.useSkill === "function") return this.combat.useSkill(num);
    if (typeof this.combat.castSkill === "function") return this.combat.castSkill(num);
  }

  doJump() {
    if (this.jumpsRemaining <= 0) return;
    this.playerVy = this.isGrounded ? 9.6 : 8.2;
    this.isGrounded = false;
    this.jumpsRemaining -= 1;
    this.character?.triggerJumpAnim?.();
  }

  bindControls() {
    this.startBtn?.addEventListener("click", () => {
      if (!this.isReady) return;
      this.startGame();
    });

    document.getElementById("btn-attack")?.addEventListener("click", () => {
      if (!this.isPlaying) return;
      this.fireBasicAttack();
    });
    document.getElementById("btn-jump")?.addEventListener("click", () => {
      if (!this.isPlaying) return;
      this.doJump();
    });
    document.getElementById("btn-dash")?.addEventListener("click", () => {
      if (!this.isPlaying) return;
      this.doDash();
    });
    document.getElementById("btn-skill-1")?.addEventListener("click", () => {
      if (!this.isPlaying) return;
      this.fireSkill(1);
    });
    document.getElementById("btn-skill-2")?.addEventListener("click", () => {
      if (!this.isPlaying) return;
      this.fireSkill(2);
    });
    document.getElementById("btn-skill-3")?.addEventListener("click", () => {
      if (!this.isPlaying) return;
      this.fireSkill(3);
    });

    const bagModal = document.getElementById("bag-modal");
    document.getElementById("btn-open-bag")?.addEventListener("click", () => {
      this.renderBagItems();
      if (bagModal) bagModal.style.display = "flex";
    });
    document.getElementById("btn-close-bag")?.addEventListener("click", () => {
      if (bagModal) bagModal.style.display = "none";
    });

    // عصا التحكم بالحركة (أسفل اليسار)
    const zone = document.getElementById("joystick-zone");
    const knob = document.getElementById("joystick-knob");
    if (zone && knob) {
      const maxR = 38;
      let stickTouchId = null;

      const updateStick = (clientX, clientY) => {
        const rect = zone.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.moveInput.x = dx / maxR;
        this.moveInput.z = dy / maxR;
      };

      const resetStick = () => {
        stickTouchId = null;
        knob.style.transform = "translate(0px, 0px)";
        this.moveInput.x = 0;
        this.moveInput.z = 0;
      };

      zone.addEventListener("touchstart", (e) => {
        const t = e.changedTouches[0];
        if (t && stickTouchId === null) {
          stickTouchId = t.identifier;
          updateStick(t.clientX, t.clientY);
        }
      }, { passive: true });

      zone.addEventListener("touchmove", (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === stickTouchId) {
            updateStick(t.clientX, t.clientY);
          }
        }
      }, { passive: true });

      zone.addEventListener("touchend", (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === stickTouchId) resetStick();
        }
      });
      zone.addEventListener("touchcancel", resetStick);
    }

    // سحب الشاشة لتدوير الكاميرا حول ماكيما
    const canvas = document.getElementById("game-canvas");
    let lookTouchId = null;
    let lastLookX = 0;

    canvas?.addEventListener("touchstart", (e) => {
      if (!this.isPlaying || lookTouchId !== null) return;
      const t = e.changedTouches[0];
      if (t) {
        lookTouchId = t.identifier;
        lastLookX = t.clientX;
      }
    }, { passive: true });

    canvas?.addEventListener("touchmove", (e) => {
      if (!this.isPlaying || lookTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === lookTouchId) {
          const dx = t.clientX - lastLookX;
          lastLookX = t.clientX;
          this.cameraOrbitYaw -= dx * 0.0065;
        }
      }
    }, { passive: true });

    const endLook = (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === lookTouchId) lookTouchId = null;
      }
    };
    canvas?.addEventListener("touchend", endLook);
    canvas?.addEventListener("touchcancel", endLook);

    window.addEventListener("keydown", (e) => {
      this.keys[e.code] = true;
      if (!this.isPlaying) return;
      if (e.code === "Space") this.doJump();
      if (e.code === "KeyJ") this.fireBasicAttack();
      if (e.code === "Digit1") this.fireSkill(1);
      if (e.code === "Digit2") this.fireSkill(2);
      if (e.code === "Digit3") this.fireSkill(3);
      if (e.code === "ShiftLeft" || e.code === "KeyK") this.doDash();
    });
    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
    });
  }

  renderBagItems() {
    const listEl = document.getElementById("bag-items-list");
    if (!listEl) return;
    listEl.innerHTML = "";
    for (const item of this.state.inventory) {
      const isEquipped = this.state.equipped[item.slot] === item.id;
      const row = document.createElement("div");
      row.className = "bag-item";
      row.innerHTML = `
        <div>
          <div style="font-weight:700;color:#fff;">${item.name}</div>
          <div style="color:#94a3b8;font-size:11px;">${item.description || ""}</div>
        </div>
        <button class="pad-btn" style="padding:6px 12px;border-color:${
          isEquipped ? "#34d399" : "#ff2a55"
        };" type="button">${isEquipped ? "مُجهّز ✓" : "تجهيز"}</button>
      `;
      row.querySelector("button")?.addEventListener("click", () => {
        this.state.equipped[item.slot] = item.id;
        this.renderBagItems();
        this.showToast(`تم تجهيز: ${item.name}`);
      });
      listEl.appendChild(row);
    }
  }

  doDash() {
    const root = this.character?.root;
    if (!root) return;
    const cost = GAME_CONFIG?.player?.dashMpCost || 12;
    if (this.state.mp < cost) {
      this.showToast("طاقة غير كافية للاندفاع!");
      return;
    }
    this.state.mp -= cost;
    this.character?.triggerDashAnim?.();
    const yaw = root.rotation.y;
    root.position.x += Math.sin(yaw) * 3.0;
    root.position.z += Math.cos(yaw) * 3.0;
    this.world?.resolveCollisions?.(root.position, 0.55);
  }

  startGame() {
    if (!this.isReady) return;
    this.isPlaying = true;
    window.__gameStarted = true;
    this.clock.getDelta();

    if (this.bootScreen) this.bootScreen.style.display = "none";
    if (this.hudLayer) this.hudLayer.style.display = "block";

    this.playerY = 0;
    this.playerVy = 0;
    this.isGrounded = true;
    this.jumpsRemaining = 2;

    const root = this.character?.root;
    if (root) {
      const sp = GAME_CONFIG?.player?.spawnPos || { x: 0, y: 0, z: 9.5 };
      root.position.set(sp.x, 0, sp.z);
      root.rotation.y = Math.PI;
      this.cameraOrbitYaw = Math.PI;
      root.visible = true;
      this.syncFollowCamera(root);
    }

    this.onResize();
    this.renderer.render(this.scene, this.camera);
  }

  syncFollowCamera(root) {
    const fx = Math.sin(this.cameraOrbitYaw);
    const fz = Math.cos(this.cameraOrbitYaw);
    const camX = clamp(root.position.x - fx * 5.2, -15.2, 15.2);
    const camY = clamp(root.position.y + 3.6, 1.3, 14.0);
    const camZ = clamp(root.position.z - fz * 5.2, -65.5, 16.0);
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(
      root.position.x + fx * 2.5,
      root.position.y + 1.4,
      root.position.z + fz * 2.5
    );
  }

  updateMovementAndAnim(dt) {
    const root = this.character?.root;
    if (!root) return;

    let ix = this.moveInput.x;
    let iz = this.moveInput.z;
    if (this.keys["KeyA"] || this.keys["ArrowLeft"]) ix -= 1;
    if (this.keys["KeyD"] || this.keys["ArrowRight"]) ix += 1;
    if (this.keys["KeyW"] || this.keys["ArrowUp"]) iz -= 1;
    if (this.keys["KeyS"] || this.keys["ArrowDown"]) iz += 1;

    const len = Math.hypot(ix, iz);
    const isMoving = len > 0.05;

    if (isMoving) {
      const nx = ix / Math.max(1, len);
      const nz = iz / Math.max(1, len);

      const forwardX = Math.sin(this.cameraOrbitYaw);
      const forwardZ = Math.cos(this.cameraOrbitYaw);
      const rightX = -forwardZ;
      const rightZ = forwardX;

      const worldX = rightX * nx + forwardX * (-nz);
      const worldZ = rightZ * nx + forwardZ * (-nz);

      const speed = GAME_CONFIG?.player?.moveSpeed || 7.4;
      root.position.x += worldX * speed * dt;
      root.position.z += worldZ * speed * dt;
      root.rotation.y = Math.atan2(worldX, worldZ);
      this.world?.resolveCollisions?.(root.position, 0.55);
    }

    // تحديث الجاذبية والقفز
    if (!this.isGrounded || this.playerY > 0 || this.playerVy !== 0) {
      this.playerVy -= 24.0 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVy = 0;
        this.isGrounded = true;
        this.jumpsRemaining = 2;
      }
    }

    root.position.x = clamp(root.position.x, -16.0, 16.0);
    root.position.z = clamp(root.position.z, -66.5, 16.5);
    root.position.y = this.playerY;

    this.character?.update?.(dt, {
      isMoving,
      isGrounded: this.isGrounded,
      vy: this.playerVy
    });

    this.syncFollowCamera(root);
  }

  updateHUD() {
    const hpTxt = document.getElementById("hud-hp-txt");
    const mpTxt = document.getElementById("hud-mp-txt");
    const xpTxt = document.getElementById("hud-xp-txt");
    const hpBar = document.getElementById("hud-hp-bar");
    const mpBar = document.getElementById("hud-mp-bar");
    const xpBar = document.getElementById("hud-xp-bar");
    const lvlEl = document.getElementById("hud-level");
    const soulsEl = document.getElementById("hud-souls");
    const wlvEl = document.getElementById("hud-wlv");
    const statusEl = document.getElementById("hud-status");

    if (hpTxt) hpTxt.textContent = `${Math.round(this.state.hp)}/${this.state.maxHp}`;
    if (mpTxt) mpTxt.textContent = `${Math.round(this.state.mp)}/${this.state.maxMp}`;
    if (xpTxt) xpTxt.textContent = `${Math.round(this.state.xp)}/${this.state.xpToNext}`;
    if (hpBar) hpBar.style.width = `${clamp((this.state.hp / this.state.maxHp) * 100, 0, 100)}%`;
    if (mpBar) mpBar.style.width = `${clamp((this.state.mp / this.state.maxMp) * 100, 0, 100)}%`;
    if (xpBar) xpBar.style.width = `${clamp((this.state.xp / this.state.xpToNext) * 100, 0, 100)}%`;
    if (lvlEl) lvlEl.textContent = String(this.state.level);
    if (soulsEl) soulsEl.textContent = String(this.state.souls);
    if (wlvEl) wlvEl.textContent = String(this.state.weaponLevel);

    const z = this.character?.root?.position?.z ?? 0;
    if (statusEl) {
      statusEl.textContent =
        z < -22.5 ? "الغرفة 2 — قاعة العرش المظلمة" : "الغرفة 1 — القاعة الملكية";
    }
  }

  gainXp(amount) {
    const prog = GAME_CONFIG?.progression || {};
    this.state.xp += Math.max(0, Math.round(Number(amount) || 0));
    this.state.kills += 1;
    if (
      this.state.kills % (prog.killsPerWeaponLevel || 3) === 0 &&
      this.state.weaponLevel < 5
    ) {
      this.state.weaponLevel += 1;
      this.showToast(`🗡️ ارتفع مستوى السلاح إلى ${this.state.weaponLevel}`);
    }
    while (this.state.xp >= this.state.xpToNext) {
      this.state.xp -= this.state.xpToNext;
      this.state.level += 1;
      this.state.xpToNext = Math.round(this.state.xpToNext * (prog.xpGrowth || 1.35));
      this.state.maxHp += prog.hpPerLevel || 15;
      this.state.maxMp += prog.mpPerLevel || 10;
      this.state.hp = this.state.maxHp;
      this.state.mp = this.state.maxMp;
      this.showToast(`⭐ ارتقيت إلى المستوى ${this.state.level}`);
    }
    this.updateHUD();
  }

  damagePlayer(raw) {
    const def =
      (GAME_CONFIG?.player?.baseDefense || 6) +
      (this.state.level - 1) * (GAME_CONFIG?.progression?.defensePerLevel || 2);
    const dmg = Math.max(2, Math.round((Number(raw) || 10) - def * 0.45));
    this.state.hp = Math.max(0, this.state.hp - dmg);
    this.updateHUD();

    if (this.state.hp <= 0) {
      this.state.hp = this.state.maxHp;
      this.state.mp = this.state.maxMp;
      this.playerY = 0;
      this.playerVy = 0;
      this.isGrounded = true;
      const sp = GAME_CONFIG?.player?.spawnPos || { x: 0, y: 0, z: 9.5 };
      if (this.character?.root) {
        this.character.root.position.set(sp.x, 0, sp.z);
        this.syncFollowCamera(this.character.root);
      }
      this.showToast("💀 سقطت في القصر! تمت إعادتك إلى البداية");
    }
  }

  showToast(msg) {
    const el = document.getElementById("toast-banner");
    if (!el) return;
    el.textContent = msg;
    el.style.display = "block";
    clearTimeout(this._t);
    this._t = setTimeout(() => {
      el.style.display = "none";
    }, 2400);
  }

  onResize() {
    if (!this.renderer || !this.camera) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  loop() {
    requestAnimationFrame(this.loop);
    const dt = clamp(this.clock.getDelta(), 0.001, 0.05);

    if (!this.isPlaying) {
      this.world?.update?.(dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.state.hp = Math.min(
      this.state.maxHp,
      this.state.hp + (GAME_CONFIG?.player?.hpRegen || 2.2) * dt
    );
    this.state.mp = Math.min(
      this.state.maxMp,
      this.state.mp + (GAME_CONFIG?.player?.mpRegen || 5.5) * dt
    );

    this.updateMovementAndAnim(dt);
    this.monsters?.update?.(dt);
    this.combat?.update?.(dt);
    this.updateHUD();

    this.renderer.render(this.scene, this.camera);
  }
}

function startBoot() {
  if (window.__palaceEngineInstance) return;
  window.__palaceEngineInstance = new PalaceGameEngine();
  window.game = window.__palaceEngineInstance;
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", startBoot, { once: true });
} else {
  startBoot();
}
