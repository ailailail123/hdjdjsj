(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  G.Lighting = {
    sunLight: null,
    hemiLight: null,
    rimLight: null,
    timeOfDay: 0.25, // 0..1 (0.25 = bright anime morning/noon)
    init: function (scene, qualityKey) {
      const preset = G.CONFIG.QUALITY_PRESETS[qualityKey] || G.CONFIG.QUALITY_PRESETS.medium;

      this.hemiLight = new THREE.HemisphereLight(0xa5d8ff, 0x3b4d3b, 0.72);
      scene.add(this.hemiLight);

      this.sunLight = new THREE.DirectionalLight(0xfff5e4, 1.45);
      this.sunLight.position.set(45, 75, 35);
      this.sunLight.castShadow = preset.shadows;
      this.sunLight.shadow.mapSize.width = preset.shadowMapSize;
      this.sunLight.shadow.mapSize.height = preset.shadowMapSize;
      this.sunLight.shadow.camera.near = 5;
      this.sunLight.shadow.camera.far = 190;
      const d = 52;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      scene.add(this.sunLight);
      scene.add(this.sunLight.target);

      this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.45);
      this.rimLight.position.set(-40, 25, -40);
      scene.add(this.rimLight);

      scene.fog = new THREE.FogExp2(0x93c5fd, 0.0042);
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
    update: function (dt, playerPos, scene, biomeFogHex) {
      this.timeOfDay = (this.timeOfDay + dt / G.CONFIG.DAY_CYCLE_SECONDS) % 1;
      const angle = this.timeOfDay * Math.PI * 2;
      const sunY = Math.sin(angle) * 75 + 22;
      const sunX = Math.cos(angle) * 65;

      if (this.sunLight && playerPos) {
        this.sunLight.position.set(playerPos.x + sunX, Math.max(18, sunY), playerPos.z + 35);
        this.sunLight.target.position.set(playerPos.x, playerPos.y, playerPos.z);
        this.sunLight.target.updateMatrixWorld();

        // Day/Sunset/Night color shift while keeping strong readable shadows
        const dayFactor = Math.max(0, Math.min(1, (Math.sin(angle) + 0.3) / 1.3));
        const sunCol = new THREE.Color().setHSL(0.11 - (1 - dayFactor) * 0.05, 0.65, 0.55 + dayFactor * 0.35);
        this.sunLight.color.copy(sunCol);
        this.sunLight.intensity = 0.75 + dayFactor * 0.85;
        this.hemiLight.intensity = 0.42 + dayFactor * 0.42;

        const targetBg = new THREE.Color(biomeFogHex || 0x87cefa).lerp(new THREE.Color(0x0b1026), (1 - dayFactor) * 0.72);
        scene.background.lerp(targetBg, 0.03);
        scene.fog.color.copy(scene.background);
      }
    }
  };
})();
