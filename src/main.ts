import { Engine } from './core/Engine';

declare global {
  interface Window {
    __ANIME_ENGINE__?: Engine;
  }
}

function renderFatalError(uiRoot: HTMLElement | null, error: unknown): void {
  const message =
    error instanceof Error ? error.message : 'An unexpected initialization error occurred.';

  const container = uiRoot ?? document.body;
  const banner = document.createElement('div');
  banner.setAttribute('role', 'alert');
  banner.style.position = 'fixed';
  banner.style.inset = '0';
  banner.style.display = 'flex';
  banner.style.alignItems = 'center';
  banner.style.justifyContent = 'center';
  banner.style.padding = '24px';
  banner.style.background = 'rgba(11, 15, 25, 0.94)';
  banner.style.color = '#f8fafc';
  banner.style.zIndex = '9999';
  banner.style.pointerEvents = 'auto';

  const card = document.createElement('div');
  card.style.maxWidth = '440px';
  card.style.width = '100%';
  card.style.padding = '20px';
  card.style.borderRadius = '14px';
  card.style.background = '#111827';
  card.style.border = '1px solid rgba(248, 113, 113, 0.45)';
  card.style.boxShadow = '0 16px 40px rgba(0, 0, 0, 0.45)';

  const heading = document.createElement('h2');
  heading.textContent = 'Engine Initialization Failed';
  heading.style.fontSize = '16px';
  heading.style.fontWeight = '700';
  heading.style.color = '#f87171';
  heading.style.marginBottom = '8px';

  const details = document.createElement('p');
  details.textContent = message;
  details.style.fontSize = '13px';
  details.style.lineHeight = '1.5';
  details.style.color = '#cbd5e1';

  card.append(heading, details);
  banner.appendChild(card);
  container.appendChild(banner);
}

async function bootstrap(): Promise<void> {
  const canvasEl = document.getElementById('engine-canvas');
  const uiRootEl = document.getElementById('ui-root');

  try {
    if (!(canvasEl instanceof HTMLCanvasElement)) {
      throw new Error('Missing #engine-canvas element in index.html.');
    }

    if (!(uiRootEl instanceof HTMLElement)) {
      throw new Error('Missing #ui-root container in index.html.');
    }

    if (window.__ANIME_ENGINE__) {
      window.__ANIME_ENGINE__.dispose();
    }

    const engine = new Engine({
      canvas: canvasEl,
      uiRoot: uiRootEl,
    });

    window.__ANIME_ENGINE__ = engine;

    await engine.init();
    engine.start();
  } catch (error) {
    console.error('[Anime3DEngine] Bootstrap error:', error);
    renderFatalError(uiRootEl, error);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener(
    'DOMContentLoaded',
    () => {
      void bootstrap();
    },
    { once: true },
  );
} else {
  void bootstrap();
}
