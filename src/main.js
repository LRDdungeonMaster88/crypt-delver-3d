import * as THREE from 'three';
import { SoundEngine } from './audio.js';

// ---- Constants ----
const ARENA_HALF = 13.5;
const BEST_KEY = 'crypt_delver_3d_best_v1';

// ---- DOM ----
const canvas = document.getElementById('game-canvas');
const floatingLayer = document.getElementById('floating-layer');
const hud = document.getElementById('hud');
const overlay = document.getElementById('overlay');
const overlaySub = document.getElementById('overlay-sub');
const startBtn = document.getElementById('start-btn');
const finalStats = document.getElementById('final-stats');
const floorNumEl = document.getElementById('floor-num');
const hpTextEl = document.getElementById('hp-text');
const hpFillEl = document.getElementById('hp-fill');
const manaTextEl = document.getElementById('mana-text');
const manaFillEl = document.getElementById('mana-fill');
const goldEl = document.getElementById('gold');
const scoreEl = document.getElementById('score');
const enemiesLeftEl = document.getElementById('enemies-left');
const bannerEl = document.getElementById('banner');
const bossBarEl = document.getElementById('boss-bar');
const bossNameEl = document.getElementById('boss-name');
const bossFillEl = document.getElementById('boss-fill');
const finalFloorEl = document.getElementById('final-floor');
const finalGoldEl = document.getElementById('final-gold');
const finalBestEl = document.getElementById('final-best');
const muteBtn = document.getElementById('mute-btn');
const pauseBtn = document.getElementById('pause-btn');

// ---- Renderer / Scene / Camera ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0913);
scene.fog = new THREE.FogExp2(0x0d0a16, 0.019);

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.2, 120);
camera.position.set(0, 17, 15.5);
camera.lookAt(0, 0, 0);

// ---- Lighting ----
const hemi = new THREE.HemisphereLight(0x6e85c8, 0x261d18, 0.9);
scene.add(hemi);

const moonLight = new THREE.DirectionalLight(0x9fb8ff, 0.95);
moonLight.position.set(-14, 24, 12);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(1024, 1024);
moonLight.shadow.camera.near = 2;
moonLight.shadow.camera.far = 65;
const sc = 18;
moonLight.shadow.camera.left = -sc;
moonLight.shadow.camera.right = sc;
moonLight.shadow.camera.top = sc;
moonLight.shadow.camera.bottom = -sc;
scene.add(moonLight);

// ---- Procedural Dungeon Textures ----
function makeStoneFloorTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b1a22';
  ctx.fillRect(0, 0, 512, 512);

  const tiles = 4;
  const step = 512 / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const shade = 44 + Math.floor(Math.random() * 20);
      ctx.fillStyle = `rgb(${shade}, ${shade - 2}, ${shade + 7})`;
      ctx.fillRect(x * step + 5, y * step + 5, step - 10, step - 10);

      // Subtle cracks/moss
      if (Math.random() < 0.4) {
        ctx.fillStyle = 'rgba(54, 92, 62, 0.25)';
        ctx.fillRect(x * step + 6, y * step + 6, 22 + Math.random() * 34, 14 + Math.random() * 18);
      }
      ctx.strokeStyle = 'rgba(12, 10, 18, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x * step + 18, y * step + 12 + Math.random() * 30);
      ctx.lineTo(x * step + 65 + Math.random() * 35, y * step + 70 + Math.random() * 35);
      ctx.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(7, 7);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeWallTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181520';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 4;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : 32;
    for (let x = -offset; x < 256; x += 64) {
      const s = 48 + Math.floor(Math.random() * 20);
      ctx.fillStyle = `rgb(${s + 4}, ${s}, ${s + 10})`;
      ctx.fillRect(x + 3, r * rh + 3, 58, rh - 6);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const floorTex = makeStoneFloorTex();
const wallTex = makeWallTex();

const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88, metalness: 0.08 });
const trimMat = new THREE.MeshStandardMaterial({ color: 0x5c5368, roughness: 0.72, metalness: 0.18 });

// Floor
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(ARENA_HALF * 2, ARENA_HALF * 2),
  new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85, metalness: 0.06 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Walls + Torches
