(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  G.CONFIG = {
    GAME_TITLE: 'أسطورة شظايا السماء',
    STORAGE_KEY: 'aetheria_sky_shards_save_v1',
    CHUNK_SIZE: 64,
    CHUNK_SEGMENTS: 24,
    VIEW_RADIUS: 2, // 5x5 chunks = 320x320 active area streaming infinitely
    GRAVITY: -26,
    PLAYER_SPEED: 11.5,
    DASH_SPEED: 26,
    JUMP_FORCE: 11.8,
    CAMERA_DISTANCE: 10.5,
    CAMERA_MIN_DIST: 5.5,
    CAMERA_MAX_DIST: 18,
    DAY_CYCLE_SECONDS: 240,
    QUALITY_PRESETS: {
      high: {
        label: 'عالية (أفضل ظلال وتفاصيل)',
        pixelRatioCap: 2,
        shadowMapSize: 2048,
        shadows: true,
        particleMultiplier: 1.0,
        viewRadius: 2
      },
      medium: {
        label: 'متوسطة (توازن مثالي للآيباد والأندرويد)',
        pixelRatioCap: 1.5,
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
    BIOMES: [
      { id: 'sakura', name: 'سهول الساكورا', color: 0x4ade80, ground: [0.32, 0.72, 0.42], fog: 0x93c5fd },
      { id: 'crystal', name: 'وادي البلورات', color: 0x38bdf8, ground: [0.28, 0.48, 0.78], fog: 0x67e8f9 },
      { id: 'azure', name: 'غابة الضباب الأزرق', color: 0x2dd4bf, ground: [0.16, 0.45, 0.46], fog: 0x5eead4 },
      { id: 'ember', name: 'تلال الرماد البركاني', color: 0xf97316, ground: [0.36, 0.22, 0.20], fog: 0xfdba74 },
      { id: 'ruins', name: 'أطلال السماء المنسية', color: 0xc084fc, ground: [0.42, 0.38, 0.56], fog: 0xd8b4fe }
    ]
  };
})();
