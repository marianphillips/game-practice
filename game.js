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
    // Arms: left hand on the grip, right arm stretched forward holding the blaster.
    const sh = v(s * 0.2, 1.7, -0.03);
    const elbow = s < 0 ? v(-0.32, 1.45, -0.32) : v(0.32, 1.6, -0.35);
    const hand = s < 0 ? v(-0.33, 1.34, -0.6) : v(0.3, 1.62, -0.72);
    rider.add(limb(sh, elbow, 0.06, jacket), limb(elbow, hand, 0.055, jacket));
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), black);
    glove.position.copy(hand);
    rider.add(glove);
  }

  // Blaster in her right hand. Its glow colour shows the current weapon.
  const gun = new THREE.Group();
  gun.position.set(0.3, 1.66, -0.75);
  const gunGlow = mat(0x7ae582, { emissive: 0x7ae582, emissiveIntensity: 0.9 });
  gun.add(box(0.1, 0.12, 0.34, black, 0, 0, -0.05));
  gun.add(box(0.07, 0.07, 0.2, gunGlow, 0, 0.02, -0.3));
  gun.add(box(0.07, 0.16, 0.08, black, 0, -0.1, 0.06));
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff3b0 }));
  muzzle.position.set(0, 0.02, -0.45);
  muzzle.visible = false;
  gun.add(muzzle);
  rider.add(gun);

  // Shield bubble, shown while the shield pickup is active.
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x4cc9f0, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  shield.position.set(0, 1.1, 0);
  shield.scale.set(0.7, 0.85, 1.05);
  shield.visible = false;
  root.add(shield);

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

  root.traverse((m) => { if (m.isMesh && m !== shield && m !== muzzle) m.castShadow = true; });
  shield.castShadow = false;
  muzzle.castShadow = false;
  return { root, lean, wheels, rider, tailSegs, gunGlow, muzzle, shield };
}

const bike = makeBikeAndRider();
scene.add(bike.root);

// ---------- Weapons ----------
// Every weapon but the pistol runs on ammo from pickups; when it runs out you're back to the pistol.
const WEAPONS = {
  pistol: { name: 'Blaster', color: 0x7ae582, rate: 0.26, damage: 1, speed: 80, ammo: Infinity, spread: [0] },
  spread: { name: 'Spread Shot', color: 0xf72585, rate: 0.34, damage: 1, speed: 75, ammo: 30, spread: [-0.12, 0, 0.12] },
  rapid: { name: 'Rapid Fire', color: 0xffd166, rate: 0.08, damage: 1, speed: 95, ammo: 120, spread: [0] },
  rocket: { name: 'Rockets', color: 0xff6b35, rate: 0.55, damage: 6, speed: 55, ammo: 10, spread: [0], splash: 4.5 },
};
const PICKUP_TYPES = ['spread', 'rapid', 'rocket', 'shield'];
const PICKUP_COLORS = { spread: 0xf72585, rapid: 0xffd166, rocket: 0xff6b35, shield: 0x4cc9f0 };
const PICKUP_LABELS = { spread: 'S', rapid: 'R', rocket: 'M', shield: '+' };

// ---------- Traffic, obstacles and coins ----------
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
  g.userData = { kind: 'car', hp: 3, halfW: 1.0, halfL: 2.0, speed: 8 + Math.random() * 8, points: 100, flashMats: [body], color };
  return g;
}

function makeBarrel() {
  const g = new THREE.Group();
  const red = mat(0xd62828, { roughness: 0.6 });
  const band = mat(0xfefae0);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.3, 10), red);
  b.position.y = 0.65;
  const r1 = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.12, 10), band);
  r1.position.y = 0.9;
  g.add(b, r1);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  g.userData = { kind: 'barrel', hp: 1, halfW: 0.6, halfL: 0.6, speed: 0, points: 50, flashMats: [red], color: 0xff6b35, explosive: true };
  return g;
}

function makeRoadblock() {
  const g = new THREE.Group();
  const white = mat(0xfefae0);
  const orange = mat(0xf77f00);
  g.add(box(3.4, 0.5, 0.3, white, 0, 0.9, 0));
  for (let i = -1; i <= 1; i++) g.add(box(0.45, 0.52, 0.32, orange, i * 1.1, 0.9, 0));
  for (const x of [-1.4, 1.4]) g.add(box(0.15, 1.0, 0.15, white, x, 0.5, 0));
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  g.userData = { kind: 'roadblock', hp: 2, halfW: 1.7, halfL: 0.4, speed: 0, points: 75, flashMats: [white, orange], color: 0xf77f00 };
  return g;
}

