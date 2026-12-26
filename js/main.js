// main.js — entry point (index.html loads it as main.js?v=8; the modules it imports get their versions from the
// import map in index.html).
import { Game } from './core/game.js';

const game = new Game();
window.game = game;   // handy for inspecting state from the dev console
game.init().catch(err => {
    console.error(err);
    const s = document.getElementById('status');
    s.textContent = 'Failed to start: ' + err.message;
    s.classList.add('warn');
    const b = document.getElementById('start-button');   // (the start screen covers the status line)
    if (b) b.textContent = 'Failed to start';
});
