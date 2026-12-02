import * as THREE from './vendor/three.module.min.js';

const STOCK_PAD_Z = 0.559;
const STOCK_PAD_DEPTH = 0.011;
const BODY_SCALE = 0.70 / (STOCK_PAD_Z + STOCK_PAD_DEPTH / 2);

// Mounting-face center. The rearward distance is measured along the prop;
// the height is estimated from the annotated side view.
export const PPGUN_TRACKER_FROM_MUZZLE = Object.freeze({ above: 0.042 * BODY_SCALE, behind: 0.125 });
export const GRENADE_MUZZLE = Object.freeze({ x: 0, y: -0.071, z: 0.032 });

const graphite = new THREE.MeshStandardMaterial({ color: 0x5a4535, emissive: 0x231912, emissiveIntensity: 0.35, metalness: 0.28, roughness: 0.55 });
const panels = new THREE.MeshStandardMaterial({ color: 0x686463, emissive: 0x36322c, emissiveIntensity: 0.32, metalness: 0.32, roughness: 0.53 });
const rubber = new THREE.MeshStandardMaterial({ color: 0x14191f, emissive: 0x151b23, emissiveIntensity: 0.38, roughness: 0.84 });
const teal = new THREE.MeshBasicMaterial({ color: 0x8d806b });
const readyBlue = new THREE.MeshBasicMaterial({ color: 0xbc9e64 });
const handSkin = new THREE.MeshLambertMaterial({ color: 0xbc9170, flatShading: true });
const uniform = new THREE.MeshLambertMaterial({ color: 0x52666b, flatShading: true });
const cuffCloth = new THREE.MeshLambertMaterial({ color: 0x405257, flatShading: true });
const handGeometry = new THREE.SphereGeometry(1, 10, 7);
const sleeveGeometry = new THREE.CylinderGeometry(.76, 1, 1, 8);
const localUp = new THREE.Vector3(0, 1, 0);
const reloadRest = new THREE.Vector3();
const supportGrip = new THREE.Vector3(-.031, -.044, .111);
const magazineGrip = new THREE.Vector3(-.036, -.113, .218);
const withdrawn = new THREE.Vector3(-.061, -.173, .058);
const sparePocket = new THREE.Vector3(-.126, -.156, .126);
const handOnEmpty = magazineGrip.clone().add(withdrawn);
const handOnSpare = magazineGrip.clone().add(sparePocket);

function path(points, shape) {
  shape.moveTo(...points[0]);
  for (const point of points.slice(1)) shape.lineTo(...point);
  shape.closePath();
  return shape;
}

function extrude(shape, depth, bevel) {
  return new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSegments: 1, bevelSize: bevel, bevelThickness: bevel,
  });
}

function profile(group, material, points, width, { x = 0, hole } = {}) {
  const shape = path(points, new THREE.Shape());
  if (hole) shape.holes.push(path(hole, new THREE.Path()));
  const geometry = extrude(shape, width, 0.003);
  geometry.rotateY(-Math.PI / 2);
  geometry.translate(x + width / 2, 0, 0);
  group.add(new THREE.Mesh(geometry, material));
}

function box(group, material, x, y, z, width, height, length) {
  const piece = new THREE.Mesh(new THREE.BoxGeometry(width, height, length), material);
  piece.position.set(x, y, z);
  group.add(piece);
}

function tube(group, material, radius, length, z) {
  const piece = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), material);
  piece.rotation.x = Math.PI / 2;
  piece.position.z = z;
  group.add(piece);
}

function addTracker(group) {
  const { above, behind } = PPGUN_TRACKER_FROM_MUZZLE;
  box(group, panels, 0, above - 0.008, behind, 0.062, 0.016, 0.073);
  const shell = path([
    [-0.043, -0.012], [-0.049, 0.019], [-0.027, 0.033], [-0.012, 0.024],
    [0.012, 0.024], [0.027, 0.033], [0.049, 0.019], [0.043, -0.012],
    [0.024, -0.02], [0.012, -0.035], [-0.012, -0.035], [-0.024, -0.02],
  ], new THREE.Shape());
  const geometry = extrude(shell, 0.023, 0.004);
  geometry.rotateX(-Math.PI / 2);
  const tracker = new THREE.Mesh(geometry, rubber);
  tracker.position.set(0, above + 0.004, behind);
  group.add(tracker);

  const cable = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.015, above + 0.011, behind + 0.028),
    new THREE.Vector3(-0.033, above + 0.029, behind + 0.049),
    new THREE.Vector3(-0.033, above + 0.021, behind + 0.062),
    new THREE.Vector3(-0.022, above - 0.028, behind + 0.056),
  ]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(cable, 12, 0.0025, 5, false), rubber));
  box(group, rubber, -0.022, above - 0.028, behind + 0.056, 0.009, 0.011, 0.012);
}

