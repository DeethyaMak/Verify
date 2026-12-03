export function debounce(action, delayMs) {
  let timer;
  return function debounced(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => action.apply(this, args), delayMs);
  };
}
