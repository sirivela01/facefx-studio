/**
 * One Euro Filter (Casiez, Roussel & Vogel, CHI 2012).
 * Adapts low-pass cutoff dynamically to velocity: eliminates micro-jitter at rest
 * while tracking fast head movements and expressions with near-zero lag.
 */
class LowPassFilter {
  private y = 0;
  private s = 0;
  private initialized = false;

  filterWithAlpha(value: number, alpha: number): number {
    if (!this.initialized) {
      this.s = value;
      this.initialized = true;
    } else {
      this.s = alpha * value + (1 - alpha) * this.s;
    }
    this.y = value;
    return this.s;
  }

  hasLast(): boolean {
    return this.initialized;
  }

  lastRaw(): number {
    return this.y;
  }

  lastFiltered(): number {
    return this.s;
  }

  reset() {
    this.y = 0;
    this.s = 0;
    this.initialized = false;
  }
}

export class OneEuroFilter {
  private readonly xFilter = new LowPassFilter();
  private readonly dxFilter = new LowPassFilter();
  private lastTimestampSec: number | null = null;

  constructor(
    private minCutoff = 1.6,
    private beta = 0.08,
    private dCutoff = 1.0
  ) {}

  private static alpha(cutoff: number, dtSec: number): number {
    const tau = 1.0 / (2 * Math.PI * Math.max(0.001, cutoff));
    return 1.0 / (1.0 + tau / Math.max(0.001, dtSec));
  }

  filter(value: number, timestampMs: number): number {
    const tSec = timestampMs * 0.001;
    if (this.lastTimestampSec === null || !this.xFilter.hasLast()) {
      this.lastTimestampSec = tSec;
      this.dxFilter.filterWithAlpha(0, 1.0);
      return this.xFilter.filterWithAlpha(value, 1.0);
    }

    const rawDt = tSec - this.lastTimestampSec;
    this.lastTimestampSec = tSec;
    if (rawDt <= 0.0005) {
      return this.xFilter.lastFiltered();
    }
    // Clamp large gaps (e.g. tab switch) so velocity derivative doesn't spike
    const dt = Math.min(0.1, rawDt);

    const dx = (value - this.xFilter.lastRaw()) / dt;
    const edx = this.dxFilter.filterWithAlpha(dx, OneEuroFilter.alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xFilter.filterWithAlpha(value, OneEuroFilter.alpha(cutoff, dt));
  }

  reset() {
    this.lastTimestampSec = null;
    this.xFilter.reset();
    this.dxFilter.reset();
  }
}
