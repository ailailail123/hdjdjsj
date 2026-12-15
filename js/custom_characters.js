(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  /**
   * ==========================================================
   * ملف الشخصيات الرئيسية المخصصة (البطل + الشخصية المرافقة)
   * يدعم ملفات .vrm و .glb والصور (.png / .webp)
   * ملاحظة: اكتب اسم ملفك في modelUrl (مثلاً 'hero.vrm')
   * ==========================================================
   */
  G.CUSTOM_CHARACTERS = {
    hero: {
      name: 'البطل',
      modelUrl: 'hero.vrm',   // اكتب هنا اسم ملفك مثلاً: 'hero.vrm'
      imageUrl: '',
      scale: 1.0,
      yOffset: 0
    },
    companion: {
      name: 'الرفيق',
      modelUrl: '',   // مثال: 'companion.vrm'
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

  // Extract ALL 22+ Humanoid VRM Bones + Exact Blink Morph Targets (VRM 0.x & VRM 1.0)
  function extractVrmRigData(gltf, model) {
    const bones = {};
    const blinkTargets = [];
    const json = gltf && gltf.parser && gltf.parser.json ? gltf.parser.json : null;
    const nodes = json && json.nodes ? json.nodes : [];
    const meshList = [];

    model.traverse(function (obj) {
      if (obj.isMesh) meshList.push(obj);
    });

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
          if (pName === 'blink' && grp.binds) {
            for (let b = 0; b < grp.binds.length; b++) {
              const bind = grp.binds[b];
              const mIdx = bind.mesh;
              const targetIdx = bind.index;
              const weight = (bind.weight !== undefined ? bind.weight / 100 : 1.0);
              // Match glTF mesh index to Three.js mesh(es)
              const gltfMeshName = json.meshes && json.meshes[mIdx] ? json.meshes[mIdx].name : null;
              meshList.forEach(function (m) {
                if (!m.morphTargetInfluences) return;
                if (gltfMeshName && (m.name === gltfMeshName || (m.parent && m.parent.name === gltfMeshName))) {
                  blinkTargets.push({ mesh: m, idx: targetIdx, weight: weight });
                }
              });
            }
          }
        }
      }
      // VRM 0.x models face -Z by default; rotate +PI to face forward (+Z)
      model.rotation.y = Math.PI;
    }
    // 2. VRM 1.0 Humanoid Bones + Expressions
    else if (json && json.extensions && json.extensions.VRMC_vrm) {
      const vrm1 = json.extensions.VRMC_vrm;
      if (vrm1.humanoid && vrm1.humanoid.humanBones) {
        const hb = vrm1.humanoid.humanBones;
        Object.keys(hb).forEach(function (key) {
          mapByNodeIdx(key, hb[key].node);
        });
      }
    }

    // 3. Comprehensive Fallback Regex Matching for All 22 Body Bones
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
      // Fallback morphTargetDictionary scan for blink
      if (blinkTargets.length === 0 && obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
        const dict = obj.morphTargetDictionary;
        Object.keys(dict).forEach(function (mName) {
          if (/blink|eye_close|eyes_closed|close_eye/i.test(mName) && !/left|right|_l$|_r$/i.test(mName)) {
            blinkTargets.push({ mesh: obj, idx: dict[mName], weight: 1.0 });
          }
        });
      }
    });

    // Save initial hips Y position for natural bounce
    const baseHipsY = bones.hips ? bones.hips.position.y : 0;

    // Auto-detect arm lowering direction relative to torso
    let armDownSignL = 1;
    let armDownSignR = -1;
    if (bones.leftUpperArm && bones.rightUpperArm) {
      if (bones.leftUpperArm.position.x > bones.rightUpperArm.position.x) {
        armDownSignL = -1;
        armDownSignR = 1;
      }
    }

    return {
      bones: bones,
      blinkTargets: blinkTargets,
      baseHipsY: baseHipsY,
      armDownSignL: armDownSignL,
      armDownSignR: armDownSignR
    };
  }

  function animateVrmRig(vrmData, state) {
    if (!vrmData || !vrmData.bones) return;
    const b = vrmData.bones;
    const sL = vrmData.armDownSignL;
    const sR = vrmData.armDownSignR;
    const t = state.timeSec || 0;
    const blend = Math.min(1, (state.dt || 0.016) * 14);

    // 1. Natural Eye Blinking (smooth close & open every ~3.8s)
    if (vrmData.blinkTargets && vrmData.blinkTargets.length > 0) {
      const cycle = t % 3.8;
      const blinkVal = (cycle > 3.60 && cycle < 3.78) ? Math.sin(((cycle - 3.60) / 0.18) * Math.PI) : 0;
      for (let i = 0; i < vrmData.blinkTargets.length; i++) {
        const bt = vrmData.blinkTargets[i];
        bt.mesh.morphTargetInfluences[bt.idx] = blinkVal * (bt.weight || 1.0);
      }
    }

    // Target bone angles
    let lLegX = 0, rLegX = 0, lKneeX = 0, rKneeX = 0, lFootX = 0, rFootX = 0;
    let lArmX = 0, lArmZ = sL * 1.18, lElbowX = 0.22, lHandZ = sL * 0.08;
    let rArmX = 0, rArmZ = sR * 1.18, rElbowX = 0.22, rHandZ = sR * 0.08;
    let lShoulZ = sL * 0.05, rShoulZ = sR * 0.05;
    let spineX = 0, spineY = 0, chestX = 0, headX = 0, headY = 0;
    let hipsY = vrmData.baseHipsY, hipsYaw = 0;

    if (!state.grounded) {
      // 2. EXPRESSIVE JUMP & FALL ANIMATION (Legs tuck/extend + Arms balance!)
      const rising = (state.velY || 0) > 0;
      if (rising) {
        // Dynamic anime jump pose: one knee tucked up, other trailing
        lLegX = -0.82;
        lKneeX = -1.15;
        lFootX = 0.35;
        rLegX = 0.28;
        rKneeX = -0.55;
        rFootX = 0.42;
        lArmZ = sL * 0.68;
        rArmZ = sR * 0.68;
        lArmX = -0.45;
        rArmX = 0.35;
        lElbowX = 0.55;
        rElbowX = 0.55;
        spineX = 0.12;
        headX = -0.10;
      } else {
        // Descending / preparing to land
        lLegX = -0.32;
        lKneeX = -0.48;
        lFootX = -0.15;
        rLegX = -0.18;
        rKneeX = -0.35;
        rFootX = -0.15;
        lArmZ = sL * 0.52;
        rArmZ = sR * 0.52;
        lElbowX = 0.35;
        rElbowX = 0.35;
        spineX = 0.08;
      }
    } else if (state.isMoving) {
      // 3. REALISTIC FLUID WALK / RUN ANIMATION
      const wp = state.walkPhase || 0;
      const s = Math.sin(wp);
      const c = Math.cos(wp);
      const spdFactor = state.isDashing ? 1.28 : 1.0;

      // Hips bounce & twist
      hipsY = vrmData.baseHipsY + Math.abs(c) * 0.035 * spdFactor;
      hipsYaw = s * 0.09;

      // Thighs, knees, and ankles
      lLegX = s * 0.62 * spdFactor;
      rLegX = -s * 0.62 * spdFactor;
      lKneeX = -Math.max(0.08, (-s * 0.55 + c * 0.35) * 0.95);
      rKneeX = -Math.max(0.08, (s * 0.55 - c * 0.35) * 0.95);
      lFootX = s * 0.18;
      rFootX = -s * 0.18;

      // Counter-rotating torso & shoulders
      spineX = 0.06 * spdFactor;
      spineY = -s * 0.07;
      chestX = 0.04;
      lShoulZ = sL * 0.06;
      rShoulZ = sR * 0.06;

      // Relaxed natural arms swinging opposite to legs
      lArmZ = sL * 1.16;
      rArmZ = sR * 1.16;
      lArmX = -s * 0.48 * spdFactor;
      rArmX = s * 0.48 * spdFactor;
      lElbowX = 0.32 + Math.max(0, -s) * 0.35;
      rElbowX = 0.32 + Math.max(0, s) * 0.35;
      headX = -0.05;
    } else {
      // 4. RELAXED IDLE BREATHING & SUBTLE SWAY
      const breath = Math.sin(t * 2.1);
      const sway = Math.sin(t * 1.1);
      hipsY = vrmData.baseHipsY + breath * 0.006;
      spineX = breath * 0.018;
      chestX = breath * 0.02;
      lArmZ = sL * (1.22 + breath * 0.025);
      rArmZ = sR * (1.22 + breath * 0.025);
      lElbowX = 0.18;
      rElbowX = 0.18;
      headY = sway * 0.06;
      headX = breath * 0.015;
    }

    // 5. ATTACK SWING OVERRIDE
    if (state.swingTimer > 0) {
      const p = Math.sin((1 - state.swingTimer / 0.24) * Math.PI);
      rArmZ = sR * 0.55;
      rArmX = -1.35 + p * 1.95;
      rElbowX = 0.35;
      spineY = -0.22 + p * 0.44;
    }

    // Smoothly apply rotations to all mapped bones
    if (b.hips) {
      b.hips.position.y = lerpVal(b.hips.position.y, hipsY, blend);
      b.hips.rotation.y = lerpVal(b.hips.rotation.y, hipsYaw, blend);
    }
    if (b.spine) {
      b.spine.rotation.x = lerpVal(b.spine.rotation.x, spineX, blend);
      b.spine.rotation.y = lerpVal(b.spine.rotation.y, spineY, blend);
    }
    if (b.chest) b.chest.rotation.x = lerpVal(b.chest.rotation.x, chestX, blend);
    if (b.head) {
      b.head.rotation.x = lerpVal(b.head.rotation.x, headX, blend);
      b.head.rotation.y = lerpVal(b.head.rotation.y, headY, blend);
    }

    if (b.leftShoulder) b.leftShoulder.rotation.z = lerpVal(b.leftShoulder.rotation.z, lShoulZ, blend);
    if (b.rightShoulder) b.rightShoulder.rotation.z = lerpVal(b.rightShoulder.rotation.z, rShoulZ, blend);

    if (b.leftUpperArm) {
      b.leftUpperArm.rotation.x = lerpVal(b.leftUpperArm.rotation.x, lArmX, blend);
      b.leftUpperArm.rotation.z = lerpVal(b.leftUpperArm.rotation.z, lArmZ, blend);
    }
    if (b.rightUpperArm) {
      b.rightUpperArm.rotation.x = lerpVal(b.rightUpperArm.rotation.x, rArmX, blend);
      b.rightUpperArm.rotation.z = lerpVal(b.rightUpperArm.rotation.z, rArmZ, blend);
    }
    if (b.leftLowerArm) b.leftLowerArm.rotation.x = lerpVal(b.leftLowerArm.rotation.x, lElbowX, blend);
    if (b.rightLowerArm) b.rightLowerArm.rotation.x = lerpVal(b.rightLowerArm.rotation.x, rElbowX, blend);
    if (b.leftHand) b.leftHand.rotation.z = lerpVal(b.leftHand.rotation.z, lHandZ, blend);
    if (b.rightHand) b.rightHand.rotation.z = lerpVal(b.rightHand.rotation.z, rHandZ, blend);

    if (b.leftUpperLeg) b.leftUpperLeg.rotation.x = lerpVal(b.leftUpperLeg.rotation.x, lLegX, blend);
    if (b.rightUpperLeg) b.rightUpperLeg.rotation.x = lerpVal(b.rightUpperLeg.rotation.x, rLegX, blend);
    if (b.leftLowerLeg) b.leftLowerLeg.rotation.x = lerpVal(b.leftLowerLeg.rotation.x, lKneeX, blend);
    if (b.rightLowerLeg) b.rightLowerLeg.rotation.x = lerpVal(b.rightLowerLeg.rotation.x, rKneeX, blend);
    if (b.leftFoot) b.leftFoot.rotation.x = lerpVal(b.leftFoot.rotation.x, lFootX, blend);
    if (b.rightFoot) b.rightFoot.rotation.x = lerpVal(b.rightFoot.rotation.x, rFootX, blend);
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
              rig.vrmData = extractVrmRigData(gltf, model);
            }
          },
          undefined,
          function () {}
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
