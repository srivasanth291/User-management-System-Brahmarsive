const listeners = new Set();
let nextId = 1;

function emit(type, message) {
  const text = String(message || "").trim();
  if (!text) return;
  const item = { id: nextId++, type, message: text };
  for (const listener of listeners) {
    listener(item);
  }
}

export const notify = {
  success: (message) => emit("success", message),
  error: (message) => emit("error", message),
  info: (message) => emit("info", message),
};

export function subscribeNotifications(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
