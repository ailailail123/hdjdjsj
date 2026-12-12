// =========================================
// src/character.js
// نظام الهيكل العظمي التلقائي (22 مفصل) بمقياس دقيق (1.75m)
// وتحميل فوري سريع مع حفظ في الكاش وحركة كاملة للمفاصل والشعر والسيف
// =========================================

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GAME_CONFIG } from "./config.js";

const DIRECT_MODEL_PATH = "./assets/character.glb";
const FALLBACK_PATHS = [
  "./assets/makima.glb",
  "./character.glb",
  "./makima.glb",
];

const TARGET_HEIGHT = 1.75; // الطول الطبيعي الدقيق للشخصية بالأمتار
const FRONT_Y_OFFSET = 0;
const MAX_TEXTURE_SIZE = 512; // سرعة تحميل فائقة وحماية كاملة لذاكرة الآيباد

// =========================================
// 1. بناء الهيكل العظمي التلقائي وربط الأوزان بمقياس موحد (1.75m)
// =========================================
function buildProceduralRigAndSkin(model) {
  model.updateMatrixWorld(true);

  const sourceMeshes = [];
  model.traverse((obj) => {
    if (obj.isMesh || obj.isSkinnedMesh) {
      sourceMeshes.push(obj);
    }
  });

  if (sourceMeshes.length === 0) return null;

  // 1. حساب الصندوق المحيط الإجمالي للمجسم الخام قبل أي تحجيم
  const rawBox = new THREE.Box3();
  const tempBox = new THREE.Box3();
  const modelInv = model.matrixWorld.clone().invert();
  const preparedParts = [];

  for (const mesh of sourceMeshes) {
    if (!mesh.geometry || !mesh.geometry.attributes || !mesh.geometry.attributes.position) {
      continue;
    }
    const geom = mesh.geometry.clone();
    const relMatrix = new THREE.Matrix4().multiplyMatrices(modelInv, mesh.matrixWorld);
    geom.applyMatrix4(relMatrix);

    geom.computeBoundingBox();
    if (geom.boundingBox) {
      tempBox.copy(geom.boundingBox);
      rawBox.union(tempBox);
    }

    preparedParts.push({
      name: mesh.name || "part",
      geometry: geom,
      material: mesh.material,
    });
  }

  if (preparedParts.length === 0 || rawBox.isEmpty()) return null;

  // 2. تطبيق التحجيم (1.75m) والتوسيط (X=0, Z=0, Y_min=0) مباشرة على نقاط الهندسة
  // هذا يمنع تضخم SkinnedMesh نهائياً ويجعل العظام والمجسم بنفس الإحداثيات بالضبط!
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const scaleFactor =
    Number.isFinite(rawSize.y) && rawSize.y > 0.00001
      ? TARGET_HEIGHT / rawSize.y
      : 1;

  const offsetX = -rawCenter.x * scaleFactor;
  const offsetY = -rawBox.min.y * scaleFactor;
  const offsetZ = -rawCenter.z * scaleFactor;

  const normalizeMatrix = new THREE.Matrix4()
    .makeTranslation(offsetX, offsetY, offsetZ)
    .multiply(new THREE.Matrix4().makeScale(scaleFactor, scaleFactor, scaleFactor));

  const allPositions = [];
  for (const part of preparedParts) {
    part.geometry.applyMatrix4(normalizeMatrix);
    part.geometry.computeBoundingBox();
    const pos = part.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      allPositions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    }
  }

  // إعادة ضبط تحويل الحاوية الأم إلى (1, 1, 1) لأن الهندسة أصبحت بالمقياس النهائي
  model.position.set(0, 0, 0);
  model.rotation.set(0, FRONT_Y_OFFSET, 0);
  model.scale.set(1, 1, 1);
  model.updateMatrixWorld(true);

  const minY = 0;
  const maxY = TARGET_HEIGHT;
  const H = TARGET_HEIGHT;

  // اكتشاف ارتفاع منطقة الحوض/تفرع الأرجل
  let crotchY = H * 0.48;
  const sliceCount = 24;
  for (let s = 0; s < sliceCount; s++) {
    const y0 = H * (0.38 + (s / sliceCount) * 0.22);
    const y1 = y0 + (H * 0.22) / sliceCount;
    let centerCount = 0;
    let sideCount = 0;

    for (let i = 0; i < allPositions.length; i += 3) {
      const x = allPositions[i];
      const y = allPositions[i + 1];
      const z = allPositions[i + 2];
      if (y >= y0 && y < y1 && Math.abs(z) < 0.09) {
        if (Math.abs(x) < 0.022) centerCount++;
        else if (Math.abs(x) < 0.14) sideCount++;
      }
    }
    if (sideCount > 10 && centerCount <= 2) {
      crotchY = (y0 + y1) * 0.5;
    }
  }

  const hipY = Math.min(H * 0.54, crotchY + H * 0.032);
  const kneeY = (hipY - minY) * 0.52;
  const ankleY = H * 0.045;

  let sumHipX = 0;
  let countHipX = 0;
  let sumAnkleX = 0;
  let countAnkleX = 0;

  for (let i = 0; i < allPositions.length; i += 3) {
    const ax = Math.abs(allPositions[i]);
    const y = allPositions[i + 1];
    if (ax > 0.02 && ax < 0.18) {
      if (Math.abs(y - hipY) < H * 0.03) {
        sumHipX += ax;
        countHipX++;
      } else if (Math.abs(y - ankleY) < H * 0.03) {
        sumAnkleX += ax;
        countAnkleX++;
      }
    }
  }

  const hipX = countHipX > 0 ? THREE.MathUtils.clamp(sumHipX / countHipX, 0.065, 0.12) : 0.088;
  const ankleX = countAnkleX > 0 ? THREE.MathUtils.clamp(sumAnkleX / countAnkleX, 0.065, 0.13) : 0.092;

  // اكتشاف ارتفاع الرقبة والكتفين والرأس
  let neckY = H * 0.825;
  let minNeckHalfW = Infinity;

  for (let s = 0; s < 16; s++) {
    const y0 = H * (0.77 + (s / 16) * 0.11);
    const y1 = y0 + (H * 0.11) / 16;
    let maxAbsX = 0;
    let pts = 0;
    for (let i = 0; i < allPositions.length; i += 3) {
      const ax = Math.abs(allPositions[i]);
      const y = allPositions[i + 1];
      if (y >= y0 && y < y1 && ax < 0.16) {
        if (ax > maxAbsX) maxAbsX = ax;
        pts++;
      }
    }
    if (pts > 8 && maxAbsX > 0.02 && maxAbsX < minNeckHalfW) {
      minNeckHalfW = maxAbsX;
      neckY = (y0 + y1) * 0.5;
    }
  }

  const shoulderY = neckY - H * 0.042;
  const chestY = hipY + (shoulderY - hipY) * 0.68;
  const spineY = hipY + (shoulderY - hipY) * 0.34;
  const headY = neckY + H * 0.038;

  // حدود الجذع الخلفية لعزل الشعر الخلفي
  let torsoBackZ = -0.065;
  let minTorsoZ = 0;
  for (let i = 0; i < allPositions.length; i += 3) {
    const ax = Math.abs(allPositions[i]);
    const y = allPositions[i + 1];
    const z = allPositions[i + 2];
    if (ax < 0.11 && y > hipY + H * 0.05 && y < neckY - H * 0.03) {
      if (z < minTorsoZ && z > -0.14) {
        minTorsoZ = z;
      }
    }
  }
  if (minTorsoZ < -0.03) torsoBackZ = minTorsoZ;

  // اكتشاف مفاصل الذراعين (الكتف، المرفق، المعصم)
  function detectArmChain(sideSign) {
    const innerX = 0.135;
    const shoulderPts = [];
    const tipPoint = new THREE.Vector3(sideSign * 0.45, shoulderY - H * 0.25, 0);
    let maxDist = 0;

    const shoulderOrigin = new THREE.Vector3(sideSign * 0.145, shoulderY, 0);

    for (let i = 0; i < allPositions.length; i += 3) {
      const x = allPositions[i];
      const y = allPositions[i + 1];
      const z = allPositions[i + 2];

      if (x * sideSign > innerX && y > hipY - H * 0.06 && y < neckY + H * 0.02) {
        if (x * sideSign < 0.19 && Math.abs(y - shoulderY) < H * 0.045) {
          shoulderPts.push(new THREE.Vector3(x, y, z));
        }
        const p = new THREE.Vector3(x, y, z);
        const d = p.distanceTo(shoulderOrigin);
        if (d > maxDist) {
          maxDist = d;
          tipPoint.copy(p);
        }
      }
    }

    const shoulderPos = new THREE.Vector3(sideSign * 0.15, shoulderY, -0.005);
    if (shoulderPts.length > 0) {
      shoulderPos.set(0, 0, 0);
      for (const sp of shoulderPts) shoulderPos.add(sp);
      shoulderPos.divideScalar(shoulderPts.length);
    }

    const wristPos = new THREE.Vector3().lerpVectors(shoulderPos, tipPoint, 0.78);
    const elbowPos = new THREE.Vector3().lerpVectors(shoulderPos, wristPos, 0.48);

    return {
      innerPos: new THREE.Vector3(sideSign * 0.085, shoulderY, shoulderPos.z),
      shoulderPos,
      elbowPos,
      wristPos,
      tipPos: tipPoint,
    };
  }

  const rightArm = detectArmChain(-1);
  const leftArm = detectArmChain(1);

  // اكتشاف مفاصل الشعر الخلفي الثلاثة
  let lowestHairY = chestY;
  for (let i = 0; i < allPositions.length; i += 3) {
    const ax = Math.abs(allPositions[i]);
    const y = allPositions[i + 1];
    const z = allPositions[i + 2];
    if (ax < 0.12 && z < torsoBackZ - 0.012 && y < neckY && y > hipY - H * 0.12) {
      if (y < lowestHairY) lowestHairY = y;
    }
  }
  const hairSpan = Math.max(H * 0.18, neckY - lowestHairY);
  const hairUpperPos = new THREE.Vector3(0, neckY + H * 0.01, torsoBackZ - 0.015);
  const hairMidPos = new THREE.Vector3(0, hairUpperPos.y - hairSpan * 0.42, torsoBackZ - 0.025);
  const hairLowerPos = new THREE.Vector3(0, hairUpperPos.y - hairSpan * 0.85, torsoBackZ - 0.025);

  // إنشاء العظام الـ 22
  const bones = [];
  const boneMap = {};

  function createBone(name, worldPos, parentBone = null) {
    const bone = new THREE.Bone();
    bone.name = name;
    if (parentBone) {
      const parentWorld = new THREE.Vector3();
      parentBone.updateMatrixWorld(true);
      parentBone.getWorldPosition(parentWorld);
      bone.position.copy(worldPos).sub(parentWorld);
      parentBone.add(bone);
    } else {
      bone.position.copy(worldPos);
    }
    const idx = bones.length;
    bones.push(bone);
    boneMap[name] = { bone, idx, bindPos: worldPos.clone() };
    return bone;
  }

  const hips = createBone("hips", new THREE.Vector3(0, hipY, 0), null);
  const spine = createBone("spine", new THREE.Vector3(0, spineY, 0), hips);
  const chest = createBone("chest", new THREE.Vector3(0, chestY, 0), spine);
  const neck = createBone("neck", new THREE.Vector3(0, neckY, 0.005), chest);
  const head = createBone("head", new THREE.Vector3(0, headY, 0.01), neck);

  const hairUpper = createBone("hairUpper", hairUpperPos, head);
  const hairMid = createBone("hairMid", hairMidPos, hairUpper);
  const hairLower = createBone("hairLower", hairLowerPos, hairMid);

  const shoulderR = createBone("shoulderR", rightArm.innerPos, chest);
  const upperArmR = createBone("upperArmR", rightArm.shoulderPos, shoulderR);
  const forearmR = createBone("forearmR", rightArm.elbowPos, upperArmR);
  const handR = createBone("handR", rightArm.wristPos, forearmR);

  const shoulderL = createBone("shoulderL", leftArm.innerPos, chest);
  const upperArmL = createBone("upperArmL", leftArm.shoulderPos, shoulderL);
  const forearmL = createBone("forearmL", leftArm.elbowPos, upperArmL);
  const handL = createBone("handL", leftArm.wristPos, forearmL);

  const thighR = createBone("thighR", new THREE.Vector3(-hipX, hipY - H * 0.015, 0), hips);
  const shinR = createBone("shinR", new THREE.Vector3(-hipX, kneeY, 0.01), thighR);
  const footR = createBone("footR", new THREE.Vector3(-ankleX, ankleY, 0), shinR);

  const thighL = createBone("thighL", new THREE.Vector3(hipX, hipY - H * 0.015, 0), hips);
  const shinL = createBone("shinL", new THREE.Vector3(hipX, kneeY, 0.01), thighL);
  const footL = createBone("footL", new THREE.Vector3(ankleX, ankleY, 0), shinL);

  const skeleton = new THREE.Skeleton(bones);

  const _segAB = new THREE.Vector3();
  const _segAP = new THREE.Vector3();
  function distToSegment(p, a, b) {
    _segAB.subVectors(b, a);
    _segAP.subVectors(p, a);
    const lenSq = _segAB.lengthSq();
    if (lenSq < 1e-8) return _segAP.length();
    const t = THREE.MathUtils.clamp(_segAP.dot(_segAB) / lenSq, 0, 1);
    return _segAP.sub(_segAB.multiplyScalar(t)).length();
  }

  function smoothstep(edge0, edge1, x) {
    const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  const vPos = new THREE.Vector3();
  const skinnedMeshes = [];

  for (const oldMesh of sourceMeshes) {
    if (oldMesh.parent) oldMesh.parent.remove(oldMesh);
  }
  while (model.children.length > 0) {
    model.remove(model.children[0]);
  }

  model.add(hips);
  model.updateMatrixWorld(true);

  const pHipR = new THREE.Vector3(-hipX, hipY, 0);
  const pKneeR = new THREE.Vector3(-hipX, kneeY, 0.01);
  const pAnkleR = new THREE.Vector3(-ankleX, ankleY, 0);
  const pToeR = new THREE.Vector3(-ankleX, H * 0.015, 0.11);

  const pHipL = new THREE.Vector3(hipX, hipY, 0);
  const pKneeL = new THREE.Vector3(hipX, kneeY, 0.01);
  const pAnkleL = new THREE.Vector3(ankleX, ankleY, 0);
  const pToeL = new THREE.Vector3(ankleX, H * 0.015, 0.11);

  for (const part of preparedParts) {
    const geom = part.geometry;
    const posAttr = geom.attributes.position;
    const vCount = posAttr.count;

    const skinIndices = new Uint16Array(vCount * 4);
    const skinWeights = new Float32Array(vCount * 4);

    for (let i = 0; i < vCount; i++) {
      vPos.fromBufferAttribute(posAttr, i);
      const x = vPos.x;
      const y = vPos.y;
      const z = vPos.z;
      const ax = Math.abs(x);

      const candidates = [];
      const addWeight = (boneName, w) => {
        if (w > 0.0001 && boneMap[boneName]) {
          candidates.push({ idx: boneMap[boneName].idx, w });
        }
      };

      const isArmZone =
        ax > 0.125 && y > hipY - H * 0.06 && y < neckY + H * 0.025;

      if (isArmZone) {
        const isRight = x < 0;
        const arm = isRight ? rightArm : leftArm;
        const bShoulder = isRight ? "shoulderR" : "shoulderL";
        const bUpper = isRight ? "upperArmR" : "upperArmL";
        const bFore = isRight ? "forearmR" : "forearmL";
        const bHand = isRight ? "handR" : "handL";

        const shoulderBlend = smoothstep(0.125, 0.165, ax);
        addWeight("chest", (1 - shoulderBlend) * 0.75);
        addWeight(bShoulder, (1 - shoulderBlend) * 0.25 + shoulderBlend * 0.12);

        const dUpper = distToSegment(vPos, arm.shoulderPos, arm.elbowPos);
        const dFore = distToSegment(vPos, arm.elbowPos, arm.wristPos);
        const dHand = distToSegment(vPos, arm.wristPos, arm.tipPos);

        const wU = Math.exp(-(dUpper * dUpper) / (0.048 * 0.048));
        const wF = Math.exp(-(dFore * dFore) / (0.042 * 0.042));
        const wH = Math.exp(-(dHand * dHand) / (0.036 * 0.036));
        const armSum = wU + wF + wH + 1e-6;

        addWeight(bUpper, shoulderBlend * (wU / armSum));
        addWeight(bFore, shoulderBlend * (wF / armSum));
        addWeight(bHand, shoulderBlend * (wH / armSum));
      } else if (y < crotchY + H * 0.028) {
        const isRightLeg = x <= 0;
        const bThigh = isRightLeg ? "thighR" : "thighL";
        const bShin = isRightLeg ? "shinR" : "shinL";
        const bFoot = isRightLeg ? "footR" : "footL";

        const pHip = isRightLeg ? pHipR : pHipL;
        const pKnee = isRightLeg ? pKneeR : pKneeL;
        const pAnkle = isRightLeg ? pAnkleR : pAnkleL;
        const pToe = isRightLeg ? pToeR : pToeL;

        const hipBlend = smoothstep(crotchY + H * 0.028, crotchY - H * 0.045, y);
        const centerSeamBlend = smoothstep(0.0, 0.035, ax);
        const legFactor = hipBlend * (0.35 + 0.65 * centerSeamBlend);

        addWeight("hips", 1 - legFactor);

        const dThigh = distToSegment(vPos, pHip, pKnee);
        const dShin = distToSegment(vPos, pKnee, pAnkle);
        const dFoot = distToSegment(vPos, pAnkle, pToe);

        const wT = Math.exp(-(dThigh * dThigh) / (0.068 * 0.068));
        const wS = Math.exp(-(dShin * dShin) / (0.058 * 0.058));
        const wFt = Math.exp(-(dFoot * dFoot) / (0.048 * 0.048));
        const legSum = wT + wS + wFt + 1e-6;

        addWeight(bThigh, legFactor * (wT / legSum));
        addWeight(bShin, legFactor * (wS / legSum));
        addWeight(bFoot, legFactor * (wFt / legSum));
      } else if (
        y < neckY + H * 0.03 &&
        y > lowestHairY - H * 0.04 &&
        z < torsoBackZ - 0.01 &&
        ax < 0.125
      ) {
        const hairFade = smoothstep(torsoBackZ - 0.008, torsoBackZ - 0.025, z);
        const dHead = vPos.distanceTo(boneMap.head.bindPos);
        const dH1 = distToSegment(vPos, hairUpperPos, hairMidPos);
        const dH2 = distToSegment(vPos, hairMidPos, hairLowerPos);
        const dH3 = vPos.distanceTo(hairLowerPos);

        const wHead = Math.exp(-(dHead * dHead) / (0.085 * 0.085));
        const w1 = Math.exp(-(dH1 * dH1) / (0.065 * 0.065));
        const w2 = Math.exp(-(dH2 * dH2) / (0.065 * 0.065));
        const w3 = Math.exp(-(dH3 * dH3) / (0.075 * 0.075));
        const hSum = wHead + w1 + w2 + w3 + 1e-6;

        addWeight("chest", (1 - hairFade) * 0.85);
        addWeight("head", hairFade * (wHead / hSum) + (1 - hairFade) * 0.15);
        addWeight("hairUpper", hairFade * (w1 / hSum));
        addWeight("hairMid", hairFade * (w2 / hSum));
        addWeight("hairLower", hairFade * (w3 / hSum));
      } else if (y >= neckY - H * 0.02) {
        const headBlend = smoothstep(neckY - H * 0.02, neckY + H * 0.035, y);
        addWeight("chest", (1 - headBlend) * 0.55);
        addWeight("neck", (1 - headBlend) * 0.45 + headBlend * 0.15);
        addWeight("head", headBlend * 0.85);
      } else {
        const tTorso = THREE.MathUtils.clamp((y - hipY) / Math.max(0.01, chestY - hipY), 0, 1);
        const wHips = Math.max(0, 1 - tTorso * 2);
        const wChest = Math.max(0, (tTorso - 0.5) * 2);
        const wSpine = 1 - Math.abs(tTorso - 0.5) * 2;

        addWeight("hips", wHips);
        addWeight("spine", wSpine);
        addWeight("chest", wChest);
      }

      candidates.sort((a, b) => b.w - a.w);
      let totalW = 0;
      for (let k = 0; k < 4; k++) {
        if (k < candidates.length) {
          skinIndices[i * 4 + k] = candidates[k].idx;
          skinWeights[i * 4 + k] = candidates[k].w;
          totalW += candidates[k].w;
        } else {
          skinIndices[i * 4 + k] = 0;
          skinWeights[i * 4 + k] = 0;
        }
      }

      if (totalW > 1e-6) {
        for (let k = 0; k < 4; k++) {
          skinWeights[i * 4 + k] /= totalW;
        }
      } else {
        skinIndices[i * 4] = 0;
        skinWeights[i * 4] = 1.0;
      }
    }

    geom.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
    geom.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));

    const skinnedMesh = new THREE.SkinnedMesh(geom, part.material);
    skinnedMesh.name = part.name;
    skinnedMesh.castShadow = false;
    skinnedMesh.receiveShadow = false;
    skinnedMesh.frustumCulled = false;

    model.add(skinnedMesh);
    skinnedMesh.bind(skeleton);
    skinnedMeshes.push(skinnedMesh);
  }

  return {
    skeleton,
    bones: boneMap,
    hips,
    skinnedMeshes,
  };
}

