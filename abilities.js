// ============================================================================
// abilities.js — قدرات ماكيما المدمرة، نظام السيف الثلاثي، والكومبو
// ============================================================================
import * as THREE from 'three';

// ============================================================================
// 1. جدول إعدادات القدرات (عدّل الأرقام هنا بحرية لتقوية القدرات أو إضافة جديد)
// ============================================================================
export const ABILITY_CONFIG = {
  SWORD: {
    durations: [0.34, 0.36, 0.48],
    baseDamages: [26, 34, 56],
    hitRadii: [2.0, 2.0, 2.8],
    lungeSpeeds: [3.8, 3.8, 6.5],
    critChance: 0.25,
    critMultiplier: 1.45,
    autoAimRange: 4.2
  },
  BANG: {
    name: '👈 بانغ!',
    cooldown: 3.5,
    poseDuration: 0.48,
    range: 26.0,
    beamRadius: 2.3,
    damage: 85,
    knockback: 7.5,
    stunDuration: 0.85,
    recoilSpeed: 4.5,
    autoAimRange: 24.0
  },
  CHAINS: {
    name: '⛓️ سلاسل السيطرة',
    cooldown: 6.5,
    poseDuration: 0.55,
    radius: 14.5,
    damage: 48,
    bindDuration: 3.0,
    healPerTarget: 16
  },
  CRUSH: {
    name: '🩸 السحق السماوي',
    cooldown: 9.0,
    poseDuration: 0.72,
    radius: 15.5,
    damage: 115,
    knockback: 3.2,
    stunDuration: 1.4
  },
  // [جاهز للمستقبل] إعدادات قدرة رابعة مستقبلية (مثل: تضحية العقد / العاصفة القرمزية)
  FUTURE_ULTIMATE: {
    name: '👁️ عقد السيطرة المطلق',
    cooldown: 12.0,
    poseDuration: 0.8,
    radius: 20.0,
    damage: 160,
    knockback: 5.0,
    stunDuration: 2.0
  }
};

// ============================================================================
// 2. نظام قدرات ماكيما والقتال (MakimaAbilitySystem)
// ============================================================================
export class MakimaAbilitySystem {
  constructor({ sound, effects, character, npcManager, callbacks = {} }) {
    this.sound = sound;
    this.effects = effects;
    this.character = character;
    this.npcManager = npcManager;
    this.cb = callbacks;

    // حالة الهجوم بالسيف والكومبو
    this.attackTimer = 0;
    this.attackDuration = 0;
    this.comboStep = 0;
    this.comboWindowTimer = 0;
    this.queuedNextAttack = false;
    this.hitTargetsThisSwing = new Set();

    // حالة القدرات الخاصة وأوقات التهدئة (Cooldowns)
    this.skillPoseType = null; // 'BANG' | 'CHAINS' | 'CRUSH' | 'FUTURE'
    this.skillPoseTimer = 0;
    this.cooldowns = {
      bang: 0,
      chains: 0,
      crush: 0,
      future: 0
    };

    // عداد الكومبو الإجمالي
    this.totalComboHits = 0;
    this.comboDisplayTimer = 0;
  }

  // هل ماكيما منشغلة حالياً بتنفيذ قدرة أو ضربة؟
  isCastingSkill() {
    return this.skillPoseTimer > 0;
  }

  isAttacking() {
    return this.attackTimer > 0;
  }

