// ============================================================================
// city.js — عالم طوكيو المفتوح (360x360م): ناطحات سحاب، حي نيون بنفسجي،
//           بيوت يابانية مع ساكورا متساقطة، بيوت ريفية فوق الماء، وتدمير تفاعلي
// ============================================================================
import * as THREE from 'three';

// ============================================================================
// 1. مولد الخامات المعمارية عالية الدقة (أبواب، نوافذ، واجهات، أسقف، نيون)
// ============================================================================
class TokyoTextureFactory {
  constructor() {
    this.cache = new Map();
  }

  get(key, generatorFn) {
    if (!this.cache.has(key)) {
      this.cache.set(key, generatorFn());
    }
    return this.cache.get(key);
  }

  // خامة ناطحات السحاب الزجاجية + خريطة الإضاءة الليلية للمكاتب
  createGlassTowerTextures(tintHex = '#1e3a5f', accentHex = '#38bdf8') {
    return this.get(`glass_${tintHex}_${accentHex}`, () => {
      const w = 512;
      const h = 1024;
      const diffCanvas = document.createElement('canvas');
      diffCanvas.width = w;
      diffCanvas.height = h;
      const dCtx = diffCanvas.getContext('2d');

      const emCanvas = document.createElement('canvas');
      emCanvas.width = w;
      emCanvas.height = h;
      const eCtx = emCanvas.getContext('2d');

      // خلفية الإطار المعدني
      dCtx.fillStyle = '#0f172a';
      dCtx.fillRect(0, 0, w, h);
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(0, 0, w, h);

      const cols = 8;
      const rows = 20;
      const padX = 6;
      const padY = 6;
      const cellW = w / cols;
      const cellH = h / rows;

      for (let r = 0; r < rows; r++) {
        // تنويع إضاءة الطوابق بشكل واقعي
        const floorLitChance = r % 4 === 0 ? 0.85 : 0.48;
        const floorTone = r % 3 === 0 ? '#fef3c7' : r % 3 === 1 ? '#e0f2fe' : '#f3e8ff';

        for (let c = 0; c < cols; c++) {
          const x = c * cellW + padX * 0.5;
          const y = r * cellH + padY * 0.5;
          const ww = cellW - padX;
          const wh = cellH - padY;

          // زجاج نهاري عاكس للسماء
          const grad = dCtx.createLinearGradient(x, y, x + ww, y + wh);
          grad.addColorStop(0, tintHex);
          grad.addColorStop(0.55, '#2b4c7e');
          grad.addColorStop(1, '#0f172a');
          dCtx.fillStyle = grad;
          dCtx.fillRect(x, y, ww, wh);

          // خط انعكاس زجاجي قطري
          dCtx.fillStyle = 'rgba(255,255,255,0.12)';
          dCtx.fillRect(x + 3, y + 3, ww * 0.35, wh - 6);

          // إضاءة داخلية ليلية مع ستائر ومكاتب
          const hash = Math.sin(r * 19.3 + c * 7.7) * 43758.5453;
          const rand = hash - Math.floor(hash);
          if (rand < floorLitChance) {
            const blindHeight = rand < 0.2 ? wh * 0.45 : wh;
            eCtx.fillStyle = floorTone;
            eCtx.fillRect(x + 2, y + 2, ww - 4, blindHeight - 4);

            // خطوط أفقية للستائر أو السقف
            eCtx.fillStyle = 'rgba(15, 23, 42, 0.35)';
            eCtx.fillRect(x + 2, y + wh * 0.55, ww - 4, 3);
          } else if (rand < floorLitChance + 0.14) {
            eCtx.fillStyle = accentHex;
            eCtx.globalAlpha = 0.45;
            eCtx.fillRect(x + 2, y + 2, ww - 4, wh - 4);
            eCtx.globalAlpha = 1.0;
          }
        }
      }

      const map = new THREE.CanvasTexture(diffCanvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;

      const emissiveMap = new THREE.CanvasTexture(emCanvas);
      emissiveMap.colorSpace = THREE.SRGBColorSpace;
      emissiveMap.wrapS = THREE.RepeatWrapping;
      emissiveMap.wrapT = THREE.RepeatWrapping;

      return { map, emissiveMap };
    });
  }

  // خامة البنايات التجارية والحجرية مع نوافذ بإطارات واضحة
  createConcreteBuildingTextures(wallColor = '#334155', trimColor = '#1e293b') {
    return this.get(`concrete_${wallColor}_${trimColor}`, () => {
      const w = 512;
      const h = 512;
      const dCanvas = document.createElement('canvas');
      dCanvas.width = w;
      dCanvas.height = h;
      const dCtx = dCanvas.getContext('2d');

      const eCanvas = document.createElement('canvas');
      eCanvas.width = w;
      eCanvas.height = h;
      const eCtx = eCanvas.getContext('2d');

      dCtx.fillStyle = wallColor;
      dCtx.fillRect(0, 0, w, h);
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(0, 0, w, h);

      // فواصل ألواح الخرسانة المعمارية
      dCtx.strokeStyle = trimColor;
      dCtx.lineWidth = 3;
      for (let y = 0; y < h; y += 64) {
        dCtx.beginPath();
        dCtx.moveTo(0, y);
        dCtx.lineTo(w, y);
        dCtx.stroke();
      }
      for (let x = 0; x < w; x += 128) {
        dCtx.beginPath();
        dCtx.moveTo(x, 0);
        dCtx.lineTo(x, h);
        dCtx.stroke();
      }

      const cols = 4;
      const rows = 4;
      const cellW = w / cols;
      const cellH = h / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wx = c * cellW + 22;
          const wy = r * cellH + 22;
          const ww = cellW - 44;
          const wh = cellH - 42;

          // إطار النافذة البارز
          dCtx.fillStyle = '#0f172a';
          dCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

          // زجاج النافذة
          dCtx.fillStyle = '#1e293b';
          dCtx.fillRect(wx, wy, ww, wh);

          // تقسيم ضلف الشباك
          dCtx.fillStyle = '#475569';
          dCtx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
          dCtx.fillRect(wx, wy + wh * 0.35, ww, 3);

          // حافة سفلية للشباك (Window Sill)
          dCtx.fillStyle = '#94a3b8';
          dCtx.fillRect(wx - 6, wy + wh + 2, ww + 12, 5);

          // إضاءة الشباك ليلاً
          const lit = ((r * 7 + c * 13) % 5) !== 0;
          if (lit) {
            eCtx.fillStyle = (r + c) % 2 === 0 ? '#fde68a' : '#dbeafe';
            eCtx.fillRect(wx + 2, wy + 2, ww * 0.5 - 4, wh - 4);
            eCtx.fillRect(wx + ww * 0.5 + 2, wy + 2, ww * 0.5 - 4, wh - 4);
          }
        }
      }

      const map = new THREE.CanvasTexture(dCanvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;

      const emissiveMap = new THREE.CanvasTexture(eCanvas);
      emissiveMap.colorSpace = THREE.SRGBColorSpace;
      emissiveMap.wrapS = THREE.RepeatWrapping;
      emissiveMap.wrapT = THREE.RepeatWrapping;

      return { map, emissiveMap };
    });
  }

