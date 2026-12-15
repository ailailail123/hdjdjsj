(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  function disposeObject3D(root, scene) {
    if (!root) return;
    if (scene) scene.remove(root);
    root.traverse(function (obj) {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(function (m) { m.dispose(); });
        else obj.material.dispose();
      }
    });
  }

  const ARCHETYPES = {
    stalker: { name: 'مترصد الظل', hp: 90, atk: 14, speed: 6.4, range: 2.3, color: 0xa855f7, xp: 35, gold: 25 },
    golem: { name: 'عملاق الجمر', hp: 190, atk: 24, speed: 3.6, range: 3.4, color: 0xf97316, xp: 65, gold: 45 },
    frost: { name: 'ساحرة الصقيع', hp: 110, atk: 18, speed: 4.5, range: 11.0, color: 0x38bdf8, xp: 55, gold: 40 },
    valkyrie: { name: 'فالكيري السماء', hp: 150, atk: 22, speed: 7.4, range: 3.0, color: 0xfacc15, xp: 75, gold: 55 },
    boss: { name: 'لورد الهاوية مالاكور', hp: 900, atk: 34, speed: 5.2, range: 4.4, color: 0xf43f5e, xp: 400, gold: 350 }
  };

  G.Entities = {
    scene: null,
    npcs: [],
    companion: null,
    enemies: [],
    projectiles: [],
    telegraphs: [],
    spawnTimer: 0,
    bossSpawned: false,

    init: function (scene) {
      this.scene = scene;

      // 1. Mentor Kairos at Central Shrine Plaza
      const kairosRig = G.CharacterBuilder.buildAnimeHero(
        { hairStyle: 'noble', hairColor: '#e2e8f0', eyeColor: '#fbbf24', outfitColor: '#1e3a8a', capeColor: '#f59e0b', skinColor: '#fde0c8' },
        { color: 0xfbbf24, type: 'staff' }, 5
      );
      kairosRig.root.position.set(0, 0.25, -17);
      scene.add(kairosRig.root);
      this.npcs.push({ id: 'kairos', name: 'المعلم كايروس', pos: kairosRig.root.position, rig: kairosRig });

      // 2. Blacksmith Garon at Forge District
      const smithRig = G.CharacterBuilder.buildAnimeHero(
        { hairStyle: 'spiky', hairColor: '#7c2d12', eyeColor: '#f97316', outfitColor: '#334155', capeColor: '#b91c1c', skinColor: '#f5c3a6' },
        { color: 0xf97316, type: 'greatsword' }, 4
      );
      smithRig.root.position.set(-18, 0.25, -8);
      smithRig.root.rotation.y = Math.PI * 0.45;
      scene.add(smithRig.root);
      this.npcs.push({ id: 'blacksmith', name: 'الحدّاد غارون', pos: smithRig.root.position, rig: smithRig });

      // 3. Potion Merchant Mira at Market District
      const merchRig = G.CharacterBuilder.buildAnimeHero(
        { hairStyle: 'ponytail', hairColor: '#db2777', eyeColor: '#10b981', outfitColor: '#9d174d', capeColor: '#f472b6', skinColor: '#fde0c8' },
        { color: 0x10b981, type: 'staff' }, 3
      );
      merchRig.root.position.set(16, 0.25, -8);
      merchRig.root.rotation.y = -Math.PI * 0.45;
      scene.add(merchRig.root);
      this.npcs.push({ id: 'merchant', name: 'التاجرة ميرا', pos: merchRig.root.position, rig: merchRig });

      // 4. Guard Captain Leon at Training Arena
      const capRig = G.CharacterBuilder.buildAnimeHero(
        { hairStyle: 'spiky', hairColor: '#ca8a04', eyeColor: '#38bdf8', outfitColor: '#0f766e', capeColor: '#fbbf24', skinColor: '#fde0c8' },
        { color: 0x38bdf8, type: 'greatsword' }, 5
      );
      capRig.root.position.set(18, 0.25, -28);
      capRig.root.rotation.y = -Math.PI * 0.35;
      scene.add(capRig.root);
      this.npcs.push({ id: 'captain', name: 'القائد ليون', pos: capRig.root.position, rig: capRig });

      // 5. Custom AI Companion (loaded from js/custom_characters.js)
      const lyraRig = G.CustomCharLoader.buildSlot('companion', scene);
      lyraRig.root.position.set(4, 0.25, 8);
      this.companion = {
        name: 'ليرا',
        rig: lyraRig,
        pos: lyraRig.root.position,
        cooldown: 0,
        healCooldown: 0,
        walkPhase: 0
      };

      // Spawn initial enemies outside the 4 City Gates (radius > 104m)
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        this.spawnEnemyAt(Math.cos(ang) * 245, Math.sin(ang) * 245);
      }
    },

    spawnEnemyAt: function (x, z, forcedType) {
      if (!this.scene || this.enemies.length >= 14) return;
      const regInfo = G.WorldTerrain.getNearestRegion(x, z);
      if (regInfo.dist < 225 && forcedType !== 'boss') return;
      const y = G.WorldTerrain.getHeightAt(x, z);
      if (y < -0.5) return;

      const rid = regInfo.region.id;
      const types = rid === 'snow' || rid === 'crystal' ? ['frost', 'valkyrie'] :
                    rid === 'desert' || rid === 'volcanic' ? ['golem', 'stalker'] : ['stalker', 'valkyrie', 'golem'];
      const type = forcedType || types[Math.floor(Math.random() * types.length)];
      const def = ARCHETYPES[type];
      const rig = G.CharacterBuilder.buildEnemyModel(type);
      rig.root.position.set(x, y, z);
      this.scene.add(rig.root);

      const lvlScale = 1 + (G.state.player.level - 1) * 0.15;
      this.enemies.push({
        type: type,
        name: def.name,
        isBoss: type === 'boss',
        rig: rig,
        pos: rig.root.position,
        homePos: new THREE.Vector3(x, y, z),
        hp: Math.round(def.hp * lvlScale),
        maxHp: Math.round(def.hp * lvlScale),
        atk: Math.round(def.atk * lvlScale),
        speed: def.speed,
        range: def.range,
        color: def.color,
        xp: def.xp,
        gold: def.gold,
        aiState: 'IDLE',
        attackCooldown: 0.4,
        bossPhase2: false,
        walkPhase: Math.random() * 6
      });
    },

    spawnEnemyNearPlayer: function (playerPos, minRadius, forcedType) {
      const ang = Math.random() * Math.PI * 2;
      const dist = (minRadius || 24) + Math.random() * 18;
      const x = playerPos.x + Math.cos(ang) * dist;
      const z = playerPos.z + Math.sin(ang) * dist;
      this.spawnEnemyAt(x, z, forcedType);
    },

    spawnTelegraph: function (pos, radius, duration, dmg) {
      if (!this.scene) return;
      const geo = new THREE.RingGeometry(0.3, radius, 28);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos.x, pos.y + 0.12, pos.z);
      mesh.rotation.x = -Math.PI / 2;
      this.scene.add(mesh);
      this.telegraphs.push({
        mesh: mesh,
        pos: pos.clone(),
        radius: radius,
        timer: duration,
        maxTimer: duration,
        dmg: dmg
      });
    },

    hasActiveTelegraphNear: function (pos) {
      for (let i = 0; i < this.telegraphs.length; i++) {
        const t = this.telegraphs[i];
        if (t.pos.distanceTo(pos) <= t.radius + 1.2) return true;
      }
      return false;
    },

    spawnBoss: function (playerPos) {
      if (this.bossSpawned) return;
      this.bossSpawned = true;
      const bx = Math.hypot(playerPos.x, playerPos.z) > 105 ? playerPos.x + 18 : 0;
      const bz = Math.hypot(playerPos.x, playerPos.z) > 105 ? playerPos.z - 18 : -118;
      this.spawnEnemyAt(bx, bz, 'boss');
      if (G.UI) G.UI.showStoryBanner('تحذير زعيم!', 'ظهر لورد الهاوية مالاكور خارج البوابة الشمالية!');
    },

    getNearestNpc: function (pos, maxDist) {
      for (let i = 0; i < this.npcs.length; i++) {
        const n = this.npcs[i];
        if (n.pos.distanceTo(pos) < (maxDist || 4.5)) return n;
      }
      return null;
    },

    damageEnemy: function (enemy, dmg, isCrit) {
      if (!enemy || enemy.hp <= 0) return;
      enemy.hp -= dmg;
      enemy.aiState = 'CHASE'; // Aggro immediately if attacked!
      if (G.VFX) {
        G.VFX.burst(enemy.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), isCrit ? 0xfbbf24 : enemy.color, 10, 6, 0.45);
        G.VFX.spawnDamageText(enemy.pos, (isCrit ? '💥 ' : '') + dmg, isCrit ? '#fbbf24' : '#ffffff');
      }
      if (G.Audio) G.Audio.hit();

      if (enemy.isBoss && !enemy.bossPhase2 && enemy.hp > 0 && enemy.hp < enemy.maxHp * 0.5) {
        enemy.bossPhase2 = true;
        enemy.speed *= 1.25;
        if (G.VFX) G.VFX.shockwave(enemy.pos, 0xf43f5e, 9.0);
        if (G.UI) G.UI.toast('🔥 دخل لورد الهاوية في طور الغضب!');
        this.spawnEnemyAt(enemy.pos.x + 5, enemy.pos.z + 5, 'stalker');
      }

      if (enemy.hp <= 0) {
        disposeObject3D(enemy.rig.root, this.scene);
        if (G.VFX) G.VFX.shockwave(enemy.pos, enemy.color, enemy.isBoss ? 8 : 4);
        G.state.player.gold += enemy.gold;
        if (G.Combat) G.Combat.gainXp(enemy.xp);
        G.StoryManager.recordKill(enemy.isBoss);
        if (enemy.isBoss) {
          this.bossSpawned = false;
          const bossHud = document.getElementById('boss-hud');
          if (bossHud) bossHud.classList.add('hidden');
        }
        const idx = this.enemies.indexOf(enemy);
        if (idx !== -1) this.enemies.splice(idx, 1);
      }
    },

    fireProjectile: function (origin, dir, speed, colorHex, dmg, fromPlayer) {
      if (!this.scene) return;
      const geo = new THREE.OctahedronGeometry(0.28, 0);
      const mat = new THREE.MeshBasicMaterial({ color: colorHex });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      this.scene.add(mesh);
      this.projectiles.push({
        mesh: mesh,
        vel: dir.clone().normalize().multiplyScalar(speed),
        life: 2.2,
        dmg: dmg,
        color: colorHex,
        fromPlayer: fromPlayer
      });
    },

    update: function (dt, playerPos, timeSec) {
      if (!playerPos) return;

      for (let i = 0; i < this.npcs.length; i++) {
        G.CharacterBuilder.animateBlink(this.npcs[i].rig, timeSec + i * 0.9);
      }

      if (!G.StoryManager.isStoryCompleted()) {
        const ch = G.StoryManager.getCurrentChapter();
        if (ch.type === 'boss' && !this.bossSpawned) {
          this.spawnBoss(playerPos);
        }
      }

      this.spawnTimer += dt;
      if (this.spawnTimer > 4.0) {
        this.spawnTimer = 0;
        if (this.enemies.length < 10 && G.WorldTerrain.getNearestRegion(playerPos.x, playerPos.z).dist > 200) {
          this.spawnEnemyNearPlayer(playerPos, 24);
        }
      }

      for (let i = this.telegraphs.length - 1; i >= 0; i--) {
        const t = this.telegraphs[i];
        t.timer -= dt;
        const progress = 1 - Math.max(0, t.timer / t.maxTimer);
        t.mesh.material.opacity = 0.35 + progress * 0.55;
        if (t.timer <= 0) {
          if (G.VFX) {
            G.VFX.shockwave(t.pos, 0xef4444, t.radius);
            G.VFX.burst(t.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xf97316, 18, 8, 0.5);
          }
          if (playerPos.distanceTo(t.pos) <= t.radius && G.Combat) {
            G.Combat.damagePlayer(t.dmg);
          }
          this.scene.remove(t.mesh);
          t.mesh.geometry.dispose();
          t.mesh.material.dispose();
          this.telegraphs.splice(i, 1);
        }
      }

      if (this.companion) {
        const c = this.companion;
        G.CharacterBuilder.animateBlink(c.rig, timeSec + 1.1);
        const followTarget = new THREE.Vector3(playerPos.x - 2.6, playerPos.y, playerPos.z - 2.2);
        const distToPlayer = c.pos.distanceTo(followTarget);
        c.isMoving = distToPlayer > 1.8;
        c.moveMag = distToPlayer > 7 ? 0.95 : 0.45;
        if (c.isMoving) {
          const dir = followTarget.clone().sub(c.pos);
          dir.y = 0;
          dir.normalize();
          const spd = distToPlayer > 12 ? 14 : (distToPlayer > 7 ? 9.5 : 5.2);
          c.pos.addScaledVector(dir, spd * dt);
          c.rig.root.rotation.y = Math.atan2(dir.x, dir.z);
          c.walkPhase += dt * (distToPlayer > 7 ? 11.5 : 6.8);
          if (c.rig.leftLegPivot) {
            const cs = Math.sin(c.walkPhase);
            c.rig.leftLegPivot.rotation.x = cs * 0.55;
            c.rig.rightLegPivot.rotation.x = -cs * 0.55;
            if (c.rig.leftKneePivot) c.rig.leftKneePivot.rotation.x = Math.max(0, -cs * 0.6);
            if (c.rig.rightKneePivot) c.rig.rightKneePivot.rotation.x = Math.max(0, cs * 0.6);
            if (c.rig.hairPivot) c.rig.hairPivot.rotation.x = 0.12 + Math.sin(c.walkPhase * 2) * 0.05;
          }
        } else {
          if (c.rig.leftLegPivot) {
            c.rig.leftLegPivot.rotation.x *= 0.85;
            c.rig.rightLegPivot.rotation.x *= 0.85;
            if (c.rig.leftKneePivot) c.rig.leftKneePivot.rotation.x *= 0.85;
            if (c.rig.rightKneePivot) c.rig.rightKneePivot.rotation.x *= 0.85;
            if (c.rig.hairPivot) c.rig.hairPivot.rotation.x = Math.sin(timeSec * 1.8) * 0.03;
          }
        }
        c.pos.y = G.WorldProps.getWalkableHeightAt(c.pos.x, c.pos.z);

        if (c.healCooldown > 0) c.healCooldown -= dt;
        const stats = G.Arsenal.getTotalStats();
        if (c.healCooldown <= 0 && G.state.player.hp < stats.maxHp * 0.45) {
          c.healCooldown = 12.0;
          const healAmt = Math.round(stats.maxHp * 0.25);
          G.state.player.hp = Math.min(stats.maxHp, G.state.player.hp + healAmt);
          if (G.VFX) {
            G.VFX.burst(playerPos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x4ade80, 16, 7, 0.6);
            G.VFX.spawnDamageText(playerPos, '💚 +' + healAmt, '#4ade80');
          }
        }

        c.cooldown -= dt;
        if (c.cooldown <= 0 && this.enemies.length > 0) {
          let nearest = null;
          let minD = 16;
          for (let i = 0; i < this.enemies.length; i++) {
            if (this.enemies[i].aiState !== 'CHASE') continue;
            const d = this.enemies[i].pos.distanceTo(c.pos);
            if (d < minD) { minD = d; nearest = this.enemies[i]; }
          }
          if (nearest) {
            c.cooldown = 2.6;
            const aim = nearest.pos.clone().sub(c.pos);
            aim.y = 0;
            this.fireProjectile(c.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), aim, 18, 0x38bdf8, 14 + G.state.player.level * 2, true);
          }
        }
      }

      // Tethered Aggro & Leash AI: Attack when player enters range, disengage & return home when player leaves!
      let activeBoss = null;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const distToPlayer = e.pos.distanceTo(playerPos);
        const distFromHome = e.pos.distanceTo(e.homePos);

        if (distToPlayer > 110 && !e.isBoss) {
          disposeObject3D(e.rig.root, this.scene);
          this.enemies.splice(i, 1);
          continue;
        }

        if (e.isBoss) activeBoss = e;
        if (e.attackCooldown > 0) e.attackCooldown -= dt;

        const aggroDist = e.isBoss ? 28.0 : 16.5;
        const leashDist = e.isBoss ? 55.0 : 28.0;

        if (e.aiState === 'IDLE') {
          if (distToPlayer <= aggroDist) {
            e.aiState = 'CHASE';
          }
        } else if (e.aiState === 'CHASE') {
          if (distFromHome > leashDist || distToPlayer > aggroDist + 9.0) {
            e.aiState = 'RETURN';
          }
        } else if (e.aiState === 'RETURN') {
          if (distFromHome < 2.0) {
            e.aiState = 'IDLE';
            e.hp = e.maxHp; // Reset HP when back at territory
          } else if (distToPlayer <= aggroDist * 0.7 && distFromHome < leashDist * 0.6) {
            e.aiState = 'CHASE';
          }
        }

        if (e.aiState === 'RETURN') {
          const toHome = e.homePos.clone().sub(e.pos);
          toHome.y = 0;
          if (toHome.length() > 0.1) {
            toHome.normalize();
            e.pos.addScaledVector(toHome, e.speed * 1.15 * dt);
            e.rig.root.rotation.y = Math.atan2(toHome.x, toHome.z);
            e.walkPhase += dt * 8;
            if (e.rig.leftLegPivot) {
              e.rig.leftLegPivot.rotation.x = Math.sin(e.walkPhase) * 0.5;
              e.rig.rightLegPivot.rotation.x = -Math.sin(e.walkPhase) * 0.5;
            }
          }
        } else if (e.aiState === 'CHASE') {
          const toPlayer = playerPos.clone().sub(e.pos);
          toPlayer.y = 0;
          const dFlat = toPlayer.length();
          if (dFlat > 0.01) toPlayer.normalize();
          e.rig.root.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);

          if (e.type === 'frost' && dFlat < 5.5) {
            e.pos.addScaledVector(toPlayer, -e.speed * 0.7 * dt);
          } else if (dFlat > e.range * 0.85) {
            e.pos.addScaledVector(toPlayer, e.speed * dt);
            e.walkPhase += dt * 8;
            if (e.rig.leftLegPivot) {
              e.rig.leftLegPivot.rotation.x = Math.sin(e.walkPhase) * 0.5;
              e.rig.rightLegPivot.rotation.x = -Math.sin(e.walkPhase) * 0.5;
            }
          } else if (e.attackCooldown <= 0) {
            e.attackCooldown = e.isBoss ? (e.bossPhase2 ? 1.5 : 2.1) : 2.1;
            if (e.type === 'golem' || e.isBoss) {
              this.spawnTelegraph(playerPos, e.isBoss ? 5.2 : 4.0, 0.85, e.atk);
              if (e.isBoss) {
                this.fireProjectile(e.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), toPlayer, 15, e.color, e.atk, false);
              }
            } else if (e.type === 'frost') {
              this.fireProjectile(e.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), toPlayer, 15, e.color, e.atk, false);
            } else {
              if (G.VFX) G.VFX.slashArc(e.pos, e.rig.root.rotation.y, e.color, 0.9);
              if (distToPlayer <= e.range + 0.9 && G.Combat) {
                G.Combat.damagePlayer(e.atk);
              }
            }
          }
        } else {
          // IDLE stance
          if (e.rig.leftLegPivot) {
            e.rig.leftLegPivot.rotation.x *= 0.85;
            e.rig.rightLegPivot.rotation.x *= 0.85;
          }
        }
        e.pos.y = G.WorldTerrain.getHeightAt(e.pos.x, e.pos.z);
      }

      const bossHud = document.getElementById('boss-hud');
      if (bossHud) {
        if (activeBoss) {
          bossHud.classList.remove('hidden');
          const fill = document.getElementById('boss-hp-fill');
          if (fill) fill.style.width = Math.max(0, (activeBoss.hp / activeBoss.maxHp) * 100) + '%';
        } else {
          bossHud.classList.add('hidden');
        }
      }

      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.life -= dt;
        pr.mesh.position.addScaledVector(pr.vel, dt);
        pr.mesh.rotation.y += dt * 8;
        let hit = false;

        if (pr.fromPlayer) {
          for (let j = 0; j < this.enemies.length; j++) {
            const en = this.enemies[j];
            if (en.pos.distanceTo(pr.mesh.position) < (en.isBoss ? 2.4 : 1.6)) {
              this.damageEnemy(en, pr.dmg, false);
              hit = true;
              break;
            }
          }
        } else {
          if (playerPos.distanceTo(pr.mesh.position) < 1.35) {
            if (G.Combat) G.Combat.damagePlayer(pr.dmg);
            hit = true;
          }
        }

        if (hit || pr.life <= 0) {
          this.scene.remove(pr.mesh);
          pr.mesh.geometry.dispose();
          pr.mesh.material.dispose();
          this.projectiles.splice(i, 1);
        }
      }
    }
  };
})();
