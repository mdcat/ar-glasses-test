/* ---------- free-play table: 3x3x3 cube + two-hand accordion ---------- */
(function () {
  const pulse = (cursorEl, s, ms) => { try { const c = cursorEl.components['tracked-controls'].controller; const a = (c.gamepad || c).hapticActuators[0]; a.pulse(s, ms); } catch (e) {} };
  const lookCtl = () => document.querySelector('#cam').components['look-controls'];
  const holdLook = (cursorEl, on) => { const lc = lookCtl(); if (lc && cursorEl === cursorEl.sceneEl) { lc.data.enabled = !on; if (!on) lc.mouseDown = false; } };
  const rayOf = cursorEl => { const rc = cursorEl.components.raycaster; if (!rc) return null; if (rc.updateOriginDirection) rc.updateOriginDirection(); return rc.raycaster.ray; };
  const trainRoot = () => document.querySelector('#s-train').object3D;

  /* 3x3x3 cube. Drag across a face (laser trigger or mouse) to turn that layer.
     Left grip picks the whole cube up; it then follows the left controller. */
  const SP = 0.036, COLORS = { px: '#d8312b', nx: '#ff8a1f', py: '#ffffff', ny: '#ffd21f', pz: '#2fae4a', nz: '#2f6fe0' };
  AFRAME.registerComponent('twistycube', {
    init() {
      this.build();
      this.home = this.el.object3D.position.clone();
      this.el.addEventListener('mousedown', e => this.down(e));
      const hl = document.querySelector('#handL');
      hl.addEventListener('gripdown', () => this.grab(hl));
      hl.addEventListener('gripup', () => this.drop(hl));
    },
    build() {
      if (this.group) this.el.removeObject3D('mesh');
      this.group = new THREE.Group(); this.busy = false;
      const body = mat('#16161a', { roughness: 0.5 }), geo = rboxGeo(SP * 0.98, SP * 0.98, SP * 0.98, 0.004), sg = rboxGeo(SP * 0.8, SP * 0.8, 0.002, 0.0009);
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
        const c = new THREE.Mesh(geo, body); c.position.set(x * SP, y * SP, z * SP); c.userData.cubie = true;
        const st = (key, p, r) => { const m = new THREE.Mesh(sg, mat(COLORS[key], { roughness: 0.35 })); m.position.set(p[0], p[1], p[2]); m.rotation.set(r[0], r[1], r[2]); c.add(m); };
        const o = SP * 0.495;
        if (x === 1) st('px', [o, 0, 0], [0, Math.PI / 2, 0]); if (x === -1) st('nx', [-o, 0, 0], [0, -Math.PI / 2, 0]);
        if (y === 1) st('py', [0, o, 0], [-Math.PI / 2, 0, 0]); if (y === -1) st('ny', [0, -o, 0], [Math.PI / 2, 0, 0]);
        if (z === 1) st('pz', [0, 0, o], [0, 0, 0]); if (z === -1) st('nz', [0, 0, -o], [0, Math.PI, 0]);
        this.group.add(c);
      }
      this.el.setObject3D('mesh', this.group);
      setTimeout(() => document.querySelectorAll('[raycaster]').forEach(r => r.components.raycaster && r.components.raycaster.refreshObjects()), 0);
    },
    down(e) {
      const d = e.detail; if (!d || !d.cursorEl || !d.intersection || this.busy || this.drag) return;
      // in VR: turn faces only while the cube is held in the left hand, using the right controller
      if (this.el.sceneEl.is('vr-mode') && !(this.held && d.cursorEl.id === 'handR')) return;
      const it = d.intersection; let obj = it.object; while (obj && !obj.userData.cubie) obj = obj.parent; if (!obj) return;
      const n = it.face.normal.clone().transformDirection(it.object.matrixWorld).normalize();
      this.drag = { cursor: d.cursorEl, cubie: obj, n, p0: it.point.clone(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, it.point) };
      holdLook(d.cursorEl, true);
      this.onUp = () => this.up(); d.cursorEl.addEventListener('mouseup', this.onUp);
    },
    up() {
      const g = this.drag; this.drag = null; if (!g) return;
      g.cursor.removeEventListener('mouseup', this.onUp); holdLook(g.cursor, false);
      const ray = rayOf(g.cursor), p1 = new THREE.Vector3(); if (!ray || !ray.intersectPlane(g.plane, p1)) return;
      const delta = p1.sub(g.p0); if (delta.length() < 0.012) return;
      const inv = this.group.getWorldQuaternion(new THREE.Quaternion()).invert();
      const n = g.n.clone().applyQuaternion(inv), dv = delta.applyQuaternion(inv);
      const axisOf = v => { const a = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)]; const i = a.indexOf(Math.max(...a)); const u = new THREE.Vector3(); u.setComponent(i, Math.sign(v.getComponent(i))); return u; };
      const nA = axisOf(n); dv.addScaledVector(nA, -dv.dot(nA)); const dA = axisOf(dv);
      const rot = new THREE.Vector3().crossVectors(nA, dA); // +90deg about n x d moves the face toward the drag
      const idx = Math.abs(rot.x) ? 0 : Math.abs(rot.y) ? 1 : 2;
      const layer = Math.round(g.cubie.position.getComponent(idx) / SP);
      this.turn(rot, idx, layer, 200); pulse(g.cursor, 0.35, 40);
    },
    turn(axis, idx, layer, ms) {
      this.busy = true;
      const pivot = new THREE.Object3D(); this.group.add(pivot);
      this.group.children.filter(c => c.userData.cubie && Math.round(c.position.getComponent(idx) / SP) === layer).forEach(c => pivot.attach(c));
      const t0 = performance.now(), q = new THREE.Quaternion();
      const finish = () => {
        [...pivot.children].forEach(c => {
          this.group.attach(c);
          c.position.set(Math.round(c.position.x / SP) * SP, Math.round(c.position.y / SP) * SP, Math.round(c.position.z / SP) * SP);
          const m = new THREE.Matrix4().makeRotationFromQuaternion(c.quaternion), e = m.elements;
          for (let i = 0; i < 16; i++) e[i] = Math.round(e[i]);
          c.quaternion.setFromRotationMatrix(m);
        });
        this.group.remove(pivot); this.busy = false;
      };
      if (!ms) { pivot.quaternion.setFromAxisAngle(axis, Math.PI / 2); pivot.updateMatrixWorld(true); finish(); return; }
      this.anim = { pivot, axis, t0, ms, q, finish }; // advanced in tick(): window rAF does not run inside an XR session
    },
    tick() {
      const a = this.anim; if (!a) return;
      const k = Math.min(1, (performance.now() - a.t0) / a.ms), e = 1 - (1 - k) * (1 - k);
      a.pivot.quaternion.copy(a.q.setFromAxisAngle(a.axis, e * Math.PI / 2));
      if (k >= 1) { this.anim = null; a.pivot.updateMatrixWorld(true); a.finish(); }
    },
    scramble() {
      if (this.busy) return;
      const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
      for (let i = 0; i < 18; i++) { const idx = Math.floor(Math.random() * 3), ax = axes[idx].clone().multiplyScalar(Math.random() < 0.5 ? 1 : -1); this.turn(ax, idx, Math.floor(Math.random() * 3) - 1, 0); }
    },
    solve() { if (!this.busy) this.build(); },
    grab(hand) {
      if (this.held || !this.el.object3D.visible || !document.querySelector('#s-train').object3D.visible) return;
      const hp = new THREE.Vector3(), cp = new THREE.Vector3(); hand.object3D.getWorldPosition(hp); this.el.object3D.getWorldPosition(cp);
      const rc = hand.components.raycaster, aimed = rc && rc.intersectedEls.includes(this.el);
      if (!aimed && hp.distanceTo(cp) > 0.25) return;
      hand.object3D.attach(this.el.object3D); this.held = hand;
      if (aimed) this.el.object3D.position.set(0, -0.02, -0.12); // aimed from afar: pull it into the hand
      pulse(hand, 0.5, 60);
    },
    drop(hand) { if (this.held !== hand) return; trainRoot().attach(this.el.object3D); this.held = null; },
    reset() {
      if (this.held) this.drop(this.held);
      this.el.object3D.position.copy(this.home); this.el.object3D.rotation.set(0, 0.6, 0); if (this.el.components.fall) this.el.components.fall.v = 0;
    }
  });

  /* Accordion between two handles. Grab each handle with a laser (trigger) or the mouse and pull, push or tilt. */
  AFRAME.registerComponent('handlegrab', {
    init() {
      this.cur = null; this.v = new THREE.Vector3(); this.home = this.el.object3D.position.clone();
      this.el.addEventListener('mousedown', e => {
        const d = e.detail; if (this.cur || !d || !d.cursorEl) return;
        this.cur = d.cursorEl; this.dist = (d.intersection && d.intersection.distance) || 0.6;
        holdLook(this.cur, true); pulse(this.cur, 0.4, 40);
        this.onUp = () => { this.cur.removeEventListener('mouseup', this.onUp); holdLook(this.cur, false); this.cur = null; };
        this.cur.addEventListener('mouseup', this.onUp);
      });
    },
    tick() {
      if (!this.cur) return;
      const ray = rayOf(this.cur); if (!ray) return;
      this.v.copy(ray.direction).multiplyScalar(this.dist).add(ray.origin);
      this.el.object3D.parent.worldToLocal(this.v); this.el.object3D.position.copy(this.v);
    }
  });
  AFRAME.registerComponent('accordion', {
    schema: { a: { type: 'selector' }, b: { type: 'selector' }, n: { default: 12 } },
    init() {
      this.group = new THREE.Group(); this.el.setObject3D('mesh', this.group);
      this.P = 0.05; // panel width
      const geo = new THREE.BoxGeometry(this.P, 0.075, 0.003);
      const cols = ['#ff5a5f', '#ff9f43', '#ffd93d', '#6bcb77', '#4d96ff', '#9b5de5'];
      this.panels = [];
      for (let i = 0; i < this.data.n; i++) { const m = new THREE.Mesh(geo, mat(cols[i % cols.length], { roughness: 0.6, side: THREE.DoubleSide })); this.group.add(m); this.panels.push(m); }
      this.A = new THREE.Vector3(); this.B = new THREE.Vector3(); this.x = new THREE.Vector3(); this.y = new THREE.Vector3(); this.z = new THREE.Vector3(); this.m = new THREE.Matrix4();
    },
    tick() {
      const a = this.data.a.object3D, b = this.data.b.object3D, max = this.P * this.data.n * 0.97, min = 0.03;
      this.A.copy(a.position); this.B.copy(b.position);
      let L = this.A.distanceTo(this.B);
      if (L > max || L < min) { // keep the moving handle within the accordion's reach
        const aHeld = a.el.components.handlegrab.cur, bHeld = b.el.components.handlegrab.cur, moving = (aHeld && !bHeld) || (!aHeld && !bHeld) ? b : a, fixed = moving === b ? this.A : this.B, mv = moving === b ? this.B : this.A;
        const dir = mv.clone().sub(fixed); if (dir.lengthSq() < 1e-8) dir.set(1, 0, 0);
        mv.copy(fixed).add(dir.normalize().multiplyScalar(L > max ? max : min)); moving.position.copy(mv); L = this.A.distanceTo(this.B);
      }
      this.x.copy(this.B).sub(this.A).normalize();
      this.y.set(0, 1, 0); if (Math.abs(this.x.dot(this.y)) > 0.95) this.y.set(0, 0, 1);
      this.z.crossVectors(this.x, this.y).normalize(); this.y.crossVectors(this.z, this.x).normalize();
      this.group.position.copy(this.A); this.group.quaternion.setFromRotationMatrix(this.m.makeBasis(this.x, this.y, this.z));
      const s = L / this.data.n, th = Math.acos(Math.min(1, s / this.P));
      this.panels.forEach((p, i) => { p.position.set(s * (i + 0.5), 0, 0); p.rotation.set(0, (i % 2 ? 1 : -1) * th, 0); });
      // orient handles along the accordion
      a.quaternion.copy(this.group.quaternion); b.quaternion.copy(this.group.quaternion);
    },
    reset() { [this.data.a, this.data.b].forEach(h => h.object3D.position.copy(h.components.handlegrab.home)); }
  });

  /* simple gravity: released objects fall onto the table top or the floor, then settle upright */
  const TABLE = { x: 0, z: 1.25, r: 0.6, top: 0.795 };
  AFRAME.registerComponent('fall', {
    schema: { half: { default: 0.05 } },
    init() { this.v = 0; this.q = new THREE.Quaternion(); },
    held() {
      const o = this.el.object3D;
      if (o.parent !== trainRoot()) return true;                     // in a hand
      const hg = this.el.components.handlegrab; return !!(hg && hg.cur); // dragged by a laser or mouse
    },
    tick(t, dt) {
      if (!dt || this.held()) { this.v = 0; return; }
      const o = this.el.object3D, p = o.position;
      const onTable = Math.hypot(p.x - TABLE.x, p.z - TABLE.z) < TABLE.r;
      const rest = (onTable && p.y >= TABLE.top - 0.02 ? TABLE.top : 0) + this.data.half;
      if (p.y > rest + 0.0005) {
        this.v += 9.8 * Math.min(dt, 50) / 1000; p.y = Math.max(rest, p.y - this.v * Math.min(dt, 50) / 1000);
        if (p.y === rest) { this.v = 0; this.settle(); }
      } else if (p.y < rest) { p.y = rest; this.v = 0; }
    },
    settle() { // lay the object flat: align its most-upward local axis with world up, keep heading
      const o = this.el.object3D; if (this.el.components.handlegrab) return;
      const up = new THREE.Vector3(0, 1, 0), best = { d: -2, v: null };
      [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach(a => {
        const v = new THREE.Vector3(...a).applyQuaternion(o.quaternion); const d = v.dot(up); if (d > best.d) best.d = d, best.v = v;
      });
      o.quaternion.premultiply(this.q.setFromUnitVectors(best.v.normalize(), up));
    }
  });

  window.Play = {
    reset() { const c = document.querySelector('#pcube').components.twistycube; c.reset(); c.solve(); document.querySelector('#acc').components.accordion.reset(); },
    scramble() { document.querySelector('#pcube').components.twistycube.scramble(); },
    release() { const c = document.querySelector('#pcube').components.twistycube; if (c && c.held) c.drop(c.held); }
  };
})();
