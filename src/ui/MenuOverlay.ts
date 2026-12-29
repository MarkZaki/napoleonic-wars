import {
  AIDifficulty,
  ArmyScale,
  BattleConfig,
  BattleOverview,
  Faction,
} from '../gameplay/NapoleonicBattle';
import { BattlefieldId } from '../world/Terrain';

export class MenuOverlay {
  private root: HTMLDivElement;
  private startPanel: HTMLDivElement;
  private endPanel: HTMLDivElement;
  private endTitleEl: HTMLDivElement;
  private endSubEl: HTMLDivElement;
  private endStatsEl: HTMLDivElement;
  private graphCanvas: HTMLCanvasElement;
  private tableEl: HTMLDivElement;

  private selectedBattlefield: BattlefieldId = 'austerlitz';
  private randomSeed: number = Math.floor(1000 + Math.random() * 8999);
  private selectedFaction: Faction = 'french';
  private selectedScale: ArmyScale = 'grand';
  private selectedDifficulty: AIDifficulty = 'marshal';
  private fogOfWar = true;
  private courierRealism = false;

  constructor(
    parent: HTMLElement,
    onDeployBattle: (config: BattleConfig) => void,
    onRestartBattle: (config: BattleConfig) => void
  ) {
    this.root = document.createElement('div');
    this.root.style.cssText = `
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: radial-gradient(circle at center, rgba(16, 22, 32, 0.25) 0%, rgba(10, 14, 22, 0.82) 100%);
      z-index: 30;
      font-family: 'Georgia', 'Segoe UI', serif;
    `;

    this.startPanel = document.createElement('div');
    this.startPanel.style.cssText = `
      text-align: center;
      padding: 30px 42px;
      background: rgba(15, 22, 34, 0.88);
      border: 2px solid rgba(214, 175, 86, 0.68);
      border-radius: 10px;
      backdrop-filter: blur(8px);
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.7);
      max-width: 700px;
      width: 94%;
    `;

    this.startPanel.innerHTML = `
      <div style="font-size: 11px; letter-spacing: 0.36em; color: #d8b566; font-weight: 700; font-family: 'Segoe UI', sans-serif;">
        NAPOLEONIC GRAND TACTICS · 2 KM × 2 KM REAL-TIME BATTLEFIELDS
      </div>
      <h1 style="font-size: 42px; letter-spacing: 0.16em; color: #f5e6c4; margin: 6px 0 4px; font-weight: 700;">
        EMPEROR'S FIELD
      </h1>
      <div style="font-size: 12px; color: #c9d4de; margin-bottom: 18px; font-family: 'Segoe UI', sans-serif;">
        80 Formations · 128 Cannons · Up to 15,000 Soldiers · Combined-Arms Grand-Marshal AI
      </div>
    `;

    const styleOptBtn = (btn: HTMLButtonElement, active: boolean, accent: string) => {
      btn.style.background = active ? 'rgba(243, 210, 125, 0.22)' : 'rgba(12, 18, 28, 0.68)';
      btn.style.borderColor = active ? accent : 'rgba(255,255,255,0.16)';
      btn.style.color = active ? '#fff4d6' : '#aeb9c7';
    };

    const makeOptionGroup = (title: string) => {
      const box = document.createElement('div');
      box.style.cssText = `
        background: rgba(255,255,255,0.04);
        border: 1px solid rgba(214, 175, 86, 0.28);
        border-radius: 8px;
        padding: 9px 11px;
        font-family: 'Segoe UI', sans-serif;
      `;
      const lbl = document.createElement('div');
      lbl.textContent = title;
      lbl.style.cssText =
        'font-size:10px;letter-spacing:0.18em;color:#d8b566;font-weight:700;margin-bottom:7px;';
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;justify-content:center;';
      box.append(lbl, row);
      return { box, row };
    };

    // 1. Historic & Random Battlefield Selector
    const mapGrp = makeOptionGroup('BATTLEFIELD');
    mapGrp.box.style.marginBottom = '10px';
    const mapBtns = new Map<BattlefieldId, HTMLButtonElement>();
    const mapChoices: [BattlefieldId, string][] = [
      ['austerlitz', 'Austerlitz 1805'],
      ['waterloo', 'Waterloo 1815'],
      ['borodino', 'Borodino 1812'],
      ['random', '🎲 Random Map'],
    ];

    const seedRow = document.createElement('div');
    seedRow.style.cssText =
      'display:none;justify-content:center;align-items:center;gap:10px;margin-top:7px;font-size:11px;color:#7ef5e8;';
    const seedLabel = document.createElement('span');
    seedLabel.textContent = `RANDOM MAP SEED #${this.randomSeed}`;
    const rerollBtn = document.createElement('button');
    rerollBtn.textContent = '🎲 NEW MAP SEED';
    rerollBtn.style.cssText =
      'cursor:pointer;padding:3px 10px;font-size:10px;font-weight:700;border-radius:4px;border:1px solid #7ef5e8;background:rgba(126,245,232,0.14);color:#e8fffb;';
    rerollBtn.onclick = () => {
      this.randomSeed = Math.floor(1000 + Math.random() * 8999);
      seedLabel.textContent = `RANDOM MAP SEED #${this.randomSeed}`;
    };
    seedRow.append(seedLabel, rerollBtn);

    for (const [id, label] of mapChoices) {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText =
        'cursor:pointer;flex:1;padding:7px 6px;font-size:11px;font-weight:700;border-radius:5px;border:1.5px solid transparent;';
      b.onclick = () => {
        this.selectedBattlefield = id;
        for (const [k, btn] of mapBtns) styleOptBtn(btn, k === id, id === 'random' ? '#7ef5e8' : '#f3d27d');
        seedRow.style.display = id === 'random' ? 'flex' : 'none';
      };
      mapBtns.set(id, b);
      styleOptBtn(b, id === this.selectedBattlefield, '#f3d27d');
      mapGrp.row.appendChild(b);
    }
    mapGrp.box.appendChild(seedRow);
    this.startPanel.appendChild(mapGrp.box);

    // 2. Faction & Army Scale Row
    const optionsGrid = document.createElement('div');
    optionsGrid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px;';

    const factionGrp = makeOptionGroup('COMMAND FACTION');
    const factionBtns = new Map<Faction, HTMLButtonElement>();
    for (const [fac, label, accent] of [
      ['french', 'Grande Armée', '#6ea8ff'],
      ['coalition', 'Coalition', '#78cc86'],
    ] as const) {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText =
        'cursor:pointer;flex:1;padding:6px 8px;font-size:12px;font-weight:700;border-radius:5px;border:1.5px solid transparent;';
      b.onclick = () => {
        this.selectedFaction = fac;
        for (const [k, btn] of factionBtns)
          styleOptBtn(btn, k === fac, k === 'french' ? '#6ea8ff' : '#78cc86');
      };
      factionBtns.set(fac, b);
      styleOptBtn(b, fac === this.selectedFaction, accent);
      factionGrp.row.appendChild(b);
    }

    const scaleGrp = makeOptionGroup('ARMY SCALE (SOLDIERS)');
    const scaleBtns = new Map<ArmyScale, HTMLButtonElement>();
    for (const [sc, label] of [
      ['standard', '6,500'],
      ['grand', '10,000'],
      ['epic', '14,000'],
    ] as const) {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText =
        'cursor:pointer;flex:1;padding:6px 6px;font-size:12px;font-weight:700;border-radius:5px;border:1.5px solid transparent;';
      b.onclick = () => {
        this.selectedScale = sc;
        for (const [k, btn] of scaleBtns) styleOptBtn(btn, k === sc, '#f3d27d');
      };
      scaleBtns.set(sc, b);
      styleOptBtn(b, sc === this.selectedScale, '#f3d27d');
      scaleGrp.row.appendChild(b);
    }
    optionsGrid.append(factionGrp.box, scaleGrp.box);
    this.startPanel.appendChild(optionsGrid);

    // 2b. AI Commander Difficulty Selector
    const diffGrp = makeOptionGroup('ENEMY AI COMMANDER DIFFICULTY');
    diffGrp.box.style.marginBottom = '10px';
    const diffBtns = new Map<AIDifficulty, HTMLButtonElement>();
    for (const [diff, label, accent] of [
      ['commander', 'Commander (Normal)', '#7ef5e8'],
      ['marshal', 'Marshal (Hard)', '#f3d27d'],
      ['emperor', 'Emperor (Brutal +15%)', '#ff6b57'],
    ] as const) {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText =
        'cursor:pointer;flex:1;padding:6px 6px;font-size:11px;font-weight:700;border-radius:5px;border:1.5px solid transparent;';
      b.onclick = () => {
        this.selectedDifficulty = diff;
        for (const [k, btn] of diffBtns)
          styleOptBtn(
            btn,
            k === diff,
            k === 'emperor' ? '#ff6b57' : k === 'marshal' ? '#f3d27d' : '#7ef5e8'
          );
      };
      diffBtns.set(diff, b);
      styleOptBtn(b, diff === this.selectedDifficulty, accent);
      diffGrp.row.appendChild(b);
    }
    this.startPanel.appendChild(diffGrp.box);

    // 3. Realism Options (Fog of War + Aide-de-Camp Courier Delay)
    const realismGrp = makeOptionGroup('TACTICAL REALISM OPTIONS');
    realismGrp.box.style.marginBottom = '20px';

    const fowBtn = document.createElement('button');
    fowBtn.style.cssText =
      'cursor:pointer;flex:1;padding:6px 8px;font-size:11px;font-weight:700;border-radius:5px;border:1.5px solid transparent;';
    const syncFow = () => {
      fowBtn.textContent = `FOG OF WAR SCOUTING: ${this.fogOfWar ? 'ON' : 'OFF'}`;
      styleOptBtn(fowBtn, this.fogOfWar, '#7ef5e8');
    };
    fowBtn.onclick = () => {
      this.fogOfWar = !this.fogOfWar;
      syncFow();
    };
    syncFow();

    const courierBtn = document.createElement('button');
    courierBtn.style.cssText =
      'cursor:pointer;flex:1;padding:6px 8px;font-size:11px;font-weight:700;border-radius:5px;border:1.5px solid transparent;';
    const syncCourier = () => {
      courierBtn.textContent = `AIDE-DE-CAMP COURIER DELAY: ${this.courierRealism ? 'ON' : 'OFF'}`;
      styleOptBtn(courierBtn, this.courierRealism, '#ffe066');
    };
    courierBtn.onclick = () => {
      this.courierRealism = !this.courierRealism;
      syncCourier();
    };
    syncCourier();

    realismGrp.row.append(fowBtn, courierBtn);
    this.startPanel.appendChild(realismGrp.box);

    const startBtn = document.createElement('button');
    startBtn.textContent = 'DEPLOY ARMY';
    startBtn.style.cssText = `
      cursor: pointer;
      padding: 13px 48px;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: 0.22em;
      font-family: 'Segoe UI', sans-serif;
      color: #121822;
      background: linear-gradient(135deg, #f3d27d 0%, #c49235 100%);
      border: 1px solid #fff0c2;
      border-radius: 6px;
      box-shadow: 0 0 30px rgba(218, 174, 78, 0.45);
      transition: transform 0.14s ease, box-shadow 0.14s ease;
    `;
    startBtn.onclick = () => {
      this.hide();
      onDeployBattle(this.getConfig());
    };
    this.startPanel.appendChild(startBtn);

    const hint = document.createElement('div');
    hint.style.cssText = `
      margin-top: 16px;
      font-size: 11px;
      color: #c9d1d9;
      line-height: 1.8;
      font-family: 'Segoe UI', sans-serif;
    `;
    hint.innerHTML = `
      <strong style="color:#f3d27d;">LMB/Drag</strong> Select ·
      <strong style="color:#f3d27d;">RMB Drag</strong> Line &amp; Facing ·
      <strong style="color:#7ae0d6;">Z/X/V/U</strong> Line/Col/Square/Skirmish<br/>
      <strong style="color:#7ae0d6;">B</strong> Barrier ·
      <strong style="color:#7ae0d6;">N</strong> Build Bridge ·
      <strong style="color:#ff7b6b;">K</strong> Blow Bridge ·
      <strong style="color:#7ae0d6;">T</strong> Round/Canister ·
      <strong style="color:#7ae0d6;">G</strong> Rally ·
      <strong style="color:#7ae0d6;">Tab</strong> Follow ·
      <strong style="color:#7ae0d6;">P</strong> Pause
    `;
    this.startPanel.appendChild(hint);

    // ─── DETAILED AFTER-ACTION BATTLE REPORT SCREEN ───
    this.endPanel = document.createElement('div');
    this.endPanel.style.cssText = `
      display: none;
      text-align: center;
      padding: 28px 38px;
      background: rgba(14, 20, 32, 0.92);
      border: 2px solid rgba(214, 175, 86, 0.68);
      border-radius: 10px;
      backdrop-filter: blur(8px);
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.72);
      max-width: 680px;
      width: 94%;
    `;

    this.endTitleEl = document.createElement('div');
    this.endTitleEl.style.cssText = 'font-size:36px;font-weight:700;letter-spacing:0.16em;';

    this.endSubEl = document.createElement('div');
    this.endSubEl.style.cssText =
      'font-size:12px;color:#d6dde6;margin-top:4px;letter-spacing:0.1em;font-family:Segoe UI,sans-serif;';

    this.endStatsEl = document.createElement('div');
    this.endStatsEl.style.cssText = `
      margin: 14px 0 12px;
      padding: 12px 16px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(214, 175, 86, 0.28);
      border-radius: 8px;
      font-size: 12px;
      color: #f0e8da;
      line-height: 1.75;
      font-family: 'Segoe UI', sans-serif;
    `;

    this.graphCanvas = document.createElement('canvas');
    this.graphCanvas.width = 580;
    this.graphCanvas.height = 120;
    this.graphCanvas.style.cssText =
      'width:100%;height:120px;background:rgba(8,12,20,0.75);border:1px solid rgba(214,175,86,0.3);border-radius:6px;margin-bottom:12px;';

    this.tableEl = document.createElement('div');
    this.tableEl.style.cssText =
      'margin-bottom:18px;font-family:Segoe UI,sans-serif;font-size:11px;color:#d6dde6;text-align:left;';

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:12px;justify-content:center;';

    const restartBtn = document.createElement('button');
    restartBtn.textContent = 'FIGHT AGAIN';
    restartBtn.style.cssText = startBtn.style.cssText;
    restartBtn.onclick = () => {
      if (this.selectedBattlefield === 'random') {
        this.randomSeed = Math.floor(1000 + Math.random() * 8999);
        seedLabel.textContent = `RANDOM MAP SEED #${this.randomSeed}`;
      }
      this.hide();
      onRestartBattle(this.getConfig());
    };

    const menuBtn = document.createElement('button');
    menuBtn.textContent = 'CHANGE BATTLEFIELD';
    menuBtn.style.cssText = `
      cursor: pointer;
      padding: 13px 22px;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.14em;
      font-family: 'Segoe UI', sans-serif;
      color: #f3d27d;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(214, 175, 86, 0.55);
      border-radius: 6px;
    `;
    menuBtn.onclick = () => this.showStart();

    btnRow.append(restartBtn, menuBtn);
    this.endPanel.append(
      this.endTitleEl,
      this.endSubEl,
      this.endStatsEl,
      this.graphCanvas,
      this.tableEl,
      btnRow
    );

    this.root.append(this.startPanel, this.endPanel);
    parent.appendChild(this.root);
  }

