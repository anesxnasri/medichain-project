// execution-governor.js
// Enforces centralized control over flaky, recursive, or high-frequency async executions.

const states = new Map();

/**
 * Runs a function exactly once for a given key.
 * If there is an active execution promise, returns it.
 * If it has resolved successfully, returns the cached result.
 * Supports concurrent call deduplication and persistent result caching.
 */
export function runOnce(key, fn) {
    if (!states.has(key)) {
        states.set(key, {
            promise: null,
            completed: false,
            result: null,
            error: null
        });
    }
    const state = states.get(key);
    if (state.completed) {
        if (state.error) {
            throw state.error;
        }
        return state.result;
    }
    if (state.promise) {
        return state.promise;
    }
    state.promise = (async () => {
        try {
            const res = await fn();
            state.result = res;
            state.completed = true;
            return res;
        } catch (err) {
            state.error = err;
            state.completed = true;
            throw err;
        } finally {
            state.promise = null;
        }
    })();
    return state.promise;
}

/**
 * Throttles function execution to at most once every `ms` milliseconds.
 * If called within the window, returns the active/cached promise or standard resolved value.
 */
export function throttle(key, ms, fn) {
    if (!states.has(key)) {
        states.set(key, {
            promise: null,
            lastTime: 0,
            result: null
        });
    }
    const state = states.get(key);
    const now = Date.now();

    if (state.promise) {
        return state.promise;
    }

    if (now - state.lastTime < ms) {
        return Promise.resolve(state.result);
    }

    state.lastTime = now;
    state.promise = (async () => {
        try {
            const res = await fn();
            state.result = res;
            return res;
        } finally {
            state.promise = null;
        }
    })();

    return state.promise;
}

/**
 * Returns whether a task for a given key can be executed under the designated `ms` throttle limit.
 */
export function canExecute(key, ms) {
    const state = states.get(key);
    if (!state) return true;
    const lastTime = state.lastTime || 0;
    return Date.now() - lastTime >= ms;
}
