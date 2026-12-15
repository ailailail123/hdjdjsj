(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  /**
   * ==========================================================
   * ملف الشخصيات الرئيسية المخصصة (البطل + الشخصية المرافقة)
   * يدعم ملفات .vrm و .glb والصور (.png / .webp)
   * مثال: modelUrl: 'models/hero.vrm'  أو  'models/hero.glb'
   * ==========================================================
   */
  G.CUSTOM_CHARACTERS = {
    hero: {
      name: 'البطل',
      modelUrl: 'hero.vrm',   // ضع هنا مسار ملف .vrm أو .glb مثل: 'models/hero.vrm'
      imageUrl: '',   // أو مسار صورة .png
      scale: 1.0,
      yOffset: 0
    },
    companion: {
      name: 'الرفيق',
      modelUrl: '',   // ضع هنا مسار ملف .vrm أو .glb للمرافقة
      imageUrl: '',
      scale: 1.0,
      yOffset: 0
    }
  };

  function createEmptySlotPlaceholder(colorHex) {
    const root = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.3
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 1), coreMat);
    core.position.y = 1.25;
    core.castShadow = true;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.04, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.15;

    root.add(core, ring);
    return { root: root, core: core, mixer: null };
  }

  function createImageCharacterMesh(imageUrl, scale, yOffset, fallbackColor) {
    const root = new THREE.Group();
    const texLoader = new THREE.TextureLoader();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      alphaTest: 0.15,
      side: THREE.DoubleSide
    });

    texLoader.load(
      imageUrl,
      function (tex) {
        tex.encoding = THREE.sRGBEncoding;
        mat.map = tex;
        mat.needsUpdate = true;
      },
      undefined,
      function () {
        const ph = createEmptySlotPlaceholder(fallbackColor);
        root.add(ph.root);
      }
    );

    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.6 * scale, 2.2 * scale), mat);
    plane.position.y = 1.1 * scale + (yOffset || 0);
    plane.castShadow = true;
    root.add(plane);

    return { root: root, billboard: plane, mixer: null };
  }

  // Extract VRM / Humanoid Bones & Blink Morph Targets automatically (VRM 0.x & 1.0)
  function extractVrmRigData(gltf, model) {
    const bones = {};
    const blinkTargets = [];
    const json = gltf && gltf.parser && gltf.parser.json ? gltf.parser.json : null;
    const nodes = json && json.nodes ? json.nodes : [];

    function mapByNodeIdx(boneKey, nodeIdx) {
      if (nodeIdx === undefined || nodeIdx === null || !nodes[nodeIdx]) return;
      const nodeName = nodes[nodeIdx].name;
      if (nodeName) {
        const obj = model.getObjectByName(nodeName);
        if (obj) bones[boneKey] = obj;
      }
    }

    // 1. VRM 0.x metadata
    if (json && json.extensions && json.extensions.VRM && json.extensions.VRM.humanoid) {
      const hb = json.extensions.VRM.humanoid.humanBones || [];
      for (let i = 0; i < hb.length; i++) {
        mapByNodeIdx(hb[i].bone, hb[i].node);
      }
      // VRM 0.x models face -Z by default; rotate +PI so they face forward (+Z)
      model.rotation.y = Math.PI;
    }
    // 2. VRM 1.0 metadata
    else if (json && json.extensions && json.extensions.VRMC_vrm && json.extensions.VRMC_vrm.humanoid) {
      const hb = json.extensions.VRMC_vrm.humanoid.humanBones || {};
      Object.keys(hb).forEach(function (key) {
        mapByNodeIdx(key, hb[key].node);
      });
    }

    // 3. Fallback bone name matching if any bones were missed
    const patterns = {
      hips: /hips|pelvis/i,
      spine: /spine/i,
      chest: /chest|upperchest/i,
      head: /head/i,
      leftUpperArm: /(l|left).*upper.?arm|upper.?arm.*(l|left)/i,
      rightUpperArm: /(r|right).*upper.?arm|upper.?arm.*(r|right)/i,
      leftLowerArm: /(l|left).*(lower.?arm|forearm)|(lower.?arm|forearm).*(l|left)/i,
      rightLowerArm: /(r|right).*(lower.?arm|forearm)|(lower.?arm|forearm).*(r|right)/i,
      leftUpperLeg: /(l|left).*(upper.?leg|thigh)|(upper.?leg|thigh).*(l|left)/i,
      rightUpperLeg: /(r|right).*(upper.?leg|thigh)|(upper.?leg|thigh).*(r|right)/i,
      leftLowerLeg: /(l|left).*(lower.?leg|calf|shin)|(lower.?leg|calf|shin).*(l|left)/i,
      rightLowerLeg: /(r|right).*(lower.?leg|calf|shin)|(lower.?leg|calf|shin).*(r|right)/i
    };

    model.traverse(function (obj) {
      if (obj.isBone || obj.type === 'Bone' || obj.name) {
        Object.keys(patterns).forEach(function (k) {
          if (!bones[k] && obj.name && patterns[k].test(obj.name)) {
            bones[k] = obj;
          }
        });
      }
      // Collect eye-blink morph targets
      if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
        const dict = obj.morphTargetDictionary;
        Object.keys(dict).forEach(function (mName) {
          if (/blink|eye_close|eyes_closed|close_eye/i.test(mName) && !/left|right|_l$|_r$/i.test(mName)) {
            blinkTargets.push({ mesh: obj, idx: dict[mName] });
          }
        });
      }
    });

    // Auto-detect arm lowering direction relative to torso
    let armDownSignL = 1;
    let armDownSignR = -1;
    if (bones.leftUpperArm && bones.rightUpperArm) {
      const lx = bones.leftUpperArm.position.x;
      const rx = bones.rightUpperArm.position.x;
      if (lx > rx) {
        armDownSignL = -1;
        armDownSignR = 1;
      }
    }

    return {
      bones: bones,
      blinkTargets: blinkTargets,
      armDownSignL: armDownSignL,
      armDownSignR: armDownSignR
    };
  }

  function animateVrmRig(vrmData, isMoving, walkPhase, swingTimer, timeSec) {
    if (!vrmData || !vrmData.bones) return;
    const b = vrmData.bones;
    const sL = vrmData.armDownSignL;
    const sR = vrmData.armDownSignR;

    // 1. Eye Blinking (every 4 seconds)
    if (vrmData.blinkTargets && vrmData.blinkTargets.length > 0) {
      const cycle = timeSec % 4.0;
      const blinkVal = (cycle > 3.82 && cycle < 3.98) ? Math.sin(((cycle - 3.82) / 0.16) * Math.PI) : 0;
      for (let i = 0; i < vrmData.blinkTargets.length; i++) {
        const bt = vrmData.blinkTargets[i];
        bt.mesh.morphTargetInfluences[bt.idx] = blinkVal;
      }
    }

    // 2. Relaxed Natural Arms (fix T-pose) + Walk / Idle / Attack Swing
    const s = Math.sin(walkPhase || 0);
    if (isMoving) {
      if (b.leftUpperLeg) b.leftUpperLeg.rotation.x = s * 0.58;
      if (b.rightUpperLeg) b.rightUpperLeg.rotation.x = -s * 0.58;
      if (b.leftLowerLeg) b.leftLowerLeg.rotation.x = -Math.max(0, -s * 0.62);
      if (b.rightLowerLeg) b.rightLowerLeg.rotation.x = -Math.max(0, s * 0.62);

      if (b.leftUpperArm) {
        b.leftUpperArm.rotation.z = sL * 1.15;
        b.leftUpperArm.rotation.x = -s * 0.45;
      }
      if (b.leftLowerArm) b.leftLowerArm.rotation.x = 0.25;

      if (b.rightUpperArm && !(swingTimer > 0)) {
        b.rightUpperArm.rotation.z = sR * 1.15;
        b.rightUpperArm.rotation.x = s * 0.45;
      }
      if (b.spine) b.spine.rotation.x = 0.06;
    } else {
      if (b.leftUpperLeg) b.leftUpperLeg.rotation.x *= 0.82;
      if (b.rightUpperLeg) b.rightUpperLeg.rotation.x *= 0.82;
      if (b.leftLowerLeg) b.leftLowerLeg.rotation.x *= 0.82;
      if (b.rightLowerLeg) b.rightLowerLeg.rotation.x *= 0.82;

      if (b.leftUpperArm) {
        b.leftUpperArm.rotation.z = sL * (1.22 + Math.sin(timeSec * 1.8) * 0.03);
        b.leftUpperArm.rotation.x *= 0.82;
      }
      if (b.leftLowerArm) b.leftLowerArm.rotation.x = 0.14;

      if (b.rightUpperArm && !(swingTimer > 0)) {
        b.rightUpperArm.rotation.z = sR * (1.22 + Math.sin(timeSec * 1.8) * 0.03);
        b.rightUpperArm.rotation.x *= 0.82;
      }
      if (b.spine) b.spine.rotation.x = Math.sin(timeSec * 2.0) * 0.02;
    }

    if (swingTimer > 0 && b.rightUpperArm) {
      b.rightUpperArm.rotation.z = sR * 0.55;
      b.rightUpperArm.rotation.x = -1.4 + Math.sin((1 - swingTimer / 0.24) * Math.PI) * 1.9;
    }
  }

  G.CustomCharLoader = {
    mixers: [],

    buildSlot: function (slotKey, scene) {
      const cfg = G.CUSTOM_CHARACTERS[slotKey] || {};
      const fallbackColor = slotKey === 'hero' ? 0x38bdf8 : 0xf472b6;
      const scale = cfg.scale || 1.0;

      // 1. If 3D GLB or VRM model URL is provided
      if (cfg.modelUrl && typeof THREE.GLTFLoader !== 'undefined') {
        const container = new THREE.Group();
        const rig = { root: container, mixer: null, vrmData: null, isMoving: false, walkPhase: 0, swingTimer: 0 };
        const placeholder = createEmptySlotPlaceholder(fallbackColor);
        container.add(placeholder.root);

        const loader = new THREE.GLTFLoader();
        loader.load(
          cfg.modelUrl,
          function (gltf) {
            container.remove(placeholder.root);
            const model = gltf.scene;
            model.scale.setScalar(scale);
            model.position.y = cfg.yOffset || 0;
            model.traverse(function (child) {
              if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
              }
            });
            container.add(model);

            if (gltf.animations && gltf.animations.length > 0) {
              const mixer = new THREE.AnimationMixer(model);
              rig.mixer = mixer;
              const action = mixer.clipAction(gltf.animations[0]);
              action.play();
              G.CustomCharLoader.mixers.push(mixer);
            } else {
              // Procedural Humanoid Bone Animation for VRM / rigged GLB without baked clips
              rig.vrmData = extractVrmRigData(gltf, model);
            }
          },
          undefined,
          function () {
            // Keep placeholder on load failure
          }
        );

        if (scene) scene.add(container);
        return rig;
      }

      // 2. If 2D Anime Image URL is provided
      if (cfg.imageUrl) {
        const rig = createImageCharacterMesh(cfg.imageUrl, scale, cfg.yOffset, fallbackColor);
        if (scene) scene.add(rig.root);
        return rig;
      }

      // 3. Default High-Detail 170cm Sculpted Anime Girl Hero & Companion
      let rig = null;
      if (G.CharacterBuilder && G.CharacterBuilder.buildAnimeHero) {
        if (slotKey === 'hero') {
          const app = (G.state && G.state.appearance) ? G.state.appearance : {
            hairStyle: 'ponytail', hairColor: '#1e293b', eyeColor: '#38bdf8',
            outfitColor: '#2563eb', capeColor: '#be123c', skinColor: '#fde2cc'
          };
          const wp = (G.Arsenal && G.Arsenal.getEquippedWeapon) ? G.Arsenal.getEquippedWeapon() : { color: 0x38bdf8, type: 'katana' };
          const wLvl = (G.state && G.state.weaponLevels && wp.id) ? (G.state.weaponLevels[wp.id] || 1) : 1;
          rig = G.CharacterBuilder.buildAnimeHero(app, wp, wLvl);
        } else {
          rig = G.CharacterBuilder.buildAnimeHero(
            {
              hairStyle: 'twintails',
              hairColor: '#f472b6',
              eyeColor: '#38bdf8',
              outfitColor: '#7c3aed',
              capeColor: '#ec4899',
              skinColor: '#fde2cc'
            },
            { color: 0x38bdf8, type: 'staff' },
            3
          );
        }
      } else {
        rig = createEmptySlotPlaceholder(fallbackColor);
      }
      if (scene) scene.add(rig.root);
      return rig;
    },

    update: function (dt, camera, timeSec) {
      for (let i = 0; i < this.mixers.length; i++) {
        this.mixers[i].update(dt);
      }

      const t = timeSec || (performance.now() * 0.001);
      if (G.PlayerEntity && G.PlayerEntity.rig && G.PlayerEntity.rig.vrmData) {
        const pe = G.PlayerEntity;
        const move = G.Controls ? G.Controls.getMoveInput() : { x: 0, y: 0 };
        const isMoving = Math.hypot(move.x, move.y) > 0.05;
        animateVrmRig(pe.rig.vrmData, isMoving, pe.walkPhase, pe.swingTimer, t);
      }

      if (G.Entities && G.Entities.companion && G.Entities.companion.rig && G.Entities.companion.rig.vrmData) {
        const c = G.Entities.companion;
        animateVrmRig(c.rig.vrmData, c.isMoving || false, c.walkPhase, 0, t + 1.1);
      }

      // Face 2D character images smoothly toward camera if used
      if (camera && G.PlayerEntity && G.PlayerEntity.rig && G.PlayerEntity.rig.billboard) {
        G.PlayerEntity.rig.billboard.lookAt(camera.position.x, G.PlayerEntity.rig.billboard.getWorldPosition(new THREE.Vector3()).y, camera.position.z);
      }
      if (camera && G.Entities && G.Entities.companion && G.Entities.companion.rig && G.Entities.companion.rig.billboard) {
        const b = G.Entities.companion.rig.billboard;
        b.lookAt(camera.position.x, b.getWorldPosition(new THREE.Vector3()).y, camera.position.z);
      }
    }
  };
})();
