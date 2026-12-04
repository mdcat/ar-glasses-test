// HIVELAB · VR interaction type samples (WebXR, three.js)
// Types implemented: T02 device-screen option select (+T03 finger poke), T08 snap-attach, T09 twist-lock,
// T11 two-hand stabilise + insert, T14 analog trigger = injected volume.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Hand, POSES, makeGloveMaterial } from './hands.js';
import { Panel, rr, brandGrad, wrapText, makeRay, BRAND, FONT } from './ui.js';
import * as MD from './models.js';

const VERSION = 'v0.8';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;

// ---------------- renderer / scene ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdfe3e8);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.6;
scene.add(new THREE.HemisphereLight(0xffffff, 0x7d8896, 0.55));
const key = new THREE.DirectionalLight(0xfff8f0, 1.6); key.position.set(0.6, 3, 0.4); scene.add(key);

// world = cath-lab test scene ('조작테스트 연계 1'), lobby = test-select menu
const world = new THREE.Group(); scene.add(world);
const lobby = new THREE.Group(); scene.add(lobby);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.02, 50);
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
const DESK_CAM = { pos: V3(0.08, 1.6, 0.38), yaw: 0, pitch: -0.42 };
camera.position.copy(DESK_CAM.pos);

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------------- audio + haptics ----------------
let actx = null;
function audio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (actx?.state === 'suspended') actx.resume(); return actx; }
function tone(freq, dur = 0.08, type = 'sine', vol = 0.15, delay = 0) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = freq;
  const t = a.currentTime + delay; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
const SFX = {
  click: () => tone(1400, 0.05, 'square', 0.06),
  snap: () => { tone(900, 0.05, 'square', 0.1); tone(1500, 0.07, 'square', 0.08, 0.05); },
  ok: () => { tone(660, 0.12); tone(880, 0.12, 'sine', 0.15, 0.1); tone(1320, 0.22, 'sine', 0.15, 0.2); },
  warn: () => { tone(220, 0.18, 'sawtooth', 0.08); },
  tick: () => tone(2200, 0.02, 'square', 0.03),
};
function haptic(hs, v = 0.5, ms = 40) { try { hs.source?.gamepad?.hapticActuators?.[0]?.pulse(v, ms); } catch (e) { } }

// ---------------- panels ----------------
const P = {
  steps: new Panel(0.92, 0.56, 1000),
  imaging: new Panel(0.6, 0.42, 1000),
  vitals: new Panel(0.6, 0.42, 1000),
  console: new Panel(0.3, 0.2, 2200),
  menu: new Panel(0.44, 0.44, 2000, { transparent: true }),
  lobby: new Panel(1.3, 1.05, 1000, { transparent: true }),
  sys: new Panel(0.3, 0.3, 1600, { transparent: true }),
};
const uiPanels = [P.console, P.menu, P.lobby, P.sys];
const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
const activePanels = () => uiPanels.filter((p) => shown(p.mesh));

// ---------------- world ----------------
const room = MD.buildRoom(world);
const table = MD.buildTable(world);
const boom = MD.buildMonitorBoom(world, P);
const surgLight = MD.buildSurgicalLight(world);
const tray = MD.buildTray(world);
const cons = MD.buildConsole(world, P.console);
const pump = MD.buildPump(world);
// menu panel floating to the left-front
P.menu.mesh.position.set(0.92, 1.42, -0.02); P.menu.mesh.rotation.set(-0.1, -1.1, 0, 'YXZ'); world.add(P.menu.mesh);
// system menu (메인으로 · 새로고침 · VR 나가기) floating to the left-front, opposite the task menu
P.sys.mesh.position.set(-0.78, 1.5, -0.2); P.sys.mesh.rotation.set(-0.08, 1.05, 0, 'YXZ'); world.add(P.sys.mesh);

// access site + sheath
const S = V3(0.22, 0, -0.515); S.y = MD.drapeY(S.x, S.z) + 0.001;
const D_IN = V3(-1, -0.28, -0.04).normalize(); // into the body
const sheath = MD.buildSheath();
sheath.position.copy(S); sheath.lookAt(S.clone().sub(D_IN)); // +Z points out of the body (lookAt aims +Z)
world.add(sheath);
const OUT = D_IN.clone().negate();
const A = S.clone().addScaledVector(OUT, 0.072); // valve exit

// catheter
const yhub = MD.buildYHub(); world.add(yhub);
const H0 = V3(0.8, 0, -0.5); H0.y = MD.drapeY(H0.x, H0.z) + 0.009;
const H1 = V3(0.6, 0, -0.47); H1.y = MD.drapeY(H1.x, H1.z) + 0.009;
yhub.rotation.set(-1.0, 0, 0);
const catheterMesh = MD.tubeFrom([A, A.clone().addScaledVector(OUT, 0.1), H0], 0.0026, MD.M.catheter, 80); world.add(catheterMesh);
const STRAIGHT = 0.26;
function catheterPoints(p) {
  const hp = H0.clone().lerp(H1, p);
  yhub.position.copy(hp);
  const end = hp.clone().add(V3(-0.05, 0, 0));
  const s1 = A.clone().addScaledVector(OUT, STRAIGHT * 0.5);
  const s2 = A.clone().addScaledVector(OUT, STRAIGHT);
  const mid = s2.clone().lerp(end, 0.5); mid.y = Math.max(MD.drapeY(mid.x, mid.z) + 0.01, mid.y - 0.06);
  const pts = [A.clone(), s1, s2, s2.clone().addScaledVector(OUT, 0.05).add(V3(0, -0.01, 0)), mid, end.clone().add(V3(-0.03, 0.004, 0)), end];
  return pts;
}

// connector + line from pump
const connector = MD.buildConnector(); world.add(connector);
const CONN_HOME = { pos: V3(0.43, tray.userData.top + 0.006, -0.1), rot: new THREE.Euler(0, 1.2, Math.PI / 2) };
const lineMesh = MD.tubeFrom([V3(0, 1, 0), V3(0, 1.1, 0), V3(0, 1.2, 0)], 0.0022, MD.M.clearTube, 48); world.add(lineMesh);
// syringe + inflation line to the Y-hub cap
const syringe = MD.buildSyringe(); world.add(syringe);
const SYR_HOME = { pos: V3(0.6, tray.userData.top + 0.012, -0.22), rot: new THREE.Euler(0, -0.4, 0).reorder('YXZ') };
const syrLine = MD.tubeFrom([V3(0, 1, 0), V3(0, 1.1, 0), V3(0, 1.2, 0)], 0.002, MD.M.clearTube, 40); world.add(syrLine);

// ghost target at the Y-hub port
const ghost = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0045, 12, 40), new THREE.MeshBasicMaterial({ color: 0xb845f8, transparent: true, opacity: 0.95, toneMapped: false, depthTest: false }));
world.add(ghost);
// stabilise hint ring at sheath hub
const hint = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0025, 10, 32), ghost.material.clone()); world.add(hint);
const hint2 = hint.clone(); hint2.material = ghost.material.clone(); world.add(hint2);

// ---------------- hands ----------------
const glove = makeGloveMaterial();
const hands = {};
function makeHS(h) {
  const proxyGrip = new THREE.Group(), proxyRay = new THREE.Group();
  scene.add(proxyGrip); scene.add(proxyRay);
  const ray = makeRay(); scene.add(ray);
  return { h, grip: proxyGrip, ray: proxyRay, proxyGrip, proxyRay, source: null, rayVis: ray,
    in: { trigger: 0, grip: 0, triggerTouched: true, thumbTouched: true }, prevTrig: 0, prevGrip: 0,
    holding: null, visual: null, latched: false, poke: { was: false, t: 0 }, hover: null };
}
hands.left = makeHS('left'); hands.right = makeHS('right');
const HS = () => [hands.left, hands.right];

// XR controllers
let touchSupported = false;
for (let i = 0; i < 2; i++) {
  const c = renderer.xr.getController(i), g = renderer.xr.getControllerGrip(i);
  rig.add(c); rig.add(g);
  c.addEventListener('connected', (e) => {
    const hs = hands[e.data.handedness]; if (!hs || e.data.hand) return;
    hs.source = e.data; hs.grip = g; hs.ray = c; hs.xr = true;
  });
  c.addEventListener('disconnected', (e) => {
    const hs = hands[e.data?.handedness]; if (!hs) return;
    hs.source = null; hs.grip = hs.proxyGrip; hs.ray = hs.proxyRay; hs.xr = false;
  });
}

