import { createArena } from './arena.mjs';
import { createGame, WAVE_COUNT, WAVES, DEFENSES, defenseCard, remainingEnemies, strikeWarning, weaponStatus } from './game.mjs';
import { createPPGunInput } from './ppgun-input.mjs';
import { createPPGunMovement } from './ppgun-movement.mjs';
import { prepareBaseLayer, runBaseLayerFrames } from './xr-probe.mjs';

const $ = (id) => document.getElementById(id);
const game = createGame();
const usePPGun = new URLSearchParams(location.search).get('ppgun') === '1';
const canvas = $('arena');
const startButton = $('start');
const vrButton = $('xr');
const recalibrateButton = $('ppgun-recalibrate');
const ppGunStatus = $('ppgun-status');
const movementPanel = $('ppgun-movement');
const reticle = $('reticle');
const pointer = { x: 0, y: 0, visible: false };
let pointerHeld = false;
let keyboardHeld = false;
let backupTriggerQueued = false;
let controllerHeld = null;
let lastTime = 0;
let lastPhase;
let hudSignature;
let deploymentNotice = '';
let feedbackTime = 0;
let teamAssistTime = 0;
let muted = false;
let audio;
let audioBus;
const clips = new Map();
const activeEnemyVoices = new Set();
const nextEnemyVoiceAt = new Map();
let noise;
let arena;
let xrSession;
let movement;
let ppGun;
const supplyButtons = new Map();

const phaseText = {
  ready: ['1941.09.25 · 河北易县 · 棋盘陀', '狼牙山防守', '你是小队队长。与四位队友守住棋盘陀峰顶，掩护群众和部队转移。'],
  won: ['虚构结局', '转移完成，五人会合', '十波防守结束，四位队友已来到峰顶会合点。'],
  lost: ['虚构分支', '演练未完成', '本局防线告急，转移未完成。可以重新开始演练。'],
};

const sounds = {
  hit: [540, 330, 0.08, 0.075, 'sine'],
  destroyed: [280, 72, 0.24, 0.13, 'square'],
  breach: [115, 32, 0.35, 0.18, 'triangle'],
  intermission: [280, 465, 0.28, 0.10, 'sine'],
  won: [285, 590, 0.6, 0.14, 'sine'],
  lost: [185, 48, 0.65, 0.19, 'triangle'],
};
const weaponClips = ['rifle', 'grenade', 'explosion'];
const noiseEffects = [...weaponClips, 'reload', 'loaded'];
const enemyVoices = {
  enemyShout: { clips: ['enemy-shout-1', 'enemy-shout-2', 'enemy-shout-3'], volume: 0.32, gap: 1.15 },
  enemyDown: { clips: ['enemy-down-1', 'enemy-down-2', 'enemy-down-3'], volume: 0.24, gap: 0.26 },
};

function enableAudio() {
  if (muted || !window.AudioContext) return;
  if (!audio) {
    audio = new AudioContext();
    audioBus = audio.createDynamicsCompressor();
    audioBus.threshold.value = -19;
    audioBus.connect(audio.destination);
    noise = audio.createBuffer(1, Math.round(audio.sampleRate * 0.45), audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
    const sources = [
      ...weaponClips.map((name) => [name, 'ogg']),
      ...Object.values(enemyVoices).flatMap(({ clips: names }) => names.map((name) => [name, 'wav'])),
    ];
    for (const [name, extension] of sources) {
      fetch('./assets/' + name + '.' + extension).then((response) => {
        if (!response.ok) return null;
        return response.arrayBuffer().then((bytes) => audio.decodeAudioData(bytes));
      }).then((buffer) => { if (buffer) clips.set(name, buffer); }).catch(() => {});
    }
  }
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}

function playSound(name) {
  if (muted || audio?.state !== 'running') return;
  const allyShot = name === 'allySupport';
  const rifleShot = name === 'rifle' || allyShot;
  const sample = clips.get(allyShot ? 'rifle' : name);
  if (sample || rifleShot || noiseEffects.includes(name)) {
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    let stopAt;
    source.buffer = sample ?? noise;
    source.playbackRate.value = 0.96 + Math.random() * 0.08;
    const volume = allyShot ? 0.10 : rifleShot ? 0.38 : 0.5;
    gain.gain.value = volume;
    if (sample) {
      source.connect(gain);
      if (rifleShot) {
        const start = audio.currentTime;
        gain.gain.setValueAtTime(volume, start + 0.24);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.56);
        stopAt = start + 0.56;
      }
    }
    else {
      const filter = audio.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = rifleShot ? 2800 : name === 'reload' || name === 'loaded' ? 7200 : 670;
      const duration = rifleShot ? 0.13 : name === 'reload' || name === 'loaded' ? 0.045 : 0.36;
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
      source.connect(filter).connect(gain);
      stopAt = audio.currentTime + duration;
    }
    gain.connect(audioBus);
    source.start();
    if (stopAt) source.stop(stopAt);
    return;
  }
  if (!sounds[name]) return;
  const [start, end, duration, volume, type] = sounds[name];
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(start, now);
  oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  oscillator.connect(gain).connect(audioBus);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
}