// Boulders can't be shot: bullets bounce off, so you have to steer around them.
const rockMat = mat(0x8d6e63, { roughness: 1 });
const rockDark = mat(0x6d4c41, { roughness: 1 });
function makeBoulder() {
  const g = new THREE.Group();
  const big = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 0), rockMat);
  big.position.y = 1.0;
  big.scale.set(1, 0.8, 0.9);
  big.rotation.set(Math.random(), Math.random(), Math.random());
  const small = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 0), rockDark);
  small.position.set((Math.random() < 0.5 ? -1 : 1) * 0.9, 0.5, 0.4);
  small.rotation.set(Math.random(), Math.random(), Math.random());
  g.add(big, small);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  g.userData = { kind: 'rock', unbreakable: true, hp: Infinity, halfW: 1.4, halfL: 1.1, speed: 0, points: 0, flashMats: [], color: 0x8d6e63 };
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

// A glowing crate with a letter on each side.
const labelTextures = {};
function labelTexture(type) {
  if (labelTextures[type]) return labelTextures[type];
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#' + PICKUP_COLORS[type].toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 58, 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(PICKUP_LABELS[type], 32, 35);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (labelTextures[type] = tex);
}
function makePickup(type) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ map: labelTexture(type), emissive: PICKUP_COLORS[type], emissiveIntensity: 0.35 }),
  );
  m.castShadow = true;
  m.userData = { type };
  return m;
}

let enemies = [];
let coins = [];
let pickups = [];
let bullets = [];
let particles = [];

// ---------- Effects ----------
const particleGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
function explode(pos, color, size = 1) {
  const count = Math.round(14 * size);
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(particleGeo, new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0x444444 : i % 3 === 1 ? 0xffd166 : color, transparent: true }));
    m.position.copy(pos);
    m.position.y += 0.8;
    const a = Math.random() * Math.PI * 2;
    const s = (4 + Math.random() * 8) * size;
    m.userData = { vx: Math.cos(a) * s, vy: 4 + Math.random() * 8 * size, vz: Math.sin(a) * s, life: 0.7 + Math.random() * 0.4, age: 0, spin: Math.random() * 10 };
    scene.add(m);
    particles.push(m);
  }
  const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.9 }));
  flash.position.copy(pos);
  flash.position.y += 1;
  flash.userData = { flash: true, life: 0.3, age: 0, size: 2.5 * size };
  scene.add(flash);
  particles.push(flash);
}

const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true });
function sparks(pos) {
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(particleGeo, sparkMat.clone());
    m.scale.setScalar(0.35);
    m.position.copy(pos);
    m.userData = { vx: (Math.random() - 0.5) * 8, vy: 2 + Math.random() * 4, vz: 4 + Math.random() * 6, life: 0.3, age: 0, spin: 12 };
    scene.add(m);
    particles.push(m);
  }
}

const popLayer = document.getElementById('popups');
const projVec = new THREE.Vector3();
function popup(text, worldPos, cls = '') {
  projVec.copy(worldPos).project(camera);
  const el = document.createElement('div');
  el.className = 'pop ' + cls;
  el.textContent = text;
  el.style.left = `${(projVec.x * 0.5 + 0.5) * window.innerWidth}px`;
  el.style.top = `${(-projVec.y * 0.5 + 0.5) * window.innerHeight}px`;
  popLayer.appendChild(el);
  setTimeout(() => el.remove(), 1000);
}
function banner(text, cls = '') {
  const el = document.createElement('div');
  el.className = 'banner ' + cls;
  el.textContent = text;
  popLayer.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

let shake = 0;

// ---------- Input ----------
const input = { left: false, right: false, brake: false, fire: false };
const keyMap = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'brake', KeyS: 'brake', Space: 'fire', ArrowUp: 'fire', KeyW: 'fire', KeyJ: 'fire',
};
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
  if (e.code === 'Enter') {
    if (state === 'paused') resume();
    else if (state !== 'playing') startGame();
    return;
  }
  if (keyMap[e.code]) { input[keyMap[e.code]] = true; e.preventDefault(); }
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
bindHold('btn-fire', 'fire');

