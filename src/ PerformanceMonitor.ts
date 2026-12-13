import * as THREE from 'three';
import { EngineSubsystem, FrameContext, RenderStats } from '../types/EngineTypes';

const SAMPLE_WINDOW_SIZE = 60;

export class PerformanceMonitor implements EngineSubsystem {
  public readonly name = 'PerformanceMonitor';

  private readonly frameSamples = new Float64Array(SAMPLE_WINDOW_SIZE);
  private sampleIndex = 0;
  private sampleCount = 0;
  private sampleSum = 0;

  private readonly stats: RenderStats = {
    fps: 60,
    frameTimeMs: 16.67,
    avgFrameTimeMs: 16.67,
    maxFrameTimeMs: 16.67,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    resolutionScale: 1,
    effectivePixelRatio: 1,
  };

  public update(frame: FrameContext): void {
    const frameTimeMs = Math.max(0.01, frame.rawDeltaTime * 1000);
    this.pushSample(frameTimeMs);
  }

  public sampleRenderer(
    renderer: THREE.WebGLRenderer,
    resolutionScale: number,
    effectivePixelRatio: number,
  ): void {
    this.stats.drawCalls = renderer.info.render.calls;
    this.stats.triangles = renderer.info.render.triangles;
    this.stats.geometries = renderer.info.memory.geometries;
    this.stats.textures = renderer.info.memory.textures;
    this.stats.resolutionScale = resolutionScale;
    this.stats.effectivePixelRatio = effectivePixelRatio;
  }

  public getStats(): Readonly<RenderStats> {
    return { ...this.stats };
  }

  public reset(): void {
    this.frameSamples.fill(0);
    this.sampleIndex = 0;
    this.sampleCount = 0;
    this.sampleSum = 0;
    this.stats.fps = 60;
    this.stats.frameTimeMs = 16.67;
    this.stats.avgFrameTimeMs = 16.67;
    this.stats.maxFrameTimeMs = 16.67;
  }

  public dispose(): void {
    this.reset();
  }

  private pushSample(frameTimeMs: number): void {
    if (this.sampleCount === SAMPLE_WINDOW_SIZE) {
      this.sampleSum -= this.frameSamples[this.sampleIndex];
    } else {
      this.sampleCount += 1;
    }

    this.frameSamples[this.sampleIndex] = frameTimeMs;
    this.sampleSum += frameTimeMs;
    this.sampleIndex = (this.sampleIndex + 1) % SAMPLE_WINDOW_SIZE;

    let maxMs = 0;
    for (let i = 0; i < this.sampleCount; i += 1) {
      const value = this.frameSamples[i];
      if (value > maxMs) {
        maxMs = value;
      }
    }

    const avgMs = this.sampleSum / this.sampleCount;
    this.stats.frameTimeMs = frameTimeMs;
    this.stats.avgFrameTimeMs = avgMs;
    this.stats.maxFrameTimeMs = maxMs;
    this.stats.fps = avgMs > 0 ? Math.min(240, 1000 / avgMs) : 60;
  }
}
