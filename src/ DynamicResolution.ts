import { EventBus } from '../core/EventBus';
import { EngineSubsystem, FrameContext, QualityPreset } from '../types/EngineTypes';
import { PerformanceMonitor } from './PerformanceMonitor';

export type ResolutionChangeCallback = (scale: number, effectivePixelRatio: number) => void;

const EVALUATION_INTERVAL_SEC = 1.0;
const COOLDOWN_AFTER_CHANGE_SEC = 2.0;
const SCALE_STEP = 0.05;
const DOWNSCALE_THRESHOLD_MULTIPLIER = 1.12;
const UPSCALE_THRESHOLD_MULTIPLIER = 0.82;

export class DynamicResolution implements EngineSubsystem {
  public readonly name = 'DynamicResolution';

  private preset: QualityPreset;
  private readonly monitor: PerformanceMonitor;
  private readonly eventBus: EventBus;

  private resolutionScale = 1.0;
  private timeSinceLastEval = 0;
  private cooldownRemaining = 1.5;
  private stableUpscaleCycles = 0;
  private enabled = true;
  private onScaleChange: ResolutionChangeCallback | null = null;

  constructor(
    initialPreset: QualityPreset,
    monitor: PerformanceMonitor,
    eventBus: EventBus,
  ) {
    this.preset = initialPreset;
    this.monitor = monitor;
    this.eventBus = eventBus;
  }

  public setOnScaleChange(callback: ResolutionChangeCallback | null): void {
    this.onScaleChange = callback;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled && this.resolutionScale !== 1.0) {
      this.applyScale(1.0);
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setPreset(preset: QualityPreset): void {
    this.preset = preset;
    this.stableUpscaleCycles = 0;
    this.cooldownRemaining = 1.5;
    this.applyScale(1.0);
  }

  public getResolutionScale(): number {
    return this.resolutionScale;
  }

  public getEffectivePixelRatio(devicePixelRatio = this.getDevicePixelRatio()): number {
    const cappedDpr = Math.min(Math.max(1, devicePixelRatio), this.preset.maxPixelRatio);
    return Math.max(0.5, Number((cappedDpr * this.resolutionScale).toFixed(3)));
  }

  public update(frame: FrameContext): void {
    if (!this.enabled) {
      return;
    }

    if (this.cooldownRemaining > 0) {
      this.cooldownRemaining = Math.max(0, this.cooldownRemaining - frame.rawDeltaTime);
      return;
    }

    this.timeSinceLastEval += frame.rawDeltaTime;
    if (this.timeSinceLastEval < EVALUATION_INTERVAL_SEC) {
      return;
    }

    this.timeSinceLastEval = 0;
    this.evaluatePerformance();
  }

  public dispose(): void {
    this.onScaleChange = null;
  }

  private evaluatePerformance(): void {
    const stats = this.monitor.getStats();
    const targetBudgetMs = 1000 / this.preset.targetFps;
    const downscaleThresholdMs = targetBudgetMs * DOWNSCALE_THRESHOLD_MULTIPLIER;
    const upscaleThresholdMs = targetBudgetMs * UPSCALE_THRESHOLD_MULTIPLIER;

    if (stats.avgFrameTimeMs > downscaleThresholdMs) {
      this.stableUpscaleCycles = 0;
      if (this.resolutionScale > this.preset.minResolutionScale) {
        const nextScale = Math.max(
          this.preset.minResolutionScale,
          Number((this.resolutionScale - SCALE_STEP).toFixed(2)),
        );
        if (nextScale !== this.resolutionScale) {
          this.applyScale(nextScale);
        }
      }
      return;
    }

    if (stats.avgFrameTimeMs < upscaleThresholdMs && this.resolutionScale < 1.0) {
      this.stableUpscaleCycles += 1;
      if (this.stableUpscaleCycles >= 2) {
        this.stableUpscaleCycles = 0;
        const nextScale = Math.min(
          1.0,
          Number((this.resolutionScale + SCALE_STEP).toFixed(2)),
        );
        if (nextScale !== this.resolutionScale) {
          this.applyScale(nextScale);
        }
      }
    } else {
      this.stableUpscaleCycles = 0;
    }
  }

  private applyScale(nextScale: number): void {
    this.resolutionScale = nextScale;
    this.cooldownRemaining = COOLDOWN_AFTER_CHANGE_SEC;
    const effectivePixelRatio = this.getEffectivePixelRatio();

    if (this.onScaleChange) {
      this.onScaleChange(this.resolutionScale, effectivePixelRatio);
    }

    this.eventBus.emit('perf:resolutionChanged', {
      scale: this.resolutionScale,
      pixelRatio: effectivePixelRatio,
    });
  }

  private getDevicePixelRatio(): number {
    if (typeof window === 'undefined') {
      return 1;
    }
    return window.devicePixelRatio || 1;
  }
}
