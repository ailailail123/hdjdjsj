// ============================================================================
// city.js — عالم طوكيو الحديثة 3D (الشوارع، الأفرع، المباني، إشارات المرور، والسيارات)
// ============================================================================
import * as THREE from 'three';

// ============================================================================
// 1. إحداثيات مناطق طوكيو (جاهزة للمهام، الانتقال السريع، أو ظهور الزعماء مستقبلاً)
// ============================================================================
export const CITY_LANDMARKS = {
  SHIBUYA_CROSSING: { name: 'ساحة شيبويا المركزية', x: -9.5, z: 9.5 },
  SHINJUKU_ALLEY:   { name: 'زقاق شينجوكو الجانبي', x: -30.0, z: -26.0 },
  DOJO_DISTRICT:    { name: 'حي الدوجو الشمالي',   x: 26.0, z: -51.0 },
  EAST_PLAZA:       { name: 'الساحة الشرقية',       x: 51.0, z: 26.0 }
};

// ============================================================================
// 2. بناء وإدارة مدينة طوكيو (TokyoCityWorld)
// ============================================================================
export class TokyoCityWorld {
  constructor(scene) {
    this.scene = scene;

    // [ANTI-GLITCH] طبقات ارتفاع ثابتة لمنع تداخل الأسطح والوميض (Z-Fighting)
    this.Y_ROAD = 0.0;
    this.Y_MARKING = 0.015;
    this.Y_SIDEWALK = 0.14;

    // حدود المدينة الصالحة للعب (256 × 256 متر)
    this.CITY_LIMIT = 128;

    // إحداثيات الشوارع الرئيسية (عرض 16 متر) والأفرع الجانبية (عرض 6 متر)
    this.mainRoads = [-120, -60, 0, 60, 120];
    this.sideAlleys = [-90, -30, 30, 90];

    // مصفوفات البيئة والتفاعل
    this.colliders = [];      // حدود تصادم المباني والجدران (تُستخدم للاعب وملف npcs.js)
    this.intersections = [];  // التقاطعات وإشارات المرور
    this.cars = [];           // السيارات الذكية

    // مؤقت دورة إشارات المرور
    this.trafficTimer = 0;
    this.trafficPhase = 'NS_GREEN'; // NS_GREEN -> NS_YELLOW -> EW_GREEN -> EW_YELLOW

    this.initTexturesAndMaterials();
    this.buildSkyAndLighting();
    this.buildRoadsAndSidewalks();
    this.buildTokyoBuildings();
    this.buildStreetProps();
    this.buildTrafficLights();
    this.spawnTrafficCars();
  }

