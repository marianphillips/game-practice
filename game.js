import * as THREE from 'three';

// ---------- Tunables ----------
const ROAD_WIDTH = 12;
const LANES = [-4, 0, 4];
const BIKE_LIMIT = ROAD_WIDTH / 2 - 0.8;
const START_SPEED = 18; // metres per second
const MAX_SPEED_BASE = 32;
const MAX_SPEED_CAP = 55;
const ACCEL = 6;
const BRAKE = 22;
const STEER_SPEED = 9;
const SPAWN_Z = -160;
const DESPAWN_Z = 15;

// ---------- Renderer / scene ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const SKY = 0xf6bd60;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 60, 170);

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);

scene.add(new THREE.HemisphereLight(0xfff1d6, 0x8a5a44, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(-8, 20, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 50 });
scene.add(sun, sun.target);

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, ...extra });

// ---------- Ground, road and scenery ----------
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat(0xe9c46a));
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.01, -150);
ground.receiveShadow = true;
scene.add(ground);

const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, 400), mat(0x3d405b));
road.rotation.x = -Math.PI / 2;
road.position.set(0, 0, -150);
road.receiveShadow = true;
scene.add(road);

for (const side of [-1, 1]) {
  const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 400), mat(0xffffff));
  edge.rotation.x = -Math.PI / 2;
  edge.position.set(side * (ROAD_WIDTH / 2 - 0.3), 0.01, -150);
  scene.add(edge);
}

// Lane dashes are recycled as they pass the camera.
const dashes = [];
const dashGeo = new THREE.PlaneGeometry(0.25, 3);
const dashMat = mat(0xfefae0);
for (const x of [-2, 2]) {
  for (let z = DESPAWN_Z; z > SPAWN_Z - 20; z -= 8) {
    const d = new THREE.Mesh(dashGeo, dashMat);
    d.rotation.x = -Math.PI / 2;
    d.position.set(x, 0.01, z);
    scene.add(d);
    dashes.push(d);
  }
}

// Roadside scenery: cacti and rocks, recycled too.
function makeCactus() {
  const g = new THREE.Group();
  const green = mat(0x2a9d8f);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 3.2, 6), green);
  trunk.position.y = 1.6;
  g.add(trunk);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.2, 6), green);
    arm.position.set(s * 0.7, 1.6 + Math.random() * 0.8, 0);
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.6, 6), green);
    elbow.rotation.z = Math.PI / 2;
    elbow.position.set(s * 0.45, arm.position.y - 0.5, 0);
    g.add(arm, elbow);
  }
  g.traverse((m) => (m.castShadow = true));
  return g;
}
function makeRock() {
  const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8 + Math.random() * 1.2, 0), mat(0xc97b52));
  r.position.y = 0.4;
  r.rotation.set(Math.random(), Math.random(), Math.random());
  r.castShadow = true;
  const g = new THREE.Group();
  g.add(r);
  return g;
}
const scenery = [];
for (let z = DESPAWN_Z; z > SPAWN_Z - 20; z -= 9) {
  const item = Math.random() < 0.6 ? makeCactus() : makeRock();
  placeScenery(item, z);
  scene.add(item);
  scenery.push(item);
}
function placeScenery(item, z) {
  const side = Math.random() < 0.5 ? -1 : 1;
  item.position.set(side * (ROAD_WIDTH / 2 + 3 + Math.random() * 18), 0, z);
  item.rotation.y = Math.random() * Math.PI * 2;
}

// Distant mesas for a sense of place.
for (let i = 0; i < 9; i++) {
  const h = 10 + Math.random() * 18;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(8 + Math.random() * 8, 12 + Math.random() * 8, h, 7), mat(0xe76f51));
  m.position.set((Math.random() - 0.5) * 300, h / 2, -230 - Math.random() * 40);
  scene.add(m);
}

