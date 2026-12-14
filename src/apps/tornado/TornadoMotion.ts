export function radiusAfterSettingChange(radius: number, previous: number, next: number): number {
  const sign = radius < 0 ? -1 : 1;
  return sign * Math.max(0, Math.min(next, Math.abs(radius) + next - previous));
}

export function dragTowardCenter(radius: number, speed: number, dt: number): number {
  return Math.sign(radius) * Math.max(0, Math.abs(radius) - Math.max(0.1, speed) * dt);
}

export function dragFinished(radius: number, elapsed: number, minimumDuration: number): boolean {
  return radius === 0 && elapsed >= minimumDuration;
}