// ---------------- grabbables ----------------
// kind 'free': object follows the hand.  kind 'fixed': object stays, the hand model is placed on it.
const grabbables = [];
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1);
const contactCache = {};
function contactPoint(hs, pose) {
  const k = hs.h + pose; if (contactCache[k]) return contactCache[k];
  const hv = hs.visual; const save = hv.cur;
  hv.applyPose(POSES[pose]); hv.root.updateMatrixWorld(true);
  const tip = (n) => hv.root.worldToLocal(hv.bones[n].getWorldPosition(new THREE.Vector3()));
  let c;
  if (pose === 'syringe') c = tip('index-finger-phalanx-intermediate').lerp(tip('middle-finger-phalanx-intermediate'), 0.5);
  else c = tip('thumb-tip').lerp(tip('index-finger-tip'), 0.5);
  hv.applyPose(save);
  return (contactCache[k] = c);
}
// orientation for a hand contact frame: rod axis (grip Z) along `axis`, knuckles (-Y) toward `down`
function gripFrame(axis, down, pos) {
  const z = axis.clone().normalize();
  const y = down.clone().negate(); y.addScaledVector(z, -y.dot(z)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(pos);
}

function addGrab(o) { const g = Object.assign(o, Object.assign({ radius: 0.07, enabled: () => true }, o)); grabbables.push(g); return g; }

// T11: sheath stabilise (fixed) + catheter push (fixed, slides along the axis)
const sim = { p: 0, stab: null, inj: 0, connected: false, collar: 0, locked: false, consoleMode: '대기', popup: false, warnT: 0, msg: '', speedWarn: 0 };
const hubPoint = S.clone().addScaledVector(OUT, 0.045);
const DOWN = V3(0, -1, 0);
const stabG = addGrab({ id: 'sheath', kind: 'fixed', pose: 'stabilize', radius: 0.08,
  point: () => hubPoint,
  frame: (hs) => gripFrame(hs.h === 'left' ? D_IN : OUT, DOWN.clone().add(V3(0, 0, -0.4)), hubPoint),
  enabled: () => task?.id === 'T11',
  onGrab: (hs) => { sim.stab = hs; SFX.click(); haptic(hs, 0.4, 30); },
  onRelease: (hs) => { if (sim.stab === hs) sim.stab = null; },
});
const cathG = addGrab({ id: 'catheter', kind: 'fixed', pose: 'pinch', radius: 0.07,
  g: 0.15,
  point: () => A.clone().addScaledVector(OUT, cathG.g),
  nearest: (pos) => { const t = clamp(pos.clone().sub(A).dot(OUT), 0.1, STRAIGHT - 0.02); return A.clone().addScaledVector(OUT, t); },
  frame: (hs) => gripFrame(hs.h === 'left' ? OUT : D_IN, DOWN.clone().add(V3(0, 0, -0.4)), A.clone().addScaledVector(OUT, cathG.g)),
  enabled: () => task?.id === 'T11' && sim.p < 1,
  onGrab: (hs) => { cathG.g = clamp(hs.grip.getWorldPosition(_p).sub(A).dot(OUT), 0.1, STRAIGHT - 0.02); cathG.lastT = cathG.g; SFX.click(); haptic(hs, 0.4, 30); },
  onHold: (hs, dt) => {
    const t = hs.grip.getWorldPosition(_p).sub(A).dot(OUT);
    const delta = t - cathG.lastT; cathG.lastT = t;
    if (Math.abs(delta) < 1e-5) return;
    if (!sim.stab) {
      if (delta < -0.003) { warn('시스가 고정되지 않았어요. 왼손 그립으로 시스 허브를 먼저 잡으세요.'); haptic(hs, 0.8, 60); }
      cathG.g = clamp(t, 0.1, STRAIGHT - 0.02); // hand slips along the catheter, nothing goes in
      return;
    }
    const speed = Math.abs(delta) / Math.max(dt, 1e-3);
    if (delta < 0 && speed > 0.6) { sim.speedWarn = 1.2; haptic(hs, 0.6, 30); }
    const before = sim.p;
    // the catheter only moves while the hand is within its stroke (10 cm from the hub .. end of the straight part)
    const tc = clamp(t, 0.1, STRAIGHT);
    const moved = tc - cathG.g;
    sim.p = clamp(sim.p - moved / 0.6, 0, 1); // 60 cm of travel in the vessel
    cathG.g = tc;
    if (t <= 0.1 && delta < 0) { msg('손이 시스 가까이 왔어요. 놓고 뒤쪽을 다시 잡아 이어서 밀어 넣으세요.'); haptic(hs, 0.2, 10); }
    if (Math.floor(before * 20) !== Math.floor(sim.p * 20)) { haptic(hs, 0.25, 15); SFX.tick(); }
  },
});

// T08 connector (free) and T09 collar (fixed, twist)
const connG = addGrab({ id: 'connector', kind: 'free', pose: 'pinch', radius: 0.07, obj: connector,
  hold: { p: V3(0, 0, 0.012), r: new THREE.Euler(Math.PI / 2, 0, 0) },
  point: () => connector.localToWorld(V3(0, 0, 0.012)),
  enabled: () => task?.id === 'T08' && !sim.connected,
  onGrab: (hs) => { SFX.click(); haptic(hs, 0.4, 30); },
  onHold: (hs) => {
    const tip = connector.localToWorld(V3(0, 0, -0.035));
    const port = portWorld(), u = portAxis();
    const dir = V3(0, 0, -1).applyQuaternion(connector.getWorldQuaternion(_q));
    const dist = tip.distanceTo(port), ang = dir.angleTo(u.clone().negate());
    ghost.material.color.set(dist < 0.07 ? (ang < 1.1 || !renderer.xr.isPresenting ? 0x2bd67b : 0xffb020) : 0xb845f8);
    if (dist < 0.04 && (ang < 1.1 || !renderer.xr.isPresenting)) { release(hs); connectNow(); SFX.snap(); haptic(hs, 1, 80); }
  },
  onRelease: () => { if (!sim.connected) homeConnector(); },
});
const collarG = addGrab({ id: 'collar', kind: 'fixed', pose: 'collar', radius: 0.07,
  point: () => connector.localToWorld(V3(0, 0, -0.005)),
  frame: () => { const u = portAxis(); const side = V3(1, 0, 0).applyAxisAngle(u, sim.collar); return gripFrame(side, u.clone().negate(), connector.localToWorld(V3(0, 0, -0.005))); },
  twistAxis: () => portAxis(),
  enabled: () => task?.id === 'T09' && sim.connected && !sim.locked,
  onGrab: (hs) => { collarG.q0 = hs.grip.getWorldQuaternion(new THREE.Quaternion()); collarG.a0 = sim.collar; SFX.click(); haptic(hs, 0.4, 30); },
  onHold: (hs) => {
    const q = hs.grip.getWorldQuaternion(new THREE.Quaternion()).multiply(collarG.q0.clone().invert());
    const u = portAxis(); const s = q.x * u.x + q.y * u.y + q.z * u.z; let ang = 2 * Math.atan2(s, q.w);
    if (ang > Math.PI) ang -= 2 * Math.PI; if (ang < -Math.PI) ang += 2 * Math.PI;
    const before = sim.collar;
    sim.collar = clamp(collarG.a0 + Math.abs(ang), 0, Math.PI / 2);
    if (Math.floor(before / 0.26) !== Math.floor(sim.collar / 0.26)) { SFX.tick(); haptic(hs, 0.3, 12); }
    if (sim.collar >= Math.PI / 2 - 0.12) { sim.collar = Math.PI / 2; sim.locked = true; release(hs); SFX.snap(); haptic(hs, 1, 90); }
  },
});

// T14 syringe (free, analog trigger)
const syrG = addGrab({ id: 'syringe', kind: 'free', pose: 'syringe', radius: 0.08, obj: syringe,
  hold: { p: V3(0, 0, 0.05), r: new THREE.Euler(-Math.PI / 2, 0, 0) },
  point: () => syringe.localToWorld(V3(0, 0, 0.03)),
  enabled: () => task?.id === 'T14',
  onGrab: (hs) => { SFX.click(); haptic(hs, 0.4, 30); },
  onHold: (hs, dt) => {
    const before = sim.inj;
    sim.inj += (hs.in.trigger - sim.inj) * (1 - Math.exp(-dt * 6));
    if (Math.floor(before * 10) !== Math.floor(sim.inj * 10)) { SFX.tick(); haptic(hs, 0.15 + sim.inj * 0.5, 12); }
    if (sim.inj > 0.9) haptic(hs, 0.9, 20);
  },
  onRelease: () => { homeSyringe(); },
});

function portWorld() { return yhub.localToWorld(yhub.userData.portLocal.clone()); }
function portAxis() { return V3(0, 0, 1).applyQuaternion(yhub.getWorldQuaternion(new THREE.Quaternion())).normalize(); }
function connectNow() {
  sim.connected = true; const u = portAxis();
  connector.position.copy(portWorld()).addScaledVector(u, 0.033);
  connector.quaternion.setFromUnitVectors(V3(0, 0, 1), u);
}
function homeConnector() { connector.position.copy(CONN_HOME.pos); connector.rotation.copy(CONN_HOME.rot); }
function homeSyringe() { syringe.position.copy(SYR_HOME.pos); syringe.rotation.copy(SYR_HOME.rot); }

function warn(t) { if (sim.warnT <= 0) SFX.warn(); sim.msg = t; sim.warnT = 2.2; }
function msg(t) { if (sim.warnT <= 0) { sim.msg = t; sim.warnT = 1.5; } }

// ---------------- tasks ----------------
const TASKS = [
  { id: 'T11', name: '한 손 고정 + 한 손 삽입', short: '카테터 삽입',
    how: '① 왼손 그립으로 시스 허브를 잡아 고정\n② 오른손 그립으로 카테터를 잡고 시스 쪽으로 밀기\n③ 손이 시스에 닿으면 놓고 뒤를 다시 잡아 반복 (100%까지)',
    setup: () => { sim.p = 0; sim.connected = false; sim.locked = false; sim.collar = 0; sim.inj = 0; },
    done: () => sim.p >= 1 },
  { id: 'T08', name: '지정 위치 장착 (스냅)', short: '라인 연결',
    how: '① 트레이 위 심정지액 라인 커넥터를 그립으로 잡기\n② 보라색 링이 빛나는 Y-커넥터 포트에 끝을 맞춰 꽂기\n   (가까워지면 링이 초록색으로 바뀌고 딸깍 맞물림)',
    setup: () => { sim.p = 1; sim.connected = false; sim.locked = false; sim.collar = 0; sim.inj = 0; },
    done: () => sim.connected },
  { id: 'T09', name: '비틀어 체결·잠금', short: '잠금 링 돌리기',
    how: '① 꽂힌 커넥터의 잠금 링을 그립으로 잡기\n② 손목을 90° 비틀어 잠그기 (주황 표시가 초록으로)\n   PC: Q / E 키로 비틀기',
    setup: () => { sim.p = 1; sim.connected = true; sim.locked = false; sim.collar = 0; sim.inj = 0; },
    done: () => sim.locked },
  { id: 'T14', name: '누름 정도 = 주입량', short: '풍선 팽창',
    how: '① 트레이의 인플레이션 시린지를 그립으로 잡기\n② 트리거를 누르는 깊이만큼 플런저가 들어가 풍선이 커짐\n③ 6~8 mL에서 2초 유지 (9 mL 넘으면 과팽창 경고)',
    setup: () => { sim.p = 1; sim.connected = true; sim.locked = true; sim.collar = Math.PI / 2; sim.inj = 0; sim.hold = 0; },
    done: () => sim.hold >= 2 },
  { id: 'T02', name: '기기 화면 옵션 조작', short: '콘솔 모드 선택',
    how: '① 왼쪽 콘솔 화면을 레이저로 가리키고 트리거 (또는 검지로 직접 터치)\n② 나타난 모드 목록에서 \'압력 모니터링\' 선택',
    setup: () => { sim.consoleMode = '대기'; sim.popup = false; sim.p = 1; sim.connected = true; sim.locked = true; sim.collar = Math.PI / 2; },
    done: () => sim.consoleMode === '압력 모니터링' },
];
let task = null;
const doneSet = new Set();
function startTask(id) {
  for (const hs of HS()) if (hs.holding) release(hs, true);
  task = TASKS.find((t) => t.id === id); task.setup(); task.completed = false; sim.hold = 0; sim.warnT = 0;
  catheterPoints(sim.p); yhub.updateMatrixWorld(true);
  homeConnector(); homeSyringe(); if (sim.connected) connectNow();
  dirty.cath = true; drawMenu(); drawConsole();
}


// ---------------- grab / action cues (3D) ----------------
// Each active grab point gets a shaded 3D cue that acts out the motion: a bobbing arrow pointing down at the
// grip spot, a ring around it, and once held an animated arrow for the next motion (push, plug in, twist, press).
// A faint x-ray copy (depthTest off) keeps cues visible behind drapes and hands. Green when a hand is in reach.
const LABELS = { sheath: ['왼손으로 잡아 고정', '그대로 잡고 있기'], catheter: ['오른손으로 잡기', '시스 쪽으로 밀기'],
  connector: ['잡기', '포트에 꽂기'], collar: ['잡기', '손목 90° 비틀기'], syringe: ['잡기', '트리거 깊이로 주입'] };
function labelTex(text) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const c = cv.getContext('2d');
  c.font = `700 52px ${FONT}`; const w = Math.min(500, c.measureText(text).width + 60);
  rr(c, (512 - w) / 2, 8, w, 84, 42); c.fillStyle = brandGrad(c, (512 - w) / 2, 0, (512 + w) / 2, 0); c.fill();
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(text, 256, 68);
  c.beginPath(); c.moveTo(232, 100); c.lineTo(280, 100); c.lineTo(256, 150); c.closePath(); c.fillStyle = BRAND.purple; c.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const C_IDLE = 0xb845f8, C_HOT = 0x2bd67b, C_WAIT = 0x8a8a9a;
function cueMats() {
  return { solid: new THREE.MeshStandardMaterial({ color: C_IDLE, emissive: C_IDLE, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.15 }),
    xray: new THREE.MeshBasicMaterial({ color: C_IDLE, transparent: true, opacity: 0.28, depthTest: false, depthWrite: false, toneMapped: false }) };
}
function dual(parent, geo, mats) { const a = new THREE.Mesh(geo, mats.solid), b = new THREE.Mesh(geo, mats.xray); b.renderOrder = 998; parent.add(a); parent.add(b); return parent; }
function arrowGeo(len = 0.055) { // along +Y, tip at +Y end
  const shaft = new THREE.CylinderGeometry(0.0042, 0.0042, len - 0.022, 14); shaft.translate(0, (len - 0.022) / 2, 0);
  const head = new THREE.ConeGeometry(0.011, 0.022, 18); head.translate(0, len - 0.011, 0);
  return [shaft, head];
}
function makeArrow(mats, len) { const g = new THREE.Group(); for (const geo of arrowGeo(len)) dual(g, geo, mats); return g; }
function makeRing(mats, r = 0.03) { return dual(new THREE.Group(), new THREE.TorusGeometry(r, 0.0035, 12, 48), mats); }
function makeTwist(mats, r = 0.03) { // 3/4 circle around +Z with an arrow head at the end
  const g = new THREE.Group(); dual(g, new THREE.TorusGeometry(r, 0.0048, 10, 40, Math.PI * 1.5), mats);
  const head = new THREE.ConeGeometry(0.013, 0.026, 16); head.rotateZ(Math.PI); head.translate(r, 0, 0); // at angle 0, pointing -Y (clockwise travel)
  const hg = new THREE.Group(); dual(hg, head, mats); g.add(hg); return g;
}
const Y = V3(0, 1, 0), Zp = V3(0, 0, 1);
const cues = new Map();
function cueFor(g) {
  let m = cues.get(g); if (m) return m;
  const mats = cueMats(); const root = new THREE.Group(); world.add(root);
  const down = makeArrow(mats, 0.06); down.rotation.x = Math.PI; root.add(down); // points down at the grip
  const ring = makeRing(mats); root.add(ring);
  const act = g.id === 'collar' ? makeTwist(mats, 0.042) : makeArrow(mats, 0.07); world.add(act);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  label.renderOrder = 1000; label.scale.set(0.2, 0.0625, 1); world.add(label);
  m = { mats, root, down, ring, act, label, texIdle: labelTex(LABELS[g.id]?.[0] || '잡기'), texHeld: labelTex(LABELS[g.id]?.[1] || '잡기') };
  cues.set(g, m); return m;
}
const _qa = new THREE.Quaternion();
function updateMarkers(time) {
  const near = new Set(HS().map(hoverGrab).filter(Boolean));
  for (const g of grabbables) {
    const m = cueFor(g);
    const held = HS().some((h) => h.holding === g);
    const en = mode === 'test' && g.enabled();
    const showGrab = en && !held;
    // which follow-up motion to act out (shown while held, or for the twist as soon as it is the target)
    let act = null;
    if (en) {
      if (g.id === 'catheter' && (held || sim.stab)) act = { pos: A.clone().addScaledVector(OUT, 0.2), dir: D_IN, travel: 0.08 };
      else if (g.id === 'connector' && held) { const pw = portWorld(), cp = connector.getWorldPosition(new THREE.Vector3()); const d = pw.clone().sub(cp); const L = d.length(); if (L > 0.03) act = { pos: cp.clone().addScaledVector(d.normalize(), 0.03), dir: d, travel: Math.min(0.08, L - 0.05) }; }
      else if (g.id === 'collar') act = { twist: true };
      else if (g.id === 'syringe' && held) { const dir = V3(0, 0, -1).applyQuaternion(syringe.quaternion); act = { pos: syringe.localToWorld(V3(0, 0.03, syringe.userData.L / 2 + 0.05)), dir, travel: 0.03 }; }
    }
    m.root.visible = showGrab; m.act.visible = !!act; m.label.visible = en;
    if (!en) continue;
    const wait = g.id === 'catheter' && !sim.stab;
    const hot = near.has(g) && !held;
    const col = hot ? C_HOT : wait ? C_WAIT : C_IDLE;
    m.mats.solid.color.setHex(col); m.mats.solid.emissive.setHex(col); m.mats.xray.color.setHex(col);
    m.mats.solid.emissiveIntensity = 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(time * 6));
    const p = g.id === 'catheter' ? A.clone().addScaledVector(OUT, 0.16) : g.point();
    if (showGrab) {
      m.root.position.copy(p);
      m.down.position.set(0, 0.1 + 0.018 * Math.sin(time * 4), 0);
      // ring lies across the part's long axis so it reads as "grab here"
      const axis = g.id === 'sheath' || g.id === 'catheter' ? OUT : g.id === 'syringe' ? V3(0, 0, 1).applyQuaternion(syringe.quaternion) : V3(0, 0, 1).applyQuaternion(connector.quaternion);
      m.ring.quaternion.setFromUnitVectors(Zp, axis.clone().normalize());
      m.ring.scale.setScalar(hot ? 1.25 : 1 + 0.12 * Math.sin(time * 6));
    }
    if (act?.twist) {
      const axis = V3(0, 0, 1).applyQuaternion(connector.getWorldQuaternion(_qa)).normalize();
      m.act.position.copy(connector.localToWorld(V3(0, 0, -0.005)));
      m.act.quaternion.setFromUnitVectors(Zp, axis);
      m.act.rotateZ(-((time * 2.2) % (Math.PI / 2)) + 0.3); // sweeps in the turning direction
    } else if (act) {
      const k = (time * 0.9) % 1; const dir = act.dir.clone().normalize();
      m.act.position.copy(act.pos).addScaledVector(dir, k * act.travel);
      m.act.quaternion.setFromUnitVectors(Y, dir);
      m.act.scale.setScalar(k < 0.15 ? k / 0.15 : k > 0.85 ? (1 - k) / 0.15 : 1);
    }
    if (m.lastHeld !== held || !m.label.material.map) { m.label.material.map = held ? m.texHeld : m.texIdle; m.label.material.needsUpdate = true; m.lastHeld = held; }
    const lp = held && act && !act.twist ? act.pos.clone() : p.clone();
    m.label.position.copy(lp).add(V3(0, (showGrab ? 0.18 : 0.08) + Math.sin(time * 3) * 0.006, 0));
    m.label.material.opacity = wait ? 0.5 : 1;
  }
}

