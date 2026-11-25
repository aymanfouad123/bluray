/** Exact critically damped spring integration; stable across frame rates. */
export function spring(position: number, velocity: number, target: number, dt: number, omega = 14) {
  const offset = position - target;
  const decay = Math.exp(-omega * dt);
  const c = velocity + omega * offset;
  return [target + (offset + c * dt) * decay, (velocity - omega * c * dt) * decay] as const;
}
