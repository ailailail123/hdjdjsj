// =========================================
// src/player.js
// التحكم بالشخصية، الجويستيك، الكاميرا، والـ Dash
// =========================================

import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";

export class PlayerController {
  constructor(game) {
    this.game = game;
    this.char = game.character;
    this.state = game.state;

    // إعدادات الكاميرا المدارية (Orbit Camera)
    this.camYaw = Math.PI; // تنظر خلف الشخصية نحو الأمام
    this.camPitch = 0.32;
    this.camDistance = GAME_CONFIG.player.cameraDistance;

    // حالة الحركة والـ Dash
    this.moveInput = new THREE.Vector2(0, 0); // x: يمين/يسار, y: أمام/خلف
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.isDashing = false;
    this.dashTimer = 0;
    this.dashCooldownTimer = 0;
    this.dashDir = new THREE.Vector3(0, 0, 1);

    // تتبع اللمس للجويستيك والكاميرا والزووم
    this.joystickTouchId = null;
    this.cameraTouchIds = [];
    this.lastCameraPos = new THREE.Vector2();
    this.lastPinchDist = null;

    // دعم الكيبورد للاختبار السريع
    this.keys = {};

    this.bindJoystickEvents();
    this.bindCameraTouchAndMouseEvents();
    this.bindDashButton();
    this.bindKeyboardEvents();
  }

  bindJoystickEvents() {
    const zone = document.getElementById("joystick-zone");
    const base = document.getElementById("joystick-base");
    const stick = document.getElementById("joystick-stick");
    const maxRadius = 42;

    const resetStick = () => {
      this.joystickTouchId = null;
      this.moveInput.set(0, 0);
      stick.style.transform = "translate(0px, 0px)";
    };

    const updateStickFromPoint = (clientX, clientY) => {
      const rect = base.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      let dx = clientX - centerX;
      let dy = clientY - centerY;
      const dist = Math.hypot(dx, dy);

      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }

      stick.style.transform = `translate(${dx}px, ${dy}px)`;

      // تحويل إحداثيات الشاشة إلى متجه حركة (يمين +x، أمام +y)
      const normX = dx / maxRadius;
      const normY = -dy / maxRadius;
      this.moveInput.set(normX, normY);
    };

    zone.addEventListener(
      "touchstart",
      (e) => {
        if (!this.game.isStarted || this.game.isPaused) return;
        for (const touch of e.changedTouches) {
          if (this.joystickTouchId === null) {
            this.joystickTouchId = touch.identifier;
            updateStickFromPoint(touch.clientX, touch.clientY);
            break;
          }
        }
      },
      { passive: false }
    );

    window.addEventListener(
      "touchmove",
      (e) => {
        if (this.joystickTouchId === null) return;
        for (const touch of e.changedTouches) {
          if (touch.identifier === this.joystickTouchId) {
            updateStickFromPoint(touch.clientX, touch.clientY);
            break;
          }
        }
      },
      { passive: false }
    );

