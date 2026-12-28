import * as THREE from 'three';
import { PhysicsWorld } from '../core/PhysicsWorld';
import { SkyAndLighting } from './SkyAndLighting';

export type BattlefieldId = 'austerlitz' | 'waterloo' | 'borodino' | 'random';
export type RandomBiome = 'winter' | 'summer' | 'autumn' | 'dawn';

export interface RandomHill {
  x: number;
  z: number;
  rx: number;
  rz: number;
  height: number;
}

export interface RiverSpec {
  axis: 'ns' | 'ew'; // 'ns' = runs along Z (x = fn(z)), 'ew' = runs along X (z = fn(x))
  offset: number;
  amp1: number;
  freq1: number;
  phase1: number;
  amp2: number;
  freq2: number;
  phase2: number;
  halfWidth: number;
}

export interface RandomMapConfig {
  seed: number;
  title: string;
  biome: RandomBiome;
  rivers: RiverSpec[];
  hills: RandomHill[];
  hasLake: boolean;
  lakeX: number;
  lakeZ: number;
  lakeR: number;
}

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

const RANDOM_TITLES = [
  'CROSSING OF THE ELBE',
  'BRIDGE OF LODI',
  'RIVER BEREZINA',
  'HEIGHTS OF JENA',
  'FIELDS OF MARENGO',
  'DANUBE BRIDGEHEAD',
  'VALLEY OF WAGRAM',
  'PASSAGE OF THE RHINE',
  'FRIEDLAND FORD',
  'RIDGE OF EYLU',
];

export class Terrain {
  public readonly size = 2000;
  public readonly segments = 192;
  public readonly halfSize = 1000;
  public readonly waterLevel = -1.5;

  public battlefield: BattlefieldId = 'austerlitz';
  public randomConfig: RandomMapConfig | null = null;
  public activeRivers: RiverSpec[] = [];
  public mesh!: THREE.Mesh;
  public waterMesh!: THREE.Mesh;

  private heights: Float32Array;
  private stride: number;
  private waterTime = 0;

  constructor(
    private scene: THREE.Scene,
    _physics: PhysicsWorld,
    private sky: SkyAndLighting
  ) {
    this.stride = this.segments + 1;
    this.heights = new Float32Array(this.stride * this.stride);
    this.rebuild('austerlitz');
  }

  public static generateRandomConfig(seed: number): RandomMapConfig {
    let s = Math.abs(Math.floor(seed)) || 1805;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    const biomes: RandomBiome[] = ['winter', 'summer', 'autumn', 'dawn'];
    const biome = biomes[Math.floor(rand() * biomes.length)];
    const title = RANDOM_TITLES[Math.floor(rand() * RANDOM_TITLES.length)];

    // River layout: 65% East-West dividing river (classic contested river crossing!), 35% North-South + optional tributary
    const rivers: RiverSpec[] = [];
    const primaryEW = rand() < 0.68;
    if (primaryEW) {
      rivers.push({
        axis: 'ew',
        offset: (rand() - 0.5) * 110, // Runs right across the central valley (-55 .. +55)
        amp1: 42 + rand() * 48,
        freq1: 0.0038 + rand() * 0.0022,
        phase1: rand() * Math.PI * 2,
        amp2: 14 + rand() * 16,
        freq2: 0.009 + rand() * 0.004,
        phase2: rand() * Math.PI * 2,
        halfWidth: 21 + rand() * 7,
      });
      if (rand() < 0.35) {
        // Optional flanking N-S stream
        rivers.push({
          axis: 'ns',
          offset: (rand() < 0.5 ? -1 : 1) * (340 + rand() * 160),
          amp1: 35 + rand() * 35,
          freq1: 0.0048 + rand() * 0.002,
          phase1: rand() * Math.PI * 2,
          amp2: 12,
          freq2: 0.01,
          phase2: rand() * Math.PI * 2,
          halfWidth: 18,
        });
      }
    } else {
      rivers.push({
        axis: 'ns',
        offset: (rand() - 0.5) * 280,
        amp1: 48 + rand() * 45,
        freq1: 0.0042 + rand() * 0.0024,
        phase1: rand() * Math.PI * 2,
        amp2: 16 + rand() * 14,
        freq2: 0.0095 + rand() * 0.004,
        phase2: rand() * Math.PI * 2,
        halfWidth: 22 + rand() * 6,
      });
    }

    const hills: RandomHill[] = [];
    const hillCount = 5 + Math.floor(rand() * 3);
    const distToRivers = (hx: number, hz: number) => {
      let minD = Infinity;
      for (const r of rivers) {
        const c =
          r.offset +
          Math.sin((r.axis === 'ns' ? hz : hx) * r.freq1 + r.phase1) * r.amp1 +
          Math.cos((r.axis === 'ns' ? hz : hx) * r.freq2 + r.phase2) * r.amp2;
        const d = Math.abs((r.axis === 'ns' ? hx : hz) - c);
        if (d < minD) minD = d;
      }
      return minD;
    };

    for (let attempt = 0; attempt < 60 && hills.length < hillCount; attempt++) {
      const hx = (rand() - 0.5) * 1250;
      const hz = (rand() - 0.5) * 920;
      // Keep tall hills well back from rivers so we NEVER create sheer canyon cliffs beside bridges!
      if (distToRivers(hx, hz) < 200) continue;
      hills.push({
        x: hx,
        z: hz,
        rx: 145 + rand() * 140,
        rz: 125 + rand() * 120,
        height: 16 + rand() * 18,
      });
    }

    const hasLake = rand() < 0.4;
    const lakeX = (rand() < 0.5 ? -1 : 1) * (410 + rand() * 190);
    const lakeZ = (rand() - 0.5) * 200;
    const lakeR = 72 + rand() * 34;

    return { seed, title, biome, rivers, hills, hasLake, lakeX, lakeZ, lakeR };
  }

