import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Camera,
  Eye,
  RotateCcw,
  Smile,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MaskDefinition } from '@/types/studio';
import { applyTrackingToThreeMask, buildPreviewMannequinBust, buildThreeMask } from '@/masks/threeMaskBuilder';
import { createStudioEnvironmentTexture } from '@/masks/pbrTextureFactory';
import { disposeObject3D } from '@/masks/glbAssetLoader';
import { DEFAULT_MASK_CUSTOMIZATION } from '@/types/studio';

interface Props {
  mask: MaskDefinition | null;
  onClose: () => void;
  onApply: (mask: MaskDefinition) => void;
}

export const MaskPreviewModal: React.FC<Props> = ({ mask, onClose, onApply }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  const [zoomDist, setZoomDist] = useState(4.2);
  const [testAction, setTestAction] = useState<'idle' | 'blink' | 'wink-left' | 'wink-right' | 'mouth'>('idle');
  const testActionRef = useRef(testAction);
  testActionRef.current = testAction;

  useEffect(() => {
    const container = mountRef.current;
    if (!mask || !container) return;

    const width = container.clientWidth || 520;
    const height = container.clientHeight || 420;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envTex = createStudioEnvironmentTexture(renderer);
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0.6, 0.25, 4.2);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.1;
    controls.maxDistance = 6.5;
    controls.target.set(0, 0.05, 0);
    controlsRef.current = controls;

    // 3-Point Studio Lights
    const ambient = new THREE.AmbientLight(0xffffff, 0.65);
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(3, 4.5, 5);
    const fill = new THREE.DirectionalLight(0x93c5fd, 0.9);
    fill.position.set(-4, -1, 4);
    const rim = new THREE.DirectionalLight(0xc084fc, 1.3);
    rim.position.set(0, 3, -5);
    scene.add(ambient, key, fill, rim);

    const rig = buildThreeMask(mask);
    if (mask.features.openEyes || mask.features.openLowerFace) {
      rig.headGroup.add(buildPreviewMannequinBust());
    }
    scene.add(rig.root);

    let raf = 0;
    const start = performance.now();

    const animate = (now: number) => {
      const t = (now - start) / 1000;
      const act = testActionRef.current;

      const autoBlink = Math.sin(t * 2.2) > 0.96 ? 0.1 : 1.0;
      const leftEyeOpen = act === 'blink' || act === 'wink-left' ? 0.05 : autoBlink;
      const rightEyeOpen = act === 'blink' || act === 'wink-right' ? 0.05 : autoBlink;
      const jawOpen = act === 'mouth' ? 0.55 + Math.sin(t * 5) * 0.35 : 0;

      applyTrackingToThreeMask(
        rig,
        mask,
        {
          centerX: 0.5,
          centerY: 0.5,
          faceScale: 0.24,
          pitch: 0,
          yaw: 0,
          roll: 0,
          leftEyeOpen,
          rightEyeOpen,
          leftWink: act === 'wink-left',
          rightWink: act === 'wink-right',
          bothBlinking: act === 'blink',
          pupilX: Math.sin(t * 1.4) * 0.6,
          pupilY: Math.cos(t * 1.1) * 0.35,
          jawOpen,
          smile: act === 'mouth' ? 0.65 : 0.1,
          browRaiseLeft: act === 'wink-right' ? 0.4 : 0,
          browRaiseRight: act === 'wink-left' ? 0.4 : 0,
          browFurrow: act === 'blink' ? 0.45 : 0,
        },
        { ...DEFAULT_MASK_CUSTOMIZATION, size: 1.15 },
        width,
        height,
        false,
        t
      );
      // Override position to origin for centered OrbitControls inspection
      rig.root.position.set(0, 0, 0);
      rig.root.scale.setScalar(1.05);

      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };

    raf = requestAnimationFrame(animate);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 520;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(raf);
      controls.dispose();
      disposeObject3D(rig.root);
      envTex.dispose();
      renderer.dispose();
    };
  }, [mask]);

  if (!mask) return null;

  const handleZoomSlider = (dist: number) => {
    setZoomDist(dist);
    if (cameraRef.current && controlsRef.current) {
      const dir = cameraRef.current.position.clone().sub(controlsRef.current.target).normalize();
      cameraRef.current.position.copy(controlsRef.current.target).add(dir.multiplyScalar(dist));
      controlsRef.current.update();
    }
  };

  const resetOrbit = () => {
    setZoomDist(4.2);
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0.6, 0.25, 4.2);
      controlsRef.current.target.set(0, 0.05, 0);
      controlsRef.current.update();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="glass-panel rounded-3xl w-full max-w-4xl border border-violet-500/30 shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-400/30 uppercase font-semibold">
                {mask.category}
              </span>
              <h2 className="font-display text-xl font-bold text-white">{mask.name}</h2>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">{mask.tagline}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Interactive 360° 3D Viewport */}
          <div className="lg:col-span-8 relative bg-gradient-to-b from-[#111220] to-[#07070c] min-h-[340px] sm:min-h-[420px]">
            <div ref={mountRef} className="w-full h-[360px] sm:h-[430px] cursor-grab active:cursor-grabbing" />

            <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/60 border border-white/10 text-[11px] text-zinc-300 pointer-events-none">
              Drag to Rotate 360° • Scroll to Zoom
            </div>

            <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 bg-black/65 backdrop-blur-md border border-white/10 rounded-2xl px-3.5 py-2">
              <div className="flex items-center gap-2 text-xs">
                <ZoomIn className="w-4 h-4 text-cyan-400" />
                <input
                  type="range"
                  min={2.2}
                  max={6.2}
                  step={0.1}
                  value={zoomDist}
                  onChange={(e) => handleZoomSlider(parseFloat(e.target.value))}
                  className="w-28 h-1.5"
                />
                <ZoomOut className="w-4 h-4 text-zinc-400" />
              </div>

              <button
                onClick={resetOrbit}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-zinc-200 flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset View
              </button>
            </div>
          </div>

          {/* Inspector Details & Live Expression Tester */}
          <div className="lg:col-span-4 p-5 space-y-5 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0b0b12]">
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-cyan-400" />
                Test Eye &amp; Mouth Rig
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {(
                  [
                    ['idle', 'Auto Idle'],
                    ['blink', 'Blink Both'],
                    ['wink-left', 'Wink Left'],
                    ['wink-right', 'Wink Right'],
                    ['mouth', 'Open Mouth'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setTestAction(id)}
                    disabled={id === 'mouth' && !mask.supportsMouthSync}
                    className={`py-2 px-2.5 rounded-xl border font-medium transition disabled:opacity-35 ${
                      testAction === id
                        ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                        : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 text-xs p-3.5 rounded-2xl bg-white/5 border border-white/10">
              <div className="font-semibold text-white">3D Asset Configuration</div>
              <div className="flex justify-between text-zinc-400">
                <span>Material Texture</span>
                <span className="text-violet-300 font-mono">{mask.features.textureKind}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Eye Sync Mode</span>
                <span className="text-cyan-300 font-mono">{mask.eyeAnimation.mode}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Mouth Animation</span>
                <span className="text-emerald-300 font-mono">{mask.mouthAnimation.mode}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Metal / Rough</span>
                <span className="text-zinc-200 font-mono">
                  {mask.features.metalness.toFixed(2)} / {mask.features.roughness.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                onClick={() => onApply(mask)}
                className="w-full py-3 rounded-2xl neon-gradient-btn text-white font-semibold text-sm shadow-neon flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4" />
                Apply Mask &amp; Open Camera
              </button>
              <button
                onClick={onClose}
                className="w-full py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-300 flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Back to Mask Gallery
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
