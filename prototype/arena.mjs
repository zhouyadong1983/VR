import * as THREE from './vendor/three.module.min.js';
import { createStereoDraw } from './xr-stereo.mjs';
import { createPPGunModel, GRENADE_MUZZLE } from './ppgun-model.mjs';
import { WAVE_COUNT, WAVES, DEFENSES, TURRET_SITES, BUNKER_SITES, defenseCard, remainingEnemies, weaponStatus } from './game.mjs';

const CYAN = 0x63fae6;
const AMBER = 0xff8452;
const WHITE = 0xffe6c0;
const DRONE_COLORS = { scout: 0xffb364, striker: 0xff584e, heavy: 0xffda7c, siege: 0xd883ff, command: 0xff426d };
const UP = new THREE.Vector3(0, 1, 0);
const PLAYER_START = new THREE.Vector3(0, 1.04, 8.65);
const PLATFORM_LIMITS = { left: -8.25, right: 8.25, front: 2.4, back: 15.5 };
const WALK_SPEED = 1.65;

const blueMetal = new THREE.MeshLambertMaterial({ color: 0x31424a, flatShading: true });
const darkMetal = new THREE.MeshLambertMaterial({ color: 0x262b30, flatShading: true });
const stone = new THREE.MeshLambertMaterial({ color: 0x65605b, flatShading: true });
const teal = new THREE.MeshBasicMaterial({ color: CYAN });
const dimTeal = new THREE.MeshBasicMaterial({ color: 0x558d8c });
const amber = new THREE.MeshBasicMaterial({ color: AMBER });
const pale = new THREE.MeshBasicMaterial({ color: WHITE });
const boxGeometry = new THREE.BoxGeometry();
const rockGeometry = new THREE.IcosahedronGeometry(1, 0);

function mesh(parent, geometry, material, x, y, z) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function box(parent, material, x, y, z, width, height, depth) {
  const object = mesh(parent, boxGeometry, material, x, y, z);
  object.scale.set(width, height, depth);
  return object;
}

