// ============================================================================
// aura-system.js — نظام الهالة والتحولات متعددة المراحل وتوهج العيون والشعر
// ============================================================================
import * as THREE from 'three';

export const TRANSFORMATION_STAGES = [
  {
    id: 'BASE',
    index: 0,
    name: 'الطور العادي',
    powerMult: 1.0,
    speedMult: 1.0,
    regenMult: 1.0,
    primaryColor: 0xf43f5e,
    secondaryColor: 0xfacc15,
    eyeGlowHex: '#eab308',
    hairEmissiveHex: 0x000000,
    auraIntensity: 0.0,
    showHalo: false
  },
  {
    id: 'AWAKENED',
    index: 1,
    name: 'الطور ١: يقظة السيطرة',
    powerMult: 1.38,
    speedMult: 1.18,
    regenMult: 1.45,
    primaryColor: 0xef4444,
    secondaryColor: 0xfacc15,
    eyeGlowHex: '#fef08a',
    hairEmissiveHex: 0x7f1d1d,
    auraIntensity: 0.65,
    showHalo: true
  },
  {
    id: 'DOMINION',
    index: 2,
    name: 'الطور ٢: السيادة المطلقة',
    powerMult: 1.85,
    speedMult: 1.34,
    regenMult: 2.0,
    primaryColor: 0xa855f7,
    secondaryColor: 0x38bdf8,
    eyeGlowHex: '#f43f5e',
    hairEmissiveHex: 0x581c87,
    auraIntensity: 1.0,
    showHalo: true
  }
];

export class AuraTransformationSystem {
  constructor(scene, rig, effects = null) {
    this.scene = scene;
    this.rig = rig;
    this.effects = effects;

    this.stageIndex = 0;
    this.stage = TRANSFORMATION_STAGES[0];
    this.currentIntensity = 0;
    this.targetIntensity = 0;

    // مجموعة الهالة الرئيسية المربوطة باللاعب
    this.auraRoot = new THREE.Group();
    this.scene.add(this.auraRoot);

    this.bodyShell = null;
    this.groundRings = [];
    this.wisps = [];
    this.limbOrbs = [];

    this._primaryColor = new THREE.Color(this.stage.primaryColor);
    this._secondaryColor = new THREE.Color(this.stage.secondaryColor);

    this.buildBodyAura();
    this.attachToRig();
  }