// ---------------- grab / release ----------------
function handPoint(hs) { return hs.grip.getWorldPosition(new THREE.Vector3()); }
function tryGrab(hs) {
  const hp = handPoint(hs); let best = null, bd = 1e9;
  for (const g of grabbables) {
    if (!g.enabled() || Object.values(hands).some((o) => o.holding === g)) continue;
    const pt = g.nearest ? g.nearest(hp) : g.point();
    const d = pt.distanceTo(hp); if (d < g.radius && d < bd) { bd = d; best = g; }
  }
  if (!best) return false;
  hs.holding = best; best.onGrab?.(hs); return true;
}
function release(hs, silent) { const g = hs.holding; if (!g) return; hs.holding = null; g.onRelease?.(hs); }

function hoverGrab(hs) {
  if (hs.holding) return null; const hp = handPoint(hs);
  for (const g of grabbables) { if (!g.enabled()) continue; const pt = g.nearest ? g.nearest(hp) : g.point(); if (pt.distanceTo(hp) < g.radius) return g; }
  return null;
}

// place hand visual + held objects
function placeHand(hs) {
  const hv = hs.visual; if (!hv) return;
  const g = hs.holding;
  if (g && g.kind === 'fixed') {
    const c = contactPoint(hs, g.pose);
    _m.copy(g.frame(hs)).multiply(_m2.makeTranslation(-c.x, -c.y, -c.z));
    _m.decompose(hv.root.position, hv.root.quaternion, hv.root.scale);
  } else {
    hs.grip.updateMatrixWorld(true);
    hs.grip.matrixWorld.decompose(hv.root.position, hv.root.quaternion, _s);
    hv.root.scale.set(1, 1, 1);
    if (g && g.kind === 'free') {
      const c = contactPoint(hs, g.pose);
      hv.root.updateMatrixWorld(true);
      const rot = new THREE.Matrix4().makeRotationFromEuler(g.hold.r);
      _m.copy(hv.root.matrixWorld).multiply(_m2.makeTranslation(c.x, c.y, c.z)).multiply(rot).multiply(new THREE.Matrix4().makeTranslation(-g.hold.p.x, -g.hold.p.y, -g.hold.p.z));
      _m.decompose(g.obj.position, g.obj.quaternion, _s);
    }
  }
}

