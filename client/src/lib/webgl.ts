// Feature-detect WebGL once per page load.
//
// three.js throws "Error creating WebGL context." from its constructor when the
// browser cannot hand it a context — hardware acceleration disabled, a
// blocklisted driver, a headless/VM environment, or the per-page live-context
// limit already exhausted. That throw happens during render, so the only way to
// avoid it is to never mount the renderer in the first place.

let cached: boolean | null = null;

export function isWebGLAvailable(): boolean {
  if (cached !== null) return cached;
  if (typeof document === 'undefined') {
    cached = false;
    return cached;
  }

  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ??
      canvas.getContext('webgl')) as WebGLRenderingContext | null;
    cached = gl !== null;

    // Browsers cap live contexts (commonly 16). Release the probe's context
    // immediately, or this check itself consumes one of them.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    cached = false;
  }

  return cached;
}
