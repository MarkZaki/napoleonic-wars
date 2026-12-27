import * as THREE from 'three';
import { BattlefieldId, Terrain } from '../world/Terrain';
import { SkyAndLighting } from '../world/SkyAndLighting';
import { CityZone, ForestZone, ObstacleFootprint } from '../world/Environment';
import { SoundEngine } from '../audio/SoundEngine';

export type Faction = 'french' | 'coalition';
export type UnitType = 'infantry' | 'cavalry' | 'artillery' | 'general';
export type RegimentOrder = 'hold' | 'move' | 'attack' | 'charge' | 'rout';
export type FormationType = 'line' | 'column' | 'square' | 'skirmish';
export type ShotType = 'round' | 'canister';
export type ArmyScale = 'standard' | 'grand' | 'epic';

export interface BattleConfig {
  battlefield: BattlefieldId;
  playerFaction: Faction;
  armyScale: ArmyScale;
  fogOfWar: boolean;
  courierRealism: boolean;
}

export interface TimelinePoint {
  time: number;
  french: number;
  coalition: number;
}

export interface AfterActionReport {
  durationSec: number;
  musketKills: number;
  cavalryKills: number;
  artilleryKills: number;
  iceKills: number;
  mvpName: string;
  mvpKills: number;
  mvpFaction: Faction;
  timeline: TimelinePoint[];
  topRegiments: { name: string; faction: Faction; kills: number; alive: number; max: number }[];
}

export interface SoldierData {
  regimentId: number;
  faction: Faction;
  type: UnitType;
  slotIndex: number;
  slotRank: number; // 0 = front kneeling firing rank in 3-rank Line
  slotX: number;
  slotZ: number;
  slotYawOffset: number;
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  fallProgress: number;
  animPhase: number;
  muzzleFlashTimer: number;
  horseIndex: number;
  cannonIndex: number;
}

export interface Regiment {
  id: number;
  name: string;
  faction: Faction;
  type: UnitType;
  formation: FormationType;
  shotType: ShotType;
  entrenched: boolean;
  barrierGroup: THREE.Group | null;
  inCity: boolean;
  inForest: boolean;
  inBrook: boolean;
  onFrozenPond: boolean;
  cityName: string | null;
  center: THREE.Vector3;
  facingYaw: number;
  desiredFacingYaw: number | null;
  order: RegimentOrder;
  moveTarget: THREE.Vector3;
  targetRegimentId: number | null;
  selected: boolean;
  aliveCount: number;
  maxCount: number;
  killsInflicted: number;
  ammo: number;
  maxAmmo: number;
  morale: number;
  stamina: number;
  routing: boolean;
  shattered: boolean;
  inReserve: boolean;
  spotted: boolean;
  revealedTimer: number;
  chargeCooldown: number;
  fireCooldown: number;
  aimingTimer: number;
  recentCombatTimer: number;
  speed: number;
  range: number;
  flagGroup: THREE.Group;
  selectionRing: THREE.Mesh;
  orderLine: THREE.Line;
  auraRing: THREE.Mesh | null;
  firingArc: THREE.Mesh | null;
  soldiers: SoldierData[];
}

export interface RegimentSummary {
  id: number;
  name: string;
  faction: Faction;
  type: UnitType;
  formation: FormationType;
  shotType: ShotType;
  entrenched: boolean;
  inCity: boolean;
  inForest: boolean;
  onHighGround: boolean;
  routing: boolean;
  shattered: boolean;
  inReserve: boolean;
  spotted: boolean;
  inCombat: boolean;
  morale: number;
  stamina: number;
  ammo: number;
  maxAmmo: number;
  aliveCount: number;
  maxCount: number;
  selected: boolean;
  order: RegimentOrder;
  worldX: number;
  worldZ: number;
  screenX: number;
  screenY: number;
  inView: boolean;
}

export interface BattleOverview {
  playerFaction: Faction;
  frenchAlive: number;
  frenchTotal: number;
  coalitionAlive: number;
  coalitionTotal: number;
  winner: Faction | null;
  deploymentPhase: boolean;
  rallyCooldown: number;
  generalAlive: boolean;
  fogOfWar: boolean;
  courierRealism: boolean;
  reinforcementsArrived: boolean;
  battleElapsed: number;
  caissons: { faction: Faction; x: number; z: number; intact: boolean }[];
  afterAction?: AfterActionReport;
  regiments: RegimentSummary[];
}

interface SupplyCaisson {
  faction: Faction;
  pos: THREE.Vector3;
  intact: boolean;
  mesh: THREE.Group;
}

interface CourierDispatch {
  from: THREE.Vector3;
  pos: THREE.Vector3;
  targetRegId: number;
  mesh: THREE.Mesh;
  line: THREE.Line;
  execute: () => void;
}

interface Cannonball {
  faction: Faction;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  mesh: THREE.Mesh;
  life: number;
}

interface MusketStreak {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface SmokePuff {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  age: number;
  maxAge: number;
  color: THREE.Color;
}

export class NapoleonicBattle {
  public group = new THREE.Group();
  public regiments: Regiment[] = [];
  public battlefield: BattlefieldId = 'austerlitz';
  public playerFaction: Faction = 'french';
  public armyScale: ArmyScale = 'grand';
  public fogOfWar = true;
  public courierRealism = false;
  public deploymentPhase = false;
  public battleActive = false;
  public winner: Faction | null = null;
  public onBattleEnd?: (winner: Faction, overview: BattleOverview) => void;
  public onCallout?: (text: string, worldPos: THREE.Vector3, color: string) => void;

  public readonly deploymentBoundaryZ = 105;
  private readonly basePacing = 0.5;

  private allSoldiers: SoldierData[] = [];
  private cannonballs: Cannonball[] = [];
  private streaks: MusketStreak[] = [];
  private smokes: SmokePuff[] = [];
  private caissons: SupplyCaisson[] = [];
  private couriers: CourierDispatch[] = [];

  // Telemetry for After-Action Battle Report
  private musketKills = 0;
  private cavalryKills = 0;
  private artilleryKills = 0;
  private iceKills = 0;
  private timeline: TimelinePoint[] = [];
  private timelineSampleTimer = 0;
  private reinforcementsArrived = false;

  // GPU InstancedMesh batches (supports 1,600+ detailed soldiers at 60 fps!)
  private coatMesh!: THREE.InstancedMesh;
  private beltMesh!: THREE.InstancedMesh;
  private packMesh!: THREE.InstancedMesh;
  private faceMesh!: THREE.InstancedMesh;
  private shakoMesh!: THREE.InstancedMesh;
  private plumeMesh!: THREE.InstancedMesh;
  private leftLegMesh!: THREE.InstancedMesh;
  private rightLegMesh!: THREE.InstancedMesh;
  private leftArmMesh!: THREE.InstancedMesh;
  private rightArmMesh!: THREE.InstancedMesh;
  private musketWoodMesh!: THREE.InstancedMesh;
  private bayonetSteelMesh!: THREE.InstancedMesh;
  private muzzleFlashMesh!: THREE.InstancedMesh;

  private horseBodyMesh!: THREE.InstancedMesh;
  private horseNeckMesh!: THREE.InstancedMesh;
  private horseHeadMesh!: THREE.InstancedMesh;
  private horseTailMesh!: THREE.InstancedMesh;
  private horseLegFrontMesh!: THREE.InstancedMesh;
  private horseLegBackMesh!: THREE.InstancedMesh;

  private cannonBarrelMesh!: THREE.InstancedMesh;
  private cannonCarriageMesh!: THREE.InstancedMesh;
  private cannonWheelMesh!: THREE.InstancedMesh;

  private smokeMesh!: THREE.InstancedMesh;
  private craterMesh!: THREE.InstancedMesh;
  private iceHoleMesh!: THREE.InstancedMesh;
  private craterCount = 0;
  private iceHoleCount = 0;
  private readonly maxCraters = 160;
  private readonly maxIceHoles = 40;

  private deployLineMesh!: THREE.Line;
  private dragPreviewGroup = new THREE.Group();
  private dragPreviewLine!: THREE.Line;
  private dragPreviewArrow!: THREE.Mesh;

  private barrierEarthMat: THREE.MeshStandardMaterial;
  private barrierWoodMat: THREE.MeshStandardMaterial;

  private readonly maxSmokes = 460;
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private tmpProj = new THREE.Vector3();
  private tmpNormal = new THREE.Vector3();
  private tmpUp = new THREE.Vector3(0, 1, 0);
  private tmpQuat = new THREE.Quaternion();
  private tmpYawQuat = new THREE.Quaternion();

  private cannonballGeo = new THREE.SphereGeometry(0.4, 6, 6);
  private cannonballMat = new THREE.MeshBasicMaterial({ color: '#ffb547' });

  private frenchTotal = 0;
  private coalitionTotal = 0;
  private aiDecisionTimer = 0;
  public battleElapsed = 0;
  private rallyCooldownFrench = 0;
  private rallyCooldownCoalition = 0;

  constructor(
    scene: THREE.Scene,
    private terrain: Terrain,
    private sky: SkyAndLighting,
    private cityZones: CityZone[],
    private forestZones: ForestZone[],
    private obstacles: ObstacleFootprint[],
    private sound: SoundEngine
  ) {
    scene.add(this.group);

    this.barrierEarthMat = new THREE.MeshStandardMaterial({
      color: '#6e5a44',
      roughness: 0.96,
      flatShading: true,
    });
    this.sky.applyHeightFog(this.barrierEarthMat);

    this.barrierWoodMat = new THREE.MeshStandardMaterial({
      color: '#8c6b42',
      roughness: 0.9,
      flatShading: true,
    });
    this.sky.applyHeightFog(this.barrierWoodMat);

    this.initDeploymentLine();
    this.initDragPreview();
    this.initSmokeAndCraterPools();
    this.spawnArmies();
  }

  private initDeploymentLine(): void {
    const geo = new THREE.BufferGeometry();
    const mat = new THREE.LineBasicMaterial({
      color: '#7ef5e8',
      transparent: true,
      opacity: 0.85,
    });
    this.deployLineMesh = new THREE.Line(geo, mat);
    this.deployLineMesh.visible = false;
    this.group.add(this.deployLineMesh);
    this.updateDeploymentLineGeometry();
  }

  private updateDeploymentLineGeometry(): void {
    const zLine =
      this.playerFaction === 'french' ? this.deploymentBoundaryZ : -this.deploymentBoundaryZ;
    const pts: THREE.Vector3[] = [];
    for (let x = -780; x <= 780; x += 24) {
      pts.push(new THREE.Vector3(x, this.terrain.getHeightAt(x, zLine) + 1.0, zLine));
    }
    this.deployLineMesh.geometry.dispose();
    this.deployLineMesh.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  }

