// =========================================
// src/main.js
// نقطة التشغيل الرئيسية وحلقة التحديث
// =========================================

import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";
import { createForestWorld } from "./world.js";
import { createAnimeCharacter } from "./character.js";
import { PlayerController } from "./player.js";
import { CombatSystem } from "./combat.js";
import { MonsterSystem } from "./monsters.js";
import { UIManager } from "./ui.js";

class CrimsonSoulsGame {
  constructor() {
    this.canvas = document.getElementById("game-canvas");
    this.clock = new THREE.Clock();
    this.isStarted = false;
    this.isPaused = false;
    this.introTime = 0;

    // الحالة المركزية للاعب والمعدات
    this.state = {
      level: GAME_CONFIG.player.baseLevel,
      xp: 0,
      xpToNext: GAME_CONFIG.progression.baseXpToNextLevel,

      weaponLevel: 1,
      weaponXp: 0,
      weaponXpToNext: GAME_CONFIG.progression.weaponXpToNextLevel,

      hp: GAME_CONFIG.player.baseHp,
      maxHp: GAME_CONFIG.player.baseHp,
      mp: GAME_CONFIG.player.baseMp,
      maxMp: GAME_CONFIG.player.baseMp,

      ownedItemIds: [
        "starter_blade",
        "crimson_katana",
        "iron_pauldrons",
        "shadow_mantle",
        "wind_charm",
      ],
      equipped: {
        weapon: "starter_blade",
        armor: null,
        accessory: null,
      },
    };

    this.initRendererAndScene();
    this.initIntroSequence();
  }

  initRendererAndScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(GAME_CONFIG.world.fogColor);
    this.scene.fog = new THREE.Fog(
      GAME_CONFIG.world.fogColor,
      GAME_CONFIG.world.fogNear,
      GAME_CONFIG.world.fogFar
    );

