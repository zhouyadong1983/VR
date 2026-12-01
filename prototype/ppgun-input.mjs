import { Matrix4, Quaternion, Vector3 } from './vendor/three.module.min.js';
import { PPGUN_TRACKER_FROM_MUZZLE } from './ppgun-model.mjs';

const POLL_INTERVAL = 28;
const STALE_AFTER = 250;
const NEAR_HINT = '确认 +X 1/2 · Tracker 在上，实体枪口对准橙色近靶';
const FAR_HINT = '确认 +X 2/2 · 保持正立，实体枪口对准蓝色远靶';
const MIN_AXIS_CONFIDENCE = Math.cos(22.5 * Math.PI / 180);
const MIN_DIRECTION_AGREEMENT = Math.cos(8 * Math.PI / 180);
const AUTO_ALIGNMENT_SAMPLES = 8;
const AUTO_HINT = '正在识别安装方向 · Tracker 在上，枪口和视线同向';
const FORWARD = new Vector3(0, 0, -1);
const UP = new Vector3(0, 1, 0);
const HTC_MUZZLE_AXIS = '+X';
// Confirmed on this project's TR0118 with a VIVE Tracker (2018) in hand mode.
const TR0118_HANDHELD_AXIS = { name: '-Y', direction: new Vector3(0, -1, 0) };
const CALIBRATION_STORAGE_PREFIX = 'ppgun-calibration-v1:';
export const STEAM_SIDE_BUTTONS = Object.freeze({ grip: 'Grip', menu: 'Menu', thumb: 'Thumb' });

function readMatrix(values) {
  if (!Array.isArray(values) || values.length !== 12 || !values.every(Number.isFinite)) return null;
  const matrix = new Matrix4().set(...values, 0, 0, 0, 1);
  return Math.abs(matrix.determinant() - 1) < 0.05 ? matrix : null;
}

function upright(direction, upReference) {
  return upReference.clone().addScaledVector(direction, -upReference.dot(direction)).normalize();
}

function nearestSteamAxis(aim) {
  let index = 0;
  for (let component = 1; component < 3; component++) {
    if (Math.abs(aim.getComponent(component)) > Math.abs(aim.getComponent(index))) index = component;
  }
  const sign = aim.getComponent(index) < 0 ? -1 : 1;
  return { name: (sign < 0 ? '-' : '+') + 'XYZ'[index], direction: new Vector3().setComponent(index, sign) };
}

function mountOnSteamAxis(axis, upReference) {
  const { direction } = axis;
  const up = upright(direction, upReference);
  if (up.lengthSq() < 0.5) up.setComponent(Math.abs(direction.y) === 1 ? 2 : 1, 1);
  const muzzle = up.clone().multiplyScalar(-PPGUN_TRACKER_FROM_MUZZLE.above)
    .addScaledVector(direction, PPGUN_TRACKER_FROM_MUZZLE.behind);
  return { steamAxis: axis.name, direction, up, muzzle };
}

function loadCalibration(key, knownMount) {
  if (!key) return null;
  try {
    const saved = JSON.parse(localStorage.getItem(CALIBRATION_STORAGE_PREFIX + key));
    if (!saved || typeof saved.steamAxis !== 'string' || !/^[+-][XYZ]$/.test(saved.steamAxis) ||
      !Array.isArray(saved.up) || saved.up.length !== 3 || !saved.up.every(Number.isFinite)) return null;
    if (knownMount && saved.steamAxis !== TR0118_HANDHELD_AXIS.name && saved.source !== 'manual') return null;
    const direction = new Vector3().setComponent('XYZ'.indexOf(saved.steamAxis[1]), saved.steamAxis[0] === '+' ? 1 : -1);
    const up = new Vector3().fromArray(saved.up);
    if (up.lengthSq() < 0.81 || up.lengthSq() > 1.21 || Math.abs(up.dot(direction)) > 0.05) return null;
    return mountOnSteamAxis({ name: saved.steamAxis, direction }, up);
  } catch {
    return null;
  }
}

