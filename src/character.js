// =========================================
// src/character.js
// نظام الهيكل العظمي التلقائي (22 مفصل) + رمش العينين + مشية أنمي متزنة
// وقفزة أنمي متعددة المراحل (Anticipation -> Launch -> Landing) بدون تداخل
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

const TARGET_HEIGHT = 1.75;
const FRONT_Y_OFFSET = 0;
const MAX_TEXTURE_SIZE = 512;

// =========================================
// 1. بناء الهيكل العظمي التلقائي وربط الأوزان بدقة دون تداخل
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

  // تطبيق التحجيم (1.75m) والتوسيط مباشرة على نقاط الهندسة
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

  model.position.set(0, 0, 0);
  model.rotation.set(0, FRONT_Y_OFFSET, 0);
  model.scale.set(1, 1, 1);
  model.updateMatrixWorld(true);

  const minY = 0;
  const H = TARGET_HEIGHT;

  // اكتشاف ارتفاع تفرع الأرجل بدقة
  let crotchY = H * 0.485;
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

  const hipY = Math.min(H * 0.545, crotchY + H * 0.032);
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

  const hipX = countHipX > 0 ? THREE.MathUtils.clamp(sumHipX / countHipX, 0.068, 0.12) : 0.09;
  const ankleX = countAnkleX > 0 ? THREE.MathUtils.clamp(sumAnkleX / countAnkleX, 0.068, 0.13) : 0.094;

  // اكتشاف الرقبة والكتفين والرأس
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

  // قياس حدود الرأس الأمامية لوضع جفني العينين بدقة للرمش
  let headFrontZ = 0.085;
  let headHalfW = 0.075;
  let maxHeadZ = -Infinity;
  let sumHeadSideX = 0;
  let countHeadSide = 0;

  for (let i = 0; i < allPositions.length; i += 3) {
    const ax = Math.abs(allPositions[i]);
    const y = allPositions[i + 1];
    const z = allPositions[i + 2];
    if (y > neckY + H * 0.045 && y < neckY + H * 0.115 && ax < 0.11) {
      if (z > maxHeadZ && z < 0.15) maxHeadZ = z;
      if (z > 0.02 && ax > 0.045) {
        sumHeadSideX += ax;
        countHeadSide++;
      }
    }
  }
  if (maxHeadZ > 0.04) headFrontZ = maxHeadZ;
  if (countHeadSide > 0) headHalfW = THREE.MathUtils.clamp(sumHeadSideX / countHeadSide, 0.055, 0.09);

  // حدود الجذع الخلفية لعزل الضفيرة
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

  // اكتشاف مفاصل الذراعين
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

  // اكتشاف مفاصل الضفيرة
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

  // إضافة جفني العينين إلى عظمة الرأس (head) لتنفيذ رمش طبيعي كل بضع ثوانٍ
  const eyelidMat = new THREE.MeshBasicMaterial({
    color: 0xf4c7b0, // لون البشرة متطابق مع وجه ماكيما
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const eyeOffsetX = headHalfW * 0.44;
  const eyeLocalY = (neckY + H * 0.076) - headY;
  const eyeLocalZ = (headFrontZ - 0.008) - 0.01;

  const eyelidGeom = new THREE.SphereGeometry(
    0.0145,
    10,
    8,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.52
  );
  eyelidGeom.scale(1.25, 0.72, 0.75);

  const rightEyelid = new THREE.Mesh(eyelidGeom, eyelidMat);
  rightEyelid.position.set(-eyeOffsetX, eyeLocalY, eyeLocalZ);
  rightEyelid.rotation.x = Math.PI * 0.42;
  rightEyelid.scale.y = 0.05; // مفتوحة في البداية
  rightEyelid.visible = false;
  head.add(rightEyelid);

  const leftEyelid = new THREE.Mesh(eyelidGeom, eyelidMat);
  leftEyelid.position.set(eyeOffsetX, eyeLocalY, eyeLocalZ);
  leftEyelid.rotation.x = Math.PI * 0.42;
  leftEyelid.scale.y = 0.05;
  leftEyelid.visible = false;
  head.add(leftEyelid);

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
        ax > 0.128 && y > hipY - H * 0.06 && y < neckY + H * 0.025;

      if (isArmZone) {
        const isRight = x < 0;
        const arm = isRight ? rightArm : leftArm;
        const bShoulder = isRight ? "shoulderR" : "shoulderL";
        const bUpper = isRight ? "upperArmR" : "upperArmL";
        const bFore = isRight ? "forearmR" : "forearmL";
        const bHand = isRight ? "handR" : "handL";

        const shoulderBlend = smoothstep(0.128, 0.168, ax);
        addWeight("chest", (1 - shoulderBlend) * 0.78);
        addWeight(bShoulder, (1 - shoulderBlend) * 0.22 + shoulderBlend * 0.12);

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
      } else if (y < crotchY + H * 0.022) {
        // فصل نظيف لكل ساق يمنع تشوه أو تداخل الركبة والبنطال
        const isRightLeg = x <= 0;
        const bThigh = isRightLeg ? "thighR" : "thighL";
        const bShin = isRightLeg ? "shinR" : "shinL";
        const bFoot = isRightLeg ? "footR" : "footL";

        const pHip = isRightLeg ? pHipR : pHipL;
        const pKnee = isRightLeg ? pKneeR : pKneeL;
        const pAnkle = isRightLeg ? pAnkleR : pAnkleL;
        const pToe = isRightLeg ? pToeR : pToeL;

        // تداخل ناعم فقط في أعلى 6 سم عند الحوض، و100% للساق تحت ذلك لمنع أي شد أو تداخل
        const hipBlend = smoothstep(crotchY + H * 0.022, crotchY - H * 0.035, y);
        const legFactor = hipBlend;

        addWeight("hips", 1 - legFactor);

        const dThigh = distToSegment(vPos, pHip, pKnee);
        const dShin = distToSegment(vPos, pKnee, pAnkle);
        const dFoot = distToSegment(vPos, pAnkle, pToe);

        const wT = Math.exp(-(dThigh * dThigh) / (0.062 * 0.062));
        const wS = Math.exp(-(dShin * dShin) / (0.052 * 0.052));
        const wFt = Math.exp(-(dFoot * dFoot) / (0.042 * 0.042));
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
    eyelids: { right: rightEyelid, left: leftEyelid },
    skinnedMeshes,
  };
}

// =========================================
// 2. محرك الحركة: مشية متزنة + قفزة أنمي + رمش العينين + كومبو السيف
// =========================================
function createProceduralAnimator(rig, rootObj, bodyPivotObj, swordGroup) {
  const { bones, hips, eyelids } = rig;
  const baseHipsY = hips.position.y;

  // ربط السيف بقبضة اليد اليمنى
  if (bones.handR && swordGroup) {
    swordGroup.position.set(0.01, -0.045, 0.025);
    swordGroup.rotation.set(Math.PI * 0.46, 0.08, 0.18);
    bones.handR.bone.add(swordGroup);
  }

  // متغيرات المشي والسرعة
  let walkPhase = 0;
  let idleTime = 0;
  let moveBlend = 0;
  let dashBlend = 0;
  let speedSmooth = 0;

  // متغيرات قفزة الأنمي (Anticipation -> Airborne -> Landing)
  let jumpAnticipateTimer = 0;
  let landingTimer = 0;
  let airBlend = 0;
  let verticalVel = 0;
  let prevRootY = 0;
  let wasAirborne = false;

  // متغيرات الهجوم
  let attackTimer = 0;
  const attackDuration = 0.36;
  let comboIndex = 0;

  // فيزياء الشعر
  let hairAngleX = 0.07;
  let hairVelX = 0;
  let hairAngleZ = 0;
  let hairVelZ = 0;

  // مؤقت رمش العينين كل 3 إلى 4.5 ثوانٍ
  let blinkCooldown = 2.2;
  let blinkTimer = 0;
  const blinkDuration = 0.15;
  let doubleBlinkQueued = false;

  const prevWorldPos = new THREE.Vector3();
  let hasPrevPos = false;
  let prevRotY = 0;

  // زوايا الذراعين المريحة لمنع تداخلها مع المعطف أو الساقين
  const RIGHT_ARM_RELAX_Z = 0.54;
  const LEFT_ARM_RELAX_Z = -0.56;

  function triggerAttack() {
    attackTimer = attackDuration;
    comboIndex = (comboIndex + 1) % 3;
  }

  // دالة إضافية لبدء قفزة الأنمي (استعداد النزول للأسفل ثم القفز)
  function triggerJump() {
    jumpAnticipateTimer = 0.16;
  }

  function updateBlink(safeDt) {
    if (!eyelids || !eyelids.right || !eyelids.left) return;

    if (blinkTimer > 0) {
      blinkTimer = Math.max(0, blinkTimer - safeDt);
      const p = 1 - blinkTimer / blinkDuration;
      // منحنى إغلاق سريع وفتح ناعم للجفن
      const closeAmount = Math.sin(p * Math.PI);
      const visible = closeAmount > 0.12;
      eyelids.right.visible = visible;
      eyelids.left.visible = visible;
      const lidScale = 0.05 + closeAmount * 1.15;
      eyelids.right.scale.y = lidScale;
      eyelids.left.scale.y = lidScale;

      if (blinkTimer === 0) {
        eyelids.right.visible = false;
        eyelids.left.visible = false;
        if (doubleBlinkQueued) {
          doubleBlinkQueued = false;
          blinkTimer = blinkDuration;
        }
      }
    } else {
      blinkCooldown -= safeDt;
      if (blinkCooldown <= 0) {
        blinkTimer = blinkDuration;
        doubleBlinkQueued = Math.random() < 0.28; // رمشة مزدوجة طبيعية أحياناً
        blinkCooldown = 2.8 + Math.random() * 2.2; // كل 2.8 إلى 5 ثوانٍ
      }
    }
  }

  function update(dt, isMoving, isDashing, isJumpingArg = false) {
    const safeDt = Math.min(dt || 0.016, 0.05);
    idleTime += safeDt;

    updateBlink(safeDt);

    // قياس السرعة والارتفاع الفعلي في المشهد
    let worldSpeed = isMoving ? (isDashing ? 7.2 : 3.8) : 0;
    let turnRate = 0;
    let currentY = 0;

    if (rootObj) {
      rootObj.updateMatrixWorld(true);
      const curPos = new THREE.Vector3();
      rootObj.getWorldPosition(curPos);
      currentY = Math.max(curPos.y, bodyPivotObj ? bodyPivotObj.position.y : 0);

      if (hasPrevPos && safeDt > 0.0001) {
        const horizDist = Math.hypot(curPos.x - prevWorldPos.x, curPos.z - prevWorldPos.z);
        const measuredSpeed = horizDist / safeDt;
        if (measuredSpeed > 0.05 && measuredSpeed < 25) {
          worldSpeed = measuredSpeed;
        }

        verticalVel = (currentY - prevRootY) / safeDt;

        let dRot = rootObj.rotation.y - prevRotY;
        while (dRot > Math.PI) dRot -= Math.PI * 2;
        while (dRot < -Math.PI) dRot += Math.PI * 2;
        turnRate = THREE.MathUtils.clamp(dRot / safeDt, -8, 8);
      }
      prevWorldPos.copy(curPos);
      prevRootY = currentY;
      prevRotY = rootObj.rotation.y;
      hasPrevPos = true;
    }

    // اكتشاف حالة القفز أو الطيران في الهواء تلقائياً
    const isAirborne = isJumpingArg || currentY > 0.06 || verticalVel > 0.8;
    if (isAirborne && !wasAirborne && jumpAnticipateTimer <= 0) {
      // تشغيل استعداد سريع (Squash) عند لحظة القفز
      jumpAnticipateTimer = 0.12;
    }
    if (!isAirborne && wasAirborne) {
      // امتصاص الصدمة عند الهبوط على الأرض
      landingTimer = 0.22;
    }
    wasAirborne = isAirborne;

    if (jumpAnticipateTimer > 0) {
      jumpAnticipateTimer = Math.max(0, jumpAnticipateTimer - safeDt);
    }
    if (landingTimer > 0) {
      landingTimer = Math.max(0, landingTimer - safeDt);
    }

    const anticipateCurve =
      jumpAnticipateTimer > 0 ? Math.sin((jumpAnticipateTimer / 0.14) * Math.PI) : 0;
    const landingCurve =
      landingTimer > 0 ? Math.sin((landingTimer / 0.22) * Math.PI) : 0;

    airBlend = THREE.MathUtils.lerp(airBlend, isAirborne ? 1 : 0, 0.22);
    speedSmooth = THREE.MathUtils.lerp(speedSmooth, worldSpeed, 0.18);
    moveBlend = THREE.MathUtils.lerp(moveBlend, isMoving && !isAirborne ? 1 : 0, 0.16);
    dashBlend = THREE.MathUtils.lerp(dashBlend, isDashing ? 1 : 0, 0.2);

    // تردد خطوات متناغم تماماً مع سرعة المشي حتى لا تبدو سريعة أو متعرجة
    const strideFreq = isDashing
      ? 13.5
      : THREE.MathUtils.clamp(7.8 + speedSmooth * 0.65, 7.8, 11.2);

    if (moveBlend > 0.02) {
      walkPhase += safeDt * strideFreq;
    } else {
      // إيقاف الطور بنعومة عند الوقوف لتعود القدمين للثبات المتوازن
      const nearestHalfPi = Math.round(walkPhase / Math.PI) * Math.PI;
      walkPhase = THREE.MathUtils.lerp(walkPhase, nearestHalfPi, 0.12);
    }

    const s = Math.sin(walkPhase);
    const c = Math.cos(walkPhase);
    const sOpp = Math.sin(walkPhase + Math.PI);
    const cOpp = Math.cos(walkPhase + Math.PI);

    // =====================================
    // أ) حركة الحوض والجذع (متناسقة مع المشي وقفزة الأنمي)
    // =====================================
    const breath = Math.sin(idleTime * 2.3);
    const idleSway = Math.sin(idleTime * 1.1);

    // نزول الحوض عند استعداد القفز (Squash) وعند الهبوط (Landing)
    const jumpSquatDrop = anticipateCurve * 0.11 + landingCurve * 0.095;

    // في المشي الطبيعي: الحوض ينزل قليلاً عند ملامسة القدم للأرض (|c| قريب من 1) ويرتفع عند مرور الساق
    const walkVerticalBob = (Math.cos(walkPhase * 2) * 0.5 + 0.5) * (0.026 + 0.016 * dashBlend) * moveBlend;
    const idleFloat = breath * 0.006 * (1 - moveBlend) * (1 - airBlend);

    hips.position.y = baseHipsY - walkVerticalBob - jumpSquatDrop + idleFloat;
    hips.position.x = (-c * 0.014 * moveBlend) + (idleSway * 0.008 * (1 - moveBlend) * (1 - airBlend));

    // التفاف وميلان خفيف متزن بدون أي عرج جانبي مبالغ فيه
    hips.rotation.y = s * (0.11 + 0.04 * dashBlend) * moveBlend;
    hips.rotation.z = c * 0.028 * moveBlend + idleSway * 0.015 * (1 - moveBlend) * (1 - airBlend);
    hips.rotation.x =
      0.03 * moveBlend +
      0.06 * dashBlend +
      anticipateCurve * 0.16 +
      landingCurve * 0.14 -
      airBlend * 0.06;

    // انحناء الجذع (Spine & Chest) مع مراعاة قوس الظهر في القفز والاندفاع
    const forwardLean =
      0.09 * moveBlend +
      0.24 * dashBlend +
      anticipateCurve * 0.28 +
      landingCurve * 0.24 -
      airBlend * 0.08;

    bones.spine.bone.rotation.x = forwardLean * 0.5 + breath * 0.015 * (1 - moveBlend);
    bones.spine.bone.rotation.y = -hips.rotation.y * 0.65;
    bones.spine.bone.rotation.z = -hips.rotation.z * 0.5;

    bones.chest.bone.rotation.x = forwardLean * 0.55 + breath * 0.022 * (1 - moveBlend);
    bones.chest.bone.rotation.y = -hips.rotation.y * 0.75;
    bones.chest.bone.rotation.z = -hips.rotation.z * 0.45;

    // الرقبة والرأس يحافظان على توازن النظرة للأمام
    bones.neck.bone.rotation.x = -forwardLean * 0.55 - breath * 0.012 * (1 - moveBlend);
    bones.neck.bone.rotation.y = hips.rotation.y * 0.35 + turnRate * 0.04;

    bones.head.bone.rotation.x =
      -forwardLean * 0.45 +
      anticipateCurve * 0.12 +
      (verticalVel > 0.4 ? -0.1 : verticalVel < -0.4 ? 0.12 : 0) * airBlend +
      Math.sin(idleTime * 1.5) * 0.02 * (1 - moveBlend);
    bones.head.bone.rotation.y =
      hips.rotation.y * 0.45 + Math.sin(idleTime * 0.85) * 0.05 * (1 - moveBlend) + turnRate * 0.06;
    bones.head.bone.rotation.z = -c * 0.02 * moveBlend + Math.cos(idleTime * 1.1) * 0.02 * (1 - moveBlend);

    // =====================================
    // ب) حركة الأرجل والركبتين: مشية متزنة + قفزة أنمي ديناميكية
    // =====================================
    const thighSwingAmp = (0.46 + 0.22 * dashBlend) * moveBlend;
    const kneeBendAmp = (0.76 + 0.32 * dashBlend) * moveBlend;

    // زاوية انثناء الركبة أثناء النزول للاستعداد للقفز أو الهبوط
    const squatKneeBend = (anticipateCurve * 0.75 + landingCurve * 0.65);
    const squatThighBend = -(anticipateCurve * 0.42 + landingCurve * 0.36);

    // الرجل اليمنى (R)
    const liftR = Math.max(0, s);
    const pushR = Math.max(0, -s);
    const walkThighR = -s * thighSwingAmp + 0.02 * (1 - moveBlend);
    const walkShinR = liftR * kneeBendAmp + pushR * 0.12 * moveBlend + 0.04 * (1 - moveBlend);
    const walkFootR = -liftR * 0.22 * moveBlend + pushR * 0.24 * moveBlend - 0.02 * (1 - moveBlend);

    // وضعية الرجل اليمنى في الهواء (قفزة أنمي: ركبة أمامية مرفوعة قليلاً)
    const airThighR = verticalVel >= 0 ? -0.42 : -0.18;
    const airShinR = verticalVel >= 0 ? 0.78 : 0.32;
    const airFootR = 0.25;

    bones.thighR.bone.rotation.x =
      THREE.MathUtils.lerp(walkThighR, airThighR, airBlend) + squatThighBend;
    bones.thighR.bone.rotation.z = -0.055; // تباعد طفيف يمنع تلامس الركبتين
    bones.shinR.bone.rotation.x =
      THREE.MathUtils.lerp(walkShinR, airShinR, airBlend) + squatKneeBend;
    bones.footR.bone.rotation.x =
      THREE.MathUtils.lerp(walkFootR, airFootR, airBlend) - squatThighBend * 0.7;

    // الرجل اليسرى (L)
    const liftL = Math.max(0, sOpp);
    const pushL = Math.max(0, -sOpp);
    const walkThighL = -sOpp * thighSwingAmp + 0.02 * (1 - moveBlend);
    const walkShinL = liftL * kneeBendAmp + pushL * 0.12 * moveBlend + 0.04 * (1 - moveBlend);
    const walkFootL = -liftL * 0.22 * moveBlend + pushL * 0.24 * moveBlend - 0.02 * (1 - moveBlend);

    // وضعية الرجل اليسرى في الهواء (قفزة أنمي: ممتدة للخلف بتوازن سينمائي)
    const airThighL = verticalVel >= 0 ? 0.24 : 0.08;
    const airShinL = verticalVel >= 0 ? 0.42 : 0.18;
    const airFootL = 0.32;

    bones.thighL.bone.rotation.x =
      THREE.MathUtils.lerp(walkThighL, airThighL, airBlend) + squatThighBend;
    bones.thighL.bone.rotation.z = 0.055; // تباعد طفيف يمنع تلامس الركبتين
    bones.shinL.bone.rotation.x =
      THREE.MathUtils.lerp(walkShinL, airShinL, airBlend) + squatKneeBend;
    bones.footL.bone.rotation.x =
      THREE.MathUtils.lerp(walkFootL, airFootL, airBlend) - squatThighBend * 0.7;

    // =====================================
    // ج) حركة الذراعين واليدين وحمل السيف (بدون تداخل مع الجسم)
    // =====================================
    const leftArmSwing = sOpp * (0.42 + 0.2 * dashBlend) * moveBlend;
    bones.shoulderL.bone.rotation.z = -0.04 - breath * 0.015 * (1 - moveBlend);
    bones.upperArmL.bone.rotation.z =
      LEFT_ARM_RELAX_Z -
      0.06 * moveBlend -
      airBlend * 0.38 - // ترتفع الذراع اليسرى للخارج قليلاً في القفز للتوازن
      breath * 0.02 * (1 - moveBlend);
    bones.upperArmL.bone.rotation.x =
      leftArmSwing -
      0.06 * moveBlend +
      0.14 * dashBlend +
      anticipateCurve * 0.35 -
      airBlend * 0.22;
    bones.upperArmL.bone.rotation.y = -leftArmSwing * 0.3;

    const leftElbowBend =
      0.32 +
      Math.max(0, -leftArmSwing) * 0.48 +
      0.22 * dashBlend +
      airBlend * 0.25 +
      breath * 0.025 * (1 - moveBlend);
    bones.forearmL.bone.rotation.x = -leftElbowBend;
    bones.forearmL.bone.rotation.z = -0.18;
    bones.handL.bone.rotation.x = 0.1;
    bones.handL.bone.rotation.z = -0.08;

    // الذراع اليمنى (تمسك السيف بوضعية نظيفة بعيدة عن الساقين)
    const rightArmSwing = s * (0.28 + 0.1 * dashBlend) * moveBlend;
    bones.shoulderR.bone.rotation.z = 0.04 + breath * 0.015 * (1 - moveBlend);
    bones.upperArmR.bone.rotation.z =
      RIGHT_ARM_RELAX_Z +
      0.06 * moveBlend +
      airBlend * 0.28 +
      breath * 0.02 * (1 - moveBlend);
    bones.upperArmR.bone.rotation.x =
      rightArmSwing -
      0.14 * (1 - moveBlend) +
      0.32 * dashBlend +
      anticipateCurve * 0.28;
    bones.upperArmR.bone.rotation.y = 0.18 + rightArmSwing * 0.22;

    bones.forearmR.bone.rotation.x =
      -0.46 - Math.max(0, -rightArmSwing) * 0.3 - 0.14 * dashBlend;
    bones.forearmR.bone.rotation.z = 0.24;
    bones.handR.bone.rotation.x = -0.12 + Math.sin(idleTime * 2.0) * 0.025 * (1 - moveBlend);
    bones.handR.bone.rotation.y = 0.15;
    bones.handR.bone.rotation.z = 0.08;

    // =====================================
    // د) حركات الهجوم المتعددة بالسيف (مصححة بالكامل)
    // =====================================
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
        // تم إصلاح الخطأ هنا: استخدام hips.position.y مباشرة
        hips.position.y -= 0.055 * strikeCurve;
        bones.chest.bone.rotation.x += -0.28 * windupCurve + 0.42 * strikeCurve;

        bones.upperArmR.bone.rotation.z += -1.15 * windupCurve + 0.15 * strikeCurve;
        bones.upperArmR.bone.rotation.x += -1.35 * windupCurve - 0.15 * strikeCurve;
        bones.upperArmR.bone.rotation.y += 0.15 * windupCurve + 0.35 * strikeCurve;

        bones.forearmR.bone.rotation.x += -0.65 * windupCurve + 0.42 * strikeCurve;
        bones.handR.bone.rotation.x += -0.4 * windupCurve + 0.65 * strikeCurve;

        bones.upperArmL.bone.rotation.x += -0.55 * windupCurve + 0.55 * strikeCurve;
      }
    }

    // =====================================
    // هـ) فيزياء حركة الضفيرة (تتفاعل مع المشي والقفز والالتفاف)
    // =====================================
    const targetHairX =
      0.06 +
      0.22 * moveBlend +
      0.32 * dashBlend +
      (verticalVel > 0.3 ? 0.38 : verticalVel < -0.3 ? -0.18 : 0) * airBlend +
      Math.abs(c) * 0.08 * moveBlend +
      Math.sin(idleTime * 1.9) * 0.03 * (1 - moveBlend);

    const targetHairZ =
      -turnRate * 0.075 -
      hips.rotation.y * 0.4 +
      Math.cos(idleTime * 1.4) * 0.03 * (1 - moveBlend);

    const stiffness = 36;
    const damping = 7.4;

    const forceX = (targetHairX - hairAngleX) * stiffness - hairVelX * damping;
    hairVelX += forceX * safeDt;
    hairAngleX += hairVelX * safeDt;

    const forceZ = (targetHairZ - hairAngleZ) * stiffness - hairVelZ * damping;
    hairVelZ += forceZ * safeDt;
    hairAngleZ += hairVelZ * safeDt;

    const waveTip = Math.sin(idleTime * 4.5 - walkPhase * 0.5) * 0.035 * (0.3 + 0.7 * moveBlend);

    bones.hairUpper.bone.rotation.x = hairAngleX * 0.32;
    bones.hairUpper.bone.rotation.z = hairAngleZ * 0.32;

    bones.hairMid.bone.rotation.x = hairAngleX * 0.45 + waveTip * 0.6;
    bones.hairMid.bone.rotation.z = hairAngleZ * 0.48;

    bones.hairLower.bone.rotation.x = hairAngleX * 0.58 + waveTip;
    bones.hairLower.bone.rotation.z = hairAngleZ * 0.65;
  }

  return {
    triggerAttack,
    triggerJump,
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

          removeBackdropAndFloorMeshes(model);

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

          if (gltf.animations && gltf.animations.length > 0) {
            normalizeAndCenterModel(model);
            setupAnimations(gltf);
            fallbackSwordMount.visible = true;
          } else {
            const rig = buildProceduralRigAndSkin(loadedModel);
            if (rig) {
              fallbackSwordMount.visible = false;
              proceduralAnimator = createProceduralAnimator(rig, root, bodyPivot, swordGroup);
            } else {
              normalizeAndCenterModel(model);
              fallbackSwordMount.visible = true;
            }
          }

          updateEquipmentVisuals(state);
          dracoLoader.dispose();

          updatePill(
            "تم تفعيل ماكيما بالكامل (مفاصل متزنة + رمش + قفز أنمي)",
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

  function triggerJumpAnim() {
    if (proceduralAnimator) {
      proceduralAnimator.triggerJump();
    }
  }

  function updateAnimation(dt, isMoving, isDashing, isJumping = false) {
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
      proceduralAnimator.update(safeDt, isMoving, isDashing, isJumping);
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
    triggerJumpAnim,
    updateAnimation,
  };
}
