(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  function seededRand(seed) {
    const x = Math.sin(seed * 9301 + 49297) * 233280;
    return x - Math.floor(x);
  }

  function createAnimeBuilding(width, height, depth, roofColor, wallColor, hasForgeFire) {
    const g = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({
      color: wallColor || 0xf1e8d8,
      map: G.Textures ? G.Textures.get('wall') : null,
      normalMap: G.Textures ? G.Textures.get('wallNormal') : null,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.86,
      metalness: 0.04,
      envMapIntensity: 0.28
    });
    const timberMat = new THREE.MeshStandardMaterial({
      color: 0x4a3222,
      normalMap: G.Textures ? G.Textures.get('woodNormal') : null,
      roughness: 0.78,
      metalness: 0.05
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: roofColor || 0x2563eb,
      map: G.Textures ? G.Textures.get('roof') : null,
      normalMap: G.Textures ? G.Textures.get('roofNormal') : null,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.68,
      metalness: 0.08,
      envMapIntensity: 0.35
    });
    const winMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 1.15,
      roughness: 0.25
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
    body.position.y = height / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, height + 0.06, 0.28), timberMat);
      beam.position.set(c[0] * (width / 2), height / 2, c[1] * (depth / 2));
      beam.castShadow = true;
      g.add(beam);
    });

    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(width, depth) * 0.84, height * 0.65, 4), roofMat);
    roof.position.y = height + height * 0.30;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);

    const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.0, 0.16), timberMat);
    door.position.set(0, 1.0, depth / 2 + 0.05);
    g.add(door);

    [-width * 0.28, width * 0.28].forEach(function (wx) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.14), winMat);
      win.position.set(wx, height * 0.56, depth / 2 + 0.05);
      g.add(win);
    });

    if (hasForgeFire) {
      const hearth = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.5, 1.6), new THREE.MeshToonMaterial({ color: 0x334155 }));
      hearth.position.set(width / 2 + 1.1, 0.75, 0);
      hearth.castShadow = true;
      const fire = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      fire.position.set(width / 2 + 1.1, 1.65, 0);
      g.add(hearth, fire);
    }

    return g;
  }

  function createMarketStall(awningColor) {
    const g = new THREE.Group();
    const wood = new THREE.MeshToonMaterial({ color: 0x78350f });
    const awning = new THREE.MeshToonMaterial({ color: awningColor || 0xe11d48 });
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 1.4), wood);
    counter.position.y = 0.5;
    counter.castShadow = true;
    g.add(counter);
    [-1.4, 1.4].forEach(function (px) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 6), wood);
      pole.position.set(px, 1.3, -0.5);
      pole.castShadow = true;
      g.add(pole);
    });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 2.0), awning);
    roof.position.set(0, 2.6, 0.1);
    roof.rotation.x = 0.2;
    roof.castShadow = true;
    g.add(roof);
    return g;
  }

  function createHealingFountain() {
    const g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: G.Textures ? G.Textures.get('stone') : null,
      normalMap: G.Textures ? G.Textures.get('stoneNormal') : null,
      roughness: 0.72,
      metalness: 0.1
    });
    const water = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.0, 0.9, 16), stone);
    basin.position.y = 0.45;
    basin.castShadow = true;
    basin.receiveShadow = true;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.1, 0.2, 16), water);
    pool.position.y = 0.82;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 3.6, 10), stone);
    pillar.position.y = 1.8;
    pillar.castShadow = true;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
    crystal.position.y = 4.4;
    g.add(basin, pool, pillar, crystal);
    g.userData.crystal = crystal;
    return g;
  }

  function createArchedBridge(xCenter) {
    const zCenter = G.WorldTerrain.getRiverCenterZ(xCenter);
    const g = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xb47b4e,
      map: G.Textures ? G.Textures.get('wood') : null,
      normalMap: G.Textures ? G.Textures.get('woodNormal') : null,
      roughness: 0.75,
      metalness: 0.06
    });
    const postMat = new THREE.MeshToonMaterial({ color: 0xdc2626 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    const length = 13.5;
    const width = 4.8;
    const segments = 8;

    for (let i = 0; i < segments; i++) {
      const t = (i / (segments - 1)) - 0.5;
      const zOff = t * length;
      const archY = Math.cos(t * Math.PI) * 1.25 + 0.35;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.3, length / segments + 0.18), woodMat);
      plank.position.set(0, archY, zOff);
      plank.castShadow = true;
      plank.receiveShadow = true;
      g.add(plank);

      [-width / 2 + 0.18, width / 2 - 0.18].forEach(function (rx) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 1.05, 6), postMat);
        post.position.set(rx, archY + 0.52, zOff);
        post.castShadow = true;
        g.add(post);
        if (i === 0 || i === segments - 1 || i === 3 || i === 4) {
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), glowMat);
          orb.position.set(rx, archY + 1.1, zOff);
          g.add(orb);
        }
      });
    }

    g.position.set(xCenter, 0, zCenter);
    return g;
  }

  function createLantern() {
    const g = new THREE.Group();
    const stoneMat = new THREE.MeshToonMaterial({ color: 0x64748b });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.4, 6), stoneMat);
    post.position.y = 1.2;
    post.castShadow = true;
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.25 }));
    lamp.position.y = 2.55;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.28, 4), stoneMat);
    cap.position.y = 2.85;
    cap.rotation.y = Math.PI / 4;
    if (G.Textures && G.Textures.get('glow')) {
      const spMat = new THREE.SpriteMaterial({
        map: G.Textures.get('glow'),
        color: 0xfde047,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending
      });
      const halo = new THREE.Sprite(spMat);
      halo.scale.set(2.2, 2.2, 1);
      halo.position.y = 2.55;
      g.add(halo);
    }
    g.add(post, lamp, cap);
    return g;
  }

  function createAnimeTree(leafColorHex, trunkColorHex, scale) {
    const g = new THREE.Group();
    const trunkMat = new THREE.MeshToonMaterial({
      color: trunkColorHex || 0x5c4033,
      gradientMap: G.CharacterBuilder.getToonGradient()
    });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 3.2, 7), trunkMat);
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    g.add(trunk);

    const leafMat = new THREE.MeshToonMaterial({
      color: leafColorHex || 0xf472b6,
      gradientMap: G.CharacterBuilder.getToonGradient()
    });

    const canopy = new THREE.Group();
    const puffs = [
      [0, 3.6, 0, 1.45],
      [0.8, 3.1, 0.4, 1.0],
      [-0.75, 3.2, -0.35, 1.05],
      [0.1, 4.3, -0.2, 0.95]
    ];
    puffs.forEach(function (p) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(p[3], 1), leafMat);
      m.position.set(p[0], p[1], p[2]);
      m.castShadow = true;
      m.receiveShadow = true;
      canopy.add(m);
    });
    g.add(canopy);
    g.userData.canopy = canopy;
    g.userData.phase = Math.random() * 6.28;
    g.scale.setScalar(scale || 1);
    return g;
  }

  function createCrystalSpire(colorHex, scale) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex || 0x38bdf8,
      emissive: colorHex || 0x38bdf8,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.3
    });
    const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), mat);
    main.scale.set(0.7, 2.5, 0.7);
    main.position.y = 1.8;
    main.castShadow = true;
    g.add(main);
    g.scale.setScalar(scale || 1);
    return g;
  }

  function createToriiGate() {
    const g = new THREE.Group();
    const redMat = new THREE.MeshToonMaterial({
      color: 0xdc2626,
      gradientMap: G.CharacterBuilder.getToonGradient()
    });
    const darkMat = new THREE.MeshToonMaterial({ color: 0x1e293b });
    [-2.4, 2.4].forEach(function (x) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 5.6, 10), redMat);
      col.position.set(x, 2.8, 0);
      col.castShadow = true;
      g.add(col);
    });
    const top1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.4, 0.48), darkMat);
    top1.position.y = 5.6;
    top1.castShadow = true;
    const top2 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 0.34), redMat);
    top2.position.y = 4.8;
    g.add(top1, top2);
    return g;
  }

  function createChestMesh(rarityColor) {
    const g = new THREE.Group();
    const woodMat = new THREE.MeshToonMaterial({
      color: 0x78350f,
      gradientMap: G.CharacterBuilder.getToonGradient()
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: rarityColor,
      emissive: rarityColor,
      emissiveIntensity: 0.55,
      metalness: 0.7,
      roughness: 0.2
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.65, 0.8), woodMat);
    base.position.y = 0.32;
    base.castShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.32, 0.84), trimMat);
    lid.position.y = 0.78;
    lid.castShadow = true;

    const beamGeo = new THREE.CylinderGeometry(0.15, 0.45, 5.5, 10, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: rarityColor,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 2.9;
    g.add(base, lid, beam);
    g.userData.lid = lid;
    g.userData.beam = beam;
    return g;
  }

  G.WAYPOINTS = G.CONFIG.REGIONS.map(function (reg) {
    return { id: reg.id, name: reg.name + ' (' + reg.regionName + ')', x: reg.cx, z: reg.cz + 12 };
  });

  G.WorldProps = {
    scene: null,
    chests: [],
    swayingTrees: [],
    fountain: null,
    grassMesh: null,
    grassUniformTime: { value: 0 },
    bridges: [0, -28, 28],

    getWalkableHeightAt: function (x, z) {
      const terrainH = G.WorldTerrain.getHeightAt(x, z);
      for (let i = 0; i < this.bridges.length; i++) {
        const bx = this.bridges[i];
        const bz = G.WorldTerrain.getRiverCenterZ(bx);
        if (Math.abs(x - bx) < 2.5 && Math.abs(z - bz) < 6.8) {
          const t = (z - bz) / 13.5;
          const archY = Math.cos(t * Math.PI) * 1.25 + 0.55;
          return Math.max(terrainH, archY);
        }
      }
      return terrainH;
    },

    init: function (scene) {
      this.scene = scene;
      this.swayingTrees = [];

      // Central Fountain & Shrine in Capital City
      this.fountain = createHealingFountain();
      this.fountain.position.set(0, 0.25, 0);
      scene.add(this.fountain);

      const shrine = createToriiGate();
      shrine.position.set(0, 0.25, -22);
      scene.add(shrine);

      // 3 Bridges over Sakura Capital River
      this.bridges.forEach(function (bx) {
        scene.add(createArchedBridge(bx));
      });

      this.buildInstancedGrass(scene);
    },

    buildInstancedGrass: function (scene) {
      const count = 1400;
      const bladeGeo = new THREE.ConeGeometry(0.12, 0.7, 3);
      bladeGeo.translate(0, 0.35, 0);

      const grassMat = new THREE.MeshToonMaterial({
        color: 0x22c55e,
        gradientMap: G.CharacterBuilder.getToonGradient()
      });
      const timeUniform = this.grassUniformTime;
      grassMat.onBeforeCompile = function (shader) {
        shader.uniforms.uWindTime = timeUniform;
        shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float sway = sin(uWindTime * 2.6 + position.y * 2.0 + instanceMatrix[3][0] * 0.4 + instanceMatrix[3][2] * 0.4) * 0.18 * position.y;
           transformed.x += sway;`
        );
      };

      const inst = new THREE.InstancedMesh(bladeGeo, grassMat, count);
      inst.receiveShadow = true;
      const dummy = new THREE.Object3D();
      let placed = 0;

      for (let i = 0; i < count * 3 && placed < count; i++) {
        const r1 = seededRand(i * 19 + 3);
        const r2 = seededRand(i * 37 + 11);
        const gx = (r1 - 0.5) * 320;
        const gz = (r2 - 0.5) * 320;

        if (G.WorldTerrain.isOnVillageRoad(gx, gz)) continue;
        if (Math.abs(gz - G.WorldTerrain.getRiverCenterZ(gx)) < 6.5) continue;

        const gy = G.WorldTerrain.getHeightAt(gx, gz);
        if (gy < -0.2) continue;

        dummy.position.set(gx, gy, gz);
        dummy.rotation.y = r1 * Math.PI * 2;
        const s = 0.75 + r2 * 0.9;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        inst.setMatrixAt(placed, dummy.matrix);
        placed++;
      }
      inst.count = placed;
      inst.instanceMatrix.needsUpdate = true;
      scene.add(inst);
      this.grassMesh = inst;
    },

    populateChunk: function (cx, cz, size) {
      const group = new THREE.Group();
      const baseSeed = cx * 73856093 ^ cz * 19349663;
      const worldX = cx * size;
      const worldZ = cz * size;

      const info = G.WorldTerrain.getNearestRegion(worldX, worldZ);
      const reg = info.region;

      // DENSE MEGA-CITY GENERATION across all 6 Regions (each city radius ~215m -> ~10x larger!)
      if (info.dist < 235) {
        const wallMat = new THREE.MeshToonMaterial({ color: 0x64748b, map: G.Textures ? G.Textures.get('stone') : null, gradientMap: G.CharacterBuilder.getToonGradient() });

        // Place 9 dense buildings & city blocks per chunk inside city bounds
        for (let bx = -1; bx <= 1; bx++) {
          for (let bz = -1; bz <= 1; bz++) {
            const px = worldX + bx * 24 + (seededRand(baseSeed + bx * 13 + bz * 7) - 0.5) * 6;
            const pz = worldZ + bz * 24 + (seededRand(baseSeed + bz * 17 + bx * 5) - 0.5) * 6;
            const distToCenter = Math.hypot(px - reg.cx, pz - reg.cz);

            if (distToCenter < 22 || distToCenter > 195) continue;
            if (G.WorldTerrain.isOnCityRoad(px, pz, reg)) continue;
            if (reg.id === 'sakura' && Math.abs(pz - G.WorldTerrain.getRiverCenterZ(px)) < 8) continue;

            const r = seededRand(baseSeed + bx * 31 + bz * 43);
            const h = 4.0 + r * 5.5;
            const w = 5.5 + seededRand(baseSeed + bx * 19) * 3.5;
            const d = 5.0 + seededRand(baseSeed + bz * 23) * 3.5;
            const isForge = (bx === 0 && bz === 0 && (cx + cz) % 2 === 0);

            if (r > 0.82) {
              const stall = createMarketStall(reg.roofColor);
              stall.position.set(px, 0.25, pz);
              stall.rotation.y = Math.floor(r * 4) * (Math.PI / 2);
              group.add(stall);
            } else if (r > 0.72) {
              const tr = createAnimeTree(reg.treeColor, 0x5c4033, 1.0 + r * 0.3);
              tr.position.set(px, 0.25, pz);
              group.add(tr);
              this.swayingTrees.push({ tree: tr, chunkKey: cx + ',' + cz });
            } else {
              const bld = createAnimeBuilding(w, h, d, reg.roofColor, reg.wallColor, isForge);
              bld.position.set(px, 0.25, pz);
              bld.rotation.y = Math.atan2(reg.cx - px, reg.cz - pz);
              group.add(bld);
            }

            // Street Lantern beside buildings
            if ((bx + bz) % 2 === 0) {
              const lan = createLantern();
              lan.position.set(px + 4.2, 0.25, pz + 4.2);
              group.add(lan);
            }
          }
        }

        // City Perimeter Wall Ring (at radius ~205m) with Gate openings
        for (let w = 0; w < 4; w++) {
          const rW = seededRand(baseSeed + 900 + w * 29);
          const wx = worldX + (rW - 0.5) * size;
          const wz = worldZ + (seededRand(baseSeed + 950 + w * 31) - 0.5) * size;
          const dCenter = Math.hypot(wx - reg.cx, wz - reg.cz);
          if (Math.abs(dCenter - 206) < 12) {
            const lx = wx - reg.cx;
            const lz = wz - reg.cz;
            if (Math.abs(lx) < 10 || Math.abs(lz) < 10) continue; // Gate opening!
            const seg = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 2.4), wallMat);
            seg.position.set(wx, 3.2, wz);
            seg.rotation.y = Math.atan2(lx, lz);
            seg.castShadow = true;
            group.add(seg);
          }
        }
      } else {
        // WILDERNESS BIOME PROPS (outside the 6 Mega-Cities)
        for (let i = 0; i < 11; i++) {
          const r1 = seededRand(baseSeed + i * 17);
          const r2 = seededRand(baseSeed + i * 31 + 5);
          const px = worldX + (r1 - 0.5) * (size - 6);
          const pz = worldZ + (r2 - 0.5) * (size - 6);
          const py = G.WorldTerrain.getHeightAt(px, pz);
          if (py < -0.5) continue;

          const biome = G.WorldTerrain.getBiomeAt(px, pz);
          let obj;
          if (biome.id === 'crystal' || (biome.id === 'snow' && i % 3 === 0)) {
            obj = createCrystalSpire(biome.region.treeColor, 0.8 + r1 * 1.1);
          } else if (biome.id === 'volcanic' && i % 2 === 0) {
            obj = createCrystalSpire(0xf97316, 0.9 + r2 * 1.2);
          } else {
            obj = createAnimeTree(biome.region.treeColor, biome.id === 'volcanic' ? 0x1c1917 : 0x5c4033, 0.85 + r2 * 0.75);
            this.swayingTrees.push({ tree: obj, chunkKey: cx + ',' + cz });
          }
          obj.position.set(px, py, pz);
          obj.rotation.y = r1 * Math.PI * 2;
          group.add(obj);
        }

        // Treasure Chests in Wilderness
        const chestCount = (Math.abs(cx + cz) % 2 === 0) ? 2 : 1;
        for (let c = 0; c < chestCount; c++) {
          const chestId = cx + '_' + cz + '_' + c;
          if (G.state.openedChests[chestId]) continue;
          const r1 = seededRand(baseSeed + 500 + c * 43);
          const r2 = seededRand(baseSeed + 700 + c * 61);
          const px = worldX + (r1 - 0.5) * (size - 12);
          const pz = worldZ + (r2 - 0.5) * (size - 12);
          const py = G.WorldTerrain.getHeightAt(px, pz);
          if (py < -0.5) continue;

          const isEpic = r1 > 0.65;
          const rarityColor = isEpic ? 0xfbbf24 : 0x38bdf8;
          const mesh = createChestMesh(rarityColor);
          mesh.position.set(px, py, pz);
          group.add(mesh);

          this.chests.push({
            id: chestId,
            chunkKey: cx + ',' + cz,
            pos: new THREE.Vector3(px, py, pz),
            mesh: mesh,
            isEpic: isEpic,
            opened: false
          });
        }
      }

      this.scene.add(group);
      return group;
    },

    removeChunkChests: function (chunkKey) {
      this.chests = this.chests.filter(function (ch) {
        return ch.chunkKey !== chunkKey;
      });
      this.swayingTrees = this.swayingTrees.filter(function (st) {
        return st.chunkKey !== chunkKey;
      });
    },

    update: function (timeSec, playerPos) {
      this.grassUniformTime.value = timeSec;
      if (this.fountain && this.fountain.userData.crystal) {
        this.fountain.userData.crystal.rotation.y = timeSec * 1.2;
        this.fountain.userData.crystal.position.y = 4.4 + Math.sin(timeSec * 2.2) * 0.25;
        if (playerPos && playerPos.distanceTo(this.fountain.position) < 6.5) {
          const stats = G.Arsenal.getTotalStats();
          if (G.state.player.hp < stats.maxHp) {
            G.state.player.hp = Math.min(stats.maxHp, G.state.player.hp + 0.45);
          }
        }
      }
      for (let i = 0; i < this.swayingTrees.length; i++) {
        const item = this.swayingTrees[i];
        const can = item.tree.userData.canopy;
        if (can) {
          can.rotation.z = Math.sin(timeSec * 1.6 + item.tree.userData.phase) * 0.045;
          can.rotation.x = Math.cos(timeSec * 1.2 + item.tree.userData.phase) * 0.03;
        }
      }
      for (let i = 0; i < this.chests.length; i++) {
        const ch = this.chests[i];
        if (!ch.opened && ch.mesh.userData.beam) {
          ch.mesh.userData.beam.rotation.y = timeSec * 1.5;
        }
      }
    },

    getNearestChest: function (pos, maxDist) {
      let best = null;
      let bestD = maxDist || 3.4;
      for (let i = 0; i < this.chests.length; i++) {
        const ch = this.chests[i];
        if (ch.opened) continue;
        const d = ch.pos.distanceTo(pos);
        if (d < bestD) {
          bestD = d;
          best = ch;
        }
      }
      return best;
    },

    openChest: function (chest) {
      if (!chest || chest.opened) return;
      chest.opened = true;
      G.state.openedChests[chest.id] = true;

      if (chest.mesh.userData.lid) {
        chest.mesh.userData.lid.rotation.x = -0.9;
        chest.mesh.userData.lid.position.y = 0.95;
      }
      if (chest.mesh.userData.beam) {
        chest.mesh.userData.beam.visible = false;
      }

      const goldGain = chest.isEpic ? 140 : 75;
      const shardGain = chest.isEpic ? 2 : 1;
      G.state.player.gold += goldGain;
      G.state.player.shards += shardGain;

      const unlockedWeapon = G.Arsenal.unlockRandomWeapon();
      if (G.VFX) {
        G.VFX.burst(chest.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), chest.isEpic ? 0xfbbf24 : 0x38bdf8, 22, 8, 0.7);
      }
      if (G.Audio) G.Audio.chest();
      if (G.UI) {
        const msg = unlockedWeapon
          ? '🎁 حصلت على سلاح جديد: ' + unlockedWeapon.name + ' (+' + goldGain + ' ذهب)'
          : '🎁 +' + goldGain + ' ذهب و +' + shardGain + ' شظايا نجوم!';
        G.UI.toast(msg);
      }
      G.StoryManager.recordChest();
      G.saveGame();
      if (G.UI) G.UI.updateHUD();
    }
  };
})();