// ---------- Game state ----------
const hud = {
  score: document.getElementById('score'),
  combo: document.getElementById('combo'),
  speed: document.getElementById('speed'),
  weapon: document.getElementById('weapon'),
  weaponName: document.getElementById('weapon-name'),
  ammo: document.getElementById('ammo'),
};
const overlay = document.getElementById('overlay');
const titleEl = document.getElementById('title');
const messageEl = document.getElementById('message');
const startBtn = document.getElementById('start');
const restartBtn = document.getElementById('restart');
const pauseBtn = document.getElementById('btn-pause');
startBtn.addEventListener('click', () => (state === 'paused' ? resume() : startGame()));
restartBtn.addEventListener('click', startGame);
pauseBtn.addEventListener('click', togglePause);

let state = 'menu'; // menu | playing | paused | crashed
let speed = 0;
let distance = 0;
let points = 0;
let coinCount = 0;
let kills = 0;
let bikeX = 0;
let steerVel = 0;
let nextEnemyAt = 0;
let nextCoinAt = 0;
let nextPickupAt = 0;
let crashTimer = 0;
let weapon = 'pistol';
let ammo = Infinity;
let fireCooldown = 0;
let muzzleTimer = 0;
let combo = 0;
let comboTimer = 0;
let shieldOn = false;
let graceTimer = 0;
let best = Number(localStorage.getItem('motorun-best') || 0);

const score = () => Math.floor(distance) + points;
const multiplier = () => Math.min(5, 1 + Math.floor(combo / 3));

function releaseInput() {
  for (const k in input) input[k] = false;
  document.querySelectorAll('.ctrl.active').forEach((el) => el.classList.remove('active'));
}

function pause() {
  if (state !== 'playing') return;
  state = 'paused';
  releaseInput();
  titleEl.textContent = 'Paused';
  messageEl.innerHTML = `Score: <b>${score()}</b> &middot; ${Math.floor(distance)} m`;
  startBtn.textContent = 'Resume';
  restartBtn.hidden = false;
  overlay.classList.add('show');
  pauseBtn.classList.add('hidden');
}

function resume() {
  if (state !== 'paused') return;
  state = 'playing';
  overlay.classList.remove('show');
  pauseBtn.classList.remove('hidden');
}

function togglePause() {
  if (state === 'playing') pause();
  else if (state === 'paused') resume();
}

// Pause automatically if the player switches apps or tabs.
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('blur', pause);

function clearWorld() {
  for (const list of [enemies, coins, pickups, bullets, particles]) for (const o of list) scene.remove(o);
  enemies = []; coins = []; pickups = []; bullets = []; particles = [];
  popLayer.innerHTML = '';
}

function setWeapon(name) {
  weapon = name;
  ammo = WEAPONS[name].ammo;
  bike.gunGlow.color.setHex(WEAPONS[name].color);
  bike.gunGlow.emissive.setHex(WEAPONS[name].color);
  hud.weapon.style.borderColor = '#' + WEAPONS[name].color.toString(16).padStart(6, '0');
}

function startGame() {
  clearWorld();
  speed = START_SPEED;
  distance = 0; points = 0; coinCount = 0; kills = 0;
  bikeX = 0; steerVel = 0;
  nextEnemyAt = 40; nextCoinAt = 20; nextPickupAt = 120;
  combo = 0; comboTimer = 0; fireCooldown = 0;
  shieldOn = false;
  graceTimer = 0;
  bike.shield.visible = false;
  setWeapon('pistol');
  bike.root.position.set(0, 0, 0);
  bike.root.rotation.set(0, 0, 0);
  bike.lean.rotation.set(0, 0, 0);
  state = 'playing';
  releaseInput();
  overlay.classList.remove('show');
  restartBtn.hidden = true;
  pauseBtn.classList.remove('hidden');
}

function crash() {
  state = 'crashed';
  crashTimer = 0;
  shake = 1;
  explode(new THREE.Vector3(bikeX, 0, 0), 0xe63946, 0.8);
  const final = score();
  const newBest = final > best;
  if (newBest) { best = final; localStorage.setItem('motorun-best', String(best)); }
  setTimeout(() => {
    titleEl.textContent = 'Wiped out!';
    messageEl.innerHTML =
      `<b>${Math.floor(distance)} m</b> ridden &middot; <b>${kills}</b> blasted &middot; <b>${coinCount}</b> coins<br>` +
      `Score: <b>${final}</b>${newBest ? ' &mdash; new best!' : `<br>Best: ${best}`}`;
    startBtn.textContent = 'Ride again';
    restartBtn.hidden = true;
    pauseBtn.classList.add('hidden');
    overlay.classList.add('show');
  }, 1100);
}

