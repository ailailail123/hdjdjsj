(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  let renderer = null;
  let composer = null;
  let bloomPass = null;
  let motionBlurPass = null;
  let lastCamYaw = 0;
  let lastCamPitch = 0;
  let lastFrameCapTime = 0;
  let scene = null;
  let camera = null;
  let lastTime = 0;
  let fpsFrames = 0;
  let fpsTimer = 0;
  let hudTimer = 0;
  let lowFpsStreak = 0;
  let isRunning = false;
  let isPaused = false;

  G.PlayerEntity = {
    rig: null,
    pos: new THREE.Vector3(0, 2, 8),
    velY: 0,
    yaw: 0,
    grounded: false,
    walkPhase: 0,
    swingTimer: 0,

    init: function (sc) {
      this.pos.set(G.state.player.x || 0, G.state.player.y || 2, G.state.player.z || 8);
      this.rebuildMesh(sc);
    },

    rebuildMesh: function (sc) {
      const targetScene = sc || scene;
      if (!targetScene) return;
      if (this.rig && this.rig.root) {
        targetScene.remove(this.rig.root);
      }
      this.rig = G.CustomCharLoader.buildSlot('hero', targetScene);
      this.rig.root.position.copy(this.pos);
      this.rig.root.rotation.y = this.yaw;
    },

    jump: function () {
      if (this.grounded) {
        this.velY = G.CONFIG.JUMP_FORCE;
        this.grounded = false;
      }
    },

    update: function (dt, timeSec) {
      if (!this.rig) return;
      G.CharacterBuilder.animateBlink(this.rig, timeSec);

      const move = G.Controls.getMoveInput();
      const stats = G.Arsenal.getTotalStats();
      const isDashing = G.Combat && G.Combat.dashTimer > 0;
      const spd = isDashing ? G.CONFIG.DASH_SPEED : stats.speed;

      const camYaw = G.Controls.camYaw;
      const forwardX = -Math.sin(camYaw);
      const forwardZ = -Math.cos(camYaw);
      const rightX = Math.cos(camYaw);
      const rightZ = -Math.sin(camYaw);

      let moveDirX = rightX * move.x - forwardX * move.y;
      let moveDirZ = rightZ * move.x - forwardZ * move.y;

      if (isDashing && Math.hypot(moveDirX, moveDirZ) < 0.05) {
        moveDirX = Math.sin(this.yaw);
        moveDirZ = Math.cos(this.yaw);
      }

      const rawInputMag = Math.min(1, Math.hypot(move.x, move.y));
      const analog = isDashing ? 1.0 : Math.max(0.28, rawInputMag);
      const actualSpd = isDashing ? spd : spd * (0.36 + 0.64 * analog);
      const mag = Math.hypot(moveDirX, moveDirZ);
      if (mag > 0.05) {
        moveDirX /= mag;
        moveDirZ /= mag;
        const bound = G.CONFIG.WORLD_HALF_SIZE - 15;
        this.pos.x = Math.max(-bound, Math.min(bound, this.pos.x + moveDirX * actualSpd * dt));
        this.pos.z = Math.max(-bound, Math.min(bound, this.pos.z + moveDirZ * actualSpd * dt));
        if (G.WorldProps && G.WorldProps.resolveCollision) G.WorldProps.resolveCollision(this.pos, 0.48);
        this.yaw = Math.atan2(moveDirX, moveDirZ);
        this.rig.root.rotation.y = this.yaw;

        this.walkPhase += dt * (isDashing ? 17.5 : (5.4 + analog * 6.8));
        if (this.rig.leftLegPivot) {
          const s = Math.sin(this.walkPhase);
          this.rig.leftLegPivot.rotation.x = s * 0.62;
          this.rig.rightLegPivot.rotation.x = -s * 0.62;
          if (this.rig.leftKneePivot) this.rig.leftKneePivot.rotation.x = Math.max(0, -s * 0.68);
          if (this.rig.rightKneePivot) this.rig.rightKneePivot.rotation.x = Math.max(0, s * 0.68);
          this.rig.leftArmPivot.rotation.x = -s * 0.45;
          if (this.rig.leftElbowPivot) this.rig.leftElbowPivot.rotation.x = -0.25 - Math.max(0, s * 0.25);
          this.rig.capePivot.rotation.x = 0.32 + Math.sin(this.walkPhase * 1.3) * 0.12;
          if (this.rig.hairPivot) this.rig.hairPivot.rotation.x = 0.14 + Math.sin(this.walkPhase * 2) * 0.06;
          if (this.rig.skirtPivot) this.rig.skirtPivot.rotation.x = Math.sin(this.walkPhase * 2) * 0.04;
        }
      } else {
        if (this.rig.leftLegPivot) {
          this.rig.leftLegPivot.rotation.x *= 0.82;
          this.rig.rightLegPivot.rotation.x *= 0.82;
          if (this.rig.leftKneePivot) this.rig.leftKneePivot.rotation.x *= 0.82;
          if (this.rig.rightKneePivot) this.rig.rightKneePivot.rotation.x *= 0.82;
          this.rig.leftArmPivot.rotation.x *= 0.82;
          if (this.rig.leftElbowPivot) this.rig.leftElbowPivot.rotation.x = -0.15;
          this.rig.capePivot.rotation.x = 0.08 + Math.sin(timeSec * 2.0) * 0.04;
          if (this.rig.hairPivot) this.rig.hairPivot.rotation.x = Math.sin(timeSec * 1.8) * 0.03;
          if (this.rig.skirtPivot) this.rig.skirtPivot.rotation.x *= 0.85;
        }
      }

      if (this.swingTimer > 0) {
        this.swingTimer -= dt;
        if (this.rig.rightArmPivot) this.rig.rightArmPivot.rotation.x = -1.6 + Math.sin((1 - this.swingTimer / 0.24) * Math.PI) * 2.2;
      } else if (this.rig.rightArmPivot) {
        this.rig.rightArmPivot.rotation.x = mag > 0.05 ? Math.sin(this.walkPhase) * 0.4 : -0.15;
      }
      if (this.rig.core) {
        this.rig.core.rotation.y = timeSec * 1.8;
        this.rig.core.position.y = 1.25 + Math.sin(timeSec * 3.0) * 0.12;
      }

      this.velY += G.CONFIG.GRAVITY * dt;
      this.pos.y += this.velY * dt;
      const groundY = G.WorldProps.getWalkableHeightAt(this.pos.x, this.pos.z);
      if (this.pos.y <= groundY) {
        this.pos.y = groundY;
        this.velY = 0;
        this.grounded = true;
      }

      this.rig.root.position.copy(this.pos);
      G.state.player.x = this.pos.x;
      G.state.player.y = this.pos.y;
      G.state.player.z = this.pos.z;
    }
  };

  G.applyGraphicsSettings = function () {
    if (!renderer) return;
    const gfx = (G.state && G.state.graphics) ? G.state.graphics : {};
    const dpr = window.devicePixelRatio || 1;
    const resScale = Math.max(0.5, Math.min(1.5, gfx.resolutionScale || 1.0));
    const targetRatio = Math.min(dpr * resScale, 2.25);

    renderer.setPixelRatio(targetRatio);
    if (composer) composer.setPixelRatio(targetRatio);

    const sh = gfx.shadows || 'medium';
    renderer.shadowMap.enabled = (sh !== 'off');
    if (G.Lighting && G.Lighting.applyQuality) {
      const qMap = sh === 'high' ? 'high' : (sh === 'off' ? 'low' : 'medium');
      G.Lighting.applyQuality(qMap);
    }

    if (bloomPass) {
      bloomPass.enabled = !!gfx.bloom;
      bloomPass.strength = (gfx.bloomStrength !== undefined) ? gfx.bloomStrength : 0.25;
    }
    if (motionBlurPass) {
      motionBlurPass.enabled = (gfx.motionBlur || 0) > 0.01;
    }

    if (camera) {
      const vd = gfx.viewDistance || 2;
      camera.far = vd === 1 ? 180 : (vd === 3 ? 340 : 260);
      camera.updateProjectionMatrix();
    }
    if (G.CONFIG && G.CONFIG.QUALITY_PRESETS && G.state.quality) {
      const vd = gfx.viewDistance || 2;
      const p = G.CONFIG.QUALITY_PRESETS[G.state.quality];
      if (p) p.viewRadius = vd;
    }

    const fpsEl = document.getElementById('hud-fps');
    if (fpsEl) {
      fpsEl.style.display = (gfx.showFps !== false) ? 'block' : 'none';
    }
  };

  G.applyQualityPreset = function (qualityKey) {
    const gfx = G.state.graphics || (G.state.graphics = {});
    if (qualityKey === 'low') {
      gfx.resolutionScale = 0.75;
      gfx.shadows = 'off';
      gfx.bloom = false;
      gfx.motionBlur = 0;
      gfx.viewDistance = 1;
      gfx.waterReflection = false;
    } else if (qualityKey === 'high') {
      gfx.resolutionScale = 1.15;
      gfx.shadows = 'high';
      gfx.bloom = true;
      gfx.bloomStrength = 0.26;
      gfx.motionBlur = 0.45;
      gfx.viewDistance = 3;
      gfx.waterReflection = true;
    } else {
      gfx.resolutionScale = 1.0;
      gfx.shadows = 'medium';
      gfx.bloom = true;
      gfx.bloomStrength = 0.22;
      gfx.motionBlur = 0.30;
      gfx.viewDistance = 2;
      gfx.waterReflection = true;
    }
    G.applyGraphicsSettings();
  };

  function setProgress(pct, text) {
    const bar = document.getElementById('loading-bar');
    const st = document.getElementById('loading-status');
    if (bar) bar.style.width = Math.max(0, Math.min(100, pct)) + '%';
    if (st) st.textContent = text;
  }

  G.AssetTracker = {
    files: {},
    chunkPct: 0,
    active: false,
    register: function (name) {
      if (!this.files[name]) this.files[name] = { loaded: 0, total: 0, done: false };
    },
    update: function (name, loaded, total) {
      this.register(name);
      this.files[name].loaded = loaded;
      if (total > 0) this.files[name].total = total;
      this.refreshUI();
    },
    finish: function (name) {
      this.register(name);
      this.files[name].done = true;
      if (this.files[name].total > 0) this.files[name].loaded = this.files[name].total;
      this.refreshUI();
    },
    refreshUI: function () {
      if (!this.active) return;
      const keys = Object.keys(this.files);
      let sumLoaded = 0;
      let sumTotal = 0;
      let doneCount = 0;
      let fracSum = 0;
      keys.forEach(function (k) {
        const f = G.AssetTracker.files[k];
        sumLoaded += f.loaded || 0;
        sumTotal += f.total || 0;
        if (f.done) {
          doneCount++;
          fracSum += 1;
        } else if (f.total > 0) {
          fracSum += Math.min(0.99, f.loaded / f.total);
        }
      });
      const fileRatio = keys.length > 0 ? (fracSum / keys.length) : 1;
      const overall = Math.round(15 + this.chunkPct * 30 + fileRatio * 47);
      const mbLoaded = (sumLoaded / (1024 * 1024)).toFixed(2);
      const mbTotal = sumTotal > 0 ? (sumTotal / (1024 * 1024)).toFixed(2) : '...';
      setProgress(
        overall,
        'جاري تحميل ملفات اللعبة (' + doneCount + '/' + keys.length + ') — ' + mbLoaded + ' / ' + mbTotal + ' MB'
      );
    }
  };

  function animate(now) {
    requestAnimationFrame(animate);
    if (!isRunning || isPaused) return;
    const gfx = (G.state && G.state.graphics) ? G.state.graphics : {};
    const fpsLimit = gfx.fpsLimit || 0;
    if (fpsLimit > 0) {
      const interval = 1000 / fpsLimit;
      if ((now - lastFrameCapTime) < interval * 0.92) return;
      lastFrameCapTime = now;
    }
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    const timeSec = now * 0.001;

    fpsFrames++;
    fpsTimer += dt;
    if (fpsTimer >= 0.5) {
      const fps = Math.round(fpsFrames / fpsTimer);
      const fpsEl = document.getElementById('hud-fps');
      if (fpsEl) fpsEl.textContent = fps + ' FPS';
      fpsFrames = 0;
      fpsTimer = 0;

      // Auto-step down quality if Safari/Android drops below 30 FPS consistently
      if (fps < 30 && G.state.quality === 'high') {
        lowFpsStreak++;
        if (lowFpsStreak >= 4) {
          G.state.quality = 'medium';
          G.applyQualityPreset('medium');
          lowFpsStreak = 0;
        }
      } else {
        lowFpsStreak = 0;
      }
    }

    const worldDt = (G.Combat && G.Combat.slowMoTimer > 0) ? dt * 0.42 : dt;
    G.PlayerEntity.update(dt, timeSec);
    G.Combat.update(dt);
    if (!G.WorldProps.inPalace) {
      G.WorldTerrain.update(G.PlayerEntity.pos, timeSec);
      G.Entities.update(worldDt, G.PlayerEntity.pos, timeSec);
    }
    G.WorldProps.update(timeSec, G.PlayerEntity.pos);
    G.CustomCharLoader.update(dt, camera, timeSec);
    G.VFX.update(dt);

    const biome = G.WorldTerrain.getBiomeAt(G.PlayerEntity.pos.x, G.PlayerEntity.pos.z);
    hudTimer += dt;
    if (hudTimer >= 0.08) {
      hudTimer = 0;
      const biomeEl = document.getElementById('hud-biome');
      if (biomeEl) biomeEl.textContent = G.WorldProps.inPalace ? 'القصر الملكي' : biome.name;
      G.UI.updateInteractPrompt(G.PlayerEntity.pos);
      G.UI.updateHUD();
      G.UI.updateMinimap(G.PlayerEntity.pos);
    }

    G.Lighting.update(dt, G.PlayerEntity.pos, scene, biome.fog, timeSec);

    const dist = G.Controls.camDist;
    const pitch = G.Controls.camPitch;
    const yaw = G.Controls.camYaw;
    const closeT = Math.max(0, Math.min(1, (4.8 - dist) / 3.25));
    const focusY = G.PlayerEntity.pos.y + (1.38 + closeT * 0.18);
    const targetCamPos = new THREE.Vector3(
      G.PlayerEntity.pos.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      focusY + Math.sin(pitch) * dist,
      G.PlayerEntity.pos.z + Math.cos(yaw) * Math.cos(pitch) * dist
    );
    if (G.WorldProps.inPalace) {
      targetCamPos.x = Math.max(-26.5, Math.min(26.5, targetCamPos.x));
      targetCamPos.z = Math.max(-20.5, Math.min(20.5, targetCamPos.z));
      targetCamPos.y = Math.max(1.2, Math.min(10.8, targetCamPos.y));
    } else {
      const groundCam = G.WorldTerrain.getHeightAt(targetCamPos.x, targetCamPos.z) + 0.8;
      if (targetCamPos.y < groundCam) targetCamPos.y = groundCam;
    }

    camera.position.lerp(targetCamPos, 0.18);
    camera.lookAt(G.PlayerEntity.pos.x, focusY, G.PlayerEntity.pos.z);

    if (motionBlurPass && motionBlurPass.enabled) {
      const dyaw = yaw - lastCamYaw;
      const dpitch = pitch - lastCamPitch;
      const mbAmt = (gfx.motionBlur || 0) * 0.028;
      const dashBoost = (G.Combat && G.Combat.dashTimer > 0) ? 1.8 : 1.0;
      motionBlurPass.uniforms.uVelocity.value.set(
        Math.max(-0.03, Math.min(0.03, -dyaw * mbAmt * 18 * dashBoost)),
        Math.max(-0.025, Math.min(0.025, dpitch * mbAmt * 18))
      );
      motionBlurPass.uniforms.uRadial.value = (G.Combat && G.Combat.dashTimer > 0) ? (gfx.motionBlur || 0) * 0.018 : 0.0;
    }
    lastCamYaw = yaw;
    lastCamPitch = pitch;

    const useComposer = composer && ((bloomPass && bloomPass.enabled) || (motionBlurPass && motionBlurPass.enabled));
    if (useComposer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  function bootGame() {
    try {
      if (typeof THREE === 'undefined') {
        setProgress(10, 'تعذر تحميل مكتبة الرسوميات Three.js — تحقق من الاتصال بالإنترنت');
        return;
      }
      setProgress(20, 'جاري استعادة بيانات المغامرة...');
      G.loadGame();
      G.StoryManager.syncAbilitiesWithStory();

      const canvas = document.getElementById('game-canvas');
      const preset = G.CONFIG.QUALITY_PRESETS[G.state.quality] || G.CONFIG.QUALITY_PRESETS.medium;

      setProgress(40, 'جاري تشغيل محرك WebGL والظلال...');
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: G.state.quality !== 'low',
        powerPreference: 'high-performance'
      });
      G.renderer = renderer;
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
      renderer.shadowMap.enabled = preset.shadows;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.86;

      canvas.addEventListener('webglcontextlost', function (e) {
        e.preventDefault();
        isRunning = false;
      });
      canvas.addEventListener('webglcontextrestored', function () {
        isRunning = true;
        lastTime = performance.now();
      });

      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          isPaused = true;
          G.saveGame();
        } else {
          isPaused = false;
          lastTime = performance.now();
        }
      });

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 260);
      G.camera = camera;

      if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass) {
        try {
          composer = new THREE.EffectComposer(renderer);
          composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
          composer.setSize(window.innerWidth, window.innerHeight);
          const renderPass = new THREE.RenderPass(scene, camera);
          composer.addPass(renderPass);
          bloomPass = new THREE.UnrealBloomPass(
            new THREE.Vector2(window.innerWidth, window.innerHeight),
            0.22,
            0.30,
            0.94
          );
          bloomPass.enabled = !!(G.state.graphics && G.state.graphics.bloom);
          composer.addPass(bloomPass);

          if (THREE.ShaderPass) {
            motionBlurPass = new THREE.ShaderPass({
              uniforms: {
                tDiffuse: { value: null },
                uVelocity: { value: new THREE.Vector2(0, 0) },
                uRadial: { value: 0.0 }
              },
              vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
              fragmentShader: [
                'uniform sampler2D tDiffuse;',
                'uniform vec2 uVelocity;',
                'uniform float uRadial;',
                'varying vec2 vUv;',
                'void main(){',
                '  vec2 dir = uVelocity + (vUv - 0.5) * uRadial;',
                '  vec4 sum = texture2D(tDiffuse, vUv) * 0.30;',
                '  sum += texture2D(tDiffuse, clamp(vUv + dir * 0.35, 0.001, 0.999)) * 0.25;',
                '  sum += texture2D(tDiffuse, clamp(vUv - dir * 0.35, 0.001, 0.999)) * 0.25;',
                '  sum += texture2D(tDiffuse, clamp(vUv + dir * 0.75, 0.001, 0.999)) * 0.10;',
                '  sum += texture2D(tDiffuse, clamp(vUv - dir * 0.75, 0.001, 0.999)) * 0.10;',
                '  gl_FragColor = sum;',
                '}'
              ].join('\n')
            });
            motionBlurPass.enabled = !!(G.state.graphics && G.state.graphics.motionBlur > 0.01);
            composer.addPass(motionBlurPass);
          }

          if (THREE.ShaderPass) {
            const tonePass = new THREE.ShaderPass({
              uniforms: { tDiffuse: { value: null }, uExposure: { value: 0.92 } },
              vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
              fragmentShader: [
                'uniform sampler2D tDiffuse;',
                'uniform float uExposure;',
                'varying vec2 vUv;',
                'vec3 ACESFilm(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }',
                'void main(){',
                '  vec4 tex = texture2D(tDiffuse, vUv);',
                '  vec3 col = ACESFilm(tex.rgb * uExposure);',
                '  col = pow(col, vec3(1.0 / 2.2));',
                '  gl_FragColor = vec4(col, tex.a);',
                '}'
              ].join('\n')
            });
            composer.addPass(tonePass);
          }
        } catch (e) {
          composer = null;
          bloomPass = null;
        }
      }

      window.addEventListener('resize', function () {
        if (!renderer || !camera) return;
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        if (composer) composer.setSize(window.innerWidth, window.innerHeight);
      });

      setProgress(50, 'جاري بناء العالم والشخصيات...');
      G.Lighting.init(scene, G.state.quality, renderer);
      G.VFX.init(scene);
      G.WorldTerrain.init(scene);
      G.WorldProps.init(scene);
      G.PlayerEntity.init(scene);
      G.WorldProps.inCity = Math.hypot(G.PlayerEntity.pos.x, G.PlayerEntity.pos.z) < 210;
      G.Entities.init(scene);
      G.Controls.init();
      G.UI.init();
      G.applyGraphicsSettings();

      setInterval(function () {
        if (isRunning && !isPaused) G.saveGame();
      }, 20000);

      const startBtn = document.getElementById('btn-start-game');
      if (startBtn) {
        startBtn.addEventListener('click', function () {
          if (G.Audio && G.Audio.unlock) G.Audio.unlock();
          document.getElementById('loading-screen').classList.add('hidden');
          document.getElementById('game-hud').classList.remove('hidden');
          if (!isRunning) {
            isRunning = true;
            lastTime = performance.now();
            requestAnimationFrame(animate);
          }
          if (G.UI && G.UI.showStoryBanner) {
            G.UI.showStoryBanner('مرحباً بك في إيثيريا', G.StoryManager.getCurrentChapter().title);
          }
        });
      }

      // Register real 3D asset files for accurate byte-level loading meter
      ['tree.glb', 'hero.vrm', 'companion.vrm', 'sword.glb', 'house1.glb', 'house2.glb', 'house3.glb'].forEach(function (fname) {
        G.AssetTracker.register(fname);
      });
      G.AssetTracker.active = true;
      G.AssetTracker.refreshUI();

      // Full Pre-Game Loading Barrier: Terrain chunks + real file downloads + shader compile
      G.WorldTerrain.preloadAround(G.PlayerEntity.pos, function (pct) {
        G.AssetTracker.chunkPct = pct;
        G.AssetTracker.refreshUI();
      }).then(function () {
        return G.CustomCharLoader.waitForAll ? G.CustomCharLoader.waitForAll() : Promise.resolve();
      }).then(function () {
        return G.WorldProps.waitForTreeLoad ? G.WorldProps.waitForTreeLoad() : Promise.resolve();
      }).then(function () {
        return G.WorldProps.waitForCityHousesLoad ? G.WorldProps.waitForCityHousesLoad() : Promise.resolve();
      }).then(function () {
        G.AssetTracker.active = false;
        setProgress(97, 'جاري تجهيز المشهد النهائي...');
        if (G.WorldProps.applyZoneVisibility) G.WorldProps.applyZoneVisibility();
        setProgress(100, 'اكتمل تحميل جميع ملفات العالم! جاهز للمغامرة');
        if (startBtn) startBtn.classList.remove('hidden');
      });
    } catch (err) {
      setProgress(0, 'حدث خطأ أثناء التشغيل: ' + (err && err.message ? err.message : err));
    }
  }

  window.addEventListener('load', bootGame);
})();
