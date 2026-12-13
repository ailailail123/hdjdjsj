import * as THREE from 'three';
import { DEFAULT_CEL_SHADING_CONFIG } from '../config/EngineConfig';
import { AnimeLightingRig } from '../rendering/AnimeLightingRig';

export interface CelEnvironmentMaterialOptions {
  baseColor?: THREE.ColorRepresentation;
  midShadowColor?: THREE.ColorRepresentation;
  deepShadowColor?: THREE.ColorRepresentation;
  specularColor?: THREE.ColorRepresentation;
  midThreshold?: number;
  deepThreshold?: number;
  bandSoftness?: number;
  specularThreshold?: number;
  specularIntensity?: number;
  rimColor?: THREE.ColorRepresentation;
  rimPower?: number;
  rimIntensity?: number;
  aoIntensity?: number;
  gridEnabled?: boolean;
  gridScale?: number;
  gridColor?: THREE.ColorRepresentation;
}

export interface CelEnvironmentUniforms {
  uBaseColor: THREE.IUniform<THREE.Color>;
  uMidShadowColor: THREE.IUniform<THREE.Color>;
  uDeepShadowColor: THREE.IUniform<THREE.Color>;
  uSpecularColor: THREE.IUniform<THREE.Color>;
  uMidThreshold: THREE.IUniform<number>;
  uDeepThreshold: THREE.IUniform<number>;
  uBandSoftness: THREE.IUniform<number>;
  uSpecularThreshold: THREE.IUniform<number>;
  uSpecularIntensity: THREE.IUniform<number>;
  uSunDirection: THREE.IUniform<THREE.Vector3>;
  uRimColor: THREE.IUniform<THREE.Color>;
  uRimPower: THREE.IUniform<number>;
  uRimIntensity: THREE.IUniform<number>;
  uAoIntensity: THREE.IUniform<number>;
  uGridEnabled: THREE.IUniform<number>;
  uGridScale: THREE.IUniform<number>;
  uGridColor: THREE.IUniform<THREE.Color>;
}

