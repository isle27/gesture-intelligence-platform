import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export async function renderPdf(file: File) {
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 60) throw Error('Import up to 60 PDF pages at a time.');
    const pages: Blob[] = [];
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(1400 / Math.max(base.width, base.height), 2) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      pages.push(await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob =>
        blob ? resolve(blob) : reject(Error('Unable to render PDF page.')), 'image/jpeg', .88)));
      canvas.width = canvas.height = 0;
      page.cleanup();
    }
    return pages;
  } finally { await task.destroy(); }
}

