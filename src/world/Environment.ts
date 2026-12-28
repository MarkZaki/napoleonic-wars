import * as THREE from 'three';
import { BattlefieldId, RandomBiome, Terrain } from './Terrain';
import { SkyAndLighting } from './SkyAndLighting';

export interface CityZone {
  id: string;
  name: string;
  center: THREE.Vector3;
  radius: number;
}

export interface ForestZone {
  center: THREE.Vector3;
  radius: number;
}

export interface ObstacleFootprint {
  x: number;
  z: number;
  radius: number;
}

export interface Bridge {
  id: number;
  name: string;
  x: number;
  z: number;
  angle: number; // +Z in local bridge space points along the crossing span!
  length: number;
  width: number;
  deckY: number;
  bankYA: number; // ground height at -length/2
  bankYB: number; // ground height at +length/2
  archRise: number; // smooth parabolic crown rise above bank baseline
  hp: number;
  maxHp: number;
  intact: boolean;
  isPontoon: boolean;
  buildProgress: number; // 0 -> 1
  riggedTimer: number; // > 0 countdown fuse before detonation
  mesh: THREE.Group;
  ruinsMesh: THREE.Group;
  fuseMarker: THREE.Group;
}

/**
 * Multi-Battlefield Napoleonic Environment with Interactive Bridges & Random Map Generation:
 * - Austerlitz 1805: Pratzen City, Sokolnitz Village, 3 Goldbach Stone Bridges
 * - Waterloo 1815: Hougoumont & La Haye Sainte, 3 Lasne River Bridges
 * - Borodino 1812: Raevsky Redoubt & Bagration Fleches, 3 Kolocha River Bridges
 * - Random Map: Procedural towns, earthen redoubts, bridges, forests & seasonal biomes!
 */
export class Environment {
  public group = new THREE.Group();
  public cityZones: CityZone[] = [];
  public forestZones: ForestZone[] = [];
  public obstacles: ObstacleFootprint[] = [];
  public bridges: Bridge[] = [];

  private nextBridgeId = 1;
  private bridgePreviewMesh: THREE.Mesh;
  private stoneMat: THREE.MeshStandardMaterial;
  private stoneDarkMat: THREE.MeshStandardMaterial;
  private woodMat: THREE.MeshStandardMaterial;
  private woodDarkMat: THREE.MeshStandardMaterial;
  private rubbleMat: THREE.MeshStandardMaterial;