    const width = window.innerWidth;
    const height = window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 160);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    // تحديد الدقة القصوى عند 2 لضمان سلاسة الأداء على الآيباد
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    // بناء عالم الغابة والشخصية والأنظمة
    this.world = createForestWorld(this.scene);
    this.character = createAnimeCharacter(this.scene, this.state);

    this.ui = new UIManager(this);
    this.combat = new CombatSystem(this);
    this.monsters = new MonsterSystem(this);
    this.player = new PlayerController(this);

    this.character.updateEquipmentVisuals(this.state);
    this.ui.refreshAll();

    window.addEventListener("resize", () => this.onResize());
  }

  initIntroSequence() {
    const loadingBarFill = document.getElementById("loading-bar-fill");
    const loadingText = document.getElementById("loading-text");
    const loadingBox = document.getElementById("loading-box");
    const startBtn = document.getElementById("start-game-btn");
    const overlay = document.getElementById("intro-overlay");
    const hud = document.getElementById("hud-layer");

    let progress = 0;
    const interval = setInterval(() => {
      progress += 14;
      if (progress >= 100) {
        progress = 100;
        clearInterval(interval);
        loadingBarFill.style.width = "100%";
        loadingText.textContent = "اكتمل التحميل — 100%";
        setTimeout(() => {
          loadingBox.classList.add("hidden");
          startBtn.classList.remove("hidden");
        }, 250);
      } else {
        loadingBarFill.style.width = `${progress}%`;
        loadingText.textContent = `جاري تهيئة الغابة والشخصية... ${progress}%`;
      }
    }, 90);

    startBtn.addEventListener("click", () => {
      this.isStarted = true;
      overlay.classList.add("fade-out");
      hud.classList.remove("hidden");
      this.player.resetCameraBehindPlayer();
      this.ui.showToast("مرحباً بك في الغابة — سيف المستوى 1 جاهز!");
    });
  }

  getComputedStats() {
    let atk = GAME_CONFIG.player.baseAtk + (this.state.level - 1) * 4 + (this.state.weaponLevel - 1) * 5;
    let def = GAME_CONFIG.player.baseDef + (this.state.level - 1) * 2;
    let speedMultiplier = 1.0;

    const equippedList = [
      this.state.equipped.weapon,
      this.state.equipped.armor,
      this.state.equipped.accessory,
    ];

    for (const itemId of equippedList) {
      if (!itemId) continue;
      const item = GAME_CONFIG.itemsCatalog.find((i) => i.id === itemId);
      if (!item) continue;
      atk += item.atkBonus || 0;
      def += item.defBonus || 0;
      speedMultiplier += item.spdBonus || 0;
    }

    speedMultiplier = Math.max(0.75, Math.min(1.6, speedMultiplier));
    return { atk, def, speedMultiplier };
  }

  gainXp(amount) {
    this.state.xp += amount;

    while (this.state.xp >= this.state.xpToNext) {
      this.state.xp -= this.state.xpToNext;
      this.state.level += 1;
      this.state.xpToNext = Math.round(
        this.state.xpToNext * GAME_CONFIG.progression.xpGrowthFactor
      );
      this.state.maxHp += 15;
      this.state.maxMp += 10;
      this.state.hp = this.state.maxHp;
      this.state.mp = this.state.maxMp;
      this.ui.showToast(`🎉 ارتقيت إلى المستوى ${this.state.level}!`);
    }

    this.gainWeaponXp(GAME_CONFIG.progression.weaponXpPerKill);
    this.ui.refreshAll();
  }

  gainWeaponXp(amount) {
    this.state.weaponXp += amount;
    let unlockedSkillName = null;

    while (this.state.weaponXp >= this.state.weaponXpToNext) {
      this.state.weaponXp -= this.state.weaponXpToNext;
      this.state.weaponLevel += 1;
      this.state.weaponXpToNext = Math.round(
        this.state.weaponXpToNext * GAME_CONFIG.progression.weaponXpGrowth
      );

      // التحقق إذا فتح تلفيل السلاح قدرة جديدة
      const newlyUnlocked = GAME_CONFIG.skills.find(
        (sk) => sk.requiredWeaponLevel === this.state.weaponLevel
      );
      if (newlyUnlocked) {
        unlockedSkillName = `${newlyUnlocked.icon} ${newlyUnlocked.name}`;
      }
    }

    if (unlockedSkillName) {
      this.ui.showToast(`⚔️ السلاح Lv.${this.state.weaponLevel} — فُتحت قدرة: ${unlockedSkillName}!`);
    } else if (amount > 0) {
      this.ui.showToast(`+${amount} خبرة سلاح (Lv.${this.state.weaponLevel})`);
    }
  }

  damagePlayer(rawAmount) {
    if (this.player.isDashing || this.state.hp <= 0) return;
    const stats = this.getComputedStats();
    const mitigated = Math.max(2, Math.round(rawAmount - stats.def * 0.45));
    this.state.hp = Math.max(0, this.state.hp - mitigated);
    this.combat.lastHitTime = performance.now();

    if (this.state.hp <= 0) {
      this.ui.showToast("💀 سقطت في الغابة — جاري الإحياء...");
      setTimeout(() => {
        this.state.hp = this.state.maxHp;
        this.state.mp = this.state.maxMp;
        this.character.root.position.set(0, 0, 0);
        this.ui.refreshAll();
        this.ui.showToast("✨ تم إحياؤك عند نقطة البداية");
      }, 1800);
    }

    this.ui.refreshAll();
  }

  onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  update(dt) {
    this.world.update(dt);

    if (!this.isStarted) {
      // كاميرا استعراضية حول الشخصية في الغابة أثناء شاشة الدخول
      this.introTime += dt * 0.45;
      const charPos = this.character.root.position;
      const radius = 4.6;
      this.camera.position.set(
        charPos.x + Math.sin(this.introTime) * radius,
        charPos.y + 1.55,
        charPos.z + Math.cos(this.introTime) * radius
      );
      this.camera.lookAt(charPos.x, charPos.y + 1.15, charPos.z);
      this.character.updateAnimation(dt, false, false);
      return;
    }

    if (this.isPaused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // تجديد الطاقة السحرية والصحة تدريجياً خارج القتال
    const inCombat = performance.now() - this.combat.lastHitTime < 4500;
    if (this.state.mp < this.state.maxMp) {
      this.state.mp = Math.min(
        this.state.maxMp,
        this.state.mp + GAME_CONFIG.player.mpRegenPerSec * dt
      );
    }
    if (!inCombat && this.state.hp < this.state.maxHp) {
      this.state.hp = Math.min(
        this.state.maxHp,
        this.state.hp + GAME_CONFIG.player.hpRegenOutOfCombat * dt
      );
    }

    this.player.update(dt);
    this.combat.update(dt);
    this.monsters.update(dt);
    this.ui.updateCooldowns();
  }

  start() {
    const loop = () => {
      requestAnimationFrame(loop);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }
}

const game = new CrimsonSoulsGame();
game.start();
