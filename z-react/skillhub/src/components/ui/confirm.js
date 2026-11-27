let confirmHandler = null;

export function registerConfirmHandler(handler) {
  confirmHandler = handler;
  return () => {
    if (confirmHandler === handler) confirmHandler = null;
  };
}

export function confirmDialog(options) {
  const normalized =
    typeof options === "string" ? { message: options } : { ...options };
  if (confirmHandler) {
    return confirmHandler(normalized);
  }
  return Promise.resolve(false);
}