const torches = [];
function buildWalls() {
  const wallH = 3.1;
  const thick = 1.4;
  const span = ARENA_HALF * 2 + thick * 2;
  const configs = [
    { x: 0, z: -ARENA_HALF - thick / 2, w: span, d: thick },
    { x: 0, z: ARENA_HALF + thick / 2, w: span, d: thick, low: true }, // Lower front rim so camera always sees clearly
    { x: -ARENA_HALF - thick / 2, z: 0, w: thick, d: span },
    { x: ARENA_HALF + thick / 2, z: 0, w: thick, d: span },
  ];
  for (const cfg of configs) {
    const h = cfg.low ? 0.95 : wallH;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, h, cfg.d), wallMat);
    mesh.position.set(cfg.x, h / 2, cfg.z);
    mesh.castShadow = !cfg.low;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(cfg.w + 0.18, 0.24, cfg.d + 0.18), trimMat);
    cap.position.set(cfg.x, h + 0.08, cfg.z);
    scene.add(cap);
  }

  // Glowing corner + wall braziers
  const torchCoords = [
    [-8.5, -ARENA_HALF + 0.65],
    [0, -ARENA_HALF + 0.65],
    [8.5, -ARENA_HALF + 0.65],
    [-ARENA_HALF + 0.65, -4],
    [-ARENA_HALF + 0.65, 5],
    [ARENA_HALF - 0.65, -4],
    [ARENA_HALF - 0.65, 5],
  ];
  torchCoords.forEach(([x, z], idx) => {
    const group = new THREE.Group();
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.38, 1.35, 8),
      new THREE.MeshStandardMaterial({ color: 0x3a323e, metalness: 0.65, roughness: 0.4 })
    );
    stand.position.y = 0.68;
    group.add(stand);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.72, 7),
      new THREE.MeshBasicMaterial({ color: 0xff9d36 })
    );
    flame.position.y = 1.65;
    group.add(flame);

    // Only put real point lights on 4 key braziers for crisp perf everywhere
    let light = null;
    if (idx % 2 === 0 || idx === 1) {
      light = new THREE.PointLight(0xff9438, 22, 16, 1.4);
      light.position.y = 2.05;
      group.add(light);
    }

    group.position.set(x, 0, z);
    scene.add(group);
    torches.push({ flame, light, phase: Math.random() * Math.PI * 2 });
  });

  // Subtle floor rune ring in center
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.0, 2.35, 32),
    new THREE.MeshBasicMaterial({ color: 0x624d8f, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  scene.add(ring);
}
buildWalls();

// ---- Player Knight ----
const player = new THREE.Group();
const armorMat = new THREE.MeshStandardMaterial({ color: 0x9aa9c4, metalness: 0.78, roughness: 0.25 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x26293d, metalness: 0.4, roughness: 0.6 });
const capeMat = new THREE.MeshStandardMaterial({ color: 0xb82935, roughness: 0.85, side: THREE.DoubleSide });
const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc84a, metalness: 0.8, roughness: 0.25 });
const bladeMat = new THREE.MeshStandardMaterial({
  color: 0xdff6ff,
  emissive: 0x4de8ff,
  emissiveIntensity: 0.7,
  metalness: 0.85,
  roughness: 0.15,
});

const torso = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.98, 0.56), armorMat);
torso.position.y = 0.92;
torso.castShadow = true;
player.add(torso);

const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), armorMat);
head.position.y = 1.66;
head.castShadow = true;
player.add(head);

const visor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.1), new THREE.MeshBasicMaterial({ color: 0x4de8ff }));
visor.position.set(0, 1.68, 0.32);
player.add(visor);

const plume = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.55), capeMat);
plume.position.set(0, 2.06, -0.06);
player.add(plume);

const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.05), capeMat);
cape.position.set(0, 0.95, -0.34);
cape.rotation.x = 0.22;
player.add(cape);

// Shield (left hand)
const shield = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.76, 0.58), goldMat);
shield.position.set(-0.56, 0.96, 0.16);
shield.castShadow = true;
player.add(shield);

// Sword arm pivot (right hand)
const swordPivot = new THREE.Group();
swordPivot.position.set(0.5, 1.02, 0.15);
const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 1.65), bladeMat);
blade.position.set(0, 0, 0.9);
blade.castShadow = true;
swordPivot.add(blade);
const guard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.14), goldMat);
guard.position.set(0, 0, 0.15);
swordPivot.add(guard);
player.add(swordPivot);

// Glowing crescent slash VFX
const slashArc = new THREE.Mesh(
  new THREE.RingGeometry(1.15, 2.65, 20, 1, -Math.PI * 0.42, Math.PI * 0.84),
  new THREE.MeshBasicMaterial({ color: 0x7ef2ff, transparent: true, opacity: 0, side: THREE.DoubleSide })
);
slashArc.rotation.x = -Math.PI / 2;
slashArc.rotation.z = -Math.PI / 2;
slashArc.position.y = 0.98;
player.add(slashArc);

const playerGlow = new THREE.PointLight(0x4de8ff, 6, 8);
playerGlow.position.set(0, 1.4, 0.4);
player.add(playerGlow);

