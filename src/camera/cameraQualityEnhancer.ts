import { CameraEnhanceConfig } from '@/types/studio';

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
uniform sampler2D u_tex;
uniform vec2 u_texel;
uniform float u_blackFloor;
uniform float u_blackRestore;
uniform float u_highlightRecovery;
uniform float u_clarity;
uniform float u_skinBalance;
uniform float u_backlightBoost;
varying vec2 v_uv;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
  vec3 col = texture2D(u_tex, v_uv).rgb;
  float y = luma(col);

  // Sample 4 diagonal neighbors for halo-safe fine strand/eyebrow clarity
  vec3 n1 = texture2D(u_tex, v_uv + vec2(-u_texel.x, -u_texel.y) * 1.25).rgb;
  vec3 n2 = texture2D(u_tex, v_uv + vec2( u_texel.x, -u_texel.y) * 1.25).rgb;
  vec3 n3 = texture2D(u_tex, v_uv + vec2(-u_texel.x,  u_texel.y) * 1.25).rgb;
  vec3 n4 = texture2D(u_tex, v_uv + vec2( u_texel.x,  u_texel.y) * 1.25).rgb;
  float yBlur = (luma(n1) + luma(n2) + luma(n3) + luma(n4)) * 0.25;

  // 1. Optical veil removal & natural shadow-toe recovery for washed-out dark hair
  // Eliminates grey backlit sensor haze while preserving every hair strand highlight and warm skin tones.
  float floorSub = u_blackFloor * (0.55 + 0.75 * u_blackRestore);
  float veilMask = pow(clamp(1.0 - y / 0.62, 0.0, 1.0), 1.25);

  // Detect warm human skin tones (high R-B warmth + chroma) vs neutral/cool dark tones (hair/brows/shadows)
  float maxC = max(col.r, max(col.g, col.b));
  float minC = min(col.r, min(col.g, col.b));
  float chroma = maxC - minC;
  float warmSkin = clamp((col.r - col.b - 0.042) * 7.5 + (col.r - col.g) * 2.5, 0.0, 1.0)
                 * smoothstep(0.16, 0.34, y)
                 * smoothstep(0.02, 0.11, chroma);

  // Smooth non-linear shadow-toe curve (monotonic -> preserves specular hair highlights & curls!)
  float yToeBase = max(0.0, y - floorSub * veilMask * (1.0 - warmSkin * 0.80));
  float pivot = 0.56;
  float yAdj = yToeBase;
  if (yToeBase < pivot) {
    float normY = clamp(yToeBase / pivot, 0.001, 1.0);
    float darkGamma = 1.0 + (1.55 * u_blackRestore + 0.95 * u_backlightBoost) * (1.0 - warmSkin * 0.88);
    yAdj = pow(normY, darkGamma) * pivot;
  }

  // 2. Smooth filmic highlight shoulder roll-off (curbs bright curtain/window glare)
  float hiThresh = 0.58;
  if (yAdj > hiThresh) {
    float over = yAdj - hiThresh;
    float range = 1.0 - hiThresh;
    float compressed = over / (1.0 + over * (1.45 * u_highlightRecovery + 1.35 * u_backlightBoost) / max(0.01, range));
    yAdj = hiThresh + compressed;
  }

  // 3. Skin-safe midtone balance when strong backlight darkens face foreground
  float skinLift = warmSkin * u_skinBalance * (0.055 + 0.065 * u_backlightBoost) * smoothstep(0.72, 0.24, yAdj);
  yAdj = clamp(yAdj + skinLift, 0.0, 1.0);

  // 4. Halo-clamped luminance unsharp clarity (crisp individual hair strands, lashes & eyebrows)
  float rawDetail = y - yBlur;
  float edgeGuard = 1.0 / (1.0 + 22.0 * rawDetail * rawDetail);
  float clampedDetail = clamp(rawDetail * edgeGuard * (1.1 + 1.85 * u_clarity), -0.105, 0.105);
  float strandBoost = mix(1.25, 0.55, warmSkin * smoothstep(0.32, 0.72, yAdj));
  float yFinal = clamp(yAdj + clampedDetail * strandBoost, 0.0, 1.0);

  // Reconstruct chromatic RGB cleanly preserving original hue ratios
  float ySafe = max(y, 0.002);
  float lumScale = yFinal / ySafe;
  vec3 outCol = clamp(col * lumScale, 0.0, 1.0);

  // Reduce hazy blue/grey webcam sensor wash in deep neutral shadows while protecting warm skin
  float darkShadow = smoothstep(0.28, 0.04, yFinal) * (1.0 - warmSkin);
  vec3 neutralDark = vec3(luma(outCol));
  outCol = mix(outCol, mix(outCol, neutralDark, 0.28), darkShadow * u_blackRestore);

  gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
}
`;

export class CameraQualityEnhancer {
  private outCanvas: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private tex: WebGLTexture | null = null;
  private vbo: WebGLBuffer | null = null;
  private initialized = false;
  private failed = false;

  // Lightweight throttled metering canvas (48x27 -> ~1300px, <0.1ms)
  private meterCanvas: HTMLCanvasElement | null = null;
  private meterCtx: CanvasRenderingContext2D | null = null;
  private lastMeterAt = 0;
  private smoothBlackFloor = 0.04;
  private smoothBacklight = 0.0;

  // Uniform locations
  private uTexLoc: WebGLUniformLocation | null = null;
  private uTexelLoc: WebGLUniformLocation | null = null;
  private uBlackFloorLoc: WebGLUniformLocation | null = null;
  private uBlackRestoreLoc: WebGLUniformLocation | null = null;
  private uHighlightLoc: WebGLUniformLocation | null = null;
  private uClarityLoc: WebGLUniformLocation | null = null;
  private uSkinLoc: WebGLUniformLocation | null = null;
  private uBacklightLoc: WebGLUniformLocation | null = null;

  private initGl(w: number, h: number): boolean {
    if (this.failed) return false;
    if (!this.outCanvas) {
      this.outCanvas = document.createElement('canvas');
    }
    if (this.outCanvas.width !== w || this.outCanvas.height !== h) {
      this.outCanvas.width = w;
      this.outCanvas.height = h;
    }
    if (this.initialized && this.gl && this.program) return true;

    const gl = this.outCanvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      this.failed = true;
      return false;
    }

    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      this.failed = true;
      return false;
    }
    const prog = gl.createProgram();
    if (!prog) {
      this.failed = true;
      return false;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      this.failed = true;
      return false;
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this.gl = gl;
    this.program = prog;
    this.tex = tex;
    this.vbo = vbo;
    this.uTexLoc = gl.getUniformLocation(prog, 'u_tex');
    this.uTexelLoc = gl.getUniformLocation(prog, 'u_texel');
    this.uBlackFloorLoc = gl.getUniformLocation(prog, 'u_blackFloor');
    this.uBlackRestoreLoc = gl.getUniformLocation(prog, 'u_blackRestore');
    this.uHighlightLoc = gl.getUniformLocation(prog, 'u_highlightRecovery');
    this.uClarityLoc = gl.getUniformLocation(prog, 'u_clarity');
    this.uSkinLoc = gl.getUniformLocation(prog, 'u_skinBalance');
    this.uBacklightLoc = gl.getUniformLocation(prog, 'u_backlightBoost');
    this.initialized = true;
    return true;
  }

  private compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  private sampleSceneMeter(source: HTMLCanvasElement, nowMs: number) {
    if (nowMs - this.lastMeterAt < 180) return;
    this.lastMeterAt = nowMs;

    if (!this.meterCanvas) {
      this.meterCanvas = document.createElement('canvas');
      this.meterCanvas.width = 48;
      this.meterCanvas.height = 27;
      this.meterCtx = this.meterCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!this.meterCtx) return;

    try {
      this.meterCtx.drawImage(source, 0, 0, 48, 27);
      const data = this.meterCtx.getImageData(0, 0, 48, 27).data;
      const lumas: number[] = [];
      let hiCount = 0;
      const pxCount = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        const y = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
        lumas.push(y);
        if (y > 0.66) hiCount += 1;
      }
      lumas.sort((a, b) => a - b);
      // 18th-percentile dark tone floor detects hazy washed-out shadows/hair under bright curtains
      // even when dark clothing or mask accents occupy the bottom 10%
      const dark18 = lumas[Math.min(lumas.length - 1, Math.floor(lumas.length * 0.18))] ?? 0.06;
      const hiRatio = hiCount / Math.max(1, pxCount);

      // Detect washed-out lifted darks (crisp dark floor ~0.06; hazy backlit webcam ~0.18-0.38)
      const measuredLift = Math.max(0, Math.min(0.24, (dark18 - 0.065) * 0.75));
      const measuredBacklight = Math.max(0, Math.min(1.0, (hiRatio - 0.12) * 2.5));

      // Smooth EMA so exposure never flickers
      this.smoothBlackFloor = this.smoothBlackFloor * 0.85 + measuredLift * 0.15;
      this.smoothBacklight = this.smoothBacklight * 0.85 + measuredBacklight * 0.15;
    } catch {
      // Ignore transient metering read error
    }
  }

  /**
   * Processes the captured camera frame in real time on GPU (<0.5ms @ 1080p) to
   * eliminate washed-out grey/milky hair haze, tame bright curtain backlighting,
   * and restore crisp hair strands & skin clarity without artificial hair painting.
   */
  enhanceFrame(
    source: HTMLCanvasElement,
    width: number,
    height: number,
    config: CameraEnhanceConfig,
    nowMs: number
  ): HTMLCanvasElement {
    if (!config.enabled || width <= 0 || height <= 0) {
      return source;
    }
    if (!this.initGl(width, height) || !this.gl || !this.program || !this.outCanvas || !this.tex) {
      return source;
    }

    if (config.autoBacklight) {
      this.sampleSceneMeter(source, nowMs);
    } else {
      this.smoothBlackFloor = 0.05;
      this.smoothBacklight = 0.0;
    }

    const gl = this.gl;
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.uniform1i(this.uTexLoc, 0);

    gl.uniform2f(this.uTexelLoc, 1 / width, 1 / height);
    gl.uniform1f(this.uBlackFloorLoc, this.smoothBlackFloor);
    gl.uniform1f(this.uBlackRestoreLoc, Math.max(0, Math.min(1, config.blackLevelRestore / 100)));
    gl.uniform1f(this.uHighlightLoc, Math.max(0, Math.min(1, config.highlightRecovery / 100)));
    gl.uniform1f(this.uClarityLoc, Math.max(0, Math.min(1, config.strandClarity / 100)));
    gl.uniform1f(this.uSkinLoc, Math.max(0, Math.min(1, config.skinBalance / 100)));
    gl.uniform1f(this.uBacklightLoc, config.autoBacklight ? this.smoothBacklight : 0);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.outCanvas;
  }

  dispose() {
    if (this.gl) {
      if (this.tex) this.gl.deleteTexture(this.tex);
      if (this.vbo) this.gl.deleteBuffer(this.vbo);
      if (this.program) this.gl.deleteProgram(this.program);
    }
    this.tex = null;
    this.vbo = null;
    this.program = null;
    this.gl = null;
    this.outCanvas = null;
    this.initialized = false;
  }
}
