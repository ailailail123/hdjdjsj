// ============================================================================
// abilities.js — قدرات ماكيما المدمرة: السلاسل الطويلة + السحب + التحليق + بانغ + السحق
// ============================================================================
import * as THREE from 'three';

export const ABILITY_CONFIG = {
  SWORD: {
    durations: [0.34, 0.36, 0.48],
    baseDamages: [30, 40, 68],
    hitRadii: [2.2, 2.2, 3.1],
    lungeSpeeds: [4.2, 4.2, 7.2],
    critChance: 0.28,
    critMultiplier: 1.5,
    autoAimRange: 4.6
  },
  BANG: {
    name: '👈 بانغ! (سحق الفراغ)',
    cooldown: 3.5,
    poseDuration: 0.52,
    range: 36.0,
    beamRadius: 2.8,
    damage: 145,
    wallSlamBonus: 45,
    knockback: 12.0,
    stunDuration: 1.1,
    recoilSpeed: 5.5,
    autoAimRange: 32.0
  },
  CHAINS: {
    name: '⛓️ سلاسل السيطرة والتحليق',
    cooldown: 7.0,
    poseDuration: 0.58,
    radius: 26.0,
    maxTargets: 8,
    initialDamage: 42,
    drainDps: 24,
    healPerSecPerTarget: 9,
    pullSpeed: 4.8,
    bindDuration: 3.4,
    levitateDuration: 6.5
  },
  CRUSH: {
    name: '🩸 السحق السماوي',
    cooldown: 9.0,
    poseDuration: 0.78,
    radius: 22.0,
    damage: 210,
    knockback: 4.5,
    stunDuration: 2.2,
    crushDuration: 0.75
  }
};

export class MakimaAbilitySystem {
  constructor({ sound, effects, character, npcManager, callbacks = {} }) {
    this.sound = sound;
    this.effects = effects;
    this.character = character;
    this.npcManager = npcManager;
    this.cb = callbacks;

    this.attackTimer = 0;
    this.attackDuration = 0;
    this.comboStep = 0;
    this.comboWindowTimer = 0;
    this.queuedNextAttack = false;
    this.hitTargetsThisSwing = new Set();

    this.skillPoseType = null;
    this.skillPoseTimer = 0;
    this.cooldowns = { bang: 0, chains: 0, crush: 0 };

    // حالة التحليق في الهواء والأعداء المقيّدين بالسلاسل
    this.levitateTimer = 0;
    this.tetheredEnemies = [];
    this.drainTickTimer = 0;

    this.totalComboHits = 0;
    this.comboDisplayTimer = 0;
  }

  isCastingSkill() {
    return this.skillPoseTimer > 0;
  }

  isAttacking() {
    return this.attackTimer > 0;
  }

  isLevitating() {
    return this.levitateTimer > 0;
  }

  getCombatAnimState() {
    if (this.skillPoseTimer > 0 && this.skillPoseType) {
      const labels = {
        BANG: '👈 بانغ!',
        CHAINS: '⛓️ سيطرة سماوية',
        CRUSH: '🩸 سحق سماوي'
      };
      return {
        active: true,
        state: this.skillPoseType,
        arabicLabel: labels[this.skillPoseType] || 'قدرة',
        comboStep: this.comboStep,
        attackProgress: 0
      };
    }

    if (this.attackTimer > 0) {
      const progress = this.attackDuration > 0 ? (1 - this.attackTimer / this.attackDuration) : 0;
      return {
        active: true,
        state: 'ATTACK',
        arabicLabel: `ضربة سيف ${this.comboStep}`,
        comboStep: this.comboStep,
        attackProgress: progress
      };
    }

    return {
      active: false,
      state: null,
      arabicLabel: null,
      comboStep: this.comboStep,
      attackProgress: 0
    };
  }

  registerComboHit() {
    this.totalComboHits++;
    this.comboDisplayTimer = 3.2;
    if (this.cb.onComboUpdate) this.cb.onComboUpdate(this.totalComboHits);
  }

  // ==========================================================================
  // 1. الضربة الثلاثية بالسيف القرمزي
  // ==========================================================================
  triggerAttack(playerPos, facingAngle, onImpulse) {
    if (this.skillPoseTimer > 0) return;

    if (this.attackTimer > 0) {
      if (this.attackTimer < this.attackDuration * 0.72 && this.comboStep < 3) {
        this.queuedNextAttack = true;
      }
      return;
    }

    this.startComboSwing(playerPos, facingAngle, onImpulse);
  }