// =========================================
// 2. محرك الحركة الكاملة للمفاصل والشعر والسيف
// =========================================
function createProceduralAnimator(rig, rootObj, swordGroup) {
  const { bones, hips } = rig;
  const baseHipsY = hips.position.y;

  // ربط السيف مباشرة بعظمة اليد اليمنى (handR) ليمسكه بيده طوال الوقت
  if (bones.handR && swordGroup) {
    swordGroup.position.set(0.01, -0.045, 0.025);
    swordGroup.rotation.set(Math.PI * 0.46, 0.08, 0.18);
    bones.handR.bone.add(swordGroup);
  }

  let walkPhase = 0;
  let idleTime = 0;
  let moveBlend = 0;
  let dashBlend = 0;
  let speedSmooth = 0;

  let attackTimer = 0;
  const attackDuration = 0.36;
  let comboIndex = 0;

  let hairAngleX = 0.08;
  let hairVelX = 0;
  let hairAngleZ = 0;
  let hairVelZ = 0;

  const prevWorldPos = new THREE.Vector3();
  let hasPrevPos = false;
  let prevRotY = 0;

  const RIGHT_ARM_RELAX_Z = 0.56;
  const LEFT_ARM_RELAX_Z = -0.58;

  function triggerAttack() {
    attackTimer = attackDuration;
    comboIndex = (comboIndex + 1) % 3;
  }

  function update(dt, isMoving, isDashing) {
    const safeDt = Math.min(dt || 0.016, 0.05);
    idleTime += safeDt;

    let worldSpeed = isMoving ? (isDashing ? 7.5 : 4.2) : 0;
    let turnRate = 0;

    if (rootObj) {
      rootObj.updateMatrixWorld(true);
      const curPos = new THREE.Vector3();
      rootObj.getWorldPosition(curPos);
      if (hasPrevPos && safeDt > 0.0001) {
        const measuredSpeed = curPos.distanceTo(prevWorldPos) / safeDt;
        if (measuredSpeed > 0.05 && measuredSpeed < 25) {
          worldSpeed = measuredSpeed;
        }
        let dRot = rootObj.rotation.y - prevRotY;
        while (dRot > Math.PI) dRot -= Math.PI * 2;
        while (dRot < -Math.PI) dRot += Math.PI * 2;
        turnRate = THREE.MathUtils.clamp(dRot / safeDt, -8, 8);
      }
      prevWorldPos.copy(curPos);
      prevRotY = rootObj.rotation.y;
      hasPrevPos = true;
    }

    speedSmooth = THREE.MathUtils.lerp(speedSmooth, worldSpeed, 0.18);
    moveBlend = THREE.MathUtils.lerp(moveBlend, isMoving ? 1 : 0, 0.16);
    dashBlend = THREE.MathUtils.lerp(dashBlend, isDashing ? 1 : 0, 0.2);

    const strideFreq = isDashing ? 15.5 : 10.5 + Math.min(3.5, speedSmooth * 0.45);
    if (moveBlend > 0.02) {
      walkPhase += safeDt * strideFreq;
    } else {
      walkPhase = THREE.MathUtils.lerp(walkPhase, Math.round(walkPhase / Math.PI) * Math.PI, 0.1);
    }

    const s = Math.sin(walkPhase);
    const c = Math.cos(walkPhase);
    const sOpp = Math.sin(walkPhase + Math.PI);
    const cOpp = Math.cos(walkPhase + Math.PI);

    // أ) حركة الحوض والجذع والرأس
    const breath = Math.sin(idleTime * 2.4);
    const idleSway = Math.sin(idleTime * 1.15);

    const stepCadenceDrop = Math.abs(s) * (0.048 + 0.028 * dashBlend) * moveBlend;
    const idleFloat = breath * 0.008 * (1 - moveBlend);
    hips.position.y = baseHipsY - stepCadenceDrop + idleFloat;
    hips.position.x = (-c * 0.022 * moveBlend) + (idleSway * 0.012 * (1 - moveBlend));

    hips.rotation.y = s * (0.14 + 0.05 * dashBlend) * moveBlend;
    hips.rotation.z = c * 0.055 * moveBlend + idleSway * 0.022 * (1 - moveBlend);
    hips.rotation.x = 0.04 * moveBlend + 0.08 * dashBlend;

    const forwardLean = 0.12 * moveBlend + 0.28 * dashBlend;
    bones.spine.bone.rotation.x = forwardLean * 0.5 + breath * 0.018 * (1 - moveBlend);
    bones.spine.bone.rotation.y = -hips.rotation.y * 0.65;
    bones.spine.bone.rotation.z = -hips.rotation.z * 0.5;

    bones.chest.bone.rotation.x = forwardLean * 0.6 + breath * 0.028 * (1 - moveBlend);
    bones.chest.bone.rotation.y = -hips.rotation.y * 0.75;
    bones.chest.bone.rotation.z = -hips.rotation.z * 0.45;

    bones.neck.bone.rotation.x = -forwardLean * 0.55 - breath * 0.015 * (1 - moveBlend);
    bones.neck.bone.rotation.y = hips.rotation.y * 0.35 + turnRate * 0.04;

    bones.head.bone.rotation.x =
      -forwardLean * 0.45 + Math.abs(c) * 0.035 * moveBlend + Math.sin(idleTime * 1.6) * 0.025 * (1 - moveBlend);
    bones.head.bone.rotation.y =
      hips.rotation.y * 0.45 + Math.sin(idleTime * 0.85) * 0.06 * (1 - moveBlend) + turnRate * 0.06;
    bones.head.bone.rotation.z = -c * 0.025 * moveBlend + Math.cos(idleTime * 1.1) * 0.025 * (1 - moveBlend);

    // ب) حركة الأرجل والركبتين والأقدام
    const thighSwingAmp = (0.58 + 0.26 * dashBlend) * moveBlend;
    const kneeBendAmp = (0.95 + 0.35 * dashBlend) * moveBlend;

    const liftR = Math.max(0, s);
    const pushR = Math.max(0, -s);
    bones.thighR.bone.rotation.x = -s * thighSwingAmp + 0.04 * (1 - moveBlend);
    bones.thighR.bone.rotation.z = -0.025;
    bones.shinR.bone.rotation.x =
      liftR * kneeBendAmp + pushR * 0.16 * moveBlend + 0.05 * (1 - moveBlend);
    bones.footR.bone.rotation.x =
      -liftR * 0.28 * moveBlend + pushR * 0.32 * moveBlend - 0.04 * (1 - moveBlend);

    const liftL = Math.max(0, sOpp);
    const pushL = Math.max(0, -sOpp);
    bones.thighL.bone.rotation.x = -sOpp * thighSwingAmp + 0.04 * (1 - moveBlend);
    bones.thighL.bone.rotation.z = 0.025;
    bones.shinL.bone.rotation.x =
      liftL * kneeBendAmp + pushL * 0.16 * moveBlend + 0.05 * (1 - moveBlend);
    bones.footL.bone.rotation.x =
      -liftL * 0.28 * moveBlend + pushL * 0.32 * moveBlend - 0.04 * (1 - moveBlend);

    // ج) حركة الذراعين واليدين وحمل السيف
    const leftArmSwing = sOpp * (0.48 + 0.22 * dashBlend) * moveBlend;
    bones.shoulderL.bone.rotation.z = -0.04 - breath * 0.02 * (1 - moveBlend);
    bones.upperArmL.bone.rotation.z =
      LEFT_ARM_RELAX_Z - 0.08 * moveBlend - breath * 0.025 * (1 - moveBlend);
    bones.upperArmL.bone.rotation.x =
      leftArmSwing - 0.08 * moveBlend + 0.15 * dashBlend;
    bones.upperArmL.bone.rotation.y = -leftArmSwing * 0.35;

    const leftElbowBend =
      0.32 + Math.max(0, -leftArmSwing) * 0.55 + 0.25 * dashBlend + breath * 0.03 * (1 - moveBlend);
    bones.forearmL.bone.rotation.x = -leftElbowBend;
    bones.forearmL.bone.rotation.z = -0.18;
    bones.handL.bone.rotation.x = 0.12;
    bones.handL.bone.rotation.z = -0.1;

    const rightArmSwing = s * (0.32 + 0.12 * dashBlend) * moveBlend;
    bones.shoulderR.bone.rotation.z = 0.04 + breath * 0.02 * (1 - moveBlend);
    bones.upperArmR.bone.rotation.z =
      RIGHT_ARM_RELAX_Z + 0.06 * moveBlend + breath * 0.02 * (1 - moveBlend);
    bones.upperArmR.bone.rotation.x =
      rightArmSwing - 0.14 * (1 - moveBlend) + 0.35 * dashBlend;
    bones.upperArmR.bone.rotation.y = 0.16 + rightArmSwing * 0.25;

    bones.forearmR.bone.rotation.x =
      -0.46 - Math.max(0, -rightArmSwing) * 0.35 - 0.15 * dashBlend;
    bones.forearmR.bone.rotation.z = 0.22;
    bones.handR.bone.rotation.x = -0.12 + Math.sin(idleTime * 2.0) * 0.03 * (1 - moveBlend);
    bones.handR.bone.rotation.y = 0.15;
    bones.handR.bone.rotation.z = 0.08;

    // د) حركات الهجوم المتعددة بالسيف
    if (attackTimer > 0) {
      attackTimer = Math.max(0, attackTimer - safeDt);
      const t = 1 - attackTimer / attackDuration;

      let strikeCurve = 0;
      let windupCurve = 0;
      if (t < 0.28) {
        windupCurve = Math.sin((t / 0.28) * (Math.PI * 0.5));
      } else if (t < 0.62) {
        const p = (t - 0.28) / 0.34;
        windupCurve = 1 - p;
        strikeCurve = Math.sin(p * (Math.PI * 0.5));
      } else {
        const p = (t - 0.62) / 0.38;
        strikeCurve = Math.cos(p * (Math.PI * 0.5));
      }

      if (comboIndex === 1) {
        bones.chest.bone.rotation.y += -0.45 * windupCurve + 0.55 * strikeCurve;
        bones.chest.bone.rotation.x += -0.15 * windupCurve + 0.28 * strikeCurve;

        bones.upperArmR.bone.rotation.z += -0.85 * windupCurve + 0.35 * strikeCurve;
        bones.upperArmR.bone.rotation.x += -1.05 * windupCurve - 0.35 * strikeCurve;
        bones.upperArmR.bone.rotation.y += -0.4 * windupCurve + 0.95 * strikeCurve;

        bones.forearmR.bone.rotation.x += -0.55 * windupCurve + 0.35 * strikeCurve;
        bones.handR.bone.rotation.x += -0.35 * windupCurve + 0.55 * strikeCurve;

        bones.upperArmL.bone.rotation.x += 0.45 * strikeCurve;
        bones.upperArmL.bone.rotation.z += -0.25 * strikeCurve;
      } else if (comboIndex === 2) {
        bones.chest.bone.rotation.y += 0.55 * windupCurve - 0.65 * strikeCurve;
        bones.spine.bone.rotation.y += 0.25 * windupCurve - 0.3 * strikeCurve;

        bones.upperArmR.bone.rotation.y += 0.95 * windupCurve - 1.15 * strikeCurve;
        bones.upperArmR.bone.rotation.x += -0.65 * windupCurve - 0.45 * strikeCurve;
        bones.upperArmR.bone.rotation.z += 0.25 * windupCurve - 0.65 * strikeCurve;

        bones.forearmR.bone.rotation.x += -0.35 * windupCurve + 0.3 * strikeCurve;
        bones.handR.bone.rotation.y += 0.45 * windupCurve - 0.65 * strikeCurve;

        bones.upperArmL.bone.rotation.x += -0.45 * windupCurve + 0.35 * strikeCurve;
      } else {
        bones.hips.position.y -= 0.06 * strikeCurve;
        bones.chest.bone.rotation.x += -0.28 * windupCurve + 0.42 * strikeCurve;

        bones.upperArmR.bone.rotation.z += -1.15 * windupCurve + 0.15 * strikeCurve;
        bones.upperArmR.bone.rotation.x += -1.35 * windupCurve - 0.15 * strikeCurve;
        bones.upperArmR.bone.rotation.y += 0.15 * windupCurve + 0.35 * strikeCurve;

        bones.forearmR.bone.rotation.x += -0.65 * windupCurve + 0.42 * strikeCurve;
        bones.handR.bone.rotation.x += -0.4 * windupCurve + 0.65 * strikeCurve;

        bones.upperArmL.bone.rotation.x += -0.55 * windupCurve + 0.55 * strikeCurve;
      }
    }

    // هـ) فيزياء حركة الشعر المستقلة
    const targetHairX =
      0.06 +
      0.24 * moveBlend +
      0.34 * dashBlend +
      Math.abs(c) * 0.11 * moveBlend +
      Math.sin(idleTime * 1.9) * 0.035 * (1 - moveBlend);

    const targetHairZ =
      -turnRate * 0.075 -
      hips.rotation.y * 0.45 +
      Math.cos(idleTime * 1.4) * 0.035 * (1 - moveBlend);

    const stiffness = 36;
    const damping = 7.2;

    const forceX = (targetHairX - hairAngleX) * stiffness - hairVelX * damping;
    hairVelX += forceX * safeDt;
    hairAngleX += hairVelX * safeDt;

    const forceZ = (targetHairZ - hairAngleZ) * stiffness - hairVelZ * damping;
    hairVelZ += forceZ * safeDt;
    hairAngleZ += hairVelZ * safeDt;

    const waveTip = Math.sin(idleTime * 4.5 - walkPhase * 0.5) * 0.04 * (0.3 + 0.7 * moveBlend);

    bones.hairUpper.bone.rotation.x = hairAngleX * 0.32;
    bones.hairUpper.bone.rotation.z = hairAngleZ * 0.32;

    bones.hairMid.bone.rotation.x = hairAngleX * 0.45 + waveTip * 0.6;
    bones.hairMid.bone.rotation.z = hairAngleZ * 0.48;

    bones.hairLower.bone.rotation.x = hairAngleX * 0.58 + waveTip;
    bones.hairLower.bone.rotation.z = hairAngleZ * 0.65;
  }

  return {
    triggerAttack,
    update,
  };
}