  // خامة واجهة الطابق الأرضي (باب زجاجي مزدوج مفصّل + واجهة عرض محل + إضاءة ملونة)
  createStorefrontTextures(themeColor = '#a855f7', shopType = 'NEON') {
    return this.get(`shop_${themeColor}_${shopType}`, () => {
      const w = 512;
      const h = 256;
      const dCanvas = document.createElement('canvas');
      dCanvas.width = w;
      dCanvas.height = h;
      const dCtx = dCanvas.getContext('2d');

      const eCanvas = document.createElement('canvas');
      eCanvas.width = w;
      eCanvas.height = h;
      const eCtx = eCanvas.getContext('2d');

      // جدار واجهة المحل
      dCtx.fillStyle = '#18181b';
      dCtx.fillRect(0, 0, w, h);
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(0, 0, w, h);

      // إفريز علوي مضيء باسم المحل
      dCtx.fillStyle = '#09090b';
      dCtx.fillRect(12, 10, w - 24, 46);
      dCtx.strokeStyle = themeColor;
      dCtx.lineWidth = 4;
      dCtx.strokeRect(12, 10, w - 24, 46);

      eCtx.fillStyle = themeColor;
      eCtx.fillRect(16, 14, w - 32, 38);
      eCtx.fillStyle = '#ffffff';
      eCtx.font = 'bold 24px sans-serif';
      eCtx.textAlign = 'center';
      const signTexts = {
        NEON: '渋谷ゲーム • ARCADE & CLUB',
        KONBINI: '24H コンビニ • TOKYO MART',
        RAMEN: '一蘭ラーメン • IZAKAYA',
        LOBBY: 'TOKYO TOWER • ENTRANCE'
      };
      eCtx.fillText(signTexts[shopType] || signTexts.NEON, w / 2, 41);

      // نافذة العرض اليسرى
      dCtx.fillStyle = '#27272a';
      dCtx.fillRect(20, 72, 175, 165);
      eCtx.fillStyle = themeColor;
      eCtx.globalAlpha = 0.65;
      eCtx.fillRect(26, 78, 163, 153);
      eCtx.globalAlpha = 1.0;

      // رفوف ومنتجات داخل نافذة العرض
      dCtx.fillStyle = '#09090b';
      for (let sy = 115; sy <= 195; sy += 40) {
        dCtx.fillRect(26, sy, 163, 6);
      }

      // الباب المزدوج المركزي المفصّل بإطار ومقابض
      const doorX = 212;
      const doorY = 68;
      const doorW = 88;
      const doorH = 184;
      dCtx.fillStyle = '#52525b';
      dCtx.fillRect(doorX - 5, doorY - 5, doorW + 10, doorH + 5);

      // ضلفتا الباب الزجاجي
      dCtx.fillStyle = '#0f172a';
      dCtx.fillRect(doorX, doorY, doorW * 0.5 - 2, doorH);
      dCtx.fillRect(doorX + doorW * 0.5 + 2, doorY, doorW * 0.5 - 2, doorH);

      eCtx.fillStyle = '#fef3c7';
      eCtx.globalAlpha = 0.78;
      eCtx.fillRect(doorX + 4, doorY + 6, doorW * 0.5 - 8, doorH - 12);
      eCtx.fillRect(doorX + doorW * 0.5 + 4, doorY + 6, doorW * 0.5 - 8, doorH - 12);
      eCtx.globalAlpha = 1.0;

      // مقابض الباب المعدنية
      dCtx.fillStyle = '#facc15';
      dCtx.fillRect(doorX + doorW * 0.5 - 8, doorY + 82, 4, 28);
      dCtx.fillRect(doorX + doorW * 0.5 + 4, doorY + 82, 4, 28);

      // نافذة العرض اليمنى
      dCtx.fillStyle = '#27272a';
      dCtx.fillRect(317, 72, 175, 165);
      eCtx.fillStyle = themeColor;
      eCtx.globalAlpha = 0.65;
      eCtx.fillRect(323, 78, 163, 153);
      eCtx.globalAlpha = 1.0;

      const map = new THREE.CanvasTexture(dCanvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const emissiveMap = new THREE.CanvasTexture(eCanvas);
      emissiveMap.colorSpace = THREE.SRGBColorSpace;
      return { map, emissiveMap };
    });
  }

  // خامة البيوت اليابانية (جدران جصية + خشب أرز + أبواب شوجي منزلقة ونوافذ دافئة)
  createJapaneseHouseTextures(isTraditional = true) {
    return this.get(`jhouse_${isTraditional ? 'trad' : 'mod'}`, () => {
      const w = 512;
      const h = 512;
      const dCanvas = document.createElement('canvas');
      dCanvas.width = w;
      dCanvas.height = h;
      const dCtx = dCanvas.getContext('2d');

      const eCanvas = document.createElement('canvas');
      eCanvas.width = w;
      eCanvas.height = h;
      const eCtx = eCanvas.getContext('2d');

      eCtx.fillStyle = '#000000';
      eCtx.fillRect(0, 0, w, h);

      if (isTraditional) {
        // الجزء العلوي: جص أبيض ياباني (Shikkui)
        dCtx.fillStyle = '#f5f0e6';
        dCtx.fillRect(0, 0, w, h * 0.52);

        // الجزء السفلي: ألواح خشب الأرز الداكن (Cedar Wood)
        dCtx.fillStyle = '#4a2c18';
        dCtx.fillRect(0, h * 0.52, w, h * 0.48);

        // عوارض خشبية هيكلية
        dCtx.fillStyle = '#2d180c';
        dCtx.fillRect(0, h * 0.50, w, 14);
        for (let x = 0; x <= w; x += 128) {
          dCtx.fillRect(x - 6, 0, 12, h);
        }

        // نافذتا الطابق العلوي بشبكة خشبية (Koushi)
        [72, 312].forEach((wx) => {
          const wy = 65;
          const ww = 128;
          const wh = 125;
          dCtx.fillStyle = '#2d180c';
          dCtx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
          dCtx.fillStyle = '#fef3c7';
          dCtx.fillRect(wx, wy, ww, wh);
          eCtx.fillStyle = '#fbbf24';
          eCtx.fillRect(wx, wy, ww, wh);

          // شبكة الشباك الياباني
          dCtx.fillStyle = '#3e2110';
          for (let gx = wx + 32; gx < wx + ww; gx += 32) {
            dCtx.fillRect(gx - 2, wy, 4, wh);
          }
          for (let gy = wy + 31; gy < wy + wh; gy += 31) {
            dCtx.fillRect(wx, gy - 2, ww, 4);
          }
        });

        // باب الشوجي المنزلق في الطابق الأرضي (Shoji Sliding Door)
        const dx = 176;
        const dy = 285;
        const dw = 160;
        const dh = 225;
        dCtx.fillStyle = '#241208';
        dCtx.fillRect(dx - 8, dy - 8, dw + 16, dh + 8);
        dCtx.fillStyle = '#fffbeb';
        dCtx.fillRect(dx, dy, dw, dh);
        eCtx.fillStyle = '#f59e0b';
        eCtx.fillRect(dx + 2, dy + 2, dw - 4, dh - 4);

        // شبكة مربعات باب الشوجي
        dCtx.fillStyle = '#3e2110';
        dCtx.fillRect(dx + dw * 0.5 - 3, dy, 6, dh);
        for (let gx = dx + 26; gx < dx + dw; gx += 26) {
          dCtx.fillRect(gx - 1.5, dy, 3, dh);
        }
        for (let gy = dy + 36; gy < dy + dh; gy += 36) {
          dCtx.fillRect(dx, gy - 1.5, dw, 3);
        }
      } else {
        // منزل ياباني حديث بألوان هادئة
        dCtx.fillStyle = '#e7e5e4';
        dCtx.fillRect(0, 0, w, h);
        dCtx.fillStyle = '#57534e';
        dCtx.fillRect(0, h * 0.54, w, h * 0.46);

        // نوافذ حديثة بإطارات ألمنيوم داكنة
        [68, 304].forEach((wx) => {
          const wy = 75;
          const ww = 140;
          const wh = 120;
          dCtx.fillStyle = '#1c1917';
          dCtx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
          dCtx.fillStyle = '#334155';
          dCtx.fillRect(wx, wy, ww, wh);
          eCtx.fillStyle = '#fde68a';
          eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
          dCtx.fillStyle = '#1c1917';
          dCtx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
        });

        // باب المنزل الأمامي بتفاصيل خشبية
        const dx = 196;
        const dy = 295;
        const dw = 120;
        const dh = 217;
        dCtx.fillStyle = '#1c1917';
        dCtx.fillRect(dx - 6, dy - 6, dw + 12, dh + 6);
        dCtx.fillStyle = '#78350f';
        dCtx.fillRect(dx, dy, dw, dh);
        // شريط زجاجي عمودي في الباب
        eCtx.fillStyle = '#fef08a';
        eCtx.fillRect(dx + 22, dy + 24, 18, dh - 48);
        // مقبض الباب
        dCtx.fillStyle = '#e2e8f0';
        dCtx.fillRect(dx + dw - 24, dy + 95, 6, 30);
      }

      const map = new THREE.CanvasTexture(dCanvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const emissiveMap = new THREE.CanvasTexture(eCanvas);
      emissiveMap.colorSpace = THREE.SRGBColorSpace;
      return { map, emissiveMap };
    });
  }

  // خامة القرميد الياباني للأسقف (Kawara Roof Tiles)
  createRoofTileTexture(baseColor = '#1e293b') {
    return this.get(`roof_${baseColor}`, () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, size, size);

      for (let y = 0; y < size; y += 24) {
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.fillRect(0, y + 18, size, 6);
        for (let x = 0; x < size; x += 24) {
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x + 12, y + 12, 10, 0, Math.PI);
          ctx.stroke();
        }
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(4, 4);
      return tex;
    });
  }

  // لافتة نيون عمودية أو أفقية بنص ياباني واضح
  createNeonSignTexture(text, primaryColor = '#c084fc', bgColor = '#12071f') {
    return this.get(`neon_${text}_${primaryColor}`, () => {
      const w = 128;
      const h = 384;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, w - 16, h - 16);

      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = primaryColor;
      ctx.shadowBlur = 16;
      ctx.font = 'bold 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const chars = text.split('');
      const stepY = (h - 60) / Math.max(1, chars.length);
      chars.forEach((ch, idx) => {
        ctx.fillText(ch, w / 2, 42 + idx * stepY + stepY * 0.35);
      });

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    });
  }
}

// ============================================================================
// 2. العالم الرئيسي لمدينة طوكيو الضخمة والمتفاعلة مع القدرات
// ============================================================================
export class TokyoCityWorld {
  constructor(scene) {
    this.scene = scene;
    this.texFactory = new TokyoTextureFactory();

    // ثوابت التضاريس متوافقة مع npcs.js و index.html
    this.Y_ROAD = 0.0;
    this.Y_SIDEWALK = 0.14;
    this.WATER_LEVEL = -0.18;
    this.RIVER_BED = -0.55;

    // حدود النهر في المنطقة الريفية الجنوبية
    this.RIVER_Z_MIN = 96;
    this.RIVER_Z_MAX = 144;

    // الجسور الخشبية المقوسة فوق النهر
    this.bridges = [
      { x: -85, width: 10.5, zStart: 92, zEnd: 148, peakY: 1.95 },
      { x: 0,   width: 12.0, zStart: 92, zEnd: 148, peakY: 2.15 },
      { x: 85,  width: 10.5, zStart: 92, zEnd: 148, peakY: 1.95 }
    ];

    // الأرصفة الخشبية المؤدية إلى البيوت المبنية فوق الماء
    this.waterDecks = [];

    // مصفوفات التصادم والأبنية القابلة للتدمير
    this.colliders = [];
    this.destructibles = [];
    this.neonSigns = [];
    this.aviationBeacons = [];
    this.dynamicLights = [];
    this.districtLightAnchors = [];

    // جسيمات التدمير والأنقاض وأوراق الساكورا
    this.rubblePieces = [];
    this.smokeParticles = [];
    this.sakuraInstanced = null;
    this.sakuraData = [];

    // تتبع مؤثرات القدرات التي تم رصدها في المشهد لتفعيل التدمير تلقائياً
    this.processedEffectUUIDs = new Set();

    // خامات مشتركة للأضواء والأنقاض
    this.windowEmissiveMaterials = [];
    this.neonEmissiveMaterials = [];
    this.lanternMaterials = [];
    this.streetLampMaterials = [];

    this.sharedRubbleGeo = new THREE.DodecahedronGeometry(0.32, 0);
    this.sharedGlassGeo = new THREE.ConeGeometry(0.18, 0.36, 3);
    this.sharedSmokeGeo = new THREE.SphereGeometry(0.45, 8, 8);

    this.atmosphereMode = 'NIGHT';

    // 1. بناء السماء والإضاءة
    this.setupLightingAndSky();

    // 2. بناء الأرضية، شبكة الشوارع، الأرصفة، والنهر والجسور
    this.buildTerrainRoadsAndRiver();

    // 3. بناء مناطق المدينة الخمس بكل تفاصيلها
    this.buildShibuyaSkyscraperCore();
    this.buildPurpleNeonDistrict();
    this.buildSakuraResidentialDistrict();
    this.buildRuralWaterVillage();
    this.buildNorthernBoulevard();

    // 4. بناء التفاصيل الحضرية (أعمدة إنارة، إشارات مرور، آلات بيع، أشجار، ساكورا)
    this.buildStreetPropsAndFoliage();
    this.buildSakuraPetalSystem();

    // 5. تفعيل الوضع الليلي العصري افتراضياً
    this.setAtmosphereMode('NIGHT');
  }

