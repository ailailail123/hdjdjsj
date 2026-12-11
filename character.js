// ============================================================================
// character.js — نظام توليد شخصيات الأنمي ثلاثية الأبعاد (Anime Cel-Shaded 3D)
//               هندسة وجه وعيون وشعر 3D حقيقية + تعابير متحركة + تخصيص إجرائي
// ============================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ============================================================================
// 1. محركات النحت الهندسي ثلاثي الأبعاد (3D Lofting, Hair Strands & Outlines)
// ============================================================================

/**
 * إنشاء هندسة حواف الحبر الأنمي (Inverted-Hull Normal Extrusion)
 * تزيح الرؤوس على طول المتجه العمودي (Normal) للحصول على خط رسم أنمي دقيق حول الحواف
 */
function createNormalOutlineGeometry(sourceGeo, thickness = 0.0042) {
  const geo = sourceGeo.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + norm.getX(i) * thickness,
      pos.getY(i) + norm.getY(i) * thickness,
      pos.getZ(i) + norm.getZ(i) * thickness
    );
  }
  pos.needsUpdate = true;
  return geo;
}

/**
 * بناء مجسم عضوي أو ملبسي 3D من مقاطع عرضية تشريحية غير متماثلة
 */
function buildSculptedLoftMesh(slices, radialSegs, material, options = {}) {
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
    const sideBias = s.sideBias || 0;
    const sq = s.squareness || 0;

    for (let j = 0; j <= radialSegs; j++) {
      const uNorm = j / radialSegs;
      const theta = uNorm * Math.PI * 2;
      let sinT = Math.sin(theta);
      let cosT = Math.cos(theta);

      if (sq > 0) {
        const p = 1 - sq * 0.42;
        sinT = Math.sign(sinT) * Math.pow(Math.abs(sinT), p);
        cosT = Math.sign(cosT) * Math.pow(Math.abs(cosT), p);
      }

      let xScale = s.rx * (1 + sideBias * Math.pow(Math.abs(sinT), 1.4));
      let zScale = s.rz;

      if (cosT > 0 && frontBias !== 0) {
        zScale *= 1 + frontBias * Math.pow(cosT, 1.3);
      } else if (cosT < 0 && backBias !== 0) {
        zScale *= 1 + backBias * Math.pow(-cosT, 1.3);
      }

      const x = offX + sinT * xScale;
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
    const bottomIdx = positions.length / 3;
    positions.push(s0.offsetX || 0, s0.y, s0.offsetZ || 0);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(bottomIdx, j + 1, j);
    }
  }

  if (capTop) {
    const sTop = slices[ringCount - 1];
    const topIdx = positions.length / 3;
    const baseRow = (ringCount - 1) * cols;
    positions.push(sTop.offsetX || 0, sTop.y, sTop.offsetZ || 0);
    uvs.push(0.5, 1);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(topIdx, baseRow + j, baseRow + j + 1);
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

/**
 * توليد خصلة شعر أنمي 3D منحوتة بمقطع ماسي ذي حافة وسطى حادة وأطراف مدببة
 */
function build3DHairStrandMesh(controlPoints, maxHalfWidth, maxThickness, material, segments = 18, ridgeSharpness = 1.0) {
  const curve = new THREE.CatmullRomCurve3(controlPoints);
  const ringProfileCount = 6; // مقطع سداسي ماسي لإبراز حافة خصلة الأنمي
  const positions = [];
  const uvs = [];
  const indices = [];

  const upRef = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();

    // حساب محاور المقطع بدون التواء
    let normal = new THREE.Vector3().crossVectors(tangent, upRef);
    if (normal.lengthSq() < 0.0001) {
      normal.set(1, 0, 0);
    } else {
      normal.normalize();
    }
    const binormal = new THREE.Vector3().crossVectors(normal, tangent).normalize();

    // منحنى استدقاق الخصلة (عريضة في المنتصف ومدببة تماماً عند الطرف)
    const rootTaper = Math.min(1, t * 5.0 + 0.35);
    const tipTaper = Math.pow(Math.max(0, 1 - t), 0.72);
    const w = maxHalfWidth * rootTaper * tipTaper;
    const thick = maxThickness * rootTaper * tipTaper;

    // 6 نقاط لمقطع الخصلة الماسي (حافة أمامية بارزة + حواف جانبية حادة + ظهر مقوس)
    const profile = [
      { u: 0.0,  x: 0,  y: thick * 0.95 * ridgeSharpness }, // القمة الأمامية للخصلة
      { u: 0.22, x: w,  y: thick * 0.12 },                  // الحافة اليمنى
      { u: 0.42, x: w * 0.55, y: -thick * 0.55 },           // الخلف يمين
      { u: 0.58, x: -w * 0.55, y: -thick * 0.55 },          // الخلف يسار
      { u: 0.78, x: -w, y: thick * 0.12 },                  // الحافة اليسرى
      { u: 1.0,  x: 0,  y: thick * 0.95 * ridgeSharpness }  // إغلاق الحلقة
    ];

    for (let j = 0; j < ringProfileCount; j++) {
      const p = profile[j];
      const vx = pt.x + normal.x * p.x + binormal.x * p.y;
      const vy = pt.y + normal.y * p.x + binormal.y * p.y;
      const vz = pt.z + normal.z * p.x + binormal.z * p.y;
      positions.push(vx, vy, vz);
      uvs.push(p.u, t);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < ringProfileCount - 1; j++) {
      const a = i * ringProfileCount + j;
      const b = i * ringProfileCount + (j + 1);
      const c = (i + 1) * ringProfileCount + (j + 1);
      const d = (i + 1) * ringProfileCount + j;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  return mesh;
}

/**
 * بناء أذن أنمي 3D منحوتة (صيوان خارجي + تجويف داخلي + شحمة الأذن)
 */
function build3DAnimeEarMesh(side, skinMat, innerSkinMat) {
  const earGroup = new THREE.Group();

  const outerEar = buildSculptedLoftMesh(
    [
      { y: -0.024, rx: 0.006, rz: 0.010, offsetX: side * 0.002 },
      { y: -0.012, rx: 0.009, rz: 0.015, offsetX: side * 0.005 },
      { y:  0.004, rx: 0.011, rz: 0.018, offsetX: side * 0.008 },
      { y:  0.020, rx: 0.010, rz: 0.016, offsetX: side * 0.007 },
      { y:  0.030, rx: 0.005, rz: 0.009, offsetX: side * 0.003 }
    ],
    14,
    skinMat
  );
  outerEar.rotation.y = side * -0.38;
  outerEar.rotation.z = side * -0.14;
  earGroup.add(outerEar);

  // تجويف الأذن الداخلي (Concha)
  const innerEar = buildSculptedLoftMesh(
    [
      { y: -0.012, rx: 0.004, rz: 0.007 },
      { y:  0.004, rx: 0.006, rz: 0.010 },
      { y:  0.018, rx: 0.004, rz: 0.008 }
    ],
    10,
    innerSkinMat
  );
  innerEar.position.set(side * 0.007, 0.002, 0.003);
  innerEar.rotation.y = side * -0.38;
  earGroup.add(innerEar);

  return { group: earGroup, mainMesh: outerEar };
}

// ============================================================================
// 2. قوالب التخصيص الإجرائي للشخصيات (Procedural Character Presets)
// ============================================================================
export const CHARACTER_PRESETS = {
  MAKIMA: {
    id: 'MAKIMA',
    name: 'ماكيما — شيطان السيطرة',
    faceShape: {
      headWidth: 0.146,
      headHeight: 0.168,
      headDepth: 0.154,
      jawWidth: 0.56,
      chinSharpness: 1.0,
      noseProminence: 0.018,
      earScale: 1.0
    },
    eyes: {
      scaleX: 1.0,
      scaleY: 1.0,
      spacing: 0.053,
      tilt: -0.04,
      irisTopColor: '#eab308',
      irisBottomColor: '#fef08a',
      ringColor: '#991b1b',
      hasConcentricRings: true,
      pupilColor: '#3b0707',
      pupilScale: 0.24
    },
    hair: {
      style: 'MAKIMA_BRAID',
      baseColor: 0xc8554e,
      deepColor: 0x993630,
      highlightColor: 0xdf726a,
      bangCount: 9,
      braidLength: 12
    },
    skin: {
      baseColor: 0xffece3,
      shadeColor: 0xf2c6b8,
      blushColor: 0xf48c98
    },
    proportions: {
      heightScale: 1.0,
      shoulderWidth: 1.0,
      bustSize: 1.0,
      waistWidth: 1.0,
      hipWidth: 1.0,
      thighThickness: 1.0
    },
    outfit: {
      shirtColor: 0xf8fafc,
      slacksColor: 0x1a1d26,
      tieColor: 0x111217,
      coatColor: 0x1c1f28,
      shoeColor: 0x0d0e13,
      soleColor: 0x881337,
      hasTie: true,
      hasSword: true
    }
  },

  TOKYO_HUNTER_CYAN: {
    id: 'TOKYO_HUNTER_CYAN',
    name: 'صياد طوكيو — نصل الجليد',
    faceShape: {
      headWidth: 0.144,
      headHeight: 0.170,
      headDepth: 0.152,
      jawWidth: 0.62,
      chinSharpness: 0.92,
      noseProminence: 0.020,
      earScale: 0.96
    },
    eyes: {
      scaleX: 0.96,
      scaleY: 0.92,
      spacing: 0.052,
      tilt: 0.05,
      irisTopColor: '#0284c7',
      irisBottomColor: '#7dd3fc',
      ringColor: '#0c4a6e',
      hasConcentricRings: false,
      pupilColor: '#082f49',
      pupilScale: 0.28
    },
    hair: {
      style: 'SHORT_BOB',
      baseColor: 0x1e293b,
      deepColor: 0x0f172a,
      highlightColor: 0x475569,
      bangCount: 8,
      braidLength: 0
    },
    skin: {
      baseColor: 0xffe8dc,
      shadeColor: 0xefc0b0,
      blushColor: 0xf472b6
    },
    proportions: {
      heightScale: 1.02,
      shoulderWidth: 1.04,
      bustSize: 0.85,
      waistWidth: 1.02,
      hipWidth: 0.96,
      thighThickness: 0.98
    },
    outfit: {
      shirtColor: 0xf8fafc,
      slacksColor: 0x171920,
      tieColor: 0x0f172a,
      coatColor: 0x1e293b,
      shoeColor: 0x090a0f,
      soleColor: 0x0284c7,
      hasTie: true,
      hasSword: true
    }
  },

  CRIMSON_VALKYRIE: {
    id: 'CRIMSON_VALKYRIE',
    name: 'فارس القرمز — أجنحة الليل',
    faceShape: {
      headWidth: 0.148,
      headHeight: 0.166,
      headDepth: 0.155,
      jawWidth: 0.54,
      chinSharpness: 1.05,
      noseProminence: 0.017,
      earScale: 1.0
    },
    eyes: {
      scaleX: 1.06,
      scaleY: 1.08,
      spacing: 0.054,
      tilt: -0.06,
      irisTopColor: '#be123c',
      irisBottomColor: '#fda4af',
      ringColor: '#4c0519',
      hasConcentricRings: true,
      pupilColor: '#1f0208',
      pupilScale: 0.25
    },
    hair: {
      style: 'LONG_FLOWING',
      baseColor: 0xf1f5f9,
      deepColor: 0xcbd5e1,
      highlightColor: 0xffffff,
      bangCount: 10,
      braidLength: 10
    },
    skin: {
      baseColor: 0xfff0ea,
      shadeColor: 0xf5cfc4,
      blushColor: 0xfb7185
    },
    proportions: {
      heightScale: 1.01,
      shoulderWidth: 0.98,
      bustSize: 1.08,
      waistWidth: 0.96,
      hipWidth: 1.04,
      thighThickness: 1.03
    },
    outfit: {
      shirtColor: 0xf8fafc,
      slacksColor: 0x18181b,
      tieColor: 0x881337,
      coatColor: 0x271018,
      shoeColor: 0x09090b,
      soleColor: 0xe11d48,
      hasTie: true,
      hasSword: true
    }
  }
};

// ============================================================================
// 3. مصنع الخامات الفنية والقزحية عالية الدقة (AnimeArtFactory)
// ============================================================================
export class AnimeArtFactory {
  constructor() {
    // خريطة تدرج Cel-Shading ناعمة (5 درجات إضاءة أنمي)
    const colors = new Uint8Array([
      142, 136, 152, 255,
      188, 184, 198, 255,
      226, 223, 234, 255,
      248, 246, 252, 255,
      255, 255, 255, 255
    ]);
    this.gradientMap = new THREE.DataTexture(colors, 5, 1, THREE.RGBAFormat);
    this.gradientMap.minFilter = THREE.LinearFilter;
    this.gradientMap.magFilter = THREE.LinearFilter;
    this.gradientMap.needsUpdate = true;

    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0x180e13,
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

  addOutline(mesh, thickness = 0.0038) {
    if (!mesh || !mesh.geometry) return null;
    const outGeo = createNormalOutlineGeometry(mesh.geometry, thickness);
    const outMesh = new THREE.Mesh(outGeo, this.outlineMat);
    outMesh.renderOrder = -1;
    mesh.add(outMesh);
    return outMesh;
  }

  // خامة قزحية العين الأنمي المفصلة (تدرج لوني + حلقات ماكيما القرمزية المتداخلة)
  createAnimeIrisTexture(eyeCfg) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.48;

    ctx.clearRect(0, 0, size, size);

    // تدرج القزحية العمودي (داكن في الأعلى ومضيء في الأسفل كأسلوب الأنمي الحديث)
    const irisGrad = ctx.createLinearGradient(0, cy - r, 0, cy + r);
    irisGrad.addColorStop(0.0, eyeCfg.ringColor || '#78350f');
    irisGrad.addColorStop(0.38, eyeCfg.irisTopColor || '#eab308');
    irisGrad.addColorStop(0.82, eyeCfg.irisBottomColor || '#fef08a');
    irisGrad.addColorStop(1.0, '#ffffff');

    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // ألياف القزحية الدقيقة
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 18) {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.25, cy + Math.sin(a) * r * 0.25);
      ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
      ctx.stroke();
    }

    // الحلقات القرمزية المتداخلة الأيقونية لماكيما
    if (eyeCfg.hasConcentricRings) {
      ctx.strokeStyle = eyeCfg.ringColor || '#991b1b';
      ctx.lineWidth = 4.2;
      [0.36, 0.62, 0.86].forEach((ratio) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r * ratio, 0, Math.PI * 2);
        ctx.stroke();
      });
    }

    // إطار القزحية الخارجي الداكن
    ctx.strokeStyle = '#1f090d';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // خامة البشرة مع حمرة الوجنتين المدمجة بنعومة في UV الوجه
  createSkinFaceTexture(skinCfg) {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const baseHex = '#' + new THREE.Color(skinCfg.baseColor).getHexString();
    const shadeHex = '#' + new THREE.Color(skinCfg.shadeColor).getHexString();
    const blushHex = '#' + new THREE.Color(skinCfg.blushColor).getHexString();

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // تظليل محيط الوجه والذقن
    const rad = ctx.createRadialGradient(256, 250, 70, 256, 256, 255);
    rad.addColorStop(0, 'rgba(255,255,255,0)');
    rad.addColorStop(0.75, 'rgba(0,0,0,0)');
    rad.addColorStop(1, shadeHex);
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);
    ctx.globalAlpha = 1.0;

    // حمرة ناعمة على الوجنتين
    [186, 326].forEach((bx) => {
      const blush = ctx.createRadialGradient(bx, 282, 2, bx, 282, 34);
      blush.addColorStop(0, blushHex);
      blush.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.arc(bx, 282, 34, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1.0;

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // خامة القميص الرسمي بأزرار وطيات القماش
  createShirtTexture(shirtHex = 0xf8fafc) {
    const w = 512;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#' + new THREE.Color(shirtHex).getHexString();
    ctx.fillRect(0, 0, w, h);

    const shadeGrad = ctx.createLinearGradient(0, 0, 0, h);
    shadeGrad.addColorStop(0, 'rgba(203, 213, 225, 0.28)');
    shadeGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
    shadeGrad.addColorStop(1, 'rgba(148, 163, 184, 0.45)');
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(0, 0, w, h);

    const drawPlacket = (cx) => {
      ctx.fillStyle = 'rgba(203, 213, 225, 0.65)';
      ctx.fillRect(cx - 9, 0, 18, h);
      for (let by = 45; by < h - 30; by += 70) {
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.arc(cx, by + 2, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, by, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawPlacket(0);
    drawPlacket(w);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  }

  // خامة البنطال الرسمي بخط الكيّ
  createSlacksTexture(slacksHex = 0x1a1d26) {
    const w = 512;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#' + new THREE.Color(slacksHex).getHexString();
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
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
}

// ============================================================================
// 4. نظام الرأس والوجه والعيون والتعابير ثلاثية الأبعاد (AnimeFaceRig3D)
// ============================================================================
class AnimeFaceRig3D {
  constructor(artFactory, config) {
    this.art = artFactory;
    this.cfg = config;
    this.headGroup = new THREE.Group();

    this.eyes = [];
    this.brows = [];
    this.upperLids = [];
    this.upperLashes = [];

    // مؤقتات الرمش والتعابير وحركة الفم
    this.blinkTimer = 2.4;
    this.blinkValue = 0; // 0 = مفتوح، 1 = مغلق
    this.eyeLookOffset = new THREE.Vector2(0, 0);
    this.eyeSaccadeTimer = 1.5;
    this.mouthOpenTarget = 0;
    this.mouthOpenCurrent = 0;
    this.expression = 'CALM'; // 'CALM' | 'COMBAT' | 'POWER' | 'HURT'

    this.buildHeadAndFace();
  }

  // نحت هندسة الرأس الأنثوي بنمط الأنمي مع تجاويف العينين، جسر الأنف، الشفاه، والفك
  createSculptedHeadGeometry() {
    const f = this.cfg.faceShape;
    const rx = f.headWidth;
    const ry = f.headHeight;
    const rz = f.headDepth;

    const geo = new THREE.SphereGeometry(1, 72, 56);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;

    const eyeX = this.cfg.eyes.spacing;
    const eyeY = 0.008;

    for (let i = 0; i < pos.count; i++) {
      const nx = pos.getX(i);
      const ny = pos.getY(i);
      const nz = pos.getZ(i);

      let x = nx * rx;
      let y = ny * ry;
      let z = nz * rz;

      if (ny > 0) {
        // استدارة الجمجمة العلوية مع تضييق ناعم عند الصدغين
        const templeTaper = 1.0 - 0.045 * Math.sin(ny * Math.PI);
        x *= templeTaper;
        z *= 1.03;
      } else {
        // نحت الفك السفلي والذقن على شكل V-Line أنمي رشيق
        const t = Math.min(1, -ny);
        const jawCurve = Math.pow(t, 1.32);
        const jawTaper = 1.0 - (1.0 - f.jawWidth * 0.85) * jawCurve;
        x *= jawTaper;

        if (z > 0) {
          z *= 1.0 - 0.11 * Math.pow(t, 1.38);

          // 1) نحت تجويف العينين (Orbital Sockets) ليستقر فيهما مجسم العين 3D بانسيابية
          [-1, 1].forEach((side) => {
            const dx = (x - side * eyeX) / (0.036 * this.cfg.eyes.scaleX);
            const dy = (y - eyeY) / (0.025 * this.cfg.eyes.scaleY);
            const d2 = dx * dx + dy * dy;
            if (d2 < 1.0) {
              const socketDepth = Math.pow(1.0 - d2, 1.4) * 0.014;
              z -= socketDepth;
            }
          });

          // 2) نحت جسر الأنف وأرنبة الأنف البارزة في المنتصف
          const noseBridgeX = Math.abs(x) / 0.016;
          const noseBridgeY = (y + 0.024) / 0.032;
          if (noseBridgeX < 1.0 && noseBridgeY > -0.7 && noseBridgeY < 0.9) {
            const profileY = Math.cos(noseBridgeY * Math.PI * 0.55);
            const profileX = 1.0 - noseBridgeX * noseBridgeX;
            z += f.noseProminence * Math.max(0, profileY) * profileX;
          }

          // 3) نحت بروز الشفة العلوية والسفلية
          const mouthX = Math.abs(x) / 0.032;
          const upperLipY = Math.abs(y + 0.068) / 0.009;
          const lowerLipY = Math.abs(y + 0.083) / 0.010;
          if (mouthX < 1.0 && upperLipY < 1.0) {
            z += 0.0055 * (1 - mouthX * mouthX) * (1 - upperLipY * upperLipY);
          }
          if (mouthX < 0.85 && lowerLipY < 1.0) {
            z += 0.0045 * (1 - mouthX * mouthX) * (1 - lowerLipY * lowerLipY);
          }

          // 4) نحت الذقن الأنثوي الدقيق في الأسفل
          if (t > 0.62) {
            const chinT = (t - 0.62) / 0.38;
            const centerMask = Math.max(0, 1 - Math.abs(x) / 0.052);
            z += 0.011 * f.chinSharpness * chinT * centerMask;
            y -= 0.011 * f.chinSharpness * chinT;
          }
        } else {
          // مؤخرة الرأس والرقبة
          z *= 1.0 - 0.25 * Math.pow(t, 1.15);
        }
      }

      pos.setXYZ(i, x, y, z);

      const angle = Math.atan2(x, z);
      const u = 0.5 + (angle / (Math.PI * 0.88)) * 0.5;
      const v = 0.50 + (y / (ry * 2.04)) * 0.92;
      uv.setXY(i, THREE.MathUtils.clamp(u, 0.01, 0.99), THREE.MathUtils.clamp(v, 0.01, 0.99));
    }

    geo.computeVertexNormals();
    return geo;
  }

  buildHeadAndFace() {
    const skinTex = this.art.createSkinFaceTexture(this.cfg.skin);
    const skinMat = this.art.createToon(0xffffff, {
      map: skinTex,
      emissiveMap: skinTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.22
    });
    const pureSkinMat = this.art.createToon(this.cfg.skin.baseColor);
    const innerEarMat = this.art.createToon(this.cfg.skin.shadeColor);

    // 1. مجسم الرأس 3D المنحوت
    const headGeo = this.createSculptedHeadGeometry();
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.castShadow = true;
    this.art.addOutline(headMesh, 0.0034);
    this.headGroup.add(headMesh);

    // 2. الأذنان 3D المنحوتتان (صيوان + تجويف داخلي)
    [-1, 1].forEach((side) => {
      const ear = build3DAnimeEarMesh(side, pureSkinMat, innerEarMat);
      ear.group.scale.setScalar(this.cfg.faceShape.earScale);
      ear.group.position.set(side * (this.cfg.faceShape.headWidth - 0.004), -0.014, -0.008);
      this.art.addOutline(ear.mainMesh, 0.0024);
      this.headGroup.add(ear.group);
    });

    // 3. بناء العينين 3D المنفصلتين (Sclera + Iris + Pupil + Catchlights + Lashes + Eyelids)
    const eyeCfg = this.cfg.eyes;
    const irisTex = this.art.createAnimeIrisTexture(eyeCfg);
    const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const irisMat = new THREE.MeshBasicMaterial({ map: irisTex, transparent: true });
    const pupilMat = new THREE.MeshBasicMaterial({ color: eyeCfg.pupilColor });
    const highlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const lashMat = new THREE.MeshBasicMaterial({ color: 0x1b0f14 });
    const browMat = this.art.createToon(this.cfg.hair.deepColor);

    [-1, 1].forEach((side) => {
      const eyeSocketGroup = new THREE.Group();
      const baseZ = this.cfg.faceShape.headDepth - 0.016;
      eyeSocketGroup.position.set(side * eyeCfg.spacing, 0.008, baseZ);
      eyeSocketGroup.rotation.y = side * 0.24;
      eyeSocketGroup.rotation.z = side * eyeCfg.tilt;
      eyeSocketGroup.scale.set(eyeCfg.scaleX, eyeCfg.scaleY, 1.0);
      this.headGroup.add(eyeSocketGroup);

      // أ) صلبة العين البيضاء 3D (Sclera Shell)
      const scleraGeo = new THREE.SphereGeometry(0.025, 24, 18, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.28, Math.PI * 0.44);
      scleraGeo.rotateY(-Math.PI / 2);
      scleraGeo.scale(1.18, 0.86, 0.55);
      const scleraMesh = new THREE.Mesh(scleraGeo, scleraMat);
      eyeSocketGroup.add(scleraMesh);

      // ب) مجموعة القزحية والبؤبؤ والانعكاسات المتحركة 3D
      const irisAssembly = new THREE.Group();
      irisAssembly.position.set(0, -0.001, 0.0132);
      eyeSocketGroup.add(irisAssembly);

      // قرص القزحية 3D بحلقات ماكيما القرمزية
      const irisGeo = new THREE.CircleGeometry(0.0138, 32);
      const irisMesh = new THREE.Mesh(irisGeo, irisMat);
      irisAssembly.add(irisMesh);

      // البؤبؤ 3D المنفصل
      const pupilGeo = new THREE.CircleGeometry(0.0138 * eyeCfg.pupilScale, 20);
      const pupilMesh = new THREE.Mesh(pupilGeo, pupilMat);
      pupilMesh.position.z = 0.0006;
      irisAssembly.add(pupilMesh);

      // نقطتا الإضاءة البيضاوان 3D (Catchlights)
      const mainHighlight = new THREE.Mesh(new THREE.CircleGeometry(0.0036, 14), highlightMat);
      mainHighlight.scale.set(1.25, 0.88, 1);
      mainHighlight.rotation.z = -0.35;
      mainHighlight.position.set(-0.0046, 0.0046, 0.0012);
      irisAssembly.add(mainHighlight);

      const subHighlight = new THREE.Mesh(new THREE.CircleGeometry(0.0016, 10), highlightMat);
      subHighlight.position.set(0.0045, -0.0042, 0.0012);
      irisAssembly.add(subHighlight);

      // ج) الرمش العلوي 3D المنحوت + الجفن المتحرك للرمش
      const upperEyelidGroup = new THREE.Group();
      upperEyelidGroup.position.set(0, 0.011, 0.0145);
      eyeSocketGroup.add(upperEyelidGroup);

      // الرمش العلوي 3D السميك المحدد للعين
      const upperLashMesh = build3DHairStrandMesh(
        [
          new THREE.Vector3(-side * 0.025, -0.008, -0.003),
          new THREE.Vector3(-side * 0.010,  0.003,  0.002),
          new THREE.Vector3( side * 0.010,  0.004,  0.002),
          new THREE.Vector3( side * 0.028, -0.005, -0.004)
        ],
        0.0034,
        0.0022,
        lashMat,
        14,
        1.0
      );
      upperEyelidGroup.add(upperLashMesh);

      // جفن جلدي 3D ينزل ليغطي العين أثناء الرمش
      const lidCoverGeo = new THREE.SphereGeometry(0.026, 20, 12, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.22, Math.PI * 0.42);
      lidCoverGeo.rotateY(-Math.PI / 2);
      lidCoverGeo.scale(1.22, 0.88, 0.58);
      const lidCoverMesh = new THREE.Mesh(lidCoverGeo, pureSkinMat);
      lidCoverMesh.position.set(0, -0.011, -0.014);
      lidCoverMesh.scale.y = 0.05; // مطوي في الأعلى عندما تكون العين مفتوحة
      upperEyelidGroup.add(lidCoverMesh);

      // د) الرمش السفلي وثنية الجفن المزدوج 3D
      const lowerLashMesh = build3DHairStrandMesh(
        [
          new THREE.Vector3(-side * 0.018, -0.012, 0.011),
          new THREE.Vector3(0, -0.014, 0.0135),
          new THREE.Vector3(side * 0.018, -0.011, 0.011)
        ],
        0.0012,
        0.0010,
        lashMat,
        10,
        0.8
      );
      eyeSocketGroup.add(lowerLashMesh);

      const creaseMesh = build3DHairStrandMesh(
        [
          new THREE.Vector3(-side * 0.019, 0.015, 0.012),
          new THREE.Vector3(0, 0.019, 0.0145),
          new THREE.Vector3(side * 0.019, 0.015, 0.012)
        ],
        0.0009,
        0.0008,
        innerEarMat,
        10,
        0.8
      );
      eyeSocketGroup.add(creaseMesh);

      // هـ) الحاجب 3D المنحوت
      const browPivot = new THREE.Group();
      browPivot.position.set(side * (eyeCfg.spacing + 0.002), 0.036, baseZ + 0.006);
      browPivot.rotation.y = side * 0.22;
      this.headGroup.add(browPivot);

      const browMesh = build3DHairStrandMesh(
        [
          new THREE.Vector3(-side * 0.022, -0.002, 0.002),
          new THREE.Vector3(0, 0.0025, 0.004),
          new THREE.Vector3(side * 0.024, -0.003, 0.000)
        ],
        0.0022,
        0.0016,
        browMat,
        12,
        0.9
      );
      browPivot.add(browMesh);

      this.eyes.push({ side, irisAssembly, upperEyelidGroup, lidCoverMesh });
      this.brows.push({ side, pivot: browPivot, baseY: 0.036 });
    });

    // 4. الفم 3D المتحرك (شفة علوية 3D + تجويف الفم + شفة سفلية 3D)
    const mouthZ = this.cfg.faceShape.headDepth - 0.015;
    this.mouthGroup = new THREE.Group();
    this.mouthGroup.position.set(0, -0.072, mouthZ);
    this.headGroup.add(this.mouthGroup);

    const lipLineMat = new THREE.MeshBasicMaterial({ color: 0x7f2d38 });
    const innerMouthMat = new THREE.MeshBasicMaterial({ color: 0x581822 });
    const tongueMat = new THREE.MeshBasicMaterial({ color: 0xe11d48 });

    // خط الشفة العلوية 3D (مقوّس بابتسامة ماكيما الهادئة)
    this.upperLipMesh = build3DHairStrandMesh(
      [
        new THREE.Vector3(-0.017,  0.0025, -0.002),
        new THREE.Vector3(-0.008, -0.0005,  0.002),
        new THREE.Vector3( 0.000, -0.0012,  0.003),
        new THREE.Vector3( 0.008, -0.0005,  0.002),
        new THREE.Vector3( 0.017,  0.0025, -0.002)
      ],
      0.0014,
      0.0012,
      lipLineMat,
      14,
      0.9
    );
    this.mouthGroup.add(this.upperLipMesh);

    // الفك / الشفة السفلية المتحركة عند الكلام وإطلاق القدرات
    this.lowerLipPivot = new THREE.Group();
    this.mouthGroup.add(this.lowerLipPivot);

    this.mouthCavity = new THREE.Mesh(new THREE.CircleGeometry(0.011, 16), innerMouthMat);
    this.mouthCavity.scale.set(1.25, 0.05, 1);
    this.mouthCavity.position.set(0, -0.002, 0.0005);
    this.lowerLipPivot.add(this.mouthCavity);

    this.tongueMesh = new THREE.Mesh(new THREE.CircleGeometry(0.0065, 12), tongueMat);
    this.tongueMesh.position.set(0, -0.004, 0.001);
    this.tongueMesh.visible = false;
    this.lowerLipPivot.add(this.tongueMesh);

    this.lowerLipLine = build3DHairStrandMesh(
      [
        new THREE.Vector3(-0.014,  0.0015, -0.001),
        new THREE.Vector3( 0.000, -0.0018,  0.0025),
        new THREE.Vector3( 0.014,  0.0015, -0.001)
      ],
      0.0011,
      0.0010,
      lipLineMat,
      12,
      0.9
    );
    this.lowerLipPivot.add(this.lowerLipLine);
  }

  setExpression(exprName, mouthOpen = 0) {
    this.expression = exprName;
    this.mouthOpenTarget = THREE.MathUtils.clamp(mouthOpen, 0, 1);
  }

  update(dt, time) {
    // 1. تحديث الرمش الطبيعي التلقائي كل ~3.5 ثانية
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkTimer = 2.8 + Math.random() * 2.4;
      this.blinkProgress = 0.001;
    }

    if (this.blinkProgress > 0) {
      this.blinkProgress += dt * 7.5; // رمشة سريعة وطبيعية (0.13 ثانية)
      if (this.blinkProgress >= 1.0) {
        this.blinkProgress = 0;
        this.blinkValue = 0;
      } else {
        this.blinkValue = Math.sin(this.blinkProgress * Math.PI);
      }
    }

    // 2. حركة بؤبؤ العين الدقيقة (Eye Saccades)
    this.eyeSaccadeTimer -= dt;
    if (this.eyeSaccadeTimer <= 0) {
      this.eyeSaccadeTimer = 1.4 + Math.random() * 2.0;
      if (this.expression === 'COMBAT' || this.expression === 'POWER') {
        this.eyeLookOffset.set(0, 0.0008); // تركيز حاد للأمام
      } else {
        this.eyeLookOffset.set((Math.random() - 0.5) * 0.0022, (Math.random() - 0.5) * 0.0015);
      }
    }

    const lidSquint = this.expression === 'COMBAT' ? 0.16 : (this.expression === 'HURT' ? 0.85 : 0);
    const effectiveBlink = Math.max(this.blinkValue, lidSquint);

    this.eyes.forEach((eye) => {
      eye.irisAssembly.position.x = THREE.MathUtils.lerp(eye.irisAssembly.position.x, this.eyeLookOffset.x, 0.2);
      eye.irisAssembly.position.y = THREE.MathUtils.lerp(eye.irisAssembly.position.y, -0.001 + this.eyeLookOffset.y, 0.2);

      // تحريك الرمش والجفن 3D
      eye.upperEyelidGroup.position.y = THREE.MathUtils.lerp(0.011, -0.007, effectiveBlink);
      eye.lidCoverMesh.scale.y = THREE.MathUtils.lerp(0.05, 0.88, effectiveBlink);
    });

    // 3. تحديث تعابير الحواجب 3D
    this.brows.forEach((b) => {
      let targetRotZ = b.side * -0.04;
      let targetY = b.baseY;
      if (this.expression === 'COMBAT') {
        targetRotZ = b.side * 0.16; // حواجب جادة حادة
        targetY = b.baseY - 0.004;
      } else if (this.expression === 'POWER') {
        targetRotZ = b.side * 0.10;
        targetY = b.baseY + 0.003;
      } else if (this.expression === 'HURT') {
        targetRotZ = b.side * -0.18;
        targetY = b.baseY - 0.002;
      }
      b.pivot.rotation.z = THREE.MathUtils.lerp(b.pivot.rotation.z, targetRotZ, 0.18);
      b.pivot.position.y = THREE.MathUtils.lerp(b.pivot.position.y, targetY, 0.18);
    });

    // 4. حركة الفم 3D (ابتسامة هادئة أو نطق "بانغ!" / تعويذة السيطرة)
    let dynamicMouth = this.mouthOpenTarget;
    if (this.expression === 'POWER') {
      dynamicMouth = Math.max(0.45, 0.55 + Math.sin(time * 24) * 0.35);
    }
    this.mouthOpenCurrent = THREE.MathUtils.lerp(this.mouthOpenCurrent, dynamicMouth, 0.28);

    if (this.mouthOpenCurrent > 0.04) {
      this.mouthCavity.scale.y = this.mouthOpenCurrent * 0.65;
      this.tongueMesh.visible = this.mouthOpenCurrent > 0.35;
      this.lowerLipLine.position.y = -this.mouthOpenCurrent * 0.0075;
    } else {
      this.mouthCavity.scale.y = 0.02;
      this.tongueMesh.visible = false;
      this.lowerLipLine.position.y = 0;
    }
  }
}

// ============================================================================
// 5. نظام بناء الشعر ثلاثي الأبعاد متعدد الطبقات (Layered 3D Anime Hair)
// ============================================================================
class AnimeHairBuilder3D {
  constructor(artFactory, config) {
    this.art = artFactory;
    this.cfg = config;
    this.hairRoot = new THREE.Group();
    this.sideLocks = [];
    this.braidSegments = [];
    this.braidRoot = null;
    this.ahogePivot = null;
  }

  build() {
    const hCfg = this.cfg.hair;
    const fCfg = this.cfg.faceShape;
    const mainMat = this.art.createToon(hCfg.baseColor);
    const deepMat = this.art.createToon(hCfg.deepColor);
    const highMat = this.art.createToon(hCfg.highlightColor);
    const bandMat = this.art.createToon(this.cfg.outfit.tieColor);

    const rx = fCfg.headWidth * 1.06;
    const ry = fCfg.headHeight * 1.05;
    const rz = fCfg.headDepth * 1.07;

    // 1. قبة الشعر الأساسية المحيطة بالجمجمة (Skull Hair Cap)
    const capGeo = new THREE.SphereGeometry(1, 40, 28, 0, Math.PI * 2, 0, Math.PI * 0.68);
    capGeo.scale(rx, ry, rz);
    const capMesh = new THREE.Mesh(capGeo, mainMat);
    capMesh.position.set(0, 0.014, -0.014);
    capMesh.rotation.x = -0.25;
    capMesh.castShadow = true;
    this.art.addOutline(capMesh, 0.0036);
    this.hairRoot.add(capMesh);

    // 2. الطبقة الأمامية: غرة الأنمي المنحوتة بخصلات 3D منفصلة (Layered Front Bangs)
    const bangLayouts = [
      { ang: -0.58, len: 0.165, w: 0.022, thick: 0.011, mat: deepMat, zPush: 0.008 },
      { ang: -0.40, len: 0.142, w: 0.025, thick: 0.012, mat: mainMat, zPush: 0.013 },
      { ang: -0.22, len: 0.125, w: 0.023, thick: 0.012, mat: highMat, zPush: 0.015 },
      { ang: -0.07, len: 0.106, w: 0.017, thick: 0.010, mat: mainMat, zPush: 0.015 },
      { ang:  0.07, len: 0.112, w: 0.018, thick: 0.010, mat: mainMat, zPush: 0.015 },
      { ang:  0.23, len: 0.128, w: 0.024, thick: 0.012, mat: highMat, zPush: 0.015 },
      { ang:  0.41, len: 0.145, w: 0.025, thick: 0.012, mat: mainMat, zPush: 0.013 },
      { ang:  0.59, len: 0.168, w: 0.022, thick: 0.011, mat: deepMat, zPush: 0.008 }
    ];

    bangLayouts.forEach((b) => {
      const sinA = Math.sin(b.ang);
      const cosA = Math.cos(b.ang);
      const rootPt = new THREE.Vector3(sinA * (rx * 0.55), ry * 0.88, cosA * (rz * 0.55));
      const midPt = new THREE.Vector3(sinA * (rx * 0.96), ry * 0.48, cosA * (rz + b.zPush));
      const tipPt = new THREE.Vector3(sinA * (rx * 0.90), ry * 0.88 - b.len, cosA * (rz + b.zPush * 0.85));

      const strand = build3DHairStrandMesh([rootPt, midPt, tipPt], b.w, b.thick, b.mat, 14, 1.15);
      this.art.addOutline(strand, 0.0026);
      this.hairRoot.add(strand);
    });

    // 3. الطبقة الجانبية: الخصلتان الطويلتان المؤطرتان للوجه (Face-Framing Side Locks)
    [-1, 1].forEach((side) => {
      const lockPivot = new THREE.Group();
      lockPivot.position.set(side * (rx * 0.92), 0.045, rz * 0.34);
      this.hairRoot.add(lockPivot);

      const lockStrand = build3DHairStrandMesh(
        [
          new THREE.Vector3(0, 0.02, 0),
          new THREE.Vector3(side * 0.012, -0.10, 0.018),
          new THREE.Vector3(side * 0.004, -0.24, 0.024),
          new THREE.Vector3(side * -0.012, -0.36, 0.016)
        ],
        0.022,
        0.013,
        mainMat,
        18,
        1.1
      );
      this.art.addOutline(lockStrand, 0.0028);
      lockPivot.add(lockStrand);

      // خصلة فرعية رفيعة بجانبها لمزيد من العمق
      const innerLock = build3DHairStrandMesh(
        [
          new THREE.Vector3(side * -0.006, 0.01, 0.006),
          new THREE.Vector3(side * 0.004, -0.11, 0.022),
          new THREE.Vector3(side * -0.008, -0.27, 0.018)
        ],
        0.012,
        0.008,
        highMat,
        14,
        1.0
      );
      this.art.addOutline(innerLock, 0.0022);
      lockPivot.add(innerLock);

      this.sideLocks.push(lockPivot);
    });

    // 4. الطبقة الخلفية: خصلات الرقبة + الضفيرة المفصلية الطويلة (أو التسريحة المختارة)
    // خصلات خلفية تغطي مؤخرة الرأس بطبقات أنمي متدرجة
    for (let k = -3; k <= 3; k++) {
      const ang = Math.PI + k * 0.28;
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      const backClump = build3DHairStrandMesh(
        [
          new THREE.Vector3(sinA * (rx * 0.65), ry * 0.72, cosA * (rz * 0.65)),
          new THREE.Vector3(sinA * (rx * 1.02), 0.0, cosA * (rz * 1.04)),
          new THREE.Vector3(sinA * (rx * 0.85), -0.12, cosA * (rz * 0.96))
        ],
        0.032,
        0.015,
        k % 2 === 0 ? mainMat : deepMat,
        14,
        1.0
      );
      this.art.addOutline(backClump, 0.0026);
      this.hairRoot.add(backClump);
    }

    // الضفيرة الخلفية الطويلة المتعددة المفاصل (Makima's Iconic Long Braid)
    const braidRoot = new THREE.Group();
    braidRoot.position.set(0, -0.045, -(rz * 0.98));
    this.hairRoot.add(braidRoot);
    this.braidRoot = braidRoot;

    // شريط الربط الأسود عند أعلى الضفيرة
    const topBand = buildSculptedLoftMesh(
      [
        { y: -0.012, rx: 0.028, rz: 0.024 },
        { y:  0.012, rx: 0.028, rz: 0.024 }
      ],
      16,
      bandMat
    );
    braidRoot.add(topBand);

    let parentJoint = braidRoot;
    this.braidSegments = [];
    const segCount = hCfg.style === 'SHORT_BOB' ? 3 : (hCfg.braidLength || 12);

    for (let s = 0; s < segCount; s++) {
      const segPivot = new THREE.Group();
      segPivot.position.y = s === 0 ? -0.016 : -0.060;
      parentJoint.add(segPivot);

      const t = s / Math.max(1, segCount - 1);
      const clumpW = THREE.MathUtils.lerp(0.028, 0.010, t);
      const clumpT = THREE.MathUtils.lerp(0.018, 0.007, t);

      if (hCfg.style === 'LONG_FLOWING' || hCfg.style === 'SHORT_BOB') {
        // خصلات شعر منسدلة عريضة
        const flowStrand = build3DHairStrandMesh(
          [
            new THREE.Vector3(0, 0.01, 0),
            new THREE.Vector3(0, -0.035, -0.006),
            new THREE.Vector3(0, -0.075, 0)
          ],
          clumpW * 2.4,
          clumpT,
          s % 2 === 0 ? mainMat : deepMat,
          10,
          1.0
        );
        this.art.addOutline(flowStrand, 0.0025);
        segPivot.add(flowStrand);
      } else {
        // جديلة ضفيرة مزدوجة 3D متداخلة
        [-1, 1].forEach((side) => {
          const plaitMesh = build3DHairStrandMesh(
            [
              new THREE.Vector3(side * clumpW * 0.48, 0.012, 0.004),
              new THREE.Vector3(side * clumpW * 0.15, -0.032, -0.006),
              new THREE.Vector3(-side * clumpW * 0.35, -0.068, 0.002)
            ],
            clumpW * 0.78,
            clumpT,
            (s + (side > 0 ? 1 : 0)) % 2 === 0 ? mainMat : deepMat,
            10,
            1.1
          );
          this.art.addOutline(plaitMesh, 0.0024);
          segPivot.add(plaitMesh);
        });

        // ربطة طرف الضفيرة السوداء
        if (s === segCount - 2 && segCount > 4) {
          const endTie = buildSculptedLoftMesh(
            [
              { y: -0.056, rx: clumpW * 0.72, rz: clumpT * 0.85 },
              { y: -0.044, rx: clumpW * 0.76, rz: clumpT * 0.88 }
            ],
            14,
            bandMat
          );
          segPivot.add(endTie);
        }
      }

      this.braidSegments.push(segPivot);
      parentJoint = segPivot;
    }

    // 5. خصلة شعر علوية دقيقة (Ahoge / Stray Strand)
    this.ahogePivot = new THREE.Group();
    this.ahogePivot.position.set(0, ry * 0.98, -0.01);
    this.hairRoot.add(this.ahogePivot);

    const ahogeMesh = build3DHairStrandMesh(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-0.012, 0.032, -0.015),
        new THREE.Vector3(0.016, 0.048, -0.035)
      ],
      0.007,
      0.004,
      highMat,
      10,
      1.0
    );
    this.art.addOutline(ahogeMesh, 0.002);
    this.ahogePivot.add(ahogeMesh);

    return this.hairRoot;
  }
}

// ============================================================================
// 6. مولد الشخصية الكاملة القابلة للتخصيص والتوافق مع اللعبة (MakimaCharacter)
// ============================================================================
export class MakimaCharacter {
  constructor(scene, artFactory = null, initialConfig = null) {
    this.scene = scene;
    this.art = artFactory || new AnimeArtFactory();
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.config = this.mergeConfig(CHARACTER_PRESETS.MAKIMA, initialConfig || {});
    this.joints = {};
    this.faceRig = null;
    this.hairBuilder = null;
    this.coatSkirtPanels = [];
    this.rightFingerGroup = null;
    this.rightIndexFinger = null;

    this.customMixer = null;
    this.customActions = {};
    this.isCustomGLB = false;
    this.proceduralRoot = null;

    this.buildCharacter();
  }

  mergeConfig(base, override) {
    return {
      ...base,
      ...override,
      faceShape: { ...base.faceShape, ...(override.faceShape || {}) },
      eyes: { ...base.eyes, ...(override.eyes || {}) },
      hair: { ...base.hair, ...(override.hair || {}) },
      skin: { ...base.skin, ...(override.skin || {}) },
      proportions: { ...base.proportions, ...(override.proportions || {}) },
      outfit: { ...base.outfit, ...(override.outfit || {}) }
    };
  }

  // إعادة بناء الشخصية بأي إعدادات مخصصة أو قالب جديد (Procedural Customization)
  customize(newConfig = {}, presetName = null) {
    const base = presetName && CHARACTER_PRESETS[presetName] ? CHARACTER_PRESETS[presetName] : this.config;
    this.config = this.mergeConfig(base, newConfig);

    if (this.proceduralRoot) {
      this.proceduralRoot.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material && obj.material !== this.art.outlineMat) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      this.root.remove(this.proceduralRoot);
    }

    const wasCoatVisible = this.joints.coat ? this.joints.coat.visible : false;
    const wasHaloVisible = this.joints.backHalo ? this.joints.backHalo.visible : false;

    this.buildCharacter();

    if (this.joints.coat) this.joints.coat.visible = wasCoatVisible;
    if (this.joints.backHalo) this.joints.backHalo.visible = wasHaloVisible;
  }

  buildCharacter() {
    const p = this.config.proportions;
    const out = this.config.outfit;

    const skinMat = this.art.createToon(this.config.skin.baseColor);
    const shirtMat = this.art.createToon(0xffffff, {
      map: this.art.createShirtTexture(out.shirtColor)
    });
    const slacksMat = this.art.createToon(0xffffff, {
      map: this.art.createSlacksTexture(out.slacksColor)
    });
    const tieMat = this.art.createToon(out.tieColor);
    const coatMat = this.art.createToon(out.coatColor);
    const coatTrimMat = this.art.createToon(0x2d3242);
    const shoeMat = this.art.createToon(out.shoeColor);
    const soleMat = this.art.createToon(out.soleColor);

    const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.18 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.22 });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xfff1f2,
      emissive: 0xdc2626,
      emissiveIntensity: 0.55,
      metalness: 0.9,
      roughness: 0.14
    });

    this.joints = {};

    // ========================================================================
    // 1. الحوض والخصر العالي (Anatomical Pelvis & High-Waisted Slacks)
    // ========================================================================
    const hips = new THREE.Group();
    hips.position.y = 1.03 * p.heightScale;
    hips.scale.setScalar(p.heightScale);
    this.root.add(hips);
    this.joints.hips = hips;
    this.proceduralRoot = hips;

    const hw = p.hipWidth;
    const ww = p.waistWidth;

    const pelvisMesh = buildSculptedLoftMesh(
      [
        { y: -0.13, rx: 0.146 * hw, rz: 0.106 * hw, backBias: 0.26, frontBias: 0.04, squareness: 0.14 },
        { y: -0.06, rx: 0.160 * hw, rz: 0.116 * hw, backBias: 0.30, frontBias: 0.05, squareness: 0.14 },
        { y:  0.01, rx: 0.152 * hw, rz: 0.110 * hw, backBias: 0.20, frontBias: 0.04, squareness: 0.14 },
        { y:  0.07, rx: 0.128 * ww, rz: 0.094 * ww, backBias: 0.10, frontBias: 0.02, squareness: 0.12 },
        { y:  0.12, rx: 0.108 * ww, rz: 0.082 * ww, backBias: 0.05, frontBias: 0.02, squareness: 0.10 }
      ],
      30,
      slacksMat
    );
    this.art.addOutline(pelvisMesh, 0.0036);
    hips.add(pelvisMesh);

    // الحزام الجلد والإبزيم المعدني
    const beltMesh = buildSculptedLoftMesh(
      [
        { y: 0.096, rx: 0.113 * ww, rz: 0.086 * ww, squareness: 0.12 },
        { y: 0.126, rx: 0.110 * ww, rz: 0.084 * ww, squareness: 0.12 }
      ],
      28,
      tieMat
    );
    hips.add(beltMesh);

    const buckleMesh = buildSculptedLoftMesh(
      [
        { y: 0.095, rx: 0.018, rz: 0.008, offsetZ: 0.086 * ww, squareness: 0.85 },
        { y: 0.127, rx: 0.018, rz: 0.008, offsetZ: 0.084 * ww, squareness: 0.85 }
      ],
      12,
      silverMat
    );
    hips.add(buckleMesh);

    // ========================================================================
    // 2. الجذع العلوي، الصدر، الياقة المطوية، وربطة العنق
    // ========================================================================
    const spine = new THREE.Group();
    spine.position.y = 0.11;
    hips.add(spine);
    this.joints.spine = spine;

    const sw = p.shoulderWidth;
    const bust = p.bustSize;

    const torsoMesh = buildSculptedLoftMesh(
      [
        { y: 0.00, rx: 0.106 * ww, rz: 0.080 * ww, backBias: 0.04, frontBias: 0.02, squareness: 0.12 },
        { y: 0.07, rx: 0.112 * ww, rz: 0.084 * ww, backBias: 0.06, frontBias: 0.06, squareness: 0.12 },
        { y: 0.14, rx: 0.122 * sw, rz: 0.092,      backBias: 0.08, frontBias: 0.18 * bust, squareness: 0.10 },
        { y: 0.21, rx: 0.132 * sw, rz: 0.100,      backBias: 0.10, frontBias: 0.36 * bust, squareness: 0.08 },
        { y: 0.27, rx: 0.140 * sw, rz: 0.096,      backBias: 0.12, frontBias: 0.22 * bust, squareness: 0.12 },
        { y: 0.33, rx: 0.148 * sw, rz: 0.086,      backBias: 0.10, frontBias: 0.06, squareness: 0.18 },
        { y: 0.37, rx: 0.062,      rz: 0.054,      backBias: 0.04, frontBias: 0.02, squareness: 0.05 }
      ],
      34,
      shirtMat
    );
    this.art.addOutline(torsoMesh, 0.0036);
    spine.add(torsoMesh);

    // ياقة القميص 3D المنحوتة
    const collarRing = buildSculptedLoftMesh(
      [
        { y: 0.358, rx: 0.064, rz: 0.056, offsetZ: 0.004 },
        { y: 0.394, rx: 0.056, rz: 0.048, offsetZ: 0.004 }
      ],
      24,
      shirtMat,
      { capTop: false, capBottom: false }
    );
    spine.add(collarRing);

    [-1, 1].forEach((side) => {
      const collarFlap = build3DHairStrandMesh(
        [
          new THREE.Vector3(side * 0.052, 0.388, 0.015),
          new THREE.Vector3(side * 0.042, 0.368, 0.052),
          new THREE.Vector3(side * 0.014, 0.348, 0.064)
        ],
        0.016,
        0.005,
        shirtMat,
        10,
        0.5
      );
      this.art.addOutline(collarFlap, 0.0022);
      spine.add(collarFlap);
    });

    // ربطة العنق السوداء 3D
    const tieKnot = buildSculptedLoftMesh(
      [
        { y: 0.338, rx: 0.011, rz: 0.009, offsetZ: 0.068, squareness: 0.6 },
        { y: 0.366, rx: 0.018, rz: 0.012, offsetZ: 0.066, squareness: 0.6 }
      ],
      14,
      tieMat
    );
    spine.add(tieKnot);

    const tiePivot = new THREE.Group();
    tiePivot.position.set(0, 0.338, 0.070);
    spine.add(tiePivot);
    this.joints.tie = tiePivot;

    const tieBlade = buildSculptedLoftMesh(
      [
        { y: -0.24, rx: 0.002, rz: 0.003, offsetZ: 0.024, squareness: 0.8 },
        { y: -0.21, rx: 0.022, rz: 0.005, offsetZ: 0.028, squareness: 0.8 },
        { y: -0.11, rx: 0.019, rz: 0.005, offsetZ: 0.038 * bust, squareness: 0.8 },
        { y:  0.00, rx: 0.011, rz: 0.005, offsetZ: 0.002, squareness: 0.8 }
      ],
      14,
      tieMat
    );
    this.art.addOutline(tieBlade, 0.0024);
    tiePivot.add(tieBlade);

    // هالة السيطرة القرمزية الذهبية خلف الظهر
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
    // 3. معطف صيادي الشياطين الطويل (Tailored Long Trench Coat)
    // ========================================================================
    const coatGroup = new THREE.Group();
    coatGroup.visible = false;
    spine.add(coatGroup);
    this.joints.coat = coatGroup;

    const coatUpper = buildSculptedLoftMesh(
      [
        { y: -0.02, rx: 0.124 * ww, rz: 0.096 * ww, backBias: 0.08, frontBias: 0.05, squareness: 0.16 },
        { y:  0.14, rx: 0.136 * sw, rz: 0.106,      backBias: 0.12, frontBias: 0.20 * bust, squareness: 0.14 },
        { y:  0.24, rx: 0.148 * sw, rz: 0.114,      backBias: 0.15, frontBias: 0.34 * bust, squareness: 0.14 },
        { y:  0.34, rx: 0.166 * sw, rz: 0.102,      backBias: 0.14, frontBias: 0.10, squareness: 0.22 },
        { y:  0.37, rx: 0.080,      rz: 0.070,      backBias: 0.06, frontBias: 0.04, squareness: 0.10 }
      ],
      32,
      coatMat
    );
    // إبقاء مقدمة المعطف مفتوحة لإظهار القميص وربطة العنق
    const cPos = coatUpper.geometry.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const vx = cPos.getX(i);
      const vz = cPos.getZ(i);
      if (vz > 0.02 && Math.abs(vx) < 0.054) {
        cPos.setX(i, vx < 0 ? -0.054 : 0.054);
      }
    }
    coatUpper.geometry.computeVertexNormals();
    this.art.addOutline(coatUpper, 0.0034);
    coatGroup.add(coatUpper);

    // ياقتا المعطف العريضتان + كتافيات الأكتاف 3D
    [-1, 1].forEach((side) => {
      const lapel = build3DHairStrandMesh(
        [
          new THREE.Vector3(side * 0.058, 0.365, 0.072),
          new THREE.Vector3(side * 0.072, 0.245, 0.128 * bust),
          new THREE.Vector3(side * 0.056, 0.135, 0.108)
        ],
        0.026,
        0.007,
        coatTrimMat,
        12,
        0.5
      );
      this.art.addOutline(lapel, 0.0024);
      coatGroup.add(lapel);

      const epaulette = build3DHairStrandMesh(
        [
          new THREE.Vector3(side * 0.082, 0.372, 0),
          new THREE.Vector3(side * 0.158 * sw, 0.345, 0)
        ],
        0.018,
        0.006,
        coatTrimMat,
        8,
        0.4
      );
      this.art.addOutline(epaulette, 0.0022);
      coatGroup.add(epaulette);

      const btn = buildSculptedLoftMesh(
        [
          { y: 0.366, rx: 0.007, rz: 0.007, offsetX: side * 0.095 },
          { y: 0.374, rx: 0.007, rz: 0.007, offsetX: side * 0.095 }
        ],
        10,
        goldMat
      );
      coatGroup.add(btn);
    });

    // ذيل المعطف الطويل المفصلي (3 ألواح 3D منحوتة تتحرك مع الهواء)
    this.coatSkirtPanels = [];
    const buildCoatPanel = (posX, posZ, halfW, rotY, baseTiltX, baseTiltZ) => {
      const pivot = new THREE.Group();
      pivot.position.set(posX, -0.01, posZ);
      coatGroup.add(pivot);

      const panelMesh = buildSculptedLoftMesh(
        [
          { y: -0.84, rx: halfW * 1.28, rz: 0.010, squareness: 0.85 },
          { y: -0.42, rx: halfW * 1.14, rz: 0.010, squareness: 0.85 },
          { y:  0.00, rx: halfW,        rz: 0.010, squareness: 0.85 }
        ],
        16,
        coatMat
      );
      this.art.addOutline(panelMesh, 0.003);
      pivot.add(panelMesh);

      pivot.rotation.set(baseTiltX, rotY, baseTiltZ);
      this.coatSkirtPanels.push({ pivot, baseTiltX, baseTiltZ });
    };

    buildCoatPanel(0, -0.104, 0.135 * ww, 0, 0.09, 0);
    buildCoatPanel(-0.126 * ww, 0.01, 0.105, Math.PI / 2, 0.05, 0.08);
    buildCoatPanel(0.126 * ww, 0.01, 0.105, -Math.PI / 2, 0.05, -0.08);

    // ========================================================================
    // 4. الرقبة، الرأس 3D، العيون، التعابير، والشعر 3D
    // ========================================================================
    const neck = new THREE.Group();
    neck.position.y = 0.375;
    spine.add(neck);
    this.joints.neck = neck;

    const neckMesh = buildSculptedLoftMesh(
      [
        { y: -0.01, rx: 0.047, rz: 0.045 },
        { y:  0.04, rx: 0.040, rz: 0.039 },
        { y:  0.09, rx: 0.042, rz: 0.041 }
      ],
      22,
      skinMat
    );
    this.art.addOutline(neckMesh, 0.0028);
    neck.add(neckMesh);

    const head = new THREE.Group();
    head.position.y = 0.082;
    neck.add(head);
    this.joints.head = head;

    // بناء مجسم الوجه والعيون 3D
    this.faceRig = new AnimeFaceRig3D(this.art, this.config);
    this.faceRig.headGroup.position.y = 0.154;
    head.add(this.faceRig.headGroup);

    // بناء مجسم الشعر 3D متعدد الطبقات
    this.hairBuilder = new AnimeHairBuilder3D(this.art, this.config);
    this.hairBuilder.hairRoot.position.y = 0.154;
    head.add(this.hairBuilder.hairRoot);

    this.joints.sideLockLeft = this.hairBuilder.sideLocks[0];
    this.joints.sideLockRight = this.hairBuilder.sideLocks[1];
    this.joints.braidRoot = this.hairBuilder.braidRoot;

    // ========================================================================
    // 5. الذراعان والأيدي ذات الأصابع 3D (مع إشارة إصبع "بانغ!" 👈)
    // ========================================================================
    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * (0.160 * sw), 0.332, 0);
      spine.add(shoulder);

      const upperArm = buildSculptedLoftMesh(
        [
          { y: -0.235, rx: 0.032, rz: 0.032 },
          { y: -0.120, rx: 0.038, rz: 0.038 },
          { y: -0.025, rx: 0.043, rz: 0.043 },
          { y:  0.015, rx: 0.034, rz: 0.034 }
        ],
        20,
        shirtMat
      );
      this.art.addOutline(upperArm, 0.003);
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.y = -0.235;
      shoulder.add(elbow);

      const forearm = buildSculptedLoftMesh(
        [
          { y: -0.225, rx: 0.027, rz: 0.025, squareness: 0.12 },
          { y: -0.195, rx: 0.031, rz: 0.029, squareness: 0.12 },
          { y: -0.100, rx: 0.031, rz: 0.030 },
          { y: -0.015, rx: 0.033, rz: 0.033 },
          { y:  0.015, rx: 0.028, rz: 0.028 }
        ],
        20,
        shirtMat
      );
      this.art.addOutline(forearm, 0.003);
      elbow.add(forearm);

      // اليد المنحوتة بأصابع 3D
      const hand = new THREE.Group();
      hand.position.y = -0.232;
      elbow.add(hand);

      const wrist = buildSculptedLoftMesh(
        [
          { y: -0.018, rx: 0.020, rz: 0.017 },
          { y:  0.012, rx: 0.019, rz: 0.017 }
        ],
        14,
        skinMat
      );
      hand.add(wrist);

      const palm = buildSculptedLoftMesh(
        [
          { y: -0.062, rx: 0.011, rz: 0.022, squareness: 0.35 },
          { y: -0.036, rx: 0.012, rz: 0.023, squareness: 0.35 },
          { y: -0.012, rx: 0.011, rz: 0.020, squareness: 0.30 }
        ],
        16,
        skinMat
      );
      this.art.addOutline(palm, 0.0022);
      hand.add(palm);

      // الأصابع الأربعة 3D (إبهام + سبابة مستقلة لإشارة بانغ + 3 أصابع)
      const indexPivot = new THREE.Group();
      indexPivot.position.set(0, -0.060, 0.016);
      hand.add(indexPivot);

      const indexFinger = buildSculptedLoftMesh(
        [
          { y: -0.044, rx: 0.0038, rz: 0.0038 },
          { y: -0.022, rx: 0.0046, rz: 0.0046 },
          { y:  0.000, rx: 0.0052, rz: 0.0052 }
        ],
        10,
        skinMat
      );
      indexPivot.add(indexFinger);

      const otherFingersPivot = new THREE.Group();
      otherFingersPivot.position.set(0, -0.060, 0.002);
      hand.add(otherFingersPivot);

      [-0.004, -0.011, -0.018].forEach((fz, idx) => {
        const len = idx === 0 ? 0.046 : (idx === 1 ? 0.043 : 0.036);
        const finger = buildSculptedLoftMesh(
          [
            { y: -len, rx: 0.0036, rz: 0.0036, offsetZ: fz },
            { y: -len * 0.5, rx: 0.0044, rz: 0.0044, offsetZ: fz },
            { y: 0, rx: 0.0050, rz: 0.0050, offsetZ: fz }
          ],
          10,
          skinMat
        );
        otherFingersPivot.add(finger);
      });

      const thumb = buildSculptedLoftMesh(
        [
          { y: -0.032, rx: 0.0045, rz: 0.0045 },
          { y: 0, rx: 0.0062, rz: 0.0062 }
        ],
        10,
        skinMat
      );
      thumb.position.set(side * -0.009, -0.032, 0.021);
      thumb.rotation.x = 0.42;
      hand.add(thumb);

      if (side === 1) {
        this.rightIndexFinger = indexPivot;
        this.rightFingerGroup = otherFingersPivot;
      }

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

    const hilt = buildSculptedLoftMesh(
      [
        { y: -0.12, rx: 0.015, rz: 0.015 },
        { y:  0.12, rx: 0.014, rz: 0.014 }
      ],
      14,
      tieMat
    );
    swordGroup.add(hilt);

    const guard = buildSculptedLoftMesh(
      [
        { y: 0.115, rx: 0.044, rz: 0.044 },
        { y: 0.128, rx: 0.044, rz: 0.044 }
      ],
      20,
      silverMat
    );
    swordGroup.add(guard);

    const blade = buildSculptedLoftMesh(
      [
        { y: 0.13, rx: 0.005, rz: 0.016, squareness: 0.8 },
        { y: 1.14, rx: 0.004, rz: 0.014, squareness: 0.8 },
        { y: 1.24, rx: 0.0005, rz: 0.001, squareness: 0.8 }
      ],
      12,
      bladeMat
    );
    swordGroup.add(blade);

    this.swordTipMarker = new THREE.Object3D();
    this.swordTipMarker.position.set(0, 1.20, 0);
    swordGroup.add(this.swordTipMarker);

    this.swordBaseMarker = new THREE.Object3D();
    this.swordBaseMarker.position.set(0, 0.16, 0);
    swordGroup.add(this.swordBaseMarker);

    // ========================================================================
    // 6. الساقان المنحوتتان والأحذية الرسمية 3D
    // ========================================================================
    const tt = p.thighThickness;

    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * (0.082 * hw), -0.04, 0);
      hips.add(hip);

      const thighMesh = buildSculptedLoftMesh(
        [
          { y: -0.44, rx: 0.049,      rz: 0.053,      frontBias: 0.08, backBias: 0.04, squareness: 0.08 },
          { y: -0.32, rx: 0.057 * tt, rz: 0.063 * tt, frontBias: 0.10, backBias: 0.08, squareness: 0.08 },
          { y: -0.18, rx: 0.071 * tt, rz: 0.079 * tt, frontBias: 0.12, backBias: 0.15, squareness: 0.08 },
          { y: -0.05, rx: 0.083 * tt, rz: 0.091 * tt, frontBias: 0.08, backBias: 0.20, squareness: 0.08 },
          { y:  0.03, rx: 0.078 * tt, rz: 0.086 * tt, frontBias: 0.04, backBias: 0.14, squareness: 0.08 }
        ],
        26,
        slacksMat
      );
      this.art.addOutline(thighMesh, 0.0034);
      hip.add(thighMesh);

      const knee = new THREE.Group();
      knee.position.y = -0.44;
      hip.add(knee);

      const calfMesh = buildSculptedLoftMesh(
        [
          { y: -0.45, rx: 0.035, rz: 0.041, frontBias: 0.06, backBias: 0.04, squareness: 0.14 },
          { y: -0.36, rx: 0.036, rz: 0.042, frontBias: 0.05, backBias: 0.06, squareness: 0.12 },
          { y: -0.22, rx: 0.046, rz: 0.053, frontBias: 0.04, backBias: 0.24, squareness: 0.08 },
          { y: -0.09, rx: 0.050, rz: 0.055, frontBias: 0.05, backBias: 0.16, squareness: 0.08 },
          { y:  0.02, rx: 0.047, rz: 0.050, frontBias: 0.06, backBias: 0.04, squareness: 0.08 }
        ],
        26,
        slacksMat
      );
      this.art.addOutline(calfMesh, 0.0034);
      knee.add(calfMesh);

      // الحذاء الرسمي المنحوت 3D
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(0, -0.46, 0);
      knee.add(shoeGroup);

      const shoeUpper = buildSculptedLoftMesh(
        [
          { y: -0.068, rx: 0.038, rz: 0.098, offsetZ: 0.046, frontBias: 0.24, squareness: 0.22 },
          { y: -0.034, rx: 0.035, rz: 0.088, offsetZ: 0.042, frontBias: 0.18, squareness: 0.18 },
          { y:  0.002, rx: 0.032, rz: 0.042, offsetZ: 0.004, frontBias: 0.05, squareness: 0.12 }
        ],
        22,
        shoeMat
      );
      this.art.addOutline(shoeUpper, 0.0028);
      shoeGroup.add(shoeUpper);

      const heelBlock = buildSculptedLoftMesh(
        [
          { y: -0.090, rx: 0.026, rz: 0.024, offsetZ: -0.020, squareness: 0.6 },
          { y: -0.068, rx: 0.028, rz: 0.026, offsetZ: -0.020, squareness: 0.6 }
        ],
        14,
        shoeMat
      );
      shoeGroup.add(heelBlock);

      const soleMesh = buildSculptedLoftMesh(
        [
          { y: -0.076, rx: 0.039, rz: 0.099, offsetZ: 0.046, frontBias: 0.24, squareness: 0.25 },
          { y: -0.068, rx: 0.039, rz: 0.099, offsetZ: 0.046, frontBias: 0.24, squareness: 0.25 }
        ],
        22,
        soleMat
      );
      shoeGroup.add(soleMesh);

      return { hip, knee };
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);
    this.joints.leftHip = leftLeg.hip;
    this.joints.leftKnee = leftLeg.knee;
    this.joints.rightHip = rightLeg.hip;
    this.joints.rightKnee = rightLeg.knee;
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

    // تحديث تعابير الوجه والرمش وحركة الفم 3D حسب حالة القتال
    if (this.faceRig) {
      if (state === 'BANG' || state === 'CHAINS' || state === 'CRUSH') {
        this.faceRig.setExpression('POWER', 0.75);
      } else if (state === 'ATTACK' || state === 'DASH') {
        this.faceRig.setExpression('COMBAT', 0.15);
      } else {
        this.faceRig.setExpression('CALM', 0);
      }
      this.faceRig.update(dt, time);
    }

    // تشكيل إشارة المسدس بالإصبع (👈) في اليد اليمنى عند تفعيل قدرة بانغ!
    if (this.rightFingerGroup && this.rightIndexFinger) {
      const isBang = state === 'BANG';
      this.rightFingerGroup.rotation.z = THREE.MathUtils.lerp(
        this.rightFingerGroup.rotation.z,
        isBang ? -1.45 : -0.18,
        lerpRate * 1.4
      );
      this.rightIndexFinger.rotation.z = THREE.MathUtils.lerp(
        this.rightIndexFinger.rotation.z,
        isBang ? 0.0 : -0.12,
        lerpRate * 1.4
      );
    }

    if (j.backHalo && j.backHalo.visible) {
      j.backHalo.rotation.z += 2.2 * dt;
    }

    j.sword.visible = (state !== 'BANG' && state !== 'CRUSH' && state !== 'CHAINS');

    const baseHipsY = 1.03 * this.config.proportions.heightScale;

    const target = {
      hipsY: baseHipsY,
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
      target.hipsY = baseHipsY + 0.02 + hoverBob;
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
      target.hipsY = baseHipsY + breath * 0.007;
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
      target.hipsY = baseHipsY - 0.005 + Math.abs(c) * 0.018;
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
      target.hipsY = baseHipsY - 0.02 + Math.abs(c) * 0.048;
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

    const lockSway = Math.sin(time * 3.6) * 0.035 + speedDrag * 0.18;
    if (j.sideLockLeft && j.sideLockRight) {
      j.sideLockLeft.rotation.x = THREE.MathUtils.lerp(j.sideLockLeft.rotation.x, lockSway, lerpRate * 0.7);
      j.sideLockRight.rotation.x = THREE.MathUtils.lerp(j.sideLockRight.rotation.x, lockSway, lerpRate * 0.7);
    }

    if (this.hairBuilder && this.hairBuilder.ahogePivot) {
      this.hairBuilder.ahogePivot.rotation.z = Math.sin(time * 4.4) * 0.14;
      this.hairBuilder.ahogePivot.rotation.x = -speedDrag * 0.45;
    }

    const baseBraidPitch = 0.08 + speedDrag * 0.85 + airDrag * 0.65;
    j.braidRoot.rotation.x = THREE.MathUtils.lerp(j.braidRoot.rotation.x, baseBraidPitch, lerpRate * 0.65);
    j.braidRoot.rotation.z = THREE.MathUtils.lerp(
      j.braidRoot.rotation.z,
      Math.sin(time * 4.2) * (0.05 + moveSpeedRatio * 0.14 + (isLevitating ? 0.08 : 0)),
      lerpRate * 0.65
    );

    const segs = this.hairBuilder ? this.hairBuilder.braidSegments : [];
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const wave = Math.sin(time * 5.5 - i * 0.52) * (0.04 + moveSpeedRatio * 0.07);
      const dragPerSeg = (speedDrag * 0.11) * (1 - i / Math.max(1, segs.length));
      seg.rotation.x = THREE.MathUtils.lerp(seg.rotation.x, dragPerSeg + wave * 0.4, lerpRate * 0.6);
      seg.rotation.z = THREE.MathUtils.lerp(seg.rotation.z, wave, lerpRate * 0.6);
    }

    if (j.coat && j.coat.visible && this.coatSkirtPanels.length > 0) {
      const coatBillow = speedDrag * 0.48 + Math.sin(time * 4.5) * 0.04;
      this.coatSkirtPanels.forEach((p, idx) => {
        if (idx === 0) {
          p.pivot.rotation.x = THREE.MathUtils.lerp(p.pivot.rotation.x, p.baseTiltX + coatBillow, lerpRate * 0.75);
        } else {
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

// ============================================================================
// 7. فئة المولّد الإجرائي العام لإنشاء أي شخصية أنمي 3D جديدة في اللعبة
// ============================================================================
export class AnimeCharacterGenerator {
  constructor(scene, artFactory = null) {
    this.scene = scene;
    this.art = artFactory || new AnimeArtFactory();
  }

  generate(customConfig = {}, presetName = 'MAKIMA') {
    const base = CHARACTER_PRESETS[presetName] || CHARACTER_PRESETS.MAKIMA;
    return new MakimaCharacter(this.scene, this.art, {
      ...base,
      ...customConfig
    });
  }
}
