import { EventBus } from '../core/EventBus';
import { PerformanceMonitor } from '../performance/PerformanceMonitor';
import { EngineSubsystem, FrameContext, QualityTier } from '../types/EngineTypes';

export interface DebugOverlayCallbacks {
  onSelectQuality?: (tier: QualityTier) => void;
  onToggleOutlines?: () => boolean;
}

const UI_REFRESH_INTERVAL_SEC = 0.1;

export class DebugOverlay implements EngineSubsystem {
  public readonly name = 'DebugOverlay';

  private readonly rootContainer: HTMLElement;
  private readonly monitor: PerformanceMonitor;
  private readonly eventBus: EventBus;
  private readonly callbacks: DebugOverlayCallbacks;

  private readonly panel: HTMLDivElement;
  private readonly bodyContainer: HTMLDivElement;
  private readonly toggleCollapseBtn: HTMLButtonElement;
  private readonly webglValueEl: HTMLSpanElement;
  private readonly fpsValueEl: HTMLSpanElement;
  private readonly frameTimeValueEl: HTMLSpanElement;
  private readonly drawCallsValueEl: HTMLSpanElement;
  private readonly trianglesValueEl: HTMLSpanElement;
  private readonly resolutionValueEl: HTMLSpanElement;
  private readonly outlineToggleBtn: HTMLButtonElement;
  private readonly qualityButtons = new Map<QualityTier, HTMLButtonElement>();

  private readonly unsubscribers: Array<() => void> = [];
  private activeTier: QualityTier;
  private outlinesEnabled: boolean;
  private collapsed = false;
  private timeSinceRefresh = UI_REFRESH_INTERVAL_SEC;

  constructor(
    rootContainer: HTMLElement,
    initialTier: QualityTier,
    initialOutlinesEnabled: boolean,
    monitor: PerformanceMonitor,
    eventBus: EventBus,
    callbacks: DebugOverlayCallbacks = {},
  ) {
    this.rootContainer = rootContainer;
    this.activeTier = initialTier;
    this.outlinesEnabled = initialOutlinesEnabled;
    this.monitor = monitor;
    this.eventBus = eventBus;
    this.callbacks = callbacks;

    this.panel = this.createPanelElement();

    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.justifyContent = 'space-between';
    header.style.gap = '10px';

    const title = document.createElement('span');
    title.textContent = 'ANIME 3D ENGINE · STAGE 1';
    title.style.fontWeight = '700';
    title.style.fontSize = '11px';
    title.style.letterSpacing = '0.06em';
    title.style.color = '#93c5fd';

    this.toggleCollapseBtn = this.createActionButton('Hide', () => {
      this.setCollapsed(!this.collapsed);
    });
    this.toggleCollapseBtn.style.padding = '3px 8px';
    this.toggleCollapseBtn.style.fontSize = '11px';

    header.append(title, this.toggleCollapseBtn);
    this.panel.appendChild(header);

    this.bodyContainer = document.createElement('div');
    this.bodyContainer.style.display = 'flex';
    this.bodyContainer.style.flexDirection = 'column';
    this.bodyContainer.style.gap = '6px';
    this.bodyContainer.style.marginTop = '8px';

    this.webglValueEl = this.appendMetricRow(this.bodyContainer, 'Context', 'Initializing...');
    this.fpsValueEl = this.appendMetricRow(this.bodyContainer, 'FPS', '60.0');
    this.frameTimeValueEl = this.appendMetricRow(this.bodyContainer, 'Frame (avg/max)', '16.7 / 16.7 ms');
    this.drawCallsValueEl = this.appendMetricRow(this.bodyContainer, 'Draw Calls', '0');
    this.trianglesValueEl = this.appendMetricRow(this.bodyContainer, 'Triangles', '0');
    this.resolutionValueEl = this.appendMetricRow(this.bodyContainer, 'Res / DPR', '100% / 1.00x');

    const divider = document.createElement('div');
    divider.style.height = '1px';
    divider.style.background = 'rgba(148, 163, 184, 0.2)';
    divider.style.margin = '2px 0';
    this.bodyContainer.appendChild(divider);

    const qualityRow = document.createElement('div');
    qualityRow.style.display = 'flex';
    qualityRow.style.alignItems = 'center';
    qualityRow.style.justifyContent = 'space-between';
    qualityRow.style.gap = '6px';

    const qualityLabel = document.createElement('span');
    qualityLabel.textContent = 'Quality';
    qualityLabel.style.color = '#94a3b8';
    qualityLabel.style.fontSize = '11px';

    const qualityBtnGroup = document.createElement('div');
    qualityBtnGroup.style.display = 'flex';
    qualityBtnGroup.style.gap = '4px';

    const tiers: QualityTier[] = ['low', 'medium', 'high'];
    for (const tier of tiers) {
      const btn = this.createActionButton(tier.toUpperCase(), () => {
        this.callbacks.onSelectQuality?.(tier);
      });
      this.qualityButtons.set(tier, btn);
      qualityBtnGroup.appendChild(btn);
    }

    qualityRow.append(qualityLabel, qualityBtnGroup);
    this.bodyContainer.appendChild(qualityRow);

    this.outlineToggleBtn = this.createActionButton('', () => {
      if (this.callbacks.onToggleOutlines) {
        this.outlinesEnabled = this.callbacks.onToggleOutlines();
        this.syncControlStates();
      }
    });
    this.outlineToggleBtn.style.width = '100%';
    this.outlineToggleBtn.style.marginTop = '2px';
    this.bodyContainer.appendChild(this.outlineToggleBtn);

    this.panel.appendChild(this.bodyContainer);
    this.rootContainer.appendChild(this.panel);

    this.syncControlStates();
    this.bindEvents();
  }

