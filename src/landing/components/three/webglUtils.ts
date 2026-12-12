import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * Generates a subtle procedural horizontal brushed-metal bump texture
 * so the monolith collar bezel catches fine specular highlights without external assets.
 */
export function createBrushedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);

    for (let y = 0; y < 256; y += 1) {
      const lum = 112 + ((y * 37) % 34);
      ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctx.fillRect(0, y, 256, 1);
    }

    for (let i = 0; i < 180; i += 1) {
      const y = (i * 19) % 256;
      const alpha = 0.08 + ((i * 7) % 10) * 0.015;
      ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      ctx.fillRect(0, y, 256, 1);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 1);
  texture.anisotropy = Math.min(maxAnisotropy || 1, 8);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a pre-feathered soft radial emerald glow disc texture for the monolith floor reflection.
 */
export function createRadialGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 124);
    grad.addColorStop(0, 'rgba(52, 211, 153, 0.58)');
    grad.addColorStop(0.35, 'rgba(16, 185, 129, 0.24)');
    grad.addColorStop(0.7, 'rgba(13, 148, 136, 0.06)');
    grad.addColorStop(1, 'rgba(7, 9, 9, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a studio PBR IBL environment texture via RoomEnvironment + PMREMGenerator
 * and immediately disposes temporary generator objects to prevent GPU leaks.
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const roomEnv = new RoomEnvironment();
  const renderTarget = pmrem.fromScene(roomEnv, 0.04);
  roomEnv.dispose();
  pmrem.dispose();
  return renderTarget.texture;
}

/**
 * Detects CPU software WebGL rasterizers (SwiftShader, llvmpipe, softpipe) so the
 * crystal shader gracefully avoids expensive transmission passes and uses fence-paced draws.
 */
export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

/**
 * Paces software-GL animation frames via WebGL2 fenceSync polling (80ms target cadence)
 * so headless or software-rasterized browsers stay responsive without stalling the main thread.
 */
export function scheduleAfterDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  setId: (id: number) => void
): void {
  const gl = renderer.getContext();
  const isWebGL2 =
    typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;

  if (!isWebGL2) {
    setId(window.setTimeout(cb, 80));
    return;
  }

  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) {
    setId(window.setTimeout(cb, 80));
    return;
  }
  gl.flush();

  const poll = () => {
    const status = gl.clientWaitSync(sync, 0, 0);
    if (status === gl.WAIT_FAILED || status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
      gl.deleteSync(sync);
      setId(window.setTimeout(cb, 64));
      return;
    }
    setId(window.setTimeout(poll, 16));
  };

  setId(window.setTimeout(poll, 16));
}
