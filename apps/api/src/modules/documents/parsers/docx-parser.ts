import mammoth from 'mammoth';
import type { IDocumentParser, ParsedDocument } from './types.js';

export class DocxParser implements IDocumentParser {
  readonly name = 'docx';
  supports(mime: string): boolean {
    return mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  async parse(buffer: Buffer): Promise<ParsedDocument> {
    const result = await mammoth.extractRawText({ buffer });
    return { text: result.value ?? '', pages: [{ page: 1, text: result.value ?? '' }] };
  }
}
