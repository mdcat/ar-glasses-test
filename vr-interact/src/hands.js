// Controller-driven hand poses (no hand tracking).
// The rigged hand mesh comes from the WebXR input-profiles "generic-hand" asset (MIT).
// Its bones are stored flat (all in armature space), so we do our own forward kinematics:
// each finger is a chain of joints, and each pose is a set of curl values per joint.
import * as THREE from 'three';

const FINGERS = {
  thumb: ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
  index: ['index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip'],
  middle: ['middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip'],
  ring: ['ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip'],
  pinky: ['pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'],
};
// max bend (radians) at MCP, PIP, DIP for long fingers
const MAXF = [1.45, 1.75, 1.15];
// thumb: [opposition (swing across palm), MCP bend, IP bend]
const MAXT = [0.9, 0.85, 1.1];

// A pose = { t:[opp, mcp, ip], i:[mcp,pip,dip], m:[...], r:[...], p:[...] } values 0..1
export const POSES = {
  relaxed: { t: [0.25, 0.15, 0.15], i: [0.15, 0.2, 0.15], m: [0.2, 0.28, 0.18], r: [0.24, 0.32, 0.2], p: [0.28, 0.36, 0.22] },
  fist:    { t: [0.75, 0.55, 0.55], i: [0.95, 1, 0.8], m: [0.95, 1, 0.8], r: [0.95, 1, 0.8], p: [0.95, 1, 0.8] },
  // holding a controller-sized handle (used as the "grip" target when nothing is held)
  grip:    { t: [0.62, 0.35, 0.3], i: [0.62, 0.72, 0.5], m: [0.72, 0.8, 0.55], r: [0.76, 0.82, 0.55], p: [0.8, 0.84, 0.55] },
  point:   { t: [0.7, 0.5, 0.45], i: [0.0, 0.03, 0.02], m: [0.95, 1, 0.8], r: [0.95, 1, 0.8], p: [0.95, 1, 0.8] },
  thumbUp: { t: [0.05, 0.0, 0.0], i: [0.95, 1, 0.8], m: [0.95, 1, 0.8], r: [0.95, 1, 0.8], p: [0.95, 1, 0.8] },
  // per-object grab poses
  pinch:   { t: [0.62, 0.35, 0.25], i: [0.48, 0.55, 0.35], m: [0.62, 0.75, 0.5], r: [0.8, 0.9, 0.6], p: [0.9, 0.95, 0.65] },
  syringe: { t: [0.15, 0.05, 0.05], i: [0.45, 0.85, 0.55], m: [0.5, 0.9, 0.55], r: [0.8, 0.95, 0.65], p: [0.85, 0.95, 0.65] },
  collar:  { t: [0.58, 0.3, 0.3], i: [0.5, 0.6, 0.4], m: [0.55, 0.65, 0.45], r: [0.85, 0.95, 0.65], p: [0.9, 0.95, 0.7] },
  stabilize: { t: [0.55, 0.25, 0.2], i: [0.35, 0.4, 0.25], m: [0.5, 0.55, 0.35], r: [0.6, 0.7, 0.45], p: [0.7, 0.75, 0.5] },
  press:   { t: [0.7, 0.5, 0.45], i: [0.05, 0.1, 0.05], m: [0.95, 1, 0.8], r: [0.95, 1, 0.8], p: [0.95, 1, 0.8] },
};

const KEYS = ['t', 'i', 'm', 'r', 'p'];
export function clonePose(p) { const o = {}; for (const k of KEYS) o[k] = p[k].slice(); return o; }
export function lerpPose(out, a, b, t) { for (const k of KEYS) for (let j = 0; j < 3; j++) out[k][j] = a[k][j] + (b[k][j] - a[k][j]) * t; return out; }
function mixInto(out, b, t) { return lerpPose(out, out, b, t); }

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _axis = new THREE.Vector3();

