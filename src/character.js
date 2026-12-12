import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

// ضع هنا رابط أو مسار مجسم ماكيما الجاهز (مثلاً "./assets/makima.glb") أو اتركه "auto" للبحث التلقائي
const MAKIMA_MODEL_URL = "auto";

const CANDIDATE_MODEL_PATHS = [
  "./assets/makima.glb",
  "./models/makima.glb",
  "./makima.glb",
  "./assets/models/makima.glb",
  "./assets/makima.gltf",
  "./models/makima.gltf",
  "./assets/makima.vrm",
  "./models/makima.vrm"
];

export class MakimaCharacter {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.root = new THREE.Group();
    this.root.name = "MakimaCharacterRoot";

    this.isExternalModel = false;
    this.mixer = null;
    this.actions = {};
    this.activeActionName = "";

    this.walkPhase = 0;
    this.idlePhase = 0;
    this.attackTimer = 0;
    this.skillTimer = 0;
    this.dashTimer = 0;

    if (this.scene && !this.root.parent) {
      this.scene.add(this.root);
    }
  }

  reportStatus(text) {
    if (typeof this.game?.updateCharacterLoadStatus === "function") {
      this.game.updateCharacterLoadStatus(text);
    }
  }

  async resolveModelUrl() {
    if (MAKIMA_MODEL_URL && MAKIMA_MODEL_URL !== "auto") {
      return MAKIMA_MODEL_URL;
    }

    for (const path of CANDIDATE_MODEL_PATHS) {
      try {
        const res = await fetch(path, { method: "HEAD" });
        if (res.ok) return path;
      } catch {
        // تجاهل المسار غير الموجود والانتقال للتالي
      }
    }
    return null;
  }

  addGroundAura() {
    const ringGeo = new THREE.RingGeometry(0.36, 0.48, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2a55,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42
    });
    const auraRing = new THREE.Mesh(ringGeo, ringMat);
    auraRing.position.y = 0.02;
    this.root.add(auraRing);
  }

  normalizeAndAttachExternalModel(gltf) {
    const model = gltf.scene || gltf.scenes?.[0];
    if (!model) throw new Error("المجسم لا يحتوي على مشهد قابل للعرض");

    model.traverse((obj) => {
      if (obj.isMesh || obj.isSkinnedMesh) {
        obj.visible = true;
        obj.frustumCulled = false;
        obj.castShadow = false;
        obj.receiveShadow = false;
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            m.needsUpdate = true;
          }
        }
      }
    });

    // حساب أبعاد المجسم وتوحيد طوله ليصبح 1.78 متر مع تثبيت القدمين على الأرض (y = 0)
    model.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(model);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    const targetHeight = 1.78;
    const scaleFactor = rawSize.y > 0.001 ? targetHeight / rawSize.y : 1;
    model.scale.setScalar(scaleFactor);

    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);

    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaledBox.min.y;

    this.addGroundAura();
    this.root.add(model);
    this.externalModel = model;
    this.isExternalModel = true;

    // إعداد الحركات المدمجة داخل ملف المجسم إن وجدت
    if (Array.isArray(gltf.animations) && gltf.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) {
        const lower = clip.name.toLowerCase();
        const action = this.mixer.clipAction(clip);
        this.actions[lower] = action;
        if (lower.includes("idle") || lower.includes("stand")) this.actions.idle = action;
        if (lower.includes("walk") || lower.includes("run")) this.actions.move = action;
        if (lower.includes("attack") || lower.includes("slash") || lower.includes("hit")) {
          this.actions.attack = action;
        }
      }
      const firstClip = this.actions.idle || this.mixer.clipAction(gltf.animations[0]);
      if (firstClip) {
        firstClip.play();
        this.activeActionName = "idle";
      }
    }
  }

  buildFallbackMakimaMesh() {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }

    const coatMat = new THREE.MeshLambertMaterial({ color: 0x16171d });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x111217 });
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const tieMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0xd9633c });
    const hairDarkMat = new THREE.MeshLambertMaterial({ color: 0xb54926 });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xfde2d2 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x18181b });
    const bladeMat = new THREE.MeshBasicMaterial({ color: 0xff2a55 });
    const hiltMat = new THREE.MeshLambertMaterial({ color: 0xfbbf24 });

    this.addGroundAura();

    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    const buildLeg = (xOffset) => {
      const pivot = new THREE.Group();
      pivot.position.set(xOffset, 0.78, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.72, 10), pantsMat);
      leg.position.y = -0.36;
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.24), coatMat);
      shoe.position.set(0, -0.73, 0.04);
      pivot.add(leg, shoe);
      return pivot;
    };

    this.leftLeg = buildLeg(-0.12);
    this.rightLeg = buildLeg(0.12);
    this.bodyGroup.add(this.leftLeg, this.rightLeg);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.27, 0.62, 12), coatMat);
    torso.position.y = 1.1;
    this.bodyGroup.add(torso);

    this.coatTail = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 0.56, 12), coatMat);
    this.coatTail.position.set(0, 0.64, -0.02);
    this.bodyGroup.add(this.coatTail);

    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.16), shirtMat);
    shirt.position.set(0, 1.24, 0.11);
    this.bodyGroup.add(shirt);

    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.31, 0.04), tieMat);
    tie.position.set(0, 1.2, 0.19);
    this.bodyGroup.add(tie);

    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.28, 1.36, 0);
    const lArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.58, 8), coatMat);
    lArmMesh.position.y = -0.26;
    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
    lHand.position.y = -0.56;
    this.leftArm.add(lArmMesh, lHand);
    this.bodyGroup.add(this.leftArm);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.28, 1.36, 0);
    const rArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.58, 8), coatMat);
    rArmMesh.position.y = -0.26;
    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
    rHand.position.y = -0.56;

    this.swordGroup = new THREE.Group();
    this.swordGroup.position.set(0, -0.55, 0.08);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.08), hiltMat);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 8), coatMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.z = -0.1;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.065, 1.18), bladeMat);
    blade.position.z = 0.6;
    this.swordGroup.add(guard, grip, blade);
    this.bladeMesh = blade;

    this.rightArm.add(rArmMesh, rHand, this.swordGroup);
    this.bodyGroup.add(this.rightArm);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.66, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 14), skinMat);
    this.headGroup.add(head);

    const addEye = (x) => {
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), eyeMat);
      iris.position.set(x, 0.01, 0.185);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), pupilMat);
      pupil.position.set(x, 0.01, 0.212);
      this.headGroup.add(iris, pupil);
    };
    addEye(-0.072);
    addEye(0.072);

    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.232, 14, 14), hairMat);
    hairBack.position.set(0, 0.03, -0.03);
    this.headGroup.add(hairBack);

    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.14), hairDarkMat);
    bangs.position.set(0, 0.12, 0.15);
    this.headGroup.add(bangs);

    this.braidPivot = new THREE.Group();
    this.braidPivot.position.set(0, -0.05, -0.21);
    const braidUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.48, 8), hairMat);
    braidUpper.position.y = -0.24;
    const braidLower = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.02, 0.46, 8), hairDarkMat);
    braidLower.position.y = -0.68;
    const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.012, 6, 12), tieMat);
    hairTie.rotation.x = Math.PI / 2;
    hairTie.position.y = -0.48;
    this.braidPivot.add(braidUpper, braidLower, hairTie);
    this.headGroup.add(this.braidPivot);

    this.bodyGroup.add(this.headGroup);
    this.isExternalModel = false;
  }

  async load() {
    this.reportStatus("البحث عن مجسم ماكيما الجاهز...");
    const url = await this.resolveModelUrl();

    if (url) {
      try {
        const loader = new GLTFLoader();
        const draco = new DRACOLoader();
        draco.setDecoderPath("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/");
        loader.setDRACOLoader(draco);

        const gltf = await new Promise((resolve, reject) => {
          loader.load(
            url,
            (data) => resolve(data),
            (xhr) => {
              if (xhr && xhr.total > 0) {
                const pct = Math.min(100, Math.round((xhr.loaded / xhr.total) * 100));
                this.reportStatus(`تحميل مجسم ماكيما الجاهز: ${pct}%`);
              } else {
                this.reportStatus("جاري تنزيل مجسم ماكيما الجاهز...");
              }
            },
            (err) => reject(err)
          );
        });

        this.normalizeAndAttachExternalModel(gltf);
        this.root.visible = true;
        this.reportStatus(`تم تحميل مجسم ماكيما الجاهز (${url.split("/").pop()})`);
        return this;
      } catch (err) {
        console.warn("فشل تحميل مجسم ماكيما الخارجي، تفعيل البديل:", err);
        this.reportStatus("تعذّر الملف الخارجي — تم تفعيل مجسم ماكيما البديل");
      }
    } else {
      this.reportStatus("لم يُعثر على ملف GLB — تم تفعيل مجسم ماكيما البديل");
    }

    this.buildFallbackMakimaMesh();
    this.root.visible = true;
    return this;
  }

  triggerAttackAnim() {
    this.attackTimer = 0.28;
    if (this.actions.attack) {
      this.actions.attack.reset().setLoop(THREE.LoopOnce, 1).play();
    }
  }

  triggerSkillAnim() {
    this.skillTimer = 0.45;
  }

  triggerDashAnim() {
    this.dashTimer = 0.24;
  }

  updateWeaponColor(colorHex) {
    if (this.bladeMesh?.material && colorHex) {
      this.bladeMesh.material.color.setHex(colorHex);
    }
  }

  update(dt, options = {}) {
    const isMoving = Boolean(options.isMoving);

    if (this.isExternalModel) {
      if (this.mixer) {
        this.mixer.update(dt);
        const want = isMoving ? "move" : "idle";
        if (this.activeActionName !== want && this.actions[want]) {
          this.actions[this.activeActionName]?.fadeOut?.(0.18);
          this.actions[want].reset().fadeIn(0.18).play();
          this.activeActionName = want;
        }
      }
      if (this.externalModel) {
        this.idlePhase += dt * 3.0;
        this.externalModel.rotation.x = isMoving ? 0.06 : 0;
        if (!this.mixer && isMoving) {
          this.walkPhase += dt * 11;
          this.externalModel.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.04;
        }
      }
      return;
    }

    // تحريك المجسم البديل في حال عدم توفر الملف الخارجي
    this.idlePhase += dt * 3.2;
    this.walkPhase = isMoving ? this.walkPhase + dt * 12.0 : 0;

    const swing = isMoving ? Math.sin(this.walkPhase) * 0.62 : 0;
    if (this.leftLeg) this.leftLeg.rotation.x = swing;
    if (this.rightLeg) this.rightLeg.rotation.x = -swing;
    if (this.leftArm) this.leftArm.rotation.x = -swing * 0.75;

    if (this.bodyGroup) {
      this.bodyGroup.position.y = isMoving
        ? Math.abs(Math.sin(this.walkPhase)) * 0.045
        : Math.sin(this.idlePhase) * 0.02;
      if (this.dashTimer > 0) {
        this.dashTimer -= dt;
        this.bodyGroup.rotation.x = 0.28;
      } else {
        this.bodyGroup.rotation.x = isMoving ? 0.08 : 0;
      }
    }

    if (this.braidPivot) {
      this.braidPivot.rotation.x = isMoving
        ? 0.35 + Math.sin(this.walkPhase * 2) * 0.12
        : 0.08 + Math.sin(this.idlePhase) * 0.04;
    }

    if (this.rightArm) {
      if (this.skillTimer > 0) {
        this.skillTimer -= dt;
        this.rightArm.rotation.x = -2.2;
      } else if (this.attackTimer > 0) {
        this.attackTimer -= dt;
        const progress = 1 - this.attackTimer / 0.28;
        this.rightArm.rotation.x = -1.9 + progress * 2.4;
      } else {
        this.rightArm.rotation.x = swing * 0.65 - 0.15;
      }
    }
  }
}

export const Character = MakimaCharacter;
export default MakimaCharacter;