// ---------- Helpers ----------
const UP = new THREE.Vector3(0, 1, 0);
// A cylinder stretched between two points: handy for limbs and frame tubes.
function limb(a, b, radius, material) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 8), material);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  m.castShadow = true;
  return m;
}
const v = (x, y, z) => new THREE.Vector3(x, y, z);
function box(w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// ---------- Motorbike and rider ----------
// The bike faces -z. Everything is built from simple shapes so it stays light on phones.
function makeBikeAndRider() {
  const root = new THREE.Group(); // moves left/right
  const lean = new THREE.Group(); // tilts into turns
  root.add(lean);

  const paint = mat(0xe63946, { roughness: 0.4 });
  const black = mat(0x1d1d1d);
  const chrome = mat(0xcfd8dc, { metalness: 0.8, roughness: 0.3 });

  // Wheels
  const wheels = [];
  for (const z of [-0.85, 0.85]) {
    const w = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.12, 8, 16), black);
    tyre.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.2, 8), chrome);
    hub.rotation.z = Math.PI / 2;
    const spoke = box(0.05, 0.7, 0.05, chrome, 0, 0, 0);
    w.add(tyre, hub, spoke);
    w.position.set(0, 0.5, z);
    w.traverse((m) => (m.castShadow = true));
    lean.add(w);
    wheels.push(w);
  }

  // Frame, tank, seat, fork, bars
  lean.add(box(0.32, 0.35, 1.1, paint, 0, 0.85, -0.05)); // body
  const tank = box(0.42, 0.3, 0.6, paint, 0, 1.08, -0.35);
  tank.rotation.x = 0.15;
  lean.add(tank);
  lean.add(box(0.34, 0.12, 0.7, black, 0, 1.03, 0.3)); // seat
  lean.add(box(0.3, 0.2, 0.5, paint, 0, 0.98, 0.75)); // tail
  lean.add(limb(v(0, 0.5, -0.85), v(0, 1.3, -0.62), 0.05, chrome)); // fork
  lean.add(limb(v(-0.38, 1.33, -0.6), v(0.38, 1.33, -0.6), 0.035, black)); // handlebar
  const headlight = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), mat(0xfff3b0, { emissive: 0xfff3b0, emissiveIntensity: 0.8 }));
  headlight.position.set(0, 1.18, -0.78);
  lean.add(headlight);
  lean.add(limb(v(0.2, 0.55, 0.2), v(0.2, 0.7, 1.05), 0.06, chrome)); // exhaust
  lean.add(box(0.3, 0.06, 0.06, mat(0xff4d4d, { emissive: 0xff0000, emissiveIntensity: 0.6 }), 0, 1.05, 1.0)); // tail light

  // Rider: a woman in a teal jacket and helmet with a ponytail.
  const rider = new THREE.Group();
  lean.add(rider);
  const jacket = mat(0x2a9d8f);
  const jeans = mat(0x264653);
  const skin = mat(0xc68863);
  const boots = mat(0x3a2a22);
  const helmetMat = mat(0xfefae0, { roughness: 0.35 });
  const visor = mat(0x222244, { roughness: 0.1, metalness: 0.5 });
  const hair = mat(0x5a2e1a);

  const hip = v(0, 1.18, 0.3);
  const shoulder = v(0, 1.75, -0.05);
  // Torso leans forward over the tank, slightly narrower at the waist.
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.7, 8), jacket);
  torso.position.copy(hip).lerp(shoulder, 0.5);
  torso.quaternion.setFromUnitVectors(UP, new THREE.Vector3().subVectors(shoulder, hip).normalize());
  torso.scale.z = 0.75;
  torso.castShadow = true;
  rider.add(torso);
  rider.add(box(0.36, 0.14, 0.22, jeans, 0, 1.15, 0.32)); // hips on seat

  for (const s of [-1, 1]) {
    // Legs: hip -> knee -> foot peg
    const h = v(s * 0.13, 1.15, 0.3);
    const knee = v(s * 0.24, 1.05, -0.2);
    const foot = v(s * 0.2, 0.55, 0.1);
    rider.add(limb(h, knee, 0.08, jeans), limb(knee, foot, 0.07, jeans));
    rider.add(box(0.12, 0.12, 0.26, boots, foot.x, foot.y, foot.z - 0.05));
    // Arms: shoulder -> elbow -> handlebar grip
    const sh = v(s * 0.2, 1.7, -0.03);
    const elbow = v(s * 0.32, 1.45, -0.32);
    const hand = v(s * 0.33, 1.34, -0.6);
    rider.add(limb(sh, elbow, 0.06, jacket), limb(elbow, hand, 0.055, jacket));
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), black);
    glove.position.copy(hand);
    rider.add(glove);
  }

  // Head and helmet
  const neck = limb(v(0, 1.75, -0.07), v(0, 1.88, -0.15), 0.06, skin);
  rider.add(neck);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), helmetMat);
  helmet.position.set(0, 2.0, -0.2);
  helmet.castShadow = true;
  rider.add(helmet);
  const visorMesh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), visor);
  visorMesh.position.set(0, 2.0, -0.31);
  visorMesh.scale.set(0.8, 0.45, 0.5);
  rider.add(visorMesh);

  // Ponytail flows out from under the back of the helmet and swings while riding.
  const ponytail = new THREE.Group();
  ponytail.position.set(0, 1.95, -0.02);
  const tailSegs = [];
  let parent = ponytail;
  const scrunchie = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.03, 6, 10), paint);
  ponytail.add(scrunchie);
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group();
    const piece = new THREE.Mesh(new THREE.SphereGeometry(0.085 - i * 0.012, 8, 6), hair);
    piece.scale.set(1, 1, 1.9);
    piece.position.z = 0.09;
    piece.castShadow = true;
    seg.add(piece);
    seg.position.z = i === 0 ? 0.02 : 0.13;
    parent.add(seg);
    tailSegs.push(seg);
    parent = seg;
  }
  rider.add(ponytail);

  root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { root, lean, wheels, rider, tailSegs };
}

