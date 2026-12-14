(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  function seededRand(seed) {
    const x = Math.sin(seed * 9301 + 49297) * 233280;
    return x - Math.floor(x);
  }

  function createAnimeTree(biomeId, scale) {
    const g = new THREE.Group();
    const trunkMat = new THREE.MeshToonMaterial({
      color: biomeId === 'ember' ? 0x27272a : 0x5c4033,
      gradientMap: G.CharacterBuilder.getToonGradient()
    });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 3.2, 7), trunkMat);
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    g.add(trunk);

    const leafColor =
      biomeId === 'sakura' ? 0xf472b6 :
      biomeId === 'crystal' ? 0x38bdf8 :
      biomeId === 'azure' ? 0x2dd4bf :
      biomeId === 'ember' ? 0xf97316 : 0xc084fc;

    const leafMat = new THREE.MeshToonMaterial({
      color: leafColor,
      gradientMap: G.CharacterBuilder.getToonGradient()
    });

    // Layered anime foliage puffs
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
      g.add(m);
    });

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
    [-2.2, 2.2].forEach(function (x) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 5.2, 10), redMat);
      col.position.set(x, 2.6, 0);
      col.castShadow = true;
      g.add(col);
    });
    const top1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.38, 0.45), darkMat);
    top1.position.y = 5.25;
    top1.castShadow = true;
    const top2 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.25, 0.32), redMat);
    top2.position.y = 4.5;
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

    // Glowing rarity light beam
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

  G.WorldProps = {
    scene: null,
    chests: [],
    init: function (scene) {
      this.scene = scene;
      // Starter Sakura Torii Shrine near origin
      const shrine = createToriiGate();
      shrine.position.set(0, G.WorldTerrain.getHeightAt(0, -10), -10);
      scene.add(shrine);
    },
    populateChunk: function (cx, cz, size) {
      const group = new THREE.Group();
      const baseSeed = cx * 73856093 ^ cz * 19349663;
      const worldX = cx * size;
      const worldZ = cz * size;

      // Trees & Crystals
      for (let i = 0; i < 10; i++) {
        const r1 = seededRand(baseSeed + i * 17);
        const r2 = seededRand(baseSeed + i * 31 + 5);
        const px = worldX + (r1 - 0.5) * (size - 6);
        const pz = worldZ + (r2 - 0.5) * (size - 6);
        if (Math.hypot(px, pz) < 15) continue; // Keep starter shrine clear
        const py = G.WorldTerrain.getHeightAt(px, pz);
        if (py < -1.1) continue; // Don't place underwater

        const biome = G.WorldTerrain.getBiomeAt(px, pz);
        let obj;
        if (biome.id === 'crystal' && i % 2 === 0) {
          obj = createCrystalSpire(0x38bdf8, 0.8 + r1 * 0.9);
        } else if (biome.id === 'ruins' && i === 0) {
          obj = createToriiGate();
        } else {
          obj = createAnimeTree(biome.id, 0.85 + r2 * 0.65);
        }
        obj.position.set(px, py, pz);
        obj.rotation.y = r1 * Math.PI * 2;
        group.add(obj);
      }

      // 1-2 Treasure Chests per chunk
      const chestCount = (Math.abs(cx + cz) % 2 === 0) ? 2 : 1;
      for (let c = 0; c < chestCount; c++) {
        const chestId = cx + '_' + cz + '_' + c;
        if (G.state.openedChests[chestId]) continue;
        const r1 = seededRand(baseSeed + 500 + c * 43);
        const r2 = seededRand(baseSeed + 700 + c * 61);
        const px = worldX + (r1 - 0.5) * (size - 12);
        const pz = worldZ + (r2 - 0.5) * (size - 12);
        if (Math.hypot(px, pz) < 12) continue;
        const py = G.WorldTerrain.getHeightAt(px, pz);
        if (py < -0.9) continue;

        const isEpic = r1 > 0.68;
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

      this.scene.add(group);
      return group;
    },
    removeChunkChests: function (chunkKey) {
      this.chests = this.chests.filter(function (ch) {
        return ch.chunkKey !== chunkKey;
      });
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