    const onTouchEnd = (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier === this.joystickTouchId) {
          resetStick();
          break;
        }
      }
    };

    window.addEventListener("touchend", onTouchEnd);
    window.addEventListener("touchcancel", onTouchEnd);
  }

  bindCameraTouchAndMouseEvents() {
    const canvas = this.game.canvas;

    canvas.addEventListener(
      "touchstart",
      (e) => {
        if (!this.game.isStarted || this.game.isPaused) return;

        for (const touch of e.changedTouches) {
          if (touch.identifier === this.joystickTouchId) continue;
          if (this.cameraTouchIds.length < 2) {
            this.cameraTouchIds.push(touch.identifier);
          }
        }

        if (this.cameraTouchIds.length === 1) {
          const t = this.findTouch(e.touches, this.cameraTouchIds[0]);
          if (t) this.lastCameraPos.set(t.clientX, t.clientY);
          this.lastPinchDist = null;
        } else if (this.cameraTouchIds.length === 2) {
          const t1 = this.findTouch(e.touches, this.cameraTouchIds[0]);
          const t2 = this.findTouch(e.touches, this.cameraTouchIds[1]);
          if (t1 && t2) {
            this.lastPinchDist = Math.hypot(
              t1.clientX - t2.clientX,
              t1.clientY - t2.clientY
            );
          }
        }
      },
      { passive: false }
    );

    canvas.addEventListener(
      "touchmove",
      (e) => {
        if (!this.game.isStarted || this.game.isPaused) return;

        if (this.cameraTouchIds.length === 1) {
          const t = this.findTouch(e.touches, this.cameraTouchIds[0]);
          if (t) {
            const dx = t.clientX - this.lastCameraPos.x;
            const dy = t.clientY - this.lastCameraPos.y;
            this.lastCameraPos.set(t.clientX, t.clientY);

            this.camYaw -= dx * 0.0065;
            this.camPitch = THREE.MathUtils.clamp(
              this.camPitch + dy * 0.005,
              0.08,
              1.15
            );
          }
        } else if (this.cameraTouchIds.length >= 2) {
          const t1 = this.findTouch(e.touches, this.cameraTouchIds[0]);
          const t2 = this.findTouch(e.touches, this.cameraTouchIds[1]);
          if (t1 && t2) {
            const dist = Math.hypot(
              t1.clientX - t2.clientX,
              t1.clientY - t2.clientY
            );
            if (this.lastPinchDist !== null) {
              const delta = this.lastPinchDist - dist;
              this.camDistance = THREE.MathUtils.clamp(
                this.camDistance + delta * 0.015,
                GAME_CONFIG.player.minCameraDistance,
                GAME_CONFIG.player.maxCameraDistance
              );
            }
            this.lastPinchDist = dist;
          }
        }
      },
      { passive: false }
    );

    const releaseCamTouches = (e) => {
      for (const changed of e.changedTouches) {
        const idx = this.cameraTouchIds.indexOf(changed.identifier);
        if (idx !== -1) {
          this.cameraTouchIds.splice(idx, 1);
        }
      }
      if (this.cameraTouchIds.length === 1) {
        const t = this.findTouch(e.touches, this.cameraTouchIds[0]);
        if (t) this.lastCameraPos.set(t.clientX, t.clientY);
      }
      this.lastPinchDist = null;
    };

    canvas.addEventListener("touchend", releaseCamTouches);
    canvas.addEventListener("touchcancel", releaseCamTouches);

    // دعم الزووم بعجلة الماوس والسحب بالماوس
    let isMouseDragging = false;
    let lastMouseX = 0;
    let lastMouseY = 0;

    canvas.addEventListener("mousedown", (e) => {
      if (!this.game.isStarted || this.game.isPaused) return;
      isMouseDragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    });

    window.addEventListener("mousemove", (e) => {
      if (!isMouseDragging) return;
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      this.camYaw -= dx * 0.006;
      this.camPitch = THREE.MathUtils.clamp(
        this.camPitch + dy * 0.005,
        0.08,
        1.15
      );
    });

    window.addEventListener("mouseup", () => {
      isMouseDragging = false;
    });

    canvas.addEventListener(
      "wheel",
      (e) => {
        if (!this.game.isStarted) return;
        this.camDistance = THREE.MathUtils.clamp(
          this.camDistance + e.deltaY * 0.004,
          GAME_CONFIG.player.minCameraDistance,
          GAME_CONFIG.player.maxCameraDistance
        );
      },
      { passive: true }
    );

    const resetBtn = document.getElementById("btn-reset-camera");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        this.resetCameraBehindPlayer();
      });
    }
  }

  findTouch(touchList, identifier) {
    for (let i = 0; i < touchList.length; i++) {
      if (touchList[i].identifier === identifier) return touchList[i];
    }
    return null;
  }

  bindDashButton() {
    const dashBtn = document.getElementById("btn-dash");
    if (!dashBtn) return;

    dashBtn.addEventListener("click", () => {
      this.triggerDash();
    });
  }

  bindKeyboardEvents() {
    window.addEventListener("keydown", (e) => {
      this.keys[e.code] = true;
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
        this.triggerDash();
      }
    });

    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
    });
  }

  resetCameraBehindPlayer() {
    this.camYaw = this.char.root.rotation.y + Math.PI;
    this.camPitch = 0.32;
    this.camDistance = GAME_CONFIG.player.cameraDistance;
  }

  getCombinedInputVector() {
    let x = this.moveInput.x;
    let y = this.moveInput.y;

    if (this.keys["KeyA"] || this.keys["ArrowLeft"]) x -= 1;
    if (this.keys["KeyD"] || this.keys["ArrowRight"]) x += 1;
    if (this.keys["KeyW"] || this.keys["ArrowUp"]) y += 1;
    if (this.keys["KeyS"] || this.keys["ArrowDown"]) y -= 1;

    const vec = new THREE.Vector2(x, y);
    const mag = vec.length();
    if (mag > 1) {
      vec.normalize();
    }
    return vec;
  }

  triggerDash() {
    if (!this.game.isStarted || this.game.isPaused) return;
    if (this.isDashing || this.dashCooldownTimer > 0) return;

    const input = this.getCombinedInputVector();
    const forward = new THREE.Vector3(
      -Math.sin(this.camYaw),
      0,
      -Math.cos(this.camYaw)
    ).normalize();
    const right = new THREE.Vector3(
      Math.cos(this.camYaw),
      0,
      -Math.sin(this.camYaw)
    ).normalize();

    const dir = new THREE.Vector3();
    if (input.lengthSq() > 0.02) {
      dir.addScaledVector(forward, input.y);
      dir.addScaledVector(right, input.x);
      dir.normalize();
    } else {
      dir.set(
        Math.sin(this.char.root.rotation.y),
        0,
        Math.cos(this.char.root.rotation.y)
      ).normalize();
    }

    this.dashDir.copy(dir);
    this.isDashing = true;
    this.dashTimer = GAME_CONFIG.player.dashDuration;
    this.dashCooldownTimer = GAME_CONFIG.player.dashCooldown;

    // توجيه الشخصية نحو اتجاه الـ Dash
    this.char.root.rotation.y = Math.atan2(this.dashDir.x, this.dashDir.z);
  }

  update(dt) {
    if (this.dashCooldownTimer > 0) {
      this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);
    }

    const stats = this.game.getComputedStats();
    const input = this.getCombinedInputVector();
    const inputMag = input.length();
    let isMoving = false;

    if (this.isDashing) {
      this.dashTimer -= dt;
      const dashSpd = GAME_CONFIG.player.dashSpeed * stats.speedMultiplier;
      this.char.root.position.addScaledVector(this.dashDir, dashSpd * dt);
      isMoving = true;

      if (this.dashTimer <= 0) {
        this.isDashing = false;
      }
    } else if (inputMag > 0.08) {
      isMoving = true;
      const forward = new THREE.Vector3(
        -Math.sin(this.camYaw),
        0,
        -Math.cos(this.camYaw)
      ).normalize();
      const right = new THREE.Vector3(
        Math.cos(this.camYaw),
        0,
        -Math.sin(this.camYaw)
      ).normalize();

      const worldMoveDir = new THREE.Vector3()
        .addScaledVector(forward, input.y)
        .addScaledVector(right, input.x);

      const isSprinting = inputMag > 0.85;
      const speed =
        GAME_CONFIG.player.baseWalkSpeed *
        stats.speedMultiplier *
        (isSprinting ? GAME_CONFIG.player.sprintMultiplier : 1.0) *
        Math.min(1, inputMag);

      this.char.root.position.addScaledVector(
        worldMoveDir.normalize(),
        speed * dt
      );

      // تدوير الشخصية بسلاسة نحو اتجاه الحركة
      const targetYaw = Math.atan2(worldMoveDir.x, worldMoveDir.z);
      let diff = targetYaw - this.char.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.char.root.rotation.y += diff * Math.min(1, dt * 14);
    }

    // حل التصادم مع الأشجار والصخور وحدود الساحة
    this.game.world.resolveCollisions(this.char.root.position, 0.45);

    // تحديث حركة الشخصية
    this.char.updateAnimation(dt, isMoving, this.isDashing);

    // تحديث موقع الكاميرا خلف الشخصية
    this.updateCamera();
  }

  updateCamera() {
    const target = this.char.root.position.clone();
    target.y += GAME_CONFIG.player.cameraHeightOffset;

    const horizDist = Math.cos(this.camPitch) * this.camDistance;
    const vertDist = Math.sin(this.camPitch) * this.camDistance;

    const desiredPos = new THREE.Vector3(
      target.x + Math.sin(this.camYaw) * horizDist,
      Math.max(0.65, target.y + vertDist),
      target.z + Math.cos(this.camYaw) * horizDist
    );

    this.game.camera.position.lerp(desiredPos, 0.22);
    this.game.camera.lookAt(target);
  }
}
