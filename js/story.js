(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  G.STORY_CHAPTERS = [
    {
      id: 'ch1',
      title: 'الفصل الأول: صحوة النصل',
      objective: 'تحدث مع المعلم كايروس في ساحة المزار المركزية',
      type: 'talk',
      targetNpc: 'kairos',
      targetCount: 1,
      unlockAbility: 0,
      unlockAbilityName: 'اندفاعة الريح (Wind Dash)',
      rewardGold: 120,
      rewardXp: 90,
      dialogue: [
        { speaker: 'المعلم كايروس', text: 'أهلاً بك يا آريون في عاصمة إيثيريا... السماء انشطرت قبل فجر اليوم، وسقطت شظايا النجوم في أرجاء العالم.' },
        { speaker: 'المعلم كايروس', text: 'تفقّد أحياء المدينة: الحدّاد غارون في حي الحدادة، التاجرة ميرا في السوق، والقائد ليون في ساحة التدريب؛ فلكل منهم قصته ومهمته لك.' },
        { speaker: 'النظام', text: '✦ تم فتح القدرة الأولى: [اندفاعة الريح] — اضغط (1) للاندفاع وإطلاق إعصار قاطع!' }
      ]
    },
    {
      id: 'ch2',
      title: 'الفصل الثاني: صناديق النور المفقودة',
      objective: 'اخرج من بوابات المدينة، افتح صندوقين (2) واهزم 3 وحوش',
      type: 'hunt_and_chest',
      targetKills: 3,
      targetChests: 2,
      unlockAbility: 1,
      unlockAbilityName: 'موجة النصل (Blade Wave)',
      rewardGold: 220,
      rewardXp: 160,
      dialogue: [
        { speaker: 'آريون', text: 'هذه الصناديق القديمة تحمل أسلحة متوهجة من عصر حراس السماء!' },
        { speaker: 'المعلم كايروس', text: 'أحسنت! طاقة الشظايا تتدفق الآن في سلاحك. أطلق موجة النصل لقطع الأعداء عن بُعد!' },
        { speaker: 'النظام', text: '✦ تم فتح القدرة الثانية: [موجة النصل] — اضغط (2) لإطلاق قوس طاقة أنمي مدمر!' }
      ]
    },
    {
      id: 'ch3',
      title: 'الفصل الثالث: صدى وادي البلورات',
      objective: 'اهزم 4 أعداء أقوياء خارج الأسوار لتعزيز قوى الرفيقة ليرا',
      type: 'hunt',
      targetKills: 4,
      unlockAbility: 2,
      unlockAbilityName: 'درع الكريستال (Crystal Aegis)',
      rewardGold: 320,
      rewardXp: 240,
      dialogue: [
        { speaker: 'الرفيقة ليرا', text: 'منذ سقوط شظية البلورات وأنا أبحث عن حارس يمتلك قلب الفجر مثلك يا آريون.' },
        { speaker: 'الرفيقة ليرا', text: 'خذ بركة الكريستال السماوي؛ ستشفي جراحك وتحمي جسدك بدرع منيع وتفجر الأعداء حولك.' },
        { speaker: 'النظام', text: '✦ تم فتح القدرة الثالثة: [درع الكريستال] — اضغط (3) للشفاء والانفجار البلوري!' }
      ]
    },
    {
      id: 'ch4',
      title: 'الفصل الرابع: عاصفة الأطلال',
      objective: 'اهزم 5 وحوش من ساحرات الصقيع وفالكيري السماء',
      type: 'hunt',
      targetKills: 5,
      unlockAbility: 3,
      unlockAbilityName: 'عاصفة النجوم (Starfall Ultimate)',
      rewardGold: 450,
      rewardXp: 360,
      dialogue: [
        { speaker: 'الرفيقة ليرا', text: 'قوة الأختام الأربعة اكتملت! السماء نفسها تستجيب الآن لندائك يا آريون.' },
        { speaker: 'النظام', text: '✦ تم فتح القدرة القصوى: [عاصفة النجوم] — اضغط (4) لاستدعاء أمطار الشهب المدمرة!' }
      ]
    },
    {
      id: 'ch5',
      title: 'الفصل الخامس: قلب الهاوية',
      objective: 'واجه واهزم زعيم الهاوية [لورد الهاوية مالاكور]',
      type: 'boss',
      targetKills: 1,
      unlockAbility: -1,
      rewardGold: 1000,
      rewardXp: 800,
      dialogue: [
        { speaker: 'لورد الهاوية مالاكور', text: 'تجرأت على الوصول إلى عرش الظلام أيها الفاني؟ سأسحق شظاياك!' },
        { speaker: 'الرفيقة ليرا', text: 'سقط لورد الهاوية! المدينة والعالم بأسره يحتفل بانتصارك يا آريون!' }
      ]
    }
  ];

  // Side Quests for each Village NPC (every NPC has their own story & mission!)
  G.NPC_QUESTS = {
    blacksmith: {
      id: 'q_blacksmith',
      npcName: 'الحدّاد غارون',
      title: 'مطرقة النجوم المفقودة',
      targetKills: 3,
      rewardGold: 220,
      rewardShards: 3,
      introDialogue: [
        { speaker: 'الحدّاد غارون', text: 'لقد ورثتُ هذه الورشة عن جدي الذي صاغ سيوف حراس السماء، لكن وحوش الهاوية سرقت شظايا المعدن النجمي من قافلتي!' },
        { speaker: 'الحدّاد غارون', text: 'مهمتك لي: اخرج من بوابة المدينة واهزم 3 وحوش، وسأعطيك 220 ذهباً و3 شظايا نجوم لتطوير سلاحك عندي!' }
      ],
      completeDialogue: [
        { speaker: 'الحدّاد غارون', text: 'أحسنت يا بطل! ها قد استعدتُ معادن النجوم. تفضل مكافأتك، وأنا جاهز لتطوير أي سلاح تحضره!' }
      ]
    },
    merchant: {
      id: 'q_merchant',
      npcName: 'التاجرة ميرا',
      title: 'إكسير الفجر المفقود',
      targetChests: 2,
      rewardGold: 180,
      rewardPotions: 3,
      introDialogue: [
        { speaker: 'التاجرة ميرا', text: 'أهلاً بك في سوق إيثيريا! كنتُ أجمع الأعشاب النادرة من الصناديق القديمة عندما هاجمتني ظلال الهاوية.' },
        { speaker: 'التاجرة ميرا', text: 'مهمتي لك: افتح صندوقي كنز (2) في البرية خارج الأسوار، وسأمنحك 3 جرعات شفاء كبرى و180 ذهباً!' }
      ],
      completeDialogue: [
        { speaker: 'التاجرة ميرا', text: 'رائع! هذه المكونات تكفي لصنع أندر الجرعات. تفضل مكافأتك وعد لزيارة متجري متى احتجت!' }
      ]
    },
    captain: {
      id: 'q_captain',
      npcName: 'القائد ليون',
      title: 'حماية بوابات العاصمة',
      targetKills: 5,
      rewardGold: 300,
      rewardXp: 220,
      introDialogue: [
        { speaker: 'القائد ليون', text: 'أنا ليون، قائد حرس مدينة إيثيريا. أسوارنا تحمي السكان، لكن الوحوش تتجمع عند الطرق المؤدية لوادي البلورات.' },
        { speaker: 'القائد ليون', text: 'مهمتي لك: أثبت جدارتك في ساحة المعركة واهزم 5 وحوش خارج البوابات، وسأمنحك 300 ذهب وخبرة قتالية عالية!' }
      ],
      completeDialogue: [
        { speaker: 'القائد ليون', text: 'مقاتل حقيقي! بفضلك أصبحت الطرق حول العاصمة أكثر أماناً. خذ مكافأتك أيها الحارس!' }
      ]
    }
  };

  G.StoryManager = {
    getCurrentChapter: function () {
      const idx = Math.min(G.state.story.chapterIndex, G.STORY_CHAPTERS.length - 1);
      return G.STORY_CHAPTERS[idx];
    },
    isStoryCompleted: function () {
      return G.state.story.chapterIndex >= G.STORY_CHAPTERS.length;
    },
    syncAbilitiesWithStory: function () {
      for (let i = 0; i < G.state.story.chapterIndex; i++) {
        const ch = G.STORY_CHAPTERS[i];
        if (ch && ch.unlockAbility >= 0) {
          G.state.unlockedAbilities[ch.unlockAbility] = true;
        }
      }
      if (!G.state.sideQuests) G.state.sideQuests = {};
    },
    recordTalk: function (npcId) {
      if (this.isStoryCompleted()) return;
      const ch = this.getCurrentChapter();
      if (ch.type === 'talk' && ch.targetNpc === npcId) {
        this.completeCurrentChapter();
      }
    },
    recordKill: function (isBoss) {
      // Update active Side Quests
      if (G.state.sideQuests) {
        ['blacksmith', 'captain'].forEach(function (qKey) {
          const sq = G.state.sideQuests[qKey];
          if (sq && sq.status === 'active') {
            sq.progress = (sq.progress || 0) + 1;
          }
        });
      }

      if (this.isStoryCompleted()) return;
      const ch = this.getCurrentChapter();
      if (ch.type === 'boss' && isBoss) {
        G.state.story.killsInStep++;
        this.completeCurrentChapter();
        return;
      }
      if (ch.type === 'hunt' || ch.type === 'hunt_and_chest') {
        G.state.story.killsInStep++;
        this.checkProgress();
      }
    },
    recordChest: function () {
      G.state.story.chestsOpened++;
      if (G.state.sideQuests && G.state.sideQuests.merchant && G.state.sideQuests.merchant.status === 'active') {
        G.state.sideQuests.merchant.progress = (G.state.sideQuests.merchant.progress || 0) + 1;
      }
      if (this.isStoryCompleted()) return;
      const ch = this.getCurrentChapter();
      if (ch.type === 'hunt_and_chest') {
        this.checkProgress();
      }
    },
    checkProgress: function () {
      const ch = this.getCurrentChapter();
      if (ch.type === 'hunt' && G.state.story.killsInStep >= ch.targetKills) {
        this.completeCurrentChapter();
      } else if (
        ch.type === 'hunt_and_chest' &&
        G.state.story.killsInStep >= ch.targetKills &&
        G.state.story.chestsOpened >= ch.targetChests
      ) {
        this.completeCurrentChapter();
      }
      if (G.UI) G.UI.updateHUD();
    },
    completeCurrentChapter: function () {
      const ch = this.getCurrentChapter();
      if (ch.unlockAbility >= 0) {
        G.state.unlockedAbilities[ch.unlockAbility] = true;
      }
      G.state.player.gold += ch.rewardGold;
      G.state.player.shards += 2;
      if (G.Combat) G.Combat.gainXp(ch.rewardXp);
      G.state.story.completedChapters.push(ch.id);
      G.state.story.chapterIndex++;
      G.state.story.killsInStep = 0;
      G.saveGame();
      if (G.UI) {
        G.UI.showDialogue(ch.dialogue, function () {
          if (!G.StoryManager.isStoryCompleted()) {
            const next = G.StoryManager.getCurrentChapter();
            G.UI.showStoryBanner('فصل جديد', next.title);
          } else {
            G.UI.showStoryBanner('النصر الأسطوري', 'أتممت القصة! استكشف العالم المفتوح بحرية');
          }
          G.UI.updateHUD();
        });
      }
    }
  };
})();
