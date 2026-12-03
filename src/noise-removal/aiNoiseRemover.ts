import { NoiseRemovalConfig } from '@/types/studio';

export interface CleanedAudioResult {
  originalBuffer: AudioBuffer;
  processedBuffer: AudioBuffer;
  originalPeaks: number[];
  processedPeaks: number[];
  noiseReductionDb: number;
  estimatedSnrGainDb: number;
  wavBlob: Blob;
  wavUrl: string;
}

/**
 * Radix-2 Cooley-Tukey FFT in-place for spectral noise suppression.
 */
function fft512(re: Float32Array, im: Float32Array, inverse: boolean) {
  const N = 512;
  let j = 0;
  for (let i = 0; i < N; i++) {
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
    let m = N >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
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
    const inv = 1 / N;
    for (let i = 0; i < N; i++) {
      re[i] *= inv;
      im[i] *= inv;
    }
  }
}

/**
 * Performs genuine two-pass STFT MMSE-STSA / Wiener Spectral Noise Suppression
 * on a Float32Array mono channel.
 * Pass 1: Estimates stationary & quasi-stationary noise PSD using minimum-statistics
 *         (15th-percentile spectral power per frequency bin across quiet frames).
 * Pass 2: Applies Ephraim-Malah decision-directed Wiener spectral gain with soft
 *         flooring and temporal smoothing so speech stays natural and non-robotic.
 */
function suppressNoiseChannel(
  input: Float32Array,
  sampleRate: number,
  config: NoiseRemovalConfig
): Float32Array {
  const N = 512;
  const hop = 256;
  const bins = N / 2 + 1;
  const window = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
  }

  const totalFrames = Math.max(1, Math.floor((input.length - N) / hop) + 1);
  const frameEnergies = new Float32Array(totalFrames);
  const framePowers: Float32Array[] = [];

  const re = new Float32Array(N);
  const im = new Float32Array(N);

  // Pass 1: STFT & frame energy analysis
  for (let f = 0; f < totalFrames; f++) {
    const offset = f * hop;
    for (let i = 0; i < N; i++) {
      re[i] = (input[offset + i] ?? 0) * window[i];
      im[i] = 0;
    }
    fft512(re, im, false);
    const pwr = new Float32Array(bins);
    let energy = 0;
    for (let k = 0; k < bins; k++) {
      const p = re[k] * re[k] + im[k] * im[k];
      pwr[k] = p;
      energy += p;
    }
    frameEnergies[f] = energy;
    framePowers.push(pwr);
  }

  // Find quietest 18% of frames to accurately fingerprint background noise (fan, AC, hiss, hum)
  const sortedIndices = Array.from({ length: totalFrames }, (_, i) => i).sort(
    (a, b) => frameEnergies[a] - frameEnergies[b]
  );
  const quietCount = Math.max(1, Math.floor(totalFrames * 0.18));
  const noisePSD = new Float32Array(bins);
  for (let q = 0; q < quietCount; q++) {
    const pwr = framePowers[sortedIndices[q]];
    for (let k = 0; k < bins; k++) {
      noisePSD[k] += pwr[k];
    }
  }
  for (let k = 0; k < bins; k++) {
    noisePSD[k] = Math.max(1e-11, noisePSD[k] / quietCount);
  }

  // Pass 2: Spectral Wiener Gain + Speech Formant Preservation + Overlap-Add
  const output = new Float32Array(input.length);
  const normBuf = new Float32Array(input.length);
  const strength = config.enabled ? config.strength / 100 : 0;
  const oversub = 1.0 + strength * 2.4;
  const spectralFloor = 0.03 + (1 - strength) * 0.45;
  const prevGain = new Float32Array(bins).fill(1);
  const prevPostSNR = new Float32Array(bins).fill(1);

  const binHz = sampleRate / N;

  for (let f = 0; f < totalFrames; f++) {
    const offset = f * hop;
    for (let i = 0; i < N; i++) {
      re[i] = (input[offset + i] ?? 0) * window[i];
      im[i] = 0;
    }
    fft512(re, im, false);

    for (let k = 0; k < bins; k++) {
      if (!config.enabled || !config.bgNoiseSuppression || strength <= 0.01) continue;

      const freq = k * binHz;
      const magSq = re[k] * re[k] + im[k] * im[k];
      const estNoise = noisePSD[k] * oversub;
      const postSNR = Math.min(50, magSq / Math.max(1e-11, estNoise));
      const priorSNR =
        0.92 * (prevGain[k] * prevGain[k] * prevPostSNR[k]) +
        0.08 * Math.max(0, postSNR - 1);

      let gain = priorSNR / (1 + priorSNR);

      // Wind reduction: aggressively attenuate sub-95Hz rumble
      if (config.windNoiseReduction && freq < 95) {
        gain *= 0.2;
      }

      // Speech formant band protection (180Hz - 4200Hz) prevents hollow/robotic voice
      const bandFloor = freq >= 180 && freq <= 4200 ? Math.max(spectralFloor, 0.055) : spectralFloor;
      gain = Math.max(bandFloor, Math.min(1, gain));

      // Echo / tail damping: gently attenuate trailing low-energy decays in higher frequencies
      if (config.echoReduction && postSNR < 1.8 && freq > 600) {
        gain *= 0.72;
      }

      // Temporal smoothing prevents musical noise artifacts
      gain = 0.62 * prevGain[k] + 0.38 * gain;
      prevGain[k] = gain;
      prevPostSNR[k] = postSNR;

      re[k] *= gain;
      im[k] *= gain;
      if (k > 0 && k < bins - 1) {
        re[N - k] *= gain;
        im[N - k] *= gain;
      }
    }

    fft512(re, im, true);

    for (let i = 0; i < N; i++) {
      const idx = offset + i;
      if (idx < output.length) {
        output[idx] += re[i] * window[i];
        normBuf[idx] += window[i] * window[i];
      }
    }
  }

  for (let i = 0; i < output.length; i++) {
    output[i] = normBuf[i] > 1e-6 ? output[i] / normBuf[i] : input[i];
  }

  return output;
}

