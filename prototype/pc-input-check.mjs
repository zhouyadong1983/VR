import { createPPGunInput, STEAM_SIDE_BUTTONS } from './ppgun-input.mjs';

const button = document.querySelector('#pc-start');
const area = document.querySelector('#capture-area');
const status = document.querySelector('#pc-status');
const record = document.querySelector('#pc-record');
const copyStatus = document.querySelector('#pc-copy-status');
const pads = new Map();
const history = [];
let active = false;
let animationFrame;
let events = 0;
let bridge;
let steamStatus = '尚未检测';
let previousSteamButtons = {};

function refresh() {
  const devices = [...pads.values()].map(({ id }) => id);
  record.textContent = [
    '浏览器可读取的手柄　' + (devices.length ? devices.join(' / ') : '当前无'),
    'SteamVR 侧键　' + steamStatus,
    '记录的按键事件　' + events,
    ...history,
  ].join('\n');
}

function log(message) {
  events++;
  history.push(message);
  if (history.length > 50) history.shift();
  refresh();
}

function sampleSteamButtons() {
  const { status: bridgeStatus, buttons } = bridge.readSideInputs();
  const names = Object.entries(STEAM_SIDE_BUTTONS)
    .filter(([code]) => typeof buttons?.[code] === 'boolean').map(([, label]) => label);
  let next = '已连接 · 当前未读到独立侧键';
  if (bridgeStatus === 'unavailable') next = '未连接 · 请用 Start-PPGun-VR.cmd 启动';
  else if (bridgeStatus === 'runtime_error') next = '启动失败 · 请查看启动器窗口';
  else if (bridgeStatus === 'no_tracker' || bridgeStatus === 'starting') next = '等待 Tracker';
  else if (!buttons) next = '当前启动器未提供侧键状态 · 请运行新版';
  else if (names.length) next = '已连接 · 可读 ' + names.join(' / ');
  if (steamStatus !== next) {
    steamStatus = next;
    refresh();
  }
  for (const [code, label] of Object.entries(STEAM_SIDE_BUTTONS)) {
    const pressed = buttons?.[code] === true;
    if (pressed !== (previousSteamButtons[code] ?? false)) {
      log('SteamVR · ' + label + ' · ' + (pressed ? '按下' : '松开'));
    }
    previousSteamButtons[code] = pressed;
  }
}

function sampleGamepads() {
  if (!active) return;
  sampleSteamButtons();
  if (document.hasFocus() && navigator.getGamepads) {
    const indexes = new Set();
    for (const pad of navigator.getGamepads()) {
      if (!pad?.connected) continue;
      indexes.add(pad.index);
      let state = pads.get(pad.index);
      if (!state || state.id !== pad.id) {
        state = { id: pad.id, buttons: [] };
        pads.set(pad.index, state);
        refresh();
      }
      for (const [index, input] of pad.buttons.entries()) {
        const pressed = input.pressed || input.value >= 0.5;
        if (pressed !== (state.buttons[index] ?? false)) {
          log('手柄 #' + pad.index + ' · 按钮 ' + index + ' · ' + (pressed ? '按下' : '松开'));
        }
        state.buttons[index] = pressed;
      }
    }
    for (const index of pads.keys()) {
      if (indexes.has(index)) continue;
      pads.delete(index);
      refresh();
    }
  }
  animationFrame = requestAnimationFrame(sampleGamepads);
}

button.addEventListener('click', () => {
  active = !active;
  copyStatus.textContent = '';
  button.textContent = active ? '结束检测' : '开始检测';
  if (!active) {
    cancelAnimationFrame(animationFrame);
    bridge.close();
    status.textContent = '检测已结束。';
    return;
  }
  pads.clear();
  history.length = 0;
  events = 0;
  steamStatus = '正在连接';
  previousSteamButtons = {};
  bridge = createPPGunInput();
  refresh();
  status.textContent = '正在检测。请逐个按下并松开要测试的侧键。';
  area.focus();
  sampleGamepads();
});

window.addEventListener('pagehide', (event) => { if (!event.persisted) bridge?.close(); });

for (const type of ['keydown', 'keyup']) {
  area.addEventListener(type, (event) => {
    if (!active || event.repeat || !event.code || event.code === 'Tab') return;
    event.preventDefault();
    log('键盘 · ' + event.code + ' · ' + (type === 'keydown' ? '按下' : '松开'));
  });
}

for (const type of ['pointerdown', 'pointerup']) {
  area.addEventListener(type, (event) => {
    if (!active || event.pointerType !== 'mouse' || event.button < 0) return;
    log('鼠标 · 按钮 ' + event.button + ' · ' + (type === 'pointerdown' ? '按下' : '松开'));
  });
}

document.querySelector('#pc-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(record.textContent);
    copyStatus.textContent = '已复制';
  } catch {
    copyStatus.textContent = '请选中上方记录手动复制。';
  }
});
