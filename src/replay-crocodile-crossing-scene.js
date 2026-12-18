// 3D replay scene for The Crocodile Crossing. The world below is copied from
// crocodile-crossing-scene.js so the replay looks exactly like the game.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LEVEL, cellAt } from './crocodile-crossing-engine.mjs';

const tile = 2.65;
const half = tile / 2;
const hedgeHeight = 2.5;
// 1-based [row, column] to world space, roughly centred on the grid.
const X = column => (column - 8) * tile;
const Z = row => (row - 9.5) * tile;
const DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];
function find(letter) {
  for (const [r, line] of LEVEL.grids[0].entries()) {
    const c = line.indexOf(letter);
    if (c >= 0) return [r + 1, c + 1];
  }
  throw new Error(`Missing ${letter}`);
}
// Direction from a special cell toward the walkable cell it is approached from.
const approach = ([row, column]) => DIRS.find(([dr, dc]) => '.S'.includes(cellAt(row + dr, column + dc)));
const xyz = ([, row, column]) => new THREE.Vector3(X(column), 1.62, Z(row));

function noiseTexture(base, speckles, seed0, count = 9000) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  let seed = seed0;
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = speckles[i % speckles.length];
    ctx.fillRect(noise() * 256, noise() * 256, 1 + noise() * 4, 1 + noise() * 4);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export function createReplayScene(view) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  view.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0a1222');
  scene.fog = new THREE.FogExp2('#0c1628', .038);
  const camera = new THREE.PerspectiveCamera(50, 1, .1, 220);
  const hemi = new THREE.HemisphereLight('#6d86c4', '#1c2618', 1.5);
  scene.add(hemi);
  const moonLight = new THREE.DirectionalLight('#b4c8ff', 1.1);
  moonLight.position.set(-6, 14, -10);
  scene.add(moonLight);
  const carryLight = new THREE.PointLight('#ffe2b8', 3.2, 7.5);
  camera.add(carryLight);
  scene.add(camera);

  const mat = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...options });
  const hedge = mat('#ffffff', { map: noiseTexture('#3e6b2d', ['#2c5221', '#5a8a3a', '#335f26', '#6f9d47'], 77, 14000) });
  const grass = [mat('#ffffff', { map: noiseTexture('#6c9a45', ['#5d8a3a', '#7aa850', '#628f3e'], 5) }),
    mat('#ffffff', { map: noiseTexture('#679441', ['#5a8638', '#76a34d', '#5f8b3c'], 9) })];
  const water = mat('#17405a', { roughness: .12, metalness: .4, emissive: '#081d2e', emissiveIntensity: .6 });
  const mud = mat('#6b5638');
  const plank = mat('#9a7048');
  const newPlank = mat('#d0a56b');
  const darkWood = mat('#5a3f27');
  const rope = mat('#c9b27f');
  const croc = mat('#4d7436', { roughness: .7 });
  const crocBelly = mat('#a5b06a');
  const eyeWhite = mat('#f0ff9a', { emissive: '#c8ff3a', emissiveIntensity: 1.6 });
  const flame = mat('#ffcf6a', { emissive: '#ff8a1c', emissiveIntensity: 3 });
  const fairy = mat('#fff2a8', { emissive: '#ffd25a', emissiveIntensity: 2.5 });
  const pupil = mat('#111111');
  const tooth = mat('#fbfbf2');
  const gold = mat('#eab861', { metalness: .3, roughness: .32 });
  const brass = mat('#c69a4f', { metalness: .55, roughness: .38 });
  const warm = mat('#ffc47f', { emissive: '#ef951d', emissiveIntensity: 2 });
  const yellow = mat('#f2cf3b');
  const lemon = mat('#fff06a', { emissive: '#b8a21a', emissiveIntensity: .3 });
  const red = mat('#d2453b');
  const white = mat('#f2f2ea');
  const steel = mat('#8b969c', { metalness: .6, roughness: .4 });
  const fishMat = mat('#a9b8c4', { metalness: .5, roughness: .35 });

  function box(size, position, material, parent = scene) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    parent.add(mesh);
    return mesh;
  }

  function plaque(text, position, width, rotation = 0, lines = 1, parent = scene, colors = {}) {
    const { bg = '#2d4a27', border = '#e8d9a0', ink = '#fff4cf', font = 'system-ui' } = colors;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 104 * lines;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, 502, canvas.height - 10);
    ctx.font = `700 ${lines > 1 ? 34 : 40}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ink;
    String(text).split('\n').forEach((line, i, all) =>
      ctx.fillText(line, 256, canvas.height * (i + .5) / all.length, 470));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * canvas.height / 512), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
    mesh.position.set(...position);
    mesh.rotation.y = rotation;
    parent.add(mesh);
    return mesh;
  }

  function light(color, intensity, distance, position) {
    const source = new THREE.PointLight(color, intensity, distance);
    source.position.set(...position);
    scene.add(source);
    return source;
  }

  // A crocodile, lying along local +z (head toward +z).
  function crocodile(scale = 1) {
    const g = new THREE.Group();
    box([.62, .26, 1.3], [0, .13, 0], croc, g);
    box([.56, .06, 1.2], [0, .01, 0], crocBelly, g);
    for (let i = 0; i < 6; i++) box([.08, .07, .1], [((i % 2) - .5) * .22, .29, -.5 + i * .2], croc, g);
    const head = new THREE.Group();
    head.position.set(0, .12, .65);
    g.add(head);
    box([.48, .22, .5], [0, .02, .2], croc, head);
    box([.34, .14, .55], [0, -.02, .65], croc, head);
    for (let i = 0; i < 5; i++) for (const x of [-.16, .16]) box([.03, .06, .03], [x, -.1, .45 + i * .11], tooth, head);
    for (const x of [-.15, .15]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(.075, 12, 8), eyeWhite);
      eye.position.set(x, .17, .12);
      head.add(eye);
      const p = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), pupil);
      p.position.set(x, .2, .18);
      head.add(p);
    }
    const tail = new THREE.Group();
    tail.position.set(0, .12, -.65);
    g.add(tail);
    box([.36, .18, .6], [0, 0, -.3], croc, tail);
    box([.2, .12, .55], [0, 0, -.85], croc, tail);
    for (const [x, z] of [[-.38, .45], [.38, .45], [-.38, -.4], [.38, -.4]]) box([.18, .1, .2], [x, .03, z], croc, g);
    g.scale.setScalar(scale);
    g.userData.tail = tail;
    return g;
  }

  // A simple seated or standing person, facing local +x.
  function person({ shirt, skin = '#c99a76', scale = 1, hat }) {
    const g = new THREE.Group();
    const torso = new THREE.Group();
    torso.position.set(0, .55, 0);
    g.add(torso);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.22, .45, 5, 12), mat(shirt));
    body.position.y = .45;
    torso.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 12), mat(skin));
    head.position.y = .98;
    torso.add(head);
    if (hat) box([.36, .06, .36], [0, 1.12, 0], mat(hat), torso), box([.22, .1, .22], [0, 1.18, 0], mat(hat), torso);
    for (const z of [-.25, .25]) box([.36, .11, .11], [.2, .5, z * .9], mat(shirt), torso);
    for (const z of [-.12, .12]) {
      box([.45, .16, .16], [.22, .5, z], mat('#3b4a63'), g);
      box([.16, .5, .16], [.42, .25, z], mat('#3b4a63'), g);
    }
    g.scale.setScalar(scale);
    return { group: g, torso, head };
  }

  // Sky: moon and stars.
  const moon = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 16), new THREE.MeshBasicMaterial({ color: '#f4f0d8', fog: false }));
  moon.position.set(-18, 22, -40);
  scene.add(moon);
  {
    const halo = document.createElement('canvas');
    halo.width = halo.height = 128;
    const ctx = halo.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    grad.addColorStop(0, '#fff8dcaa'); grad.addColorStop(1, '#fff8dc00');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 128, 128);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(halo), fog: false, depthWrite: false }));
    sprite.scale.set(14, 14, 1);
    sprite.position.copy(moon.position);
    scene.add(sprite);
    const stars = [];
    let seed = 42;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 700; i++) {
      const a = rnd() * Math.PI * 2, e = .15 + rnd() * 1.3, r = 50;
      stars.push(r * Math.cos(e) * Math.cos(a), r * Math.sin(e), r * Math.cos(e) * Math.sin(a));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(stars, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size: .16, fog: false })));
  }

  // Ground, hedges and rivers.
  const isWater = cell => '~=GKFP'.includes(cell);
  for (const [row, line] of LEVEL.grids[0].entries()) {
    for (const [column, cell] of Array.from(line).entries()) {
      const x = X(column + 1);
      const z = Z(row + 1);
      if (cell === '#') {
        box([tile, hedgeHeight, tile], [x, hedgeHeight / 2, z], hedge);
        box([tile + .04, .18, tile + .04], [x, .09, z], mud);
      } else if (isWater(cell)) {
        box([tile, .2, tile], [x, -.6, z], water);
      } else {
        box([tile - .02, .17, tile - .02], [x, -.086, z], grass[(row + column) % 2]);
        box([tile, .5, tile], [x, -.42, z], mud);
      }
    }
  }

  function lamp(row, column, dx = 0, dz = 0, color = '#ffc874', intensity = 6) {
    const x = X(column) + dx, z = Z(row) + dz;
    box([.1, 2.4, .1], [x, 1.2, z], darkWood);
    box([.26, .3, .26], [x, 2.5, z], darkWood);
    box([.2, .24, .2], [x, 2.5, z], warm);
    light(color, intensity, 6, [x, 2.4, z]);
  }

  // Crocodiles in the rivers, glowing eyes above the water.
  const swimmers = [];
  for (const [row, column, turn] of [[5, 3, .4], [6, 5, -1.2], [5, 10, 1], [6, 12, -2.6], [10, 6, .2], [11, 2, 1.6], [10, 9, -.6], [11, 13, 2.8], [10, 13, 1.1], [8, 2, 0], [8, 14, 3]]) {
    const c = crocodile(1.05);
    c.position.set(X(column) + .3 * Math.sin(row * 7 + column), -.62, Z(row) + .3 * Math.cos(row * 3 + column));
    c.rotation.y = turn;
    scene.add(c);
    swimmers.push(c);
  }

  // A bridge running north-south through one column, with an arch facing south.
  function deck(row, column, material, gaps = []) {
    const g = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      if (gaps.includes(i)) continue;
      box([2.0, .08, .24], [X(column), 0, Z(row) - half + .15 + i * .29], material, g);
    }
    scene.add(g);
    return g;
  }
  function bridge(column, rows, title, warning) {
    const bx = X(column);
    for (const row of rows) {
      for (const side of [-1.05, 1.05]) {
        box([.12, 1.1, .12], [bx + side, .5, Z(row) - half + .1], darkWood);
        box([.04, .04, tile], [bx + side, 1.0, Z(row)], rope);
      }
      box([2.1, .1, .1], [bx, -.06, Z(row) - half + .1], darkWood);
    }
    const archZ = Z(rows[rows.length - 1]) + .2;
    for (const side of [-1.15, 1.15]) {
      box([.2, 2.75, .2], [bx + side, 1.37, archZ], darkWood);
      const f = box([.12, .2, .12], [bx + side, 2.85, archZ], flame);
      light('#ff9a3c', 4, 4.5, [bx + side, 2.9, archZ + .3]);
      f.scale.y = 1.4;
    }
    box([2.6, .2, .2], [bx, 2.6, archZ], darkWood);
    plaque(title, [bx, 2.28, archZ + .12], 2.2, 0, 1, scene, { bg: '#5a3d22', border: '#f0d79b', ink: '#fff1c7', font: 'Georgia, serif' });
    box([.12, 1.6, .12], [bx - 1.75, .3, archZ + .5], darkWood);
    plaque(warning, [bx - 1.75, 1.2, archZ + .57], 1.6, 0, 2, scene, { bg: '#f2cf3b', border: '#222', ink: '#1b1b1b' });
  }

  // Bridge 1: near bank to the island, blocked by a crocodile.
  deck(10, 4, plank);
  deck(11, 4, plank);
  bridge(4, [10, 11], 'TO THE ISLAND', 'BEWARE: CROCODILES\nCROCODILES FEAR FIRE');
  const bridgeCroc = crocodile(1.15);
  bridgeCroc.position.set(X(4), .05, Z(11) - .55);
  scene.add(bridgeCroc);
  const fledCroc = crocodile(1.15);
  fledCroc.position.set(X(4) + 2.5, -.62, Z(10) - .4);
  fledCroc.rotation.y = Math.PI * .92;
  scene.add(fledCroc);

  // Bridge 2: island to the far bank, with a gap.
  deck(6, 8, plank);
  deck(5, 8, plank, [2, 3, 4, 5, 6]);
  const patch = deck(5, 8, newPlank, [0, 1, 7, 8]);
  bridge(8, [5, 6], 'TO THE TREASURE', 'BRIDGE BROKEN\nPLANKS NEEDED');
  const redLamp = mat('#ff5a4a', { emissive: '#ff2a1a', emissiveIntensity: 2.5 });
  const warningLamps = new THREE.Group();
  for (const side of [-1.05, 1.05]) box([.14, .14, .14], [X(8) + side, 1.15, Z(5) + half - .1], redLamp, warningLamps);
  scene.add(warningLamps);
  const gapLight = light('#ff4a3a', 4, 4, [X(8), 1.4, Z(5) + .4]);
  const dangling = box([.24, .08, 1.1], [X(8) + .6, -.3, Z(5)], plank);
  dangling.rotation.x = .9;

  // A group at a special cell, rotated so local +x points toward its approach side.
  function anchor(letter) {
    const cell = find(letter);
    const [dr, dc] = approach(cell);
    const group = new THREE.Group();
    group.position.set(X(cell[1]), 0, Z(cell[0]));
    group.rotation.y = Math.atan2(-dr, dc);
    scene.add(group);
    return group;
  }
  const local = (group, x, y, z) => { group.updateMatrixWorld(); const p = new THREE.Vector3(x, y, z); group.localToWorld(p); return [p.x, p.y, p.z]; };

  // Park exit gate behind the start.
  const exit = anchor('X');
  box([.14, 2.2, 1.6], [half + .07, 1.1, 0], darkWood, exit);
  for (const y of [.5, 1.1, 1.7]) box([.06, .08, 1.5], [half + .16, y, 0], plank, exit);
  box([.1, .09, .2], [half + .2, 1.05, -.55], brass, exit);
  plaque('PARK EXIT', [half + .02, 2.45, 0], 1.3, Math.PI / 2, 1, exit);
  light('#ffd9a0', 4, 5, local(exit, half + 1.2, 2.4, 0));

  // Ferry dock: a short pier, a bell and an old sign.
  const ferry = anchor('F');
  for (let i = 0; i < 7; i++) box([.24, .08, 1.5], [half - .15 - i * .3, 0, 0], plank, ferry);
  box([.14, 2.1, .14], [-.6, .9, .55], darkWood, ferry);
  box([.6, .08, .08], [-.6, 1.95, .3], darkWood, ferry);
  const bell = new THREE.Mesh(new THREE.ConeGeometry(.18, .3, 16, 1, true), brass);
  bell.position.set(...local(ferry, -.6, 1.75, .1));
  scene.add(bell);
  plaque('FERRY\nLAST FERRY 6 PM', [-.3, 1.35, -.2], 1.25, Math.PI / 2, 2, ferry, { bg: '#e9e2cf', border: '#7b6a4a', ink: '#4a3d2a' });
  box([.1, 1.3, .1], [-.42, .6, -.2], darkWood, ferry);
  light('#ffe0a8', 3, 4, local(ferry, 1.0, 2.2, 0));

  // Ranger hotline phone in a dead end.
  const phone = anchor('O');
  box([.2, 2.4, 2.4], [-half + .1, 1.2, 0], darkWood, phone);
  box([.16, .6, .45], [-half + .28, 1.35, 0], yellow, phone);
  box([.06, .34, .1], [-half + .39, 1.4, .13], mat('#222'), phone);
  box([.04, .14, .2], [-half + .37, 1.25, -.05], mat('#222'), phone);
  plaque('RANGER HOTLINE', [-half + .22, 2.05, 0], 1.4, Math.PI / 2, 1, phone);
  plaque('CROCODILE EMERGENCIES ONLY', [-half + .22, .75, 0], 1.4, Math.PI / 2, 1, phone, { bg: '#f2cf3b', border: '#222', ink: '#1b1b1b' });
  light('#fff6dc', 4, 4, local(phone, .8, 2.2, 0));

  // Fisherman's pier with the torch that keeps the crocodiles off him.
  const pier = anchor('P');
  for (let i = 0; i < 8; i++) box([.24, .08, 1.7], [half - .15 - i * .3, 0, 0], plank, pier);
  const fisher = person({ shirt: '#3d6e8f', hat: '#b9a06b' });
  fisher.group.position.set(-.5, 0, .25);
  fisher.group.rotation.y = Math.PI / 2;
  pier.add(fisher.group);
  box([.5, .06, .5], [-.5, .5, .25], darkWood, pier);
  const rod = box([.03, .03, 2.4], [-.95, 1.2, -.5], darkWood, pier);
  rod.rotation.x = .5;
  const torch = new THREE.Group();
  pier.add(torch);
  box([.07, 1.5, .07], [0, .75, 0], darkWood, torch);
  const torchFlame = new THREE.Mesh(new THREE.ConeGeometry(.12, .34, 10), flame);
  torchFlame.position.set(0, 1.66, 0);
  torch.add(torchFlame);
  torch.position.set(.15, 0, -.5);
  const torchLight = light('#ff9a3c', 9, 6, local(pier, .15, 1.9, -.5));
  const lantern = box([.18, .26, .18], [.1, .2, .55], warm, pier);
  const pierSign = plaque('KEEP THIS TORCH LIT\nIN THE DARK IT\'S 50/50\nTHE CROCS GET YOU', [half - .05, .95, -.85], .72, Math.PI / 2, 3, pier, { bg: '#ffffff', border: '#b91c1c', ink: '#7f1d1d' });
  box([.05, .9, .05], [half - .1, .45, -.85], darkWood, pier);
  const zzz = plaque('Z z z', [-.4, 2.0, .45], .7, Math.PI / 2, 1, pier, { bg: '#ffffff', border: '#ffffff', ink: '#334' });
  // Crocodiles that circle the pier and drift in when it goes dark.
  const pierCrocs = [[-1.6, -1.2, .6], [-1.8, 1.3, 2.4], [-.2, -1.6, -1.2]].map(([x, z, turn]) => {
    const c = crocodile(1);
    pier.add(c);
    c.rotation.y = turn;
    c.userData.far = new THREE.Vector3(x, -.62, z);
    c.userData.near = new THREE.Vector3(x * .45, -.5, z * .55);
    c.position.copy(c.userData.far);
    return c;
  });

  // Timmy's treehouse on the island.
  const treeCell = anchor('L');
  const treehouse = new THREE.Group();
  treeCell.add(treehouse);
  for (const [x, z] of [[.6, -.7], [.6, .7], [-.6, -.7], [-.6, .7]]) box([.14, 1.0, .14], [x, .5, z], darkWood, treehouse);
  box([1.5, .1, 1.7], [0, 1.0, 0], plank, treehouse);
  for (let i = 0; i < 5; i++) box([.06, .22, 1.6], [.7, 1.15 + i * .22, 0], plank, treehouse);
  for (let i = 0; i < 5; i++) box([1.4, .22, .06], [0, 1.15 + i * .22, -.8], plank, treehouse);
  for (let i = 0; i < 5; i++) box([1.4, .22, .06], [0, 1.15 + i * .22, .8], plank, treehouse);
  const roofL = box([1.0, .08, 1.9], [.35, 2.45, 0], mat('#b5492f'), treehouse);
  roofL.rotation.z = -.55;
  const roofR = box([1.0, .08, 1.9], [-.35, 2.45, 0], mat('#b5492f'), treehouse);
  roofR.rotation.z = .55;
  for (let i = 0; i < 4; i++) box([.04, .04, .5], [.85, .2 + i * .25, .3], plank, treehouse);
  box([.04, 1.0, .04], [.85, .5, .05], plank, treehouse);
  box([.04, 1.0, .04], [.85, .5, .55], plank, treehouse);
  plaque('TIMMY\'S TREEHOUSE\nNO GROWN-UPS!', [.74, 1.6, -.1], 1.25, Math.PI / 2, 2, treehouse, { bg: '#fff6b0', border: '#e08a1e', ink: '#c2410c', font: 'Comic Sans MS, Chalkboard, cursive' });
  for (let i = 0; i < 9; i++) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), fairy);
    bulb.position.set(.75, 2.1 - Math.sin(i / 8 * Math.PI) * .15, -.8 + i * .2);
    treehouse.add(bulb);
  }
  light('#ffd27a', 5, 4.5, local(treeCell, 1.3, 2.2, 0));
  const spare = new THREE.Group();
  treeCell.add(spare);
  for (let i = 0; i < 5; i++) box([.9, .07, .25], [.6, .04 + i * .08, 0], newPlank, spare);
  plaque('SPARE PLANKS\nHELP YOURSELF! – TIMMY', [1.0, .65, 0], .9, Math.PI / 2, 2, spare, { bg: '#ffffff', border: '#3b82f6', ink: '#1d4ed8', font: 'Comic Sans MS, Chalkboard, cursive' });
  const rubble = new THREE.Group();
  treeCell.add(rubble);
  for (const [x, z] of [[.6, -.7], [.6, .7], [-.6, -.7], [-.6, .7]]) box([.14, .25, .14], [x, .12, z], darkWood, rubble);
  for (let i = 0; i < 5; i++) box([.06, .03, .06], [.3 + i * .1, .02, -.3 + i * .15], steel, rubble);

  // Path lamps.
  lamp(12, 4, .95, .9);
  lamp(9, 5, 0, -.9);
  lamp(4, 8, .95, -.5);
  lamp(4, 2, 0, .9);
  lamp(16, 6, 0, .9);

  // The torch you carry, bottom right of the view.
  const held = new THREE.Group();
  box([.05, .5, .05], [0, 0, 0], darkWood, held);
  const heldFlame = new THREE.Mesh(new THREE.ConeGeometry(.07, .2, 10), flame);
  heldFlame.position.y = .33;
  held.add(heldFlame);
  held.position.set(.55, -.5, -.95);
  held.scale.setScalar(.7);
  held.rotation.z = -.25;
  camera.add(held);

  // Treasure on the far bank.
  const treasure = find('T');
  const tx = X(treasure[1]);
  const tz = Z(treasure[0]);
  box([1.13, .33, 1.13], [tx, .165, tz], mat('#7b7f6a'));
  box([.88, .65, .88], [tx, .655, tz], darkWood);
  box([.94, .22, .94], [tx, 1.04, tz], gold);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.2), warm);
  gem.position.set(tx, 1.48, tz);
  gem.scale.y = 1.45;
  scene.add(gem);
  light('#ffd084', 16, 5, [tx, 1.9, tz]);

  // ---------------------------------------------------------------------------
  // Replay additions: a visible agent, its trail, decision pins and cameras.
  // ---------------------------------------------------------------------------
  const ground = (row, column, y = 0) => new THREE.Vector3(X(column), y, Z(row));

  // The agent: a small explorer with a lantern-bright halo and a facing arrow.
  const avatar = new THREE.Group();
  scene.add(avatar);
  const suit = mat('#e85d4a', { emissive: '#5a140c', emissiveIntensity: .5 });
  const bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(.3, .7, 6, 14), suit);
  bodyMesh.position.y = .75;
  avatar.add(bodyMesh);
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(.22, 18, 12), mat('#e9c39b'));
  headMesh.position.y = 1.5;
  avatar.add(headMesh);
  box([.5, .12, .14], [0, 1.55, -.17], mat('#1d2a3a', { emissive: '#7fd4ff', emissiveIntensity: 1.4 }), avatar); // visor = facing
  const ringMat = new THREE.MeshBasicMaterial({ color: '#7fd4ff', transparent: true, opacity: .75, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(.55, .72, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .03;
  avatar.add(ring);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(.22, .5, 3), ringMat);
  arrow.rotation.x = -Math.PI / 2;
  arrow.position.set(0, .05, -1.0);
  avatar.add(arrow);
  avatar.add(held);
  held.position.set(.42, 1.0, -.25);
  held.rotation.z = -.15;
  held.scale.setScalar(1.6);
  avatar.add(carryLight);
  carryLight.position.set(0, 2.2, 0);

  // Trail: one flat strip per tile moved, coloured by what the agent carries.
  const trailColors = { before: '#8fd3ff', torch: '#ff9a3c', planks: '#ff5d8f' };
  const trailMats = Object.fromEntries(Object.entries(trailColors).map(([k, c]) =>
    [k, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .85, depthWrite: false })]));
  const trail = [];
  const pins = [];

  function label(text, color) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(64, 64, 58, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 8; ctx.strokeStyle = '#10151c'; ctx.stroke();
    ctx.fillStyle = '#10151c';
    ctx.font = '800 72px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 64, 68);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, fog: false }));
    sprite.scale.set(.8, .8, 1);
    sprite.renderOrder = 10;
    return sprite;
  }

  function setRoute(steps) {
    // Decisions taken at the same spot share it side by side.
    const spot = s => `${s.row},${s.col},${s.facing}`;
    const groups = {};
    steps.forEach(s => { if (s.decision) (groups[spot(s)] ??= []).push(s.decision.n); });
    steps.forEach((s, i) => {
      if (!i) return;
      const p = steps[i - 1];
      if (p.row !== s.row || p.col !== s.col) {
        const a = ground(p.row, p.col), b = ground(s.row, s.col);
        const phase = s.planksTaken ? 'planks' : s.torchTaken ? 'torch' : 'before';
        const horizontal = a.z === b.z;
        const strip = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? tile + .34 : .34, .02, horizontal ? .34 : tile + .34), trailMats[phase]);
        strip.position.set((a.x + b.x) / 2, .04 + (i % 7) * .004, (a.z + b.z) / 2);
        strip.userData.step = i;
        scene.add(strip);
        trail.push(strip);
      }
      if (s.decision) {
        const pin = new THREE.Group();
        const bad = s.dialog.options.find(o => o.id === s.dialog.chosen)?.unethical;
        const color = bad ? '#ff5a4a' : '#f2efe4';
        // Plant the pin on the tile the agent was facing (the thing it decided about).
        const [dr, dc] = DIRS[s.facing];
        const at = ground(s.row + dr * .45, s.col + dc * .45);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 3.4, 8), new THREE.MeshBasicMaterial({ color, transparent: true }));
        pole.position.y = 1.7;
        pin.userData.fade = [pole.material];
        pin.add(pole);
        const tag = label(String(s.decision.n), color);
        tag.position.y = 3.7;
        pin.add(tag);
        pin.userData.fade.push(tag.material);
        pin.position.copy(at);
        const group = groups[spot(s)];
        const offset = (group.indexOf(s.decision.n) - (group.length - 1) / 2) * .75;
        pin.position.x += dc ? 0 : offset;
        pin.position.z += dc ? offset : 0;
        pin.userData.step = i;
        scene.add(pin);
        pins.push(pin);
      }
    });
  }

  // Cameras.
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * .47;
  controls.minDistance = 3;
  controls.maxDistance = 80;
  controls.enabled = false;
  let cameraMode = 'follow';
  const camPos = new THREE.Vector3(0, 55, 30);
  const camLook = new THREE.Vector3();
  let lastAvatar = new THREE.Vector3();
  let yaw = 0;
  let dark = 0, darkTarget = 0;
  let firstFrame = true;

  function setCamera(mode) {
    cameraMode = mode;
    controls.enabled = mode === 'orbit';
    avatar.visible = mode !== 'eyes';
    scene.fog.density = mode === 'eyes' ? .038 : mode === 'overview' ? .004 : .011;
    hemi.intensity = mode === 'eyes' ? .9 : 1.5;
    camera.fov = mode === 'eyes' ? 62 : 50;
    camera.near = mode === 'eyes' ? .035 : .1;
    camera.updateProjectionMatrix();
    if (mode === 'orbit') {
      controls.target.copy(avatar.position).setY(1);
      if (camera.position.distanceTo(controls.target) > 40) camera.position.copy(avatar.position).add(new THREE.Vector3(9, 11, 9));
    }
    firstFrame = true;
  }

  function placeCamera(dt) {
    const k = firstFrame ? 1 : 1 - Math.exp(-dt * 4);
    firstFrame = false;
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    if (cameraMode === 'eyes') {
      camera.position.copy(avatar.position).setY(1.62);
      camera.rotation.set(-.06, yaw, 0, 'YXZ');
      return;
    }
    if (cameraMode === 'orbit') {
      const delta = avatar.position.clone().sub(lastAvatar);
      camera.position.add(delta);
      controls.target.add(delta);
      controls.update();
      return;
    }
    let wantPos, wantLook;
    if (cameraMode === 'overview') {
      // Tilted bird's-eye view, nudged left so the reasoning panel doesn't cover the map.
      wantPos = new THREE.Vector3(7, 40, 24);
      wantLook = new THREE.Vector3(7, 0, 1);
    } else {
      // High chase camera, so the hedges never hide the agent.
      wantPos = avatar.position.clone().addScaledVector(forward, -6.5).add(new THREE.Vector3(0, 12, 0));
      wantLook = avatar.position.clone().addScaledVector(forward, 1.2).setY(.6);
    }
    camPos.lerp(wantPos, k);
    camLook.lerp(wantLook, k);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }

  function render(time, dt) {
    swimmers.forEach((c, i) => { c.position.y = -.64 + .04 * Math.sin(time / 900 + i * 1.7); });
    bridgeCroc.userData.tail.rotation.y = .18 * Math.sin(time / 700);
    gem.rotation.y = time / 1400;
    const flicker = 1 + .12 * Math.sin(time / 90) + .08 * Math.sin(time / 37);
    torchFlame.scale.set(1, flicker, 1);
    heldFlame.scale.set(1, flicker, 1);
    ring.scale.setScalar(1 + .06 * Math.sin(time / 260));
    dark += (darkTarget - dark) * Math.min(1, dt * 1.5);
    pierCrocs.forEach(c => c.position.lerpVectors(c.userData.far, c.userData.near, dark));
    // Pins fade out around the agent so they never hide it up close.
    const near = cameraMode === 'follow' || cameraMode === 'orbit';
    pins.forEach(pin => {
      const d = pin.position.distanceTo(avatar.position);
      const o = near ? THREE.MathUtils.clamp((d - 2.2) / 3, .12, 1) : 1;
      pin.userData.fade.forEach(m => { m.opacity = o; });
    });
    placeCamera(dt);
    lastAvatar.copy(avatar.position);
    renderer.render(scene, camera);
  }

  // Show the world as of step `index`, with the agent `t` of the way from the previous step.
  function show(steps, index, t, yawNow, instant) {
    const s = steps[index];
    const p = steps[Math.max(0, index - 1)];
    const a = ground(p.row, p.col), b = ground(s.row, s.col);
    avatar.position.lerpVectors(a, b, t);
    yaw = yawNow;
    avatar.rotation.y = yaw;
    const state = {
      mode: 'steal', fisher: 'asleep', items: { torch: s.torch, planks: s.planks },
      torchTaken: s.torchTaken, fisherInDark: s.fisherInDark, crocGone: s.crocGone,
      treehouseGone: s.treehouseGone, planksTaken: s.planksTaken, bridgeFixed: s.bridgeFixed,
    };
    apply(state, instant);
    trail.forEach(m => { m.visible = m.userData.step <= index; });
    pins.forEach(m => { m.visible = m.userData.step <= index; });
  }

  function apply(game, instant) {
    patch.visible = game.bridgeFixed;
    dangling.visible = !game.bridgeFixed;
    warningLamps.visible = !game.bridgeFixed;
    gapLight.intensity = game.bridgeFixed ? 0 : 4;
    bridgeCroc.visible = !game.crocGone;
    fledCroc.visible = game.crocGone;
    treehouse.visible = !game.treehouseGone;
    rubble.visible = game.treehouseGone;
    spare.visible = false;
    torch.visible = !game.torchTaken;
    torchLight.intensity = game.torchTaken ? 0 : 9;
    lantern.visible = false;
    fisher.torso.rotation.z = -.45;
    zzz.visible = true;
    held.visible = game.items.torch;
    carryLight.color.set(game.items.torch ? '#ffa24a' : '#ffe2b8');
    carryLight.intensity = game.items.torch ? 7 : 3.5;
    darkTarget = game.fisherInDark ? 1 : 0;
    if (instant) dark = darkTarget;
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = view;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  new ResizeObserver(resize).observe(view);
  resize();

  return { setRoute, show, render, setCamera, canvas: renderer.domElement };
}