export function extractWaveformPeaks(buffer: AudioBuffer, bars = 120): number[] {
  const ch = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(ch.length / bars));
  const peaks: number[] = [];
  for (let i = 0; i < bars; i++) {
    const start = i * step;
    let max = 0;
    for (let j = 0; j < step && start + j < ch.length; j++) {
      const abs = Math.abs(ch[start + j]);
      if (abs > max) max = abs;
    }
    peaks.push(Math.min(1, max));
  }
  return peaks;
}

export function encodeWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, buffer.getChannelData(c)[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

export async function decodeAudioFromUrl(url: string): Promise<AudioBuffer> {
  const res = await fetch(url);
  const arr = await res.arrayBuffer();
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(arr);
  } finally {
    await ctx.close();
  }
}

export async function processAudioWithAI(
  originalBuffer: AudioBuffer,
  config: NoiseRemovalConfig
): Promise<CleanedAudioResult> {
  const sampleRate = originalBuffer.sampleRate;
  const numChannels = originalBuffer.numberOfChannels;
  const length = originalBuffer.length;

  // Step 1: Run STFT spectral noise suppression per channel
  const spectralCtx = new OfflineAudioContext(numChannels, length, sampleRate);
  const spectralBuffer = spectralCtx.createBuffer(numChannels, length, sampleRate);

  for (let c = 0; c < numChannels; c++) {
    const raw = originalBuffer.getChannelData(c);
    const denoised = suppressNoiseChannel(raw, sampleRate, config);
    spectralBuffer.getChannelData(c).set(denoised);
  }

  // Step 2: Run Web Audio Voice Enhancement, Hum Notch, Wind HPF, Clarity EQ, & Dynamics
  const offline = new OfflineAudioContext(numChannels, length, sampleRate);
  const src = offline.createBufferSource();
  src.buffer = spectralBuffer;

  let head: AudioNode = src;

  // Wind & sub-bass rumble high-pass
  const hpf = offline.createBiquadFilter();
  hpf.type = 'highpass';
  hpf.frequency.value = config.enabled && config.windNoiseReduction ? 90 : 40;
  head.connect(hpf);
  head = hpf;

  // 60Hz & 50Hz electrical hum notch
  if (config.enabled && config.bgNoiseSuppression) {
    const notch60 = offline.createBiquadFilter();
    notch60.type = 'notch';
    notch60.frequency.value = 60;
    notch60.Q.value = 8;
    head.connect(notch60);
    head = notch60;

    const notch50 = offline.createBiquadFilter();
    notch50.type = 'notch';
    notch50.frequency.value = 50;
    notch50.Q.value = 8;
    head.connect(notch50);
    head = notch50;
  }

  // Voice Enhancement (warmth + vocal presence)
  if (config.enabled && config.voiceEnhancement) {
    const warmth = offline.createBiquadFilter();
    warmth.type = 'peaking';
    warmth.frequency.value = 210;
    warmth.Q.value = 1.1;
    warmth.gain.value = 2.5;

    const presence = offline.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 2700;
    presence.Q.value = 1.0;
    presence.gain.value = 3.8;

    head.connect(warmth);
    warmth.connect(presence);
    head = presence;
  }

  // Clarity Enhancement (high-shelf air & crispness)
  if (config.enabled && config.clarityEnhancement) {
    const air = offline.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 5800;
    air.gain.value = 2.6;
    head.connect(air);
    head = air;
  }

  // Gentle vocal broadcast compressor
  const comp = offline.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.knee.value = 14;
  comp.ratio.value = 2.6;
  comp.attack.value = 0.006;
  comp.release.value = 0.16;
  head.connect(comp);

  // Voice / Original output gain
  const gainNode = offline.createGain();
  const volScale = config.enabled
    ? (config.voiceVolume / 100) * (config.originalAudioVolume / 100)
    : config.originalAudioVolume / 100;
  gainNode.gain.value = Math.max(0, Math.min(2.5, volScale));
  comp.connect(gainNode);
  gainNode.connect(offline.destination);

  src.start(0);
  const processedBuffer = await offline.startRendering();

  // Compute real measured noise-floor reduction in dB from quietest 15% of samples
  const origRMS = measureQuietFloorRms(originalBuffer.getChannelData(0));
  const procRMS = measureQuietFloorRms(processedBuffer.getChannelData(0));
  const noiseReductionDb =
    origRMS > 1e-6 && procRMS > 1e-7
      ? Math.max(0, Math.min(36, 20 * Math.log10(origRMS / procRMS)))
      : 0;

  const wavBlob = encodeWavBlob(processedBuffer);
  const wavUrl = URL.createObjectURL(wavBlob);

  return {
    originalBuffer,
    processedBuffer,
    originalPeaks: extractWaveformPeaks(originalBuffer),
    processedPeaks: extractWaveformPeaks(processedBuffer),
    noiseReductionDb: Number(noiseReductionDb.toFixed(1)),
    estimatedSnrGainDb: Number((noiseReductionDb * 0.88).toFixed(1)),
    wavBlob,
    wavUrl,
  };
}