// ---------------- UI interaction (ray + poke + mouse) ----------------
const raycaster = new THREE.Raycaster();
function uiHit(origin, dir) {
  raycaster.set(origin, dir); raycaster.far = 4;
  const hits = raycaster.intersectObjects(activePanels().map((p) => p.mesh), false);
  if (!hits.length) return null;
  const h = hits[0]; const panel = h.object.userData.panel;
  return { panel, point: h.point, btn: panel.hit(h.uv), dist: h.distance };
}
function pressButton(panel, btn) {
  if (!btn) return;
  SFX.click();
  if (panel === P.sys) {
    if (btn.id === 'main') goLobby(); else if (btn.id === 'reload') location.reload(); else if (btn.id === 'exitvr') renderer.xr.getSession()?.end();
    return;
  }
  if (panel === P.lobby) {
    if (btn.id === 'exitvr') renderer.xr.getSession()?.end();
    else if (btn.id === 'reload') location.reload();
    else { const t = TESTS.find((x) => x.id === btn.id); if (t?.ready) goTest(t.id); }
  } else if (panel === P.menu) {
    if (btn.id === 'reset') startTask(task.id); else if (btn.id === 'lobby') goLobby(); else startTask(btn.id);
  } else if (panel === P.console) {
    if (btn.id === 'mode') { sim.popup = !sim.popup; }
    else if (btn.id === 'close') sim.popup = false;
    else if (btn.id.startsWith('opt:')) {
      sim.consoleMode = btn.id.slice(4); sim.popup = false;
      if (task.id === 'T02' && sim.consoleMode !== '압력 모니터링') warn(`'${sim.consoleMode}' 모드가 적용됐어요. 실습 목표는 '압력 모니터링'입니다.`);
    }
    drawConsole();
  }
}

// ---------------- drawing ----------------
const dirty = { cath: true };
function drawMenu() {
  const p = P.menu, c = p.ctx, W = p.w, H = p.h; c.clearRect(0, 0, W, H);
  rr(c, 0, 0, W, H, 40); c.fillStyle = 'rgba(16,16,22,0.9)'; c.fill();
  c.fillStyle = brandGrad(c, 0, 0, W, 0); c.fillRect(40, 120, 220, 8);
  c.fillStyle = '#fff'; c.font = `900 54px Roboto, ${FONT}`; c.fillText('HIVELAB', 40, 100);
  c.font = `700 40px ${FONT}`; c.fillStyle = '#d9d2ff'; c.fillText('조작테스트 연계 1', 300, 98);
  p.buttons = [];
  TASKS.forEach((t, i) => {
    const x = 40, y = 165 + i * 118, w = W - 80, h = 100;
    const on = task?.id === t.id, hov = p.hover === t.id;
    rr(c, x, y, w, h, 22); c.fillStyle = on ? brandGrad(c, x, y, x + w, y) : hov ? '#34344a' : '#23232f'; c.fill();
    c.fillStyle = '#fff'; c.font = `700 44px ${FONT}`; c.fillText(`${t.id}  ${t.short}`, x + 28, y + 50);
    c.font = `400 30px ${FONT}`; c.fillStyle = on ? '#fff' : '#b9b9c9'; c.fillText(t.name, x + 28, y + 86);
    if (doneSet.has(t.id)) { c.fillStyle = '#2bd67b'; c.font = `900 52px ${FONT}`; c.fillText('✓', x + w - 70, y + 66); }
    p.buttons.push({ id: t.id, x, y, w, h });
  });
  const ry = 165 + TASKS.length * 118 + 6;
  rr(c, 40, ry, 260, 70, 18); c.fillStyle = p.hover === 'reset' ? '#4a4a60' : '#30303e'; c.fill();
  c.fillStyle = '#fff'; c.font = `700 34px ${FONT}`; c.fillText('↻ 다시 하기', 72, ry + 47);
  p.buttons.push({ id: 'reset', x: 40, y: ry, w: 260, h: 70 });
  rr(c, 320, ry, 260, 70, 18); c.fillStyle = p.hover === 'lobby' ? '#4a4a60' : '#30303e'; c.fill();
  c.fillStyle = '#fff'; c.font = `700 34px ${FONT}`; c.fillText('≡ 로비로', 362, ry + 47);
  p.buttons.push({ id: 'lobby', x: 320, y: ry, w: 260, h: 70 });
  c.fillStyle = '#9a9ab0'; c.font = `400 26px ${FONT}`; c.fillText('레이저 + 트리거, 또는 검지로 터치', 40, ry + 112);
  p.commit();
}

function drawConsole() {
  const p = P.console, c = p.ctx, W = p.w, H = p.h;
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0f1c2e'); g.addColorStop(1, '#0a1220'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = '#7fb4ff'; c.font = `700 30px ${FONT}`; c.fillText('BALLOON CONTROL', 34, 52);
  c.fillStyle = '#9fb0c8'; c.font = `400 26px ${FONT}`; c.fillText('Occlusion Balloon Console', 34, 88);
  c.fillStyle = '#2bd67b'; c.beginPath(); c.arc(W - 50, 40, 12, 0, 7); c.fill();
  // readouts
  const ml = (sim.inj * 10).toFixed(1);
  c.fillStyle = '#e9eef7'; c.font = `300 90px Roboto, ${FONT}`; c.fillText(ml, 40, 220); c.font = `400 32px ${FONT}`; c.fillText('mL', 40 + c.measureText(ml).width * 2.9 + 10, 220);
  c.fillStyle = '#9fb0c8'; c.font = `400 26px ${FONT}`; c.fillText('풍선 용량', 42, 260);
  const mm = Math.round(40 + sim.inj * 260);
  c.fillStyle = '#ff7a8a'; c.font = `300 90px Roboto, ${FONT}`; c.fillText(String(mm), 330, 220);
  c.fillStyle = '#9fb0c8'; c.font = `400 26px ${FONT}`; c.fillText('풍선 압력 mmHg', 332, 260);
  // mode button
  p.buttons = [];
  const bx = 34, by = 300, bw = W - 68, bh = 110;
  rr(c, bx, by, bw, bh, 18); c.fillStyle = p.hover === 'mode' ? '#24406e' : '#182c4d'; c.fill();
  c.strokeStyle = '#4c7fd0'; c.lineWidth = 3; c.stroke();
  c.fillStyle = '#9fb0c8'; c.font = `400 26px ${FONT}`; c.fillText('모드', bx + 24, by + 40);
  c.fillStyle = '#fff'; c.font = `700 40px ${FONT}`; c.fillText(sim.consoleMode, bx + 24, by + 88);
  c.fillStyle = '#7fb4ff'; c.font = `700 40px ${FONT}`; c.fillText(sim.popup ? '▲' : '▼', bx + bw - 60, by + 72);
  p.buttons.push({ id: 'mode', x: bx, y: by, w: bw, h: bh });
  if (sim.popup) {
    const opts = ['대기', '수동 팽창', '압력 모니터링'];
    const px = 60, py = 70, pw = W - 120, ph = 320;
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, 0, W, H);
    rr(c, px, py, pw, ph, 22); c.fillStyle = '#f4f6fb'; c.fill();
    c.fillStyle = '#1c2840'; c.font = `700 32px ${FONT}`; c.fillText('모드 선택', px + 28, py + 50);
    c.font = `700 40px ${FONT}`; c.fillStyle = '#5a6478'; c.fillText('✕', px + pw - 62, py + 52);
    p.buttons.push({ id: 'close', x: px + pw - 80, y: py + 10, w: 70, h: 60 });
    opts.forEach((o, i) => {
      const oy = py + 78 + i * 78; const sel = sim.consoleMode === o, hov = p.hover === 'opt:' + o;
      rr(c, px + 20, oy, pw - 40, 66, 14); c.fillStyle = sel ? '#6118DE' : hov ? '#dfe5f3' : '#ffffff'; c.fill();
      c.strokeStyle = '#cfd6e6'; c.lineWidth = 2; c.stroke();
      c.fillStyle = sel ? '#fff' : '#1c2840'; c.font = `500 34px ${FONT}`; c.fillText(o, px + 46, oy + 45);
      p.buttons.push({ id: 'opt:' + o, x: px + 20, y: oy, w: pw - 40, h: 66 });
    });
  }
  p.commit();
}

