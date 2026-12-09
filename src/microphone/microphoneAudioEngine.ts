export interface MicrophoneAudioConstraintOpts {
  deviceId?: string;
  noiseSuppression: boolean;
  echoCancellation: boolean;
  autoGainControl: boolean;
}

/**
 * Web Audio pipeline for Live Camera & Microphone Studio:
 *   Input Mic Track -> MediaStreamAudioSourceNode -> AnalyserNode (VU Meter)
 *                   -> GainNode (Volume 0..200% & Mute) -> MediaStreamAudioDestinationNode (for MediaRecorder)
 *                   -> Optional Monitor GainNode -> Speakers (for Mic Test)
 */
export class MicrophoneAudioEngine {
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private recordGain: GainNode | null = null;
  private monitorGain: GainNode | null = null;
  private destNode: MediaStreamAudioDestinationNode | null = null;
  private timeData: Uint8Array<ArrayBuffer> | null = null;

  private activeStream: MediaStream | null = null;
  private ownsStream = false;
  private monitoring = false;
  private volumePct = 100;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new Ctor();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private tearDownNodesOnly() {
    try {
      this.sourceNode?.disconnect();
    } catch {
      // ignore disconnect error
    }
    this.sourceNode = null;
    if (this.ownsStream && this.activeStream) {
      this.activeStream.getTracks().forEach((t) => t.stop());
    }
    this.activeStream = null;
    this.ownsStream = false;
  }

  attachInputStream(stream: MediaStream | null, takeOwnership = false): boolean {
    this.tearDownNodesOnly();
    if (!stream) return false;
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0 || audioTracks.every((t) => t.readyState !== 'live')) {
      return false;
    }

    const ctx = this.ensureContext();
    if (!ctx) return false;

    try {
      this.activeStream = stream;
      this.ownsStream = takeOwnership;

      if (!this.analyser) {
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.72;
        this.timeData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      }
      if (!this.recordGain) {
        this.recordGain = ctx.createGain();
      }
      if (!this.monitorGain) {
        this.monitorGain = ctx.createGain();
        this.monitorGain.gain.value = this.monitoring ? 0.65 : 0;
        this.monitorGain.connect(ctx.destination);
      }
      if (!this.destNode) {
        this.destNode = ctx.createMediaStreamDestination();
        this.recordGain.connect(this.destNode);
      }

      this.sourceNode = ctx.createMediaStreamSource(stream);
      this.sourceNode.connect(this.analyser);
      this.analyser.connect(this.recordGain);
      this.analyser.connect(this.monitorGain);

      this.applyGain();
      return true;
    } catch {
      return false;
    }
  }

  async startStandaloneMicTest(opts: MicrophoneAudioConstraintOpts): Promise<MediaStream> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access requires a secure browser context (HTTPS or localhost).');
    }
    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: opts.echoCancellation,
      noiseSuppression: opts.noiseSuppression,
      autoGainControl: opts.autoGainControl,
    };
    if (opts.deviceId) {
      audioConstraints.deviceId = { exact: opts.deviceId };
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: false,
      audio: audioConstraints,
    });
    this.attachInputStream(stream, true);
    return stream;
  }

  async applyConstraintsToCurrentTrack(opts: MicrophoneAudioConstraintOpts): Promise<boolean> {
    const track = this.activeStream?.getAudioTracks()[0];
    if (!track || track.readyState !== 'live') return false;
    try {
      await track.applyConstraints({
        echoCancellation: opts.echoCancellation,
        noiseSuppression: opts.noiseSuppression,
        autoGainControl: opts.autoGainControl,
      });
      return true;
    } catch {
      return false;
    }
  }

  setVolumeAndMute(volumePct: number, muted: boolean) {
    this.volumePct = Math.max(0, Math.min(200, volumePct));
    this.muted = muted;
    this.applyGain();
  }

  private applyGain() {
    const val = this.muted ? 0 : this.volumePct / 100;
    if (this.recordGain && this.audioCtx) {
      this.recordGain.gain.setTargetAtTime(val, this.audioCtx.currentTime, 0.015);
    }
    if (this.monitorGain && this.audioCtx) {
      const mVal = this.monitoring && !this.muted ? Math.min(1.0, val * 0.6) : 0;
      this.monitorGain.gain.setTargetAtTime(mVal, this.audioCtx.currentTime, 0.015);
    }
  }

  setMonitoring(enabled: boolean) {
    this.monitoring = enabled;
    const ctx = this.ensureContext();
    if (ctx && this.monitorGain) {
      const mVal = enabled && !this.muted ? Math.min(1.0, (this.volumePct / 100) * 0.6) : 0;
      this.monitorGain.gain.setTargetAtTime(mVal, ctx.currentTime, 0.02);
    }
  }

  getLevel(): number {
    if (!this.analyser || !this.timeData || !this.activeStream || this.muted) return 0;
    this.analyser.getByteTimeDomainData(this.timeData);
    let sumSq = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const centered = (this.timeData[i] - 128) / 128;
      sumSq += centered * centered;
    }
    const rms = Math.sqrt(sumSq / this.timeData.length);
    const boosted = rms * 3.4 * (this.volumePct / 100);
    return Math.max(0, Math.min(1, boosted));
  }

  getRecordingAudioStream(fallbackStream: MediaStream | null): MediaStream | null {
    if (this.destNode && this.sourceNode && this.activeStream) {
      const hasLiveInput = this.activeStream.getAudioTracks().some((t) => t.readyState === 'live');
      if (hasLiveInput) {
        if (this.audioCtx?.state === 'suspended') {
          void this.audioCtx.resume().catch(() => {});
        }
        return this.destNode.stream;
      }
    }
    return fallbackStream;
  }

  hasActiveInput(): boolean {
    return Boolean(this.activeStream?.getAudioTracks().some((t) => t.readyState === 'live'));
  }

  stop() {
    this.monitoring = false;
    this.tearDownNodesOnly();
  }

  dispose() {
    this.stop();
    try {
      this.analyser?.disconnect();
      this.recordGain?.disconnect();
      this.monitorGain?.disconnect();
    } catch {
      // ignore
    }
    this.analyser = null;
    this.recordGain = null;
    this.monitorGain = null;
    this.destNode = null;
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      void this.audioCtx.close().catch(() => {});
    }
    this.audioCtx = null;
  }
}
