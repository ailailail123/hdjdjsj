// ============================================================================
// character.js — مجسم ماكيما المنحوت، خامات الأنمي، الأنميشن، واستيراد GLB
// ============================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ============================================================================
// 1. مصنع خامات الأنمي الناعمة ورسم وجه ماكيما عالي الدقة (1024x1024)
// ============================================================================
export class AnimeArtFactory {
  constructor() {
    const colors = new Uint8Array([
      115, 110, 125, 255,
      165, 160, 175, 255,
      208, 205, 215, 255,
      240, 238, 244, 255,
      255, 255, 255, 255
    ]);
    this.gradientMap = new THREE.DataTexture(colors, 5, 1, THREE.RGBAFormat);
    this.gradientMap.minFilter = THREE.LinearFilter;
    this.gradientMap.magFilter = THREE.LinearFilter;
    this.gradientMap.needsUpdate = true;

    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0x1e1318,
      side: THREE.BackSide
    });
  }

  createToon(hexColor, options = {}) {
    return new THREE.MeshToonMaterial({
      color: hexColor,
      gradientMap: this.gradientMap,
      ...options
    });
  }

  addOutline(mesh, scale = 1.022) {
    if (!mesh || !mesh.geometry) return;
    const outline = new THREE.Mesh(mesh.geometry, this.outlineMat);
    outline.scale.setScalar(scale);
    outline.renderOrder = -1;
    mesh.add(outline);
  }

  createMakimaFaceTexture() {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffe9de';
    ctx.fillRect(0, 0, size, size);

    const ambientGrad = ctx.createRadialGradient(512, 490, 140, 512, 512, 520);
    ambientGrad.addColorStop(0, 'rgba(255, 238, 229, 0)');
    ambientGrad.addColorStop(0.7, 'rgba(242, 201, 187, 0.35)');
    ambientGrad.addColorStop(1, 'rgba(228, 180, 168, 0.65)');
    ctx.fillStyle = ambientGrad;
    ctx.fillRect(0, 0, size, size);

    const foreheadGrad = ctx.createLinearGradient(0, 180, 0, 420);
    foreheadGrad.addColorStop(0, 'rgba(218, 168, 158, 0.45)');
    foreheadGrad.addColorStop(1, 'rgba(255, 233, 222, 0)');
    ctx.fillStyle = foreheadGrad;
    ctx.fillRect(260, 180, 504, 240);

    const drawMakimaEye = (cx, cy, isRightEyeOnScreen) => {
      ctx.save();
      ctx.translate(cx, cy);
      const dir = isRightEyeOnScreen ? -1 : 1;

      ctx.fillStyle = 'rgba(195, 140, 135, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, -4, 46, 32, dir * 0.06, 0, Math.PI * 2);
      ctx.fill();

      const scleraGrad = ctx.createLinearGradient(0, -26, 0, 26);
      scleraGrad.addColorStop(0, '#e2e8f0');
      scleraGrad.addColorStop(0.35, '#ffffff');
      scleraGrad.addColorStop(1, '#f8fafc');
      ctx.fillStyle = scleraGrad;
      ctx.beginPath();
      ctx.moveTo(-44, 2);
      ctx.bezierCurveTo(-32, -26, 28, -28, 44, 0);
      ctx.bezierCurveTo(28, 24, -28, 24, -44, 2);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.clip();

      // القزحية الذهبية والحلقات القرمزية المتداخلة لماكيما
      const irisGrad = ctx.createRadialGradient(0, -2, 4, 0, 0, 25);
      irisGrad.addColorStop(0, '#fef08a');
      irisGrad.addColorStop(0.45, '#facc15');
      irisGrad.addColorStop(0.85, '#eab308');
      irisGrad.addColorStop(1, '#a16207');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 24.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 2.1;
      [9.5, 16.5, 22.8].forEach((r) => {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      });

      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.ellipse(dir * -8, -8, 6.2, 4.5, -0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(dir * 8, 8, 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      ctx.strokeStyle = '#231418';
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-45, 3);
      ctx.bezierCurveTo(-30, -27, 28, -28, 46, -1);
      ctx.stroke();

      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(dir * 42, 0);
      ctx.lineTo(dir * 49, -5);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(90, 50, 55, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-28, 14);
      ctx.quadraticCurveTo(0, 21, 28, 14);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(155, 95, 90, 0.55)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-34, -18);
      ctx.quadraticCurveTo(0, -32, 34, -19);
      ctx.stroke();

      ctx.strokeStyle = '#8f3d38';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(-38, -36);
      ctx.quadraticCurveTo(2, -45, 40, -34);
      ctx.stroke();

      ctx.restore();
    };

    drawMakimaEye(426, 488, false);
    drawMakimaEye(598, 488, true);

    const drawSoftBlush = (bx, by) => {
      const bGrad = ctx.createRadialGradient(bx, by, 4, bx, by, 44);
      bGrad.addColorStop(0, 'rgba(244, 130, 140, 0.26)');
      bGrad.addColorStop(1, 'rgba(244, 130, 140, 0)');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.arc(bx, by, 44, 0, Math.PI * 2);
      ctx.fill();
    };
    drawSoftBlush(396, 540);
    drawSoftBlush(628, 540);

    const noseGrad = ctx.createLinearGradient(504, 515, 520, 565);
    noseGrad.addColorStop(0, 'rgba(205, 150, 140, 0)');
    noseGrad.addColorStop(0.65, 'rgba(205, 150, 140, 0.42)');
    noseGrad.addColorStop(1, 'rgba(185, 125, 118, 0.55)');
    ctx.fillStyle = noseGrad;
    ctx.beginPath();
    ctx.ellipse(514, 552, 4.5, 14, 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(510, 554, 2.6, 0, Math.PI * 2);
    ctx.fill();

    const lipShadow = ctx.createRadialGradient(512, 622, 2, 512, 622, 22);
    lipShadow.addColorStop(0, 'rgba(195, 135, 130, 0.42)');
    lipShadow.addColorStop(1, 'rgba(195, 135, 130, 0)');
    ctx.fillStyle = lipShadow;
    ctx.beginPath();
    ctx.arc(512, 622, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(232, 148, 152, 0.45)';
    ctx.beginPath();
    ctx.ellipse(512, 608, 18, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#9e4750';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(490, 604);
    ctx.quadraticCurveTo(512, 613, 534, 604);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
}

// ============================================================================
// 2. مجسم ماكيما وتحريك المفاصل والضفيرة والسيف
// ============================================================================
export class MakimaCharacter {
  constructor(scene, artFactory = null) {
    this.scene = scene;
    this.art = artFactory || new AnimeArtFactory();
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.joints = {};
    this.materials = {};
    this.braidSegments = [];
    this.customMixer = null;
    this.customActions = {};
    this.isCustomGLB = false;

    this.buildSculptedMakima();
  }

  createOrganicLimb(points, material, scaleX = 1, scaleZ = 1, radialSegs = 22) {
    const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(vecs, radialSegs);
    if (scaleX !== 1 || scaleZ !== 1) {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        pos.setX(i, pos.getX(i) * scaleX);
        pos.setZ(i, pos.getZ(i) * scaleZ);
      }
      geo.computeVertexNormals();
    }
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    this.art.addOutline(mesh, 1.022);
    return mesh;
  }

  createSculptedAnimeHeadGeo() {
    const radius = 0.172;
    const geo = new THREE.SphereGeometry(radius, 56, 44);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);

      const ny = y / radius;

      if (ny > 0) {
        x *= 1.01;
        z *= 1.04;
      } else {
        const t = Math.min(1, -ny);
        const jawTaper = 1.0 - 0.36 * Math.pow(t, 1.38);
        x *= jawTaper;

        if (z > 0) {
          z *= (1.0 - 0.10 * Math.pow(t, 1.5));
          if (t > 0.65) {
            const chinFactor = (t - 0.65) / 0.35;
            z += 0.011 * chinFactor * (1 - Math.min(1, Math.abs(x) / 0.06));
            y -= 0.014 * chinFactor;
          }
        } else {
          z *= (1.0 - 0.18 * Math.pow(t, 1.2));
        }
      }

      if (z > 0.09 && ny > -0.06 && ny < 0.12) {
        const eyeDistX = Math.abs(Math.abs(x) - 0.056);
        if (eyeDistX < 0.042) {
          const socket = (1 - eyeDistX / 0.042) * Math.sin(((ny + 0.06) / 0.18) * Math.PI);
          z -= 0.0055 * socket;
        }
      }

      if (z > 0.12 && Math.abs(x) < 0.026 && ny > -0.17 && ny < -0.01) {
        const noseProfile = Math.sin(((ny + 0.17) / 0.16) * Math.PI);
        const widthFalloff = 1 - Math.abs(x) / 0.026;
        z += 0.013 * noseProfile * widthFalloff;
      }

      pos.setXYZ(i, x, y, z);

      const angle = Math.atan2(x, z);
      const u = 0.5 + (angle / Math.PI) * 0.52;
      const v = 0.5 + (y / (radius * 2.08));
      uv.setXY(i, THREE.MathUtils.clamp(u, 0.01, 0.99), THREE.MathUtils.clamp(v, 0.01, 0.99));
    }

    geo.computeVertexNormals();
    return geo;
  }

  buildSculptedMakima() {
    const skinMat = this.art.createToon(0xffe9de);
    const hairMat = this.art.createToon(0xc85a53);
    const hairShadeMat = this.art.createToon(0xa3413c);
    const shirtMat = this.art.createToon(0xf8fafc);
    const tieMat = this.art.createToon(0x14151a);
    const slacksMat = this.art.createToon(0x1b1d24);
    const coatMat = this.art.createToon(0x1e2028);
    const shoeMat = this.art.createToon(0x0f1015);
    const crimsonMat = this.art.createToon(0x991b1b);
    const silverMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.85,
      roughness: 0.2
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xfff1f2,
      emissive: 0xdc2626,
      emissiveIntensity: 0.45,
      metalness: 0.88,
      roughness: 0.14
    });

    this.materials = {
      skinMat,
      hairMat,
      hairShadeMat,
      shirtMat,
      coatMat,
      bladeMat
    };

    const hips = new THREE.Group();
    hips.position.y = 1.04;
    this.root.add(hips);
    this.joints.hips = hips;

    const pelvisMesh = this.createOrganicLimb(
      [
        [0.01, -0.14],
        [0.145, -0.09],
        [0.162, -0.01],
        [0.148, 0.06],
        [0.122, 0.11]
      ],
      slacksMat,
      1.06,
      0.84,
      26
    );
    hips.add(pelvisMesh);

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.013, 10, 28), shoeMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.06, 0.84, 1);
    belt.position.y = 0.095;
    hips.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.014), silverMat);
    buckle.position.set(0, 0.095, 0.112);
    hips.add(buckle);

    const spine = new THREE.Group();
    spine.position.y = 0.09;
    hips.add(spine);
    this.joints.spine = spine;

    const torsoMesh = this.createOrganicLimb(
      [
        [0.118, 0.0],
        [0.112, 0.08],
        [0.126, 0.17],
        [0.146, 0.25],
        [0.152, 0.31],
        [0.125, 0.36],
        [0.055, 0.39]
      ],
      shirtMat,
      1.08,
      0.78,
      28
    );
    spine.add(torsoMesh);

    [-1, 1].forEach((side) => {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.085, 0.014), shirtMat);
      lapel.position.set(side * 0.038, 0.355, 0.082);
      lapel.rotation.z = side * -0.36;
      lapel.rotation.x = -0.22;
      lapel.rotation.y = side * 0.25;
      this.art.addOutline(lapel, 1.03);
      spine.add(lapel);
    });

    const tieKnot = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.038, 8), tieMat);
    tieKnot.position.set(0, 0.34, 0.104);
    tieKnot.rotation.x = Math.PI - 0.15;
    spine.add(tieKnot);

    const tiePivot = new THREE.Group();
    tiePivot.position.set(0, 0.325, 0.108);
    spine.add(tiePivot);
    this.joints.tie = tiePivot;

    const tieBlade = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.008), tieMat);
    tieBlade.position.set(0, -0.12, 0.012);
    tieBlade.rotation.x = -0.08;
    this.art.addOutline(tieBlade, 1.03);
    tiePivot.add(tieBlade);

    const tieTip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.035, 4), tieMat);
    tieTip.position.set(0, -0.255, 0.022);
    tieTip.rotation.x = Math.PI;
    tieTip.rotation.y = Math.PI / 4;
    tieTip.scale.set(1, 1, 0.28);
    tiePivot.add(tieTip);

    // معطف الصيادين الرسمي (قابل للإظهار والإخفاء)
    const coatGroup = new THREE.Group();
    coatGroup.visible = false;
    spine.add(coatGroup);
    this.joints.coat = coatGroup;

    [-1, 1].forEach((side) => {
      const shoulderPad = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 14), coatMat);
      shoulderPad.position.set(side * 0.165, 0.34, -0.01);
      shoulderPad.scale.set(1.1, 0.7, 1.2);
      this.art.addOutline(shoulderPad, 1.02);
      coatGroup.add(shoulderPad);

      const coatWing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.92, 0.025), coatMat);
      coatWing.position.set(side * 0.12, -0.10, -0.125);
      coatWing.rotation.y = side * -0.18;
      coatWing.rotation.z = side * 0.04;
      coatWing.rotation.x = 0.06;
      this.art.addOutline(coatWing, 1.02);
      coatGroup.add(coatWing);
    });

    const neck = new THREE.Group();
    neck.position.y = 0.385;
    spine.add(neck);
    this.joints.neck = neck;

    const neckMesh = this.createOrganicLimb(
      [
        [0.052, -0.01],
        [0.044, 0.04],
        [0.046, 0.09]
      ],
      skinMat,
      1.0,
      0.95,
      18
    );
    neck.add(neckMesh);

    const head = new THREE.Group();
    head.position.y = 0.085;
    neck.add(head);
    this.joints.head = head;

    const faceTex = this.art.createMakimaFaceTexture();
    const headMat = new THREE.MeshToonMaterial({
      map: faceTex,
      gradientMap: this.art.gradientMap
    });
    const sculptedHeadGeo = this.createSculptedAnimeHeadGeo();
    const headMesh = new THREE.Mesh(sculptedHeadGeo, headMat);
    headMesh.position.y = 0.155;
    this.art.addOutline(headMesh, 1.02);
    head.add(headMesh);

    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), skinMat);
      ear.position.set(side * 0.162, 0.145, -0.015);
      ear.scale.set(0.38, 1.15, 0.65);
      ear.rotation.z = side * -0.15;
      head.add(ear);
    });

    const hairGroup = new THREE.Group();
    hairGroup.position.y = 0.155;
    head.add(hairGroup);

    const hairCrownGeo = new THREE.SphereGeometry(0.184, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.66);
    hairCrownGeo.scale(1.03, 1.06, 1.06);
    const hairCrown = new THREE.Mesh(hairCrownGeo, hairMat);
    hairCrown.position.set(0, 0.012, -0.015);
    hairCrown.rotation.x = -0.28;
    this.art.addOutline(hairCrown, 1.022);
    hairGroup.add(hairCrown);

    const bangConfigs = [
      { ang: -0.46, len: 0.145, w: 0.032, tiltX: 0.16, dark: true },
      { ang: -0.26, len: 0.132, w: 0.034, tiltX: 0.12, dark: false },
      { ang: -0.08, len: 0.118, w: 0.028, tiltX: 0.10, dark: false },
      { ang: 0.09,  len: 0.122, w: 0.030, tiltX: 0.10, dark: true },
      { ang: 0.27,  len: 0.136, w: 0.034, tiltX: 0.13, dark: false },
      { ang: 0.47,  len: 0.148, w: 0.032, tiltX: 0.16, dark: true }
    ];
    bangConfigs.forEach((b) => {
      const strand = this.createOrganicLimb(
        [
          [0.002, -b.len],
          [b.w * 0.72, -b.len * 0.45],
          [b.w, 0.0]
        ],
        b.dark ? hairShadeMat : hairMat,
        1.15,
        0.42,
        10
      );
      strand.position.set(Math.sin(b.ang) * 0.162, 0.125, Math.cos(b.ang) * 0.168);
      strand.rotation.x = -b.tiltX;
      strand.rotation.z = -b.ang * 0.35;
      hairGroup.add(strand);
    });

    const buildSideLock = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.155, 0.06, 0.055);
      hairGroup.add(pivot);

      const lockMesh = this.createOrganicLimb(
        [
          [0.003, -0.34],
          [0.022, -0.22],
          [0.032, -0.10],
          [0.028, 0.0]
        ],
        hairMat,
        0.95,
        0.55,
        12
      );
      lockMesh.rotation.z = side * 0.08;
      lockMesh.rotation.x = -0.08;
      pivot.add(lockMesh);
      return pivot;
    };
    this.joints.sideLockLeft = buildSideLock(-1);
    this.joints.sideLockRight = buildSideLock(1);

    // ضفيرة ماكيما الخلفية الديناميكية (8 مفاصل)
    const braidRoot = new THREE.Group();
    braidRoot.position.set(0, -0.04, -0.175);
    hairGroup.add(braidRoot);
    this.joints.braidRoot = braidRoot;

    const hairBand = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 8, 18), tieMat);
    hairBand.rotation.x = Math.PI / 2;
    braidRoot.add(hairBand);

    let parentJoint = braidRoot;
    this.braidSegments = [];
    const segmentCount = 8;
    for (let s = 0; s < segmentCount; s++) {
      const segPivot = new THREE.Group();
      segPivot.position.y = s === 0 ? -0.02 : -0.082;
      parentJoint.add(segPivot);

      const t = s / (segmentCount - 1);
      const radius = THREE.MathUtils.lerp(0.042, 0.014, t);
      const segGeo = new THREE.OctahedronGeometry(radius, 1);
      segGeo.scale(1.15, 1.45, 0.85);
      const segMesh = new THREE.Mesh(segGeo, s % 2 === 0 ? hairMat : hairShadeMat);
      segMesh.position.y = -0.04;
      segMesh.rotation.y = s * 0.55;
      this.art.addOutline(segMesh, 1.03);
      segPivot.add(segMesh);

      this.braidSegments.push(segPivot);
      parentJoint = segPivot;
    }

    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.168, 0.345, 0);
      spine.add(shoulder);

      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 14), shirtMat);
      shoulder.add(shoulderCap);

      const upperArm = this.createOrganicLimb(
        [
          [0.036, -0.24],
          [0.042, -0.12],
          [0.046, 0.0]
        ],
        shirtMat,
        1.0,
        1.0,
        16
      );
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.y = -0.24;
      shoulder.add(elbow);

      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), shirtMat);
      elbow.add(elbowJoint);

      const forearm = this.createOrganicLimb(
        [
          [0.026, -0.23],
          [0.032, -0.11],
          [0.036, 0.0]
        ],
        shirtMat,
        1.0,
        1.0,
        16
      );
      elbow.add(forearm);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.030, 0.042, 16), shirtMat);
      cuff.position.y = -0.21;
      this.art.addOutline(cuff, 1.03);
      elbow.add(cuff);

      const hand = new THREE.Group();
      hand.position.y = -0.245;
      elbow.add(hand);

      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), skinMat);
      palm.scale.set(0.85, 1.15, 0.72);
      this.art.addOutline(palm, 1.03);
      hand.add(palm);

      return { shoulder, elbow, hand };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);
    this.joints.leftShoulder = leftArm.shoulder;
    this.joints.leftElbow = leftArm.elbow;
    this.joints.leftHand = leftArm.hand;
    this.joints.rightShoulder = rightArm.shoulder;
    this.joints.rightElbow = rightArm.elbow;
    this.joints.rightHand = rightArm.hand;

    // السيف القرمزي
    const swordGroup = new THREE.Group();
    swordGroup.rotation.x = Math.PI / 2;
    rightArm.hand.add(swordGroup);
    this.joints.sword = swordGroup;

    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.25, 12), tieMat);
    swordGroup.add(hilt);

    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.013, 18), silverMat);
    guard.position.y = 0.125;
    swordGroup.add(guard);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.011, 1.02, 0.032), bladeMat);
    blade.position.y = 0.64;
    swordGroup.add(blade);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.11, 4), bladeMat);
    tip.position.y = 1.20;
    tip.scale.set(0.34, 1, 1);
    swordGroup.add(tip);

    this.swordTipMarker = new THREE.Object3D();
    this.swordTipMarker.position.set(0, 1.19, 0);
    swordGroup.add(this.swordTipMarker);

    this.swordBaseMarker = new THREE.Object3D();
    this.swordBaseMarker.position.set(0, 0.16, 0);
    swordGroup.add(this.swordBaseMarker);

    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.088, -0.04, 0);
      hips.add(hip);

      const hipSocket = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), slacksMat);
      hip.add(hipSocket);

      const thigh = this.createOrganicLimb(
        [
          [0.048, -0.44],
          [0.058, -0.22],
          [0.069, 0.0]
        ],
        slacksMat,
        1.02,
        1.04,
        18
      );
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.44;
      hip.add(knee);

      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 12), slacksMat);
      knee.add(kneeCap);

      const shin = this.createOrganicLimb(
        [
          [0.034, -0.44],
          [0.044, -0.22],
          [0.048, 0.0]
        ],
        slacksMat,
        0.98,
        1.02,
        18
      );
      knee.add(shin);

      const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.025, 0.05, 14), skinMat);
      ankle.position.y = -0.46;
      knee.add(ankle);

      const shoeBody = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.048, 0.185), shoeMat);
      shoeBody.position.set(0, -0.50, 0.042);
      this.art.addOutline(shoeBody, 1.03);
      knee.add(shoeBody);

      const heel = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.042, 0.042), shoeMat);
      heel.position.set(0, -0.535, -0.028);
      knee.add(heel);

      const redSole = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.012, 0.188), crimsonMat);
      redSole.position.set(0, -0.524, 0.042);
      knee.add(redSole);

      return { hip, knee };
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);
    this.joints.leftHip = leftLeg.hip;
    this.joints.leftKnee = leftLeg.knee;
    this.joints.rightHip = rightLeg.hip;
    this.joints.rightKnee = rightLeg.knee;

    this.proceduralRoot = hips;
  }

  toggleCoat() {
    if (!this.joints.coat) return false;
    this.joints.coat.visible = !this.joints.coat.visible;
    return this.joints.coat.visible;
  }

  // [جاهز للمستقبل] تغيير توهج السيف عند تفعيل التحولات أو التعزيزات
  setSwordGlow(colorHex = 0xdc2626, intensity = 0.45) {
    if (!this.materials.bladeMat) return;
    this.materials.bladeMat.emissive.setHex(colorHex);
    this.materials.bladeMat.emissiveIntensity = intensity;
  }

  // استيراد مجسم أنمي خارجي بصيغة GLB مع محاذاة الأرضية تلقائياً
  loadCustomGLB(file, onSuccess = null, onError = null) {
    const url = URL.createObjectURL(file);
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        if (this.customModel) this.root.remove(this.customModel);
        this.proceduralRoot.visible = false;
        this.customModel = gltf.scene;

        // [ANTI-GLITCH] توحيد الحجم ومحاذاة أسفل القدمين على y = 0 لمنع الغوص في الأرض
        const box = new THREE.Box3().setFromObject(this.customModel);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = size.y > 0 ? 1.82 / size.y : 1;
        this.customModel.scale.setScalar(scale);

        const scaledBox = new THREE.Box3().setFromObject(this.customModel);
        this.customModel.position.y -= scaledBox.min.y;

        this.root.add(this.customModel);
        this.isCustomGLB = true;

        if (gltf.animations && gltf.animations.length > 0) {
          this.customMixer = new THREE.AnimationMixer(this.customModel);
          this.customActions = {};
          gltf.animations.forEach((clip) => {
            this.customActions[clip.name.toLowerCase()] = this.customMixer.clipAction(clip);
          });
          const firstAction = Object.values(this.customActions)[0];
          if (firstAction) firstAction.play();
        }
        URL.revokeObjectURL(url);
        if (onSuccess) onSuccess(gltf);
      },
      undefined,
      (err) => {
        URL.revokeObjectURL(url);
        console.error('خطأ في تحميل ملف GLB:', err);
        if (onError) onError(err);
      }
    );
  }

  updateAnimation(dt, time, state, moveSpeedRatio, comboStep, attackProgress, verticalVel, isDoubleJumping) {
    if (this.isCustomGLB) {
      if (this.customMixer) this.customMixer.update(dt);
      return;
    }

    const j = this.joints;
    const lerpRate = 1 - Math.exp(-15 * dt);

    // إخفاء السيف مؤقتاً عند استخدام وضعيات اليدين (بانغ / السحق السماوي)
    j.sword.visible = (state !== 'BANG' && state !== 'CRUSH');

    const target = {
      hipsY: 1.04,
      hipsRotY: 0,
      hipsRotZ: 0,
      spineX: -0.02,
      spineY: 0,
      headX: 0.02,
      lShoulderX: 0.06,
      lShoulderZ: -0.14,
      lElbowX: -0.18,
      rShoulderX: 0.12,
      rShoulderZ: 0.18,
      rElbowX: -0.38,
      swordRotX: Math.PI / 2,
      lHipX: 0,
      lKneeX: 0,
      rHipX: 0,
      rKneeX: 0,
      rootPitch: 0
    };

    if (state === 'IDLE') {
      const breath = Math.sin(time * 2.2);
      target.hipsY = 1.04 + breath * 0.008;
      target.hipsRotZ = Math.sin(time * 1.1) * 0.025;
      target.spineX = -0.02 + breath * 0.015;
      target.lShoulderZ = -0.14 - breath * 0.02;
      target.rShoulderZ = 0.18 + breath * 0.02;
      target.rElbowX = -0.38 + breath * 0.03;
      target.headX = 0.02 - breath * 0.015;
    } else if (state === 'WALK') {
      const cycle = time * 6.8;
      const s = Math.sin(cycle);
      const c = Math.cos(cycle);
      target.hipsY = 1.035 + Math.abs(c) * 0.02;
      target.hipsRotY = s * 0.08;
      target.hipsRotZ = c * 0.035;
      target.spineX = 0.04;
      target.spineY = -s * 0.06;
      target.lHipX = s * 0.48;
      target.lKneeX = Math.max(0, -c) * 0.58;
      target.rHipX = -s * 0.48;
      target.rKneeX = Math.max(0, c) * 0.58;
      target.lShoulderX = -s * 0.34;
      target.lElbowX = -0.25;
      target.rShoulderX = s * 0.22 + 0.08;
      target.rElbowX = -0.44;
    } else if (state === 'RUN') {
      const cycle = time * 12.8;
      const s = Math.sin(cycle);
      const c = Math.cos(cycle);
      target.hipsY = 1.02 + Math.abs(c) * 0.05;
      target.hipsRotY = s * 0.13;
      target.spineX = 0.22;
      target.spineY = -s * 0.13;
      target.headX = -0.15;
      target.lHipX = s * 0.90;
      target.lKneeX = Math.max(0, -c) * 1.18;
      target.rHipX = -s * 0.90;
      target.rKneeX = Math.max(0, c) * 1.18;
      target.lShoulderX = -s * 0.78;
      target.lElbowX = -1.05;
      target.rShoulderX = 0.42 + s * 0.22;
      target.rShoulderZ = 0.32;
      target.rElbowX = -0.52;
    } else if (state === 'JUMP') {
      if (isDoubleJumping) {
        target.rootPitch = (time * 16) % (Math.PI * 2);
        target.lHipX = -0.78;
        target.lKneeX = 1.2;
        target.rHipX = -0.78;
        target.rKneeX = 1.2;
        target.lShoulderX = -1.1;
        target.rShoulderX = -1.1;
      } else if (verticalVel > 0) {
        target.spineX = -0.06;
        target.lHipX = -0.58;
        target.lKneeX = 0.95;
        target.rHipX = 0.22;
        target.rKneeX = 0.32;
        target.lShoulderZ = -0.55;
        target.rShoulderZ = 0.55;
      } else {
        target.spineX = 0.10;
        target.lHipX = -0.22;
        target.lKneeX = 0.40;
        target.rHipX = -0.12;
        target.rKneeX = 0.26;
        target.lShoulderZ = -0.82;
        target.rShoulderZ = 0.82;
      }
    } else if (state === 'DASH') {
      target.spineX = 0.44;
      target.headX = -0.32;
      target.lHipX = -0.50;
      target.lKneeX = 0.78;
      target.rHipX = 0.60;
      target.rKneeX = 0.32;
      target.lShoulderX = 0.70;
      target.lShoulderZ = -0.30;
      target.rShoulderX = 0.80;
      target.rShoulderZ = 0.38;
    } else if (state === 'BANG') {
      // وضعية (بانغ!): مدّ الذراع اليمنى للأمام بتصويب دقيق وارتداد خفيف
      target.spineX = -0.14;
      target.spineY = -0.18;
      target.headX = 0.08;
      target.rShoulderX = -1.55;
      target.rShoulderZ = 0.05;
      target.rElbowX = -0.08;
      target.lShoulderX = 0.15;
      target.lShoulderZ = -0.18;
      target.lElbowX = -0.35;
      target.rHipX = -0.22;
      target.lHipX = 0.22;
    } else if (state === 'CHAINS') {
      // وضعية (سلاسل السيطرة): بسط الذراعين بهيبة للسيطرة على المحيط
      target.spineX = -0.12;
      target.headX = -0.08;
      target.lShoulderX = -0.55;
      target.lShoulderZ = -0.95;
      target.lElbowX = -0.25;
      target.rShoulderX = -0.55;
      target.rShoulderZ = 0.95;
      target.rElbowX = -0.25;
    } else if (state === 'CRUSH') {
      // وضعية (السحق السماوي): رفع اليدين معاً بوضعية الطقوس
      target.spineX = -0.10;
      target.headX = -0.15;
      target.lShoulderX = -1.45;
      target.lShoulderZ = 0.35;
      target.lElbowX = -1.15;
      target.rShoulderX = -1.45;
      target.rShoulderZ = -0.35;
      target.rElbowX = -1.15;
    } else if (state === 'ATTACK') {
      const swing = 1 - Math.pow(1 - attackProgress, 3);
      if (comboStep === 1) {
        const sweep = THREE.MathUtils.lerp(-1.2, 1.35, swing);
        target.hipsRotY = sweep * 0.55;
        target.spineY = sweep * 0.65;
        target.spineX = 0.16;
        target.rShoulderX = -1.1;
        target.rShoulderZ = THREE.MathUtils.lerp(1.05, -0.75, swing);
        target.rElbowX = -0.22;
        target.swordRotX = Math.PI * 0.62;
        target.lShoulderX = 0.52;
        target.rHipX = -0.42;
        target.lHipX = 0.38;
      } else if (comboStep === 2) {
        const sweep = THREE.MathUtils.lerp(1.2, -1.25, swing);
        target.hipsRotY = sweep * 0.5;
        target.spineY = sweep * 0.6;
        target.spineX = -0.10;
        target.rShoulderX = THREE.MathUtils.lerp(0.45, -1.82, swing);
        target.rShoulderZ = THREE.MathUtils.lerp(-0.48, 0.72, swing);
        target.rElbowX = -0.18;
        target.swordRotX = Math.PI * 0.45;
        target.lHipX = -0.46;
        target.rHipX = 0.42;
      } else {
        target.hipsRotY = swing * Math.PI * 2;
        target.spineX = 0.22;
        target.rShoulderX = -1.32;
        target.rShoulderZ = 0.90;
        target.rElbowX = -0.14;
        target.swordRotX = Math.PI * 0.52;
        target.lHipX = -0.42;
        target.rHipX = 0.42;
      }
    }

    j.hips.position.y = THREE.MathUtils.lerp(j.hips.position.y, target.hipsY, lerpRate);
    j.hips.rotation.y = THREE.MathUtils.lerp(j.hips.rotation.y, target.hipsRotY, lerpRate);
    j.hips.rotation.z = THREE.MathUtils.lerp(j.hips.rotation.z, target.hipsRotZ, lerpRate);
    j.hips.rotation.x = THREE.MathUtils.lerp(j.hips.rotation.x, target.rootPitch, lerpRate * 1.4);

    j.spine.rotation.x = THREE.MathUtils.lerp(j.spine.rotation.x, target.spineX, lerpRate);
    j.spine.rotation.y = THREE.MathUtils.lerp(j.spine.rotation.y, target.spineY, lerpRate);
    j.head.rotation.x = THREE.MathUtils.lerp(j.head.rotation.x, target.headX, lerpRate);

    j.leftShoulder.rotation.x = THREE.MathUtils.lerp(j.leftShoulder.rotation.x, target.lShoulderX, lerpRate * 1.3);
    j.leftShoulder.rotation.z = THREE.MathUtils.lerp(j.leftShoulder.rotation.z, target.lShoulderZ, lerpRate * 1.3);
    j.leftElbow.rotation.x = THREE.MathUtils.lerp(j.leftElbow.rotation.x, target.lElbowX, lerpRate * 1.3);

    j.rightShoulder.rotation.x = THREE.MathUtils.lerp(j.rightShoulder.rotation.x, target.rShoulderX, lerpRate * 1.3);
    j.rightShoulder.rotation.z = THREE.MathUtils.lerp(j.rightShoulder.rotation.z, target.rShoulderZ, lerpRate * 1.3);
    j.rightElbow.rotation.x = THREE.MathUtils.lerp(j.rightElbow.rotation.x, target.rElbowX, lerpRate * 1.3);
    j.sword.rotation.x = THREE.MathUtils.lerp(j.sword.rotation.x, target.swordRotX, lerpRate * 1.4);

    j.leftHip.rotation.x = THREE.MathUtils.lerp(j.leftHip.rotation.x, target.lHipX, lerpRate);
    j.leftKnee.rotation.x = THREE.MathUtils.lerp(j.leftKnee.rotation.x, target.lKneeX, lerpRate);
    j.rightHip.rotation.x = THREE.MathUtils.lerp(j.rightHip.rotation.x, target.rHipX, lerpRate);
    j.rightKnee.rotation.x = THREE.MathUtils.lerp(j.rightKnee.rotation.x, target.rKneeX, lerpRate);

    // فيزياء ربطة العنق والخصل الجانبية والضفيرة الخلفية
    const wind = Math.sin(time * 3.2) * 0.04;
    const speedDrag = moveSpeedRatio * 0.42 + (state === 'DASH' ? 0.65 : 0);
    const airDrag = THREE.MathUtils.clamp(-verticalVel * 0.045, -0.35, 0.42);

    j.tie.rotation.x = THREE.MathUtils.lerp(
      j.tie.rotation.x,
      -0.05 - speedDrag * 0.45 - Math.max(0, airDrag) * 0.5 + Math.sin(time * 5) * 0.03,
      lerpRate * 0.8
    );

    j.sideLockLeft.rotation.x = THREE.MathUtils.lerp(j.sideLockLeft.rotation.x, speedDrag * 0.55 + wind, lerpRate * 0.7);
    j.sideLockRight.rotation.x = THREE.MathUtils.lerp(j.sideLockRight.rotation.x, speedDrag * 0.55 - wind, lerpRate * 0.7);

    const baseBraidPitch = 0.08 + speedDrag * 0.85 + airDrag * 0.65;
    j.braidRoot.rotation.x = THREE.MathUtils.lerp(j.braidRoot.rotation.x, baseBraidPitch, lerpRate * 0.65);
    j.braidRoot.rotation.z = THREE.MathUtils.lerp(
      j.braidRoot.rotation.z,
      Math.sin(time * 4.2) * (0.04 + moveSpeedRatio * 0.14),
      lerpRate * 0.65
    );

    for (let i = 0; i < this.braidSegments.length; i++) {
      const seg = this.braidSegments[i];
      const wave = Math.sin(time * 5.5 - i * 0.55) * (0.035 + moveSpeedRatio * 0.07);
      const dragPerSeg = (speedDrag * 0.12) * (1 - i / this.braidSegments.length);
      seg.rotation.x = THREE.MathUtils.lerp(seg.rotation.x, dragPerSeg + wave * 0.4, lerpRate * 0.6);
      seg.rotation.z = THREE.MathUtils.lerp(seg.rotation.z, wave, lerpRate * 0.6);
    }
  }

  // [ANTI-GLITCH] تحديث مصفوفة المجسم قبل قراءة إحداثيات السيف لضمان دقة الإصابة 100%
  getSwordWorldSegment() {
    this.root.updateWorldMatrix(true, false);
    const base = new THREE.Vector3();
    const tip = new THREE.Vector3();
    this.swordBaseMarker.getWorldPosition(base);
    this.swordTipMarker.getWorldPosition(tip);
    return { base, tip };
  }
}
