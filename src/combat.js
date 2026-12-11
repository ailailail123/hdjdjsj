// =========================================
// src/combat.js
// نظام القتال بالسيف والقدرات المقفلة مع تلفيل السلاح
// =========================================

import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";

export class CombatSystem {
  constructor(game) {
    this.game = game;
    this.char = game.character;
    this.state = game.state;

    this.basicAttackCooldown = 0;
    this.basicAttackInterval = 0.42;
    this.lastHitTime = -99999;

    // خريطة أوقات التهدئة للمهارات حسب id المهارة
    this.skillCooldowns = {};
    for (const sk of GAME_CONFIG.skills) {
      this.skillCooldowns[sk.id] = 0;
    }

    // المؤثرات البصرية للضربات والمهارات
    this.activeEffects = [];

    this.bindCombatInputs();
  }

  bindCombatInputs() {
    const attackBtn = document.getElementById("btn-attack");
    if (attackBtn) {
      attackBtn.addEventListener("click", () => {
        this.triggerBasicAttack();
      });
    }

    const skillButtons = document.querySelectorAll(".skill-btn");
    skillButtons.forEach((btn) => {
      const skillId = Number(btn.dataset.skill);
      btn.addEventListener("click", () => {
        this.triggerSkill(skillId);
      });
    });

    window.addEventListener("keydown", (e) => {
      if (!this.game.isStarted || this.game.isPaused) return;
      if (e.code === "KeyJ" || e.code === "Space") {
        this.triggerBasicAttack();
      } else if (e.code === "Digit1") {
        this.triggerSkill(1);
      } else if (e.code === "Digit2") {
        this.triggerSkill(2);
      } else if (e.code === "Digit3") {
        this.triggerSkill(3);
      }
    });
  }

  getForwardDirection() {
    const yaw = this.char.root.rotation.y;
    return new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  }

  spawnSlashEffect(origin, forward, radius, colorHex, scaleY = 0.25) {
    const geo = new THREE.RingGeometry(radius * 0.45, radius, 28, 1, -Math.PI * 0.45, Math.PI * 0.9);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(origin.x + forward.x * 0.6, 1.05, origin.z + forward.z * 0.6);
    mesh.rotation.y = Math.atan2(forward.x, forward.z) - Math.PI / 2;
    mesh.scale.set(1, scaleY, 1);

    this.game.scene.add(mesh);
    this.activeEffects.push({
      mesh,
      mat,
      life: 0.24,
      maxLife: 0.24,
      expandSpeed: 3.2,
    });
  }

  dealAreaDamage(center, forward, range, damageAmount) {
    this.lastHitTime = performance.now();
    const hitAny = this.game.monsters.applyDamageInCone(
      center,
      forward,
      range,
      damageAmount
    );
    return hitAny;
  }

  triggerBasicAttack() {
    if (!this.game.isStarted || this.game.isPaused) return;
    if (this.basicAttackCooldown > 0) return;

    this.basicAttackCooldown = this.basicAttackInterval;
    this.char.triggerAttackSwing();

    const stats = this.game.getComputedStats();
    const forward = this.getForwardDirection();
    const origin = this.char.root.position;

    // لون موجة الضربة يتغير حسب مستوى السلاح
    const slashColor =
      this.state.weaponLevel >= 4
        ? 0xf97316
        : this.state.weaponLevel >= 2
        ? 0x38bdf8
        : 0xe2e8f0;

    this.spawnSlashEffect(origin, forward, 2.5, slashColor, 0.2);

    // حساب ضرر السيف الأساسي
    const levelBonus = 1 + (this.state.weaponLevel - 1) * 0.14;
    const finalDamage = Math.round(stats.atk * levelBonus);

    this.dealAreaDamage(origin, forward, 2.85, finalDamage);
  }

  triggerSkill(skillId) {
    if (!this.game.isStarted || this.game.isPaused) return;

    const skill = GAME_CONFIG.skills.find((s) => s.id === skillId);
    if (!skill) return;

    // التحقق من فتح القدرة عبر تلفيل السلاح
    if (this.state.weaponLevel < skill.requiredWeaponLevel) {
      this.game.ui.showToast(
        `🔒 القدرة (${skill.name}) مقفلة — طوّر السلاح إلى Lv.${skill.requiredWeaponLevel}`
      );
      return;
    }

    // التحقق من وقت التهدئة
    if (this.skillCooldowns[skill.id] > 0) {
      return;
    }

    // التحقق من الطاقة السحرية MP
    if (this.state.mp < skill.mpCost) {
      this.game.ui.showToast("💧 الطاقة السحرية (MP) غير كافية!");
      return;
    }

    this.state.mp -= skill.mpCost;
    this.skillCooldowns[skill.id] = skill.cooldown;
    this.char.triggerAttackSwing();

    const stats = this.game.getComputedStats();
    const forward = this.getForwardDirection();
    const origin = this.char.root.position;

    // اندفاع قصير للأمام مع المهارة
    origin.x += forward.x * 1.35;
    origin.z += forward.z * 1.35;
    this.game.world.resolveCollisions(origin, 0.45);

    this.spawnSlashEffect(origin, forward, skill.range * 0.65, skill.color, 0.45);

    const skillDamage = Math.round(stats.atk * skill.damageMultiplier);
    this.dealAreaDamage(origin, forward, skill.range, skillDamage);

    this.game.ui.showToast(`${skill.icon} ${skill.name}!`);
    this.game.ui.refreshAll();
  }

  getCooldownRatio(skillId) {
    const skill = GAME_CONFIG.skills.find((s) => s.id === skillId);
    if (!skill || !skill.cooldown) return 0;
    const rem = this.skillCooldowns[skillId] || 0;
    return Math.max(0, Math.min(1, rem / skill.cooldown));
  }

  update(dt) {
    if (this.basicAttackCooldown > 0) {
      this.basicAttackCooldown = Math.max(0, this.basicAttackCooldown - dt);
    }

    for (const key of Object.keys(this.skillCooldowns)) {
      if (this.skillCooldowns[key] > 0) {
        this.skillCooldowns[key] = Math.max(0, this.skillCooldowns[key] - dt);
      }
    }

    // تحديث وتلاشي المؤثرات البصرية
    for (let i = this.activeEffects.length - 1; i >= 0; i--) {
      const fx = this.activeEffects[i];
      fx.life -= dt;
      const progress = 1 - Math.max(0, fx.life / fx.maxLife);
      const s = 1 + progress * fx.expandSpeed * 0.25;
      fx.mesh.scale.set(s, fx.mesh.scale.y, s);
      fx.mat.opacity = (1 - progress) * 0.85;

      if (fx.life <= 0) {
        this.game.scene.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        fx.mat.dispose();
        this.activeEffects.splice(i, 1);
      }
    }
  }
}
