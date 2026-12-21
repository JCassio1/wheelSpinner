export const POINTER_FREQUENCY_HZ = 7;
export const POINTER_DAMPING = 0.32;
export const POINTER_MAX_DEFLECTION = 0.45;
export const POINTER_KICK_SPEED = 40;
export const POINTER_REST_EPSILON = 0.002;

export function getKickStrength(wheelSpeed: number): number {
  if (!(wheelSpeed > 0)) return 0;
  return Math.min(1, 0.25 + wheelSpeed / 20);
}

export class PointerSpring {
  angle = 0;
  velocity = 0;

  kick(strength: number): void {
    const s = Math.min(1, Math.max(0, strength));
    if (s === 0) return;
    this.velocity = Math.max(this.velocity, 0) + s * POINTER_KICK_SPEED;
  }

  step(dtMs: number): void {
    const omega = 2 * Math.PI * POINTER_FREQUENCY_HZ;
    let remaining = Math.min(100, Math.max(0, dtMs)) / 1000;
    while (remaining > 0) {
      const dt = Math.min(remaining, 1 / 240);
      remaining -= dt;
      const accel = -omega * omega * this.angle - 2 * POINTER_DAMPING * omega * this.velocity;
      this.velocity += accel * dt;
      this.angle += this.velocity * dt;
      if (this.angle > POINTER_MAX_DEFLECTION) {
        this.angle = POINTER_MAX_DEFLECTION;
        this.velocity = Math.min(0, this.velocity);
      }
    }
  }

  get isAtRest(): boolean {
    return Math.abs(this.angle) < POINTER_REST_EPSILON && Math.abs(this.velocity) < POINTER_REST_EPSILON * 20;
  }

  reset(): void {
    this.angle = 0;
    this.velocity = 0;
  }
}
