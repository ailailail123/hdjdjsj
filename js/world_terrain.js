(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  function hash2D(x, z) {
    const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function valueNoise(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = hash2D(ix, iz);
    const b = hash2D(ix + 1, iz);
    const c = hash2D(ix, iz + 1);
    const d = hash2D(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }

  function fbm(x, z) {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    for (let i = 0; i < 4; i++) {
      val += amp * (valueNoise(x * freq, z * freq) * 2 - 1);
      freq *= 2.05;
      amp *= 0.5;
    }
    return val;
  }

  G.WorldTerrain = {
    chunks: {},
    scene: null,
    waterMesh: null,
    init: function (scene) {
      this.scene = scene;
      const waterGeo = new THREE.PlaneGeometry(460, 460);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.72,
        roughness: 0.15,
        metalness: 0.35
      });
      this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
      this.waterMesh.position.y = -1.6;
      this.waterMesh.receiveShadow = true;
      scene.add(this.waterMesh);
    },
    getBiomeAt: function (x, z) {
      const dist = Math.hypot(x, z);
      if (dist < 52) return G.CONFIG.BIOMES[0]; // Sakura Plains starter zone
      const n = valueNoise(x * 0.006 + 10.3, z * 0.006 - 5.7);
      if (n < 0.22) return G.CONFIG.BIOMES[1]; // Crystal Valley
      if (n < 0.44) return G.CONFIG.BIOMES[2]; // Azure Mist Forest
      if (n < 0.68) return G.CONFIG.BIOMES[0]; // Sakura Plains
      if (n < 0.85) return G.CONFIG.BIOMES[3]; // Ember Highlands
      return G.CONFIG.BIOMES[4]; // Forgotten Sky Ruins
    },
    getHeightAt: function (x, z) {
      const dist = Math.hypot(x, z);
      // Flat starter shrine plateau near origin
      if (dist < 18) return 0.2;
      const flatten = Math.min(1, (dist - 18) / 28);
      const h1 = fbm(x * 0.012, z * 0.012) * 10.5;
      const h2 = fbm(x * 0.045 + 31, z * 0.045 - 17) * 2.2;
      let h = (h1 + h2 + 1.8) * flatten;
      if (h < -2.2) h = -2.2;
      return h;
    },
    buildChunk: function (cx, cz) {
      const key = cx + ',' + cz;
      if (this.chunks[key]) return;
      const size = G.CONFIG.CHUNK_SIZE;
      const segs = G.CONFIG.CHUNK_SEGMENTS;
      const geo = new THREE.PlaneGeometry(size, size, segs, segs);
      geo.rotateX(-Math.PI / 2);

      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const worldOffsetX = cx * size;
      const worldOffsetZ = cz * size;

      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i) + worldOffsetX;
        const vz = pos.getZ(i) + worldOffsetZ;
        const h = this.getHeightAt(vx, vz);
        pos.setY(i, h);

        const biome = this.getBiomeAt(vx, vz);
        let r = biome.ground[0];
        let g = biome.ground[1];
        let b = biome.ground[2];
        // Slight height shading for anime depth
        const shade = Math.max(0.75, Math.min(1.22, 0.92 + h * 0.025));
        if (h < -1.0) {
          // Sandy/stone shore
          r = 0.72; g = 0.66; b = 0.52;
        } else {
          r *= shade; g *= shade; b *= shade;
        }
        colors[i * 3] = Math.min(1, r);
        colors[i * 3 + 1] = Math.min(1, g);
        colors[i * 3 + 2] = Math.min(1, b);
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mat = new THREE.MeshToonMaterial({
        vertexColors: true,
        gradientMap: G.CharacterBuilder.getToonGradient()
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(worldOffsetX, 0, worldOffsetZ);
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      const propsGroup = G.WorldProps ? G.WorldProps.populateChunk(cx, cz, size) : null;
      this.chunks[key] = { mesh: mesh, propsGroup: propsGroup };
    },
    update: function (playerPos) {
      if (!playerPos || !this.scene) return;
      const preset = G.CONFIG.QUALITY_PRESETS[G.state.quality] || G.CONFIG.QUALITY_PRESETS.medium;
      const radius = preset.viewRadius;
      const size = G.CONFIG.CHUNK_SIZE;
      const pcx = Math.round(playerPos.x / size);
      const pcz = Math.round(playerPos.z / size);

      if (this.waterMesh) {
        this.waterMesh.position.x = playerPos.x;
        this.waterMesh.position.z = playerPos.z;
      }

      const needed = {};
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
          const cx = pcx + dx;
          const cz = pcz + dz;
          const key = cx + ',' + cz;
          needed[key] = true;
          if (!this.chunks[key]) {
            this.buildChunk(cx, cz);
          }
        }
      }

      // Unload far chunks to keep Safari/iPad memory clean
      const keys = Object.keys(this.chunks);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (!needed[k]) {
          const ch = this.chunks[k];
          this.scene.remove(ch.mesh);
          ch.mesh.geometry.dispose();
          ch.mesh.material.dispose();
          if (ch.propsGroup) {
            ch.propsGroup.traverse(function (obj) {
              if (obj.geometry) obj.geometry.dispose();
              if (obj.material) {
                if (Array.isArray(obj.material)) obj.material.forEach(function (m) { m.dispose(); });
                else obj.material.dispose();
              }
            });
            this.scene.remove(ch.propsGroup);
          }
          if (G.WorldProps) G.WorldProps.removeChunkChests(k);
          delete this.chunks[k];
        }
      }
    }
  };
})();
