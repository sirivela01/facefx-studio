import React from 'react';
import { CharacterHeadDefinition } from '@/types/studio';
import { useCharacterThumbnail } from '@/characters/characterThumbnailGenerator';

interface Props {
  character: CharacterHeadDefinition;
  className?: string;
}

export const CharacterThumbnail3D: React.FC<Props> = ({
  character,
  className = 'w-full h-full object-contain',
}) => {
  const url = useCharacterThumbnail(character);
  if (!url) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg text-xs font-bold text-white/70 ${className}`}
        style={{ backgroundColor: character.features.primaryColor }}
      >
        3D
      </div>
    );
  }
  return <img src={url} alt={character.name} className={className} />;
};
