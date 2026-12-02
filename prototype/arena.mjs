import * as THREE from './vendor/three.module.min.js';
import { createStereoDraw } from './xr-stereo.mjs';
import { createPPGunModel, GRENADE_MUZZLE } from './ppgun-model.mjs';
import { WAVES, DEFENSES, SQUAD, TURRET_SITES, BUNKER_SITES, STRIKES, BOMB_RELEASE_PROGRESS, PLAYER_START_Z, TERRAIN_COVER, aircraftPosition, coverOccupies, defenseCard, remainingEnemies, strikeWarning, trailHeight, weaponStatus } from './game.mjs';

const CYAN = 0x63fae6;
const AMBER = 0xff8452;
const WHITE = 0xffe6c0;
const UP = new THREE.Vector3(0, 1, 0);
const PLAYER_START = new THREE.Vector3(0, trailHeight(PLAYER_START_Z), PLAYER_START_Z);
const PLATFORM_LIMITS = { left: -8.25, right: 8.25, front: 3.7, back: 15.5 };
const WALK_SPEED = 1.65;
const HUD_SIZE = { width: 768, height: 168 };
const ALERT_SIZE = { width: 460, height: 90 };
const BOARD_SIZE = { width: 780, height: 640 };
const BOARD_CELLS = [
  { x: 18, y: 90, w: 366, h: 181 }, { x: 396, y: 90, w: 366, h: 181 },
  { x: 18, y: 282, w: 366, h: 181 }, { x: 396, y: 282, w: 366, h: 181 },
  { x: 18, y: 532, w: 744, h: 90 },
];
const PHASE_PROMPTS = {
  ready: ['队长，扣扳机开始', '历史启发 · 结局虚构'],
  regroup: ['转移完成', '等待队友会合'],
  won: ['五人已会合', '虚构结局 · 扣扳机重开'],
  lost: ['演练未完成', '虚构分支 · 扣扳机重开'],
};

