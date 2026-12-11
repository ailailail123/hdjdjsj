// ============================================================================
// character.js — نظام شخصيات الأنمي 3D فائق الأداء (60+ FPS Anime Cel-Shaded 3D)
//               مدمج الهندسة (Batched Geometry) لمنع الشاشة السوداء والتعليق
// ============================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ============================================================================
// 1. أدوات الدمج الهندسي والنحت السريع (Fast Geometry Batching & Lofting)
// ============================================================================

/**
 * دمج عدة مجسمات ثابتة في BufferGeometry واحد لتقليل Draw Calls بنسبة 90%
 * وضمان 60+ إطار في الثانية على الهواتف والآيباد
 */
function mergeStaticEntries(entries) {
  const prepared = [];
  let totalVerts = 0;

  for (let i = 0; i < entries.length; i++) {
    const { geo, pos, rot, scale, matIndex = 0 } = entries[i];
    if (!geo) continue;

    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const matrix = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(
      rot ? new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0) : new THREE.Euler()
    );
    const p = pos ? new THREE.Vector3(pos[0] || 0, pos[1] || 0, pos[2] || 0) : new THREE.Vector3();
    const s = scale
      ? (typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(scale[0] || 1, scale[1] || 1, scale[2] || 1))
      : new THREE.Vector3(1, 1, 1);

    matrix.compose(p, q, s);
    g.applyMatrix4(matrix);

    if (!g.attributes.normal) g.computeVertexNormals();
    const count = g.attributes.position.count;
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }

    prepared.push({ g, count, matIndex });
    totalVerts += count;
  }

  const merged = new THREE.BufferGeometry();
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (let i = 0; i < prepared.length; i++) {
    const { g, count, matIndex } = prepared[i];
    positions.set(g.attributes.position.array, offset * 3);
    normals.set(g.attributes.normal.array, offset * 3);
    uvs.set(g.attributes.uv.array, offset * 2);
    merged.addGroup(offset, count, matIndex);
    offset += count;
    g.dispose();
  }

  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return merged;
}

/**
 * إنشاء حافة تحديد الأنمي (Normal-Extruded Outline) خفيفة وسريعة
 */
function createNormalOutlineGeometry(sourceGeo, thickness = 0.0036) {
  const geo = sourceGeo.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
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
 * بناء هندسة عضوية أو ملبسية 3D من مقاطع تشريحية غير متماثلة
 */
function createSculptedLoftGeometry(slices, radialSegs, options = {}) {
  const { capTop = true, capBottom = true, uvScaleU = 1, uvScaleV = 1 } = options;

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

      positions.push(offX + sinT * xScale, s.y, offZ + cosT * zScale);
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
  return geo;
}

/**
 * توليد هندسة خصلة شعر أنمي 3D بمقطع ماسي حاد وأطراف مدببة
 */
function create3DHairStrandGeometry(controlPoints, maxHalfWidth, maxThickness, segments = 10, ridgeSharpness = 1.0) {
  const curve = new THREE.CatmullRomCurve3(controlPoints);
  const ringProfileCount = 6;
  const positions = [];
  const uvs = [];
  const indices = [];
  const upRef = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();

    let normal = new THREE.Vector3().crossVectors(tangent, upRef);
    if (normal.lengthSq() < 0.0001) normal.set(1, 0, 0);
    else normal.normalize();
    const binormal = new THREE.Vector3().crossVectors(normal, tangent).normalize();

    const rootTaper = Math.min(1, t * 5.0 + 0.35);
    const tipTaper = Math.pow(Math.max(0, 1 - t), 0.72);
    const w = maxHalfWidth * rootTaper * tipTaper;
    const thick = maxThickness * rootTaper * tipTaper;

    const profile = [
      { u: 0.0,  x: 0,        y: thick * 0.95 * ridgeSharpness },
      { u: 0.22, x: w,        y: thick * 0.12 },
      { u: 0.42, x: w * 0.55, y: -thick * 0.55 },
      { u: 0.58, x: -w * 0.55, y: -thick * 0.55 },
      { u: 0.78, x: -w,       y: thick * 0.12 },
      { u: 1.0,  x: 0,        y: thick * 0.95 * ridgeSharpness }
    ];

    for (let j = 0; j < ringProfileCount; j++) {
      const p = profile[j];
      positions.push(
        pt.x + normal.x * p.x + binormal.x * p.y,
        pt.y + normal.y * p.x + binormal.y * p.y,
        pt.z + normal.z * p.x + binormal.z * p.y
      );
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
  return geo;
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
      braidLength: 9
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
      soleColor: 0x881337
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
      soleColor: 0x0284c7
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
      braidLength: 8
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
      soleColor: 0xe11d48
    }
  }
};

