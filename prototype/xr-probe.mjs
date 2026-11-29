export async function prepareBaseLayer(session, gl, spaceType, depth, { stage, isActive }) {
  stage('正在让 WebGL 与头显兼容');
  await gl.makeXRCompatible();
  if (!isActive()) return null;
  const layer = new XRWebGLLayer(session, gl, { antialias: false, alpha: false, depth, framebufferScaleFactor: 0.65 });
  session.updateRenderState({ baseLayer: layer });
  stage('基础画面图层 XRWebGLLayer 已建立，正在请求 ' + spaceType + ' 参考空间');
  const space = await session.requestReferenceSpace(spaceType);
  if (!isActive()) return null;
  stage('参考空间已就绪，等待头显首帧');
  return { layer, space };
}

export function runBaseLayerFrames(session, gl, space, { stage, isActive, fail, draw, confirmation }) {
  let sawFrame = false;
  let drewFrame = false;

  function renderFrame(time, frame) {
    if (!isActive()) return;
    try {
      if (!sawFrame) {
        sawFrame = true;
        stage('已收到第一帧回调，等待可用的头显视图');
      }
      const pose = frame.getViewerPose(space);
      if (gl.isContextLost()) throw new Error('WebGL 上下文丢失。');
      draw(time, frame, pose);
      if (pose?.views.length && !drewFrame) {
        const code = gl.getError();
        if (code !== gl.NO_ERROR) throw new Error('绘制首帧时发生 WebGL 错误 ' + code + '。');
        drewFrame = true;
        stage(confirmation, true);
      }
      session.requestAnimationFrame(renderFrame);
    } catch (error) {
      fail(error);
    }
  }

  session.requestAnimationFrame(renderFrame);
}

export async function startDisplayProbe(session, monitor) {
  const canvas = document.createElement('canvas');
  const options = { alpha: false, antialias: false, depth: false, stencil: false };
  const gl = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);
  if (!gl) throw new Error('无法创建 WebGL 上下文。');
  const config = await prepareBaseLayer(session, gl, 'local', false, monitor);
  if (!config) return;
  const { layer, space } = config;

  function draw(time, _frame, pose) {
    if (!pose?.views.length) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
    gl.enable(gl.SCISSOR_TEST);
    const brightness = 0.045 * Math.sin(time / 550);
    for (const view of pose.views) {
      const { x, y, width, height } = layer.getViewport(view);
      gl.scissor(x, y, width, height);
      gl.clearColor(0.025, 0.39 + brightness, 0.39, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const centerX = x + Math.floor(width / 2);
      const centerY = y + Math.floor(height / 2);
      const length = Math.max(8, Math.floor(Math.min(width, height) * 0.055));
      const stroke = Math.max(2, Math.floor(length / 8));
      gl.clearColor(1, 1, 1, 1);
      gl.scissor(centerX - length, centerY - stroke, length * 2, stroke * 2);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.scissor(centerX - stroke, centerY - length, stroke * 2, length * 2);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  runBaseLayerFrames(session, gl, space, {
    ...monitor, draw, confirmation: '已绘制首帧。请确认头显内是否看见青色背景和白色十字。',
  });
}
