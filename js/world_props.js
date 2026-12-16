(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  // أسماء ملفات البيوت الثلاثة في المجلد الرئيسي بجانب index.html
  G.CUSTOM_BUILDINGS = {
    house1: 'house1.glb', // الشارع الغربي
    house2: 'house2.glb', // الشارع الشرقي
    house3: 'house3.glb'  // الشارع الجنوبي
  };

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

    // 1. High-Detail Shared Tree Assets (512x512 Bark + Normal, Golden-Angle Non-Tangled Branches, Alpha-Cutout Leaf Sprays)
    function buildTreeTextures() {
      // A) 512x512 Detailed Bark Albedo + Normal Map
      const bSize = 512;
      const barkCanvas = document.createElement('canvas');
      barkCanvas.width = bSize;
      barkCanvas.height = bSize;
      const bCtx = barkCanvas.getContext('2d');

      const barkHeight = new Float32Array(bSize * bSize);
      const imgData = bCtx.createImageData(bSize, bSize);
      const d = imgData.data;

      for (let y = 0; y < bSize; y++) {
        const ny = y / bSize;
        for (let x = 0; x < bSize; x++) {
          const nx = x / bSize;
          // Tileable vertical bark furrows + organic ridges + knots
          const a1 = nx * Math.PI * 2;
          const ridge1 = Math.sin(a1 * 14 + Math.sin(ny * Math.PI * 6) * 1.4);
          const ridge2 = Math.sin(a1 * 29 + Math.cos(ny * Math.PI * 14 + a1 * 3) * 1.8) * 0.55;
          const ridge3 = Math.sin(a1 * 64 + ny * Math.PI * 28) * 0.25;
          const grain = (seededRand(x * 37 + y * 131) - 0.5) * 0.28;
          // Subtle wood knot
          const kx = ((nx - 0.5 + 1) % 1) - 0.5;
          const ky = ((ny - 0.42 + 1) % 1) - 0.5;
          const kd = Math.hypot(kx * 2.2, ky * 1.2);
          const knot = kd < 0.14 ? Math.cos((kd / 0.14) * Math.PI * 0.5) * 0.45 : 0;

          let h = 0.5 + ridge1 * 0.26 + ridge2 * 0.16 + ridge3 * 0.08 + grain * 0.12 + knot;
          h = Math.max(0.0, Math.min(1.0, h));
          barkHeight[y * bSize + x] = h;

          // Rich warm wood tones: deep crevice shadow -> mid bark -> sunlit ridge
          const r = Math.round(52 + h * 76 + knot * 22);
          const g = Math.round(36 + h * 54 + knot * 12);
          const b = Math.round(24 + h * 36);
          const idx = (y * bSize + x) * 4;
          d[idx] = Math.min(255, r);
          d[idx + 1] = Math.min(255, g);
          d[idx + 2] = Math.min(255, b);
          d[idx + 3] = 255;
        }
      }
      bCtx.putImageData(imgData, 0, 0);

      // Sobel Normal Map from barkHeight
      const nCanvas = document.createElement('canvas');
      nCanvas.width = bSize;
      nCanvas.height = bSize;
      const nCtx = nCanvas.getContext('2d');
      const nImg = nCtx.createImageData(bSize, bSize);
      const nd = nImg.data;
      const strength = 4.2;
      for (let y = 0; y < bSize; y++) {
        const ym = (y - 1 + bSize) % bSize;
        const yp = (y + 1) % bSize;
        for (let x = 0; x < bSize; x++) {
          const xm = (x - 1 + bSize) % bSize;
          const xp = (x + 1) % bSize;
          const dx = (barkHeight[y * bSize + xp] - barkHeight[y * bSize + xm]) * strength;
          const dy = (barkHeight[yp * bSize + x] - barkHeight[ym * bSize + x]) * strength;
          const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + 1.0);
          const idx = (y * bSize + x) * 4;
          nd[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
          nd[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
          nd[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
          nd[idx + 3] = 255;
        }
      }
      nCtx.putImageData(nImg, 0, 0);

      const barkMap = new THREE.CanvasTexture(barkCanvas);
      barkMap.wrapS = THREE.RepeatWrapping;
      barkMap.wrapT = THREE.RepeatWrapping;
      barkMap.repeat.set(2, 3);
      barkMap.encoding = THREE.sRGBEncoding;

      const barkNormal = new THREE.CanvasTexture(nCanvas);
      barkNormal.wrapS = THREE.RepeatWrapping;
      barkNormal.wrapT = THREE.RepeatWrapping;
      barkNormal.repeat.set(2, 3);

      // B) 512x512 High-Detail Botanical Leaf-Spray Alpha-Cutout Texture + Normal Map
      const lSize = 512;
      const leafCanvas = document.createElement('canvas');
      leafCanvas.width = lSize;
      leafCanvas.height = lSize;
      const lCtx = leafCanvas.getContext('2d');
      lCtx.clearRect(0, 0, lSize, lSize);

      // Draw fine central twig stems
      lCtx.strokeStyle = 'rgba(130, 120, 105, 0.95)';
      lCtx.lineCap = 'round';
      const stemPaths = [
        [256, 465, 256, 250, 256, 75],
        [256, 355, 165, 285, 85, 210],
        [256, 355, 347, 285, 427, 210],
        [256, 235, 175, 170, 115, 110],
        [256, 235, 337, 170, 397, 110]
      ];
      stemPaths.forEach(function (sp) {
        lCtx.lineWidth = 5;
        lCtx.beginPath();
        lCtx.moveTo(sp[0], sp[1]);
        lCtx.quadraticCurveTo(sp[2], sp[3], sp[4], sp[5]);
        lCtx.stroke();
      });

      function drawBotanicalLeaf(cx, cy, angle, len, wid, shade) {
        lCtx.save();
        lCtx.translate(cx, cy);
        lCtx.rotate(angle);

        const grad = lCtx.createLinearGradient(0, 0, 0, -len);
        const cBase = Math.round(145 + shade * 60);
        const cTip = Math.min(255, Math.round(215 + shade * 40));
        grad.addColorStop(0, 'rgb(' + cBase + ',' + cBase + ',' + cBase + ')');
        grad.addColorStop(1, 'rgb(' + cTip + ',' + cTip + ',' + cTip + ')');

        lCtx.fillStyle = grad;
        lCtx.beginPath();
        lCtx.moveTo(0, 0);
        lCtx.bezierCurveTo(-wid, -len * 0.28, -wid * 0.85, -len * 0.72, 0, -len);
        lCtx.bezierCurveTo(wid * 0.85, -len * 0.72, wid, -len * 0.28, 0, 0);
        lCtx.closePath();
        lCtx.fill();

        // Subtle midrib vein
        lCtx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        lCtx.lineWidth = 1.4;
        lCtx.beginPath();
        lCtx.moveTo(0, -2);
        lCtx.lineTo(0, -len * 0.86);
        lCtx.stroke();

        lCtx.restore();
      }

      // Layer 1: Inner shaded leaves for volumetric depth
      for (let i = 0; i < 64; i++) {
        const r1 = seededRand(i * 19 + 7);
        const r2 = seededRand(i * 43 + 11);
        const r3 = seededRand(i * 71 + 23);
        const ang = r1 * Math.PI * 2;
        const rad = 24 + r2 * 140;
        const lx = 256 + Math.cos(ang) * rad;
        const ly = 260 + Math.sin(ang) * rad * 0.92;
        const leafAng = ang + Math.PI * 0.5 + (r3 - 0.5) * 0.9;
        drawBotanicalLeaf(lx, ly, leafAng, 48 + r3 * 28, 17 + r1 * 8, 0.15 + r2 * 0.35);
      }

      // Layer 2: Sunlit outer crisp leaves arranged around branch tips
      for (let i = 0; i < 72; i++) {
        const r1 = seededRand(i * 29 + 101);
        const r2 = seededRand(i * 53 + 211);
        const r3 = seededRand(i * 89 + 307);
        const ang = (i / 72) * Math.PI * 2 + (r1 - 0.5) * 0.22;
        const rad = 75 + r2 * 128;
        const lx = 256 + Math.cos(ang) * rad;
        const ly = 256 + Math.sin(ang) * rad * 0.94;
        const leafAng = ang + Math.PI * 0.5 + (r3 - 0.5) * 0.7;
        drawBotanicalLeaf(lx, ly, leafAng, 44 + r3 * 26, 15 + r1 * 7, 0.55 + r2 * 0.45);
      }

      const leafMap = new THREE.CanvasTexture(leafCanvas);
      leafMap.encoding = THREE.sRGBEncoding;

      // Leaf Normal Map from luminance
      const lImg = lCtx.getImageData(0, 0, lSize, lSize).data;
      const lnCanvas = document.createElement('canvas');
      lnCanvas.width = lSize;
      lnCanvas.height = lSize;
      const lnCtx = lnCanvas.getContext('2d');
      const lnImg = lnCtx.createImageData(lSize, lSize);
      const lnd = lnImg.data;
      const lStrength = 2.6;
      for (let y = 0; y < lSize; y++) {
        const ym = Math.max(0, y - 1);
        const yp = Math.min(lSize - 1, y + 1);
        for (let x = 0; x < lSize; x++) {
          const xm = Math.max(0, x - 1);
          const xp = Math.min(lSize - 1, x + 1);
          const hL = lImg[(y * lSize + xm) * 4] / 255;
          const hR = lImg[(y * lSize + xp) * 4] / 255;
          const hU = lImg[(ym * lSize + x) * 4] / 255;
          const hD = lImg[(yp * lSize + x) * 4] / 255;
          const dx = (hR - hL) * lStrength;
          const dy = (hD - hU) * lStrength;
          const inv = 1.0 / Math.sqrt(dx * dx + dy * dy + 1.0);
          const idx = (y * lSize + x) * 4;
          lnd[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
          lnd[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
          lnd[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
          lnd[idx + 3] = 255;
        }
      }
      lnCtx.putImageData(lnImg, 0, 0);
      const leafNormal = new THREE.CanvasTexture(lnCanvas);

      return { barkMap: barkMap, barkNormal: barkNormal, leafMap: leafMap, leafNormal: leafNormal };
    }

    const treeTex = buildTreeTextures();

    // Build Non-Tangled, Tapered Tree Skeleton (Main Trunk + 4 Root Buttresses + 5 Golden-Angle Limbs + Secondary Twigs)
    const woodParts = [];
    const branchTips = [];

    function makeOrientedLimb(p0, p1, rBottom, rTop, radSegs) {
      const dir = new THREE.Vector3().subVectors(p1, p0);
      const len = dir.length();
      const g = new THREE.CylinderGeometry(rTop, rBottom, len, radSegs, 2);
      g.translate(0, len * 0.5, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      const m = new THREE.Matrix4().compose(p0, q, new THREE.Vector3(1, 1, 1));
      g.applyMatrix4(m);
      return g;
    }

    // Main curved & root-flared trunk
    const mainTrunk = new THREE.CylinderGeometry(0.105, 0.30, 3.35, 12, 6);
    mainTrunk.translate(0, 1.675, 0);
    const tPos = mainTrunk.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const y = tPos.getY(i);
      const t = Math.max(0, Math.min(1, y / 3.35));
      let x = tPos.getX(i);
      let z = tPos.getZ(i);
      if (t < 0.22) {
        const flare = 1.0 + Math.pow(1.0 - t / 0.22, 2) * 0.55;
        x *= flare;
        z *= flare;
      }
      x += Math.sin(t * Math.PI) * 0.12;
      z += Math.cos(t * Math.PI * 0.85) * 0.06 - 0.06;
      tPos.setXYZ(i, x, y, z);
    }
    mainTrunk.computeVertexNormals();
    woodParts.push(mainTrunk);

    // 4 Ground-anchoring root buttresses
    for (let r = 0; r < 4; r++) {
      const ra = (r / 4) * Math.PI * 2 + 0.35;
      const rStart = new THREE.Vector3(Math.cos(ra) * 0.14, 0.52, Math.sin(ra) * 0.14);
      const rEnd = new THREE.Vector3(Math.cos(ra) * 0.62, -0.08, Math.sin(ra) * 0.62);
      woodParts.push(makeOrientedLimb(rStart, rEnd, 0.12, 0.045, 7));
    }

    // 5 Primary limbs spaced by Golden Angle (137.5 deg) so branches NEVER tangle
    const goldenAngle = 2.39996323;
    for (let b = 0; b < 5; b++) {
      const t = 0.56 + b * 0.095;
      const startY = t * 3.35;
      const startX = Math.sin(t * Math.PI) * 0.12;
      const startZ = Math.cos(t * Math.PI * 0.85) * 0.06 - 0.06;
      const az = b * goldenAngle + 0.4;
      const reach = 1.28 - b * 0.08;
      const rise = 0.92 + b * 0.10;

      const p0 = new THREE.Vector3(startX, startY, startZ);
      const p1 = new THREE.Vector3(
        startX + Math.cos(az) * reach,
        startY + rise,
        startZ + Math.sin(az) * reach
      );
      woodParts.push(makeOrientedLimb(p0, p1, 0.095 - b * 0.008, 0.042, 8));
      branchTips.push({ pos: p1.clone(), size: 1.55 - b * 0.05 });

      // 2 Clean outward-forking secondary twigs per primary limb (never crossing inward)
      const forkBase = new THREE.Vector3().lerpVectors(p0, p1, 0.58);
      for (let s = -1; s <= 1; s += 2) {
        const subAz = az + s * 0.58;
        const subEnd = new THREE.Vector3(
          forkBase.x + Math.cos(subAz) * (reach * 0.58),
          forkBase.y + rise * 0.56,
          forkBase.z + Math.sin(subAz) * (reach * 0.58)
        );
        woodParts.push(makeOrientedLimb(forkBase, subEnd, 0.046, 0.022, 6));
        branchTips.push({ pos: subEnd.clone(), size: 1.25 });
      }
    }

    // Crown leader branch
    const crownStart = new THREE.Vector3(0.02, 3.22, -0.04);
    const crownEnd = new THREE.Vector3(0.05, 4.18, 0.02);
    woodParts.push(makeOrientedLimb(crownStart, crownEnd, 0.085, 0.032, 7));
    branchTips.push({ pos: crownEnd.clone(), size: 1.65 });

    const trunkGeo = mergeGeos(woodParts);
    woodParts.forEach(function (g) { g.dispose(); });

    // Build Curved Crossed Leaf-Card Rosettes anchored directly to every branch tip
    const leafCardGeos = [];
    function makeCurvedLeafCard(size, rotY, tiltX, pos) {
      const cg = new THREE.PlaneGeometry(size, size, 2, 2);
      const cPos = cg.attributes.position;
      for (let i = 0; i < cPos.count; i++) {
        const px = cPos.getX(i);
        const py = cPos.getY(i);
        const dist = Math.hypot(px, py) / (size * 0.707);
        cPos.setZ(i, (1.0 - dist * dist) * size * 0.16);
      }
      cg.computeVertexNormals();
      cg.rotateX(tiltX);
      cg.rotateY(rotY);
      cg.translate(pos.x, pos.y, pos.z);
      return cg;
    }

    branchTips.forEach(function (tip, idx) {
      const baseRot = idx * 1.13;
      leafCardGeos.push(makeCurvedLeafCard(tip.size, baseRot, 0.28, tip.pos));
      leafCardGeos.push(makeCurvedLeafCard(tip.size * 0.96, baseRot + Math.PI * 0.36, -0.32, tip.pos));
      leafCardGeos.push(makeCurvedLeafCard(tip.size * 0.90, baseRot + Math.PI * 0.72, 1.05, tip.pos));
    });

    const canopyGeo = mergeGeos(leafCardGeos);
    leafCardGeos.forEach(function (g) { g.dispose(); });

    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: treeTex.barkMap,
      normalMap: treeTex.barkNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.90,
      metalness: 0.02,
      envMapIntensity: 0.24
    });

    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: treeTex.leafMap,
      normalMap: treeTex.leafNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      alphaTest: 0.38,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.03,
      envMapIntensity: 0.32
    });
    canopyMat.onBeforeCompile = function (shader) {
      shader.uniforms.uWindTime = windTimeUniform;
      shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float hFactor = max(0.0, position.y - 2.0) * 0.045;
         float tPhase = instanceMatrix[3][0] * 0.23 + instanceMatrix[3][2] * 0.31;
         transformed.x += sin(uWindTime * 1.85 + tPhase + position.y * 0.6) * hFactor;
         transformed.z += cos(uWindTime * 1.45 + tPhase + position.x * 0.5) * hFactor * 0.7;`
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

    // Memory-Safe 3-Tier Tree LOD (Prevents iOS Safari Jetsam RAM Crash!)
    // - LOD0 (< 24m): High Detail (3D tree.glb if <=18k tris, else 512px 6-plane volumetric)
    // - LOD1 (24m..62m): Medium Detail (256px 2-plane crossed impostor)
    // - LOD2 (> 62m): Low Detail (128px single-plane lightweight impostor)
    function buildImpostorGeo(planesCount, sizeW, sizeH) {
      const list = [];
      for (let i = 0; i < planesCount; i++) {
        const p = new THREE.PlaneGeometry(sizeW, sizeH);
        p.rotateY((i / planesCount) * Math.PI);
        p.translate(0, sizeH * 0.50, 0);
        list.push(p);
      }
      const merged = mergeGeos(list);
      list.forEach(function (g) { g.dispose(); });
      return merged;
    }

    function bakeTreeImpostorTex(renderer, parts, resSize) {
      if (!renderer || !parts || parts.length === 0) return null;
      try {
        const rt = new THREE.WebGLRenderTarget(resSize, resSize, {
          minFilter: THREE.LinearMipmapLinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          generateMipmaps: true
        });
        const tmpScene = new THREE.Scene();
        tmpScene.add(new THREE.AmbientLight(0xffffff, 1.35));
        const dir = new THREE.DirectionalLight(0xfffbeb, 1.15);
        dir.position.set(4, 8, 6);
        tmpScene.add(dir);

        const group = new THREE.Group();
        parts.forEach(function (p) { group.add(new THREE.Mesh(p.geo, p.mat)); });
        tmpScene.add(group);

        const cam = new THREE.OrthographicCamera(-2.8, 2.8, 2.8, -2.8, 0.1, 30);
        cam.position.set(0, 2.7, 12);
        cam.lookAt(0, 2.7, 0);

        const prevTarget = renderer.getRenderTarget();
        const prevClearColor = renderer.getClearColor(new THREE.Color());
        const prevClearAlpha = renderer.getClearAlpha();
        const prevTone = renderer.toneMapping;

        renderer.toneMapping = THREE.NoToneMapping;
        renderer.setRenderTarget(rt);
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, true, true);
        renderer.render(tmpScene, cam);

        renderer.setRenderTarget(prevTarget);
        renderer.setClearColor(prevClearColor, prevClearAlpha);
        renderer.toneMapping = prevTone;

        return new THREE.MeshStandardMaterial({
          map: rt.texture,
          alphaTest: 0.35,
          transparent: false,
          side: THREE.DoubleSide,
          roughness: 0.85,
          metalness: 0.02,
          envMapIntensity: 0.45
        });
      } catch (e) {
        return null;
      }
    }

    function disposeObjectTree(obj) {
      if (!obj) return;
      obj.traverse(function (c) {
        if (c.geometry) c.geometry.dispose();
        if (c.material) {
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          mats.forEach(function (m) {
            if (!m) return;
            ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach(function (k) {
              if (m[k] && m[k].dispose) m[k].dispose();
            });
            m.dispose();
          });
        }
      });
    }

    function buildTreeInstancesForGroup(parentGroup, treeTransforms, treeColors, assets) {
      const treeGroup = new THREE.Group();
      treeGroup.userData.isTreeBatch = true;
      const tCount = treeTransforms.length;
      if (tCount === 0) return { treeGroup: treeGroup, impostorInst: null };

      let impostorInst = null;
      if (assets.lod2Mat && assets.lod2Geo) {
        impostorInst = new THREE.InstancedMesh(assets.lod2Geo, assets.lod2Mat, tCount);
        impostorInst.castShadow = false;
        impostorInst.receiveShadow = true;
        impostorInst.userData.sharedAsset = true;
        for (let i = 0; i < tCount; i++) {
          impostorInst.setMatrixAt(i, treeTransforms[i]);
        }
        impostorInst.instanceMatrix.needsUpdate = true;
        treeGroup.add(impostorInst);
      } else {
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
        treeGroup.add(trunkInst, canopyInst);
      }

      parentGroup.add(treeGroup);
      return { treeGroup: treeGroup, impostorInst: impostorInst };
    }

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
      wallMat: wallMat,
      lod0Geo: buildImpostorGeo(6, 5.6, 5.6),
      lod1Geo: buildImpostorGeo(2, 5.6, 5.6),
      lod2Geo: buildImpostorGeo(1, 5.5, 5.5),
      lod0Mat: null,
      lod1Mat: null,
      lod2Mat: null,
      lod0Pool: null,
      lod1Pool: null,
      maxLod0: 6,
      maxLod1: 26,
      treeChunkRecords: [],
      buildTreeInstancesForGroup: buildTreeInstancesForGroup
    };

    function downscaleTexIfLarge(tex, maxDim) {
      if (!tex || !tex.image) return;
      const img = tex.image;
      const w = img.width || img.videoWidth || 0;
      const h = img.height || img.videoHeight || 0;
      if (w <= maxDim && h <= maxDim) return;
      try {
        const ratio = Math.min(maxDim / w, maxDim / h);
        const cw = Math.max(64, Math.round(w * ratio));
        const ch = Math.max(64, Math.round(h * ratio));
        const c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, cw, ch);
        if (img.close) try { img.close(); } catch (e2) {}
        tex.image = c;
        tex.needsUpdate = true;
      } catch (e) {}
    }

    SHARED.treeLoadPromise = new Promise(function (resolve) {
      if (typeof THREE.GLTFLoader === 'undefined') { resolve(); return; }
      let settled = false;
      const done = function () { if (!settled) { settled = true; resolve(); } };
      setTimeout(done, 8000);

      const treeLoader = new THREE.GLTFLoader();
      treeLoader.load(
        'tree.glb',
        function (gltf) {
          try {
            const root = gltf.scene;
            root.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(root);
            const size = new THREE.Vector3();
            const center = new THREE.Vector3();
            box.getSize(size);
            box.getCenter(center);

            const targetHeight = 5.4;
            const normScale = targetHeight / Math.max(0.25, size.y);
            const normMat = new THREE.Matrix4().makeScale(normScale, normScale, normScale);
            const transMat = new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z);
            normMat.multiply(transMat);

            const parts = [];
            let totalTris = 0;
            root.traverse(function (child) {
              if (!child.isMesh || !child.geometry) return;
              const g = child.geometry.clone();
              const m = new THREE.Matrix4().multiplyMatrices(normMat, child.matrixWorld);
              g.applyMatrix4(m);
              if (!g.attributes.normal) g.computeVertexNormals();
              totalTris += g.index ? (g.index.count / 3) : (g.attributes.position.count / 3);

              const rawMats = Array.isArray(child.material) ? child.material : [child.material];
              const srcMat = rawMats[0];
              let mat;
              if (srcMat) {
                mat = srcMat.clone();
                mat.metalness = 0.04;
                mat.roughness = Math.max(0.58, mat.roughness !== undefined ? mat.roughness : 0.80);
                if (mat.envMapIntensity !== undefined) mat.envMapIntensity = 0.85;
                if (!g.attributes.color) mat.vertexColors = false;
                if (mat.map) {
                  mat.map.encoding = THREE.sRGBEncoding;
                  downscaleTexIfLarge(mat.map, 256);
                }
                if (mat.normalMap) downscaleTexIfLarge(mat.normalMap, 256);
                if (mat.roughnessMap) downscaleTexIfLarge(mat.roughnessMap, 256);

                const isDark = !mat.map && mat.color && (mat.color.r + mat.color.g + mat.color.b) < 0.15;
                if (isDark) mat.color.setHex(0x4d7c4f);

                if (mat.map && (mat.transparent || mat.alphaTest > 0)) {
                  mat.alphaTest = 0.35;
                  mat.transparent = false;
                  mat.side = THREE.DoubleSide;
                }
              } else {
                mat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.8, metalness: 0.04 });
              }
              mat.needsUpdate = true;
              parts.push({ geo: g, mat: mat });
            });

            // Immediately free original gltf.scene memory so Safari RAM never spikes!
            disposeObjectTree(root);

            if (parts.length > 0) {
              requestAnimationFrame(function () {
                // Bake 3 resolution tiers from tree.glb in GPU (< 3ms total)
                SHARED.lod0Mat = bakeTreeImpostorTex(G.renderer, parts, 512);
                SHARED.lod1Mat = bakeTreeImpostorTex(G.renderer, parts, 256);
                SHARED.lod2Mat = bakeTreeImpostorTex(G.renderer, parts, 128);

                const use3dForLod0 = (totalTris <= 18000);
                if (!use3dForLod0) {
                  // Heavy Sketchfab/high-poly tree: free all raw geometry/textures immediately!
                  parts.forEach(function (p) {
                    if (p.geo) p.geo.dispose();
                    if (p.mat) p.mat.dispose();
                  });
                }

                if (G.WorldProps && G.WorldProps.outdoorGroup) {
                  const pool0 = [];
                  if (use3dForLod0) {
                    parts.forEach(function (part) {
                      const inst = new THREE.InstancedMesh(part.geo, part.mat, SHARED.maxLod0);
                      inst.count = 0;
                      inst.frustumCulled = false;
                      inst.castShadow = false;
                      inst.receiveShadow = true;
                      G.WorldProps.outdoorGroup.add(inst);
                      pool0.push(inst);
                    });
                  } else if (SHARED.lod0Mat) {
                    const inst0 = new THREE.InstancedMesh(SHARED.lod0Geo, SHARED.lod0Mat, SHARED.maxLod0);
                    inst0.count = 0;
                    inst0.frustumCulled = false;
                    inst0.castShadow = false;
                    inst0.receiveShadow = true;
                    G.WorldProps.outdoorGroup.add(inst0);
                    pool0.push(inst0);
                  }
                  SHARED.lod0Pool = pool0;

                  if (SHARED.lod1Mat) {
                    const inst1 = new THREE.InstancedMesh(SHARED.lod1Geo, SHARED.lod1Mat, SHARED.maxLod1);
                    inst1.count = 0;
                    inst1.frustumCulled = false;
                    inst1.castShadow = false;
                    inst1.receiveShadow = true;
                    G.WorldProps.outdoorGroup.add(inst1);
                    SHARED.lod1Pool = inst1;
                  }
                }

                // Upgrade existing chunks to ultra-light LOD2 Impostors
                SHARED.treeChunkRecords = SHARED.treeChunkRecords.filter(function (rec) {
                  if (!rec.group || !rec.group.parent) return false;
                  if (rec.treeGroup && rec.treeGroup.parent === rec.group) {
                    rec.group.remove(rec.treeGroup);
                  }
                  const res = buildTreeInstancesForGroup(rec.group, rec.treeTransforms, rec.treeColors, SHARED);
                  rec.treeGroup = res.treeGroup;
                  rec.impostorInst = res.impostorInst;
                  rec.hiddenMap = {};
                  return true;
                });

                if (G.WorldProps && G.WorldProps.updateTreeLOD && G.PlayerEntity) {
                  G.WorldProps.updateTreeLOD(G.PlayerEntity.pos, true);
                }
                if (G.AssetTracker) G.AssetTracker.finish('tree.glb');
                done();
              });
              return;
            }
          } catch (err) {}
          if (G.AssetTracker) G.AssetTracker.finish('tree.glb');
          done();
        },
        function (xhr) {
          if (G.AssetTracker && xhr) G.AssetTracker.update('tree.glb', xhr.loaded || 0, xhr.total || 0);
        },
        function () {
          if (G.AssetTracker) G.AssetTracker.finish('tree.glb');
          done();
        }
      );
    });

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

      // Seal North/East/West walls; keep ONLY South Grand Gate (wz > 180, |wx| < 16) with Massive Stone Bridge
      const isSouthGate = (wz > 180 && Math.abs(wx) < 16);
      if (isSouthGate) {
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

    // Massive Grand Stone Bridge & Gate Portal at South Entrance (z = 204 to 248)
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(14, 1.4, 44), stoneMat);
    bridgeDeck.position.set(0, 0.0, 226);
    bridgeDeck.receiveShadow = true;
    parentGroup.add(bridgeDeck);

    [-6.6, 6.6].forEach(function (rx) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 44), trimMat);
      rail.position.set(rx, 1.4, 226);
      parentGroup.add(rail);
      staticColliders.push({ type: 'box', x: rx, z: 226, hw: 0.6, hd: 22, cos: 1, sin: 0 });
      for (let bz = 208; bz <= 246; bz += 9.5) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.2, 1.5), stoneMat);
        pil.position.set(rx, 2.2, bz);
        const orb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.45, 0),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        orb.position.set(rx, 4.6, bz);
        parentGroup.add(pil, orb);
      }
    });

    const arch = new THREE.Mesh(new THREE.BoxGeometry(20, 3.2, 4.2), stoneMat);
    arch.position.set(0, 14.5, 208);
    const gatePortal = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 11),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
    );
    gatePortal.position.set(0, 5.8, 208);
    parentGroup.add(arch, gatePortal);
    staticColliders.push({ type: 'box', x: 0, z: 208, hw: 8.5, hd: 1.4, cos: 1, sin: 0 });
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
    inCity: true,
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

      this.initCapitalStreetLayouts();
    },

    capitalStreetPlans: null,
    cityHousesPromise: null,

    initCapitalStreetLayouts: function () {
      const dummy = new THREE.Object3D();
      const plans = { house1: [], house2: [], house3: [] };
      const self = this;

      function addHouseSlot(key, x, z, rotY) {
        dummy.position.set(x, 0.25, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        plans[key].push(dummy.matrix.clone());
        self.staticColliders.push({ type: 'box', x: x, z: z, hw: 5.0, hd: 5.0, cos: 1, sin: 0 });
      }

      // 1) الشارع الغربي (West Avenue: z = 0) -> house1.glb
      [-36, -60, -84, -108, -132, -156].forEach(function (hx) {
        addHouseSlot('house1', hx, -16, 0);
        addHouseSlot('house1', hx, 16, Math.PI);
      });

      // 2) الشارع الشرقي (East Avenue: z = 0) -> house2.glb
      [36, 60, 84, 108, 132, 156].forEach(function (hx) {
        addHouseSlot('house2', hx, -16, 0);
        addHouseSlot('house2', hx, 16, Math.PI);
      });

      // 3) الشارع الجنوبي (South Boulevard: x = 0, south of river) -> house3.glb
      [56, 80, 104, 128, 152, 176].forEach(function (hz) {
        addHouseSlot('house3', -17, hz, Math.PI * 0.5);
        addHouseSlot('house3', 17, hz, -Math.PI * 0.5);
      });

      this.capitalStreetPlans = plans;
    },

    waitForCityHousesLoad: function () {
      if (this.cityHousesPromise) return this.cityHousesPromise;
      const self = this;
      const keys = ['house1', 'house2', 'house3'];

      function loadOneHouse(key) {
        const url = (G.CUSTOM_BUILDINGS && G.CUSTOM_BUILDINGS[key]) || (key + '.glb');
        const transforms = (self.capitalStreetPlans && self.capitalStreetPlans[key]) || [];
        return new Promise(function (resolve) {
          if (typeof THREE.GLTFLoader === 'undefined' || transforms.length === 0) {
            if (G.AssetTracker) G.AssetTracker.finish(url);
            resolve();
            return;
          }
          let settled = false;
          const done = function () {
            if (!settled) {
              settled = true;
              if (G.AssetTracker) G.AssetTracker.finish(url);
              resolve();
            }
          };
          setTimeout(done, 7000);

          const loader = new THREE.GLTFLoader();
          loader.load(
            url,
            function (gltf) {
              try {
                const root = gltf.scene;
                root.updateMatrixWorld(true);
                const box = new THREE.Box3().setFromObject(root);
                const size = new THREE.Vector3();
                const center = new THREE.Vector3();
                box.getSize(size);
                box.getCenter(center);

                // Normalize footprint to ~10m wide & grounded at y=0
                const maxFoot = Math.max(0.5, size.x, size.z);
                const normScale = 10.0 / maxFoot;
                const normMat = new THREE.Matrix4().makeScale(normScale, normScale, normScale);
                const transMat = new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z);
                normMat.multiply(transMat);

                let totalTris = 0;
                const parts = [];
                root.traverse(function (child) {
                  if (!child.isMesh || !child.geometry) return;
                  const g = child.geometry.clone();
                  const m = new THREE.Matrix4().multiplyMatrices(normMat, child.matrixWorld);
                  g.applyMatrix4(m);
                  if (!g.attributes.normal) g.computeVertexNormals();
                  totalTris += g.index ? (g.index.count / 3) : (g.attributes.position.count / 3);

                  const rawMats = Array.isArray(child.material) ? child.material : [child.material];
                  const srcMat = rawMats[0];
                  let mat;
                  if (srcMat) {
                    mat = srcMat.clone();
                    mat.metalness = Math.min(0.25, mat.metalness || 0.05);
                    mat.roughness = Math.max(0.55, mat.roughness !== undefined ? mat.roughness : 0.78);
                    if (mat.envMapIntensity !== undefined) mat.envMapIntensity = 0.85;
                    if (!g.attributes.color) mat.vertexColors = false;
                    ['map', 'normalMap', 'roughnessMap'].forEach(function (tk) {
                      const tex = mat[tk];
                      if (!tex || !tex.image) return;
                      if (tk === 'map') tex.encoding = THREE.sRGBEncoding;
                      const img = tex.image;
                      const w = img.width || img.videoWidth || 0;
                      const h = img.height || img.videoHeight || 0;
                      if (w > 256 || h > 256) {
                        try {
                          const r = Math.min(256 / w, 256 / h);
                          const c = document.createElement('canvas');
                          c.width = Math.max(64, Math.round(w * r));
                          c.height = Math.max(64, Math.round(h * r));
                          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                          if (img.close) try { img.close(); } catch (e2) {}
                          tex.image = c;
                          tex.needsUpdate = true;
                        } catch (e) {}
                      }
                    });
                    mat.needsUpdate = true;
                  } else {
                    mat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 });
                  }
                  parts.push({ geo: g, mat: mat });
                });

                // Dispose original gltf.scene RAM immediately
                root.traverse(function (c) {
                  if (c.geometry) c.geometry.dispose();
                  if (c.material) {
                    const ms = Array.isArray(c.material) ? c.material : [c.material];
                    ms.forEach(function (mm) { if (mm && mm.dispose) mm.dispose(); });
                  }
                });

                if (parts.length > 0 && self.outdoorGroup) {
                  parts.forEach(function (part) {
                    const inst = new THREE.InstancedMesh(part.geo, part.mat, transforms.length);
                    inst.castShadow = false;
                    inst.receiveShadow = true;
                    for (let i = 0; i < transforms.length; i++) {
                      inst.setMatrixAt(i, transforms[i]);
                    }
                    inst.instanceMatrix.needsUpdate = true;
                    self.outdoorGroup.add(inst);
                  });
                }
              } catch (err) {}
              done();
            },
            function (xhr) {
              if (G.AssetTracker && xhr) G.AssetTracker.update(url, xhr.loaded || 0, xhr.total || 0);
            },
            function () { done(); }
          );
        });
      }

      let chain = Promise.resolve();
      keys.forEach(function (k) {
        chain = chain.then(function () {
          return new Promise(function (res) {
            requestAnimationFrame(function () { loadOneHouse(k).then(res); });
          });
        });
      });
      this.cityHousesPromise = chain;
      return this.cityHousesPromise;
    },

    waitForTreeLoad: function () {
      const assets = initSharedAssets(this.grassUniformTime);
      return assets.treeLoadPromise || Promise.resolve();
    },

    syncCompanionToPlayer: function () {
      if (!G.Entities || !G.Entities.companion || !G.PlayerEntity) return;
      const c = G.Entities.companion;
      const p = G.PlayerEntity.pos;
      c.pos.set(p.x - 2.2, p.y, p.z - 1.8);
      if (c.rig && c.rig.root) {
        c.rig.root.visible = true;
        c.rig.root.position.copy(c.pos);
        c.rig.root.rotation.y = G.PlayerEntity.yaw;
      }
    },

    applyZoneVisibility: function () {
      if (this.inPalace) return;
      const self = this;
      if (G.WorldTerrain && G.WorldTerrain.chunks) {
        Object.keys(G.WorldTerrain.chunks).forEach(function (k) {
          const ch = G.WorldTerrain.chunks[k];
          if (ch.propsGroup && ch.propsGroup.userData) {
            const isCityChunk = !!ch.propsGroup.userData.isCityChunk;
            ch.propsGroup.visible = self.inCity ? isCityChunk : !isCityChunk;
          }
        });
      }
      if (G.PlayerEntity) this.updateTreeLOD(G.PlayerEntity.pos, true);
    },

    getCityGateAction: function (pos) {
      if (!pos || this.inPalace) return null;
      if (Math.hypot(pos.x, pos.z - 208) < 8.5) {
        return this.inCity
          ? { type: 'exitCity', label: '🌲 الخروج للعالم المفتوح' }
          : { type: 'enterCity', label: '🏰 دخول عاصمة الساكورا' };
      }
      return null;
    },

    runZoneTransition: function (title, targetPos, targetYaw, nextInCity, toastMsg) {
      const self = this;
      const ls = document.getElementById('loading-screen');
      const bar = document.getElementById('loading-bar');
      const st = document.getElementById('loading-status');
      const startBtn = document.getElementById('btn-start-game');
      if (startBtn) startBtn.classList.add('hidden');
      if (ls) ls.classList.remove('hidden');
      if (bar) bar.style.width = '15%';
      if (st) st.textContent = title;

      self.inCity = nextInCity;
      G.PlayerEntity.pos.copy(targetPos);
      G.PlayerEntity.yaw = targetYaw;
      if (G.PlayerEntity.rig && G.PlayerEntity.rig.root) {
        G.PlayerEntity.rig.root.position.copy(G.PlayerEntity.pos);
        G.PlayerEntity.rig.root.rotation.y = G.PlayerEntity.yaw;
      }
      self.syncCompanionToPlayer();

      const finish = function () {
        self.applyZoneVisibility();
        self.updateTreeLOD(G.PlayerEntity.pos, true);
        if (bar) bar.style.width = '100%';
        if (st) st.textContent = 'اكتمل التحميل!';
        setTimeout(function () {
          if (ls) ls.classList.add('hidden');
          if (G.UI && toastMsg) G.UI.toast(toastMsg);
        }, 220);
      };

      if (G.WorldTerrain && G.WorldTerrain.preloadAround) {
        G.WorldTerrain.preloadAround(G.PlayerEntity.pos, function (pct) {
          if (bar) bar.style.width = Math.round(20 + pct * 75) + '%';
        }).then(finish);
      } else {
        finish();
      }
    },

    enterCity: function () {
      this.runZoneTransition(
        '🏰 جاري تحميل عاصمة الساكورا الكبرى...',
        new THREE.Vector3(0, 0.25, 198),
        Math.PI,
        true,
        '🏰 دخلت عاصمة الساكورا الكبرى'
      );
    },

    exitCity: function () {
      this.runZoneTransition(
        '🌲 جاري تحميل العالم المفتوح والغابات...',
        new THREE.Vector3(0, 0.7, 218),
        0,
        false,
        '🌲 خرجت إلى العالم المفتوح'
      );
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
      this.syncCompanionToPlayer();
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
      this.syncCompanionToPlayer();
      this.applyZoneVisibility();
      if (G.UI) G.UI.toast('🌤️ عدت إلى عاصمة الساكورا');
    },

    populateChunk: function (cx, cz, size) {
      const assets = initSharedAssets(this.grassUniformTime);
      const group = new THREE.Group();
      const infoPre = G.WorldTerrain.getNearestRegion(cx * size, cz * size);
      const isSakuraCityChunk = (infoPre.region.id === 'sakura' && infoPre.dist < 235);
      group.userData.isCityChunk = isSakuraCityChunk;
      if (!this.inPalace) {
        group.visible = this.inCity ? isSakuraCityChunk : !isSakuraCityChunk;
      }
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
            } else if (reg.id !== 'sakura') {
              // Dense multi-story anime houses (for outer 5 cities only; Capital uses house1/2/3.glb streets!)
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
        const treeSlots = 28;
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
            if (dx * dx + dz * dz < 132.25) { tooClose = true; break; }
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

      // Build Batched InstancedMesh for Trees (LOD1 4-tri Impostor + Global LOD0 Pool)
      if (treeTransforms.length > 0) {
        const res = assets.buildTreeInstancesForGroup(group, treeTransforms, treeColors, assets);
        const treePosXZ = treeTransforms.map(function (mat) {
          return { x: mat.elements[12], z: mat.elements[14] };
        });
        assets.treeChunkRecords.push({
          group: group,
          treeGroup: res.treeGroup,
          impostorInst: res.impostorInst,
          treeTransforms: treeTransforms,
          treePosXZ: treePosXZ,
          treeColors: treeColors,
          hiddenMap: {}
        });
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

    lastLodPos: new THREE.Vector3(9999, 0, 9999),

    updateTreeLOD: function (playerPos, force) {
      if (!SHARED || !SHARED.lod0Pool || !playerPos || this.inPalace) return;
      if (!force && this.lastLodPos.distanceToSquared(playerPos) < 6.25) return;
      this.lastLodPos.copy(playerPos);

      const maxLod0 = SHARED.maxLod0 || 6;
      const maxLod1 = SHARED.maxLod1 || 26;
      const d0Sq = 24 * 24;
      const d1Sq = 62 * 62;
      const nearList = [];
      const midList = [];
      const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

      SHARED.treeChunkRecords = SHARED.treeChunkRecords.filter(function (rec) {
        if (!rec.group || !rec.group.parent) return false;
        if (!rec.group.visible || !rec.impostorInst) return true;

        if (rec.hiddenMap) {
          const hKeys = Object.keys(rec.hiddenMap);
          for (let h = 0; h < hKeys.length; h++) {
            const idx = parseInt(hKeys[h], 10);
            rec.impostorInst.setMatrixAt(idx, rec.treeTransforms[idx]);
          }
          if (hKeys.length > 0) rec.impostorInst.instanceMatrix.needsUpdate = true;
          rec.hiddenMap = {};
        }

        const pts = rec.treePosXZ;
        for (let i = 0; i < pts.length; i++) {
          const dx = pts[i].x - playerPos.x;
          const dz = pts[i].z - playerPos.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < d0Sq) {
            nearList.push({ rec: rec, idx: i, d2: d2 });
          } else if (d2 < d1Sq) {
            midList.push({ rec: rec, idx: i, d2: d2 });
          }
        }
        return true;
      });

      nearList.sort(function (a, b) { return a.d2 - b.d2; });
      midList.sort(function (a, b) { return a.d2 - b.d2; });

      const c0 = Math.min(maxLod0, nearList.length);
      for (let i = 0; i < c0; i++) {
        const c = nearList[i];
        const mat = c.rec.treeTransforms[c.idx];
        for (let p = 0; p < SHARED.lod0Pool.length; p++) {
          SHARED.lod0Pool[p].setMatrixAt(i, mat);
        }
        c.rec.impostorInst.setMatrixAt(c.idx, zeroMat);
        c.rec.impostorInst.instanceMatrix.needsUpdate = true;
        c.rec.hiddenMap[c.idx] = true;
      }
      for (let p = 0; p < SHARED.lod0Pool.length; p++) {
        SHARED.lod0Pool[p].count = c0;
        SHARED.lod0Pool[p].instanceMatrix.needsUpdate = true;
      }

      if (SHARED.lod1Pool) {
        const c1 = Math.min(maxLod1, midList.length);
        for (let i = 0; i < c1; i++) {
          const c = midList[i];
          SHARED.lod1Pool.setMatrixAt(i, c.rec.treeTransforms[c.idx]);
          c.rec.impostorInst.setMatrixAt(c.idx, zeroMat);
          c.rec.impostorInst.instanceMatrix.needsUpdate = true;
          c.rec.hiddenMap[c.idx] = true;
        }
        SHARED.lod1Pool.count = c1;
        SHARED.lod1Pool.instanceMatrix.needsUpdate = true;
      }
    },

    update: function (timeSec, playerPos) {
      this.grassUniformTime.value = timeSec;
      if (playerPos) {
        this.grassUniformPlayer.value.copy(playerPos);
        this.updateTreeLOD(playerPos, false);
      }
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