function drawSteps() {
  const p = P.steps, c = p.ctx, W = p.w, H = p.h;
  c.fillStyle = '#0d1118'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#151b26'; c.fillRect(0, 0, W, 78);
  c.fillStyle = brandGrad(c, 0, 0, W, 0); c.fillRect(0, 76, W, 4);
  c.fillStyle = '#fff'; c.font = `900 34px Roboto, ${FONT}`; c.fillText('HIVELAB', 26, 52);
  c.font = `500 30px ${FONT}`; c.fillStyle = '#c9c3ff'; c.fillText('VR 상호작용 실습', 200, 50);
  if (!task) { p.commit(); return; }
  c.fillStyle = '#fff'; c.font = `700 40px ${FONT}`; c.fillText(`${task.id} · ${task.name}`, 30, 140);
  c.fillStyle = '#aeb6c6'; c.font = `400 29px ${FONT}`;
  let lines = wrapText(c, task.how, 30, 192, W - 60, 42);
  // status
  const y0 = 192 + lines * 42 + 22;
  const done = task.done();
  const st = statusLines();
  st.forEach((s, i) => {
    const y = y0 + i * 46;
    c.fillStyle = s.ok ? '#2bd67b' : '#59627a'; c.beginPath(); c.arc(44, y - 10, 12, 0, 7); c.fill();
    c.fillStyle = s.ok ? '#d9ffe9' : '#cfd5e2'; c.font = `500 30px ${FONT}`; c.fillText(s.t, 70, y);
  });
  if (sim.warnT > 0 && sim.msg) {
    rr(c, 20, H - 98, W - 40, 78, 14); c.fillStyle = 'rgba(220,60,80,0.92)'; c.fill();
    c.fillStyle = '#fff'; c.font = `500 27px ${FONT}`; wrapText(c, sim.msg, 40, H - 66, W - 80, 32);
  } else if (done) {
    rr(c, 20, H - 98, W - 40, 78, 14); c.fillStyle = brandGrad(c, 20, 0, W - 20, 0); c.fill();
    c.fillStyle = '#fff'; c.font = `700 34px ${FONT}`; c.fillText('완료!  다른 타입을 메뉴에서 골라 보세요.', 44, H - 46);
  }
  p.commit();
}
function statusLines() {
  switch (task.id) {
    case 'T11': return [{ t: '왼손으로 시스 고정' + (sim.stab ? ' (고정 중)' : ''), ok: !!sim.stab }, { t: `삽입 깊이 ${Math.round(sim.p * 60)} / 60 cm`, ok: sim.p >= 1 }, ...(sim.speedWarn > 0 ? [{ t: '너무 빨라요. 천천히 밀어 넣으세요', ok: false }] : [])];
    case 'T08': return [{ t: '커넥터 잡기', ok: !!(hands.left.holding === connG || hands.right.holding === connG) || sim.connected }, { t: '포트에 장착', ok: sim.connected }];
    case 'T09': return [{ t: `잠금 링 회전 ${Math.round(THREE.MathUtils.radToDeg(sim.collar))}° / 90°`, ok: sim.locked }];
    case 'T14': { const ml = sim.inj * 10; return [{ t: `풍선 용량 ${ml.toFixed(1)} mL (목표 6~8)`, ok: ml >= 6 && ml <= 8 }, { t: `목표 범위 유지 ${Math.min(2, sim.hold).toFixed(1)} / 2.0초`, ok: sim.hold >= 2 }, ...(ml > 9 ? [{ t: '과팽창! 트리거를 조금 놓으세요', ok: false }] : [])]; }
    case 'T02': return [{ t: '모드 목록 열기', ok: sim.popup || sim.consoleMode === '압력 모니터링' }, { t: `현재 모드: ${sim.consoleMode}`, ok: sim.consoleMode === '압력 모니터링' }];
  }
  return [];
}

// imaging (schematic fluoroscopy)
const AORTA = [[0.83, 1.02], [0.8, 0.86], [0.7, 0.72], [0.6, 0.6], [0.56, 0.45], [0.55, 0.3], [0.52, 0.17], [0.44, 0.1], [0.36, 0.14], [0.33, 0.26], [0.34, 0.4]];
function aortaAt(t) { // t 0..1 along polyline
  const segs = []; let L = 0; for (let i = 1; i < AORTA.length; i++) { const d = Math.hypot(AORTA[i][0] - AORTA[i - 1][0], AORTA[i][1] - AORTA[i - 1][1]); segs.push(d); L += d; }
  let rem = t * L; for (let i = 0; i < segs.length; i++) { if (rem <= segs[i]) { const f = rem / segs[i]; return [AORTA[i][0] + (AORTA[i + 1][0] - AORTA[i][0]) * f, AORTA[i][1] + (AORTA[i + 1][1] - AORTA[i][1]) * f]; } rem -= segs[i]; }
  return AORTA[AORTA.length - 1];
}
let noiseCanvas;
function drawImaging(time) {
  const p = P.imaging, c = p.ctx, W = p.w, H = p.h;
  if (!noiseCanvas) { noiseCanvas = document.createElement('canvas'); noiseCanvas.width = 300; noiseCanvas.height = 210; const n = noiseCanvas.getContext('2d'); const id = n.createImageData(300, 210); for (let i = 0; i < id.data.length; i += 4) { const v = 120 + Math.random() * 60; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } n.putImageData(id, 0, 0); }
  c.drawImage(noiseCanvas, 0, 0, W, H);
  const vg = c.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.9)'); c.fillStyle = vg; c.fillRect(0, 0, W, H);
  // spine
  c.fillStyle = 'rgba(235,235,235,0.35)'; for (let i = 0; i < 7; i++) rr(c, W * 0.6 - 34, H * 0.08 + i * 58, 68, 46, 10), c.fill();
  // vessel
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(70,70,70,0.55)'; c.lineWidth = 46; c.beginPath(); AORTA.forEach(([x, y], i) => i ? c.lineTo(x * W, y * H) : c.moveTo(x * W, y * H)); c.stroke();
  // catheter
  const n = 80, tEnd = 0.08 + sim.p * 0.83;
  c.strokeStyle = '#111'; c.lineWidth = 7; c.beginPath();
  for (let i = 0; i <= n; i++) { const [x, y] = aortaAt((i / n) * tEnd); i ? c.lineTo(x * W, y * H) : c.moveTo(x * W, y * H); } c.stroke();
  const [tx, ty] = aortaAt(tEnd);
  // balloon
  if (sim.p >= 0.99) {
    const r = 6 + sim.inj * 30; c.fillStyle = sim.inj * 10 > 9 ? 'rgba(255,60,60,0.75)' : 'rgba(20,20,20,0.75)';
    c.beginPath(); c.ellipse(tx * W, ty * H, r * 0.8, r, 0.5, 0, 7); c.fill();
  }
  c.fillStyle = '#000'; c.beginPath(); c.arc(tx * W, ty * H, 7, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.85)'; c.font = `500 22px ${FONT}`; c.fillText('투시 영상 (모식도)', 18, 32);
  c.fillText(`삽입 ${Math.round(sim.p * 60)} cm`, 18, H - 20);
  if (sim.p >= 0.99) c.fillText(`풍선 ${(sim.inj * 10).toFixed(1)} mL`, W - 170, H - 20);
  p.commit();
}

function drawVitals(time) {
  const p = P.vitals, c = p.ctx, W = p.w, H = p.h;
  c.fillStyle = '#05080c'; c.fillRect(0, 0, W, H);
  const ecg = (t) => { const ph = (t % 0.83) / 0.83; if (ph < 0.04) return Math.sin(ph / 0.04 * Math.PI) * 0.12; if (ph > 0.1 && ph < 0.12) return -0.15; if (ph >= 0.12 && ph < 0.15) return 1; if (ph >= 0.15 && ph < 0.18) return -0.3; if (ph > 0.3 && ph < 0.42) return Math.sin((ph - 0.3) / 0.12 * Math.PI) * 0.25; return 0; };
  const abp = (t) => { const ph = (t % 0.83) / 0.83; return ph < 0.25 ? Math.sin(ph / 0.25 * Math.PI / 2) : Math.exp(-(ph - 0.25) * 3.2) * (1 + 0.15 * Math.sin((ph - 0.25) * 25) * Math.exp(-(ph - 0.25) * 8)); };
  const lane = (y, h, fn, col, span) => { c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); for (let i = 0; i <= 200; i++) { const x = 16 + i / 200 * (W * 0.66); const v = fn(time - (200 - i) / 200 * span); i ? c.lineTo(x, y - v * h) : c.moveTo(x, y - v * h); } c.stroke(); };
  lane(110, 70, ecg, '#36e27a', 3);
  lane(240, 70, abp, '#ff4d5e', 3);
  lane(350, 34, (t) => abp(t - 0.15) * 0.8, '#3ad1ff', 3);
  const bx = W * 0.71;
  c.font = `500 22px ${FONT}`; c.fillStyle = '#36e27a'; c.fillText('HR', bx, 50); c.font = `300 76px Roboto, ${FONT}`; c.fillText('72', bx, 122);
  c.font = `500 22px ${FONT}`; c.fillStyle = '#ff4d5e'; c.fillText('ABP', bx, 180); c.font = `300 52px Roboto, ${FONT}`; c.fillText('118/74', bx, 236);
  c.font = `500 22px ${FONT}`; c.fillStyle = '#3ad1ff'; c.fillText('SpO₂', bx, 290); c.font = `300 64px Roboto, ${FONT}`; c.fillText('98', bx, 352);
  if (sim.p >= 0.99 && sim.inj > 0.02) { c.fillStyle = '#ffd25a'; c.font = `500 24px ${FONT}`; c.fillText(`Balloon ${(sim.inj * 10).toFixed(1)} mL`, 16, H - 16); }
  p.commit();
}

