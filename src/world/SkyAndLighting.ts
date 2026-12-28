import * as THREE from 'three';

export interface HeightFogUniforms {
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uFogHeightFalloff: { value: number };
  uFogBaseHeight: { value: number };
  uFogMaxOpacity: { value: number };
}

/**
 * Enhanced "Sun of Austerlitz" December morning atmosphere:
 * Crisp golden sun breaking through valley mist, cool blue sky shadows, and gentle drifting winter snow motes.
 */
export class SkyAndLighting {
  public sunLight: THREE.DirectionalLight;
  public hemiLight: THREE.HemisphereLight;
  public bounceLight: THREE.DirectionalLight;
  public skyMesh: THREE.Mesh;

  private snowPoints: THREE.Points;
  private snowPositions: Float32Array;
  private readonly snowCount = 900;
  private skyUniforms: {
    uZenithColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGroundColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
  };

  // Lifting morning valley fog (dense at battle start, burns off over first 90s as Sun rises!)
  public morningFogFactor = 1.0;

  public fogUniforms: HeightFogUniforms = {
    uFogColor: { value: new THREE.Color('#cfdbe3') },
    uFogDensity: { value: 0.00088 },
    uFogHeightFalloff: { value: 0.044 },
    uFogBaseHeight: { value: -6.0 },
    uFogMaxOpacity: { value: 0.76 },
  };

  private sunDir = new THREE.Vector3(0.74, 0.39, -0.54).normalize();

  constructor(scene: THREE.Scene) {
    const skyGeo = new THREE.SphereGeometry(2200, 32, 18);
    this.skyUniforms = {
      uZenithColor: { value: new THREE.Color('#3b6aa0') },
      uHorizonColor: { value: new THREE.Color('#e3e5de') },
      uGroundColor: { value: new THREE.Color('#75846e') },
      uSunDir: { value: this.sunDir.clone() },
      uSunColor: { value: new THREE.Color('#ffefc0') },
    };
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGroundColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vDir;

        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col;
          if (h >= 0.0) {
            float t = pow(clamp(h, 0.0, 1.0), 0.5);
            col = mix(uHorizonColor, uZenithColor, t);
          } else {
            float t = clamp(-h * 4.0, 0.0, 1.0);
            col = mix(uHorizonColor, uGroundColor, t);
          }

          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          float sunDisc = smoothstep(0.9986, 0.9995, sunDot);
          float sunGlow = pow(sunDot, 9.0) * 0.38 + pow(sunDot, 56.0) * 0.5;
          col += uSunColor * (sunGlow + sunDisc * 1.45);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;
    scene.add(this.skyMesh);

    // Golden winter sun with wide crisp shadows
    this.sunLight = new THREE.DirectionalLight('#fff0cc', 2.65);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    const d = 310;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 25;
    this.sunLight.shadow.camera.far = 920;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.09;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight('#a8ccf0', '#5a6848', 0.95);
    scene.add(this.hemiLight);

    this.bounceLight = new THREE.DirectionalLight('#bfd4e8', 0.42);
    this.bounceLight.position.set(-140, 80, 160);
    scene.add(this.bounceLight);

    // Subtle drifting winter snow / morning frost motes
    this.snowPositions = new Float32Array(this.snowCount * 3);
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 260;
      this.snowPositions[i * 3 + 1] = Math.random() * 85;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 260;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: '#ffffff',
      size: 0.42,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.frustumCulled = false;
    scene.add(this.snowPoints);

    this.update(new THREE.Vector3(), 0);
  }