scene.add(player);

// ---- Dynamic Collections ----
const pillars = [];
const crates = [];
const enemies = [];
const projectiles = [];
const pickups = [];
const particles = [];
const floatNums = [];
let portal = null;

// ---- Helpers ----
const sound = new SoundEngine();
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const mouseNDC = new THREE.Vector2(0, 0);
const aimPoint = new THREE.Vector3(0, 0, 1);
let usingMouseAim = false;

function spawnParticles(pos, color, count = 10, speed = 7) {
  const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * speed * 1.4,
      Math.random() * speed * 0.9 + 2,
      (Math.random() - 0.5) * speed * 1.4
    );
    scene.add(mesh);
    particles.push({ mesh, vel, life: 0.35 + Math.random() * 0.25, max: 0.55 });
  }
}

function addFloatText(worldPos, text, color = '#ffffff') {
  const el = document.createElement('div');
  el.className = 'float-num';
  el.textContent = text;
  el.style.color = color;
  floatingLayer.appendChild(el);
  floatNums.push({ el, pos: worldPos.clone(), life: 0.65, max: 0.65 });
}

function showBanner(text, color = '#ffae42') {
  bannerEl.textContent = text;
  bannerEl.style.color = color;
  bannerEl.classList.add('show');
  bannerTimer = 2.0;
}

function resolveCircleObstacles(pos, radius) {
  // Arena walls
  const limit = ARENA_HALF - radius;
  pos.x = Math.max(-limit, Math.min(limit, pos.x));
  pos.z = Math.max(-limit, Math.min(limit, pos.z));
  // Pillars
  for (const p of pillars) {
    const dx = pos.x - p.x;
    const dz = pos.z - p.z;
    const minD = radius + p.r;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD * minD && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      pos.x = p.x + (dx / d) * minD;
      pos.z = p.z + (dz / d) * minD;
    }
  }
}

function clearFloor() {
  for (const p of pillars) scene.remove(p.mesh);
  for (const c of crates) scene.remove(c.mesh);
  for (const e of enemies) scene.remove(e.mesh);
  for (const pr of projectiles) scene.remove(pr.mesh);
  for (const pk of pickups) scene.remove(pk.mesh);
  if (portal) {
    scene.remove(portal);
    portal = null;
  }
  pillars.length = 0;
  crates.length = 0;
  enemies.length = 0;
  projectiles.length = 0;
  pickups.length = 0;
}

function spawnPillar(x, z) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.4, 1.9), trimMat);
  base.position.y = 0.2;
  const col = new THREE.Mesh(new THREE.BoxGeometry(1.45, 3.8, 1.45), wallMat);
  col.position.y = 2.1;
  col.castShadow = true;
  col.receiveShadow = true;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.35, 1.85), trimMat);
  cap.position.y = 4.0;
  g.add(base, col, cap);
  g.position.set(x, 0, z);
  scene.add(g);
  pillars.push({ mesh: g, x, z, r: 0.96 });
}

function spawnCrate(x, z) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 1.05, 1.05),
    new THREE.MeshStandardMaterial({ color: 0x7a4e2a, roughness: 0.85, metalness: 0.05 })
  );
  mesh.position.set(x, 0.525, z);
  mesh.rotation.y = (Math.random() - 0.5) * 0.4;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  crates.push({ mesh, x, z, hp: 1 });
}

function spawnPickup(x, z, type) {
  const mat =
    type === 'gold'
      ? new THREE.MeshStandardMaterial({ color: 0xffd44d, emissive: 0xffa619, emissiveIntensity: 0.9, metalness: 0.8, roughness: 0.2 })
      : new THREE.MeshStandardMaterial({ color: 0xff4560, emissive: 0xff193c, emissiveIntensity: 1.0, roughness: 0.2 });
  const geo = type === 'gold' ? new THREE.OctahedronGeometry(0.32, 0) : new THREE.DodecahedronGeometry(0.36, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, 0.65, z);
  scene.add(mesh);
  pickups.push({ mesh, type, phase: Math.random() * Math.PI * 2 });
}

