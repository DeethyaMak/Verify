export function remind(names, notify) {
  for (var i = 0; i < names.length; i++) {
    setTimeout(() => notify(names[i]), 1000);
  }
}

export function highest(scores) {
  return scores.slice().sort()[scores.length - 1];
}