  public applyHeightFog(material: THREE.MeshStandardMaterial): void {
    const uniforms = this.fogUniforms;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uFogColor = uniforms.uFogColor;
      shader.uniforms.uFogDensity = uniforms.uFogDensity;
      shader.uniforms.uFogHeightFalloff = uniforms.uFogHeightFalloff;
      shader.uniforms.uFogBaseHeight = uniforms.uFogBaseHeight;
      shader.uniforms.uFogMaxOpacity = uniforms.uFogMaxOpacity;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vWorldPosFog;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vWorldPosFog = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vWorldPosFog;
           uniform vec3 uFogColor;
           uniform float uFogDensity;
           uniform float uFogHeightFalloff;
           uniform float uFogBaseHeight;
           uniform float uFogMaxOpacity;`
        )
        .replace(
          '#include <fog_fragment>',
          `
          float dist = length(cameraPosition - vWorldPosFog);
          float distFactor = 1.0 - exp(-pow(dist * uFogDensity, 1.35));
          float hRel = max(vWorldPosFog.y - uFogBaseHeight, 0.0);
          float heightFactor = exp(-hRel * uFogHeightFalloff);
          float fogAmt = clamp(distFactor * (0.42 + 0.58 * heightFactor), 0.0, uFogMaxOpacity);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, fogAmt);
          `
        );
    };
    material.needsUpdate = true;
  }

  public setBattlefieldAtmosphere(
    id: 'austerlitz' | 'waterloo' | 'borodino' | 'random',
    biome?: 'winter' | 'summer' | 'autumn' | 'dawn'
  ): void {
    const mode =
      id === 'random'
        ? biome === 'winter'
          ? 'austerlitz'
          : biome === 'summer'
            ? 'waterloo'
            : biome === 'autumn'
              ? 'borodino'
              : 'dawn'
        : id;

    if (mode === 'waterloo') {
      this.skyUniforms.uZenithColor.value.set('#4c6b8c');
      this.skyUniforms.uHorizonColor.value.set('#d4dcd8');
      this.fogUniforms.uFogColor.value.set('#ccd6d2');
      this.sunLight.color.set('#fff3db');
      this.sunLight.intensity = 2.4;
      this.snowPoints.visible = false;
    } else if (mode === 'borodino') {
      this.skyUniforms.uZenithColor.value.set('#446d9e');
      this.skyUniforms.uHorizonColor.value.set('#e8d9bd');
      this.fogUniforms.uFogColor.value.set('#dcd0b8');
      this.sunLight.color.set('#ffe4b3');
      this.sunLight.intensity = 2.65;
      this.snowPoints.visible = false;
    } else if (mode === 'dawn') {
      this.skyUniforms.uZenithColor.value.set('#355685');
      this.skyUniforms.uHorizonColor.value.set('#f0cdb0');
      this.fogUniforms.uFogColor.value.set('#e4c8b4');
      this.sunLight.color.set('#ffd9a0');
      this.sunLight.intensity = 2.55;
      this.snowPoints.visible = false;
    } else {
      this.skyUniforms.uZenithColor.value.set('#3b6aa0');
      this.skyUniforms.uHorizonColor.value.set('#e3e5de');
      this.fogUniforms.uFogColor.value.set('#cfdbe3');
      this.sunLight.color.set('#fff0cc');
      this.sunLight.intensity = 2.65;
      this.snowPoints.visible = true;
    }
    this.morningFogFactor = mode === 'austerlitz' || mode === 'dawn' ? 0.9 : 0.35;
  }

  public update(focusPos: THREE.Vector3, dt = 0.016, battleElapsed = 0): void {
    // Lifting Austerlitz Morning Mist: thick valley fog burns off gracefully over first 90s of battle!
    const liftT = THREE.MathUtils.clamp(battleElapsed / 90, 0, 1);
    const activeMist = THREE.MathUtils.lerp(this.morningFogFactor, 0.0, liftT);
    this.fogUniforms.uFogDensity.value = THREE.MathUtils.lerp(0.00085, 0.00175, activeMist);
    this.fogUniforms.uFogHeightFalloff.value = THREE.MathUtils.lerp(0.044, 0.026, activeMist);

    this.skyMesh.position.copy(focusPos);

    const snap = 5.0;
    const tx = Math.round(focusPos.x / snap) * snap;
    const tz = Math.round(focusPos.z / snap) * snap;
    this.sunLight.target.position.set(tx, 0, tz);
    this.sunLight.position.set(
      tx + this.sunDir.x * 340,
      this.sunDir.y * 340,
      tz + this.sunDir.z * 340
    );

    // Drift winter snow motes gently around camera focus
    const half = 130;
    const pos = this.snowPositions;
    for (let i = 0; i < this.snowCount; i++) {
      const idx = i * 3;
      pos[idx] += 3.2 * dt;
      pos[idx + 1] -= 2.4 * dt;
      pos[idx + 2] += 1.5 * dt;

      if (pos[idx] - focusPos.x > half) pos[idx] -= 260;
      else if (pos[idx] - focusPos.x < -half) pos[idx] += 260;
      if (pos[idx + 2] - focusPos.z > half) pos[idx + 2] -= 260;
      else if (pos[idx + 2] - focusPos.z < -half) pos[idx + 2] += 260;
      if (pos[idx + 1] < -2) pos[idx + 1] += 85;
    }
    (this.snowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
