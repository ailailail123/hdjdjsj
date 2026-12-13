import * as THREE from 'three';
import { EventBus } from '../core/EventBus';
import { DynamicResolution } from '../performance/DynamicResolution';
import { PerformanceMonitor } from '../performance/PerformanceMonitor';
import { EngineSubsystem, QualityPreset } from '../types/EngineTypes';

export class WebGL2Renderer implements EngineSubsystem {
  public readonly name = 'WebGL2Renderer';
  public readonly instance: THREE.WebGLRenderer;
  public readonly gl: WebGL2RenderingContext;

  private readonly canvas: HTMLCanvasElement;
  private readonly eventBus: EventBus;
  private readonly dynamicResolution: DynamicResolution;
  private readonly performanceMonitor: PerformanceMonitor;
  private preset: QualityPreset;

  private width = 1;
  private height = 1;
  private isContextLost = false;

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.isContextLost = true;
    this.eventBus.emit('renderer:contextLost');
  };

  private readonly handleContextRestored = (): void => {
    this.isContextLost = false;
    this.configureRendererState();
    this.resize();
    this.eventBus.emit('renderer:contextRestored');
  };

  constructor(
    canvas: HTMLCanvasElement,
    initialPreset: QualityPreset,
    dynamicResolution: DynamicResolution,
    performanceMonitor: PerformanceMonitor,
    eventBus: EventBus,
  ) {
    this.canvas = canvas;
    this.preset = initialPreset;
    this.dynamicResolution = dynamicResolution;
    this.performanceMonitor = performanceMonitor;
    this.eventBus = eventBus;

    const context = this.createWebGL2Context(canvas, initialPreset.antialias);
    this.gl = context;

    this.instance = new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: initialPreset.antialias,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });

    this.configureRendererState();
    this.bindEvents();
    this.resize();
  }

  public getWebGLVersion(): string {
    const version = this.gl.getParameter(this.gl.VERSION);
    return typeof version === 'string' ? version : 'WebGL 2.0';
  }

  public isReady(): boolean {
    return !this.isContextLost && !this.gl.isContextLost();
  }

  public applyPreset(preset: QualityPreset): void {
    this.preset = preset;
    this.instance.shadowMap.enabled = preset.shadowsEnabled;
    this.instance.shadowMap.needsUpdate = true;
    this.dynamicResolution.setPreset(preset);
    this.resize();
  }

  public resize(
    width = this.canvas.clientWidth || window.innerWidth,
    height = this.canvas.clientHeight || window.innerHeight,
  ): void {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));

    const effectivePixelRatio = this.dynamicResolution.getEffectivePixelRatio();
    this.instance.setPixelRatio(effectivePixelRatio);
    this.instance.setSize(this.width, this.height, false);
  }

  public getAspectRatio(): number {
    return this.width / Math.max(1, this.height);
  }

  public getSize(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (!this.isReady()) {
      return;
    }

    this.instance.render(scene, camera);

    this.performanceMonitor.sampleRenderer(
      this.instance,
      this.dynamicResolution.getResolutionScale(),
      this.instance.getPixelRatio(),
    );
  }

  public dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.dynamicResolution.setOnScaleChange(null);
    this.instance.dispose();
  }

  private createWebGL2Context(
    canvas: HTMLCanvasElement,
    antialias: boolean,
  ): WebGL2RenderingContext {
    const contextAttributes: WebGLContextAttributes = {
      alpha: false,
      antialias,
      depth: true,
      stencil: false,
      desynchronized: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    };

    const gl = canvas.getContext('webgl2', contextAttributes);
    if (!gl || !(gl instanceof WebGL2RenderingContext)) {
      throw new Error(
        'WebGL 2 is required by Anime 3D Game Engine but is unavailable in this browser.',
      );
    }

    return gl;
  }

  private configureRendererState(): void {
    this.instance.outputColorSpace = THREE.SRGBColorSpace;
    this.instance.toneMapping = THREE.NoToneMapping;
    this.instance.toneMappingExposure = 1.0;

    this.instance.shadowMap.enabled = this.preset.shadowsEnabled;
    this.instance.shadowMap.type = THREE.PCFSoftShadowMap;
    this.instance.shadowMap.autoUpdate = true;

    this.instance.debug.checkShaderErrors = true;
  }

  private bindEvents(): void {
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.dynamicResolution.setOnScaleChange((_scale, effectivePixelRatio) => {
      if (!this.isReady()) {
        return;
      }
      this.instance.setPixelRatio(effectivePixelRatio);
      this.instance.setSize(this.width, this.height, false);
    });
  }
}
