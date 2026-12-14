(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  const particles = [];
  const slashArcs = [];
  let sceneRef = null;
  let sharedBoxGeo = null;
  let sharedSphereGeo = null;

  G.VFX = {
    init: function (scene) {
      sceneRef = scene;
      sharedBoxGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
      sharedSphereGeo = new THREE.SphereGeometry(0.22, 6, 6);
    },
    burst: function (pos, colorHex, count, speed, life) {
      if (!sceneRef) return;
      const preset = G.CONFIG.QUALITY_PRESETS[G.state.quality] || G.CONFIG.QUALITY_PRESETS.medium;
      const n = Math.max(3, Math.round((count || 14) * preset.particleMultiplier));
      for (let i = 0; i < n; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex || 0x38bdf8,
          transparent: true,
          opacity: 0.95
        });
        const mesh = new THREE.Mesh(i % 2 === 0 ? sharedSphereGeo : sharedBoxGeo, mat);
        mesh.position.copy(pos);
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.7;
        const spd = (speed || 6) * (0.4 + Math.random() * 0.9);
        const vel = new THREE.Vector3(
          Math.cos(theta) * Math.sin(phi) * spd,
          Math.cos(phi) * spd + 1.5,
          Math.sin(theta) * Math.sin(phi) * spd
        );
        sceneRef.add(mesh);
        particles.push({ mesh: mesh, vel: vel, life: life || 0.55, maxLife: life || 0.55, gravity: -12 });
      }
    },
    slashArc: function (pos, yaw, colorHex, scale) {
      if (!sceneRef) return;
      const geo = new THREE.RingGeometry(1.1 * (scale || 1), 2.1 * (scale || 1), 18, 1, -Math.PI * 0.45, Math.PI * 0.9);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex || 0x7dd3fc,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos.x, pos.y + 1.15, pos.z);
      mesh.rotation.x = -Math.PI / 2 + (Math.random() - 0.5) * 0.45;
      mesh.rotation.z = yaw - Math.PI / 2;
      sceneRef.add(mesh);
      slashArcs.push({ mesh: mesh, life: 0.22, maxLife: 0.22, grow: 1.8 });
    },
    shockwave: function (pos, colorHex, maxRadius) {
      if (!sceneRef) return;
      const geo = new THREE.RingGeometry(0.4, 1.0, 24);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex || 0xfbbf24,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos.x, pos.y + 0.15, pos.z);
      mesh.rotation.x = -Math.PI / 2;
      sceneRef.add(mesh);
      slashArcs.push({ mesh: mesh, life: 0.4, maxLife: 0.4, grow: maxRadius || 6.5 });
    },
    spawnDamageText: function (worldPos, text, color) {
      if (!G.camera) return;
      const layer = document.getElementById('floating-text-layer');
      if (!layer) return;
      const v = worldPos.clone();
      v.y += 2.2;
      v.project(G.camera);
      if (v.z > 1) return;
      const x = (v.x * 0.5 + 0.5) * window.innerWidth;
      const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
      const el = document.createElement('div');
      el.className = 'float-dmg';
      el.textContent = text;
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.color = color || '#ffffff';
      layer.appendChild(el);
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 900);
    },
    update: function (dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          sceneRef.remove(p.mesh);
          p.mesh.material.dispose();
          particles.splice(i, 1);
          continue;
        }
        p.vel.y += p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        const ratio = p.life / p.maxLife;
        p.mesh.material.opacity = ratio;
        p.mesh.scale.setScalar(ratio);
      }

      for (let i = slashArcs.length - 1; i >= 0; i--) {
        const s = slashArcs[i];
        s.life -= dt;
        if (s.life <= 0) {
          sceneRef.remove(s.mesh);
          s.mesh.geometry.dispose();
          s.mesh.material.dispose();
          slashArcs.splice(i, 1);
          continue;
        }
        const t = 1 - s.life / s.maxLife;
        const sc = 1 + t * s.grow;
        s.mesh.scale.set(sc, sc, sc);
        s.mesh.material.opacity = 1 - t;
      }
    }
  };
})();