  buildBodyAura() {
    // 1. غلاف الطاقة المحيط بجسم الشخصية
    const shellGeo = new THREE.CylinderGeometry(0.42, 0.56, 1.85, 18, 1, true);
    shellGeo.translate(0, 0.95, 0);
    this.shellMat = new THREE.MeshBasicMaterial({
      color: this.stage.primaryColor,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.bodyShell = new THREE.Mesh(shellGeo, this.shellMat);
    this.auraRoot.add(this.bodyShell);

    // 2. حلقات أرضية دوّارة تحت قدمي الشخصية
    for (let i = 0; i < 2; i++) {
      const rInner = 0.55 + i * 0.34;
      const ringGeo = new THREE.RingGeometry(rInner, rInner + 0.06, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: i === 0 ? this.stage.primaryColor : this.stage.secondaryColor,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.y = 0.04 + i * 0.02;
      this.auraRoot.add(ringMesh);
      this.groundRings.push({ mesh: ringMesh, mat: ringMat, dir: i === 0 ? 1 : -1 });
    }

    // 3. جسيمات طاقة صاعدة (Pool ثابت بدون إنشاء كائنات أثناء اللعب)
    const wispGeo = new THREE.OctahedronGeometry(0.045, 0);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? this.stage.primaryColor : this.stage.secondaryColor,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(wispGeo, mat);
      const angle = (i / 24) * Math.PI * 2;
      const radius = 0.35 + (i % 4) * 0.14;
      mesh.position.set(Math.cos(angle) * radius, (i / 24) * 1.9, Math.sin(angle) * radius);
      this.auraRoot.add(mesh);
      this.wisps.push({
        mesh,
        mat,
        angle,
        radius,
        speed: 1.4 + (i % 5) * 0.35,
        phase: i * 0.42
      });
    }
  }

  // ربط هالات اليدين والقدمين بمفاصل المجسم الحالي (آمن حتى بعد تغيير الشخصية)
  attachToRig() {
    this.clearLimbOrbs();
    if (!this.rig || !this.rig.joints) return;

    const j = this.rig.joints;
    const targets = [
      { joint: j.leftElbow, offsetY: -0.22, size: 0.055 },
      { joint: j.rightElbow, offsetY: -0.22, size: 0.055 },
      { joint: j.leftKnee, offsetY: -0.42, size: 0.065 },
      { joint: j.rightKnee, offsetY: -0.42, size: 0.065 }
    ];

    const orbGeo = new THREE.SphereGeometry(1, 10, 8);
    const ringGeo = new THREE.TorusGeometry(1.45, 0.14, 6, 16);
    ringGeo.rotateX(Math.PI / 2);

    targets.forEach((t, idx) => {
      if (!t.joint) return;
      const holder = new THREE.Group();
      holder.position.y = t.offsetY;
      holder.scale.setScalar(t.size);

      const coreMat = new THREE.MeshBasicMaterial({
        color: this.stage.primaryColor,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: this.stage.secondaryColor,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const core = new THREE.Mesh(orbGeo, coreMat);
      const ring = new THREE.Mesh(ringGeo, haloMat);
      holder.add(core);
      holder.add(ring);
      t.joint.add(holder);

      this.limbOrbs.push({ holder, coreMat, haloMat, phase: idx * 1.1 });
    });

    this.applyAppearanceState();
  }

  clearLimbOrbs() {
    for (const item of this.limbOrbs) {
      if (item.holder && item.holder.parent) {
        item.holder.parent.remove(item.holder);
      }
      item.coreMat?.dispose();
      item.haloMat?.dispose();
    }
    this.limbOrbs = [];
  }

  setStage(index, burstPos = null) {
    const clamped = ((index % TRANSFORMATION_STAGES.length) + TRANSFORMATION_STAGES.length) % TRANSFORMATION_STAGES.length;
    const prevIndex = this.stageIndex;
    this.stageIndex = clamped;
    this.stage = TRANSFORMATION_STAGES[clamped];
    this.targetIntensity = this.stage.auraIntensity;

    this._primaryColor.setHex(this.stage.primaryColor);
    this._secondaryColor.setHex(this.stage.secondaryColor);

    this.applyAppearanceState();

    // انفجار طاقة بصري عند الارتقاء لمرحلة أعلى
    if (clamped > prevIndex && this.effects && burstPos) {
      this.effects.spawnShockwaveRing(burstPos, this.stage.primaryColor, 4.5 + clamped * 1.8);
      this.effects.spawnSparks(burstPos, this.stage.secondaryColor, 18 + clamped * 8);
    }

    return this.stage;
  }

  cycleStage(burstPos = null) {
    return this.setStage(this.stageIndex + 1, burstPos);
  }

  applyAppearanceState() {
    this.shellMat.color.copy(this._primaryColor);
    if (this.groundRings[0]) this.groundRings[0].mat.color.copy(this._primaryColor);
    if (this.groundRings[1]) this.groundRings[1].mat.color.copy(this._secondaryColor);

    this.wisps.forEach((w, idx) => {
      w.mat.color.copy(idx % 2 === 0 ? this._primaryColor : this._secondaryColor);
    });

    this.limbOrbs.forEach((orb) => {
      orb.coreMat.color.copy(this._primaryColor);
      orb.haloMat.color.copy(this._secondaryColor);
    });

    // تفعيل الهالة الخلفية للمجسم في مراحل التحول
    if (this.rig && typeof this.rig.setControlHalo === 'function') {
      this.rig.setControlHalo(this.stage.showHalo);
    }

    // توهج الشعر والعيون
    this.applyEyeAndHairGlow();
  }

  applyEyeAndHairGlow() {
    if (!this.rig) return;

    // توهج خصلات الشعر بناءً على مرحلة التحول
    const hairRoot = this.rig.hairBuilder?.hairRoot;
    if (hairRoot) {
      hairRoot.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (!m.userData) m.userData = {};
          if (!m.userData.origColor && m.color) {
            m.userData.origColor = m.color.clone();
          }
          if (m.userData.origColor && m.color) {
            if (this.stageIndex === 0) {
              m.color.copy(m.userData.origColor);
            } else {
              m.color.copy(m.userData.origColor).lerp(this._primaryColor, this.stageIndex === 1 ? 0.22 : 0.42);
            }
          }
        });
      });
    }

    // توهج القزحية في العيون
    const headGroup = this.rig.faceRig?.headGroup;
    if (headGroup) {
      headGroup.traverse((child) => {
        if (child.isMesh && child.material && child.material.map && child.material.transparent) {
          if (this.stageIndex === 0) {
            child.material.color.setHex(0xffffff);
          } else {
            child.material.color.copy(this._secondaryColor).lerp(new THREE.Color(0xffffff), 0.35);
          }
        }
      });
    }
  }