function playEnemyVoice(cue) {
  if (muted || audio?.state !== 'running' || activeEnemyVoices.size >= 2) return;
  const now = audio.currentTime;
  if (now < (nextEnemyVoiceAt.get(cue) ?? 0)) return;
  const voice = enemyVoices[cue];
  const available = voice.clips.filter((name) => clips.has(name));
  if (!available.length) return;
  const name = available[Math.floor(Math.random() * available.length)];
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = clips.get(name);
  source.playbackRate.value = 0.94 + Math.random() * 0.12;
  gain.gain.value = voice.volume;
  source.connect(gain).connect(audioBus);
  activeEnemyVoices.add(source);
  source.addEventListener('ended', () => activeEnemyVoices.delete(source), { once: true });
  nextEnemyVoiceAt.set(cue, now + voice.gap);
  source.start();
}

function stopEnemyVoices() {
  for (const source of activeEnemyVoices) source.stop();
  activeEnemyVoices.clear();
  nextEnemyVoiceAt.clear();
}

function showError(message) {
  $('error').textContent = message;
  $('error').hidden = false;
}

function updateHud() {
  const state = game.state;
  const playing = ['wave', 'intermission', 'regroup'].includes(state.phase);
  if (lastPhase !== state.phase) {
    const text = phaseText[state.phase];
    if (text) {
      $('briefingStatus').textContent = text[0];
      $('title').textContent = text[1];
      $('description').textContent = text[2];
    }
    $('briefing').hidden = playing;
    $('hud').hidden = !playing;
    $('scorebar').hidden = !playing;
    $('intermission').hidden = state.phase !== 'intermission';
    const ended = state.phase === 'won' || state.phase === 'lost';
    $('results').hidden = !ended;
    $('finalScore').textContent = state.score;
    $('finalKills').textContent = state.kills;
    $('finalAccuracy').textContent = (state.shots ? Math.round(state.hits / state.shots * 100) : 0) + '%';
    startButton.textContent = ended ? '重新部署' : '开始防守';
    $('game').classList.toggle('playing', playing);
    if (ended && !xrSession) startButton.focus({ preventScroll: true });
    lastPhase = state.phase;
  }

  const remaining = remainingEnemies(state);
  const weapon = weaponStatus(state);
  const warning = strikeWarning(state);
  const key = [state.phase, state.shield, state.wave, weapon.name, weapon.ammo, weapon.status,
    state.score, remaining, state.evacuation, state.credits, ...Object.values(state.levels), deploymentNotice, warning].join('/');
  if (key === hudSignature) return;
  hudSignature = key;
  $('shieldValue').textContent = state.shield + '%';
  $('shieldBar').value = state.shield;
  $('shieldBar').parentElement.classList.toggle('low', state.shield <= 30);
  $('waveValue').textContent = String(state.wave).padStart(2, '0');
  $('remaining').textContent = state.phase === 'wave' ? WAVES[state.wave - 1].name + ' · 余敌 ' + remaining :
    state.phase === 'regroup' ? '队友会合中' : '波间部署';
  $('evacuationValue').textContent = state.evacuation + '%';
  $('ammoValue').textContent = String(weapon.ammo).padStart(weapon.capacity > 1 ? 2 : 1, '0');
  $('ammoCapacity').textContent = ' / ' + weapon.capacity;
  $('ammoBar').max = weapon.capacity;
  $('ammoBar').value = weapon.ammo;
  $('ammoLabel').textContent = weapon.name + ' · ' + weapon.status;
  const strikeAlert = $('strike-alert');
  strikeAlert.hidden = !warning;
  strikeAlert.textContent = warning;
  $('score').textContent = state.score;
  $('credits').textContent = state.credits;
  $('next-wave').textContent = '开始第 ' + (state.wave + 1) + ' 波';
  const notice = $('deployment-notice');
  notice.hidden = !deploymentNotice;
  notice.textContent = deploymentNotice;
  for (const option of DEFENSES) {
    const { button, count, effect, detail, price, reason } = supplyButtons.get(option.id);
    const card = defenseCard(state, option);
    button.disabled = Boolean(card.reason);
    count.textContent = card.count;
    effect.textContent = card.effect;
    detail.textContent = card.detail;
    price.textContent = card.nextPrice;
    reason.textContent = card.reason;
  }
}

