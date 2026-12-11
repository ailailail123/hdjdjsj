import * as THREE from 'three';

/**
 * إعدادات قدرة بانغ (BANG) بأسلوب الأنمي
 */
export const BANG_ABILITY_CONFIG = {
  id: 'BANG',
  energyCost: 20,
  baseDamage: 65,
  maxRange: 42,
  beamRadius: 2.5,
  knockback: 14.5,
  stunDuration: 0.65,
  duration: 0.44,
  hitStop: 0.032,
  cameraShake: 0.36,
  aimConeDot: 0.76,
  fingerLeadOffset: 0.24,
  fallbackHeight: 1.26,
  colors: {
    coreBeam: 0xfff1f2,
    innerPlasma: 0xfb7185,
    outerAura: 0xe11d48,
    shockRing: 0xfda4af,
    impactFlash: 0xfef08a
  }
};

/**
 * كلاس قدرة بانغ (BANG) الكامل — تصويب دقيق + شعاع أنمي متعدد الطبقات + موجات صدمة
 */
export class BangAnimeAbility {
  constructor(scene, overrides = {}) {
    this.scene = scene;
    this.config = {
      ...BANG_ABILITY_CONFIG,
      ...overrides,
      colors: {
        ...BANG_ABILITY_CONFIG.colors,
        ...(overrides?.colors || {})
      }
    };
    this.activeBeams = [];
    this.activeRings = [];
    this.activeBursts = [];
  }

  /**
   * حساب اتجاه الإطلاق الدقيق مع مساعدة تصويب ناعمة نحو أقرب عدو في مجال النظر
   */
  computeAim(playerPos, playerYaw, fingerWorldPos, npcs = []) {
    const baseDir = new THREE.Vector3(
      Math.sin(playerYaw || 0),
      0,
      Math.cos(playerYaw || 0)
    );
    if (baseDir.lengthSq() < 1e-6) baseDir.set(0, 0, 1);
    else baseDir.normalize();

    let bestDir = baseDir.clone();
    let bestScore = -Infinity;
    let lockedTarget = null;

    if (playerPos && Array.isArray(npcs)) {
      for (let i = 0; i < npcs.length; i++) {
        const npc = npcs[i];
        const pos = npc?.group?.position;
        if (!pos) continue;

        const dx = pos.x - playerPos.x;
        const dz = pos.z - playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.8 || dist > this.config.maxRange) continue;

        const nx = dx / dist;
        const nz = dz / dist;
        const dot = baseDir.x * nx + baseDir.z * nz;

        if (dot >= this.config.aimConeDot) {
          const score = dot * 2.2 - dist / Math.max(1, this.config.maxRange);
          if (score > bestScore) {
            bestScore = score;
            bestDir.set(nx, 0, nz).normalize();
            lockedTarget = npc;
          }
        }
      }
    }

    const origin = new THREE.Vector3();
    if (fingerWorldPos && Number.isFinite(fingerWorldPos.x)) {
      origin.copy(fingerWorldPos).addScaledVector(bestDir, this.config.fingerLeadOffset);
    } else if (playerPos) {
      origin
        .set(playerPos.x, playerPos.y + this.config.fallbackHeight, playerPos.z)
        .addScaledVector(bestDir, 0.78);
    }

