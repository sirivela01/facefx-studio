import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCw, Sparkles, X } from 'lucide-react';
import { CharacterHeadDefinition } from '@/types/studio';
import { buildThreeCharacter } from '@/characters/threeCharacterBuilder';
import { createStudioEnvironmentTexture } from '@/characters/pbrTextureFactory';
import { disposeObject3D } from '@/characters/glbAssetLoader';

interface Props {
  character: CharacterHeadDefinition | null;
  onClose: () => void;
  onApply: (character: CharacterHeadDefinition) => void;
}

export const CharacterPreviewModal: React.FC<Props> = ({ character, onClose, onApply }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [yawDeg, setYawDeg] = useState(0);
  const [autoSpin, setAutoSpin] = useState(true);
  const yawRef = useRef(0);
  const autoSpinRef = useRef(true);
  yawRef.current = yawDeg;
  autoSpinRef.current = autoSpin;

  useEffect(() => {
    if (!character || !mountRef.current) return;
    const container = mountRef.current;
    container.innerHTML = '';

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(380, 340);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const env = createStudioEnvironmentTexture(renderer);
    scene.environment = env;
    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(2.5, 4, 5.5);
    const rim = new THREE.DirectionalLight(0xbae6fd, 1.4);
    rim.position.set(-4, 2, -4);
    scene.add(key, rim);

    const camera = new THREE.PerspectiveCamera(38, 380 / 340, 0.1, 50);
    camera.position.set(0, -0.08, 5.6);

    const rig = buildThreeCharacter(character);
    scene.add(rig.root);

    let raf = 0;
    let t = 0;
    const animate = () => {
      t += 0.016;
      const spin = autoSpinRef.current ? t * 0.85 : (yawRef.current * Math.PI) / 180;
      rig.headGroup.rotation.set(0.06, spin, 0);
      // Subtle idle speech & blink demo in 3D preview
      const jawAmt = Math.max(0, Math.sin(t * 3.2)) * 0.25;
      rig.jawGroup.rotation.x = jawAmt * 0.42;
      rig.jawGroup.position.y = rig.jawRestY - jawAmt * 0.16;
      if (rig.haloGroup) rig.haloGroup.rotation.z = t * 0.35;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      scene.remove(rig.root);
      disposeObject3D(rig.root);
      env.dispose();
      renderer.dispose();
    };
  }, [character]);

  if (!character) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="glass-panel rounded-3xl max-w-lg w-full p-5 border border-white/15 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-lg text-white">{character.name}</h3>
            <p className="text-xs text-zinc-400">{character.tagline}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#07070d] border border-white/10 flex items-center justify-center overflow-hidden">
          <div ref={mountRef} className="w-[380px] h-[340px]" />
        </div>

        <div className="flex items-center gap-3 text-xs">
          <button
            onClick={() => setAutoSpin((s) => !s)}
            className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 ${
              autoSpin
                ? 'bg-violet-500/20 border-violet-400/45 text-violet-200'
                : 'bg-white/5 border-white/10 text-zinc-300'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            {autoSpin ? 'Auto 360° Spin' : 'Manual Orbit'}
          </button>
          <input
            type="range"
            min={-180}
            max={180}
            value={yawDeg}
            onChange={(e) => {
              setAutoSpin(false);
              setYawDeg(Number(e.target.value));
            }}
            className="flex-1 accent-violet-500"
          />
          <span className="font-mono text-zinc-400 w-10 text-right">
            {autoSpin ? '360°' : `${yawDeg}°`}
          </span>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-300"
          >
            Close
          </button>
          <button
            onClick={() => {
              onApply(character);
              onClose();
            }}
            className="px-5 py-2 rounded-xl neon-gradient-btn text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            Apply 3D Head
          </button>
        </div>
      </div>
    </div>
  );
};
