import * as THREE from 'three';
import { PhysicsWorld } from './PhysicsWorld';
import { Terrain } from '../world/Terrain';
import { SkyAndLighting } from '../world/SkyAndLighting';
import { Environment } from '../world/Environment';
import { TacticalCamera } from '../player/TacticalCamera';
import { BattleConfig, NapoleonicBattle } from '../gameplay/NapoleonicBattle';
import { SoundEngine } from '../audio/SoundEngine';
import { HUD } from '../ui/HUD';
import { MenuOverlay } from '../ui/MenuOverlay';

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private physics = new PhysicsWorld();
  private sound = new SoundEngine();

  private sky!: SkyAndLighting;
  private terrain!: Terrain;
  private environment!: Environment;
  private tacticalCamera!: TacticalCamera;
  private battle!: NapoleonicBattle;
  private hud!: HUD;
  private menu!: MenuOverlay;

  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();

  // Left-click box selection
  private isBoxDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;

  // Right-click drag formation & facing line
  private isRightDragging = false;
  private rightStartX = 0;
  private rightStartY = 0;
  private rightStartWorld: THREE.Vector3 | null = null;
  private bridgeToolMode: 'none' | 'build' | 'blow' = 'none';

  private menuOrbitAngle = 0.65;
  private timeScale = 1.0;
  private lastNonZeroSpeed = 1.0;
  private lastTime = 0;
  private rafId = 0;

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      52,
      container.clientWidth / container.clientHeight,
      0.5,
      2800
    );

    window.addEventListener('resize', this.onResize);
  }

  public async start(): Promise<void> {
    await this.physics.init();

    this.sky = new SkyAndLighting(this.scene);
    this.terrain = new Terrain(this.scene, this.physics, this.sky);
    this.environment = new Environment(this.scene, this.terrain, this.sky);

    this.tacticalCamera = new TacticalCamera(
      this.camera,
      this.terrain,
      this.renderer.domElement
    );

    this.battle = new NapoleonicBattle(
      this.scene,
      this.terrain,
      this.sky,
      this.environment,
      this.sound
    );

    this.hud = new HUD(
      this.container,
      this.terrain,
      this.environment.cityZones,
      this.environment.forestZones,
      {
        onSelectRegiment: (id, additive) => this.battle.selectRegimentById(id, additive),
        onSelectByType: (type, additive) => this.battle.selectRegimentsByType(type, additive),
        onFocusRegiment: (id) => {
          const reg = this.battle.regiments.find((r) => r.id === id);
          if (reg) this.tacticalCamera.focusOn(reg.center.x, reg.center.z, 36);
        },
        onSelectAll: () => this.battle.selectAllPlayerRegiments(),
        onCharge: () => this.battle.issueChargeOrder(),
        onHold: () => this.battle.issueHoldOrder(),
        onSetSpeed: (scale) => this.setBattleSpeed(scale),
        onSetFormation: (formation) => this.battle.setFormationForSelected(formation),
        onBuildBarrier: () => this.battle.buildArtilleryBarrierForSelected(),
        onToggleBuildBridge: () =>
          this.setBridgeToolMode(this.bridgeToolMode === 'build' ? 'none' : 'build'),
        onToggleBlowBridge: () =>
          this.setBridgeToolMode(this.bridgeToolMode === 'blow' ? 'none' : 'blow'),
        onToggleShotType: () => this.battle.toggleArtilleryShotForSelected(),
        onTriggerRally: () => this.battle.triggerGeneralRally(),
        onToggleFollowCam: () => this.toggleFollowCam(),
        onToggleMusic: () => this.sound.toggleMusic(),
        onToggleMute: () => this.sound.toggleMute(),
        onLaunchBattle: () => this.battle.launchBattleFromDeployment(),
        onMinimapClick: (wx, wz) => this.tacticalCamera.focusOn(wx, wz),
      }
    );
    this.hud.setVisible(false);

    this.battle.onCallout = (text, worldPos, color) => {
      this.hud.addCallout(text, worldPos, color);
    };

    this.battle.onBattleEnd = (winner, overview) => {
      this.menu.showBattleEnd(winner, overview);
    };

    this.menu = new MenuOverlay(
      this.container,
      (config) => this.beginDeployment(config),
      (config) => this.beginDeployment(config)
    );
    this.menu.showStart();

    this.bindCommanderControls();

    (window as unknown as Record<string, unknown>).__AUSTERLITZ__ = {
      game: this,
      battle: this.battle,
      camera: this.tacticalCamera,
      terrain: this.terrain,
    };

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private setBattleSpeed(scale: number): void {
    this.timeScale = scale;
    if (scale > 0) this.lastNonZeroSpeed = scale;
    this.hud.setActiveSpeed(scale);
  }

  private setBridgeToolMode(mode: 'none' | 'build' | 'blow'): void {
    this.bridgeToolMode = mode;
    this.hud.setBridgeToolMode(mode);
    if (mode !== 'build') this.battle.clearBridgePreview();
    this.battle.highlightBridgesForDemolition(mode === 'blow');
  }

  private beginDeployment(config: BattleConfig): void {
    this.sound.unlock();
    this.setBridgeToolMode('none');

    // Rebuild selected battlefield terrain (or fresh Random Map!), water, bridges, atmosphere & minimap
    this.terrain.rebuild(config.battlefield, config.randomSeed);
    this.sky.setBattlefieldAtmosphere(config.battlefield, this.terrain.randomConfig?.biome);
    this.environment.rebuild(config.battlefield);

    const titles: Record<BattleConfig['battlefield'], string> = {
      austerlitz: 'AUSTERLITZ 1805',
      waterloo: 'WATERLOO 1815',
      borodino: 'BORODINO 1812',
      random: this.terrain.randomConfig?.title ?? 'RANDOM BATTLEFIELD',
    };
    this.hud.rebakeMinimap(
      titles[config.battlefield],
      this.terrain,
      this.environment.cityZones,
      this.environment.forestZones
    );

    this.battle.enterDeploymentPhase(config);
    this.setBattleSpeed(1.0);
    this.tacticalCamera.resetOverview(config.playerFaction === 'coalition');
    this.hud.setVisible(true);
  }

  private toggleFollowCam(): void {
    if (this.tacticalCamera.followingRegimentId !== null) {
      this.tacticalCamera.setFollowRegiment(null);
      return;
    }
    const sel = this.battle.regiments.find(
      (r) =>
        r.faction === this.battle.playerFaction &&
        r.selected &&
        r.aliveCount > 0 &&
        !r.inReserve
    );
    if (sel) {
      this.tacticalCamera.setFollowRegiment(sel.id);
    }
  }

  private isControlActive(): boolean {
    return (this.battle.deploymentPhase || this.battle.battleActive) && !this.battle.winner;
  }

  private bindCommanderControls(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    dom.addEventListener('mousedown', (e) => {
      if (!this.isControlActive()) return;

      if (this.bridgeToolMode !== 'none') {
        if (e.button === 2) {
          this.setBridgeToolMode('none');
          return;
        }
        if (e.button === 0 && !e.altKey) {
          const hit = this.raycastTerrain(e.clientX, e.clientY);
          if (hit) {
            if (this.bridgeToolMode === 'build') {
              const built = this.battle.tryBuildPontoonBridgeAt(hit);
              if (built && !e.shiftKey) this.setBridgeToolMode('none');
            } else if (this.bridgeToolMode === 'blow') {
              const blown = this.battle.tryBlowBridgeAt(hit, this.camera.position);
              if (blown && !e.shiftKey) this.setBridgeToolMode('none');
            }
          }
          return;
        }
      }

      if (e.button === 0 && !e.altKey) {
        this.isBoxDragging = true;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
      } else if (e.button === 2) {
        this.isRightDragging = true;
        this.rightStartX = e.clientX;
        this.rightStartY = e.clientY;
        this.rightStartWorld = this.raycastTerrain(e.clientX, e.clientY);
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.bridgeToolMode === 'build' && this.isControlActive()) {
        const hover = this.raycastTerrain(e.clientX, e.clientY);
        this.battle.previewPontoonBridgeAt(hover);
      }
      if (this.isBoxDragging) {
        const dist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
        if (dist > 8) {
          this.hud.setSelectionBox(true, this.dragStartX, this.dragStartY, e.clientX, e.clientY);
        }
      }
      if (this.isRightDragging && this.rightStartWorld) {
        const dist = Math.hypot(e.clientX - this.rightStartX, e.clientY - this.rightStartY);
        if (dist > 14) {
          const curWorld = this.raycastTerrain(e.clientX, e.clientY);
          this.battle.updateDragOrderPreview(this.rightStartWorld, curWorld);
        } else {
          this.battle.updateDragOrderPreview(null, null);
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.isBoxDragging) {
        this.isBoxDragging = false;
        this.hud.setSelectionBox(false);
        if (!this.isControlActive()) return;

        const dist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
        const rect = dom.getBoundingClientRect();
        if (dist > 10) {
          this.battle.selectInScreenBox(
            (this.dragStartX - rect.left) / rect.width,
            (this.dragStartY - rect.top) / rect.height,
            (e.clientX - rect.left) / rect.width,
            (e.clientY - rect.top) / rect.height,
            this.camera,
            e.shiftKey
          );
        } else {
          const hitPt = this.raycastTerrain(e.clientX, e.clientY);
          this.battle.selectAtScreenAndWorld(
            e.clientX,
            e.clientY,
            rect,
            this.camera,
            hitPt,
            e.shiftKey
          );
        }
      } else if (e.button === 2 && this.isRightDragging) {
        this.isRightDragging = false;
        const startWorld = this.rightStartWorld;
        this.rightStartWorld = null;
        this.battle.updateDragOrderPreview(null, null);

        if (!this.isControlActive()) return;

        const dist = Math.hypot(e.clientX - this.rightStartX, e.clientY - this.rightStartY);
        const endWorld = this.raycastTerrain(e.clientX, e.clientY);
        if (dist > 16 && startWorld && endWorld) {
          // Right-click drag: draw formation line & custom facing!
          this.battle.issueDragFormationOrder(startWorld, endWorld);
        } else if (endWorld ?? startWorld) {
          this.battle.issueRightClickOrder(
            (endWorld ?? startWorld)!,
            e.clientX,
            e.clientY,
            dom.getBoundingClientRect(),
            this.camera
          );
        }
      }
    });

    window.addEventListener('keydown', (e) => {
      if (!this.isControlActive()) return;
      if (e.code === 'Enter' && this.battle.deploymentPhase) {
        this.battle.launchBattleFromDeployment();
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.battle.selectAllPlayerRegiments();
      } else if (e.code === 'KeyP') {
        this.setBattleSpeed(this.timeScale === 0 ? this.lastNonZeroSpeed : 0);
      } else if (e.code === 'KeyC') {
        this.battle.issueChargeOrder();
      } else if (e.code === 'KeyH') {
        this.battle.issueHoldOrder();
      } else if (e.code === 'KeyZ') {
        this.battle.setFormationForSelected('line');
      } else if (e.code === 'KeyX') {
        this.battle.setFormationForSelected('column');
      } else if (e.code === 'KeyV') {
        this.battle.setFormationForSelected('square');
      } else if (e.code === 'KeyU') {
        this.battle.setFormationForSelected('skirmish');
      } else if (e.code === 'Tab') {
        e.preventDefault();
        this.toggleFollowCam();
      } else if (e.code === 'KeyB') {
        this.battle.buildArtilleryBarrierForSelected();
      } else if (e.code === 'KeyN') {
        this.setBridgeToolMode(this.bridgeToolMode === 'build' ? 'none' : 'build');
      } else if (e.code === 'KeyK') {
        this.setBridgeToolMode(this.bridgeToolMode === 'blow' ? 'none' : 'blow');
      } else if (e.code === 'Escape' && this.bridgeToolMode !== 'none') {
        this.setBridgeToolMode('none');
      } else if (e.code === 'KeyT') {
        this.battle.toggleArtilleryShotForSelected();
      } else if (e.code === 'KeyG') {
        this.battle.triggerGeneralRally();
      } else if (e.code === 'KeyM') {
        const muted = this.sound.toggleMute();
        this.hud.setMuteIcon(muted);
      } else if (e.code.startsWith('Digit')) {
        const num = Number(e.code.replace('Digit', ''));
        if (num >= 1 && num <= 9) {
          const own = this.battle.regiments.filter(
            (r) => r.faction === this.battle.playerFaction && !r.inReserve
          );
          const pick = own[num - 1];
          if (pick) this.battle.selectRegimentById(pick.id, e.shiftKey);
        }
      }
    });
  }

  private raycastTerrain(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const targets: THREE.Object3D[] = this.terrain.waterMesh
      ? [this.terrain.mesh, this.terrain.waterMesh]
      : [this.terrain.mesh];
    const hits = this.raycaster.intersectObjects(targets, false);
    return hits.length > 0 ? hits[0].point : null;
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    let focusPos: THREE.Vector3;
    if ((!this.battle.battleActive && !this.battle.deploymentPhase) || this.battle.winner) {
      this.menuOrbitAngle += dt * 0.065;
      const radius = 500;
      this.camera.position.set(
        Math.cos(this.menuOrbitAngle) * radius,
        215,
        Math.sin(this.menuOrbitAngle) * radius
      );
      this.camera.lookAt(0, 32, 0);
      focusPos = new THREE.Vector3(0, 32, 0);
    } else {
      if (this.tacticalCamera.followingRegimentId !== null) {
        const followed = this.battle.regiments.find(
          (r) => r.id === this.tacticalCamera.followingRegimentId && r.aliveCount > 0
        );
        if (followed) {
          this.tacticalCamera.updateFollowTarget(followed.center, followed.facingYaw);
        } else {
          this.tacticalCamera.setFollowRegiment(null);
        }
      }
      this.tacticalCamera.update(dt, !this.isBoxDragging && !this.isRightDragging);
      focusPos = this.tacticalCamera.target;
    }

    this.battle.update(dt, this.camera.position, this.timeScale);
    this.terrain.updateWater(dt);
    this.sky.update(focusPos, dt, this.battle.battleElapsed);
    this.sound.updateMarchMusic(
      dt,
      this.battle.battleActive && !this.battle.winner && this.timeScale > 0
    );

    const overview = this.battle.getOverview(this.camera);
    this.hud.update(dt, overview, this.camera, focusPos, this.tacticalCamera.yaw);

    this.renderer.render(this.scene, this.camera);
  };

  private onResize = (): void => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.tacticalCamera?.dispose();
    this.renderer.dispose();
  }
}