function createEnemyMesh(type) {
  const g = new THREE.Group();
  if (type === 'stalker') {
    const bone = new THREE.MeshStandardMaterial({ color: 0xd9d2c4, roughness: 0.65 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.42), bone);
    body.position.y = 0.85;
    body.castShadow = true;
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.52), bone);
    skull.position.y = 1.56;
    skull.castShadow = true;
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b });
    const le = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.08), eyeMat);
    le.position.set(-0.12, 1.58, 0.25);
    const re = le.clone();
    re.position.x = 0.12;
    const sword = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.1), darkMat);
    sword.position.set(0.45, 0.9, 0.48);
    g.add(body, skull, le, re, sword);
  } else if (type === 'acolyte') {
    const robe = new THREE.MeshStandardMaterial({ color: 0x4b2473, roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.65, 7), robe);
    body.position.y = 0.82;
    body.castShadow = true;
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), robe);
    hood.position.y = 1.72;
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xd25eff })
    );
    orb.position.set(0.48, 1.25, 0.42);
    g.add(body, hood, orb);
  } else {
    // Golem or Boss
    const isBoss = type === 'boss';
    const scale = isBoss ? 1.55 : 1.05;
    const stone = new THREE.MeshStandardMaterial({
      color: isBoss ? 0x2d1a2e : 0x3b3545,
      roughness: 0.72,
      metalness: 0.35,
    });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.35 * scale, 1.35 * scale, 0.95 * scale), stone);
    torso.position.y = 1.2 * scale;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.72 * scale, 0.65 * scale, 0.72 * scale), stone);
    head.position.y = 2.15 * scale;
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.42 * scale, 0.42 * scale, 0.2 * scale),
      new THREE.MeshBasicMaterial({ color: isBoss ? 0xff4c29 : 0xff9b29 })
    );
    core.position.set(0, 1.22 * scale, 0.44 * scale);
    g.add(torso, head, core);
    if (isBoss) {
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.55, 5), goldMat);
      crown.position.y = 2.15 * scale + 0.7;
      g.add(crown);
    }
  }
  return g;
}

function spawnEnemy(type, x, z) {
  const mesh = createEnemyMesh(type);
  mesh.position.set(x, 0, z);
  scene.add(mesh);

  const floorScale = 1 + (floorNum - 1) * 0.16;
  const stats =
    type === 'stalker'
      ? { hp: Math.round(38 * floorScale), speed: 4.7, r: 0.65, dmg: 12, range: 1.6, cd: 0.9 }
      : type === 'acolyte'
      ? { hp: Math.round(32 * floorScale), speed: 3.1, r: 0.62, dmg: 14, range: 9.5, cd: 2.1 }
      : type === 'golem'
      ? { hp: Math.round(98 * floorScale), speed: 2.75, r: 0.98, dmg: 22, range: 1.95, cd: 1.45 }
      : { hp: Math.round(280 * floorScale), speed: 3.25, r: 1.35, dmg: 28, range: 2.5, cd: 1.35 };

  enemies.push({
    mesh,
    type,
    hp: stats.hp,
    maxHp: stats.hp,
    speed: stats.speed,
    r: stats.r,
    dmg: stats.dmg,
    range: stats.range,
    cd: stats.cd,
    attackTimer: 0.5 + Math.random() * 0.5,
    flash: 0,
    knock: new THREE.Vector3(),
  });
}

