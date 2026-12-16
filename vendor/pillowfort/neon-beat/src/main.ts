import Phaser from 'phaser';
import { WorkoutScene } from './scenes/WorkoutScene';
import { GameHandle } from './types';

function bootGame(): void {
  const container = document.getElementById('game-container');
  if (!container) return;

  const scene = new WorkoutScene();

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game-container',
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: '#1d1035',
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    render: {
      antialias: true,
      mipmapFilter: 'LINEAR_MIPMAP_LINEAR',
    },
    scene: [scene],
  });

  // Handle WebGL context loss gracefully
  game.events.once('ready', () => {
    const canvas = game.canvas;
    if (canvas) {
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
      });
    }
  });

  const handle: GameHandle = {
    get state() {
      return scene.getStateSnapshot();
    },
    sim(seconds: number) {
      const steps = Math.max(1, Math.round(seconds * 60));
      const dt = seconds / steps;
      for (let i = 0; i < steps; i++) {
        scene.stepSimulation(dt);
      }
    },
    pause() {
      scene.pauseGame();
    },
    resume() {
      scene.resumeGame();
    },
  };

  window.game = handle;
}

async function startAfterFonts(): Promise<void> {
  if (document.fonts) {
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load('48px "Bangers"'),
          document.fonts.load('20px "ChakraPetch"'),
          document.fonts.ready,
        ]),
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ]);
    } catch {
      // Proceed with fallback
    }
  }
  bootGame();
}

void startAfterFonts();
