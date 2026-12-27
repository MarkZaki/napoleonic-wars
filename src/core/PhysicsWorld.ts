import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export type ColliderSurface = 'terrain' | 'mesa' | 'ruin' | 'glass';

export interface ColliderMeta {
  surface: ColliderSurface;
  climbable: boolean;
  label?: string;
}

export class PhysicsWorld {
  public world!: RAPIER.World;
  public RAPIER = RAPIER;
  private colliderMeta = new Map<number, ColliderMeta>();

  public async init(): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -24, z: 0 });
  }

  public step(dt: number): void {
    this.world.timestep = dt;
    this.world.step();
  }

  public getMeta(collider: RAPIER.Collider | null | undefined): ColliderMeta | undefined {
    if (!collider) return undefined;
    return this.colliderMeta.get(collider.handle);
  }

  public addStaticTrimesh(
    vertices: Float32Array,
    indices: Uint32Array,
    position: THREE.Vector3 = new THREE.Vector3(),
    meta: ColliderMeta = { surface: 'terrain', climbable: false }
  ): RAPIER.Collider {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
      position.x,
      position.y,
      position.z
    );
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.trimesh(vertices, indices);
    const collider = this.world.createCollider(colliderDesc, body);
    this.colliderMeta.set(collider.handle, meta);
    return collider;
  }

  public addStaticBox(
    position: THREE.Vector3,
    halfExtents: THREE.Vector3,
    rotationY = 0,
    meta: ColliderMeta = { surface: 'mesa', climbable: true }
  ): RAPIER.Collider {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
    const bodyDesc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(position.x, position.y, position.z)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z);
    const collider = this.world.createCollider(colliderDesc, body);
    this.colliderMeta.set(collider.handle, meta);
    return collider;
  }

  public addStaticCylinder(
    position: THREE.Vector3,
    halfHeight: number,
    radius: number,
    meta: ColliderMeta = { surface: 'mesa', climbable: true }
  ): RAPIER.Collider {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
      position.x,
      position.y,
      position.z
    );
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cylinder(halfHeight, radius);
    const collider = this.world.createCollider(colliderDesc, body);
    this.colliderMeta.set(collider.handle, meta);
    return collider;
  }

  public castRay(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxToi: number,
    excludeCollider?: RAPIER.Collider
  ): {
    toi: number;
    point: THREE.Vector3;
    normal: THREE.Vector3;
    collider: RAPIER.Collider;
    meta?: ColliderMeta;
  } | null {
    const ray = new RAPIER.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: direction.x, y: direction.y, z: direction.z }
    );
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxToi,
      true,
      undefined,
      undefined,
      excludeCollider
    );
    if (!hit) return null;
    const point = new THREE.Vector3(
      origin.x + direction.x * hit.timeOfImpact,
      origin.y + direction.y * hit.timeOfImpact,
      origin.z + direction.z * hit.timeOfImpact
    );
    const normal = new THREE.Vector3(hit.normal.x, hit.normal.y, hit.normal.z);
    return {
      toi: hit.timeOfImpact,
      point,
      normal,
      collider: hit.collider,
      meta: this.colliderMeta.get(hit.collider.handle),
    };
  }
}