  startComboSwing(playerPos, facingAngle, onImpulse) {
    const cfg = ABILITY_CONFIG.SWORD;
    this.comboStep = (this.comboWindowTimer > 0 && this.comboStep < 3) ? this.comboStep + 1 : 1;
    this.attackDuration = cfg.durations[this.comboStep - 1];
    this.attackTimer = this.attackDuration;
    this.comboWindowTimer = 0.85;
    this.queuedNextAttack = false;
    this.hitTargetsThisSwing.clear();

    let newFacing = facingAngle;
    const activeNPCs = this.npcManager ? this.npcManager.getActiveNPCs() : [];
    let nearestNPC = null;
    let minDist = cfg.autoAimRange;

    for (const npc of activeNPCs) {
      const dist = playerPos.distanceTo(npc.group.position);
      if (dist < minDist) {
        minDist = dist;
        nearestNPC = npc;
      }
    }

    if (nearestNPC) {
      const toTarget = nearestNPC.group.position.clone().sub(playerPos);
      newFacing = Math.atan2(toTarget.x, toTarget.z);
    }

    const lungeSpeed = cfg.lungeSpeeds[this.comboStep - 1];
    if (onImpulse) {
      onImpulse({
        facingAngle: newFacing,
        velX: Math.sin(newFacing) * lungeSpeed,
        velZ: Math.cos(newFacing) * lungeSpeed
      });
    }

    if (this.comboStep === 3 && this.effects) {
      this.effects.spawnShockwaveRing(playerPos, 0xfacc15, 3.8);
      this.effects.spawnSparks(playerPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 0xef4444, 18);
    }
    if (this.sound) this.sound.playSlash(this.comboStep);
  }

  checkSwordCollisions(playerPos) {
    if (this.attackTimer <= 0 || !this.character || !this.npcManager) return;

    const progress = 1 - this.attackTimer / this.attackDuration;
    if (progress < 0.14 || progress > 0.86) return;

    const cfg = ABILITY_CONFIG.SWORD;
    const { tip } = this.character.getSwordWorldSegment();
    const hitRadius = cfg.hitRadii[this.comboStep - 1];
    const activeNPCs = this.npcManager.getActiveNPCs();

    let hitAny = false;

    for (const npc of activeNPCs) {
      if (this.hitTargetsThisSwing.has(npc.id)) continue;

      const npcCenter = npc.group.position.clone().add(new THREE.Vector3(0, 1.0, 0));
      const distTip = tip.distanceTo(npcCenter);
      const distPlayer = playerPos.distanceTo(npc.group.position);

      if (distTip <= hitRadius || distPlayer <= hitRadius * 0.95) {
        hitAny = true;
        this.hitTargetsThisSwing.add(npc.id);

        const isCrit = this.comboStep === 3 || Math.random() < cfg.critChance;
        const baseDmg = cfg.baseDamages[this.comboStep - 1];
        const finalDmg = isCrit ? Math.round(baseDmg * cfg.critMultiplier) : baseDmg;

        this.npcManager.applyDamage(npc, finalDmg, playerPos, 0.75, 0.35);
        this.registerComboHit();

        const popupPos = npcCenter.clone().add(new THREE.Vector3(0, 0.75, 0));
        if (this.effects) {
          this.effects.spawnSparks(popupPos, isCrit ? 0xfacc15 : 0xef4444, isCrit ? 26 : 14);
        }
        if (this.sound) this.sound.playHit(isCrit);
        if (this.cb.onHitstop) this.cb.onHitstop(isCrit ? 0.055 : 0.03);
        if (this.cb.onShake) this.cb.onShake(isCrit ? 0.18 : 0.09);
        if (this.cb.onDamagePopup) {
          this.cb.onDamagePopup(popupPos, isCrit ? `حرج! -${finalDmg}` : `-${finalDmg}`, isCrit ? 'crit' : 'normal');
        }
      }
    }

    if (hitAny) {
      this.attackTimer = Math.min(this.attackTimer, this.attackDuration * 0.14);
    }
  }

