# Napoleonic Wars — Emperor's Field

A browser-based 3D Real-Time Napoleonic Grand Tactics game built with **TypeScript**, **Three.js**, **Vite**, and **Rapier**, featuring up to **3,800+ individual soldiers** rendered at 60 FPS across **2 km × 2 km** historic battlefields.

## Historic Battlefields
- **Austerlitz (1805)** — Pratzen Heights, Pratzen City, Sokolnitz Village, Goldbach Brook, winter pine forests, lifting morning mist, and crackable Frozen Satchan & Menitz Ponds.
- **Waterloo (1815)** — Mont-Saint-Jean & La Belle Alliance ridges, fortified Hougoumont Chateau & La Haye Sainte stone farmhouses, and Belgian beech woods.
- **Borodino (1812)** — Raevsky Great Redoubt, Bagration Fleches earthen fortresses, Kolocha ravine, and Russian autumn steppe.

## Features
- **Up to 3,800 Soldiers across 38 Regiments** (Infantry Battalions in 3-rank kneeling/standing musket lines, Cavalry Squadrons, 36 Field Cannons, and Mounted Generals).
- **Pre-Battle Deployment Phase**, **Faction Selection** (*Grande Armée* vs *Coalition*), **Army Scale Presets** (`1,600` / `2,600` / `3,800`), **Fog of War Scouting**, and optional **Aide-de-Camp Courier Delay**.
- **Tactical Formations**: Line (`Z`), Column (`X`), Anti-Cavalry Square (`V`), and Light Skirmish (`U`).
- **Artillery Mechanics**: Terrain-conforming earthen redoubts (`B`), Round Shot vs. Canister Shot (`T`), persistent craters, and ice-shattering bombardments on frozen ponds.
- **Morale, Fatigue, Limited Ammo & Capturable Supply Caissons**, **General Command Aura & Rally (`G`)**, **Mid-Battle Historical Reinforcements**, **Interactive Minimap**, **Right-Click Drag Line & Facing**, **Cinematic Follow-Unit Camera (`Tab`)**, **Procedural Fife & Drum March Music**, and **After-Action Timeline Graph Report**.

## Controls
- **Camera**: `WASD` / Arrows / Edge-Pan / Middle-Drag to Pan · `Q` / `E` / `Alt+Drag` to Orbit · `Scroll` to Zoom · `Tab` Follow Selected Brigade
- **Commands**: `Left-Click` / Drag Box to Select · `Right-Click` March/Attack · `Right-Click Drag` Draw Formation Line & Facing
- **Tactics**: `Space` Select All · `C` Charge · `H` Hold · `Z/X/V/U` Line/Column/Square/Skirmish · `B` Artillery Barrier · `T` Round/Canister · `G` General Rally · `P` Pause · `M` Mute

## Local Development
```bash
npm install
npm run dev
```

## Production Build / Vercel Deployment
```bash
npm run build
```
Configured with `vercel.json` for zero-config deployment on Vercel (`framework: "vite"`, `outputDirectory: "dist"`).
