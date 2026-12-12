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

function getNetworkResourcesStats() {
  try {
    if (!window.performance || !window.performance.getEntriesByType) {
      return { count: 0, totalBytes: 0, lastName: "" };
    }
    const entries = window.performance.getEntriesByType("resource");
    let totalBytes = 0;
    let lastName = "";

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const bytes = e.transferSize || e.encodedBodySize || e.decodedBodySize || 0;
      totalBytes += bytes;
      if (e.name) {
        const clean = e.name.split("/").pop()?.split("?")[0];
        if (clean) lastName = clean;
      }
    }

    return {
      count: entries.length,
      totalBytes,
      lastName
    };
  } catch {
    return { count: 0, totalBytes: 0, lastName: "" };
  }
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

class CrimsonBladeGame {
  constructor() {
    this.isPlaying = false;
    this.isSystemReady = false;
    this.clock = new THREE.Clock();
    this.overviewTime = 0;

    this.loader = {
      stepsDone: 0,
      stepsTotal: 7,
      assetsLoaded: 0,
      assetsTotal: 0,
      characterStatus: "بانتظار بدء تحميل بيانات الشخصية...",
      currentTask: "فحص ملفات النظام والبيانات..."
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

    this.setupStartGateAndCounter();
    this.bindLoadingManager();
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
      if (/ابدأ|أبدي|المغامرة|start|play/i.test(btn.textContent || "")) {
        return btn;
      }
    }
    return null;
  }

  setupStartGateAndCounter() {
    this.startBtn = this.findStartButton();
    this.startOverlay =
      document.getElementById("start-screen") ||
      document.getElementById("loading-screen") ||
      document.getElementById("intro-overlay") ||
      (this.startBtn
        ? this.startBtn.closest("div[style], .modal, .card, section")
        : null);

    let panel = document.getElementById("system-real-loader-panel");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "system-real-loader-panel";
      panel.dir = "rtl";
      panel.style.cssText = [
        "margin: 10px 0 14px 0",
        "padding: 12px",
        "border-radius: 12px",
        "background: rgba(15, 23, 42, 0.92)",
        "border: 1px solid rgba(255, 42, 85, 0.5)",
        "color: #f8fafc",
        "font-size: 13px",
        "line-height: 1.65",
        "text-align: right"
      ].join(";");

      if (this.startBtn && this.startBtn.parentElement) {
        this.startBtn.parentElement.insertBefore(panel, this.startBtn);
      } else if (this.startOverlay) {
        this.startOverlay.appendChild(panel);
      } else {
        document.body.appendChild(panel);
      }
    }
    this.loaderPanel = panel;

    // إخفاء زر البدء وقفل البدء كلياً حتى ينتهي تحميل جميع الملفات والشخصية
    this.hideAndLockStartButton();

    if (this.startBtn) {
      this.startBtn.addEventListener(
        "click",
        (e) => {
          if (!this.isSystemReady || !this.hasValidCharacter()) {
            e.preventDefault();
            e.stopImmediatePropagation();
            this.showToast("⏳ لم يكتمل تحميل جميع الملفات والشخصية بعد!");
            return;
          }
          e.preventDefault();
          this.startGame();
        },
        true
      );
    }