  public rebuild(battlefield: BattlefieldId, randomSeed?: number): void {
    this.battlefield = battlefield;
    if (battlefield === 'random') {
      this.randomConfig = Terrain.generateRandomConfig(
        randomSeed ?? Math.floor(1000 + Math.random() * 8999)
      );
      this.activeRivers = this.randomConfig.rivers;
    } else {
      this.randomConfig = null;
      this.activeRivers = this.getHistoricRivers(battlefield);
    }

    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      (this.mesh.material as THREE.Material).dispose();
    }
    if (this.waterMesh) {
      this.scene.remove(this.waterMesh);
      this.waterMesh.geometry.dispose();
      (this.waterMesh.material as THREE.Material).dispose();
    }

    const step = this.size / this.segments;
    for (let iz = 0; iz <= this.segments; iz++) {
      for (let ix = 0; ix <= this.segments; ix++) {
        const wx = -this.halfSize + ix * step;
        const wz = -this.halfSize + iz * step;
        this.heights[iz * this.stride + ix] = this.computeHeight(wx, wz);
      }
    }

    // 2-pass gentle elevation smoothing so hills & ridges have believable, silky slopes (zero triangle kinks!)
    const tmpHeights = new Float32Array(this.heights.length);
    for (let pass = 0; pass < 2; pass++) {
      tmpHeights.set(this.heights);
      for (let iz = 1; iz < this.segments; iz++) {
        for (let ix = 1; ix < this.segments; ix++) {
          const idx = iz * this.stride + ix;
          const wx = -this.halfSize + ix * step;
          const wz = -this.halfSize + iz * step;
          // Preserve crisp flat frozen ponds on Austerlitz
          if (this.isOnFrozenPond(wx, wz)) continue;
          const c = tmpHeights[idx];
          const avg =
            (tmpHeights[idx - 1] +
              tmpHeights[idx + 1] +
              tmpHeights[idx - this.stride] +
              tmpHeights[idx + this.stride]) *
            0.25;
          this.heights[idx] = c * 0.55 + avg * 0.45;
        }
      }
    }

