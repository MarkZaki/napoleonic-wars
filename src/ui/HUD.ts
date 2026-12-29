import * as THREE from 'three';
import {
  BattleOverview,
  FormationType,
  RegimentSummary,
  UnitType,
} from '../gameplay/NapoleonicBattle';
import { Terrain } from '../world/Terrain';
import { CityZone, ForestZone } from '../world/Environment';

export interface HUDCallbacks {
  onSelectRegiment: (id: number, additive: boolean) => void;
  onSelectByType: (type: UnitType, additive: boolean) => void;
  onFocusRegiment: (id: number) => void;
  onSelectAll: () => void;
  onCharge: () => void;
  onHold: () => void;
  onSetSpeed: (scale: number) => void;
  onSetFormation: (formation: FormationType) => void;
  onBuildBarrier: () => void;
  onToggleBuildBridge: () => void;
  onToggleBlowBridge: () => void;
  onToggleShotType: () => void;
  onTriggerRally: () => void;
  onToggleFollowCam: () => void;
  onToggleMusic: () => boolean;
  onToggleMute: () => boolean;
  onLaunchBattle: () => void;
  onMinimapClick: (worldX: number, worldZ: number) => void;
}

interface FloatingCallout {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  age: number;
  maxAge: number;
}

export class HUD {
  private container: HTMLDivElement;
  private bannersLayer: HTMLDivElement;
  private calloutsLayer: HTMLDivElement;
  private selectionBoxEl: HTMLDivElement;
  private frenchCountEl: HTMLSpanElement;
  private coalitionCountEl: HTMLSpanElement;
  private balanceFillEl: HTMLDivElement;
  private fpsEl: HTMLSpanElement;
  private brandTitleEl!: HTMLDivElement;
  private mapLabelEl!: HTMLDivElement;
  private muteBtn: HTMLButtonElement;
  private musicBtn: HTMLButtonElement;
  private rallyBtn: HTMLButtonElement;
  private followBtn: HTMLButtonElement;
  private buildBridgeBtn!: HTMLButtonElement;
  private blowBridgeBtn!: HTMLButtonElement;
  private toolBannerEl!: HTMLDivElement;
  private pausedBannerEl: HTMLDivElement;
  private deployBannerEl: HTMLDivElement;
  private speedButtons = new Map<number, HTMLButtonElement>();
  private cardsRow: HTMLDivElement;

  // Interactive Tactical Minimap
  private minimapCanvas: HTMLCanvasElement;
  private minimapCtx: CanvasRenderingContext2D;
  private minimapBaseCanvas: HTMLCanvasElement;
  private minimapDragging = false;
  private terrainSize = 2000;

  private bannerEls = new Map<number, HTMLDivElement>();
  private cardEls = new Map<number, HTMLButtonElement>();
  private callouts: FloatingCallout[] = [];
  private tmpProj = new THREE.Vector3();

  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentFps = 60;

