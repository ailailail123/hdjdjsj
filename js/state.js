(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  G.createDefaultState = function () {
    return {
      quality: 'medium',
      muted: false,
      graphics: {
        fpsLimit: 60,
        resolutionScale: 1.0,
        antialias: true,
        motionBlur: 0.35,
        bloom: true,
        bloomStrength: 0.25,
        shadows: 'medium',
        waterReflection: true,
        viewDistance: 2,
        foliageDensity: 1.0,
        showFps: true
      },
      player: {
        name: 'آريون',
        classId: 'knight',
        level: 1,
        xp: 0,
        xpNext: 100,
        hp: 160,
        maxHp: 160,
        mp: 100,
        maxMp: 100,
        sp: 100,
        maxSp: 100,
        baseAtk: 22,
        baseDef: 8,
        critChance: 0.12,
        gold: 160,
        shards: 3,
        skillPoints: 1,
        potionsHp: 3,
        potionsMp: 2,
        x: 0,
        y: 2,
        z: 10,
        appearance: {
          hairStyle: 'spiky',
          hairColor: '#1e293b',
          eyeColor: '#38bdf8',
          outfitColor: '#2563eb',
          capeColor: '#be123c',
          skinColor: '#fde0c8'
        }
      },
      equippedWeaponId: 'iron_katana',
      weapons: {
        iron_katana: { level: 1, unlocked: true }
      },
      skills: {
        vitality: 0,
        power: 0,
        swiftness: 0,
        arcane: 0,
        critMastery: 0
      },
      unlockedAbilities: [true, true, true, true],
      unlockedWaypoints: { village: true },
      story: {
        chapterIndex: 0,
        stepIndex: 0,
        killsInStep: 0,
        chestsOpened: 0,
        bossDefeated: false,
        completedChapters: []
      },
      openedChests: {}
    };
  };

  G.state = G.createDefaultState();

  G.saveGame = function () {
    try {
      localStorage.setItem(G.CONFIG.STORAGE_KEY, JSON.stringify(G.state));
    } catch (e) {}
  };

  G.loadGame = function () {
    try {
      const raw = localStorage.getItem(G.CONFIG.STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.player && parsed.story) {
        const def = G.createDefaultState();
        G.state = Object.assign(def, parsed);
        G.state.graphics = Object.assign(def.graphics, parsed.graphics || {});
        G.state.player = Object.assign(def.player, parsed.player);
        G.state.player.appearance = Object.assign(def.player.appearance, (parsed.player && parsed.player.appearance) || {});
        G.state.story = Object.assign(def.story, parsed.story);
        G.state.skills = Object.assign(def.skills, parsed.skills || {});
        G.state.weapons = Object.assign(def.weapons, parsed.weapons || {});
        G.state.openedChests = parsed.openedChests || {};
        G.state.unlockedWaypoints = Object.assign({ village: true }, parsed.unlockedWaypoints || {});
        if (!Array.isArray(G.state.unlockedAbilities) || G.state.unlockedAbilities.length !== 4) {
          G.state.unlockedAbilities = [true, true, true, true];
        }
        return true;
      }
    } catch (e) {}
    return false;
  };

  G.resetGame = function () {
    G.state = G.createDefaultState();
    G.saveGame();
  };
})();
