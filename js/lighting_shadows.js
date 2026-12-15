(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  function makeCanvasTex(size, drawFn, repeatX, repeatY, isLinear) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || 1);
    tex.encoding = isLinear ? THREE.LinearEncoding : THREE.sRGBEncoding;
    tex.anisotropy = 8;
    return tex;
  }

  function makeNormalTex(size, heightFn, strength, repeatX, repeatY) {
    const h = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        h[y * size + x] = heightFn(x, y, size);
      }
    }
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;

    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const dx = (h[y * size + xp] - h[y * size + xm]) * strength;
        const dy = (h[yp * size + x] - h[ym * size + x]) * strength;
        let nx = -dx;
        let ny = -dy;
        let nz = 1.0;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nx /= len; ny /= len; nz /= len;
        const idx = (y * size + x) * 4;
        data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || 1);
    tex.encoding = THREE.LinearEncoding;
    tex.anisotropy = 8;
    return tex;
  }

  function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  G.Textures = {
    cache: {},
    init: function () {
      // 1. Roof Shingles Albedo + Normal
      this.cache.roof = makeCanvasTex(256, function (ctx, s) {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(0, 0, s, s);
        const rows = 8, cols = 6;
        const rh = s / rows, cw = s / cols;
        for (let r = 0; r < rows; r++) {
          const offset = (r % 2) * (cw * 0.5);
          for (let c = -1; c <= cols; c++) {
            const x = c * cw + offset;
            const y = r * rh;
            ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.14)';
            ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
            ctx.strokeStyle = 'rgba(15,23,42,0.34)';
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y, cw, rh);
          }
        }
      }, 3, 3);

      this.cache.roofNormal = makeNormalTex(256, function (x, y, s) {
        const rows = 8, cols = 6;
        const rh = s / rows, cw = s / cols;
        const r = Math.floor(y / rh);
        const off = (r % 2) * (cw * 0.5);
        const lx = ((x + off) % cw) / cw;
        const ly = (y % rh) / rh;
        const bevel = Math.min(lx, 1 - lx, ly, 1 - ly);
        return Math.min(1, bevel * 4.5) * 0.8 + ly * 0.2;
      }, 2.8, 3, 3);

      // 2. Stone Masonry Albedo + Normal
      this.cache.stone = makeCanvasTex(256, function (ctx, s) {
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(0, 0, s, s);
        const rows = 6, cols = 4;
        const rh = s / rows, cw = s / cols;
        for (let r = 0; r < rows; r++) {
          const off = (r % 2) * (cw * 0.5);
          for (let c = -1; c <= cols; c++) {
            const x = c * cw + off;
            const y = r * rh;
            ctx.fillStyle = ((r * 3 + c) % 3 === 0) ? 'rgba(255,255,255,0.18)' : 'rgba(30,41,59,0.15)';
            ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
            ctx.strokeStyle = 'rgba(15,23,42,0.38)';
            ctx.lineWidth = 3;
            ctx.strokeRect(x, y, cw, rh);
          }
        }
      }, 2, 2);

      this.cache.stoneNormal = makeNormalTex(256, function (x, y, s) {
        const rows = 6, cols = 4;
        const rh = s / rows, cw = s / cols;
        const r = Math.floor(y / rh);
        const off = (r % 2) * (cw * 0.5);
        const lx = ((x + off) % cw) / cw;
        const ly = (y % rh) / rh;
        const edge = Math.min(lx, 1 - lx, ly, 1 - ly);
        return (edge < 0.08 ? 0.15 : 0.85) + hash2(x * 0.2, y * 0.2) * 0.12;
      }, 3.2, 2, 2);

      // 3. Half-Timbered Wall Albedo + Normal
      this.cache.wall = makeCanvasTex(256, function (ctx, s) {
        ctx.fillStyle = '#dcdcdc';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 600; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(148,163,184,0.14)' : 'rgba(255,255,255,0.22)';
          ctx.fillRect((i * 73) % s, (i * 137) % s, 4, 4);
        }
        ctx.fillStyle = 'rgba(74, 50, 34, 0.28)';
        ctx.fillRect(0, 0, s, 14);
        ctx.fillRect(0, s / 2 - 7, s, 14);
        ctx.fillRect(0, s - 14, s, 14);
        ctx.fillRect(s / 2 - 6, 0, 12, s);
      }, 1, 1);

      this.cache.wallNormal = makeNormalTex(256, function (x, y, s) {
        const isBeam = (y < 14 || y > s - 14 || Math.abs(y - s / 2) < 7 || Math.abs(x - s / 2) < 6);
        return (isBeam ? 0.92 : 0.45) + hash2(x * 0.35, y * 0.35) * 0.15;
      }, 2.2, 1, 1);

      // 4. Wood Planks Albedo + Normal
      this.cache.wood = makeCanvasTex(256, function (ctx, s) {
        ctx.fillStyle = '#d6a87c';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 8; i++) {
          const y = i * (s / 8);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(120,53,15,0.16)' : 'rgba(255,255,255,0.12)';
          ctx.fillRect(0, y, s, s / 8 - 2);
          ctx.fillStyle = 'rgba(69,26,3,0.42)';
          ctx.fillRect(0, y + s / 8 - 2, s, 2);
        }
      }, 2, 2);

      this.cache.woodNormal = makeNormalTex(256, function (x, y, s) {
        const plankH = s / 8;
        const py = (y % plankH) / plankH;
        const gap = py > 0.9 ? 0.1 : 0.75;
        const grain = Math.sin(x * 0.18 + Math.sin(y * 0.6) * 1.5) * 0.12;
        return gap + grain;
      }, 2.6, 2, 2);

      // 5. Realistic Organic Terrain Albedo + High-Relief Normal (512x512 seamless)
      this.cache.terrain = makeCanvasTex(512, function (ctx, s) {
        ctx.fillStyle = '#d4d8d2';
        ctx.fillRect(0, 0, s, s);
        // Organic soil & foliage patches
        for (let i = 0; i < 6500; i++) {
          const px = (i * 73 + (i % 17) * 19) % s;
          const py = (i * 137 + (i % 23) * 13) % s;
          ctx.fillStyle = (i % 3 === 0) ? 'rgba(20,30,20,0.12)' : ((i % 3 === 1) ? 'rgba(255,255,255,0.12)' : 'rgba(90,100,80,0.09)');
          ctx.fillRect(px, py, 2 + (i % 3), 5 + (i % 6));
        }
      }, 16, 16);

      this.cache.terrainNormal = makeNormalTex(512, function (x, y, s) {
        const u = (x / s) * Math.PI * 2;
        const v = (y / s) * Math.PI * 2;
        const macro = Math.sin(u * 6) * Math.cos(v * 6) * 0.30;
        const mid = Math.sin(u * 18 + Math.cos(v * 14)) * 0.25;
        const micro = hash2(Math.floor(x * 0.5), Math.floor(y * 0.5)) * 0.35 + hash2(x, y) * 0.20;
        return macro + mid + micro;
      }, 2.6, 16, 16);

      // 5b. Seamless Procedural Water Normal Map (512x512) for THREE.Water
      this.cache.waterNormal = makeNormalTex(512, function (x, y, s) {
        const u = (x / s) * Math.PI * 2;
        const v = (y / s) * Math.PI * 2;
        const w1 = Math.sin(u * 4 + Math.cos(v * 3) * 0.8) * 0.4;
        const w2 = Math.cos(v * 5 - Math.sin(u * 4) * 0.7) * 0.35;
        const w3 = Math.sin((u + v) * 8) * 0.15;
        const w4 = Math.cos((u - v) * 11) * 0.10;
        return w1 + w2 + w3 + w4;
      }, 2.4, 4, 4);

      // 6. Soft Radial Glow Sprite Texture
      this.cache.glow = makeCanvasTex(128, function (ctx, s) {
        const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
      }, 1, 1);
    },
    get: function (name) {
      return this.cache[name] || null;
    }
  };

  const SKY_VERT = `
    varying vec3 vWorldDir;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldDir = position;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const SKY_FRAG = `
    uniform vec3 uTopColor;
    uniform vec3 uHorizonColor;
    uniform vec3 uSunDir;
    uniform float uTime;
    varying vec3 vWorldDir;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }

    void main() {
      vec3 dir = normalize(vWorldDir);
      float h = clamp(dir.y, 0.0, 1.0);
      vec3 sky = mix(uHorizonColor, uTopColor, pow(h, 0.58));

      // Glowing Anime Sun Disc & Atmospheric Scattering
      float sunAmt = max(0.0, dot(dir, normalize(uSunDir)));
      sky += vec3(1.0, 0.88, 0.65) * pow(sunAmt, 14.0) * 0.28;
      sky += vec3(1.0, 0.96, 0.86) * smoothstep(0.996, 0.9994, sunAmt) * 0.65;

      // Multi-layered Stylized Anime Clouds
      if (dir.y > 0.03) {
        vec2 uv = dir.xz / (dir.y + 0.16) * 1.35 + vec2(uTime * 0.014, uTime * 0.007);
        float c = noise(uv) * 0.55 + noise(uv * 2.4) * 0.30 + noise(uv * 5.1) * 0.15;
        float cloudMask = smoothstep(0.52, 0.74, c) * smoothstep(0.03, 0.24, dir.y);
        vec3 cloudCol = mix(vec3(0.86, 0.91, 0.99), vec3(1.0, 0.99, 0.96), smoothstep(0.55, 0.8, c));
        sky = mix(sky, cloudCol * 0.90, cloudMask * 0.68);
      }

      gl_FragColor = vec4(sky, 1.0);
    }
  `;

  G.Lighting = {
    sunLight: null,
    hemiLight: null,
    rimLight: null,
    skyMesh: null,
    skyMat: null,
    physSky: null,
    sunDirVec: new THREE.Vector3(0.4, 0.7, 0.3),
    timeOfDay: 0.25,

    init: function (scene, qualityKey, renderer) {
      G.Textures.init();
      const preset = G.CONFIG.QUALITY_PRESETS[qualityKey] || G.CONFIG.QUALITY_PRESETS.medium;

      // Procedural Sky Environment Map for PBR Reflections
      if (renderer && THREE.PMREMGenerator) {
        try {
          const pmrem = new THREE.PMREMGenerator(renderer);
          const envScene = new THREE.Scene();
          envScene.background = new THREE.Color(0x3b6ea5);
          const envLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.45);
          envScene.add(envLight);
          const envRT = pmrem.fromScene(envScene, 0.04);
          scene.environment = envRT.texture;
          pmrem.dispose();
        } catch (e) {}
      }

      this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x2d3a2d, 0.46);
      scene.add(this.hemiLight);

      this.sunLight = new THREE.DirectionalLight(0xfff2dc, 1.05);
      this.sunLight.position.set(45, 75, 35);
      this.sunLight.castShadow = preset.shadows;
      this.sunLight.shadow.mapSize.width = preset.shadowMapSize;
      this.sunLight.shadow.mapSize.height = preset.shadowMapSize;
      this.sunLight.shadow.camera.near = 5;
      this.sunLight.shadow.camera.far = 200;
      const d = 56;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      scene.add(this.sunLight);
      scene.add(this.sunLight.target);

      this.rimLight = new THREE.DirectionalLight(0x60a5fa, 0.28);
      this.rimLight.position.set(-40, 25, -40);
      scene.add(this.rimLight);

      // Official Three.js Physical Sky (Sky.js) when loaded
      if (typeof THREE.Sky !== 'undefined') {
        this.physSky = new THREE.Sky();
        this.physSky.scale.setScalar(4500);
        const skyUniforms = this.physSky.material.uniforms;
        skyUniforms['turbidity'].value = 6.5;
        skyUniforms['rayleigh'].value = 2.1;
        skyUniforms['mieCoefficient'].value = 0.005;
        skyUniforms['mieDirectionalG'].value = 0.82;
        skyUniforms['sunPosition'].value.set(45, 75, 35);
        scene.add(this.physSky);
      }

      // Fallback Anime Gradient SkyDome with Moving Clouds
      this.skyMat = new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTopColor: { value: new THREE.Color(0x1d4ed8) },
          uHorizonColor: { value: new THREE.Color(0x93c5fd) },
          uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3) },
          uTime: { value: 0 }
        }
      });
      this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(235, 24, 16), this.skyMat);
      if (this.physSky) this.skyMesh.visible = false;
      scene.add(this.skyMesh);

      scene.fog = new THREE.FogExp2(0x93c5fd, 0.0036);
      scene.background = new THREE.Color(0x87cefa);
    },

    applyQuality: function (qualityKey) {
      const preset = G.CONFIG.QUALITY_PRESETS[qualityKey] || G.CONFIG.QUALITY_PRESETS.medium;
      if (!this.sunLight) return;
      this.sunLight.castShadow = preset.shadows;
      if (this.sunLight.shadow.mapSize.width !== preset.shadowMapSize) {
        this.sunLight.shadow.mapSize.width = preset.shadowMapSize;
        this.sunLight.shadow.mapSize.height = preset.shadowMapSize;
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
    },

    update: function (dt, playerPos, scene, biomeFogHex, timeSec) {
      this.timeOfDay = (this.timeOfDay + dt / G.CONFIG.DAY_CYCLE_SECONDS) % 1;
      const angle = this.timeOfDay * Math.PI * 2;
      const sunY = Math.sin(angle) * 75 + 22;
      const sunX = Math.cos(angle) * 65;

      if (this.sunLight && playerPos) {
        this.sunLight.position.set(playerPos.x + sunX, Math.max(18, sunY), playerPos.z + 35);
        this.sunLight.target.position.set(playerPos.x, playerPos.y, playerPos.z);
        this.sunLight.target.updateMatrixWorld();

        const dayFactor = Math.max(0, Math.min(1, (Math.sin(angle) + 0.3) / 1.3));
        const sunCol = new THREE.Color().setHSL(0.11 - (1 - dayFactor) * 0.05, 0.65, 0.55 + dayFactor * 0.35);
        this.sunLight.color.copy(sunCol);
        this.sunLight.intensity = 0.55 + dayFactor * 0.62;
        this.hemiLight.intensity = 0.30 + dayFactor * 0.26;

        const targetHorizon = new THREE.Color(biomeFogHex || 0x93c5fd).lerp(new THREE.Color(0x0b1026), (1 - dayFactor) * 0.74);
        const targetTop = new THREE.Color(0x1e40af).lerp(new THREE.Color(0x030712), (1 - dayFactor) * 0.82);

        scene.fog.color.lerp(targetHorizon, 0.04);
        this.sunDirVec.set(sunX, Math.max(18, sunY), 35).normalize();
        if (this.physSky && this.physSky.material && this.physSky.material.uniforms) {
          this.physSky.position.copy(playerPos);
          this.physSky.material.uniforms['sunPosition'].value.copy(this.sunDirVec);
        }
        if (this.skyMesh && this.skyMat) {
          this.skyMesh.position.copy(playerPos);
          this.skyMat.uniforms.uHorizonColor.value.copy(scene.fog.color);
          this.skyMat.uniforms.uTopColor.value.lerp(targetTop, 0.04);
          this.skyMat.uniforms.uSunDir.value.copy(this.sunDirVec);
          this.skyMat.uniforms.uTime.value = timeSec || 0;
        }
      }
    }
  };
})();
