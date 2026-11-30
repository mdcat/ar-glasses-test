/* ---------- procedural models (built in three.js so the scene stays light on Quest) ---------- */
const MAT = {};
function mat(color, o) {
  const k = color + JSON.stringify(o || {});
  return MAT[k] || (MAT[k] = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, metalness: 0 }, o || {})));
}
function rboxGeo(w, h, d, r, seg) {
  r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001); seg = seg || 3;
  const iw = w - 2 * r, ih = h - 2 * r, c = Math.min(iw, ih) * 0.08, x = -iw / 2, y = -ih / 2;
  const s = new THREE.Shape();
  s.moveTo(x + c, y); s.lineTo(x + iw - c, y); s.quadraticCurveTo(x + iw, y, x + iw, y + c);
  s.lineTo(x + iw, y + ih - c); s.quadraticCurveTo(x + iw, y + ih, x + iw - c, y + ih);
  s.lineTo(x + c, y + ih); s.quadraticCurveTo(x, y + ih, x, y + ih - c); s.lineTo(x, y + c); s.quadraticCurveTo(x, y, x + c, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(d - 2 * r, 0.0005), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: seg, curveSegments: 2 });
  g.translate(0, 0, -Math.max(d - 2 * r, 0.0005) / 2); g.computeVertexNormals();
  return g;
}
function put(parent, geo, material, p, r) {
  const m = new THREE.Mesh(geo, material);
  if (p) m.position.set(p[0], p[1], p[2]);
  if (r) m.rotation.set(r[0], r[1], r[2]);
  parent.add(m); return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r, h, s) => new THREE.CylinderGeometry(r, r, h, s || 16);
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 4; }
  return t;
}
let SHADOW_TEX = null;
function shadow(parent, w, d, p, op) { // soft contact shadow blob
  SHADOW_TEX = SHADOW_TEX || canvasTex(128, 128, (c, W) => {
    const g = c.createRadialGradient(W / 2, W / 2, 4, W / 2, W / 2, W / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, W);
  });
  const m = put(parent, new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: SHADOW_TEX, transparent: true, depthWrite: false, opacity: op || 0.7 }), p || [0, 0.004, 0], [-Math.PI / 2, 0, 0]);
  m.renderOrder = 1; return m;
}
function floorTex(rep) {
  return canvasTex(256, 256, (c, W) => {
    c.fillStyle = '#d6dbd8'; c.fillRect(0, 0, W, W);
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${90 + Math.random() * 80},${100 + Math.random() * 80},${100 + Math.random() * 70},0.18)`; c.fillRect(Math.random() * W, Math.random() * W, 2, 2); }
    c.strokeStyle = 'rgba(120,130,128,0.45)'; c.lineWidth = 3; c.strokeRect(0, 0, W, W);
  }, rep);
}
function tube(parent, pts, r, color) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
  return put(parent, new THREE.TubeGeometry(curve, 48, r || 0.003, 6, false), mat(color || '#eef6f8', { roughness: 0.25, transparent: true, opacity: 0.85 }));
}

/* IV pole with 5-leg base and casters, origin on the floor */
function buildPole(h) {
  const g = new THREE.Group(), chrome = mat('#c9d2d6', { metalness: 0.35, roughness: 0.3 }), dark = mat('#2c3336', { roughness: 0.7 });
  put(g, cyl(0.012, h, 12), chrome, [0, h / 2 + 0.08, 0]);
  put(g, cyl(0.03, 0.06, 16), chrome, [0, 0.1, 0]);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2, arm = put(g, box(0.26, 0.022, 0.03), mat('#8f9ca1', { metalness: 0.3, roughness: 0.4 }), [Math.cos(a) * 0.13, 0.085, Math.sin(a) * 0.13], [0, -a, 0]);
    put(g, cyl(0.018, 0.02, 12), dark, [Math.cos(a) * 0.25, 0.035, Math.sin(a) * 0.25], [Math.PI / 2, 0, a]);
    put(g, cyl(0.006, 0.05, 8), chrome, [Math.cos(a) * 0.25, 0.065, Math.sin(a) * 0.25]);
  }
  const hook = new THREE.TorusGeometry(0.03, 0.005, 6, 16, Math.PI);
  put(g, hook, chrome, [0.03, h + 0.08, 0], [0, 0, 0]); put(g, hook, chrome, [-0.03, h + 0.08, 0], [0, Math.PI, 0]);
  shadow(g, 0.7, 0.7, [0, 0.004, 0], 0.45);
  return g;
}
/* IV bag with liquid, hanging tab and drip chamber; origin at bag centre */
function buildBag() {
  const g = new THREE.Group();
  put(g, rboxGeo(0.15, 0.24, 0.03, 0.012), mat('#e9f6fb', { roughness: 0.15, transparent: true, opacity: 0.45 }));
  put(g, rboxGeo(0.13, 0.15, 0.022, 0.01), mat('#a9dcf2', { roughness: 0.2, transparent: true, opacity: 0.55 }), [0, -0.035, 0]);
  put(g, new THREE.TorusGeometry(0.012, 0.003, 6, 12), mat('#dfeaf0'), [0, 0.13, 0]);
  put(g, cyl(0.006, 0.03, 10), mat('#f2f5f6'), [0, -0.135, 0]);
  put(g, cyl(0.011, 0.055, 14), mat('#eaf6fb', { roughness: 0.1, transparent: true, opacity: 0.6 }), [0, -0.18, 0]);
  put(g, cyl(0.0085, 0.02, 14), mat('#9fd4ee', { transparent: true, opacity: 0.7 }), [0, -0.197, 0]);
  return g;
}
/* Infusion pump shell: 0.34 x 0.28 x 0.14, front faces +z, origin at centre */
function buildPump(withClamp) {
  const g = new THREE.Group(), white = mat('#f3f6f7', { roughness: 0.45 }), grey = mat('#cfd8db', { roughness: 0.5 }), teal = mat('#138a7e', { roughness: 0.45 });
  put(g, rboxGeo(0.34, 0.28, 0.14, 0.018), white);
  put(g, rboxGeo(0.33, 0.035, 0.012, 0.005), teal, [0, 0.112, 0.066]);
  put(g, rboxGeo(0.23, 0.13, 0.012, 0.006), mat('#1b2224', { roughness: 0.25 }), [-0.045, 0.05, 0.068]);
  put(g, rboxGeo(0.23, 0.08, 0.008, 0.004), grey, [-0.045, -0.085, 0.068]);
  put(g, rboxGeo(0.09, 0.2, 0.008, 0.004), mat('#e6ecee', { roughness: 0.5 }), [0.11, -0.005, 0.068]);
  const handle = new THREE.TorusGeometry(0.07, 0.011, 8, 20, Math.PI);
  put(g, handle, grey, [0, 0.14, 0]);
  put(g, box(0.006, 0.16, 0.1), grey, [-0.171, -0.01, -0.005]);
  put(g, box(0.006, 0.16, 0.1), grey, [0.171, -0.01, -0.005]);
  if (withClamp) {
    put(g, rboxGeo(0.07, 0.09, 0.06, 0.008), grey, [0, 0, -0.095]);
    put(g, cyl(0.009, 0.08, 10), mat('#8f9ca1', { metalness: 0.3, roughness: 0.4 }), [0.06, 0, -0.12], [0, 0, Math.PI / 2]);
    put(g, cyl(0.022, 0.018, 16), mat('#2c3336'), [0.1, 0, -0.12], [0, 0, Math.PI / 2]);
  }
  return g;
}
function monitorScreen() {
  return canvasTex(512, 320, (c, W, H) => {
    c.fillStyle = '#04110d'; c.fillRect(0, 0, W, H);
    const wave = (y, col, f) => { c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); for (let x = 10; x < 340; x++) { const t = (x % 85) / 85; let v = f(t); c.lineTo(x, y - v); } c.stroke(); };
    wave(70, '#3dff8b', t => t > .3 && t < .33 ? 40 : t > .33 && t < .36 ? -18 : t > .5 && t < .6 ? 8 * Math.sin((t - .5) * 31) : 0);
    wave(170, '#4fd7ff', t => 22 * Math.max(0, Math.sin(t * Math.PI * 2)));
    wave(260, '#ffe15c', t => 12 * Math.sin(t * Math.PI * 2));
    c.font = '700 64px sans-serif'; c.fillStyle = '#3dff8b'; c.fillText('78', 380, 90);
    c.fillStyle = '#4fd7ff'; c.fillText('98', 380, 190); c.fillStyle = '#ffe15c'; c.font = '700 38px sans-serif'; c.fillText('118/76', 360, 275);
    c.font = '20px sans-serif'; c.fillStyle = '#9bb'; c.fillText('HR', 470, 40); c.fillText('SpO2', 450, 140); c.fillText('NIBP', 450, 230);
  });
}
/* Hospital ward room 7 x 3 x 7 m */
function buildWard() {
  const g = new THREE.Group();
  put(g, new THREE.PlaneGeometry(7, 7), mat('#ffffff', { map: floorTex([11, 11]), roughness: 0.8 }), [0, 0.005, 0], [-Math.PI / 2, 0, 0]);
  put(g, box(7, 3, 7), mat('#eef1ee', { side: THREE.BackSide, roughness: 0.9 }), [0, 1.5, 0]);
  const wains = mat('#d5e4e1', { roughness: 0.85 }), rail = mat('#b9cfcb', { roughness: 0.5 });
  [[0, -3.49, 0], [0, 3.49, Math.PI], [-3.49, 0, Math.PI / 2], [3.49, 0, -Math.PI / 2]].forEach(([x, z, ry]) => {
    const w = new THREE.Group(); w.position.set(x, 0, z); w.rotation.y = ry; g.add(w);
    put(w, new THREE.PlaneGeometry(6.98, 0.9), wains, [0, 0.45, 0]);
    put(w, box(6.98, 0.06, 0.03), rail, [0, 0.92, 0.015]);
    put(w, box(6.98, 0.1, 0.015), mat('#8fa6a3'), [0, 0.05, 0.008]);
  });
  // ceiling light panels
  const lightMat = new THREE.MeshBasicMaterial({ color: '#fbfdff' });
  [[-1.2, -1.5], [1.2, -1.5], [-1.2, 1.2], [1.2, 1.2]].forEach(([x, z]) => {
    put(g, box(1.24, 0.03, 0.64), mat('#d9dfe1'), [x, 2.985, z]);
    put(g, new THREE.PlaneGeometry(1.2, 0.6), lightMat, [x, 2.968, z], [Math.PI / 2, 0, 0]);
  });
  // window on back wall
  const sky = canvasTex(64, 256, (c, W, H) => { const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#7fb8e6'); gr.addColorStop(0.7, '#cfe7f6'); gr.addColorStop(0.71, '#9fb79a'); gr.addColorStop(1, '#7f9a7a'); c.fillStyle = gr; c.fillRect(0, 0, W, H); });
  put(g, new THREE.PlaneGeometry(1.8, 1.1), new THREE.MeshBasicMaterial({ map: sky }), [-1.2, 1.7, -3.47]);
  const frame = mat('#f7f8f8', { roughness: 0.4 });
  put(g, box(1.9, 0.06, 0.08), frame, [-1.2, 2.27, -3.46]); put(g, box(1.9, 0.06, 0.08), frame, [-1.2, 1.13, -3.46]);
  put(g, box(0.06, 1.2, 0.08), frame, [-2.15, 1.7, -3.46]); put(g, box(0.06, 1.2, 0.08), frame, [-0.25, 1.7, -3.46]);
  put(g, box(0.04, 1.1, 0.05), frame, [-1.2, 1.7, -3.46]);
  put(g, box(2.0, 0.04, 0.2), mat('#e9ecec', { roughness: 0.4 }), [-1.2, 1.1, -3.4]);
  const curtGeo = new THREE.PlaneGeometry(0.55, 1.6, 24, 1), pos = curtGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 45) * 0.03);
  curtGeo.computeVertexNormals();
  const curt = mat('#8fbac0', { roughness: 0.95, side: THREE.DoubleSide });
  put(g, curtGeo, curt, [-2.45, 1.55, -3.4]); put(g, curtGeo, curt, [0.05, 1.55, -3.4]);
  put(g, cyl(0.012, 2.9, 8), mat('#c9d2d6', { metalness: 0.3, roughness: 0.3 }), [-1.2, 2.38, -3.4], [0, 0, Math.PI / 2]);
  // bed (head toward the back wall)
  const bed = new THREE.Group(); bed.position.set(-1.25, 0, -1.9); g.add(bed);
  const frameM = mat('#9aaeb3', { roughness: 0.5 }), dark = mat('#2c3336', { roughness: 0.7 });
  put(bed, rboxGeo(0.98, 0.12, 2.06, 0.03), frameM, [0, 0.42, 0]);
  put(bed, rboxGeo(0.92, 0.16, 1.98, 0.06), mat('#f4f7f8', { roughness: 0.85 }), [0, 0.56, 0]);
  put(bed, rboxGeo(0.95, 0.06, 1.25, 0.03), mat('#a9cfdc', { roughness: 0.9 }), [0, 0.64, 0.33]);
  const pillow = put(bed, new THREE.SphereGeometry(0.5, 20, 12), mat('#ffffff', { roughness: 0.9 }), [0, 0.68, -0.72]); pillow.scale.set(0.6, 0.12, 0.3);
  put(bed, rboxGeo(1.0, 0.75, 0.06, 0.03), mat('#6f8f96', { roughness: 0.5 }), [0, 0.72, -1.04]);
  put(bed, rboxGeo(1.0, 0.5, 0.06, 0.03), mat('#6f8f96', { roughness: 0.5 }), [0, 0.6, 1.04]);
  [-1, 1].forEach(sd => {
    put(bed, rboxGeo(0.03, 0.2, 0.9, 0.012), mat('#dfe6e8', { roughness: 0.4 }), [sd * 0.5, 0.74, -0.4]);
    [-0.85, 0.85].forEach(z => { put(bed, cyl(0.05, 0.035, 14), dark, [sd * 0.4, 0.06, z], [0, 0, Math.PI / 2]); put(bed, cyl(0.015, 0.32, 8), frameM, [sd * 0.4, 0.24, z]); });
  });
  shadow(bed, 1.4, 2.4, [0, 0.006, 0], 0.6);
  // bedside cabinet
  const cab = new THREE.Group(); cab.position.set(-2.15, 0, -2.6); g.add(cab);
  put(cab, rboxGeo(0.45, 0.75, 0.45, 0.02), mat('#f1f3f2', { roughness: 0.5 }), [0, 0.39, 0]);
  [0.55, 0.3].forEach(y => { put(cab, box(0.4, 0.004, 0.004), mat('#b5bfc0'), [0, y + 0.1, 0.226]); put(cab, rboxGeo(0.12, 0.018, 0.02, 0.006), mat('#9aa6a8'), [0, y, 0.235]); });
  shadow(cab, 0.7, 0.7);
  // patient monitor on a stand
  const mon = new THREE.Group(); mon.position.set(-2.4, 0, -2.0); mon.rotation.y = 0.5; g.add(mon);
  mon.add(buildPole(1.2));
  put(mon, rboxGeo(0.46, 0.33, 0.08, 0.015), mat('#2b3437', { roughness: 0.4 }), [0, 1.5, 0.05]);
  put(mon, new THREE.PlaneGeometry(0.4, 0.25), new THREE.MeshBasicMaterial({ map: monitorScreen() }), [0, 1.5, 0.092]);
  // headwall outlet panel
  put(g, rboxGeo(0.9, 0.16, 0.04, 0.01), mat('#f4f6f6', { roughness: 0.4 }), [0.2, 1.25, -3.47]);
  [[-0.1, '#2f9e5a'], [0.05, '#2f6fbf'], [0.35, '#f2f2f2'], [0.5, '#f2f2f2']].forEach(([x, c]) => put(g, cyl(0.025, 0.02, 14), mat(c), [x, 1.25, -3.44], [Math.PI / 2, 0, 0]));
  put(g, rboxGeo(0.14, 0.09, 0.025, 0.008), mat('#f8f8f8'), [0.2, 0.45, -3.475]);
  // door with frame, handle and vision panel
  const door = new THREE.Group(); door.position.set(3.48, 0, 0.5); door.rotation.y = -Math.PI / 2; g.add(door);
  put(door, box(1.25, 2.25, 0.04), mat('#e5e9e8'), [0, 1.125, 0.01]);
  put(door, rboxGeo(1.1, 2.1, 0.05, 0.01), mat('#c8ad86', { roughness: 0.7 }), [0, 1.06, 0.03]);
  put(door, new THREE.PlaneGeometry(0.22, 0.5), mat('#bcd3dc', { roughness: 0.1 }), [0.25, 1.5, 0.057]);
  put(door, cyl(0.012, 0.16, 10), mat('#c9d2d6', { metalness: 0.4, roughness: 0.3 }), [-0.42, 1.0, 0.08], [0, 0, Math.PI / 2]);
  // sanitizer and wall clock
  put(g, rboxGeo(0.1, 0.2, 0.08, 0.01), mat('#ffffff'), [3.45, 1.3, -0.4]);
  const clock = canvasTex(128, 128, (c, W) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#333'; c.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = i / 6 * Math.PI; c.beginPath(); c.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); c.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); c.stroke(); } c.lineWidth = 5; c.beginPath(); c.moveTo(64, 64); c.lineTo(64, 28); c.moveTo(64, 64); c.lineTo(92, 74); c.stroke(); });
  put(g, cyl(0.16, 0.03, 24), mat('#3a4245'), [1.4, 2.35, -3.48], [Math.PI / 2, 0, 0]);
  put(g, new THREE.CircleGeometry(0.145, 24), new THREE.MeshBasicMaterial({ map: clock }), [1.4, 2.35, -3.46]);
  // IV pole with pump beside the bed
  const iv = new THREE.Group(); iv.position.set(-0.6, 0, -1.7); g.add(iv);
  iv.add(buildPole(1.8));
  const bag = buildBag(); bag.position.set(0, 1.74, 0.03); iv.add(bag);
  const pump = buildPump(true); pump.position.set(0, 1.12, 0.12); iv.add(pump);
  put(iv, new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ color: '#163027' }), [-0.045, 1.17, 0.198]);
  tube(iv, [[0, 1.53, 0.03], [-0.05, 1.4, 0.1], [-0.12, 1.27, 0.15], [-0.12, 1.2, 0.2]]);
  tube(iv, [[-0.12, 0.98, 0.2], [-0.14, 0.85, 0.25], [-0.35, 0.7, 0.2], [-0.6, 0.66, -0.1]]);
  return g;
}
/* training scene extras: pole, bag, tubing, pump shell, overbed table */
function buildTrainSet() {
  const g = new THREE.Group();
  const pole = buildPole(1.82); pole.position.set(0, 0, -0.9); g.add(pole);
  const bag = buildBag(); bag.position.set(0, 1.72, -0.87); g.add(bag);
  tube(g, [[0, 1.51, -0.87], [-0.06, 1.42, -0.82], [-0.13, 1.3, -0.76], [-0.13, 1.27, -0.75]]);
  tube(g, [[-0.13, 0.98, -0.75], [-0.15, 0.85, -0.7], [-0.32, 0.72, -0.55], [-0.45, 0.7, -0.3]]);
  // overbed table
  const t = new THREE.Group(); t.position.set(0.5, 0, -0.6); g.add(t);
  put(t, rboxGeo(0.56, 0.03, 0.4, 0.012), mat('#c9bea6', { roughness: 0.6 }), [0, 0.85, 0]);
  put(t, cyl(0.02, 0.8, 12), mat('#c9d2d6', { metalness: 0.3, roughness: 0.3 }), [0.22, 0.43, 0]);
  put(t, rboxGeo(0.06, 0.04, 0.5, 0.01), mat('#8f9ca1'), [0.22, 0.05, 0]);
  [-0.22, 0.22].forEach(z => put(t, cyl(0.022, 0.02, 12), mat('#2c3336'), [0.22, 0.022, z], [Math.PI / 2, 0, Math.PI / 2]));
  shadow(t, 0.7, 0.6, [0, 0.006, 0], 0.5);
  shadow(g, 0.5, 0.45, [0, 0.006, -0.82], 0.45);
  return g;
}
/* subtle honeycomb floor pattern (brand motif) */
function buildHoneycomb() {
  const g = new THREE.Group(), R = 0.32, geo = new THREE.RingGeometry(R - 0.012, R, 6, 1);
  const m = new THREE.MeshBasicMaterial({ color: '#7fe0d4', transparent: true, opacity: 0.28, depthWrite: false });
  const w = Math.sqrt(3) * R;
  for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) {
    const x = w * (q + r / 2), z = 1.5 * R * r, d = Math.hypot(x, z);
    if (d > 2.6) continue;
    const mesh = put(g, geo, d < 0.5 ? new THREE.MeshBasicMaterial({ color: '#7fe0d4', transparent: true, opacity: 0.6, depthWrite: false }) : m, [x, 0, z], [-Math.PI / 2, 0, Math.PI / 6]);
    mesh.material.opacity = d < 0.5 ? 0.6 : 0.34 * (1 - d / 2.8) + 0.06;
    if (d >= 0.5) mesh.material = mesh.material.clone();
  }
  return g;
}
AFRAME.registerComponent('model', {
  schema: { type: 'string' },
  init() {
    const b = { honeycomb: buildHoneycomb, ward: buildWard, train: buildTrainSet, pump: () => buildPump(true) }[this.data];
    if (b) this.el.setObject3D('model', b());
  }
});
AFRAME.registerComponent('rmesh', { // rounded box that stays raycastable (used for the grabbable cassette)
  schema: { w: {default: 0.1}, h: {default: 0.1}, d: {default: 0.1}, r: {default: 0.01}, color: {default: '#2f7fd0'} },
  init() { const d = this.data; this.el.setObject3D('mesh', new THREE.Mesh(rboxGeo(d.w, d.h, d.d, d.r), mat(d.color, { roughness: 0.35 }))); }
});