    return { origin, direction: bestDir, lockedTarget };
  }

  /**
   * فحص الأهداف الواقعة ضمن مسار الشعاع الأسطواني
   */
  detectHits(origin, direction, npcs = []) {
    const hits = [];
    if (!Array.isArray(npcs)) return hits;

    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      const pos = npc?.group?.position;
      if (!pos) continue;

      const dx = pos.x - origin.x;
      const dz = pos.z - origin.z;
      const along = dx * direction.x + dz * direction.z;

      if (along >= -0.4 && along <= this.config.maxRange) {
        const perpSq = Math.max(0, dx * dx + dz * dz - along * along);
        const perp = Math.sqrt(perpSq);
        if (perp <= this.config.beamRadius) {
          hits.push({
            npc,
            distance: along,
            lateralOffset: perp,
            impactPoint: new THREE.Vector3(pos.x, pos.y + 1.05, pos.z)
          });
        }
      }
    }

    hits.sort((a, b) => a.distance - b.distance);
    return hits;
  }

  /**
   * توليد التأثير البصري الكامل لقدرة BANG بأسلوب الأنمي
   */
  spawnVisuals(origin, direction, length, hits = []) {
    if (!this.scene) return;

    const safeLen = Math.max(3, Math.min(length, this.config.maxRange));
    const midPos = origin.clone().addScaledVector(direction, safeLen * 0.5);
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, direction.clone().normalize());

    // 1. مجموعة الشعاع ثلاثي الطبقات (قلب ناصع + بلازما داخلية + هالة قرمزية)
    const beamGroup = new THREE.Group();
    beamGroup.position.copy(midPos);
    beamGroup.quaternion.copy(quat);

    const coreGeo = new THREE.CylinderGeometry(0.055, 0.11, safeLen, 10, 1, true);
    const coreMat = new THREE.MeshBasicMaterial({
      color: this.config.colors.coreBeam,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    beamGroup.add(coreMesh);

    const innerGeo = new THREE.CylinderGeometry(0.14, 0.24, safeLen, 12, 1, true);
    const innerMat = new THREE.MeshBasicMaterial({
      color: this.config.colors.innerPlasma,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    beamGroup.add(innerMesh);

    const auraGeo = new THREE.CylinderGeometry(0.28, 0.42, safeLen, 12, 1, true);
    const auraMat = new THREE.MeshBasicMaterial({
      color: this.config.colors.outerAura,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const auraMesh = new THREE.Mesh(auraGeo, auraMat);
    beamGroup.add(auraMesh);

    this.scene.add(beamGroup);
    this.activeBeams.push({
      group: beamGroup,
      coreMesh,
      innerMesh,
      auraMesh,
      coreGeo,
      coreMat,
      innerGeo,
      innerMat,
      auraGeo,
      auraMat,
      age: 0,
      maxAge: 0.26
    });

    // 2. حلقة موجة الصدمة الأرضية عند الإطلاق
    this._spawnShockRing(
      new THREE.Vector3(origin.x, Math.max(0.05, origin.y - 1.15), origin.z),
      this.config.colors.shockRing,
      7.5,
      0.32
    );

    // 3. حلقات صدمة عمودية أمام طرف الإصبع (Muzzle Shock Rings)
    this._spawnMuzzleRing(origin.clone().addScaledVector(direction, 0.35), quat, 2.8, 0.22);
    this._spawnMuzzleRing(origin.clone().addScaledVector(direction, 1.4), quat, 4.2, 0.26);

    // 4. وميض انفجار عند كل هدف مصاب
    for (let i = 0; i < hits.length; i++) {
      this._spawnImpactBurst(hits[i].impactPoint);
    }
  }

  _spawnShockRing(pos, color, maxScale, maxAge) {
    const geo = new THREE.RingGeometry(0.18, 0.44, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.activeRings.push({ mesh, geo, mat, age: 0, maxAge, maxScale, isVertical: false });
  }

  _spawnMuzzleRing(pos, beamQuat, maxScale, maxAge) {
    const geo = new THREE.RingGeometry(0.12, 0.28, 20);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: this.config.colors.coreBeam,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    mesh.quaternion.copy(beamQuat);
    this.scene.add(mesh);
    this.activeRings.push({ mesh, geo, mat, age: 0, maxAge, maxScale, isVertical: true });
  }

  _spawnImpactBurst(pos) {
    const geo = new THREE.SphereGeometry(0.35, 12, 10);
    const mat = new THREE.MeshBasicMaterial({
      color: this.config.colors.impactFlash,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.activeBursts.push({ mesh, geo, mat, age: 0, maxAge: 0.22 });
  }

  /**
   * تنفيذ القدرة بالكامل وإرجاع تفاصيل الضربات والاتجاه لتطبيق الضرر
   */
  fire({ playerPos, playerYaw, fingerWorldPos, npcs = [] }) {
    const { origin, direction, lockedTarget } = this.computeAim(
      playerPos,
      playerYaw,
      fingerWorldPos,
      npcs
    );
    const hits = this.detectHits(origin, direction, npcs);

    const beamLength = hits.length > 0
      ? Math.min(this.config.maxRange, Math.max(4.5, hits[hits.length - 1].distance + 2.5))
      : this.config.maxRange;

    this.spawnVisuals(origin, direction, beamLength, hits);

    return {
      origin,
      direction,
      lockedTarget,
      hits,
      config: this.config
    };
  }

  /**
   * تحديث الحركة والتلاشي السلس في كل إطار (يُستدعى داخل animate)
   */
  update(dt) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0.0001), 0.1);

    for (let i = this.activeBeams.length - 1; i >= 0; i--) {
      const b = this.activeBeams[i];
      b.age += safeDt;
      const t = Math.min(1, b.age / b.maxAge);
      const easeOut = 1 - Math.pow(t, 1.65);

      const radial = Math.max(0.02, easeOut);
      b.coreMesh.scale.set(radial, 1, radial);
      b.innerMesh.scale.set(radial * 1.1, 1, radial * 1.1);
      b.auraMesh.scale.set(radial * 1.25, 1, radial * 1.25);

      b.coreMat.opacity = 0.98 * easeOut;
      b.innerMat.opacity = 0.78 * easeOut;
      b.auraMat.opacity = 0.55 * easeOut;

      if (b.age >= b.maxAge) {
        this.scene.remove(b.group);
        b.coreGeo.dispose();
        b.coreMat.dispose();
        b.innerGeo.dispose();
        b.innerMat.dispose();
        b.auraGeo.dispose();
        b.auraMat.dispose();
        this.activeBeams.splice(i, 1);
      }
    }

    for (let i = this.activeRings.length - 1; i >= 0; i--) {
      const r = this.activeRings[i];
      r.age += safeDt;
      const t = Math.min(1, r.age / r.maxAge);
      const s = 1 + t * r.maxScale;
      if (r.isVertical) r.mesh.scale.set(s, 1, s);
      else r.mesh.scale.set(s, 1, s);
      r.mat.opacity = 0.88 * (1 - t);

      if (r.age >= r.maxAge) {
        this.scene.remove(r.mesh);
        r.geo.dispose();
        r.mat.dispose();
        this.activeRings.splice(i, 1);
      }
    }

    for (let i = this.activeBursts.length - 1; i >= 0; i--) {
      const burst = this.activeBursts[i];
      burst.age += safeDt;
      const t = Math.min(1, burst.age / burst.maxAge);
      const s = 1 + t * 4.5;
      burst.mesh.scale.setScalar(s);
      burst.mat.opacity = 0.95 * (1 - t);

      if (burst.age >= burst.maxAge) {
        this.scene.remove(burst.mesh);
        burst.geo.dispose();
        burst.mat.dispose();
        this.activeBursts.splice(i, 1);
      }
    }
  }

  dispose() {
    for (const b of this.activeBeams) {
      this.scene.remove(b.group);
      b.coreGeo.dispose();
      b.coreMat.dispose();
      b.innerGeo.dispose();
      b.innerMat.dispose();
      b.auraGeo.dispose();
      b.auraMat.dispose();
    }
    this.activeBeams.length = 0;

    for (const r of this.activeRings) {
      this.scene.remove(r.mesh);
      r.geo.dispose();
      r.mat.dispose();
    }
    this.activeRings.length = 0;

    for (const burst of this.activeBursts) {
      this.scene.remove(burst.mesh);
      burst.geo.dispose();
      burst.mat.dispose();
    }
    this.activeBursts.length = 0;
  }
}
