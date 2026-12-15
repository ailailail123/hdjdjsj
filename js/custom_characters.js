(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  /**
   * ==========================================================
   * ملف الشخصيات الرئيسية المخصصة (البطل + الشخصية المرافقة)
   * يدعم ملفات .vrm و .glb والصور (.png / .webp)
   * ==========================================================
   */
  G.CUSTOM_CHARACTERS = {
    hero: {
      name: 'البطل',
      modelUrl: 'hero.vrm', // اسم ملف شخصيتك محفوظ تلقائياً
      imageUrl: '',
      scale: 1.0,
      yOffset: 0
    },
    companion: {
      name: 'الرفيق',
      modelUrl: 'companion.vrm',
      imageUrl: '',
      scale: 1.0,
      yOffset: 0
    }
  };

  function lerpVal(cur, target, t) {
    return cur + (target - cur) * t;
  }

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

  // Extract ALL 22+ Humanoid VRM Bones + Calibrate Exact Axis Signs + Blink Morph Targets
  function extractVrmRigData(gltf, model, container) {
    const bones = {};
    const restRot = {};
    const blinkTargets = [];
    const seenBlink = {};
    const json = gltf && gltf.parser && gltf.parser.json ? gltf.parser.json : null;
    const nodes = json && json.nodes ? json.nodes : [];
    const meshList = [];

    model.traverse(function (obj) {
      if (obj.isMesh) meshList.push(obj);
    });

    function addBlinkTarget(mesh, idx, weight) {
      if (!mesh || !mesh.morphTargetInfluences || idx === undefined || idx === null) return;
      const key = mesh.uuid + ':' + idx;
      if (seenBlink[key]) return;
      seenBlink[key] = true;
      blinkTargets.push({ mesh: mesh, idx: idx, weight: weight !== undefined ? weight : 1.0 });
    }

    function mapByNodeIdx(boneKey, nodeIdx) {
      if (nodeIdx === undefined || nodeIdx === null || !nodes[nodeIdx]) return;
      const nodeName = nodes[nodeIdx].name;
      if (nodeName) {
        const obj = model.getObjectByName(nodeName);
        if (obj) bones[boneKey] = obj;
      }
    }

    // 1. VRM 0.x Humanoid Bones + BlendShapeMaster Blink
    if (json && json.extensions && json.extensions.VRM) {
      const vrm = json.extensions.VRM;
      if (vrm.humanoid && vrm.humanoid.humanBones) {
        const hb = vrm.humanoid.humanBones;
        for (let i = 0; i < hb.length; i++) {
          mapByNodeIdx(hb[i].bone, hb[i].node);
        }
      }
      if (vrm.blendShapeMaster && vrm.blendShapeMaster.blendShapeGroups) {
        const groups = vrm.blendShapeMaster.blendShapeGroups;
        for (let g = 0; g < groups.length; g++) {
          const grp = groups[g];
          const pName = (grp.presetName || grp.name || '').toLowerCase();
          if ((pName === 'blink' || pName === 'blink_l' || pName === 'blink_r') && grp.binds) {
            for (let b = 0; b < grp.binds.length; b++) {
              const bind = grp.binds[b];
              const mIdx = bind.mesh;
              const targetIdx = bind.index;
              const weight = (bind.weight !== undefined ? bind.weight / 100 : 1.0);
              const gltfMeshName = json.meshes && json.meshes[mIdx] ? json.meshes[mIdx].name : null;
              meshList.forEach(function (m) {
                if (!m.morphTargetInfluences) return;
                if (gltfMeshName && (m.name === gltfMeshName || m.name.indexOf(gltfMeshName) === 0 || (m.parent && m.parent.name === gltfMeshName))) {
                  addBlinkTarget(m, targetIdx, weight);
                }
              });
            }
          }
        }
      }
      // VRM 0.x models face -Z by default; rotate +PI to face forward (+Z)
      model.rotation.y = Math.PI;
    }
    // 2. VRM 1.0 Humanoid Bones
    else if (json && json.extensions && json.extensions.VRMC_vrm) {
      const vrm1 = json.extensions.VRMC_vrm;
      if (vrm1.humanoid && vrm1.humanoid.humanBones) {
        const hb = vrm1.humanoid.humanBones;
        Object.keys(hb).forEach(function (key) {
          mapByNodeIdx(key, hb[key].node);
        });
      }
    }

    // 3. Comprehensive Fallback Regex Matching for All 22 Body Bones + MorphTarget Scan
    const patterns = {
      hips: /hips|pelvis|j_bip_c_hips/i,
      spine: /j_bip_c_spine|^spine$/i,
      chest: /j_bip_c_chest|^chest$/i,
      upperChest: /j_bip_c_upperchest|upper.?chest/i,
      neck: /j_bip_c_neck|^neck$/i,
      head: /j_bip_c_head|^head$/i,
      leftShoulder: /j_bip_l_shoulder|(l|left).*(shoulder|clavicle)/i,
      rightShoulder: /j_bip_r_shoulder|(r|right).*(shoulder|clavicle)/i,
      leftUpperArm: /j_bip_l_upperarm|(l|left).*upper.?arm/i,
      rightUpperArm: /j_bip_r_upperarm|(r|right).*upper.?arm/i,
      leftLowerArm: /j_bip_l_lowerarm|(l|left).*(lower.?arm|forearm)/i,
      rightLowerArm: /j_bip_r_lowerarm|(r|right).*(lower.?arm|forearm)/i,
      leftHand: /j_bip_l_hand|(l|left).*hand/i,
      rightHand: /j_bip_r_hand|(r|right).*hand/i,
      leftUpperLeg: /j_bip_l_upperleg|(l|left).*(upper.?leg|thigh)/i,
      rightUpperLeg: /j_bip_r_upperleg|(r|right).*(upper.?leg|thigh)/i,
      leftLowerLeg: /j_bip_l_lowerleg|(l|left).*(lower.?leg|calf|shin)/i,
      rightLowerLeg: /j_bip_r_lowerleg|(r|right).*(lower.?leg|calf|shin)/i,
      leftFoot: /j_bip_l_foot|(l|left).*foot/i,
      rightFoot: /j_bip_r_foot|(r|right).*foot/i,
      leftToes: /j_bip_l_toebase|(l|left).*toe/i,
      rightToes: /j_bip_r_toebase|(r|right).*toe/i
    };

    model.traverse(function (obj) {
      if (obj.name) {
        Object.keys(patterns).forEach(function (k) {
          if (!bones[k] && patterns[k].test(obj.name)) {
            bones[k] = obj;
          }
        });
      }
      if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
        const dict = obj.morphTargetDictionary;
        Object.keys(dict).forEach(function (mName) {
          if (/fcl_eye_close|blink|eye_close|eyes_closed|close_eye/i.test(mName)) {
            addBlinkTarget(obj, dict[mName], 1.0);
          }
        });
      }
    });

    // Save exact rest-pose rotations so we never distort upright posture
    Object.keys(bones).forEach(function (k) {
      const bn = bones[k];
      restRot[k] = { x: bn.rotation.x, y: bn.rotation.y, z: bn.rotation.z };
    });

    // Auto-calibrate exact world-space forward/backward signs for legs, knees, spine, and arms!
    let legForwardSign = 1;
    let kneeBendSign = -1;
    let spineForwardSign = 1;
    let armForwardSign = 1;
    let armDownSignL = 1;
    let armDownSignR = -1;

    container.updateMatrixWorld(true);
    const tmpV = new THREE.Vector3();

    if (bones.leftUpperLeg && bones.leftLowerLeg) {
      const z0 = bones.leftLowerLeg.getWorldPosition(tmpV).z;
      bones.leftUpperLeg.rotation.x += 0.25;
      container.updateMatrixWorld(true);
      const z1 = bones.leftLowerLeg.getWorldPosition(tmpV).z;
      bones.leftUpperLeg.rotation.x = restRot.leftUpperLeg.x;
      legForwardSign = (z1 - z0) >= 0 ? 1 : -1;
    }

    if (bones.leftLowerLeg && bones.leftFoot) {
      const fz0 = bones.leftFoot.getWorldPosition(tmpV).z;
      bones.leftLowerLeg.rotation.x += 0.25;
      container.updateMatrixWorld(true);
      const fz1 = bones.leftFoot.getWorldPosition(tmpV).z;
      bones.leftLowerLeg.rotation.x = restRot.leftLowerLeg.x;
      // Knee MUST bend BACKWARD (negative world Z in container forward +Z space)
      kneeBendSign = (fz1 - fz0) <= 0 ? 1 : -1;
    }

    if (bones.spine && bones.head) {
      const hz0 = bones.head.getWorldPosition(tmpV).z;
      bones.spine.rotation.x += 0.25;
      container.updateMatrixWorld(true);
      const hz1 = bones.head.getWorldPosition(tmpV).z;
      bones.spine.rotation.x = restRot.spine.x;
      spineForwardSign = (hz1 - hz0) >= 0 ? 1 : -1;
    }

    if (bones.leftUpperArm && bones.leftLowerArm) {
      const az0 = bones.leftLowerArm.getWorldPosition(tmpV).z;
      bones.leftUpperArm.rotation.x += 0.25;
      container.updateMatrixWorld(true);
      const az1 = bones.leftLowerArm.getWorldPosition(tmpV).z;
      bones.leftUpperArm.rotation.x = restRot.leftUpperArm.x;
      armForwardSign = (az1 - az0) >= 0 ? 1 : -1;

      // Test arm lowering (+Y -> -Y)
      const ay0 = bones.leftLowerArm.getWorldPosition(tmpV).y;
      bones.leftUpperArm.rotation.z += 0.35;
      container.updateMatrixWorld(true);
      const ay1 = bones.leftLowerArm.getWorldPosition(tmpV).y;
      bones.leftUpperArm.rotation.z = restRot.leftUpperArm.z;
      armDownSignL = (ay1 - ay0) <= 0 ? 1 : -1;
      armDownSignR = -armDownSignL;
    }

    container.updateMatrixWorld(true);

    return {
      bones: bones,
      restRot: restRot,
      blinkTargets: blinkTargets,
      baseHipsY: bones.hips ? bones.hips.position.y : 0,
      legForwardSign: legForwardSign,
      kneeBendSign: kneeBendSign,
      spineForwardSign: spineForwardSign,
      armForwardSign: armForwardSign,
      armDownSignL: armDownSignL,
      armDownSignR: armDownSignR
    };
  }

  function animateVrmRig(vrmData, state) {
    if (!vrmData || !vrmData.bones) return;
    const b = vrmData.bones;
    const rr = vrmData.restRot;
    const sL = vrmData.armDownSignL;
    const sR = vrmData.armDownSignR;
    const legF = vrmData.legForwardSign;
    const kneeB = vrmData.kneeBendSign;
    const spF = vrmData.spineForwardSign;
    const armF = vrmData.armForwardSign;

    const t = state.timeSec || 0;
    const blend = Math.min(1, (state.dt || 0.016) * 14);

    // 1. Natural Eye Blinking (every 3.8s)
    if (vrmData.blinkTargets && vrmData.blinkTargets.length > 0) {
      const cycle = t % 3.8;
      const blinkVal = (cycle > 3.58 && cycle < 3.78) ? Math.sin(((cycle - 3.58) / 0.20) * Math.PI) : 0;
      for (let i = 0; i < vrmData.blinkTargets.length; i++) {
        const bt = vrmData.blinkTargets[i];
        bt.mesh.morphTargetInfluences[bt.idx] = blinkVal * (bt.weight || 1.0);
      }
    }

    // Animation Deltas relative to exact Upright Rest Pose
    let lLegX = 0, rLegX = 0, lKneeX = 0, rKneeX = 0, lFootX = 0, rFootX = 0;
    let lArmX = 0, lArmZ = sL * 1.18, lElbowX = 0.22 * armF;
    let rArmX = 0, rArmZ = sR * 1.18, rElbowX = 0.22 * armF;
    let spineX = 0, spineY = 0, chestX = 0, headX = 0, headY = 0;
    let hipsY = vrmData.baseHipsY, hipsYaw = 0;

    if (!state.grounded) {
      // 2. EXPRESSIVE JUMP & FALL POSE (Knees bend BACKWARD naturally!)
      const rising = (state.velY || 0) > 0;
      if (rising) {
        lLegX = legF * 0.68;
        lKneeX = kneeB * 1.12;
        lFootX = legF * -0.25;
        rLegX = legF * -0.22;
        rKneeX = kneeB * 0.45;
        rFootX = legF * -0.30;
        lArmZ = sL * 0.65;
        rArmZ = sR * 0.65;
        lArmX = armF * 0.35;
        rArmX = armF * -0.25;
        lElbowX = armF * 0.55;
        rElbowX = armF * 0.55;
        spineX = spF * 0.06;
        headX = spF * -0.05;
      } else {
        lLegX = legF * 0.25;
        lKneeX = kneeB * 0.45;
        rLegX = legF * 0.12;
        rKneeX = kneeB * 0.35;
        lArmZ = sL * 0.52;
        rArmZ = sR * 0.52;
        lElbowX = armF * 0.35;
        rElbowX = armF * 0.35;
        spineX = spF * 0.04;
      }
    } else if (state.isMoving) {
      // 3. REALISTIC UPRIGHT WALK / RUN (Zero Hunch, Natural Backward Knee Bend!)
      const wp = state.walkPhase || 0;
      const s = Math.sin(wp);
      const c = Math.cos(wp);
      const spdFactor = state.isDashing ? 1.25 : 1.0;

      hipsY = vrmData.baseHipsY + Math.abs(c) * 0.03 * spdFactor;
      hipsYaw = s * 0.07;

      lLegX = legF * s * 0.52 * spdFactor;
      rLegX = legF * -s * 0.52 * spdFactor;

      // Knee bends BACKWARD (kneeB > 0) during swing recovery
      lKneeX = kneeB * Math.max(0.06, (-s * 0.45 + c * 0.30) * 0.95);
      rKneeX = kneeB * Math.max(0.06, (s * 0.45 - c * 0.30) * 0.95);

      lFootX = legF * -s * 0.14;
      rFootX = legF * s * 0.14;

      // Keep torso upright (minimal forward lean) with subtle counter-twist
      spineX = spF * 0.03;
      spineY = -s * 0.06;
      chestX = spF * 0.01;

      // Relaxed arms swinging naturally opposite to legs
      lArmZ = sL * 1.18;
      rArmZ = sR * 1.18;
      lArmX = armF * -s * 0.42 * spdFactor;
      rArmX = armF * s * 0.42 * spdFactor;
      lElbowX = armF * (0.28 + Math.max(0, -s) * 0.30);
      rElbowX = armF * (0.28 + Math.max(0, s) * 0.30);
      headX = spF * -0.02;
    } else {
      // 4. UPRIGHT RELAXED IDLE BREATHING
      const breath = Math.sin(t * 2.1);
      const sway = Math.sin(t * 1.1);
      hipsY = vrmData.baseHipsY + breath * 0.005;
      spineX = spF * (-0.02 + breath * 0.012);
      chestX = spF * (breath * 0.015);
      lArmZ = sL * (1.22 + breath * 0.02);
      rArmZ = sR * (1.22 + breath * 0.02);
      lElbowX = armF * 0.16;
      rElbowX = armF * 0.16;
      headY = sway * 0.05;
    }

    // 5. ATTACK SWING
    if (state.swingTimer > 0) {
      const p = Math.sin((1 - state.swingTimer / 0.24) * Math.PI);
      rArmZ = sR * 0.55;
      rArmX = armF * (1.25 - p * 1.85);
      rElbowX = armF * 0.35;
      spineY = -0.20 + p * 0.40;
    }

    function applyRot(key, dx, dy, dz) {
      const bn = b[key];
      const base = rr[key];
      if (!bn || !base) return;
      if (dx !== undefined) bn.rotation.x = lerpVal(bn.rotation.x, base.x + dx, blend);
      if (dy !== undefined) bn.rotation.y = lerpVal(bn.rotation.y, base.y + dy, blend);
      if (dz !== undefined) bn.rotation.z = lerpVal(bn.rotation.z, base.z + dz, blend);
    }

    if (b.hips) {
      b.hips.position.y = lerpVal(b.hips.position.y, hipsY, blend);
      applyRot('hips', 0, hipsYaw, 0);
    }
    applyRot('spine', spineX, spineY, 0);
    applyRot('chest', chestX, 0, 0);
    applyRot('head', headX, headY, 0);

    applyRot('leftUpperArm', lArmX, 0, lArmZ);
    applyRot('rightUpperArm', rArmX, 0, rArmZ);
    applyRot('leftLowerArm', lElbowX, 0, 0);
    applyRot('rightLowerArm', rElbowX, 0, 0);

    applyRot('leftUpperLeg', lLegX, 0, 0);
    applyRot('rightUpperLeg', rLegX, 0, 0);
    applyRot('leftLowerLeg', lKneeX, 0, 0);
    applyRot('rightLowerLeg', rKneeX, 0, 0);
    applyRot('leftFoot', lFootX, 0, 0);
    applyRot('rightFoot', rFootX, 0, 0);
  }

  G.CustomCharLoader = {
    mixers: [],

    buildSlot: function (slotKey, scene) {
      const cfg = G.CUSTOM_CHARACTERS[slotKey] || {};
      const fallbackColor = slotKey === 'hero' ? 0x38bdf8 : 0xf472b6;
      const scale = cfg.scale || 1.0;

      if (cfg.modelUrl && typeof THREE.GLTFLoader !== 'undefined') {
        const container = new THREE.Group();
        const rig = { root: container, mixer: null, vrmData: null };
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
              rig.vrmData = extractVrmRigData(gltf, model, container);
            }
          },
          undefined,
          function () {}
        );

        if (scene) scene.add(container);
        return rig;
      }

      if (cfg.imageUrl) {
        const rig = createImageCharacterMesh(cfg.imageUrl, scale, cfg.yOffset, fallbackColor);
        if (scene) scene.add(rig.root);
        return rig;
      }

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
        const isDashing = G.Combat && G.Combat.dashTimer > 0;
        animateVrmRig(pe.rig.vrmData, {
          dt: dt,
          timeSec: t,
          isMoving: isMoving,
          isDashing: isDashing,
          walkPhase: pe.walkPhase,
          swingTimer: pe.swingTimer,
          grounded: pe.grounded,
          velY: pe.velY
        });
      }

      if (G.Entities && G.Entities.companion && G.Entities.companion.rig && G.Entities.companion.rig.vrmData) {
        const c = G.Entities.companion;
        animateVrmRig(c.rig.vrmData, {
          dt: dt,
          timeSec: t + 1.1,
          isMoving: c.isMoving || false,
          isDashing: false,
          walkPhase: c.walkPhase,
          swingTimer: 0,
          grounded: true,
          velY: 0
        });
      }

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