  private initDragPreview(): void {
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    this.dragPreviewLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: '#f3d27d' })
    );
    this.dragPreviewArrow = new THREE.Mesh(
      new THREE.ConeGeometry(2.6, 7.5, 4),
      new THREE.MeshBasicMaterial({ color: '#7ef5e8', transparent: true, opacity: 0.85 })
    );
    this.dragPreviewArrow.rotation.x = Math.PI * 0.5;
    this.dragPreviewGroup.add(this.dragPreviewLine, this.dragPreviewArrow);
    this.dragPreviewGroup.visible = false;
    this.group.add(this.dragPreviewGroup);
  }

  private initSmokeAndCraterPools(): void {
    const smokeGeo = new THREE.IcosahedronGeometry(1.0, 1);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: '#eef0ee',
      roughness: 1.0,
      transparent: true,
      opacity: 0.6,
      flatShading: true,
      depthWrite: false,
    });
    this.sky.applyHeightFog(smokeMat);
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, this.maxSmokes);
    this.smokeMesh.frustumCulled = false;
    this.group.add(this.smokeMesh);

    const craterGeo = new THREE.CylinderGeometry(2.8, 3.4, 0.35, 9);
    const craterMat = new THREE.MeshStandardMaterial({
      color: '#3b3228',
      roughness: 1.0,
      flatShading: true,
    });
    this.sky.applyHeightFog(craterMat);
    this.craterMesh = new THREE.InstancedMesh(craterGeo, craterMat, this.maxCraters);
    this.craterMesh.frustumCulled = false;
    this.group.add(this.craterMesh);

    const iceGeo = new THREE.CylinderGeometry(7.2, 7.8, 0.4, 12);
    const iceMat = new THREE.MeshStandardMaterial({
      color: '#18344a',
      roughness: 0.25,
      metalness: 0.3,
      flatShading: true,
    });
    this.sky.applyHeightFog(iceMat);
    this.iceHoleMesh = new THREE.InstancedMesh(iceGeo, iceMat, this.maxIceHoles);
    this.iceHoleMesh.frustumCulled = false;
    this.group.add(this.iceHoleMesh);

    this.resetCratersAndIce();
  }

  private resetCratersAndIce(): void {
    this.craterCount = 0;
    this.iceHoleCount = 0;
    this.dummy.position.set(0, -999, 0);
    this.dummy.scale.setScalar(0.001);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxCraters; i++) this.craterMesh.setMatrixAt(i, this.dummy.matrix);
    for (let i = 0; i < this.maxIceHoles; i++) this.iceHoleMesh.setMatrixAt(i, this.dummy.matrix);
    this.craterMesh.instanceMatrix.needsUpdate = true;
    this.iceHoleMesh.instanceMatrix.needsUpdate = true;
  }

  public setEnvironmentZones(
    cityZones: CityZone[],
    forestZones: ForestZone[],
    obstacles: ObstacleFootprint[]
  ): void {
    this.cityZones = cityZones;
    this.forestZones = forestZones;
    this.obstacles = obstacles;
  }

  public spawnArmies(config?: BattleConfig): void {
    if (config) {
      this.battlefield = config.battlefield;
      this.playerFaction = config.playerFaction;
      this.armyScale = config.armyScale;
      this.fogOfWar = config.fogOfWar;
      this.courierRealism = config.courierRealism;
    }

    for (const r of this.regiments) {
      this.group.remove(r.flagGroup, r.selectionRing, r.orderLine);
      if (r.barrierGroup) this.group.remove(r.barrierGroup);
      if (r.auraRing) this.group.remove(r.auraRing);
      if (r.firingArc) this.group.remove(r.firingArc);
    }
    for (const cb of this.cannonballs) this.group.remove(cb.mesh);
    for (const st of this.streaks) this.group.remove(st.mesh);
    for (const c of this.caissons) this.group.remove(c.mesh);
    for (const co of this.couriers) this.group.remove(co.mesh, co.line);
    if (this.coatMesh) {
      this.group.remove(
        this.coatMesh,
        this.beltMesh,
        this.packMesh,
        this.faceMesh,
        this.shakoMesh,
        this.plumeMesh,
        this.leftLegMesh,
        this.rightLegMesh,
        this.leftArmMesh,
        this.rightArmMesh,
        this.musketWoodMesh,
        this.bayonetSteelMesh,
        this.muzzleFlashMesh,
        this.horseBodyMesh,
        this.horseNeckMesh,
        this.horseHeadMesh,
        this.horseTailMesh,
        this.horseLegFrontMesh,
        this.horseLegBackMesh,
        this.cannonBarrelMesh,
        this.cannonCarriageMesh,
        this.cannonWheelMesh
      );
    }

    this.regiments = [];
    this.allSoldiers = [];
    this.cannonballs = [];
    this.streaks = [];
    this.smokes = [];
    this.caissons = [];
    this.couriers = [];
    this.winner = null;
    this.battleElapsed = 0;
    this.rallyCooldownFrench = 0;
    this.rallyCooldownCoalition = 0;
    this.musketKills = 0;
    this.cavalryKills = 0;
    this.artilleryKills = 0;
    this.iceKills = 0;
    this.timeline = [];
    this.timelineSampleTimer = 0;
    this.reinforcementsArrived = false;
    this.resetCratersAndIce();
    this.updateDeploymentLineGeometry();

    let regId = 1;
    let horseIdx = 0;
    let cannonIdx = 0;

    // ─── FRENCH GRANDE ARMÉE (19 Regiments · 1:1 Corps Scale!) ───
    const frenchSpecs: { name: string; type: UnitType; x: number; z: number }[] = [
      // First Battle Line (7 Infantry Battalions)
      { name: '1st Line Battalion', type: 'infantry', x: -420, z: 265 },
      { name: '4th Line Battalion', type: 'infantry', x: -290, z: 245 },
      { name: '10th Voltigeurs', type: 'infantry', x: -165, z: 230 },
      { name: '18th Line Battalion', type: 'infantry', x: -50, z: 222 },
      { name: '28th Line Battalion', type: 'infantry', x: 70, z: 222 },
      { name: '57th "Le Terrible"', type: 'infantry', x: 195, z: 230 },
      { name: '88th Line Battalion', type: 'infantry', x: 325, z: 248 },
      // Second Echelon & Imperial Guard Reserve (4 Infantry Battalions)
      { name: '14th Line Reserve', type: 'infantry', x: -215, z: 315 },
      { name: 'Young Guard Tirailleurs', type: 'infantry', x: -70, z: 305 },
      { name: 'Old Guard Grenadiers', type: 'infantry', x: 70, z: 305 },
      { name: 'Old Guard Chasseurs', type: 'infantry', x: 225, z: 315 },
      // Cavalry Corps (4 Squadrons)
      { name: '1st Cuirassiers', type: 'cavalry', x: -545, z: 278 },
      { name: '4th Hussars', type: 'cavalry', x: -340, z: 355 },
      { name: 'Chasseurs à Cheval', type: 'cavalry', x: 340, z: 355 },
      { name: 'Polish Lancers', type: 'cavalry', x: 465, z: 270 },
      // Grand Artillery Park (3 Batteries · 18 Cannons)
      { name: 'West 12-pdr Battery', type: 'artillery', x: -230, z: 385 },
      { name: 'Grand Center Battery', type: 'artillery', x: 10, z: 395 },
      { name: 'East 12-pdr Battery', type: 'artillery', x: 240, z: 385 },
      // Imperial Headquarters
      { name: 'Napoleon & Guard Staff', type: 'general', x: 120, z: 365 },
    ];

    // ─── IMPERIAL COALITION (19 Regiments · 1:1 Corps Scale!) ───
    const coalitionSpecs: { name: string; type: UnitType; x: number; z: number }[] = [
      // First Battle Line (7 Infantry Battalions)
      { name: 'Novgorod Musketeers', type: 'infantry', x: -420, z: -275 },
      { name: 'Apsheron Infantry', type: 'infantry', x: -290, z: -252 },
      { name: 'Semenovsky Guard', type: 'infantry', x: -165, z: -236 },
      { name: 'Preobrazhensky Guard', type: 'infantry', x: -50, z: -228 },
      { name: 'Austrian Grenadiers', type: 'infantry', x: 70, z: -228 },
      { name: 'Salzburg Line', type: 'infantry', x: 195, z: -236 },
      { name: 'Moravian Fusiliers', type: 'infantry', x: 325, z: -252 },
      // Second Echelon & Imperial Reserve (4 Infantry Battalions)
      { name: 'Podolia Musketeers', type: 'infantry', x: -215, z: -322 },
      { name: 'Izmailovsky Guard', type: 'infantry', x: -70, z: -312 },
      { name: 'Imperial Reserve Guard', type: 'infantry', x: 70, z: -312 },
      { name: 'Vienna Fusiliers', type: 'infantry', x: 225, z: -322 },
      // Cavalry Corps (4 Squadrons)
      { name: 'Imperial Uhlans', type: 'cavalry', x: -545, z: -285 },
      { name: 'Chevalier Guard', type: 'cavalry', x: -340, z: -360 },
      { name: 'Austrian Dragoons', type: 'cavalry', x: 340, z: -360 },
      { name: 'Cossack Dragoons', type: 'cavalry', x: 465, z: -278 },
      // Imperial Artillery Park (3 Batteries · 18 Cannons)
      { name: 'North-West Battery', type: 'artillery', x: -230, z: -390 },
      { name: 'Imperial Grand Battery', type: 'artillery', x: 10, z: -400 },
      { name: 'North-East Battery', type: 'artillery', x: 240, z: -390 },
      // Coalition Headquarters
      { name: 'Kutuzov & Tsar Staff', type: 'general', x: 120, z: -372 },
    ];

    const createAll = (
      specs: { name: string; type: UnitType; x: number; z: number }[],
      faction: Faction,
      yaw: number
    ) => {
      for (const sp of specs) {
        const reg = this.createRegiment(
          regId++,
          sp.name,
          faction,
          sp.type,
          sp.x,
          sp.z,
          yaw,
          () => horseIdx++,
          () => cannonIdx++
        );
        this.regiments.push(reg);
      }
    };

    createAll(frenchSpecs, 'french', Math.PI);
    createAll(coalitionSpecs, 'coalition', 0);

    // Mark the 2 flanking historical reinforcement regiments per side as off-map Reserves (arrive at 42s!)
    const frenchReinf = this.regiments.filter(
      (r) => r.faction === 'french' && (r.name.includes('14th Line') || r.name.includes('Chasseurs à Cheval'))
    );
    const coalReinf = this.regiments.filter(
      (r) => r.faction === 'coalition' && (r.name.includes('Podolia') || r.name.includes('Austrian Dragoons'))
    );
    for (const r of frenchReinf) {
      r.inReserve = true;
      r.center.set(r.type === 'cavalry' ? 680 : -680, 0, 290);
      this.snapSoldiersToFormation(r);
      r.flagGroup.visible = false;
    }
    for (const r of coalReinf) {
      r.inReserve = true;
      r.center.set(r.type === 'cavalry' ? 680 : -680, 0, -290);
      this.snapSoldiersToFormation(r);
      r.flagGroup.visible = false;
    }

    // Spawn 2 Horse-Drawn Ammunition Supply Caissons behind each army
    this.spawnSupplyCaissons();

    this.frenchTotal = this.allSoldiers.filter((s) => s.faction === 'french').length;
    this.coalitionTotal = this.allSoldiers.filter((s) => s.faction === 'coalition').length;

    this.buildInstancedMeshes(horseIdx, cannonIdx);
    this.syncInstancedMeshes();
  }

  private spawnSupplyCaissons(): void {
    const spots: { faction: Faction; x: number; z: number }[] = [
      { faction: 'french', x: -165, z: 425 },
      { faction: 'french', x: 185, z: 425 },
      { faction: 'coalition', x: -165, z: -430 },
      { faction: 'coalition', x: 185, z: -430 },
    ];

    const woodMat = new THREE.MeshStandardMaterial({ color: '#6b4e31', roughness: 0.9, flatShading: true });
    const canvasMat = new THREE.MeshStandardMaterial({ color: '#ded8c8', roughness: 0.92, flatShading: true });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#423020', roughness: 0.92, flatShading: true });
    this.sky.applyHeightFog(woodMat);
    this.sky.applyHeightFog(canvasMat);

    for (const sp of spots) {
      const y = this.terrain.getHeightAt(sp.x, sp.z);
      const grp = new THREE.Group();
      grp.position.set(sp.x, y, sp.z);

      const bed = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 5.4), woodMat);
      bed.position.y = 1.4;
      bed.castShadow = true;
      const canopy = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 5.2, 7, 1, false, 0, Math.PI), canvasMat);
      canopy.rotation.z = Math.PI * 0.5;
      canopy.rotation.y = Math.PI * 0.5;
      canopy.position.y = 2.0;
      canopy.castShadow = true;

      for (const wx of [-1.7, 1.7]) {
        for (const wz of [-1.6, 1.6]) {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.25, 8), wheelMat);
          wh.rotation.z = Math.PI * 0.5;
          wh.position.set(wx, 0.85, wz);
          grp.add(wh);
        }
      }

      // Faction supply pennant
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 1.4, 2.0),
        new THREE.MeshBasicMaterial({ color: sp.faction === 'french' ? '#4a8cff' : '#56c268' })
      );
      flag.position.set(0, 4.4, 0);
      grp.add(bed, canopy, flag);

      this.group.add(grp);
      this.caissons.push({
        faction: sp.faction,
        pos: new THREE.Vector3(sp.x, y, sp.z),
        intact: true,
        mesh: grp,
      });
    }
  }

  private getUnitCountForScale(type: UnitType): number {
    if (this.armyScale === 'standard') {
      // ~1,600 soldiers total
      return type === 'infantry' ? 54 : type === 'cavalry' ? 28 : type === 'general' ? 20 : 24;
    }
    if (this.armyScale === 'epic') {
      // ~3,740 soldiers total (massive 1:1 Napoleonic corps battle!)
      return type === 'infantry' ? 135 : type === 'cavalry' ? 66 : type === 'general' ? 36 : 24;
    }
    // Grand 1:1 default: ~2,530 soldiers total!
    return type === 'infantry' ? 90 : type === 'cavalry' ? 44 : type === 'general' ? 28 : 24;
  }

  private createRegiment(
    id: number,
    name: string,
    faction: Faction,
    type: UnitType,
    cx: number,
    cz: number,
    yaw: number,
    allocHorse: () => number,
    allocCannon: () => number
  ): Regiment {
    const cy = this.terrain.getHeightAt(cx, cz);
    const center = new THREE.Vector3(cx, cy, cz);

    const totalMen = this.getUnitCountForScale(type);
    const isMounted = type === 'cavalry' || type === 'general';
    const hpPerMan =
      type === 'general' ? 230 : type === 'cavalry' ? 185 : type === 'artillery' ? 75 : 100;
    const speed =
      type === 'general' ? 13.0 : type === 'cavalry' ? 13.8 : type === 'artillery' ? 2.6 : 4.4;
    const range = type === 'artillery' ? 335 : type === 'infantry' ? 96 : 12;

    const soldiers: SoldierData[] = [];
    for (let i = 0; i < totalMen; i++) {
      const s: SoldierData = {
        regimentId: id,
        faction,
        type,
        slotIndex: i,
        slotRank: 0,
        slotX: 0,
        slotZ: 0,
        slotYawOffset: 0,
        pos: new THREE.Vector3(cx, cy, cz),
        yaw,
        hp: hpPerMan,
        maxHp: hpPerMan,
        alive: true,
        fallProgress: 0,
        animPhase: Math.random() * Math.PI * 2,
        muzzleFlashTimer: 0,
        horseIndex: isMounted ? allocHorse() : -1,
        cannonIndex: type === 'artillery' && i < 6 ? allocCannon() : -1,
      };
      soldiers.push(s);
      this.allSoldiers.push(s);
    }

    // Regimental Standard Flagpole (taller golden eagle for Generals!)
    const flagGroup = new THREE.Group();
    const poleH = type === 'general' ? 13.5 : 10.8;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.16, poleH, 5),
      new THREE.MeshStandardMaterial({ color: '#6b4c2e', roughness: 0.9 })
    );
    pole.position.y = poleH * 0.5;
    flagGroup.add(pole);

    const finial = new THREE.Mesh(
      new THREE.OctahedronGeometry(type === 'general' ? 0.85 : 0.5, 0),
      new THREE.MeshStandardMaterial({ color: '#f5cc5a', metalness: 0.88, roughness: 0.2 })
    );
    finial.position.y = poleH + 0.3;
    flagGroup.add(finial);

    if (faction === 'french') {
      const stripeColors =
        type === 'general' ? ['#f5cc5a', '#1f4da8', '#f5cc5a'] : ['#1f4da8', '#f2f0ea', '#c9332b'];
      stripeColors.forEach((hex, idx) => {
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 2.5, 0.12),
          new THREE.MeshStandardMaterial({ color: hex, flatShading: true })
        );
        stripe.position.set(0.75 + idx * 1.4, poleH - 1.5, 0);
        flagGroup.add(stripe);
      });
    } else {
      const topBar = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 1.25, 0.12),
        new THREE.MeshStandardMaterial({ color: '#202229', flatShading: true })
      );
      topBar.position.set(2.15, poleH - 0.95, 0);
      const botBar = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 1.25, 0.12),
        new THREE.MeshStandardMaterial({
          color: type === 'general' ? '#f5cc5a' : type === 'cavalry' ? '#a63329' : '#3a7a48',
          flatShading: true,
        })
      );
      botBar.position.set(2.15, poleH - 2.2, 0);
      flagGroup.add(topBar, botBar);
    }

    flagGroup.position.copy(center);
    this.group.add(flagGroup);

    const ringRadius =
      type === 'infantry' ? 34 : type === 'cavalry' ? 26 : type === 'general' ? 20 : 26;
    const selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(ringRadius - 1.0, ringRadius, 36),
      new THREE.MeshBasicMaterial({
        color: '#6ef2d6',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    selectionRing.rotation.x = -Math.PI * 0.5;
    selectionRing.position.set(cx, cy + 0.5, cz);
    selectionRing.visible = false;
    this.group.add(selectionRing);

    // General golden Command Aura Ring (130m morale radius!)
    let auraRing: THREE.Mesh | null = null;
    if (type === 'general') {
      auraRing = new THREE.Mesh(
        new THREE.RingGeometry(128, 131, 64),
        new THREE.MeshBasicMaterial({
          color: faction === 'french' ? '#f5d27a' : '#8fd694',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        })
      );
      auraRing.rotation.x = -Math.PI * 0.5;
      auraRing.position.set(cx, cy + 0.6, cz);
      this.group.add(auraRing);
    }

    // Translucent ground Firing Arc preview for Infantry & Artillery (visible when selected)
    let firingArc: THREE.Mesh | null = null;
    if (type === 'infantry' || type === 'artillery') {
      const arcAngle = type === 'artillery' ? Math.PI * 0.34 : Math.PI * 0.44;
      const arcGeo = new THREE.CircleGeometry(1, 20, Math.PI * 0.5 - arcAngle * 0.5, arcAngle);
      arcGeo.rotateX(-Math.PI * 0.5);
      // CircleGeometry rotated -PI/2 puts +Y along -Z; flip so +Z is forward!
      arcGeo.rotateY(Math.PI);
      firingArc = new THREE.Mesh(
        arcGeo,
        new THREE.MeshBasicMaterial({
          color: type === 'artillery' ? '#f5b84c' : '#7ef5e8',
          transparent: true,
          opacity: 0.12,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      firingArc.visible = false;
      this.group.add(firingArc);
    }

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const orderLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: '#7ef5e8', transparent: true, opacity: 0.78 })
    );
    orderLine.visible = false;
    orderLine.frustumCulled = false;
    this.group.add(orderLine);

    const reg: Regiment = {
      id,
      name,
      faction,
      type,
      formation: 'line',
      shotType: 'round',
      entrenched: false,
      barrierGroup: null,
      inCity: false,
      inForest: false,
      inBrook: false,
      onFrozenPond: false,
      cityName: null,
      center,
      facingYaw: yaw,
      desiredFacingYaw: null,
      order: 'hold',
      moveTarget: center.clone(),
      targetRegimentId: null,
      selected: false,
      aliveCount: soldiers.length,
      maxCount: soldiers.length,
      killsInflicted: 0,
      ammo: type === 'infantry' ? 16 : type === 'artillery' ? 14 : 99,
      maxAmmo: type === 'infantry' ? 16 : type === 'artillery' ? 14 : 99,
      morale: type === 'general' ? 130 : 100,
      stamina: 100,
      routing: false,
      shattered: false,
      inReserve: false,
      spotted: true,
      revealedTimer: 0,
      chargeCooldown: 0,
      fireCooldown: 1.0 + Math.random() * 1.4,
      aimingTimer: 0,
      recentCombatTimer: 0,
      speed,
      range,
      flagGroup,
      selectionRing,
      orderLine,
      auraRing,
      firingArc,
      soldiers,
    };

    this.applyFormationSlots(reg);
    this.snapSoldiersToFormation(reg);

    return reg;
  }

  private snapSoldiersToFormation(reg: Regiment): void {
    const cosY = Math.cos(reg.facingYaw);
    const sinY = Math.sin(reg.facingYaw);
    for (const s of reg.soldiers) {
      if (!s.alive) continue;
      s.pos.x = reg.center.x + s.slotX * cosY + s.slotZ * sinY;
      s.pos.z = reg.center.z - s.slotX * sinY + s.slotZ * cosY;
      s.pos.y = this.terrain.getHeightAt(s.pos.x, s.pos.z);
      s.yaw = reg.facingYaw + s.slotYawOffset;
    }
    reg.center.y = this.terrain.getHeightAt(reg.center.x, reg.center.z);
    reg.flagGroup.position.copy(reg.center);
    reg.selectionRing.position.set(reg.center.x, reg.center.y + 0.55, reg.center.z);
    if (reg.auraRing) reg.auraRing.position.set(reg.center.x, reg.center.y + 0.65, reg.center.z);
    this.updateFiringArcVisual(reg);
  }

  private updateFiringArcVisual(reg: Regiment): void {
    if (!reg.firingArc) return;
    const show = reg.selected && reg.aliveCount > 0 && !reg.routing && reg.faction === this.playerFaction;
    reg.firingArc.visible = show;
    if (!show) return;

    const baseRange =
      reg.type === 'artillery' ? (reg.shotType === 'canister' ? 115 : reg.range) : reg.range;
    const highMult = reg.center.y > 24 ? 1.15 : 1.0;
    const r = baseRange * highMult;

    reg.firingArc.position.set(reg.center.x, reg.center.y + 1.0, reg.center.z);
    reg.firingArc.rotation.y = reg.facingYaw;
    reg.firingArc.scale.set(r, 1, r);
    const mat = reg.firingArc.material as THREE.MeshBasicMaterial;
    mat.color.set(
      reg.type === 'artillery'
        ? reg.shotType === 'canister'
          ? '#ff5b52'
          : '#f5b84c'
        : '#7ef5e8'
    );
  }

  private applyFormationSlots(reg: Regiment): void {
    const n = reg.soldiers.length;

    if (reg.type === 'artillery') {
      reg.soldiers.forEach((s, idx) => {
        const gunCol = idx % 6;
        const crewRank = Math.floor(idx / 6);
        s.slotX = (gunCol - 2.5) * 8.4 + (crewRank % 2 === 0 ? -1.3 : 1.3);
        s.slotZ = crewRank < 2 ? -2.0 : -3.8;
        s.slotYawOffset = 0;
      });
      return;
    }

    if (reg.type === 'cavalry' || reg.type === 'general') {
      const cols = reg.formation === 'column' ? 4 : Math.min(12, Math.ceil(n / 2));
      const rows = Math.ceil(n / cols);
      reg.soldiers.forEach((s, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        s.slotX = (c - (cols - 1) * 0.5) * 3.8;
        s.slotZ = (r - (rows - 1) * 0.5) * 4.5;
        s.slotYawOffset = 0;
      });
      return;
    }

    if (reg.formation === 'square') {
      const perSide = Math.ceil(n / 4);
      const halfSpan = (perSide - 1) * 0.72;
      reg.soldiers.forEach((s, idx) => {
        const side = Math.floor(idx / perSide);
        const posInSide = idx % perSide;
        const rank = posInSide % 2; // Double-rank hollow square wall!
        const along = Math.floor(posInSide / 2);
        const sideLen = Math.max(1, Math.ceil(perSide / 2) - 1);
        const t = (along / sideLen - 0.5) * 2 * halfSpan;
        const inset = rank * 1.65;
        s.slotRank = rank;
        if (side === 0) {
          s.slotX = t;
          s.slotZ = halfSpan - inset;
          s.slotYawOffset = 0;
        } else if (side === 1) {
          s.slotX = halfSpan - inset;
          s.slotZ = -t;
          s.slotYawOffset = Math.PI * 0.5;
        } else if (side === 2) {
          s.slotX = -t;
          s.slotZ = -halfSpan + inset;
          s.slotYawOffset = Math.PI;
        } else {
          s.slotX = -halfSpan + inset;
          s.slotZ = t;
          s.slotYawOffset = -Math.PI * 0.5;
        }
      });
    } else if (reg.formation === 'skirmish') {
      // Loose Light Infantry Skirmish Cloud (irregular scattered spacing, -50% ranged hits, +28% range!)
      const cols = Math.ceil(n / 2);
      reg.soldiers.forEach((s, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        const jitterX = Math.sin(idx * 12.7) * 1.4;
        const jitterZ = Math.cos(idx * 9.3) * 2.2;
        s.slotRank = r;
        s.slotX = (c - (cols - 1) * 0.5) * 3.8 + jitterX;
        s.slotZ = (0.5 - r) * 5.2 + jitterZ;
        s.slotYawOffset = 0;
      });
    } else if (reg.formation === 'column') {
      const cols = 8;
      const rows = Math.ceil(n / cols);
      reg.soldiers.forEach((s, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        s.slotRank = r;
        s.slotX = (c - (cols - 1) * 0.5) * 2.15;
        s.slotZ = (r - (rows - 1) * 0.5) * 2.1;
        s.slotYawOffset = 0;
      });
    } else {
      // Authentic 3-Rank Napoleonic Battalion Firing Line (front rank kneels when firing!)
      const rows = 3;
      const cols = Math.ceil(n / rows);
      reg.soldiers.forEach((s, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        s.slotRank = r;
        s.slotX = (c - (cols - 1) * 0.5) * 1.95;
        // Rank 0 is at the front (+Z), ranks 1 and 2 behind
        s.slotZ = (1 - r) * 2.05;
        s.slotYawOffset = 0;
      });
    }
  }

  private buildInstancedMeshes(horseCount: number, cannonCount: number): void {
    const count = this.allSoldiers.length;

    const makeMat = (color: string, roughness = 0.85, metalness = 0.08) => {
      const m = new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        flatShading: true,
      });
      this.sky.applyHeightFog(m);
      return m;
    };

    this.coatMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.56, 0.78, 0.34),
      makeMat('#ffffff', 0.84),
      count
    );
    this.coatMesh.castShadow = true;
    this.coatMesh.frustumCulled = false;

    this.beltMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.6, 0.2, 0.38),
      makeMat('#f2efe8', 0.84),
      count
    );
    this.beltMesh.frustumCulled = false;

    this.packMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.42, 0.44, 0.22),
      makeMat('#593d28', 0.92),
      count
    );
    this.packMesh.frustumCulled = false;

    this.faceMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.26, 0.28, 0.26),
      makeMat('#e4b792', 0.82),
      count
    );
    this.faceMesh.frustumCulled = false;

    this.shakoMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.21, 0.19, 0.4, 6),
      makeMat('#ffffff', 0.55, 0.25),
      count
    );
    this.shakoMesh.castShadow = true;
    this.shakoMesh.frustumCulled = false;

    this.plumeMesh = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.08, 0.34, 5),
      makeMat('#ffffff', 0.8),
      count
    );
    this.plumeMesh.frustumCulled = false;

    const legGeo = new THREE.BoxGeometry(0.18, 0.78, 0.2);
    this.leftLegMesh = new THREE.InstancedMesh(legGeo, makeMat('#e6e2d8', 0.9), count);
    this.leftLegMesh.frustumCulled = false;
    this.rightLegMesh = new THREE.InstancedMesh(legGeo, makeMat('#e6e2d8', 0.9), count);
    this.rightLegMesh.frustumCulled = false;

    const armGeo = new THREE.BoxGeometry(0.16, 0.56, 0.16);
    this.leftArmMesh = new THREE.InstancedMesh(armGeo, makeMat('#ffffff', 0.86), count);
    this.leftArmMesh.frustumCulled = false;
    this.rightArmMesh = new THREE.InstancedMesh(armGeo, makeMat('#ffffff', 0.86), count);
    this.rightArmMesh.frustumCulled = false;

    // Prominent Flintlock Musket (warm walnut stock + gleaming steel barrel & sharp bayonet!)
    this.musketWoodMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.11, 0.14, 1.55),
      makeMat('#754f2d', 0.72),
      count
    );
    this.musketWoodMesh.castShadow = true;
    this.musketWoodMesh.frustumCulled = false;

    this.bayonetSteelMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.065, 0.065, 1.48),
      makeMat('#e6edf2', 0.22, 0.88),
      count
    );
    this.bayonetSteelMesh.frustumCulled = false;

    // Individual Flintlock Muzzle Flash burst per firing soldier!
    this.muzzleFlashMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({
        color: '#ffdd7a',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      count
    );
    this.muzzleFlashMesh.frustumCulled = false;

    const hCount = Math.max(1, horseCount);
    this.horseBodyMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.78, 0.88, 2.05),
      makeMat('#ffffff', 0.86),
      hCount
    );
    this.horseBodyMesh.castShadow = true;
    this.horseBodyMesh.frustumCulled = false;

    this.horseNeckMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.36, 0.86, 0.44),
      makeMat('#ffffff', 0.86),
      hCount
    );
    this.horseNeckMesh.frustumCulled = false;

    this.horseHeadMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.3, 0.32, 0.68),
      makeMat('#ffffff', 0.86),
      hCount
    );
    this.horseHeadMesh.frustumCulled = false;

    this.horseTailMesh = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.14, 0.85, 5),
      makeMat('#1d1917', 0.92),
      hCount
    );
    this.horseTailMesh.frustumCulled = false;

    const hLegGeo = new THREE.BoxGeometry(0.68, 0.92, 0.22);
    this.horseLegFrontMesh = new THREE.InstancedMesh(hLegGeo, makeMat('#ffffff', 0.88), hCount);
    this.horseLegFrontMesh.frustumCulled = false;
    this.horseLegBackMesh = new THREE.InstancedMesh(hLegGeo, makeMat('#ffffff', 0.88), hCount);
    this.horseLegBackMesh.frustumCulled = false;

    const cCount = Math.max(1, cannonCount);
    const barrelGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.0, 8);
    barrelGeo.rotateX(Math.PI * 0.5);
    this.cannonBarrelMesh = new THREE.InstancedMesh(
      barrelGeo,
      makeMat('#d9aa48', 0.3, 0.84),
      cCount
    );
    this.cannonBarrelMesh.castShadow = true;
    this.cannonBarrelMesh.frustumCulled = false;

    this.cannonCarriageMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.85, 0.45, 2.8),
      makeMat('#5b432b', 0.9),
      cCount
    );
    this.cannonCarriageMesh.castShadow = true;
    this.cannonCarriageMesh.frustumCulled = false;

    const wheelGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.24, 10);
    wheelGeo.rotateZ(Math.PI * 0.5);
    this.cannonWheelMesh = new THREE.InstancedMesh(
      wheelGeo,
      makeMat('#473422', 0.92),
      cCount * 2
    );
    this.cannonWheelMesh.castShadow = true;
    this.cannonWheelMesh.frustumCulled = false;

    for (let i = 0; i < count; i++) {
      const s = this.allSoldiers[i];
      if (s.faction === 'french') {
        if (s.type === 'general') this.tmpColor.set('#14254a');
        else if (s.type === 'cavalry') this.tmpColor.set('#28559e');
        else if (s.type === 'artillery') this.tmpColor.set('#1a2c54');
        else this.tmpColor.set('#1f4587');
      } else {
        if (s.type === 'general') this.tmpColor.set('#1f3b28');
        else if (s.type === 'cavalry') this.tmpColor.set('#962f26');
        else if (s.type === 'artillery') this.tmpColor.set('#324536');
        else this.tmpColor.set(s.regimentId % 2 === 0 ? '#dfdacf' : '#2b5c37');
      }
      this.coatMesh.setColorAt(i, this.tmpColor);
      this.leftArmMesh.setColorAt(i, this.tmpColor);
      this.rightArmMesh.setColorAt(i, this.tmpColor);

      this.tmpColor.set(
        s.type === 'general' ? '#f5cc5a' : s.type === 'cavalry' ? '#e0b34a' : '#1b1d24'
      );
      this.shakoMesh.setColorAt(i, this.tmpColor);

      this.tmpColor.set(
        s.type === 'general'
          ? '#ffffff'
          : s.faction === 'french'
            ? s.type === 'artillery'
              ? '#e6b84c'
              : '#d9382e'
            : '#f0c65a'
      );
      this.plumeMesh.setColorAt(i, this.tmpColor);

      if (s.horseIndex >= 0) {
        if (s.type === 'general' && s.slotIndex === 0) {
          // Napoleon's iconic white Arabian charger Marengo!
          this.tmpColor.set('#f0ece4');
        } else {
          const coatPalette = ['#6e4427', '#4a2e1b', '#8c5d37', '#2c221b', '#c7bfb2'];
          this.tmpColor.set(coatPalette[s.horseIndex % coatPalette.length]);
        }
        this.horseBodyMesh.setColorAt(s.horseIndex, this.tmpColor);
        this.horseNeckMesh.setColorAt(s.horseIndex, this.tmpColor);
        this.horseHeadMesh.setColorAt(s.horseIndex, this.tmpColor);
        this.horseLegFrontMesh.setColorAt(s.horseIndex, this.tmpColor);
        this.horseLegBackMesh.setColorAt(s.horseIndex, this.tmpColor);
      }
    }

    for (const m of [
      this.coatMesh,
      this.leftArmMesh,
      this.rightArmMesh,
      this.shakoMesh,
      this.plumeMesh,
      this.horseBodyMesh,
      this.horseNeckMesh,
      this.horseHeadMesh,
      this.horseLegFrontMesh,
      this.horseLegBackMesh,
    ]) {
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    this.group.add(
      this.coatMesh,
      this.beltMesh,
      this.packMesh,
      this.faceMesh,
      this.shakoMesh,
      this.plumeMesh,
      this.leftLegMesh,
      this.rightLegMesh,
      this.leftArmMesh,
      this.rightArmMesh,
      this.musketWoodMesh,
      this.bayonetSteelMesh,
      this.muzzleFlashMesh,
      this.horseBodyMesh,
      this.horseNeckMesh,
      this.horseHeadMesh,
      this.horseTailMesh,
      this.horseLegFrontMesh,
      this.horseLegBackMesh,
      this.cannonBarrelMesh,
      this.cannonCarriageMesh,
      this.cannonWheelMesh
    );
  }

  public enterDeploymentPhase(config?: BattleConfig): void {
    this.spawnArmies(config);
    this.deploymentPhase = true;
    this.battleActive = false;
    this.deployLineMesh.visible = true;
    this.selectAllPlayerRegiments();
  }

  public launchBattleFromDeployment(): void {
    this.deploymentPhase = false;
    this.battleActive = true;
    this.deployLineMesh.visible = false;
    this.aiDecisionTimer = 0.6;
    this.sound.playOrderCue(true);
  }

  // ─── PLAYER SELECTION, DRAG FACING, FORMATIONS, SHOT TYPES, RALLY ───

  public clearSelection(): void {
    for (const r of this.regiments) {
      r.selected = false;
      r.selectionRing.visible = false;
      r.orderLine.visible = false;
      if (r.firingArc) r.firingArc.visible = false;
    }
  }

  public selectAllPlayerRegiments(): void {
    for (const r of this.regiments) {
      if (r.faction === this.playerFaction && r.aliveCount > 0 && !r.routing && !r.inReserve) {
        r.selected = true;
        r.selectionRing.visible = true;
        this.updateFiringArcVisual(r);
      }
    }
    this.refreshOrderLines();
  }

  public selectRegimentById(id: number, additive = false): Regiment | null {
    if (!additive) this.clearSelection();
    const reg = this.regiments.find(
      (r) => r.id === id && r.faction === this.playerFaction && r.aliveCount > 0 && !r.routing && !r.inReserve
    );
    if (reg) {
      reg.selected = additive ? !reg.selected : true;
      reg.selectionRing.visible = reg.selected;
      this.updateFiringArcVisual(reg);
      this.refreshOrderLines();
      return reg;
    }
    return null;
  }

  public selectAtScreenAndWorld(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.PerspectiveCamera,
    worldPt: THREE.Vector3 | null,
    additive: boolean
  ): boolean {
    let best: Regiment | null = null;
    let bestScore = Infinity;

    for (const r of this.regiments) {
      if (r.faction !== this.playerFaction || r.aliveCount === 0 || r.routing) continue;

      // Fast sampled screen-space soldier check (handles 135-man battalions smoothly!)
      let minPx = Infinity;
      const step = Math.max(1, Math.floor(r.soldiers.length / 22));
      for (let i = 0; i < r.soldiers.length; i += step) {
        const s = r.soldiers[i];
        if (!s.alive) continue;
        this.tmpProj.set(s.pos.x, s.pos.y + 1.2, s.pos.z).project(camera);
        if (this.tmpProj.z > 1) continue;
        const px = rect.left + (this.tmpProj.x + 1) * 0.5 * rect.width;
        const py = rect.top + (1 - this.tmpProj.y) * 0.5 * rect.height;
        const d = Math.hypot(px - clientX, py - clientY);
        if (d < minPx) minPx = d;
      }

      this.tmpProj.set(r.center.x, r.center.y + 7.5, r.center.z).project(camera);
      if (this.tmpProj.z <= 1) {
        const px = rect.left + (this.tmpProj.x + 1) * 0.5 * rect.width;
        const py = rect.top + (1 - this.tmpProj.y) * 0.5 * rect.height;
        const dFlag = Math.hypot(px - clientX, py - clientY);
        if (dFlag < minPx) minPx = dFlag;
      }

      if (minPx < 42 && minPx < bestScore) {
        bestScore = minPx;
        best = r;
      } else if (worldPt) {
        const wd = Math.hypot(r.center.x - worldPt.x, r.center.z - worldPt.z);
        if (wd < 32 && wd * 1.4 < bestScore) {
          bestScore = wd * 1.4;
          best = r;
        }
      }
    }

    if (!additive) this.clearSelection();
    if (best) {
      best.selected = true;
      best.selectionRing.visible = true;
      this.updateFiringArcVisual(best);
      this.refreshOrderLines();
      return true;
    }
    return false;
  }

  public selectInScreenBox(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    camera: THREE.PerspectiveCamera,
    additive: boolean
  ): void {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    if (!additive) this.clearSelection();

    for (const r of this.regiments) {
      if (r.faction !== this.playerFaction || r.aliveCount === 0 || r.routing) continue;
      this.tmpProj.copy(r.center).project(camera);
      if (this.tmpProj.z > 1) continue;
      const sx = (this.tmpProj.x + 1) * 0.5;
      const sy = (1 - this.tmpProj.y) * 0.5;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
        r.selected = true;
        r.selectionRing.visible = true;
        this.updateFiringArcVisual(r);
      }
    }
    this.refreshOrderLines();
  }

  public setFormationForSelected(formation: FormationType): void {
    const selected = this.regiments.filter(
      (r) =>
        r.faction === this.playerFaction &&
        r.selected &&
        r.aliveCount > 0 &&
        !r.routing &&
        !r.inReserve &&
        r.type !== 'artillery'
    );
    if (selected.length === 0) return;

    for (const r of selected) {
      if ((r.type === 'cavalry' || r.type === 'general') && (formation === 'square' || formation === 'skirmish')) continue;
      this.dispatchOrderWithCourier(r, () => {
        r.formation = formation;
        this.applyFormationSlots(r);
        if (this.deploymentPhase) this.snapSoldiersToFormation(r);
      });
    }
    if (this.deploymentPhase) this.syncInstancedMeshes();
    this.sound.playOrderCue(false);
  }

  /**
   * Optional Commander Realism mode: orders to distant brigades (>125m from General)
   * travel via a visible galloping Aide-de-Camp courier!
   */
  private dispatchOrderWithCourier(reg: Regiment, execute: () => void): void {
    if (!this.courierRealism || this.deploymentPhase) {
      execute();
      return;
    }
    const general = this.regiments.find(
      (g) => g.faction === this.playerFaction && g.type === 'general' && g.aliveCount > 0 && !g.routing
    );
    if (!general || general.center.distanceTo(reg.center) <= 125) {
      execute();
      return;
    }

    const rider = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.5, 0),
      new THREE.MeshBasicMaterial({ color: '#ffe066' })
    );
    rider.position.set(general.center.x, general.center.y + 3, general.center.z);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      rider.position.clone(),
      reg.center.clone().add(new THREE.Vector3(0, 3, 0)),
    ]);
    const line = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.7 })
    );
    this.group.add(rider, line);
    this.couriers.push({
      from: general.center.clone(),
      pos: rider.position.clone(),
      targetRegId: reg.id,
      mesh: rider,
      line,
      execute,
    });
    this.onCallout?.('COURIER DISPATCHED', general.center, '#ffe066');
  }

  public toggleArtilleryShotForSelected(): void {
    const batteries = this.regiments.filter(
      (r) =>
        r.faction === this.playerFaction &&
        r.selected &&
        r.aliveCount > 0 &&
        !r.routing &&
        r.type === 'artillery'
    );
    if (batteries.length === 0) return;

    for (const b of batteries) {
      b.shotType = b.shotType === 'round' ? 'canister' : 'round';
      this.updateFiringArcVisual(b);
      this.onCallout?.(
        b.shotType === 'canister' ? 'CANISTER LOADED!' : 'ROUND SHOT!',
        b.center,
        b.shotType === 'canister' ? '#ff6b57' : '#f3d27d'
      );
    }
    this.sound.playOrderCue(false);
  }

  public triggerGeneralRally(faction: Faction = this.playerFaction): boolean {
    const cd = faction === 'french' ? this.rallyCooldownFrench : this.rallyCooldownCoalition;
    if (cd > 0) return false;
    const general = this.regiments.find(
      (r) => r.faction === faction && r.type === 'general' && r.aliveCount > 0 && !r.routing
    );
    if (!general) return false;

    if (faction === 'french') this.rallyCooldownFrench = 22;
    else this.rallyCooldownCoalition = 24;

    let ralliedCount = 0;
    for (const r of this.regiments) {
      if (r.faction !== faction || r.aliveCount === 0 || r.shattered) continue;
      if (r.center.distanceTo(general.center) <= 155) {
        r.morale = Math.min(115, r.morale + 42);
        r.stamina = Math.min(100, r.stamina + 20);
        if (r.routing && r.morale > 25) {
          r.routing = false;
          r.order = 'hold';
          ralliedCount++;
          this.onCallout?.('RALLIED!', r.center, '#7ef5e8');
        }
      }
    }

    this.onCallout?.(
      ralliedCount > 0 ? 'VIVE L’EMPEREUR! RALLIED!' : 'HOLD THE LINE!',
      general.center,
      '#f5d47a'
    );
    if (faction === this.playerFaction) this.sound.playRallyBugle();
    return true;
  }

  public buildArtilleryBarrierForSelected(): void {
    const batteries = this.regiments.filter(
      (r) =>
        r.faction === this.playerFaction &&
        r.selected &&
        r.aliveCount > 0 &&
        !r.routing &&
        r.type === 'artillery'
    );
    if (batteries.length === 0) return;

    for (const b of batteries) {
      this.deployBarrier(b);
      b.order = 'hold';
      b.moveTarget.copy(b.center);
    }
    this.refreshOrderLines();
    this.sound.playOrderCue(false);
  }

  /**
   * Builds a terrain-conforming curved Napoleonic artillery earthwork lunette:
   * 18 sculpted earthen mounds + gabion baskets + sharpened timber stakes,
   * each individually sampled & tilted to hug the exact hillside slope!
   */
  private deployBarrier(reg: Regiment): void {
    if (reg.barrierGroup) {
      this.group.remove(reg.barrierGroup);
      reg.barrierGroup = null;
    }

    const grp = new THREE.Group();
    const cosY = Math.cos(reg.facingYaw);
    const sinY = Math.sin(reg.facingYaw);

    const moundGeo = new THREE.DodecahedronGeometry(2.4, 1);
    const gabionGeo = new THREE.CylinderGeometry(0.68, 0.74, 1.65, 7);
    const stakeGeo = new THREE.ConeGeometry(0.15, 2.7, 5);

    const segments = 19;
    for (let i = 0; i < segments; i++) {
      const u = i / (segments - 1) - 0.5; // -0.5 .. +0.5
      // Curved lunette redoubt wrapping slightly around the battery's flanks
      const localX = u * 54;
      const wingCurve = u * u * 18;
      const localZ = 5.4 - wingCurve;

      const wx = reg.center.x + localX * cosY + localZ * sinY;
      const wz = reg.center.z - localX * sinY + localZ * cosY;
      const wy = this.terrain.getHeightAt(wx, wz);

      // Align each earthen segment to the exact terrain normal so nothing floats!
      this.terrain.getNormalAt(wx, wz, this.tmpNormal);
      this.tmpQuat.setFromUnitVectors(this.tmpUp, this.tmpNormal);
      this.tmpYawQuat.setFromAxisAngle(this.tmpUp, reg.facingYaw - u * 0.45);
      this.tmpQuat.multiply(this.tmpYawQuat);

      const segNode = new THREE.Group();
      segNode.position.set(wx, wy, wz);
      segNode.quaternion.copy(this.tmpQuat);

      // Organic sculpted earthen parapet mound (embedded deep into slope so zero gap!)
      const mound = new THREE.Mesh(moundGeo, this.barrierEarthMat);
      mound.scale.set(1.55, 0.68 + (i % 2) * 0.08, 1.05);
      mound.position.y = 0.25;
      mound.castShadow = true;
      mound.receiveShadow = true;
      segNode.add(mound);

      // Leave shallow embrasure gaps every 3rd segment for the 6 cannon barrels to peek through!
      if (i % 3 !== 1) {
        const gabion = new THREE.Mesh(gabionGeo, this.barrierWoodMat);
        gabion.position.set(0, 1.15, -0.2);
        gabion.castShadow = true;
        segNode.add(gabion);
      }

      // Twin angled wooden abatis stakes jutting out in front of the earthwork
      for (const sx of [-0.75, 0.75]) {
        const stake = new THREE.Mesh(stakeGeo, this.barrierWoodMat);
        stake.position.set(sx, 0.95, 1.85);
        stake.rotation.set(0.88 + (i % 3) * 0.06, 0, sx * 0.15);
        stake.castShadow = true;
        segNode.add(stake);
      }

      grp.add(segNode);
    }

    reg.barrierGroup = grp;
    reg.entrenched = true;
    this.group.add(grp);
  }

  private clearBarrier(reg: Regiment): void {
    if (reg.barrierGroup) {
      this.group.remove(reg.barrierGroup);
      reg.barrierGroup = null;
    }
    reg.entrenched = false;
  }

  // ─── RIGHT-CLICK DRAG FACING & LINE PREVIEW ───

  public updateDragOrderPreview(startWorld: THREE.Vector3 | null, endWorld: THREE.Vector3 | null): void {
    if (!startWorld || !endWorld) {
      this.dragPreviewGroup.visible = false;
      return;
    }
    const dx = endWorld.x - startWorld.x;
    const dz = endWorld.z - startWorld.z;
    const len = Math.hypot(dx, dz);
    if (len < 6) {
      this.dragPreviewGroup.visible = false;
      return;
    }

    const posAttr = this.dragPreviewLine.geometry.attributes.position as THREE.BufferAttribute;
    posAttr.setXYZ(0, startWorld.x, this.terrain.getHeightAt(startWorld.x, startWorld.z) + 1.5, startWorld.z);
    posAttr.setXYZ(1, endWorld.x, this.terrain.getHeightAt(endWorld.x, endWorld.z) + 1.5, endWorld.z);
    posAttr.needsUpdate = true;

    // Facing arrow perpendicular to the dragged line (pointing "forward" to the left of the drag vector)
    const midX = (startWorld.x + endWorld.x) * 0.5;
    const midZ = (startWorld.z + endWorld.z) * 0.5;
    const midY = this.terrain.getHeightAt(midX, midZ) + 2.2;
    const facingYaw = Math.atan2(dz, -dx);
    this.dragPreviewArrow.position.set(
      midX + Math.sin(facingYaw) * 8,
      midY,
      midZ + Math.cos(facingYaw) * 8
    );
    this.dragPreviewArrow.rotation.set(Math.PI * 0.5, 0, -facingYaw);
    this.dragPreviewGroup.visible = true;
  }

  public issueDragFormationOrder(startWorld: THREE.Vector3, endWorld: THREE.Vector3): void {
    this.dragPreviewGroup.visible = false;
    const selected = this.regiments.filter(
      (r) => r.faction === this.playerFaction && r.selected && r.aliveCount > 0 && !r.routing
    );
    if (selected.length === 0) return;

    const dx = endWorld.x - startWorld.x;
    const dz = endWorld.z - startWorld.z;
    const facingYaw = Math.atan2(dz, -dx);

    selected.forEach((r, idx) => {
      const t = selected.length === 1 ? 0.5 : idx / (selected.length - 1);
      let tx = THREE.MathUtils.clamp(THREE.MathUtils.lerp(startWorld.x, endWorld.x, t), -880, 880);
      let tz = THREE.MathUtils.clamp(THREE.MathUtils.lerp(startWorld.z, endWorld.z, t), -880, 880);

      if (this.deploymentPhase) {
        tz = this.clampToDeploymentZ(tz);
        r.center.set(tx, this.terrain.getHeightAt(tx, tz), tz);
        r.facingYaw = facingYaw;
        r.desiredFacingYaw = facingYaw;
        r.moveTarget.copy(r.center);
        r.order = 'hold';
        if (r.entrenched) this.deployBarrier(r);
        this.snapSoldiersToFormation(r);
      } else {
        if (r.type === 'artillery' && r.entrenched) this.clearBarrier(r);
        r.order = 'move';
        r.targetRegimentId = null;
        r.desiredFacingYaw = facingYaw;
        r.moveTarget.set(tx, this.terrain.getHeightAt(tx, tz), tz);
      }
    });

    if (this.deploymentPhase) this.syncInstancedMeshes();
    this.refreshOrderLines();
    this.sound.playOrderCue(false);
  }

  private clampToDeploymentZ(z: number): number {
    if (this.playerFaction === 'french') {
      return THREE.MathUtils.clamp(z, this.deploymentBoundaryZ + 14, 840);
    }
    return THREE.MathUtils.clamp(z, -840, -this.deploymentBoundaryZ - 14);
  }

  public issueRightClickOrder(
    worldPt: THREE.Vector3,
    clientX?: number,
    clientY?: number,
    rect?: DOMRect,
    camera?: THREE.PerspectiveCamera
  ): void {
    const selected = this.regiments.filter(
      (r) => r.faction === this.playerFaction && r.selected && r.aliveCount > 0 && !r.routing
    );
    if (selected.length === 0) return;

    if (this.deploymentPhase) {
      const tz = this.clampToDeploymentZ(worldPt.z);
      const cx = THREE.MathUtils.clamp(worldPt.x, -820, 820);
      const defaultYaw = this.playerFaction === 'french' ? Math.PI : 0;
      selected.forEach((r, idx) => {
        const offset = (idx - (selected.length - 1) * 0.5) * 58;
        const tx = THREE.MathUtils.clamp(cx + offset, -860, 860);
        r.center.set(tx, this.terrain.getHeightAt(tx, tz), tz);
        r.facingYaw = defaultYaw;
        r.desiredFacingYaw = defaultYaw;
        r.moveTarget.copy(r.center);
        r.order = 'hold';
        if (r.entrenched) this.deployBarrier(r);
        this.snapSoldiersToFormation(r);
      });
      this.syncInstancedMeshes();
      this.sound.playOrderCue(false);
      return;
    }

    // Check enemy regiment target
    let enemyTarget: Regiment | null = null;
    let bestScore = Infinity;

    for (const r of this.regiments) {
      if (r.faction === this.playerFaction || r.aliveCount === 0) continue;

      if (clientX !== undefined && clientY !== undefined && rect && camera) {
        for (const s of r.soldiers) {
          if (!s.alive) continue;
          this.tmpProj.set(s.pos.x, s.pos.y + 1.2, s.pos.z).project(camera);
          if (this.tmpProj.z > 1) continue;
          const px = rect.left + (this.tmpProj.x + 1) * 0.5 * rect.width;
          const py = rect.top + (1 - this.tmpProj.y) * 0.5 * rect.height;
          const d = Math.hypot(px - clientX, py - clientY);
          if (d < 36 && d < bestScore) {
            bestScore = d;
            enemyTarget = r;
          }
        }
      }

      const wd = Math.hypot(r.center.x - worldPt.x, r.center.z - worldPt.z);
      if (wd < 30 && wd * 1.4 < bestScore) {
        bestScore = wd * 1.4;
        enemyTarget = r;
      }
    }

    if (enemyTarget) {
      for (const r of selected) {
        const tgt = enemyTarget;
        this.dispatchOrderWithCourier(r, () => {
          r.order = r.type === 'cavalry' || r.type === 'general' ? 'charge' : 'attack';
          r.targetRegimentId = tgt.id;
          r.desiredFacingYaw = null;
          r.moveTarget.copy(tgt.center);
        });
      }
      this.refreshOrderLines();
      this.sound.playOrderCue(true);
      return;
    }

    const avgX = selected.reduce((a, r) => a + r.center.x, 0) / selected.length;
    const avgZ = selected.reduce((a, r) => a + r.center.z, 0) / selected.length;
    const marchYaw = Math.atan2(worldPt.x - avgX, worldPt.z - avgZ);
    const rightX = Math.cos(marchYaw);
    const rightZ = -Math.sin(marchYaw);

    selected.forEach((r, idx) => {
      const offset = (idx - (selected.length - 1) * 0.5) * 56;
      const tx = THREE.MathUtils.clamp(worldPt.x + rightX * offset, -880, 880);
      const tz = THREE.MathUtils.clamp(worldPt.z + rightZ * offset, -880, 880);
      this.dispatchOrderWithCourier(r, () => {
        if (r.type === 'artillery' && r.entrenched) this.clearBarrier(r);
        r.order = 'move';
        r.targetRegimentId = null;
        r.desiredFacingYaw = marchYaw;
        r.moveTarget.set(tx, this.terrain.getHeightAt(tx, tz), tz);
      });
    });
    this.refreshOrderLines();
    this.sound.playOrderCue(false);
  }

  public issueChargeOrder(): void {
    if (this.deploymentPhase) return;
    const selected = this.regiments.filter(
      (r) => r.faction === this.playerFaction && r.selected && r.aliveCount > 0 && !r.routing
    );
    if (selected.length === 0) return;
    for (const r of selected) {
      const nearest = this.findNearestEnemyRegiment(r);
      if (nearest) {
        if (r.type === 'artillery' && r.entrenched) this.clearBarrier(r);
        r.order = 'charge';
        r.targetRegimentId = nearest.id;
        r.desiredFacingYaw = null;
      }
    }
    this.refreshOrderLines();
    this.sound.playOrderCue(true);
  }

  public issueHoldOrder(): void {
    const selected = this.regiments.filter(
      (r) => r.faction === this.playerFaction && r.selected && r.aliveCount > 0 && !r.routing
    );
    if (selected.length === 0) return;
    for (const r of selected) {
      r.order = 'hold';
      r.targetRegimentId = null;
      r.moveTarget.copy(r.center);
    }
    this.refreshOrderLines();
    this.sound.playOrderCue(false);
  }

  public refreshOrderLines(): void {
    for (const r of this.regiments) {
      if (r.aliveCount === 0) {
        r.orderLine.visible = false;
        continue;
      }
      this.updateFiringArcVisual(r);
      if (r.selected && (r.order === 'move' || r.order === 'attack' || r.order === 'charge')) {
        const targetReg =
          r.targetRegimentId !== null
            ? this.regiments.find((o) => o.id === r.targetRegimentId && o.aliveCount > 0) ?? null
            : null;
        const dest = targetReg ? targetReg.center : r.moveTarget;
        const posAttr = r.orderLine.geometry.attributes.position as THREE.BufferAttribute;
        posAttr.setXYZ(0, r.center.x, r.center.y + 1.5, r.center.z);
        posAttr.setXYZ(1, dest.x, dest.y + 1.5, dest.z);
        posAttr.needsUpdate = true;
        (r.orderLine.material as THREE.LineBasicMaterial).color.set(
          targetReg ? '#ff594a' : '#7ef5e8'
        );
        r.orderLine.visible = true;
      } else {
        r.orderLine.visible = false;
      }
    }
  }

  // ─── SIMULATION LOOP ───

  public update(dt: number, cameraPos: THREE.Vector3, timeScale = 1.0): void {
    const simDt = dt * timeScale * this.basePacing;
    if (this.battleActive && !this.deploymentPhase && !this.winner && simDt > 0) {
      this.battleElapsed += simDt;
      if (this.rallyCooldownFrench > 0) this.rallyCooldownFrench = Math.max(0, this.rallyCooldownFrench - simDt);
      if (this.rallyCooldownCoalition > 0)
        this.rallyCooldownCoalition = Math.max(0, this.rallyCooldownCoalition - simDt);

      // Historical Mid-Battle Reinforcement Wave at 42s!
      if (!this.reinforcementsArrived && this.battleElapsed >= 42) {
        this.triggerReinforcementWave();
      }

      // Sample After-Action Battle Timeline every 5s
      this.timelineSampleTimer -= simDt;
      if (this.timelineSampleTimer <= 0) {
        this.timelineSampleTimer = 5;
        let fA = 0;
        let cA = 0;
        for (const r of this.regiments) {
          if (r.faction === 'french') fA += r.aliveCount;
          else cA += r.aliveCount;
        }
        this.timeline.push({ time: Math.round(this.battleElapsed), french: fA, coalition: cA });
      }

      this.updateCouriers(simDt);
      this.updateCaissons(simDt);

      this.aiDecisionTimer -= simDt;
      if (this.aiDecisionTimer <= 0) {
        this.updateAICommander();
        this.aiDecisionTimer = 2.6;
      }

      this.updateRegiments(simDt, cameraPos);
      this.updateFogOfWar(simDt);
      this.updateCannonballs(simDt, cameraPos);
      this.checkWinner();
    } else if ((this.battleActive || this.deploymentPhase) && !this.winner) {
      this.updateFogOfWar(0);
      this.refreshOrderLines();
    }

    if (simDt > 0 && !this.deploymentPhase) {
      this.updateStreaks(simDt);
      this.updateSmokes(simDt);
      this.syncInstancedMeshes();
    }
  }

  private triggerReinforcementWave(): void {
    this.reinforcementsArrived = true;
    const frenchLabel =
      this.battlefield === 'waterloo'
        ? "GROUCHY'S REINFORCEMENTS ARRIVE!"
        : this.battlefield === 'borodino'
          ? "PONIATOWSKI'S CORPS ARRIVES!"
          : "DAVOUT'S III CORPS ARRIVES!";
    const coalLabel =
      this.battlefield === 'waterloo'
        ? "BLÜCHER'S PRUSSIANS ARRIVE!"
        : this.battlefield === 'borodino'
          ? "TUCHKOV'S GRENADIERS ARRIVE!"
          : "BUXHOEVEDEN'S COLUMN ARRIVES!";

    for (const r of this.regiments) {
      if (!r.inReserve) continue;
      r.inReserve = false;
      r.flagGroup.visible = true;
      r.order = 'move';
      r.moveTarget.set(
        r.center.x > 0 ? 320 : -320,
        this.terrain.getHeightAt(r.center.x > 0 ? 320 : -320, r.faction === 'french' ? 140 : -140),
        r.faction === 'french' ? 140 : -140
      );
      if (r.type === 'infantry') {
        this.onCallout?.(
          r.faction === 'french' ? frenchLabel : coalLabel,
          r.center,
          r.faction === 'french' ? '#6ea8ff' : '#78cc86'
        );
      }
    }
    this.sound.playRallyBugle();
    this.sound.playCheer();
  }

  private updateCouriers(dt: number): void {
    for (let i = this.couriers.length - 1; i >= 0; i--) {
      const c = this.couriers[i];
      const reg = this.regiments.find((r) => r.id === c.targetRegId);
      if (!reg || reg.aliveCount === 0) {
        this.group.remove(c.mesh, c.line);
        this.couriers.splice(i, 1);
        continue;
      }
      const dx = reg.center.x - c.pos.x;
      const dz = reg.center.z - c.pos.z;
      const d = Math.hypot(dx, dz);
      const spd = 68;
      if (d <= 12) {
        c.execute();
        this.refreshOrderLines();
        this.group.remove(c.mesh, c.line);
        this.couriers.splice(i, 1);
      } else {
        c.pos.x += (dx / d) * spd * dt;
        c.pos.z += (dz / d) * spd * dt;
        c.pos.y = this.terrain.getHeightAt(c.pos.x, c.pos.z) + 3.2;
        c.mesh.position.copy(c.pos);
        c.mesh.rotation.y += dt * 6;
        const posAttr = c.line.geometry.attributes.position as THREE.BufferAttribute;
        posAttr.setXYZ(0, c.pos.x, c.pos.y, c.pos.z);
        posAttr.setXYZ(1, reg.center.x, reg.center.y + 3.2, reg.center.z);
        posAttr.needsUpdate = true;
      }
    }
  }

  private updateCaissons(_dt: number): void {
    for (const c of this.caissons) {
      if (!c.intact) continue;

      for (const r of this.regiments) {
        if (r.aliveCount === 0 || r.inReserve) continue;
        const d = r.center.distanceTo(c.pos);

        // Enemy cavalry captures / destroys supply caisson!
        if (r.faction !== c.faction && (r.type === 'cavalry' || r.type === 'general') && d < 26) {
          c.intact = false;
          c.mesh.visible = false;
          this.spawnSmoke(c.pos.clone().add(new THREE.Vector3(0, 2, 0)), 6.5, 4.0, '#3a342e');
          this.onCallout?.('CAISSON CAPTURED!', c.pos, '#f5d47a');
          this.sound.playExplosion(120);
          r.morale = Math.min(115, r.morale + 18);
          break;
        }

        // Friendly Infantry or Artillery within 88m resupplies ammo!
        if (r.faction === c.faction && d < 88 && r.ammo < r.maxAmmo) {
          r.ammo = r.maxAmmo;
          this.onCallout?.('RESUPPLIED!', r.center, '#7ef5e8');
        }
      }
    }
  }

  /**
   * Fog of War: Enemy regiments hidden behind ridges/forests/mist stay invisible until scouted!
   */
  private updateFogOfWar(dt: number): void {
    const friendly = this.regiments.filter(
      (r) => r.faction === this.playerFaction && r.aliveCount > 0 && !r.inReserve
    );
    const mistFactor = THREE.MathUtils.clamp(1 - this.battleElapsed / 90, 0, 1);

    for (const r of this.regiments) {
      if (r.inReserve || r.aliveCount === 0) {
        r.spotted = false;
        r.flagGroup.visible = false;
        continue;
      }
      if (r.faction === this.playerFaction || !this.fogOfWar) {
        r.spotted = true;
        r.flagGroup.visible = true;
        continue;
      }

      if (r.revealedTimer > 0) r.revealedTimer = Math.max(0, r.revealedTimer - dt);

      let isSeen = r.revealedTimer > 0;
      if (!isSeen) {
        const concealMult =
          (r.inForest ? 0.62 : 1.0) * (r.center.y < 10 ? 1 - mistFactor * 0.35 : 1.0);
        for (const f of friendly) {
          const baseVision =
            f.type === 'cavalry' || f.type === 'general' ? 430 : 285;
          const highBonus = f.center.y > 24 ? 140 : 0;
          if (f.center.distanceTo(r.center) <= (baseVision + highBonus) * concealMult) {
            isSeen = true;
            break;
          }
        }
      }

      r.spotted = isSeen;
      r.flagGroup.visible = isSeen;
      if (r.barrierGroup) r.barrierGroup.visible = isSeen;
      if (r.auraRing) r.auraRing.visible = isSeen;
    }
  }

  /**
   * Smarter AI Commander for whichever faction the player is NOT controlling:
   * - Holds Guard reserve for first 35s, then commits it to the Pratzen crest
   * - Switches Artillery to Canister Shot automatically when enemy cavalry gets close
   * - Targets enemy Squares or troops on the Frozen Pond with Round Shot!
   * - Forms Square when enemy cavalry approaches Infantry
   * - Uses its General's Rally ability when regiments begin routing
   */
  private updateAICommander(): void {
    const aiFaction: Faction = this.playerFaction === 'french' ? 'coalition' : 'french';
    const pratzen = this.cityZones[0];

    let routingFriendly = 0;
    for (const r of this.regiments) {
      if (r.faction === aiFaction && r.aliveCount > 0 && r.routing && !r.shattered) routingFriendly++;
    }
    if (routingFriendly >= 1) {
      this.triggerGeneralRally(aiFaction);
    }

    for (const r of this.regiments) {
      if (r.faction !== aiFaction || r.aliveCount === 0 || r.routing) continue;

      if (r.type === 'general') {
        // Position General safely behind center friendly infantry so his 130m aura covers the line
        const centerInf = this.regiments.find(
          (o) => o.faction === aiFaction && o.type === 'infantry' && o.aliveCount > 0 && !o.routing
        );
        if (centerInf) {
          const offsetZ = aiFaction === 'coalition' ? -45 : 45;
          r.order = 'move';
          r.moveTarget.set(
            centerInf.center.x,
            this.terrain.getHeightAt(centerInf.center.x, centerInf.center.z + offsetZ),
            THREE.MathUtils.clamp(centerInf.center.z + offsetZ, -850, 850)
          );
        }
        continue;
      }

      if (r.type === 'cavalry') {
        // Hunt unfortified artillery or flank engaged infantry
        const chosen =
          this.findNearestEnemyRegiment(r, 'artillery') ??
          this.findNearestEnemyRegiment(r, 'infantry') ??
          this.findNearestEnemyRegiment(r);
        if (chosen) {
          r.order = 'charge';
          r.targetRegimentId = chosen.id;
        }
      } else if (r.type === 'artillery') {
        if (!r.entrenched) this.deployBarrier(r);

        const nearestEnemy = this.findNearestEnemyRegiment(r);
        if (nearestEnemy && r.center.distanceTo(nearestEnemy.center) < 115) {
          r.shotType = 'canister';
          r.order = 'attack';
          r.targetRegimentId = nearestEnemy.id;
        } else {
          r.shotType = 'round';
          // Prioritize enemy regiments on the Frozen Pond or formed into Square!
          const pondTarget = this.regiments.find(
            (o) => o.faction !== aiFaction && o.aliveCount > 0 && o.onFrozenPond
          );
          const squareTarget = this.regiments.find(
            (o) => o.faction !== aiFaction && o.aliveCount > 0 && o.formation === 'square'
          );
          const chosen =
            pondTarget ??
            squareTarget ??
            this.findNearestEnemyRegiment(r, 'infantry') ??
            nearestEnemy;
          if (chosen) {
            r.order = 'attack';
            r.targetRegimentId = chosen.id;
          }
        }
      } else {
        // Hold elite reserve for first 35s unless attacked
        const isReserve = r.name.includes('Reserve') || r.name.includes('Old Guard');
        const nearestEnemy = this.findNearestEnemyRegiment(r);
        if (isReserve && this.battleElapsed < 35 && (!nearestEnemy || r.center.distanceTo(nearestEnemy.center) > 130)) {
          r.order = 'hold';
          continue;
        }

        // Form Square when cavalry charges within 58m!
        const nearestCav = this.findNearestEnemyRegiment(r, 'cavalry');
        if (nearestCav && r.center.distanceTo(nearestCav.center) < 58 && !r.inCity) {
          if (r.formation !== 'square') {
            r.formation = 'square';
            this.applyFormationSlots(r);
          }
        } else if (r.formation === 'square') {
          r.formation = 'line';
          this.applyFormationSlots(r);
        }

        // Center Guard regiment contests Pratzen City!
        const isCitySeizer =
          r.name.includes('Preobrazhensky') || r.name.includes('18th Line');
        if (
          isCitySeizer &&
          pratzen &&
          !r.inCity &&
          (!nearestEnemy || r.center.distanceTo(nearestEnemy.center) > 95)
        ) {
          r.order = 'move';
          r.targetRegimentId = null;
          r.moveTarget.copy(pratzen.center);
        } else if (nearestEnemy) {
          r.order = 'attack';
          r.targetRegimentId = nearestEnemy.id;
        }
      }
    }
  }

  private findNearestEnemyRegiment(from: Regiment, preferType?: UnitType): Regiment | null {
    let best: Regiment | null = null;
    let bestD = Infinity;
    for (const other of this.regiments) {
      if (other.faction === from.faction || other.aliveCount === 0 || other.inReserve) continue;
      if (preferType && other.type !== preferType) continue;
      const d = from.center.distanceTo(other.center);
      if (d < bestD) {
        bestD = d;
        best = other;
      }
    }
    return best;
  }

  private isNearFriendlyGeneral(reg: Regiment): boolean {
    for (const g of this.regiments) {
      if (g.faction === reg.faction && g.type === 'general' && g.aliveCount > 0 && !g.routing) {
        if (g.center.distanceTo(reg.center) <= 130) return true;
      }
    }
    return false;
  }

  private updateRegiments(dt: number, cameraPos: THREE.Vector3): void {
    for (const r of this.regiments) {
      if (r.recentCombatTimer > 0) r.recentCombatTimer = Math.max(0, r.recentCombatTimer - dt);
      if (r.aimingTimer > 0) r.aimingTimer = Math.max(0, r.aimingTimer - dt);

      if (r.aliveCount === 0 || r.inReserve) {
        r.flagGroup.visible = false;
        r.selectionRing.visible = false;
        r.orderLine.visible = false;
        if (r.auraRing) r.auraRing.visible = false;
        if (r.firingArc) r.firingArc.visible = false;
        continue;
      }

      // Skirmisher auto-evade when enemy cavalry charges close!
      if (r.formation === 'skirmish' && r.order !== 'charge' && !r.routing) {
        const threatCav = this.findNearestEnemyRegiment(r, 'cavalry');
        if (threatCav && r.center.distanceTo(threatCav.center) < 52) {
          const awayX = r.center.x - threatCav.center.x;
          const awayZ = r.center.z - threatCav.center.z;
          const len = Math.max(0.1, Math.hypot(awayX, awayZ));
          r.order = 'move';
          r.moveTarget.set(
            THREE.MathUtils.clamp(r.center.x + (awayX / len) * 65, -880, 880),
            0,
            THREE.MathUtils.clamp(r.center.z + (awayZ / len) * 65, -880, 880)
          );
        }
      }

      if (r.chargeCooldown > 0) r.chargeCooldown -= dt;

      // Update terrain environmental flags
      r.inCity = false;
      r.cityName = null;
      if (r.type === 'infantry') {
        for (const zone of this.cityZones) {
          if (Math.hypot(r.center.x - zone.center.x, r.center.z - zone.center.z) <= zone.radius) {
            r.inCity = true;
            r.cityName = zone.name;
            break;
          }
        }
      }

      r.inForest = false;
      for (const f of this.forestZones) {
        if (Math.hypot(r.center.x - f.center.x, r.center.z - f.center.z) <= f.radius) {
          r.inForest = true;
          break;
        }
      }

      r.inBrook = this.terrain.isInGoldbachBrook(r.center.x, r.center.z);
      r.onFrozenPond =
        this.terrain.isOnFrozenPond(r.center.x, r.center.z) && r.center.y < -4.2;

      const nearGeneral = this.isNearFriendlyGeneral(r);

      // ─── ROUTING / RALLYING BEHAVIOR ───
      if (r.routing) {
        r.order = 'rout';
        const fleeZ = r.faction === 'french' ? 920 : -920;
        const dz = fleeZ - r.center.z;
        const fleeSpd = r.speed * 1.2;
        r.center.z += Math.sign(dz) * Math.min(Math.abs(dz), fleeSpd * dt);
        r.facingYaw = r.faction === 'french' ? 0 : Math.PI;
        r.center.y = this.terrain.getHeightAt(r.center.x, r.center.z);
        r.flagGroup.position.copy(r.center);
        r.selectionRing.visible = false;
        r.orderLine.visible = false;
        if (r.auraRing) r.auraRing.position.set(r.center.x, r.center.y + 0.65, r.center.z);
        if (r.firingArc) r.firingArc.visible = false;

        // Check natural Rally if NOT shattered and out of immediate danger!
        if (!r.shattered && r.aliveCount > r.maxCount * 0.22) {
          const nearestThreat = this.findNearestEnemyRegiment(r);
          const safeDist = !nearestThreat || r.center.distanceTo(nearestThreat.center) > 95;
          if (safeDist) {
            r.morale += dt * (nearGeneral ? 8.5 : 4.2);
            if (r.morale >= 35) {
              r.routing = false;
              r.order = 'hold';
              this.onCallout?.('RALLIED!', r.center, '#7ef5e8');
              continue;
            }
          }
        }

        // Fled completely off the 2km battlefield
        if (Math.abs(r.center.z) > 900) {
          for (const s of r.soldiers) s.alive = false;
          r.aliveCount = 0;
          continue;
        }

        this.stepSoldiersToSlots(r, fleeSpd * 1.4, dt);
        continue;
      }

      // Passive morale recovery (boosted inside General's 130m Command Aura!)
      const maxMorale = r.type === 'general' ? 130 : 100;
      if (r.morale < maxMorale && r.aliveCount > r.maxCount * 0.25) {
        r.morale = Math.min(maxMorale, r.morale + dt * (nearGeneral ? 3.8 : 1.2));
      }

      let targetReg =
        r.targetRegimentId !== null
          ? this.regiments.find((o) => o.id === r.targetRegimentId && o.aliveCount > 0) ?? null
          : null;

      if ((r.order === 'attack' || r.order === 'charge') && !targetReg) {
        targetReg = this.findNearestEnemyRegiment(r);
        r.targetRegimentId = targetReg ? targetReg.id : null;
      }

      const autoEnemy = targetReg ?? this.findNearestEnemyRegiment(r);

      let wantsMove = false;
      let goalX = r.center.x;
      let goalZ = r.center.z;

      if (r.order === 'move') {
        const d = Math.hypot(r.moveTarget.x - r.center.x, r.moveTarget.z - r.center.z);
        if (d > 4.0) {
          wantsMove = true;
          goalX = r.moveTarget.x;
          goalZ = r.moveTarget.z;
        } else {
          r.order = 'hold';
          if (r.desiredFacingYaw !== null) {
            r.facingYaw = r.desiredFacingYaw;
          }
        }
      } else if (r.order === 'charge' && targetReg) {
        const d = Math.hypot(targetReg.center.x - r.center.x, targetReg.center.z - r.center.z);
        if (d > 9.5) {
          wantsMove = true;
          goalX = targetReg.center.x;
          goalZ = targetReg.center.z;
        }
      } else if (r.order === 'attack' && targetReg) {
        const d = Math.hypot(targetReg.center.x - r.center.x, targetReg.center.z - r.center.z);
        const baseR =
          r.type === 'artillery' && r.shotType === 'canister' ? 115 : r.range;
        const effRange = r.center.y > targetReg.center.y + 5 ? baseR * 1.2 : baseR;
        const stopDist = r.type === 'artillery' ? effRange * 0.86 : effRange * 0.8;
        if (d > stopDist && !r.entrenched) {
          wantsMove = true;
          goalX = targetReg.center.x;
          goalZ = targetReg.center.z;
        }
      }

      // Speed modifiers: Formation, Fatigue, Terrain (Forests, Goldbach Brook, Uphill slopes)
      const formSpeedMult =
        r.formation === 'column'
          ? 1.4
          : r.formation === 'skirmish'
            ? 1.15
            : r.formation === 'square'
              ? 0.35
              : 1.0;
      const fatigueSpeedMult = r.stamina < 25 ? 0.74 : r.stamina < 55 ? 0.88 : 1.0;
      const forestSpeedMult =
        r.inForest && (r.type === 'cavalry' || r.type === 'general')
          ? 0.55
          : r.inForest
            ? 0.85
            : 1.0;
      const brookSpeedMult = r.inBrook ? 0.6 : 1.0;

      if (wantsMove) {
        const dx = goalX - r.center.x;
        const dz = goalZ - r.center.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.1) {
          const dirX = dx / d;
          const dirZ = dz / d;
          const slope = this.terrain.getDirectionalSlope(r.center.x, r.center.z, dirX, dirZ);
          const slopeMult = slope > 0.08 ? 0.72 : slope < -0.08 ? 1.12 : 1.0;

          const chargeMult =
            r.order === 'charge'
              ? r.type === 'cavalry' || r.type === 'general'
                ? 1.45
                : 1.25
              : 1.0;
          const moveSpeed =
            r.speed *
            formSpeedMult *
            fatigueSpeedMult *
            forestSpeedMult *
            brookSpeedMult *
            slopeMult *
            chargeMult;

          const step = Math.min(d, moveSpeed * dt);
          r.center.x = THREE.MathUtils.clamp(r.center.x + dirX * step, -890, 890);
          r.center.z = THREE.MathUtils.clamp(r.center.z + dirZ * step, -890, 890);

          const turnSpeed = r.type === 'infantry' && r.formation === 'line' ? 1.4 : 4.2;
          r.facingYaw = lerpAngle(r.facingYaw, Math.atan2(dx, dz), Math.min(1, dt * turnSpeed));

          // Drain fatigue while charging or marching uphill
          const drain =
            (r.order === 'charge' ? 5.2 : 1.4) + (slope > 0.06 ? slope * 16 : 0);
          r.stamina = Math.max(0, r.stamina - drain * dt);

          // Ambient marching drums / galloping hooves near camera
          const camD = r.center.distanceTo(cameraPos);
          if (r.type === 'cavalry' && r.order === 'charge') {
            this.sound.playCavalryHooves(camD);
          } else if (r.type === 'infantry' && Math.random() < dt * 0.4) {
            this.sound.playMarchCadence(camD);
          }
        }
      } else {
        // Recover stamina while halted!
        r.stamina = Math.min(100, r.stamina + dt * 4.5);
        if (r.desiredFacingYaw !== null && r.order === 'hold' && (!autoEnemy || r.center.distanceTo(autoEnemy.center) > r.range * 1.15)) {
          r.facingYaw = lerpAngle(r.facingYaw, r.desiredFacingYaw, Math.min(1, dt * 2.5));
        } else if (autoEnemy && !r.entrenched) {
          const dx = autoEnemy.center.x - r.center.x;
          const dz = autoEnemy.center.z - r.center.z;
          const turnSpeed = r.type === 'infantry' && r.formation === 'line' ? 1.15 : 3.2;
          r.facingYaw = lerpAngle(r.facingYaw, Math.atan2(dx, dz), Math.min(1, dt * turnSpeed));
        }
      }

      r.center.y = this.terrain.getHeightAt(r.center.x, r.center.z);
      r.flagGroup.position.copy(r.center);
      // Fluttering cloth flag motion in winter wind
      const tNow = performance.now() * 0.004 + r.id;
      r.flagGroup.rotation.y = r.facingYaw + Math.sin(tNow) * 0.14;
      r.flagGroup.rotation.z = Math.cos(tNow * 1.4) * 0.04;
      r.selectionRing.position.set(r.center.x, r.center.y + 0.55, r.center.z);
      if (r.auraRing) r.auraRing.position.set(r.center.x, r.center.y + 0.65, r.center.z);
      this.updateFiringArcVisual(r);

      if (r.selected && (r.order === 'move' || r.order === 'attack' || r.order === 'charge')) {
        const dest = targetReg ? targetReg.center : r.moveTarget;
        const posAttr = r.orderLine.geometry.attributes.position as THREE.BufferAttribute;
        posAttr.setXYZ(0, r.center.x, r.center.y + 1.5, r.center.z);
        posAttr.setXYZ(1, dest.x, dest.y + 1.5, dest.z);
        posAttr.needsUpdate = true;
        (r.orderLine.material as THREE.LineBasicMaterial).color.set(
          targetReg ? '#ff594a' : '#7ef5e8'
        );
        r.orderLine.visible = true;
      } else {
        r.orderLine.visible = false;
      }

      for (const s of r.soldiers) {
        if (s.muzzleFlashTimer > 0) s.muzzleFlashTimer = Math.max(0, s.muzzleFlashTimer - dt);
      }
      this.stepSoldiersToSlots(r, r.speed * Math.max(1.25, formSpeedMult * 1.45), dt);

      // Combat firing & melee with High Ground + Skirmish range bonus & Limited Ammo
      r.fireCooldown -= dt;
      if (autoEnemy && autoEnemy.aliveCount > 0) {
        const dist = r.center.distanceTo(autoEnemy.center);
        const baseR =
          r.type === 'artillery' && r.shotType === 'canister'
            ? 115
            : r.formation === 'skirmish'
              ? r.range * 1.28
              : r.range;
        const effRange = r.center.y > autoEnemy.center.y + 5 ? baseR * 1.2 : baseR;

        if (
          (r.type === 'cavalry' || r.type === 'general') &&
          r.order === 'charge' &&
          r.chargeCooldown <= 0 &&
          dist <= 26
        ) {
          this.resolveCavalryChargeImpact(r, autoEnemy, cameraPos);
          r.chargeCooldown = 7.5;
          r.fireCooldown = 1.4;
        } else if (r.fireCooldown <= 0) {
          if (r.type === 'artillery' && dist <= effRange && dist > 18 && !wantsMove && r.ammo > 0) {
            r.ammo--;
            r.revealedTimer = 6.0;
            if (r.shotType === 'canister' && dist <= 125) {
              this.fireCanisterSalvo(r, autoEnemy, cameraPos);
              r.fireCooldown = 4.6 + Math.random() * 0.9;
            } else {
              this.fireArtillerySalvo(r, autoEnemy, cameraPos);
              r.fireCooldown = 6.4 + Math.random() * 1.4;
            }
          } else if (r.type === 'infantry' && dist <= effRange && dist > 16 && r.ammo > 0) {
            r.ammo--;
            r.revealedTimer = 5.5;
            this.fireMusketVolley(r, autoEnemy, cameraPos);
            r.fireCooldown = 4.2 + Math.random() * 0.9;
          } else if (dist <= 23) {
            this.resolveMeleeClash(r, autoEnemy, cameraPos);
            r.fireCooldown = r.type === 'cavalry' || r.type === 'general' ? 1.25 : 1.9;
          }
        }
      }
    }
  }

  private stepSoldiersToSlots(r: Regiment, maxSpd: number, dt: number): void {
    const cosY = Math.cos(r.facingYaw);
    const sinY = Math.sin(r.facingYaw);
    for (const s of r.soldiers) {
      if (!s.alive) {
        if (s.fallProgress < 1) s.fallProgress = Math.min(1, s.fallProgress + dt * 3.4);
        continue;
      }
      const tx = r.center.x + s.slotX * cosY + s.slotZ * sinY;
      const tz = r.center.z - s.slotX * sinY + s.slotZ * cosY;
      const dx = tx - s.pos.x;
      const dz = tz - s.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.15) {
        const step = Math.min(d, maxSpd * dt);
        s.pos.x += (dx / d) * step;
        s.pos.z += (dz / d) * step;
        s.animPhase += dt * (r.type === 'cavalry' || r.type === 'general' ? 14 : 9.5);
      }

      // Smoothly deflect individual soldiers around city cottages & church footprints
      for (let oi = 0; oi < this.obstacles.length; oi++) {
        const ob = this.obstacles[oi];
        const odx = s.pos.x - ob.x;
        const odz = s.pos.z - ob.z;
        const od2 = odx * odx + odz * odz;
        if (od2 < ob.radius * ob.radius && od2 > 0.01) {
          const od = Math.sqrt(od2);
          s.pos.x = ob.x + (odx / od) * ob.radius;
          s.pos.z = ob.z + (odz / od) * ob.radius;
        }
      }

      s.pos.y = this.terrain.getHeightAt(s.pos.x, s.pos.z);
      s.yaw = lerpAngle(s.yaw, r.facingYaw + s.slotYawOffset, Math.min(1, dt * 8));
    }
  }

  private fireMusketVolley(attacker: Regiment, target: Regiment, cameraPos: THREE.Vector3): void {
    const livingShooters = attacker.soldiers.filter((s) => s.alive);
    const livingTargets = target.soldiers.filter((s) => s.alive);
    if (livingShooters.length === 0 || livingTargets.length === 0) return;

    attacker.recentCombatTimer = 2.0;
    attacker.aimingTimer = 3.2; // Keep muskets leveled horizontally in firing stance!
    target.recentCombatTimer = 2.0;

    // Trigger bright per-soldier flintlock muzzle flashes across the firing line!
    for (const sh of livingShooters) {
      if (Math.random() < 0.72) {
        sh.muzzleFlashTimer = 0.14 + Math.random() * 0.1;
      }
    }

    const smokeCount = Math.min(14, Math.ceil(livingShooters.length / 5));
    for (let i = 0; i < smokeCount; i++) {
      const sh = livingShooters[Math.floor(Math.random() * livingShooters.length)];
      this.spawnSmoke(
        new THREE.Vector3(sh.pos.x, sh.pos.y + 1.6, sh.pos.z),
        2.8 + Math.random() * 1.8,
        5.2,
        '#eef0ee'
      );
    }

    const heightBonus = attacker.center.y > target.center.y + 5 ? 1.35 : 1.0;
    const cityAtkBonus = attacker.inCity ? 1.2 : 1.0;
    const formFireMult =
      attacker.formation === 'column'
        ? 0.55
        : attacker.formation === 'skirmish'
          ? 0.78
          : attacker.formation === 'square'
            ? target.type === 'cavalry'
              ? 1.9
              : 0.72
            : 1.0;

    const targetDefense =
      (target.inCity ? 0.5 : 1.0) *
      (target.formation === 'skirmish' ? 0.5 : 1.0) *
      (target.inForest && target.type === 'infantry' ? 0.6 : 1.0) *
      (target.entrenched ? 0.45 : 1.0);

    const hitChance = 0.11 * heightBonus * cityAtkBonus * formFireMult;
    let streaksSpawned = 0;

    for (const sh of livingShooters) {
      const victim = livingTargets[Math.floor(Math.random() * livingTargets.length)];
      if (streaksSpawned < 10 && Math.random() < 0.28) {
        this.spawnMusketStreak(
          new THREE.Vector3(sh.pos.x, sh.pos.y + 1.5, sh.pos.z),
          new THREE.Vector3(
            victim.pos.x + (Math.random() - 0.5) * 3,
            victim.pos.y + 1.3,
            victim.pos.z + (Math.random() - 0.5) * 3
          )
        );
        streaksSpawned++;
      }
      if (Math.random() < hitChance && victim.alive) {
        this.damageSoldier(victim, target, 24 * targetDefense, attacker, 'musket');
      }
    }

    this.sound.playMusketVolley(attacker.center.distanceTo(cameraPos), livingShooters.length);
  }

  private fireCanisterSalvo(battery: Regiment, target: Regiment, cameraPos: THREE.Vector3): void {
    const guns = battery.soldiers.filter((s) => s.alive && s.cannonIndex >= 0);
    const livingTargets = target.soldiers.filter((s) => s.alive);
    if (guns.length === 0 || livingTargets.length === 0) return;

    battery.recentCombatTimer = 2.5;
    target.recentCombatTimer = 2.5;

    for (const gun of guns) {
      const start = new THREE.Vector3(gun.pos.x, gun.pos.y + 1.5, gun.pos.z);
      this.spawnSmoke(start, 4.8, 2.5, '#f0f0ea');

      // Spray 4 visible grapeshot streaks per cannon!
      for (let k = 0; k < 4; k++) {
        const victim = livingTargets[Math.floor(Math.random() * livingTargets.length)];
        if (!victim) continue;
        this.spawnMusketStreak(
          start,
          new THREE.Vector3(
            victim.pos.x + (Math.random() - 0.5) * 5,
            victim.pos.y + 1.2,
            victim.pos.z + (Math.random() - 0.5) * 5
          ),
          '#ffaa44'
        );
      }
    }

    const hits = Math.min(livingTargets.length, Math.ceil(guns.length * 2.2));
    const def = (target.inCity ? 0.55 : 1.0) * (target.inForest ? 0.7 : 1.0);
    for (let i = 0; i < hits; i++) {
      const victim = livingTargets[Math.floor(Math.random() * livingTargets.length)];
      if (victim && victim.alive) {
        this.damageSoldier(victim, target, 95 * def, battery, 'artillery');
      }
    }

    this.dropMorale(target, 26);
    this.onCallout?.('CANISTER!', target.center, '#ff734a');
    this.sound.playCanisterBlast(battery.center.distanceTo(cameraPos));
  }

  private fireArtillerySalvo(battery: Regiment, target: Regiment, cameraPos: THREE.Vector3): void {
    const guns = battery.soldiers.filter((s) => s.alive && s.cannonIndex >= 0);
    if (guns.length === 0) return;

    battery.recentCombatTimer = 2.0;

    for (const gun of guns) {
      const start = new THREE.Vector3(gun.pos.x, gun.pos.y + 1.6, gun.pos.z);
      const aim = new THREE.Vector3(
        target.center.x + (Math.random() - 0.5) * 20,
        target.center.y + 0.5,
        target.center.z + (Math.random() - 0.5) * 20
      );

      const flightTime = THREE.MathUtils.clamp(start.distanceTo(aim) / 98, 0.8, 3.2);
      const vx = (aim.x - start.x) / flightTime;
      const vz = (aim.z - start.z) / flightTime;
      const vy = (aim.y - start.y + 0.5 * 30 * flightTime * flightTime) / flightTime;

      const mesh = new THREE.Mesh(this.cannonballGeo, this.cannonballMat);
      mesh.position.copy(start);
      this.group.add(mesh);

      this.cannonballs.push({
        faction: battery.faction,
        pos: start,
        vel: new THREE.Vector3(vx, vy, vz),
        mesh,
        life: flightTime + 0.5,
      });

      this.spawnSmoke(start, 4.2, 2.8, '#e8e8e2');
    }

    this.sound.playCannonBoom(battery.center.distanceTo(cameraPos));
  }

  private resolveCavalryChargeImpact(
    cav: Regiment,
    target: Regiment,
    cameraPos: THREE.Vector3
  ): void {
    const livingTargets = target.soldiers.filter((s) => s.alive);
    if (livingTargets.length === 0) return;

    cav.recentCombatTimer = 2.5;
    target.recentCombatTimer = 2.5;
    cav.stamina = Math.max(0, cav.stamina - 16);

    const atkDir = new THREE.Vector2(
      target.center.x - cav.center.x,
      target.center.z - cav.center.z
    ).normalize();
    const tgtFwd = new THREE.Vector2(Math.sin(target.facingYaw), Math.cos(target.facingYaw));
    const isFlankOrRear = atkDir.dot(tgtFwd) >= -0.55;
    const downhillBonus = cav.center.y > target.center.y + 4 ? 1.3 : 1.0;
    const forestPenalty = cav.inForest ? 0.55 : 1.0;
    const fatigueFactor = cav.stamina < 25 ? 0.72 : 1.0;

    if (target.type === 'infantry' && target.formation === 'square') {
      const livingCav = cav.soldiers.filter((s) => s.alive);
      const cavLosses = Math.min(livingCav.length, Math.ceil(target.aliveCount * 0.16));
      for (let i = 0; i < cavLosses; i++) {
        this.damageSoldier(livingCav[i], cav, 145);
      }
      this.dropMorale(cav, 38);
      this.onCallout?.('REPULSED BY SQUARE!', cav.center, '#ff9d5c');
      this.spawnSmoke(cav.center.clone().add(new THREE.Vector3(0, 1.5, 0)), 3.8, 1.8, '#eef0ee');
      this.sound.playMusketVolley(cav.center.distanceTo(cameraPos), 12);
      return;
    }

    let impactKills = 0;
    let moraleShock = 0;

    if (target.type === 'artillery') {
      const barrierFactor = target.entrenched && !isFlankOrRear ? 0.65 : 1.0;
      if (isFlankOrRear && target.entrenched) this.clearBarrier(target);
      impactKills = Math.ceil(cav.aliveCount * 0.65 * barrierFactor * downhillBonus * fatigueFactor);
      moraleShock = 74 * barrierFactor;
      this.onCallout?.('GUNS OVERRUN!', target.center, '#f5d47a');
    } else if (target.type === 'infantry') {
      if (isFlankOrRear) {
        impactKills = Math.ceil(cav.aliveCount * 0.58 * downhillBonus * forestPenalty * fatigueFactor);
        moraleShock = target.inCity ? 38 : 68;
        this.onCallout?.('FLANKED!', target.center, '#ff6b57');
      } else {
        impactKills = Math.ceil(cav.aliveCount * 0.36 * downhillBonus * forestPenalty * fatigueFactor);
        moraleShock = target.inCity ? 24 : 44;
      }
    } else {
      impactKills = Math.ceil(cav.aliveCount * 0.3 * downhillBonus * forestPenalty * fatigueFactor);
      moraleShock = 28;
    }

    for (let i = 0; i < impactKills; i++) {
      const victim = livingTargets[Math.floor(Math.random() * livingTargets.length)];
      if (victim && victim.alive) {
        this.damageSoldier(victim, target, 145, cav, 'cavalry');
      }
    }

    this.dropMorale(target, moraleShock);

    const mid = cav.center.clone().lerp(target.center, 0.5).add(new THREE.Vector3(0, 1.5, 0));
    this.spawnSmoke(mid, 4.4, 1.8, '#d4cab4');
    this.sound.playExplosion(mid.distanceTo(cameraPos));
  }

  private resolveMeleeClash(attacker: Regiment, target: Regiment, cameraPos: THREE.Vector3): void {
    const livingTargets = target.soldiers.filter((s) => s.alive);
    if (livingTargets.length === 0) return;

    attacker.recentCombatTimer = 2.0;
    target.recentCombatTimer = 2.0;
    attacker.stamina = Math.max(0, attacker.stamina - 4.5);

    const downhillBonus = attacker.center.y > target.center.y + 4 ? 1.25 : 1.0;
    const fatigueFactor = attacker.stamina < 25 ? 0.78 : 1.0;
    const atkDir = new THREE.Vector2(
      target.center.x - attacker.center.x,
      target.center.z - attacker.center.z
    ).normalize();
    const tgtFwd = new THREE.Vector2(Math.sin(target.facingYaw), Math.cos(target.facingYaw));
    const isFlankOrRear = atkDir.dot(tgtFwd) >= -0.5;

    let shockMult = 1.0;
    if (attacker.type === 'artillery') {
      shockMult = 0.22;
    } else if (attacker.type === 'cavalry' || attacker.type === 'general') {
      if (target.formation === 'square') shockMult = 0.28;
      else if (target.type === 'artillery')
        shockMult = target.entrenched && !isFlankOrRear ? 2.2 : 3.8;
      else if (isFlankOrRear) shockMult = 3.2;
      else if (target.inCity || attacker.inForest) shockMult = 0.65;
      else shockMult = 2.3;
    } else if (attacker.type === 'infantry') {
      if (attacker.formation === 'square' && target.type === 'cavalry') shockMult = 2.2;
      else if (attacker.formation === 'column') shockMult = 1.4;
    }

    const targetDefense = target.inCity ? 0.6 : 1.0;
    const strikes = Math.max(1, Math.ceil(attacker.aliveCount * 0.2 * shockMult));

    for (let i = 0; i < strikes; i++) {
      const victim = livingTargets[Math.floor(Math.random() * livingTargets.length)];
      if (victim && victim.alive) {
        this.damageSoldier(
          victim,
          target,
          34 * shockMult * downhillBonus * fatigueFactor * targetDefense,
          attacker,
          attacker.type === 'cavalry' || attacker.type === 'general' ? 'cavalry' : 'musket'
        );
      }
    }

    if ((attacker.type === 'cavalry' || attacker.type === 'general') && target.formation !== 'square') {
      this.dropMorale(target, isFlankOrRear || target.type === 'artillery' ? 28 : 14);
    }

    this.spawnSmoke(
      attacker.center.clone().lerp(target.center, 0.5).add(new THREE.Vector3(0, 1.2, 0)),
      2.6,
      1.2,
      '#c8bfa8'
    );
    this.sound.playMeleeClash(attacker.center.distanceTo(cameraPos));
  }

  private dropMorale(reg: Regiment, amount: number): void {
    if (reg.aliveCount === 0) return;
    // General aura reduces morale shock by 30%
    const auraResist = this.isNearFriendlyGeneral(reg) ? 0.7 : 1.0;
    reg.morale -= amount * auraResist;

    if (reg.routing) {
      // Striking a routing regiment shatters it permanently!
      if (reg.morale < -20 || reg.aliveCount < reg.maxCount * 0.2) {
        if (!reg.shattered) {
          reg.shattered = true;
          this.onCallout?.('SHATTERED!', reg.center, '#ff4d42');
        }
      }
      return;
    }

    if (reg.morale <= 0) {
      reg.morale = 0;
      reg.routing = true;
      reg.order = 'rout';
      reg.selected = false;
      reg.selectionRing.visible = false;
      reg.orderLine.visible = false;
      if (reg.firingArc) reg.firingArc.visible = false;
      if (reg.entrenched) this.clearBarrier(reg);
      if (reg.aliveCount < reg.maxCount * 0.22) {
        reg.shattered = true;
        this.onCallout?.('SHATTERED!', reg.center, '#ff4d42');
      } else {
        this.onCallout?.('ROUTING!', reg.center, '#ffd078');
      }
      if (reg.faction !== this.playerFaction) {
        this.sound.playCheer();
      }
    }
  }

  private addGroundCrater(pos: THREE.Vector3, onIce: boolean): void {
    if (onIce) {
      const idx = this.iceHoleCount % this.maxIceHoles;
      this.iceHoleCount++;
      this.dummy.position.set(pos.x, pos.y + 0.05, pos.z);
      this.dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      this.dummy.scale.set(0.85 + Math.random() * 0.45, 1, 0.85 + Math.random() * 0.45);
      this.dummy.updateMatrix();
      this.iceHoleMesh.setMatrixAt(idx, this.dummy.matrix);
      this.iceHoleMesh.instanceMatrix.needsUpdate = true;
    } else {
      const idx = this.craterCount % this.maxCraters;
      this.craterCount++;
      this.dummy.position.set(pos.x, pos.y + 0.05, pos.z);
      this.dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      this.dummy.scale.set(0.8 + Math.random() * 0.5, 1, 0.8 + Math.random() * 0.5);
      this.dummy.updateMatrix();
      this.craterMesh.setMatrixAt(idx, this.dummy.matrix);
      this.craterMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateCannonballs(dt: number, cameraPos: THREE.Vector3): void {
    for (let i = this.cannonballs.length - 1; i >= 0; i--) {
      const cb = this.cannonballs[i];
      cb.life -= dt;
      cb.vel.y -= 30 * dt;
      cb.pos.addScaledVector(cb.vel, dt);
      cb.mesh.position.copy(cb.pos);

      const groundY = this.terrain.getHeightAt(cb.pos.x, cb.pos.z);
      if (cb.pos.y <= groundY + 0.25 || cb.life <= 0) {
        const impact = new THREE.Vector3(cb.pos.x, groundY + 0.4, cb.pos.z);
        const hitIce = this.terrain.isOnFrozenPond(impact.x, impact.z) && groundY < -4.2;

        this.addGroundCrater(impact, hitIce);

        if (hitIce) {
          // Iconic Battle of Austerlitz moment: artillery shatters the frozen Satchan Pond ice!
          this.spawnSmoke(impact, 6.2, 2.2, '#b8d9ec');
          this.sound.playIceCrack(impact.distanceTo(cameraPos));

          let drownedAny = false;
          for (const r of this.regiments) {
            if (r.aliveCount === 0 || !r.onFrozenPond) continue;
            if (r.center.distanceTo(impact) > 52) continue;
            for (const s of r.soldiers) {
              if (!s.alive) continue;
              if (s.pos.distanceTo(impact) < 16.5) {
                this.damageSoldier(s, r, 999, undefined, 'ice');
                drownedAny = true;
              }
            }
            if (drownedAny) this.dropMorale(r, 34);
          }
          if (drownedAny) {
            this.onCallout?.('ICE SHATTERED!', impact, '#7ee0ff');
          }
        } else {
          this.spawnSmoke(impact, 5.5, 2.5, '#4a433b');
          this.spawnSmoke(impact.clone().add(new THREE.Vector3(0, 1.9, 0)), 4.4, 3.0, '#d4d0c8');
          this.sound.playExplosion(impact.distanceTo(cameraPos));

          for (const r of this.regiments) {
            if (r.faction === cb.faction || r.aliveCount === 0) continue;
            if (r.center.distanceTo(impact) > 54) continue;
            r.recentCombatTimer = 2.0;
            const mult =
              (r.formation === 'square' ? 1.55 : 1.0) *
              (r.inCity ? 0.5 : 1.0) *
              (r.inForest ? 0.75 : 1.0) *
              (r.entrenched ? 0.45 : 1.0);
            for (const s of r.soldiers) {
              if (!s.alive) continue;
              const d = s.pos.distanceTo(impact);
              if (d < 9.5) {
                this.damageSoldier(s, r, (1 - d / 9.5) * 82 * mult, undefined, 'artillery');
              }
            }
          }
        }

        this.group.remove(cb.mesh);
        this.cannonballs.splice(i, 1);
      }
    }
  }

  private damageSoldier(
    s: SoldierData,
    reg: Regiment,
    amount: number,
    attacker?: Regiment,
    cause: 'musket' | 'cavalry' | 'artillery' | 'ice' = 'musket'
  ): void {
    if (!s.alive) return;
    s.hp -= amount;
    if (s.hp <= 0) {
      s.alive = false;
      reg.aliveCount = Math.max(0, reg.aliveCount - 1);
      if (attacker) attacker.killsInflicted++;
      if (cause === 'musket') this.musketKills++;
      else if (cause === 'cavalry') this.cavalryKills++;
      else if (cause === 'artillery') this.artilleryKills++;
      else if (cause === 'ice') this.iceKills++;
      this.dropMorale(reg, reg.type === 'artillery' ? 4.2 : 1.8);

      // General regiment wiped out -> Army-wide morale shock!
      if (reg.type === 'general' && reg.aliveCount === 0) {
        this.onCallout?.('GENERAL FALLEN!', reg.center, '#ff4d42');
        for (const ally of this.regiments) {
          if (ally.faction === reg.faction && ally.aliveCount > 0) {
            this.dropMorale(ally, 26);
          }
        }
      }
    }
  }

  private spawnMusketStreak(start: THREE.Vector3, end: THREE.Vector3, hex = '#fff2b5'): void {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 0.5) return;
    dir.divideScalar(len);

    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, len, 4),
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    mesh.position.copy(start).addScaledVector(dir, len * 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    this.group.add(mesh);

    this.streaks.push({ mesh, age: 0, maxAge: 0.14 });
  }

  private updateStreaks(dt: number): void {
    for (let i = this.streaks.length - 1; i >= 0; i--) {
      const st = this.streaks[i];
      st.age += dt;
      if (st.age >= st.maxAge) {
        this.group.remove(st.mesh);
        st.mesh.geometry.dispose();
        (st.mesh.material as THREE.Material).dispose();
        this.streaks.splice(i, 1);
      } else {
        (st.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - st.age / st.maxAge) * 0.72;
      }
    }
  }

  private spawnSmoke(pos: THREE.Vector3, scale: number, maxAge: number, hex: string): void {
    if (this.smokes.length >= this.maxSmokes) {
      this.smokes.shift();
    }
    this.smokes.push({
      pos: pos.clone(),
      vel: new THREE.Vector3(
        2.0 + Math.random() * 1.4,
        2.4 + Math.random() * 1.6,
        (Math.random() - 0.5) * 1.2
      ),
      scale,
      age: 0,
      maxAge,
      color: new THREE.Color(hex),
    });
  }

  private updateSmokes(dt: number): void {
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const sm = this.smokes[i];
      sm.age += dt;
      if (sm.age >= sm.maxAge) {
        this.smokes.splice(i, 1);
      } else {
        sm.pos.addScaledVector(sm.vel, dt);
      }
    }

    for (let i = 0; i < this.maxSmokes; i++) {
      if (i < this.smokes.length) {
        const sm = this.smokes[i];
        const t = sm.age / sm.maxAge;
        const s = sm.scale * (0.55 + t * 1.25) * (1 - t * 0.55);
        this.dummy.position.copy(sm.pos);
        this.dummy.rotation.set(t * 1.2, t * 0.8, 0);
        this.dummy.scale.setScalar(Math.max(0.01, s));
        this.dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(i, this.dummy.matrix);
        this.smokeMesh.setColorAt(i, sm.color);
      } else {
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(i, this.dummy.matrix);
      }
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
  }

  private syncInstancedMeshes(): void {
    const regById = new Map<number, Regiment>();
    for (const r of this.regiments) regById.set(r.id, r);

    const count = this.allSoldiers.length;
    for (let i = 0; i < count; i++) {
      const s = this.allSoldiers[i];
      const reg = regById.get(s.regimentId);
      const hidden = !reg || reg.inReserve || (!reg.spotted && s.alive);
      if (hidden) {
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.coatMesh.setMatrixAt(i, this.dummy.matrix);
        this.beltMesh.setMatrixAt(i, this.dummy.matrix);
        this.packMesh.setMatrixAt(i, this.dummy.matrix);
        this.faceMesh.setMatrixAt(i, this.dummy.matrix);
        this.shakoMesh.setMatrixAt(i, this.dummy.matrix);
        this.plumeMesh.setMatrixAt(i, this.dummy.matrix);
        this.leftLegMesh.setMatrixAt(i, this.dummy.matrix);
        this.rightLegMesh.setMatrixAt(i, this.dummy.matrix);
        this.leftArmMesh.setMatrixAt(i, this.dummy.matrix);
        this.rightArmMesh.setMatrixAt(i, this.dummy.matrix);
        this.musketWoodMesh.setMatrixAt(i, this.dummy.matrix);
        this.bayonetSteelMesh.setMatrixAt(i, this.dummy.matrix);
        this.muzzleFlashMesh.setMatrixAt(i, this.dummy.matrix);
        if (s.horseIndex >= 0) {
          this.horseBodyMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);
          this.horseNeckMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);
          this.horseHeadMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);
          this.horseTailMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);
          this.horseLegFrontMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);
          this.horseLegBackMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);
        }
        if (s.cannonIndex >= 0) {
          this.cannonBarrelMesh.setMatrixAt(s.cannonIndex, this.dummy.matrix);
          this.cannonCarriageMesh.setMatrixAt(s.cannonIndex, this.dummy.matrix);
          this.cannonWheelMesh.setMatrixAt(s.cannonIndex * 2, this.dummy.matrix);
          this.cannonWheelMesh.setMatrixAt(s.cannonIndex * 2 + 1, this.dummy.matrix);
        }
        continue;
      }
      const isMounted = s.type === 'cavalry' || s.type === 'general';
      const isAiming = s.alive && s.type === 'infantry' && !!reg && reg.aimingTimer > 0;
      const isKneeling = isAiming && reg?.formation === 'line' && s.slotRank === 0;
      const crouchY = isKneeling ? -0.32 : 0;

      const rideY = isMounted ? 1.15 : 0;
      const stride = s.alive && !isKneeling ? Math.sin(s.animPhase) * 0.45 : 0;
      const bob = s.alive && !isKneeling ? Math.abs(Math.sin(s.animPhase)) * 0.12 : 0;
      const fallAngle = s.alive ? 0 : -s.fallProgress * Math.PI * 0.48;
      const fallDrop = s.alive ? 0 : s.fallProgress * 0.55;

      const sinY = Math.sin(s.yaw);
      const cosY = Math.cos(s.yaw);
      const rx = cosY;
      const rz = -sinY;

      this.dummy.position.set(s.pos.x, s.pos.y + 1.14 + rideY + bob + crouchY - fallDrop, s.pos.z);
      this.dummy.rotation.set(fallAngle, s.yaw, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.coatMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(s.pos.x, s.pos.y + 1.18 + rideY + bob + crouchY - fallDrop, s.pos.z);
      this.dummy.rotation.set(fallAngle, s.yaw, 0);
      this.dummy.updateMatrix();
      this.beltMesh.setMatrixAt(i, this.dummy.matrix);

      if (!isMounted) {
        this.dummy.position.set(
          s.pos.x - sinY * 0.24,
          s.pos.y + 1.18 + bob + crouchY - fallDrop,
          s.pos.z - cosY * 0.24
        );
        this.dummy.rotation.set(fallAngle, s.yaw, 0);
        this.dummy.scale.setScalar(1);
      } else {
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.setScalar(0.001);
      }
      this.dummy.updateMatrix();
      this.packMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(
        s.pos.x,
        s.pos.y + 1.66 + rideY + bob + crouchY - fallDrop * 1.35,
        s.pos.z
      );
      this.dummy.rotation.set(fallAngle, s.yaw, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.faceMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(
        s.pos.x,
        s.pos.y + 1.98 + rideY + bob + crouchY - fallDrop * 1.45,
        s.pos.z
      );
      this.dummy.rotation.set(fallAngle, s.yaw, 0);
      this.dummy.updateMatrix();
      this.shakoMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(
        s.pos.x,
        s.pos.y + 2.3 + rideY + bob + crouchY - fallDrop * 1.55,
        s.pos.z
      );
      this.dummy.rotation.set(fallAngle, s.yaw, 0);
      this.dummy.updateMatrix();
      this.plumeMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(
        s.pos.x - rx * 0.14,
        s.pos.y + 0.4 + rideY * 0.65 + crouchY * 0.5 - fallDrop * 0.4,
        s.pos.z - rz * 0.14
      );
      this.dummy.rotation.set(
        s.alive ? (isMounted ? 0.35 : isKneeling ? 0.85 : stride) : fallAngle,
        s.yaw,
        0
      );
      this.dummy.updateMatrix();
      this.leftLegMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(
        s.pos.x + rx * 0.14,
        s.pos.y + 0.4 + rideY * 0.65 + crouchY * 0.5 - fallDrop * 0.4,
        s.pos.z + rz * 0.14
      );
      this.dummy.rotation.set(
        s.alive ? (isMounted ? 0.35 : isKneeling ? -0.6 : -stride) : fallAngle,
        s.yaw,
        0
      );
      this.dummy.updateMatrix();
      this.rightLegMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(
        s.pos.x - rx * 0.34,
        s.pos.y + 1.18 + rideY + bob + crouchY - fallDrop,
        s.pos.z - rz * 0.34
      );
      this.dummy.rotation.set(s.alive ? (isAiming ? -1.25 : -0.45 - stride * 0.3) : fallAngle, s.yaw, 0);
      this.dummy.updateMatrix();
      this.leftArmMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(
        s.pos.x + rx * 0.34,
        s.pos.y + 1.18 + rideY + bob + crouchY - fallDrop,
        s.pos.z + rz * 0.34
      );
      this.dummy.rotation.set(s.alive ? (isAiming ? -1.35 : -0.65) : fallAngle, s.yaw, 0);
      this.dummy.updateMatrix();
      this.rightArmMesh.setMatrixAt(i, this.dummy.matrix);

      // Flintlock Musket: sloped at shoulder-arms when marching, leveled straight forward when firing!
      const musketPitch = !s.alive
        ? Math.PI * 0.5
        : isMounted
          ? -0.78
          : isAiming
            ? 0.02
            : -0.62;
      const forwardPush = isAiming ? 0.72 : 0.34;
      const heightBoost = isAiming ? 1.36 : 1.32;

      const wx = s.pos.x + rx * 0.34 + sinY * forwardPush;
      const wz = s.pos.z + rz * 0.34 + cosY * forwardPush;
      this.dummy.position.set(wx, s.pos.y + heightBoost + rideY + bob + crouchY - fallDrop, wz);
      this.dummy.rotation.set(musketPitch, s.yaw, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.musketWoodMesh.setMatrixAt(i, this.dummy.matrix);

      // Silver steel barrel + bayonet extending forward from musket stock
      const barrelOffset = isAiming ? 1.55 : 0.96;
      const barrelYOffset = !s.alive ? 0 : isMounted ? 0.68 : isAiming ? 0.03 : 0.62;
      const bx = s.pos.x + rx * 0.34 + sinY * barrelOffset;
      const bz = s.pos.z + rz * 0.34 + cosY * barrelOffset;
      this.dummy.position.set(
        bx,
        s.pos.y + heightBoost + barrelYOffset + rideY + bob + crouchY - fallDrop,
        bz
      );
      this.dummy.rotation.set(musketPitch, s.yaw, 0);
      this.dummy.updateMatrix();
      this.bayonetSteelMesh.setMatrixAt(i, this.dummy.matrix);

      // Individual Flintlock Muzzle Flash burst at musket tip!
      if (s.alive && s.muzzleFlashTimer > 0) {
        const fx = s.pos.x + rx * 0.34 + sinY * 2.15;
        const fz = s.pos.z + rz * 0.34 + cosY * 2.15;
        this.dummy.position.set(fx, s.pos.y + heightBoost + 0.05 + crouchY, fz);
        this.dummy.rotation.set(s.muzzleFlashTimer * 20, s.yaw, 0);
        const fScale = 0.75 + s.muzzleFlashTimer * 4.5;
        this.dummy.scale.set(fScale, fScale, fScale * 1.6);
      } else {
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.setScalar(0.001);
      }
      this.dummy.updateMatrix();
      this.muzzleFlashMesh.setMatrixAt(i, this.dummy.matrix);

      if (s.horseIndex >= 0) {
        const gallop = s.alive ? Math.sin(s.animPhase) * 0.52 : 0;

        this.dummy.position.set(s.pos.x, s.pos.y + 1.05 + bob * 1.4 - fallDrop, s.pos.z);
        this.dummy.rotation.set(fallAngle * 0.8, s.yaw, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.horseBodyMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

        this.dummy.position.set(
          s.pos.x + sinY * 0.95,
          s.pos.y + 1.56 + bob * 1.4 - fallDrop,
          s.pos.z + cosY * 0.95
        );
        this.dummy.rotation.set(0.45 + fallAngle * 0.7, s.yaw, 0);
        this.dummy.updateMatrix();
        this.horseNeckMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

        this.dummy.position.set(
          s.pos.x + sinY * 1.32,
          s.pos.y + 1.9 + bob * 1.4 - fallDrop,
          s.pos.z + cosY * 1.32
        );
        this.dummy.rotation.set(0.28 + fallAngle * 0.7, s.yaw, 0);
        this.dummy.updateMatrix();
        this.horseHeadMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

        this.dummy.position.set(
          s.pos.x - sinY * 1.15,
          s.pos.y + 1.02 + bob - fallDrop,
          s.pos.z - cosY * 1.15
        );
        this.dummy.rotation.set(-0.55 + fallAngle * 0.5, s.yaw, 0);
        this.dummy.updateMatrix();
        this.horseTailMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

        this.dummy.position.set(
          s.pos.x + sinY * 0.68,
          s.pos.y + 0.48 - fallDrop * 0.4,
          s.pos.z + cosY * 0.68
        );
        this.dummy.rotation.set(s.alive ? gallop : fallAngle, s.yaw, 0);
        this.dummy.updateMatrix();
        this.horseLegFrontMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

        this.dummy.position.set(
          s.pos.x - sinY * 0.68,
          s.pos.y + 0.48 - fallDrop * 0.4,
          s.pos.z - cosY * 0.68
        );
        this.dummy.rotation.set(s.alive ? -gallop : fallAngle, s.yaw, 0);
        this.dummy.updateMatrix();
        this.horseLegBackMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);
      }

      if (s.cannonIndex >= 0) {
        const cx = s.pos.x + sinY * 2.4;
        const cz = s.pos.z + cosY * 2.4;
        const cy = this.terrain.getHeightAt(cx, cz);

        this.dummy.position.set(cx, cy + 1.05, cz);
        this.dummy.rotation.set(-0.08, s.yaw, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.cannonBarrelMesh.setMatrixAt(s.cannonIndex, this.dummy.matrix);

        this.dummy.position.set(cx - sinY * 0.35, cy + 0.62, cz - cosY * 0.35);
        this.dummy.rotation.set(0, s.yaw, 0);
        this.dummy.updateMatrix();
        this.cannonCarriageMesh.setMatrixAt(s.cannonIndex, this.dummy.matrix);

        this.dummy.position.set(cx + rx * 0.72, cy + 0.75, cz + rz * 0.72);
        this.dummy.rotation.set(0, s.yaw, 0);
        this.dummy.updateMatrix();
        this.cannonWheelMesh.setMatrixAt(s.cannonIndex * 2, this.dummy.matrix);

        this.dummy.position.set(cx - rx * 0.72, cy + 0.75, cz - rz * 0.72);
        this.dummy.rotation.set(0, s.yaw, 0);
        this.dummy.updateMatrix();
        this.cannonWheelMesh.setMatrixAt(s.cannonIndex * 2 + 1, this.dummy.matrix);
      }
    }

    for (const m of [
      this.coatMesh,
      this.beltMesh,
      this.packMesh,
      this.faceMesh,
      this.shakoMesh,
      this.plumeMesh,
      this.leftLegMesh,
      this.rightLegMesh,
      this.leftArmMesh,
      this.rightArmMesh,
      this.musketWoodMesh,
      this.bayonetSteelMesh,
      this.muzzleFlashMesh,
      this.horseBodyMesh,
      this.horseNeckMesh,
      this.horseHeadMesh,
      this.horseTailMesh,
      this.horseLegFrontMesh,
      this.horseLegBackMesh,
      this.cannonBarrelMesh,
      this.cannonCarriageMesh,
      this.cannonWheelMesh,
    ]) {
      m.instanceMatrix.needsUpdate = true;
    }
  }

  private checkWinner(): void {
    let fFighting = 0;
    let cFighting = 0;
    for (const r of this.regiments) {
      if (r.aliveCount === 0 || r.shattered) continue;
      if (r.faction === 'french') fFighting += r.aliveCount;
      else cFighting += r.aliveCount;
    }

    if (cFighting === 0) {
      this.winner = 'french';
      this.sound.playBattleEnd(this.playerFaction === 'french');
      const ov = this.getOverview(null);
      ov.afterAction = this.buildAfterActionReport();
      this.onBattleEnd?.('french', ov);
    } else if (fFighting === 0) {
      this.winner = 'coalition';
      this.sound.playBattleEnd(this.playerFaction === 'coalition');
      const ov = this.getOverview(null);
      ov.afterAction = this.buildAfterActionReport();
      this.onBattleEnd?.('coalition', ov);
    }
  }

  private buildAfterActionReport(): AfterActionReport {
    const sorted = [...this.regiments].sort((a, b) => b.killsInflicted - a.killsInflicted);
    const mvp = sorted[0];
    return {
      durationSec: Math.round(this.battleElapsed),
      musketKills: this.musketKills,
      cavalryKills: this.cavalryKills,
      artilleryKills: this.artilleryKills,
      iceKills: this.iceKills,
      mvpName: mvp?.name ?? '—',
      mvpKills: mvp?.killsInflicted ?? 0,
      mvpFaction: mvp?.faction ?? 'french',
      timeline: this.timeline,
      topRegiments: sorted.slice(0, 6).map((r) => ({
        name: r.name,
        faction: r.faction,
        kills: r.killsInflicted,
        alive: r.aliveCount,
        max: r.maxCount,
      })),
    };
  }

  public getOverview(camera: THREE.PerspectiveCamera | null): BattleOverview {
    let frenchAlive = 0;
    let coalitionAlive = 0;
    const list: RegimentSummary[] = [];
    let generalAlive = false;

    for (const r of this.regiments) {
      if (r.faction === 'french') frenchAlive += r.aliveCount;
      else coalitionAlive += r.aliveCount;

      if (r.faction === this.playerFaction && r.type === 'general' && r.aliveCount > 0 && !r.routing) {
        generalAlive = true;
      }

      let sx = -1;
      let sy = -1;
      let inView = false;
      if (camera && r.aliveCount > 0) {
        this.tmpProj.set(r.center.x, r.center.y + 13.0, r.center.z).project(camera);
        if (
          this.tmpProj.z < 1 &&
          this.tmpProj.x > -1.05 &&
          this.tmpProj.x < 1.05 &&
          this.tmpProj.y > -1.05 &&
          this.tmpProj.y < 1.05
        ) {
          sx = (this.tmpProj.x + 1) * 0.5;
          sy = (1 - this.tmpProj.y) * 0.5;
          inView = true;
        }
      }

      list.push({
        id: r.id,
        name: r.name,
        faction: r.faction,
        type: r.type,
        formation: r.formation,
        shotType: r.shotType,
        entrenched: r.entrenched,
        inCity: r.inCity,
        inForest: r.inForest,
        onHighGround: r.center.y > 24,
        routing: r.routing,
        shattered: r.shattered,
        inReserve: r.inReserve,
        spotted: r.spotted,
        inCombat: r.recentCombatTimer > 0,
        morale: Math.round(Math.max(0, r.morale)),
        stamina: Math.round(r.stamina),
        ammo: r.ammo,
        maxAmmo: r.maxAmmo,
        aliveCount: r.aliveCount,
        maxCount: r.maxCount,
        selected: r.selected,
        order: r.order,
        worldX: r.center.x,
        worldZ: r.center.z,
        screenX: sx,
        screenY: sy,
        inView,
      });
    }

    return {
      playerFaction: this.playerFaction,
      frenchAlive,
      frenchTotal: this.frenchTotal,
      coalitionAlive,
      coalitionTotal: this.coalitionTotal,
      winner: this.winner,
      deploymentPhase: this.deploymentPhase,
      rallyCooldown:
        this.playerFaction === 'french'
          ? Math.ceil(this.rallyCooldownFrench)
          : Math.ceil(this.rallyCooldownCoalition),
      generalAlive,
      fogOfWar: this.fogOfWar,
      courierRealism: this.courierRealism,
      reinforcementsArrived: this.reinforcementsArrived,
      battleElapsed: this.battleElapsed,
      caissons: this.caissons.map((c) => ({
        faction: c.faction,
        x: c.pos.x,
        z: c.pos.z,
        intact: c.intact,
      })),
      regiments: list,
    };
  }
}

function lerpAngle(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}