  constructor(
    parent: HTMLElement,
    terrain: Terrain,
    cityZones: CityZone[],
    forestZones: ForestZone[],
    private callbacks: HUDCallbacks
  ) {
    this.terrainSize = terrain.size;

    this.container = document.createElement('div');
    this.container.style.cssText = `
      position: absolute;
      inset: 0;
      pointer-events: none;
      display: none;
      flex-direction: column;
      justify-content: space-between;
      padding: 12px 16px;
      font-family: 'Segoe UI', system-ui, sans-serif;
    `;

    this.bannersLayer = document.createElement('div');
    this.bannersLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;';

    this.calloutsLayer = document.createElement('div');
    this.calloutsLayer.style.cssText =
      'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:9;';

    this.selectionBoxEl = document.createElement('div');
    this.selectionBoxEl.style.cssText = `
      position: absolute;
      display: none;
      border: 1.5px solid #7ef5e8;
      background: rgba(126, 245, 232, 0.14);
      pointer-events: none;
      z-index: 10;
    `;

    // Top row: Brand | Balance of Power | Speed + Audio + FPS
    const topRow = document.createElement('div');
    topRow.style.cssText =
      'display:flex;justify-content:space-between;align-items:flex-start;z-index:5;';

    const brand = document.createElement('div');
    brand.style.cssText = `
      background: rgba(14, 20, 32, 0.8);
      border: 1px solid rgba(214, 175, 86, 0.48);
      border-radius: 6px;
      padding: 6px 13px;
      backdrop-filter: blur(4px);
    `;
    this.brandTitleEl = document.createElement('div');
    this.brandTitleEl.style.cssText =
      'font-size: 13px; letter-spacing: 0.22em; color: #f3d27d; font-weight: 700; font-family: Georgia, serif;';
    this.brandTitleEl.textContent = 'AUSTERLITZ 1805';
    const brandSub = document.createElement('div');
    brandSub.style.cssText = 'font-size: 10px; color: #c7d2de; margin-top: 1px;';
    brandSub.textContent = '2 km × 2 km · Grand Tactical Command';
    brand.append(this.brandTitleEl, brandSub);

    const balanceBox = document.createElement('div');
    balanceBox.style.cssText = `
      background: rgba(14, 20, 32, 0.84);
      border: 1px solid rgba(214, 175, 86, 0.5);
      border-radius: 8px;
      padding: 7px 18px;
      min-width: 380px;
      backdrop-filter: blur(5px);
    `;
    const countsRow = document.createElement('div');
    countsRow.style.cssText =
      'display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;letter-spacing:0.1em;margin-bottom:5px;';
    this.frenchCountEl = document.createElement('span');
    this.frenchCountEl.style.color = '#6ea8ff';
    const midLabel = document.createElement('span');
    midLabel.textContent = 'BATTLE STRENGTH';
    midLabel.style.cssText = 'font-size:10px;color:#d8b566;opacity:0.9;';
    this.coalitionCountEl = document.createElement('span');
    this.coalitionCountEl.style.color = '#78cc86';
    countsRow.append(this.frenchCountEl, midLabel, this.coalitionCountEl);

    const barTrack = document.createElement('div');
    barTrack.style.cssText =
      'width:100%;height:9px;background:#3a7a48;border-radius:5px;overflow:hidden;border:1px solid rgba(255,255,255,0.18);';
    this.balanceFillEl = document.createElement('div');
    this.balanceFillEl.style.cssText =
      'width:50%;height:100%;background:linear-gradient(90deg, #2b64c9 0%, #6ea8ff 100%);transition:width 0.2s ease;';
    barTrack.appendChild(this.balanceFillEl);
    balanceBox.append(countsRow, barTrack);

    const rightTop = document.createElement('div');
    rightTop.style.cssText = 'display:flex;align-items:center;gap:6px;pointer-events:auto;';

    const speedBox = document.createElement('div');
    speedBox.style.cssText = `
      display: flex;
      gap: 3px;
      background: rgba(14, 20, 32, 0.82);
      border: 1px solid rgba(214, 175, 86, 0.42);
      border-radius: 6px;
      padding: 3px;
      backdrop-filter: blur(4px);
    `;
    const speeds: [number, string][] = [
      [0, '⏸'],
      [0.5, '0.5×'],
      [1, '1×'],
      [2, '2×'],
    ];
    for (const [val, label] of speeds) {
      const btn = document.createElement('button');
      btn.textContent = label;
      btn.style.cssText = `
        cursor: pointer;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 700;
        border-radius: 4px;
        border: 1px solid transparent;
        background: transparent;
        color: #d6dde6;
      `;
      btn.onmousedown = (e) => e.stopPropagation();
      btn.onclick = () => this.callbacks.onSetSpeed(val);
      speedBox.appendChild(btn);
      this.speedButtons.set(val, btn);
    }

    this.musicBtn = document.createElement('button');
    this.musicBtn.textContent = '🥁';
    this.musicBtn.title = 'Toggle Ambient War Drums & Horns';
    this.musicBtn.style.cssText = `
      cursor: pointer;
      padding: 5px 8px;
      font-size: 12px;
      background: rgba(14, 20, 32, 0.8);
      border: 1px solid rgba(214, 175, 86, 0.38);
      border-radius: 6px;
      color: #f3d27d;
    `;
    this.musicBtn.onmousedown = (e) => e.stopPropagation();
    this.musicBtn.onclick = () => {
      const on = this.callbacks.onToggleMusic();
      this.musicBtn.style.opacity = on ? '1' : '0.4';
    };

    this.muteBtn = document.createElement('button');
    this.muteBtn.textContent = '🔊';
    this.muteBtn.title = 'Toggle Sound (M)';
    this.muteBtn.style.cssText = this.musicBtn.style.cssText;
    this.muteBtn.onmousedown = (e) => e.stopPropagation();
    this.muteBtn.onclick = () => {
      const muted = this.callbacks.onToggleMute();
      this.muteBtn.textContent = muted ? '🔇' : '🔊';
    };

    const fpsBox = document.createElement('div');
    fpsBox.style.cssText = `
      background: rgba(14, 20, 32, 0.74);
      border: 1px solid rgba(214, 175, 86, 0.32);
      border-radius: 6px;
      padding: 6px 10px;
      font-size: 11px;
      backdrop-filter: blur(4px);
    `;
    this.fpsEl = document.createElement('span');
    this.fpsEl.style.color = '#9ed6a8';
    fpsBox.appendChild(this.fpsEl);

    rightTop.append(speedBox, this.musicBtn, this.muteBtn, fpsBox);
    topRow.append(brand, balanceBox, rightTop);

    // Paused Banner
    this.pausedBannerEl = document.createElement('div');
    this.pausedBannerEl.style.cssText = `
      position: absolute;
      left: 50%;
      top: 72px;
      transform: translateX(-50%);
      display: none;
      background: rgba(15, 22, 34, 0.9);
      border: 1px solid #f3d27d;
      border-radius: 6px;
      padding: 6px 18px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: #f3d27d;
      pointer-events: none;
      z-index: 6;
    `;
    this.pausedBannerEl.textContent = 'PAUSED · ISSUE ORDERS & FORMATIONS FREELY (P TO RESUME)';

    // Deployment Phase Banner
    this.deployBannerEl = document.createElement('div');
    this.deployBannerEl.style.cssText = `
      position: absolute;
      left: 50%;
      top: 72px;
      transform: translateX(-50%);
      display: none;
      align-items: center;
      gap: 16px;
      background: rgba(14, 22, 36, 0.92);
      border: 2px solid #f3d27d;
      border-radius: 8px;
      padding: 9px 18px;
      pointer-events: auto;
      z-index: 8;
      box-shadow: 0 10px 32px rgba(0, 0, 0, 0.55);
      backdrop-filter: blur(6px);
    `;
    const deployText = document.createElement('div');
    deployText.style.cssText = 'font-size:11px;color:#e6edf5;line-height:1.45;';
    deployText.innerHTML = `
      <div style="font-weight:800;letter-spacing:0.16em;color:#7ef5e8;">DEPLOYMENT PHASE</div>
      <div>RMB-Click or RMB-Drag behind the cyan line to place &amp; orient brigades · Formations (Z/X/V) · Artillery Barriers (B)</div>
    `;
    const launchBtn = document.createElement('button');
    launchBtn.textContent = 'BEGIN BATTLE [ENTER]';
    launchBtn.style.cssText = `
      cursor: pointer;
      padding: 9px 20px;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.14em;
      color: #121822;
      background: linear-gradient(135deg, #f5d480 0%, #c99232 100%);
      border: 1px solid #fff0c2;
      border-radius: 6px;
      white-space: nowrap;
      box-shadow: 0 0 20px rgba(243, 210, 125, 0.5);
    `;
    launchBtn.onmousedown = (e) => e.stopPropagation();
    launchBtn.onclick = () => this.callbacks.onLaunchBattle();
    this.deployBannerEl.append(deployText, launchBtn);

    // Bottom Layout: Command Dock (left/center) + Tactical Minimap (bottom-right)
    const bottomArea = document.createElement('div');
    bottomArea.style.cssText =
      'display:flex;justify-content:space-between;align-items:flex-end;gap:12px;z-index:5;pointer-events:none;';

    const bottomDock = document.createElement('div');
    bottomDock.style.cssText =
      'display:flex;flex-direction:column;align-items:flex-start;gap:6px;flex:1;min-width:0;pointer-events:none;';

    const orderBar = document.createElement('div');
    orderBar.style.cssText = 'display:flex;gap:5px;flex-wrap:wrap;align-items:center;pointer-events:auto;';

    const makeCmdBtn = (label: string, accent: string, onClick: (e: MouseEvent) => void) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = `
        cursor: pointer;
        padding: 4px 8px;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.06em;
        color: #f4ece0;
        background: rgba(15, 22, 34, 0.86);
        border: 1px solid ${accent};
        border-radius: 4px;
        backdrop-filter: blur(4px);
      `;
      b.onmousedown = (e) => e.stopPropagation();
      b.onclick = (e) => onClick(e);
      return b;
    };

