import * as THREE from 'three';
import { BattlefieldId, Terrain } from '../world/Terrain';
import { SkyAndLighting } from '../world/SkyAndLighting';
import { Bridge, Environment, ObstacleFootprint } from '../world/Environment';
import { SoundEngine } from '../audio/SoundEngine';

export type Faction = 'french' | 'coalition';
export type UnitType = 'infantry' | 'cavalry' | 'artillery' | 'general';
export type RegimentOrder = 'hold' | 'move' | 'attack' | 'charge' | 'rout';
export type FormationType = 'line' | 'column' | 'square' | 'skirmish';
export type ShotType = 'round' | 'canister';
export type ArmyScale = 'standard' | 'grand' | 'epic';
export type AIDifficulty = 'commander' | 'marshal' | 'emperor';

export interface BattleConfig {
  battlefield: BattlefieldId;
  randomSeed?: number;
  playerFaction: Faction;
  armyScale: ArmyScale;
  aiDifficulty: AIDifficulty;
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
  soldierIndex: number;
  regimentId: number;
  faction: Faction;
  type: UnitType;
  slotIndex: number;
  slotRank: number; // 0 = front kneeling firing rank in Line
  slotX: number;
  slotZ: number;
  slotYawOffset: number;
  pos: THREE.Vector3;
  yaw: number;
  slopePitch: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  deadSettled: boolean;
  wasHidden: boolean;
  fallProgress: number;
  fallDir: number;
  knockVel: THREE.Vector3;
  knockSpin: number;
  animPhase: number;
  muzzleFlashTimer: number;
  attackAnimTimer: number;
  hitRecoilTimer: number;
  horseRearTimer: number;
  duelTarget: SoldierData | null;
  duelCooldown: number;
  cannonCycle: number;
  cannonFlashTimer: number;
  horseIndex: number;
  cannonIndex: number;
}

export interface Regiment {
  id: number;
  name: string;
  faction: Faction;
  type: UnitType;
  formation: FormationType;
  squareReadiness: number; // 0 -> 1; must reach >= 0.85 to repulse cavalry!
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
  targetBridgeId: number | null;
  pendingBridgeBuild: { x: number; z: number; angle: number; spanLength: number } | null;
  pendingBridgeBlowId: number | null;
  selected: boolean;
  aliveCount: number;
  maxCount: number;
  killsInflicted: number;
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
  currentSpeed: number;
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
  formingSquare: boolean;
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

export interface BridgeSummary {
  id: number;
  name: string;
  x: number;
  z: number;
  angle: number;
  length: number;
  intact: boolean;
  isPontoon: boolean;
  building: boolean;
  rigged: boolean;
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
  bridges: BridgeSummary[];
  afterAction?: AfterActionReport;
  regiments: RegimentSummary[];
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
  public aiDifficulty: AIDifficulty = 'marshal';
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
  private cannonFlashMesh!: THREE.InstancedMesh;
  private bloodPoolMesh!: THREE.InstancedMesh;

  private smokeMesh!: THREE.InstancedMesh;
  private craterMesh!: THREE.InstancedMesh;
  private iceHoleMesh!: THREE.InstancedMesh;
  private craterCount = 0;
  private iceHoleCount = 0;
  private readonly maxCraters = 320;
  private readonly maxIceHoles = 48;

  private deployLineMesh!: THREE.Line;
  private dragPreviewGroup = new THREE.Group();
  private dragPreviewLine!: THREE.Line;
  private dragPreviewArrow!: THREE.Mesh;

  private barrierEarthMat: THREE.MeshStandardMaterial;
  private barrierWoodMat: THREE.MeshStandardMaterial;

