// Background tabs must continue hosting phone commands and OBS updates.
// Each consumer still prevents overlapping requests and validates real timestamps.
export function reliablePulse(callback: () => void, milliseconds: number, label: string): () => void {
  let worker: Worker | null = null, workerUrl = '', fallback: number | null = null;
  const startFallback = () => { if (fallback === null) fallback = window.setInterval(callback, milliseconds); };
  try {
    workerUrl = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${milliseconds});`], { type: 'text/javascript' }));
    worker = new Worker(workerUrl);
    worker.onmessage = callback;
    worker.onerror = error => {
      console.error(`TIMEFLOW ${label} background pulse failed; using browser interval:`, error.message);
      worker?.terminate(); worker = null; startFallback();
    };
  } catch (error) { console.error(`TIMEFLOW ${label} worker could not start; using browser interval:`, error); startFallback(); }
  return () => { worker?.terminate(); if (workerUrl) URL.revokeObjectURL(workerUrl); if (fallback !== null) window.clearInterval(fallback); };
}