function startGame() {
  enableAudio();
  stopEnemyVoices();
  pointerHeld = false;
  keyboardHeld = false;
  $('feedback').textContent = '';
  startButton.blur();
  $('team-assist').textContent = '';
  teamAssistTime = 0;
  deploymentNotice = '';
  game.start();
  arena.clearEffects();
  updateHud();
}

function fire(ray) {
  if (game.state.weaponMode === 'grenade') {
    const launch = arena.grenadeRay(ray, Boolean(xrSession && usePPGun));
    if (game.launchGrenade(launch.origin, launch.direction)) playSound('grenade');
    return;
  }
  const result = game.shoot(ray.origin, ray.direction);
  if (!result) return;
  arena.shot(ray, result, Boolean(xrSession), Boolean(xrSession && usePPGun));
  playSound('rifle');
  if (result.reloading) playSound('reload');
  if (result.type === 'miss') return;
  if (result.type === 'destroyed') playEnemyVoice('enemyDown');
  playSound(result.type);
  $('feedback').textContent = result.type === 'destroyed' ? '+' + result.opponent.points : '命中';
  feedbackTime = 0.42;
}

function changeWeapon() {
  if (!game.switchWeapon()) return;
  pointerHeld = false;
  keyboardHeld = false;
  controllerHeld = null;
  ppGun?.requireRelease();
  playSound('loaded');
  updateHud();
}

function stageAction(id) {
  const previousShield = game.state.shield;
  if (id === 'next') {
    if (game.nextWave()) {
      deploymentNotice = '';
      playSound('intermission');
    }
  } else if (id && game.buy(id)) {
    const shield = game.state.shield;
    deploymentNotice = id === 'bunker'
      ? '石垒已部署 · 防线 +' + (shield - previousShield) + '（' + previousShield + '% → ' + shield + '%）'
      : '';
    playSound('loaded');
  }
  updateHud();
}

function updatePointer(event) {
  const bounds = canvas.getBoundingClientRect();
  pointer.x = (event.clientX - bounds.left) / bounds.width * 2 - 1;
  pointer.y = 1 - (event.clientY - bounds.top) / bounds.height * 2;
  pointer.visible = true;
  reticle.style.left = event.clientX - bounds.left + 'px';
  reticle.style.top = event.clientY - bounds.top + 'px';
}

function frameDelta(time) {
  return lastTime ? Math.min(0.05, Math.max(0, (time - lastTime) / 1000)) : 0;
}

