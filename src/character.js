// =========================================
// src/character.js
// الربط الكامل بين مجسم الشخصية الخارجي (.glb) وملفات player.js و main.js
// =========================================

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GAME_CONFIG } from "./config.js";

// المسارات التي سيبحث فيها الكود تلقائياً عن مجسمك
const MODEL_PATHS = [
  "./assets/character.glb",
  "./assets/makima.glb",
  "./character.glb",
  "./makima.glb",
];

// إعدادات قابلة للتعديل بسهولة بعد ظهور الشخصية
const TARGET_HEIGHT = 1.75; // طول الشخصية في اللعبة
const FRONT_Y_OFFSET = 0;   // غيّرها إلى Math.PI إذا كانت الشخصية تعطي ظهرها للكاميرا

export function createAnimeCharacter(scene, state) {
  const root = new THREE.Group();
  root.position.set(0, 0, 0);
  scene.add(root);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const modelContainer = new THREE.Group();
  bodyPivot.add(modelContainer);

  // مجسم مؤقت يظهر فقط أثناء تحميل ملف .glb ويُحذف فور ظهور شخصيتك
  const fallbackCharacter = new THREE.Group();
  const bodyMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.2, 0.85, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
  );
  bodyMesh.position.y = 0.78;
  bodyMesh.castShadow = true;
  fallbackCharacter.add(bodyMesh);

  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 })
  );
  headMesh.position.y = 1.48;
  headMesh.castShadow = true;
  fallbackCharacter.add(headMesh);

  const hairMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.55 })
  );
  hairMesh.position.set(0, 1.52, -0.03);
  fallbackCharacter.add(hairMesh);

  modelContainer.add(fallbackCharacter);

  // السيف المرتبط بالشخصية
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

  const fallbackSwordMount = new THREE.Group();
  fallbackSwordMount.position.set(-0.34, 1.05, 0.22);
  fallbackSwordMount.rotation.set(Math.PI * 0.35, 0, 0);
  bodyPivot.add(fallbackSwordMount);
  fallbackSwordMount.add(swordGroup);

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

  let loadedModel = null;
  let mixer = null;
  let actions = {};
  let activeAction = null;
  let rightHandBone = null;

  let attackAnimTimer = 0;
  const attackAnimDuration = 0.28;
  let walkCycle = 0;

  // بطاقة حالة مرئية داخل اللعب توضح نتيجة تحميل المجسم بدقة
  function showStatusBadge(text, isError = false, autoHideMs = 0) {
    let badge = document.getElementById("glb-status-pill");
    if (!badge) {
      badge = document.createElement("div");
      badge.id = "glb-status-pill";
      badge.style.cssText =
        "position:fixed;bottom:165px;left:50%;transform:translateX(-50%);z-index:160;" +
        "border-radius:12px;padding:9px 14px;font-size:13px;font-weight:700;" +
        "max-width:90vw;text-align:center;direction:rtl;pointer-events:none;" +
        "box-shadow:0 6px 20px rgba(0,0,0,0.45);";
      document.body.appendChild(badge);
    }
    badge.style.background = isError
      ? "rgba(153, 27, 27, 0.96)"
      : "rgba(6, 95, 70, 0.94)";
    badge.style.border = isError
      ? "1px solid #fca5a5"
      : "1px solid #6ee7b7";
    badge.style.color = "#ffffff";
    badge.textContent = text;
    badge.style.display = "block";

    if (autoHideMs > 0) {
      setTimeout(() => {
        if (badge) badge.style.display = "none";
      }, autoHideMs);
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
    obj.visible = true;
    obj.frustumCulled = false;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
      if (mat.emissiveMap) mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      mat.side = THREE.DoubleSide;
      if (mat.transparent && mat.opacity === 0) {
        mat.opacity = 1;
      }
      mat.needsUpdate = true;
    }
  }

  function normalizeAndCenterModel(model) {
    model.rotation.y = FRONT_Y_OFFSET;
    model.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);

    const maxDim = Math.max(size.x, size.y, size.z);
    const scaleFactor =
      Number.isFinite(size.y) && size.y > 0.00001
        ? TARGET_HEIGHT / size.y
        : Number.isFinite(maxDim) && maxDim > 0.00001
        ? TARGET_HEIGHT / maxDim
        : 1;

    model.scale.setScalar(scaleFactor);
    model.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(model);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);

    if (Number.isFinite(scaledCenter.x)) model.position.x = -scaledCenter.x;
    if (Number.isFinite(scaledCenter.z)) model.position.z = -scaledCenter.z;
    if (Number.isFinite(scaledBox.min.y)) model.position.y = -scaledBox.min.y;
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
      } else if (lower.includes("walk") || lower.includes("move")) {
        if (!actions.walk) actions.walk = action;
      } else if (lower.includes("attack") || lower.includes("slash") || lower.includes("swing")) {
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
    if (activeAction) activeAction.fadeOut(fadeDuration);
    activeAction = nextAction;
  }

  async function loadCharacterModel() {
    showStatusBadge("جاري البحث عن مجسم الشخصية وتحميله...", false);

    let response = null;
    let usedPath = "";

    for (const path of MODEL_PATHS) {
      try {
        const res = await fetch(path, { cache: "no-store" });
        if (res.ok) {
          response = res;
          usedPath = path;
          break;
        }
      } catch (_) {}
    }

    if (!response) {
      showStatusBadge(
        "لم يتم العثور على ملف المجسم! تأكد أن اسمه character.glb داخل مجلد assets",
        true
      );
      return;
    }

    try {
      const buffer = await response.arrayBuffer();
      if (!buffer || buffer.byteLength < 20) {
        showStatusBadge("ملف character.glb فارغ (0 بايت) — أعد رفعه من جديد", true);
        return;
      }

      const header = new Uint8Array(buffer.slice(0, 12));
      const textStart = new TextDecoder().decode(header);

      // فحص إذا كان الملف ZIP أُعيدت تسميته إلى .glb
      if (header[0] === 0x50 && header[1] === 0x4b) {
        showStatusBadge(
          "خطأ صيغة: الملف المرفوع هو ZIP وليس GLB! فك ضغطه وارفع ملف .glb الأصلي",
          true
        );
        return;
      }

      // فحص إذا كان الملف مؤشر Git LFS نصي وليس المجسم الفعلي
      if (textStart.startsWith("version http")) {
        showStatusBadge(
          "خطأ Git LFS: الملف المرفوع حجمه كبير وتحوّل لمؤشر نصي — استخدم مجسم GLB أقل من 25MB",
          true
        );
        return;
      }

      // فحص ترويسة GLB القياسية ("glTF")
      if (!textStart.startsWith("glTF")) {
        showStatusBadge(
          "الملف المرفوع ليس بصيغة GLB ثنائية صالحة — تأكد من تصديره بصيغة .glb",
          true
        );
        return;
      }

      const dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath(
        "https://www.gstatic.com/draco/versioned/decoders/1.5.7/"
      );

      const loader = new GLTFLoader();
      loader.setDRACOLoader(dracoLoader);

      // تحميل مفكك Meshopt بشكل ديناميكي آمن دون تعطيل الملف عند عدم الحاجة
      try {
        const meshoptMod = await import(
          "three/addons/libs/meshopt_decoder.module.js"
        );
        if (meshoptMod && meshoptMod.MeshoptDecoder) {
          loader.setMeshoptDecoder(meshoptMod.MeshoptDecoder);
        }
      } catch (_) {}

      const baseFolder = usedPath.includes("/assets/") ? "./assets/" : "./";

      loader.parse(
        buffer,
        baseFolder,
        (gltf) => {
          const model = gltf.scene;
          let meshCount = 0;

          model.traverse((obj) => {
            if (obj.isMesh) meshCount++;
            configureMaterials(obj);
          });

          if (meshCount === 0) {
            showStatusBadge(
              "ملف character.glb لا يحتوي على أي مجسمات ثلاثية الأبعاد (0 Meshes)",
              true
            );
            return;
          }

          normalizeAndCenterModel(model);

          // إزالة الكبسولة المؤقتة وإضافة مجسم الأنمي الحقيقي
          modelContainer.remove(fallbackCharacter);
          loadedModel = model;
          modelContainer.add(loadedModel);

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

          showStatusBadge(
            `تم تفعيل مجسم الشخصية بنجاح (${meshCount} أجزاء)`,
            false,
            3500
          );
        },
        (err) => {
          const msg = err && err.message ? err.message : String(err || "خطأ غير معروف");
          showStatusBadge(`فشل فك ضغط أو قراءة character.glb: ${msg}`, true);
        }
      );
    } catch (err) {
      showStatusBadge(`خطأ أثناء معالجة المجسم: ${err.message || err}`, true);
    }
  }

  loadCharacterModel();

  function setBodyProportions(bustScale = 1.0, gluteScale = 1.0) {
    if (!loadedModel) return;
    loadedModel.traverse((obj) => {
      if (!obj.isMesh) return;
      const n = (obj.name || "").toLowerCase();
      if (n.includes("chest") || n.includes("bust")) {
        obj.scale.setScalar(bustScale);
      } else if (n.includes("hip") || n.includes("glute")) {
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

    if (mixer) mixer.update(safeDt);

    if (attackAnimTimer > 0) {
      attackAnimTimer = Math.max(0, attackAnimTimer - safeDt);
    }

    const attackProgress =
      attackAnimTimer > 0 ? 1 - attackAnimTimer / attackAnimDuration : 0;

    if (mixer && !actions.attack?.isRunning()) {
      if (isDashing && (actions.run || actions.walk)) {
        switchAction(actions.run || actions.walk, 0.08);
      } else if (isMoving && (actions.run || actions.walk)) {
        switchAction(actions.run || actions.walk, 0.14);
      } else if (actions.idle) {
        switchAction(actions.idle, 0.18);
      }
    }

    if (!mixer) {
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
