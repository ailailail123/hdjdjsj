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

    this.spawnPalaceWaves();
  }

  // بناء مجسم الذئب المتحول المرعب (المستوى 1 - الغرفة الأولى)
  createWerewolfMesh() {
    const root = new THREE.Group();

    const furMat = new THREE.MeshStandardMaterial({
      color: 0x26202b,
      roughness: 0.82,
      metalness: 0.15
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x3b2632,
      roughness: 0.65,
      metalness: 0.2
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
    const fangMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const clawMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.2,
      metalness: 0.9,
      emissive: 0x4c0519,
      emissiveIntensity: 0.35
    });

    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 1.15;
    root.add(bodyPivot);

    // الجذع العضلي المحدّب
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.36, 1.25, 10),
      furMat
    );
    torso.rotation.x = 0.38;
    torso.position.set(0, 0.25, 0.08);
    bodyPivot.add(torso);

    // أشواك العمود الفقري المرعبة
    const spineGeo = new THREE.ConeGeometry(0.09, 0.36, 5);
    for (let i = 0; i < 4; i++) {
      const spike = new THREE.Mesh(spineGeo, clawMat);
      spike.position.set(0, 0.68 - i * 0.22, -0.26 - i * 0.06);
      spike.rotation.x = -0.85;
      bodyPivot.add(spike);
    }

    // الرأس والخطم والأنياب
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.78, 0.46);
    bodyPivot.add(headGroup);

    const cranium = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.42, 0.48),
      furMat
    );
    headGroup.add(cranium);

    const snout = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.52, 6),
      skinMat
    );
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.04, 0.42);
    headGroup.add(snout);

    // أذنان حادتان
    const earGeo = new THREE.ConeGeometry(0.09, 0.32, 5);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, furMat);
      ear.position.set(side * 0.17, 0.3, -0.05);
      ear.rotation.z = -side * 0.22;
      headGroup.add(ear);

      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 8),
        eyeMat
      );
      eye.position.set(side * 0.13, 0.07, 0.24);
      headGroup.add(eye);

      const fang = new THREE.Mesh(
        new THREE.ConeGeometry(0.028, 0.14, 5),
        fangMat
      );
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.08, -0.14, 0.48);
      headGroup.add(fang);
    }

    // الذراعان الطويلتان والمخالب
    function buildArm(side) {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.62, 0.62, 0.18);

      const upper = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.12, 0.72, 8),
        furMat
      );
      upper.position.y = -0.32;
      upper.rotation.z = side * 0.18;
      armPivot.add(upper);

      const forearm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.1, 0.7, 8),
        skinMat
      );
      forearm.position.set(side * 0.08, -0.82, 0.16);
      forearm.rotation.x = -0.45;
      armPivot.add(forearm);

      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(
          new THREE.ConeGeometry(0.032, 0.28, 5),
          clawMat
        );
        claw.position.set(side * 0.08 + c * 0.055, -1.16, 0.32);
        claw.rotation.x = Math.PI * 0.78;
        armPivot.add(claw);
      }

      bodyPivot.add(armPivot);
      return armPivot;
    }

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    // الساقان الخلفيتان
    function buildLeg(side) {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.28, -0.28, -0.05);

      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.11, 0.92, 8),
        furMat
      );
      leg.position.y = -0.45;
      legPivot.add(leg);

      bodyPivot.add(legPivot);
      return legPivot;
    }

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);

    // ذيل الذئب
    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.75, 6),
      furMat
    );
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

  // بناء مجسم الخفاش الشيطاني العملاق (المستوى 2 - الغرفة الثانية)
  createGiantBatMesh() {
    const root = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e132b,
      roughness: 0.7,
      metalness: 0.25
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x4c1d4b,
      roughness: 0.55,
      metalness: 0.15,
      side: THREE.DoubleSide
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const fangMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 1.65;
    root.add(bodyPivot);

    // جسم الخفاش العملاق
    const torso = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 12, 10),
      bodyMat
    );
    torso.scale.set(0.95, 1.35, 0.85);
    bodyPivot.add(torso);

    // الرأس والأذنان الضخمتان والأنياب
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 10),
      bodyMat
    );
    head.position.set(0, 0.58, 0.14);
    bodyPivot.add(head);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.48, 5),
        bodyMat
      );
      ear.position.set(side * 0.18, 0.92, 0.12);
      ear.rotation.z = -side * 0.25;
      bodyPivot.add(ear);

      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 8, 8),
        eyeMat
      );
      eye.position.set(side * 0.12, 0.62, 0.38);
      bodyPivot.add(eye);

      const fang = new THREE.Mesh(
        new THREE.ConeGeometry(0.03, 0.15, 5),
        fangMat
      );
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.08, 0.42, 0.38);
      bodyPivot.add(fang);

      // مخالب الأرجل السفلية
      const talon = new THREE.Mesh(
        new THREE.ConeGeometry(0.06, 0.35, 5),
        fangMat
      );
      talon.rotation.x = Math.PI;
      talon.position.set(side * 0.18, -0.65, 0.05);
      bodyPivot.add(talon);
    }

    // الأجنحة الجلدية العريضة القابلة للخفقان
    function buildWing(side) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * 0.35, 0.28, -0.05);

      const innerMembrane = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.78, 0.04),
        wingMat
      );
      innerMembrane.position.set(side * 0.48, 0.05, -0.05);
      wingPivot.add(innerMembrane);

      const outerTip = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 1.05, 4),
        wingMat
      );
      outerTip.rotation.z = -side * (Math.PI / 2);
      outerTip.scale.set(1.0, 1.0, 0.08);
      outerTip.position.set(side * 1.38, 0.12, -0.05);
      wingPivot.add(outerTip);

      const boneSpar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.025, 1.55, 6),
        bodyMat
      );
      boneSpar.rotation.z = -side * (Math.PI / 2);
      boneSpar.position.set(side * 0.75, 0.38, 0);
      wingPivot.add(boneSpar);

      bodyPivot.add(wingPivot);
      return wingPivot;
    }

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

  // شريط صحة ثلاثي الأبعاد فوق كل وحش
  createHealthBarSprite(heightOffset = 2.75) {
    const group = new THREE.Group();
    group.position.y = heightOffset;

    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.18),
      new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        side: THREE.DoubleSide
      })
    );
    group.add(bg);

    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.42, 0.12),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide
      })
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
      active: room === 1, // وحوش الغرفة 2 تنتظر فتح البوابة
      cooldownTimer: 0.4 + Math.random() * 0.5,
      attackAnimTimer: 0,
      hitFlashTimer: 0,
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
    // إزالة أي وحوش سابقة من المشهد
    for (const m of this.monsters) {
      if (m.mesh) this.game.scene.remove(m.mesh);
    }
    this.monsters.length = 0;

    this.room1Cleared = false;
    this.room2Cleared = false;
    this.waveResetTimer = 0;
    this.game.world?.setGateOpen?.(false);

    // الغرفة الأولى: 3 ذئاب متحولة مرعبة (المستوى 1)
    const r1Spawns = [
      { x: -5.5, z: -7.5 },
      { x: 5.5, z: -10.5 },
      { x: 0.0, z: -17.5 }
    ];
    for (const s of r1Spawns) {
      this.spawnMonsterEntity("werewolf", 1, s.x, s.z);
    }

    // الغرفة الثانية: 3 خفافيش شيطانية عملاقة (المستوى 2)
    const r2Spawns = [
      { x: -6.5, z: -34.0 },
      { x: 6.5, z: -43.0 },
      { x: 0.0, z: -55.0 }
    ];
    for (const s of r2Spawns) {
      this.spawnMonsterEntity("giant_bat", 2, s.x, s.z);
    }
  }

  // استلام الضرر من اللاعب (متوافق مع CombatSystem)
  applyDamageInCone(center, forward, range, damageAmount, minDot = 0.25, knockback = 1.6) {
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

        const dmg = Math.max(1, Math.round(Number(damageAmount) || 15));
        m.hp = Math.max(0, m.hp - dmg);
        m.hitFlashTimer = 0.16;
        hitCount++;

        // دفع الوحش للخلف مع احترام جدران القصر
        if (dist > 0.001) {
          m.mesh.position.x += toMonster.x * knockback;
          m.mesh.position.z += toMonster.z * knockback;
          this.game.world?.resolveCollisions?.(m.mesh.position, m.radius);
        }

        // تحديث شريط صحة الوحش
        const ratio = Math.max(0, m.hp / m.maxHp);
        m.hpBar.fill.scale.x = Math.max(0.001, ratio);
        m.hpBar.fill.position.x = -(1 - ratio) * 0.71;

        if (m.hp <= 0) {
          m.alive = false;
          m.mesh.visible = false;
          this.game.gainXp?.(m.xpReward);
          if (this.game.state && typeof this.game.state.souls === "number") {
            this.game.state.souls += m.level * 5;
          }
          this.checkRoomProgression();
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

    // 1. تحديث الأفخاخ التفاعلية وإلحاق الضرر عند الاصطدام بها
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

    // 2. إعادة إحياء الموجات بعد تطهير الغرفتين
    if (this.room2Cleared && this.waveResetTimer > 0) {
      this.waveResetTimer -= dt;
      if (this.waveResetTimer <= 0) {
        this.spawnPalaceWaves();
        this.game.showToast?.("🌑 عادت الوحوش إلى غرف القصر!");
      }
      return;
    }

    // 3. تحديث الذكاء الاصطناعي وحركة كل وحش
    const camPos = this.game.camera?.position;

    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (!m.alive) continue;

      m.animPhase += dt * (m.type === "werewolf" ? 8.5 : 10.5);

      // توجيه شريط الصحة نحو الكاميرا دائماً
      if (camPos) {
        m.hpBar.group.lookAt(camPos);
      }

      // وميض أحمر عند تلقي ضربة من اللاعب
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

      // حركة خفقان الأجنحة المستمرة للخفاش العملاق حتى قبل تفعيله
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
        // الالتفاف نحو اللاعب
        const targetYaw = Math.atan2(dx, dz);
        m.mesh.rotation.y = targetYaw;

        if (dist > m.attackRange) {
          // المطاردة نحو موقع اللاعب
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
            m.rig.bodyPivot.position.y = 1.15 + Math.abs(Math.cos(m.animPhase)) * 0.09;
          }
        } else if (m.cooldownTimer <= 0) {
          // تنفيذ الهجوم وإلحاق الضرر باللاعب
          m.cooldownTimer = m.attackCooldown;
          m.attackAnimTimer = 0.35;
          this.game.damagePlayer?.(m.attack);
        }
      }

      // حركة ضربة الهجوم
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
