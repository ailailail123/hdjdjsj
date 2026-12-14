(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  function makeCanvasTex(size, drawFn, repeatX, repeatY) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || 1);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 8;
    return tex;
  }

  G.Textures = {
    cache: {},
    init: function () {
      // 1. Anime Roof Shingles Texture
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
            ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)';
            ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
            ctx.strokeStyle = 'rgba(15,23,42,0.28)';
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y, cw, rh);
          }
        }
      }, 3, 3);

      // 2. Anime Stone Masonry Texture (Walls, Gates, Fountains)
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
            ctx.fillStyle = ((r * 3 + c) % 3 === 0) ? 'rgba(255,255,255,0.15)' : 'rgba(30,41,59,0.12)';
            ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
            ctx.strokeStyle = 'rgba(15,23,42,0.32)';
            ctx.lineWidth = 3;
            ctx.strokeRect(x, y, cw, rh);
          }
        }
      }, 2, 2);

      // 3. Half-Timbered Anime Building Wall Texture
      this.cache.wall = makeCanvasTex(256, function (ctx, s) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, s, s);
        // Subtle plaster grain
        for (let i = 0; i < 400; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(148,163,184,0.12)' : 'rgba(255,255,255,0.2)';
          ctx.fillRect((i * 73) % s, (i * 137) % s, 4, 4);
        }
        // Timber framing crossbeams
        ctx.fillStyle = 'rgba(74, 50, 34, 0.25)';
        ctx.fillRect(0, 0, s, 14);
        ctx.fillRect(0, s / 2 - 7, s, 14);
        ctx.fillRect(0, s - 14, s, 14);
        ctx.fillRect(s / 2 - 6, 0, 12, s);
      }, 1, 1);

      // 4. Warm Wood Planks Texture (Bridges, Stalls, Doors)
      this.cache.wood = makeCanvasTex(256, function (ctx, s) {
        ctx.fillStyle = '#d6a87c';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 8; i++) {
          const y = i * (s / 8);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(120,53,15,0.14)' : 'rgba(255,255,255,0.1)';
          ctx.fillRect(0, y, s, s / 8 - 2);
          ctx.fillStyle = 'rgba(69,26,3,0.35)';
          ctx.fillRect(0, y + s / 8 - 2, s, 2);
        }
      }, 2, 2);

      // 5. Terrain Micro-Detail Texture (Grass/Sand/Rock grain)
      this.cache.terrain = makeCanvasTex(512, function (ctx, s) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 2400; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)';
          ctx.fillRect((i * 53) % s, (i * 97) % s, 5, 5);
        }
      }, 10, 10);

      // 6. Soft Radial Glow Sprite Texture (Anime Bloom Halo)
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
      vec3 sky = mix(uHorizonColor, uTopColor, pow(h, 0.65));

      // Glowing Anime Sun Disc & Halo
      float sunAmt = max(0.0, dot(dir, normalize(uSunDir)));
      sky += vec3(1.0, 0.92, 0.72) * pow(sunAmt, 16.0) * 0.45;
      sky += vec3(1.0, 0.98, 0.90) * smoothstep(0.996, 0.999, sunAmt);

      // Stylized Moving Anime Clouds
      if (dir.y > 0.04) {
        vec2 uv = dir.xz / (dir.y + 0.18) * 1.4 + vec2(uTime * 0.015, uTime * 0.008);
        float c = noise(uv) * 0.6 + noise(uv * 2.3) * 0.4;
        float cloudMask = smoothstep(0.54, 0.72, c) * smoothstep(0.04, 0.25, dir.y);
        sky = mix(sky, vec3(1.0, 0.99, 0.98), cloudMask * 0.72);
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
    timeOfDay: 0.25,

    init: function (scene, qualityKey) {
      G.Textures.init();
      const preset = G.CONFIG.QUALITY_PRESETS[qualityKey] || G.CONFIG.QUALITY_PRESETS.medium;

      this.hemiLight = new THREE.HemisphereLight(0xbbe6ff, 0x3b4d3b, 0.78);
      scene.add(this.hemiLight);

      this.sunLight = new THREE.DirectionalLight(0xfff5e4, 1.5);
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

      this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.5);
      this.rimLight.position.set(-40, 25, -40);
      scene.add(this.rimLight);

      // Anime Gradient SkyDome with Moving Clouds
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
      this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(230, 20, 14), this.skyMat);
      scene.add(this.skyMesh);

      scene.fog = new THREE.FogExp2(0x93c5fd, 0.0038);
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
        this.sunLight.intensity = 0.78 + dayFactor * 0.85;
        this.hemiLight.intensity = 0.45 + dayFactor * 0.42;

        const targetHorizon = new THREE.Color(biomeFogHex || 0x93c5fd).lerp(new THREE.Color(0x0b1026), (1 - dayFactor) * 0.74);
        const targetTop = new THREE.Color(0x1e40af).lerp(new THREE.Color(0x030712), (1 - dayFactor) * 0.82);

        scene.fog.color.lerp(targetHorizon, 0.04);
        if (this.skyMesh && this.skyMat) {
          this.skyMesh.position.copy(playerPos);
          this.skyMat.uniforms.uHorizonColor.value.copy(scene.fog.color);
          this.skyMat.uniforms.uTopColor.value.lerp(targetTop, 0.04);
          this.skyMat.uniforms.uSunDir.value.set(sunX, Math.max(18, sunY), 35).normalize();
          this.skyMat.uniforms.uTime.value = timeSec || 0;
        }
      }
    }
  };
})();
