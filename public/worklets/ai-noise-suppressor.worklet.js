/**
 * FaceFX Studio - Real-Time STFT Wiener / MMSE-STSA Spectral Noise Suppressor AudioWorklet
 * Separates stationary & non-stationary background noise (fan, AC, hiss, hum, typing)
 * from human speech while preserving natural vocal formants.
 */
class AINoiseSuppressorProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.fftSize = 512;
    this.hopSize = 256;
    this.bins = this.fftSize / 2 + 1;

    this.enabled = true;
    this.strength = 0.75;
    this.bgSuppression = true;
    this.windReduction = true;

    this.inBuf = new Float32Array(this.fftSize);
    this.outBuf = new Float32Array(this.fftSize);
    this.inWritePos = this.hopSize;
    this.outReadPos = 0;

    this.window = new Float32Array(this.fftSize);
    for (let i = 0; i < this.fftSize; i++) {
      this.window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (this.fftSize - 1)));
    }

    this.noisePSD = new Float32Array(this.bins);
    this.prevGain = new Float32Array(this.bins).fill(1);
    this.prevPostSNR = new Float32Array(this.bins).fill(1);
    this.frameCount = 0;

    this.re = new Float32Array(this.fftSize);
    this.im = new Float32Array(this.fftSize);

    // Precompute bit-reversal & twiddle tables for 512-point radix-2 FFT
    this.bitRev = new Uint16Array(this.fftSize);
    const bits = 9;
    for (let i = 0; i < this.fftSize; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) {
        if ((i >> b) & 1) r |= 1 << (bits - 1 - b);
      }
      this.bitRev[i] = r;
    }

    this.port.onmessage = (e) => {
      const data = e.data || {};
      if (typeof data.enabled === 'boolean') this.enabled = data.enabled;
      if (typeof data.strength === 'number') this.strength = Math.max(0, Math.min(1, data.strength));
      if (typeof data.bgSuppression === 'boolean') this.bgSuppression = data.bgSuppression;
      if (typeof data.windReduction === 'boolean') this.windReduction = data.windReduction;
    };
  }

  fft(re, im, inverse) {
    const N = this.fftSize;
    for (let i = 0; i < N; i++) {
      const j = this.bitRev[i];
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    const dir = inverse ? 1 : -1;
    for (let len = 2; len <= N; len <<= 1) {
      const half = len >> 1;
      const ang = (dir * 2 * Math.PI) / len;
      const wStepRe = Math.cos(ang);
      const wStepIm = Math.sin(ang);
      for (let i = 0; i < N; i += len) {
        let wRe = 1;
        let wIm = 0;
        for (let k = 0; k < half; k++) {
          const idx1 = i + k;
          const idx2 = idx1 + half;
          const tRe = wRe * re[idx2] - wIm * im[idx2];
          const tIm = wRe * im[idx2] + wIm * re[idx2];
          re[idx2] = re[idx1] - tRe;
          im[idx2] = im[idx1] - tIm;
          re[idx1] += tRe;
          im[idx1] += tIm;
          const nextRe = wRe * wStepRe - wIm * wStepIm;
          wIm = wRe * wStepIm + wIm * wStepRe;
          wRe = nextRe;
        }
      }
    }
    if (inverse) {
      const invN = 1 / N;
      for (let i = 0; i < N; i++) {
        re[i] *= invN;
        im[i] *= invN;
      }
    }
  }

  processFrame() {
    const N = this.fftSize;
    for (let i = 0; i < N; i++) {
      this.re[i] = this.inBuf[i] * this.window[i];
      this.im[i] = 0;
    }

    this.fft(this.re, this.im, false);

    this.frameCount++;
    const bins = this.bins;

    // Estimate total energy to distinguish silence/noise frames from active speech
    let totalEnergy = 0;
    for (let k = 1; k < bins; k++) {
      totalEnergy += this.re[k] * this.re[k] + this.im[k] * this.im[k];
    }

    let noiseEnergy = 0;
    for (let k = 1; k < bins; k++) {
      noiseEnergy += this.noisePSD[k];
    }

    const isLikelyNoiseOnly = this.frameCount <= 12 || totalEnergy < noiseEnergy * 2.1;
    const minFloor = 0.04 + (1 - this.strength) * 0.45;
    const oversub = 1.0 + this.strength * 2.2;

    for (let k = 0; k < bins; k++) {
      const magSq = this.re[k] * this.re[k] + this.im[k] * this.im[k];

      if (this.frameCount <= 6) {
        this.noisePSD[k] = this.noisePSD[k] === 0 ? magSq : 0.8 * this.noisePSD[k] + 0.2 * magSq;
      } else if (isLikelyNoiseOnly) {
        this.noisePSD[k] = 0.92 * this.noisePSD[k] + 0.08 * magSq;
      } else if (magSq < this.noisePSD[k]) {
        // Track downwards fast so noise floor never overestimates
        this.noisePSD[k] = 0.85 * this.noisePSD[k] + 0.15 * magSq;
      }

      if (!this.enabled || !this.bgSuppression) continue;

      const psd = Math.max(1e-10, this.noisePSD[k] * oversub);
      const postSNR = Math.min(40, magSq / psd);
      const priorSNR = 0.92 * (this.prevGain[k] * this.prevGain[k] * this.prevPostSNR[k]) + 0.08 * Math.max(0, postSNR - 1);

      let gain = priorSNR / (1 + priorSNR);
      // Preserve fundamental speech formants (100Hz - 4.5kHz) slightly gentler, attenuate extreme sub-80Hz wind
      if (this.windReduction && k <= 1) {
        gain *= 0.25;
      }
      gain = Math.max(minFloor, Math.min(1, gain));
      // Smooth temporal gain transitions to prevent robotic artifacts
      gain = 0.65 * this.prevGain[k] + 0.35 * gain;

      this.prevGain[k] = gain;
      this.prevPostSNR[k] = postSNR;

      this.re[k] *= gain;
      this.im[k] *= gain;
      if (k > 0 && k < bins - 1) {
        this.re[N - k] *= gain;
        this.im[N - k] *= gain;
      }
    }

    this.fft(this.re, this.im, true);

    for (let i = 0; i < N; i++) {
      this.outBuf[i] += this.re[i] * this.window[i] * 0.6667;
    }
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0]?.[0];
    if (!output) return true;

    if (!input) {
      output.fill(0);
      return true;
    }

    if (!this.enabled) {
      output.set(input);
      return true;
    }

    for (let i = 0; i < input.length; i++) {
      this.inBuf[this.inWritePos] = input[i];
      output[i] = this.outBuf[this.outReadPos];
      this.outBuf[this.outReadPos] = 0;

      this.inWritePos++;
      this.outReadPos++;

      if (this.inWritePos >= this.fftSize) {
        this.processFrame();
        // Shift input buffer by hopSize
        this.inBuf.copyWithin(0, this.hopSize);
        this.inWritePos = this.hopSize;
        this.outReadPos = 0;
      }
    }
    return true;
  }
}

registerProcessor('ai-noise-suppressor', AINoiseSuppressorProcessor);