  // ==========================================================================
  // 3. الخامات واللافتات اليابانية المولّدة برمجياً (Canvas Textures)
  // ==========================================================================
  initTexturesAndMaterials() {
    const toonColors = new Uint8Array([
      110, 115, 135, 255,
      165, 170, 190, 255,
      215, 220, 235, 255,
      255, 255, 255, 255
    ]);
    this.gradientMap = new THREE.DataTexture(toonColors, 4, 1, THREE.RGBAFormat);
    this.gradientMap.minFilter = THREE.LinearFilter;
    this.gradientMap.magFilter = THREE.LinearFilter;
    this.gradientMap.needsUpdate = true;

    // خامة الأسفلت
    const roadCanvas = document.createElement('canvas');
    roadCanvas.width = 256;
    roadCanvas.height = 256;
    const rctx = roadCanvas.getContext('2d');
    rctx.fillStyle = '#232634';
    rctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      rctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
      rctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    const roadTex = new THREE.CanvasTexture(roadCanvas);
    roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(32, 32);
    this.asphaltMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.88,
      metalness: 0.08
    });

    // خامة بلاط الأرصفة اليابانية مع الشريط الأصفر للمشاة
    const swCanvas = document.createElement('canvas');
    swCanvas.width = 128;
    swCanvas.height = 128;
    const sctx = swCanvas.getContext('2d');
    sctx.fillStyle = '#52586e';
    sctx.fillRect(0, 0, 128, 128);
    sctx.strokeStyle = '#3f4456';
    sctx.lineWidth = 2;
    sctx.strokeRect(2, 2, 60, 60);
    sctx.strokeRect(66, 2, 60, 60);
    sctx.strokeRect(2, 66, 60, 60);
    sctx.strokeRect(66, 66, 60, 60);
    sctx.fillStyle = '#eab308';
    sctx.fillRect(0, 0, 128, 10);

    const swTex = new THREE.CanvasTexture(swCanvas);
    swTex.wrapS = swTex.wrapT = THREE.RepeatWrapping;
    swTex.repeat.set(4, 4);
    this.sidewalkMat = new THREE.MeshStandardMaterial({
      map: swTex,
      roughness: 0.8
    });

    // 4 أنماط نوافذ ناطحات سحاب طوكيو
    this.buildingWallMats = [
      this.createBuildingFacadeMaterial('#1e293b', '#38bdf8', '#fef08a', 0.65),
      this.createBuildingFacadeMaterial('#27273a', '#fde047', '#f472b6', 0.58),
      this.createBuildingFacadeMaterial('#182232', '#7dd3fc', '#e2e8f0', 0.72),
      this.createBuildingFacadeMaterial('#2d2638', '#fb923c', '#a5f3fc', 0.52)
    ];

    // لافتات نيون يابانية
    this.neonSignsData = [
      { text: '渋谷 TOKYO', bg: '#1e1b4b', fg: '#38bdf8', border: '#f472b6' },
      { text: '新宿アニメ', bg: '#3b0764', fg: '#f472b6', border: '#fde047' },
      { text: 'カフェ・桜', bg: '#450a0a', fg: '#fca5a5', border: '#ef4444' },
      { text: '刀剣道場', bg: '#0f172a', fg: '#facc15', border: '#38bdf8' },
      { text: 'ゲームセンター', bg: '#172554', fg: '#4ade80', border: '#22d3ee' },
      { text: 'ラーメン一番', bg: '#431407', fg: '#fb923c', border: '#facc15' }
    ];
  }

  createBuildingFacadeMaterial(wallHex, winColor1, winColor2, litRatio) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = wallHex;
    ctx.fillRect(0, 0, 256, 512);

    ctx.fillStyle = 'rgba(10, 12, 22, 0.45)';
    for (let x = 0; x < 256; x += 64) {
      ctx.fillRect(x, 0, 8, 512);
    }

    const cols = 4;
    const rows = 12;
    const padX = 14;
    const padY = 10;
    const cellW = 256 / cols;
    const cellH = 512 / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = c * cellW + padX;
        const wy = r * cellH + padY;
        const ww = cellW - padX * 2;
        const wh = cellH - padY * 2;

        const rnd = Math.random();
        if (rnd < litRatio) {
          ctx.fillStyle = rnd < litRatio * 0.65 ? winColor1 : winColor2;
        } else {
          ctx.fillStyle = '#0f1422';
        }
        ctx.fillRect(wx, wy, ww, wh);

        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, ww, wh);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.35,
      metalness: 0.45
    });
  }

  createNeonSignMaterial(signCfg, vertical = false) {
    const canvas = document.createElement('canvas');
    canvas.width = vertical ? 128 : 512;
    canvas.height = vertical ? 512 : 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = signCfg.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = signCfg.border;
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);

    ctx.fillStyle = signCfg.fg;
    ctx.shadowColor = signCfg.fg;
    ctx.shadowBlur = 16;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (vertical) {
      ctx.font = 'bold 46px sans-serif';
      const chars = signCfg.text.replace(/\s+/g, '').split('');
      const step = (canvas.height - 60) / Math.max(1, chars.length);
      chars.forEach((ch, idx) => {
        ctx.fillText(ch, canvas.width / 2, 42 + idx * step);
      });
    } else {
      ctx.font = 'bold 54px sans-serif';
      ctx.fillText(signCfg.text, canvas.width / 2, canvas.height / 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map: tex });
  }

  // ==========================================================================
  // 4. سماء طوكيو والإضاءة المتوازنة (مع دعم التبديل بين الغسق والليل والنهار)
  // ==========================================================================
  buildSkyAndLighting() {
    this.scene.background = new THREE.Color(0x161b33);
    this.scene.fog = new THREE.FogExp2(0x161b33, 0.0062);

    this.hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e1b2e, 1.25);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1f2, 1.65);
    this.sunLight.position.set(45, 85, 35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    const d = 85;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    // إضاءة نيون في ساحة شيبويا المركزية
    const shibuyaGlow1 = new THREE.PointLight(0x38bdf8, 2.2, 42);
    shibuyaGlow1.position.set(-14, 9, -14);
    this.scene.add(shibuyaGlow1);

    const shibuyaGlow2 = new THREE.PointLight(0xf472b6, 2.2, 42);
    shibuyaGlow2.position.set(14, 9, 14);
    this.scene.add(shibuyaGlow2);
  }

  // [جاهز للمستقبل] تغيير إضاءة المدينة بين الغسق والليل والنهار
  setAtmosphereMode(mode = 'DUSK') {
    if (mode === 'NIGHT') {
      this.scene.background.setHex(0x090b16);
      this.scene.fog.color.setHex(0x090b16);
      this.hemiLight.intensity = 0.75;
      this.sunLight.intensity = 0.85;
    } else if (mode === 'DAY') {
      this.scene.background.setHex(0x7dd3fc);
      this.scene.fog.color.setHex(0xbae6fd);
      this.hemiLight.intensity = 1.65;
      this.sunLight.intensity = 2.15;
    } else {
      this.scene.background.setHex(0x161b33);
      this.scene.fog.color.setHex(0x161b33);
      this.hemiLight.intensity = 1.25;
      this.sunLight.intensity = 1.65;
    }
  }

  // ==========================================================================
  // 5. بناء شبكة الشوارع الرئيسية والأفرع والأرصفة بدون أي تداخل
  // ==========================================================================
  buildRoadsAndSidewalks() {
    const groundGeo = new THREE.PlaneGeometry(290, 290);
    const ground = new THREE.Mesh(groundGeo, this.asphaltMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = this.Y_ROAD;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    // خطوط المسارات الصفراء في منتصف الشوارع الرئيسية
    this.mainRoads.forEach((coord) => {
      const vCenterLine = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 256), yellowLineMat);
      vCenterLine.rotation.x = -Math.PI / 2;
      vCenterLine.position.set(coord, this.Y_MARKING, 0);
      this.scene.add(vCenterLine);

      const hCenterLine = new THREE.Mesh(new THREE.PlaneGeometry(256, 0.28), yellowLineMat);
      hCenterLine.rotation.x = -Math.PI / 2;
      hCenterLine.position.set(0, this.Y_MARKING, coord);
      this.scene.add(hCenterLine);
    });

    // معابر المشاة (Zebra Crosswalks) عند التقاطعات الرئيسية
    this.mainRoads.forEach((rx) => {
      this.mainRoads.forEach((rz) => {
        if (Math.abs(rx) > 100 || Math.abs(rz) > 100) return;
        this.buildCrosswalk(rx, rz - 9.2, true, whiteLineMat);
        this.buildCrosswalk(rx, rz + 9.2, true, whiteLineMat);
        this.buildCrosswalk(rx - 9.2, rz, false, whiteLineMat);
        this.buildCrosswalk(rx + 9.2, rz, false, whiteLineMat);
      });
    });

    // المربعات السكنية والتجارية المرتفعة (الأرصفة) بين الشوارع والأفرع
    const blockIntervals = [
      [-112, -93], [-87, -68],
      [-52, -33],  [-27, -8],
      [8, 27],     [33, 52],
      [68, 87],    [93, 112]
    ];

    const sidewalkGeo = new THREE.BoxGeometry(19, this.Y_SIDEWALK * 2, 19);
    blockIntervals.forEach(([minX, maxX]) => {
      const cx = (minX + maxX) / 2;
      blockIntervals.forEach(([minZ, maxZ]) => {
        const cz = (minZ + maxZ) / 2;
        const swMesh = new THREE.Mesh(sidewalkGeo, this.sidewalkMat);
        swMesh.position.set(cx, 0, cz);
        swMesh.receiveShadow = true;
        this.scene.add(swMesh);
      });
    });

    // [ANTI-GLITCH] أسوار محيطة بالمدينة لمنع السقوط خارج حدود الخريطة
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const perim = this.CITY_LIMIT;
    const borderConfigs = [
      { x: 0, z: -perim, w: perim * 2 + 12, d: 4 },
      { x: 0, z: perim, w: perim * 2 + 12, d: 4 },
      { x: -perim, z: 0, w: 4, d: perim * 2 + 12 },
      { x: perim, z: 0, w: 4, d: perim * 2 + 12 }
    ];
    borderConfigs.forEach((b) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(b.w, 4.5, b.d), wallMat);
      wall.position.set(b.x, 2.25, b.z);
      this.scene.add(wall);
      this.registerCollider(b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2, 4.5);
    });
  }

  buildCrosswalk(cx, cz, isHorizontalRoad, mat) {
    const group = new THREE.Group();
    group.position.set(cx, this.Y_MARKING + 0.002, cz);
    for (let i = -6; i <= 6; i += 2.0) {
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(isHorizontalRoad ? 0.9 : 2.6, isHorizontalRoad ? 2.6 : 0.9),
        mat
      );
      stripe.rotation.x = -Math.PI / 2;
      if (isHorizontalRoad) stripe.position.x = i;
      else stripe.position.z = i;
      group.add(stripe);
    }
    this.scene.add(group);
  }

  registerCollider(minX, maxX, minZ, maxZ, height = 20) {
    this.colliders.push({ minX, maxX, minZ, maxZ, height });
  }

  // ==========================================================================
  // 6. بناء ناطحات السحاب والمتاجر اليابانية داخل كل بلوك
  // ==========================================================================
  buildTokyoBuildings() {
    const blockIntervals = [
      [-112, -93], [-87, -68],
      [-52, -33],  [-27, -8],
      [8, 27],     [33, 52],
      [68, 87],    [93, 112]
    ];

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e2230, roughness: 0.85 });
    const lobbyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.6 });
    let seed = 1;
    const pseudoRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    blockIntervals.forEach(([minX, maxX], ix) => {
      const cx = (minX + maxX) / 2;
      blockIntervals.forEach(([minZ, maxZ], iz) => {
        const cz = (minZ + maxZ) / 2;

        const plotW = 14.6;
        const plotD = 14.6;

        const distToCenter = Math.hypot(cx, cz);
        const baseHeight = distToCenter < 48
          ? 24 + pseudoRand() * 28
          : 12 + pseudoRand() * 22;

        const matIndex = (ix + iz) % this.buildingWallMats.length;
        const wallMat = this.buildingWallMats[matIndex];

        const bGeo = new THREE.BoxGeometry(plotW, baseHeight, plotD);
        const building = new THREE.Mesh(bGeo, wallMat);
        building.position.set(cx, this.Y_SIDEWALK + baseHeight / 2, cz);
        building.castShadow = true;
        building.receiveShadow = true;
        this.scene.add(building);

        this.registerCollider(
          cx - plotW / 2,
          cx + plotW / 2,
          cz - plotD / 2,
          cz + plotD / 2,
          baseHeight + this.Y_SIDEWALK
        );

        const baseTrim = new THREE.Mesh(
          new THREE.BoxGeometry(plotW + 0.16, 3.4, plotD + 0.16),
          lobbyMat
        );
        baseTrim.position.set(cx, this.Y_SIDEWALK + 1.7, cz);
        this.scene.add(baseTrim);

        const roof = new THREE.Mesh(new THREE.BoxGeometry(plotW + 0.2, 0.5, plotD + 0.2), roofMat);
        roof.position.set(cx, this.Y_SIDEWALK + baseHeight + 0.25, cz);
        this.scene.add(roof);

        if (baseHeight > 26) {
          const spire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08, 0.22, 6.5, 8),
            new THREE.MeshBasicMaterial({ color: 0xef4444 })
          );
          spire.position.set(cx, this.Y_SIDEWALK + baseHeight + 3.5, cz);
          this.scene.add(spire);
        }

        if (Math.abs(cx) < 60 && Math.abs(cz) < 60 && pseudoRand() > 0.25) {
          const signCfg = this.neonSignsData[Math.floor(pseudoRand() * this.neonSignsData.length)];
          const isVertical = pseudoRand() > 0.45;
          const signMat = this.createNeonSignMaterial(signCfg, isVertical);

          const signW = isVertical ? 1.3 : 6.4;
          const signH = isVertical ? 6.2 : 1.5;
          const signMesh = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.25), signMat);

          const faceZ = cz < 0 ? 1 : -1;
          signMesh.position.set(
            cx + (isVertical ? (cx < 0 ? 5.2 : -5.2) : 0),
            this.Y_SIDEWALK + (isVertical ? 8.5 : 4.3),
            cz + faceZ * (plotD / 2 + 0.22)
          );
          this.scene.add(signMesh);
        }
      });
    });
  }

  // ==========================================================================
  // 7. تفاصيل الشارع الياباني (آلات البيع، أعمدة الإنارة، وأشجار الساكورا)
  // ==========================================================================
  buildStreetProps() {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const vendRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 });
    const vendBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 });
    const vendScreenMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

    const trunkMat = new THREE.MeshToonMaterial({ color: 0x4a3531, gradientMap: this.gradientMap });
    const blossomMat = new THREE.MeshToonMaterial({ color: 0xff85c0, gradientMap: this.gradientMap });

    const propCoords = [-51.2, -33.8, -26.2, -8.8, 8.8, 26.2, 33.8, 51.2];

    propCoords.forEach((px, idx) => {
      propCoords.forEach((pz, jdx) => {
        if ((idx + jdx) % 2 !== 0) return;

        const lampGroup = new THREE.Group();
        lampGroup.position.set(px, this.Y_SIDEWALK, pz);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.6, 10), poleMat);
        post.position.y = 2.3;
        lampGroup.add(post);

        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), poleMat);
        arm.position.set(px < 0 ? 0.35 : -0.35, 4.55, 0);
        lampGroup.add(arm);

        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.18), lampBulbMat);
        bulb.position.set(px < 0 ? 0.65 : -0.65, 4.48, 0);
        lampGroup.add(bulb);
        this.scene.add(lampGroup);

        if (Math.abs(px) === 33.8 || Math.abs(px) === 26.2) {
          const vmGroup = new THREE.Group();
          const vx = px + (px < 0 ? 1.2 : -1.2);
          vmGroup.position.set(vx, this.Y_SIDEWALK, pz);
          const body = new THREE.Mesh(
            new THREE.BoxGeometry(0.95, 1.95, 0.75),
            (idx + jdx) % 4 === 0 ? vendRedMat : vendBlueMat
          );
          body.position.y = 0.975;
          vmGroup.add(body);

          const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.05), vendScreenMat);
          screen.position.set(0, 1.15, 0.385);
          vmGroup.add(screen);
          this.scene.add(vmGroup);

          this.registerCollider(vx - 0.5, vx + 0.5, pz - 0.4, pz + 0.4, 2.0);
        }
      });
    });

    const treeSpots = [
      [-9.2, -22], [9.2, -22], [-9.2, 22], [9.2, 22],
      [-22, -9.2], [22, -9.2], [-22, 9.2], [22, 9.2]
    ];
    treeSpots.forEach(([tx, tz]) => {
      const tree = new THREE.Group();
      tree.position.set(tx, this.Y_SIDEWALK, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.6, 10), trunkMat);
      trunk.position.y = 1.3;
      tree.add(trunk);

      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 1), blossomMat);
      crown.position.y = 3.1;
      tree.add(crown);
      this.scene.add(tree);

      this.registerCollider(tx - 0.35, tx + 0.35, tz - 0.35, tz + 0.35, 4.0);
    });
  }

  // ==========================================================================
  // 8. إشارات المرور المتزامنة عند التقاطعات الرئيسية
  // ==========================================================================
  buildTrafficLights() {
    const activeRoads = [-60, 0, 60];
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });

    activeRoads.forEach((ix) => {
      activeRoads.forEach((iz) => {
        const lights = { ns: [], ew: [] };

        const corners = [
          { dx: -8.6, dz: -8.6, dir: 'NS' },
          { dx: 8.6,  dz: 8.6,  dir: 'NS' },
          { dx: 8.6,  dz: -8.6, dir: 'EW' },
          { dx: -8.6, dz: 8.6,  dir: 'EW' }
        ];

        corners.forEach((c) => {
          const group = new THREE.Group();
          group.position.set(ix + c.dx, this.Y_SIDEWALK, iz + c.dz);

          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.8, 10), poleMat);
          pole.position.y = 2.4;
          group.add(pole);

          const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.36), boxMat);
          housing.position.y = 4.3;
          if (c.dir === 'EW') housing.rotation.y = Math.PI / 2;
          group.add(housing);

          const makeBulb = (yOff, hex) => {
            const mat = new THREE.MeshBasicMaterial({ color: hex });
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), mat);
            bulb.position.set(0, 4.3 + yOff, 0.18);
            housing.add(bulb);
            return mat;
          };

          const redMat = makeBulb(0.32, 0xef4444);
          const yellowMat = makeBulb(0, 0x422006);
          const greenMat = makeBulb(-0.32, 0x052e16);

          this.scene.add(group);
          const entry = { redMat, yellowMat, greenMat };
          if (c.dir === 'NS') lights.ns.push(entry);
          else lights.ew.push(entry);
        });

        this.intersections.push({ x: ix, z: iz, lights });
      });
    });
  }

  updateTrafficLights(dt) {
    this.trafficTimer += dt;
    if (this.trafficPhase === 'NS_GREEN' && this.trafficTimer >= 9.0) {
      this.trafficPhase = 'NS_YELLOW';
      this.trafficTimer = 0;
    } else if (this.trafficPhase === 'NS_YELLOW' && this.trafficTimer >= 2.5) {
      this.trafficPhase = 'EW_GREEN';
      this.trafficTimer = 0;
    } else if (this.trafficPhase === 'EW_GREEN' && this.trafficTimer >= 9.0) {
      this.trafficPhase = 'EW_YELLOW';
      this.trafficTimer = 0;
    } else if (this.trafficPhase === 'EW_YELLOW' && this.trafficTimer >= 2.5) {
      this.trafficPhase = 'NS_GREEN';
      this.trafficTimer = 0;
    }

    const nsState = this.trafficPhase === 'NS_GREEN' ? 'GREEN' : (this.trafficPhase === 'NS_YELLOW' ? 'YELLOW' : 'RED');
    const ewState = this.trafficPhase === 'EW_GREEN' ? 'GREEN' : (this.trafficPhase === 'EW_YELLOW' ? 'YELLOW' : 'RED');

    const applyBulbColors = (list, state) => {
      for (const b of list) {
        b.redMat.color.setHex(state === 'RED' ? 0xef4444 : 0x3f1111);
        b.yellowMat.color.setHex(state === 'YELLOW' ? 0xfacc15 : 0x3b2d06);
        b.greenMat.color.setHex(state === 'GREEN' ? 0x22c55e : 0x072b14);
      }
    };

    for (const inter of this.intersections) {
      applyBulbColors(inter.lights.ns, nsState);
      applyBulbColors(inter.lights.ew, ewState);
    }
  }

  // ==========================================================================
  // 9. نظام السيارات اليابانية المتحركة بسلاسة + التوقف عند الإشارات وخلف السيارات
  // ==========================================================================
  createCarMesh(bodyColorHex, isTaxi = false) {
    const carGroup = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColorHex,
      roughness: 0.25,
      metalness: 0.65
    });
    const cabinMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.15,
      metalness: 0.85
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
    const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.62, 4.1), bodyMat);
    chassis.position.y = 0.52;
    chassis.castShadow = true;
    carGroup.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.56, 2.15), cabinMat);
    cabin.position.set(0, 1.06, -0.15);
    carGroup.add(cabin);

    if (isTaxi) {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.18, 0.24),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      sign.position.set(0, 1.42, -0.1);
      carGroup.add(sign);
    }

    const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelOffsets = [
      [-0.95, 0.34, 1.25], [0.95, 0.34, 1.25],
      [-0.95, 0.34, -1.25], [0.95, 0.34, -1.25]
    ];
    const wheels = [];
    wheelOffsets.forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, wy, wz);
      carGroup.add(w);
      wheels.push(w);
    });

    [-0.65, 0.65].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), headLightMat);
      hl.position.set(lx, 0.56, 2.06);
      carGroup.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.08), tailLightMat);
      tl.position.set(lx, 0.58, -2.06);
      carGroup.add(tl);
    });

    return { mesh: carGroup, wheels, tailLightMat };
  }

  spawnTrafficCars() {
    const lanes = [
      { axis: 'Z', dir: -1, fixedCoord: -60 - 3.6, color: 0xfacc15, taxi: true },
      { axis: 'Z', dir: 1,  fixedCoord: -60 + 3.6, color: 0xf8fafc, taxi: false },
      { axis: 'Z', dir: -1, fixedCoord: 0 - 3.6,   color: 0x38bdf8, taxi: false },
      { axis: 'Z', dir: 1,  fixedCoord: 0 + 3.6,   color: 0xef4444, taxi: false },
      { axis: 'Z', dir: -1, fixedCoord: 60 - 3.6,  color: 0xe2e8f0, taxi: false },
      { axis: 'Z', dir: 1,  fixedCoord: 60 + 3.6,  color: 0x22c55e, taxi: true },

      { axis: 'X', dir: 1,  fixedCoord: -60 - 3.6, color: 0xf472b6, taxi: false },
      { axis: 'X', dir: -1, fixedCoord: -60 + 3.6, color: 0xf8fafc, taxi: false },
      { axis: 'X', dir: 1,  fixedCoord: 0 - 3.6,   color: 0xfacc15, taxi: true },
      { axis: 'X', dir: -1, fixedCoord: 0 + 3.6,   color: 0x818cf8, taxi: false },
      { axis: 'X', dir: 1,  fixedCoord: 60 - 3.6,  color: 0x334155, taxi: false },
      { axis: 'X', dir: -1, fixedCoord: 60 + 3.6,  color: 0xf97316, taxi: false }
    ];

    lanes.forEach((lane) => {
      [-75, 25].forEach((startOffset, idx) => {
        const carObj = this.createCarMesh(
          idx === 1 ? 0xf8fafc : lane.color,
          lane.taxi && idx === 0
        );
        const pos = new THREE.Vector3();
        if (lane.axis === 'Z') {
          pos.set(lane.fixedCoord, this.Y_ROAD, startOffset);
          carObj.mesh.rotation.y = lane.dir === 1 ? 0 : Math.PI;
        } else {
          pos.set(startOffset, this.Y_ROAD, lane.fixedCoord);
          carObj.mesh.rotation.y = lane.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        }
        carObj.mesh.position.copy(pos);
        this.scene.add(carObj.mesh);

        this.cars.push({
          ...carObj,
          axis: lane.axis,
          dir: lane.dir,
          fixedCoord: lane.fixedCoord,
          speed: 11.5,
          maxSpeed: 11.5,
          forwardVec: lane.axis === 'Z'
            ? new THREE.Vector3(0, 0, lane.dir)
            : new THREE.Vector3(lane.dir, 0, 0)
        });
      });
    });
  }

  updateCars(dt, playerPos) {
    const activeIntersections = [-60, 0, 60];
    const nsCanGo = this.trafficPhase === 'NS_GREEN';
    const ewCanGo = this.trafficPhase === 'EW_GREEN';

    for (const car of this.cars) {
      let mustStop = false;

      // 1. التوقف عند الإشارة الحمراء أو الصفراء قبل خط العبور
      const canGo = car.axis === 'Z' ? nsCanGo : ewCanGo;
      if (!canGo) {
        const coord = car.axis === 'Z' ? car.mesh.position.z : car.mesh.position.x;
        for (const interCoord of activeIntersections) {
          const stopLine = interCoord - car.dir * 10.6;
          const distToStop = (stopLine - coord) * car.dir;
          if (distToStop > 0.2 && distToStop < 13.5) {
            mustStop = true;
            break;
          }
        }
      }

      // 2. الحفاظ على مسافة أمان مع السيارة الأمامية
      if (!mustStop) {
        for (const other of this.cars) {
          if (other === car || other.axis !== car.axis || other.dir !== car.dir) continue;
          if (Math.abs(other.fixedCoord - car.fixedCoord) > 1.0) continue;

          const myPos = car.axis === 'Z' ? car.mesh.position.z : car.mesh.position.x;
          const otherPos = other.axis === 'Z' ? other.mesh.position.z : other.mesh.position.x;
          let gap = (otherPos - myPos) * car.dir;
          if (gap < -180) gap += 240;
          if (gap > 0 && gap < 9.5) {
            mustStop = true;
            break;
          }
        }
      }

      // 3. التوقف بلطف إذا وقف اللاعب أمام السيارة مباشرة
      if (!mustStop && playerPos) {
        const toPlayer = new THREE.Vector3().subVectors(playerPos, car.mesh.position);
        toPlayer.y = 0;
        const dist = toPlayer.length();
        if (dist < 7.5 && toPlayer.normalize().dot(car.forwardVec) > 0.78) {
          mustStop = true;
        }
      }

      const targetSpeed = mustStop ? 0 : car.maxSpeed;
      car.speed = THREE.MathUtils.lerp(car.speed, targetSpeed, 1 - Math.exp(-6.5 * dt));
      car.tailLightMat.color.setHex(car.speed < 2.5 ? 0xff1e42 : 0x7f1d1d);

      car.mesh.position.addScaledVector(car.forwardVec, car.speed * dt);
      for (const w of car.wheels) {
        w.rotation.x += (car.speed * dt) / 0.34;
      }

      if (car.axis === 'Z') {
        if (car.mesh.position.z > 120) car.mesh.position.z = -120;
        if (car.mesh.position.z < -120) car.mesh.position.z = 120;
      } else {
        if (car.mesh.position.x > 120) car.mesh.position.x = -120;
        if (car.mesh.position.x < -120) car.mesh.position.x = 120;
      }
    }
  }

  // ==========================================================================
  // 10. دوال الهندسة والتصادم المشتركة للاعب وشخصيات المدينة
  // ==========================================================================
  getGroundHeightAt(x, z) {
    for (const rx of this.mainRoads) {
      if (Math.abs(x - rx) <= 8.0) return this.Y_ROAD;
    }
    for (const rz of this.mainRoads) {
      if (Math.abs(z - rz) <= 8.0) return this.Y_ROAD;
    }
    for (const ax of this.sideAlleys) {
      if (Math.abs(x - ax) <= 3.0) return this.Y_ROAD;
    }
    for (const az of this.sideAlleys) {
      if (Math.abs(z - az) <= 3.0) return this.Y_ROAD;
    }
    return this.Y_SIDEWALK;
  }

  // [ANTI-GLITCH] منع اختراق أي مبنى أو جدار بانزلاق سلس حول الزوايا
  resolveCircleCollision(pos, radius = 0.45) {
    for (const box of this.colliders) {
      if (pos.y > box.height) continue;

      const closestX = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const overlap = radius - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          const penLeft = Math.abs(pos.x - box.minX);
          const penRight = Math.abs(box.maxX - pos.x);
          const penTop = Math.abs(pos.z - box.minZ);
          const penBottom = Math.abs(box.maxZ - pos.z);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) pos.x = box.minX - radius;
          else if (minPen === penRight) pos.x = box.maxX + radius;
          else if (minPen === penTop) pos.z = box.minZ - radius;
          else pos.z = box.maxZ + radius;
        }
      }
    }
  }

  getSpawnPoint() {
    const sb = CITY_LANDMARKS.SHIBUYA_CROSSING;
    return new THREE.Vector3(sb.x, this.Y_SIDEWALK, sb.z);
  }

  getLandmarkPosition(key) {
    const lm = CITY_LANDMARKS[key] || CITY_LANDMARKS.SHIBUYA_CROSSING;
    return new THREE.Vector3(lm.x, this.getGroundHeightAt(lm.x, lm.z), lm.z);
  }

  update(dt, playerPos) {
    this.updateTrafficLights(dt);
    this.updateCars(dt, playerPos);
  }
}
