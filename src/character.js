// =========================================
// src/character.js
// تحميل مجسم الشخصية الخارجي (.glb) واكتشاف مساره تلقائياً
// مع تحسين الذاكرة والصور للآيباد وحذف الخلفية المدمجة
// =========================================

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GAME_CONFIG } from "./config.js";

const INITIAL_PATHS = [
  "./assets/character.glb",
  "./assets/makima.glb",
  "./character.glb",
  "./makima.glb",
];

const TARGET_HEIGHT = 1.75;
const FRONT_Y_OFFSET = 0; // غيّرها إلى Math.PI إذا كانت الشخصية تعطي ظهرها للكاميرا
const MAX_TEXTURE_SIZE = 512; // الحد الأقصى لدقة الصور لحماية ذاكرة الآيباد

export function createAnimeCharacter(scene, state) {
  const root = new THREE.Group();
  root.position.set(0, 0, 0);
  scene.add(root);

  // إضاءة محيطية مرافقة للشخصية حتى تظهر خامات Sketchfab بوضوح في المشهد الليلي
  const charLight = new THREE.HemisphereLight(0xffffff, 0x334155, 1.35);
  charLight.position.set(0, 3, 0);
  root.add(charLight);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const modelContainer = new THREE.Group();
  bodyPivot.add(modelContainer);

  // مجسم مؤقت يظهر فقط أثناء تحميل ملف .glb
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

  // السيف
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

  const processedTextures = new WeakSet();

  function updatePill(text, isError = false, autoHideMs = 0) {
    const fill = document.getElementById("loading-bar-fill");
    const txt = document.getElementById("loading-text");
    if (txt && text) txt.textContent = text;
    if (fill) fill.style.width = isError ? "100%" : "85%";

    const pill = document.getElementById("glb-status-pill");
    if (!pill) return;
    pill.style.display = "block";
    pill.style.background = isError
      ? "rgba(153, 27, 27, 0.96)"
      : "rgba(6, 95, 70, 0.95)";
    pill.style.borderColor = isError ? "#fca5a5" : "#6ee7b7";
    pill.textContent = text;

    if (autoHideMs > 0) {
      setTimeout(() => {
        if (pill) pill.style.display = "none";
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

  function optimizeTextureForMobile(tex, isSRGB = false) {
    if (!tex || processedTextures.has(tex)) return;
    processedTextures.add(tex);

    if (isSRGB) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }

    const img = tex.image;
    if (img && img.width && img.height) {
      if (img.width > MAX_TEXTURE_SIZE || img.height > MAX_TEXTURE_SIZE) {
        const scale = MAX_TEXTURE_SIZE / Math.max(img.width, img.height);
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
          if (typeof img.close === "function") {
            try {
              img.close();
            } catch (_) {}
          }
          tex.image = canvas;
        }
      }
    }

    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
  }

  function disposeObjectResources(obj) {
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      for (const key of Object.keys(mat)) {
        const val = mat[key];
        if (val && val.isTexture) {
          if (val.image && typeof val.image.close === "function") {
            try {
              val.image.close();
            } catch (_) {}
          }
          val.dispose();
        }
      }
      mat.dispose();
    }
  }

  function configureMaterials(obj) {
    if (!obj.isMesh && !obj.isSkinnedMesh) return;
    obj.visible = true;
    obj.frustumCulled = false;
    // تعطيل حساب الظلال الثقيلة على المجسم عالي التفاصيل لحماية معالج الآيباد
    obj.castShadow = false;
    obj.receiveShadow = false;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.map) optimizeTextureForMobile(mat.map, true);
      if (mat.emissiveMap) optimizeTextureForMobile(mat.emissiveMap, true);
      if (mat.normalMap) optimizeTextureForMobile(mat.normalMap, false);
      if (mat.roughnessMap) optimizeTextureForMobile(mat.roughnessMap, false);
      if (mat.metalnessMap) optimizeTextureForMobile(mat.metalnessMap, false);

      mat.side = THREE.DoubleSide;
      if (typeof mat.metalness === "number" && mat.metalness > 0.7) {
        mat.metalness = 0.35;
      }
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

  async function discoverRepoModelPaths() {
    const candidatePaths = [...INITIAL_PATHS];
    try {
      const res = await fetch(
        "https://api.github.com/repos/ailailail123/hdjdjsj/git/trees/main?recursive=1"
      );
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.tree)) {
          for (const item of data.tree) {
            if (
              item.path &&
              (item.path.toLowerCase().endsWith(".glb") ||
                item.path.toLowerCase().endsWith(".gltf"))
            ) {
              const rel = "./" + item.path;
              if (!candidatePaths.includes(rel)) {
                candidatePaths.push(rel);
              }
            }
          }
        }
      }
    } catch (_) {}
    return candidatePaths;
  }

  async function loadCharacterModel() {
    updatePill("جاري البحث عن ملف مجسم الشخصية (.glb)...", false);

    const pathsToTry = await discoverRepoModelPaths();
    let response = null;
    let usedPath = "";

    for (const path of pathsToTry) {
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
      updatePill(
        "لم يتم العثور على أي ملف .glb في المستودع! ارفع مجسمك داخل مجلد assets",
        true
      );
      return;
    }

    try {
      updatePill(`تم العثور على ${usedPath} — جاري المعالجة...`, false);
      let buffer = await response.arrayBuffer();

      if (!buffer || buffer.byteLength < 20) {
        updatePill(`الملف ${usedPath} فارغ (0 بايت) — أعد رفعه`, true);
        return;
      }

      const header = new Uint8Array(buffer.slice(0, 12));
      const textStart = new TextDecoder().decode(header);

      if (header[0] === 0x50 && header[1] === 0x4b) {
        updatePill(
          `خطأ صيغة: الملف ${usedPath} هو ملف ZIP أُعيدت تسميته إلى .glb! فك ضغطه وارفع ملف .glb الأصلي`,
          true
        );
        return;
      }

      if (textStart.startsWith("version http")) {
        updatePill(
          `خطأ Git LFS: حجم ${usedPath} كبير وتحوّل لمؤشر نصي — استخدم مجسم GLB أصغر من 25MB`,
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

      try {
        const meshoptMod = await import(
          "three/addons/libs/meshopt_decoder.module.js"
        );
        if (meshoptMod && meshoptMod.MeshoptDecoder) {
          loader.setMeshoptDecoder(meshoptMod.MeshoptDecoder);
        }
      } catch (_) {}

      const lastSlash = usedPath.lastIndexOf("/");
      const baseFolder = lastSlash !== -1 ? usedPath.slice(0, lastSlash + 1) : "./";

      loader.parse(
        buffer,
        baseFolder,
        (gltf) => {
          buffer = null; // تحرير الذاكرة المؤقتة للملف
          const model = gltf.scene;

          // 1. اكتشاف وحذف الخلفية والأرضية المدمجة (object_0 و object_1) قبل القياس والعرض
          const allMeshes = [];
          model.traverse((obj) => {
            if (obj.isMesh || obj.isSkinnedMesh) allMeshes.push(obj);
          });

          if (allMeshes.length >= 4) {
            for (const mesh of allMeshes) {
              const lowerName = (mesh.name || "").toLowerCase();
              if (lowerName === "object_0" || lowerName === "object_1") {
                if (mesh.parent) mesh.parent.remove(mesh);
                disposeObjectResources(mesh);
              }
            }
          }

          // 2. ضغط وتصغير صور الخامات المتبقية للشخصية فقط
          let meshCount = 0;
          model.traverse((obj) => {
            if (obj.isMesh || obj.isSkinnedMesh) meshCount++;
            configureMaterials(obj);
          });

          if (meshCount === 0) {
            updatePill(
              `ملف ${usedPath} لا يحتوي على أي مجسمات مرئية (0 Meshes)`,
              true
            );
            dracoLoader.dispose();
            return;
          }

          normalizeAndCenterModel(model);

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
          dracoLoader.dispose();

          const fill = document.getElementById("loading-bar-fill");
          if (fill) fill.style.width = "100%";

          updatePill(
            `تم تفعيل مجسم ماكيما بنجاح (${meshCount} أجزاء محسّنة)`,
            false,
            3500
          );
        },
        (err) => {
          buffer = null;
          dracoLoader.dispose();
          const msg = err && err.message ? err.message : String(err || "خطأ غير معروف");
          updatePill(`فشل قراءة المجسم ${usedPath}: ${msg}`, true);
        }
      );
    } catch (err) {
      updatePill(`خطأ أثناء معالجة المجسم: ${err.message || err}`, true);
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