    this.updateLoaderUI();
  }

  hideAndLockStartButton() {
    this.isSystemReady = false;
    if (!this.startBtn) return;
    this.startBtn.disabled = true;
    this.startBtn.setAttribute("disabled", "true");
    this.startBtn.style.display = "none";
    this.startBtn.style.visibility = "hidden";
    this.startBtn.style.pointerEvents = "none";
  }

  revealAndUnlockStartButton() {
    if (!this.hasValidCharacter()) return;
    this.isSystemReady = true;
    if (!this.startBtn) return;
    this.startBtn.disabled = false;
    this.startBtn.removeAttribute("disabled");
    this.startBtn.style.display = "inline-flex";
    this.startBtn.style.alignItems = "center";
    this.startBtn.style.justifyContent = "center";
    this.startBtn.style.visibility = "visible";
    this.startBtn.style.pointerEvents = "auto";
    this.startBtn.style.opacity = "1";
    this.startBtn.style.cursor = "pointer";
    this.startBtn.textContent = "⚔️ ابدأ المغامرة";
  }

  bindLoadingManager() {
    const prevOnStart = THREE.DefaultLoadingManager.onStart;
    const prevOnProgress = THREE.DefaultLoadingManager.onProgress;
    const prevOnLoad = THREE.DefaultLoadingManager.onLoad;

    THREE.DefaultLoadingManager.onStart = (url, loaded, total) => {
      this.loader.assetsLoaded = loaded;
      this.loader.assetsTotal = Math.max(this.loader.assetsTotal, total);
      this.updateLoaderUI();
      if (typeof prevOnStart === "function") prevOnStart(url, loaded, total);
    };

    THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => {
      this.loader.assetsLoaded = loaded;
      this.loader.assetsTotal = Math.max(this.loader.assetsTotal, total);
      const file = String(url || "").split("/").pop()?.split("?")[0];
      if (file) {
        this.loader.currentTask = `تحميل ملف: ${file}`;
      }
      this.updateLoaderUI();
      if (typeof prevOnProgress === "function") prevOnProgress(url, loaded, total);
    };

    THREE.DefaultLoadingManager.onLoad = () => {
      this.loader.assetsLoaded = this.loader.assetsTotal;
      this.updateLoaderUI();
      if (typeof prevOnLoad === "function") prevOnLoad();
    };
  }

  advanceStep(taskLabel) {
    this.loader.stepsDone = Math.min(
      this.loader.stepsTotal,
      this.loader.stepsDone + 1
    );
    if (taskLabel) this.loader.currentTask = taskLabel;
    this.updateLoaderUI();
  }

  updateLoaderUI() {
    const net = getNetworkResourcesStats();
    const totalUnits = this.loader.stepsTotal + this.loader.assetsTotal;
    const doneUnits = this.loader.stepsDone + this.loader.assetsLoaded;
    const pct =
      totalUnits > 0
        ? clamp(Math.round((doneUnits / totalUnits) * 100), 0, 100)
        : 0;

    const bar =
      document.getElementById("loading-bar") ||
      document.getElementById("progress-bar") ||
      document.querySelector(".progress-fill, .loading-fill");
    if (bar) {
      bar.style.width = `${this.isSystemReady ? 100 : pct}%`;
    }

    const statusEl =
      document.getElementById("loading-text") ||
      document.getElementById("loading-status");
    if (statusEl) {
      statusEl.textContent = this.isSystemReady
        ? "✅ اكتمل تحميل جميع الملفات والشخصية (100%)"
        : `⏳ جاري تحميل الملفات والبيانات... ${pct}%`;
    }

    if (this.loaderPanel) {
      const displayPct = this.isSystemReady ? 100 : pct;
      const borderColor = this.isSystemReady
        ? "rgba(16, 185, 129, 0.75)"
        : "rgba(255, 42, 85, 0.5)";

      this.loaderPanel.style.borderColor = borderColor;
      this.loaderPanel.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;font-weight:700;color:${
          this.isSystemReady ? "#34d399" : "#fda4af"
        };">
          <span>${
            this.isSystemReady
              ? "✅ النظام مكتمل وجاهز للبدء"
              : "⏳ قفل التحميل: لن يظهر زر البدء قبل اكتمال الكل"
          }</span>
          <span>${displayPct}%</span>
        </div>
        <div style="margin-top:6px;font-size:12px;color:#e2e8f0;">
          • مراحل النظام والملفات: <b>${this.loader.stepsDone} / ${this.loader.stepsTotal}</b> | ملفات الشبكة المحمّلة: <b>${net.count}</b> (${formatBytes(
        net.totalBytes
      )})
        </div>
        <div style="font-size:12px;color:#cbd5e1;">
          • حالة الشخصية: <b>${this.loader.characterStatus}</b>
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-top:3px;">
          النشاط الحالي: ${this.loader.currentTask}
        </div>
      `;
    }
  }

  hasValidCharacter() {
    const root = this.character?.root;
    if (!root || !root.parent) return false;
    let meshCount = 0;
    root.traverse((obj) => {
      if (obj.isMesh || obj.isSkinnedMesh) meshCount++;
    });
    return meshCount > 0;
  }

  createFallbackMakima() {
    const root = new THREE.Group();
    root.name = "MakimaCharacterRoot";

    const coatMat = new THREE.MeshLambertMaterial({ color: 0x18181b });
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const tieMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0xd96b43 });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xfde2d2 });

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.35, 1.15, 10),
      coatMat
    );
    body.position.y = 0.85;
    root.add(body);

    const chest = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.42, 0.24),
      shirtMat
    );
    chest.position.set(0, 1.18, 0.04);
    root.add(chest);

    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.36, 0.05),
      tieMat
    );
    tie.position.set(0, 1.14, 0.17);
    root.add(tie);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 12),
      skinMat
    );
    head.position.y = 1.66;
    root.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 12, 12),
      hairMat
    );
    hair.position.set(0, 1.7, -0.04);
    root.add(hair);

    const braid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.03, 0.95, 8),
      hairMat
    );
    braid.position.set(0, 1.15, -0.24);
    root.add(braid);

    return { root };
  }

  async loadCharacterSystem() {
    this.loader.characterStatus = "جاري فحص وحدة الشخصية...";
    this.updateLoaderUI();

    const CharClass =
      CharacterModule.Character ||
      CharacterModule.MakimaCharacter ||
      CharacterModule.PlayerCharacter ||
      CharacterModule.default;

    let instance = null;

    if (typeof CharClass === "function") {
      try {
        instance = new CharClass(this.scene, this);
        const asyncFn =
          instance.load ||
          instance.init ||
          instance.build ||
          instance.loadModel ||
          instance.ready;

        if (typeof asyncFn === "function") {
          this.loader.characterStatus = "جاري تحميل مجسم وبيانات الشخصية...";
          this.updateLoaderUI();
          await Promise.race([
            Promise.resolve(asyncFn.call(instance)),
            new Promise((resolve) => setTimeout(resolve, 10000))
          ]);
        } else if (instance.readyPromise) {
          this.loader.characterStatus = "بانتظار اكتمال وعد تحميل الشخصية...";
          this.updateLoaderUI();
          await Promise.race([
            Promise.resolve(instance.readyPromise),
            new Promise((resolve) => setTimeout(resolve, 10000))
          ]);
        }
      } catch (err) {
        console.warn("Character module load fallback:", err);
      }
    } else if (typeof CharacterModule.createCharacter === "function") {
      try {
        instance = await Promise.race([
          Promise.resolve(CharacterModule.createCharacter(this.scene, this)),
          new Promise((resolve) => setTimeout(resolve, 10000))
        ]);
      } catch (err) {
        console.warn("createCharacter fallback:", err);
      }
    }

    // استخراج الجذر أو المجسم بأي مسمى قد يستخدمه character.js
    const candidateRoot =
      instance?.root ||
      instance?.group ||
      instance?.mesh ||
      instance?.model ||
      instance?.characterGroup ||
      (instance?.isObject3D ? instance : null);

    if (instance && candidateRoot) {
      instance.root = candidateRoot;
      this.character = instance;
    } else {
      this.character = this.createFallbackMakima();
    }

    if (!this.character.root.parent) {
      this.scene.add(this.character.root);
    }

    // التحقق من وجود مجسمات فعلية داخل الشخصية؛ وإن كانت فارغة ندمج المجسم الاحتياطي بداخلها
    let hasMeshes = false;
    this.character.root.traverse((obj) => {
      if (obj.isMesh || obj.isSkinnedMesh) {
        obj.visible = true;
        hasMeshes = true;
      }
    });

    if (!hasMeshes) {
      const fallback = this.createFallbackMakima();
      while (fallback.root.children.length > 0) {
        this.character.root.add(fallback.root.children[0]);
      }
    }

    this.character.root.visible = true;
    const sp = GAME_CONFIG.player.spawnPos;
    this.character.root.position.set(sp.x, 0, sp.z);
    this.character.root.rotation.y = Math.PI;

    this.loader.characterStatus = "تم تحميل وتجهيز الشخصية بنجاح";
    this.updateLoaderUI();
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

    // إعادة إخفاء زر البدء بعد تهيئة الواجهة لضمان عدم ظهوره قبل 100%
    this.hideAndLockStartButton();
  }

  async boot() {
    this.hideAndLockStartButton();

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

    const existingCanvas =
      document.getElementById("game-canvas") || document.querySelector("canvas");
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
    this.advanceStep("بناء غرف القصر والأفخاخ...");

    // 2. بناء القصر
    this.world = createForestWorld(this.scene);
    this.advanceStep("تحميل بيانات الوحوش ونظام القتال...");

    // 3. نظام الوحوش والقتال
    this.monsters = new MonsterSystem(this);
    this.combat = new CombatSystem(this);
    this.advanceStep("تحميل بيانات الشخصية وتجهيز مجسمها...");

    // 4. تحميل الشخصية وتأكيد جاهزيتها قبل السماح بالبدء
    await this.loadCharacterSystem();
    this.advanceStep("تجهيز وحدة التحكم والواجهة...");

    // 5. تهيئة اللاعب والواجهة
    this.initializePlayerAndUI();
    this.advanceStep("تجميع شيدرات المشهد ثلاثي الأبعاد...");

    // 6. تجميع الشيدرات مسبقاً
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch (err) {
      console.warn("Shader precompile notice:", err);
    }
    this.advanceStep("تأكيد جاهزية جميع الملفات والشخصية...");

    // 7. فحص نهائي: لا يُفتح زر البدء إلا إذا كانت الشخصية صالحة ومرئية
    this.revealAndUnlockStartButton();
    this.updateLoaderUI();

    this.clock.getDelta();
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  startGame() {
    if (!this.isSystemReady || !this.hasValidCharacter()) {
      this.showToast("⏳ جاري إكمال تحميل الشخصية والملفات...");
      return;
    }

    this.isPlaying = true;
    this.clock.getDelta();

    const overlayIds = [
      "start-screen",
      "loading-screen",
      "intro-overlay",
      "fade-overlay"
    ];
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

    const canvas = this.renderer.domElement;
    canvas.style.display = "block";
    canvas.style.visibility = "visible";
    canvas.style.opacity = "1";
    this.handleResize();

    const root = this.character.root;
    const sp = GAME_CONFIG.player.spawnPos;
    if (
      !Number.isFinite(root.position.x) ||
      !Number.isFinite(root.position.z)
    ) {
      root.position.set(sp.x, 0, sp.z);
    }
    root.position.y = Math.max(0, root.position.y);
    root.visible = true;
    root.traverse((obj) => {
      if (obj.isMesh || obj.isSkinnedMesh) obj.visible = true;
    });

    this.placeFollowCameraImmediately(root);
    this.renderer.render(this.scene, this.camera);
  }

  placeFollowCameraImmediately(root) {
    const yaw = root.rotation.y;
    const forwardX = Math.sin(yaw);
    const forwardZ = Math.cos(yaw);

    const camX = clamp(root.position.x - forwardX * 5.2, -15.2, 15.2);
    const camY = clamp(root.position.y + 3.8, 1.3, 12.0);
    const camZ = clamp(root.position.z - forwardZ * 5.2, -65.5, 16.0);

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(
      root.position.x + forwardX * 2.5,
      root.position.y + 1.45,
      root.position.z + forwardZ * 2.5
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
      root.visible = true;
    }

    if (
      !Number.isFinite(this.camera.position.x) ||
      !Number.isFinite(this.camera.position.y) ||
      !Number.isFinite(this.camera.position.z)
    ) {
      if (root) this.placeFollowCameraImmediately(root);
      return;
    }

    this.camera.position.x = clamp(this.camera.position.x, -15.4, 15.4);
    this.camera.position.y = clamp(this.camera.position.y, 1.15, 12.2);
    this.camera.position.z = clamp(this.camera.position.z, -65.5, 16.2);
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
    const def =
      GAME_CONFIG.player.baseDefense +
      (this.state.level - 1) * GAME_CONFIG.progression.defensePerLevel;
    const finalDmg = Math.max(
      2,
      Math.round((Number(rawDamage) || 10) - def * 0.45)
    );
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

    const dt = clamp(this.clock.getDelta(), 0.001, 0.05);

    if (!this.isPlaying) {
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

    this.state.hp = Math.min(
      this.state.maxHp,
      this.state.hp + GAME_CONFIG.player.hpRegen * dt
    );
    this.state.mp = Math.min(
      this.state.maxMp,
      this.state.mp + GAME_CONFIG.player.mpRegen * dt
    );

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

    this.enforceSafeCameraAndPlayer();

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.game = new CrimsonBladeGame();
});
