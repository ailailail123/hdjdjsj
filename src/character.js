// =========================================
// src/character.js
// بناء الشخصية الأنمي 3D بنحت عضوي ناعم، ملامح وجه واضحة،
// أصابع منفصلة، خصل شعر ديناميكية، وحركة فيزيائية للجسم
// =========================================

import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";

/**
 * إنشاء خامة عالية الدقة للوجه الأنمي (عيون ذهبية، حواجب، أنف ناعم، فم)
 * لتجنب تغطية الملامح وضمان وضوحها من الأمام ومن الوسط وعند دوران الكاميرا
 */
function createFaceCanvasTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");

  // لون البشرة الأساسي المتناغم مع الصورة المرجعية
  const skinGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  skinGrad.addColorStop(0, "#f9decb");
  skinGrad.addColorStop(0.55, "#f5d0b8");
  skinGrad.addColorStop(1, "#e8b89b");
  ctx.fillStyle = skinGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // تظليل ناعم أسفل الخدين والذقن والرقبة لإبراز الانحناء
  ctx.fillStyle = "rgba(184, 118, 92, 0.14)";
  ctx.beginPath();
  ctx.ellipse(512, 760, 220, 120, 0, 0, Math.PI * 2);
  ctx.fill();

  // حمرة خدود أنمي خفيفة جداً
  const blushLeft = ctx.createRadialGradient(345, 585, 8, 345, 585, 68);
  blushLeft.addColorStop(0, "rgba(229, 115, 115, 0.24)");
  blushLeft.addColorStop(1, "rgba(229, 115, 115, 0)");
  ctx.fillStyle = blushLeft;
  ctx.beginPath();
  ctx.arc(345, 585, 68, 0, Math.PI * 2);
  ctx.fill();

  const blushRight = ctx.createRadialGradient(679, 585, 8, 679, 585, 68);
  blushRight.addColorStop(0, "rgba(229, 115, 115, 0.24)");
  blushRight.addColorStop(1, "rgba(229, 115, 115, 0)");
  ctx.fillStyle = blushRight;
  ctx.beginPath();
  ctx.arc(679, 585, 68, 0, Math.PI * 2);
  ctx.fill();

  // الحواجب بلون الشعر النحاسي الدافئ وخط أنمي ناعم
  ctx.strokeStyle = "#9e4d40";
  ctx.lineWidth = 11;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(280, 445);
  ctx.quadraticCurveTo(355, 422, 430, 444);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(594, 444);
  ctx.quadraticCurveTo(669, 422, 744, 445);
  ctx.stroke();

  // رسم عين أنمي ذهبية بتفاصيل القزحية واللمعة
  function drawAnimeEye(cx, cy, mirror = 1) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(mirror, 1);

    // بياض العين
    ctx.fillStyle = "#fcfaf7";
    ctx.beginPath();
    ctx.moveTo(-78, 6);
    ctx.quadraticCurveTo(-5, -48, 76, -8);
    ctx.quadraticCurveTo(22, 36, -78, 6);
    ctx.closePath();
    ctx.fill();

    // ظل علوي خفيف داخل العين
    ctx.fillStyle = "rgba(120, 90, 110, 0.16)";
    ctx.beginPath();
    ctx.moveTo(-74, 4);
    ctx.quadraticCurveTo(-5, -42, 72, -8);
    ctx.quadraticCurveTo(0, -14, -74, 4);
    ctx.fill();

    // القزحية الذهبية المتدرجة
    const irisGrad = ctx.createRadialGradient(2, -6, 6, 0, 0, 44);
    irisGrad.addColorStop(0, "#fef08a");
    irisGrad.addColorStop(0.45, "#f59e0b");
    irisGrad.addColorStop(0.85, "#b45309");
    irisGrad.addColorStop(1, "#451a03");

    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(0, -2, 34, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    // البؤبؤ
    ctx.fillStyle = "#1c1008";
    ctx.beginPath();
    ctx.ellipse(0, -1, 14, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // لمعتان للعين لإضفاء حيوية الأنمي
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(-12, -16, 9, 6.5, -0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(13, 9, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // الرموش العلوية الواضحة
    ctx.strokeStyle = "#2b1915";
    ctx.lineWidth = 13;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-82, 8);
    ctx.quadraticCurveTo(-8, -52, 80, -10);
    ctx.stroke();

    // طرف الرمش الخارجي
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(76, -10);
    ctx.lineTo(94, -18);
    ctx.stroke();

    ctx.restore();
  }

  drawAnimeEye(358, 512, 1);
  drawAnimeEye(666, 512, -1);

  // ظل الأنف الناعم في المنتصف (بدون مبالغة أو رفع)
  ctx.strokeStyle = "rgba(156, 96, 74, 0.52)";
  ctx.lineWidth = 6.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(512, 520);
  ctx.lineTo(504, 608);
  ctx.quadraticCurveTo(514, 622, 528, 614);
  ctx.stroke();

  // الفم بتعبير هادئ واثق متقارب مع الصورة
  ctx.strokeStyle = "#9f4a44";
  ctx.lineWidth = 6.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(476, 686);
  ctx.quadraticCurveTo(512, 700, 548, 685);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * إنشاء مجسم منحوت بالـ Lathe مع نعومة Normals
 */
function createSmoothLatheGeometry(points, segments = 28, scaleX = 1, scaleZ = 1) {
  const vecs = points.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.scale(scaleX, 1, scaleZ);
  geo.computeVertexNormals();
  return geo;
}

/**
 * إنشاء خصلة شعر منحنية ثلاثية الأبعاد عبر منحنى CatmullRomCurve3
 */
function createHairStrandMesh(controlPoints, radii, material, tubularSegments = 18, radialSegments = 10) {
  const curve = new THREE.CatmullRomCurve3(
    controlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
  );
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);

  // تضييق سُمك الخصلة تدريجياً نحو الطرف لتبدو كخصلة حقيقية
  const pos = geo.attributes.position;
  const ringCount = tubularSegments + 1;
  const vertsPerRing = radialSegments + 1;

  for (let i = 0; i < ringCount; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const radiusAtT = THREE.MathUtils.lerp(radii[0], radii[1], Math.pow(t, 0.85));

    for (let j = 0; j < vertsPerRing; j++) {
      const idx = i * vertsPerRing + j;
      const vx = pos.getX(idx) - center.x;
      const vy = pos.getY(idx) - center.y;
      const vz = pos.getZ(idx) - center.z;
      pos.setXYZ(
        idx,
        center.x + vx * radiusAtT,
        center.y + vy * radiusAtT,
        center.z + vz * radiusAtT
      );
    }
  }

  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createAnimeCharacter(scene, state) {
  const root = new THREE.Group();
  root.position.set(0, 0, 0);
  scene.add(root);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // خامات الشخصية عالية النعومة
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf7d6c1,
    roughness: 0.58,
    metalness: 0.02,
  });

  const faceTexture = createFaceCanvasTexture();
  const faceSkinMat = new THREE.MeshStandardMaterial({
    map: faceTexture,
    roughness: 0.56,
    metalness: 0.02,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: 0xd97a6b,
    roughness: 0.46,
    metalness: 0.08,
  });

  const hairHighlightMat = new THREE.MeshStandardMaterial({
    color: 0xe89486,
    roughness: 0.42,
    metalness: 0.1,
  });

  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0xf2ede2,
    roughness: 0.72,
    metalness: 0.02,
  });

  const tieMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.52,
    metalness: 0.12,
  });

  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1c2029,
    roughness: 0.74,
    metalness: 0.06,
  });

  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x5d3622,
    roughness: 0.48,
    metalness: 0.15,
  });

  // =========================================
  // 1. الحوض والورك والانحناء السفلي (Pelvis & Hips)
  // =========================================
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.96, 0);
  bodyPivot.add(pelvisGroup);

  const hipGeo = createSmoothLatheGeometry(
    [
      [0.01, -0.14],
      [0.145, -0.12],
      [0.185, -0.03],
      [0.175, 0.06],
      [0.132, 0.13],
      [0.01, 0.14],
    ],
    32,
    1.04,
    0.94
  );
  const hipMesh = new THREE.Mesh(hipGeo, pantsMat);
  hipMesh.castShadow = true;
  hipMesh.receiveShadow = true;
  pelvisGroup.add(hipMesh);

  // بروز ناعم للمؤخرة مع حركة فيزيائية مستقلة عند الحركة والـ Dash
  const gluteGroup = new THREE.Group();
  gluteGroup.position.set(0, -0.02, -0.125);
  pelvisGroup.add(gluteGroup);

  const gluteGeo = new THREE.SphereGeometry(0.115, 22, 18);
  gluteGeo.scale(1.12, 1.0, 0.88);
  const leftGlute = new THREE.Mesh(gluteGeo, pantsMat);
  leftGlute.position.set(0.072, 0, 0);
  leftGlute.castShadow = true;
  gluteGroup.add(leftGlute);

  const rightGlute = new THREE.Mesh(gluteGeo, pantsMat);
  rightGlute.position.set(-0.072, 0, 0);
  rightGlute.castShadow = true;
  gluteGroup.add(rightGlute);

  // =========================================
  // 2. الجذع والخصر والصدر (Torso, Waist & Bust)
  // =========================================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.12, 0);
  pelvisGroup.add(torsoGroup);

  // خصر ضيق يتسع صعوداً نحو الأكتاف والقفص الصدري بانسيابية
  const torsoGeo = createSmoothLatheGeometry(
    [
      [0.01, 0.0],
      [0.135, 0.02],
      [0.122, 0.14],
      [0.148, 0.28],
      [0.168, 0.40],
      [0.145, 0.48],
      [0.01, 0.50],
    ],
    32,
    1.08,
    0.86
  );
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);

  // حزام خصر داكن يربط القميص بالبنطال
  const beltMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.142, 0.148, 0.045, 28),
    tieMat
  );
  beltMesh.scale.set(1.06, 1, 0.88);
  beltMesh.position.y = 0.02;
  torsoGroup.add(beltMesh);

  // مجموعة الصدر مع حركة فيزيائية ديناميكية وإمكانية تكبير/تعديل الحجم
  const bustGroup = new THREE.Group();
  bustGroup.position.set(0, 0.32, 0.105);
  torsoGroup.add(bustGroup);

  const bustGeo = new THREE.SphereGeometry(0.098, 22, 18);
  bustGeo.scale(1.06, 0.96, 0.92);

  const leftBust = new THREE.Mesh(bustGeo, shirtMat);
  leftBust.position.set(0.074, 0, 0);
  leftBust.castShadow = true;
  bustGroup.add(leftBust);

  const rightBust = new THREE.Mesh(bustGeo, shirtMat);
  rightBust.position.set(-0.074, 0, 0);
  rightBust.castShadow = true;
  bustGroup.add(rightBust);

  // ربطة العنق السوداء والياقة
  const tieKnot = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.042, 0.028),
    tieMat
  );
  tieKnot.position.set(0, 0.41, 0.135);
  torsoGroup.add(tieKnot);

  const tieBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.046, 0.23, 0.018),
    tieMat
  );
  tieBlade.position.set(0, 0.28, 0.155);
  tieBlade.rotation.x = -0.08;
  torsoGroup.add(tieBlade);

  // =========================================
  // 3. الرقبة والرأس والملامح والأنف والعيون
  // =========================================
  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.054, 0.066, 0.12, 20),
    skinMat
  );
  neckMesh.position.set(0, 0.51, -0.005);
  neckMesh.castShadow = true;
  torsoGroup.add(neckMesh);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.67, 0.008);
  torsoGroup.add(headGroup);

  // رأس أنمي منحوت بانسيابية مع خامة الوجه الواضحة
  const headGeo = new THREE.SphereGeometry(0.156, 32, 28);
  headGeo.scale(0.94, 1.04, 0.98);
  const headMesh = new THREE.Mesh(headGeo, faceSkinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  // تدوير الوجه قليلاً لتوجيه خامة الوجه للأمام (+Z) بدقة
  headMesh.rotation.y = -Math.PI / 2;
  headGroup.add(headMesh);

  // الأنف الأنثوي الناعم بتفاصيل 3D دقيقة غير مرفوعة أو مبالغ فيها
  const noseGroup = new THREE.Group();
  noseGroup.position.set(0, -0.024, 0.146);
  headGroup.add(noseGroup);

  const noseBridge = new THREE.Mesh(
    new THREE.ConeGeometry(0.014, 0.042, 12),
    skinMat
  );
  noseBridge.rotation.x = Math.PI * 0.86;
  noseBridge.position.set(0, 0.014, 0.004);
  noseGroup.add(noseBridge);

  const noseTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.013, 12, 10),
    skinMat
  );
  noseTip.position.set(0, -0.004, 0.012);
  noseGroup.add(noseTip);

  // الأذنان مع أقراط صغيرة ناعمة
  function createEar(sideSign) {
    const earGroup = new THREE.Group();
    earGroup.position.set(sideSign * 0.144, -0.012, 0.004);

    const earMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 14, 12),
      skinMat
    );
    earMesh.scale.set(0.45, 1.15, 0.72);
    earMesh.castShadow = true;
    earGroup.add(earMesh);

    const earring = new THREE.Mesh(
      new THREE.TorusGeometry(0.012, 0.0035, 8, 16),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        metalness: 0.85,
        roughness: 0.25,
      })
    );
    earring.position.set(sideSign * 0.008, -0.036, 0);
    earGroup.add(earring);

    return earGroup;
  }

  headGroup.add(createEar(1));
  headGroup.add(createEar(-1));

  // =========================================
  // 4. خصل الشعر المنفصلة والديناميكية (بدون تغطية الوجه)
  // =========================================
  const hairBackGroup = new THREE.Group();
  hairBackGroup.position.set(0, 0.02, -0.01);
  headGroup.add(hairBackGroup);

  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.167,
      28,
      24,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.58
    ),
    hairMat
  );
  hairCrown.position.set(0, 0.012, -0.008);
  hairCrown.castShadow = true;
  hairBackGroup.add(hairCrown);

  // خصلات الغرّة الأمامية والجانبية التي تحيط بالوجه دون حجب العيون
  const dynamicStrands = [];

  const leftFringe = createHairStrandMesh(
    [
      [0.085, 0.11, 0.125],
      [0.118, 0.03, 0.135],
      [0.132, -0.07, 0.118],
      [0.128, -0.17, 0.095],
    ],
    [0.032, 0.008],
    hairMat
  );
  headGroup.add(leftFringe);
  dynamicStrands.push({ mesh: leftFringe, phase: 0.2, amp: 0.035 });

  const rightFringe = createHairStrandMesh(
    [
      [-0.085, 0.11, 0.125],
      [-0.118, 0.03, 0.135],
      [-0.132, -0.07, 0.118],
      [-0.128, -0.17, 0.095],
    ],
    [0.032, 0.008],
    hairMat
  );
  headGroup.add(rightFringe);
  dynamicStrands.push({ mesh: rightFringe, phase: 1.1, amp: 0.035 });

  // خصلات غرّة علوية قصيرة فوق الحواجب مباشرة
  const bangOffsets = [0.055, 0.022, -0.015, -0.052];
  bangOffsets.forEach((bx, idx) => {
    const bang = createHairStrandMesh(
      [
        [bx, 0.135, 0.112],
        [bx * 1.05, 0.095, 0.148],
        [bx * 1.08, 0.056, 0.152],
      ],
      [0.028, 0.007],
      idx % 2 === 0 ? hairMat : hairHighlightMat
    );
    headGroup.add(bang);
    dynamicStrands.push({ mesh: bang, phase: idx * 0.7, amp: 0.022 });
  });

  // الضفيرة الخلفية الجانبية المتحركة مع الحركة والـ Dash
  const braidPivot = new THREE.Group();
  braidPivot.position.set(-0.065, -0.035, -0.138);
  headGroup.add(braidPivot);

  const braidMain = createHairStrandMesh(
    [
      [0, 0, 0],
      [-0.022, -0.12, -0.028],
      [-0.036, -0.25, -0.042],
      [-0.042, -0.37, -0.035],
    ],
    [0.044, 0.016],
    hairMat,
    22,
    12
  );
  braidPivot.add(braidMain);

  // عقد الضفيرة الصغيرة وربطة الشعر
  for (let i = 1; i <= 4; i++) {
    const knot = new THREE.Mesh(
      new THREE.TorusGeometry(0.032 - i * 0.003, 0.011, 10, 18),
      hairHighlightMat
    );
    knot.position.set(-0.008 * i, -i * 0.075, -0.008 * i);
    knot.rotation.x = Math.PI * 0.42;
    braidPivot.add(knot);
  }

  const hairRibbon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.02, 0.025, 14),
    tieMat
  );
  hairRibbon.position.set(-0.04, -0.33, -0.036);
  braidPivot.add(hairRibbon);

  // =========================================
  // 5. الذراعان واليدان والأصابع المنفصلة + السيف
  // =========================================
  function createArmWithFingers(sideSign) {
    const armPivot = new THREE.Group();
    armPivot.position.set(sideSign * 0.195, 0.41, 0);
    torsoGroup.add(armPivot);

    // الكتف والكم المنحني
    const shoulderCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.062, 16, 14),
      shirtMat
    );
    shoulderCap.scale.set(0.95, 0.9, 0.95);
    shoulderCap.castShadow = true;
    armPivot.add(shoulderCap);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.044, 0.22, 14),
      shirtMat
    );
    upperArm.position.y = -0.11;
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.22, 0);
    armPivot.add(elbowPivot);

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.043, 0.036, 0.21, 14),
      shirtMat
    );
    forearm.position.y = -0.105;
    forearm.castShadow = true;
    elbowPivot.add(forearm);

    const wristGroup = new THREE.Group();
    wristGroup.position.set(0, -0.22, 0);
    elbowPivot.add(wristGroup);

    // كف اليد
    const palm = new THREE.Mesh(
      new THREE.BoxGeometry(0.058, 0.068, 0.034),
      skinMat
    );
    palm.position.set(0, -0.032, 0);
    palm.castShadow = true;
    wristGroup.add(palm);

    // الأصابع الأربعة المنفصلة
    const fingerPivots = [];
    for (let f = 0; f < 4; f++) {
      const fPivot = new THREE.Group();
      const fx = -0.021 + f * 0.014;
      fPivot.position.set(fx, -0.066, 0.002);

      const fLen = f === 1 || f === 2 ? 0.044 : 0.037;
      const fingerMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0065, 0.0052, fLen, 8),
        skinMat
      );
      fingerMesh.position.y = -fLen * 0.5;
      fingerMesh.castShadow = true;
      fPivot.add(fingerMesh);

      wristGroup.add(fPivot);
      fingerPivots.push(fPivot);
    }

    // الإبهام المنفصل
    const thumbPivot = new THREE.Group();
    thumbPivot.position.set(sideSign * 0.032, -0.045, 0.014);
    const thumbMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0075, 0.006, 0.036, 8),
      skinMat
    );
    thumbMesh.position.y = -0.018;
    thumbMesh.rotation.z = -sideSign * 0.55;
    thumbMesh.rotation.x = 0.25;
    thumbPivot.add(thumbMesh);
    wristGroup.add(thumbPivot);

    return { armPivot, elbowPivot, wristGroup, fingerPivots, thumbPivot };
  }

  const rightArm = createArmWithFingers(1);
  const leftArm = createArmWithFingers(-1);

  // السيف في اليد اليمنى بتفاصيل مقبض وواقي ونصل متوهج
  const swordGroup = new THREE.Group();
  swordGroup.position.set(0, -0.045, 0.018);
  swordGroup.rotation.x = Math.PI * 0.36;
  rightArm.wristGroup.add(swordGroup);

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
    emissiveIntensity: 0.18,
  });

  const bladeMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.034, 0.96, 0.01),
    bladeMat
  );
  bladeMesh.position.y = 0.53;
  bladeMesh.castShadow = true;
  swordGroup.add(bladeMesh);

  // =========================================
  // 6. الساقان والركبتان والحذاء
  // =========================================
  function createLeg(sideSign) {
    const legPivot = new THREE.Group();
    legPivot.position.set(sideSign * 0.098, -0.08, 0);
    pelvisGroup.add(legPivot);

    const thighMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.078, 0.062, 0.42, 16),
      pantsMat
    );
    thighMesh.position.y = -0.21;
    thighMesh.castShadow = true;
    thighMesh.receiveShadow = true;
    legPivot.add(thighMesh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.42, 0);
    legPivot.add(kneePivot);

    const calfMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.044, 0.42, 16),
      pantsMat
    );
    calfMesh.position.y = -0.21;
    calfMesh.castShadow = true;
    calfMesh.receiveShadow = true;
    kneePivot.add(calfMesh);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.43, 0.02);
    kneePivot.add(shoeGroup);

    const shoeSole = new THREE.Mesh(
      new THREE.BoxGeometry(0.086, 0.022, 0.195),
      new THREE.MeshStandardMaterial({ color: 0x291810, roughness: 0.8 })
    );
    shoeSole.position.set(0, -0.025, 0.025);
    shoeGroup.add(shoeSole);

    const shoeUpper = new THREE.Mesh(
      new THREE.SphereGeometry(0.046, 14, 12),
      shoeMat
    );
    shoeUpper.scale.set(0.95, 0.65, 1.85);
    shoeUpper.position.set(0, -0.005, 0.035);
    shoeUpper.castShadow = true;
    shoeGroup.add(shoeUpper);

    return { legPivot, kneePivot, shoeGroup };
  }

  const rightLeg = createLeg(1);
  const leftLeg = createLeg(-1);

  // =========================================
  // 7. الدروع والمعدات التي تظهر بصرياً عند ارتدائها من الحقيبة
  // =========================================
  const armorOverlayGroup = new THREE.Group();
  torsoGroup.add(armorOverlayGroup);

  const shoulderMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.78,
    roughness: 0.28,
  });

  const leftPauldron = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
    shoulderMat
  );
  leftPauldron.position.set(0.205, 0.43, 0);
  leftPauldron.rotation.z = -0.28;
  leftPauldron.castShadow = true;
  armorOverlayGroup.add(leftPauldron);

  const rightPauldron = leftPauldron.clone();
  rightPauldron.position.x = -0.205;
  rightPauldron.rotation.z = 0.28;
  armorOverlayGroup.add(rightPauldron);

  const chestPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.156, 0.132, 0.28, 22),
    shoulderMat
  );
  chestPlate.scale.set(1.09, 1, 0.88);
  chestPlate.position.set(0, 0.29, 0.006);
  chestPlate.castShadow = true;
  armorOverlayGroup.add(chestPlate);

  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.44, -0.125);
  armorOverlayGroup.add(capePivot);

  const capeMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });

  const capeMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.64, 0.02),
    capeMat
  );
  capeMesh.position.y = -0.32;
  capeMesh.castShadow = true;
  capePivot.add(capeMesh);

  armorOverlayGroup.visible = false;

  // إمكانية ضبط حجم الصدر والورك برمجياً حسب الحاجة
  let bodyProportions = {
    bustScale: 1.0,
    gluteScale: 1.0,
  };

  function setBodyProportions(bustScale = 1.0, gluteScale = 1.0) {
    bodyProportions.bustScale = bustScale;
    bodyProportions.gluteScale = gluteScale;
    bustGroup.scale.set(bustScale, bustScale, bustScale);
    gluteGroup.scale.set(gluteScale, gluteScale, gluteScale);
  }

  function updateEquipmentVisuals(currentState) {
    const weaponItem = GAME_CONFIG.itemsCatalog.find(
      (i) => i.id === currentState.equipped.weapon
    );
    if (weaponItem) {
      bladeMat.color.setHex(weaponItem.bladeColor || 0xe2e8f0);
      bladeMat.emissive.setHex(weaponItem.glowColor || 0x38bdf8);
      bladeMat.emissiveIntensity = 0.2 + (currentState.weaponLevel - 1) * 0.08;
    }

    const armorItem = currentState.equipped.armor
      ? GAME_CONFIG.itemsCatalog.find((i) => i.id === currentState.equipped.armor)
      : null;

    if (armorItem) {
      armorOverlayGroup.visible = true;
      shoulderMat.color.setHex(armorItem.armorColor || 0x475569);
      capeMat.color.setHex(armorItem.accentColor || 0x1e293b);
    } else {
      armorOverlayGroup.visible = false;
    }
  }

  // حالة الفيزياء الثانوية (اهتزاز الشعر، الصدر، والمؤخرة أثناء الحركة)
  let attackAnimTimer = 0;
  const attackAnimDuration = 0.28;
  let walkCycle = 0;
  let jigglePhase = 0;
  let jiggleEnergy = 0;

  function triggerAttackSwing() {
    attackAnimTimer = attackAnimDuration;
    jiggleEnergy = Math.min(1.4, jiggleEnergy + 0.55);
  }

  function updateAnimation(dt, isMoving, isDashing) {
    if (attackAnimTimer > 0) {
      attackAnimTimer = Math.max(0, attackAnimTimer - dt);
    }

    const attackProgress =
      attackAnimTimer > 0 ? 1 - attackAnimTimer / attackAnimDuration : 0;

    if (isDashing) {
      jiggleEnergy = Math.min(1.5, jiggleEnergy + dt * 7.5);
    } else if (isMoving) {
      jiggleEnergy = Math.min(1.0, jiggleEnergy + dt * 3.8);
    } else {
      jiggleEnergy = Math.max(0, jiggleEnergy - dt * 2.6);
    }

    jigglePhase += dt * (isDashing ? 18 : isMoving ? 12 : 3.2);

    const bounceWave = Math.sin(jigglePhase);
    const secondaryWave = Math.cos(jigglePhase * 1.15);

    // حركة الصدر والمؤخرة المرنة مع الحركة
    const bustBounce = 1 + bounceWave * 0.055 * (0.25 + jiggleEnergy * 0.85);
    const gluteBounce = 1 + secondaryWave * 0.065 * (0.25 + jiggleEnergy * 0.85);

    bustGroup.scale.set(
      bodyProportions.bustScale * (1 + bounceWave * 0.03 * jiggleEnergy),
      bodyProportions.bustScale * bustBounce,
      bodyProportions.bustScale * (1 + bounceWave * 0.045 * jiggleEnergy)
    );

    gluteGroup.scale.set(
      bodyProportions.gluteScale * (1 + secondaryWave * 0.035 * jiggleEnergy),
      bodyProportions.gluteScale * gluteBounce,
      bodyProportions.gluteScale * (1 + secondaryWave * 0.055 * jiggleEnergy)
    );

    gluteGroup.position.y = -0.02 + secondaryWave * 0.012 * jiggleEnergy;

    // حركة خصلات الشعر المنفصلة والضفيرة الخلفية
    for (const s of dynamicStrands) {
      s.mesh.rotation.x =
        Math.sin(jigglePhase + s.phase) * s.amp * (0.35 + jiggleEnergy);
      s.mesh.rotation.z =
        Math.cos(jigglePhase * 0.9 + s.phase) * s.amp * 0.7 * (0.35 + jiggleEnergy);
    }

    braidPivot.rotation.x =
      (isDashing ? 0.42 : isMoving ? 0.24 : 0.05) +
      Math.sin(jigglePhase * 1.1) * 0.14 * (0.3 + jiggleEnergy);
    braidPivot.rotation.z = Math.cos(jigglePhase * 0.85) * 0.12 * (0.25 + jiggleEnergy);

    // حركة الجسم والقدمين واليدين
    if (isDashing) {
      bodyPivot.rotation.x = 0.34;
      pelvisGroup.position.y = 0.92;
      rightArm.armPivot.rotation.x = -0.62;
      rightArm.elbowPivot.rotation.x = -0.45;
      leftArm.armPivot.rotation.x = 0.52;
      leftArm.elbowPivot.rotation.x = -0.35;
    } else if (isMoving) {
      walkCycle += dt * 10.2;
      const swing = Math.sin(walkCycle) * 0.56;
      const kneeBend = Math.max(0, -Math.cos(walkCycle)) * 0.65;

      rightLeg.legPivot.rotation.x = swing;
      rightLeg.kneePivot.rotation.x = -kneeBend;
      leftLeg.legPivot.rotation.x = -swing;
      leftLeg.kneePivot.rotation.x = -Math.max(0, Math.cos(walkCycle)) * 0.65;

      leftArm.armPivot.rotation.x = swing * 0.62;
      leftArm.elbowPivot.rotation.x = -0.25 - Math.max(0, swing) * 0.35;

      bodyPivot.rotation.x = 0.055;
      pelvisGroup.position.y = 0.96 + Math.abs(Math.cos(walkCycle)) * 0.035;
    } else {
      walkCycle += dt * 2.1;
      rightLeg.legPivot.rotation.x = 0;
      rightLeg.kneePivot.rotation.x = 0;
      leftLeg.legPivot.rotation.x = 0;
      leftLeg.kneePivot.rotation.x = 0;

      leftArm.armPivot.rotation.x = Math.sin(walkCycle) * 0.04;
      leftArm.elbowPivot.rotation.x = -0.14;
      bodyPivot.rotation.x = 0;
      pelvisGroup.position.y = 0.96 + Math.sin(walkCycle) * 0.012;
    }

    // انثناء الأصابع حول مقبض السيف في اليد اليمنى
    const gripCurl = attackProgress > 0 ? -0.45 : -0.78;
    for (const fp of rightArm.fingerPivots) {
      fp.rotation.x = gripCurl;
    }
    rightArm.thumbPivot.rotation.x = -0.55;

    // انثناء مريح لأصابع اليد اليسرى
    for (let i = 0; i < leftArm.fingerPivots.length; i++) {
      leftArm.fingerPivots[i].rotation.x = -0.22 - i * 0.04;
    }

    // حركة السيف أثناء الضربة
    if (attackProgress > 0) {
      const arc = Math.sin(attackProgress * Math.PI);
      rightArm.armPivot.rotation.x = -1.32 * arc;
      rightArm.armPivot.rotation.z = -0.65 * arc;
      rightArm.elbowPivot.rotation.x = -0.2 * arc;
      torsoGroup.rotation.y = -0.42 * arc;
    } else {
      rightArm.armPivot.rotation.x = isMoving ? -Math.sin(walkCycle) * 0.42 : -0.18;
      rightArm.armPivot.rotation.z = 0;
      rightArm.elbowPivot.rotation.x = -0.22;
      torsoGroup.rotation.y = 0;
    }

    if (armorOverlayGroup.visible) {
      capePivot.rotation.x =
        (isDashing ? 0.55 : isMoving ? 0.28 : 0.08) +
        Math.sin(jigglePhase) * 0.08 * (0.2 + jiggleEnergy);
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
