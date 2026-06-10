import type { IDocumentParser, ParsedDocument } from './types.js';

export class PdfParser implements IDocumentParser {
  readonly name = 'pdf';
  supports(mime: string): boolean {
    return mime === 'application/pdf';
  }
  async parse(buffer: Buffer): Promise<ParsedDocument> {
    // Dynamic import keeps optional dep loading lazy
    const pdfParse = (await import('pdf-parse')).default;
    const data = await pdfParse(buffer);
    const pages: { page: number; text: string }[] = [];
    const split = (data.text ?? '').split(/\f|\n{3,}/);
    split.forEach((t, i) => pages.push({ page: i + 1, text: t.trim() }));
    return { text: data.text ?? '', pages };
  }
}
