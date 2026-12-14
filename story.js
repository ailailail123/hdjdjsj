(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  G.STORY_CHAPTERS = [
    {
      id: 'ch1',
      title: 'الفصل الأول: صحوة النصل',
      objective: 'تحدث مع المعلم كايروس عند مزار الساكورا (اضغط زر التفاعل بجانبه)',
      type: 'talk',
      targetNpc: 'kairos',
      targetCount: 1,
      unlockAbility: 0,
      unlockAbilityName: 'اندفاعة الريح (Wind Dash)',
      rewardGold: 120,
      rewardXp: 90,
      dialogue: [
        { speaker: 'المعلم كايروس', text: 'أهلاً بك يا آريون... السماء قد انشطرت قبل فجر اليوم، وسقطت شظايا النجوم في أرجاء العالم.' },
        { speaker: 'المعلم كايروس', text: 'ظلال الهاوية بدأت تتسلل إلى سهول الساكورا. خذ نصل البداية وتعلّم أولى فنون الرياح الخاطفة!' },
        { speaker: 'النظام', text: '✦ تم فتح القدرة الأولى: [اندفاعة الريح] — اضغط (1) أو زر المهارة للاندفاع وإطلاق إعصار قاطع!' }
      ]
    },
    {
      id: 'ch2',
      title: 'الفصل الثاني: صناديق النور المفقودة',
      objective: 'افتح صندوقين (2) من صناديق الكنز واهزم 3 من مترصدي الظل',
      type: 'hunt_and_chest',
      targetKills: 3,
      targetChests: 2,
      unlockAbility: 1,
      unlockAbilityName: 'موجة النصل (Blade Wave)',
      rewardGold: 220,
      rewardXp: 160,
      dialogue: [
        { speaker: 'آريون', text: 'هذه الصناديق القديمة تحمل أسلحة متوهجة من عصر حراس السماء!' },
        { speaker: 'المعلم كايروس (تخاطر)', text: 'أحسنت! طاقة الشظايا تتدفق الآن في سلاحك. أطلق موجة النصل لقطع الأعداء عن بُعد!' },
        { speaker: 'النظام', text: '✦ تم فتح القدرة الثانية: [موجة النصل] — اضغط (2) لإطلاق قوس طاقة أنمي مدمر!' }
      ]
    },
    {
      id: 'ch3',
      title: 'الفصل الثالث: صدى وادي البلورات',
      objective: 'اتجه نحو وادي البلورات واهزم 4 أعداء لمساعدة الرفيقة ليرا',
      type: 'hunt',
      targetKills: 4,
      unlockAbility: 2,
      unlockAbilityName: 'درع الكريستال (Crystal Aegis)',
      rewardGold: 320,
      rewardXp: 240,
      dialogue: [
        { speaker: 'الرفيقة ليرا', text: 'شكراً لنجدتي! أنا ليرا، حارسة وادي البلورات. سأقاتل بجانبك من الآن فصاعداً بقدرات النجوم!' },
        { speaker: 'الرفيقة ليرا', text: 'خذ بركة الكريستال السماوي؛ ستشفي جراحك وتحمي جسدك بدرع منيع وتفجر الأعداء حولك.' },
        { speaker: 'النظام', text: '✦ تم فتح القدرة الثالثة: [درع الكريستال] — اضغط (3) للشفاء والانفجار البلوري!' }
      ]
    },
    {
      id: 'ch4',
      title: 'الفصل الرابع: عاصفة الأطلال',
      objective: 'اهزم 5 أعداء أقوياء (ساحرات الصقيع وفالكيري السماء)',
      type: 'hunt',
      targetKills: 5,
      unlockAbility: 3,
      unlockAbilityName: 'عاصفة النجوم (Starfall Ultimate)',
      rewardGold: 450,
      rewardXp: 360,
      dialogue: [
        { speaker: 'الرفيقة ليرا', text: 'قوة الأختام الأربعة اكتملت! السماء نفسها تستجيب الآن لندائك يا آريون.' },
        { speaker: 'آريون', text: 'باسم حراس الفجر... سأستدعي شهب السماء لتطهير هذا العالم!' },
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
        { speaker: 'الرفيقة ليرا', text: 'سقط لورد الهاوية! السماء تصفو من جديد، لكن مغامرتك في هذا العالم المفتوح ما زالت مستمرة!' }
      ]
    }
  ];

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
    },
    recordTalk: function (npcId) {
      if (this.isStoryCompleted()) return;
      const ch = this.getCurrentChapter();
      if (ch.type === 'talk' && ch.targetNpc === npcId) {
        this.completeCurrentChapter();
      }
    },
    recordKill: function (isBoss) {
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
