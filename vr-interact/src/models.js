// Procedural models: cath-lab room, table + draped patient, monitors on a boom, surgical light,
// instrument tray, introducer sheath, catheter hub, syringe, connector, console.
// In production these would be artist-made glTF (baked lighting, KTX2). Here they are built in code
// with PBR materials so the sample needs no external assets.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const M = {};
function mats() {
  M.wall = new THREE.MeshStandardMaterial({ color: 0xe6e9ed, roughness: 0.85 });
  M.panelGrey = new THREE.MeshStandardMaterial({ color: 0xb9bfc6, roughness: 0.55, metalness: 0.1 });
  M.darkGrey = new THREE.MeshStandardMaterial({ color: 0x40454d, roughness: 0.5, metalness: 0.2 });
  M.steel = new THREE.MeshStandardMaterial({ color: 0xd4d8dd, roughness: 0.28, metalness: 0.9 });
  M.whitePlastic = new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.35 });
  M.offWhite = new THREE.MeshStandardMaterial({ color: 0xe3e5e8, roughness: 0.4 });
  M.bezel = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.35, metalness: 0.3 });
  M.bezelWhite = new THREE.MeshStandardMaterial({ color: 0xeef0f2, roughness: 0.3 });
  M.drape = new THREE.MeshPhysicalMaterial({ color: 0x5f93d0, roughness: 0.92, sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xa9c8ee), side: THREE.DoubleSide });
  M.skin = new THREE.MeshStandardMaterial({ color: 0xc58d6a, roughness: 0.55 });
  M.film = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.15, transparent: true, opacity: 0.18, clearcoat: 1 });
  M.blueHub = new THREE.MeshPhysicalMaterial({ color: 0x2d6fe0, roughness: 0.25, transmission: 0, clearcoat: 0.6 });
  M.clear = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.28, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false });
  M.clearTube = new THREE.MeshPhysicalMaterial({ color: 0xe8f4ff, roughness: 0.15, transparent: true, opacity: 0.55, clearcoat: 1 });
  M.catheter = new THREE.MeshPhysicalMaterial({ color: 0xf6f7fb, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  M.rubber = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.7 });
  M.fluid = new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, roughness: 0.1, transparent: true, opacity: 0.45, depthWrite: false });
  M.redLine = new THREE.MeshPhysicalMaterial({ color: 0xd8344a, roughness: 0.3, transparent: true, opacity: 0.85, clearcoat: 1 });
  M.white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  M.emitWhite = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  M.mattress = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.6 });
  M.green = new THREE.MeshStandardMaterial({ color: 0x2bb673, roughness: 0.4, emissive: 0x0b3a22 });
  M.orange = new THREE.MeshStandardMaterial({ color: 0xff8a1f, roughness: 0.4 });
}

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

function box(w, h, d, mat, r = 0.01) { return new THREE.Mesh(r > 0 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), mat); }
function cyl(r1, r2, h, mat, seg = 32) { return new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat); }
function lathe(profile, mat, seg = 48) { return new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat); }
function at(o, x, y, z) { o.position.set(x, y, z); return o; }