const bike = makeBikeAndRider();
scene.add(bike.root);

// ---------- Traffic and coins ----------
const CAR_COLORS = [0x457b9d, 0xf1faee, 0x8ecae6, 0xffb703, 0x6a4c93, 0x90be6d];
function makeCar() {
  const g = new THREE.Group();
  const color = CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];
  const body = mat(color, { roughness: 0.5 });
  const glass = mat(0x1b263b, { roughness: 0.1 });
  const black = mat(0x1d1d1d);
  g.add(box(2.0, 0.7, 4.0, body, 0, 0.65, 0));
  g.add(box(1.7, 0.6, 2.0, glass, 0, 1.25, 0.3));
  g.add(box(1.75, 0.08, 2.05, body, 0, 1.58, 0.3));
  for (const x of [-0.95, 0.95]) for (const z of [-1.3, 1.3]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 10), black);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.38, z);
    g.add(w);
  }
  for (const x of [-0.7, 0.7]) g.add(box(0.35, 0.15, 0.05, mat(0xff3b3b, { emissive: 0xff0000, emissiveIntensity: 0.5 }), x, 0.8, 2.01));
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  g.userData = { halfW: 1.0, halfL: 2.0, speed: 0 };
  return g;
}

const coinGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.1, 14);
const coinMat = mat(0xffd166, { metalness: 0.6, roughness: 0.3, emissive: 0x7a5200, emissiveIntensity: 0.4 });
function makeCoin() {
  const c = new THREE.Mesh(coinGeo, coinMat);
  c.rotation.x = Math.PI / 2;
  c.castShadow = true;
  return c;
}

let cars = [];
let coins = [];

// ---------- Input ----------
const input = { left: false, right: false, brake: false };
const keyMap = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake' };
window.addEventListener('keydown', (e) => {
  if (keyMap[e.code]) { input[keyMap[e.code]] = true; e.preventDefault(); }
  if ((e.code === 'Enter' || e.code === 'Space') && state !== 'playing') startGame();
});
window.addEventListener('keyup', (e) => { if (keyMap[e.code]) input[keyMap[e.code]] = false; });

