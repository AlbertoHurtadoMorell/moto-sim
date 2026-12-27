// The bike's own instrument: revs, gear, speed. What the rider sees from inside the helmet.
import * as THREE from '../../lib/three.module.min.js';
import { ENGINE } from '../bike/spec.js';

export class Dash {
  constructor() { const c = this.c = document.createElement('canvas'); c.width = 512; c.height = 274; this.g = c.getContext('2d'); this.t = new THREE.CanvasTexture(c); this.t.flipY = false; this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4; this.mat = new THREE.MeshBasicMaterial({ map: this.t, toneMapped: true }); this.wait = 0; this.draw({ v: 0, gear: 1, rpm: 0 }); }
  update(dt, s) { this.wait -= dt; if (this.wait > 0) return; this.wait = .05; this.draw(s); }
  draw(s) {
    const g = this.g, W = 512, k = Math.min(1, s.rpm / ENGINE.limit), late = s.rpm > ENGINE.shift - 700; g.fillStyle = '#07100f'; g.fillRect(0, 0, W, 274); g.fillStyle = '#12302d'; g.fillRect(16, 16, W - 32, 40);
    g.fillStyle = late ? '#e9f53c' : '#2fd0b0'; g.fillRect(16, 16, (W - 32) * k, 40); g.fillStyle = '#07100f'; for (let i = 1; i < 18; i++) g.fillRect(16 + (W - 32) * i / 18 - 1, 16, 2, 40);
    g.textBaseline = 'alphabetic'; g.fillStyle = '#ffffff'; g.font = '700 178px Saira, sans-serif'; g.textAlign = 'right'; g.fillText(Math.round(Math.abs(s.v) * 3.6), 322, 226); g.fillStyle = late ? '#e9f53c' : '#2fd0b0'; g.fillRect(352, 76, 144, 180); g.fillStyle = '#07100f'; g.textAlign = 'center'; g.font = '800 190px Saira, sans-serif'; g.fillText(s.gear || 'N', 424, 232);
    g.font = '600 30px Saira, sans-serif'; g.fillStyle = '#8fb5ad'; g.textAlign = 'right'; g.fillText('km/h', 320, 262); this.t.needsUpdate = true;
  }
}