function saveCalibration(key, alignment, source) {
  if (!key) return;
  try {
    localStorage.setItem(CALIBRATION_STORAGE_PREFIX + key,
      JSON.stringify({ steamAxis: alignment.steamAxis, up: alignment.up.toArray(), source }));
  } catch {
    // A blocked browser storage setting still allows calibration in this session.
  }
}

function horizontalForward(matrix) {
  const direction = FORWARD.clone().transformDirection(matrix);
  direction.y = 0;
  return direction.lengthSq() < 0.001 ? direction.set(0, 0, 0) : direction.normalize();
}

function mountAimedAt(target, toTracker) {
  const direction = target.clone().applyMatrix4(toTracker);
  const distance = direction.length();
  if (distance < 0.5) return null;

  const upReference = UP.clone().transformDirection(toTracker);
  direction.divideScalar(distance);
  const up = upright(direction, upReference);
  if (up.lengthSq() < 0.5) return null;

  // The mounting origin sits above the virtual muzzle. Lift the direction just
  // enough that a ray from the lower muzzle intersects the target.
  const rise = PPGUN_TRACKER_FROM_MUZZLE.above / distance;
  direction.multiplyScalar(Math.sqrt(1 - rise * rise)).addScaledVector(up, rise);
  return { direction, up: upright(direction, upReference) };
}

