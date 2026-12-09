export interface SupportCheck {
  ok: boolean;
  message?: string;
}

/** Single-thread FFmpeg WASM needs WebAssembly, but not cross-origin isolation. */
export function checkBrowserSupport(): SupportCheck {
  if (typeof WebAssembly === 'undefined') {
    return {
      ok: false,
      message:
        'This browser does not support WebAssembly, which Shrinkoo needs to compress video on your device. Try a recent Chrome, Edge, Firefox or Safari.',
    };
  }
  return { ok: true };
}