    const vertexCount = this.stride * this.stride;
    const gridVerts = new Float32Array(vertexCount * 3);
    for (let iz = 0; iz <= this.segments; iz++) {
      for (let ix = 0; ix <= this.segments; ix++) {
        const idx = iz * this.stride + ix;
        gridVerts[idx * 3] = -this.halfSize + ix * step;
        gridVerts[idx * 3 + 1] = this.heights[idx];
        gridVerts[idx * 3 + 2] = -this.halfSize + iz * step;
      }
    }

    const triCount = this.segments * this.segments * 2;
    const indices = new Uint32Array(triCount * 3);
    let ptr = 0;
    for (let iz = 0; iz < this.segments; iz++) {
      for (let ix = 0; ix < this.segments; ix++) {
        const a = iz * this.stride + ix;
        const b = a + 1;
        const c = a + this.stride;
        const d = c + 1;
        if ((ix + iz) % 2 === 0) {
          indices[ptr++] = a;
          indices[ptr++] = c;
          indices[ptr++] = b;
          indices[ptr++] = b;
          indices[ptr++] = c;
          indices[ptr++] = d;
        } else {
          indices[ptr++] = a;
          indices[ptr++] = c;
          indices[ptr++] = d;
          indices[ptr++] = a;
          indices[ptr++] = d;
          indices[ptr++] = b;
        }
      }
    }

    const visPositions = new Float32Array(triCount * 9);
    const visColors = new THREE.Float32BufferAttribute(new Float32Array(triCount * 9), 3);

    const effectiveBiome =
      battlefield === 'random'
        ? this.randomConfig!.biome
        : battlefield === 'waterloo'
          ? 'summer'
          : battlefield === 'borodino'
            ? 'autumn'
            : 'winter';

    const colLow = new THREE.Color(
      effectiveBiome === 'summer'
        ? '#3d6630'
        : effectiveBiome === 'autumn'
          ? '#6c6a38'
          : effectiveBiome === 'dawn'
            ? '#4c6642'
            : '#4f6138'
    );
    const colMid = new THREE.Color(
      effectiveBiome === 'summer'
        ? '#5e8842'
        : effectiveBiome === 'autumn'
          ? '#91874d'
          : effectiveBiome === 'dawn'
            ? '#748454'
            : '#6e804b'
    );
    const colField = new THREE.Color(
      effectiveBiome === 'summer'
        ? '#b09a52'
        : effectiveBiome === 'autumn'
          ? '#a68c4c'
          : effectiveBiome === 'dawn'
            ? '#a38d5e'
            : '#8e8357'
    );
    const colHigh = new THREE.Color(
      effectiveBiome === 'summer'
        ? '#7b9958'
        : effectiveBiome === 'autumn'
          ? '#aba06e'
          : effectiveBiome === 'dawn'
            ? '#9a9e82'
            : '#a0aa90'
    );
    const colSnow = new THREE.Color('#dbe3e1');
    const colRoad = new THREE.Color('#7a6850');
    const colCobble = new THREE.Color('#8e877b');
    const colFrozenPond = new THREE.Color('#8bb6d1');
    const colRiverbed = new THREE.Color('#3b463d');
    const colBankMud = new THREE.Color('#665845');
    const tmpCol = new THREE.Color();

    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();

