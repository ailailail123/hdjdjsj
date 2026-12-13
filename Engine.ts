import * as THREE from 'three';
import {
  DEFAULT_CEL_SHADING_CONFIG,
  detectDefaultQualityTier,
  ENGINE_TIMING,
  QUALITY_PRESETS,
} from '../config/EngineConfig';
import { CelEnvironmentMaterial } from '../materials/CelEnvironmentMaterial';
import { DynamicResolution } from '../performance/DynamicResolution';
import { PerformanceMonitor } from '../performance/PerformanceMonitor';
import { AnimeLightingRig } from '../rendering/AnimeLightingRig';
import { OutlineRenderer } from '../rendering/OutlineRenderer';
import { WebGL2Renderer } from '../rendering/WebGL2Renderer';
import {
  EngineSubsystem,
  FrameContext,
  QualityPreset,
  QualityTier,
} from '../types/EngineTypes';
import { DebugOverlay } from '../ui/DebugOverlay';
import { EventBus } from './EventBus';

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  uiRoot: HTMLElement;
  initialQualityTier?: QualityTier;
}

export class Engine {
  public readonly eventBus: EventBus;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly performanceMonitor: PerformanceMonitor;
  public readonly dynamicResolution: DynamicResolution;
  public readonly renderer: WebGL2Renderer;
  public readonly lightingRig: AnimeLightingRig;
  public readonly outlineRenderer: OutlineRenderer;
  public readonly debugOverlay: DebugOverlay;

  private readonly canvas: HTMLCanvasElement;
  private readonly subsystems: EngineSubsystem[] = [];
  private readonly calibrationGroup = new THREE.Group();
  private readonly celMaterials: CelEnvironmentMaterial[] = [];
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly cameraLookTarget = new THREE.Vector3(0, 1.1, 0);

  private activePreset: QualityPreset;
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private running = false;
  private paused = false;
  private initialized = false;
  private externalCameraActive = false;

  private lastTimestampMs = 0;
  private elapsedTime = 0;
  private accumulator = 0;
  private frameCount = 0;