  getSpawnPoint() {
    return new THREE.Vector3(0, this.Y_SIDEWALK, 16);
  }

  // ==========================================================================
  // نظام الإضاءة والسماء العصري (ليلي طوكيو / غسق / نهار)
  // ==========================================================================
  setupLightingAndSky() {
    this.scene.background = new THREE.Color(0x060814);
    this.scene.fog = new THREE.FogExp2(0x090c1d, 0.0056);

    this.hemiLight = new THREE.HemisphereLight(0x6366f1, 0x1e1b4b, 0.65);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0x818cf8, 1.15);
    this.sunLight.position.set(65, 110, 45);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    // تجمع أضواء ديناميكية (6 مصادر) تتبع أقرب مناطق النيون والفوانيس حول ماكيما
    for (let i = 0; i < 6; i++) {
      const pl = new THREE.PointLight(0xa855f7, 4.5, 34, 1.6);
      pl.position.set(0, 6, 0);
      this.scene.add(pl);
      this.dynamicLights.push(pl);
    }

    // قبة السماء والنجوم البعيدة
    const skyGeo = new THREE.SphereGeometry(205, 32, 20);
    this.skyMat = new THREE.MeshBasicMaterial({
      color: 0x070a19,
      side: THREE.BackSide,
      fog: false
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);
  }

  registerDistrictLight(x, y, z, colorHex, intensity = 5.0, distance = 32) {
    this.districtLightAnchors.push({
      pos: new THREE.Vector3(x, y, z),
      color: new THREE.Color(colorHex),
      intensity,
      distance
    });
  }

  setAtmosphereMode(mode) {
    this.atmosphereMode = mode;

    if (mode === 'NIGHT') {
      this.scene.background.setHex(0x050712);
      this.scene.fog.color.setHex(0x080b1c);
      this.scene.fog.density = 0.0056;
      this.skyMat.color.setHex(0x060918);

      this.hemiLight.color.setHex(0x6366f1);
      this.hemiLight.groundColor.setHex(0x1e1b4b);
      this.hemiLight.intensity = 0.68;

      this.sunLight.color.setHex(0x818cf8);
      this.sunLight.intensity = 0.95;

      this.windowEmissiveMaterials.forEach((m) => { m.emissiveIntensity = 1.35; });
      this.neonEmissiveMaterials.forEach((m) => { m.emissiveIntensity = 1.9; });
      this.lanternMaterials.forEach((m) => { m.emissiveIntensity = 1.8; });
      this.streetLampMaterials.forEach((m) => { m.emissiveIntensity = 1.7; });
    } else if (mode === 'DUSK') {
      this.scene.background.setHex(0x1f1128);
      this.scene.fog.color.setHex(0x281533);
      this.scene.fog.density = 0.0050;
      this.skyMat.color.setHex(0x2a1436);

      this.hemiLight.color.setHex(0xf472b6);
      this.hemiLight.groundColor.setHex(0x31102f);
      this.hemiLight.intensity = 0.85;

      this.sunLight.color.setHex(0xfb923c);
      this.sunLight.intensity = 1.55;

      this.windowEmissiveMaterials.forEach((m) => { m.emissiveIntensity = 0.95; });
      this.neonEmissiveMaterials.forEach((m) => { m.emissiveIntensity = 1.45; });
      this.lanternMaterials.forEach((m) => { m.emissiveIntensity = 1.4; });
      this.streetLampMaterials.forEach((m) => { m.emissiveIntensity = 1.3; });
    } else {
      // DAY
      this.scene.background.setHex(0x7dd3fc);
      this.scene.fog.color.setHex(0xbae6fd);
      this.scene.fog.density = 0.0034;
      this.skyMat.color.setHex(0x60a5fa);

      this.hemiLight.color.setHex(0xe0f2fe);
      this.hemiLight.groundColor.setHex(0x64748b);
      this.hemiLight.intensity = 1.15;

      this.sunLight.color.setHex(0xfffbeb);
      this.sunLight.intensity = 2.1;

      this.windowEmissiveMaterials.forEach((m) => { m.emissiveIntensity = 0.15; });
      this.neonEmissiveMaterials.forEach((m) => { m.emissiveIntensity = 0.55; });
      this.lanternMaterials.forEach((m) => { m.emissiveIntensity = 0.35; });
      this.streetLampMaterials.forEach((m) => { m.emissiveIntensity = 0.2; });
    }
  }

