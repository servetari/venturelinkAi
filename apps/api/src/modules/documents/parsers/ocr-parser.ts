import type { IDocumentParser, ParsedDocument } from './types.js';
import { env } from '../../../config/env.js';

/**
 * Fallback parser for scanned PDFs. Heavy — only invoked when PdfParser returns
 * empty text and DOC_OCR_ENABLED=true (chain of responsibility).
 */
export class OcrParser implements IDocumentParser {
  readonly name = 'ocr';
  supports(_mime: string): boolean {
    return env.DOC_OCR_ENABLED;
  }
  async parse(buffer: Buffer): Promise<ParsedDocument> {
    const Tesseract = await import('tesseract.js');
    const result = await Tesseract.recognize(buffer, 'eng+tur');
    const text = result.data?.text ?? '';
    return { text, pages: [{ page: 1, text }] };
  }
}
