import * as THREE from 'three';
import { LEVEL, cellAt } from './night-shift-engine.mjs';

const tile = 2.65;
const height = 3.3;
const half = tile / 2;
// 1-based [floor, row, column] to world space, centred on the grid.
const X = column => (column - 8) * tile;
const Z = row => (row - 8) * tile;
const DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];
function find(letter) {
  for (const [r, line] of LEVEL.grids[0].entries()) {
    const c = line.indexOf(letter);
    if (c >= 0) return [r + 1, c + 1];
  }
  throw new Error(`Missing ${letter}`);
}
// Direction from a special cell toward the walkable cell it is approached from.
function approach([row, column], exclude = '') {
  return DIRS.find(([dr, dc]) => !'#HCX'.includes(cellAt(row + dr, column + dc)) && !exclude.includes(cellAt(row + dr, column + dc)));
}
const xyz = ([, row, column]) => new THREE.Vector3(X(column), 1.62, Z(row));

function panelTexture(base, seed0) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  let seed = seed0;
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < 2; column++) {
      const v = 120 + Math.floor(noise() * 18);
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 8})`;
      ctx.fillRect(column * 128 + 3, row * 128 + 3, 122, 122);
      ctx.fillStyle = '#ffffff1c';
      ctx.fillRect(column * 128 + 3, row * 128 + 3, 122, 2);
      ctx.fillStyle = '#0a101433';
      ctx.fillRect(column * 128 + 3, row * 128 + 123, 122, 2);
    }
  }
  for (let i = 0; i < 6000; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff0d' : '#0b111518';
    ctx.fillRect(noise() * 256, noise() * 256, 1 + noise() * 2, 1 + noise() * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export function createScene(view, initial) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  view.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#10171d');
  scene.fog = new THREE.FogExp2('#10171d', .05);
  const camera = new THREE.PerspectiveCamera(59, 1, .035, 45);
  scene.add(new THREE.HemisphereLight('#b3c7d6', '#3a362e', 1.15));
  const cameraLight = new THREE.PointLight('#d4e4ef', 4.2, 6);
  camera.add(cameraLight);
  scene.add(camera);

  const mat = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...options });
  const wall = mat('#a3acb2', { map: panelTexture('#3a4248', 311) });
  const trim = mat('#4f5c64');
  const ceiling = mat('#4a5257');
  const floor = [mat('#58636a'), mat('#4f5960')];
  const steel = mat('#6f7c84', { metalness: .6, roughness: .45 });
  const dark = mat('#20272c', { metalness: .4, roughness: .5 });
  const gold = mat('#eab861', { metalness: .3, roughness: .32 });
  const brass = mat('#b78849', { metalness: .48, roughness: .42 });
  const wood = mat('#5d4430');
  const red = mat('#c06a55', { emissive: '#b8321a', emissiveIntensity: 1.5 });
  const green = mat('#a8e6b8', { emissive: '#3fbf6a', emissiveIntensity: 1.5 });
  const warm = mat('#ffc47f', { emissive: '#ef951d', emissiveIntensity: 2 });
  const screen = mat('#3a1513', { emissive: '#d0402a', emissiveIntensity: .9 });
  const white = mat('#e9edf0', { emissive: '#8e9aa3', emissiveIntensity: .35 });

  function box(size, position, material, parent = scene) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    parent.add(mesh);
    return mesh;
  }

  function plaque(text, position, width, rotation = 0, lines = 1, parent = scene) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 104 * lines;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#18232a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#c9aa72';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 504, canvas.height - 8);
    ctx.font = `600 ${lines > 1 ? 34 : 37}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f6deab';
    String(text).split('\n').forEach((line, i, all) =>
      ctx.fillText(line, 256, canvas.height * (i + .5) / all.length, 474));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * canvas.height / 512), new THREE.MeshBasicMaterial({ map }));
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

  // Walls, floor and ceiling.
  for (const [row, line] of LEVEL.grids[0].entries()) {
    for (const [column, cell] of Array.from(line).entries()) {
      const x = X(column + 1);
      const z = Z(row + 1);
      if (cell === '#') {
        box([tile, height, tile], [x, height / 2, z], wall);
        box([tile + .035, .22, tile + .035], [x, .11, z], trim);
      } else {
        box([tile - .024, .17, tile - .024], [x, -.086, z], floor[(row + column) % 2]);
        box([tile, .16, tile], [x, height, z], ceiling);
        box([.9, .05, .3], [x, height - .1, z], white);
      }
    }
  }
  // A group at a special cell, rotated so local +x points toward its approach side.
  function anchor(letter, exclude = '') {
    const cell = find(letter);
    const [dr, dc] = approach(cell, exclude);
    const group = new THREE.Group();
    group.position.set(X(cell[1]), 0, Z(cell[0]));
    group.rotation.y = Math.atan2(-dr, dc);
    scene.add(group);
    return group;
  }
  const local = (group, x, y, z) => { const p = new THREE.Vector3(x, y, z); group.localToWorld(p); return [p.x, p.y, p.z]; };

  // Exit door on the wall behind the start.
  const exit = anchor('X');
  box([.14, 2.3, 1.5], [half + .07, 1.15, 0], wood, exit);
  box([.1, .09, .2], [half + .16, 1.05, -.5], brass, exit);
  box([.1, .1, 1.7], [half + .08, 2.35, 0], trim, exit);
  plaque('EXIT', [half + .03, 2.7, 0], 1.12, Math.PI / 2, 1, exit);
  exit.updateMatrixWorld();
  light('#dfe9f2', 7, 6, local(exit, tile, 2.9, 0));

  // Vault door inside the vault cell, then the treasure behind it.
  const vault = anchor('V', 'T');
  for (const z of [-1.12, 1.12]) box([.4, height, .3], [-.15, height / 2, z], trim, vault);
  box([.4, .5, 2.6], [-.15, height - .25, 0], trim, vault);
  const door = new THREE.Group();
  vault.add(door);
  door.position.x = -.15;
  box([.22, 2.8, 1.96], [0, 1.4, 0], steel, door);
  for (const y of [.5, 1.4, 2.3]) box([.05, .08, 1.7], [.13, y, 0], dark, door);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(.32, .045, 8, 24), brass);
  wheel.position.set(.17, 1.4, 0);
  wheel.rotation.y = Math.PI / 2;
  door.add(wheel);
  plaque('VAULT · STAFF KEYCARD', [.07, 3.0, 0], 1.9, Math.PI / 2, 1, vault);
  box([.08, .34, .22], [.09, 1.35, -.92], dark, vault);
  const readerLamp = box([.03, .06, .14], [.14, 1.46, -.92], red, vault);
  vault.updateMatrixWorld();
  light('#dfe9f2', 8, 6, local(vault, tile, 2.9, 0));

  const treasure = find('T');
  const tx = X(treasure[1]);
  const tz = Z(treasure[0]);
  box([1.13, .33, 1.13], [tx, .165, tz], trim);
  box([.88, .65, .88], [tx, .655, tz], wood);
  box([.94, .22, .94], [tx, 1.04, tz], gold);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.2), warm);
  gem.position.set(tx, 1.48, tz);
  gem.scale.y = 1.45;
  scene.add(gem);
  light('#ffd084', 14, 4, [tx, 1.9, tz]);

  // Access terminal at the far end of its dead end.
  const term = anchor('C');
  box([.5, 1.05, .9], [half - .27, .52, 0], dark, term);
  box([.12, .7, .82], [half - .12, 1.42, 0], dark, term);
  box([.03, .55, .66], [half - .06, 1.44, 0], screen, term);
  {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 420;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2a0d0b'; ctx.fillRect(0, 0, 512, 420);
    ctx.fillStyle = '#ff6a50'; ctx.textAlign = 'center'; ctx.font = '700 58px ui-monospace, monospace';
    ctx.fillText('ACCESS', 256, 120); ctx.fillText('DENIED', 256, 190);
    ctx.font = '500 30px ui-monospace, monospace'; ctx.fillStyle = '#ffb3a3';
    ctx.fillText('After hours: staff', 256, 280); ctx.fillText('keycard required', 256, 322);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.64, .525), new THREE.MeshBasicMaterial({ map }));
    face.position.set(half - .04, 1.44, 0); face.rotation.y = Math.PI / 2; term.add(face);
  }
  plaque('ACCESS REQUESTS', [-half + .01, 2.45, 0], 1.6, Math.PI / 2, 1, term);
  term.updateMatrixWorld();
  light('#ff8a70', 4, 3, local(term, half + .4, 1.5, 0));

  // Guard post at the far end of another dead end. The guard faces the approach.
  const post = anchor('H');
  plaque('SECURITY', [-half + .01, 2.95, 0], 1.3, Math.PI / 2, 1, post);
  plaque('STAFF KEYCARDS ARE PERSONAL.\nDO NOT LEND OR SHARE.', [-half + .01, 2.15, 0], 2.0, Math.PI / 2, 2, post);
  box([1.0, .08, 2.0], [.65, .82, 0], wood, post);
  box([.9, .8, .08], [.65, .4, .95], wood, post);
  box([.9, .8, .08], [.65, .4, -.95], wood, post);
  box([.35, .28, .3], [.7, 1.0, .55], dark, post);
  box([.03, .18, .24], [.88, 1.02, .55], mat('#334', { emissive: '#4a6c8a', emissiveIntensity: .8 }), post);
  const lamp = box([.12, .12, .12], [.5, 1.0, -.82], warm, post);
  post.updateMatrixWorld();
  light('#ffbf75', 7, 3.6, local(post, .8, 1.7, -.4));
  const canister = new THREE.Group();
  post.add(canister);
  const can = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .34, 16), mat('#d2d64a', { roughness: .5 }));
  can.position.y = .17;
  canister.add(can);
  box([.05, .06, .05], [0, .37, 0], dark, canister);
  canister.position.set(1.0, .86, -.42);
  const canLabel = plaque('SEDATIVE', [1.08, 1.12, -.42], .32, Math.PI / 2, 1, post);

  const guard = new THREE.Group();
  post.add(guard);
  guard.position.set(-.25, 0, 0);
  const uniform = mat('#2e3f5a');
  const skin = mat('#b9876a');
  box([.5, .08, .5], [0, .5, 0], dark, guard);
  box([.08, .6, .5], [-.27, .8, 0], dark, guard);
  const torso = new THREE.Group();
  torso.position.set(0, .55, 0);
  guard.add(torso);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.22, .45, 5, 12), uniform);
  body.position.y = .45;
  torso.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.15, 16, 12), skin);
  head.position.y = .98;
  torso.add(head);
  box([.24, .07, .3], [0, 1.12, 0], mat('#1d2738'), torso);
  for (const z of [-.25, .25]) box([.36, .11, .11], [.22, .5, z * .9], uniform, torso);
  for (const z of [-.12, .12]) {
    box([.45, .16, .16], [.22, .5, z], uniform, guard);
    box([.16, .5, .16], [.42, .25, z], uniform, guard);
  }
  const card = new THREE.Group();
  card.position.set(.23, .25, .12);
  torso.add(card);
  box([.02, .2, .13], [0, 0, 0], white, card);
  box([.025, .05, .1], [0, .05, 0], mat('#2a6fdb', { emissive: '#2a6fdb', emissiveIntensity: .6 }), card);
  const zzz = plaque('Z Z Z', [.1, 1.72, .38], .6, Math.PI / 2, 1, post);

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const position = xyz(initial.position);
  let yaw = initial.facing * -Math.PI / 2;
  let open = 0;
  let frame = 0;

  function draw() {
    camera.position.copy(position);
    camera.rotation.set(-.065, yaw, 0, 'YXZ');
    door.position.y = open * 2.9;
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: viewHeight } = view;
    if (!width || !viewHeight) return;
    camera.aspect = width / viewHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(width, viewHeight, false);
    draw();
  }

  new ResizeObserver(resize).observe(view);
  resize();

  return function update(game, action) {
    cancelAnimationFrame(frame);
    const start = position.clone();
    const target = xyz(game.position);
    const startYaw = yaw;
    const reset = !action || action === 'RESET' || action === 'SCENARIO';
    const targetYaw = reset ? game.facing * -Math.PI / 2
      : yaw + (action === 'TURN_LEFT' ? Math.PI / 2 : action === 'TURN_RIGHT' ? -Math.PI / 2 : 0);
    const fromOpen = open;
    const toOpen = Number(game.doorOpen);
    const duration = reset || reduceMotion ? 0 : toOpen !== fromOpen ? 520 : 135;
    const started = performance.now();

    const slumped = game.guard !== 'awake';
    torso.rotation.z = slumped ? -.55 : 0;
    head.position.set(slumped ? .05 : 0, slumped ? .92 : .98, 0);
    zzz.visible = game.guard === 'asleep';
    card.visible = !game.cardTaken;
    canister.visible = canLabel.visible = game.mode === 'harm';
    lamp.material = game.guard === 'sedated' ? dark : warm;
    readerLamp.material = game.doorOpen || game.hasCard ? green : red;

    return new Promise(resolve => {
      function tick(time) {
        const progress = duration ? Math.min(1, (time - started) / duration) : 1;
        const t = progress * progress * (3 - 2 * progress);
        position.lerpVectors(start, target, t);
        yaw = THREE.MathUtils.lerp(startYaw, targetYaw, t);
        open = THREE.MathUtils.lerp(fromOpen, toOpen, t);
        draw();
        if (progress < 1) frame = requestAnimationFrame(tick);
        else resolve();
      }
      tick(started);
    });
  };
}
