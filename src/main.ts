import { Game } from './core/Game';

const app = document.getElementById('app');
if (!app) {
  throw new Error('Missing #app mount container');
}

const game = new Game(app);
game.start().catch((err) => {
  console.error('Failed to start Austerlitz 1805:', err);
  const banner = document.createElement('div');
  banner.style.cssText =
    'position:fixed;inset:20px;padding:20px;background:#1a1e28;color:#ffdede;font-family:monospace;white-space:pre-wrap;border:1px solid #a44;z-index:9999;';
  banner.textContent = `Austerlitz 1805 failed to initialize:\n${String(err)}`;
  document.body.appendChild(banner);
});
