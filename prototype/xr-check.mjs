import * as THREE from './vendor/three.module.min.js';
import { prepareBaseLayer, runBaseLayerFrames, startDisplayProbe } from './xr-probe.mjs';
import { createStereoDraw } from './xr-stereo.mjs';

const button = document.querySelector('#check-vr');
const displayButton = document.querySelector('#check-display');
const status = document.querySelector('#check-status');
const report = document.querySelector('#check-report');
const copyStatus = document.querySelector('#check-copy-status');
const canvas = document.querySelector('#check-preview');
const targetPosition = new THREE.Vector3(0, 1.45, -3.3);
const targetRadius = 0.28;
const targetSphere = new THREE.Sphere(targetPosition, targetRadius);
const pointerGeometry = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(), new THREE.Vector3(0, 0, -8),
]);
const pointerMaterial = new THREE.LineBasicMaterial({ color: 0x72eee0 });
const color = { idle: 0x60a8a4, aimed: 0xffcb73, hit: 0x8cff92 };
const records = new Map();
const ray = new THREE.Ray();
const rotation = new THREE.Quaternion();
let run;
let supported = false;
let renderer;
let scene;
let target;
let display;
let flashUntil = 0;
let nextReportAt = 0;
let headsetFrames = 0;

function initializeScene() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false });

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x15242b);
  const floor = new THREE.GridHelper(16, 32, 0x417b76, 0x33545a);
  scene.add(floor);

  target = new THREE.Mesh(new THREE.SphereGeometry(targetRadius, 28, 20),
    new THREE.MeshBasicMaterial({ color: color.idle }));
  target.position.copy(targetPosition);
  scene.add(target);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.008, 8, 44),
    new THREE.MeshBasicMaterial({ color: 0x496767 }));
  ring.position.copy(targetPosition);
  scene.add(ring);

  const panel = Object.assign(document.createElement('canvas'), { width: 640, height: 200 });
  const texture = new THREE.CanvasTexture(panel);
  texture.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.85 * 200 / 640),
    new THREE.MeshBasicMaterial({ map: texture }));
  board.position.set(0, 2.16, -3.3);
  scene.add(board);
  display = { context: panel.getContext('2d'), texture };
}

function sourceRecord(source) {
  if (records.has(source)) return records.get(source);
  const line = new THREE.Line(pointerGeometry, pointerMaterial);
  line.visible = false;
  scene.add(line);
  const entry = {
    id: records.size + 1, mode: source.targetRayMode, hand: source.handedness,
    profiles: [...source.profiles], connected: false, poses: 0, trackedPoses: 0,
    presses: 0, releases: 0, pressesWithPose: 0, hits: 0, line,
  };
  records.set(source, entry);
  return entry;
}

function aimFrom(pose) {
  const { position, orientation } = pose.transform;
  ray.origin.copy(position);
  rotation.copy(orientation);
  ray.direction.set(0, 0, -1).applyQuaternion(rotation);
  return ray.intersectsSphere(targetSphere);
}