    for (let t = 0; t < triCount; t++) {
      const i0 = indices[t * 3];
      const i1 = indices[t * 3 + 1];
      const i2 = indices[t * 3 + 2];

      p0.set(gridVerts[i0 * 3], gridVerts[i0 * 3 + 1], gridVerts[i0 * 3 + 2]);
      p1.set(gridVerts[i1 * 3], gridVerts[i1 * 3 + 1], gridVerts[i1 * 3 + 2]);
      p2.set(gridVerts[i2 * 3], gridVerts[i2 * 3 + 1], gridVerts[i2 * 3 + 2]);

      const base = t * 9;
      visPositions[base] = p0.x;
      visPositions[base + 1] = p0.y;
      visPositions[base + 2] = p0.z;
      visPositions[base + 3] = p1.x;
      visPositions[base + 4] = p1.y;
      visPositions[base + 5] = p1.z;
      visPositions[base + 6] = p2.x;
      visPositions[base + 7] = p2.y;
      visPositions[base + 8] = p2.z;

      const avgX = (p0.x + p1.x + p2.x) / 3;
      const avgY = (p0.y + p1.y + p2.y) / 3;
      const avgZ = (p0.z + p1.z + p2.z) / 3;

      if (this.isOnFrozenPond(avgX, avgZ) && avgY < -0.5) {
        tmpCol.copy(colFrozenPond);
        tmpCol.offsetHSL(0, 0, (hash2(t * 0.13, avgX) - 0.5) * 0.08);
      } else if (avgY < this.waterLevel - 0.6) {
        tmpCol.copy(colRiverbed);
      } else if (avgY < this.waterLevel + 1.4 && this.getRiverDistance(avgX, avgZ) < 42) {
        tmpCol.copy(colBankMud).lerp(colLow, THREE.MathUtils.clamp((avgY - this.waterLevel) / 1.4, 0, 1));
      } else {
        const hNorm = THREE.MathUtils.clamp((avgY + 14) / 64, 0, 1);
        if (hNorm < 0.36) {
          tmpCol.copy(colLow).lerp(colMid, hNorm / 0.36);
        } else if (hNorm < 0.72) {
          tmpCol.copy(colMid).lerp(colHigh, (hNorm - 0.36) / 0.36);
        } else {
          tmpCol
            .copy(colHigh)
            .lerp(effectiveBiome === 'winter' ? colSnow : colField, (hNorm - 0.72) / 0.28);
        }

        const fieldNoise = noise2D(avgX * 0.0055 + 14.3, avgZ * 0.0055 - 6.1);
        if (fieldNoise > 0.56 && avgY > 0 && avgY < 36) {
          tmpCol.lerp(colField, THREE.MathUtils.smoothstep(fieldNoise, 0.56, 0.76) * 0.52);
        }

        if (effectiveBiome === 'winter') {
          const snowNoise = noise2D(avgX * 0.012 + 9.2, avgZ * 0.012 - 4.7);
          if (snowNoise > 0.56 && avgY > 18.0) {
            tmpCol.lerp(colSnow, THREE.MathUtils.smoothstep(snowNoise, 0.56, 0.76) * 0.72);
          }
        }

        if (battlefield === 'austerlitz') {
          const cityDist = Math.hypot(avgX - 12, avgZ + 10);
          if (cityDist < 62) tmpCol.lerp(colCobble, (1 - cityDist / 62) * 0.65);
        }

        // Soft, painterly military dirt roads (wide smooth fade so no jagged triangle checkerboard on snow!)
        const roadEW = Math.sin(avgX * 0.0055) * 38 - 12;
        const roadNS = Math.sin(avgZ * 0.0048) * 30 + 10;
        const dEW = Math.abs(avgZ - roadEW);
        const dNS = Math.abs(avgX - roadNS);
        if (dEW < 15.0) {
          tmpCol.lerp(colRoad, (1 - THREE.MathUtils.smoothstep(dEW, 3.0, 15.0)) * 0.36);
        }
        if (dNS < 14.0) {
          tmpCol.lerp(colRoad, (1 - THREE.MathUtils.smoothstep(dNS, 3.0, 14.0)) * 0.32);
        }

        tmpCol.offsetHSL(0, 0, (hash2(t * 0.19, avgY * 0.27) - 0.5) * 0.032);
      }

      for (let v = 0; v < 3; v++) {
        visColors.setXYZ(t * 3 + v, tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(visPositions, 3));
    geo.setAttribute('color', visColors);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.03,
      flatShading: true,
    });
    this.sky.applyHeightFog(mat);

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    this.scene.add(this.mesh);

