import * as THREE from './vendor/three.module.min.js';

export function createStereoDraw(renderer, scene, layer, origin) {
  const camera = new THREE.PerspectiveCamera();
  camera.matrixAutoUpdate = false;
  // The session owns the framebuffer. This target supplies the viewport and scissor.
  const target = new THREE.WebGLRenderTarget(layer.framebufferWidth, layer.framebufferHeight);
  target.isXRRenderTarget = true;
  target.texture.colorSpace = renderer.outputColorSpace;
  target.scissorTest = true;

  return function drawViews(views) {
    origin?.updateWorldMatrix(true, false);
    renderer.setRenderTargetFramebuffer(target, layer.framebuffer);
    try {
      for (const view of views) {
        const { x, y, width, height } = layer.getViewport(view);
        target.viewport.set(x, y, width, height);
        target.scissor.copy(target.viewport);
        renderer.setRenderTarget(target);
        camera.matrix.fromArray(view.transform.matrix);
        if (origin) camera.matrix.premultiply(origin.matrixWorld);
        camera.matrixWorldNeedsUpdate = true;
        camera.projectionMatrix.fromArray(view.projectionMatrix);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        renderer.render(scene, camera);
      }
    } finally {
      renderer.setRenderTarget(null);
    }
  };
}