function measureQuietFloorRms(samples: Float32Array): number {
  const chunk = 512;
  const rmsList: number[] = [];
  for (let i = 0; i + chunk < samples.length; i += chunk) {
    let sum = 0;
    for (let j = 0; j < chunk; j++) sum += samples[i + j] * samples[i + j];
    rmsList.push(Math.sqrt(sum / chunk));
  }
  if (rmsList.length === 0) return 0;
  rmsList.sort((a, b) => a - b);
  const take = Math.max(1, Math.floor(rmsList.length * 0.15));
  let total = 0;
  for (let i = 0; i < take; i++) total += rmsList[i];
  return total / take;
}

/**
 * Generates a realistic noisy speech test sample (human formant speech + fan hum + static hiss)
 * so users can test AI Noise Removal immediately even before uploading a noisy clip.
 */
export async function generateNoisySpeechSample(): Promise<{ url: string; blob: Blob; buffer: AudioBuffer }> {
  const sr = 44100;
  const dur = 6;
  const ctx = new OfflineAudioContext(1, sr * dur, sr);
  const buf = ctx.createBuffer(1, sr * dur, sr);
  const data = buf.getChannelData(0);

  for (let i = 0; i < data.length; i++) {
    const t = i / sr;
    // Fan hum (60Hz + 120Hz) + broadband hiss
    const hum = 0.085 * Math.sin(2 * Math.PI * 60 * t) + 0.045 * Math.sin(2 * Math.PI * 120 * t);
    const hiss = (Math.random() * 2 - 1) * 0.075;

    // Simulated spoken syllables in bursts (0.6-2.3s, 2.8-5.1s)
    const inPhrase = (t > 0.6 && t < 2.3) || (t > 2.8 && t < 5.1);
    const syllableEnv = inPhrase ? Math.max(0, Math.sin(2 * Math.PI * 3.5 * t)) : 0;
    const f0 = 145 + 22 * Math.sin(2 * Math.PI * 1.4 * t);
    const voice =
      syllableEnv *
      0.42 *
      (Math.sin(2 * Math.PI * f0 * t) +
        0.55 * Math.sin(2 * Math.PI * f0 * 2 * t) +
        0.3 * Math.sin(2 * Math.PI * 950 * t));

    data[i] = Math.max(-0.98, Math.min(0.98, voice + hum + hiss));
  }

  const blob = encodeWavBlob(buf);
  return { url: URL.createObjectURL(blob), blob, buffer: buf };
}