  // ==========================================================================
  // 2. قدرة (بانغ!) المدمرة: شعاع 36 متر + قذف عنيف + ضرر ارتطام بالجدران
  // ==========================================================================
  triggerBang(playerPos, facingAngle, onImpulse) {
    if (this.cooldowns.bang > 0) return false;

    const cfg = ABILITY_CONFIG.BANG;
    this.cooldowns.bang = cfg.cooldown;
    this.skillPoseType = 'BANG';
    this.skillPoseTimer = cfg.poseDuration;
    this.attackTimer = 0;

    if (this.sound) this.sound.playBang();
    if (this.cb.onBanner) this.cb.onBanner(cfg.name);
    if (this.cb.onFlash) this.cb.onFlash('rgba(239, 68, 68, 0.38)');
    if (this.cb.onShake) this.cb.onShake(0.42);
    if (this.cb.onHitstop) this.cb.onHitstop(0.065);

    let aimAngle = facingAngle;
    const forward = new THREE.Vector3(Math.sin(facingAngle), 0, Math.cos(facingAngle));
    const activeNPCs = this.npcManager ? this.npcManager.getActiveNPCs() : [];

    let bestTarget = null;
    let bestDist = cfg.autoAimRange;
    for (const npc of activeNPCs) {
      const toNpc = npc.group.position.clone().sub(playerPos);
      toNpc.y = 0;
      const dist = toNpc.length();
      if (dist > 0.1 && dist < bestDist && toNpc.normalize().dot(forward) > 0.35) {
        bestDist = dist;
        bestTarget = npc;
      }
    }
    if (bestTarget) {
      const aimVec = bestTarget.group.position.clone().sub(playerPos);
      aimAngle = Math.atan2(aimVec.x, aimVec.z);
    }

    const dir = new THREE.Vector3(Math.sin(aimAngle), 0, Math.cos(aimAngle));
    const muzzlePos = playerPos.clone().add(new THREE.Vector3(0, 1.32, 0)).addScaledVector(dir, 0.85);

    if (onImpulse) {
      onImpulse({
        facingAngle: aimAngle,
        velX: -dir.x * cfg.recoilSpeed,
        velZ: -dir.z * cfg.recoilSpeed
      });
    }

    if (this.effects) {
      this.effects.spawnBangBeam(muzzlePos, dir, cfg.range);
      this.effects.spawnShockwaveRing(playerPos, 0xef4444, 4.2);
      this.effects.spawnShockwaveRing(playerPos, 0xfacc15, 2.8);
    }

    for (const npc of activeNPCs) {
      const rel = npc.group.position.clone().sub(playerPos);
      rel.y = 0;
      const along = rel.dot(dir);
      if (along > 0 && along <= cfg.range) {
        const perpDist = Math.sqrt(Math.max(0, rel.lengthSq() - along * along));
        if (perpDist <= cfg.beamRadius) {
          const res = this.npcManager.applyDamage(npc, cfg.damage, playerPos, cfg.knockback, cfg.stunDuration);
          let totalDmg = cfg.damage;

          // ضرر إضافي إذا قذفت قوة بانغ العدو ليصطدم بجدار مبنى!
          if (res.hitWall && npc.hp > 0) {
            this.npcManager.applyDamage(npc, cfg.wallSlamBonus, playerPos, 0, 0.5);
            totalDmg += cfg.wallSlamBonus;
          }

          this.registerComboHit();

          const hitPos = npc.group.position.clone().add(new THREE.Vector3(0, 1.75, 0));
          if (this.effects) {
            this.effects.spawnSparks(hitPos, 0xfacc15, 30);
            this.effects.spawnDebris(npc.group.position, 8);
            this.effects.spawnShockwaveRing(npc.group.position, 0xfacc15, 4.4);
          }
          if (this.cb.onDamagePopup) {
            this.cb.onDamagePopup(
              hitPos,
              res.hitWall ? `تحطيم جدار! -${totalDmg}` : `بانغ! -${totalDmg}`,
              'crit'
            );
          }
        }
      }
    }

    return true;
  }