  private readonly maxSmokes = 1100;
  private colorsDirty = false;
  private simFrame = 0;
  private regByIdMap = new Map<number, Regiment>();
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
    private environment: Environment,
    private sound: SoundEngine
  ) {
    scene.add(this.group);
    this.dummy.rotation.order = 'YXZ';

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

  private getWalkableY(x: number, z: number): number {
    const ty = this.terrain.getHeightAt(x, z);
    const hit = this.environment.getBridgeDeckAt(x, z);
    return hit ? Math.max(ty, hit.surfaceY) : ty;
  }

  private getBridgeBankPoint(b: Bridge, sideSign: 1 | -1, factor = 0.58): { x: number; z: number } {
    const halfSpan = b.length * factor;
    return {
      x: b.x + Math.sin(b.angle) * halfSpan * sideSign,
      z: b.z + Math.cos(b.angle) * halfSpan * sideSign,
    };
  }

  private segmentHitsWater(x0: number, z0: number, x1: number, z1: number, maxRange = 420): boolean {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const dist = Math.hypot(dx, dz);
    if (dist < 4) return false;
    const checkDist = Math.min(dist, maxRange);
    const step = dist > 80 ? 16 : 6;
    const invD = 1 / dist;
    for (let p = step; p < checkDist; p += step) {
      const px = x0 + dx * invD * p;
      const pz = z0 + dz * invD * p;
      if (this.terrain.isDeepWater(px, pz) && !this.environment.getBridgeDeckAt(px, pz)) {
        return true;
      }
    }
    return false;
  }

  private findBestBridgeForPath(x0: number, z0: number, x1: number, z1: number): Bridge | null {
    let best: Bridge | null = null;
    let bestCost = Infinity;
    for (let i = 0; i < this.environment.bridges.length; i++) {
      const b = this.environment.bridges[i];
      if (!b.intact || b.buildProgress < 0.95) continue;
      const cost = Math.hypot(b.x - x0, b.z - z0) * 1.15 + Math.hypot(x1 - b.x, z1 - b.z);
      if (cost < bestCost) {
        bestCost = cost;
        best = b;
      }
    }
    return best;
  }

  private ensureDrySpawn(x: number, z: number): { x: number; z: number } {
    if (!this.terrain.isDeepWater(x, z) && this.terrain.getRiverDistance(x, z) > 54) {
      return { x, z };
    }
    for (let step = 36; step <= 260; step += 32) {
      for (const [dx, dz] of [
        [step, 0],
        [-step, 0],
        [0, step],
        [0, -step],
        [step * 0.7, step * 0.7],
        [-step * 0.7, step * 0.7],
        [step * 0.7, -step * 0.7],
        [-step * 0.7, -step * 0.7],
      ]) {
        const nx = THREE.MathUtils.clamp(x + dx, -830, 830);
        const nz = THREE.MathUtils.clamp(z + dz, -830, 830);
        if (!this.terrain.isDeepWater(nx, nz) && this.terrain.getRiverDistance(nx, nz) > 54) {
          return { x: nx, z: nz };
        }
      }
    }
    return this.pushToDryShore(x, z);
  }

  /**
   * Projects any submerged coordinate smoothly uphill onto dry ground (unless supported by an intact bridge).
   */
  private pushToDryShore(x: number, z: number): { x: number; z: number } {
    let px = THREE.MathUtils.clamp(x, -880, 880);
    let pz = THREE.MathUtils.clamp(z, -880, 880);
    if (!this.terrain.isDeepWater(px, pz) || this.environment.getBridgeDeckAt(px, pz)) {
      return { x: px, z: pz };
    }
    for (let iter = 0; iter < 14; iter++) {
      const up = this.terrain.getUphillDir(px, pz);
      px = THREE.MathUtils.clamp(px + up.x * 6.5, -880, 880);
      pz = THREE.MathUtils.clamp(pz + up.z * 6.5, -880, 880);
      if (!this.terrain.isDeepWater(px, pz) || this.environment.getBridgeDeckAt(px, pz)) {
        break;
      }
    }
    return { x: px, z: pz };
  }

  // ─── INTERACTIVE PONTOON BRIDGE BUILDING & DEMOLITION (REQUIRES TROOPS OR ARTILLERY!) ───

  public previewPontoonBridgeAt(worldPt: THREE.Vector3 | null): boolean {
    if (!worldPt) {
      this.environment.updateBridgePreview(null, false);
      return false;
    }
    const snap = this.terrain.getNearestRiverCrossing(worldPt.x, worldPt.z);
    if (!snap || snap.dist > 110) {
      this.environment.updateBridgePreview(null, false);
      return false;
    }
    const overlap = this.environment.bridges.some(
      (b) => b.intact && Math.hypot(b.x - snap.x, b.z - snap.z) < 48
    );
    const valid = snap.dist <= 65 && !overlap;
    this.environment.updateBridgePreview(snap, valid);
    return valid;
  }

  public clearBridgePreview(): void {
    this.environment.updateBridgePreview(null, false);
  }

  private findNearbyFriendlyBuilders(x: number, z: number, maxDist: number): Regiment | null {
    let best: Regiment | null = null;
    let bestD = maxDist;
    for (const r of this.regiments) {
      if (
        r.faction !== this.playerFaction ||
        r.aliveCount === 0 ||
        r.routing ||
        r.inReserve ||
        (r.type !== 'infantry' && r.type !== 'general')
      ) {
        continue;
      }
      const d = Math.hypot(r.center.x - x, r.center.z - z);
      if (d <= bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  private findNearbyFriendlyDemolishers(x: number, z: number, maxDist: number): Regiment | null {
    let best: Regiment | null = null;
    let bestD = maxDist;
    for (const r of this.regiments) {
      if (
        r.faction !== this.playerFaction ||
        r.aliveCount === 0 ||
        r.routing ||
        r.inReserve ||
        r.type === 'artillery'
      ) {
        continue;
      }
      const d = Math.hypot(r.center.x - x, r.center.z - z);
      if (d <= bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  public tryBuildPontoonBridgeAt(worldPt: THREE.Vector3): boolean {
    const snap = this.terrain.getNearestRiverCrossing(worldPt.x, worldPt.z);
    if (!snap || snap.dist > 65) {
      this.onCallout?.('PLACE OVER RIVER WATER!', worldPt, '#ff7b6b');
      return false;
    }
    const overlap = this.environment.bridges.some(
      (b) => b.intact && Math.hypot(b.x - snap.x, b.z - snap.z) < 48
    );
    if (overlap) {
      this.onCallout?.('TOO CLOSE TO EXISTING BRIDGE!', worldPt, '#ff9d5c');
      return false;
    }

    // Must have friendly Infantry/General near the riverbank (or selected to march there!)
    const nearBuilder = this.findNearbyFriendlyBuilders(
      snap.x,
      snap.z,
      this.deploymentPhase ? 180 : 115
    );

    if (nearBuilder) {
      const b = this.environment.createPontoonBridge(
        snap.x,
        snap.z,
        snap.angle,
        snap.spanLength,
        this.deploymentPhase
      );
      this.environment.updateBridgePreview(null, false);
      this.onCallout?.(
        this.deploymentPhase ? 'PONTOON BRIDGE BUILT!' : 'SAPPERS BUILDING PONTOON BRIDGE...',
        new THREE.Vector3(b.x, b.deckY + 3, b.z),
        '#7ef5e8'
      );
      this.sound.playOrderCue(false);
      return true;
    }

    if (this.deploymentPhase) {
      this.onCallout?.('PLACE INFANTRY NEAR RIVER TO BUILD!', worldPt, '#ff9d5c');
      return false;
    }

    // Order the closest selected friendly Infantry/General brigade to march to the near bank and build it!
    const selectedBuilders = this.regiments.filter(
      (r) =>
        r.faction === this.playerFaction &&
        r.selected &&
        r.aliveCount > 0 &&
        !r.routing &&
        !r.inReserve &&
        (r.type === 'infantry' || r.type === 'general')
    );

    if (selectedBuilders.length === 0) {
      this.onCallout?.('NEED INFANTRY NEAR RIVER (OR SELECT INFANTRY)!', worldPt, '#ff9d5c');
      return false;
    }

    selectedBuilders.sort(
      (a, b) =>
        Math.hypot(a.center.x - snap.x, a.center.z - snap.z) -
        Math.hypot(b.center.x - snap.x, b.center.z - snap.z)
    );
    const chosen = selectedBuilders[0];
    // Pick the bank on the same side as the chosen brigade
    const halfS = Math.max(70, snap.spanLength) * 0.58;
    const bankA = {
      x: snap.x - Math.sin(snap.angle) * halfS,
      z: snap.z - Math.cos(snap.angle) * halfS,
    };
    const bankB = {
      x: snap.x + Math.sin(snap.angle) * halfS,
      z: snap.z + Math.cos(snap.angle) * halfS,
    };
    const dA = Math.hypot(chosen.center.x - bankA.x, chosen.center.z - bankA.z);
    const dB = Math.hypot(chosen.center.x - bankB.x, chosen.center.z - bankB.z);
    const dest = dA < dB ? bankA : bankB;

    chosen.order = 'move';
    chosen.targetRegimentId = null;
    chosen.targetBridgeId = null;
    chosen.pendingBridgeBlowId = null;
    chosen.pendingBridgeBuild = {
      x: snap.x,
      z: snap.z,
      angle: snap.angle,
      spanLength: snap.spanLength,
    };
    chosen.moveTarget.set(dest.x, this.terrain.getHeightAt(dest.x, dest.z), dest.z);
    this.environment.updateBridgePreview(null, false);
    this.refreshOrderLines();
    this.onCallout?.(
      `${chosen.name.toUpperCase()} MARCHING TO BUILD BRIDGE!`,
      new THREE.Vector3(snap.x, this.terrain.waterLevel + 6, snap.z),
      '#7ef5e8'
    );
    this.sound.playOrderCue(false);
    return true;
  }

  public highlightBridgesForDemolition(active: boolean): void {
    for (const b of this.environment.bridges) {
      if (!b.intact) {
        b.fuseMarker.visible = false;
        continue;
      }
      b.fuseMarker.visible = active || b.riggedTimer > 0;
    }
  }

  private isGrenadier(r: Regiment): boolean {
    return r.name.toLowerCase().includes('grenadier');
  }

  private launchGrenadierBridgeVolley(
    grenadiers: Regiment,
    b: Bridge,
    cameraPos: THREE.Vector3
  ): void {
    const throwers = grenadiers.soldiers.filter((s) => s.alive).slice(0, 5);
    for (const th of throwers) {
      th.attackAnimTimer = 0.52;
      const start = new THREE.Vector3(th.pos.x, th.pos.y + 1.8, th.pos.z);
      const aim = new THREE.Vector3(
        b.x + (Math.random() - 0.5) * 10,
        b.deckY + 0.5,
        b.z + (Math.random() - 0.5) * 10
      );
      const flightTime = THREE.MathUtils.clamp(start.distanceTo(aim) / 55, 0.45, 1.35);
      const vx = (aim.x - start.x) / flightTime;
      const vz = (aim.z - start.z) / flightTime;
      const vy = (aim.y - start.y + 0.5 * 30 * flightTime * flightTime) / flightTime;

      const mesh = new THREE.Mesh(this.cannonballGeo, this.cannonballMat);
      mesh.position.copy(start);
      this.group.add(mesh);
      this.cannonballs.push({
        faction: grenadiers.faction,
        pos: start,
        vel: new THREE.Vector3(vx, vy, vz),
        mesh,
        life: flightTime + 0.25,
      });
    }
    b.riggedTimer = 0.75; // Fast grenadier satchel detonation!
    b.fuseMarker.visible = true;
    this.onCallout?.(
      'GRENADIERS HURLING CHARGES!',
      new THREE.Vector3(b.x, b.deckY + 5, b.z),
      '#ff7b3b'
    );
    this.sound.playOrderCue(true);
    this.sound.playMusketVolley(grenadiers.center.distanceTo(cameraPos), 6);
  }

  public tryBlowBridgeAt(worldPt: THREE.Vector3, cameraPos: THREE.Vector3): boolean {
    const b = this.environment.getBridgeAtPoint(worldPt.x, worldPt.z, 24);
    if (!b || !b.intact) {
      this.onCallout?.('CLICK AN INTACT BRIDGE!', worldPt, '#ff9d5c');
      return false;
    }
    if (b.riggedTimer > 0) return true;

    const selectedArt = this.regiments.filter(
      (r) =>
        r.faction === this.playerFaction &&
        r.selected &&
        r.aliveCount > 0 &&
        !r.routing &&
        !r.inReserve &&
        r.type === 'artillery'
    );
    const selectedGrenadiers = this.regiments.filter(
      (r) =>
        r.faction === this.playerFaction &&
        r.selected &&
        r.aliveCount > 0 &&
        !r.routing &&
        !r.inReserve &&
        this.isGrenadier(r)
    );
    const selectedOtherTroops = this.regiments.filter(
      (r) =>
        r.faction === this.playerFaction &&
        r.selected &&
        r.aliveCount > 0 &&
        !r.routing &&
        !r.inReserve &&
        r.type !== 'artillery' &&
        !this.isGrenadier(r)
    );

    // 1. Selected Artillery immediately shells the bridge from long range (up to 650m — no need to move!)
    if (selectedArt.length > 0 && !this.deploymentPhase) {
      for (const bat of selectedArt) {
        bat.order = 'attack';
        bat.shotType = 'round';
        bat.targetRegimentId = null;
        bat.targetBridgeId = b.id;
        bat.moveTarget.set(b.x, b.deckY, b.z);
      }
      this.refreshOrderLines();
      this.onCallout?.(
        'ARTILLERY BOMBARDING BRIDGE!',
        new THREE.Vector3(b.x, b.deckY + 5, b.z),
        '#ffb84d'
      );
      this.sound.playOrderCue(true);
      return true;
    }

    // 2. Friendly Grenadiers within throw range (140m) immediately hurl demolition charges!
    const nearGrenadier = this.regiments.find(
      (r) =>
        r.faction === this.playerFaction &&
        r.aliveCount > 0 &&
        !r.routing &&
        !r.inReserve &&
        this.isGrenadier(r) &&
        Math.hypot(r.center.x - b.x, r.center.z - b.z) <= (this.deploymentPhase ? 200 : 140)
    );
    if (nearGrenadier) {
      if (this.deploymentPhase) {
        this.detonateBridge(b, cameraPos);
        return true;
      }
      this.launchGrenadierBridgeVolley(nearGrenadier, b, cameraPos);
      return true;
    }

    // 3. Selected Grenadiers farther away march straight into 140m throw range to blow it!
    if (selectedGrenadiers.length > 0 && !this.deploymentPhase) {
      selectedGrenadiers.sort(
        (a, c) =>
          Math.hypot(a.center.x - b.x, a.center.z - b.z) -
          Math.hypot(c.center.x - b.x, c.center.z - b.z)
      );
      const g = selectedGrenadiers[0];
      const bankA = this.getBridgeBankPoint(b, -1);
      const bankB = this.getBridgeBankPoint(b, 1);
      const dest =
        Math.hypot(g.center.x - bankA.x, g.center.z - bankA.z) <
        Math.hypot(g.center.x - bankB.x, g.center.z - bankB.z)
          ? bankA
          : bankB;
      g.order = 'move';
      g.targetRegimentId = null;
      g.targetBridgeId = null;
      g.pendingBridgeBuild = null;
      g.pendingBridgeBlowId = b.id;
      g.moveTarget.set(dest.x, this.terrain.getHeightAt(dest.x, dest.z), dest.z);
      this.refreshOrderLines();
      this.onCallout?.(
        'GRENADIERS ADVANCING TO BLOW BRIDGE!',
        new THREE.Vector3(b.x, b.deckY + 5, b.z),
        '#ff7b3b'
      );
      this.sound.playOrderCue(true);
      return true;
    }

    // 4. Any nearby friendly troops (95m) plant powder kegs right away!
    const nearSapper = this.findNearbyFriendlyDemolishers(
      b.x,
      b.z,
      this.deploymentPhase ? 160 : 95
    );
    if (nearSapper) {
      if (this.deploymentPhase) {
        this.detonateBridge(b, cameraPos);
        return true;
      }
      b.riggedTimer = 1.1;
      b.fuseMarker.visible = true;
      this.onCallout?.(
        'SAPPERS LIT FUSE! BLOWING BRIDGE...',
        new THREE.Vector3(b.x, b.deckY + 4, b.z),
        '#ff6b4a'
      );
      this.sound.playOrderCue(true);
      return true;
    }

    // 5. Auto-task nearest friendly Artillery batteries within 650m to shell the bridge from afar (no marching needed!)
    if (!this.deploymentPhase) {
      const rangedArt = this.regiments
        .filter(
          (r) =>
            r.faction === this.playerFaction &&
            r.type === 'artillery' &&
            r.aliveCount > 0 &&
            !r.routing &&
            !r.inReserve &&
            Math.hypot(r.center.x - b.x, r.center.z - b.z) <= 650
        )
        .sort(
          (a, c) =>
            Math.hypot(a.center.x - b.x, a.center.z - b.z) -
            Math.hypot(c.center.x - b.x, c.center.z - b.z)
        );
      if (rangedArt.length > 0) {
        const assigned = rangedArt.slice(0, 2);
        for (const bat of assigned) {
          bat.order = 'attack';
          bat.shotType = 'round';
          bat.targetRegimentId = null;
          bat.targetBridgeId = b.id;
          bat.moveTarget.set(b.x, b.deckY, b.z);
        }
        this.refreshOrderLines();
        this.onCallout?.(
          `${assigned.length} ${assigned.length > 1 ? 'BATTERIES' : 'BATTERY'} SHELLING BRIDGE!`,
          new THREE.Vector3(b.x, b.deckY + 5, b.z),
          '#ffb84d'
        );
        this.sound.playOrderCue(true);
        return true;
      }
    }

    if (this.deploymentPhase) {
      this.onCallout?.('PLACE GRENADIERS OR TROOPS NEAR BRIDGE!', worldPt, '#ff9d5c');
      return false;
    }

    // 6. Fallback: if other troops are selected and no artillery is in range, send them to rig it!
    if (selectedOtherTroops.length > 0) {
      selectedOtherTroops.sort(
        (a, c) =>
          Math.hypot(a.center.x - b.x, a.center.z - b.z) -
          Math.hypot(c.center.x - b.x, c.center.z - b.z)
      );
      const chosen = selectedOtherTroops[0];
      const bankA = this.getBridgeBankPoint(b, -1);
      const bankB = this.getBridgeBankPoint(b, 1);
      const dest =
        Math.hypot(chosen.center.x - bankA.x, chosen.center.z - bankA.z) <
        Math.hypot(chosen.center.x - bankB.x, chosen.center.z - bankB.z)
          ? bankA
          : bankB;

      chosen.order = 'move';
      chosen.targetRegimentId = null;
      chosen.targetBridgeId = null;
      chosen.pendingBridgeBuild = null;
      chosen.pendingBridgeBlowId = b.id;
      chosen.moveTarget.set(dest.x, this.terrain.getHeightAt(dest.x, dest.z), dest.z);
      this.refreshOrderLines();
      this.onCallout?.(
        'TROOPS MARCHING TO RIG BRIDGE!',
        new THREE.Vector3(b.x, b.deckY + 5, b.z),
        '#ff8855'
      );
      this.sound.playOrderCue(true);
      return true;
    }

    this.onCallout?.('NO ARTILLERY IN RANGE (650m) OR GRENADIERS NEARBY!', worldPt, '#ff6b57');
    return false;
  }

  private detonateBridge(b: Bridge, cameraPos: THREE.Vector3): void {
    if (!b.intact) return;
    b.intact = false;
    b.hp = 0;
    b.riggedTimer = 0;
    b.mesh.visible = false;
    b.fuseMarker.visible = false;
    b.ruinsMesh.visible = true;

    const center = new THREE.Vector3(b.x, b.deckY + 1, b.z);
    const sinA = Math.sin(b.angle);
    const cosA = Math.cos(b.angle);

    // Massive fiery explosion + towering river geyser plumes along the bridge span!
    for (let k = -2; k <= 2; k++) {
      const px = b.x + sinA * k * (b.length * 0.16);
      const pz = b.z + cosA * k * (b.length * 0.16);
      this.spawnSmoke(new THREE.Vector3(px, b.deckY + 1.5, pz), 7.5, 2.2, '#ff8833');
      this.spawnSmoke(new THREE.Vector3(px, b.deckY + 3.2, pz), 8.2, 4.2, '#38322c');
      this.spawnSmoke(
        new THREE.Vector3(px + (Math.random() - 0.5) * 6, this.terrain.waterLevel + 2.5, pz + (Math.random() - 0.5) * 6),
        6.5,
        3.0,
        '#c7e2f0'
      );
    }

    this.sound.playExplosion(center.distanceTo(cameraPos));
    this.sound.playIceCrack(center.distanceTo(cameraPos));
    this.onCallout?.('BRIDGE DESTROYED!', center, '#ff4d3b');

    // Blast & drown every soldier caught on the exploding bridge!
    for (const r of this.regiments) {
      if (r.aliveCount === 0 || r.inReserve) continue;
      if (Math.hypot(r.center.x - b.x, r.center.z - b.z) > b.length + 55) continue;
      let hitOnBridge = 0;
      for (const s of r.soldiers) {
        if (!s.alive) continue;
        const dx = s.pos.x - b.x;
        const dz = s.pos.z - b.z;
        const along = dx * sinA + dz * cosA;
        const across = dx * cosA - dz * sinA;
        if (Math.abs(along) <= b.length * 0.56 && Math.abs(across) <= b.width * 0.72) {
          const len = Math.max(0.1, Math.hypot(dx, dz));
          this.damageSoldier(
            s,
            r,
            999,
            undefined,
            'artillery',
            dx / len,
            dz / len,
            19.5
          );
          hitOnBridge++;
        }
      }
      if (hitOnBridge > 0) {
        this.dropMorale(r, 45);
      }
    }
  }

  private updateBridges(dt: number, cameraPos: THREE.Vector3): void {
    const tPulse = performance.now() * 0.012;
    for (const b of this.environment.bridges) {
      if (!b.intact) continue;

      if (b.buildProgress < 1) {
        // Pontoon bridge construction ONLY advances while living infantry/general sappers are nearby!
        const hasWorkers = this.regiments.some(
          (r) =>
            r.aliveCount > 0 &&
            !r.routing &&
            !r.inReserve &&
            (r.type === 'infantry' || r.type === 'general') &&
            Math.hypot(r.center.x - b.x, r.center.z - b.z) <= 145
        );
        if (hasWorkers) {
          b.buildProgress = Math.min(1, b.buildProgress + dt / 2.6);
          b.mesh.scale.set(1, 0.3 + b.buildProgress * 0.7, Math.max(0.08, b.buildProgress));
          if (Math.random() < dt * 2.5) {
            this.spawnSmoke(
              new THREE.Vector3(
                b.x + (Math.random() - 0.5) * 14,
                this.terrain.waterLevel + 1.2,
                b.z + (Math.random() - 0.5) * 14
              ),
              2.4,
              1.4,
              '#cfe2ec'
            );
          }
          if (b.buildProgress >= 1) {
            b.mesh.scale.set(1, 1, 1);
            this.onCallout?.(
              'PONTOON BRIDGE COMPLETE!',
              new THREE.Vector3(b.x, b.deckY + 4, b.z),
              '#5ef2a8'
            );
            this.sound.playOrderCue(false);
          }
        }
      }

      if (b.riggedTimer > 0) {
        b.riggedTimer -= dt;
        const s = 1 + Math.sin(tPulse) * 0.14;
        b.fuseMarker.scale.set(s, 1, s);
        if (Math.random() < dt * 7) {
          this.spawnSmoke(new THREE.Vector3(b.x, b.deckY + 1.4, b.z), 1.6, 0.7, '#ffbe55');
        }
        if (b.riggedTimer <= 0) {
          this.detonateBridge(b, cameraPos);
        }
      }
    }
  }

  public spawnArmies(config?: BattleConfig): void {
    if (config) {
      this.battlefield = config.battlefield;
      this.playerFaction = config.playerFaction;
      this.armyScale = config.armyScale;
      this.aiDifficulty = config.aiDifficulty;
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
        this.cannonWheelMesh,
        this.cannonFlashMesh,
        this.bloodPoolMesh
      );
    }

    this.regiments = [];
    this.regByIdMap.clear();
    this.allSoldiers = [];
    this.cannonballs = [];
    this.streaks = [];
    this.smokes = [];
    this.couriers = [];
    this.colorsDirty = false;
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

    // ─── FRENCH GRANDE ARMÉE (40 Formations · 21 Infantry, 9 Cavalry, 8×8=64 Cannons, 2 Marshals!) ───
    const frenchSpecs: { name: string; type: UnitType; x: number; z: number }[] = [
      // First Battle Line — 12 Infantry Battalions, Demi-Brigades & Light Voltigeurs
      { name: '1st Demi-Brigade', type: 'infantry', x: -640, z: 262 },
      { name: '3rd Voltigeurs', type: 'infantry', x: -525, z: 248 },
      { name: '4th Line Battalion', type: 'infantry', x: -410, z: 236 },
      { name: '9th Light Tirailleurs', type: 'infantry', x: -295, z: 226 },
      { name: '10th Light Demi-Brigade', type: 'infantry', x: -180, z: 218 },
      { name: '18th Line Battalion', type: 'infantry', x: -62, z: 214 },
      { name: '24th Light Voltigeurs', type: 'infantry', x: 62, z: 214 },
      { name: '28th Line Battalion', type: 'infantry', x: 180, z: 218 },
      { name: '36th Demi-Brigade', type: 'infantry', x: 295, z: 226 },
      { name: '57th "Le Terrible"', type: 'infantry', x: 410, z: 236 },
      { name: '75th Demi-Brigade', type: 'infantry', x: 525, z: 248 },
      { name: '88th Line Battalion', type: 'infantry', x: 640, z: 262 },
      // Second Echelon & Imperial Guard Corps — 9 Infantry & Grenadier Formations
      { name: '14th Line Reserve', type: 'infantry', x: -560, z: 326 },
      { name: '30th Demi-Brigade', type: 'infantry', x: -420, z: 316 },
      { name: '43rd Line Battalion', type: 'infantry', x: -280, z: 308 },
      { name: 'Young Guard Tirailleurs', type: 'infantry', x: -140, z: 302 },
      { name: 'Middle Guard Fusiliers', type: 'infantry', x: 0, z: 298 },
      { name: 'Old Guard Grenadiers', type: 'infantry', x: 140, z: 302 },
      { name: 'Old Guard Chasseurs', type: 'infantry', x: 280, z: 308 },
      { name: 'Oudinot Grenadiers', type: 'infantry', x: 420, z: 316 },
      { name: '108th Reserve Demi-Brigade', type: 'infantry', x: 560, z: 326 },
      // Cavalry Corps — 9 Heavy & Light Cavalry Brigades on Both Wings
      { name: '1st Cuirassiers', type: 'cavalry', x: -745, z: 278 },
      { name: '5th Cuirassiers', type: 'cavalry', x: -640, z: 356 },
      { name: '1st Carabiniers', type: 'cavalry', x: -480, z: 382 },
      { name: '4th Hussars', type: 'cavalry', x: -310, z: 382 },
      { name: '2nd Dragoons', type: 'cavalry', x: -140, z: 378 },
      { name: 'Chasseurs à Cheval', type: 'cavalry', x: 140, z: 378 },
      { name: 'Empress Dragoons', type: 'cavalry', x: 310, z: 382 },
      { name: '2nd Red Lancers', type: 'cavalry', x: 640, z: 356 },
      { name: 'Polish Lancers', type: 'cavalry', x: 745, z: 278 },
      // Grand Artillery Park — 8 Batteries × 8 Cannons = 64 French Cannons!
      { name: 'Left-Wing Horse Battery', type: 'artillery', x: -660, z: 428 },
      { name: 'Far-West 8-pdr Battery', type: 'artillery', x: -475, z: 422 },
      { name: 'West 12-pdr Battery', type: 'artillery', x: -290, z: 422 },
      { name: 'Guard Horse Battery', type: 'artillery', x: -100, z: 432 },
      { name: 'Grand Center Battery', type: 'artillery', x: 100, z: 432 },
      { name: 'East 12-pdr Battery', type: 'artillery', x: 290, z: 422 },
      { name: 'Far-East Howitzer Battery', type: 'artillery', x: 475, z: 422 },
      { name: 'Right-Wing Horse Battery', type: 'artillery', x: 660, z: 428 },
      // Imperial Command Staff — 2 Marshals
      { name: 'Napoleon & Imperial Staff', type: 'general', x: 110, z: 365 },
      { name: 'Marshal Davout & III Corps', type: 'general', x: -240, z: 365 },
    ];

    // ─── IMPERIAL COALITION (40 Formations · 21 Infantry, 9 Cavalry, 8×8=64 Cannons, 2 Marshals!) ───
    const coalitionSpecs: { name: string; type: UnitType; x: number; z: number }[] = [
      // First Battle Line — 12 Infantry Battalions, Musketeers & Jägers
      { name: 'Novgorod Musketeers', type: 'infantry', x: -640, z: -268 },
      { name: '6th Jäger Battalion', type: 'infantry', x: -525, z: -254 },
      { name: 'Apsheron Musketeers', type: 'infantry', x: -410, z: -242 },
      { name: '8th Jäger Skirmishers', type: 'infantry', x: -295, z: -232 },
      { name: 'Semenovsky Guard', type: 'infantry', x: -180, z: -224 },
      { name: 'Preobrazhensky Guard', type: 'infantry', x: -62, z: -220 },
      { name: 'Austrian Grenadiers', type: 'infantry', x: 62, z: -220 },
      { name: 'Salzburg Demi-Brigade', type: 'infantry', x: 180, z: -224 },
      { name: 'Kaiser Infantry', type: 'infantry', x: 295, z: -232 },
      { name: 'Moravian Fusiliers', type: 'infantry', x: 410, z: -242 },
      { name: 'Bohemian Jägers', type: 'infantry', x: 525, z: -254 },
      { name: 'Deutschmeister Line', type: 'infantry', x: 640, z: -268 },
      // Second Echelon & Imperial Reserve Corps — 9 Infantry & Grenadier Formations
      { name: 'Podolia Musketeers', type: 'infantry', x: -560, z: -332 },
      { name: 'Azov Musketeers', type: 'infantry', x: -420, z: -322 },
      { name: 'Moscow Grenadiers', type: 'infantry', x: -280, z: -314 },
      { name: 'Izmailovsky Guard', type: 'infantry', x: -140, z: -308 },
      { name: 'Pavlovsky Grenadiers', type: 'infantry', x: 0, z: -304 },
      { name: 'Imperial Reserve Guard', type: 'infantry', x: 140, z: -308 },
      { name: 'Vienna Fusiliers', type: 'infantry', x: 280, z: -314 },
      { name: 'Hungarian Grenadiers', type: 'infantry', x: 420, z: -322 },
      { name: 'Prussian Reserve Line', type: 'infantry', x: 560, z: -332 },
      // Cavalry Corps — 9 Heavy & Light Cavalry Brigades
      { name: 'Imperial Uhlans', type: 'cavalry', x: -745, z: -282 },
      { name: 'Guard Horse Cuirassiers', type: 'cavalry', x: -640, z: -362 },
      { name: 'Tsar Life Cuirassiers', type: 'cavalry', x: -480, z: -388 },
      { name: 'Chevalier Guard', type: 'cavalry', x: -310, z: -388 },
      { name: 'Pavlograd Hussars', type: 'cavalry', x: -140, z: -384 },
      { name: 'Austrian Dragoons', type: 'cavalry', x: 140, z: -384 },
      { name: 'Hesse-Homburg Hussars', type: 'cavalry', x: 310, z: -388 },
      { name: 'Lichtenstein Cuirassiers', type: 'cavalry', x: 640, z: -362 },
      { name: 'Cossack Brigade', type: 'cavalry', x: 745, z: -282 },
      // Imperial Artillery Park — 8 Batteries × 8 Cannons = 64 Coalition Cannons!
      { name: 'Left-Wing Horse Battery', type: 'artillery', x: -660, z: -434 },
      { name: 'Far-West Imperial Battery', type: 'artillery', x: -475, z: -428 },
      { name: 'North-West Battery', type: 'artillery', x: -290, z: -428 },
      { name: 'Guard Horse Battery', type: 'artillery', x: -100, z: -438 },
      { name: 'Imperial Grand Battery', type: 'artillery', x: 100, z: -438 },
      { name: 'North-East Battery', type: 'artillery', x: 290, z: -428 },
      { name: 'Far-East Heavy Battery', type: 'artillery', x: 475, z: -428 },
      { name: 'Right-Wing Horse Battery', type: 'artillery', x: 660, z: -434 },
      // Coalition Command Staff — 2 Marshals
      { name: 'Kutuzov & Imperial Staff', type: 'general', x: 110, z: -372 },
      { name: 'Prince Bagration & Staff', type: 'general', x: -240, z: -372 },
    ];

    const createAll = (
      specs: { name: string; type: UnitType; x: number; z: number }[],
      faction: Faction,
      yaw: number
    ) => {
      for (const sp of specs) {
        const dry = this.ensureDrySpawn(sp.x, sp.z);
        const reg = this.createRegiment(
          regId++,
          sp.name,
          faction,
          sp.type,
          dry.x,
          dry.z,
          yaw,
          () => horseIdx++,
          () => cannonIdx++
        );
        this.regiments.push(reg);
        this.regByIdMap.set(reg.id, reg);
      }
    };

    createAll(frenchSpecs, 'french', Math.PI);
    createAll(coalitionSpecs, 'coalition', 0);

    // Mark 6 flanking historical reinforcement brigades per side as off-map Reserves (arrive at 40s!)
    const frenchReinf = this.regiments.filter(
      (r) =>
        r.faction === 'french' &&
        (r.name.includes('14th Line') ||
          r.name.includes('Oudinot') ||
          r.name.includes('108th Reserve') ||
          r.name.includes('Chasseurs à Cheval') ||
          r.name.includes('Empress Dragoons') ||
          r.name.includes('2nd Red Lancers'))
    );
    const coalReinf = this.regiments.filter(
      (r) =>
        r.faction === 'coalition' &&
        (r.name.includes('Podolia') ||
          r.name.includes('Hungarian') ||
          r.name.includes('Prussian Reserve') ||
          r.name.includes('Austrian Dragoons') ||
          r.name.includes('Lichtenstein') ||
          r.name.includes('Hesse-Homburg'))
    );
    frenchReinf.forEach((r, idx) => {
      r.inReserve = true;
      const sideX = idx % 2 === 0 ? -770 : 770;
      r.center.set(sideX, 0, 250 + Math.floor(idx / 2) * 58);
      this.snapSoldiersToFormation(r);
      r.flagGroup.visible = false;
    });
    coalReinf.forEach((r, idx) => {
      r.inReserve = true;
      const sideX = idx % 2 === 0 ? -770 : 770;
      r.center.set(sideX, 0, -250 - Math.floor(idx / 2) * 58);
      this.snapSoldiersToFormation(r);
      r.flagGroup.visible = false;
    });

    this.frenchTotal = this.allSoldiers.filter((s) => s.faction === 'french').length;
    this.coalitionTotal = this.allSoldiers.filter((s) => s.faction === 'coalition').length;

    this.buildInstancedMeshes(horseIdx, cannonIdx);
    this.syncInstancedMeshes();
  }

  private getUnitCountForScale(type: UnitType, faction: Faction): number {
    const isEmperorAI =
      this.aiDifficulty === 'emperor' && faction !== this.playerFaction && type !== 'artillery';
    const aiBonus = isEmperorAI ? 1.15 : 1.0;

    let base: number;
    if (this.armyScale === 'standard') {
      // 80 Formations · ~6,500 soldiers & 128 cannons!
      base = type === 'infantry' ? 112 : type === 'cavalry' ? 64 : type === 'general' ? 36 : 32;
    } else if (this.armyScale === 'epic') {
      // 80 Formations · ~14,000+ soldiers & 128 cannons (colossal grand-corps scale!)
      base = type === 'infantry' ? 260 : type === 'cavalry' ? 132 : type === 'general' ? 60 : 32;
    } else {
      // Grand Armée default: 80 Formations · ~10,000 soldiers & 128 cannons!
      base = type === 'infantry' ? 180 : type === 'cavalry' ? 96 : type === 'general' ? 48 : 32;
    }
    return Math.round(base * aiBonus);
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

    const totalMen = this.getUnitCountForScale(type, faction);
    const isMounted = type === 'cavalry' || type === 'general';
    const hpPerMan =
      type === 'general' ? 230 : type === 'cavalry' ? 185 : type === 'artillery' ? 75 : 100;
    const speed =
      type === 'general' ? 13.0 : type === 'cavalry' ? 13.8 : type === 'artillery' ? 2.8 : 4.4;
    const range = type === 'artillery' ? 345 : type === 'infantry' ? 98 : 12;

    const soldiers: SoldierData[] = [];
    for (let i = 0; i < totalMen; i++) {
      const s: SoldierData = {
        soldierIndex: this.allSoldiers.length,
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
        slopePitch: 0,
        hp: hpPerMan,
        maxHp: hpPerMan,
        alive: true,
        deadSettled: false,
        wasHidden: false,
        fallProgress: 0,
        fallDir: yaw,
        knockVel: new THREE.Vector3(),
        knockSpin: 0,
        animPhase: Math.random() * Math.PI * 2,
        muzzleFlashTimer: 0,
        attackAnimTimer: 0,
        hitRecoilTimer: 0,
        horseRearTimer: 0,
        duelTarget: null,
        duelCooldown: Math.random() * 0.6,
        cannonCycle: 1,
        cannonFlashTimer: 0,
        horseIndex: isMounted ? allocHorse() : -1,
        cannonIndex: type === 'artillery' && i < 8 ? allocCannon() : -1,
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
      squareReadiness: 0,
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
      targetBridgeId: null,
      pendingBridgeBuild: null,
      pendingBridgeBlowId: null,
      selected: false,
      aliveCount: soldiers.length,
      maxCount: soldiers.length,
      killsInflicted: 0,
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
      currentSpeed: 0,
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
    const dryCenter = this.pushToDryShore(reg.center.x, reg.center.z);
    reg.center.x = dryCenter.x;
    reg.center.z = dryCenter.z;
    reg.center.y = this.getWalkableY(reg.center.x, reg.center.z);

    const cosY = Math.cos(reg.facingYaw);
    const sinY = Math.sin(reg.facingYaw);
    for (const s of reg.soldiers) {
      if (!s.alive) continue;
      let sx = reg.center.x + s.slotX * cosY + s.slotZ * sinY;
      let sz = reg.center.z - s.slotX * sinY + s.slotZ * cosY;
      if (this.terrain.isDeepWater(sx, sz) && !this.environment.getBridgeDeckAt(sx, sz)) {
        const dry = this.pushToDryShore(sx, sz);
        sx = dry.x;
        sz = dry.z;
      }
      s.pos.x = sx;
      s.pos.z = sz;
      s.pos.y = this.getWalkableY(s.pos.x, s.pos.z);
      s.yaw = reg.facingYaw + s.slotYawOffset;
      s.slopePitch = 0;
    }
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
      // 8-Gun Grand Napoleonic Battery (32 artillerists, 4 crew per cannon!)
      reg.soldiers.forEach((s, idx) => {
        const gunCol = idx % 8;
        const crewRank = Math.floor(idx / 8);
        s.slotX = (gunCol - 3.5) * 8.2 + (crewRank % 2 === 0 ? -1.3 : 1.3);
        s.slotZ = crewRank < 2 ? -2.0 : -3.8;
        s.slotYawOffset = 0;
      });
      return;
    }

    if (reg.type === 'cavalry' || reg.type === 'general') {
      const cavRanks = n > 90 ? 4 : 3;
      const cols = reg.formation === 'column' ? 6 : Math.min(24, Math.ceil(n / cavRanks));
      const rows = Math.ceil(n / cols);
      reg.soldiers.forEach((s, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        s.slotX = (c - (cols - 1) * 0.5) * 3.15;
        s.slotZ = (r - (rows - 1) * 0.5) * 4.0;
        s.slotYawOffset = 0;
      });
      return;
    }

    if (reg.formation === 'square') {
      const perSide = Math.ceil(n / 4);
      const ranks = n > 200 ? 4 : n > 135 ? 3 : 2;
      const alongCount = Math.max(2, Math.ceil(perSide / ranks));
      const halfSpan = Math.max(8, alongCount * 0.9);
      reg.soldiers.forEach((s, idx) => {
        const side = Math.floor(idx / perSide);
        const posInSide = idx % perSide;
        const rank = posInSide % ranks; // Multi-rank hollow square wall!
        const along = Math.floor(posInSide / ranks);
        const sideLen = Math.max(1, alongCount - 1);
        const t = (along / sideLen - 0.5) * 2 * halfSpan;
        const inset = rank * 1.5;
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
      // Loose Light Infantry Skirmish Cloud
      const cols = Math.ceil(n / 3);
      reg.soldiers.forEach((s, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        const jitterX = Math.sin(idx * 12.7) * 1.4;
        const jitterZ = Math.cos(idx * 9.3) * 2.1;
        s.slotRank = r;
        s.slotX = (c - (cols - 1) * 0.5) * 2.9 + jitterX;
        s.slotZ = (1 - r) * 4.2 + jitterZ;
        s.slotYawOffset = 0;
      });
    } else if (reg.formation === 'column') {
      const cols = n > 200 ? 14 : n > 135 ? 12 : 9;
      const rows = Math.ceil(n / cols);
      reg.soldiers.forEach((s, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        s.slotRank = r;
        s.slotX = (c - (cols - 1) * 0.5) * 1.85;
        s.slotZ = (r - (rows - 1) * 0.5) * 1.85;
        s.slotYawOffset = 0;
      });
    } else {
      // Authentic Multi-Rank Napoleonic Battalion Firing Line (front rank kneels when firing!)
      const rows = n > 210 ? 5 : n > 135 ? 4 : 3;
      const spacingX = n > 210 ? 1.52 : n > 140 ? 1.65 : 1.8;
      const cols = Math.ceil(n / rows);
      reg.soldiers.forEach((s, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        s.slotRank = r;
        s.slotX = (c - (cols - 1) * 0.5) * spacingX;
        s.slotZ = ((rows - 1) * 0.5 - r) * 1.88;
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

    const wheelGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.24, 8);
    wheelGeo.rotateZ(Math.PI * 0.5);
    this.cannonWheelMesh = new THREE.InstancedMesh(
      wheelGeo,
      makeMat('#473422', 0.92),
      cCount * 2
    );
    this.cannonWheelMesh.castShadow = true;
    this.cannonWheelMesh.frustumCulled = false;

    this.cannonFlashMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(1.15, 0),
      new THREE.MeshBasicMaterial({
        color: '#ffaa38',
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      cCount
    );
    this.cannonFlashMesh.frustumCulled = false;

    // Flat dark crimson/mud battlefield casualty ground stains beneath fallen soldiers!
    const bloodGeo = new THREE.CylinderGeometry(0.95, 1.05, 0.05, 7);
    const bloodMat = new THREE.MeshStandardMaterial({
      color: '#5a1816',
      roughness: 0.96,
      transparent: true,
      opacity: 0.78,
      flatShading: true,
      depthWrite: false,
    });
    this.sky.applyHeightFog(bloodMat);
    this.bloodPoolMesh = new THREE.InstancedMesh(bloodGeo, bloodMat, count);
    this.bloodPoolMesh.frustumCulled = false;

    // Hide all blood pools initially
    this.dummy.position.set(0, -999, 0);
    this.dummy.scale.setScalar(0.001);
    this.dummy.updateMatrix();
    for (let i = 0; i < count; i++) this.bloodPoolMesh.setMatrixAt(i, this.dummy.matrix);
    this.bloodPoolMesh.instanceMatrix.needsUpdate = true;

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
      this.cannonWheelMesh,
      this.cannonFlashMesh,
      this.bloodPoolMesh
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
    this.sound.playBattleStartFanfare();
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

  public selectRegimentsByType(type: UnitType, additive = false): void {
    if (!additive) this.clearSelection();
    for (const r of this.regiments) {
      if (
        r.faction === this.playerFaction &&
        r.type === type &&
        r.aliveCount > 0 &&
        !r.routing &&
        !r.inReserve
      ) {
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
        const wasSquare = r.formation === 'square';
        r.formation = formation;
        if (formation === 'square') {
          if (!wasSquare) {
            r.squareReadiness = this.deploymentPhase ? 1 : 0;
            if (!this.deploymentPhase) {
              this.onCallout?.('FORMING SQUARE...', r.center, '#f3d27d');
            }
          }
        } else {
          r.squareReadiness = 0;
        }
        this.applyFormationSlots(r);
        if (this.deploymentPhase) this.snapSoldiersToFormation(r);
      });
    }
    if (this.deploymentPhase) this.syncInstancedMeshes();
    this.sound.playFormationDrums(formation === 'square');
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

    if (faction === 'french') {
      this.rallyCooldownFrench =
        faction !== this.playerFaction && this.aiDifficulty === 'emperor' ? 15 : 22;
    } else {
      this.rallyCooldownCoalition =
        faction !== this.playerFaction && this.aiDifficulty === 'emperor' ? 16 : 24;
    }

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

    const segments = 25;
    for (let i = 0; i < segments; i++) {
      const u = i / (segments - 1) - 0.5; // -0.5 .. +0.5
      // Curved lunette redoubt wrapping around the 8-gun battery's flanks
      const localX = u * 70;
      const wingCurve = u * u * 22;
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
        const dry = this.pushToDryShore(tx, tz);
        r.center.set(dry.x, this.getWalkableY(dry.x, dry.z), dry.z);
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
        r.targetBridgeId = null;
        r.pendingBridgeBuild = null;
        r.pendingBridgeBlowId = null;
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
        const dry = this.pushToDryShore(tx, tz);
        r.center.set(dry.x, this.getWalkableY(dry.x, dry.z), dry.z);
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

    // Allow right-clicking directly on an intact bridge with selected Artillery (or Grenadiers!) to destroy it!
    const clickedBridge = this.environment.getBridgeAtPoint(worldPt.x, worldPt.z, 18);
    if (clickedBridge && clickedBridge.intact) {
      const selArt = selected.filter((r) => r.type === 'artillery');
      if (selArt.length > 0 && selArt.length === selected.length) {
        for (const bat of selArt) {
          bat.order = 'attack';
          bat.shotType = 'round';
          bat.targetRegimentId = null;
          bat.targetBridgeId = clickedBridge.id;
          bat.moveTarget.set(clickedBridge.x, clickedBridge.deckY, clickedBridge.z);
        }
        this.refreshOrderLines();
        this.onCallout?.(
          'ARTILLERY BOMBARDING BRIDGE!',
          new THREE.Vector3(clickedBridge.x, clickedBridge.deckY + 5, clickedBridge.z),
          '#ffb84d'
        );
        this.sound.playOrderCue(true);
        return;
      }
      const selGren = selected.filter((r) => this.isGrenadier(r));
      if (selGren.length > 0 && selGren.length === selected.length) {
        const g = selGren[0];
        if (Math.hypot(g.center.x - clickedBridge.x, g.center.z - clickedBridge.z) <= 140) {
          this.launchGrenadierBridgeVolley(g, clickedBridge, camera ? camera.position : g.center);
        } else {
          const bankA = this.getBridgeBankPoint(clickedBridge, -1);
          const bankB = this.getBridgeBankPoint(clickedBridge, 1);
          const dest =
            Math.hypot(g.center.x - bankA.x, g.center.z - bankA.z) <
            Math.hypot(g.center.x - bankB.x, g.center.z - bankB.z)
              ? bankA
              : bankB;
          g.order = 'move';
          g.targetRegimentId = null;
          g.targetBridgeId = null;
          g.pendingBridgeBuild = null;
          g.pendingBridgeBlowId = clickedBridge.id;
          g.moveTarget.set(dest.x, this.terrain.getHeightAt(dest.x, dest.z), dest.z);
          this.refreshOrderLines();
          this.onCallout?.(
            'GRENADIERS ADVANCING TO BLOW BRIDGE!',
            new THREE.Vector3(clickedBridge.x, clickedBridge.deckY + 5, clickedBridge.z),
            '#ff7b3b'
          );
          this.sound.playOrderCue(true);
        }
        return;
      }
    }

    if (enemyTarget) {
      let hasChargingCav = false;
      for (const r of selected) {
        const tgt = enemyTarget;
        if (r.type === 'cavalry' || r.type === 'general') hasChargingCav = true;
        this.dispatchOrderWithCourier(r, () => {
          r.order = r.type === 'cavalry' || r.type === 'general' ? 'charge' : 'attack';
          r.targetRegimentId = tgt.id;
          r.targetBridgeId = null;
          r.pendingBridgeBuild = null;
          r.pendingBridgeBlowId = null;
          r.desiredFacingYaw = null;
          r.moveTarget.copy(tgt.center);
        });
      }
      this.refreshOrderLines();
      if (hasChargingCav) this.sound.playChargeHorn();
      else this.sound.playOrderCue(true);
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
        r.targetBridgeId = null;
        r.pendingBridgeBuild = null;
        r.pendingBridgeBlowId = null;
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
    this.sound.playChargeHorn();
  }

  public issueHoldOrder(): void {
    const selected = this.regiments.filter(
      (r) => r.faction === this.playerFaction && r.selected && r.aliveCount > 0 && !r.routing
    );
    if (selected.length === 0) return;
    for (const r of selected) {
      r.order = 'hold';
      r.targetRegimentId = null;
      r.targetBridgeId = null;
      r.pendingBridgeBuild = null;
      r.pendingBridgeBlowId = null;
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
      this.updateBridges(simDt, cameraPos);

      this.aiDecisionTimer -= simDt;
      if (this.aiDecisionTimer <= 0) {
        this.updateAICommander();
        this.aiDecisionTimer =
          this.aiDifficulty === 'emperor' ? 0.65 : this.aiDifficulty === 'marshal' ? 1.0 : 1.75;
      }

      this.simFrame++;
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
   * Grand-Marshal Combined-Arms AI Commander (Commander / Marshal / Emperor):
   * - Mobile Artillery: advances onto ridges into 300m firing range BEFORE entrenching, switches to
   *   Canister at close range, shells bridges underneath crossing player troops, targets Squares & Ice!
   * - Flanking Cavalry: avoids closed Squares, sweeps wide around flanks to crush enemy rear/artillery,
   *   intercepts enemy flankers, and hunts down routing units to shatter them!
   * - Combined-Arms Infantry: Light troops deploy in Skirmish, main line marches fast in Column then
   *   deploys into Line for focused volleys, contests ALL towns/redoubts, forms proactive anti-cavalry
   *   Squares, builds pontoon bridges if all bridges are blown, and launches Guard Reserve counter-charges!
   * - Dual-Marshal Aura: spreads Generals across Left & Right wings and triggers smart Rally!
   */
  private updateAICommander(): void {
    const aiFaction: Faction = this.playerFaction === 'french' ? 'coalition' : 'french';
    const isHard = this.aiDifficulty === 'marshal' || this.aiDifficulty === 'emperor';
    const isEmperor = this.aiDifficulty === 'emperor';

    const aiRegs = this.regiments.filter(
      (r) => r.faction === aiFaction && r.aliveCount > 0 && !r.inReserve
    );
    const playerRegs = this.regiments.filter(
      (r) => r.faction !== aiFaction && r.aliveCount > 0 && !r.inReserve
    );
    if (aiRegs.length === 0 || playerRegs.length === 0) return;

    // 1. Smart General Rally (triggers when routing OR when multiple brigades are wavering!)
    let routingFriendly = 0;
    let waveringFriendly = 0;
    for (const r of aiRegs) {
      if (r.routing && !r.shattered) routingFriendly++;
      else if (!r.routing && r.morale < 58) waveringFriendly++;
    }
    if (routingFriendly >= 1 || (isHard && waveringFriendly >= 3)) {
      this.triggerGeneralRally(aiFaction);
    }

    // Check if an intact bridge has player troops crossing it right now (prime artillery target!)
    let occupiedBridge: Bridge | null = null;
    if (isHard) {
      for (const b of this.environment.bridges) {
        if (!b.intact || b.buildProgress < 0.95) continue;
        const enemyOnBridge = playerRegs.some(
          (p) => Math.hypot(p.center.x - b.x, p.center.z - b.z) < b.length * 0.65
        );
        if (enemyOnBridge) {
          occupiedBridge = b;
          break;
        }
      }
    }

    // Check if ALL bridges across the river are destroyed — if so, dispatch AI engineers to build a pontoon!
    const hasRiver = this.terrain.activeRivers.length > 0;
    const intactBridges = this.environment.bridges.filter((b) => b.intact);
    let aiNeedsPontoon = hasRiver && intactBridges.length === 0;

    // Split AI Generals across Left & Right flanks for maximum 130m morale aura coverage
    const aiGenerals = aiRegs.filter((r) => r.type === 'general' && !r.routing);
    const activeInf = aiRegs.filter((r) => r.type === 'infantry' && !r.routing);
    aiGenerals.forEach((gen, gIdx) => {
      const wingInf = activeInf.filter((inf) => (gIdx === 0 ? inf.center.x >= -60 : inf.center.x < -60));
      const pool = wingInf.length > 0 ? wingInf : activeInf;
      if (pool.length > 0) {
        let ax = 0;
        let az = 0;
        for (const u of pool) {
          ax += u.center.x;
          az += u.center.z;
        }
        ax /= pool.length;
        az /= pool.length;
        const offsetZ = aiFaction === 'coalition' ? -46 : 46;
        gen.order = 'move';
        gen.targetRegimentId = null;
        gen.moveTarget.set(
          THREE.MathUtils.clamp(ax, -820, 820),
          this.terrain.getHeightAt(ax, az + offsetZ),
          THREE.MathUtils.clamp(az + offsetZ, -820, 820)
        );
      }
    });

    // Compute player army center & weakest flank for coordinated envelopment & Guard counter-attack
    let pAvgX = 0;
    let pAvgZ = 0;
    for (const p of playerRegs) {
      pAvgX += p.center.x;
      pAvgZ += p.center.z;
    }
    pAvgX /= playerRegs.length;
    pAvgZ /= playerRegs.length;

    const aiArt = aiRegs.filter((r) => r.type === 'artillery' && !r.routing);
    const playerCav = playerRegs.filter((r) => (r.type === 'cavalry' || r.type === 'general') && !r.routing);
    const playerInf = playerRegs.filter((r) => r.type === 'infantry' && !r.routing);
    const playerArt = playerRegs.filter((r) => r.type === 'artillery' && !r.routing);
    const playerRouting = playerRegs.filter((r) => r.routing && !r.shattered);

    // ─── ARTILLERY DOCTRINE: ROLL INTO RANGE FIRST, THEN ENTRENCH & FOCUS HIGH-VALUE TARGETS! ───
    let bridgeShellers = 0;
    for (const r of aiArt) {
      const nearestEnemy = this.findNearestEnemyRegiment(r);
      if (!nearestEnemy) continue;
      const nearDist = r.center.distanceTo(nearestEnemy.center);

      // 1. Close-range emergency Canister Shot!
      if (nearDist < 120) {
        r.targetBridgeId = null;
        r.shotType = 'canister';
        r.order = 'attack';
        r.targetRegimentId = nearestEnemy.id;
        continue;
      }

      // 2. Shell a bridge loaded with crossing player brigades from up to 620m!
      if (
        occupiedBridge &&
        bridgeShellers < 2 &&
        Math.hypot(occupiedBridge.x - r.center.x, occupiedBridge.z - r.center.z) <= 620
      ) {
        r.shotType = 'round';
        r.order = 'attack';
        r.targetRegimentId = null;
        r.targetBridgeId = occupiedBridge.id;
        bridgeShellers++;
        continue;
      }

      r.targetBridgeId = null;
      r.shotType = 'round';

      // 3. Pick highest-value enemy target within cannon reach (Frozen Pond > Square > Wavering Inf > Artillery > Nearest)
      const maxReach = r.center.y > 24 ? r.range * 1.18 : r.range;
      const inRangeEnemies = playerRegs.filter(
        (p) => !p.routing && r.center.distanceTo(p.center) <= maxReach
      );

      if (inRangeEnemies.length === 0) {
        // OUT OF RANGE! Unlimber barriers and roll forward onto ridge within firing range!
        if (r.entrenched) this.clearBarrier(r);
        r.order = 'attack';
        r.targetRegimentId = nearestEnemy.id;
        continue;
      }

      // In firing range! Now entrench behind terrain-hugging earthworks!
      if (!r.entrenched) this.deployBarrier(r);

      const pondTgt = inRangeEnemies.find((p) => p.onFrozenPond);
      const squareTgt = inRangeEnemies.find((p) => p.formation === 'square');
      const denseInfTgt = inRangeEnemies
        .filter((p) => p.type === 'infantry')
        .sort((a, b) => b.aliveCount - a.aliveCount)[0];
      const artTgt = inRangeEnemies.find((p) => p.type === 'artillery');

      const chosen = pondTgt ?? squareTgt ?? denseInfTgt ?? artTgt ?? inRangeEnemies[0];
      r.order = 'attack';
      r.targetRegimentId = chosen.id;
    }

    // ─── CAVALRY CORPS DOCTRINE: COUNTER-SCREEN, AVOID SQUARES, WIDE FLANKING & ROUT PURSUIT! ───
    const aiCav = aiRegs.filter((r) => r.type === 'cavalry' && !r.routing);
    aiCav.forEach((r, cIdx) => {
      // 1. First 2 light squadrons intercept player cavalry threatening AI batteries!
      if (cIdx < 2 && aiArt.length > 0) {
        const threatCav = playerCav.find((pc) =>
          aiArt.some((bat) => pc.center.distanceTo(bat.center) < 185)
        );
        if (threatCav) {
          r.order = 'charge';
          r.targetRegimentId = threatCav.id;
          return;
        }
      }

      // 2. Light cavalry hunts routing player brigades to shatter them permanently!
      const isLightCav =
        r.name.includes('Hussar') ||
        r.name.includes('Lancer') ||
        r.name.includes('Cossack') ||
        r.name.includes('Uhlan') ||
        r.name.includes('Chasseur');
      if (isLightCav && playerRouting.length > 0) {
        const nearRout = playerRouting
          .slice()
          .sort((a, b) => a.center.distanceTo(r.center) - b.center.distanceTo(r.center))[0];
        if (nearRout && nearRout.center.distanceTo(r.center) < 280) {
          r.order = 'charge';
          r.targetRegimentId = nearRout.id;
          return;
        }
      }

      // 3. Pick vulnerable target: NEVER charge an infantry regiment with a closed Square!
      const nonSquareInf = playerInf.filter(
        (p) => !(p.formation === 'square' && p.squareReadiness >= 0.72)
      );
      const vulnerableTargets: Regiment[] = [
        ...playerArt,
        ...nonSquareInf.filter((p) => p.recentCombatTimer > 0 || p.morale < 65),
        ...nonSquareInf,
        ...playerCav,
      ];

      // Pick best flankable target weighted by proximity & vulnerability
      let bestTarget: Regiment | null = null;
      let bestScore = Infinity;
      for (const cand of vulnerableTargets) {
        const d = r.center.distanceTo(cand.center);
        let weight = d;
        if (cand.type === 'artillery') weight *= 0.62;
        else if (cand.formation === 'square' && cand.squareReadiness < 0.72) weight *= 0.55; // Catch forming squares!
        else if (cand.recentCombatTimer > 0) weight *= 0.72; // Smash engaged infantry from flank!
        else if (cand.morale < 55) weight *= 0.7;
        if (weight < bestScore) {
          bestScore = weight;
          bestTarget = cand;
        }
      }

      if (!bestTarget) {
        bestTarget = this.findNearestEnemyRegiment(r);
      }
      if (!bestTarget) return;

      // Wide Flank Maneuver: if still >135m away from an infantry/artillery target, sweep wide around the wing first!
      const dist = r.center.distanceTo(bestTarget.center);
      const wingSign = r.center.x >= pAvgX ? 1 : -1;
      const needsFlankSweep =
        isHard &&
        dist > 135 &&
        Math.abs(r.center.x - bestTarget.center.x) < 110 &&
        (bestTarget.type === 'artillery' || bestTarget.type === 'infantry');

      if (needsFlankSweep) {
        const flankX = THREE.MathUtils.clamp(bestTarget.center.x + wingSign * 165, -830, 830);
        const flankZ = THREE.MathUtils.clamp(
          (r.center.z + bestTarget.center.z) * 0.5,
          -830,
          830
        );
        r.order = 'move';
        r.targetRegimentId = null;
        r.moveTarget.set(flankX, this.terrain.getHeightAt(flankX, flankZ), flankZ);
      } else {
        r.order = 'charge';
        r.targetRegimentId = bestTarget.id;
      }
    });

    // ─── INFANTRY DOCTRINE: SKIRMISHERS, COLUMN->LINE, TOWN GARRISONS, REACTIVE SQUARES & GUARD PUSH! ───
    const squareReactDist = isEmperor ? 108 : isHard ? 94 : 74;
    const cityAssignments = new Map<string, number>();

    for (const r of activeInf) {
      if (r.pendingBridgeBuild) continue;

      // Build pontoon bridge automatically if all bridges are blown and river blocks advance!
      if (aiNeedsPontoon && r.center.distanceTo(new THREE.Vector3(pAvgX, 0, pAvgZ)) > 160) {
        const snap = this.terrain.getNearestRiverCrossing(r.center.x, r.center.z);
        if (snap) {
          aiNeedsPontoon = false;
          const bankA = {
            x: snap.x - Math.sin(snap.angle) * snap.spanLength * 0.56,
            z: snap.z - Math.cos(snap.angle) * snap.spanLength * 0.56,
          };
          const bankB = {
            x: snap.x + Math.sin(snap.angle) * snap.spanLength * 0.56,
            z: snap.z + Math.cos(snap.angle) * snap.spanLength * 0.56,
          };
          const dest =
            Math.hypot(r.center.x - bankA.x, r.center.z - bankA.z) <
            Math.hypot(r.center.x - bankB.x, r.center.z - bankB.z)
              ? bankA
              : bankB;
          r.order = 'move';
          r.targetRegimentId = null;
          r.pendingBridgeBuild = {
            x: snap.x,
            z: snap.z,
            angle: snap.angle,
            spanLength: snap.spanLength,
          };
          r.moveTarget.set(dest.x, this.terrain.getHeightAt(dest.x, dest.z), dest.z);
          continue;
        }
      }

      const isLight =
        r.name.includes('Voltigeur') ||
        r.name.includes('Tirailleur') ||
        r.name.includes('Jäger') ||
        r.name.includes('Chasseur');
      const isEliteGuard =
        r.name.includes('Old Guard') ||
        r.name.includes('Imperial Reserve') ||
        r.name.includes('Pavlovsky') ||
        r.name.includes('Izmailovsky') ||
        r.name.includes('Middle Guard');

      // 1. Reactive Anti-Cavalry Square (checks nearest approaching enemy cavalry!)
      const nearestCav = this.findNearestEnemyRegiment(r, 'cavalry');
      const cavDist = nearestCav ? r.center.distanceTo(nearestCav.center) : Infinity;
      const underCavThreat = !!nearestCav && cavDist < squareReactDist && !r.inCity && !isLight;

      if (underCavThreat) {
        if (r.formation !== 'square') {
          r.formation = 'square';
          r.squareReadiness = 0;
          this.applyFormationSlots(r);
        }
        r.order = 'hold';
        r.targetRegimentId = nearestCav.id;
        continue;
      }

      // 2. Hold Elite Imperial Guard in tight reserve for first 20s, then launch coordinated breakthrough charge!
      const nearestEnemy = this.findNearestEnemyRegiment(r);
      const nearestDist = nearestEnemy ? r.center.distanceTo(nearestEnemy.center) : Infinity;

      if (isEliteGuard && this.battleElapsed < 20 && nearestDist > 135) {
        if (r.formation !== 'column') {
          r.formation = 'column';
          r.squareReadiness = 0;
          this.applyFormationSlots(r);
        }
        r.order = 'hold';
        continue;
      }

      // 3. Contest strategic Towns & Redoubts (up to 2 battalions per city zone!)
      let assignedCity: (typeof this.environment.cityZones)[0] | null = null;
      if (!isEliteGuard && this.environment.cityZones.length > 0) {
        for (const cz of this.environment.cityZones) {
          const count = cityAssignments.get(cz.id) ?? 0;
          if (count < 2 && r.center.distanceTo(cz.center) < 340) {
            cityAssignments.set(cz.id, count + 1);
            assignedCity = cz;
            break;
          }
        }
      }

      if (assignedCity && !r.inCity && nearestDist > 110) {
        if (r.formation !== 'column') {
          r.formation = 'column';
          r.squareReadiness = 0;
          this.applyFormationSlots(r);
        }
        r.order = 'move';
        r.targetRegimentId = null;
        r.moveTarget.copy(assignedCity.center);
        continue;
      }

      // 4. Choose focused target (prioritize wavering / weakened enemies within 165m to break their morale!)
      let focusTarget = nearestEnemy;
      if (isHard && nearestEnemy) {
        let bestTgtScore = Infinity;
        for (const p of playerRegs) {
          if (p.routing) continue;
          const d = r.center.distanceTo(p.center);
          if (d > 260 && d > nearestDist + 80) continue;
          let sc = d;
          if (p.morale < 55) sc *= 0.68;
          if (p.aliveCount < p.maxCount * 0.55) sc *= 0.78;
          if (p.type === 'artillery') sc *= 0.8;
          if (sc < bestTgtScore) {
            bestTgtScore = sc;
            focusTarget = p;
          }
        }
      }

      if (!focusTarget) continue;
      const tgtDist = r.center.distanceTo(focusTarget.center);

      // 5. Smart Napoleonic Formation Doctrine:
      // - Light Infantry -> Skirmish cloud (-50% hits taken, +28% range!)
      // - Elite Guard counter-attack -> Bayonet Column Charge into weakened enemies!
      // - Main Line -> Fast Column while advancing (>132m), deploy into crisp Firing Line (<=132m)!
      const desiredForm: FormationType = isLight
        ? 'skirmish'
        : isEliteGuard && this.battleElapsed >= 20 && (focusTarget.morale < 65 || tgtDist > 90)
          ? 'column'
          : tgtDist > 132
            ? 'column'
            : 'line';

      if (r.formation !== desiredForm) {
        r.formation = desiredForm;
        r.squareReadiness = 0;
        this.applyFormationSlots(r);
      }

      if (isEliteGuard && desiredForm === 'column' && tgtDist < 120 && focusTarget.morale < 68) {
        r.order = 'charge';
      } else {
        r.order = 'attack';
      }
      r.targetRegimentId = focusTarget.id;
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
        for (const zone of this.environment.cityZones) {
          if (Math.hypot(r.center.x - zone.center.x, r.center.z - zone.center.z) <= zone.radius) {
            r.inCity = true;
            r.cityName = zone.name;
            break;
          }
        }
      }

      r.inForest = false;
      for (const f of this.environment.forestZones) {
        if (Math.hypot(r.center.x - f.center.x, r.center.z - f.center.z) <= f.radius) {
          r.inForest = true;
          break;
        }
      }

      r.inBrook = this.terrain.isInGoldbachBrook(r.center.x, r.center.z);
      r.onFrozenPond =
        this.terrain.isOnFrozenPond(r.center.x, r.center.z) && r.center.y < -0.5;

      const nearGeneral = this.isNearFriendlyGeneral(r);

      // ─── ROUTING / RALLYING BEHAVIOR (AVOIDS WATER & FLEES ALONG DRY LAND/BRIDGES) ───
      if (r.routing) {
        r.order = 'rout';
        const fleeZ = r.faction === 'french' ? 920 : -920;
        const dz = fleeZ - r.center.z;
        const fleeSpd = r.speed * 1.2;
        const stepZ = Math.sign(dz) * Math.min(Math.abs(dz), fleeSpd * dt);
        const candZ = r.center.z + stepZ;
        if (!this.terrain.isDeepWater(r.center.x, candZ) || this.environment.getBridgeDeckAt(r.center.x, candZ)) {
          r.center.z = candZ;
        } else {
          // Slide sideways along dry bank toward nearest intact bridge or open flank
          const slideDir = r.center.x >= 0 ? 1 : -1;
          const candX = THREE.MathUtils.clamp(r.center.x + slideDir * fleeSpd * dt, -880, 880);
          if (!this.terrain.isDeepWater(candX, r.center.z)) {
            r.center.x = candX;
          }
        }
        r.facingYaw = r.faction === 'french' ? 0 : Math.PI;
        r.center.y = this.getWalkableY(r.center.x, r.center.z);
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

        this.stepSoldiersToSlots(r, fleeSpd * 1.4, dt, null, cameraPos);
        continue;
      }

      // Advance Square formation readiness (~4.75 real seconds at 1x to close solidly!)
      if (r.formation === 'square') {
        if (r.squareReadiness < 1) {
          const prev = r.squareReadiness;
          r.squareReadiness = Math.min(1, r.squareReadiness + dt / 2.8);
          if (prev < 0.85 && r.squareReadiness >= 0.85 && r.faction === this.playerFaction) {
            this.onCallout?.('SQUARE FORMED!', r.center, '#7ef5e8');
          }
        }
      } else {
        r.squareReadiness = 0;
      }

      // Passive morale recovery (boosted inside General's 130m Command Aura!)
      const maxMorale = r.type === 'general' ? 130 : 100;
      if (r.morale < maxMorale && r.aliveCount > r.maxCount * 0.25) {
        r.morale = Math.min(maxMorale, r.morale + dt * (nearGeneral ? 3.8 : 1.2));
      }

      // Execute pending engineer bridge build or demolition once regiment arrives at the river!
      if (r.pendingBridgeBuild) {
        const snap = r.pendingBridgeBuild;
        if (Math.hypot(r.center.x - snap.x, r.center.z - snap.z) <= 115) {
          const overlap = this.environment.bridges.some(
            (b) => b.intact && Math.hypot(b.x - snap.x, b.z - snap.z) < 48
          );
          if (!overlap) {
            const nb = this.environment.createPontoonBridge(
              snap.x,
              snap.z,
              snap.angle,
              snap.spanLength,
              false
            );
            this.onCallout?.(
              'SAPPERS BUILDING PONTOON BRIDGE...',
              new THREE.Vector3(nb.x, nb.deckY + 4, nb.z),
              '#7ef5e8'
            );
          }
          r.pendingBridgeBuild = null;
          r.order = 'hold';
        }
      }

      if (r.pendingBridgeBlowId !== null) {
        const b = this.environment.bridges.find((o) => o.id === r.pendingBridgeBlowId);
        const trigDist = this.isGrenadier(r) ? 140 : 95;
        if (!b || !b.intact) {
          r.pendingBridgeBlowId = null;
        } else if (Math.hypot(r.center.x - b.x, r.center.z - b.z) <= trigDist) {
          if (b.riggedTimer <= 0) {
            if (this.isGrenadier(r)) {
              this.launchGrenadierBridgeVolley(r, b, cameraPos);
            } else {
              b.riggedTimer = 1.1;
              b.fuseMarker.visible = true;
              this.onCallout?.(
                'SAPPERS LIT FUSE! BLOWING BRIDGE...',
                new THREE.Vector3(b.x, b.deckY + 4, b.z),
                '#ff6b4a'
              );
              this.sound.playOrderCue(true);
            }
          }
          r.pendingBridgeBlowId = null;
          r.order = 'hold';
        }
      }

      let targetBridge: Bridge | null = null;
      if (r.type === 'artillery' && r.targetBridgeId !== null) {
        const b = this.environment.bridges.find((o) => o.id === r.targetBridgeId && o.intact) ?? null;
        if (b) targetBridge = b;
        else r.targetBridgeId = null;
      }

      let targetReg =
        r.targetRegimentId !== null
          ? this.regiments.find((o) => o.id === r.targetRegimentId && o.aliveCount > 0) ?? null
          : null;

      if ((r.order === 'attack' || r.order === 'charge') && !targetReg && !targetBridge) {
        targetReg = this.findNearestEnemyRegiment(r);
        r.targetRegimentId = targetReg ? targetReg.id : null;
      }

      const autoEnemy = targetReg ?? this.findNearestEnemyRegiment(r);

      let wantsMove = false;
      let goalX = r.center.x;
      let goalZ = r.center.z;

      if (targetBridge && r.type === 'artillery') {
        // Extended siege range (650m) so rear-ridge cannons can shell bridges from far away without moving!
        const d = Math.hypot(targetBridge.x - r.center.x, targetBridge.z - r.center.z);
        if (d > 640 && !r.entrenched) {
          wantsMove = true;
          goalX = targetBridge.x;
          goalZ = targetBridge.z;
        }
      } else if (r.order === 'move') {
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
        // Bulletproof 3-Stage Bridge Crossing: Approach Dry Near-Bank Apron -> Cross Straight Over Deck -> Exit Far Bank!
        let steerX = goalX;
        let steerZ = goalZ;
        const rawDx = goalX - r.center.x;
        const rawDz = goalZ - r.center.z;
        const rawD = Math.hypot(rawDx, rawDz);

        const currentBridgeHit = this.environment.getBridgeDeckAt(r.center.x, r.center.z);
        if (currentBridgeHit && rawD > 12) {
          // Already on a bridge deck: stay locked straight down the bridge centerline until clear of far bank!
          const b = currentBridgeHit.bridge;
          const exitPlus = this.getBridgeBankPoint(b, 1, 0.62);
          const exitMinus = this.getBridgeBankPoint(b, -1, 0.62);
          const dPlus = Math.hypot(goalX - exitPlus.x, goalZ - exitPlus.z);
          const dMinus = Math.hypot(goalX - exitMinus.x, goalZ - exitMinus.z);
          const chosenExit = dPlus < dMinus ? exitPlus : exitMinus;
          const distToExit = Math.hypot(chosenExit.x - r.center.x, chosenExit.z - r.center.z);
          if (distToExit > 8) {
            steerX = chosenExit.x;
            steerZ = chosenExit.z;
          }
        } else if (rawD > 10 && this.segmentHitsWater(r.center.x, r.center.z, goalX, goalZ, 440)) {
          const bestBridge = this.findBestBridgeForPath(r.center.x, r.center.z, goalX, goalZ);
          if (bestBridge) {
            const bankPlus = this.getBridgeBankPoint(bestBridge, 1, 0.58);
            const bankMinus = this.getBridgeBankPoint(bestBridge, -1, 0.58);
            const dToPlus = Math.hypot(r.center.x - bankPlus.x, r.center.z - bankPlus.z);
            const dToMinus = Math.hypot(r.center.x - bankMinus.x, r.center.z - bankMinus.z);
            const nearBank = dToPlus < dToMinus ? bankPlus : bankMinus;
            const farBank = dToPlus < dToMinus ? bankMinus : bankPlus;
            const nearDist = Math.min(dToPlus, dToMinus);
            if (nearDist > 14) {
              steerX = nearBank.x;
              steerZ = nearBank.z;
            } else {
              // Squarely at bridge approach apron -> cross straight over bridge deck to far bank!
              steerX = farBank.x;
              steerZ = farBank.z;
            }
          }
        }

        const dx = steerX - r.center.x;
        const dz = steerZ - r.center.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.1) {
          const dirX = dx / d;
          const dirZ = dz / d;
          // Smooth 14m-span physical grade curve (zero sudden triangle-seam speed jerks!)
          const slope = this.terrain.getDirectionalSlope(r.center.x, r.center.z, dirX, dirZ);
          const slopeMult =
            slope >= 0 ? 1 / (1 + slope * 2.05) : 1 + Math.min(0.22, -slope * 0.55);

          const chargeMult =
            r.order === 'charge'
              ? r.type === 'cavalry' || r.type === 'general'
                ? 1.45
                : 1.25
              : 1.0;
          const targetSpeed =
            r.speed *
            formSpeedMult *
            fatigueSpeedMult *
            forestSpeedMult *
            brookSpeedMult *
            slopeMult *
            chargeMult;

          // Smooth physical momentum / inertia acceleration!
          const accelRate = r.type === 'cavalry' || r.type === 'general' ? 3.8 : 4.8;
          r.currentSpeed = THREE.MathUtils.lerp(
            r.currentSpeed,
            targetSpeed,
            1 - Math.exp(-accelRate * dt)
          );

          const step = Math.min(d, r.currentSpeed * dt);
          const candX = THREE.MathUtils.clamp(r.center.x + dirX * step, -890, 890);
          const candZ = THREE.MathUtils.clamp(r.center.z + dirZ * step, -890, 890);

          // Prevent regiments from marching into water without a bridge; slide cleanly along dry shore if blocked!
          if (!this.terrain.isDeepWater(candX, candZ) || this.environment.getBridgeDeckAt(candX, candZ)) {
            r.center.x = candX;
            r.center.z = candZ;
          } else {
            const up = this.terrain.getUphillDir(candX, candZ);
            // Project desired movement onto the tangent parallel to the shoreline
            const dot = dirX * up.x + dirZ * up.z;
            const tanX = dirX - up.x * dot;
            const tanZ = dirZ - up.z * dot;
            const tanLen = Math.hypot(tanX, tanZ);
            if (tanLen > 0.15) {
              const sx = THREE.MathUtils.clamp(r.center.x + (tanX / tanLen) * step * 0.8, -890, 890);
              const sz = THREE.MathUtils.clamp(r.center.z + (tanZ / tanLen) * step * 0.8, -890, 890);
              if (!this.terrain.isDeepWater(sx, sz) || this.environment.getBridgeDeckAt(sx, sz)) {
                r.center.x = sx;
                r.center.z = sz;
              }
            }
          }

          const turnSpeed = r.type === 'infantry' && r.formation === 'line' ? 1.5 : 4.2;
          r.facingYaw = lerpAngle(r.facingYaw, Math.atan2(dx, dz), Math.min(1, dt * turnSpeed));

          // Smooth stamina drain while charging or climbing steep grades
          const drain =
            (r.order === 'charge' ? 5.0 : 1.3) + (slope > 0.05 ? slope * 14 : 0);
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
        // Smooth physical deceleration & stamina recovery while halted!
        r.currentSpeed = THREE.MathUtils.lerp(r.currentSpeed, 0, 1 - Math.exp(-6 * dt));
        r.stamina = Math.min(100, r.stamina + dt * 4.5);
        if (targetBridge && r.type === 'artillery') {
          const dx = targetBridge.x - r.center.x;
          const dz = targetBridge.z - r.center.z;
          r.facingYaw = lerpAngle(r.facingYaw, Math.atan2(dx, dz), Math.min(1, dt * 3.2));
        } else if (r.desiredFacingYaw !== null && r.order === 'hold' && (!autoEnemy || r.center.distanceTo(autoEnemy.center) > r.range * 1.15)) {
          r.facingYaw = lerpAngle(r.facingYaw, r.desiredFacingYaw, Math.min(1, dt * 2.5));
        } else if (autoEnemy && !r.entrenched) {
          const dx = autoEnemy.center.x - r.center.x;
          const dz = autoEnemy.center.z - r.center.z;
          const turnSpeed = r.type === 'infantry' && r.formation === 'line' ? 1.15 : 3.2;
          r.facingYaw = lerpAngle(r.facingYaw, Math.atan2(dx, dz), Math.min(1, dt * turnSpeed));
        }
      }

      const targetCenterY = this.getWalkableY(r.center.x, r.center.z);
      r.center.y = THREE.MathUtils.lerp(r.center.y, targetCenterY, 1 - Math.exp(-18 * dt));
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
        if (s.cannonFlashTimer > 0) s.cannonFlashTimer = Math.max(0, s.cannonFlashTimer - dt);
        if (s.cannonIndex >= 0 && s.cannonCycle < 1) {
          s.cannonCycle = Math.min(1, s.cannonCycle + dt / 4.2);
        }
      }

      const engagedEnemy =
        autoEnemy && autoEnemy.aliveCount > 0 && r.center.distanceTo(autoEnemy.center) <= 44
          ? autoEnemy
          : null;
      // Unify soldier catch-up speed with the regiment's real momentum so hills never cause lagging rubber-bands!
      const soldierFollowSpd = Math.max(r.currentSpeed * 1.48, r.speed * Math.max(1.38, formSpeedMult * 1.45));
      this.stepSoldiersToSlots(
        r,
        soldierFollowSpd,
        dt,
        engagedEnemy,
        cameraPos
      );

      // Combat firing & melee (continuous unlimited ammo — troops keep shooting all battle!)
      r.fireCooldown -= dt;
      if (targetBridge && r.type === 'artillery' && r.fireCooldown <= 0 && !wantsMove) {
        const bDist = Math.hypot(targetBridge.x - r.center.x, targetBridge.z - r.center.z);
        if (bDist <= 660) {
          r.revealedTimer = 6.0;
          this.fireArtilleryAtPoint(
            r,
            new THREE.Vector3(targetBridge.x, targetBridge.deckY, targetBridge.z),
            cameraPos,
            true
          );
          r.fireCooldown = 4.6 + Math.random() * 0.7;
        }
      } else if (autoEnemy && autoEnemy.aliveCount > 0) {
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
          dist <= 28
        ) {
          this.resolveCavalryChargeImpact(r, autoEnemy, cameraPos);
          r.chargeCooldown = 7.5;
          r.fireCooldown = 1.4;
        } else if (r.fireCooldown <= 0) {
          const isAI = r.faction !== this.playerFaction;
          const aiReloadMult =
            isAI && this.aiDifficulty === 'emperor'
              ? 0.82
              : isAI && this.aiDifficulty === 'marshal'
                ? 0.9
                : 1.0;

          if (r.type === 'artillery' && dist <= effRange && dist > 18 && !wantsMove) {
            r.revealedTimer = 6.0;
            if (r.shotType === 'canister' && dist <= 125) {
              this.fireCanisterSalvo(r, autoEnemy, cameraPos);
              r.fireCooldown = (4.5 + Math.random() * 0.7) * aiReloadMult;
            } else {
              this.fireArtillerySalvo(r, autoEnemy, cameraPos);
              r.fireCooldown = (5.4 + Math.random() * 1.0) * aiReloadMult;
            }
          } else if (r.type === 'infantry' && dist <= effRange && dist > 18) {
            r.revealedTimer = 5.5;
            this.fireMusketVolley(r, autoEnemy, cameraPos);
            r.fireCooldown = (4.0 + Math.random() * 0.8) * aiReloadMult;
          } else if (dist <= 26) {
            this.resolveMeleeClash(r, autoEnemy, cameraPos);
            r.fireCooldown = (r.type === 'cavalry' || r.type === 'general' ? 1.3 : 1.9) * aiReloadMult;
          }
        }
      }
    }
  }

  private stepSoldiersToSlots(
    r: Regiment,
    maxSpd: number,
    dt: number,
    engagedEnemy: Regiment | null,
    cameraPos: THREE.Vector3
  ): void {
    const cosY = Math.cos(r.facingYaw);
    const sinY = Math.sin(r.facingYaw);
    const isMounted = r.type === 'cavalry' || r.type === 'general';
    const enemySoldiers = engagedEnemy ? engagedEnemy.soldiers : null;
    const enemyLen = enemySoldiers ? enemySoldiers.length : 0;
    const canDuel =
      !!engagedEnemy &&
      !r.routing &&
      r.type !== 'artillery' &&
      enemyLen > 0 &&
      !(r.formation === 'square' && r.squareReadiness >= 0.85 && r.center.distanceTo(engagedEnemy.center) > 22);

    // Pre-filter building obstacles near this regiment once per frame (massive speedup for 9,000+ troops!)
    const nearObs: ObstacleFootprint[] = [];
    for (let oi = 0; oi < this.environment.obstacles.length; oi++) {
      const ob = this.environment.obstacles[oi];
      const odx = r.center.x - ob.x;
      const odz = r.center.z - ob.z;
      if (odx * odx + odz * odz < 110 * 110) nearObs.push(ob);
    }

    // Find any intact bridge this regiment is currently crossing OR approaching (within 82m) for early funneling!
    let nearBridge: Bridge | null = this.environment.getBridgeDeckAt(r.center.x, r.center.z)?.bridge ?? null;
    if (!nearBridge) {
      let bestBD = 82;
      for (const b of this.environment.bridges) {
        if (!b.intact || b.buildProgress < 0.95) continue;
        const d = Math.hypot(b.x - r.center.x, b.z - r.center.z);
        if (d < bestBD) {
          bestBD = d;
          nearBridge = b;
        }
      }
    }
    const funnelForBridge =
      !!nearBridge &&
      (!!this.environment.getBridgeDeckAt(r.center.x, r.center.z) ||
        Math.hypot(nearBridge.x - r.center.x, nearBridge.z - r.center.z) < 58);

    let duelSoundPlayed = false;

    for (let si = 0; si < r.soldiers.length; si++) {
      const s = r.soldiers[si];

      if (!s.alive) {
        if (s.deadSettled) continue;
        // Ballistic knockback flight & ground tumble for trampled / blasted / shot soldiers!
        const groundY = this.terrain.getHeightAt(s.pos.x, s.pos.z);
        if (s.knockVel.lengthSq() > 0.08 || s.pos.y > groundY + 0.05) {
          s.pos.x += s.knockVel.x * dt;
          s.pos.y += s.knockVel.y * dt;
          s.pos.z += s.knockVel.z * dt;
          s.knockVel.y -= 28 * dt;
          const newG = this.terrain.getHeightAt(s.pos.x, s.pos.z);
          if (s.pos.y <= newG) {
            s.pos.y = newG;
            if (Math.abs(s.knockVel.y) > 2.2) {
              s.knockVel.y = -s.knockVel.y * 0.22;
              s.knockVel.x *= 0.4;
              s.knockVel.z *= 0.4;
              s.knockSpin *= 0.35;
            } else {
              s.knockVel.set(0, 0, 0);
              s.knockSpin = 0;
            }
          }
          s.fallProgress = Math.min(1, s.fallProgress + dt * (3.2 + Math.abs(s.knockSpin) * 0.35));
        } else if (s.fallProgress < 1) {
          s.fallProgress = Math.min(1, s.fallProgress + dt * 3.8);
        }
        continue;
      }

      if (s.attackAnimTimer > 0) s.attackAnimTimer = Math.max(0, s.attackAnimTimer - dt);
      if (s.hitRecoilTimer > 0) s.hitRecoilTimer = Math.max(0, s.hitRecoilTimer - dt);
      if (s.horseRearTimer > 0) s.horseRearTimer = Math.max(0, s.horseRearTimer - dt);
      if (s.duelCooldown > 0) s.duelCooldown = Math.max(0, s.duelCooldown - dt);

      // ─── 1-ON-1 INDIVIDUAL SOLDIER MELEE DUELING ───
      if (canDuel && engagedEnemy && enemySoldiers) {
        if (
          !s.duelTarget ||
          !s.duelTarget.alive ||
          s.duelTarget.regimentId !== engagedEnemy.id ||
          s.pos.distanceToSquared(s.duelTarget.pos) > 38 * 38
        ) {
          let bestEnemy: SoldierData | null = null;
          let bestD2 = 34 * 34;
          const sampleCount = Math.min(12, enemyLen);
          const stride = Math.max(1, Math.floor(enemyLen / sampleCount));
          const offset = (si * 7) % enemyLen;
          for (let k = 0; k < sampleCount; k++) {
            const cand = enemySoldiers[(offset + k * stride) % enemyLen];
            if (!cand.alive) continue;
            const d2 = s.pos.distanceToSquared(cand.pos);
            if (d2 < bestD2) {
              bestD2 = d2;
              bestEnemy = cand;
            }
          }
          s.duelTarget = bestEnemy;
        }
      } else {
        s.duelTarget = null;
      }

      if (s.duelTarget && s.duelTarget.alive && engagedEnemy) {
        const opp = s.duelTarget;
        const dx = opp.pos.x - s.pos.x;
        const dz = opp.pos.z - s.pos.z;
        const d = Math.hypot(dx, dz);
        const bladeDist = isMounted ? 2.45 : 1.8;

        if (d > bladeDist) {
          const chaseSpd = maxSpd * 1.18;
          const step = Math.min(d - bladeDist * 0.85, chaseSpd * dt);
          if (step > 0 && d > 0.05) {
            const nx = s.pos.x + (dx / d) * step;
            const nz = s.pos.z + (dz / d) * step;
            if (!this.terrain.isDeepWater(nx, nz) || this.environment.getBridgeDeckAt(nx, nz)) {
              s.pos.x = nx;
              s.pos.z = nz;
            }
            s.animPhase += dt * (isMounted ? 16 : 12.5);
          }
        } else {
          // Footwork sway while locked in 1-on-1 combat!
          s.animPhase += dt * (isMounted ? 9 : 6);
        }

        // Face opponent directly!
        const faceAngle = Math.atan2(dx, dz);
        s.yaw = lerpAngle(s.yaw, faceAngle, Math.min(1, dt * 13));

        // Execute 1-on-1 bayonet thrust / cavalry saber slash!
        if (d <= bladeDist + 1.25 && s.duelCooldown <= 0) {
          s.attackAnimTimer = 0.52;
          s.duelCooldown = isMounted ? 0.9 + Math.random() * 0.55 : 1.15 + Math.random() * 0.75;
          r.recentCombatTimer = 1.6;
          engagedEnemy.recentCombatTimer = 1.6;

          if (isMounted && Math.random() < 0.34) {
            s.horseRearTimer = 0.62;
          }

          const readySquare =
            engagedEnemy.type === 'infantry' &&
            engagedEnemy.formation === 'square' &&
            engagedEnemy.squareReadiness >= 0.85;
          const baseDmg = isMounted
            ? readySquare
              ? 18
              : 62
            : r.formation === 'square' && r.squareReadiness >= 0.85 && engagedEnemy.type === 'cavalry'
              ? 78
              : 34;

          const dirX = d > 0.05 ? dx / d : Math.sin(s.yaw);
          const dirZ = d > 0.05 ? dz / d : Math.cos(s.yaw);
          const knockForce = isMounted && !readySquare ? 12.5 : 4.2;

          this.damageSoldier(
            opp,
            engagedEnemy,
            baseDmg,
            r,
            isMounted ? 'cavalry' : 'musket',
            dirX,
            dirZ,
            knockForce
          );

          if (!duelSoundPlayed && Math.random() < 0.14) {
            duelSoundPlayed = true;
            this.sound.playMeleeClash(s.pos.distanceTo(cameraPos));
          }
        }

        s.pos.y = this.getWalkableY(s.pos.x, s.pos.z);
        continue;
      }

      // Smoothly funnel wide battalion lines into a tight column BEFORE & DURING bridge crossing!
      let effSlotX = s.slotX;
      let effSlotZ = s.slotZ;
      if (funnelForBridge && nearBridge) {
        const maxHalfW = nearBridge.width * 0.34;
        if (Math.abs(effSlotX) > maxHalfW) {
          const overflow = Math.abs(effSlotX) - maxHalfW;
          effSlotX = Math.sign(effSlotX) * (maxHalfW * 0.62 + ((s.slotIndex % 7) - 3) * 0.55);
          effSlotZ -= overflow * 0.72;
        }
      }

      const tx = r.center.x + effSlotX * cosY + effSlotZ * sinY;
      const tz = r.center.z - effSlotX * sinY + effSlotZ * cosY;
      let goalSX = tx;
      let goalSZ = tz;

      if (this.terrain.isDeepWater(tx, tz) && !this.environment.getBridgeDeckAt(tx, tz)) {
        if (nearBridge) {
          const bSin = Math.sin(nearBridge.angle);
          const bCos = Math.cos(nearBridge.angle);
          const relX = tx - nearBridge.x;
          const relZ = tz - nearBridge.z;
          const along = THREE.MathUtils.clamp(
            relX * bSin + relZ * bCos,
            -nearBridge.length * 0.54,
            nearBridge.length * 0.54
          );
          const across = THREE.MathUtils.clamp(
            relX * bCos - relZ * bSin,
            -nearBridge.width * 0.36,
            nearBridge.width * 0.36
          );
          goalSX = nearBridge.x + bSin * along + bCos * across;
          goalSZ = nearBridge.z + bCos * along - bSin * across;
        } else {
          // Flank slot falls in water with no bridge nearby -> dress cleanly along the dry shoreline!
          const drySlot = this.pushToDryShore(tx, tz);
          goalSX = drySlot.x;
          goalSZ = drySlot.z;
        }
      }

      // Emergency dry-shore escape: if a soldier somehow ended up in water, step straight uphill onto dry land!
      const sBridgeHit = this.environment.getBridgeDeckAt(s.pos.x, s.pos.z);
      const currentlyWet = this.terrain.isDeepWater(s.pos.x, s.pos.z) && !sBridgeHit;

      if (currentlyWet) {
        const up = this.terrain.getUphillDir(s.pos.x, s.pos.z);
        const step = maxSpd * 1.45 * dt;
        s.pos.x = THREE.MathUtils.clamp(s.pos.x + up.x * step, -885, 885);
        s.pos.z = THREE.MathUtils.clamp(s.pos.z + up.z * step, -885, 885);
        s.animPhase += dt * (isMounted ? 14 : 9.5);
      } else {
        // ─── BULLETPROOF 3-STAGE INDIVIDUAL SOLDIER BRIDGE ROUTING (ZERO STRANDED STRAGGLERS!) ───
        let moveGoalX = goalSX;
        let moveGoalZ = goalSZ;
        const rawDist = Math.hypot(goalSX - s.pos.x, goalSZ - s.pos.z);

        if (sBridgeHit && rawDist > 2.0) {
          // Soldier is ALREADY on a bridge deck: if direct step leaves the deck into water, guide straight to far exit!
          const nxTest = s.pos.x + ((goalSX - s.pos.x) / rawDist) * Math.min(rawDist, 4.0);
          const nzTest = s.pos.z + ((goalSZ - s.pos.z) / rawDist) * Math.min(rawDist, 4.0);
          if (this.terrain.isDeepWater(nxTest, nzTest) && !this.environment.getBridgeDeckAt(nxTest, nzTest)) {
            const b = sBridgeHit.bridge;
            const exitP = this.getBridgeBankPoint(b, 1, 0.62);
            const exitM = this.getBridgeBankPoint(b, -1, 0.62);
            const useP =
              Math.hypot(goalSX - exitP.x, goalSZ - exitP.z) <
              Math.hypot(goalSX - exitM.x, goalSZ - exitM.z);
            moveGoalX = useP ? exitP.x : exitM.x;
            moveGoalZ = useP ? exitP.z : exitM.z;
          }
        } else if (
          rawDist > 6.0 &&
          (rawDist > 26 || this.terrain.getRiverDistance(s.pos.x, s.pos.z) < 95) &&
          this.segmentHitsWater(s.pos.x, s.pos.z, goalSX, goalSZ, Math.min(rawDist, 260))
        ) {
          // Soldier's direct path to their formation slot crosses water!
          // Route via NEAR DRY BANK ENTRANCE first (never diagonally into river center!), then straight across deck!
          const b = this.findBestBridgeForPath(s.pos.x, s.pos.z, goalSX, goalSZ);
          if (b) {
            const bankP = this.getBridgeBankPoint(b, 1, 0.56);
            const bankM = this.getBridgeBankPoint(b, -1, 0.56);
            const dToP = Math.hypot(s.pos.x - bankP.x, s.pos.z - bankP.z);
            const dToM = Math.hypot(s.pos.x - bankM.x, s.pos.z - bankM.z);
            const nearBank = dToP < dToM ? bankP : bankM;
            const farBank = dToP < dToM ? bankM : bankP;
            const nearDist = Math.min(dToP, dToM);
            if (nearDist > 7.5) {
              // Head cleanly along dry meadow right into the bridge mouth!
              moveGoalX = nearBank.x;
              moveGoalZ = nearBank.z;
            } else {
              // Squarely inside bridge mouth -> march straight down bridge centerline to far bank!
              moveGoalX = farBank.x;
              moveGoalZ = farBank.z;
            }
          }
        }

        const dx = moveGoalX - s.pos.x;
        const dz = moveGoalZ - s.pos.z;
        const d = Math.hypot(dx, dz);

        if (d > 0.15) {
          // Strong double-time catch-up for bridge stragglers & wheeling outer flanks!
          const catchupBoost = rawDist > 24 ? 1.85 : rawDist > 10 ? 1.38 : 1.0;
          const step = Math.min(d, maxSpd * catchupBoost * dt);
          const dirX = dx / d;
          const dirZ = dz / d;
          const nx = s.pos.x + dirX * step;
          const nz = s.pos.z + dirZ * step;
          if (!this.terrain.isDeepWater(nx, nz) || this.environment.getBridgeDeckAt(nx, nz)) {
            s.pos.x = nx;
            s.pos.z = nz;
          } else {
            // Slide smoothly along the dry shoreline tangent instead of freezing!
            const up = this.terrain.getUphillDir(nx, nz);
            const dot = dirX * up.x + dirZ * up.z;
            const tanX = dirX - up.x * dot;
            const tanZ = dirZ - up.z * dot;
            const tanLen = Math.hypot(tanX, tanZ);
            if (tanLen > 0.1) {
              const sx = s.pos.x + (tanX / tanLen) * step * 0.9;
              const sz = s.pos.z + (tanZ / tanLen) * step * 0.9;
              if (!this.terrain.isDeepWater(sx, sz) || this.environment.getBridgeDeckAt(sx, sz)) {
                s.pos.x = sx;
                s.pos.z = sz;
              }
            }
          }
          s.animPhase += dt * (isMounted ? 14 : 9.5);
        }
      }

      // Smoothly deflect individual soldiers around nearby city cottages & church footprints
      for (let oi = 0; oi < nearObs.length; oi++) {
        const ob = nearObs[oi];
        const odx = s.pos.x - ob.x;
        const odz = s.pos.z - ob.z;
        const od2 = odx * odx + odz * odz;
        if (od2 < ob.radius * ob.radius && od2 > 0.01) {
          const od = Math.sqrt(od2);
          s.pos.x = ob.x + (odx / od) * ob.radius;
          s.pos.z = ob.z + (odz / od) * ob.radius;
        }
      }

      // Smooth vertical ground-following (eliminates jitter/popping over rolling hills!)
      const targetY = this.getWalkableY(s.pos.x, s.pos.z);
      s.pos.y = THREE.MathUtils.lerp(s.pos.y, targetY, 1 - Math.exp(-22 * dt));
      s.yaw = lerpAngle(s.yaw, r.facingYaw + s.slotYawOffset, Math.min(1, dt * 8));

      // Compute believable hillside pitch angle for horses & cannons (alternated frames for 60fps at 14,000 troops!)
      if ((s.horseIndex >= 0 || s.cannonIndex >= 0) && ((this.simFrame + si) & 1) === 0) {
        const fSin = Math.sin(s.yaw);
        const fCos = Math.cos(s.yaw);
        const yFront = this.getWalkableY(s.pos.x + fSin * 1.4, s.pos.z + fCos * 1.4);
        const yBack = this.getWalkableY(s.pos.x - fSin * 1.4, s.pos.z - fCos * 1.4);
        const targetPitch = THREE.MathUtils.clamp(-Math.atan2(yFront - yBack, 2.8), -0.42, 0.42);
        s.slopePitch = THREE.MathUtils.lerp(s.slopePitch, targetPitch, 1 - Math.exp(-14 * dt));
      }
    }
  }

  private fireMusketVolley(attacker: Regiment, target: Regiment, cameraPos: THREE.Vector3): void {
    const livingShooters = attacker.soldiers.filter((s) => s.alive);
    const livingTargets = target.soldiers.filter((s) => s.alive);
    if (livingShooters.length === 0 || livingTargets.length === 0) return;

    attacker.recentCombatTimer = 2.0;
    attacker.aimingTimer = 3.2; // Keep muskets leveled horizontally in firing stance!
    target.recentCombatTimer = 2.0;

    // Trigger bright per-soldier flintlock muzzle flashes & shoulder recoil across the firing line!
    for (const sh of livingShooters) {
      if (Math.random() < 0.78) {
        sh.muzzleFlashTimer = 0.16 + Math.random() * 0.12;
        sh.hitRecoilTimer = 0.15;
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

    const aiAccMult =
      attacker.faction !== this.playerFaction
        ? this.aiDifficulty === 'emperor'
          ? 1.22
          : this.aiDifficulty === 'marshal'
            ? 1.12
            : 1.0
        : 1.0;
    const hitChance = 0.1 * heightBonus * cityAtkBonus * formFireMult * aiAccMult;
    let streaksSpawned = 0;

    for (const sh of livingShooters) {
      const victim = livingTargets[Math.floor(Math.random() * livingTargets.length)];
      if (streaksSpawned < 22 && Math.random() < 0.25) {
        this.spawnMusketStreak(
          new THREE.Vector3(sh.pos.x, sh.pos.y + 1.5, sh.pos.z),
          new THREE.Vector3(
            victim.pos.x + (Math.random() - 0.5) * 1.6,
            victim.pos.y + 1.3,
            victim.pos.z + (Math.random() - 0.5) * 1.6
          )
        );
        streaksSpawned++;
      }
      if (Math.random() < hitChance && victim.alive) {
        const dx = victim.pos.x - sh.pos.x;
        const dz = victim.pos.z - sh.pos.z;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        this.damageSoldier(
          victim,
          target,
          28 * targetDefense,
          attacker,
          'musket',
          dx / len,
          dz / len,
          5.8
        );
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
      gun.cannonCycle = Math.random() * 0.025;
      gun.cannonFlashTimer = 0.28;
      const start = new THREE.Vector3(gun.pos.x + Math.sin(gun.yaw) * 3.8, gun.pos.y + 1.5, gun.pos.z + Math.cos(gun.yaw) * 3.8);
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

    const hits = Math.min(livingTargets.length, Math.ceil(guns.length * 2.6));
    const def = (target.inCity ? 0.55 : 1.0) * (target.inForest ? 0.7 : 1.0);
    for (let i = 0; i < hits; i++) {
      const victim = livingTargets[Math.floor(Math.random() * livingTargets.length)];
      if (victim && victim.alive) {
        const dx = victim.pos.x - battery.center.x;
        const dz = victim.pos.z - battery.center.z;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        this.damageSoldier(victim, target, 98 * def, battery, 'artillery', dx / len, dz / len, 11.5);
      }
    }

    this.dropMorale(target, 26);
    this.onCallout?.('CANISTER!', target.center, '#ff734a');
    this.sound.playCanisterBlast(battery.center.distanceTo(cameraPos));
  }

  private fireArtilleryAtPoint(
    battery: Regiment,
    targetPoint: THREE.Vector3,
    cameraPos: THREE.Vector3,
    siegeBridge = false
  ): void {
    const guns = battery.soldiers.filter((s) => s.alive && s.cannonIndex >= 0);
    if (guns.length === 0) return;

    battery.recentCombatTimer = 2.0;
    const spread = siegeBridge ? 8 : 16;

    for (const gun of guns) {
      gun.cannonCycle = Math.random() * 0.025;
      gun.cannonFlashTimer = 0.28;
      const start = new THREE.Vector3(
        gun.pos.x + Math.sin(gun.yaw) * 3.8,
        gun.pos.y + 1.55,
        gun.pos.z + Math.cos(gun.yaw) * 3.8
      );
      const aim = new THREE.Vector3(
        targetPoint.x + (Math.random() - 0.5) * spread,
        targetPoint.y + 0.5,
        targetPoint.z + (Math.random() - 0.5) * spread
      );

      const flightTime = THREE.MathUtils.clamp(
        start.distanceTo(aim) / (siegeBridge ? 112 : 98),
        0.8,
        siegeBridge ? 5.6 : 3.2
      );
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

  private fireArtillerySalvo(battery: Regiment, target: Regiment, cameraPos: THREE.Vector3): void {
    this.fireArtilleryAtPoint(battery, target.center, cameraPos);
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

    // Animate charging horses rearing & riders slashing on collision!
    for (const rider of cav.soldiers) {
      if (!rider.alive) continue;
      rider.attackAnimTimer = 0.55;
      if (Math.random() < 0.45) rider.horseRearTimer = 0.55 + Math.random() * 0.22;
    }

    // ONLY a fully closed Square (squareReadiness >= 0.85) repulses cavalry!
    if (target.type === 'infantry' && target.formation === 'square' && target.squareReadiness >= 0.85) {
      const livingCav = cav.soldiers.filter((s) => s.alive);
      for (const rdr of livingCav) {
        rdr.horseRearTimer = 0.78;
      }
      const cavLosses = Math.min(livingCav.length, Math.ceil(target.aliveCount * 0.14));
      for (let i = 0; i < cavLosses; i++) {
        this.damageSoldier(
          livingCav[i],
          cav,
          155,
          target,
          'musket',
          -atkDir.x,
          -atkDir.y,
          9.5
        );
      }
      this.dropMorale(cav, 38);
      this.onCallout?.('REPULSED BY SQUARE!', cav.center, '#ff9d5c');
      this.spawnSmoke(cav.center.clone().add(new THREE.Vector3(0, 1.5, 0)), 3.8, 1.8, '#eef0ee');
      this.sound.playMusketVolley(cav.center.distanceTo(cameraPos), 14);
      return;
    }

    let impactKills = 0;
    let moraleShock = 0;

    if (target.type === 'infantry' && target.formation === 'square' && target.squareReadiness < 0.85) {
      // Caught mid-formation before the square closed — devastating cavalry breakthrough!
      impactKills = Math.ceil(cav.aliveCount * 0.78 * downhillBonus * forestPenalty * fatigueFactor);
      moraleShock = 82;
      target.formation = 'line';
      target.squareReadiness = 0;
      this.applyFormationSlots(target);
      this.onCallout?.('CAUGHT FORMING SQUARE!', target.center, '#ff4d42');
    } else if (target.type === 'artillery') {
      const barrierFactor = target.entrenched && !isFlankOrRear ? 0.65 : 1.0;
      if (isFlankOrRear && target.entrenched) this.clearBarrier(target);
      impactKills = Math.ceil(cav.aliveCount * 0.68 * barrierFactor * downhillBonus * fatigueFactor);
      moraleShock = 76 * barrierFactor;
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
      impactKills = Math.ceil(cav.aliveCount * 0.32 * downhillBonus * forestPenalty * fatigueFactor);
      moraleShock = 28;
    }

    for (let i = 0; i < impactKills; i++) {
      const victim = livingTargets[Math.floor(Math.random() * livingTargets.length)];
      if (victim && victim.alive) {
        this.damageSoldier(
          victim,
          target,
          160,
          cav,
          'cavalry',
          atkDir.x + (Math.random() - 0.5) * 0.45,
          atkDir.y + (Math.random() - 0.5) * 0.45,
          15.0
        );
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

    const targetSquareReady = target.formation === 'square' && target.squareReadiness >= 0.85;
    const attackerSquareReady = attacker.formation === 'square' && attacker.squareReadiness >= 0.85;

    let shockMult = 1.0;
    if (attacker.type === 'artillery') {
      shockMult = 0.22;
    } else if (attacker.type === 'cavalry' || attacker.type === 'general') {
      if (targetSquareReady) shockMult = 0.28;
      else if (target.type === 'artillery')
        shockMult = target.entrenched && !isFlankOrRear ? 2.2 : 3.8;
      else if (isFlankOrRear) shockMult = 3.2;
      else if (target.inCity || attacker.inForest) shockMult = 0.65;
      else shockMult = 2.3;
    } else if (attacker.type === 'infantry') {
      if (attackerSquareReady && target.type === 'cavalry') shockMult = 2.2;
      else if (attacker.formation === 'column') shockMult = 1.4;
    }

    const isCavAtk = attacker.type === 'cavalry' || attacker.type === 'general';
    for (const s of attacker.soldiers) {
      if (!s.alive) continue;
      if (Math.random() < 0.35) s.attackAnimTimer = 0.48;
      if (isCavAtk && Math.random() < 0.16) s.horseRearTimer = 0.58;
    }

    const targetDefense = target.inCity ? 0.6 : 1.0;
    const strikes = Math.max(1, Math.ceil(attacker.aliveCount * 0.12 * shockMult));

    for (let i = 0; i < strikes; i++) {
      const victim = livingTargets[Math.floor(Math.random() * livingTargets.length)];
      if (victim && victim.alive) {
        this.damageSoldier(
          victim,
          target,
          34 * shockMult * downhillBonus * fatigueFactor * targetDefense,
          attacker,
          isCavAtk ? 'cavalry' : 'musket',
          atkDir.x,
          atkDir.y,
          isCavAtk ? 11.0 : 4.5
        );
      }
    }

    if (isCavAtk && !targetSquareReady) {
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
    // General aura reduces morale shock by 30%; higher AI difficulty grants veteran discipline!
    const auraResist = this.isNearFriendlyGeneral(reg) ? 0.7 : 1.0;
    const aiResist =
      reg.faction !== this.playerFaction
        ? this.aiDifficulty === 'emperor'
          ? 0.76
          : this.aiDifficulty === 'marshal'
            ? 0.86
            : 1.0
        : 1.0;
    reg.morale -= amount * auraResist * aiResist;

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

      const groundY = this.getWalkableY(cb.pos.x, cb.pos.z);
      if (cb.pos.y <= groundY + 0.25 || cb.life <= 0) {
        const impact = new THREE.Vector3(cb.pos.x, groundY + 0.4, cb.pos.z);
        const hitIce = this.terrain.isOnFrozenPond(impact.x, impact.z) && groundY < -0.5;
        const hitBridge = this.environment.getBridgeAtPoint(impact.x, impact.z, 5);
        const hitWater = !hitBridge && this.terrain.isDeepWater(impact.x, impact.z);

        if (hitBridge && hitBridge.intact) {
          // Artillery shells structurally damage and can blow up bridges!
          hitBridge.hp -= 38;
          this.spawnSmoke(impact, 5.2, 2.2, '#695f55');
          this.sound.playExplosion(impact.distanceTo(cameraPos));
          if (hitBridge.hp <= 0) {
            this.detonateBridge(hitBridge, cameraPos);
          }
        } else if (hitWater) {
          // Cannonball splashes dramatically into river water!
          this.spawnSmoke(
            new THREE.Vector3(impact.x, this.terrain.waterLevel + 1.2, impact.z),
            5.8,
            1.8,
            '#d2eaf5'
          );
          this.sound.playIceCrack(impact.distanceTo(cameraPos));
        } else {
          this.addGroundCrater(impact, hitIce);
        }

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
              if (d < 10.5) {
                const bx = s.pos.x - impact.x;
                const bz = s.pos.z - impact.z;
                const blen = Math.max(0.1, Math.hypot(bx, bz));
                this.damageSoldier(
                  s,
                  r,
                  (1 - d / 10.5) * 95 * mult,
                  undefined,
                  'artillery',
                  bx / blen,
                  bz / blen,
                  14.5 * (1 - d / 12)
                );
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
    cause: 'musket' | 'cavalry' | 'artillery' | 'ice' = 'musket',
    knockDirX = 0,
    knockDirZ = 0,
    knockStrength = 0
  ): void {
    if (!s.alive) return;
    s.hp -= amount;
    s.hitRecoilTimer = 0.36;

    if (s.hp <= 0) {
      s.alive = false;
      s.deadSettled = false;
      s.duelTarget = null;
      s.muzzleFlashTimer = 0;
      s.attackAnimTimer = 0;
      s.hitRecoilTimer = 0;
      s.horseRearTimer = 0;
      reg.aliveCount = Math.max(0, reg.aliveCount - 1);

      // Darken & desaturate fallen uniform + horse so dead soldiers are unmistakably distinct from living ranks!
      const idx = s.soldierIndex;
      if (this.coatMesh) {
        this.tmpColor.set(s.faction === 'french' ? '#252a36' : '#2a2e28');
        this.coatMesh.setColorAt(idx, this.tmpColor);
        this.leftArmMesh.setColorAt(idx, this.tmpColor);
        this.rightArmMesh.setColorAt(idx, this.tmpColor);
        this.tmpColor.set('#221f1c');
        this.shakoMesh.setColorAt(idx, this.tmpColor);
        this.plumeMesh.setColorAt(idx, this.tmpColor);
        if (s.horseIndex >= 0) {
          this.tmpColor.set('#382b22');
          this.horseBodyMesh.setColorAt(s.horseIndex, this.tmpColor);
          this.horseNeckMesh.setColorAt(s.horseIndex, this.tmpColor);
          this.horseHeadMesh.setColorAt(s.horseIndex, this.tmpColor);
          this.horseLegFrontMesh.setColorAt(s.horseIndex, this.tmpColor);
          this.horseLegBackMesh.setColorAt(s.horseIndex, this.tmpColor);
        }
        this.colorsDirty = true;
      }

      if (knockStrength > 0.1 && (knockDirX !== 0 || knockDirZ !== 0)) {
        const len = Math.max(0.01, Math.hypot(knockDirX, knockDirZ));
        const nx = knockDirX / len;
        const nz = knockDirZ / len;
        s.fallDir = Math.atan2(nx, nz);
        const speed = knockStrength * (0.75 + Math.random() * 0.5);
        const lift =
          cause === 'cavalry' || cause === 'artillery'
            ? 5.2 + Math.random() * 4.5
            : 2.0 + Math.random() * 1.8;
        s.knockVel.set(nx * speed, lift, nz * speed);
        s.knockSpin =
          (cause === 'cavalry' || cause === 'artillery' ? 5.5 : 1.5) *
          (Math.random() < 0.5 ? 1 : -1);
      } else {
        s.fallDir = s.yaw + (Math.random() - 0.5) * 1.1;
      }

      if (attacker) attacker.killsInflicted++;
      if (cause === 'musket') this.musketKills++;
      else if (cause === 'cavalry') this.cavalryKills++;
      else if (cause === 'artillery') this.artilleryKills++;
      else if (cause === 'ice') this.iceKills++;
      this.dropMorale(reg, reg.type === 'artillery' ? 4.2 : 1.5);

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
    const count = this.allSoldiers.length;
    for (let i = 0; i < count; i++) {
      const s = this.allSoldiers[i];
      if (!s.alive && s.deadSettled) continue;

      const reg = this.regByIdMap.get(s.regimentId);
      const hidden = !reg || reg.inReserve || (!reg.spotted && s.alive);
      if (hidden) {
        if (s.wasHidden) continue;
        s.wasHidden = true;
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
        this.bloodPoolMesh.setMatrixAt(i, this.dummy.matrix);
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
          this.cannonFlashMesh.setMatrixAt(s.cannonIndex, this.dummy.matrix);
        }
        continue;
      }
      s.wasHidden = false;

      // ─── DEDICATED FALLEN / DEAD SOLDIER & DEAD HORSE RENDERING (SPRAWLED FLAT ON TERRAIN) ───
      if (!s.alive) {
        const groundY = this.getWalkableY(s.pos.x, s.pos.z);
        const airY = Math.max(0, s.pos.y - groundY);
        const fp = s.fallProgress;
        const theta = fp * Math.PI * 0.5; // 0 = upright -> PI/2 = flat on the ground!
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const fDir = s.fallDir;
        const sinF = Math.sin(fDir);
        const cosF = Math.cos(fDir);
        const rx = cosF;
        const rz = -sinF;
        const airSpin = airY > 0.15 ? fp * s.knockSpin * 0.6 : 0;
        const bodyPitch = theta + airSpin;
        const baseY = groundY + airY + 0.14;

        // Torso & Belt sprawled horizontally along fallDir (zero vertical stacking!)
        const torsoH = 0.92;
        const tx = s.pos.x + sinF * (torsoH * sinT);
        const tz = s.pos.z + cosF * (torsoH * sinT);
        const ty = baseY + torsoH * cosT;

        this.dummy.position.set(tx, ty, tz);
        this.dummy.rotation.set(bodyPitch, fDir, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.coatMesh.setMatrixAt(i, this.dummy.matrix);

        this.dummy.position.set(tx, ty + 0.03, tz);
        this.dummy.rotation.set(bodyPitch, fDir, 0);
        this.dummy.updateMatrix();
        this.beltMesh.setMatrixAt(i, this.dummy.matrix);

        // Hide backpack, plume & muzzle flash on corpses so they never look upright!
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.packMesh.setMatrixAt(i, this.dummy.matrix);
        this.plumeMesh.setMatrixAt(i, this.dummy.matrix);
        this.muzzleFlashMesh.setMatrixAt(i, this.dummy.matrix);

        // Head lying flat at top of sprawled torso
        const headH = 1.44;
        const hx = s.pos.x + sinF * (headH * sinT);
        const hz = s.pos.z + cosF * (headH * sinT);
        this.dummy.position.set(hx, baseY + headH * cosT, hz);
        this.dummy.rotation.set(bodyPitch, fDir, 0.25 * fp);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.faceMesh.setMatrixAt(i, this.dummy.matrix);

        // Shako hat tumbled off beside the fallen soldier's head onto the ground!
        const hatSide = (i % 2 === 0 ? 1 : -1) * 0.55 * sinT;
        const shx = s.pos.x + sinF * (1.72 * sinT) + rx * hatSide;
        const shz = s.pos.z + cosF * (1.72 * sinT) + rz * hatSide;
        const shGround = this.terrain.getHeightAt(shx, shz);
        this.dummy.position.set(shx, shGround + 0.14 + 1.8 * cosT, shz);
        this.dummy.rotation.set(Math.PI * 0.5 * fp, fDir + 0.8, 0.5 * fp);
        this.dummy.scale.setScalar(0.9);
        this.dummy.updateMatrix();
        this.shakoMesh.setMatrixAt(i, this.dummy.matrix);

        // Legs sprawled slightly apart on the ground
        const legH = 0.36;
        const lx = s.pos.x + sinF * (legH * sinT);
        const lz = s.pos.z + cosF * (legH * sinT);
        this.dummy.position.set(lx - rx * (0.14 + 0.12 * sinT), baseY + legH * cosT, lz - rz * (0.14 + 0.12 * sinT));
        this.dummy.rotation.set(bodyPitch, fDir - 0.18 * fp, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.leftLegMesh.setMatrixAt(i, this.dummy.matrix);

        this.dummy.position.set(lx + rx * (0.14 + 0.14 * sinT), baseY + legH * cosT, lz + rz * (0.14 + 0.14 * sinT));
        this.dummy.rotation.set(bodyPitch, fDir + 0.22 * fp, 0);
        this.dummy.updateMatrix();
        this.rightLegMesh.setMatrixAt(i, this.dummy.matrix);

        // Arms flung wide to either side on the dirt/snow!
        const armH = 1.05;
        const ax = s.pos.x + sinF * (armH * sinT);
        const az = s.pos.z + cosF * (armH * sinT);
        const armSpread = 0.34 + 0.26 * sinT;
        this.dummy.position.set(ax - rx * armSpread, baseY + armH * cosT, az - rz * armSpread);
        this.dummy.rotation.set(bodyPitch, fDir - 0.7 * fp, 0.35 * fp);
        this.dummy.updateMatrix();
        this.leftArmMesh.setMatrixAt(i, this.dummy.matrix);

        this.dummy.position.set(ax + rx * armSpread, baseY + armH * cosT, az + rz * armSpread);
        this.dummy.rotation.set(bodyPitch, fDir + 0.85 * fp, -0.35 * fp);
        this.dummy.updateMatrix();
        this.rightArmMesh.setMatrixAt(i, this.dummy.matrix);

        // Dropped musket & bayonet lying flat beside the corpse
        const dropSide = (i % 2 === 0 ? 0.62 : -0.62) * sinT;
        const mx = tx + rx * dropSide;
        const mz = tz + rz * dropSide;
        const mGround = this.terrain.getHeightAt(mx, mz);
        const dropYaw = fDir + (i % 2 === 0 ? 0.45 : -0.55);
        this.dummy.position.set(mx, mGround + 0.08 + 1.0 * cosT, mz);
        this.dummy.rotation.set(0.05, dropYaw, Math.PI * 0.5 * fp);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.musketWoodMesh.setMatrixAt(i, this.dummy.matrix);

        this.dummy.position.set(mx + Math.sin(dropYaw) * 0.72, mGround + 0.08 + 1.0 * cosT, mz + Math.cos(dropYaw) * 0.72);
        this.dummy.rotation.set(0.05, dropYaw, Math.PI * 0.5 * fp);
        this.dummy.updateMatrix();
        this.bayonetSteelMesh.setMatrixAt(i, this.dummy.matrix);

        // Crimson/dark battlefield stain flat under the settled corpse!
        if (fp >= 0.65 && airY < 0.2) {
          const stainScale = (0.75 + ((i * 17) % 10) * 0.05) * Math.min(1, (fp - 0.6) * 2.5);
          const bgY = this.terrain.getHeightAt(tx, tz);
          this.dummy.position.set(tx, bgY + 0.05, tz);
          this.dummy.rotation.set(0, fDir, 0);
          this.dummy.scale.set(stainScale, 1, stainScale * 1.3);
        } else {
          this.dummy.position.set(0, -999, 0);
          this.dummy.scale.setScalar(0.001);
        }
        this.dummy.updateMatrix();
        this.bloodPoolMesh.setMatrixAt(i, this.dummy.matrix);

        // Fallen warhorse rolled 90° onto its side on the ground!
        if (s.horseIndex >= 0) {
          const sideSign = s.horseIndex % 2 === 0 ? 1 : -1;
          const hRoll = fp * Math.PI * 0.5 * sideSign;
          const hy = groundY + airY + 0.38 + (1 - fp) * 0.67;

          this.dummy.position.set(s.pos.x, hy, s.pos.z);
          this.dummy.rotation.set(0, fDir, hRoll);
          this.dummy.scale.setScalar(1);
          this.dummy.updateMatrix();
          this.horseBodyMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

          this.dummy.position.set(s.pos.x + sinF * 1.0, groundY + 0.32 + (1 - fp) * 1.2, s.pos.z + cosF * 1.0);
          this.dummy.rotation.set(0.55, fDir, hRoll);
          this.dummy.updateMatrix();
          this.horseNeckMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

          this.dummy.position.set(s.pos.x + sinF * 1.48, groundY + 0.24 + (1 - fp) * 1.6, s.pos.z + cosF * 1.48);
          this.dummy.rotation.set(0.35, fDir, hRoll);
          this.dummy.updateMatrix();
          this.horseHeadMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

          this.dummy.position.set(s.pos.x - sinF * 1.12, groundY + 0.26 + (1 - fp) * 0.72, s.pos.z - cosF * 1.12);
          this.dummy.rotation.set(-0.55, fDir, hRoll);
          this.dummy.updateMatrix();
          this.horseTailMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

          const legOff = rx * 0.52 * sideSign * fp;
          const legOffZ = rz * 0.52 * sideSign * fp;
          this.dummy.position.set(s.pos.x + sinF * 0.68 + legOff, groundY + 0.24 + (1 - fp) * 0.24, s.pos.z + cosF * 0.68 + legOffZ);
          this.dummy.rotation.set(0.2 * fp, fDir, hRoll);
          this.dummy.updateMatrix();
          this.horseLegFrontMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

          this.dummy.position.set(s.pos.x - sinF * 0.68 + legOff, groundY + 0.24 + (1 - fp) * 0.24, s.pos.z - cosF * 0.68 + legOffZ);
          this.dummy.rotation.set(-0.2 * fp, fDir, hRoll);
          this.dummy.updateMatrix();
          this.horseLegBackMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);
        }

        // Keep abandoned cannon standing silently on its wheels even if its crewman fell!
        if (s.cannonIndex >= 0) {
          this.dummy.position.set(0, -999, 0);
          this.dummy.scale.setScalar(0.001);
          this.dummy.updateMatrix();
          this.cannonFlashMesh.setMatrixAt(s.cannonIndex, this.dummy.matrix);
        }

        if (fp >= 1 && airY < 0.05 && s.knockVel.lengthSq() === 0) {
          s.deadSettled = true;
        }
        continue;
      }

      const isMounted = s.type === 'cavalry' || s.type === 'general';
      const isAiming =
        s.type === 'infantry' &&
        !!reg &&
        reg.aimingTimer > 0 &&
        s.attackAnimTimer <= 0 &&
        !s.duelTarget;
      const isKneeling = isAiming && reg?.formation === 'line' && s.slotRank === 0;
      const crouchY = isKneeling ? -0.32 : 0;

      // 1-on-1 combat & hit-reaction animation curves!
      const atkPulse = s.attackAnimTimer > 0 ? Math.sin((s.attackAnimTimer / 0.52) * Math.PI) : 0;
      const hitPulse = s.hitRecoilTimer > 0 ? Math.sin((s.hitRecoilTimer / 0.36) * Math.PI) : 0;
      const rearPulse =
        isMounted && s.horseRearTimer > 0
          ? Math.sin((s.horseRearTimer / 0.78) * Math.PI)
          : 0;

      // Artillery crew swabbing/ramming/pushing animation synced to their 8-gun battery!
      let crewPump = 0;
      let crewPushLean = 0;
      let crewShiftBack = 0;
      if (s.type === 'artillery' && reg) {
        const gunLeader = reg.soldiers[s.slotIndex % 8];
        const cyc = gunLeader ? gunLeader.cannonCycle : 1;
        if (cyc < 0.08) {
          crewShiftBack = (cyc / 0.08) * 1.1;
          crewPushLean = -0.25;
        } else if (cyc < 0.65) {
          crewShiftBack = 1.1;
          crewPump = Math.sin(cyc * 48 + s.slotIndex) * 0.55;
        } else if (cyc < 1.0) {
          const u = (cyc - 0.65) / 0.35;
          const ease = u * u * (3 - 2 * u);
          crewShiftBack = 1.1 * (1 - ease);
          crewPushLean = 0.32;
        }
      }

      const rideY = isMounted ? 1.15 + rearPulse * 0.52 : 0;
      const stride = !isKneeling ? Math.sin(s.animPhase) * 0.45 : 0;
      const bob = !isKneeling ? Math.abs(Math.sin(s.animPhase)) * 0.12 : 0;

      const bodyYaw = s.yaw;
      const sinY = Math.sin(bodyYaw);
      const cosY = Math.cos(bodyYaw);
      const rx = cosY;
      const rz = -sinY;

      const fallAngle = atkPulse * (isMounted ? 0.24 : 0.32) - hitPulse * 0.38 + crewPushLean;
      const lungeFwd = (isMounted ? 0 : atkPulse * 0.42) - hitPulse * 0.22 - crewShiftBack;

      const px = s.pos.x + sinY * lungeFwd;
      const pz = s.pos.z + cosY * lungeFwd;

      this.dummy.position.set(px, s.pos.y + 1.14 + rideY + bob + crouchY, pz);
      this.dummy.rotation.set(fallAngle, bodyYaw, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.coatMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(px, s.pos.y + 1.18 + rideY + bob + crouchY, pz);
      this.dummy.rotation.set(fallAngle, bodyYaw, 0);
      this.dummy.updateMatrix();
      this.beltMesh.setMatrixAt(i, this.dummy.matrix);

      if (!isMounted) {
        this.dummy.position.set(
          px - sinY * 0.24,
          s.pos.y + 1.18 + bob + crouchY,
          pz - cosY * 0.24
        );
        this.dummy.rotation.set(fallAngle, bodyYaw, 0);
        this.dummy.scale.setScalar(1);
      } else {
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.setScalar(0.001);
      }
      this.dummy.updateMatrix();
      this.packMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(px, s.pos.y + 1.66 + rideY + bob + crouchY, pz);
      this.dummy.rotation.set(fallAngle, bodyYaw, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.faceMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(px, s.pos.y + 1.98 + rideY + bob + crouchY, pz);
      this.dummy.rotation.set(fallAngle, bodyYaw, 0);
      this.dummy.updateMatrix();
      this.shakoMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(px, s.pos.y + 2.3 + rideY + bob + crouchY, pz);
      this.dummy.rotation.set(fallAngle, bodyYaw, 0);
      this.dummy.updateMatrix();
      this.plumeMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(
        px - rx * 0.14,
        s.pos.y + 0.4 + rideY * 0.65 + crouchY * 0.5,
        pz - rz * 0.14
      );
      this.dummy.rotation.set(
        isMounted ? 0.35 - rearPulse * 0.25 : isKneeling ? 0.85 : stride,
        bodyYaw,
        0
      );
      this.dummy.updateMatrix();
      this.leftLegMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(
        px + rx * 0.14,
        s.pos.y + 0.4 + rideY * 0.65 + crouchY * 0.5,
        pz + rz * 0.14
      );
      this.dummy.rotation.set(
        isMounted ? 0.35 - rearPulse * 0.25 : isKneeling ? -0.6 : -stride,
        bodyYaw,
        0
      );
      this.dummy.updateMatrix();
      this.rightLegMesh.setMatrixAt(i, this.dummy.matrix);

      const leftArmRot = isAiming
        ? -1.25
        : atkPulse > 0
          ? isMounted
            ? -0.7
            : -1.45 - atkPulse * 0.35
          : -0.45 - stride * 0.3 + crewPump;
      const rightArmRot = isAiming
        ? -1.35
        : atkPulse > 0
          ? isMounted
            ? -2.55 + atkPulse * 2.1
            : -1.55 - atkPulse * 0.35
          : -0.65 - crewPump;

      this.dummy.position.set(
        px - rx * 0.34,
        s.pos.y + 1.18 + rideY + bob + crouchY,
        pz - rz * 0.34
      );
      this.dummy.rotation.set(leftArmRot, bodyYaw, 0);
      this.dummy.updateMatrix();
      this.leftArmMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(
        px + rx * 0.34,
        s.pos.y + 1.18 + rideY + bob + crouchY,
        pz + rz * 0.34
      );
      this.dummy.rotation.set(rightArmRot, bodyYaw, 0);
      this.dummy.updateMatrix();
      this.rightArmMesh.setMatrixAt(i, this.dummy.matrix);

      // Flintlock Musket / Cavalry Saber
      const isMeleeThrust = !isMounted && (atkPulse > 0 || !!s.duelTarget);
      const isSaberSlash = isMounted && (atkPulse > 0 || !!s.duelTarget);
      const musketPitch = isSaberSlash
        ? -2.0 + atkPulse * 2.35
        : isMounted
          ? -0.78
          : isMeleeThrust
            ? 0.06 - atkPulse * 0.14
            : isAiming
              ? 0.02 - hitPulse * 0.18
              : -0.62;
      const forwardPush = isMeleeThrust
        ? 0.85 + atkPulse * 0.65
        : isAiming
          ? 0.72 - hitPulse * 0.16
          : isSaberSlash
            ? 0.55 + atkPulse * 0.45
            : 0.34;
      const heightBoost = isSaberSlash
        ? 1.55 - atkPulse * 0.35
        : isAiming || isMeleeThrust
          ? 1.36
          : 1.32;

      const wx = px + rx * 0.34 + sinY * forwardPush;
      const wz = pz + rz * 0.34 + cosY * forwardPush;
      this.dummy.position.set(wx, s.pos.y + heightBoost + rideY + bob + crouchY, wz);
      this.dummy.rotation.set(musketPitch, bodyYaw, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.musketWoodMesh.setMatrixAt(i, this.dummy.matrix);

      const barrelOffset = isMeleeThrust
        ? 1.68 + atkPulse * 0.75
        : isAiming
          ? 1.55 - hitPulse * 0.16
          : isSaberSlash
            ? 0.95 + atkPulse * 0.65
            : 0.96;
      const barrelYOffset = isSaberSlash
        ? 0.75 - atkPulse * 0.85
        : isMounted
          ? 0.68
          : isAiming || isMeleeThrust
            ? 0.04
            : 0.62;
      const bx = px + rx * 0.34 + sinY * barrelOffset;
      const bz = pz + rz * 0.34 + cosY * barrelOffset;
      this.dummy.position.set(
        bx,
        s.pos.y + heightBoost + barrelYOffset + rideY + bob + crouchY,
        bz
      );
      this.dummy.rotation.set(musketPitch, bodyYaw, 0);
      this.dummy.updateMatrix();
      this.bayonetSteelMesh.setMatrixAt(i, this.dummy.matrix);

      // Individual Flintlock Muzzle Flash burst at musket tip!
      if (s.muzzleFlashTimer > 0) {
        const fx = px + rx * 0.34 + sinY * 2.18;
        const fz = pz + rz * 0.34 + cosY * 2.18;
        this.dummy.position.set(fx, s.pos.y + heightBoost + 0.05 + crouchY, fz);
        this.dummy.rotation.set(s.muzzleFlashTimer * 20, bodyYaw, 0);
        const fScale = 0.78 + s.muzzleFlashTimer * 4.5;
        this.dummy.scale.set(fScale, fScale, fScale * 1.6);
      } else {
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.setScalar(0.001);
      }
      this.dummy.updateMatrix();
      this.muzzleFlashMesh.setMatrixAt(i, this.dummy.matrix);

      if (s.horseIndex >= 0) {
        const gallop = Math.sin(s.animPhase) * 0.52;
        const hSlope = s.slopePitch;
        const rearPitch = hSlope - rearPulse * 0.56;
        const rearLift = rearPulse * 0.48;
        const frontSlopeY = -Math.sin(hSlope) * 0.85;
        const backSlopeY = Math.sin(hSlope) * 0.85;

        this.dummy.position.set(s.pos.x, s.pos.y + 1.05 + bob * 1.4 + rearLift, s.pos.z);
        this.dummy.rotation.set(rearPitch, bodyYaw, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.horseBodyMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

        this.dummy.position.set(
          s.pos.x + sinY * (0.95 - rearPulse * 0.2),
          s.pos.y + 1.56 + frontSlopeY + bob * 1.4 + rearLift * 1.8,
          s.pos.z + cosY * (0.95 - rearPulse * 0.2)
        );
        this.dummy.rotation.set(0.45 + rearPitch * 0.85, bodyYaw, 0);
        this.dummy.updateMatrix();
        this.horseNeckMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

        this.dummy.position.set(
          s.pos.x + sinY * (1.32 - rearPulse * 0.28),
          s.pos.y + 1.9 + frontSlopeY * 1.2 + bob * 1.4 + rearLift * 2.1,
          s.pos.z + cosY * (1.32 - rearPulse * 0.28)
        );
        this.dummy.rotation.set(0.28 + rearPitch * 0.65, bodyYaw, 0);
        this.dummy.updateMatrix();
        this.horseHeadMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

        this.dummy.position.set(
          s.pos.x - sinY * 1.15,
          s.pos.y + 1.02 + backSlopeY + bob - rearLift * 0.5,
          s.pos.z - cosY * 1.15
        );
        this.dummy.rotation.set(-0.55 + rearPitch * 0.45, bodyYaw, 0);
        this.dummy.updateMatrix();
        this.horseTailMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

        this.dummy.position.set(
          s.pos.x + sinY * (0.68 - rearPulse * 0.1),
          s.pos.y + 0.48 + frontSlopeY * 0.8 + rearLift * 1.95,
          s.pos.z + cosY * (0.68 - rearPulse * 0.1)
        );
        this.dummy.rotation.set(
          rearPulse > 0.05 ? -0.95 - Math.sin(s.animPhase * 2) * 0.35 : gallop,
          bodyYaw,
          0
        );
        this.dummy.updateMatrix();
        this.horseLegFrontMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);

        this.dummy.position.set(
          s.pos.x - sinY * 0.68,
          s.pos.y + 0.48 + backSlopeY * 0.8,
          s.pos.z - cosY * 0.68
        );
        this.dummy.rotation.set(rearPulse > 0.05 ? 0.25 : -gallop, bodyYaw, 0);
        this.dummy.updateMatrix();
        this.horseLegBackMesh.setMatrixAt(s.horseIndex, this.dummy.matrix);
      }

      if (s.cannonIndex >= 0) {
        // ─── FULL NAPOLEONIC CANNON RECOIL -> SWAB/RELOAD -> ROLL-UP (SLOPE-ALIGNED!) ───
        const cyc = s.cannonCycle;
        let recoilDist = 0;
        let kickPitch = 0;
        let kickHop = 0;

        if (cyc < 0.08) {
          const t = cyc / 0.08;
          recoilDist = 2.45 * Math.sin(t * Math.PI * 0.5);
          kickPitch = -0.18 * Math.sin(t * Math.PI);
          kickHop = 0.22 * Math.sin(t * Math.PI);
        } else if (cyc < 0.65) {
          recoilDist = 2.45;
        } else if (cyc < 1.0) {
          const u = (cyc - 0.65) / 0.35;
          const ease = u * u * (3 - 2 * u);
          recoilDist = 2.45 * (1 - ease);
        }

        const wheelSpin = -recoilDist / 0.75;
        const cx = s.pos.x + sinY * (2.6 - recoilDist);
        const cz = s.pos.z + cosY * (2.6 - recoilDist);
        const cy = this.getWalkableY(cx, cz);
        const cSlope = s.slopePitch;

        this.dummy.position.set(cx, cy + 1.05 + kickHop, cz);
        this.dummy.rotation.set(-0.08 + cSlope + kickPitch, s.yaw, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.cannonBarrelMesh.setMatrixAt(s.cannonIndex, this.dummy.matrix);

        this.dummy.position.set(cx - sinY * 0.35, cy + 0.62 + kickHop * 0.6, cz - cosY * 0.35);
        this.dummy.rotation.set(cSlope + kickPitch * 0.5, s.yaw, 0);
        this.dummy.updateMatrix();
        this.cannonCarriageMesh.setMatrixAt(s.cannonIndex, this.dummy.matrix);

        this.dummy.position.set(cx + rx * 0.72, cy + 0.75 + kickHop * 0.4, cz + rz * 0.72);
        this.dummy.rotation.set(wheelSpin, s.yaw, 0);
        this.dummy.updateMatrix();
        this.cannonWheelMesh.setMatrixAt(s.cannonIndex * 2, this.dummy.matrix);

        this.dummy.position.set(cx - rx * 0.72, cy + 0.75 + kickHop * 0.4, cz - rz * 0.72);
        this.dummy.rotation.set(wheelSpin, s.yaw, 0);
        this.dummy.updateMatrix();
        this.cannonWheelMesh.setMatrixAt(s.cannonIndex * 2 + 1, this.dummy.matrix);

        if (s.cannonFlashTimer > 0) {
          const ft = s.cannonFlashTimer / 0.28;
          this.dummy.position.set(cx + sinY * 1.9, cy + 1.2 + kickHop, cz + cosY * 1.9);
          this.dummy.rotation.set(s.cannonFlashTimer * 18, s.yaw, 0);
          this.dummy.scale.set(0.9 + ft * 1.3, 0.9 + ft * 1.3, 1.4 + ft * 2.6);
        } else {
          this.dummy.position.set(0, -999, 0);
          this.dummy.scale.setScalar(0.001);
        }
        this.dummy.updateMatrix();
        this.cannonFlashMesh.setMatrixAt(s.cannonIndex, this.dummy.matrix);
      }
    }

    if (this.colorsDirty) {
      this.colorsDirty = false;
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
      this.cannonFlashMesh,
      this.bloodPoolMesh,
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
        formingSquare: r.formation === 'square' && r.squareReadiness < 0.85,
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
      bridges: this.environment.bridges.map((b) => ({
        id: b.id,
        name: b.name,
        x: b.x,
        z: b.z,
        angle: b.angle,
        length: b.length,
        intact: b.intact,
        isPontoon: b.isPontoon,
        building: b.buildProgress < 1,
        rigged: b.riggedTimer > 0,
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
