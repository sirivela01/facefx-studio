import React from 'react';
import { Sparkles } from 'lucide-react';
import { MaskDefinition } from '@/types/studio';
import { useMaskThumbnail } from '@/masks/maskThumbnailGenerator';

interface Props {
  mask: MaskDefinition;
  className?: string;
}

export const MaskThumbnailImage: React.FC<Props> = ({ mask, className = 'w-full h-full object-contain' }) => {
  const url = useMaskThumbnail(mask);

  if (!url) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#0b0b14]/60 animate-pulse">
        <Sparkles className="w-6 h-6 text-violet-400/50" />
      </div>
    );
  }

  return <img src={url} alt={mask.name} className={className} />;
};
