// =========================================
// src/ui.js
// إدارة الواجهات، أشرطة الحالة، الحقيبة، وأقفال المهارات
// =========================================

import { GAME_CONFIG } from "./config.js";

export class UIManager {
  constructor(game) {
    this.game = game;
    this.state = game.state;

    // عناصر الواجهة الرئيسية
    this.elPlayerLevel = document.getElementById("hud-player-level");
    this.elWeaponName = document.getElementById("hud-weapon-name");
    this.elWeaponLevel = document.getElementById("hud-weapon-level");

    this.elHpFill = document.getElementById("hp-bar-fill");
    this.elHpText = document.getElementById("hp-text");
    this.elMpFill = document.getElementById("mp-bar-fill");
    this.elMpText = document.getElementById("mp-text");
    this.elXpFill = document.getElementById("xp-bar-fill");
    this.elXpText = document.getElementById("xp-text");

    this.elToast = document.getElementById("toast-banner");
    this.toastTimeout = null;

    // عناصر الحقيبة
    this.elInventoryModal = document.getElementById("inventory-modal");
    this.elInventoryGrid = document.getElementById("inventory-grid");
    this.elEqWeapon = document.getElementById("eq-weapon-label");
    this.elEqArmor = document.getElementById("eq-armor-label");
    this.elEqAccessory = document.getElementById("eq-accessory-label");
    this.elStatAtk = document.getElementById("stat-atk");
    this.elStatDef = document.getElementById("stat-def");
    this.elStatSpd = document.getElementById("stat-spd");

    // أغطية التهدئة
    this.elDashCooldown = document.getElementById("dash-cooldown");
    this.skillCooldownEls = {};
    document.querySelectorAll(".skill-btn").forEach((btn) => {
      const id = Number(btn.dataset.skill);
      this.skillCooldownEls[id] = btn.querySelector(".cooldown-overlay");
    });

    this.bindInventoryEvents();
  }

  bindInventoryEvents() {
    const openBtn = document.getElementById("btn-toggle-inventory");
    const closeBtn = document.getElementById("btn-close-inventory");

    if (openBtn) {
      openBtn.addEventListener("click", () => {
        this.openInventory();
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        this.closeInventory();
      });
    }

    if (this.elInventoryModal) {
      this.elInventoryModal.addEventListener("click", (e) => {
        if (e.target === this.elInventoryModal) {
          this.closeInventory();
        }
      });
    }
  }

  openInventory() {
    if (!this.game.isStarted) return;
    this.game.isPaused = true;
    this.renderInventory();
    this.elInventoryModal.classList.remove("hidden");
  }

  closeInventory() {
    this.elInventoryModal.classList.add("hidden");
    this.game.isPaused = false;
  }

  toggleItemEquip(itemId) {
    const item = GAME_CONFIG.itemsCatalog.find((i) => i.id === itemId);
    if (!item) return;

    if (item.slot === "weapon") {
      // السلاح الأساسي يبقى مجهزاً دائماً أو يتبدل بين السيوف
      if (this.state.equipped.weapon !== item.id) {
        this.state.equipped.weapon = item.id;
        this.showToast(`⚔️ تم تجهيز: ${item.name}`);
      }
    } else if (item.slot === "armor") {
      if (this.state.equipped.armor === item.id) {
        this.state.equipped.armor = null;
        this.showToast(`🛡️ تم خلع: ${item.name}`);
      } else {
        this.state.equipped.armor = item.id;
        this.showToast(`🛡️ تم ارتداء: ${item.name}`);
      }
    } else if (item.slot === "accessory") {
      if (this.state.equipped.accessory === item.id) {
        this.state.equipped.accessory = null;
        this.showToast(`💍 تم خلع: ${item.name}`);
      } else {
        this.state.equipped.accessory = item.id;
        this.showToast(`💍 تم تجهيز: ${item.name}`);
      }
    }

    this.game.character.updateEquipmentVisuals(this.state);
    this.refreshAll();
    this.renderInventory();
  }

