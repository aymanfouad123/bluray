/** Wrap an integer or floating index into [0, n). */
export function wrapIndex(i: number, n: number): number {
  if (n <= 0) return 0;
  return ((i % n) + n) % n;
}

/** The slide showing at a position. Without looping, a drag past an end still means the end slide. */
export function indexAt(pos: number, n: number, loop: boolean): number {
  if (n <= 0) return 0;
  const i = Math.round(pos);
  return loop ? wrapIndex(i, n) : Math.min(Math.max(i, 0), n - 1);
}

/** Past either end the line still follows a drag, at a third of the speed. */
export function rubber(pos: number, n: number): number {
  if (pos < 0) return pos / 3;
  if (pos > n - 1) return n - 1 + (pos - (n - 1)) / 3;
  return pos;
}

/** Where a released drag comes to rest: about a fifth of a second of the flick, at most three slides on. */
export function releaseTarget(pos: number, velocity: number, n: number, loop: boolean): number {
  const here = Math.round(pos);
  let t = Math.round(pos + velocity * 0.2);
  t = Math.min(Math.max(t, here - 3), here + 3);
  return loop ? t : Math.min(Math.max(t, 0), n - 1);
}

/** Smooth ease-out curve for opening a case out of the spine row. */
export function easeOutCase(t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  return 1 - Math.pow(1 - clamped, 2.4);
}