export class Hand {
  constructor(gltfScene, handedness, material) {
    this.handedness = handedness;
    this.root = new THREE.Group();           // goes into the grip space (or wherever the hand should be)
    this.root.name = 'hand-' + handedness;
    this.model = gltfScene;
    this.root.add(this.model);
    this.bones = {};
    this.mesh = null;
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isSkinnedMesh) { this.mesh = o; o.material = material; o.frustumCulled = false; o.castShadow = false; }
    });
    this.rest = {};
    for (const [n, b] of Object.entries(this.bones)) this.rest[n] = { p: b.position.clone(), q: b.quaternion.clone() };
    // model -> grip mapping. wrist frame: -Z towards fingers, +Y back of hand.
    // grip frame (WebXR): -Z along the fist axis toward the thumb, +X away from the palm (right hand).
    const R = new THREE.Matrix4();
    const s = handedness === 'right' ? 1 : -1;
    R.makeBasis(new THREE.Vector3(0, 0, s), new THREE.Vector3(s, 0, 0), new THREE.Vector3(0, 1, 0));
    const wq = new THREE.Quaternion().setFromRotationMatrix(R);
    const wrestM = new THREE.Matrix4().compose(this.rest.wrist.p, this.rest.wrist.q, new THREE.Vector3(1, 1, 1));
    this.wristInGrip = new THREE.Matrix4().compose(new THREE.Vector3(0.034 * s, 0.072, 0.012), wq, new THREE.Vector3(1, 1, 1));
    const m = this.wristInGrip.clone().multiply(wrestM.invert());
    m.decompose(this.model.position, this.model.quaternion, this.model.scale);
    this.cur = clonePose(POSES.relaxed);
    this.target = clonePose(POSES.relaxed);
    this.applyPose(this.cur);
  }

  // Forward kinematics in armature space
  applyPose(pose) {
    const s = this.handedness === 'right' ? 1 : -1;
    for (const [fk, names] of Object.entries(FINGERS)) {
      const key = fk[0] === 't' ? 't' : fk === 'index' ? 'i' : fk === 'middle' ? 'm' : fk === 'ring' ? 'r' : 'p';
      const vals = pose[key];
      const pos = names.map((n) => this.rest[n].p.clone());
      const quat = names.map((n) => this.rest[n].q.clone());
      const bend = (from, angle, axisLocal) => {
        if (Math.abs(angle) < 1e-4) return;
        _axis.copy(axisLocal).applyQuaternion(quat[from]).normalize();
        _q.setFromAxisAngle(_axis, angle);
        const pivot = pos[from].clone();
        for (let j = from; j < names.length; j++) {
          if (j > from) pos[j].sub(pivot).applyQuaternion(_q).add(pivot);
          quat[j].premultiply(_q);
        }
      };
      const X = new THREE.Vector3(1, 0, 0);
      if (key === 't') {
        // opposition: swing the thumb metacarpal across the palm
        bend(0, -vals[0] * MAXT[0] * s, new THREE.Vector3(0, 1, 0.35).normalize());
        bend(0, -vals[0] * 0.35, X);
        bend(1, -vals[1] * MAXT[1], X);
        bend(2, -vals[2] * MAXT[2], X);
      } else {
        bend(1, -vals[0] * MAXF[0], X);
        bend(2, -vals[1] * MAXF[1], X);
        bend(3, -vals[2] * MAXF[2], X);
      }
      names.forEach((n, j) => { this.bones[n].position.copy(pos[j]); this.bones[n].quaternion.copy(quat[j]); });
    }
  }

  // input: { trigger, grip, triggerTouched, thumbTouched } ; holdPose overrides
  update(dt, input, holdPose) {
    const T = this.target;
    if (holdPose) {
      lerpPose(T, POSES[holdPose] || holdPose, POSES[holdPose] || holdPose, 0);
      if (holdPose === 'syringe') { // thumb pushes the plunger with the trigger
        const tv = input.trigger;
        T.t[0] = 0.15 + tv * 0.25; T.t[1] = 0.05 + tv * 0.3; T.t[2] = 0.05 + tv * 0.2;
      }
    } else {
      // base: relaxed -> grip by squeeze value
      lerpPose(T, POSES.relaxed, POSES.grip, input.grip);
      mixInto(T, POSES.fist, Math.max(0, input.grip - 0.85) * 4); // full squeeze = fist
      // index follows the trigger; when the finger is off the trigger it extends (point)
      const idxCurl = input.triggerTouched ? 0.35 + 0.65 * input.trigger : 0.0;
      const ip = POSES.fist.i;
      for (let j = 0; j < 3; j++) T.i[j] = ip[j] * idxCurl;
      // thumb lifts when it is off the buttons/thumbrest
      if (!input.thumbTouched) { T.t[0] = 0.08; T.t[1] = 0.0; T.t[2] = 0.02; }
    }
    const k = 1 - Math.exp(-dt * 22);
    mixInto(this.cur, T, k);
    this.applyPose(this.cur);
  }

  // index fingertip position in world space (for poke)
  tipWorld(out = new THREE.Vector3()) {
    const b = this.bones['index-finger-tip'];
    return b.getWorldPosition(out);
  }
}

export function makeGloveMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xeef1f4, roughness: 0.42, metalness: 0, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xdfe8f0),
    clearcoat: 0.25, clearcoatRoughness: 0.4,
  });
}