function spawnPortal() {
  if (portal) return;
  const g = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.TorusGeometry(1.45, 0.16, 12, 32),
    new THREE.MeshBasicMaterial({ color: 0x38e08e })
  );
  outer.rotation.x = Math.PI / 2;
  outer.position.y = 0.2;
  const inner = new THREE.Mesh(
    new THREE.CircleGeometry(1.38, 28),
    new THREE.MeshBasicMaterial({ color: 0x22ffc0, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.12;
  const light = new THREE.PointLight(0x38e08e, 18, 12);
  light.position.y = 1.1;
  g.add(outer, inner, light);
  scene.add(g);
  portal = g;
  sound.portal();
  showBanner('PORTAL OPEN — STEP IN', '#38e08e');
}

function buildFloor(num) {
  clearFloor();
  floorNum = num;
  floorNumEl.textContent = num;
  player.position.set(0, 0, 7.5);
  playerFacing = Math.PI;

  // Classic symmetric pillars
  const pillarCoords = [
    [-6, -5.5],
    [6, -5.5],
    [-6, 4.5],
    [6, 4.5],
  ];
  for (const [px, pz] of pillarCoords) spawnPillar(px, pz);

  // Scatter crates
  const crateSpots = [
    [-10.5, -9.5],
    [-9.2, -9.5],
    [10.2, -9.2],
    [10.4, 8.8],
    [-10.2, 8.5],
    [0, -9.8],
  ];
  for (const [cx, cz] of crateSpots) {
    if (Math.random() < 0.8) spawnCrate(cx, cz);
  }

  // Spawn enemies based on floor
  const isBossFloor = num % 3 === 0;
  if (isBossFloor) {
    spawnEnemy('boss', 0, -6.5);
    spawnEnemy('stalker', -8.5, -2.5);
    spawnEnemy('acolyte', 8.5, -2.5);
    bossBarEl.classList.remove('hidden');
    bossNameEl.textContent = `OBSIDIAN WARDEN · FLOOR ${num}`;
    showBanner(`BOSS FLOOR ${num}`, '#ff6a42');
  } else {
    bossBarEl.classList.add('hidden');
    const stalkers = 2 + Math.min(5, num);
    const acolytes = num >= 2 ? Math.min(3, Math.floor(num / 2) + 1) : 1;
    const golems = num >= 2 ? Math.min(2, Math.floor(num / 2)) : 0;

    const randSpot = () => {
      let x = 0;
      let z = 0;
      for (let t = 0; t < 16; t++) {
        x = (Math.random() - 0.5) * 21;
        z = -10.5 + Math.random() * 11;
        if (Math.hypot(x - player.position.x, z - player.position.z) > 6.5) break;
      }
      return [x, z];
    };
    for (let i = 0; i < stalkers; i++) spawnEnemy('stalker', ...randSpot());
    for (let i = 0; i < acolytes; i++) spawnEnemy('acolyte', ...randSpot());
    for (let i = 0; i < golems; i++) spawnEnemy('golem', ...randSpot());
    showBanner(`FLOOR ${num}`, '#ffae42');
  }
  updateHUD();
}

// ---- Game State ----
let mode = 'title'; // title | playing | paused | gameover
let bestScore = Number(localStorage.getItem(BEST_KEY) || 0);
let floorNum = 1;
let hp = 100;
let maxHp = 100;
let gold = 0;
let score = 0;
let playerFacing = Math.PI;
let slashTimer = 0;
let slashCd = 0;
let boltCd = 0;
let dashTimer = 0;
let dashCd = 0;
let invulnTimer = 0;
let hitstop = 0;
let shake = 0;
let bannerTimer = 0;
let elapsed = 0;
const dashDir = new THREE.Vector3();

const keys = {};

function updateHUD() {
  hpTextEl.textContent = `${Math.max(0, Math.round(hp))} / ${maxHp}`;
  hpFillEl.style.width = `${Math.max(0, (hp / maxHp) * 100)}%`;
  const manaReady = boltCd <= 0;
  manaTextEl.textContent = manaReady ? 'READY' : `${boltCd.toFixed(1)}s`;
  manaFillEl.style.width = `${Math.min(100, (1 - boltCd / 1.45) * 100)}%`;
  goldEl.textContent = gold;
  scoreEl.textContent = score.toLocaleString();
  enemiesLeftEl.textContent = enemies.length;

  const boss = enemies.find((e) => e.type === 'boss');
  if (boss) {
    bossBarEl.classList.remove('hidden');
    bossFillEl.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
  } else {
    bossBarEl.classList.add('hidden');
  }
}

function startGame() {
  sound.ensure();
  hp = maxHp;
  gold = 0;
  score = 0;
  slashTimer = 0;
  slashCd = 0;
  boltCd = 0;
  dashTimer = 0;
  dashCd = 0;
  invulnTimer = 0;
  shake = 0;
  mode = 'playing';
  buildFloor(1);
  overlay.classList.add('hidden');
  hud.classList.remove('hidden');
  finalStats.classList.add('hidden');
  pauseBtn.textContent = '⏸';
}

function togglePause() {
  if (mode === 'playing') {
    mode = 'paused';
    pauseBtn.textContent = '▶';
    overlaySub.textContent = 'Paused inside the crypt.';
    startBtn.textContent = 'RESUME';
    finalStats.classList.add('hidden');
    overlay.classList.remove('hidden');
  } else if (mode === 'paused') {
    mode = 'playing';
    pauseBtn.textContent = '⏸';
    overlay.classList.add('hidden');
  }
}

function gameOver() {
  mode = 'gameover';
  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem(BEST_KEY, String(bestScore));
  }
  finalFloorEl.textContent = floorNum;
  finalGoldEl.textContent = gold;
  finalBestEl.textContent = bestScore.toLocaleString();
  overlaySub.textContent = `Fallen on Floor ${floorNum}. The crypt awaits another delver.`;
  startBtn.textContent = 'DELVE AGAIN';
  finalStats.classList.remove('hidden');
  overlay.classList.remove('hidden');
}

function doSlash() {
  if (mode !== 'playing' || slashCd > 0) return;
  slashCd = 0.34;
  slashTimer = 0.18;
  sound.slash();

  const forward = new THREE.Vector3(Math.sin(playerFacing), 0, Math.cos(playerFacing));

  // Hit enemies in front arc
  let anyHit = false;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const toE = new THREE.Vector3().subVectors(e.mesh.position, player.position);
    toE.y = 0;
    const dist = toE.length();
    if (dist <= 3.1 + e.r) {
      toE.normalize();
      if (toE.dot(forward) > 0.18 || dist < 1.35) {
        const dmg = 26 + Math.floor(Math.random() * 10);
        damageEnemy(i, dmg, toE.multiplyScalar(9));
        anyHit = true;
      }
    }
  }
  // Hit crates
  for (let i = crates.length - 1; i >= 0; i--) {
    const c = crates[i];
    const toC = new THREE.Vector3(c.x - player.position.x, 0, c.z - player.position.z);
    if (toC.length() <= 3.0) {
      sound.crate();
      spawnParticles(new THREE.Vector3(c.x, 0.7, c.z), 0xa06a38, 12, 8);
      if (Math.random() < 0.45) spawnPickup(c.x, c.z, 'heal');
      else spawnPickup(c.x, c.z, 'gold');
      scene.remove(c.mesh);
      crates.splice(i, 1);
      score += 20;
    }
  }
  if (anyHit) {
    hitstop = 0.032;
    shake = Math.max(shake, 0.25);
  }
}