function updateReport() {
  if (!run) return;
  const header = [run.mode === 'display' ? '头显画面测试' : '瞄准与扳机测试', ...run.steps].join('\n');
  if (run.mode === 'display') {
    report.textContent = header;
    return;
  }
  const entries = [...records.values()];
  const lines = entries.map((entry) => [
    '#' + entry.id + ' ' + entry.mode + ' · 手别 ' + entry.hand + ' · ' + (entry.connected ? '会话内已连接' : '已离开会话'),
    '浏览器报告的配置 ' + (entry.profiles.join(', ') || '无'),
    '有效瞄准位姿帧 ' + entry.poses + '（位置非模拟 ' + entry.trackedPoses + '）',
    '按下 ' + entry.presses + ' · 松开 ' + entry.releases +
      ' · 按下时同时有瞄准位姿 ' + entry.pressesWithPose + ' · 圆靶命中 ' + entry.hits,
  ].join('\n'));
  const detail = lines.length ? '\n\n' + lines.join('\n\n') : '\n尚未收到浏览器暴露的输入源。';
  const sessionState = run.session && !run.ended ? '\n会话可见状态 ' + run.session.visibilityState : '';
  report.textContent = header + sessionState + '\n\n头显视图有效帧 ' + headsetFrames + detail;

  if (!display) return;
  const { context, texture } = display;
  const tracked = entries.filter((entry) => entry.line.visible).length;
  const presses = entries.reduce((sum, entry) => sum + entry.presses, 0);
  const hits = entries.reduce((sum, entry) => sum + entry.hits, 0);
  context.fillStyle = '#102029';
  context.fillRect(0, 0, 640, 200);
  context.fillStyle = '#91ffe6';
  context.fillRect(0, 0, 640, 5);
  context.font = '700 42px sans-serif';
  context.fillText('瞄准与扳机测试', 26, 66);
  context.font = '30px sans-serif';
  context.fillStyle = '#f0f7f5';
  context.fillText('瞄准线 ' + tracked + '    按下 ' + presses + '    命中 ' + hits, 26, 119);
  context.font = '26px sans-serif';
  context.fillStyle = '#b5c9c6';
  context.fillText(tracked ? '瞄准圆靶，扣动扳机再松开' : '尚无追踪射线，检查设备和 SteamVR', 26, 168);
  texture.needsUpdate = true;
}

function updateScene(time, frame, active) {
  let aimed = false;
  for (const entry of records.values()) {
    entry.connected = false;
    entry.line.visible = false;
  }
  for (const source of active.session.inputSources) {
    const entry = sourceRecord(source);
    entry.connected = true;
    if (source.targetRayMode !== 'tracked-pointer') continue;
    const pose = frame.getPose(source.targetRaySpace, active.space);
    if (!pose) continue;
    entry.poses++;
    if (!pose.emulatedPosition) entry.trackedPoses++;
    entry.line.visible = true;
    entry.line.position.copy(pose.transform.position);
    entry.line.quaternion.copy(pose.transform.orientation);
    aimed = aimFrom(pose) || aimed;
  }

  target.material.color.set(performance.now() < flashUntil ? color.hit : aimed ? color.aimed : color.idle);
  if (time >= nextReportAt) {
    updateReport();
    nextReportAt = time + 180;
  }
}

async function startInputTest(active, monitor) {
  monitor.stage('正在初始化圆靶场景');
  if (!renderer) initializeScene();
  const gl = renderer.getContext();
  const config = await prepareBaseLayer(active.session, gl, 'local-floor', true, monitor);
  if (!config) return;
  const { layer, space } = config;
  active.space = space;
  active.session.updateRenderState({ depthNear: 0.05, depthFar: 28 });

  const drawViews = createStereoDraw(renderer, scene, layer);
  active.session.addEventListener('selectstart', (event) => press(event, active));
  active.session.addEventListener('selectend', (event) => {
    if (monitor.isActive()) sourceRecord(event.inputSource).releases++;
  });
  function draw(time, frame, viewerPose) {
    const views = viewerPose?.views;
    if (views?.length) headsetFrames++;
    updateScene(time, frame, active);
    if (views?.length) drawViews(views);
  }

  runBaseLayerFrames(active.session, gl, space, {
    ...monitor, draw, confirmation: '已绘制首个圆靶场景帧。请确认头显中是否看见圆靶。',
  });
}

function press(event, active) {
  if (run !== active || active.ended || active.failed) return;
  const entry = sourceRecord(event.inputSource);
  entry.presses++;
  if (event.inputSource.targetRayMode === 'tracked-pointer') {
    const pose = event.frame.getPose(event.inputSource.targetRaySpace, active.space);
    if (pose) {
      entry.pressesWithPose++;
      if (aimFrom(pose)) {
        entry.hits++;
        flashUntil = performance.now() + 420;
      }
    }
  }
  updateReport();
}

function resetRecords() {
  for (const entry of records.values()) scene.remove(entry.line);
  records.clear();
  flashUntil = 0;
  nextReportAt = 0;
  headsetFrames = 0;
}

function updateButtons() {
  const active = run && !run.ended;
  for (const [mode, control, label] of [
    ['display', displayButton, '只测头显画面'], ['input', button, '进入 VR 测试'],
  ]) {
    const selected = active && run.mode === mode;
    control.textContent = selected ? '结束测试' : label;
    control.disabled = active ? (!selected || !run.session || run.stopping) : !supported;
  }
}

