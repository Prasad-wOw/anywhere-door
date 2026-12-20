import React, { useEffect, useRef, useState } from 'react';
import { FolderOpen, Infinity as InfinityIcon, Layers, Upload, X } from 'lucide-react';
import type { SavedSpaceTemplate, Space, SpaceCanvasType } from '../types/anywhere';
import { useAppState } from '../state/AppStateContext';
import { buildTemplateDataFromSpace } from '../utils/spaceExport';

interface CreateSpaceModalProps {
  open: boolean;
  onClose: () => void;
}

const QUICK_EMOJIS = ['✨', '🚀', '🎨', '🧠', '📚', '💼', '📊', '🌿'];

type CreateMode = SpaceCanvasType | 'template';

export const CreateSpaceModal: React.FC<CreateSpaceModalProps> = ({ open, onClose }) => {
  const { state, createSpace, createSpaceFromTemplate, importTemplateFile } = useAppState();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('✨');
  const [canvasType, setCanvasType] = useState<CreateMode>('infinite');
  const [slideCount, setSlideCount] = useState(3);
  const [selectedSourceKey, setSelectedSourceKey] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const savedTemplates = state.savedTemplates || [];

  useEffect(() => {
    if (!open) return;
    setName('');
    setIcon('✨');
    setCanvasType('infinite');
    setSlideCount(3);
    setSelectedSourceKey(
      savedTemplates[0]
        ? `tpl:${savedTemplates[0].id}`
        : state.spaces[0]
        ? `space:${state.spaces[0].id}`
        : ''
    );
    setImportError(null);
  }, [open]);

  if (!open) return null;

  const resolveSelectedTemplate = () => {
    if (selectedSourceKey.startsWith('tpl:')) {
      const id = selectedSourceKey.slice(4);
      const tpl = savedTemplates.find((t: SavedSpaceTemplate) => t.id === id);
      if (tpl) return { data: tpl.data, fallbackName: tpl.name, icon: tpl.icon };
    }
    if (selectedSourceKey.startsWith('space:')) {
      const id = selectedSourceKey.slice(6);
      const sp = state.spaces.find((s: Space) => s.id === id);
      if (sp) {
        return {
          data: buildTemplateDataFromSpace(sp, { name: `${sp.name} Copy` }),
          fallbackName: `${sp.name} Copy`,
          icon: sp.icon,
        };
      }
    }
    return null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (canvasType === 'template') {
      const picked = resolveSelectedTemplate();
      if (!picked) {
        setImportError('Select a local Space / saved template or open a .adt file.');
        return;
      }
      createSpaceFromTemplate(
        picked.data,
        name.trim() || picked.fallbackName,
        icon !== '✨' ? icon : picked.icon
      );
      onClose();
      return;
    }
    const finalName = name.trim() || (canvasType === 'slides' ? 'Slots Studio' : 'Untitled Space');
    createSpace(finalName, icon, canvasType, slideCount);
    onClose();
  };

  const handlePickAdtFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      await importTemplateFile(file, {
        createSpaceImmediately: true,
        customName: name.trim() || undefined,
      });
      onClose();
    } catch (err: any) {
      setImportError(err?.message || 'Unable to load .adt template file.');
    }
  };

  return (
    <div className="ad-modal-backdrop" onMouseDown={onClose}>
      <div className="ad-modal-panel ad-create-space-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="ad-modal-header">
          <div>
            <h3>Create New Space</h3>
            <p className="ad-modal-sub">Choose a name, canvas mode, or load a .adt / local Space template</p>
          </div>
          <button type="button" className="ad-icon-ghost-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form className="ad-create-space-form" onSubmit={handleSubmit}>
          <div className="ad-create-field">
            <label htmlFor="ad-new-space-name">Space Name</label>
            <input
              id="ad-new-space-name"
              type="text"
              placeholder={
                canvasType === 'slides'
                  ? 'e.g. Work Desk, Study Slots...'
                  : canvasType === 'template'
                  ? 'Optional custom name...'
                  : 'e.g. Creative Lab, Dev Desk...'
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>

          <div className="ad-create-field">
            <label>Icon</label>
            <div className="ad-create-emoji-row">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  className={`ad-create-emoji-chip ${icon === em ? 'active' : ''}`}
                  onClick={() => setIcon(em)}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div className="ad-create-field">
            <label>Canvas Type</label>
            <div className="ad-canvas-type-grid is-three">
              <button
                type="button"
                className={`ad-canvas-type-card ${canvasType === 'infinite' ? 'active' : ''}`}
                onClick={() => setCanvasType('infinite')}
                data-canvas-type="infinite"
              >
                <div className="ad-canvas-type-icon">
                  <InfinityIcon size={20} />
                </div>
                <div className="ad-canvas-type-copy">
                  <strong>Infinite Free Canvas</strong>
                  <span>Free-panning, zoomable canvas for spatial placement anywhere.</span>
                </div>
              </button>

              <button
                type="button"
                className={`ad-canvas-type-card ${canvasType === 'slides' ? 'active' : ''}`}
                onClick={() => setCanvasType('slides')}
                data-canvas-type="slides"
              >
                <div className="ad-canvas-type-icon">
                  <Layers size={20} />
                </div>
                <div className="ad-canvas-type-copy">
                  <strong>Slots Canvas</strong>
                  <span>Static fixed-screen slots — no infinite moving, add slots freely.</span>
                </div>
              </button>

              <button
                type="button"
                className={`ad-canvas-type-card ${canvasType === 'template' ? 'active' : ''}`}
                onClick={() => setCanvasType('template')}
                data-canvas-type="template"
              >
                <div className="ad-canvas-type-icon">
                  <FolderOpen size={20} />
                </div>
                <div className="ad-canvas-type-copy">
                  <strong>From Template (.adt)</strong>
                  <span>Load a .adt file or clone from your local Spaces.</span>
                </div>
              </button>
            </div>
          </div>

          {canvasType === 'slides' && (
            <div className="ad-create-field">
              <div className="ad-inline-between">
                <label htmlFor="ad-initial-slides">Number of Slots</label>
                <span className="ad-muted-label">Add or remove slots anytime</span>
              </div>
              <div className="ad-slide-count-row">
                {[1, 2, 3, 5, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`ad-pill-tab ${slideCount === n ? 'active' : ''}`}
                    onClick={() => setSlideCount(n)}
                  >
                    {n}
                  </button>
                ))}
                <input
                  id="ad-initial-slides"
                  type="number"
                  min={1}
                  max={20}
                  value={slideCount}
                  onChange={(e) => setSlideCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="ad-slide-count-input"
                />
              </div>
            </div>
          )}

          {canvasType === 'template' && (
            <div className="ad-create-field">
              <div className="ad-inline-between">
                <label>Choose Template or Local Space</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".adt,.json"
                  style={{ display: 'none' }}
                  onChange={handlePickAdtFile}
                />
                <button
                  type="button"
                  className="ad-chip-btn active"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={11} />
                  <span>Load .adt File</span>
                </button>
              </div>
              {importError && <div className="ad-share-banner is-err">{importError}</div>}
              <div className="ad-create-template-picker">
                {savedTemplates.map((tpl) => {
                  const key = `tpl:${tpl.id}`;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`ad-create-template-item ${selectedSourceKey === key ? 'active' : ''}`}
                      onClick={() => setSelectedSourceKey(key)}
                    >
                      <span>{tpl.icon}</span>
                      <div className="ad-truncate">
                        <strong>{tpl.name}</strong>
                        <span>Saved .adt &middot; {tpl.canvasType === 'slides' ? `${tpl.data.slides?.length || 1} slots` : 'Infinite'}</span>
                      </div>
                    </button>
                  );
                })}
                {state.spaces.map((sp) => {
                  const key = `space:${sp.id}`;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`ad-create-template-item ${selectedSourceKey === key ? 'active' : ''}`}
                      onClick={() => setSelectedSourceKey(key)}
                    >
                      <span>{sp.icon}</span>
                      <div className="ad-truncate">
                        <strong>{sp.name}</strong>
                        <span>Local Space &middot; {sp.canvasType === 'slides' ? `${sp.slides?.length || 1} slots` : `${sp.objects.length} items`}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="ad-create-space-footer">
            <button type="button" className="ad-btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="ad-btn-primary">
              {canvasType === 'template' ? 'Create from Template' : 'Create Space'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
