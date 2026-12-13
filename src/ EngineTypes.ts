export type QualityTier = 'low' | 'medium' | 'high';

export interface QualityPreset {
  readonly tier: QualityTier;
  readonly maxPixelRatio: number;
  readonly minResolutionScale: number;
  readonly shadowMapSize: number;
  readonly shadowsEnabled: boolean;
  readonly antialias: boolean;
  readonly outlineEnabled: boolean;
  readonly rimLightEnabled: boolean;
  readonly targetFps: number;
}

export interface FrameContext {
  readonly deltaTime: number;
  readonly rawDeltaTime: number;
  readonly elapsedTime: number;
  readonly fixedDeltaTime: number;
  readonly frameCount: number;
}

export interface EngineSubsystem {
  readonly name: string;
  init?(): Promise<void> | void;
  fixedUpdate?(fixedDeltaTime: number): void;
  update?(frame: FrameContext): void;
  onResize?(width: number, height: number, pixelRatio: number): void;
  dispose?(): void;
}

export interface RenderStats {
  fps: number;
  frameTimeMs: number;
  avgFrameTimeMs: number;
  maxFrameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  resolutionScale: number;
  effectivePixelRatio: number;
}

export interface EngineEventMap {
  'engine:ready': { webglVersion: string; qualityTier: QualityTier };
  'engine:qualityChanged': { tier: QualityTier; preset: QualityPreset };
  'engine:paused': { reason: 'visibility' | 'manual' };
  'engine:resumed': undefined;
  'renderer:contextLost': undefined;
  'renderer:contextRestored': undefined;
  'perf:resolutionChanged': { scale: number; pixelRatio: number };
}
