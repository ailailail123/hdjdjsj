(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  /**
   * ==========================================================
   * ملف الشخصيات الرئيسية المخصصة (البطل + الشخصية المرافقة)
   * ضع هنا روابط ملفات الـ 3D (.glb) أو الصور (.png / .webp)
   * مثال: modelUrl: 'models/hero.glb'  أو  imageUrl: 'images/hero.png'
   * ==========================================================
   */
  G.CUSTOM_CHARACTERS = {
    hero: {
      name: 'البطل',
      modelUrl: '',   // مثال: 'models/hero.glb'
      imageUrl: '',   // مثال: 'images/hero.png'
      scale: 1.0,
      yOffset: 0
    },
    companion: {
      name: 'الرفيق',
      modelUrl: '',   // مثال: 'models/companion.glb'
      imageUrl: '',   // مثال: 'images/companion.png'
      scale: 1.0,
      yOffset: 0
    }
  };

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
        // Fallback if image path not found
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

  G.CustomCharLoader = {
    mixers: [],

    buildSlot: function (slotKey, scene) {
      const cfg = G.CUSTOM_CHARACTERS[slotKey] || {};
      const fallbackColor = slotKey === 'hero' ? 0x38bdf8 : 0xf472b6;
      const scale = cfg.scale || 1.0;

      // 1. If 3D GLB model URL is provided
      if (cfg.modelUrl && typeof THREE.GLTFLoader !== 'undefined') {
        const container = new THREE.Group();
        const rig = { root: container, mixer: null, actions: {} };
        const placeholder = createEmptySlotPlaceholder(fallbackColor);
        container.add(placeholder.root);

        const loader = new THREE.GLTFLoader();
        loader.load(
          cfg.modelUrl,
          function (gltf) {
            container.remove(placeholder.root);
            const model = gltf.scene;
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
            }
          },
          undefined,
          function () {
            // Keep placeholder on load failure
          }
        );

        if (scene) scene.add(container);
        return rig;
      }

      // 2. If 2D Anime Image URL is provided
      if (cfg.imageUrl) {
        const rig = createImageCharacterMesh(cfg.imageUrl, scale, cfg.yOffset, fallbackColor);
        if (scene) scene.add(rig.root);
        return rig;
      }

      // 3. Default High-Detail 170cm Sculpted Anime Girl Hero & Companion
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

    update: function (dt, camera) {
      for (let i = 0; i < this.mixers.length; i++) {
        this.mixers[i].update(dt);
      }
      // Face 2D character images smoothly toward camera if used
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
