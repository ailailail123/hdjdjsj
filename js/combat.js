(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  G.Combat = {
    comboIndex: 0,
    attackTimer: 0,
    dashTimer: 0,
    invulnTimer: 0,
    slowMoTimer: 0,
    counterBuffTimer: 0,
    abilityCooldowns: [0, 0, 0, 0],

    basicAttack: function () {
      if (!G.PlayerEntity || this.attackTimer > 0) return;
      this.attackTimer = 0.28;
      this.comboIndex = (this.comboIndex + 1) % 3;

      const pPos = G.PlayerEntity.pos;
      const wDef = G.Arsenal.getWeaponDef(G.state.equippedWeaponId);
      const stats = G.Arsenal.getTotalStats();

      let nearest = null;
      let minD = 6.5;
      for (let i = 0; i < G.Entities.enemies.length; i++) {
        const d = G.Entities.enemies[i].pos.distanceTo(pPos);
        if (d < minD) { minD = d; nearest = G.Entities.enemies[i]; }
      }
      if (nearest) {
        const dx = nearest.pos.x - pPos.x;
        const dz = nearest.pos.z - pPos.z;
        G.PlayerEntity.yaw = Math.atan2(dx, dz);
        G.PlayerEntity.rig.root.rotation.y = G.PlayerEntity.yaw;
      }

      if (G.CustomCharLoader && G.CustomCharLoader.triggerSwordDraw) {
        G.CustomCharLoader.triggerSwordDraw();
      }
      G.PlayerEntity.swingTimer = 0.24;
      if (G.VFX) {
        G.VFX.slashArc(pPos, G.PlayerEntity.yaw, 0xdc143c, this.comboIndex === 2 ? 1.45 : 1.1);
        G.VFX.burst(pPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xff1e42, 10, 6, 0.35);
      }
      if (G.Audio) G.Audio.slash(this.comboIndex);

      const forward = new THREE.Vector3(Math.sin(G.PlayerEntity.yaw), 0, Math.cos(G.PlayerEntity.yaw));
      const range = this.comboIndex === 2 ? 4.3 : 3.6;

      for (let i = G.Entities.enemies.length - 1; i >= 0; i--) {
        const en = G.Entities.enemies[i];
        const toEn = en.pos.clone().sub(pPos);
        toEn.y = 0;
        const dist = toEn.length();
        if (dist <= range) {
          const dot = dist < 0.5 ? 1 : forward.dot(toEn.normalize());
          if (dot > 0.15) {
            const isCrit = Math.random() < stats.crit || this.counterBuffTimer > 0;
            const buffMult = this.counterBuffTimer > 0 ? 1.5 : 1.0;
            const mult = (this.comboIndex === 2 ? 1.35 : 1.0) * (isCrit ? 1.65 : 1.0) * buffMult;
            const dmg = Math.round(stats.atk * mult);
            G.Entities.damageEnemy(en, dmg, isCrit);
          }
        }
      }
    },

    dash: function () {
      if (!G.PlayerEntity || this.dashTimer > 0) return;
      if (G.state.player.sp < 20) return;
      G.state.player.sp -= 20;
      this.dashTimer = 0.28;
      this.invulnTimer = 0.42;

      // Perfect Dodge check when dodging out of a red telegraph!
      if (G.Entities && G.Entities.hasActiveTelegraphNear(G.PlayerEntity.pos)) {
        this.slowMoTimer = 0.75;
        this.counterBuffTimer = 3.0;
        if (G.VFX) G.VFX.spawnDamageText(G.PlayerEntity.pos, '⚡ مراوغة مثالية!', '#38bdf8');
      }

      if (G.Audio) G.Audio.dash();
      if (G.VFX) G.VFX.burst(G.PlayerEntity.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0x7dd3fc, 10, 5, 0.35);
    },

    usePotion: function (type) {
      const p = G.state.player;
      const stats = G.Arsenal.getTotalStats();
      if (type === 'hp') {
        if ((p.potionsHp || 0) <= 0) {
          if (G.UI) G.UI.toast('🧪 لا تملك جرعات شفاء! اشترِ من التاجرة ميرا في القرية.');
          return;
        }
        p.potionsHp--;
        const heal = Math.round(stats.maxHp * 0.45);
        p.hp = Math.min(stats.maxHp, p.hp + heal);
        if (G.VFX && G.PlayerEntity) {
          G.VFX.burst(G.PlayerEntity.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0x4ade80, 14, 6, 0.5);
          G.VFX.spawnDamageText(G.PlayerEntity.pos, '🧪 +' + heal, '#4ade80');
        }
      } else {
        if ((p.potionsMp || 0) <= 0) return;
        p.potionsMp--;
        p.mp = Math.min(stats.maxMp, p.mp + 50);
      }
      if (G.Audio) G.Audio.ui();
      G.saveGame();
      if (G.UI) G.UI.updateHUD();
    },

    useAbility: function (idx) {
      if (!G.state.unlockedAbilities[idx]) {
        if (G.UI) G.UI.toast('🔒 تُفتح هذه القدرة عبر التقدم في فصول القصة!');
        return;
      }
      if (this.abilityCooldowns[idx] > 0) return;
      const ab = G.ABILITIES[idx];
      if (!ab) return;
      if (G.state.player.mp < ab.mp) {
        if (G.UI) G.UI.toast('💧 طاقة المانا غير كافية!');
        return;
      }

      if (G.CustomCharLoader && G.CustomCharLoader.triggerSwordDraw) {
        G.CustomCharLoader.triggerSwordDraw();
      }
      G.state.player.mp -= ab.mp;
      this.abilityCooldowns[idx] = ab.cd;
      if (G.Audio) G.Audio.skill(idx);

      const pPos = G.PlayerEntity.pos;
      const stats = G.Arsenal.getTotalStats();
      const forward = new THREE.Vector3(Math.sin(G.PlayerEntity.yaw), 0, Math.cos(G.PlayerEntity.yaw));

      if (idx === 0) {
        this.dashTimer = 0.34;
        this.invulnTimer = 0.45;
        G.VFX.shockwave(pPos, 0x34d399, 5.5);
        G.VFX.burst(pPos.clone().add(new THREE.Vector3(0, 1, 0)), 0x34d399, 18, 9, 0.5);
        this.aoeDamage(pPos, 5.2, Math.round(stats.atk * 1.6));
      } else if (idx === 1) {
        G.VFX.slashArc(pPos, G.PlayerEntity.yaw, 0x38bdf8, 1.5);
        G.Entities.fireProjectile(
          pPos.clone().add(new THREE.Vector3(0, 1.2, 0)),
          forward,
          24,
          0x38bdf8,
          Math.round(stats.atk * 2.1),
          true
        );
      } else if (idx === 2) {
        const heal = Math.round(stats.maxHp * 0.35);
        G.state.player.hp = Math.min(stats.maxHp, G.state.player.hp + heal);
        G.VFX.spawnDamageText(pPos, '+' + heal + ' HP', '#4ade80');
        G.VFX.shockwave(pPos, 0x60a5fa, 7.5);
        G.VFX.burst(pPos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x93c5fd, 24, 9, 0.65);
        this.aoeDamage(pPos, 7.0, Math.round(stats.atk * 1.9));
      } else if (idx === 3) {
        G.VFX.shockwave(pPos, 0xfbbf24, 11.0);
        G.VFX.burst(pPos.clone().add(new THREE.Vector3(0, 3.5, 0)), 0xf472b6, 35, 13, 0.85);
        this.aoeDamage(pPos, 11.5, Math.round(stats.atk * 3.4));
      }
      if (G.UI) G.UI.updateHUD();
    },

    aoeDamage: function (center, radius, dmg) {
      for (let i = G.Entities.enemies.length - 1; i >= 0; i--) {
        const en = G.Entities.enemies[i];
        if (en.pos.distanceTo(center) <= radius) {
          G.Entities.damageEnemy(en, dmg, true);
        }
      }
    },

    damagePlayer: function (rawDmg) {
      if (this.invulnTimer > 0) return;
      const dmg = Math.max(4, Math.round(rawDmg - G.state.player.baseDef * 0.4));
      G.state.player.hp -= dmg;
      this.invulnTimer = 0.45;
      if (G.VFX && G.PlayerEntity) {
        G.VFX.spawnDamageText(G.PlayerEntity.pos, '-' + dmg, '#ef4444');
      }
      if (G.state.player.hp <= 0) {
        const stats = G.Arsenal.getTotalStats();
        G.state.player.hp = stats.maxHp;
        G.state.player.mp = stats.maxMp;
        if (G.PlayerEntity) {
          G.PlayerEntity.pos.set(0, G.WorldTerrain.getHeightAt(0, 10) + 1, 10);
        }
        if (G.UI) G.UI.toast('💫 تمت استعادة طاقتك في قرية إيثيريا!');
      }
      if (G.UI) G.UI.updateHUD();
    },

    gainXp: function (amount) {
      const p = G.state.player;
      p.xp += amount;
      while (p.xp >= p.xpNext) {
        p.xp -= p.xpNext;
        p.level++;
        p.skillPoints++;
        p.xpNext = Math.round(p.xpNext * 1.35);
        const stats = G.Arsenal.getTotalStats();
        p.maxHp = stats.maxHp;
        p.maxMp = stats.maxMp;
        p.hp = stats.maxHp;
        p.mp = stats.maxMp;
        if (G.Audio) G.Audio.levelUp();
        if (G.VFX && G.PlayerEntity) {
          G.VFX.burst(G.PlayerEntity.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xfbbf24, 28, 10, 0.8);
        }
        if (G.UI) G.UI.toast('🌟 ارتقيت إلى المستوى ' + p.level + '! (+1 نقطة مهارة)');
      }
      G.saveGame();
      if (G.UI) G.UI.updateHUD();
    },

    update: function (dt) {
      if (this.attackTimer > 0) this.attackTimer -= dt;
      if (this.dashTimer > 0) this.dashTimer -= dt;
      if (this.invulnTimer > 0) this.invulnTimer -= dt;
      if (this.slowMoTimer > 0) this.slowMoTimer -= dt;
      if (this.counterBuffTimer > 0) this.counterBuffTimer -= dt;
      for (let i = 0; i < 4; i++) {
        if (this.abilityCooldowns[i] > 0) {
          this.abilityCooldowns[i] = Math.max(0, this.abilityCooldowns[i] - dt);
        }
      }

      const stats = G.Arsenal.getTotalStats();
      G.state.player.maxHp = stats.maxHp;
      G.state.player.maxMp = stats.maxMp;
      G.state.player.mp = Math.min(stats.maxMp, G.state.player.mp + (4 + G.state.skills.arcane * 1.5) * dt);
      G.state.player.sp = Math.min(G.state.player.maxSp, G.state.player.sp + 18 * dt);
    }
  };
})();
