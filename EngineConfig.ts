import { QualityPreset, QualityTier } from '../types/EngineTypes';

export const QUALITY_PRESETS: Readonly<Record<QualityTier, QualityPreset>> = {
  low: {
    tier: 'low',
    maxPixelRatio: 1.25,
    minResolutionScale: 0.65,
    shadowMapSize: 512,
    shadowsEnabled: false,
    antialias: false,
    outlineEnabled: true,
    rimLightEnabled: true,
    targetFps: 60,
  },
  medium: {
    tier: 'medium',
    maxPixelRatio: 1.75,
    minResolutionScale: 0.75,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    antialias: true,
    outlineEnabled: true,
    rimLightEnabled: true,
    targetFps: 60,
  },
  high: {
    tier: 'high',
    maxPixelRatio: 2.0,
    minResolutionScale: 0.8,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    antialias: true,
    outlineEnabled: true,
    rimLightEnabled: true,
    targetFps: 60,
  },
};

export const ENGINE_TIMING = {
  fixedTimeStep: 1 / 60,
  maxDeltaTime: 0.05,
  maxFixedSubSteps: 4,
} as const;

export const DEFAULT_CEL_SHADING_CONFIG = {
  backgroundColor: 0x131929,
  fogColor: 0x182136,
  fogNear: 28,
  fogFar: 95,
  sunColor: 0xfff8ee,
  sunIntensity: 2.35,
  hemiSkyColor: 0xa6cbff,
  hemiGroundColor: 0x3b334a,
  hemiIntensity: 0.95,
  rimColor: 0x90e0ef,
  rimPower: 3.2,
  rimIntensity: 0.65,
  outlineColor: 0x1b1526,
  outlineThickness: 0.015,
} as const;

export function detectDefaultQualityTier(): QualityTier {
  if (typeof navigator === 'undefined') {
    return 'medium';
  }

  const ua = navigator.userAgent;
  const isIPadOS =
    /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isMobile = /Android|iPhone|iPod|Mobile/i.test(ua);

  if (isIPadOS) {
    return 'medium';
  }

  if (isMobile) {
    return 'low';
  }

  return 'high';
}
