(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  function seededRand(seed) {
    const x = Math.sin(seed * 9301 + 49297) * 233280;
    return x - Math.floor(x);
  }

  // Lightweight pure-JS BufferGeometry merger for InstancedMesh batches
  function mergeGeos(geos) {
    const nonIdx = geos.map(function (g) {
      return g.index ? g.toNonIndexed() : g;
    });
    let totalVerts = 0;
    for (let i = 0; i < nonIdx.length; i++) {
      totalVerts += nonIdx[i].attributes.position.count;
    }
    const pos = new Float32Array(totalVerts * 3);
    const norm = new Float32Array(totalVerts * 3);
    const uv = new Float32Array(totalVerts * 2);
    let offset3 = 0;
    let offset2 = 0;

    for (let i = 0; i < nonIdx.length; i++) {
      const g = nonIdx[i];
      if (!g.attributes.normal) g.computeVertexNormals();
      const p = g.attributes.position.array;
      const n = g.attributes.normal.array;
      pos.set(p, offset3);
      norm.set(n, offset3);
      if (g.attributes.uv) {
        uv.set(g.attributes.uv.array, offset2);
      }
      offset3 += p.length;
      offset2 += g.attributes.position.count * 2;
      if (g !== geos[i]) g.dispose();
    }

    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return out;
  }

  let SHARED = null;

  function initSharedAssets(windTimeUniform) {
    if (SHARED) return SHARED;

    // 1. Shared Tree Assets (Trunk + Merged 4-Puff Canopy with GPU Wind Sway)
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.2, 6);
    trunkGeo.translate(0, 1.6, 0);

    const puffSpecs = [
      [0, 3.6, 0, 1.45],
      [0.8, 3.1, 0.4, 1.0],
      [-0.75, 3.2, -0.35, 1.05],
      [0.1, 4.3, -0.2, 0.95]
    ];
    const puffGeos = puffSpecs.map(function (p) {
      const pg = new THREE.DodecahedronGeometry(p[3], 0);
      pg.translate(p[0], p[1], p[2]);
      return pg;
    });
    const canopyGeo = mergeGeos(puffGeos);
    puffGeos.forEach(function (g) { g.dispose(); });

    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x5c4033,
      normalMap: G.Textures ? G.Textures.get('woodNormal') : null,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.22
    });

    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.25
    });
    canopyMat.onBeforeCompile = function (shader) {
      shader.uniforms.uWindTime = windTimeUniform;
      shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float hFactor = max(0.0, position.y - 2.2) * 0.055;
         float tPhase = instanceMatrix[3][0] * 0.23 + instanceMatrix[3][2] * 0.31;
         transformed.x += sin(uWindTime * 1.8 + tPhase) * hFactor;
         transformed.z += cos(uWindTime * 1.4 + tPhase) * hFactor * 0.7;`
      );
    };

    // 2. Shared Unit Anime House Assets (Body + Roof + Glowing Windows)
    const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
    bodyGeo.translate(0, 0.5, 0);

    const roofGeo = new THREE.ConeGeometry(0.84, 0.68, 4);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.translate(0, 1.32, 0);

    const w1 = new THREE.BoxGeometry(0.18, 0.22, 0.04);
    w1.translate(-0.24, 0.62, 0.505);
    const w2 = new THREE.BoxGeometry(0.18, 0.22, 0.04);
    w2.translate(0.24, 0.62, 0.505);
    const doorG = new THREE.BoxGeometry(0.22, 0.42, 0.04);
    doorG.translate(0, 0.21, 0.505);
    const winGeo = mergeGeos([w1, w2, doorG]);
    w1.dispose(); w2.dispose(); doorG.dispose();

    const houseBodyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: G.Textures ? G.Textures.get('wall') : null,
      normalMap: G.Textures ? G.Textures.get('wallNormal') : null,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.85,
      metalness: 0.04,
      envMapIntensity: 0.26
    });

    const houseRoofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: G.Textures ? G.Textures.get('roof') : null,
      normalMap: G.Textures ? G.Textures.get('roofNormal') : null,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.68,
      metalness: 0.08,
      envMapIntensity: 0.30
    });

    const houseWinMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 1.05,
      roughness: 0.3
    });

    // 3. Realistic Curved Tapered Grass Clump (4 arched multi-segment blades)
    function makeCurvedBlade(h, w, bend, rotY, offX, offZ) {
      const g = new THREE.PlaneGeometry(w, h, 1, 2);
      g.translate(0, h * 0.5, 0);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const t = y / h;
        pos.setX(i, pos.getX(i) * (1.0 - t * 0.88));
        pos.setZ(i, pos.getZ(i) + t * t * bend);
      }
      g.rotateY(rotY);
      g.translate(offX, 0, offZ);
      g.computeVertexNormals();
      return g;
    }
    const gb1 = makeCurvedBlade(0.80, 0.16, 0.22, 0.3, 0.0, 0.0);
    const gb2 = makeCurvedBlade(0.72, 0.15, 0.24, 2.2, 0.07, 0.04);
    const grassGeo = mergeGeos([gb1, gb2]);
    gb1.dispose(); gb2.dispose();

    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.22,
      side: THREE.DoubleSide
    });
    grassMat.onBeforeCompile = function (shader) {
      shader.uniforms.uWindTime = windTimeUniform;
      shader.uniforms.uPlayerPos = G.WorldProps.grassUniformPlayer;
      shader.vertexShader = 'uniform float uWindTime;\nuniform vec3 uPlayerPos;\nvarying float vGrassH;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vGrassH = clamp(position.y / 0.82, 0.0, 1.0);
         vec2 wXZ = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
         float gPhase = wXZ.x * 0.42 + wXZ.y * 0.38;
         float gust = sin(uWindTime * 1.4 + wXZ.x * 0.08 + wXZ.y * 0.06) * 0.5 + 0.5;
         float gSway = sin(uWindTime * 2.9 + position.y * 2.0 + gPhase) * (0.16 + gust * 0.16) * vGrassH;
         transformed.x += gSway;
         transformed.z += cos(uWindTime * 2.2 + gPhase) * 0.12 * vGrassH;

         vec2 toGrass = wXZ - uPlayerPos.xz;
         float pDist = length(toGrass);
         if (pDist > 72.0) {
           transformed *= 0.0;
         } else {
           if (pDist < 1.65 && pDist > 0.01) {
             float push = (1.0 - pDist / 1.65) * 0.55 * vGrassH;
             vec2 dir = normalize(toGrass);
             transformed.x += dir.x * push;
             transformed.z += dir.y * push;
             transformed.y -= push * 0.25;
           }
         }`
      );
      shader.fragmentShader = 'varying float vGrassH;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         diffuseColor.rgb *= mix(0.42, 1.24, pow(vGrassH, 0.75));`
      );
    };

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      map: G.Textures ? G.Textures.get('stone') : null,
      normalMap: G.Textures ? G.Textures.get('stoneNormal') : null,
      roughness: 0.82,
      metalness: 0.06,
      envMapIntensity: 0.25
    });

    SHARED = {
      trunkGeo: trunkGeo,
      canopyGeo: canopyGeo,
      trunkMat: trunkMat,
      canopyMat: canopyMat,
      bodyGeo: bodyGeo,
      roofGeo: roofGeo,
      winGeo: winGeo,
      houseBodyMat: houseBodyMat,
      houseRoofMat: houseRoofMat,
      houseWinMat: houseWinMat,
      grassGeo: grassGeo,
      grassMat: grassMat,
      wallMat: wallMat
    };
    return SHARED;
  }

  function createMarketStall(awningColor) {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    const awning = new THREE.MeshStandardMaterial({ color: awningColor || 0xe11d48, roughness: 0.7 });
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
      metalness: 0.1,
      envMapIntensity: 0.3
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
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 1.2 })
    );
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
      metalness: 0.06,
      envMapIntensity: 0.25
    });
    const postMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfacc15, emissiveIntensity: 1.2 });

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
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.4, 6), stoneMat);
    post.position.y = 1.2;
    post.castShadow = true;
    const lamp = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.25 })
    );
    lamp.position.y = 2.55;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.28, 4), stoneMat);
    cap.position.y = 2.85;
    cap.rotation.y = Math.PI / 4;
    if (G.Textures && G.Textures.get('glow')) {
      const spMat = new THREE.SpriteMaterial({
        map: G.Textures.get('glow'),
        color: 0xfde047,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending
      });
      const halo = new THREE.Sprite(spMat);
      halo.scale.set(2.0, 2.0, 1);
      halo.position.y = 2.55;
      g.add(halo);
    }
    g.add(post, lamp, cap);
    return g;
  }

  function createCrystalSpire(colorHex, scale) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex || 0x38bdf8,
      emissive: colorHex || 0x38bdf8,
      emissiveIntensity: 0.65,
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
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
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
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: rarityColor,
      emissive: rarityColor,
      emissiveIntensity: 0.65,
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

  function createGrandRoyalPalace() {
    const g = new THREE.Group();
    const marbleMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      map: G.Textures ? G.Textures.get('stone') : null,
      normalMap: G.Textures ? G.Textures.get('stoneNormal') : null,
      roughness: 0.45,
      metalness: 0.08
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.22,
      metalness: 0.78,
      roughness: 0.22
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      map: G.Textures ? G.Textures.get('roof') : null,
      normalMap: G.Textures ? G.Textures.get('roofNormal') : null,
      roughness: 0.55,
      metalness: 0.15
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.25,
      roughness: 0.2
    });

    // Grand Marble Base Plinth & Steps
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(46, 2.2, 36), marbleMat);
    plinth.position.y = 1.1;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    for (let s = 0; s < 5; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(14, 0.42, 1.4), marbleMat);
      step.position.set(0, 0.21 + s * 0.42, 20.8 - s * 0.9);
      step.receiveShadow = true;
      g.add(step);
    }

    // Main Royal Keep
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(38, 14, 28), marbleMat);
    mainHall.position.y = 9.2;
    mainHall.castShadow = true;
    mainHall.receiveShadow = true;
    g.add(mainHall);

    // Grand Pitched Blue & Gold Roof
    const mainRoof = new THREE.Mesh(new THREE.ConeGeometry(28, 10.5, 4), roofMat);
    mainRoof.position.y = 21.4;
    mainRoof.rotation.y = Math.PI / 4;
    mainRoof.castShadow = true;
    g.add(mainRoof);

    // Upper Crown Dome & Floating Sky-Shard Emblem
    const dome = new THREE.Mesh(new THREE.SphereGeometry(5.2, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), goldMat);
    dome.position.y = 24.5;
    g.add(dome);
    const spireEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(1.8, 0), glassMat);
    spireEmblem.position.y = 32.0;
    g.add(spireEmblem);
    g.userData.emblem = spireEmblem;

    // 4 Towering Corner Spires (28m tall!)
    [[-19, -14], [19, -14], [-19, 14], [19, 14]].forEach(function (c) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.4, 21, 12), marbleMat);
      tower.position.set(c[0], 11.5, c[1]);
      tower.castShadow = true;
      const tRoof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 7.5, 12), roofMat);
      tRoof.position.set(c[0], 25.5, c[1]);
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), goldMat);
      finial.position.set(c[0], 29.8, c[1]);
      g.add(tower, tRoof, finial);
    });

    // Grand Front Columns & Glowing Entrance Portal
    [-5.5, -2.8, 2.8, 5.5].forEach(function (cx) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 11, 10), marbleMat);
      col.position.set(cx, 7.6, 15.6);
      col.castShadow = true;
      g.add(col);
    });
    const portal = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 6.8, 0.6),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
    );
    portal.position.set(0, 5.4, 14.2);
    g.add(portal);

    // Tall Stained-Glass Windows
    [-11, -6, 6, 11].forEach(function (wx) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.2, 5.5, 0.4), glassMat);
      win.position.set(wx, 10.5, 14.1);
      g.add(win);
    });

    return g;
  }

  function buildHighCityPerimeterWall(parentGroup, staticColliders) {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      map: G.Textures ? G.Textures.get('stone') : null,
      normalMap: G.Textures ? G.Textures.get('stoneNormal') : null,
      roughness: 0.78,
      metalness: 0.08
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const radius = 208;
    const segs = 36;
    const segLen = (2 * Math.PI * radius) / segs + 1.2;

    for (let i = 0; i < segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const wx = Math.sin(ang) * radius;
      const wz = Math.cos(ang) * radius;

      // Keep 4 grand open avenue gates (North, South, East, West)
      const isGate = (Math.abs(wx) < 12 || Math.abs(wz) < 12);
      if (isGate) {
        // Gatehouse twin towers flanking the road
        [-10, 10].forEach(function (off) {
          const tx = Math.abs(wx) < 12 ? off : wx;
          const tz = Math.abs(wz) < 12 ? off : wz;
          const gt = new THREE.Mesh(new THREE.BoxGeometry(4.8, 15.5, 4.8), stoneMat);
          gt.position.set(tx, 7.75, tz);
          gt.castShadow = true;
          gt.receiveShadow = true;
          const cap = new THREE.Mesh(new THREE.ConeGeometry(3.8, 4.2, 4), trimMat);
          cap.position.set(tx, 17.5, tz);
          cap.rotation.y = Math.PI / 4;
          parentGroup.add(gt, cap);
          staticColliders.push({ type: 'box', x: tx, z: tz, hw: 2.5, hd: 2.5, cos: 1, sin: 0 });
        });
        continue;
      }

      const wall = new THREE.Mesh(new THREE.BoxGeometry(segLen, 11.5, 3.4), stoneMat);
      wall.position.set(wx, 5.75, wz);
      wall.rotation.y = ang;
      wall.castShadow = true;
      wall.receiveShadow = true;
      parentGroup.add(wall);

      // Battlement top trim
      const batt = new THREE.Mesh(new THREE.BoxGeometry(segLen, 1.2, 3.8), trimMat);
      batt.position.set(wx, 11.8, wz);
      batt.rotation.y = ang;
      parentGroup.add(batt);

      staticColliders.push({
        type: 'box',
        x: wx,
        z: wz,
        hw: segLen * 0.5,
        hd: 1.8,
        cos: Math.cos(ang),
        sin: Math.sin(ang)
      });
    }
  }

  function buildPalaceInteriorScene(scene) {
    const g = new THREE.Group();
    const cols = [];

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      map: G.Textures ? G.Textures.get('stone') : null,
      roughness: 0.25,
      metalness: 0.12
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      map: G.Textures ? G.Textures.get('wall') : null,
      normalMap: G.Textures ? G.Textures.get('wallNormal') : null,
      roughness: 0.65
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      map: G.Textures ? G.Textures.get('wood') : null,
      normalMap: G.Textures ? G.Textures.get('woodNormal') : null,
      roughness: 0.65
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.25,
      metalness: 0.78,
      roughness: 0.22
    });
    const carpetMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.85 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.4 });

    // Marble Floor (56m x 44m) & High Vaulted Ceiling
    const floor = new THREE.Mesh(new THREE.BoxGeometry(56, 0.5, 44), floorMat);
    floor.position.y = 0;
    floor.receiveShadow = true;
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(56, 0.5, 44), wallMat);
    ceiling.position.y = 12;
    g.add(floor, ceiling);

    // Outer Palace Walls + Colliders
    const outerWalls = [
      [0, -22, 56, 1.2], [0, 22, 56, 1.2],
      [-28, 0, 1.2, 44], [28, 0, 1.2, 44]
    ];
    outerWalls.forEach(function (w) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w[2], 12, w[3]), wallMat);
      m.position.set(w[0], 6, w[1]);
      m.receiveShadow = true;
      g.add(m);
      cols.push({ type: 'box', x: w[0], z: w[1], hw: w[2] * 0.5, hd: w[3] * 0.5, cos: 1, sin: 0 });
    });

    // Interior Room Divider Walls (Creating 4 distinct rooms with wide open doorways!)
    const dividers = [
      // West Wing (Royal Library) divider with doorway at z = 0
      [-11, -12, 0.8, 18], [-11, 12, 0.8, 18],
      // East Wing (Banquet Hall) divider with doorway at z = 0
      [11, -12, 0.8, 18], [11, 12, 0.8, 18]
    ];
    dividers.forEach(function (w) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w[2], 12, w[3]), wallMat);
      m.position.set(w[0], 6, w[1]);
      g.add(m);
      cols.push({ type: 'box', x: w[0], z: w[1], hw: w[2] * 0.5, hd: w[3] * 0.5, cos: 1, sin: 0 });
    });

    // 1. GRAND THRONE HALL (Center)
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.06, 32), carpetMat);
    carpet.position.set(0, 0.27, 2);
    g.add(carpet);

    const dais = new THREE.Mesh(new THREE.BoxGeometry(8, 0.8, 6), floorMat);
    dais.position.set(0, 0.6, -15);
    g.add(dais);
    cols.push({ type: 'box', x: 0, z: -15, hw: 4.0, hd: 3.0, cos: 1, sin: 0 });

    const throneSeat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.8), goldMat);
    throneSeat.position.set(0, 1.6, -15.5);
    const throneBack = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.6, 0.4), goldMat);
    throneBack.position.set(0, 3.2, -16.3);
    const throneCushion = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.3, 1.5), carpetMat);
    throneCushion.position.set(0, 2.25, -15.4);
    g.add(throneSeat, throneBack, throneCushion);

    // Marble Columns & Chandeliers
    [-6.5, 6.5].forEach(function (px) {
      [-10, -2, 6, 14].forEach(function (pz) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 11.5, 12), floorMat);
        col.position.set(px, 6, pz);
        g.add(col);
        cols.push({ type: 'circle', x: px, z: pz, r: 0.7 });
      });
    });
    [-8, 6].forEach(function (cz) {
      const chan = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.14, 8, 20), goldMat);
      chan.rotation.x = Math.PI / 2;
      chan.position.set(0, 9.5, cz);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), glowMat);
      orb.position.set(0, 9.2, cz);
      g.add(chan, orb);
    });

    // 2. ROYAL LIBRARY (West Wing: x = -27 to -11)
    const bookColors = [0xdc2626, 0x2563eb, 0x059669, 0xd97706, 0x7c3aed];
    [[-26.5, -12], [-26.5, -4], [-26.5, 4], [-26.5, 12]].forEach(function (pos, idx) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.2, 5.4), woodMat);
      shelf.position.set(pos[0], 2.8, pos[1]);
      g.add(shelf);
      cols.push({ type: 'box', x: pos[0], z: pos[1], hw: 0.7, hd: 2.8, cos: 1, sin: 0 });
      for (let b = 0; b < 4; b++) {
        const row = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.45, 4.8), new THREE.MeshStandardMaterial({ color: bookColors[(idx + b) % bookColors.length] }));
        row.position.set(pos[0] + 0.08, 1.2 + b * 1.1, pos[1]);
        g.add(row);
      }
    });
    // Library Reading Desk & Arcane Star-Globe
    const libDesk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 2.0), woodMat);
    libDesk.position.set(-19, 0.8, 0);
    const globe = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 1), glowMat);
    globe.position.set(-19, 2.2, 0);
    g.add(libDesk, globe);
    cols.push({ type: 'box', x: -19, z: 0, hw: 1.7, hd: 1.1, cos: 1, sin: 0 });

    // 3. GRAND BANQUET HALL (East Wing: x = 11 to 27, South half)
    const banqTable = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 10.5), woodMat);
    banqTable.position.set(19, 0.8, 8);
    g.add(banqTable);
    cols.push({ type: 'box', x: 19, z: 8, hw: 1.8, hd: 5.4, cos: 1, sin: 0 });
    for (let c = -3.5; c <= 3.5; c += 2.2) {
      [-2.3, 2.3].forEach(function (cxOff) {
        const chair = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.8), woodMat);
        chair.position.set(19 + cxOff, 0.9, 8 + c);
        g.add(chair);
      });
      const goblet = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.35, 8), goldMat);
      goblet.position.set(19, 1.55, 8 + c);
      g.add(goblet);
    }

    // 4. ROYAL CHAMBER & TREASURY (East Wing, North half)
    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, 5.2), woodMat);
    bedFrame.position.set(22, 0.8, -14);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.6, 4.8), carpetMat);
    mattress.position.set(22, 1.5, -14);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.4, 1.1), floorMat);
    pillow.position.set(22, 1.9, -15.8);
    g.add(bedFrame, mattress, pillow);
    cols.push({ type: 'box', x: 22, z: -14, hw: 2.3, hd: 2.7, cos: 1, sin: 0 });

    // Exit Portal at Foyer (0, 0.25, 19.5)
    const exitPortal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 0.2, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 })
    );
    exitPortal.position.set(0, 0.32, 19.5);
    g.add(exitPortal);

    // Interior Warm Lighting
    const pLight = new THREE.PointLight(0xfef08a, 1.3, 55);
    pLight.position.set(0, 10, 0);
    g.add(pLight);

    scene.add(g);
    return { group: g, colliders: cols };
  }

  G.WAYPOINTS = G.CONFIG.REGIONS.map(function (reg) {
    return { id: reg.id, name: reg.name + ' (' + reg.regionName + ')', x: reg.cx, z: reg.cz + 12 };
  });

  G.WorldProps = {
    scene: null,
    outdoorGroup: null,
    palaceGroup: null,
    palaceOutdoorMesh: null,
    inPalace: false,
    palaceColliders: [],
    savedOutdoorPos: null,
    chests: [],
    colliders: {},
    staticColliders: [
      { type: 'circle', x: 0, z: 0, r: 5.0 },
      { type: 'circle', x: -2.4, z: -22, r: 0.55 },
      { type: 'circle', x: 2.4, z: -22, r: 0.55 },
      { type: 'box', x: 0, z: -155, hw: 23, hd: 18, cos: 1, sin: 0 }
    ],
    fountain: null,
    grassUniformTime: { value: 0 },
    grassUniformPlayer: { value: new THREE.Vector3(0, 0, 0) },
    bridges: [0, -28, 28],

    getWalkableHeightAt: function (x, z) {
      if (this.inPalace) return 0.25;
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
      initSharedAssets(this.grassUniformTime);
      this.outdoorGroup = new THREE.Group();
      scene.add(this.outdoorGroup);

      this.fountain = createHealingFountain();
      this.fountain.position.set(0, 0.25, 0);
      this.outdoorGroup.add(this.fountain);

      const shrine = createToriiGate();
      shrine.position.set(0, 0.25, -22);
      this.outdoorGroup.add(shrine);

      const self = this;
      this.bridges.forEach(function (bx) {
        self.outdoorGroup.add(createArchedBridge(bx));
      });

      // High Royal Stone City Wall around Capital City
      buildHighCityPerimeterWall(this.outdoorGroup, this.staticColliders);

      // Massive Grand Royal Palace at the Northern End of Capital City
      this.palaceOutdoorMesh = createGrandRoyalPalace();
      this.palaceOutdoorMesh.position.set(0, 0.25, -155);
      this.outdoorGroup.add(this.palaceOutdoorMesh);
    },

    getPalaceDoorAction: function (pos) {
      if (!pos) return null;
      if (this.inPalace) {
        if (Math.hypot(pos.x, pos.z - 19.5) < 4.5) {
          return { type: 'exit', label: '🚪 الخروج إلى المدينة' };
        }
      } else {
        if (Math.hypot(pos.x, pos.z + 135) < 6.0) {
          return { type: 'enter', label: '🏰 دخول القصر الملكي' };
        }
      }
      return null;
    },

    enterPalace: function () {
      if (this.inPalace || !this.scene) return;
      this.savedOutdoorPos = G.PlayerEntity.pos.clone();
      this.inPalace = true;

      if (G.UI) G.UI.toast('🏰 جاري تحميل القصر الملكي...');

      // Hide & pause outdoor world so GPU renders ONLY the Palace Interior
      if (this.outdoorGroup) this.outdoorGroup.visible = false;
      if (G.WorldTerrain) {
        if (G.WorldTerrain.waterMesh) G.WorldTerrain.waterMesh.visible = false;
        Object.keys(G.WorldTerrain.chunks).forEach(function (k) {
          const ch = G.WorldTerrain.chunks[k];
          if (ch.mesh) ch.mesh.visible = false;
          if (ch.propsGroup) ch.propsGroup.visible = false;
        });
      }
      if (G.Entities) {
        G.Entities.npcs.forEach(function (n) { if (n.rig && n.rig.root) n.rig.root.visible = false; });
        G.Entities.enemies.forEach(function (e) { if (e.rig && e.rig.root) e.rig.root.visible = false; });
      }

      const built = buildPalaceInteriorScene(this.scene);
      this.palaceGroup = built.group;
      this.palaceColliders = built.colliders;

      G.PlayerEntity.pos.set(0, 0.25, 15.5);
      G.PlayerEntity.yaw = Math.PI;
      if (G.PlayerEntity.rig && G.PlayerEntity.rig.root) {
        G.PlayerEntity.rig.root.position.copy(G.PlayerEntity.pos);
        G.PlayerEntity.rig.root.rotation.y = G.PlayerEntity.yaw;
      }
    },

    exitPalace: function () {
      if (!this.inPalace || !this.scene) return;
      this.inPalace = false;

      if (this.palaceGroup) {
        this.palaceGroup.traverse(function (obj) {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach(function (m) { m.dispose(); });
            else obj.material.dispose();
          }
        });
        this.scene.remove(this.palaceGroup);
        this.palaceGroup = null;
      }
      this.palaceColliders = [];

      if (this.outdoorGroup) this.outdoorGroup.visible = true;
      if (G.WorldTerrain) {
        if (G.WorldTerrain.waterMesh) G.WorldTerrain.waterMesh.visible = true;
        Object.keys(G.WorldTerrain.chunks).forEach(function (k) {
          const ch = G.WorldTerrain.chunks[k];
          if (ch.mesh) ch.mesh.visible = true;
          if (ch.propsGroup) ch.propsGroup.visible = true;
        });
      }
      if (G.Entities) {
        G.Entities.npcs.forEach(function (n) { if (n.rig && n.rig.root) n.rig.root.visible = true; });
        G.Entities.enemies.forEach(function (e) { if (e.rig && e.rig.root) e.rig.root.visible = true; });
      }

      G.PlayerEntity.pos.set(0, 0.25, -132);
      G.PlayerEntity.yaw = 0;
      if (G.UI) G.UI.toast('🌤️ عدت إلى عاصمة الساكورا');
    },

    populateChunk: function (cx, cz, size) {
      const assets = initSharedAssets(this.grassUniformTime);
      const group = new THREE.Group();
      const baseSeed = cx * 73856093 ^ cz * 19349663;
      const worldX = cx * size;
      const worldZ = cz * size;

      const info = G.WorldTerrain.getNearestRegion(worldX, worldZ);
      const reg = info.region;
      const inCityZone = info.dist < 235;

      const treeTransforms = [];
      const treeColors = [];
      const houseTransforms = [];
      const houseRoofColors = [];
      const houseWallColors = [];
      const chunkCols = [];
      const chunkKey = cx + ',' + cz;

      const dummy = new THREE.Object3D();
      const tmpColor = new THREE.Color();

      if (inCityZone) {
        // ULTRA-DENSE MEGA-CITY (10x10 grid = 100 slots per 80x80m chunk!)
        for (let gx = 0; gx < 10; gx++) {
          for (let gz = 0; gz < 10; gz++) {
            const idx = gx * 10 + gz;
            const r1 = seededRand(baseSeed + idx * 17 + 3);
            const r2 = seededRand(baseSeed + idx * 31 + 7);
            const px = worldX - size * 0.45 + gx * (size * 0.092) + (r1 - 0.5) * 1.8;
            const pz = worldZ - size * 0.45 + gz * (size * 0.092) + (r2 - 0.5) * 1.8;
            const distToCenter = Math.hypot(px - reg.cx, pz - reg.cz);

            if (distToCenter < 22 || distToCenter > 198) continue;
            if (reg.id === 'sakura' && Math.abs(px) < 30 && pz < -124 && pz > -186) continue;
            if (G.WorldTerrain.isOnCityRoad(px, pz, reg)) continue;
            if (reg.id === 'sakura' && Math.abs(pz - G.WorldTerrain.getRiverCenterZ(px)) < 8.5) continue;

            const r = seededRand(baseSeed + idx * 43 + 11);
            if (r > 0.72) {
              // City Trees along plazas & courtyards
              const py = G.WorldTerrain.getHeightAt(px, pz);
              const sc = 0.85 + r2 * 0.55;
              dummy.position.set(px, py, pz);
              dummy.rotation.set(0, r1 * Math.PI * 2, 0);
              dummy.scale.setScalar(sc);
              dummy.updateMatrix();
              treeTransforms.push(dummy.matrix.clone());
              chunkCols.push({ type: 'circle', x: px, z: pz, r: 0.42 * sc });
              tmpColor.setHex(reg.treeColor).offsetHSL((r1 - 0.5) * 0.04, 0, (r2 - 0.5) * 0.08);
              treeColors.push(tmpColor.clone());
            } else if (r > 0.66 && idx % 5 === 0) {
              const stall = createMarketStall(reg.roofColor);
              stall.position.set(px, 0.25, pz);
              const sRot = Math.floor(r * 4) * (Math.PI / 2);
              stall.rotation.y = sRot;
              chunkCols.push({ type: 'box', x: px, z: pz, hw: 1.7, hd: 0.85, cos: Math.cos(sRot), sin: Math.sin(sRot) });
              group.add(stall);
            } else {
              // Dense multi-story anime houses
              const w = 3.8 + r1 * 3.0;
              const h = 3.4 + r * 5.2;
              const d = 3.8 + r2 * 2.8;
              const hRot = Math.atan2(reg.cx - px, reg.cz - pz);
              dummy.position.set(px, 0.25, pz);
              dummy.rotation.set(0, hRot, 0);
              dummy.scale.set(w, h, d);
              dummy.updateMatrix();
              houseTransforms.push(dummy.matrix.clone());
              chunkCols.push({ type: 'box', x: px, z: pz, hw: w * 0.5, hd: d * 0.5, cos: Math.cos(hRot), sin: Math.sin(hRot) });
              tmpColor.setHex(reg.roofColor).offsetHSL((r1 - 0.5) * 0.05, 0, (r2 - 0.5) * 0.1);
              houseRoofColors.push(tmpColor.clone());
              tmpColor.setHex(reg.wallColor).offsetHSL(0, 0, (r1 - 0.5) * 0.06);
              houseWallColors.push(tmpColor.clone());
            }

            if (idx % 16 === 0) {
              const lan = createLantern();
              lan.position.set(px + 3.2, 0.25, pz + 3.2);
              group.add(lan);
            }
          }
        }

        // City Perimeter Wall Ring
        for (let w = 0; w < 4; w++) {
          const rW = seededRand(baseSeed + 900 + w * 29);
          const wx = worldX + (rW - 0.5) * size;
          const wz = worldZ + (seededRand(baseSeed + 950 + w * 31) - 0.5) * size;
          const dCenter = Math.hypot(wx - reg.cx, wz - reg.cz);
          if (Math.abs(dCenter - 206) < 12) {
            const lx = wx - reg.cx;
            const lz = wz - reg.cz;
            if (Math.abs(lx) < 10 || Math.abs(lz) < 10) continue;
            const seg = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 2.4), assets.wallMat);
            const wRot = Math.atan2(lx, lz);
            seg.position.set(wx, 3.2, wz);
            seg.rotation.y = wRot;
            seg.castShadow = true;
            chunkCols.push({ type: 'box', x: wx, z: wz, hw: 8.0, hd: 1.2, cos: Math.cos(wRot), sin: Math.sin(wRot) });
            group.add(seg);
          }
        }
      } else {
        // ULTRA-DENSE WILDERNESS: 240+ Trees + Countryside Villages/Cottages per chunk!
        const treeSlots = 105;
        const placedTrees = [];
        for (let i = 0; i < treeSlots; i++) {
          const r1 = seededRand(baseSeed + i * 17 + 5);
          const r2 = seededRand(baseSeed + i * 31 + 13);
          const r3 = seededRand(baseSeed + i * 53 + 19);
          const px = worldX + (r1 - 0.5) * (size - 2);
          const pz = worldZ + (r2 - 0.5) * (size - 2);
          const py = G.WorldTerrain.getHeightAt(px, pz);
          if (py < -0.3) continue;

          const biome = G.WorldTerrain.getBiomeAt(px, pz);
          if ((biome.id === 'crystal' || biome.id === 'volcanic') && i % 22 === 0) {
            const sp = createCrystalSpire(biome.id === 'volcanic' ? 0xf97316 : biome.region.treeColor, 0.85 + r1 * 1.1);
            sp.position.set(px, py, pz);
            sp.rotation.y = r2 * Math.PI * 2;
            group.add(sp);
            continue;
          }

          let tooClose = false;
          for (let pt = 0; pt < placedTrees.length; pt++) {
            const dx = px - placedTrees[pt][0];
            const dz = pz - placedTrees[pt][1];
            if (dx * dx + dz * dz < 42.25) { tooClose = true; break; }
          }
          if (tooClose) continue;
          placedTrees.push([px, pz]);

          const sc = 0.75 + r3 * 0.85;
          dummy.position.set(px, py, pz);
          dummy.rotation.set(0, r1 * Math.PI * 2, 0);
          dummy.scale.setScalar(sc);
          dummy.updateMatrix();
          treeTransforms.push(dummy.matrix.clone());
          chunkCols.push({ type: 'circle', x: px, z: pz, r: 0.42 * sc });
          tmpColor.setHex(biome.region.treeColor).offsetHSL((r1 - 0.5) * 0.05, 0, (r2 - 0.5) * 0.12);
          treeColors.push(tmpColor.clone());
        }

        // Scenic Countryside Houses / Hamlets outside cities (14 per chunk!)
        for (let h = 0; h < 14; h++) {
          const r1 = seededRand(baseSeed + 1200 + h * 41);
          const r2 = seededRand(baseSeed + 1400 + h * 59);
          const px = worldX + (r1 - 0.5) * (size - 10);
          const pz = worldZ + (r2 - 0.5) * (size - 10);
          const py = G.WorldTerrain.getHeightAt(px, pz);
          if (py < 0.0) continue;

          const biome = G.WorldTerrain.getBiomeAt(px, pz);
          const cw = 4.2 + r1 * 2.2;
          const cd = 4.0 + r2 * 2.0;
          const cRot = r1 * Math.PI * 2;
          dummy.position.set(px, py - 0.1, pz);
          dummy.rotation.set(0, cRot, 0);
          dummy.scale.set(cw, 3.2 + r2 * 2.4, cd);
          dummy.updateMatrix();
          houseTransforms.push(dummy.matrix.clone());
          chunkCols.push({ type: 'box', x: px, z: pz, hw: cw * 0.5, hd: cd * 0.5, cos: Math.cos(cRot), sin: Math.sin(cRot) });
          tmpColor.setHex(biome.region.roofColor);
          houseRoofColors.push(tmpColor.clone());
          tmpColor.setHex(biome.region.wallColor);
          houseWallColors.push(tmpColor.clone());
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

      // Build Batched InstancedMesh for Trees (Only 2 Draw Calls for 240+ Trees!)
      if (treeTransforms.length > 0) {
        const tCount = treeTransforms.length;
        const trunkInst = new THREE.InstancedMesh(assets.trunkGeo, assets.trunkMat, tCount);
        const canopyInst = new THREE.InstancedMesh(assets.canopyGeo, assets.canopyMat, tCount);
        trunkInst.castShadow = false;
        canopyInst.castShadow = false;
        canopyInst.receiveShadow = true;
        trunkInst.userData.sharedAsset = true;
        canopyInst.userData.sharedAsset = true;

        for (let i = 0; i < tCount; i++) {
          trunkInst.setMatrixAt(i, treeTransforms[i]);
          canopyInst.setMatrixAt(i, treeTransforms[i]);
          canopyInst.setColorAt(i, treeColors[i]);
        }
        trunkInst.instanceMatrix.needsUpdate = true;
        canopyInst.instanceMatrix.needsUpdate = true;
        if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
        group.add(trunkInst, canopyInst);
      }

      // Build Batched InstancedMesh for Houses (Only 3 Draw Calls for 80+ Houses!)
      if (houseTransforms.length > 0) {
        const hCount = houseTransforms.length;
        const bodyInst = new THREE.InstancedMesh(assets.bodyGeo, assets.houseBodyMat, hCount);
        const roofInst = new THREE.InstancedMesh(assets.roofGeo, assets.houseRoofMat, hCount);
        const winInst = new THREE.InstancedMesh(assets.winGeo, assets.houseWinMat, hCount);
        bodyInst.castShadow = true;
        bodyInst.receiveShadow = true;
        roofInst.castShadow = false;
        roofInst.receiveShadow = true;
        bodyInst.userData.sharedAsset = true;
        roofInst.userData.sharedAsset = true;
        winInst.userData.sharedAsset = true;

        for (let i = 0; i < hCount; i++) {
          bodyInst.setMatrixAt(i, houseTransforms[i]);
          roofInst.setMatrixAt(i, houseTransforms[i]);
          winInst.setMatrixAt(i, houseTransforms[i]);
          bodyInst.setColorAt(i, houseWallColors[i]);
          roofInst.setColorAt(i, houseRoofColors[i]);
        }
        bodyInst.instanceMatrix.needsUpdate = true;
        roofInst.instanceMatrix.needsUpdate = true;
        winInst.instanceMatrix.needsUpdate = true;
        if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
        if (roofInst.instanceColor) roofInst.instanceColor.needsUpdate = true;
        group.add(bodyInst, roofInst, winInst);
      }

      // ULTRA-DENSE GPU-ANIMATED GRASS ON EVERY CHUNK (1,600 clumps = 4,800 blades/chunk!)
      const grassMax = inCityZone ? 280 : 540;
      const grassInst = new THREE.InstancedMesh(assets.grassGeo, assets.grassMat, grassMax);
      grassInst.receiveShadow = true;
      grassInst.userData.sharedAsset = true;
      let gPlaced = 0;

      for (let i = 0; i < grassMax * 2 && gPlaced < grassMax; i++) {
        const r1 = seededRand(baseSeed + 3000 + i * 19);
        const r2 = seededRand(baseSeed + 5000 + i * 37);
        const gx = worldX + (r1 - 0.5) * size;
        const gz = worldZ + (r2 - 0.5) * size;

        if (G.WorldTerrain.isOnVillageRoad(gx, gz)) continue;
        if (Math.abs(gz - G.WorldTerrain.getRiverCenterZ(gx)) < 6.5) continue;

        const gy = G.WorldTerrain.getHeightAt(gx, gz);
        if (gy < -0.15) continue;

        const biome = G.WorldTerrain.getBiomeAt(gx, gz);
        const sc = 0.65 + r2 * 0.95;
        dummy.position.set(gx, gy, gz);
        dummy.rotation.set(0, r1 * Math.PI * 2, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        grassInst.setMatrixAt(gPlaced, dummy.matrix);

        tmpColor.setRGB(biome.ground[0] * 0.95, Math.min(1, biome.ground[1] * 1.15), biome.ground[2] * 0.95);
        tmpColor.offsetHSL((r1 - 0.5) * 0.04, 0.08, (r2 - 0.5) * 0.10);
        grassInst.setColorAt(gPlaced, tmpColor);
        gPlaced++;
      }
      grassInst.count = gPlaced;
      grassInst.instanceMatrix.needsUpdate = true;
      if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
      group.add(grassInst);

      this.colliders[chunkKey] = chunkCols;
      this.scene.add(group);
      return group;
    },

    removeChunkChests: function (chunkKey) {
      delete this.colliders[chunkKey];
      this.chests = this.chests.filter(function (ch) {
        return ch.chunkKey !== chunkKey;
      });
    },

    resolveCollision: function (pos, radius) {
      const r = radius || 0.48;
      const size = G.CONFIG.CHUNK_SIZE;
      const pcx = Math.round(pos.x / size);
      const pcz = Math.round(pos.z / size);

      function pushList(list) {
        if (!list) return;
        for (let i = 0; i < list.length; i++) {
          const c = list[i];
          if (c.type === 'circle') {
            const dx = pos.x - c.x;
            const dz = pos.z - c.z;
            const minD = c.r + r;
            const dSq = dx * dx + dz * dz;
            if (dSq < minD * minD && dSq > 0.00001) {
              const d = Math.sqrt(dSq);
              const push = (minD - d) / d;
              pos.x += dx * push;
              pos.z += dz * push;
            }
          } else {
            const dx = pos.x - c.x;
            const dz = pos.z - c.z;
            // Transform into OBB local space
            const lx = dx * c.cos - dz * c.sin;
            const lz = dx * c.sin + dz * c.cos;
            const ex = c.hw + r;
            const ez = c.hd + r;
            if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
              const ox = ex - Math.abs(lx);
              const oz = ez - Math.abs(lz);
              let plx = 0, plz = 0;
              if (ox < oz) {
                plx = lx >= 0 ? ox : -ox;
              } else {
                plz = lz >= 0 ? oz : -oz;
              }
              pos.x += plx * c.cos + plz * c.sin;
              pos.z += -plx * c.sin + plz * c.cos;
            }
          }
        }
      }

      if (this.inPalace) {
        pushList(this.palaceColliders);
        return;
      }
      pushList(this.staticColliders);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          pushList(this.colliders[(pcx + dx) + ',' + (pcz + dz)]);
        }
      }
    },

    update: function (timeSec, playerPos) {
      this.grassUniformTime.value = timeSec;
      if (playerPos) this.grassUniformPlayer.value.copy(playerPos);
      if (this.palaceOutdoorMesh && this.palaceOutdoorMesh.userData.emblem) { this.palaceOutdoorMesh.userData.emblem.rotation.y = timeSec * 0.9; }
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
