import React from 'react';
import { Excalidraw } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import { resolveWebEmbedTarget } from '../utils/mediaProviders';
import { SmartWebFrame } from './widgets/MediaCanvasObjects';

export interface ExcalidrawLayerProps {
  instanceKey: string;
  onApi: (api: any) => void;
  theme: 'light' | 'dark';
  viewModeEnabled: boolean;
  gridModeEnabled: boolean;
  initialElements: any[];
  initialFiles: Record<string, any>;
  scrollX: number;
  scrollY: number;
  zoom: number;
  onChange: (elements: readonly any[], appState: any, files: Record<string, any>) => void;
}

// Keep only hosts that Excalidraw renders with bespoke srcDoc cards (tweets/gists);
// route general websites + YouTube/Vimeo/etc. through SmartWebFrame so extension DNR & proxy work cleanly.
const BUILTIN_EXCALIDRAW_EMBED_HOST = /(?:^|\.)(twitter\.com|x\.com|gist\.github\.com)$/i;

const ExcalidrawLayer: React.FC<ExcalidrawLayerProps> = ({
  instanceKey,
  onApi,
  theme,
  viewModeEnabled,
  gridModeEnabled,
  initialElements,
  initialFiles,
  scrollX,
  scrollY,
  zoom,
  onChange,
}) => {
  return (
    <Excalidraw
      key={instanceKey}
      excalidrawAPI={onApi}
      theme={theme}
      viewModeEnabled={viewModeEnabled}
      gridModeEnabled={gridModeEnabled}
      initialData={{
        elements: initialElements,
        files: initialFiles,
        appState: {
          viewBackgroundColor: 'transparent',
          scrollX,
          scrollY,
          zoom: { value: zoom as any },
        },
      }}
      onChange={onChange}
      validateEmbeddable={(link: string) => {
        const { targetUrl } = resolveWebEmbedTarget(link);
        if (!targetUrl) return false;
        try {
          const parsed = new URL(targetUrl);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
          return false;
        }
      }}
      renderEmbeddable={(element) => {
        const { targetUrl } = resolveWebEmbedTarget(element.link || '');
        if (!targetUrl) return null;
        try {
          const host = new URL(targetUrl).hostname;
          if (BUILTIN_EXCALIDRAW_EMBED_HOST.test(host)) {
            return null;
          }
        } catch {
          return null;
        }
        return (
          <SmartWebFrame
            url={targetUrl}
            className="excalidraw__embeddable"
            title={targetUrl}
          />
        );
      }}
      renderTopRightUI={() => null}
      UIOptions={{
        canvasActions: {
          changeViewBackgroundColor: false,
          toggleTheme: false,
        },
      }}
    />
  );
};

export default ExcalidrawLayer;