// ---------------- desktop simulation ----------------
const desk = { active: 'right', depth: 0.95, mouse: new THREE.Vector2(0.3, 0.3), trigUp: false, trigDown: false, look: { yaw: 0, pitch: DESK_CAM.pitch }, mouseDown: false, uiHover: null, keys: {} };
function deskOrient(h) { // back of the hand up, fingers forward-down
  const y = V3(0, 0.45, 1).normalize(), x = h === 'right' ? V3(0, 1, 0) : V3(0, -1, 0);
  x.addScaledVector(y, -x.dot(y)).normalize(); const z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
function initDeskHands() {
  hands.right.proxyGrip.position.set(0.3, 1.12, -0.25); hands.right.proxyGrip.quaternion.copy(deskOrient('right'));
  hands.left.proxyGrip.position.set(-0.12, 1.12, -0.3); hands.left.proxyGrip.quaternion.copy(deskOrient('left'));
}
initDeskHands();
function deskRay() { raycaster.setFromCamera(desk.mouse, camera); return raycaster.ray; }
renderer.domElement.addEventListener('pointermove', (e) => {
  desk.mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
});
renderer.domElement.addEventListener('wheel', (e) => { desk.depth = clamp(desk.depth + (e.deltaY > 0 ? -0.03 : 0.03), 0.25, 1.4); e.preventDefault(); }, { passive: false });
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', (e) => {
  audio();
  if (renderer.xr.isPresenting) return;
  if (e.button === 0) {
    const r = deskRay(); const hit = uiHit(r.origin, r.direction);
    if (hit?.btn) { pressButton(hit.panel, hit.btn); return; }
    desk.mouseDown = true; hands[desk.active].in.grip = 1;
  } else if (e.button === 2) { desk.trigUp = true; }
});
addEventListener('pointerup', (e) => {
  if (e.button === 0 && desk.mouseDown) { desk.mouseDown = false; const hs = hands[desk.active]; if (!hs.latched) hs.in.grip = 0; }
  if (e.button === 2) desk.trigUp = false;
});
addEventListener('keydown', (e) => {
  desk.keys[e.code] = true;
  if (e.code === 'Tab') { e.preventDefault(); const prev = hands[desk.active]; if (desk.mouseDown) { prev.latched = true; } desk.active = desk.active === 'right' ? 'left' : 'right'; const now = hands[desk.active]; if (now.latched) { now.latched = false; desk.mouseDown = now.in.grip > 0.5; if (!desk.mouseDown) now.in.grip = 0; } }
  if (e.code === 'KeyG') { const hs = hands[desk.active]; hs.latched = !hs.latched; hs.in.grip = hs.latched ? 1 : (desk.mouseDown ? 1 : 0); }
  if (e.code === 'KeyR') initDeskHands();
  if (e.code.startsWith('Arrow')) e.preventDefault();
  if (e.code === 'Escape' && mode === 'test') goLobby();
  const n = '12345'.indexOf(e.key); if (n >= 0 && mode === 'test') startTask(TASKS[n].id);
});
addEventListener('keyup', (e) => { desk.keys[e.code] = false; });

function updateDesk(dt) {
  // camera look with arrows
  const k = desk.keys;
  if (k.ArrowLeft) desk.look.yaw += dt * 1.2; if (k.ArrowRight) desk.look.yaw -= dt * 1.2;
  if (k.ArrowUp) desk.look.pitch = clamp(desk.look.pitch + dt, -1.3, 1.1); if (k.ArrowDown) desk.look.pitch = clamp(desk.look.pitch - dt, -1.3, 1.1);
  if (!desk.freeze) camera.rotation.set(desk.look.pitch, desk.look.yaw, 0, 'YXZ');
  // active hand follows mouse on a sphere at depth
  const hs = hands[desk.active];
  const r = deskRay();
  const target = r.origin.clone().addScaledVector(r.direction, desk.depth);
  // hand contact point should be at the cursor: offset grip a bit back/up
  if (!desk.scripted) hs.proxyGrip.position.lerp(target.add(V3(0, 0.03, 0.05)), 1 - Math.exp(-dt * 30));
  // twist
  const tw = (k.KeyQ ? 1 : 0) - (k.KeyE ? 1 : 0);
  if (tw) {
    const axis = hs.holding?.twistAxis ? hs.holding.twistAxis() : V3(0, 1, 0).applyQuaternion(hs.proxyGrip.quaternion);
    hs.proxyGrip.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, tw * dt * 2.2));
  }
  // analog trigger: Space ramps up, C ramps down, right mouse = full press
  if (k.Space) hs.in.trigger = clamp(hs.in.trigger + dt * 0.45, 0, 1);
  if (k.KeyC) hs.in.trigger = clamp(hs.in.trigger - dt * 0.45, 0, 1);
  if (desk.trigUp) hs.in.trigger = 1; else if (hs.in.trigger === 1 && !k.Space && desk.wasTrigUp) hs.in.trigger = 0;
  desk.wasTrigUp = desk.trigUp;
  // UI hover by mouse
  const hit = uiHit(r.origin, r.direction);
  setHover(hit);
  document.body.style.cursor = hit?.btn ? 'pointer' : 'default';
}
function setHover(hit) {
  for (const p of uiPanels) {
    const id = hit && hit.panel === p ? hit.btn?.id ?? null : null;
    if (p.hover !== id) { p.hover = id; if (p === P.menu) drawMenu(); else if (p === P.lobby) drawLobby(); else if (p === P.sys) drawSys(); else drawConsole(); }
  }
}

// ---------------- XR input ----------------
function readXR(hs) {
  const gp = hs.source?.gamepad; if (!gp) return;
  const b = gp.buttons;
  hs.in.trigger = b[0]?.value ?? 0; hs.in.grip = b[1]?.value ?? 0;
  const anyTouch = b.some((x) => x && x.touched && !x.pressed && x.value < 0.01);
  if (anyTouch) touchSupported = true;
  hs.in.triggerTouched = touchSupported ? (b[0].touched || hs.in.trigger > 0.02) : true;
  hs.in.thumbTouched = touchSupported ? [3, 4, 5, 6].some((i) => b[i] && (b[i].touched || b[i].pressed)) : true;
}


// ---------------- thumbstick locomotion (XR) ----------------
// left stick = walk (head-relative), right stick left/right = 30° snap turn. Grip/trigger stay for grabbing.
// Walking pauses while a hand holds something so the hand does not tear off a fixed object.
const loco = { armed: true };
function updateLocomotion(dt) {
  const L = hands.left.source?.gamepad, R = hands.right.source?.gamepad;
  const ax = (gp) => gp?.axes?.length >= 4 ? [gp.axes[2], gp.axes[3]] : [gp?.axes?.[0] ?? 0, gp?.axes?.[1] ?? 0];
  if (L && !HS().some((h) => h.holding)) {
    const [x, y] = ax(L); const mag = Math.hypot(x, y);
    if (mag > 0.15) {
      const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, V3(0, 1, 0));
      const sp = 1.4 * dt * Math.min(1, (mag - 0.15) / 0.85) / mag;
      rig.position.addScaledVector(fwd, -y * sp).addScaledVector(right, x * sp);
      rig.position.x = clamp(rig.position.x, -2.6, 2.6); rig.position.z = clamp(rig.position.z, -2.4, 2.6);
    }
  }
  if (R) {
    const [x] = ax(R);
    if (loco.armed && Math.abs(x) > 0.7) {
      loco.armed = false;
      const head = camera.getWorldPosition(new THREE.Vector3()); const ang = (x > 0 ? -1 : 1) * Math.PI / 6;
      rig.position.sub(head).applyAxisAngle(V3(0, 1, 0), ang).add(head); rig.rotateY(ang);
    } else if (Math.abs(x) < 0.3) loco.armed = true;
  }
}

// ---------------- per-frame interaction ----------------
const _o = new THREE.Vector3(), _d = new THREE.Vector3();
function updateHand(hs, dt) {
  // grab edges
  const g = hs.in.grip;
  if (!hs.holding && g > 0.6 && hs.prevGrip <= 0.6) tryGrab(hs);
  if (hs.holding && g < 0.35) release(hs);
  hs.prevGrip = g;
  if (hs.holding) hs.holding.onHold?.(hs, dt);

  // ray to UI (XR only; desktop uses the mouse)
  const rv = hs.rayVis; rv.visible = false;
  if (renderer.xr.isPresenting && !hs.holding) {
    hs.ray.updateMatrixWorld(true);
    _o.setFromMatrixPosition(hs.ray.matrixWorld); _d.set(0, 0, -1).transformDirection(hs.ray.matrixWorld);
    const hit = uiHit(_o, _d);
    if (hit && hit.dist > 0.12) {
      rv.visible = true; rv.position.copy(_o); rv.quaternion.setFromUnitVectors(V3(0, 0, -1), _d);
      rv.userData.line.scale.set(1, 1, hit.dist); rv.userData.dot.position.set(0, 0, -hit.dist);
      hs.hover = hit;
      if (hs.in.trigger > 0.6 && hs.prevTrig <= 0.6) { pressButton(hit.panel, hit.btn); haptic(hs, 0.3, 20); }
    } else hs.hover = null;
  }
  // finger poke (T03-style direct touch) when pointing
  if (!hs.holding && hs.visual && (renderer.xr.isPresenting || mode !== 'lobby')) {
    const tip = hs.visual.tipWorld(new THREE.Vector3());
    let pressed = false;
    for (const p of activePanels()) {
      const l = p.mesh.worldToLocal(tip.clone());
      const gw = p.mesh.geometry.parameters.width / 2, gh = p.mesh.geometry.parameters.height / 2;
      if (Math.abs(l.x) < gw && Math.abs(l.y) < gh && l.z < 0.008 && l.z > -0.03) {
        pressed = true;
        if (!hs.poke.was && performance.now() - hs.poke.t > 400) {
          const btn = p.hit(new THREE.Vector2(l.x / (2 * gw) + 0.5, l.y / (2 * gh) + 0.5));
          if (btn) { pressButton(p, btn); haptic(hs, 0.5, 25); hs.poke.t = performance.now(); }
        }
      }
    }
    hs.poke.was = pressed;
  }
  hs.prevTrig = hs.in.trigger;

  // pose: hold pose overrides; pointing near UI makes the index extend
  let hold = hs.holding?.pose || null;
  const inp = Object.assign({}, hs.in);
  if (!hold && hs.hover && renderer.xr.isPresenting && !touchSupported) { inp.triggerTouched = hs.in.trigger > 0.05; }
  if (!renderer.xr.isPresenting) { // desktop: show point pose when near a UI panel
    const near = activePanels().some((p) => p.mesh.getWorldPosition(new THREE.Vector3()).distanceTo(handPoint(hs)) < 0.28);
    if (near && !hold) { inp.triggerTouched = false; }
  }
  hs.visual?.update(dt, inp, hold);
  placeHand(hs);
  if (hs.visual) hs.visual.root.visible = renderer.xr.isPresenting || mode !== 'lobby'; // PC lobby: mouse only, no hand in the way
}