    this.rallyBtn = makeCmdBtn('★ RALLY [G]', '#f5cc5a', () => this.callbacks.onTriggerRally());
    this.followBtn = makeCmdBtn('🎥 FOLLOW [TAB]', '#c79dff', () =>
      this.callbacks.onToggleFollowCam()
    );
    this.buildBridgeBtn = makeCmdBtn('🌉 BRIDGE [N]', '#5ef2a8', () =>
      this.callbacks.onToggleBuildBridge()
    );
    this.blowBridgeBtn = makeCmdBtn('💥 BLOW [K]', '#ff5b4d', () =>
      this.callbacks.onToggleBlowBridge()
    );

    orderBar.append(
      makeCmdBtn('ALL [SPC]', '#6ea8ff', () => this.callbacks.onSelectAll()),
      makeCmdBtn('⚔ INF', '#7aaeff', (e) => this.callbacks.onSelectByType('infantry', e.shiftKey)),
      makeCmdBtn('♞ CAV', '#f0a65a', (e) => this.callbacks.onSelectByType('cavalry', e.shiftKey)),
      makeCmdBtn('✹ ART', '#ff8052', (e) => this.callbacks.onSelectByType('artillery', e.shiftKey)),
      makeCmdBtn('★ GEN', '#f5cc5a', (e) => this.callbacks.onSelectByType('general', e.shiftKey)),
      makeCmdBtn('CHARGE [C]', '#ff6b5e', () => this.callbacks.onCharge()),
      makeCmdBtn('HOLD [H]', '#f3d27d', () => this.callbacks.onHold()),
      makeCmdBtn('LINE [Z]', '#7ef5e8', () => this.callbacks.onSetFormation('line')),
      makeCmdBtn('COL [X]', '#7ef5e8', () => this.callbacks.onSetFormation('column')),
      makeCmdBtn('SQR [V]', '#7ef5e8', () => this.callbacks.onSetFormation('square')),
      makeCmdBtn('SKIRM [U]', '#7ef5e8', () => this.callbacks.onSetFormation('skirmish')),
      makeCmdBtn('BARRIER [B]', '#e0a938', () => this.callbacks.onBuildBarrier()),
      this.buildBridgeBtn,
      this.blowBridgeBtn,
      makeCmdBtn('RND/CAN [T]', '#ff8f52', () => this.callbacks.onToggleShotType()),
      this.rallyBtn,
      this.followBtn
    );