function bindHold(id, key) {
  const el = document.getElementById(id);
  const on = (e) => { e.preventDefault(); input[key] = true; el.classList.add('active'); el.setPointerCapture?.(e.pointerId); };
  const off = () => { input[key] = false; el.classList.remove('active'); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('lostpointercapture', off);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
bindHold('btn-left', 'left');
bindHold('btn-right', 'right');
bindHold('btn-brake', 'brake');

// ---------- Game state ----------
const hud = {
  distance: document.getElementById('distance'),
  coins: document.getElementById('coins'),
  speed: document.getElementById('speed'),
};
const overlay = document.getElementById('overlay');
const titleEl = document.getElementById('title');
const messageEl = document.getElementById('message');
const startBtn = document.getElementById('start');
startBtn.addEventListener('click', startGame);

let state = 'menu'; // menu | playing | crashed
let speed = 0;
let distance = 0;
let coinCount = 0;
let bikeX = 0;
let steerVel = 0;
let nextCarAt = 0;
let nextCoinAt = 0;
let crashTimer = 0;
let best = Number(localStorage.getItem('motorun-best') || 0);

function clearWorld() {
  for (const c of cars) scene.remove(c);
  for (const c of coins) scene.remove(c);
  cars = [];
  coins = [];
}

function startGame() {
  clearWorld();
  speed = START_SPEED;
  distance = 0;
  coinCount = 0;
  bikeX = 0;
  steerVel = 0;
  nextCarAt = 40;
  nextCoinAt = 20;
  bike.root.position.set(0, 0, 0);
  bike.root.rotation.set(0, 0, 0);
  bike.lean.rotation.set(0, 0, 0);
  state = 'playing';
  overlay.classList.remove('show');
}

function crash() {
  state = 'crashed';
  crashTimer = 0;
  const metres = Math.floor(distance);
  const score = metres + coinCount * 25;
  const newBest = score > best;
  if (newBest) { best = score; localStorage.setItem('motorun-best', String(best)); }
  setTimeout(() => {
    titleEl.textContent = 'Crashed!';
    messageEl.innerHTML = `You rode <b>${metres} m</b> and grabbed <b>${coinCount}</b> coins.<br>Score: <b>${score}</b>${newBest ? ' &mdash; new best!' : `<br>Best: ${best}`}`;
    startBtn.textContent = 'Ride again';
    overlay.classList.add('show');
  }, 900);
}

function spawnCar() {
  const car = makeCar();
  const lane = LANES[Math.floor(Math.random() * LANES.length)];
  car.position.set(lane + (Math.random() - 0.5) * 0.6, 0, SPAWN_Z);
  car.userData.speed = 8 + Math.random() * 8; // cars drive the same way, slower than you
  // Avoid stacking cars on top of each other.
  if (cars.some((c) => Math.abs(c.position.x - car.position.x) < 2.5 && Math.abs(c.position.z - SPAWN_Z) < 14)) return;
  scene.add(car);
  cars.push(car);
}

function spawnCoins() {
  const lane = LANES[Math.floor(Math.random() * LANES.length)];
  for (let i = 0; i < 5; i++) {
    const c = makeCoin();
    c.position.set(lane, 0.9, SPAWN_Z - i * 3);
    scene.add(c);
    coins.push(c);
  }
}

// ---------- Main loop ----------
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3();
let wheelSpin = 0;
let debugCam = false;

function update(dt, t) {
  if (state === 'playing') {
    const maxSpeed = Math.min(MAX_SPEED_CAP, MAX_SPEED_BASE + distance / 120);
    if (input.brake) speed = Math.max(8, speed - BRAKE * dt);
    else speed = Math.min(maxSpeed, speed + ACCEL * dt);

    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    steerVel += (steer * STEER_SPEED - steerVel) * Math.min(1, dt * 8);
    bikeX = THREE.MathUtils.clamp(bikeX + steerVel * dt, -BIKE_LIMIT, BIKE_LIMIT);
    distance += speed * dt;

    if (distance > nextCarAt) { spawnCar(); nextCarAt = distance + Math.max(10, 32 - distance / 150) + Math.random() * 12; }
    if (distance > nextCoinAt) { spawnCoins(); nextCoinAt = distance + 50 + Math.random() * 40; }
  } else if (state === 'crashed') {
    crashTimer += dt;
    speed = Math.max(0, speed - 30 * dt);
  }

  const move = speed * dt;

  // Scroll the world toward the camera.
  for (const d of dashes) { d.position.z += move; if (d.position.z > DESPAWN_Z) d.position.z -= DESPAWN_Z - (SPAWN_Z - 20) + 4; }
  for (const s of scenery) { s.position.z += move; if (s.position.z > DESPAWN_Z) placeScenery(s, s.position.z - (DESPAWN_Z - (SPAWN_Z - 20)) - 5); }

  for (let i = cars.length - 1; i >= 0; i--) {
    const c = cars[i];
    c.position.z += move - c.userData.speed * dt;
    if (c.position.z > DESPAWN_Z || c.position.z < SPAWN_Z - 60) { scene.remove(c); cars.splice(i, 1); continue; }
    if (state === 'playing' && Math.abs(c.position.x - bikeX) < c.userData.halfW + 0.3 && Math.abs(c.position.z) < c.userData.halfL + 0.9) crash();
  }

  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.position.z += move;
    c.rotation.z = t * 4;
    if (c.position.z > DESPAWN_Z) { scene.remove(c); coins.splice(i, 1); continue; }
    if (state === 'playing' && Math.abs(c.position.x - bikeX) < 0.9 && Math.abs(c.position.z) < 1.0) {
      coinCount++;
      scene.remove(c);
      coins.splice(i, 1);
    }
  }

  // Bike pose
  bike.root.position.x = bikeX;
  wheelSpin += (speed * dt) / 0.5;
  for (const w of bike.wheels) w.rotation.x = -wheelSpin;
  if (state === 'crashed') {
    bike.lean.rotation.z = THREE.MathUtils.lerp(bike.lean.rotation.z, Math.sign(steerVel || 1) * -1.4, Math.min(1, dt * 4));
    bike.root.rotation.y += dt * 2 * Math.max(0, 1 - crashTimer);
  } else {
    const targetLean = -steerVel * 0.06;
    bike.lean.rotation.z += (targetLean - bike.lean.rotation.z) * Math.min(1, dt * 8);
    bike.lean.position.y = Math.sin(t * 18) * 0.01 * (speed / 30); // road buzz
  }
  bike.tailSegs.forEach((seg, i) => {
    seg.rotation.y = Math.sin(t * 9 - i * 0.8) * 0.25 * (speed / 30) + steerVel * 0.03;
    seg.rotation.x = 0.15 + Math.sin(t * 7 - i) * 0.08;
  });

  // Camera follows from behind.
  if (!debugCam) {
  camera.position.x += (bikeX * 0.6 - camera.position.x) * Math.min(1, dt * 4);
  camera.position.y = 3.4;
  camera.position.z = 7.5;
  camTarget.set(bikeX * 0.8, 1.2, -8);
  camera.lookAt(camTarget);
  camera.fov = 60 + (speed - START_SPEED) * 0.3;
  camera.updateProjectionMatrix();
  }

  sun.position.set(bikeX - 8, 20, 6);
  sun.target.position.set(bikeX, 0, 0);

  hud.distance.textContent = `${Math.floor(distance)} m`;
  hud.coins.textContent = String(coinCount);
  hud.speed.textContent = `${Math.round(speed * 3.6)} km/h`;
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Portrait phones need a wider view to see the lanes.
  camera.zoom = w < h ? 0.75 : 1;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

camera.position.set(0, 3.4, 7.5);
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  update(dt, clock.elapsedTime);
  renderer.render(scene, camera);
});

// Handy for debugging in the console.
window.motoRun = {
  start: startGame,
  get state() { return state; },
  // Look at the bike from any angle: motoRun.lookFrom(3, 1.6, -2)
  lookFrom(x, y, z) { debugCam = true; camera.position.set(bikeX + x, y, z); camera.lookAt(bikeX, 1.2, 0); },
  followCam() { debugCam = false; },
};