function stage(active, message, rendered = false) {
  if (run !== active || active.ended) return;
  const seconds = ((performance.now() - active.startTime) / 1000).toFixed(2);
  active.steps.push('+' + seconds + 's ' + message);
  if (rendered) {
    active.rendered = true;
    clearTimeout(active.watchdog);
  }
  status.textContent = message;
  updateReport();
}

function finish(active) {
  if (run !== active || active.ended) return;
  active.ended = true;
  clearTimeout(active.watchdog);
  active.steps.push('会话已结束。');
  for (const entry of records.values()) {
    entry.connected = false;
    entry.line.visible = false;
  }
  updateReport();
  updateButtons();
  status.textContent = active.failed ? '测试失败，启动记录已保留。' : '已退出 VR，记录已保留。';
}

function failRun(active, error) {
  if (run !== active || active.ended || active.failed) return;
  active.failed = true;
  stage(active, '运行失败 · ' + (error.name || 'Error') + ' · ' + error.message);
  if (active.session) {
    active.session.end().then(() => finish(active), (endError) => {
      stage(active, '退出失败 · ' + endError.message + '。可关闭标签页或从 SteamVR 菜单退出。');
    });
  } else {
    finish(active);
  }
}

async function toggleTest(mode) {
  copyStatus.textContent = '';
  if (run && !run.ended) {
    const active = run;
    if (!active.session || active.stopping || active.mode !== mode) return;
    active.stopping = true;
    updateButtons();
    try {
      await active.session.end();
      finish(active);
    } catch (error) {
      active.stopping = false;
      updateButtons();
      stage(active, '退出失败 · ' + error.message);
    }
    return;
  }

  const active = { mode, startTime: performance.now(), steps: [] };
  run = active;
  resetRecords();
  updateButtons();
  stage(active, '正在请求浏览器开启沉浸式 VR');
  active.watchdog = setTimeout(() => {
    if (!active.rendered) stage(active, '超过 10 秒尚未绘制首帧。请复制这段启动记录。');
  }, 10000);
  const monitor = {
    isActive: () => run === active && !active.ended && !active.failed,
    stage: (message, rendered) => stage(active, message, rendered),
    fail: (error) => failRun(active, error),
  };

  try {
    const options = mode === 'input' ? { requiredFeatures: ['local-floor'] } : {};
    const session = await navigator.xr.requestSession('immersive-vr', options);
    active.session = session;
    session.addEventListener('end', () => finish(active), { once: true });
    session.addEventListener('visibilitychange', () => {
      const state = session.visibilityState;
      const message = state === 'visible-blurred' ? ' · 请关闭头显内的 SteamVR 菜单或提示，让测试回到前台。' : '';
      stage(active, '会话可见状态变为 ' + state + message);
    });
    updateButtons();
    stage(active, '浏览器已建立 VR 会话 · ' + session.visibilityState);

    if (mode === 'display') {
      await startDisplayProbe(session, monitor);
    } else {
      await startInputTest(active, monitor);
    }
  } catch (error) {
    failRun(active, error);
  }
}

button.addEventListener('click', () => toggleTest('input'));
displayButton.addEventListener('click', () => toggleTest('display'));

document.querySelector('#check-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(report.textContent);
    copyStatus.textContent = '已复制';
  } catch {
    copyStatus.textContent = '请选中上方记录手动复制。';
  }
});

async function checkAvailability() {
  if (!isSecureContext) {
    status.textContent = '请从测试电脑的 localhost 或 HTTPS 打开此页面。';
    return;
  }
  if (!navigator.xr) {
    status.textContent = '当前浏览器未提供 WebXR。Windows 上可用 Edge 或 Chrome 测试。';
    return;
  }
  try {
    supported = await navigator.xr.isSessionSupported('immersive-vr');
    updateButtons();
    status.textContent = supported ? '浏览器已检测到 VR 运行时。' : '浏览器未检测到可用的沉浸式 VR。';
  } catch {
    status.textContent = '无法读取 WebXR 运行时状态。';
  }
}

checkAvailability();