  constructor(
    private scene: THREE.Scene,
    private terrain: Terrain,
    private sky: SkyAndLighting
  ) {
    this.scene.add(this.group);

    const make = (c: string, r = 0.92) => {
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: r, flatShading: true });
      this.sky.applyHeightFog(m);
      return m;
    };
    this.stoneMat = make('#8c867a', 0.94);
    this.stoneDarkMat = make('#635e54', 0.96);
    this.woodMat = make('#8c663e', 0.9);
    this.woodDarkMat = make('#543b24', 0.94);
    this.rubbleMat = make('#3d3730', 0.98);

    // Translucent pontoon bridge placement ghost preview
    this.bridgePreviewMesh = new THREE.Mesh(
      new THREE.BoxGeometry(20, 1.4, 1),
      new THREE.MeshBasicMaterial({
        color: '#5ef2a8',
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    this.bridgePreviewMesh.visible = false;
    this.scene.add(this.bridgePreviewMesh);

    this.rebuild('austerlitz');
  }

  public rebuild(battlefield: BattlefieldId): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.cityZones = [];
    this.forestZones = [];
    this.obstacles = [];
    this.bridges = [];
    this.nextBridgeId = 1;
    this.bridgePreviewMesh.visible = false;

    if (battlefield === 'random') {
      this.buildRandomLandmarks();
    } else if (battlefield === 'waterloo') {
      this.buildWaterlooLandmarks();
    } else if (battlefield === 'borodino') {
      this.buildBorodinoLandmarks();
    } else {
      this.buildAusterlitzLandmarks();
    }

    this.buildForests(battlefield);
    this.buildBoulders();
  }

  // ─── INTERACTIVE BRIDGE CREATION, QUERY & PREVIEW ───

  public getBridgeSurfaceY(b: Bridge, along: number): number {
    const halfL = b.length * 0.5;
    const u = THREE.MathUtils.clamp(along / halfL, -1, 1);
    const baseY = THREE.MathUtils.lerp(b.bankYA, b.bankYB, (u + 1) * 0.5);
    const arch = (1 - u * u) * b.archRise;
    return baseY + arch;
  }

  public addStoneBridge(name: string, x: number, z: number, angle: number, spanLength: number): Bridge {
    const length = Math.max(72, spanLength);
    const width = 24;
    const halfL = length * 0.5;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);

    // Sample exact dry riverbank elevations at both ends so bridge approaches sit flush with terrain!
    const rawYA = this.terrain.getHeightAt(x - sinA * halfL, z - cosA * halfL);
    const rawYB = this.terrain.getHeightAt(x + sinA * halfL, z + cosA * halfL);
    const minBankY = this.terrain.waterLevel + 2.0;
    const bankYA = Math.max(minBankY, rawYA) + 0.08;
    const bankYB = Math.max(minBankY, rawYB) + 0.08;
    const archRise = 2.4;
    const deckY = (bankYA + bankYB) * 0.5 + archRise;

    const mesh = new THREE.Group();
    mesh.position.set(x, 0, z);
    mesh.rotation.y = angle;

    const cobbleMat = new THREE.MeshStandardMaterial({ color: '#a39c8e', roughness: 0.92, flatShading: true });
    const curbMat = new THREE.MeshStandardMaterial({ color: '#c4bdb0', roughness: 0.88, flatShading: true });
    const archShadowMat = new THREE.MeshStandardMaterial({ color: '#47433c', roughness: 0.98, flatShading: true });
    this.sky.applyHeightFog(cobbleMat);
    this.sky.applyHeightFog(curbMat);
    this.sky.applyHeightFog(archShadowMat);

    const evalY = (along: number) => {
      const u = THREE.MathUtils.clamp(along / halfL, -1, 1);
      return THREE.MathUtils.lerp(bankYA, bankYB, (u + 1) * 0.5) + (1 - u * u) * archRise;
    };

    // 10 Segmented Arched Cobblestone Deck + Curbs + Parapet Walls following exact parabolic crown!
    const segs = 10;
    const segLen = length / segs;
    for (let i = 0; i < segs; i++) {
      const z0 = -halfL + i * segLen;
      const z1 = z0 + segLen;
      const zm = (z0 + z1) * 0.5;
      const y0 = evalY(z0);
      const y1 = evalY(z1);
      const ym = (y0 + y1) * 0.5;
      const slopeAngle = Math.atan2(y1 - y0, segLen);
      const trueSegLen = Math.hypot(segLen, y1 - y0) + 0.35;

      // Arched masonry roadbed
      const deckSeg = new THREE.Mesh(new THREE.BoxGeometry(width, 1.35, trueSegLen), cobbleMat);
      deckSeg.position.set(0, ym - 0.68, zm);
      deckSeg.rotation.x = -slopeAngle;
      deckSeg.castShadow = true;
      deckSeg.receiveShadow = true;
      mesh.add(deckSeg);

      // Subtle stone spandrel apron hanging beneath roadway sides
      const spandrel = new THREE.Mesh(
        new THREE.BoxGeometry(width - 0.8, 2.2, trueSegLen),
        this.stoneMat
      );
      spandrel.position.set(0, ym - 2.1, zm);
      spandrel.rotation.x = -slopeAngle;
      mesh.add(spandrel);

      // Left & right raised stone curbs + low stone balustrade walls with light coping caps
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.4, trueSegLen), curbMat);
        curb.position.set(side * (width * 0.5 - 1.4), ym + 0.18, zm);
        curb.rotation.x = -slopeAngle;
        mesh.add(curb);

        const wall = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.55, trueSegLen), this.stoneMat);
        wall.position.set(side * (width * 0.5 - 0.55), ym + 0.78, zm);
        wall.rotation.x = -slopeAngle;
        wall.castShadow = true;
        mesh.add(wall);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.32, trueSegLen + 0.05), curbMat);
        cap.position.set(side * (width * 0.5 - 0.55), ym + 1.65, zm);
        cap.rotation.x = -slopeAngle;
        mesh.add(cap);
      }
    }

    // Carved stone parapet pilasters every ~10m + corner approach bollards
    for (let i = 0; i <= segs; i++) {
      const zp = -halfL + i * segLen;
      const yp = evalY(zp);
      const isEnd = i === 0 || i === segs;
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(isEnd ? 2.1 : 1.55, isEnd ? 2.6 : 1.95, isEnd ? 2.1 : 1.55),
          curbMat
        );
        pillar.position.set(side * (width * 0.5 - 0.5), yp + (isEnd ? 1.1 : 0.95), zp);
        pillar.castShadow = true;
        mesh.add(pillar);
      }
    }

    // 3 Heavy Cut-Stone River Piers with Pointed Upstream/Downstream Cutwaters + Arch Vaults!
    const cutwaterGeo = new THREE.CylinderGeometry(0.1, 2.9, 12.5, 3);
    for (const pierFrac of [-0.26, 0, 0.26]) {
      const zp = pierFrac * length;
      const yp = evalY(zp);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(width + 1.4, 13, 4.4), this.stoneDarkMat);
      pier.position.set(0, yp - 7.8, zp);
      pier.castShadow = true;
      mesh.add(pier);

      // Pointed stone cutwater prows jutting upstream & downstream from each pier
      for (const side of [-1, 1]) {
        const nose = new THREE.Mesh(cutwaterGeo, this.stoneMat);
        nose.position.set(side * (width * 0.5 + 1.4), yp - 8.0, zp);
        nose.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        nose.scale.set(0.95, 1, 1.35);
        nose.castShadow = true;
        mesh.add(nose);
      }
    }

    // Recessed stone arch rings visible along both sides of the bridge between piers
    for (const archFrac of [-0.38, -0.13, 0.13, 0.38]) {
      const za = archFrac * length;
      const ya = evalY(za);
      const archVault = new THREE.Mesh(
        new THREE.CylinderGeometry(3.8, 3.8, width - 0.5, 8, 1, false, 0, Math.PI),
        archShadowMat
      );
      archVault.rotation.z = Math.PI * 0.5;
      archVault.position.set(0, ya - 4.5, za);
      archVault.scale.set(1, 1, 1.35);
      mesh.add(archVault);
    }

    // Flared stone abutment wing-walls + gently sloped cobblestone approach aprons anchoring both bridgeheads into meadows!
    for (const endSign of [-1, 1]) {
      const ze = endSign * halfL;
      const ye = evalY(ze);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(width - 0.6, 0.85, 11), cobbleMat);
      apron.position.set(0, ye - 0.65, ze + endSign * 4.8);
      apron.rotation.x = endSign * 0.1;
      apron.receiveShadow = true;
      mesh.add(apron);

      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3.8, 10), this.stoneDarkMat);
        wing.position.set(side * (width * 0.5 + 1.8), ye - 0.9, ze + endSign * 4.2);
        wing.rotation.y = -side * endSign * 0.42;
        wing.castShadow = true;
        mesh.add(wing);
      }
    }

    const ruinsMesh = this.buildBridgeRuinsGroup(x, z, angle, length, width, deckY, false);
    ruinsMesh.visible = false;

    const fuseMarker = this.createFuseMarker(x, deckY + 0.15, z, width * 0.48);

    this.group.add(mesh, ruinsMesh, fuseMarker);

    const b: Bridge = {
      id: this.nextBridgeId++,
      name,
      x,
      z,
      angle,
      length,
      width,
      deckY,
      bankYA,
      bankYB,
      archRise,
      hp: 180,
      maxHp: 180,
      intact: true,
      isPontoon: false,
      buildProgress: 1,
      riggedTimer: 0,
      mesh,
      ruinsMesh,
      fuseMarker,
    };
    this.bridges.push(b);
    return b;
  }

  public createPontoonBridge(
    x: number,
    z: number,
    angle: number,
    spanLength: number,
    instant = false
  ): Bridge {
    const length = Math.max(70, spanLength);
    const width = 20;
    const halfL = length * 0.5;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);

    const rawYA = this.terrain.getHeightAt(x - sinA * halfL, z - cosA * halfL);
    const rawYB = this.terrain.getHeightAt(x + sinA * halfL, z + cosA * halfL);
    const minBankY = this.terrain.waterLevel + 1.9;
    const bankYA = Math.max(minBankY, rawYA) + 0.1;
    const bankYB = Math.max(minBankY, rawYB) + 0.1;
    const archRise = 0.85;
    const deckY = (bankYA + bankYB) * 0.5 + archRise;

    const mesh = new THREE.Group();
    mesh.position.set(x, 0, z);
    mesh.rotation.y = angle;

    const plankLightMat = new THREE.MeshStandardMaterial({ color: '#a87f4f', roughness: 0.88, flatShading: true });
    const hullInnerMat = new THREE.MeshStandardMaterial({ color: '#3b2818', roughness: 0.96, flatShading: true });
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#cbb88e', roughness: 0.92, flatShading: true });
    this.sky.applyHeightFog(plankLightMat);
    this.sky.applyHeightFog(hullInnerMat);
    this.sky.applyHeightFog(ropeMat);

    const evalY = (along: number) => {
      const u = THREE.MathUtils.clamp(along / halfL, -1, 1);
      return THREE.MathUtils.lerp(bankYA, bankYB, (u + 1) * 0.5) + (1 - u * u) * archRise;
    };

    // 7 Authentic Napoleonic Wooden Pontoon Boats floating across the river with pointed prows & sterns!
    const boatCount = 7;
    const prowGeo = new THREE.ConeGeometry(2.15, 4.2, 4);
    for (let i = 0; i < boatCount; i++) {
      const zb = (i / (boatCount - 1) - 0.5) * (length * 0.66);
      const boatY = this.terrain.waterLevel + 0.35;

      // Main floating hull beam extending beyond bridge deck width
      const hull = new THREE.Mesh(new THREE.BoxGeometry(width + 6.5, 1.7, 3.2), this.woodDarkMat);
      hull.position.set(0, boatY, zb);
      hull.castShadow = true;
      mesh.add(hull);

      // Dark recessed open boat interior
      const inner = new THREE.Mesh(new THREE.BoxGeometry(width + 5.2, 0.35, 2.2), hullInnerMat);
      inner.position.set(0, boatY + 0.72, zb);
      mesh.add(inner);

      // Pointed upstream & downstream boat prows jutting out into the current!
      for (const side of [-1, 1]) {
        const prow = new THREE.Mesh(prowGeo, this.woodDarkMat);
        prow.position.set(side * (width * 0.5 + 5.2), boatY, zb);
        prow.rotation.z = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        prow.rotation.x = Math.PI * 0.25;
        prow.castShadow = true;
        mesh.add(prow);
      }

      // Timber trestle saddles connecting floating boat up to bridge stringers
      const deckHere = evalY(zb);
      const strutH = Math.max(0.6, deckHere - boatY - 0.5);
      for (const sx of [-width * 0.35, 0, width * 0.35]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.9, strutH, 1.2), this.woodMat);
        strut.position.set(sx, boatY + strutH * 0.5 + 0.4, zb);
        mesh.add(strut);
      }
    }

    // 26 Individual Cross-Plank Timber Roadway Boards + Twin Cannon Wheel-Runner Tracks!
    const planks = 26;
    const plankStep = length / planks;
    for (let i = 0; i < planks; i++) {
      const zp = -halfL + (i + 0.5) * plankStep;
      const yp = evalY(zp);
      const slope = Math.atan2(evalY(zp + 1.5) - evalY(zp - 1.5), 3.0);
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(width, 0.48, plankStep * 0.86),
        i % 2 === 0 ? this.woodMat : plankLightMat
      );
      plank.position.set(0, yp - 0.24, zp);
      plank.rotation.x = -slope;
      plank.castShadow = true;
      plank.receiveShadow = true;
      mesh.add(plank);
    }

    // Longitudinal timber stringers & cannon wheel tracks + lashed side rope handrails
    const railSegs = 8;
    const railStep = length / railSegs;
    for (let i = 0; i < railSegs; i++) {
      const z0 = -halfL + i * railStep;
      const z1 = z0 + railStep;
      const zm = (z0 + z1) * 0.5;
      const y0 = evalY(z0);
      const y1 = evalY(z1);
      const ym = (y0 + y1) * 0.5;
      const slope = Math.atan2(y1 - y0, railStep);
      const segLen = Math.hypot(railStep, y1 - y0) + 0.15;

      for (const trackX of [-3.6, 3.6]) {
        const runner = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, segLen), this.woodDarkMat);
        runner.position.set(trackX, ym + 0.05, zm);
        runner.rotation.x = -slope;
        mesh.add(runner);
      }

      for (const side of [-1, 1]) {
        const curbBeam = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, segLen), this.woodDarkMat);
        curbBeam.position.set(side * (width * 0.48), ym + 0.22, zm);
        curbBeam.rotation.x = -slope;
        mesh.add(curbBeam);

        const rope = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, segLen), ropeMat);
        rope.position.set(side * (width * 0.48), ym + 1.32, zm);
        rope.rotation.x = -slope;
        mesh.add(rope);
      }
    }

    // Vertical lashed timber handrail posts on both sides
    for (let i = 0; i <= railSegs; i++) {
      const zp = -halfL + i * railStep;
      const yp = evalY(zp);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.75, 0.45), this.woodDarkMat);
        post.position.set(side * (width * 0.48), yp + 0.85, zp);
        post.castShadow = true;
        mesh.add(post);
      }
    }

    const ruinsMesh = this.buildBridgeRuinsGroup(x, z, angle, length, width, deckY, true);
    ruinsMesh.visible = false;

    const fuseMarker = this.createFuseMarker(x, deckY + 0.15, z, width * 0.45);

    const startProg = instant ? 1 : 0.08;
    mesh.scale.set(1, 0.3 + startProg * 0.7, startProg);

    this.group.add(mesh, ruinsMesh, fuseMarker);

    const b: Bridge = {
      id: this.nextBridgeId++,
      name: `Pontoon Bridge #${this.bridges.filter((o) => o.isPontoon).length + 1}`,
      x,
      z,
      angle,
      length,
      width,
      deckY,
      bankYA,
      bankYB,
      archRise,
      hp: 95,
      maxHp: 95,
      intact: true,
      isPontoon: true,
      buildProgress: startProg,
      riggedTimer: 0,
      mesh,
      ruinsMesh,
      fuseMarker,
    };
    this.bridges.push(b);
    return b;
  }

  private buildBridgeRuinsGroup(
    x: number,
    z: number,
    angle: number,
    length: number,
    width: number,
    deckY: number,
    isPontoon: boolean
  ): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = angle;

    const mat = isPontoon ? this.woodDarkMat : this.rubbleMat;

    // Jagged broken bridge stumps sloping down into the river at both banks
    for (const endSign of [-1, 1]) {
      const stump = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 1.4, length * 0.2), mat);
      stump.position.set(0, deckY - 2.0, endSign * (length * 0.42));
      stump.rotation.x = -endSign * 0.28;
      stump.castShadow = true;
      grp.add(stump);
    }

    // Splintered debris / shattered piers jutting out of the water
    for (let i = 0; i < 9; i++) {
      const deb = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.7 + (i % 3) * 0.7, 0),
        i % 2 === 0 ? mat : this.stoneDarkMat
      );
      deb.position.set(
        ((i % 3) - 1) * (width * 0.28),
        this.terrain.waterLevel + 0.25,
        (i / 8 - 0.5) * (length * 0.74)
      );
      deb.rotation.set(i * 0.8, i * 1.1, i * 0.5);
      deb.scale.set(1.2, 0.7, 1.4);
      grp.add(deb);
    }
    return grp;
  }

  private createFuseMarker(x: number, y: number, z: number, radius: number): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);

    // 3 Strapped black-powder kegs placed on the bridge deck!
    const kegGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.35, 8);
    const kegMat = new THREE.MeshStandardMaterial({ color: '#3b2518', roughness: 0.9, flatShading: true });
    for (const [kx, kz] of [
      [-0.65, -0.4],
      [0.65, -0.4],
      [0, 0.6],
    ]) {
      const keg = new THREE.Mesh(kegGeo, kegMat);
      keg.position.set(kx, 0.68, kz);
      keg.castShadow = true;
      grp.add(keg);
    }

    // Subtle tactical ring on deck (visible when demolition mode or fuse is burning)
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.9, radius, 28),
      new THREE.MeshBasicMaterial({
        color: '#ff4b3a',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.2;
    grp.add(ring);

    grp.visible = false;
    return grp;
  }

  public updateBridgePreview(
    snap: { x: number; z: number; angle: number; spanLength: number } | null,
    valid: boolean
  ): void {
    if (!snap) {
      this.bridgePreviewMesh.visible = false;
      return;
    }
    this.bridgePreviewMesh.visible = true;
    this.bridgePreviewMesh.position.set(snap.x, this.terrain.waterLevel + 3.2, snap.z);
    this.bridgePreviewMesh.rotation.set(0, snap.angle, 0);
    this.bridgePreviewMesh.scale.set(1, 1, Math.max(70, snap.spanLength));
    (this.bridgePreviewMesh.material as THREE.MeshBasicMaterial).color.set(
      valid ? '#5ef2a8' : '#ff5447'
    );
  }

  /**
   * Returns the intact, finished bridge & exact arched surface elevation at (x, z), or null if off-bridge.
   */
  public getBridgeDeckAt(x: number, z: number): { bridge: Bridge; surfaceY: number } | null {
    for (let i = 0; i < this.bridges.length; i++) {
      const b = this.bridges[i];
      if (!b.intact || b.buildProgress < 0.95) continue;
      const dx = x - b.x;
      const dz = z - b.z;
      const cosA = Math.cos(b.angle);
      const sinA = Math.sin(b.angle);
      const along = dx * sinA + dz * cosA;
      const across = dx * cosA - dz * sinA;
      if (Math.abs(along) <= b.length * 0.62 && Math.abs(across) <= b.width * 0.58) {
        return { bridge: b, surfaceY: this.getBridgeSurfaceY(b, along) };
      }
    }
    return null;
  }

  public getBridgeAtPoint(x: number, z: number, extraPad = 10): Bridge | null {
    let best: Bridge | null = null;
    let bestD = Infinity;
    for (const b of this.bridges) {
      if (!b.intact) continue;
      const d = Math.hypot(x - b.x, z - b.z);
      if (d < Math.max(b.length * 0.55, b.width * 0.6) + extraPad && d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  private placeBridgesAlongRivers(names: string[], coords: number[]): void {
    const r = this.terrain.activeRivers[0];
    if (!r) return;
    for (let i = 0; i < coords.length; i++) {
      const c = coords[i];
      const probeX = r.axis === 'ns' ? this.terrain.evalRiverCenter(r, c) : c;
      const probeZ = r.axis === 'ns' ? c : this.terrain.evalRiverCenter(r, c);
      const snap = this.terrain.getNearestRiverCrossing(probeX, probeZ);
      if (snap) {
        this.addStoneBridge(
          names[i] ?? `Stone Bridge #${i + 1}`,
          snap.x,
          snap.z,
          snap.angle,
          snap.spanLength
        );
      }
    }
  }

  // ─── HISTORIC & RANDOM BATTLEFIELD LANDMARKS ───

  private buildAusterlitzLandmarks(): void {
    const mats = this.createBuildingMaterials('#e6dfcd', '#944332', '#3f4a56');

    const pratzenCenter = new THREE.Vector3(12, this.terrain.getHeightAt(12, -10), -10);
    this.cityZones.push({
      id: 'pratzen-city',
      name: 'Pratzen City',
      center: pratzenCenter,
      radius: 56,
    });
    this.addGarrisonRing(12, -10, 56);

    const houses = [
      { x: -24, z: -32, rot: 0.15, w: 12, d: 7, h: 5.2 },
      { x: -2, z: -42, rot: -0.08, w: 12.5, d: 6.8, h: 5.0 },
      { x: 28, z: -38, rot: 0.3, w: 11, d: 6.5, h: 5.2 },
      { x: 48, z: -20, rot: 1.4, w: 11.5, d: 6.5, h: 4.8 },
      { x: 44, z: 10, rot: 1.7, w: 11, d: 6.2, h: 5.0 },
      { x: 24, z: 28, rot: -0.2, w: 12.5, d: 6.8, h: 5.0 },
      { x: -8, z: 30, rot: 0.12, w: 11.5, d: 6.5, h: 4.8 },
      { x: -32, z: 10, rot: 1.5, w: 11, d: 6.2, h: 4.8 },
      { x: -34, z: -12, rot: 1.35, w: 10, d: 6, h: 4.6 },
    ];
    for (const h of houses) {
      this.addHouse(h.x, h.z, h.rot, h.w, h.d, h.h, mats);
    }

    this.addStoneWall(12, 39, 0, 28, mats.wall);
    this.addStoneWall(12, -54, 0, 28, mats.wall);
    this.addStoneWall(-42, -2, Math.PI * 0.5, 24, mats.wall);
    this.addStoneWall(58, -6, Math.PI * 0.5, 24, mats.wall);

    this.addChurch(12, -12, mats);

    // Sokolnitz Village
    const sx = -435;
    const sz = 145;
    this.cityZones.push({
      id: 'sokolnitz',
      name: 'Sokolnitz Village',
      center: new THREE.Vector3(sx, this.terrain.getHeightAt(sx, sz), sz),
      radius: 42,
    });
    this.addGarrisonRing(sx, sz, 42);
    this.addHouse(sx - 20, sz - 15, 0.2, 13, 7.5, 5.8, mats);
    this.addHouse(sx + 18, sz - 14, -0.3, 11, 6.5, 4.8, mats);
    this.addHouse(sx + 12, sz + 20, 0.8, 10.5, 6.5, 4.6, mats);
    this.addHouse(sx - 18, sz + 18, -0.5, 11, 6.5, 4.8, mats);

    // 3 Stone Arch Bridges across the Goldbach River!
    this.placeBridgesAlongRivers(
      ['North Goldbach Bridge', 'Central Goldbach Bridge', 'Sokolnitz Bridge'],
      [-210, -15, 165]
    );
  }

  private buildWaterlooLandmarks(): void {
    const mats = this.createBuildingMaterials('#d9cbb4', '#7a3b2e', '#36414d');

    // La Haye Sainte — walled strategic farmhouse dead-center!
    const lx = 10;
    const lz = -35;
    this.cityZones.push({
      id: 'la-haye-sainte',
      name: 'La Haye Sainte',
      center: new THREE.Vector3(lx, this.terrain.getHeightAt(lx, lz), lz),
      radius: 44,
    });
    this.addGarrisonRing(lx, lz, 44);
    this.addHouse(lx - 18, lz - 14, 0, 14, 7.5, 5.5, mats);
    this.addHouse(lx + 16, lz - 12, 0.1, 13, 7, 5.2, mats);
    this.addHouse(lx, lz + 18, 0, 16, 7.5, 5.6, mats);
    this.addStoneWall(lx, lz - 28, 0, 42, mats.wall);
    this.addStoneWall(lx - 30, lz, Math.PI * 0.5, 42, mats.wall);
    this.addStoneWall(lx + 30, lz, Math.PI * 0.5, 42, mats.wall);

    // Hougoumont Chateau on the western flank!
    const hx = -275;
    const hz = -20;
    this.cityZones.push({
      id: 'hougoumont',
      name: 'Hougoumont Chateau',
      center: new THREE.Vector3(hx, this.terrain.getHeightAt(hx, hz), hz),
      radius: 52,
    });
    this.addGarrisonRing(hx, hz, 52);
    this.addChurch(hx, hz, mats);
    this.addHouse(hx - 24, hz + 18, 0.2, 13, 7, 5.2, mats);
    this.addHouse(hx + 24, hz + 14, -0.2, 13, 7, 5.2, mats);
    this.addStoneWall(hx, hz + 34, 0, 52, mats.wall);
    this.addStoneWall(hx, hz - 32, 0, 52, mats.wall);

    // 3 Stone Bridges across the Lasne River!
    this.placeBridgesAlongRivers(
      ['West Hougoumont Bridge', 'La Haye Bridge', 'East Papelotte Bridge'],
      [-310, 15, 340]
    );
  }

  private buildBorodinoLandmarks(): void {
    const earthMat = new THREE.MeshStandardMaterial({
      color: '#6e5a40',
      roughness: 0.96,
      flatShading: true,
    });
    this.sky.applyHeightFog(earthMat);
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#7a5934',
      roughness: 0.92,
      flatShading: true,
    });
    this.sky.applyHeightFog(woodMat);

    // Raevsky Great Redoubt & Bagration Fleches
    this.buildEarthenRedoubt(15, 10, 54, 'Raevsky Redoubt', earthMat, woodMat);
    this.buildEarthenRedoubt(-220, 115, 42, 'Bagration Fleches', earthMat, woodMat);

    // 3 Strategic Bridges across the Kolocha River!
    this.placeBridgesAlongRivers(
      ['West Borodino Bridge', 'Great Kolocha Bridge', 'East Gorki Bridge'],
      [-325, 15, 330]
    );
  }

  private buildRandomLandmarks(): void {
    const cfg = this.terrain.randomConfig;
    if (!cfg) return;

    let s = cfg.seed * 7 + 13;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    const mats = this.createBuildingMaterials(
      cfg.biome === 'winter' ? '#e4dfd0' : '#d9cbb4',
      cfg.biome === 'autumn' ? '#8c3c28' : '#944332',
      '#3a4450'
    );

    const earthMat = new THREE.MeshStandardMaterial({
      color: '#6e5a40',
      roughness: 0.96,
      flatShading: true,
    });
    this.sky.applyHeightFog(earthMat);

    // Place 2-3 procedural strategic towns / redoubts on dry central ground
    const townNames = ['Fortified Town', 'Bridgehead Village', 'Hilltop Redoubt'];
    let placed = 0;
    for (let attempt = 0; attempt < 28 && placed < 3; attempt++) {
      const tx = (rand() - 0.5) * 680;
      const tz = (rand() - 0.5) * 260;
      if (this.terrain.getRiverDistance(tx, tz) < 88 || this.terrain.isDeepWater(tx, tz)) continue;
      if (this.cityZones.some((c) => Math.hypot(c.center.x - tx, c.center.z - tz) < 185)) continue;

      if (placed === 2 || rand() < 0.35) {
        this.buildEarthenRedoubt(tx, tz, 46, townNames[placed], earthMat, this.woodMat);
      } else {
        const radius = 44;
        this.cityZones.push({
          id: `rand-town-${placed}`,
          name: townNames[placed],
          center: new THREE.Vector3(tx, this.terrain.getHeightAt(tx, tz), tz),
          radius,
        });
        this.addGarrisonRing(tx, tz, radius);
        this.addChurch(tx, tz, mats);
        for (let h = 0; h < 5; h++) {
          const a = (h / 5) * Math.PI * 2 + rand() * 0.4;
          const dist = 22 + rand() * 12;
          this.addHouse(tx + Math.cos(a) * dist, tz + Math.sin(a) * dist, a, 11.5, 6.8, 5.0, mats);
        }
      }
      placed++;
    }

    // Spawn 2-4 stone bridges across EVERY generated river!
    for (let ri = 0; ri < this.terrain.activeRivers.length; ri++) {
      const r = this.terrain.activeRivers[ri];
      const count = ri === 0 ? 3 : 2;
      const spanRange = r.axis === 'ew' ? 760 : 480;
      for (let bi = 0; bi < count; bi++) {
        const u = (bi / Math.max(1, count - 1) - 0.5) * spanRange + (rand() - 0.5) * 55;
        const px = r.axis === 'ns' ? this.terrain.evalRiverCenter(r, u) : u;
        const pz = r.axis === 'ns' ? u : this.terrain.evalRiverCenter(r, u);
        const snap = this.terrain.getNearestRiverCrossing(px, pz);
        if (snap) {
          this.addStoneBridge(
            `River Bridge #${this.bridges.length + 1}`,
            snap.x,
            snap.z,
            snap.angle,
            snap.spanLength
          );
        }
      }
    }
  }

  private buildEarthenRedoubt(
    cx: number,
    cz: number,
    radius: number,
    name: string,
    earthMat: THREE.MeshStandardMaterial,
    woodMat: THREE.MeshStandardMaterial
  ): void {
    const cy = this.terrain.getHeightAt(cx, cz);
    this.cityZones.push({
      id: name.toLowerCase().replace(/\s+/g, '-'),
      name,
      center: new THREE.Vector3(cx, cy, cz),
      radius,
    });
    this.addGarrisonRing(cx, cz, radius);

    // Sculpted continuous polygonal Napoleonic earthen redoubt rampart (no floating pebbles!)
    const segs = 16;
    const segArc = ((Math.PI * 2) / segs) * (radius - 3.5);
    const stakeGeo = new THREE.ConeGeometry(0.2, 3.4, 5);
    const normal = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion();
    const qYaw = new THREE.Quaternion();

    for (let i = 0; i < segs; i++) {
      // Leave rear entrance open
      const a = (i / segs) * Math.PI * 2;
      if (Math.abs(a - Math.PI * 1.5) < 0.5) continue;
      const wx = cx + Math.cos(a) * (radius - 3.5);
      const wz = cz + Math.sin(a) * (radius - 3.5);
      const wy = this.terrain.getHeightAt(wx, wz);

      this.terrain.getNormalAt(wx, wz, normal);
      q.setFromUnitVectors(up, normal);
      qYaw.setFromAxisAngle(up, -a);
      q.multiply(qYaw);

      const segNode = new THREE.Group();
      segNode.position.set(wx, wy, wz);
      segNode.quaternion.copy(q);

      // Continuous sloped earthen embankment wall hugging the terrain
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 2.8, segArc + 2.8),
        earthMat
      );
      wall.position.y = 0.45;
      wall.castShadow = true;
      wall.receiveShadow = true;
      segNode.add(wall);

      // Timber parapet firing beam along inner lip
      const timber = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.75, segArc + 1.8),
        woodMat
      );
      timber.position.set(-1.3, 1.9, 0);
      timber.castShadow = true;
      segNode.add(timber);

      // Angled abatis wooden stakes projecting outward
      for (const sz of [-segArc * 0.3, 0, segArc * 0.3]) {
        const stake = new THREE.Mesh(stakeGeo, woodMat);
        stake.position.set(2.8, 1.15, sz);
        stake.rotation.z = -0.82;
        stake.castShadow = true;
        segNode.add(stake);
      }

      this.group.add(segNode);
    }
  }

  private createBuildingMaterials(plasterHex: string, roofHex: string, slateHex: string) {
    const make = (c: string, r = 0.9) => {
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: r, flatShading: true });
      this.sky.applyHeightFog(m);
      return m;
    };
    return {
      plaster: make(plasterHex, 0.9),
      timber: make('#5c432e', 0.92),
      roof: make(roofHex, 0.86),
      slate: make(slateHex, 0.82),
      wall: make('#7c786e', 0.95),
    };
  }

  private addGarrisonRing(x: number, z: number, radius: number): void {
    const y = this.terrain.getHeightAt(x, z);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 1.6, radius, 48),
      new THREE.MeshBasicMaterial({
        color: '#e8cb7e',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.set(x, y + 0.45, z);
    this.group.add(ring);
  }

  private addStoneWall(
    x: number,
    z: number,
    rot: number,
    len: number,
    wallMat: THREE.MeshStandardMaterial
  ): void {
    const y = this.terrain.getHeightAt(x, z);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 1.7, 1.1), wallMat);
    wall.position.set(x, y + 0.75, z);
    wall.rotation.y = rot;
    wall.castShadow = true;
    wall.receiveShadow = true;
    this.group.add(wall);
  }

  private addChurch(
    cx: number,
    cz: number,
    mats: ReturnType<Environment['createBuildingMaterials']>
  ): void {
    const cy = this.terrain.getHeightAt(cx, cz);
    const chapel = new THREE.Group();
    chapel.position.set(cx, cy - 0.4, cz);

    const nave = new THREE.Mesh(new THREE.BoxGeometry(13, 7.6, 19), mats.plaster);
    nave.position.y = 3.8;
    nave.castShadow = true;
    nave.receiveShadow = true;
    chapel.add(nave);

    const naveRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 9.0, 5.0, 4), mats.roof);
    naveRoof.position.y = 10.0;
    naveRoof.rotation.y = Math.PI * 0.25;
    naveRoof.scale.set(1.0, 1.0, 1.48);
    naveRoof.castShadow = true;
    chapel.add(naveRoof);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(5.5, 20, 5.5), mats.plaster);
    tower.position.set(0, 10, -8.5);
    tower.castShadow = true;
    chapel.add(tower);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.8, 11.5, 4), mats.slate);
    spire.position.set(0, 25.5, -8.5);
    spire.rotation.y = Math.PI * 0.25;
    spire.castShadow = true;
    chapel.add(spire);

    this.group.add(chapel);
    this.obstacles.push({ x: cx, z: cz, radius: 11.5 });
  }

  private addHouse(
    x: number,
    z: number,
    rot: number,
    w: number,
    d: number,
    h: number,
    mats: ReturnType<Environment['createBuildingMaterials']>
  ): void {
    const y = this.terrain.getHeightAt(x, z);
    const grp = new THREE.Group();
    grp.position.set(x, y - 0.6, z);
    grp.rotation.y = rot;

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.plaster);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    grp.add(body);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.35, d + 0.4), mats.timber);
    trim.position.y = h - 0.15;
    grp.add(trim);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.72, 3.8, 4),
      mats.roof
    );
    roof.position.y = h + 1.85;
    roof.rotation.y = Math.PI * 0.25;
    roof.castShadow = true;
    grp.add(roof);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.3, 1.0), mats.roof);
    chimney.position.set(w * 0.22, h + 2.5, 0);
    chimney.castShadow = true;
    grp.add(chimney);

    this.group.add(grp);
    this.obstacles.push({ x, z, radius: Math.max(w, d) * 0.6 });
  }

  private buildForests(battlefield: BattlefieldId): void {
    const effectiveBiome: RandomBiome =
      battlefield === 'random' && this.terrain.randomConfig
        ? this.terrain.randomConfig.biome
        : battlefield === 'waterloo'
          ? 'summer'
          : battlefield === 'borodino'
            ? 'autumn'
            : 'winter';

    let rng = battlefield === 'random' && this.terrain.randomConfig ? this.terrain.randomConfig.seed * 19 : 1805;
    const rand = () => {
      rng = (rng * 16807) % 2147483647;
      return (rng - 1) / 2147483646;
    };

    const groves =
      battlefield === 'random'
        ? Array.from({ length: 10 }, () => ({
            cx: (rand() - 0.5) * 1250,
            cz: (rand() - 0.5) * 1050,
            r: 72 + rand() * 52,
            count: 75 + Math.floor(rand() * 45),
          }))
        : [
            { cx: -490, cz: -340, r: 115, count: 110 },
            { cx: 485, cz: -290, r: 120, count: 115 },
            { cx: -545, cz: 210, r: 110, count: 100 },
            { cx: 525, cz: 60, r: 105, count: 90 },
            { cx: -210, cz: -520, r: 110, count: 90 },
            { cx: 210, cz: 520, r: 110, count: 90 },
            { cx: -210, cz: 475, r: 90, count: 75 },
            { cx: 290, cz: -495, r: 100, count: 80 },
            { cx: -215, cz: 55, r: 58, count: 54 },
            { cx: 255, cz: -65, r: 64, count: 60 },
          ];

    for (const g of groves) {
      this.forestZones.push({
        center: new THREE.Vector3(g.cx, this.terrain.getHeightAt(g.cx, g.cz), g.cz),
        radius: g.r,
      });
    }

    const total = groves.reduce((acc, g) => acc + g.count, 0);

    const trunkGeo = new THREE.CylinderGeometry(0.35, 0.58, 3.6, 5);
    trunkGeo.translate(0, 1.8, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#4d3928',
      roughness: 0.95,
      flatShading: true,
    });
    this.sky.applyHeightFog(trunkMat);

    const lowerGeo =
      effectiveBiome === 'summer'
        ? new THREE.DodecahedronGeometry(3.4, 0)
        : new THREE.ConeGeometry(3.2, 7.6, 6);
    lowerGeo.translate(0, 6.2, 0);
    const upperGeo =
      effectiveBiome === 'summer'
        ? new THREE.DodecahedronGeometry(2.4, 0)
        : new THREE.ConeGeometry(2.2, 6.4, 6);
    upperGeo.translate(0, 9.6, 0);

    const crownMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.92,
      flatShading: true,
    });
    this.sky.applyHeightFog(crownMat);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, total);
    const lowerCrowns = new THREE.InstancedMesh(lowerGeo, crownMat, total);
    const upperCrowns = new THREE.InstancedMesh(upperGeo, crownMat, total);
    lowerCrowns.castShadow = true;
    upperCrowns.castShadow = true;

    const palette =
      effectiveBiome === 'summer'
        ? ['#2d5e28', '#3c7330', '#488236', '#285223']
        : effectiveBiome === 'autumn'
          ? ['#6e692c', '#947a32', '#44592c', '#b58d3c']
          : effectiveBiome === 'dawn'
            ? ['#305936', '#46693a', '#2b4d32', '#5b703e']
            : ['#25422d', '#2f5236', '#1f3927', '#3a573d', '#4b634e'];

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let idx = 0;

    for (const g of groves) {
      for (let i = 0; i < g.count; i++) {
        const a = rand() * Math.PI * 2;
        const rad = Math.sqrt(rand()) * g.r;
        const x = g.cx + Math.cos(a) * rad;
        const z = g.cz + Math.sin(a) * rad;

        // Never spawn trees inside water, on frozen ponds, or on top of bridges/cities!
        if (
          this.terrain.isDeepWater(x, z) ||
          this.terrain.isInStream(x, z) ||
          this.terrain.isOnFrozenPond(x, z) ||
          this.cityZones.some((c) => Math.hypot(c.center.x - x, c.center.z - z) < c.radius + 8)
        ) {
          dummy.position.set(0, -999, 0);
          dummy.scale.setScalar(0.001);
        } else {
          const y = this.terrain.getHeightAt(x, z) - 0.3;
          const scale = 0.85 + rand() * 0.85;
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, rand() * Math.PI * 2, 0);
          dummy.scale.set(scale, scale * (0.85 + rand() * 0.4), scale);
        }
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);
        lowerCrowns.setMatrixAt(idx, dummy.matrix);
        upperCrowns.setMatrixAt(idx, dummy.matrix);

        color.set(palette[Math.floor(rand() * palette.length)]);
        lowerCrowns.setColorAt(idx, color);
        upperCrowns.setColorAt(idx, color.clone().offsetHSL(0, 0, 0.04));
        idx++;
      }
    }

    trunks.instanceMatrix.needsUpdate = true;
    lowerCrowns.instanceMatrix.needsUpdate = true;
    upperCrowns.instanceMatrix.needsUpdate = true;
    if (lowerCrowns.instanceColor) lowerCrowns.instanceColor.needsUpdate = true;
    if (upperCrowns.instanceColor) upperCrowns.instanceColor.needsUpdate = true;

    this.group.add(trunks, lowerCrowns, upperCrowns);
  }

  private buildBoulders(): void {
    const rockGeo = new THREE.DodecahedronGeometry(2.5, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#6b6d6b',
      roughness: 0.94,
      flatShading: true,
    });
    this.sky.applyHeightFog(rockMat);

    const count = 110;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, count);
    rocks.castShadow = true;
    rocks.receiveShadow = true;

    const dummy = new THREE.Object3D();
    let rng = 9012;
    const rand = () => {
      rng = (rng * 16807) % 2147483647;
      return (rng - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * 1450;
      const z = (rand() - 0.5) * 1450;
      if (
        this.terrain.isDeepWater(x, z) ||
        this.terrain.isOnFrozenPond(x, z) ||
        this.cityZones.some((c) => Math.hypot(c.center.x - x, c.center.z - z) < c.radius + 14)
      ) {
        dummy.position.set(0, -999, 0);
        dummy.scale.setScalar(0.01);
      } else {
        const y = this.terrain.getHeightAt(x, z) - 0.4;
        dummy.position.set(x, y, z);
        dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
        dummy.scale.set(0.7 + rand() * 1.4, 0.5 + rand() * 0.9, 0.7 + rand() * 1.4);
      }
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    this.group.add(rocks);
  }
}
