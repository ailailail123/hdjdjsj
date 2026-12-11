// =========================================
// src/world.js
// بناء الغابة الضبابية، الإضاءة، الأشجار، والصخور
// =========================================

import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";

export function createForestWorld(scene) {
  const colliders = []; // { x, z, radius }

  // 1. الإضاءة المحيطية والشمس والضباب
  const ambientLight = new THREE.AmbientLight(
    GAME_CONFIG.world.ambientColor,
    GAME_CONFIG.world.ambientIntensity
  );
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(
    GAME_CONFIG.world.sunColor,
    GAME_CONFIG.world.sunIntensity
  );
  dirLight.position.set(18, 28, 14);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 85;

  const d = 28;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);

  // إضاءة خفيفة من الخلف لإبراز حواف الشخصية (Rim Light)
  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.55);
  rimLight.position.set(-14, 10, -16);
  scene.add(rimLight);

  // 2. أرضية الغابة
  const groundGeo = new THREE.CircleGeometry(GAME_CONFIG.world.arenaRadius + 24, 64);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x1b2b21,
    roughness: 0.92,
    metalness: 0.05,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);

  // مسار ترابي خفيف حول نقطة البداية
  const pathGeo = new THREE.RingGeometry(1.8, 5.2, 48);
  pathGeo.rotateX(-Math.PI / 2);
  const pathMat = new THREE.MeshStandardMaterial({
    color: 0x3a3228,
    roughness: 0.96,
    metalness: 0.02,
  });
  const centerClearing = new THREE.Mesh(pathGeo, pathMat);
  centerClearing.position.y = 0.01;
  centerClearing.receiveShadow = true;
  scene.add(centerClearing);

  // 3. بناء الأشجار (بمواقع شبه عشوائية ثابتة مع ترك ساحة قتال واضحة)
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x3b281c,
    roughness: 0.9,
  });
  const foliageMat1 = new THREE.MeshStandardMaterial({
    color: 0x1f422b,
    roughness: 0.8,
  });
  const foliageMat2 = new THREE.MeshStandardMaterial({
    color: 0x285236,
    roughness: 0.78,
  });

  // مولد أرقام عشوائية ثابت لثبات تصميم الغابة
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const treeCount = 42;
  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const dist = 10 + rand() * (GAME_CONFIG.world.arenaRadius - 11);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    const scale = 0.8 + rand() * 0.65;
    const treeGroup = new THREE.Group();
    treeGroup.position.set(x, 0, z);

    const trunkHeight = 4.2 * scale;
    const trunkRadius = 0.36 * scale;
    const trunkGeo = new THREE.CylinderGeometry(
      trunkRadius * 0.75,
      trunkRadius * 1.15,
      trunkHeight,
      8
    );
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = trunkHeight / 2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    treeGroup.add(trunk);

    const crown1 = new THREE.Mesh(
      new THREE.ConeGeometry(2.1 * scale, 3.4 * scale, 7),
      i % 2 === 0 ? foliageMat1 : foliageMat2
    );
    crown1.position.y = trunkHeight + 1.0 * scale;
    crown1.castShadow = true;
    treeGroup.add(crown1);

    const crown2 = new THREE.Mesh(
      new THREE.ConeGeometry(1.55 * scale, 2.7 * scale, 7),
      i % 2 === 0 ? foliageMat2 : foliageMat1
    );
    crown2.position.y = trunkHeight + 2.5 * scale;
    crown2.castShadow = true;
    treeGroup.add(crown2);

    scene.add(treeGroup);
    colliders.push({ x, z, radius: trunkRadius * 1.35 });
  }

  // 4. صخور الغابة
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.88,
    flatShading: true,
  });

  const rockCount = 16;
  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2 + 0.4;
    const dist = 6.5 + rand() * (GAME_CONFIG.world.arenaRadius - 8);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    const rockScale = 0.55 + rand() * 0.8;
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(rockScale, 0),
      rockMat
    );
    rock.position.set(x, rockScale * 0.45, z);
    rock.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.3);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);

    colliders.push({ x, z, radius: rockScale * 0.95 });
  }

  // 5. جزيئات ضوء/غبار خفيفة في الغابة
  const particleCount = 110;
  const positions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (rand() - 0.5) * 55;
    positions[i * 3 + 1] = 0.6 + rand() * 6.5;
    positions[i * 3 + 2] = (rand() - 0.5) * 55;
  }
  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const particleMat = new THREE.PointsMaterial({
    color: 0xfde68a,
    size: 0.12,
    transparent: true,
    opacity: 0.55,
  });
  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  let elapsed = 0;

  function update(dt) {
    elapsed += dt;
    particles.rotation.y = elapsed * 0.02;
    particles.position.y = Math.sin(elapsed * 0.8) * 0.18;
  }

  function resolveCollisions(pos, entityRadius = 0.45) {
    // حدود الساحة الدائرية
    const distFromCenter = Math.hypot(pos.x, pos.z);
    const maxR = GAME_CONFIG.world.arenaRadius - entityRadius;
    if (distFromCenter > maxR && distFromCenter > 0.0001) {
      pos.x = (pos.x / distFromCenter) * maxR;
      pos.z = (pos.z / distFromCenter) * maxR;
    }

    // تصادم الأشجار والصخور
    for (const col of colliders) {
      const dx = pos.x - col.x;
      const dz = pos.z - col.z;
      const dist = Math.hypot(dx, dz);
      const minDist = col.radius + entityRadius;
      if (dist < minDist && dist > 0.0001) {
        const push = (minDist - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }

  return {
    update,
    resolveCollisions,
    colliders,
  };
}