  // ==========================================================================
  // 2. بناء التضاريس، الشوارع، الأرصفة، النهر الريفي، والجسور المقوّسة
  // ==========================================================================
  buildTerrainRoadsAndRiver() {
    // الأرضية الأساسية للأسفلت (380 × 380 متر)
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x161923,
      roughness: 0.78,
      metalness: 0.12
    });
    const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(380, 380), roadMat);
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.receiveShadow = true;
    this.scene.add(baseGround);

    // أرضية عشبية وترابية للمنطقة الريفية الجنوبية (Z > 90)
    const ruralGroundMat = new THREE.MeshStandardMaterial({
      color: 0x1a3322,
      roughness: 0.92
    });
    const ruralGround = new THREE.Mesh(new THREE.PlaneGeometry(360, 96), ruralGroundMat);
    ruralGround.rotation.x = -Math.PI / 2;
    ruralGround.position.set(0, 0.03, 138);
    ruralGround.receiveShadow = true;
    this.scene.add(ruralGround);

    // قاع النهر وسطح الماء المتلألئ (Z: 96 -> 144)
    const riverBed = new THREE.Mesh(
      new THREE.PlaneGeometry(360, this.RIVER_Z_MAX - this.RIVER_Z_MIN),
      new THREE.MeshStandardMaterial({ color: 0x071921, roughness: 0.9 })
    );
    riverBed.rotation.x = -Math.PI / 2;
    riverBed.position.set(0, this.RIVER_BED, (this.RIVER_Z_MIN + this.RIVER_Z_MAX) * 0.5);
    this.scene.add(riverBed);

    this.waterMat = new THREE.MeshStandardMaterial({
      color: 0x0c4a6e,
      emissive: 0x082f49,
      emissiveIntensity: 0.55,
      roughness: 0.14,
      metalness: 0.82,
      transparent: true,
      opacity: 0.86
    });
    this.waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(360, this.RIVER_Z_MAX - this.RIVER_Z_MIN, 32, 8),
      this.waterMat
    );
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.set(0, this.WATER_LEVEL, (this.RIVER_Z_MIN + this.RIVER_Z_MAX) * 0.5);
    this.scene.add(this.waterMesh);

    // بناء الجسور الخشبية المقوسة الثلاثة فوق النهر
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3317, roughness: 0.75 });
    const redRailMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 });

    this.bridges.forEach((b) => {
      const bridgeGroup = new THREE.Group();
      const segs = 24;
      const len = b.zEnd - b.zStart;
      const stepZ = len / segs;

      for (let i = 0; i < segs; i++) {
        const t = (i + 0.5) / segs;
        const z = b.zStart + t * len;
        const archY = this.Y_SIDEWALK + Math.sin(t * Math.PI) * (b.peakY - this.Y_SIDEWALK);

        const plank = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.24, stepZ + 0.08), woodMat);
        plank.position.set(b.x, archY - 0.12, z);
        plank.receiveShadow = true;
        bridgeGroup.add(plank);

        // درابزين ياباني أحمر على جانبي الجسر
        [-1, 1].forEach((side) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 0.18), redRailMat);
          post.position.set(b.x + side * (b.width * 0.47), archY + 0.48, z);
          bridgeGroup.add(post);
        });
      }
      this.scene.add(bridgeGroup);
    });

    // بناء أرصفة المشاة المرتفعة (Y = 0.14) وخطوط العبور البيضاء
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3d, roughness: 0.85 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 });

    // بلوكات الأرصفة الرئيسية بين الشوارع
    const blockRangesX = [
      [-168, -118], [-104, -56], [-42, -11], [11, 42], [56, 104], [118, 168]
    ];
    const blockRangesZ = [
      [-168, -118], [-104, -56], [-42, -11], [11, 42], [56, 88]
    ];

    const swGeos = [];
    blockRangesX.forEach(([x1, x2]) => {
      blockRangesZ.forEach(([z1, z2]) => {
        const bw = x2 - x1;
        const bd = z2 - z1;
        const sw = new THREE.Mesh(new THREE.BoxGeometry(bw, this.Y_SIDEWALK, bd), sidewalkMat);
        sw.position.set((x1 + x2) * 0.5, this.Y_SIDEWALK * 0.5, (z1 + z2) * 0.5);
        sw.receiveShadow = true;
        this.scene.add(sw);
      });
    });

    // ضفة القرية الريفية بعد النهر (Z: 146 -> 174)
    const southBank = new THREE.Mesh(new THREE.BoxGeometry(340, this.Y_SIDEWALK, 28), sidewalkMat);
    southBank.position.set(0, this.Y_SIDEWALK * 0.5, 160);
    southBank.receiveShadow = true;
    this.scene.add(southBank);

    // خطوط المشاة البيضاء في التقاطعات الرئيسية (Shibuya Scramble Style)
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const intersections = [
      [0, 0], [-49, 0], [49, 0], [0, -49], [0, 49], [111, 0], [-111, 0]
    ];
    intersections.forEach(([ix, iz]) => {
      for (let s = -4; s <= 4; s += 2) {
        const st1 = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 4.2), stripeMat);
        st1.rotation.x = -Math.PI / 2;
        st1.position.set(ix + s, 0.02, iz + 9.5);
        this.scene.add(st1);

        const st2 = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 4.2), stripeMat);
        st2.rotation.x = -Math.PI / 2;
        st2.position.set(ix + s, 0.02, iz - 9.5);
        this.scene.add(st2);

        const st3 = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.85), stripeMat);
        st3.rotation.x = -Math.PI / 2;
        st3.position.set(ix + 9.5, 0.02, iz + s);
        this.scene.add(st3);

        const st4 = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.85), stripeMat);
        st4.rotation.x = -Math.PI / 2;
        st4.position.set(ix - 9.5, 0.02, iz + s);
        this.scene.add(st4);
      }
    });
  }

  // ==========================================================================
  // 3. أداة بناء مبنى مفصّل وقابل للتدمير مع أبواب وشبابيك ولافتات نيون
  // ==========================================================================
  createDetailedBuilding(opts) {
    const {
      x, z, width, depth, height,
      style = 'GLASS_TOWER', // 'GLASS_TOWER' | 'CONCRETE_TOWER' | 'NEON_SHOP' | 'JAPANESE_TRAD' | 'JAPANESE_MOD' | 'WATER_HOUSE'
      tintHex = '#1e3a5f',
      accentHex = '#38bdf8',
      neonText = null,
      neonColor = '#a855f7',
      baseY = this.Y_SIDEWALK,
      hp = 260,
      hasStorefront = false,
      shopType = 'NEON',
      doorSide = 'SOUTH' // 'NORTH' | 'SOUTH' | 'EAST' | 'WEST'
    } = opts;

    const bGroup = new THREE.Group();
    bGroup.position.set(x, baseY, z);
    this.scene.add(bGroup);

    let wallTexPair;
    if (style === 'GLASS_TOWER') {
      wallTexPair = this.texFactory.createGlassTowerTextures(tintHex, accentHex);
    } else if (style === 'JAPANESE_TRAD' || style === 'WATER_HOUSE') {
      wallTexPair = this.texFactory.createJapaneseHouseTextures(true);
    } else if (style === 'JAPANESE_MOD') {
      wallTexPair = this.texFactory.createJapaneseHouseTextures(false);
    } else {
      wallTexPair = this.texFactory.createConcreteBuildingTextures(tintHex, '#0f172a');
    }

    // استنساخ الخامة لضبط التكرار حسب أبعاد المبنى
    const mapTex = wallTexPair.map.clone();
    mapTex.needsUpdate = true;
    const emTex = wallTexPair.emissiveMap.clone();
    emTex.needsUpdate = true;

    if (style === 'GLASS_TOWER' || style === 'CONCRETE_TOWER' || style === 'NEON_SHOP') {
      const repX = Math.max(1, Math.round(width / 8));
      const repY = Math.max(1, Math.round(height / 12));
      mapTex.repeat.set(repX, repY);
      emTex.repeat.set(repX, repY);
    }

    const wallMat = new THREE.MeshStandardMaterial({
      map: mapTex,
      emissiveMap: emTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.3,
      roughness: style === 'GLASS_TOWER' ? 0.22 : 0.65,
      metalness: style === 'GLASS_TOWER' ? 0.65 : 0.15
    });
    this.windowEmissiveMaterials.push(wallMat);

    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
    bodyMesh.position.y = height * 0.5;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bGroup.add(bodyMesh);

    const roofGroup = new THREE.Group();
    roofGroup.position.y = height;
    bGroup.add(roofGroup);

    // تفاصيل السقف والمداخل حسب طراز البناية
    if (style === 'JAPANESE_TRAD' || style === 'JAPANESE_MOD' || style === 'WATER_HOUSE') {
      // سقف ياباني مائل بقرميد Kawara وحواف بارزة
      const roofTex = this.texFactory.createRoofTileTexture(style === 'JAPANESE_MOD' ? '#334155' : '#1e293b');
      const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.65 });
      const roofH = style === 'JAPANESE_TRAD' ? 2.1 : 1.5;

      const roofCone = new THREE.Mesh(new THREE.ConeGeometry(Math.max(width, depth) * 0.76, roofH, 4), roofMat);
      roofCone.rotation.y = Math.PI / 4;
      roofCone.position.y = roofH * 0.5 - 0.1;
      roofCone.castShadow = true;
      roofGroup.add(roofCone);

      // عارضة قمة السقف اليابانية (Ridge Beam)
      const ridge = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.72, 0.24, 0.28),
        new THREE.MeshStandardMaterial({ color: 0x0f172a })
      );
      ridge.position.y = roofH - 0.05;
      roofGroup.add(ridge);

      // مصباح مدخل ياباني دافئ فوق الباب
      const doorLampMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.7
      });
      this.lanternMaterials.push(doorLampMat);
      const porchLamp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.28), doorLampMat);
      porchLamp.position.set(0, 2.75, depth * 0.5 + 0.18);
      bGroup.add(porchLamp);

      // عتبة حجرية أمام الباب
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.18, 0.75),
        new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 })
      );
      step.position.set(0, 0.09, depth * 0.5 + 0.36);
      bGroup.add(step);
    } else {
      // حافة سطح عصرية + وحدات تكييف + هوائيات وإشارة طيران حمراء لناطحات السحاب
      const parapet = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.4, 0.65, depth + 0.4),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
      );
      parapet.position.y = 0.32;
      roofGroup.add(parapet);

      if (height >= 28) {
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.22, 8.5, 8),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8 })
        );
        spire.position.y = 4.25;
        roofGroup.add(spire);

        const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), beaconMat);
        beacon.position.y = 8.6;
        roofGroup.add(beacon);
        this.aviationBeacons.push(beaconMat);
      } else {
        const hvac = new THREE.Mesh(
          new THREE.BoxGeometry(width * 0.35, 1.4, depth * 0.35),
          new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 })
        );
        hvac.position.set(width * 0.15, 0.7, -depth * 0.1);
        roofGroup.add(hvac);
      }
    }

    // واجهة محل مفصّلة في الطابق الأرضي (أبواب زجاجية + واجهة عرض + مظلة)
    if (hasStorefront && height >= 6) {
      const shopTex = this.texFactory.createStorefrontTextures(neonColor, shopType);
      const shopMat = new THREE.MeshStandardMaterial({
        map: shopTex.map,
        emissiveMap: shopTex.emissiveMap,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 1.55,
        roughness: 0.3
      });
      this.neonEmissiveMaterials.push(shopMat);

      const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.94, 4.1), shopMat);
      if (doorSide === 'SOUTH') {
        frontFace.position.set(0, 2.08, depth * 0.5 + 0.04);
      } else if (doorSide === 'NORTH') {
        frontFace.position.set(0, 2.08, -depth * 0.5 - 0.04);
        frontFace.rotation.y = Math.PI;
      } else if (doorSide === 'EAST') {
        frontFace.position.set(width * 0.5 + 0.04, 2.08, 0);
        frontFace.rotation.y = Math.PI / 2;
      } else {
        frontFace.position.set(-width * 0.5 - 0.04, 2.08, 0);
        frontFace.rotation.y = -Math.PI / 2;
      }
      bGroup.add(frontFace);

      // مظلة بارزة فوق مدخل المحل
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.92, 0.22, 1.15),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(neonColor), roughness: 0.5 })
      );
      if (doorSide === 'SOUTH') awning.position.set(0, 4.15, depth * 0.5 + 0.55);
      else if (doorSide === 'NORTH') awning.position.set(0, 4.15, -depth * 0.5 - 0.55);
      else if (doorSide === 'EAST') {
        awning.rotation.y = Math.PI / 2;
        awning.position.set(width * 0.5 + 0.55, 4.15, 0);
      } else {
        awning.rotation.y = Math.PI / 2;
        awning.position.set(-width * 0.5 - 0.55, 4.15, 0);
      }
      bGroup.add(awning);
    }

    // لافتة نيون عمودية جانبية مضيئة
    let signMesh = null;
    if (neonText) {
      const signTex = this.texFactory.createNeonSignTexture(neonText, neonColor);
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 1.85,
        roughness: 0.25
      });
      this.neonEmissiveMaterials.push(signMat);

      const signH = Math.min(height * 0.55, 9.5);
      signMesh = new THREE.Mesh(new THREE.BoxGeometry(0.35, signH, 1.45), signMat);
      signMesh.position.set(width * 0.5 + 0.85, Math.min(height * 0.45, 8.5), depth * 0.25);
      bGroup.add(signMesh);
      this.neonSigns.push({ mesh: signMesh, mat: signMat, broken: false, flickerTimer: 0 });
    }

    // تسجيل صندوق التصادم للمبنى
    const collider = {
      minX: x - width * 0.5,
      maxX: x + width * 0.5,
      minZ: z - depth * 0.5,
      maxZ: z + depth * 0.5,
      height: baseY + height
    };
    this.colliders.push(collider);

    // تسجيل المبنى في نظام التدمير التفاعلي
    this.destructibles.push({
      id: this.destructibles.length,
      group: bGroup,
      bodyMesh,
      roofGroup,
      signMesh,
      wallMat,
      x, z, baseY, width, depth, height,
      style,
      hp,
      maxHp: hp,
      damageStage: 0, // 0: سليم، 1: متصدع، 2: متضرر بشدة، 3: منهار
      collider,
      smokeCooldown: 0
    });

    return bGroup;
  }

  // ==========================================================================
  // 4. بناء المناطق الخمس لمدينة طوكيو
  // ==========================================================================

  // المنطقة 1: قلب شيبويا وشينجوكو (ناطحات سحاب شاهقة وشاشات عرض)
  buildShibuyaSkyscraperCore() {
    const towers = [
      // المربع الشمالي الغربي لساحة شيبويا
      { x: -24, z: -24, w: 18, d: 18, h: 68, style: 'GLASS_TOWER', tint: '#172554', acc: '#38bdf8', neon: '渋谷センター', ncol: '#06b6d4', shop: 'LOBBY', door: 'SOUTH', hp: 420 },
      { x: -25, z: 25,  w: 19, d: 17, h: 56, style: 'CONCRETE_TOWER', tint: '#334155', acc: '#ef4444', neon: '公安特異課', ncol: '#ef4444', shop: 'KONBINI', door: 'NORTH', hp: 380 },
      { x: 25,  z: -24, w: 18, d: 19, h: 74, style: 'GLASS_TOWER', tint: '#1e1b4b', acc: '#c084fc', neon: '新宿タワー', ncol: '#a855f7', shop: 'LOBBY', door: 'WEST', hp: 450 },
      { x: 25,  z: 25,  w: 18, d: 18, h: 62, style: 'GLASS_TOWER', tint: '#0f172a', acc: '#facc15', neon: '電脳ビル', ncol: '#eab308', shop: 'NEON', door: 'WEST', hp: 400 },

      // أبراج الحزام الأوسط
      { x: -78, z: -26, w: 20, d: 20, h: 52, style: 'CONCRETE_TOWER', tint: '#475569', acc: '#38bdf8', neon: '東京銀行', ncol: '#0ea5e9', shop: 'LOBBY', door: 'EAST', hp: 360 },
      { x: -78, z: 26,  w: 20, d: 20, h: 46, style: 'GLASS_TOWER', tint: '#1e3a8a', acc: '#f43f5e', neon: 'マキマ本社', ncol: '#ef4444', shop: 'KONBINI', door: 'EAST', hp: 350 },
      { x: -26, z: -78, w: 20, d: 20, h: 64, style: 'GLASS_TOWER', tint: '#0c4a6e', acc: '#22d3ee', neon: '未来都市', ncol: '#06b6d4', shop: 'LOBBY', door: 'SOUTH', hp: 410 },
      { x: 26,  z: -78, w: 20, d: 20, h: 58, style: 'CONCRETE_TOWER', tint: '#27272a', acc: '#a855f7', neon: '帝国ホテル', ncol: '#c084fc', shop: 'LOBBY', door: 'SOUTH', hp: 390 },
      { x: -26, z: 72,  w: 20, d: 18, h: 42, style: 'CONCRETE_TOWER', tint: '#3f3f46', acc: '#f59e0b', neon: '一蘭ラーメン', ncol: '#f97316', shop: 'RAMEN', door: 'NORTH', hp: 320 },
      { x: 26,  z: 72,  w: 20, d: 18, h: 48, style: 'GLASS_TOWER', tint: '#1e293b', acc: '#38bdf8', neon: '東京駅南', ncol: '#38bdf8', shop: 'KONBINI', door: 'NORTH', hp: 340 }
    ];

    towers.forEach((t) => {
      this.createDetailedBuilding({
        x: t.x, z: t.z, width: t.w, depth: t.d, height: t.h,
        style: t.style, tintHex: t.tint, accentHex: t.acc,
        neonText: t.neon, neonColor: t.ncol,
        hasStorefront: true, shopType: t.shop, doorSide: t.door,
        hp: t.hp
      });
    });

    // أضواء منطقة شيبويا (سماوي وقرمزي عصري)
    this.registerDistrictLight(0, 8, 0, 0x38bdf8, 5.5, 42);
    this.registerDistrictLight(-25, 7, 25, 0xef4444, 5.0, 34);
    this.registerDistrictLight(25, 7, -24, 0xa855f7, 5.2, 36);
  }

  // المنطقة 2: حي النيون الليلي البنفسجي (Kabukicho / Akihabara)
  buildPurpleNeonDistrict() {
    const neonBuildings = [
      { x: 74,  z: -32, w: 16, d: 16, h: 32, style: 'CONCRETE_TOWER', tint: '#1e1b2e', neon: '歌舞伎町', ncol: '#a855f7', shop: 'NEON', door: 'WEST' },
      { x: 74,  z: -12, w: 15, d: 14, h: 24, style: 'NEON_SHOP',      tint: '#27272a', neon: 'カラオケ館', ncol: '#ec4899', shop: 'NEON', door: 'WEST' },
      { x: 74,  z: 14,  w: 16, d: 15, h: 28, style: 'CONCRETE_TOWER', tint: '#18181b', neon: '電脳ゲーム', ncol: '#8b5cf6', shop: 'NEON', door: 'WEST' },
      { x: 74,  z: 34,  w: 16, d: 16, h: 36, style: 'GLASS_TOWER',    tint: '#2e1065', neon: 'ナイトクラブ', ncol: '#d946ef', shop: 'NEON', door: 'WEST' },
      { x: 96,  z: -24, w: 14, d: 18, h: 26, style: 'NEON_SHOP',      tint: '#1f2937', neon: '居酒屋夢', ncol: '#c084fc', shop: 'RAMEN', door: 'EAST' },
      { x: 96,  z: 24,  w: 14, d: 18, h: 30, style: 'CONCRETE_TOWER', tint: '#1e1b4b', neon: '秋葉原館', ncol: '#a855f7', shop: 'NEON', door: 'EAST' },
      { x: 132, z: -26, w: 18, d: 18, h: 42, style: 'GLASS_TOWER',    tint: '#3b0764', neon: '紫電ビル', ncol: '#c084fc', shop: 'NEON', door: 'WEST' },
      { x: 132, z: 26,  w: 18, d: 18, h: 38, style: 'CONCRETE_TOWER', tint: '#18181b', neon: 'ネオン街', ncol: '#ec4899', shop: 'KONBINI', door: 'WEST' },
      { x: 78,  z: 72,  w: 18, d: 16, h: 26, style: 'NEON_SHOP',      tint: '#1e1b2e', neon: 'ラーメン王', ncol: '#a855f7', shop: 'RAMEN', door: 'NORTH' },
      { x: 134, z: 72,  w: 18, d: 16, h: 32, style: 'CONCRETE_TOWER', tint: '#27272a', neon: 'サイバー館', ncol: '#8b5cf6', shop: 'NEON', door: 'NORTH' }
    ];

    neonBuildings.forEach((b) => {
      this.createDetailedBuilding({
        x: b.x, z: b.z, width: b.w, depth: b.d, height: b.h,
        style: b.style, tintHex: b.tint, accentHex: b.ncol,
        neonText: b.neon, neonColor: b.ncol,
        hasStorefront: true, shopType: b.shop, doorSide: b.door,
        hp: 240
      });
    });

    // أضواء بنفسجية ووردية غامرة في شارع النيون
    this.registerDistrictLight(74, 6, 0, 0xa855f7, 6.8, 38);
    this.registerDistrictLight(110, 6, -15, 0xd946ef, 6.2, 36);
    this.registerDistrictLight(110, 6, 22, 0x8b5cf6, 6.2, 36);
    this.registerDistrictLight(132, 6, 0, 0xec4899, 5.8, 34);
  }

  // المنطقة 3: الحي السكني الياباني مع أشجار الساكورا المتساقطة
  buildSakuraResidentialDistrict() {
    const houses = [
      { x: -132, z: -32, w: 10.5, d: 9.5,  h: 6.8, trad: true },
      { x: -152, z: -32, w: 10.0, d: 9.0,  h: 6.5, trad: false },
      { x: -132, z: -16, w: 10.5, d: 9.5,  h: 6.8, trad: false },
      { x: -152, z: -16, w: 11.0, d: 9.5,  h: 7.0, trad: true },
      { x: -132, z: 18,  w: 11.0, d: 9.5,  h: 7.0, trad: true },
      { x: -152, z: 18,  w: 10.0, d: 9.0,  h: 6.4, trad: false },
      { x: -132, z: 34,  w: 10.5, d: 9.5,  h: 6.8, trad: false },
      { x: -152, z: 34,  w: 11.0, d: 10.0, h: 7.2, trad: true },
      { x: -80,  z: 70,  w: 11.5, d: 9.5,  h: 7.0, trad: true },
      { x: -135, z: 70,  w: 11.5, d: 10.0, h: 7.2, trad: true },
      { x: -154, z: 70,  w: 10.5, d: 9.0,  h: 6.5, trad: false }
    ];

    houses.forEach((h) => {
      this.createDetailedBuilding({
        x: h.x, z: h.z, width: h.w, depth: h.d, height: h.h,
        style: h.trad ? 'JAPANESE_TRAD' : 'JAPANESE_MOD',
        hp: 150
      });
    });

    // إضاءة وردية ساكورا + كهرمانية دافئة للحي السكني
    this.registerDistrictLight(-140, 5, -24, 0xf472b6, 5.2, 36);
    this.registerDistrictLight(-140, 5, 26, 0xfbbf24, 5.0, 36);
    this.registerDistrictLight(-110, 5, 70, 0xf472b6, 4.8, 34);
  }

  // المنطقة 4: المنطقة الريفية الجنوبية مع بيوت مبنية فوق الماء وأشجار كثيفة
  buildRuralWaterVillage() {
    const stiltMat = new THREE.MeshStandardMaterial({ color: 0x3e2210, roughness: 0.85 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1e, roughness: 0.78 });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf97316,
      emissiveIntensity: 1.85
    });
    this.lanternMaterials.push(lanternMat);

    // 7 بيوت يابانية مبنية على ركائز خشبية مباشرة فوق مياه النهر!
    const waterHouses = [
      { x: -128, z: 118, w: 10.5, d: 9.5, h: 6.2 },
      { x: -52,  z: 120, w: 11.0, d: 9.5, h: 6.4 },
      { x: -26,  z: 116, w: 10.0, d: 9.0, h: 6.0 },
      { x: 28,   z: 118, w: 11.0, d: 9.5, h: 6.4 },
      { x: 54,   z: 122, w: 10.0, d: 9.0, h: 6.0 },
      { x: 118,  z: 118, w: 11.0, d: 9.5, h: 6.4 },
      { x: 144,  z: 120, w: 10.0, d: 9.0, h: 6.0 }
    ];

    const deckY = 0.65;

    waterHouses.forEach((wh) => {
      // منصة خشبية فوق الماء
      const platform = new THREE.Mesh(new THREE.BoxGeometry(wh.w + 3.2, 0.24, wh.d + 3.6), deckMat);
      platform.position.set(wh.x, deckY - 0.12, wh.z);
      platform.receiveShadow = true;
      this.scene.add(platform);

      // ركائز خشبية مغروسة في قاع النهر
      [-1, 0, 1].forEach((ix) => {
        [-1, 1].forEach((iz) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.4, 8), stiltMat);
          post.position.set(wh.x + ix * (wh.w * 0.45), 0.0, wh.z + iz * (wh.d * 0.45));
          this.scene.add(post);
        });
      });

      // ممر خشبي يربط البيت بالضفة الشمالية للنهر (Z = 92 -> wh.z)
      const walkwayLen = Math.abs(wh.z - 92);
      const walkway = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, walkwayLen), deckMat);
      walkway.position.set(wh.x, deckY - 0.12, 92 + walkwayLen * 0.5);
      walkway.receiveShadow = true;
      this.scene.add(walkway);

      // تسجيل المنصة والممر كأرضية قابلة للمشي فوق الماء
      this.waterDecks.push({
        minX: wh.x - (wh.w + 3.2) * 0.5,
        maxX: wh.x + (wh.w + 3.2) * 0.5,
        minZ: wh.z - (wh.d + 3.6) * 0.5,
        maxZ: wh.z + (wh.d + 3.6) * 0.5,
        y: deckY
      });
      this.waterDecks.push({
        minX: wh.x - 1.35,
        maxX: wh.x + 1.35,
        minZ: 91,
        maxZ: wh.z,
        y: deckY
      });

      // بناء البيت نفسه فوق المنصة المائية
      this.createDetailedBuilding({
        x: wh.x, z: wh.z, width: wh.w, depth: wh.d, height: wh.h,
        style: 'WATER_HOUSE',
        baseY: deckY,
        hp: 140
      });

      // فوانيس معلقة على زوايا الرصيف المائي تنعكس على الماء
      [-1, 1].forEach((side) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), stiltMat);
        pole.position.set(wh.x + side * (wh.w * 0.5 + 1.1), deckY + 1.1, wh.z - wh.d * 0.5 - 1.2);
        this.scene.add(pole);

        const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.42, 10), lanternMat);
        lantern.position.set(wh.x + side * (wh.w * 0.5 + 1.1), deckY + 2.0, wh.z - wh.d * 0.5 - 1.2);
        this.scene.add(lantern);
      });
    });

    // بيوت ريفية على الضفة الجنوبية بعد الجسور (Z = 158)
    [-110, -45, 0, 45, 110].forEach((rx, idx) => {
      this.createDetailedBuilding({
        x: rx, z: 158, width: 11.5, depth: 9.5, height: 6.8,
        style: idx % 2 === 0 ? 'JAPANESE_TRAD' : 'JAPANESE_MOD',
        hp: 150
      });
    });

    // أضواء كهرمانية دافئة فوق بيوت الماء والقرية الريفية
    this.registerDistrictLight(-40, 4.5, 118, 0xf97316, 5.8, 38);
    this.registerDistrictLight(40, 4.5, 118, 0xfbbf24, 5.8, 38);
    this.registerDistrictLight(128, 4.5, 118, 0xf97316, 5.5, 36);
    this.registerDistrictLight(-128, 4.5, 118, 0xfbbf24, 5.5, 36);
  }

  // المنطقة 5: الجادة الشمالية والأبراج الحديثة
  buildNorthernBoulevard() {
    const northBuildings = [
      { x: -135, z: -82,  w: 18, d: 18, h: 38, style: 'CONCRETE_TOWER', tint: '#334155', neon: '北新宿駅', ncol: '#38bdf8', shop: 'KONBINI', door: 'SOUTH' },
      { x: -80,  z: -82,  w: 18, d: 18, h: 46, style: 'GLASS_TOWER',    tint: '#1e3a8a', neon: '青空タワー', ncol: '#06b6d4', shop: 'LOBBY', door: 'SOUTH' },
      { x: 80,   z: -82,  w: 18, d: 18, h: 44, style: 'GLASS_TOWER',    tint: '#311042', neon: '紫陽花館', ncol: '#c084fc', shop: 'NEON', door: 'SOUTH' },
      { x: 135,  z: -82,  w: 18, d: 18, h: 36, style: 'CONCRETE_TOWER', tint: '#1f2937', neon: '東京ドーム', ncol: '#a855f7', shop: 'RAMEN', door: 'SOUTH' },
      { x: -135, z: -138, w: 20, d: 20, h: 52, style: 'GLASS_TOWER',    tint: '#0f172a', neon: '北部本社', ncol: '#38bdf8', shop: 'LOBBY', door: 'SOUTH' },
      { x: -80,  z: -138, w: 18, d: 18, h: 40, style: 'CONCRETE_TOWER', tint: '#3f3f46', neon: '桜公園前', ncol: '#f472b6', shop: 'KONBINI', door: 'SOUTH' },
      { x: 0,    z: -142, w: 26, d: 20, h: 78, style: 'GLASS_TOWER',    tint: '#172554', neon: '東京スカイ', ncol: '#ef4444', shop: 'LOBBY', door: 'SOUTH' },
      { x: 80,   z: -138, w: 18, d: 18, h: 42, style: 'CONCRETE_TOWER', tint: '#1e1b4b', neon: '夜空ビル', ncol: '#a855f7', shop: 'NEON', door: 'SOUTH' },
      { x: 135,  z: -138, w: 20, d: 20, h: 50, style: 'GLASS_TOWER',    tint: '#2e1065', neon: '銀河タワー', ncol: '#d946ef', shop: 'LOBBY', door: 'SOUTH' }
    ];

    northBuildings.forEach((b) => {
      this.createDetailedBuilding({
        x: b.x, z: b.z, width: b.w, depth: b.d, height: b.h,
        style: b.style, tintHex: b.tint, accentHex: b.ncol,
        neonText: b.neon, neonColor: b.ncol,
        hasStorefront: true, shopType: b.shop, doorSide: b.door,
        hp: 360
      });
    });

    this.registerDistrictLight(0, 8, -118, 0xef4444, 5.5, 42);
  }

  // ==========================================================================
  // 5. تفاصيل الشوارع والأشجار (أشجار ساكورا، أشجار ريفية، أعمدة إنارة، آلات بيع)
  // ==========================================================================
  buildStreetPropsAndFoliage() {
    // 1) أشجار الساكورا الوردية في الحي السكني والمنتزه الشمالي
    const sakuraPositions = [
      [-118, -38], [-118, -12], [-118, 14], [-118, 38], [-118, 62],
      [-142, -40], [-142, -4],  [-142, 26], [-142, 54],
      [-162, -25], [-162, 8],   [-162, 42], [-96, 60], [-66, 62],
      [-55, -112], [-35, -112], [35, -112], [55, -112]
    ];

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3e2214, roughness: 0.9 });
    const sakuraPinkMat = new THREE.MeshStandardMaterial({
      color: 0xf9a8d4,
      emissive: 0x9d174d,
      emissiveIntensity: 0.25,
      roughness: 0.75
    });
    const sakuraLightMat = new THREE.MeshStandardMaterial({
      color: 0xfce7f3,
      emissive: 0xdb2777,
      emissiveIntensity: 0.22,
      roughness: 0.72
    });

    sakuraPositions.forEach(([tx, tz], idx) => {
      const tree = new THREE.Group();
      tree.position.set(tx, this.Y_SIDEWALK, tz);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 3.6, 8), trunkMat);
      trunk.position.y = 1.8;
      trunk.castShadow = true;
      tree.add(trunk);

      // تاج زهور الساكورا الكثيف
      const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.3, 1), sakuraPinkMat);
      crown1.position.set(0, 4.3, 0);
      tree.add(crown1);

      const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 1), sakuraLightMat);
      crown2.position.set(1.2, 3.8, 0.8);
      tree.add(crown2);

      const crown3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 1), idx % 2 === 0 ? sakuraPinkMat : sakuraLightMat);
      crown3.position.set(-1.1, 3.9, -0.7);
      tree.add(crown3);

      this.scene.add(tree);
    });

    // 2) أشجار المنطقة الريفية وضفاف النهر (أخضر زمردي وخريف ياباني)
    const ruralTreePositions = [
      [-148, 88], [-112, 88], [-72, 88], [-38, 88], [38, 88], [72, 88], [112, 88], [148, 88],
      [-148, 152], [-128, 165], [-92, 152], [-66, 164], [-24, 152], [24, 152],
      [66, 164], [92, 152], [128, 165], [148, 152]
    ];

    const pineMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
    const mapleMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.8 });

    ruralTreePositions.forEach(([rx, rz], idx) => {
      const tree = new THREE.Group();
      tree.position.set(rx, this.Y_SIDEWALK, rz);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 4.2, 8), trunkMat);
      trunk.position.y = 2.1;
      tree.add(trunk);

      const leafMat = idx % 4 === 0 ? mapleMat : pineMat;
      const foliage1 = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.5, 9), leafMat);
      foliage1.position.y = 5.0;
      tree.add(foliage1);

      const foliage2 = new THREE.Mesh(new THREE.ConeGeometry(1.8, 3.6, 9), leafMat);
      foliage2.position.y = 6.8;
      tree.add(foliage2);

      this.scene.add(tree);
    });

    // 3) أعمدة الإنارة الحديثة على طول الجادات الرئيسية
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfde047,
      emissiveIntensity: 1.7
    });
    this.streetLampMaterials.push(bulbMat);

    const lampCoords = [];
    for (let c = -140; c <= 140; c += 28) {
      if (Math.abs(c) < 10) continue;
      lampCoords.push([c, -10.5], [c, 10.5], [-10.5, c], [10.5, c]);
    }

    lampCoords.forEach(([lx, lz]) => {
      if (lz > 92 && lz < 146) return;
      const lamp = new THREE.Group();
      lamp.position.set(lx, this.Y_SIDEWALK, lz);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.4, 8), poleMat);
      pole.position.y = 2.7;
      lamp.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), poleMat);
      arm.position.set(0.45, 5.35, 0);
      lamp.add(arm);

      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.24), bulbMat);
      bulb.position.set(0.85, 5.28, 0);
      lamp.add(bulb);

      this.scene.add(lamp);
    });

    // 4) آلات البيع اليابانية المضيئة (Vending Machines)
    const vmSpots = [
      [-13, -15], [13, -15], [-13, 15], [13, 15],
      [64, -8], [64, 18], [-64, -12], [-124, 12]
    ];
    const vmBlueMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.45
    });
    this.neonEmissiveMaterials.push(vmBlueMat);

    vmSpots.forEach(([vx, vz], idx) => {
      const vm = new THREE.Group();
      vm.position.set(vx, this.Y_SIDEWALK, vz);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 2.05, 0.85),
        new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? 0xdc2626 : 0xf8fafc, roughness: 0.4 })
      );
      body.position.y = 1.025;
      vm.add(body);

      const frontGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 1.35), vmBlueMat);
      frontGlow.position.set(0, 1.2, 0.435);
      vm.add(frontGlow);

      this.scene.add(vm);
    });
  }

  // ==========================================================================
  // 6. نظام بتلات الساكورا المتساقطة باستمرار في الحي السكني
  // ==========================================================================
  buildSakuraPetalSystem() {
    const count = 240;
    const petalGeo = new THREE.PlaneGeometry(0.16, 0.11);
    const petalMat = new THREE.MeshBasicMaterial({
      color: 0xfbcfe8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9
    });

    this.sakuraInstanced = new THREE.InstancedMesh(petalGeo, petalMat, count);
    this.sakuraInstanced.frustumCulled = false;
    this.scene.add(this.sakuraInstanced);

    for (let i = 0; i < count; i++) {
      this.sakuraData.push({
        x: -165 + Math.random() * 105,
        y: 0.5 + Math.random() * 11,
        z: -55 + Math.random() * 135,
        fallSpeed: 0.65 + Math.random() * 0.75,
        driftPhase: Math.random() * Math.PI * 2,
        rotX: Math.random() * Math.PI,
        rotY: Math.random() * Math.PI,
        rotZ: Math.random() * Math.PI
      });
    }
  }

  // ==========================================================================
  // 7. ارتفاع الأرضية والتصادمات (متوافق مع الجسور وبيوت الماء والمباني)
  // ==========================================================================
  getGroundHeightAt(x, z) {
    // 1. فحص الجسور الخشبية المقوّسة فوق النهر
    for (const b of this.bridges) {
      if (Math.abs(x - b.x) <= b.width * 0.5 && z >= b.zStart && z <= b.zEnd) {
        const t = (z - b.zStart) / (b.zEnd - b.zStart);
        return this.Y_SIDEWALK + Math.sin(t * Math.PI) * (b.peakY - this.Y_SIDEWALK);
      }
    }

    // 2. فحص الأرصفة الخشبية لبيوت الماء
    for (const deck of this.waterDecks) {
      if (x >= deck.minX && x <= deck.maxX && z >= deck.minZ && z <= deck.maxZ) {
        return deck.y;
      }
    }

    // 3. منطقة النهر الريفي
    if (z >= this.RIVER_Z_MIN && z <= this.RIVER_Z_MAX) {
      return this.RIVER_BED;
    }

    // 4. الشوارع الرئيسية مقابل الأرصفة
    const onMainAveX = Math.abs(x) < 10.5 || (Math.abs(x + 49) < 6.8) || (Math.abs(x - 49) < 6.8) ||
                       (Math.abs(x + 111) < 6.8) || (Math.abs(x - 111) < 6.8);
    const onMainAveZ = Math.abs(z) < 10.5 || (Math.abs(z + 49) < 6.8) || (Math.abs(z - 49) < 6.8) ||
                       (Math.abs(z + 111) < 6.8);

    if (onMainAveX || onMainAveZ) {
      return this.Y_ROAD;
    }

    return this.Y_SIDEWALK;
  }

  resolveCircleCollision(pos, radius = 0.45) {
    // حدود المدينة الضخمة (-172 إلى +172)
    pos.x = THREE.MathUtils.clamp(pos.x, -172, 172);
    pos.z = THREE.MathUtils.clamp(pos.z, -172, 172);

    for (let i = 0; i < this.colliders.length; i++) {
      const box = this.colliders[i];
      // السماح بالوقوف فوق سطح البناية إذا كان اللاعب أعلى منها
      if (pos.y >= box.height - 0.15) continue;

      const closestX = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // إخراج من أقرب حافة في حال التداخل
          const leftPen = Math.abs(pos.x - box.minX);
          const rightPen = Math.abs(box.maxX - pos.x);
          const topPen = Math.abs(pos.z - box.minZ);
          const botPen = Math.abs(box.maxZ - pos.z);
          const minPen = Math.min(leftPen, rightPen, topPen, botPen);
          if (minPen === leftPen) pos.x = box.minX - radius;
          else if (minPen === rightPen) pos.x = box.maxX + radius;
          else if (minPen === topPen) pos.z = box.minZ - radius;
          else pos.z = box.maxZ + radius;
        }
      }
    }
  }

  // ==========================================================================
  // 8. نظام التدمير التفاعلي للبنايات عند إطلاق قدرات ماكيما!
  // ==========================================================================
  detectAbilitiesAndTriggerDestruction() {
    for (let i = this.scene.children.length - 1; i >= 0; i--) {
      const obj = this.scene.children[i];
      if (!obj || this.processedEffectUUIDs.has(obj.uuid)) continue;

      // رصد شعاع (بانغ!) أو دائرة (السحق السماوي) أو موجة السلاسل
      if (obj.isGroup && obj.children && obj.children.length >= 3) {
        // التحقق مما إذا كانت مجموعة شعاع بانغ! (تحتوي على CylinderGeometry بطول > 20)
        const hasLongBeam = obj.children.some(
          (ch) => ch.geometry && ch.geometry.type === 'CylinderGeometry' &&
                  ch.geometry.parameters && ch.geometry.parameters.height >= 24
        );
        if (hasLongBeam) {
          this.processedEffectUUIDs.add(obj.uuid);
          const dir = new THREE.Vector3(Math.sin(obj.rotation.y), 0, Math.cos(obj.rotation.y));
          const start = obj.position.clone().addScaledVector(dir, -18);
          this.applyBeamDestruction(start, dir, 38, 175);
          continue;
        }

        // التحقق مما إذا كانت دائرة السحق السماوي (تحتوي على TorusGeometry بنصف قطر > 12)
        const hasCrushHalo = obj.children.some(
          (ch) => ch.geometry && ch.geometry.type === 'TorusGeometry' &&
                  ch.geometry.parameters && ch.geometry.parameters.radius >= 12
        );
        if (hasCrushHalo) {
          this.processedEffectUUIDs.add(obj.uuid);
          this.applyAreaDestruction(obj.position, 24, 230);
          continue;
        }
      }
    }

    // تنظيف الـ Set إذا كبر حجمه
    if (this.processedEffectUUIDs.size > 120) {
      this.processedEffectUUIDs.clear();
    }
  }

  applyBeamDestruction(startPos, dirVec, length, damage) {
    for (const b of this.destructibles) {
      const toB = new THREE.Vector3(b.x - startPos.x, 0, b.z - startPos.z);
      const along = toB.dot(dirVec);
      const halfSpan = Math.max(b.width, b.depth) * 0.62;
      if (along >= -halfSpan && along <= length + halfSpan) {
        const perp = Math.sqrt(Math.max(0, toB.lengthSq() - along * along));
        if (perp <= halfSpan + 3.2) {
          const hitPoint = startPos.clone().addScaledVector(dirVec, THREE.MathUtils.clamp(along, 0, length));
          hitPoint.y = b.baseY + Math.min(b.height * 0.45, 4.5);
          this.damageBuilding(b, damage, hitPoint, dirVec);
        }
      }
    }
  }

  applyAreaDestruction(centerPos, radius, damage) {
    for (const b of this.destructibles) {
      const dx = b.x - centerPos.x;
      const dz = b.z - centerPos.z;
      const dist = Math.hypot(dx, dz) - Math.max(b.width, b.depth) * 0.45;
      if (dist <= radius) {
        const dir = new THREE.Vector3(dx, 0, dz).normalize();
        const hitPoint = new THREE.Vector3(b.x, b.baseY + Math.min(b.height * 0.4, 3.8), b.z);
        this.damageBuilding(b, damage, hitPoint, dir);
      }
    }
  }

  damageBuilding(b, damage, impactPos, pushDir = new THREE.Vector3(0, 0, 1)) {
    if (!b || b.damageStage >= 3) return;

    b.hp = Math.max(0, b.hp - damage);
    const hpRatio = b.hp / b.maxHp;

    // تطاير زجاج النوافذ المحطمة وأنقاض الخرسانة/الخشب عند كل إصابة
    this.spawnBuildingDebris(impactPos, b.style, 18);

    // إضافة أثر احتراق وتصدع على جدار المبنى
    this.spawnScorchCrater(b, impactPos);

    // تعطيل لافتة النيون القريبة وجعلها تومض بشرارات كهربائية
    if (b.signMesh) {
      const signEntry = this.neonSigns.find((s) => s.mesh === b.signMesh);
      if (signEntry && !signEntry.broken) {
        signEntry.broken = true;
        signEntry.flickerTimer = 4.5;
        b.signMesh.rotation.z = (Math.random() - 0.5) * 0.45;
        b.signMesh.rotation.x = 0.22;
      }
    }

    // الانتقال بين مراحل التدمير
    if (b.hp <= 0 && b.damageStage < 3) {
      // المرحلة 3: انهيار كامل للهيكل!
      b.damageStage = 3;
      b.wallMat.color.setHex(0x3f3f46);
      b.wallMat.emissiveIntensity = 0.08; // انطفاء معظم أضواء المبنى المنهار

      if (b.style === 'JAPANESE_TRAD' || b.style === 'JAPANESE_MOD' || b.style === 'WATER_HOUSE') {
        // انهيار البيت الياباني أو بيت الماء إلى أنقاض خشبية محطمة
        b.bodyMesh.scale.y = 0.34;
        b.bodyMesh.position.y = b.height * 0.17;
        b.roofGroup.position.y = b.height * 0.32;
        b.roofGroup.rotation.z = (Math.random() > 0.5 ? 1 : -1) * 0.28;
        b.roofGroup.rotation.x = 0.18;
        b.collider.height = b.baseY + b.height * 0.36;
      } else {
        // انهيار الطوابق السفلية لناطحة السحاب وميلانها مع كومة أنقاض
        b.bodyMesh.scale.y = 0.62;
        b.bodyMesh.position.y = b.height * 0.31;
        b.roofGroup.position.y = b.height * 0.62;
        b.group.rotation.z = (Math.random() > 0.5 ? 1 : -1) * 0.065;
        b.collider.height = b.baseY + b.height * 0.62;
      }

      this.spawnBuildingDebris(impactPos, b.style, 34);
    } else if (hpRatio <= 0.45 && b.damageStage < 2) {
      // المرحلة 2: تضرر شديد وتعتيم نصف الأنوار
      b.damageStage = 2;
      b.wallMat.color.setHex(0x64748b);
      b.wallMat.emissiveIntensity = 0.45;
      b.roofGroup.rotation.z = (Math.random() - 0.5) * 0.08;
    } else if (hpRatio <= 0.8 && b.damageStage < 1) {
      // المرحلة 1: تصدع أولي وتكسر زجاج
      b.damageStage = 1;
      b.wallMat.color.setHex(0x94a3b8);
    }
  }

  spawnScorchCrater(b, impactPos) {
    const craterGeo = new THREE.CircleGeometry(1.4 + Math.random() * 1.1, 14);
    const craterMat = new THREE.MeshBasicMaterial({
      color: 0x09090b,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });
    const crater = new THREE.Mesh(craterGeo, craterMat);

    // تثبيت أثر الانفجار على أقرب واجهة للمبنى
    const localX = THREE.MathUtils.clamp(impactPos.x - b.x, -b.width * 0.45, b.width * 0.45);
    const localY = THREE.MathUtils.clamp(impactPos.y - b.baseY, 1.2, Math.max(2.0, b.height - 1.2));
    const localZ = THREE.MathUtils.clamp(impactPos.z - b.z, -b.depth * 0.45, b.depth * 0.45);

    if (Math.abs(impactPos.z - b.z) >= Math.abs(impactPos.x - b.x)) {
      const side = impactPos.z >= b.z ? 1 : -1;
      crater.position.set(localX, localY, side * (b.depth * 0.5 + 0.06));
      if (side < 0) crater.rotation.y = Math.PI;
    } else {
      const side = impactPos.x >= b.x ? 1 : -1;
      crater.position.set(side * (b.width * 0.5 + 0.06), localY, localZ);
      crater.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    }

    b.group.add(crater);
  }

  spawnBuildingDebris(pos, style, count = 18) {
    const isWood = style === 'JAPANESE_TRAD' || style === 'JAPANESE_MOD' || style === 'WATER_HOUSE';
    for (let i = 0; i < count; i++) {
      const isGlass = !isWood && i % 2 === 0;
      const mat = new THREE.MeshStandardMaterial({
        color: isGlass ? 0xbae6fd : (isWood ? 0x5c3317 : 0x334155),
        emissive: isGlass ? 0x38bdf8 : 0x000000,
        emissiveIntensity: isGlass ? 0.4 : 0,
        roughness: isGlass ? 0.1 : 0.85,
        transparent: isGlass,
        opacity: isGlass ? 0.82 : 1.0
      });

      const mesh = new THREE.Mesh(isGlass ? this.sharedGlassGeo : this.sharedRubbleGeo, mat);
      mesh.position.copy(pos).add(new THREE.Vector3(
        (Math.random() - 0.5) * 4.5,
        (Math.random() - 0.2) * 3.0,
        (Math.random() - 0.5) * 4.5
      ));
      mesh.scale.setScalar(0.6 + Math.random() * 1.4);
      this.scene.add(mesh);

      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 8.5;
      this.rubblePieces.push({
        mesh,
        mat,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 4.0 + Math.random() * 7.5, Math.sin(ang) * spd),
        rotVel: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9),
        life: 3.5 + Math.random() * 2.5
      });
    }
  }

  spawnBuildingSmoke(pos) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x18181b,
      transparent: true,
      opacity: 0.55
    });
    const mesh = new THREE.Mesh(this.sharedSmokeGeo, mat);
    mesh.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 2.5, 0, (Math.random() - 0.5) * 2.5));
    mesh.scale.setScalar(0.8 + Math.random() * 0.9);
    this.scene.add(mesh);

    this.smokeParticles.push({
      mesh,
      mat,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.2, 2.4 + Math.random() * 1.8, (Math.random() - 0.5) * 1.2),
      life: 1.6,
      maxLife: 1.6
    });
  }

  // ==========================================================================
  // 9. حلقة التحديث لكل إطار (الساكورا، أضواء المناطق، الماء، الأنقاض، الدخان)
  // ==========================================================================
  update(dt, playerPos) {
    const now = performance.now() * 0.001;

    // 1. رصد قدرات ماكيما وتطبيق التدمير التفاعلي على البنايات
    this.detectAbilitiesAndTriggerDestruction();

    // 2. تحديث الأضواء الديناميكية الملونة لتتبع أقرب 6 مناطق حول ماكيما
    if (playerPos && this.districtLightAnchors.length > 0) {
      const sorted = this.districtLightAnchors
        .map((a) => ({ a, dSq: a.pos.distanceToSquared(playerPos) }))
        .sort((x, y) => x.dSq - y.dSq);

      const mult = this.atmosphereMode === 'NIGHT' ? 1.0 : (this.atmosphereMode === 'DUSK' ? 0.65 : 0.15);
      for (let i = 0; i < this.dynamicLights.length; i++) {
        const pl = this.dynamicLights[i];
        const entry = sorted[i % sorted.length].a;
        pl.position.lerp(entry.pos, 0.25);
        pl.color.copy(entry.color);
        pl.intensity = entry.intensity * mult;
        pl.distance = entry.distance;
      }
    }

    // 3. تموج انعكاس الماء في النهر الريفي
    if (this.waterMat) {
      this.waterMat.emissiveIntensity = (this.atmosphereMode === 'NIGHT' ? 0.58 : 0.25) + Math.sin(now * 2.4) * 0.12;
    }

    // 4. وميض أضواء الطيران فوق ناطحات السحاب
    const beaconPulse = Math.sin(now * 4.5) > 0 ? 1.0 : 0.15;
    for (let i = 0; i < this.aviationBeacons.length; i++) {
      this.aviationBeacons[i].color.setRGB(beaconPulse, 0.1, 0.1);
    }

    // 5. وميض لافتات النيون المتضررة
    for (let i = 0; i < this.neonSigns.length; i++) {
      const s = this.neonSigns[i];
      if (s.broken && s.flickerTimer > 0) {
        s.flickerTimer -= dt;
        s.mat.emissiveIntensity = Math.random() > 0.45 ? 1.9 : 0.05;
      }
    }

    // 6. تصاعد الدخان من المباني المدمرة
    for (let i = 0; i < this.destructibles.length; i++) {
      const b = this.destructibles[i];
      if (b.damageStage >= 2) {
        b.smokeCooldown -= dt;
        if (b.smokeCooldown <= 0) {
          b.smokeCooldown = b.damageStage === 3 ? 0.38 : 0.75;
          if (!playerPos || Math.hypot(b.x - playerPos.x, b.z - playerPos.z) < 95) {
            this.spawnBuildingSmoke(new THREE.Vector3(b.x, b.baseY + b.height * 0.45, b.z));
          }
        }
      }
    }

    // 7. تحديث تساقط بتلات الساكورا في الحي السكني
    if (this.sakuraInstanced) {
      const dummy = new THREE.Object3D();
      for (let i = 0; i < this.sakuraData.length; i++) {
        const p = this.sakuraData[i];
        p.y -= p.fallSpeed * dt;
        p.x += Math.sin(now * 1.4 + p.driftPhase) * 0.55 * dt;
        p.z += Math.cos(now * 1.1 + p.driftPhase) * 0.45 * dt;
        p.rotX += 1.8 * dt;
        p.rotY += 2.2 * dt;

        if (p.y < 0.16) {
          p.y = 9.5 + Math.random() * 3.0;
          p.x = -165 + Math.random() * 105;
          p.z = -55 + Math.random() * 135;
        }

        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rotX, p.rotY, p.rotZ);
        dummy.updateMatrix();
        this.sakuraInstanced.setMatrixAt(i, dummy.matrix);
      }
      this.sakuraInstanced.instanceMatrix.needsUpdate = true;
    }

    // 8. تحديث فيزياء الأنقاض والزجاج المتطاير
    for (let i = this.rubblePieces.length - 1; i >= 0; i--) {
      const r = this.rubblePieces[i];
      r.life -= dt;
      r.vel.y -= 20 * dt;
      r.mesh.position.addScaledVector(r.vel, dt);
      r.mesh.rotation.x += r.rotVel.x * dt;
      r.mesh.rotation.y += r.rotVel.y * dt;

      const floorY = this.getGroundHeightAt(r.mesh.position.x, r.mesh.position.z) + 0.14;
      if (r.mesh.position.y < floorY) {
        r.mesh.position.y = floorY;
        r.vel.y *= -0.28;
        r.vel.x *= 0.65;
        r.vel.z *= 0.65;
      }

      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mat.dispose();
        this.rubblePieces.splice(i, 1);
      }
    }

    // 9. تحديث سحب الدخان المتصاعدة
    for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
      const sm = this.smokeParticles[i];
      sm.life -= dt;
      sm.mesh.position.addScaledVector(sm.vel, dt);
      const t = 1 - sm.life / sm.maxLife;
      sm.mesh.scale.setScalar(1 + t * 2.2);
      sm.mat.opacity = Math.max(0, (1 - t) * 0.52);

      if (sm.life <= 0) {
        this.scene.remove(sm.mesh);
        sm.mat.dispose();
        this.smokeParticles.splice(i, 1);
      }
    }
  }
}
