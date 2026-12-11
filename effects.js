// ============================================================================
// effects.js — نظام المؤثرات البصرية والجسيمات (السيف، قدرات ماكيما، والمستقبل)
// ============================================================================
import * as THREE from 'three';

export class EffectsSystem {
  constructor(scene) {
    this.scene = scene;

    // مصفوفات المؤثرات النشطة
    this.sparks = [];
    this.rings = [];
    this.beams = [];
    this.chains = [];
    this.crushDomains = [];

    // [ANTI-GLITCH] مشاركة شكل الشرارة لتقليل استهلاك الذاكرة على الموبايل والآيباد
    this.sharedSparkGeo = new THREE.OctahedronGeometry(0.055, 0);

    // إعداد شريط أثر السيف المتوهج (Sword Slash Ribbon Trail)
    this.maxTrailSegments = 18;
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

  // تحديث شريط أثر السيف أثناء الضربات الثلاثية
  recordSlashPoint(baseVec, tipVec, isActive, comboStep = 1) {
    if (isActive) {
      this.trailHistory.unshift({ base: baseVec.clone(), tip: tipVec.clone() });
      if (this.trailHistory.length > this.maxTrailSegments) {
        this.trailHistory.pop();
      }
      const colors = [0xef4444, 0xf97316, 0xfacc15];
      this.trailMat.color.setHex(colors[(comboStep - 1) % 3]);
      this.trailMat.opacity = 0.85;
    } else {
      this.trailMat.opacity = Math.max(0, this.trailMat.opacity - 0.09);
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

  // 1. شعاع الضغط الساحق لقدرة ماكيما (بانغ!)
  spawnBangBeam(startPos, dirVec, length = 26) {
    const group = new THREE.Group();
    const center = startPos.clone().addScaledVector(dirVec, length * 0.5);
    group.position.copy(center);
    group.rotation.y = Math.atan2(dirVec.x, dirVec.z);

    const coreGeo = new THREE.CylinderGeometry(0.18, 0.45, length, 14, 1, true);
    coreGeo.rotateX(Math.PI / 2);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);

    const outerGeo = new THREE.CylinderGeometry(0.65, 1.45, length, 16, 1, true);
    outerGeo.rotateX(Math.PI / 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const outer = new THREE.Mesh(outerGeo, outerMat);
    group.add(outer);

    this.scene.add(group);
    this.beams.push({
      group,
      coreGeo,
      coreMat,
      outerGeo,
      outerMat,
      life: 0.42,
      maxLife: 0.42
    });
  }

  // 2. سلاسل السيطرة القرمزية التي تقيد الأعداء
  spawnControlChain(originPos, targetNPC, duration = 2.8) {
    const geo = new THREE.CylinderGeometry(0.045, 0.045, 1, 8);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.92
    });
    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);

    const collarGeo = new THREE.TorusGeometry(0.45, 0.05, 8, 20);
    const collarMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.9
    });
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.rotation.x = Math.PI / 2;
    this.scene.add(collar);

    this.chains.push({
      mesh,
      geo,
      mat,
      collar,
      collarGeo,
      collarMat,
      originPos,
      targetNPC,
      life: duration,
      maxLife: duration
    });
  }

  // 3. هالة السحق السماوي (Orbital Crush Domain)
  spawnOrbitalCrushDomain(centerPos, radius = 15) {
    const group = new THREE.Group();
    group.position.copy(centerPos);

    const groundGeo = new THREE.RingGeometry(0.5, radius, 48);
    const groundMat = new THREE.MeshBasicMaterial({
      color: 0x991b1b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55
    });
    const groundCircle = new THREE.Mesh(groundGeo, groundMat);
    groundCircle.rotation.x = -Math.PI / 2;
    groundCircle.position.y = 0.08;
    group.add(groundCircle);

    const haloGeo = new THREE.TorusGeometry(radius * 0.72, 0.35, 12, 48);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.9
    });
    const skyHalo = new THREE.Mesh(haloGeo, haloMat);
    skyHalo.rotation.x = Math.PI / 2;
    skyHalo.position.y = 14;
    group.add(skyHalo);

    this.scene.add(group);
    this.crushDomains.push({
      group,
      groundCircle,
      groundGeo,
      groundMat,
      skyHalo,
      haloGeo,
      haloMat,
      life: 0.75,
      maxLife: 0.75
    });
  }

  // تطاير الشرارات عند الاصطدام
  spawnSparks(pos, colorHex = 0xfde047, count = 16) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1
      });
      const mesh = new THREE.Mesh(this.sharedSparkGeo, mat);
      mesh.position.copy(pos);
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 6.5;
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        mat,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          2.5 + Math.random() * 5.0,
          Math.sin(angle) * speed
        ),
        life: 0.45 + Math.random() * 0.25
      });
    }
  }

  // موجة صدمة دائرية على الأرض
  spawnShockwaveRing(pos, colorHex = 0xef4444, maxScale = 2.8) {
    const geo = new THREE.RingGeometry(0.35, 0.55, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos);
    ring.position.y += 0.06;
    this.scene.add(ring);
    this.rings.push({ mesh: ring, geo, mat, life: 0.38, maxLife: 0.38, maxScale });
  }

  // [جاهز للمستقبل] انفجار هالة عمودية للقدرات المستقبلية أو ظهور الزعماء
  spawnAuraBurst(pos, colorHex = 0xdc2626, count = 24) {
    this.spawnShockwaveRing(pos, colorHex, 4.2);
    this.spawnSparks(pos.clone().add(new THREE.Vector3(0, 1.0, 0)), colorHex, count);
  }

  // تحديث جميع المؤثرات في كل إطار (Frame)
  update(dt, playerPos) {
    // 1. أشعة بانغ!
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      const t = 1 - b.life / b.maxLife;
      b.coreMat.opacity = Math.max(0, 1 - t);
      b.outerMat.opacity = Math.max(0, (1 - t) * 0.75);
      b.group.scale.set(1 + t * 1.4, 1 + t * 1.4, 1);
      if (b.life <= 0) {
        this.scene.remove(b.group);
        b.coreGeo.dispose();
        b.coreMat.dispose();
        b.outerGeo.dispose();
        b.outerMat.dispose();
        this.beams.splice(i, 1);
      }
    }

    // 2. سلاسل السيطرة
    for (let i = this.chains.length - 1; i >= 0; i--) {
      const c = this.chains[i];
      c.life -= dt;
      if (c.life <= 0 || !c.targetNPC || c.targetNPC.hp <= 0) {
        this.scene.remove(c.mesh);
        this.scene.remove(c.collar);
        c.geo.dispose();
        c.mat.dispose();
        c.collarGeo.dispose();
        c.collarMat.dispose();
        this.chains.splice(i, 1);
        continue;
      }

      const start = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
      const end = c.targetNPC.group.position.clone().add(new THREE.Vector3(0, 1.0, 0));
      const mid = start.clone().lerp(end, 0.5);
      const dist = start.distanceTo(end);

      c.mesh.position.copy(mid);
      c.mesh.lookAt(end);
      c.mesh.scale.set(1, 1, Math.max(0.1, dist));
      c.mat.opacity = Math.min(0.92, c.life * 1.5);

      c.collar.position.copy(end);
      c.collar.rotation.z += 5 * dt;
    }

    // 3. هالات السحق السماوي
    for (let i = this.crushDomains.length - 1; i >= 0; i--) {
      const d = this.crushDomains[i];
      d.life -= dt;
      const progress = 1 - d.life / d.maxLife;
      d.skyHalo.position.y = THREE.MathUtils.lerp(14, 0.3, Math.min(1, progress * 1.8));
      d.groundMat.opacity = Math.max(0, (1 - progress) * 0.65);
      d.haloMat.opacity = Math.max(0, (1 - progress) * 0.95);
      if (d.life <= 0) {
        this.scene.remove(d.group);
        d.groundGeo.dispose();
        d.groundMat.dispose();
        d.haloGeo.dispose();
        d.haloMat.dispose();
        this.crushDomains.splice(i, 1);
      }
    }

    // 4. الشرارات
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vel.y -= 14 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += 10 * dt;
      s.mat.opacity = Math.max(0, s.life * 2);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mat.dispose();
        this.sparks.splice(i, 1);
      }
    }

    // 5. الموجات الأرضية
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const progress = 1 - r.life / r.maxLife;
      const scale = 1 + progress * r.maxScale;
      r.mesh.scale.setScalar(scale);
      r.mat.opacity = Math.max(0, (1 - progress) * 0.85);
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.geo.dispose();
        r.mat.dispose();
        this.rings.splice(i, 1);
      }
    }
  }
}
