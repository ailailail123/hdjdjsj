import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";

export class MonsterSystem {
  constructor(game) {
    this.game = game;
    this.monsters = [];
    this.room1Cleared = false;
    this.room2Cleared = false;
    this.waveResetTimer = 0;
    this.trapHitCooldown = 0;

    // هندسيات وخامات مشتركة لتسريع التحميل على الآيباد
    this.shared = {
      wolfTorso: new THREE.CylinderGeometry(0.54, 0.36, 1.25, 8),
      wolfSpine: new THREE.ConeGeometry(0.09, 0.36, 5),
      wolfHead: new THREE.BoxGeometry(0.46, 0.42, 0.48),
      wolfSnout: new THREE.ConeGeometry(0.2, 0.52, 6),
      wolfEar: new THREE.ConeGeometry(0.09, 0.32, 5),
      wolfEye: new THREE.SphereGeometry(0.045, 6, 6),
      wolfFang: new THREE.ConeGeometry(0.028, 0.14, 4),
      wolfUpperArm: new THREE.CylinderGeometry(0.15, 0.12, 0.72, 6),
      wolfForearm: new THREE.CylinderGeometry(0.13, 0.1, 0.7, 6),
      wolfClaw: new THREE.ConeGeometry(0.032, 0.28, 4),
      wolfLeg: new THREE.CylinderGeometry(0.16, 0.11, 0.92, 6),
      wolfTail: new THREE.ConeGeometry(0.11, 0.75, 5),
      batTorso: new THREE.SphereGeometry(0.46, 10, 8),
      batHead: new THREE.SphereGeometry(0.32, 8, 8),
      batEar: new THREE.ConeGeometry(0.12, 0.48, 5),
      batWingIn: new THREE.BoxGeometry(0.95, 0.78, 0.04),
      batWingOut: new THREE.ConeGeometry(0.45, 1.05, 4),
      hpBg: new THREE.PlaneGeometry(1.5, 0.18),
      hpFill: new THREE.PlaneGeometry(1.42, 0.12)
    };

    this.spawnPalaceWaves();
  }

  createWerewolfMesh() {
    const root = new THREE.Group();

    const furMat = new THREE.MeshLambertMaterial({ color: 0x26202b });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0x3b2632 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
    const fangMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const clawMat = new THREE.MeshLambertMaterial({
      color: 0xdbeafe,
      emissive: 0x4c0519,
      emissiveIntensity: 0.4
    });

    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 1.15;
    root.add(bodyPivot);

    const torso = new THREE.Mesh(this.shared.wolfTorso, furMat);
    torso.rotation.x = 0.38;
    torso.position.set(0, 0.25, 0.08);
    bodyPivot.add(torso);

    for (let i = 0; i < 4; i++) {
      const spike = new THREE.Mesh(this.shared.wolfSpine, clawMat);
      spike.position.set(0, 0.68 - i * 0.22, -0.26 - i * 0.06);
      spike.rotation.x = -0.85;
      bodyPivot.add(spike);
    }

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.78, 0.46);
    bodyPivot.add(headGroup);

    headGroup.add(new THREE.Mesh(this.shared.wolfHead, furMat));

    const snout = new THREE.Mesh(this.shared.wolfSnout, skinMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.04, 0.42);
    headGroup.add(snout);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(this.shared.wolfEar, furMat);
      ear.position.set(side * 0.17, 0.3, -0.05);
      ear.rotation.z = -side * 0.22;
      headGroup.add(ear);

      const eye = new THREE.Mesh(this.shared.wolfEye, eyeMat);
      eye.position.set(side * 0.13, 0.07, 0.24);
      headGroup.add(eye);