  // ==========================================================================
  // 3. سلاسل السيطرة الحقيقية + السحب + تفعيل التحليق في الهواء
  // ==========================================================================
  triggerControlChains(playerPos) {
    if (this.cooldowns.chains > 0) return false;

    const cfg = ABILITY_CONFIG.CHAINS;
    this.cooldowns.chains = cfg.cooldown;
    this.skillPoseType = 'CHAINS';
    this.skillPoseTimer = cfg.poseDuration;
    this.attackTimer = 0;

    // تفعيل التحليق السماوي لماكيما + إظهار هالة السيطرة خلفها
    this.levitateTimer = cfg.levitateDuration;
    if (this.character) {
      this.character.setControlHalo(true);
    }

    if (this.sound) this.sound.playChains();
    if (this.cb.onBanner) this.cb.onBanner(cfg.name);
    if (this.cb.onFlash) this.cb.onFlash('rgba(185, 28, 28, 0.25)');
    if (this.cb.onShake) this.cb.onShake(0.24);
    if (this.effects) {
      this.effects.spawnShockwaveRing(playerPos, 0xdc2626, 5.5);
      this.effects.spawnShockwaveRing(playerPos, 0xfacc15, 3.6);
    }

    // اختيار أقرب الأعداء في دائرة 26 متر وتقييدهم بسلاسل 3D حقيقية
    const activeNPCs = this.npcManager ? this.npcManager.getActiveNPCs() : [];
    const sortedTargets = activeNPCs
      .map((npc) => ({ npc, dist: playerPos.distanceTo(npc.group.position) }))
      .filter((item) => item.dist <= cfg.radius)
      .sort((a, b) => a.dist - b.dist)
      .slice(0, cfg.maxTargets);

    this.tetheredEnemies = [];
    this.drainTickTimer = 0.5;

    for (const { npc } of sortedTargets) {
      if (this.effects) {
        this.effects.spawnControlChain(playerPos, npc, cfg.bindDuration);
      }
      this.npcManager.applyDamage(npc, cfg.initialDamage, playerPos, 0, cfg.bindDuration);
      this.registerComboHit();

      this.tetheredEnemies.push({
        npc,
        remainingBind: cfg.bindDuration
      });

      const hitPos = npc.group.position.clone().add(new THREE.Vector3(0, 1.7, 0));
      if (this.effects) {
        this.effects.spawnSparks(hitPos, 0xef4444, 18);
      }
      if (this.cb.onDamagePopup) {
        this.cb.onDamagePopup(hitPos, `تقييد! -${cfg.initialDamage}`, 'normal');
      }
    }

    return true;
  }

  // ==========================================================================
  // 4. السحق السماوي: دائرة طقوس 22م + أعمدة ضوء + سحق الأعداء في الأرض
  // ==========================================================================
  triggerOrbitalCrush(playerPos) {
    if (this.cooldowns.crush > 0) return false;

    const cfg = ABILITY_CONFIG.CRUSH;
    this.cooldowns.crush = cfg.cooldown;
    this.skillPoseType = 'CRUSH';
    this.skillPoseTimer = cfg.poseDuration;
    this.attackTimer = 0;

    if (this.sound) this.sound.playCrush();
    if (this.cb.onBanner) this.cb.onBanner(cfg.name);
    if (this.cb.onFlash) this.cb.onFlash('rgba(127, 29, 29, 0.48)');
    if (this.cb.onShake) this.cb.onShake(0.52);
    if (this.cb.onHitstop) this.cb.onHitstop(0.08);

    if (this.effects) {
      this.effects.spawnOrbitalCrushDomain(playerPos, cfg.radius);
      this.effects.spawnShockwaveRing(playerPos, 0xfacc15, 7.2);
      this.effects.spawnShockwaveRing(playerPos, 0xef4444, 5.2);
    }

    const activeNPCs = this.npcManager ? this.npcManager.getActiveNPCs() : [];
    for (const npc of activeNPCs) {
      const dist = playerPos.distanceTo(npc.group.position);
      if (dist <= cfg.radius) {
        this.npcManager.applyDamage(
          npc,
          cfg.damage,
          playerPos,
          cfg.knockback,
          cfg.stunDuration,
          cfg.crushDuration
        );
        this.registerComboHit();

        const hitPos = npc.group.position.clone().add(new THREE.Vector3(0, 1.75, 0));
        if (this.effects) {
          this.effects.spawnJudgmentPillar(npc.group.position);
          this.effects.spawnSparks(hitPos, 0xfacc15, 28);
          this.effects.spawnShockwaveRing(npc.group.position, 0xef4444, 3.6);
        }
        if (this.cb.onDamagePopup) {
          this.cb.onDamagePopup(hitPos, `سحق سماوي! -${cfg.damage}`, 'crit');
        }
      }
    }

    return true;
  }

