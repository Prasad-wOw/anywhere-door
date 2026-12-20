import type {
  PdfInspectResult,
  PdfPageSize,
  PdfRenderResult,
  PdfWorkerOutlineItem,
} from './mupdfWorker';

export type { PdfPageSize, PdfRenderResult, PdfTextSpan, PdfWorkerOutlineItem } from './mupdfWorker';

let workerInstance: Worker | null = null;
let reqSeq = 0;
const pendingReqs = new Map<
  number,
  { resolve: (val: any) => void; reject: (err: Error) => void }
>();

function getWorker(): Worker {
  if (!workerInstance) {
    workerInstance = new Worker(new URL('./mupdfWorker.ts', import.meta.url), {
      type: 'module',
    });
    workerInstance.onmessage = (ev: MessageEvent) => {
      const { id, ok, result, error } = ev.data || {};
      const pending = pendingReqs.get(id);
      if (!pending) return;
      pendingReqs.delete(id);
      if (ok) pending.resolve(result);
      else pending.reject(new Error(error || 'MuPDF worker failed'));
    };
    workerInstance.onerror = (ev) => {
      console.error('MuPDF worker error:', ev);
    };
  }
  return workerInstance;
}

function getWasmUrl(): string {
  const chromeObj = (globalThis as { chrome?: { runtime?: { getURL?: (p: string) => string } } })
    .chrome;
  if (chromeObj?.runtime?.getURL) {
    return chromeObj.runtime.getURL('mupdf-wasm.wasm');
  }
  return new URL('./mupdf-wasm.wasm', window.location.href).href;
}

function callWorker<T>(
  action: string,
  payload: Record<string, any>,
  transfer: Transferable[] = []
): Promise<T> {
  const worker = getWorker();
  const id = ++reqSeq;
  return new Promise<T>((resolve, reject) => {
    pendingReqs.set(id, { resolve, reject });
    worker.postMessage(
      { id, action, payload, wasmUrl: getWasmUrl() },
      transfer
    );
  });
}

export async function inspectPdfWithMupdf(buffer: ArrayBuffer): Promise<PdfInspectResult> {
  const copy = buffer.slice(0);
  return callWorker<PdfInspectResult>('inspectPdf', { buffer: copy }, [copy]);
}

const openDocRefCounts = new Map<string, number>();

export async function openPdfInMupdf(
  docId: string,
  buffer: ArrayBuffer
): Promise<{
  numPages: number;
  pageSizes: PdfPageSize[];
  outline: PdfWorkerOutlineItem[];
}> {
  const prev = openDocRefCounts.get(docId) || 0;
  openDocRefCounts.set(docId, prev + 1);
  const copy = buffer.slice(0);
  return callWorker('openDoc', { docId, buffer: copy }, [copy]);
}

export async function renderPdfPageWithMupdf(
  docId: string,
  pageNumber: number,
  scale: number
): Promise<PdfRenderResult> {
  return callWorker('renderPage', { docId, pageNumber, scale });
}

export async function getPdfPageTextWithMupdf(
  docId: string,
  pageNumber: number
): Promise<string> {
  return callWorker('getPageText', { docId, pageNumber });
}

export async function searchPdfWithMupdf(
  docId: string,
  query: string
): Promise<{ id: string; label: string; snippet: string; pageNumber: number }[]> {
  return callWorker('searchDoc', { docId, query });
}

export async function closePdfInMupdf(docId: string): Promise<void> {
  const count = (openDocRefCounts.get(docId) || 0) - 1;
  if (count > 0) {
    openDocRefCounts.set(docId, count);
    return;
  }
  openDocRefCounts.delete(docId);
  try {
    await callWorker('closeDoc', { docId });
  } catch {
    // ignore cleanup failure
  }
}