function updateFrame(time, { paused = false, heldAim, xrView } = {}) {
  const dt = frameDelta(time);
  lastTime = time;
  const immersive = Boolean(xrSession);
  const events = paused ? [] : game.tick(dt);
  for (const event of events) {
    if (event.type === 'enemyShout' || event.type === 'enemyDown') {
      playEnemyVoice(event.type);
      continue;
    }
    if (['breach', 'bombard', 'strikeImpact'].includes(event.type)) {
      if (event.type === 'breach') arena.breach(event.opponent);
      const damage = $('damage');
      damage.classList.remove('flash');
      void damage.offsetWidth;
      damage.classList.add('flash');
    }
    arena.effect(event);
    if (event.type === 'allySupport') {
      $('team-assist').textContent = game.state.allies[event.index].name + ' · 支援命中';
      teamAssistTime = 1.5;
    }
    if (event.type === 'won' || event.type === 'lost') controllerHeld = null;
    playSound(event.type === 'strikeImpact' ? 'explosion' : event.type);
  }

  const desktopAim = !immersive && arena.aim(pointer.x, pointer.y);
  if (game.state.weaponMode === 'rifle') {
    if (desktopAim && (pointerHeld || keyboardHeld)) fire(desktopAim);
    if (!paused && heldAim) fire(heldAim);
  }
  const aimed = desktopAim && game.target(desktopAim.origin, desktopAim.direction);
  reticle.hidden = immersive || game.state.phase !== 'wave' || !pointer.visible;
  reticle.classList.toggle('target', Boolean(aimed));

  if (feedbackTime > 0) {
    feedbackTime -= dt;
    if (feedbackTime <= 0) $('feedback').textContent = '';
  }
  if (teamAssistTime > 0) {
    teamAssistTime -= dt;
    if (teamAssistTime <= 0) $('team-assist').textContent = '';
  }
  updateHud();
  arena.update(game.state, dt, time / 1000, aimed?.opponent, xrView);
}

function desktopFrame(time) {
  movement?.updateSetup();
  if (movement && ['wave', 'intermission'].includes(game.state.phase)) {
    arena.movePlayer(movement.read(), frameDelta(time));
  }
  updateFrame(time);
  arena.drawDesktop();
}

function connectDesktop() {
  startButton.addEventListener('click', startGame);
  $('next-wave').addEventListener('click', () => stageAction('next'));
  for (const option of DEFENSES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'supply-option';
    const label = document.createElement('strong');
    label.textContent = option.label;
    const heading = document.createElement('span');
    heading.className = 'supply-card-row';
    const count = document.createElement('span');
    heading.append(label, count);
    const effect = document.createElement('span');
    const detail = document.createElement('span');
    const cost = document.createElement('span');
    cost.className = 'supply-card-row supply-card-cost';
    const price = document.createElement('span');
    const reason = document.createElement('span');
    reason.className = 'supply-card-reason';
    cost.append(price, reason);
    button.append(heading, effect, detail, cost);
    button.addEventListener('click', () => stageAction(option.id));
    $('supply-options').append(button);
    supplyButtons.set(option.id, { button, count, effect, detail, price, reason });
  }

  $('sound').addEventListener('click', (event) => {
    muted = !muted;
    event.currentTarget.setAttribute('aria-pressed', String(!muted));
    event.currentTarget.textContent = muted ? '声音关闭' : '声音开启';
    if (muted) stopEnemyVoices();
    else enableAudio();
  });

  canvas.addEventListener('pointermove', updatePointer);
  canvas.addEventListener('pointerleave', () => {
    pointer.visible = false;
    pointerHeld = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || xrSession) return;
    enableAudio();
    updatePointer(event);
    pointerHeld = true;
    fire(arena.aim(pointer.x, pointer.y));
  });
  function clearHeld() {
    pointerHeld = false;
    keyboardHeld = false;
    backupTriggerQueued = false;
  }
  window.addEventListener('pointerup', () => { pointerHeld = false; });
  window.addEventListener('pointercancel', () => { pointerHeld = false; pointer.visible = false; });
  window.addEventListener('blur', clearHeld);
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.target instanceof HTMLButtonElement || event.repeat) return;
    if (event.code === 'KeyG') changeWeapon();
    if (event.code === 'KeyR' && game.reload()) playSound('reload');
    if (xrSession) {
      if (ppGun && event.code === 'KeyF' && !event.altKey && !event.ctrlKey && !event.metaKey &&
          xrSession.visibilityState === 'visible') {
        event.preventDefault();
        backupTriggerQueued = true;
      }
      return;
    }
    if (event.code === 'Space' && game.state.phase === 'wave') {
      event.preventDefault();
      enableAudio();
      keyboardHeld = true;
      fire(arena.aim(pointer.x, pointer.y));
    }
  });
  document.addEventListener('keyup', (event) => {
    if (event.code === 'Space') keyboardHeld = false;
  });
}

