// =========================================
// src/character.js
// تحميل مجسم الشخصية الخارجي (.glb) باستخدام GLTFLoader
// وربطه بالحركة، السيف، الدروع، والحقيبة
// =========================================

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GAME_CONFIG } from "./config.js";

// =========================================
// إعدادات سهلة التعديل حسب شكل مجسمك بعد المعاينة
// =========================================
const MODEL_PATH = "./assets/character.glb";
const TARGET_HEIGHT = 1.75; // ارتفاع الشخصية التقريبي في المشهد
const FRONT_Y_OFFSET = 0; // عدّلها (مثلاً Math.PI أو -Math.PI/2) إذا كان وجه الشخصية ينظر لجانب أو للخلف

export function createAnimeCharacter(scene, state) {
  const root = new THREE.Group();
  root.position.set(0, 0, 0);
  scene.add(root);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const modelContainer = new THREE.Group();
  bodyPivot.add(modelContainer);

  // =========================================
  // السيف المرتبط بالشخصية
  // =========================================
  const swordGroup = new THREE.Group();

  const gripMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.015, 0.18, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.7 })
  );
  gripMesh.position.y = -0.05;
  swordGroup.add(gripMesh);

  const guardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.17, 0.024, 0.048),
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.8,
      roughness: 0.25,
    })
  );
  guardMesh.position.y = 0.045;
  swordGroup.add(guardMesh);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.88,
    roughness: 0.18,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.2,
  });

  const bladeMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.034, 0.96, 0.01),
    bladeMat
  );
  bladeMesh.position.y = 0.53;
  bladeMesh.castShadow = true;
  swordGroup.add(bladeMesh);

  // نقطة افتراضية لتثبيت السيف إذا لم نجد عظمة يد يمنى داخل المجسم
  const fallbackSwordMount = new THREE.Group();
  fallbackSwordMount.position.set(-0.34, 1.05, 0.22);
  fallbackSwordMount.rotation.set(Math.PI * 0.35, 0, 0);
  bodyPivot.add(fallbackSwordMount);
  fallbackSwordMount.add(swordGroup);

  // هالة/درع يظهر عند ارتداء درع أو تميمة من الحقيبة
  const armorAuraMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.75,
    roughness: 0.28,
    transparent: true,
    opacity: 0.32,
  });

  const armorAuraMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.28, 1.15, 20, 1, true),
    armorAuraMat
  );
  armorAuraMesh.position.y = 1.05;
  armorAuraMesh.visible = false;
  bodyPivot.add(armorAuraMesh);

  // =========================================
  // حالة التحميل والأنيميشن والعظام
  // =========================================
  let loadedModel = null;
  let mixer = null;
  let actions = {};
  let activeAction = null;
  let rightHandBone = null;

  let attackAnimTimer = 0;
  const attackAnimDuration = 0.28;
  let walkCycle = 0;
  let proportionOffset = { bust: 0, glute: 0 };

  function updateLoadingUI(text, pct = null) {
    const fill = document.getElementById("loading-bar-fill");
    const txt = document.getElementById("loading-text");
    if (pct !== null && fill) {
      fill.style.width = `${pct}%`;
    }
    if (txt && text) {
      txt.textContent = text;
    }
  }

  function findRightHandBone(loadedScene) {
    let found = null;
    loadedScene.traverse((obj) => {
      if (found) return;
      const n = (obj.name || "").toLowerCase();
      if (
        n.includes("righthand") ||
        n.includes("hand_r") ||
        n.includes("hand.r") ||
        n.includes("r_hand") ||
        n.includes("wrist_r") ||
        n.includes("wrist.r") ||
        (n.includes("hand") && n.includes("right"))
      ) {
        found = obj;
      }
    });
    return found;
  }

  function configureMaterials(obj) {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
      }
      if (mat.emissiveMap) {
        mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      }
      if (mat.transparent || (mat.alphaMap && mat.alphaTest > 0)) {
        mat.side = THREE.DoubleSide;
      }
      mat.needsUpdate = true;
    }
  }

  function setupAnimations(gltf) {
    actions = {};
    activeAction = null;
    mixer = null;

    if (!gltf.animations || gltf.animations.length === 0) return;

    mixer = new THREE.AnimationMixer(gltf.scene);

    for (const clip of gltf.animations) {
      const action = mixer.clipAction(clip);
      const lower = (clip.name || "").toLowerCase();

      if (lower.includes("idle") || lower.includes("stand") || lower.includes("breath")) {
        if (!actions.idle) actions.idle = action;
      } else if (lower.includes("run") || lower.includes("sprint") || lower.includes("dash")) {
        if (!actions.run) actions.run = action;
      } else if (lower.includes("walk") || lower.includes("move") || lower.includes("locomotion")) {
        if (!actions.walk) actions.walk = action;
      } else if (
        lower.includes("attack") ||
        lower.includes("slash") ||
        lower.includes("swing") ||
        lower.includes("hit")
      ) {
        if (!actions.attack) {
          actions.attack = action;
          actions.attack.setLoop(THREE.LoopOnce, 1);
          actions.attack.clampWhenFinished = false;
        }
      }
    }

    if (!actions.idle && gltf.animations[0]) {
      actions.idle = mixer.clipAction(gltf.animations[0]);
    }

    if (actions.idle) {
      actions.idle.play();
      activeAction = actions.idle;
    }
  }

  function switchAction(nextAction, fadeDuration = 0.16) {
    if (!nextAction || activeAction === nextAction) return;
    nextAction.reset();
    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);
    nextAction.fadeIn(fadeDuration).play();
    if (activeAction) {
      activeAction.fadeOut(fadeDuration);
    }
    activeAction = nextAction;
  }

  function applyModelScaleAndGround(model) {
    model.rotation.y = FRONT_Y_OFFSET;
    model.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const scaleFactor = size.y > 0.0001 ? TARGET_HEIGHT / size.y : 1;
    model.scale.setScalar(scaleFactor);
    model.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(model);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);

    model.position.x = -scaledCenter.x;
    model.position.z = -scaledCenter.z;
    model.position.y = -scaledBox.min.y;
  }

  // =========================================
  // تحميل ملف المجسم (.glb)
  // =========================================
  const loader = new GLTFLoader();
  loader.load(
    MODEL_PATH,
    (gltf) => {
      loadedModel = gltf.scene;
      loadedModel.traverse(configureMaterials);
      applyModelScaleAndGround(loadedModel);

      modelContainer.add(loadedModel);

      // ربط السيف بعظمة اليد اليمنى إذا وُجدت داخل المجسم
      rightHandBone = findRightHandBone(loadedModel);
      if (rightHandBone) {
        swordGroup.position.set(0, 0.06, 0.02);
        swordGroup.rotation.set(Math.PI * 0.45, 0, 0);
        rightHandBone.add(swordGroup);
        fallbackSwordMount.visible = false;
      } else {
        fallbackSwordMount.visible = true;
      }

      setupAnimations(gltf);
      updateEquipmentVisuals(state);
      updateLoadingUI("تم تحميل مجسم الشخصية بنجاح", 100);
    },
    (xhr) => {
      if (xhr && xhr.total > 0) {
        const pct = Math.min(99, Math.round((xhr.loaded / xhr.total) * 100));
        updateLoadingUI(`جاري تحميل مجسم الشخصية (.glb)... ${pct}%`, pct);
      } else {
        updateLoadingUI("جاري تحميل مجسم الشخصية (.glb)...");
      }
    },
    (error) => {
      console.error("تعذر تحميل ملف المجسم GLB من المسار:", MODEL_PATH, error);
      updateLoadingUI("تعذر تحميل ملف الشخصية (.glb) — تحقق من مسار الملف");
    }
  );

  // =========================================
  // واجهة التحكم والربط مع بقية أجزاء اللعبة
  // =========================================
  function setBodyProportions(bustScale = 1.0, gluteScale = 1.0) {
    proportionOffset.bust = bustScale - 1.0;
    proportionOffset.glute = gluteScale - 1.0;

    if (!loadedModel) return;
    loadedModel.traverse((obj) => {
      if (!obj.isMesh) return;
      const n = (obj.name || "").toLowerCase();
      if (n.includes("chest") || n.includes("bust") || n.includes("breast")) {
        obj.scale.setScalar(bustScale);
      } else if (n.includes("hip") || n.includes("glute") || n.includes("pelvis")) {
        obj.scale.x = gluteScale;
        obj.scale.z = gluteScale;
      }
    });
  }

  function updateEquipmentVisuals(currentState) {
    if (!currentState || !currentState.equipped) return;

    const weaponItem = GAME_CONFIG.itemsCatalog.find(
      (i) => i.id === currentState.equipped.weapon
    );
    if (weaponItem) {
      bladeMat.color.setHex(weaponItem.bladeColor || 0xe2e8f0);
      bladeMat.emissive.setHex(weaponItem.glowColor || 0x38bdf8);
      bladeMat.emissiveIntensity =
        0.22 + ((currentState.weaponLevel || 1) - 1) * 0.08;
    }

    const armorItem = currentState.equipped.armor
      ? GAME_CONFIG.itemsCatalog.find((i) => i.id === currentState.equipped.armor)
      : null;

    if (armorItem) {
      armorAuraMesh.visible = true;
      armorAuraMat.color.setHex(armorItem.armorColor || 0x475569);
    } else {
      armorAuraMesh.visible = false;
    }
  }

  function triggerAttackSwing() {
    attackAnimTimer = attackAnimDuration;
    if (actions.attack) {
      actions.attack.reset();
      actions.attack.play();
    }
  }

  function updateAnimation(dt, isMoving, isDashing) {
    const safeDt = Math.min(dt || 0.016, 0.05);

    if (mixer) {
      mixer.update(safeDt);
    }

    if (attackAnimTimer > 0) {
      attackAnimTimer = Math.max(0, attackAnimTimer - safeDt);
    }

    const attackProgress =
      attackAnimTimer > 0 ? 1 - attackAnimTimer / attackAnimDuration : 0;

    // تبديل الحركات المدمجة إذا كانت متوفرة في ملف الـ GLB
    if (mixer && !actions.attack?.isRunning()) {
      if (isDashing && (actions.run || actions.walk)) {
        switchAction(actions.run || actions.walk, 0.08);
      } else if (isMoving && (actions.run || actions.walk)) {
        switchAction(actions.run || actions.walk, 0.14);
      } else if (actions.idle) {
        switchAction(actions.idle, 0.18);
      }
    }

    // حركة احتياطية سلسة للجسم إذا لم تكن هناك حركات مدمجة داخل ملف الـ GLB
    if (!mixer && loadedModel) {
      if (isDashing) {
        bodyPivot.rotation.x = 0.24;
        modelContainer.position.y = 0;
      } else if (isMoving) {
        walkCycle += safeDt * 10;
        bodyPivot.rotation.x = 0.05;
        modelContainer.position.y = Math.abs(Math.sin(walkCycle)) * 0.04;
      } else {
        walkCycle += safeDt * 2.2;
        bodyPivot.rotation.x = 0;
        modelContainer.position.y = Math.sin(walkCycle) * 0.012;
      }
    }

    // حركة السيف الاحتياطية إذا لم يتم ربطه بعظمة يد
    if (!rightHandBone) {
      if (attackProgress > 0) {
        const arc = Math.sin(attackProgress * Math.PI);
        fallbackSwordMount.rotation.x = Math.PI * 0.35 - 1.15 * arc;
        fallbackSwordMount.rotation.z = -0.65 * arc;
      } else {
        fallbackSwordMount.rotation.x = Math.PI * 0.35;
        fallbackSwordMount.rotation.z = 0;
      }
    }
  }

  return {
    root,
    bodyPivot,
    setBodyProportions,
    updateEquipmentVisuals,
    triggerAttackSwing,
    updateAnimation,
  };
}