// ---------------- loop ----------------
const clock = { t0: performance.now(), last: performance.now(), elapsedTime: 0, getDelta() { const n = performance.now(); const d = (n - this.last) / 1000; this.last = n; this.elapsedTime = (n - this.t0) / 1000; return d; } };
let tAcc = 0, last = { p: -1 }, frame = 0;
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05); const time = clock.elapsedTime; frame++;
  if (renderer.xr.isPresenting) { for (const hs of HS()) readXR(hs); updateLocomotion(dt); } else updateDesk(dt);
  for (const hs of HS()) updateHand(hs, dt);

  // world updates
  if (sim.warnT > 0) sim.warnT -= dt; if (sim.speedWarn > 0) sim.speedWarn -= dt;
  if (Math.abs(last.p - sim.p) > 1e-4 || dirty.cath) { MD.updateTube(catheterMesh, catheterPoints(sim.p), 0.0026, 80); last.p = sim.p; dirty.cath = false; }
  // connector line from pump
  {
    const back = connector.localToWorld(V3(0, 0, 0.034)); const out = pump.userData.outlet;
    const dirBack = V3(0, 0, 1).applyQuaternion(connector.quaternion);
    const m1 = back.clone().addScaledVector(dirBack, 0.06); const m2 = back.clone().lerp(out, 0.55); m2.y = Math.min(m2.y, Math.min(back.y, out.y) - 0.18);
    if (frame % 2 === 0) MD.updateTube(lineMesh, [back, m1, m2, out], 0.0022, 40);
  }
  {
    const tip = syringe.localToWorld(V3(0, 0, -syringe.userData.L / 2 - 0.018)); const capEnd = yhub.localToWorld(V3(0.052, 0, 0));
    const dir = V3(0, 0, -1).applyQuaternion(syringe.quaternion);
    const m1 = tip.clone().addScaledVector(dir, 0.04); const m2 = tip.clone().lerp(capEnd, 0.5); m2.y = Math.min(m2.y - 0.08, Math.max(MD.drapeY(m2.x, m2.z) + 0.01, m2.y - 0.15));
    const c1 = capEnd.clone().add(V3(0.05, 0.0, 0));
    if (frame % 2 === 1) MD.updateTube(syrLine, [tip, m1, m2, c1, capEnd], 0.002, 40);
  }
  MD.setSyringe(syringe, sim.inj);
  connector.userData.collar.rotation.z = sim.collar;
  connector.userData.band.material.color.set(sim.locked ? 0x2bd67b : 0xff8a1f);
  // T14 hold timer
  if (task?.id === 'T14') { const ml = sim.inj * 10; if (ml >= 6 && ml <= 8 && (hands.left.holding === syrG || hands.right.holding === syrG)) sim.hold += dt; else if (sim.hold < 2) sim.hold = 0; }
  // hints
  const pulse = 0.6 + 0.4 * Math.sin(time * 5);
  ghost.visible = task?.id === 'T08' && !sim.connected;
  if (ghost.visible) { const u = portAxis(); ghost.position.copy(portWorld()); ghost.quaternion.setFromUnitVectors(V3(0, 0, 1), u); ghost.scale.setScalar(0.9 + pulse * 0.25); }
  hint.visible = false; updateMarkers(time);
  if (hint.visible) { hint.position.copy(hubPoint); hint.quaternion.setFromUnitVectors(V3(0, 0, 1), OUT); hint.scale.setScalar(0.9 + pulse * 0.25); }
  hint2.visible = false;
  if (hint2.visible) { hint2.position.copy(A).addScaledVector(OUT, 0.16); hint2.quaternion.setFromUnitVectors(V3(0, 0, 1), OUT); hint2.scale.setScalar(0.9 + pulse * 0.25); hint2.material.color.set(sim.stab ? 0xb845f8 : 0x777788); }
  // hover glow (scale pulse) for grabbables
  // task completion
  if (task && !task.completed && task.done()) { task.completed = true; doneSet.add(task.id); SFX.ok(); for (const hs of HS()) haptic(hs, 0.6, 120); drawMenu(); }
  tAcc += dt;
  if (tAcc > 0.06) { tAcc = 0; drawSteps(); drawImaging(time); drawVitals(time); if (task?.id === 'T14' || frame % 30 === 0) drawConsole(); }
  renderer.render(scene, camera);
}


// ---------------- lobby ----------------
// Each test is one entry. Add a new test here (and its own world group) to list it in the lobby.
const TESTS = [
  { id: 't1', title: '조작테스트 연계 1', sub: '카테터 삽입 → 라인 연결 → 잠금 → 풍선 팽창 → 콘솔 조작', tags: 'T11 · T08 · T09 · T14 · T02', ready: true },
  { id: 't2', title: '조작테스트 연계 2', sub: '다음 테스트 준비 중', tags: '', ready: false },
];
let mode = 'lobby';
{
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 64), new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; lobby.add(floor);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 8; const cx = cv.getContext('2d');
  cx.fillStyle = brandGrad(cx, 0, 0, 512, 0); cx.fillRect(0, 0, 512, 8);
  const rtex = new THREE.CanvasTexture(cv); rtex.colorSpace = THREE.SRGBColorSpace;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.2, 96, 1), new THREE.MeshBasicMaterial({ map: rtex, toneMapped: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.006; lobby.add(ring); lobby.userData.ring = ring;
  P.lobby.mesh.position.set(0, 1.72, -2); P.lobby.mesh.scale.setScalar(1.73); lobby.add(P.lobby.mesh);
}
function drawLobby() {
  const p = P.lobby, c = p.ctx, W = p.w, H = p.h; c.clearRect(0, 0, W, H);
  const NUM = '①②③④⑤⑥⑦⑧⑨';
  c.textAlign = 'center';
  c.fillStyle = '#fff'; c.font = `900 88px Roboto, ${FONT}`; c.fillText('HIVELAB', W / 2, 100);
  c.fillStyle = '#e6e6ee'; c.font = `300 42px Roboto, ${FONT}`; c.fillText('Hybrid Digital Solution.', W / 2, 168);
  // title box
  const tx = 130, ty = 215, tw = W - 260, th = 160;
  rr(c, tx, ty, tw, th, 10); c.fillStyle = 'rgba(16,16,20,0.92)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 3; c.stroke();
  c.fillStyle = brandGrad(c, tx, 0, tx + tw, 0); c.fillRect(tx, ty + th - 2, tw, 7);
  c.fillStyle = '#fff'; c.font = `700 52px ${FONT}`; c.fillText('VR 조작 테스트', W / 2, ty + 76);
  c.fillStyle = '#c9c9d6'; c.font = `300 32px ${FONT}`; c.fillText('의료기기 VR 상호작용 타입 검증용 테스트 모음', W / 2, ty + 124);
  p.buttons = [];
  TESTS.forEach((t, i) => {
    const w = 760, x = (W - w) / 2, y = 425 + i * 150, h = 126;
    const hov = p.hover === t.id && t.ready;
    rr(c, x, y, w, h, 8); c.fillStyle = hov ? brandGrad(c, x, y, x + w, y) : t.ready ? '#1c1c21' : 'rgba(28,28,33,0.5)'; c.fill();
    c.globalAlpha = t.ready ? 1 : 0.35; c.fillStyle = brandGrad(c, x, 0, x + w, 0); c.fillRect(x, y + h - 2, w, 6); c.globalAlpha = 1;
    c.fillStyle = t.ready ? '#fff' : '#6d6d7a'; c.font = `700 44px ${FONT}`; c.fillText(`${NUM[i]} ${t.title}`, W / 2, y + 56);
    c.font = `400 28px ${FONT}`; c.fillStyle = t.ready ? (hov ? '#fff' : '#c9c9d6') : '#5c5c68';
    c.fillText(t.tags ? `${t.sub}` : t.sub, W / 2, y + 98);
    if (t.ready) p.buttons.push({ id: t.id, x, y, w, h });
  });
  c.textAlign = 'left';
  const fy = 425 + TESTS.length * 150 + 20;
  if (renderer.xr.isPresenting) {
    const bw = 300; c.textAlign = 'center'; c.font = `700 32px ${FONT}`;
    [['reload', '↻ 새로고침', W / 2 - bw - 15], ['exitvr', 'VR 나가기', W / 2 + 15]].forEach(([id, t, bx]) => {
      rr(c, bx, fy, bw, 70, 18); c.fillStyle = p.hover === id ? '#4a4a60' : '#30303e'; c.fill();
      c.fillStyle = '#fff'; c.fillText(t, bx + bw / 2, fy + 46); p.buttons.push({ id, x: bx, y: fy, w: bw, h: 70 });
    });
  } else {
    c.textAlign = 'center'; c.fillStyle = '#a9cfd0'; c.font = `400 28px ${FONT}`; c.fillText('클릭해서 선택 · 화살표 키나 오른쪽 아래 버튼으로 시선 이동', W / 2, fy + 40);
  }
  c.textAlign = 'left';
  p.commit();
}

function drawSys() {
  const p = P.sys, c = p.ctx, W = p.w, H = p.h; c.clearRect(0, 0, W, H);
  rr(c, 0, 0, W, H, 32); c.fillStyle = 'rgba(16,16,22,0.9)'; c.fill();
  c.fillStyle = '#fff'; c.font = `700 34px ${FONT}`; c.fillText('메뉴', 32, 56);
  c.fillStyle = brandGrad(c, 0, 0, W, 0); c.fillRect(32, 72, 90, 5);
  p.buttons = [];
  const items = [['main', '≡ 메인으로', true], ['reload', '↻ 새로고침', false], ['exitvr', 'VR 나가기', false]];
  const vr = renderer.xr.isPresenting;
  items.forEach(([id, t, prim], i) => {
    const x = 32, y = 100 + i * 120, w = W - 64, h = 96, dis = id === 'exitvr' && !vr;
    rr(c, x, y, w, h, 20);
    c.fillStyle = dis ? 'rgba(40,40,48,0.6)' : p.hover === id ? (prim ? brandGrad(c, x, y, x + w, y) : '#4a4a60') : prim ? BRAND.deep : '#30303e'; c.fill();
    c.fillStyle = dis ? '#6d6d7a' : '#fff'; c.font = `700 40px ${FONT}`; c.textAlign = 'center'; c.fillText(t, W / 2, y + 62); c.textAlign = 'left';
    if (!dis) p.buttons.push({ id, x, y, w, h });
  });
  p.commit();
}
function setMode(m) {
  mode = m; for (const hs of HS()) if (hs.holding) release(hs, true);
  rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0);
  world.visible = m === 'test'; lobby.visible = m === 'lobby';
  scene.background.set(m === 'lobby' ? 0x0d0d0f : 0xdfe3e8);
  if (!renderer.xr.isPresenting) { camera.position.copy(m === 'lobby' ? V3(0, 1.6, 0) : DESK_CAM.pos); desk.look.yaw = 0; desk.look.pitch = m === 'lobby' ? 0 : DESK_CAM.pitch; initDeskHands(); }
  history.replaceState(null, '', m === 'lobby' ? location.pathname : location.pathname + '#t1');
  drawLobby(); drawMenu(); drawSys();
}
function goLobby() { setMode('lobby'); }
function goTest(id) { setMode('test'); if (!task) startTask('T11'); }