    this.cardsRow = document.createElement('div');
    this.cardsRow.style.cssText =
      'display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-start;pointer-events:auto;max-height:112px;overflow-y:auto;padding:2px 4px 2px 0;';

    bottomDock.append(orderBar, this.cardsRow);

    // Interactive Tactical Minimap (196 × 196)
    const mapWrap = document.createElement('div');
    mapWrap.style.cssText = `
      position: relative;
      pointer-events: auto;
      background: rgba(12, 18, 28, 0.9);
      border: 2px solid rgba(214, 175, 86, 0.65);
      border-radius: 8px;
      padding: 4px;
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.6);
      flex-shrink: 0;
    `;
    this.mapLabelEl = document.createElement('div');
    this.mapLabelEl.textContent = 'AUSTERLITZ · MINIMAP';
    this.mapLabelEl.style.cssText =
      'font-size:9px;letter-spacing:0.14em;color:#f3d27d;text-align:center;margin-bottom:3px;font-weight:700;';

    this.minimapCanvas = document.createElement('canvas');
    this.minimapCanvas.width = 188;
    this.minimapCanvas.height = 188;
    this.minimapCanvas.style.cssText = 'display:block;border-radius:4px;cursor:crosshair;';
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;

    this.minimapBaseCanvas = document.createElement('canvas');
    this.minimapBaseCanvas.width = 188;
    this.minimapBaseCanvas.height = 188;
    this.bakeMinimapBase(terrain, cityZones, forestZones);

