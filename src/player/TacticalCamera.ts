import * as THREE from 'three';
import { Terrain } from '../world/Terrain';

export class TacticalCamera {
  public target = new THREE.Vector3(12, 26, 220);
  public yaw = 0;
  public pitch = 0.72;
  public distance = 210;
  public followingRegimentId: number | null = null;

  private desiredTarget = new THREE.Vector3(12, 26, 220);
  private desiredYaw = 0;
  private pitchOffset = 0;
  private desiredDistance = 210;

  private keysDown = new Set<string>();
  private isPanDragging = false;
  private isOrbitDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private mouseX = -1;
  private mouseY = -1;
  private mouseInside = false;

  constructor(
    public camera: THREE.PerspectiveCamera,
    private terrain: Terrain,
    private domElement: HTMLElement
  ) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    domElement.addEventListener('wheel', this.onWheel, { passive: false });
    domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    domElement.addEventListener('mouseleave', this.onMouseLeave);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keysDown.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private onMouseLeave = (): void => {
    this.mouseInside = false;
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    // Smooth zoom that works well with both discrete mouse wheels and trackpads
    const clampedDelta = THREE.MathUtils.clamp(e.deltaY, -140, 140);
    const factor = Math.exp(clampedDelta * 0.0018);
    this.desiredDistance = THREE.MathUtils.clamp(this.desiredDistance * factor, 9, 520);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (e.button === 1) {
      e.preventDefault();
      if (e.shiftKey || e.altKey) {
        this.isOrbitDragging = true;
      } else {
        this.isPanDragging = true;
      }
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    } else if (e.button === 0 && e.altKey) {
      e.preventDefault();
      this.isOrbitDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    this.mouseX = e.clientX;
    this.mouseY = e.clientY;
    this.mouseInside = true;

    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;

    if (this.isPanDragging) {
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      // Drag the ground directly under the mouse (scaled by zoom altitude)
      const scale = this.distance * 0.00185;
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      this.desiredTarget.x += (-rightX * dx + fwdX * dy) * scale;
      this.desiredTarget.z += (-rightZ * dx + fwdZ * dy) * scale;
      this.clampTarget();
    } else if (this.isOrbitDragging) {
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.desiredYaw -= dx * 0.0055;
      this.pitchOffset = THREE.MathUtils.clamp(this.pitchOffset + dy * 0.004, -0.35, 0.45);
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 1) {
      this.isPanDragging = false;
      this.isOrbitDragging = false;
    } else if (e.button === 0) {
      this.isOrbitDragging = false;
    }
  };

  private clampTarget(): void {
    this.desiredTarget.x = THREE.MathUtils.clamp(this.desiredTarget.x, -880, 880);
    this.desiredTarget.z = THREE.MathUtils.clamp(this.desiredTarget.z, -880, 880);
  }

  public focusOn(x: number, z: number, zoomTo?: number): void {
    this.followingRegimentId = null;
    this.desiredTarget.x = THREE.MathUtils.clamp(x, -880, 880);
    this.desiredTarget.z = THREE.MathUtils.clamp(z, -880, 880);
    if (zoomTo !== undefined) {
      this.desiredDistance = THREE.MathUtils.clamp(zoomTo, 9, 520);
    }
  }

  public setFollowRegiment(id: number | null): void {
    this.followingRegimentId = id;
    if (id !== null) {
      this.desiredDistance = 18;
      this.pitchOffset = -0.14;
    } else {
      this.pitchOffset = 0;
      this.desiredDistance = Math.max(this.desiredDistance, 75);
    }
  }

  public updateFollowTarget(pos: THREE.Vector3, facingYaw: number): void {
    if (this.followingRegimentId === null) return;
    this.desiredTarget.set(pos.x, pos.y + 1.8, pos.z);
    // Position camera behind the brigade looking forward along their line of charge/fire!
    this.desiredYaw = facingYaw + Math.PI;
  }

  public resetOverview(forCoalition = false): void {
    this.followingRegimentId = null;
    this.desiredTarget.set(12, 26, forCoalition ? -220 : 220);
    this.desiredYaw = forCoalition ? Math.PI : 0;
    this.pitchOffset = 0;
    this.desiredDistance = 225;
  }

  public update(dt: number, allowEdgePan = true): void {
    // Rotate with Q / E
    if (this.keysDown.has('KeyQ')) this.desiredYaw += dt * 1.45;
    if (this.keysDown.has('KeyE')) this.desiredYaw -= dt * 1.45;

    // Keyboard zoom shortcuts (+ / -)
    if (this.keysDown.has('Equal') || this.keysDown.has('NumpadAdd')) {
      this.desiredDistance = Math.max(9, this.desiredDistance * Math.exp(-1.5 * dt));
    }
    if (this.keysDown.has('Minus') || this.keysDown.has('NumpadSubtract')) {
      this.desiredDistance = Math.min(520, this.desiredDistance * Math.exp(1.5 * dt));
    }

    // Pan with WASD / Arrow keys
    let moveF = 0;
    let moveR = 0;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) moveF += 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) moveF -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) moveR += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) moveR -= 1;

    // Screen-edge mouse panning (move cursor near viewport borders to glide across the field!)
    if (
      allowEdgePan &&
      this.mouseInside &&
      !this.isPanDragging &&
      !this.isOrbitDragging &&
      moveF === 0 &&
      moveR === 0
    ) {
      const margin = 26;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (this.mouseX >= 0 && this.mouseX < margin) moveR -= 1;
      else if (this.mouseX > w - margin && this.mouseX <= w) moveR += 1;
      if (this.mouseY >= 0 && this.mouseY < margin) moveF += 1;
      else if (this.mouseY > h - margin && this.mouseY <= h) moveF -= 1;
    }

    if (moveF !== 0 || moveR !== 0) {
      // Manual WASD pan exits Cinematic Follow-Unit mode cleanly
      if (this.followingRegimentId !== null) {
        this.followingRegimentId = null;
        this.pitchOffset = 0;
      }
      const len = Math.hypot(moveF, moveR);
      moveF /= len;
      moveR /= len;

      const panSpeed =
        (24 + this.distance * 0.92) * (this.keysDown.has('ShiftLeft') ? 1.8 : 1.0);
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      this.desiredTarget.x += (fwdX * moveF + rightX * moveR) * panSpeed * dt;
      this.desiredTarget.z += (fwdZ * moveF + rightZ * moveR) * panSpeed * dt;
      this.clampTarget();
    }

    const groundY = this.terrain.getHeightAt(this.desiredTarget.x, this.desiredTarget.z);
    // Focus slightly lower when zoomed right down to soldiers
    const zoomNorm = THREE.MathUtils.clamp((this.desiredDistance - 9) / (180 - 9), 0, 1);
    this.desiredTarget.y = groundY + THREE.MathUtils.lerp(1.4, 2.5, zoomNorm);

    // Total-War style dynamic pitch: swoop low (~20°) when zoomed in on soldiers, rise (~52°) when zoomed out!
    const autoPitch = THREE.MathUtils.lerp(0.32, 0.92, Math.pow(zoomNorm, 0.72));
    const targetPitch = THREE.MathUtils.clamp(autoPitch + this.pitchOffset, 0.18, 1.32);

    const k = 1 - Math.exp(-13 * dt);
    this.target.lerp(this.desiredTarget, k);
    this.yaw = THREE.MathUtils.lerp(this.yaw, this.desiredYaw, k);
    this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, k);
    this.distance = THREE.MathUtils.lerp(this.distance, this.desiredDistance, k);

    const cosP = Math.cos(this.pitch);
    const camX = this.target.x + Math.sin(this.yaw) * cosP * this.distance;
    const camZ = this.target.z + Math.cos(this.yaw) * cosP * this.distance;
    let camY = this.target.y + Math.sin(this.pitch) * this.distance;

    const camGround = this.terrain.getHeightAt(camX, camZ);
    const minClearance = this.distance < 25 ? 2.4 : 5.0;
    if (camY < camGround + minClearance) camY = camGround + minClearance;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.target);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.domElement.removeEventListener('mouseleave', this.onMouseLeave);
  }
}
