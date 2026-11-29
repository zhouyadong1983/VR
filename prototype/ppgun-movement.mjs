import { STEAM_SIDE_BUTTONS } from './ppgun-input.mjs';

const DIRECTIONS = {
  forward: { label: '前进', prop: '1/U', codes: ['Digit1', 'KeyU'] },
  back: { label: '后退', prop: '4/H', codes: ['Digit4', 'KeyH'] },
  left: { label: '左移', prop: '2/I', codes: ['Digit2', 'KeyI'] },
  right: { label: '右移', prop: '3/O', codes: ['Digit3', 'KeyO'] },
};
const KEYBOARD = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
};
const DEFAULT_BUTTONS = {
  forward: { type: 'steam', code: 'thumb' },
  back: { type: 'steam', code: 'menu' },
};
const STORAGE_KEY = 'ppgun-movement-bindings-v2';
const PREVIOUS_STORAGE_KEY = 'ppgun-movement-bindings';

function readBindings() {
  try {
    const current = localStorage.getItem(STORAGE_KEY);
    const saved = JSON.parse(current ?? localStorage.getItem(PREVIOUS_STORAGE_KEY));
    return Object.fromEntries(Object.entries(saved ?? {}).filter(([direction, binding]) => {
      if (!Object.hasOwn(DIRECTIONS, direction) || !binding) return false;
      // The new physical assignments take precedence over earlier saved tests.
      if (current === null && (Object.hasOwn(DEFAULT_BUTTONS, direction) ||
        binding.type === 'steam' && Object.values(DEFAULT_BUTTONS).some(({ code }) => code === binding.code))) {
        return false;
      }
      return (
        binding.type === 'key' && typeof binding.code === 'string' ||
        binding.type === 'pad' && typeof binding.id === 'string' && Number.isSafeInteger(binding.button) ||
        binding.type === 'steam' && Object.hasOwn(STEAM_SIDE_BUTTONS, binding.code)
      );
    }));
  } catch {
    return {};
  }
}

function controlId(binding) {
  if (binding.type === 'key') return binding.code;
  return binding.type === 'steam' ? 'steam:' + binding.code : JSON.stringify([binding.id, binding.button]);
}

function pressedButtons(readSideInputs) {
  const pressed = new Set();
  const { buttons } = readSideInputs();
  for (const code of Object.keys(STEAM_SIDE_BUTTONS)) {
    if (buttons?.[code] === true) pressed.add('steam:' + code);
  }
  if (document.hasFocus()) {
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad?.connected) continue;
      for (const [button, value] of pad.buttons.entries()) {
        if (value.pressed || value.value >= 0.5) pressed.add(JSON.stringify([pad.id, button]));
      }
    }
  }
  return pressed;
}

export function createPPGunMovement(panel, readSideInputs) {
  const status = panel.querySelector('output');
  const buttons = [...panel.querySelectorAll('[data-move]')];
  const heldKeys = new Set();
  let blockedButtons = new Set();
  let previousButtons = new Set();
  let bindings = readBindings();
  let learning;

  function bindingFor(direction) {
    return bindings[direction] ?? DEFAULT_BUTTONS[direction];
  }

  function refresh() {
    for (const button of buttons) {
      const direction = button.dataset.move;
      const { label, prop } = DIRECTIONS[direction];
      const binding = bindingFor(direction);
      let name = prop;
      if (binding?.type === 'key') name = binding.code;
      if (binding?.type === 'pad') name = '手柄按钮 ' + binding.button;
      if (binding?.type === 'steam') name = 'SteamVR ' + STEAM_SIDE_BUTTONS[binding.code];
      button.textContent = label + ' · ' + name;
    }
  }

  function clear() {
    heldKeys.clear();
    blockedButtons = pressedButtons(readSideInputs);
  }

  function learn(binding) {
    const duplicate = Object.keys(DIRECTIONS).find((direction) => {
      if (direction === learning) return false;
      const other = bindingFor(direction);
      return binding.type === 'key' ? acceptsKey(direction, binding.code) :
        other?.type === binding.type && controlId(other) === controlId(binding);
    });
    if (duplicate) {
      status.textContent = '该按键已用于' + DIRECTIONS[duplicate].label + '，请换一颗键。';
      return;
    }
    const direction = learning;
    bindings[direction] = binding;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
      status.textContent = DIRECTIONS[direction].label + '已绑定。';
    } catch {
      status.textContent = DIRECTIONS[direction].label + '已绑定，本次页面有效。';
    }
    learning = undefined;
    refresh();
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      learning = button.dataset.move;
      previousButtons = pressedButtons(readSideInputs);
      status.textContent = '请按住要用来' + DIRECTIONS[learning].label + '的侧键约一秒，再松开。';
    });
  }
  panel.querySelector('[data-reset-move]').addEventListener('click', () => {
    bindings = {};
    learning = undefined;
    try { localStorage.setItem(STORAGE_KEY, '{}'); } catch {}
    clear();
    refresh();
    status.textContent = '已恢复默认按键。';
  });
  panel.addEventListener('toggle', () => {
    clear();
    if (!panel.open) learning = undefined;
  });

  document.addEventListener('keydown', (event) => {
    if (!event.code || event.altKey || event.ctrlKey || event.metaKey) return;
    if (learning) {
      if (event.code === 'Tab') return;
      event.preventDefault();
      if (event.code === 'Escape') {
        learning = undefined;
        status.textContent = '已取消本次绑定。';
      } else if (!event.repeat) {
        learn({ type: 'key', code: event.code });
      }
      return;
    }
    if (panel.open || event.target instanceof HTMLButtonElement ||
      !Object.keys(DIRECTIONS).some((direction) => acceptsKey(direction, event.code))) return;
    event.preventDefault();
    if (!event.repeat) heldKeys.add(event.code);
  });
  document.addEventListener('keyup', (event) => heldKeys.delete(event.code));
  window.addEventListener('blur', clear);
  refresh();

  function acceptsKey(direction, code) {
    const binding = bindings[direction];
    return KEYBOARD[direction].includes(code) ||
      (binding ? binding.type === 'key' && binding.code === code : DIRECTIONS[direction].codes.includes(code));
  }

  function read(immersive = false) {
    if (panel.open || (!immersive && !document.hasFocus())) return { lateral: 0, forward: 0 };
    const down = pressedButtons(readSideInputs);
    for (const key of blockedButtons) if (!down.has(key)) blockedButtons.delete(key);
    const keys = document.hasFocus() ? [...heldKeys] : [];
    function held(direction) {
      const binding = bindingFor(direction);
      return keys.some((code) => acceptsKey(direction, code)) ||
        Boolean(binding && binding.type !== 'key' && down.has(controlId(binding)) &&
          !blockedButtons.has(controlId(binding)));
    }
    return { lateral: Number(held('right')) - Number(held('left')), forward: Number(held('forward')) - Number(held('back')) };
  }

  function updateSetup() {
    if (!panel.open || !document.hasFocus() || !learning) return;
    const down = pressedButtons(readSideInputs);
    const fresh = [...down].find((key) => !previousButtons.has(key));
    previousButtons = down;
    if (fresh?.startsWith('steam:')) {
      learn({ type: 'steam', code: fresh.slice('steam:'.length) });
    } else if (fresh) {
      const [id, button] = JSON.parse(fresh);
      learn({ type: 'pad', id, button });
    }
  }

  return { clear, read, updateSetup };
}