export function createPPGunInput() {
  let packet;
  let receivedAt = -Infinity;
  let controller;
  let timer;
  let running = true;
  let device;
  let calibrationKey;
  let presses;
  let releaseRequired = true;
  let xrFromSteam;
  let nearSample;
  let autoSample;
  let mountEstimate;
  let alignment;
  let calibrationSource;
  let forceRecalibration = false;
  let connectionHint;
  let calibrationHint;

  async function poll() {
    controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 450);
    try {
      const response = await fetch('./ppgun-state.json', { cache: 'no-store', signal: controller.signal });
      if (!response.ok) {
        connectionHint = '本机输入桥 HTTP ' + response.status + ' · 请用 Start-PPGun-VR.cmd 启动';
        packet = undefined;
        return;
      }
      const value = await response.json();
      if (value.sequence !== packet?.sequence || value.status !== packet?.status) receivedAt = performance.now();
      if (value.sequence < packet?.sequence) device = undefined;
      packet = value;
      connectionHint = undefined;
    } catch {
      packet = undefined;
      connectionHint = '未收到本机输入 · 请确认 PPGun 启动窗口仍开着';
    } finally {
      clearTimeout(deadline);
      if (running) timer = setTimeout(poll, POLL_INTERVAL);
    }
  }

  function requireRelease() {
    releaseRequired = true;
    presses = packet?.presses;
  }

  function clearAlignment() {
    xrFromSteam = undefined;
    nearSample = undefined;
    autoSample = undefined;
    mountEstimate = undefined;
    alignment = undefined;
    calibrationSource = undefined;
    calibrationHint = undefined;
    requireRelease();
  }

  function resetRoom() {
    device = undefined;
    calibrationKey = undefined;
    clearAlignment();
  }

  function reset() {
    forceRecalibration = false;
    resetRoom();
  }

  function recalibrate() {
    forceRecalibration = true;
    clearAlignment();
  }

  function unavailable(hint) {
    autoSample = undefined;
    requireRelease();
    return { usable: false, hint };
  }

  function readSideInputs() {
    if (!packet || performance.now() - receivedAt > STALE_AFTER) return { status: 'unavailable' };
    return { status: packet.status, buttons: packet.sideButtons };
  }

  function roomFromHead(viewerPose, head) {
    const viewer = new Matrix4().fromArray(viewerPose.transform.matrix);
    const viewForward = horizontalForward(viewer);
    const steamForward = horizontalForward(head);
    const alignment = new Matrix4();
    if (viewForward.lengthSq() > 0.5 && steamForward.lengthSq() > 0.5) {
      const yaw = Math.atan2(viewForward.x, viewForward.z) - Math.atan2(steamForward.x, steamForward.z);
      alignment.makeRotationY(yaw);
    }
    const position = new Vector3().setFromMatrixPosition(viewer)
      .sub(new Vector3().setFromMatrixPosition(head).applyMatrix4(alignment));
    return alignment.setPosition(position);
  }

  function captureCalibration(viewerPose, targets, head, tracker) {
    const pressedTracker = readMatrix(packet.pressTracker) ?? tracker;
    const pressedHead = readMatrix(packet.pressHead) ?? head;
    requireRelease();

    const headMotion = new Vector3().setFromMatrixPosition(pressedHead).distanceTo(new Vector3().setFromMatrixPosition(head));
    if (headMotion > 0.06 || horizontalForward(head).dot(horizontalForward(pressedHead)) < 0.995) {
      calibrationHint = '按下时头显移动过大 · 稳住头部再对准当前靶';
      return;
    }

    if (!nearSample) xrFromSteam = roomFromHead(viewerPose, head);
    const toTracker = xrFromSteam.clone().multiply(pressedTracker).invert();
    const sample = mountAimedAt(targets[nearSample ? 1 : 0], toTracker);
    if (!sample) {
      calibrationHint = '保持站姿，正立持枪对准当前靶心';
      return;
    }
    // The physical PPGun points along HTC mechanical +X. Resolve that axis in
    // this SteamVR pose frame once, then verify it on the second target.
    const steamAxis = nearestSteamAxis(sample.direction);
    if (sample.direction.dot(steamAxis.direction) < MIN_AXIS_CONFIDENCE) {
      calibrationHint = '枪口轴不明确 · 正立持枪对准当前靶心，再扣动扳机';
      return;
    }
    if (!nearSample) {
      nearSample = { ...sample, steamAxis };
      mountEstimate = mountOnSteamAxis(steamAxis, sample.up);
      calibrationHint = undefined;
      return;
    }

    if (steamAxis.name !== nearSample.steamAxis.name ||
      nearSample.direction.dot(sample.direction) < MIN_DIRECTION_AGREEMENT) {
      nearSample = undefined;
      calibrationHint = '两靶读数无法确认同一枪口轴 · 重瞄橙色近靶';
      return;
    }
    if (nearSample.up.dot(sample.up) < 0.8) {
      nearSample = undefined;
      calibrationHint = '持枪侧滚偏差过大 · Tracker 在上，重瞄橙色近靶';
      return;
    }
    alignment = mountOnSteamAxis(nearSample.steamAxis, nearSample.up.clone().lerp(sample.up, 2 / 3));
    calibrationSource = 'manual';
    saveCalibration(calibrationKey, alignment, 'manual');
    forceRecalibration = false;
  }

  function initializeMount(viewerPose, poseMatrix, triggerDown) {
    const heading = horizontalForward(new Matrix4().fromArray(viewerPose.transform.matrix));
    const toTracker = poseMatrix.clone().invert();
    const aim = (heading.lengthSq() > 0.5 ? heading : FORWARD.clone()).transformDirection(toTracker);
    const knownMount = packet.knownPPGunMount === true;
    const axis = knownMount ? TR0118_HANDHELD_AXIS : nearestSteamAxis(aim);
    const up = UP.clone().transformDirection(toTracker);
    mountEstimate ??= mountOnSteamAxis(axis, up);
    if (forceRecalibration || autoSample?.sequence === packet.sequence) return;
    const uncertain = knownMount ? Math.abs(up.dot(axis.direction)) > 0.30
      : heading.lengthSq() < 0.5 || aim.dot(axis.direction) < MIN_AXIS_CONFIDENCE;
    if (uncertain) {
      autoSample = undefined;
      return;
    }
    const count = autoSample?.axis === axis.name && autoSample.up.dot(up) >= MIN_DIRECTION_AGREEMENT
      ? autoSample.count + 1 : 1;
    autoSample = { sequence: packet.sequence, axis: axis.name, up, count };
    mountEstimate = mountOnSteamAxis(axis, up);
    // The verified mount already fixes the aiming axis. A fresh trigger press
    // while level can confirm its roll without waiting for eight more samples.
    if (count >= AUTO_ALIGNMENT_SAMPLES || (knownMount && triggerDown)) {
      alignment = mountEstimate;
      calibrationSource = 'automatic';
      if (!triggerDown) requireRelease();
    }
  }

  function update(viewerPose, targets) {
    if (packet?.status === 'runtime_error') return unavailable('SteamVR 输入启动失败，请查看电脑窗口');
    if (packet?.status === 'starting') return unavailable('正在连接 SteamVR 原生输入');
    if (!packet || performance.now() - receivedAt > STALE_AFTER)
      return unavailable(connectionHint ?? '输入桥数据已停止更新');
    if (packet.status !== 'ready') return unavailable(packet.status === 'no_tracker'
      ? '等待 Tracker 位姿 · 检查 SteamVR 中的 Tracker 图标'
      : '等待 SteamVR 头显位姿');
    const currentKey = typeof packet.calibrationKey === 'string' && /^[0-9A-F]{64}$/.test(packet.calibrationKey)
      ? packet.calibrationKey : undefined;
    if (packet.device !== device || currentKey !== calibrationKey) {
      device = packet.device;
      calibrationKey = currentKey;
      clearAlignment();
      if (!forceRecalibration) {
        alignment = loadCalibration(calibrationKey, packet.knownPPGunMount === true);
        if (alignment) calibrationSource = 'saved';
      }
    }
    const tracker = readMatrix(packet.tracker);
    const head = readMatrix(packet.head);
    if (!tracker || !head) return unavailable('等待稳定的 Tracker 和头显位姿');
    xrFromSteam ??= roomFromHead(viewerPose, head);

    const actionsAvailable = packet.actionActive;
    const actionHint = packet.actionError
      ? 'SteamVR 扳机读数错误 ' + packet.actionError
      : 'Tracker 已跟踪 · 等待 SteamVR 扳机绑定生效';

    if (!actionsAvailable) {
      requireRelease();
    } else if (releaseRequired) {
      presses = packet.presses;
      if (!packet.held) releaseRequired = false;
    }
    const down = actionsAvailable && !releaseRequired && packet.presses > presses;
    presses = packet.presses;

    const calibrating = !alignment && forceRecalibration;
    if (calibrating && down) captureCalibration(viewerPose, targets, head, tracker);

    const poseMatrix = xrFromSteam.clone().multiply(tracker);
    const triggerDown = Boolean(down && !calibrating);
    if (!alignment) initializeMount(viewerPose, poseMatrix, triggerDown);
    const firingDown = Boolean(alignment && triggerDown);
    if (firingDown && calibrationSource === 'automatic') {
      saveCalibration(calibrationKey, alignment, 'automatic');
      calibrationSource = 'confirmed';
    }
    const calibrationStep = !alignment && forceRecalibration ? nearSample ? 1 : 0 : undefined;
    return {
      usable: Boolean(actionsAvailable && alignment),
      calibrated: Boolean(alignment),
      calibrationSource,
      physicalAxis: HTC_MUZZLE_AXIS,
      calibrationStep,
      hint: !actionsAvailable ? actionHint
        : alignment ? undefined : forceRecalibration ? calibrationHint ?? (nearSample ? FAR_HINT : NEAR_HINT) : AUTO_HINT,
      actionsAvailable,
      waitingForRelease: Boolean(actionsAvailable && releaseRequired),
      triggerDown,
      presses: packet.presses,
      digitalDowns: packet.triggerDigitalDowns,
      analogPeak: packet.triggerAnalogPeak,
      pose: { transform: {
        position: new Vector3().setFromMatrixPosition(poseMatrix),
        orientation: new Quaternion().setFromRotationMatrix(poseMatrix),
      } },
      ...(alignment ?? mountEstimate),
      down: firingDown,
      held: Boolean(alignment && actionsAvailable && !releaseRequired && packet.held),
    };
  }

  function close() {
    running = false;
    clearTimeout(timer);
    controller?.abort();
  }

  poll();
  return { update, reset, resetRoom, recalibrate, requireRelease, readSideInputs, close };
}