// =========================================
// 3. الدالة الرئيسية لإنشاء الشخصية في اللعبة
// =========================================
export function createAnimeCharacter(scene, state) {
  const root = new THREE.Group();
  root.position.set(0, 0, 0);
  scene.add(root);

  const charLight = new THREE.HemisphereLight(0xffffff, 0x475569, 1.5);
  charLight.position.set(0, 3, 0);
  root.add(charLight);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const modelContainer = new THREE.Group();
  bodyPivot.add(modelContainer);

  // مجسم مؤقت سريع يفتح العالم فوراً دون انتظار
  const fallbackCharacter = new THREE.Group();
  const bodyMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.2, 0.85, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
  );
  bodyMesh.position.y = 0.78;
  fallbackCharacter.add(bodyMesh);

  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 })
  );
  headMesh.position.y = 1.48;
  fallbackCharacter.add(headMesh);

  modelContainer.add(fallbackCharacter);

  // السيف
  const swordGroup = new THREE.Group();
  const gripMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.015, 0.18, 10),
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
    emissiveIntensity: 0.25,
  });

  const bladeMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.034, 0.96, 0.01),
    bladeMat
  );
  bladeMesh.position.y = 0.53;
  swordGroup.add(bladeMesh);

  const fallbackSwordMount = new THREE.Group();
  fallbackSwordMount.position.set(-0.38, 0.92, 0.08);
  fallbackSwordMount.rotation.set(Math.PI * 0.42, 0.08, -0.22);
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
    new THREE.CylinderGeometry(0.32, 0.28, 1.15, 16, 1, true),
    armorAuraMat
  );
  armorAuraMesh.position.y = 1.05;
  armorAuraMesh.visible = false;
  bodyPivot.add(armorAuraMesh);

  let loadedModel = null;
  let mixer = null;
  let actions = {};
  let activeAction = null;
  let proceduralAnimator = null;

  let attackAnimTimer = 0;
  const attackAnimDuration = 0.32;
  let walkCycle = 0;

  const processedTextures = new WeakSet();

  function updatePill(text, isError = false, autoHideMs = 0) {
    const pill = document.getElementById("glb-status-pill");
    if (!pill) return;
    pill.style.display = "block";
    pill.style.background = isError
      ? "rgba(153, 27, 27, 0.96)"
      : "rgba(6, 95, 70, 0.92)";
    pill.style.borderColor = isError ? "#fca5a5" : "#6ee7b7";
    pill.textContent = text;

    if (autoHideMs > 0) {
      setTimeout(() => {
        if (pill) pill.style.display = "none";
      }, autoHideMs);
    }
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

  function removeBackdropAndFloorMeshes(model) {
    model.updateMatrixWorld(true);
    const meshes = [];
    model.traverse((obj) => {
      if (obj.isMesh || obj.isSkinnedMesh) {
        meshes.push(obj);
      }
    });

    if (meshes.length <= 1) return;

    const metrics = meshes.map((mesh) => {
      const box = new THREE.Box3().setFromObject(mesh);
      const size = new THREE.Vector3();
      box.getSize(size);
      return { mesh, size };
    });

    const tallestY = Math.max(...metrics.map((m) => m.size.y), 0.001);
    const toRemove = [];

    for (const { mesh, size } of metrics) {
      const minDim = Math.min(size.x, size.y, size.z);
      const maxDim = Math.max(size.x, size.y, size.z, 0.0001);
      const flatness = minDim / maxDim;

      const isFlatPlane = flatness < 0.04;
      const isTooWide = size.x > tallestY * 1.15 || size.z > tallestY * 1.15;

      if (isFlatPlane || isTooWide) {
        toRemove.push(mesh);
      }
    }

    if (toRemove.length === 0 || toRemove.length >= meshes.length) return;

    const removeSet = new Set(toRemove);
    const keptTextures = new Set();

    for (const mesh of meshes) {
      if (removeSet.has(mesh)) continue;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat) continue;
        for (const key of Object.keys(mat)) {
          if (mat[key] && mat[key].isTexture) {
            keptTextures.add(mat[key]);
          }
        }
      }
    }

    for (const mesh of toRemove) {
      if (mesh.parent) mesh.parent.remove(mesh);
      if (mesh.geometry) mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat) continue;
        for (const key of Object.keys(mat)) {
          const tex = mat[key];
          if (tex && tex.isTexture && !keptTextures.has(tex)) {
            if (tex.image && typeof tex.image.close === "function") {
              try {
                tex.image.close();
              } catch (_) {}
            }
            tex.dispose();
          }
        }
        mat.dispose();
      }
    }
  }

  function configureMaterials(obj) {
    if (!obj.isMesh && !obj.isSkinnedMesh) return;
    obj.visible = true;
    obj.frustumCulled = false;
    obj.castShadow = false;
    obj.receiveShadow = false;

    if (obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color) {
      const colAttr = obj.geometry.attributes.color;
      let sum = 0;
      const sampleCount = Math.min(colAttr.count, 30);
      for (let i = 0; i < sampleCount; i++) {
        sum += colAttr.getX(i) + colAttr.getY(i) + colAttr.getZ(i);
      }
      if (sampleCount > 0 && sum / (sampleCount * 3) < 0.15) {
        obj.geometry.deleteAttribute("color");
      }
    }

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;

      if (mat.map) {
        optimizeTextureForMobile(mat.map, true);
        if (mat.color) mat.color.setHex(0xffffff);
      }
      if (mat.emissiveMap) optimizeTextureForMobile(mat.emissiveMap, true);
      if (mat.normalMap) optimizeTextureForMobile(mat.normalMap, false);
      if (mat.roughnessMap) optimizeTextureForMobile(mat.roughnessMap, false);
      if (mat.metalnessMap) optimizeTextureForMobile(mat.metalnessMap, false);

      mat.toneMapped = false;

      if (typeof mat.metalness === "number" && mat.metalness > 0.7) {
        mat.metalness = 0.25;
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

  async function fetchCharacterFast() {
    // محاولة المسار المباشر فوراً مع الاستفادة من كاش المتصفح للسرعة الفائقة
    try {
      const directRes = await fetch(DIRECT_MODEL_PATH, { cache: "default" });
      if (directRes.ok) {
        return { response: directRes, usedPath: DIRECT_MODEL_PATH };
      }
    } catch (_) {}

    for (const path of FALLBACK_PATHS) {
      try {
        const res = await fetch(path, { cache: "default" });
        if (res.ok) {
          return { response: res, usedPath: path };
        }
      } catch (_) {}
    }
    return null;
  }

  async function loadCharacterModel() {
    // السماح لشاشة التحميل بالانتهاء فوراً وعدم حبس دخول اللاعب للماب
    const fill = document.getElementById("loading-bar-fill");
    const txt = document.getElementById("loading-text");
    if (fill) fill.style.width = "100%";
    if (txt) txt.textContent = "جاهز!";

    updatePill("جاري تجهيز ماكيما في الخلفية...", false);

    const found = await fetchCharacterFast();
    if (!found) {
      updatePill(
        "لم يتم العثور على assets/character.glb في المستودع",
        true
      );
      return;
    }

    const { response, usedPath } = found;

    try {
      let buffer = await response.arrayBuffer();

      if (!buffer || buffer.byteLength < 20) {
        updatePill(`الملف ${usedPath} فارغ (0 بايت)`, true);
        return;
      }

      const dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath(
        "https://www.gstatic.com/draco/versioned/decoders/1.5.7/"
      );

      const loader = new GLTFLoader();
      loader.setDRACOLoader(dracoLoader);

      const lastSlash = usedPath.lastIndexOf("/");
      const baseFolder = lastSlash !== -1 ? usedPath.slice(0, lastSlash + 1) : "./";

      loader.parse(
        buffer,
        baseFolder,
        (gltf) => {
          buffer = null;
          const model = gltf.scene;

          // 1. حذف الخلفية والأرضية المدمجة
          removeBackdropAndFloorMeshes(model);

          // 2. ضبط الخامات والألوان وتخفيف الصور للسرعة
          let meshCount = 0;
          model.traverse((obj) => {
            if (obj.isMesh || obj.isSkinnedMesh) meshCount++;
            configureMaterials(obj);
          });

          if (meshCount === 0) {
            updatePill(`ملف ${usedPath} لا يحتوي على مجسمات مرئية`, true);
            dracoLoader.dispose();
            return;
          }

          modelContainer.remove(fallbackCharacter);
          loadedModel = model;
          modelContainer.add(loadedModel);

          // 3. تركيب الهيكل العظمي ذي الـ 22 مفصلاً مع ضبط الطول الدقيق (1.75m)
          if (gltf.animations && gltf.animations.length > 0) {
            normalizeAndCenterModel(model);
            setupAnimations(gltf);
            fallbackSwordMount.visible = true;
          } else {
            const rig = buildProceduralRigAndSkin(loadedModel);
            if (rig) {
              fallbackSwordMount.visible = false;
              proceduralAnimator = createProceduralAnimator(rig, root, swordGroup);
            } else {
              normalizeAndCenterModel(model);
              fallbackSwordMount.visible = true;
            }
          }

          updateEquipmentVisuals(state);
          dracoLoader.dispose();

          updatePill(
            "تم تفعيل ماكيما بالحجم الطبيعي والمفاصل الكاملة",
            false,
            2500
          );
        },
        (err) => {
          buffer = null;
          dracoLoader.dispose();
          const msg = err && err.message ? err.message : String(err || "خطأ غير معروف");
          updatePill(`فشل قراءة المجسم: ${msg}`, true);
        }
      );
    } catch (err) {
      updatePill(`خطأ أثناء معالجة المجسم: ${err.message || err}`, true);
    }
  }

  // تأخير 50ms بسيطة ليبدأ رسم المشهد والماب أولاً قبل فك ضغط المجسم
  setTimeout(loadCharacterModel, 50);

  function setBodyProportions(bustScale = 1.0, gluteScale = 1.0) {
    if (!loadedModel) return;
    loadedModel.traverse((obj) => {
      if (!obj.isMesh && !obj.isSkinnedMesh) return;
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
        0.25 + ((currentState.weaponLevel || 1) - 1) * 0.08;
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
    if (proceduralAnimator) {
      proceduralAnimator.triggerAttack();
    }
    if (actions.attack) {
      actions.attack.reset();
      actions.attack.play();
    }
  }

  function updateAnimation(dt, isMoving, isDashing) {
    const safeDt = Math.min(dt || 0.016, 0.05);

    if (mixer) {
      mixer.update(safeDt);
      if (!actions.attack?.isRunning()) {
        if (isDashing && (actions.run || actions.walk)) {
          switchAction(actions.run || actions.walk, 0.08);
        } else if (isMoving && (actions.run || actions.walk)) {
          switchAction(actions.run || actions.walk, 0.14);
        } else if (actions.idle) {
          switchAction(actions.idle, 0.18);
        }
      }
      return;
    }

    if (proceduralAnimator) {
      proceduralAnimator.update(safeDt, isMoving, isDashing);
      return;
    }

    if (attackAnimTimer > 0) {
      attackAnimTimer = Math.max(0, attackAnimTimer - safeDt);
    }
    const attackProgress =
      attackAnimTimer > 0 ? 1 - attackAnimTimer / attackAnimDuration : 0;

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

    if (attackProgress > 0) {
      const arc = Math.sin(attackProgress * Math.PI);
      fallbackSwordMount.rotation.x = Math.PI * 0.42 - 1.35 * arc;
      fallbackSwordMount.rotation.z = -0.85 * arc;
    } else {
      fallbackSwordMount.rotation.x = Math.PI * 0.42;
      fallbackSwordMount.rotation.z = -0.22;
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
