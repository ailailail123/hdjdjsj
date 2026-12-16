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
    },
    sword: {
      name: 'السيف القرمزي',
      modelUrl: 'sword.glb',
      scale: 1.0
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
    const vrmExt = (gltf.userData && gltf.userData.vrm) ||
                   (gltf.parser && gltf.parser.json && gltf.parser.json.extensions && gltf.parser.json.extensions.VRM);

    const nodeByIndex = {};
    const nodeByName = {};
    model.traverse(function (obj) {
      if (obj.name) nodeByName[obj.name] = obj;
    });

    const bones = {};
    if (vrmExt && vrmExt.humanoid && Array.isArray(vrmExt.humanoid.humanBones)) {
      const nodesJson = (gltf.parser && gltf.parser.json && gltf.parser.json.nodes) || [];
      vrmExt.humanoid.humanBones.forEach(function (hb) {
        let target = null;
        if (typeof hb.node === 'number' && nodesJson[hb.node] && nodesJson[hb.node].name) {
          target = nodeByName[nodesJson[hb.node].name] || null;
        }
        if (!target && nodeByIndex[hb.node]) target = nodeByIndex[hb.node];
        if (target && hb.bone) bones[hb.bone] = target;
      });
    }

    // Fallback name matching if VRM extension mapping is incomplete
    const fallbackMap = {
      hips: ['J_Bip_C_Hips', 'Hips', 'hips', 'mixamorigHips'],
      spine: ['J_Bip_C_Spine', 'Spine', 'spine', 'mixamorigSpine'],
      chest: ['J_Bip_C_Chest', 'Chest', 'chest', 'Spine1', 'mixamorigSpine1'],
      upperChest: ['J_Bip_C_UpperChest', 'UpperChest', 'upperChest', 'Spine2', 'mixamorigSpine2'],
      neck: ['J_Bip_C_Neck', 'Neck', 'neck', 'mixamorigNeck'],
      head: ['J_Bip_C_Head', 'Head', 'head', 'mixamorigHead'],
      leftShoulder: ['J_Bip_L_Shoulder', 'LeftShoulder', 'leftShoulder', 'mixamorigLeftShoulder'],
      rightShoulder: ['J_Bip_R_Shoulder', 'RightShoulder', 'rightShoulder', 'mixamorigRightShoulder'],
      leftUpperArm: ['J_Bip_L_UpperArm', 'LeftUpperArm', 'leftUpperArm', 'mixamorigLeftArm'],
      rightUpperArm: ['J_Bip_R_UpperArm', 'RightUpperArm', 'rightUpperArm', 'mixamorigRightArm'],
      leftLowerArm: ['J_Bip_L_LowerArm', 'LeftLowerArm', 'leftLowerArm', 'mixamorigLeftForeArm'],
      rightLowerArm: ['J_Bip_R_LowerArm', 'RightLowerArm', 'rightLowerArm', 'mixamorigRightForeArm'],
      leftHand: ['J_Bip_L_Hand', 'LeftHand', 'leftHand', 'mixamorigLeftHand'],
      rightHand: ['J_Bip_R_Hand', 'RightHand', 'rightHand', 'mixamorigRightHand'],
      leftUpperLeg: ['J_Bip_L_UpperLeg', 'LeftUpperLeg', 'leftUpperLeg', 'mixamorigLeftUpLeg'],
      rightUpperLeg: ['J_Bip_R_UpperLeg', 'RightUpperLeg', 'rightUpperLeg', 'mixamorigRightUpLeg'],
      leftLowerLeg: ['J_Bip_L_LowerLeg', 'LeftLowerLeg', 'leftLowerLeg', 'mixamorigLeftLeg'],
      rightLowerLeg: ['J_Bip_R_LowerLeg', 'RightLowerLeg', 'rightLowerLeg', 'mixamorigRightLeg'],
      leftFoot: ['J_Bip_L_Foot', 'LeftFoot', 'leftFoot', 'mixamorigLeftFoot'],
      rightFoot: ['J_Bip_R_Foot', 'RightFoot', 'rightFoot', 'mixamorigRightFoot'],
      leftToes: ['J_Bip_L_ToeBase', 'LeftToes', 'leftToes', 'mixamorigLeftToeBase'],
      rightToes: ['J_Bip_R_ToeBase', 'RightToes', 'rightToes', 'mixamorigRightToeBase'],
      rightThumbProximal: ['J_Bip_R_Thumb1', 'RightThumbProximal'],
      rightThumbIntermediate: ['J_Bip_R_Thumb2', 'RightThumbIntermediate'],
      rightIndexProximal: ['J_Bip_R_Index1', 'RightIndexProximal'],
      rightIndexIntermediate: ['J_Bip_R_Index2', 'RightIndexIntermediate'],
      rightMiddleProximal: ['J_Bip_R_Middle1', 'RightMiddleProximal'],
      rightMiddleIntermediate: ['J_Bip_R_Middle2', 'RightMiddleIntermediate'],
      rightRingProximal: ['J_Bip_R_Ring1', 'RightRingProximal'],
      rightRingIntermediate: ['J_Bip_R_Ring2', 'RightRingIntermediate'],
      rightLittleProximal: ['J_Bip_R_Little1', 'RightLittleProximal'],
      rightLittleIntermediate: ['J_Bip_R_Little2', 'RightLittleIntermediate']
    };
    Object.keys(fallbackMap).forEach(function (key) {
      if (!bones[key]) {
        const list = fallbackMap[key];
        for (let i = 0; i < list.length; i++) {
          if (nodeByName[list[i]]) {
            bones[key] = nodeByName[list[i]];
            break;
          }
        }
      }
    });

    // Save exact rest-pose rotations so animations are clean deltas
    const restRot = {};
    Object.keys(bones).forEach(function (k) {
      const bn = bones[k];
      if (bn) restRot[k] = { x: bn.rotation.x, y: bn.rotation.y, z: bn.rotation.z };
    });

    // Collect all morph targets for reliable blinking (VRM0 blendShapeMaster + direct mesh morphs)
    const blinkTargets = [];
    const seenMorphs = {};
    function addBlinkTarget(mesh, idx, weight) {
      if (!mesh || !mesh.morphTargetInfluences || idx === undefined || idx < 0) return;
      const uid = mesh.uuid + ':' + idx;
      if (seenMorphs[uid]) return;
      seenMorphs[uid] = true;
      blinkTargets.push({ mesh: mesh, idx: idx, weight: weight || 1.0 });
    }

    const meshes = [];
    model.traverse(function (obj) {
      if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
        meshes.push(obj);
      }
    });

    if (vrmExt && vrmExt.blendShapeMaster && Array.isArray(vrmExt.blendShapeMaster.blendShapeGroups)) {
      const nodesJson = (gltf.parser && gltf.parser.json && gltf.parser.json.nodes) || [];
      vrmExt.blendShapeMaster.blendShapeGroups.forEach(function (grp) {
        const pName = (grp.presetName || grp.name || '').toLowerCase();
        if (pName === 'blink' || pName === 'blink_l' || pName === 'blink_r') {
          (grp.binds || []).forEach(function (bind) {
            let targetNodeName = '';
            if (typeof bind.mesh === 'number' && nodesJson[bind.mesh] && nodesJson[bind.mesh].name) {
              targetNodeName = nodesJson[bind.mesh].name;
            }
            meshes.forEach(function (m) {
              if (!targetNodeName || m.name === targetNodeName || m.name.indexOf(targetNodeName) === 0 || (m.parent && m.parent.name === targetNodeName)) {
                addBlinkTarget(m, bind.index, (bind.weight || 100) / 100);
              }
            });
          });
        }
      });
    }

    // Fallback: scan morphTargetDictionary keys directly
    const blinkRegex = /^(fcl_eye_close|blink|blink_l|blink_r|eye_close|eyes_closed|close_eye|vrc\.v_blink)/i;
    meshes.forEach(function (m) {
      Object.keys(m.morphTargetDictionary).forEach(function (key) {
        if (blinkRegex.test(key) || key.toLowerCase().indexOf('eye_close') !== -1 || key.toLowerCase().indexOf('blink') !== -1) {
          addBlinkTarget(m, m.morphTargetDictionary[key], 1.0);
        }
      });
    });

    // Auto-calibrate local bone axis signs in container world-space
    let legForwardSign = 1;
    let kneeBendSign = 1;
    let ankleTiltSign = 1;
    let spineForwardSign = 1;
    let armForwardSign = 1;
    let armDownSignL = 1;
    let armDownSignR = -1;

    container.updateMatrixWorld(true);
    const tmpV = new THREE.Vector3();
    const tmpV2 = new THREE.Vector3();

    // Auto-detect VRM facing (-Z vs +Z) using toes vs foot and align to +Z forward
    if (bones.leftToes && bones.leftFoot) {
      bones.leftToes.getWorldPosition(tmpV);
      bones.leftFoot.getWorldPosition(tmpV2);
      if (tmpV.z - tmpV2.z < -0.02) {
        model.rotation.y += Math.PI;
        container.updateMatrixWorld(true);
      }
    }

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
      kneeBendSign = (fz1 - fz0) <= 0 ? 1 : -1;
    }

    if (bones.leftFoot && bones.leftToes) {
      const ty0 = bones.leftToes.getWorldPosition(tmpV).y;
      bones.leftFoot.rotation.x += 0.25;
      container.updateMatrixWorld(true);
      const ty1 = bones.leftToes.getWorldPosition(tmpV).y;
      bones.leftFoot.rotation.x = restRot.leftFoot.x;
      // Positive ankleTiltSign = toes lift UP (dorsiflexion)
      ankleTiltSign = (ty1 - ty0) >= 0 ? 1 : -1;
    } else {
      ankleTiltSign = legForwardSign;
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
      baseHipsX: bones.hips ? bones.hips.position.x : 0,
      legForwardSign: legForwardSign,
      kneeBendSign: kneeBendSign,
      ankleTiltSign: ankleTiltSign,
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
    const ankUp = vrmData.ankleTiltSign;
    const spF = vrmData.spineForwardSign;
    const armF = vrmData.armForwardSign;

    const t = state.timeSec || 0;
    const blend = Math.min(1, (state.dt || 0.016) * 12);

    // 1. Natural Eye Blinking (every 3.6s, occasional double blink)
    if (vrmData.blinkTargets && vrmData.blinkTargets.length > 0) {
      const cycle = t % 3.6;
      const blinkVal = (cycle > 3.38 && cycle < 3.58) ? Math.sin(((cycle - 3.38) / 0.20) * Math.PI) : 0;
      for (let i = 0; i < vrmData.blinkTargets.length; i++) {
        const bt = vrmData.blinkTargets[i];
        bt.mesh.morphTargetInfluences[bt.idx] = blinkVal * (bt.weight || 1.0);
      }
    }

    // Animation Deltas relative to Rest Pose
    let lLegX = 0, rLegX = 0, lLegZ = 0, rLegZ = 0;
    let lKneeX = 0, rKneeX = 0;
    let lFootX = 0, rFootX = 0, lToesX = 0, rToesX = 0;
    let lShoulderZ = 0, rShoulderZ = 0;
    let lArmX = 0, lArmZ = sL * 1.18, lElbowX = 0.20 * armF;
    let rArmX = 0, rArmZ = sR * 1.18, rElbowX = 0.20 * armF;
    let lHandZ = 0, rHandZ = 0;
    let spineX = 0, spineY = 0, chestX = 0, upperChestX = 0, neckX = 0, headX = 0, headY = 0;
    let hipsY = vrmData.baseHipsY, hipsX = vrmData.baseHipsX || 0, hipsYaw = 0, hipsRoll = 0;

    if (!state.grounded) {
      // 2. EXPRESSIVE JUMP & FALL POSE
      const rising = (state.velY || 0) > 0;
      if (rising) {
        lLegX = legF * 0.62;
        lKneeX = kneeB * 1.05;
        lFootX = ankUp * -0.25;
        rLegX = legF * -0.18;
        rKneeX = kneeB * 0.42;
        rFootX = ankUp * -0.30;
        lArmZ = sL * 0.68;
        rArmZ = sR * 0.68;
        lArmX = armF * 0.35;
        rArmX = armF * -0.22;
        lElbowX = armF * 0.55;
        rElbowX = armF * 0.55;
        spineX = spF * 0.05;
        headX = spF * -0.05;
      } else {
        lLegX = legF * 0.22;
        lKneeX = kneeB * 0.42;
        lFootX = ankUp * 0.15;
        rLegX = legF * 0.10;
        rKneeX = kneeB * 0.32;
        rFootX = ankUp * 0.10;
        lArmZ = sL * 0.55;
        rArmZ = sR * 0.55;
        lElbowX = armF * 0.35;
        rElbowX = armF * 0.35;
        spineX = spF * 0.04;
      }
    } else if (state.isMoving) {
      // 3. SMOOTH ANALOG WALK -> REALISTIC RUN WITH GROUNDED ANKLE/TOE ROLL
      const wp = state.walkPhase || 0;
      const mag = Math.max(0.2, Math.min(1.0, state.moveMag !== undefined ? state.moveMag : 1.0));
      const isRun = state.isDashing || mag > 0.58;
      const runMix = state.isDashing ? 1.25 : Math.max(0, Math.min(1, (mag - 0.35) / 0.55));

      const s = Math.sin(wp);
      const c = Math.cos(wp);
      const s2 = Math.sin(wp * 2);

      // Stride & cadence scale smoothly from relaxed walk to athletic run
      const stride = 0.34 + runMix * 0.30;
      const kneeMax = 0.48 + runMix * 0.52;

      // Grounded pelvis bob: drops slightly on double-support so feet stay planted, never floating!
      hipsY = vrmData.baseHipsY - (0.015 + runMix * 0.025) + Math.abs(c) * (0.016 + runMix * 0.018);
      hipsX = (vrmData.baseHipsX || 0) + s * (0.016 - runMix * 0.005);
      hipsYaw = s * (0.055 + runMix * 0.035);
      hipsRoll = -s * 0.025;

      // Thigh swing (hip flexion/extension)
      lLegX = legF * s * stride;
      rLegX = legF * -s * stride;

      // Knee bends BACKWARD smoothly during swing recovery (when thigh moves forward from behind)
      // Stance leg stays softly cushioned (0.06..0.14) without snapping straight
      const lSwing = Math.max(0, -s * 0.55 + c * 0.45);
      const rSwing = Math.max(0, s * 0.55 - c * 0.45);
      lKneeX = kneeB * (0.06 + lSwing * kneeMax);
      rKneeX = kneeB * (0.06 + rSwing * kneeMax);

      // Ankle & Toe articulation: heel strike (+ankUp) -> flat -> push off (-ankUp)
      lFootX = ankUp * (s * 0.18 - lSwing * 0.24);
      rFootX = ankUp * (-s * 0.18 - rSwing * 0.24);
      lToesX = ankUp * (Math.max(0, -s) * 0.32);
      rToesX = ankUp * (Math.max(0, s) * 0.32);

      // Upright walk -> slight forward lean when running, with natural counter-twist
      spineX = spF * (0.015 + runMix * 0.075);
      spineY = -s * (0.055 + runMix * 0.045);
      chestX = spF * (0.01 + runMix * 0.03 + s2 * 0.012);
      upperChestX = spF * (s2 * 0.01);

      // Natural arm swing opposite to legs + elbow pump (with dedicated Sword-in-Hand Combat Run!)
      const armSwing = 0.28 + runMix * 0.30;
      lArmZ = sL * (1.20 - runMix * 0.06);
      lArmX = armF * -s * armSwing;
      lElbowX = armF * (0.24 + runMix * 0.34 + Math.max(0, -s) * (0.18 + runMix * 0.28));
      lShoulderZ = sL * (-0.03 * s);

      if (state.swordDrawn) {
        // Hold sword angled cleanly back & outward while running, with subtle stride bounce
        rArmZ = sR * (0.94 - runMix * 0.08);
        rArmX = armF * (-0.36 - runMix * 0.14 + s * 0.14);
        rElbowX = armF * (0.42 + runMix * 0.18 + Math.abs(c) * 0.08);
        rShoulderZ = sR * 0.04;
      } else {
        rArmZ = sR * (1.20 - runMix * 0.06);
        rArmX = armF * s * armSwing;
        rElbowX = armF * (0.24 + runMix * 0.34 + Math.max(0, s) * (0.18 + runMix * 0.28));
        rShoulderZ = sR * (0.03 * s);
      }
      headX = spF * (-0.01 - runMix * 0.04);
    } else {
      // 4. NATURAL LIVING IDLE (Breathing, Relaxed Arms, Subtle Weight Shift & Look-Around)
      const breath = Math.sin(t * 2.0);
      const breath2 = Math.sin(t * 2.0 - 0.5);
      const sway = Math.sin(t * 0.85);
      const look = Math.sin(t * 0.55);

      // Subtle weight shift onto one leg
      hipsY = vrmData.baseHipsY - 0.01 + breath * 0.004;
      hipsX = (vrmData.baseHipsX || 0) + sway * 0.014;
      hipsRoll = sway * 0.022;
      hipsYaw = sway * 0.03;

      // Natural relaxed stance (feet slightly apart, subtle knee softness)
      lLegZ = 0.025;
      rLegZ = -0.025;
      lLegX = legF * (0.02 + sway * 0.02);
      rLegX = legF * (-0.02 - sway * 0.02);
      lKneeX = kneeB * Math.max(0.03, 0.05 + sway * 0.04);
      rKneeX = kneeB * Math.max(0.03, 0.05 - sway * 0.04);

      // Chest & shoulders rise gently with breathing
      spineX = spF * (-0.015 + breath * 0.014);
      chestX = spF * (breath2 * 0.022);
      upperChestX = spF * (breath2 * 0.018);
      lShoulderZ = sL * (-0.02 + breath * 0.025);
      rShoulderZ = sR * (-0.02 + breath * 0.025);

      // Relaxed arms with gentle forearm & wrist sway (never frozen!)
      lArmZ = sL * (1.20 + breath2 * 0.03);
      rArmZ = sR * (1.20 + breath2 * 0.03);
      lArmX = armF * (0.04 + sway * 0.035);
      rArmX = armF * (0.04 - sway * 0.035);
      lElbowX = armF * (0.24 + breath2 * 0.04);
      rElbowX = armF * (0.24 + breath2 * 0.04);
      lHandZ = sL * (0.06 + Math.sin(t * 1.4) * 0.04);
      rHandZ = sR * (0.06 - Math.sin(t * 1.4) * 0.04);

      neckX = spF * (-breath * 0.01);
      headY = look * 0.08;
      headX = spF * (Math.sin(t * 0.7) * 0.025);
    }

    // 5. DRAW SWORD FROM BACK ANIMATION & ATTACK SWING
    if (state.drawTimer > 0) {
      const dp = Math.sin((1 - state.drawTimer / 0.22) * Math.PI);
      rArmZ = sR * (0.42 + dp * 0.35);
      rArmX = armF * (-1.15 + dp * 1.45);
      rElbowX = armF * (1.35 - dp * 0.65);
      spineY = 0.16 * (1 - dp);
    } else if (state.swingTimer > 0) {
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
      b.hips.position.x = lerpVal(b.hips.position.x, hipsX, blend);
      applyRot('hips', 0, hipsYaw, hipsRoll);
    }
    applyRot('spine', spineX, spineY, 0);
    applyRot('chest', chestX, 0, 0);
    applyRot('upperChest', upperChestX, 0, 0);
    applyRot('neck', neckX, 0, 0);
    applyRot('head', headX, headY, 0);

    applyRot('leftShoulder', 0, 0, lShoulderZ);
    applyRot('rightShoulder', 0, 0, rShoulderZ);
    applyRot('leftUpperArm', lArmX, 0, lArmZ);
    applyRot('rightUpperArm', rArmX, 0, rArmZ);
    applyRot('leftLowerArm', lElbowX, 0, 0);
    applyRot('rightLowerArm', rElbowX, 0, 0);
    applyRot('leftHand', 0, 0, lHandZ);
    applyRot('rightHand', 0, 0, rHandZ);

    applyRot('leftUpperLeg', lLegX, 0, lLegZ);
    applyRot('rightUpperLeg', rLegX, 0, rLegZ);
    applyRot('leftLowerLeg', lKneeX, 0, 0);
    applyRot('rightLowerLeg', rKneeX, 0, 0);
    applyRot('leftFoot', lFootX, 0, 0);
    applyRot('rightFoot', rFootX, 0, 0);
    applyRot('leftToes', lToesX, 0, 0);
    applyRot('rightToes', rToesX, 0, 0);

    // Right-hand finger fist grip around sword hilt when drawn
    const grip = state.swordDrawn ? 1.0 : 0.0;
    const fingerCurl = grip * 1.15 * sR;
    const thumbCurl = grip * 0.65 * sR;
    applyRot('rightIndexProximal', 0, 0, fingerCurl);
    applyRot('rightIndexIntermediate', 0, 0, fingerCurl * 0.9);
    applyRot('rightMiddleProximal', 0, 0, fingerCurl);
    applyRot('rightMiddleIntermediate', 0, 0, fingerCurl * 0.9);
    applyRot('rightRingProximal', 0, 0, fingerCurl);
    applyRot('rightRingIntermediate', 0, 0, fingerCurl * 0.9);
    applyRot('rightLittleProximal', 0, 0, fingerCurl);
    applyRot('rightLittleIntermediate', 0, 0, fingerCurl * 0.9);
    applyRot('rightThumbProximal', 0, thumbCurl, 0);
    applyRot('rightThumbIntermediate', 0, thumbCurl * 0.8, 0);
  }

  function sanitizeModelTextures(root, maxDim) {
    if (!root) return 0;
    let tris = 0;
    const seenTex = {};
    root.traverse(function (obj) {
      if (!obj.isMesh) return;
      if (obj.geometry) {
        const g = obj.geometry;
        tris += g.index ? (g.index.count / 3) : (g.attributes.position ? g.attributes.position.count / 3 : 0);
      }
      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (m) {
        if (!m) return;
        ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].forEach(function (k) {
          const tex = m[k];
          if (!tex || !tex.image || seenTex[tex.uuid]) return;
          seenTex[tex.uuid] = true;
          const img = tex.image;
          const w = img.width || img.videoWidth || 0;
          const h = img.height || img.videoHeight || 0;
          if (w > maxDim || h > maxDim) {
            try {
              const ratio = Math.min(maxDim / w, maxDim / h);
              const cw = Math.max(64, Math.round(w * ratio));
              const ch = Math.max(64, Math.round(h * ratio));
              const c = document.createElement('canvas');
              c.width = cw;
              c.height = ch;
              c.getContext('2d').drawImage(img, 0, 0, cw, ch);
              if (img.close) try { img.close(); } catch (e2) {}
              tex.image = c;
              tex.needsUpdate = true;
            } catch (e) {}
          }
        });
      });
    });
    return tris;
  }

  function buildFallbackCrimsonSword() {
    const g = new THREE.Group();
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xffccd5,
      emissive: 0xdc143c,
      emissiveIntensity: 1.1,
      metalness: 0.75,
      roughness: 0.22
    });
    const hiltMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.4 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.05, 0.015), bladeMat);
    blade.position.y = 0.68;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.06), hiltMat);
    guard.position.y = 0.14;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.22, 8), hiltMat);
    grip.position.y = 0.02;
    g.add(blade, guard, grip);
    g.userData.glowMats = [bladeMat];
    return g;
  }

  function applyCrimsonGlowToSword(swordGroup) {
    const glowMats = [];
    swordGroup.traverse(function (obj) {
      if (!obj.isMesh || !obj.material) return;
      const m = obj.material.clone();
      m.emissive = new THREE.Color(0xdc143c);
      m.emissiveIntensity = 0.95;
      if (m.metalness !== undefined) m.metalness = Math.min(0.65, m.metalness);
      m.needsUpdate = true;
      obj.material = m;
      glowMats.push(m);
    });
    swordGroup.userData.glowMats = glowMats;
    return swordGroup;
  }

  function attachSwordMounts(vrmData, swordTemplate) {
    if (!vrmData || !vrmData.bones || !swordTemplate) return;
    const b = vrmData.bones;
    const backBone = b.upperChest || b.chest || b.spine;
    const handBone = b.rightHand;
    if (!backBone || !handBone) return;

    if (vrmData.backSwordMount && vrmData.backSwordMount.parent) {
      vrmData.backSwordMount.parent.remove(vrmData.backSwordMount);
    }
    if (vrmData.handSwordMount && vrmData.handSwordMount.parent) {
      vrmData.handSwordMount.parent.remove(vrmData.handSwordMount);
    }

    // Back Mount: cleanly behind the back (negative Z) so it never clips into torso
    const backMount = new THREE.Group();
    backMount.position.set(0.05, 0.12, -0.22 * (vrmData.spineForwardSign || 1));
    backMount.rotation.set(0.08, 0.0, 2.55);
    const backSword = applyCrimsonGlowToSword(swordTemplate.clone());
    backMount.add(backSword);
    backBone.add(backMount);

    // Hand Mount: gripped in right hand
    const handMount = new THREE.Group();
    handMount.position.set(0.0, -0.02, 0.03);
    handMount.rotation.set(Math.PI * 0.5, 0.0, 0.0);
    const handSword = applyCrimsonGlowToSword(swordTemplate.clone());
    const crimsonLight = new THREE.PointLight(0xdc143c, 1.35, 4.5);
    crimsonLight.position.set(0, 0.65, 0);
    handSword.add(crimsonLight);
    handMount.add(handSword);
    handMount.visible = false;
    handBone.add(handMount);

    vrmData.backSwordMount = backMount;
    vrmData.handSwordMount = handMount;
    vrmData.backSwordGlows = backSword.userData.glowMats || [];
    vrmData.handSwordGlows = handSword.userData.glowMats || [];
    vrmData.crimsonLight = crimsonLight;
  }

  G.CustomCharLoader = {
    mixers: [],
    pendingLoads: [],
    queuedJobs: [],
    swordTemplate: null,
    swordActiveTimer: 0,
    swordDrawTimer: 0,

    loadSwordAsset: function () {
      const self = this;
      if (this.swordLoadPromise) return this.swordLoadPromise;
      const cfg = G.CUSTOM_CHARACTERS.sword || {};
      this.swordLoadPromise = new Promise(function (resolve) {
        if (!cfg.modelUrl || typeof THREE.GLTFLoader === 'undefined') {
          self.swordTemplate = buildFallbackCrimsonSword();
          resolve(self.swordTemplate);
          return;
        }
        let settled = false;
        const done = function () { if (!settled) { settled = true; resolve(self.swordTemplate); } };
        setTimeout(function () {
          if (!self.swordTemplate) self.swordTemplate = buildFallbackCrimsonSword();
          done();
        }, 6000);

        const loader = new THREE.GLTFLoader();
        loader.load(
          cfg.modelUrl,
          function (gltf) {
            try {
              const root = gltf.scene;
              const sTris = sanitizeModelTextures(root, 256);
              if (sTris > 25000) {
                root.traverse(function (c) {
                  if (c.geometry) c.geometry.dispose();
                  if (c.material) {
                    const ms = Array.isArray(c.material) ? c.material : [c.material];
                    ms.forEach(function (m) { if (m && m.dispose) m.dispose(); });
                  }
                });
                self.swordTemplate = buildFallbackCrimsonSword();
                if (G.AssetTracker) G.AssetTracker.finish(cfg.modelUrl || 'sword.glb');
                done();
                return;
              }
              root.updateMatrixWorld(true);
              const box = new THREE.Box3().setFromObject(root);
              const size = new THREE.Vector3();
              const center = new THREE.Vector3();
              box.getSize(size);
              box.getCenter(center);

              const maxDim = Math.max(0.1, size.x, size.y, size.z);
              const s = (0.95 / maxDim) * (cfg.scale || 1.0);
              const wrapper = new THREE.Group();
              root.scale.setScalar(s);
              root.position.set(-center.x * s, -box.min.y * s, -center.z * s);
              wrapper.add(root);
              self.swordTemplate = wrapper;
              if (G.PlayerEntity && G.PlayerEntity.rig && G.PlayerEntity.rig.vrmData) {
                attachSwordMounts(G.PlayerEntity.rig.vrmData, self.swordTemplate);
              }
            } catch (e) {
              self.swordTemplate = buildFallbackCrimsonSword();
            }
            if (G.AssetTracker) G.AssetTracker.finish(cfg.modelUrl || 'sword.glb');
            done();
          },
          function (xhr) {
            if (G.AssetTracker && xhr) G.AssetTracker.update(cfg.modelUrl || 'sword.glb', xhr.loaded || 0, xhr.total || 0);
          },
          function () {
            if (G.AssetTracker) G.AssetTracker.finish(cfg.modelUrl || 'sword.glb');
            self.swordTemplate = buildFallbackCrimsonSword();
            done();
          }
        );
      });
      this.pendingLoads.push(this.swordLoadPromise);
      return this.swordLoadPromise;
    },

    triggerSwordDraw: function () {
      if (this.swordActiveTimer <= 0) {
        this.swordDrawTimer = 0.22;
      }
      this.swordActiveTimer = 4.5;
    },

    waitForAll: function () {
      const self = this;
      let chain = Promise.resolve();
      this.queuedJobs.forEach(function (job) {
        chain = chain.then(function () {
          return new Promise(function (res) {
            requestAnimationFrame(function () { job().then(res); });
          });
        });
      });
      return chain.then(function () {
        return new Promise(function (res) {
          requestAnimationFrame(function () { self.loadSwordAsset().then(res); });
        });
      });
    },

    buildSlot: function (slotKey, scene) {
      const cfg = G.CUSTOM_CHARACTERS[slotKey] || {};
      const fallbackColor = slotKey === 'hero' ? 0x38bdf8 : 0xf472b6;
      const scale = cfg.scale || 1.0;

      if (cfg.modelUrl && typeof THREE.GLTFLoader !== 'undefined') {
        const container = new THREE.Group();
        const rig = { root: container, mixer: null, vrmData: null };
        const placeholder = createEmptySlotPlaceholder(fallbackColor);
        container.add(placeholder.root);

        const selfLoader = this;
        const startVrmLoad = function () {
          return new Promise(function (resolveLoad) {
            const loader = new THREE.GLTFLoader();
          let settled = false;
          const doneLoad = function () { if (!settled) { settled = true; resolveLoad(); } };
          setTimeout(doneLoad, 6000);
          loader.load(
            cfg.modelUrl,
            function (gltf) {
              container.remove(placeholder.root);
            const model = gltf.scene;
            sanitizeModelTextures(model, 512);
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
              if (slotKey === 'hero' && selfLoader.swordTemplate) {
                attachSwordMounts(rig.vrmData, selfLoader.swordTemplate);
              }
            }
            if (G.AssetTracker) G.AssetTracker.finish(cfg.modelUrl);
            doneLoad();
          },
          function (xhr) {
            if (G.AssetTracker && xhr) G.AssetTracker.update(cfg.modelUrl, xhr.loaded || 0, xhr.total || 0);
          },
          function () {
            if (G.AssetTracker) G.AssetTracker.finish(cfg.modelUrl);
            doneLoad();
          }
        );
          });
        };
        this.queuedJobs.push(startVrmLoad);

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
        const moveMag = Math.min(1, Math.hypot(move.x, move.y));
        const isMoving = moveMag > 0.05;
        const isDashing = G.Combat && G.Combat.dashTimer > 0;
        if (this.swordDrawTimer > 0) this.swordDrawTimer = Math.max(0, this.swordDrawTimer - dt);
        if (this.swordActiveTimer > 0) this.swordActiveTimer = Math.max(0, this.swordActiveTimer - dt);
        const drawn = this.swordActiveTimer > 0 && this.swordDrawTimer <= 0.08;
        const vd = pe.rig.vrmData;
        if (vd.backSwordMount && vd.handSwordMount) {
          vd.backSwordMount.visible = !drawn;
          vd.handSwordMount.visible = drawn;
          const pulse = 1.25 + Math.sin(t * 7.0) * 0.35;
          if (vd.handSwordGlows) {
            for (let gi = 0; gi < vd.handSwordGlows.length; gi++) {
              vd.handSwordGlows[gi].emissiveIntensity = pulse;
            }
          }
          if (vd.backSwordGlows) {
            for (let gi = 0; gi < vd.backSwordGlows.length; gi++) {
              vd.backSwordGlows[gi].emissiveIntensity = 0.40;
            }
          }
          if (vd.crimsonLight) {
            vd.crimsonLight.intensity = drawn ? (1.2 + Math.sin(t * 8.0) * 0.35) : 0;
          }
        }
        animateVrmRig(vd, {
          dt: dt,
          timeSec: t,
          isMoving: isMoving,
          moveMag: moveMag,
          isDashing: isDashing,
          walkPhase: pe.walkPhase,
          swordDrawn: drawn,
          drawTimer: this.swordDrawTimer,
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
          moveMag: c.moveMag || 0.52,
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
