import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// اتركه فارغاً "" للبحث التلقائي في مجلد assets، أو ضع مسار ملفك مثل: "assets/makima.glb"
const CUSTOM_MODEL_PATH = "";

const MODEL_EXTENSIONS = [".glb", ".gltf", ".vrm", ".fbx", ".obj"];

const COMMON_ASSETS_PATHS = [
  "assets/makima.glb",
  "assets/Makima.glb",
  "assets/MAKIMA.glb",
  "assets/character.glb",
  "assets/Character.glb",
  "assets/player.glb",
  "assets/model.glb",
  "assets/scene.gltf",
  "assets/makima.gltf",
  "assets/makima.vrm",
  "assets/makima.fbx",
  "assets/makima.obj"
];

const ENV_NAME_REGEX =
  /(^|[_\-\s.])(wall|floor|ground|backdrop|background|bg|stage|room|sky|shadow|grid|pedestal|platform|studio|plane|env|environment|terrain|flooring)([_\-\s.]|$)/i;

const EULER_TMP = new THREE.Euler();
const QUAT_TMP = new THREE.Quaternion();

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

    // خريطة المفاصل والعظام الحقيقية للمجسم
    this.bones = {
      hips: null,
      spine: null,
      chest: null,
      neck: null,
      head: null,
      leftShoulder: null,
      rightShoulder: null,
      leftUpperArm: null,
      rightUpperArm: null,
      leftLowerArm: null,
      rightLowerArm: null,
      leftUpperLeg: null,
      rightUpperLeg: null,
      leftLowerLeg: null,
      rightLowerLeg: null,
      leftFoot: null,
      rightFoot: null,
      hair: []
    };
    this.hasSkeletonBones = false;

    this.idlePhase = 0;
    this.walkPhase = 0;
    this.attackTimer = 0;
    this.skillTimer = 0;
    this.dashTimer = 0;
    this.jumpPulseTimer = 0;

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

      const directModels = items.filter(
        (it) => it.type === "file" && isModelFile(it.name)
      );
      if (directModels.length > 0) {
        const preferred =
          directModels.find((f) => f.name.toLowerCase().includes("makima")) ||
          directModels[0];
        return preferred.path;
      }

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
      } catch {}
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

  // إزالة الجدران الخلفية والأرضيات والمنصات المدمجة داخل ملف المجسم
  stripEmbeddedBackgroundMeshes(model) {
    const junkNodes = [];
    const meshes = [];
    const skinnedMeshes = [];

    model.updateMatrixWorld(true);

    model.traverse((node) => {
      if (node.isLight || node.isCamera) {
        junkNodes.push(node);
        return;
      }
      if (node.isMesh || node.isSkinnedMesh) {
        meshes.push(node);
        if (node.isSkinnedMesh) skinnedMeshes.push(node);
      }
    });

    if (meshes.length === 0) return;

    const entries = meshes.map((mesh) => {
      const box = new THREE.Box3().setFromObject(mesh);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(size.x, size.y, size.z);
      const minDim = Math.min(size.x, size.y, size.z);
      const matNames = (Array.isArray(mesh.material) ? mesh.material : [mesh.material])
        .map((m) => m?.name || "")
        .join(" ");
      const fullName = `${mesh.name || ""} ${mesh.parent?.name || ""} ${matNames}`;
      return { mesh, box, size, center, maxDim, minDim, fullName };
    });

    const toRemove = new Set(junkNodes);

    // 1) إزالة أي شبكة تحمل اسم جدار أو أرضية أو خلفية أو منصة
    for (const item of entries) {
      if (item.mesh.isSkinnedMesh) continue;
      if (ENV_NAME_REGEX.test(item.fullName)) {
        toRemove.add(item.mesh);
      }
    }

    // 2) إزالة الألواح المسطحة (جدران عمودية رقيقة أو أرضيات أفقية رقيقة)
    for (const item of entries) {
      if (item.mesh.isSkinnedMesh || toRemove.has(item.mesh)) continue;
      const flatness = item.maxDim > 0 ? item.minDim / item.maxDim : 1;
      if (flatness < 0.045 && item.maxDim > 0.35) {
        toRemove.add(item.mesh);
      }
    }

    // 3) إذا وجد مجسم معظّم (SkinnedMesh)، أزل أي مجسم غير معظّم يتجاوز حدود الشخصية أو يقع بعيداً عنها كجدار خلفي
    if (skinnedMeshes.length > 0) {
      const charBox = new THREE.Box3();
      for (const sm of skinnedMeshes) {
        charBox.expandByObject(sm);
      }
      const charSize = new THREE.Vector3();
      charBox.getSize(charSize);
      const expandedCharBox = charBox.clone().expandByScalar(Math.max(0.25, charSize.y * 0.18));

      for (const item of entries) {
        if (item.mesh.isSkinnedMesh || toRemove.has(item.mesh)) continue;
        const tooWideOrDeep =
          item.size.x > charSize.x * 1.65 ||
          item.size.z > charSize.z * 1.85 ||
          item.size.y > charSize.y * 1.35;
        const outsideCharacter = !expandedCharBox.containsPoint(item.center);
        if (tooWideOrDeep || outsideCharacter) {
          toRemove.add(item.mesh);
        }
      }
    } else if (entries.length > 1) {
      // في حال عدم وجود عظام: ابحث عن الكتلة العمودية للشخصية وأزل الجدران/الأرضيات المحيطة
      let heroEntry = entries[0];
      let bestScore = -Infinity;
      for (const item of entries) {
        if (toRemove.has(item.mesh)) continue;
        const verticalRatio = item.size.y / Math.max(0.01, Math.max(item.size.x, item.size.z));
        const score = verticalRatio * 10 - Math.hypot(item.center.x, item.center.z);
        if (score > bestScore) {
          bestScore = score;
          heroEntry = item;
        }
      }

      if (heroEntry) {
        for (const item of entries) {
          if (item === heroEntry || toRemove.has(item.mesh)) continue;
          const distXZ = Math.hypot(
            item.center.x - heroEntry.center.x,
            item.center.z - heroEntry.center.z
          );
          const muchLargerSpan =
            item.size.x > heroEntry.size.x * 1.7 ||
            item.size.z > heroEntry.size.z * 1.9;
          if (muchLargerSpan || distXZ > heroEntry.size.y * 0.45) {
            toRemove.add(item.mesh);
          }
        }
      }
    }

    // حماية: لا تحذف كل الشبكات أبداً
    if (toRemove.size < meshes.length + junkNodes.length) {
      for (const node of toRemove) {
        node.parent?.remove(node);
      }
    }
  }

  // استعادة الألوان واللمعان الطبيعي للشخصية دون إفساد إضاءة القصر
  restoreCharacterMaterialsAndLighting(model) {
    let charEnvMap = null;
    if (this.game?.renderer) {
      try {
        const pmrem = new THREE.PMREMGenerator(this.game.renderer);
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        charEnvMap = envTex;
        pmrem.dispose();
      } catch {}
    }

    if (this.scene && !this.scene.getObjectByName("MakimaStudioRig")) {
      const rig = new THREE.Group();
      rig.name = "MakimaStudioRig";

      const hemi = new THREE.HemisphereLight(0xfff7ed, 0x3b2f4a, 1.55);
      hemi.position.set(0, 6, 0);
      rig.add(hemi);

      const frontKey = new THREE.DirectionalLight(0xffffff, 1.35);
      frontKey.position.set(4, 8, 12);
      rig.add(frontKey);

      const backRim = new THREE.DirectionalLight(0xffe4e6, 0.85);
      backRim.position.set(-4, 6, -12);
      rig.add(backRim);

      this.scene.add(rig);
    }

    model.traverse((node) => {
      if (!(node.isMesh || node.isSkinnedMesh)) return;
      node.visible = true;
      node.frustumCulled = false;

      const hasVertexColors = Boolean(node.geometry?.attributes?.color);
      if (!node.material) {
        node.material = new THREE.MeshStandardMaterial({
          color: 0xf1f5f9,
          roughness: 0.55,
          metalness: 0.05,
          vertexColors: hasVertexColors
        });
      }

      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        mat.side = THREE.DoubleSide;
        if (hasVertexColors) {
          mat.vertexColors = true;
        }
        if (charEnvMap && "envMap" in mat) {
          mat.envMap = charEnvMap;
          mat.envMapIntensity = 1.25;
        }
        if (typeof mat.metalness === "number") {
          mat.metalness = Math.min(mat.metalness, 0.12);
        }
        if (typeof mat.roughness === "number") {
          mat.roughness = Math.max(mat.roughness, 0.42);
        }
        if (mat.map) {
          mat.map.colorSpace = THREE.SRGBColorSpace;
          mat.map.needsUpdate = true;
          if (mat.color && mat.color.r === 0 && mat.color.g === 0 && mat.color.b === 0) {
            mat.color.setHex(0xffffff);
          }
        } else if (
          !hasVertexColors &&
          mat.color &&
          mat.color.r < 0.04 &&
          mat.color.g < 0.04 &&
          mat.color.b < 0.04
        ) {
          // منع ظهور الأجزاء الداكنة ككتلة سوداء صماء
          mat.color.setHex(0x23252f);
        }
        if (mat.emissiveMap) {
          mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
          mat.emissiveMap.needsUpdate = true;
        }
        if (mat.transparent && (!mat.alphaTest || mat.alphaTest === 0)) {
          mat.alphaTest = 0.06;
        }
        mat.needsUpdate = true;
      }
    });
  }

  // اكتشاف وربط عظام ومفاصل الشخصية الحقيقية داخل المجسم
  mapSkeletonBones(model) {
    const allBones = [];
    model.traverse((obj) => {
      if (obj.isBone) {
        obj.userData.restQuat = obj.quaternion.clone();
        obj.userData.restPos = obj.position.clone();
        allBones.push(obj);
      }
    });

    if (allBones.length === 0) {
      this.hasSkeletonBones = false;
      return;
    }

    const pick = (patterns) => {
      for (const rx of patterns) {
        const found = allBones.find((b) => rx.test(b.name));
        if (found) return found;
      }
      return null;
    };

    this.bones.hips = pick([/hips/i, /pelvis/i, /root.*bone/i]);
    this.bones.spine = pick([/spine1?$/i, /spine_01/i, /spine/i, /abdomen/i]);
    this.bones.chest = pick([/spine2/i, /spine_02/i, /chest/i, /upper.*chest/i, /thorax/i]);
    this.bones.neck = pick([/neck/i]);
    this.bones.head = pick([/head/i]);

    this.bones.leftShoulder = pick([/(left|l_|_l|\bl\b).*shoulder/i, /shoulder.*(left|_l|\.l)/i, /clavicle.*(l|left)/i]);
    this.bones.rightShoulder = pick([/(right|r_|_r|\br\b).*shoulder/i, /shoulder.*(right|_r|\.r)/i, /clavicle.*(r|right)/i]);

    this.bones.leftUpperArm = pick([
      /(left|l_|_l).*upper.*arm/i,
      /upper.*arm.*(left|_l|\.l)/i,
      /mixamorigleftarm$/i,
      /(left|l_|_l)arm$/i,
      /arm.*(left|_l|\.l)$/i
    ]);
    this.bones.rightUpperArm = pick([
      /(right|r_|_r).*upper.*arm/i,
      /upper.*arm.*(right|_r|\.r)/i,
      /mixamorigrightarm$/i,
      /(right|r_|_r)arm$/i,
      /arm.*(right|_r|\.r)$/i
    ]);

    this.bones.leftLowerArm = pick([
      /(left|l_|_l).*(forearm|lower.*arm)/i,
      /(forearm|lower.*arm).*(left|_l|\.l)/i,
      /mixamorigleftforearm/i
    ]);
    this.bones.rightLowerArm = pick([
      /(right|r_|_r).*(forearm|lower.*arm)/i,
      /(forearm|lower.*arm).*(right|_r|\.r)/i,
      /mixamorigrightforearm/i
    ]);

    this.bones.leftUpperLeg = pick([
      /(left|l_|_l).*(upleg|upper.*leg|thigh)/i,
      /(upleg|upper.*leg|thigh).*(left|_l|\.l)/i,
      /mixamorigleftupleg/i
    ]);
    this.bones.rightUpperLeg = pick([
      /(right|r_|_r).*(upleg|upper.*leg|thigh)/i,
      /(upleg|upper.*leg|thigh).*(right|_r|\.r)/i,
      /mixamorigrightupleg/i
    ]);

    this.bones.leftLowerLeg = pick([
      /(left|l_|_l).*(lower.*leg|calf|shin|leg$)/i,
      /(lower.*leg|calf|shin|leg).*(left|_l|\.l)/i,
      /mixamorigleftleg$/i
    ]);
    this.bones.rightLowerLeg = pick([
      /(right|r_|_r).*(lower.*leg|calf|shin|leg$)/i,
      /(lower.*leg|calf|shin|leg).*(right|_r|\.r)/i,
      /mixamorigrightleg$/i
    ]);

    this.bones.hair = allBones.filter((b) => /(hair|braid|ponytail|bangs|coat|skirt)/i.test(b.name));

    const mappedCount = Object.values(this.bones).filter(
      (v) => v && !Array.isArray(v)
    ).length;
    this.hasSkeletonBones = mappedCount >= 3;
  }

  applyBoneOffset(bone, rx = 0, ry = 0, rz = 0) {
    if (!bone || !bone.userData?.restQuat) return;
    EULER_TMP.set(rx, ry, rz, "XYZ");
    QUAT_TMP.setFromEuler(EULER_TMP);
    bone.quaternion.copy(bone.userData.restQuat).multiply(QUAT_TMP);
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

    // 1. إزالة الجدران الخلفية والأرضيات المرفقة داخل المجسم
    this.stripEmbeddedBackgroundMeshes(model);

    // 2. استعادة الألوان والخامات والإضاءة الخاصة بماكيما
    this.restoreCharacterMaterialsAndLighting(model);

    // 3. توحيد طول ماكيما الصافي إلى 1.78 متر وتثبيت القدمين على الأرض (y = 0)
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);

    if (!Number.isFinite(size.y) || size.y <= 0.0001) {
      throw new Error("أبعاد المجسم غير صالحة بعد إزالة الخلفية");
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
    model.userData.baseY = model.position.y;

    // 4. ربط عظام ومفاصل الشخصية للحركة
    this.mapSkeletonBones(model);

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
        if (lower.includes("jump")) this.actions.jump = act;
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
    const rigNote = this.hasSkeletonBones ? "مفاصل نشطة" : "حركة جسم نشطة";
    this.report(`✅ ماكيما جاهزة (${relPath.split("/").pop()} — ${rigNote})`);
    return this;
  }

  triggerAttackAnim() {
    this.attackTimer = 0.3;
    if (this.actions.attack) {
      this.actions.attack.reset().setLoop(THREE.LoopOnce, 1).play();
    }
  }

  triggerSkillAnim() {
    this.skillTimer = 0.48;
  }

  triggerDashAnim() {
    this.dashTimer = 0.25;
  }

  triggerJumpAnim() {
    this.jumpPulseTimer = 0.35;
    if (this.actions.jump) {
      this.actions.jump.reset().setLoop(THREE.LoopOnce, 1).play();
    }
  }

  updateWeaponColor() {}

  update(dt, options = {}) {
    const isMoving = Boolean(options.isMoving);
    const isGrounded = options.isGrounded !== false;
    const vy = Number(options.vy) || 0;

    if (this.mixer) {
      this.mixer.update(dt);
      const want = !isGrounded && this.actions.jump ? "jump" : isMoving ? "move" : "idle";
      if (this.activeAction !== want && this.actions[want]) {
        this.actions[this.activeAction]?.fadeOut?.(0.16);
        this.actions[want].reset().fadeIn(0.16).play();
        this.activeAction = want;
      }
    }

    this.idlePhase += dt * 3.1;
    if (isMoving && isGrounded) {
      this.walkPhase += dt * 11.5;
    } else if (isGrounded) {
      this.walkPhase = 0;
    }

    if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - dt);
    if (this.skillTimer > 0) this.skillTimer = Math.max(0, this.skillTimer - dt);
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.jumpPulseTimer > 0) this.jumpPulseTimer = Math.max(0, this.jumpPulseTimer - dt);

    // تحريك المفاصل الحقيقية للمجسم
    if (this.hasSkeletonBones) {
      const s = Math.sin(this.walkPhase);
      const c = Math.cos(this.walkPhase);
      const breath = Math.sin(this.idlePhase);

      let spineRx = breath * 0.03;
      let spineRy = 0;
      let spineRz = 0;
      let headRx = -breath * 0.025;
      let headRy = Math.sin(this.idlePhase * 0.5) * 0.05;

      let lArmRx = 0.08;
      let rArmRx = 0.08;
      let lArmRz = -0.12;
      let rArmRz = 0.12;
      let lForearmRx = -0.15;
      let rForearmRx = -0.15;

      let lLegRx = 0;
      let rLegRx = 0;
      let lKneeRx = 0;
      let rKneeRx = 0;

      if (!isGrounded) {
        // وضعية القفز في الهواء
        const rising = vy > 0;
        spineRx = rising ? -0.1 : 0.14;
        lLegRx = rising ? -0.58 : -0.32;
        rLegRx = rising ? -0.25 : -0.48;
        lKneeRx = rising ? 0.85 : 0.55;
        rKneeRx = rising ? 0.45 : 0.78;
        lArmRx = rising ? -0.65 : -0.35;
        rArmRx = rising ? -0.65 : -0.35;
        lArmRz = -0.45;
        rArmRz = 0.45;
      } else if (isMoving) {
        // حركة الجري والمشي المتكاملة للمفاصل
        spineRx = 0.12 + Math.abs(s) * 0.04;
        spineRy = -s * 0.12;
        spineRz = c * 0.04;
        headRx = -0.08;

        lLegRx = s * 0.72;
        rLegRx = -s * 0.72;
        lKneeRx = Math.max(0, -c) * 0.88;
        rKneeRx = Math.max(0, c) * 0.88;

        lArmRx = -s * 0.58;
        rArmRx = s * 0.58;
        lForearmRx = -0.35 - Math.max(0, s) * 0.35;
        rForearmRx = -0.35 - Math.max(0, -s) * 0.35;
      }

      if (this.dashTimer > 0) {
        spineRx = 0.34;
        lArmRx = 0.62;
        rArmRx = 0.62;
        lArmRz = -0.28;
        rArmRz = 0.28;
      }

      if (this.skillTimer > 0) {
        // وضعية إطلاق القدرة ("بانغ!" / الأغلال)
        spineRy = -0.28;
        rArmRx = -1.42;
        rArmRz = 0.05;
        rForearmRx = -0.05;
        lArmRx = 0.25;
      } else if (this.attackTimer > 0) {
        // حركة الضربة القاطعة بالذراع والجذع
        const prog = 1 - this.attackTimer / 0.3;
        spineRy = -0.45 + prog * 0.9;
        spineRx = 0.18;
        rArmRx = -1.65 + prog * 2.35;
        rForearmRx = -0.2;
        lArmRx = 0.38;
      }

      this.applyBoneOffset(this.bones.hips, 0, spineRy * 0.4, spineRz);
      this.applyBoneOffset(this.bones.spine, spineRx * 0.55, spineRy * 0.5, 0);
      this.applyBoneOffset(this.bones.chest, spineRx * 0.45, spineRy * 0.5, 0);
      this.applyBoneOffset(this.bones.head, headRx, headRy, 0);

      this.applyBoneOffset(this.bones.leftUpperArm, lArmRx, 0, lArmRz);
      this.applyBoneOffset(this.bones.rightUpperArm, rArmRx, 0, rArmRz);
      this.applyBoneOffset(this.bones.leftLowerArm, lForearmRx, 0, 0);
      this.applyBoneOffset(this.bones.rightLowerArm, rForearmRx, 0, 0);

      this.applyBoneOffset(this.bones.leftUpperLeg, lLegRx, 0, 0);
      this.applyBoneOffset(this.bones.rightUpperLeg, rLegRx, 0, 0);
      this.applyBoneOffset(this.bones.leftLowerLeg, lKneeRx, 0, 0);
      this.applyBoneOffset(this.bones.rightLowerLeg, rKneeRx, 0, 0);

      for (let i = 0; i < this.bones.hair.length; i++) {
        const hb = this.bones.hair[i];
        const wave = isMoving ? 0.22 + Math.sin(this.walkPhase * 2 + i) * 0.1 : breath * 0.05;
        this.applyBoneOffset(hb, wave, 0, Math.cos(this.idlePhase + i) * 0.04);
      }
    }

    // حركة الجسد الكلي (ارتفاع الخطوة والميلان أثناء القفز والهجوم)
    if (this.modelObject) {
      const baseY = this.modelObject.userData.baseY || 0;
      const stepBob = isMoving && isGrounded ? Math.abs(Math.sin(this.walkPhase)) * 0.055 : Math.sin(this.idlePhase) * 0.012;
      this.modelObject.position.y = baseY + stepBob;

      if (!this.hasSkeletonBones) {
        this.modelObject.rotation.z = isMoving && isGrounded ? Math.cos(this.walkPhase) * 0.05 : 0;
        if (!isGrounded) {
          this.modelObject.rotation.x = vy > 0 ? -0.14 : 0.14;
        } else if (this.dashTimer > 0) {
          this.modelObject.rotation.x = 0.25;
        } else if (this.attackTimer > 0) {
          this.modelObject.rotation.x = 0.18;
        } else {
          this.modelObject.rotation.x = isMoving ? 0.07 : 0;
        }
      }
    }
  }
}

export const Character = MakimaCharacter;
export default MakimaCharacter;
