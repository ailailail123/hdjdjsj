// ============================================================================
// city.js — عالم طوكيو الحديثة 3D (شوارع، أفرع، إشارات مرور، سيارات، وذكاء اصطناعي قتالي)
// ============================================================================
import * as THREE from 'three';

export class TokyoCityWorld {
  constructor(scene) {
    this.scene = scene;

    // [ANTI-GLITCH] طبقات الارتفاع لمنع تداخل الأسطح (Z-Fighting)
    this.Y_ROAD = 0.0;
    this.Y_MARKING = 0.015;
    this.Y_SIDEWALK = 0.14;

    // حدود المدينة الصالحة للعب (256 × 256 متر)
    this.CITY_LIMIT = 128;

    // إحداثيات الشوارع الرئيسية (عرض 16 متر) والأفرع الجانبية (عرض 6 متر)
    this.mainRoads = [-120, -60, 0, 60, 120];
    this.sideAlleys = [-90, -30, 30, 90];

    // مصفوفات الأنظمة التفاعلية
    this.colliders = [];          // تصادم المباني والجدران
    this.intersections = [];      // التقاطعات وإشارات المرور
    this.cars = [];               // السيارات الذكية
    this.npcs = [];               // شخصيات الذكاء الاصطناعي (مشاة + مقاتلين)
    this.projectiles = [];        // مقذوفات السحر وموجات الطاقة
    this.cityEffects = [];        // مؤثرات بصرية للقتال
    this.walkNodes = [];          // شبكة نقاط المشي على الأرصفة

    // مؤقت دورة إشارات المرور
    this.trafficTimer = 0;
    this.trafficPhase = 'NS_GREEN'; // NS_GREEN -> NS_YELLOW -> EW_GREEN -> EW_YELLOW

    this.initTexturesAndMaterials();
    this.buildSkyAndLighting();
    this.buildRoadsAndSidewalks();
    this.buildTokyoBuildings();
    this.buildStreetProps();
    this.buildTrafficLights();
    this.buildWalkwayNetwork();
    this.spawnTrafficCars();
    this.spawnCityNPCs();
  }

