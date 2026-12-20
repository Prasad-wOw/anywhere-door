import React, { useState } from 'react';

export interface RadialMenuAction {
  id: string;
  label: string;
  Icon: React.FC<any>;
  danger?: boolean;
  active?: boolean;
  onSelect: () => void;
}

interface RadialContextMenuProps {
  x: number;
  y: number;
  title: string;
  actions: RadialMenuAction[];
  onClose: () => void;
}

export const RadialContextMenu: React.FC<RadialContextMenuProps> = ({
  x,
  y,
  title,
  actions,
  onClose,
}) => {
  const [hoveredLabel, setHoveredLabel] = useState<string>(title);

  const radius = actions.length > 7 ? 74 : 68;
  const cx = Math.max(110, Math.min(window.innerWidth - 110, x));
  const cy = Math.max(110, Math.min(window.innerHeight - 110, y));

  return (
    <div
      className="ad-radial-backdrop"
      onMouseDown={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        className="ad-radial-ring"
        style={{ left: cx, top: cy }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="ad-radial-hub">
          <span>{hoveredLabel}</span>
        </div>

        {actions.map((act, idx) => {
          const angle = (idx / actions.length) * Math.PI * 2 - Math.PI / 2;
          const bx = Math.cos(angle) * radius;
          const by = Math.sin(angle) * radius;
          const Icon = act.Icon;
          return (
            <button
              key={act.id}
              type="button"
              className={`ad-radial-item ${act.danger ? 'is-danger' : ''} ${
                act.active ? 'is-active' : ''
              }`}
              style={{
                transform: `translate(${bx}px, ${by}px)`,
              }}
              onMouseEnter={() => setHoveredLabel(act.label)}
              onFocus={() => setHoveredLabel(act.label)}
              onClick={(e) => {
                e.stopPropagation();
                act.onSelect();
                onClose();
              }}
              title={act.label}
              aria-label={act.label}
            >
              <Icon size={16} />
            </button>
          );
        })}
      </div>
    </div>
  );
};