  cancelActionsOnDash() {
    this.skillPoseTimer = 0;
    this.skillPoseType = null;
    this.attackTimer = 0;
    this.queuedNextAttack = false;
  }

  // ==========================================================================
  // 5. حلقة التحديث: سحب الأعداء بالسلاسل + امتصاص صحتهم + تحديث التحليق
  // ==========================================================================
  update(dt, playerPos, facingAngle, onImpulse) {
    for (const key of Object.keys(this.cooldowns)) {
      if (this.cooldowns[key] > 0) {
        this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt);
      }
    }
    if (this.cb.onCooldownUpdate) {
      this.cb.onCooldownUpdate(this.cooldowns);
    }

    // تحديث مدة التحليق في الهواء
    if (this.levitateTimer > 0) {
      this.levitateTimer = Math.max(0, this.levitateTimer - dt);
      if (this.levitateTimer === 0 && this.character) {
        this.character.setControlHalo(false);
      }
    }

    // تحديث سحب الأعداء المقيدين بالسلاسل وامتصاص طاقتهم
    if (this.tetheredEnemies.length > 0) {
      const cfg = ABILITY_CONFIG.CHAINS;
      this.drainTickTimer -= dt;
      const shouldDrainTick = this.drainTickTimer <= 0;
      if (shouldDrainTick) this.drainTickTimer = 0.5;

      let totalHealThisTick = 0;

      for (let i = this.tetheredEnemies.length - 1; i >= 0; i--) {
        const entry = this.tetheredEnemies[i];
        entry.remainingBind -= dt;

        if (entry.remainingBind <= 0 || !entry.npc || entry.npc.hp <= 0) {
          if (entry.npc && entry.npc.hp > 0 && this.effects) {
            this.effects.spawnShockwaveRing(entry.npc.group.position, 0xef4444, 2.2);
          }
          this.tetheredEnemies.splice(i, 1);
          continue;
        }

        // سحب العدو باستمرار نحو ماكيما أثناء التحليق!
        if (this.npcManager) {
          this.npcManager.pullNPCToward(entry.npc, playerPos, cfg.pullSpeed, dt);
        }

        // ضرر امتصاص مستمر كل نصف ثانية مع شفاء ماكيما
        if (shouldDrainTick && this.npcManager) {
          const tickDmg = Math.round(cfg.drainDps * 0.5);
          this.npcManager.applyDamage(entry.npc, tickDmg, playerPos, 0, 0.6);
          totalHealThisTick += cfg.healPerSecPerTarget * 0.5;

          const hitPos = entry.npc.group.position.clone().add(new THREE.Vector3(0, 1.6, 0));
          if (this.cb.onDamagePopup) {
            this.cb.onDamagePopup(hitPos, `-${tickDmg}`, 'normal');
          }
        }
      }

      if (totalHealThisTick > 0 && this.cb.onHeal) {
        this.cb.onHeal(totalHealThisTick);
      }
    }

    if (this.comboWindowTimer > 0) this.comboWindowTimer -= dt;
    if (this.comboDisplayTimer > 0) {
      this.comboDisplayTimer -= dt;
      if (this.comboDisplayTimer <= 0) {
        this.totalComboHits = 0;
        if (this.cb.onComboUpdate) this.cb.onComboUpdate(0);
      }
    }

    if (this.skillPoseTimer > 0) {
      this.skillPoseTimer -= dt;
      if (this.skillPoseTimer <= 0) this.skillPoseType = null;
    }

    if (this.attackTimer > 0) {
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.attackTimer = 0;
        if (this.queuedNextAttack) {
          this.startComboSwing(playerPos, facingAngle, onImpulse);
        }
      }
    }

    if (this.character && this.effects) {
      const { base, tip } = this.character.getSwordWorldSegment();
      this.effects.recordSlashPoint(base, tip, this.attackTimer > 0, this.comboStep);
    }
    this.checkSwordCollisions(playerPos);
  }
}