  getModifiers() {
    return {
      stage: this.stage,
      damageMultiplier: this.stage.powerMult,
      speedMultiplier: this.stage.speedMult,
      energyRegenMultiplier: this.stage.regenMult
    };
  }

  update(dt, elapsed, playerPos, speedRatio = 0, energyRatio = 1) {
    // تتغير قوة الهالة ديناميكياً حسب المرحلة + نسبة الطاقة + سرعة الحركة
    const dynamicBoost = this.targetIntensity > 0 ? (0.85 + energyRatio * 0.25 + speedRatio * 0.2) : 0;
    const goal = this.targetIntensity * dynamicBoost;
    this.currentIntensity = THREE.MathUtils.lerp(this.currentIntensity, goal, Math.min(1, dt * 8));

    this.auraRoot.position.copy(playerPos);
    const active = this.currentIntensity > 0.02;
    this.auraRoot.visible = active;

    if (active) {
      const pulse = 0.88 + Math.sin(elapsed * 8.5) * 0.14;
      this.shellMat.opacity = Math.min(0.36, this.currentIntensity * 0.26 * pulse);
      this.bodyShell.scale.set(
        1 + Math.sin(elapsed * 7) * 0.05,
        1 + Math.cos(elapsed * 5) * 0.03,
        1 + Math.sin(elapsed * 7) * 0.05
      );

      for (let i = 0; i < this.groundRings.length; i++) {
        const r = this.groundRings[i];
        r.mat.opacity = Math.min(0.65, this.currentIntensity * 0.52 * pulse);
        r.mesh.rotation.y += dt * (1.8 + i * 1.1) * r.dir;
        const s = 1 + Math.sin(elapsed * 6 + i) * 0.06;
        r.mesh.scale.set(s, 1, s);
      }

      for (let i = 0; i < this.wisps.length; i++) {
        const w = this.wisps[i];
        w.mesh.position.y += w.speed * (0.7 + this.currentIntensity) * dt;
        if (w.mesh.position.y > 2.15) {
          w.mesh.position.y = 0.05;
        }
        const orbit = w.angle + elapsed * 1.6;
        const rad = w.radius * (0.9 + Math.sin(elapsed * 4 + w.phase) * 0.15);
        w.mesh.position.x = Math.cos(orbit) * rad;
        w.mesh.position.z = Math.sin(orbit) * rad;
        w.mesh.rotation.y += dt * 4;
        w.mat.opacity = Math.min(0.85, this.currentIntensity * 0.75 * Math.sin((w.mesh.position.y / 2.15) * Math.PI));
      }
    }

    // تحديث هالة اليدين والقدمين
    for (let i = 0; i < this.limbOrbs.length; i++) {
      const orb = this.limbOrbs[i];
      orb.holder.visible = active;
      if (!active) continue;
      const limbPulse = 1 + Math.sin(elapsed * 11 + orb.phase) * 0.22 + speedRatio * 0.35;
      orb.holder.scale.setScalar((i >= 2 ? 0.065 : 0.055) * limbPulse);
      orb.coreMat.opacity = Math.min(0.75, this.currentIntensity * 0.65);
      orb.haloMat.opacity = Math.min(0.85, this.currentIntensity * 0.72);
    }
  }
}