async function connectXR() {
  const connection = $('connection');
  let supported = false;
  try {
    supported = Boolean(await navigator.xr?.isSessionSupported('immersive-vr'));
  } catch {
    // The desktop game stays available when an XR runtime cannot be queried.
  }
  connection.textContent = supported ? (usePPGun ? 'PPGun 模式' : 'VR 运行时已就绪') : 'VR 设备未就绪';
  vrButton.disabled = !supported;
  if (!supported) return;
  vrButton.addEventListener('click', async () => {
    vrButton.disabled = true;
    $('error').hidden = true;
    try {
      if (xrSession) {
        await xrSession.end();
      } else {
        enableAudio();
        const session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] });
        await startImmersiveGame(session);
      }
    } catch (error) {
      showError('VR 会话操作失败（' + error.name + '）。请检查 SteamVR 后重试。');
    } finally {
      vrButton.disabled = false;
    }
  });
}

const PPGUN_PROMPTS = {
  tracking: ['等待输入追踪', '检查电脑窗口'],
  trigger: ['扳机未就绪', '检查电脑端绑定'],
  release: ['松开扳机', '再扣动一次'],
  focus: ['VR 未在前台', '关闭 SteamVR 菜单'],
  near: ['对准橙色近靶', '稳住后扣扳机'],
  far: ['对准蓝色远靶', '稳住后扣扳机'],
  mount: ['平举并停稳', 'Tracker 朝上'],
};

function ppgunPrompt(input) {
  if (!input.pose) return PPGUN_PROMPTS.tracking;
  if (!input.actionsAvailable) return PPGUN_PROMPTS.trigger;
  if (input.waitingForRelease) return PPGUN_PROMPTS.release;
  if (input.usable) return;
  if (input.calibrationStep === 0) return PPGUN_PROMPTS.near;
  if (input.calibrationStep === 1) return PPGUN_PROMPTS.far;
  return PPGUN_PROMPTS.mount;
}

