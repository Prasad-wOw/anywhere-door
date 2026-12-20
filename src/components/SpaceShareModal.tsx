import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Presentation,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import { getPresetById } from '../data/themes';
import {
  buildTemplateDataFromSpace,
  captureElementSnapshotPng,
  copyPngToClipboard,
  downloadAdtTemplate,
  exportFramesToPdf,
  exportFramesToPptx,
  sanitizeFileStem,
  shareOrDownloadPng,
  type CapturedFrame,
} from '../utils/spaceExport';
import type { SavedSpaceTemplate, Space } from '../types/anywhere';

interface SpaceShareModalProps {
  open: boolean;
  onClose: () => void;
  getViewportEl: () => HTMLElement | null;
}

export const SpaceShareModal: React.FC<SpaceShareModalProps> = ({
  open,
  onClose,
  getViewportEl,
}) => {
  const {
    state,
    activeSpace,
    setActiveSlideIndex,
    saveSpaceAsTemplate,
    createSpaceFromTemplate,
    importTemplateFile,
    deleteSavedTemplate,
  } = useAppState();

  const [tab, setTab] = useState<'export' | 'templates'>('export');
  const [templateName, setTemplateName] = useState(activeSpace.name);
  const [capturing, setCapturing] = useState(false);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedImg, setCopiedImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isSlidesSpace =
    activeSpace.canvasType === 'slides' && (activeSpace.slides?.length || 0) > 0;
  const slides = activeSpace.slides || [];
  const activeSlideIdx = Math.max(
    0,
    Math.min(Math.max(0, slides.length - 1), activeSpace.activeSlideIndex ?? 0)
  );
  const activeSlide = isSlidesSpace ? slides[activeSlideIdx] : null;
  const savedTemplates = state.savedTemplates || [];

  useEffect(() => {
    if (!open) return;
    setTemplateName(activeSpace.name);
    setStatusMessage(null);
    setErrorMsg(null);
    setCopiedImg(false);
    setBusyLabel(null);
    setCapturing(false);
  }, [open, activeSpace.id, activeSpace.name]);

  if (!open) return null;

  const preset = getPresetById(activeSpace.background.presetId);

  const waitFrames = (ms: number) =>
    new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.setTimeout(resolve, ms);
        });
      });
    });

  const captureScopeFrames = async (scope: 'all' | 'current'): Promise<CapturedFrame[]> => {
    const viewportEl = getViewportEl();
    if (!viewportEl) throw new Error('Canvas viewport is unavailable.');

    setCapturing(true);
    setErrorMsg(null);
    setStatusMessage(null);

    const originalIdx = activeSlideIdx;
    viewportEl.classList.add('is-exporting');

    try {
      await waitFrames(70);

      if (!isSlidesSpace || scope === 'current') {
        setBusyLabel(
          isSlidesSpace && activeSlide
            ? `Capturing ${activeSlide.title}...`
            : 'Capturing canvas snapshot...'
        );
        const shot = await captureElementSnapshotPng(viewportEl, preset.canvasBg);
        return [
          {
            title: isSlidesSpace && activeSlide ? activeSlide.title : activeSpace.name,
            ...shot,
          },
        ];
      }

      const frames: CapturedFrame[] = [];
      for (let i = 0; i < slides.length; i++) {
        setBusyLabel(`Capturing slot ${i + 1} of ${slides.length}...`);
        if (i !== originalIdx || frames.length > 0) {
          setActiveSlideIndex(activeSpace.id, i);
          await waitFrames(180);
        } else {
          await waitFrames(80);
        }
        const shot = await captureElementSnapshotPng(viewportEl, preset.canvasBg);
        frames.push({
          title: slides[i].title || `Slot ${i + 1}`,
          ...shot,
        });
      }
      if (originalIdx !== slides.length - 1) {
        setActiveSlideIndex(activeSpace.id, originalIdx);
        await waitFrames(50);
      }
      return frames;
    } finally {
      viewportEl.classList.remove('is-exporting');
      setCapturing(false);
      setBusyLabel(null);
    }
  };

  const handleExportPdf = async (scope: 'all' | 'current') => {
    try {
      const frames = await captureScopeFrames(scope);
      const stem =
        scope === 'current' && isSlidesSpace && activeSlide
          ? `${activeSpace.name}-${activeSlide.title}`
          : activeSpace.name;
      setBusyLabel('Building PDF...');
      const fileName = await exportFramesToPdf(frames, stem);
      setStatusMessage(`Exported ${fileName}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to export PDF.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleExportPptx = async (scope: 'all' | 'current') => {
    try {
      const frames = await captureScopeFrames(scope);
      const stem =
        scope === 'current' && isSlidesSpace && activeSlide
          ? `${activeSpace.name}-${activeSlide.title}`
          : activeSpace.name;
      setBusyLabel('Building PowerPoint (.pptx)...');
      const fileName = await exportFramesToPptx(frames, stem, stem, preset.canvasBg);
      setStatusMessage(`Exported ${fileName}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to export PowerPoint.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleShareImage = async (mode: 'share' | 'download' | 'copy') => {
    try {
      const [frame] = await captureScopeFrames('current');
      const stem =
        isSlidesSpace && activeSlide
          ? `${activeSpace.name}-${activeSlide.title}`
          : activeSpace.name;
      if (mode === 'copy') {
        const ok = await copyPngToClipboard(frame.dataUrl);
        if (ok) {
          setCopiedImg(true);
          setStatusMessage('Copied image to clipboard.');
          window.setTimeout(() => setCopiedImg(false), 2200);
        } else {
          await shareOrDownloadPng(frame.dataUrl, stem, stem);
          setStatusMessage(`Clipboard image unavailable; downloaded ${sanitizeFileStem(stem)}.png`);
        }
        return;
      }
      if (mode === 'download') {
        const blob = await (await fetch(frame.dataUrl)).blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${sanitizeFileStem(stem)}.png`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1200);
        setStatusMessage(`Downloaded ${sanitizeFileStem(stem)}.png`);
        return;
      }
      const outcome = await shareOrDownloadPng(frame.dataUrl, stem, stem);
      setStatusMessage(
        outcome === 'shared'
          ? 'Opened native share dialog.'
          : `Downloaded ${sanitizeFileStem(stem)}.png`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to capture snapshot.');
    }
  };

  const handleSaveTemplate = (slideOnly = false) => {
    const cleanName =
      templateName.trim() ||
      (slideOnly && activeSlide ? `${activeSpace.name} - ${activeSlide.title}` : activeSpace.name);
    const saved = saveSpaceAsTemplate(activeSpace.id, {
      name: cleanName,
      slideIndex: slideOnly ? activeSlideIdx : undefined,
      downloadFile: true,
    });
    if (saved) {
      setStatusMessage(`Saved & downloaded template ${saved.fileName}`);
    }
  };

  const handleImportAdt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const { space } = await importTemplateFile(file, { createSpaceImmediately: true });
      setStatusMessage(`Loaded template into "${space?.name || file.name}"`);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not import .adt template file.');
    }
  };

  const handleLoadSavedTemplate = (tpl: SavedSpaceTemplate) => {
    createSpaceFromTemplate(tpl.data, `${tpl.name}`, tpl.icon);
    onClose();
  };

  const handleUseLocalSpaceAsTemplate = (sp: Space) => {
    const data = buildTemplateDataFromSpace(sp, { name: `${sp.name} Copy` });
    createSpaceFromTemplate(data, `${sp.name} Copy`, sp.icon);
    onClose();
  };

  const handleDownloadSavedTemplate = (tpl: SavedSpaceTemplate) => {
    const fileName = downloadAdtTemplate(
      {
        format: 'anywhere-door-template',
        version: 1,
        exportedAt: tpl.createdAt,
        scope: 'space',
        templateName: tpl.name,
        space: tpl.data,
      },
      tpl.name
    );
    setStatusMessage(`Downloaded ${fileName}`);
  };

  return (
    <div
      className="ad-modal-backdrop"
      style={capturing ? { opacity: 0, pointerEvents: 'none' } : undefined}
      onMouseDown={onClose}
    >
      <div
        className="ad-modal-panel ad-share-modal"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Share and Export Space"
      >
        <div className="ad-modal-header">
          <div>
            <h3>
              {activeSpace.icon} Share &amp; Export &middot; {activeSpace.name}
            </h3>
            <p className="ad-modal-sub">
              {isSlidesSpace
                ? `Slots Canvas (${slides.length} slot${slides.length === 1 ? '' : 's'})`
                : 'Infinite Free Canvas'}{' '}
              &mdash; export as PDF, PowerPoint, PNG, or .adt template
            </p>
          </div>
          <button
            type="button"
            className="ad-icon-ghost-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="ad-share-tabs">
          <button
            type="button"
            className={`ad-pill-tab ${tab === 'export' ? 'active' : ''}`}
            onClick={() => setTab('export')}
          >
            <Share2 size={13} />
            <span>Export &amp; Share</span>
          </button>
          <button
            type="button"
            className={`ad-pill-tab ${tab === 'templates' ? 'active' : ''}`}
            onClick={() => setTab('templates')}
          >
            <FolderOpen size={13} />
            <span>Load Templates (.adt &amp; Local Spaces)</span>
          </button>
        </div>

        {busyLabel && (
          <div className="ad-share-banner is-busy" role="status">
            <Sparkles size={14} />
            <span>{busyLabel}</span>
          </div>
        )}
        {statusMessage && !busyLabel && (
          <div className="ad-share-banner is-ok" role="status">
            <Check size={14} />
            <span>{statusMessage}</span>
          </div>
        )}
        {errorMsg && (
          <div className="ad-share-banner is-err" role="alert">
            <span>{errorMsg}</span>
          </div>
        )}

        {tab === 'export' ? (
          <div className="ad-share-body">
            {/* Section 1: Whole Space Export */}
            <div className="ad-share-section">
              <div className="ad-share-section-head">
                <strong>
                  {isSlidesSpace
                    ? `Export Entire Space (${slides.length} Slot${slides.length === 1 ? '' : 's'})`
                    : 'Export Infinite Space'}
                </strong>
                <span>
                  {isSlidesSpace
                    ? 'Includes every slot as a dedicated page or slide'
                    : 'Captures current canvas layout as PDF, PPTX, or template'}
                </span>
              </div>
              <div className="ad-share-action-grid">
                <button
                  type="button"
                  className="ad-share-action-card"
                  disabled={Boolean(busyLabel)}
                  onClick={() => handleExportPdf('all')}
                  data-export-action="space-pdf"
                >
                  <FileText size={18} />
                  <div>
                    <strong>Export PDF</strong>
                    <span>{isSlidesSpace ? `${slides.length}-page .pdf` : 'Single-page .pdf'}</span>
                  </div>
                </button>
                <button
                  type="button"
                  className="ad-share-action-card"
                  disabled={Boolean(busyLabel)}
                  onClick={() => handleExportPptx('all')}
                  data-export-action="space-pptx"
                >
                  <Presentation size={18} />
                  <div>
                    <strong>Export PPTX</strong>
                    <span>{isSlidesSpace ? `${slides.length}-slide PowerPoint` : 'Widescreen .pptx'}</span>
                  </div>
                </button>
              </div>
            </div>

            {/* Section 2: Share Individual Slide / Current View */}
            <div className="ad-share-section">
              <div className="ad-share-section-head">
                <strong>
                  {isSlidesSpace && activeSlide
                    ? `Share Individual Slide · Slot ${activeSlideIdx + 1} (${activeSlide.title})`
                    : 'Share Current Canvas View'}
                </strong>
                <span>
                  {isSlidesSpace
                    ? 'Share or export just this active slot'
                    : 'Share, download, or copy snapshot of current canvas view'}
                </span>
              </div>
              <div className="ad-share-action-grid is-compact">
                <button
                  type="button"
                  className="ad-share-action-card"
                  disabled={Boolean(busyLabel)}
                  onClick={() => handleShareImage('share')}
                  data-export-action="share-slide"
                >
                  <Share2 size={16} />
                  <div>
                    <strong>Share</strong>
                    <span>{isSlidesSpace ? 'Share slot PNG' : 'Share snapshot'}</span>
                  </div>
                </button>
                <button
                  type="button"
                  className="ad-share-action-card"
                  disabled={Boolean(busyLabel)}
                  onClick={() => handleShareImage('download')}
                  data-export-action="download-png"
                >
                  <ImageIcon size={16} />
                  <div>
                    <strong>Save PNG</strong>
                    <span>Download image</span>
                  </div>
                </button>
                <button
                  type="button"
                  className="ad-share-action-card"
                  disabled={Boolean(busyLabel)}
                  onClick={() => handleShareImage('copy')}
                  data-export-action="copy-png"
                >
                  {copiedImg ? <Check size={16} /> : <Copy size={16} />}
                  <div>
                    <strong>{copiedImg ? 'Copied!' : 'Copy Image'}</strong>
                    <span>To clipboard</span>
                  </div>
                </button>
                {isSlidesSpace && (
                  <>
                    <button
                      type="button"
                      className="ad-share-action-card"
                      disabled={Boolean(busyLabel)}
                      onClick={() => handleExportPdf('current')}
                      data-export-action="slide-pdf"
                    >
                      <FileText size={16} />
                      <div>
                        <strong>Slot PDF</strong>
                        <span>Only this slide</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="ad-share-action-card"
                      disabled={Boolean(busyLabel)}
                      onClick={() => handleExportPptx('current')}
                      data-export-action="slide-pptx"
                    >
                      <Presentation size={16} />
                      <div>
                        <strong>Slot PPTX</strong>
                        <span>1-slide deck</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="ad-share-action-card"
                      disabled={Boolean(busyLabel)}
                      onClick={() => handleSaveTemplate(true)}
                      data-export-action="slide-adt"
                    >
                      <FileCode2 size={16} />
                      <div>
                        <strong>Slot .adt</strong>
                        <span>Save slide template</span>
                      </div>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Section 3: Save Space as .adt Template */}
            <div className="ad-share-section">
              <div className="ad-share-section-head">
                <strong>Save Space as Template (.adt)</strong>
                <span>Saves to your local template list and downloads a .adt file</span>
              </div>
              <div className="ad-share-template-save-row">
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="Template name..."
                  aria-label="Template name"
                />
                <button
                  type="button"
                  className="ad-btn-primary"
                  onClick={() => handleSaveTemplate(false)}
                  data-export-action="save-adt"
                >
                  <Download size={14} />
                  <span>Save .adt Template</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="ad-share-body">
            <div className="ad-share-section">
              <div className="ad-inline-between">
                <div className="ad-share-section-head">
                  <strong>Import .adt Template File</strong>
                  <span>Load any saved .adt file from your computer as a new Space</span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".adt,.json"
                  style={{ display: 'none' }}
                  onChange={handleImportAdt}
                />
                <button
                  type="button"
                  className="ad-btn-primary"
                  onClick={() => fileInputRef.current?.click()}
                  data-export-action="import-adt"
                >
                  <Upload size={14} />
                  <span>Open .adt File</span>
                </button>
              </div>
            </div>

            <div className="ad-share-section">
              <div className="ad-share-section-head">
                <strong>Saved .adt Templates ({savedTemplates.length})</strong>
                <span>Templates exported in Anywhere Door</span>
              </div>
              {savedTemplates.length === 0 ? (
                <div className="ad-share-empty">
                  No saved .adt templates yet. Use &ldquo;Save .adt Template&rdquo; on the Export tab to save one.
                </div>
              ) : (
                <div className="ad-template-list">
                  {savedTemplates.map((tpl) => (
                    <div key={tpl.id} className="ad-template-row">
                      <span className="ad-template-icon">{tpl.icon}</span>
                      <div className="ad-template-meta">
                        <strong className="ad-truncate">{tpl.name}</strong>
                        <span>
                          {tpl.fileName} &middot;{' '}
                          {tpl.canvasType === 'slides'
                            ? `${tpl.data.slides?.length || 1} slots`
                            : 'Infinite canvas'}
                        </span>
                      </div>
                      <div className="ad-head-actions">
                        <button
                          type="button"
                          className="ad-chip-btn active"
                          onClick={() => handleLoadSavedTemplate(tpl)}
                        >
                          Load Space
                        </button>
                        <button
                          type="button"
                          className="ad-icon-ghost-btn"
                          onClick={() => handleDownloadSavedTemplate(tpl)}
                          title={`Download ${tpl.fileName}`}
                          aria-label={`Download ${tpl.fileName}`}
                        >
                          <Download size={13} />
                        </button>
                        <button
                          type="button"
                          className="ad-icon-ghost-btn danger"
                          onClick={() => deleteSavedTemplate(tpl.id)}
                          title="Delete saved template"
                          aria-label="Delete saved template"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="ad-share-section">
              <div className="ad-share-section-head">
                <strong>Local Available Spaces ({state.spaces.length})</strong>
                <span>Load any local Space as a new workspace template</span>
              </div>
              <div className="ad-template-list">
                {state.spaces.map((sp) => (
                  <div key={sp.id} className="ad-template-row">
                    <span className="ad-template-icon">{sp.icon}</span>
                    <div className="ad-template-meta">
                      <strong className="ad-truncate">{sp.name}</strong>
                      <span>
                        {sp.canvasType === 'slides'
                          ? `${sp.slides?.length || 1} slots`
                          : `${sp.objects.length} items · Infinite`}
                      </span>
                    </div>
                    <div className="ad-head-actions">
                      <button
                        type="button"
                        className="ad-chip-btn"
                        onClick={() => handleUseLocalSpaceAsTemplate(sp)}
                      >
                        <Layers size={11} />
                        <span>Use as Template</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