function rounded(parent, material, x, y, z, width, height, length) {
  const part = new THREE.Mesh(handGeometry, material);
  part.position.set(x, y, z);
  part.scale.set(width, height, length);
  parent.add(part);
  return part;
}

function sleeve(parent, from, to, startWidth, cuff = false) {
  const span = to.clone().sub(from);
  const piece = new THREE.Mesh(sleeveGeometry, cuff ? cuffCloth : uniform);
  piece.position.copy(from).lerp(to, .5);
  piece.scale.set(startWidth, span.length(), startWidth * .85);
  piece.quaternion.setFromUnitVectors(localUp, span.normalize());
  parent.add(piece);
}

function buildHand(group, dominant) {
  const grip = new THREE.Group();
  grip.name = dominant ? 'PPGun right hand' : 'PPGun left hand';
  group.add(grip);
  if (dominant) {
    grip.position.set(.033, -.080, .346);
    rounded(grip, handSkin, .004, -.003, .005, .020, .034, .032).rotation.x = .27;
    rounded(grip, handSkin, -.016, .017, -.006, .016, .014, .029).rotation.y = .51;
    rounded(grip, handSkin, .000, .013, -.041, .011, .009, .032).rotation.y = -.25;
    for (let finger = 0; finger < 3; finger++) {
      rounded(grip, handSkin, -.019, -.014 - finger * .011, -.020 + finger * .008,
        .020, .0078, .011).rotation.y = -.28;
    }
  } else {
    grip.position.copy(supportGrip);
    rounded(grip, handSkin, .003, -.012, .012, .022, .017, .042).rotation.y = .11;
    rounded(grip, handSkin, -.012, .006, -.021, .014, .012, .026).rotation.z = -.36;
    for (let finger = 0; finger < 4; finger++) {
      rounded(grip, handSkin, .020, .002 + finger * .003, -.014 + finger * .016,
        .024, .008, .008).rotation.z = .38;
    }
  }
  const wrist = new THREE.Vector3(dominant ? .008 : -.010, dominant ? -.028 : -.026, .035);
  const cuffEnd = new THREE.Vector3(dominant ? .021 : -.039, dominant ? -.044 : -.052, .071);
  const sleeveEnd = new THREE.Vector3(dominant ? .048 : -.085, dominant ? -.092 : -.105, dominant ? .170 : .226);
  rounded(grip, handSkin, wrist.x, wrist.y, wrist.z, .018, .020, .023);
  sleeve(grip, sleeveEnd, cuffEnd, .040);
  sleeve(grip, cuffEnd, wrist, .031, true);
  return grip;
}

function buildReloadPose(group, magazine) {
  buildHand(group, true);
  const leftHand = buildHand(group, false);
  const replacement = magazine.clone(true);
  replacement.name = 'PPGun replacement magazine';
  replacement.visible = false;
  group.add(replacement);

  return function poseReload(progress) {
    if (progress === null) {
      magazine.position.copy(reloadRest);
      magazine.rotation.z = 0;
      magazine.visible = true;
      replacement.visible = false;
      leftHand.position.copy(supportGrip);
      leftHand.rotation.z = 0;
      return;
    }
    const ease = THREE.MathUtils.smoothstep;
    const removal = ease(progress, .18, .42);
    const insertion = ease(progress, .58, .84);
    magazine.visible = progress < .42 || progress >= .84;
    magazine.position.copy(withdrawn).multiplyScalar(progress < .42 ? removal : 0);
    magazine.rotation.z = progress < .42 ? -.24 * removal : 0;
    replacement.visible = progress >= .58 && progress < .84;
    replacement.position.copy(sparePocket).multiplyScalar(1 - insertion);
    replacement.rotation.z = .38 * (1 - insertion);

    if (progress < .18) {
      leftHand.position.lerpVectors(supportGrip, magazineGrip, ease(progress, 0, .18));
    } else if (progress < .42) {
      leftHand.position.copy(magazineGrip).add(magazine.position);
    } else if (progress < .58) {
      leftHand.position.lerpVectors(handOnEmpty, handOnSpare, ease(progress, .42, .58));
    } else if (progress < .84) {
      leftHand.position.copy(magazineGrip).add(replacement.position);
    } else {
      leftHand.position.lerpVectors(magazineGrip, supportGrip, ease(progress, .84, 1));
    }
    leftHand.rotation.z = .67 * ease(progress, 0, .18) * (1 - ease(progress, .84, 1));
  };
}

