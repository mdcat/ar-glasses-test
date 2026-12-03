import * as THREE from 'three';

export const BRAND = { blue: '#132FD9', purple: '#B845F8', pink: '#FB5EA6', deep: '#6118DE' };
export const FONT = '"Noto Sans KR", system-ui, sans-serif';

// A flat canvas-textured screen. Buttons are rects in canvas pixels.
export class Panel {
  constructor(wM, hM, pxPerM = 1100, { emissive = true, transparent = false } = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(wM * pxPerM);
    this.canvas.height = Math.round(hM * pxPerM);
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    const mat = emissive
      ? new THREE.MeshBasicMaterial({ map: this.tex, transparent, toneMapped: false })
      : new THREE.MeshStandardMaterial({ map: this.tex, transparent, roughness: 0.4 });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), mat);
    this.mesh.userData.panel = this;
    this.buttons = [];
    this.hover = null;
    this.w = this.canvas.width; this.h = this.canvas.height;
  }
  uvToPx(uv) { return { x: uv.x * this.w, y: (1 - uv.y) * this.h }; }
  hit(uv) {
    const p = this.uvToPx(uv);
    for (let i = this.buttons.length - 1; i >= 0; i--) { const b = this.buttons[i]; if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return b; }
    return null;
  }
  commit() { this.tex.needsUpdate = true; }
}

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export function brandGrad(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, BRAND.blue); g.addColorStop(0.55, BRAND.purple); g.addColorStop(1, BRAND.pink); return g;
}
export function wrapText(ctx, text, x, y, maxW, lh) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const ch of para) {
      const t = line + ch;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = ch; } else line = t;
    }
    lines.push(line);
  }
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return lines.length;
}

// Laser ray visual
export function makeRay() {
  const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const c = new Float32Array([0.72, 0.27, 0.97, 0.72, 0.27, 0.97]);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const line = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, toneMapped: false }));
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  const grp = new THREE.Group(); grp.add(line); grp.add(dot); grp.userData = { line, dot };
  grp.visible = false;
  return grp;
}
