export function clampInteger(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return min;
  }

  return Math.min(max, Math.max(min, Math.round(number)));
}

export function sortedRange(a, b) {
  return a <= b ? [a, b] : [b, a];
}

export function signWithFallback(value, fallback = 1) {
  if (value === 0) {
    return fallback;
  }

  return Math.sign(value);
}
