import * as THREE from 'three';
import { DEFAULT_CEL_SHADING_CONFIG } from '../config/EngineConfig';
import { EngineSubsystem, QualityPreset } from '../types/EngineTypes';

export interface OutlineAttachOptions {
  color?: THREE.ColorRepresentation;
  thickness?: number;
  alpha?: number;
}

interface ManagedOutlineEntry {
  target: THREE.Mesh;
  outlineMesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
}

const OUTLINE_VERTEX_SHADER = /* glsl */ `
  #include <common>
  #include <color_pars_vertex>
  #include <skinning_pars_vertex>
  #include <fog_pars_vertex>

  uniform float uOutlineThickness;

  void main() {
    #include <color_vertex>
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>

    vec4 baseMvPosition = modelViewMatrix * vec4(transformed, 1.0);
    float viewDepth = max(0.25, -baseMvPosition.z);
    float distanceCompensation = clamp(viewDepth * 0.16, 0.55, 2.0);

    float thicknessMask = 1.0;
    #ifdef USE_COLOR
      thicknessMask = vColor.r;
    #endif

    vec3 normalDir = length(objectNormal) > 0.0001 ? normalize(objectNormal) : vec3(0.0, 1.0, 0.0);
    vec3 extrudedPosition = transformed + normalDir * (uOutlineThickness * distanceCompensation * thicknessMask);

    vec4 mvPosition = modelViewMatrix * vec4(extrudedPosition, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    #include <fog_vertex>
  }
`;

const OUTLINE_FRAGMENT_SHADER = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>

  uniform vec3 uOutlineColor;
  uniform float uOutlineAlpha;

  void main() {
    if (uOutlineAlpha <= 0.01) {
      discard;
    }

    gl_FragColor = vec4(uOutlineColor, uOutlineAlpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export class OutlineRenderer implements EngineSubsystem {
  public readonly name = 'OutlineRenderer';

  private readonly entries = new Map<THREE.Mesh, ManagedOutlineEntry>();
  private enabled: boolean;

  constructor(initialPreset: QualityPreset) {
    this.enabled = initialPreset.outlineEnabled;
  }

  public applyPreset(preset: QualityPreset): void {
    this.setEnabled(preset.outlineEnabled);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    for (const entry of this.entries.values()) {
      entry.outlineMesh.visible = enabled;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public attachOutline(
    targetMesh: THREE.Mesh,
    options: OutlineAttachOptions = {},
  ): THREE.Mesh {
    const existing = this.entries.get(targetMesh);
    if (existing) {
      this.updateOutlineOptions(existing, options);
      return existing.outlineMesh;
    }

    const hasVertexColors = targetMesh.geometry.hasAttribute('color');
    const uniforms = THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uOutlineColor: {
          value: new THREE.Color(options.color ?? DEFAULT_CEL_SHADING_CONFIG.outlineColor),
        },
        uOutlineThickness: {
          value: options.thickness ?? DEFAULT_CEL_SHADING_CONFIG.outlineThickness,
        },
        uOutlineAlpha: {
          value: options.alpha ?? 1.0,
        },
      },
    ]);

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: OUTLINE_VERTEX_SHADER,
      fragmentShader: OUTLINE_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: true,
      depthTest: true,
      fog: true,
      transparent: (options.alpha ?? 1.0) < 1.0,
      vertexColors: hasVertexColors,
    });

    const outlineMesh = this.createOutlineMesh(targetMesh, material);
    outlineMesh.name = `${targetMesh.name || 'Mesh'}_Outline`;
    outlineMesh.visible = this.enabled;
    outlineMesh.castShadow = false;
    outlineMesh.receiveShadow = false;
    outlineMesh.frustumCulled = targetMesh.frustumCulled;
    // Prevent raycasting or camera collision checks from hitting the extruded outline hull
    outlineMesh.raycast = () => {};

    targetMesh.add(outlineMesh);
    this.entries.set(targetMesh, {
      target: targetMesh,
      outlineMesh,
      material,
    });

    return outlineMesh;
  }

  public detachOutline(targetMesh: THREE.Mesh): void {
    const entry = this.entries.get(targetMesh);
    if (!entry) {
      return;
    }

    targetMesh.remove(entry.outlineMesh);
    entry.material.dispose();
    this.entries.delete(targetMesh);
  }

  public getOutlineCount(): number {
    return this.entries.size;
  }

  public dispose(): void {
    for (const entry of this.entries.values()) {
      entry.target.remove(entry.outlineMesh);
      entry.material.dispose();
    }
    this.entries.clear();
  }

  private createOutlineMesh(
    targetMesh: THREE.Mesh,
    material: THREE.ShaderMaterial,
  ): THREE.Mesh {
    if (targetMesh instanceof THREE.SkinnedMesh) {
      const skinnedOutline = new THREE.SkinnedMesh(targetMesh.geometry, material);
      skinnedOutline.bind(targetMesh.skeleton, targetMesh.bindMatrix);
      return skinnedOutline;
    }

    return new THREE.Mesh(targetMesh.geometry, material);
  }

  private updateOutlineOptions(
    entry: ManagedOutlineEntry,
    options: OutlineAttachOptions,
  ): void {
    if (options.color !== undefined) {
      entry.material.uniforms.uOutlineColor.value.set(options.color);
    }
    if (options.thickness !== undefined) {
      entry.material.uniforms.uOutlineThickness.value = options.thickness;
    }
    if (options.alpha !== undefined) {
      entry.material.uniforms.uOutlineAlpha.value = options.alpha;
      entry.material.transparent = options.alpha < 1.0;
      entry.material.needsUpdate = true;
    }
  }
}
