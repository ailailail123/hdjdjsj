// =========================================
// src/monsters.js
// وحوش الغابة (مستوى 1)، الذكاء الاصطناعي، والـ XP
// =========================================

import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";

export class MonsterSystem {
  constructor(game) {
    this.game = game;
    this.monsters = [];
    this.spawnMonsters();
  }

  createMonsterMesh(index) {
    const tpl = GAME_CONFIG.monsterTemplate;
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x2a1f3d,
      roughness: 0.72,
      metalness: 0.15,
    });

    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.85,
    });

    // جسم الوحش الظلي
    const torso = new THREE.Mesh(
      new THREE.ConeGeometry(0.58, 1.55, 8),
      bodyMat
    );
    torso.position.y = 0.85;
    torso.castShadow = true;
    group.add(torso);

    const head = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.36, 0),
      bodyMat
    );
    head.position.y = 1.72;
    head.castShadow = true;
    group.add(head);

    // عيون متوهجة
    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
    leftEye.position.set(0.12, 1.75, 0.3);
    group.add(leftEye);

    const rightEye = leftEye.clone();
    rightEye.position.x = -0.12;
    group.add(rightEye);

    // مخالب/قرون بسيطة
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.4,
      metalness: 0.6,
    });
    const leftHorn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 6), hornMat);
    leftHorn.position.set(0.22, 2.02, 0.02);
    leftHorn.rotation.z = -0.35;
    group.add(leftHorn);

    const rightHorn = leftHorn.clone();
    rightHorn.position.x = -0.22;
    rightHorn.rotation.z = 0.35;
    group.add(rightHorn);

    // شريط صحة صغير فوق الوحش
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.13),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    hpBg.position.y = 2.38;
    group.add(hpBg);

    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.04, 0.085),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
    );
    hpFill.position.set(0, 2.38, 0.01);
    group.add(hpFill);

    return {
      id: `monster_${index + 1}`,
      name: `${tpl.name} #${index + 1}`,
      level: tpl.level,
      mesh: group,
      hpFill,
      maxHp: tpl.maxHp,
      hp: tpl.maxHp,
      atk: tpl.atk,
      moveSpeed: tpl.moveSpeed,
      aggroRange: tpl.aggroRange,
      attackRange: tpl.attackRange,
      attackCooldownMax: tpl.attackCooldown,
      attackCooldown: 0,
      xpReward: tpl.xpReward,
      respawnDelay: tpl.respawnDelay,
      respawnTimer: 0,
      isAlive: true,
      homePos: new THREE.Vector3(),
      hitFlashTimer: 0,
      bodyMat,
    };
  }

  spawnMonsters() {
    const count = GAME_CONFIG.monsterTemplate.count;
    for (let i = 0; i < count; i++) {
      const m = this.createMonsterMesh(i);
      const angle = (i / count) * Math.PI * 2 + 0.35;
      const radius = 8.5 + (i % 3) * 3.8;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      m.homePos.set(x, 0, z);
      m.mesh.position.copy(m.homePos);
      this.game.scene.add(m.mesh);
      this.monsters.push(m);
    }
  }

  applyDamageInCone(center, forward, range, damageAmount) {
    let anyHit = false;

    for (const m of this.monsters) {
      if (!m.isAlive) continue;

      const toMonster = new THREE.Vector3(
        m.mesh.position.x - center.x,
        0,
        m.mesh.position.z - center.z
      );
      const dist = toMonster.length();
      if (dist > range + 0.65) continue;

      if (dist > 0.0001) {
        toMonster.normalize();
        const dot = forward.dot(toMonster);
        // زاوية هجوم أمامية واسعة ومريحة
        if (dot < -0.15 && dist > 1.35) continue;
      }

      m.hp = Math.max(0, m.hp - damageAmount);
      m.hitFlashTimer = 0.14;
      anyHit = true;

      // دفع خفيف للخلف (Knockback)
      if (dist > 0.001) {
        m.mesh.position.addScaledVector(toMonster, 0.32);
        this.game.world.resolveCollisions(m.mesh.position, 0.55);
      }

      // تحديث شريط صحة الوحش
      const ratio = m.maxHp > 0 ? m.hp / m.maxHp : 0;
      m.hpFill.scale.x = Math.max(0.001, ratio);
      m.hpFill.position.x = -(1 - ratio) * 0.52;

      if (m.hp <= 0) {
        this.handleMonsterDeath(m);
      }
    }

    return anyHit;
  }

  handleMonsterDeath(m) {
    m.isAlive = false;
    m.mesh.visible = false;
    m.respawnTimer = m.respawnDelay;

    this.game.ui.showToast(`⚔️ هزمت ${m.name} (+${m.xpReward} XP)`);
    this.game.gainXp(m.xpReward);
  }

  respawnMonster(m) {
    m.isAlive = true;
    m.hp = m.maxHp;
    m.attackCooldown = 0.6;
    m.mesh.position.copy(m.homePos);
    m.hpFill.scale.x = 1;
    m.hpFill.position.x = 0;
    m.mesh.visible = true;
  }

  update(dt) {
    const playerPos = this.game.character.root.position;

    for (const m of this.monsters) {
      if (!m.isAlive) {
        m.respawnTimer -= dt;
        if (m.respawnTimer <= 0) {
          this.respawnMonster(m);
        }
        continue;
      }

      if (m.attackCooldown > 0) {
        m.attackCooldown = Math.max(0, m.attackCooldown - dt);
      }

      // وميض عند تلقي الضربة
      if (m.hitFlashTimer > 0) {
        m.hitFlashTimer = Math.max(0, m.hitFlashTimer - dt);
        m.bodyMat.emissive.setHex(0xffffff);
        m.bodyMat.emissiveIntensity = 0.55;
      } else {
        m.bodyMat.emissive.setHex(0x000000);
        m.bodyMat.emissiveIntensity = 0;
      }

      // توجيه شريط الصحة نحو الكاميرا
      m.hpFill.parent.children.forEach((child) => {
        if (child.geometry && child.geometry.type === "PlaneGeometry") {
          child.lookAt(this.game.camera.position);
        }
      });

      const dx = playerPos.x - m.mesh.position.x;
      const dz = playerPos.z - m.mesh.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= m.aggroRange && dist > 0.001) {
        const dirX = dx / dist;
        const dirZ = dz / dist;
        m.mesh.rotation.y = Math.atan2(dirX, dirZ);

        if (dist > m.attackRange) {
          m.mesh.position.x += dirX * m.moveSpeed * dt;
          m.mesh.position.z += dirZ * m.moveSpeed * dt;
          this.game.world.resolveCollisions(m.mesh.position, 0.55);
        } else if (m.attackCooldown <= 0) {
          m.attackCooldown = m.attackCooldownMax;
          this.game.damagePlayer(m.atk);
        }
      } else {
        // عودة هادئة نحو نقطة التمركز إذا ابتعد اللاعب
        const hdx = m.homePos.x - m.mesh.position.x;
        const hdz = m.homePos.z - m.mesh.position.z;
        const hdist = Math.hypot(hdx, hdz);
        if (hdist > 0.3) {
          m.mesh.position.x += (hdx / hdist) * (m.moveSpeed * 0.6) * dt;
          m.mesh.position.z += (hdz / hdist) * (m.moveSpeed * 0.6) * dt;
          m.mesh.rotation.y = Math.atan2(hdx, hdz);
        }
      }
    }
  }
}
