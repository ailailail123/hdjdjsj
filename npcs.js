// ============================================================================
// npcs.js — شخصيات مدينة طوكيو، المشاة المنظمون، الذكاء الاصطناعي القتالي، والزعماء
// ============================================================================
import * as THREE from 'three';

// ============================================================================
// 1. إعدادات أنواع الشخصيات (يمكنك تعديلها أو إضافة أنواع جديدة هنا مستقبلاً)
// ============================================================================
export const NPC_ARCHETYPES = {
  SWORD: {
    type: 'SWORD',
    name: 'مبارز كاتانا',
    clothColor: 0x1e3a8a,
    hairColor: 0x38bdf8,
    barColor: 0x38bdf8,
    maxHp: 120,
    damage: 12,
    moveSpeed: 4.5,
    preferredRange: 2.1,
    hitReach: 2.45,
    cooldown: 1.35,
    scale: 1.0
  },
  MAGIC: {
    type: 'MAGIC',
    name: 'ساحر طوكيو',
    clothColor: 0x581c87,
    hairColor: 0xe879f9,
    barColor: 0xc084fc,
    maxHp: 100,
    damage: 14,
    moveSpeed: 4.1,
    preferredRange: 8.5,
    hitReach: 14.0,
    cooldown: 1.85,
    scale: 1.0
  },
  BRAWLER: {
    type: 'BRAWLER',
    name: 'مقاتل يدوي',
    clothColor: 0x9a3412,
    hairColor: 0xfacc15,
    barColor: 0xf97316,
    maxHp: 140,
    damage: 9,
    moveSpeed: 5.2,
    preferredRange: 1.55,
    hitReach: 1.85,
    cooldown: 1.05,
    scale: 1.0
  },
  // [جاهز للمستقبل] نموذج زعيم طوكيو
  BOSS: {
    type: 'BOSS',
    name: 'زعيم شيبويا',
    clothColor: 0x450a0a,
    hairColor: 0xfef08a,
    barColor: 0xef4444,
    maxHp: 450,
    damage: 22,
    moveSpeed: 4.8,
    preferredRange: 2.6,
    hitReach: 3.1,
    cooldown: 1.2,
    scale: 1.32
  }
};

// ============================================================================
// 2. مدير شخصيات المدينة والذكاء الاصطناعي (CityNPCManager)
// ============================================================================
export class CityNPCManager {
  constructor(scene, cityWorld) {
    this.scene = scene;
    this.city = cityWorld;

    this.npcs = [];
    this.projectiles = [];
    this.walkNodes = [];

    // خامة تظليل الأنمي للشخصيات
    const toonColors = new Uint8Array([
      110, 115, 135, 255,
      165, 170, 190, 255,
      215, 220, 235, 255,
      255, 255, 255, 255
    ]);
    this.gradientMap = new THREE.DataTexture(toonColors, 4, 1, THREE.RGBAFormat);
    this.gradientMap.minFilter = THREE.LinearFilter;
    this.gradientMap.magFilter = THREE.LinearFilter;
    this.gradientMap.needsUpdate = true;

    // [ANTI-GLITCH] مشاركة شكل المقذوفات السحرية لتخفيف الضغط على ذاكرة الآيباد والموبايل
    this.sharedOrbGeo = new THREE.SphereGeometry(0.24, 12, 12);

    this.buildWalkwayNetwork();
    this.spawnCityNPCs();
  }

  // إرجاع قائمة الأعداء الأحياء فقط لملف القدرات (abilities.js)
  getActiveNPCs() {
    return this.npcs.filter((n) => n.hp > 0);
  }

  // ==========================================================================
  // 3. شبكة مسارات المشي المنظمة على أرصفة طوكيو
  // ==========================================================================
  buildWalkwayNetwork() {
    const ringCoords = [-51, -34, -26, -9, 9, 26, 34, 51];
    const sidewalkY = this.city ? this.city.Y_SIDEWALK : 0.14;
    this.walkNodes = [];

    for (const x of ringCoords) {
      for (const z of ringCoords) {
        this.walkNodes.push(new THREE.Vector3(x, sidewalkY, z));
      }
    }
  }

