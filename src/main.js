import * as THREE from 'three';
import { FLOORS, RELICS } from './levels.js';
import { SoundEngine } from './audio.js';

const SAVE_KEY = 'iron_and_ash_save_v1';
function loadSave() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
  } catch {
    return {};
  }
}
const save = loadSave();
if (typeof save.unlocked !== 'number') save.unlocked = 0;
if (!save.cleared) save.cleared = {};
const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));

// ---- DOM ----
const canvas = document.getElementById('game-canvas');
const floatLayer = document.getElementById('floating-layer');
const hud = document.getElementById('hud');
const menuOverlay = document.getElementById('menu-overlay');
const floorList = document.getElementById('floor-list');
const relicOverlay = document.getElementById('relic-overlay');
const relicCards = document.getElementById('relic-cards');
const hudFloor = document.getElementById('hud-floor');
const hpFill = document.getElementById('hp-fill');
const stamFill = document.getElementById('stam-fill');
const flaskCountEl = document.getElementById('flask-count');
const soulsEl = document.getElementById('souls-count');
const foesEl = document.getElementById('foes-left');
const bossUI = document.getElementById('boss-ui');
const bossTitle = document.getElementById('boss-title');
const bossFill = document.getElementById('boss-fill');
const bannerEl = document.getElementById('banner');
const muteBtn = document.getElementById('mute-btn');
const resetBtn = document.getElementById('reset-btn');
const menuBtn = document.getElementById('menu-btn');

// ---- Renderer / Scene ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x14100e);
scene.fog = new THREE.FogExp2(0x161210, 0.022);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.2, 120);

const hemi = new THREE.HemisphereLight(0xb8a38d, 0x3b2d24, 1.05);
scene.add(hemi);
const keyLight = new THREE.DirectionalLight(0xe6cfb0, 1.25);
keyLight.position.set(-14, 24, 14);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
const sc = 20;
keyLight.shadow.camera.left = -sc;
keyLight.shadow.camera.right = sc;
keyLight.shadow.camera.top = sc;
keyLight.shadow.camera.bottom = -sc;
scene.add(keyLight);

