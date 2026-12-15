(function () {
  const G = (window.AETHERIA = window.AETHERIA || {});

  G.Controls = {
    keys: {},
    moveX: 0,
    moveY: 0,
    camYaw: 0,
    camPitch: 0.42,
    camDist: G.CONFIG.CAMERA_DISTANCE,
    joyPointerId: null,
    camPointerId: null,
    lastCamX: 0,
    lastCamY: 0,

    init: function () {
      const self = this;

      // Prevent Safari double-tap zoom & pinch-page zoom globally
      let lastTapTime = 0;
      document.addEventListener('touchend', function (e) {
        const now = Date.now();
        if (now - lastTapTime < 320) {
          e.preventDefault();
        }
        lastTapTime = now;
      }, { passive: false });
      document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });
      document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });
      document.addEventListener('gesturechange', function (e) { e.preventDefault(); }, { passive: false });

      window.addEventListener('keydown', function (e) {
        self.keys[e.code] = true;
        if (G.Audio) G.Audio.unlock();
        if (e.code === 'Space' && G.PlayerEntity) G.PlayerEntity.jump();
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') G.Combat && G.Combat.dash();
        if (e.code === 'KeyJ') G.Combat && G.Combat.basicAttack();
        if (e.code === 'KeyE') G.UI && G.UI.triggerInteract();
        if (e.code === 'KeyH') G.Combat && G.Combat.usePotion('hp');
        if (e.code === 'Digit1') G.Combat && G.Combat.useAbility(0);
        if (e.code === 'Digit2') G.Combat && G.Combat.useAbility(1);
        if (e.code === 'Digit3') G.Combat && G.Combat.useAbility(2);
        if (e.code === 'Digit4') G.Combat && G.Combat.useAbility(3);
      });

      window.addEventListener('keyup', function (e) {
        self.keys[e.code] = false;
      });

      // Prevent stuck movement keys if Safari/browser loses focus
      window.addEventListener('blur', function () {
        self.keys = {};
        self.moveX = 0;
        self.moveY = 0;
        self.joyPointerId = null;
        self.camPointerId = null;
      });

      const joyZone = document.getElementById('joystick-zone');
      const joyKnob = document.getElementById('joystick-knob');
      const maxR = 38;

      if (joyZone && joyKnob) {
        joyZone.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          e.stopPropagation();
          if (G.Audio) G.Audio.unlock();
          self.joyPointerId = e.pointerId;
          try { joyZone.setPointerCapture(e.pointerId); } catch (err) {}
          updateJoystick(e);
        });

        joyZone.addEventListener('pointermove', function (e) {
          if (e.pointerId !== self.joyPointerId) return;
          e.preventDefault();
          updateJoystick(e);
        });

        const resetJoy = function (e) {
          if (e.pointerId !== self.joyPointerId) return;
          self.joyPointerId = null;
          self.moveX = 0;
          self.moveY = 0;
          joyKnob.style.transform = 'translate(0px, 0px)';
        };
        joyZone.addEventListener('pointerup', resetJoy);
        joyZone.addEventListener('pointercancel', resetJoy);

        function updateJoystick(e) {
          const rect = joyZone.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          let dx = e.clientX - cx;
          let dy = e.clientY - cy;
          const dist = Math.hypot(dx, dy);
          if (dist > maxR) {
            dx = (dx / dist) * maxR;
            dy = (dy / dist) * maxR;
          }
          joyKnob.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
          self.moveX = dx / maxR;
          self.moveY = dy / maxR;
        }
      }

      const canvas = document.getElementById('game-canvas');
      if (canvas) {
        canvas.addEventListener('pointerdown', function (e) {
          if (G.Audio) G.Audio.unlock();
          if (e.pointerId === self.joyPointerId) return;
          if (self.camPointerId === null) {
            self.camPointerId = e.pointerId;
            self.lastCamX = e.clientX;
            self.lastCamY = e.clientY;
          }
        });

        window.addEventListener('pointermove', function (e) {
          if (e.pointerId !== self.camPointerId) return;
          const dx = e.clientX - self.lastCamX;
          const dy = e.clientY - self.lastCamY;
          self.lastCamX = e.clientX;
          self.lastCamY = e.clientY;
          self.camYaw -= dx * 0.0065;
          self.camPitch = Math.max(-0.26, Math.min(1.15, self.camPitch + dy * 0.005));
        });

        const endCam = function (e) {
          if (e.pointerId === self.camPointerId) {
            self.camPointerId = null;
          }
        };
        window.addEventListener('pointerup', endCam);
        window.addEventListener('pointercancel', endCam);

        canvas.addEventListener('wheel', function (e) {
          self.camDist = Math.max(G.CONFIG.CAMERA_MIN_DIST, Math.min(G.CONFIG.CAMERA_MAX_DIST, self.camDist + e.deltaY * 0.008));
        }, { passive: true });

        // Smooth 2-finger pinch-to-zoom on iPad / Mobile Safari
        let pinchDist = 0;
        canvas.addEventListener('touchstart', function (e) {
          if (e.touches && e.touches.length === 2) {
            pinchDist = Math.hypot(
              e.touches[0].clientX - e.touches[1].clientX,
              e.touches[0].clientY - e.touches[1].clientY
            );
          }
        }, { passive: true });
        canvas.addEventListener('touchmove', function (e) {
          if (e.touches && e.touches.length === 2) {
            e.preventDefault();
            const d = Math.hypot(
              e.touches[0].clientX - e.touches[1].clientX,
              e.touches[0].clientY - e.touches[1].clientY
            );
            if (pinchDist > 0) {
              const delta = pinchDist - d;
              self.camDist = Math.max(
                G.CONFIG.CAMERA_MIN_DIST,
                Math.min(G.CONFIG.CAMERA_MAX_DIST, self.camDist + delta * 0.025)
              );
            }
            pinchDist = d;
          }
        }, { passive: false });
        canvas.addEventListener('touchend', function (e) {
          if (!e.touches || e.touches.length < 2) pinchDist = 0;
        }, { passive: true });
      }

      const bindTap = function (id, fn) {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          e.stopPropagation();
          if (G.Audio) G.Audio.unlock();
          fn();
        });
      };

      bindTap('btn-potion-hp', function () { G.Combat && G.Combat.usePotion('hp'); });
      bindTap('btn-attack', function () { G.Combat && G.Combat.basicAttack(); });
      bindTap('btn-dash', function () { G.Combat && G.Combat.dash(); });
      bindTap('btn-jump', function () { G.PlayerEntity && G.PlayerEntity.jump(); });
      bindTap('btn-skill-1', function () { G.Combat && G.Combat.useAbility(0); });
      bindTap('btn-skill-2', function () { G.Combat && G.Combat.useAbility(1); });
      bindTap('btn-skill-3', function () { G.Combat && G.Combat.useAbility(2); });
      bindTap('btn-skill-4', function () { G.Combat && G.Combat.useAbility(3); });
    },

    getMoveInput: function () {
      let x = this.moveX;
      let y = this.moveY;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) x -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) x += 1;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) y -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) y += 1;
      const len = Math.hypot(x, y);
      if (len > 1) {
        x /= len;
        y /= len;
      }
      return { x: x, y: y };
    }
  };
})();
