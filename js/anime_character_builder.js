(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  let toonGradientMap = null;
  const irisTexCache = {};

  function getToonGradient() {
    if (toonGradientMap) return toonGradientMap;
    const colors = new Uint8Array([
      75, 75, 92, 255,
      145, 145, 165, 255,
      215, 215, 230, 255,
      255, 255, 255, 255
    ]);
    toonGradientMap = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
    toonGradientMap.minFilter = THREE.NearestFilter;
    toonGradientMap.magFilter = THREE.NearestFilter;
    toonGradientMap.needsUpdate = true;
    return toonGradientMap;
  }

  function getAnimeIrisTexture(hexColor) {
    const key = String(hexColor || '#38bdf8');
    if (irisTexCache[key]) return irisTexCache[key];

    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const cx = 64, cy = 64, r = 60;

    const baseCol = new THREE.Color(key);
    const darkCol = baseCol.clone().multiplyScalar(0.32).getStyle();
    const midCol = baseCol.getStyle();
    const brightCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.58).getStyle();

    // Outer limbal ring & vertical anime iris gradient
    const grad = ctx.createLinearGradient(0, 8, 0, 120);
    grad.addColorStop(0, darkCol);
    grad.addColorStop(0.45, midCol);
    grad.addColorStop(0.85, brightCol);
    grad.addColorStop(1, midCol);

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle iris radial fibers
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20);
      ctx.lineTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
      ctx.stroke();
    }

    // Dark limbal border
    ctx.beginPath();
    ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
    ctx.strokeStyle = '#090d1a';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Deep pupil
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 20, 24, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#060913';
    ctx.fill();

    // Lower luminous crescent
    ctx.beginPath();
    ctx.arc(cx, cy + 16, 30, 0.2, Math.PI - 0.2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Primary & secondary anime catchlights
    ctx.beginPath();
    ctx.ellipse(cx - 20, cy - 20, 12, 10, -0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx + 20, cy + 16, 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    irisTexCache[key] = tex;
    return tex;
  }

  function animeMat(color, opts) {
    const o = opts || {};
    return new THREE.MeshStandardMaterial({
      color: color,
      roughness: o.roughness !== undefined ? o.roughness : 0.72,
      metalness: o.metalness !== undefined ? o.metalness : 0.05,
      emissive: o.emissive || 0x000000,
      emissiveIntensity: o.emissiveIntensity || 0,
      envMapIntensity: o.envMapIntensity !== undefined ? o.envMapIntensity : 0.32,
      side: o.side || THREE.FrontSide
    });
  }

  function addOutline(mesh, thickness, colorHex) {
    if (!mesh || !mesh.geometry) return;
    const outlineMat = new THREE.MeshBasicMaterial({
      color: colorHex || 0x0f172a,
      side: THREE.BackSide
    });
    const outline = new THREE.Mesh(mesh.geometry, outlineMat);
    outline.scale.setScalar(1 + (thickness || 0.022));
    mesh.add(outline);
  }

  // Smooth revolved organic limb/torso geometry helper
  function createLatheProfile(points, segments, scaleX, scaleZ) {
    const pts = points.map(function (p) {
      return new THREE.Vector2(Math.max(0.001, p[0]), p[1]);
    });
    const geo = new THREE.LatheGeometry(pts, segments || 24);
    if (scaleX || scaleZ) {
      geo.scale(scaleX || 1, 1, scaleZ || 1);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createSculptedAnimeHead(skinColor) {
    const geo = new THREE.SphereGeometry(0.155, 32, 24);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);

      // Soft oval anime face with delicate tapered chin & cheeks
      if (y < 0) {
        const t = Math.min(1, -y / 0.155);
        x *= 1 - t * 0.44;
        z *= 1 - t * 0.28;
        if (z > 0.02) z += t * 0.028;
      }
      // Subtle cheek fullness
      if (y < 0.01 && y > -0.08 && z > 0.04) {
        z += 0.012 * (1 - Math.abs(x) / 0.14);
      }
      if (z < 0) z *= 0.94;
      pos.setXYZ(i, x, y * 1.06, z);
    }
    geo.computeVertexNormals();
    const head = new THREE.Mesh(geo, animeMat(skinColor || 0xfde2cc, { roughness: 0.62 }));
    head.castShadow = true;
    addOutline(head, 0.02, 0x1e1b2e);

    // Delicate Anime Ears
    const earGeo = new THREE.SphereGeometry(0.028, 12, 10);
    earGeo.scale(0.45, 1.15, 0.65);
    [-1, 1].forEach(function (side) {
      const ear = new THREE.Mesh(earGeo, animeMat(skinColor || 0xfde2cc, { roughness: 0.65 }));
      ear.position.set(side * 0.145, -0.015, -0.01);
      ear.rotation.z = side * -0.18;
      head.add(ear);
    });

    return head;
  }

  function createArticulatedAnimeEye(side, eyeColorHex, skinColor) {
    const eyeGroup = new THREE.Group();
    const xSign = side === 'left' ? -1 : 1;

    // 1. Curved Sclera
    const scleraGeo = new THREE.SphereGeometry(0.036, 18, 14);
    scleraGeo.scale(0.96, 1.16, 0.42);
    const sclera = new THREE.Mesh(scleraGeo, new THREE.MeshBasicMaterial({ color: 0xfefefe }));
    eyeGroup.add(sclera);

    // 2. High-detail textured Iris
    const irisGeo = new THREE.CircleGeometry(0.026, 24);
    irisGeo.scale(0.86, 1.14, 1);
    const irisMat = new THREE.MeshBasicMaterial({
      map: getAnimeIrisTexture(eyeColorHex),
      transparent: true
    });
    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.z = 0.0155;
    eyeGroup.add(iris);

    // 3. Articulated Upper Eyelid Pivot + Curved Lash Line + Wing Lashes
    const upperLidPivot = new THREE.Group();
    upperLidPivot.position.set(0, 0.002, 0.001);

    const lidCapGeo = new THREE.SphereGeometry(0.039, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
    lidCapGeo.scale(0.98, 1.18, 0.48);
    const lidMat = animeMat(skinColor || 0xfde2cc, { roughness: 0.62, side: THREE.DoubleSide });
    const upperLidMesh = new THREE.Mesh(lidCapGeo, lidMat);
    upperLidPivot.add(upperLidMesh);

    // Upper curved eyelash arch
    const lashMat = new THREE.MeshBasicMaterial({ color: 0x090d1a });
    const upperLashGeo = new THREE.TorusGeometry(0.036, 0.0045, 8, 18, Math.PI * 0.88);
    const upperLash = new THREE.Mesh(upperLashGeo, lashMat);
    upperLash.rotation.z = Math.PI * 0.06;
    upperLash.position.set(0, 0.003, 0.017);
    upperLidPivot.add(upperLash);

    // Outer winged eyelashes (3 delicate lash tips)
    for (let l = 0; l < 3; l++) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.003, 0.018 - l * 0.003, 5), lashMat);
      tip.position.set(xSign * (0.032 + l * 0.003), 0.015 - l * 0.008, 0.016);
      tip.rotation.z = xSign * (-0.75 - l * 0.22);
      upperLidPivot.add(tip);
    }

    // Open pose: tilted back so iris is fully visible
    upperLidPivot.rotation.x = -0.88;
    eyeGroup.add(upperLidPivot);

    // 4. Articulated Lower Eyelid Pivot + Delicate Lower Lash Line
    const lowerLidPivot = new THREE.Group();
    lowerLidPivot.position.set(0, -0.002, 0.001);

    const lowerCapGeo = new THREE.SphereGeometry(0.0385, 16, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48);
    lowerCapGeo.scale(0.98, 1.16, 0.48);
    const lowerLidMesh = new THREE.Mesh(lowerCapGeo, lidMat);
    lowerLidPivot.add(lowerLidMesh);

    const lowerLashGeo = new THREE.TorusGeometry(0.034, 0.0022, 6, 14, Math.PI * 0.65);
    const lowerLash = new THREE.Mesh(lowerLashGeo, lashMat);
    lowerLash.rotation.z = Math.PI * 1.175;
    lowerLash.position.set(0, -0.003, 0.017);
    lowerLidPivot.add(lowerLash);

    lowerLidPivot.rotation.x = 0.72;
    eyeGroup.add(lowerLidPivot);

    // 5. Articulated Eyebrow
    const browPivot = new THREE.Group();
    const browGeo = new THREE.TorusGeometry(0.042, 0.0032, 6, 12, Math.PI * 0.52);
    const brow = new THREE.Mesh(browGeo, new THREE.MeshBasicMaterial({ color: 0x1e293b }));
    brow.rotation.z = Math.PI * 0.24;
    browPivot.add(brow);
    browPivot.position.set(0, 0.044, 0.015);
    browPivot.rotation.z = xSign * -0.10;
    eyeGroup.add(browPivot);

    eyeGroup.position.set(xSign * 0.056, 0.006, 0.132);
    eyeGroup.rotation.y = xSign * 0.22;

    return {
      group: eyeGroup,
      upperLid: upperLidPivot,
      lowerLid: lowerLidPivot,
      brow: browPivot
    };
  }

  function createFaceDetails(head, eyeColorHex, skinColor, isEnemy) {
    const leftEye = createArticulatedAnimeEye('left', eyeColorHex, skinColor);
    const rightEye = createArticulatedAnimeEye('right', eyeColorHex, skinColor);
    head.add(leftEye.group, rightEye.group);

    // Subtle sculpted anime nose
    const noseGeo = new THREE.ConeGeometry(0.007, 0.022, 6);
    const nose = new THREE.Mesh(noseGeo, animeMat(skinColor || 0xfde2cc, { roughness: 0.65 }));
    nose.rotation.x = Math.PI * 0.38;
    nose.position.set(0, -0.026, 0.148);
    head.add(nose);

    // Articulated Mouth (Upper Lip, Lower Lip, Inner Mouth)
    const mouthPivot = new THREE.Group();
    mouthPivot.position.set(0, -0.068, 0.132);

    const lipMat = new THREE.MeshBasicMaterial({ color: isEnemy ? 0x7f1d1d : 0xd96b78 });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0x7f1d1d });

    const upperLip = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.003, 6, 12, Math.PI * 0.72), lipMat);
    upperLip.rotation.z = isEnemy ? Math.PI * 0.14 : Math.PI * 1.14;
    mouthPivot.add(upperLip);

    const lowerLip = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0028, 6, 10, Math.PI * 0.55), lipMat);
    lowerLip.rotation.z = Math.PI * 1.225;
    lowerLip.position.set(0, -0.005, -0.001);
    mouthPivot.add(lowerLip);

    const innerMouth = new THREE.Mesh(new THREE.CircleGeometry(0.009, 10), innerMat);
    innerMouth.scale.set(1.2, 0.5, 1);
    innerMouth.position.set(0, -0.003, -0.002);
    mouthPivot.add(innerMouth);

    head.add(mouthPivot);

    if (!isEnemy) {
      const blushMat = new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.28 });
      const bGeo = new THREE.CircleGeometry(0.018, 12);
      bGeo.scale(1.5, 0.6, 1);
      const bL = new THREE.Mesh(bGeo, blushMat);
      bL.position.set(-0.082, -0.032, 0.128);
      bL.rotation.y = -0.38;
      const bR = new THREE.Mesh(bGeo, blushMat);
      bR.position.set(0.082, -0.032, 0.128);
      bR.rotation.y = 0.38;
      head.add(bL, bR);
    }

    return {
      leftEye: leftEye,
      rightEye: rightEye,
      mouthPivot: mouthPivot
    };
  }

  function createAnimeHair(style, hairColorHex) {
    const hairGroup = new THREE.Group();
    const hairMat = animeMat(hairColorHex || 0x1e293b, { roughness: 0.42, metalness: 0.08 });

    // Smooth Hair Crown Cap
    const capGeo = new THREE.SphereGeometry(0.168, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.66);
    capGeo.scale(1.02, 1.07, 1.02);
    const cap = new THREE.Mesh(capGeo, hairMat);
    cap.position.set(0, 0.015, -0.01);
    cap.rotation.x = -0.16;
    addOutline(cap, 0.018, 0x090d16);
    hairGroup.add(cap);

    // Layered Curved Front Bangs
    const bangCount = style === 'noble' ? 6 : 8;
    for (let i = 0; i < bangCount; i++) {
      const t = (i / (bangCount - 1)) - 0.5;
      const lockGeo = createLatheProfile([[0.002, 0], [0.026, 0.05], [0.034, 0.11], [0.018, 0.16]], 10, 1.0, 0.45);
      const lock = new THREE.Mesh(lockGeo, hairMat);
      lock.position.set(t * 0.19, 0.065, 0.135 - Math.abs(t) * 0.065);
      lock.rotation.x = Math.PI + 0.22;
      lock.rotation.z = -t * 0.42;
      hairGroup.add(lock);
    }

    // Long Framing Side Locks
    [-1, 1].forEach(function (side) {
      const sideGeo = createLatheProfile([[0.002, 0], [0.024, 0.08], [0.032, 0.18], [0.022, 0.26]], 10, 0.85, 0.55);
      const sideLock = new THREE.Mesh(sideGeo, hairMat);
      sideLock.position.set(side * 0.145, -0.01, 0.075);
      sideLock.rotation.x = Math.PI + 0.08;
      sideLock.rotation.z = side * -0.12;
      hairGroup.add(sideLock);
    });

    // Articulated Flowing Back Hair Pivot
    const hairPivot = new THREE.Group();
    hairPivot.position.set(0, 0.02, -0.13);

    if (style === 'ponytail') {
      const tailGeo = createLatheProfile([[0.004, 0], [0.055, 0.15], [0.075, 0.34], [0.032, 0.48]], 14, 1.0, 0.78);
      const tail = new THREE.Mesh(tailGeo, hairMat);
      tail.rotation.x = Math.PI * 0.88;
      tail.position.set(0, -0.02, -0.06);
      addOutline(tail, 0.02, 0x090d16);
      hairPivot.add(tail);
    } else if (style === 'twintails') {
      [-1, 1].forEach(function (side) {
        const tGeo = createLatheProfile([[0.004, 0], [0.044, 0.14], [0.058, 0.32], [0.026, 0.46]], 12, 1.0, 0.82);
        const tw = new THREE.Mesh(tGeo, hairMat);
        tw.position.set(side * 0.17, -0.02, 0.02);
        tw.rotation.x = Math.PI * 0.92;
        tw.rotation.z = side * 0.25;
        addOutline(tw, 0.02, 0x090d16);
        hairPivot.add(tw);
      });
    } else {
      // Flowing long anime back hair
      const backGeo = createLatheProfile([[0.01, 0], [0.11, 0.12], [0.15, 0.30], [0.11, 0.44]], 16, 1.15, 0.45);
      const backHair = new THREE.Mesh(backGeo, hairMat);
      backHair.rotation.x = Math.PI * 0.94;
      backHair.position.set(0, -0.02, -0.01);
      addOutline(backHair, 0.018, 0x090d16);
      hairPivot.add(backHair);
    }

    hairGroup.add(hairPivot);
    return { hairGroup: hairGroup, hairPivot: hairPivot };
  }

  function createWeaponMesh(weaponDef, level) {
    const group = new THREE.Group();
    const lvl = level || 1;
    const glowIntensity = 0.28 + Math.min(1.3, lvl * 0.14);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: weaponDef.color,
      emissive: weaponDef.color,
      emissiveIntensity: glowIntensity,
      metalness: 0.72,
      roughness: 0.18
    });
    const hiltMat = animeMat(0x1e293b, { metalness: 0.4, roughness: 0.4 });
    const goldMat = animeMat(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 0.2, metalness: 0.75, roughness: 0.25 });

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.26, 10), hiltMat);
    group.add(handle);

    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.024, 12), goldMat);
    guard.position.y = 0.14;
    group.add(guard);

    if (weaponDef.type === 'greatsword') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.12, 0.025), bladeMat);
      blade.position.y = 0.72;
      addOutline(blade, 0.03, 0x090d16);
      group.add(blade);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.22, 4), bladeMat);
      tip.position.y = 1.38;
      tip.rotation.y = Math.PI / 4;
      group.add(tip);
    } else if (weaponDef.type === 'staff') {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.38, 10), hiltMat);
      shaft.position.y = 0.56;
      group.add(shaft);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 1), bladeMat);
      orb.position.y = 1.32;
      group.add(orb);
    } else {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.98, 0.018), bladeMat);
      blade.position.y = 0.64;
      addOutline(blade, 0.025, 0x090d16);
      group.add(blade);
    }

    if (lvl >= 3) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: weaponDef.color,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 6, 16), ringMat);
      ring.position.y = 0.54;
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
    }

    return group;
  }

  G.CharacterBuilder = {
    getToonGradient: getToonGradient,

    animateBlink: function (rig, timeSec) {
      if (!rig || !rig.eyes) return;
      const cycle = timeSec % 4.0;
      let blinkT = 0;
      if (cycle > 3.82 && cycle < 3.98) {
        blinkT = Math.sin(((cycle - 3.82) / 0.16) * Math.PI);
      }
      const upperOpen = -0.88;
      const upperClosed = 0.08;
      const lowerOpen = 0.72;
      const lowerClosed = -0.06;

      const uRot = upperOpen + (upperClosed - upperOpen) * blinkT;
      const lRot = lowerOpen + (lowerClosed - lowerOpen) * blinkT;

      if (rig.eyes.leftEye && rig.eyes.leftEye.upperLid) {
        rig.eyes.leftEye.upperLid.rotation.x = uRot;
        rig.eyes.leftEye.lowerLid.rotation.x = lRot;
        rig.eyes.rightEye.upperLid.rotation.x = uRot;
        rig.eyes.rightEye.lowerLid.rotation.x = lRot;
      }

      // Subtle breathing on mouth & chest
      if (rig.eyes.mouthPivot) {
        rig.eyes.mouthPivot.scale.y = 1.0 + Math.sin(timeSec * 2.4) * 0.08;
      }
    },

    // Exact 1.70m (170 cm) High-Detail Sculpted Female Anime Character
    buildAnimeHero: function (appearance, weaponDef, weaponLevel) {
      const root = new THREE.Group();
      const bodyPivot = new THREE.Group();
      root.add(bodyPivot);

      const outfitMat = animeMat(appearance.outfitColor || '#2563eb', { roughness: 0.68 });
      const trimMat = animeMat(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 0.16, metalness: 0.65, roughness: 0.25 });
      const darkMat = animeMat(0x1e293b, { roughness: 0.72 });
      const capeMat = animeMat(appearance.capeColor || '#be123c', { roughness: 0.75, side: THREE.DoubleSide });
      const skinMat = animeMat(appearance.skinColor || '#fde2cc', { roughness: 0.62 });

      // 1. Sculpted Feminine Torso (Pelvis -> Cinched Waist -> Bust -> Shoulders -> Neck)
      // Height span: y = 0.84m to 1.40m
      const torsoGeo = createLatheProfile([
        [0.145, 0.00], // Hips base (y = 0.84)
        [0.155, 0.06], // Full hips (y = 0.90)
        [0.115, 0.13], // Lower waist (y = 0.97)
        [0.094, 0.19], // Cinched waist (y = 1.03)
        [0.125, 0.28], // Ribcage (y = 1.12)
        [0.142, 0.37], // Upper chest (y = 1.21)
        [0.132, 0.44], // Shoulders (y = 1.28)
        [0.048, 0.49], // Collarbase (y = 1.33)
        [0.042, 0.56]  // Neck top (y = 1.40)
      ], 28, 1.08, 0.78);
      const torso = new THREE.Mesh(torsoGeo, outfitMat);
      torso.position.y = 0.84;
      torso.castShadow = true;
      torso.receiveShadow = true;
      addOutline(torso, 0.02, 0x090d16);
      bodyPivot.add(torso);

      // Sculpted Bust Contour (blended smoothly into upper bodice)
      const bustGeo = new THREE.SphereGeometry(0.072, 18, 14);
      bustGeo.scale(1.0, 0.92, 0.95);
      [-1, 1].forEach(function (side) {
        const b = new THREE.Mesh(bustGeo, outfitMat);
        b.position.set(side * 0.062, 1.195, 0.088);
        b.castShadow = true;
        bodyPivot.add(b);
      });

      // Sculpted Rear / Glute Contour (anatomically balanced with hips)
      const gluteGeo = new THREE.SphereGeometry(0.086, 18, 14);
      gluteGeo.scale(0.95, 0.98, 0.95);
      [-1, 1].forEach(function (side) {
        const gl = new THREE.Mesh(gluteGeo, darkMat);
        gl.position.set(side * 0.068, 0.88, -0.068);
        gl.castShadow = true;
        bodyPivot.add(gl);
      });

      // Exposed Slender Neck (skin)
      const neckGeo = createLatheProfile([[0.044, 0], [0.041, 0.04], [0.043, 0.09]], 16);
      const neck = new THREE.Mesh(neckGeo, skinMat);
      neck.position.y = 1.33;
      bodyPivot.add(neck);

      // Cinched Waist Belt & Gem Buckle
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.018, 10, 24), darkMat);
      belt.rotation.x = Math.PI / 2;
      belt.scale.set(1.08, 0.82, 1);
      belt.position.y = 1.01;
      bodyPivot.add(belt);

      const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), trimMat);
      buckle.position.set(0, 1.01, 0.105);
      bodyPivot.add(buckle);

      // Pleated / Flared Anime Battle Skirt (with skirtPivot for movement sway)
      const skirtPivot = new THREE.Group();
      skirtPivot.position.y = 0.98;
      const skirtGeo = createLatheProfile([
        [0.24, -0.22],
        [0.19, -0.10],
        [0.115, 0.00]
      ], 24, 1.05, 0.92);
      const skirt = new THREE.Mesh(skirtGeo, outfitMat);
      skirt.castShadow = true;
      addOutline(skirt, 0.02, 0x090d16);
      skirtPivot.add(skirt);
      bodyPivot.add(skirtPivot);

      // Collar & Flowing Cape
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.022, 10, 20), capeMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.32;
      bodyPivot.add(collar);

      const capePivot = new THREE.Group();
      capePivot.position.set(0, 1.30, -0.11);
      const capeGeo = new THREE.PlaneGeometry(0.36, 0.72, 6, 8);
      const capePos = capeGeo.attributes.position;
      for (let i = 0; i < capePos.count; i++) {
        const cy = capePos.getY(i);
        const cx = capePos.getX(i);
        // Flare bottom of cape gracefully
        const t = (0.36 - cy) / 0.72;
        capePos.setX(i, cx * (0.85 + t * 0.5));
        capePos.setZ(i, -Math.pow(t, 1.4) * 0.08);
      }
      capeGeo.computeVertexNormals();
      const cape = new THREE.Mesh(capeGeo, capeMat);
      cape.position.y = -0.36;
      cape.castShadow = true;
      capePivot.add(cape);
      bodyPivot.add(capePivot);

      // 2. Sculpted Anime Head (Top of head at exact 1.70m!)
      const headPivot = new THREE.Group();
      headPivot.position.y = 1.41;
      const head = createSculptedAnimeHead(appearance.skinColor);
      head.position.y = 0.135; // 1.41 + 0.135 + 0.155 = 1.70m!
      const faceDetails = createFaceDetails(head, appearance.eyeColor, appearance.skinColor, false);
      const hair = createAnimeHair(appearance.hairStyle, appearance.hairColor);
      head.add(hair.hairGroup);
      headPivot.add(head);
      bodyPivot.add(headPivot);

      // 3. Articulated Arms (Shoulder -> Upper Arm -> Elbow Joint -> Forearm -> Sculpted Hand)
      function buildArm(sideSign, withWeapon) {
        const armPivot = new THREE.Group();
        armPivot.position.set(sideSign * 0.185, 1.29, 0);

        const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), outfitMat);
        armPivot.add(shoulder);

        const upperGeo = createLatheProfile([[0.032, -0.22], [0.036, -0.11], [0.041, 0]], 14);
        const upper = new THREE.Mesh(upperGeo, outfitMat);
        upper.castShadow = true;
        armPivot.add(upper);

        const elbowPivot = new THREE.Group();
        elbowPivot.position.set(0, -0.22, 0);
        const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.031, 12, 10), skinMat);
        elbowPivot.add(elbowJoint);

        const foreGeo = createLatheProfile([[0.024, -0.21], [0.031, -0.10], [0.032, 0]], 14);
        const forearm = new THREE.Mesh(foreGeo, skinMat);
        forearm.castShadow = true;
        elbowPivot.add(forearm);

        const wristPivot = new THREE.Group();
        wristPivot.position.set(0, -0.21, 0);
        const palm = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), skinMat);
        palm.scale.set(0.82, 1.15, 0.62);
        palm.position.y = -0.025;
        wristPivot.add(palm);

        if (withWeapon && weaponDef) {
          const weaponAnchor = new THREE.Group();
          weaponAnchor.position.set(0, -0.03, 0.03);
          weaponAnchor.rotation.x = Math.PI * 0.42;
          weaponAnchor.add(createWeaponMesh(weaponDef, weaponLevel));
          wristPivot.add(weaponAnchor);
        }

        elbowPivot.add(wristPivot);
        armPivot.add(elbowPivot);
        return { armPivot: armPivot, elbowPivot: elbowPivot, wristPivot: wristPivot };
      }

      const leftArm = buildArm(-1, false);
      const rightArm = buildArm(1, true);
      bodyPivot.add(leftArm.armPivot, rightArm.armPivot);

      // 4. Articulated Legs (Hip -> Sculpted Thigh -> Knee Joint -> Calf -> Anime Boot)
      function buildLeg(sideSign) {
        const legPivot = new THREE.Group();
        legPivot.position.set(sideSign * 0.088, 0.85, 0);

        const thighGeo = createLatheProfile([
          [0.048, -0.41], // Knee top
          [0.064, -0.22], // Mid thigh
          [0.075, -0.05], // Upper thigh
          [0.068, 0.00]
        ], 18, 0.96, 1.04);
        const thigh = new THREE.Mesh(thighGeo, skinMat);
        thigh.castShadow = true;
        legPivot.add(thigh);

        const kneePivot = new THREE.Group();
        kneePivot.position.set(0, -0.41, 0);
        const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 12), skinMat);
        kneePivot.add(kneeJoint);

        // Calf + Fitted Anime Boot
        const calfGeo = createLatheProfile([
          [0.032, -0.37], // Ankle
          [0.048, -0.18], // Calf curve
          [0.045, 0.00]   // Knee
        ], 18);
        const calf = new THREE.Mesh(calfGeo, outfitMat);
        calf.castShadow = true;
        addOutline(calf, 0.02, 0x090d16);
        kneePivot.add(calf);

        const anklePivot = new THREE.Group();
        anklePivot.position.set(0, -0.37, 0);
        const bootFoot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 10), darkMat);
        bootFoot.scale.set(0.85, 0.72, 1.55);
        bootFoot.position.set(0, -0.035, 0.032);
        bootFoot.castShadow = true;
        anklePivot.add(bootFoot);

        kneePivot.add(anklePivot);
        legPivot.add(kneePivot);
        return { legPivot: legPivot, kneePivot: kneePivot, anklePivot: anklePivot };
      }

      const leftLeg = buildLeg(-1);
      const rightLeg = buildLeg(1);
      bodyPivot.add(leftLeg.legPivot, rightLeg.legPivot);

      return {
        root: root,
        bodyPivot: bodyPivot,
        headPivot: headPivot,
        hairPivot: hair.hairPivot,
        skirtPivot: skirtPivot,
        leftArmPivot: leftArm.armPivot,
        leftElbowPivot: leftArm.elbowPivot,
        rightArmPivot: rightArm.armPivot,
        rightElbowPivot: rightArm.elbowPivot,
        leftLegPivot: leftLeg.legPivot,
        leftKneePivot: leftLeg.kneePivot,
        rightLegPivot: rightLeg.legPivot,
        rightKneePivot: rightLeg.kneePivot,
        capePivot: capePivot,
        eyes: faceDetails
      };
    },

    buildEnemyModel: function (archetype) {
      if (archetype === 'golem') {
        const g = new THREE.Group();
        const rockMat = animeMat(0x292524, { roughness: 0.92 });
        const magmaMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 1.5 });
        const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 1), rockMat);
        core.position.y = 1.45;
        core.castShadow = true;
        addOutline(core, 0.03, 0x09090b);
        g.add(core);
        const emberHeart = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), magmaMat);
        emberHeart.position.set(0, 1.45, 0.55);
        g.add(emberHeart);
        [-0.22, 0.22].forEach(function (ex) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), magmaMat);
          eye.position.set(ex, 1.95, 0.52);
          g.add(eye);
        });
        [-0.95, 0.95].forEach(function (ax) {
          const arm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 1), rockMat);
          arm.position.set(ax, 1.25, 0.15);
          arm.castShadow = true;
          g.add(arm);
        });
        return { root: g, bodyPivot: g };
      }

      const isBoss = archetype === 'boss';
      const scale = isBoss ? 1.55 : 1.05;
      const themes = {
        stalker: { outfit: '#3b0764', cape: '#581c87', hair: '#0f172a', eye: '#ef4444', skin: '#e2e8f0', style: 'spiky' },
        frost: { outfit: '#0284c7', cape: '#38bdf8', hair: '#e0f2fe', eye: '#22d3ee', skin: '#f1f5f9', style: 'twintails' },
        valkyrie: { outfit: '#ca8a04', cape: '#fef08a', hair: '#fef9c3', eye: '#f59e0b', skin: '#fde0c8', style: 'ponytail' },
        boss: { outfit: '#18181b', cape: '#7f1d1d', hair: '#312e81', eye: '#f43f5e', skin: '#cbd5e1', style: 'spiky' }
      };
      const th = themes[archetype] || themes.stalker;
      const rig = this.buildAnimeHero(
        {
          hairStyle: th.style,
          hairColor: th.hair,
          eyeColor: th.eye,
          outfitColor: th.outfit,
          capeColor: th.cape,
          skinColor: th.skin
        },
        {
          color: isBoss ? 0xf43f5e : (archetype === 'frost' ? 0x38bdf8 : 0xa855f7),
          type: archetype === 'frost' ? 'staff' : (isBoss ? 'greatsword' : 'katana')
        },
        isBoss ? 8 : 3
      );
      rig.root.scale.setScalar(scale);

      if (archetype === 'boss' || archetype === 'stalker') {
        const hornMat = animeMat(0x09090b, { emissive: 0x991b1b, emissiveIntensity: 0.4 });
        [-1, 1].forEach(function (side) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.24, 8), hornMat);
          horn.position.set(side * 0.12, 0.20, 0.04);
          horn.rotation.z = side * -0.45;
          horn.rotation.x = 0.25;
          rig.headPivot.add(horn);
        });
      } else if (archetype === 'valkyrie') {
        const wingMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.82 });
        [-1, 1].forEach(function (side) {
          const wing = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 6), wingMat);
          wing.position.set(side * 0.34, 1.32, -0.18);
          wing.rotation.z = side * -1.1;
          rig.bodyPivot.add(wing);
        });
      }
      return rig;
    }
  };
})();
