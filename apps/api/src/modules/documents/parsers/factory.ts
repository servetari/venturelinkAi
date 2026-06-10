import type { IDocumentParser } from './types.js';
import { PdfParser } from './pdf-parser.js';
import { DocxParser } from './docx-parser.js';
import { PptxParser, XlsxParser } from './office-parser.js';
import { TxtParser } from './txt-parser.js';
import { OcrParser } from './ocr-parser.js';

const PARSERS: IDocumentParser[] = [
  new PdfParser(),
  new DocxParser(),
  new PptxParser(),
  new XlsxParser(),
  new TxtParser(),
];

export class DocumentParserFactory {
  static forMime(mime: string): IDocumentParser {
    const p = PARSERS.find((x) => x.supports(mime));
    if (!p) throw new Error(`No parser registered for mime: ${mime}`);
    return p;
  }
  static ocrFallback(): IDocumentParser {
    return new OcrParser();
  }
  static supportedMimes(): string[] {
    return [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'text/markdown',
    ];
  }
}
