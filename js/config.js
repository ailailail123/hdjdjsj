(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  G.CONFIG = {
    GAME_TITLE: 'أسطورة شظايا السماء',
    STORAGE_KEY: 'aetheria_sky_shards_save_v2',
    WORLD_HALF_SIZE: 1200, // 2400m x 2400m fixed Erangel-scale continent
    CHUNK_SIZE: 80,
    CHUNK_SEGMENTS: 24,
    VIEW_RADIUS: 2,
    GRAVITY: -26,
    PLAYER_SPEED: 12.5,
    DASH_SPEED: 28,
    JUMP_FORCE: 12.0,
    CAMERA_DISTANCE: 8.5,
    CAMERA_MIN_DIST: 1.55,
    CAMERA_MAX_DIST: 18.0,
    DAY_CYCLE_SECONDS: 240,
    QUALITY_PRESETS: {
      high: {
        label: 'عالية (أفضل ظلال وتفاصيل)',
        pixelRatioCap: 1.5,
        shadowMapSize: 2048,
        shadows: true,
        particleMultiplier: 1.0,
        viewRadius: 2
      },
      medium: {
        label: 'متوسطة (توازن مثالي للآيباد والأندرويد)',
        pixelRatioCap: 1.25,
        shadowMapSize: 1024,
        shadows: true,
        particleMultiplier: 0.7,
        viewRadius: 2
      },
      low: {
        label: 'خفيفة (أعلى فريمات على سفاري)',
        pixelRatioCap: 1.0,
        shadowMapSize: 512,
        shadows: false,
        particleMultiplier: 0.45,
        viewRadius: 1
      }
    },
    REGIONS: [
      {
        id: 'sakura',
        name: 'عاصمة الساكورا الكبرى',
        regionName: 'سهول الساكورا',
        cx: 0,
        cz: 0,
        ground: [0.30, 0.70, 0.40],
        fog: 0x93c5fd,
        roofColor: 0x2563eb,
        wallColor: 0xf5f5f4,
        treeColor: 0xf472b6
      },
      {
        id: 'snow',
        name: 'مدينة القمم المتجمدة',
        regionName: 'جبال الثلوج',
        cx: 0,
        cz: -680,
        ground: [0.86, 0.92, 0.98],
        fog: 0xe0f2fe,
        roofColor: 0x0284c7,
        wallColor: 0xe2e8f0,
        treeColor: 0xbae6fd
      },
      {
        id: 'forest',
        name: 'مدينة الغابة الخضراء',
        regionName: 'غابات الضباب الكثيفة',
        cx: -680,
        cz: 0,
        ground: [0.16, 0.48, 0.30],
        fog: 0x6ee7b7,
        roofColor: 0x059669,
        wallColor: 0xecfdf5,
        treeColor: 0x10b981
      },
      {
        id: 'desert',
        name: 'مدينة الواحة الذهبية',
        regionName: 'صحراء الرمال الذهبية',
        cx: 680,
        cz: 0,
        ground: [0.86, 0.72, 0.44],
        fog: 0xfde68a,
        roofColor: 0xd97706,
        wallColor: 0xfef3c7,
        treeColor: 0x65a30d
      },
      {
        id: 'volcanic',
        name: 'حصن الجمر البركاني',
        regionName: 'أراضي الجمر البركانية',
        cx: 600,
        cz: 620,
        ground: [0.32, 0.18, 0.18],
        fog: 0xfdba74,
        roofColor: 0x991b1b,
        wallColor: 0x44403c,
        treeColor: 0xf97316
      },
      {
        id: 'crystal',
        name: 'قلعة البلورات السماوية',
        regionName: 'أطلال البلورات',
        cx: -600,
        cz: -620,
        ground: [0.38, 0.36, 0.62],
        fog: 0xd8b4fe,
        roofColor: 0x7c3aed,
        wallColor: 0xf3e8ff,
        treeColor: 0x38bdf8
      }
    ]
  };
})();
