(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  G.CLASSES = {
    knight: { id: 'knight', name: 'فارس النصل', hpBonus: 30, atkBonus: 6, speedBonus: 0, desc: 'توازن مثالي بين الهجوم والدفاع بالسيوف السماوية' },
    mage: { id: 'mage', name: 'ساحر النجوم', hpBonus: 0, atkBonus: 10, speedBonus: 0.5, desc: 'طاقة سحرية عالية وضربات موجية واسعة' },
    ranger: { id: 'ranger', name: 'قناص البرق', hpBonus: 10, atkBonus: 8, speedBonus: 1.8, desc: 'سرعة حركة فائقة ومراوغات خاطفة' }
  };

  G.WEAPONS_DB = [
    { id: 'iron_katana', name: 'كاتانا الفجر', rarity: 'عادي', atk: 18, crit: 0.05, color: 0x93c5fd, type: 'katana', desc: 'نصل خفيف ومتوازن للمبتدئين' },
    { id: 'sakura_blade', name: 'سيف بتلات الساكورا', rarity: 'نادر', atk: 30, crit: 0.12, color: 0xf472b6, type: 'katana', desc: 'نصل وردي يترك أثراً من أزهار الساكورا' },
    { id: 'crystal_greatsword', name: 'سيف الكريستال العظيم', rarity: 'ملحمي', atk: 46, crit: 0.10, color: 0x38bdf8, type: 'greatsword', desc: 'سيف ضخم مشبع بطاقة البلورات السماوية' },
    { id: 'ember_halberd', name: 'رمح الجمر المشتعل', rarity: 'ملحمي', atk: 52, crit: 0.14, color: 0xf97316, type: 'staff', desc: 'سلاح ناري يحرق أعداء الهاوية' },
    { id: 'starlight_excalibur', name: 'إكسكاليبور ضوء النجوم', rarity: 'أسطوري', atk: 75, crit: 0.22, color: 0xfbbf24, type: 'greatsword', desc: 'السلاح الأسطوري الأعظم لحراس السماء' }
  ];

  G.SKILL_TREE = [
    { id: 'vitality', name: 'حيوية الفارس', max: 5, icon: '❤️', desc: '+35 نقطة حياة قصوى لكل مستوى' },
    { id: 'power', name: 'قوة النصل', max: 5, icon: '⚔️', desc: '+7 قوة هجوم أساسية لكل مستوى' },
    { id: 'swiftness', name: 'خفة الرياح', max: 5, icon: '💨', desc: '+6% سرعة حركة واندفاع لكل مستوى' },
    { id: 'arcane', name: 'تدفق المانا', max: 5, icon: '💧', desc: '+25 مانا قصوى وتجديد أسرع' },
    { id: 'critMastery', name: 'بصيرة الحسم', max: 5, icon: '🎯', desc: '+5% فرصة ضربة حرجة لكل مستوى' }
  ];

  G.ABILITIES = [
    { id: 0, name: 'اندفاعة الريح', icon: '💨', mp: 15, cd: 3.5, desc: 'اندفاع خاطف للأمام مع إعصار يقطع الأعداء' },
    { id: 1, name: 'موجة النصل', icon: '🌊', mp: 22, cd: 5.0, desc: 'إطلاق قوس طاقة متوهج يصيب الأعداء عن بُعد' },
    { id: 2, name: 'درع الكريستال', icon: '🛡️', mp: 30, cd: 9.0, desc: 'شفاء 35% من الحياة وإطلاق انفجار بلوري حولك' },
    { id: 3, name: 'عاصفة النجوم', icon: '☄️', mp: 45, cd: 14.0, desc: 'القدرة القصوى: استدعاء شهب سماوية تسحق جميع الأعداء' }
  ];

  G.Arsenal = {
    getWeaponDef: function (id) {
      return G.WEAPONS_DB.find(function (w) { return w.id === id; }) || G.WEAPONS_DB[0];
    },
    getWeaponAtk: function (id) {
      const def = this.getWeaponDef(id);
      const owned = G.state.weapons[id];
      const lvl = owned ? owned.level : 1;
      return Math.round(def.atk * (1 + (lvl - 1) * 0.22));
    },
    getTotalStats: function () {
      const p = G.state.player;
      const cls = G.CLASSES[p.classId] || G.CLASSES.knight;
      const wDef = this.getWeaponDef(G.state.equippedWeaponId);
      const wAtk = this.getWeaponAtk(G.state.equippedWeaponId);
      const sk = G.state.skills;
      const maxHp = 130 + (p.level - 1) * 24 + cls.hpBonus + sk.vitality * 35;
      const maxMp = 90 + (p.level - 1) * 10 + sk.arcane * 25;
      const atk = p.baseAtk + (p.level - 1) * 4 + cls.atkBonus + wAtk + sk.power * 7;
      const crit = Math.min(0.65, p.critChance + wDef.crit + sk.critMastery * 0.05);
      const speed = G.CONFIG.PLAYER_SPEED * (1 + sk.swiftness * 0.06) + cls.speedBonus;
      return { maxHp: maxHp, maxMp: maxMp, atk: atk, crit: crit, speed: speed };
    },
    upgradeWeapon: function (id) {
      const owned = G.state.weapons[id];
      if (!owned || owned.level >= 10) return false;
      const costGold = owned.level * 80;
      const costShards = Math.max(1, Math.floor(owned.level / 2));
      if (G.state.player.gold < costGold || G.state.player.shards < costShards) return false;
      G.state.player.gold -= costGold;
      G.state.player.shards -= costShards;
      owned.level++;
      G.saveGame();
      if (G.PlayerEntity && G.state.equippedWeaponId === id) {
        G.PlayerEntity.rebuildMesh();
      }
      return true;
    },
    unlockRandomWeapon: function () {
      const locked = G.WEAPONS_DB.filter(function (w) { return !G.state.weapons[w.id]; });
      if (locked.length > 0) {
        const picked = locked[Math.floor(Math.random() * locked.length)];
        G.state.weapons[picked.id] = { level: 1, unlocked: true };
        return picked;
      }
      return null;
    },
    upgradeSkill: function (skillId) {
      const def = G.SKILL_TREE.find(function (s) { return s.id === skillId; });
      if (!def) return false;
      if (G.state.player.skillPoints <= 0) return false;
      if ((G.state.skills[skillId] || 0) >= def.max) return false;
      G.state.player.skillPoints--;
      G.state.skills[skillId] = (G.state.skills[skillId] || 0) + 1;
      const stats = this.getTotalStats();
      G.state.player.maxHp = stats.maxHp;
      G.state.player.maxMp = stats.maxMp;
      G.state.player.hp = Math.min(G.state.player.hp + 35, stats.maxHp);
      G.saveGame();
      return true;
    }
  };
})();
