const SKILLS_LIST = [
  {
    id: "skill1",
    name: "طلقة الفراغ — بانغ!",
    mpCost: 18,
    cooldown: 2.6,
    damageMultiplier: 2.45,
    range: 19.0,
    unlockWeaponLevel: 1,
    unlockLevel: 1,
    description: "تخترق الوحوش على خط مستقيم وتفجّر جدران القصر."
  },
  {
    id: "skill2",
    name: "أغلال السيطرة القرمزية",
    mpCost: 26,
    cooldown: 4.4,
    damageMultiplier: 2.15,
    range: 7.8,
    stunDuration: 1.7,
    unlockWeaponLevel: 2,
    unlockLevel: 1,
    description: "تقيّد الوحوش المحيطة بسلاسل قرمزية وتسحبهم وتشلّ حركتهم."
  },
  {
    id: "skill3",
    name: "طقس السحق السماوي",
    mpCost: 40,
    cooldown: 6.8,
    damageMultiplier: 3.35,
    range: 7.2,
    stunDuration: 1.5,
    unlockWeaponLevel: 3,
    unlockLevel: 1,
    description: "تسقط جاذبية ساحقة من السقف تفلطح الوحوش وتحطّم الأرضية."
  }
];

const ITEMS_CATALOG = [
  {
    id: "starter_blade",
    name: "نصل المبتدئ",
    type: "weapon",
    slot: "weapon",
    attackBonus: 4,
    defenseBonus: 0,
    speedBonus: 0,
    bladeColor: 0xdbe7f4,
    glowColor: 0x60a5fa,
    description: "نصل فولاذي متوازن لبداية المغامرة داخل القصر."
  },
  {
    id: "crimson_blade",
    name: "نصل الشفق القرمزي",
    type: "weapon",
    slot: "weapon",
    attackBonus: 12,
    defenseBonus: 2,
    speedBonus: 0.2,
    bladeColor: 0xff2a55,
    glowColor: 0xff1e42,
    description: "سيف ملعون يتوهج بطاقة قرمزية حادة تفتك بالوحوش."
  },
  {
    id: "iron_pauldron",
    name: "درع الكتف الحديدي",
    type: "armor",
    slot: "armor",
    attackBonus: 0,
    defenseBonus: 6,
    speedBonus: 0,
    armorColor: 0x3f4756,
    description: "صفائح معدنية مقوّاة تخفف ضرر المخالب والأفخاخ."
  },
  {
    id: "shadow_cloak",
    name: "عباءة الظل الملكية",
    type: "armor",
    slot: "armor",
    attackBonus: 3,
    defenseBonus: 11,
    speedBonus: 0.35,
    armorColor: 0x22162b,
    description: "رداء قتالي داكن يمنح خفة حركة وحماية عالية."
  },
  {
    id: "wind_charm",
    name: "تميمة الريح",
    type: "accessory",
    slot: "accessory",
    attackBonus: 4,
    defenseBonus: 3,
    speedBonus: 0.65,
    description: "تميمة قديمة تزيد سرعة الجري والاندفاع لتفادي الأفخاخ."
  }
];

export const GAME_CONFIG = {
  world: {
    arenaRadius: 85,
    fogColor: 0x120b18,
    fogDensity: 0.0085,
    ambientColor: 0x625270,
    ambientIntensity: 1.0,
    dirLightColor: 0xffd7a8,
    dirLightIntensity: 1.25
  },

  player: {
    baseHp: 100,
    baseMp: 80,
    baseAttack: 18,
    baseDefense: 6,
    moveSpeed: 7.4,
    dashSpeed: 18.0,
    dashDuration: 0.22,
    dashCooldown: 1.05,
    dashMpCost: 12,
    jumpForce: 9.2,
    gravity: 24.0,
    hpRegen: 2.2,
    mpRegen: 5.5,
    spawnPos: { x: 0, y: 0, z: 9.5 }
  },

  skills: SKILLS_LIST,

  progression: {
    baseXpToLevel: 100,
    xpGrowth: 1.35,
    hpPerLevel: 15,
    mpPerLevel: 10,
    attackPerLevel: 4,
    defensePerLevel: 2,
    killsPerWeaponLevel: 3,
    skills: SKILLS_LIST
  },

  monsterTemplate: {
    name: "ذئب متحول",
    level: 1,
    maxHp: 95,
    attack: 14,
    speed: 4.5,
    aggroRange: 22,
    attackRange: 2.4,
    attackCooldown: 1.45,
    xpReward: 45,
    respawnDelay: 12,
    count: 3
  },

  palace: {
    room1: {
      name: "القاعة الملكية الأولى",
      werewolf: {
        name: "ذئب متحول",
        level: 1,
        maxHp: 95,
        attack: 14,
        speed: 4.5,
        aggroRange: 24,
        attackRange: 2.45,
        attackCooldown: 1.4,
        xpReward: 45,
        count: 3
      }
    },
    room2: {
      name: "قاعة العرش المظلمة",
      giantBat: {
        name: "خفاش شيطاني عملاق",
        level: 2,
        maxHp: 145,
        attack: 22,
        speed: 5.4,
        aggroRange: 28,
        attackRange: 2.55,
        attackCooldown: 1.3,
        xpReward: 75,
        count: 3
      }
    },
    traps: {
      spikeDamage: 15,
      flameDamage: 18,
      sawDamage: 22,
      pendulumDamage: 25,
      respawnWaveDelay: 14
    }
  },

  items: ITEMS_CATALOG,
  itemsCatalog: ITEMS_CATALOG
};