function laneFree(x, z, gap) {
  return !enemies.some((c) => Math.abs(c.position.x - x) < 2.6 && Math.abs(c.position.z - z) < gap);
}

const nearestLane = () => LANES.reduce((a, b) => (Math.abs(b - bikeX) < Math.abs(a - bikeX) ? b : a));

function spawnRocks() {
  // Usually drop a boulder right in your lane, so camping in one lane doesn't work.
  const lane = Math.random() < 0.6 ? nearestLane() : LANES[Math.floor(Math.random() * LANES.length)];
  const lanes = [lane];
  // Further along, rocks sometimes block two lanes and leave one gap.
  if (distance > 600 && Math.random() < 0.35) lanes.push(LANES.filter((l) => l !== lane)[Math.floor(Math.random() * 2)]);
  for (const l of lanes) {
    if (!laneFree(l, SPAWN_Z, 14)) continue;
    const r = makeBoulder();
    r.position.set(l, 0, SPAWN_Z);
    scene.add(r);
    enemies.push(r);
  }
}

function spawnEnemy() {
  if (distance > 150 && Math.random() < Math.min(0.4, 0.2 + distance / 8000)) { spawnRocks(); return; }
  const r = Math.random();
  const e = r < 0.6 ? makeCar() : r < 0.85 ? makeBarrel() : makeRoadblock();
  const lane = LANES[Math.floor(Math.random() * LANES.length)];
  e.position.set(lane + (e.userData.kind === 'car' ? (Math.random() - 0.5) * 0.6 : 0), 0, SPAWN_Z);
  if (!laneFree(e.position.x, SPAWN_Z, 14)) return;
  // Barrels sometimes come in a pair across two lanes.
  if (e.userData.kind === 'barrel' && Math.random() < 0.4) {
    const other = LANES.filter((l) => l !== lane)[Math.floor(Math.random() * 2)];
    const b2 = makeBarrel();
    b2.position.set(other, 0, SPAWN_Z);
    scene.add(b2);
    enemies.push(b2);
  }
  scene.add(e);
  enemies.push(e);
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

function spawnPickup() {
  const type = PICKUP_TYPES[Math.floor(Math.random() * PICKUP_TYPES.length)];
  const p = makePickup(type);
  const lane = LANES[Math.floor(Math.random() * LANES.length)];
  p.position.set(lane, 1.1, SPAWN_Z - 10);
  scene.add(p);
  pickups.push(p);
}

function fire() {
  const w = WEAPONS[weapon];
  for (const angle of w.spread) {
    const b = new THREE.Mesh(
      w.splash ? new THREE.CylinderGeometry(0.12, 0.12, 0.8, 6) : new THREE.BoxGeometry(0.12, 0.12, 0.9),
      new THREE.MeshBasicMaterial({ color: w.color }),
    );
    if (w.splash) b.rotation.x = Math.PI / 2;
    b.position.set(bikeX + 0.3, 1.25, -1.4);
    b.rotation.y = -angle;
    b.userData = { vx: Math.sin(angle) * w.speed, vz: -Math.cos(angle) * w.speed, damage: w.damage, splash: w.splash || 0, color: w.color };
    scene.add(b);
    bullets.push(b);
  }
  muzzleTimer = 0.05;
  if (ammo !== Infinity) {
    ammo -= 1;
    if (ammo <= 0) { setWeapon('pistol'); banner('Out of ammo'); }
  }
}

function damage(e, amount) {
  if (e.userData.unbreakable) return;
  e.userData.hp -= amount;
  for (const m of e.userData.flashMats) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 0.8; }
  e.userData.flashTimer = 0.08;
  if (e.userData.hp <= 0 && !e.userData.dead) destroy(e);
}

