(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  let toonGradientMap = null;

  function getToonGradient() {
    if (toonGradientMap) return toonGradientMap;
    const colors = new Uint8Array([
      70, 70, 85, 255,
      140, 140, 155, 255,
      210, 210, 220, 255,
      255, 255, 255, 255
    ]);
    toonGradientMap = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
    toonGradientMap.minFilter = THREE.NearestFilter;
    toonGradientMap.magFilter = THREE.NearestFilter;
    toonGradientMap.needsUpdate = true;
    return toonGradientMap;
  }

  function toonMat(color, emissive, emissiveIntensity) {
    return new THREE.MeshToonMaterial({
      color: color,
      gradientMap: getToonGradient(),
      emissive: emissive || 0x000000,
      emissiveIntensity: emissiveIntensity || 0
    });
  }

  function addOutline(mesh, thickness, colorHex) {
    if (!mesh || !mesh.geometry) return;
    const outlineMat = new THREE.MeshBasicMaterial({
      color: colorHex || 0x0b0f1c,
      side: THREE.BackSide
    });
    const outline = new THREE.Mesh(mesh.geometry, outlineMat);
    outline.scale.setScalar(1 + (thickness || 0.045));
    mesh.add(outline);
  }

  function createSculptedAnimeHead(skinColor) {
    const geo = new THREE.SphereGeometry(0.32, 22, 18);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      // Taper lower half into an anime jawline & pointed chin
      if (y < 0) {
        const t = Math.min(1, -y / 0.32);
        x *= 1 - t * 0.36;
        z *= 1 - t * 0.25;
        if (z > 0.05) z += t * 0.04; // slight chin forward
      }
      // Slightly flatten back/sides for anime proportions
      if (z < 0) z *= 0.92;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    const head = new THREE.Mesh(geo, toonMat(skinColor || 0xfde0c8));
    head.castShadow = true;
    addOutline(head, 0.04, 0x1a1523);
    return head;
  }

  function createAnimeEye(side, eyeColorHex) {
    const eyeGroup = new THREE.Group();
    const xSign = side === 'left' ? -1 : 1;

    // Sclera (almond white)
    const scleraGeo = new THREE.SphereGeometry(0.068, 12, 10);
    scleraGeo.scale(0.95, 1.15, 0.35);
    const sclera = new THREE.Mesh(scleraGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    eyeGroup.add(sclera);

    // Iris (vibrant anime color)
    const irisGeo = new THREE.CircleGeometry(0.048, 16);
    irisGeo.scale(0.88, 1.12, 1);
    const iris = new THREE.Mesh(irisGeo, new THREE.MeshBasicMaterial({ color: eyeColorHex || 0x38bdf8 }));
    iris.position.z = 0.025;
    eyeGroup.add(iris);

    // Pupil
    const pupilGeo = new THREE.CircleGeometry(0.024, 14);
    pupilGeo.scale(0.85, 1.15, 1);
    const pupil = new THREE.Mesh(pupilGeo, new THREE.MeshBasicMaterial({ color: 0x090d1a }));
    pupil.position.z = 0.027;
    eyeGroup.add(pupil);

    // Primary Anime Catchlight (large sparkle)
    const catch1 = new THREE.Mesh(
      new THREE.CircleGeometry(0.015, 10),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    catch1.position.set(-0.016, 0.022, 0.029);
    eyeGroup.add(catch1);

    // Secondary Catchlight (small sparkle)
    const catch2 = new THREE.Mesh(
      new THREE.CircleGeometry(0.008, 8),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
    );
    catch2.position.set(0.018, -0.018, 0.029);
    eyeGroup.add(catch2);

    // Curved Upper Eyelash
    const lashGeo = new THREE.TorusGeometry(0.062, 0.009, 6, 12, Math.PI * 0.82);
    const lash = new THREE.Mesh(lashGeo, new THREE.MeshBasicMaterial({ color: 0x0f172a }));
    lash.rotation.z = Math.PI * 0.09;
    lash.position.set(0, 0.01, 0.024);
    eyeGroup.add(lash);

    // Expressive Eyebrow
    const browGeo = new THREE.BoxGeometry(0.095, 0.014, 0.015);
    const brow = new THREE.Mesh(browGeo, new THREE.MeshBasicMaterial({ color: 0x1e293b }));
    brow.position.set(0, 0.092, 0.022);
    brow.rotation.z = xSign * -0.14;
    eyeGroup.add(brow);

    eyeGroup.position.set(xSign * 0.115, 0.02, 0.275);
    eyeGroup.rotation.y = xSign * 0.22;
    return eyeGroup;
  }

  function createFaceDetails(head, eyeColorHex, isEnemy) {
    // Left & Right Anime Eyes
    head.add(createAnimeEye('left', eyeColorHex));
    head.add(createAnimeEye('right', eyeColorHex));

    // Subtle Anime Nose
    const noseGeo = new THREE.ConeGeometry(0.016, 0.045, 5);
    const nose = new THREE.Mesh(noseGeo, toonMat(0xf5c3a6));
    nose.rotation.x = Math.PI * 0.35;
    nose.position.set(0, -0.035, 0.305);
    head.add(nose);

    // Expressive Mouth / Lips
    const mouthGeo = new THREE.TorusGeometry(0.036, 0.007, 6, 12, Math.PI * 0.65);
    const mouth = new THREE.Mesh(mouthGeo, new THREE.MeshBasicMaterial({ color: isEnemy ? 0x7f1d1d : 0xd96b78 }));
    mouth.rotation.z = isEnemy ? Math.PI * 0.18 : Math.PI * 1.18;
    mouth.position.set(0, -0.115, 0.275);
    head.add(mouth);

    // Subtle Anime Cheek Blush (for hero/allies)
    if (!isEnemy) {
      const blushMat = new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.32 });
      const bGeo = new THREE.CircleGeometry(0.032, 10);
      bGeo.scale(1.4, 0.65, 1);
      const bL = new THREE.Mesh(bGeo, blushMat);
      bL.position.set(-0.16, -0.055, 0.265);
      bL.rotation.y = -0.35;
      const bR = new THREE.Mesh(bGeo, blushMat);
      bR.position.set(0.16, -0.055, 0.265);
      bR.rotation.y = 0.35;
      head.add(bL, bR);
    }
  }

  function createAnimeHair(style, hairColorHex) {
    const hairGroup = new THREE.Group();
    const mat = toonMat(hairColorHex || 0x1e293b);

    // Top & back hair cap
    const capGeo = new THREE.SphereGeometry(0.345, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65);
    const cap = new THREE.Mesh(capGeo, mat);
    cap.position.set(0, 0.03, -0.02);
    cap.rotation.x = -0.18;
    addOutline(cap, 0.035, 0x090d16);
    hairGroup.add(cap);

    // Front Bangs (layered tapered anime locks)
    const bangCount = style === 'noble' ? 5 : 7;
    for (let i = 0; i < bangCount; i++) {
      const t = (i / (bangCount - 1)) - 0.5;
      const lockGeo = new THREE.ConeGeometry(0.068, 0.25 + (i % 2) * 0.06, 6);
      lockGeo.scale(1, 1, 0.45);
      const lock = new THREE.Mesh(lockGeo, mat);
      lock.position.set(t * 0.36, 0.14, 0.27 - Math.abs(t) * 0.12);
      lock.rotation.x = Math.PI + 0.24;
      lock.rotation.z = -t * 0.45;
      hairGroup.add(lock);
    }

    // Side framing locks
    [-1, 1].forEach(function (side) {
      const sideLockGeo = new THREE.ConeGeometry(0.06, 0.38, 6);
      sideLockGeo.scale(0.8, 1, 0.5);
      const sideLock = new THREE.Mesh(sideLockGeo, mat);
      sideLock.position.set(side * 0.28, -0.02, 0.14);
      sideLock.rotation.x = Math.PI + 0.08;
      sideLock.rotation.z = side * -0.15;
      hairGroup.add(sideLock);
    });

    // Style-specific back hair / ponytail / spikes
    if (style === 'ponytail') {
      const tailGeo = new THREE.ConeGeometry(0.11, 0.58, 8);
      const tail = new THREE.Mesh(tailGeo, mat);
      tail.position.set(0, 0.02, -0.42);
      tail.rotation.x = Math.PI * 0.72;
      addOutline(tail, 0.04, 0x090d16);
      hairGroup.add(tail);
    } else if (style === 'twintails') {
      [-1, 1].forEach(function (side) {
        const tGeo = new THREE.ConeGeometry(0.085, 0.56, 7);
        const tw = new THREE.Mesh(tGeo, mat);
        tw.position.set(side * 0.34, -0.04, -0.18);
        tw.rotation.x = Math.PI * 0.85;
        tw.rotation.z = side * 0.32;
        addOutline(tw, 0.04, 0x090d16);
        hairGroup.add(tw);
      });
    } else {
      // Spiky / Shonen anime spikes
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI - Math.PI * 0.5;
        const spGeo = new THREE.ConeGeometry(0.085, 0.32, 6);
        const sp = new THREE.Mesh(spGeo, mat);
        sp.position.set(Math.sin(ang) * 0.28, 0.18, -0.22 - Math.cos(ang) * 0.12);
        sp.rotation.x = -0.85;
        sp.rotation.z = -ang * 0.7;
        hairGroup.add(sp);
      }
    }

    return hairGroup;
  }

  function createWeaponMesh(weaponDef, level) {
    const group = new THREE.Group();
    const glowIntensity = 0.25 + Math.min(1.2, (level || 1) * 0.12);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: weaponDef.color,
      emissive: weaponDef.color,
      emissiveIntensity: glowIntensity,
      metalness: 0.65,
      roughness: 0.2
    });
    const hiltMat = toonMat(0x1e293b);
    const goldMat = toonMat(0xfbbf24, 0xf59e0b, 0.2);

    // Handle
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.32, 8), hiltMat);
    group.add(handle);

    // Guard (Tsuba)
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 10), goldMat);
    guard.position.y = 0.17;
    group.add(guard);

    if (weaponDef.type === 'greatsword') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.035), bladeMat);
      blade.position.y = 0.86;
      addOutline(blade, 0.05, 0x090d16);
      group.add(blade);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 4), bladeMat);
      tip.position.y = 1.65;
      tip.rotation.y = Math.PI / 4;
      group.add(tip);
    } else if (weaponDef.type === 'staff') {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.55, 8), hiltMat);
      shaft.position.y = 0.65;
      group.add(shaft);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), bladeMat);
      orb.position.y = 1.52;
      group.add(orb);
    } else {
      // Katana
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.18, 0.022), bladeMat);
      blade.position.y = 0.76;
      addOutline(blade, 0.04, 0x090d16);
      group.add(blade);
    }

    return group;
  }

  G.CharacterBuilder = {
    getToonGradient: getToonGradient,
    buildAnimeHero: function (appearance, weaponDef, weaponLevel) {
      const root = new THREE.Group();
      const bodyPivot = new THREE.Group();
      root.add(bodyPivot);

      const outfitMat = toonMat(appearance.outfitColor || '#2563eb');
      const trimMat = toonMat(0xfbbf24, 0xf59e0b, 0.15);
      const darkMat = toonMat(0x1e293b);
      const capeMat = toonMat(appearance.capeColor || '#be123c');
      const skinMat = toonMat(appearance.skinColor || '#fde0c8');

      // Tapered Anime Torso (Chest + Narrow Waist)
      const chestGeo = new THREE.CylinderGeometry(0.24, 0.16, 0.44, 12);
      chestGeo.scale(1.15, 1, 0.78);
      const chest = new THREE.Mesh(chestGeo, outfitMat);
      chest.position.y = 1.18;
      chest.castShadow = true;
      addOutline(chest, 0.045, 0x090d16);
      bodyPivot.add(chest);

      // Belt & Emblem
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.185, 0.09, 12), darkMat);
      belt.scale.set(1.12, 1, 0.8);
      belt.position.y = 0.96;
      bodyPivot.add(belt);
      const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), trimMat);
      buckle.position.set(0, 0.96, 0.15);
      bodyPivot.add(buckle);

      // Collar / Scarf
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 14), capeMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.41;
      bodyPivot.add(collar);

      // Flowing Anime Cape
      const capePivot = new THREE.Group();
      capePivot.position.set(0, 1.38, -0.15);
      const capeGeo = new THREE.BoxGeometry(0.46, 0.85, 0.03);
      const cape = new THREE.Mesh(capeGeo, capeMat);
      cape.position.y = -0.42;
      cape.castShadow = true;
      capePivot.add(cape);
      bodyPivot.add(capePivot);

      // Head Group
      const headPivot = new THREE.Group();
      headPivot.position.y = 1.68;
      const head = createSculptedAnimeHead(appearance.skinColor);
      createFaceDetails(head, appearance.eyeColor, false);
      const hair = createAnimeHair(appearance.hairStyle, appearance.hairColor);
      head.add(hair);
      headPivot.add(head);
      bodyPivot.add(headPivot);

      // Articulated Arms
      const leftArmPivot = new THREE.Group();
      leftArmPivot.position.set(-0.31, 1.35, 0);
      const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.48, 8), outfitMat);
      lUpper.position.y = -0.22;
      lUpper.castShadow = true;
      const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), skinMat);
      lHand.position.y = -0.48;
      leftArmPivot.add(lUpper, lHand);
      bodyPivot.add(leftArmPivot);

      const rightArmPivot = new THREE.Group();
      rightArmPivot.position.set(0.31, 1.35, 0);
      const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.48, 8), outfitMat);
      rUpper.position.y = -0.22;
      rUpper.castShadow = true;
      const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), skinMat);
      rHand.position.y = -0.48;
      rightArmPivot.add(rUpper, rHand);

      // Weapon attached to Right Hand
      const weaponAnchor = new THREE.Group();
      weaponAnchor.position.set(0, -0.48, 0.06);
      weaponAnchor.rotation.x = Math.PI * 0.42;
      if (weaponDef) {
        weaponAnchor.add(createWeaponMesh(weaponDef, weaponLevel));
      }
      rightArmPivot.add(weaponAnchor);
      bodyPivot.add(rightArmPivot);

      // Articulated Legs & Boots
      const leftLegPivot = new THREE.Group();
      leftLegPivot.position.set(-0.12, 0.92, 0);
      const lThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.065, 0.44, 8), darkMat);
      lThigh.position.y = -0.22;
      const lBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.06, 0.46, 8), outfitMat);
      lBoot.position.y = -0.66;
      lBoot.castShadow = true;
      leftLegPivot.add(lThigh, lBoot);
      bodyPivot.add(leftLegPivot);

      const rightLegPivot = new THREE.Group();
      rightLegPivot.position.set(0.12, 0.92, 0);
      const rThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.065, 0.44, 8), darkMat);
      rThigh.position.y = -0.22;
      const rBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.06, 0.46, 8), outfitMat);
      rBoot.position.y = -0.66;
      rBoot.castShadow = true;
      rightLegPivot.add(rThigh, rBoot);
      bodyPivot.add(rightLegPivot);

      return {
        root: root,
        bodyPivot: bodyPivot,
        headPivot: headPivot,
        leftArmPivot: leftArmPivot,
        rightArmPivot: rightArmPivot,
        leftLegPivot: leftLegPivot,
        rightLegPivot: rightLegPivot,
        capePivot: capePivot
      };
    },
    buildEnemyModel: function (archetype) {
      if (archetype === 'golem') {
        const g = new THREE.Group();
        const rockMat = toonMat(0x292524);
        const magmaMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
        const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), rockMat);
        core.position.y = 1.45;
        core.castShadow = true;
        addOutline(core, 0.05, 0x09090b);
        g.add(core);
        const emberHeart = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), magmaMat);
        emberHeart.position.set(0, 1.45, 0.55);
        g.add(emberHeart);
        // Glowing eyes
        [-0.22, 0.22].forEach(function (ex) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), magmaMat);
          eye.position.set(ex, 1.95, 0.52);
          g.add(eye);
        });
        // Heavy arms
        [-0.95, 0.95].forEach(function (ax) {
          const arm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), rockMat);
          arm.position.set(ax, 1.25, 0.15);
          arm.castShadow = true;
          g.add(arm);
        });
        return { root: g, bodyPivot: g };
      }

      // Humanoid Anime Enemies / Bosses (Shadow Stalker, Frost Mage, Sky Valkyrie, Abyssal Boss)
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

      // Add anime horns for Stalker / Boss or Wings for Valkyrie
      if (archetype === 'boss' || archetype === 'stalker') {
        const hornMat = toonMat(0x09090b, 0x991b1b, 0.4);
        [-1, 1].forEach(function (side) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.36, 6), hornMat);
          horn.position.set(side * 0.22, 0.32, 0.08);
          horn.rotation.z = side * -0.45;
          horn.rotation.x = 0.25;
          rig.headPivot.add(horn);
        });
      } else if (archetype === 'valkyrie') {
        const wingMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.82 });
        [-1, 1].forEach(function (side) {
          const wing = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.1, 4), wingMat);
          wing.position.set(side * 0.45, 1.45, -0.22);
          wing.rotation.z = side * -1.1;
          rig.bodyPivot.add(wing);
        });
      }
      return rig;
    }
  };
})();