    const handleMapPointer = (e: MouseEvent) => {
      const rect = this.minimapCanvas.getBoundingClientRect();
      const nx = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0, 1);
      const ny = THREE.MathUtils.clamp((e.clientY - rect.top) / rect.height, 0, 1);
      const wx = (nx - 0.5) * this.terrainSize;
      const wz = (ny - 0.5) * this.terrainSize;
      this.callbacks.onMinimapClick(wx, wz);
    };

    this.minimapCanvas.addEventListener('mousedown', (e) => {
      e.stopPropagation();
      if (e.button === 0) {
        this.minimapDragging = true;
        handleMapPointer(e);
      }
    });
    window.addEventListener('mousemove', (e) => {
      if (this.minimapDragging) handleMapPointer(e);
    });
    window.addEventListener('mouseup', () => {
      this.minimapDragging = false;
    });

    mapWrap.append(this.mapLabelEl, this.minimapCanvas);
    bottomArea.append(bottomDock, mapWrap);

    this.toolBannerEl = document.createElement('div');
    this.toolBannerEl.style.cssText = `
      position: absolute;
      left: 50%;
      top: 126px;
      transform: translateX(-50%);
      display: none;
      background: rgba(12, 20, 32, 0.92);
      border: 1.5px solid #5ef2a8;
      border-radius: 6px;
      padding: 6px 16px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.12em;
      color: #5ef2a8;
      pointer-events: none;
      z-index: 9;
    `;

    this.container.append(
      this.bannersLayer,
      this.calloutsLayer,
      this.selectionBoxEl,
      this.pausedBannerEl,
      this.deployBannerEl,
      this.toolBannerEl,
      topRow,
      bottomArea
    );
    parent.appendChild(this.container);
    this.setActiveSpeed(1);
  }

  public setBridgeToolMode(mode: 'none' | 'build' | 'blow'): void {
    this.buildBridgeBtn.style.background =
      mode === 'build' ? 'rgba(94, 242, 168, 0.28)' : 'rgba(15, 22, 34, 0.86)';
    this.blowBridgeBtn.style.background =
      mode === 'blow' ? 'rgba(255, 91, 77, 0.32)' : 'rgba(15, 22, 34, 0.86)';

    if (mode === 'build') {
      this.toolBannerEl.style.display = 'block';
      this.toolBannerEl.style.borderColor = '#5ef2a8';
      this.toolBannerEl.style.color = '#5ef2a8';
      this.toolBannerEl.textContent =
        '🌉 PONTOON ENGINEERS · CLICK RIVER TO BUILD (USES NEARBY OR SELECTED INFANTRY · RMB/ESC CANCEL)';
    } else if (mode === 'blow') {
      this.toolBannerEl.style.display = 'block';
      this.toolBannerEl.style.borderColor = '#ff5b4d';
      this.toolBannerEl.style.color = '#ff7d70';
      this.toolBannerEl.textContent =
        '💥 BLOW BRIDGE · CLICK BRIDGE (ARTILLERY SHELLS UP TO 650m · GRENADIERS TOSS CHARGES 140m · SAPPERS 95m)';
    } else {
      this.toolBannerEl.style.display = 'none';
    }
  }

  public rebakeMinimap(
    title: string,
    terrain: Terrain,
    cityZones: CityZone[],
    forestZones: ForestZone[]
  ): void {
    this.brandTitleEl.textContent = title;
    this.mapLabelEl.textContent = `${title.slice(0, 18)} · MAP`;
    this.bakeMinimapBase(terrain, cityZones, forestZones);
  }

  private bakeMinimapBase(
    terrain: Terrain,
    cityZones: CityZone[],
    forestZones: ForestZone[]
  ): void {
    terrain.renderMinimapBase(this.minimapBaseCanvas);
    const ctx = this.minimapBaseCanvas.getContext('2d')!;
    const w = this.minimapBaseCanvas.width;
    const h = this.minimapBaseCanvas.height;

    const toPx = (wx: number, wz: number) => ({
      x: (wx / this.terrainSize + 0.5) * w,
      y: (wz / this.terrainSize + 0.5) * h,
    });

    // Draw pine forest groves
    ctx.fillStyle = 'rgba(26, 62, 34, 0.52)';
    for (const f of forestZones) {
      const p = toPx(f.center.x, f.center.z);
      const r = (f.radius / this.terrainSize) * w;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw Pratzen City & Sokolnitz Village rings
    ctx.strokeStyle = '#f3d27d';
    ctx.fillStyle = 'rgba(230, 200, 125, 0.25)';
    ctx.lineWidth = 1.4;
    for (const c of cityZones) {
      const p = toPx(c.center.x, c.center.z);
      const r = Math.max(4, (c.radius / this.terrainSize) * w);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  public setVisible(visible: boolean): void {
    this.container.style.display = visible ? 'flex' : 'none';
  }

  public setMuteIcon(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  public setActiveSpeed(scale: number): void {
    this.pausedBannerEl.style.display = scale === 0 ? 'block' : 'none';
    for (const [val, btn] of this.speedButtons) {
      const active = Math.abs(val - scale) < 0.01;
      btn.style.background = active ? 'rgba(243, 210, 125, 0.24)' : 'transparent';
      btn.style.borderColor = active ? '#f3d27d' : 'transparent';
      btn.style.color = active ? '#fff0c2' : '#c9d4de';
    }
  }

  public setSelectionBox(active: boolean, x0 = 0, y0 = 0, x1 = 0, y1 = 0): void {
    if (!active) {
      this.selectionBoxEl.style.display = 'none';
      return;
    }
    this.selectionBoxEl.style.display = 'block';
    this.selectionBoxEl.style.left = `${Math.min(x0, x1)}px`;
    this.selectionBoxEl.style.top = `${Math.min(y0, y1)}px`;
    this.selectionBoxEl.style.width = `${Math.abs(x1 - x0)}px`;
    this.selectionBoxEl.style.height = `${Math.abs(y1 - y0)}px`;
  }

  public addCallout(text: string, worldPos: THREE.Vector3, color: string): void {
    if (this.callouts.length > 12) {
      const old = this.callouts.shift();
      old?.el.remove();
    }
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `
      position: absolute;
      transform: translate(-50%, -100%);
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.14em;
      color: ${color};
      text-shadow: 0 2px 8px rgba(0, 0, 0, 0.9);
      white-space: nowrap;
      pointer-events: none;
    `;
    this.calloutsLayer.appendChild(el);
    this.callouts.push({
      el,
      worldPos: worldPos.clone().add(new THREE.Vector3(0, 12, 0)),
      age: 0,
      maxAge: 1.75,
    });
  }

  public update(
    dt: number,
    overview: BattleOverview,
    camera: THREE.PerspectiveCamera,
    camTarget: THREE.Vector3,
    camYaw: number
  ): void {
    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.35) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    this.fpsEl.textContent = `${this.currentFps} FPS`;
    this.frenchCountEl.textContent = `GRANDE ARMÉE · ${overview.frenchAlive}`;
    this.coalitionCountEl.textContent = `${overview.coalitionAlive} · COALITION`;
    this.deployBannerEl.style.display = overview.deploymentPhase ? 'flex' : 'none';
    if (overview.deploymentPhase) this.pausedBannerEl.style.display = 'none';

    // Update Rally button state
    if (!overview.generalAlive) {
      this.rallyBtn.textContent = '★ GENERAL FALLEN';
      this.rallyBtn.style.opacity = '0.45';
    } else if (overview.rallyCooldown > 0) {
      this.rallyBtn.textContent = `★ RALLY (${overview.rallyCooldown}s)`;
      this.rallyBtn.style.opacity = '0.65';
    } else {
      this.rallyBtn.textContent = '★ RALLY [G]';
      this.rallyBtn.style.opacity = '1';
    }

    const totalAlive = overview.frenchAlive + overview.coalitionAlive;
    const pct = totalAlive > 0 ? (overview.frenchAlive / totalAlive) * 100 : 50;
    this.balanceFillEl.style.width = `${pct.toFixed(1)}%`;

    this.updateCallouts(dt, camera);
    this.renderMinimap(overview, camTarget, camYaw);

    const seenBannerIds = new Set<number>();
    const seenCardIds = new Set<number>();

    for (const r of overview.regiments) {
      const isPlayerUnit = r.faction === overview.playerFaction;
      seenBannerIds.add(r.id);

      let banner = this.bannerEls.get(r.id);
      if (!banner) {
        banner = document.createElement('div');
        banner.style.cssText = `
          position: absolute;
          transform: translate(-50%, -100%);
          padding: 1px 5px;
          border-radius: 4px;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 0.03em;
          white-space: nowrap;
          pointer-events: auto;
          cursor: pointer;
          box-shadow: 0 2px 6px rgba(0,0,0,0.5);
        `;
        if (isPlayerUnit) {
          banner.onmousedown = (e) => e.stopPropagation();
          banner.onclick = (e) => {
            e.stopPropagation();
            this.callbacks.onSelectRegiment(r.id, e.shiftKey);
          };
          banner.ondblclick = (e) => {
            e.stopPropagation();
            this.callbacks.onFocusRegiment(r.id);
          };
        }
        this.bannersLayer.appendChild(banner);
        this.bannerEls.set(r.id, banner);
      }

      if (r.aliveCount > 0 && r.inView && r.spotted && !r.inReserve) {
        banner.style.display = 'block';
        banner.style.left = `${r.screenX * 100}%`;
        banner.style.top = `${r.screenY * 100}%`;
        const isFrench = r.faction === 'french';
        banner.style.background = r.shattered
          ? 'rgba(55, 20, 20, 0.9)'
          : r.routing
            ? 'rgba(220, 214, 202, 0.92)'
            : isFrench
              ? r.selected
                ? 'rgba(42, 114, 224, 0.94)'
                : 'rgba(22, 48, 96, 0.82)'
              : r.selected
                ? 'rgba(54, 152, 76, 0.94)'
                : 'rgba(32, 72, 42, 0.84)';
        banner.style.border = r.routing
          ? '1.5px solid #ff5b52'
          : r.selected
            ? '1.5px solid #7ef5e8'
            : r.type === 'general'
              ? '1.5px solid #f5cc5a'
              : '1px solid rgba(255,255,255,0.35)';
        banner.style.color = r.routing && !r.shattered ? '#1e1b18' : '#f5f2ea';

        const statusTag = r.shattered
          ? ' 💀'
          : r.routing
            ? ' 🏳'
            : r.formingSquare
              ? ' ⏳'
              : r.inCity
                ? ' 🏰'
                : r.entrenched
                  ? ' 🛡'
                  : r.type === 'artillery' && r.shotType === 'canister'
                    ? ' 🔥'
                    : r.formation === 'skirmish'
                      ? ' ⋯'
                      : r.inForest
                        ? ' 🌲'
                        : r.formation === 'square'
                          ? ' ▣'
                          : r.formation === 'column'
                            ? ' ▮'
                            : r.onHighGround
                              ? ' ▲'
                              : '';
        banner.textContent = `${unitIcon(r.type)} ${r.aliveCount}${statusTag}`;
      } else {
        banner.style.display = 'none';
      }

      if (isPlayerUnit && !r.inReserve) {
        seenCardIds.add(r.id);
        let card = this.cardEls.get(r.id);
        if (!card) {
          card = document.createElement('button');
          card.style.cssText = `
            cursor: pointer;
            width: 62px;
            padding: 3px 4px;
            border-radius: 4px;
            text-align: left;
            color: #f4ece0;
            font-family: 'Segoe UI', sans-serif;
            transition: transform 0.1s ease, border-color 0.1s ease;
          `;
          card.onmousedown = (e) => e.stopPropagation();
          card.onclick = (e) => this.callbacks.onSelectRegiment(r.id, e.shiftKey);
          card.ondblclick = () => this.callbacks.onFocusRegiment(r.id);
          this.cardsRow.appendChild(card);
          this.cardEls.set(r.id, card);
        }
        this.updateUnitCard(card, r);
      }
    }

    for (const [id, el] of this.bannerEls) {
      if (!seenBannerIds.has(id)) {
        el.remove();
        this.bannerEls.delete(id);
      }
    }
    for (const [id, el] of this.cardEls) {
      if (!seenCardIds.has(id)) {
        el.remove();
        this.cardEls.delete(id);
      }
    }
  }

  private updateCallouts(dt: number, camera: THREE.PerspectiveCamera): void {
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.age += dt;
      if (c.age >= c.maxAge) {
        c.el.remove();
        this.callouts.splice(i, 1);
        continue;
      }
      c.worldPos.y += dt * 7;
      this.tmpProj.copy(c.worldPos).project(camera);
      if (this.tmpProj.z > 1) {
        c.el.style.display = 'none';
      } else {
        c.el.style.display = 'block';
        c.el.style.left = `${(this.tmpProj.x + 1) * 50}%`;
        c.el.style.top = `${(1 - this.tmpProj.y) * 50}%`;
        c.el.style.opacity = String(Math.max(0, 1 - Math.pow(c.age / c.maxAge, 1.8)));
      }
    }
  }

  private renderMinimap(
    overview: BattleOverview,
    camTarget: THREE.Vector3,
    camYaw: number
  ): void {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;

    ctx.drawImage(this.minimapBaseCanvas, 0, 0);

    const toPx = (wx: number, wz: number) => ({
      x: (wx / this.terrainSize + 0.5) * w,
      y: (wz / this.terrainSize + 0.5) * h,
    });

    // Draw intact & destroyed bridges on minimap!
    for (const b of overview.bridges) {
      const p = toPx(b.x, b.z);
      const halfL = Math.max(4, ((b.length * 0.5) / this.terrainSize) * w);
      const sx = Math.sin(b.angle) * halfL;
      const sz = Math.cos(b.angle) * halfL;
      if (b.intact) {
        ctx.strokeStyle = b.rigged
          ? '#ff4d3b'
          : b.building
            ? '#7ef5e8'
            : b.isPontoon
              ? '#d49d56'
              : '#f3d27d';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(p.x - sx, p.y - sz);
        ctx.lineTo(p.x + sx, p.y + sz);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#ff5247';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(p.x - 3, p.y - 3);
        ctx.lineTo(p.x + 3, p.y + 3);
        ctx.moveTo(p.x + 3, p.y - 3);
        ctx.lineTo(p.x - 3, p.y + 3);
        ctx.stroke();
      }
    }

    // Draw spotted regiments on minimap (Fog of War respected!)
    for (const r of overview.regiments) {
      if (r.aliveCount === 0 || r.inReserve || !r.spotted) continue;
      const p = toPx(r.worldX, r.worldZ);

      if (r.inCombat) {
        ctx.strokeStyle = 'rgba(255, 195, 75, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (r.type === 'general') {
        ctx.fillStyle = '#f5cc5a';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = r.routing
          ? '#e8e2d5'
          : r.faction === 'french'
            ? r.selected
              ? '#7ef5e8'
              : '#4a8cff'
            : r.selected
              ? '#7ef5e8'
              : '#56c268';
        const sz = r.type === 'artillery' ? 3.2 : 3.6;
        ctx.fillRect(p.x - sz * 0.5, p.y - sz * 0.5, sz, sz);
      }
    }

    // Draw camera focus & look direction wedge
    const cp = toPx(camTarget.x, camTarget.z);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cp.x - 9, cp.y - 7, 18, 14);
    ctx.beginPath();
    ctx.moveTo(cp.x, cp.y);
    ctx.lineTo(cp.x - Math.sin(camYaw) * 14, cp.y - Math.cos(camYaw) * 14);
    ctx.stroke();
  }

  private updateUnitCard(card: HTMLButtonElement, r: RegimentSummary): void {
    const dead = r.aliveCount === 0;
    const ratio = r.maxCount > 0 ? (r.aliveCount / r.maxCount) * 100 : 0;
    card.style.opacity = dead ? '0.32' : '1';
    card.style.background = r.selected
      ? r.faction === 'french'
        ? 'rgba(34, 78, 152, 0.92)'
        : 'rgba(38, 102, 54, 0.92)'
      : 'rgba(15, 22, 34, 0.86)';
    card.style.border = r.selected
      ? '1.5px solid #7ef5e8'
      : r.type === 'general'
        ? '1px solid #f5cc5a'
        : '1px solid rgba(214, 175, 86, 0.32)';
    card.style.transform = r.selected ? 'translateY(-3px)' : 'none';

    const shortName = r.name
      .replace(' Demi-Brigade', ' D-B')
      .replace(' Battalion', '')
      .replace(' Infantry', '')
      .replace(' Battery', '')
      .replace(' & Imperial Staff', ' HQ')
      .replace(' & III Corps', ' III')
      .replace(' & Staff', ' HQ');

    const badge = r.shattered
      ? '💀'
      : r.routing
        ? '🏳'
        : r.formingSquare
          ? 'FORMING'
          : r.inCity
            ? 'CITY'
            : r.entrenched
              ? 'FORT'
              : r.type === 'artillery'
                ? r.shotType === 'canister'
                  ? 'CAN'
                  : 'RND'
                : r.formation === 'skirmish'
                  ? 'SKRM'
                  : r.inForest
                    ? 'WOOD'
                    : r.formation === 'square'
                      ? 'SQR'
                      : r.formation === 'column'
                        ? 'COL'
                        : r.onHighGround
                          ? '▲'
                          : 'LINE';

    const badgeCol = r.routing
      ? '#ff5b52'
      : r.formingSquare
        ? '#ffbe4d'
        : r.type === 'artillery' && r.shotType === 'canister'
          ? '#ff844b'
          : r.inCity || r.inForest
            ? '#7ef5e8'
            : r.entrenched
              ? '#f3d27d'
              : '#b8c8dc';

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;font-size:9px;color:#f3d27d;font-weight:700;">
        <span>${unitIcon(r.type)}</span>
        <span style="color:${badgeCol};">${badge}</span>
        <span>${r.aliveCount}</span>
      </div>
      <div style="font-size:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:2px 0 3px;">${shortName}</div>
      <div style="width:100%;height:3px;background:rgba(255,255,255,0.15);border-radius:2px;overflow:hidden;">
        <div style="width:${ratio.toFixed(0)}%;height:100%;background:${ratio > 40 ? '#6ea8ff' : '#ff6b5e'};"></div>
      </div>
      <div style="width:100%;height:2px;margin-top:2px;background:rgba(255,255,255,0.1);border-radius:2px;overflow:hidden;">
        <div style="width:${Math.min(100, r.morale)}%;height:100%;background:${r.morale > 40 ? '#f3d27d' : '#ff5b52'};"></div>
      </div>
      <div style="width:100%;height:2px;margin-top:1px;background:rgba(255,255,255,0.1);border-radius:2px;overflow:hidden;">
        <div style="width:${r.stamina}%;height:100%;background:${r.stamina > 35 ? '#7ef5e8' : '#d98c4a'};"></div>
      </div>
    `;
  }
}

function unitIcon(type: UnitType): string {
  if (type === 'general') return '★';
  if (type === 'cavalry') return '♞';
  if (type === 'artillery') return '✹';
  return '⚔';
}