      const fang = new THREE.Mesh(this.shared.wolfFang, fangMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.08, -0.14, 0.48);
      headGroup.add(fang);
    }

    const buildArm = (side) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.62, 0.62, 0.18);

      const upper = new THREE.Mesh(this.shared.wolfUpperArm, furMat);
      upper.position.y = -0.32;
      upper.rotation.z = side * 0.18;
      armPivot.add(upper);

      const forearm = new THREE.Mesh(this.shared.wolfForearm, skinMat);
      forearm.position.set(side * 0.08, -0.82, 0.16);
      forearm.rotation.x = -0.45;
      armPivot.add(forearm);

      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(this.shared.wolfClaw, clawMat);
        claw.position.set(side * 0.08 + c * 0.055, -1.16, 0.32);
        claw.rotation.x = Math.PI * 0.78;
        armPivot.add(claw);
      }

      bodyPivot.add(armPivot);
      return armPivot;
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    const buildLeg = (side) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.28, -0.28, -0.05);
      const leg = new THREE.Mesh(this.shared.wolfLeg, furMat);
      leg.position.y = -0.45;
      legPivot.add(leg);
      bodyPivot.add(legPivot);
      return legPivot;
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);

    const tail = new THREE.Mesh(this.shared.wolfTail, furMat);
    tail.position.set(0, -0.22, -0.42);
    tail.rotation.x = -2.1;
    bodyPivot.add(tail);

    return {
      root,
      bodyPivot,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      tail,
      materials: [furMat, skinMat]
    };
  }

  createGiantBatMesh() {
    const root = new THREE.Group();

    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x1e132b });
    const wingMat = new THREE.MeshLambertMaterial({
      color: 0x4c1d4b,
      side: THREE.DoubleSide
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const fangMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 1.65;
    root.add(bodyPivot);

    const torso = new THREE.Mesh(this.shared.batTorso, bodyMat);
    torso.scale.set(0.95, 1.35, 0.85);
    bodyPivot.add(torso);

    const head = new THREE.Mesh(this.shared.batHead, bodyMat);
    head.position.set(0, 0.58, 0.14);
    bodyPivot.add(head);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(this.shared.batEar, bodyMat);
      ear.position.set(side * 0.18, 0.92, 0.12);
      ear.rotation.z = -side * 0.25;
      bodyPivot.add(ear);

      const eye = new THREE.Mesh(this.shared.wolfEye, eyeMat);
      eye.position.set(side * 0.12, 0.62, 0.38);
      bodyPivot.add(eye);

      const fang = new THREE.Mesh(this.shared.wolfFang, fangMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.08, 0.42, 0.38);
      bodyPivot.add(fang);
    }

    const buildWing = (side) => {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * 0.35, 0.28, -0.05);

      const innerMembrane = new THREE.Mesh(this.shared.batWingIn, wingMat);
      innerMembrane.position.set(side * 0.48, 0.05, -0.05);
      wingPivot.add(innerMembrane);

      const outerTip = new THREE.Mesh(this.shared.batWingOut, wingMat);
      outerTip.rotation.z = -side * (Math.PI / 2);
      outerTip.scale.set(1.0, 1.0, 0.08);
      outerTip.position.set(side * 1.38, 0.12, -0.05);
      wingPivot.add(outerTip);

      bodyPivot.add(wingPivot);
      return wingPivot;
    };

    const leftWing = buildWing(-1);
    const rightWing = buildWing(1);

    return {
      root,
      bodyPivot,
      leftWing,
      rightWing,
      materials: [bodyMat, wingMat]
    };
  }

  createHealthBarSprite(heightOffset = 2.75) {
    const group = new THREE.Group();
    group.position.y = heightOffset;

    const bg = new THREE.Mesh(
      this.shared.hpBg,
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    group.add(bg);

    const fill = new THREE.Mesh(
      this.shared.hpFill,
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
    );
    fill.position.z = 0.01;
    group.add(fill);

    return { group, fill };
  }

  spawnMonsterEntity(type, room, x, z) {
    const cfg =
      type === "werewolf"
        ? GAME_CONFIG.palace.room1.werewolf
        : GAME_CONFIG.palace.room2.giantBat;

    const rig =
      type === "werewolf"
        ? this.createWerewolfMesh()
        : this.createGiantBatMesh();

    rig.root.position.set(x, 0, z);
    const hpBar = this.createHealthBarSprite(type === "werewolf" ? 2.7 : 2.95);
    rig.root.add(hpBar.group);

    this.game.scene.add(rig.root);

    const monster = {
      type,
      room,
      name: cfg.name,
      level: cfg.level,
      hp: cfg.maxHp,
      maxHp: cfg.maxHp,
      attack: cfg.attack,
      speed: cfg.speed,
      aggroRange: cfg.aggroRange,
      attackRange: cfg.attackRange,
      attackCooldown: cfg.attackCooldown,
      xpReward: cfg.xpReward,
      radius: type === "werewolf" ? 0.85 : 0.9,
      alive: true,
      active: room === 1,
      cooldownTimer: 0.4 + Math.random() * 0.5,
      attackAnimTimer: 0,
      hitFlashTimer: 0,
      stunTimer: 0,
      deformTimer: 0,
      deformMode: "none",
      animPhase: Math.random() * Math.PI * 2,
      spawnPos: new THREE.Vector3(x, 0, z),
      mesh: rig.root,
      rig,
      hpBar
    };

    this.monsters.push(monster);
    return monster;
  }

  spawnPalaceWaves() {
    for (const m of this.monsters) {
      if (m.mesh) this.game.scene.remove(m.mesh);
    }
    this.monsters.length = 0;

    this.room1Cleared = false;
    this.room2Cleared = false;
    this.waveResetTimer = 0;
    this.game.world?.setGateOpen?.(false);

    const r1Spawns = [
      { x: -5.5, z: -7.5 },
      { x: 5.5, z: -10.5 },
      { x: 0.0, z: -17.5 }
    ];
    for (const s of r1Spawns) {
      this.spawnMonsterEntity("werewolf", 1, s.x, s.z);
    }

    const r2Spawns = [
      { x: -6.5, z: -34.0 },
      { x: 6.5, z: -43.0 },
      { x: 0.0, z: -55.0 }
    ];
    for (const s of r2Spawns) {
      this.spawnMonsterEntity("giant_bat", 2, s.x, s.z);
    }
  }

  dealDamageToMonster(m, damageAmount, knockDir, knockback = 1.6) {
    const dmg = Math.max(1, Math.round(Number(damageAmount) || 15));
    m.hp = Math.max(0, m.hp - dmg);
    m.hitFlashTimer = 0.22;

    if (knockDir && knockback !== 0) {
      m.mesh.position.x += knockDir.x * knockback;
      m.mesh.position.z += knockDir.z * knockback;
      this.game.world?.resolveCollisions?.(m.mesh.position, m.radius);
    }

    const ratio = Math.max(0, m.hp / m.maxHp);
    m.hpBar.fill.scale.x = Math.max(0.001, ratio);
    m.hpBar.fill.position.x = -(1 - ratio) * 0.71;

    const killed = m.hp <= 0;
    if (killed) {
      m.alive = false;
      m.mesh.visible = false;
      this.game.gainXp?.(m.xpReward);
      if (this.game.state && typeof this.game.state.souls === "number") {
        this.game.state.souls += m.level * 5;
      }
      this.checkRoomProgression();
    }

    return killed;
  }

  applyDamageInCone(
    center,
    forward,
    range,
    damageAmount,
    minDot = 0.25,
    knockback = 1.6
  ) {
    if (!center || !forward) return 0;

    let hitCount = 0;
    const toMonster = new THREE.Vector3();

    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (!m.alive || !m.active) continue;

      toMonster.subVectors(m.mesh.position, center);
      toMonster.y = 0;
      const dist = toMonster.length();

      if (dist <= range + m.radius) {
        if (dist > 0.001) {
          toMonster.divideScalar(dist);
          const dot = forward.x * toMonster.x + forward.z * toMonster.z;
          if (dot < minDot && dist > 1.35) continue;
        }

        this.dealDamageToMonster(m, damageAmount, toMonster, knockback);
        hitCount++;
      }
    }

    return hitCount;
  }

  applyPiercingLineDamage(
    origin,
    direction,
    maxRange,
    damageAmount,
    beamRadius = 1.15,
    onMonsterPierced = null
  ) {
    if (!origin || !direction) return 0;

    const dir = direction.clone().setY(0).normalize();
    const candidates = [];

    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (!m.alive || !m.active) continue;

      const relX = m.mesh.position.x - origin.x;
      const relZ = m.mesh.position.z - origin.z;
      const along = relX * dir.x + relZ * dir.z;

      if (along < -0.4 || along > maxRange + m.radius) continue;

      const perpX = relX - dir.x * along;
      const perpZ = relZ - dir.z * along;
      const perpDist = Math.hypot(perpX, perpZ);

      if (perpDist <= beamRadius + m.radius) {
        candidates.push({ monster: m, along });
      }
    }

    candidates.sort((a, b) => a.along - b.along);

    for (let i = 0; i < candidates.length; i++) {
      const { monster } = candidates[i];
      const chestY = monster.type === "werewolf" ? 1.25 : 1.65;
      const hitCenter = new THREE.Vector3(
        monster.mesh.position.x,
        chestY,
        monster.mesh.position.z
      );

      monster.deformMode = "pierced";
      monster.deformTimer = 0.85;

      const killed = this.dealDamageToMonster(monster, damageAmount, dir, 3.4);

      if (typeof onMonsterPierced === "function") {
        onMonsterPierced(monster, hitCenter, killed);
      }
    }

    return candidates.length;
  }

  applyChainControl(
    center,
    radius,
    damageAmount,
    pullCenter,
    stunDuration = 1.7,
    onMonsterChained = null
  ) {
    if (!center) return 0;
    let hitCount = 0;
    const pullVec = new THREE.Vector3();

    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (!m.alive || !m.active) continue;

      const dx = m.mesh.position.x - center.x;
      const dz = m.mesh.position.z - center.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= radius + m.radius) {
        const targetPos = pullCenter || center;
        pullVec.set(
          targetPos.x - m.mesh.position.x,
          0,
          targetPos.z - m.mesh.position.z
        );
        const pDist = pullVec.length();
        const pullStep = pDist > 1.8 ? Math.min(pDist - 1.5, 2.8) : 0;
        if (pDist > 0.001) pullVec.divideScalar(pDist);

        m.stunTimer = Math.max(m.stunTimer, stunDuration);
        m.deformMode = "chained";
        m.deformTimer = stunDuration;

        const chestY = m.type === "werewolf" ? 1.25 : 1.65;
        const hitCenter = new THREE.Vector3(
          m.mesh.position.x + pullVec.x * pullStep,
          chestY,
          m.mesh.position.z + pullVec.z * pullStep
        );

        const killed = this.dealDamageToMonster(
          m,
          damageAmount,
          pullVec,
          pullStep
        );
        hitCount++;

        if (typeof onMonsterChained === "function") {
          onMonsterChained(m, hitCenter, killed);
        }
      }
    }

    return hitCount;
  }

  applyRitualCrush(
    center,
    radius,
    damageAmount,
    stunDuration = 1.5,
    onMonsterCrushed = null
  ) {
    if (!center) return 0;
    let hitCount = 0;

    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (!m.alive || !m.active) continue;

      const dx = m.mesh.position.x - center.x;
      const dz = m.mesh.position.z - center.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= radius + m.radius) {
        m.stunTimer = Math.max(m.stunTimer, stunDuration);
        m.deformMode = "flattened";
        m.deformTimer = stunDuration;

        const hitCenter = new THREE.Vector3(
          m.mesh.position.x,
          0.6,
          m.mesh.position.z
        );

        const killed = this.dealDamageToMonster(m, damageAmount, null, 0);
        hitCount++;

        if (typeof onMonsterCrushed === "function") {
          onMonsterCrushed(m, hitCenter, killed);
        }
      }
    }

    return hitCount;
  }

  checkRoomProgression() {
    if (!this.room1Cleared) {
      const r1Alive = this.monsters.some((m) => m.room === 1 && m.alive);
      if (!r1Alive) {
        this.room1Cleared = true;
        this.game.world?.setGateOpen?.(true);
        for (const m of this.monsters) {
          if (m.room === 2) m.active = true;
        }
        this.game.showToast?.(
          "⚔️ تم القضاء على الذئاب المتحولة! فُتحت بوابة القاعة الثانية!"
        );
      }
    }

    if (this.room1Cleared && !this.room2Cleared) {
      const r2Alive = this.monsters.some((m) => m.room === 2 && m.alive);
      if (!r2Alive) {
        this.room2Cleared = true;
        this.waveResetTimer = GAME_CONFIG.palace.traps.respawnWaveDelay;
        this.game.showToast?.(
          "🏆 تم تطهير قاعات القصر بالكامل! ستعود الوحوش بعد قليل."
        );
      }
    }
  }

  update(dt) {
    const playerRoot = this.game.character?.root;
    const playerPos = playerRoot ? playerRoot.position : null;

    if (this.trapHitCooldown > 0) {
      this.trapHitCooldown = Math.max(0, this.trapHitCooldown - dt);
    }

    if (this.game.world?.updateTraps) {
      this.game.world.updateTraps(dt, playerPos, (dmg, label, trapX, trapZ) => {
        if (this.trapHitCooldown > 0) return;
        this.trapHitCooldown = 1.05;
        this.game.damagePlayer?.(dmg);
        this.game.showToast?.(`⚠️ أصابك ${label}! (-${dmg})`);

        if (playerPos) {
          const pushZ = playerPos.z >= trapZ ? 1.1 : -1.1;
          playerPos.z += pushZ;
          this.game.world?.resolveCollisions?.(playerPos, 0.55);
        }
      });
    }

    if (this.room2Cleared && this.waveResetTimer > 0) {
      this.waveResetTimer -= dt;
      if (this.waveResetTimer <= 0) {
        this.spawnPalaceWaves();
        this.game.showToast?.("🌑 عادت الوحوش إلى غرف القصر!");
      }
      return;
    }

    const camPos = this.game.camera?.position;

    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (!m.alive) continue;

      m.animPhase += dt * (m.type === "werewolf" ? 8.5 : 10.5);

      if (camPos) {
        m.hpBar.group.lookAt(camPos);
      }

      if (m.hitFlashTimer > 0) {
        m.hitFlashTimer -= dt;
        for (const mat of m.rig.materials) {
          mat.emissive?.setHex(0x991b1b);
          mat.emissiveIntensity = 0.75;
        }
      } else {
        for (const mat of m.rig.materials) {
          mat.emissive?.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }

      if (m.cooldownTimer > 0) {
        m.cooldownTimer = Math.max(0, m.cooldownTimer - dt);
      }
      if (m.attackAnimTimer > 0) {
        m.attackAnimTimer = Math.max(0, m.attackAnimTimer - dt);
      }

      if (m.deformTimer > 0) {
        m.deformTimer = Math.max(0, m.deformTimer - dt);
        const factor = Math.min(1, m.deformTimer / 0.4);
        if (m.deformMode === "chained") {
          m.rig.bodyPivot.scale.set(
            1 - 0.34 * factor,
            1 + 0.14 * factor,
            1 - 0.34 * factor
          );
          m.rig.bodyPivot.rotation.z =
            Math.sin(m.animPhase * 3.5) * 0.14 * factor;
        } else if (m.deformMode === "flattened") {
          m.rig.bodyPivot.scale.set(
            1 + 0.42 * factor,
            1 - 0.56 * factor,
            1 + 0.42 * factor
          );
          m.rig.bodyPivot.position.y =
            (m.type === "werewolf" ? 1.15 : 1.65) * (1 - 0.48 * factor);
        } else if (m.deformMode === "pierced") {
          m.rig.bodyPivot.rotation.x = -0.35 * factor;
        }
      } else {
        m.rig.bodyPivot.scale.set(1, 1, 1);
        m.rig.bodyPivot.rotation.z = 0;
        m.rig.bodyPivot.rotation.x = 0;
      }

      if (m.stunTimer > 0) {
        m.stunTimer = Math.max(0, m.stunTimer - dt);
        continue;
      }

      if (m.type === "giant_bat") {
        const flap = Math.sin(m.animPhase) * 0.68;
        m.rig.leftWing.rotation.z = flap;
        m.rig.rightWing.rotation.z = -flap;
        m.rig.bodyPivot.position.y = 1.65 + Math.cos(m.animPhase * 0.5) * 0.16;
      }

      if (!m.active || !playerPos) continue;

      const dx = playerPos.x - m.mesh.position.x;
      const dz = playerPos.z - m.mesh.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= m.aggroRange && dist > 0.001) {
        const targetYaw = Math.atan2(dx, dz);
        m.mesh.rotation.y = targetYaw;

        if (dist > m.attackRange) {
          const nx = dx / dist;
          const nz = dz / dist;
          m.mesh.position.x += nx * m.speed * dt;
          m.mesh.position.z += nz * m.speed * dt;
          this.game.world?.resolveCollisions?.(m.mesh.position, m.radius);

          if (m.type === "werewolf") {
            const stride = Math.sin(m.animPhase) * 0.55;
            m.rig.leftLeg.rotation.x = stride;
            m.rig.rightLeg.rotation.x = -stride;
            m.rig.leftArm.rotation.x = -stride * 0.65;
            m.rig.rightArm.rotation.x = stride * 0.65;
            m.rig.bodyPivot.position.y =
              1.15 + Math.abs(Math.cos(m.animPhase)) * 0.09;
          }
        } else if (m.cooldownTimer <= 0) {
          m.cooldownTimer = m.attackCooldown;
          m.attackAnimTimer = 0.35;
          this.game.damagePlayer?.(m.attack);
        }
      }

      if (m.attackAnimTimer > 0) {
        const slash = Math.sin((m.attackAnimTimer / 0.35) * Math.PI);
        if (m.type === "werewolf") {
          m.rig.leftArm.rotation.x = -1.35 * slash;
          m.rig.rightArm.rotation.x = -1.35 * slash;
          m.rig.bodyPivot.position.z = 0.35 * slash;
        } else {
          m.rig.bodyPivot.position.z = 0.45 * slash;
          m.rig.bodyPivot.position.y = 1.65 - 0.45 * slash;
        }
      } else if (m.type === "werewolf") {
        m.rig.bodyPivot.position.z = 0;
      }
    }
  }
}