  renderInventory() {
    const equippedWeaponItem = GAME_CONFIG.itemsCatalog.find(
      (i) => i.id === this.state.equipped.weapon
    );
    const equippedArmorItem = this.state.equipped.armor
      ? GAME_CONFIG.itemsCatalog.find((i) => i.id === this.state.equipped.armor)
      : null;
    const equippedAccessoryItem = this.state.equipped.accessory
      ? GAME_CONFIG.itemsCatalog.find((i) => i.id === this.state.equipped.accessory)
      : null;

    this.elEqWeapon.textContent = equippedWeaponItem
      ? `${equippedWeaponItem.name} (Lv.${this.state.weaponLevel})`
      : "لا يوجد";
    this.elEqArmor.textContent = equippedArmorItem
      ? equippedArmorItem.name
      : "بدون درع (زي رسمي)";
    this.elEqAccessory.textContent = equippedAccessoryItem
      ? equippedAccessoryItem.name
      : "لا يوجد";

    const stats = this.game.getComputedStats();
    this.elStatAtk.textContent = stats.atk;
    this.elStatDef.textContent = stats.def;
    this.elStatSpd.textContent = `${Math.round(stats.speedMultiplier * 100)}%`;

    this.elInventoryGrid.innerHTML = "";

    for (const itemId of this.state.ownedItemIds) {
      const item = GAME_CONFIG.itemsCatalog.find((i) => i.id === itemId);
      if (!item) continue;

      const isEquipped =
        this.state.equipped.weapon === item.id ||
        this.state.equipped.armor === item.id ||
        this.state.equipped.accessory === item.id;

      const card = document.createElement("div");
      card.className = `item-card ${isEquipped ? "equipped" : ""}`;

      const bonusParts = [];
      if (item.atkBonus) bonusParts.push(`+${item.atkBonus} هجوم`);
      if (item.defBonus) bonusParts.push(`+${item.defBonus} دفاع`);
      if (item.spdBonus) {
        const pct = Math.round(item.spdBonus * 100);
        bonusParts.push(`${pct > 0 ? "+" : ""}${pct}% سرعة`);
      }

      card.innerHTML = `
        <div class="item-name">${item.name}</div>
        <div class="item-desc">${item.desc}</div>
        ${bonusParts.length ? `<div class="item-desc">${bonusParts.join(" • ")}</div>` : ""}
        <div class="item-badge">${isEquipped ? "✓ ملبوس حالياً" : "اضغط للتجهيز"}</div>
      `;

      card.addEventListener("click", () => {
        this.toggleItemEquip(item.id);
      });

      this.elInventoryGrid.appendChild(card);
    }
  }

  refreshHudBars() {
    const hp = Math.ceil(this.state.hp);
    const maxHp = Math.ceil(this.state.maxHp);
    const mp = Math.floor(this.state.mp);
    const maxMp = Math.floor(this.state.maxMp);
    const xp = Math.floor(this.state.xp);
    const xpNext = Math.max(1, Math.floor(this.state.xpToNext));

    this.elPlayerLevel.textContent = this.state.level;
    this.elWeaponLevel.textContent = this.state.weaponLevel;

    const weaponItem = GAME_CONFIG.itemsCatalog.find(
      (i) => i.id === this.state.equipped.weapon
    );
    this.elWeaponName.textContent = weaponItem ? weaponItem.name : "سيف المبتدئ";

    const hpPct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
    const mpPct = Math.max(0, Math.min(100, (mp / Math.max(1, maxMp)) * 100));
    const xpPct = Math.max(0, Math.min(100, (xp / xpNext) * 100));

    this.elHpFill.style.width = `${hpPct}%`;
    this.elHpText.textContent = `${hp} / ${maxHp}`;

    this.elMpFill.style.width = `${mpPct}%`;
    this.elMpText.textContent = `${mp} / ${maxMp}`;

    this.elXpFill.style.width = `${xpPct}%`;
    this.elXpText.textContent = `${xp} / ${xpNext}`;
  }

  refreshSkillLocks() {
    for (const skill of GAME_CONFIG.skills) {
      const btn = document.getElementById(`btn-skill-${skill.id}`);
      if (!btn) continue;
      const tag = btn.querySelector(".lock-tag");
      const unlocked = this.state.weaponLevel >= skill.requiredWeaponLevel;

      if (unlocked) {
        btn.classList.remove("locked");
        if (tag) tag.textContent = `${skill.mpCost} MP`;
      } else {
        btn.classList.add("locked");
        if (tag) tag.textContent = `🔒 Lv.${skill.requiredWeaponLevel}`;
      }
    }
  }

  updateCooldowns() {
    const dashCd = this.game.player.dashCooldownTimer;
    const dashMax = GAME_CONFIG.player.dashCooldown;
    if (this.elDashCooldown && dashMax > 0) {
      const pct = Math.max(0, Math.min(100, (dashCd / dashMax) * 100));
      this.elDashCooldown.style.height = `${pct}%`;
    }

    for (const skill of GAME_CONFIG.skills) {
      const el = this.skillCooldownEls[skill.id];
      if (!el) continue;
      const ratio = this.game.combat.getCooldownRatio(skill.id);
      el.style.height = `${Math.round(ratio * 100)}%`;
    }
  }

  showToast(message) {
    if (!this.elToast) return;
    this.elToast.textContent = message;
    this.elToast.classList.remove("hidden");

    if (this.toastTimeout) {
      clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = setTimeout(() => {
      this.elToast.classList.add("hidden");
    }, 2400);
  }

  refreshAll() {
    this.refreshHudBars();
    this.refreshSkillLocks();
  }
}
