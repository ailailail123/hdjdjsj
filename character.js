// ============================================================================
// character.js — النحت ثلاثي الأبعاد الدقيق لشخصية ماكيما (Makima)
//               ملامح الوجه، العيون الحلقية، الضفيرة، تناسق الجسم، والمعطف الطويل
// ============================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ============================================================================
// 1. أداة النحت الهندسي متعدد المقاطع (Anatomical Parametric Loft Builder)
// ============================================================================
function buildLoftedAnatomicalMesh(slices, radialSegs, material, options = {}) {
  const {
    capTop = true,
    capBottom = true,
    uvScaleU = 1,
    uvScaleV = 1
  } = options;

  const ringCount = slices.length;
  const cols = radialSegs + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  const yMin = slices[0].y;
  const yMax = slices[ringCount - 1].y;
  const ySpan = Math.max(0.0001, yMax - yMin);

  for (let i = 0; i < ringCount; i++) {
    const s = slices[i];
    const vNorm = ((s.y - yMin) / ySpan) * uvScaleV;
    const offX = s.offsetX || 0;
    const offZ = s.offsetZ || 0;
    const frontBias = s.frontBias || 0;
    const backBias = s.backBias || 0;
    const sq = s.squareness || 0;

    for (let j = 0; j <= radialSegs; j++) {
      const uNorm = j / radialSegs;
      const theta = uNorm * Math.PI * 2;
      let sinT = Math.sin(theta);
      let cosT = Math.cos(theta);

      // تنعيم المقطع بين الدائري والمفصّل للملابس
      if (sq > 0) {
        const p = 1 - sq * 0.42;
        sinT = Math.sign(sinT) * Math.pow(Math.abs(sinT), p);
        cosT = Math.sign(cosT) * Math.pow(Math.abs(cosT), p);
      }

      // عدم تماثل أمامي/خلفي واقعي (بروز الصدر والركبة أماماً، وانحناء الظهر والأرداف خلفاً)
      let zScale = s.rz;
      if (cosT > 0 && frontBias !== 0) {
        zScale *= 1 + frontBias * Math.pow(cosT, 1.35);
      } else if (cosT < 0 && backBias !== 0) {
        zScale *= 1 + backBias * Math.pow(-cosT, 1.35);
      }

      const x = offX + sinT * s.rx;
      const z = offZ + cosT * zScale;

      positions.push(x, s.y, z);
      uvs.push(uNorm * uvScaleU, vNorm);
    }
  }

  for (let i = 0; i < ringCount - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = i * cols + (j + 1);
      const c = (i + 1) * cols + (j + 1);
      const d = (i + 1) * cols + j;
      indices.push(a, b, c, a, c, d);
    }
  }

  if (capBottom) {
    const s0 = slices[0];
    const bottomCenterIdx = positions.length / 3;
    positions.push(s0.offsetX || 0, s0.y, s0.offsetZ || 0);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(bottomCenterIdx, j + 1, j);
    }
  }

  if (capTop) {
    const sTop = slices[ringCount - 1];
    const topCenterIdx = positions.length / 3;
    const baseRow = (ringCount - 1) * cols;
    positions.push(sTop.offsetX || 0, sTop.y, sTop.offsetZ || 0);
    uvs.push(0.5, 1);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(topCenterIdx, baseRow + j, baseRow + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ============================================================================
// 2. مصنع الخامات الفنية ورسم ملامح ماكيما بدقة الأنمي (AnimeArtFactory)
// ============================================================================
export class AnimeArtFactory {
  constructor() {
    // تدرج تظليل أنمي ناعم (Cel-Shading Soft Gradient)
    const colors = new Uint8Array([
      148, 142, 156, 255,
      192, 188, 200, 255,
      228, 225, 234, 255,
      248, 246, 252, 255,
      255, 255, 255, 255
    ]);
    this.gradientMap = new THREE.DataTexture(colors, 5, 1, THREE.RGBAFormat);
    this.gradientMap.minFilter = THREE.LinearFilter;
    this.gradientMap.magFilter = THREE.LinearFilter;
    this.gradientMap.needsUpdate = true;

    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0x1b1015,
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

  addOutline(mesh, scale = 1.018) {
    if (!mesh || !mesh.geometry) return;
    const outline = new THREE.Mesh(mesh.geometry, this.outlineMat);
    outline.scale.setScalar(scale);
    outline.renderOrder = -1;
    mesh.add(outline);
  }

  // خامة القميص الأبيض الرسمي بأزرار وثنيات القماش
  createShirtTexture() {
    const w = 512;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);

    // تظليل ناعم عند الخصر وتحت الصدر
    const shadeGrad = ctx.createLinearGradient(0, 0, 0, h);
    shadeGrad.addColorStop(0, 'rgba(226, 232, 240, 0.35)');
    shadeGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
    shadeGrad.addColorStop(1, 'rgba(203, 213, 225, 0.55)');
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(0, 0, w, h);

    // شريط الأزرار المركزي في منتصف الصدر (u = 0.0 / 1.0 حيث theta = 0 هو الأمام +Z)
    const drawPlacket = (cx) => {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(cx - 10, 0, 20, h);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 10, 0, 20, h);

      // أزرار القميص اللؤلؤية
      for (let by = 45; by < h - 30; by += 72) {
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(cx, by + 2, 5.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, by, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawPlacket(0);
    drawPlacket(w);

    // خطوط طيّات القماش الخفيفة تحت الصدر والخصر
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2.5;
    [42, 470].forEach((fx) => {
      ctx.beginPath();
      ctx.moveTo(fx, h * 0.42);
      ctx.quadraticCurveTo(fx + (fx < 256 ? 12 : -12), h * 0.68, fx, h * 0.92);
      ctx.stroke();
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  }

  // خامة البنطال الرسمي الأسود مع خطوط الكيّ والجيوب
  createSlacksTexture() {
    const w = 512;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#171920';
    ctx.fillRect(0, 0, w, h);

    // نسيج قماش بدلة رسمية ناعم
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }

    // خط الكيّ الأمامي والخلفي (Center Crease)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 3;
    [0, w * 0.5, w].forEach((cx) => {
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, h);
      ctx.stroke();
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  }

  // رسم ملامح وجه ماكيما بدقة الأنمي الكاملة (1024x1024)
  createMakimaFaceTexture() {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // 1. لون بشرة ماكيما الصافية الدافئة
    ctx.fillStyle = '#ffece3';
    ctx.fillRect(0, 0, size, size);

    // تظليل محيط الوجه والذقن والرقبة بنعومة أنمي
    const faceGrad = ctx.createRadialGradient(512, 495, 130, 512, 512, 500);
    faceGrad.addColorStop(0, 'rgba(255, 242, 236, 0)');
    faceGrad.addColorStop(0.65, 'rgba(246, 206, 194, 0.28)');
    faceGrad.addColorStop(1, 'rgba(225, 174, 162, 0.62)');
    ctx.fillStyle = faceGrad;
    ctx.fillRect(0, 0, size, size);

    // حمرة خفيفة وهادئة على الوجنتين
    [388, 636].forEach((bx) => {
      const blush = ctx.createRadialGradient(bx, 578, 4, bx, 578, 56);
      blush.addColorStop(0, 'rgba(244, 114, 128, 0.24)');
      blush.addColorStop(1, 'rgba(244, 114, 128, 0)');
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.arc(bx, 578, 56, 0, Math.PI * 2);
      ctx.fill();
    });

    // 2. رسم عيني ماكيما الأيقونيتين (عيون ذهبية بحلقات قرمزية متداخلة ونظرة ثاقبة هادئة)
    const drawMakimaEye = (cx, cy, isRightSide) => {
      ctx.save();
      ctx.translate(cx, cy);
      const dir = isRightSide ? -1 : 1;

      // ظل الجفن العلوي الناعم
      ctx.fillStyle = 'rgba(168, 92, 96, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, -14, 52, 22, dir * -0.05, Math.PI, Math.PI * 2);
      ctx.fill();

      // بياض العين (Sclera) بشكل لوزي أنمي متزن
      ctx.beginPath();
      ctx.moveTo(-48, 4);
      ctx.bezierCurveTo(-34, -27, 32, -29, 48, 1);
      ctx.bezierCurveTo(32, 26, -30, 26, -48, 4);
      ctx.closePath();

      const scleraGrad = ctx.createLinearGradient(0, -26, 0, 26);
      scleraGrad.addColorStop(0, '#cbd5e1');
      scleraGrad.addColorStop(0.28, '#ffffff');
      scleraGrad.addColorStop(1, '#f8fafc');
      ctx.fillStyle = scleraGrad;
      ctx.fill();

      // قص الرسم داخل حدود العين
      ctx.save();
      ctx.clip();

      // القزحية الذهبية المتوهجة (Golden-Amber Iris)
      const irisR = 25.5;
      const irisGrad = ctx.createRadialGradient(0, -2, 3, 0, 0, irisR);
      irisGrad.addColorStop(0, '#fef08a');
      irisGrad.addColorStop(0.42, '#facc15');
      irisGrad.addColorStop(0.82, '#eab308');
      irisGrad.addColorStop(1, '#9a3412');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.arc(0, 1, irisR, 0, Math.PI * 2);
      ctx.fill();

      // الحلقات القرمزية المتداخلة الأيقونية لماكيما (Concentric Devil Rings)
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 2.3;
      [8.5, 15.2, 21.8].forEach((r) => {
        ctx.beginPath();
        ctx.arc(0, 1, r, 0, Math.PI * 2);
        ctx.stroke();
      });

      // حدقة العين الداكنة الدقيقة
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.arc(0, 1, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // انعكاس الضوء الأبيض الحاد في العين (Anime Catchlights)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.beginPath();
      ctx.ellipse(dir * -9, -8, 6.8, 5.0, -0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(dir * 8, 8, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // خط الرموش العلوي المحدد بدقة (Eyelash Line)
      ctx.strokeStyle = '#221216';
      ctx.lineWidth = 6.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-49, 5);
      ctx.bezierCurveTo(-33, -28, 32, -30, 50, 0);
      ctx.stroke();

      // رمش جانبي خارجي أنيق
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(dir * -46, 3);
      ctx.lineTo(dir * -55, -5);
      ctx.stroke();

      // خط الجفن السفلي الخفيف
      ctx.strokeStyle = 'rgba(92, 43, 48, 0.65)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-32, 16);
      ctx.quadraticCurveTo(0, 24, 34, 15);
      ctx.stroke();

      // ثنية الجفن المزدوج (Double Eyelid Crease)
      ctx.strokeStyle = 'rgba(136, 68, 72, 0.58)';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(-36, -18);
      ctx.quadraticCurveTo(0, -33, 38, -20);
      ctx.stroke();

      // حاجب ماكيما الرفيع والهادئ بلون شعرها
      ctx.strokeStyle = '#8f3934';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(-42, -39);
      ctx.quadraticCurveTo(2, -49, 44, -37);
      ctx.stroke();

      ctx.restore();
    };

    // موضع العينين متطابق 100% مع الـ UV الأمامي للرأس
    drawMakimaEye(418, 500, false);
    drawMakimaEye(606, 500, true);

    // 3. الأنف الأنمي الدقيق (ظل جانبي ناعم ونقطة إضاءة)
    ctx.fillStyle = 'rgba(196, 128, 122, 0.45)';
    ctx.beginPath();
    ctx.moveTo(508, 578);
    ctx.lineTo(503, 622);
    ctx.lineTo(511, 626);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(515, 616, 2.5, 6.5, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // 4. ابتسامة ماكيما الهادئة والغامضة (Calm Enigmatic Smile)
    // ظل الشفة السفلية الناعم
    const lipGlow = ctx.createRadialGradient(512, 704, 2, 512, 704, 28);
    lipGlow.addColorStop(0, 'rgba(225, 112, 124, 0.34)');
    lipGlow.addColorStop(1, 'rgba(225, 112, 124, 0)');
    ctx.fillStyle = lipGlow;
    ctx.beginPath();
    ctx.ellipse(512, 704, 28, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // خط الفم المرسوم بدقة
    ctx.strokeStyle = '#883842';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(484, 692);
    ctx.quadraticCurveTo(512, 704, 540, 692);
    ctx.stroke();

    // زوايا الفم الدقيقة
    ctx.fillStyle = '#6b2730';
    ctx.beginPath();
    ctx.arc(484, 692, 2.2, 0, Math.PI * 2);
    ctx.arc(540, 692, 2.2, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
}

// ============================================================================
// 3. مجسم شخصية ماكيما الكامل (MakimaCharacter)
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
    this.coatSkirtPanels = [];
    this.customMixer = null;
    this.customActions = {};
    this.isCustomGLB = false;

    this.buildSculptedMakima();
  }

  // نحت هندسة الرأس الأنثوي بنمط الأنمي مع V-Line Jaw وتجاويف عين بارزة وإسقاط UV أمامي مثالي
  createSculptedAnimeHeadGeo() {
    const rx = 0.148;
    const ry = 0.168;
    const rz = 0.156;
    const geo = new THREE.SphereGeometry(1, 64, 48);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;

    for (let i = 0; i < pos.count; i++) {
      let nx = pos.getX(i);
      let ny = pos.getY(i);
      let nz = pos.getZ(i);

      let x = nx * rx;
      let y = ny * ry;
      let z = nz * rz;

      if (ny > 0) {
        // استدارة الجمجمة العلوية مع تضييق طفيف عند الصدغين
        const templeTaper = 1.0 - 0.04 * Math.sin(ny * Math.PI);
        x *= templeTaper;
        z *= 1.03;
      } else {
        // نحت الفك السفلي والذقن على شكل V-Line أنمي رشيق
        const t = Math.min(1, -ny);
        const jawTaper = 1.0 - 0.44 * Math.pow(t, 1.32);
        x *= jawTaper;

        if (z > 0) {
          // تسطيح خفيف لمنطقة العينين والوجنتين وبروز الأنف والذقن
          z *= 1.0 - 0.11 * Math.pow(t, 1.4);

          // بروز الأنف الدقيق في المنتصف (y ~ -0.038)
          const noseDistX = Math.abs(x) / 0.022;
          const noseDistY = Math.abs(y + 0.036) / 0.026;
          if (noseDistX < 1 && noseDistY < 1) {
            const noseFactor = (1 - noseDistX * noseDistX) * (1 - noseDistY * noseDistY);
            z += 0.015 * noseFactor;
          }

          // الذقن الأنثوي الدقيق في الأسفل
          if (t > 0.62) {
            const chinT = (t - 0.62) / 0.38;
            const centerMask = Math.max(0, 1 - Math.abs(x) / 0.055);
            z += 0.012 * chinT * centerMask;
            y -= 0.012 * chinT;
          }
        } else {
          // انحناء مؤخرة الرأس والرقبة
          z *= 1.0 - 0.24 * Math.pow(t, 1.15);
        }
      }

      pos.setXYZ(i, x, y, z);

      // إسقاط UV أمامي معاير بدقة لتطابق العينين والأنف والفم 100%
      const angle = Math.atan2(x, z);
      const u = 0.5 + (angle / (Math.PI * 0.85)) * 0.5;
      const v = 0.50 + (y / (ry * 2.04)) * 0.92;
      uv.setXY(i, THREE.MathUtils.clamp(u, 0.01, 0.99), THREE.MathUtils.clamp(v, 0.01, 0.99));
    }

    geo.computeVertexNormals();
    return geo;
  }

  buildSculptedMakima() {
    // الخامات الأساسية للشخصية
    const skinMat = this.art.createToon(0xffece3);
    const hairMainMat = this.art.createToon(0xc8554e);
    const hairDeepMat = this.art.createToon(0x9e3b35);
    const hairHighlightMat = this.art.createToon(0xdc6e66);

    const shirtMat = this.art.createToon(0xffffff, {
      map: this.art.createShirtTexture()
    });
    const slacksMat = this.art.createToon(0x1b1e28, {
      map: this.art.createSlacksTexture()
    });
    const tieMat = this.art.createToon(0x111217);
    const coatMat = this.art.createToon(0x1c1f28);
    const coatLiningMat = this.art.createToon(0x2a2e3b);
    const shoeMat = this.art.createToon(0x0d0e13);
    const crimsonSoleMat = this.art.createToon(0x881337);

    const silverMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.88,
      roughness: 0.18
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.85,
      roughness: 0.22
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xfff1f2,
      emissive: 0xdc2626,
      emissiveIntensity: 0.55,
      metalness: 0.9,
      roughness: 0.14
    });

    this.materials = { skinMat, hairMainMat, shirtMat, slacksMat, coatMat, bladeMat };

    // ========================================================================
    // 1. الحوض والخصر العالي (High-Waisted Tailored Slacks & Pelvis)
    // ========================================================================
    const hips = new THREE.Group();
    hips.position.y = 1.03;
    this.root.add(hips);
    this.joints.hips = hips;

    // نحت الحوض والأرداف بتناسب أنمي أنثوي واقعي
    const pelvisMesh = buildLoftedAnatomicalMesh(
      [
        { y: -0.13, rx: 0.148, rz: 0.108, backBias: 0.24, frontBias: 0.04, squareness: 0.15 },
        { y: -0.06, rx: 0.162, rz: 0.118, backBias: 0.28, frontBias: 0.05, squareness: 0.15 },
        { y:  0.01, rx: 0.154, rz: 0.112, backBias: 0.20, frontBias: 0.04, squareness: 0.15 },
        { y:  0.07, rx: 0.132, rz: 0.096, backBias: 0.10, frontBias: 0.02, squareness: 0.12 },
        { y:  0.12, rx: 0.112, rz: 0.084, backBias: 0.05, frontBias: 0.02, squareness: 0.10 }
      ],
      28,
      slacksMat
    );
    this.art.addOutline(pelvisMesh, 1.018);
    hips.add(pelvisMesh);

    // الحزام الجلد الأسود عند الخصر العالي + إبزيم فضي
    const beltMesh = buildLoftedAnatomicalMesh(
      [
        { y: 0.095, rx: 0.117, rz: 0.088, squareness: 0.12 },
        { y: 0.125, rx: 0.114, rz: 0.086, squareness: 0.12 }
      ],
      28,
      tieMat
    );
    hips.add(beltMesh);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.014), silverMat);
    buckle.position.set(0, 0.11, 0.089);
    hips.add(buckle);

    // ========================================================================
    // 2. الجذع العلوي، الخصر، والصدر (Sculpted Torso, Bust & Dress Shirt)
    // ========================================================================
    const spine = new THREE.Group();
    spine.position.y = 0.11;
    hips.add(spine);
    this.joints.spine = spine;

    // نحت الجذع من الخصر النحيل مروراً بانحناء الصدر الطبيعي حتى الكتفين
    const torsoMesh = buildLoftedAnatomicalMesh(
      [
        { y: 0.00, rx: 0.110, rz: 0.082, backBias: 0.04, frontBias: 0.02, squareness: 0.12 }, // الخصر
        { y: 0.07, rx: 0.114, rz: 0.085, backBias: 0.06, frontBias: 0.05, squareness: 0.12 }, // أسفل القفص الصدري
        { y: 0.14, rx: 0.124, rz: 0.092, backBias: 0.08, frontBias: 0.16, squareness: 0.10 }, // قاعدة الصدر
        { y: 0.21, rx: 0.134, rz: 0.102, backBias: 0.10, frontBias: 0.34, squareness: 0.08 }, // ذروة انحناء الصدر
        { y: 0.27, rx: 0.142, rz: 0.098, backBias: 0.12, frontBias: 0.22, squareness: 0.12 }, // أعلى الصدر
        { y: 0.33, rx: 0.148, rz: 0.088, backBias: 0.10, frontBias: 0.06, squareness: 0.18 }, // خط الترقوة والكتفين
        { y: 0.37, rx: 0.064, rz: 0.056, backBias: 0.04, frontBias: 0.02, squareness: 0.05 }  // فتحة الياقة
      ],
      32,
      shirtMat
    );
    this.art.addOutline(torsoMesh, 1.018);
    spine.add(torsoMesh);

    // ياقة القميص الأبيض المطوية ثلاثية الأبعاد (Folded Dress Shirt Collar)
    const collarBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.064, 0.036, 22, 1, true),
      shirtMat
    );
    collarBase.position.set(0, 0.376, 0.004);
    spine.add(collarBase);

    [-1, 1].forEach((side) => {
      const collarFlap = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.032, 0.008), shirtMat);
      collarFlap.position.set(side * 0.028, 0.365, 0.054);
      collarFlap.rotation.y = side * -0.45;
      collarFlap.rotation.z = side * -0.25;
      collarFlap.rotation.x = 0.22;
      this.art.addOutline(collarFlap, 1.025);
      spine.add(collarFlap);
    });

    // ربطة العنق السوداء الرسمية (عقدة + جسم الربطة المنسدل فوق الصدر)
    const tieKnot = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.032, 10), tieMat);
    tieKnot.position.set(0, 0.352, 0.068);
    tieKnot.rotation.x = Math.PI - 0.18;
    spine.add(tieKnot);

    const tiePivot = new THREE.Group();
    tiePivot.position.set(0, 0.338, 0.072);
    spine.add(tiePivot);
    this.joints.tie = tiePivot;

    const tieBody = buildLoftedAnatomicalMesh(
      [
        { y: -0.24, rx: 0.002, rz: 0.003, squareness: 0.8 },
        { y: -0.21, rx: 0.022, rz: 0.005, squareness: 0.8 },
        { y: -0.11, rx: 0.019, rz: 0.005, offsetZ: 0.036, squareness: 0.8 },
        { y:  0.00, rx: 0.012, rz: 0.005, offsetZ: 0.002, squareness: 0.8 }
      ],
      12,
      tieMat
    );
    this.art.addOutline(tieBody, 1.025);
    tiePivot.add(tieBody);

    // هالة السيطرة القرمزية الذهبية خلف ظهر ماكيما (تظهر مع القدرات والتحليق)
    const backHaloGroup = new THREE.Group();
    backHaloGroup.position.set(0, 0.36, -0.24);
    backHaloGroup.visible = false;
    spine.add(backHaloGroup);
    this.joints.backHalo = backHaloGroup;

    backHaloGroup.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.02, 10, 48),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      )
    );
    backHaloGroup.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.015, 10, 40),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      )
    );

    // ========================================================================
    // 3. معطف صيادي الشياطين الطويل (Tailored Long Public Safety Trench Coat)
    // ========================================================================
    const coatGroup = new THREE.Group();
    coatGroup.visible = false;
    spine.add(coatGroup);
    this.joints.coat = coatGroup;

    // الجزء العلوي للمعطف المفتوح من الأمام (Upper Coat Bodice)
    const coatUpper = buildLoftedAnatomicalMesh(
      [
        { y: -0.02, rx: 0.126, rz: 0.098, backBias: 0.08, frontBias: 0.05, squareness: 0.16 },
        { y:  0.14, rx: 0.138, rz: 0.106, backBias: 0.12, frontBias: 0.18, squareness: 0.14 },
        { y:  0.24, rx: 0.150, rz: 0.114, backBias: 0.15, frontBias: 0.32, squareness: 0.14 },
        { y:  0.34, rx: 0.168, rz: 0.104, backBias: 0.14, frontBias: 0.10, squareness: 0.22 },
        { y:  0.37, rx: 0.082, rz: 0.072, backBias: 0.06, frontBias: 0.04, squareness: 0.10 }
      ],
      30,
      coatMat
    );
    // تقليص الغطاء الأمامي للمعطف ليبقى القميص وربطة العنق ظاهرين في المنتصف!
    const cPos = coatUpper.geometry.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const vx = cPos.getX(i);
      const vz = cPos.getZ(i);
      if (vz > 0.02 && Math.abs(vx) < 0.055) {
        cPos.setX(i, vx < 0 ? -0.055 : 0.055);
      }
    }
    coatUpper.geometry.computeVertexNormals();
    this.art.addOutline(coatUpper, 1.016);
    coatGroup.add(coatUpper);

    // ياقتا المعطف العريضتان (Notched Lapels) + كتافيات الأكتاف
    [-1, 1].forEach((side) => {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.22, 0.012), coatLiningMat);
      lapel.position.set(side * 0.068, 0.25, 0.114);
      lapel.rotation.y = side * -0.25;
      lapel.rotation.z = side * 0.14;
      lapel.rotation.x = -0.14;
      this.art.addOutline(lapel, 1.02);
      coatGroup.add(lapel);

      const epaulette = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.014, 0.034), coatLiningMat);
      epaulette.position.set(side * 0.125, 0.355, 0.0);
      epaulette.rotation.z = side * -0.18;
      this.art.addOutline(epaulette, 1.02);
      coatGroup.add(epaulette);

      const epButton = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.008, 10), goldMat);
      epButton.position.set(side * 0.095, 0.365, 0.0);
      coatGroup.add(epButton);
    });

    // حزام المعطف الخلفي
    const coatBeltBack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.034, 0.025), coatLiningMat);
    coatBeltBack.position.set(0, 0.01, -0.098);
    coatGroup.add(coatBeltBack);

    // أطراف المعطف الطويلة المنسدلة حتى أسفل الركبتين (3 ألواح مفصلية تتحرك فيزيائياً)
    this.coatSkirtPanels = [];
    const buildCoatSkirtPanel = (posX, posZ, width, rotY, baseTiltX, baseTiltZ) => {
      const pivot = new THREE.Group();
      pivot.position.set(posX, -0.01, posZ);
      coatGroup.add(pivot);

      const panelGeo = new THREE.BoxGeometry(width, 0.84, 0.018);
      // توسيع أسفل المعطف قليلاً ليأخذ شكل A-Line انسيابي
      const pAttr = panelGeo.attributes.position;
      for (let i = 0; i < pAttr.count; i++) {
        if (pAttr.getY(i) < 0) {
          pAttr.setX(i, pAttr.getX(i) * 1.24);
        }
      }
      panelGeo.computeVertexNormals();

      const panelMesh = new THREE.Mesh(panelGeo, coatMat);
      panelMesh.position.y = -0.42;
      panelMesh.castShadow = true;
      this.art.addOutline(panelMesh, 1.016);
      pivot.add(panelMesh);

      pivot.rotation.set(baseTiltX, rotY, baseTiltZ);
      this.coatSkirtPanels.push({ pivot, baseTiltX, baseTiltZ });
      return pivot;
    };

    // اللوح الخلفي العريض + الجانب الأيسر + الجانب الأيمن
    buildCoatSkirtPanel(0, -0.105, 0.27, 0, 0.09, 0);
    buildCoatSkirtPanel(-0.128, 0.01, 0.21, Math.PI / 2, 0.05, 0.08);
    buildCoatSkirtPanel(0.128, 0.01, 0.21, -Math.PI / 2, 0.05, -0.08);

    // ========================================================================
    // 4. الرقبة والرأس وملامح ماكيما وشعرها (Neck, Head, Face & Hair)
    // ========================================================================
    const neck = new THREE.Group();
    neck.position.y = 0.375;
    spine.add(neck);
    this.joints.neck = neck;

    const neckMesh = buildLoftedAnatomicalMesh(
      [
        { y: -0.01, rx: 0.048, rz: 0.046 },
        { y:  0.04, rx: 0.041, rz: 0.040 },
        { y:  0.09, rx: 0.043, rz: 0.042 }
      ],
      20,
      skinMat
    );
    this.art.addOutline(neckMesh, 1.02);
    neck.add(neckMesh);

    const head = new THREE.Group();
    head.position.y = 0.082;
    neck.add(head);
    this.joints.head = head;

    // خامة الوجه المضيئة بنعومة لضمان وضوح ملامح ماكيما من كل زاوية
    const faceTex = this.art.createMakimaFaceTexture();
    const headMat = new THREE.MeshToonMaterial({
      map: faceTex,
      emissiveMap: faceTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.36,
      gradientMap: this.art.gradientMap
    });

    const headMesh = new THREE.Mesh(this.createSculptedAnimeHeadGeo(), headMat);
    headMesh.position.y = 0.154;
    headMesh.castShadow = true;
    this.art.addOutline(headMesh, 1.018);
    head.add(headMesh);

    // الأذنان المنحوتتان على جانبي الرأس
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), skinMat);
      ear.scale.set(0.42, 1.25, 0.72);
      ear.position.set(side * 0.144, 0.135, -0.008);
      ear.rotation.z = side * -0.15;
      this.art.addOutline(ear, 1.03);
      head.add(ear);
    });

    // ========================================================================
    // 5. تسريحة شعر ماكيما الكاملة (الغرة، الخصلتان الأماميتان، والضفيرة الطويلة)
    // ========================================================================
    const hairGroup = new THREE.Group();
    hairGroup.position.y = 0.154;
    head.add(hairGroup);

    // قبة الشعر الخلفية والعلوية الناعمة
    const hairCrownGeo = new THREE.SphereGeometry(0.162, 36, 26, 0, Math.PI * 2, 0, Math.PI * 0.68);
    hairCrownGeo.scale(1.02, 1.06, 1.06);
    const hairCrown = new THREE.Mesh(hairCrownGeo, hairMainMat);
    hairCrown.position.set(0, 0.014, -0.014);
    hairCrown.rotation.x = -0.26;
    this.art.addOutline(hairCrown, 1.02);
    hairGroup.add(hairCrown);

    // غرة ماكيما المفروقة في المنتصف والمؤطرة للجبهة والصدغين
    const bangSpecs = [
      { ang: -0.52, len: 0.155, w: 0.028, tiltX: 0.18, mat: hairDeepMat },
      { ang: -0.34, len: 0.138, w: 0.032, tiltX: 0.14, mat: hairMainMat },
      { ang: -0.16, len: 0.122, w: 0.030, tiltX: 0.11, mat: hairHighlightMat },
      { ang: -0.04, len: 0.105, w: 0.022, tiltX: 0.09, mat: hairMainMat },
      { ang:  0.06, len: 0.110, w: 0.024, tiltX: 0.09, mat: hairMainMat },
      { ang:  0.20, len: 0.126, w: 0.031, tiltX: 0.12, mat: hairHighlightMat },
      { ang:  0.37, len: 0.142, w: 0.032, tiltX: 0.15, mat: hairMainMat },
      { ang:  0.54, len: 0.158, w: 0.028, tiltX: 0.18, mat: hairDeepMat }
    ];

    bangSpecs.forEach((b) => {
      const strand = buildLoftedAnatomicalMesh(
        [
          { y: -b.len, rx: 0.002, rz: 0.002 },
          { y: -b.len * 0.55, rx: b.w * 0.68, rz: 0.010 },
          { y: -b.len * 0.20, rx: b.w * 0.95, rz: 0.014 },
          { y:  0.00, rx: b.w, rz: 0.016 }
        ],
        12,
        b.mat
      );
      strand.position.set(Math.sin(b.ang) * 0.148, 0.128, Math.cos(b.ang) * 0.152);
      strand.rotation.x = -b.tiltX;
      strand.rotation.z = -b.ang * 0.32;
      this.art.addOutline(strand, 1.022);
      hairGroup.add(strand);
    });

    // الخصلتان الجانبيتان الطويلتان المنسدلتان على الوجه والكتفين (Makima's Iconic Side Locks)
    const buildFrontSideLock = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.138, 0.055, 0.056);
      hairGroup.add(pivot);

      const lockMesh = buildLoftedAnatomicalMesh(
        [
          { y: -0.35, rx: 0.002, rz: 0.002 },
          { y: -0.24, rx: 0.018, rz: 0.011, offsetX: side * -0.008, offsetZ: 0.014 },
          { y: -0.12, rx: 0.026, rz: 0.015, offsetX: side * -0.004, offsetZ: 0.010 },
          { y:  0.00, rx: 0.024, rz: 0.016 }
        ],
        14,
        hairMainMat
      );
      lockMesh.rotation.z = side * 0.06;
      this.art.addOutline(lockMesh, 1.024);
      pivot.add(lockMesh);
      return pivot;
    };
    this.joints.sideLockLeft = buildFrontSideLock(-1);
    this.joints.sideLockRight = buildFrontSideLock(1);

    // الضفيرة الخلفية الطويلة المتماسكة (10 حلقات مجدولة مفصلية)
    const braidRoot = new THREE.Group();
    braidRoot.position.set(0, -0.038, -0.156);
    hairGroup.add(braidRoot);
    this.joints.braidRoot = braidRoot;

    // شريط الشعر الأسود عند قاعدة الضفيرة
    const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.010, 10, 20), tieMat);
    hairTie.rotation.x = Math.PI / 2;
    braidRoot.add(hairTie);

    let parentBraid = braidRoot;
    this.braidSegments = [];
    const totalBraidLinks = 10;

    for (let s = 0; s < totalBraidLinks; s++) {
      const segPivot = new THREE.Group();
      segPivot.position.y = s === 0 ? -0.018 : -0.068;
      parentBraid.add(segPivot);

      const t = s / (totalBraidLinks - 1);
      const linkRadius = THREE.MathUtils.lerp(0.038, 0.011, t);

      // جديلة مزدوجة متداخلة لإظهار ملمس الضفيرة
      [-1, 1].forEach((side) => {
        const plaitGeo = new THREE.SphereGeometry(linkRadius, 12, 10);
        plaitGeo.scale(0.88, 1.38, 0.72);
        const plaitMesh = new THREE.Mesh(plaitGeo, (s + (side > 0 ? 1 : 0)) % 2 === 0 ? hairMainMat : hairDeepMat);
        plaitMesh.position.set(side * linkRadius * 0.34, -0.032 + (side > 0 ? -0.008 : 0.008), 0);
        plaitMesh.rotation.z = side * 0.35;
        this.art.addOutline(plaitMesh, 1.025);
        segPivot.add(plaitMesh);
      });

      // ربطة طرف الضفيرة السوداء عند الحلقة ما قبل الأخيرة
      if (s === totalBraidLinks - 2) {
        const endBand = new THREE.Mesh(new THREE.TorusGeometry(linkRadius * 0.85, 0.006, 8, 16), tieMat);
        endBand.rotation.x = Math.PI / 2;
        endBand.position.y = -0.055;
        segPivot.add(endBand);
      }

      this.braidSegments.push(segPivot);
      parentBraid = segPivot;
    }

    // ========================================================================
    // 6. الذراعان واليدان والسيف القرمزي (Sculpted Arms, Cuffs & Hands)
    // ========================================================================
    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.162, 0.332, 0);
      spine.add(shoulder);

      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 14), shirtMat);
      this.art.addOutline(shoulderCap, 1.02);
      shoulder.add(shoulderCap);

      // العضد بأكمام القميص الرسمية
      const upperArm = buildLoftedAnatomicalMesh(
        [
          { y: -0.235, rx: 0.033, rz: 0.033 },
          { y: -0.120, rx: 0.039, rz: 0.039 },
          { y:  0.000, rx: 0.044, rz: 0.044 }
        ],
        18,
        shirtMat
      );
      this.art.addOutline(upperArm, 1.02);
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.y = -0.235;
      shoulder.add(elbow);

      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.033, 14, 12), shirtMat);
      elbow.add(elbowJoint);

      // الساعد مع إسورة القميص البيضاء (Shirt Cuff)
      const forearm = buildLoftedAnatomicalMesh(
        [
          { y: -0.225, rx: 0.028, rz: 0.026 },
          { y: -0.195, rx: 0.031, rz: 0.029 },
          { y: -0.100, rx: 0.031, rz: 0.030 },
          { y:  0.000, rx: 0.034, rz: 0.034 }
        ],
        18,
        shirtMat
      );
      this.art.addOutline(forearm, 1.02);
      elbow.add(forearm);

      // زر إسورة الكم
      const cuffButton = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 8), silverMat);
      cuffButton.position.set(side * 0.028, -0.205, -0.01);
      elbow.add(cuffButton);

      // اليد المنحوتة (كف + إبهام + أصابع)
      const hand = new THREE.Group();
      hand.position.y = -0.235;
      elbow.add(hand);

      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.024, 12), skinMat);
      hand.add(wrist);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.056, 0.042), skinMat);
      palm.position.y = -0.034;
      this.art.addOutline(palm, 1.025);
      hand.add(palm);

      const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.038, 0.038), skinMat);
      fingers.position.set(side * -0.004, -0.072, 0);
      fingers.rotation.z = side * -0.18;
      this.art.addOutline(fingers, 1.025);
      hand.add(fingers);

      const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.034, 8), skinMat);
      thumb.position.set(side * -0.012, -0.038, 0.024);
      thumb.rotation.x = 0.45;
      hand.add(thumb);

      return { shoulder, elbow, hand };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);
    this.joints.leftShoulder = leftArm.shoulder;
    this.joints.leftElbow = leftArm.elbow;
    this.joints.rightShoulder = rightArm.shoulder;
    this.joints.rightElbow = rightArm.elbow;

    // السيف القرمزي في اليد اليمنى
    const swordGroup = new THREE.Group();
    swordGroup.position.set(0, -0.045, 0);
    swordGroup.rotation.x = Math.PI / 2;
    rightArm.hand.add(swordGroup);
    this.joints.sword = swordGroup;

    swordGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.24, 12), tieMat));
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.012, 18), silverMat);
    guard.position.y = 0.12;
    swordGroup.add(guard);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.010, 1.02, 0.030), bladeMat);
    blade.position.y = 0.64;
    swordGroup.add(blade);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.11, 4), bladeMat);
    tip.position.y = 1.20;
    tip.scale.set(0.34, 1, 1);
    swordGroup.add(tip);

    this.swordTipMarker = new THREE.Object3D();
    this.swordTipMarker.position.set(0, 1.19, 0);
    swordGroup.add(this.swordTipMarker);

    this.swordBaseMarker = new THREE.Object3D();
    this.swordBaseMarker.position.set(0, 0.16, 0);
    swordGroup.add(this.swordBaseMarker);

    // ========================================================================
    // 7. الساقان المنحوتتان (الأفخاذ، الركبتان، الساق، والحذاء الرسمي)
    // ========================================================================
    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.084, -0.04, 0);
      hips.add(hip);

      // مفصل الورك
      const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.078, 18, 14), slacksMat);
      hipCap.scale.set(1.04, 1.0, 1.12);
      hip.add(hipCap);

      // الفخذ المنحوت بتدرج أنثوي متناسق من أعلى الفخذ حتى الركبة
      const thighMesh = buildLoftedAnatomicalMesh(
        [
          { y: -0.44, rx: 0.050, rz: 0.054, frontBias: 0.08, backBias: 0.04, squareness: 0.08 }, // الركبة
          { y: -0.32, rx: 0.058, rz: 0.064, frontBias: 0.10, backBias: 0.08, squareness: 0.08 }, // أسفل الفخذ
          { y: -0.18, rx: 0.072, rz: 0.080, frontBias: 0.12, backBias: 0.14, squareness: 0.08 }, // منتصف الفخذ
          { y: -0.05, rx: 0.084, rz: 0.092, frontBias: 0.08, backBias: 0.18, squareness: 0.08 }, // أعلى الفخذ
          { y:  0.02, rx: 0.086, rz: 0.094, frontBias: 0.05, backBias: 0.15, squareness: 0.08 }
        ],
        24,
        slacksMat
      );
      this.art.addOutline(thighMesh, 1.018);
      hip.add(thighMesh);

      const knee = new THREE.Group();
      knee.position.y = -0.44;
      hip.add(knee);

      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.050, 16, 12), slacksMat);
      knee.add(kneeCap);

      // الساق السفلى (عضلة الساق + الكاحل + حافة البنطال الرسمية)
      const calfMesh = buildLoftedAnatomicalMesh(
        [
          { y: -0.45, rx: 0.036, rz: 0.042, frontBias: 0.06, backBias: 0.04, squareness: 0.14 }, // حافة البنطال فوق الحذاء
          { y: -0.36, rx: 0.037, rz: 0.043, frontBias: 0.05, backBias: 0.06, squareness: 0.12 }, // الكاحل
          { y: -0.22, rx: 0.046, rz: 0.053, frontBias: 0.04, backBias: 0.22, squareness: 0.08 }, // عضلة الساق (Calf)
          { y: -0.09, rx: 0.051, rz: 0.056, frontBias: 0.05, backBias: 0.16, squareness: 0.08 }, // أعلى الساق
          { y:  0.00, rx: 0.050, rz: 0.053, frontBias: 0.06, backBias: 0.04, squareness: 0.08 }
        ],
        24,
        slacksMat
      );
      this.art.addOutline(calfMesh, 1.018);
      knee.add(calfMesh);

      // الحذاء الرسمي الأسود الأنيق (Tailored Black Dress Loafers / Low Heels)
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(0, -0.46, 0);
      knee.add(shoeGroup);

      // جسم الحذاء المنحوت بمقدمة مدببة أنيقة
      const shoeUpper = buildLoftedAnatomicalMesh(
        [
          { y: -0.068, rx: 0.038, rz: 0.098, offsetZ: 0.046, frontBias: 0.22, squareness: 0.25 },
          { y: -0.034, rx: 0.035, rz: 0.088, offsetZ: 0.042, frontBias: 0.18, squareness: 0.20 },
          { y:  0.002, rx: 0.032, rz: 0.042, offsetZ: 0.004, frontBias: 0.05, squareness: 0.12 }
        ],
        20,
        shoeMat
      );
      this.art.addOutline(shoeUpper, 1.025);
      shoeGroup.add(shoeUpper);

      // شريط اللوفر المعدني الدقيق على وجه الحذاء
      const loaferStrap = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.010, 0.022), tieMat);
      loaferStrap.position.set(0, -0.028, 0.058);
      loaferStrap.rotation.x = 0.35;
      shoeGroup.add(loaferStrap);

      // كعب الحذاء الرسمي
      const heelBlock = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.024, 0.052), shoeMat);
      heelBlock.position.set(0, -0.080, -0.020);
      shoeGroup.add(heelBlock);

      // نعل الحذاء باللون القرمزي الداكن
      const soleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.009, 0.188), crimsonSoleMat);
      soleMesh.position.set(0, -0.072, 0.046);
      shoeGroup.add(soleMesh);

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

  setControlHalo(active) {
    if (this.joints.backHalo) {
      this.joints.backHalo.visible = active;
    }
  }

  loadCustomGLB(file, onSuccess = null, onError = null) {
    const url = URL.createObjectURL(file);
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        if (this.customModel) this.root.remove(this.customModel);
        this.proceduralRoot.visible = false;
        this.customModel = gltf.scene;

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

  updateAnimation(dt, time, state, moveSpeedRatio, comboStep, attackProgress, verticalVel, isDoubleJumping, isLevitating = false) {
    if (this.isCustomGLB) {
      if (this.customMixer) this.customMixer.update(dt);
      return;
    }

    const j = this.joints;
    const lerpRate = 1 - Math.exp(-15 * dt);

    if (j.backHalo && j.backHalo.visible) {
      j.backHalo.rotation.z += 2.2 * dt;
    }

    j.sword.visible = (state !== 'BANG' && state !== 'CRUSH' && state !== 'CHAINS');

    const target = {
      hipsY: 1.03,
      hipsRotY: 0,
      hipsRotZ: 0,
      spineX: -0.02,
      spineY: 0,
      headX: 0.02,
      lShoulderX: 0.06,
      lShoulderZ: -0.13,
      lElbowX: -0.18,
      rShoulderX: 0.12,
      rShoulderZ: 0.16,
      rElbowX: -0.36,
      swordRotX: Math.PI / 2,
      lHipX: 0,
      lKneeX: 0,
      rHipX: 0,
      rKneeX: 0,
      rootPitch: 0
    };

    if (isLevitating && state !== 'ATTACK' && state !== 'BANG' && state !== 'CRUSH') {
      const hoverBob = Math.sin(time * 3.4) * 0.055;
      target.hipsY = 1.05 + hoverBob;
      target.spineX = -0.08 + moveSpeedRatio * 0.24;
      target.headX = 0.05 - moveSpeedRatio * 0.14;
      target.lShoulderX = -0.32;
      target.lShoulderZ = -0.68 - Math.sin(time * 2.5) * 0.06;
      target.lElbowX = -0.28;
      target.rShoulderX = -0.32;
      target.rShoulderZ = 0.68 + Math.sin(time * 2.5) * 0.06;
      target.rElbowX = -0.28;
      const airWalk = Math.sin(time * 4.5) * (0.08 + moveSpeedRatio * 0.25);
      target.lHipX = -0.28 + airWalk;
      target.lKneeX = 0.45 + Math.max(0, airWalk) * 0.3;
      target.rHipX = -0.12 - airWalk;
      target.rKneeX = 0.22 + Math.max(0, -airWalk) * 0.3;
    } else if (state === 'IDLE') {
      const breath = Math.sin(time * 2.2);
      target.hipsY = 1.03 + breath * 0.007;
      target.hipsRotZ = Math.sin(time * 1.1) * 0.022;
      target.spineX = -0.02 + breath * 0.014;
      target.lShoulderZ = -0.13 - breath * 0.018;
      target.rShoulderZ = 0.16 + breath * 0.018;
      target.rElbowX = -0.36 + breath * 0.028;
      target.headX = 0.02 - breath * 0.014;
    } else if (state === 'WALK') {
      const cycle = time * 6.8;
      const s = Math.sin(cycle);
      const c = Math.cos(cycle);
      target.hipsY = 1.025 + Math.abs(c) * 0.018;
      target.hipsRotY = s * 0.085;
      target.hipsRotZ = c * 0.036;
      target.spineX = 0.04;
      target.spineY = -s * 0.06;
      target.lHipX = s * 0.46;
      target.lKneeX = Math.max(0, -c) * 0.56;
      target.rHipX = -s * 0.46;
      target.rKneeX = Math.max(0, c) * 0.56;
      target.lShoulderX = -s * 0.32;
      target.lElbowX = -0.24;
      target.rShoulderX = s * 0.20 + 0.08;
      target.rElbowX = -0.42;
    } else if (state === 'RUN') {
      const cycle = time * 12.8;
      const s = Math.sin(cycle);
      const c = Math.cos(cycle);
      target.hipsY = 1.01 + Math.abs(c) * 0.048;
      target.hipsRotY = s * 0.13;
      target.spineX = 0.22;
      target.spineY = -s * 0.13;
      target.headX = -0.15;
      target.lHipX = s * 0.88;
      target.lKneeX = Math.max(0, -c) * 1.15;
      target.rHipX = -s * 0.88;
      target.rKneeX = Math.max(0, c) * 1.15;
      target.lShoulderX = -s * 0.75;
      target.lElbowX = -1.02;
      target.rShoulderX = 0.40 + s * 0.22;
      target.rShoulderZ = 0.30;
      target.rElbowX = -0.50;
    } else if (state === 'JUMP') {
      if (isDoubleJumping) {
        target.rootPitch = (time * 16) % (Math.PI * 2);
        target.lHipX = -0.76;
        target.lKneeX = 1.18;
        target.rHipX = -0.76;
        target.rKneeX = 1.18;
      } else if (verticalVel > 0) {
        target.spineX = -0.06;
        target.lHipX = -0.56;
        target.lKneeX = 0.92;
        target.rHipX = 0.22;
        target.rKneeX = 0.30;
        target.lShoulderZ = -0.54;
        target.rShoulderZ = 0.54;
      } else {
        target.spineX = 0.10;
        target.lHipX = -0.22;
        target.lKneeX = 0.38;
        target.rHipX = -0.12;
        target.rKneeX = 0.26;
        target.lShoulderZ = -0.80;
        target.rShoulderZ = 0.80;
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
      target.spineX = -0.16;
      target.spineY = -0.22;
      target.headX = 0.08;
      target.rShoulderX = -1.58;
      target.rShoulderZ = 0.04;
      target.rElbowX = -0.06;
      target.lShoulderX = 0.18;
      target.lShoulderZ = -0.22;
      target.lElbowX = -0.35;
      target.rHipX = -0.25;
      target.lHipX = 0.25;
    } else if (state === 'CHAINS') {
      target.spineX = -0.14;
      target.headX = -0.08;
      target.lShoulderX = -0.62;
      target.lShoulderZ = -1.05;
      target.lElbowX = -0.22;
      target.rShoulderX = -0.62;
      target.rShoulderZ = 1.05;
      target.rElbowX = -0.22;
    } else if (state === 'CRUSH') {
      target.spineX = -0.12;
      target.headX = -0.18;
      target.lShoulderX = -1.52;
      target.lShoulderZ = 0.35;
      target.lElbowX = -1.15;
      target.rShoulderX = -1.52;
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

    // فيزياء ربطة العنق، الخصلتين الأماميتين، الضفيرة، والمعطف الطويل
    const levitateFloat = isLevitating ? 0.35 + Math.sin(time * 4.0) * 0.14 : 0;
    const speedDrag = moveSpeedRatio * 0.44 + (state === 'DASH' ? 0.68 : 0) + levitateFloat;
    const airDrag = THREE.MathUtils.clamp(-verticalVel * 0.045, -0.35, 0.42);

    j.tie.rotation.x = THREE.MathUtils.lerp(
      j.tie.rotation.x,
      -0.04 - speedDrag * 0.42 - Math.max(0, airDrag) * 0.48 + Math.sin(time * 4.8) * 0.035,
      lerpRate * 0.8
    );

    // حركة الخصلتين الجانبيتين للشعر
    const lockSway = Math.sin(time * 3.6) * 0.035 + speedDrag * 0.18;
    if (j.sideLockLeft && j.sideLockRight) {
      j.sideLockLeft.rotation.x = THREE.MathUtils.lerp(j.sideLockLeft.rotation.x, lockSway, lerpRate * 0.7);
      j.sideLockRight.rotation.x = THREE.MathUtils.lerp(j.sideLockRight.rotation.x, lockSway, lerpRate * 0.7);
    }

    // حركة الضفيرة الخلفية المفصلية
    const baseBraidPitch = 0.08 + speedDrag * 0.85 + airDrag * 0.65;
    j.braidRoot.rotation.x = THREE.MathUtils.lerp(j.braidRoot.rotation.x, baseBraidPitch, lerpRate * 0.65);
    j.braidRoot.rotation.z = THREE.MathUtils.lerp(
      j.braidRoot.rotation.z,
      Math.sin(time * 4.2) * (0.05 + moveSpeedRatio * 0.14 + (isLevitating ? 0.08 : 0)),
      lerpRate * 0.65
    );

    for (let i = 0; i < this.braidSegments.length; i++) {
      const seg = this.braidSegments[i];
      const wave = Math.sin(time * 5.5 - i * 0.52) * (0.04 + moveSpeedRatio * 0.07);
      const dragPerSeg = (speedDrag * 0.11) * (1 - i / this.braidSegments.length);
      seg.rotation.x = THREE.MathUtils.lerp(seg.rotation.x, dragPerSeg + wave * 0.4, lerpRate * 0.6);
      seg.rotation.z = THREE.MathUtils.lerp(seg.rotation.z, wave, lerpRate * 0.6);
    }

    // تطاير أطراف المعطف الطويل مع الحركة والتحليق
    if (j.coat && j.coat.visible && this.coatSkirtPanels.length > 0) {
      const coatBillow = speedDrag * 0.48 + Math.sin(time * 4.5) * 0.04;
      this.coatSkirtPanels.forEach((p, idx) => {
        if (idx === 0) {
          // اللوح الخلفي يرتفع للخلف مع السرعة
          p.pivot.rotation.x = THREE.MathUtils.lerp(p.pivot.rotation.x, p.baseTiltX + coatBillow, lerpRate * 0.75);
        } else {
          // الجانبان الأيسر والأيمن ينفرجان بنعومة
          const sign = idx === 1 ? 1 : -1;
          p.pivot.rotation.z = THREE.MathUtils.lerp(
            p.pivot.rotation.z,
            p.baseTiltZ + sign * coatBillow * 0.55,
            lerpRate * 0.75
          );
        }
      });
    }
  }

  getSwordWorldSegment() {
    this.root.updateWorldMatrix(true, false);
    const base = new THREE.Vector3();
    const tip = new THREE.Vector3();
    this.swordBaseMarker.getWorldPosition(base);
    this.swordTipMarker.getWorldPosition(tip);
    return { base, tip };
  }
}