  findNextSidewalkTarget(currentPos, prevTarget) {
    const candidates = this.walkNodes.filter((n) => {
      if (prevTarget && n.distanceToSquared(prevTarget) < 1) return false;
      const dx = Math.abs(n.x - currentPos.x);
      const dz = Math.abs(n.z - currentPos.z);
      return (dx < 1.5 && dz > 4 && dz < 22) || (dz < 1.5 && dx > 4 && dx < 22);
    });

    if (candidates.length === 0) {
      return this.walkNodes[Math.floor(Math.random() * this.walkNodes.length)].clone();
    }
    return candidates[Math.floor(Math.random() * candidates.length)].clone();
  }

  // ==========================================================================
  // 4. بناء مجسم الشخصية حسب تخصصها (سيف / سحر / يدوي / زعيم)
  // ==========================================================================
  createCitizenFighterMesh(arch) {
    const group = new THREE.Group();
    if (arch.scale && arch.scale !== 1.0) {
      group.scale.setScalar(arch.scale);
    }

    const skinMat = new THREE.MeshToonMaterial({ color: 0xffe4d6, gradientMap: this.gradientMap });
    const hairMat = new THREE.MeshToonMaterial({ color: arch.hairColor, gradientMap: this.gradientMap });
    const clothMat = new THREE.MeshToonMaterial({ color: arch.clothColor, gradientMap: this.gradientMap });
    const pantsMat = new THREE.MeshToonMaterial({ color: 0x1e293b, gradientMap: this.gradientMap });

    const hips = new THREE.Group();
    hips.position.y = 0.92;
    group.add(hips);

    // الجذع
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.125, 0.44, 14), clothMat);
    torso.position.y = 0.22;
    torso.scale.set(1.05, 1, 0.8);
    torso.castShadow = true;
    hips.add(torso);

    // الرأس والشعر
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 16), skinMat);
    head.position.y = 0.58;
    hips.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.172, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    hair.position.set(0, 0.60, -0.01);
    hair.rotation.x = -0.22;
    hips.add(hair);

    // الأذرع
    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.18, 0.40, 0);
      hips.add(shoulder);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.42, 10), clothMat);
      arm.position.y = -0.20;
      shoulder.add(arm);
      return shoulder;
    };
    const lArm = buildArm(-1);
    const rArm = buildArm(1);

    // سلاح أو هالة حسب تخصص المقاتل
    let weaponMesh = null;
    if (arch.type === 'SWORD' || arch.type === 'BOSS') {
      const bladeLen = arch.type === 'BOSS' ? 1.25 : 0.95;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, bladeLen, 0.038),
        new THREE.MeshStandardMaterial({
          color: arch.type === 'BOSS' ? 0xfef08a : 0xe0f2fe,
          emissive: arch.type === 'BOSS' ? 0xef4444 : 0x38bdf8,
          emissiveIntensity: 0.6
        })
      );
      blade.position.set(0, -0.42, bladeLen * 0.45);
      blade.rotation.x = Math.PI / 2;
      rArm.add(blade);
      weaponMesh = blade;
    } else if (arch.type === 'MAGIC') {
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 1),
        new THREE.MeshBasicMaterial({ color: 0xc084fc })
      );
      orb.position.set(0, -0.45, 0.12);
      rArm.add(orb);
      weaponMesh = orb;
    } else {
      const gloveMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
      const gloveL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), gloveMat);
      gloveL.position.y = -0.42;
      lArm.add(gloveL);

      const gloveR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), gloveMat);
      gloveR.position.y = -0.42;
      rArm.add(gloveR);
      weaponMesh = gloveR;
    }

    // الأرجل
    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.085, 0, 0);
      hips.add(hip);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.038, 0.88, 12), pantsMat);
      leg.position.y = -0.44;
      hip.add(leg);
      return hip;
    };
    const lLeg = buildLeg(-1);
    const rLeg = buildLeg(1);

    // شريط الصحة فوق رأس الشخصية (يظهر عند القتال أو للزعماء)
    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.y = 1.88;
    hpBarGroup.visible = arch.type === 'BOSS';
    group.add(hpBarGroup);

    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.11),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    hpBarGroup.add(hpBg);

    const hpFillMat = new THREE.MeshBasicMaterial({
      color: arch.barColor || 0x38bdf8,
      side: THREE.DoubleSide
    });
    const hpFill = new THREE.Mesh(new THREE.PlaneGeometry(0.91, 0.075), hpFillMat);
    hpFill.position.z = 0.005;
    hpBarGroup.add(hpFill);

    return {
      group,
      hips,
      lArm,
      rArm,
      lLeg,
      rLeg,
      weaponMesh,
      hpBarGroup,
      hpFill
    };
  }

  // توزيع 18 شخصية في أرجاء طوكيو
  spawnCityNPCs() {
    const baseTypes = [NPC_ARCHETYPES.SWORD, NPC_ARCHETYPES.MAGIC, NPC_ARCHETYPES.BRAWLER];

    for (let i = 0; i < 18; i++) {
      const arch = baseTypes[i % baseTypes.length];
      const startNode = this.walkNodes[(i * 3) % this.walkNodes.length].clone();
      const targetNode = this.findNextSidewalkTarget(startNode, null);

      const rig = this.createCitizenFighterMesh(arch);
      rig.group.position.copy(startNode);
      this.scene.add(rig.group);

      this.npcs.push({
        id: i,
        ...rig,
        arch,
        type: arch.type,
        name: arch.name,
        hp: arch.maxHp,
        maxHp: arch.maxHp,
        radius: 0.44 * (arch.scale || 1),
        state: 'PATROL', // PATROL (مشي منظم) أو COMBAT (قتال تفاعلي)
        isBoss: false,
        prevNode: startNode.clone(),
        targetNode,
        facing: 0,
        attackCooldown: 0,
        attackAnimTimer: 0,
        staggerTimer: 0,
        respawnTimer: 0,
        hasDealtDamageThisSwing: false
      });
    }
  }

  // [جاهز للمستقبل] استدعاء زعيم (Boss) في المدينة
  spawnBoss(customArch = null, spawnPos = null) {
    const arch = { ...NPC_ARCHETYPES.BOSS, ...(customArch || {}) };
    const pos = spawnPos ? spawnPos.clone() : new THREE.Vector3(0, 0, -14);
    if (this.city) {
      pos.y = this.city.getGroundHeightAt(pos.x, pos.z);
    }

    const rig = this.createCitizenFighterMesh(arch);
    rig.group.position.copy(pos);
    this.scene.add(rig.group);

    const bossObj = {
      id: Date.now() + Math.random(),
      ...rig,
      arch,
      type: arch.type,
      name: arch.name,
      hp: arch.maxHp,
      maxHp: arch.maxHp,
      radius: 0.56,
      state: 'COMBAT',
      isBoss: true,
      prevNode: pos.clone(),
      targetNode: pos.clone(),
      facing: 0,
      attackCooldown: 0.5,
      attackAnimTimer: 0,
      staggerTimer: 0,
      respawnTimer: 0,
      hasDealtDamageThisSwing: false
    };

    this.npcs.push(bossObj);
    return bossObj;
  }

  // ==========================================================================
  // 5. استقبال الضرر من قدرات ماكيما أو السيف (تستدعيه abilities.js)
  // ==========================================================================
  applyDamage(npc, damage, sourcePos, knockbackDist = 0, stunSeconds = 0.35) {
    if (!npc || npc.hp <= 0) return { killed: false, remainingHp: 0 };

    npc.hp = Math.max(0, npc.hp - damage);
    npc.state = 'COMBAT';
    npc.hpBarGroup.visible = true;
    npc.staggerTimer = Math.max(npc.staggerTimer, stunSeconds);

    // تحديث شريط الصحة فوق رأس العدو
    const ratio = Math.max(0.01, npc.hp / npc.maxHp);
    npc.hpFill.scale.x = ratio;
    npc.hpFill.position.x = -(1 - ratio) * 0.455;

    // [ANTI-GLITCH] دفع العدو للخلف على خطوات صغيرة مع فحص التصادم لمنع اختراق المباني
    if (knockbackDist > 0 && sourcePos) {
      const pushDir = npc.group.position.clone().sub(sourcePos);
      pushDir.y = 0;
      if (pushDir.lengthSq() > 0.001) {
        pushDir.normalize();
        const steps = 4;
        const stepLen = knockbackDist / steps;
        for (let s = 0; s < steps; s++) {
          npc.group.position.addScaledVector(pushDir, stepLen);
          if (this.city) {
            this.city.resolveCircleCollision(npc.group.position, npc.radius);
          }
        }
      }
    }

    const killed = npc.hp <= 0;
    if (killed) {
      npc.group.visible = false;
      npc.respawnTimer = npc.isBoss ? -1 : 8.0;
    }

    return { killed, remainingHp: npc.hp };
  }

  // ==========================================================================
  // 6. المقذوفات السحرية الخاصة بسحرة طوكيو
  // ==========================================================================
  spawnMagicProjectile(originPos, targetPos, damage = 14) {
    const dir = targetPos.clone().sub(originPos);
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);
    dir.normalize();

    const mat = new THREE.MeshBasicMaterial({ color: 0xd946ef });
    const orb = new THREE.Mesh(this.sharedOrbGeo, mat);
    orb.position.copy(originPos).add(new THREE.Vector3(0, 1.05, 0));
    this.scene.add(orb);

    this.projectiles.push({
      mesh: orb,
      mat,
      vel: dir.multiplyScalar(13.5),
      life: 2.6,
      damage
    });
  }

  // [ANTI-GLITCH] فحص اصطدام المقذوف السحري بجدران المباني
  isPointInsideBuilding(pos) {
    if (!this.city || !this.city.colliders) return false;
    for (const box of this.city.colliders) {
      if (pos.y <= box.height && pos.x >= box.minX && pos.x <= box.maxX && pos.z >= box.minZ && pos.z <= box.maxZ) {
        return true;
      }
    }
    return false;
  }

  // ==========================================================================
  // 7. حلقة التحديث الرئيسية لشخصيات المدينة والذكاء الاصطناعي
  // ==========================================================================
  update(dt, elapsed, playerPos, cameraPos, onPlayerDamaged) {
    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const npc = this.npcs[i];

      // إدارة إعادة الإحياء أو حذف الزعماء المهزومين
      if (npc.hp <= 0) {
        if (npc.isBoss) {
          this.scene.remove(npc.group);
          this.npcs.splice(i, 1);
          continue;
        }
        npc.respawnTimer -= dt;
        if (npc.respawnTimer <= 0) {
          npc.hp = npc.maxHp;
          npc.state = 'PATROL';
          npc.hpBarGroup.visible = false;
          npc.hpFill.scale.x = 1;
          npc.hpFill.position.x = 0;
          npc.group.visible = true;
        }
        continue;
      }

      // تدوير شريط الصحة ليواجه الكاميرا دائماً
      if (npc.hpBarGroup.visible && cameraPos) {
        npc.hpBarGroup.lookAt(cameraPos);
      }

      if (npc.staggerTimer > 0) npc.staggerTimer -= dt;
      if (npc.attackCooldown > 0) npc.attackCooldown -= dt;

      const toPlayer = playerPos.clone().sub(npc.group.position);
      toPlayer.y = 0;
      const distToPlayer = toPlayer.length();

      // إذا ابتعد اللاعب مسافة كبيرة، يعود المواطن لوضعه الطبيعي
      if (!npc.isBoss && npc.state === 'COMBAT' && distToPlayer > 28) {
        npc.state = 'PATROL';
        npc.hpBarGroup.visible = false;
      }

      let moveSpeed = 0;

      if (npc.state === 'PATROL') {
        // المشي المنظم على الرصيف من نقطة إلى نقطة
        const toTarget = npc.targetNode.clone().sub(npc.group.position);
        toTarget.y = 0;
        const dist = toTarget.length();

        if (dist < 0.6) {
          const next = this.findNextSidewalkTarget(npc.targetNode, npc.prevNode);
          npc.prevNode.copy(npc.targetNode);
          npc.targetNode.copy(next);
        } else {
          toTarget.normalize();
          moveSpeed = 1.9;
          npc.group.position.addScaledVector(toTarget, moveSpeed * dt);
          npc.facing = Math.atan2(toTarget.x, toTarget.z);
        }
      } else {
        // وضع القتال التفاعلي حسب تخصص الشخصية
        const dirToPlayer = distToPlayer > 0.001 ? toPlayer.clone().normalize() : new THREE.Vector3(0, 0, 1);
        npc.facing = Math.atan2(dirToPlayer.x, dirToPlayer.z);

        const arch = npc.arch;
        if (npc.staggerTimer <= 0 && npc.attackAnimTimer <= 0) {
          if (distToPlayer > arch.preferredRange + 0.4) {
            moveSpeed = arch.moveSpeed;
            npc.group.position.addScaledVector(dirToPlayer, moveSpeed * dt);
          } else if (npc.type === 'MAGIC' && distToPlayer < 5.0) {
            // الساحر يتراجع للخلف إذا اقترب اللاعب منه كثيراً
            moveSpeed = 3.6;
            npc.group.position.addScaledVector(dirToPlayer, -moveSpeed * dt);
          } else if (npc.attackCooldown <= 0) {
            npc.attackAnimTimer = 0.45;
            npc.hasDealtDamageThisSwing = false;
            npc.attackCooldown = arch.cooldown;

            if (npc.type === 'MAGIC') {
              this.spawnMagicProjectile(npc.group.position, playerPos, arch.damage);
            }
          }
        }
      }

      // [ANTI-GLITCH] منع اختراق الجدران والحفاظ على الارتفاع الدقيق للشارع أو الرصيف
      if (this.city) {
        this.city.resolveCircleCollision(npc.group.position, npc.radius);
        npc.group.position.y = this.city.getGroundHeightAt(npc.group.position.x, npc.group.position.z);
      }
      npc.group.rotation.y = npc.facing;

      // تحريك أطراف الشخصية والهجوم
      if (npc.attackAnimTimer > 0) {
        npc.attackAnimTimer -= dt;
        const swing = Math.sin((1 - npc.attackAnimTimer / 0.45) * Math.PI);

        if (npc.type === 'SWORD' || npc.type === 'BOSS') {
          npc.rArm.rotation.x = -1.6 * swing;
          npc.hips.rotation.y = 0.6 * swing;
        } else if (npc.type === 'BRAWLER') {
          npc.rArm.rotation.x = -1.8 * swing;
          npc.lArm.rotation.x = -1.4 * Math.cos(swing * Math.PI);
        } else {
          npc.rArm.rotation.x = -1.9 * swing;
          npc.lArm.rotation.x = -1.9 * swing;
        }

        // احتساب الضرر للاعب في منتصف ضربة السيف أو القتال اليدوي
        if (
          !npc.hasDealtDamageThisSwing &&
          npc.attackAnimTimer < 0.25 &&
          npc.type !== 'MAGIC' &&
          distToPlayer <= npc.arch.hitReach
        ) {
          npc.hasDealtDamageThisSwing = true;
          if (onPlayerDamaged) {
            onPlayerDamaged(npc.arch.damage, npc.name, npc.type);
          }
        }
      } else {
        npc.hips.rotation.y = 0;
        const stride = moveSpeed > 0.2 ? Math.sin(elapsed * (moveSpeed * 2.4)) * (moveSpeed * 0.14) : 0;
        npc.lLeg.rotation.x = stride;
        npc.rLeg.rotation.x = -stride;
        npc.lArm.rotation.x = -stride * 0.7;
        npc.rArm.rotation.x = stride * 0.7;
      }

      if (npc.weaponMesh && npc.type === 'MAGIC') {
        npc.weaponMesh.rotation.y += 4 * dt;
      }
    }

    // تحديث المقذوفات السحرية
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);

      // فحص إصابة اللاعب
      const playerCenter = playerPos.clone().add(new THREE.Vector3(0, 1.0, 0));
      if (p.mesh.position.distanceTo(playerCenter) < 0.85) {
        if (onPlayerDamaged) onPlayerDamaged(p.damage, 'ساحر طوكيو', 'MAGIC');
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.projectiles.splice(i, 1);
        continue;
      }

      // فحص الاصطدام بجدار مبنى أو انتهاء مدة المقذوف
      if (p.life <= 0 || this.isPointInsideBuilding(p.mesh.position)) {
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }
}