// ---- Procedural Textures ----
function makeFlagstoneTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1c1816';
  ctx.fillRect(0, 0, 512, 512);
  const n = 4;
  const sz = 512 / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const s = 68 + Math.floor(Math.random() * 26);
      ctx.fillStyle = `rgb(${s}, ${s - 4}, ${s - 8})`;
      ctx.fillRect(x * sz + 4, y * sz + 4, sz - 8, sz - 8);
      // Surface grain & wear
      for (let g = 0; g < 180; g++) {
        const gx = x * sz + 5 + Math.random() * (sz - 10);
        const gy = y * sz + 5 + Math.random() * (sz - 10);
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,235,210,0.08)';
        ctx.fillRect(gx, gy, 3, 3);
      }
      // Subtle bevel
      ctx.strokeStyle = 'rgba(255,235,210,0.14)';
      ctx.strokeRect(x * sz + 5, y * sz + 5, sz - 10, sz - 10);
      // Occasional hairline crack
      if (Math.random() < 0.55) {
        ctx.strokeStyle = 'rgba(15,10,8,0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x * sz + 22, y * sz + 14 + Math.random() * 35);
        ctx.lineTo(x * sz + 88, y * sz + 82 + Math.random() * 30);
        ctx.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(7, 7);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBrickTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#14100e';
  ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 6; r++) {
    const h = 256 / 6;
    const off = (r % 2) * 32;
    for (let x = -off; x < 256; x += 64) {
      const s = 54 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${s + 4}, ${s}, ${s - 4})`;
      ctx.fillRect(x + 2, r * h + 2, 60, h - 4);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const floorMat = new THREE.MeshStandardMaterial({ map: makeFlagstoneTex(), roughness: 0.88, metalness: 0.08 });
const wallMat = new THREE.MeshStandardMaterial({ map: makeBrickTex(), roughness: 0.9, metalness: 0.06 });
const ironMat = new THREE.MeshStandardMaterial({ color: 0x3a3634, roughness: 0.45, metalness: 0.78 });
const steelMat = new THREE.MeshStandardMaterial({ color: 0xbab3aa, roughness: 0.28, metalness: 0.85 });
const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a15a, roughness: 0.35, metalness: 0.72 });
const clothMat = new THREE.MeshStandardMaterial({ color: 0x7d2620, roughness: 0.92, side: THREE.DoubleSide });

// Ash motes
const moteCount = 90;
const motePos = new Float32Array(moteCount * 3);
for (let i = 0; i < moteCount; i++) {
  motePos[i * 3] = (Math.random() - 0.5) * 32;
  motePos[i * 3 + 1] = Math.random() * 7;
  motePos[i * 3 + 2] = (Math.random() - 0.5) * 32;
}
const moteGeo = new THREE.BufferGeometry();
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
scene.add(new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: 0xffb36b, size: 0.14, transparent: true, opacity: 0.55 })));

// ---- Player Knight ----
const player = new THREE.Group();
const pTorso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.0, 0.54), ironMat);
pTorso.position.y = 0.92;
pTorso.castShadow = true;
const pPauldronL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.58), steelMat);
pPauldronL.position.set(-0.5, 1.3, 0);
const pPauldronR = pPauldronL.clone();
pPauldronR.position.x = 0.5;
const pHelm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.58, 0.56), steelMat);
pHelm.position.y = 1.72;
pHelm.castShadow = true;
const pVisor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.08), new THREE.MeshBasicMaterial({ color: 0x100b0a }));
pVisor.position.set(0, 1.72, 0.28);
const pCape = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.15), clothMat);
pCape.position.set(0, 0.9, -0.32);
pCape.rotation.x = 0.22;
const pShield = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.62), brassMat);
pShield.position.set(-0.56, 0.95, 0.18);
pShield.castShadow = true;
const swordPivot = new THREE.Group();
swordPivot.position.set(0.52, 1.0, 0.16);
const pBlade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 1.72), steelMat);
pBlade.position.set(0, 0, 0.92);
pBlade.castShadow = true;
const pGuard = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.12), brassMat);
pGuard.position.set(0, 0, 0.14);
swordPivot.add(pBlade, pGuard);

const slashArc = new THREE.Mesh(
  new THREE.RingGeometry(1.1, 2.75, 22, 1, -Math.PI * 0.45, Math.PI * 0.9),
  new THREE.MeshBasicMaterial({ color: 0xffd7a3, transparent: true, opacity: 0, side: THREE.DoubleSide })
);
slashArc.rotation.x = -Math.PI / 2;
slashArc.rotation.z = -Math.PI / 2;
slashArc.position.y = 1.0;

const parryRing = new THREE.Mesh(
  new THREE.TorusGeometry(1.15, 0.07, 8, 24),
  new THREE.MeshBasicMaterial({ color: 0xffc861, transparent: true, opacity: 0 })
);
parryRing.rotation.x = Math.PI / 2;
parryRing.position.y = 1.05;

player.add(pTorso, pPauldronL, pPauldronR, pHelm, pVisor, pCape, pShield, swordPivot, slashArc, parryRing);
scene.add(player);

// ---- Scene Groups ----
const roomGroup = new THREE.Group();
scene.add(roomGroup);
let pillars = [];
let spikes = [];
let kegs = [];
let torches = [];
let enemies = [];
let projectiles = [];
let particles = [];
let floatNums = [];
let portal = null;

// ---- Stats & State ----
const sound = new SoundEngine();
let mode = 'menu'; // menu | playing | relic | dead | victory
let floorIdx = 0;
let arenaHalf = 13.5;

const stats = {
  maxHp: 100, hp: 100,
  maxStam: 100, stam: 100, stamRegen: 26,
  maxFlask: 2, flasks: 2,
  dmgMult: 1, lifesteal: 0, armor: 0, parryWindow: 0.22, shoveDmg: 10,
  souls: 0,
};
function resetStats() {
  stats.maxHp = 100; stats.hp = 100;
  stats.maxStam = 100; stats.stam = 100; stats.stamRegen = 26;
  stats.maxFlask = 2; stats.flasks = 2;
  stats.dmgMult = 1; stats.lifesteal = 0; stats.armor = 0;
  stats.parryWindow = 0.22; stats.shoveDmg = 10;
  stats.souls = 0;
}

let facing = Math.PI;
let comboStep = 0;
let comboWindow = 0;
let slashCd = 0;
let slashAnim = 0;
let parryTimer = 0;
let parryCd = 0;
let shoveCd = 0;
let stamDelay = 0;
let rollTimer = 0;
let rollCd = 0;
let invuln = 0;
let hitstop = 0;
let shake = 0;
let bannerTimer = 0;
let elapsed = 0;
const rollDir = new THREE.Vector3();

const keys = {};
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const mouseNDC = new THREE.Vector2();
const aimPt = new THREE.Vector3();
let mouseAim = false;

function showBanner(text, color = '#c9a15a', dur = 2.2) {
  bannerEl.textContent = text;
  bannerEl.style.color = color;
  bannerEl.classList.add('show');
  bannerTimer = dur;
}

function addFloat(pos, text, color = '#f3e2c7') {
  const el = document.createElement('div');
  el.className = 'float-num';
  el.textContent = text;
  el.style.color = color;
  floatLayer.appendChild(el);
  floatNums.push({ el, pos: pos.clone(), life: 0.72, max: 0.72 });
}

function spawnBurst(pos, color, count = 10, spd = 7) {
  const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    const vel = new THREE.Vector3((Math.random() - 0.5) * spd * 1.4, Math.random() * spd + 2, (Math.random() - 0.5) * spd * 1.4);
    scene.add(mesh);
    particles.push({ mesh, vel, life: 0.35 + Math.random() * 0.25, max: 0.55 });
  }
}

function clearRoom() {
  while (roomGroup.children.length) roomGroup.remove(roomGroup.children[0]);
  for (const e of enemies) scene.remove(e.mesh);
  for (const pr of projectiles) scene.remove(pr.mesh);
  if (portal) { scene.remove(portal); portal = null; }
  pillars = []; spikes = []; kegs = []; torches = [];
  enemies = []; projectiles = [];
}

function resolveWalls(pos, r) {
  const lim = arenaHalf - r;
  pos.x = Math.max(-lim, Math.min(lim, pos.x));
  pos.z = Math.max(-lim, Math.min(lim, pos.z));
  for (const p of pillars) {
    const dx = pos.x - p.x;
    const dz = pos.z - p.z;
    const min = r + p.r;
    const d2 = dx * dx + dz * dz;
    if (d2 < min * min && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      pos.x = p.x + (dx / d) * min;
      pos.z = p.z + (dz / d) * min;
    }
  }
}

function createEnemyMesh(type) {
  const g = new THREE.Group();
  if (type === 'stalker') {
    const bone = new THREE.MeshStandardMaterial({ color: 0xc2b8a8, roughness: 0.72 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.95, 0.42), bone);
    body.position.y = 0.85; body.castShadow = true;
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), bone);
    skull.position.y = 1.56; skull.castShadow = true;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.15), ironMat);
    blade.position.set(0.44, 0.92, 0.5);
    g.add(body, skull, blade);
  } else if (type === 'acolyte') {
    const robe = new THREE.MeshStandardMaterial({ color: 0x3b2a29, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.7, 7), robe);
    body.position.y = 0.85; body.castShadow = true;
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), robe);
    hood.position.y = 1.76;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff7b29 }));
    lamp.position.set(0.45, 1.25, 0.4);
    g.add(body, hood, lamp);
  } else {
    const isBoss = type === 'warden' || type === 'sovereign';
    const sc = type === 'sovereign' ? 1.55 : type === 'warden' ? 1.4 : 1.1;
    const armor = new THREE.MeshStandardMaterial({
      color: type === 'sovereign' ? 0x261714 : 0x3d3531,
      roughness: 0.55, metalness: 0.65,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.25 * sc, 1.35 * sc, 0.9 * sc), armor);
    body.position.y = 1.15 * sc; body.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.66 * sc, 0.64 * sc, 0.66 * sc), armor);
    head.position.y = 2.08 * sc;
    const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.38 * sc, 0.38 * sc, 2.0 * sc), type === 'sovereign' ? brassMat : ironMat);
    hammer.position.set(0.85 * sc, 1.15 * sc, 0.5 * sc);
    g.add(body, head, hammer);
    if (isBoss) {
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.45 * sc, 0.6 * sc, 5), brassMat);
      crown.position.y = 2.55 * sc;
      g.add(crown);
    }
  }
  // Red telegraph ring on floor
  const tele = new THREE.Mesh(
    new THREE.RingGeometry(0.8, 1.9, 24),
    new THREE.MeshBasicMaterial({ color: 0xd93829, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  tele.rotation.x = -Math.PI / 2;
  tele.position.y = 0.14;
  g.add(tele);
  g.userData.tele = tele;
  return g;
}

function buildFloor(idx) {
  clearRoom();
  floorIdx = idx;
  const f = FLOORS[idx];
  arenaHalf = f.arenaHalf;
  scene.background.setHex(f.fog);
  scene.fog.color.setHex(f.fog);
  floorMat.color.setHex(f.floorTint);

  // Floor
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(arenaHalf * 2, arenaHalf * 2), floorMat);
  fl.rotation.x = -Math.PI / 2;
  fl.receiveShadow = true;
  roomGroup.add(fl);

  // Walls
  const t = 1.4;
  const span = arenaHalf * 2 + t * 2;
  [
    { x: 0, z: -arenaHalf - t / 2, w: span, d: t, h: 3.4 },
    { x: 0, z: arenaHalf + t / 2, w: span, d: t, h: 0.9 },
    { x: -arenaHalf - t / 2, z: 0, w: t, d: span, h: 3.4 },
    { x: arenaHalf + t / 2, z: 0, w: t, d: span, h: 3.4 },
  ].forEach((cfg) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d), wallMat);
    m.position.set(cfg.x, cfg.h / 2, cfg.z);
    m.castShadow = cfg.h > 1.5;
    m.receiveShadow = true;
    roomGroup.add(m);
  });

  // Braziers
  [[-arenaHalf + 1.1, -arenaHalf + 1.1], [arenaHalf - 1.1, -arenaHalf + 1.1], [-arenaHalf + 1.1, 2], [arenaHalf - 1.1, 2]].forEach(([x, z]) => {
    const g = new THREE.Group();
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 1.5, 8), ironMat);
    stand.position.y = 0.75;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.75, 6), new THREE.MeshBasicMaterial({ color: 0xff8c2b }));
    flame.position.y = 1.85;
    const light = new THREE.PointLight(0xff8c38, 22, 18, 1.4);
    light.position.y = 2.2;
    g.add(stand, flame, light);
    g.position.set(x, 0, z);
    roomGroup.add(g);
    torches.push({ flame, light, phase: Math.random() * 6 });
  });

  // Pillars
  for (const [px, pz] of f.pillars) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.6, 4.1, 1.6), wallMat);
    col.position.set(px, 2.05, pz);
    col.castShadow = true;
    col.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.35, 1.95), ironMat);
    cap.position.set(px, 4.05, pz);
    roomGroup.add(col, cap);
    pillars.push({ x: px, z: pz, r: 1.0 });
  }

  // Spike traps (periodic cycle!)
  for (const [sx, sz] of f.spikes) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 2.6), ironMat);
    base.position.set(sx, 0.06, sz);
    const tips = new THREE.Group();
    for (let ox = -0.8; ox <= 0.85; ox += 0.8) {
      for (let oz = -0.8; oz <= 0.85; oz += 0.8) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.05, 4), steelMat);
        sp.position.set(ox, 0.5, oz);
        tips.add(sp);
      }
    }
    tips.position.set(sx, -0.7, sz);
    roomGroup.add(base, tips);
    spikes.push({ x: sx, z: sz, tips, phase: Math.random() * 5, active: false });
  }

  // Explosive oil kegs
  for (const [kx, kz] of f.kegs) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.48, 1.15, 10),
      new THREE.MeshStandardMaterial({ color: 0x7c2218, roughness: 0.72 })
    );
    mesh.position.set(kx, 0.58, kz);
    mesh.castShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.04, 6, 14), brassMat);
    band.rotation.x = Math.PI / 2;
    mesh.add(band);
    roomGroup.add(mesh);
    kegs.push({ mesh, x: kx, z: kz, gone: false });
  }

  // Enemies
  for (const [type, ex, ez] of f.spawns) {
    const mesh = createEnemyMesh(type);
    mesh.position.set(ex, 0, ez);
    scene.add(mesh);
    const cfg =
      type === 'stalker' ? { hp: 78, spd: 5.3, r: 0.65, dmg: 24, range: 2.0, windup: 0.38, cd: 0.95 } :
      type === 'acolyte' ? { hp: 64, spd: 3.4, r: 0.62, dmg: 22, range: 11.5, windup: 0.48, cd: 1.75 } :
      type === 'brute' ? { hp: 210, spd: 3.55, r: 0.95, dmg: 36, range: 2.45, windup: 0.62, cd: 1.35 } :
      type === 'warden' ? { hp: 480, spd: 3.9, r: 1.25, dmg: 40, range: 3.05, windup: 0.66, cd: 1.3 } :
      { hp: 680, spd: 4.3, r: 1.35, dmg: 46, range: 3.25, windup: 0.6, cd: 1.15 };
    enemies.push({
      mesh, type, hp: cfg.hp, maxHp: cfg.hp, spd: cfg.spd, r: cfg.r, dmg: cfg.dmg,
      range: cfg.range, windupDur: cfg.windup, cd: cfg.cd,
      windup: 0, attackCd: 0.45 + Math.random() * 0.45, stagger: 0, knock: new THREE.Vector3(),
      spikeCd: 0, phase: 1,
    });
  }

  player.position.set(0, 0, arenaHalf - 2.6);
  facing = Math.PI;
  stats.flasks = stats.maxFlask;
  stats.stam = stats.maxStam;
  hudFloor.textContent = `${f.roman} · ${f.name}`;
  if (f.bossName) {
    bossTitle.textContent = f.bossName;
    bossUI.classList.remove('hidden');
    sound.bell();
  } else {
    bossUI.classList.add('hidden');
  }
  updateHUD();
}

function buildFloorMenu() {
  floorList.innerHTML = '';
  FLOORS.forEach((fl, idx) => {
    const unlocked = idx <= save.unlocked;
    const btn = document.createElement('button');
    btn.className = 'floor-btn';
    btn.disabled = !unlocked;
    btn.innerHTML = `
      <div>
        <span class="name">${fl.roman}. ${fl.name}</span>
        <span class="sub">${fl.subtitle}</span>
      </div>
      <span class="status">${unlocked ? (save.cleared[idx] ? 'CLEARED' : 'ENTER') : 'SEALED'}</span>
    `;
    btn.addEventListener('click', () => {
      sound.ensure();
      resetStats();
      mode = 'playing';
      menuOverlay.classList.add('hidden');
      hud.classList.remove('hidden');
      buildFloor(idx);
      showBanner(`${fl.roman} · ${fl.name}`);
    });
    floorList.appendChild(btn);
  });
}

function showRelicChoice() {
  mode = 'relic';
  const pool = [...RELICS].sort(() => Math.random() - 0.5).slice(0, 3);
  relicCards.innerHTML = '';
  for (const r of pool) {
    const btn = document.createElement('button');
    btn.className = 'relic-card';
    btn.innerHTML = `<strong>${r.name}</strong><p>${r.desc}</p>`;
    btn.addEventListener('click', () => {
      r.apply(stats);
      stats.hp = Math.min(stats.maxHp, stats.hp + 35);
      relicOverlay.classList.add('hidden');
      mode = 'playing';
      buildFloor(floorIdx + 1);
      showBanner(`${FLOORS[floorIdx].roman} · ${FLOORS[floorIdx].name}`);
    });
    relicCards.appendChild(btn);
  }
  relicOverlay.classList.remove('hidden');
}

function explodeKeg(keg) {
  if (keg.gone) return;
  keg.gone = true;
  const pos = new THREE.Vector3(keg.x, 0.8, keg.z);
  roomGroup.remove(keg.mesh);
  sound.boom();
  shake = Math.max(shake, 0.75);
  spawnBurst(pos, 0xff7b29, 26, 13);
  spawnBurst(pos, 0x3b2820, 12, 10);
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const d = Math.hypot(e.mesh.position.x - keg.x, e.mesh.position.z - keg.z);
    if (d < 4.4) {
      const dir = new THREE.Vector3(e.mesh.position.x - keg.x, 0, e.mesh.position.z - keg.z).normalize();
      damageEnemy(i, 65, dir.multiplyScalar(14), true);
    }
  }
  if (Math.hypot(player.position.x - keg.x, player.position.z - keg.z) < 3.8) {
    damagePlayer(32);
  }
}

function damageEnemy(idx, dmg, knock, crit = false) {
  const e = enemies[idx];
  if (!e) return;
  const actual = Math.round(dmg * stats.dmgMult * (e.stagger > 0 ? 2.2 : 1));
  e.hp -= actual;
  if (e.stagger > 0) crit = true;
  if (knock) e.knock.addScaledVector(knock, e.type === 'warden' || e.type === 'sovereign' ? 0.25 : e.type === 'brute' ? 0.5 : 1.0);
  sound.hit(crit);
  spawnBurst(new THREE.Vector3(e.mesh.position.x, 1.1, e.mesh.position.z), crit ? 0xffb703 : 0xb84a2d, crit ? 14 : 8, 8);
  addFloat(new THREE.Vector3(e.mesh.position.x, 2.3, e.mesh.position.z), crit ? `${actual}!` : `${actual}`, crit ? '#ffd166' : '#e8dfd3');

  if (e.hp <= 0) {
    stats.souls += e.type === 'sovereign' ? 500 : e.type === 'warden' ? 300 : e.type === 'brute' ? 120 : 60;
    if (stats.lifesteal > 0) stats.hp = Math.min(stats.maxHp, stats.hp + stats.lifesteal);
    spawnBurst(new THREE.Vector3(e.mesh.position.x, 1.0, e.mesh.position.z), 0x8a3a26, 18, 9);
    scene.remove(e.mesh);
    enemies.splice(idx, 1);
    if (enemies.length === 0) onFloorCleared();
  } else if (e.type === 'sovereign' && e.phase === 1 && e.hp <= e.maxHp * 0.5) {
    // PHASE II: Lord Vane enraged!
    e.phase = 2;
    e.spd *= 1.24;
    e.cd *= 0.78;
    e.windupDur *= 0.82;
    sound.bell();
    shake = 0.85;
    showBanner('PHASE II · ASH UNLEASHED', '#e64545', 2.2);
    // Summon 2 fast Stalkers on the flanks!
    for (const sx of [-9, 9]) {
      const m = createEnemyMesh('stalker');
      m.position.set(sx, 0, -9);
      scene.add(m);
      enemies.push({
        mesh: m, type: 'stalker', hp: 78, maxHp: 78, spd: 5.5, r: 0.65, dmg: 24,
        range: 2.0, windupDur: 0.36, cd: 0.9, windup: 0, attackCd: 0.5, stagger: 0,
        knock: new THREE.Vector3(), spikeCd: 0, phase: 1,
      });
    }
  }
  updateHUD();
}

function onFloorCleared() {
  save.cleared[floorIdx] = true;
  if (floorIdx + 1 > save.unlocked && floorIdx + 1 < FLOORS.length) {
    save.unlocked = floorIdx + 1;
  }
  persist();
  if (floorIdx >= FLOORS.length - 1) {
    mode = 'victory';
    sound.bell();
    showBanner('ASH SOVEREIGN VANQUISHED', '#c9a15a', 4);
    setTimeout(() => {
      hud.classList.add('hidden');
      menuOverlay.classList.remove('hidden');
      buildFloorMenu();
    }, 2800);
    return;
  }
  sound.bell();
  showBanner('FLOOR CLEARED', '#c9a15a', 1.6);
  setTimeout(() => {
    if (mode === 'playing' && enemies.length === 0) showRelicChoice();
  }, 1100);
}

function damagePlayer(amount) {
  if (invuln > 0 || mode !== 'playing') return;
  const dmg = Math.max(4, Math.round(amount * (1 - stats.armor)));
  stats.hp -= dmg;
  invuln = 0.42;
  shake = 0.55;
  sound.hurt();
  addFloat(new THREE.Vector3(player.position.x, 2.3, player.position.z), `-${dmg}`, '#e64545');
  updateHUD();
  if (stats.hp <= 0) {
    mode = 'dead';
    showBanner('YOU DIED', '#b82929', 3.5);
    setTimeout(() => {
      hud.classList.add('hidden');
      menuOverlay.classList.remove('hidden');
      buildFloorMenu();
    }, 1800);
  }
}

// ---- Actions ----
function doSlash() {
  const cost = comboStep === 1 ? 24 : 18;
  if (mode !== 'playing' || slashCd > 0 || stats.stam < cost) return;
  stats.stam -= cost;
  stamDelay = 0.65;
  comboStep = comboWindow > 0 ? (comboStep + 1) % 3 : 0;
  comboWindow = 0.72;
  slashCd = comboStep === 2 ? 0.48 : 0.3;
  slashAnim = 0.2;
  sound.slash(comboStep);

  const fwd = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
  const baseDmg = comboStep === 2 ? 40 : 22;
  let hitAny = false;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const toE = new THREE.Vector3(e.mesh.position.x - player.position.x, 0, e.mesh.position.z - player.position.z);
    const d = toE.length();
    if (d < 3.05 + e.r) {
      toE.normalize();
      if (toE.dot(fwd) > 0.1 || d < 1.35) {
        damageEnemy(i, baseDmg, toE.multiplyScalar(comboStep === 2 ? 12 : 7), comboStep === 2);
        hitAny = true;
      }
    }
  }
  for (const keg of kegs) {
    if (!keg.gone && Math.hypot(keg.x - player.position.x, keg.z - player.position.z) < 2.8) explodeKeg(keg);
  }
  if (hitAny) {
    hitstop = comboStep === 2 ? 0.045 : 0.025;
    shake = Math.max(shake, comboStep === 2 ? 0.35 : 0.18);
  }
}

function doParry() {
  if (mode !== 'playing' || parryCd > 0 || stats.stam < 16) return;
  stats.stam -= 16;
  stamDelay = 0.55;
  parryTimer = stats.parryWindow;
  parryCd = 0.62;
  sound.parry();
}

function doShove() {
  if (mode !== 'playing' || shoveCd > 0 || stats.stam < 28) return;
  stats.stam -= 28;
  stamDelay = 0.7;
  shoveCd = 1.4;
  sound.shove();
  const fwd = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
  spawnBurst(new THREE.Vector3(player.position.x + fwd.x * 1.4, 1.0, player.position.z + fwd.z * 1.4), 0xc9a15a, 8, 6);
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const toE = new THREE.Vector3(e.mesh.position.x - player.position.x, 0, e.mesh.position.z - player.position.z);
    if (toE.length() < 3.4 + e.r && toE.clone().normalize().dot(fwd) > 0.1) {
      // Bosses cannot be shove-stunlocked — parry them for ripostes!
      if (e.type !== 'warden' && e.type !== 'sovereign') {
        e.stagger = Math.max(e.stagger, e.type === 'brute' ? 0.55 : 0.95);
      }
      damageEnemy(i, stats.shoveDmg, toE.normalize().multiplyScalar(18), false);
    }
  }
  for (const keg of kegs) {
    if (!keg.gone && Math.hypot(keg.x - player.position.x, keg.z - player.position.z) < 3.2) explodeKeg(keg);
  }
}

function doRoll() {
  if (mode !== 'playing' || rollCd > 0 || stats.stam < 26) return;
  stats.stam -= 26;
  stamDelay = 0.62;
  rollTimer = 0.2;
  rollCd = 0.55;
  invuln = Math.max(invuln, 0.26);
  sound.roll();
  const mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  if (mx || mz) rollDir.set(mx, 0, mz).normalize();
  else rollDir.set(Math.sin(facing), 0, Math.cos(facing));
}

function useFlask() {
  if (mode !== 'playing' || stats.flasks <= 0 || stats.hp >= stats.maxHp) return;
  stats.flasks -= 1;
  const heal = 45;
  stats.hp = Math.min(stats.maxHp, stats.hp + heal);
  sound.flask();
  addFloat(new THREE.Vector3(player.position.x, 2.3, player.position.z), `+${heal}`, '#88ab66');
  updateHUD();
}

function updateHUD() {
  hpFill.style.width = `${Math.max(0, (stats.hp / stats.maxHp) * 100)}%`;
  stamFill.style.width = `${Math.max(0, (stats.stam / stats.maxStam) * 100)}%`;
  flaskCountEl.textContent = stats.flasks;
  soulsEl.textContent = stats.souls;
  foesEl.textContent = enemies.length;
  const boss = enemies.find((e) => e.type === 'warden' || e.type === 'sovereign');
  if (boss) {
    bossUI.classList.remove('hidden');
    bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
  } else bossUI.classList.add('hidden');
}

// ---- Input ----
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Space') { e.preventDefault(); doRoll(); }
  if (e.code === 'KeyJ') doSlash();
  if (e.code === 'KeyF') doParry();
  if (e.code === 'KeyE') doShove();
  if (e.code === 'KeyQ') useFlask();
  if (e.code === 'KeyR' && mode === 'playing') { stats.hp = stats.maxHp; buildFloor(floorIdx); }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('pointermove', (e) => {
  mouseNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouseNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
  mouseAim = true;
});
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'playing') return;
  sound.ensure();
  if (e.button === 2) doParry();
  else if (e.button === 0) doSlash();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
muteBtn.addEventListener('click', () => {
  const m = !sound.muted;
  sound.setMuted(m);
  muteBtn.textContent = m ? 'SFX OFF' : 'SFX ON';
});
resetBtn.addEventListener('click', () => { if (mode === 'playing') { stats.hp = stats.maxHp; buildFloor(floorIdx); } });
menuBtn.addEventListener('click', () => {
  mode = 'menu';
  hud.classList.add('hidden');
  relicOverlay.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
  buildFloorMenu();
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

buildFloorMenu();
buildFloor(0);

// ---- Loop ----
let last = performance.now();
function step(dt) {
  elapsed += dt;
  for (const t of torches) {
    const f = 0.85 + Math.sin(elapsed * 10 + t.phase) * 0.14;
    t.flame.scale.set(f, f * 1.15, f);
    t.light.intensity = 18 + Math.sin(elapsed * 8 + t.phase) * 5;
  }
  const mArr = moteGeo.attributes.position.array;
  for (let i = 0; i < moteCount; i++) {
    mArr[i * 3 + 1] += dt * 0.5;
    if (mArr[i * 3 + 1] > 7) mArr[i * 3 + 1] = 0.2;
  }
  moteGeo.attributes.position.needsUpdate = true;

  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt;
    pt.vel.y -= 20 * dt;
    pt.mesh.position.addScaledVector(pt.vel, dt);
    pt.mesh.material.opacity = Math.max(0, pt.life / pt.max);
    if (pt.life <= 0) { scene.remove(pt.mesh); particles.splice(i, 1); }
  }
  for (let i = floatNums.length - 1; i >= 0; i--) {
    const fn = floatNums[i];
    fn.life -= dt;
    fn.pos.y += dt * 1.5;
    const p = fn.pos.clone().project(camera);
    fn.el.style.left = `${(p.x * 0.5 + 0.5) * window.innerWidth}px`;
    fn.el.style.top = `${(-p.y * 0.5 + 0.5) * window.innerHeight}px`;
    fn.el.style.opacity = Math.max(0, fn.life / fn.max);
    if (fn.life <= 0) { fn.el.remove(); floatNums.splice(i, 1); }
  }
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) bannerEl.classList.remove('show');
  }

  if (mode !== 'playing') {
    const a = elapsed * 0.2;
    camera.position.set(Math.sin(a) * 16.5, 13.5, Math.cos(a) * 16.5);
    camera.lookAt(0, 1.0, 0);
    return;
  }
  if (hitstop > 0) { hitstop -= dt; return; }

  slashCd = Math.max(0, slashCd - dt);
  comboWindow = Math.max(0, comboWindow - dt);
  parryTimer = Math.max(0, parryTimer - dt);
  parryCd = Math.max(0, parryCd - dt);
  shoveCd = Math.max(0, shoveCd - dt);
  rollCd = Math.max(0, rollCd - dt);
  invuln = Math.max(0, invuln - dt);
  if (stamDelay > 0) stamDelay = Math.max(0, stamDelay - dt);
  else stats.stam = Math.min(stats.maxStam, stats.stam + stats.stamRegen * dt);

  if (rollTimer > 0) {
    rollTimer -= dt;
    player.position.addScaledVector(rollDir, 18.5 * dt);
  } else {
    const mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (mx || mz) {
      const m = new THREE.Vector3(mx, 0, mz).normalize();
      player.position.addScaledVector(m, 7.2 * dt);
      if (!mouseAim) facing = Math.atan2(m.x, m.z);
    }
  }
  resolveWalls(player.position, 0.56);

  if (mouseAim) {
    raycaster.setFromCamera(mouseNDC, camera);
    if (raycaster.ray.intersectPlane(groundPlane, aimPt)) {
      facing = Math.atan2(aimPt.x - player.position.x, aimPt.z - player.position.z);
    }
  }
  player.rotation.y = facing;

  if (slashAnim > 0) {
    slashAnim -= dt;
    const t = 1 - slashAnim / 0.2;
    const dir = comboStep === 1 ? -1 : 1;
    swordPivot.rotation.y = dir * (-1.45 + t * 2.9);
    slashArc.material.opacity = Math.sin(t * Math.PI) * 0.72;
    slashArc.scale.setScalar(comboStep === 2 ? 1.15 : 0.96);
  } else {
    swordPivot.rotation.y = -0.35;
    slashArc.material.opacity = 0;
  }
  parryRing.material.opacity = parryTimer > 0 ? 0.85 : 0;

  // Spike traps cycle
  for (const sp of spikes) {
    const s = Math.sin(elapsed * 2.1 + sp.phase);
    sp.active = s > 0.52;
    sp.tips.position.y = sp.active ? 0.1 : -0.72;
    if (sp.active) {
      if (Math.abs(player.position.x - sp.x) < 1.25 && Math.abs(player.position.z - sp.z) < 1.25) damagePlayer(18);
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.spikeCd = Math.max(0, e.spikeCd - dt);
        if (e.spikeCd <= 0 && Math.abs(e.mesh.position.x - sp.x) < 1.4 && Math.abs(e.mesh.position.z - sp.z) < 1.4) {
          e.spikeCd = 0.8;
          damageEnemy(i, 28, null, false);
        }
      }
    }
  }

  // Projectiles
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.life -= dt;
    pr.mesh.position.addScaledVector(pr.dir, pr.speed * dt);
    let gone = pr.life <= 0 || Math.abs(pr.mesh.position.x) > arenaHalf || Math.abs(pr.mesh.position.z) > arenaHalf;
    if (!gone && !pr.fromPlayer && Math.hypot(pr.mesh.position.x - player.position.x, pr.mesh.position.z - player.position.z) < 0.92) {
      if (parryTimer > 0) {
        // PERFECT PARRY REFLECT!
        pr.fromPlayer = true;
        pr.dir.multiplyScalar(-1.35);
        pr.dmg = 58;
        pr.mesh.material.color.setHex(0xffd166);
        sound.parry();
        hitstop = 0.05;
        addFloat(new THREE.Vector3(player.position.x, 2.3, player.position.z), 'PARRY!', '#ffd166');
      } else {
        damagePlayer(pr.dmg);
        gone = true;
      }
    } else if (!gone && pr.fromPlayer) {
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (Math.hypot(pr.mesh.position.x - e.mesh.position.x, pr.mesh.position.z - e.mesh.position.z) < e.r + 0.5) {
          damageEnemy(j, pr.dmg, pr.dir.clone().multiplyScalar(6), true);
          gone = true;
          break;
        }
      }
    }
    if (gone) { scene.remove(pr.mesh); projectiles.splice(i, 1); }
  }

  // Enemies AI with telegraphed attacks + parry stagger
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const tele = e.mesh.userData.tele;
    if (e.stagger > 0) {
      e.stagger -= dt;
      tele.material.opacity = 0;
      e.mesh.rotation.x = 0.28;
      continue;
    }
    e.mesh.rotation.x = 0;

    const toP = new THREE.Vector3(player.position.x - e.mesh.position.x, 0, player.position.z - e.mesh.position.z);
    const dist = toP.length();
    const dir = dist > 0.01 ? toP.clone().divideScalar(dist) : new THREE.Vector3(0, 0, 1);
    e.mesh.rotation.y = Math.atan2(dir.x, dir.z);
    e.attackCd = Math.max(0, e.attackCd - dt);

    if (e.windup > 0) {
      e.windup -= dt;
      tele.material.opacity = 0.72;
      tele.scale.setScalar(1.25 - (e.windup / e.windupDur) * 0.45);
      if (e.windup <= 0) {
        tele.material.opacity = 0;
        if (e.type === 'acolyte') {
          // Spread 2-bolt volley — demands dodging or parrying!
          for (const ang of [-0.14, 0.14]) {
            const vd = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
            const orb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff7b29 }));
            orb.position.set(e.mesh.position.x, 1.1, e.mesh.position.z);
            scene.add(orb);
            projectiles.push({ mesh: orb, dir: vd, speed: 11.4, fromPlayer: false, dmg: e.dmg, life: 3.0 });
          }
        } else if (dist <= e.range + 0.55) {
          if (parryTimer > 0) {
            e.stagger = 2.0;
            sound.parry();
            hitstop = 0.06;
            shake = 0.45;
            addFloat(new THREE.Vector3(player.position.x, 2.4, player.position.z), 'PARRIED!', '#ffd166');
            spawnBurst(new THREE.Vector3(player.position.x, 1.2, player.position.z), 0xffd166, 16, 10);
          } else {
            damagePlayer(e.dmg);
          }
        }
        e.attackCd = e.cd;
      }
    } else {
      tele.material.opacity = 0;
      if (e.type === 'acolyte') {
        if (dist > 8.5) e.mesh.position.addScaledVector(dir, e.spd * dt);
        else if (dist < 4.5) e.mesh.position.addScaledVector(dir, -e.spd * 0.7 * dt);
        if (e.attackCd <= 0) e.windup = e.windupDur;
      } else {
        if (dist > e.range * 0.78) e.mesh.position.addScaledVector(dir, e.spd * dt);
        else if (e.attackCd <= 0) e.windup = e.windupDur;
      }
    }

    e.mesh.position.addScaledVector(e.knock, dt);
    e.knock.multiplyScalar(Math.pow(0.05, dt));
    resolveWalls(e.mesh.position, e.r);
  }

  shake = Math.max(0, shake - dt * 2.5);
  camera.position.lerp(new THREE.Vector3(player.position.x * 0.55 + (Math.random() - 0.5) * shake, 16.5, player.position.z * 0.55 + 14.5 + (Math.random() - 0.5) * shake), Math.min(1, dt * 6));
  camera.lookAt(player.position.x * 0.5, 0.5, player.position.z * 0.5);
  updateHUD();
}

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
