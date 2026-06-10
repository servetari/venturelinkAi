import type { IDocumentParser, ParsedDocument } from './types.js';

export class TxtParser implements IDocumentParser {
  readonly name = 'txt';
  supports(mime: string): boolean {
    return mime === 'text/plain' || mime === 'text/markdown';
  }
  async parse(buffer: Buffer): Promise<ParsedDocument> {
    const text = buffer.toString('utf8');
    return { text, pages: [{ page: 1, text }] };
  }
}