function doBolt() {
  if (mode !== 'playing' || boltCd > 0) return;
  boltCd = 1.45;
  sound.bolt();
  const dir = new THREE.Vector3(Math.sin(playerFacing), 0, Math.cos(playerFacing));
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0x4de8ff })
  );
  mesh.position.set(player.position.x + dir.x * 0.9, 1.0, player.position.z + dir.z * 0.9);
  scene.add(mesh);
  projectiles.push({ mesh, dir, speed: 17, fromPlayer: true, dmg: 32, life: 2.2 });
}

function doDash() {
  if (mode !== 'playing' || dashCd > 0) return;
  dashTimer = 0.17;
  dashCd = 0.85;
  invulnTimer = Math.max(invulnTimer, 0.26);
  sound.dash();
  const mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  if (mx !== 0 || mz !== 0) {
    dashDir.set(mx, 0, mz).normalize();
  } else {
    dashDir.set(Math.sin(playerFacing), 0, Math.cos(playerFacing));
  }
  spawnParticles(new THREE.Vector3(player.position.x, 0.8, player.position.z), 0x4de8ff, 8, 5);
}

function damageEnemy(idx, dmg, knockVec) {
  const e = enemies[idx];
  e.hp -= dmg;
  e.flash = 0.14;
  if (knockVec) e.knock.addScaledVector(knockVec, e.type === 'boss' ? 0.2 : e.type === 'golem' ? 0.45 : 1.0);
  sound.hit();
  spawnParticles(new THREE.Vector3(e.mesh.position.x, 1.1, e.mesh.position.z), 0xffae42, 8, 7);
  addFloatText(new THREE.Vector3(e.mesh.position.x, 2.2, e.mesh.position.z), `-${dmg}`, '#ffe082');

  if (e.hp <= 0) {
    const reward = e.type === 'boss' ? 500 : e.type === 'golem' ? 140 : 65;
    score += reward;
    spawnParticles(new THREE.Vector3(e.mesh.position.x, 1.1, e.mesh.position.z), 0xff5a36, 18, 10);
    const drops = e.type === 'boss' ? 5 : e.type === 'golem' ? 2 : 1;
    for (let d = 0; d < drops; d++) {
      spawnPickup(
        e.mesh.position.x + (Math.random() - 0.5) * 1.1,
        e.mesh.position.z + (Math.random() - 0.5) * 1.1,
        d === 0 && e.type !== 'stalker' && Math.random() < 0.45 ? 'heal' : 'gold'
      );
    }
    scene.remove(e.mesh);
    enemies.splice(idx, 1);
    if (enemies.length === 0) spawnPortal();
  }
  updateHUD();
}

function damagePlayer(amount) {
  if (invulnTimer > 0 || mode !== 'playing') return;
  hp -= amount;
  invulnTimer = 0.72;
  shake = 0.55;
  sound.playerHurt();
  addFloatText(new THREE.Vector3(player.position.x, 2.4, player.position.z), `-${amount}`, '#ff5c5c');
  spawnParticles(new THREE.Vector3(player.position.x, 1.0, player.position.z), 0xff3b3b, 12, 8);
  updateHUD();
  if (hp <= 0) gameOver();
}