// ---------------- model download (PC) ----------------
// Exports the code-built models as glTF binary (.glb) straight from the running scene, so modelers get the
// current sample geometry, sizes and screen layouts as reference. Units: metres, Y up.
const EXPORTS = [
  { file: 'monitor_boom', name: '모니터 붐 (스텝·투시·바이탈 화면)', obj: () => boom },
  { file: 'y_hub', name: 'Y-커넥터 허브', obj: () => yhub },
  { file: 'catheter', name: '카테터 (현재 삽입 상태의 튜브)', obj: () => catheterMesh },
  { file: 'introducer_sheath', name: '시스 (삽입구)', obj: () => sheath },
  { file: 'luer_connector', name: '심정지액 라인 커넥터 + 잠금 링', obj: () => connector },
  { file: 'inflation_syringe', name: '인플레이션 시린지', obj: () => syringe },
  { file: 'balloon_console', name: '풍선 콘솔 (화면 포함)', obj: () => cons.group },
  { file: 'infusion_pump', name: '주입 펌프', obj: () => pump },
  { file: 'instrument_tray', name: '기구 트레이', obj: () => tray },
  { file: 'table_patient', name: '수술대 + 환자·드레이프', obj: () => table },
  { file: 'surgical_light', name: '수술등', obj: () => surgLight },
  { file: 'room', name: '수술실 공간', obj: () => room },
];
const LAYOUT = { file: 'scene_layout', name: '전체 배치 (위 모델 전부, 실제 위치 그대로)' };
function exportable(src, recenter, label) {
  src.updateMatrixWorld(true);
  const saved = []; src.traverse((o) => { saved.push([o, o.userData]); o.userData = {}; });
  const c = src.clone(true);
  for (const [o, u] of saved) o.userData = u;
  c.traverse((o) => { if (o.isSprite) o.visible = false; });
  // bake the object's world transform, then optionally move it to the origin (bottom-centre) for single files
  src.matrixWorld.decompose(c.position, c.quaternion, c.scale);
  let k = 0; c.name = label;
  c.traverse((o) => { if (o !== c && !o.name) o.name = `${label}_${o.isMesh ? 'part' : 'grp'}${String(++k).padStart(2, '0')}`; });
  const wrap = new THREE.Group(); wrap.name = label; wrap.add(c);
  if (recenter) {
    const bb = new THREE.Box3().setFromObject(c); const ctr = bb.getCenter(new THREE.Vector3());
    c.position.sub(V3(ctr.x, bb.min.y, ctr.z));
  }
  return wrap;
}
function sizeMM(o) { const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); return [s.x, s.y, s.z].map((v) => Math.round(v * 1000)); }
async function toGLB(obj) {
  return new Promise((res, rej) => new GLTFExporter().parse(obj, (r) => res(r), rej, { binary: true, onlyVisible: true, maxTextureSize: 2048 }));
}
function saveBlob(buf, name) {
  const url = URL.createObjectURL(new Blob([buf], { type: 'model/gltf-binary' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
async function exportOne(file) {
  drawSteps(); drawConsole();
  let obj, name;
  if (file === LAYOUT.file) { obj = new THREE.Group(); for (const e of EXPORTS) obj.add(exportable(e.obj(), false, e.file)); obj.name = LAYOUT.file; name = LAYOUT.file; }
  else { const e = EXPORTS.find((x) => x.file === file); obj = exportable(e.obj(), true, e.file); name = e.file; }
  const buf = await toGLB(obj); return { buf, name: `hivelab_${name}.glb` };
}
function buildDownloadMenu() {
  const box = document.getElementById('dlList'); if (!box) return;
  box.innerHTML = '';
  for (const e of [...EXPORTS, LAYOUT]) {
    const b = document.createElement('button'); b.type = 'button';
    const mm = e.obj ? sizeMM(e.obj()) : null;
    b.innerHTML = `<b>${e.name}</b><span>${e.file}.glb${mm ? ` · ${mm[0]}×${mm[1]}×${mm[2]} mm` : ''}</span>`;
    b.addEventListener('click', async () => { b.disabled = true; try { const r = await exportOne(e.file); saveBlob(r.buf, r.name); } finally { b.disabled = false; } });
    box.appendChild(b);
  }
}
document.getElementById('dlBtn')?.addEventListener('click', () => { const d = document.getElementById('dl'); const open = d.classList.toggle('open'); if (open) buildDownloadMenu(); });
document.getElementById('dlClose')?.addEventListener('click', () => document.getElementById('dl').classList.remove('open'));

// ---------------- boot ----------------
async function boot() {
  try { await Promise.all([document.fonts.load(`700 40px "Noto Sans KR"`), document.fonts.load(`400 30px "Noto Sans KR"`), document.fonts.load(`900 40px Roboto`), document.fonts.load(`300 60px Roboto`)]); } catch (e) { }
  const loader = new GLTFLoader();
  const [l, r] = await Promise.all([loader.loadAsync('assets/left.glb'), loader.loadAsync('assets/right.glb')]);
  hands.left.visual = new Hand(l.scene, 'left', glove); scene.add(hands.left.visual.root);
  hands.right.visual = new Hand(r.scene, 'right', glove); scene.add(hands.right.visual.root);
  const q = (new URLSearchParams(location.search).get('task') || location.hash.slice(1)).toUpperCase();
  startTask(TASKS.some((t) => t.id === q) ? q : 'T11');
  drawMenu(); drawConsole(); drawSteps();
  setMode(q === 'T1' || TASKS.some((t) => t.id === q) ? 'test' : 'lobby');
  renderer.setAnimationLoop(loop);
  window.SIM = { exportOne, EXPORTS, hands, sim, startTask, TASKS, TESTS, goLobby, goTest, get mode() { return mode; }, camera, tryGrab, release, desk, scene, renderer, grabbables, A, OUT, S, portWorld, pressButton, P };
  document.getElementById('loading')?.remove();
}
boot();

// ---------------- enter VR ----------------
const enterBtn = document.getElementById('enterBtn'), skipBtn = document.getElementById('skipBtn'), xrMsg = document.getElementById('xrMsg'), overlay = document.getElementById('enter');
let xrOK = false;
if (navigator.xr) navigator.xr.isSessionSupported('immersive-vr').then((ok) => { xrOK = ok; if (!ok) xrMsg.textContent = '이 브라우저는 VR을 지원하지 않아요. 화면에서 미리보기로 체험할 수 있어요.'; });
else xrMsg.textContent = '이 브라우저는 VR을 지원하지 않아요. 화면에서 미리보기로 체험할 수 있어요.';
enterBtn?.addEventListener('click', async () => {
  audio();
  if (!xrOK) { overlay.style.display = 'none'; return; }
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    renderer.xr.setFoveation(1);
    await renderer.xr.setSession(session);
    overlay.style.display = 'none';
    camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0); drawLobby(); drawSys();
    session.addEventListener('end', () => { rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); camera.position.copy(mode === 'lobby' ? V3(0, 1.6, 0) : DESK_CAM.pos); setTimeout(() => { drawLobby(); drawSys(); }, 0); for (const hs of HS()) { hs.grip = hs.proxyGrip; hs.ray = hs.proxyRay; hs.source = null; } });
  } catch (e) { xrMsg.textContent = 'VR 시작 실패: ' + e.message; }
});
skipBtn?.addEventListener('click', () => { audio(); overlay.style.display = 'none'; });
// on-screen arrow pad (PC): hold to look up/down/left/right
document.querySelectorAll('#pad button').forEach((b) => {
  const k = b.dataset.k, on = (e) => { e.preventDefault(); desk.keys[k] = true; }, off = () => { desk.keys[k] = false; };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
});
document.getElementById('helpBtn')?.addEventListener('click', (e) => { const h = document.getElementById('help'); h.classList.toggle('min'); e.target.textContent = h.classList.contains('min') ? '도움말 열기' : '도움말 접기'; });
document.getElementById('ver').textContent = 'HIVELAB · VR 조작 테스트 ' + VERSION;
