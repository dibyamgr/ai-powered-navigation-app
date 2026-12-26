import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker';

/** Text of all pages, with a blank line between them. Stops soon after `limit` characters. */
export async function extractPdfText(data: ArrayBuffer, limit: number): Promise<string> {
  GlobalWorkerOptions.workerPort ??= new PdfWorker();
  const loading = getDocument({ data });
  try {
    const document = await loading.promise;
    let text = '';
    for (let number = 1; number <= document.numPages && text.length <= limit; number++) {
      const page = await document.getPage(number);
      const { items } = await page.getTextContent();
      const words = items.map((item) =>
        'str' in item ? item.str + (item.hasEOL ? '\n' : '') : '',
      );
      text += `${words.join('')}\n\n`;
    }
    return text;
  } finally {
    await loading.destroy();
  }
}
