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

  const WATER_VERT = `
    uniform float uTime;
    varying vec3 vWorldPos;
    void main() {
      vec3 pos = position;
      vec4 wp = modelMatrix * vec4(pos, 1.0);
      float wave = sin(wp.x * 0.45 + uTime * 2.2) * 0.06 + cos(wp.z * 0.55 - uTime * 1.7) * 0.06;
      wp.y += wave;
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const WATER_FRAG = `
    uniform float uTime;
    uniform vec3 uPlayerPos;
    uniform vec3 uSunColor;
    varying vec3 vWorldPos;
    void main() {
      float w1 = sin(vWorldPos.x * 0.9 + uTime * 2.4) * cos(vWorldPos.z * 0.8 - uTime * 1.9);
      float w2 = sin((vWorldPos.x + vWorldPos.z) * 1.4 - uTime * 3.1);
      float caustic = smoothstep(0.35, 0.95, (w1 + w2) * 0.5 + 0.5);

      vec3 normal = normalize(vec3(
        cos(vWorldPos.x * 0.9 + uTime * 2.4) * 0.14,
        1.0,
        sin(vWorldPos.z * 0.8 - uTime * 1.9) * 0.14
      ));
      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0);

      vec3 deepCol = vec3(0.02, 0.22, 0.46);
      vec3 glowCol = vec3(0.14, 0.70, 0.96);
      vec3 skyRefl = vec3(0.55, 0.85, 1.0);
      vec3 col = mix(deepCol, glowCol, 0.32 + caustic * 0.44);
      col = mix(col, skyRefl, fresnel * 0.62);

      vec3 sunDir = normalize(vec3(0.45, 0.75, 0.35));
      vec3 halfVec = normalize(sunDir + viewDir);
      float spec = pow(max(dot(normal, halfVec), 0.0), 64.0);
      col += uSunColor * (pow(caustic, 3.0) * 0.35 + spec * 1.25);

      float distP = length(vWorldPos.xz - uPlayerPos.xz);
      float reflMask = exp(-distP * 0.42);
      float rippleRing = sin(distP * 4.5 - uTime * 6.0) * 0.5 + 0.5;
      col += vec3(0.45, 0.88, 1.0) * reflMask * (0.38 + rippleRing * 0.25);

      gl_FragColor = vec4(col, 0.82);
    }
  `;

  G.WorldTerrain = {
    chunks: {},
    scene: null,
    waterMesh: null,
    waterMat: null,

    init: function (scene) {
      this.scene = scene;
      const waterNormals = G.Textures ? G.Textures.get('waterNormal') : null;
      if (typeof THREE.Water !== 'undefined' && waterNormals) {
        const waterGeo = new THREE.PlaneGeometry(520, 520);
        this.waterMesh = new THREE.Water(waterGeo, {
          textureWidth: 256,
          textureHeight: 256,
          waterNormals: waterNormals,
          alpha: 0.92,
          sunDirection: new THREE.Vector3(0.45, 0.75, 0.35),
          sunColor: 0xfff5e4,
          waterColor: 0x065f86,
          distortionScale: 2.8,
          fog: scene.fog !== undefined
        });
        const origOnBeforeRender = this.waterMesh.onBeforeRender;
        let waterFrame = 0;
        this.waterMesh.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
          waterFrame++;
          if (waterFrame % 3 !== 1) return;
          if (origOnBeforeRender) origOnBeforeRender.call(this, renderer, scene, camera, geometry, material, group);
        };
        this.waterMesh.rotation.x = -Math.PI / 2;
        this.waterMesh.position.y = -0.85;
        scene.add(this.waterMesh);
      } else {
        const waterGeo = new THREE.PlaneGeometry(520, 520, 48, 48);
        waterGeo.rotateX(-Math.PI / 2);
        this.waterMat = new THREE.ShaderMaterial({
          vertexShader: WATER_VERT,
          fragmentShader: WATER_FRAG,
          transparent: true,
          uniforms: {
            uTime: { value: 0 },
            uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
            uSunColor: { value: new THREE.Color(0xfff5e4) }
          }
        });
        this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
        this.waterMesh.position.y = -0.85;
        scene.add(this.waterMesh);
      }
    },

    getNearestRegion: function (x, z) {
      let best = G.CONFIG.REGIONS[0];
      let bestD = Infinity;
      for (let i = 0; i < G.CONFIG.REGIONS.length; i++) {
        const reg = G.CONFIG.REGIONS[i];
        const d = Math.hypot(x - reg.cx, z - reg.cz);
        if (d < bestD) {
          bestD = d;
          best = reg;
        }
      }
      return { region: best, dist: bestD };
    },

    getBiomeAt: function (x, z) {
      const info = this.getNearestRegion(x, z);
      const reg = info.region;
      const inCity = info.dist < 220;
      return {
        id: reg.id,
        name: inCity ? reg.name : reg.regionName,
        ground: reg.ground,
        fog: reg.fog,
        region: reg,
        inCity: inCity
      };
    },

    getRiverCenterZ: function (x) {
      return 34.0 + Math.sin(x * 0.055) * 6.5;
    },

    isOnCityRoad: function (x, z, reg) {
      const lx = x - reg.cx;
      const lz = z - reg.cz;
      const dist = Math.hypot(lx, lz);
      if (dist > 225) return false;
      // 40-meter grid avenues + Main Cross Avenues + Ring Roads
      if (Math.abs(lx) < 5.0 || Math.abs(lz) < 5.0) return true;
      if (Math.abs(Math.abs(lx) % 56 - 28) < 3.0 && dist < 200) return true;
      if (Math.abs(Math.abs(lz) % 56 - 28) < 3.0 && dist < 200) return true;
      if (Math.abs(dist - 120) < 4.5 || Math.abs(dist - 205) < 4.5) return true;
      if (dist < 24) return true;
      return false;
    },

    isOnVillageRoad: function (x, z) {
      const info = this.getNearestRegion(x, z);
      return this.isOnCityRoad(x, z, info.region);
    },

    getHeightAt: function (x, z) {
      const bound = G.CONFIG.WORLD_HALF_SIZE;
      const edgeDist = Math.max(Math.abs(x), Math.abs(z));
      // Island ocean drop-off at map border (Erangel-style bounded continent)
      if (edgeDist > bound - 80) {
        const t = Math.min(1, (edgeDist - (bound - 80)) / 80);
        return 0.25 - t * 4.5;
      }

      const info = this.getNearestRegion(x, z);
      const reg = info.region;
      const d = info.dist;

      // Carve river in Capital Sakura region
      if (reg.id === 'sakura' && d < 180) {
        const riverZ = this.getRiverCenterZ(x);
        const riverDist = Math.abs(z - riverZ);
        if (riverDist < 6.0) {
          return 0.25 - (1 - riverDist / 6.0) * 2.4;
        }
      }

      // Massive flat-to-gentle City Plateau for each of the 6 Mega-Cities (radius 220m!)
      if (d < 215) return 0.25;

      const flatten = Math.min(1, (d - 215) / 55);
      let h = 0;
      if (reg.id === 'snow') {
        // Steep alpine mountain peaks
        h = (Math.abs(fbm(x * 0.009, z * 0.009)) * 26.0 + fbm(x * 0.03, z * 0.03) * 4.0);
      } else if (reg.id === 'desert') {
        // Smooth sweeping sand dunes
        h = Math.sin(x * 0.025 + z * 0.015) * 4.5 + fbm(x * 0.014, z * 0.014) * 6.5 + 1.5;
      } else if (reg.id === 'volcanic') {
        // Jagged basalt ridges
        h = Math.abs(fbm(x * 0.016, z * 0.016)) * 18.0 - 1.0;
      } else if (reg.id === 'crystal') {
        // Terraced crystal plateaus
        const raw = fbm(x * 0.012, z * 0.012) * 14.0 + 3.0;
        h = Math.round(raw / 3.0) * 3.0;
      } else {
        // Forest & Sakura rolling hills
        h = fbm(x * 0.011, z * 0.011) * 11.0 + fbm(x * 0.04, z * 0.04) * 2.2 + 1.8;
      }

      let finalH = h * flatten + 0.25 * (1 - flatten);
      if (finalH < -2.2) finalH = -2.2;
      return finalH;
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
        const shade = Math.max(0.75, Math.min(1.25, 0.92 + h * 0.02));

        if (this.isOnCityRoad(vx, vz, biome.region) && h > -0.4) {
          r = 0.58; g = 0.55; b = 0.50;
        } else if (h < -0.5) {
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

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: G.Textures ? G.Textures.get('terrain') : null,
        normalMap: G.Textures ? G.Textures.get('terrainNormal') : null,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughness: 0.90,
        metalness: 0.02,
        envMapIntensity: 0.22
      });
      mat.onBeforeCompile = function (shader) {
        shader.vertexShader = 'varying vec3 vTerrainWPos;\nvarying vec3 vTerrainWNorm;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vec4 twp = modelMatrix * vec4(transformed, 1.0);
           vTerrainWPos = twp.xyz;
           vTerrainWNorm = normalize(mat3(modelMatrix) * objectNormal);`
        );
        shader.fragmentShader = [
          'varying vec3 vTerrainWPos;',
          'varying vec3 vTerrainWNorm;',
          'float tHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float tNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(tHash(i), tHash(i+vec2(1.0,0.0)), f.x), mix(tHash(i+vec2(0.0,1.0)), tHash(i+vec2(1.0,1.0)), f.x), f.y); }'
        ].join('\n') + '\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float nMacro = tNoise(vTerrainWPos.xz * 0.045);
           float nMid = tNoise(vTerrainWPos.xz * 0.28);
           float nFine = tNoise(vTerrainWPos.xz * 1.45);
           float orgShade = 0.80 + nMacro * 0.24 + nMid * 0.10 + (nFine - 0.5) * 0.08;
           diffuseColor.rgb *= orgShade;

           // Steep cliff & mountain rock strata blending
           float slope = 1.0 - clamp(vTerrainWNorm.y, 0.0, 1.0);
           float rockMask = smoothstep(0.14, 0.36, slope);
           float strata = sin(vTerrainWPos.y * 2.6 + nMid * 3.0) * 0.5 + 0.5;
           vec3 rockCol = mix(vec3(0.24, 0.23, 0.22), vec3(0.42, 0.40, 0.38), strata * 0.6 + nFine * 0.4);
           diffuseColor.rgb = mix(diffuseColor.rgb, rockCol, rockMask * 0.88);

           // Wet shoreline darkening near water level (-0.85m)
           float wetMask = 1.0 - smoothstep(-0.95, -0.20, vTerrainWPos.y);
           diffuseColor.rgb *= mix(1.0, 0.58, wetMask);`
        );
      };

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(worldOffsetX, 0, worldOffsetZ);
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      const propsGroup = G.WorldProps ? G.WorldProps.populateChunk(cx, cz, size) : null;
      this.chunks[key] = { mesh: mesh, propsGroup: propsGroup };
    },


    preloadAround: function (playerPos, onProgress) {
      const self = this;
      return new Promise(function (resolve) {
        const preset = G.CONFIG.QUALITY_PRESETS[G.state.quality] || G.CONFIG.QUALITY_PRESETS.medium;
        const radius = preset.viewRadius;
        const size = G.CONFIG.CHUNK_SIZE;
        const maxChunk = Math.ceil(G.CONFIG.WORLD_HALF_SIZE / size);
        const pcx = Math.round(playerPos.x / size);
        const pcz = Math.round(playerPos.z / size);
        const queue = [];
        for (let dx = -radius; dx <= radius; dx++) {
          for (let dz = -radius; dz <= radius; dz++) {
            const cx = pcx + dx;
            const cz = pcz + dz;
            if (Math.abs(cx) > maxChunk || Math.abs(cz) > maxChunk) continue;
            if (!self.chunks[cx + ',' + cz]) queue.push({ cx: cx, cz: cz, d2: dx * dx + dz * dz });
          }
        }
        queue.sort(function (a, b) { return a.d2 - b.d2; });
        const total = queue.length || 1;
        let idx = 0;
        function step() {
          if (idx >= queue.length) {
            if (onProgress) onProgress(1);
            resolve();
            return;
          }
          self.buildChunk(queue[idx].cx, queue[idx].cz);
          idx++;
          if (onProgress) onProgress(idx / total);
          requestAnimationFrame(step);
        }
        step();
      });
    },

    update: function (playerPos, timeSec) {
      if (!playerPos || !this.scene) return;
      if (this.waterMesh && this.waterMesh.material && this.waterMesh.material.uniforms && this.waterMesh.material.uniforms['time']) {
        this.waterMesh.material.uniforms['time'].value = (timeSec || 0) * 0.55;
        if (G.Lighting && G.Lighting.sunDirVec && this.waterMesh.material.uniforms['sunDirection']) {
          this.waterMesh.material.uniforms['sunDirection'].value.copy(G.Lighting.sunDirVec);
        }
      } else if (this.waterMat) {
        this.waterMat.uniforms.uTime.value = timeSec || 0;
        this.waterMat.uniforms.uPlayerPos.value.copy(playerPos);
      }

      const preset = G.CONFIG.QUALITY_PRESETS[G.state.quality] || G.CONFIG.QUALITY_PRESETS.medium;
      const radius = preset.viewRadius;
      const size = G.CONFIG.CHUNK_SIZE;
      const maxChunk = Math.ceil(G.CONFIG.WORLD_HALF_SIZE / size);
      const pcx = Math.round(playerPos.x / size);
      const pcz = Math.round(playerPos.z / size);

      if (this.waterMesh) {
        this.waterMesh.position.x = playerPos.x;
        this.waterMesh.position.z = playerPos.z;
      }

      const needed = {};
      const missing = [];
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
          const cx = pcx + dx;
          const cz = pcz + dz;
          if (Math.abs(cx) > maxChunk || Math.abs(cz) > maxChunk) continue;
          const key = cx + ',' + cz;
          needed[key] = true;
          if (!this.chunks[key]) {
            missing.push({ cx: cx, cz: cz, d2: dx * dx + dz * dz });
          }
        }
      }
      if (missing.length > 0) {
        missing.sort(function (a, b) { return a.d2 - b.d2; });
        // Time-sliced: build at most 1 chunk per frame to eliminate stutter!
        this.buildChunk(missing[0].cx, missing[0].cz);
      }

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
              if (obj.userData && obj.userData.sharedAsset) return;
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
