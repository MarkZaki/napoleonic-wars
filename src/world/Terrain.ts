import * as THREE from 'three';
import { PhysicsWorld } from '../core/PhysicsWorld';
import { SkyAndLighting } from './SkyAndLighting';

export type BattlefieldId = 'austerlitz' | 'waterloo' | 'borodino';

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

export class Terrain {
  public readonly size = 2000;
  public readonly segments = 192;
  public readonly halfSize = 1000;
  public battlefield: BattlefieldId = 'austerlitz';
  public mesh!: THREE.Mesh;

  private heights: Float32Array;
  private stride: number;

  constructor(
    private scene: THREE.Scene,
    _physics: PhysicsWorld,
    private sky: SkyAndLighting
  ) {
    this.stride = this.segments + 1;
    this.heights = new Float32Array(this.stride * this.stride);
    this.rebuild('austerlitz');
  }

  public rebuild(battlefield: BattlefieldId): void {
    this.battlefield = battlefield;
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      (this.mesh.material as THREE.Material).dispose();
    }

    const step = this.size / this.segments;
    for (let iz = 0; iz <= this.segments; iz++) {
      for (let ix = 0; ix <= this.segments; ix++) {
        const wx = -this.halfSize + ix * step;
        const wz = -this.halfSize + iz * step;
        this.heights[iz * this.stride + ix] = this.computeHeight(wx, wz);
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

    // Per-battlefield palette
    const colLow = new THREE.Color(
      battlefield === 'waterloo' ? '#3d6630' : battlefield === 'borodino' ? '#6c6a38' : '#4f6138'
    );
    const colMid = new THREE.Color(
      battlefield === 'waterloo' ? '#5e8842' : battlefield === 'borodino' ? '#91874d' : '#6e804b'
    );
    const colField = new THREE.Color(
      battlefield === 'waterloo' ? '#b09a52' : battlefield === 'borodino' ? '#a68c4c' : '#8e8357'
    );
    const colHigh = new THREE.Color(
      battlefield === 'waterloo' ? '#7b9958' : battlefield === 'borodino' ? '#aba06e' : '#a0aa90'
    );
    const colSnow = new THREE.Color('#dbe3e1');
    const colRoad = new THREE.Color('#7a6850');
    const colCobble = new THREE.Color('#8e877b');
    const colFrozenPond = new THREE.Color('#85adc7');
    const colBrook = new THREE.Color('#4f7891');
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

      if (this.isOnFrozenPond(avgX, avgZ) && avgY < -4.2) {
        tmpCol.copy(colFrozenPond);
        tmpCol.offsetHSL(0, 0, (hash2(t * 0.13, avgX) - 0.5) * 0.08);
      } else if (this.isInStream(avgX, avgZ) && avgY < 0.8) {
        tmpCol.copy(colBrook);
      } else {
        const hNorm = THREE.MathUtils.clamp((avgY + 14) / 64, 0, 1);
        if (hNorm < 0.36) {
          tmpCol.copy(colLow).lerp(colMid, hNorm / 0.36);
        } else if (hNorm < 0.72) {
          tmpCol.copy(colMid).lerp(colHigh, (hNorm - 0.36) / 0.36);
        } else {
          tmpCol
            .copy(colHigh)
            .lerp(battlefield === 'austerlitz' ? colSnow : colField, (hNorm - 0.72) / 0.28);
        }

        const fieldNoise = noise2D(avgX * 0.0055 + 14.3, avgZ * 0.0055 - 6.1);
        if (fieldNoise > 0.56 && avgY > 0 && avgY < 36) {
          tmpCol.lerp(colField, THREE.MathUtils.smoothstep(fieldNoise, 0.56, 0.76) * 0.52);
        }

        if (battlefield === 'austerlitz') {
          const snowNoise = noise2D(avgX * 0.012 + 9.2, avgZ * 0.012 - 4.7);
          if (snowNoise > 0.56 && avgY > 18.0) {
            tmpCol.lerp(colSnow, THREE.MathUtils.smoothstep(snowNoise, 0.56, 0.76) * 0.72);
          }
          const cityDist = Math.hypot(avgX - 12, avgZ + 10);
          if (cityDist < 62) tmpCol.lerp(colCobble, (1 - cityDist / 62) * 0.65);
        }

        // Military roads
        const roadEW = Math.sin(avgX * 0.0055) * 38 - 12;
        const roadNS = Math.sin(avgZ * 0.0048) * 30 + 10;
        if (Math.abs(avgZ - roadEW) < 10.5) {
          tmpCol.lerp(colRoad, (1 - Math.abs(avgZ - roadEW) / 10.5) * 0.72);
        }
        if (Math.abs(avgX - roadNS) < 9.5) {
          tmpCol.lerp(colRoad, (1 - Math.abs(avgX - roadNS) / 9.5) * 0.62);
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
  }

  public isOnFrozenPond(x: number, z: number): boolean {
    if (this.battlefield !== 'austerlitz') return false;
    const satchanDist = Math.hypot((x - 355) / 1.4, z - 255);
    const menitzDist = Math.hypot((x - 485) / 1.45, z - 445);
    return satchanDist < 142 || menitzDist < 125;
  }

  public isInStream(x: number, z: number): boolean {
    if (this.battlefield === 'austerlitz') {
      const brookX = -325 + Math.sin(z * 0.0065) * 48;
      return Math.abs(x - brookX) < 16;
    }
    if (this.battlefield === 'borodino') {
      const kolochaZ = -310 + Math.sin(x * 0.005) * 42;
      return Math.abs(z - kolochaZ) < 18;
    }
    return false;
  }

  // Alias preserved for compatibility
  public isInGoldbachBrook(x: number, z: number): boolean {
    return this.isInStream(x, z);
  }

  private computeHeight(x: number, z: number): number {
    const roll1 = (noise2D(x * 0.0025 + 3.1, z * 0.0025 - 2.4) - 0.5) * 20;
    const roll2 = (noise2D(x * 0.0075 - 7.5, z * 0.0075 + 5.2) - 0.5) * 7.5;
    const detail = (noise2D(x * 0.022, z * 0.022) - 0.5) * 1.4;

    let h = roll1 + roll2 + detail;

    if (this.battlefield === 'waterloo') {
      // Mont-Saint-Jean northern defensive ridge (+40m) vs La Belle Alliance southern French ridge (+38m)
      const msjRidge = Math.exp(-Math.pow((z + 220) / 115, 2)) * 40.0;
      const belleRidge = Math.exp(-Math.pow((z - 250) / 115, 2)) * 38.0;
      const valley = Math.exp(-Math.pow(z / 120, 2)) * -12.0;
      // Slight central knoll for La Haye Sainte & western Hougoumont hollow
      const lhsKnoll = Math.exp(-((x - 10) ** 2 + (z + 20) ** 2) / (85 * 85)) * 12.0;
      h += msjRidge + belleRidge + valley + lhsKnoll;
    } else if (this.battlefield === 'borodino') {
      // Central Raevsky Great Redoubt Hill (+44m) + Southern Bagration Fleches ridge (+36m) + Kolocha ravine
      const raevsky = Math.exp(-((x - 15) ** 2 + (z + 40) ** 2) / (165 * 165)) * 44.0;
      const fleches = Math.exp(-(((x + 210) / 1.3) ** 2 + (z - 110) ** 2) / (125 * 125)) * 36.0;
      const utitsa = Math.exp(-((x - 320) ** 2 + (z - 160) ** 2) / (115 * 115)) * 34.0;
      const kolochaZ = -310 + Math.sin(x * 0.005) * 42;
      const ravine = Math.exp(-Math.pow((z - kolochaZ) / 48, 2)) * -16.0;
      h += raevsky + fleches + utitsa + ravine;
    } else {
      // Austerlitz 1805
      const pratzenDist = Math.hypot((x - 12) / 1.5, (z + 10) / 1.1);
      const pratzenHill = Math.exp(-(pratzenDist * pratzenDist) / (210 * 210)) * 50.0;
      const santonDist = Math.hypot(x + 410, z + 335);
      const santonHill = Math.exp(-(santonDist * santonDist) / (135 * 135)) * 46.0;
      const vinoDist = Math.hypot((x - 365) / 1.35, z + 295);
      const vinoHill = Math.exp(-(vinoDist * vinoDist) / (155 * 155)) * 42.0;
      const frenchRidgeDist = Math.hypot((x - 10) / 2.4, (z - 335) / 0.9);
      const frenchRidge = Math.exp(-(frenchRidgeDist * frenchRidgeDist) / (135 * 135)) * 34.0;
      const coalRidgeDist = Math.hypot((x - 10) / 2.4, (z + 345) / 0.9);
      const coalRidge = Math.exp(-(coalRidgeDist * coalRidgeDist) / (135 * 135)) * 35.0;

      const brookX = -325 + Math.sin(z * 0.0065) * 48;
      const brookDip = Math.exp(-Math.pow((x - brookX) / 48, 2)) * -15.5;

      const satchanDist = Math.hypot((x - 355) / 1.4, z - 255);
      const menitzDist = Math.hypot((x - 485) / 1.45, z - 445);
      const pondDip =
        Math.exp(-(satchanDist * satchanDist) / (140 * 140)) * -18.0 +
        Math.exp(-(menitzDist * menitzDist) / (125 * 125)) * -16.5;

      const southValley = Math.exp(-Math.pow((z - 165) / 62, 2)) * -10.5;
      const northValley = Math.exp(-Math.pow((z + 180) / 62, 2)) * -10.0;

      h +=
        pratzenHill +
        santonHill +
        vinoHill +
        frenchRidge +
        coalRidge +
        brookDip +
        pondDip +
        southValley +
        northValley;

      const cityDist = Math.hypot(x - 12, z + 10);
      if (cityDist < 66) {
        const t = THREE.MathUtils.smoothstep(cityDist, 34, 66);
        h = THREE.MathUtils.lerp(46.0, h, t);
      }

      if (satchanDist < 142 || menitzDist < 125) {
        if (h < -5.8) h = -6.4;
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
    const h0 = this.getHeightAt(x, z);
    const h1 = this.getHeightAt(x + dirX * 4, z + dirZ * 4);
    return (h1 - h0) / 4;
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

    for (let py = 0; py < h; py++) {
      const wz = (py / h - 0.5) * this.size;
      for (let px = 0; px < w; px++) {
        const wx = (px / w - 0.5) * this.size;
        const elev = this.getHeightAt(wx, wz);

        let r = 82;
        let g = 100;
        let b = 64;

        if (this.isOnFrozenPond(wx, wz) && elev < -4.5) {
          r = 128;
          g = 175;
          b = 205;
        } else if (this.isInStream(wx, wz) && elev < 1.0) {
          r = 78;
          g = 122;
          b = 152;
        } else {
          const t = THREE.MathUtils.clamp((elev + 14) / 64, 0, 1);
          if (this.battlefield === 'waterloo') {
            r = Math.round(52 + t * 110);
            g = Math.round(92 + t * 105);
            b = Math.round(45 + t * 70);
          } else if (this.battlefield === 'borodino') {
            r = Math.round(98 + t * 105);
            g = Math.round(92 + t * 90);
            b = Math.round(52 + t * 70);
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
