// ============================================================================
// effects.js — مؤثرات أنمي مدمرة: سلاسل 3D متشابكة، مخاريط بانغ، ودوائر السحق
// ============================================================================
import * as THREE from 'three';

export class EffectsSystem {
  constructor(scene) {
    this.scene = scene;

    this.sparks = [];
    this.debris = [];
    this.rings = [];
    this.beams = [];
    this.chains = [];
    this.crushDomains = [];
    this.pillars = [];

    // [ANTI-GLITCH] مشاركة الأشكال الهندسية لتقليل استهلاك الذاكرة على الآيباد والموبايل
    this.sharedSparkGeo = new THREE.OctahedronGeometry(0.075, 0);
    this.sharedDebrisGeo = new THREE.DodecahedronGeometry(0.18, 0);
    this.sharedChainLinkGeo = new THREE.TorusGeometry(0.115, 0.034, 6, 12);
    this.sharedSiphonOrbGeo = new THREE.SphereGeometry(0.14, 10, 10);

    // خامة دائرة الطقوس السماوية المرسومة بدقة (512x512)
    this.ritualCircleTex = this.createRitualCircleTexture();

    // هالة التحليق الأرضية تحت قدمي ماكيما
    this.levitationGroup = new THREE.Group();
    this.levitationGroup.visible = false;
    this.scene.add(this.levitationGroup);

    const outerLevGeo = new THREE.RingGeometry(1.1, 1.55, 48);
    const outerLevMat = new THREE.MeshBasicMaterial({
      map: this.ritualCircleTex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.levitationDisc = new THREE.Mesh(outerLevGeo, outerLevMat);
    this.levitationDisc.rotation.x = -Math.PI / 2;
    this.levitationGroup.add(this.levitationDisc);

    // إعداد شريط أثر السيف القرمزي
    this.maxTrailSegments = 20;
    this.trailHistory = [];
    this.trailGeo = new THREE.BufferGeometry();
    const vertices = new Float32Array(this.maxTrailSegments * 2 * 3);
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));

    const indices = [];
    for (let i = 0; i < this.maxTrailSegments - 1; i++) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, b, c, b, d, c);
    }
    this.trailGeo.setIndex(indices);

    this.trailMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.trailMesh = new THREE.Mesh(this.trailGeo, this.trailMat);
    this.trailMesh.frustumCulled = false;
    this.scene.add(this.trailMesh);
  }

  // رسم دائرة سحر وطقوس قرمزية عالية الدقة
  createRitualCircleTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;

    ctx.clearRect(0, 0, size, size);

    const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 245);
    grad.addColorStop(0, 'rgba(239, 68, 68, 0.35)');
    grad.addColorStop(0.65, 'rgba(185, 28, 28, 0.25)');
    grad.addColorStop(1, 'rgba(127, 29, 29, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 245, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ef4444';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 6;
    [235, 205, 145, 85].forEach((r, idx) => {
      ctx.strokeStyle = idx % 2 === 0 ? '#ef4444' : '#facc15';
      ctx.lineWidth = idx === 0 ? 7 : 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // نجمة هندسية مزدوجة ورموز طقوس
    for (let s = 0; s < 2; s++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((s * Math.PI) / 4);
      ctx.strokeStyle = s === 0 ? 'rgba(250, 204, 21, 0.85)' : 'rgba(239, 68, 68, 0.85)';
      ctx.lineWidth = 3;
      ctx.strokeRect(-144, -144, 288, 288);
      ctx.restore();
    }

    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * 205, cy + Math.sin(ang) * 205);
      ctx.lineTo(cx + Math.cos(ang) * 235, cy + Math.sin(ang) * 235);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  recordSlashPoint(baseVec, tipVec, isActive, comboStep = 1) {
    if (isActive) {
      this.trailHistory.unshift({ base: baseVec.clone(), tip: tipVec.clone() });
      if (this.trailHistory.length > this.maxTrailSegments) {
        this.trailHistory.pop();
      }
      const colors = [0xef4444, 0xf97316, 0xfacc15];
      this.trailMat.color.setHex(colors[(comboStep - 1) % 3]);
      this.trailMat.opacity = 0.92;
    } else {
      this.trailMat.opacity = Math.max(0, this.trailMat.opacity - 0.085);
      if (this.trailMat.opacity <= 0.01) {
        this.trailHistory.length = 0;
      }
    }

    if (this.trailHistory.length >= 2) {
      const pos = this.trailGeo.attributes.position;
      for (let i = 0; i < this.maxTrailSegments; i++) {
        const sample = this.trailHistory[Math.min(i, this.trailHistory.length - 1)];
        pos.setXYZ(i * 2, sample.base.x, sample.base.y, sample.base.z);
        pos.setXYZ(i * 2 + 1, sample.tip.x, sample.tip.y, sample.tip.z);
      }
      pos.needsUpdate = true;
    }
  }

  // ==========================================================================
  // 1. قدرة (بانغ!) المدمرة: شعاع ثلاثي الطبقات + حلزون بلازما + مخاريط اختراق صوتي
  // ==========================================================================
  spawnBangBeam(startPos, dirVec, length = 36) {
    const group = new THREE.Group();
    const center = startPos.clone().addScaledVector(dirVec, length * 0.5);
    group.position.copy(center);
    group.rotation.y = Math.atan2(dirVec.x, dirVec.z);

    // النواة البيضاء المتوهجة
    const coreGeo = new THREE.CylinderGeometry(0.24, 0.65, length, 16, 1, true);
    coreGeo.rotateX(Math.PI / 2);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      side: THREE.DoubleSide
    });
    group.add(new THREE.Mesh(coreGeo, coreMat));

    // الغلاف القرمزي الخارجي العريض
    const outerGeo = new THREE.CylinderGeometry(0.95, 2.2, length, 18, 1, true);
    outerGeo.rotateX(Math.PI / 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    group.add(new THREE.Mesh(outerGeo, outerMat));

    // مخاريط اختراق جدار الصوت (Mach Cones) على طول الشعاع
    const coneGeos = [];
    const coneMats = [];
    for (let zOff = -length * 0.42; zOff <= length * 0.45; zOff += 5.2) {
      const cGeo = new THREE.ConeGeometry(1.75, 2.4, 20, 1, true);
      cGeo.rotateX(-Math.PI / 2);
      const cMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const cone = new THREE.Mesh(cGeo, cMat);
      cone.position.z = zOff;
      group.add(cone);
      coneGeos.push(cGeo);
      coneMats.push(cMat);
    }

    // أثر احتراق متوهج على الأسفلت أسفل مسار الشعاع
    const scorchGeo = new THREE.PlaneGeometry(2.6, length);
    scorchGeo.rotateX(-Math.PI / 2);
    const scorchMat = new THREE.MeshBasicMaterial({
      color: 0x991b1b,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const scorch = new THREE.Mesh(scorchGeo, scorchMat);
    scorch.position.y = -1.12;
    group.add(scorch);

    this.scene.add(group);
    this.beams.push({
      group,
      coreGeo,
      coreMat,
      outerGeo,
      outerMat,
      coneGeos,
      coneMats,
      scorchGeo,
      scorchMat,
      life: 0.62,
      maxLife: 0.62
    });
  }

  // ==========================================================================
  // 2. سلاسل السيطرة الحقيقية 3D: حلقات متشابكة طويلة + تموج أنمي + سحب طاقة
  // ==========================================================================
  spawnControlChain(originPos, targetNPC, duration = 3.4) {
    const linkCount = 28;
    const chainMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.85,
      metalness: 0.85,
      roughness: 0.2
    });

    const instancedLinks = new THREE.InstancedMesh(this.sharedChainLinkGeo, chainMat, linkCount);
    instancedLinks.frustumCulled = false;
    this.scene.add(instancedLinks);

    // طوق السيطرة المزدوج حول العدو
    const collarGeo = new THREE.TorusGeometry(0.56, 0.055, 8, 24);
    const collarMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.95
    });
    const collar1 = new THREE.Mesh(collarGeo, collarMat);
    collar1.rotation.x = Math.PI / 2;
    this.scene.add(collar1);

    const collar2 = new THREE.Mesh(collarGeo, collarMat);
    collar2.rotation.x = Math.PI / 2;
    this.scene.add(collar2);

    // كرة طاقة مسحوبة تتحرك من العدو إلى ماكيما على طول السلسلة
    const siphonMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95
    });
    const siphonOrb = new THREE.Mesh(this.sharedSiphonOrbGeo, siphonMat);
    this.scene.add(siphonOrb);

    this.chains.push({
      instancedLinks,
      chainMat,
      linkCount,
      collar1,
      collar2,
      collarGeo,
      collarMat,
      siphonOrb,
      siphonMat,
      targetNPC,
      phaseSeed: Math.random() * Math.PI * 2,
      life: duration,
      maxLife: duration
    });
  }

  // ==========================================================================
  // 3. السحق السماوي: دائرة طقوس عملاقة + هالة كسوف هابطة + أعمدة ضوء + أنقاض
  // ==========================================================================
  spawnOrbitalCrushDomain(centerPos, radius = 22) {
    const group = new THREE.Group();
    group.position.copy(centerPos);

    // دائرة الطقوس السماوية المرسومة على الأرض
    const groundGeo = new THREE.PlaneGeometry(radius * 2, radius * 2);
    const groundMat = new THREE.MeshBasicMaterial({
      map: this.ritualCircleTex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const groundCircle = new THREE.Mesh(groundGeo, groundMat);
    groundCircle.rotation.x = -Math.PI / 2;
    groundCircle.position.y = 0.06;
    group.add(groundCircle);

    // هالة الكسوف القرمزية العملاقة الهابطة من السماء
    const haloGeo = new THREE.TorusGeometry(radius * 0.78, 0.55, 14, 56);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.98
    });
    const skyHalo = new THREE.Mesh(haloGeo, haloMat);
    skyHalo.rotation.x = Math.PI / 2;
    skyHalo.position.y = 26;
    group.add(skyHalo);

    // نواة كسوف مظلمة تتوسط السماء
    const eclipseGeo = new THREE.SphereGeometry(radius * 0.24, 24, 24);
    const eclipseMat = new THREE.MeshBasicMaterial({
      color: 0x1e050a,
      transparent: true,
      opacity: 0.9
    });
    const eclipseOrb = new THREE.Mesh(eclipseGeo, eclipseMat);
    eclipseOrb.position.y = 26;
    group.add(eclipseOrb);

    this.scene.add(group);
    this.crushDomains.push({
      group,
      groundCircle,
      groundGeo,
      groundMat,
      skyHalo,
      haloGeo,
      haloMat,
      eclipseOrb,
      eclipseGeo,
      eclipseMat,
      life: 1.15,
      maxLife: 1.15
    });

    // تطاير شظايا وأنقاض الأسفلت
    this.spawnDebris(centerPos, 20);
  }

  // عمود ضوء قرمزي ساقط فوق كل عدو مستهدف
  spawnJudgmentPillar(pos) {
    const geo = new THREE.CylinderGeometry(0.45, 1.35, 28, 16, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos).add(new THREE.Vector3(0, 14, 0));
    this.scene.add(mesh);
    this.pillars.push({ mesh, geo, mat, life: 0.65, maxLife: 0.65 });
  }

  // تطاير شظايا وأنقاض الأرضية عند الانفجارات
  spawnDebris(pos, count = 14) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0x7f1d1d : 0x1e293b,
        roughness: 0.85
      });
      const mesh = new THREE.Mesh(this.sharedDebrisGeo, mat);
      mesh.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 3, 0.3, (Math.random() - 0.5) * 3));
      const scale = 0.6 + Math.random() * 1.4;
      mesh.scale.setScalar(scale);

      const angle = Math.random() * Math.PI * 2;
      const speed = 3.5 + Math.random() * 9.5;
      this.scene.add(mesh);
      this.debris.push({
        mesh,
        mat,
        vel: new THREE.Vector3(Math.cos(angle) * speed, 6.0 + Math.random() * 8.5, Math.sin(angle) * speed),
        rotVel: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
        life: 0.85 + Math.random() * 0.45
      });
    }
  }

  spawnSparks(pos, colorHex = 0xfde047, count = 18) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1
      });
      const mesh = new THREE.Mesh(this.sharedSparkGeo, mat);
      mesh.position.copy(pos);
      const angle = Math.random() * Math.PI * 2;
      const speed = 3.0 + Math.random() * 8.0;
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        mat,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          3.0 + Math.random() * 6.5,
          Math.sin(angle) * speed
        ),
        life: 0.5 + Math.random() * 0.3
      });
    }
  }

  spawnShockwaveRing(pos, colorHex = 0xef4444, maxScale = 3.2) {
    const geo = new THREE.RingGeometry(0.4, 0.72, 36);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos);
    ring.position.y += 0.08;
    this.scene.add(ring);
    this.rings.push({ mesh: ring, geo, mat, life: 0.45, maxLife: 0.45, maxScale });
  }

  update(dt, playerPos, isLevitating = false, elapsed = 0) {
    // 0. تحديث دائرة التحليق السفلية لماكيما
    this.levitationGroup.visible = isLevitating;
    if (isLevitating) {
      this.levitationGroup.position.set(playerPos.x, playerPos.y - 0.12, playerPos.z);
      this.levitationDisc.rotation.z += 1.8 * dt;
    }

    // 1. أشعة بانغ!
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      const t = 1 - b.life / b.maxLife;
      b.coreMat.opacity = Math.max(0, 1 - t * 1.15);
      b.outerMat.opacity = Math.max(0, (1 - t) * 0.85);
      b.scorchMat.opacity = Math.max(0, (1 - t) * 0.75);
      b.coneMats.forEach((cm) => { cm.opacity = Math.max(0, (1 - t) * 0.8); });
      b.group.scale.set(1 + t * 1.65, 1 + t * 1.65, 1);

      if (b.life <= 0) {
        this.scene.remove(b.group);
        b.coreGeo.dispose();
        b.coreMat.dispose();
        b.outerGeo.dispose();
        b.outerMat.dispose();
        b.scorchGeo.dispose();
        b.scorchMat.dispose();
        b.coneGeos.forEach((g) => g.dispose());
        b.coneMats.forEach((m) => m.dispose());
        this.beams.splice(i, 1);
      }
    }

    // 2. سلاسل السيطرة الحقيقية 3D (حلقات متشابكة طويلة + تموج أنمي + سحب طاقة)
    const dummy = new THREE.Object3D();
    const upVec = new THREE.Vector3(0, 1, 0);

    for (let i = this.chains.length - 1; i >= 0; i--) {
      const c = this.chains[i];
      c.life -= dt;
      if (c.life <= 0 || !c.targetNPC || c.targetNPC.hp <= 0) {
        this.scene.remove(c.instancedLinks);
        this.scene.remove(c.collar1);
        this.scene.remove(c.collar2);
        this.scene.remove(c.siphonOrb);
        c.instancedLinks.dispose();
        c.chainMat.dispose();
        c.collarGeo.dispose();
        c.collarMat.dispose();
        c.siphonMat.dispose();
        this.chains.splice(i, 1);
        continue;
      }

      const start = playerPos.clone().add(new THREE.Vector3(0, 1.25, 0));
      const end = c.targetNPC.group.position.clone().add(new THREE.Vector3(0, 1.0, 0));
      const dir = end.clone().sub(start);
      const dist = Math.max(0.2, dir.length());
      const forward = dir.clone().normalize();
      const side = new THREE.Vector3().crossVectors(forward, upVec).normalize();

      // تمدد السلسلة بسرعة خاطفة في أول 0.18 ثانية
      const castProgress = Math.min(1, (c.maxLife - c.life) / 0.18);
      const activeEnd = start.clone().lerp(end, castProgress);

      for (let k = 0; k < c.linkCount; k++) {
        const frac = k / (c.linkCount - 1);
        const point = start.clone().lerp(activeEnd, frac);

        // انحناء السلسلة للأسفل مع تموّج أنمي حي
        const sag = Math.sin(frac * Math.PI) * Math.min(1.1, dist * 0.06);
        const whipWave = Math.sin(frac * Math.PI * 3 - elapsed * 14 + c.phaseSeed) * 0.14 * Math.sin(frac * Math.PI);
        point.y -= sag;
        point.addScaledVector(side, whipWave);

        dummy.position.copy(point);
        dummy.lookAt(point.clone().add(forward));
        // تناوب دوران كل حلقة 90 درجة لتبدو كسلسلة حقيقية متشابكة
        dummy.rotateZ(k % 2 === 0 ? 0 : Math.PI / 2);
        const linkScale = THREE.MathUtils.clamp(dist / (c.linkCount * 0.14), 0.75, 1.85);
        dummy.scale.setScalar(linkScale);
        dummy.updateMatrix();
        c.instancedLinks.setMatrixAt(k, dummy.matrix);
      }
      c.instancedLinks.instanceMatrix.needsUpdate = true;

      // تحديث طوقي السيطرة حول العدو
      c.collar1.position.copy(end).add(new THREE.Vector3(0, 0.25, 0));
      c.collar1.rotation.z += 6 * dt;
      c.collar2.position.copy(end).add(new THREE.Vector3(0, -0.22, 0));
      c.collar2.rotation.z -= 6 * dt;

      // حركة كرة الطاقة المسحوبة من العدو إلى ماكيما
      const siphonT = (elapsed * 1.6 + c.phaseSeed) % 1;
      c.siphonOrb.position.copy(end).lerp(start, siphonT);
    }

    // 3. هالات السحق السماوي
    for (let i = this.crushDomains.length - 1; i >= 0; i--) {
      const d = this.crushDomains[i];
      d.life -= dt;
      const progress = 1 - d.life / d.maxLife;
      const dropT = Math.min(1, progress * 2.6);
      d.skyHalo.position.y = THREE.MathUtils.lerp(26, 0.35, dropT * dropT);
      d.eclipseOrb.position.y = THREE.MathUtils.lerp(26, 1.2, dropT * dropT);
      d.groundCircle.rotation.z += 1.4 * dt;

      const fade = progress > 0.55 ? 1 - (progress - 0.55) / 0.45 : 1;
      d.groundMat.opacity = Math.max(0, fade * 0.92);
      d.haloMat.opacity = Math.max(0, fade * 0.98);
      d.eclipseMat.opacity = Math.max(0, fade * 0.88);

      if (d.life <= 0) {
        this.scene.remove(d.group);
        d.groundGeo.dispose();
        d.groundMat.dispose();
        d.haloGeo.dispose();
        d.haloMat.dispose();
        d.eclipseGeo.dispose();
        d.eclipseMat.dispose();
        this.crushDomains.splice(i, 1);
      }
    }

    // 4. أعمدة الضوء السماوية
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i];
      p.life -= dt;
      const t = 1 - p.life / p.maxLife;
      p.mat.opacity = Math.max(0, (1 - t) * 0.85);
      p.mesh.scale.set(1 + t * 0.9, 1, 1 + t * 0.9);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.geo.dispose();
        p.mat.dispose();
        this.pillars.splice(i, 1);
      }
    }

    // 5. تطاير الأنقاض والشظايا
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const db = this.debris[i];
      db.life -= dt;
      db.vel.y -= 22 * dt;
      db.mesh.position.addScaledVector(db.vel, dt);
      db.mesh.rotation.x += db.rotVel.x * dt;
      db.mesh.rotation.y += db.rotVel.y * dt;
      if (db.mesh.position.y < 0.08) {
        db.mesh.position.y = 0.08;
        db.vel.y *= -0.35;
        db.vel.x *= 0.7;
        db.vel.z *= 0.7;
      }
      if (db.life <= 0) {
        this.scene.remove(db.mesh);
        db.mat.dispose();
        this.debris.splice(i, 1);
      }
    }

    // 6. الشرارات
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vel.y -= 16 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += 12 * dt;
      s.mat.opacity = Math.max(0, s.life * 2);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mat.dispose();
        this.sparks.splice(i, 1);
      }
    }

    // 7. الموجات الأرضية
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const progress = 1 - r.life / r.maxLife;
      const scale = 1 + progress * r.maxScale;
      r.mesh.scale.setScalar(scale);
      r.mat.opacity = Math.max(0, (1 - progress) * 0.9);
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.geo.dispose();
        r.mat.dispose();
        this.rings.splice(i, 1);
      }
    }
  }
}
