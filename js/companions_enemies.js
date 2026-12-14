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
    stalker: { name: 'مترصد الظل', hp: 90, atk: 14, speed: 6.2, range: 2.3, color: 0xa855f7, xp: 35, gold: 25 },
    golem: { name: 'عملاق الجمر', hp: 190, atk: 24, speed: 3.4, range: 3.2, color: 0xf97316, xp: 65, gold: 45 },
    frost: { name: 'ساحرة الصقيع', hp: 110, atk: 18, speed: 4.5, range: 11.0, color: 0x38bdf8, xp: 55, gold: 40 },
    valkyrie: { name: 'فالكيري السماء', hp: 150, atk: 22, speed: 7.4, range: 3.0, color: 0xfacc15, xp: 75, gold: 55 },
    boss: { name: 'لورد الهاوية مالاكور', hp: 900, atk: 34, speed: 5.2, range: 4.2, color: 0xf43f5e, xp: 400, gold: 350 }
  };

  G.Entities = {
    scene: null,
    npcs: [],
    companion: null,
    enemies: [],
    projectiles: [],
    spawnTimer: 0,
    bossSpawned: false,

    init: function (scene) {
      this.scene = scene;
      const kairosRig = G.CharacterBuilder.buildAnimeHero(
        { hairStyle: 'noble', hairColor: '#e2e8f0', eyeColor: '#fbbf24', outfitColor: '#1e3a8a', capeColor: '#f59e0b', skinColor: '#fde0c8' },
        { color: 0xfbbf24, type: 'staff' },
        5
      );
      const kx = 0, kz = -4;
      const ky = G.WorldTerrain.getHeightAt(kx, kz);
      kairosRig.root.position.set(kx, ky, kz);
      scene.add(kairosRig.root);
      this.npcs.push({
        id: 'kairos',
        name: 'المعلم كايروس',
        pos: kairosRig.root.position,
        rig: kairosRig
      });

      const lyraRig = G.CharacterBuilder.buildAnimeHero(
        { hairStyle: 'twintails', hairColor: '#f472b6', eyeColor: '#38bdf8', outfitColor: '#0284c7', capeColor: '#ec4899', skinColor: '#fde0c8' },
        { color: 0x38bdf8, type: 'staff' },
        4
      );
      lyraRig.root.position.set(3, G.WorldTerrain.getHeightAt(3, 5), 5);
      scene.add(lyraRig.root);
      this.companion = {
        name: 'ليرا',
        rig: lyraRig,
        pos: lyraRig.root.position,
        cooldown: 0,
        healCooldown: 0,
        walkPhase: 0
      };

      for (let i = 0; i < 6; i++) {
        this.spawnEnemyNearPlayer(new THREE.Vector3(0, 0, 0), 22 + i * 7);
      }
    },

    spawnEnemyNearPlayer: function (playerPos, minRadius, forcedType) {
      if (!this.scene || this.enemies.length >= 12) return;
      const types = ['stalker', 'golem', 'frost', 'valkyrie'];
      const type = forcedType || types[Math.floor(Math.random() * types.length)];
      const def = ARCHETYPES[type];
      const ang = Math.random() * Math.PI * 2;
      const dist = (minRadius || 24) + Math.random() * 18;
      const x = playerPos.x + Math.cos(ang) * dist;
      const z = playerPos.z + Math.sin(ang) * dist;
      const y = G.WorldTerrain.getHeightAt(x, z);
      if (y < -1.1) return;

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
        hp: Math.round(def.hp * lvlScale),
        maxHp: Math.round(def.hp * lvlScale),
        atk: Math.round(def.atk * lvlScale),
        speed: def.speed,
        range: def.range,
        color: def.color,
        xp: def.xp,
        gold: def.gold,
        aiState: 'PATROL',
        attackCooldown: 0,
        bossPhase2: false,
        walkPhase: Math.random() * 6
      });
    },

    spawnBoss: function (playerPos) {
      if (this.bossSpawned) return;
      this.bossSpawned = true;
      this.spawnEnemyNearPlayer(playerPos, 20, 'boss');
      if (G.UI) G.UI.showStoryBanner('تحذير زعيم!', 'ظهر لورد الهاوية مالاكور!');
    },

    getNearestNpc: function (pos, maxDist) {
      for (let i = 0; i < this.npcs.length; i++) {
        const n = this.npcs[i];
        if (n.pos.distanceTo(pos) < (maxDist || 4.0)) return n;
      }
      return null;
    },

    damageEnemy: function (enemy, dmg, isCrit) {
      if (!enemy || enemy.hp <= 0) return;
      enemy.hp -= dmg;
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
        this.spawnEnemyNearPlayer(enemy.pos, 6, 'stalker');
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

      if (!G.StoryManager.isStoryCompleted()) {
        const ch = G.StoryManager.getCurrentChapter();
        if (ch.type === 'boss' && !this.bossSpawned) {
          this.spawnBoss(playerPos);
        }
      }

      this.spawnTimer += dt;
      if (this.spawnTimer > 4.5) {
        this.spawnTimer = 0;
        if (this.enemies.length < 9) {
          this.spawnEnemyNearPlayer(playerPos, 24);
        }
      }

      // AI Companion Lyra: Follow, Attack, and Emergency Heal
      if (this.companion) {
        const c = this.companion;
        G.CharacterBuilder.animateBlink(c.rig, timeSec + 1.1);
        const followTarget = new THREE.Vector3(playerPos.x - 2.6, playerPos.y, playerPos.z - 2.2);
        const distToPlayer = c.pos.distanceTo(followTarget);
        if (distToPlayer > 1.8) {
          const dir = followTarget.clone().sub(c.pos);
          dir.y = 0;
          dir.normalize();
          const spd = distToPlayer > 12 ? 14 : 8.5;
          c.pos.addScaledVector(dir, spd * dt);
          c.rig.root.rotation.y = Math.atan2(dir.x, dir.z);
          c.walkPhase += dt * 10;
          c.rig.leftLegPivot.rotation.x = Math.sin(c.walkPhase) * 0.55;
          c.rig.rightLegPivot.rotation.x = -Math.sin(c.walkPhase) * 0.55;
        } else {
          c.rig.leftLegPivot.rotation.x *= 0.85;
          c.rig.rightLegPivot.rotation.x *= 0.85;
        }
        c.pos.y = G.WorldTerrain.getHeightAt(c.pos.x, c.pos.z);

        // Emergency Heal when player HP < 45%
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

      let activeBoss = null;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dist = e.pos.distanceTo(playerPos);

        if (dist > 95 && !e.isBoss) {
          disposeObject3D(e.rig.root, this.scene);
          this.enemies.splice(i, 1);
          continue;
        }

        if (e.isBoss) activeBoss = e;
        if (e.attackCooldown > 0) e.attackCooldown -= dt;

        e.aiState = (dist < 24 || e.isBoss) ? 'CHASE' : 'PATROL';

        if (e.aiState === 'CHASE') {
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
            e.attackCooldown = e.isBoss ? (e.bossPhase2 ? 1.4 : 2.0) : 2.4;
            if (e.type === 'frost' || e.isBoss) {
              this.fireProjectile(e.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), toPlayer, 15, e.color, e.atk, false);
              if (e.isBoss && G.VFX) {
                G.VFX.shockwave(e.pos, 0xf43f5e, 6.5);
              }
            } else {
              if (G.VFX) G.VFX.slashArc(e.pos, e.rig.root.rotation.y, e.color, e.type === 'golem' ? 1.4 : 0.9);
              if (dist <= e.range + 0.8 && G.Combat) {
                G.Combat.damagePlayer(e.atk);
              }
            }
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
