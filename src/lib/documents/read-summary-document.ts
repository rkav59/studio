export const SUMMARY_DOCUMENT_ACCEPT = '.pdf,.docx,.txt,.csv,.md';
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

/** Extract locally: source documents are never uploaded to storage. */
export async function readSummaryDocument(file: File): Promise<string> {
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error('Choose a document smaller than 5 MB.');
  const extension = file.name.split('.').pop()?.toLowerCase();
  let text: string;
  if (extension === 'pdf') {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    const task = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false });
    try {
      const document = await task.promise;
      const pages: string[] = [];
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
        const page = await document.getPage(pageNumber);
        const content = await page.getTextContent();
        pages.push(content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join(''));
      }
      text = pages.join('\n\n');
    } finally {
      await task.destroy();
    }
  } else if (extension === 'docx') {
    const mammoth = await import('mammoth/mammoth.browser');
    text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  } else if (['txt', 'csv', 'md'].includes(extension ?? '')) {
    text = await file.text();
  } else {
    throw new Error('Choose a PDF, Word (.docx), TXT, CSV, or Markdown document.');
  }
  text = text.replace(/\r\n?/g, '\n').trim();
  if (!text) throw new Error('No readable text was found. For scanned documents, use OCR first or paste a summary.');
  return text;
}
