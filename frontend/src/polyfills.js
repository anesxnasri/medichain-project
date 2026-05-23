import { Buffer } from 'buffer';
import process from 'process/browser';

const safeNextTick = (callback, ...args) => {
  if (typeof queueMicrotask === 'function') {
    queueMicrotask(() => callback(...args));
    return;
  }
  Promise.resolve().then(() => callback(...args));
};

// Ensure global is defined
if (typeof globalThis !== 'undefined') {
  globalThis.global = globalThis;
}
if (typeof window !== 'undefined') {
  window.global = window;
}

// Ensure Buffer is available globally
if (typeof globalThis !== 'undefined' && !globalThis.Buffer) {
  globalThis.Buffer = Buffer;
}

// Ensure process is available globally with nextTick support
if (typeof globalThis !== 'undefined') {
  // Merge with existing process if any, to avoid clobbering
  const existingProcess = globalThis.process || {};
  globalThis.process = { ...existingProcess, ...process };

  // Guarantee process.nextTick exists (critical for Web3Auth / elliptic)
  if (typeof globalThis.process.nextTick !== 'function') {
    globalThis.process.nextTick = safeNextTick;
  }

  // Ensure process.env exists
  if (!globalThis.process.env) {
    globalThis.process.env = {};
  }
}

// Ensure the module-scoped process also has nextTick
if (typeof process.nextTick !== 'function') {
  process.nextTick = safeNextTick;
}

// Export for module usage
export { Buffer, process };

// Apply the dynamic safe wrappers for Web3Auth and Torus libraries
import './utils/web3auth-safe';
