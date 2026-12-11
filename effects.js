// ============================================================================
// effects.js — نظام المؤثرات البصرية (BANG المعاد بناؤها بأسلوب Anime VFX + باقي القدرات)
// ============================================================================
import * as THREE from 'three';

const BANG_BEAM_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uDistortStrength;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float alongPhase = uv.x * 16.0 - uTime * 28.0;
    float radialAngle = atan(pos.y, pos.x);
    float waveY = sin(alongPhase + radialAngle * 2.0);
    float waveX = cos(alongPhase * 0.85 - radialAngle * 2.0);
    float taper = sin(clamp(uv.x, 0.0, 1.0) * 3.14159265);

    pos.x += waveX * uDistortStrength * taper;
    pos.y += waveY * uDistortStrength * taper;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

const BANG_BEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uTime;
  uniform float uProgress;
  uniform float uDissolve;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uRimColor;
  uniform float uOpacity;
  uniform float uImpactFlash;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  float hash21(vec2 p) {
    vec2 k = fract(p * vec2(234.34, 435.345));
    k += dot(k, k + 34.23);
    return fract(k.x * k.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  void main() {
    float flowNoise = valueNoise(vec2(vUv.x * 10.0, vUv.y * 6.0 - uTime * 7.0));
    vec2 flowUv = vec2(
      vUv.x * 2.4 - uTime * 3.8,
      clamp(vUv.y + (flowNoise - 0.5) * 0.16, 0.001, 0.999)
    );

    vec4 texSample = texture2D(uTex, fract(flowUv));
    float streak = texSample.r;

    float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
    float fresnel = pow(clamp(1.0 - ndotv, 0.0, 1.0), 1.65);

    float headFade = smoothstep(0.0, 0.10, vUv.x);
    float tailFade = smoothstep(1.0, 0.12 + uProgress * 0.65, vUv.x);
    float vMask = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.78, vUv.y);

    float noiseMask = valueNoise(vec2(vUv.x * 13.0 - uTime * 9.0, vUv.y * 8.0));
    float dissolveCut = smoothstep(uDissolve - 0.22, uDissolve + 0.22, noiseMask * 0.72 + streak * 0.48);

    float energy = clamp(streak * 0.85 + fresnel * 0.85, 0.0, 1.4);
    vec3 col = mix(uRimColor, uMidColor, clamp(streak * 0.65 + fresnel * 0.35, 0.0, 1.0));
    col = mix(col, uCoreColor, clamp(streak * 0.85, 0.0, 1.0));
    col = mix(col, vec3(1.0, 0.14, 0.26), uImpactFlash * 0.5);

    float alpha = headFade * tailFade * vMask * dissolveCut * uOpacity * clamp(energy, 0.2, 1.0);
    if (alpha < 0.015) discard;

    gl_FragColor = vec4(col * (1.0 + fresnel * 0.55), alpha);
  }
`;

const PRESSURE_CORE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float pulse = 1.0 + sin(uTime * 30.0 + pos.y * 10.0) * 0.12;
    pos *= pulse;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

const PRESSURE_CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uDissolve;
  uniform vec3 uDeepCrimson;
  uniform vec3 uBrightCrimson;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  float hash21(vec2 p) {
    vec2 k = fract(p * vec2(127.1, 311.7));
    k += dot(k, k + 34.5);
    return fract(k.x * k.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
    float rim = pow(clamp(1.0 - ndotv, 0.0, 1.0), 1.4);
    float n = noise(vUv * 9.0 - vec2(uTime * 6.0, uTime * 4.0));
    float dissolve = smoothstep(uDissolve - 0.2, uDissolve + 0.2, n);

    vec3 col = mix(uDeepCrimson, uBrightCrimson, rim * 0.85 + n * 0.35);
    float alpha = (0.4 + rim * 0.6) * dissolve * uOpacity;
    if (alpha < 0.02) discard;

    gl_FragColor = vec4(col * (1.0 + rim * 0.6), alpha);
  }
`;

export class EffectsSystem {
  constructor(scene, qualityPreset = 'HIGH') {
    this.scene = scene;
    this.effects = [];
    this.qualityPreset = 'HIGH';

    this.bangStreakTexture = this._createBangHandPaintedTexture();
    this.sigilTexture = this._createControlSigilTexture();
    this.vortexTexture = this._createVortexStreakTexture();
    this.chainLinkGeo = this._createChainLinkGeometry();

    this.slashRibbon = this._initSlashRibbon();
    this.levitationRings = this._initLevitationRings();

    this.setQualityPreset(qualityPreset);
  }

  setQualityPreset(preset) {
    const normalized = (preset || 'HIGH').toUpperCase();
    if (normalized === 'LOW' || normalized === 'MEDIUM' || normalized === 'HIGH') {
      this.qualityPreset = normalized;
    } else {
      this.qualityPreset = 'HIGH';
    }
  }

  _getQualityConfig() {
    if (this.qualityPreset === 'LOW') {
      return {
        radialSegments: 14,
        lengthSegments: 16,
        shardCount: 8,
        waveCount: 2,
        includeOuterSheath: true,
        impactFlashDuration: 0.035
      };
    }
    if (this.qualityPreset === 'MEDIUM') {
      return {
        radialSegments: 20,
        lengthSegments: 24,
        shardCount: 14,
        waveCount: 3,
        includeOuterSheath: true,
        impactFlashDuration: 0.045
      };
    }
    return {
      radialSegments: 26,
      lengthSegments: 32,
      shardCount: 20,
      waveCount: 4,
      includeOuterSheath: true,
      impactFlashDuration: 0.055
    };
  }

  _createBangHandPaintedTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#070204';
    ctx.fillRect(0, 0, 512, 128);

    const centerGrad = ctx.createLinearGradient(0, 0, 0, 128);
    centerGrad.addColorStop(0.0, 'rgba(55, 3, 12, 0.0)');
    centerGrad.addColorStop(0.22, 'rgba(159, 18, 57, 0.72)');
    centerGrad.addColorStop(0.5, 'rgba(244, 63, 94, 1.0)');
    centerGrad.addColorStop(0.78, 'rgba(159, 18, 57, 0.72)');
    centerGrad.addColorStop(1.0, 'rgba(55, 3, 12, 0.0)');
    ctx.fillStyle = centerGrad;
    ctx.fillRect(0, 0, 512, 128);

    const strokes = [
      { y: 20, h: 5, a: 0.8 },
      { y: 36, h: 8, a: 0.95 },
      { y: 56, h: 14, a: 1.0 },
      { y: 76, h: 7, a: 0.88 },
      { y: 92, h: 9, a: 0.92 },
      { y: 108, h: 5, a: 0.75 }
    ];
    for (const s of strokes) {
      ctx.fillStyle = `rgba(255, 110, 130, ${s.a})`;
      ctx.fillRect(0, s.y, 512, s.h);
    }

    ctx.fillStyle = 'rgba(18, 2, 6, 0.58)';
    for (let x = 20; x < 512; x += 64) {
      ctx.fillRect(x, 10, 12, 108);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  _createControlSigilTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    const cx = 128;
    const cy = 128;
    ctx.strokeStyle = '#ff2a4b';
    ctx.shadowColor = '#b91c1c';
    ctx.shadowBlur = 12;

    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 110, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const a1 = (i / 6) * Math.PI * 2;
      const a2 = ((i + 2) / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a1) * 86, cy + Math.sin(a1) * 86);
      ctx.lineTo(cx + Math.cos(a2) * 86, cy + Math.sin(a2) * 86);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createVortexStreakTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0.0, 'rgba(255, 30, 60, 0.0)');
    grad.addColorStop(0.3, 'rgba(220, 20, 45, 0.85)');
    grad.addColorStop(0.75, 'rgba(255, 85, 105, 0.95)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 12, 256, 40);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  _createChainLinkGeometry() {
    return new THREE.TorusGeometry(0.11, 0.026, 8, 14);
  }

  _initSlashRibbon() {
    const maxPoints = 18;
    const positions = new Float32Array(maxPoints * 2 * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const indices = [];
    for (let i = 0; i < maxPoints - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    geo.setIndex(indices);

    const mat = new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);

    return { mesh, geo, mat, maxPoints, points: [] };
  }

  recordSlashPoint(innerPt, outerPt) {
    const r = this.slashRibbon;
    r.points.unshift({ inner: innerPt.clone(), outer: outerPt.clone(), age: 0 });
    if (r.points.length > r.maxPoints) {
      r.points.pop();
    }
    this._rebuildSlashGeometry();
  }

  _rebuildSlashGeometry() {
    const r = this.slashRibbon;
    const posAttr = r.geo.getAttribute('position');
    const arr = posAttr.array;

    if (r.points.length < 2) {
      r.mat.opacity = 0;
      return;
    }

    const lastInner = r.points[r.points.length - 1].inner;
    const lastOuter = r.points[r.points.length - 1].outer;

    for (let i = 0; i < r.maxPoints; i++) {
      const pt = i < r.points.length ? r.points[i] : { inner: lastInner, outer: lastOuter };
      const idx = i * 6;
      arr[idx] = pt.inner.x;
      arr[idx + 1] = pt.inner.y;
      arr[idx + 2] = pt.inner.z;
      arr[idx + 3] = pt.outer.x;
      arr[idx + 4] = pt.outer.y;
      arr[idx + 5] = pt.outer.z;
    }

    posAttr.needsUpdate = true;
    r.mat.opacity = 0.72;
  }

  _initLevitationRings() {
    const group = new THREE.Group();
    group.visible = false;
    this.scene.add(group);

    const outerGeo = new THREE.RingGeometry(0.62, 0.74, 28);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xbe123c,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    group.add(outerMesh);

    const innerGeo = new THREE.RingGeometry(0.32, 0.39, 24);
    innerGeo.rotateX(-Math.PI / 2);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.position.y = 0.04;
    group.add(innerMesh);

    return { group, outerMesh, innerMesh, outerMat, innerMat };
  }

  updateLevitationAura(active, dt, elapsed, groundPos) {
    const aura = this.levitationRings;
    if (!active) {
      aura.group.visible = false;
      return;
    }
    aura.group.visible = true;
    aura.group.position.set(groundPos.x, groundPos.y + 0.05, groundPos.z);
    aura.outerMesh.rotation.z += dt * 2.4;
    aura.innerMesh.rotation.z -= dt * 3.6;
    const pulse = 1 + Math.sin(elapsed * 8) * 0.07;
    aura.outerMesh.scale.setScalar(pulse);
    aura.innerMesh.scale.setScalar(2 - pulse);
  }

  spawnBangBeam(origin, dir, length = 38) {
    const q = this._getQualityConfig();
    const normDir = dir.clone().setY(0).normalize();
    if (normDir.lengthSq() < 0.0001) normDir.set(0, 0, 1);

    const group = new THREE.Group();
    const startPos = origin.clone();
    group.position.copy(startPos);
    const yaw = Math.atan2(normDir.x, normDir.z);
    group.rotation.y = yaw;
    this.scene.add(group);

    group.userData.abilityType = 'BANG';
    group.userData.beamOrigin = startPos.clone();
    group.userData.beamDir = normDir.clone();
    group.userData.beamLength = length;

    const disposableGeos = [];
    const disposableMats = [];

    // 1. نواة ضغط قرمزية داكنة عند نقطة الانطلاق
    const coreGeo = new THREE.SphereGeometry(0.52, q.radialSegments, Math.max(10, Math.floor(q.radialSegments * 0.75)));
    coreGeo.scale(1.2, 0.95, 1.5);
    disposableGeos.push(coreGeo);

    const coreUniforms = {
      uTime: { value: 0 },
      uDissolve: { value: 0.0 },
      uDeepCrimson: { value: new THREE.Color(0x4c0519) },
      uBrightCrimson: { value: new THREE.Color(0xf43f5e) },
      uOpacity: { value: 0.98 }
    };

    const coreMat = new THREE.ShaderMaterial({
      vertexShader: PRESSURE_CORE_VERTEX_SHADER,
      fragmentShader: PRESSURE_CORE_FRAGMENT_SHADER,
      uniforms: coreUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    disposableMats.push(coreMat);

    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.set(0, 0, 0.45);
    group.add(coreMesh);

    // 2. مخروط موجة الصدمة الأمامية (Shock Cone) لإعطاء حضور سينمائي واضح من كاميرا اللعب
    const coneLen = 4.2;
    const coneGeo = new THREE.ConeGeometry(1.45, coneLen, q.radialSegments, 12, true);
    coneGeo.rotateX(Math.PI / 2);
    coneGeo.translate(0, 0, coneLen * 0.5 + 0.3);
    disposableGeos.push(coneGeo);

    const coneUniforms = {
      uTex: { value: this.bangStreakTexture },
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uDissolve: { value: 0.08 },
      uDistortStrength: { value: 0.16 },
      uCoreColor: { value: new THREE.Color(0xe11d48) },
      uMidColor: { value: new THREE.Color(0x881337) },
      uRimColor: { value: new THREE.Color(0x2a040d) },
      uOpacity: { value: 0.85 },
      uImpactFlash: { value: 1.0 }
    };

    const coneMat = new THREE.ShaderMaterial({
      vertexShader: BANG_BEAM_VERTEX_SHADER,
      fragmentShader: BANG_BEAM_FRAGMENT_SHADER,
      uniforms: coneUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    disposableMats.push(coneMat);

    const coneMesh = new THREE.Mesh(coneGeo, coneMat);
    coneMesh.scale.set(0.35, 0.35, 0.35);
    group.add(coneMesh);

    // 3. مسار الطاقة القرمزي الداكن الرئيسي (عريض ومتدرج عبر GLSL Shader + Hand-Painted Texture)
    const beamLen = Math.max(8, length);
    const beamGeo = new THREE.CylinderGeometry(
      0.34,
      0.14,
      beamLen,
      q.radialSegments,
      q.lengthSegments,
      true
    );
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, beamLen * 0.5);
    disposableGeos.push(beamGeo);

    const beamUniforms = {
      uTex: { value: this.bangStreakTexture },
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uDissolve: { value: 0.04 },
      uDistortStrength: { value: 0.18 },
      uCoreColor: { value: new THREE.Color(0xf43f5e) },
      uMidColor: { value: new THREE.Color(0x9f1239) },
      uRimColor: { value: new THREE.Color(0x3b0712) },
      uOpacity: { value: 0.98 },
      uImpactFlash: { value: 1.0 }
    };

    const beamMat = new THREE.ShaderMaterial({
      vertexShader: BANG_BEAM_VERTEX_SHADER,
      fragmentShader: BANG_BEAM_FRAGMENT_SHADER,
      uniforms: beamUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    disposableMats.push(beamMat);

    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.scale.set(1.0, 1.0, 0.1);
    group.add(beamMesh);

    // 4. غلاف ضغط خارجي متموج (Outer Pressure Sheath)
    let sheathMesh = null;
    let sheathUniforms = null;
    if (q.includeOuterSheath) {
      const sheathGeo = new THREE.CylinderGeometry(
        0.72,
        0.28,
        beamLen,
        Math.max(12, Math.floor(q.radialSegments * 0.8)),
        Math.max(14, Math.floor(q.lengthSegments * 0.8)),
        true
      );
      sheathGeo.rotateX(Math.PI / 2);
      sheathGeo.translate(0, 0, beamLen * 0.5);
      disposableGeos.push(sheathGeo);

      sheathUniforms = {
        uTex: { value: this.bangStreakTexture },
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uDissolve: { value: 0.1 },
        uDistortStrength: { value: 0.28 },
        uCoreColor: { value: new THREE.Color(0xbe123c) },
        uMidColor: { value: new THREE.Color(0x6b0f26) },
        uRimColor: { value: new THREE.Color(0x22030a) },
        uOpacity: { value: 0.72 },
        uImpactFlash: { value: 0.65 }
      };

      const sheathMat = new THREE.ShaderMaterial({
        vertexShader: BANG_BEAM_VERTEX_SHADER,
        fragmentShader: BANG_BEAM_FRAGMENT_SHADER,
        uniforms: sheathUniforms,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      disposableMats.push(sheathMat);

      sheathMesh = new THREE.Mesh(sheathGeo, sheathMat);
      sheathMesh.scale.set(1.0, 1.0, 0.1);
      group.add(sheathMesh);
    }

    // 5. حلقات ضغط هوائية متقدمة على طول المسار (تستخدم Shader الذوبان Dissolve)
    const waveGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.45, q.radialSegments, 1, true);
    waveGeo.rotateX(Math.PI / 2);
    disposableGeos.push(waveGeo);

    const waveMat = new THREE.ShaderMaterial({
      vertexShader: BANG_BEAM_VERTEX_SHADER,
      fragmentShader: BANG_BEAM_FRAGMENT_SHADER,
      uniforms: {
        uTex: { value: this.bangStreakTexture },
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uDissolve: { value: 0.15 },
        uDistortStrength: { value: 0.08 },
        uCoreColor: { value: new THREE.Color(0xf43f5e) },
        uMidColor: { value: new THREE.Color(0x881337) },
        uRimColor: { value: new THREE.Color(0x3b0712) },
        uOpacity: { value: 0.85 },
        uImpactFlash: { value: 0.4 }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    disposableMats.push(waveMat);

    const wavesInstanced = new THREE.InstancedMesh(waveGeo, waveMat, q.waveCount);
    wavesInstanced.frustumCulled = false;
    group.add(wavesInstanced);

    // 6. شظايا ضغط قرمزية مندفعة
    const shardGeo = new THREE.ConeGeometry(0.11, 0.55, 4);
    shardGeo.rotateX(Math.PI / 2);
    disposableGeos.push(shardGeo);

    const shardMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    disposableMats.push(shardMat);

    const shardsInstanced = new THREE.InstancedMesh(shardGeo, shardMat, q.shardCount);
    shardsInstanced.frustumCulled = false;
    group.add(shardsInstanced);

    const shards = [];
    for (let i = 0; i < q.shardCount; i++) {
      const ang = (i / q.shardCount) * Math.PI * 2 + (i % 3) * 0.25;
      const spread = 0.28 + (i % 4) * 0.16;
      shards.push({
        baseDist: 1.5 + (i / q.shardCount) * (beamLen * 0.72),
        speed: 32 + (i % 5) * 7.0,
        ang,
        spread,
        scale: 0.75 + (i % 4) * 0.25
      });
    }

    const dummy = new THREE.Object3D();
    const maxAge = 0.48;

    this.effects.push({
      type: 'BANG_VFX',
      group,
      coreMesh,
      coneMesh,
      beamMesh,
      sheathMesh,
      wavesInstanced,
      waveCount: q.waveCount,
      shardsInstanced,
      shards,
      dummy,
      beamLen,
      coreUniforms,
      coneUniforms,
      beamUniforms,
      sheathUniforms,
      waveUniforms: waveMat.uniforms,
      shardMat,
      disposableGeos,
      disposableMats,
      impactFlashRemaining: q.impactFlashDuration,
      age: 0,
      maxAge
    });
  }

  spawnControlChain(startPos, targetPos, duration = 0.85) {
    const group = new THREE.Group();
    this.scene.add(group);

    const p1 = startPos.clone().add(new THREE.Vector3(0, 1.05, 0));
    const p2 = targetPos.clone().add(new THREE.Vector3(0, 1.05, 0));
    const dir = p2.clone().sub(p1);
    const dist = Math.max(0.2, dir.length());
    dir.normalize();

    const mat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x881337,
      emissiveIntensity: 1.4,
      metalness: 0.75,
      roughness: 0.25,
      transparent: true,
      opacity: 0.95
    });

    const links = [];
    const step = 0.24;
    const count = Math.min(85, Math.max(4, Math.floor(dist / step)));
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, dir);

    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const link = new THREE.Mesh(this.chainLinkGeo, mat);
      link.position.lerpVectors(p1, p2, t);
      link.quaternion.copy(quat);
      if (i % 2 === 1) link.rotateY(Math.PI / 2);
      group.add(link);
      links.push(link);
    }

    this.effects.push({
      type: 'CHAIN',
      group,
      mat,
      links,
      p1,
      p2,
      age: 0,
      maxAge: duration
    });
  }

  spawnOrbitalCrushDomain(centerPos, radius = 9.5) {
    const group = new THREE.Group();
    group.position.set(centerPos.x, centerPos.y + 0.08, centerPos.z);
    this.scene.add(group);

    const sigilGeo = new THREE.PlaneGeometry(radius * 2, radius * 2);
    sigilGeo.rotateX(-Math.PI / 2);
    const sigilMat = new THREE.MeshBasicMaterial({
      map: this.sigilTexture,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const sigilMesh = new THREE.Mesh(sigilGeo, sigilMat);
    group.add(sigilMesh);

    const ringGeo = new THREE.TorusGeometry(radius * 0.92, 0.09, 10, 48);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2a4b,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.12;
    group.add(ringMesh);

    const domeGeo = new THREE.CylinderGeometry(radius * 0.65, radius * 0.95, 6.5, 28, 1, true);
    const domeMat = new THREE.MeshBasicMaterial({
      map: this.vortexTexture,
      color: 0xe11d48,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const domeMesh = new THREE.Mesh(domeGeo, domeMat);
    domeMesh.position.y = 3.25;
    group.add(domeMesh);

    this.effects.push({
      type: 'CRUSH_DOMAIN',
      group,
      sigilMesh,
      ringMesh,
      domeMesh,
      sigilGeo,
      sigilMat,
      ringGeo,
      ringMat,
      domeGeo,
      domeMat,
      age: 0,
      maxAge: 0.95
    });
  }

  spawnJudgmentPillar(pos, height = 16, radius = 1.6) {
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y, pos.z);
    this.scene.add(group);

    const outerGeo = new THREE.CylinderGeometry(radius * 0.7, radius, height, 20, 1, true);
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xbe123c,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.position.y = height * 0.5;
    group.add(outerMesh);

    const coreGeo = new THREE.CylinderGeometry(radius * 0.28, radius * 0.35, height, 14, 1, true);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xff4d6d,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.y = height * 0.5;
    group.add(coreMesh);

    const ringGeo = new THREE.TorusGeometry(radius * 1.05, 0.08, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.15;
    group.add(ringMesh);

    this.effects.push({
      type: 'PILLAR',
      group,
      outerMesh,
      coreMesh,
      ringMesh,
      outerGeo,
      outerMat,
      coreGeo,
      coreMat,
      ringGeo,
      ringMat,
      age: 0,
      maxAge: 0.65
    });
  }

  spawnShockwaveRing(pos, colorHex = 0xf43f5e, maxRadius = 6.5) {
    const geo = new THREE.RingGeometry(0.25, 0.52, 32);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, pos.y + 0.08, pos.z);
    this.scene.add(mesh);

    this.effects.push({
      type: 'SHOCKWAVE',
      mesh,
      geo,
      mat,
      maxRadius,
      age: 0,
      maxAge: 0.42
    });
  }

  spawnSparks(pos, colorHex = 0xfb7185, count = 16) {
    const geo = new THREE.OctahedronGeometry(0.08, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const particles = [];
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos).add(new THREE.Vector3(0, 0.9, 0));
      this.scene.add(mesh);

      const theta = Math.random() * Math.PI * 2;
      const speed = 3.5 + Math.random() * 8.0;
      const vy = 2.0 + Math.random() * 6.5;
      particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(theta) * speed, vy, Math.sin(theta) * speed)
      });
    }

    this.effects.push({
      type: 'SPARKS',
      particles,
      geo,
      mat,
      age: 0,
      maxAge: 0.48
    });
  }

  update(dt, elapsed) {
    if (this.slashRibbon && this.slashRibbon.points.length > 0) {
      let anyAlive = false;
      for (let i = 0; i < this.slashRibbon.points.length; i++) {
        this.slashRibbon.points[i].age += dt;
        if (this.slashRibbon.points[i].age < 0.16) anyAlive = true;
      }
      if (!anyAlive) {
        this.slashRibbon.points.length = 0;
        this.slashRibbon.mat.opacity = 0;
      } else {
        this._rebuildSlashGeometry();
        this.slashRibbon.mat.opacity = Math.max(0, 0.72 * (1 - this.slashRibbon.points[0].age / 0.16));
      }
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      const p = Math.min(1, fx.age / fx.maxAge);

      if (fx.type === 'BANG_VFX') {
        const extend = Math.min(1.0, p / 0.2);
        const easeOut = 1.0 - Math.pow(1.0 - extend, 3.0);
        const fadeOut = p > 0.42 ? (p - 0.42) / 0.58 : 0.0;

        if (fx.impactFlashRemaining > 0) {
          fx.impactFlashRemaining = Math.max(0, fx.impactFlashRemaining - dt);
        }
        const flashVal = fx.impactFlashRemaining > 0 ? 1.0 : 0.0;

        const zScale = 0.1 + easeOut * 0.9;
        const radialPulse = 1.0 + Math.sin(elapsed * 32.0) * 0.14 * (1.0 - fadeOut);
        fx.beamMesh.scale.set(radialPulse, radialPulse, zScale);
        if (fx.sheathMesh) {
          fx.sheathMesh.scale.set(radialPulse * 1.22, radialPulse * 1.22, zScale);
        }

        const coneScale = (0.35 + easeOut * 0.95) * Math.max(0.05, 1.0 - fadeOut * 0.7);
        fx.coneMesh.scale.set(coneScale, coneScale, coneScale);
        fx.coneMesh.rotation.z = elapsed * 6.5;

        fx.beamUniforms.uTime.value = elapsed;
        fx.beamUniforms.uProgress.value = p;
        fx.beamUniforms.uDissolve.value = THREE.MathUtils.clamp(fadeOut * 0.95 + 0.03, 0.0, 1.0);
        fx.beamUniforms.uOpacity.value = Math.max(0.0, 1.0 - Math.pow(fadeOut, 1.3));
        fx.beamUniforms.uImpactFlash.value = flashVal;

        fx.coneUniforms.uTime.value = elapsed;
        fx.coneUniforms.uProgress.value = p;
        fx.coneUniforms.uDissolve.value = THREE.MathUtils.clamp(fadeOut * 1.05 + 0.08, 0.0, 1.0);
        fx.coneUniforms.uOpacity.value = Math.max(0.0, 0.85 * (1.0 - fadeOut));
        fx.coneUniforms.uImpactFlash.value = flashVal * 0.7;

        if (fx.sheathUniforms) {
          fx.sheathUniforms.uTime.value = elapsed;
          fx.sheathUniforms.uProgress.value = p;
          fx.sheathUniforms.uDissolve.value = THREE.MathUtils.clamp(fadeOut * 1.05 + 0.09, 0.0, 1.0);
          fx.sheathUniforms.uOpacity.value = Math.max(0.0, 0.72 * (1.0 - fadeOut));
          fx.sheathUniforms.uImpactFlash.value = flashVal * 0.65;
        }

        fx.coreUniforms.uTime.value = elapsed;
        fx.coreUniforms.uDissolve.value = THREE.MathUtils.clamp(p * 1.1, 0.0, 1.0);
        fx.coreUniforms.uOpacity.value = Math.max(0.0, 1.0 - p);

        // تحديث حلقات الضغط الهوائية المتقدمة على طول المسار
        for (let w = 0; w < fx.waveCount; w++) {
          const wPhase = ((w / fx.waveCount) + p * 1.35) % 1.0;
          const wDist = 1.2 + wPhase * Math.min(fx.beamLen * 0.85, 24.0);
          const wScale = 0.55 + wPhase * 1.15;
          fx.dummy.position.set(0, 0, wDist);
          fx.dummy.rotation.set(0, 0, elapsed * 4.0 + w);
          fx.dummy.scale.set(wScale, wScale, 1.0);
          fx.dummy.updateMatrix();
          fx.wavesInstanced.setMatrixAt(w, fx.dummy.matrix);
        }
        fx.wavesInstanced.instanceMatrix.needsUpdate = true;
        fx.waveUniforms.uTime.value = elapsed;
        fx.waveUniforms.uProgress.value = p;
        fx.waveUniforms.uDissolve.value = THREE.MathUtils.clamp(0.15 + fadeOut * 0.8, 0.0, 1.0);
        fx.waveUniforms.uOpacity.value = Math.max(0.0, 0.85 * (1.0 - fadeOut));
        fx.waveUniforms.uImpactFlash.value = flashVal * 0.4;

        for (let s = 0; s < fx.shards.length; s++) {
          const sh = fx.shards[s];
          const zPos = Math.min(fx.beamLen, sh.baseDist + fx.age * sh.speed);
          const swirl = sh.ang + elapsed * 7.5;
          const rSpread = sh.spread * (0.75 + extend * 0.4);
          fx.dummy.position.set(
            Math.cos(swirl) * rSpread,
            Math.sin(swirl) * rSpread,
            zPos
          );
          fx.dummy.rotation.set(0, 0, swirl);
          const sc = sh.scale * Math.max(0.01, 1.0 - fadeOut);
          fx.dummy.scale.setScalar(sc);
          fx.dummy.updateMatrix();
          fx.shardsInstanced.setMatrixAt(s, fx.dummy.matrix);
        }
        fx.shardsInstanced.instanceMatrix.needsUpdate = true;
        fx.shardMat.opacity = Math.max(0, 0.92 * (1.0 - fadeOut));
      } else if (fx.type === 'CHAIN') {
        const wave = Math.sin(elapsed * 22) * 0.06 * (1 - p);
        for (let k = 0; k < fx.links.length; k++) {
          const t = k / Math.max(1, fx.links.length - 1);
          fx.links[k].position.lerpVectors(fx.p1, fx.p2, t);
          fx.links[k].position.y += wave * Math.sin(t * Math.PI);
        }
        fx.mat.opacity = Math.max(0, 0.95 * (1 - p));
      } else if (fx.type === 'CRUSH_DOMAIN') {
        fx.sigilMesh.rotation.z += dt * 1.8;
        fx.ringMesh.scale.setScalar(1 + p * 0.16);
        fx.domeMesh.rotation.y -= dt * 3.5;
        const alpha = 1 - Math.pow(p, 1.6);
        fx.sigilMat.opacity = 0.9 * alpha;
        fx.ringMat.opacity = 0.85 * alpha;
        fx.domeMat.opacity = 0.42 * alpha;
      } else if (fx.type === 'PILLAR') {
        const expand = 1 + Math.sin(p * Math.PI) * 0.35;
        fx.outerMesh.scale.set(expand, 1, expand);
        fx.coreMesh.scale.set(1 + p * 0.2, 1, 1 + p * 0.2);
        fx.ringMesh.scale.setScalar(1 + p * 1.4);
        const alpha = 1 - p;
        fx.outerMat.opacity = 0.55 * alpha;
        fx.coreMat.opacity = 0.85 * alpha;
        fx.ringMat.opacity = 0.9 * alpha;
      } else if (fx.type === 'SHOCKWAVE') {
        const scale = 1 + (1 - Math.pow(1 - p, 2.5)) * fx.maxRadius;
        fx.mesh.scale.setScalar(scale);
        fx.mat.opacity = Math.max(0, 0.85 * (1 - p));
      } else if (fx.type === 'SPARKS') {
        for (const pt of fx.particles) {
          pt.vel.y -= 18 * dt;
          pt.mesh.position.addScaledVector(pt.vel, dt);
          pt.mesh.rotation.x += 8 * dt;
          pt.mesh.rotation.y += 6 * dt;
          pt.mesh.scale.setScalar(Math.max(0.05, 1 - p * 0.8));
        }
        fx.mat.opacity = Math.max(0, 1 - p);
      }

      if (fx.age >= fx.maxAge) {
        this.scene.remove(fx.group || fx.mesh);
        if (fx.type === 'BANG_VFX') {
          for (const g of fx.disposableGeos) g.dispose();
          for (const m of fx.disposableMats) m.dispose();
        } else if (fx.type === 'SPARKS') {
          for (const pt of fx.particles) this.scene.remove(pt.mesh);
          fx.geo.dispose();
          fx.mat.dispose();
        } else {
          fx.geo?.dispose();
          fx.mat?.dispose();
          fx.sigilGeo?.dispose();
          fx.sigilMat?.dispose();
          fx.ringGeo?.dispose();
          fx.ringMat?.dispose();
          fx.domeGeo?.dispose();
          fx.domeMat?.dispose();
          fx.outerGeo?.dispose();
          fx.outerMat?.dispose();
          fx.coreGeo?.dispose();
          fx.coreMat?.dispose();
        }
        this.effects.splice(i, 1);
      }
    }
  }
}
