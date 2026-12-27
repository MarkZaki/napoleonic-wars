import * as THREE from 'three';
import { BattlefieldId, Terrain } from './Terrain';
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

/**
 * Multi-Battlefield Napoleonic Environment:
 * - Austerlitz 1805: Pratzen City, Sokolnitz Village, Goldbach Bridge, Winter Pine Forests
 * - Waterloo 1815: Fortified Hougoumont & La Haye Sainte stone farmhouses, Belgian Beech Woods
 * - Borodino 1812: Raevsky Great Redoubt & Bagration Fleches earthen fortresses, Russian Woods
 */
export class Environment {
  public group = new THREE.Group();
  public cityZones: CityZone[] = [];
  public forestZones: ForestZone[] = [];
  public obstacles: ObstacleFootprint[] = [];

  constructor(
    private scene: THREE.Scene,
    private terrain: Terrain,
    private sky: SkyAndLighting
  ) {
    this.scene.add(this.group);
    this.rebuild('austerlitz');
  }

  public rebuild(battlefield: BattlefieldId): void {
    // Clear existing landmarks cleanly
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.cityZones = [];
    this.forestZones = [];
    this.obstacles = [];

    if (battlefield === 'waterloo') {
      this.buildWaterlooLandmarks();
    } else if (battlefield === 'borodino') {
      this.buildBorodinoLandmarks();
    } else {
      this.buildAusterlitzLandmarks();
    }

    this.buildForests(battlefield);
    this.buildBoulders();
  }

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
    const sx = -410;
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

    // Goldbach Stone Bridge
    const bz = -20;
    const bx = -325 + Math.sin(bz * 0.0065) * 48;
    const by = this.terrain.getHeightAt(bx, bz);
    const bridge = new THREE.Group();
    bridge.position.set(bx, by + 1.2, bz);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(36, 1.4, 11), mats.wall);
    deck.castShadow = true;
    deck.receiveShadow = true;
    bridge.add(deck);
    this.group.add(bridge);
  }

  private buildWaterlooLandmarks(): void {
    const mats = this.createBuildingMaterials('#d9cbb4', '#7a3b2e', '#36414d');

    // La Haye Sainte — walled strategic farmhouse dead-center!
    const lx = 10;
    const lz = -20;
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
    const hx = -265;
    const hz = 35;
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

    // Raevsky Great Redoubt — monumental central earthen fortress on the hilltop!
    this.buildEarthenRedoubt(15, -40, 54, 'Raevsky Redoubt', earthMat, woodMat);
    // Bagration Fleches — southern-west arrow-shaped earthen forts!
    this.buildEarthenRedoubt(-210, 110, 42, 'Bagration Fleches', earthMat, woodMat);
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

    const moundGeo = new THREE.DodecahedronGeometry(4.5, 1);
    const stakeGeo = new THREE.ConeGeometry(0.24, 3.8, 5);
    const segs = 22;
    for (let i = 0; i < segs; i++) {
      // Leave rear entrance open
      const a = (i / segs) * Math.PI * 2;
      if (Math.abs(a - Math.PI * 1.5) < 0.45) continue;
      const wx = cx + Math.cos(a) * (radius - 4);
      const wz = cz + Math.sin(a) * (radius - 4);
      const wy = this.terrain.getHeightAt(wx, wz);

      const m = new THREE.Mesh(moundGeo, earthMat);
      m.position.set(wx, wy + 0.6, wz);
      m.scale.set(1.6, 0.75, 1.4);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);

      const stake = new THREE.Mesh(stakeGeo, woodMat);
      stake.position.set(wx + Math.cos(a) * 3.8, wy + 1.5, wz + Math.sin(a) * 3.8);
      stake.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
      this.group.add(stake);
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
    const groves = [
      { cx: -460, cz: -340, r: 115, count: 110 },
      { cx: 470, cz: -290, r: 120, count: 115 },
      { cx: -530, cz: 210, r: 110, count: 100 },
      { cx: 520, cz: 60, r: 105, count: 90 },
      { cx: -210, cz: -510, r: 110, count: 90 },
      { cx: 210, cz: 510, r: 110, count: 90 },
      { cx: -210, cz: 460, r: 90, count: 75 },
      { cx: 290, cz: -480, r: 100, count: 80 },
      { cx: -235, cz: 55, r: 62, count: 58 },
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
      battlefield === 'waterloo'
        ? new THREE.DodecahedronGeometry(3.4, 0)
        : new THREE.ConeGeometry(3.2, 7.6, 6);
    lowerGeo.translate(0, 6.2, 0);
    const upperGeo =
      battlefield === 'waterloo'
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
      battlefield === 'waterloo'
        ? ['#2d5e28', '#3c7330', '#488236', '#285223']
        : battlefield === 'borodino'
          ? ['#6e692c', '#947a32', '#44592c', '#b58d3c']
          : ['#25422d', '#2f5236', '#1f3927', '#3a573d', '#4b634e'];

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let idx = 0;
    let rng = 1805;
    const rand = () => {
      rng = (rng * 16807) % 2147483647;
      return (rng - 1) / 2147483646;
    };

    for (const g of groves) {
      for (let i = 0; i < g.count; i++) {
        const a = rand() * Math.PI * 2;
        const rad = Math.sqrt(rand()) * g.r;
        const x = g.cx + Math.cos(a) * rad;
        const z = g.cz + Math.sin(a) * rad;
        const y = this.terrain.getHeightAt(x, z) - 0.3;

        const scale = 0.85 + rand() * 0.85;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.set(scale, scale * (0.85 + rand() * 0.4), scale);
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
      if (Math.hypot(x - 12, z + 10) < 85 || this.terrain.isOnFrozenPond(x, z)) {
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