// ---- Input ----
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    e.preventDefault();
    doDash();
  }
  if (e.code === 'KeyJ' || e.code === 'Enter') {
    if (mode === 'playing') doSlash();
  }
  if (e.code === 'KeyK' || e.code === 'KeyE') doBolt();
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (mode === 'playing' || mode === 'paused') togglePause();
  }
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});
canvas.addEventListener('pointermove', (e) => {
  mouseNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouseNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
  usingMouseAim = true;
});
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'playing') return;
  sound.ensure();
  if (e.button === 2) doBolt();
  else if (e.button === 0) doSlash();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

startBtn.addEventListener('click', () => {
  if (mode === 'paused') togglePause();
  else startGame();
});
pauseBtn.addEventListener('click', togglePause);
muteBtn.addEventListener('click', () => {
  const m = !sound.muted;
  sound.setMuted(m);
  muteBtn.textContent = m ? '🔇' : '🔊';
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Seed live attract-mode dungeon behind title screen
buildFloor(1);
bannerEl.classList.remove('show');

// ---- Main Loop ----
let lastTime = performance.now();
function step(dt) {
  elapsed += dt;

  // Flicker torches
  for (const t of torches) {
    const f = 0.88 + Math.sin(elapsed * 11 + t.phase) * 0.14 + Math.random() * 0.08;
    t.flame.scale.set(f * 0.95, f * 1.1, f * 0.95);
    if (t.light) t.light.intensity = 18 + Math.sin(elapsed * 9 + t.phase) * 4;
  }

  // Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt;
    pt.vel.y -= 18 * dt;
    pt.mesh.position.addScaledVector(pt.vel, dt);
    pt.mesh.material.opacity = Math.max(0, pt.life / pt.max);
    if (pt.life <= 0) {
      scene.remove(pt.mesh);
      particles.splice(i, 1);
    }
  }

  // Floating numbers
  for (let i = floatNums.length - 1; i >= 0; i--) {
    const fn = floatNums[i];
    fn.life -= dt;
    fn.pos.y += dt * 1.6;
    const p = fn.pos.clone().project(camera);
    fn.el.style.left = `${(p.x * 0.5 + 0.5) * window.innerWidth}px`;
    fn.el.style.top = `${(-p.y * 0.5 + 0.5) * window.innerHeight}px`;
    fn.el.style.opacity = Math.max(0, fn.life / fn.max);
    if (fn.life <= 0) {
      fn.el.remove();
      floatNums.splice(i, 1);
    }
  }

  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) bannerEl.classList.remove('show');
  }

  if (mode === 'title' || mode === 'gameover') {
    const angle = elapsed * 0.22;
    camera.position.set(Math.sin(angle) * 16.5, 14.5, Math.cos(angle) * 16.5);
    camera.lookAt(0, 1.0, 0);
    return;
  }

  if (mode === 'paused') return;

  if (hitstop > 0) {
    hitstop -= dt;
    return;
  }

  // Cooldowns
  slashCd = Math.max(0, slashCd - dt);
  boltCd = Math.max(0, boltCd - dt);
  dashCd = Math.max(0, dashCd - dt);
  invulnTimer = Math.max(0, invulnTimer - dt);
  player.visible = invulnTimer <= 0 || Math.floor(invulnTimer * 18) % 2 === 0;

  // Player movement
  if (dashTimer > 0) {
    dashTimer -= dt;
    player.position.addScaledVector(dashDir, 20.5 * dt);
  } else {
    const mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (mx !== 0 || mz !== 0) {
      const move = new THREE.Vector3(mx, 0, mz).normalize();
      player.position.addScaledVector(move, 7.6 * dt);
      if (!usingMouseAim) playerFacing = Math.atan2(move.x, move.z);
    }
  }
  resolveCircleObstacles(player.position, 0.56);

  if (usingMouseAim) {
    raycaster.setFromCamera(mouseNDC, camera);
    if (raycaster.ray.intersectPlane(groundPlane, aimPoint)) {
      playerFacing = Math.atan2(aimPoint.x - player.position.x, aimPoint.z - player.position.z);
    }
  }
  player.rotation.y = playerFacing;

  // Slash animation
  if (slashTimer > 0) {
    slashTimer -= dt;
    const t = 1 - slashTimer / 0.18;
    swordPivot.rotation.y = -1.4 + t * 2.8;
    slashArc.material.opacity = Math.sin(t * Math.PI) * 0.85;
    slashArc.scale.setScalar(0.92 + t * 0.16);
  } else {
    swordPivot.rotation.y = -0.3;
    slashArc.material.opacity = 0;
  }

  // Projectiles
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.life -= dt;
    pr.mesh.position.addScaledVector(pr.dir, pr.speed * dt);

    let hit = pr.life <= 0 || Math.abs(pr.mesh.position.x) > ARENA_HALF || Math.abs(pr.mesh.position.z) > ARENA_HALF;
    if (!hit) {
      for (const pl of pillars) {
        if (Math.hypot(pr.mesh.position.x - pl.x, pr.mesh.position.z - pl.z) < pl.r + 0.25) {
          hit = true;
          break;
        }
      }
    }
    if (!hit && pr.fromPlayer) {
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (Math.hypot(pr.mesh.position.x - e.mesh.position.x, pr.mesh.position.z - e.mesh.position.z) < e.r + 0.45) {
          damageEnemy(j, pr.dmg, pr.dir.clone().multiplyScalar(5));
          hit = true;
          break;
        }
      }
    } else if (!hit && !pr.fromPlayer) {
      if (Math.hypot(pr.mesh.position.x - player.position.x, pr.mesh.position.z - player.position.z) < 0.78) {
        damagePlayer(pr.dmg);
        hit = true;
      }
    }
    if (hit) {
      spawnParticles(pr.mesh.position, pr.fromPlayer ? 0x4de8ff : 0xd25eff, 6, 5);
      scene.remove(pr.mesh);
      projectiles.splice(i, 1);
    }
  }

  // Enemies AI
  for (const e of enemies) {
    const toP = new THREE.Vector3().subVectors(player.position, e.mesh.position);
    toP.y = 0;
    const dist = toP.length();
    const dir = dist > 0.01 ? toP.clone().divideScalar(dist) : new THREE.Vector3(0, 0, 1);

    e.mesh.rotation.y = Math.atan2(dir.x, dir.z);
    e.attackTimer = Math.max(0, e.attackTimer - dt);

    if (e.type === 'acolyte') {
      if (dist > 8.5) e.mesh.position.addScaledVector(dir, e.speed * dt);
      else if (dist < 4.8) e.mesh.position.addScaledVector(dir, -e.speed * 0.75 * dt);
      if (e.attackTimer <= 0) {
        e.attackTimer = e.cd;
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xd25eff })
        );
        orb.position.set(e.mesh.position.x, 1.1, e.mesh.position.z);
        scene.add(orb);
        projectiles.push({ mesh: orb, dir: dir.clone(), speed: 8.6, fromPlayer: false, dmg: e.dmg, life: 3.0 });
      }
    } else {
      if (dist > e.range * 0.75) {
        e.mesh.position.addScaledVector(dir, e.speed * dt);
      }
      if (dist <= e.range && e.attackTimer <= 0) {
        e.attackTimer = e.cd;
        damagePlayer(e.dmg);
      }
    }

    // Apply knockback decay
    e.mesh.position.addScaledVector(e.knock, dt);
    e.knock.multiplyScalar(Math.pow(0.06, dt));
    resolveCircleObstacles(e.mesh.position, e.r);

    // Hit flash
    if (e.flash > 0) {
      e.flash -= dt;
      e.mesh.scale.setScalar(1.08);
    } else {
      e.mesh.scale.setScalar(1.0);
    }
  }

  // Pickups
  for (let i = pickups.length - 1; i >= 0; i--) {
    const pk = pickups[i];
    pk.mesh.rotation.y += dt * 3;
    pk.mesh.position.y = 0.65 + Math.sin(elapsed * 4 + pk.phase) * 0.14;
    if (Math.hypot(pk.mesh.position.x - player.position.x, pk.mesh.position.z - player.position.z) < 1.35) {
      if (pk.type === 'gold') {
        gold += 10;
        score += 25;
        sound.coin();
        addFloatText(pk.mesh.position, '+10g', '#ffd44d');
      } else {
        hp = Math.min(maxHp, hp + 26);
        sound.heal();
        addFloatText(pk.mesh.position, '+26 HP', '#45ff98');
      }
      scene.remove(pk.mesh);
      pickups.splice(i, 1);
      updateHUD();
    }
  }

  // Portal
  if (portal) {
    portal.rotation.y += dt * 2.4;
    if (Math.hypot(player.position.x, player.position.z) < 1.5) {
      hp = Math.min(maxHp, hp + 25);
      score += 150 * floorNum;
      buildFloor(floorNum + 1);
    }
  }

  // Camera follow + shake
  shake = Math.max(0, shake - dt * 2.5);
  const sx = (Math.random() - 0.5) * shake;
  const sz = (Math.random() - 0.5) * shake;
  const targetCam = new THREE.Vector3(player.position.x * 0.55 + sx, 16.5, player.position.z * 0.55 + 14.5 + sz);
  camera.position.lerp(targetCam, Math.min(1, dt * 6));
  camera.lookAt(player.position.x * 0.5, 0.5, player.position.z * 0.5);

  updateHUD();
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  step(dt);
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