function destroy(e) {
  e.userData.dead = true;
  kills++;
  combo++;
  comboTimer = 3;
  const gained = e.userData.points * multiplier();
  points += gained;
  const isBig = e.userData.kind === 'car' || e.userData.explosive;
  explode(e.position, e.userData.color, isBig ? 1.2 : 0.7);
  shake = Math.max(shake, isBig ? 0.5 : 0.25);
  popup(`+${gained}`, e.position.clone().setY(2), multiplier() > 1 ? 'hot' : '');
  if (combo > 1 && combo % 3 === 0) banner(`Combo x${multiplier()}!`, 'combo');
  // Wrecked cars drop coins.
  if (e.userData.kind === 'car') {
    for (let i = 0; i < 3; i++) {
      const c = makeCoin();
      c.position.set(e.position.x + (i - 1) * 0.9, 0.9, e.position.z);
      scene.add(c);
      coins.push(c);
    }
  }
  // Exploding barrels hurt anything nearby, so they can set off chain reactions.
  if (e.userData.explosive) setTimeout(() => splash(e.position.clone(), 4), 60);
}

function splash(pos, radius) {
  for (const o of enemies) {
    if (o.userData.dead) continue;
    if (Math.hypot(o.position.x - pos.x, o.position.z - pos.z) < radius + o.userData.halfW) damage(o, 6);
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

    graceTimer -= dt;
    fireCooldown -= dt;
    if (input.fire && fireCooldown <= 0) { fire(); fireCooldown = WEAPONS[weapon].rate; }

    if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) combo = 0; }

    if (distance > nextEnemyAt) { spawnEnemy(); nextEnemyAt = distance + Math.max(9, 28 - distance / 150) + Math.random() * 12; }
    if (distance > nextCoinAt) { spawnCoins(); nextCoinAt = distance + 50 + Math.random() * 40; }
    if (distance > nextPickupAt) { spawnPickup(); nextPickupAt = distance + 220 + Math.random() * 160; }
  } else if (state === 'crashed') {
    crashTimer += dt;
    speed = Math.max(0, speed - 30 * dt);
  }

  const move = speed * dt;

  // Scroll the world toward the camera.
  for (const d of dashes) { d.position.z += move; if (d.position.z > DESPAWN_Z) d.position.z -= DESPAWN_Z - (SPAWN_Z - 20) + 4; }
  for (const s of scenery) { s.position.z += move; if (s.position.z > DESPAWN_Z) placeScenery(s, s.position.z - (DESPAWN_Z - (SPAWN_Z - 20)) - 5); }

  // Bullets fly forward and hit the first thing in their path.
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    const u = b.userData;
    b.position.x += u.vx * dt;
    b.position.z += u.vz * dt;
    let hit = null;
    for (const e of enemies) {
      if (e.userData.dead) continue;
      if (Math.abs(e.position.x - b.position.x) < e.userData.halfW + 0.15 && Math.abs(e.position.z - b.position.z) < e.userData.halfL + 0.6) { hit = e; break; }
    }
    if (hit) {
      if (u.splash) { explode(b.position.clone().setY(0), u.color, 0.9); shake = Math.max(shake, 0.4); splash(b.position, u.splash); }
      else if (hit.userData.unbreakable) sparks(b.position);
      else damage(hit, u.damage);
      if (hit.userData.unbreakable && !hit.userData.warned && hit.position.z > -70) {
        hit.userData.warned = true;
        popup("Can't shoot rocks!", hit.position.clone().setY(2.6), 'close');
      }
    }
    if (hit || b.position.z < SPAWN_Z - 20) { scene.remove(b); bullets.splice(i, 1); }
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const u = e.userData;
    e.position.z += move - u.speed * dt;
    if (u.flashTimer > 0) {
      u.flashTimer -= dt;
      if (u.flashTimer <= 0) for (const m of u.flashMats) { m.emissive.setHex(0x000000); m.emissiveIntensity = 1; }
    }
    if (u.dead || e.position.z > DESPAWN_Z || e.position.z < SPAWN_Z - 60) { scene.remove(e); enemies.splice(i, 1); continue; }
    if (state !== 'playing') continue;
    const dx = Math.abs(e.position.x - bikeX);
    if (dx < u.halfW + 0.3 && Math.abs(e.position.z) < u.halfL + 0.9) {
      if (graceTimer > 0) continue;
      if (shieldOn) {
        shieldOn = false;
        bike.shield.visible = false;
        graceTimer = 1;
        shake = Math.max(shake, 0.5);
        if (!u.unbreakable) destroy(e);
        banner('Shield down!');
      } else crash();
    } else if (!u.nearMissed && e.position.z > u.halfL + 0.9 && dx < u.halfW + 1.3) {
      // Close call bonus for slipping past something.
      u.nearMissed = true;
      points += 25;
      popup('Close call +25', new THREE.Vector3(bikeX, 2.4, 0), 'close');
    }
  }

  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.position.z += move;
    c.rotation.z = t * 4;
    if (c.position.z > DESPAWN_Z) { scene.remove(c); coins.splice(i, 1); continue; }
    if (state === 'playing' && Math.abs(c.position.x - bikeX) < 0.9 && Math.abs(c.position.z) < 1.0) {
      coinCount++;
      points += 25;
      scene.remove(c);
      coins.splice(i, 1);
    }
  }

  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.position.z += move;
    p.position.y = 1.1 + Math.sin(t * 4) * 0.2;
    p.rotation.y = t * 2;
    p.rotation.x = 0.3;
    if (p.position.z > DESPAWN_Z) { scene.remove(p); pickups.splice(i, 1); continue; }
    if (state === 'playing' && Math.abs(p.position.x - bikeX) < 1.1 && Math.abs(p.position.z) < 1.1) {
      const type = p.userData.type;
      if (type === 'shield') { shieldOn = true; bike.shield.visible = true; banner('Shield!', 'shield'); }
      else { setWeapon(type); banner(WEAPONS[type].name + '!', 'weapon'); }
      scene.remove(p);
      pickups.splice(i, 1);
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    const u = p.userData;
    u.age += dt;
    const k = u.age / u.life;
    if (u.flash) {
      p.scale.setScalar(0.5 + k * u.size);
      p.material.opacity = 0.9 * (1 - k);
      p.position.z += move;
    } else {
      u.vy -= 25 * dt;
      p.position.x += u.vx * dt;
      p.position.y = Math.max(0.15, p.position.y + u.vy * dt);
      p.position.z += u.vz * dt + move;
      p.rotation.x += u.spin * dt;
      p.rotation.y += u.spin * dt;
      p.material.opacity = 1 - k;
    }
    if (k >= 1) { scene.remove(p); p.material.dispose(); particles.splice(i, 1); }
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
  muzzleTimer -= dt;
  bike.muzzle.visible = muzzleTimer > 0;
  if (bike.shield.visible) bike.shield.material.opacity = 0.16 + Math.sin(t * 6) * 0.06;

  // Camera follows from behind, with a little shake on explosions.
  if (!debugCam) {
    shake = Math.max(0, shake - dt * 2);
    const sx = (Math.random() - 0.5) * shake * 0.6;
    const sy = (Math.random() - 0.5) * shake * 0.6;
    camera.position.x += (bikeX * 0.6 - camera.position.x) * Math.min(1, dt * 4);
    camera.position.x += sx;
    camera.position.y = 3.4 + sy;
    camera.position.z = 7.5;
    camTarget.set(bikeX * 0.8, 1.2, -8);
    camera.lookAt(camTarget);
    camera.fov = 60 + (speed - START_SPEED) * 0.3;
    camera.updateProjectionMatrix();
  }

  sun.position.set(bikeX - 8, 20, 6);
  sun.target.position.set(bikeX, 0, 0);

  hud.score.textContent = String(score());
  hud.combo.textContent = `x${multiplier()}`;
  hud.combo.parentElement.classList.toggle('hot', multiplier() > 1);
  hud.speed.textContent = `${Math.round(speed * 3.6)} km/h`;
  hud.weaponName.textContent = WEAPONS[weapon].name;
  hud.ammo.textContent = ammo === Infinity ? '∞' : String(ammo);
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
  if (state !== 'paused') update(dt, clock.elapsedTime);
  renderer.render(scene, camera);
});

// Handy for debugging in the console.
window.motoRun = {
  start: startGame,
  pause,
  resume,
  spawnRocks,
  get state() { return state; },
  get stats() { return { score: score(), kills, coins: coinCount, weapon, ammo, shield: shieldOn }; },
  give(type) { if (type === 'shield') { shieldOn = true; bike.shield.visible = true; } else setWeapon(type); },
  // Look at the bike from any angle: motoRun.lookFrom(3, 1.6, -2)
  lookFrom(x, y, z) { debugCam = true; camera.position.set(bikeX + x, y, z); camera.lookAt(bikeX, 1.2, 0); },
  followCam() { debugCam = false; },
};