const VERTEX_SHADER = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  #include <shadowmap_pars_vertex>

  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;

  void main() {
    vec3 transformed = vec3(position);
    vec3 objectNormal = vec3(normal);

    #include <defaultnormal_vertex>
    #include <project_vertex>
    #include <worldpos_vertex>
    #include <shadowmap_vertex>
    #include <fog_vertex>

    vec4 celWorldPosition = modelMatrix * vec4(transformed, 1.0);
    vWorldPosition = celWorldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  #include <fog_pars_fragment>

  uniform vec3 uBaseColor;
  uniform vec3 uMidShadowColor;
  uniform vec3 uDeepShadowColor;
  uniform vec3 uSpecularColor;
  uniform float uMidThreshold;
  uniform float uDeepThreshold;
  uniform float uBandSoftness;
  uniform float uSpecularThreshold;
  uniform float uSpecularIntensity;
  uniform vec3 uSunDirection;
  uniform vec3 uRimColor;
  uniform float uRimPower;
  uniform float uRimIntensity;
  uniform float uAoIntensity;
  uniform float uGridEnabled;
  uniform float uGridScale;
  uniform vec3 uGridColor;

  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;

  float computeProceduralGrid(vec2 worldXZ, float scale) {
    vec2 coord = worldXZ / max(0.05, scale);
    vec2 derivative = fwidth(coord);
    vec2 grid = abs(fract(coord - 0.5) - 0.5) / max(derivative, vec2(0.0001));
    float minorLine = 1.0 - min(min(grid.x, grid.y), 1.0);

    vec2 majorCoord = coord / 5.0;
    vec2 majorDerivative = fwidth(majorCoord);
    vec2 majorGrid = abs(fract(majorCoord - 0.5) - 0.5) / max(majorDerivative, vec2(0.0001));
    float majorLine = 1.0 - min(min(majorGrid.x, majorGrid.y), 1.0);

    return clamp(minorLine * 0.35 + majorLine * 0.75, 0.0, 1.0);
  }

  void main() {
    vec3 normalDir = normalize(vWorldNormal);
    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    vec3 sunDir = normalize(uSunDirection);
    vec3 sunLightColor = vec3(1.0);

    #if NUM_DIR_LIGHTS > 0
      sunLightColor = directionalLights[0].color;
    #endif

    float shadowMask = getShadowMask();
    float ndotl = dot(normalDir, sunDir);
    float halfLambert = ndotl * 0.5 + 0.5;
    float litFactor = halfLambert * mix(0.35, 1.0, shadowMask);

    // 3-band multi-level anime cel shading
    float deepToMid = smoothstep(
      uDeepThreshold - uBandSoftness,
      uDeepThreshold + uBandSoftness,
      litFactor
    );
    float midToLit = smoothstep(
      uMidThreshold - uBandSoftness,
      uMidThreshold + uBandSoftness,
      litFactor
    );

    vec3 celColor = mix(uDeepShadowColor, uMidShadowColor, deepToMid);
    celColor = mix(celColor, uBaseColor, midToLit);
    celColor *= mix(vec3(0.85), sunLightColor, midToLit * 0.65);

    // Controlled ambient occlusion (upward/cavity factor preserving anime saturation)
    float skyExposure = clamp(normalDir.y * 0.5 + 0.5, 0.0, 1.0);
    float aoFactor = mix(1.0 - uAoIntensity, 1.0, skyExposure);
    vec3 hemiTint = vec3(1.0);
    #if NUM_HEMI_LIGHTS > 0
      hemiTint = mix(
        hemisphereLights[0].groundColor,
        hemisphereLights[0].skyColor,
        skyExposure
      );
    #endif
    celColor *= mix(vec3(1.0), hemiTint, 0.25) * aoFactor;

    // Crisp anime specular highlight band
    vec3 halfVector = normalize(sunDir + viewDir);
    float ndoth = max(dot(normalDir, halfVector), 0.0);
    float specBand = smoothstep(
      uSpecularThreshold - 0.015,
      uSpecularThreshold + 0.015,
      ndoth
    );
    celColor += uSpecularColor * specBand * uSpecularIntensity * shadowMask * midToLit;

    // Sun-gated Fresnel rim lighting
    float fresnel = pow(1.0 - max(dot(normalDir, viewDir), 0.0), uRimPower);
    float sunRimGate = smoothstep(-0.2, 0.6, ndotl) * mix(0.25, 1.0, shadowMask);
    celColor += uRimColor * fresnel * sunRimGate * uRimIntensity;

    // Optional anti-aliased calibration grid for floor/architecture
    if (uGridEnabled > 0.5) {
      float gridMask = computeProceduralGrid(vWorldPosition.xz, uGridScale);
      celColor = mix(celColor, uGridColor, gridMask * 0.55);
    }

    gl_FragColor = vec4(celColor, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export class CelEnvironmentMaterial extends THREE.ShaderMaterial {
  public readonly celUniforms: CelEnvironmentUniforms;

  constructor(options: CelEnvironmentMaterialOptions = {}) {
    const baseColor = new THREE.Color(options.baseColor ?? 0x6c8cff);
    const midShadowColor =
      options.midShadowColor !== undefined
        ? new THREE.Color(options.midShadowColor)
        : baseColor.clone().offsetHSL(-0.03, 0.06, -0.18);
    const deepShadowColor =
      options.deepShadowColor !== undefined
        ? new THREE.Color(options.deepShadowColor)
        : baseColor.clone().offsetHSL(-0.06, 0.1, -0.34);

    const customUniforms: CelEnvironmentUniforms = {
      uBaseColor: { value: baseColor },
      uMidShadowColor: { value: midShadowColor },
      uDeepShadowColor: { value: deepShadowColor },
      uSpecularColor: { value: new THREE.Color(options.specularColor ?? 0xffffff) },
      uMidThreshold: { value: options.midThreshold ?? 0.56 },
      uDeepThreshold: { value: options.deepThreshold ?? 0.34 },
      uBandSoftness: { value: options.bandSoftness ?? 0.025 },
      uSpecularThreshold: { value: options.specularThreshold ?? 0.96 },
      uSpecularIntensity: { value: options.specularIntensity ?? 0.35 },
      uSunDirection: { value: new THREE.Vector3(0.5, 0.8, 0.4).normalize() },
      uRimColor: {
        value: new THREE.Color(options.rimColor ?? DEFAULT_CEL_SHADING_CONFIG.rimColor),
      },
      uRimPower: { value: options.rimPower ?? DEFAULT_CEL_SHADING_CONFIG.rimPower },
      uRimIntensity: {
        value: options.rimIntensity ?? DEFAULT_CEL_SHADING_CONFIG.rimIntensity,
      },
      uAoIntensity: { value: options.aoIntensity ?? 0.22 },
      uGridEnabled: { value: options.gridEnabled ? 1.0 : 0.0 },
      uGridScale: { value: options.gridScale ?? 1.0 },
      uGridColor: { value: new THREE.Color(options.gridColor ?? 0xa5b4fc) },
    };

    const mergedUniforms = THREE.UniformsUtils.merge([
      THREE.UniformsLib.common,
      THREE.UniformsLib.lights,
      THREE.UniformsLib.fog,
      customUniforms,
    ]);

    super({
      uniforms: mergedUniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      lights: true,
      fog: true,
    });

    this.celUniforms = {
      uBaseColor: mergedUniforms.uBaseColor,
      uMidShadowColor: mergedUniforms.uMidShadowColor,
      uDeepShadowColor: mergedUniforms.uDeepShadowColor,
      uSpecularColor: mergedUniforms.uSpecularColor,
      uMidThreshold: mergedUniforms.uMidThreshold,
      uDeepThreshold: mergedUniforms.uDeepThreshold,
      uBandSoftness: mergedUniforms.uBandSoftness,
      uSpecularThreshold: mergedUniforms.uSpecularThreshold,
      uSpecularIntensity: mergedUniforms.uSpecularIntensity,
      uSunDirection: mergedUniforms.uSunDirection,
      uRimColor: mergedUniforms.uRimColor,
      uRimPower: mergedUniforms.uRimPower,
      uRimIntensity: mergedUniforms.uRimIntensity,
      uAoIntensity: mergedUniforms.uAoIntensity,
      uGridEnabled: mergedUniforms.uGridEnabled,
      uGridScale: mergedUniforms.uGridScale,
      uGridColor: mergedUniforms.uGridColor,
    };
  }

  public syncWithLightingRig(rig: AnimeLightingRig): void {
    rig.getSunDirection(this.celUniforms.uSunDirection.value);
    this.celUniforms.uRimColor.value.copy(rig.rimColor);
    this.celUniforms.uRimPower.value = rig.rimPower;
    this.celUniforms.uRimIntensity.value = rig.getActiveRimIntensity();
  }
}
