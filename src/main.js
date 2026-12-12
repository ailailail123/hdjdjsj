import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";
import { createForestWorld } from "./world.js";
import { MonsterSystem } from "./monsters.js";
import { CombatSystem } from "./combat.js";
import * as CharacterModule from "./character.js";
import * as PlayerModule from "./player.js";
import * as UIModule from "./ui.js";

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function getRealLoadedBytes() {
  try {
    if (!window.performance || !window.performance.getEntriesByType) return 0;
    const entries = window.performance.getEntriesByType("resource");
    let total = 0;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      total += e.transferSize || e.encodedBodySize || e.decodedBodySize || 0;
    }
    return total;
  } catch {
    return 0;
  }
}

function formatDataSize(bytes) {
  if (!bytes || bytes <= 0) return "جاري الحساب...";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

class CrimsonBladeGame {
  constructor() {
    this.isPlaying = false;
    this.isFullyLoaded = false;
    this.clock = new THREE.Clock();
    this.overviewTime = 0;

    // عداد البيانات الحقيقي
    this.loaderState = {
      stagesDone: 0,
      stagesTotal: 6,
      assetsDone: 0,
      assetsTotal: 0,
      currentLabel: "تهيئة محرك الرسوميات ثلاثي الأبعاد..."
    };

    this.state = {
      level: 1,
      xp: 0,
      xpToNext: GAME_CONFIG.progression.baseXpToLevel,
      hp: GAME_CONFIG.player.baseHp,
      maxHp: GAME_CONFIG.player.baseHp,
      mp: GAME_CONFIG.player.baseMp,
      maxMp: GAME_CONFIG.player.baseMp,
      souls: 0,
      kills: 0,
      weaponLevel: 1,
      equipped: {
        weapon: "starter_blade",
        armor: "iron_pauldron",
        accessory: null
      },
      inventory: GAME_CONFIG.itemsCatalog.map((item) => ({ ...item }))
    };

    this.setupLoadingUI();
    this.setupLoadingManager();
    this.boot();
  }

  findStartButton() {
    const byId =
      document.getElementById("start-btn") ||
      document.getElementById("startBtn") ||
      document.getElementById("play-btn") ||
      document.querySelector("[data-start-btn]");
    if (byId) return byId;

    const buttons = document.querySelectorAll("button");
    for (const btn of buttons) {
      if (/ابدأ|المغامرة|start|play/i.test(btn.textContent || "")) {
        return btn;
      }
    }
    return null;
  }

  setupLoadingUI() {
    this.startBtn = this.findStartButton();
    this.startOverlay =
      document.getElementById("start-screen") ||
      document.getElementById("loading-screen") ||
      document.getElementById("intro-overlay") ||
      (this.startBtn ? this.startBtn.closest("div[style], .modal, .card, section") : null);

    // إنشاء عداد البيانات الحقيقي داخل بطاقة التحميل فوق الزر مباشرة
    let counterBox = document.getElementById("real-data-counter-box");
    if (!counterBox && this.startBtn && this.startBtn.parentElement) {
      counterBox = document.createElement("div");
      counterBox.id = "real-data-counter-box";
      counterBox.dir = "rtl";
      counterBox.style.cssText = [
        "margin: 10px 0 14px 0",
        "padding: 10px 12px",
        "border-radius: 10px",
        "background: rgba(15, 23, 42, 0.85)",
        "border: 1px solid rgba(255, 42, 85, 0.45)",
        "color: #f8fafc",
        "font-size: 13px",
        "line-height: 1.65",
        "text-align: center"
      ].join(";");
      this.startBtn.parentElement.insertBefore(counterBox, this.startBtn);
    }
    this.counterBox = counterBox;

    // قفل زر البداية بشكل صارم حتى يكتمل التحميل 100%
    if (this.startBtn) {
      this.lockStartButton();

      this.startBtn.addEventListener(
        "click",
        (e) => {
          if (!this.isFullyLoaded) {
            e.preventDefault();
            e.stopImmediatePropagation();
            this.showToast("⏳ انتظر حتى يكتمل تحميل جميع البيانات 100%");
            return;
          }
          e.preventDefault();
          this.startGame();
        },
        true
      );
    }

    this.refreshLoadingCounter();
  }

  lockStartButton() {
    if (!this.startBtn) return;
    this.startBtn.disabled = true;
    this.startBtn.setAttribute("disabled", "true");
    this.startBtn.style.opacity = "0.45";
    this.startBtn.style.pointerEvents = "none";
    this.startBtn.style.cursor = "not-allowed";
    this.startBtn.style.filter = "grayscale(0.6)";
    this.startBtn.textContent = "⏳ جاري تحميل البيانات...";
  }

  unlockStartButton() {
    if (!this.startBtn) return;
    this.startBtn.disabled = false;
    this.startBtn.removeAttribute("disabled");
    this.startBtn.style.opacity = "1";
    this.startBtn.style.pointerEvents = "auto";
    this.startBtn.style.cursor = "pointer";
    this.startBtn.style.filter = "none";
    this.startBtn.textContent = "⚔️ ابدأ المغامرة";
  }

  setupLoadingManager() {
    THREE.DefaultLoadingManager.onStart = (_url, loaded, total) => {
      this.loaderState.assetsDone = loaded;
      this.loaderState.assetsTotal = Math.max(this.loaderState.assetsTotal, total);
      this.refreshLoadingCounter();
    };

    THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => {
      this.loaderState.assetsDone = loaded;
      this.loaderState.assetsTotal = Math.max(this.loaderState.assetsTotal, total);
      const cleanName = String(url || "").split("/").pop()?.split("?")[0] || "ملف ثلاثي الأبعاد";
      this.loaderState.currentLabel = `جاري تحميل: ${cleanName}`;
      this.refreshLoadingCounter();
    };

    THREE.DefaultLoadingManager.onLoad = () => {
      this.loaderState.assetsDone = this.loaderState.assetsTotal;
      this.refreshLoadingCounter();
    };
  }

  advanceStage(label) {
    this.loaderState.stagesDone = Math.min(
      this.loaderState.stagesTotal,
      this.loaderState.stagesDone + 1
    );
    if (label) this.loaderState.currentLabel = label;
    this.refreshLoadingCounter();
  }

  refreshLoadingCounter() {
    const sDone = this.loaderState.stagesDone;
    const sTot = this.loaderState.stagesTotal;
    const aDone = this.loaderState.assetsDone;
    const aTot = this.loaderState.assetsTotal;

    const totalUnits = sTot + aTot;
    const doneUnits = sDone + aDone;
    const pct = totalUnits > 0 ? Math.min(100, Math.round((doneUnits / totalUnits) * 100)) : 0;
    const bytesText = formatDataSize(getRealLoadedBytes());

    const bar =
      document.getElementById("loading-bar") ||
      document.getElementById("progress-bar") ||
      document.querySelector(".progress-fill, .loading-fill");
    if (bar) {
      bar.style.width = `${pct}%`;
    }

    const statusText =
      document.getElementById("loading-text") ||
      document.getElementById("loading-status");
    if (statusText) {
      statusText.textContent = this.isFullyLoaded
        ? "✅ اكتمل تحميل جميع البيانات!"
        : `جاري التحميل... ${pct}%`;
    }

    if (this.counterBox) {
      if (this.isFullyLoaded) {
        this.counterBox.style.borderColor = "rgba(16, 185, 129, 0.7)";
        this.counterBox.innerHTML = `
          <div style="color:#34d399;font-weight:700;">✅ اكتمل تحميل جميع البيانات (${doneUnits} / ${totalUnits} — 100%)</div>
          <div style="color:#cbd5e1;font-size:12px;">حجم البيانات المحمّلة: <b>${bytesText}</b> • ماكيما والقصر جاهزان</div>
        `;
      } else {
        this.counterBox.innerHTML = `
          <div style="color:#fda4af;font-weight:700;">📦 عدّاد البيانات الحقيقي: ${doneUnits} / ${totalUnits} (${pct}%)</div>
          <div style="color:#e2e8f0;font-size:12px;">حجم البيانات: <b>${bytesText}</b></div>
          <div style="color:#94a3b8;font-size:11px;margin-top:2px;">${this.loaderState.currentLabel}</div>
        `;
      }
    }
  }

  async boot() {
    // 1. إنشاء المشهد والكاميرا والمصيّر
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      58,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.15,
      140
    );
    this.camera.position.set(0, 10.5, 13.5);
    this.camera.lookAt(0, 1.5, -5);

    const existingCanvas = document.getElementById("game-canvas") || document.querySelector("canvas");
    this.renderer = new THREE.WebGLRenderer({
      canvas: existingCanvas || undefined,
      antialias: false,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    if (!existingCanvas) {
      this.renderer.domElement.id = "game-canvas";
      this.renderer.domElement.style.cssText =
        "position:fixed;inset:0;width:100%;height:100%;display:block;z-index:1;touch-action:none;";
      document.body.prepend(this.renderer.domElement);
    }

    window.addEventListener("resize", () => this.handleResize());
    this.advanceStage("بناء القاعة الملكية وقاعة العرش والأفخاخ...");

    // 2. بناء القصر
    this.world = createForestWorld(this.scene);
    this.advanceStage("تهيئة الوحوش وأنظمة القتال...");

    // 3. نظام الوحوش والقتال
    this.monsters = new MonsterSystem(this);
    this.combat = new CombatSystem(this);
    this.advanceStage("تحميل وتجهيز نموذج ماكيما ثلاثي الأبعاد...");

    // 4. تحميل ماكيما بشكل متزامن مع شاشة التحميل (وليس بالخلفية بعد التفعيل)
    await this.initializeMakimaCharacter();
    this.advanceStage("تهيئة نظام التحكم والواجهة...");

    // 5. تهيئة اللاعب والواجهة
    this.initializePlayerAndUI();
    this.advanceStage("تجميع الشيدرات وتأكيد جاهزية المشهد...");

    // 6. تجميع مسبق للشيدرات لتجنب التوقف أو الشاشة السوداء عند البداية
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch (err) {
      console.warn("Shader precompile notice:", err);
    }
    this.advanceStage("اكتمل تحميل جميع البيانات!");

    // تحديث الشريط الأخضر العلوي إن وجد
    this.updateTopBanner("جاهز بالكامل — اضغط ابدأ المغامرة");

    this.isFullyLoaded = true;
    this.refreshLoadingCounter();
    this.unlockStartButton();

    // بدء حلقة الرسم للمعاينة العلوية أولاً
    this.clock.getDelta();
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  updateTopBanner(text) {
    const allEls = document.querySelectorAll("div, span, p");
    for (const el of allEls) {
      if (
        el.children.length === 0 &&
        /جاري تجهيز ماكيما|جاهز بالكامل/i.test(el.textContent || "")
      ) {
        el.textContent = text;
      }
    }
  }

  createFallbackMakima() {
    const root = new THREE.Group();
    root.name = "MakimaRoot";

    const coatMat = new THREE.MeshLambertMaterial({ color: 0x18181b });
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0xd96b43 });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xfde2d2 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.15, 10), coatMat);
    body.position.y = 0.85;
    root.add(body);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.24), shirtMat);
    chest.position.set(0, 1.18, 0.04);
    root.add(chest);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), skinMat);
    head.position.y = 1.66;
    root.add(head);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), hairMat);
    hair.position.set(0, 1.7, -0.04);
    root.add(hair);

    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.03, 0.95, 8), hairMat);
    braid.position.set(0, 1.15, -0.24);
    root.add(braid);

    return { root };
  }

  async initializeMakimaCharacter() {
    const CharClass =
      CharacterModule.Character ||
      CharacterModule.MakimaCharacter ||
      CharacterModule.default;

    if (typeof CharClass === "function") {
      try {
        this.character = new CharClass(this.scene, this);
        if (typeof this.character.load === "function") {
          await Promise.race([
            this.character.load(),
            new Promise((resolve) => setTimeout(resolve, 9000))
          ]);
        } else if (this.character.readyPromise) {
          await Promise.race([
            this.character.readyPromise,
            new Promise((resolve) => setTimeout(resolve, 9000))
          ]);
        }
      } catch (err) {
        console.warn("Character load fallback:", err);
      }
    } else if (typeof CharacterModule.createCharacter === "function") {
      this.character = await CharacterModule.createCharacter(this.scene, this);
    }

    if (!this.character || !this.character.root) {
      this.character = this.createFallbackMakima();
    }

    if (!this.character.root.parent) {
      this.scene.add(this.character.root);
    }

    const sp = GAME_CONFIG.player.spawnPos;
    this.character.root.position.set(sp.x, 0, sp.z);
    // توجيه ماكيما شمالاً نحو عمق القاعة (-Z)
    this.character.root.rotation.y = Math.PI;
  }

  initializePlayerAndUI() {
    const PlayerClass =
      PlayerModule.PlayerController ||
      PlayerModule.Player ||
      PlayerModule.default;

    if (typeof PlayerClass === "function") {
      try {
        this.player = new PlayerClass(this);
      } catch (err) {
        console.warn("PlayerController init notice:", err);
      }
    }

    const UIClass =
      UIModule.UIManager ||
      UIModule.GameUI ||
      UIModule.default;

    if (typeof UIClass === "function") {
      try {
        this.ui = new UIClass(this);
      } catch (err) {
        console.warn("UIManager init notice:", err);
      }
    }
  }

  startGame() {
    if (!this.isFullyLoaded) return;

    this.isPlaying = true;
    // تصفير فرق الوقت لمنع قفزة الجاذبية في الإطار الأول
    this.clock.getDelta();

    // إخفاء شاشة البداية وأي طبقة تعتيم قد تحجب المشهد
    const overlayIds = ["start-screen", "loading-screen", "intro-overlay", "fade-overlay"];
    for (const id of overlayIds) {
      const el = document.getElementById(id);
      if (el) {
        el.style.display = "none";
        el.style.pointerEvents = "none";
        el.style.opacity = "0";
      }
    }
    if (this.startOverlay) {
      this.startOverlay.style.display = "none";
      this.startOverlay.style.pointerEvents = "none";
    }

    // إظهار الكانفاس وتحديث أبعاده فوراً على الآيباد
    const canvas = this.renderer.domElement;
    canvas.style.display = "block";
    canvas.style.visibility = "visible";
    canvas.style.opacity = "1";
    this.handleResize();

    // وضع اللاعب والكاميرا بأمان تام داخل القاعة بعيداً عن الجدار الجنوبي (Z = 18.5)
    const root = this.character?.root;
    if (root) {
      const sp = GAME_CONFIG.player.spawnPos;
      if (!Number.isFinite(root.position.x) || !Number.isFinite(root.position.z)) {
        root.position.set(sp.x, 0, sp.z);
      }
      root.position.y = Math.max(0, root.position.y);
      root.visible = true;
      this.placeFollowCameraImmediately(root);
    }

    // رسم إطار فوري قبل انتظار الإطار القادم
    this.renderer.render(this.scene, this.camera);
  }

  placeFollowCameraImmediately(root) {
    const yaw = root.rotation.y;
    const forwardX = Math.sin(yaw);
    const forwardZ = Math.cos(yaw);

    // وضع الكاميرا خلف ماكيما بمسافة 5.4 متر وارتفاع 3.9 متر مع حصرها داخل جدران القصر
    const camX = clamp(root.position.x - forwardX * 5.4, -15.2, 15.2);
    const camY = clamp(root.position.y + 3.9, 1.3, 12.0);
    const camZ = clamp(root.position.z - forwardZ * 5.4, -65.5, 16.2);

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(
      root.position.x + forwardX * 3.5,
      root.position.y + 1.55,
      root.position.z + forwardZ * 3.5
    );
  }

  enforceSafeCameraAndPlayer() {
    const root = this.character?.root;
    if (root) {
      if (
        !Number.isFinite(root.position.x) ||
        !Number.isFinite(root.position.y) ||
        !Number.isFinite(root.position.z)
      ) {
        const sp = GAME_CONFIG.player.spawnPos;
        root.position.set(sp.x, 0, sp.z);
      }
      root.position.x = clamp(root.position.x, -16.0, 16.0);
      root.position.y = clamp(root.position.y, 0, 11.5);
      root.position.z = clamp(root.position.z, -66.5, 16.5);
    }

    if (
      !Number.isFinite(this.camera.position.x) ||
      !Number.isFinite(this.camera.position.y) ||
      !Number.isFinite(this.camera.position.z)
    ) {
      if (root) this.placeFollowCameraImmediately(root);
      return;
    }

    // منع الكاميرا نهائياً من الخروج خلف الجدار الجنوبي (18.5) أو تحت الأرضية (0)
    this.camera.position.x = clamp(this.camera.position.x, -15.4, 15.4);
    this.camera.position.y = clamp(this.camera.position.y, 1.15, 12.2);
    this.camera.position.z = clamp(this.camera.position.z, -65.5, 16.3);
  }

  handleResize() {
    if (!this.renderer || !this.camera) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  gainXp(amount) {
    const add = Math.max(0, Math.round(Number(amount) || 0));
    this.state.xp += add;
    this.state.kills += 1;

    if (
      this.state.kills % GAME_CONFIG.progression.killsPerWeaponLevel === 0 &&
      this.state.weaponLevel < 5
    ) {
      this.state.weaponLevel += 1;
      this.showToast(`🗡️ ارتفع مستوى السلاح إلى ${this.state.weaponLevel}!`);
    }

    while (this.state.xp >= this.state.xpToNext) {
      this.state.xp -= this.state.xpToNext;
      this.state.level += 1;
      this.state.xpToNext = Math.round(
        this.state.xpToNext * GAME_CONFIG.progression.xpGrowth
      );
      this.state.maxHp += GAME_CONFIG.progression.hpPerLevel;
      this.state.maxMp += GAME_CONFIG.progression.mpPerLevel;
      this.state.hp = this.state.maxHp;
      this.state.mp = this.state.maxMp;
      this.showToast(`⭐ ارتقيت إلى المستوى ${this.state.level}!`);
    }
    this.ui?.updateHUD?.();
  }

  damagePlayer(rawDamage) {
    const def = GAME_CONFIG.player.baseDefense + (this.state.level - 1) * GAME_CONFIG.progression.defensePerLevel;
    const finalDmg = Math.max(2, Math.round((Number(rawDamage) || 10) - def * 0.45));
    this.state.hp = Math.max(0, this.state.hp - finalDmg);
    this.ui?.updateHUD?.();

    if (this.state.hp <= 0) {
      this.state.hp = this.state.maxHp;
      this.state.mp = this.state.maxMp;
      const sp = GAME_CONFIG.player.spawnPos;
      if (this.character?.root) {
        this.character.root.position.set(sp.x, 0, sp.z);
        this.placeFollowCameraImmediately(this.character.root);
      }
      this.showToast("💀 سقطت في القصر! تمت إعادتك إلى نقطة البداية.");
    }
  }

  showToast(message) {
    if (this.ui?.showToast) {
      this.ui.showToast(message);
      return;
    }
    let toast = document.getElementById("game-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "game-toast";
      toast.dir = "rtl";
      toast.style.cssText =
        "position:fixed;top:64px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.92);border:1px solid #ff2a55;color:#fff;padding:8px 16px;border-radius:999px;font-size:13px;z-index:9999;pointer-events:none;transition:opacity 0.25s;";
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.style.opacity = "1";
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      toast.style.opacity = "0";
    }, 2600);
  }

  animate() {
    requestAnimationFrame(this.animate);

    // حصر dt بحد أقصى 0.05 ثانية لمنع القفزات الفيزيائية أو الشاشة السوداء
    const dt = clamp(this.clock.getDelta(), 0.001, 0.05);

    if (!this.isPlaying) {
      // كاميرا استعراضية آمنة من أعلى القاعة قبل بدء اللعب
      this.overviewTime += dt * 0.35;
      this.camera.position.set(
        Math.sin(this.overviewTime) * 6.5,
        10.2,
        12.5 + Math.cos(this.overviewTime) * 2.5
      );
      this.camera.lookAt(0, 1.4, -7);
      this.world?.update?.(dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // استعادة تدريجية للصحة والطاقة
    this.state.hp = Math.min(this.state.maxHp, this.state.hp + GAME_CONFIG.player.hpRegen * dt);
    this.state.mp = Math.min(this.state.maxMp, this.state.mp + GAME_CONFIG.player.mpRegen * dt);

    if (typeof this.player?.update === "function") {
      this.player.update(dt);
    } else if (this.character?.root) {
      this.placeFollowCameraImmediately(this.character.root);
    }

    if (typeof this.character?.update === "function") {
      this.character.update(dt);
    }

    this.monsters?.update?.(dt);
    this.combat?.update?.(dt);
    this.ui?.updateHUD?.();

    // حماية إلزامية للكاميرا واللاعب في كل إطار
    this.enforceSafeCameraAndPlayer();

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.game = new CrimsonBladeGame();
});
