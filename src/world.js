import * as THREE from "three";
import { GAME_CONFIG } from "./config.js";

export function createForestWorld(scene) {
  const worldGroup = new THREE.Group();
  worldGroup.name = "GrandTwoRoomPalace";
  scene.add(worldGroup);

  scene.background = new THREE.Color(GAME_CONFIG.world.fogColor);
  scene.fog = new THREE.FogExp2(
    GAME_CONFIG.world.fogColor,
    GAME_CONFIG.world.fogDensity
  );

  const ambientLight = new THREE.AmbientLight(
    GAME_CONFIG.world.ambientColor,
    GAME_CONFIG.world.ambientIntensity
  );
  worldGroup.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(0xc4b5fd, 0x23172b, 0.65);
  worldGroup.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(
    GAME_CONFIG.world.dirLightColor,
    GAME_CONFIG.world.dirLightIntensity
  );
  dirLight.position.set(18, 34, 16);
  worldGroup.add(dirLight);

  // خامات مشتركة خفيفة وعالية التفاصيل لآيباد Safari
  const mats = {
    stoneWall: new THREE.MeshStandardMaterial({
      color: 0x2a2433,
      roughness: 0.78,
      metalness: 0.12
    }),
    stoneTrim: new THREE.MeshStandardMaterial({
      color: 0x423850,
      roughness: 0.62,
      metalness: 0.22
    }),
    obsidian: new THREE.MeshStandardMaterial({
      color: 0x16121d,
      roughness: 0.38,
      metalness: 0.45
    }),
    ivoryMarble: new THREE.MeshStandardMaterial({
      color: 0x5c536b,
      roughness: 0.32,
      metalness: 0.25
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.28,
      metalness: 0.85,
      emissive: 0x3b2a06,
      emissiveIntensity: 0.35
    }),
    crimsonCarpet: new THREE.MeshStandardMaterial({
      color: 0x6b1024,
      roughness: 0.88,
      metalness: 0.05
    }),
    darkWood: new THREE.MeshStandardMaterial({
      color: 0x231715,
      roughness: 0.75,
      metalness: 0.1
    }),
    iron: new THREE.MeshStandardMaterial({
      color: 0x2b303a,
      roughness: 0.35,
      metalness: 0.85
    }),
    steelBlade: new THREE.MeshStandardMaterial({
      color: 0xdbe4ee,
      roughness: 0.2,
      metalness: 0.92,
      emissive: 0x222933,
      emissiveIntensity: 0.25
    }),
    stainedCrimson: new THREE.MeshBasicMaterial({
      color: 0xff2a55,
      transparent: true,
      opacity: 0.78
    }),
    stainedMoon: new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.72
    }),
    flameCore: new THREE.MeshBasicMaterial({
      color: 0xffd166
    }),
    flameOuter: new THREE.MeshBasicMaterial({
      color: 0xff4500,
      transparent: true,
      opacity: 0.78
    }),
    runeLocked: new THREE.MeshBasicMaterial({
      color: 0xff1e42,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide
    }),
    runeUnlocked: new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    }),
    // خامات التدمير الفيزيائي الدائم المدمج في القصر
    charredCavity: new THREE.MeshStandardMaterial({
      color: 0x09050c,
      roughness: 0.95,
      metalness: 0.05
    }),
    moltenEdge: new THREE.MeshBasicMaterial({
      color: 0xff1e42,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    }),
    brokenStone: new THREE.MeshStandardMaterial({
      color: 0x362d42,
      roughness: 0.85,
      metalness: 0.15
    }),
    embeddedChain: new THREE.MeshStandardMaterial({
      color: 0xff2a55,
      emissive: 0x990024,
      emissiveIntensity: 0.75,
      roughness: 0.3,
      metalness: 0.85
    })
  };

  const colliders = [];
  const boxColliders = [];

  function addCylinderCollider(x, z, radius) {
    colliders.push({ x, z, radius });
  }

  function addBoxCollider(minX, maxX, minZ, maxZ, id = "wall") {
    boxColliders.push({ minX, maxX, minZ, maxZ, id, enabled: true });
  }

  const pillarGeo = new THREE.CylinderGeometry(0.68, 0.78, 11.2, 12);
  const pillarBaseGeo = new THREE.BoxGeometry(2.1, 1.1, 2.1);
  const pillarCapGeo = new THREE.BoxGeometry(2.0, 0.9, 2.0);
  const goldRingGeo = new THREE.TorusGeometry(0.76, 0.08, 8, 16);

  function createOrnatePillar(x, z, height = 11.2, darkStyle = false) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const base = new THREE.Mesh(pillarBaseGeo, mats.stoneTrim);
    base.position.y = 0.55;
    g.add(base);

    const shaft = new THREE.Mesh(
      pillarGeo,
      darkStyle ? mats.obsidian : mats.ivoryMarble
    );
    shaft.scale.y = height / 11.2;
    shaft.position.y = height * 0.5;
    g.add(shaft);

    const ringLow = new THREE.Mesh(goldRingGeo, mats.gold);
    ringLow.rotation.x = Math.PI / 2;
    ringLow.position.y = 1.25;
    g.add(ringLow);

    const ringHigh = new THREE.Mesh(goldRingGeo, mats.gold);
    ringHigh.rotation.x = Math.PI / 2;
    ringHigh.position.y = height - 1.0;
    g.add(ringHigh);

    const cap = new THREE.Mesh(pillarCapGeo, mats.stoneTrim);
    cap.position.y = height - 0.35;
    g.add(cap);

    worldGroup.add(g);
    addCylinderCollider(x, z, 1.12);
    return g;
  }

  function createWallTorch(x, y, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const bracket = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.75, 0.25),
      mats.iron
    );
    g.add(bracket);

    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.1, 0.32, 8),
      mats.gold
    );
    cup.position.set(0, 0.32, 0.22);
    g.add(cup);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.52, 8),
      mats.flameOuter
    );
    flame.position.set(0, 0.68, 0.22);
    g.add(flame);

    worldGroup.add(g);
    return flame;
  }

  function createChandelier(x, y, z, isDarkRoom = false) {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const chain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 3.2, 6),
      mats.iron
    );
    chain.position.y = 1.6;
    g.add(chain);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.11, 8, 20),
      isDarkRoom ? mats.iron : mats.gold
    );
    ring.rotation.x = Math.PI / 2;
    g.add(ring);

    const candleGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.35, 6);
    const tipGeo = new THREE.ConeGeometry(0.08, 0.22, 6);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const cx = Math.cos(a) * 2.1;
      const cz = Math.sin(a) * 2.1;
      const candle = new THREE.Mesh(candleGeo, mats.ivoryMarble);
      candle.position.set(cx, 0.2, cz);
      g.add(candle);

      const tip = new THREE.Mesh(
        tipGeo,
        isDarkRoom ? mats.stainedMoon : mats.flameCore
      );
      tip.position.set(cx, 0.46, cz);
      g.add(tip);
    }

    worldGroup.add(g);
    return g;
  }

  const torchFlames = [];
  const chandeliers = [];

  // =========================================================================
  // 1) الغرفة الأولى: القاعة الملكية الأولى (X: -17..+17, Z: +18..-22)
  // =========================================================================
  const r1W = 34;
  const r1L = 40;
  const r1CenterZ = -2;
  const r1H = 13.5;

  const tileGeo = new THREE.BoxGeometry(4, 0.2, 4);
  for (let gx = -16; gx <= 12; gx += 4) {
    for (let gz = -22; gz <= 14; gz += 4) {
      const isDark = ((gx / 4 + gz / 4) & 1) === 0;
      const tile = new THREE.Mesh(
        tileGeo,
        isDark ? mats.obsidian : mats.ivoryMarble
      );
      tile.position.set(gx + 2, -0.1, gz + 2);
      worldGroup.add(tile);
    }
  }

  const r1Carpet = new THREE.Mesh(
    new THREE.BoxGeometry(5.0, 0.05, 37.5),
    mats.crimsonCarpet
  );
  r1Carpet.position.set(0, 0.025, -2.2);
  worldGroup.add(r1Carpet);

  for (const side of [-1, 1]) {
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.06, 37.5),
      mats.gold
    );
    trim.position.set(side * 2.55, 0.03, -2.2);
    worldGroup.add(trim);
  }

  const southWall = new THREE.Mesh(
    new THREE.BoxGeometry(r1W + 2, r1H, 1.6),
    mats.stoneWall
  );
  southWall.position.set(0, r1H * 0.5, 18.5);
  worldGroup.add(southWall);

  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, r1H, r1L + 1),
      mats.stoneWall
    );
    sideWall.position.set(side * 17.5, r1H * 0.5, r1CenterZ);
    worldGroup.add(sideWall);

    const dado = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 2.2, r1L),
      mats.stoneTrim
    );
    dado.position.set(side * 16.6, 1.1, r1CenterZ);
    worldGroup.add(dado);

    const cornice = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 1.0, r1L),
      mats.gold
    );
    cornice.position.set(side * 16.5, r1H - 0.6, r1CenterZ);
    worldGroup.add(cornice);

    for (let z = 12; z >= -18; z -= 10) {
      const pilaster = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, r1H, 1.3),
        mats.stoneTrim
      );
      pilaster.position.set(side * 16.55, r1H * 0.5, z);
      worldGroup.add(pilaster);

      const winFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 4.4, 2.5),
        mats.gold
      );
      winFrame.position.set(side * 16.65, 7.6, z - 5);
      worldGroup.add(winFrame);

      const winGlass = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 3.9, 2.0),
        mats.stainedCrimson
      );
      winGlass.position.set(side * 16.62, 7.6, z - 5);
      worldGroup.add(winGlass);

      torchFlames.push(
        createWallTorch(
          side * 16.05,
          4.2,
          z,
          side === -1 ? Math.PI / 2 : -Math.PI / 2
        )
      );
    }
  }

  for (const x of [-10.5, 10.5]) {
    for (const z of [8, -4, -15]) {
      createOrnatePillar(x, z, r1H - 0.8, false);
    }
  }

  const r1Ceiling = new THREE.Mesh(
    new THREE.BoxGeometry(r1W + 2, 0.9, r1L + 2),
    mats.darkWood
  );
  r1Ceiling.position.set(0, r1H + 0.4, r1CenterZ);
  worldGroup.add(r1Ceiling);

  for (let z = 14; z >= -20; z -= 6.8) {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(r1W, 1.1, 0.95),
      mats.stoneTrim
    );
    beam.position.set(0, r1H - 0.45, z);
    worldGroup.add(beam);
  }

  chandeliers.push(createChandelier(0, r1H - 3.2, 4, false));
  chandeliers.push(createChandelier(0, r1H - 3.2, -11, false));

  const r1Light1 = new THREE.PointLight(0xff9e44, 1.8, 34);
  r1Light1.position.set(0, 8.5, 5);
  worldGroup.add(r1Light1);

  const r1Light2 = new THREE.PointLight(0xff7b54, 1.8, 34);
  r1Light2.position.set(0, 8.5, -12);
  worldGroup.add(r1Light2);

  addBoxCollider(-18, 18, 17.5, 19.5, "r1_south");
  addBoxCollider(-18.5, -16.4, -23, 19, "r1_west");
  addBoxCollider(16.4, 18.5, -23, 19, "r1_east");

  // =========================================================================
  // 2) الجدار الفاصل والبوابة الحديدية العملاقة (Z = -22)
  // =========================================================================
  const gateLeftWall = new THREE.Mesh(
    new THREE.BoxGeometry(13.5, r1H + 1.5, 2.2),
    mats.stoneWall
  );
  gateLeftWall.position.set(-10.5, (r1H + 1.5) * 0.5, -22.5);
  worldGroup.add(gateLeftWall);

  const gateRightWall = new THREE.Mesh(
    new THREE.BoxGeometry(13.5, r1H + 1.5, 2.2),
    mats.stoneWall
  );
  gateRightWall.position.set(10.5, (r1H + 1.5) * 0.5, -22.5);
  worldGroup.add(gateRightWall);

  const gateLint = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 6.2, 2.4),
    mats.stoneTrim
  );
  gateLint.position.set(0, 11.4, -22.5);
  worldGroup.add(gateLint);

  const gateArchGold = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 0.55, 2.6),
    mats.gold
  );
  gateArchGold.position.set(0, 8.3, -22.5);
  worldGroup.add(gateArchGold);

  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, -22.5);
  worldGroup.add(gateGroup);

  function buildGateLeaf(side) {
    const leaf = new THREE.Group();
    leaf.position.set(side * 3.55, 0, 0);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(3.45, 8.1, 0.35),
      mats.iron
    );
    frame.position.set(-side * 1.72, 4.05, 0);
    leaf.add(frame);

    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 7.8, 8),
        mats.gold
      );
      bar.position.set(-side * (0.5 + i * 0.8), 4.05, 0.22);
      leaf.add(bar);
    }

    const crest = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 0),
      mats.gold
    );
    crest.position.set(-side * 2.9, 4.2, 0.28);
    leaf.add(crest);

    gateGroup.add(leaf);
    return leaf;
  }

  const leftGateDoor = buildGateLeaf(-1);
  const rightGateDoor = buildGateLeaf(1);

  const gateSealRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.55, 24),
    mats.runeLocked
  );
  gateSealRing.position.set(0, 4.2, -22.15);
  worldGroup.add(gateSealRing);

  addBoxCollider(-18, -3.5, -23.7, -21.3, "gate_wall_left");
  addBoxCollider(3.5, 18, -23.7, -21.3, "gate_wall_right");
  const gateDoorCollider = {
    minX: -3.6,
    maxX: 3.6,
    minZ: -23.5,
    maxZ: -21.5,
    id: "iron_gate",
    enabled: true
  };
  boxColliders.push(gateDoorCollider);

  // =========================================================================
  // 3) الغرفة الثانية: قاعة العرش المظلمة (X: -19..+19, Z: -23..-68)
  // =========================================================================
  const r2W = 38;
  const r2L = 45;
  const r2CenterZ = -45.5;
  const r2H = 15.0;

  for (let gx = -18; gx <= 14; gx += 4) {
    for (let gz = -68; gz <= -24; gz += 4) {
      const isDark = ((gx / 4 + gz / 4) & 1) === 0;
      const tile = new THREE.Mesh(
        tileGeo,
        isDark ? mats.obsidian : mats.stoneTrim
      );
      tile.position.set(gx + 2, -0.1, gz + 2);
      worldGroup.add(tile);
    }
  }

  const r2Carpet = new THREE.Mesh(
    new THREE.BoxGeometry(5.4, 0.05, 41),
    mats.crimsonCarpet
  );
  r2Carpet.position.set(0, 0.025, -44);
  worldGroup.add(r2Carpet);

  const northWall = new THREE.Mesh(
    new THREE.BoxGeometry(r2W + 2, r2H, 1.8),
    mats.stoneWall
  );
  northWall.position.set(0, r2H * 0.5, -68.5);
  worldGroup.add(northWall);

  for (const side of [-1, 1]) {
    const r2SideWall = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, r2H, r2L + 2),
      mats.stoneWall
    );
    r2SideWall.position.set(side * 19.5, r2H * 0.5, r2CenterZ);
    worldGroup.add(r2SideWall);

    for (let z = -28; z >= -64; z -= 12) {
      const pilaster = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, r2H, 1.4),
        mats.obsidian
      );
      pilaster.position.set(side * 18.5, r2H * 0.5, z);
      worldGroup.add(pilaster);

      const moonWin = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 4.8, 2.3),
        mats.stainedMoon
      );
      moonWin.position.set(side * 18.6, 8.5, z - 6);
      worldGroup.add(moonWin);

      torchFlames.push(
        createWallTorch(
          side * 18.0,
          4.5,
          z,
          side === -1 ? Math.PI / 2 : -Math.PI / 2
        )
      );
    }
  }

  for (const x of [-11.5, 11.5]) {
    for (const z of [-33, -46, -59]) {
      createOrnatePillar(x, z, r2H - 1.0, true);
    }
  }

  const dais1 = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.5, 7),
    mats.obsidian
  );
  dais1.position.set(0, 0.25, -64.5);
  worldGroup.add(dais1);

  const throneBack = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 5.4, 0.6),
    mats.obsidian
  );
  throneBack.position.set(0, 3.2, -66.2);
  worldGroup.add(throneBack);

  const throneGoldTrim = new THREE.Mesh(
    new THREE.BoxGeometry(3.1, 5.7, 0.4),
    mats.gold
  );
  throneGoldTrim.position.set(0, 3.2, -66.35);
  worldGroup.add(throneGoldTrim);

  const throneSeat = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.1, 1.8),
    mats.crimsonCarpet
  );
  throneSeat.position.set(0, 1.05, -65.3);
  worldGroup.add(throneSeat);

  const r2Ceiling = new THREE.Mesh(
    new THREE.BoxGeometry(r2W + 2, 0.9, r2L + 2),
    mats.obsidian
  );
  r2Ceiling.position.set(0, r2H + 0.4, r2CenterZ);
  worldGroup.add(r2Ceiling);

  for (const z of [-36, -52]) {
    const skylight = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 0.3, 16),
      mats.stainedMoon
    );
    skylight.position.set(0, r2H - 0.1, z);
    worldGroup.add(skylight);
  }

  chandeliers.push(createChandelier(0, r2H - 3.5, -38, true));
  chandeliers.push(createChandelier(0, r2H - 3.5, -54, true));

  const r2Light1 = new THREE.PointLight(0xa855f7, 1.9, 38);
  r2Light1.position.set(0, 9.5, -36);
  worldGroup.add(r2Light1);

  const r2Light2 = new THREE.PointLight(0xf43f5e, 1.9, 38);
  r2Light2.position.set(0, 9.5, -56);
  worldGroup.add(r2Light2);

  addBoxCollider(-20.5, -18.4, -69, -23, "r2_west");
  addBoxCollider(18.4, 20.5, -69, -23, "r2_east");
  addBoxCollider(-20, 20, -69.5, -67.4, "r2_north");
  addBoxCollider(-6.0, 6.0, -67.5, -61.2, "r2_throne_dais");

  // =========================================================================
  // 4) الأفخاخ التفاعلية (فخّان في الغرفة الأولى + فخّان في الغرفة الثانية)
  // =========================================================================
  const traps = [];

  function createFloorSpikeTrap(x, z, phaseOffset) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const width = 4.6;
    const depth = 3.2;

    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.08, depth),
      mats.iron
    );
    plate.position.y = 0.04;
    group.add(plate);

    const borderMat = new THREE.MeshBasicMaterial({ color: 0x64748b });
    const border = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.25, 0.06, depth + 0.25),
      borderMat
    );
    border.position.y = 0.03;
    group.add(border);

    const spikesGroup = new THREE.Group();
    spikesGroup.position.y = -1.2;
    group.add(spikesGroup);

    const spikeGeo = new THREE.ConeGeometry(0.16, 1.45, 6);
    for (let sx = -1.8; sx <= 1.81; sx += 0.9) {
      for (let sz = -1.1; sz <= 1.11; sz += 1.1) {
        const spike = new THREE.Mesh(spikeGeo, mats.steelBlade);
        spike.position.set(sx, 0.72, sz);
        spikesGroup.add(spike);
      }
    }

    worldGroup.add(group);
    traps.push({
      type: "spikes",
      label: "فخ الأشواك الأرضية",
      x,
      z,
      halfW: width * 0.48,
      halfD: depth * 0.48,
      phaseOffset,
      spikesGroup,
      borderMat,
      damage: GAME_CONFIG.palace.traps.spikeDamage
    });
  }

  createFloorSpikeTrap(0, -5.5, 0.0);
  createFloorSpikeTrap(0, -15.5, 2.0);

  function createWallFlameTrap(z, phaseOffset) {
    const group = new THREE.Group();
    group.position.set(0, 1.15, z);

    const beams = [];
    const nozzles = [];
    for (const side of [-1, 1]) {
      const nozzle = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.75, 0.75),
        mats.gold
      );
      nozzle.position.set(side * 9.6, 0, 0);
      group.add(nozzle);
      nozzles.push(nozzle);

      const jetLen = 9.0;
      const jet = new THREE.Mesh(
        new THREE.ConeGeometry(0.62, jetLen, 10, 1, true),
        mats.flameOuter
      );
      jet.rotation.z = side === -1 ? -Math.PI / 2 : Math.PI / 2;
      jet.position.set(side * (9.2 - jetLen * 0.5), 0, 0);
      jet.visible = false;
      group.add(jet);
      beams.push(jet);
    }

    worldGroup.add(group);
    traps.push({
      type: "flames",
      label: "فخ قاذفات اللهب",
      x: 0,
      z,
      halfW: 9.2,
      halfD: 0.95,
      phaseOffset,
      beams,
      nozzles,
      damage: GAME_CONFIG.palace.traps.flameDamage
    });
  }

  createWallFlameTrap(-9.5, 0.6);
  createWallFlameTrap(-18.5, 2.8);

  function createSpinningSawTrap(z, phaseOffset, speedMult = 1.0) {
    const group = new THREE.Group();
    group.position.set(0, 0, z);

    const track = new THREE.Mesh(
      new THREE.BoxGeometry(22.0, 0.07, 0.65),
      mats.obsidian
    );
    track.position.y = 0.035;
    group.add(track);

    const trackGlow = new THREE.Mesh(
      new THREE.BoxGeometry(21.8, 0.08, 0.14),
      mats.runeLocked
    );
    trackGlow.position.y = 0.04;
    group.add(trackGlow);

    const sawPivot = new THREE.Group();
    sawPivot.position.set(0, 0.95, 0);
    group.add(sawPivot);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.35, 0.14, 18),
      mats.steelBlade
    );
    disc.rotation.x = Math.PI / 2;
    sawPivot.add(disc);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.22, 12),
      mats.gold
    );
    hub.rotation.x = Math.PI / 2;
    sawPivot.add(hub);

    const toothGeo = new THREE.ConeGeometry(0.2, 0.45, 4);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tooth = new THREE.Mesh(toothGeo, mats.steelBlade);
      tooth.position.set(Math.cos(a) * 1.45, Math.sin(a) * 1.45, 0);
      tooth.rotation.z = a - Math.PI / 2;
      sawPivot.add(tooth);
    }

    worldGroup.add(group);
    traps.push({
      type: "saw",
      label: "فخ المنشار الدوّار",
      z,
      radius: 1.55,
      amplitude: 9.8,
      speedMult,
      phaseOffset,
      sawPivot,
      damage: GAME_CONFIG.palace.traps.sawDamage
    });
  }

  createSpinningSawTrap(-35.0, 0.0, 1.35);
  createSpinningSawTrap(-49.0, Math.PI, 1.6);

  function createPendulumTrap(z, phaseOffset) {
    const pivot = new THREE.Group();
    pivot.position.set(0, r2H - 0.5, z);

    const chainLen = r2H - 1.9;
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, chainLen, 8),
      mats.iron
    );
    rod.position.y = -chainLen * 0.5;
    pivot.add(rod);

    const blade = new THREE.Mesh(
      new THREE.CylinderGeometry(
        2.3,
        2.3,
        0.16,
        16,
        1,
        false,
        Math.PI * 0.15,
        Math.PI * 0.7
      ),
      mats.steelBlade
    );
    blade.rotation.x = Math.PI / 2;
    blade.position.y = -chainLen;
    pivot.add(blade);

    const edge = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.07, 6, 16, Math.PI * 0.7),
      mats.gold
    );
    edge.rotation.z = Math.PI * 0.15;
    edge.position.y = -chainLen;
    pivot.add(edge);

    worldGroup.add(pivot);
    traps.push({
      type: "pendulum",
      label: "فخ البندول القاطع",
      z,
      chainLen,
      phaseOffset,
      pivot,
      damage: GAME_CONFIG.palace.traps.pendulumDamage
    });
  }

  createPendulumTrap(-42.0, 0.0);
  createPendulumTrap(-56.0, 1.57);

  // =========================================================================
  // 5) نظام التدمير الفيزيائي الدائم المدمج في القصر (3 أشكال مختلفة لكل قدرة)
  // =========================================================================
  const persistentDamageList = [];
  const MAX_PERSISTENT_DAMAGE = 26;

  function registerDamageGroup(dmgGroup) {
    worldGroup.add(dmgGroup);
    persistentDamageList.push(dmgGroup);
    if (persistentDamageList.length > MAX_PERSISTENT_DAMAGE) {
      const oldest = persistentDamageList.shift();
      worldGroup.remove(oldest);
      oldest.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
      });
    }
  }

  function addPersistentDamage(damageType, pos, dir) {
    if (!pos) return;
    const dmgGroup = new THREE.Group();

    if (damageType === "bang_breach") {
      // 1. فجوة انفجار عميقة ثلاثية الأبعاد في الجدار/العمود + أنقاض حجرية دائمة
      const breachWall = new THREE.Group();
      breachWall.position.set(pos.x, Math.max(1.25, pos.y || 1.35), pos.z);
      if (dir) {
        breachWall.lookAt(
          breachWall.position.x - dir.x,
          breachWall.position.y,
          breachWall.position.z - dir.z
        );
      }

      // تجويف الحفرة الداكن المدمج في الجدار
      const cavity = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 0.55, 0.42, 12),
        mats.charredCavity
      );
      cavity.rotation.x = Math.PI / 2;
      cavity.position.z = 0.08;
      breachWall.add(cavity);

      // حافة الانصهار القرمزية المتوهجة حول الفجوة
      const moltenRim = new THREE.Mesh(
        new THREE.RingGeometry(1.05, 1.32, 14),
        mats.moltenEdge
      );
      moltenRim.position.z = 0.24;
      breachWall.add(moltenRim);

      // كتل حجرية متكسرة بارزة من حواف الفجوة
      const chunkGeo = new THREE.DodecahedronGeometry(0.28, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        const chunk = new THREE.Mesh(chunkGeo, mats.brokenStone);
        chunk.position.set(Math.cos(a) * 1.24, Math.sin(a) * 1.24, 0.22);
        chunk.rotation.set(a, a * 1.5, i);
        chunk.scale.set(1.1, 0.75, 0.9);
        breachWall.add(chunk);
      }
      dmgGroup.add(breachWall);

      // أنقاض حجرية متساقطة بشكل دائم على الأرض أسفل الفجوة
      const rubbleGeo = new THREE.OctahedronGeometry(0.24, 0);
      for (let i = 0; i < 7; i++) {
        const r = new THREE.Mesh(rubbleGeo, mats.brokenStone);
        r.position.set(
          pos.x + (Math.random() - 0.5) * 2.4 - (dir ? dir.x * 0.7 : 0),
          0.14,
          pos.z + (Math.random() - 0.5) * 2.4 - (dir ? dir.z * 0.7 : 0)
        );
        r.rotation.set(Math.random() * 3, Math.random() * 3, 0);
        r.scale.set(1 + Math.random() * 0.6, 0.65, 1 + Math.random() * 0.6);
        dmgGroup.add(r);
      }
    } else if (damageType === "chain_slash") {
      // 2. شقوق سوطية قطرية عميقة + بقايا سلاسل قرمزية مغروسة في الحجر
      const slashRoot = new THREE.Group();
      slashRoot.position.set(pos.x, 0.05, pos.z);
      slashRoot.rotation.y = Math.random() * Math.PI;

      // 3 أخاديد متقاطعة محفورة في أرضية وجدران القصر
      for (let i = 0; i < 3; i++) {
        const trench = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.09, 3.6 + i * 0.5),
          mats.charredCavity
        );
        trench.position.set((i - 1) * 0.75, 0.02, 0);
        trench.rotation.y = (i - 1) * 0.42;
        slashRoot.add(trench);

        const glowLine = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.1, 3.5 + i * 0.5),
          mats.moltenEdge
        );
        glowLine.position.copy(trench.position);
        glowLine.position.y = 0.03;
        glowLine.rotation.y = trench.rotation.y;
        slashRoot.add(glowLine);
      }

      // حلقات سلاسل قرمزية محطمة مغروسة داخل الصخر
      const linkGeo = new THREE.TorusGeometry(0.18, 0.045, 6, 12);
      for (let i = 0; i < 5; i++) {
        const link = new THREE.Mesh(linkGeo, mats.embeddedChain);
        link.position.set(
          (Math.random() - 0.5) * 2.2,
          0.12 + i * 0.05,
          (Math.random() - 0.5) * 2.2
        );
        link.rotation.set(0.8, i * 0.9, 0.4);
        slashRoot.add(link);
      }

      // شظايا رخامية مقطوعة
      const slabGeo = new THREE.BoxGeometry(0.45, 0.16, 0.35);
      for (let i = 0; i < 5; i++) {
        const slab = new THREE.Mesh(slabGeo, mats.brokenStone);
        slab.position.set(
          (Math.random() - 0.5) * 2.8,
          0.12,
          (Math.random() - 0.5) * 2.8
        );
        slab.rotation.set(0.35, Math.random() * 3, -0.3);
        slashRoot.add(slab);
      }

      dmgGroup.add(slashRoot);
    } else if (damageType === "ritual_crush") {
      // 3. انهيار وخسف أرضي عميق من طقس السحق + ألواح رخامية مكسورة مرتفعة للأعلى
      const craterRoot = new THREE.Group();
      craterRoot.position.set(pos.x, 0.02, pos.z);

      // فوهة الخسف الداكنة المركزية
      const pit = new THREE.Mesh(
        new THREE.CylinderGeometry(2.8, 2.2, 0.14, 16),
        mats.charredCavity
      );
      pit.position.y = 0.03;
      craterRoot.add(pit);

      // حلقات تشقق قرمزية مشعة داخل الخسف
      const crackRing = new THREE.Mesh(
        new THREE.RingGeometry(1.4, 2.95, 16),
        mats.moltenEdge
      );
      crackRing.rotation.x = -Math.PI / 2;
      crackRing.position.y = 0.105;
      craterRoot.add(crackRing);

      // 10 ألواح رخامية مكسورة ومرتفعة بزاوية حادة حول حافة الخسف
      const brokenTileGeo = new THREE.BoxGeometry(1.15, 0.24, 0.95);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const r = 2.65 + (i % 2) * 0.35;
        const slab = new THREE.Mesh(brokenTileGeo, mats.brokenStone);
        slab.position.set(Math.cos(a) * r, 0.22, Math.sin(a) * r);
        slab.rotation.y = -a;
        slab.rotation.z = 0.42 + (i % 3) * 0.12;
        craterRoot.add(slab);
      }

      dmgGroup.add(craterRoot);
    }

    registerDamageGroup(dmgGroup);
  }

  // =========================================================================
  // 6) حالة البوابة والتحديث وحل التصادمات
  // =========================================================================
  let gateTargetOpen = false;
  let gateOpenProgress = 0;
  let elapsedTime = 0;

  function setGateOpen(isOpen) {
    gateTargetOpen = Boolean(isOpen);
    gateSealRing.material = gateTargetOpen ? mats.runeUnlocked : mats.runeLocked;
  }

  function resolveCollisions(pos, entityRadius = 0.6) {
    if (!pos) return;

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const minDist = c.radius + entityRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = (minDist - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }

    for (let i = 0; i < boxColliders.length; i++) {
      const b = boxColliders[i];
      if (!b.enabled) continue;

      const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < entityRadius * entityRadius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = entityRadius - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          const leftPen = Math.abs(pos.x - b.minX);
          const rightPen = Math.abs(b.maxX - pos.x);
          const topPen = Math.abs(pos.z - b.minZ);
          const botPen = Math.abs(b.maxZ - pos.z);
          const minPen = Math.min(leftPen, rightPen, topPen, botPen);
          if (minPen === leftPen) pos.x = b.minX - entityRadius;
          else if (minPen === rightPen) pos.x = b.maxX + entityRadius;
          else if (minPen === topPen) pos.z = b.minZ - entityRadius;
          else pos.z = b.maxZ + entityRadius;
        }
      }
    }
  }

  function updateTraps(dt, playerPos, onHitPlayer) {
    elapsedTime += dt;

    const target = gateTargetOpen ? 1 : 0;
    gateOpenProgress += (target - gateOpenProgress) * Math.min(1, dt * 3.2);
    const swingAngle = gateOpenProgress * (Math.PI * 0.48);
    leftGateDoor.rotation.y = swingAngle;
    rightGateDoor.rotation.y = -swingAngle;
    gateSealRing.rotation.z += dt * (gateTargetOpen ? 1.8 : -0.9);
    gateSealRing.visible = gateOpenProgress < 0.92;
    gateDoorCollider.enabled = gateOpenProgress < 0.78;

    for (let i = 0; i < torchFlames.length; i++) {
      const f = torchFlames[i];
      const pulse = 0.88 + Math.sin(elapsedTime * 11 + i * 1.7) * 0.18;
      f.scale.set(pulse, 0.9 + Math.cos(elapsedTime * 14 + i) * 0.2, pulse);
    }
    for (let i = 0; i < chandeliers.length; i++) {
      chandeliers[i].rotation.y += dt * 0.18;
    }

    for (let i = 0; i < traps.length; i++) {
      const t = traps[i];

      if (t.type === "spikes") {
        const cycle = (elapsedTime + t.phaseOffset) % 4.0;
        let spikeY = -1.25;
        let isDangerous = false;

        if (cycle < 1.6) {
          t.borderMat.color.setHex(0x475569);
          spikeY = -1.25;
        } else if (cycle < 2.6) {
          const warnPulse = Math.sin(elapsedTime * 22) > 0;
          t.borderMat.color.setHex(warnPulse ? 0xff4500 : 0xffbe0b);
          spikeY = -0.95;
        } else {
          t.borderMat.color.setHex(0xff1e42);
          const extend = Math.min(1, (cycle - 2.6) / 0.14);
          spikeY = -1.25 + extend * 1.25;
          isDangerous = true;
        }

        t.spikesGroup.position.y = spikeY;

        if (
          isDangerous &&
          playerPos &&
          playerPos.y < 1.1 &&
          Math.abs(playerPos.x - t.x) <= t.halfW &&
          Math.abs(playerPos.z - t.z) <= t.halfD
        ) {
          onHitPlayer?.(t.damage, t.label, t.x, t.z);
        }
      } else if (t.type === "flames") {
        const cycle = (elapsedTime + t.phaseOffset) % 4.4;
        let active = false;

        if (cycle < 1.8) {
          for (const b of t.beams) b.visible = false;
        } else if (cycle < 2.8) {
          for (const b of t.beams) {
            b.visible = true;
            b.scale.set(0.35, 0.25, 0.35);
          }
        } else {
          active = true;
          const flicker = 0.92 + Math.sin(elapsedTime * 28) * 0.16;
          for (const b of t.beams) {
            b.visible = true;
            b.scale.set(flicker, 1.0, flicker);
          }
        }

        if (
          active &&
          playerPos &&
          playerPos.y < 1.9 &&
          Math.abs(playerPos.x - t.x) <= t.halfW &&
          Math.abs(playerPos.z - t.z) <= t.halfD
        ) {
          onHitPlayer?.(t.damage, t.label, t.x, t.z);
        }
      } else if (t.type === "saw") {
        const sawX =
          Math.sin(elapsedTime * t.speedMult + t.phaseOffset) * t.amplitude;
        t.sawPivot.position.x = sawX;
        t.sawPivot.rotation.z -= dt * 15;

        if (playerPos && playerPos.y < 1.65) {
          const dx = playerPos.x - sawX;
          const dz = playerPos.z - t.z;
          if (dx * dx + dz * dz <= t.radius * t.radius) {
            onHitPlayer?.(t.damage, t.label, sawX, t.z);
          }
        }
      } else if (t.type === "pendulum") {
        const angle = Math.sin(elapsedTime * 2.15 + t.phaseOffset) * 0.88;
        t.pivot.rotation.z = angle;

        const bladeX = Math.sin(angle) * t.chainLen;
        const bladeY = r2H - 0.5 - Math.cos(angle) * t.chainLen;

        if (
          playerPos &&
          Math.abs(playerPos.z - t.z) <= 1.15 &&
          Math.abs(playerPos.x - bladeX) <= 2.05 &&
          playerPos.y <= bladeY + 1.1
        ) {
          onHitPlayer?.(t.damage, t.label, bladeX, t.z);
        }
      }
    }
  }

  function update(dt) {
    updateTraps(dt, null, null);
  }

  return {
    colliders,
    boxColliders,
    resolveCollisions,
    update,
    updateTraps,
    setGateOpen,
    isGateOpen: () => gateTargetOpen,
    addPersistentDamage
  };
}

export const createPalaceWorld = createForestWorld;