  public update(frame: FrameContext): void {
    if (this.collapsed) {
      return;
    }

    this.timeSinceRefresh += frame.rawDeltaTime;
    if (this.timeSinceRefresh < UI_REFRESH_INTERVAL_SEC) {
      return;
    }

    this.timeSinceRefresh = 0;
    this.refreshMetrics();
  }

  public setOutlinesState(enabled: boolean): void {
    this.outlinesEnabled = enabled;
    this.syncControlStates();
  }

  public dispose(): void {
    for (const unsubscribe of this.unsubscribers) {
      unsubscribe();
    }
    this.unsubscribers.length = 0;
    this.qualityButtons.clear();
    this.panel.remove();
  }

  private bindEvents(): void {
    this.unsubscribers.push(
      this.eventBus.on('engine:ready', ({ webglVersion, qualityTier }) => {
        this.webglValueEl.textContent = this.formatWebGLLabel(webglVersion);
        this.webglValueEl.style.color = '#34d399';
        this.activeTier = qualityTier;
        this.syncControlStates();
      }),
      this.eventBus.on('engine:qualityChanged', ({ tier, preset }) => {
        this.activeTier = tier;
        this.outlinesEnabled = preset.outlineEnabled;
        this.syncControlStates();
      }),
      this.eventBus.on('renderer:contextLost', () => {
        this.webglValueEl.textContent = 'CONTEXT LOST';
        this.webglValueEl.style.color = '#f87171';
      }),
      this.eventBus.on('renderer:contextRestored', () => {
        this.webglValueEl.textContent = 'WebGL 2 Restored';
        this.webglValueEl.style.color = '#34d399';
      }),
      this.eventBus.on('perf:resolutionChanged', () => {
        this.refreshMetrics();
      }),
    );
  }

  private refreshMetrics(): void {
    const stats = this.monitor.getStats();

    this.fpsValueEl.textContent = stats.fps.toFixed(1);
    if (stats.fps >= 55) {
      this.fpsValueEl.style.color = '#34d399';
    } else if (stats.fps >= 40) {
      this.fpsValueEl.style.color = '#fbbf24';
    } else {
      this.fpsValueEl.style.color = '#f87171';
    }

    this.frameTimeValueEl.textContent = `${stats.avgFrameTimeMs.toFixed(1)} / ${stats.maxFrameTimeMs.toFixed(1)} ms`;
    this.drawCallsValueEl.textContent = String(stats.drawCalls);
    this.trianglesValueEl.textContent = stats.triangles.toLocaleString();
    this.resolutionValueEl.textContent = `${Math.round(stats.resolutionScale * 100)}% / ${stats.effectivePixelRatio.toFixed(2)}x`;
  }

