(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  let dialogueQueue = [];
  let dialogueDoneCb = null;
  let currentInteractTarget = null;
  let worldMapBaseCanvas = null;

  G.UI = {
    init: function () {
      const self = this;

      document.getElementById('btn-close-modal').addEventListener('click', function () {
        self.closeModal();
      });
      document.getElementById('btn-dialogue-next').addEventListener('click', function () {
        self.nextDialogue();
      });
      document.getElementById('btn-interact').addEventListener('click', function () {
        self.triggerInteract();
      });

      const hubBtn = document.getElementById('btn-open-hub');
      if (hubBtn) hubBtn.addEventListener('click', function () { self.openHubModal(); });
      const bindIf = function (id, fn) {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', fn);
      };
      bindIf('btn-open-story', function () { self.openStoryModal(); });
      bindIf('btn-open-forge', function () { self.openForgeModal(); });
      bindIf('btn-open-skills', function () { self.openSkillsModal(); });
      bindIf('btn-open-travel', function () { self.openTravelModal(); });
      bindIf('btn-open-char', function () { self.openCharModal(); });
      bindIf('btn-open-settings', function () { self.openSettingsModal(); });
      const minimapWrap = document.querySelector('.minimap-wrap');
      if (minimapWrap) {
        minimapWrap.setAttribute('title', 'اضغط لفتح خريطة العالم الكاملة');
        minimapWrap.addEventListener('click', function () { self.openWorldMapModal(); });
      }

      const audioBtn = document.getElementById('btn-toggle-audio');
      audioBtn.textContent = G.state.muted ? '🔇' : '🔊';
      audioBtn.addEventListener('click', function () {
        G.state.muted = !G.state.muted;
        audioBtn.textContent = G.state.muted ? '🔇' : '🔊';
        G.saveGame();
      });

      this.updateHUD();
    },

    toast: function (msg) {
      const box = document.getElementById('toast-container');
      if (!box) return;
      const el = document.createElement('div');
      el.className = 'toast';
      el.textContent = msg;
      box.appendChild(el);
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 3200);
    },

    showStoryBanner: function (tag, title) {
      const banner = document.getElementById('story-banner');
      if (!banner) return;
      document.getElementById('story-banner-tag').textContent = tag;
      document.getElementById('story-banner-title').textContent = title;
      banner.classList.remove('hidden');
      setTimeout(function () { banner.classList.add('hidden'); }, 3500);
    },

    showDialogue: function (lines, onDone) {
      dialogueQueue = lines.slice();
      dialogueDoneCb = onDone || null;
      document.getElementById('dialogue-modal').classList.remove('hidden');
      this.nextDialogue();
    },

    nextDialogue: function () {
      if (dialogueQueue.length === 0) {
        document.getElementById('dialogue-modal').classList.add('hidden');
        if (dialogueDoneCb) {
          const cb = dialogueDoneCb;
          dialogueDoneCb = null;
          cb();
        }
        return;
      }
      const line = dialogueQueue.shift();
      document.getElementById('dialogue-speaker').textContent = line.speaker;
      document.getElementById('dialogue-text').textContent = line.text;
    },

    updateInteractPrompt: function (playerPos) {
      if (!playerPos) return;
      const btn = document.getElementById('btn-interact');
      const lbl = document.getElementById('interact-label');

      if (G.WorldProps && G.WorldProps.getPalaceDoorAction) {
        const doorAct = G.WorldProps.getPalaceDoorAction(playerPos);
        if (doorAct) {
          currentInteractTarget = { kind: 'palace', data: doorAct };
          lbl.textContent = doorAct.label;
          btn.classList.remove('hidden');
          return;
        }
      }

      if (G.WorldProps && G.WorldProps.getCityGateAction) {
        const gateAct = G.WorldProps.getCityGateAction(playerPos);
        if (gateAct) {
          currentInteractTarget = { kind: 'cityGate', data: gateAct };
          lbl.textContent = gateAct.label;
          btn.classList.remove('hidden');
          return;
        }
      }

      const npc = G.Entities.getNearestNpc(playerPos, 4.4);
      if (npc) {
        currentInteractTarget = { kind: 'npc', data: npc };
        lbl.textContent = 'تحدث مع ' + npc.name;
        btn.classList.remove('hidden');
        return;
      }

      const chest = G.WorldProps.getNearestChest(playerPos, 3.6);
      if (chest) {
        currentInteractTarget = { kind: 'chest', data: chest };
        lbl.textContent = 'فتح الصندوق (E)';
        btn.classList.remove('hidden');
        return;
      }

      currentInteractTarget = null;
      btn.classList.add('hidden');
    },

    triggerInteract: function () {
      if (!currentInteractTarget) return;
      if (currentInteractTarget.kind === 'palace') {
        if (currentInteractTarget.data.type === 'enter') G.WorldProps.enterPalace();
        else G.WorldProps.exitPalace();
      } else if (currentInteractTarget.kind === 'cityGate') {
        if (currentInteractTarget.data.type === 'enterCity') G.WorldProps.enterCity();
        else G.WorldProps.exitCity();
      } else if (currentInteractTarget.kind === 'chest') {
        G.WorldProps.openChest(currentInteractTarget.data);
      } else if (currentInteractTarget.kind === 'npc') {
        const npc = currentInteractTarget.data;
        if (npc.id === 'blacksmith' || npc.id === 'merchant' || npc.id === 'captain') {
          this.handleNpcQuestAndService(npc);
          return;
        }
        const ch = G.StoryManager.getCurrentChapter();
        if (!G.StoryManager.isStoryCompleted() && ch.type === 'talk' && ch.targetNpc === npc.id) {
          G.StoryManager.recordTalk(npc.id);
        } else {
          this.showDialogue([
            { speaker: npc.name, text: 'استكشف قرية إيثيريا؛ تجد الحدّاد غارون غرب الساحة، والتاجرة ميرا شرقها، والجسور تقودك للمناطق المفتوحة!' }
          ]);
        }
      }
    },

    handleNpcQuestAndService: function (npc) {
      const self = this;
      const qDef = G.NPC_QUESTS && G.NPC_QUESTS[npc.id];
      if (!qDef) return;
      if (!G.state.sideQuests) G.state.sideQuests = {};
      const sq = G.state.sideQuests[npc.id];

      const openService = function () {
        if (npc.id === 'blacksmith') self.openForgeModal();
        else if (npc.id === 'merchant') self.openMerchantModal();
        else if (npc.id === 'captain') self.toast('⚔️ القائد ليون: استعد للمعركة، وحوش البلورات بانتظارك!');
      };

      if (!sq) {
        G.state.sideQuests[npc.id] = { status: 'active', progress: 0 };
        G.saveGame();
        this.showDialogue(qDef.introDialogue, function () {
          self.toast('📜 مهمة جديدة: ' + qDef.title);
          openService();
        });
        return;
      }

      const target = qDef.targetKills || qDef.targetChests || 1;
      if (sq.status === 'active' && (sq.progress || 0) >= target) {
        sq.status = 'completed';
        G.state.player.gold += (qDef.rewardGold || 0);
        G.state.player.shards += (qDef.rewardShards || 0);
        G.state.player.potionsHp = (G.state.player.potionsHp || 0) + (qDef.rewardPotions || 0);
        if (qDef.rewardXp && G.Combat) G.Combat.gainXp(qDef.rewardXp);
        G.saveGame();
        this.showDialogue(qDef.completeDialogue, function () {
          self.toast('🎉 أتممت مهمة: ' + qDef.title + '!');
          self.updateHUD();
          openService();
        });
        return;
      }

      openService();
    },

    updateHUD: function () {
      const p = G.state.player;
      const stats = G.Arsenal.getTotalStats();
      const cls = G.CLASSES[p.classId] || G.CLASSES.knight;

      document.getElementById('hud-level').textContent = p.level;
      document.getElementById('hud-name').textContent = p.name;
      document.getElementById('hud-class').textContent = cls.name;
      document.getElementById('hud-gold').textContent = p.gold;
      document.getElementById('hud-shards').textContent = p.shards;

      const potEl = document.getElementById('hud-potions');
      if (potEl) potEl.textContent = p.potionsHp || 0;

      document.getElementById('bar-hp').style.width = Math.max(0, (p.hp / stats.maxHp) * 100) + '%';
      document.getElementById('val-hp').textContent = Math.ceil(p.hp) + '/' + stats.maxHp;

      document.getElementById('bar-mp').style.width = Math.max(0, (p.mp / stats.maxMp) * 100) + '%';
      document.getElementById('val-mp').textContent = Math.floor(p.mp) + '/' + stats.maxMp;

      document.getElementById('bar-sp').style.width = Math.max(0, (p.sp / p.maxSp) * 100) + '%';
      document.getElementById('bar-xp').style.width = Math.min(100, (p.xp / p.xpNext) * 100) + '%';

      if (G.StoryManager.isStoryCompleted()) {
        document.getElementById('hud-chapter').textContent = 'القصة مكتملة ✦ العالم الحر';
        document.getElementById('hud-objective').textContent = 'استكشف المناطق الـ 5 وطور أسلحتك للمستوى الأسطوري';
        document.getElementById('hud-quest-progress').textContent = '';
      } else {
        const ch = G.StoryManager.getCurrentChapter();
        document.getElementById('hud-chapter').textContent = ch.title;
        document.getElementById('hud-objective').textContent = ch.objective;
        let prog = '';
        if (ch.type === 'hunt') prog = 'التقدم: ' + G.state.story.killsInStep + ' / ' + ch.targetKills;
        else if (ch.type === 'hunt_and_chest') prog = 'الأعداء: ' + G.state.story.killsInStep + '/' + ch.targetKills + ' | الصناديق: ' + G.state.story.chestsOpened + '/' + ch.targetChests;
        document.getElementById('hud-quest-progress').textContent = prog;
      }

      for (let i = 0; i < 4; i++) {
        const btn = document.getElementById('btn-skill-' + (i + 1));
        if (!btn) continue;
        btn.classList.toggle('locked', !G.state.unlockedAbilities[i]);
        const cdEl = btn.querySelector('.cooldown-overlay');
        const cd = G.Combat ? G.Combat.abilityCooldowns[i] : 0;
        if (cd > 0.05) {
          cdEl.classList.add('active');
          cdEl.textContent = cd.toFixed(1);
        } else {
          cdEl.classList.remove('active');
          cdEl.textContent = '';
        }
      }
    },

    updateMinimap: function (playerPos) {
      const canvas = document.getElementById('minimap-canvas');
      if (!canvas || !playerPos) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      const scale = 1.1;
      const cx = w / 2;
      const cy = h / 2;

      ctx.fillStyle = '#fbbf24';
      G.WorldProps.chests.forEach(function (ch) {
        if (ch.opened) return;
        const dx = (ch.pos.x - playerPos.x) * scale;
        const dz = (ch.pos.z - playerPos.z) * scale;
        if (Math.hypot(dx, dz) < cx - 4) {
          ctx.fillRect(cx + dx - 2, cy + dz - 2, 4, 4);
        }
      });

      ctx.fillStyle = '#4ade80';
      G.Entities.npcs.forEach(function (npc) {
        const dx = (npc.pos.x - playerPos.x) * scale;
        const dz = (npc.pos.z - playerPos.z) * scale;
        if (Math.hypot(dx, dz) < cx - 4) {
          ctx.fillRect(cx + dx - 2, cy + dz - 2, 4, 4);
        }
      });

      G.Entities.enemies.forEach(function (en) {
        const dx = (en.pos.x - playerPos.x) * scale;
        const dz = (en.pos.z - playerPos.z) * scale;
        if (Math.hypot(dx, dz) < cx - 4) {
          ctx.fillStyle = en.isBoss ? '#f43f5e' : '#ef4444';
          ctx.beginPath();
          ctx.arc(cx + dx, cy + dz, en.isBoss ? 5 : 3, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    },

    openModal: function (title, html) {
      document.getElementById('modal-title').textContent = title;
      document.getElementById('modal-body').innerHTML = html;
      document.getElementById('game-modal').classList.remove('hidden');
      if (G.Audio) G.Audio.ui();
    },

    closeModal: function () {
      document.getElementById('game-modal').classList.add('hidden');
    },

    buildWorldMapBase: function () {
      if (worldMapBaseCanvas) return worldMapBaseCanvas;
      const res = 260;
      const base = document.createElement('canvas');
      base.width = 520;
      base.height = 520;
      const bctx = base.getContext('2d');

      const off = document.createElement('canvas');
      off.width = res;
      off.height = res;
      const octx = off.getContext('2d');
      const img = octx.createImageData(res, res);
      const data = img.data;

      const bound = (G.CONFIG && G.CONFIG.WORLD_HALF_SIZE) ? G.CONFIG.WORLD_HALF_SIZE : 1200;
      const step = (bound * 2) / res;

      for (let py = 0; py < res; py++) {
        const wz = -bound + (py + 0.5) * step;
        for (let px = 0; px < res; px++) {
          const wx = -bound + (px + 0.5) * step;
          const idx = (py * res + px) * 4;
          const edgeDist = Math.max(Math.abs(wx), Math.abs(wz));
          const h = G.WorldTerrain ? G.WorldTerrain.getHeightAt(wx, wz) : 0;
          const riverZ = G.WorldTerrain ? G.WorldTerrain.getRiverCenterZ(wx) : 9999;
          const inRiver = Math.abs(wz - riverZ) < 16 && edgeDist < 1130;

          let r, g, b;
          if (edgeDist > 1135 || h < -0.65) {
            const depth = Math.min(1, Math.max(0, (-h + (edgeDist > 1135 ? 1.5 : 0)) * 0.35));
            r = Math.round(14 - depth * 6);
            g = Math.round(116 - depth * 48);
            b = Math.round(144 - depth * 42);
          } else if (inRiver) {
            r = 32; g = 152; b = 225;
          } else {
            const biome = G.WorldTerrain ? G.WorldTerrain.getBiomeAt(wx, wz) : { ground: [0.3, 0.7, 0.4] };
            const hR = G.WorldTerrain ? G.WorldTerrain.getHeightAt(wx + 12, wz) : h;
            const hD = G.WorldTerrain ? G.WorldTerrain.getHeightAt(wx, wz + 12) : h;
            const slope = ((h - hR) + (h - hD)) * 0.045;
            const elev = Math.min(0.28, Math.max(-0.22, h * 0.008));
            const shade = Math.max(0.55, Math.min(1.28, 0.96 + elev + slope));
            r = Math.min(255, Math.max(0, Math.round(biome.ground[0] * 255 * shade)));
            g = Math.min(255, Math.max(0, Math.round(biome.ground[1] * 255 * shade)));
            b = Math.min(255, Math.max(0, Math.round(biome.ground[2] * 255 * shade)));
          }
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);
      bctx.imageSmoothingEnabled = true;
      bctx.drawImage(off, 0, 0, 520, 520);

      const toPx = function (wx, wz) {
        return {
          x: ((wx + bound) / (bound * 2)) * 520,
          y: ((wz + bound) / (bound * 2)) * 520
        };
      };

      // Subtle coordinate grid every 400m
      bctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      bctx.lineWidth = 1;
      for (let gCoord = -800; gCoord <= 800; gCoord += 400) {
        const p1 = toPx(gCoord, -bound);
        const p2 = toPx(gCoord, bound);
        bctx.beginPath(); bctx.moveTo(p1.x, p1.y); bctx.lineTo(p2.x, p2.y); bctx.stroke();
        const p3 = toPx(-bound, gCoord);
        const p4 = toPx(bound, gCoord);
        bctx.beginPath(); bctx.moveTo(p3.x, p3.y); bctx.lineTo(p4.x, p4.y); bctx.stroke();
      }

      // Main cardinal roads from Capital
      bctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      bctx.lineWidth = 3;
      const cap = toPx(0, 0);
      const nEnd = toPx(0, -680);
      const wEnd = toPx(-680, 0);
      const eEnd = toPx(680, 0);
      bctx.beginPath(); bctx.moveTo(cap.x, cap.y); bctx.lineTo(nEnd.x, nEnd.y); bctx.stroke();
      bctx.beginPath(); bctx.moveTo(cap.x, cap.y); bctx.lineTo(wEnd.x, wEnd.y); bctx.stroke();
      bctx.beginPath(); bctx.moveTo(cap.x, cap.y); bctx.lineTo(eEnd.x, eEnd.y); bctx.stroke();

      // City walls & region labels
      const regions = (G.CONFIG && G.CONFIG.REGIONS) ? G.CONFIG.REGIONS : [];
      const wallPxRadius = (208 / (bound * 2)) * 520;
      regions.forEach(function (reg) {
        const c = toPx(reg.cx, reg.cz);
        bctx.strokeStyle = reg.id === 'sakura' ? 'rgba(251, 191, 36, 0.9)' : 'rgba(255, 255, 255, 0.72)';
        bctx.lineWidth = reg.id === 'sakura' ? 2.5 : 1.6;
        bctx.beginPath();
        bctx.arc(c.x, c.y, wallPxRadius, 0, Math.PI * 2);
        bctx.stroke();

        bctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        bctx.font = 'bold 11px Cairo, sans-serif';
        bctx.textAlign = 'center';
        const tw = bctx.measureText(reg.name).width + 10;
        bctx.fillRect(c.x - tw / 2, c.y + wallPxRadius + 4, tw, 16);
        bctx.fillStyle = '#f8fafc';
        bctx.fillText(reg.name, c.x, c.y + wallPxRadius + 15);
      });

      // Royal Palace marker (0, -155)
      const pal = toPx(0, -155);
      bctx.fillStyle = '#fbbf24';
      bctx.beginPath();
      bctx.arc(pal.x, pal.y, 6, 0, Math.PI * 2);
      bctx.fill();
      bctx.strokeStyle = '#0f172a';
      bctx.lineWidth = 1.5;
      bctx.stroke();
      bctx.font = 'bold 11px Cairo, sans-serif';
      bctx.fillStyle = '#fef08a';
      bctx.fillText('🏰 القصر الملكي', pal.x, pal.y - 10);

      worldMapBaseCanvas = base;
      return base;
    },

    openWorldMapModal: function () {
      const self = this;
      const pPos = G.PlayerEntity ? G.PlayerEntity.pos : { x: 0, y: 0, z: 0 };
      const yaw = G.PlayerEntity ? G.PlayerEntity.yaw : 0;
      const bound = (G.CONFIG && G.CONFIG.WORLD_HALF_SIZE) ? G.CONFIG.WORLD_HALF_SIZE : 1200;
      const biome = G.WorldTerrain ? G.WorldTerrain.getBiomeAt(pPos.x, pPos.z) : null;
      const inPalace = G.WorldProps && G.WorldProps.inPalace;

      const html =
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;font-size:12px;background:rgba(15,23,42,0.7);padding:8px 12px;border-radius:10px;border:1px solid rgba(56,189,248,0.25)">' +
          '<span>📍 الموقع الحالي: <b style="color:#38bdf8">' + (inPalace ? '🏰 داخل القصر الملكي' : (biome ? biome.regionName : 'العالم المفتوح')) + '</b></span>' +
          '<span>الإحداثيات: <b style="color:#fbbf24">X: ' + Math.round(pPos.x) + ' | Z: ' + Math.round(pPos.z) + '</b></span>' +
        '</div>' +
        '<canvas id="world-map-canvas" width="520" height="520"></canvas>' +
        '<div style="display:flex;justify-content:center;flex-wrap:wrap;gap:12px;margin-top:10px;font-size:11px;color:#cbd5e1">' +
          '<span><b style="color:#38bdf8">▲</b> أنت هنا</span>' +
          '<span><b style="color:#fbbf24">🏰</b> القصر الملكي</span>' +
          '<span><b style="color:#a855f7">🧭</b> نقطة سفر (اضغط للانتقال)</span>' +
          '<span><b style="color:#4ade80">●</b> شخصية NPC</span>' +
          '<span><b style="color:#ef4444">●</b> وحش / زعيم</span>' +
        '</div>';

      this.openModal('🗺️ خريطة قارة إيثيريا الكاملة (2400×2400م)', html);

      const canvas = document.getElementById('world-map-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const base = this.buildWorldMapBase();
      ctx.drawImage(base, 0, 0);

      const toPx = function (wx, wz) {
        return {
          x: ((wx + bound) / (bound * 2)) * 520,
          y: ((wz + bound) / (bound * 2)) * 520
        };
      };

      // Unopened chests
      if (G.WorldProps && G.WorldProps.chests) {
        ctx.fillStyle = '#fbbf24';
        G.WorldProps.chests.forEach(function (ch) {
          if (ch.opened) return;
          const pt = toPx(ch.pos.x, ch.pos.z);
          ctx.fillRect(pt.x - 1.5, pt.y - 1.5, 3, 3);
        });
      }

      // NPCs
      if (G.Entities && G.Entities.npcs) {
        ctx.fillStyle = '#4ade80';
        G.Entities.npcs.forEach(function (npc) {
          const pt = toPx(npc.pos.x, npc.pos.z);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Enemies & Bosses
      if (G.Entities && G.Entities.enemies) {
        G.Entities.enemies.forEach(function (en) {
          const pt = toPx(en.pos.x, en.pos.z);
          ctx.fillStyle = en.isBoss ? '#f43f5e' : '#ef4444';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, en.isBoss ? 4.5 : 2.2, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Waypoints (clickable)
      const wpScreens = [];
      if (G.WAYPOINTS) {
        G.WAYPOINTS.forEach(function (wp) {
          const pt = toPx(wp.x, wp.z);
          wpScreens.push({ wp: wp, x: pt.x, y: pt.y });
          ctx.fillStyle = '#a855f7';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });
      }

      // Player marker + facing direction arrow
      const pp = toPx(pPos.x, pPos.z);
      ctx.save();
      ctx.translate(pp.x, pp.y);
      // Outer glow ring
      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      // Rotate arrow: in world space moveDirX = sin(yaw), moveDirZ = cos(yaw)
      // Canvas +X is +wx, +Y is +wz, so angle from -Y (up) is atan2(sin(yaw), -cos(yaw))
      ctx.rotate(Math.atan2(Math.sin(yaw), -Math.cos(yaw)));
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(7, 8);
      ctx.lineTo(0, 4);
      ctx.lineTo(-7, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.font = 'bold 11px Cairo, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('أنت هنا', pp.x, pp.y - 16);

      // Tap/click waypoint to fast travel
      canvas.addEventListener('click', function (ev) {
        const rect = canvas.getBoundingClientRect();
        const cx = ((ev.clientX - rect.left) / rect.width) * 520;
        const cy = ((ev.clientY - rect.top) / rect.height) * 520;
        let hit = null;
        let bestD = 22;
        wpScreens.forEach(function (item) {
          const d = Math.hypot(cx - item.x, cy - item.y);
          if (d < bestD) { bestD = d; hit = item.wp; }
        });
        if (hit && G.PlayerEntity) {
          if (G.WorldProps && G.WorldProps.inPalace && G.WorldProps.exitPalace) {
            G.WorldProps.exitPalace();
          }
          const ty = G.WorldTerrain ? (G.WorldTerrain.getHeightAt(hit.x, hit.z) + 1.2) : 2;
          G.PlayerEntity.pos.set(hit.x, ty, hit.z);
          if (G.WorldProps) {
            G.WorldProps.inCity = Math.hypot(hit.x, hit.z) < 210;
            if (G.WorldProps.applyZoneVisibility) G.WorldProps.applyZoneVisibility();
            if (G.WorldProps.syncCompanionToPlayer) G.WorldProps.syncCompanionToPlayer();
          }
          if (G.VFX) G.VFX.burst(G.PlayerEntity.pos, 0x38bdf8, 22, 9, 0.7);
          self.closeModal();
          self.toast('✦ تم الانتقال السريع إلى: ' + hit.name);
        }
      });
    },

    openMerchantModal: function () {
      const self = this;
      const p = G.state.player;
      const html =
        '<div style="margin-bottom:10px;font-size:13px">الذهب المتاح: <b style="color:#fbbf24">' + p.gold + ' 🪙</b></div>' +
        '<div class="grid-cards">' +
        '<div class="item-card"><b>🧪 جرعة شفاء كبرى</b><span style="font-size:12px;color:#cbd5e1">تستعيد 45% من نقاط الحياة فوراً (لديك: ' + (p.potionsHp || 0) + ')</span><button class="btn-sm" id="buy-hp-pot">شراء (50 🪙)</button></div>' +
        '<div class="item-card"><b>💎 شظية نجم لامعة</b><span style="font-size:12px;color:#cbd5e1">مادة نادرة لتطوير الأسلحة الأسطورية</span><button class="btn-sm" id="buy-shard">شراء (150 🪙)</button></div>' +
        '</div>';
      this.openModal('🧪 متجر التاجرة ميرا للجرعات', html);
      document.getElementById('buy-hp-pot').addEventListener('click', function () {
        if (p.gold < 50) { self.toast('الذهب غير كافٍ!'); return; }
        p.gold -= 50;
        p.potionsHp = (p.potionsHp || 0) + 1;
        G.saveGame();
        self.toast('🧪 اشتريت جرعة شفاء!');
        self.openMerchantModal();
        self.updateHUD();
      });
      document.getElementById('buy-shard').addEventListener('click', function () {
        if (p.gold < 150) { self.toast('الذهب غير كافٍ!'); return; }
        p.gold -= 150;
        p.shards++;
        G.saveGame();
        self.toast('💎 اشتريت شظية نجم!');
        self.openMerchantModal();
        self.updateHUD();
      });
    },

    openTravelModal: function () {
      const self = this;
      let html = '<div class="grid-cards">';
      G.WAYPOINTS.forEach(function (wp) {
        html += '<div class="item-card"><b>🧭 ' + wp.name + '</b>' +
          '<span style="font-size:11px;color:#94a3b8">إحداثيات: (' + wp.x + ', ' + wp.z + ')</span>' +
          '<button class="btn-sm" data-tp-x="' + wp.x + '" data-tp-z="' + wp.z + '" data-tp-name="' + wp.name + '">انتقال فوري ✦</button></div>';
      });
      html += '</div>';
      this.openModal('🧭 السفر السريع عبر العالم', html);
      document.querySelectorAll('[data-tp-x]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const tx = parseFloat(btn.getAttribute('data-tp-x'));
          const tz = parseFloat(btn.getAttribute('data-tp-z'));
          const tname = btn.getAttribute('data-tp-name');
          if (G.PlayerEntity) {
            if (G.WorldProps && G.WorldProps.inPalace && G.WorldProps.exitPalace) G.WorldProps.exitPalace();
            const ty = G.WorldTerrain.getHeightAt(tx, tz) + 1.2;
            G.PlayerEntity.pos.set(tx, ty, tz);
            if (G.WorldProps) {
              G.WorldProps.inCity = Math.hypot(tx, tz) < 210;
              if (G.WorldProps.applyZoneVisibility) G.WorldProps.applyZoneVisibility();
              if (G.WorldProps.syncCompanionToPlayer) G.WorldProps.syncCompanionToPlayer();
            }
            if (G.VFX) G.VFX.burst(G.PlayerEntity.pos, 0x38bdf8, 22, 9, 0.7);
          }
          self.closeModal();
          self.toast('✦ تم الانتقال إلى: ' + tname);
        });
      });
    },

    openStoryModal: function () {
      let html = '<div class="grid-cards">';
      G.STORY_CHAPTERS.forEach(function (ch, idx) {
        const done = idx < G.state.story.chapterIndex;
        const active = idx === G.state.story.chapterIndex;
        html += '<div class="item-card ' + (active ? 'equipped' : '') + '">' +
          '<b>' + ch.title + '</b>' +
          '<span style="font-size:12px;color:#cbd5e1">' + ch.objective + '</span>' +
          (ch.unlockAbility >= 0 ? '<span style="font-size:11px;color:#38bdf8">القدرة المرتبطة: ' + ch.unlockAbilityName + '</span>' : '') +
          '<span style="font-size:11px;color:' + (done ? '#4ade80' : active ? '#fbbf24' : '#94a3b8') + '">' +
          (done ? '✔ مكتمل' : active ? '● قيد التنفيذ' : '🔒 مقفل') + '</span></div>';
      });
      html += '</div>';
      this.openModal('📜 فصول القصة والقدرات المرتبطة', html);
    },

    openForgeModal: function () {
      const self = this;
      let html = '<div style="margin-bottom:10px;font-size:13px">الذهب: <b>' + G.state.player.gold + '</b> 🪙 | شظايا النجوم: <b>' + G.state.player.shards + '</b> 💎</div><div class="grid-cards">';
      G.WEAPONS_DB.forEach(function (w) {
        const owned = G.state.weapons[w.id];
        const eq = G.state.equippedWeaponId === w.id;
        const atk = G.Arsenal.getWeaponAtk(w.id);
        const costGold = owned ? owned.level * 80 : 0;
        const costShards = owned ? Math.max(1, Math.floor(owned.level / 2)) : 0;
        html += '<div class="item-card ' + (eq ? 'equipped' : '') + '">' +
          '<b>' + w.name + '</b>' +
          '<span style="font-size:11px;color:#fbbf24">الندرة: ' + w.rarity + (owned ? ' | مستوى ' + owned.level : '') + '</span>' +
          '<span style="font-size:12px">الهجوم: +' + atk + ' | الحسم: +' + Math.round(w.crit * 100) + '%</span>' +
          '<span style="font-size:11px;color:#94a3b8">' + w.desc + '</span>';
        if (owned) {
          html += '<div style="display:flex;gap:6px;margin-top:6px">' +
            (!eq ? '<button class="btn-sm" data-equip="' + w.id + '">تجهيز</button>' : '<span style="font-size:12px;color:#4ade80">✔ مجهز</span>') +
            '<button class="btn-sm" data-upgrade="' + w.id + '">تطوير (' + costGold + '🪙 ' + costShards + '💎)</button>' +
            '</div>';
        } else {
          html += '<span style="font-size:11px;color:#64748b">🔒 يُفتح من صناديق الكنز في العالم</span>';
        }
        html += '</div>';
      });
      html += '</div>';
      this.openModal('⚔️ حدادة وتطوير الأسلحة', html);

      document.querySelectorAll('[data-equip]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          G.state.equippedWeaponId = btn.getAttribute('data-equip');
          G.saveGame();
          if (G.PlayerEntity) G.PlayerEntity.rebuildMesh();
          self.openForgeModal();
          self.updateHUD();
        });
      });
      document.querySelectorAll('[data-upgrade]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (G.Arsenal.upgradeWeapon(btn.getAttribute('data-upgrade'))) {
            self.toast('⚒️ تم تطوير السلاح بنجاح!');
            self.openForgeModal();
            self.updateHUD();
          } else {
            self.toast('الموارد غير كافية للتطوير!');
          }
        });
      });
    },

    openSkillsModal: function () {
      const self = this;
      let html = '<div style="margin-bottom:10px;font-size:13px">نقاط المهارة المتاحة: <b style="color:#fbbf24">' + G.state.player.skillPoints + '</b></div><div class="grid-cards">';
      G.SKILL_TREE.forEach(function (sk) {
        const lvl = G.state.skills[sk.id] || 0;
        html += '<div class="item-card">' +
          '<b>' + sk.icon + ' ' + sk.name + ' (' + lvl + '/' + sk.max + ')</b>' +
          '<span style="font-size:12px;color:#cbd5e1">' + sk.desc + '</span>' +
          '<button class="btn-sm" data-skillup="' + sk.id + '" ' + (G.state.player.skillPoints <= 0 || lvl >= sk.max ? 'disabled' : '') + '>ترقية (+1)</button>' +
          '</div>';
      });
      html += '</div>';
      this.openModal('✨ شجرة المهارات وتطوير الشخصية', html);

      document.querySelectorAll('[data-skillup]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (G.Arsenal.upgradeSkill(btn.getAttribute('data-skillup'))) {
            self.openSkillsModal();
            self.updateHUD();
          }
        });
      });
    },

    openCharModal: function () {
      const self = this;
      const ap = G.state.player.appearance;
      const html =
        '<div class="grid-cards">' +
        '<div class="item-card"><b>التخصص القتالي</b>' +
        '<select id="char-class-sel" style="padding:8px;border-radius:8px;background:#0f172a;color:#fff;border:1px solid #334155">' +
        Object.values(G.CLASSES).map(function (c) {
          return '<option value="' + c.id + '" ' + (G.state.player.classId === c.id ? 'selected' : '') + '>' + c.name + '</option>';
        }).join('') +
        '</select></div>' +
        '<div class="item-card"><b>تسريحة الشعر الأنمي</b>' +
        '<select id="char-hair-sel" style="padding:8px;border-radius:8px;background:#0f172a;color:#fff;border:1px solid #334155">' +
        '<option value="spiky" ' + (ap.hairStyle === 'spiky' ? 'selected' : '') + '>شعر شونين شائك</option>' +
        '<option value="ponytail" ' + (ap.hairStyle === 'ponytail' ? 'selected' : '') + '>ذيل حصان طويل</option>' +
        '<option value="twintails" ' + (ap.hairStyle === 'twintails' ? 'selected' : '') + '>ضفيرتان جانبيتان</option>' +
        '<option value="noble" ' + (ap.hairStyle === 'noble' ? 'selected' : '') + '>تصفيفة نبيلة</option>' +
        '</select></div>' +
        '<div class="item-card"><b>لون الشعر والعيون والزي</b>' +
        '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
        '<label>الشعر <input type="color" id="col-hair" value="' + ap.hairColor + '"></label>' +
        '<label>العيون <input type="color" id="col-eye" value="' + ap.eyeColor + '"></label>' +
        '<label>الزي <input type="color" id="col-outfit" value="' + ap.outfitColor + '"></label>' +
        '<label>الوشاح <input type="color" id="col-cape" value="' + ap.capeColor + '"></label>' +
        '</div></div>' +
        '</div><div style="margin-top:14px;text-align:left"><button class="btn-primary" id="btn-save-char" type="button">حفظ وتطبيق المظهر</button></div>';
      this.openModal('🎨 بناء وتخصيص الشخصية', html);

      document.getElementById('btn-save-char').addEventListener('click', function () {
        G.state.player.classId = document.getElementById('char-class-sel').value;
        ap.hairStyle = document.getElementById('char-hair-sel').value;
        ap.hairColor = document.getElementById('col-hair').value;
        ap.eyeColor = document.getElementById('col-eye').value;
        ap.outfitColor = document.getElementById('col-outfit').value;
        ap.capeColor = document.getElementById('col-cape').value;
        G.saveGame();
        if (G.PlayerEntity) G.PlayerEntity.rebuildMesh();
        self.updateHUD();
        self.closeModal();
        self.toast('✨ تم تحديث مظهر الشخصية ثلاثية الأبعاد!');
      });
    },

    openHubModal: function () {
      const self = this;
      const html =
        '<div class="hub-grid">' +
          '<button class="hub-card" id="hub-map" type="button"><span class="hub-card-icon">🗺️</span><span class="hub-card-title">خريطة العالم</span><span class="hub-card-sub">مواقع المدن والسفر</span></button>' +
          '<button class="hub-card" id="hub-story" type="button"><span class="hub-card-icon">📜</span><span class="hub-card-title">القصة والمهام</span><span class="hub-card-sub">تقدم الفصول</span></button>' +
          '<button class="hub-card" id="hub-forge" type="button"><span class="hub-card-icon">⚔️</span><span class="hub-card-title">الحداد والأسلحة</span><span class="hub-card-sub">تطوير وتجهيز</span></button>' +
          '<button class="hub-card" id="hub-skills" type="button"><span class="hub-card-icon">✨</span><span class="hub-card-title">شجرة المهارات</span><span class="hub-card-sub">نقاط المهارة: ' + (G.state.player.skillPoints || 0) + '</span></button>' +
          '<button class="hub-card" id="hub-travel" type="button"><span class="hub-card-icon">🧭</span><span class="hub-card-title">السفر السريع</span><span class="hub-card-sub">الانتقال الفوري</span></button>' +
          '<button class="hub-card" id="hub-char" type="button"><span class="hub-card-icon">🎨</span><span class="hub-card-title">الشخصية</span><span class="hub-card-sub">التخصص والمظهر</span></button>' +
        '</div>';
      this.openModal('☰ قائمة المغامرة', html);

      document.getElementById('hub-map').addEventListener('click', function () { self.openWorldMapModal(); });
      document.getElementById('hub-story').addEventListener('click', function () { self.openStoryModal(); });
      document.getElementById('hub-forge').addEventListener('click', function () { self.openForgeModal(); });
      document.getElementById('hub-skills').addEventListener('click', function () { self.openSkillsModal(); });
      document.getElementById('hub-travel').addEventListener('click', function () { self.openTravelModal(); });
      document.getElementById('hub-char').addEventListener('click', function () { self.openCharModal(); });
    },

    openSettingsModal: function () {
      const self = this;
      if (!G.state.graphics) {
        G.state.graphics = { fpsLimit: 60, resolutionScale: 1.0, motionBlur: 0.35, bloom: true, bloomStrength: 0.25, shadows: 'medium', waterReflection: true, viewDistance: 2, showFps: true };
      }
      const gfx = G.state.graphics;

      const html =
        '<div class="gfx-preset-bar">' +
          '<button class="gfx-preset-btn ' + (G.state.quality === 'low' ? 'active' : '') + '" data-preset="low" type="button">🚀 أداء 60 FPS</button>' +
          '<button class="gfx-preset-btn ' + (G.state.quality === 'medium' ? 'active' : '') + '" data-preset="medium" type="button">⚖️ متوازن</button>' +
          '<button class="gfx-preset-btn ' + (G.state.quality === 'high' ? 'active' : '') + '" data-preset="high" type="button">💎 جرافيكس فائق Ultra</button>' +
        '</div>' +
        '<div class="gfx-grid">' +
          '<div class="gfx-row">' +
            '<label><span>⚡ حد الفريمات (FPS Limit)</span></label>' +
            '<select id="gfx-fps" class="gfx-select">' +
              '<option value="60" ' + (gfx.fpsLimit === 60 ? 'selected' : '') + '>60 FPS (سلس وثابت)</option>' +
              '<option value="45" ' + (gfx.fpsLimit === 45 ? 'selected' : '') + '>45 FPS (متوازن)</option>' +
              '<option value="30" ' + (gfx.fpsLimit === 30 ? 'selected' : '') + '>30 FPS (توفير البطارية)</option>' +
              '<option value="0" ' + (gfx.fpsLimit === 0 ? 'selected' : '') + '>غير محدود (أقصى أداء)</option>' +
            '</select>' +
          '</div>' +
          '<div class="gfx-row">' +
            '<label><span>🖥️ دقة العرض والنعومة (Resolution)</span></label>' +
            '<select id="gfx-res" class="gfx-select">' +
              '<option value="0.5" ' + (gfx.resolutionScale === 0.5 ? 'selected' : '') + '>50% (سريع جداً)</option>' +
              '<option value="0.75" ' + (gfx.resolutionScale === 0.75 ? 'selected' : '') + '>75% (ناعم وخفيف)</option>' +
              '<option value="1" ' + (gfx.resolutionScale === 1.0 ? 'selected' : '') + '>100% (دقة الشاشة الأصلية)</option>' +
              '<option value="1.25" ' + (gfx.resolutionScale >= 1.15 ? 'selected' : '') + '>125% (فائق الوضوح HD)</option>' +
            '</select>' +
          '</div>' +
          '<div class="gfx-row">' +
            '<label><span>💨 ضبابية الحركة (Motion Blur)</span></label>' +
            '<select id="gfx-mblur" class="gfx-select">' +
              '<option value="0" ' + ((gfx.motionBlur || 0) === 0 ? 'selected' : '') + '>إيقاف (Off)</option>' +
              '<option value="0.35" ' + (gfx.motionBlur > 0 && gfx.motionBlur <= 0.45 ? 'selected' : '') + '>خفيف (سينمائي ناعم)</option>' +
              '<option value="0.65" ' + (gfx.motionBlur > 0.45 && gfx.motionBlur <= 0.8 ? 'selected' : '') + '>متوسط</option>' +
              '<option value="1" ' + (gfx.motionBlur > 0.8 ? 'selected' : '') + '>عالي (أكشن سريع)</option>' +
            '</select>' +
          '</div>' +
          '<div class="gfx-row">' +
            '<label><span>🌑 جودة الظلال (Shadows)</span></label>' +
            '<select id="gfx-shadows" class="gfx-select">' +
              '<option value="off" ' + (gfx.shadows === 'off' ? 'selected' : '') + '>إيقاف (أعلى فريمات)</option>' +
              '<option value="low" ' + (gfx.shadows === 'low' ? 'selected' : '') + '>منخفضة</option>' +
              '<option value="medium" ' + (gfx.shadows === 'medium' ? 'selected' : '') + '>متوسطة ناعمة</option>' +
              '<option value="high" ' + (gfx.shadows === 'high' ? 'selected' : '') + '>عالية الدقة</option>' +
            '</select>' +
          '</div>' +
          '<div class="gfx-row">' +
            '<label><span>✨ توهج الإضاءة (Bloom)</span><span id="gfx-bloom-val">' + (gfx.bloom ? Math.round((gfx.bloomStrength || 0.25) * 100) + '%' : 'مغلق') + '</span></label>' +
            '<div style="display:flex;gap:8px;align-items:center">' +
              '<input type="checkbox" id="gfx-bloom-on" ' + (gfx.bloom ? 'checked' : '') + '>' +
              '<input type="range" id="gfx-bloom-str" class="gfx-range" min="0.05" max="0.8" step="0.05" value="' + (gfx.bloomStrength || 0.25) + '">' +
            '</div>' +
          '</div>' +
          '<div class="gfx-row">' +
            '<label><span>🔭 مدى الرؤية (View Distance)</span></label>' +
            '<select id="gfx-view" class="gfx-select">' +
              '<option value="1" ' + (gfx.viewDistance === 1 ? 'selected' : '') + '>قريب (خفيف جداً)</option>' +
              '<option value="2" ' + (gfx.viewDistance === 2 ? 'selected' : '') + '>متوسط (موصى به)</option>' +
              '<option value="3" ' + (gfx.viewDistance === 3 ? 'selected' : '') + '>بعيد (أفق كامل)</option>' +
            '</select>' +
          '</div>' +
          '<div class="gfx-row">' +
            '<label><span>📊 خيارات إضافية</span></label>' +
            '<div style="display:flex;flex-direction:column;gap:6px;font-size:12px">' +
              '<label style="justify-content:flex-start;gap:8px"><input type="checkbox" id="gfx-showfps" ' + (gfx.showFps !== false ? 'checked' : '') + '> إظهار عداد الفريمات (FPS)</label>' +
              '<label style="justify-content:flex-start;gap:8px"><input type="checkbox" id="gfx-water" ' + (gfx.waterReflection !== false ? 'checked' : '') + '> انعكاسات الماء الواقعية</label>' +
            '</div>' +
          '</div>' +
          '<div class="gfx-row">' +
            '<label><span>💾 الحفظ والبيانات</span></label>' +
            '<div style="display:flex;gap:6px">' +
              '<button class="btn-sm" id="btn-manual-save" style="flex:1">حفظ التقدم 💾</button>' +
              '<button class="btn-sm" id="btn-reset-save" style="flex:1;background:#dc2626">لعبة جديدة ↺</button>' +
            '</div>' +
          '</div>' +
        '</div>';

      this.openModal('⚙️ إعدادات الجرافيكس والأداء الاحترافية', html);

      const applyAndSave = function () {
        G.saveGame();
        if (G.applyGraphicsSettings) G.applyGraphicsSettings();
      };

      document.querySelectorAll('[data-preset]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const p = btn.getAttribute('data-preset');
          G.state.quality = p;
          if (G.applyQualityPreset) G.applyQualityPreset(p);
          G.saveGame();
          self.openSettingsModal();
          self.toast('✨ تم تطبيق نمط: ' + (p === 'high' ? 'جرافيكس فائق' : p === 'low' ? 'أداء 60 FPS' : 'متوازن'));
        });
      });

      document.getElementById('gfx-fps').addEventListener('change', function (e) {
        gfx.fpsLimit = parseInt(e.target.value, 10);
        applyAndSave();
      });
      document.getElementById('gfx-res').addEventListener('change', function (e) {
        gfx.resolutionScale = parseFloat(e.target.value);
        applyAndSave();
      });
      document.getElementById('gfx-mblur').addEventListener('change', function (e) {
        gfx.motionBlur = parseFloat(e.target.value);
        applyAndSave();
      });
      document.getElementById('gfx-shadows').addEventListener('change', function (e) {
        gfx.shadows = e.target.value;
        applyAndSave();
      });
      document.getElementById('gfx-view').addEventListener('change', function (e) {
        gfx.viewDistance = parseInt(e.target.value, 10);
        applyAndSave();
      });
      document.getElementById('gfx-bloom-on').addEventListener('change', function (e) {
        gfx.bloom = e.target.checked;
        document.getElementById('gfx-bloom-val').textContent = gfx.bloom ? Math.round((gfx.bloomStrength || 0.25) * 100) + '%' : 'مغلق';
        applyAndSave();
      });
      document.getElementById('gfx-bloom-str').addEventListener('input', function (e) {
        gfx.bloomStrength = parseFloat(e.target.value);
        document.getElementById('gfx-bloom-val').textContent = gfx.bloom ? Math.round(gfx.bloomStrength * 100) + '%' : 'مغلق';
        applyAndSave();
      });
      document.getElementById('gfx-showfps').addEventListener('change', function (e) {
        gfx.showFps = e.target.checked;
        applyAndSave();
      });
      document.getElementById('gfx-water').addEventListener('change', function (e) {
        gfx.waterReflection = e.target.checked;
        applyAndSave();
      });
      document.getElementById('btn-manual-save').addEventListener('click', function () {
        G.saveGame();
        self.toast('💾 تم حفظ التقدم والإعدادات!');
      });
      document.getElementById('btn-reset-save').addEventListener('click', function () {
        G.resetGame();
        window.location.reload();
      });
    }
  };
})();