// ============================================================================
// 3. مصنع الخامات الفنية والقزحية عالية الدقة (AnimeArtFactory)
// ============================================================================
export class AnimeArtFactory {
  constructor() {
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

  addOutline(mesh, thickness = 0.0036) {
    if (!mesh || !mesh.geometry) return null;
    const outGeo = createNormalOutlineGeometry(mesh.geometry, thickness);
    const outMesh = new THREE.Mesh(outGeo, this.outlineMat);
    outMesh.renderOrder = -1;
    outMesh.castShadow = false;
    outMesh.receiveShadow = false;
    mesh.add(outMesh);
    return outMesh;
  }

  createAnimeIrisTexture(eyeCfg) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.48;

    const irisGrad = ctx.createLinearGradient(0, cy - r, 0, cy + r);
    irisGrad.addColorStop(0.0, eyeCfg.ringColor || '#78350f');
    irisGrad.addColorStop(0.38, eyeCfg.irisTopColor || '#eab308');
    irisGrad.addColorStop(0.82, eyeCfg.irisBottomColor || '#fef08a');
    irisGrad.addColorStop(1.0, '#ffffff');

    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.25, cy + Math.sin(a) * r * 0.25);
      ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
      ctx.stroke();
    }

    if (eyeCfg.hasConcentricRings) {
      ctx.strokeStyle = eyeCfg.ringColor || '#991b1b';
      ctx.lineWidth = 4.2;
      [0.36, 0.62, 0.86].forEach((ratio) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r * ratio, 0, Math.PI * 2);
        ctx.stroke();
      });
    }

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

  createSkinFaceTexture(skinCfg) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const baseHex = '#' + new THREE.Color(skinCfg.baseColor).getHexString();
    const shadeHex = '#' + new THREE.Color(skinCfg.shadeColor).getHexString();
    const blushHex = '#' + new THREE.Color(skinCfg.blushColor).getHexString();

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    const rad = ctx.createRadialGradient(128, 125, 35, 128, 128, 127);
    rad.addColorStop(0, 'rgba(255,255,255,0)');
    rad.addColorStop(0.75, 'rgba(0,0,0,0)');
    rad.addColorStop(1, shadeHex);
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);
    ctx.globalAlpha = 1.0;

    [93, 163].forEach((bx) => {
      const blush = ctx.createRadialGradient(bx, 141, 1, bx, 141, 17);
      blush.addColorStop(0, blushHex);
      blush.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.arc(bx, 141, 17, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1.0;

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  createShirtTexture(shirtHex = 0xf8fafc) {
    const w = 256;
    const h = 256;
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
      ctx.fillRect(cx - 5, 0, 10, h);
      for (let by = 24; by < h - 15; by += 36) {
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.arc(cx, by + 1, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, by, 2.5, 0, Math.PI * 2);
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

  createSlacksTexture(slacksHex = 0x1a1d26) {
    const w = 256;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#' + new THREE.Color(slacksHex).getHexString();
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 2;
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
// 4. نظام الرأس والوجه والعيون 3D المدمج (Batched AnimeFaceRig3D)
// ============================================================================
class AnimeFaceRig3D {
  constructor(artFactory, config) {
    this.art = artFactory;
    this.cfg = config;
    this.headGroup = new THREE.Group();

    this.eyes = [];
    this.brows = [];

    this.blinkTimer = 2.4;
    this.blinkProgress = 0;
    this.blinkValue = 0;
    this.eyeLookOffset = new THREE.Vector2(0, 0);
    this.eyeSaccadeTimer = 1.5;
    this.mouthOpenTarget = 0;
    this.mouthOpenCurrent = 0;
    this.expression = 'CALM';

    this.buildHeadAndFace();
  }

  createSculptedHeadGeometry() {
    const f = this.cfg.faceShape;
    const rx = f.headWidth;
    const ry = f.headHeight;
    const rz = f.headDepth;

    // 40x30 مقطع سلس وخفيف جداً على GPU (أقل بـ 4 أضعاف من السابق مع نفس النعومة)
    const geo = new THREE.SphereGeometry(1, 40, 30);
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
        const templeTaper = 1.0 - 0.045 * Math.sin(ny * Math.PI);
        x *= templeTaper;
        z *= 1.03;
      } else {
        const t = Math.min(1, -ny);
        const jawCurve = Math.pow(t, 1.32);
        const jawTaper = 1.0 - (1.0 - f.jawWidth * 0.85) * jawCurve;
        x *= jawTaper;

        if (z > 0) {
          z *= 1.0 - 0.11 * Math.pow(t, 1.38);

          // تجاويف العينين
          [-1, 1].forEach((side) => {
            const dx = (x - side * eyeX) / (0.036 * this.cfg.eyes.scaleX);
            const dy = (y - eyeY) / (0.025 * this.cfg.eyes.scaleY);
            const d2 = dx * dx + dy * dy;
            if (d2 < 1.0) {
              z -= Math.pow(1.0 - d2, 1.4) * 0.014;
            }
          });

          // جسر الأنف وأرنبة الأنف 3D
          const noseBridgeX = Math.abs(x) / 0.016;
          const noseBridgeY = (y + 0.024) / 0.032;
          if (noseBridgeX < 1.0 && noseBridgeY > -0.7 && noseBridgeY < 0.9) {
            const profileY = Math.cos(noseBridgeY * Math.PI * 0.55);
            const profileX = 1.0 - noseBridgeX * noseBridgeX;
            z += f.noseProminence * Math.max(0, profileY) * profileX;
          }

          // الشفة العلوية والسفلية
          const mouthX = Math.abs(x) / 0.032;
          const upperLipY = Math.abs(y + 0.068) / 0.009;
          const lowerLipY = Math.abs(y + 0.083) / 0.010;
          if (mouthX < 1.0 && upperLipY < 1.0) {
            z += 0.0055 * (1 - mouthX * mouthX) * (1 - upperLipY * upperLipY);
          }
          if (mouthX < 0.85 && lowerLipY < 1.0) {
            z += 0.0045 * (1 - mouthX * mouthX) * (1 - lowerLipY * lowerLipY);
          }

          // الذقن الأنثوي الدقيق
          if (t > 0.62) {
            const chinT = (t - 0.62) / 0.38;
            const centerMask = Math.max(0, 1 - Math.abs(x) / 0.052);
            z += 0.011 * f.chinSharpness * chinT * centerMask;
            y -= 0.011 * f.chinSharpness * chinT;
          }
        } else {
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

    // 1. دمج الرأس + الأذنين اليمنى واليسرى في مجسم واحد (1 Draw Call)
    const headGeo = this.createSculptedHeadGeometry();
    const earOuterGeo = createSculptedLoftGeometry(
      [
        { y: -0.024, rx: 0.006, rz: 0.010, offsetX: 0.002 },
        { y: -0.012, rx: 0.009, rz: 0.015, offsetX: 0.005 },
        { y:  0.004, rx: 0.011, rz: 0.018, offsetX: 0.008 },
        { y:  0.020, rx: 0.010, rz: 0.016, offsetX: 0.007 },
        { y:  0.030, rx: 0.005, rz: 0.009, offsetX: 0.003 }
      ],
      10
    );
    const earInnerGeo = createSculptedLoftGeometry(
      [
        { y: -0.012, rx: 0.004, rz: 0.007 },
        { y:  0.004, rx: 0.006, rz: 0.010 },
        { y:  0.018, rx: 0.004, rz: 0.008 }
      ],
      8
    );

    const es = this.cfg.faceShape.earScale;
    const earX = this.cfg.faceShape.headWidth - 0.004;

    const mergedHeadGeo = mergeStaticEntries([
      { geo: headGeo, matIndex: 0 },
      { geo: earOuterGeo, pos: [-earX, -0.014, -0.008], rot: [0, 0.38, 0.14], scale: [-es, es, es], matIndex: 1 },
      { geo: earOuterGeo, pos: [ earX, -0.014, -0.008], rot: [0, -0.38, -0.14], scale: [es, es, es], matIndex: 1 },
      { geo: earInnerGeo, pos: [-earX - 0.006, -0.012, -0.005], rot: [0, 0.38, 0.14], scale: es, matIndex: 2 },
      { geo: earInnerGeo, pos: [ earX + 0.006, -0.012, -0.005], rot: [0, -0.38, -0.14], scale: es, matIndex: 2 }
    ]);
    headGeo.dispose();
    earOuterGeo.dispose();
    earInnerGeo.dispose();

    const headMesh = new THREE.Mesh(mergedHeadGeo, [skinMat, pureSkinMat, innerEarMat]);
    headMesh.castShadow = true;
    this.art.addOutline(headMesh, 0.0034);
    this.headGroup.add(headMesh);

    // 2. بناء العينين 3D مع منع Z-Fighting
    const eyeCfg = this.cfg.eyes;
    const irisTex = this.art.createAnimeIrisTexture(eyeCfg);
    const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const irisMat = new THREE.MeshBasicMaterial({ map: irisTex, transparent: true, depthWrite: false });
    const pupilMat = new THREE.MeshBasicMaterial({ color: eyeCfg.pupilColor, depthWrite: false });
    const highlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false });
    const lashMat = new THREE.MeshBasicMaterial({ color: 0x1b0f14 });
    const browMat = this.art.createToon(this.cfg.hair.deepColor);
    const lipLineMat = new THREE.MeshBasicMaterial({ color: 0x7f2d38 });

    const baseZ = this.cfg.faceShape.headDepth - 0.016;
    const staticFaceDetails = [];

    // هندسة بؤبؤ + نقطتي اللمعان مدمجة لكل عين
    const pupilAndHighlightsGeo = mergeStaticEntries([
      { geo: new THREE.CircleGeometry(0.0138 * eyeCfg.pupilScale, 16), pos: [0, 0, 0.0005], matIndex: 0 },
      { geo: new THREE.CircleGeometry(0.0036, 12), pos: [-0.0046, 0.0046, 0.001], rot: [0, 0, -0.35], scale: [1.25, 0.88, 1], matIndex: 1 },
      { geo: new THREE.CircleGeometry(0.0016, 10), pos: [0.0045, -0.0042, 0.001], matIndex: 1 }
    ]);

    [-1, 1].forEach((side) => {
      const eyeSocketGroup = new THREE.Group();
      eyeSocketGroup.position.set(side * eyeCfg.spacing, 0.008, baseZ);
      eyeSocketGroup.rotation.y = side * 0.24;
      eyeSocketGroup.rotation.z = side * eyeCfg.tilt;
      eyeSocketGroup.scale.set(eyeCfg.scaleX, eyeCfg.scaleY, 1.0);
      this.headGroup.add(eyeSocketGroup);

      // صلبة العين
      const scleraGeo = new THREE.SphereGeometry(0.025, 16, 12, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.28, Math.PI * 0.44);
      scleraGeo.rotateY(-Math.PI / 2);
      scleraGeo.scale(1.18, 0.86, 0.55);
      eyeSocketGroup.add(new THREE.Mesh(scleraGeo, scleraMat));

      // مجموعة القزحية + البؤبؤ + الانعكاسات المتحركة
      const irisAssembly = new THREE.Group();
      irisAssembly.position.set(0, -0.001, 0.0132);
      eyeSocketGroup.add(irisAssembly);

      irisAssembly.add(new THREE.Mesh(new THREE.CircleGeometry(0.0138, 24), irisMat));
      irisAssembly.add(new THREE.Mesh(pupilAndHighlightsGeo, [pupilMat, highlightMat]));

      // الرمش العلوي + الجفن المتحرك للرمش
      const upperEyelidGroup = new THREE.Group();
      upperEyelidGroup.position.set(0, 0.011, 0.0145);
      eyeSocketGroup.add(upperEyelidGroup);

      const upperLashGeo = create3DHairStrandGeometry(
        [
          new THREE.Vector3(-side * 0.025, -0.008, -0.003),
          new THREE.Vector3(-side * 0.010,  0.003,  0.002),
          new THREE.Vector3( side * 0.010,  0.004,  0.002),
          new THREE.Vector3( side * 0.028, -0.005, -0.004)
        ],
        0.0034,
        0.0022,
        10,
        1.0
      );
      upperEyelidGroup.add(new THREE.Mesh(upperLashGeo, lashMat));

      const lidCoverGeo = new THREE.SphereGeometry(0.026, 14, 10, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.22, Math.PI * 0.42);
      lidCoverGeo.rotateY(-Math.PI / 2);
      lidCoverGeo.scale(1.22, 0.88, 0.58);
      const lidCoverMesh = new THREE.Mesh(lidCoverGeo, pureSkinMat);
      lidCoverMesh.position.set(0, -0.011, -0.014);
      lidCoverMesh.scale.y = 0.05;
      upperEyelidGroup.add(lidCoverMesh);

      // الرمش السفلي وثنية الجفن المزدوج 3D
      const lowerLashGeo = create3DHairStrandGeometry(
        [
          new THREE.Vector3(-side * 0.018, -0.012, 0.011),
          new THREE.Vector3(0, -0.014, 0.0135),
          new THREE.Vector3(side * 0.018, -0.011, 0.011)
        ],
        0.0012,
        0.0010,
        8,
        0.8
      );
      eyeSocketGroup.add(new THREE.Mesh(lowerLashGeo, lashMat));

      const creaseGeo = create3DHairStrandGeometry(
        [
          new THREE.Vector3(-side * 0.019, 0.015, 0.012),
          new THREE.Vector3(0, 0.019, 0.0145),
          new THREE.Vector3(side * 0.019, 0.015, 0.012)
        ],
        0.0009,
        0.0008,
        8,
        0.8
      );
      eyeSocketGroup.add(new THREE.Mesh(creaseGeo, innerEarMat));

      // الحاجب 3D
      const browPivot = new THREE.Group();
      browPivot.position.set(side * (eyeCfg.spacing + 0.002), 0.036, baseZ + 0.006);
      browPivot.rotation.y = side * 0.22;
      this.headGroup.add(browPivot);

      const browGeo = create3DHairStrandGeometry(
        [
          new THREE.Vector3(-side * 0.022, -0.002, 0.002),
          new THREE.Vector3(0, 0.0025, 0.004),
          new THREE.Vector3(side * 0.024, -0.003, 0.000)
        ],
        0.0022,
        0.0016,
        8,
        0.9
      );
      browPivot.add(new THREE.Mesh(browGeo, browMat));

      this.eyes.push({ side, irisAssembly, upperEyelidGroup, lidCoverMesh });
      this.brows.push({ side, pivot: browPivot, baseY: 0.036 });
    });

    // 3. الفم 3D المتحرك
    const mouthZ = this.cfg.faceShape.headDepth - 0.015;
    this.mouthGroup = new THREE.Group();
    this.mouthGroup.position.set(0, -0.072, mouthZ);
    this.headGroup.add(this.mouthGroup);

    const upperLipGeo = create3DHairStrandGeometry(
      [
        new THREE.Vector3(-0.017,  0.0025, -0.002),
        new THREE.Vector3(-0.008, -0.0005,  0.002),
        new THREE.Vector3( 0.000, -0.0012,  0.003),
        new THREE.Vector3( 0.008, -0.0005,  0.002),
        new THREE.Vector3( 0.017,  0.0025, -0.002)
      ],
      0.0014,
      0.0012,
      10,
      0.9
    );
    this.mouthGroup.add(new THREE.Mesh(upperLipGeo, lipLineMat));

    this.lowerLipPivot = new THREE.Group();
    this.mouthGroup.add(this.lowerLipPivot);

    this.mouthCavity = new THREE.Mesh(
      new THREE.CircleGeometry(0.011, 14),
      new THREE.MeshBasicMaterial({ color: 0x581822, depthWrite: false })
    );
    this.mouthCavity.scale.set(1.25, 0.05, 1);
    this.mouthCavity.position.set(0, -0.002, 0.0005);
    this.lowerLipPivot.add(this.mouthCavity);

    this.tongueMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.0065, 10),
      new THREE.MeshBasicMaterial({ color: 0xe11d48, depthWrite: false })
    );
    this.tongueMesh.position.set(0, -0.004, 0.001);
    this.tongueMesh.visible = false;
    this.lowerLipPivot.add(this.tongueMesh);

    const lowerLipGeo = create3DHairStrandGeometry(
      [
        new THREE.Vector3(-0.014,  0.0015, -0.001),
        new THREE.Vector3( 0.000, -0.0018,  0.0025),
        new THREE.Vector3( 0.014,  0.0015, -0.001)
      ],
      0.0011,
      0.0010,
      8,
      0.9
    );
    this.lowerLipPivot.add(new THREE.Mesh(lowerLipGeo, lipLineMat));
  }

  setExpression(exprName, mouthOpen = 0) {
    this.expression = exprName;
    this.mouthOpenTarget = THREE.MathUtils.clamp(mouthOpen, 0, 1);
  }

  update(dt, time) {
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkTimer = 2.8 + Math.random() * 2.4;
      this.blinkProgress = 0.001;
    }

    if (this.blinkProgress > 0) {
      this.blinkProgress += dt * 7.5;
      if (this.blinkProgress >= 1.0) {
        this.blinkProgress = 0;
        this.blinkValue = 0;
      } else {
        this.blinkValue = Math.sin(this.blinkProgress * Math.PI);
      }
    }

    this.eyeSaccadeTimer -= dt;
    if (this.eyeSaccadeTimer <= 0) {
      this.eyeSaccadeTimer = 1.4 + Math.random() * 2.0;
      if (this.expression === 'COMBAT' || this.expression === 'POWER') {
        this.eyeLookOffset.set(0, 0.0008);
      } else {
        this.eyeLookOffset.set((Math.random() - 0.5) * 0.0022, (Math.random() - 0.5) * 0.0015);
      }
    }

    const lidSquint = this.expression === 'COMBAT' ? 0.16 : (this.expression === 'HURT' ? 0.85 : 0);
    const effectiveBlink = Math.max(this.blinkValue, lidSquint);

    this.eyes.forEach((eye) => {
      eye.irisAssembly.position.x = THREE.MathUtils.lerp(eye.irisAssembly.position.x, this.eyeLookOffset.x, 0.2);
      eye.irisAssembly.position.y = THREE.MathUtils.lerp(eye.irisAssembly.position.y, -0.001 + this.eyeLookOffset.y, 0.2);
      eye.upperEyelidGroup.position.y = THREE.MathUtils.lerp(0.011, -0.007, effectiveBlink);
      eye.lidCoverMesh.scale.y = THREE.MathUtils.lerp(0.05, 0.88, effectiveBlink);
    });

    this.brows.forEach((b) => {
      let targetRotZ = b.side * -0.04;
      let targetY = b.baseY;
      if (this.expression === 'COMBAT') {
        targetRotZ = b.side * 0.16;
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
// 5. نظام بناء الشعر 3D المدمج (Batched Layered 3D Anime Hair)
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

    // 1. دمج قبة الشعر + جميع خصلات الغرة + الخصلات الخلفية في مجسم واحد (1 Draw Call + 1 Outline)
    const staticHairEntries = [];

    const capGeo = new THREE.SphereGeometry(1, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.68);
    capGeo.scale(rx, ry, rz);
    staticHairEntries.push({
      geo: capGeo,
      pos: [0, 0.014, -0.014],
      rot: [-0.25, 0, 0],
      matIndex: 0
    });

    const bangLayouts = [
      { ang: -0.58, len: 0.165, w: 0.022, thick: 0.011, matIdx: 1, zPush: 0.008 },
      { ang: -0.40, len: 0.142, w: 0.025, thick: 0.012, matIdx: 0, zPush: 0.013 },
      { ang: -0.22, len: 0.125, w: 0.023, thick: 0.012, matIdx: 2, zPush: 0.015 },
      { ang: -0.07, len: 0.106, w: 0.017, thick: 0.010, matIdx: 0, zPush: 0.015 },
      { ang:  0.07, len: 0.112, w: 0.018, thick: 0.010, matIdx: 0, zPush: 0.015 },
      { ang:  0.23, len: 0.128, w: 0.024, thick: 0.012, matIdx: 2, zPush: 0.015 },
      { ang:  0.41, len: 0.145, w: 0.025, thick: 0.012, matIdx: 0, zPush: 0.013 },
      { ang:  0.59, len: 0.168, w: 0.022, thick: 0.011, matIdx: 1, zPush: 0.008 }
    ];

    bangLayouts.forEach((b) => {
      const sinA = Math.sin(b.ang);
      const cosA = Math.cos(b.ang);
      const strandGeo = create3DHairStrandGeometry(
        [
          new THREE.Vector3(sinA * (rx * 0.55), ry * 0.88, cosA * (rz * 0.55)),
          new THREE.Vector3(sinA * (rx * 0.96), ry * 0.48, cosA * (rz + b.zPush)),
          new THREE.Vector3(sinA * (rx * 0.90), ry * 0.88 - b.len, cosA * (rz + b.zPush * 0.85))
        ],
        b.w,
        b.thick,
        9,
        1.15
      );
      staticHairEntries.push({ geo: strandGeo, matIndex: b.matIdx });
    });

    for (let k = -3; k <= 3; k++) {
      const ang = Math.PI + k * 0.28;
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      const backClumpGeo = create3DHairStrandGeometry(
        [
          new THREE.Vector3(sinA * (rx * 0.65), ry * 0.72, cosA * (rz * 0.65)),
          new THREE.Vector3(sinA * (rx * 1.02), 0.0, cosA * (rz * 1.04)),
          new THREE.Vector3(sinA * (rx * 0.85), -0.12, cosA * (rz * 0.96))
        ],
        0.032,
        0.015,
        8,
        1.0
      );
      staticHairEntries.push({ geo: backClumpGeo, matIndex: k % 2 === 0 ? 0 : 1 });
    }

    const mergedCrownGeo = mergeStaticEntries(staticHairEntries);
    staticHairEntries.forEach((e) => e.geo.dispose());

    const crownMesh = new THREE.Mesh(mergedCrownGeo, [mainMat, deepMat, highMat]);
    crownMesh.castShadow = true;
    this.art.addOutline(crownMesh, 0.0032);
    this.hairRoot.add(crownMesh);

    // 2. الخصلتان الجانبيتان الطويلتان المؤطرتان للوجه (مدمجة كل جهة في مجسم واحد)
    [-1, 1].forEach((side) => {
      const lockPivot = new THREE.Group();
      lockPivot.position.set(side * (rx * 0.92), 0.045, rz * 0.34);
      this.hairRoot.add(lockPivot);

      const mainLockGeo = create3DHairStrandGeometry(
        [
          new THREE.Vector3(0, 0.02, 0),
          new THREE.Vector3(side * 0.012, -0.10, 0.018),
          new THREE.Vector3(side * 0.004, -0.24, 0.024),
          new THREE.Vector3(side * -0.012, -0.36, 0.016)
        ],
        0.022,
        0.013,
        11,
        1.1
      );
      const innerLockGeo = create3DHairStrandGeometry(
        [
          new THREE.Vector3(side * -0.006, 0.01, 0.006),
          new THREE.Vector3(side * 0.004, -0.11, 0.022),
          new THREE.Vector3(side * -0.008, -0.27, 0.018)
        ],
        0.012,
        0.008,
        9,
        1.0
      );

      const mergedSideGeo = mergeStaticEntries([
        { geo: mainLockGeo, matIndex: 0 },
        { geo: innerLockGeo, matIndex: 1 }
      ]);
      mainLockGeo.dispose();
      innerLockGeo.dispose();

      const sideMesh = new THREE.Mesh(mergedSideGeo, [mainMat, highMat]);
      this.art.addOutline(sideMesh, 0.0026);
      lockPivot.add(sideMesh);

      this.sideLocks.push(lockPivot);
    });

    // 3. الضفيرة الخلفية المفصلية الطويلة (هندسة مشتركة فائقة السرعة)
    const braidRoot = new THREE.Group();
    braidRoot.position.set(0, -0.045, -(rz * 0.98));
    this.hairRoot.add(braidRoot);
    this.braidRoot = braidRoot;

    const topBandGeo = createSculptedLoftGeometry(
      [
        { y: -0.012, rx: 0.028, rz: 0.024 },
        { y:  0.012, rx: 0.028, rz: 0.024 }
      ],
      12
    );
    braidRoot.add(new THREE.Mesh(topBandGeo, bandMat));

    // بناء نموذج وحدة الضفيرة مرة واحدة ومشاركتها مع تصغير تدريجي
    const leftPlaitGeo = create3DHairStrandGeometry(
      [
        new THREE.Vector3(-0.013, 0.012, 0.004),
        new THREE.Vector3(-0.004, -0.032, -0.006),
        new THREE.Vector3(0.010, -0.068, 0.002)
      ],
      0.021,
      0.016,
      7,
      1.1
    );
    const rightPlaitGeo = create3DHairStrandGeometry(
      [
        new THREE.Vector3(0.013, 0.012, 0.004),
        new THREE.Vector3(0.004, -0.032, -0.006),
        new THREE.Vector3(-0.010, -0.068, 0.002)
      ],
      0.021,
      0.016,
      7,
      1.1
    );
    const sharedBraidUnitGeo = mergeStaticEntries([
      { geo: leftPlaitGeo, matIndex: 0 },
      { geo: rightPlaitGeo, matIndex: 1 }
    ]);
    leftPlaitGeo.dispose();
    rightPlaitGeo.dispose();

    const sharedFlowGeo = create3DHairStrandGeometry(
      [
        new THREE.Vector3(0, 0.01, 0),
        new THREE.Vector3(0, -0.035, -0.006),
        new THREE.Vector3(0, -0.075, 0)
      ],
      0.055,
      0.016,
      7,
      1.0
    );

    let parentJoint = braidRoot;
    this.braidSegments = [];
    const segCount = hCfg.style === 'SHORT_BOB' ? 2 : (hCfg.braidLength || 9);

    for (let s = 0; s < segCount; s++) {
      const segPivot = new THREE.Group();
      segPivot.position.y = s === 0 ? -0.016 : -0.062;
      parentJoint.add(segPivot);

      const t = s / Math.max(1, segCount - 1);
      const scaleXZ = THREE.MathUtils.lerp(1.0, 0.36, t);

      if (hCfg.style === 'LONG_FLOWING' || hCfg.style === 'SHORT_BOB') {
        const flowMesh = new THREE.Mesh(sharedFlowGeo, s % 2 === 0 ? mainMat : deepMat);
        flowMesh.scale.set(scaleXZ, 1, scaleXZ);
        segPivot.add(flowMesh);
      } else {
        const unitMesh = new THREE.Mesh(
          sharedBraidUnitGeo,
          s % 2 === 0 ? [mainMat, deepMat] : [deepMat, mainMat]
        );
        unitMesh.scale.set(scaleXZ, 1, scaleXZ);
        segPivot.add(unitMesh);

        if (s === segCount - 2 && segCount > 4) {
          const endTie = new THREE.Mesh(topBandGeo, bandMat);
          endTie.scale.set(scaleXZ * 0.72, 0.5, scaleXZ * 0.72);
          endTie.position.y = -0.050;
          segPivot.add(endTie);
        }
      }

      this.braidSegments.push(segPivot);
      parentJoint = segPivot;
    }

    // 4. خصلة شعر علوية دقيقة (Ahoge)
    this.ahogePivot = new THREE.Group();
    this.ahogePivot.position.set(0, ry * 0.98, -0.01);
    this.hairRoot.add(this.ahogePivot);

    const ahogeGeo = create3DHairStrandGeometry(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-0.012, 0.032, -0.015),
        new THREE.Vector3(0.016, 0.048, -0.035)
      ],
      0.007,
      0.004,
      7,
      1.0
    );
    this.ahogePivot.add(new THREE.Mesh(ahogeGeo, highMat));

    return this.hairRoot;
  }
}

// ============================================================================
// 6. مجسم ماكيما الكامل والمتوافق مع محرك اللعبة (MakimaCharacter)
// ============================================================================
export class MakimaCharacter {
  constructor(scene, artFactory = null, initialConfig = null) {
    this.scene = scene;
    this.art = artFactory || new AnimeArtFactory();
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.config = this.mergeConfig(CHARACTER_PRESETS.MAKIMA, initialConfig || {});
    this.joints = {};
    this.materials = {};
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

  customize(newConfig = {}, presetName = null) {
    const base = presetName && CHARACTER_PRESETS[presetName] ? CHARACTER_PRESETS[presetName] : this.config;
    this.config = this.mergeConfig(base, newConfig);

    if (this.proceduralRoot) {
      this.proceduralRoot.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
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
    const hairMainMat = this.art.createToon(this.config.hair.baseColor);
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

    // الاحتفاظ بـ this.materials لضمان التوافق التام مع main.js
    this.materials = { skinMat, hairMainMat, shirtMat, slacksMat, coatMat, bladeMat };
    this.joints = {};

    // ========================================================================
    // 1. الحوض + الحزام + الإبزيم (مدمجة في مجسم واحد)
    // ========================================================================
    const hips = new THREE.Group();
    hips.position.y = 1.03 * p.heightScale;
    hips.scale.setScalar(p.heightScale);
    this.root.add(hips);
    this.joints.hips = hips;
    this.proceduralRoot = hips;

    const hw = p.hipWidth;
    const ww = p.waistWidth;

    const pelvisGeo = createSculptedLoftGeometry(
      [
        { y: -0.13, rx: 0.146 * hw, rz: 0.106 * hw, backBias: 0.26, frontBias: 0.04, squareness: 0.14 },
        { y: -0.06, rx: 0.160 * hw, rz: 0.116 * hw, backBias: 0.30, frontBias: 0.05, squareness: 0.14 },
        { y:  0.01, rx: 0.152 * hw, rz: 0.110 * hw, backBias: 0.20, frontBias: 0.04, squareness: 0.14 },
        { y:  0.07, rx: 0.128 * ww, rz: 0.094 * ww, backBias: 0.10, frontBias: 0.02, squareness: 0.12 },
        { y:  0.12, rx: 0.108 * ww, rz: 0.082 * ww, backBias: 0.05, frontBias: 0.02, squareness: 0.10 }
      ],
      22
    );
    const beltGeo = createSculptedLoftGeometry(
      [
        { y: 0.096, rx: 0.113 * ww, rz: 0.086 * ww, squareness: 0.12 },
        { y: 0.126, rx: 0.110 * ww, rz: 0.084 * ww, squareness: 0.12 }
      ],
      20
    );
    const buckleGeo = createSculptedLoftGeometry(
      [
        { y: 0.095, rx: 0.018, rz: 0.008, offsetZ: 0.086 * ww, squareness: 0.85 },
        { y: 0.127, rx: 0.018, rz: 0.008, offsetZ: 0.084 * ww, squareness: 0.85 }
      ],
      10
    );

    const mergedPelvisGeo = mergeStaticEntries([
      { geo: pelvisGeo, matIndex: 0 },
      { geo: beltGeo, matIndex: 1 },
      { geo: buckleGeo, matIndex: 2 }
    ]);
    pelvisGeo.dispose();
    beltGeo.dispose();
    buckleGeo.dispose();

    const pelvisMesh = new THREE.Mesh(mergedPelvisGeo, [slacksMat, tieMat, silverMat]);
    pelvisMesh.castShadow = true;
    this.art.addOutline(pelvisMesh, 0.0034);
    hips.add(pelvisMesh);

    // ========================================================================
    // 2. الجذع العلوي + الصدر + الياقة + عقدة الربطة (مدمجة في مجسم واحد)
    // ========================================================================
    const spine = new THREE.Group();
    spine.position.y = 0.11;
    hips.add(spine);
    this.joints.spine = spine;

    const sw = p.shoulderWidth;
    const bust = p.bustSize;

    const torsoGeo = createSculptedLoftGeometry(
      [
        { y: 0.00, rx: 0.106 * ww, rz: 0.080 * ww, backBias: 0.04, frontBias: 0.02, squareness: 0.12 },
        { y: 0.07, rx: 0.112 * ww, rz: 0.084 * ww, backBias: 0.06, frontBias: 0.06, squareness: 0.12 },
        { y: 0.14, rx: 0.122 * sw, rz: 0.092,      backBias: 0.08, frontBias: 0.18 * bust, squareness: 0.10 },
        { y: 0.21, rx: 0.132 * sw, rz: 0.100,      backBias: 0.10, frontBias: 0.36 * bust, squareness: 0.08 },
        { y: 0.27, rx: 0.140 * sw, rz: 0.096,      backBias: 0.12, frontBias: 0.22 * bust, squareness: 0.12 },
        { y: 0.33, rx: 0.148 * sw, rz: 0.086,      backBias: 0.10, frontBias: 0.06, squareness: 0.18 },
        { y: 0.37, rx: 0.062,      rz: 0.054,      backBias: 0.04, frontBias: 0.02, squareness: 0.05 }
      ],
      24
    );
    const collarRingGeo = createSculptedLoftGeometry(
      [
        { y: 0.358, rx: 0.064, rz: 0.056, offsetZ: 0.004 },
        { y: 0.394, rx: 0.056, rz: 0.048, offsetZ: 0.004 }
      ],
      18,
      { capTop: false, capBottom: false }
    );
    const flapLGeo = create3DHairStrandGeometry(
      [
        new THREE.Vector3(-0.052, 0.388, 0.015),
        new THREE.Vector3(-0.042, 0.368, 0.052),
        new THREE.Vector3(-0.014, 0.348, 0.064)
      ],
      0.016,
      0.005,
      7,
      0.5
    );
    const flapRGeo = create3DHairStrandGeometry(
      [
        new THREE.Vector3(0.052, 0.388, 0.015),
        new THREE.Vector3(0.042, 0.368, 0.052),
        new THREE.Vector3(0.014, 0.348, 0.064)
      ],
      0.016,
      0.005,
      7,
      0.5
    );
    const tieKnotGeo = createSculptedLoftGeometry(
      [
        { y: 0.338, rx: 0.011, rz: 0.009, offsetZ: 0.068, squareness: 0.6 },
        { y: 0.366, rx: 0.018, rz: 0.012, offsetZ: 0.066, squareness: 0.6 }
      ],
      10
    );

    const mergedTorsoGeo = mergeStaticEntries([
      { geo: torsoGeo, matIndex: 0 },
      { geo: collarRingGeo, matIndex: 0 },
      { geo: flapLGeo, matIndex: 0 },
      { geo: flapRGeo, matIndex: 0 },
      { geo: tieKnotGeo, matIndex: 1 }
    ]);
    torsoGeo.dispose();
    collarRingGeo.dispose();
    flapLGeo.dispose();
    flapRGeo.dispose();
    tieKnotGeo.dispose();

    const torsoMesh = new THREE.Mesh(mergedTorsoGeo, [shirtMat, tieMat]);
    torsoMesh.castShadow = true;
    this.art.addOutline(torsoMesh, 0.0034);
    spine.add(torsoMesh);

    // ربطة العنق المتدلية المتحركة فيزيائياً
    const tiePivot = new THREE.Group();
    tiePivot.position.set(0, 0.338, 0.070);
    spine.add(tiePivot);
    this.joints.tie = tiePivot;

    const tieBladeGeo = createSculptedLoftGeometry(
      [
        { y: -0.24, rx: 0.002, rz: 0.003, offsetZ: 0.024, squareness: 0.8 },
        { y: -0.21, rx: 0.022, rz: 0.005, offsetZ: 0.028, squareness: 0.8 },
        { y: -0.11, rx: 0.019, rz: 0.005, offsetZ: 0.038 * bust, squareness: 0.8 },
        { y:  0.00, rx: 0.011, rz: 0.005, offsetZ: 0.002, squareness: 0.8 }
      ],
      10
    );
    const tieBladeMesh = new THREE.Mesh(tieBladeGeo, tieMat);
    this.art.addOutline(tieBladeMesh, 0.0022);
    tiePivot.add(tieBladeMesh);

    // هالة السيطرة القرمزية الذهبية
    const backHaloGroup = new THREE.Group();
    backHaloGroup.position.set(0, 0.36, -0.24);
    backHaloGroup.visible = false;
    spine.add(backHaloGroup);
    this.joints.backHalo = backHaloGroup;

    backHaloGroup.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.02, 8, 36),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      )
    );
    backHaloGroup.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.015, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      )
    );

    // ========================================================================
    // 3. معطف صيادي الشياطين الطويل (مدمج الجزء العلوي + الياقات + الكتافيات)
    // ========================================================================
    const coatGroup = new THREE.Group();
    coatGroup.visible = false;
    spine.add(coatGroup);
    this.joints.coat = coatGroup;

    const coatUpperGeo = createSculptedLoftGeometry(
      [
        { y: -0.02, rx: 0.124 * ww, rz: 0.096 * ww, backBias: 0.08, frontBias: 0.05, squareness: 0.16 },
        { y:  0.14, rx: 0.136 * sw, rz: 0.106,      backBias: 0.12, frontBias: 0.20 * bust, squareness: 0.14 },
        { y:  0.24, rx: 0.148 * sw, rz: 0.114,      backBias: 0.15, frontBias: 0.34 * bust, squareness: 0.14 },
        { y:  0.34, rx: 0.166 * sw, rz: 0.102,      backBias: 0.14, frontBias: 0.10, squareness: 0.22 },
        { y:  0.37, rx: 0.080,      rz: 0.070,      backBias: 0.06, frontBias: 0.04, squareness: 0.10 }
      ],
      24
    );
    const cPos = coatUpperGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const vx = cPos.getX(i);
      const vz = cPos.getZ(i);
      if (vz > 0.02 && Math.abs(vx) < 0.054) {
        cPos.setX(i, vx < 0 ? -0.054 : 0.054);
      }
    }
    coatUpperGeo.computeVertexNormals();

    const coatExtras = [{ geo: coatUpperGeo, matIndex: 0 }];
    [-1, 1].forEach((side) => {
      coatExtras.push({
        geo: create3DHairStrandGeometry(
          [
            new THREE.Vector3(side * 0.058, 0.365, 0.072),
            new THREE.Vector3(side * 0.072, 0.245, 0.128 * bust),
            new THREE.Vector3(side * 0.056, 0.135, 0.108)
          ],
          0.026,
          0.007,
          8,
          0.5
        ),
        matIndex: 1
      });
      coatExtras.push({
        geo: create3DHairStrandGeometry(
          [
            new THREE.Vector3(side * 0.082, 0.372, 0),
            new THREE.Vector3(side * 0.158 * sw, 0.345, 0)
          ],
          0.018,
          0.006,
          6,
          0.4
        ),
        matIndex: 1
      });
      coatExtras.push({
        geo: createSculptedLoftGeometry(
          [
            { y: 0.366, rx: 0.007, rz: 0.007, offsetX: side * 0.095 },
            { y: 0.374, rx: 0.007, rz: 0.007, offsetX: side * 0.095 }
          ],
          8
        ),
        matIndex: 2
      });
    });

    const mergedCoatBodice = mergeStaticEntries(coatExtras);
    coatExtras.forEach((e) => e.geo.dispose());

    const coatBodiceMesh = new THREE.Mesh(mergedCoatBodice, [coatMat, coatTrimMat, goldMat]);
    this.art.addOutline(coatBodiceMesh, 0.0032);
    coatGroup.add(coatBodiceMesh);

    // ذيل المعطف الطويل المفصلي (3 ألواح متحركة)
    this.coatSkirtPanels = [];
    const buildCoatPanel = (posX, posZ, halfW, rotY, baseTiltX, baseTiltZ) => {
      const pivot = new THREE.Group();
      pivot.position.set(posX, -0.01, posZ);
      coatGroup.add(pivot);

      const panelGeo = createSculptedLoftGeometry(
        [
          { y: -0.84, rx: halfW * 1.28, rz: 0.010, squareness: 0.85 },
          { y: -0.42, rx: halfW * 1.14, rz: 0.010, squareness: 0.85 },
          { y:  0.00, rx: halfW,        rz: 0.010, squareness: 0.85 }
        ],
        12
      );
      const panelMesh = new THREE.Mesh(panelGeo, coatMat);
      this.art.addOutline(panelMesh, 0.0028);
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

    const neckGeo = createSculptedLoftGeometry(
      [
        { y: -0.01, rx: 0.047, rz: 0.045 },
        { y:  0.04, rx: 0.040, rz: 0.039 },
        { y:  0.09, rx: 0.042, rz: 0.041 }
      ],
      16
    );
    const neckMesh = new THREE.Mesh(neckGeo, skinMat);
    this.art.addOutline(neckMesh, 0.0026);
    neck.add(neckMesh);

    const head = new THREE.Group();
    head.position.y = 0.082;
    neck.add(head);
    this.joints.head = head;

    this.faceRig = new AnimeFaceRig3D(this.art, this.config);
    this.faceRig.headGroup.position.y = 0.154;
    head.add(this.faceRig.headGroup);

    this.hairBuilder = new AnimeHairBuilder3D(this.art, this.config);
    this.hairBuilder.hairRoot.position.y = 0.154;
    head.add(this.hairBuilder.hairRoot);

    this.joints.sideLockLeft = this.hairBuilder.sideLocks[0];
    this.joints.sideLockRight = this.hairBuilder.sideLocks[1];
    this.joints.braidRoot = this.hairBuilder.braidRoot;

    // ========================================================================
    // 5. الذراعان والأيدي ذات الأصابع 3D المدمجة (مع إشارة "بانغ!" 👈)
    // ========================================================================
    const upperArmGeo = createSculptedLoftGeometry(
      [
        { y: -0.235, rx: 0.032, rz: 0.032 },
        { y: -0.120, rx: 0.038, rz: 0.038 },
        { y: -0.025, rx: 0.043, rz: 0.043 },
        { y:  0.015, rx: 0.034, rz: 0.034 }
      ],
      16
    );
    const forearmGeo = createSculptedLoftGeometry(
      [
        { y: -0.225, rx: 0.027, rz: 0.025, squareness: 0.12 },
        { y: -0.195, rx: 0.031, rz: 0.029, squareness: 0.12 },
        { y: -0.100, rx: 0.031, rz: 0.030 },
        { y: -0.015, rx: 0.033, rz: 0.033 },
        { y:  0.015, rx: 0.028, rz: 0.028 }
      ],
      16
    );
    const indexFingerGeo = createSculptedLoftGeometry(
      [
        { y: -0.044, rx: 0.0038, rz: 0.0038 },
        { y: -0.022, rx: 0.0046, rz: 0.0046 },
        { y:  0.000, rx: 0.0052, rz: 0.0052 }
      ],
      8
    );

    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * (0.160 * sw), 0.332, 0);
      spine.add(shoulder);

      const upperArm = new THREE.Mesh(upperArmGeo, shirtMat);
      upperArm.castShadow = true;
      this.art.addOutline(upperArm, 0.0028);
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.y = -0.235;
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(forearmGeo, shirtMat);
      forearm.castShadow = true;
      this.art.addOutline(forearm, 0.0028);
      elbow.add(forearm);

      const hand = new THREE.Group();
      hand.position.y = -0.232;
      elbow.add(hand);

      // دمج المعصم + الكف + الإبهام في مجسم واحد
      const wristGeo = createSculptedLoftGeometry(
        [
          { y: -0.018, rx: 0.020, rz: 0.017 },
          { y:  0.012, rx: 0.019, rz: 0.017 }
        ],
        10
      );
      const palmGeo = createSculptedLoftGeometry(
        [
          { y: -0.062, rx: 0.011, rz: 0.022, squareness: 0.35 },
          { y: -0.036, rx: 0.012, rz: 0.023, squareness: 0.35 },
          { y: -0.012, rx: 0.011, rz: 0.020, squareness: 0.30 }
        ],
        12
      );
      const thumbGeo = createSculptedLoftGeometry(
        [
          { y: -0.032, rx: 0.0045, rz: 0.0045 },
          { y: 0, rx: 0.0062, rz: 0.0062 }
        ],
        8
      );
      const mergedHandBase = mergeStaticEntries([
        { geo: wristGeo, matIndex: 0 },
        { geo: palmGeo, matIndex: 0 },
        { geo: thumbGeo, pos: [side * -0.009, -0.032, 0.021], rot: [0.42, 0, 0], matIndex: 0 }
      ]);
      wristGeo.dispose();
      palmGeo.dispose();
      thumbGeo.dispose();

      const handBaseMesh = new THREE.Mesh(mergedHandBase, [skinMat]);
      this.art.addOutline(handBaseMesh, 0.0020);
      hand.add(handBaseMesh);

      // السبابة المتحركة (لإشارة بانغ)
      const indexPivot = new THREE.Group();
      indexPivot.position.set(0, -0.060, 0.016);
      hand.add(indexPivot);
      indexPivot.add(new THREE.Mesh(indexFingerGeo, skinMat));

      // الأصابع الثلاثة الأخرى مدمجة في مجسم واحد
      const otherFingersPivot = new THREE.Group();
      otherFingersPivot.position.set(0, -0.060, 0.002);
      hand.add(otherFingersPivot);

      const threeFingersEntries = [-0.004, -0.011, -0.018].map((fz, idx) => {
        const len = idx === 0 ? 0.046 : (idx === 1 ? 0.043 : 0.036);
        return {
          geo: createSculptedLoftGeometry(
            [
              { y: -len, rx: 0.0036, rz: 0.0036, offsetZ: fz },
              { y: -len * 0.5, rx: 0.0044, rz: 0.0044, offsetZ: fz },
              { y: 0, rx: 0.0050, rz: 0.0050, offsetZ: fz }
            ],
            8
          ),
          matIndex: 0
        };
      });
      const mergedThreeFingers = mergeStaticEntries(threeFingersEntries);
      threeFingersEntries.forEach((e) => e.geo.dispose());
      otherFingersPivot.add(new THREE.Mesh(mergedThreeFingers, [skinMat]));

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

    // السيف القرمزي في اليد اليمنى (مدمج المقبض + الواقي + النصل)
    const swordGroup = new THREE.Group();
    swordGroup.position.set(0, -0.045, 0);
    swordGroup.rotation.x = Math.PI / 2;
    rightArm.hand.add(swordGroup);
    this.joints.sword = swordGroup;

    const hiltGeo = createSculptedLoftGeometry(
      [
        { y: -0.12, rx: 0.015, rz: 0.015 },
        { y:  0.12, rx: 0.014, rz: 0.014 }
      ],
      10
    );
    const guardGeo = createSculptedLoftGeometry(
      [
        { y: 0.115, rx: 0.044, rz: 0.044 },
        { y: 0.128, rx: 0.044, rz: 0.044 }
      ],
      14
    );
    const bladeGeo = createSculptedLoftGeometry(
      [
        { y: 0.13, rx: 0.005, rz: 0.016, squareness: 0.8 },
        { y: 1.14, rx: 0.004, rz: 0.014, squareness: 0.8 },
        { y: 1.24, rx: 0.0005, rz: 0.001, squareness: 0.8 }
      ],
      10
    );
    const mergedSword = mergeStaticEntries([
      { geo: hiltGeo, matIndex: 0 },
      { geo: guardGeo, matIndex: 1 },
      { geo: bladeGeo, matIndex: 2 }
    ]);
    hiltGeo.dispose();
    guardGeo.dispose();
    bladeGeo.dispose();

    swordGroup.add(new THREE.Mesh(mergedSword, [tieMat, silverMat, bladeMat]));

    this.swordTipMarker = new THREE.Object3D();
    this.swordTipMarker.position.set(0, 1.20, 0);
    swordGroup.add(this.swordTipMarker);

    this.swordBaseMarker = new THREE.Object3D();
    this.swordBaseMarker.position.set(0, 0.16, 0);
    swordGroup.add(this.swordBaseMarker);

    // ========================================================================
    // 6. الساقان المنحوتتان والأحذية الرسمية 3D (مدمجة الهندسة)
    // ========================================================================
    const tt = p.thighThickness;

    const thighGeo = createSculptedLoftGeometry(
      [
        { y: -0.44, rx: 0.049,      rz: 0.053,      frontBias: 0.08, backBias: 0.04, squareness: 0.08 },
        { y: -0.32, rx: 0.057 * tt, rz: 0.063 * tt, frontBias: 0.10, backBias: 0.08, squareness: 0.08 },
        { y: -0.18, rx: 0.071 * tt, rz: 0.079 * tt, frontBias: 0.12, backBias: 0.15, squareness: 0.08 },
        { y: -0.05, rx: 0.083 * tt, rz: 0.091 * tt, frontBias: 0.08, backBias: 0.20, squareness: 0.08 },
        { y:  0.03, rx: 0.078 * tt, rz: 0.086 * tt, frontBias: 0.04, backBias: 0.14, squareness: 0.08 }
      ],
      18
    );
    const calfGeo = createSculptedLoftGeometry(
      [
        { y: -0.45, rx: 0.035, rz: 0.041, frontBias: 0.06, backBias: 0.04, squareness: 0.14 },
        { y: -0.36, rx: 0.036, rz: 0.042, frontBias: 0.05, backBias: 0.06, squareness: 0.12 },
        { y: -0.22, rx: 0.046, rz: 0.053, frontBias: 0.04, backBias: 0.24, squareness: 0.08 },
        { y: -0.09, rx: 0.050, rz: 0.055, frontBias: 0.05, backBias: 0.16, squareness: 0.08 },
        { y:  0.02, rx: 0.047, rz: 0.050, frontBias: 0.06, backBias: 0.04, squareness: 0.08 }
      ],
      18
    );

    const shoeUpperGeo = createSculptedLoftGeometry(
      [
        { y: -0.068, rx: 0.038, rz: 0.098, offsetZ: 0.046, frontBias: 0.24, squareness: 0.22 },
        { y: -0.034, rx: 0.035, rz: 0.088, offsetZ: 0.042, frontBias: 0.18, squareness: 0.18 },
        { y:  0.002, rx: 0.032, rz: 0.042, offsetZ: 0.004, frontBias: 0.05, squareness: 0.12 }
      ],
      16
    );
    const heelGeo = createSculptedLoftGeometry(
      [
        { y: -0.090, rx: 0.026, rz: 0.024, offsetZ: -0.020, squareness: 0.6 },
        { y: -0.068, rx: 0.028, rz: 0.026, offsetZ: -0.020, squareness: 0.6 }
      ],
      10
    );
    const soleGeo = createSculptedLoftGeometry(
      [
        { y: -0.076, rx: 0.039, rz: 0.099, offsetZ: 0.046, frontBias: 0.24, squareness: 0.25 },
        { y: -0.068, rx: 0.039, rz: 0.099, offsetZ: 0.046, frontBias: 0.24, squareness: 0.25 }
      ],
      16
    );
    const mergedShoeGeo = mergeStaticEntries([
      { geo: shoeUpperGeo, matIndex: 0 },
      { geo: heelGeo, matIndex: 0 },
      { geo: soleGeo, matIndex: 1 }
    ]);
    shoeUpperGeo.dispose();
    heelGeo.dispose();
    soleGeo.dispose();

    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * (0.082 * hw), -0.04, 0);
      hips.add(hip);

      const thighMesh = new THREE.Mesh(thighGeo, slacksMat);
      thighMesh.castShadow = true;
      this.art.addOutline(thighMesh, 0.0030);
      hip.add(thighMesh);

      const knee = new THREE.Group();
      knee.position.y = -0.44;
      hip.add(knee);

      const calfMesh = new THREE.Mesh(calfGeo, slacksMat);
      calfMesh.castShadow = true;
      this.art.addOutline(calfMesh, 0.0030);
      knee.add(calfMesh);

      const shoeMesh = new THREE.Mesh(mergedShoeGeo, [shoeMat, soleMat]);
      shoeMesh.position.set(0, -0.46, 0);
      this.art.addOutline(shoeMesh, 0.0024);
      knee.add(shoeMesh);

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

    const safeDt = Math.min(Math.max(dt || 0.016, 0.0001), 0.1);
    const j = this.joints;
    const lerpRate = 1 - Math.exp(-15 * safeDt);

    if (this.faceRig) {
      if (state === 'BANG' || state === 'CHAINS' || state === 'CRUSH') {
        this.faceRig.setExpression('POWER', 0.75);
      } else if (state === 'ATTACK' || state === 'DASH') {
        this.faceRig.setExpression('COMBAT', 0.15);
      } else {
        this.faceRig.setExpression('CALM', 0);
      }
      this.faceRig.update(safeDt, time);
    }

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
      j.backHalo.rotation.z += 2.2 * safeDt;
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