  private readonly handleWindowResize = (): void => {
    this.syncViewportSize();
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.pause('visibility');
    } else {
      this.resume();
    }
  };

  private readonly tick = (timestampMs: number): void => {
    if (!this.running) {
      return;
    }

    this.rafId = window.requestAnimationFrame(this.tick);

    if (this.paused) {
      this.lastTimestampMs = timestampMs;
      return;
    }

    const rawDelta =
      this.lastTimestampMs > 0 ? Math.max(0, (timestampMs - this.lastTimestampMs) / 1000) : ENGINE_TIMING.fixedTimeStep;
    this.lastTimestampMs = timestampMs;

    const clampedDelta = Math.min(rawDelta, ENGINE_TIMING.maxDeltaTime);
    this.elapsedTime += clampedDelta;
    this.frameCount += 1;

    this.accumulator += clampedDelta;
    let subSteps = 0;
    while (
      this.accumulator >= ENGINE_TIMING.fixedTimeStep &&
      subSteps < ENGINE_TIMING.maxFixedSubSteps
    ) {
      this.stepFixed(ENGINE_TIMING.fixedTimeStep);
      this.accumulator -= ENGINE_TIMING.fixedTimeStep;
      subSteps += 1;
    }

    const frameContext: FrameContext = {
      deltaTime: clampedDelta,
      rawDeltaTime: rawDelta,
      elapsedTime: this.elapsedTime,
      fixedDeltaTime: ENGINE_TIMING.fixedTimeStep,
      frameCount: this.frameCount,
    };

    this.stepFrame(frameContext);
    this.renderer.render(this.scene, this.camera);
  };

  constructor(options: EngineOptions) {
    this.canvas = options.canvas;
    const initialTier = options.initialQualityTier ?? detectDefaultQualityTier();
    this.activePreset = QUALITY_PRESETS[initialTier];

    this.eventBus = new EventBus();
    this.scene = new THREE.Scene();
    this.scene.name = 'AnimeEngineRootScene';

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
    this.camera.position.set(0, 3.6, 8.8);
    this.camera.lookAt(this.cameraLookTarget);

    this.performanceMonitor = new PerformanceMonitor();
    this.dynamicResolution = new DynamicResolution(
      this.activePreset,
      this.performanceMonitor,
      this.eventBus,
    );
    this.renderer = new WebGL2Renderer(
      this.canvas,
      this.activePreset,
      this.dynamicResolution,
      this.performanceMonitor,
      this.eventBus,
    );
    this.lightingRig = new AnimeLightingRig(this.scene, this.activePreset);
    this.outlineRenderer = new OutlineRenderer(this.activePreset);
    this.debugOverlay = new DebugOverlay(
      options.uiRoot,
      this.activePreset.tier,
      this.activePreset.outlineEnabled,
      this.performanceMonitor,
      this.eventBus,
      {
        onSelectQuality: (tier) => this.setQualityTier(tier),
        onToggleOutlines: () => this.toggleOutlines(),
      },
    );

    this.registerSubsystem(this.performanceMonitor);
    this.registerSubsystem(this.dynamicResolution);
    this.registerSubsystem(this.renderer);
    this.registerSubsystem(this.lightingRig);
    this.registerSubsystem(this.outlineRenderer);
    this.registerSubsystem(this.debugOverlay);

    this.buildCalibrationStage();
    this.syncLightingMaterials();
    this.syncViewportSize();
    this.bindGlobalEvents();
  }

  public async init(): Promise<void> {
    if (this.initialized) {
      return;
    }

    for (const subsystem of this.subsystems) {
      if (subsystem.init) {
        await subsystem.init();
      }
    }

    this.initialized = true;
    this.eventBus.emit('engine:ready', {
      webglVersion: this.renderer.getWebGLVersion(),
      qualityTier: this.activePreset.tier,
    });
  }

  public start(): void {
    if (this.running) {
      return;
    }

    this.running = true;
    this.paused = false;
    this.lastTimestampMs = performance.now();
    this.rafId = window.requestAnimationFrame(this.tick);
  }

  public pause(reason: 'visibility' | 'manual' = 'manual'): void {
    if (this.paused) {
      return;
    }
    this.paused = true;
    this.eventBus.emit('engine:paused', { reason });
  }

  public resume(): void {
    if (!this.paused) {
      return;
    }
    this.paused = false;
    this.lastTimestampMs = performance.now();
    this.accumulator = 0;
    this.eventBus.emit('engine:resumed');
  }

  public registerSubsystem(subsystem: EngineSubsystem): void {
    if (!this.subsystems.includes(subsystem)) {
      this.subsystems.push(subsystem);
    }
  }

  public unregisterSubsystem(subsystem: EngineSubsystem): void {
    const index = this.subsystems.indexOf(subsystem);
    if (index !== -1) {
      this.subsystems.splice(index, 1);
    }
  }

  public setExternalCameraActive(active: boolean): void {
    this.externalCameraActive = active;
  }

  public getQualityPreset(): QualityPreset {
    return this.activePreset;
  }

  public setQualityTier(tier: QualityTier): void {
    const nextPreset = QUALITY_PRESETS[tier];
    if (!nextPreset || nextPreset.tier === this.activePreset.tier) {
      return;
    }

    this.activePreset = nextPreset;
    this.renderer.applyPreset(nextPreset);
    this.lightingRig.applyPreset(nextPreset);
    this.outlineRenderer.applyPreset(nextPreset);
    this.syncLightingMaterials();
    this.syncViewportSize();

    this.eventBus.emit('engine:qualityChanged', {
      tier,
      preset: nextPreset,
    });
  }

  public toggleOutlines(): boolean {
    const nextState = !this.outlineRenderer.isEnabled();
    this.outlineRenderer.setEnabled(nextState);
    this.debugOverlay.setOutlinesState(nextState);
    return nextState;
  }

  public syncLightingMaterials(): void {
    for (const material of this.celMaterials) {
      material.syncWithLightingRig(this.lightingRig);
    }
  }

  public dispose(): void {
    this.running = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener('resize', this.handleWindowResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    for (let i = this.subsystems.length - 1; i >= 0; i -= 1) {
      this.subsystems[i].dispose?.();
    }
    this.subsystems.length = 0;

    this.scene.remove(this.calibrationGroup);
    for (const material of this.celMaterials) {
      material.dispose();
    }
    this.celMaterials.length = 0;

    for (const geometry of this.ownedGeometries) {
      geometry.dispose();
    }
    this.ownedGeometries.length = 0;

    this.eventBus.clear();
  }

  private stepFixed(fixedDeltaTime: number): void {
    for (const subsystem of this.subsystems) {
      subsystem.fixedUpdate?.(fixedDeltaTime);
    }
  }

  private stepFrame(frame: FrameContext): void {
    if (!this.externalCameraActive) {
      this.updateCalibrationCamera(frame.elapsedTime);
    }

    for (const subsystem of this.subsystems) {
      subsystem.update?.(frame);
    }
  }

  private updateCalibrationCamera(elapsedTime: number): void {
    const orbitAngle = elapsedTime * 0.22;
    const radius = 8.8;
    this.camera.position.set(
      Math.sin(orbitAngle) * radius,
      3.5 + Math.sin(elapsedTime * 0.45) * 0.25,
      Math.cos(orbitAngle) * radius,
    );
    this.camera.lookAt(this.cameraLookTarget);
  }

  private syncViewportSize(): void {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;

    this.renderer.resize(width, height);
    const { width: actualWidth, height: actualHeight } = this.renderer.getSize();
    const pixelRatio = this.renderer.instance.getPixelRatio();

    this.camera.aspect = actualWidth / Math.max(1, actualHeight);
    this.camera.updateProjectionMatrix();

    for (const subsystem of this.subsystems) {
      subsystem.onResize?.(actualWidth, actualHeight, pixelRatio);
    }
  }

  private bindGlobalEvents(): void {
    window.addEventListener('resize', this.handleWindowResize, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.syncViewportSize();
      });
      this.resizeObserver.observe(this.canvas);
    }
  }

  private buildCalibrationStage(): void {
    this.calibrationGroup.name = 'Stage1_CelCalibrationArena';

    // 1. Procedural anti-aliased grid floor
    const floorGeometry = new THREE.PlaneGeometry(60, 60);
    floorGeometry.rotateX(-Math.PI / 2);
    this.ownedGeometries.push(floorGeometry);

    const floorMaterial = new CelEnvironmentMaterial({
      baseColor: 0x26314d,
      midShadowColor: 0x1d253b,
      deepShadowColor: 0x141a2b,
      specularIntensity: 0.12,
      rimIntensity: 0.2,
      aoIntensity: 0.15,
      gridEnabled: true,
      gridScale: 1.0,
      gridColor: 0x64748b,
    });
    this.celMaterials.push(floorMaterial);

    const floorMesh = new THREE.Mesh(floorGeometry, floorMaterial);
    floorMesh.name = 'CalibrationFloor';
    floorMesh.receiveShadow = true;
    this.calibrationGroup.add(floorMesh);

    // 2. Architectural platform & stepped stairs for shadow/cel-band verification
    const archMaterial = new CelEnvironmentMaterial({
      baseColor: 0x475569,
      midShadowColor: 0x334155,
      deepShadowColor: 0x1e293b,
      specularIntensity: 0.2,
      aoIntensity: 0.28,
    });
    this.celMaterials.push(archMaterial);

    const platformGeo = new THREE.BoxGeometry(4.5, 1.2, 4.5);
    this.ownedGeometries.push(platformGeo);
    const platformMesh = new THREE.Mesh(platformGeo, archMaterial);
    platformMesh.name = 'CalibrationPlatform';
    platformMesh.position.set(0, 0.6, -3.5);
    platformMesh.castShadow = true;
    platformMesh.receiveShadow = true;
    this.outlineRenderer.attachOutline(platformMesh, {
      color: DEFAULT_CEL_SHADING_CONFIG.outlineColor,
      thickness: 0.014,
    });
    this.calibrationGroup.add(platformMesh);

    const stepCount = 4;
    for (let i = 0; i < stepCount; i += 1) {
      const stepHeight = 0.3;
      const stepGeo = new THREE.BoxGeometry(2.2, stepHeight, 0.45);
      this.ownedGeometries.push(stepGeo);

      const stepMesh = new THREE.Mesh(stepGeo, archMaterial);
      stepMesh.name = `CalibrationStep_${i + 1}`;
      stepMesh.position.set(0, stepHeight * 0.5 + i * stepHeight, -0.2 - i * 0.45);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      this.outlineRenderer.attachOutline(stepMesh, {
        color: DEFAULT_CEL_SHADING_CONFIG.outlineColor,
        thickness: 0.012,
      });
      this.calibrationGroup.add(stepMesh);
    }

    // 3. Three Cel-Shading Calibration Spheres (Warm Skin, Azure, Emerald)
    const sphereGeo = new THREE.SphereGeometry(0.75, 48, 32);
    this.ownedGeometries.push(sphereGeo);

    const sphereSpecs: Array<{
      name: string;
      position: [number, number, number];
      baseColor: number;
      midShadowColor: number;
      deepShadowColor: number;
    }> = [
      {
        name: 'CelSphere_Warm',
        position: [-2.4, 1.05, 1.4],
        baseColor: 0xffd6c2,
        midShadowColor: 0xe69c8a,
        deepShadowColor: 0xb86b68,
      },
      {
        name: 'CelSphere_Azure',
        position: [0, 1.85, -3.5],
        baseColor: 0x60a5fa,
        midShadowColor: 0x3b6fd8,
        deepShadowColor: 0x243b82,
      },
      {
        name: 'CelSphere_Emerald',
        position: [2.4, 1.05, 1.4],
        baseColor: 0x34d399,
        midShadowColor: 0x169c75,
        deepShadowColor: 0x0f5e4d,
      },
    ];

    for (const spec of sphereSpecs) {
      const sphereMat = new CelEnvironmentMaterial({
        baseColor: spec.baseColor,
        midShadowColor: spec.midShadowColor,
        deepShadowColor: spec.deepShadowColor,
        specularIntensity: 0.45,
        rimIntensity: 0.75,
      });
      this.celMaterials.push(sphereMat);

      const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
      sphereMesh.name = spec.name;
      sphereMesh.position.set(...spec.position);
      sphereMesh.castShadow = true;
      sphereMesh.receiveShadow = true;
      this.outlineRenderer.attachOutline(sphereMesh, {
        color: DEFAULT_CEL_SHADING_CONFIG.outlineColor,
        thickness: 0.016,
      });
      this.calibrationGroup.add(sphereMesh);
    }

    this.scene.add(this.calibrationGroup);
  }
}