  // تزويد المحرك الرئيسي بحالة الأنيميشن القتالية الحالية
  getCombatAnimState() {
    if (this.skillPoseTimer > 0 && this.skillPoseType) {
      const labels = {
        BANG: '👈 بانغ!',
        CHAINS: '⛓️ سيطرة',
        CRUSH: '🩸 سحق',
        FUTURE: '👁️ عقد'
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

  // تسجيل ضربة ناجحة في عداد الكومبو
  registerComboHit() {
    this.totalComboHits++;
    this.comboDisplayTimer = 3.0;
    if (this.cb.onComboUpdate) {
      this.cb.onComboUpdate(this.totalComboHits);
    }
  }

  // ==========================================================================
  // 3. الضربة الأساسية بالسيف (3 ضربات متتالية)
  // ==========================================================================
  triggerAttack(playerPos, facingAngle, onImpulse) {
    // [ANTI-GLITCH] منع تداخل السيف أثناء تنفيذ قدرة خاصة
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

    // تصويب ناعم تلقائي نحو أقرب عدو في المدينة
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
      this.effects.spawnShockwaveRing(playerPos, 0xfacc15, 3.2);
    }
    if (this.sound) {
      this.sound.playSlash(this.comboStep);
    }
  }

  checkSwordCollisions(playerPos) {
    if (this.attackTimer <= 0 || !this.character || !this.npcManager) return;

    const progress = 1 - this.attackTimer / this.attackDuration;
    if (progress < 0.15 || progress > 0.85) return;

    const cfg = ABILITY_CONFIG.SWORD;
    const { tip } = this.character.getSwordWorldSegment();
    const hitRadius = cfg.hitRadii[this.comboStep - 1];
    const activeNPCs = this.npcManager.getActiveNPCs();

    let hitAny = false;

    for (const npc of activeNPCs) {
      // [ANTI-GLITCH] منع إصابة نفس العدو أكثر من مرة في نفس التلويحة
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

        this.npcManager.applyDamage(npc, finalDmg, playerPos, 0.55, 0.3);
        this.registerComboHit();

        const popupPos = npcCenter.clone().add(new THREE.Vector3(0, 0.72, 0));
        if (this.effects) {
          this.effects.spawnSparks(popupPos, isCrit ? 0xfacc15 : 0xef4444, isCrit ? 22 : 12);
        }
        if (this.sound) this.sound.playHit(isCrit);
        if (this.cb.onHitstop) this.cb.onHitstop(isCrit ? 0.05 : 0.028);
        if (this.cb.onShake) this.cb.onShake(isCrit ? 0.16 : 0.08);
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
  // 4. قدرة ماكيما (1): بانغ! (Bang!) — شعاع ضغط ساحق يخترق المسار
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
    if (this.cb.onFlash) this.cb.onFlash('rgba(239, 68, 68, 0.26)');
    if (this.cb.onShake) this.cb.onShake(0.28);
    if (this.cb.onHitstop) this.cb.onHitstop(0.045);

    // تصويب ذكي نحو أقرب عدو في مجال الرؤية الأمامي
    let aimAngle = facingAngle;
    const forward = new THREE.Vector3(Math.sin(facingAngle), 0, Math.cos(facingAngle));
    const activeNPCs = this.npcManager ? this.npcManager.getActiveNPCs() : [];

    let bestTarget = null;
    let bestDist = cfg.autoAimRange;
    for (const npc of activeNPCs) {
      const toNpc = npc.group.position.clone().sub(playerPos);
      toNpc.y = 0;
      const dist = toNpc.length();
      if (dist > 0.1 && dist < bestDist && toNpc.normalize().dot(forward) > 0.45) {
        bestDist = dist;
        bestTarget = npc;
      }
    }
    if (bestTarget) {
      const aimVec = bestTarget.group.position.clone().sub(playerPos);
      aimAngle = Math.atan2(aimVec.x, aimVec.z);
    }

    const dir = new THREE.Vector3(Math.sin(aimAngle), 0, Math.cos(aimAngle));
    const muzzlePos = playerPos.clone().add(new THREE.Vector3(0, 1.28, 0)).addScaledVector(dir, 0.75);

    // ارتداد خفيف لماكيما للخلف وتحديث اتجاهها
    if (onImpulse) {
      onImpulse({
        facingAngle: aimAngle,
        velX: -dir.x * cfg.recoilSpeed,
        velZ: -dir.z * cfg.recoilSpeed
      });
    }

    if (this.effects) {
      this.effects.spawnBangBeam(muzzlePos, dir, cfg.range);
      this.effects.spawnShockwaveRing(playerPos, 0xef4444, 3.0);
    }

    // إصابة جميع الأعداء الواقعين في خط الشعاع
    for (const npc of activeNPCs) {
      const rel = npc.group.position.clone().sub(playerPos);
      rel.y = 0;
      const along = rel.dot(dir);
      if (along > 0 && along <= cfg.range) {
        const perpDist = Math.sqrt(Math.max(0, rel.lengthSq() - along * along));
        if (perpDist <= cfg.beamRadius) {
          this.npcManager.applyDamage(npc, cfg.damage, playerPos, cfg.knockback, cfg.stunDuration);
          this.registerComboHit();

          const hitPos = npc.group.position.clone().add(new THREE.Vector3(0, 1.65, 0));
          if (this.effects) {
            this.effects.spawnSparks(hitPos, 0xfacc15, 24);
            this.effects.spawnShockwaveRing(npc.group.position, 0xfacc15, 3.4);
          }
          if (this.cb.onDamagePopup) {
            this.cb.onDamagePopup(hitPos, `ساحق! -${cfg.damage}`, 'crit');
          }
        }
      }
    }

    return true;
  }

  // ==========================================================================
  // 5. قدرة ماكيما (2): سلاسل السيطرة — تقييد الأعداء المحيطين وسحب صحتهم
  // ==========================================================================
  triggerControlChains(playerPos) {
    if (this.cooldowns.chains > 0) return false;

    const cfg = ABILITY_CONFIG.CHAINS;
    this.cooldowns.chains = cfg.cooldown;
    this.skillPoseType = 'CHAINS';
    this.skillPoseTimer = cfg.poseDuration;
    this.attackTimer = 0;

    if (this.sound) this.sound.playChains();
    if (this.cb.onBanner) this.cb.onBanner(cfg.name);
    if (this.cb.onShake) this.cb.onShake(0.16);
    if (this.effects) {
      this.effects.spawnShockwaveRing(playerPos, 0xdc2626, 4.2);
    }

    const activeNPCs = this.npcManager ? this.npcManager.getActiveNPCs() : [];
    let boundCount = 0;

    for (const npc of activeNPCs) {
      const dist = playerPos.distanceTo(npc.group.position);
      if (dist <= cfg.radius) {
        boundCount++;
        if (this.effects) {
          this.effects.spawnControlChain(playerPos, npc, cfg.bindDuration);
        }
        this.npcManager.applyDamage(npc, cfg.damage, playerPos, 0, cfg.bindDuration);
        this.registerComboHit();

        const hitPos = npc.group.position.clone().add(new THREE.Vector3(0, 1.65, 0));
        if (this.effects) {
          this.effects.spawnSparks(hitPos, 0xef4444, 14);
        }
        if (this.cb.onDamagePopup) {
          this.cb.onDamagePopup(hitPos, `-${cfg.damage}`, 'normal');
        }
      }
    }

    if (boundCount > 0 && this.cb.onHeal) {
      this.cb.onHeal(boundCount * cfg.healPerTarget);
    }

    return true;
  }

  // ==========================================================================
  // 6. قدرة ماكيما (3): السحق السماوي — هالة قرمزية تسحق الساحة بالكامل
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
    if (this.cb.onFlash) this.cb.onFlash('rgba(153, 27, 27, 0.38)');
    if (this.cb.onShake) this.cb.onShake(0.36);
    if (this.cb.onHitstop) this.cb.onHitstop(0.06);

    if (this.effects) {
      this.effects.spawnOrbitalCrushDomain(playerPos, cfg.radius);
      this.effects.spawnShockwaveRing(playerPos, 0xfacc15, 5.2);
    }

    const activeNPCs = this.npcManager ? this.npcManager.getActiveNPCs() : [];
    for (const npc of activeNPCs) {
      const dist = playerPos.distanceTo(npc.group.position);
      if (dist <= cfg.radius) {
        this.npcManager.applyDamage(npc, cfg.damage, playerPos, cfg.knockback, cfg.stunDuration);
        this.registerComboHit();

        const hitPos = npc.group.position.clone().add(new THREE.Vector3(0, 1.65, 0));
        if (this.effects) {
          this.effects.spawnSparks(hitPos, 0xfacc15, 22);
          this.effects.spawnShockwaveRing(npc.group.position, 0xef4444, 2.8);
        }
        if (this.cb.onDamagePopup) {
          this.cb.onDamagePopup(hitPos, `ساحق! -${cfg.damage}`, 'crit');
        }
      }
    }

    return true;
  }

  // ==========================================================================
  // 7. [جاهز للمستقبل] قدرة رابعة جاهزة للتفعيل متى أردت إضافة زر جديد
  // ==========================================================================
  triggerFutureAbility(playerPos) {
    if (this.cooldowns.future > 0) return false;

    const cfg = ABILITY_CONFIG.FUTURE_ULTIMATE;
    this.cooldowns.future = cfg.cooldown;
    this.skillPoseType = 'FUTURE';
    this.skillPoseTimer = cfg.poseDuration;
    this.attackTimer = 0;

    if (this.sound) this.sound.playCrush();
    if (this.cb.onBanner) this.cb.onBanner(cfg.name);
    if (this.effects) this.effects.spawnAuraBurst(playerPos, 0xdc2626, 32);

    const activeNPCs = this.npcManager ? this.npcManager.getActiveNPCs() : [];
    for (const npc of activeNPCs) {
      if (playerPos.distanceTo(npc.group.position) <= cfg.radius) {
        this.npcManager.applyDamage(npc, cfg.damage, playerPos, cfg.knockback, cfg.stunDuration);
        this.registerComboHit();
      }
    }

    return true;
  }

  // إلغاء حالة القدرة أو الهجوم عند الاندفاع السريع (Dash Cancel)
  cancelActionsOnDash() {
    this.skillPoseTimer = 0;
    this.skillPoseType = null;
    this.attackTimer = 0;
    this.queuedNextAttack = false;
  }

  // ==========================================================================
  // 8. حلقة التحديث في كل إطار (Frame)
  // ==========================================================================
  update(dt, playerPos, facingAngle, onImpulse) {
    // تحديث أوقات الانتظار (Cooldowns)
    for (const key of Object.keys(this.cooldowns)) {
      if (this.cooldowns[key] > 0) {
        this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt);
      }
    }
    if (this.cb.onCooldownUpdate) {
      this.cb.onCooldownUpdate(this.cooldowns);
    }

    // تحديث مؤقت الكومبو
    if (this.comboWindowTimer > 0) this.comboWindowTimer -= dt;
    if (this.comboDisplayTimer > 0) {
      this.comboDisplayTimer -= dt;
      if (this.comboDisplayTimer <= 0) {
        this.totalComboHits = 0;
        if (this.cb.onComboUpdate) this.cb.onComboUpdate(0);
      }
    }

    // تحديث وقفة القدرات الخاصة
    if (this.skillPoseTimer > 0) {
      this.skillPoseTimer -= dt;
      if (this.skillPoseTimer <= 0) {
        this.skillPoseType = null;
      }
    }

    // تحديث ضربة السيف المتتالية
    if (this.attackTimer > 0) {
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.attackTimer = 0;
        if (this.queuedNextAttack) {
          this.startComboSwing(playerPos, facingAngle, onImpulse);
        }
      }
    }

    // تحديث أثر السيف وفحص إصابات السيف
    if (this.character && this.effects) {
      const { base, tip } = this.character.getSwordWorldSegment();
      this.effects.recordSlashPoint(base, tip, this.attackTimer > 0, this.comboStep);
    }
    this.checkSwordCollisions(playerPos);
  }
}
