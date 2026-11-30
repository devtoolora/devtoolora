import type { FlowFieldCommand, FlowFieldEvent } from './protocol';
import { createFlowField } from './renderer';
import { createWorkerHost } from './workerHost';

// worker rAF can stall (seen in Safari), so a timeout keeps prewarm and the loop moving
const FRAME_FALLBACK_MS = 100;

const worker = self as DedicatedWorkerGlobalScope;
const hasAnimationFrame = typeof worker.requestAnimationFrame === 'function';
const fallbacks = new Map<number, number>();

function requestFrame(callback: (now: number) => void): number {
  if (!hasAnimationFrame) {
    return worker.setTimeout(() => callback(performance.now()), 16);
  }

  const id = worker.requestAnimationFrame((now) => {
    worker.clearTimeout(fallbacks.get(id));
    fallbacks.delete(id);
    callback(now);
  });

  fallbacks.set(
    id,
    worker.setTimeout(() => {
      worker.cancelAnimationFrame(id);
      fallbacks.delete(id);
      callback(performance.now());
    }, FRAME_FALLBACK_MS),
  );

  return id;
}

function cancelFrame(id: number): void {
  if (!hasAnimationFrame) {
    worker.clearTimeout(id);

    return;
  }

  worker.cancelAnimationFrame(id);
  worker.clearTimeout(fallbacks.get(id));
  fallbacks.delete(id);
}

const host = createWorkerHost({
  cancelFrame,
  createField: createFlowField,
  post: (event: FlowFieldEvent) => worker.postMessage(event),
  requestFrame,
});

worker.addEventListener('message', (event: MessageEvent<FlowFieldCommand>) => {
  host.handle(event.data);
});
