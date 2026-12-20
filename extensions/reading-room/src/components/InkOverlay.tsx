import React, { useRef, useState } from 'react';
import type { InkPoint, InkStroke } from '../types/reading';

interface InkOverlayProps {
  strokes: InkStroke[];
  coordWidth: number;
  coordHeight: number;
  active: boolean;
  tool: 'draw' | 'eraser';
  color: string;
  thickness: number;
  pageNumber?: number;
  chapterIndex?: number;
  preserveAspect?: 'xMidYMid meet' | 'none';
  onAddStroke: (stroke: InkStroke) => void;
  onDeleteStroke: (strokeId: string) => void;
}

function pointsToSvgPath(points: InkPoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(2)} ${p.y.toFixed(2)} L ${(p.x + 0.1).toFixed(2)} ${p.y.toFixed(2)}`;
  }
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x.toFixed(2)} ${points[i].y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
  return d;
}

export const InkOverlay: React.FC<InkOverlayProps> = ({
  strokes,
  coordWidth,
  coordHeight,
  active,
  tool,
  color,
  thickness,
  pageNumber,
  chapterIndex,
  preserveAspect = 'xMidYMid meet',
  onAddStroke,
  onDeleteStroke,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [draftPoints, setDraftPoints] = useState<InkPoint[] | null>(null);
  const erasingRef = useRef(false);

  const toCoord = (e: React.PointerEvent<SVGSVGElement>): InkPoint => {
    const rect = svgRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * coordWidth,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * coordHeight,
    };
  };

  const eraseAtTarget = (target: EventTarget | null) => {
    const el = target as SVGElement | null;
    const id = el?.dataset?.strokeId;
    if (id) onDeleteStroke(id);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!active || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    if (tool === 'eraser') {
      erasingRef.current = true;
      eraseAtTarget(e.target);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setDraftPoints([toCoord(e)]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!active) return;
    if (tool === 'eraser') {
      if (erasingRef.current) {
        const hit = document.elementFromPoint(e.clientX, e.clientY);
        eraseAtTarget(hit);
      }
      return;
    }
    if (!draftPoints) return;
    e.preventDefault();
    const pt = toCoord(e);
    setDraftPoints((prev) => {
      if (!prev) return [pt];
      const last = prev[prev.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) < 0.8) return prev;
      return [...prev, pt];
    });
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (tool === 'eraser') {
      erasingRef.current = false;
      return;
    }
    if (!draftPoints) return;
    e.preventDefault();
    if (draftPoints.length > 0) {
      onAddStroke({
        id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        color,
        thickness,
        pageNumber,
        chapterIndex,
        points: draftPoints,
        createdAt: Date.now(),
      });
    }
    setDraftPoints(null);
  };

  return (
    <svg
      ref={svgRef}
      className={`rr-ink-layer ${active ? `is-active is-${tool}` : ''}`}
      viewBox={`0 0 ${coordWidth} ${coordHeight}`}
      preserveAspectRatio={preserveAspect}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {strokes.map((stk) => {
        const d = pointsToSvgPath(stk.points);
        return (
          <g key={stk.id}>
            <path
              d={d}
              fill="none"
              stroke={stk.color}
              strokeWidth={stk.thickness}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              style={{ pointerEvents: 'none' }}
            />
            {active && tool === 'eraser' && (
              <path
                data-stroke-id={stk.id}
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={Math.max(14, stk.thickness + 12)}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                style={{ pointerEvents: 'stroke', cursor: 'cell' }}
              />
            )}
          </g>
        );
      })}
      {draftPoints && (
        <path
          d={pointsToSvgPath(draftPoints)}
          fill="none"
          stroke={color}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          style={{ pointerEvents: 'none' }}
        />
      )}
    </svg>
  );
};
