import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";
import { createForestWorld } from "./world.js";
import { MonsterSystem } from "./monsters.js";
import { CombatSystem } from "./combat.js";
import * as CharacterModule from "./character.js";
import * as PlayerModule from "./player.js";
import * as UIModule from "./ui.js";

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

    this.loader = {
      step: 0,
      totalSteps: 6,
      managerLoaded: 0,
      managerTotal: 0,
      charState: "قيد التجهيز...",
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

    const errs = Array.isArray(window.__bootErrors) ? window.__bootErrors : [];
    const errHtml =
      errs.length > 0
        ? `<div style="color:#f87171;font-size:11px;margin-top:6px;">⚠️ تنبيه: ${errs[errs.length - 1]}</div>`
        : "";

    if (this.counterBox) {
      this.counterBox.innerHTML = `
        <div style="font-weight:800;color:${this.isReady ? "#34d399" : "#fda4af"};">
          ${this.isReady ? "✅ اكتمل تحميل جميع الملفات" : "⏳ عدّاد البيانات والملفات الحقيقي"}: ${shownPct}%
        </div>
        <div>المراحل المكتملة: <b>${this.loader.step} / ${this.loader.totalSteps}</b> | ملفات الشبكة: <b>${net.count}</b> (${fmtSize(net.bytes)})</div>
        <div>حالة الشخصية: <b>${this.loader.charState}</b></div>
        <div style="color:#94a3b8;font-size:11px;">الخطوة الحالية: ${this.loader.currentFile}</div>
        ${errHtml}
      `;
    }
  }

  buildMakimaModel() {
    const root = new THREE.Group();
    root.name = "MakimaCharacter";

    const coatMat = new THREE.MeshLambertMaterial({ color: 0x18181b });
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const tieMat = new THREE.MeshLambertMaterial({ color: 0xe11d48 });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0xd96b43 });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xfde2d2 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.15, 10), coatMat);
    body.position.y = 0.85;
    root.add(body);

    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.22), shirtMat);
    shirt.position.set(0, 1.2, 0.05);
    root.add(shirt);

    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.04), tieMat);
    tie.position.set(0, 1.15, 0.17);
    root.add(tie);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), skinMat);
    head.position.y = 1.66;
    root.add(head);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), hairMat);
    hair.position.set(0, 1.7, -0.04);
    root.add(hair);

    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.03, 0.92, 8), hairMat);
    braid.position.set(0, 1.15, -0.24);
    root.add(braid);

    return { root };
  }

  async loadCharacter() {
    this.loader.charState = "جاري تحميل مجسم الشخصية...";
    this.renderCounter();

    const CharClass =
      CharacterModule?.Character ||
      CharacterModule?.MakimaCharacter ||
      CharacterModule?.default;

    let charObj = null;
    if (typeof CharClass === "function") {
      try {
        charObj = new CharClass(this.scene, this);
        const fn = charObj.load || charObj.init || charObj.build;
        if (typeof fn === "function") {
          await Promise.race([
            Promise.resolve(fn.call(charObj)),
            new Promise((r) => setTimeout(r, 6000))
          ]);
        } else if (charObj.readyPromise) {
          await Promise.race([
            Promise.resolve(charObj.readyPromise),
            new Promise((r) => setTimeout(r, 6000))
          ]);
        }
      } catch (e) {
        console.warn("Character load fallback:", e);
      }
    }

    const root =
      charObj?.root ||
      charObj?.group ||
      charObj?.mesh ||
      charObj?.model ||
      (charObj?.isObject3D ? charObj : null);

    if (charObj && root) {
      charObj.root = root;
      this.character = charObj;
    } else {
      this.character = this.buildMakimaModel();
    }

    if (!this.character.root.parent) {
      this.scene.add(this.character.root);
    }

    let hasMesh = false;
    this.character.root.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.visible = true;
        hasMesh = true;
      }
    });

    if (!hasMesh) {
      const fb = this.buildMakimaModel();
      while (fb.root.children.length > 0) {
        this.character.root.add(fb.root.children[0]);
      }
    }

    this.character.root.visible = true;
    const sp = GAME_CONFIG?.player?.spawnPos || { x: 0, y: 0, z: 9.5 };
    this.character.root.position.set(sp.x, 0, sp.z);
    this.character.root.rotation.y = Math.PI;

    this.loader.charState = "الشخصية جاهزة ومحمّلة بالكامل";
    this.renderCounter();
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

    window.addEventListener("resize", () => this.onResize());
    this.stepProgress("بناء القصر والأفخاخ...");

    try {
      this.world = createForestWorld(this.scene);
    } catch (e) {
      console.warn("World init error:", e);
    }
    this.stepProgress("تهيئة الوحوش ونظام القتال...");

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
    this.stepProgress("تحميل بيانات وشخصية ماكيما...");

    await this.loadCharacter();
    this.stepProgress("تهيئة وحدة التحكم والواجهة...");

    const PlayerCls = PlayerModule?.PlayerController || PlayerModule?.Player || PlayerModule?.default;
    if (typeof PlayerCls === "function") {
      try {
        this.player = new PlayerCls(this);
      } catch {}
    }

    const UICls = UIModule?.UIManager || UIModule?.GameUI || UIModule?.default;
    if (typeof UICls === "function") {
      try {
        this.ui = new UICls(this);
      } catch {}
    }

    this.stepProgress("تجميع شيدرات المشهد...");
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {}

    this.stepProgress("اكتمل التحميل 100%");
    this.isReady = true;
    this.renderCounter();

    if (this.startBtn) {
      this.startBtn.disabled = false;
      this.startBtn.style.display = "block";
    }

    this.clock.getDelta();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  bindControls() {
    this.startBtn?.addEventListener("click", () => {
      if (!this.isReady) return;
      this.startGame();
    });

    document.getElementById("btn-attack")?.addEventListener("click", () => {
      if (!this.isPlaying) return;
      this.combat?.triggerBasicAttack?.();
    });
    document.getElementById("btn-dash")?.addEventListener("click", () => {
      if (!this.isPlaying) return;
      this.doDash();
    });
    document.getElementById("btn-skill-1")?.addEventListener("click", () => {
      if (!this.isPlaying) return;
      this.combat?.triggerSkill?.(1);
    });
    document.getElementById("btn-skill-2")?.addEventListener("click", () => {
      if (!this.isPlaying) return;
      this.combat?.triggerSkill?.(2);
    });
    document.getElementById("btn-skill-3")?.addEventListener("click", () => {
      if (!this.isPlaying) return;
      this.combat?.triggerSkill?.(3);
    });

    const zone = document.getElementById("joystick-zone");
    const knob = document.getElementById("joystick-knob");
    if (zone && knob) {
      const maxR = 38;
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
        knob.style.transform = "translate(0px, 0px)";
        this.moveInput.x = 0;
        this.moveInput.z = 0;
      };
      zone.addEventListener("touchstart", (e) => {
        const t = e.changedTouches[0];
        if (t) updateStick(t.clientX, t.clientY);
      }, { passive: true });
      zone.addEventListener("touchmove", (e) => {
        const t = e.changedTouches[0];
        if (t) updateStick(t.clientX, t.clientY);
      }, { passive: true });
      zone.addEventListener("touchend", resetStick);
      zone.addEventListener("touchcancel", resetStick);
    }

    window.addEventListener("keydown", (e) => {
      this.keys[e.code] = true;
      if (!this.isPlaying) return;
      if (e.code === "KeyJ" || e.code === "Space") this.combat?.triggerBasicAttack?.();
      if (e.code === "Digit1") this.combat?.triggerSkill?.(1);
      if (e.code === "Digit2") this.combat?.triggerSkill?.(2);
      if (e.code === "Digit3") this.combat?.triggerSkill?.(3);
      if (e.code === "ShiftLeft" || e.code === "KeyK") this.doDash();
    });
    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
    });
  }

  doDash() {
    const root = this.character?.root;
    if (!root) return;
    const yaw = root.rotation.y;
    root.position.x += Math.sin(yaw) * 2.8;
    root.position.z += Math.cos(yaw) * 2.8;
    this.world?.resolveCollisions?.(root.position, 0.55);
  }

  startGame() {
    if (!this.isReady) return;
    this.isPlaying = true;
    window.__gameStarted = true;
    this.clock.getDelta();

    if (this.bootScreen) this.bootScreen.style.display = "none";
    if (this.hudLayer) this.hudLayer.style.display = "block";

    const root = this.character?.root;
    if (root) {
      const sp = GAME_CONFIG?.player?.spawnPos || { x: 0, y: 0, z: 9.5 };
      root.position.set(sp.x, 0, sp.z);
      root.rotation.y = Math.PI;
      root.visible = true;
      this.syncFollowCamera(root);
    }

    this.onResize();
    this.renderer.render(this.scene, this.camera);
  }

  syncFollowCamera(root) {
    const yaw = root.rotation.y;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const camX = clamp(root.position.x - fx * 5.2, -15.2, 15.2);
    const camY = clamp(root.position.y + 3.8, 1.3, 12.0);
    const camZ = clamp(root.position.z - fz * 5.2, -65.5, 16.0);
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(
      root.position.x + fx * 2.5,
      root.position.y + 1.45,
      root.position.z + fz * 2.5
    );
  }

  updateMovement(dt) {
    const root = this.character?.root;
    if (!root) return;

    let ix = this.moveInput.x;
    let iz = this.moveInput.z;
    if (this.keys["KeyA"] || this.keys["ArrowLeft"]) ix -= 1;
    if (this.keys["KeyD"] || this.keys["ArrowRight"]) ix += 1;
    if (this.keys["KeyW"] || this.keys["ArrowUp"]) iz -= 1;
    if (this.keys["KeyS"] || this.keys["ArrowDown"]) iz += 1;

    const len = Math.hypot(ix, iz);
    if (len > 0.05) {
      const nx = ix / Math.max(1, len);
      const nz = iz / Math.max(1, len);
      const speed = GAME_CONFIG?.player?.moveSpeed || 7.4;
      root.position.x += nx * speed * dt;
      root.position.z += nz * speed * dt;
      root.rotation.y = Math.atan2(nx, nz);
      this.world?.resolveCollisions?.(root.position, 0.55);
    }

    root.position.x = clamp(root.position.x, -16.0, 16.0);
    root.position.z = clamp(root.position.z, -66.5, 16.5);
    root.position.y = 0;

    this.syncFollowCamera(root);
  }

  updateHUD() {
    const hpTxt = document.getElementById("hud-hp-txt");
    const mpTxt = document.getElementById("hud-mp-txt");
    const hpBar = document.getElementById("hud-hp-bar");
    const mpBar = document.getElementById("hud-mp-bar");
    const lvlEl = document.getElementById("hud-level");
    const soulsEl = document.getElementById("hud-souls");
    const statusEl = document.getElementById("hud-status");

    if (hpTxt) hpTxt.textContent = `${Math.round(this.state.hp)}/${this.state.maxHp}`;
    if (mpTxt) mpTxt.textContent = `${Math.round(this.state.mp)}/${this.state.maxMp}`;
    if (hpBar) hpBar.style.width = `${clamp((this.state.hp / this.state.maxHp) * 100, 0, 100)}%`;
    if (mpBar) mpBar.style.width = `${clamp((this.state.mp / this.state.maxMp) * 100, 0, 100)}%`;
    if (lvlEl) lvlEl.textContent = String(this.state.level);
    if (soulsEl) soulsEl.textContent = String(this.state.souls);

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
      this.showToast(`⭐ مستوى جديد: ${this.state.level}`);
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
      const sp = GAME_CONFIG?.player?.spawnPos || { x: 0, y: 0, z: 9.5 };
      if (this.character?.root) {
        this.character.root.position.set(sp.x, 0, sp.z);
        this.syncFollowCamera(this.character.root);
      }
      this.showToast("💀 تمت إعادتك إلى بداية القصر");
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

    this.updateMovement(dt);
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
