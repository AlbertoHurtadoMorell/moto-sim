// The bike's own instrument: revs, gear, speed. What the rider sees from inside the helmet.
import * as THREE from '../../lib/three.module.min.js';
import { ENGINE } from '../bike/spec.js';

export class Dash {
  constructor() { const c = this.c = document.createElement('canvas'); c.width = 512; c.height = 264; this.g = c.getContext('2d'); this.t = new THREE.CanvasTexture(c); this.t.flipY = false; this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4; this.mat = new THREE.MeshBasicMaterial({ map: this.t, toneMapped: true }); this.wait = 0; this.draw({ v: 0, gear: 1, rpm: 0 }); }
  update(dt, s) { this.wait -= dt; if (this.wait > 0) return; this.wait = .05; this.draw(s); }
  draw(s) {
    const g = this.g, W = 512, k = Math.min(1, s.rpm / ENGINE.limit), late = s.rpm > ENGINE.shift - 700; g.fillStyle = '#07100f'; g.fillRect(0, 0, W, 264); g.fillStyle = '#12302d'; g.fillRect(20, 22, W - 40, 34);
    g.fillStyle = late ? '#e9f53c' : '#2fd0b0'; g.fillRect(20, 22, (W - 40) * k, 34); g.fillStyle = '#07100f'; for (let i = 1; i < 18; i++) g.fillRect(20 + (W - 40) * i / 18 - 1, 22, 2, 34);
    g.textBaseline = 'alphabetic'; g.fillStyle = '#f2f5ee'; g.font = '800 176px Saira, sans-serif'; g.textAlign = 'center'; g.fillText(s.gear || 'N', 256, 232); g.font = '700 92px Saira, sans-serif'; g.textAlign = 'left'; g.fillText(Math.round(Math.abs(s.v) * 3.6), 22, 232);
    g.font = '600 30px Saira, sans-serif'; g.fillStyle = '#8fb5ad'; g.fillText('km/h', 24, 136); g.textAlign = 'right'; g.fillText('rpm', 490, 136); g.fillStyle = '#f2f5ee'; g.font = '700 58px Saira, sans-serif'; g.fillText((s.rpm / 1000).toFixed(1), 490, 232); this.t.needsUpdate = true;
  }
}
