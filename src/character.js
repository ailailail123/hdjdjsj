// =========================================
// src/character.js
// بناء الشخصية الأنمي 3D، السيف، الدروع، والأنيميشن
// =========================================

import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";

export function createAnimeCharacter(scene, state) {
  const root = new THREE.Group();
  root.position.set(0, 0, 0);
  scene.add(root);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // خامات الشخصية المستوحاة من الصورة
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf6d5c1,
    roughness: 0.65,
    metalness: 0.02,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: 0xd97b6c,
    roughness: 0.55,
    metalness: 0.05,
  });

  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });

  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0xf3efe6,
    roughness: 0.78,
  });

  const tieMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.6,
  });

  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1e222b,
    roughness: 0.82,
  });

  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x5c3621,
    roughness: 0.6,
    metalness: 0.1,
  });

  // الجذع
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.08, 0);
  bodyPivot.add(torsoGroup);

  const upperShirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.15, 0.44, 14),
    shirtMat
  );
  upperShirt.position.y = 0.22;
  upperShirt.castShadow = true;
  torsoGroup.add(upperShirt);

  const highWaistPants = new THREE.Mesh(
    new THREE.CylinderGeometry(0.155, 0.19, 0.22, 14),
    pantsMat
  );
  highWaistPants.position.y = -0.05;
  highWaistPants.castShadow = true;
  torsoGroup.add(highWaistPants);

  // ربطة العنق السوداء
  const tieKnot = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.045, 0.03),
    tieMat
  );
  tieKnot.position.set(0, 0.36, 0.16);
  torsoGroup.add(tieKnot);

  const tieBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.24, 0.02),
    tieMat
  );
  tieBlade.position.set(0, 0.22, 0.165);
  torsoGroup.add(tieBlade);

  // الرأس والشعر والعيون
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0);
  torsoGroup.add(headGroup);

  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 18, 18),
    skinMat
  );
  headMesh.scale.set(0.95, 1.04, 0.96);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // العيون الذهبية
  const leftEye = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 10, 10),
    eyeMat
  );
  leftEye.position.set(0.055, -0.01, 0.135);
  leftEye.scale.set(1.2, 0.75, 0.4);
  headGroup.add(leftEye);

  const rightEye = leftEye.clone();
  rightEye.position.x = -0.055;
  headGroup.add(rightEye);

  // قبة الشعر والغرة
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 18, 18, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hairCap.position.set(0, 0.02, -0.01);
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  // خصلات الغرّة الأمامية والجانبية
  const fringeOffsets = [-0.09, -0.045, 0, 0.045, 0.09];
  fringeOffsets.forEach((xOff, idx) => {
    const strand = new THREE.Mesh(
      new THREE.ConeGeometry(0.032, 0.14, 6),
      hairMat
    );
    strand.rotation.x = Math.PI;
    strand.position.set(xOff, 0.05, 0.135);
    if (idx === 0 || idx === 4) {
      strand.scale.set(1, 1.75, 1);
      strand.position.y = 0.01;
    }
    headGroup.add(strand);
  });

  // ضفيرة خلفية جانبية
  const braidGroup = new THREE.Group();
  braidGroup.position.set(-0.08, -0.04, -0.14);
  headGroup.add(braidGroup);

  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(
      new THREE.SphereGeometry(0.042 - i * 0.005, 10, 10),
      hairMat
    );
    seg.position.set(-0.02, -i * 0.075, -i * 0.015);
    seg.castShadow = true;
    braidGroup.add(seg);
  }

  // الذراعان
  function createArm(sideSign) {
    const armPivot = new THREE.Group();
    armPivot.position.set(sideSign * 0.21, 0.38, 0);
    torsoGroup.add(armPivot);

    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.046, 0.42, 10),
      shirtMat
    );
    sleeve.position.y = -0.2;
    sleeve.castShadow = true;
    armPivot.add(sleeve);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 10, 10),
      skinMat
    );
    hand.position.y = -0.43;
    armPivot.add(hand);

    return armPivot;
  }

  const rightArmPivot = createArm(1);
  const leftArmPivot = createArm(-1);

  // السيف في اليد اليمنى
  const swordGroup = new THREE.Group();
  swordGroup.position.set(0, -0.44, 0.06);
  swordGroup.rotation.x = Math.PI * 0.35;
  rightArmPivot.add(swordGroup);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.85,
    roughness: 0.2,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.15,
  });

  const guardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.025, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.7, roughness: 0.3 })
  );
  swordGroup.add(guardMesh);

  const bladeMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.92, 0.012),
    bladeMat
  );
  bladeMesh.position.y = 0.48;
  bladeMesh.castShadow = true;
  swordGroup.add(bladeMesh);

  // الساقان والحذاء
  function createLeg(sideSign) {
    const legPivot = new THREE.Group();
    legPivot.position.set(sideSign * 0.105, 0.94, 0);
    bodyPivot.add(legPivot);

    const legMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.055, 0.82, 12),
      pantsMat
    );
    legMesh.position.y = -0.41;
    legMesh.castShadow = true;
    legPivot.add(legMesh);

    const shoeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.08, 0.2),
      shoeMat
    );
    shoeMesh.position.set(0, -0.86, 0.04);
    shoeMesh.castShadow = true;
    legPivot.add(shoeMesh);

    return legPivot;
  }

  const rightLegPivot = createLeg(1);
  const leftLegPivot = createLeg(-1);

  // مجموعة الدروع والمعدات الإضافية التي تظهر عند اللبس
  const armorOverlayGroup = new THREE.Group();
  torsoGroup.add(armorOverlayGroup);

  const shoulderMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.75,
    roughness: 0.3,
  });

  const leftPauldron = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
    shoulderMat
  );
  leftPauldron.position.set(-0.21, 0.41, 0);
  leftPauldron.rotation.z = 0.25;
  armorOverlayGroup.add(leftPauldron);

  const rightPauldron = leftPauldron.clone();
  rightPauldron.position.x = 0.21;
  rightPauldron.rotation.z = -0.25;
  armorOverlayGroup.add(rightPauldron);

  const chestPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.165, 0.34, 14),
    shoulderMat
  );
  chestPlate.position.set(0, 0.24, 0.01);
  armorOverlayGroup.add(chestPlate);

  const capeMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.56, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, side: THREE.DoubleSide })
  );
  capeMesh.position.set(0, 0.12, -0.17);
  capeMesh.rotation.x = 0.14;
  armorOverlayGroup.add(capeMesh);

  armorOverlayGroup.visible = false;

  // تحديث مظهر الشخصية حسب المعدات الملبوسة في الحقيبة
  function updateEquipmentVisuals(currentState) {
    // 1. السلاح
    const weaponItem = GAME_CONFIG.itemsCatalog.find(
      (i) => i.id === currentState.equipped.weapon
    );
    if (weaponItem) {
      bladeMat.color.setHex(weaponItem.bladeColor || 0xe2e8f0);
      bladeMat.emissive.setHex(weaponItem.glowColor || 0x38bdf8);
      bladeMat.emissiveIntensity = 0.2 + (currentState.weaponLevel - 1) * 0.08;
    }

    // 2. الدرع
    const armorItem = currentState.equipped.armor
      ? GAME_CONFIG.itemsCatalog.find((i) => i.id === currentState.equipped.armor)
      : null;

    if (armorItem) {
      armorOverlayGroup.visible = true;
      shoulderMat.color.setHex(armorItem.armorColor || 0x475569);
      capeMesh.material.color.setHex(armorItem.accentColor || 0x1e293b);
    } else {
      armorOverlayGroup.visible = false;
    }
  }

  // حالة حركة الضرب بالسيف
  let attackAnimTimer = 0;
  const attackAnimDuration = 0.28;
  let walkCycle = 0;

  function triggerAttackSwing() {
    attackAnimTimer = attackAnimDuration;
  }

  function updateAnimation(dt, isMoving, isDashing) {
    if (attackAnimTimer > 0) {
      attackAnimTimer = Math.max(0, attackAnimTimer - dt);
    }

    const attackProgress =
      attackAnimTimer > 0 ? 1 - attackAnimTimer / attackAnimDuration : 0;

    if (isDashing) {
      bodyPivot.rotation.x = 0.36;
      rightArmPivot.rotation.x = -0.65;
      leftArmPivot.rotation.x = 0.55;
    } else if (isMoving) {
      walkCycle += dt * 10.5;
      const swing = Math.sin(walkCycle) * 0.58;
      rightLegPivot.rotation.x = swing;
      leftLegPivot.rotation.x = -swing;
      leftArmPivot.rotation.x = swing * 0.65;
      bodyPivot.rotation.x = 0.06;
      bodyPivot.position.y = Math.abs(Math.cos(walkCycle)) * 0.04;
    } else {
      walkCycle += dt * 2.2;
      rightLegPivot.rotation.x = 0;
      leftLegPivot.rotation.x = 0;
      leftArmPivot.rotation.x = Math.sin(walkCycle) * 0.05;
      bodyPivot.rotation.x = 0;
      bodyPivot.position.y = Math.sin(walkCycle) * 0.015;
    }

    // حركة السيف أثناء الضربة
    if (attackProgress > 0) {
      const arc = Math.sin(attackProgress * Math.PI);
      rightArmPivot.rotation.x = -1.35 * arc;
      rightArmPivot.rotation.z = -0.7 * arc;
      torsoGroup.rotation.y = -0.45 * arc;
    } else {
      rightArmPivot.rotation.x = isMoving ? -Math.sin(walkCycle) * 0.45 : -0.18;
      rightArmPivot.rotation.z = 0;
      torsoGroup.rotation.y = 0;
    }

    // حركة خفيفة للعباءة
    if (armorOverlayGroup.visible) {
      capeMesh.rotation.x = 0.14 + (isMoving || isDashing ? 0.25 : 0.04);
    }
  }

  return {
    root,
    bodyPivot,
    updateEquipmentVisuals,
    triggerAttackSwing,
    updateAnimation,
  };
}