export function createPPGunModel() {
  const model = new THREE.Group();
  model.name = 'PPGun compact pulse model';
  const group = new THREE.Group();
  group.scale.setScalar(BODY_SCALE);
  model.add(group);

  // Local -Z is forward. The shared muzzle origin is at (0, 0, 0).
  tube(group, teal, 0.006, 0.004, 0.002);
  tube(group, rubber, 0.014, 0.032, 0.018);
  profile(group, graphite, [
    [0.024, 0.013], [0.055, 0.031], [0.157, 0.031], [0.188, 0.021],
    [0.207, 0.038], [0.324, 0.044], [0.355, 0.023], [0.36, -0.026],
    [0.319, -0.053], [0.198, -0.049], [0.174, -0.031], [0.04, -0.036],
    [0.018, -0.022],
  ], 0.066);
  profile(group, graphite, [
    [0.347, 0.025], [0.542, 0.031], [0.559, 0.024], [0.551, -0.059],
    [0.538, -0.066], [0.445, -0.015], [0.35, -0.02],
  ], 0.045, { hole: [[0.468, 0.015], [0.535, 0.015], [0.535, -0.041]] });
  box(group, rubber, 0, -0.017, STOCK_PAD_Z, 0.056, 0.101, STOCK_PAD_DEPTH);

  profile(group, rubber, [
    [0.293, -0.033], [0.329, -0.03], [0.351, -0.073], [0.389, -0.108],
    [0.364, -0.131], [0.331, -0.109], [0.304, -0.072],
  ], 0.044);
  profile(group, graphite, [
    [0.248, -0.037], [0.316, -0.037], [0.324, -0.092], [0.281, -0.091], [0.252, -0.069],
  ], 0.026, { hole: [[0.262, -0.05], [0.304, -0.05], [0.31, -0.081], [0.284, -0.081]] });
  const magazine = new THREE.Group();
  magazine.name = 'PPGun installed magazine';
  group.add(magazine);
  profile(magazine, rubber, [
    [0.185, -0.04], [0.239, -0.049], [0.236, -0.086], [0.218, -0.145],
    [0.168, -0.139], [0.18, -0.101],
  ], 0.046);
  for (let index = 0; index < 4; index++) {
    box(magazine, graphite, 0, -0.076 - index * 0.016, 0.211 - index * 0.006, 0.049, 0.004, 0.042);
  }

  profile(group, rubber, [
    [0.177, 0.021], [0.194, 0.065], [0.332, 0.069], [0.359, 0.039],
    [0.359, 0.03], [0.324, 0.026], [0.191, 0.022],
  ], 0.033, { hole: [[0.196, 0.029], [0.205, 0.056], [0.324, 0.06], [0.342, 0.038], [0.323, 0.035]] });
  for (let index = 0; index < 9; index++) {
    box(group, panels, 0, 0.071, 0.204 + index * 0.014, 0.037, 0.005, 0.006);
  }
  for (const side of [-1, 1]) {
    profile(group, panels, [
      [0.038, -0.009], [0.061, 0.022], [0.142, 0.022], [0.16, 0.005], [0.15, -0.024], [0.059, -0.024],
    ], 0.006, { x: side * 0.034 });
    profile(group, panels, [
      [0.183, -0.016], [0.212, 0.027], [0.3, 0.032], [0.322, 0.014], [0.288, -0.03],
      [0.221, -0.036], [0.195, -0.032],
    ], 0.006, { x: side * 0.034 });
    const indicator = new THREE.Mesh(new THREE.RingGeometry(0.006, 0.01, 14), readyBlue);
    indicator.rotation.y = side * Math.PI / 2;
    indicator.position.set(side * 0.041, -0.014, 0.206);
    group.add(indicator);
  }

  const poseReload = buildReloadPose(group, magazine);
  addTracker(model);
  const launcher = new THREE.Group();
  launcher.name = 'PPGun virtual grenade launcher';
  launcher.position.set(GRENADE_MUZZLE.x, GRENADE_MUZZLE.y, GRENADE_MUZZLE.z);
  tube(launcher, rubber, 0.034, 0.11, 0.058);
  tube(launcher, graphite, 0.039, 0.016, 0.011);
  box(launcher, panels, 0, 0.035, 0.086, 0.064, 0.040, 0.095);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.023, 0.028, 24), new THREE.MeshBasicMaterial({ color: 0xff9c54, side: THREE.DoubleSide }));
  launcher.add(marker);
  model.add(launcher);
  model.visible = false;
  return { model, poseReload };
}