async function startImmersiveGame(session) {
  xrSession = session;
  pointerHeld = false;
  keyboardHeld = false;
  backupTriggerQueued = false;
  lastTime = 0;
  movement?.clear();
  arena.resetPlayer();
  arena.renderer.setAnimationLoop(null);
  $('game').classList.add('xr-active');
  vrButton.textContent = '退出 VR';
  document.activeElement?.blur();

  let failed = false;
  let stageName = '正在启动头显';
  const watchdog = setTimeout(() => {
    showError('10 秒内未绘制 VR 首帧。' + stageName + '。请先用「输入测试」检查头显。');
  }, 10000);
  session.addEventListener('end', () => {
    clearTimeout(watchdog);
    xrSession = undefined;
    $('game').classList.remove('xr-active');
    vrButton.textContent = '进入 VR';
    controllerHeld = null;
    backupTriggerQueued = false;
    lastTime = 0;
    movement?.clear();
    arena.resetPlayer();
    arena.updatePointers([]);
    arena.showPPGun(null);
    arena.updateCommandBoard(game.state, null, null);
    arena.resize();
    arena.renderer.setAnimationLoop(desktopFrame);
  }, { once: true });

  const monitor = {
    isActive: () => xrSession === session && !failed,
    stage: (message, rendered) => {
      stageName = message;
      if (rendered) {
        clearTimeout(watchdog);
        $('error').hidden = true;
      }
    },
    fail: (error) => {
      failed = true;
      clearTimeout(watchdog);
      showError('VR 启动或绘制失败（' + error.message + '）。');
      session.end().catch(() => {});
    },
  };
  const gl = arena.renderer.getContext();
  try {
    const config = await prepareBaseLayer(session, gl, 'local-floor', true, monitor);
    if (!config) return;
    const { layer, space } = config;
    session.updateRenderState({ depthNear: 0.055, depthFar: 170 });
    const drawStereo = arena.stereoDraw(layer);
    let calibrationTargets;
    let gripArmed = false;
    let backupTriggerEnabled = false;
    if (ppGun) {
      function resetRoom() {
        calibrationTargets = undefined;
        ppGun.resetRoom();
      }
      ppGun.reset();
      space.addEventListener('reset', resetRoom);
      session.addEventListener('end', () => space.removeEventListener('reset', resetRoom), { once: true });
      if (recalibrateButton) {
        recalibrateButton.hidden = false;
        recalibrateButton.onclick = () => {
          calibrationTargets = undefined;
          ppGun.recalibrate();
        };
        session.addEventListener('end', () => {
          recalibrateButton.hidden = true;
          recalibrateButton.onclick = null;
        }, { once: true });
      }
    }
    function sourcePose(frame, source) {
      if (source.targetRayMode !== 'tracked-pointer' || session.visibilityState !== 'visible') return null;
      return frame.getPose(source.targetRaySpace, space);
    }

    session.addEventListener('selectstart', (event) => {
      if (ppGun) return;
      const pose = sourcePose(event.frame, event.inputSource);
      if (!pose) return;
      const ray = arena.controllerAim(pose);
      if (game.state.phase === 'intermission') {
        stageAction(arena.stageOption(ray));
        return;
      }
      if (['ready', 'won', 'lost'].includes(game.state.phase)) {
        startGame();
        return;
      }
      controllerHeld = event.inputSource;
      fire(ray);
    });
    session.addEventListener('squeezestart', (event) => {
      if (!ppGun && sourcePose(event.frame, event.inputSource)) changeWeapon();
    });
    session.addEventListener('selectend', (event) => {
      if (controllerHeld === event.inputSource) controllerHeld = null;
    });
    session.addEventListener('inputsourceschange', (event) => {
      if (event.removed.includes(controllerHeld)) controllerHeld = null;
    });
    session.addEventListener('visibilitychange', () => {
      controllerHeld = null;
      lastTime = 0;
      ppGun?.requireRelease();
      movement?.clear();
      backupTriggerQueued = false;
      gripArmed = false;
    });

    function draw(time, frame, viewerPose) {
      const backupRequested = backupTriggerQueued;
      backupTriggerQueued = false;
      if (!viewerPose?.views.length) {
        lastTime = 0;
        ppGun?.requireRelease();
        gripArmed = false;
        return;
      }
      const rays = [];
      let heldAim;
      const xrView = { pose: viewerPose };
      let paused = session.visibilityState !== 'visible';
      arena.updateCommandBoard(game.state, paused ? null : viewerPose);
      if (ppGun && !paused) {
        movement.updateSetup();
        calibrationTargets ??= arena.placeCalibrationTargets(viewerPose);
        const input = ppGun.update(viewerPose, calibrationTargets);
        let hint = input.hint;
        const backupDown = backupRequested && input.calibrated;
        if (backupDown) backupTriggerEnabled = true;
        const backupReady = backupTriggerEnabled && input.calibrated;
        xrView.prompt = backupReady ? undefined : ppgunPrompt(input);
        paused = !(input.usable || backupReady);
        if (!paused && ['wave', 'intermission'].includes(game.state.phase)) {
          arena.movePlayer(movement.read(true), frameDelta(time), viewerPose);
        }
        const ray = arena.showPPGun(input);
        const grip = ppGun.readSideInputs().buttons?.grip;
        const weaponChanged = input.usable && grip === true && gripArmed && game.state.phase === 'wave';
        // A missing sample cannot confirm that Grip was released.
        gripArmed = input.usable && grip === false;
        if (weaponChanged) changeWeapon();
        if (input.usable && game.state.phase === 'ready') {
          const setup = input.calibrationSource === 'saved' ? '已使用上次安装配置'
            : input.calibrationSource === 'manual' ? '校准完成' : '安装方向已识别';
          hint = setup + ' · 扣扳机开始并发射';
        }
        if (ray) {
          rays.push(game.state.phase === 'wave' && game.state.weaponMode === 'grenade' ? arena.grenadeRay(ray, true) : ray);
        }
        const firingDown = input.down || backupDown;
        if ((input.triggerDown || backupDown) && ['ready', 'won', 'lost'].includes(game.state.phase)) {
          startGame();
          if (firingDown && ray) fire(ray);
          ppGun.requireRelease();
        } else if (ray && firingDown && game.state.phase === 'intermission') {
          stageAction(arena.stageOption(ray));
          ppGun.requireRelease();
        } else if (ray && !weaponChanged) {
          if (firingDown) fire(ray);
          if (input.held) heldAim = ray;
        }
        const tracked = input.pose ? '跟踪中' : '未取得';
        const trigger = input.waitingForRelease ? '等待松开' : !input.actionsAvailable ? '未就绪'
          : input.digitalDowns !== undefined && input.presses === 0 ? '绑定有效，待实扣' : '已就绪';
        if (input.waitingForRelease) hint = PPGUN_PROMPTS.release.join(' · ');
        const axis = input.steamAxis ? ' · HTC ' + input.physicalAxis +
          (input.calibrated ? ' = SteamVR ' : ' ↔ 待确认 ') + input.steamAxis : '';
        const status = '位姿 ' + tracked + ' · 扳机 ' + trigger + ' · 扣动 ' + (input.presses ?? '—') + axis;
        const triggerDetail = input.digitalDowns === undefined ? '' : ' · 数字按下 ' + input.digitalDowns +
          ' · 最大行程 ' + (input.analogPeak === null ? '无数据' : Math.round(input.analogPeak * 100) + '%');
        const backupHint = backupReady ? ' · F 键备用已启用' : '';
        const report = status + ' · 发射 ' + game.state.shots + triggerDetail + backupHint +
          (hint ? ' · ' + hint : '');
        if (ppGunStatus.textContent !== report) ppGunStatus.textContent = report;
        ppGunStatus.hidden = false;
      } else if (ppGun) {
        arena.showPPGun(null);
        xrView.prompt = PPGUN_PROMPTS.focus;
        const report = PPGUN_PROMPTS.focus.join(' · ');
        if (ppGunStatus.textContent !== report) ppGunStatus.textContent = report;
        ppGunStatus.hidden = false;
        gripArmed = false;
      } else {
        for (const source of session.inputSources) {
          const pose = sourcePose(frame, source);
          if (!pose) continue;
          const ray = arena.controllerAim(pose);
          rays.push(game.state.phase === 'wave' && game.state.weaponMode === 'grenade' ? arena.grenadeRay(ray, false) : ray);
          if (source === controllerHeld) heldAim = ray;
        }
      }
      arena.updateCommandBoard(game.state, paused ? null : viewerPose, rays[0] ?? null, deploymentNotice);
      arena.updatePointers(rays);
      updateFrame(time, { paused, heldAim, xrView });
      drawStereo(viewerPose.views);
    }

    runBaseLayerFrames(session, gl, space, { ...monitor, draw, confirmation: '已绘制 VR 首帧。' });
  } catch (error) {
    if (xrSession === session) monitor.fail(error);
  }
}

try {
  arena = createArena(canvas);
  if (usePPGun) {
    ppGun = createPPGunInput();
    movementPanel.hidden = false;
    movement = createPPGunMovement(movementPanel, ppGun.readSideInputs);
    window.addEventListener('pagehide', (event) => { if (!event.persisted) ppGun.close(); });
  }
  new ResizeObserver(() => { if (!xrSession) arena.resize(); }).observe(canvas);
  arena.resize();
  connectDesktop();
  connectXR();
  updateHud();
  arena.renderer.setAnimationLoop(desktopFrame);
} catch (error) {
  console.error(error);
  startButton.disabled = true;
  $('sound').disabled = true;
  $('connection').textContent = '图形初始化失败';
  showError('战场无法加载。请在支持 WebGL 2 的浏览器中打开。');
}
