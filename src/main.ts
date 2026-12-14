import '@fontsource/fusion-pixel-12px-proportional-sc';
import { CoinboundGame } from './game';

const gameCanvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const textCanvas = document.getElementById('text-canvas') as HTMLCanvasElement | null;

// Preload Fusion Pixel 12px font immediately so canvas uses crisp pixel glyphs from frame 1
if (document.fonts) {
  document.fonts.load('12px "Fusion Pixel 12px Proportional SC"').catch(() => {});
  document.fonts.load('24px "Fusion Pixel 12px Proportional SC"').catch(() => {});
}

if (gameCanvas && textCanvas) {
  new CoinboundGame(gameCanvas, textCanvas);
}
