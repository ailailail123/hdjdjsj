import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";

// اتركه فارغاً "" للبحث التلقائي داخل مجلد assets، أو اكتب مسار ملفك مثل: "assets/Makima.glb"
const CUSTOM_MODEL_PATH = "";

const MODEL_EXTENSIONS = [".glb", ".gltf", ".vrm", ".fbx", ".obj"];

const COMMON_ASSETS_PATHS = [
  "assets/makima.glb",
  "assets/Makima.glb",
  "assets/MAKIMA.glb",
  "assets/character.glb",
  "assets/Character.glb",
  "assets/player.glb",
  "assets/Player.glb",
  "assets/model.glb",
  "assets/Model.glb",
  "assets/scene.gltf",
  "assets/makima.gltf",
  "assets/Makima.gltf",
  "assets/makima.vrm",
  "assets/Makima.vrm",
  "assets/makima.fbx",
  "assets/Makima.fbx",
  "assets/character.fbx",
  "assets/makima.obj",
  "assets/Makima.obj"
];

function isModelFile(name) {
  const lower = String(name || "").toLowerCase();
  return MODEL_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export class MakimaCharacter {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.root = new THREE.Group();
    this.root.name = "MakimaCharacterRoot";

    this.modelObject = null;
    this.loadedFilePath = "";
    this.mixer = null;
    this.actions = {};
    this.activeAction = "";

    this.idlePhase = 0;
    this.walkPhase = 0;
    this.attackTimer = 0;
    this.skillTimer = 0;
    this.dashTimer = 0;

    if (this.scene && !this.root.parent) {
      this.scene.add(this.root);
    }
  }

  report(statusText) {
    if (typeof this.game?.updateCharacterLoadStatus === "function") {
      this.game.updateCharacterLoadStatus(statusText);
    }
  }

  async discoverFromGitHubAssets() {
    try {
      const host = window.location.hostname || "";
      if (!host.endsWith(".github.io")) return null;

      const owner = host.replace(".github.io", "");
      const parts = window.location.pathname.split("/").filter(Boolean);
      const repo =
        parts.length > 0 && !parts[0].includes(".") ? parts[0] : host;

      const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/assets`;
      const res = await fetch(apiUrl, {
        headers: { Accept: "application/vnd.github.v3+json" }
      });
      if (!res.ok) return null;

      const items = await res.json();
      if (!Array.isArray(items)) return null;

      // البحث في مجلد assets مباشرة
      const directModels = items.filter(
        (it) => it.type === "file" && isModelFile(it.name)
      );
      if (directModels.length > 0) {
        const preferred =
          directModels.find((f) => f.name.toLowerCase().includes("makima")) ||
          directModels[0];
        return preferred.path;
      }

      // البحث في المجلدات الفرعية داخل assets (مثل assets/models أو assets/makima)
      const subDirs = items.filter((it) => it.type === "dir").slice(0, 4);
      for (const dir of subDirs) {
        const subRes = await fetch(dir.url, {
          headers: { Accept: "application/vnd.github.v3+json" }
        });
        if (!subRes.ok) continue;
        const subItems = await subRes.json();
        if (!Array.isArray(subItems)) continue;
        const subModels = subItems.filter(
          (it) => it.type === "file" && isModelFile(it.name)
        );
        if (subModels.length > 0) {
          const preferred =
            subModels.find((f) => f.name.toLowerCase().includes("makima")) ||
            subModels[0];
          return preferred.path;
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  async probeCommonPaths() {
    for (const relPath of COMMON_ASSETS_PATHS) {
      try {
        const res = await fetch(`./${relPath}`, { method: "HEAD" });
        if (res.ok) return relPath;
      } catch {
        // المتابعة للمسار التالي
      }
    }
    return null;
  }

  async resolveAssetPath() {
    const manual = String(CUSTOM_MODEL_PATH || "").trim().replace(/^\.?\//, "");
    if (manual) return manual;

    this.report("فحص مجلد assets في المستودع...");
    const fromApi = await this.discoverFromGitHubAssets();
    if (fromApi) return fromApi;

    this.report("البحث عن ملف المجسم داخل assets...");
    return await this.probeCommonPaths();
  }

  ensureCharacterLighting() {
    if (!this.scene || this.scene.getObjectByName("MakimaFillLight")) return;
    const hemi = new THREE.HemisphereLight(0xfff5f7, 0x2b1e38, 1.35);
    hemi.name = "MakimaFillLight";
    this.scene.add(hemi);
  }

  loadModelByExtension(url) {
    const lower = url.toLowerCase();

    if (lower.endsWith(".fbx")) {
      const loader = new FBXLoader();
      return new Promise((resolve, reject) => {
        loader.load(
          url,
          (obj) => resolve({ scene: obj, animations: obj.animations || [] }),
          (xhr) => this.onDownloadProgress(xhr),
          (err) => reject(err)
        );
      });
    }

    if (lower.endsWith(".obj")) {
      const loader = new OBJLoader();
      return new Promise((resolve, reject) => {
        loader.load(
          url,
          (obj) => resolve({ scene: obj, animations: [] }),
          (xhr) => this.onDownloadProgress(xhr),
          (err) => reject(err)
        );
      });
    }

    // الصيغ القياسية: .glb / .gltf / .vrm
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath(
      "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/"
    );
    loader.setDRACOLoader(draco);

    return new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => resolve(gltf),
        (xhr) => this.onDownloadProgress(xhr),
        (err) => reject(err)
      );
    });
  }

  onDownloadProgress(xhr) {
    if (xhr && xhr.total > 0) {
      const pct = Math.min(100, Math.round((xhr.loaded / xhr.total) * 100));
      this.report(`جاري تنزيل مجسمك من assets: ${pct}%`);
    } else if (xhr && xhr.loaded > 0) {
      const kb = Math.max(1, Math.round(xhr.loaded / 1024));
      this.report(`جاري تنزيل مجسمك (${kb} KB)...`);
    }
  }

  prepareAndAttachModel(loadedData, filePath) {
    const model = loadedData.scene || loadedData.scenes?.[0];
    if (!model) {
      throw new Error("ملف المجسم فارغ ولا يحتوي على عناصر ثلاثية الأبعاد");
    }

    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }

    this.ensureCharacterLighting();

    // تهيئة الخامات والأنسجة لتظهر ألوان الأنمي بوضوح على الآيباد
    model.traverse((node) => {
      if (node.isMesh || node.isSkinnedMesh) {
        node.visible = true;
        node.frustumCulled = false;

        if (node.material) {
          const mats = Array.isArray(node.material)
            ? node.material
            : [node.material];
          for (const mat of mats) {
            mat.side = THREE.DoubleSide;
            if (mat.transparent && (!mat.alphaTest || mat.alphaTest === 0)) {
              mat.alphaTest = 0.08;
            }
            if (typeof mat.metalness === "number" && mat.metalness > 0.45) {
              mat.metalness = 0.15;
            }
            if (mat.map) {
              mat.map.colorSpace = THREE.SRGBColorSpace;
              mat.map.needsUpdate = true;
            }
            mat.needsUpdate = true;
          }
        }
      }
    });

    // حساب الحجم الفعلي وتوحيد طول الشخصية إلى 1.78 متر على الأرضية (y = 0)
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);

    if (!Number.isFinite(size.y) || size.y <= 0.0001) {
      throw new Error("أبعاد المجسم غير صالحة");
    }

    const scale = 1.78 / size.y;
    model.scale.setScalar(scale);

    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);

    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaledBox.min.y;

    // حلقة تحديد خفيفة تحت القدمين
    const ringGeo = new THREE.RingGeometry(0.36, 0.47, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2a55,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.4
    });
    const aura = new THREE.Mesh(ringGeo, ringMat);
    aura.position.y = 0.02;

    this.root.add(aura);
    this.root.add(model);
    this.modelObject = model;
    this.loadedFilePath = filePath;

    // تشغيل الحركات المدمجة في المجسم إن وجدت
    const clips = loadedData.animations || [];
    if (clips.length > 0) {
      this.mixer = new THREE.AnimationMixer(model);
      for (const clip of clips) {
        const lower = clip.name.toLowerCase();
        const act = this.mixer.clipAction(clip);
        this.actions[lower] = act;
        if (lower.includes("idle") || lower.includes("stand")) this.actions.idle = act;
        if (lower.includes("walk") || lower.includes("run")) this.actions.move = act;
        if (lower.includes("attack") || lower.includes("slash") || lower.includes("hit")) {
          this.actions.attack = act;
        }
      }
      const startAct = this.actions.idle || this.mixer.clipAction(clips[0]);
      if (startAct) {
        startAct.play();
        this.activeAction = "idle";
      }
    }
  }

  async load() {
    const relPath = await this.resolveAssetPath();

    if (!relPath) {
      const msg =
        "لم يُعثر على ملف مجسم داخل مجلد assets/ — ضع اسم الملف في CUSTOM_MODEL_PATH أعلى src/character.js";
      this.report(msg);
      throw new Error(msg);
    }

    const encodedUrl = `./${relPath
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/")}`;

    this.report(`تحميل مجسمك: ${relPath}`);
    const loadedData = await this.loadModelByExtension(encodedUrl);
    this.prepareAndAttachModel(loadedData, relPath);

    this.root.visible = true;
    this.report(`✅ تم تحميل مجسمك بنجاح (${relPath.split("/").pop()})`);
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

  updateWeaponColor() {}

  update(dt, options = {}) {
    const isMoving = Boolean(options.isMoving);

    if (this.mixer) {
      this.mixer.update(dt);
      const want = isMoving ? "move" : "idle";
      if (this.activeAction !== want && this.actions[want]) {
        this.actions[this.activeAction]?.fadeOut?.(0.18);
        this.actions[want].reset().fadeIn(0.18).play();
        this.activeAction = want;
      }
    }

    if (this.modelObject) {
      this.idlePhase += dt * 3.0;
      if (!this.mixer && isMoving) {
        this.walkPhase += dt * 11.0;
        this.modelObject.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.04;
      }
      if (this.dashTimer > 0) {
        this.dashTimer -= dt;
        this.modelObject.rotation.x = 0.22;
      } else if (this.attackTimer > 0) {
        this.attackTimer -= dt;
        this.modelObject.rotation.x = 0.14;
      } else {
        this.modelObject.rotation.x = isMoving ? 0.06 : 0;
      }
    }
  }
}

export const Character = MakimaCharacter;
export default MakimaCharacter;