// soft contact shadow blob
let blobTex;
function blob(w, d, opacity = 0.35) {
  blobTex ||= canvasTex(128, 128, (c, W, H) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1; return m;
}

export function buildRoom(scene) {
  mats();
  const room = new THREE.Group(); scene.add(room);
  // floor
  const floorTex = canvasTex(1024, 1024, (c, W, H) => {
    c.fillStyle = '#c9d2da'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 2500; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '90,100,115'},${Math.random() * 0.06})`; c.fillRect(Math.random() * W, Math.random() * H, 3, 3); }
    c.strokeStyle = 'rgba(120,130,140,0.35)'; c.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * W / 4, 0); c.lineTo(i * W / 4, H); c.stroke(); c.beginPath(); c.moveTo(0, i * H / 4); c.lineTo(W, i * H / 4); c.stroke(); }
  }, [3, 3]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.38, metalness: 0.05, color: 0xb8c2cc }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -0.8); room.add(floor);
  // walls with panel seams
  const wallTex = canvasTex(1024, 512, (c, W, H) => {
    c.fillStyle = '#dde2e8'; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(150,158,170,0.5)'; for (let i = 0; i <= 4; i++) c.fillRect(i * W / 4 - 1, 0, 2, H);
    c.fillStyle = 'rgba(150,158,170,0.35)'; c.fillRect(0, H * 0.33, W, 2);
  }, [2, 1]);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.8 });
  const H = 3.0;
  const walls = [
    [8, V(0, H / 2, -4.2), 0], [8, V(0, H / 2, 2.6), Math.PI], [6.8, V(-3.6, H / 2, -0.8), Math.PI / 2], [6.8, V(3.6, H / 2, -0.8), -Math.PI / 2],
  ];
  for (const [w, p, ry] of walls) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallMat); m.position.copy(p); m.rotation.y = ry; room.add(m);
    const base = box(w, 0.12, 0.02, M.darkGrey, 0); base.position.copy(p).setY(0.06); base.rotation.y = ry; base.translateZ(0.01); room.add(base);
  }
  // ceiling + light panels
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(8, 7), new THREE.MeshStandardMaterial({ color: 0xf1f2f4, roughness: 0.9 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, -0.8); room.add(ceil);
  for (const [x, z] of [[-1.6, -2.4], [1.6, -2.4], [-1.6, 0.6], [1.6, 0.6], [0, -3.2], [0, 1.6]]) {
    const lp = box(1.2, 0.03, 0.6, M.emitWhite, 0); at(lp, x, H - 0.015, z); room.add(lp);
  }
  // back wall cabinets (grey, like a cath lab)
  for (let i = 0; i < 5; i++) {
    const cab = box(0.78, 1.9, 0.45, M.panelGrey, 0.01); at(cab, -1.65 + i * 0.82, 0.95, -3.95); room.add(cab);
    const handle = box(0.02, 0.32, 0.03, M.steel, 0.005); at(handle, -1.65 + i * 0.82 + 0.3, 1.05, -3.72); room.add(handle);
    const glass = box(0.66, 0.9, 0.01, new THREE.MeshStandardMaterial({ color: 0x9fb2c4, roughness: 0.1, metalness: 0.3 }), 0); at(glass, -1.65 + i * 0.82, 1.3, -3.725); room.add(glass);
  }
  // side wall cabinets
  for (let i = 0; i < 4; i++) { const cab = box(0.45, 0.9, 0.7, M.panelGrey, 0.01); at(cab, 3.35, 0.45, -2.6 + i * 0.75); room.add(cab); }
  // door on left wall
  const door = box(0.04, 2.1, 1.1, M.panelGrey, 0.005); at(door, -3.58, 1.05, -2.6); room.add(door);
  const win = box(0.05, 0.5, 0.3, new THREE.MeshStandardMaterial({ color: 0x8aa0b4, roughness: 0.1 }), 0); at(win, -3.57, 1.55, -2.6); room.add(win);

  // anaesthesia machine at the head end
  const anes = new THREE.Group(); at(anes, -1.75, 0, -1.0); room.add(anes);
  anes.add(at(box(0.6, 1.3, 0.55, M.offWhite, 0.03), 0, 0.65, 0));
  anes.add(at(box(0.5, 0.35, 0.06, M.bezel, 0.02), 0, 1.5, 0.12));
  anes.add(at(cyl(0.05, 0.05, 0.25, M.clearTube), 0.22, 1.12, 0.3));
  anes.add(at(blob(0.9, 0.8, 0.3), 0, 0.002, 0));
  // IV pole
  const iv = new THREE.Group(); at(iv, -1.25, 0, -0.15); room.add(iv);
  iv.add(at(cyl(0.012, 0.012, 2.0, M.steel, 12), 0, 1.0, 0));
  iv.add(at(cyl(0.28, 0.28, 0.03, M.steel, 5), 0, 0.06, 0));
  const bag = box(0.12, 0.2, 0.03, M.clearTube, 0.02); at(bag, 0.08, 1.8, 0); iv.add(bag);
  iv.add(at(blob(0.6, 0.6, 0.25), 0, 0.002, 0));
  return room;
}

// ---------- Table + draped patient ----------
export const TABLE = { cx: 0, cz: -0.62, top: 0.88, halfW: 0.29, halfL: 1.05 };
export function bodyHeight(x, z) {
  // height above mattress of the patient's body under the drape. head at -x, feet at +x
  const dz = z - TABLE.cz;
  let h = 0;
  // torso (x -0.85..0.15)
  const tx = THREE.MathUtils.clamp((x + 0.35) / 0.55, -1.4, 1.4);
  const torsoW = 0.21 - Math.max(0, x - 0.0) * 0.12;
  const e = 1 - (dz * dz) / (torsoW * torsoW) - Math.max(0, Math.abs(tx) - 1) * 3;
  if (e > 0) h = Math.max(h, 0.19 * Math.sqrt(e) * (x > 0.15 ? Math.max(0, 1 - (x - 0.15) * 4) : 1));
  // legs
  if (x > -0.05 && x < 1.0) {
    for (const off of [-0.1, 0.1]) {
      const r = 0.085 - (x - 0.0) * 0.03; const d = dz - off * (1 + (x - 0.1) * 0.15);
      const q = r * r - d * d; if (q > 0) h = Math.max(h, Math.sqrt(q) + 0.015);
    }
  }
  // head
  { const dx = x + 0.9; const q = 0.1 * 0.1 - dx * dx - dz * dz * 0.8; if (q > 0) h = Math.max(h, Math.sqrt(q) * 1.1); }
  return h;
}
export function drapeY(x, z) {
  const dz = Math.abs(z - TABLE.cz) - TABLE.halfW, dx = Math.abs(x - TABLE.cx) - TABLE.halfL;
  const off = Math.max(dz, dx);
  const wr = 0.003 * Math.sin(x * 37 + z * 11) + 0.002 * Math.sin(z * 53 - x * 7);
  if (off > 0) return TABLE.top + 0.012 - Math.min(off * 2.6 + off * off * 4, 0.48) + wr * 2;
  // gentle tent between legs/torso
  const b = bodyHeight(x, z);
  return TABLE.top + 0.012 + b + wr;
}

export function buildTable(scene) {
  const g = new THREE.Group(); scene.add(g);
  // pedestal + base
  g.add(at(box(0.5, 0.7, 0.35, M.offWhite, 0.03), 0.2, 0.42, TABLE.cz));
  g.add(at(box(1.2, 0.08, 0.6, M.offWhite, 0.03), 0.2, 0.04, TABLE.cz));
  g.add(at(box(2.1, 0.06, 0.56, M.darkGrey, 0.015), 0, 0.82, TABLE.cz));
  g.add(at(box(2.06, 0.05, 0.55, M.mattress, 0.02), 0, TABLE.top - 0.025, TABLE.cz));
  g.add(at(blob(2.4, 1.1, 0.4), 0, 0.003, TABLE.cz));
  // rail
  const rail = box(1.7, 0.025, 0.012, M.steel, 0.004); at(rail, 0, 0.8, TABLE.cz + 0.3); g.add(rail);
  // drape heightfield
  const W = 2.5, D = 1.5, nx = 170, nz = 100;
  const geo = new THREE.PlaneGeometry(W, D, nx, nz); geo.rotateX(-Math.PI / 2); geo.translate(TABLE.cx, 0, TABLE.cz);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    let y = drapeY(x, z);
    // pull the hanging part slightly inward so it hangs below the table edge
    const dz = Math.abs(z - TABLE.cz) - TABLE.halfW; if (dz > 0) pos.setZ(i, TABLE.cz + Math.sign(z - TABLE.cz) * (TABLE.halfW + 0.02 + dz * 0.12));
    const dx = Math.abs(x) - TABLE.halfL; if (dx > 0) pos.setX(i, Math.sign(x) * (TABLE.halfL + 0.02 + dx * 0.12));
    pos.setY(i, y);
  }
  geo.computeVertexNormals();
  const drape = new THREE.Mesh(geo, M.drape); g.add(drape);
  // femoral access window: skin + iodine + clear film, conforming to the drape surface
  const win = new THREE.PlaneGeometry(0.13, 0.1, 24, 18); win.rotateX(-Math.PI / 2); win.translate(0.205, 0, -0.513);
  const wp = win.attributes.position;
  for (let i = 0; i < wp.count; i++) wp.setY(i, drapeY(wp.getX(i), wp.getZ(i)) + 0.0015);
  win.computeVertexNormals();
  const skinTex = canvasTex(256, 192, (c, W2, H2) => {
    c.fillStyle = '#d2a183'; c.fillRect(0, 0, W2, H2);
    const gr = c.createRadialGradient(W2 / 2, H2 / 2, 10, W2 / 2, H2 / 2, W2 * 0.45); gr.addColorStop(0, 'rgba(150,70,20,0.75)'); gr.addColorStop(1, 'rgba(150,70,20,0.0)');
    c.fillStyle = gr; c.fillRect(0, 0, W2, H2);
    // soft edge so the window blends into the drape
    const id = c.getImageData(0, 0, W2, H2);
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const e = Math.min(x, y, W2 - 1 - x, H2 - 1 - y); id.data[(y * W2 + x) * 4 + 3] = Math.min(255, e * 18); }
    c.putImageData(id, 0, 0);
  });
  const skin = new THREE.Mesh(win, new THREE.MeshStandardMaterial({ map: skinTex, roughness: 0.5, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })); g.add(skin);
  return g;
}

// ---------- monitors on a ceiling boom ----------
export function buildMonitorBoom(scene, panels) {
  const g = new THREE.Group(); scene.add(g);
  const px = -0.05, pz = -1.55;
  g.add(at(cyl(0.05, 0.05, 0.9, M.offWhite, 24), px, 2.55, pz));
  g.add(at(cyl(0.09, 0.09, 0.06, M.offWhite, 24), px, 2.97, pz));
  const bar = box(1.9, 0.06, 0.08, M.offWhite, 0.02); at(bar, px, 2.08, pz); g.add(bar);
  const place = (panel, x, y, z, ry, frameW, frameH, white) => {
    const holder = new THREE.Group(); at(holder, x, y, z); holder.rotation.y = ry; g.add(holder);
    const frame = box(frameW, frameH, 0.045, white ? M.bezelWhite : M.bezel, 0.018); frame.position.z = -0.025; holder.add(frame);
    panel.mesh.position.z = 0.0005; holder.add(panel.mesh);
    const arm = cyl(0.015, 0.015, 2.08 - y - frameH / 2 + 0.02, M.steel, 12); arm.position.set(0, (2.08 - y + frameH / 2) / 2 + 0.0, -0.06); holder.add(arm);
    return holder;
  };
  place(panels.steps, -0.82, 1.6, -1.38, 0.38, panels.steps.mesh.geometry.parameters.width + 0.05, panels.steps.mesh.geometry.parameters.height + 0.05, false);
  place(panels.imaging, 0.02, 1.66, -1.5, 0.0, panels.imaging.mesh.geometry.parameters.width + 0.06, panels.imaging.mesh.geometry.parameters.height + 0.06, true);
  place(panels.vitals, 0.78, 1.62, -1.38, -0.32, panels.vitals.mesh.geometry.parameters.width + 0.06, panels.vitals.mesh.geometry.parameters.height + 0.06, true);
  return g;
}

export function buildSurgicalLight(scene) {
  const g = new THREE.Group(); scene.add(g);
  g.add(at(cyl(0.08, 0.08, 0.08, M.offWhite), 0.6, 2.96, -0.9));
  const arm1 = box(0.06, 0.06, 0.7, M.offWhite, 0.02); at(arm1, 0.6, 2.75, -0.6); arm1.rotation.x = 0.5; g.add(arm1);
  g.add(at(cyl(0.012, 0.012, 0.4, M.steel), 0.6, 2.42, -0.35));
  const head = new THREE.Group(); at(head, 0.55, 2.15, -0.38); head.rotation.set(-0.45, 0, 0.25); g.add(head);
  head.add(lathe([[0.0, 0.07], [0.12, 0.07], [0.27, 0.04], [0.33, 0.0], [0.33, -0.02], [0.0, -0.02]], M.whitePlastic, 64));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2; const led = cyl(0.035, 0.035, 0.005, M.emitWhite, 20);
    at(led, Math.cos(a) * 0.2, -0.022, Math.sin(a) * 0.2); head.add(led);
  }
  head.add(at(cyl(0.05, 0.05, 0.006, M.emitWhite, 24), 0, -0.022, 0));
  head.add(at(cyl(0.02, 0.025, 0.08, M.steel, 16), 0, -0.06, 0));
  return g;
}

// ---------- instrument tray (Mayo stand) ----------
export function buildTray(scene) {
  const g = new THREE.Group(); scene.add(g);
  at(g, 0.52, 0, -0.18);
  g.add(at(cyl(0.015, 0.015, 0.86, M.steel, 12), 0.2, 0.43, 0.15));
  g.add(at(box(0.5, 0.025, 0.38, M.steel, 0.008), 0, 0.87, 0));
  const towel = box(0.47, 0.01, 0.35, M.drape, 0.004); at(towel, 0, 0.887, 0); g.add(towel);
  g.add(at(blob(0.7, 0.5, 0.3), 0, 0.003, 0));
  g.userData.top = 0.892;
  return g;
}

// ---------- console on a cart (device screen task) ----------
export function buildConsole(scene, panel) {
  const g = new THREE.Group(); scene.add(g);
  at(g, -0.5, 0, -0.08); g.rotation.y = 0.85;
  g.add(at(box(0.42, 0.06, 0.4, M.offWhite, 0.02), 0, 0.12, 0));
  g.add(at(cyl(0.025, 0.025, 0.8, M.steel, 16), 0, 0.55, 0));
  for (const [x, z] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) g.add(at(cyl(0.025, 0.025, 0.04, M.rubber, 12), x, 0.03, z));
  const body = new THREE.Group(); at(body, 0, 1.05, 0); body.rotation.x = -0.45; g.add(body);
  const pw = panel.mesh.geometry.parameters.width, ph = panel.mesh.geometry.parameters.height;
  body.add(at(box(pw + 0.06, ph + 0.08, 0.07, M.whitePlastic, 0.025), 0, -0.01, -0.035));
  body.add(at(box(pw + 0.008, ph + 0.008, 0.004, M.bezel, 0.003), 0, 0, 0.0));
  panel.mesh.position.set(0, 0, 0.0025); body.add(panel.mesh);
  // brand accent strip
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(pw * 0.5, 0.008), new THREE.MeshBasicMaterial({ color: 0xb845f8, toneMapped: false }));
  at(strip, 0, -ph / 2 - 0.022, 0.001); body.add(strip);
  g.add(at(blob(0.6, 0.6, 0.3), 0, 0.003, 0));
  return { group: g, body };
}

// ---------- small medical devices ----------
// Introducer sheath at the access site. axis: local -Z goes INTO the body.
export function buildSheath() {
  const g = new THREE.Group();
  const tube = cyl(0.0035, 0.0035, 0.06, M.blueHub, 16); tube.rotation.x = Math.PI / 2; tube.position.z = -0.0; g.add(tube); // half in skin
  const hub = lathe([[0.0035, 0], [0.008, 0.006], [0.0095, 0.02], [0.0095, 0.03], [0.0075, 0.034], [0.0, 0.034]], M.blueHub, 32);
  hub.rotation.x = Math.PI / 2; hub.position.z = 0.03; g.add(hub);
  const valve = cyl(0.0085, 0.0085, 0.008, M.whitePlastic, 32); valve.rotation.x = Math.PI / 2; valve.position.z = 0.068; g.add(valve);
  // side port with 3-way stopcock
  const side = cyl(0.0022, 0.0022, 0.07, M.clearTube, 10); side.position.set(0.0, -0.01, 0.045); side.rotation.set(0.9, 0, 0.7); g.add(side);
  const stop = box(0.016, 0.01, 0.016, M.blueHub, 0.003); stop.position.set(-0.025, -0.04, 0.07); g.add(stop);
  const lever = box(0.025, 0.004, 0.005, M.whitePlastic, 0.002); lever.position.set(-0.025, -0.033, 0.07); g.add(lever);
  // suture wings
  const wing = box(0.03, 0.002, 0.012, M.blueHub, 0.001); wing.position.set(0, -0.006, 0.025); g.add(wing);
  return g;
}

// Y-connector (catheter proximal hub). local +Z = side port direction (where the line connects)
export function buildYHub() {
  const g = new THREE.Group();
  const main = lathe([[0.004, -0.04], [0.007, -0.035], [0.007, 0.03], [0.0045, 0.04]], M.clear, 32); main.rotation.z = Math.PI / 2; g.add(main);
  const inner = cyl(0.003, 0.003, 0.08, M.catheter, 12); inner.rotation.z = Math.PI / 2; g.add(inner);
  const cap = cyl(0.009, 0.009, 0.014, M.whitePlastic, 32); cap.rotation.z = Math.PI / 2; cap.position.x = 0.045; g.add(cap);
  const nose = cyl(0.006, 0.0045, 0.016, M.blueHub, 24); nose.rotation.z = Math.PI / 2; nose.position.x = -0.045; g.add(nose);
  const port = cyl(0.0045, 0.0055, 0.03, M.clear, 24); port.rotation.x = Math.PI / 2; port.position.set(0.005, 0, 0.018); g.add(port);
  const portTip = cyl(0.0042, 0.0042, 0.008, M.whitePlastic, 24); portTip.rotation.x = Math.PI / 2; portTip.position.set(0.005, 0, 0.034); g.add(portTip);
  g.userData.portLocal = V(0.005, 0, 0.038);
  return g;
}

// male luer connector with a rotating lock collar. local -Z = tip (goes into the port)
export function buildConnector() {
  const g = new THREE.Group();
  const body = lathe([[0.0, -0.035], [0.0032, -0.035], [0.0035, -0.02], [0.0055, -0.015], [0.0055, 0.03], [0.004, 0.034], [0.0, 0.034]], M.offWhite, 24);
  body.rotation.x = -Math.PI / 2; g.add(body);
  // collar with grip ridges
  const collar = new THREE.Group(); collar.position.z = -0.005; g.add(collar);
  const ring = cyl(0.0095, 0.0095, 0.022, M.whitePlastic, 32); ring.rotation.x = Math.PI / 2; collar.add(ring);
  const ridgeGeos = [];
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const r = new THREE.BoxGeometry(0.0022, 0.0022, 0.02); r.translate(Math.cos(a) * 0.0097, Math.sin(a) * 0.0097, 0); ridgeGeos.push(r); }
  collar.add(new THREE.Mesh(mergeGeometries(ridgeGeos), M.offWhite));
  const mark = box(0.003, 0.003, 0.02, M.orange, 0); mark.position.set(0, 0.0105, 0); collar.add(mark);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.0096, 0.0012, 8, 32), M.orange.clone()); band.position.z = 0.012; collar.add(band);
  g.userData.collar = collar; g.userData.band = band;
  return g;
}

// 10 mL inflation syringe. local -Z = luer tip; plunger moves along +Z.
export function buildSyringe() {
  const g = new THREE.Group();
  const L = 0.1, R = 0.0105;
  const scaleTex = canvasTex(512, 128, (c, W, H) => {
    c.clearRect(0, 0, W, H); c.fillStyle = 'rgba(20,30,50,0.9)';
    for (let i = 0; i <= 10; i++) { const x = 20 + (i / 10) * (W - 40); c.fillRect(x, 0, 3, i % 5 === 0 ? 46 : 26); if (i % 2 === 0) { c.font = 'bold 30px sans-serif'; c.fillText(String(10 - i), x - 8, 84); } }
  });
  scaleTex.wrapS = THREE.ClampToEdgeWrapping;
  const barrel = cyl(R, R, L, M.clear, 40); barrel.rotation.x = Math.PI / 2; g.add(barrel);
  const scaleM = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.0003, R + 0.0003, L * 0.92, 40, 1, true, -0.7, 1.4), new THREE.MeshBasicMaterial({ map: scaleTex, transparent: true, depthWrite: false }));
  scaleM.rotation.x = Math.PI / 2; scaleM.rotation.z = Math.PI; g.add(scaleM);
  const nose = lathe([[R, 0], [0.004, 0.008], [0.002, 0.018], [0.0, 0.018]], M.clear, 32); nose.rotation.x = -Math.PI / 2; nose.position.z = -L / 2; g.add(nose);
  const lockRing = cyl(0.0055, 0.0055, 0.008, M.offWhite, 24); lockRing.rotation.x = Math.PI / 2; lockRing.position.z = -L / 2 - 0.006; g.add(lockRing);
  const flange = box(0.05, 0.004, 0.018, M.clear, 0.003); flange.rotation.x = Math.PI / 2; flange.position.z = L / 2; g.add(flange);
  // plunger
  const plunger = new THREE.Group(); g.add(plunger);
  const stopper = lathe([[0, -0.004], [R - 0.0008, -0.004], [R - 0.0004, -0.002], [R - 0.0008, 0], [R - 0.0004, 0.002], [R - 0.0008, 0.004], [0, 0.004]], M.rubber, 32);
  stopper.rotation.x = Math.PI / 2; plunger.add(stopper);
  const rodGeo = mergeGeometries([new THREE.BoxGeometry(0.014, 0.0022, L), new THREE.BoxGeometry(0.0022, 0.014, L)]);
  const rod = new THREE.Mesh(rodGeo, M.whitePlastic); rod.position.z = L / 2 + 0.002; plunger.add(rod);
  const pad = cyl(0.011, 0.011, 0.003, M.whitePlastic, 32); pad.rotation.x = Math.PI / 2; pad.position.z = L + 0.004; plunger.add(pad);
  // fluid column between tip and stopper
  const fluid = cyl(R - 0.0012, R - 0.0012, 1, M.fluid, 32); fluid.rotation.x = Math.PI / 2; g.add(fluid);
  g.userData = { plunger, fluid, L, R };
  setSyringe(g, 0);
  return g;
}
// injected: 0..1 (fraction of 10 mL pushed into the balloon)
export function setSyringe(s, injected) {
  const { plunger, fluid, L } = s.userData;
  const stopZ = -L / 2 + 0.006 + (1 - injected) * (L - 0.012);
  plunger.position.z = stopZ;
  const len = Math.max(0.0005, stopZ - 0.004 - (-L / 2));
  fluid.scale.set(1, len, 1); fluid.position.z = -L / 2 + len / 2;
}

// infusion pump (source of the cardioplegia line)
export function buildPump(scene) {
  const g = new THREE.Group(); scene.add(g); at(g, 1.05, 0, -0.55);
  g.add(at(cyl(0.015, 0.015, 1.6, M.steel, 12), 0, 0.8, 0));
  g.add(at(cyl(0.25, 0.25, 0.03, M.steel, 5), 0, 0.05, 0));
  const pump = box(0.2, 0.26, 0.16, M.offWhite, 0.02); at(pump, 0, 1.15, 0.05); g.add(pump);
  const scr = box(0.14, 0.08, 0.005, M.bezel, 0.004); at(scr, -0.0, 1.2, 0.133); scr.rotation.y = 0; g.add(scr);
  const bag = box(0.14, 0.22, 0.03, M.clearTube, 0.03); at(bag, 0, 1.62, 0); g.add(bag);
  g.add(at(blob(0.6, 0.6, 0.25), 0, 0.003, 0));
  g.userData.outlet = V(1.05 - 0.05, 1.05, -0.55 + 0.12);
  return g;
}

// rebuildable tube along points
export function tubeFrom(points, radius, mat, seg = 48) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.3);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, radius, 8, false), mat);
  return m;
}
export function updateTube(mesh, points, radius, seg = 48) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.3);
  mesh.geometry.dispose(); mesh.geometry = new THREE.TubeGeometry(curve, seg, radius, 8, false);
}
