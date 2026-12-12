import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";

export class CombatSystem {
  constructor(game) {
    this.game = game;
    this.cooldowns = {
      basic: 0,
      skill1: 0,
      skill2: 0,
      skill3: 0
    };

    this.effects = [];
    this.hitStopTimer = 0;
    this.cameraKickTimer = 0;
    this.cameraKickDir = new THREE.Vector3();

    // حالة حركة جسد ماكيما الموحدة لجميع القدرات الثلاث
    this.skillPose = {
      active: false,
      skillIndex: 0, // 0: بانغ، 1: أغلال السيطرة، 2: طقس السحق
      timer: 0,
      fired: false,
      windupDuration: 0.16,
      fireDuration: 0.2,
      recoveryDuration: 0.28,
      skill: null,
      chargeGroup: null,
      chargeLight: null
    };

    this.rigCache = null;

    // رسوميات إجرائية عالية الدقة واللمعان
    this.radialGlowTex = this.createRadialGlowTexture();
    this.craterTex = this.createCraterTexture();
    this.ritualSealTex = this.createRitualSealTexture();
  }

  createRadialGlowTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");

    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0.0, "rgba(255, 250, 252, 1.0)");
    grad.addColorStop(0.22, "rgba(255, 45, 95, 0.95)");
    grad.addColorStop(0.55, "rgba(220, 10, 55, 0.45)");
    grad.addColorStop(1.0, "rgba(120, 0, 20, 0.0)");

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  createCraterTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");

    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    grad.addColorStop(0.0, "rgba(255, 30, 75, 0.95)");
    grad.addColorStop(0.35, "rgba(35, 8, 18, 0.9)");
    grad.addColorStop(0.75, "rgba(18, 6, 12, 0.55)");
    grad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = "rgba(255, 60, 110, 0.95)";
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2 + 0.15;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(angle) * 8, 64 + Math.sin(angle) * 8);
      const jitter = (i % 2 === 0 ? 1 : -1) * 0.18;
      ctx.lineTo(
        64 + Math.cos(angle + jitter) * 30,
        64 + Math.sin(angle + jitter) * 30
      );
      ctx.lineTo(64 + Math.cos(angle) * 56, 64 + Math.sin(angle) * 56);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  // رسم ماندالا وختم طقس السيطرة القرمزي
  createRitualSealTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");

    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(255, 35, 85, 0.95)";
    ctx.shadowColor = "rgba(255, 20, 65, 1.0)";
    ctx.shadowBlur = 10;

    // حلقات خارجية مزدوجة
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(128, 128, 116, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(128, 128, 102, 0, Math.PI * 2);
    ctx.stroke();

    // نجمة هندسية ثمانية متداخلة
    for (let sq = 0; sq < 2; sq++) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const a = (i * Math.PI) / 2 + (sq * Math.PI) / 4;
        const px = 128 + Math.cos(a) * 98;
        const py = 128 + Math.sin(a) * 98;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // عين قرمزية في المركز
    ctx.beginPath();
    ctx.arc(128, 128, 28, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 230, 238, 0.95)";
    ctx.beginPath();
    ctx.arc(128, 128, 9, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  getCharacterRig() {
    const char = this.game.character;
    if (!char || !char.root) return null;
    if (this.rigCache && this.rigCache.root === char.root) {
      return this.rigCache;
    }

    const found = {
      root: char.root,
      hips: null,
      spine: null,
      chest: null,
      neck: null,
      head: null,
      rightUpperArm: null,
      rightForeArm: null,
      rightHand: null,
      leftUpperArm: null,
      leftForeArm: null,
      leftHand: null,
      swordObj: null
    };

    char.root.traverse((obj) => {
      const n = obj.name || "";
      if (obj.isBone) {
        if (!found.hips && /hip|pelvis/i.test(n)) found.hips = obj;
        else if (!found.spine && /spine(?!1|2)/i.test(n)) found.spine = obj;
        else if (!found.chest && /chest|spine1|spine2/i.test(n)) found.chest = obj;
        else if (!found.neck && /neck/i.test(n)) found.neck = obj;
        else if (!found.head && /head/i.test(n)) found.head = obj;
        else if (
          !found.rightUpperArm &&
          /(upper.*arm.*r|r.*upper.*arm|arm.*r|r.*arm)/i.test(n) &&
          !/fore|lower/i.test(n)
        ) {
          found.rightUpperArm = obj;
        } else if (
          !found.rightForeArm &&
          /(fore.*arm.*r|r.*fore.*arm|lower.*arm.*r|r.*lower.*arm|elbow.*r)/i.test(n)
        ) {
          found.rightForeArm = obj;
        } else if (!found.rightHand && /(hand.*r|r.*hand|wrist.*r)/i.test(n)) {
          found.rightHand = obj;
        } else if (
          !found.leftUpperArm &&
          /(upper.*arm.*l|l.*upper.*arm|arm.*l|l.*arm)/i.test(n) &&
          !/fore|lower/i.test(n)
        ) {
          found.leftUpperArm = obj;
        } else if (
          !found.leftForeArm &&
          /(fore.*arm.*l|l.*fore.*arm|lower.*arm.*l|l.*lower.*arm|elbow.*l)/i.test(n)
        ) {
          found.leftForeArm = obj;
        } else if (!found.leftHand && /(hand.*l|l.*hand|wrist.*l)/i.test(n)) {
          found.leftHand = obj;
        }
      }

      if (!found.swordObj && /sword|blade|katana|weapon/i.test(n)) {
        found.swordObj = obj;
      }
    });

    this.rigCache = found;
    return found;
  }

  getPlayerForward() {
    const root = this.game.character?.root;
    const yaw = root ? root.rotation.y : 0;
    return new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  }

  getPlayerAttackPower() {
    const state = this.game.state || {};
    const level = state.level || 1;
    const weaponLevel = state.weaponLevel || 1;
    let totalAtk =
      GAME_CONFIG.player.baseAttack +
      (level - 1) * GAME_CONFIG.progression.attackPerLevel +
      (weaponLevel - 1) * 6;

    const equipped = state.equipped || {};
    for (const slot of Object.keys(equipped)) {
      const itemId = equipped[slot];
      const item = GAME_CONFIG.itemsCatalog.find((it) => it.id === itemId);
      if (item && item.attackBonus) totalAtk += item.attackBonus;
    }

    return totalAtk;
  }

  getScaledSkillDamage(skill) {
    const state = this.game.state || {};
    const playerLevel = state.level || 1;
    const weaponLevel = state.weaponLevel || 1;
    const baseAtk = this.getPlayerAttackPower();
    const levelScale = 1 + (playerLevel - 1) * 0.22 + (weaponLevel - 1) * 0.45;
    return Math.round(baseAtk * skill.damageMultiplier * levelScale);
  }

  // الهجوم الأساسي بالسيف
  triggerBasicAttack() {
    if (this.cooldowns.basic > 0 || this.skillPose.active) return false;
    this.cooldowns.basic = 0.36;

    const root = this.game.character?.root;
    if (!root) return false;

    const forward = this.getPlayerForward();
    const atk = this.getPlayerAttackPower();
    this.game.monsters?.applyDamageInCone?.(
      root.position,
      forward,
      3.1,
      atk,
      0.25,
      1.4
    );

    const slashMat = new THREE.MeshBasicMaterial({
      color: 0xff2a55,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const slashMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 2.35, 20, 1, -Math.PI * 0.45, Math.PI * 0.9),
      slashMat
    );
    slashMesh.position.set(
      root.position.x + forward.x * 1.15,
      1.25,
      root.position.z + forward.z * 1.15
    );
    slashMesh.rotation.x = Math.PI / 2;
    slashMesh.rotation.z = -root.rotation.y + Math.PI * 0.5;
    this.game.scene.add(slashMesh);

    this.effects.push({
      type: "slash",
      mesh: slashMesh,
      age: 0,
      duration: 0.22
    });

    return true;
  }

  triggerAttack() {
    return this.triggerBasicAttack();
  }

  // تفعيل أي قدرة من قدرات ماكيما الثلاث
  triggerSkill(skillInput) {
    if (this.skillPose.active) return false;

    let idx = 0;
    if (typeof skillInput === "string") {
      idx = Math.max(0, parseInt(skillInput.replace(/\D/g, ""), 10) - 1);
    } else if (typeof skillInput === "number") {
      idx = skillInput >= 1 && skillInput <= 3 ? skillInput - 1 : skillInput;
    }

    const skills = GAME_CONFIG.progression.skills;
    const skill = skills[idx];
    if (!skill) return false;

    const cdKey = skill.id;
    const state = this.game.state || {};
    const weaponLevel = state.weaponLevel || 1;

    if (weaponLevel < skill.unlockWeaponLevel) {
      this.game.showToast?.(
        `🔒 تتطلب ${skill.name} مستوى سلاح ${skill.unlockWeaponLevel}`
      );
      return false;
    }

    if ((this.cooldowns[cdKey] || 0) > 0) return false;

    if ((state.mp ?? 100) < skill.mpCost) {
      this.game.showToast?.("💧 لا توجد طاقة سحرية كافية!");
      return false;
    }

    if (typeof state.mp === "number") {
      state.mp = Math.max(0, state.mp - skill.mpCost);
    }
    this.cooldowns[cdKey] = skill.cooldown;

    return this.startMakimaSkillSequence(idx, skill);
  }

  // =========================================================================
  // تهيئة تسلسل الحركة والـ 5 طبقات لكل قدرة من قدرات ماكيما الثلاث
  // =========================================================================
  startMakimaSkillSequence(idx, skill) {
    const root = this.game.character?.root;
    if (!root) return false;

    this.cleanupSkillCharge();

    const timings = [
      { windup: 0.16, fire: 0.2, recovery: 0.28 }, // القدرة 1: بانغ
      { windup: 0.22, fire: 0.26, recovery: 0.28 }, // القدرة 2: أغلال السيطرة
      { windup: 0.28, fire: 0.24, recovery: 0.32 } // القدرة 3: طقس السحق
    ][idx];

    this.skillPose.active = true;
    this.skillPose.skillIndex = idx;
    this.skillPose.timer = 0;
    this.skillPose.fired = false;
    this.skillPose.windupDuration = timings.windup;
    this.skillPose.fireDuration = timings.fire;
    this.skillPose.recoveryDuration = timings.recovery;
    this.skillPose.skill = skill;

    const forward = this.getPlayerForward();
    const chargeGroup = new THREE.Group();

    if (idx === 0) {
      // شحنة إصبع «بانغ!»
      const muzzlePos = new THREE.Vector3(
        root.position.x + forward.x * 0.95 - forward.z * 0.22,
        1.36,
        root.position.z + forward.z * 0.95 + forward.x * 0.22
      );
      chargeGroup.position.copy(muzzlePos);

      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 12, 12),
        new THREE.MeshBasicMaterial({
          color: 0xfff0f5,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      chargeGroup.add(orb);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.44, 20),
        new THREE.MeshBasicMaterial({
          color: 0xff1e42,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      ring.lookAt(forward.x, 0, forward.z);
      chargeGroup.add(ring);
    } else if (idx === 1) {
      // هالة السيطرة القرمزية خلف كتفي ماكيما عند فتح ذراعيها
      chargeGroup.position.set(
        root.position.x - forward.x * 0.35,
        1.45,
        root.position.z - forward.z * 0.35
      );
      chargeGroup.lookAt(
        chargeGroup.position.x + forward.x,
        1.45,
        chargeGroup.position.z + forward.z
      );

      const halo = new THREE.Mesh(
        new THREE.PlaneGeometry(2.3, 2.3),
        new THREE.MeshBasicMaterial({
          map: this.ritualSealTex,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      chargeGroup.add(halo);
    } else if (idx === 2) {
      // دائرة ارتفاع تحت قدمي ماكيما أثناء ختم اليدين
      chargeGroup.position.set(root.position.x, 0.08, root.position.z);

      const levSeal = new THREE.Mesh(
        new THREE.PlaneGeometry(2.8, 2.8),
        new THREE.MeshBasicMaterial({
          map: this.ritualSealTex,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      levSeal.rotation.x = -Math.PI / 2;
      chargeGroup.add(levSeal);
    }

    this.game.scene.add(chargeGroup);
    const chargeLight = new THREE.PointLight(0xff1e42, 3.6, 14);
    chargeLight.position.copy(chargeGroup.position);
    this.game.scene.add(chargeLight);

    this.skillPose.chargeGroup = chargeGroup;
    this.skillPose.chargeLight = chargeLight;
    return true;
  }

  cleanupSkillCharge() {
    if (this.skillPose.chargeGroup) {
      this.game.scene.remove(this.skillPose.chargeGroup);
      this.skillPose.chargeGroup.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) c.material.dispose();
      });
      this.skillPose.chargeGroup = null;
    }
    if (this.skillPose.chargeLight) {
      this.game.scene.remove(this.skillPose.chargeLight);
      this.skillPose.chargeLight = null;
    }
  }

  computeBeamImpactDistance(origin, dir, maxRange) {
    let bestDist = maxRange;
    const world = this.game.world;
    if (!world) return bestDist;

    if (Array.isArray(world.colliders)) {
      for (let i = 0; i < world.colliders.length; i++) {
        const c = world.colliders[i];
        const toCx = c.x - origin.x;
        const toCz = c.z - origin.z;
        const proj = toCx * dir.x + toCz * dir.z;
        if (proj < 0.5 || proj > bestDist) continue;
        const perpSq = toCx * toCx + toCz * toCz - proj * proj;
        const r = (c.radius || 1.0) + 0.25;
        if (perpSq <= r * r) {
          const hitD = Math.max(
            0.8,
            proj - Math.sqrt(Math.max(0, r * r - perpSq))
          );
          if (hitD < bestDist) bestDist = hitD;
        }
      }
    }

    if (Array.isArray(world.boxColliders)) {
      for (let i = 0; i < world.boxColliders.length; i++) {
        const b = world.boxColliders[i];
        if (!b.enabled) continue;

        let tMin = 0;
        let tMax = bestDist;

        if (Math.abs(dir.x) > 1e-5) {
          const t1 = (b.minX - origin.x) / dir.x;
          const t2 = (b.maxX - origin.x) / dir.x;
          tMin = Math.max(tMin, Math.min(t1, t2));
          tMax = Math.min(tMax, Math.max(t1, t2));
        } else if (origin.x < b.minX || origin.x > b.maxX) {
          continue;
        }

        if (Math.abs(dir.z) > 1e-5) {
          const t1 = (b.minZ - origin.z) / dir.z;
          const t2 = (b.maxZ - origin.z) / dir.z;
          tMin = Math.max(tMin, Math.min(t1, t2));
          tMax = Math.min(tMax, Math.max(t1, t2));
        } else if (origin.z < b.minZ || origin.z > b.maxZ) {
          continue;
        }

        if (tMax >= tMin && tMin >= 0.4 && tMin < bestDist) {
          bestDist = tMin;
        }
      }
    }

    return bestDist;
  }

  // =========================================================================
  // تنفيذ القدرة 1: طلقة الفراغ — بانغ! (اختراق الصدر + فجوة انفجار دائمة في القصر)
  // =========================================================================
  executeMakimaBangBlast() {
    const root = this.game.character?.root;
    const skill = this.skillPose.skill;
    if (!root || !skill) return;

    this.cleanupSkillCharge();

    const forward = this.getPlayerForward();
    const origin = new THREE.Vector3(
      root.position.x + forward.x * 1.0 - forward.z * 0.22,
      1.36,
      root.position.z + forward.z * 1.0 + forward.x * 0.22
    );

    const beamLength = this.computeBeamImpactDistance(
      origin,
      forward,
      skill.range
    );
    const endPoint = origin.clone().addScaledVector(forward, beamLength);
    const midPoint = origin.clone().addScaledVector(forward, beamLength * 0.5);

    // 1. ارتداد ماكيما للخلف مع احترام جدران القصر
    root.position.x -= forward.x * 0.34;
    root.position.z -= forward.z * 0.34;
    this.game.world?.resolveCollisions?.(root.position, 0.55);

    // 2. الشعاع القرمزي المتوهج ثلاثي الطبقات + 5 حلقات صدمة صوتية
    const beamGroup = new THREE.Group();
    beamGroup.position.copy(midPoint);
    beamGroup.lookAt(endPoint);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfff5f8,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const coreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, beamLength, 12, 1, true),
      coreMat
    );
    coreMesh.rotation.x = Math.PI / 2;
    beamGroup.add(coreMesh);

    const innerAuraMat = new THREE.MeshBasicMaterial({
      color: 0xff0f43,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const innerAura = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.52, beamLength, 14, 1, true),
      innerAuraMat
    );
    innerAura.rotation.x = Math.PI / 2;
    beamGroup.add(innerAura);

    const outerAuraMat = new THREE.MeshBasicMaterial({
      color: 0xd90429,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const outerAura = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 1.05, beamLength, 14, 1, true),
      outerAuraMat
    );
    outerAura.rotation.x = Math.PI / 2;
    beamGroup.add(outerAura);

    this.game.scene.add(beamGroup);

    const sonicRings = [];
    for (let i = 0; i < 5; i++) {
      const frac = 0.08 + i * 0.2;
      const rMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xff1e42 : 0xff8fa3,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(0.45 + i * 0.14, 0.055, 8, 24),
        rMat
      );
      rMesh.position.copy(origin).addScaledVector(forward, beamLength * frac);
      rMesh.lookAt(endPoint);
      this.game.scene.add(rMesh);
      sonicRings.push({ mesh: rMesh, mat: rMat, index: i });
    }

    // 3. تدمير فيزيائي دائم مدمج في جدار/عمود القصر + أخدود احتراق وشظايا متطايرة
    this.game.world?.addPersistentDamage?.("bang_breach", endPoint, forward);

    const scorchMat = new THREE.MeshBasicMaterial({
      color: 0xff1e42,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const floorScorch = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, beamLength),
      scorchMat
    );
    floorScorch.position.set(midPoint.x, 0.055, midPoint.z);
    floorScorch.rotation.x = -Math.PI / 2;
    floorScorch.rotation.z = Math.atan2(forward.x, forward.z);
    this.game.scene.add(floorScorch);

    const debrisParticles = [];
    const shardGeo = new THREE.OctahedronGeometry(0.16, 0);
    for (let i = 0; i < 24; i++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xff1e42 : 0x3b2f45,
        transparent: true,
        opacity: 1.0
      });
      const shard = new THREE.Mesh(shardGeo, pMat);
      shard.position.copy(endPoint);
      shard.position.y = 0.4 + Math.random() * 1.4;

      const spreadAngle = Math.random() * Math.PI * 2;
      const speed = 3.5 + Math.random() * 8.5;
      debrisParticles.push({
        mesh: shard,
        mat: pMat,
        vx: Math.cos(spreadAngle) * speed - forward.x * 3.0,
        vy: 3.0 + Math.random() * 7.5,
        vz: Math.sin(spreadAngle) * speed - forward.z * 3.0,
        spin: (Math.random() - 0.5) * 14
      });
      this.game.scene.add(shard);
    }

    // 4. اختراق الوحوش من المنتصف
    const bangDamage = this.getScaledSkillDamage(skill);
    let piercedCount = 0;
    if (this.game.monsters?.applyPiercingLineDamage) {
      piercedCount = this.game.monsters.applyPiercingLineDamage(
        origin,
        forward,
        beamLength,
        bangDamage,
        1.15,
        (monster, hitCenter, killed) => {
          this.spawnMonsterPierceBurst(hitCenter, forward, killed);
        }
      );
    }

    // 5. إضاءة قرمزية خاطفة + ارتداد الكاميرا + Hit-Stop
    const muzzleLight = new THREE.PointLight(0xff1e42, 6.5, 24);
    muzzleLight.position.copy(origin);
    this.game.scene.add(muzzleLight);

    const impactLight = new THREE.PointLight(0xff0a3c, 7.5, 28);
    impactLight.position.copy(endPoint);
    this.game.scene.add(impactLight);

    this.triggerCameraFeedback(forward.clone().negate(), 0.28, piercedCount > 0);

    this.effects.push({
      type: "makima_bang",
      age: 0,
      duration: 0.72,
      beamGroup,
      coreMat,
      innerAuraMat,
      outerAuraMat,
      sonicRings,
      floorScorch,
      scorchMat,
      debrisParticles,
      muzzleLight,
      impactLight
    });
  }

  // =========================================================================
  // تنفيذ القدرة 2: أغلال السيطرة القرمزية (سلاسل متوهجة + عصر وتقييد الوحوش + شقوق سلاسل دائمة)
  // =========================================================================
  executeChainsOfControl() {
    const root = this.game.character?.root;
    const skill = this.skillPose.skill;
    if (!root || !skill) return;

    this.cleanupSkillCharge();

    const forward = this.getPlayerForward();
    const pullCenter = new THREE.Vector3(
      root.position.x + forward.x * 2.2,
      0,
      root.position.z + forward.z * 2.2
    );

    // 1. موجة حلقات سيطرة متداخلة على الأرض + هالة قرمزية حول ماكيما
    const auraGroup = new THREE.Group();
    auraGroup.position.set(root.position.x, 0.12, root.position.z);

    const sealMat = new THREE.MeshBasicMaterial({
      map: this.ritualSealTex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const groundSeal = new THREE.Mesh(
      new THREE.PlaneGeometry(skill.range * 2.05, skill.range * 2.05),
      sealMat
    );
    groundSeal.rotation.x = -Math.PI / 2;
    auraGroup.add(groundSeal);
    this.game.scene.add(auraGroup);

    // 2. بناء 12 سلسلة قرمزية متوهجة تندفع من ظهر ماكيما وتضرب القاعة والوحوش
    const chains = [];
    const chainOrigin = new THREE.Vector3(
      root.position.x - forward.x * 0.3,
      1.5,
      root.position.z - forward.z * 0.3
    );

    const chainDamage = this.getScaledSkillDamage(skill);
    const boundTargets = [];

    if (this.game.monsters?.applyChainControl) {
      this.game.monsters.applyChainControl(
        root.position,
        skill.range,
        chainDamage,
        pullCenter,
        skill.stunDuration || 1.7,
        (monster, hitCenter, killed) => {
          boundTargets.push({ hitCenter, killed });
          this.spawnMonsterChainBindEffect(
            hitCenter,
            killed,
            skill.stunDuration || 1.7
          );
        }
      );
    }

    const totalChains = 12;
    for (let i = 0; i < totalChains; i++) {
      let targetPt;
      if (boundTargets.length > 0 && i < boundTargets.length * 2) {
        const tgt = boundTargets[i % boundTargets.length];
        targetPt = tgt.hitCenter.clone();
      } else {
        const angle = (i / totalChains) * Math.PI * 2;
        const r = skill.range * (0.72 + (i % 3) * 0.12);
        targetPt = new THREE.Vector3(
          root.position.x + Math.cos(angle) * r,
          0.18 + (i % 3) * 0.55,
          root.position.z + Math.sin(angle) * r
        );
      }

      const span = chainOrigin.distanceTo(targetPt);
      const mid = chainOrigin.clone().lerp(targetPt, 0.5);

      const chainObj = new THREE.Group();
      chainObj.position.copy(mid);
      chainObj.lookAt(targetPt);

      const coreLineMat = new THREE.MeshBasicMaterial({
        color: 0xff2a55,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const coreRod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, span, 6),
        coreLineMat
      );
      coreRod.rotation.x = Math.PI / 2;
      chainObj.add(coreRod);

      // حلقات السلسلة المتشابكة على طول المسار
      const linkCount = Math.max(4, Math.floor(span / 0.45));
      const linkGeo = new THREE.TorusGeometry(0.14, 0.035, 6, 10);
      for (let k = 0; k < linkCount; k++) {
        const link = new THREE.Mesh(linkGeo, coreLineMat);
        link.position.z = -span * 0.5 + (k + 0.5) * (span / linkCount);
        if (k % 2 === 1) link.rotation.z = Math.PI / 2;
        chainObj.add(link);
      }

      this.game.scene.add(chainObj);
      chains.push({ group: chainObj, mat: coreLineMat });
    }

    // 3. تدمير فيزيائي دائم في مبنى القصر (شقوق سلاسل قطرية + حلقات مغروسة في الحجر)
    const slashSpot1 = new THREE.Vector3(
      root.position.x + forward.x * 3.8 - forward.z * 2.4,
      0,
      root.position.z + forward.z * 3.8 + forward.x * 2.4
    );
    const slashSpot2 = new THREE.Vector3(
      root.position.x + forward.x * 3.8 + forward.z * 2.4,
      0,
      root.position.z + forward.z * 3.8 - forward.x * 2.4
    );
    this.game.world?.addPersistentDamage?.("chain_slash", slashSpot1, forward);
    this.game.world?.addPersistentDamage?.("chain_slash", slashSpot2, forward);

    // 4. إضاءة قرمزية ساطعة + اهتزاز الكاميرا
    const light = new THREE.PointLight(0xff1e42, 7.0, 24);
    light.position.set(root.position.x, 2.2, root.position.z);
    this.game.scene.add(light);

    this.triggerCameraFeedback(
      forward.clone(),
      0.26,
      boundTargets.length > 0
    );

    this.effects.push({
      type: "chains_control",
      age: 0,
      duration: 0.85,
      auraGroup,
      sealMat,
      chains,
      light
    });
  }

  // =========================================================================
  // تنفيذ القدرة 3: طقس السحق السماوي (دوائر سحرية في السقف + تسطيح الوحوش + خسف أرضي دائم)
  // =========================================================================
  executeRitualCrush() {
    const root = this.game.character?.root;
    const skill = this.skillPose.skill;
    if (!root || !skill) return;

    this.cleanupSkillCharge();

    const forward = this.getPlayerForward();
    const targetCenter = new THREE.Vector3(
      root.position.x + forward.x * 5.2,
      0,
      root.position.z + forward.z * 5.2
    );

    // 1. دوائر سحرية عملاقة دوّارة في السقف + أعمدة جاذبية قرمزية هابطة
    const skyGroup = new THREE.Group();
    skyGroup.position.set(targetCenter.x, 9.5, targetCenter.z);

    const mandalaMat = new THREE.MeshBasicMaterial({
      map: this.ritualSealTex,
      transparent: true,
      opacity: 0.98,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const upperMandala = new THREE.Mesh(
      new THREE.PlaneGeometry(skill.range * 2.2, skill.range * 2.2),
      mandalaMat
    );
    upperMandala.rotation.x = Math.PI / 2;
    skyGroup.add(upperMandala);

    const innerMandala = new THREE.Mesh(
      new THREE.PlaneGeometry(skill.range * 1.35, skill.range * 1.35),
      mandalaMat
    );
    innerMandala.rotation.x = Math.PI / 2;
    innerMandala.position.y = -0.8;
    skyGroup.add(innerMandala);
    this.game.scene.add(skyGroup);

    // عمود الجاذبية الساحق الهابط من السقف إلى الأرض
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xff0f43,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const gravityBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(skill.range * 0.85, skill.range * 0.95, 9.6, 20, 1, true),
      pillarMat
    );
    gravityBeam.position.set(targetCenter.x, 4.8, targetCenter.z);
    this.game.scene.add(gravityBeam);

    // 3 موجات صدمة أرضية قرمزية متوسعة
    const shockRings = [];
    for (let i = 0; i < 3; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xfff0f5 : 0xff1e42,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sRing = new THREE.Mesh(
        new THREE.RingGeometry(0.8 + i * 0.6, 1.35 + i * 0.6, 28),
        sMat
      );
      sRing.position.set(targetCenter.x, 0.14 + i * 0.04, targetCenter.z);
      sRing.rotation.x = -Math.PI / 2;
      this.game.scene.add(sRing);
      shockRings.push({ mesh: sRing, mat: sMat, idx: i });
    }

    // 2. تدمير فيزيائي دائم مدمج في أرضية القصر (فوهة خسف وألواح رخام محطمة مرتفعة)
    this.game.world?.addPersistentDamage?.(
      "ritual_crush",
      targetCenter,
      forward
    );

    // شظايا رخامية متطايرة للأعلى من قوة السحق
    const rockDebris = [];
    const slabGeo = new THREE.BoxGeometry(0.32, 0.14, 0.28);
    for (let i = 0; i < 22; i++) {
      const dMat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xff1e42 : 0x4b3f5c,
        transparent: true,
        opacity: 1.0
      });
      const slab = new THREE.Mesh(slabGeo, dMat);
      const a = Math.random() * Math.PI * 2;
      const dist = Math.random() * (skill.range * 0.8);
      slab.position.set(
        targetCenter.x + Math.cos(a) * dist,
        0.2,
        targetCenter.z + Math.sin(a) * dist
      );
      rockDebris.push({
        mesh: slab,
        mat: dMat,
        vx: Math.cos(a) * (2.5 + Math.random() * 5.0),
        vy: 5.5 + Math.random() * 8.5,
        vz: Math.sin(a) * (2.5 + Math.random() * 5.0),
        spin: (Math.random() - 0.5) * 12
      });
      this.game.scene.add(slab);
    }

    // 3. سحق وتسطيح الوحوش داخل المنطقة
    const crushDamage = this.getScaledSkillDamage(skill);
    let crushedCount = 0;
    if (this.game.monsters?.applyRitualCrush) {
      crushedCount = this.game.monsters.applyRitualCrush(
        targetCenter,
        skill.range,
        crushDamage,
        skill.stunDuration || 1.5,
        (monster, hitCenter, killed) => {
          this.spawnMonsterCrushImpact(hitCenter, killed);
        }
      );
    }

    // 4. إضاءة قرمزية علوية قوية + ارتداد الكاميرا
    const crushLight = new THREE.PointLight(0xff0a3c, 8.5, 32);
    crushLight.position.set(targetCenter.x, 3.5, targetCenter.z);
    this.game.scene.add(crushLight);

    this.triggerCameraFeedback(new THREE.Vector3(0, -1, 0), 0.34, crushedCount > 0);

    this.effects.push({
      type: "ritual_crush",
      age: 0,
      duration: 0.9,
      skyGroup,
      upperMandala,
      innerMandala,
      mandalaMat,
      gravityBeam,
      pillarMat,
      shockRings,
      rockDebris,
      crushLight
    });
  }

  triggerCameraFeedback(dir, duration, hadHits) {
    this.cameraKickTimer = duration;
    this.cameraKickDir.copy(dir);
    if (hadHits) {
      this.hitStopTimer = 0.055;
    }
    if (this.game.player) {
      if (typeof this.game.player.shakeIntensity === "number") {
        this.game.player.shakeIntensity = Math.max(
          this.game.player.shakeIntensity,
          0.6
        );
      }
      if (typeof this.game.player.cameraShake === "number") {
        this.game.player.cameraShake = Math.max(
          this.game.player.cameraShake,
          0.6
        );
      }
    }
  }

  // إفكت 1: ثقب صدر الوحش وانفجار الطاقة من ظهره
  spawnMonsterPierceBurst(hitCenter, forward, killed) {
    const woundMat = new THREE.SpriteMaterial({
      map: this.radialGlowTex,
      color: 0xff1e42,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const woundSprite = new THREE.Sprite(woundMat);
    woundSprite.position.copy(hitCenter);
    woundSprite.scale.set(2.4, 2.4, 1);
    this.game.scene.add(woundSprite);

    const exitPos = hitCenter.clone().addScaledVector(forward, 0.65);
    const exitConeMat = new THREE.MeshBasicMaterial({
      color: killed ? 0xff0a3c : 0xff4d6d,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const exitCone = new THREE.Mesh(
      new THREE.ConeGeometry(
        killed ? 1.35 : 0.95,
        killed ? 3.2 : 2.1,
        12,
        1,
        true
      ),
      exitConeMat
    );
    exitCone.position.copy(exitPos).addScaledVector(forward, 1.1);
    exitCone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forward);
    this.game.scene.add(exitCone);

    const sparks = [];
    const sparkGeo = new THREE.SphereGeometry(0.08, 6, 6);
    const count = killed ? 16 : 10;
    for (let i = 0; i < count; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xff1e42 : 0xffccd5,
        transparent: true,
        opacity: 1.0
      });
      const spark = new THREE.Mesh(sparkGeo, sMat);
      spark.position.copy(exitPos);
      const spread = new THREE.Vector3(
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.2) * 5,
        (Math.random() - 0.5) * 6
      ).addScaledVector(forward, 4 + Math.random() * 6);
      sparks.push({ mesh: spark, mat: sMat, vel: spread });
      this.game.scene.add(spark);
    }

    this.effects.push({
      type: "pierce_burst",
      age: 0,
      duration: 0.52,
      woundSprite,
      woundMat,
      exitCone,
      exitConeMat,
      sparks
    });
  }

  // إفكت 2: حلقات السلاسل القرمزية الملتفة حول جسد الوحش وتفتيته
  spawnMonsterChainBindEffect(hitCenter, killed, stunDuration) {
    const cageGroup = new THREE.Group();
    cageGroup.position.copy(hitCenter);

    const coilMat = new THREE.MeshBasicMaterial({
      color: 0xff1e42,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    for (let i = 0; i < 3; i++) {
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.78, 0.065, 8, 20),
        coilMat
      );
      coil.rotation.set(
        Math.PI * 0.35 + i * 0.6,
        i * 0.9,
        (i - 1) * 0.5
      );
      cageGroup.add(coil);
    }
    this.game.scene.add(cageGroup);

    // إذا قُتل الوحش بالسلاسل، تتطاير شظايا قرمزية مُمزقة من جسده
    const shatterPieces = [];
    if (killed) {
      const pieceGeo = new THREE.OctahedronGeometry(0.16, 0);
      for (let i = 0; i < 14; i++) {
        const pMat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xff1e42 : 0x2a142d,
          transparent: true,
          opacity: 1.0
        });
        const piece = new THREE.Mesh(pieceGeo, pMat);
        piece.position.copy(hitCenter);
        const a = (i / 14) * Math.PI * 2;
        shatterPieces.push({
          mesh: piece,
          mat: pMat,
          vx: Math.cos(a) * (4 + Math.random() * 4),
          vy: 2 + Math.random() * 4,
          vz: Math.sin(a) * (4 + Math.random() * 4)
        });
        this.game.scene.add(piece);
      }
    }

    this.effects.push({
      type: "chain_bind",
      age: 0,
      duration: killed ? 0.6 : stunDuration,
      cageGroup,
      coilMat,
      shatterPieces,
      killed
    });
  }

  // إفكت 3: موجة سحق الوحش داخل الأرضية
  spawnMonsterCrushImpact(hitCenter, killed) {
    const flatMat = new THREE.MeshBasicMaterial({
      map: this.craterTex,
      color: 0xff1e42,
      transparent: true,
      opacity: 0.98,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const flatDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(killed ? 3.2 : 2.3, killed ? 3.2 : 2.3),
      flatMat
    );
    flatDecal.position.set(hitCenter.x, 0.09, hitCenter.z);
    flatDecal.rotation.x = -Math.PI / 2;
    this.game.scene.add(flatDecal);

    this.effects.push({
      type: "crush_impact",
      age: 0,
      duration: 0.75,
      flatDecal,
      flatMat
    });
  }

  // =========================================================================
  // تطبيق حركة جسم ماكيما وانحنائها الخاص بكل قدرة من القدرات الثلاث
  // =========================================================================
  applyMakimaSkillBodyPose(dt) {
    const rig = this.getCharacterRig();
    if (!rig || !rig.root) return;

    const p = this.skillPose;
    const total = p.windupDuration + p.fireDuration + p.recoveryDuration;

    if (!p.active) {
      if (rig.swordObj && !rig.swordObj.visible) {
        rig.swordObj.visible = true;
      }
      if (Math.abs(rig.root.position.y) > 0.001) {
        rig.root.position.y = Math.max(0, rig.root.position.y - dt * 4.0);
      }
      return;
    }

    p.timer += dt;

    if (!p.fired && p.timer >= p.windupDuration) {
      p.fired = true;
      if (p.skillIndex === 0) this.executeMakimaBangBlast();
      else if (p.skillIndex === 1) this.executeChainsOfControl();
      else if (p.skillIndex === 2) this.executeRitualCrush();
    }

    if (p.timer >= total) {
      p.active = false;
      this.cleanupSkillCharge();
      if (rig.swordObj) rig.swordObj.visible = true;
      rig.root.position.y = 0;
      return;
    }

    if (rig.swordObj) {
      rig.swordObj.visible = p.timer > p.windupDuration + p.fireDuration * 0.85;
    }

    let weight = 1.0;
    let actionPhase = 0.0;

    if (p.timer < p.windupDuration) {
      const t = p.timer / p.windupDuration;
      weight = 1 - Math.pow(1 - t, 3);
    } else if (p.timer < p.windupDuration + p.fireDuration) {
      const t = (p.timer - p.windupDuration) / p.fireDuration;
      weight = 1.0;
      actionPhase = Math.sin(Math.min(1, t * 2.2) * (Math.PI * 0.5)) * (1 - t * 0.4);
    } else {
      const t =
        (p.timer - p.windupDuration - p.fireDuration) / p.recoveryDuration;
      weight = 1 - t * t * (3 - 2 * t);
      actionPhase = 0.22 * (1 - t);
    }

    // تحديث شحنة الاستعداد أمام/خلف/تحت ماكيما
    if (p.chargeGroup && p.chargeLight) {
      const forward = this.getPlayerForward();
      if (p.skillIndex === 0) {
        p.chargeGroup.position.set(
          rig.root.position.x + forward.x * 0.98 - forward.z * 0.2,
          1.36,
          rig.root.position.z + forward.z * 0.98 + forward.x * 0.2
        );
        p.chargeGroup.scale.setScalar(0.75 + weight * 0.8);
      } else if (p.skillIndex === 1) {
        p.chargeGroup.position.set(
          rig.root.position.x - forward.x * 0.35,
          1.45,
          rig.root.position.z - forward.z * 0.35
        );
        p.chargeGroup.rotation.z += dt * 8;
        p.chargeGroup.scale.setScalar(0.6 + weight * 0.7);
      } else if (p.skillIndex === 2) {
        p.chargeGroup.position.set(rig.root.position.x, 0.08, rig.root.position.z);
        p.chargeGroup.rotation.y += dt * 7;
      }
      p.chargeLight.position.copy(p.chargeGroup.position);
    }

    const blendBone = (bone, tx, ty, tz) => {
      if (!bone) return;
      bone.rotation.x += (tx - bone.rotation.x) * weight;
      bone.rotation.y += (ty - bone.rotation.y) * weight;
      bone.rotation.z += (tz - bone.rotation.z) * weight;
    };

    if (p.skillIndex === 0) {
      // -------------------------------------------------------------------
      // وضعية القدرة 1: طلقة الفراغ — بانغ! (تصويب بالإصبع + ارتداد حاد للخلف)
      // -------------------------------------------------------------------
      if (rig.hips) {
        rig.hips.position.y -= (0.045 + 0.055 * actionPhase) * weight;
        blendBone(
          rig.hips,
          0.04 - 0.08 * actionPhase,
          0.22 * (1 - actionPhase * 0.4),
          0
        );
      }
      blendBone(rig.spine, 0.08 - 0.22 * actionPhase, -0.12, 0.02);
      blendBone(rig.chest, 0.06 - 0.18 * actionPhase, -0.08, 0);
      blendBone(rig.head, -0.04 - 0.12 * actionPhase, 0.04, 0.06);

      blendBone(rig.rightUpperArm, -1.46 - 0.44 * actionPhase, 0.18, -0.14);
      blendBone(rig.rightForeArm, -0.06 - 0.22 * actionPhase, 0, 0);
      blendBone(rig.rightHand, 0.18 - 0.52 * actionPhase, 0, 0);
      blendBone(rig.leftUpperArm, 0.28 + 0.16 * actionPhase, -0.1, 0.18);
    } else if (p.skillIndex === 1) {
      // -------------------------------------------------------------------
      // وضعية القدرة 2: أغلال السيطرة (فتح الذراعين للجانبين ثم إطباقهما بقوة)
      // -------------------------------------------------------------------
      const snap = actionPhase; // 0 عند الفتح، 1 عند إطباق السلاسل
      if (rig.hips) {
        rig.hips.position.y -= 0.05 * weight;
        blendBone(rig.hips, -0.04 + 0.12 * snap, 0, 0);
      }
      blendBone(rig.spine, -0.18 + 0.34 * snap, 0, 0);
      blendBone(rig.chest, -0.16 + 0.28 * snap, 0, 0);
      blendBone(rig.head, 0.08 + 0.1 * snap, 0, -0.05);

      // فتح الذراعين بعرض الكتفين ثم إطباقهما أمام الصدر لشدّ الأغلال
      blendBone(
        rig.rightUpperArm,
        -0.45 - 0.85 * snap,
        0.35 - 0.95 * snap,
        -1.15 + 1.05 * snap
      );
      blendBone(rig.rightForeArm, -0.25 - 0.65 * snap, 0, 0);

      blendBone(
        rig.leftUpperArm,
        -0.45 - 0.85 * snap,
        -0.35 + 0.95 * snap,
        1.15 - 1.05 * snap
      );
      blendBone(rig.leftForeArm, -0.25 - 0.65 * snap, 0, 0);
    } else if (p.skillIndex === 2) {
      // -------------------------------------------------------------------
      // وضعية القدرة 3: طقس السحق السماوي (ختم اليدين + ارتفاع ثم إسقاط ساحق)
      // -------------------------------------------------------------------
      const slam = actionPhase;
      const hoverHeight =
        p.timer < p.windupDuration
          ? 0.45 * weight
          : 0.45 * Math.max(0, 1 - slam * 1.4);
      rig.root.position.y = hoverHeight;

      if (rig.hips) {
        rig.hips.position.y -= 0.09 * slam * weight;
        blendBone(rig.hips, 0.08 + 0.16 * slam, 0, 0);
      }
      blendBone(rig.spine, 0.1 + 0.26 * slam, 0, 0);
      blendBone(rig.chest, 0.08 + 0.2 * slam, 0, 0);
      blendBone(rig.head, 0.14 + 0.12 * slam, 0, 0);

      // ضمّ اليدين معاً في ختم طقسي ثم دفعهما للأسفل بقوة
      blendBone(rig.rightUpperArm, -1.05 + 0.55 * slam, -0.58, -0.25);
      blendBone(rig.rightForeArm, -0.95 + 0.45 * slam, 0, 0);

      blendBone(rig.leftUpperArm, -1.05 + 0.55 * slam, 0.58, 0.25);
      blendBone(rig.leftForeArm, -0.95 + 0.45 * slam, 0, 0);
    }
  }

  update(dt) {
    for (const key of Object.keys(this.cooldowns)) {
      if (this.cooldowns[key] > 0) {
        this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt);
      }
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      dt *= 0.22;
    }

    this.applyMakimaSkillBodyPose(dt);

    if (this.cameraKickTimer > 0 && this.game.camera) {
      this.cameraKickTimer = Math.max(0, this.cameraKickTimer - dt);
      const kickAmp = (this.cameraKickTimer / 0.3) * 0.18;
      this.game.camera.position.x +=
        this.cameraKickDir.x * kickAmp + (Math.random() - 0.5) * kickAmp * 0.7;
      this.game.camera.position.y +=
        this.cameraKickDir.y * kickAmp + (Math.random() - 0.5) * kickAmp * 0.7;
      this.game.camera.position.z +=
        this.cameraKickDir.z * kickAmp + (Math.random() - 0.5) * kickAmp * 0.7;
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      const t = Math.min(1, fx.age / fx.duration);

      if (fx.type === "makima_bang") {
        const beamFade = Math.max(0, 1 - Math.pow(t, 0.75));
        const pulseWidth = (1 - t * 0.65) * (1 + Math.sin(fx.age * 60) * 0.12);
        fx.beamGroup.scale.set(pulseWidth, pulseWidth, 1);
        fx.coreMat.opacity = beamFade;
        fx.innerAuraMat.opacity = beamFade * 0.9;
        fx.outerAuraMat.opacity = beamFade * 0.45;

        for (const r of fx.sonicRings) {
          const ringScale = 1 + t * (3.6 + r.index * 0.55);
          r.mesh.scale.set(ringScale, ringScale, 1);
          r.mesh.rotation.z += dt * 10;
          r.mat.opacity = Math.max(0, 1 - t * 1.15);
        }

        fx.scorchMat.opacity = Math.max(0, 0.85 * (1 - t * 0.85));

        for (const p of fx.debrisParticles) {
          p.vy -= 19.5 * dt;
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          if (p.mesh.position.y < 0.08) {
            p.mesh.position.y = 0.08;
            p.vy = Math.abs(p.vy) * 0.4;
            p.vx *= 0.75;
            p.vz *= 0.75;
          }
          p.mesh.rotation.x += p.spin * dt;
          p.mesh.rotation.y += p.spin * dt;
          p.mat.opacity = Math.max(0, 1 - t);
        }

        fx.muzzleLight.intensity = 6.5 * Math.max(0, 1 - t * 2.2);
        fx.impactLight.intensity = 7.5 * Math.max(0, 1 - t * 1.8);

        if (t >= 1) {
          this.game.scene.remove(fx.beamGroup);
          fx.beamGroup.traverse((c) => {
            if (c.geometry) c.geometry.dispose();
            if (c.material) c.material.dispose();
          });
          for (const r of fx.sonicRings) {
            this.game.scene.remove(r.mesh);
            r.mesh.geometry.dispose();
            r.mat.dispose();
          }
          this.game.scene.remove(fx.floorScorch);
          fx.floorScorch.geometry.dispose();
          fx.scorchMat.dispose();
          for (const p of fx.debrisParticles) {
            this.game.scene.remove(p.mesh);
            p.mesh.geometry.dispose();
            p.mat.dispose();
          }
          this.game.scene.remove(fx.muzzleLight);
          this.game.scene.remove(fx.impactLight);
          this.effects.splice(i, 1);
        }
      } else if (fx.type === "chains_control") {
        fx.auraGroup.rotation.y += dt * 4.5;
        fx.sealMat.opacity = Math.max(0, 0.95 * (1 - t));
        for (const ch of fx.chains) {
          ch.mat.opacity = Math.max(0, 1 - t * 1.1);
          ch.group.rotation.z += dt * 14;
        }
        fx.light.intensity = 7.0 * Math.max(0, 1 - t * 1.5);

        if (t >= 1) {
          this.game.scene.remove(fx.auraGroup);
          fx.auraGroup.traverse((c) => {
            if (c.geometry) c.geometry.dispose();
            if (c.material) c.material.dispose();
          });
          for (const ch of fx.chains) {
            this.game.scene.remove(ch.group);
            ch.group.traverse((c) => {
              if (c.geometry) c.geometry.dispose();
            });
            ch.mat.dispose();
          }
          this.game.scene.remove(fx.light);
          this.effects.splice(i, 1);
        }
      } else if (fx.type === "ritual_crush") {
        fx.upperMandala.rotation.z += dt * 3.2;
        fx.innerMandala.rotation.z -= dt * 5.0;
        fx.mandalaMat.opacity = Math.max(0, 1 - t * 0.9);
        fx.pillarMat.opacity = Math.max(0, 0.55 * (1 - t * 1.35));

        for (const sr of fx.shockRings) {
          const sc = 1 + t * (3.2 + sr.idx * 0.65);
          sr.mesh.scale.set(sc, sc, 1);
          sr.mat.opacity = Math.max(0, 1 - t * 1.1);
        }

        for (const d of fx.rockDebris) {
          d.vy -= 18 * dt;
          d.mesh.position.x += d.vx * dt;
          d.mesh.position.y += d.vy * dt;
          d.mesh.position.z += d.vz * dt;
          if (d.mesh.position.y < 0.08) {
            d.mesh.position.y = 0.08;
            d.vy = Math.abs(d.vy) * 0.35;
          }
          d.mesh.rotation.x += d.spin * dt;
          d.mesh.rotation.y += d.spin * dt;
          d.mat.opacity = Math.max(0, 1 - t);
        }

        fx.crushLight.intensity = 8.5 * Math.max(0, 1 - t * 1.6);

        if (t >= 1) {
          this.game.scene.remove(fx.skyGroup);
          fx.skyGroup.traverse((c) => {
            if (c.geometry) c.geometry.dispose();
          });
          fx.mandalaMat.dispose();

          this.game.scene.remove(fx.gravityBeam);
          fx.gravityBeam.geometry.dispose();
          fx.pillarMat.dispose();

          for (const sr of fx.shockRings) {
            this.game.scene.remove(sr.mesh);
            sr.mesh.geometry.dispose();
            sr.mat.dispose();
          }
          for (const d of fx.rockDebris) {
            this.game.scene.remove(d.mesh);
            d.mesh.geometry.dispose();
            d.mat.dispose();
          }
          this.game.scene.remove(fx.crushLight);
          this.effects.splice(i, 1);
        }
      } else if (fx.type === "pierce_burst") {
        const s = 1 + t * 1.9;
        fx.woundSprite.scale.set(2.4 * s, 2.4 * s, 1);
        fx.woundMat.opacity = Math.max(0, 1 - t);
        fx.exitCone.scale.set(1 + t * 0.9, 1 + t * 0.7, 1 + t * 0.9);
        fx.exitConeMat.opacity = Math.max(0, 1 - t * 1.1);
        for (const sp of fx.sparks) {
          sp.vel.y -= 12 * dt;
          sp.mesh.position.addScaledVector(sp.vel, dt);
          sp.mat.opacity = Math.max(0, 1 - t);
        }
        if (t >= 1) {
          this.game.scene.remove(fx.woundSprite);
          fx.woundMat.dispose();
          this.game.scene.remove(fx.exitCone);
          fx.exitCone.geometry.dispose();
          fx.exitConeMat.dispose();
          for (const sp of fx.sparks) {
            this.game.scene.remove(sp.mesh);
            sp.mesh.geometry.dispose();
            sp.mat.dispose();
          }
          this.effects.splice(i, 1);
        }
      } else if (fx.type === "chain_bind") {
        fx.cageGroup.rotation.y += dt * 6;
        fx.cageGroup.scale.setScalar(1 - Math.sin(t * Math.PI) * 0.25);
        fx.coilMat.opacity = Math.max(0, 1 - t);
        for (const sp of fx.shatterPieces) {
          sp.vy -= 14 * dt;
          sp.mesh.position.x += sp.vx * dt;
          sp.mesh.position.y += sp.vy * dt;
          sp.mesh.position.z += sp.vz * dt;
          sp.mat.opacity = Math.max(0, 1 - t);
        }
        if (t >= 1) {
          this.game.scene.remove(fx.cageGroup);
          fx.cageGroup.traverse((c) => {
            if (c.geometry) c.geometry.dispose();
          });
          fx.coilMat.dispose();
          for (const sp of fx.shatterPieces) {
            this.game.scene.remove(sp.mesh);
            sp.mesh.geometry.dispose();
            sp.mat.dispose();
          }
          this.effects.splice(i, 1);
        }
      } else if (fx.type === "crush_impact") {
        fx.flatDecal.scale.setScalar(1 + t * 0.45);
        fx.flatMat.opacity = Math.max(0, 1 - t);
        if (t >= 1) {
          this.game.scene.remove(fx.flatDecal);
          fx.flatDecal.geometry.dispose();
          fx.flatMat.dispose();
          this.effects.splice(i, 1);
        }
      } else if (fx.type === "slash") {
        fx.mesh.scale.setScalar(1 + t * 0.45);
        fx.mesh.material.opacity = Math.max(0, 1 - t);
        if (t >= 1) {
          this.game.scene.remove(fx.mesh);
          fx.mesh.geometry.dispose();
          fx.mesh.material.dispose();
          this.effects.splice(i, 1);
        }
      }
    }
  }
}
