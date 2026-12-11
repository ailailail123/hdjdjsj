// ============================================================================
// effects.js — نظام القدرات القتالية والمؤثرات البصرية ثلاثية الأبعاد (60+ FPS)
// ============================================================================
import * as THREE from 'three';

export class EffectsSystem {
  constructor(scene) {
    this.scene = scene;
    this.activeEffects = [];
    this.sparks = [];
    this._tmpVec = new THREE.Vector3();
    this._tmpVec2 = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);

    this.textures = {
      sigil: this._createControlSigilTexture(),
      vortex: this._createVortexStreakTexture()
    };

    this.shared = {
      chainLinkGeo: this._createChainLinkGeometry(),
      sparkGeo: new THREE.OctahedronGeometry(0.085, 0),
      ringGeo: new THREE.TorusGeometry(1, 0.045, 8, 32),
      thinRingGeo: new THREE.TorusGeometry(1, 0.022, 8, 36),
      pillarCoreGeo: new THREE.CylinderGeometry(0.28, 0.36, 22, 14, 1, true),
      pillarOuterGeo: new THREE.CylinderGeometry(0.75, 1.05, 22, 16, 1, true)
    };

    this._initSlashRibbon();
    this._initLevitationRings();
  }

  // --------------------------------------------------------------------------
  // 1. نسيج ختم السيطرة الدائري لقدرة السحق (Canvas Procedural Seal)
  // --------------------------------------------------------------------------
  _createControlSigilTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size / 2;

    ctx.clearRect(0, 0, size, size);

    // توهج خارجي ناعم
    const radial = ctx.createRadialGradient(c, c, 12, c, c, c - 4);
    radial.addColorStop(0, 'rgba(250, 204, 21, 0.35)');
    radial.addColorStop(0.55, 'rgba(225, 29, 72, 0.28)');
    radial.addColorStop(0.88, 'rgba(136, 19, 55, 0.45)');
    radial.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = radial;
    ctx.beginPath();
    ctx.arc(c, c, c - 4, 0, Math.PI * 2);
    ctx.fill();

    // دوائر الختم المتداخلة
    const rings = [
      { r: 118, w: 4, color: '#facc15' },
      { r: 106, w: 2, color: '#fb7185' },
      { r: 78,  w: 3.5, color: '#f43f5e' },
      { r: 46,  w: 2.5, color: '#fef08a' },
      { r: 20,  w: 3, color: '#ef4444' }
    ];
    rings.forEach((ring) => {
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.w;
      ctx.beginPath();
      ctx.arc(c, c, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // نجمة هندسية ثمانية داخل الختم
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = 2;
    for (let rot = 0; rot < 2; rot++) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const ang = (i * Math.PI) / 2 + (rot * Math.PI) / 4;
        const x = c + Math.cos(ang) * 106;
        const y = c + Math.sin(ang) * 106;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // خطوط شعاعية دقيقة
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.5)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI * 2) / 16;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * 46, c + Math.sin(a) * 46);
      ctx.lineTo(c + Math.cos(a) * 118, c + Math.sin(a) * 118);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createVortexStreakTexture() {
    const w = 128;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const x = (i / 14) * w;
      const grad = ctx.createLinearGradient(x, 0, x + 8, h);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(0.5, i % 2 === 0 ? 'rgba(251, 113, 133, 0.85)' : 'rgba(250, 204, 21, 0.75)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 4, h);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createChainLinkGeometry() {
    const geo = new THREE.TorusGeometry(0.09, 0.025, 6, 14);
    geo.scale(0.72, 1.48, 0.72);
    return geo;
  }

  // --------------------------------------------------------------------------
  // 2. أثر ضربة السيف المتدرج (Slash Ribbon)
  // --------------------------------------------------------------------------
  _initSlashRibbon() {
    this.maxSlashSegments = 16;
    this.slashTrail = [];

    const vertCount = this.maxSlashSegments * 2;
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const indices = [];

    for (let i = 0; i < this.maxSlashSegments - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    this.slashMesh = new THREE.Mesh(geo, mat);
    this.slashMesh.frustumCulled = false;
    this.slashMesh.visible = false;
    this.scene.add(this.slashMesh);
  }

  recordSlashPoint(basePos, tipPos, isActive, comboStep = 1) {
    if (!basePos || !tipPos) return;

    if (isActive) {
      // تجنب النقاط المتطابقة أو القيم غير الصالحة
      if (basePos.distanceToSquared(tipPos) > 0.001) {
        this.slashTrail.unshift({
          base: basePos.clone(),
          tip: tipPos.clone(),
          step: comboStep
        });
        if (this.slashTrail.length > this.maxSlashSegments) {
          this.slashTrail.pop();
        }
      }
    } else if (this.slashTrail.length > 0) {
      // تلاشي ناعم لأثر السيف بعد انتهاء الضربة
      this.slashTrail.pop();
    }

    const count = this.slashTrail.length;
    if (count < 2) {
      this.slashMesh.visible = false;
      this.slashMesh.geometry.setDrawRange(0, 0);
      return;
    }

    const posAttr = this.slashMesh.geometry.attributes.position;
    const colAttr = this.slashMesh.geometry.attributes.color;

    // ألوان مخصصة لكل ضربة في الكومبو
    let tipR = 1.0, tipG = 0.35, tipB = 0.55;
    let baseR = 0.65, baseG = 0.05, baseB = 0.22;
    if (comboStep === 2) {
      tipR = 1.0; tipG = 0.88; tipB = 0.32;
      baseR = 0.90; baseG = 0.15; baseB = 0.35;
    } else if (comboStep >= 3) {
      tipR = 1.0; tipG = 0.98; tipB = 0.85;
      baseR = 0.98; baseG = 0.55; baseB = 0.15;
    }

    for (let i = 0; i < count; i++) {
      const pt = this.slashTrail[i];
      const lifeRatio = 1 - i / (count - 1);
      const fade = lifeRatio * lifeRatio;

      const vIdx = i * 2;
      posAttr.setXYZ(vIdx, pt.base.x, pt.base.y, pt.base.z);
      posAttr.setXYZ(vIdx + 1, pt.tip.x, pt.tip.y, pt.tip.z);

      colAttr.setXYZ(vIdx, baseR * fade * 0.55, baseG * fade * 0.55, baseB * fade * 0.55);
      colAttr.setXYZ(vIdx + 1, tipR * fade, tipG * fade, tipB * fade);
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    this.slashMesh.geometry.setDrawRange(0, (count - 1) * 6);
    this.slashMesh.visible = true;
  }

  // --------------------------------------------------------------------------
  // 3. هالة الطيران والتحليق أسفل القدمين
  // --------------------------------------------------------------------------
  _initLevitationRings() {
    this.levitateGroup = new THREE.Group();
    this.levitateGroup.visible = false;

    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.levitateOuter = new THREE.Mesh(this.shared.thinRingGeo, outerMat);
    this.levitateOuter.rotation.x = Math.PI / 2;
    this.levitateOuter.scale.setScalar(0.75);

    this.levitateInner = new THREE.Mesh(this.shared.thinRingGeo, innerMat);
    this.levitateInner.rotation.x = Math.PI / 2;
    this.levitateInner.scale.setScalar(0.46);

    this.levitateGroup.add(this.levitateOuter, this.levitateInner);
    this.scene.add(this.levitateGroup);
  }

  // --------------------------------------------------------------------------
  // 4. قدرة بانغ (Bang — بوابة تصويب + شعاع لولبي + حلقات اختراق الصوت)
  // --------------------------------------------------------------------------
  spawnBangBeam(origin, dir, beamLen = 36) {
    const direction = dir.clone();
    if (direction.lengthSq() < 1e-6) direction.set(0, 0, 1);
    direction.normalize();

    const group = new THREE.Group();
    group.position.copy(origin);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
    this.scene.add(group);

    // أ) بوابة تصويب أمام الإصبع
    const muzzleSeal = new THREE.Group();
    const sealOuter = new THREE.Mesh(
      this.shared.ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sealOuter.scale.setScalar(0.65);

    const sealInner = new THREE.Mesh(
      this.shared.thinRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sealInner.scale.setScalar(0.38);
    muzzleSeal.add(sealOuter, sealInner);
    group.add(muzzleSeal);

    // ب) قلب الشعاع الساطع
    const coreGeo = new THREE.CylinderGeometry(0.14, 0.24, beamLen, 12, 1, true);
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, 0, beamLen * 0.5);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    group.add(coreMesh);

    // ج) غلاف الطاقة القرمزي الخارجي
    const outerGeo = new THREE.CylinderGeometry(0.36, 0.62, beamLen, 14, 1, true);
    outerGeo.rotateX(Math.PI / 2);
    outerGeo.translate(0, 0, beamLen * 0.5);
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    group.add(outerMesh);

    // د) شريط لولبي ملتف حول الشعاع
    const spiralPts = [];
    const turns = 5.5;
    const samples = 44;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const ang = t * Math.PI * 2 * turns;
      const rad = 0.34 + t * 0.25;
      spiralPts.push(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad, t * beamLen));
    }
    const spiralCurve = new THREE.CatmullRomCurve3(spiralPts);
    const spiralGeo = new THREE.TubeGeometry(spiralCurve, 40, 0.045, 5, false);
    const spiralMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const spiralMesh = new THREE.Mesh(spiralGeo, spiralMat);
    group.add(spiralMesh);

    // هـ) 5 حلقات اختراق حاجز الصوت على طول المسار
    const sonicRings = [];
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfda4af,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (let i = 0; i < 5; i++) {
      const rMesh = new THREE.Mesh(this.shared.thinRingGeo, ringMat);
      const startZ = 1.5 + i * (beamLen * 0.19);
      rMesh.position.z = startZ;
      const baseScale = 0.45 + i * 0.14;
      rMesh.scale.setScalar(baseScale);
      group.add(rMesh);
      sonicRings.push({ mesh: rMesh, startZ, baseScale });
    }

    this.activeEffects.push({
      type: 'BANG',
      group,
      age: 0,
      maxLife: 0.42,
      ownGeometries: [coreGeo, outerGeo, spiralGeo],
      ownMaterials: [sealOuter.material, sealInner.material, coreMat, outerMat, spiralMat, ringMat],
      update(t) {
        const inv = 1 - t;
        const widthPulse = Math.sin(Math.min(1, t * 2.4) * Math.PI * 0.5) * inv;

        coreMesh.scale.set(widthPulse * 1.15, widthPulse * 1.15, 1);
        outerMesh.scale.set(0.4 + t * 1.35, 0.4 + t * 1.35, 1);
        spiralMesh.rotation.z = t * 14;
        spiralMesh.scale.set(0.7 + t * 0.7, 0.7 + t * 0.7, 1);

        muzzleSeal.rotation.z = t * 10;
        muzzleSeal.scale.setScalar(1 + t * 0.9);

        coreMat.opacity = inv * 0.98;
        outerMat.opacity = inv * 0.65;
        spiralMat.opacity = inv * 0.88;
        ringMat.opacity = inv * 0.85;
        sealOuter.material.opacity = inv * 0.95;
        sealInner.material.opacity = inv * 0.95;

        for (let i = 0; i < sonicRings.length; i++) {
          const sr = sonicRings[i];
          sr.mesh.position.z = sr.startZ + t * 4.5;
          const sc = sr.baseScale * (1 + t * 1.45);
          sr.mesh.scale.setScalar(sc);
        }
      }
    });
  }

  // --------------------------------------------------------------------------
  // 5. قدرة سلاسل السيطرة (3D Interlocking Chains + Binding Collar)
  // --------------------------------------------------------------------------
  spawnControlChain(playerPos, targetNpc, duration = 2.2) {
    if (!playerPos || !targetNpc) return;

    const group = new THREE.Group();
    this.scene.add(group);

    const crimsonMat = new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0.95
    });
    const goldMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.95
    });

    const maxLinks = 26;
    const links = [];
    for (let i = 0; i < maxLinks; i++) {
      const linkMesh = new THREE.Mesh(
        this.shared.chainLinkGeo,
        i % 2 === 0 ? crimsonMat : goldMat
      );
      group.add(linkMesh);
      links.push(linkMesh);
    }

    // طوق تقييد يلتف حول جسد العدو المستهدف
    const collarRing = new THREE.Mesh(this.shared.ringGeo, goldMat);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.scale.setScalar(0.58);
    group.add(collarRing);

    const startRef = playerPos;
    const upVec = this._upAxis;
    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();
    const linkDir = new THREE.Vector3();
    const linkQuat = new THREE.Quaternion();
    const twistQuat = new THREE.Quaternion();

    this.activeEffects.push({
      type: 'CHAIN',
      group,
      age: 0,
      maxLife: duration,
      ownGeometries: [],
      ownMaterials: [crimsonMat, goldMat],
      update(t, dt, elapsed) {
        const targetPos = targetNpc.group ? targetNpc.group.position : targetNpc;
        // إنهاء السلسلة فوراً إذا مات العدو أو اختفى
        if (!targetPos || (typeof targetNpc.hp === 'number' && targetNpc.hp <= 0)) {
          this.age = this.maxLife;
          return;
        }

        pA.set(startRef.x, startRef.y + 1.05, startRef.z);
        pB.set(targetPos.x, targetPos.y + 1.05, targetPos.z);

        const dist = pA.distanceTo(pB);
        if (dist < 0.1) return;

        linkDir.subVectors(pB, pA).normalize();
        linkQuat.setFromUnitVectors(upVec, linkDir);

        // حركة انطلاق السلسلة في أول 0.12 ثانية
        const extendRatio = Math.min(1, t * 14);
        const visibleCount = Math.max(2, Math.min(maxLinks, Math.floor(dist / 0.24)));

        // ارتخاء بسيط (Catenary sag) ونبض شدّ
        const sagAmount = Math.sin(Math.min(1, t * 4) * Math.PI) * 0.25;

        for (let i = 0; i < maxLinks; i++) {
          const m = links[i];
          if (i >= visibleCount) {
            m.visible = false;
            continue;
          }
          m.visible = true;
          const frac = (i / Math.max(1, visibleCount - 1)) * extendRatio;
          m.position.lerpVectors(pA, pB, frac);
          m.position.y -= Math.sin(frac * Math.PI) * sagAmount;

          // تدوير كل حلقة 90 درجة عن السابقة لتبدو كسلسلة متشابكة حقيقية
          twistQuat.setFromAxisAngle(upVec, (i % 2) * (Math.PI * 0.5) + elapsed * 4);
          m.quaternion.copy(linkQuat).multiply(twistQuat);
        }

        collarRing.position.copy(pB);
        collarRing.rotation.z = elapsed * 6;
        const pulse = 0.54 + Math.sin(elapsed * 18) * 0.06;
        collarRing.scale.setScalar(pulse);

        const fadeOut = t > 0.78 ? (1 - t) / 0.22 : 1.0;
        crimsonMat.opacity = fadeOut * 0.95;
        goldMat.opacity = fadeOut * 0.95;
      }
    });
  }

  // --------------------------------------------------------------------------
  // 6. قدرة السحق المداري (Orbital Crush Domain — ختم أرضي + قبة ضغط هابطة)
  // --------------------------------------------------------------------------
  spawnOrbitalCrushDomain(centerPos, radius = 14) {
    const domainRadius = Math.min(radius, 13.5);
    const group = new THREE.Group();
    group.position.set(centerPos.x, centerPos.y + 0.05, centerPos.z);
    this.scene.add(group);

    // أ) ختم السيطرة الأرضي المرسوم
    const sealGeo = new THREE.PlaneGeometry(domainRadius * 2, domainRadius * 2);
    sealGeo.rotateX(-Math.PI / 2);
    const sealMat = new THREE.MeshBasicMaterial({
      map: this.textures.sigil,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sealMesh = new THREE.Mesh(sealGeo, sealMat);
    group.add(sealMesh);

    // ب) 3 حلقات طاقة ثلاثية الأبعاد تدور باتجاهات متعاكسة
    const ringMatA = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ringMatB = new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const outer3DRing = new THREE.Mesh(this.shared.thinRingGeo, ringMatA);
    outer3DRing.rotation.x = Math.PI / 2;
    outer3DRing.position.y = 0.25;
    outer3DRing.scale.setScalar(domainRadius * 0.95);

    const mid3DRing = new THREE.Mesh(this.shared.thinRingGeo, ringMatB);
    mid3DRing.rotation.x = Math.PI / 2;
    mid3DRing.position.y = 0.55;
    mid3DRing.scale.setScalar(domainRadius * 0.65);

    group.add(outer3DRing, mid3DRing);

    // ج) أسطوانة/قبة ضغط الجاذبية الهابطة من الأعلى
    const pressGeo = new THREE.CylinderGeometry(domainRadius * 0.88, domainRadius * 0.96, 6.5, 24, 1, true);
    const pressMat = new THREE.MeshBasicMaterial({
      map: this.textures.vortex,
      color: 0xc084fc,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const pressMesh = new THREE.Mesh(pressGeo, pressMat);
    pressMesh.position.y = 7.5;
    group.add(pressMesh);

    this.activeEffects.push({
      type: 'CRUSH_DOMAIN',
      group,
      age: 0,
      maxLife: 1.45,
      ownGeometries: [sealGeo, pressGeo],
      ownMaterials: [sealMat, ringMatA, ringMatB, pressMat],
      update(t) {
        // حركة السحق الهابطة السريعة في بداية القدرة
        const slamT = Math.min(1, t / 0.26);
        const easeSlam = 1 - Math.pow(1 - slamT, 3);
        pressMesh.position.y = THREE.MathUtils.lerp(8.5, 1.4, easeSlam);
        pressMesh.scale.y = THREE.MathUtils.lerp(1.35, 0.28, easeSlam);
        pressMesh.rotation.y = t * 5.0;

        sealMesh.rotation.y = t * 1.4;
        outer3DRing.rotation.z = -t * 2.5;
        mid3DRing.rotation.z = t * 3.8;

        const fade = t > 0.65 ? (1 - t) / 0.35 : 1.0;
        sealMat.opacity = fade * 0.95;
        ringMatA.opacity = fade * 0.85;
        ringMatB.opacity = fade * 0.85;
        pressMat.opacity = (1 - t) * 0.75;
      }
    });
  }

  // --------------------------------------------------------------------------
  // 7. عمود الحكم (Judgment Pillar — صاعقة سماوية مزدوجة الطبقات)
  // --------------------------------------------------------------------------
  spawnJudgmentPillar(targetPos) {
    const group = new THREE.Group();
    group.position.set(targetPos.x, targetPos.y, targetPos.z);
    this.scene.add(group);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const coreMesh = new THREE.Mesh(this.shared.pillarCoreGeo, coreMat);
    coreMesh.position.y = 11;

    const outerMat = new THREE.MeshBasicMaterial({
      map: this.textures.vortex,
      color: 0xe11d48,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const outerMesh = new THREE.Mesh(this.shared.pillarOuterGeo, outerMat);
    outerMesh.position.y = 11;

    const groundRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const groundRing = new THREE.Mesh(this.shared.ringGeo, groundRingMat);
    groundRing.rotation.x = Math.PI / 2;
    groundRing.position.y = 0.12;

    group.add(coreMesh, outerMesh, groundRing);

    this.activeEffects.push({
      type: 'PILLAR',
      group,
      age: 0,
      maxLife: 0.62,
      ownGeometries: [],
      ownMaterials: [coreMat, outerMat, groundRingMat],
      update(t) {
        const inv = 1 - t;
        const beamScale = (t < 0.2 ? t / 0.2 : 1) * inv;
        coreMesh.scale.set(beamScale * 1.2, 1, beamScale * 1.2);
        outerMesh.scale.set(0.65 + t * 0.85, 1, 0.65 + t * 0.85);
        outerMesh.rotation.y = t * 9;

        groundRing.scale.setScalar(0.5 + t * 3.4);

        coreMat.opacity = inv * 0.95;
        outerMat.opacity = inv * 0.85;
        groundRingMat.opacity = inv * 0.95;
      }
    });
  }

  // --------------------------------------------------------------------------
  // 8. موجات الصدمة والشرارات (Shockwave Rings & Sparks)
  // --------------------------------------------------------------------------
  spawnShockwaveRing(originPos, color = 0xef4444, maxRadius = 4.5) {
    const group = new THREE.Group();
    group.position.set(originPos.x, originPos.y + 0.14, originPos.z);
    this.scene.add(group);

    const matMain = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const matEcho = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const mainRing = new THREE.Mesh(this.shared.ringGeo, matMain);
    mainRing.rotation.x = Math.PI / 2;

    const echoRing = new THREE.Mesh(this.shared.thinRingGeo, matEcho);
    echoRing.rotation.x = Math.PI / 2;

    group.add(mainRing, echoRing);

    this.activeEffects.push({
      type: 'SHOCKWAVE',
      group,
      age: 0,
      maxLife: 0.45,
      ownGeometries: [],
      ownMaterials: [matMain, matEcho],
      update(t) {
        const ease = 1 - Math.pow(1 - t, 3);
        const inv = 1 - t;
        mainRing.scale.setScalar(0.35 + ease * maxRadius);
        echoRing.scale.setScalar(0.2 + ease * maxRadius * 0.72);
        matMain.opacity = inv * 0.92;
        matEcho.opacity = inv * 0.75;
      }
    });
  }

  spawnSparks(originPos, color = 0xfacc15, count = 10) {
    const safeCount = Math.min(count, 22);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const items = [];
    for (let i = 0; i < safeCount; i++) {
      const m = new THREE.Mesh(this.shared.sparkGeo, mat);
      m.position.set(originPos.x, originPos.y + 0.9, originPos.z);
      const theta = Math.random() * Math.PI * 2;
      const speed = 3.2 + Math.random() * 6.5;
      const vy = 2.0 + Math.random() * 5.0;
      this.scene.add(m);
      items.push({
        mesh: m,
        vx: Math.cos(theta) * speed,
        vy,
        vz: Math.sin(theta) * speed
      });
    }

    this.sparks.push({
      items,
      mat,
      age: 0,
      maxLife: 0.42
    });
  }

  // --------------------------------------------------------------------------
  // 9. التحديث الرئيسي في حلقة اللعب (60+ FPS Loop)
  // --------------------------------------------------------------------------
  update(dt, playerPos, isLevitating = false, elapsed = 0) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0.0001), 0.05);

    // تحديث هالة الطيران
    if (this.levitateGroup) {
      this.levitateGroup.visible = Boolean(isLevitating);
      if (isLevitating && playerPos) {
        this.levitateGroup.position.set(playerPos.x, playerPos.y + 0.06, playerPos.z);
        this.levitateOuter.rotation.z = elapsed * 2.8;
        this.levitateInner.rotation.z = -elapsed * 4.2;
        const pulse = 1 + Math.sin(elapsed * 6) * 0.06;
        this.levitateOuter.scale.setScalar(0.75 * pulse);
      }
    }

    // تحديث القدرات النشطة وتنظيف المنتهي منها
    for (let i = this.activeEffects.length - 1; i >= 0; i--) {
      const fx = this.activeEffects[i];
      fx.age += safeDt;
      const t = Math.min(1, fx.age / Math.max(0.01, fx.maxLife));

      if (fx.update) fx.update(t, safeDt, elapsed);

      if (fx.age >= fx.maxLife) {
        this.scene.remove(fx.group);
        if (fx.ownGeometries) {
          for (let g = 0; g < fx.ownGeometries.length; g++) fx.ownGeometries[g].dispose();
        }
        if (fx.ownMaterials) {
          for (let m = 0; m < fx.ownMaterials.length; m++) fx.ownMaterials[m].dispose();
        }
        this.activeEffects.splice(i, 1);
      }
    }

    // تحديث الشرارات
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const batch = this.sparks[i];
      batch.age += safeDt;
      const t = Math.min(1, batch.age / batch.maxLife);
      batch.mat.opacity = 1 - t;

      for (let j = 0; j < batch.items.length; j++) {
        const sp = batch.items[j];
        sp.vy -= 16 * safeDt;
        sp.mesh.position.x += sp.vx * safeDt;
        sp.mesh.position.y += sp.vy * safeDt;
        sp.mesh.position.z += sp.vz * safeDt;
        const s = Math.max(0.05, 1 - t);
        sp.mesh.scale.set(s * 0.7, s * 1.6, s * 0.7);
      }

      if (batch.age >= batch.maxLife) {
        for (let j = 0; j < batch.items.length; j++) {
          this.scene.remove(batch.items[j].mesh);
        }
        batch.mat.dispose();
        this.sparks.splice(i, 1);
      }
    }
  }
}
