import * as THREE from 'three';
import { DEFAULT_CEL_SHADING_CONFIG } from '../config/EngineConfig';
import { EngineSubsystem, QualityPreset } from '../types/EngineTypes';

const SHADOW_FRUSTUM_EXTENT = 18;
const SUN_OFFSET = new THREE.Vector3(14, 24, 12);

export class AnimeLightingRig implements EngineSubsystem {
  public readonly name = 'AnimeLightingRig';
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemisphereLight: THREE.HemisphereLight;
  public readonly rimColor: THREE.Color;
  public readonly rimPower: number;
  public readonly rimIntensity: number;

  private readonly scene: THREE.Scene;
  private readonly focusPoint = new THREE.Vector3(0, 0, 0);
  private preset: QualityPreset;

  constructor(scene: THREE.Scene, initialPreset: QualityPreset) {
    this.scene = scene;
    this.preset = initialPreset;

    this.rimColor = new THREE.Color(DEFAULT_CEL_SHADING_CONFIG.rimColor);
    this.rimPower = DEFAULT_CEL_SHADING_CONFIG.rimPower;
    this.rimIntensity = initialPreset.rimLightEnabled
      ? DEFAULT_CEL_SHADING_CONFIG.rimIntensity
      : 0;

    this.scene.background = new THREE.Color(DEFAULT_CEL_SHADING_CONFIG.backgroundColor);
    this.scene.fog = new THREE.Fog(
      DEFAULT_CEL_SHADING_CONFIG.fogColor,
      DEFAULT_CEL_SHADING_CONFIG.fogNear,
      DEFAULT_CEL_SHADING_CONFIG.fogFar,
    );

    this.hemisphereLight = new THREE.HemisphereLight(
      DEFAULT_CEL_SHADING_CONFIG.hemiSkyColor,
      DEFAULT_CEL_SHADING_CONFIG.hemiGroundColor,
      DEFAULT_CEL_SHADING_CONFIG.hemiIntensity,
    );
    this.hemisphereLight.position.set(0, 30, 0);
    this.scene.add(this.hemisphereLight);

    this.sunLight = new THREE.DirectionalLight(
      DEFAULT_CEL_SHADING_CONFIG.sunColor,
      DEFAULT_CEL_SHADING_CONFIG.sunIntensity,
    );
    this.sunLight.position.copy(SUN_OFFSET);
    this.sunLight.target.position.copy(this.focusPoint);

    this.configureShadowFrustum();
    this.applyPreset(initialPreset);

    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  public applyPreset(preset: QualityPreset): void {
    this.preset = preset;
    this.sunLight.castShadow = preset.shadowsEnabled;

    const mapSize = preset.shadowMapSize;
    if (
      this.sunLight.shadow.mapSize.x !== mapSize ||
      this.sunLight.shadow.mapSize.y !== mapSize
    ) {
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    this.sunLight.shadow.needsUpdate = true;
  }

  public setFocusPoint(target: THREE.Vector3): void {
    this.focusPoint.copy(target);
    this.sunLight.target.position.copy(this.focusPoint);
    this.sunLight.position.copy(this.focusPoint).add(SUN_OFFSET);
    this.sunLight.target.updateMatrixWorld();
  }

  public getSunDirection(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.sunLight.position).sub(this.sunLight.target.position).normalize();
  }

  public getActiveRimIntensity(): number {
    return this.preset.rimLightEnabled ? this.rimIntensity : 0;
  }

  public dispose(): void {
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    this.scene.remove(this.sunLight);
    this.scene.remove(this.sunLight.target);
    this.scene.remove(this.hemisphereLight);
    this.scene.fog = null;
  }

  private configureShadowFrustum(): void {
    const shadowCam = this.sunLight.shadow.camera;
    shadowCam.left = -SHADOW_FRUSTUM_EXTENT;
    shadowCam.right = SHADOW_FRUSTUM_EXTENT;
    shadowCam.top = SHADOW_FRUSTUM_EXTENT;
    shadowCam.bottom = -SHADOW_FRUSTUM_EXTENT;
    shadowCam.near = 1;
    shadowCam.far = 75;
    shadowCam.updateProjectionMatrix();

    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
  }
}