    this.buildWaterPlane(effectiveBiome);
  }

  private getHistoricRivers(bf: BattlefieldId): RiverSpec[] {
    if (bf === 'waterloo') {
      // Lasne River winding East-West through the central-south valley!
      return [
        {
          axis: 'ew',
          offset: 68,
          amp1: 42,
          freq1: 0.0044,
          phase1: 0.5,
          amp2: 14,
          freq2: 0.011,
          phase2: 1.2,
          halfWidth: 22,
        },
      ];
    }
    if (bf === 'borodino') {
      // Kolocha River winding East-West separating the northern ridge from the central redoubt!
      return [
        {
          axis: 'ew',
          offset: -115,
          amp1: 44,
          freq1: 0.0048,
          phase1: 0.2,
          amp2: 14,
          freq2: 0.01,
          phase2: 2.1,
          halfWidth: 23,
        },
      ];
    }
    // Austerlitz 1805: Goldbach River winding North-South on the western sector + East-West Santon stream!
    return [
      {
        axis: 'ns',
        offset: -325,
        amp1: 48,
        freq1: 0.0058,
        phase1: 0,
        amp2: 14,
        freq2: 0.013,
        phase2: 0.8,
        halfWidth: 22,
      },
    ];
  }

  private buildWaterPlane(biome: RandomBiome): void {
    // Subdivided shimmering water surface at y = waterLevel (covers all carved river channels & lakes!)
    const waterGeo = new THREE.PlaneGeometry(this.size - 40, this.size - 40, 96, 96);
    waterGeo.rotateX(-Math.PI * 0.5);

    const waterColor =
      biome === 'winter'
        ? '#265c7a'
        : biome === 'autumn'
          ? '#2c5c6e'
          : biome === 'dawn'
            ? '#2e637f'
            : '#226688';

    const waterMat = new THREE.MeshStandardMaterial({
      color: waterColor,
      roughness: 0.16,
      metalness: 0.32,
      transparent: true,
      opacity: 0.84,
      flatShading: true,
    });
    this.sky.applyHeightFog(waterMat);

    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = this.waterLevel;
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);
  }

  public updateWater(dt: number): void {
    if (!this.waterMesh) return;
    this.waterTime += dt;
    // Gentle subtle vertical water swell so sunlight glints softly across rivers & lakes!
    this.waterMesh.position.y = this.waterLevel + Math.sin(this.waterTime * 1.6) * 0.08;
  }

  public evalRiverCenter(r: RiverSpec, alongCoord: number): number {
    return (
      r.offset +
      Math.sin(alongCoord * r.freq1 + r.phase1) * r.amp1 +
      Math.cos(alongCoord * r.freq2 + r.phase2) * r.amp2
    );
  }

  public evalRiverSlope(r: RiverSpec, alongCoord: number): number {
    return (
      Math.cos(alongCoord * r.freq1 + r.phase1) * r.amp1 * r.freq1 -
      Math.sin(alongCoord * r.freq2 + r.phase2) * r.amp2 * r.freq2
    );
  }

  public getRiverDistance(x: number, z: number): number {
    let minD = Infinity;
    for (const r of this.activeRivers) {
      const d =
        r.axis === 'ns'
          ? Math.abs(x - this.evalRiverCenter(r, z))
          : Math.abs(z - this.evalRiverCenter(r, x));
      if (d < minD) minD = d;
    }
    return minD;
  }

  /**
   * Finds the nearest river crossing geometry for snapping pontoon bridges cleanly from bank to bank!
   */
  public getNearestRiverCrossing(
    x: number,
    z: number
  ): { x: number; z: number; angle: number; spanLength: number; dist: number } | null {
    let best: { x: number; z: number; angle: number; spanLength: number; dist: number } | null =
      null;

    for (const r of this.activeRivers) {
      if (r.axis === 'ns') {
        const cx = this.evalRiverCenter(r, z);
        const dist = Math.abs(x - cx);
        if (!best || dist < best.dist) {
          const dxdz = this.evalRiverSlope(r, z);
          const angle = Math.atan2(1, -dxdz);
          best = { x: cx, z, angle, spanLength: r.halfWidth * 3.1 + 10, dist };
        }
      } else {
        const cz = this.evalRiverCenter(r, x);
        const dist = Math.abs(z - cz);
        if (!best || dist < best.dist) {
          const dzdx = this.evalRiverSlope(r, x);
          const angle = Math.atan2(-dzdx, 1);
          best = { x, z: cz, angle, spanLength: r.halfWidth * 3.1 + 10, dist };
        }
      }
    }
    return best;
  }

  public isOnFrozenPond(x: number, z: number): boolean {
    if (this.battlefield !== 'austerlitz') return false;
    const satchanDist = Math.hypot((x - 355) / 1.4, z - 255);
    const menitzDist = Math.hypot((x - 485) / 1.45, z - 445);
    return satchanDist < 142 || menitzDist < 125;
  }

  public isInStream(x: number, z: number): boolean {
    for (const r of this.activeRivers) {
      const d =
        r.axis === 'ns'
          ? Math.abs(x - this.evalRiverCenter(r, z))
          : Math.abs(z - this.evalRiverCenter(r, x));
      if (d < r.halfWidth) return true;
    }
    if (this.randomConfig?.hasLake) {
      if (Math.hypot(x - this.randomConfig.lakeX, z - this.randomConfig.lakeZ) < this.randomConfig.lakeR) {
        return true;
      }
    }
    return false;
  }

  /**
   * Returns true for any point submerged beneath (or right at) the visible 3D water plane,
   * excluding walkable frozen ponds. Guarantees no soldier ever wades/sinks underwater!
   */
  public isDeepWater(x: number, z: number): boolean {
    if (this.isOnFrozenPond(x, z)) return false;
    return this.getHeightAt(x, z) < this.waterLevel + 0.22;
  }

  /**
   * Computes a smooth unit vector pointing directly uphill toward dry shore from (x, z).
   */
  public getUphillDir(x: number, z: number): { x: number; z: number } {
    const e = 8.0;
    const gx = this.getHeightAt(x + e, z) - this.getHeightAt(x - e, z);
    const gz = this.getHeightAt(x, z + e) - this.getHeightAt(x, z - e);
    const len = Math.hypot(gx, gz);
    if (len < 0.001) return { x: 0, z: 1 };
    return { x: gx / len, z: gz / len };
  }

  // Alias preserved for compatibility
  public isInGoldbachBrook(x: number, z: number): boolean {
    return this.isInStream(x, z);
  }

  private computeHeight(x: number, z: number): number {
    const seedOff = this.randomConfig ? (this.randomConfig.seed % 997) * 0.13 : 0;
    const roll1 = (noise2D(x * 0.0025 + 3.1 + seedOff, z * 0.0025 - 2.4 - seedOff) - 0.5) * 18;
    const roll2 = (noise2D(x * 0.0075 - 7.5 + seedOff, z * 0.0075 + 5.2) - 0.5) * 6.8;
    const detail = (noise2D(x * 0.022, z * 0.022) - 0.5) * 1.2;

    let h = roll1 + roll2 + detail + 8.5;

    if (this.battlefield === 'random' && this.randomConfig) {
      // Gentle rolling opposing deployment ridges + procedural hills
      h += Math.exp(-Math.pow((z - 345) / 170, 2)) * 16;
      h += Math.exp(-Math.pow((z + 345) / 170, 2)) * 16;
      for (const hill of this.randomConfig.hills) {
        const d2 = ((x - hill.x) / hill.rx) ** 2 + ((z - hill.z) / hill.rz) ** 2;
        h += Math.exp(-d2) * hill.height;
      }
      if (this.randomConfig.hasLake) {
        const ld = Math.hypot(x - this.randomConfig.lakeX, z - this.randomConfig.lakeZ);
        if (ld < this.randomConfig.lakeR * 2.4) {
          const meadowT = 1 - THREE.MathUtils.smoothstep(ld, this.randomConfig.lakeR * 1.15, this.randomConfig.lakeR * 2.4);
          h = THREE.MathUtils.lerp(h, this.waterLevel + 2.2, meadowT);
        }
        if (ld < this.randomConfig.lakeR * 1.15) {
          const t = 1 - THREE.MathUtils.smoothstep(ld, this.randomConfig.lakeR * 0.65, this.randomConfig.lakeR * 1.15);
          h = THREE.MathUtils.lerp(h, this.waterLevel - 6.8, t);
        }
      }
    } else if (this.battlefield === 'waterloo') {
      const msjRidge = Math.exp(-Math.pow((z + 220) / 115, 2)) * 36.0;
      const belleRidge = Math.exp(-Math.pow((z - 250) / 115, 2)) * 35.0;
      const valley = Math.exp(-Math.pow(z / 120, 2)) * -8.0;
      const lhsKnoll = Math.exp(-((x - 10) ** 2 + (z + 20) ** 2) / (85 * 85)) * 14.0;
      h += msjRidge + belleRidge + valley + lhsKnoll;
    } else if (this.battlefield === 'borodino') {
      const raevsky = Math.exp(-((x - 15) ** 2 + (z + 40) ** 2) / (165 * 165)) * 40.0;
      const fleches = Math.exp(-(((x + 210) / 1.3) ** 2 + (z - 110) ** 2) / (125 * 125)) * 32.0;
      const utitsa = Math.exp(-((x - 320) ** 2 + (z - 160) ** 2) / (115 * 115)) * 30.0;
      h += raevsky + fleches + utitsa;
    } else {
      // Austerlitz 1805
      const pratzenDist = Math.hypot((x - 12) / 1.5, (z + 10) / 1.1);
      const pratzenHill = Math.exp(-(pratzenDist * pratzenDist) / (210 * 210)) * 46.0;
      const santonDist = Math.hypot(x + 410, z + 335);
      const santonHill = Math.exp(-(santonDist * santonDist) / (135 * 135)) * 42.0;
      const vinoDist = Math.hypot((x - 365) / 1.35, z + 295);
      const vinoHill = Math.exp(-(vinoDist * vinoDist) / (155 * 155)) * 38.0;
      const frenchRidgeDist = Math.hypot((x - 10) / 2.4, (z - 335) / 0.9);
      const frenchRidge = Math.exp(-(frenchRidgeDist * frenchRidgeDist) / (135 * 135)) * 30.0;
      const coalRidgeDist = Math.hypot((x - 10) / 2.4, (z + 345) / 0.9);
      const coalRidge = Math.exp(-(coalRidgeDist * coalRidgeDist) / (135 * 135)) * 31.0;

      const satchanDist = Math.hypot((x - 355) / 1.4, z - 255);
      const menitzDist = Math.hypot((x - 485) / 1.45, z - 445);
      const pondDip =
        Math.exp(-(satchanDist * satchanDist) / (140 * 140)) * -24.0 +
        Math.exp(-(menitzDist * menitzDist) / (125 * 125)) * -22.5;

      const southValley = Math.exp(-Math.pow((z - 165) / 62, 2)) * -7.5;
      const northValley = Math.exp(-Math.pow((z + 180) / 62, 2)) * -7.0;

      h +=
        pratzenHill +
        santonHill +
        vinoHill +
        frenchRidge +
        coalRidge +
        pondDip +
        southValley +
        northValley;

      const cityDist = Math.hypot(x - 12, z + 10);
      if (cityDist < 66) {
        const t = THREE.MathUtils.smoothstep(cityDist, 34, 66);
        h = THREE.MathUtils.lerp(46.0, h, t);
      }

      if (satchanDist < 142 || menitzDist < 125) {
        if (h < -0.6) h = -1.18;
      }
    }

    // Carve natural, wide European river valleys with flat grassy/snowy meadows on BOTH banks (ZERO canyon cliffs!)
    for (const r of this.activeRivers) {
      const d =
        r.axis === 'ns'
          ? Math.abs(x - this.evalRiverCenter(r, z))
          : Math.abs(z - this.evalRiverCenter(r, x));
      const bankHeight = this.waterLevel + 2.3; // Smooth riverside meadow (+0.8m)
      const valleyOuter = r.halfWidth * 6.8; // ~155m wide gradual valley slope into surrounding hills
      const meadowEdge = r.halfWidth * 2.55; // ~58m flat dry meadow apron on each bank for bridge approaches!
      const bankEdge = r.halfWidth * 1.42;
      const channelInner = r.halfWidth * 0.68;

      if (d < valleyOuter) {
        // Long, graceful valley slope from hills down to the riverside meadow (zero cliffs!)
        const valleyT = 1 - THREE.MathUtils.smoothstep(d, meadowEdge, valleyOuter);
        h = THREE.MathUtils.lerp(h, bankHeight, valleyT);
      }
      if (d < bankEdge) {
        // Clean submerged riverbed channel below waterLevel
        const carveT = 1 - THREE.MathUtils.smoothstep(d, channelInner, bankEdge);
        h = THREE.MathUtils.lerp(h, this.waterLevel - 6.8, carveT);
      }
    }

    const edgeDist = Math.max(Math.abs(x), Math.abs(z));
    if (edgeDist > this.halfSize - 130) {
      const rim = THREE.MathUtils.smoothstep(edgeDist, this.halfSize - 130, this.halfSize);
      h += rim * rim * 50;
    }

    return h;
  }

  public getHeightAt(x: number, z: number): number {
    const step = this.size / this.segments;
    const gx = THREE.MathUtils.clamp((x + this.halfSize) / step, 0, this.segments - 0.0001);
    const gz = THREE.MathUtils.clamp((z + this.halfSize) / step, 0, this.segments - 0.0001);
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;

    const h00 = this.heights[iz * this.stride + ix];
    const h10 = this.heights[iz * this.stride + ix + 1];
    const h01 = this.heights[(iz + 1) * this.stride + ix];
    const h11 = this.heights[(iz + 1) * this.stride + ix + 1];

    const h0 = h00 + (h10 - h00) * fx;
    const h1 = h01 + (h11 - h01) * fx;
    return h0 + (h1 - h0) * fz;
  }

  public getDirectionalSlope(x: number, z: number, dirX: number, dirZ: number): number {
    // Sample across a 14m span so slope never jitters across individual terrain triangle seams!
    const hBack = this.getHeightAt(x - dirX * 7, z - dirZ * 7);
    const hFront = this.getHeightAt(x + dirX * 7, z + dirZ * 7);
    return (hFront - hBack) / 14;
  }

  public getNormalAt(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
    const e = 2.0;
    const hL = this.getHeightAt(x - e, z);
    const hR = this.getHeightAt(x + e, z);
    const hD = this.getHeightAt(x, z - e);
    const hU = this.getHeightAt(x, z + e);
    return out.set(hL - hR, 2 * e, hD - hU).normalize();
  }

  public renderMinimapBase(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const img = ctx.createImageData(w, h);
    const data = img.data;

    const effectiveBiome =
      this.battlefield === 'random'
        ? this.randomConfig!.biome
        : this.battlefield === 'waterloo'
          ? 'summer'
          : this.battlefield === 'borodino'
            ? 'autumn'
            : 'winter';

    for (let py = 0; py < h; py++) {
      const wz = (py / h - 0.5) * this.size;
      for (let px = 0; px < w; px++) {
        const wx = (px / w - 0.5) * this.size;
        const elev = this.getHeightAt(wx, wz);

        let r = 82;
        let g = 100;
        let b = 64;

        if (this.isOnFrozenPond(wx, wz) && elev < -0.5) {
          r = 140;
          g = 186;
          b = 216;
        } else if (elev < this.waterLevel - 0.2) {
          // Deep crisp river / lake water on minimap!
          r = 42;
          g = 112;
          b = 156;
        } else {
          const t = THREE.MathUtils.clamp((elev + 10) / 64, 0, 1);
          if (effectiveBiome === 'summer') {
            r = Math.round(52 + t * 110);
            g = Math.round(92 + t * 105);
            b = Math.round(45 + t * 70);
          } else if (effectiveBiome === 'autumn') {
            r = Math.round(98 + t * 105);
            g = Math.round(92 + t * 90);
            b = Math.round(52 + t * 70);
          } else if (effectiveBiome === 'dawn') {
            r = Math.round(78 + t * 112);
            g = Math.round(92 + t * 98);
            b = Math.round(58 + t * 78);
          } else {
            r = Math.round(64 + t * 140);
            g = Math.round(82 + t * 124);
            b = Math.round(52 + t * 118);
          }

          if (Math.abs(((elev + 100) % 12) - 6) < 0.45) {
            r = Math.max(0, r - 18);
            g = Math.max(0, g - 18);
            b = Math.max(0, b - 18);
          }
        }

        const idx = (py * w + px) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
}