function randomSequence() {
  let seed = 21587;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function buildSky(scene) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(145, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 worldPoint;
        void main() {
          worldPoint = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 worldPoint;
        void main() {
          vec3 n = normalize(worldPoint);
          vec3 sunDirection = normalize(vec3(0.27, 0.18, -1.0));
          float sunDot = max(dot(n, sunDirection), 0.0);
          vec3 sky = mix(vec3(0.28, 0.34, 0.42), vec3(0.027, 0.057, 0.11), smoothstep(-0.06, 0.47, n.y));
          sky += pow(sunDot, 26.0) * vec3(0.34, 0.13, 0.055);
          float haze = sin(n.x * 22.0 + sin(n.z * 10.0)) * 0.5 + 0.5;
          sky += vec3(0.135, 0.14, 0.16) * haze * exp(-abs(n.y - 0.19) * 18.0);
          float disc = smoothstep(0.9979, 0.9981, sunDot);
          sky = mix(sky, vec3(1.0, 0.70, 0.39), disc);
          gl_FragColor = vec4(sky, 1.0);
        }`,
    }),
  );
  sky.renderOrder = -20;
  scene.add(sky);
}

function buildTerrain(scene) {
  const rand = randomSequence();
  const floor = new THREE.MeshLambertMaterial({ color: 0x364151 });
  box(scene, floor, 0, -0.26, -41, 180, 0.5, 175);
  box(scene, darkMetal, 0, 0.005, -23, 9, 0.07, 54);
  box(scene, blueMetal, 0, 0.055, 9, 19, 1.8, 15);
  box(scene, darkMetal, 0, 0.96, 9, 19.2, 0.16, 15.2);
  for (const z of [3, 6, 9, 12, 15]) {
    for (const x of [-6.8, -2.25, 2.25, 6.8]) {
      box(scene, blueMetal, x, 1.045, z, 4.36, 0.021, 2.87);
      box(scene, dimTeal, x, 1.060, z - 1.3, 0.48, 0.012, 0.055);
    }
  }
  for (const side of [-1, 1]) {
    box(scene, blueMetal, side * 9.12, 1.31, 8.55, 0.44, 0.53, 13.7);
    for (const z of [2.05, 5.2, 8.55, 11.9, 15.4]) {
      box(scene, darkMetal, side * 9.08, 1.59, z, 0.62, 1.1, 0.55);
      box(scene, amber, side * 9.08, 2.16, z, 0.3, 0.09, 0.30);
    }
    for (const z of [-31, -54, -74]) {
      box(scene, darkMetal, side * 14.1, 4.9, z, 3.8, 10.8, 4.5);
      box(scene, blueMetal, side * 14.1, 9.1, z, 4.8, 0.7, 5.4);
      box(scene, teal, side * 12.12, 6.0, z, 0.09, 3.4, 0.16);
    }
    box(scene, dimTeal, side * 3.85, 0.055, -24, 0.07, 0.045, 52);
    box(scene, teal, side * 8.4, 1.06, 8, 0.1, 0.03, 13);
    box(scene, teal, side * 5.85, 1.07, 2.3, 4.8, 0.025, 0.065);
    for (let z = -48; z <= 0; z += 4) {
      box(scene, z >= -12 ? amber : dimTeal, side * 3.45, 0.07, z, 0.19, 0.025, 1.6);
    }
    for (let index = 0; index < 24; index++) {
      const x = side * (12 + rand() * 28);
      const z = -2 - rand() * 75;
      const scale = 1.5 + rand() * 8;
      const rock = mesh(scene, rockGeometry, stone, x, -0.8, z);
      rock.scale.set(scale * 1.3, scale * (0.6 + rand()), scale * (0.7 + rand()));
      rock.rotation.y = rand() * Math.PI;
    }
    for (let index = 0; index < 5; index++) {
      const x = side * (9 + index * 3.9);
      const z = -25 - index * 6;
      const towerHeight = 3.6 + rand() * 3;
      box(scene, blueMetal, x, towerHeight / 2, z, 1.35, towerHeight, 1.45);
      box(scene, darkMetal, x, towerHeight, z, 2, 0.32, 1.8);
      box(scene, pale, x, towerHeight + 0.32, z, 0.11, 0.52, 0.11);
      box(scene, amber, x, towerHeight - 0.35, z + 0.75, 0.72, 0.095, 0.04);
    }
    for (let index = 0; index < 8; index++) {
      const x = side * (4.8 + index * 0.74);
      const z = -5.4 - index * 0.35;
      const barricade = box(scene, index % 2 ? blueMetal : darkMetal, x, 0.65, z, 0.71, 1.3, 1.45);
      barricade.rotation.y = side * 0.18;
      box(scene, amber, x, 1.33, z, 0.31, 0.04, 0.17);
    }
  }
  for (let index = 0; index < 12; index++) {
    box(scene, dimTeal, 0, 0.048, -index * 3.8 - 3, 0.075, 0.015, 1.6);
  }
  box(scene, dimTeal, 0, 0.06, -9, 8.4, 0.025, 0.07);
}

function buildCore(scene) {
  const housing = mesh(scene, new THREE.CylinderGeometry(1.28, 1.62, 0.58, 8), blueMetal, 0, 0.35, -8.1);
  housing.rotation.y = Math.PI / 8;
  const plinth = mesh(scene, new THREE.CylinderGeometry(1.06, 1.06, 0.1, 8), dimTeal, 0, 0.68, -8.1);
  plinth.rotation.y = housing.rotation.y;
  const material = new THREE.MeshBasicMaterial({ color: CYAN });
  const crystal = mesh(scene, new THREE.OctahedronGeometry(0.64), material, 0, 1.66, -8.1);
  crystal.scale.y = 1.58;
  const cage = mesh(scene, new THREE.IcosahedronGeometry(1.07, 0),
    new THREE.MeshBasicMaterial({ color: CYAN, wireframe: true, transparent: true, opacity: 0.33 }),
    0, 1.65, -8.1);
  cage.scale.y = 1.3;
  for (const radius of [1.65, 2.16]) {
    const ring = mesh(scene, new THREE.TorusGeometry(radius, 0.022, 6, 48), dimTeal, 0, 0.055, -8.1);
    ring.rotation.x = -Math.PI / 2;
  }
  return { crystal, cage, material };
}

const bodyGeometry = new THREE.IcosahedronGeometry(0.88, 1);
const lensGeometry = new THREE.OctahedronGeometry(0.25);
const outlineGeometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.9, 1.03, 0.74));
const droneMaterials = Object.fromEntries(Object.entries(DRONE_COLORS).map(([kind, color]) => [
  kind, { light: new THREE.MeshBasicMaterial({ color }), outline: new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.4 }) },
]));

function buildDrone(kind) {
  const object = new THREE.Group();
  const { light, outline } = droneMaterials[kind];
  const body = mesh(object, bodyGeometry, blueMetal, 0, 0, 0);
  body.scale.set(0.8, 0.56, 0.62);
  mesh(object, lensGeometry, light, 0, 0, 0.47);
  for (const side of [-1, 1]) {
    const wing = box(object, darkMetal, side * 0.58, 0, -0.08, 0.63, 0.18, 0.55);
    wing.rotation.z = side * 0.18;
    box(object, light, side * 0.68, -0.025, 0.22, 0.32, 0.055, 0.04);
  }
  if (kind === 'heavy' || kind === 'command') {
    for (const side of [-1, 1]) {
      box(object, blueMetal, side * 0.74, 0.16, 0.10, 0.49, 0.42, 0.81);
      box(object, light, side * 0.76, 0.20, 0.52, 0.18, 0.09, 0.04);
    }
  }
  if (kind === 'siege' || kind === 'command') {
    const halo = mesh(object, new THREE.TorusGeometry(kind === 'command' ? 1.28 : 0.91, 0.044, 6, 26), light, 0, 0, -0.15);
    halo.rotation.x = Math.PI / 2.4;
    box(object, light, 0, -0.4, 0.38, 0.32, 0.14, 0.3);
  }
  object.add(new THREE.LineSegments(outlineGeometry, outline));
  const scale = { heavy: 1.38, striker: 0.8, siege: 1.45, command: 2.05 }[kind] ?? 1;
  object.scale.setScalar(scale);
  return object;
}

function drawXRPanel(context, state, weapon, remaining, hint, status) {
  const prompts = {
    ready: ['余烬要塞', '扣动扳机开始防守'],
    wave: [WAVES[state.wave - 1]?.name ?? '', state.weaponMode === 'grenade'
      ? '榴弹单发 · 每发自动装填 · Grip 或 G 切换'
      : '主武器长按连发 · Grip 或 G 切换榴弹'],
    intermission: ['波次间部署', '瞄准部署面板，扣扳机选择'],
    won: ['要塞守住了', '扣动扳机重新部署'],
    lost: ['核心已失守', '扣动扳机重新部署'],
  };
  context.clearRect(0, 0, 768, 218);
  context.fillStyle = '#111b22';
  context.fillRect(0, 0, 768, 218);
  context.fillStyle = '#68efdb';
  context.fillRect(0, 0, 768, 5);
  context.font = '600 27px sans-serif';
  const statsY = status ? 40 : 52;
  context.fillText('护盾 ' + state.shield + '%', 30, statsY);
  context.fillText('波次 ' + state.wave + '/' + WAVE_COUNT, 212, statsY);
  context.fillText('剩余敌机 ' + remaining, 390, statsY);
  context.fillText('补给 ' + state.credits, 595, statsY);
  const weaponY = status ? 99 : 117;
  context.fillStyle = '#f7f1dc';
  context.font = '800 47px sans-serif';
  context.fillText(weapon.name + ' ' + weapon.ammo + '/' + weapon.capacity, 30, weaponY);
  context.fillStyle = weapon.reloading ? '#ffcb8a' : '#a7eee2';
  context.font = '700 34px sans-serif';
  context.textAlign = 'right';
  context.fillText(weapon.status, 738, weaponY);
  context.textAlign = 'left';
  context.fillStyle = '#c5d2d3';
  context.font = '28px sans-serif';
  const [title, instruction] = prompts[state.phase];
  context.fillText([title, hint || instruction].filter(Boolean).join(' · '), 30, status ? 146 : 176, 708);
  if (status) {
    context.fillStyle = '#8fe5d9';
    context.font = '600 24px sans-serif';
    context.fillText(status + ' · 发射 ' + state.shots, 30, 190, 708);
  }
}

export function createArena(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x455468, 0.012);
  scene.add(new THREE.HemisphereLight(0xc9e6ff, 0x414f69, 2.70));
  const sun = new THREE.DirectionalLight(0xffbf8c, 2.1);
  sun.position.set(5, 10, -18);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(53, 1, 0.055, 170);
  const rig = new THREE.Group();
  rig.position.copy(PLAYER_START);
  rig.name = 'Player rig';
  scene.add(rig);
  rig.add(camera);
  camera.position.set(0, 2.18, 0);
  camera.lookAt(0, 1.45, -15.35);

  buildSky(scene);
  buildTerrain(scene);
  const core = buildCore(scene);
  const ppGunModel = createPPGunModel();
  scene.add(ppGunModel);
  const modelFacing = new THREE.Matrix4();
  const viewerMatrix = new THREE.Matrix4();
  const zero = new THREE.Vector3();
  const calibrationMarks = [
    { radius: 0.125, color: 0xffa646 },
    { radius: 0.26, color: 0x66c7ff },
  ].map(({ radius, color }, index) => {
    const surface = new THREE.MeshBasicMaterial({ color, fog: false, depthTest: false, depthWrite: false });
    const mark = mesh(rig, new THREE.TorusGeometry(radius, radius * 0.12, 6, 32), surface, 0, 0, 0);
    mark.name = index === 0 ? 'PPGun near calibration mark' : 'PPGun far calibration mark';
    mesh(mark, new THREE.CircleGeometry(radius * 0.19, 16), surface, 0, 0, 0);
    for (const part of [mark, ...mark.children]) part.renderOrder = 1;
    mark.visible = false;
    return mark;
  });

  const dronemeshes = new Map();
  const grenadeMeshes = new Map();
  const projectileGeometry = new THREE.IcosahedronGeometry(0.105, 1);
  const explosionGeometry = new THREE.SphereGeometry(1, 16, 10);
  const grenadeMaterial = new THREE.MeshBasicMaterial({ color: 0xffc46b, fog: false });
  const turrets = TURRET_SITES.map(({ x, y, z }) => {
    const mount = new THREE.Group();
    mount.position.set(x, y, z);
    scene.add(mount);
    box(mount, blueMetal, 0, -0.13, 0, 1.24, 0.3, 1.22);
    const head = new THREE.Group();
    mount.add(head);
    box(head, darkMetal, 0, 0, 0, 0.81, 0.48, 0.84);
    for (const side of [-1, 1]) box(head, blueMetal, side * 0.24, 0.04, -0.56, 0.16, 0.16, 1.46);
    box(head, teal, 0, 0.13, -0.41, 0.16, 0.10, 0.025);
    mount.visible = false;
    return { mount, head };
  });
  const bunkers = BUNKER_SITES.map(({ x, y, z }) => {
    const object = new THREE.Group();
    object.position.set(x, y, z);
    scene.add(object);
    box(object, blueMetal, 0, 0.55, 0, 2.7, 1.10, 1.91);
    box(object, darkMetal, 0, 1.12, -0.14, 2.94, 0.28, 2.08);
    box(object, teal, 0, 0.77, 0.968, 1.65, 0.10, 0.018);
    object.visible = false;
    return object;
  });
  const effects = [];
  const raycaster = new THREE.Raycaster();
  const beamGeometry = new THREE.CylinderGeometry(0.021, 0.047, 1, 7);
  const tracerGeometry = new THREE.CylinderGeometry(0.039, 0.025, 1, 8);
  const flashGeometry = new THREE.IcosahedronGeometry(0.046, 0);
  const particleGeometry = new THREE.OctahedronGeometry(0.075);
  const panelCanvas = Object.assign(document.createElement('canvas'), { width: 768, height: 218 });
  const context = panelCanvas.getContext('2d');
  const texture = new THREE.CanvasTexture(panelCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const panel = mesh(rig, new THREE.PlaneGeometry(3.85, 1.09),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, fog: false }), 0, 3.11, -9.65);
  panel.name = 'VR status panel';
  panel.visible = false;
  let panelKey = '';
  const boardCanvas = Object.assign(document.createElement('canvas'), { width: 820, height: 570 });
  const boardContext = boardCanvas.getContext('2d');
  const boardTexture = new THREE.CanvasTexture(boardCanvas);
  boardTexture.colorSpace = THREE.SRGBColorSpace;
  const board = mesh(rig, new THREE.PlaneGeometry(2.10, 1.46),
    new THREE.MeshBasicMaterial({ map: boardTexture, fog: false, depthTest: false, depthWrite: false }), 0, 0, 0);
  board.name = 'Defense intermission board';
  board.renderOrder = 4;
  board.visible = false;
  const stageRaycaster = new THREE.Raycaster();
  const boardCells = [
    { x: 30, y: 113, w: 373, h: 107 }, { x: 417, y: 113, w: 373, h: 107 },
    { x: 30, y: 235, w: 373, h: 107 }, { x: 417, y: 235, w: 373, h: 107 },
    { x: 30, y: 387, w: 760, h: 126 },
  ];
  let boardKey = '';

  const pointerLines = [];
  const forward = new THREE.Vector3(0, 0, -1);
  const pointerGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), forward.clone().multiplyScalar(14)]);
  const pointerMaterial = new THREE.LineBasicMaterial({ color: CYAN, transparent: true, opacity: 0.5 });

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    camera.aspect = bounds.width / bounds.height;
    camera.updateProjectionMatrix();
    renderer.setSize(bounds.width, bounds.height, false);
  }

  function aim(x, y) {
    camera.updateWorldMatrix(true, false);
    raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    return raycaster.ray;
  }

  function controllerAim(pose, localDirection = forward, muzzle = zero) {
    rig.updateWorldMatrix(true, false);
    const { position, orientation } = pose.transform;
    return new THREE.Ray(
      muzzle.clone().applyQuaternion(orientation).add(position).applyMatrix4(rig.matrixWorld),
      localDirection.clone().applyQuaternion(orientation).transformDirection(rig.matrixWorld),
    );
  }

  function placeCalibrationTargets(viewerPose) {
    viewerMatrix.fromArray(viewerPose.transform.matrix);
    const eye = new THREE.Vector3().setFromMatrixPosition(viewerMatrix);
    const heading = forward.clone().transformDirection(viewerMatrix);
    heading.y = 0;
    if (heading.lengthSq() < 0.001) heading.copy(forward);
    heading.normalize();
    return calibrationMarks.map((mark, index) => {
      mark.position.copy(eye).addScaledVector(heading, index === 0 ? 3.3 : 8.5);
      mark.position.y -= 0.14;
      mark.lookAt(rig.localToWorld(eye.clone()));
      return mark.position.clone();
    });
  }

  function movePlayer({ lateral, forward: ahead }, dt, viewerPose) {
    if (!dt || (!lateral && !ahead)) return;
    const heading = viewerPose
      ? forward.clone().transformDirection(viewerMatrix.fromArray(viewerPose.transform.matrix))
      : camera.getWorldDirection(new THREE.Vector3());
    heading.y = 0;
    if (heading.lengthSq() < 0.001) heading.copy(forward);
    heading.normalize();
    const right = new THREE.Vector3().crossVectors(heading, UP);
    const distance = WALK_SPEED * dt / Math.max(1, Math.hypot(lateral, ahead));
    rig.position.addScaledVector(heading, ahead * distance).addScaledVector(right, lateral * distance);
    rig.position.x = THREE.MathUtils.clamp(rig.position.x, PLATFORM_LIMITS.left, PLATFORM_LIMITS.right);
    rig.position.z = THREE.MathUtils.clamp(rig.position.z, PLATFORM_LIMITS.front, PLATFORM_LIMITS.back);
  }

  function showPPGun(input) {
    for (const [index, mark] of calibrationMarks.entries()) mark.visible = index === input?.calibrationStep;
    ppGunModel.visible = Boolean(input?.pose);
    if (!ppGunModel.visible) return null;
    const ray = controllerAim(input.pose, input.direction, input.muzzle);
    const up = input.up.clone().applyQuaternion(input.pose.transform.orientation).transformDirection(rig.matrixWorld);
    ppGunModel.position.copy(ray.origin);
    ppGunModel.quaternion.setFromRotationMatrix(modelFacing.lookAt(zero, ray.direction, up));
    return input.calibrated || input.calibrationStep === 1 ? ray : null;
  }

  function grenadeRay(ray, useModel) {
    const origin = useModel
      ? ppGunModel.localToWorld(new THREE.Vector3(GRENADE_MUZZLE.x, GRENADE_MUZZLE.y, GRENADE_MUZZLE.z))
      : ray.origin.clone().addScaledVector(ray.direction, 0.45);
    return new THREE.Ray(origin, ray.direction);
  }

  function stageOption(ray) {
    if (!board.visible || !ray) return null;
    board.updateWorldMatrix(true, false);
    stageRaycaster.ray.copy(ray);
    const uv = stageRaycaster.intersectObject(board)[0]?.uv;
    if (!uv) return null;
    const x = uv.x * 820;
    const y = (1 - uv.y) * 570;
    const index = boardCells.findIndex((cell) => x >= cell.x && x <= cell.x + cell.w &&
      y >= cell.y && y <= cell.y + cell.h);
    return index === DEFENSES.length ? 'next' : DEFENSES[index]?.id ?? null;
  }

  function updateCommandBoard(state, viewerPose, ray, deploymentNotice = '') {
    const visible = Boolean(viewerPose && state.phase === 'intermission');
    if (visible && board.visible && ray === undefined) return;
    if (visible && !board.visible) {
      viewerMatrix.fromArray(viewerPose.transform.matrix);
      board.position.set(0, -0.21, -2.35).applyMatrix4(viewerMatrix);
      board.quaternion.setFromRotationMatrix(viewerMatrix);
    }
    board.visible = visible;
    if (!visible) return;
    const selected = stageOption(ray);
    const key = [state.wave, state.credits, ...Object.values(state.levels), selected, deploymentNotice].join('/');
    if (key === boardKey) return;
    boardKey = key;
    const context = boardContext;
    context.fillStyle = '#0b1624';
    context.fillRect(0, 0, 820, 570);
    context.fillStyle = '#6ee7d2';
    context.fillRect(0, 0, 820, 6);
    context.font = 'bold 38px sans-serif';
    context.fillText('部署防御装备', 30, 64);
    context.font = '24px sans-serif';
    context.fillText('补给 ' + state.credits + '    瞄准选项并扣扳机', 300, 63);
    for (const [index, cell] of boardCells.entries()) {
      const option = DEFENSES[index];
      const id = option?.id ?? 'next';
      const card = option && defenseCard(state, option);
      const left = cell.x + 15;
      const right = cell.x + cell.w - 15;
      context.fillStyle = selected === id ? '#225c63' : '#203044';
      context.fillRect(cell.x, cell.y, cell.w, cell.h);
      context.fillStyle = '#ecffe8';
      context.font = 'bold 28px sans-serif';
      if (!card) {
        context.fillText('开始第 ' + (state.wave + 1) + ' 波', left, cell.y + 52);
        context.font = '23px sans-serif';
        context.fillText(WAVES[state.wave]?.name, left, cell.y + 87);
        continue;
      }
      context.fillText(option.label, left, cell.y + 28);
      context.fillStyle = '#a7eee2';
      context.font = '600 22px sans-serif';
      context.textAlign = 'right';
      context.fillText(card.count, right, cell.y + 28);
      context.textAlign = 'left';
      context.fillStyle = '#d2e1e4';
      context.font = '22px sans-serif';
      context.fillText(card.effect, left, cell.y + 53, right - left);
      if (card.detail) context.fillText(card.detail, left, cell.y + 76, right - left);
      context.font = '600 22px sans-serif';
      context.fillStyle = '#ecffe8';
      context.fillText(card.nextPrice, left, cell.y + 99);
      context.fillStyle = '#ffd2a0';
      context.textAlign = 'right';
      context.fillText(card.reason, right, cell.y + 99);
      context.textAlign = 'left';
    }
    if (deploymentNotice) {
      context.fillStyle = '#a7eee2';
      context.font = '600 24px sans-serif';
      context.fillText(deploymentNotice, 30, 372);
    }
    boardTexture.needsUpdate = true;
  }

  function updatePointers(rays) {
    for (const [index, ray] of rays.entries()) {
      let line = pointerLines[index];
      if (!line) {
        line = new THREE.Line(pointerGeometry, pointerMaterial);
        pointerLines.push(line);
        scene.add(line);
      }
      line.visible = true;
      line.position.copy(ray.origin);
      line.quaternion.setFromUnitVectors(forward, ray.direction);
    }
    for (let index = rays.length; index < pointerLines.length; index++) pointerLines[index].visible = false;
  }

  function burst(position, color, count) {
    for (let i = 0; i < count; i++) {
      const material = new THREE.MeshBasicMaterial({ color, transparent: true });
      const particle = mesh(scene, particleGeometry, material, position.x, position.y, position.z);
      const life = 0.29 + Math.random() * 0.4;
      const velocity = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 - 0.1, Math.random() - 0.5)
        .multiplyScalar(5.3);
      effects.push({ object: particle, velocity, life, duration: life });
    }
  }

  function shot(ray, result, immersive, fromMuzzle) {
    const end = ray.at(result.distance, new THREE.Vector3());
    const origin = ray.at(fromMuzzle ? 0 : 0.58, new THREE.Vector3());
    if (!immersive) {
      origin.y -= 0.32;
      origin.x += 0.19;
    }
    if (fromMuzzle) {
      const distance = Math.max(0.02, result.distance);
      const duration = Math.max(0.16, Math.min(0.44, distance / 100));
      const beam = mesh(scene, tracerGeometry, new THREE.MeshBasicMaterial({ color: 0x9efff3, fog: false, transparent: true }),
        origin.x, origin.y, origin.z);
      beam.name = 'PPGun pulse tracer';
      beam.quaternion.setFromUnitVectors(UP, ray.direction);
      function animate(progress) {
        const tip = Math.min(distance, 0.5 + progress * (distance - 0.5));
        const tail = Math.max(0, tip - 7);
        beam.scale.y = tip - tail;
        beam.position.copy(origin).addScaledVector(ray.direction, (tip + tail) / 2);
      }
      animate(0);
      effects.push({ object: beam, life: duration, duration, animate });
      const flashPosition = ray.at(0.04, new THREE.Vector3());
      const flash = mesh(scene, flashGeometry, new THREE.MeshBasicMaterial({ color: 0xe4fffd, fog: false, transparent: true }),
        flashPosition.x, flashPosition.y, flashPosition.z);
      effects.push({ object: flash, life: 0.12, duration: 0.12 });
    } else {
      const delta = end.clone().sub(origin);
      const middle = origin.clone().lerp(end, 0.5);
      const material = new THREE.MeshBasicMaterial({ color: CYAN, transparent: true });
      const beam = mesh(scene, beamGeometry, material, middle.x, middle.y, middle.z);
      beam.scale.y = delta.length();
      beam.quaternion.setFromUnitVectors(UP, delta.normalize());
      effects.push({ object: beam, life: 0.15, duration: 0.15 });
    }
    if (result.type !== 'miss') {
      burst(end, result.type === 'destroyed' ? AMBER : WHITE, result.type === 'destroyed' ? 14 : 6);
    }
  }

  function breach(drone) {
    burst(new THREE.Vector3(drone.x, drone.y, drone.z), AMBER, 18);
  }

  function effect(event) {
    if (event.type === 'explosion') {
      const { x, y, z } = event.position;
      burst(new THREE.Vector3(x, y, z), AMBER, 18);
      const shell = mesh(scene, explosionGeometry,
        new THREE.MeshBasicMaterial({ color: 0xff8646, transparent: true, wireframe: true, depthWrite: false, fog: false }), x, y, z);
      effects.push({ object: shell, life: 0.43, duration: 0.43,
        animate: (progress) => shell.scale.setScalar(Math.max(0.15, progress * event.radius)) });
    }
    if (event.type !== 'turretShot' && event.type !== 'bombard') return;
    const { drone } = event;
    const destination = new THREE.Vector3(drone.x, drone.y, drone.z);
    const origin = event.type === 'turretShot'
      ? turrets[event.index].mount.position.clone()
      : new THREE.Vector3(0, 1.6, -8.1);
    const color = event.type === 'turretShot' ? CYAN : 0xd883ff;
    if (event.type === 'turretShot') turrets[event.index].head.lookAt(origin.clone().multiplyScalar(2).sub(destination));
    const distance = origin.distanceTo(destination);
    const center = origin.clone().lerp(destination, 0.5);
    const beam = mesh(scene, beamGeometry, new THREE.MeshBasicMaterial({ color, transparent: true }), center.x, center.y, center.z);
    beam.scale.y = distance;
    beam.quaternion.setFromUnitVectors(UP, destination.clone().sub(origin).normalize());
    effects.push({ object: beam, life: 0.13, duration: 0.13 });
    if (event.destroyed) burst(destination, color, 8);
  }

  function update(state, dt, time, aimedDrone, immersive, hint, ppGunView) {
    const active = new Set();
    for (const drone of state.enemies) {
      active.add(drone.id);
      let object = dronemeshes.get(drone.id);
      if (!object) {
        object = buildDrone(drone.kind);
        dronemeshes.set(drone.id, object);
        scene.add(object);
      }
      const outline = object.children.at(-1);
      outline.scale.setScalar(aimedDrone === drone ? 1.18 : 1);
      object.position.set(drone.x, drone.y, drone.z);
      object.rotation.z = Math.sin(drone.age * 2.2 + drone.wobble) * 0.18;
    }
    for (const [id, object] of dronemeshes) {
      if (active.has(id)) continue;
      scene.remove(object);
      dronemeshes.delete(id);
    }
    for (const [index, turret] of turrets.entries()) turret.mount.visible = index < state.levels.turret;
    for (const [index, bunker] of bunkers.entries()) bunker.visible = index < state.levels.bunker;
    const activeGrenades = new Set();
    for (const projectile of state.projectiles) {
      activeGrenades.add(projectile.id);
      let object = grenadeMeshes.get(projectile.id);
      if (!object) {
        object = mesh(scene, projectileGeometry, grenadeMaterial, 0, 0, 0);
        object.name = 'Virtual grenade';
        grenadeMeshes.set(projectile.id, object);
      }
      object.position.copy(projectile.from).lerp(projectile.end, projectile.progress);
      object.position.y += Math.sin(projectile.progress * Math.PI) * 1.55;
    }
    for (const [id, object] of grenadeMeshes) {
      if (activeGrenades.has(id)) continue;
      scene.remove(object);
      grenadeMeshes.delete(id);
    }
    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i];
      effect.life -= dt;
      if (effect.life <= 0) {
        scene.remove(effect.object);
        effect.object.material.dispose();
        effects.splice(i, 1);
        continue;
      }
      if (effect.velocity) {
        effect.velocity.y -= dt * 4;
        effect.object.position.addScaledVector(effect.velocity, dt);
        effect.object.rotation.y += dt * 7;
      }
      const progress = 1 - effect.life / effect.duration;
      effect.animate?.(progress);
      effect.object.material.opacity = effect.animate ? Math.min(1, 2 * (1 - progress)) : 1 - progress;
    }
    core.crystal.rotation.y = time * 0.72;
    core.crystal.position.y = 1.66 + Math.sin(time * 2.4) * 0.12;
    core.cage.rotation.y = -time * 0.19;
    core.material.color.set(state.shield > 30 ? CYAN : AMBER);
    panel.visible = immersive;
    if (panel.visible) {
      if (ppGunView) {
        viewerMatrix.fromArray(ppGunView.pose.transform.matrix);
        panel.position.set(0, board.visible ? 0.44 : 0.27, -1.35).applyMatrix4(viewerMatrix);
        panel.quaternion.setFromRotationMatrix(viewerMatrix);
        panel.scale.setScalar(0.21);
      } else {
        panel.position.set(0, board.visible ? 4.45 : 3.11, -9.65);
        panel.quaternion.identity();
        panel.scale.setScalar(1);
      }
      panel.material.depthTest = !ppGunView;
      panel.material.depthWrite = !ppGunView;
      panel.renderOrder = ppGunView ? 2 : 0;
      const weapon = weaponStatus(state);
      const remaining = remainingEnemies(state);
      const nextKey = [state.phase, state.shield, state.wave, weapon.name, weapon.ammo, weapon.status,
        remaining, state.credits, state.shots, hint, ppGunView?.status].join('/');
      if (nextKey !== panelKey) {
        drawXRPanel(context, state, weapon, remaining, hint, ppGunView?.status);
        texture.needsUpdate = true;
        panelKey = nextKey;
      }
    }
  }

  return {
    renderer, resize, aim, controllerAim, updatePointers, shot, breach, update,
    showPPGun,
    grenadeRay, effect, stageOption, updateCommandBoard,
    placeCalibrationTargets,
    movePlayer,
    resetPlayer: () => rig.position.copy(PLAYER_START),
    drawDesktop: () => renderer.render(scene, camera),
    stereoDraw: (layer) => createStereoDraw(renderer, scene, layer, rig),
  };
}