  private setCollapsed(collapsed: boolean): void {
    this.collapsed = collapsed;
    this.bodyContainer.style.display = collapsed ? 'none' : 'flex';
    this.toggleCollapseBtn.textContent = collapsed ? 'Show' : 'Hide';
    if (!collapsed) {
      this.refreshMetrics();
    }
  }

  private syncControlStates(): void {
    for (const [tier, btn] of this.qualityButtons.entries()) {
      const isActive = tier === this.activeTier;
      btn.style.background = isActive ? '#3b82f6' : 'rgba(30, 41, 59, 0.85)';
      btn.style.borderColor = isActive ? '#60a5fa' : 'rgba(148, 163, 184, 0.28)';
      btn.style.color = isActive ? '#ffffff' : '#cbd5e1';
    }

    this.outlineToggleBtn.textContent = `Cel Outlines: ${this.outlinesEnabled ? 'ON' : 'OFF'}`;
    this.outlineToggleBtn.style.background = this.outlinesEnabled
      ? 'rgba(16, 185, 129, 0.22)'
      : 'rgba(30, 41, 59, 0.85)';
    this.outlineToggleBtn.style.borderColor = this.outlinesEnabled
      ? 'rgba(52, 211, 153, 0.5)'
      : 'rgba(148, 163, 184, 0.28)';
    this.outlineToggleBtn.style.color = this.outlinesEnabled ? '#6ee7b7' : '#cbd5e1';
  }

  private createPanelElement(): HTMLDivElement {
    const panel = document.createElement('div');
    panel.style.position = 'fixed';
    panel.style.top = 'calc(env(safe-area-inset-top, 0px) + 12px)';
    panel.style.left = 'calc(env(safe-area-inset-left, 0px) + 12px)';
    panel.style.minWidth = '236px';
    panel.style.padding = '10px 12px';
    panel.style.borderRadius = '12px';
    panel.style.background = 'rgba(11, 15, 25, 0.78)';
    panel.style.backdropFilter = 'blur(10px)';
    panel.style.setProperty('-webkit-backdrop-filter', 'blur(10px)');
    panel.style.border = '1px solid rgba(148, 163, 184, 0.22)';
    panel.style.boxShadow = '0 10px 28px rgba(0, 0, 0, 0.35)';
    panel.style.color = '#f1f5f9';
    panel.style.fontSize = '12px';
    panel.style.lineHeight = '1.35';
    panel.style.pointerEvents = 'auto';
    panel.style.touchAction = 'manipulation';
    return panel;
  }

  private appendMetricRow(parent: HTMLElement, labelText: string, initialValue: string): HTMLSpanElement {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.justifyContent = 'space-between';
    row.style.gap = '12px';

    const label = document.createElement('span');
    label.textContent = labelText;
    label.style.color = '#94a3b8';
    label.style.fontSize = '11px';

    const value = document.createElement('span');
    value.textContent = initialValue;
    value.style.fontVariantNumeric = 'tabular-nums';
    value.style.fontWeight = '600';
    value.style.fontSize = '11.5px';
    value.style.color = '#f8fafc';

    row.append(label, value);
    parent.appendChild(row);
    return value;
  }

  private createActionButton(label: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.style.cursor = 'pointer';
    button.style.border = '1px solid rgba(148, 163, 184, 0.28)';
    button.style.borderRadius = '7px';
    button.style.padding = '5px 8px';
    button.style.background = 'rgba(30, 41, 59, 0.85)';
    button.style.color = '#cbd5e1';
    button.style.fontSize = '10.5px';
    button.style.fontWeight = '600';
    button.style.letterSpacing = '0.03em';
    button.style.touchAction = 'manipulation';
    button.addEventListener('click', onClick);
    return button;
  }

  private formatWebGLLabel(rawVersion: string): string {
    if (rawVersion.includes('WebGL 2.0')) {
      return 'WebGL 2.0 Active';
    }
    return rawVersion.slice(0, 24);
  }
}