  // ==========================================================================
  // 1. الخامات واللافتات اليابانية المولّدة برمجياً (Canvas Textures)
  // ==========================================================================
  initTexturesAndMaterials() {
    // تدرج إضاءة أنمي ناعم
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

    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0x11131f,
      side: THREE.BackSide
    });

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

    // خامة بلاط الأرصفة اليابانية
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
    // شريط أصفر للمشاة على حافة الرصيف (Tactile Paving)
    sctx.fillStyle = '#eab308';
    sctx.fillRect(0, 0, 128, 10);
    const swTex = new THREE.CanvasTexture(swCanvas);
    swTex.wrapS = swTex.wrapT = THREE.RepeatWrapping;
    swTex.repeat.set(4, 4);
    this.sidewalkMat = new THREE.MeshStandardMaterial({
      map: swTex,
      roughness: 0.8
    });

    // إنشاء 4 أنماط نوافذ ناطحات سحاب طوكيو (زجاج أزرق، مكاتب دافئة، شقق حديثة، برج داكن)
    this.buildingWallMats = [
      this.createBuildingFacadeMaterial('#1e293b', '#38bdf8', '#fef08a', 0.65),
      this.createBuildingFacadeMaterial('#27273a', '#fde047', '#f472b6', 0.58),
      this.createBuildingFacadeMaterial('#182232', '#7dd3fc', '#e2e8f0', 0.72),
      this.createBuildingFacadeMaterial('#2d2638', '#fb923c', '#a5f3fc', 0.52)
    ];

    // لافتات نيون يابانية متنوعة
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

    // أعمدة هيكلية عمودية للمبنى
    ctx.fillStyle = 'rgba(10, 12, 22, 0.45)';
    for (let x = 0; x < 256; x += 64) {
      ctx.fillRect(x, 0, 8, 512);
    }

    // شبكة النوافذ المضيئة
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

        // إطار النافذة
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
  // 2. سماء الغسق في طوكيو والإضاءة المتوازنة
  // ==========================================================================
  buildSkyAndLighting() {
    this.scene.background = new THREE.Color(0x161b33);
    this.scene.fog = new THREE.FogExp2(0x161b33, 0.0062);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e1b2e, 1.25);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1f2, 1.65);
    sun.position.set(45, 85, 35);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 220;
    const d = 85;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.scene.add(sun);

    // إضاءة نيون وردية/زرقاء خفيفة في ساحة شيبويا المركزية
    const shibuyaGlow1 = new THREE.PointLight(0x38bdf8, 2.2, 42);
    shibuyaGlow1.position.set(-14, 9, -14);
    this.scene.add(shibuyaGlow1);

    const shibuyaGlow2 = new THREE.PointLight(0xf472b6, 2.2, 42);
    shibuyaGlow2.position.set(14, 9, 14);
    this.scene.add(shibuyaGlow2);
  }

  // ==========================================================================
  // 3. بناء شبكة الشوارع الرئيسية والأفرع والأرصفة بدون أي تداخل
  // ==========================================================================
  buildRoadsAndSidewalks() {
    // أرضية الأسفلت الأساسية للمدينة بالكامل
    const groundGeo = new THREE.PlaneGeometry(290, 290);
    const ground = new THREE.Mesh(groundGeo, this.asphaltMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = this.Y_ROAD;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // خطوط المسارات البيضاء والصفراء على الشوارع الرئيسية
    const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    // خطوط فاصلة بين الاتجاهين في الشوارع الرئيسية
    this.mainRoads.forEach((coord) => {
      // شارع عمودي (على طول Z)
      const vCenterLine = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 256), yellowLineMat);
      vCenterLine.rotation.x = -Math.PI / 2;
      vCenterLine.position.set(coord, this.Y_MARKING, 0);
      this.scene.add(vCenterLine);

      // شارع أفقي (على طول X)
      const hCenterLine = new THREE.Mesh(new THREE.PlaneGeometry(256, 0.28), yellowLineMat);
      hCenterLine.rotation.x = -Math.PI / 2;
      hCenterLine.position.set(0, this.Y_MARKING, coord);
      this.scene.add(hCenterLine);
    });

    // معابر المشاة (Zebra Crosswalks) عند كل تقاطع رئيسي
    this.mainRoads.forEach((rx) => {
      this.mainRoads.forEach((rz) => {
        if (Math.abs(rx) > 100 || Math.abs(rz) > 100) return;
        this.buildCrosswalk(rx, rz - 9.2, true, whiteLineMat);
        this.buildCrosswalk(rx, rz + 9.2, true, whiteLineMat);
        this.buildCrosswalk(rx - 9.2, rz, false, whiteLineMat);
        this.buildCrosswalk(rx + 9.2, rz, false, whiteLineMat);
      });
    });

    // بناء المربعات السكنية والتجارية المرتفعة (الأرصفة) بين الشوارع والأفرع
    // كل فاصل بين الشوارع الرئيسية هو 44 متر، وينقسم بفرع جانبي عرضه 6 متر إلى قطعتين (19 × 19 متر)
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

    // [ANTI-GLITCH] جدران حدودية محيطة بالمدينة لمنع السقوط خارج الخريطة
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
  // 4. بناء ناطحات السحاب والمتاجر اليابانية داخل كل بلوك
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

        // ترك مسافة 2.2 متر كرصيف مشاة حول كل مبنى لمنع أي تلامس مع الطريق
        const plotW = 14.6;
        const plotD = 14.6;

        // جعل المباني القريبة من تقاطع شيبويا المركزي (0,0) أطول وأكثر إضاءة
        const distToCenter = Math.hypot(cx, cz);
        const baseHeight = distToCenter < 48
          ? 24 + pseudoRand() * 28
          : 12 + pseudoRand() * 22;

        const matIndex = (ix + iz) % this.buildingWallMats.length;
        const wallMat = this.buildingWallMats[matIndex];

        // الجسم الرئيسي للبرج
        const bGeo = new THREE.BoxGeometry(plotW, baseHeight, plotD);
        const building = new THREE.Mesh(bGeo, wallMat);
        building.position.set(cx, this.Y_SIDEWALK + baseHeight / 2, cz);
        building.castShadow = true;
        building.receiveShadow = true;
        this.scene.add(building);

        // تسجيل حدود التصادم الدقيقة للمبنى
        this.registerCollider(
          cx - plotW / 2,
          cx + plotW / 2,
          cz - plotD / 2,
          cz + plotD / 2,
          baseHeight + this.Y_SIDEWALK
        );

        // واجهة الطابق الأرضي التجارية (Storefront Trim)
        const baseTrim = new THREE.Mesh(
          new THREE.BoxGeometry(plotW + 0.16, 3.4, plotD + 0.16),
          lobbyMat
        );
        baseTrim.position.set(cx, this.Y_SIDEWALK + 1.7, cz);
        this.scene.add(baseTrim);

        // سطح المبنى + وحدات التكييف وهوائي طوكيو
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

        // إضافة لافتات نيون يابانية على المباني المطلة على الشوارع الرئيسية
        if (Math.abs(cx) < 60 && Math.abs(cz) < 60 && pseudoRand() > 0.25) {
          const signCfg = this.neonSignsData[Math.floor(pseudoRand() * this.neonSignsData.length)];
          const isVertical = pseudoRand() > 0.45;
          const signMat = this.createNeonSignMaterial(signCfg, isVertical);

          const signW = isVertical ? 1.3 : 6.4;
          const signH = isVertical ? 6.2 : 1.5;
          const signMesh = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.25), signMat);

          // تثبيت اللافتة على الواجهة الأقرب للشارع الرئيسي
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
  // 5. تفاصيل الشارع الياباني (آلات البيع، أعمدة الإنارة، وأشجار الساكورا)
  // ==========================================================================
  buildStreetProps() {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const vendRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 });
    const vendBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 });
    const vendScreenMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

    const trunkMat = new THREE.MeshToonMaterial({ color: 0x4a3531, gradientMap: this.gradientMap });
    const blossomMat = new THREE.MeshToonMaterial({ color: 0xff85c0, gradientMap: this.gradientMap });

    // وضع أعمدة إنارة وآلات بيع يابانية عند أركان البلوكات الداخلية
    const propCoords = [-51.2, -33.8, -26.2, -8.8, 8.8, 26.2, 33.8, 51.2];

    propCoords.forEach((px, idx) => {
      propCoords.forEach((pz, jdx) => {
        if ((idx + jdx) % 2 !== 0) return;

        // عمود إنارة شارع أنيق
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

        // آلات بيع مشروبات يابانية مضيئة في الأفرع الجانبية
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

    // أشجار ساكورا على طول الشارع المركزي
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
  // 6. إشارات المرور التفاعلية عند التقاطعات الرئيسية
  // ==========================================================================
  buildTrafficLights() {
    const activeRoads = [-60, 0, 60];
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });

    activeRoads.forEach((ix) => {
      activeRoads.forEach((iz) => {
        const lights = { ns: [], ew: [] };

        // 4 أعمدة إشارة عند أركان التقاطع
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
    // دورة إشارات واقعية: 9 ثواني أخضر، 2.5 ثانية أصفر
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
  // 7. نظام السيارات اليابانية المتحركة بسلاسة + التوقف عند الإشارات وخلف السيارات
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

    // هيكل السيارة السفلي
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.62, 4.1), bodyMat);
    chassis.position.y = 0.52;
    chassis.castShadow = true;
    carGroup.add(chassis);

    // مقصورة الزجاج
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.56, 2.15), cabinMat);
    cabin.position.set(0, 1.06, -0.15);
    carGroup.add(cabin);

    // علامة تاكسي طوكيو فوق السقف إذا كانت تاكسي
    if (isTaxi) {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.18, 0.24),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      sign.position.set(0, 1.42, -0.1);
      carGroup.add(sign);
    }

    // العجلات الأربع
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

    // المصابيح الأمامية والخلفية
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
    // مسارات القيادة في طوكيو (القيادة على اليسار Left-Hand Traffic)
    const lanes = [
      // شوارع عمودية (شمال/جنوب)
      { axis: 'Z', dir: -1, fixedCoord: -60 - 3.6, color: 0xfacc15, taxi: true },
      { axis: 'Z', dir: 1,  fixedCoord: -60 + 3.6, color: 0xf8fafc, taxi: false },
      { axis: 'Z', dir: -1, fixedCoord: 0 - 3.6,   color: 0x38bdf8, taxi: false },
      { axis: 'Z', dir: 1,  fixedCoord: 0 + 3.6,   color: 0xef4444, taxi: false },
      { axis: 'Z', dir: -1, fixedCoord: 60 - 3.6,  color: 0xe2e8f0, taxi: false },
      { axis: 'Z', dir: 1,  fixedCoord: 60 + 3.6,  color: 0x22c55e, taxi: true },

      // شوارع أفقية (شرق/غرب)
      { axis: 'X', dir: 1,  fixedCoord: -60 - 3.6, color: 0xf472b6, taxi: false },
      { axis: 'X', dir: -1, fixedCoord: -60 + 3.6, color: 0xf8fafc, taxi: false },
      { axis: 'X', dir: 1,  fixedCoord: 0 - 3.6,   color: 0xfacc15, taxi: true },
      { axis: 'X', dir: -1, fixedCoord: 0 + 3.6,   color: 0x818cf8, taxi: false },
      { axis: 'X', dir: 1,  fixedCoord: 60 - 3.6,  color: 0x334155, taxi: false },
      { axis: 'X', dir: -1, fixedCoord: 60 + 3.6,  color: 0xf97316, taxi: false }
    ];

    lanes.forEach((lane) => {
      // سيارتان متباعدتان في كل مسار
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

      // 1. فحص إشارة المرور عند الاقتراب من خط التوقف لأي تقاطع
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

      // 2. فحص المسافة مع السيارة التي أمامها في نفس المسار لمنع التداخل
      if (!mustStop) {
        for (const other of this.cars) {
          if (other === car || other.axis !== car.axis || other.dir !== car.dir) continue;
          if (Math.abs(other.fixedCoord - car.fixedCoord) > 1.0) continue;

          const myPos = car.axis === 'Z' ? car.mesh.position.z : car.mesh.position.x;
          const otherPos = other.axis === 'Z' ? other.mesh.position.z : other.mesh.position.x;
          let gap = (otherPos - myPos) * car.dir;
          if (gap < -180) gap += 240; // التفاف عند نهاية الخريطة
          if (gap > 0 && gap < 9.5) {
            mustStop = true;
            break;
          }
        }
      }

      // 3. التوقف بلطف إذا كان اللاعب واقفاً أمام السيارة مباشرة
      if (!mustStop && playerPos) {
        const toPlayer = new THREE.Vector3().subVectors(playerPos, car.mesh.position);
        toPlayer.y = 0;
        const dist = toPlayer.length();
        if (dist < 7.5 && toPlayer.normalize().dot(car.forwardVec) > 0.78) {
          mustStop = true;
        }
      }

      // تسارع وتباطؤ سلس
      const targetSpeed = mustStop ? 0 : car.maxSpeed;
      car.speed = THREE.MathUtils.lerp(car.speed, targetSpeed, 1 - Math.exp(-6.5 * dt));

      // إضاءة مصابيح الفرامل عند التوقف
      car.tailLightMat.color.setHex(car.speed < 2.5 ? 0xff1e42 : 0x7f1d1d);

      // تحريك السيارة وتدوير العجلات
      car.mesh.position.addScaledVector(car.forwardVec, car.speed * dt);
      for (const w of car.wheels) {
        w.rotation.x += (car.speed * dt) / 0.34;
      }

      // إعادة السيارة بسلاسة من الطرف المقابل عند وصولها لنهاية الشارع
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
  // 8. شخصيات الذكاء الاصطناعي (مشاة منظمون + 3 أنواع قتال: سحر / سيف / يدوي)
  // ==========================================================================
  buildWalkwayNetwork() {
    // نقاط مسارات المشي على الأرصفة حول المربعات المركزية في طوكيو
    const ringCoords = [-51, -34, -26, -9, 9, 26, 34, 51];
    this.walkNodes = [];
    for (const x of ringCoords) {
      for (const z of ringCoords) {
        this.walkNodes.push(new THREE.Vector3(x, this.Y_SIDEWALK, z));
      }
    }
  }

  findNextSidewalkTarget(currentPos, prevTarget) {
    // اختيار أقرب نقطة مجاورة على الرصيف (شمال/جنوب/شرق/غرب) لحركة منظمة غير عشوائية
    const candidates = this.walkNodes.filter((n) => {
      if (prevTarget && n.distanceToSquared(prevTarget) < 1) return false;
      const dx = Math.abs(n.x - currentPos.x);
      const dz = Math.abs(n.z - currentPos.z);
      const isAligned = (dx < 1.5 && dz > 4 && dz < 22) || (dz < 1.5 && dx > 4 && dx < 22);
      return isAligned;
    });

    if (candidates.length === 0) {
      return this.walkNodes[Math.floor(Math.random() * this.walkNodes.length)].clone();
    }
    return candidates[Math.floor(Math.random() * candidates.length)].clone();
  }

  createCitizenFighterMesh(type, outfitColorHex, hairColorHex) {
    const group = new THREE.Group();

    const skinMat = new THREE.MeshToonMaterial({ color: 0xffe4d6, gradientMap: this.gradientMap });
    const hairMat = new THREE.MeshToonMaterial({ color: hairColorHex, gradientMap: this.gradientMap });
    const clothMat = new THREE.MeshToonMaterial({ color: outfitColorHex, gradientMap: this.gradientMap });
    const pantsMat = new THREE.MeshToonMaterial({ color: 0x1e293b, gradientMap: this.gradientMap });

    const hips = new THREE.Group();
    hips.position.y = 0.92;
    group.add(hips);

    // الجذع
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.125, 0.44, 14), clothMat);
    torso.position.y = 0.22;
    torso.scale.set(1.05, 1, 0.8);
    hips.add(torso);

    // الرأس والشعر
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 16), skinMat);
    head.position.y = 0.58;
    hips.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.172, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    hair.position.set(0, 0.60, -0.01);
    hair.rotation.x = -0.22;
    hips.add(hair);

    // الأذرع
    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.18, 0.40, 0);
      hips.add(shoulder);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.42, 10), clothMat);
      arm.position.y = -0.20;
      shoulder.add(arm);
      return shoulder;
    };
    const lArm = buildArm(-1);
    const rArm = buildArm(1);

    // سلاح أو هالة حسب تخصص المقاتل
    let weaponMesh = null;
    if (type === 'SWORD') {
      // سيف كاتانا لمبارز السيف
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.95, 0.035),
        new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.5 })
      );
      blade.position.set(0, -0.42, 0.42);
      blade.rotation.x = Math.PI / 2;
      rArm.add(blade);
      weaponMesh = blade;
    } else if (type === 'MAGIC') {
      // هالة سحرية عائمة حول اليد للساحر
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 1),
        new THREE.MeshBasicMaterial({ color: 0xc084fc })
      );
      orb.position.set(0, -0.45, 0.12);
      rArm.add(orb);
      weaponMesh = orb;
    } else {
      // قفازات قتالية للمقاتل اليدوي
      const gloveL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      gloveL.position.y = -0.42;
      lArm.add(gloveL);
      const gloveR = gloveL.clone();
      rArm.add(gloveR);
      weaponMesh = gloveR;
    }

    // الأرجل
    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.085, 0, 0);
      hips.add(hip);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.038, 0.88, 12), pantsMat);
      leg.position.y = -0.44;
      hip.add(leg);
      return hip;
    };
    const lLeg = buildLeg(-1);
    const rLeg = buildLeg(1);

    // شريط صحة فوق رأس الشخصية (يظهر عند دخول القتال فقط)
    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.y = 1.88;
    hpBarGroup.visible = false;
    group.add(hpBarGroup);

    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.11),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    hpBarGroup.add(hpBg);

    const hpFillMat = new THREE.MeshBasicMaterial({
      color: type === 'MAGIC' ? 0xc084fc : (type === 'SWORD' ? 0x38bdf8 : 0xf97316),
      side: THREE.DoubleSide
    });
    const hpFill = new THREE.Mesh(new THREE.PlaneGeometry(0.91, 0.075), hpFillMat);
    hpFill.position.z = 0.005;
    hpBarGroup.add(hpFill);

    return {
      group,
      hips,
      lArm,
      rArm,
      lLeg,
      rLeg,
      weaponMesh,
      hpBarGroup,
      hpFill
    };
  }

  spawnCityNPCs() {
    const archetypes = [
      { type: 'SWORD',  name: 'مبارز كاتانا',  cloth: 0x1e3a8a, hair: 0x38bdf8, hp: 120 },
      { type: 'MAGIC',  name: 'ساحر طوكيو',   cloth: 0x581c87, hair: 0xe879f9, hp: 100 },
      { type: 'BRAWLER', name: 'مقاتل يدوي',  cloth: 0x9a3412, hair: 0xfacc15, hp: 140 }
    ];

    // توزيع 18 شخصية في أرجاء المدينة وعلى الأفرع
    for (let i = 0; i < 18; i++) {
      const arch = archetypes[i % archetypes.length];
      const startNode = this.walkNodes[(i * 3) % this.walkNodes.length].clone();
      const targetNode = this.findNextSidewalkTarget(startNode, null);

      const rig = this.createCitizenFighterMesh(arch.type, arch.cloth, arch.hair);
      rig.group.position.copy(startNode);
      this.scene.add(rig.group);

      this.npcs.push({
        id: i,
        ...rig,
        type: arch.type,
        name: arch.name,
        hp: arch.hp,
        maxHp: arch.hp,
        state: 'PATROL', // PATROL (يمشي بهدوء) أو COMBAT (يتقاتل مع اللاعب)
        prevNode: startNode.clone(),
        targetNode,
        facing: 0,
        attackCooldown: 0,
        attackAnimTimer: 0,
        staggerTimer: 0,
        hitFlash: 0,
        respawnTimer: 0,
        hasDealtDamageThisSwing: false
      });
    }
  }

  // استدعاء هذه الدالة من index.html عند ضربة سيف اللاعب لفحص إصابة شخصيات المدينة
  checkPlayerAttack(swordTipPos, playerPos, attackRadius, damage, isCrit, onHitCallback) {
    let hitAny = false;
    for (const npc of this.npcs) {
      if (npc.hp <= 0 || npc.staggerTimer > 0.18) continue;

      const npcCenter = npc.group.position.clone().add(new THREE.Vector3(0, 1.0, 0));
      const distTip = swordTipPos.distanceTo(npcCenter);
      const distPlayer = playerPos.distanceTo(npc.group.position);

      if (distTip <= attackRadius || distPlayer <= attackRadius * 0.95) {
        hitAny = true;
        npc.hp = Math.max(0, npc.hp - damage);
        npc.state = 'COMBAT'; // يتحول فوراً لوضع القتال!
        npc.hpBarGroup.visible = true;
        npc.hitFlash = 0.2;
        npc.staggerTimer = 0.28;

        // تحديث شريط صحة العدو
        const ratio = Math.max(0.01, npc.hp / npc.maxHp);
        npc.hpFill.scale.x = ratio;
        npc.hpFill.position.x = -(1 - ratio) * 0.455;

        // دفع العدو للخلف قليلاً عند الضربة (Knockback)
        const pushDir = npc.group.position.clone().sub(playerPos);
        pushDir.y = 0;
        if (pushDir.lengthSq() > 0.001) {
          pushDir.normalize();
          npc.group.position.addScaledVector(pushDir, 0.55);
          this.resolveCircleCollision(npc.group.position, 0.42);
        }

        if (npc.hp <= 0) {
          npc.group.visible = false;
          npc.respawnTimer = 8.0;
        }

        if (onHitCallback) {
          onHitCallback(npcCenter.clone().add(new THREE.Vector3(0, 0.7, 0)), damage, isCrit, npc.name);
        }
      }
    }
    return hitAny;
  }

  // إطلاق كرة سحرية من مقاتلي السحر
  spawnMagicProjectile(originPos, targetPos) {
    const dir = targetPos.clone().sub(originPos);
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);
    dir.normalize();

    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xd946ef })
    );
    orb.position.copy(originPos).add(new THREE.Vector3(0, 1.05, 0));
    this.scene.add(orb);

    this.projectiles.push({
      mesh: orb,
      vel: dir.multiplyScalar(13.5),
      life: 2.6,
      damage: 14
    });
  }

  updateNPCs(dt, elapsed, playerPos, cameraPos, onPlayerDamaged) {
    for (const npc of this.npcs) {
      // إعادة الإحياء بعد الهزيمة
      if (npc.hp <= 0) {
        npc.respawnTimer -= dt;
        if (npc.respawnTimer <= 0) {
          npc.hp = npc.maxHp;
          npc.state = 'PATROL';
          npc.hpBarGroup.visible = false;
          npc.hpFill.scale.x = 1;
          npc.hpFill.position.x = 0;
          npc.group.visible = true;
        }
        continue;
      }

      // تدوير شريط الصحة ليواجه الكاميرا دائماً
      if (npc.hpBarGroup.visible && cameraPos) {
        npc.hpBarGroup.lookAt(cameraPos);
      }

      if (npc.staggerTimer > 0) npc.staggerTimer -= dt;
      if (npc.attackCooldown > 0) npc.attackCooldown -= dt;

      const toPlayer = playerPos.clone().sub(npc.group.position);
      toPlayer.y = 0;
      const distToPlayer = toPlayer.length();

      // إذا ابتعد اللاعب مسافة كبيرة (أكثر من 28 متر)، يعود لوضعه الطبيعي
      if (npc.state === 'COMBAT' && distToPlayer > 28) {
        npc.state = 'PATROL';
        npc.hpBarGroup.visible = false;
      }

      let moveSpeed = 0;

      if (npc.state === 'PATROL') {
        // المشي المنظم على الرصيف من نقطة إلى نقطة
        const toTarget = npc.targetNode.clone().sub(npc.group.position);
        toTarget.y = 0;
        const dist = toTarget.length();

        if (dist < 0.6) {
          const next = this.findNextSidewalkTarget(npc.targetNode, npc.prevNode);
          npc.prevNode.copy(npc.targetNode);
          npc.targetNode.copy(next);
        } else {
          toTarget.normalize();
          moveSpeed = 1.9;
          npc.group.position.addScaledVector(toTarget, moveSpeed * dt);
          npc.facing = Math.atan2(toTarget.x, toTarget.z);
        }
      } else {
        // وضع القتال الذكي حسب نوع الشخصية (سحر / سيف / يدوي)
        const dirToPlayer = toPlayer.clone().normalize();
        npc.facing = Math.atan2(dirToPlayer.x, dirToPlayer.z);

        const preferredRange = npc.type === 'MAGIC' ? 8.5 : (npc.type === 'SWORD' ? 2.1 : 1.55);

        if (npc.staggerTimer <= 0 && npc.attackAnimTimer <= 0) {
          if (distToPlayer > preferredRange + 0.4) {
            moveSpeed = npc.type === 'BRAWLER' ? 5.2 : 4.4;
            npc.group.position.addScaledVector(dirToPlayer, moveSpeed * dt);
          } else if (npc.type === 'MAGIC' && distToPlayer < 5.0) {
            // الساحر يتراجع للخلف إذا اقترب اللاعب منه كثيراً
            moveSpeed = 3.6;
            npc.group.position.addScaledVector(dirToPlayer, -moveSpeed * dt);
          } else if (npc.attackCooldown <= 0) {
            // تنفيذ الهجوم الخاص بكل نوع
            npc.attackAnimTimer = 0.45;
            npc.hasDealtDamageThisSwing = false;
            npc.attackCooldown = npc.type === 'MAGIC' ? 1.85 : (npc.type === 'SWORD' ? 1.35 : 1.05);

            if (npc.type === 'MAGIC') {
              this.spawnMagicProjectile(npc.group.position, playerPos);
            }
          }
        }
      }

      // منع اختراق الجدران والحفاظ على الارتفاع الصحيح للأرضية
      this.resolveCircleCollision(npc.group.position, 0.42);
      npc.group.position.y = this.getGroundHeightAt(npc.group.position.x, npc.group.position.z);
      npc.group.rotation.y = npc.facing;

      // تحريك أطراف الشخصية والهجوم
      if (npc.attackAnimTimer > 0) {
        npc.attackAnimTimer -= dt;
        const swing = Math.sin((1 - npc.attackAnimTimer / 0.45) * Math.PI);

        if (npc.type === 'SWORD') {
          npc.rArm.rotation.x = -1.6 * swing;
          npc.hips.rotation.y = 0.6 * swing;
        } else if (npc.type === 'BRAWLER') {
          npc.rArm.rotation.x = -1.8 * swing;
          npc.lArm.rotation.x = -1.4 * Math.cos(swing * Math.PI);
        } else {
          npc.rArm.rotation.x = -1.9 * swing;
          npc.lArm.rotation.x = -1.9 * swing;
        }

        // احتساب الضرر للاعب في منتصف ضربة السيف أو القتال اليدوي
        if (
          !npc.hasDealtDamageThisSwing &&
          npc.attackAnimTimer < 0.25 &&
          (npc.type === 'SWORD' || npc.type === 'BRAWLER') &&
          distToPlayer <= (npc.type === 'SWORD' ? 2.45 : 1.85)
        ) {
          npc.hasDealtDamageThisSwing = true;
          if (onPlayerDamaged) {
            onPlayerDamaged(npc.type === 'SWORD' ? 12 : 9, npc.name, npc.type);
          }
        }
      } else {
        npc.hips.rotation.y = 0;
        const stride = moveSpeed > 0.2 ? Math.sin(elapsed * (moveSpeed * 2.4)) * (moveSpeed * 0.14) : 0;
        npc.lLeg.rotation.x = stride;
        npc.rLeg.rotation.x = -stride;
        npc.lArm.rotation.x = -stride * 0.7;
        npc.rArm.rotation.x = stride * 0.7;
      }

      if (npc.weaponMesh && npc.type === 'MAGIC') {
        npc.weaponMesh.rotation.y += 4 * dt;
      }
    }

    // تحديث المقذوفات السحرية
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);

      const playerCenter = playerPos.clone().add(new THREE.Vector3(0, 1.0, 0));
      if (p.mesh.position.distanceTo(playerCenter) < 0.85) {
        if (onPlayerDamaged) onPlayerDamaged(p.damage, 'ساحر طوكيو', 'MAGIC');
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  // ==========================================================================
  // 9. دوال المساعدة للتكامل مع index.html (الارتفاع، التصادم، والتحديث)
  // ==========================================================================
  getGroundHeightAt(x, z) {
    // فحص ما إذا كانت النقطة فوق شارع رئيسي (عرض 16م) أو فرع جانبي (عرض 6م)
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
          // في حال التمركز داخل الحافة تماماً، ادفع للخارج عبر أقرب وجه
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
    // نقطة البداية على رصيف ساحة شيبويا المركزية
    return new THREE.Vector3(-9.5, this.Y_SIDEWALK, 9.5);
  }

  update(dt, elapsed, playerPos, cameraPos, onPlayerDamaged) {
    this.updateTrafficLights(dt);
    this.updateCars(dt, playerPos);
    this.updateNPCs(dt, elapsed, playerPos, cameraPos, onPlayerDamaged);
  }
}
