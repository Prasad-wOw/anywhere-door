import React from 'react';
import { useAppState } from '../state/AppStateContext';
import { SearchBarCore } from './SearchBarCore';

export const CommandPalette: React.FC = () => {
  const { commandPaletteOpen, setCommandPaletteOpen } = useAppState();

  if (!commandPaletteOpen) return null;

  return (
    <div
      className="ad-palette-backdrop"
      onMouseDown={() => setCommandPaletteOpen(false)}
      role="dialog"
      aria-label="Search Anything"
    >
      <div className="ad-palette-dialog" onMouseDown={(e) => e.stopPropagation()}>
        <div className="ad-palette-header">
          <span>Search Anything</span>
          <kbd className="ad-kbd">Esc</kbd>
        </div>
        <SearchBarCore
          autoFocus
          isPalette
          onClosePalette={() => setCommandPaletteOpen(false)}
          placeholder="Search websites, bookmarks, files, Spaces, widgets, or switch engine..."
        />
      </div>
    </div>
  );
};