  private getConfig(): BattleConfig {
    return {
      battlefield: this.selectedBattlefield,
      randomSeed: this.selectedBattlefield === 'random' ? this.randomSeed : undefined,
      playerFaction: this.selectedFaction,
      armyScale: this.selectedScale,
      aiDifficulty: this.selectedDifficulty,
      fogOfWar: this.fogOfWar,
      courierRealism: this.courierRealism,
    };
  }

  public showStart(): void {
    this.root.style.display = 'flex';
    this.startPanel.style.display = 'block';
    this.endPanel.style.display = 'none';
  }

  public showBattleEnd(winner: Faction, overview: BattleOverview): void {
    const playerWon = winner === overview.playerFaction;
    this.root.style.display = 'flex';
    this.startPanel.style.display = 'none';
    this.endPanel.style.display = 'block';

    this.endTitleEl.textContent = playerWon ? 'VICTOIRE!' : 'DEFEAT';
    this.endTitleEl.style.color = playerWon ? '#f3d27d' : '#ff6b5e';
    this.endSubEl.textContent =
      winner === 'french'
        ? 'THE GRANDE ARMÉE COMMANDS THE FIELD'
        : 'THE IMPERIAL COALITION PREVAILS';

    const rpt = overview.afterAction;
    this.endStatsEl.innerHTML = `
      <div style="display:flex;justify-content:space-around;flex-wrap:wrap;gap:10px;">
        <span>Grande Armée: <strong style="color:#6ea8ff;">${overview.frenchAlive}/${overview.frenchTotal}</strong></span>
        <span>Coalition: <strong style="color:#78cc86;">${overview.coalitionAlive}/${overview.coalitionTotal}</strong></span>
        <span>Duration: <strong style="color:#f3d27d;">${rpt ? `${Math.floor(rpt.durationSec / 60)}m ${rpt.durationSec % 60}s` : '—'}</strong></span>
      </div>
      ${
        rpt
          ? `<div style="display:flex;justify-content:space-around;flex-wrap:wrap;gap:10px;margin-top:6px;border-top:1px solid rgba(255,255,255,0.08);padding-top:6px;">
              <span>Muskets: <strong>${rpt.musketKills}</strong></span>
              <span>Cavalry: <strong>${rpt.cavalryKills}</strong></span>
              <span>Artillery: <strong>${rpt.artilleryKills}</strong></span>
              ${rpt.iceKills > 0 ? `<span>Frozen Pond Ice: <strong style="color:#7ee0ff;">${rpt.iceKills}</strong></span>` : ''}
              <span>MVP: <strong style="color:#f5cc5a;">${rpt.mvpName} (${rpt.mvpKills} kills)</strong></span>
            </div>`
          : ''
      }
    `;

    if (rpt) {
      this.drawTimelineGraph(rpt.timeline, Math.max(overview.frenchTotal, overview.coalitionTotal));
      this.tableEl.innerHTML = `
        <div style="font-size:10px;letter-spacing:0.16em;color:#d8b566;margin-bottom:5px;font-weight:700;">TOP PERFORMING REGIMENTS</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px 14px;">
          ${rpt.topRegiments
            .map(
              (tr) =>
                `<div style="display:flex;justify-content:space-between;background:rgba(255,255,255,0.04);padding:3px 8px;border-radius:4px;">
                  <span style="color:${tr.faction === 'french' ? '#7ab2ff' : '#80d48e'};">${tr.name}</span>
                  <span><strong>${tr.kills}</strong> kills · ${tr.alive}/${tr.max}</span>
                </div>`
            )
            .join('')}
        </div>
      `;
    }
  }

  private drawTimelineGraph(points: { time: number; french: number; coalition: number }[], maxMen: number): void {
    const ctx = this.graphCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.graphCanvas.width;
    const h = this.graphCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let y = 20; y < h; y += 25) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (points.length < 2) return;
    const pad = 12;
    const maxY = Math.max(1, maxMen);

    const drawCurve = (getter: (p: { french: number; coalition: number }) => number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      points.forEach((p, idx) => {
        const x = pad + (idx / (points.length - 1)) * (w - pad * 2);
        const y = h - pad - (getter(p) / maxY) * (h - pad * 2);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };

    drawCurve((p) => p.french, '#6ea8ff');
    drawCurve((p) => p.coalition, '#78cc86');
  }

  public hide(): void {
    this.root.style.display = 'none';
  }
}