const matte = color => new THREE.MeshLambertMaterial({ color, flatShading: true });
const limestone = [matte(0x9b9687), matte(0x716d61), matte(0x817f75)];
const valleyFloor = matte(0x5c5a4f);
const autumn = [matte(0xc68b47), matte(0xb7633d), matte(0x9b9a4d), matte(0xccac59), matte(0x826544)];
const wood = matte(0x5e4735);
const skin = matte(0xc29673);
const slate = matte(0x414c4c);
const leather = matte(0x4e3b2d);
const helmet = matte(0x6d6040);
const cloth = matte(0xc3d4c9);
const uniforms = {
  ally: matte(0x617d83), scout: matte(0xae9361), striker: matte(0x9d7548),
  heavy: matte(0x71553b), siege: matte(0x9a7964), command: matte(0x947344),
};
const terrainMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
const teamCue = new THREE.MeshBasicMaterial({ color: 0xffd68e });
const barBackground = new THREE.MeshBasicMaterial({ color: 0x2d2726, depthWrite: false });
const barFill = new THREE.MeshBasicMaterial({ color: 0xffa05d, depthWrite: false });
const barGeometry = new THREE.PlaneGeometry(1, 1);
const bombNoseAxis = new THREE.Vector3(0, -1, 0);
const bombPath = new THREE.Vector3();
const boxGeometry = new THREE.BoxGeometry();
const rockGeometry = new THREE.IcosahedronGeometry(1, 0);
const headGeometry = new THREE.IcosahedronGeometry(.146, 1);
const helmetGeometry = new THREE.CylinderGeometry(.127, .196, .18, 7);
const capGeometry = new THREE.CylinderGeometry(.163, .170, .105, 6);
const trunkGeometry = new THREE.CylinderGeometry(.043, .087, 1.36, 5);
const coverTrunkGeometry = new THREE.CylinderGeometry(.87, 1, 1, 7);
const coverRockGeometry = new THREE.DodecahedronGeometry(1, 1);
const cueGeometry = new THREE.OctahedronGeometry(.105);
const allyGrips = [new THREE.Vector3(-.015, -.045, -.33), new THREE.Vector3(.025, -.075, .03)];
const pistolGrips = [new THREE.Vector3(-.045, -.06, -.125), new THREE.Vector3(.025, -.09, .04)];
const armOrigin = new THREE.Vector3();
const armHand = new THREE.Vector3();
const armElbow = new THREE.Vector3();
const armDelta = new THREE.Vector3();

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
          vec3 sky = mix(vec3(0.67, 0.69, 0.66), vec3(0.23, 0.34, 0.44), smoothstep(-0.06, 0.47, n.y));
          sky += pow(sunDot, 26.0) * vec3(0.21, 0.12, 0.061);
          float haze = sin(n.x * 22.0 + sin(n.z * 10.0)) * 0.5 + 0.5;
          sky += vec3(0.135, 0.14, 0.16) * haze * exp(-abs(n.y - 0.19) * 18.0);
          float disc = smoothstep(0.9979, 0.9981, sunDot);
          sky = mix(sky, vec3(1.0, 0.91, 0.68), disc);
          gl_FragColor = vec4(sky, 1.0);
        }`,
    }),
  );
  sky.renderOrder = -20;
  scene.add(sky);
}

function facetedSurface(parent, triangles) {
  const positions = [];
  const colors = [];
  const color = new THREE.Color();
  for (const [a, b, c, shade] of triangles) {
    positions.push(...a, ...b, ...c);
    color.setHex(shade);
    for (let vertex = 0; vertex < 3; vertex++) colors.push(color.r, color.g, color.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return mesh(parent, geometry, terrainMaterial, 0, 0, 0);
}

function limestonePeak(parent, rand, [x, z, width, depth, height, lean]) {
  const layers = [[-22, 1.0], [-3, .88], [height * .36, .61], [height * .72, .36], [height, .055]];
  const ring = layers.map(([level, radius], tier) => Array.from({length: 8}, (_, side) => {
    const angle = (side + .33) * Math.PI / 4;
    const jut = radius * (.77 + rand() * .54);
    return [x + Math.cos(angle) * width * jut + tier * lean,
      level + (rand() - .5) * (tier === 4 ? 1.15 : 4.6),
      z + Math.sin(angle) * depth * jut + tier * .55];
  }));
  const colors = [0x726d61, 0x8c8678, 0xa09b8d, 0x686962, 0x858573, 0xb0a79a, 0x7d786c];
  const triangles = [];
  for (let tier = 0; tier < ring.length - 1; tier++) {
    for (let side = 0; side < 8; side++) {
      const next = (side + 1) % 8;
      const shade = (side * 3 + tier) % colors.length;
      triangles.push([ring[tier][side], ring[tier + 1][side], ring[tier][next], colors[shade]]);
      triangles.push([ring[tier][next], ring[tier + 1][side], ring[tier + 1][next], colors[(shade + 1) % colors.length]]);
    }
  }
  for (let side = 1; side < 7; side++) triangles.push([ring[4][0], ring[4][side], ring[4][side + 1], 0xada695]);
  const peak = facetedSurface(parent, triangles);
  peak.name = 'Faceted limestone peak';
}

function buildStoneWall(parent, rand, x, y, z, width, rows = 2) {
  const wall = new THREE.Group();
  wall.position.set(x, y, z);
  parent.add(wall);
  for (let row = 0; row < rows; row++) {
    const count = Math.max(3, Math.round(width / .48));
    for (let piece = 0; piece < count; piece++) {
      const stone = mesh(wall, rockGeometry, limestone[(row + piece) % limestone.length],
        width * ((piece + .5) / count - .5) + (rand() - .5) * .12, .12 + row * .226, (rand() - .5) * .12);
      stone.scale.set(.30 + rand() * .11, .17 + rand() * .055, .25 + rand() * .13);
      stone.rotation.y = rand() * Math.PI;
    }
  }
  return wall;
}

function buildTerrain(scene) {
  const rand = randomSequence();
  const ridge = new THREE.Group();
  ridge.name = 'Qipantuo ridge and footpath';
  scene.add(ridge);
  box(ridge, valleyFloor, 0, -23.5, -39, 185, 1, 177);
  const sections = [[-70,-1.5,15],[-65,-1.5,15],[-49,0,11],[-39,-2.7,10.4],[-28,1.25,9.6],[-18,-1.25,8],[-9,0,6.3],
    [-3,1.0,6.75],[3.5,0,10.6],[10,0,10.5],[18,-.4,10.8],[22,2.0,8.5]];
  const edges = [-1,-.72,-.43,.43,.72,1];
  const rows = sections.map(([z,center,width]) => edges.map(edge =>
    [center + edge * width, trailHeight(z), z]));
  const route = [];
  for (let row = 0; row < rows.length - 1; row++) {
    for (let col = 0; col < edges.length - 1; col++) {
      const a = rows[row][col], b = rows[row + 1][col], c = rows[row + 1][col + 1], d = rows[row][col + 1];
      const colors = col === 2 ? [0x9d9077,0xa99b80] : [0x78755a,0x81755b];
      route.push([a,b,c,colors[row % 2]],[a,c,d,colors[(row + 1) % 2]]);
    }
    for (const col of [0, edges.length - 1]) {
      const a = rows[row][col], b = rows[row + 1][col];
      const outward = col === 0 ? -1 : 1;
      const c = [b[0] + 3.5 * outward, -22, b[2] + 1.3];
      const d = [a[0] + 2.3 * outward, -22, a[2]];
      route.push([a,b,c,0x746d5d],[a,c,d,row % 2 ? 0x8b8473 : 0x66645b]);
    }
  }
  const mountainsidePath = facetedSurface(ridge, route);
  mountainsidePath.name = 'Summit and descending footpath';

  const peaks = [
    [-37,-101,24,16,25,.9], [-15,-94,18,13,26,.9], [4,-98,15,14,28,-.7], [24,-94,18,18,26,-.55],
    [40,-86,21,16,24,-.8], [-21,-60,13,15,26,.85], [-38,-55,14,12,24,1.3], [24,-55,12,15,28,-.9],
    [40,-49,14,13,34,-1.1], [-19,-31,8,13,18,-.45], [18,-30,8,13,19,.52],
    [-15,-12,5,7,7.5,-.05], [17,-13,7,8,10.0,.19],
  ];
  for (const info of peaks) limestonePeak(ridge, rand, info);
  for (let i=0; i<65; i++) {
    const z = 17 - rand() * 74;
    const side = i % 2 ? -1 : 1;
    const x = side * (2.0 + rand() * (z > 0 ? 7.5 : 5.5));
    const stone = mesh(ridge, rockGeometry, limestone[i % 3], x, trailHeight(z) + .036, z);
    const size = .05 + rand() * (Math.abs(x) > 5 ? .44 : .17);
    stone.scale.set(size * 1.5, size * .42, size * (1 + rand()));
    stone.rotation.y = rand() * Math.PI;
  }
  for (let i=0; i<27; i++) {
    const side = i % 2 ? 1 : -1;
    const z = 13 - i * 2.47;
    const x = side * (Math.max(z > 0 ? 8.5 : 6.8, 5 + Math.abs(z)*.085) + rand()*3.8);
    const y = trailHeight(z) - .12;
    const size = .82 + rand() * 1.03;
    mesh(ridge, trunkGeometry, wood, x, y + size*.67, z).scale.set(size, size, size);
    for (const [dx, dy, dz] of [[-.33,1.55,.1],[.27,1.76,-.1],[-.05,2.01,-.19]]) {
      const crown = mesh(ridge, rockGeometry, autumn[(i+Math.round(dy*4))%autumn.length], x+dx*size, y+dy*size, z+dz*size);
      crown.scale.set(size*.73, size*.57, size*.64);
      crown.rotation.y = rand() * Math.PI;
    }
  }
  for (const side of [-1, 1]) {
    buildStoneWall(ridge, rand, side * 4.35, trailHeight(5.2), 5.2, 3.5, 2);
    buildStoneWall(ridge, rand, side * 5.0, trailHeight(-9.1), -9.1, 2.8);
    const edge = buildStoneWall(ridge, rand, side * 8.85, trailHeight(9), 8.7, 7.0, 1);
    edge.rotation.y = Math.PI / 2;
  }
}

function addTerrainCover(scene) {
  const rand = randomSequence();
  const group = new THREE.Group();
  group.name = '乱石与树木掩体';
  scene.add(group);
  for (const [index, cover] of TERRAIN_COVER.entries()) {
    const { kind, x, z, rx, rz, height, ground } = cover;
    const site = new THREE.Group();
    site.name = kind === 'rock' ? '乱石掩体' : '树干掩体';
    site.position.set(x, ground, z);
    group.add(site);
    if (kind === 'rock') {
      const core = mesh(site, coverRockGeometry, limestone[index % 3], 0, height * .45, 0);
      core.scale.set(rx, height * .56, rz);
      for (let piece = 0; piece < 3; piece++) {
        const angle = (piece + rand()) * 2.094;
        const fragment = mesh(site, rockGeometry, limestone[(index + piece + 1) % 3],
          Math.cos(angle) * rx * .92, .15, Math.sin(angle) * rz * .94);
        fragment.scale.set(.29 + rand() * .24, .20 + rand() * .16, .30 + rand() * .17);
        fragment.rotation.y = rand() * Math.PI;
      }
    } else {
      mesh(site, coverTrunkGeometry, wood, 0, height / 2, 0).scale.set(rx, height, rz);
      for (const [dx, dy, dz] of [[-.35,.05,.17],[.37,.19,-.09],[.04,.46,.12]]) {
        const foliage = mesh(site, coverRockGeometry, autumn[(index + Math.round(dy * 9)) % autumn.length],
          dx, height + dy, dz);
        foliage.scale.set(.89, .58, .77);
        foliage.rotation.y = rand() * Math.PI;
      }
    }
  }
}

function nameBadge(name) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 192, height: 54 });
  const context = canvas.getContext('2d');
  context.fillStyle = '#152629';
  context.fillRect(0, 0, 192, 54);
  context.fillStyle = '#e0eee7';
  context.font = 'bold 37px sans-serif';
  context.textAlign = 'center';
  context.fillText(name, 96, 41);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false }));
  badge.scale.set(.77, .217, 1);
  return badge;
}

function buildPerson(kind, name) {
  const root = new THREE.Group();
  root.name = name ? '队友 · ' + name : '地面人形对手 · ' + kind;
  const ally = Boolean(name);
  const coat = ally ? uniforms.ally : uniforms[kind];
  const shoulder = kind === 'heavy' ? 1.23 : kind === 'striker' ? .88 : 1;
  const body = box(root, coat, 0, 1.13, 0, .50 * shoulder,.62,.29);
  body.name = 'Torso';
  const hip = box(root, ally ? slate : coat, 0, .82, 0, .43,.20,.25);
  hip.name = 'Hips';
  const head = mesh(root, headGeometry, skin, 0, 1.59, 0);
  head.name = 'Head';
  const hat = mesh(root, ally ? capGeometry : helmetGeometry, ally ? slate : helmet, 0, 1.73, 0);
  hat.name = ally ? 'Cloth cap' : 'Round helmet';
  if (ally) {
    box(root, slate, 0, 1.68, -.11, .29,.048,.22);
    box(root, cloth, .20, 1.31, -.142, .12,.14,.028);
  } else {
    box(root, leather, 0, 1.16, -.153, .41,.063,.029);
    if (kind === 'command' || kind === 'siege') box(root, leather, 0, 1.22, .18, .36,.45,.17);
  }
  const legs = [];
  const arms = [];
  for (const side of [-1,1]) {
    const leg = new THREE.Group();
    leg.name = side < 0 ? 'Left leg' : 'Right leg';
    leg.position.set(side*.14,.78,0);
    root.add(leg);
    box(leg, coat, 0,-.28,0,.20,.56,.22);
    box(leg, leather, 0,-.65,-.054,.20,.22,.30);
    legs.push(leg);
    const arm = new THREE.Group();
    arm.name = side < 0 ? 'Left arm' : 'Right arm';
    arm.position.set(side*.323*shoulder,1.35,0);
    root.add(arm);
    arm.userData.sleeve = box(arm, coat, 0,0,0,.16,.24,.17);
    arm.userData.forearm = box(arm, coat, 0,0,0,.135,.24,.144);
    arm.userData.hand = box(arm, skin, 0,0,0,.112,.111,.117);
    arms.push(arm);
  }
  root.userData = { kind, legs, arms };
  if (ally) {
    const badge = nameBadge(name);
    badge.position.y = 1.94;
    root.add(badge);
    root.userData.badge = badge;
    const cue = mesh(root, cueGeometry, teamCue, 0, 2.27, 0);
    cue.name = '队友支援反馈';
    cue.visible = false;
    root.userData.cue = cue;
  } else {
    box(root, skin, 0, 1.57, -.140, .065, .080, .063);
    box(root, leather, -.052, 1.624, -.121, .045, .016, .029);
    box(root, leather, .052, 1.624, -.121, .045, .016, .029);
    const mustache = box(root, leather, 0, 1.546, -.139, .088, .025, .018);
    mustache.name = 'Small mustache';
    root.userData.mustache = mustache;
    root.userData.health = buildHealthBar(root, 1.93, .61);
  }
  const rifle = new THREE.Group();
  rifle.name = ally ? '队友步枪' : kind === 'command' ? '指挥官短枪' : '敌兵长枪';
  root.add(rifle);
  if (kind === 'command') {
    box(rifle, slate, 0, .027, -.085, .062, .069, .25);
    box(rifle, wood, 0, -.052, .018, .059, .132, .081);
    const sword = new THREE.Group();
    sword.name = '指挥官佩刀';
    sword.position.set(.325, .88, .04);
    sword.rotation.z = .24;
    sword.rotation.x = -.35;
    root.add(sword);
    box(sword, slate, 0, -.34, 0, .048, .69, .043);
    box(sword, wood, 0, .085, 0, .049, .18, .042);
    box(sword, helmet, 0, -.012, 0, .103, .023, .074);
  } else {
    box(rifle, wood, 0, -.021, .13, .087, .13, .37);
    box(rifle, wood, 0, -.02, -.24, .085, .083, .39);
    box(rifle, slate, 0, .012, -.15, .065, .087, .26);
    box(rifle, slate, 0, .027, -.47, .040, .040, .43);
  }
  const muzzle = mesh(rifle, cueGeometry, teamCue, 0, .027, kind === 'command' ? -.215 : -.69);
  muzzle.name = ally ? '队友枪口闪光' : '敌军枪口闪光';
  muzzle.visible = false;
  root.userData.rifle = rifle;
  root.userData.muzzle = muzzle;
  return root;
}

function walkPerson(person, step, stride) {
  const swing = Math.sin(step) * stride;
  person.userData.legs[0].rotation.x = -swing;
  person.userData.legs[1].rotation.x = swing;
}

function buildHealthBar(parent, y, width) {
  const bar = new THREE.Group();
  bar.name = '目标血量';
  bar.position.y = y;
  parent.add(bar);
  const background = mesh(bar, barGeometry, barBackground, 0, 0, 0);
  background.scale.set(width + .025, .072, 1);
  const fill = mesh(bar, barGeometry, barFill, 0, 0, .01);
  fill.scale.set(width, .045, 1);
  bar.visible = false;
  return { bar, fill, width };
}

function updateHealthBar({ bar, fill, width }, hp, maxHp, yaw, visible) {
  bar.visible = visible;
  if (!visible) return;
  const fraction = THREE.MathUtils.clamp(hp / maxHp, 0, 1);
  bar.rotation.y = yaw;
  fill.scale.x = width * fraction;
  fill.position.x = width * (fraction - 1) / 2;
}

function buildTank() {
  const root = new THREE.Group();
  root.name = '地面重型坦克';
  root.userData.kind = 'tank';
  box(root, leather, 0, .51, 0, 1.86, .73, 2.98);
  box(root, helmet, 0, .88, -.08, 1.79, .49, 2.73);
  for (const side of [-1, 1]) {
    const tread = box(root, slate, side * .91, .39, 0, .37, .70, 2.94);
    tread.rotation.x = side * .015;
    for (const z of [-1.04, -.52, 0, .52, 1.04]) {
      const wheel = mesh(root, cueGeometry, leather, side * 1.11, .38, z);
      wheel.scale.set(1.02, 2.11, 2.11);
    }
  }
  const turret = new THREE.Group();
  turret.position.set(0, 1.15, -.17);
  root.add(turret);
  box(turret, helmet, 0, .07, 0, 1.14, .53, 1.30);
  box(turret, slate, 0, .08, -.89, .14, .143, 1.38);
  box(turret, wood, 0, .34, .18, .48, .096, .49);
  root.userData.turret = turret;
  root.userData.health = buildHealthBar(root, 1.82, .93);
  return root;
}

function alignSleeve(segment, from, to, delta) {
  segment.position.copy(from).lerp(to, .5);
  delta.subVectors(to, from);
  segment.scale.y = delta.length() + .065;
  segment.quaternion.setFromUnitVectors(UP, delta.normalize());
}

function posePersonWeapon(person, aim, pitch, kick, reload, time) {
  const { arms, rifle, muzzle } = person.userData;
  rifle.position.set(.085, 1.05 + aim * .28 - reload * .14 + Math.sin(time) * .012, -.21 + kick * .07);
  rifle.rotation.set(pitch - (1 - aim) * .40 - reload * .32 + kick * .10, 0, reload * .30);
  rifle.updateMatrix();

  const grips = person.userData.kind === 'command' ? pistolGrips : allyGrips;
  for (const [index, arm] of arms.entries()) {
    armHand.copy(grips[index]);
    if (index === 0) {
      armHand.z += reload * .24;
      armHand.y -= reload * .07;
    }
    armHand.applyMatrix4(rifle.matrix).sub(arm.position);
    armElbow.copy(armHand).multiplyScalar(.52);
    armElbow.x += index ? .14 : -.11;
    armElbow.y -= .15;
    armElbow.z += .06;
    alignSleeve(arm.userData.sleeve, armOrigin, armElbow, armDelta);
    alignSleeve(arm.userData.forearm, armElbow, armHand, armDelta);
    arm.userData.hand.position.copy(armHand);
  }

  muzzle.visible = kick > .47;
  muzzle.scale.set(.74 * kick, .74 * kick, 1.45 * kick);
}

function buildStrikeVisuals(scene) {
  const aircraft = new THREE.Group();
  aircraft.name = 'Game aircraft';
  scene.add(aircraft);
  const planePaint = matte(0x495b56);
  const wingPaint = matte(0x777d61);
  const body = mesh(aircraft, rockGeometry, planePaint, 0, 0, 0);
  body.scale.set(2.2, .36, .36);
  const wings = box(aircraft, wingPaint, .12, .02, 0, .95, .12, 4.36);
  wings.rotation.y = -.11;
  box(aircraft, wingPaint, -1.45, .04, 0, .52, .10, 1.76);
  const tail = box(aircraft, planePaint, -1.61, .27, 0, .50, .57, .10);
  tail.rotation.z = -.25;
  mesh(aircraft, rockGeometry, matte(0x9aa392), .55, .29, 0).scale.set(.64,.20,.27);
  aircraft.rotation.x = .29;

  const aircraftHealth = buildHealthBar(aircraft, .93, 1.22);
  const payload = new THREE.Group();
  payload.name = 'Air-dropped bomb';
  scene.add(payload);
  const bombPaint = matte(0x5c6350);
  mesh(payload, new THREE.CapsuleGeometry(.26, .57, 4, 8), bombPaint, 0, -.08, 0);
  mesh(payload, new THREE.CylinderGeometry(.266, .266, .075, 8), helmet, 0, -.31, 0);
  mesh(payload, new THREE.CylinderGeometry(.14, .22, .30, 8), slate, 0, .47, 0);
  box(payload, slate, 0, .54, 0, .68, .25, .075);
  box(payload, slate, 0, .54, 0, .075, .25, .68);
  const source = new THREE.Group();
  source.name = 'Distant artillery silhouette';
  source.position.set(3.08, trailHeight(-33.5), -33.5);
  scene.add(source);
  const dark = matte(0x473f31);
  box(source, dark, 0, .26, 0, 1.06, .49, 1.17);
  box(source, dark, .22, .60, .40, .32, .24, 1.48).rotation.x = -.3;
  mesh(source, rockGeometry, limestone[1], -.61, .25, .15).scale.set(.49,.38,.43);
  const flash = mesh(source, rockGeometry, new THREE.MeshBasicMaterial({ color: 0xffa24b }), .23, .85, 1.23);
  flash.name = 'Distant artillery flash';
  const bolt = mesh(scene, rockGeometry, new THREE.MeshBasicMaterial({ color: 0xffaa63 }), 0, 0, 0);
  bolt.name = 'Artillery arcade marker';
  bolt.scale.set(.14,.14,.28);

  const warnings = Object.fromEntries(Object.entries(STRIKES).map(([kind, strike]) => {
    const color = kind === 'air' ? 0xffdd73 : 0xff9b58;
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, depthWrite: false });
    const ring = mesh(scene, new THREE.RingGeometry(.97, 1.28, kind === 'air' ? 24 : 4), material,
      strike.x, trailHeight(strike.z) + .075, strike.z);
    ring.name = kind + ' ground warning';
    const slope = (trailHeight(strike.z + 1) - trailHeight(strike.z - 1)) / 2;
    ring.rotation.x = -Math.PI / 2 - Math.atan(slope);
    ring.visible = false;
    return [kind, ring];
  }));
  return { aircraft, aircraftHealth, payload, source, flash, bolt, warnings };
}

function updateStrikeVisuals(visuals, state, rig) {
  const { aircraft, aircraftHealth, payload, source, flash, bolt, warnings } = visuals;
  const air = state.hazards.find(hazard => hazard.kind === 'air');
  const artillery = state.hazards.find(hazard => hazard.kind === 'artillery');
  aircraft.visible = Boolean(air && air.hp > 0);
  payload.visible = Boolean(air && air.progress >= BOMB_RELEASE_PROGRESS);
  source.visible = state.wave >= STRIKES.artillery.firstWave && state.phase !== 'ready';
  flash.visible = Boolean(artillery && artillery.progress < .24);
  bolt.visible = Boolean(artillery && artillery.progress > .16);
  if (air) {
    const flight = aircraftPosition(air.progress);
    aircraft.position.set(flight.x, flight.y, flight.z);
    const yaw = Math.atan2(rig.position.x - flight.x, rig.position.z - flight.z);
    updateHealthBar(aircraftHealth, air.hp, air.maxHp, yaw, aircraft.visible);
    if (payload.visible) {
      const release = aircraftPosition(BOMB_RELEASE_PROGRESS);
      const drop = (air.progress - BOMB_RELEASE_PROGRESS) / (1 - BOMB_RELEASE_PROGRESS);
      payload.position.set(THREE.MathUtils.lerp(release.x, air.x, drop),
        THREE.MathUtils.lerp(release.y - .38, air.y + .4, drop ** 2),
        THREE.MathUtils.lerp(release.z, air.z, drop));
      bombPath.set(air.x - release.x, (air.y + .4 - release.y + .38) * 2 * drop, air.z - release.z);
      payload.quaternion.setFromUnitVectors(bombNoseAxis, bombPath.normalize());
    }
  }
  if (artillery && bolt.visible) {
    const approach = (artillery.progress - .16) / .84;
    bolt.position.set(THREE.MathUtils.lerp(source.position.x, artillery.x, approach),
      THREE.MathUtils.lerp(source.position.y + .85, artillery.y + .25, approach) + Math.sin(approach * Math.PI) * 3.4,
      THREE.MathUtils.lerp(source.position.z + 1.2, artillery.z, approach));
  }
  for (const [kind, ring] of Object.entries(warnings)) {
    const hazard = kind === 'air' ? air : artillery;
    ring.visible = Boolean(hazard);
    if (hazard) ring.material.opacity = .76 + Math.sin(hazard.progress * Math.PI * 3) * .17;
  }
}

function drawXRPanel(context, state, weapon, remaining, prompt) {
  const { width, height } = HUD_SIZE;
  context.fillStyle = '#0d1720';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#6ee7d2';
  context.fillRect(0, 0, width, 5);
  context.fillStyle = '#fff6df';
  context.font = '800 66px sans-serif';
  const message = prompt ?? PHASE_PROMPTS[state.phase];
  if (message) {
    context.fillText(message[0], 26, 73);
    context.fillStyle = '#a7eee2';
    context.font = '600 44px sans-serif';
    context.fillText(message[1], 26, 143);
    return;
  }

  context.fillText(weapon.name + ' ' + weapon.ammo + '/' + weapon.capacity, 26, 73);
  context.fillStyle = weapon.reloading ? '#ffd29e' : '#a7eee2';
  context.font = '750 48px sans-serif';
  context.textAlign = 'right';
  context.fillText(weapon.status, width - 26, 73);
  context.textAlign = 'left';

  context.fillStyle = state.shield <= 30 ? '#ffd29e' : '#e2efee';
  context.font = '700 43px sans-serif';
  context.fillText('防线 ' + state.shield + '%', 26, 143);
  context.fillStyle = '#e2efee';
  context.fillText('余敌 ' + remaining, 310, 143);
  context.textAlign = 'right';
  context.fillText('第 ' + state.wave + ' 波', width - 26, 143);
  context.textAlign = 'left';
}

export function createArena(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xa5a195, 0.011);
  scene.add(new THREE.HemisphereLight(0xe9f2f4, 0x6d5d48, 2.30));
  const sun = new THREE.DirectionalLight(0xffe0b8, 2.15);
  sun.position.set(14, 18, -21);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(53, 1, 0.055, 170);
  const rig = new THREE.Group();
  rig.position.copy(PLAYER_START);
  rig.name = 'Player rig';
  scene.add(rig);
  rig.add(camera);
  camera.position.set(0, 2.18, 0);
  camera.lookAt(0, -3.45, -22);

  buildSky(scene);
  buildTerrain(scene);
  addTerrainCover(scene);
  const strikeVisuals = buildStrikeVisuals(scene);
  const allies = SQUAD.map(member => {
    const person = buildPerson('ally', member.name);
    person.position.set(member.x, trailHeight(member.z), member.z);
    person.rotation.y = member.x * .061;
    scene.add(person);
    posePersonWeapon(person, 0, 0, 0, 0, 0);
    return { person, aim: 0, pitch: 0, step: 0, stride: 0, sinceShot: Infinity, shotTarget: null };
  });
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

  const opponentMeshes = new Map();
  const spareOpponents = new Map();
  const grenadeMeshes = new Map();
  const projectileGeometry = new THREE.IcosahedronGeometry(0.105, 1);
  const explosionGeometry = new THREE.SphereGeometry(1, 16, 10);
  const grenadeMaterial = new THREE.MeshBasicMaterial({ color: 0xffc46b, fog: false });
  const buildRandom = randomSequence();
  const supportPosts = TURRET_SITES.map(({ x, y, z }) => {
    const mount = buildStoneWall(scene, buildRandom, x, trailHeight(z), z - .4, 2.1);
    const signal = mesh(mount, cueGeometry, teamCue, 0, y - trailHeight(z) + .55, 0);
    signal.visible = false;
    mount.visible = false;
    return { mount, signal, origin: new THREE.Vector3(x, y + .35, z), pulse: 0 };
  });
  const stonewalls = BUNKER_SITES.map(({ x, z }) => {
    const wall = buildStoneWall(scene, buildRandom, x, trailHeight(z), z, 2.6, 3);
    wall.visible = false;
    return wall;
  });
  const effects = [];
  const raycaster = new THREE.Raycaster();
  const beamGeometry = new THREE.CylinderGeometry(0.021, 0.047, 1, 7);
  const tracerGeometry = new THREE.CylinderGeometry(0.039, 0.025, 1, 8);
  const flashGeometry = new THREE.IcosahedronGeometry(0.046, 0);
  const particleGeometry = new THREE.OctahedronGeometry(0.075);
  const panelCanvas = Object.assign(document.createElement('canvas'), HUD_SIZE);
  const context = panelCanvas.getContext('2d');
  const texture = new THREE.CanvasTexture(panelCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const panel = mesh(rig, new THREE.PlaneGeometry(1.05, 0.235),
    new THREE.MeshBasicMaterial({ map: texture, fog: false, transparent: true, depthTest: false, depthWrite: false }), 0, 0, 0);
  panel.name = 'VR status panel';
  // Draw the panels after translucent scenery and effects.
  panel.renderOrder = 2;
  panel.visible = false;
  let panelKey = '';
  const alertCanvas = Object.assign(document.createElement('canvas'), ALERT_SIZE);
  const alertContext = alertCanvas.getContext('2d');
  const alertTexture = new THREE.CanvasTexture(alertCanvas);
  alertTexture.colorSpace = THREE.SRGBColorSpace;
  const alertPanel = mesh(rig, new THREE.PlaneGeometry(.63, .108),
    new THREE.MeshBasicMaterial({ map: alertTexture, fog: false, transparent: true, depthTest: false, depthWrite: false }),
    0, 0, 0);
  alertPanel.name = 'VR strike warning';
  alertPanel.renderOrder = 3;
  alertPanel.visible = false;
  let alertKey = '';
  const boardCanvas = Object.assign(document.createElement('canvas'), BOARD_SIZE);
  const boardContext = boardCanvas.getContext('2d');
  const boardTexture = new THREE.CanvasTexture(boardCanvas);
  boardTexture.colorSpace = THREE.SRGBColorSpace;
  const board = mesh(rig, new THREE.PlaneGeometry(1.65, 1.43),
    new THREE.MeshBasicMaterial({ map: boardTexture, fog: false, transparent: true, depthTest: false, depthWrite: false }), 0, 0, 0);
  board.name = 'Defense intermission board';
  board.renderOrder = 4;
  board.visible = false;
  const stageRaycaster = new THREE.Raycaster();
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
    const nextX = THREE.MathUtils.clamp(rig.position.x + (heading.x * ahead + right.x * lateral) * distance,
      PLATFORM_LIMITS.left, PLATFORM_LIMITS.right);
    const nextZ = THREE.MathUtils.clamp(rig.position.z + (heading.z * ahead + right.z * lateral) * distance,
      PLATFORM_LIMITS.front, PLATFORM_LIMITS.back);
    if (!coverOccupies(nextX, rig.position.z, .24)) rig.position.x = nextX;
    if (!coverOccupies(rig.position.x, nextZ, .24)) rig.position.z = nextZ;
    rig.position.y = trailHeight(rig.position.z);
  }

  function defenseTarget(viewerPose) {
    const head = viewerPose?.transform.matrix;
    return {
      x: rig.position.x + (head?.[12] ?? 0),
      y: rig.position.y + (head ? Math.max(.45, head[13] - .42) : 1.25),
      z: rig.position.z + (head?.[14] ?? 0),
    };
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
    const x = uv.x * BOARD_SIZE.width;
    const y = (1 - uv.y) * BOARD_SIZE.height;
    const index = BOARD_CELLS.findIndex((cell) => x >= cell.x && x <= cell.x + cell.w &&
      y >= cell.y && y <= cell.y + cell.h);
    return index === DEFENSES.length ? 'next' : DEFENSES[index]?.id ?? null;
  }

  function updateCommandBoard(state, viewerPose, ray, deploymentNotice = '') {
    const visible = Boolean(viewerPose && state.phase === 'intermission');
    if (visible && board.visible && ray === undefined) return;
    if (visible && !board.visible) {
      viewerMatrix.fromArray(viewerPose.transform.matrix);
      board.position.set(0, -0.16, -2.02).applyMatrix4(viewerMatrix);
      board.quaternion.setFromRotationMatrix(viewerMatrix);
    }
    board.visible = visible;
    if (!visible) return;
    const selected = stageOption(ray);
    const key = [state.wave, state.evacuation, state.credits, ...Object.values(state.levels), selected, deploymentNotice].join('/');
    if (key === boardKey) return;
    boardKey = key;
    const context = boardContext;
    const { width, height } = BOARD_SIZE;
    context.fillStyle = '#0b1624';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#6ee7d2';
    context.fillRect(0, 0, width, 6);
    context.font = 'bold 48px sans-serif';
    context.fillText('转移 ' + state.evacuation + '%', 20, 64);
    context.font = 'bold 42px sans-serif';
    context.textAlign = 'right';
    context.fillText('补给 ' + state.credits, width - 20, 64);
    context.textAlign = 'left';
    for (const [index, cell] of BOARD_CELLS.entries()) {
      const option = DEFENSES[index];
      const id = option?.id ?? 'next';
      const card = option && defenseCard(state, option, true);
      const left = cell.x + 16;
      const right = cell.x + cell.w - 16;
      context.fillStyle = selected === id ? '#235d66' : '#213447';
      context.fillRect(cell.x, cell.y, cell.w, cell.h);
      context.fillStyle = '#f4ffef';
      context.font = 'bold 42px sans-serif';
      if (!card) {
        context.fillText('开始第 ' + (state.wave + 1) + ' 波', left, cell.y + 58);
        context.font = '34px sans-serif';
        context.textAlign = 'right';
        context.fillText(WAVES[state.wave]?.name, right, cell.y + 58);
        context.textAlign = 'left';
        continue;
      }
      context.fillText(option.label, left, cell.y + 46);
      context.fillStyle = '#a7eee2';
      context.font = '700 37px sans-serif';
      context.textAlign = 'right';
      context.fillText(card.count, right, cell.y + 46);
      context.textAlign = 'left';
      context.fillStyle = '#d9e8ea';
      context.font = '34px sans-serif';
      context.fillText(card.effect, left, cell.y + 87);
      if (card.detail) context.fillText(card.detail, left, cell.y + 125);
      context.font = '700 37px sans-serif';
      context.fillStyle = '#f4ffef';
      context.fillText(card.nextPrice, left, cell.y + 167);
      context.fillStyle = '#ffd29e';
      context.textAlign = 'right';
      context.fillText(card.reason, right, cell.y + 167);
      context.textAlign = 'left';
    }
    context.fillStyle = '#a7eee2';
    context.font = '600 34px sans-serif';
    context.fillText(deploymentNotice || '瞄准选项，扣扳机', 20, 506);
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
      line.renderOrder = board.visible ? board.renderOrder + 1 : 0;
      line.position.copy(ray.origin);
      line.quaternion.setFromUnitVectors(forward, ray.direction);
    }
    for (let index = rays.length; index < pointerLines.length; index++) pointerLines[index].visible = false;
  }

  function removeEffect(index) {
    const [effect] = effects.splice(index, 1);
    scene.remove(effect.object);
    effect.object.material.dispose();
  }

  function clearEffects() {
    for (let index = effects.length - 1; index >= 0; index--) removeEffect(index);
    for (const [index, ally] of allies.entries()) {
      const member = SQUAD[index];
      ally.person.position.set(member.x, trailHeight(member.z), member.z);
      ally.person.rotation.y = member.x * .061;
      Object.assign(ally, { aim: 0, pitch: 0, step: 0, stride: 0, sinceShot: Infinity, shotTarget: null });
    }
  }

  function burst(position, color, count) {
    const available = Math.min(count, Math.max(0, 100 - effects.length));
    for (let i = 0; i < available; i++) {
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
    if (result.type === 'coverHit') {
      burst(end, result.cover.kind === 'tree' ? 0xb38962 : 0xc3b9a2, 9);
    } else if (result.type !== 'miss') {
      const heavy = result.type === 'airDown' || result.type === 'destroyed' && result.opponent?.kind === 'tank';
      const defeated = heavy || result.type === 'destroyed';
      burst(end, result.headshot ? CYAN : defeated ? AMBER : WHITE, heavy ? 28 : defeated ? 14 : 6);
    }
  }

  function breach(opponent) {
    burst(new THREE.Vector3(opponent.x, opponent.y, opponent.z), AMBER, 18);
  }

  function effect(event) {
    if (event.type === 'tankDestroyed') {
      const { x, y, z } = event.opponent;
      burst(new THREE.Vector3(x, y, z), AMBER, 22);
    }
    if (event.type === 'explosion' || event.type === 'strikeImpact') {
      const { x, y, z } = event.position;
      const radius = event.radius ?? (event.kind === 'air' ? 2.0 : 1.55);
      burst(new THREE.Vector3(x, y, z), AMBER, 18);
      const shell = mesh(scene, explosionGeometry,
        new THREE.MeshBasicMaterial({ color: 0xcb8a4c, transparent: true, opacity: .30, depthWrite: false, fog: true }), x, y, z);
      effects.push({ object: shell, life: 0.43, duration: 0.43,
        animate: (progress) => shell.scale.setScalar(Math.max(0.15, progress * radius)) });
    }
    if (!['turretShot', 'allySupport', 'bombard', 'coverGuard'].includes(event.type)) return;
    const { opponent, index } = event;
    const target = new THREE.Vector3(opponent.x, opponent.y, opponent.z);
    let origin;
    let destination = target;
    let color = 0xffcf80;
    if (event.type === 'allySupport') {
      const ally = allies[index];
      ally.sinceShot = 0;
      ally.shotTarget = target;
      origin = ally.person.userData.muzzle.getWorldPosition(new THREE.Vector3());
    } else if (event.type === 'turretShot') {
      supportPosts[index].pulse = .36;
      origin = supportPosts[index].origin.clone();
    } else {
      origin = target;
      destination = new THREE.Vector3(event.position.x, event.position.y, event.position.z);
      color = 0xc48159;
    }
    const distance = origin.distanceTo(destination);
    const center = origin.clone().lerp(destination, 0.5);
    const beam = mesh(scene, beamGeometry, new THREE.MeshBasicMaterial({ color, transparent: true }), center.x, center.y, center.z);
    beam.scale.y = distance;
    beam.quaternion.setFromUnitVectors(UP, destination.clone().sub(origin).normalize());
    effects.push({ object: beam, life: 0.13, duration: 0.13 });
    if (event.destroyed || event.type === 'coverGuard') burst(destination, color, 8);
  }

  function update(state, dt, time, aimedOpponent, xrView) {
    const active = new Set();
    for (const opponent of state.enemies) {
      active.add(opponent.id);
      let person = opponentMeshes.get(opponent.id);
      if (!person) {
        person = spareOpponents.get(opponent.kind)?.pop() ??
          (opponent.kind === 'tank' ? buildTank() : buildPerson(opponent.kind));
        if (person.userData.mustache) person.userData.mustache.visible = opponent.kind === 'command' || opponent.id % 4 !== 2;
        opponentMeshes.set(opponent.id, person);
        scene.add(person);
      }
      const isTank = opponent.kind === 'tank';
      person.scale.setScalar(isTank ? 1 : opponent.height / 1.76);
      person.position.set(opponent.x, trailHeight(opponent.z), opponent.z);
      person.rotation.y = Math.atan2(opponent.x, -13);
      const yaw = Math.atan2(rig.position.x - opponent.x, rig.position.z - opponent.z);
      updateHealthBar(person.userData.health, opponent.hp, opponent.maxHp, yaw - person.rotation.y,
        isTank || opponent.z >= -29 || opponent.hp < opponent.maxHp || opponent === aimedOpponent);
      if (isTank) {
        person.userData.turret.rotation.y = yaw - Math.PI - person.rotation.y;
      } else {
        const stride = opponent.moving ? (opponent === aimedOpponent ? .32 : .49) : 0;
        walkPerson(person, opponent.age * opponent.speed * 2, stride);
        posePersonWeapon(person, opponent.moving ? .70 : 1, .08, 0, 0, opponent.age * 4);
      }
    }
    for (const [id, person] of opponentMeshes) {
      if (active.has(id)) continue;
      scene.remove(person);
      opponentMeshes.delete(id);
      const kind = person.userData.kind;
      if (!spareOpponents.has(kind)) spareOpponents.set(kind, []);
      const spare = spareOpponents.get(kind);
      if (spare.length < 4) spare.push(person);
    }
    const formation = state.regroup * state.regroup * (3 - 2 * state.regroup);
    const stanceBlend = 1 - Math.exp(-7 * dt);
    for (const [index, member] of SQUAD.entries()) {
      const ally = allies[index];
      const { person } = ally;
      ally.sinceShot += dt;
      person.userData.cue.visible = ally.sinceShot < .65;
      const fighting = state.phase === 'wave';
      const target = fighting && (ally.sinceShot < .25 ? ally.shotTarget : state.allies[index].target);
      const reload = fighting
        ? Math.sin(Math.PI * THREE.MathUtils.clamp((ally.sinceShot - .20) / .95, 0, 1)) : 0;
      const kick = Math.max(0, 1 - ally.sinceShot / .19);
      const lookTime = time * (1.20 + index * .12) + index * 1.74;
      const meetX = THREE.MathUtils.clamp(rig.position.x, -5.4, 5.4) + (index - 1.5) * .78;
      const meetZ = Math.max(3.75, rig.position.z - 3.8) + .26 + (index % 2) * .16;
      let x = THREE.MathUtils.lerp(member.x, meetX, formation);
      let z = THREE.MathUtils.lerp(member.z, meetZ, formation);
      if (fighting) {
        const flank = Math.sign(member.x) * (Math.abs(member.x) < 1 ? .38 : .24);
        const shift = target ? flank + THREE.MathUtils.clamp((target.x - member.x) * .055, -.13, .13) : 0;
        x = THREE.MathUtils.lerp(person.position.x, member.x + shift, stanceBlend);
        z = THREE.MathUtils.lerp(person.position.z, member.z - (target ? .52 : 0) + reload * .42, stanceBlend);
      } else if (state.phase === 'intermission') {
        x = THREE.MathUtils.lerp(person.position.x, member.x, stanceBlend);
        z = THREE.MathUtils.lerp(person.position.z, member.z, stanceBlend);
      }

      const distance = Math.hypot(x - person.position.x, z - person.position.z);
      ally.step += distance * 19;
      const stride = state.phase === 'won' ? 0 : Math.min(.38, distance / Math.max(dt, .001) * .28);
      ally.stride = THREE.MathUtils.lerp(ally.stride, stride, stanceBlend);
      for (const [legIndex, leg] of person.userData.legs.entries()) {
        leg.rotation.x = Math.sin(ally.step + legIndex * Math.PI) * ally.stride;
      }
      person.position.set(x, trailHeight(z), z);

      const badgeSize = THREE.MathUtils.lerp(.77, .60, formation);
      const badge = person.userData.badge;
      badge.scale.set(badgeSize, badgeSize * .28125, 1);
      badge.position.y = THREE.MathUtils.lerp(1.94, 1.89, formation);
      let yaw = member.x * .061 + Math.sin(lookTime) * .22;
      let pitch = 0;
      if (target) {
        yaw = Math.atan2(x - target.x, z - target.z);
        pitch = Math.atan2(target.y - person.position.y - 1.33, Math.hypot(target.x - x, target.z - z));
      } else if (formation > 0) {
        yaw = Math.atan2(x - rig.position.x, z - rig.position.z);
      }
      const turn = yaw - person.rotation.y;
      person.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * stanceBlend;
      ally.aim = THREE.MathUtils.lerp(ally.aim, target ? 1 - .5 * reload : 0, stanceBlend);
      ally.pitch = THREE.MathUtils.lerp(ally.pitch, pitch, stanceBlend);
      posePersonWeapon(person, ally.aim, ally.pitch, kick, reload, lookTime);
    }
    for (const [index, post] of supportPosts.entries()) {
      post.mount.visible = index < state.levels.turret;
      post.pulse = post.mount.visible ? Math.max(0, post.pulse - dt) : 0;
      post.signal.visible = post.pulse > 0;
    }
    for (const [index, wall] of stonewalls.entries()) wall.visible = index < state.levels.bunker;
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
        removeEffect(i);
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
    updateStrikeVisuals(strikeVisuals, state, rig);
    const warning = xrView && !xrView.prompt ? strikeWarning(state) : '';
    alertPanel.visible = Boolean(warning);
    if (alertPanel.visible) {
      viewerMatrix.fromArray(xrView.pose.transform.matrix);
      alertPanel.position.set(0, .51, -1.35).applyMatrix4(viewerMatrix);
      alertPanel.quaternion.setFromRotationMatrix(viewerMatrix);
      if (alertKey !== warning) {
        alertContext.fillStyle = '#2c2018';
        alertContext.fillRect(0, 0, ALERT_SIZE.width, ALERT_SIZE.height);
        alertContext.fillStyle = warning === '炮击预警' ? '#ffb37d' : '#ffe090';
        alertContext.fillRect(0, 0, ALERT_SIZE.width, 5);
        alertContext.font = '800 56px sans-serif';
        alertContext.textAlign = 'center';
        alertContext.fillText(warning, ALERT_SIZE.width / 2, 68);
        alertTexture.needsUpdate = true;
        alertKey = warning;
      }
    }
    if (state.phase === 'regroup' || state.phase === 'won') ppGunModel.visible = false;
    panel.visible = Boolean(xrView);
    if (xrView) {
      // Leave the center clear for enemies and calibration targets.
      viewerMatrix.fromArray(xrView.pose.transform.matrix);
      panel.position.set(0, board.visible ? 0.52 : 0.30, -1.35).applyMatrix4(viewerMatrix);
      panel.quaternion.setFromRotationMatrix(viewerMatrix);
      const weapon = weaponStatus(state);
      const remaining = remainingEnemies(state);
      const nextKey = [state.phase, state.shield, state.wave, weapon.name, weapon.ammo, weapon.status,
        remaining, xrView.prompt?.[0], xrView.prompt?.[1]].join('/');
      if (nextKey !== panelKey) {
        drawXRPanel(context, state, weapon, remaining, xrView.prompt);
        texture.needsUpdate = true;
        panelKey = nextKey;
      }
    }
  }

  return {
    renderer, resize, aim, controllerAim, updatePointers, shot, breach, update,
    showPPGun,
    grenadeRay, effect, clearEffects, stageOption, updateCommandBoard,
    placeCalibrationTargets,
    movePlayer,
    resetPlayer: () => rig.position.copy(PLAYER_START),
    defenseTarget,
    drawDesktop: () => renderer.render(scene, camera),
    stereoDraw: (layer) => createStereoDraw(renderer, scene, layer, rig),
  };
}
